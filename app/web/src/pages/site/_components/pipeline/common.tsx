// Building blocks of the Pipeline page and the keyword-ladder page: time formats, status chips (always icon + word), the
// segmented page-progress bar, position changes in words.
import type { ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Circle,
  Ban,
  Clock,
  Gauge,
  Handshake,
  Hand,
  Hourglass,
  Inbox,
  Loader2,
  Link2,
  ListOrdered,
  Minus,
  PauseCircle,
  PenLine,
  PenSquare,
  Radar,
  Rocket,
  RotateCw,
  TrendingUp,
  Trophy,
  Wrench,
  Zap,
  Signpost,
} from 'lucide-react';
import { AUTOMATIONS, ladderStepName, PAGE_TYPE_VALUES, type AutomationId, type LadderCard, type LadderMode, type LadderPageState, type LadderStatus, type PageType, type PlanType, type PipelineData, type RankPoint, type ThisWeekItem } from '@seo/shared';
import { Badge, type Tone } from '@/components/ui/badge';
import { useSiteCtx } from '@/lib/context';
import { siteTimezone } from '@/lib/cycle-day';
import { cn } from '@/lib/utils';
import { sortByDate } from '../format';
import { OFF_CHART, plotPos } from '../positions';

export const AUTO_ICON: Record<AutomationId, ReactNode> = {
  ai_visibility: <Bot className="size-4" />,
  ai_pulse: <Radar className="size-4" />,
  ai_growth: <Rocket className="size-4" />,
  backlinks: <Link2 className="size-4" />,
  link_builder: <Handshake className="size-4" />,
  rank_tracker: <Activity className="size-4" />,
  site_tracker: <TrendingUp className="size-4" />,
  content_cadence: <PenSquare className="size-4" />,
  audit: <Gauge className="size-4" />,
};

// ---------- time, in the website's own time zone ----------
// Pre-launch run 2026-10-21 (Low): the Pipeline said "Every Wednesday at 06:00 (Asia/Dubai)" beside "Wed, Oct 28, 02:00 AM" in the
// viewer's browser zone, so one run read as two times. Every time on these screens is the website's (`tz`, from useSiteZone), and the
// panels name the zone. Without a zone (a screen outside one website) the browser's is used, as before.
const dtf = (o: Intl.DateTimeFormatOptions, tz?: string) => new Intl.DateTimeFormat(undefined, tz ? { ...o, timeZone: tz } : o);
/** "Mon 5 Oct, 17:00" */
export const fmtWhen = (iso: string, tz?: string) => dtf({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, tz).format(new Date(iso));
/** "Wednesday 7 October" */
export const fmtDayHead = (iso: string, tz?: string) => dtf({ weekday: 'long', day: 'numeric', month: 'long' }, tz).format(new Date(iso));
/** "Mon 5 Oct" */
export const fmtShortDay = (iso: string, tz?: string) => dtf({ weekday: 'short', day: 'numeric', month: 'short' }, tz).format(new Date(iso));
/** "17:00" */
export const fmtTime = (iso: string, tz?: string) => dtf({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, tz).format(new Date(iso));
/** The calendar day of a moment in the zone (groups a day's runs) */
export const dayKey = (iso: string, tz?: string) => dtf({ year: 'numeric', month: '2-digit', day: '2-digit' }, tz).format(new Date(iso));
/** The website's time zone (its own, else the engine's) */
export const useSiteZone = (): string => siteTimezone(useSiteCtx().site);
export const inDays = (iso: string) => {
  const d = Math.round((Date.parse(iso) - Date.now()) / 864e5);
  return d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`;
};
export const validDate = (iso: string | null | undefined): iso is string => !!iso && Number.isFinite(Date.parse(iso));

// ---------- what runs now and what comes next (LR28-U, client report 2026-11-28 issue 3) ----------
/** The one "Running now" chip of the Pipeline (This week, the hero, a check's card). */
export const RunningBadge = () => (
  <Badge tone="accent" icon={<Loader2 className="size-3 animate-spin" aria-hidden />}>
    Running now
  </Badge>
);

/**
 * LR28-U (issue 3, "like all the features are running"): the one reading of the week every Pipeline summary uses. The server lists a
 * check that is running in `thisWeek` at the time it started (in the past), so "the first row" is not "the next run": on a cycle day the
 * hero read "Next automatic run: Weekly site report, today 06:18" for a check that had been running since 06:18. Here a running check is
 * only ever "running", a past time is never "next", and the count of runs this week is the runs still to come.
 */
export function weekGlance(data: Pick<PipelineData, 'running'> & { week: ThisWeekItem[] }, now: number = Date.now()): { running: { automation: AutomationId; title: string; startedAt: string }[]; upcoming: ThisWeekItem[]; next: ThisWeekItem | null } {
  const titleOf = (id: AutomationId) => AUTOMATIONS.find((a) => a.id === id)?.title ?? id;
  const seen = new Set<AutomationId>();
  const running: { automation: AutomationId; title: string; startedAt: string }[] = [];
  for (const r of [...(data.running ?? []), ...data.week.filter((w) => w.running).map((w) => ({ automation: w.automation, startedAt: w.at }))]) {
    if (seen.has(r.automation)) continue;
    seen.add(r.automation);
    running.push({ automation: r.automation, title: titleOf(r.automation), startedAt: r.startedAt });
  }
  const upcoming = data.week.filter((w) => !w.running && validDate(w.at) && Date.parse(w.at) >= now).sort((a, b) => a.at.localeCompare(b.at));
  return { running, upcoming, next: upcoming[0] ?? null };
}

/** The engine's page type text ("Guide-style Service Page (...)") as one of the form's page types. */
export function asPageType(t: string): PageType {
  if ((PAGE_TYPE_VALUES as readonly string[]).includes(t)) return t as PageType;
  if (/pillar|hub/i.test(t)) return 'Pillar Page';
  if (/local/i.test(t)) return 'Local Page';
  if (/blog/i.test(t)) return 'Blog Post';
  if (/guide|compar/i.test(t)) return 'Guide';   // client report 2026-11-16: the engine's "Comparison Page" is a guide in the form
  if (/landing/i.test(t)) return 'Landing Page';
  if (/product/i.test(t)) return 'Product Page';
  return 'Service Page';
}

// ---------- ladder status, mode, plan ----------
export const LADDER_STATUS: Record<LadderStatus, { label: string; tone: Tone; icon: ReactNode; hint: string }> = {
  planning: { label: 'Planning', tone: 'neutral', icon: <ListOrdered className="size-3" aria-hidden />, hint: 'The plan is ready; no page written yet.' },
  writing: { label: 'Writing', tone: 'accent', icon: <PenLine className="size-3" aria-hidden />, hint: 'Pages are being written; none is live yet.' },
  climbing: { label: 'Climbing', tone: 'accent', icon: <TrendingUp className="size-3" aria-hidden />, hint: 'Pages are live and moving up on Google.' },
  won: { label: 'Won', tone: 'good', icon: <Trophy className="size-3" aria-hidden />, hint: 'The main keyword has been in the top 3 for four weekly checks; it is now checked every 4 weeks.' },
  paused: { label: 'Paused', tone: 'neutral', icon: <PauseCircle className="size-3" aria-hidden />, hint: 'No new pages; positions are still checked.' },
  queued: { label: 'Queued', tone: 'neutral', icon: <Clock className="size-3" aria-hidden />, hint: 'Starts when one of the active ladders is done or paused.' },
  stuck: { label: 'Stuck', tone: 'serious', icon: <AlertTriangle className="size-3" aria-hidden />, hint: 'No live page has improved for 8 weeks.' },
  needs_you: { label: 'Needs you', tone: 'warning', icon: <Hand className="size-3" aria-hidden />, hint: 'Something only you can do is holding it up.' },
  // CR23-L (2026-11-23): nothing planned or on its way while pages were left out
  no_pages_left: { label: 'No pages left', tone: 'warning', icon: <Signpost className="size-3" aria-hidden />, hint: 'Nothing is left to write: some pages were left out. Its page shows the ways forward.' },
  // rank protection (2026-12-15): display only, the main search had ranked and fell (confirmed); nothing is rewritten until you choose
  fell: { label: 'Fell', tone: 'warning', icon: <AlertTriangle className="size-3" aria-hidden />, hint: 'The main search ranked and then fell. Nothing is rewritten until you choose what to do, unless Look after is on for this ladder: then a planned refresh shows 2 days ahead and can be skipped.' },
};

export function LadderStatusBadge({ status, className }: { status: LadderStatus; className?: string }) {
  const s = LADDER_STATUS[status] ?? { label: String(status || 'Unknown'), tone: 'neutral' as Tone, icon: <Circle className="size-3" aria-hidden />, hint: '' };
  return (
    <span title={s.hint} className="inline-flex">
      <Badge tone={s.tone} icon={s.icon} className={className}>
        {s.label}
      </Badge>
    </span>
  );
}

export function ModeChip({ mode, className }: { mode: LadderMode; className?: string }) {
  const auto = mode !== 'manual';
  return (
    <span title={auto ? 'Auto: the system does the next step itself' : 'Manual: the system prepares each step and waits for your click'} className="inline-flex">
      <Badge icon={auto ? <Zap className="size-3" aria-hidden /> : <Hand className="size-3" aria-hidden />} className={className}>
        {auto ? 'Auto' : 'Manual'}
      </Badge>
    </span>
  );
}

export const PLAN_LABEL: Record<PlanType, string> = { direct: 'Direct', short: 'Short ladder', full: 'Full ladder' };
export const PLAN_HINT: Record<PlanType, string> = {
  direct: 'the main page first, a few supporting pages link to it',
  short: 'a few supporting pages, then the main page',
  full: 'rung by rung from easy to hard, the main page last',
};

/** "9-12" -> "9-12 months" */
export const monthsText = (m: string | null | undefined) => (m ? `${m.replace('-', '-')} months` : '');

export const rungLabel = (rung: number) => ladderStepName(rung);   // TR28-B (L1): the one shared name

// ---------- page states ----------
export const PAGE_STATE: Record<LadderPageState, { label: string; tone: Tone; icon: ReactNode }> = {
  published: { label: 'Live', tone: 'good', icon: <CheckCircle2 className="size-3" aria-hidden /> },
  waiting: { label: 'Written, publish it', tone: 'warning', icon: <Inbox className="size-3" aria-hidden /> },
  writing: { label: 'Being written', tone: 'accent', icon: <RotateCw className="size-3" aria-hidden /> },
  planned: { label: 'Planned', tone: 'neutral', icon: <Circle className="size-3" aria-hidden /> },
  gated: { label: 'Waits for support', tone: 'neutral', icon: <Hourglass className="size-3" aria-hidden /> },
  // R16: the keyword rule refused this planned page (a competitor's brand, a government portal, an off-topic search)
  set_aside: { label: 'Set aside', tone: 'warning', icon: <Ban className="size-3" aria-hidden /> },
  // LADDER PACKAGE (2026-11-09): our check advised against the page (written only after "Write it anyway"); its run stopped without a
  // result (closed, the next page goes on); a section of another page of the ladder
  stopped: { label: 'Stopped', tone: 'warning', icon: <Ban className="size-3" aria-hidden /> },
  failed: { label: 'Stopped without a result', tone: 'critical', icon: <Wrench className="size-3" aria-hidden /> },
  merged: { label: 'Part of another page', tone: 'neutral', icon: <ListOrdered className="size-3" aria-hidden /> },
};

/** B1 (pre-launch run 2026-10-21): a written draft the quality check refused is never "Written, publish it" */
export const NEEDS_FIX_STATE = { label: 'Needs your edits', tone: 'critical' as Tone, icon: <Wrench className="size-3" aria-hidden /> };

export function PageStateBadge({ state, needsFix, className }: { state: LadderPageState; needsFix?: boolean; className?: string }) {
  const s = state === 'waiting' && needsFix ? NEEDS_FIX_STATE : (PAGE_STATE[state] ?? PAGE_STATE.planned);
  return (
    <Badge tone={s.tone} icon={s.icon} className={className}>
      {s.label}
    </Badge>
  );
}

// ---------- positions ----------
/** Sparkline rows of a position history (oldest first); empty when no check ranked in the top 50 (a flat floor line says nothing). */
export function sparkRows(history: readonly RankPoint[] | null | undefined): { p: number | null }[] {
  const rows = sortByDate(history ?? [], (h) => h.checkedAt).map((h) => ({ p: plotPos(h.position) }));
  return rows.length > 1 && rows.some((r) => r.p != null && r.p < OFF_CHART) ? rows : [];
}

/** A Google position in words: null = never checked, 0 = not in the top 50, -1 = the check failed. */
export function positionWords(p: number | null | undefined): string {
  if (p == null) return 'Not checked yet';
  if (p < 0) return 'Check failed';
  if (p === 0) return 'Not in the top 50';
  return `#${Number.isInteger(p) ? p : p.toFixed(1)}`;
}

/** Positive = moved up. Arrow + words ("up 3"), never colour alone. */
export function PositionChange({ change, className }: { change: number | null | undefined; className?: string }) {
  if (change == null || !Number.isFinite(change)) return null;
  const n = Math.abs(change);
  const places = Number.isInteger(n) ? String(n) : n.toFixed(1);
  if (n < 0.05)
    return (
      <span className={cn('inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium text-ink-3', className)}>
        <Minus className="size-3.5" aria-hidden />
        no change
      </span>
    );
  const up = change > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium tabular', up ? 'text-good-text' : 'text-critical-text', className)}>
      <Icon className="size-3.5" aria-hidden />
      {up ? 'up' : 'down'} {places}
    </span>
  );
}

// ---------- page progress: published / waiting / being written / planned ----------
// An ordered progression, so one hue from dark (done) to light (started), and the neutral track for what is still planned.
const SEGMENTS: { key: 'published' | 'waiting' | 'writing' | 'planned'; label: string; color: string }[] = [
  { key: 'published', label: 'Published', color: 'var(--seq-6)' },
  { key: 'waiting', label: 'Written, waiting', color: 'var(--seq-4)' },
  { key: 'writing', label: 'Being written', color: 'var(--seq-2)' },
  { key: 'planned', label: 'Planned', color: 'var(--surface-3)' },
];

/** The page counts with the pages in no bucket (e.g. waiting for support) counted as planned, and the sentence screen readers hear. */
function progressOf(counts: LadderCard['counts']) {
  const known = counts.published + counts.waiting + counts.writing + counts.planned;
  const total = Math.max(counts.total || 0, known);
  const values = { ...counts, planned: counts.planned + Math.max(0, total - known) };
  const label = `${counts.published} of ${total} pages published, ${counts.waiting} written and waiting, ${counts.writing} being written, ${values.planned} planned`;
  return { total, values, label };
}

function ProgressLegend({ values, className }: { values: Record<(typeof SEGMENTS)[number]['key'], number>; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2', className)} aria-hidden>
      {SEGMENTS.map((s) => (
        <li key={s.key} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color, boxShadow: s.key === 'planned' ? 'inset 0 0 0 1px var(--line-strong)' : undefined }} />
          {s.label}
          <span className="font-medium tabular text-ink">{values[s.key]}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The climb as a staircase: one step per page of the plan, rising from the first page to the last, filled in the order the pages
 * move (published, written and waiting, being written, planned) with the same colours as the progress bar. Long plans (over 24
 * pages) fall back to the bar. The counts are in the legend and in the label screen readers hear.
 */
export function LadderClimb({ counts, className, legend = true, height = 44 }: { counts: LadderCard['counts']; className?: string; legend?: boolean; height?: number }) {
  const { total, values, label } = progressOf(counts);
  if (total === 0 || total > 24) return <LadderProgress counts={counts} className={className} legend={legend} />;
  const steps = SEGMENTS.flatMap((s) => Array.from({ length: values[s.key] }, () => s));
  return (
    <div className={className}>
      <div className="flex items-end gap-[3px]" style={{ height }} role="img" aria-label={label}>
        {steps.map((s, i) => (
          <span
            key={i}
            className="min-w-1.5 max-w-7 flex-1 rounded-t-[3px] transition-[height] duration-500 ease-brand"
            style={{ height: `${Math.round(((i + 1) / steps.length) * 72 + 28)}%`, background: s.color, boxShadow: s.key === 'planned' ? 'inset 0 0 0 1px var(--line-strong)' : undefined }}
          />
        ))}
      </div>
      {legend && <ProgressLegend values={values} className="mt-2.5" />}
    </div>
  );
}

/** The main keyword's Google position as a pill: green in the top 10, blue in the top 50, grey when not ranked or not checked. */
export function PositionPill({ position, className }: { position: number | null | undefined; className?: string }) {
  const ranked = position != null && position > 0;
  const top10 = ranked && position <= 10;
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold tabular',
        top10 ? 'bg-good-soft text-good-text' : ranked ? 'bg-accent-soft text-accent-text' : 'bg-surface-2 text-ink-2',
        className,
      )}
    >
      {top10 ? <Trophy className="size-3.5 shrink-0" aria-hidden /> : ranked ? <TrendingUp className="size-3.5 shrink-0" aria-hidden /> : position == null ? <Clock className="size-3.5 shrink-0" aria-hidden /> : <Minus className="size-3.5 shrink-0" aria-hidden />}
      {positionWords(position)}
    </span>
  );
}

/** The status colour of a ladder for the stripe on its card's edge (the status badge carries the word and the icon). */
export const STATUS_STRIPE: Record<LadderStatus, string> = {
  planning: 'bg-line-strong',
  writing: 'bg-accent',
  climbing: 'bg-accent',
  won: 'bg-good',
  paused: 'bg-line-strong',
  queued: 'bg-line-strong',
  stuck: 'bg-serious',
  needs_you: 'bg-warning',
  no_pages_left: 'bg-warning',
  fell: 'bg-warning',
};

export function LadderProgress({ counts, className, legend = true }: { counts: LadderCard['counts']; className?: string; legend?: boolean }) {
  const { total, values, label } = progressOf(counts);
  return (
    <div className={className}>
      <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={label}>
        {total === 0 ? (
          <span className="h-full w-full bg-surface-3" />
        ) : (
          SEGMENTS.filter((s) => values[s.key] > 0).map((s) => <span key={s.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: values[s.key], flexBasis: 0, background: s.color }} />)
        )}
      </div>
      {legend && <ProgressLegend values={values} className="mt-2" />}
    </div>
  );
}
