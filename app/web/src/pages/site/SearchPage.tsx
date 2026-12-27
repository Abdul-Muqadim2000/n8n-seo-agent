import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowUpDown, BarChart3, CalendarRange, CheckCircle2, FileText, FlaskConical, Lightbulb, LineChart, Minus, MousePointerClick, PieChart, Search, Sparkles, Target, TrendingDown, TrendingUp, TriangleAlert, Users } from 'lucide-react';
import { CHANGE_TEST_METHOD, CHANGE_VERDICT_TONES, changePct, compactNumber, ga4ConnectionState, gscConnectionState, titleCase, type Lineage, type MetricsPoint, type SearchData, type TrendPoint } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { useClicks, useSiteData } from '@/lib/queries';
import { visibleClicks } from '@/lib/click-rate';
import { ApiRequestError } from '@/lib/api';
import { useOrgCtx } from '@/lib/context';
import { useCycleDay } from '@/lib/cycle-day';
import { paths } from '@/lib/paths';
import { fmtAgo, fmtDate } from '@/lib/utils';
import { AnnotationLegend, ChartCard, LineageNote, ShareBars, Sparkline, TimeSeriesChart, type Series } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Callout, EmptyState, ErrorState } from '@/components/ui/feedback';
import { Delta, Meter, PageHeader } from '@/components/ui/misc';
import { ChangeVerdict, PositionChange } from '@/components/insight/verdict';
import { CountUp, HeroLink, HeroStat, IconTile, MetricCard, ScoreRing, Stagger, SummaryHero } from '@/components/insight';
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { DataTable, type Column } from '@/components/ui/table';
import { EngineActionList } from './_components/actions';
import { ClicksTab } from './_components/clicks';
import { DataGate, MetricSwitch, Panel, RunAnalysisMenu, SectionHeading, ToolButton, useSitePage } from './_components/kit';
import { diff, fmtRange, pct, ratioPct, sortByDate, urlPath } from './_components/format';
import { AVG_POSITION_INFO, plotAvgPos } from './_components/positions';
import { QueryChangeTable, QueryExplorer } from './_components/QueryExplorer';
import { ChartTitle, DashSkeleton, HeroChip, HeroEyebrow } from './_components/visuals';

export default function SearchPage() {
  const { org, site } = useSitePage();
  const q = useSiteData(org.id, site.id, 'search');
  const { me } = useOrgCtx();
  // CLICKS TO WIN (2026-12-27): a second tab, only where it is on (or in trial, for a platform admin). Otherwise this page is what it was.
  const cq = useClicks(org.id, site.id);
  const clicks = visibleClicks(cq.data, !!me.platformAdmin);
  const [params, setParams] = useSearchParams();
  const wanted = params.get('tab') === 'clicks';
  const main = (
    <DataGate q={q} skeleton={<DashSkeleton />}>
      {(d) => <SearchBody d={d} refetching={q.isFetching} />}
    </DataGate>
  );
  return (
    <div>
      <PageHeader icon={<TrendingUp />} title="Search & traffic" description={`Google Search Console and Analytics for ${site.domain}: clicks, queries, landing pages and demand trends.`} actions={<RunAnalysisMenu />} />
      {clicks ? (
        <Tabs
          value={wanted ? 'clicks' : 'search'}
          onValueChange={(v) => {
            const next = new URLSearchParams(params);
            if (v === 'clicks') next.set('tab', 'clicks');
            else next.delete('tab');
            next.delete('page');
            setParams(next, { replace: true });
          }}
        >
          <TabList>
            <Tab value="search">Search & traffic</Tab>
            <Tab value="clicks">
              Clicks to win
              {clicks.mode === 'shadow' && <Badge tone="accent">Trial</Badge>}
            </Tab>
          </TabList>
          <TabPanel value="search">{main}</TabPanel>
          <TabPanel value="clicks">
            <ClicksTab d={clicks} q={cq} />
          </TabPanel>
        </Tabs>
      ) : wanted && cq.isPending ? (
        // a link straight to the tab: wait for its answer instead of showing the other tab first
        <DashSkeleton />
      ) : wanted && cq.isError && !(cq.error instanceof ApiRequestError && cq.error.status >= 400 && cq.error.status < 500) ? (
        <ErrorState error={cq.error} onRetry={() => void cq.refetch()} title="Could not load Clicks to win" />
      ) : (
        main
      )}
    </div>
  );
}

interface Totals {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}
interface Ga {
  sessions: number;
  engaged: number;
  keyEvents: number;
}

function SearchBody({ d, refetching }: { d: SearchData; refetching: boolean }) {
  const { org, site, can, page } = useSitePage();
  const day = useCycleDay(site);
  const S = d.snapshot;
  const metrics = useMemo(() => sortByDate(d.metrics, (m) => m.periodEnd), [d.metrics]);
  const M: MetricsPoint | null = metrics.length ? metrics[metrics.length - 1] : null;

  if (!S && !M && !d.queries.length && !d.trends.length) {
    return (
      <EmptyState
        icon={<Search className="size-5" />}
        title="No search data yet"
        description={`Weekly tracking reads Search Console, Google Analytics, Google Trends and live rankings ${day.every}. The first report arrives a few minutes after you start it.`}
        action={
          can('admin') ? (
            <ButtonLink to={page('settings/tracking')}>Start weekly tracking</ButtonLink>
          ) : (
            <ToolButton mode="track" variant="primary">
              Start weekly tracking
            </ToolButton>
          )
        }
      />
    );
  }

  const cur: Totals | null = S?.gsc.current ?? (M ? { clicks: M.clicks, impressions: M.impressions, ctr: M.ctr, position: M.position } : null);
  const prev: Totals | null = S?.gsc.previous ?? (M ? { clicks: M.prevClicks, impressions: M.prevImpressions, ctr: M.prevCtr, position: M.prevPosition } : null);
  // the newer of the latest weekly report and the live check on Verification & Google (the same rule as Overview and Recommendations)
  const gsc = gscConnectionState({
    report: S ? { receivedAt: S.receivedAt, connected: S.gsc.connected, property: S.gsc.property } : M ? { receivedAt: M.checkedAt, connected: M.gscConnected, property: null } : null,
    tracking: d.connection,
  });
  const gscOn = gsc.connected;
  const gaOn = S?.ga4.connected ?? M?.ga4Connected ?? false;
  // 2026-10-28: connected by the shared rule (newer of the weekly report and the app's own check), apart from figures being in the report yet
  const ga4 = ga4ConnectionState({
    report: S ? { receivedAt: S.receivedAt, connected: S.ga4.connected, propertyId: S.ga4.propertyId, error: S.ga4.error ?? null } : M ? { receivedAt: M.checkedAt, connected: M.ga4Connected, propertyId: null } : null,
    tracking: d.connection,
  });
  const org1: Ga | null = S?.ga4.organic ?? (M ? { sessions: M.sessions, engaged: M.engagedSessions, keyEvents: M.keyEvents } : null);
  const org0: Ga | null = S?.ga4.organicPrev ?? (M ? { sessions: M.prevSessions, engaged: M.prevEngagedSessions, keyEvents: M.prevKeyEvents } : null);
  const share = S?.ga4.organicShare ?? M?.organicShare ?? null;
  const gDaily = (S?.gsc.daily ?? []).map((r) => ({ ...r, position: plotAvgPos(r.position) }));
  const aDaily = S?.ga4.daily ?? [];
  const period = S?.period ?? (M ? { current: { start: M.periodStart, end: M.periodEnd }, previous: null } : null);
  const posDelta = cur && prev && cur.position > 0 && prev.position > 0 ? prev.position - cur.position : null;
  // LT-TR-F2: the latest report's alerts one per line, each with what a newer reading of its page says since (absent from an older API: as before)
  const alertItems = M?.alertItems ?? (M?.alerts ?? []).map((text) => ({ text, since: '' }));
  const alerts = alertItems.filter((a) => !a.since);
  const settled = alertItems.filter((a) => a.since);

  return (
    <Stagger className="space-y-6">
      {!gscOn && S?.gsc.error && (
        <Callout
          tone="warning"
          title="Search Console is not connected yet"
          action={
            <>
              {can('admin') && (
                <ButtonLink to={page('settings/verification')} size="sm" variant="secondary">
                  Connect it
                </ButtonLink>
              )}
              <GuideButton id="search-console-access" vars={{ domain: site.domain }} />
            </>
          }
        >
          Add the service account as a user of the Search Console property. Reported error: {S.gsc.error}
        </Callout>
      )}
      {/* G12 (2026-10-13): a before / after comparison that straddles a break in Google's own data is not a comparison */}
      {d.dataBreaks.map((b) => (
        <Callout key={b.name} tone="warning" title={`${b.name} (${b.start} to ${b.end}): figures either side are not comparable`}>
          {b.detail}
        </Callout>
      ))}
      {alerts.length > 0 && (
        <Callout tone="warning" title={M?.checkedAt ? `Alerts from the weekly report of ${fmtDate(M.checkedAt)}` : "This week's alerts"}>
          <ul className="list-disc space-y-0.5 pl-4">
            {alerts.map((a, i) => (
              <li key={`${i}-${a.text}`}>{a.text}</li>
            ))}
          </ul>
          {settled.length > 0 && (
            <p className="mt-2 text-xs text-ink-3">
              {/* LT-TR-F2: an alert a newer reading settles is never shown as an alert for today */}
              {settled.map((a) => a.since).join(' ')}
            </p>
          )}
        </Callout>
      )}
      {alerts.length === 0 && settled.length > 0 && (
        <p className="text-xs text-ink-3">{`The weekly report of ${M?.checkedAt ? fmtDate(M.checkedAt) : 'this week'} had ${settled.length === 1 ? 'one alert' : `${settled.length} alerts`} that newer readings settle: ${settled.map((a) => a.since).join(' ')}`}</p>
      )}

      {/* Search Console: how clicks moved over the last 28 days, the connections and the latest weekly report */}
      <SummaryHero
        tone="blue"
        eyebrow={
          <HeroEyebrow tag="Google Search Console">
            {period ? `Last 28 days: ${fmtRange(period.current.start, period.current.end)}` : 'No period yet'}
            {period?.previous ? `, compared with ${fmtRange(period.previous.start, period.previous.end)}` : ''}
          </HeroEyebrow>
        }
        title={clicksHeadline(cur, changePct(cur?.clicks, prev?.clicks) ?? S?.gsc.deltas.clicksPct)}
        description={S?.brief?.headline || 'Clicks and impressions from Google Search, last 28 days against the 28 days before.'}
        actions={
          <>
            {gscOn ? (
              <HeroChip icon={<CheckCircle2 />} title={gsc.awaitingReport ? 'Connected. The first figures arrive with the next tracking report.' : undefined}>
                Search Console{gsc.property ? ` · ${gsc.property}` : ''}
                {gsc.awaitingReport ? ' · figures with the next report' : ''}
              </HeroChip>
            ) : (
              <HeroChip icon={<TriangleAlert />} to={page('settings/verification')} title={S?.gsc.error ?? undefined}>
                Search Console is not connected. Connect it
              </HeroChip>
            )}
            {gaOn ? (
              <HeroChip icon={<CheckCircle2 />}>Analytics{S?.ga4.propertyId || d.connection.ga4PropertyId ? ` · ${S?.ga4.propertyId ?? d.connection.ga4PropertyId}` : ''}</HeroChip>
            ) : ga4.connected ? (
              <HeroChip icon={<CheckCircle2 />}>Analytics connected · its figures arrive with the next weekly report</HeroChip>
            ) : (
              <HeroChip icon={<TriangleAlert />} to={page('settings/tracking')}>
                Analytics is not connected. Choose a property
              </HeroChip>
            )}
            {S && (
              <HeroLink to={paths.report(org.id, S.reportId)} className="ml-1">
                <FileText className="size-3.5" aria-hidden />
                Weekly report · {fmtAgo(S.receivedAt)}
              </HeroLink>
            )}
          </>
        }
        stats={
          <>
            <HeroStat
              label="Clicks"
              value={cur ? <CountUp value={cur.clicks} format={compactNumber} /> : '-'}
              delta={<ChangeVerdict value={changePct(cur?.clicks, prev?.clicks) ?? S?.gsc.deltas.clicksPct} />}
              trend={<Sparkline data={gDaily} dataKey="clicks" />}
              hint={prev ? `Previously ${compactNumber(prev.clicks)}` : undefined}
            />
            <HeroStat
              label="Impressions"
              value={cur ? <CountUp value={cur.impressions} format={compactNumber} /> : '-'}
              delta={<ChangeVerdict value={changePct(cur?.impressions, prev?.impressions) ?? S?.gsc.deltas.impressionsPct} />}
              trend={<Sparkline data={gDaily} dataKey="impressions" />}
              hint={prev ? `Previously ${compactNumber(prev.impressions)}` : undefined}
            />
            <HeroStat
              label="Click-through rate"
              info="Share of impressions that became a click"
              value={cur ? <CountUp value={cur.ctr} format={(v) => ratioPct(v, 2)} /> : '-'}
              delta={<ChangeVerdict value={S?.gsc.deltas.ctrPts ?? (cur && prev ? (cur.ctr - prev.ctr) * 100 : null)} suffix=" pts" digits={2} />}
              hint={prev ? `from ${ratioPct(prev.ctr, 2)}` : 'Share of impressions that became a click'}
            />
            <HeroStat
              label="Average position"
              info={AVG_POSITION_INFO}
              value={cur && cur.position > 0 ? <CountUp value={cur.position} format={(v) => v.toFixed(1)} /> : '-'}
              delta={<PositionChange placesUp={posDelta} />}
              trend={<Sparkline data={gDaily} dataKey="position" invert />}
              hint={prev && prev.position > 0 ? `Previously ${prev.position.toFixed(1)} · a lower number is better` : 'A lower number is better'}
            />
          </>
        }
      />

      {S?.brief?.summary && (
        <Panel title="The week in brief" icon={<Sparkles />} description={`Weekly report of ${fmtDate(S.receivedAt)}`} info="Written by the engine from this week's Search Console, Analytics, Trends and rank data">
          <p className="max-w-4xl text-sm leading-relaxed text-ink-2">{S.brief.summary}</p>
        </Panel>
      )}

      <section>
        <SectionHeading
          icon={<BarChart3 />}
          title="Google Analytics 4: organic search"
          description="Visits from every search engine (Google, Bing and others), same 28 days"
          info="Google Analytics counts visits from all search engines; Search Console counts clicks from Google only. A visit can also start without a click Search Console records, so sessions and clicks never match."
        />
        {gaOn && org1 ? (
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard
              label="Organic sessions"
              icon={<Users />}
              value={<CountUp value={org1.sessions} format={compactNumber} />}
              delta={<ChangeVerdict value={changePct(org1.sessions, org0?.sessions)} />}
              sparkline={<Sparkline data={aDaily} dataKey="sessions" />}
              meta={org0 ? `Previously ${compactNumber(org0.sessions)}` : undefined}
            />
            <MetricCard
              label="Engaged sessions"
              icon={<MousePointerClick />}
              value={<CountUp value={org1.engaged} format={compactNumber} />}
              delta={<ChangeVerdict value={changePct(org1.engaged, org0?.engaged)} />}
              sparkline={<Sparkline data={aDaily} dataKey="engaged" />}
              meta={`${org1.sessions ? `${pct((org1.engaged / org1.sessions) * 100, 0)} engagement rate` : 'No sessions'}${org0 ? ` · previously ${compactNumber(org0.engaged)}` : ''}`}
            />
            <MetricCard
              label="Key events"
              icon={<Target />}
              info="Conversions from organic visits"
              value={<CountUp value={org1.keyEvents} format={compactNumber} />}
              delta={<ChangeVerdict value={changePct(org1.keyEvents, org0?.keyEvents)} />}
              sparkline={<Sparkline data={aDaily} dataKey="keyEvents" />}
              meta={`Conversions from organic visits${org0 ? ` · previously ${compactNumber(org0.keyEvents)}` : ''}`}
            />
            <MetricCard
              label="Organic share"
              icon={<PieChart />}
              visual={share != null ? <ScoreRing label="Organic share" value={share} tone="accent" display={<CountUp value={share} format={(v) => pct(v, 0)} />} valueText={pct(share, 0)} size={68} /> : undefined}
              value="-"
              meta={S?.ga4.total ? `of ${compactNumber(S.ga4.total.sessions)} sessions from all channels${S.ga4.totalPrev ? ` (previously ${compactNumber(S.ga4.totalPrev.sessions)})` : ''}` : 'of all sessions'}
            />
          </div>
        ) : (
          <Card>
            <EmptyState
              className="py-8"
              icon={<BarChart3 className="size-5" />}
              title="Google Analytics is not connected"
              description="Give the service account Viewer access to your GA4 property, then choose the property in tracking settings. Sessions, key events and landing pages appear from the next weekly report."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {can('admin') && (
                    <ButtonLink to={page('settings/tracking')} variant="secondary">
                      Choose a GA4 property
                    </ButtonLink>
                  )}
                  <GuideButton id="ga4-access" vars={{ domain: site.domain }} />
                </div>
              }
            />
          </Card>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <GscDailyChart rows={gDaily} range={period?.previous ? fmtRange(period.previous.start, period.current.end) : null} loading={refetching} annotations={d.annotations} lineage={lineageOf(d, /^Clicks, impressions/)} />
        <GaDailyChart rows={aDaily} connected={gaOn} loading={refetching} lineage={lineageOf(d, /^Organic sessions/)} />
      </div>

      <ChangeTests tests={d.changeTests} lineage={lineageOf(d, /^Did this change help/)} />

      {S && gaOn && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-5 xl:items-start">
          <Panel title="Traffic by channel" icon={<PieChart />} description="Sessions per channel, last 28 days" info="Share of all sessions; the number after each bar is sessions. Organic search is highlighted." className="xl:col-span-2">
            {S.ga4.channels.length ? (
              <ShareBars
                highlight="Organic Search"
                valueFormat={(v) => `${v.toFixed(0)}%`}
                items={(() => {
                  const total = S.ga4.channels.reduce((a, c) => a + c.sessions, 0) || 1;
                  return [...S.ga4.channels].sort((a, b) => b.sessions - a.sessions).map((c) => ({ label: c.channel, value: (c.sessions / total) * 100, sub: `${compactNumber(c.sessions)}` }));
                })()}
              />
            ) : (
              <p className="py-6 text-center text-sm text-ink-3">No channel data in this report.</p>
            )}
          </Panel>
          <Panel title="Organic landing pages" icon={<FileText />} description="Where organic visitors land, with the change against the previous 28 days" className="xl:col-span-3" flush>
            <LandingTable rows={S.ga4.landing} />
          </Panel>
        </div>
      )}

      <section>
        <SectionHeading
          icon={<Search />}
          title="Queries"
          description={
            S?.gsc.named && cur && cur.clicks > S.gsc.named.clicks
              ? `Every query Search Console reported in a weekly report. The named queries add up to ${compactNumber(S.gsc.named.clicks)} of the ${compactNumber(cur.clicks)} clicks: Search Console does not name rare searches, their clicks count only in the total.`
              : 'Every query Search Console reported in a weekly report, with its live Google position for tracked keywords'
          }
          info="Avg. position is Search Console's average over 28 days; Live is this week's live Google check for keywords you track."
        />
        <Card className="p-4">
          {d.queries.length ? <QueryExplorer queries={d.queries} periods={d.periods} named={Object.fromEntries(metrics.map((m) => [m.periodEnd, m.queries]))} trackedTotal={d.tracked?.total} /> : <EmptyState className="py-8" icon={<Search className="size-5" />} title="No query data yet" description="Queries arrive with the first weekly report once Search Console is connected." />}
        </Card>
      </section>

      {S && (
        <section>
          <SectionHeading icon={<ArrowUpDown />} title="What changed this week" description="Queries that gained or lost the most clicks, and queries that appeared or disappeared" />
          <Card className="px-4 pb-4">
            <Tabs defaultValue="winners">
              <TabList>
                <Tab value="winners" count={S.gsc.winners.length}>
                  <TrendingUp className="size-4 text-good-text" aria-hidden />
                  Winners
                </Tab>
                <Tab value="losers" count={S.gsc.losers.length}>
                  <TrendingDown className="size-4 text-critical-text" aria-hidden />
                  Losers
                </Tab>
                <Tab value="new" count={S.gsc.newQueries.length}>
                  <Sparkles className="size-4 text-accent-text" aria-hidden />
                  New
                </Tab>
                <Tab value="lost" count={S.gsc.lostQueries.length}>
                  <Minus className="size-4 text-ink-3" aria-hidden />
                  Lost
                </Tab>
              </TabList>
              <TabPanel value="winners">
                <QueryChangeTable rows={S.gsc.winners} empty="No query gained clicks this period." />
              </TabPanel>
              <TabPanel value="losers">
                <QueryChangeTable rows={S.gsc.losers} empty="No query lost clicks this period." />
              </TabPanel>
              <TabPanel value="new">
                <QueryChangeTable rows={S.gsc.newQueries} empty="No new queries this period." />
              </TabPanel>
              <TabPanel value="lost">
                <QueryChangeTable rows={S.gsc.lostQueries} empty="No query disappeared this period." />
              </TabPanel>
            </Tabs>
          </Card>
        </section>
      )}

      {S && S.actions.length > 0 && (
        <Panel title="What the engine recommends" description={`From the weekly report of ${fmtDate(S.receivedAt)}`} flush icon={<Lightbulb />}>
          <EngineActionList actions={S.actions.filter((a) => !a.since)} />
          {S.actions.some((a) => a.since) && (
            // LT-TR-F1: a step of this report a newer reading settles (the page is in Google now, the address redirects now) is left out
            <p className="border-t border-line px-4 py-3 text-xs text-ink-3">{`Left out: ${S.actions.filter((a) => a.since).map((a) => a.since).join(' ')}`}</p>
          )}
        </Panel>
      )}

      <TrendsSection trends={d.trends} />

      {metrics.length > 0 && <WeeklyHistory metrics={metrics} loading={refetching} annotations={d.annotations} lineage={lineageOf(d, /^Weekly history/)} />}
    </Stagger>
  );
}

/** G29: the lineage entry behind one figure group, by its name */
const lineageOf = (d: SearchData, re: RegExp): Lineage | undefined => d.lineage.find((l) => re.test(l.figure));

/**
 * G12 (2026-10-13, FIX_PLAN; criterion 3.4): did a change help? Each published or rewritten page is read against the site's other
 * pages over the same weeks, and the verdict stays graded: nothing here says a change caused a move.
 */
function ChangeTests({ tests, lineage: l }: { tests: SearchData['changeTests']; lineage: Lineage | undefined }) {
  const { site } = useSitePage();
  if (!tests.length) return null;
  const columns: Column<SearchData['changeTests'][number]>[] = [
    {
      key: 'url',
      header: 'Page',
      sortValue: (r) => r.url,
      cell: (r) => (
        <a href={r.url} target="_blank" rel="noopener noreferrer" className="block max-w-[18rem] truncate text-[13px] text-accent-text transition-colors duration-150 ease-brand hover:underline" title={r.url}>
          {urlPath(r.url) || r.url}
        </a>
      ),
    },
    { key: 'change', header: 'Change', hideOnMobile: true, sortValue: (r) => r.change, cell: (r) => <span className="text-ink-2">{r.change === 'rewritten' ? 'Rewritten' : 'Published'}</span> },
    { key: 't0', header: 'When', sortValue: (r) => r.t0, cell: (r) => <span className="tabular text-ink-2">{fmtDate(r.t0)}</span> },
    { key: 'weeks', header: 'Weeks', align: 'right', hideOnMobile: true, sortValue: (r) => r.weeks, cell: (r) => r.weeks },
    {
      key: 'position',
      header: 'Position',
      align: 'right',
      sortValue: (r) => r.position,
      cell: (r) => (r.basePosition ? <span className="tabular">{r.basePosition.toFixed(1)} to {r.position.toFixed(1)}</span> : <span className="text-ink-3">-</span>),
    },
    {
      key: 'verdict',
      header: 'Verdict',
      sortValue: (r) => r.verdict,
      cell: (r) => (
        <span className="flex flex-col gap-0.5">
          <Badge tone={CHANGE_VERDICT_TONES[r.verdict] === 'good' ? 'good' : 'neutral'}>{r.verdictLabel}</Badge>
          {r.note && <span className="text-[11px] leading-snug text-ink-3">{r.note}</span>}
        </span>
      ),
    },
  ];
  return (
    <Panel
      title="Did your changes help?"
      icon={<FlaskConical />}
      description={`Each page of ${site.domain} that went live, read against the website's other pages over the same weeks`}
      info={CHANGE_TEST_METHOD}
      flush
      footer={<LineageNote lineage={l} />}
    >
      <div className="px-4 pb-4">
        <DataTable rows={tests} columns={columns} rowKey={(r) => `${r.url}|${r.t0}`} initialSort={{ key: 't0', dir: 'desc' }} dense pageSize={8} empty="No page of this website has a recorded publish date yet." />
      </div>
    </Panel>
  );
}

/** The hero's headline: how clicks from Google moved over the last 28 days. */
function clicksHeadline(cur: Totals | null, ch: number | null | undefined): string {
  if (!cur) return 'Search data arrives with weekly tracking';
  const n = compactNumber(cur.clicks);
  if (ch == null || !Number.isFinite(ch)) return `${n} ${cur.clicks === 1 ? 'click' : 'clicks'} from Google in the last 28 days`;
  // TR28-A (L6): the Overview's words and rounding (one decimal), so one change reads the same on both pages
  if (ch >= 0.05) return `Clicks from Google are up ${ch.toFixed(1)}% to ${n}`;
  if (ch <= -0.05) return `Clicks from Google are down ${Math.abs(ch).toFixed(1)}% to ${n}`;
  return `Clicks from Google are steady at ${n}`;
}

type GMetric = 'clicks' | 'impressions' | 'position';
function GscDailyChart({ rows, range, loading, annotations, lineage: l }: { rows: { date: string; clicks: number; impressions: number; position: number | null }[]; range: string | null; loading: boolean; annotations?: SearchData['annotations']; lineage?: Lineage }) {
  const [m, setM] = useState<GMetric>('clicks');
  const series: Record<GMetric, Series> = {
    clicks: { key: 'clicks', label: 'Clicks' },
    impressions: { key: 'impressions', label: 'Impressions' },
    position: { key: 'position', label: 'Average position', format: (v) => v.toFixed(1) },
  };
  return (
    <ChartCard
      title={<ChartTitle icon={<MousePointerClick />}>Search Console, daily</ChartTitle>}
      description={range ? `${range} (the previous and the current 28 days)` : 'Daily values from the latest weekly report'}
      loading={loading}
      actions={<MetricSwitch label="Metric" value={m} onChange={setM} options={[{ value: 'clicks', label: 'Clicks' }, { value: 'impressions', label: 'Impressions' }, { value: 'position', label: 'Position' }]} />}
      table={{
        columns: [
          { key: 'date', label: 'Day', format: (v) => fmtDate(String(v)) },
          { key: 'clicks', label: 'Clicks', align: 'right' },
          { key: 'impressions', label: 'Impressions', align: 'right' },
          { key: 'position', label: 'Avg. position', align: 'right', format: (v) => (v == null ? '-' : Number(v).toFixed(1)) },
        ],
        rows: [...rows].reverse(),
      }}
      footer={
        <div className="space-y-1.5">
          <AnnotationLegend annotations={annotations} data={rows} xKey="date" />
          <LineageNote lineage={l} />
        </div>
      }
    >
      {rows.length ? (
        <TimeSeriesChart data={rows} xKey="date" series={[series[m]]} area={m !== 'position'} invertY={m === 'position'} height={240} yFormat={m === 'position' ? (v) => String(Math.round(v)) : undefined} annotations={annotations} />
      ) : (
        <EmptyState className="py-10" icon={<MousePointerClick className="size-5" />} title="No daily data yet" description="Daily clicks and impressions arrive with the weekly report once Search Console is connected." />
      )}
    </ChartCard>
  );
}

type AMetric = 'sessions' | 'keyEvents';
function GaDailyChart({ rows, connected, loading, lineage: l }: { rows: { date: string; sessions: number; engaged: number; keyEvents: number }[]; connected: boolean; loading: boolean; lineage?: Lineage }) {
  const [m, setM] = useState<AMetric>('sessions');
  const series: Series[] = m === 'sessions' ? [{ key: 'sessions', label: 'Organic sessions' }, { key: 'engaged', label: 'Engaged sessions' }] : [{ key: 'keyEvents', label: 'Key events' }];
  return (
    <ChartCard
      title={<ChartTitle icon={<Users />}>Organic visits, daily</ChartTitle>}
      description="Google Analytics 4, organic search channel"
      series={series}
      loading={loading}
      actions={<MetricSwitch label="Metric" value={m} onChange={setM} options={[{ value: 'sessions', label: 'Sessions' }, { value: 'keyEvents', label: 'Key events' }]} />}
      table={{
        columns: [
          { key: 'date', label: 'Day', format: (v) => fmtDate(String(v)) },
          { key: 'sessions', label: 'Sessions', align: 'right' },
          { key: 'engaged', label: 'Engaged', align: 'right' },
          { key: 'keyEvents', label: 'Key events', align: 'right' },
        ],
        rows: [...rows].reverse(),
      }}
      footer={<LineageNote lineage={l} />}
    >
      {rows.length ? (
        <TimeSeriesChart data={rows} xKey="date" series={series} area={series.length === 1} height={240} />
      ) : (
        <EmptyState className="py-10" icon={<Users className="size-5" />} title={connected ? 'No daily data in this report' : 'Analytics is not connected'} description="Daily organic sessions appear with the weekly report once a GA4 property is connected." />
      )}
    </ChartCard>
  );
}

type Landing = NonNullable<SearchData['snapshot']>['ga4']['landing'][number];
function LandingTable({ rows }: { rows: Landing[] }) {
  const { site } = useSitePage();
  const columns: Column<Landing>[] = [
    {
      key: 'page',
      header: 'Page',
      sortValue: (r) => r.page,
      cell: (r) => (
        <a href={r.page.startsWith('/') ? `https://${site.domain}${r.page}` : r.page} target="_blank" rel="noopener noreferrer" className="block max-w-[18rem] truncate text-[13px] text-accent-text hover:underline transition-colors duration-150 ease-brand" title={r.page}>
          {urlPath(r.page) || r.page}
        </a>
      ),
    },
    { key: 'sessions', header: 'Sessions', align: 'right', sortValue: (r) => r.sessions, cell: (r) => compactNumber(r.sessions) },
    { key: 'prevSessions', header: 'Before', align: 'right', hideOnMobile: true, sortValue: (r) => r.prevSessions, cell: (r) => <span className="text-ink-2">{compactNumber(r.prevSessions)}</span> },
    { key: 'delta', header: 'Change', align: 'right', sortValue: (r) => r.delta, cell: (r) => <Delta value={r.delta} suffix="" digits={0} /> },
    { key: 'engaged', header: 'Engagement', align: 'right', hideOnMobile: true, sortValue: (r) => (r.sessions ? r.engaged / r.sessions : 0), cell: (r) => (r.sessions ? pct((r.engaged / r.sessions) * 100, 0) : '-') },
    { key: 'keyEvents', header: 'Key events', align: 'right', sortValue: (r) => r.keyEvents, cell: (r) => compactNumber(r.keyEvents) },
  ];
  return (
    <div className="px-4 pb-4">
      <DataTable rows={rows} columns={columns} rowKey={(r, i) => `${r.page}|${i}`} initialSort={{ key: 'sessions', dir: 'desc' }} dense pageSize={8} empty="No organic landing pages in this report." />
    </div>
  );
}

function directionOf(dir: string): { label: string; icon: ReactNode; tone: 'accent' | 'neutral' } {
  const s = dir.toLowerCase();
  if (s.startsWith('ris') || s === 'up') return { label: 'Rising', icon: <TrendingUp className="size-3" aria-hidden />, tone: 'accent' };
  if (s.startsWith('fall') || s === 'down') return { label: 'Falling', icon: <TrendingDown className="size-3" aria-hidden />, tone: 'neutral' };
  if (s.startsWith('stab') || s === 'flat') return { label: 'Stable', icon: <Minus className="size-3" aria-hidden />, tone: 'neutral' };
  if (s === 'sparse') return { label: 'Too little data', icon: <Minus className="size-3" aria-hidden />, tone: 'neutral' };
  return { label: titleCase(dir || 'unknown'), icon: <Minus className="size-3" aria-hidden />, tone: 'neutral' };
}

function TrendsSection({ trends }: { trends: TrendPoint[] }) {
  const { can, tool } = useSitePage();
  const latest = useMemo(() => {
    const seen = new Map<string, TrendPoint>();
    for (const t of sortByDate(trends, (x) => x.checkedAt, 'desc')) if (!seen.has(t.keyword)) seen.set(t.keyword, t);
    return [...seen.values()];
  }, [trends]);
  return (
    <section>
      <SectionHeading icon={<LineChart />} title="Google Trends" description="Search interest for your tracked keywords: the last 4 weeks against the 12-month average (100 = peak interest)" />
      {latest.length ? (
        <Stagger className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {latest.map((t) => {
            const dir = directionOf(t.direction);
            return (
              <Card key={t.keyword} className="flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <IconTile size="sm" tone={dir.tone === 'accent' ? 'solid' : 'blue'}>
                      <LineChart />
                    </IconTile>
                    <h3 className="min-w-0 text-sm font-semibold text-ink">{t.keyword}</h3>
                  </div>
                  <Badge tone={dir.tone} icon={dir.icon}>
                    {dir.label}
                  </Badge>
                </div>
                <div className="mt-3 flex items-end gap-4">
                  <div>
                    <div className="text-xs text-ink-3">Change</div>
                    <div className="font-display text-xl font-semibold text-ink">{t.changePct != null && Number.isFinite(t.changePct) ? `${t.changePct > 0 ? '+' : ''}${Math.round(t.changePct)}%` : '-'}</div>
                    {(t.changePct == null || !Number.isFinite(t.changePct)) && <div className="text-xs text-ink-3">too little data to compare</div>}
                  </div>
                  <div>
                    <div className="text-xs text-ink-3">Interest now / avg.</div>
                    <div className="font-display text-xl font-semibold text-ink">
                      {t.latest}
                      <span className="text-sm font-normal text-ink-3"> / {t.average}</span>
                    </div>
                  </div>
                </div>
                <Meter className="mt-2.5" value={t.latest} label={`Search interest now: ${t.latest} of 100`} />
                <p className="mt-2 text-xs text-ink-3">
                  {t.peakDate ? `Peak ${fmtDate(t.peakDate)} · ` : ''}checked {fmtAgo(t.checkedAt)}
                </p>
                {t.rising.length > 0 && (
                  <div className="mt-3">
                    <div className="mb-1 text-xs font-medium text-ink-2">Rising related searches</div>
                    <div className="flex flex-wrap gap-1">
                      {t.rising.slice(0, 6).map((r) =>
                        can('member') ? (
                          <Link key={r} to={tool('verdict', { keyword: r })} className="inline-flex h-6 items-center gap-1 rounded-md bg-accent-soft px-2 text-xs text-accent-text hover:underline transition-colors duration-150 ease-brand" title="Check this keyword">
                            <TrendingUp className="size-3" aria-hidden />
                            {r}
                          </Link>
                        ) : (
                          <Badge key={r}>{r}</Badge>
                        ),
                      )}
                    </div>
                  </div>
                )}
                {t.top.length > 0 && (
                  <div className="mt-3">
                    <div className="mb-1 text-xs font-medium text-ink-2">Top related searches</div>
                    <div className="flex flex-wrap gap-1">
                      {t.top.slice(0, 6).map((r) => (
                        <span key={r} className="inline-flex h-6 items-center rounded-md bg-surface-2 px-2 text-xs text-ink-2">
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </Stagger>
      ) : (
        <Card>
          <EmptyState className="py-8" icon={<LineChart className="size-5" />} title="No trend data yet" description="Google Trends is read for your tracked keywords with the weekly report (refreshed about every 25 days)." />
        </Card>
      )}
    </section>
  );
}

type WMetric = 'clicks' | 'impressions' | 'position' | 'sessions' | 'striking';
const W_OPTIONS: { value: WMetric; label: string; series: Series }[] = [
  { value: 'clicks', label: 'Clicks', series: { key: 'clicks', label: 'Clicks' } },
  { value: 'impressions', label: 'Impressions', series: { key: 'impressions', label: 'Impressions' } },
  { value: 'position', label: 'Position', series: { key: 'position', label: 'Average position', format: (v) => v.toFixed(1) } },
  { value: 'sessions', label: 'Sessions', series: { key: 'sessions', label: 'Organic sessions' } },
  { value: 'striking', label: 'Close to page one', series: { key: 'striking', label: 'Queries close to page one' } },
];

function WeeklyHistory({ metrics, loading, annotations, lineage: l }: { metrics: MetricsPoint[]; loading: boolean; annotations?: SearchData['annotations']; lineage?: Lineage }) {
  const [m, setM] = useState<WMetric>('clicks');
  const opt = W_OPTIONS.find((o) => o.value === m)!;
  const rows = metrics.map((x) => ({ periodEnd: x.periodEnd, clicks: x.clicks, impressions: x.impressions, ctr: x.ctr, position: plotAvgPos(x.position), sessions: x.sessions, striking: x.striking, queries: x.queries }));
  const last = metrics[metrics.length - 1];
  const first = metrics[0];
  return (
    <ChartCard
      title={<ChartTitle icon={<CalendarRange />}>Weekly history</ChartTitle>}
      description={`${metrics.length} weekly ${metrics.length === 1 ? 'report' : 'reports'}, each a rolling 28-day total${metrics.length > 1 ? ` · clicks ${diff(last.clicks, first.clicks)! >= 0 ? 'up' : 'down'} ${compactNumber(Math.abs(diff(last.clicks, first.clicks) ?? 0))} since ${fmtDate(first.periodEnd)}` : ''}`}
      loading={loading}
      actions={<MetricSwitch label="Metric" value={m} onChange={setM} options={W_OPTIONS.map(({ value, label }) => ({ value, label }))} />}
      table={{
        columns: [
          { key: 'periodEnd', label: '28 days to', format: (v) => fmtDate(String(v)) },
          { key: 'clicks', label: 'Clicks', align: 'right' },
          { key: 'impressions', label: 'Impr.', align: 'right', format: (v) => compactNumber(Number(v)) },
          { key: 'ctr', label: 'CTR', align: 'right', format: (v) => ratioPct(Number(v)) },
          { key: 'position', label: 'Pos.', align: 'right', format: (v) => (v == null ? '-' : Number(v).toFixed(1)) },
          { key: 'sessions', label: 'Sessions', align: 'right' },
          { key: 'queries', label: 'Queries', align: 'right' },
          { key: 'striking', label: 'Close to page one', align: 'right' },
        ],
        rows: [...rows].reverse(),
      }}
      footer={
        <div className="space-y-1.5">
          <AnnotationLegend annotations={annotations} data={rows} xKey="periodEnd" />
          <LineageNote lineage={l} />
        </div>
      }
    >
      <TimeSeriesChart data={rows} xKey="periodEnd" series={[opt.series]} area={m !== 'position'} invertY={m === 'position'} height={240} yFormat={m === 'position' ? (v) => String(Math.round(v)) : undefined} annotations={annotations} />
    </ChartCard>
  );
}
