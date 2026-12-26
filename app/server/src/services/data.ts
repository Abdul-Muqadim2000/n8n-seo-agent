import {
  clientText,   // CR17-H (F1): the client-copy guard
  anchorLimitOf, parseAnchorMix, scorecardWeeks, type BacklinkScorecardRow,   // R3-P4 (item 10, contract 12)
  INDEXING_MERGE_KEY,
  effectiveSeverity,
  liveResolved,
  decodeEntities,
  liveGradePending,
  liveGradeTarget,
  isSiteRoot,
  mergedPairsOf,
  samePageUrl,
  type ContentLiveCheck,
  type SiteTaskCheck,
  aiRankPendingPlan,
  aiRankPlanOf,
  creditRate,
  aiRankSettingsOf,
  aiRankShadowOf,
  type AiRankActionRow,
  type AiRankPlanData,
  type AiRankRunRow,
  type AiRankSettings,
  type AiRankShadowWeek,
  creditsFor,
  normKeyword,
  clampIndexDailyCap,
  indexWatchOn,
  indexSitemapSubmitOn,
  gscConnectionState,
  ga4ConnectionState,
  aiAlertsOf,
  aiCompareInterim,
  aiEngineSetOf,
  aiPulseDayInfo,
  aiUrlsOf,
  parseAiCompareJson,
  wilsonRange,
  AI_MIN_RATE_SAMPLES,
  type AiCompareSide,
  AI_PROMPTS_STORED_DEFAULT,
  aiPanelFromJson,
  aiSegmentsFromJson,
  AI_DEFAULT_ENGINES,
  AI_PAGES_DEFAULT,
  AI_PAGES_MAX,
  COUNTRIES,
  notFixedKeys,
  profileReadiness,
  contentReadiness,
  readinessPage,
  safeJson,
  splitList,
  splitBrandForm,
  type AiAccess,
  type AiData,
  type AiDailyRow,
  type AiDay,
  type AiGrowth,
  type AiGrowthRow,
  type AiPageRow,
  type AiTargetRow,
  type AiEngineStat,
  type AiGroup,
  type AiIndex,
  type AiPerception,
  type AiTraffic,
  type AiRun,
  type AiAnswerRow,
  type AiPromptRow,
  type AiVisibilityRow,
  type AlertsData,
  type AuditFindingRow,
  type PageWatchRow,
  type AuditPoint,
  type AuditRow,
  type BacklinkLink,
  type BacklinkSnapshot,
  type BacklinkLinkAlert,
  type BacklinkSnapshotRow,
  type BacklinksData,
  type BacklinkRef,
  type BacklinkRow,
  type BacklinkCoverage,
  type LinkImportRow,
  type LinkGraphRow,
  type CadenceRow,
  type CaseStudyRow,
  type CheckinRow,
  type ConsoleAlertRow,
  type ContentData,
  type ContentLogRow,
  type EngineAction,
  type Finding,
  type Ladder,
  type LadderRow,
  type LadderSettingsRow,
  type MetricsPoint,
  type MonitorsRow,
  type KiCompetitorRow,
  type CompetitorSiteContext,
  competitorList,
  competitorRole,
  splitAiNamed,
  isRetiredProspect,
  type ProfileFields,
  type ProfileReadiness,
  type ProfileRow,
  AIC,
  aiClaimAlertNow,
  aiClaimSheetOf,
  aiClaimSheetUsed,
  aiClaimsOf,
  type ProspectRow,
  type LinkOutreachRow,
  type QueryChange,
  type QueryPoint,
  type QueryRow,
  type RankHistoryRow,
  type RankPoint,
  type SerpCompetitor,
  type SerpFeatures,
  type SerpReading,
  type RankingsData,
  type SearchData,
  type SiteMetricsRow,
  type SiteRow as DtSiteRow,
  type SiteSettingsData,
  type TechnicalData,
  type TrackerSnapshot,
  type TrackingConnection,
  type TrackedKeyword,
  type TrendPoint,
  type TrendRow,
  type MonitorSettings,
  prospectDraft,
  prospectLinkState,
  linkStatusCounts,
  draftSuperseded,
  // G12 / G29 (2026-10-13, FIX_PLAN): the chart marks, the control-group change test and the lineage every figure carries
  buildAnnotations,
  dataBreaksIn,
  pageChangeTests,
  CHANGE_TEST_METHOD,
  lineage,
  lineageAsOf,
  lineagePeriod,
  lineageSample,
  lineageUnknown,
  type ChartAnnotation,
  type Lineage,
  type PagePeriodPoint,
  AI_ENGINE_VALUES,
  aiAlertRulesOf,
  aiLegacySourcesList,
  aiEngineRatesOf,
  aiFilterSegment,
  aiLatestExtras,
  aiPromptDeleted,
  aiScopeSummary,
  aiMatchesFilter,
  aiSovOf,
  aiAnswerDetail,
  aiWilson,
  type AiFilter,
  type AiScope,
  type AiScopeSummary,
  aiTargetView,
  aiAnsweredView,
  aiPermanentMoves,
  aiQuestionPages,
  type AiQuestionInputs,
  type AiWrittenPage,
  PAGE_IN_FLIGHT_HOURS,
  checkinNotIndexed,
  trackedKeywordsLine,
  trackedKeywordsOf,
  rankBoardOf,
  rankSourcesOf,
  overlapAnnotations,
  googleFigureOf,
  poisonedSnapshot,
  isRedirectUrl,
  trackedSearchTest,
  searchAdviceGate,
  closeToPageOne,
  newQuery,
  trendChangeOf,
  rungPagePlan,
  WRITABLE_RUNG,
  type SitePageRow,
  n8nSiteId,
  hostSplitIsReal,
  engineAlertsOf,
  sinceReport,
} from '@seo/shared';
import { aiAnswerNamesYou, importToolName, backlinkPitchOf, backlinkedPagesOfSnapshots, fixPlurals } from '@seo/shared';   // TR28-E (H10): one names-you rule
import { redirectsToAdd } from '@seo/shared';   // R3-P1 (item 2): the one "Redirects to add" list
import { COMP_LINKS_NEW_DAYS, competitorLinksOf, compLinksSnapshotOf, type CompetitorLinkRow, type CompetitorLinksView } from '@seo/shared';   // B3 (launch gaps 2026-12-16): competitors' links
import { redirectPlanInputs } from './siteTasks';   // R3-5: the inputs of the one redirect plan
import { and, desc, eq, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import { config } from '../config';
import type { OrgRow, SiteRow } from '../db/schema';
import { rows as tableRows, siteRows } from '../n8n/client';
import { settingsRow } from './admin/settings';
import { indexCoverage, recheckOf, watchView } from './pageWatch';
import { liveTechnical } from './technicalLive';
import { aiChargeEntries, bucketAiCharges } from './runCredits';
import { callbackUrl, latestReport, reportsList } from './runs';
import { healGa4 } from './engineSite';
import { expectedTitles } from './clickCards';   // Clicks to win (S9): Page Watch's alert about a title this company approved
import { linkStatusOf } from './linkBuilder';   // CR17-E (F9): the one link-building status model
import { aiScheduleNextCheck, trackingStateOf } from './aiSchedule';   // CR17 review R5 L7: the one next AI check
import { cycleIntentOf, loadCycleRows } from './cycles';
import { draftAddressesFor } from './twoPages';   // CR23 (PLAN D5): what each written page improves and where it was planned
import type { ContentItem } from '@seo/shared';

// Dashboards: the n8n Data Tables of one domain (filtered server-side by `domain`), shaped for the client. JSON columns are parsed
// here; the richer weekly reports (daily series, the question grid, the engine's own actions) come from the latest callback stored
// in the app's reports table.

type P = Record<string, unknown>;
const n = (v: unknown): number => {
  const x = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(x) ? x : 0;
};
const nn = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const x = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(x) ? x : null;
};
const s = (v: unknown): string => (v == null ? '' : String(v));
const b = (v: unknown): boolean => v === true || v === 'true' || v === 1;
const o = (v: unknown): P => (v && typeof v === 'object' && !Array.isArray(v) ? (v as P) : {});
const arr = <T = P>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const byDate = <T>(get: (x: T) => string) => (a: T, c: T) => get(a).localeCompare(get(c));
/** One row per key: the one checked last (rows carry checked_at). */
function latestPer<T extends { checked_at: string }>(rows: T[], key: (r: T) => string): T[] {
  const m = new Map<string, T>();
  for (const r of rows) {
    const k = key(r);
    const cur = m.get(k);
    if (!cur || s(r.checked_at) > s(cur.checked_at)) m.set(k, r);
  }
  return [...m.values()];
}

// ---------------- site connection ----------------

export async function n8nSite(site: SiteRow): Promise<DtSiteRow | null> {
  const r = await siteRows<DtSiteRow>('sites', site.domain, { max: 5 });
  return r[0] ?? null;
}

/** The app's live check of the service account's Search Console access, stored on the site row (GET .../google). */
export function gscLiveCheckOf(site: Pick<SiteRow, 'gscCheckedAt' | 'gscReadable' | 'gscProperty'>): TrackingConnection['gscLiveCheck'] {
  if (!site.gscCheckedAt || site.gscReadable == null) return null;
  return { at: site.gscCheckedAt.toISOString(), connected: site.gscReadable, property: site.gscReadable ? site.gscProperty || null : null };
}

/** The app's live check of the chosen GA4 property (2026-10-28), null when it never got an answer. */
export function ga4LiveCheckOf(site: Pick<SiteRow, 'ga4CheckedAt' | 'ga4Readable' | 'ga4PropertyId'>): TrackingConnection['ga4LiveCheck'] {
  if (!site.ga4CheckedAt || site.ga4Readable == null) return null;
  return { at: site.ga4CheckedAt.toISOString(), connected: site.ga4Readable, propertyId: site.ga4Readable ? site.ga4PropertyId || null : null };
}

/** GA4 now: the newer of the latest weekly report and the app's live check (shared ga4ConnectionState), as gscNow for Search Console. */
export function ga4Now(snapshot: Pick<TrackerSnapshot, 'receivedAt' | 'ga4'> | null | undefined, tracking: TrackingConnection | null | undefined) {
  return ga4ConnectionState({ report: snapshot ? { receivedAt: snapshot.receivedAt, connected: snapshot.ga4.connected, propertyId: snapshot.ga4.propertyId, error: snapshot.ga4.error ?? null } : null, tracking });
}

/** Search Console now: the newer of the latest weekly report and the app's live check (shared gscConnectionState). */
export function gscNow(snapshot: Pick<TrackerSnapshot, 'receivedAt' | 'gsc'> | null | undefined, tracking: TrackingConnection | null | undefined) {
  return gscConnectionState({ report: snapshot ? { receivedAt: snapshot.receivedAt, connected: snapshot.gsc.connected, property: snapshot.gsc.property } : null, tracking });
}

/**
 * Review S3 (2026-11-12): the engine's reports reach this company only when its site row AND every ladder row of the domain carry the
 * company's current callback address (the Rank Tracker posts each ladder's report to the ladder's own address). A ladder row written by a
 * run that started before a token rotation carries the old one.
 */
export function reportsHere(row: Pick<DtSiteRow, 'callback_url'> | null, ladders: Pick<LadderRow, 'callback_url'>[], current: string): boolean {
  if (!row || row.callback_url !== current) return false;
  return !ladders.some((l) => s(l.callback_url) && s(l.callback_url) !== current);
}

/** the website's ladder rows' callback addresses (cached read; a failed read hides nothing: [] = only the site row decides) */
async function ladderCallbacks(site: SiteRow): Promise<Pick<LadderRow, 'callback_url'>[]> {
  return siteRows<LadderRow>('ladders', site.domain, { max: 2000 }).catch(() => [] as LadderRow[]);
}

function connection(row: DtSiteRow | null, org: OrgRow, site: SiteRow, ladders: Pick<LadderRow, 'callback_url'>[] = []): TrackingConnection {
  // 2026-10-28: a GA4 property chosen in the app that the engine row does not carry yet is sent once, in the background
  if (row) healGa4(site, row.ga4_property_id);
  return {
    gscLiveCheck: gscLiveCheckOf(site),
    ga4LiveCheck: ga4LiveCheckOf(site),
    reportsToThisApp: !!row && reportsHere(row, ladders, callbackUrl(org)),
    tracked: !!row,
    status: row?.status ?? null,
    gscProperty: row?.gsc_property || null,
    ga4PropertyId: row?.ga4_property_id || null,
    lastRunAt: row?.last_run_at || null,
    lastStatus: row?.last_status || null,
    keywords: splitList(row?.keywords),
  };
}

// ---------------- search & traffic ----------------

const toMetrics = (r: SiteMetricsRow): MetricsPoint => ({
  periodStart: s(r.period_start),
  periodEnd: s(r.period_end),
  checkedAt: s(r.checked_at),
  gscConnected: b(r.gsc_connected),
  ga4Connected: b(r.ga4_connected),
  clicks: n(r.clicks),
  impressions: n(r.impressions),
  ctr: n(r.ctr),
  position: n(r.position),
  prevClicks: n(r.prev_clicks),
  prevImpressions: n(r.prev_impressions),
  prevCtr: n(r.prev_ctr),
  prevPosition: n(r.prev_position),
  yoyClicks: n(r.yoy_clicks),
  yoyImpressions: n(r.yoy_impressions),
  sessions: n(r.sessions),
  engagedSessions: n(r.engaged_sessions),
  keyEvents: n(r.key_events),
  prevSessions: n(r.prev_sessions),
  prevEngagedSessions: n(r.prev_engaged_sessions),
  prevKeyEvents: n(r.prev_key_events),
  organicShare: n(r.organic_share),
  queries: n(r.queries),
  striking: n(r.striking),
  alerts: splitList(r.alerts),
});

/** RP fix-app4: exported for the as-of test (the row keeps when it was written: googleFigureOf reads it as the engine reads checked_at) */
export const toQuery = (r: QueryRow): QueryPoint => ({
  query: s(r.query),
  periodEnd: s(r.period_end),
  clicks: n(r.clicks),
  impressions: n(r.impressions),
  ctr: n(r.ctr),
  position: n(r.position),
  prevClicks: n(r.prev_clicks),
  prevImpressions: n(r.prev_impressions),
  prevPosition: n(r.prev_position),
  page: s(r.page),
  tracked: b(r.tracked),
  serpPosition: r.serp_position == null ? -1 : n(r.serp_position),
  ...(s(r.checked_at) ? { checkedAt: s(r.checked_at) } : {}),
});

const toTrend = (r: TrendRow): TrendPoint => ({
  keyword: s(r.keyword),
  checkedAt: s(r.checked_at),
  periodEnd: s(r.period_end),
  direction: s(r.direction),
  changePct: trendChangeOf({ direction: s(r.direction), changePct: nn(r.change_pct) }),   // TR28-A (M9): no "0%" for too little data
  peakDate: s(r.peak_date),
  latest: n(r.latest),
  average: n(r.average),
  rising: splitList(r.rising),
  top: splitList(r.top),
});

const toChange = (q: P): QueryChange => ({
  query: s(q.query),
  page: s(q.page),
  clicks: n(q.clicks),
  impressions: n(q.impressions),
  ctr: n(q.ctr),
  position: n(q.position),
  prevClicks: n(q.prev_clicks),
  prevImpressions: n(q.prev_impressions),
  prevPosition: n(q.prev_position),
  clicksDelta: nn(q.clicks_delta),
  positionDelta: nn(q.position_delta),
});

/** R111: the QA reasons of a `fix_draft` action, as the engine sends them (a list, or one '; '-joined string). */
const reasonList = (v: unknown): string[] => (Array.isArray(v) ? v.map(s) : s(v).split(';')).map((x) => x.trim()).filter(Boolean);

export function engineActions(list: unknown, source: EngineAction['source'], receivedAt: string): EngineAction[] {
  return arr(list)
    // R111: a `fix_draft` action is kept even when the engine sent no sentence for it, the app words it from the keyword and reasons
    .filter((a) => a && typeof a === 'object' && (a.action || a.text || (s(a.type) === 'fix_draft' && a.keyword)))
    .map((a) => ({
      source,
      priority: n(a.priority) || (s(a.type) === 'fix_draft' ? 1 : 2),
      type: s(a.type) || 'action',
      action:
        s(a.action || a.text) ||
        `Finish the draft for "${s(a.keyword)}" by hand: it did not pass the quality check, so it is not ready to publish. Fill in or delete each bracket its report lists, then publish it`,
      why: s(a.why) || (s(a.type) === 'fix_draft' && reasonList(a.reasons).length ? `The quality check found: ${reasonList(a.reasons).slice(0, 3).join('; ')}.` : ''),
      keyword: s(a.keyword) || null,
      url: s(a.url) || null,
      receivedAt,
      apiBody: a.api_body && typeof a.api_body === 'object' ? (a.api_body as Record<string, unknown>) : null,
      // CR1201-CLAIM: an AI visibility accuracy action keeps the claim's own fields (claim, correct, engines, markers, pages, cadence, next ask)
      ...(s(a.type) === 'accuracy' ? { claim: Object.fromEntries(['claim', 'correct', 'engines', 'question', 'seen_at', 'cadence', 'next_ask', 'markers', 'pages', 'carried'].filter((k) => a[k] != null).map((k) => [k, a[k]])) } : {}),
    }));
}

const totals = (t: unknown) => {
  const x = o(t);
  return Object.keys(x).length ? { clicks: n(x.clicks), impressions: n(x.impressions), ctr: n(x.ctr), position: n(x.position) } : null;
};
const ga4Block = (t: unknown) => {
  const x = o(t);
  return Object.keys(x).length ? { sessions: n(x.sessions), engaged: n(x.engaged), keyEvents: n(x.key_events), users: n(x.users) } : null;
};

export async function trackerSnapshot(org: OrgRow, site: SiteRow): Promise<TrackerSnapshot | null> {
  const latest = await latestReport(org.id, site.id, ['site_tracker']);
  if (!latest) return null;
  const p = latest.payload;
  const g = o(p.gsc);
  const a = o(p.ga4);
  const per = o(p.period);
  const cur = o(per.current);
  const prev = o(per.previous);
  return {
    reportId: latest.report.id,
    receivedAt: latest.report.receivedAt,
    period: cur.start ? { current: { start: s(cur.start), end: s(cur.end) }, previous: { start: s(prev.start), end: s(prev.end) } } : null,
    gsc: {
      connected: b(g.connected),
      property: s(g.property) || null,
      error: s(g.error) || null,
      current: totals(o(g.totals).cur),
      previous: totals(o(g.totals).prev),
      deltas: {
        clicksPct: nn(o(g.deltas).clicks_pct),
        impressionsPct: nn(o(g.deltas).impressions_pct),
        position: nn(o(g.deltas).position),
        ctrPts: nn(o(g.deltas).ctr_pts),
      },
      daily: arr(g.daily).map((d) => ({ date: s(d.date), clicks: n(d.clicks), impressions: n(d.impressions), position: n(d.position) })),
      winners: arr(g.winners).map(toChange),
      losers: arr(g.losers).map(toChange),
      newQueries: arr(g.new_queries).map(toChange),
      lostQueries: arr(g.lost_queries).map(toChange),
      // TR28-A (M8): what the named queries add up to (the rest of the clicks belong to searches Search Console does not name)
      named: o(g.anonymised).current && nn(o(o(g.anonymised).current).named_clicks) != null ? { clicks: n(o(o(g.anonymised).current).named_clicks), impressions: n(o(o(g.anonymised).current).named_impressions) } : null,
    },
    ga4: {
      connected: b(a.connected),
      propertyId: s(a.property_id) || null,
      error: s(a.error) || null,
      organic: ga4Block(o(a.organic).cur),
      organicPrev: ga4Block(o(a.organic).prev),
      total: ga4Block(o(a.total).cur),
      totalPrev: ga4Block(o(a.total).prev),
      organicShare: nn(a.organic_share),
      channels: arr(a.channels).map((c) => ({ channel: s(c.channel), sessions: n(c.sessions), keyEvents: n(c.key_events) })),
      landing: arr(a.landing).map((l) => ({ page: s(l.page), sessions: n(l.sessions), prevSessions: n(l.prev_sessions), engaged: n(l.engaged), keyEvents: n(l.key_events), delta: n(l.delta) })),
      daily: arr(a.daily).map((d) => ({ date: s(d.date), sessions: n(d.sessions), engaged: n(d.engaged), keyEvents: n(d.key_events) })),
    },
    brief: p.brief && typeof p.brief === 'object' ? (p.brief as TrackerSnapshot['brief']) : null,
    // TR28-F H12: an older report's "host split" that names the site's own host twice is no step
    actions: engineActions(p.actions, 'site_tracker', latest.report.receivedAt).filter((a) => a.type !== 'host_split' || hostSplitIsReal(p.host_split)),
  };
}

// ---------------- G12 / G29: chart annotations, change tests and lineage ----------------

/**
 * G12 (2026-10-13, FIX_PLAN; criteria 3.5 / 2.12): the events a chart is marked with, from rows the app already stores, pages that
 * went live, technical audits with the findings they cleared, and the dated registry of Google updates and data breaks
 * (`shared/src/annotations.ts`, generated from `n8n/seo-agent/v5/data/seo_events.json`). A window where nothing happened gets none.
 */
export function chartAnnotations(input: { from?: string | null; to?: string | null; log?: ContentLogRow[]; audits?: AuditRow[] }): ChartAnnotation[] {
  return buildAnnotations({
    from: input.from,
    to: input.to,
    published: (input.log ?? [])
      .filter((r) => s(r.published_at))
      .map((r) => ({ publishedAt: s(r.published_at), keyword: s(r.keyword), url: s(r.published_url), source: s(r.source) })),
    // R66: the marks compare each audit with the one before it, so they are fed one report type only, the technical audits. A full
    // report scores other findings on other weights; between two technical audits it would print "health 83 -> 70" that never happened.
    audits: (input.audits ?? []).filter((a) => s(a.report_type) !== 'full').map((a) => ({ auditedAt: s(a.audited_at), healthScore: nn(a.health_score), findings: nn(a.findings) })),
  });
}

/** the stored query rows as the change test wants them: one point per query × page × period */
const changePoints = (rows: QueryRow[]): PagePeriodPoint[] =>
  rows
    .filter((q) => s(q.page) && n(q.position) > 0)
    .map((q) => ({ periodEnd: s(q.period_end), page: s(q.page), query: s(q.query), position: n(q.position), impressions: n(q.impressions), clicks: n(q.clicks) }));

/** the dated page changes the app knows about: a page that went live (and, when it replaced one, was rewritten) */
const changesOf = (log: ContentLogRow[]): { url: string; t0: string; change: string; keyword: string }[] =>
  log
    .filter((r) => s(r.published_at) && s(r.published_url))
    .map((r) => ({
      url: s(r.published_url),
      t0: s(r.published_at).slice(0, 10),
      change: s(r.existing_page_url) && s(r.existing_page_url).replace(/\/+$/, '') === s(r.published_url).replace(/\/+$/, '') ? 'rewritten' : 'published',
      keyword: s(r.keyword),
    }));

export async function searchData(org: OrgRow, site: SiteRow): Promise<SearchData> {
  const d = site.domain;
  const [siteRow, metrics, queries, trends, snapshot, log, audits] = await Promise.all([
    n8nSite(site),
    siteRows<SiteMetricsRow>('siteMetrics', d, { sortBy: 'period_end:asc', max: 300 }),
    siteRows<QueryRow>('queryHistory', d, { sortBy: 'period_end:desc', max: 4000 }),
    siteRows<TrendRow>('trends', d, { sortBy: 'checked_at:desc', max: 300 }),
    trackerSnapshot(org, site),
    siteRows<ContentLogRow>('contentLog', d, { sortBy: 'started_at:desc', max: 500 }),
    siteRows<AuditRow>('audits', d, { sortBy: 'audited_at:asc', max: 60 }),
  ]);
  const seen = new Set<string>();
  const latestTrends = trends.filter((t) => (seen.has(t.keyword) ? false : (seen.add(t.keyword), true))).map(toTrend);
  // the Site Tracker inserts a row per run: a re-run for the same period stores the period again, keep the newest check
  const qs = latestPer(queries, (q) => `${s(q.query).toLowerCase()}|${s(q.period_end)}`);
  // TR28-A (H4 / M2 / L7): every query row carries the one rules (tracked keyword, close to page one, new), and each week's "close to page
  // one" count is the count of those rows, so the Overview, the weekly chart, the query table and the Recommendations agree
  const ladderRows = await ladderCallbacks(site);
  const flagged = searchQueryFlags(qs.map(toQuery), site, ladderRows as LadderRow[]);
  const closeBy = new Map<string, number>();
  for (const q of flagged) if (q.closeToPageOne) closeBy.set(q.periodEnd, (closeBy.get(q.periodEnd) ?? 0) + 1);
  const hasRows = new Set(flagged.map((q) => q.periodEnd));
  const ms = latestPer(metrics, (m) => s(m.period_end)).sort(byDate((m) => s(m.period_end)));
  const periods = [...new Set(qs.map((q) => s(q.period_end)))].filter(Boolean).sort().reverse();
  // the window the charts cover: the whole weekly history, or the daily series of the latest report when there is no history yet
  const from = ms[0]?.period_start || snapshot?.period?.previous.start || snapshot?.gsc.daily[0]?.date || '';
  const to = ms[ms.length - 1]?.period_end || snapshot?.period?.current.end || '';
  const annotations = chartAnnotations({ from, to, log, audits });
  const changeTests = pageChangeTests({ points: changePoints(qs), changes: changesOf(log) });
  const cur = snapshot?.period?.current ?? (ms.length ? { start: s(ms[ms.length - 1]!.period_start), end: s(ms[ms.length - 1]!.period_end) } : null);
  const curImpressions = snapshot?.gsc.current?.impressions ?? (ms.length ? n(ms[ms.length - 1]!.impressions) : null);
  const curSessions = snapshot?.ga4.organic?.sessions ?? (ms.length ? n(ms[ms.length - 1]!.sessions) : null);
  const gscOn = snapshot?.gsc.connected ?? !!ms[ms.length - 1]?.gsc_connected;
  const conn = connection(siteRow, org, site, ladderRows);
  const gscState = gscNow(snapshot, conn);
  const gaOn = snapshot?.ga4.connected ?? !!ms[ms.length - 1]?.ga4_connected;
  const ga4State = ga4Now(snapshot, conn);
  const period28 = cur ? lineagePeriod(cur.start, cur.end) : '';
  const lineageList: Lineage[] = [
    gscOn
      ? lineage('Clicks, impressions, click-through rate and average position', 'gsc', {
          period: period28,
          sample: lineageSample(curImpressions, `impressions across ${qs.filter((q) => s(q.period_end) === periods[0]).length} named queries`),
          basis: 'measured',
          note: snapshot?.period?.previous ? `compared with ${lineagePeriod(snapshot.period.previous.start, snapshot.period.previous.end)}` : '',
        })
      : lineageUnknown(
          'Clicks, impressions and positions',
          gscState.connected ? 'Search Console is connected; the measured figures arrive with the next tracking report' : 'Search Console is not connected for this website, so there is no measured search data',
        ),
    gaOn
      ? lineage('Organic sessions, engaged sessions and key events', 'ga4', { period: period28, sample: lineageSample(curSessions, 'organic sessions'), basis: 'measured' })
      : lineageUnknown(
          'Visits, engagement and key events',
          ga4State.connected ? 'Google Analytics is connected; the measured figures arrive with the next tracking report' : 'Google Analytics is not connected for this website',
        ),
    lineage('Weekly history', 'gsc', { period: lineagePeriod(from, to), sample: lineageSample(ms.length, ms.length === 1 ? 'weekly report' : 'weekly reports'), basis: 'measured', note: 'each point is a rolling 28-day total, not one week' }),
    lineage('Live Google position per tracked keyword', 'serp', {
      period: lineageAsOf(qs.find((q) => n(q.serp_position) >= 0)?.checked_at),
      sample: lineageSample(qs.filter((q) => s(q.period_end) === periods[0] && n(q.serp_position) >= 0).length, 'keywords, one results page each'),
      basis: 'one_sample',
      note: 'one country and one device, so it will differ from the Search Console average',
    }),
    latestTrends.length
      ? lineage('Search interest', 'trends', { period: 'the last 12 months', sample: lineageSample(latestTrends.length, 'keywords'), basis: 'reported', note: 'a relative index (100 = the peak of the period), not a count of searches' })
      : lineageUnknown('Search interest', 'no Google Trends reading is stored for this website yet'),
    changeTests.length
      ? lineage('Did this change help?', 'gsc_history', { period: lineagePeriod(from, to), sample: lineageSample(changeTests.length, 'page changes read'), basis: 'measured', note: CHANGE_TEST_METHOD })
      : lineageUnknown('Did this change help?', 'no page of this website has a recorded publish date yet'),
  ];
  // TR28-A (L7): the report's "New" tab lists the latest week's new queries by the one rule (the table's "New" chip counts the same rows)
  const latestNew = flagged.filter((q) => q.periodEnd === periods[0] && q.newQuery).sort((a, b) => b.impressions - a.impressions);
  // LT-TR-F2 / F1: the latest report's alerts and steps read against the newest reading of the page each names (report-since.ts)
  const since = await reportSince(site.domain, ms[ms.length - 1], snapshot);
  const snap = since.actions && snapshot ? { ...snapshot, actions: since.actions } : snapshot;
  return {
    connection: conn,
    snapshot: snap && periods[0] && snap.period?.current.end === periods[0] ? { ...snap, gsc: { ...snap.gsc, newQueries: latestNew.map(queryChangeOf) } } : snap,
    metrics: ms.map(toMetrics).map((m) => (hasRows.has(m.periodEnd) ? { ...m, striking: closeBy.get(m.periodEnd) ?? 0 } : m)).map((m, i, all) => (i === all.length - 1 && since.alertItems ? { ...m, alertItems: since.alertItems } : m)),
    queries: flagged,
    tracked: trackedTotalsOf(site, ladderRows as LadderRow[]),
    periods,
    trends: latestTrends,
    annotations,
    dataBreaks: dataBreaksIn(from, to).map((b) => ({ name: b.name, start: b.start, end: b.end, detail: b.detail ?? '' })),
    changeTests,
    lineage: lineageList,
  };
}

/**
 * TR28-A (H4 / M2 / L7): each stored Search Console query with the one rules: `tracked` = one of the tracked keywords (ladder searches + your
 * list, shared trackedKeywordsOf; the engine's own flag also marked every written page's keyword), `closeToPageOne` and `newQuery` = the
 * shared rules behind the advice gate (your brand, another site's address), the gate the Recommendations use. Pure.
 */
export function searchQueryFlags(
  queries: QueryPoint[],
  site: Pick<SiteRow, 'domain' | 'keywords' | 'country'> & Partial<Pick<SiteRow, 'brandNames' | 'competitors' | 'services'>>,
  ladders: Pick<LadderRow, 'keyword' | 'status' | 'head_keyword'>[],
): QueryPoint[] {
  const t = trackedKeywordsOf({ own: site.keywords, ladder: ladders.map((r) => ({ keyword: s(r.keyword), status: s(r.status) })), market: site.country ?? '' });
  const isTracked = trackedSearchTest(t, site.country ?? '');
  const fits = searchAdviceGate({
    domain: site.domain,
    brandNames: site.brandNames ?? [],
    competitors: site.competitors ?? [],
    services: site.services ?? [],
    chosen: ladders.flatMap((r) => [s(r.head_keyword), s(r.keyword)]).filter(Boolean),
  }).ok;
  // The engine stored no previous-period figures on its tracked-keyword rows (prev_impressions always 0 there, Site_Metrics.js qrow until
  // TR28-A): such a row reads its previous 28 days from the stored period that ended 28 days earlier (3 days either way; the weekly
  // periods before it overlap the current one). None stored: as before, no impressions.
  const periodsAsc = [...new Set(queries.map((q) => q.periodEnd))].filter(Boolean).sort();
  const seen = new Map<string, number>();
  for (const q of queries) seen.set(`${q.query.toLowerCase()}|${q.periodEnd}`, q.impressions);
  const dayMs = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
  const prevOf = (q: QueryPoint): number => {
    if (q.prevImpressions > 0 || !q.tracked) return q.prevImpressions;
    const want = dayMs(q.periodEnd) - 28 * 864e5;
    const before = periodsAsc.filter((p) => Math.abs(dayMs(p) - want) <= 3 * 864e5).sort((a, b) => Math.abs(dayMs(a) - want) - Math.abs(dayMs(b) - want))[0];
    return before ? (seen.get(`${q.query.toLowerCase()}|${before}`) ?? 0) : 0;
  };
  // LT-A2 (launch test 2026-12-01): a tracked keyword is ONE row of a period: the query written as the keyword, else the spelling of the
  // same search Google showed most. Before, every spelling was a tracked row ("ai development company", "... in uae", "... uae" for
  // "ai development companies"), so the table's "Tracked" chip read 11 beside the Overview's 9 tracked keywords.
  const rep = new Map<string, QueryPoint>();
  for (const q of queries) {
    if (!isTracked(q.query)) continue;
    const kw = t.keywords.find((k) => k.keyword.toLowerCase() === q.query.trim().toLowerCase()) ?? t.keywords.find((k) => trackedSearchTest({ keywords: [k] }, site.country ?? '')(q.query));
    if (!kw) continue;
    const key = `${kw.keyword.toLowerCase()}|${q.periodEnd}`;
    const cur = rep.get(key);
    const exact = (x: QueryPoint) => x.query.trim().toLowerCase() === kw.keyword.toLowerCase();
    if (!cur || (exact(q) && !exact(cur)) || (exact(q) === exact(cur) && q.impressions > cur.impressions)) rep.set(key, q);
  }
  const chosen = new Set(rep.values());
  return queries.map((q) => ({ ...q, tracked: chosen.has(q), closeToPageOne: closeToPageOne(q, fits), newQuery: newQuery({ ...q, prevImpressions: prevOf(q) }, fits) }));
}

/** LT-A2: the one tracked-keyword count of a website (shared trackedKeywordsOf, as rankingsData counts it), for Search and traffic. */
export function trackedTotalsOf(
  site: Pick<SiteRow, 'keywords' | 'country'>,
  ladders: Pick<LadderRow, 'keyword' | 'status'>[],
): { total: number; fromLadders: number; fromYourList: number } {
  const t = trackedKeywordsOf({ own: site.keywords, ladder: ladders.map((r) => ({ keyword: s(r.keyword), status: s(r.status) })), market: site.country ?? '' });
  return { total: t.total, fromLadders: t.fromLadders, fromYourList: t.fromYourList };
}

/** A query row as the report's change lists show it. */
const queryChangeOf = (q: QueryPoint): QueryChange => ({
  query: q.query,
  page: q.page,
  clicks: q.clicks,
  impressions: q.impressions,
  ctr: q.ctr,
  position: q.position,
  prevClicks: q.prevClicks,
  prevImpressions: q.prevImpressions,
  prevPosition: q.prevPosition,
  clicksDelta: q.clicks - q.prevClicks,
  positionDelta: q.position > 0 && q.prevPosition > 0 ? Math.round((q.prevPosition - q.position) * 10) / 10 : null,
});

// ---------------- rankings ----------------

/**
 * G6: a mobile check is a second reading of the same keyword, so it never belongs in the position series. Rows written before G6 have
 * no device at all, and those are desktop checks.
 */
const isMobile = (r: RankHistoryRow) => s(r.device) === 'mobile';
const desktopRows = (rows: RankHistoryRow[]) => rows.filter((r) => !isMobile(r));

const sov = (r: RankHistoryRow | undefined): number | null => {
  const v = r?.share_of_voice;
  if (v == null || v === ('' as unknown)) return null;
  const x = Number(v);
  return Number.isFinite(x) && x >= 0 ? x : null; // -1 = the check failed: no share, not 0%
};

type FeatJson = {
  unavailable?: boolean; checked_at?: string | null;
  ai_overview?: { shown?: boolean | null; cites_us?: boolean | null; content_loaded?: boolean; cited_domains?: string[] };
  featured_snippet?: { shown?: boolean | null; ours?: boolean | null; domain?: string };
  people_also_ask?: { shown?: boolean | null; count?: number; questions?: string[] };
  local_pack?: { shown?: boolean | null; ours?: boolean | null };
  video?: { shown?: boolean | null }; shopping?: { shown?: boolean | null };
};
type CompJson = {
  our_position?: number | null; method?: string;
  above?: { d?: string; p?: number | null; t?: boolean }[];
  competitors?: { d?: string; p?: number | null; t?: boolean }[];
};
const SNAP_REDIRECT = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:goto|url|search\/url|aclk)(?=[?/#]|$)|bing\.com\/ck\/a(?=[?/#]|$))/i;
const snapHost = (u: string) => (u.match(/^https?:\/\/([^/?#\s]+)/i)?.[1] ?? '').toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
export function snapTop(top: { p?: number; u?: string; t?: string; x?: number }[]): { position: number; url: string; title: string; host?: string; approximate?: boolean }[] {
  return top.filter((t) => s(t.u) && !SNAP_REDIRECT.test(s(t.u))).map((t) => (t.x ? { position: n(t.p), url: '', title: s(t.t), host: snapHost(s(t.u)), approximate: true } : { position: n(t.p), url: s(t.u), title: s(t.t) }));
}
type SnapJson = { at?: string | null; device?: string; top?: { p?: number; u?: string; t?: string; x?: number }[] };

const tri = (v: boolean | null | undefined): boolean | null => (v === true ? true : v === false ? false : null);
const comps = (list: CompJson['above']): SerpCompetitor[] =>
  (list ?? []).filter((x) => s(x.d)).map((x) => ({ domain: s(x.d), position: x.p == null ? null : n(x.p), tracked: x.t === true }));

/** the labels the tables show; the same words the weekly e-mail uses (_rank_serp.js RS.featureChips) */
function featureLabels(f: SerpFeatures): string[] {
  if (f.unavailable) return ['not read'];
  const out: string[] = [];
  if (f.aiOverview.shown) out.push(`AI Overview${f.aiOverview.citesUs === true ? ' (cites you)' : f.aiOverview.citesUs === null ? ' (sources not loaded)' : ''}`);
  if (f.featuredSnippet.shown) out.push(`Snippet${f.featuredSnippet.ours ? ' (yours)' : ''}`);
  if (f.peopleAlsoAsk.shown) out.push('PAA');
  if (f.localPack.shown) out.push(`Local pack${f.localPack.ours ? ' (yours)' : ''}`);
  if (f.video) out.push('Video');
  if (f.shopping) out.push('Shopping');
  return out;
}

/** G6: the results page of the latest desktop check of one keyword, plus the latest mobile reading when one was bought */
export function serpReading(rows: RankHistoryRow[], ctx?: CompetitorSiteContext): SerpReading | null {
  const desk = desktopRows(rows).slice().sort(byDate((r) => s(r.checked_at)));
  const last = desk[desk.length - 1];
  const raw = last?.features_json ? safeJson<FeatJson | null>(last.features_json, null) : null;
  const mobRow = rows.filter(isMobile).slice().sort(byDate((r) => s(r.checked_at))).pop();
  const mobile = mobRow && n(mobRow.position) >= 0 ? { position: n(mobRow.position), checkedAt: s(mobRow.checked_at) } : null;
  if (!raw) return mobile ? { features: emptyFeatures(), shareOfVoice: null, method: '', above: [], competitors: [], snapshot: { at: null, device: 'desktop', top: [] }, mobile } : null;
  const c = safeJson<CompJson>(last?.competitors_json ?? '', {});
  const snap = safeJson<SnapJson>(last?.snapshot_json ?? '', {});
  const features: SerpFeatures = {
    unavailable: raw.unavailable === true,
    checkedAt: raw.checked_at ?? (last ? s(last.checked_at) : null),
    aiOverview: { shown: tri(raw.ai_overview?.shown), citesUs: tri(raw.ai_overview?.cites_us), sourcesLoaded: raw.ai_overview?.content_loaded === true, citedDomains: (raw.ai_overview?.cited_domains ?? []).map(s).filter(Boolean) },
    featuredSnippet: { shown: tri(raw.featured_snippet?.shown), ours: tri(raw.featured_snippet?.ours), domain: s(raw.featured_snippet?.domain) },
    peopleAlsoAsk: { shown: tri(raw.people_also_ask?.shown), count: n(raw.people_also_ask?.count), questions: (raw.people_also_ask?.questions ?? []).map(s).filter(Boolean) },
    localPack: { shown: tri(raw.local_pack?.shown), ours: tri(raw.local_pack?.ours) },
    video: tri(raw.video?.shown),
    shopping: tri(raw.shopping?.shown),
    labels: [],
  };
  features.labels = featureLabels(features);
  return {
    features,
    shareOfVoice: sov(last),
    method: s(c.method),
    // CR17-F: with the website's context, each domain carries the one role rule's answer (a directory or a software maker is not a rival)
    above: withRoles(comps(c.above), ctx),
    competitors: withRoles(comps(c.competitors), ctx),
    // SERP-GOTO (2026-11-08): an approximate address (x: 1, recovered from Google's breadcrumb) is shown as its site with no link; a reading
    // stored with bare Google redirect links shows none of them
    snapshot: { at: snap.at ?? null, device: s(snap.device) || 'desktop', top: snapTop(snap.top ?? []) },
    mobile,
  };
}

const withRoles = (list: SerpReading['above'], ctx?: CompetitorSiteContext): SerpReading['above'] =>
  ctx ? list.map((x) => (x.domain.includes('.') ? { ...x, role: competitorRole(x.domain, ctx).role } : x)) : list;

function emptyFeatures(): SerpFeatures {
  return {
    unavailable: true, checkedAt: null,
    aiOverview: { shown: null, citesUs: null, sourcesLoaded: false, citedDomains: [] },
    featuredSnippet: { shown: null, ours: null, domain: '' },
    peopleAlsoAsk: { shown: null, count: 0, questions: [] },
    localPack: { shown: null, ours: null },
    video: null, shopping: null, labels: ['not read'],
  };
}

// SERP-GOTO (2026-11-08, mirror of SU.unreadNote): the newest desktop check is -1 because a result Google hid may be ours (`mo`), or settled (`st`)
export function unreadNote(row: RankHistoryRow | undefined): string | null {
  if (!row || n(row.position) !== -1) return null;
  const x = safeJson<{ mo?: number; st?: number }>(s((row as { snapshot_json?: unknown }).snapshot_json), {});
  return Number(x.st) > 0 ? 'not found among the results we could read' : Number(x.mo) > 0 ? 'could not be told: a result Google hid may be yours' : null;
}
export function rankSeries(rows: RankHistoryRow[]): { history: RankPoint[]; latest: number | null; previous: number | null; best: number | null; lastChecked: string | null; latestNote: string | null } {
  const desk = desktopRows(rows).slice().sort(byDate((r) => s(r.checked_at)));
  // RANK PROTECTION C1.3: a reading whose stored results page held Google redirect links is no reading of the page (never a drop), and
  // each reading carries how much of its top 10 the previous reading shared, so "the whole results page changed" is never called a drop
  const raw = desk.map((r) => ({ checkedAt: s(r.checked_at), position: n(r.position), snapshot: r.snapshot_json, poisoned: poisonedSnapshot(r.snapshot_json) || isRedirectUrl(r.url), readMethod: s(r.read_method).trim() }));
  const ann = overlapAnnotations(raw);
  // RP C1.3 (2026-12-16): how each reading was taken ('' before the switch is left out), so two kinds are never compared (rank-move.ts)
  const history: RankPoint[] = desk.map((r, i) => ({ checkedAt: raw[i].checkedAt, position: raw[i].position, shareOfVoice: sov(r), ...(raw[i].poisoned ? { poisoned: true } : {}), ...ann[i], ...(raw[i].readMethod ? { readMethod: raw[i].readMethod } : {}) }));
  const ok = history.filter((h) => h.position >= 0); // -1 = the check failed: check again, not "does not rank"
  const pos = ok.filter((h) => h.position > 0).map((h) => h.position);
  return {
    history,
    latest: ok.length ? ok[ok.length - 1].position : null,
    previous: ok.length > 1 ? ok[ok.length - 2].position : null,
    best: pos.length ? Math.min(...pos) : null,
    lastChecked: history.length ? history[history.length - 1].checkedAt : null,
    latestNote: unreadNote(desktopRows(rows).slice().sort(byDate((r) => s(r.checked_at))).pop()),
  };
}

export async function rankingsData(site: SiteRow, org?: OrgRow): Promise<RankingsData> {
  const d = site.domain;
  const [ladderRows, history, profiles, rkMons, kiComps, planLogs, planPages, gscRows] = await Promise.all([
    siteRows<LadderRow>('ladders', d, { max: 1000 }),
    // AUDIT D-6 (2026-12-12): the NEWEST 5,000 rows, oldest first (ascending with a cap froze a large site's positions at row 5,000; the
    // cached array is shared, so it is copied before it is reversed)
    siteRows<RankHistoryRow>('rankHistory', d, { sortBy: 'checked_at:desc', max: 5000 }).then((r) => [...r].reverse()),
    // B6 (pre-launch run 2026-10-21): the rungs the profile hold keeps from being written say so, as the Pipeline does
    siteRows<ProfileRow>('profiles', d, { max: 5 }).catch(() => [] as ProfileRow[]),
    // CR17-F: the client's competitor choices, for the role of each site above you
    siteRows<MonitorsRow>('monitors', d, { max: 5 }).catch(() => [] as MonitorsRow[]),
    kiCompetitorRows(d),
    // CR23 (PLAN.md D1): a rung's page plan (improve which page, or a new page), the run's own rule
    siteRows<ContentLogRow>('contentLog', d, { sortBy: 'started_at:desc', max: 1000 }).catch(() => [] as ContentLogRow[]),
    tableRows<SitePageRow>('pages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(d) }], max: 3000 }).catch(() => [] as SitePageRow[]),
    // RP fix-app2 (REVIEW_SEO H1): Search Console's own figure per search, which the confirmed-drop rule takes as the engine's tracker does
    // (shared googleFigureOf = RPT.gscOf); a failed read passes none (the rule then reads our checks alone, as before)
    siteRows<QueryRow>('queryHistory', d, { sortBy: 'period_end:desc', max: 4000 }).catch(() => [] as QueryRow[]),
  ]);
  const googleOf = (keyword: string) => {
    const g = googleFigureOf(gscRows, keyword, d);
    return g ? { google: g } : {};
  };
  const rkCtx = competitorSiteOf(site, Array.isArray(rkMons) ? rkMons[0] : undefined, kiComps);
  const planSrc = { ladders: ladderRows, logs: planLogs, pages: planPages, market: String(site.country ?? ''), domain: d };
  // TR28-B (tester report 2026-11-28, H6 / M16): each rung's state and counted positions by the Pipeline's own rule (buildLadders); a failure
  // to read the app's side leaves the row's own status (as before), never a broken page
  const views = org && ladderRows.length ? await rungViewsOf(org, site, { ladders: ladderRows, history, logs: planLogs, inventory: planPages }).catch(() => null) : null;
  const improvesOf = (r: LadderRow): string => {
    if (!WRITABLE_RUNG.has(s(r.status))) return '';
    try {
      const p = rungPagePlan(r, planSrc);
      return p.action === 'improve' ? p.existingPageUrl : '';
    } catch {
      return '';
    }
  };
  const histBy = new Map<string, RankHistoryRow[]>();
  for (const h of history) {
    const k = `${h.ladder_id}|${s(h.keyword).toLowerCase()}`;
    const l = histBy.get(k) ?? [];
    l.push(h);
    histBy.set(k, l);
  }
  const ladders = new Map<string, LadderRow[]>();
  for (const r of ladderRows) {
    const l = ladders.get(r.ladder_id) ?? [];
    l.push(r);
    ladders.set(r.ladder_id, l);
  }
  const out: Ladder[] = [...ladders.entries()].map(([id, rs]) => {
    const rungs = rs
      .slice()
      .sort((a, c) => n(a.rung) - n(c.rung) || n(a.page_no) - n(c.page_no))
      .map((r) => {
        const hist = histBy.get(`${id}|${s(r.keyword).toLowerCase()}`) ?? [];
        const series = rankSeries(hist);
        const v = views?.get(`${id}|${normKeyword(s(r.keyword))}`);
        return {
          serp: serpReading(hist, rkCtx),
          rung: n(r.rung),
          pageNo: n(r.page_no),
          keyword: s(r.keyword),
          supporting: splitList(r.supporting),
          pageType: s(r.page_type),
          targetUrl: s(r.target_url),
          pageExists: b(r.page_exists),
          existingPageUrl: improvesOf(r),
          status: s(r.status) || 'planned',
          months: s(r.months),
          latestPosition: series.latest,
          latestNote: series.latestNote,
          previousPosition: series.previous,
          bestPosition: series.best,
          lastChecked: series.lastChecked,
          history: series.history,
          // TR28-B: the Pipeline's reading of this page: its state, and its position counted as the ladder card counts it (a check taken
          // before the page went live stays in the chart, marked, and is never its position)
          ...(v ? { state: v.state, ...(v.needsFix ? { needsFix: true } : {}), latestPosition: v.position, previousPosition: v.previousPosition, bestPosition: v.bestPosition, history: v.history } : {}),
          ...googleOf(s(r.keyword)),
        };
      });
    const first = rs[0];
    return {
      ladderId: id,
      headKeyword: s(first.head_keyword),
      country: s(first.country),
      startDate: s(first.start_date),
      pages: rungs.length,
      published: rungs.filter((r) => r.status === 'published' || r.pageExists).length,
      rungs,
      ...(rungs.every((r) => r.state) ? { live: rungs.filter((r) => r.state === 'published').length } : {}),
    };
  });
  out.sort((a, c) => c.startDate.localeCompare(a.startDate));

  // Site Tracker live checks are stored with the site id as ladder_id
  // CR17-I (F8): the website's own keywords are its list (Settings > Tracking), nothing else: a keyword the client removed keeps its old
  // checks in the history, but it is no longer tracked, so it is not listed (it was, for ever, with its last position)
  const own = new Set(site.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean));
  const ladderIds = new Set(ladders.keys());
  const siteKw = new Map<string, RankHistoryRow[]>();
  for (const k of own) siteKw.set(k, []);
  for (const h of history) {
    if (ladderIds.has(h.ladder_id)) continue;
    const k = s(h.keyword).toLowerCase();
    if (!own.has(k)) continue;
    siteKw.get(k)!.push(h);
  }
  const keywords: TrackedKeyword[] = [...siteKw.entries()].map(([kw, rs]) => {
    const series = rankSeries(rs);
    const desk = rs.filter((r) => s(r.device) !== 'mobile');
    const last = desk[desk.length - 1];
    return {
      keyword: kw,
      url: s(last?.url),
      serpFeatures: splitList(last?.serp_features),
      serp: serpReading(rs, rkCtx),
      latestPosition: series.latest,
      latestNote: series.latestNote,
      previousPosition: series.previous,
      bestPosition: series.best,
      lastChecked: series.lastChecked,
      history: series.history,
      ...googleOf(kw),
    };
  });
  keywords.sort((a, c) => (a.latestPosition || 999) - (c.latestPosition || 999));
  // G29: a position is one results page at one moment and the share of voice is modelled, the page says so next to the numbers
  const desk = desktopRows(history);
  const lineageList: Lineage[] = [
    desk.length
      ? lineage('Position per keyword', 'serp', {
          period: lineagePeriod(s(desk[0]?.checked_at), s(desk[desk.length - 1]?.checked_at)),
          sample: lineageSample(desk.length, 'checks, one results page each'),
          basis: 'one_sample',
          note: 'one country and one device at one moment: it will differ from a Search Console average',
        })
      : lineageUnknown('Position per keyword', 'no rank check is stored for this website yet'),
    lineage('Share of voice', 'model', {
      period: lineageAsOf(s(desk[desk.length - 1]?.checked_at)),
      sample: lineageSample(desk.filter((r) => sov(r) != null).length, 'checks with a reading'),
      basis: 'modelled',
      note: 'our share of the clicks page one offers, modelled from the position and the results-page features, not measured clicks',
    }),
    history.some((r) => isMobile(r))
      ? lineage('Mobile position', 'serp', { period: lineageAsOf(s(history.filter(isMobile).pop()?.checked_at)), sample: lineageSample(history.filter(isMobile).length, 'mobile checks'), basis: 'one_sample' })
      : lineageUnknown('Mobile position', 'no mobile check was bought for this website yet'),
  ];
  const r = contentReadiness({ profile: profiles[0] ?? null, businessFacts: site.businessFacts });
  // CR17-I (F8): the one count of "tracked keywords" (ladder keywords + the own list, each search once)
  const t = trackedKeywordsOf({ own: site.keywords, ladder: out.flatMap((l) => l.rungs.map((x) => ({ keyword: x.keyword, status: x.status }))), market: site.country ?? '' });
  const tracked = { total: t.total, fromLadders: t.fromLadders, fromYourList: t.fromYourList, line: trackedKeywordsLine(t) };
  // TR28-A (H4 / H14): the one board of positions every screen counts and lists from (each tracked search once, its freshest reading)
  const board = rankBoardOf({ own: site.keywords, sources: rankSourcesOf({ ladders: out, keywords }), market: site.country ?? '' });
  return { ladders: out, keywords, tracked, board, lineage: lineageList, readiness: { ready: r.ready, missingText: r.missingText, page: readinessPage(r) } };
}

// ---------------- content & profile ----------------

const ISO_TO_COUNTRY = new Map<string, string>(COUNTRIES.map((c) => [c.iso, c.name]));

export function profileFromRow(r: ProfileRow | null | undefined): ProfileFields | null {
  if (!r) return null;
  const country = ISO_TO_COUNTRY.get(s(r.country_code).toUpperCase()) ?? '';
  return {
    author: {
      name: s(r.author_name),
      // F-29 / review S6: the stored title as it is, so the content readiness here reads what the engine's _readiness.js reads (a stored
      // "User" counts as a title on both sides); the form refuses it on save and the page bylines here leave it out (realJobTitle)
      jobTitle: s(r.author_job_title),
      credentials: s(r.author_credentials),
      bio: s(r.author_bio),
      url: s(r.author_url),
      sameAs: s(r.author_same_as).split(/\s+/).filter((u) => /^https?:\/\//.test(u)),
      imageUrl: s(r.author_image_url),
      knowsAbout: splitList(r.author_knows_about),
    },
    reviewer: { name: s(r.reviewer_name), jobTitle: s(r.reviewer_job_title), url: s(r.reviewer_url) },
    businessName: s(r.business_name),
    businessType: s(r.business_type),
    address: { street: s(r.street_address), city: s(r.city), region: s(r.region), postalCode: s(r.postal_code), country: country as ProfileFields['address']['country'] },
    phone: s(r.phone),
    publicEmail: s(r.public_email),
    openingHours: s(r.opening_hours),
    serviceAreas: splitList(r.service_areas),
    mapUrl: s(r.map_url),
    logoUrl: s(r.logo_url),
    tagline: s(r.tagline).slice(0, 80),   // R3-P5 (item 11): brand profile texts, written by the app on the same row
    description: s(r.description).slice(0, 300),
    // G31: the stored style guide. The variant is stored as free text by the engine, so anything else reads as "follow your market".
    style: {
      // H2 (2026-10-27): a brand stored as "Nova& (legal name: Novaand systems LLC)" is read as the brand and the legal name
      ...splitBrandForm(s(r.style_brand_form), s(r.style_legal_name)),
      brandWrong: splitList(r.style_brand_wrong).filter((x) => !/^(?:spelling|tone|avoid|words to avoid|notes?|legal(?: name)?)\s*:/i.test(x)),   // H2: another field typed into this one is not a spelling of the name
      spelling: /brit/i.test(s(r.style_spelling)) ? 'British English' : /amer/i.test(s(r.style_spelling)) ? 'American English' : '',
      avoid: splitList(r.style_avoid),
      tone: s(r.style_tone),
      notes: s(r.style_notes),
    },
  };
}

export const readiness = (p: ProfileFields | null): ProfileReadiness => profileReadiness(p);

/**
 * Prod 2026-11-03 (devaicon.com): the rows the Content page lists. A keyword is one page, so it is listed once (its newest row; the engine
 * keeps one row per website + keyword, older duplicates came from a second opening row), and a row that stands for no page at all (a run
 * that failed or finished without a page, W06-B) is not a written page. Pure.
 */
export function writtenPageRows(log: ContentLogRow[]): ContentLogRow[] {
  const newest = new Map<string, ContentLogRow>();
  for (const [i, r] of log.entries()) {
    if (s(r.status) === 'failed') continue;
    const k = normKeyword(s(r.keyword)) || `#${i}`;
    const cur = newest.get(k);
    if (!cur || s(r.started_at) > s(cur.started_at)) newest.set(k, r);
  }
  return [...newest.values()].sort((a, b) => s(b.started_at).localeCompare(s(a.started_at)));
}

/** prod 2026-11-10: one publish check the app received (stage `published`), only the fields the Content page shows. */
export interface PublishCheckRef {
  id: string;
  receivedAt: string;
  keyword: string;
  /** the content run's request id the check was for (`content_request_id`) */
  requestId: string;
  url: string;
  passed: number;
  total: number;
  failed: string[];
  live: boolean;
  /** client reports 2026-11-11: the check marked the page published (false: refused); the live page's main heading and title as it read them */
  recorded?: boolean;
  h1?: string;
  title?: string;
  /** client reports 2026-11-16: the article's tables and their rows (the live grade puts a flattened table back), and its content images
   *  (null: a check made before these were read) */
  tables?: number;
  tableRows?: string[];
  imagesFound?: number | null;
  /** review M3: the live page's own meta description (undefined: a check from before it was kept) */
  metaDescription?: string;
}

/**
 * Client reports 2026-11-11: the publish check a live page is graded from (the live-grade job and the board use this one rule): the newest
 * check that opened the live page and marked it published, by the content-log row's request id, the delivered page's, else the keyword. Pure.
 */
export function liveTargetFor(row: Pick<ContentLogRow, 'request_id' | 'keyword'>, page: { requestId?: string | null; payload?: Record<string, unknown> } | null, checks: readonly PublishCheckRef[]): PublishCheckRef | null {
  if (!page) return null;
  const ids = [s(row.request_id), s(page.requestId), s(page.payload?.request_id)];
  return liveGradeTarget({ requestIds: ids, keyword: s(row.keyword) }, checks) as PublishCheckRef | null;
}

/**
 * prod 2026-11-10 (devaicon.com: "I fixed the issues myself before publishing, but the card still shows the old score"): the newest publish
 * check of a written page, by the page's request id, else by its keyword. It measures the LIVE page; the review's grade is of the version we
 * delivered. Pure; `checks` newest first.
 */
export function liveCheckFor(row: Pick<ContentLogRow, 'request_id' | 'keyword'>, checks: readonly PublishCheckRef[]): ContentLiveCheck | null {
  const rid = s(row.request_id).trim();
  const kw = normKeyword(s(row.keyword));
  const c = (rid ? checks.find((x) => x.requestId === rid) : undefined) ?? (kw ? checks.find((x) => normKeyword(x.keyword) === kw) : undefined);
  if (!c || (!c.total && c.live)) return null;
  return { at: c.receivedAt, passed: Math.min(c.passed, c.total), total: c.total, failed: c.failed.slice(0, 20), url: c.url, reportId: c.id, live: c.live, ...(c.imagesFound != null ? { imagesFound: c.imagesFound } : {}) };
}

/** CR23: the planned-address fields of a Content item, only those that are known (pure). */
export function addressFields(a: { improvesUrl: string; plannedUrl: string; plannedSlug: string }): Pick<ContentItem, 'improvesUrl' | 'plannedUrl' | 'plannedSlug'> {
  return { ...(a.improvesUrl ? { improvesUrl: a.improvesUrl } : {}), ...(a.plannedUrl ? { plannedUrl: a.plannedUrl } : {}), ...(a.plannedSlug ? { plannedSlug: a.plannedSlug } : {}) };
}

/** prod 2026-11-10: the old address a live page improves, when our daily check of the website saw it redirect permanently to the page. Pure. */
export function movedFor(row: Pick<ContentLogRow, 'existing_page_url' | 'published_url'>, merged: readonly { from: string; to: string; at: string }[]): { from: string; at: string } | null {
  const from = s(row.existing_page_url).trim();
  const to = s(row.published_url).trim();
  if (!from || !to || samePageUrl(from, to)) return null;
  const m = merged.find((x) => samePageUrl(x.from, from) && samePageUrl(x.to, to));
  return m ? { from: m.from, at: m.at } : null;
}

/** The website's publish checks, newest first: only the fields the board shows (no page text). A failed read is "no check". */
export async function publishChecks(orgId: string, siteId: string): Promise<PublishCheckRef[]> {
  const R = schema.reports;
  const p = R.payload;
  const rows = await db
    .select({
      id: R.id,
      receivedAt: R.receivedAt,
      keyword: sql<string | null>`${p}->>'keyword'`,
      requestId: sql<string | null>`${p}->>'content_request_id'`,
      url: sql<string | null>`${p}->>'published_url'`,
      passed: sql<string | null>`${p}->>'passed'`,
      total: sql<number | null>`case when jsonb_typeof(${p}->'checks') = 'array' then jsonb_array_length(${p}->'checks') else 0 end`,
      failed: sql<unknown>`${p}->'failed'`,
      live: sql<string | null>`${p}->>'live'`,
      recorded: sql<string | null>`${p}->>'recorded'`,
      h1: sql<string | null>`${p}->'verify_evidence'->>'h1'`,
      title: sql<string | null>`${p}->'verify_evidence'->>'title'`,
      tables: sql<string | null>`${p}->'page_signals'->>'tables'`,
      tableRows: sql<unknown>`${p}->'page_signals'->'table_rows'`,
      imagesFound: sql<string | null>`${p}->'images'->>'count'`,
      metaDescription: sql<string | null>`case when jsonb_typeof(${p}->'page') = 'object' then coalesce(${p}->'page'->>'meta_description', '') else null end`,
    })
    .from(R)
    .where(and(eq(R.orgId, orgId), eq(R.siteId, siteId), eq(R.stage, 'published')))
    .orderBy(desc(R.receivedAt))
    .limit(200);
  return rows.map((r) => ({
    id: r.id,
    receivedAt: r.receivedAt.toISOString(),
    keyword: s(r.keyword),
    requestId: s(r.requestId),
    url: s(r.url),
    passed: n(r.passed),
    total: n(r.total),
    failed: Array.isArray(r.failed) ? r.failed.map(String).filter(Boolean) : [],
    live: s(r.live) !== 'false',
    recorded: s(r.recorded) === 'true',
    h1: decodeEntities(s(r.h1)),
    title: decodeEntities(s(r.title)),
    tables: n(r.tables),
    tableRows: Array.isArray(r.tableRows) ? r.tableRows.map(String).filter(Boolean).slice(0, 60) : [],
    imagesFound: r.imagesFound == null || s(r.imagesFound) === '' ? null : n(r.imagesFound),
    ...(r.metaDescription == null ? {} : { metaDescription: s(r.metaDescription) }),
  }));
}

/** The merge step's pairs our own check last found done (old address redirects to its improved version). A failed read is none. */
async function mergedPairs(siteId: string): Promise<{ from: string; to: string; at: string }[]> {
  const [row] = await db
    .select({ payload: schema.siteTasks.payload, lastCheck: schema.siteTasks.lastCheck })
    .from(schema.siteTasks)
    .where(and(eq(schema.siteTasks.siteId, siteId), eq(schema.siteTasks.taskKey, INDEXING_MERGE_KEY)))
    .limit(1);
  return row ? mergedPairsOf({ payload: (row.payload ?? {}) as Record<string, unknown>, lastCheck: (row.lastCheck ?? null) as SiteTaskCheck | null }) : [];
}

export async function contentData(org: OrgRow, site: SiteRow): Promise<ContentData> {
  const d = site.domain;
  const [log, cadence, cases, profiles, generated, ladderRows] = await Promise.all([
    siteRows<ContentLogRow>('contentLog', d, { sortBy: 'started_at:desc', max: 1000 }),
    siteRows<CadenceRow>('cadence', d, { max: 5 }),
    siteRows<CaseStudyRow>('caseStudies', d, { sortBy: 'created_at:desc', max: 200 }),
    siteRows<ProfileRow>('profiles', d, { max: 5 }),
    reportsList(org.id, { siteId: site.id, stages: ['content'], limit: 40 }),
    // CR23 (PLAN D5): the ladder rows, for what each page was meant to improve and where it was planned (never fails the board)
    siteRows<LadderRow>('ladders', d, { max: 2000 }).catch(() => [] as LadderRow[]),
  ]);
  const profile = profileFromRow(profiles[0]);
  const addressesOf = draftAddressesFor(log, ladderRows);
  // H3 (2026-10-28): where each written page's review stands (questions, final version, approval, publishing); never fails the board
  const reviews = await import('./pageReview').then((m) => m.siteReviews(org.id, site)).catch(() => null);
  // prod 2026-11-10: what the publish check measured on the live page, and an old address the client redirected to it (never fails the board)
  const [checks, merged] = await Promise.all([publishChecks(org.id, site.id).catch(() => [] as PublishCheckRef[]), mergedPairs(site.id).catch(() => [] as { from: string; to: string; at: string }[])]);
  const reviewOf = (r: ContentLogRow) => {
    const page = reviews?.pageFor(r);
    if (!page || !reviews) return {};
    const review = reviews.summaryOf(page, r);
    // client reports 2026-11-11: a live page with a publish check newer than its newest live grade is being graded (services/liveGrade.ts)
    const pending = s(r.status) === 'published' && liveGradePending(review.liveGrade?.attemptedAt ?? null, liveTargetFor(r, page, checks));
    return { review: pending ? { ...review, liveGradePending: true } : review };
  };
  const liveOf = (r: ContentLogRow) => {
    if (s(r.status) !== 'published' && !s(r.published_url)) return {};
    const existing = s(r.existing_page_url);
    return {
      liveCheck: liveCheckFor(r, checks),
      moved: movedFor(r, merged),
      ...(isSiteRoot(existing) && s(r.published_url) && !isSiteRoot(s(r.published_url)) ? { ownPageFromHome: true } : {}),
    };
  };
  return {
    items: writtenPageRows(log).map((r) => ({
      keyword: s(r.keyword),
      source: s(r.source),
      pageType: s(r.page_type),
      rung: n(r.rung),
      ladderId: s(r.ladder_id),
      requestId: s(r.request_id),
      startedAt: s(r.started_at),
      status: s(r.status),
      publishedUrl: s(r.published_url),
      publishedAt: s(r.published_at),
      week: s(r.week),
      existingPageUrl: s(r.existing_page_url),
      // R111: why a `not_ready` draft failed its last quality round ('; '-joined by the engine); empty on every other row
      qaReasons: s(r.qa_reasons),
      // 2026-10-27: marked published on the owner's word after the check's warning (the live page did not match the draft)
      publishNote: s(r.publish_note),
      ...reviewOf(r),
      ...liveOf(r),
      ...addressFields(addressesOf(r)),
    })),
    cadence: cadence[0] ? { pagesPerWeek: n(cadence[0].pages_per_week), status: s(cadence[0].status) } : null,
    caseStudies: cases.map((c) => ({
      caseId: s(c.case_id),
      title: s(c.title),
      clientName: s(c.client_name),
      clientPublic: b(c.client_public),
      industry: s(c.industry),
      service: s(c.service),
      results: s(c.results),
      status: s(c.status),
      pageUrl: s(c.page_url),
      createdAt: s(c.created_at),
      keyword: s(c.keyword),
    })),
    profile,
    readiness: readiness(profile),
    generated,
  };
}

// ---------------- technical ----------------

const toAudit = (r: AuditRow): AuditPoint => ({
  auditId: s(r.audit_id),
  auditedAt: s(r.audited_at),
  reportType: s(r.report_type),
  healthScore: n(r.health_score),
  grade: s(r.grade),
  pagesCrawled: n(r.pages_crawled),
  findings: n(r.findings),
  critical: n(r.critical),
  high: n(r.high),
  medium: n(r.medium),
  low: n(r.low),
  scheduled: b(r.scheduled),
});

/**
 * R66 (2026-10-16): the audit an audit is compared with, the one before it **of the same report type**, the engine's own rule
 * (v5/code/Audit_Diff.js, D2). A full report scores Authority / Schema / AI / content findings a technical audit never looks at, on
 * other weights, so its neighbour of the other type gave "25 new issues" and "health down 83 -> 70" that never happened. Rows with no
 * report type (written before v4.5) are compared with nothing, as the engine does. Relative to the SELECTED audit, not the latest.
 */
export function previousOfType<T extends { reportType: string }>(points: T[], idx: number): T | null {
  const sel = points[idx];
  if (!sel || !sel.reportType) return null;
  for (let i = idx - 1; i >= 0; i--) if (points[i].reportType === sel.reportType) return points[i];
  return null;
}

/** G26: the impact weight of a stored finding, null for the audits written before the column existed (they keep the severity order). */
const impactOf = (f: AuditFindingRow): number | null => {
  const v: unknown = f.impact;
  return v == null || v === '' ? null : n(v);
};

/** R74: the engine's ONE_READING / MEASURED_CONTENT rule (v5/code/Audit_Diff.js), read from the stored row's title and category. */
const ONE_READING = /own brand name|recommends other providers|AI Overviews?|ChatGPT|Perplexity|Gemini|\bClaude\b|Copilot answers|AI Mode|AI answers?|named in AI|cited by AI/i;
const MEASURED_CONTENT = /duplicate content|text-to-html|hard-to-read|readab|light content|thin content|lorem|placeholder|named human author|freshness|phone number|word count|outbound links|images?\b|headings?\b|H1\b/i;
export function oneReadingFinding(f: { title?: unknown; category?: unknown; source?: unknown }, reportType: string): boolean {
  const title = s(f.title);
  if (s(f.source) === 'ai_review' || ONE_READING.test(title)) return true;
  // a full report's content review is written fresh by a model every run: its titles never match by key
  return reportType === 'full' && s(f.category) === 'Content' && !MEASURED_CONTENT.test(title);
}

export async function technicalData(org: OrgRow, site: SiteRow, auditId?: string): Promise<TechnicalData> {
  const d = site.domain;
  // G11 + G25 (2026-10-13, FIX_PLAN): the daily key-page watch and what Search Console says about those pages live in seo_page_watch,
  // written by the engine (`SEO Agent, Page Watch` every morning, the weekly URL Inspection rotation). The app only reads them.
  const [audits, reports, watchRows] = await Promise.all([
    siteRows<AuditRow>('audits', d, { sortBy: 'audited_at:asc', max: 500 }),
    reportsList(org.id, { siteId: site.id, stages: ['site_audit', 'full_report'], limit: 12 }),
    siteRows<PageWatchRow>('pageWatch', d, { max: 200 }),
  ]);
  const points = audits.map(toAudit);
  const idx = auditId ? points.findIndex((a) => a.auditId === auditId) : points.length - 1;
  const selected = idx >= 0 ? points[idx] : null;
  const previous = idx > 0 ? previousOfType(points, idx) : null;   // R66: never the neighbour of another report type
  const [cur, prev] = await Promise.all([
    selected ? siteRows<AuditFindingRow>('auditFindings', d, { extra: [{ columnName: 'audit_id', condition: 'eq', value: selected.auditId }], max: 1000 }) : Promise.resolve([]),
    previous ? siteRows<AuditFindingRow>('auditFindings', d, { extra: [{ columnName: 'audit_id', condition: 'eq', value: previous.auditId }], max: 1000 }) : Promise.resolve([]),
  ]);
  const prevBy = new Map(prev.map((f) => [f.finding_key, f]));
  const curKeys = new Set(cur.map((f) => f.finding_key));
  // B-5 (F-B, 2026-10-17): the engine's own decision about what is NOT fixed (a check that changed, a JavaScript / plain crawl)
  const notFixed = notFixedKeys(idx >= 0 ? audits[idx] : null);
  const findings: Finding[] = [
    ...cur.map((f) => ({
      key: s(f.finding_key),
      category: s(f.category),
      severity: s(f.severity),
      title: s(f.title),
      affectedCount: n(f.affected_count),
      previousCount: prevBy.has(f.finding_key) ? n(prevBy.get(f.finding_key)!.affected_count) : null,
      status: (previous ? (prevBy.has(f.finding_key) ? 'open' : 'new') : 'open') as Finding['status'],
      impact: impactOf(f),
      impactBasis: s(f.impact_basis),
      recheck: recheckOf(f),
    })),
    ...prev
      .filter((f) => !curKeys.has(f.finding_key))
      // R74 (A2, 2026-10-16): a finding that rested on ONE outside reading (a results page, an AI answer, a model-written content
      // review) and is not seen now is "no longer seen", never "fixed", the engine's own diff (Audit_Diff.js) keeps it out of
      // `fixed`; the app derives "fixed" itself, so it applies the same rule and does not list it as fixed
      .filter((f) => !oneReadingFinding(f, selected?.reportType ?? '') && !notFixed.has(f.finding_key))
      .map((f) => ({ key: s(f.finding_key), category: s(f.category), severity: s(f.severity), title: s(f.title), affectedCount: 0, previousCount: n(f.affected_count), status: 'fixed' as const, impact: impactOf(f), impactBasis: s(f.impact_basis), recheck: recheckOf(f) })),
  ];
  const sevRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  // G26 (2026-10-12, FIX_PLAN): the audit ranked its findings by likely impact (severity x pages affected x the clicks and impressions
  // those pages get x their place in the site). Keep that order where it exists, so the app's lists agree with the report; audits written
  // before this change carry no weight and keep the severity order.
  findings.sort((a, c) =>
    a.impact != null && c.impact != null
      ? c.impact - a.impact || (sevRank[a.severity.toLowerCase()] ?? 5) - (sevRank[c.severity.toLowerCase()] ?? 5)
      : (sevRank[a.severity.toLowerCase()] ?? 5) - (sevRank[c.severity.toLowerCase()] ?? 5) || c.affectedCount - a.affectedCount);
  // client report 2026-11-11 (devaicon.com): the newest audit's "not indexed by Google" finding follows the daily index check, and the
  // watch's "In Google's index" takes the newest Google reading of each page (services/technicalLive.ts, shared/src/technical-live.ts)
  const live = await liveTechnical(site, selected, points.length ? points[points.length - 1].auditId : null, findings, cur.map((f) => ({ key: s(f.finding_key), checked: n(f.checked), sampleUrls: safeJson<unknown[]>(s(f.sample_urls), []).map(String) })));
  findings.splice(0, findings.length, ...live.findings);
  const cats = new Map<string, { category: string; critical: number; high: number; medium: number; low: number }>();
  for (const f of findings) {
    if (f.status === 'fixed' || liveResolved(f)) continue;
    const c = cats.get(f.category) ?? { category: f.category, critical: 0, high: 0, medium: 0, low: 0 };
    const k = effectiveSeverity(f).toLowerCase() as 'critical' | 'high' | 'medium' | 'low';
    if (k in c) c[k] += 1;
    cats.set(f.category, c);
  }
  return {
    audits: points,
    selectedAuditId: selected?.auditId ?? null,
    previousAuditId: previous?.auditId ?? null,
    findings,
    byCategory: [...cats.values()].sort((a, c) => c.critical * 100 + c.high * 10 + c.medium - (a.critical * 100 + a.high * 10 + a.medium)),
    reports,
    watch: watchView(watchRows),
    indexCoverage: indexCoverage(watchRows, undefined, live.indexPages),
  };
}

// ---------------- AI visibility ----------------

/**
 * The AI Pulse days, one point per date. Since R95 (A5, 2026-10-16) `seo_ai_daily` can hold TWO rows for one date, the scheduled
 * reading and an on-demand one (keyed site_id + date + run_id), so the rows of a date are pooled: samples, mentioned and cited are
 * summed and the rates recomputed from the sums (the engine's own `pct`, a percentage to one decimal); share of voice and the
 * visibility score are sample-weighted. `checkedAt` (R104) is the newest reading of the day, when the pulse really ran.
 */
export function aiDailySeries(days: AiDailyRow[]): AiDay[] {
  const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
  const byDate = new Map<string, AiDailyRow[]>();
  for (const x of days) {
    if (!(n(x.samples) > 0) || !s(x.date)) continue;
    byDate.set(s(x.date), [...(byDate.get(s(x.date)) ?? []), x]);
  }
  return [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, rows]) => {
      const samples = rows.reduce((t, r) => t + n(r.samples), 0);
      // rows written before `mentioned` / `cited` existed carry only the rate: rebuild the count from it
      const count = (r: AiDailyRow, k: 'mentioned' | 'cited', rate: number) => (r[k] != null && (r[k] as unknown) !== '' ? n(r[k]) : (rate / 100) * n(r.samples));
      const mentioned = rows.reduce((t, r) => t + count(r, 'mentioned', n(r.mention_rate)), 0);
      const cited = rows.reduce((t, r) => t + count(r, 'cited', n(r.citation_rate)), 0);
      const weighted = (k: 'share_of_voice' | 'visibility_score') => (samples ? Math.round((rows.reduce((t, r) => t + n(r[k]) * n(r.samples), 0) / samples) * 10) / 10 : 0);
      // engine fix round: a share of voice the engine could not measure is stored null; it is weighted over the rows that have one, and a
      // day with none has none (never 0)
      const sovRows = rows.filter((r) => nn(r.share_of_voice) != null);
      const sovN = sovRows.reduce((t, r) => t + n(r.samples), 0);
      return {
        date,
        checkedAt: rows.map((r) => s(r.checked_at)).filter(Boolean).sort().pop() ?? '',
        samples,
        mentionRate: rows.length === 1 ? nn(rows[0].mention_rate) : pct(mentioned, samples),
        citationRate: rows.length === 1 ? n(rows[0].citation_rate) : pct(cited, samples),
        shareOfVoice: rows.length === 1 ? nn(rows[0].share_of_voice) : sovN ? Math.round((sovRows.reduce((t, r) => t + n(r.share_of_voice) * n(r.samples), 0) / sovN) * 10) / 10 : null,
        visibilityScore: rows.length === 1 ? n(rows[0].visibility_score) : weighted('visibility_score'),
        // A4: the engine joins a morning's alerts with " | " and a text may hold commas
        alerts: [...new Set(rows.flatMap((r) => aiAlertsOf(r.alerts).map((a) => a.text)))],
        // A7 (2026-10-23): what the morning asked. Above 50 questions the pulse asks a rotating sample, so two mornings are different
        // question subsets; a morning an engine returned nothing is partial. Both are marked, never drawn as a like-for-like reading.
        ...pulseDayOf(rows, samples, Math.round(mentioned)),
      };
    });
}

function pulseDayOf(rows: AiDailyRow[], samples: number, mentioned: number): Pick<AiDay, 'sampleMode' | 'questionsAsked' | 'panelSize' | 'partial' | 'enough' | 'ci'> {
  const info = rows.map((r) => aiPulseDayInfo(r));
  const asked = info.map((i) => i.questionsAsked).filter((x): x is number => x != null);
  const panel = info.map((i) => i.panelSize).filter((x): x is number => x != null);
  return {
    sampleMode: info.some((i) => i.sampleMode === 'sample') ? 'sample' : info.some((i) => i.sampleMode === 'full') ? 'full' : '',
    questionsAsked: asked.length ? Math.max(...asked) : null,
    panelSize: panel.length ? Math.max(...panel) : null,
    partial: info.some((i) => i.partial),
    enough: samples >= AI_MIN_RATE_SAMPLES,
    ci: wilsonRange(mentioned, samples),
  };
}

// credits (app/docs/CREDITS.md): a run's provider cost becomes `credits` here, at the platform's settings; `costUsd` stays (deprecated)
// until no page reads it
type CreditSettings = { creditValueUsd: number; markup: number };
/** What the like-for-like rule reads off a stored row (A1): the engines that answered, the question ids asked, the engine's own overlap. */
export function aiCompareSide(r: AiVisibilityRow): AiCompareSide {
  const panel = safeJson<P>(s(r.panel_json), {});
  const ids = Array.isArray(panel.ids) ? (panel.ids as unknown[]).map(String) : null;
  const ov = panel.overlap_with_previous && typeof panel.overlap_with_previous === 'object' ? (panel.overlap_with_previous as P) : null;
  return {
    runId: s(r.run_id),
    checkedAt: s(r.checked_at),
    prompts: n(r.prompts),
    samples: n(r.samples) || n(r.answers),
    mentionRate: nn(r.mention_rate),
    citationRate: n(r.citation_rate),
    shareOfVoice: nn(r.share_of_voice),
    visibilityScore: nn(r.visibility_score),
    avgRank: nn(r.avg_rank),
    engines: aiEngineSetOf(safeJson<P | null>(s(r.engines_json), null)),
    questionIds: ids && ids.length ? ids : null,
    overlapWithPrevious: ov ? { share: nn(ov.share), same: ov.same == null ? null : ov.same === true } : null,
  };
}

/**
 * A1 (2026-10-23): each run's comparison with the run stored before it: the engine's own `compare_json` when the row has it, else the
 * like-for-like rule on what the two rows record. Rows in date order (oldest first).
 */
export function aiRunsCompared(rows: AiVisibilityRow[]): AiRun['compare'][] {
  return rows.map((r, i) => parseAiCompareJson(r.compare_json) ?? aiCompareInterim(aiCompareSide(r), i > 0 ? aiCompareSide(rows[i - 1]) : null));
}

const toAiRun = (r: AiVisibilityRow, compare: AiRun['compare'], credits: number | null): AiRun => ({
  runId: s(r.run_id),
  checkedAt: s(r.checked_at),
  prompts: n(r.prompts),
  answers: n(r.answers),
  mentionRate: nn(r.mention_rate),
  citationRate: n(r.citation_rate),
  shareOfVoice: nn(r.share_of_voice),
  avgRank: n(r.avg_rank),
  aioPresence: n(r.aio_presence),
  aioCitationRate: n(r.aio_citation_rate),
  // A9: what the ledger charged for the run (null: no charge on record), never DataForSEO cost x rate
  credits,
  alerts: aiAlertsOf(r.alerts).map((a) => a.text),
  alertItems: aiAlertsOf(r.alerts),
  compare,
  runKind: s(r.run_kind),
  samples: n(r.samples) || n(r.answers),
  visibilityScore: nn(r.visibility_score),
  mentionLo: nn(r.mention_lo),
  mentionHi: nn(r.mention_hi),
  sentimentScore: nn(r.sentiment_score),
  accuracyIssues: n(r.accuracy_issues),
  aiSessions: nn(r.ai_sessions),
  aiConversions: nn(r.ai_conversions),
  aiRevenue: nn(r.ai_revenue),
  indexSov: nn(r.index_sov),
  aiImpressions: nn(r.ai_impressions),
  // W2-A (2026-10-23): what the trend charts need from every run, read from the row (absent columns read as before)
  ...aiRunTrendFields(r),
});

/** W2-A: per engine, share of voice per brand, and the headline ranges (ci_json when the row has it, else the stored Wilson range). */
function aiRunTrendFields(r: AiVisibilityRow): Pick<AiRun, 'engineRates' | 'sov' | 'ciNamed' | 'ciCited' | 'ciMethod'> {
  const x = aiLatestExtras({ ci_json: r.ci_json });
  const named = x.ci?.headline.named_rate, cited = x.ci?.headline.cited_rate;
  const lo = nn(r.mention_lo), hi = nn(r.mention_hi);
  return {
    engineRates: aiEngineRatesOf(r.engines_json),
    sov: aiSovOf(r.sov_json, r.competitors_json),
    ciNamed: named ? [named.lo, named.hi] : lo != null && hi != null && hi > 0 ? [lo, hi] : null,
    ciCited: cited ? [cited.lo, cited.hi] : null,
    ciMethod: x.ci?.method ?? '',
  };
}

const ci = (v: unknown): [number, number] | null => (Array.isArray(v) && v.length === 2 ? [n(v[0]), n(v[1])] : null);
const toGroup = (g: P): AiGroup => ({ key: s(g.key), questions: n(g.questions), volume: n(g.volume), samples: n(g.samples), mentionRate: n(g.mention_rate), leader: s(g.leader) });

function toTraffic(t: P | null): AiTraffic | null {
  if (!t || !Object.keys(t).length) return null;
  const period = o(t.period);
  return {
    connected: b(t.connected),
    error: t.error ? s(t.error) : null,
    period: period.start ? { start: s(period.start), end: s(period.end) } : null,
    sessions: n(t.sessions),
    engaged: n(t.engaged),
    keyEvents: n(t.key_events),
    revenue: n(t.revenue),
    prevSessions: n(t.prev_sessions),
    changePct: nn(t.change_pct),
    shareOfSessions: n(t.share_of_sessions),
    convRate: n(t.conv_rate),
    organicConvRate: n(t.organic_conv_rate),
    assistants: arr(t.assistants).map((a) => ({ name: s(a.name), sessions: n(a.sessions), prevSessions: n(a.prev_sessions), engaged: n(a.engaged), keyEvents: n(a.key_events), revenue: n(a.revenue) })),
    landing: arr(t.landing).map((l) => ({ page: s(l.page), sessions: n(l.sessions), keyEvents: n(l.key_events), revenue: n(l.revenue), citedByAi: b(l.cited_by_ai) })),
    weekly: arr(t.weekly).map((w) => ({ week: s(w.week), sessions: n(w.sessions), keyEvents: n(w.key_events), revenue: n(w.revenue) })),
  };
}

function toAccess(a: P | null): AiAccess | null {
  if (!a || !Object.keys(a).length) return null;
  const tests = arr(o(a.fetch).tests);
  return {
    checkedAt: s(a.checked_at),
    ok: b(a.ok),
    robotsFound: b(o(a.robots).found),
    llmsTxt: b(o(a.llms_txt).found),
    bots: arr(a.bots).map((x) => {
      const t = tests.find((y) => s(y.bot) === s(x.bot));
      return { bot: s(x.bot), owner: s(x.owner), group: s(x.group) === 'training' ? 'training' : 'answer', allowed: b(x.allowed), rule: s(x.rule), blockedPaths: arr<string>(x.blocked_paths).map(String), fetchStatus: t ? n(t.status) : null, fetchBlocked: t ? b(t.blocked) : false };
    }),
    issues: arr(a.issues).map((i) => ({ level: s(i.level), bot: s(i.bot), text: s(i.text), fix: s(i.fix) })),
  };
}

function toPerception(p: P | null): AiPerception | null {
  if (!p || !Object.keys(p).length) return null;
  return {
    analysed: n(p.analysed),
    positive: n(p.positive),
    neutral: n(p.neutral),
    negative: n(p.negative),
    score: nn(p.score),
    descriptors: arr<string>(p.descriptors).map(String),
    negatives: arr(p.negatives).map((x) => ({ engine: s(x.engine), prompt: s(x.prompt), excerpt: s(x.excerpt) })),
    issues: arr(p.issues).map((x) => ({ text: s(x.text), engines: arr<string>(x.engines).map(String), questions: arr<string>(x.questions).map(String), new: b(x.new) })),
    ...(p.sheet_used ? { sheetUsed: aiClaimSheetUsed(p) as { siteServices: string[]; accreditation: string } } : {}),
  };
}

/** CR1201-CLAIM: the stored claims that are still wrong against the facts on file now, each with its step on the website (`key`). */
function perceptionNow(p: AiPerception | null, raw: P | null, site: SiteRow, profile: ProfileRow | null, checkedAt: string): AiPerception | null {
  if (!p) return p;
  const sheet = aiClaimSheetOf(site, (profile as unknown as P) ?? null, aiClaimSheetUsed(raw));
  const kept = aiClaimsOf(arr(raw?.issues), sheet, { checkedAt, domain: site.domain, businessName: site.brandNames.find((b) => !b.includes('.')) ?? '' });
  const byText = new Map(kept.map((c) => [c.text, c]));
  const issues = p.issues.flatMap((i) => {
    const c = byText.get(i.text) ?? kept.find((k) => AIC.split(i.text).claim === k.claim);
    return c ? [{ ...i, key: c.key, ...(c.markers.length ? { checkable: true } : {}), cadence: c.cadence, nextAsk: c.nextAsk, seenAt: c.seenAt }] : [];
  });
  return { ...p, issues };
}

/** CR1201-CLAIM: the run's alerts without the wrong-claim alerts the facts on file now no longer support. */
function claimAlertsNow<R extends { alerts: string[]; alertItems: { level: string; text: string }[] }>(run: R, site: SiteRow, profile: ProfileRow | null, used: P | null): R {
  if (!run.alerts.some((a) => a.startsWith('AI states something wrong about you'))) return run;
  const sheet = aiClaimSheetOf(site, (profile as unknown as P) ?? null, aiClaimSheetUsed(used));
  // never hidden: a claim the facts on file now say or do not cover becomes an info line that says so (aiClaimAlertNow)
  const now = (a: { level: string; text: string }) => aiClaimAlertNow(a.text, sheet) ?? a;
  const items = run.alertItems.map(now);
  return { ...run, alerts: run.alerts.map((t) => aiClaimAlertNow(t, sheet)?.text ?? t), alertItems: items as R['alertItems'] };
}

function toIndex(x: P | null): AiIndex | null {
  if (!x || !Object.keys(x).length) return null;
  const d = o(x.demand);
  return {
    checkedAt: s(x.checked_at),
    carried: b(x.carried),
    platforms: arr<string>(x.platforms).map(String),
    sov: nn(x.sov),
    answersCitingYou: n(x.answers_citing_you),
    brands: arr(x.brands).map((y) => ({ key: s(y.key), label: s(y.domain) || (y.name ? `"${s(y.name)}" by name` : s(y.key)), you: b(y.you), mentions: n(y.mentions), aiSearchVolume: n(y.ai_search_volume), share: nn(y.share) })),
    questions: arr(x.questions).map((q) => ({ question: s(q.question), volume: n(q.volume), platform: s(q.platform) })),
    suggestions: arr(x.suggestions).map((q) => ({ question: s(q.question), volume: n(q.volume), platform: s(q.platform), youCited: b(q.you_cited) })),
    fanout: arr(x.fanout).map((f) => ({ query: s(f.query), count: n(f.count), engines: arr<string>(f.engines).map(String), questions: arr<string>(f.questions).map(String) })),
    demand: { total: n(d.total), named: n(d.named), lost: n(d.lost) },
  };
}

/**
 * A10 / A11 (2026-10-23): the read limits hold at 500 questions x 9 engines, every capped read is newest first, and a caller that does
 * not show the answers (Overview, Recommendations, the segments API) does not read them (`answers: false`), nor the panel (`prompts: false`).
 */
export const AI_READ_LIMITS = { runs: 300, prompts: 2500, daily: 120, answers: 6000 } as const;

// ---------------- CR17-F: one competitor role rule (client report C5) ----------------

/** The KI set's rows of a website (the KI pages' own cached read; a failed read, or no table yet, = none). Read KI on or off: the one list is. */
export async function kiCompetitorRows(domain: string): Promise<KiCompetitorRow[]> {
  try {
    const r = await siteRows<KiCompetitorRow>('kiCompetitors', domain, { max: 2000 });
    const d = domain.toLowerCase();
    return Array.isArray(r) ? r.filter((x) => s(x?.domain).toLowerCase() === d) : [];
  } catch {
    return [];
  }
}

const compHost = (d: unknown) => s(d).trim().toLowerCase().replace(/^www\./, '');

/** What the role classifier knows of a website: its domain, its services, and the client's own choices (Site settings, the Competitors page). */
export function competitorSiteOf(
  site: Pick<SiteRow, 'domain'> & { services?: string[] | null },
  mon: Pick<MonitorsRow, 'competitors' | 'not_competitors'> | null | undefined,
  ki: readonly Pick<KiCompetitorRow, 'comp_domain' | 'status' | 'status_by'>[],
): CompetitorSiteContext {
  // FX-LINKS (review R2 M3): chosen and not-a-competitor come from the one list (CMP.oneList), where the client's latest decision on a domain
  // wins whichever row holds it; an older "not a competitor" can no longer outvote a later choice here
  const one = competitorList({ domain: site.domain, declared: splitList(mon?.competitors).map(compHost), kiRows: kiRowsOf(ki), notCompetitors: splitList(mon?.not_competitors).map(compHost), max: 1000 });
  return {
    domain: site.domain,
    services: site.services ?? [],
    declared: splitList(mon?.competitors).map(compHost),
    chosen: one.chosen,
    notCompetitors: one.removed,
  };
}
const kiRowsOf = (ki: readonly Pick<KiCompetitorRow, 'comp_domain' | 'status' | 'status_by'>[]) =>
  ki.map((r) => ({ compDomain: compHost(r.comp_domain), status: s(r.status), statusBy: s(r.status_by), market: s((r as Partial<KiCompetitorRow>).market), updatedAt: s((r as Partial<KiCompetitorRow>).updated_at) }));

/** THE competitor list of a website (Site settings + the Competitors page choices - not a competitor), as every monitor reads it. */
export function oneCompetitorListOf(
  site: Pick<SiteRow, 'domain'>,
  mon: Pick<MonitorsRow, 'competitors' | 'not_competitors'> | null | undefined,
  ki: readonly Pick<KiCompetitorRow, 'comp_domain' | 'status' | 'status_by'>[],
): string[] {
  return competitorList({
    domain: site.domain,
    declared: splitList(mon?.competitors).map(compHost),
    kiRows: kiRowsOf(ki),
    notCompetitors: splitList(mon?.not_competitors).map(compHost),
    max: 1000,
  }).list;
}

type AiLatest = NonNullable<AiData['latest']>;
/**
 * AI visibility: who one stored row names, by the one role rule. `competitors` keeps the businesses (role competitor, or a name with no
 * website); `softwareNamed` = the row's software_json (a newer engine) plus an older row's names of a software maker or a platform you work
 * with; directories, platforms, publishers and public bodies are left out. Rows stored before the rule still hold sap.com and the like.
 */
export function aiNamedOf(row: Pick<AiVisibilityRow, 'competitors_json'> & { software_json?: string | null }, ctx: CompetitorSiteContext): Pick<AiLatest, 'competitors' | 'softwareNamed'> {
  const all = arr(safeJson(row.competitors_json, [])).map((c) => ({ domain: s(c.domain), mentions: n(c.mentions), share: n(c.share), auto: b(c.auto) }));
  const split = splitAiNamed(all, ctx);
  const softwareNamed: AiLatest['softwareNamed'] = [];
  const seen = new Set<string>();
  const add = (x: AiLatest['softwareNamed'][number]) => {
    const k = (x.domain || x.name).toLowerCase();
    if (!k || seen.has(k)) return;
    seen.add(k);
    softwareNamed.push(x);
  };
  for (const x of arr(safeJson(s(row.software_json), [])))
    add({ domain: s(x.domain), name: s(x.name) || s(x.domain), answers: n(x.answers), role: s(x.role) === 'your_platform' ? 'your_platform' : 'software' });
  for (const c of split.software) add({ domain: c.domain, name: c.domain, answers: c.mentions, role: c.role === 'your_platform' ? 'your_platform' : 'software' });
  return { competitors: split.competitors, softwareNamed: softwareNamed.sort((a, c) => c.answers - a.answers) };
}

/** A run's share-of-voice brands (every brand named, basis `all`): only the businesses and you; software makers and listings are not rivals. */
function sovBusinessesOnly(run: AiRun, ctx: CompetitorSiteContext): AiRun {
  if (!run.sov || run.sov.basis !== 'all') return run;
  const keep = (id: string) => !/\./.test(id) || ['competitor', 'you'].includes(competitorRole(id, ctx).role);
  return { ...run, sov: { ...run.sov, brands: run.sov.brands.filter((x) => keep(x.id)) } };
}

export async function aiData(org: OrgRow, site: SiteRow, opts: { answers?: boolean | 'summary'; prompts?: boolean; filter?: AiFilter | null; admin?: boolean } = {}): Promise<AiData> {
  const d = site.domain;
  const since = new Date(Date.now() - 90 * 864e5).toISOString();
  const [visDesc, prompts, report, days, growthRows, aiPages, aiTargets, aiProspectsAll, logs, mons, aiRuns, ladderRows, watchRows, kiComps, engineSiteRow, cycleRows, claimProfiles] = await Promise.all([
    // newest first, then put in date order: a domain with more than 300 runs shows its newest 300, never freezes on the oldest
    siteRows<AiVisibilityRow>('aiVisibility', d, { sortBy: 'checked_at:desc', max: AI_READ_LIMITS.runs }),
    // G6: up to 500 tracked + the switched-off and refused ones (every reword keeps the old row 'off'); stored order kept (the engine's cut)
    opts.prompts === false ? Promise.resolve([] as AiPromptRow[]) : siteRows<AiPromptRow>('aiPrompts', d, { max: AI_READ_LIMITS.prompts }),
    latestReport(org.id, site.id, ['ai_visibility']),
    siteRows<AiDailyRow>('aiDaily', d, { sortBy: 'date:desc', max: AI_READ_LIMITS.daily, extra: [{ columnName: 'checked_at', condition: 'gte', value: since }] }),
    // v4.12: the AI growth loop (AI_GROWTH_SPEC.md)
    siteRows<AiGrowthRow>('aiGrowth', d, { sortBy: 'checked_at:desc', max: 3 }),
    siteRows<AiPageRow>('aiPages', d, { max: 200 }),
    siteRows<AiTargetRow>('aiTargets', d, { max: 100 }),
    siteRows<ProspectRow>('prospects', d, { max: 300, extra: [{ columnName: 'type', condition: 'eq', value: 'ai_source' }] }),
    siteRows<ContentLogRow>('contentLog', d, { max: 500 }),
    siteRows<MonitorsRow>('monitors', d, { max: 5 }),
    // client report 2026-11-16 (issue 1): the AI question each of the app's page runs carried (a failed read: none known, never an error page)
    aiRunQuestions(org.id, site.id).catch(() => ({ questions: new Map<string, { targetId: string; question: string }>(), failed: new Set<string>() })),
    // CR17 (Q3, client report 2026-11-17): the ladder pages and the client's own permanent redirects, so the AI page decides on the same page
    // list as the write form (a failed read: the content log alone, as before)
    siteRows<LadderRow>('ladders', d, { max: 1000 }).catch(() => [] as LadderRow[]),
    siteRows<PageWatchRow>('pageWatch', d, { max: 200 }).catch(() => [] as PageWatchRow[]),
    // CR17-F: the client's choices on the Competitors page (the one role rule reads them)
    kiCompetitorRows(d),
    // CR17 review R5 L7: the tracking state and the website's cycle, so the next AI check is the Pipeline's own date (a failed read: the
    // app's own tracking state and anchor, as the Pipeline degrades)
    n8nSite(site).catch(() => null),
    loadCycleRows(site).catch(() => ({ row: null, jobs: [] })),
    // CR1201-CLAIM: the business profile, a part of the facts "What AI gets wrong" is judged with now (a failed read: the site's own facts)
    siteRows<ProfileRow>('profiles', d, { max: 5 }).catch(() => [] as ProfileRow[]),
  ]);
  // CR17-F: a prospect retired with its AI question is kept for the record, never offered
  const aiProspects = aiProspectsAll.filter((p) => !isRetiredProspect(p));
  const compCtx = competitorSiteOf(site, mons[0], kiComps);
  const vis = [...visDesc].sort((a, b) => s(a.checked_at).localeCompare(s(b.checked_at)));
  const last = vis[vis.length - 1];
  // n8n's run id is per day (ai_YYYYMMDD_domain): a second run that day shares it, so only the answers of the latest run count.
  // A10: scoped to that run, newest first, up to 6,000 (500 questions x 9 engines + the brand question is ~4,500)
  const answers = last && opts.answers !== false ? await latestRunAnswers(d, last) : [];
  // A9: the credits each run was charged, from the ledger (a failed read shows no figure, never a rebuilt one)
  const charges = vis.length ? await aiChargeEntries(org.id, d, new Date(Date.parse(s(vis[0].checked_at)) - 36e5).toISOString()).catch(() => null) : null;
  const credits = charges ? bucketAiCharges(vis.map((r) => ({ checkedAt: s(r.checked_at) })), charges) : vis.map(() => null);
  const compared = aiRunsCompared(vis);
  const monitorsNow = monitorsFromRow(mons[0]);
  // CR17 (Q3): ONE page list and one market for every AI-question decision of this page (badge, button, Recommendations), the list the
  // write form gets too (pipeline.ts aiPages)
  const nextAiCheck = aiScheduleNextCheck({
    verified: !!site.verifiedAt,
    tracking: trackingStateOf(site, { tracked: !!engineSiteRow, status: engineSiteRow?.status ?? null }),
    aiVisibility: monitorsNow?.aiVisibility,
    aiPulse: monitorsNow?.aiPulse,
    tz: config.n8nTimezone,
    intent: cycleIntentOf(site, cycleRows.row),
  });
  const aiDecision = aiDecisionInputs({ logs, ladders: ladderRows, aiRuns, moves: watchRows, market: site.country ?? '', nextAiCheck });
  let latest: AiData['latest'] = null;
  if (last) {
    const engines = safeJson<Record<string, P>>(last.engines_json, {});
    const market = safeJson<P | null>(last.market_json, null);
    const clusters = safeJson<P>(last.clusters_json, {});
    const marketTop = market ? arr(market.top) : [];
    // n8n stores the business's place in the market list as a number (1-based; null = not listed)
    const youAt = market ? nn(market.you) : null;
    const youRow = youAt && youAt > 0 ? marketTop[youAt - 1] : market && market.you && typeof market.you === 'object' ? o(market.you) : null;
    latest = {
      runId: s(last.run_id),
      engines: Object.entries(engines).map(
        ([key, e]): AiEngineStat => ({
          key,
          name: s(e.name) || key,
          asked: n(e.asked),
          answered: n(e.answered),
          mentioned: n(e.mentioned),
          cited: n(e.cited),
          mentionRate: n(e.mention_rate),
          citationRate: n(e.citation_rate),
          errors: n(e.errors),
          knowsBrand: e.knows_brand == null ? null : b(e.knows_brand),
          carried: b(e.carried),
          samples: e.samples == null ? n(e.answered) : n(e.samples),
          pulseSamples: n(e.pulse_samples),
          ci: ci(e.ci),
          sentiment: nn(e.sentiment),
        }),
      ),
      // CR17-F: the businesses AI names instead of you, and apart the software makers / platforms it names (never competitors)
      ...aiNamedOf(last, compCtx),
      // W2-E1: sources_json is {v: 2, types, domains, n, list} now (`list` = the old array); older rows hold the array
      sources: aiLegacySourcesList(last.sources_json).map((x) => ({ domain: s(x.domain), citations: n(x.citations), engines: arr<string>(x.engines).map(String), topics: arr<string>(x.topics).map(String), kind: s(x.kind),
        ...((u) => (u.length ? { urls: u } : {}))(arr<Record<string, unknown>>(x.urls).map((u) => ({ u: s(u.u), t: s(u.t) })).filter((u) => u.u).slice(0, 3)) })),   // CR26-R: the cited pages, for the one host rule (absent when none)
      pages: arr(safeJson(last.pages_json, [])).map((x) => ({ url: s(x.url), citations: n(x.citations), engines: arr<string>(x.engines).map(String) })),
      // client report 2026-11-16 (issue 1): a newer engine adds the question's id, its own search, the topic, its kind and the stored target's
      // status and page (CONTRACT_ISSUE1.md §1); each is left out when the row has none
      gaps: arr(safeJson(last.gaps_json, [])).map((g) => ({
        prompt: s(g.prompt), competitors: arr<string>(g.competitors).map(String), sources: arr<string>(g.sources).map(String), volume: nn(g.volume), stage: s(g.stage), cluster: s(g.cluster), fanout: arr<string>(g.fanout).map(String),
        ...(s(g.prompt_id) ? { promptId: s(g.prompt_id) } : {}),
        ...(s(g.keyword) ? { keyword: s(g.keyword) } : {}),
        ...(s(g.topic) ? { topic: s(g.topic) } : {}),
        ...(s(g.kind) ? { kind: s(g.kind) } : {}),
        ...(s(g.target_status) ? { targetStatus: s(g.target_status) } : {}),
        ...(s(g.page_url) ? { pageUrl: s(g.page_url) } : {}),
      })),
      traffic: toTraffic(safeJson<P | null>(last.traffic_json, null)),
      access: toAccess(safeJson<P | null>(last.access_json, null)),
      // CR1201-CLAIM (client report 2026-12-01): each claim judged again with the facts on file now (unknown or true is never listed), with its step
      perception: perceptionNow(toPerception(safeJson<P | null>(last.perception_json, null)), safeJson<P | null>(last.perception_json, null), site, claimProfiles[0] ?? null, s(last.checked_at)),
      index: toIndex(safeJson<P | null>(last.index_json, null)),
      stages: arr(clusters.stages).map(toGroup),
      clusters: arr(clusters.clusters).map(toGroup),
      // W2-A: the wave-2 blocks (each null on a row written before it: the page keeps today's view for that block)
      extras: aiLatestExtras(last as unknown as Record<string, unknown>),
      market:
        market && Object.keys(market).length
          ? {
              keyword: s(market.keyword),
              checkedAt: s(market.checked_at),
              totalMentions: n(market.total_mentions),
              aiSearchVolume: n(market.ai_search_volume),
              top: marketTop.map((t) => ({ domain: s(t.domain), mentions: n(t.mentions), aiSearchVolume: n(t.ai_search_volume) })),
              you: youRow ? { mentions: n(youRow.mentions), aiSearchVolume: n(youRow.ai_search_volume) } : null,
            }
          : null,
    };
  }
  const rp = report?.payload;
  // A6 (2026-10-23): the report's prose, grid and actions belong beside the latest run only when they were written for it
  const reportCurrent = !!(rp && last && reportIsFor(s(rp.run_id), report!.report.receivedAt, s(last.run_id), s(last.checked_at)));
  return {
    // CR1201-CLAIM: a run's "AI states something wrong about you" alert for a claim the facts on file now say or do not cover says so (info)
    runs: vis.map((r, i) => claimAlertsNow(sovBusinessesOnly(toAiRun(r, compared[i], credits[i]), compCtx), site, claimProfiles[0] ?? null, safeJson<P | null>(r.perception_json, null))),
    latest,
    daily: aiDailySeries(days),
    promptsMax: monitorsNow ? monitorsNow.aiPromptsMax : null,
    alertRules: monitorsNow?.aiAlertRules ?? [],
    // R-A7: a question the owner deleted stays in the table as a tombstone (so the engine never asks it again) and is not listed
    prompts: prompts.filter((p) => !aiPromptDeleted(p)).map((p) => ({
      promptId: s(p.prompt_id),
      prompt: s(p.prompt),
      kind: s(p.kind),
      topic: s(p.topic),
      keyword: s(p.keyword),
      source: s(p.source),
      status: s(p.status),
      createdAt: s(p.created_at),
      stage: s(p.stage),
      cluster: s(p.cluster) || s(p.topic),
      volume: nn(p.volume),
      origin: s(p.origin),
      persona: s(p.persona),
      market: s(p.market),
      pinned: b(p.pinned),
      fitNote: s(p.fit_note),
      // W2 §3: the engine's own record of asking it (absent on older rows: the page then mirrors the engine's cut)
      ...(p.last_asked_at ? { lastAskedAt: s(p.last_asked_at), lastAskedRun: s(p.last_asked_run) } : {}),
      ...(p.asked_n_28d != null && (p.asked_n_28d as unknown) !== '' ? { askedN28d: nn(p.asked_n_28d) } : {}),
      ...(p.refused_at_run ? { refusedAtRun: s(p.refused_at_run) } : {}),
      // AI-FOCUS (2026-10-27): what it measures, and a retirement's date and reason (absent on rows from before the focus rule)
      ...(p.focus_topic ? { focusTopic: s(p.focus_topic), focusState: s(p.focus_state) } : {}),
      ...(p.retired_at ? { retiredAt: s(p.retired_at), retireReason: s(p.retire_reason) } : {}),
    })),
    // G6 (2026-10-18): the latest run's segments (compact in the row, expanded with their ranges here) and the panel it asked
    segments: last ? aiSegmentsFromJson(s(last.segments_json)) : null,
    panel: last ? aiPanelFromJson(s(last.panel_json)) : null,
    // W2-A (A10 finished): the AI page pages its answers in (GET .../data/ai/answers); it gets each question's result per engine here
    answers: opts.answers === 'summary' ? [] : answers.map((a) => toAiAnswer(a)),
    ...(opts.answers === 'summary' ? { answerResults: answerResultsOf(answers), answersStored: answers.length } : {}),
    scope: opts.filter ? aiScopeOf(opts.filter, vis, compared, answers, prompts, opts.answers !== false) : null,
    growth: toGrowth(growthRows[0], aiPages, aiTargets, aiProspects, logs, monitorsNow, opts.admin === true, aiDecision),
    pagesWritten: aiDecision.written as AiWrittenPage[],
    ladderHeads: [...aiDecision.ladderHeads!],
    ...(aiDecision.nextAiCheck ? { nextAiCheck: aiDecision.nextAiCheck } : {}),
    // AIR (2026-11-06): the AI-ranking plan, read only for a website in `on` mode (off and the private trial show nothing new)
    // FX-C RC-1: in the client's words with credits; the raw memo and the provider cost for a platform admin only
    aiRank: await aiRankPlanFor(d, mons[0], { prompts, admin: opts.admin === true }),
    report: rp
      ? {
          receivedAt: report!.report.receivedAt,
          runId: s(rp.run_id),
          current: reportCurrent,
          brief: rp.brief && typeof rp.brief === 'object' ? (rp.brief as { headline?: string; summary?: string }) : null,
          questions: arr(rp.questions).map((q) => ({
            promptId: s(q.prompt_id),
            prompt: s(q.prompt),
            kind: s(q.kind),
            topic: s(q.topic),
            keyword: s(q.keyword),
            won: b(q.won),
            engines: Object.fromEntries(Object.entries(o(q.engines)).map(([k, v]) => [k, s(v)])),
            competitors: arr<string>(q.competitors).map(String),
            sources: arr<string>(q.sources).map(String),
            stage: s(q.stage),
            volume: nn(q.volume),
            winRate: nn(q.win_rate),
            samples: n(q.samples),
            // A15: the engine's verdict on the question's own rate, as sent
            win: q.win && typeof q.win === 'object' ? { ci: ci(o(q.win).ci), enough: typeof o(q.win).enough === 'boolean' ? (o(q.win).enough as boolean) : null, why: s(o(q.win).why) } : null,
          })),
          actions: engineActions(rp.actions, 'ai_visibility', report!.report.receivedAt),
        }
      : null,
  };
}

/**
 * A6: a delivered report belongs to the latest stored run when it carries that run's id and arrived after the run started (the engine's
 * run id is per day, so a second run that day shares it), or, for a report without a run id, when it arrived within two days of it.
 */
export function reportIsFor(reportRunId: string, receivedAt: string, runId: string, checkedAt: string): boolean {
  const got = Date.parse(receivedAt), start = Date.parse(checkedAt);
  if (!Number.isFinite(got) || !Number.isFinite(start)) return false;
  const after = got >= start - 5 * 60_000;
  if (reportRunId) return reportRunId === runId && after;
  return after && got <= start + 2 * 864e5;
}

/** The latest run's answers (n8n's run id is per day, so only the rows from the latest run's start count), newest first, capped (A10). */
export async function latestRunAnswers(domain: string, last: Pick<AiVisibilityRow, 'run_id' | 'checked_at'>): Promise<AiAnswerRow[]> {
  return (await siteRows<AiAnswerRow>('aiAnswers', domain, { extra: [{ columnName: 'run_id', condition: 'eq', value: last.run_id }], sortBy: 'checked_at:desc', max: AI_READ_LIMITS.answers })).filter((a) => s(a.checked_at) >= s(last.checked_at));
}

/** W2-A: each question's best result per engine in the latest run (cited > named > not named > no answer), compact for the panel manager. */
export function answerResultsOf(rows: AiAnswerRow[]): NonNullable<AiData['answerResults']> {
  const rank = { cited: 3, named: 2, absent: 1, none: 0 } as const;
  const m = new Map<string, { promptId: string; engine: string; result: keyof typeof rank }>();
  for (const r of rows) {
    const a = toAiAnswer(r);
    const v: keyof typeof rank = !a.answered ? 'none' : a.cited ? 'cited' : a.mentioned ? 'named' : 'absent';
    const k = a.promptId + '|' + a.engine;
    const prev = m.get(k);
    if (!prev || rank[v] > rank[prev.result]) m.set(k, { promptId: a.promptId, engine: a.engine, result: v });
  }
  return [...m.values()];
}

/** The panel facets of each question id (topic, buyer role, market, stage), for filtering answers. */
export function promptFacets(prompts: AiPromptRow[]): Map<string, { cluster: string; persona: string; market: string; stage: string; keyword: string; prompt: string }> {
  return new Map(prompts.map((p) => [s(p.prompt_id), { cluster: s(p.cluster) || s(p.topic), persona: s(p.persona), market: s(p.market), stage: s(p.stage), keyword: s(p.keyword), prompt: s(p.prompt) }]));
}

/** W2-A: the figures of a set of answers (a filter's); R-A9: moved to shared (ai-trends.ts) so the web can page an older API's answers too. */
export { aiScopeSummary };

/**
 * W2-A: the page's filter. The latest run's answers in it (when read), and, when exactly one dimension is set, that segment's named rate
 * in every stored run from the row's own segments_json (the engine's figures, with their range), broken where a run was not compared.
 */
function aiScopeOf(filter: AiFilter, vis: AiVisibilityRow[], compared: AiRun['compare'][], answers: AiAnswerRow[], prompts: AiPromptRow[], withAnswers: boolean): AiScope {
  const seg = aiFilterSegment(filter);
  const facets = promptFacets(prompts);
  const inScope = answers.map((a) => toAiAnswer(a)).filter((a) => aiMatchesFilter(a, facets.get(a.promptId), filter));
  const trend: AiScope['trend'] = seg
    ? vis
        .map((r, i) => ({ r, c: compared[i] }))
        .filter(({ r }) => (!filter.from || s(r.checked_at).slice(0, 10) >= filter.from) && (!filter.to || s(r.checked_at).slice(0, 10) <= filter.to))
        .map(({ r, c }, i) => {
          const row = aiSegmentsFromJson(s(r.segments_json))?.rows.find((x) => x.dim === seg.dim && x.key.toLowerCase() === seg.key.toLowerCase()) ?? null;
          return { runId: s(r.run_id), checkedAt: s(r.checked_at), rate: row && row.enough ? row.rate : null, ci: row && row.enough ? row.ci : null, n: row?.n ?? 0, enough: !!row?.enough, comparable: i === 0 || !c || c.comparable, reason: c && !c.comparable ? c.reason : null };
        })
    : [];
  const note = seg
    ? trend.some((t) => t.n > 0)
      ? "The segment's rate in each run is the engine's own count for that segment (weekly answers plus the pulse on the same questions)."
      : 'The stored runs have no figure for this segment yet: segments are counted from the runs that asked a panel with it.'
    : filter.engine || filter.cluster || filter.persona || filter.market || filter.stage
      ? "Several filters together have no stored history: the figures below are the latest run's answers in the filter."
      : '';
  return { filter, segment: seg, summary: withAnswers ? aiScopeSummary(inScope) : null, trend, note };
}

const ENTITY_ROLES = ['self', 'competitor', 'platform', 'source', 'other'] as const;
type AiAnswerOut = AiData['answers'][number];

/**
 * One stored answer. The 2026-10-23 engine contract adds `named` (the name as named), `cited` as the URL cited (it was a boolean),
 * `position` and `entities` (only self + competitor are rivals); older rows lack them and read as before.
 */
export function toAiAnswer(a: AiAnswerRow, detailFor?: string): AiAnswerOut {
  const citedRaw = a.cited as unknown;
  const citedUrl = typeof citedRaw === 'string' && /^https?:\/\//i.test(citedRaw.trim()) ? citedRaw.trim() : '';
  const entities = arr(safeJson(s(a.entities), [])).map((e) => ({
    id: s(e.id),
    name: s(e.name),
    role: ((ENTITY_ROLES as readonly string[]).includes(s(e.role)) ? s(e.role) : 'other') as (typeof ENTITY_ROLES)[number],
    position: nn(e.position),
    cited: b(e.cited),
  })).filter((e) => e.name || e.id);
  const ourUrls = aiUrlsOf(a.our_urls);
  const rank = n(a.rank);
  return {
    promptId: s(a.prompt_id),
    prompt: s(a.prompt),
    kind: s(a.kind),
    topic: s(a.topic),
    engine: s(a.engine),
    answered: b(a.answered),
    // TR28-E (H10): names you = the answer's text names you (the engine's `named`); a link alone is `cited`, never "named"
    mentioned: aiAnswerNamesYou(a),
    cited: b(citedRaw) || !!citedUrl,
    rank,
    // A4: the engine joins our cited pages with a space
    ourUrls: citedUrl && !ourUrls.includes(citedUrl) ? [citedUrl, ...ourUrls] : ourUrls,
    // with entities: the rivals are the competitors only (platforms, sources and others are not businesses named instead)
    competitors: entities.length ? entities.filter((e) => e.role === 'competitor').map((e) => e.name || e.id) : splitList(a.competitors),
      sources: splitList(a.sources),
      excerpt: s(a.excerpt),
      error: s(a.error),
      checkedAt: s(a.checked_at),
      runKind: s(a.run_kind),
      sentiment: s(a.sentiment),
      brands: splitList(a.brands),
      issues: s(a.issues).split(' | ').filter(Boolean),
      fanout: s(a.fanout).split(' | ').filter(Boolean),
      citedUrls: arr(safeJson(s(a.cited_urls), [])).map((c) => ({ url: s(c.u), title: s(c.t) })).filter((c) => c.url),
    position: nn(a.position) ?? (rank > 0 ? rank : null),
    ...(entities.length ? { entities } : {}),
    // W2-A: the whole answer, citations in order, retrieved pages, cards, model (the paged endpoint and the question history only)
    ...(detailFor ? { detail: aiAnswerDetail(a as unknown as Record<string, unknown>, detailFor) } : {}),
  };
}

// ---------------- backlinks ----------------

const toLink = (l: P): BacklinkLink => ({
  fromDomain: s(l.from_domain || l.domain),
  fromUrl: s(l.from_url || l.url_from),
  toUrl: s(l.to_url || l.url_to),
  anchor: s(l.anchor),
  dofollow: l.dofollow == null ? true : b(l.dofollow),
  domainRank: n(l.domain_rank ?? l.rank),
  spam: n(l.spam ?? l.spam_score),
  firstSeen: s(l.first_seen),
  lastSeen: s(l.last_seen),
  title: s(l.title),
  // R3-P4 (contract 11): the rel our check read when the engine wrote it ('' = not read); an index row: from its dofollow flag
  rel: l.rel != null ? s(l.rel) : l.dofollow == null ? '' : b(l.dofollow) ? 'follow' : 'nofollow',
});

const toSnapshot = (r: BacklinkSnapshotRow, cs: CreditSettings): BacklinkSnapshot => ({
  checkedAt: s(r.checked_at),
  mode: s(r.mode),
  rank: n(r.rank),
  backlinks: n(r.backlinks),
  referringDomains: n(r.referring_domains),
  referringDomainsNofollow: n(r.referring_domains_nofollow),
  spamScore: n(r.spam_score),
  brokenBacklinks: n(r.broken_backlinks),
  newLinks: n(r.new_links),
  lostLinks: n(r.lost_links),
  importantLost: n(r.important_lost),
  spammyNew: n(r.spammy_new),
  credits: creditsFor(n(r.cost_usd), cs),
  unionDomains: nn(r.union_domains),
  bestLinks: nn(r.best_links),
  verifiedLive: nn(r.verified_live),
  atRisk: nn(r.at_risk),
  confirmedLost: nn(r.confirmed_lost),
  referralVisits: nn(r.referral_visits),
  realDomains: r.real_domains == null || (r.real_domains as unknown) === '' ? null : n(r.real_domains),   // BL-C: null on checks before 2026-12-10
});

/** BL-C (2026-12-10): one link alert of the weekly check of the won and best links (engine Parse Backlinks `link_alerts`). */
const toLinkAlert = (a: P): BacklinkLinkAlert => ({ domain: s(a.domain), url: s(a.url), change: s(a.change), level: s(a.level) || 'medium', won: b(a.won), text: s(a.text) });

export const toRef = (r: BacklinkRow): BacklinkRef => ({
  refDomain: s(r.ref_domain),
  kind: s(r.kind) || 'web',
  fromUrl: s(r.from_url),
  toUrl: s(r.to_url),
  anchor: s(r.anchor),
  anchorKind: s(r.anchor_kind),
  rel: s(r.rel),
  placement: s(r.placement),
  linkType: s(r.link_type),
  relevance: nn(r.relevance),
  note: s(r.note),
  sources: s(r.sources).split(',').map((x) => x.trim()).filter(Boolean),
  firstSeen: s(r.first_seen),
  lastSeen: s(r.last_seen),
  status: s(r.status) || 'live',
  lostAt: s(r.lost_at),
  lostReason: s(r.lost_reason),
  verify: s(r.verify) || 'unchecked',
  verifiedAt: s(r.verified_at),
  noindex: b(r.noindex),
  pageTitle: s(r.page_title),
  context: s(r.context),
  authority: n(r.authority),
  dr: n(r.dr) > 0 ? n(r.dr) : null,
  ccRank: n(r.cc_rank) > 0 ? n(r.cc_rank) : null,
  pageKeywords: n(r.page_keywords),
  spamScore: n(r.spam_score),
  original: !(r.original === false || (r.original as unknown) === 'false'),
  visits: n(r.visits),
  keyEvents: n(r.key_events),
  aiCited: b(r.ai_cited),
  seoValue: n(r.seo_value),
  referralValue: n(r.referral_value),
  brandValue: n(r.brand_value),
});

const toCoverage = (c: P | null): BacklinkCoverage | null => {
  if (!c || typeof c !== 'object' || c.union == null) return null;
  const st = (c.status ?? null) as P | null;
  const num = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as P).map(([k, v]) => [k, n(v)]));
  const sub = (k: string) => ((st?.[k] ?? {}) as P);
  return {
    union: n(c.union),
    social: n(c.social),
    perSource: num(c.per_source),
    onlyIn: num(c.only_in),
    dfsShare: n(c.dfs_share),
    gscSample: n(c.gsc_sample),
    dfsSeesGoogle: nn(c.dfs_sees_google),
    allSeeGoogle: nn(c.all_see_google),
    verified: n(c.verified),
    checkedNow: n(c.checked_now),
    blocked: n(c.blocked),
    realDomains: nn(c.real_domains),
    rawDomains: nn(c.raw_domains),
    unverified: nn(c.unverified),
    status: st
      ? {
          bing: { enabled: b(sub('bing').enabled), connected: b(sub('bing').connected), inAccount: sub('bing').in_account == null ? null : b(sub('bing').in_account), error: s(sub('bing').error), pages: n(sub('bing').pages), links: n(sub('bing').links), ...(b(sub('bing').auth_failed) ? { authFailed: true } : {}) },
          gsc: { rows: n(sub('gsc').rows), domains: n(sub('gsc').domains), uploadedAt: s(sub('gsc').uploaded_at) },
          ga4: { connected: b(sub('ga4').connected), error: s(sub('ga4').error), property: s(sub('ga4').property), sources: n(sub('ga4').sources), visits: n(sub('ga4').visits), excluded: arr<string>(sub('ga4').excluded).map(String) },
          cc: { release: s(sub('cc').release), links: n(sub('cc').links), checkedAt: s(sub('cc').checked_at) },
          wiki: { pages: n(sub('wiki').pages) },
          hn: { stories: n(sub('hn').stories) },
        }
      : null,
  };
};

/**
 * B3 (launch gaps 2026-12-16): the "Competitors' links" section. The rows still current (competitor-links.ts), for the competitors the latest
 * check read (a competitor the client has since marked "not a competitor" is left out), whether the site links to us now (the link ledger),
 * the pitch "Make a pitch" made (gap for a site linking to 2+ competitors, else comp_new), and the newest check's new-link alerts.
 */
export function competitorLinksView(rows: readonly CompetitorLinkRow[], snaps: readonly BacklinkSnapshotRow[], refs: readonly BacklinkRow[], notCompetitors: readonly string[],
  linkRows: Parameters<typeof backlinkPitchOf>[0], outreach: Parameters<typeof backlinkPitchOf>[1], now = Date.now()): CompetitorLinksView {
  let latest: CompetitorLinksView['latest'] = null; let read: string[] = [];
  for (let i = snaps.length - 1; i >= 0; i--) {
    const c = compLinksSnapshotOf(safeJson<P>(snaps[i]!.values_json, {}).comp_links);
    if (!c) continue;
    latest = { checkedAt: s(snaps[i]!.checked_at), alerts: c.alerts, newCount: c.newCount, read: c.read };
    read = c.competitors;
    break;
  }
  const not = new Set(notCompetitors.map((x) => s(x).toLowerCase().replace(/^www\./, '')));
  const tracked = read.filter((c) => !not.has(c));
  const ours = new Set(refs.filter((r) => s(r.status) !== 'lost' && (s(r.kind) || 'web') === 'web').map((r) => s(r.ref_domain).toLowerCase().replace(/^www\./, '')));
  const links = competitorLinksOf(rows.filter((r) => !not.has(s(r.competitor).toLowerCase())), { now, tracked, ours }).map((x) => ({ ...x, pitch: x.linksToUs ? undefined : backlinkPitchOf(linkRows, outreach, x.refDomain, x.pitchType) }));
  if (latest) latest = { ...latest, alerts: latest.alerts.filter((a) => !not.has(a.competitor)) };
  return { links, competitors: tracked.length ? tracked : [...new Set(links.map((x) => x.competitor))].sort(), readAt: links.reduce((m, x) => (x.readAt > m ? x.readAt : m), ''), latest };
}

export async function backlinksData(org: OrgRow, site: SiteRow): Promise<BacklinksData> {
  const d = site.domain;
  const [snaps, prospectsAll, report, refs, imports, graphSummary, outreach, seqs, blMons, kiComps] = await Promise.all([
    siteRows<BacklinkSnapshotRow>('backlinkSnapshots', d, { sortBy: 'checked_at:asc', max: 300 }),
    siteRows<ProspectRow>('prospects', d, { max: 1000 }),
    latestReport(org.id, site.id, ['backlinks']),
    siteRows<BacklinkRow>('backlinks', d, { max: 3000 }),
    siteRows<LinkImportRow>('linkImports', d, { max: 20000 }),
    siteRows<LinkGraphRow>('linkGraph', d, { extra: [{ columnName: 'kind', condition: 'eq', value: 'summary' }], max: 20 }),
    // CR17-E (F9): the Link Builder's verdicts and the app's conversations, so "prospects to contact" is the one link status, not prospect status `new`
    siteRows<LinkOutreachRow>('linkOutreach', d, { max: 1500 }).catch(() => [] as LinkOutreachRow[]),
    db.select({ prospectDomain: schema.outreachSequences.prospectDomain, type: schema.outreachSequences.prospectType, status: schema.outreachSequences.status, startedAt: schema.outreachSequences.startedAt, approvedAt: schema.outreachSequences.approvedAt,
      replyAt: schema.outreachSequences.replyAt, replyClass: schema.outreachSequences.replyClass, wonAt: schema.outreachSequences.wonAt }).from(schema.outreachSequences).where(eq(schema.outreachSequences.siteId, site.id)).catch(() => []),
    // CR17-F: the one role rule for the competitors of the link gap (a failed read: no choices known)
    siteRows<MonitorsRow>('monitors', d, { max: 5 }).catch(() => [] as MonitorsRow[]),
    kiCompetitorRows(d),
  ]);
  // R3-P4 (contract 12): the weekly scorecard, last 8 weeks (a failed read: no strip, never zeros)
  const scoreRows = await siteRows<BacklinkScorecardRow>('backlinkScorecard', d, { sortBy: 'week:desc', max: 20 }).catch(() => [] as BacklinkScorecardRow[]);
  // B3 (launch gaps 2026-12-16): the competitors' linking sites (a failed read: no section, never an empty picture)
  const compRows = await siteRows<CompetitorLinkRow>('competitorLinks', d, { sortBy: 'read_at:desc', max: 3000 }).catch(() => null);   // launch-gaps review L5: newest first, so a capped read cuts the oldest rows, never this week's finds
  // CR17-F: a prospect retired with its AI question is kept for the record, never offered
  const prospects = prospectsAll.filter((p) => !isRetiredProspect(p));
  const blCtx = competitorSiteOf(site, Array.isArray(blMons) ? blMons[0] : undefined, kiComps);
  const iso0 = (x: Date | null) => (x ? x.toISOString() : null);
  const linkRows = linkStatusOf(outreach, prospects, seqs.map((q) => ({ ...q, startedAt: iso0(q.startedAt), approvedAt: iso0(q.approvedAt), replyAt: iso0(q.replyAt), wonAt: iso0(q.wonAt) })));
  const linkStateBy = new Map(linkRows.map((r) => [r.key, r.state]));
  const last = snaps[snaps.length - 1];
  const rp = report?.payload;
  const fileId = (needle: string) => report?.report.files.find((f) => f.field.includes(needle) || f.fileName.includes(needle))?.id ?? null;
  const values = last ? safeJson<P>(last.values_json, {}) : {};
  const anchors = last ? safeJson<P | null>(last.anchors_json, null) : null;
  // the latest upload of each kind (the monitor uses the same rule)
  const latestAt = new Map<string, string>();
  for (const r of imports) if (s(r.imported_at) > (latestAt.get(s(r.source)) ?? '')) latestAt.set(s(r.source), s(r.imported_at));
  const graphRow = graphSummary.sort((a, c) => s(c.checked_at).localeCompare(s(a.checked_at)))[0];
  const cs = await settingsRow();
  return {
    snapshots: snaps.map((r) => toSnapshot(r, cs)),
    latest: last
      ? {
          lost: arr(safeJson(last.lost_json, [])).map((l) => ({ ...toLink(l), reason: s(l.reason) || undefined, pending: l.pending === true ? true : undefined })),
          new: arr(safeJson(last.new_json, [])).map(toLink),
          // CR17-F: only businesses (a software maker, a directory or a publisher is not a competitor's link profile to chase)
          competitors: arr(safeJson(last.competitors_json, [])).map((c) => ({ ...c, domain: s(c.domain) })).filter((c) => !/\./.test(c.domain) || competitorRole(c.domain, blCtx).role === 'competitor'),
          timeseries: arr(safeJson(last.timeseries_json, [])).map((t) => ({ month: s(t.month), backlinks: n(t.backlinks), referringDomains: n(t.referring_domains), rank: n(t.rank) })),
          coverage: toCoverage(safeJson<P | null>(last.coverage_json, null)),
          anchors: anchors
            ? {
                kinds: Object.fromEntries(Object.entries((anchors.kinds ?? {}) as P).map(([k, v]) => [k, n(v)])),
                top: arr(anchors.top).map((a) => ({ anchor: s(a.anchor), referringDomains: n(a.referring_domains), backlinks: n(a.backlinks), kind: s(a.kind), ...(a.farm === true ? { farm: true } : {}) })),   // TR28-G M32: the engine marks link-farm anchors
                mix: parseAnchorMix(anchors.mix),   // R3-P4 (item 10): the live links' mix in five groups, per keyword shares
              }
            : null,
          pages: arr(safeJson(last.pages_json, [])).map((x) => ({ url: s(x.url), referringDomains: n(x.referring_domains), backlinks: n(x.backlinks), status: nn(x.status) })),
          wins: arr(values.wins).map((w) => ({ refDomain: s(w.ref_domain), url: s(w.url), why: s(w.why), seo: n(w.seo), linkType: s(w.link_type) })),
          relChanged: arr(values.rel_changed).map((r) => ({ refDomain: s(r.ref_domain), url: s(r.url), rel: s(r.rel), was: s(r.was) })),
          compNew: arr(values.comp_new).map((c) => ({ domain: s(c.domain), competitor: s(c.competitor), url: s(c.url), firstSeen: s(c.first_seen), domainRank: n(c.domain_rank), title: s(c.title) })),
          lists: arr(values.lists).map((l) => ({ domain: s(l.domain), url: s(l.url), title: s(l.title), topic: s(l.topic), competitors: arr<string>(l.competitors).map(String), named: b(l.named), linked: b(l.linked) })),
          linkAlerts: arr(safeJson(last.link_alerts_json, [])).map(toLinkAlert).filter((a) => a.domain && a.change),
          internal: backlinkedPagesOfSnapshots(snaps),
        }
      : null,
    refs: refs.map(toRef).sort((a, c) => c.seoValue - a.seoValue || c.referralValue - a.referralValue),
    scorecard: scorecardWeeks(scoreRows),
    ...(compRows ? { competitorLinks: competitorLinksView(compRows, snaps, refs, blCtx.notCompetitors ?? [], linkRows, outreach) } : {}),
    anchorLimit: anchorLimitOf(site.linkSettings?.anchorKeywordLimit),
    imports: [...latestAt].map(([source, at]) => ({ source, tool: importToolName(source), rows: imports.filter((r) => s(r.source) === source && s(r.imported_at) === at).length, importedAt: at })),
    bingShareWith: config.bing.shareWith,
    linkGraph: graphRow
      ? { release: s(graphRow.release), checkedAt: s(graphRow.checked_at), counts: Object.fromEntries(s(graphRow.links_to).split(',').map((x) => x.split('=')).filter((x) => x.length === 2).map(([k, v]) => [k!, n(v)])) }
      : null,
    prospects: prospects
      .map((p) => ({
        prospectDomain: s(p.prospect_domain),
        type: s(p.type),
        rank: n(p.rank),
        spamScore: n(p.spam_score),
        detail: fixPlurals(s(p.detail)),   // LT TR-H2: "cited for 2 question(s) on 1 engine(s)" (AI_Rank_Plan.js) in words
        sourceUrl: s(p.source_url),
        targetUrl: s(p.target_url),
        status: s(p.status) || 'new',
        firstSeen: s(p.first_seen),
        lastSeen: s(p.last_seen),
        wonAt: s(p.won_at),
        // P34-1: a draft written before the current outreach gates (or one with no date) is superseded, never offered again
        outreachSubject: prospectDraft(p)?.subject ?? '',
        outreachBody: prospectDraft(p)?.body ?? '',
        note: draftSuperseded(p)
          ? [s(p.note), 'The draft written for this site earlier was withdrawn: it dates from before the current outreach rules (no government portals, no competitors, no bare homepages, your business name from the site model). The next run writes a new one.'].filter(Boolean).join(' · ')
          : s(p.note),
        score: n(p.score),
        origin: s(p.origin),
        contactEmail: s(p.contact_email),
        contactUrl: s(p.contact_url),
        contactedAt: s(p.contacted_at),
        followupStep: n(p.followup_step),
        followupSubject: s(p.followup_subject),
        followupBody: s(p.followup_body),
        verifiedAt: s(p.verified_at),
        linkState: linkStateBy.get(`${s(p.prospect_domain).toLowerCase()}|${s(p.type)}`) ?? prospectLinkState({ prospect_domain: s(p.prospect_domain), type: s(p.type), status: s(p.status), contacted_at: s(p.contacted_at), won_at: s(p.won_at), verified_at: s(p.verified_at) }),
      }))
      .sort((a, c) => c.score - a.score || c.rank - a.rank),
    linkCounts: linkStatusCounts(linkRows),
    // R3-P1 (item 2): one "Redirects to add" list: the backlink check's broken addresses of yours that sites link to, then the Link
    // Builder's old addresses (Wayback) that now answer 404, each with its 301 rule
    // review of round 3 (R3-5): read from the website's ONE redirect plan (siteRedirectPlan, TR28 H17: the Pipeline's merge step, the broken
    // pages of the latest full backlink check, the redirects the website serves), the Wayback addresses added last
    redirects: redirectsToAdd({ ...(await redirectPlanInputs(org, site).catch(() => ({ merges: null, reclaim: null, served: null, stored: [] }))),
      wayback: outreach.filter((r) => s(r.type) === 'redirect').map((r) => ({ from: s(r.page_url), to: s(r.target_url), reason: s(r.target_reason) })) }),
    report: rp
      ? {
          receivedAt: report!.report.receivedAt,
          // BL-C: a link alert keeps the site, the page and the change
          alerts: arr(rp.alerts).map((a) => ({ level: s(a.level), text: s(a.text), ...(s(a.domain) && s(a.change) ? { domain: s(a.domain), url: s(a.url), change: s(a.change) } : {}) })),
          // R3-P2 (item 5): the competitors each site links to, the page that links to one of them, why it will not be pitched, the pitch itself
          gap: arr(rp.gap).map((g) => ({ domain: s(g.domain), rank: n(g.rank), spam: n(g.spam), linksTo: arr<string>(g.links_to).map(String), backlinks: n(g.backlinks), source: s(g.source) || 'dfs', ccRank: nn(g.cc_rank),
            ...(s(g.page_url) ? { pageUrl: s(g.page_url) } : {}), refused: s(g.refused) || (b(g.off_topic) ? s(g.topic_reason) || 'Off topic for you.' : s(g.no_pitch)), pitch: backlinkPitchOf(linkRows, outreach, s(g.domain), 'gap') })),
          ...(rp.gap_single != null ? { gapSingle: n(rp.gap_single) } : {}),
          spammy: arr(rp.spammy).map(toLink),
          disavowFileId: fileId('disavow'),
          prospectsCsvFileId: fileId('prospects'),
          // R3-P2 (item 3): who is named (the business or its owner), the pitch written for the mention or "Make a pitch"; removed pages listed apart
          mentions: arr(rp.mentions).map((m) => ({ domain: s(m.domain), url: s(m.url), title: s(m.title), source: s(m.source), verified: b(m.verified), context: s(m.context), who: s(m.who) === 'owner' ? 'owner' as const : 'brand' as const, pitch: backlinkPitchOf(linkRows, outreach, s(m.domain), 'mention') })),
          ...(Array.isArray(rp.mentions_removed) ? { mentionsRemoved: arr(rp.mentions_removed).map((x) => ({ domain: s(x.domain), url: s(x.url), why: s(x.why) })) } : {}),
          atRisk: arr(rp.at_risk).map((a) => ({ refDomain: s(a.ref_domain), url: s(a.url), verify: s(a.verify) })),
          reclaim: arr(rp.reclaim).map((r) => ({ brokenUrl: s(r.broken_url), status: nn(r.status), links: n(r.links), domains: arr<string>(r.domains).map(String), redirectTo: s(r.redirect_to) })),
          drEnabled: b(rp.dr_enabled),
        }
      : null,
  };
}

// ---------------- alerts & check-ins ----------------

export async function alertsData(site: SiteRow): Promise<AlertsData> {
  const d = site.domain;
  const [alerts, checkins, blSnaps] = await Promise.all([
    siteRows<ConsoleAlertRow>('consoleAlerts', d, { sortBy: 'received_at:desc', max: 300 }),
    siteRows<CheckinRow>('checkins', d, { sortBy: 'month:desc', max: 60 }),
    // B3 (launch gaps 2026-12-16): the newest backlink checks, for the week's "competitor got a new link" lines (a failed read: none)
    siteRows<BacklinkSnapshotRow>('backlinkSnapshots', d, { sortBy: 'checked_at:desc', max: 6 }).catch(() => [] as BacklinkSnapshotRow[]),
  ]);
  const month = new Date().toISOString().slice(0, 7);
  const rows = alerts.map((a) => ({
    id: s(a.message_id), kind: s(a.kind), severity: s(a.severity), subject: s(a.subject), summary: s(a.summary), receivedAt: s(a.received_at), status: s(a.status), source: s(a.source),
    lastSeenAt: s(a.last_seen_at) || s(a.received_at), count: Math.max(1, n(a.count)), resolvedAt: s(a.resolved_at), resolution: s(a.resolution), ackAt: s(a.ack_at), ackBy: s(a.ack_by),
  }));
  return {
    // CR17-D (build section 194): the lifecycle fields; the -1 "not recorded" marker of a check-in is null (checkinNotIndexed), never a count
    alerts: await expectedTitles(site, rows).catch(() => rows),
    checkins: checkins.map((c) => {
      const cov = safeJson<P>(c.coverage_json, {});
      return {
        month: s(c.month),
        manualAction: b(c.manual_action),
        securityIssue: b(c.security_issue),
        notes: s(c.notes),
        notIndexedTotal: checkinNotIndexed(c.not_indexed_total),
        indexedTotal: nn(cov.indexed_total),
        csvKind: s(c.csv_kind),
        submittedAt: s(c.submitted_at),
      };
    }),
    checkinDue: site.trackingStatus === 'active' && !checkins.some((c) => s(c.month) === month),
    competitorLinks: competitorLinkAlertsOf(blSnaps),
  };
}

/** B3: the newest check that read competitors and found new linking sites, when it is at most COMP_LINKS_NEW_DAYS old (null: nothing this week) */
export function competitorLinkAlertsOf(snaps: readonly BacklinkSnapshotRow[], now = Date.now()): AlertsData['competitorLinks'] {
  const newest = [...snaps].sort((a, c) => s(c.checked_at).localeCompare(s(a.checked_at)));
  for (const r of newest) {
    const c = compLinksSnapshotOf(safeJson<P>(r.values_json, {}).comp_links);
    if (!c) continue;
    const at = Date.parse(s(r.checked_at));
    if (!c.alerts.length || !Number.isFinite(at) || (now - at) / 864e5 > COMP_LINKS_NEW_DAYS) return null;
    return { checkedAt: s(r.checked_at), alerts: c.alerts, newCount: c.newCount };
  }
  return null;
}

/** v4.12: the AI growth loop's latest run with the current page / target / prospect rows (the rows change between runs: a target written by the
 *  Monday content run, a prospect marked contacted in the app). */
/**
 * Client report 2026-11-16 (issue 1, F8 / F11): one stored target as the AI page shows it. The state comes from the content log (a target
 * still `writing` whose page is live is shown live), the sentence from a fixed table (ai-target-status.ts): never the engine's own reason,
 * which a platform admin still gets as `adminReason`.
 */
export function targetStat(t: AiTargetRow, logs: readonly ContentLogRow[], admin = false, decision?: AiQuestionInputs): AiGrowth['targets'][number] {
  const view0 = aiTargetView(
    { status: s(t.status), kind: s(t.kind), keyword: s(t.keyword), question: s(t.question), pageUrl: s(t.page_url), reason: s(t.reason), reasonCode: s(t.reason_code), reasonArgs: t.reason_args, origin: s(t.origin), requestId: s(t.request_id), writtenAt: s(t.written_at), wonAt: s(t.won_at), updatedAt: s(t.updated_at), liveAt: s(t.live_at) },
    logs,
    { market: decision?.market ?? '' },   // review R5 (H1): the engine's question-page rule reads the website's market
  );
  // CR17 (Q3): a live page that answers the question since the engine last weighed it decides the badge, as it decides the button (never over a
  // refresh AI Growth planned for that very page, review R5 M3)
  const answered = decision
    ? aiAnsweredView({ targetId: s(t.target_id), question: s(t.question), keyword: s(t.keyword), state: view0.state, updatedAt: s(t.updated_at), hidden: view0.hidden, kind: s(t.kind), pageUrl: s(t.page_url), statePageUrl: view0.pageUrl }, decision)
    : null;
  const view = answered ? { ...view0, state: answered.state, badge: answered.badge, tone: answered.tone, sentence: answered.sentence, pageUrl: answered.pageUrl, date: answered.date } : view0;
  return {
    targetId: s(t.target_id), question: s(t.question), keyword: s(t.keyword), kind: s(t.kind) === 'refresh' ? ('refresh' as const) : ('answer' as const), pageUrl: s(t.page_url), pageType: s(t.page_type),
    fanout: s(t.fanout).split(' | ').filter(Boolean), sources: arr(safeJson(s(t.sources_json), [])).map((x) => ({ url: s(x.u), title: s(x.t) })).filter((x) => x.url), competitors: splitList(t.competitors),
    stage: s(t.stage), value: n(t.value), status: s(t.status), reason: view.sentence, writtenAt: s(t.written_at), wonAt: s(t.won_at), updatedAt: s(t.updated_at),
    promptId: s(t.prompt_id), state: view.state, badge: view.badge, tone: view.tone, statePageUrl: view.pageUrl, viaLadder: view.viaLadder, hidden: view.hidden,
    ...(admin ? { adminReason: s(t.reason) } : {}),
  };
}

/** Client report 2026-11-16 (issue 1): the website's page runs started in the app: the AI question (target id and text) each one carried, by
 *  request id, and the request ids of the runs that failed (their opening content-log row is no page, review L1). */
export async function aiRunQuestions(orgId: string, siteId: string): Promise<{ questions: Map<string, { targetId: string; question: string }>; failed: Set<string> }> {
  const rows = await db
    .select({ requestId: schema.runs.requestId, status: schema.runs.status, targetId: sql<string | null>`${schema.runs.input}->'aiTarget'->>'targetId'`, question: sql<string | null>`${schema.runs.input}->'aiTarget'->>'question'` })
    .from(schema.runs)
    .where(and(eq(schema.runs.orgId, orgId), eq(schema.runs.siteId, siteId), eq(schema.runs.mode, 'keyword')))
    .orderBy(desc(schema.runs.createdAt))
    .limit(500);
  const questions = new Map<string, { targetId: string; question: string }>();
  const failed = new Set<string>();
  for (const r of rows) {
    if (!r.requestId) continue;
    if (r.status === 'failed') failed.add(r.requestId);
    if (r.question && !questions.has(r.requestId)) questions.set(r.requestId, { targetId: s(r.targetId), question: s(r.question) });
  }
  return { questions, failed };
}

/** The website's written pages for the AI page's resolver (pure): one per content-log row with a page or a run behind it, with the AI question
 *  the app's run carried. A failed or held row wrote no page and is left out, and so is the `started` row of a run the app knows failed or
 *  one that started more than PAGE_IN_FLIGHT_HOURS ago and never finished (as the Pipeline's writtenPages does, review L1). A ladder page of
 *  the main keyword (rung 4) is marked: the engine's coversHead rule applies to it. */
export function aiWrittenPages(
  logs: readonly ContentLogRow[],
  aiRuns: ReadonlyMap<string, { targetId: string; question: string }>,
  failed: ReadonlySet<string> = new Set(),
  now = Date.now(),
): AiWrittenPage[] {
  return aiQuestionPages({ logs, aiRuns, failed, now, inFlightHours: PAGE_IN_FLIGHT_HOURS }).slice(0, 500);
}

/** CR17-E (F9): the AI growth list's status through the one link status (a "won" nobody wrote to, or with no link our check found, is not won) */
function earnedStatus(pr: ProspectRow | null, fallback: string): string {
  if (!pr) return fallback.replace(/^drafted$/, 'new') || 'new';
  const st = prospectLinkState({ prospect_domain: s(pr.prospect_domain), type: s(pr.type), status: s(pr.status), contacted_at: s(pr.contacted_at), won_at: s(pr.won_at), verified_at: s(pr.verified_at) });
  return st === 'won' ? 'won' : st === 'sent' ? 'contacted' : st === 'replied' ? 'replied' : st === 'declined' ? (s(pr.status) === 'ignored' ? 'ignored' : 'rejected') : 'new';
}

/** CR17 (Q3, client report 2026-11-17): what every AI-question decision of a website reads, built once (pure): the page list (content log,
 *  ladder pages, the client's permanent redirects followed), the ladder heads, the market and when AI answers are next checked. The AI
 *  visibility page (aiData) and the Pipeline's write form (pipeline.ts aiPages) both use it, so they decide on the same pages.
 *  Review R5 L7: `nextAiCheck` is the schedule's date (aiSchedule.ts), worked out by the caller the same way on both screens. */
export function aiDecisionInputs(o: {
  logs: readonly ContentLogRow[];
  ladders?: readonly LadderRow[];
  aiRuns?: { questions: ReadonlyMap<string, { targetId: string; question: string }>; failed: ReadonlySet<string> };
  moves?: readonly PageWatchRow[];
  market: string;
  /** the next AI check from the schedule (aiSchedule.ts), '' when none is scheduled */
  nextAiCheck?: string;
  now?: number;
}): AiQuestionInputs & { written: AiWrittenPage[]; ladderHeads: string[]; nextAiCheck: string } {
  const now = o.now ?? Date.now();
  const ladders = (o.ladders ?? []).filter((l) => !['archived', 'deleted', 'removed'].includes(s(l.status)));
  const written = aiQuestionPages({ logs: o.logs, ladders, aiRuns: o.aiRuns?.questions, failed: o.aiRuns?.failed, moves: aiPermanentMoves(o.moves ?? []), now, inFlightHours: PAGE_IN_FLIGHT_HOURS, market: o.market });
  const ladderHeads = [...new Set(ladders.map((l) => s(l.head_keyword).toLowerCase().trim()).filter(Boolean))];
  return { written, ladderHeads, market: o.market, nextAiCheck: o.nextAiCheck ?? '' };
}

function toGrowth(g: AiGrowthRow | undefined, pages: AiPageRow[], targets: AiTargetRow[], prospects: ProspectRow[], logs: ContentLogRow[], m: MonitorSettings | null, admin = false, decision?: AiQuestionInputs): AiGrowth | null {
  if (!g) return null;
  const sub = safeJson<P>(g.submitted_json, {}); const bing = o(sub.bing); const inx = o(sub.indexnow);
  const keyUrl = s(inx.key_url); const key = (keyUrl.match(/\/([a-f0-9]{32})\.txt$/) || [])[1] || '';
  const earned = arr(safeJson(g.earned_json, [])).map((e) => {
    const pr = prospects.find((x) => s(x.prospect_domain) === s(e.host)) ?? null;
    return { url: s(e.url), title: s(e.title), host: s(e.host), kind: s(e.kind), citations: n(e.citations), engines: arr<string>(e.engines).map(String), questions: arr<string>(e.questions).map(String),
      mentionsUs: e.mentions_us == null ? null : b(e.mentions_us), competitorsNamed: arr<string>(e.competitors_named).map(String), action: s(e.action), status: earnedStatus(pr, s(e.status)),
      drafted: !!prospectDraft(pr), contactEmail: s(pr?.contact_email), draft: prospectDraft(pr) };   // P34-1: the stale pre-gate drafts are not this week's work and are not offered
  });
  const lastRun = s(g.checked_at);
  const community = arr(safeJson(g.community_json, [])).map((c) => ({
    url: s(c.url), title: s(c.title), snippet: s(c.snippet), site: s(c.site), topic: s(c.topic), namesUs: b(c.names_us), competitorsNamed: arr<string>(c.competitors_named).map(String), why: s(c.why),
    firstSeen: s(c.first_seen), lastSeen: s(c.last_seen), action: s(c.action), isNew: !!lastRun && s(c.first_seen) === lastRun,
  }));
  const ent = safeJson<P | null>(g.entity_json, null);
  const month = new Date().toISOString().slice(0, 7);
  return {
    checkedAt: s(g.checked_at),
    submitted: { bing: { enabled: b(bing.enabled), inAccount: b(bing.in_account), submitted: n(bing.submitted), quota: nn(bing.quota), error: s(bing.error) }, indexnow: { keyUrl, key, verified: b(inx.verified), submitted: n(inx.submitted), error: s(inx.error) } },
    pagesChecked: n(g.pages_checked),
    avgScore: nn(g.avg_score),
    pages: pages.filter((p) => s(p.checked_at)).sort((a, z) => (nn(a.score) ?? 101) - (nn(z.score) ?? 101)).map((p) => ({
      url: s(p.url), kind: s(p.kind), checkedAt: s(p.checked_at), status: n(p.status), score: nn(p.score),
      checks: arr(safeJson(s(p.checks_json), [])).filter((c) => n(c.weight) > 0).map((c) => ({ key: s(c.key), ok: c.ok === 'partial' ? ('partial' as const) : b(c.ok), label: fixPlurals(s(c.label)) })),   // LT TR-H2: "0 list(s) / table(s)" (AI_Readiness.js)
      issues: s(p.issues).split(' | ').filter(Boolean), wordsRaw: n(p.words_raw), title: s(p.title), updatedOn: s(p.updated_on), bingCrawledAt: s(p.bing_crawled_at), submittedAt: s(p.submitted_at), submittedVia: s(p.submitted_via), citedBy: splitList(p.cited_by),
    })),
    targets: targets.sort((a, z) => n(z.value) - n(a.value)).map((t) => targetStat(t, logs, admin, decision)),
    earned,
    community,
    entity: ent ? { checkedAt: s(ent.checked_at), found: b(ent.found), qid: s(ent.qid), byName: arr(ent.by_name).map((x) => ({ id: s(x.id), label: s(x.label), description: s(x.description) })) } : null,
    // CR17-H (F1): an AI-ranking action's why was the engine's scoring line; a customer reads the client-copy guard's words (admins the raw)
    actions: arr(safeJson(g.actions_json, [])).map((a) => ({ priority: n(a.priority), type: s(a.type), action: admin ? s(a.action) : clientText(s(a.action)), why: admin ? s(a.why) : clientText(s(a.why)) })),
    alerts: s(g.alerts).split(' | ').filter(Boolean).map((t) => { const i = t.indexOf(': '); return i > 0 ? { level: t.slice(0, i), text: t.slice(i + 2) } : { level: 'info', text: t }; }),
    pagesPerMonth: m ? m.aiPagesPerMonth : AI_PAGES_DEFAULT,
    writtenThisMonth: logs.filter((l) => /^ai_/.test(s(l.source)) && s(l.started_at).slice(0, 7) === month).length,
  };
}

// ---------------- settings ----------------

export function monitorsFromRow(r: MonitorsRow | undefined): (MonitorSettings & { competitors: string[]; notCompetitors: string[]; updatedAt: string }) | null {
  if (!r) return null;
  const engines = splitList(r.ai_engines) as MonitorSettings['aiEngines'];
  return {
    aiVisibility: r.ai_visibility == null ? true : b(r.ai_visibility),
    aiEngines: engines.length ? engines : [...AI_DEFAULT_ENGINES],   // Copilot is opt-in (v4.12)
    aiPromptsMax: n(r.ai_prompts_max) || AI_PROMPTS_STORED_DEFAULT,   // G6: a stored row with no size keeps 20 (the engine's rule)
    aiPersonas: splitList(r.ai_personas),
    aiMarkets: splitList(r.ai_markets),
    aiPulseMode: (['sample', 'full'].includes(s(r.ai_pulse_mode)) ? s(r.ai_pulse_mode) : 'auto') as MonitorSettings['aiPulseMode'],
    aiPulsePerWeek: Math.min(6, Math.max(0, n(r.ai_pulse_per_week))),
    aiPulse: r.ai_pulse == null || (r.ai_pulse as unknown) === '' ? true : b(r.ai_pulse),
    aiGrowth: r.ai_growth == null || (r.ai_growth as unknown) === '' ? true : b(r.ai_growth),
    aiPagesPerMonth: r.ai_pages_month == null || (r.ai_pages_month as unknown) === '' ? AI_PAGES_DEFAULT : Math.min(AI_PAGES_MAX, Math.max(0, n(r.ai_pages_month))),
    backlinks: r.backlinks == null ? true : b(r.backlinks),
    linkBuilder: r.link_builder == null || (r.link_builder as unknown) === '' ? true : b(r.link_builder),
    auditMonthly: r.audit_monthly == null ? true : b(r.audit_monthly),
    auditPages: n(r.audit_pages) || 200,
    auditJs: b(r.audit_js),
    brandNames: splitList(r.brand_names),
    // W2 §4: read back only when the engine stored the column (absent = the engine's default: today's behaviour)
    ...(r.ai_claude_weekly != null && (r.ai_claude_weekly as unknown) !== '' ? { aiClaudeWeekly: b(r.ai_claude_weekly) } : {}),
    ...(r.ai_pulse_engines != null && s(r.ai_pulse_engines).trim() ? { aiPulseEngines: splitList(r.ai_pulse_engines).filter((e) => (AI_ENGINE_VALUES as readonly string[]).includes(e)) as MonitorSettings['aiEngines'] } : {}),
    ...(r.ai_persona_context != null && (r.ai_persona_context as unknown) !== '' ? { aiPersonaContext: b(r.ai_persona_context) } : {}),
    ...(r.ai_fanout_check != null && (r.ai_fanout_check as unknown) !== '' && [0, 25, 50, 100].includes(n(r.ai_fanout_check)) ? { aiFanoutCheck: n(r.ai_fanout_check) } : {}),
    ...(r.ai_sov_set != null && s(r.ai_sov_set).trim() ? { aiSovSet: splitList(r.ai_sov_set) } : {}),
    ...(r.ai_alert_rules_json != null && s(r.ai_alert_rules_json).trim() ? { aiAlertRules: aiAlertRulesOf(r.ai_alert_rules_json) } : {}),
    ...(r.ai_demand_market != null && (r.ai_demand_market as unknown) !== '' ? { aiDemandMarket: b(r.ai_demand_market) } : {}),   // W2-FIX
    // AI-FOCUS (2026-10-27): a stored row with no scope asks the whole panel (the engine's rule for a site from before the release)
    aiPulseScope: (s(r.ai_pulse_scope) === 'focus' ? 'focus' : 'all') as MonitorSettings['aiPulseScope'],
    aiFocusMode: (s(r.ai_focus_mode) === 'off' ? 'off' : 'auto') as MonitorSettings['aiFocusMode'],
    // Index coverage (2026-10-29): read back only when the engine stored the column (empty = on, 300 a day)
    ...(r.index_watch != null && (r.index_watch as unknown) !== '' ? { indexWatch: indexWatchOn(r.index_watch) } : {}),
    ...(r.index_daily_cap != null && (r.index_daily_cap as unknown) !== '' && Number(r.index_daily_cap) > 0 ? { indexDailyCap: clampIndexDailyCap(r.index_daily_cap) } : {}),
    // wave 2 (DESIGN_WAVE2 §2.5): read back only when stored (empty = off)
    ...(r.index_sitemap_submit != null && (r.index_sitemap_submit as unknown) !== '' ? { indexSitemapSubmit: indexSitemapSubmitOn(r.index_sitemap_submit) } : {}),
    competitors: splitList(r.competitors),
    // CR17-F: the domains the client marked "Not a competitor" (absent before the engine adds the column)
    notCompetitors: splitList(r.not_competitors),
    updatedAt: s(r.updated_at),
  };
}

export async function settingsData(org: OrgRow, site: SiteRow): Promise<SiteSettingsData> {
  const d = site.domain;
  const [siteRow, monitors, cadence, profiles, kiComps] = await Promise.all([
    n8nSite(site),
    siteRows<MonitorsRow>('monitors', d, { max: 5 }),
    siteRows<CadenceRow>('cadence', d, { max: 5 }),
    siteRows<ProfileRow>('profiles', d, { max: 5 }),
    kiCompetitorRows(d),
  ]);
  const mon = monitorsFromRow(monitors[0]);
  const profile = profileFromRow(profiles[0]);
  // browser pass D1 (2026-11-06): a website with no monitors row yet (not tracked) still gets the AI ranking card when the engine's table has the
  // column: any one row of the table says so (the Data Tables API returns every column on every row); the setting then reads as off
  const aiRankColumn = monitors[0] ? 'ai_rank_mode' in (monitors[0] as object) : await tableRows<MonitorsRow>('monitors', { max: 1 }).then((r) => !!r[0] && 'ai_rank_mode' in (r[0] as object)).catch(() => false);
  return {
    tracking: connection(siteRow, org, site, await ladderCallbacks(site)),
    // CR17-F: THE competitor list (the Competitors page shows the same); the Site settings list alone stays as declaredCompetitors
    monitors: mon ? { ...mon, declaredCompetitors: mon.competitors, competitors: oneCompetitorListOf(site, monitors[0], kiComps) } : null,
    cadence: cadence[0] ? { pagesPerWeek: n(cadence[0].pages_per_week), status: s(cadence[0].status) } : null,
    profile,
    readiness: readiness(profile),
    contentGroups: contentGroupsOf(siteRow?.content_groups_json),
    // AIR (2026-11-06): read apart from `monitors`, so an ordinary monitors save never sends them back
    // RC-9 (review C): only when the engine stores the setting (its monitors row carries `ai_rank_mode`); an engine from before AI ranking
    // has no such column, so the card says nothing rather than offering a setting that would not be kept
    aiRank: aiRankColumn ? aiRankSettingsOf((monitors[0] ?? {}) as unknown as Record<string, unknown>) : undefined,
  };
}

/** B7-5: seo_sites.content_groups_json -> the groups (anything unreadable is "none set", never an error on the settings page) */
export function contentGroupsOf(raw: unknown): { name: string; pattern: string }[] {
  try {
    const v = typeof raw === 'string' && raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((g) => g && typeof g.name === 'string' && typeof g.pattern === 'string').map((g) => ({ name: g.name, pattern: g.pattern })).slice(0, 12) : [];
  } catch {
    return [];
  }
}

// ---------------- AI ranking (AIR, 2026-11-06, docs/ai-ranking-2026-11-05/DESIGN.md §2.H, §6.7) ----------------

/** The AI-ranking plan of a website in `on` mode: its newest on-mode run and its open actions. Null for off / trial, and when the engine has
 *  no AI-ranking table yet (an engine from before AIR: a missing table reads as no rows, a failed read as no plan, never an error page). */
export async function aiRankPlanFor(
  domain: string,
  monitorsRow: MonitorsRow | undefined,
  opts: { prompts?: AiPromptRow[]; admin?: boolean } = {},
): Promise<AiRankPlanData | null> {
  const settings = aiRankSettingsOf(monitorsRow as unknown as Record<string, unknown>);
  if (settings.mode !== 'on') return null;
  try {
    const [runs, actions, ps] = await Promise.all([
      siteRows<AiRankRunRow>('aiRankRuns', domain, { sortBy: 'checked_at:desc', max: 4 }),
      siteRows<AiRankActionRow>('aiRankActions', domain, { sortBy: 'updated_at:desc', max: 300 }),
      settingsRow().catch(() => null),
    ]);
    // FX-C RC-1: question texts by id, credits instead of money (the app's own credit rate), the raw memo and cost for a platform admin only
    const texts = new Map((opts.prompts ?? []).map((r) => [s((r as { prompt_id?: unknown }).prompt_id), s((r as { prompt?: unknown }).prompt)]));
    // browser pass D4: an on website with no run yet says its first plan is coming, rather than showing nothing
    return aiRankPlanOf(runs, actions, settings, { question: (id) => texts.get(id) ?? '', creditRate: ps ? creditRate(ps) : null, admin: opts.admin === true }) ?? aiRankPendingPlan(settings);
  } catch {
    return null;
  }
}

/** The platform admin's shadow comparison: the newest 8 AI-ranking runs (trial or on) of a website, AI ranking's plan beside the current one. */
export async function aiRankShadowData(site: SiteRow): Promise<{ settings: AiRankSettings; weeks: AiRankShadowWeek[] }> {
  const [mons, runs] = await Promise.all([
    siteRows<MonitorsRow>('monitors', site.domain, { max: 5 }).catch(() => [] as MonitorsRow[]),
    siteRows<AiRankRunRow>('aiRankRuns', site.domain, { sortBy: 'checked_at:desc', max: 8 }).catch(() => [] as AiRankRunRow[]),
  ]);
  return { settings: aiRankSettingsOf(mons[0] as unknown as Record<string, unknown>), weeks: aiRankShadowOf(runs) };
}

/** TR28-B (H6): the ladder pages of a website as the Pipeline reads them (services/ladders.ts ladderPageViews), from the rows Rankings already
 *  holds plus the app's own side (reports, runs, pages found live) and the ladder settings. */
async function rungViewsOf(org: OrgRow, site: SiteRow, rows: { ladders: LadderRow[]; history: RankHistoryRow[]; logs: ContentLogRow[]; inventory: SitePageRow[] }) {
  const L = await import('./ladders');
  const [app, settings] = await Promise.all([L.ladderAppSources(org, site), siteRows<LadderSettingsRow>('ladderSettings', site.domain, { max: 500 }).catch(() => [] as LadderSettingsRow[])]);
  return L.ladderPageViews({ ...rows, queries: [], settings, ...app, siteCountry: String(site.country ?? '') });
}

/**
 * LT-TR-F2 / F1 (launch test 2026-12-01, devaicon.com): the latest weekly report's alerts (one per line) and its steps, each with what a newer
 * reading of the page it names says since (sinceReport: the page is in Google now, the address redirects now). Index coverage is read only
 * when a line names an address; a failed read leaves every line as it was.
 */
export async function reportSince(domain: string, latest: SiteMetricsRow | undefined, snapshot: TrackerSnapshot | null): Promise<{ alertItems?: { text: string; since: string }[]; actions?: EngineAction[] }> {
  const alerts = latest ? engineAlertsOf(s(latest.alerts)).items : [];
  const acts = snapshot?.actions ?? [];
  const names = (t: string) => /https?:\/\//i.test(t);
  if (!alerts.some(names) && !acts.some((a) => names(`${a.action} ${a.url ?? ''}`))) return latest ? { alertItems: alerts.map((text) => ({ text, since: '' })) } : {};
  const pages = await import('./indexing').then((m) => m.indexPagesNow(domain)).catch(() => []);
  const at = latest ? s(latest.checked_at) : '';
  return {
    ...(latest ? { alertItems: alerts.map((text) => ({ text, since: sinceReport(text, at, pages) })) } : {}),
    ...(snapshot ? { actions: acts.map((a) => ((x) => (x ? { ...a, since: x } : a))(sinceReport(`${a.action} ${a.url ?? ''}`, a.receivedAt, pages))) } : {}),
  };
}
