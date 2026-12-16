import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import {
  Activity,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileText,
  FlaskConical,
  Hand,
  Hourglass,
  Inbox,
  ListOrdered,
  MousePointerClick,
  PenLine,
  PenSquare,
  ScanSearch,
  SearchX,
  TrendingDown,
  TrendingUp,
  Trophy,
  Signpost,
} from 'lucide-react';
import { CHANGE_TEST_METHOD, CHANGE_VERDICT_TONES, compactNumber, ladderStepName, noPositionReason, type LadderDetail, type LadderPage, type LadderTimelineEvent } from '@seo/shared';
import { formatCredits } from '@/lib/credits';
import { AnnotationLegend, ChartCard, LineageNote, Sparkline, TimeSeriesChart } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { PageHeader } from '@/components/ui/misc';
import { CountUp, HeroNextStep, HeroStat, IconTile, Stagger, SummaryHero } from '@/components/insight';
import { ApiRequestError } from '@/lib/api';
import { useOrgCtx, useSiteCtx } from '@/lib/context';
import { useCycleDay } from '@/lib/cycle-day';
import { paths } from '@/lib/paths';
import { useLadder } from '@/lib/queries';
import { cn, fmtAgo, fmtDate, fmtDay } from '@/lib/utils';
import { StageGlyph } from '@/components/reports/meta';
import { plural, sortByDate } from './_components/format';
import { PositionHistoryCard, type HistoryLine } from './_components/history';
import { ranked } from './_components/positions';
import { Climb } from './_components/pipeline/climb';
import { WaysForward } from './_components/pipeline/ways-forward';
import { LadderStatusBadge, ModeChip, monthsText, PLAN_HINT, PLAN_LABEL, PositionChange, positionWords, fmtShortDay, sparkRows, useSiteZone, validDate } from './_components/pipeline/common';
import { DeleteLadderButton, LadderModeSwitch, LadderPauseButton, MODE_HELP } from './_components/pipeline/controls';
import { HeroMeter, WarnLine } from './_components/pipeline/home';
import { Panel } from './_components/kit';
import { WriteNowDialog, type WriteNowItem } from './_components/pipeline/WriteNowDialog';
import { LadderRankProtection } from './_components/rank-protect';
import { BEFORE_PUBLISH_NOTE, trafficHint } from './_components/pipeline/rank-notes';
import { DetailsDisclosure } from '@/components/insight/once';
import { simplifyOn } from '@/lib/flags';

// One keyword ladder (PIPELINE_FEATURE_SPEC.md §4.2): the main keyword, the climb from easy pages to the main page, what happened and
// what comes next, the results on Google and in Search Console, and the ladder's reports.

export default function LadderPage() {
  const { ladderId = '' } = useParams();
  const { org } = useOrgCtx();
  const { site } = useSiteCtx();
  const q = useLadder(org.id, site.id, ladderId);
  const back = (
    <Link to={`${paths.site(org.id, site.id, 'pipeline')}#ladders-heading`} className="group inline-flex items-center gap-1 transition-colors duration-150 ease-brand hover:text-accent-text">
      <ArrowLeft className="size-3.5 transition-transform duration-200 ease-brand group-hover:-translate-x-0.5" aria-hidden />
      Back to keyword ladders
    </Link>
  );

  if (q.data) return <Ladder ladder={q.data} back={back} />;
  if (q.isError && q.error instanceof ApiRequestError && q.error.status === 404)
    return (
      <EmptyState
        titleAs="h1"
        icon={<SearchX className="size-5" />}
        title="This keyword ladder was not found"
        description="It may have been deleted, or it belongs to another website."
        action={<ButtonLink to={paths.site(org.id, site.id, 'pipeline')}>Back to the Pipeline</ButtonLink>}
      />
    );
  if (q.isError)
    return (
      <div>
        <div className="mb-4 text-[13px] font-medium text-ink-3">{back}</div>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} titleAs="h1" />
      </div>
    );
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-[300px] rounded-xl" />
      <Skeleton className="h-80 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}

function Ladder({ ladder: l, back }: { ladder: LadderDetail; back: ReactNode }) {
  const { can } = useOrgCtx();
  const tz = useSiteZone();
  const admin = can('admin');
  const [writing, setWriting] = useState<WriteNowItem | null>(null);
  const series = sparkRows(l.headSeries);
  const rankFirst = (l.rank_states ?? []).some((v) => v.needsDecision);
  // LT-TR-B1: never "Not checked yet" for a main keyword that was checked: the shared reason (its note below says why)
  const headWhy = l.headPosition == null ? noPositionReason(((l.pages ?? []).find((p) => p.keyword.toLowerCase() === l.head.toLowerCase()) ?? (l.pages ?? []).find((p) => p.rung >= 4))?.history) : null;
  const liveHint = [l.counts.waiting ? `${l.counts.waiting} waiting for you to publish` : '', l.counts.writing ? `${l.counts.writing} being written` : '', l.counts.planned ? `${l.counts.planned} planned` : '', l.counts.leftOut ? `${l.counts.leftOut} left out` : ''].filter(Boolean).join(' · ');
  const meta = [
    l.country,
    // a plan without supporting pages (narrow topic: no long-tail keywords in the data) is the main page only, written first
    l.planType ? `${PLAN_LABEL[l.planType]}: ${l.pages.length > 0 && l.pages.every((p) => p.rung >= 4) ? 'the main page only for now (no supporting keywords in the data)' : PLAN_HINT[l.planType]}` : '',
    validDate(l.startDate) ? `started ${fmtDate(l.startDate)}` : '',
    monthsText(l.months) ? `expected ${monthsText(l.months)}` : '',
  ].filter(Boolean);

  return (
    <div>
      <PageHeader
        eyebrow={back}
        icon={<TrendingUp />}
        title={l.head}
        description={
          <>
            <span className="block text-ink-3">Keyword ladder · {meta.join(' · ')}</span>
            {l.market?.note && <span className="mt-1 block text-[13px] text-warning-text [overflow-wrap:anywhere]">{l.market.note}</span>}
            <span className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <LadderStatusBadge status={l.status} />
              {!admin && <ModeChip mode={l.mode} />}
            </span>
          </>
        }
        actions={
          admin && (
            <div className="flex flex-col items-start gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <LadderModeSwitch ladder={l} size="md" />
                <LadderPauseButton ladder={l} />
                <DeleteLadderButton ladder={l} />
              </div>
              <p className="text-xs text-ink-3">
                {MODE_HELP[l.mode]} Priority {l.priority}: change it on the Pipeline page.
              </p>
            </div>
          )
        }
      />
      <Stagger className="space-y-6">
        {(l.overlaps ?? []).length > 0 && (
          <div className="space-y-1 rounded-xl border border-warning/40 bg-warning-soft/50 px-4 py-3">
            {(l.overlaps ?? []).map((o) => (
              <WarnLine key={o.ladderId}>
                Overlap: shares {o.keywords.length === 1 ? 'a keyword' : `${o.keywords.length} keywords`} with the ladder "{o.head}" ({o.keywords.slice(0, 4).join(', ')}
                {o.keywords.length > 4 ? ' and more' : ''}). Two pages for one search compete with each other.
              </WarnLine>
            ))}
          </div>
        )}

        <SummaryHero
          tone="blue"
          eyebrow={
            <>
              <span className="font-mono tracking-[0.02em] uppercase">Keyword ladder</span>
              <span aria-hidden>·</span>
              <span>Priority {l.priority}</span>
            </>
          }
          title={ladderHeadline(l)}
          description={
            <>
              {l.statusText && <span className="block">{l.statusText}</span>}
              <span className={l.statusText ? 'mt-1 block' : 'block'}>
                Credits used so far {formatCredits(l.creditsSoFar)} · about {formatCredits(l.monthlyCredits)} a month from now on
                {l.expectedVisitsTop3 ? ` · about ${compactNumber(l.expectedVisitsTop3)} visits a month once the main keyword is in the top 3` : ''}
              </span>
            </>
          }
          aside={
            <HeroNextStep
              icon={NEXT_ICON[l.next?.kind ?? 'none'] ?? <CalendarClock />}
              eyebrow={validDate(l.next?.at) ? `Next step · ${fmtShortDay(l.next.at, tz)} · ${fmtAgo(l.next.at)}` : 'Next step'}
              title={l.next?.text || 'Nothing planned'}
            />
          }
          stats={
            <>
              <HeroStat
                label="Main keyword on Google"
                value={l.headPosition != null && l.headPosition > 0 ? positionWords(l.headPosition) : <span className="block text-lg leading-snug">{headWhy && headWhy.kind !== 'never' ? 'Not known yet' : positionWords(l.headPosition)}</span>}
                delta={
                  l.headChange != null && Number.isFinite(l.headChange) ? (
                    <span className="inline-flex rounded-md bg-surface px-1.5 py-0.5">
                      <PositionChange change={l.headChange} />
                    </span>
                  ) : l.headChangeNote ? (
                    // RANK PROTECTION C1.3: a fall seen in one reading is said in words, never shown as a drop
                    <span className="inline-flex rounded-md bg-surface px-1.5 py-0.5 text-xs font-medium text-ink-3">{l.headChangeNote}</span>
                  ) : undefined
                }
                trend={series.length > 1 ? <Sparkline data={series} dataKey="p" invert /> : undefined}
                hint={
                  l.top3 > 0 || l.headNote ? (
                    <>
                      {l.top3 > 0 && <span className="block">{`${plural(l.top3, 'page')} of this ladder in the top 3`}</span>}
                      {l.headNote && <span className="mt-1 block text-[11px] leading-snug">{l.headNote}</span>}
                    </>
                  ) : undefined
                }
              />
              <HeroStat
                label="Pages live"
                value={`${l.counts.published} of ${l.counts.total}`}
                hint={
                  <>
                    <HeroMeter value={l.counts.total ? (l.counts.published / l.counts.total) * 100 : 0} label="Pages live" />
                    {liveHint && <span className="mt-1.5 block">{liveHint}</span>}
                  </>
                }
              />
              <HeroStat label="Pages in the top 10" value={<CountUp value={l.top10} />} hint={`${l.top3} in the top 3`} />
              <HeroStat
                label="Clicks, last 28 days"
                value={<CountUp value={l.traffic?.clicks28d ?? 0} format={compactNumber} />}
                hint={trafficHint(l)}
              />
            </>
          }
        />

        {/* RANK PROTECTION A3 (2026-12-16): a fall that waits for your choice comes before the climb; otherwise after it (on only: renders nothing else) */}
        {rankFirst && <LadderRankProtection ladderId={l.id} head={l.head} states={l.rank_states} />}

        <Climb ladder={l} onWrite={setWriting} />

        {/* CR23-L (2026-11-23): no pages left (or stuck): what was left out and the ways forward */}
        {l.waysForward && <WaysForward ladder={l} onWrite={setWriting} />}

        {!rankFirst && <LadderRankProtection ladderId={l.id} head={l.head} states={l.rank_states} />}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] xl:items-start">
          <Timeline events={l.timeline ?? []} />
          <div className="min-w-0 space-y-4">
            <PositionResults ladder={l} />
            <Traffic ladder={l} />
            <ChangeReadings ladder={l} />
          </div>
        </div>

        <Reports ladder={l} />
      </Stagger>

      {writing && <WriteNowDialog item={writing} onClose={() => setWriting(null)} />}
    </div>
  );
}

const NEXT_ICON: Record<LadderDetail['next']['kind'], ReactNode> = {
  write: <PenSquare />,
  publish: <Inbox />,
  approve: <Hand />,
  check: <Activity />,
  wait: <Hourglass />,
  none: <CheckCircle2 />,
  add_pages: <Signpost />,   // CR23-L
};

/** The hero's headline: how many pages are live and where the main keyword stands. */
function ladderHeadline(l: LadderDetail): string {
  const p = l.headPosition;
  const where = p == null ? 'not checked on Google yet' : p < 0 ? 'its last Google check failed' : p === 0 ? 'not in the top 50 yet' : `at ${positionWords(p)} on Google`;
  if (!l.counts.total) return `The plan has no pages yet; the main keyword is ${where}`;
  return `${l.counts.published} of ${plural(l.counts.total, 'page')} live; the main keyword is ${where}`;
}

// ---------- timeline ----------
const EVENT_ICON: Record<LadderTimelineEvent['kind'], ReactNode> = {
  planned: <ListOrdered className="size-3.5" />,
  written: <PenLine className="size-3.5" />,
  published: <CheckCircle2 className="size-3.5" />,
  top10: <TrendingUp className="size-3.5" />,
  top3: <Trophy className="size-3.5" />,
  drop: <TrendingDown className="size-3.5" />,
  next: <CalendarClock className="size-3.5" />,
};

function Timeline({ events }: { events: LadderTimelineEvent[] }) {
  const day = useCycleDay();
  const past = sortByDate(
    events.filter((e) => !e.future),
    (e) => e.at,
  );
  const future = sortByDate(
    events.filter((e) => e.future),
    (e) => e.at,
  );
  const row = (e: LadderTimelineEvent, i: number) => (
    <li key={`${e.kind}-${e.at}-${i}`} className="relative grid grid-cols-[4.5rem_1.5rem_minmax(0,1fr)] items-start gap-x-2 py-1.5">
      <span className={cn('pt-0.5 text-xs tabular', e.future ? 'text-ink-3' : 'text-ink-2')}>{validDate(e.at) ? fmtDay(e.at) : '-'}</span>
      <span
        className={cn(
          'relative z-[1] flex size-6 items-center justify-center rounded-full border ring-4 ring-surface',
          e.future ? 'border-dashed border-line-strong bg-surface text-ink-3' : e.kind === 'drop' ? 'border-transparent bg-critical-soft text-critical-text' : e.kind === 'top3' || e.kind === 'top10' || e.kind === 'published' ? 'border-transparent bg-good-soft text-good-text' : 'border-transparent bg-accent-soft text-accent-text',
        )}
        aria-hidden
      >
        {EVENT_ICON[e.kind]}
      </span>
      <span className={cn('min-w-0 break-words pt-0.5 text-[13px] leading-snug', e.future ? 'text-ink-3' : 'text-ink')}>
        {e.text}
        {e.detected && (
          <Badge tone="good" icon={<ScanSearch className="size-3" aria-hidden />} className="ml-1.5 align-middle">
            Found automatically
          </Badge>
        )}
      </span>
    </li>
  );
  return (
    <Panel icon={<CalendarClock />} title="Timeline" description={`What happened so far and what comes next ${day.name ? `on the ${day.name}s ahead` : 'in the weeks ahead'}.`}>
      {!events.length ? (
        <p className="text-sm text-ink-3">Nothing yet: the plan, written pages, publishing and Google milestones show up here.</p>
      ) : (
        <ol className="relative before:absolute before:bottom-3 before:left-[calc(4.5rem+0.5rem+0.75rem)] before:top-3 before:w-px before:bg-line" aria-label="Timeline">
          {past.map(row)}
          <li className="relative my-2 grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-2" aria-label={`Today, ${fmtDate(new Date())}`}>
            <span className="inline-flex h-5 w-fit items-center rounded-full bg-accent px-2 text-[11px] font-semibold text-accent-ink">Today</span>
            <span className="h-0.5 rounded-full bg-accent" aria-hidden />
          </li>
          {future.length ? future.map(row) : <li className="py-1.5 pl-[5rem] text-[13px] text-ink-3">Nothing scheduled for this ladder.</li>}
        </ol>
      )}
    </Panel>
  );
}

// ---------- results ----------
/** The main keyword plus the best-placed page of each supporting rung (at most 4 lines). */
function resultLines(l: LadderDetail): HistoryLine[] {
  const lines: HistoryLine[] = [];
  const head = l.headSeries?.length ? l.headSeries : (l.pages ?? []).find((p) => p.rung >= 4)?.history ?? [];
  if (head.length) lines.push({ key: 'head', label: `Main keyword: ${l.head}`, history: head, slot: 0 });
  for (const rung of [1, 2, 3]) {
    const pages = (l.pages ?? []).filter((p) => p.rung === rung && p.history?.length && p.keyword !== l.head);
    if (!pages.length) continue;
    const best = [...pages].sort((a, b) => score(a) - score(b))[0];
    lines.push({ key: `r${rung}`, label: `${ladderStepName(rung)}: ${best.keyword}`, history: best.history, slot: rung });
  }
  return lines.slice(0, 5);
}
const score = (p: LadderPage) => (ranked(p.position) ? p.position : ranked(p.bestPosition) ? 100 + p.bestPosition : 1000 - (p.history?.length ?? 0));

function PositionResults({ ladder: l }: { ladder: LadderDetail }) {
  const lines = useMemo(() => resultLines(l), [l]);
  const day = useCycleDay();
  // every check "not in the top 50": a chart of lines on the floor says nothing
  if (!lines.some((x) => x.history.some((h) => h.position > 0))) {
    const checks = [...new Set(lines.flatMap((x) => x.history.map((h) => String(h.checkedAt).slice(0, 10))))].sort();
    // UX-3: with simplify on, the first line stays and the "how to read this" part folds under its own toggle (off: as before)
    const notYet = `Checked ${checks.length === 1 ? 'once' : `on ${checks.length} days`} since ${fmtDate(checks[0])}.`;
    const howToRead = `Pages usually need a few weeks after they go live; the easy pages show up first. The chart starts with the first page in the top 50. Open a page in the climb above to see what Google showed in our check and to open the same search yourself.${lines.some((x) => x.history.some((h) => h.beforePublish)) ? ` ${BEFORE_PUBLISH_NOTE}` : ''}${l.headNote ? ` ${l.headNote}` : ''}`;
    const fold = checks.length > 0 && simplifyOn();
    return (
      <Panel icon={<TrendingUp />} title="Position on Google over time" flush>
        <EmptyState
          className="py-8"
          icon={<TrendingUp className="size-5" />}
          title={checks.length ? 'Not in the top 50 yet' : 'No Google checks yet'}
          description={
            checks.length
              ? fold
                ? notYet
                : `${notYet} ${howToRead}`
              : `The rank check runs ${day.every}. Positions show up here once the ladder's pages are checked.`
          }
          action={
            fold ? (
              <DetailsDisclosure label="How to read this" openLabel="Hide" contentClassName="text-center">
                <p className="mx-auto max-w-md pt-2 text-sm leading-relaxed text-ink-2">{howToRead}</p>
              </DetailsDisclosure>
            ) : undefined
          }
        />
      </Panel>
    );
  }
  const before = lines.some((x) => x.history.some((h) => h.beforePublish));
  return (
    <PositionHistoryCard
      title="Position on Google over time"
      description={`The main keyword and the best page of each rung, per weekly check (1 = top of Google). Points on the bottom line were not in the top 50.${before ? ` ${BEFORE_PUBLISH_NOTE}` : ''}`}
      lines={lines}
      height={260}
    />
  );
}

function Traffic({ ladder: l }: { ladder: LadderDetail }) {
  const points = sortByDate(l.traffic?.points ?? [], (p) => p.periodEnd);
  if (!points.length)
    return (
      <Panel icon={<MousePointerClick />} title="Visits from Google" flush>
        <EmptyState
          className="py-8"
          icon={<MousePointerClick className="size-5" />}
          title="No clicks yet"
          description="Clicks and impressions of the ladder's live pages show up here once Search Console reports them, usually a few weeks after a page is published."
        />
      </Panel>
    );
  const rows = points.map((p) => ({ periodEnd: p.periodEnd, clicks: p.clicks, impressions: p.impressions }));
  const table = (key: 'clicks' | 'impressions', label: string) => ({
    columns: [
      { key: 'periodEnd', label: 'Period ending', format: (v: unknown) => fmtDate(String(v)) },
      { key, label, align: 'right' as const, format: (v: unknown) => compactNumber(Number(v)) },
    ],
    rows: [...rows].reverse(),
  });
  const lin = l.lineage?.find((x) => /^Clicks and impressions/.test(x.figure));
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ChartCard
        title={<ChartTitle icon={<MousePointerClick />}>Clicks from Google</ChartTitle>}
        description="Visits to the ladder's pages, per period"
        table={table('clicks', 'Clicks')}
        footer={
          <div className="space-y-1.5">
            <AnnotationLegend annotations={l.annotations} data={rows} xKey="periodEnd" />
            <LineageNote lineage={lin} />
          </div>
        }
      >
        <TimeSeriesChart data={rows} xKey="periodEnd" series={[{ key: 'clicks', label: 'Clicks' }]} height={180} area annotations={l.annotations} />
      </ChartCard>
      <ChartCard title={<ChartTitle icon={<Eye />}>Times shown on Google</ChartTitle>} description="Impressions of the ladder's pages, per period" table={table('impressions', 'Impressions')}>
        <TimeSeriesChart data={rows} xKey="periodEnd" series={[{ key: 'impressions', label: 'Impressions', color: 'var(--series-1)' }]} height={180} area annotations={l.annotations} />
      </ChartCard>
    </div>
  );
}

/**
 * G12 (2026-10-13, FIX_PLAN; criterion 3.4): what publishing each of this ladder's pages did, against the site's other pages over the
 * same weeks. Graded wording only: a control group narrows the alternatives, it never proves a cause.
 */
function ChangeReadings({ ladder: l }: { ladder: LadderDetail }) {
  const tests = l.changeTests ?? [];
  if (!tests.length) return null;
  return (
    <Panel
      icon={<FlaskConical />}
      title="Did publishing these pages help?"
      description="Each page's own move on Google, minus what the rest of the website did over the same weeks."
      info={CHANGE_TEST_METHOD}
      footer={<LineageNote lineage={l.lineage?.find((x) => /^Did publishing/.test(x.figure))} />}
    >
      <ul className="divide-y divide-line">
        {tests.map((t) => (
          <li key={`${t.url}|${t.t0}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0">
            <span className="flex min-w-0 flex-col">
              <a href={t.url} target="_blank" rel="noopener noreferrer" className="truncate text-[13px] text-accent-text transition-colors duration-150 ease-brand hover:underline" title={t.url}>
                {t.keyword || t.url}
              </a>
              <span className="text-[11px] leading-snug text-ink-3">
                {t.change === 'rewritten' ? 'Rewritten' : 'Published'} {validDate(t.t0) ? fmtDate(t.t0) : t.t0}
                {t.weeks ? ` · ${plural(t.weeks, 'week')} ago` : ''}
                {t.note ? ` · ${t.note}` : ''}
              </span>
            </span>
            <Badge tone={CHANGE_VERDICT_TONES[t.verdict] === 'good' ? 'good' : 'neutral'}>{t.verdictLabel}</Badge>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ---------- reports ----------
function Reports({ ladder: l }: { ladder: LadderDetail }) {
  const { org } = useOrgCtx();
  const reports = sortByDate(l.reports ?? [], (r) => r.receivedAt, 'desc');
  return (
    <Panel icon={<FileText />} title="Reports of this ladder" description="The ladder plan, the pages written for it and the weekly rank checks.">
        {!reports.length ? (
          <p className="text-sm text-ink-3">No reports yet for this ladder.</p>
        ) : (
          <ul className="divide-y divide-line">
            {reports.map((r) => (
              // the title link covers the row
              <li key={r.id} className="group relative -mx-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-lg px-2 py-2.5 transition-colors duration-150 ease-brand hover:bg-surface-2/60">
                <span className="flex min-w-0 items-center gap-3">
                  <StageGlyph stage={r.stage} size="sm" report={r} />
                  <Link to={paths.report(org.id, r.id)} className="min-w-0 text-sm font-medium text-ink transition-colors duration-150 ease-brand after:absolute after:inset-0 after:rounded-lg group-hover:text-accent-text">
                    {r.title}
                  </Link>
                </span>
                <span className="text-xs text-ink-3">
                  {r.scheduled ? 'automatic · ' : ''}
                  {fmtDate(r.receivedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
    </Panel>
  );
}

/** A chart card title with its icon tile. */
function ChartTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-3">
      <IconTile size="sm">{icon}</IconTile>
      <span className="min-w-0">{children}</span>
    </span>
  );
}
