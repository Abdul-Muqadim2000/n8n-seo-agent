// Steps on your website (app/docs/SITE_TASKS.md, 2026-10-28): the things only the client can change on their own website, each checked by
// us. The Pipeline lists them all (to do highlighted, done ticked with when and how we know, skipped muted); Recommendations and the AI
// page reuse the check button. "I've done it, check now" reads the website at once; we also look again every day on our own.
import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, CircleDashed, ListChecks, RotateCcw, SkipForward, TriangleAlert } from 'lucide-react';
import { aiRankAddressCheck, SITE_TASK_NOT_NEEDED_LABEL, siteTaskCheckLine, type SiteTask } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { CollapsePanel, DisclosureButton, InsightItem } from '@/components/insight';
import { DetailsDisclosure, splitHowWeCheck } from '@/components/insight/once';
import { simplifyOn } from '@/lib/flags';
import { useOpenOnHash } from '@/lib/use-hash-open';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/misc';
import { Field, Input } from '@/components/ui/field';
import { api, toastError } from '@/lib/api';
import { noRetryOn4xx } from '@/lib/queries';
import { useOrgCtx, useSiteCtx } from '@/lib/context';
import { fmtDate } from '@/lib/utils';
import { Panel } from '@/pages/site/_components/kit';
import { plural } from '@/pages/site/_components/format';

const tasksKey = (siteId: string) => ['site', siteId, 'tasks'] as const;

/** The anchor of one step on the Pipeline (its Needs-you button scrolls there). */
export const siteTaskAnchor = (key: string) => `site-task-${key.replace(/[^a-z0-9]+/gi, '-')}`;

/** The website's steps (GET …/tasks), for the pages that do not get them with their own data (the AI page). */
export function useSiteTasks(enabled = true) {
  const { org } = useOrgCtx();
  const { site } = useSiteCtx();
  return useQuery({
    queryKey: tasksKey(site.id),
    queryFn: () => api<{ tasks: SiteTask[] }>(`/api/orgs/${org.id}/sites/${site.id}/tasks`).then((r) => r.tasks),
    enabled: enabled && !!site.verifiedAt,
    // an older server (no tasks endpoint) answers 404 at once, so the AI page falls back without waiting through retries
    retry: noRetryOn4xx,
    staleTime: 60_000,
  });
}

/** Check, skip or bring back one step; refreshes every page of the website that shows it (Pipeline, Recommendations, AI page). */
function useTaskAction() {
  const { org } = useOrgCtx();
  const { site } = useSiteCtx();
  const qc = useQueryClient();
  return useMutation({
    // RC-3: a step checked on an address carries the address the client pasted (`clientUrl`)
    mutationFn: ({ key, action, clientUrl }: { key: string; action: 'check' | 'skip' | 'restore'; clientUrl?: string }) =>
      api<{ task: SiteTask }>(`/api/orgs/${org.id}/sites/${site.id}/tasks/${action}`, { method: 'POST', body: { key, ...(clientUrl ? { clientUrl } : {}) } }).then((r) => ({ action, task: r.task })),
    onSuccess: ({ action, task }) => {
      if (action === 'check') {
        if (task.state === 'done') toast.success(task.notNeeded ? `${SITE_TASK_NOT_NEEDED_LABEL}: ${task.title}` : `Done: ${task.title}`);
        else toast.warning(task.lastCheck?.message ?? 'Not done yet');
      } else toast.success(action === 'skip' ? 'Skipped. You can bring it back below.' : 'Back on your to-do list');
      void qc.invalidateQueries({ queryKey: ['site', site.id] });
    },
    onError: (e) => toastError(e),
  });
}

/** "I've done it, check now" for one step (members and above), as a button on its own (Recommendations). */
export function SiteTaskCheckButton({ taskKey, label = "I've done it, check now", variant = 'secondary' }: { taskKey: string; label?: string; variant?: 'primary' | 'secondary' }) {
  const { can } = useOrgCtx();
  const act = useTaskAction();
  if (!can('member')) return null;
  return (
    <Button size="sm" variant={variant} loading={act.isPending} icon={<CheckCircle2 className="size-4" />} onClick={() => act.mutate({ key: taskKey, action: 'check' })}>
      {label}
    </Button>
  );
}

/**
 * UX-3: what to do stays in view; the "How we check it: ..." part of a step's text (the AI ranking steps) goes behind "Details" when
 * simplify is on. A text without that part is shown as before.
 */
function TaskDetail({ detail }: { detail: string }) {
  const { what, check } = splitHowWeCheck(detail);
  if (!check || !simplifyOn()) return <p>{detail}</p>;
  return (
    <>
      <p>{what}</p>
      <DetailsDisclosure>
        <p className="pt-1">{check}</p>
      </DetailsDisclosure>
    </>
  );
}

function stateMeta(t: SiteTask) {
  // CR17-C (client report 2026-11-17 F3): a step closed because the address now redirects was not needed, it was not done
  if (t.state === 'done' && t.notNeeded) return <Badge>{SITE_TASK_NOT_NEEDED_LABEL}</Badge>;
  if (t.state === 'done') return <StatusBadge tone="good">Done</StatusBadge>;
  if (t.state === 'skipped') return <Badge>Skipped</Badge>;
  if (t.reopened) return <StatusBadge tone="warning">Needed again</StatusBadge>;
  return <StatusBadge tone={t.severity === 'warning' ? 'warning' : 'accent'}>To do</StatusBadge>;
}

/** One step: what to do, the values to copy, how we know where it stands, and its buttons. */
export function SiteTaskRow({ task }: { task: SiteTask }) {
  const { can } = useOrgCtx();
  const { site } = useSiteCtx();
  const act = useTaskAction();
  // one action at a time per step: every button of the row waits while one runs
  const busy = act.isPending && act.variables?.key === task.key;
  const todo = task.state === 'todo';
  const check = task.lastCheck;
  const line = check ? siteTaskCheckLine(check, (iso) => fmtDate(iso)) : null;
  // RC-3: the address field of a step checked on an address; checked by the same rules as the server before it is sent
  const [address, setAddress] = useState(task.address?.value ?? '');
  const [addressError, setAddressError] = useState('');
  const checkNow = () => {
    if (task.address && (address.trim() || task.address.required)) {
      const v = aiRankAddressCheck(address, task.key.split(':')[1] ?? '');
      if ('error' in v) return setAddressError(v.error);
      setAddressError('');
      return act.mutate({ key: task.key, action: 'check', clientUrl: v.url });
    }
    act.mutate({ key: task.key, action: 'check' });
  };
  const description = (
    <div className="space-y-2 text-[13px] leading-snug text-ink-2">
      {task.state === 'skipped' ? (
        <p>
          Skipped{task.skipped?.who ? ` by ${task.skipped.who}` : ''} on {fmtDate(task.skipped?.at ?? '')}. We do not check it or ask for it while it is skipped.
        </p>
      ) : (
        <TaskDetail detail={task.detail} />
      )}
      {todo && task.values.length > 0 && (
        <dl className="grid gap-1.5 sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-x-3">
          {task.values.map((v) => (
            <div key={v.label} className="contents">
              <dt className="text-ink-3">{v.label}</dt>
              <dd className="flex min-w-0 items-center gap-2">
                <code className="min-w-0 break-all rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-ink">{v.value}</code>
                <CopyButton text={v.value} label="Copy" ariaLabel={`Copy ${v.label.toLowerCase()}`} className="shrink-0" />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {task.address && task.state !== 'skipped' && can('member') && (
        <Field label={task.address.label} optional={!task.address.required} error={addressError} className="max-w-xl">
          {(p) => <Input {...p} type="url" inputMode="url" placeholder="https://" value={address} onChange={(e) => setAddress(e.target.value)} />}
        </Field>
      )}
      {task.address && task.state !== 'skipped' && !can('member') && task.address.value && <p className="text-ink-3 [overflow-wrap:anywhere]">Address given: {task.address.value}</p>}
      {check && task.state !== 'skipped' && (
        <p className={todo ? 'text-warning-text' : 'text-good-text'}>
          {todo && task.reopened && task.doneAt ? `It was done on ${fmtDate(task.doneAt)}. ` : ''}
          {line}: {check.message}
        </p>
      )}
      {!check && todo && <p className="text-ink-3">{can('member') ? 'Not checked yet. We look every day on our own, or press the button once it is done.' : 'Not checked yet. We look every day on our own.'}</p>}
    </div>
  );
  return (
    <InsightItem
      tone={task.state === 'done' ? 'good' : task.state === 'skipped' ? 'neutral' : task.severity === 'warning' || task.reopened ? 'warning' : 'blue'}
      icon={task.state === 'done' ? <CheckCircle2 className="size-4" /> : task.state === 'skipped' ? <SkipForward className="size-4" /> : task.reopened ? <TriangleAlert className="size-4" /> : <CircleDashed className="size-4" />}
      meta={stateMeta(task)}
      title={task.title}
      description={description}
      id={siteTaskAnchor(task.key)}
      className={todo ? 'scroll-mt-24 bg-warning-soft/40 hover:bg-warning-soft/60' : 'scroll-mt-24'}
      actionPosition="below"
      action={
        <span className="flex flex-wrap items-center gap-1.5">
          {todo && can('member') && (
            <Button size="sm" variant={task.severity === 'warning' || task.reopened ? 'primary' : 'secondary'} disabled={busy} loading={busy && act.variables?.action === 'check'} icon={<CheckCircle2 className="size-4" />} onClick={checkNow}>
              I&apos;ve done it, check now
            </Button>
          )}
          {task.state === 'done' && can('member') && (
            <Button size="sm" variant="ghost" disabled={busy} loading={busy && act.variables?.action === 'check'} onClick={checkNow}>
              Check again
            </Button>
          )}
          {todo && (
            <GuideButton
              id={task.guide}
              vars={{ domain: site.domain, ...task.guideVars }}
              label="Show me how"
              finish={can('member') ? { label: "I've done it, check now", onClick: checkNow } : undefined}
            />
          )}
          {todo && can('member') && (
            <Button size="sm" variant="ghost" icon={<SkipForward className="size-4" />} disabled={busy} loading={busy && act.variables?.action === 'skip'} onClick={() => act.mutate({ key: task.key, action: 'skip' })}>
              Skip
            </Button>
          )}
          {task.state === 'skipped' && can('member') && (
            <Button size="sm" variant="ghost" icon={<RotateCcw className="size-4" />} disabled={busy} loading={busy && act.variables?.action === 'restore'} onClick={() => act.mutate({ key: task.key, action: 'restore' })}>
              Bring it back
            </Button>
          )}
        </span>
      }
    />
  );
}

/**
 * The Pipeline's panel: every step on the website, to do first (highlighted), then done, then skipped. CR26-W (client report 2026-11-26,
 * I3): the steps to do stay open; the done and skipped ones fold under "Show N done or skipped" (opened by a link to one of them).
 */
export function SiteTasksPanel({ tasks }: { tasks: readonly SiteTask[] | undefined }) {
  const rest = (tasks ?? []).filter((t) => t.state !== 'todo');
  const [restOpen, setRestOpen] = useOpenOnHash((id) => rest.some((t) => siteTaskAnchor(t.key) === id));
  const restId = useId();
  if (!tasks?.length) return null;
  const open = tasks.filter((t) => t.state === 'todo');
  const todo = open.length;
  const done = tasks.filter((t) => t.state === 'done').length;
  const important = tasks.some((t) => t.state === 'todo' && (t.severity === 'warning' || t.reopened));
  return (
    <section id="site-tasks" aria-label="Steps on your website" className="min-w-0 scroll-mt-24">
      <Panel
        flush
        className={todo ? (important ? 'border-warning' : 'border-warning/50') : undefined}
        icon={<ListChecks />}
        iconTone={todo ? 'warning' : 'good'}
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            Steps on your website
            {todo > 0 && <span className="rounded-full bg-warning-soft px-2 text-xs font-semibold tabular text-warning-text">{todo} to do</span>}
            {done > 0 && <span className="rounded-full bg-good-soft px-2 text-xs font-semibold tabular text-good-text">{done} done</span>}
          </span>
        }
        description="Changes only you can make on your own website. We check them for you and tick each one off when it is in place."
      >
        {open.length > 0 && (
          <ul className="divide-y divide-line border-t border-line">
            {open.map((t) => (
              <SiteTaskRow key={t.key} task={t} />
            ))}
          </ul>
        )}
        {rest.length > 0 && (
          <div className="border-t border-line">
            <DisclosureButton
              open={restOpen}
              onToggle={() => setRestOpen(!restOpen)}
              controls={restId}
              variant="row"
              className="px-5 py-2.5 text-[13px] font-medium text-ink-2 hover:bg-surface-2/60"
              label={restOpen ? `Hide ${plural(rest.length, 'step')} done or skipped` : `Show ${plural(rest.length, 'step')} done or skipped`}
            />
            <CollapsePanel open={restOpen} id={restId}>
              <ul className="divide-y divide-line border-t border-line">
                {rest.map((t) => (
                  <SiteTaskRow key={t.key} task={t} />
                ))}
              </ul>
            </CollapsePanel>
          </div>
        )}
      </Panel>
    </section>
  );
}
