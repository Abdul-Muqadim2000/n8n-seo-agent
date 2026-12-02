import { useId, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Activity, BellRing, Bot, CalendarDays, CheckCircle2, Clock, FileText, Gauge, LayoutDashboard, Lightbulb, Link2, PenSquare, TrendingUp, Workflow } from 'lucide-react';
import { aiWindowLabel, changePct, compactNumber, DRAFT_BY_HAND, foldRecFamilies, healthLabelFor, pagesInGoogleLead, technicalGrade, TECHNICAL_HEALTH_LINE, type OverviewData } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { useSiteData } from '@/lib/queries';
import { useCycleDay } from '@/lib/cycle-day';
import { paths } from '@/lib/paths';
import { cn, fmtDate, fmtDateTime } from '@/lib/utils';
import { AnnotationLegend, ChartCard, LineageNote, Sparkline, TimeSeriesChart, type Series } from '@/components/charts';
import { StatusBadge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout, EmptyState, Skeleton } from '@/components/ui/feedback';
import { Delta, PageHeader, scoreTone } from '@/components/ui/misc';
import { Collapsible, CollapsePanel, CountUp, DisclosureButton, DistributionBar, DistributionLegend, HeroStat, IconTile, InfoTip, InsightItem, MetricCard, ProgressBar, ProgressSteps, ScoreRing, SEQ, Stagger, SummaryHero, type Step } from '@/components/insight';
import { DataGate, FillHeight, MetricSwitch, MiniStat, MoreLink, Panel, PriorityBadge, RunAnalysisMenu, ToolButton, useSitePage } from './_components/kit';
import { diff, fmtMonthShort, fmtRange, lastTwo, pct, plural, sortByDate, timeAxisFormat } from './_components/format';
import { liveLine } from './_components/content-status';
// LT UX-1 (launch test 2026-12-01): the search tiles say their change in words, as the Search and traffic page does (same values, digits)
import { ChangeVerdict, PositionChange } from '@/components/insight/verdict';
import { AiDelta, aiNamedHint } from './_components/ai-compare';   // A1 (2026-10-23): a change only against a comparable run, tested
import { AVG_POSITION_INFO, plotAvgPos, PositionMove, posText } from './_components/positions';
import { CATEGORY_META, RecommendationButton, sortRecommendations } from './_components/recommendations';
import { ReportList } from './_components/reports';

import { ComingUpSummary } from './_components/pipeline/coming-up';
import { PagesInGoogleCard, usePagesInGoogle } from './_components/pages-in-google';
import { SiteWarnings } from '@/components/warnings/SiteWarnings';

export default function OverviewPage() {
  const { org, site } = useSitePage();
  const q = useSiteData(org.id, site.id, 'overview');
  return (
    <div>
      <PageHeader
        icon={<LayoutDashboard />}
        title="Overview"
        description={`How ${site.domain} is doing in Google, in AI answers and across the web, and what to do next.`}
        actions={<RunAnalysisMenu />}
      />
      <div className="mb-6 empty:hidden">
        <SiteWarnings />
      </div>
      <DataGate q={q} skeleton={<OverviewSkeleton />}>
        {(d) => <Overview d={d} refetching={q.isFetching} />}
      </DataGate>
    </div>
  );
}

/** First load: the page's own shape (hero, four cards, the to-do list, chart + list). */
function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-[300px] rounded-xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[168px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-[320px] rounded-xl" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-[360px] rounded-xl lg:col-span-2" />
        <Skeleton className="h-[360px] rounded-xl" />
      </div>
    </div>
  );
}

function Overview({ d, refetching }: { d: OverviewData; refetching: boolean }) {
  const { org, site, page } = useSitePage();
  // CR17-C (client report 2026-11-17 C3 / F6): Pages in Google, from the Indexing page's own data and rule (pagesInGoogle)
  const { p: pig, loading: pigLoading } = usePagesInGoogle(org.id, site.id, d.site.domain);
  const navigate = useNavigate();
  const search = useMemo(() => sortByDate(d.search.series, (r) => r.periodEnd), [d.search.series]);
  const health = useMemo(() => sortByDate(d.health.series, (r) => r.auditedAt), [d.health.series]);
  const ai = useMemo(() => sortByDate(d.ai.series, (r) => r.checkedAt), [d.ai.series]);
  const links = useMemo(() => sortByDate(d.backlinks.series, (r) => r.month), [d.backlinks.series]);
  const L = d.search.latest;
  const [, prevHealth] = lastTwo(health);
  const [, prevLinks] = lastTwo(links);
  const H = d.health.latest;
  const A = d.ai.latest;
  const B = d.backlinks.latest;
  // CR26-W (I3): one row per family (seven "Get featured" items are one row), the first three on the Overview
  const recRows = foldRecFamilies(sortRecommendations(d.recommendations));
  const recs = recRows.slice(0, 3).map((r) => r.lead);
  const posDelta = L && L.position > 0 && L.prevPosition > 0 ? L.prevPosition - L.position : null;
  const r = d.rankings;
  // CR17-C (C3): when Pages in Google is critical the hero leads with it, never a lone "Excellent"
  const lead = pagesInGoogleLead(pig, H?.healthScore);

  return (
    <Stagger className="space-y-6">
      <PausedNotice d={d} />
      <SetupChecklist d={d} />

      {/* how am I doing in Google, what changed, what to do next */}
      <SummaryHero
        tone="blue"
        eyebrow={
          L ? (
            <>
              <span className="font-mono tracking-[0.02em] uppercase">Google search</span>
              <span className="hidden sm:inline" aria-hidden>
                ·
              </span>
              <span className="basis-full sm:basis-auto">28 days to {fmtDate(L.periodEnd)}, change vs the 28 days before</span>
            </>
          ) : (
            <span className="font-mono tracking-[0.02em] uppercase">Google search</span>
          )
        }
        title={lead ?? searchHeadline(L)}
        description={lead ? `${searchHeadline(L)}. ${recsLine(d)}` : recsLine(d)}
        // CR26 fix round (review L2): the next step is the first row of "Most important next steps" right under the hero, not said twice
        stats={
          <>
            <HeroStat
              label="Clicks from Google"
              value={L ? <CountUp value={L.clicks} format={compactNumber} /> : '-'}
              delta={L ? <ChangeVerdict value={changePct(L.clicks, L.prevClicks)} /> : undefined}
              trend={<Sparkline data={search} dataKey="clicks" />}
              hint={L ? undefined : 'Arrives with weekly tracking'}
              onClick={() => navigate(page('search'))}
            />
            <HeroStat
              label="Impressions"
              value={L ? <CountUp value={L.impressions} format={compactNumber} /> : '-'}
              delta={L ? <ChangeVerdict value={changePct(L.impressions, L.prevImpressions)} /> : undefined}
              trend={<Sparkline data={search} dataKey="impressions" />}
              hint={L ? `${plural(L.queries, 'search query', 'search queries')} in Search Console · ${L.striking} close to page one` : 'How often Google showed your pages'}
              onClick={() => navigate(page('search'))}
            />
            <HeroStat
              label="Average position"
              info={AVG_POSITION_INFO}
              value={L && L.position > 0 ? <CountUp value={L.position} format={(v) => v.toFixed(1)} /> : '-'}
              delta={posDelta != null ? <PositionChange placesUp={posDelta} /> : undefined}
              trend={<Sparkline data={search.map((s) => ({ ...s, position: plotAvgPos(s.position) }))} dataKey="position" invert />}
              onClick={() => navigate(page('search'))}
            />
            <HeroStat
              label="Organic sessions"
              value={L && L.ga4Connected ? <CountUp value={L.sessions} format={compactNumber} /> : '-'}
              delta={L && L.ga4Connected ? <ChangeVerdict value={changePct(L.sessions, L.prevSessions)} /> : undefined}
              trend={L?.ga4Connected ? <Sparkline data={search} dataKey="sessions" /> : undefined}
              hint={L ? (L.ga4Connected ? `${pct(L.organicShare, 0)} of all sessions · ${compactNumber(L.keyEvents)} key events` : d.ga4?.connected ? 'Connected: the figures arrive with the next weekly report' : 'Google Analytics is not connected') : 'From Google Analytics 4'}
              onClick={() => navigate(page('search'))}
            />
          </>
        }
      />

      {/* CR26-W (client report 2026-11-26, I3): one story first. What we do for you on our own, and the most important next steps.
          CR26 fix round (review M2): "Needs you" means one list in the app, the Pipeline's (approvals, steps on your website, pages to
          publish: what the autopilot waits on you for). This panel is the top of Recommendations, so it has its own name. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <DoingForYou d={d} />
        <Panel
          title={OVERVIEW_NEXT_STEPS}
          icon={<Lightbulb />}
          description={d.recommendations.length ? `${recsCount(d)}, most urgent first` : undefined}
          flush
          footer={d.recommendations.length > 0 ? <MoreLink to={page('recommendations')}>{d.recommendationsTotal != null ? `All ${plural(d.recommendationsTotal, 'recommendation')}` : `All ${d.recommendations.length}${d.recommendations.length >= OVERVIEW_RECS ? '+' : ''} recommendations`}</MoreLink> : undefined}
        >
          {recs.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {recRows.slice(0, 3).map(({ lead: rec, more }) => {
                const meta = CATEGORY_META[rec.category] ?? CATEGORY_META.setup;
                return (
                  <InsightItem
                    key={rec.id}
                    icon={meta.icon}
                    meta={
                      <>
                        <PriorityBadge priority={rec.priority} short />
                        <span className="text-xs text-ink-3">{meta.label}</span>
                        {more.length > 0 && (
                          <Link to={page('recommendations')} className="text-xs text-ink-3 underline-offset-2 hover:text-ink-2 hover:underline">
                            {d.recommendations.length >= OVERVIEW_RECS ? 'and more like this' : `+${more.length} more like this`}
                          </Link>
                        )}
                      </>
                    }
                    title={rec.title}
                    titleAttr={rec.title}
                    clampTitle
                    description={rec.evidence ? <span className="block truncate tabular">{rec.evidence}</span> : <span className="line-clamp-1">{rec.detail}</span>}
                    detail={rec.evidence ? rec.detail : undefined}
                    detailLabel="Why it matters"
                    action={rec.action ? <RecommendationButton action={rec.action} /> : undefined}
                    actionPosition="below"
                  />
                );
              })}
            </ul>
          ) : (
            <EmptyState className="py-8" icon={<Lightbulb className="size-5" />} title="Nothing urgent" description="Recommendations appear as tracking, audits and monitors report in. Check back after the next weekly run." />
          )}
        </Panel>
      </div>

      {/* site health, AI answers, links and rankings: one card each */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <MetricCard
          label={healthLabelFor(H?.reportType)}
          icon={<Gauge />}
          info={TECHNICAL_HEALTH_LINE}
          tone={H && scoreTone(H.healthScore) !== 'accent' ? (scoreTone(H.healthScore) as 'good' | 'warning' | 'critical') : 'blue'}
          visual={H ? <ScoreRing label={healthLabelFor(H.reportType)} value={H.healthScore} display={<CountUp value={H.healthScore} />} suffix="/100" size={68} /> : undefined}
          value="-"
          delta={H ? <Delta value={diff(H.healthScore, prevHealth?.healthScore)} suffix=" pts" digits={0} /> : undefined}
          sparkline={<Sparkline data={health} dataKey="healthScore" />}
          meta={H ? <HealthHint grade={H.grade} score={H.healthScore} critical={H.critical} high={H.high} at={H.auditedAt} /> : d.autopilot?.audit && d.site.trackingStatus === 'active' ? 'Your autopilot runs the first audit on its own' : 'Run a technical audit to score the site'}
          onClick={() => navigate(page('technical'))}
        />
        <PagesInGoogleCard p={pig} loading={pigLoading} onClick={() => navigate(page('indexing'))} />
        <MetricCard
          label="Named in AI answers"
          icon={<Bot />}
          visual={A && A.mentionRate != null ? <ScoreRing label="Named in AI answers" value={A.mentionRate} tone="accent" display={<CountUp value={A.mentionRate} format={(v) => pct(v)} />} valueText={pct(A.mentionRate)} size={68} /> : undefined}
          value={A && A.mentionRate == null ? 'Not measured' : '-'}
          delta={A ? <AiDelta compare={A.compare} metric="named_rate" method={aiNamedHint(A, aiWindowLabel(A.compare)).method} /> : undefined}
          deltaLabel={A?.compare?.comparable ? 'vs last comparable check' : undefined}
          sparkline={<Sparkline data={ai} dataKey="mentionRate" />}
          meta={A ? `Share of voice ${A.shareOfVoice == null ? 'not measured' : pct(A.shareOfVoice)} · cited in ${pct(A.citationRate)}` : 'ChatGPT, Perplexity, Gemini, Claude and Google AI'}
          onClick={() => navigate(page('ai'))}
        />
        <MetricCard
          label={B?.unionDomains != null ? 'Referring sites' : 'Referring domains'}
          icon={<Link2 />}
          value={B ? <CountUp value={B.unionDomains ?? B.referringDomains} format={compactNumber} /> : '-'}
          delta={B && B.unionDomains == null ? <Delta value={diff(B.referringDomains, prevLinks?.referringDomains)} suffix="" digits={0} /> : undefined}
          deltaLabel={B && B.unionDomains == null ? 'vs last month' : undefined}
          sparkline={<Sparkline data={links} dataKey="referringDomains" />}
          meta={
            B
              ? B.unionDomains != null
                ? `All sources · DataForSEO ${compactNumber(B.referringDomains)} · ${B.bestLinks ?? 0} best links · spam ${B.spamScore}`
                : `${compactNumber(B.backlinks)} backlinks · spam score ${B.spamScore}`
              : 'Sites that link to you'
          }
          onClick={() => navigate(page('backlinks'))}
        />
        <MetricCard
          label="Keywords in the top 10"
          icon={<Activity />}
          info={r.keywords ? `${r.top3} in the top 3 · ${r.top10} in the top 10 · ${r.top50} in the top 50 · ${r.keywords} tracked` : undefined}
          value={r.keywords ? <CountUp value={r.top10} /> : '-'}
          deltaLabel={r.keywords ? `of ${plural(r.keywords, 'keyword')} tracked` : undefined}
          sparkline={
            r.keywords ? (
              <div className="flex h-full items-center">
                <DistributionBar label="Tracked keywords by position" segments={keywordBuckets(r)} legend={false} className="w-full" />
              </div>
            ) : undefined
          }
          meta={r.keywords ? <DistributionLegend segments={keywordBuckets(r)} /> : 'Track keywords or plan a keyword ladder'}
          onClick={() => navigate(page('rankings'))}
        />
      </div>

      {/* CR26-W (I3): the trends, the content figures, alerts and reports, one click away (the choice is remembered in this browser) */}
      <OverviewMore d={d}>
        {/* the chart card stretches with the movers next to it and the chart grows into the space */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SearchTrend series={search} kind={d.search.seriesKind} loading={refetching} className="lg:col-span-2" annotations={d.search.annotations} lineage={d.search.lineage} />
          <MoversCard d={d} />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <MiniTrend
            title={healthLabelFor(H?.reportType)}
            icon={<Gauge />}
            empty={!health.length}
            emptyText="No audit yet"
            emptyAction={<ToolButton mode="audit" size="sm">Run a technical audit</ToolButton>}
            more={<MoreLink to={page('technical')}>Technical health</MoreLink>}
            series={[{ key: 'healthScore', label: healthLabelFor(H?.reportType), format: (v) => `${v}/100` }]}
            data={health}
            xKey="auditedAt"
            xFormat={timeAxisFormat(health.map((h) => h.auditedAt))}
            yDomain={[0, 100]}
            loading={refetching}
          />
          <MiniTrend
            title="AI answers"
            icon={<Bot />}
            empty={!ai.length}
            emptyText="No AI visibility check yet"
            emptyAction={<ToolButton mode="ai_visibility" size="sm">Run an AI visibility check</ToolButton>}
            more={<MoreLink to={page('ai')}>AI visibility</MoreLink>}
            series={[
              { key: 'mentionRate', label: 'Named', format: (v) => pct(v) },
              { key: 'citationRate', label: 'Cited', format: (v) => pct(v) },
              { key: 'shareOfVoice', label: 'Share of voice', format: (v) => pct(v) },
            ]}
            data={ai}
            xKey="checkedAt"
            xFormat={timeAxisFormat(ai.map((x) => x.checkedAt))}
            yFormat={(v) => `${v}%`}
            loading={refetching}
          />
          <MiniTrend
            title="Referring domains"
            icon={<Link2 />}
            empty={!links.length}
            emptyText="No backlink check yet"
            emptyAction={<ToolButton mode="backlinks" size="sm">Run a backlink check</ToolButton>}
            more={<MoreLink to={page('backlinks')}>Backlinks</MoreLink>}
            series={[{ key: 'referringDomains', label: 'Referring domains' }]}
            data={links}
            xKey="month"
            xFormat={fmtMonthShort}
            loading={refetching}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ContentCard d={d} className="lg:col-span-2" />
          <AlertsCard d={d} />
        </div>

        <Panel title="Latest reports" icon={<FileText />} flush footer={d.reports.length > 0 ? <MoreLink to={paths.reports(org.id)}>All reports</MoreLink> : undefined}>
          <ReportList
            orgId={org.id}
            reports={d.reports}
            limit={6}
            empty={<EmptyState className="py-8" icon={<FileText className="size-5" />} title="No reports yet" description="Weekly tracking, audits, AI visibility and backlink checks deliver their reports here, with PDF and Word downloads." />}
          />
        </Panel>
      </OverviewMore>
    </Stagger>
  );
}

/** CR26-W (I3): what the autopilot checks on its own for this website, in words ("Google search, AI answers and your links"). */
export function autopilotChecksLine(d: Pick<OverviewData, 'site' | 'autopilot'>): string {
  if (d.site.trackingStatus !== 'active') return '';
  const parts = ['Google search and rankings', d.autopilot?.aiVisibility !== false ? 'AI answers' : '', d.autopilot?.backlinks !== false ? 'the sites that link to you' : ''].filter(Boolean);
  const words = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return `We check ${words}${d.autopilot?.audit !== false ? ', with a technical audit every month' : ''}.`;
}

/**
 * CR26-W (client report 2026-11-26, I3): the Overview's first panel, "What we are doing for you": the autopilot in one line, the pages
 * written for you and how many are live, and the plan of the next weekly run. The figures are the Content card's (one reading).
 */
function DoingForYou({ d }: { d: OverviewData }) {
  const { page } = useSitePage();
  const day = useCycleDay();
  const c = d.content;
  const status = d.site.trackingStatus;
  const checks = autopilotChecksLine(d);
  return (
    <Panel
      title="What we are doing for you"
      icon={<Workflow />}
      description={
        status === 'active'
          ? `Your autopilot runs ${day.every}. You publish the pages; the rest runs on its own.`
          : status === 'paused'
            ? 'Your autopilot is paused: nothing runs until it is resumed.'
            : 'Your autopilot starts with weekly tracking.'
      }
      footer={
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <MoreLink to={page('pipeline')}>See the Pipeline</MoreLink>
          <MoreLink to={page('content')}>Your pages</MoreLink>
        </div>
      }
    >
      <div className="space-y-4">
        {checks && (
          <p className="flex items-start gap-2.5 text-[13px] leading-snug text-ink-2">
            <IconTile size="xs" tone="good">
              <CheckCircle2 />
            </IconTile>
            {checks}
          </p>
        )}
        {c.started > 0 ? (
          <ProgressBar label="Pages written for you that are live" value={c.published} max={c.started} valueLabel={liveLine(c.published, c.started)} tone={c.published >= c.started ? 'good' : 'accent'} />
        ) : (
          <p className="text-[13px] leading-snug text-ink-3">No page written yet. {c.pagesPerWeek ? `We write ${plural(c.pagesPerWeek, 'page')} a week for your keywords.` : 'Pages a week is off.'}</p>
        )}
        {c.started > 0 && (
          <p className="text-xs leading-snug text-ink-3">
            {c.pagesPerWeek ? `${plural(c.pagesPerWeek, 'page')} a week for your keywords` : 'Pages a week is off'}
            {c.pendingPublish > 0 ? ` · ${plural(c.pendingPublish, 'page waits', 'pages wait')} for you to publish ${c.pendingPublish === 1 ? 'it' : 'them'}` : ''}
            {(c.needsFix ?? 0) > 0 ? ` · ${plural(c.needsFix ?? 0, 'page needs', 'pages need')} your edits` : ''}
          </p>
        )}
        <ComingUpSummary />
      </div>
    </Panel>
  );
}

/** Whether the person left "Trends, alerts and reports" open (this browser); false when never set or storage is not available. */
function readMoreOpen(): boolean {
  try {
    return window.localStorage.getItem('alv.overview.more') === '1';
  } catch {
    return false;
  }
}

/**
 * CR26-W (I3): the trends, movers, the content figures, alerts and the latest reports behind one row, closed by default and remembered.
 * Its line says what is inside and carries what must not be missed while it is closed (open alerts, a check-in due). The charts are
 * drawn the first time it opens.
 */
function OverviewMore({ d, children }: { d: OverviewData; children: ReactNode }) {
  const [open, setOpen] = useState(readMoreOpen);
  const [seen, setSeen] = useState(open);
  const id = useId();
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) setSeen(true);
    try {
      window.localStorage.setItem('alv.overview.more', next ? '1' : '0');
    } catch {
      // storage blocked: it still opens, it is just not remembered
    }
  };
  const a = d.alerts;
  return (
    <section aria-label="Trends, alerts and reports" className="min-w-0">
      <Card>
        <DisclosureButton
          open={open}
          onToggle={toggle}
          controls={id}
          variant="row"
          className="rounded-xl px-5 py-4 transition-colors duration-150 ease-brand hover:bg-surface-2/60"
          icon={
            <>
              <IconTile size="sm">
                <TrendingUp />
              </IconTile>
              <span className="min-w-0">
                <span className="block font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">Trends, alerts and reports</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-snug font-normal text-ink-3">
                  Search trend, ranking movers, your pages, alerts and the latest reports.
                  {a.open > 0 && <StatusBadge tone="warning">{plural(a.open, 'open alert')}</StatusBadge>}
                  {a.checkinDue && <StatusBadge tone="warning">Check-in due</StatusBadge>}
                </span>
              </span>
            </>
          }
          label={null}
        />
        <CollapsePanel open={open} id={id}>
          <div className="space-y-4 border-t border-line p-4 sm:p-5">{seen ? children : null}</div>
        </CollapsePanel>
      </Card>
    </section>
  );
}

/** Tracked keywords split by position (the counts are cumulative: top 10 includes the top 3). */
function keywordBuckets(r: OverviewData['rankings']) {
  return [
    { label: 'Top 3', value: r.top3, color: SEQ[5] },
    { label: '4-10', value: r.top10 - r.top3, color: SEQ[3] },
    { label: '11-50', value: r.top50 - r.top10, color: SEQ[1] },
    // TR28-A: the board's own split (older servers: the rest of the count)
    { label: 'Not in the top 50', value: r.out ?? Math.max(0, r.keywords - r.top50), color: 'var(--surface-3)' },
    ...(r.unknown ? [{ label: 'No recent check', value: r.unknown, color: 'var(--surface-2)' }] : []),
  ];
}

/** The hero's headline: how clicks from Google moved over the last 28 days. */
function searchHeadline(L: OverviewData['search']['latest']): string {
  if (!L) return 'Search data arrives with weekly tracking';
  const n = compactNumber(L.clicks);
  const ch = changePct(L.clicks, L.prevClicks);
  if (ch == null) return `${n} ${L.clicks === 1 ? 'click' : 'clicks'} from Google in the last 28 days`;
  // same threshold as the Delta chip under it (one decimal): "steady" only when that chip shows no change
  if (ch >= 0.05) return `Clicks from Google are up ${ch.toFixed(1)}% to ${n}`;
  if (ch <= -0.05) return `Clicks from Google are down ${Math.abs(ch).toFixed(1)}% to ${n}`;
  return `Clicks from Google are steady at ${n}`;
}

/** How many recommendations the overview endpoint sends (server/src/services/recommendations.ts: `.slice(0, 6)`). At the cap the
 *  Overview cannot count a family (review L3): it says "and more like this", linking to Recommendations. */
const OVERVIEW_RECS = 6;

/** TR28-A (H3): "27 recommendations" (the Recommendations page's count); an older server: "6+ recommendations" from its top 6. */
function recsCount(d: OverviewData): string {
  if (d.recommendationsTotal != null) return plural(d.recommendationsTotal, 'recommendation');
  return d.recommendations.length >= OVERVIEW_RECS ? `${d.recommendations.length}+ recommendations` : plural(d.recommendations.length, 'recommendation');
}

/** CR26 fix round (review M2): the Overview's list of the top recommendations. "Needs you" stays the Pipeline's list only. */
export const OVERVIEW_NEXT_STEPS = 'Most important next steps';

/** The hero's second line: how much is waiting for you. */
function recsLine(d: OverviewData): string {
  const n = d.recommendations.length;
  if (!n) return 'Nothing urgent. Recommendations appear as tracking, audits and monitors report in.';
  // TR28-A (H3): the whole To do list's figures (the Recommendations page's), not "6+" from the top 6
  if (d.recommendationsTotal != null) {
    const t = d.recommendationsTotal;
    const h = d.recommendationsHigh ?? 0;
    return `${plural(t, 'recommendation is', 'recommendations are')} open${h ? `, ${h === t ? (t === 1 ? 'high priority' : 'all high priority') : `${h} of them high priority`}` : ''}.`;
  }
  const high = d.recommendations.filter((x) => x.priority === 'high').length;
  // the overview carries only the most urgent ones (server: OVERVIEW_RECS): at the cap there can be more
  if (n >= OVERVIEW_RECS) return `${n}+ recommendations are open${high ? `, ${high === n ? `the top ${n} all` : `${high} of the top ${n}`} high priority` : ''}.`;
  return `${plural(n, 'recommendation is', 'recommendations are')} open${high ? `, ${high === n ? (n === 1 ? 'high priority' : 'all high priority') : `${high} of them high priority`}` : ''}.`;
}

function HealthHint({ grade, score, critical, high, at }: { grade: string; score: number; critical: number; high: number; at: string }) {
  const t = scoreTone(score);
  // CR17-C (C3): the grade is always "(technical)", so "Excellent" is never read as "Google shows my pages"
  const g = technicalGrade(score)?.label ?? grade;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {g && <StatusBadge tone={t === 'accent' ? 'neutral' : t}>{g}</StatusBadge>}
      {critical > 0 && <StatusBadge tone="critical">{critical} critical</StatusBadge>}
      <StatusBadge tone={high > 0 ? 'serious' : 'neutral'}>{high} high-severity</StatusBadge>
      <span>{fmtDate(at)}</span>
    </span>
  );
}

/** Weekly tracking paused: say so first. */
function PausedNotice({ d }: { d: OverviewData }) {
  const { can, page } = useSitePage();
  if (d.site.trackingStatus !== 'paused') return null;
  return (
    <Callout
      tone="warning"
      title="Weekly tracking is paused"
      action={
        can('admin') ? (
          <ButtonLink to={page('settings/tracking')} size="sm" variant="secondary">
            Resume tracking
          </ButtonLink>
        ) : undefined
      }
    >
      Rankings, traffic and the weekly report stop updating until it is resumed.
    </Callout>
  );
}

/** What is still missing for a complete picture, as a short checklist. */
/** A checklist step the weekly autopilot does on its own: where to see when it runs (the Pipeline's This week). */
function AutopilotLink() {
  const { page } = useSitePage();
  return (
    <ButtonLink to={page('pipeline')} size="sm" variant="secondary">
      See when it runs
    </ButtonLink>
  );
}

/**
 * The setup checklist. LR28-U (client report 2026-11-28, issue 3: "shows all features in the same scenario instead of the main ones"): a
 * step the weekly autopilot does on its own (the first audit, AI and backlink checks) asks nothing of the person, so it is folded into one
 * line ("Your autopilot does these on its own"), its cards one click away; only the steps the person can do stay open. When none is
 * left, the whole checklist is that one line, and the Overview's own story starts right under it.
 */
export function SetupChecklist({ d }: { d: OverviewData }) {
  const { can, page } = useSitePage();
  const day = useCycleDay();
  const tracking = d.site.trackingStatus;
  const steps: (Step & { auto?: boolean })[] = [
    {
      done: tracking === 'active' || !!d.search.latest,
      title: 'Weekly tracking',
      icon: <TrendingUp />,
      detail: `Search Console, Analytics, Google Trends and live rank checks ${day.every}.`,
      action: (
        <div className="flex flex-wrap items-center gap-2">
          {can('admin') ? (
            <ButtonLink to={page('settings/tracking')} size="sm">
              Start weekly tracking
            </ButtonLink>
          ) : (
            <ToolButton mode="track" size="sm">
              Start weekly tracking
            </ToolButton>
          )}
          <GuideButton id="search-console-access" vars={{ domain: d.site.domain }} label="Connect Google" />
        </div>
      ),
    },
    // 2026-10-28: a first run the weekly autopilot does on its own is shown as scheduled, never as a button to run it by hand
    {
      done: !!d.health.latest,
      title: 'Technical audit',
      icon: <Gauge />,
      detail: d.autopilot?.audit ? 'Crawl, technical health score and a fix pack. Your autopilot runs it on its own; the result lands here.' : 'Crawl, technical health score and a fix pack.',
      action: d.autopilot?.audit ? <AutopilotLink /> : <ToolButton mode="audit" size="sm">Run a technical audit</ToolButton>,
      auto: !!d.autopilot?.audit && tracking === 'active',
    },
    {
      done: !!d.ai.latest,
      title: 'AI visibility baseline',
      icon: <Bot />,
      detail: d.autopilot?.aiVisibility ? 'Are you named when buyers ask AI assistants? Your autopilot checks it on its own.' : 'Are you named when buyers ask AI assistants?',
      action: d.autopilot?.aiVisibility ? <AutopilotLink /> : <ToolButton mode="ai_visibility" size="sm">Run the check</ToolButton>,
      auto: !!d.autopilot?.aiVisibility && tracking === 'active',
    },
    {
      done: !!d.backlinks.latest,
      title: 'Backlink baseline',
      icon: <Link2 />,
      detail: d.autopilot?.backlinks ? 'Who links to you, lost links and link gaps. Your autopilot checks it on its own.' : 'Who links to you, lost links and link gaps.',
      action: d.autopilot?.backlinks ? <AutopilotLink /> : <ToolButton mode="backlinks" size="sm">Run a backlink check</ToolButton>,
      auto: !!d.autopilot?.backlinks && tracking === 'active',
    },
    { done: d.rankings.ladders > 0, title: 'A keyword to rank for', icon: <Activity />, detail: 'A ladder of pages from winnable long-tail up to the head term.', action: <ToolButton mode="ladder" size="sm">Plan a keyword ladder</ToolButton> },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done >= steps.length) return null;
  const autoOpen = steps.filter((s) => !s.done && s.auto);
  const shown = steps.filter((s) => s.done || !s.auto);
  const mine = shown.filter((s) => !s.done).length;
  const names = autoOpen.map((s) => String(s.title));
  const autoLine = names.length ? `Your autopilot does ${names.length === 1 ? 'this' : 'these'} on its own: ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}. The results land here.` : '';
  return (
    <Card className="p-5" data-testid="setup-checklist">
      <div className="flex items-center gap-4">
        <ScoreRing label="Setup progress" value={(done / steps.length) * 100} tone="accent" display={`${done}/${steps.length}`} valueText={`${done} of ${steps.length} done`} size={mine ? 56 : 44} />
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold tracking-[-0.01em] text-ink">Complete the picture</h2>
          <p className="mt-0.5 text-[13px] text-ink-3">
            {done} of {steps.length} done. {mine ? 'Each step fills a part of this dashboard.' : autoLine}
          </p>
        </div>
      </div>
      {mine > 0 && <ProgressSteps steps={shown} className="mt-4" />}
      {autoOpen.length > 0 && mine > 0 && <p className="mt-4 text-[13px] leading-snug text-ink-3">{autoLine}</p>}
      {autoOpen.length > 0 && (
        <Collapsible className="mt-1.5" label={autoOpen.length === 1 ? 'Show this step' : `Show these ${autoOpen.length} steps`} openLabel="Hide them">
          <ProgressSteps steps={autoOpen} className="mt-2" />
        </Collapsible>
      )}
    </Card>
  );
}

type Metric = 'clicks' | 'impressions' | 'position' | 'sessions';
const METRICS: { value: Metric; label: string; series: Series }[] = [
  { value: 'clicks', label: 'Clicks', series: { key: 'clicks', label: 'Clicks' } },
  { value: 'impressions', label: 'Impressions', series: { key: 'impressions', label: 'Impressions' } },
  { value: 'position', label: 'Position', series: { key: 'position', label: 'Average position', format: (v) => v.toFixed(1) } },
  { value: 'sessions', label: 'Sessions', series: { key: 'sessions', label: 'Organic sessions' } },
];

/** A chart card title with its icon tile and (optionally) the explanation behind an info tip. */
function ChartTitle({ icon, children, info }: { icon: ReactNode; children: ReactNode; info?: ReactNode }) {
  return (
    <span className="flex items-center gap-3">
      <IconTile size="sm">{icon}</IconTile>
      <span className="flex min-w-0 items-center gap-1">
        {children}
        {info && <InfoTip label="About this chart">{info}</InfoTip>}
      </span>
    </span>
  );
}

function SearchTrend({ series, kind, loading, className, annotations, lineage }: { series: OverviewData['search']['series']; kind: OverviewData['search']['seriesKind']; loading: boolean; className?: string; annotations?: OverviewData['search']['annotations']; lineage?: OverviewData['search']['lineage'] }) {
  const [metric, setMetric] = useState<Metric>('clicks');
  const { page } = useSitePage();
  const day = useCycleDay();
  const m = METRICS.find((x) => x.value === metric)!;
  const rows = series.map((r) => ({ ...r, position: plotAvgPos(r.position) }));
  const first = series[0];
  const last = series[series.length - 1];
  return (
    <ChartCard
      className={className}
      title={
        <ChartTitle
          icon={<TrendingUp />}
          info={last ? (kind === 'daily' ? `Daily Search Console values (${fmtRange(first.periodEnd, last.periodEnd)}); the weekly history starts with the next tracker run` : `Rolling 28-day totals, one point per weekly report: each point is the 28 days up to its date (${fmtRange(first.periodEnd, last.periodEnd)})`) : 'Rolling 28-day totals from Search Console and Analytics'}
        >
          Search performance
        </ChartTitle>
      }
      loading={loading}
      actions={<MetricSwitch label="Metric" value={metric} onChange={setMetric} options={METRICS.map(({ value, label }) => ({ value, label }))} />}
      table={{
        columns: [
          { key: 'periodEnd', label: '28 days to', format: (v) => fmtDate(String(v)) },
          { key: 'clicks', label: 'Clicks', align: 'right', format: (v) => compactNumber(Number(v)) },
          { key: 'impressions', label: 'Impressions', align: 'right', format: (v) => compactNumber(Number(v)) },
          { key: 'position', label: 'Avg. position', align: 'right', format: (v) => (v ? Number(v).toFixed(1) : '-') },
          { key: 'sessions', label: 'Organic sessions', align: 'right', format: (v) => compactNumber(Number(v)) },
        ],
        rows: [...series].reverse(),
      }}
      footer={
        <div className="space-y-1.5">
          <AnnotationLegend annotations={annotations} data={rows} xKey="periodEnd" />
          {/* TR28-A (M6): a weekly chart carries the weekly history's lineage (the whole span its points cover), not the latest 28 days' */}
          <LineageNote lineage={lineage?.find((l) => (kind === 'weekly' ? /^Weekly history/ : /^Clicks, impressions/).test(l.figure))} />
          <MoreLink to={page('search')}>Daily data, queries and landing pages</MoreLink>
        </div>
      }
    >
      {series.length ? (
        <FillHeight min={300}>
          {(h) => <TimeSeriesChart data={rows} xKey="periodEnd" series={[m.series]} area={metric !== 'position'} invertY={metric === 'position'} height={h} yFormat={metric === 'position' ? (v) => String(Math.round(v)) : undefined} annotations={annotations} />}
        </FillHeight>
      ) : (
        <EmptyState
          icon={<TrendingUp className="size-5" />}
          title="No search data yet"
          description={`Weekly tracking reads Search Console and Google Analytics ${day.every}; the first report arrives a few minutes after you start it.`}
        />
      )}
    </ChartCard>
  );
}

function MiniTrend({
  title,
  icon,
  data,
  xKey,
  series,
  empty,
  emptyText,
  emptyAction,
  more,
  yDomain,
  yFormat,
  xFormat,
  loading,
}: {
  title: string;
  icon: ReactNode;
  data: Record<string, unknown>[];
  xKey: string;
  series: Series[];
  empty: boolean;
  emptyText: string;
  emptyAction: ReactNode;
  more: ReactNode;
  yDomain?: [number, number];
  yFormat?: (v: number) => string;
  xFormat?: (v: unknown) => string;
  loading: boolean;
}) {
  return (
    <ChartCard
      title={<ChartTitle icon={icon}>{title}</ChartTitle>}
      series={empty ? undefined : series}
      loading={loading}
      footer={more}
      table={{
        columns: [{ key: xKey, label: 'Date', format: (v) => (xKey === 'month' ? fmtMonthShort(v) : xFormat && xFormat(v).includes(':') ? fmtDateTime(String(v)) : fmtDate(String(v))) }, ...series.map((s) => ({ key: s.key, label: s.label, align: 'right' as const, format: (v: unknown) => (s.format ? s.format(Number(v)) : compactNumber(Number(v))) }))],
        rows: [...data].reverse(),
      }}
    >
      {empty ? (
        <EmptyState className="py-8" icon={<span className="[&_svg]:size-5">{icon}</span>} title={emptyText} action={emptyAction} />
      ) : (
        <TimeSeriesChart data={data} xKey={xKey} series={series} height={170} yDomain={yDomain} yFormat={yFormat} xFormat={xFormat} area={series.length === 1} />
      )}
    </ChartCard>
  );
}

function MoversCard({ d }: { d: OverviewData }) {
  const { page, can } = useSitePage();
  const r = d.rankings;
  return (
    <Panel title="Ranking movers" icon={<Activity />} description="Biggest changes at the latest weekly check" flush footer={<MoreLink to={page('rankings')}>All rankings</MoreLink>}>
      <div className="grid grid-cols-3 gap-2 px-5 pb-3">
        {(
          [
            ['Top 3', r.top3, SEQ[5]],
            ['Top 10', r.top10, SEQ[3]],
            ['Top 50', r.top50, SEQ[1]],
          ] as const
        ).map(([label, value, color]) => (
          <div key={label} className="rounded-lg bg-surface-2 px-3 py-2">
            <MiniStat
              label={
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-[3px]" style={{ background: color }} aria-hidden />
                  {label}
                </span>
              }
              value={value}
            />
          </div>
        ))}
      </div>
      {r.movers.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {r.movers.slice(0, 6).map((m) => (
            <li key={m.keyword} className="flex items-center gap-3 px-5 py-2.5 transition-colors duration-150 ease-brand hover:bg-surface-2/50">
              <span className="min-w-0 flex-1 truncate text-sm text-ink" title={m.keyword}>
                {m.keyword}
              </span>
              <span className="shrink-0 text-xs tabular text-ink-3">
                {posText(m.from)} to <span className="font-medium text-ink">{posText(m.to)}</span>
              </span>
              <PositionMove prev={m.from} cur={m.to} className="w-24 shrink-0 justify-end" />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          className="border-t border-line py-8"
          icon={<Activity className="size-5" />}
          title={r.keywords ? 'No movement this week' : 'No keywords tracked yet'}
          description={r.keywords ? `${plural(r.keywords, 'keyword')} checked weekly; positions held steady.` : 'Plan a keyword ladder or add keywords to weekly tracking.'}
          action={!r.keywords && can('member') ? <ButtonLink to={page('pipeline/new')} size="sm">Rank for a keyword</ButtonLink> : undefined}
        />
      )}
    </Panel>
  );
}

/** One figure of the content pipeline: icon tile, value, label, the explanation behind an info tip. */
function ContentStat({ icon, tone, label, value, info, hint }: { icon: ReactNode; tone: 'blue' | 'good' | 'warning' | 'neutral'; label: string; value: ReactNode; info?: string; hint?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-line p-3 transition-colors duration-150 ease-brand hover:border-line-strong">
      <IconTile tone={tone} size="sm">
        {icon}
      </IconTile>
      <div className="min-w-0">
        <div className="font-display text-xl leading-none font-semibold tracking-[-0.01em] text-ink">{typeof value === 'number' ? <CountUp value={value} /> : value}</div>
        <div className="mt-1.5 flex items-center gap-0.5 text-xs font-medium text-ink-3">
          {label}
          {info && <InfoTip label={`About ${label.toLowerCase()}`}>{info}</InfoTip>}
        </div>
        {hint && <div className="mt-0.5 text-xs leading-snug text-ink-3">{hint}</div>}
      </div>
    </div>
  );
}

export function ContentCard({ d, className }: { d: OverviewData; className?: string }) {
  const { page } = useSitePage();
  const c = d.content;
  return (
    <Panel className={className} title="Content pipeline" icon={<PenSquare />} footer={<MoreLink to={page('content')}>Content</MoreLink>}>
      {/* B2 (pre-launch run 2026-10-21): one count in one wording, the Content page's: written pages, how many are live, how many wait
          to be published and how many need a fix first (a draft that failed its quality check is never "waiting to publish") */}
      {c.started > 0 && <ProgressBar className="mb-4" label="Live" value={c.published} max={c.started} valueLabel={liveLine(c.published, c.started)} tone={c.published >= c.started ? 'good' : 'accent'} />}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5">
        <ContentStat icon={<PenSquare />} tone="blue" label="Pages written" value={c.started} info="written by the engine, live or not" />
        <ContentStat icon={<CheckCircle2 />} tone={c.published > 0 ? 'good' : 'neutral'} label="Published" value={c.published} info="live and checked" />
        <ContentStat icon={<Clock />} tone={c.pendingPublish > 0 ? 'warning' : 'neutral'} label="Waiting to publish" value={c.pendingPublish} info={c.pendingPublish ? 'written, not live yet' : 'nothing waiting'} />
        <ContentStat icon={<Clock />} tone={(c.needsFix ?? 0) > 0 ? 'warning' : 'neutral'} label="Needs your edits" value={c.needsFix ?? 0} info={(c.needsFix ?? 0) ? 'failed the quality check: finish it by hand' : 'nothing to edit'} />
        <ContentStat icon={<CalendarDays />} tone="blue" label="Pages a week for your keyword" value={c.pagesPerWeek || 'Off'} hint={`${plural(c.caseStudies, 'case study', 'case studies')} on file`} />
      </div>
      {c.pendingPublish > 0 && (
        <Callout tone="warning" className="mt-4">
          {plural(c.pendingPublish, 'page is', 'pages are')} written but not live. Nothing can rank before it is published. Publish it and report the URL.
        </Callout>
      )}
      {(c.needsFix ?? 0) > 0 && (
        <Callout tone="warning" className="mt-4">
          {plural(c.needsFix ?? 0, 'written page needs', 'written pages need')} your edits: the draft did not pass the quality check, so it is not ready to publish. {DRAFT_BY_HAND}.
        </Callout>
      )}
    </Panel>
  );
}

function AlertsCard({ d }: { d: OverviewData }) {
  const { page } = useSitePage();
  const a = d.alerts;
  return (
    <Panel
      title="Alerts & check-ins"
      icon={<BellRing />}
      info="Changes on your key pages found by the daily page watch, and Search Console notices (manual actions, security issues, indexing). An alert closes by itself when the problem is gone."
      footer={<MoreLink to={page('alerts')}>Alerts & check-ins</MoreLink>}
    >
      <div className={cn('flex items-center gap-4 rounded-lg p-4', a.open > 0 ? 'bg-warning-soft' : 'bg-good-soft')}>
        <span className="font-display text-4xl leading-none font-semibold tracking-[-0.01em] text-ink">
          <CountUp value={a.open} />
        </span>
        <div className="min-w-0">
          {a.open > 0 ? <StatusBadge tone="warning">Open {a.open === 1 ? 'alert' : 'alerts'}</StatusBadge> : <StatusBadge tone="good">No open alerts</StatusBadge>}
        </div>
      </div>
      {a.checkinDue ? (
        <Callout tone="warning" className="mt-4" title="Monthly check-in due">
          Two minutes in Search Console: manual actions, security issues and the Pages report.
          <div className="mt-2">
            <ToolButton mode="checkin" size="sm">
              Record the check-in
            </ToolButton>
          </div>
        </Callout>
      ) : (
        <p className="mt-4 flex items-center gap-2.5 text-[13px] text-good-text">
          <IconTile tone="good" size="xs">
            <CheckCircle2 />
          </IconTile>
          This month's check-in is recorded
        </p>
      )}
    </Panel>
  );
}
