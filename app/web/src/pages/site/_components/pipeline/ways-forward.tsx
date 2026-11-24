// CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"; PLAN D7): the "Ways forward" panel of a keyword ladder that has no
// pages left to write (or is stuck). What was left out and why, then four ways forward: add supporting pages (searches from the keyword
// research on the ladder's topic that no page of the website covers, with the address each would get, or a search the client types), improve
// the main page now, plan the ladder again from the keyword research (the old ladder stays as it is until the new plan is saved, then it is archived), stop here
// (archive). The data comes from the server (LadderDetail.waysForward, rules in @seo/shared ladder-ways.ts); `WaysForwardView` is pure (tests
// render it), `WaysForward` wires it to the server.
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Archive, FilePlus2, ListPlus, PenSquare, RefreshCw, Signpost } from 'lucide-react';
import { compactNumber, type LadderCandidate, type LadderDetail, type LadderWaysForward } from '@seo/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { GuideButton } from '@/components/guide/triggers';
import { toastError } from '@/lib/api';
import { useOrgCtx, useSiteCtx } from '@/lib/context';
import { paths } from '@/lib/paths';
import { PRICES } from '@/lib/prices';
import { useAddLadderKeyword, useArchiveLadder, useReplanLadder } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';
import { Panel } from '../kit';
import { urlPath } from '../format';
import type { WriteNowItem } from './WriteNowDialog';

const KIND_LABEL: Record<LadderWaysForward['leftOut'][number]['kind'], string> = { stopped: 'Our check advised against it', set_aside: 'Not the right search', failed: 'Stopped without a result' };
const STAGE_WORDS: Record<string, string> = { compare: 'people comparing options', hire: 'people ready to choose a provider', solution: 'people looking for a solution', problem: 'people with a problem to solve', info: 'people learning about the topic' };

export interface WaysForwardActions {
  /** admins act; everyone else reads */
  admin: boolean;
  busy?: 'add' | 'replan' | 'archive' | null;
  onAdd: (keyword: string) => void;
  onImprove: (item: WriteNowItem) => void;
  onReplan: () => void;
  onArchive: () => void;
  /** CR23-R2: open the run of a new plan that is being made */
  onOpenRun?: (runId: string) => void;
}

function Step({ n, icon, title, children }: { n: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-line bg-surface-2/50 p-4">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft text-[12px] text-accent-text" aria-hidden>
          {n}
        </span>
        <span className="text-ink-3 [&_svg]:size-4" aria-hidden>
          {icon}
        </span>
        {title}
      </h4>
      <div className="mt-2 space-y-2 text-[13px] leading-snug text-ink-2">{children}</div>
    </section>
  );
}

function Candidate({ c, admin, busy, onAdd }: { c: LadderCandidate; admin: boolean; busy: boolean; onAdd: (k: string) => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2 first:pt-0 last:pb-0">
      <span className="flex min-w-0 flex-col">
        <span className="break-words text-sm font-medium text-ink">{c.keyword}</span>
        <span className="text-[12px] leading-snug text-ink-3 [overflow-wrap:anywhere]">
          {[c.volume != null ? `${compactNumber(c.volume)} searches a month` : '', STAGE_WORDS[c.stage] ?? '', c.action === 'improve' ? `improves ${urlPath(c.url)}` : `a new page at ${urlPath(c.url)}`].filter(Boolean).join(' · ')}
        </span>
      </span>
      {admin && (
        <Button size="sm" variant="secondary" icon={<ListPlus className="size-4" />} loading={busy} onClick={() => onAdd(c.keyword)}>
          Add to this ladder
        </Button>
      )}
    </li>
  );
}

/** The panel, from the server's data (pure: no hooks besides local state). */
export function WaysForwardView({ ladder: l, wf, actions: a }: { ladder: Pick<LadderDetail, 'id' | 'head' | 'status' | 'country' | 'pages'>; wf: LadderWaysForward; actions: WaysForwardActions }) {
  const [own, setOwn] = useState('');
  const [confirm, setConfirm] = useState<'replan' | 'archive' | null>(null);
  const main = l.pages.find((p) => p.rung >= 4);
  const addOwn = (e: FormEvent) => {
    e.preventDefault();
    const k = own.trim();
    if (k) a.onAdd(k);
  };
  return (
    <Panel
      icon={<Signpost />}
      iconTone="warning"
      title="Ways forward"
      description={
        l.status === 'no_pages_left'
          ? 'Nothing is left to write in this ladder, so it cannot climb further on its own plan. Choose how it goes on.'
          : 'No live page of this ladder has moved up in 8 weeks. Choose how it goes on.'
      }
      actions={<GuideButton id="ladder-ways-forward" />}
    >
      <div className="space-y-4">
        {wf.leftOut.length > 0 && (
          <div>
            <p className="text-[13px] font-medium text-ink">Left out of this ladder</p>
            <ul className="mt-1.5 space-y-1.5" aria-label="Pages left out">
              {wf.leftOut.map((x) => (
                <li key={`${x.kind}|${x.keyword}`} className="flex flex-wrap items-start gap-x-2 gap-y-1 text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]">
                  <Badge tone={x.kind === 'stopped' ? 'warning' : 'neutral'}>{KIND_LABEL[x.kind]}</Badge>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-ink">{x.keyword}</span>: {x.reason}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {wf.proposal && (
          <div className="rounded-xl border border-warning/40 bg-warning-soft/50 px-4 py-3 text-[13px] leading-snug text-ink-2">
            <p className="font-medium text-ink">{wf.proposal.headline || 'What the weekly check suggests'}</p>
            {wf.proposal.reason && <p className="mt-1">{wf.proposal.reason}</p>}
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              {wf.proposal.options.map((o) => (
                <li key={o.action + o.title}>
                  <span className="font-medium text-ink">{o.title}</span>: {o.detail}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-3 lg:grid-cols-2">
          <Step n={1} icon={<FilePlus2 />} title="Add supporting pages">
            <p>{wf.candidatesNote}</p>
            {wf.candidates.length > 0 && (
              <ul className="divide-y divide-line" aria-label="Searches to add">
                {wf.candidates.map((c) => (
                  <Candidate key={c.keyword} c={c} admin={a.admin} busy={a.busy === 'add'} onAdd={a.onAdd} />
                ))}
              </ul>
            )}
            {a.admin && (
              <form onSubmit={addOwn} className="flex flex-wrap items-center gap-2 pt-1">
                <Input aria-label="A search of your own" placeholder="Or type a search of your own" value={own} maxLength={100} onChange={(e) => setOwn(e.target.value)} className="h-8 min-w-0 flex-1 text-[13px]" />
                <Button size="sm" variant="secondary" type="submit" disabled={!own.trim()} loading={a.busy === 'add'}>
                  Add
                </Button>
              </form>
            )}
            <p className="text-[12px] text-ink-3">A page you add is written in turn by your weekly run (or waits for your OK on a Manual ladder). One search, one page: a search another page of your website already answers is refused.</p>
          </Step>

          <Step n={2} icon={<PenSquare />} title="Improve the main page now">
            {wf.improveMain ? (
              <>
                <p>
                  Your main page {urlPath(wf.improveMain.url)} is live
                  {wf.improveMain.position == null ? '' : wf.improveMain.position > 0 ? ` at #${wf.improveMain.position}` : ' and not in the top 50 yet'}. Improving it at its own address keeps what it has
                  earned and usually moves it faster than a new page.
                </p>
                {a.admin && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<PenSquare className="size-4" />}
                    onClick={() =>
                      a.onImprove({
                        keyword: wf.improveMain!.keyword,
                        why: `Keyword ladder "${l.head}", the main page: improve the live page`,
                        pageType: wf.improveMain!.pageType,
                        existingPageUrl: wf.improveMain!.url,
                        ladder: main ? { id: l.id, rung: main.rung, head: l.head, pageNo: main.pageNo } : null,
                      })
                    }
                  >
                    Improve the main page (about {PRICES.page()})
                  </Button>
                )}
              </>
            ) : wf.mainChangedAt ? (
              <p>Your main page was published or improved on {fmtDate(wf.mainChangedAt)}. Give Google a few weeks to read it again before changing it: this is offered again after that.</p>
            ) : (
              <p>The main page is not live yet, so there is nothing to improve.</p>
            )}
          </Step>

          <Step n={3} icon={<RefreshCw />} title="Plan it again from your keyword research">
            <p>
              A new plan for {`"${l.head}"`}{l.country ? ` in ${l.country}` : ''}: new supporting pages from your keyword research, and the main page improves your live page. This ladder stays as it
              is until the new plan is saved; then it is archived and its live pages keep their weekly rank check. If no new plan can be made, nothing changes here.
            </p>
            {wf.replanRunId ? (
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-ink-2">A new plan is being made. This ladder is archived when it is saved.</span>
                {a.onOpenRun && (
                  <Button size="sm" variant="ghost" icon={<RefreshCw className="size-4" />} onClick={() => a.onOpenRun!(wf.replanRunId!)}>
                    Follow the new plan
                  </Button>
                )}
              </span>
            ) : a.admin &&
              (confirm === 'replan' ? (
                <span className="flex flex-wrap items-center gap-2">
                  <Button size="sm" icon={<RefreshCw className="size-4" />} loading={a.busy === 'replan'} onClick={a.onReplan}>
                    Plan it again (about {PRICES.ladderStart()})
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                    Cancel
                  </Button>
                </span>
              ) : (
                <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => setConfirm('replan')}>
                  Plan it again
                </Button>
              ))}
          </Step>

          <Step n={4} icon={<Archive />} title="Stop here">
            <p>The ladder is archived: no new pages are written for it, and its live pages keep their weekly rank check. It cannot be resumed afterwards; start a new keyword ladder to work on this search again.</p>
            {a.admin &&
              (confirm === 'archive' ? (
                <span className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="danger" icon={<Archive className="size-4" />} loading={a.busy === 'archive'} onClick={a.onArchive}>
                    Archive this ladder
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                    Cancel
                  </Button>
                </span>
              ) : (
                <Button size="sm" variant="ghost" icon={<Archive className="size-4" />} onClick={() => setConfirm('archive')}>
                  Stop here
                </Button>
              ))}
          </Step>
        </div>
        {!a.admin && <p className="text-[12px] text-ink-3">An admin of your company can choose one of these.</p>}
      </div>
    </Panel>
  );
}

/** The panel wired to the server: add a page, improve the main page (the Write now dialog), plan again, stop here. */
export function WaysForward({ ladder, onWrite }: { ladder: LadderDetail; onWrite: (i: WriteNowItem) => void }) {
  const { org, can } = useOrgCtx();
  const { site } = useSiteCtx();
  const navigate = useNavigate();
  const add = useAddLadderKeyword(org.id, site.id, ladder.id);
  const replan = useReplanLadder(org.id, site.id, ladder.id);
  const archive = useArchiveLadder(org.id, site.id, ladder.id);
  if (!ladder.waysForward) return null;
  const busy = add.isPending ? 'add' : replan.isPending ? 'replan' : archive.isPending ? 'archive' : null;
  return (
    <WaysForwardView
      ladder={ladder}
      wf={ladder.waysForward}
      actions={{
        admin: can('admin'),
        busy,
        onAdd: (keyword) => add.mutate(keyword, { onSuccess: () => toast.success(`"${keyword}" is now a planned page of "${ladder.head}"`), onError: (e) => toastError(e) }),
        onImprove: onWrite,
        onReplan: () =>
          replan.mutate(undefined, {
            onSuccess: (r) => {
              toast.success(r.replayed ? `A new plan for "${ladder.head}" is already being made` : `A new plan for "${ladder.head}" is on its way; this ladder is archived when it is saved`);
              navigate(paths.run(org.id, r.runId));
            },
            onError: (e) => toastError(e),
          }),
        onOpenRun: (runId) => navigate(paths.run(org.id, runId)),
        onArchive: () => archive.mutate(undefined, { onSuccess: () => toast.success(`"${ladder.head}" is archived: its live pages keep their weekly rank check`), onError: (e) => toastError(e) }),
      }}
    />
  );
}
