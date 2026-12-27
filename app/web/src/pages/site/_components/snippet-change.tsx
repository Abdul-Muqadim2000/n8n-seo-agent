import { useId, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, BadgeCheck, CheckCircle2, CircleX, Info, Loader2, Mail, PenLine, SearchCheck, Undo2 } from 'lucide-react';
import { formatCredits, partsMissing, titleWord, type ClickPage, type Snippet, type SnippetChangeView } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { Collapsible, InfoTip } from '@/components/insight';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { CopyButton } from '@/components/ui/misc';
import { Dialog } from '@/components/ui/overlay';
import { Segmented } from '@/components/ui/tabs';
import { ApiRequestError, errorMessage } from '@/lib/api';
import { bothTexts, checkDraft, cutDescription, cutNotes, cutTitle, developerMail, lastCheckText, newHeading, oneAtATime, type PreviewDevice } from '@/lib/click-rate';
import { useSnippetOptions, useSnippetStep } from '@/lib/queries';
import { cn, fmtDate, fmtDateTime } from '@/lib/utils';
import { useSitePage } from './kit';

// CLICKS TO WIN (app/docs/CLICK_RATE.md W): one page's title and description, from "Write 3 options" to the day its result can be read.
// Nothing here changes the client's website: a person puts the approved text there, and we look whether it is on the page.

/** The callback, dropped while an earlier call of it still runs. */
export function useOneAtATime<A extends unknown[]>(fn: (...a: A) => Promise<unknown>) {
  const latest = useRef(fn);
  latest.current = fn;
  const [guarded] = useState(() => oneAtATime((...a: A) => latest.current(...a)));
  return guarded;
}

const Running = ({ children }: { children: ReactNode }) => (
  <p className="flex items-start gap-2 text-sm text-ink-2">
    <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-accent-text" aria-hidden />
    <span className="min-w-0">{children}</span>
  </p>
);

/** A page address the way a results page writes it: "acme.example > services > crm" */
function crumbs(url: string): string {
  const m = /^https?:\/\/([^/?#]+)([^?#]*)/i.exec(url);
  if (!m) return url;
  return [m[1]!.replace(/^www\./, ''), ...m[2]!.split('/').filter(Boolean)].join(' > ');
}

/** The result as Google may show it. What Google may cut is grey and dashed; the note under it says so in words. */
export function SnippetPreview({ url, text, device }: { url: string; text: Pick<Snippet, 'title' | 'description'>; device: PreviewDevice }) {
  const [title, titleRest] = cutTitle(text.title, device);
  const [desc, descRest] = cutDescription(text.description);
  const rest = 'text-ink-3 underline decoration-dashed decoration-1 underline-offset-2';
  return (
    <div className={cn('rounded-lg border border-line bg-surface px-3.5 py-3 [overflow-wrap:anywhere]', device === 'phone' ? 'max-w-[22rem]' : 'max-w-[40rem]')}>
      <p className="truncate text-xs text-ink-3">{crumbs(url)}</p>
      <p className={cn('mt-1 leading-snug text-accent-text', device === 'phone' ? 'text-[17px]' : 'text-lg')}>
        {title}
        {titleRest && <span className={rest}>{titleRest}</span>}
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
        {desc}
        {descRest && <span className={rest}>{descRest}</span>}
      </p>
    </div>
  );
}

function DeviceSwitch({ device, onChange }: { device: PreviewDevice; onChange: (d: PreviewDevice) => void }) {
  return (
    <Segmented<PreviewDevice>
      size="sm"
      label="Preview on"
      value={device}
      onChange={onChange}
      options={[
        { value: 'desktop', label: 'Computer' },
        { value: 'phone', label: 'Phone' },
      ]}
      className="max-md:[&_button]:min-h-10"
    />
  );
}

const Notes = ({ items, icon, className }: { items: readonly string[]; icon: ReactNode; className?: string }) =>
  items.length ? (
    <ul className={cn('space-y-1 text-[13px] leading-snug', className)}>
      {items.map((t) => (
        <li key={t} className="flex items-start gap-1.5">
          {icon}
          <span className="min-w-0 [overflow-wrap:anywhere]">{t}</span>
        </li>
      ))}
    </ul>
  ) : null;
const noteIcon = <Info className="mt-px size-3.5 shrink-0 text-ink-3" aria-hidden />;

/** One page's snippet work: whatever state its change is in. */
export function SnippetWork({ page, optionsCredits, canApprove, trial = false, onActed = () => undefined }: { page: ClickPage; optionsCredits: number; canApprove: boolean; trial?: boolean; onActed?: () => void }) {
  const c = page.change;
  // a done or dismissed change leaves the page free for a new round
  if (!c || c.status === 'done' || c.status === 'dismissed' || c.status === 'failed') return <StartOptions page={page} credits={optionsCredits} canApprove={canApprove} trial={trial} onActed={onActed} />;
  if (c.status === 'writing')
    return <Running>We are writing the options. It usually takes a minute or two; you can leave this page.</Running>;
  if (c.status === 'proposed') return <ChooseOption key={c.id} page={page} change={c} canApprove={canApprove} onActed={onActed} />;
  return <ApprovedText key={c.id} page={page} change={c} canApprove={canApprove} onActed={onActed} />;
}

function Hold({ text, title = 'Nothing can be started for this page now' }: { text: string | null; title?: string }) {
  return text ? (
    <Callout tone="info" title={title}>
      {text}
    </Callout>
  ) : null;
}

// ---------- write 3 options ----------

function StartOptions({ page, credits, canApprove, trial, onActed }: { page: ClickPage; credits: number; canApprove: boolean; trial: boolean; onActed: () => void }) {
  const { org, site } = useSitePage();
  const start = useSnippetOptions(org.id, site.id);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState('');
  const price = formatCredits(credits);
  const failed = page.change?.status === 'failed' ? page.change : null;
  const go = useOneAtATime(async () => {
    setErr('');
    try {
      await start.mutateAsync(page.id);
      onActed();
    } catch (e) {
      setErr(errorMessage(e));
    }
    setConfirm(false);
  });
  // after a title that went down, the free way back comes before three more options for credits
  const undo = page.wentDown || null;
  return (
    <div className="space-y-3">
      {undo && canApprove && (
        <div className="space-y-2.5">
          <p className="text-sm text-ink-2">People clicked this page less after its last new title. The result is under "Finished changes", and the earlier text costs nothing to put back.</p>
          <PutBack id={undo} variant="primary" onActed={onActed} />
        </div>
      )}
      {page.change?.status === 'done' && <p className="text-[13px] text-ink-2">An earlier change of this page is finished. Its result is under "Finished changes".</p>}
      {failed && (
        <Callout tone="critical" title="The options could not be written">
          {failed.error || 'Nothing was charged for it. You can try again.'}
        </Callout>
      )}
      <Hold text={page.hold} title={undo ? 'No new text can be written for this page now' : undefined} />
      {err && <Callout tone="critical">{err}</Callout>}
      {canApprove ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={undo ? 'secondary' : 'primary'} icon={<PenLine className="size-4" />} disabled={!!page.hold || start.isPending} onClick={() => setConfirm(true)}>
            {failed ? 'Try again: write 3 options' : 'Write 3 options'}
          </Button>
          <span className="text-[13px] text-ink-2">
            {price}
            <span className="text-ink-3"> · nothing changes on your website</span>
          </span>
        </div>
      ) : (
        <p className="text-[13px] text-ink-2">
          {trial ? `This is a trial, so no options can be written yet. Once it is on, an owner or admin of ${org.name} can have 3 written for this page (${price}).` : `An owner or admin of ${org.name} can have 3 options written for this page (${price}).`}
        </p>
      )}
      <Dialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Write 3 options for this page?"
        description={`This costs ${price}. We read the page and the searches it is found for, and write up to three titles and descriptions that say only what your page and your business facts say. Nothing changes on your website.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button loading={start.isPending} onClick={() => void go()}>
              Write them for {price}
            </Button>
          </>
        }
      />
    </div>
  );
}

// ---------- choose, edit, approve ----------

function ChooseOption({ page, change: c, canApprove, onActed }: { page: ClickPage; change: SnippetChangeView; canApprove: boolean; onActed: () => void }) {
  const { org, site } = useSitePage();
  const step = useSnippetStep(org.id, site.id);
  const ids = useId();
  const best = Math.max(0, c.options.findIndex((o) => o.recommended));
  const [pick, setPick] = useState(best);
  const [drafts, setDrafts] = useState<Record<number, Snippet>>({});
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [err, setErr] = useState('');
  // what the server found on the page when it refused the approval
  const [found, setFound] = useState<Snippet | null>(null);
  const back = !!c.restoresId;
  const textOf = (i: number): Snippet => {
    const o = c.options[i];
    return drafts[i] ?? { title: o?.title ?? '', description: o?.description ?? '', h1: o?.h1 ?? '' };
  };
  const draft = textOf(pick);
  const edited = !!drafts[pick];
  const check = checkDraft(draft, c, page);
  const set = (part: Partial<Snippet>) => {
    setErr('');
    setDrafts((d) => ({ ...d, [pick]: { ...draft, ...part } }));
  };
  const approve = useOneAtATime(async () => {
    setErr('');
    try {
      await step.mutateAsync({ id: c.id, step: 'approve', text: { title: draft.title.trim(), description: draft.description.trim(), h1: draft.h1.trim() } });
      toast.success('Approved', { description: 'Now put the text on your website. The steps are on this page.' });
      onActed();
    } catch (e) {
      setErr(errorMessage(e));
      const now = e instanceof ApiRequestError && e.code === 'page_changed' ? (e.data.now as Snippet | undefined) : undefined;
      if (now) setFound(now);
    }
  });
  // a hold stops new texts, never the way back to the earlier one
  const blocked = check.errors.length > 0 || (!!page.hold && !back);
  return (
    <div className="space-y-4">
      <TextNow before={found ?? c.before} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-ink">{back ? 'The earlier text, as Google may show it' : c.options.length === 1 ? 'One option passed our checks' : `${c.options.length} options, as Google may show them`}</h4>
        <DeviceSwitch device={device} onChange={setDevice} />
      </div>
      <fieldset className="min-w-0 space-y-3">
        <legend className="sr-only">Choose one of the options</legend>
        {c.options.map((o, i) => {
          const s = textOf(i);
          const on = i === pick;
          const warnings = drafts[i] ? [] : o.issues.filter((x) => x.code !== 'long_title' && x.code !== 'long_description').map((x) => x.detail);
          return (
            <div
              key={i}
              className={cn(
                'relative space-y-2 rounded-xl border p-3.5 transition-colors duration-150 ease-brand',
                canApprove && 'has-[input:focus-visible]:shadow-[var(--ring)]',
                canApprove && on ? 'border-accent bg-accent-soft/40' : 'border-line',
                canApprove && !on && 'hover:border-line-strong',
              )}
            >
              <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-ink">
                {canApprove ? (
                  // the label covers the whole card, so a click anywhere on the option picks it
                  <label className="flex cursor-pointer items-center gap-2 after:absolute after:inset-0 after:content-['']">
                    <input type="radio" name={`option-${c.id}`} className="size-4 shrink-0 accent-accent" checked={on} onChange={() => setPick(i)} aria-describedby={`${ids}-${i}`} />
                    {back ? 'Earlier text' : `Option ${i + 1}`}
                  </label>
                ) : (
                  <span>{back ? 'Earlier text' : `Option ${i + 1}`}</span>
                )}
                {o.recommended && !back && <Badge tone="accent">Recommended</Badge>}
                {drafts[i] && <Badge>Edited by you</Badge>}
              </div>
              <div id={`${ids}-${i}`} className="space-y-2">
                <SnippetPreview url={page.url} text={s} device={device} />
                {o.reason && <p className="text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]">{o.recommended && !back ? `Why we recommend it: ${o.reason}` : o.reason}</p>}
                {newHeading(c.before, s) && <p className="text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]">Main heading on the page: {newHeading(c.before, s)}</p>}
                <Notes items={[...cutNotes(s), ...warnings]} icon={noteIcon} className="text-ink-3" />
              </div>
            </div>
          );
        })}
      </fieldset>
      {canApprove ? (
        <>
          <Collapsible variant="row" label={back ? 'Edit the earlier text before you approve it' : `Edit option ${pick + 1} before you approve it`} icon={<PenLine className="size-4 text-ink-3" aria-hidden />} contentClassName="px-1">
            <div className="space-y-3 pb-1 pt-2">
              <Field label="Title" error={edited ? check.fields.title : undefined} hint="What people read first in Google. Put the important words at the start.">
                {(p) => <Input {...p} maxLength={200} value={draft.title} onChange={(e) => set({ title: e.target.value })} />}
              </Field>
              <Field label="Description" error={edited ? check.fields.description : undefined} hint="One or two sentences: what the page gives, and a reason to choose you.">
                {(p) => <Textarea {...p} rows={3} maxLength={400} value={draft.description} onChange={(e) => set({ description: e.target.value })} />}
              </Field>
              <Field
                label="Main heading on the page"
                optional
                error={edited ? check.fields.h1 : undefined}
                hint={`${newHeading(c.before, draft) ? 'This is a new heading for the page. Empty the field to keep the heading you have.' : 'The page keeps its heading.'} Google is more likely to use a title that matches it.`}
              >
                {(p) => <Input {...p} maxLength={200} value={draft.h1} onChange={(e) => set({ h1: e.target.value })} />}
              </Field>
              {edited && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Undo2 className="size-3.5" />}
                  onClick={() => {
                    setErr('');
                    setDrafts(({ [pick]: _gone, ...rest }) => rest);
                  }}
                >
                  Back to our text
                </Button>
              )}
            </div>
          </Collapsible>
          <div aria-live="polite" className="space-y-2">
            <Notes items={check.errors} icon={<CircleX className="mt-px size-3.5 shrink-0" aria-hidden />} className="text-critical-text" />
            {edited && <Notes items={[...check.warnings, ...check.onApprove]} icon={<AlertTriangle className="mt-px size-3.5 shrink-0 text-warning-text" aria-hidden />} className="text-ink-2" />}
          </div>
          {!back && <Hold text={page.hold} />}
          {err && <Callout tone="critical">{err}</Callout>}
          <div className="flex flex-wrap items-center gap-2">
            <Button icon={<BadgeCheck className="size-4" />} disabled={blocked} loading={step.isPending && step.variables?.step === 'approve'} onClick={() => void approve()}>
              {back ? 'Approve the earlier text' : `Approve option ${pick + 1}`}
            </Button>
            <Dismiss change={c} label={back ? 'Keep the text of today' : 'Keep my current text'} onActed={onActed} />
          </div>
          <p className="text-xs text-ink-3">Approving changes nothing on your website. You or your developer put the text there, and we check that it is live.</p>
        </>
      ) : (
        <p className="text-[13px] text-ink-2">{`An owner or admin of ${org.name} can edit and approve ${back ? 'it' : 'one of these'}.`}</p>
      )}
    </div>
  );
}

function TextNow({ before, label = 'On the page now' }: { before: Snippet; label?: string }) {
  return (
    <div className="rounded-lg bg-surface-2 px-3.5 py-3 text-[13px] leading-snug text-ink-2 [overflow-wrap:anywhere]">
      <p className="text-xs font-medium text-ink-3">{label}</p>
      <p className="mt-1 font-medium text-ink">{before.title || 'No title found on the page'}</p>
      <p className="mt-0.5">{before.description || 'No description found on the page'}</p>
    </div>
  );
}

function Dismiss({ change: c, label, onActed }: { change: SnippetChangeView; label: string; onActed: () => void }) {
  const { org, site } = useSitePage();
  const step = useSnippetStep(org.id, site.id);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const go = useOneAtATime(async () => {
    setErr('');
    try {
      await step.mutateAsync({ id: c.id, step: 'dismiss' });
      setOpen(false);
      onActed();
    } catch (e) {
      setErr(errorMessage(e));
    }
  });
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Keep the current text?"
        description={c.restoresId ? 'The earlier text is put aside. Your website stays as it is, and you can ask for the earlier text again at no cost.' : 'The new text is put aside. Your website stays as it is, and new options for this page cost credits again.'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Go back
            </Button>
            <Button loading={step.isPending} onClick={() => void go()}>
              Keep the current text
            </Button>
          </>
        }
      >
        {err && <Callout tone="critical">{err}</Callout>}
      </Dialog>
    </>
  );
}

// ---------- approved, live, being measured ----------

function ApprovedText({ page, change: c, canApprove, onActed }: { page: ClickPage; change: SnippetChangeView; canApprove: boolean; onActed: () => void }) {
  const { org, site, can } = useSitePage();
  const step = useSnippetStep(org.id, site.id);
  const [err, setErr] = useState('');
  const text = c.chosen;
  const check = useOneAtATime(async () => {
    setErr('');
    try {
      await step.mutateAsync({ id: c.id, step: 'check' });
      onActed();
    } catch (e) {
      setErr(errorMessage(e));
    }
  });
  const waiting = c.status === 'approved';
  // the title is live, another approved part is not: there is still something to copy and to look for
  const missing = partsMissing(c);
  const toDo = waiting || missing.length > 0;
  const heading = text ? newHeading(c.before, text) : '';
  const last = c.lastCheck ? lastCheckText(c.lastCheck, fmtDateTime(c.lastCheck.at), { atApproval: waiting && c.lastCheck.at === c.approvedAt, measuring: c.status === 'testing', title: titleWord(c) }) : null;
  return (
    <div className="space-y-4">
      {!waiting && <MeasuringNote change={c} />}
      {waiting && (
        <p className="flex items-start gap-1.5 text-sm text-ink">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good-text" aria-hidden />
          <span className="min-w-0">
            {c.restoresId ? 'The earlier text is ready to go back on the page.' : `Approved${c.approvedAt ? ` on ${fmtDate(c.approvedAt)}` : ''}${c.approvedBy ? ` by ${c.approvedBy}` : ''}.`} Now put it on your website: copy it, or send it to the person who
            looks after the website.
          </span>
        </p>
      )}
      {text ? (
        <>
          <dl className="space-y-3 rounded-lg border border-line px-3.5 py-3">
            <TextRow label="Title" value={text.title} copy="Copy title" />
            <TextRow label="Description" value={text.description} copy="Copy description" />
            {heading && <TextRow label="Main heading on the page" value={heading} copy="Copy heading" />}
          </dl>
          {toDo && (
            <div className="flex flex-wrap items-center gap-2">
              <CopyButton text={bothTexts(text)} label="Copy both" className="h-8 px-3 text-[13px]" />
              <a href={developerMail(page.url, c.before, text)} className={buttonClass('secondary', 'sm')}>
                <Mail className="size-3.5" aria-hidden />
                Send to my developer
              </a>
              <GuideButton id="change-title-description" vars={{ pageUrl: page.url, newTitle: text.title, newDescription: text.description }} />
            </div>
          )}
        </>
      ) : (
        <Callout tone="warning">The approved text could not be read. Reload the page to see it.</Callout>
      )}
      <Collapsible label="See the earlier text">
        <div className="pt-2">
          <TextNow before={c.before} label="Before" />
        </div>
      </Collapsible>
      <div aria-live="polite" className="space-y-2">
        {step.isPending && <Running>We are reading the page now.</Running>}
        {!step.isPending && last && <Callout tone={last.tone}>{last.text}</Callout>}
        {err && <Callout tone="critical">{err}</Callout>}
      </div>
      {/* a hold stops new work; looking whether the text is live is a read, so "check now" stays */}
      <Hold text={page.hold} />
      {toDo && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {can('member') && (
              <Button icon={<SearchCheck className="size-4" />} loading={step.isPending} onClick={() => void check()}>
                {waiting ? 'It is live, check now' : 'I added it, check now'}
              </Button>
            )}
            {canApprove && waiting && <Dismiss change={c} label="Do not use this text" onActed={onActed} />}
          </div>
          <p className="text-xs text-ink-3">We also look by ourselves once a day.</p>
        </>
      )}
      {!waiting && canApprove && !c.restoresId && <PutBack id={c.id} before={c.before} measuring onActed={onActed} />}
    </div>
  );
}

function TextRow({ label, value, copy }: { label: string; value: string; copy: string }) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <dt className="text-xs font-medium text-ink-3">{label}</dt>
        <dd className="mt-0.5 text-sm text-ink [overflow-wrap:anywhere]">{value}</dd>
      </div>
      <CopyButton text={value} label={copy} className="shrink-0 self-start max-md:h-9" />
    </div>
  );
}

/** The way back to the text the page had before: free, and a text to approve and publish like any other. */
export function PutBack({ id, before, wait = null, variant = 'secondary', measuring = false, onActed }: { id: string; before?: Snippet; wait?: string | null; variant?: 'primary' | 'secondary'; measuring?: boolean; onActed: () => void }) {
  const { org, site } = useSitePage();
  const step = useSnippetStep(org.id, site.id);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const go = useOneAtATime(async () => {
    setErr('');
    try {
      await step.mutateAsync({ id, step: 'restore' });
      setOpen(false);
      toast.success('The earlier text is ready', { description: "Approve it in the page's line, then put it on your website." });
      onActed();
    } catch (e) {
      setErr(errorMessage(e));
    }
  });
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <Button size="sm" variant={variant} icon={<Undo2 className="size-3.5" />} disabled={!!wait} onClick={() => setOpen(true)}>
        Put the earlier text back
      </Button>
      {wait && <span className="text-[13px] text-ink-2">{wait}</span>}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Put the earlier text back?"
        description={`We prepare the earlier title and description for you to approve and copy. Your website changes only when you or your developer put them there.${measuring ? ' The new text is then not measured any further.' : ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={step.isPending} onClick={() => void go()}>
              Prepare the earlier text
            </Button>
          </>
        }
      >
        {(before || err) && (
          <div className="space-y-3">
            {before && <TextNow before={before} label="Earlier text" />}
            {err && <Callout tone="critical">{err}</Callout>}
          </div>
        )}
      </Dialog>
    </div>
  );
}

/** Live: when Google read it and from when the result can be read. */
function MeasuringNote({ change: c }: { change: SnippetChangeView }) {
  return (
    <div className="space-y-2" aria-live="polite">
      <p className="text-sm text-ink">
        {`The ${partsMissing(c).length ? titleWord(c) : c.restoresId ? 'earlier text' : 'new text'} is on the page${c.liveAt ? ` since ${fmtDate(c.liveAt)}` : ''}.`}{' '}
        {c.crawledAt ? `Google read the page on ${fmtDate(c.crawledAt)}.` : 'We are waiting for Google to read the page again.'}
      </p>
      <p className="flex items-center gap-1 text-sm text-ink-2">
        {c.resultFrom ? `The result can be read from ${fmtDate(c.resultFrom)}.` : 'The date of the result shows here once Google has read the page.'}
        <InfoTip label="How we measure it">
          We compare the clicks before and after at the same places on the results page, and with your pages that did not change. Until then, please leave the title, the description and the page as they are.
        </InfoTip>
      </p>
      {!c.crawledAt && <GuideButton id="index-request-indexing" variant="link" label="Ask Google to read it sooner" vars={{ pageUrl: c.url }} />}
    </div>
  );
}
