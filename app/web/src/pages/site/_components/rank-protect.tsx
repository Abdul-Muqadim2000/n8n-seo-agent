import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { CalendarClock, CheckCircle2, Circle, Download, Hand, History, Info, PauseCircle, RefreshCw, ShieldCheck, TrendingDown, TrendingUp, Trophy, Wrench } from 'lucide-react';
import { formatCredits, type RankChoice, type RankStateView } from '@seo/shared';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { ChoiceCard, Input, Label, Select } from '@/components/ui/field';
import { Switch } from '@/components/ui/tabs';
import { Collapsible } from '@/components/insight/disclosure';
import { GuideButton } from '@/components/guide';
import { ApiRequestError, isConfirmCancelled, toastError } from '@/lib/api';
import { useOrgCtx, useSiteCtx } from '@/lib/context';
import { paths } from '@/lib/paths';
import { PRICES } from '@/lib/prices';
import { useLookAfter, useRankDecision, useRankStates, useReplanLadder, useRunByRequest, useSkipPlanned } from '@/lib/queries';
import {
  cardPromiseText,
  fallTitleOf,
  headStateOf,
  holdLineOf,
  howWeKnowLines,
  lookAfterErrorText,
  lookAfterLastText,
  lookAfterOffer,
  lookAfterThinText,
  lookAfterWhatText,
  lookAfterWhyText,
  orderedChoices,
  plannedRefreshText,
  rankChipOf,
  rankChoiceText,
  rankDecisionErrorText,
  rankLogOf,
  rankNeedsFix,
  rankProtectVisible,
  rankSeenText,
  refreshSuggestedText,
  refreshWaitText,
  remindRange,
  WAITING_CHIP,
  whatWeDidOf,
  type LookAfterEntry,
  type RankChip,
} from '@/lib/rank-protect';
import { hashId } from '@/lib/use-hash-open';
import { cn, fmtDate } from '@/lib/utils';
import { Panel } from './kit';

// RANK PROTECTION A3 (2026-12-16, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md C7, C9, C10): the client's screens over the engine's
// keyword states. Nothing here renders unless rank protection is ON for the website (off and the trial look exactly as before): the ladder
// detail carries `rank_states` only when on, and GET .../data/rank-states answers a client `{ mode: 'off', states: [] }` otherwise.

const CHIP_ICON: Record<RankChip['tone'], ReactNode> = {
  good: <CheckCircle2 className="size-3" aria-hidden />,
  warning: <TrendingDown className="size-3" aria-hidden />,
  serious: <TrendingDown className="size-3" aria-hidden />,
  critical: <TrendingDown className="size-3" aria-hidden />,
  accent: <TrendingUp className="size-3" aria-hidden />,
  neutral: <Circle className="size-3" aria-hidden />,
};
const iconOf = (c: RankChip) => (c.label === 'Top 3' ? <Trophy className="size-3" aria-hidden /> : c.label === 'Resting' ? <PauseCircle className="size-3" aria-hidden /> : c.label.startsWith('Refresh') || c.label.startsWith('Being watched') ? <RefreshCw className="size-3" aria-hidden /> : CHIP_ICON[c.tone]);

/** The state chip of one search, and "Waiting for your choice" beside it while a decision card is open. */
export function RankChips({ view, className }: { view: RankStateView; className?: string }) {
  const chip = rankChipOf(view);
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
      <span title={chip.hint} className="inline-flex">
        <Badge tone={chip.tone} icon={iconOf(chip)}>
          {chip.label}
        </Badge>
      </span>
      {view.needsDecision && (
        <span title={WAITING_CHIP.hint} className="inline-flex">
          <Badge tone={WAITING_CHIP.tone} icon={<Hand className="size-3" aria-hidden />}>
            {WAITING_CHIP.label}
          </Badge>
        </span>
      )}
    </span>
  );
}

/** "How we know": the one-line basis, then Google's own figures, where it ranked before and our latest check. */
export function HowWeKnow({ view, defaultOpen = false }: { view: RankStateView; defaultOpen?: boolean }) {
  const lines = howWeKnowLines(view, fmtDate);
  // REVIEW_VERIFY M-2: a confirmed fall never reads "too rarely to confirm" or "not a fall" here
  const hold = holdLineOf(view, fmtDate);
  return (
    <Collapsible label="How we know" openLabel="Hide how we know" defaultOpen={defaultOpen} icon={<Info className="size-3.5" aria-hidden />}>
      <div className="space-y-2 pt-2 text-[13px] leading-snug text-ink-2">
        {view.howWeKnow && <p>{view.howWeKnow}</p>}
        {hold && <p>{hold}</p>}
        {lines.length > 0 && (
          <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1">
            {lines.map((l) => (
              <div key={l.label} className="contents">
                <dt className="text-ink-3">{l.label}</dt>
                <dd className="tabular text-ink">{l.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Collapsible>
  );
}

/** The run a decision started: by its id (just started) or found by its reference (later visits). Nothing while it cannot be found. */
function RunLink({ runId, requestId }: { runId?: string | null; requestId?: string }) {
  const { org } = useOrgCtx();
  const q = useRunByRequest(org.id, runId ? '' : requestId ?? '');
  const id = runId || q.data?.id;
  if (!id) return null;
  return (
    <Link to={paths.run(org.id, id)} className="font-medium text-accent-text transition-colors duration-150 ease-brand hover:underline">
      Open the run
    </Link>
  );
}

/** "What we did": who chose what and when, the run of a refresh and what it was quoted at. */
export function WhatWeDid({ view, runId }: { view: RankStateView; runId?: string | null }) {
  const { org, can } = useOrgCtx();
  const { site } = useSiteCtx();
  const w = whatWeDidOf(view, fmtDate);
  if (!w) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-snug text-ink-2">
      <History className="size-3.5 shrink-0 text-ink-3" aria-hidden />
      <span>
        <span className="font-medium text-ink">What we did: </span>
        {w.text}
        {w.credits != null && w.credits > 0 ? ` ${formatCredits(w.credits)}.` : ''}
      </span>
      {(runId || w.requestId) && <RunLink runId={runId} requestId={w.requestId} />}
      {view.snapshot && can('member') && (
        <a
          href={`/api/orgs/${org.id}/sites/${site.id}/rank/page-versions/${encodeURIComponent(view.snapshot.id)}`}
          download
          className="inline-flex items-center gap-1 font-medium text-accent-text transition-colors duration-150 ease-brand hover:underline"
        >
          <Download className="size-3.5" aria-hidden />
          Download the page as it was
        </a>
      )}
    </p>
  );
}

/** Where a fix on the website is done when the page itself has a problem (no rewrite is offered then). */
function FixFirst({ view }: { view: RankStateView }) {
  const { org } = useOrgCtx();
  const { site } = useSiteCtx();
  const d = String(view.diagnosis || '').toUpperCase();
  const to = d === 'D2' ? paths.site(org.id, site.id, 'indexing') : d === 'D1B' ? paths.site(org.id, site.id, 'alerts') : `${paths.site(org.id, site.id, 'pipeline')}#site-tasks`;
  return (
    <ButtonLink to={to} size="sm" variant="secondary" icon={<Wrench className="size-4" />} className="self-start">
      {d === 'D2' ? 'Open Pages in Google' : d === 'D1B' ? 'Open Alerts' : 'Open Steps on your website'}
    </ButtonLink>
  );
}

export interface DecisionDone {
  runId?: string;
}

/**
 * The decision card of a fallen search (C9): what we see, how we know, the choices (the suggested one first, only when we are sure), the
 * credits of a refresh, a refresh that must wait with its date, a date for "Remind me", every refusal as a plain sentence.
 */
export function RankDecisionCard({ view, refreshCredits, lookAfterOn = false, onDone }: { view: RankStateView; refreshCredits: number | null; lookAfterOn?: boolean; onDone?: (d: DecisionDone) => void }) {
  const { org, can } = useOrgCtx();
  const { site } = useSiteCtx();
  const navigate = useNavigate();
  const decide = useRankDecision(org.id, site.id);
  const replan = useReplanLadder(org.id, site.id, view.ladderId || '-');
  const choices = orderedChoices(view);
  const [pick, setPick] = useState<RankChoice | null>(view.suggested && choices.includes(view.suggested) ? view.suggested : null);
  const [until, setUntil] = useState('');
  const [error, setError] = useState('');
  const range = useMemo(() => remindRange(), []);
  const member = can('member');
  const seen = rankSeenText(view, fmtDate);
  const wait = refreshWaitText(view.refreshWait, fmtDate, view.update);
  const busy = decide.isPending || replan.isPending;
  const suggestRefresh = refreshSuggestedText(view);

  const submit = () => {
    if (!pick) return;
    setError('');
    const label = rankChoiceText(pick, view).label;
    decide.mutate(
      // a bare date: the server reads it as 09:00 UTC that day, so the day chosen is the day we ask (review L2)
      { state_key: view.key, episode: view.episode, choice: pick, ...(pick === 'remind' && until ? { until } : {}) },
      {
        onSuccess: (r) => {
          if (r.run) {
            // only claim the copy we kept (review L4, G7)
            toast.success(r.run.snapshotStored === false ? 'The refresh has started. We could not read the page just now, so no copy of it was kept.' : 'The refresh has started. We kept a copy of the page as it is now: you can download it here.');
            onDone?.({ runId: r.run.id });
            return;
          }
          if (pick === 'replan') {
            // review M4: nothing is stored until the new plan has started; if it does not start, the card stays and says so
            const newLadder = () => navigate(paths.newLadder(org.id, site.id, { keyword: view.keyword }));
            if (!r.replan?.ladderId) return newLadder();
            if (!can('admin')) return setError('An owner or admin of your company starts a new plan for a keyword ladder. Nothing was saved: ask one of them, or choose another option.');
            replan.mutate(
              { rankDecision: { state_key: view.key, episode: view.episode } },
              {
                onSuccess: (x) => {
                  toast.success('A new plan is being made. This ladder stays as it is until the new plan is saved.');
                  navigate(paths.run(org.id, x.runId));
                },
                onError: (e) => {
                  if (e instanceof ApiRequestError && e.code === 'ladder_won') return newLadder();
                  setError(isConfirmCancelled(e) ? 'The new plan was not started, so nothing was saved. Check the warnings, then choose again.' : `The new plan could not start, so nothing was saved: ${e instanceof Error ? e.message : 'please try again.'}`);
                },
              },
            );
            return;
          }
          toast.success(`Saved: ${label}.`);
          onDone?.({});
        },
        onError: (e) => setError(rankDecisionErrorText(e, view, fmtDate)),
      },
    );
  };

  return (
    <div className="space-y-3 rounded-xl border border-warning/40 bg-warning-soft/40 p-4" role="group" aria-label={`Choose what to do about "${view.keyword}"`}>
      <div className="space-y-1">
        <p className="font-medium text-ink">{fallTitleOf(view)}</p>
        {view.refreshFailed && (
          <p className="text-[13px] leading-snug text-warning-text">
            The refresh started on {fmtDate(view.refreshFailed.at)} did not finish, so your page was not rewritten. You can choose again.
          </p>
        )}
        <p className="text-[13px] leading-snug text-ink-2">{cardPromiseText(lookAfterOn, !!view.googleThin)}</p>
        {seen && (
          <p className="text-[13px] leading-snug text-ink-2">
            <span className="font-medium text-ink">What we see: </span>
            {seen}
          </p>
        )}
      </div>
      <HowWeKnow view={view} />
      {/* REVIEW_SEO M5: when the suggestion is a refresh, say plainly that it rewrites the page and that its copy can be downloaded */}
      {suggestRefresh && <p className="text-[13px] leading-snug text-ink-2">{suggestRefresh}</p>}
      {rankNeedsFix(view) && <FixFirst view={view} />}
      {choices.length > 0 &&
        (member ? (
          <div role="radiogroup" aria-label="What should we do?" className="grid gap-2 sm:grid-cols-2">
            {choices.map((c) => {
              const t = rankChoiceText(c, view);
              const waits = c === 'refresh' && !!view.refreshWait;
              const price =
                c === 'refresh' ? (refreshCredits != null ? `Quoted at ${formatCredits(refreshCredits)}, charged when the run starts.` : 'Priced in credits before the run starts.') : c === 'replan' && view.ladderId ? `About ${PRICES.ladderStart()}.` : '';
              return (
                <ChoiceCard
                  key={c}
                  selected={pick === c}
                  onSelect={() => setPick(c)}
                  disabled={waits || busy}
                  title={t.label}
                  badge={view.suggested === c ? <Badge tone="accent">Our suggestion</Badge> : undefined}
                  description={
                    <>
                      {t.body}
                      {price && <span className="mt-1 block text-ink-3">{price}</span>}
                      {waits && <span className="mt-1 block text-warning-text">{wait}</span>}
                    </>
                  }
                />
              );
            })}
          </div>
        ) : (
          <div className="space-y-1 text-[13px] text-ink-2">
            <p>A member of your team chooses what to do. The choices:</p>
            <ul className="list-disc space-y-0.5 pl-5">
              {choices.map((c) => (
                <li key={c}>
                  {rankChoiceText(c, view).label}
                  {view.suggested === c ? ' (our suggestion)' : ''}
                </li>
              ))}
            </ul>
          </div>
        ))}
      {member && pick === 'remind' && (
        <div className="max-w-xs space-y-1">
          <Label htmlFor={`remind-${view.key}`} optional>
            Remind me on
          </Label>
          <Input id={`remind-${view.key}`} type="date" min={range.min} max={range.max} value={until} onChange={(e) => setUntil(e.target.value)} />
          <p className="text-xs text-ink-3">{String(view.diagnosis).toUpperCase() === 'D5' ? 'Leave it empty and we ask again when the update has ended.' : 'Leave it empty and we ask again in 2 weeks.'}</p>
        </div>
      )}
      {error && (
        <Callout tone="warning" className="py-2">
          {error}
        </Callout>
      )}
      {member && choices.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={!pick} loading={busy} onClick={submit} icon={pick === 'refresh' ? <RefreshCw className="size-4" /> : pick === 'snooze' || pick === 'remind' ? <CalendarClock className="size-4" /> : undefined}>
            {pick === 'refresh' ? `Refresh the page${refreshCredits != null ? ` (${formatCredits(refreshCredits)})` : ''}` : pick ? `Confirm: ${rankChoiceText(pick, view).label}` : 'Choose one above'}
          </Button>
          <GuideButton id="ranking-fell" variant="link" label="What each choice does" />
        </div>
      )}
    </div>
  );
}

/** One search: its chips, how we know, and the decision card or what we did. */
export function RankSearchRow({ view, refreshCredits, showKeyword = true, lookAfterOn = false }: { view: RankStateView; refreshCredits: number | null; showKeyword?: boolean; lookAfterOn?: boolean }) {
  const [done, setDone] = useState<DecisionDone>({});
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0" id={`rank-${view.key}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        {showKeyword && <span className="min-w-0 break-words text-sm font-medium text-ink">{view.keyword}</span>}
        <RankChips view={view} />
      </div>
      {view.planned && <PlannedRefresh view={view} />}
      {view.needsDecision && !done.runId ? (
        <RankDecisionCard view={view} refreshCredits={refreshCredits} lookAfterOn={lookAfterOn} onDone={setDone} />
      ) : (
        <>
          <WhatWeDid view={view} runId={done.runId} />
          {view.waitUntil && view.ladderId && <p className="text-[13px] leading-snug text-ink-2">Until you choose what to do, no new page of this ladder is written.</p>}
          {view.refreshFailed && !view.needsDecision && (
            <p className="text-[13px] leading-snug text-warning-text">The refresh started on {fmtDate(view.refreshFailed.at)} did not finish, so your page was not rewritten.</p>
          )}
          {!view.needsDecision && <HowWeKnow view={view} />}
        </>
      )}
    </li>
  );
}

/** A refresh Look after planned (C7.3, review M8): when it starts, and "Skip it" for a member until then. */
function PlannedRefresh({ view }: { view: RankStateView }) {
  const { org, can } = useOrgCtx();
  const { site } = useSiteCtx();
  const skip = useSkipPlanned(org.id, site.id);
  if (!view.planned) return null;
  const planned = view.planned;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-accent-soft/50 px-3 py-2 text-[13px] leading-snug text-ink-2">
      <span className="flex min-w-0 items-start gap-1.5">
        <CalendarClock className="mt-0.5 size-3.5 shrink-0 text-accent-text" aria-hidden />
        <span>{plannedRefreshText({ dueAt: planned.dueAt, url: view.targetUrl }, fmtDate)}</span>
      </span>
      {can('member') && (
        <Button
          size="sm"
          variant="secondary"
          loading={skip.isPending}
          onClick={() =>
            skip.mutate(planned.id, {
              onSuccess: () => toast.success('Skipped. Nothing on your page changes; choose what to do about the fall instead.'),
              onError: (e) => toastError(e),
            })
          }
        >
          Skip it
        </Button>
      )}
    </div>
  );
}

const ORDER = ['slipping', 'lost', 'watch', 'volatile', 'recovering', 'new', 'climbing', 'holding', 'won', 'parked'];
/** decisions first, then falls, then the rest in a calm order, then by keyword */
export const sortRankViews = (views: readonly RankStateView[]) =>
  [...views].sort((a, b) => Number(b.needsDecision) - Number(a.needsDecision) || (ORDER.indexOf(a.state) + 1 || 99) - (ORDER.indexOf(b.state) + 1 || 99) || a.keyword.localeCompare(b.keyword));

/** "Look after this ladder" (C7): off by default; offered once the main keyword held a top-10 place; owner / admin switch it. */
export function LookAfterControl({ ladderId, head, entry, canEdit }: { ladderId: string; head: RankStateView | null; entry: LookAfterEntry | null | undefined; canEdit: boolean }) {
  const { org } = useOrgCtx();
  const { site } = useSiteCtx();
  const save = useLookAfter(org.id, site.id, ladderId);
  const offer = lookAfterOffer({ mode: 'on', head, entry });
  const [cap, setCap] = useState(offer.kind === 'switch' ? offer.cap : 1);
  const [error, setError] = useState('');
  if (offer.kind === 'none') return null;
  const fell = !!head && (head.state === 'slipping' || head.state === 'lost');
  // the server's own verdict first (it knows the kill switch, the update and settle periods, the page gate), else the engine's flag
  const now = fell ? (entry?.now && entry.now !== 'off' ? lookAfterWhyText(entry.now) : '') || lookAfterWhyText(head!.lookAfterWhy) : '';
  const last = lookAfterLastText(entry?.last ?? null, fmtDate);
  // REVIEW_SEO M8: a main keyword Google shows too rarely: Look after never acts on it by itself, and the panel says so
  const thin = entry?.planned ? '' : lookAfterThinText(head);
  const send = (on: boolean, c: number) => {
    setError('');
    save.mutate(
      { on, cap: c },
      {
        onSuccess: (r) => toast.success(r.on ? 'Look after is on for this ladder.' : 'Look after is off for this ladder.'),
        onError: (e) => setError(lookAfterErrorText(e)),
      },
    );
  };
  return (
    <div className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-4" id="look-after">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
            <ShieldCheck className="size-4 text-accent-text" aria-hidden />
            Look after this ladder
            {offer.kind === 'switch' && offer.paused && (
              <Badge tone="warning" icon={<PauseCircle className="size-3" aria-hidden />}>
                Paused
              </Badge>
            )}
          </p>
          <p className="mt-0.5 text-[13px] leading-snug text-ink-3">{offer.kind === 'switch' ? lookAfterWhatText(cap) : offer.text}</p>
          {offer.kind === 'switch' && thin && <p className="mt-1 text-[13px] leading-snug text-warning-text">{thin}</p>}
        </div>
        {offer.kind === 'switch' && canEdit && <Switch checked={offer.on} disabled={save.isPending} onCheckedChange={(v) => send(v, cap)} label="Look after this ladder" />}
      </div>
      {offer.kind === 'switch' && (
        <>
          {offer.paused && <p className="text-[13px] leading-snug text-warning-text">{lookAfterWhyText('paused')} Switch it on again, or choose what to do below.</p>}
          {offer.on && entry?.planned ? (
            <p className="text-[13px] leading-snug text-ink-2">Right now: {plannedRefreshText(entry.planned, fmtDate)} See the search below.</p>
          ) : (
            offer.on && now && !thin && <p className="text-[13px] leading-snug text-ink-2">Right now: {now}</p>
          )}
          {last && <p className="text-[13px] leading-snug text-ink-3">{last}</p>}
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor={`look-after-cap-${ladderId}`} className="text-[13px]">
                Refreshes a month, at most
              </Label>
              <Select
                id={`look-after-cap-${ladderId}`}
                className="w-auto"
                value={String(cap)}
                disabled={save.isPending}
                onChange={(e) => {
                  const c = Number(e.target.value);
                  setCap(c);
                  if (offer.on) send(true, c);
                }}
              >
                {[0, 1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? '0 (only ask me)' : n}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <p className="text-[13px] text-ink-3">{offer.on ? 'On.' : 'Off.'} An owner or admin of your company can change it.</p>
          )}
        </>
      )}
      {error && (
        <Callout tone="warning" className="py-2">
          {error}
        </Callout>
      )}
    </div>
  );
}

/** The search's own log (the engine's events), newest first. */
function RankLog({ view }: { view: RankStateView }) {
  const lines = rankLogOf(view);
  if (!lines.length) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium tracking-[0.02em] text-ink-3 uppercase">What happened to "{view.keyword}"</p>
      <ol className="space-y-1">
        {lines.map((l, i) => (
          <li key={`${l.at}-${i}`} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-2 text-[13px] leading-snug">
            <span className="tabular text-ink-3">{l.at && Number.isFinite(Date.parse(l.at)) ? fmtDate(l.at) : '-'}</span>
            <span className="text-ink-2">{l.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A link to `#rank-protection` / `#look-after` lands on it once the panel has rendered (the page loads its data after the navigation). */
function useLandOnHash(ready: boolean) {
  const { hash } = useLocation();
  const id = hashId(hash);
  useEffect(() => {
    if (!ready || (id !== 'rank-protection' && id !== 'look-after')) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }, [ready, id]);
}

/**
 * The ladder page's rank protection (C10.4): its searches with their chips, the decision card of a fall, "What we did", the main keyword's log
 * and Look after. Nothing at all unless the server sent states (it sends them only when rank protection is on).
 */
export function LadderRankProtection({ ladderId, head, states }: { ladderId: string; head: string; states: RankStateView[] | undefined }) {
  const { org, can } = useOrgCtx();
  const { site } = useSiteCtx();
  const has = (states?.length ?? 0) > 0;
  const q = useRankStates(org.id, site.id, has);
  const show = has && !(q.data && q.data.mode !== 'on');
  useLandOnHash(show);
  if (!show) return null;
  const views = sortRankViews(states!);
  const headView = headStateOf(views, ladderId, head);
  const entry = q.data?.lookAfter.find((e) => e.ladderId === ladderId) ?? null;
  const lookAfterOn = !!entry?.on;
  // REVIEW_SEO M8: Look after on a main keyword Google shows too rarely does nothing by itself: the panel does not say it may
  const lookAfterActs = lookAfterOn && (!!entry?.planned || !headView?.googleThin);
  return (
    <section id="rank-protection" aria-label="Rankings of this ladder">
      <Panel
        icon={<ShieldCheck />}
        title="How this ladder's rankings hold"
        description={
          lookAfterActs
            ? 'Each search that ranked, whether it holds, and what happens when one falls. Look after may plan a refresh of the main page; it shows here 2 days before it starts, and you can skip it.'
            : 'Each search that ranked, whether it holds, and what happens when one falls. Nothing on a page that ranked is rewritten until you choose.'
        }
        actions={<GuideButton id="ranking-fell" variant="chip" label="How this works" />}
      >
        <div className="space-y-4">
          {q.data && <LookAfterControl ladderId={ladderId} head={headView} entry={entry} canEdit={can('admin')} />}
          <ul className="divide-y divide-line">
            {views.map((v) => (
              <RankSearchRow key={v.key} view={v} refreshCredits={q.data?.refreshCredits ?? null} lookAfterOn={lookAfterOn} />
            ))}
          </ul>
          {headView && <RankLog view={headView} />}
        </div>
      </Panel>
    </section>
  );
}

/** The Rankings page's list of protected searches (and the target of a site-wide card). Nothing unless rank protection is on. */
export function RankingsProtection() {
  const { org } = useOrgCtx();
  const { site } = useSiteCtx();
  const q = useRankStates(org.id, site.id);
  if (!q.data || !rankProtectVisible(q.data)) return null;
  return <RankingsProtectionList states={q.data.states} refreshCredits={q.data.refreshCredits} lookAfter={q.data.lookAfter} />;
}

/** the searches of one site-wide fall that are waiting for a choice are shown together under one line (review M3: one card per incident) */
export function groupRankViews(views: readonly RankStateView[]): { incident: string; views: RankStateView[] }[] {
  const out: { incident: string; views: RankStateView[] }[] = [];
  const at = new Map<string, number>();
  for (const v of views) {
    const inc = v.needsDecision && v.incident ? v.incident : '';
    if (inc && at.has(inc)) {
      out[at.get(inc)!]!.views.push(v);
      continue;
    }
    if (inc) at.set(inc, out.length);
    out.push({ incident: inc, views: [v] });
  }
  return out.map((g) => (g.incident && g.views.length < 2 ? { incident: '', views: g.views } : g));
}

export function RankingsProtectionList({ states, refreshCredits, lookAfter = [] }: { states: RankStateView[]; refreshCredits: number | null; lookAfter?: LookAfterEntry[] }) {
  useLandOnHash(states.length > 0);
  const views = sortRankViews(states);
  const groups = groupRankViews(views);
  const onFor = (v: RankStateView) => !!v.ladderId && !!lookAfter.find((e) => e.ladderId === v.ladderId)?.on;
  const open = views.filter((v) => v.needsDecision).length;
  return (
    <section id="rank-protection" aria-label="Searches that ranked">
      <Panel
        icon={<ShieldCheck />}
        iconTone={open ? 'warning' : 'blue'}
        title="Searches that ranked"
        description={
          open
            ? `${open === 1 ? 'One search needs' : `${open} searches need`} your choice. Nothing on a page that ranked is rewritten until you choose${lookAfter.some((e) => e.on) ? ', except a refresh Look after plans on a ladder where you switched it on (shown 2 days ahead, and you can skip it)' : ''}.`
            : 'Each search that ranked and whether it holds. A fall is called only when two of our checks or Google\'s own figures agree.'
        }
        actions={<GuideButton id="ranking-fell" variant="chip" label="How this works" />}
      >
        <ul className="divide-y divide-line">
          {groups.map((g) =>
            g.incident ? (
              <li key={`incident-${g.incident}`} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-medium text-ink">{g.views.length} searches fell in the same 2 weeks. Look at them together before you choose.</p>
                <ul className="divide-y divide-line border-l-2 border-warning/40 pl-3">
                  {g.views.map((v) => (
                    <RankSearchRow key={v.key} view={v} refreshCredits={refreshCredits} lookAfterOn={onFor(v)} />
                  ))}
                </ul>
              </li>
            ) : (
              <RankSearchRow key={g.views[0]!.key} view={g.views[0]!} refreshCredits={refreshCredits} lookAfterOn={onFor(g.views[0]!)} />
            ),
          )}
        </ul>
      </Panel>
    </section>
  );
}

/** The keyword dialog on Rankings: the search's chip and "How we know", when rank protection is on and the search has a state. */
export function RankStateOfKeyword({ keyword }: { keyword: string }) {
  const { org } = useOrgCtx();
  const { site } = useSiteCtx();
  const q = useRankStates(org.id, site.id);
  if (!q.data || !rankProtectVisible(q.data)) return null;
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const view = q.data.states.find((v) => norm(v.keyword) === norm(keyword));
  if (!view) return null;
  return (
    <div className="mb-4 space-y-2 rounded-lg bg-surface-2 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
        <span className="font-medium text-ink">How it holds</span>
        <RankChips view={view} />
      </div>
      {view.needsDecision ? (
        <p className="text-[13px] leading-snug text-ink-2">It fell and waits for your choice: close this and choose in Searches that ranked, on this page.</p>
      ) : (
        <>
          <WhatWeDid view={view} />
          <HowWeKnow view={view} />
        </>
      )}
    </div>
  );
}
