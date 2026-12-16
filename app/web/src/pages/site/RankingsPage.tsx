import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Activity, ArrowDownRight, ArrowRight, ArrowUpDown, ArrowUpRight, BarChart3, Check, Circle, ExternalLink as ExternalIcon, Flag, History, Hourglass, Info, LineChart, ListOrdered, Loader, PenSquare, Plus, Send, TrendingUp, X } from 'lucide-react';
import { COMPETITOR_ROLE_LABELS, PAGE_TYPE_VALUES, compactNumber, noPositionReason, type Ladder, type LadderRung, type DropGoogleFigure, type RankMove, type RankPoint, type RankingsData, type SerpReading, type TrackedKeyword } from '@seo/shared';
import { paths } from '@/lib/paths';
import { useSiteData } from '@/lib/queries';
import { useCycleDay } from '@/lib/cycle-day';
import { cn, fmtAgo, fmtDate } from '@/lib/utils';
import { BarsChart, ChartCard, SERIES_COLORS, Sparkline } from '@/components/charts';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { ExternalLink, KeyValue, PageHeader } from '@/components/ui/misc';
import { CountUp, DistributionBar, HeroLink, HeroNextStep, HeroStat, IconTile, ScoreRing, SEQ, Stagger, SummaryHero } from '@/components/insight';
import { Dialog } from '@/components/ui/overlay';
import { DataTable, type Column } from '@/components/ui/table';
import { Chips, DataGate, FillHeight, Kind, Panel, RunAnalysisMenu, SectionHeading, ToolButton, useSitePage } from './_components/kit';
import { plural, sortByDate, urlPath } from './_components/format';
import { BUCKETS, bucketOf, moveOf, plotPos, posSort, posText, PositionMove, PositionPill, ranked, type Bucket } from './_components/positions';
import { PositionHistoryCard, type HistoryLine } from './_components/history';
import { ladderShape, MAIN_RUNG, rungName, rungViewOf, type RungView } from './_components/rungs';
import { ChartTitle, DashSkeleton, HeroEyebrow } from './_components/visuals';
import { NotCompetitorButton } from './_components/not-competitor';
import { RankingsProtection, RankStateOfKeyword } from './_components/rank-protect';

export default function RankingsPage() {
  const { org, site } = useSitePage();
  const day = useCycleDay(site);
  const q = useSiteData(org.id, site.id, 'rankings');
  return (
    <div>
      <PageHeader
        icon={<Activity />}
        title="Rankings"
        description={`Live Google positions for your keyword ladders and tracked keywords, checked ${day.every}.`}
        actions={
          <>
            <ToolButton mode="ladder" icon={<Plus className="size-4" />}>
              Rank for a new keyword
            </ToolButton>
            <RunAnalysisMenu />
          </>
        }
      />
      <DataGate q={q} skeleton={<DashSkeleton cards={0} />}>
        {(d) => <Rankings d={d} refetching={q.isFetching} />}
      </DataGate>
    </div>
  );
}

interface Kw {
  id: string;
  keyword: string;
  source: 'ladder' | 'site';
  ladder?: string;
  rung?: number;
  url: string;
  latest: number | null;
  prev: number | null;
  best: number | null;
  lastChecked: string | null;
  history: RankPoint[];
  /** G6: the results page of the latest check, the features it showed, who is above us, the share of voice, the mobile reading */
  serp?: SerpReading | null;
  /** TR28-A (H14): the newest reading is from the latest weekly check (only these count as moves); absent from older servers */
  thisCycle?: boolean;
  /** RANK PROTECTION C1.3: the board's move (a fall is a move only when two readings confirm it); absent from older servers */
  move?: RankMove;
  /** RP fix-app2: Search Console's own figure for the search, which the drop rule takes (absent: none) */
  google?: DropGoogleFigure | null;
}

/**
 * TR28-A (H4 / H14): the rows are the one board's (server rankBoardOf): the tracked keywords, each search once with its freshest reading,
 * the same list the Overview and the Pipeline count. The history and the results page come from the rung or the own keyword the reading
 * belongs to. Older servers send no board: every rung and own keyword, as before.
 */
function collect(d: RankingsData): Kw[] {
  if (d.board) {
    const rungOf = (ladderId: string | undefined, keyword: string) => d.ladders.find((l) => l.ladderId === ladderId)?.rungs.find((r) => r.keyword === keyword);
    return d.board.rows.map((b): Kw => {
      const l = b.ladderId ? d.ladders.find((x) => x.ladderId === b.ladderId) : undefined;
      const r = l ? rungOf(b.ladderId, b.keyword) ?? l.rungs.find((x) => x.keyword.toLowerCase() === b.keyword.toLowerCase()) : undefined;
      const own = r ? undefined : d.keywords.find((k) => k.keyword.toLowerCase() === b.keyword.toLowerCase());
      return {
        id: r && l ? `l:${l.ladderId}:${r.keyword}` : `s:${b.keyword}`,
        keyword: b.keyword,
        source: r ? 'ladder' : 'site',
        ladder: l?.headKeyword,
        rung: r?.rung,
        url: r?.targetUrl ?? own?.url ?? '',
        latest: b.latest,
        prev: b.previous,
        best: r?.bestPosition ?? own?.bestPosition ?? null,
        lastChecked: b.lastChecked,
        history: r?.history ?? own?.history ?? [],
        serp: r?.serp ?? own?.serp ?? null,
        google: r?.google ?? own?.google ?? null,
        thisCycle: b.thisCycle,
        move: b.move,
      };
    });
  }
  const out = new Map<string, Kw>();
  for (const l of d.ladders)
    for (const r of l.rungs)
      out.set(r.keyword, {
        id: `l:${l.ladderId}:${r.keyword}`,
        keyword: r.keyword,
        source: 'ladder',
        ladder: l.headKeyword,
        rung: r.rung,
        url: r.targetUrl,
        latest: r.latestPosition,
        prev: r.previousPosition,
        best: r.bestPosition,
        lastChecked: r.lastChecked,
        history: r.history,
        serp: r.serp ?? null,
        google: r.google ?? null,
      });
  for (const k of d.keywords) {
    const existing = out.get(k.keyword);
    // a keyword in a ladder and in site tracking: keep the more recent check
    if (existing && (existing.lastChecked ?? '') >= (k.lastChecked ?? '')) continue;
    out.set(k.keyword, { id: `s:${k.keyword}`, keyword: k.keyword, source: 'site', url: k.url, latest: k.latestPosition, prev: k.previousPosition, best: k.bestPosition, lastChecked: k.lastChecked, history: k.history, serp: k.serp ?? null, google: k.google ?? null });
  }
  return [...out.values()];
}

/** The board row a stored keyword is read under (a ladder rung and an own keyword of one search share one row). */
const boardRowOf = (d: RankingsData, keyword: string) => d.board?.rows.find((r) => r.readAs.includes(keyword.trim().toLowerCase()));

function Rankings({ d, refetching }: { d: RankingsData; refetching: boolean }) {
  const { can, tool, page } = useSitePage();
  const day = useCycleDay();
  const all = useMemo(() => collect(d), [d]);
  const [dialog, setDialog] = useState<Kw | null>(null);

  if (!d.ladders.length && !d.keywords.length)
    return (
      <EmptyState
        icon={<Activity className="size-5" />}
        title="No keywords tracked yet"
        description="Plan a keyword ladder (winnable long-tail pages first, then the head term) and every page is checked on Google weekly. Or add the keywords you care about to weekly tracking."
        action={
          <>
            <ToolButton mode="ladder" variant="primary">
              Rank my site for a keyword
            </ToolButton>
            {can('admin') && (
              <ButtonLink to={page('settings/tracking')} variant="secondary">
                Add keywords to tracking
              </ButtonLink>
            )}
          </>
        }
      />
    );

  const counts: Record<Bucket, number> = { top3: 0, top10: 0, top20: 0, top50: 0, out: 0, unknown: 0 };
  for (const k of all) counts[bucketOf(k.latest)]++;
  // TR28-A (H14): a move is a change at the latest weekly check (a keyword last read a month ago is no move this week)
  // RANK PROTECTION C1.3: the board's move (or the same rule on the readings): a fall counts as "down" only when two readings confirm it
  const moveOfKw = (k: Kw) => k.move ?? moveOf(k.prev, k.latest, k.history, k.google);
  const moves = all.filter((k) => k.thisCycle !== false).map((k) => moveOfKw(k).kind);
  const up = moves.filter((m) => m === 'up' || m === 'entered').length;
  const down = moves.filter((m) => m === 'down' || m === 'dropped').length;
  const lastCheck = sortByDate(all.filter((k) => k.lastChecked), (k) => k.lastChecked, 'desc')[0]?.lastChecked ?? null;

  // TR28-A (H4 / H14): a keyword of your list that is also a ladder search shows that search's one reading (the freshest), not its own old one
  const ownRows = d.keywords.map((k) => {
    const b = boardRowOf(d, k.keyword);
    return b && (b.latestAt ?? '') > (k.lastChecked ?? '') ? { ...k, latestPosition: b.latest, previousPosition: b.previous, lastChecked: b.lastChecked } : k;
  });
  const top10 = counts.top3 + counts.top10;
  const top50 = top10 + counts.top20 + counts.top50;
  const ladderPages = d.ladders.reduce((a, l) => a + l.rungs.length, 0);
  const movers = all
    .filter((k) => k.thisCycle !== false)
    .map((k) => ({ k, m: moveOfKw(k) }))
    // a keyword checked for the first time is no move (moveOf calls it "entered"): only real changes since the previous check
    .filter(({ k, m }) => m.kind === 'up' || m.kind === 'down' || m.kind === 'dropped' || (m.kind === 'entered' && k.prev != null && k.prev >= 0))
    .sort((a, b) => b.m.places - a.m.places);

  return (
    <Stagger className="space-y-6">
      {/* where the keywords rank now and how they moved since the last weekly check */}
      <SummaryHero
        tone="blue"
        eyebrow={<HeroEyebrow tag="Google rankings">{`${plural(all.length, 'keyword')} checked ${day.every}${lastCheck ? ` · last check ${fmtAgo(lastCheck)}` : ''}`}</HeroEyebrow>}
        title={rankingsHeadline(all.length, top10, top50, up, down)}
        description={`${up} moved up or entered the top 50, ${down} moved down or left it since the last check. Ladder pages climb rung by rung as they are written and published.`}
        aside={<NextRung ladders={d.ladders} readiness={d.readiness} />}
        stats={
          <>
            <HeroStat
              label="Keywords checked weekly"
              value={<CountUp value={all.length} />}
              hint={`${d.board ? `${d.board.fromLadders} from your keyword ladders · ${d.board.fromYourList} from your list` : `${plural(ladderPages, 'ladder page')} · ${plural(d.keywords.length, 'site keyword')}`}${lastCheck ? ` · last check ${fmtAgo(lastCheck)}` : ''}`}
            />
            <HeroStat label="In the top 10" value={<CountUp value={top10} />} hint={`${counts.top3} in the top 3 (page 1 of Google)`} />
            <HeroStat label="In the top 50" value={<CountUp value={top50} />} hint={`${counts.top20} at 11-20 (page two of Google)`} />
            <HeroStat
              label="Movement since the last check"
              value={
                <span className="inline-flex items-baseline gap-4">
                  <span className="inline-flex items-center gap-1">
                    <ArrowUpRight className="size-5 self-center" aria-hidden />
                    {up}
                    <span className="sr-only"> up</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ArrowDownRight className="size-5 self-center" aria-hidden />
                    {down}
                    <span className="sr-only"> down</span>
                  </span>
                </span>
              }
              hint={`${up} moved up or entered the top 50, ${down} moved down or left it`}
            />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title={<ChartTitle icon={<BarChart3 />}>Where your keywords rank</ChartTitle>}
          description="Latest Google position per keyword"
          loading={refetching}
          table={{ columns: [{ key: 'label', label: 'Position' }, { key: 'keywords', label: 'Keywords', align: 'right' }], rows: BUCKETS.map((b) => ({ label: b.label, keywords: counts[b.key] })) }}
        >
          <div className="flex h-full flex-col">
            <DistributionBar label="Keywords by position" segments={bucketSegments(counts)} className="px-2 pb-3" />
            <div className="min-h-0 flex-1">
              <FillHeight min={220}>
                {(h) => (
                  <BarsChart
                    data={BUCKETS.filter((b) => b.key !== 'unknown' || counts.unknown > 0).map((b) => ({ label: b.label, keywords: counts[b.key] }))}
                    categoryKey="label"
                    series={[{ key: 'keywords', label: 'Keywords' }]}
                    height={h}
                  />
                )}
              </FillHeight>
            </div>
          </div>
        </ChartCard>
        <HistoryExplorer all={all} loading={refetching} className="lg:col-span-2" />
      </div>

      {movers.length > 0 && (
        <Panel title="Biggest moves" icon={<ArrowUpDown />} description="Keywords that moved since the previous weekly check" flush>
          <ul className="grid grid-cols-1 divide-y divide-line border-t border-line lg:grid-cols-2 lg:divide-y-0">
            {movers.slice(0, 8).map(({ k, m }) => (
              <li key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-2.5 transition-colors duration-150 ease-brand hover:bg-surface-2/50 lg:border-b lg:border-line">
                <span className="min-w-0 basis-full truncate text-sm text-ink sm:basis-0 sm:flex-1" title={k.keyword}>
                  {k.keyword}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-ink-3">
                  <PositionPill p={k.prev} />
                  <ArrowRight className="size-3" aria-hidden />
                  <PositionPill p={k.latest} />
                </span>
                <PositionMove prev={k.prev} cur={k.latest} move={m} className="ml-auto shrink-0 justify-end sm:ml-0 sm:w-28" />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* RANK PROTECTION A3 (2026-12-16): the searches that ranked, their state and any fall waiting for a choice (on only: renders nothing otherwise) */}
      <RankingsProtection />

      {d.ladders.length > 0 && (
        <section>
          <SectionHeading icon={<TrendingUp />} title="Keyword ladders" description="Each ladder climbs from winnable long-tail pages (rung 1) to the main page for the head term at the top. Write and publish rung by rung; the rank tracker checks every page weekly." />
          <div className="space-y-4">
            {d.ladders.map((l) => (
              <LadderCard key={l.ladderId} ladder={l} readiness={d.readiness} onHistory={(r) => setDialog(all.find((k) => k.keyword === r.keyword) ?? null)} />
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionHeading
          icon={<ListOrdered />}
          title="Tracked site keywords"
          description="Keywords from weekly tracking, checked live on Google"
          actions={
            can('admin') ? (
              <ButtonLink to={page('settings/tracking')} variant="secondary" size="sm">
                Edit keywords
              </ButtonLink>
            ) : undefined
          }
        />
        <Card className="p-4">
          {d.keywords.length ? (
            <KeywordTable rows={ownRows} onOpen={(k) => setDialog(all.find((x) => x.keyword === k.keyword) ?? all.find((x) => boardRowOf(d, k.keyword)?.keyword === x.keyword) ?? null)} />
          ) : (
            <EmptyState className="py-8" title="No site keywords tracked" description="Add up to 20 keywords to weekly tracking to see their live Google position next to Search Console data." action={can('admin') ? <ButtonLink to={page('settings/tracking')} size="sm">Add keywords</ButtonLink> : undefined} />
          )}
        </Card>
      </section>

      {dialog && (
        <Dialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          wide
          title={dialog.keyword}
          description={dialog.source === 'ladder' ? `Ladder "${dialog.ladder}", rung ${dialog.rung}` : 'Site keyword from weekly tracking'}
          footer={
            can('member') && (
              <ButtonLink to={tool('keyword', { keyword: dialog.keyword, ...(dialog.url && ranked(dialog.latest) ? { existingPageUrl: dialog.url } : {}) })} size="sm">
                {dialog.url && ranked(dialog.latest) ? 'Improve the ranking page' : 'Write a page for it'}
                <ArrowRight className="size-3.5" aria-hidden />
              </ButtonLink>
            )
          }
        >
          <KeyValue
            className="mb-4"
            items={[
              { label: 'Latest position', value: <span className="inline-flex items-center gap-2"><PositionPill p={dialog.latest} /> <PositionMove prev={dialog.prev} cur={dialog.latest} move={dialog.move} history={dialog.history} google={dialog.google} /></span> },
              { label: 'Best position', value: posText(dialog.best) },
              { label: 'Ranking page', value: dialog.url ? <ExternalLink href={dialog.url}>{urlPath(dialog.url)}</ExternalLink> : '-' },
              { label: 'Last checked', value: dialog.lastChecked ? fmtDate(dialog.lastChecked) : 'not checked yet' },
              ...(dialog.serp?.mobile ? [{ label: 'On a phone', value: <span className="inline-flex items-center gap-2"><PositionPill p={dialog.serp.mobile.position} /> <span className="text-[13px] text-ink-3">checked {fmtDate(dialog.serp.mobile.checkedAt)}</span></span> }] : []),
              ...(dialog.serp && dialog.serp.shareOfVoice != null ? [{ label: 'Share of voice', value: <span className="inline-flex items-center gap-2"><ShareOfVoice value={dialog.serp.shareOfVoice} /> <span className="text-[13px] text-ink-3">estimated, not measured clicks</span></span> }] : []),
            ]}
          />
          <RankStateOfKeyword keyword={dialog.keyword} />
          <SerpPanel serp={dialog.serp ?? null} />
          {dialog.history.length ? (
            <PositionHistoryCard title="Position history" lines={[{ key: dialog.keyword, label: dialog.keyword, history: sortByDate(dialog.history, (h) => h.checkedAt) }]} height={220} />
          ) : (
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink-2">No checks yet: the rank tracker runs {day.every}.</p>
          )}
        </Dialog>
      )}
    </Stagger>
  );
}

/** The hero's headline: how many keywords reach page 1 (or the top 50) and how they moved. */
function rankingsHeadline(n: number, top10: number, top50: number, up: number, down: number): string {
  const moved = up || down ? `: ${up} up, ${down} down` : '';
  if (top10) return `${top10} of ${plural(n, 'keyword')} on page 1 of Google${moved}`;
  if (top50) return `${top50} of ${plural(n, 'keyword')} in the top 50, none on page 1 yet${moved}`;
  return `None of your ${plural(n, 'keyword')} is in the top 50 yet${moved}`;
}

/** Keyword counts per position bucket on the blue ramp (strongest = top 3); not ranked / not checked stay neutral. */
function bucketSegments(counts: Record<Bucket, number>) {
  const color: Record<Bucket, string> = { top3: SEQ[5], top10: SEQ[4], top20: SEQ[2], top50: SEQ[1], out: 'var(--surface-3)', unknown: 'var(--line-strong)' };
  return BUCKETS.filter((b) => b.key !== 'unknown' || counts.unknown > 0).map((b) => ({ label: b.label, value: counts[b.key], color: color[b.key] }));
}

/** The hero's next step: a ladder page to publish, else a draft to fix, else the lowest planned rung (or what it waits for). */
function NextRung({ ladders, readiness }: { ladders: Ladder[]; readiness?: RankingsData['readiness'] }) {
  const { org, site, can, tool, page } = useSitePage();
  if (!can('member')) return null;
  const ready = readiness?.ready !== false;
  const rungs = ladders.flatMap((l) => l.rungs.map((r) => ({ l, r, v: rungViewOf(r, ready) })));
  const pick =
    rungs.find((x) => x.v.state === 'written') ??
    rungs.find((x) => x.v.state === 'fix') ??
    rungs.filter((x) => x.v.state === 'planned' || x.v.state === 'held').sort((a, b) => a.r.rung - b.r.rung || a.r.pageNo - b.r.pageNo)[0];
  if (!pick) return null;
  const { l, r, v } = pick;
  const pageType = (PAGE_TYPE_VALUES as readonly string[]).includes(r.pageType) ? r.pageType : undefined;
  const write = tool('keyword', { keyword: r.keyword, ...(pageType ? { pageType } : {}), ...(r.existingPageUrl ? { existingPageUrl: r.existingPageUrl } : {}) });
  const title =
    v.state === 'written'
      ? `Publish "${r.keyword}" and report its URL`
      : v.state === 'fix'
        ? `Finish the draft for "${r.keyword}" by hand, then publish it`
        : v.state === 'held'
          ? `"${r.keyword}" waits for your author profile and business facts`
          : r.existingPageUrl
            ? `Improve ${urlPath(r.existingPageUrl)} for "${r.keyword}"`
            : `Write the page for "${r.keyword}"`;
  return (
    <HeroNextStep
      icon={v.state === 'written' ? <Send /> : <PenSquare />}
      eyebrow={`Next step · ladder "${l.headKeyword}", ${rungName(r.rung).toLowerCase()}`}
      title={title}
      actions={
        <>
          {v.state === 'written' ? (
            <ButtonLink to={tool('published', { keyword: r.keyword, ...(r.targetUrl ? { publishedUrl: r.targetUrl } : {}) })} size="sm" variant="secondary">
              Report published URL
            </ButtonLink>
          ) : v.state === 'fix' ? (
            <ButtonLink to={paths.ladder(org.id, site.id, l.ladderId)} size="sm" variant="secondary">
              See what to edit
            </ButtonLink>
          ) : v.state === 'held' ? (
            <ButtonLink to={page(readiness?.page ?? 'settings/profile')} size="sm" variant="secondary">
              {readiness?.page === 'settings/business' ? 'Add your business facts' : 'Add your author profile'}
            </ButtonLink>
          ) : v.action === 'ladder' ? (
            // TR28-B (M16): a ladder page is written from its ladder (Write now there says what it moves in the weekly run)
            <ButtonLink to={paths.ladder(org.id, site.id, l.ladderId)} size="sm" variant="secondary">
              Open the ladder
            </ButtonLink>
          ) : (
            <ButtonLink to={write} size="sm" variant="secondary">
              {r.existingPageUrl ? 'Improve page' : 'Write page'}
            </ButtonLink>
          )}
          {v.action !== 'ladder' && <HeroLink to={paths.ladder(org.id, site.id, l.ladderId)}>Open the ladder</HeroLink>}
        </>
      }
    />
  );
}

/** Up to five keywords on one chart; each keeps its colour while others are added or removed. */
function HistoryExplorer({ all, loading, className }: { all: Kw[]; loading: boolean; className?: string }) {
  const day = useCycleDay();
  const withHistory = useMemo(() => all.filter((k) => k.history.length > 0).sort((a, b) => posSort(a.latest) - posSort(b.latest)), [all]);
  const [picked, setPicked] = useState<{ keyword: string; slot: number }[]>(() => withHistory.slice(0, 3).map((k, i) => ({ keyword: k.keyword, slot: i })));
  const lines: HistoryLine[] = picked.flatMap((p): HistoryLine[] => {
    const k = withHistory.find((x) => x.keyword === p.keyword);
    return k ? [{ key: k.keyword, label: k.keyword, history: sortByDate(k.history, (h) => h.checkedAt), slot: p.slot }] : [];
  });
  const freeSlot = () => [0, 1, 2, 3, 4].find((s) => !picked.some((p) => p.slot === s)) ?? 0;
  const options = withHistory.filter((k) => !picked.some((p) => p.keyword === k.keyword));

  if (!withHistory.length)
    return (
      <Card className={cn('flex items-center justify-center', className)}>
        <EmptyState icon={<LineChart className="size-5" />} title="No position history yet" description={`The rank tracker checks every ladder page and tracked keyword on Google ${day.every}; the chart fills from the first check.`} />
      </Card>
    );

  return (
    <div className={className}>
      <PositionHistoryCard
        title="Position history"
        lines={lines}
        loading={loading}
        actions={
          picked.length < 5 && options.length > 0 ? (
            <div className="w-48">
              <Select
                aria-label="Add a keyword to the chart"
                value=""
                onChange={(e) => e.target.value && setPicked((p) => [...p, { keyword: e.target.value, slot: freeSlot() }])}
              >
                <option value="">Add a keyword</option>
                {options.map((k) => (
                  <option key={k.id} value={k.keyword}>
                    {k.keyword} ({posText(k.latest)})
                  </option>
                ))}
              </Select>
            </div>
          ) : undefined
        }
      />
      {picked.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {picked.map((p) => (
            <span key={p.keyword} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface pl-2.5 pr-1 text-xs text-ink-2">
              <span className="h-0.5 w-3 rounded-full" style={{ background: SERIES_COLORS[p.slot] }} aria-hidden />
              {p.keyword}
              <button type="button" onClick={() => setPicked((x) => x.filter((y) => y.keyword !== p.keyword))} className="rounded-full p-1 text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label={`Remove ${p.keyword} from the chart`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function rungStatus(v: RungView) {
  if (v.state === 'live') return <StatusBadge tone="good">{v.label}</StatusBadge>;
  if (v.state === 'fix') return <StatusBadge tone="critical">{v.label}</StatusBadge>;
  if (v.state === 'written' || v.state === 'writing')
    return (
      <Badge tone="accent" icon={<Loader className="size-3" aria-hidden />}>
        {v.label}
      </Badge>
    );
  if (v.state === 'held' || v.state === 'set_aside' || v.state === 'closed')
    return (
      <Badge tone="warning" icon={<Hourglass className="size-3" aria-hidden />}>
        {v.label}
      </Badge>
    );
  return <Badge icon={<Circle className="size-3" aria-hidden />}>{v.label}</Badge>;
}

export function LadderCard({ ladder, readiness, onHistory }: { ladder: Ladder; readiness?: RankingsData['readiness']; onHistory: (r: LadderRung) => void }) {
  const { org, site, can, tool, page } = useSitePage();
  const ready = readiness?.ready !== false;
  const day = useCycleDay(site);
  const detail = paths.ladder(org.id, site.id, ladder.ladderId);
  const groups = useMemo(() => {
    const m = new Map<number, LadderRung[]>();
    for (const r of ladder.rungs) m.set(r.rung, [...(m.get(r.rung) ?? []), r]);
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [ladder.rungs]);
  const top = Math.max(...ladder.rungs.map((r) => r.rung), 0);
  // TR28-B (H6): live as the Pipeline counts it (the server's page states), the row's own status only when those could not be read
  const published = ladder.live ?? ladder.rungs.filter(isLiveRung).length;
  const pages = ladder.pages || ladder.rungs.length;
  const inTop10 = ladder.rungs.filter((r) => ranked(r.latestPosition) && r.latestPosition <= 10).length;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <IconTile tone="solid" size="md" className="mt-0.5">
            <TrendingUp />
          </IconTile>
          <div className="min-w-0">
            <div className="text-xs font-medium text-ink-3">Ladder · {ladder.country}</div>
            <h3 className="mt-0.5 font-display text-lg font-semibold text-ink">
              <Link to={detail} className="hover:text-accent-text hover:underline transition-colors duration-150 ease-brand">
                {ladder.headKeyword}
              </Link>
            </h3>
            <p className="mt-0.5 text-[13px] text-ink-3">
              Started {fmtDate(ladder.startDate)} · {ladderShape(pages, ladder.rungs.map((r) => r.rung))} · {inTop10} in the top 10
            </p>
            <Link to={detail} className="group/ol mt-1.5 inline-flex items-center gap-1 text-[13px] font-medium text-accent-text hover:underline transition-colors duration-150 ease-brand">
              Open the ladder in the Pipeline
              <ArrowRight className="size-3.5 transition-transform duration-200 ease-brand group-hover/ol:translate-x-0.5" aria-hidden />
            </Link>
          </div>
        </div>
        <div className="flex w-full max-w-[240px] items-center gap-3 rounded-lg bg-surface-2/70 px-3 py-2.5">
          <ScoreRing
            label="Pages published"
            value={pages ? (published / pages) * 100 : 0}
            tone={published === pages && pages > 0 ? 'good' : 'accent'}
            display={`${published}/${pages}`}
            valueText={`${published} of ${pages} published`}
            size={52}
          />
          <div className="min-w-0 text-[13px]">
            <div className="font-medium text-ink">Published</div>
            <div className="text-xs tabular text-ink-3">
              {published} / {pages}
            </div>
          </div>
        </div>
      </div>
      <ol className="px-5 py-4">
        <li className="relative pb-5 pl-11">
          <span className="absolute bottom-0 left-[15px] top-8 w-px bg-line-strong" aria-hidden />
          <span className="absolute left-0 top-0 flex size-8 items-center justify-center rounded-full border-2 border-dashed border-accent bg-accent-soft text-accent-text" aria-hidden>
            <Flag className="size-4" />
          </span>
          <div className="pt-1">
            <h4 className="text-sm font-semibold text-ink">Goal: "{ladder.headKeyword}"</h4>
            <p className="text-xs text-ink-3">The head term: every rung below links up to its top page and builds the authority to rank for it.</p>
          </div>
        </li>
        {groups.map(([rung, rows], gi) => {
          const done = rows.every(isLiveRung);
          const months = rows.find((r) => r.months)?.months;
          return (
            <li key={rung} className="relative pb-5 pl-11 last:pb-0">
              {gi < groups.length - 1 && <span className="absolute bottom-0 left-[15px] top-8 w-px bg-line-strong" aria-hidden />}
              <span
                className={cn(
                  'absolute left-0 top-0 flex size-8 items-center justify-center rounded-full border-2 text-sm font-semibold tabular',
                  done ? 'border-good bg-good-soft text-good-text' : rung === top ? 'border-accent bg-accent-soft text-accent-text' : 'border-line-strong bg-surface text-ink-2',
                )}
                aria-hidden
              >
                {done ? <Check className="size-4" /> : rung >= MAIN_RUNG ? <Flag className="size-4" /> : rung}
              </span>
              <div className="flex flex-wrap items-baseline gap-x-2 pt-1">
                <h4 className="text-sm font-semibold text-ink">
                  {rungName(rung)}
                  {rung >= MAIN_RUNG ? ' (the head term)' : rung === 1 ? ' (long-tail)' : rung === top && groups.length > 1 ? ' (closest to the head term)' : ''}
                </h4>
                <span className="text-xs text-ink-3">
                  {months ? `aim: months ${months.replace('-', '-')} · ` : ''}
                  {rows.filter(isLiveRung).length} of {rows.length} published
                </span>
              </div>
              <ul className="mt-2 space-y-2">
                {rows
                  .sort((a, b) => a.pageNo - b.pageNo)
                  .map((r) => (
                    <li key={r.keyword} className="flex flex-col gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 md:flex-row md:items-center md:gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-ink">{r.keyword}</span>
                          {r.pageType && <Kind>{r.pageType}</Kind>}
                          {rungStatus(rungViewOf(r, ready))}
                        </div>
                        {r.supporting.length > 0 && (
                          <div className="mt-1 text-xs text-ink-3">
                            also targets <Chips items={r.supporting} max={3} />
                          </div>
                        )}
                        {r.targetUrl && (
                          <a href={r.targetUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-xs text-ink-3 hover:text-accent-text transition-colors duration-150 ease-brand">
                            {urlPath(r.targetUrl)}
                            {!r.pageExists && !isLiveRung(r) && <span>(planned URL)</span>}
                            <ExternalIcon className="size-3 shrink-0" aria-hidden />
                          </a>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
                        {r.history.length === 0 && r.latestPosition == null ? (
                          <span className="text-xs text-ink-3">{isLiveRung(r) ? `first check ${day.on}` : 'not ranked yet'}</span>
                        ) : (
                          <>
                        <div className="text-right">
                          <PositionPill p={r.latestPosition} />
                          {r.latestPosition == null && <NoPositionWhy history={r.history} />}
                          {r.latestNote && <span className="text-[11px] text-ink-3">last check: {r.latestNote}</span>}
                          <div className="mt-1 flex items-center justify-end gap-2">
                            <PositionMove prev={r.previousPosition} cur={r.latestPosition} history={r.history} google={r.google} />
                          </div>
                        </div>
                        <div className="hidden text-right sm:block">
                          <div className="text-xs text-ink-3">best</div>
                          <div className="text-sm tabular text-ink-2">{posText(r.bestPosition)}</div>
                        </div>
                        <div className="h-8 w-20">
                          <Sparkline data={sortByDate(r.history, (h) => h.checkedAt).map((h) => ({ p: plotPos(h.position) }))} dataKey="p" invert />
                        </div>
                          </>
                        )}
                        <div className="flex items-center gap-1.5">
                          {r.history.length > 0 && (
                            <Button variant="ghost" size="sm" onClick={() => onHistory(r)} aria-label={`Position history of ${r.keyword}`} icon={<History className="size-4" />} />
                          )}
                          <RungAction r={r} v={rungViewOf(r, ready)} can={can('member')} tool={tool} profileTo={page(readiness?.page ?? 'settings/profile')} ladderTo={detail} />
                        </div>
                      </div>
                    </li>
                  ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function RungAction({ r, v, can, tool, profileTo, ladderTo }: { r: LadderRung; v: RungView; can: boolean; tool: ReturnType<typeof useSitePage>['tool']; profileTo: string; ladderTo: string }) {
  if (v.action === 'view') {
    return r.targetUrl ? (
      <a href={r.targetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[13px] text-accent-text hover:underline transition-colors duration-150 ease-brand">
        View
        <ExternalIcon className="size-3.5" aria-hidden />
      </a>
    ) : null;
  }
  if (!can || !v.action) return null;
  // E-QA: the draft is finished by hand; its ladder page opens the report and the files
  if (v.action === 'edit')
    return (
      <ButtonLink to={ladderTo} size="sm" variant="secondary">
        See what to edit
      </ButtonLink>
    );
  if (v.action === 'profile')
    return (
      <ButtonLink to={profileTo} size="sm" variant="secondary">
        Finish your profile
      </ButtonLink>
    );
  if (v.action === 'ladder')
    return (
      <ButtonLink to={ladderTo} size="sm" variant="secondary">
        Open the ladder
      </ButtonLink>
    );
  if (v.action === 'report')
    return (
      <ButtonLink to={tool('published', { keyword: r.keyword, ...(r.targetUrl ? { publishedUrl: r.targetUrl } : {}) })} size="sm" variant="secondary">
        Report published URL
      </ButtonLink>
    );
  const pageType = (PAGE_TYPE_VALUES as readonly string[]).includes(r.pageType) ? r.pageType : undefined;
  return (
    <ButtonLink to={tool('keyword', { keyword: r.keyword, ...(pageType ? { pageType } : {}), ...(r.existingPageUrl ? { existingPageUrl: r.existingPageUrl } : {}) })} size="sm">
      {r.existingPageUrl ? 'Improve page' : 'Write page'}
    </ButtonLink>
  );
}

/** LT-TR-B1: why a ladder page shows no position, the ladder page's own rule (noPositionReason), never a bare "-" */
function NoPositionWhy({ history }: { history: RankPoint[] }) {
  const why = noPositionReason(history);
  if (!why || why.kind === 'never') return null;
  return <span className="block max-w-[220px] text-[11px] leading-snug text-ink-3">{`Position ${why.words}.`}</span>;
}

/** TR28-B (H6): a ladder page that is live, by the Pipeline's state (the row's own status when the server could not read the state) */
const isLiveRung = (r: Pick<LadderRung, 'status' | 'state'>): boolean => (r.state ? r.state === 'published' : r.status === 'published');

/** G6: the labels of the latest reading; the stored item-type list of a check made before G6 is still shown */
function featureChips(serp: SerpReading | null | undefined, fallback: string[]): string[] {
  if (serp && !serp.features.unavailable && serp.features.labels.length) return serp.features.labels;
  if (serp?.features.unavailable) return ['not read'];
  return fallback.map((f) => f.replace(/_/g, ' '));
}

function ShareOfVoice({ value }: { value: number | null }) {
  if (value == null) return <span className="text-[13px] text-ink-3">-</span>;
  return <span className="tabular text-[13px] text-ink-2" title="An estimate of the clicks page 1 offers, weighted by position and by the features on the page. Not measured clicks.">{value}%</span>;
}

/**
 * G6: the results page of the latest check. Nothing here is stated as a fact about the search: an AI Overview is what one check saw at
 * one moment, a check that could not be read claims nothing, and sources Google did not load are "not known", never "no".
 */
function SerpPanel({ serp }: { serp: SerpReading | null }) {
  const day = useCycleDay();
  const { can } = useSitePage();
  const member = can('member');
  if (!serp) return null;
  const f = serp.features;
  if (f.unavailable)
    return (
      <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink-2">
        The results page could not be read in the last check, so nothing is claimed about it. It is checked again {day.on}.
      </p>
    );
  const seen = f.checkedAt ? fmtDate(f.checkedAt) : null;
  return (
    <div className="mt-4 space-y-3">
      <div>
        <p className="text-[13px] font-medium text-ink-2">What the results page showed{seen ? ` on ${seen}` : ''}</p>
        <div className="mt-1.5">
          <Chips items={f.labels.length ? f.labels : ['plain results, no features']} max={6} />
        </div>
        {f.aiOverview.shown === true && (
          <p className="mt-1.5 text-xs text-ink-3">
            {f.aiOverview.citesUs === true
              ? 'The AI Overview cited your site in that check.'
              : f.aiOverview.citesUs === null
                ? 'Google loaded this AI Overview separately, so whether it cites you is not known from this check.'
                : `The AI Overview did not cite your site in that check${f.aiOverview.citedDomains.length ? `; it cited ${f.aiOverview.citedDomains.slice(0, 4).join(', ')}` : ''}.`}{' '}
            AI Overviews vary between searches, so this is one observation, not a fixed feature of the search.
          </p>
        )}
      </div>
      {serp.above.length > 0 && (
        <div>
          <p className="text-[13px] font-medium text-ink-2">Above you on page 1</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {serp.above.slice(0, 8).map((c) => {
              // CR17-F: a site that is not a business like yours (a directory, a software maker, a publisher) says what it is
              const other = !!c.role && c.role !== 'competitor' && c.role !== 'unknown';
              return (
                <li key={c.domain} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 py-1 text-[13px] text-ink-2">
                  <span className="tabular text-ink-3">#{c.position}</span>
                  {c.domain}
                  {other ? <Badge tone="neutral">{COMPETITOR_ROLE_LABELS[c.role!]}</Badge> : c.tracked && <Badge tone="neutral">competitor</Badge>}
                  {!other && member && c.domain.includes('.') && <NotCompetitorButton domain={c.domain} />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {serp.snapshot.top.length > 0 && (
        <details className="rounded-lg border border-line bg-surface-2 px-3 py-2">
          <summary className="cursor-pointer text-[13px] text-ink-2">The top {serp.snapshot.top.length} we read{serp.snapshot.at ? ` on ${fmtDate(serp.snapshot.at)}` : ''} ({serp.snapshot.device})</summary>
          <ol className="mt-2 space-y-1">
            {serp.snapshot.top.map((t) => (
              <li key={`${t.position}|${t.url || t.host}`} className="flex gap-2 text-[13px] text-ink-2">
                <span className="tabular w-5 shrink-0 text-right text-ink-3">{t.position}</span>
                {t.approximate || !t.url ? (
                  <span className="truncate" title="Google showed this result behind a redirect link, so only the site is known">
                    {t.title || t.host} <span className="text-ink-3">({t.host})</span>
                  </span>
                ) : (
                  <ExternalLink href={t.url} className="truncate">{t.title || urlPath(t.url)}</ExternalLink>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}
      {serp.method && <p className="text-xs text-ink-3">Share of voice: {serp.method}</p>}
    </div>
  );
}

function KeywordTable({ rows, onOpen }: { rows: TrackedKeyword[]; onOpen: (k: TrackedKeyword) => void }) {
  const columns: Column<TrackedKeyword>[] = [
    { key: 'keyword', header: 'Keyword', sortValue: (r) => r.keyword, cell: (r) => <span className="block min-w-[12rem] font-medium text-ink">{r.keyword}</span> },
    { key: 'latest', header: 'Position', align: 'right', sortValue: (r) => posSort(r.latestPosition), cell: (r) => (
        <span className="inline-flex flex-col items-end">
          <PositionPill p={r.latestPosition} />
          {r.latestNote && <span className="mt-0.5 text-[11px] text-ink-3">last check: {r.latestNote}</span>}
        </span>
      ) },
    { key: 'move', header: 'Change', align: 'right', sortValue: (r) => (ranked(r.latestPosition) && ranked(r.previousPosition) ? r.previousPosition - r.latestPosition : null), cell: (r) => <PositionMove prev={r.previousPosition} cur={r.latestPosition} history={r.history} google={r.google} /> },
    { key: 'best', header: 'Best', align: 'right', hideOnMobile: true, sortValue: (r) => posSort(r.bestPosition), cell: (r) => posText(r.bestPosition) },
    {
      key: 'trend',
      header: 'Trend',
      cell: (r) => (
        <div className="h-8 w-24">
          <Sparkline data={sortByDate(r.history, (h) => h.checkedAt).map((h) => ({ p: plotPos(h.position) }))} dataKey="p" invert />
        </div>
      ),
    },
    {
      key: 'url',
      header: 'Ranking page',
      hideOnMobile: true,
      sortValue: (r) => r.url,
      cell: (r) => (r.url ? <span className="block max-w-[14rem] truncate text-[13px] text-ink-2" title={r.url}>{urlPath(r.url)}</span> : <span className="text-ink-3">-</span>),
    },
    { key: 'serp', header: 'Search features', hideOnMobile: true, cell: (r) => <Chips items={featureChips(r.serp, r.serpFeatures)} max={2} /> },
    { key: 'sov', header: 'Share of voice', align: 'right', hideOnMobile: true, sortValue: (r) => r.serp?.shareOfVoice ?? null, cell: (r) => <ShareOfVoice value={r.serp?.shareOfVoice ?? null} /> },
    { key: 'mobile', header: 'Mobile', align: 'right', hideOnMobile: true, sortValue: (r) => posSort(r.serp?.mobile?.position ?? null), cell: (r) => (r.serp?.mobile ? <PositionPill p={r.serp.mobile.position} /> : <span className="text-[13px] text-ink-3">-</span>) },
    { key: 'checked', header: 'Checked', hideOnMobile: true, sortValue: (r) => r.lastChecked ?? '', cell: (r) => <span className="whitespace-nowrap text-[13px] text-ink-3">{r.lastChecked ? fmtAgo(r.lastChecked) : '-'}</span> },
  ];
  return (
    <>
      <DataTable rows={rows} columns={columns} rowKey={(r, i) => `${r.keyword}|${i}`} initialSort={{ key: 'latest', dir: 'asc' }} searchable searchPlaceholder="Search keywords" onRowClick={onOpen} dense />
      <p className="mt-2 flex items-start gap-1.5 text-xs text-ink-3">
        <Info className="mt-px size-3.5 shrink-0" aria-hidden />
        "&gt;50" means not in the top 50 results; "check failed" is retried next week. Select a row for its history. {compactNumber(rows.filter((r) => ranked(r.latestPosition)).length)} of {rows.length} rank in the top 50. Share of voice is an estimate of the clicks page 1 offers, not measured clicks; mobile is checked weekly for the main keywords of a ladder.
      </p>
    </>
  );
}

