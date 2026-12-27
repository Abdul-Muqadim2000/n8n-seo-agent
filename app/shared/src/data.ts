// Dashboard payloads: what GET /api/orgs/:org/sites/:site/data/<page> returns. The server reads the n8n Data Tables
// (filtered to the site's domain), parses the JSON columns and shapes them here; the client only renders.
import type { CompetitorRole } from './competitor-roles';
import type { ModeId } from './constants';
import type { MonitorSettings, ProfileFields } from './schemas';
import type { Report } from './api';
import type { GscLiveCheck } from './gsc-connection';
import type { ChartAnnotation } from './annotations';
import type { PageChangeTest } from './change-test';
import type { Lineage } from './lineage';
import type { RecommendationScore } from './queue';
import type { AiPanelInfo, AiSegments } from './ai-panel';
import type { BacklinkedPagesReading } from './bl-internal';
import type { AiRankPlanData, AiRankSettings } from './ai-rank';
import type { LinkState, LinkStatusCounts } from './link-status';
import type { AnchorMix } from './anchor-mix';
import type { ScorecardWeek } from './backlink-scorecard';
import type { CompLinkAlert, CompetitorLinksView } from './competitor-links';
import type { AiAnswerDetail, AiEngineRate, AiLatestExtras, AiSovPoint } from './ai-detail';
import type { AiFilter, AiFilterDim } from './ai-trends';
import type { FindingLive } from './technical-live';
import type { RedirectToAdd } from './lost-links';

export interface MetricsPoint {
  periodStart: string;
  periodEnd: string;
  checkedAt: string;
  gscConnected: boolean;
  ga4Connected: boolean;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  prevClicks: number;
  prevImpressions: number;
  prevCtr: number;
  prevPosition: number;
  yoyClicks: number;
  yoyImpressions: number;
  sessions: number;
  engagedSessions: number;
  keyEvents: number;
  prevSessions: number;
  prevEngagedSessions: number;
  prevKeyEvents: number;
  organicShare: number;
  queries: number;
  striking: number;
  alerts: string[];
  /** LT-TR-F2 (latest week only): the report's alerts one per line (the engine's " | " list; a last one cut by its 500-character store left
   *  out), each with what a newer reading of its page says since the report ('' = still stands). Absent: read `alerts`. */
  alertItems?: { text: string; since: string }[];
}

export interface QueryPoint {
  query: string;
  periodEnd: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  prevClicks: number;
  prevImpressions: number;
  prevPosition: number;
  page: string;
  /** TR28-A (H4): one of the tracked keywords (shared trackedKeywordsOf: ladder searches + your list), the Overview's and Rankings' list;
   *  LT-A2: one row per tracked keyword and period (the keyword's own spelling, else the spelling of that search with most impressions) */
  tracked: boolean;
  /** live Google position (0 = not in the top 50, -1 = check failed / not checked) */
  serpPosition: number;
  /** RP fix-app4 (C1.3 (b)): when the Site Tracker wrote the row (seo_query_history.checked_at), so googleFigureOf judges Search Console's figure
   *  as of our latest check exactly as the engine does (a row written after that check is not yet known to it); absent from older servers */
  checkedAt?: string;
  /** TR28-A (M2 / L7): the one rules (shared search-advice.ts closeToPageOne / newQuery), set by the server; absent from older servers */
  closeToPageOne?: boolean;
  newQuery?: boolean;
}

export interface TrendPoint {
  keyword: string;
  checkedAt: string;
  periodEnd: string;
  direction: string;
  /** TR28-A (M9): null when Google Trends had too little data to compare ('sparse' / 'unknown': the engine stores 0 then, never a change) */
  changePct: number | null;
  peakDate: string;
  latest: number;
  average: number;
  rising: string[];
  top: string[];
}

export interface TrackingConnection {
  tracked: boolean;
  status: string | null;
  gscProperty: string | null;
  ga4PropertyId: string | null;
  lastRunAt: string | null;
  lastStatus: string | null;
  keywords: string[];
  /** the engine's weekly reports for this site are delivered to this app (false: still to an older address, save tracking once) */
  reportsToThisApp: boolean;
  /** the app's live check of the service account's Search Console access (Verification & Google); null: never answered */
  gscLiveCheck?: GscLiveCheck | null;
  /** 2026-10-28: the app's live check of the website's chosen GA4 property (Verification & Google, or a confirmed save); null: never */
  ga4LiveCheck?: import('./gsc-connection').Ga4LiveCheck | null;
}

export interface GscTotals {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface QueryChange {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  prevClicks: number;
  prevImpressions: number;
  prevPosition: number;
  clicksDelta: number | null;
  positionDelta: number | null;
}

/** An action the SEO engine itself recommends in a weekly report (with a ready-made run when it has one). */
export interface EngineAction {
  source: 'site_tracker' | 'ai_visibility' | 'backlinks' | 'rank_tracker';
  priority: number;
  type: string;
  action: string;
  why: string;
  keyword: string | null;
  url: string | null;
  receivedAt: string;
  /** API body of the run that carries the action out (snake_case, as n8n takes it) */
  apiBody: Record<string, unknown> | null;
  /** LT-TR-F1: what a newer reading of the page this step names says since its report (the page is in Google now, the address redirects
   *  now): the step is settled, never a step for today (Search & traffic only; absent elsewhere) */
  since?: string;
  /** TR28-B (M12): the ladder a rank tracker step is about ('' / absent for other reports) */
  ladderId?: string;
  /** CR1201-CLAIM: an AI visibility accuracy action's own fields as the engine sent them (claim, correct, engines, question, seen_at, cadence,
   *  next_ask, markers, pages, carried); absent on other actions and on reports written before (ai-claims.ts aiClaimOfAction reads its words) */
  claim?: Record<string, unknown>;
}

/** The latest weekly Site Tracker report (richer than the stored metrics: daily series, channels, landing pages). */
export interface TrackerSnapshot {
  reportId: string;
  receivedAt: string;
  period: { current: { start: string; end: string }; previous: { start: string; end: string } } | null;
  gsc: {
    connected: boolean;
    property: string | null;
    error: string | null;
    current: GscTotals | null;
    previous: GscTotals | null;
    deltas: { clicksPct: number | null; impressionsPct: number | null; position: number | null; ctrPts: number | null };
    daily: { date: string; clicks: number; impressions: number; position: number }[];
    winners: QueryChange[];
    losers: QueryChange[];
    newQueries: QueryChange[];
    lostQueries: QueryChange[];
    /** TR28-A (M8): the clicks and impressions of the queries Search Console names (it withholds rare searches); absent from older reports */
    named?: { clicks: number; impressions: number } | null;
  };
  ga4: {
    connected: boolean;
    propertyId: string | null;
    /** why GA4 could not be read (2026-10-28; older rows: absent) */
    error?: string | null;
    organic: { sessions: number; engaged: number; keyEvents: number; users: number } | null;
    organicPrev: { sessions: number; engaged: number; keyEvents: number; users: number } | null;
    total: { sessions: number; engaged: number; keyEvents: number; users: number } | null;
    totalPrev: { sessions: number; engaged: number; keyEvents: number; users: number } | null;
    organicShare: number | null;
    channels: { channel: string; sessions: number; keyEvents: number }[];
    landing: { page: string; sessions: number; prevSessions: number; engaged: number; keyEvents: number; delta: number }[];
    daily: { date: string; sessions: number; engaged: number; keyEvents: number }[];
  };
  brief: { headline?: string; summary?: string } | null;
  actions: EngineAction[];
}

export interface SearchData {
  connection: TrackingConnection;
  snapshot: TrackerSnapshot | null;
  metrics: MetricsPoint[];
  queries: QueryPoint[];
  /** LT-A2 (launch test 2026-12-01): the one tracked-keyword count (shared trackedKeywordsOf), the Overview's and Rankings' figure; the
   *  query table says how many of them Search Console showed. Absent from older servers. */
  tracked?: { total: number; fromLadders: number; fromYourList: number };
  periods: string[];
  trends: TrendPoint[];
  /** G12: what to mark on the charts, pages published, audit fixes, Google updates, data breaks (oldest first) */
  annotations: ChartAnnotation[];
  /** G12: the data breaks this window straddles, so a before / after comparison can say it is not comparable */
  dataBreaks: { name: string; start: string; end: string; detail: string }[];
  /** G12: did a page change help? Each change read against the site's other pages over the same weeks */
  changeTests: PageChangeTest[];
  /** G29: where each figure on this page came from, over what period, from how big a sample */
  lineage: Lineage[];
}

export interface RankPoint {
  checkedAt: string;
  position: number;
  /** G6: our modelled share of the clicks page 1 offers at that check (null = not recorded or the check failed) */
  shareOfVoice?: number | null;
  /** prod 2026-11-10: taken before the page went live (kept in the chart, never counted in its position or change) */
  beforePublish?: boolean;
  /** RANK PROTECTION C1.3: the stored results page held Google redirect links (SERP-GOTO): kept in the chart, never a drop (rank-move.ts) */
  poisoned?: boolean;
  /** RANK PROTECTION C1.3: share (0..1) of this reading's top 10 also in the top 10 of the reading at `overlapPrevAt`; under 0.5 = the
   *  whole results page changed, never a drop (rank-move.ts confirmedDropOf). Absent when it could not be told. */
  overlapPrev?: number;
  overlapPrevAt?: string;
  /** RANK PROTECTION C1.3 (2026-12-16): how the results were read (seo_rank_history.read_method: '' before, 'pr1' after the switch);
   *  two readings of different methods are never compared (rank-move.ts). Absent = ''. */
  readMethod?: string;
}

/**
 * G6: what one rank check's results page showed, read back from the stored row (`features_json` of `seo_rank_history`, written by
 * `v5/code/_rank_serp.js`). `null` always means "not known from this check", never "no": a check that failed claims nothing, and an
 * AI Overview Google loads asynchronously comes back without its sources, so `citesUs` is then null.
 */
export interface SerpFeatures {
  unavailable: boolean;
  checkedAt: string | null;
  aiOverview: { shown: boolean | null; citesUs: boolean | null; sourcesLoaded: boolean; citedDomains: string[] };
  featuredSnippet: { shown: boolean | null; ours: boolean | null; domain: string };
  peopleAlsoAsk: { shown: boolean | null; count: number; questions: string[] };
  localPack: { shown: boolean | null; ours: boolean | null };
  video: boolean | null;
  shopping: boolean | null;
  /** the short labels the tables show ("AI Overview (cites you)", "Snippet (yours)", "PAA", ...) */
  labels: string[];
}

/** G6: the other sites on the results page, from the same check */
export interface SerpCompetitor {
  domain: string;
  position: number | null;
  /** on the website's own competitor list (seo_monitors / the site model), not just a domain that happens to rank */
  tracked: boolean;
  /** CR17-F: the one role rule's answer for this website (competitor, listing, software maker...); absent where it was not worked out */
  role?: CompetitorRole;
}

/** G6: the whole results-page reading of the latest check of one keyword */
export interface SerpReading {
  features: SerpFeatures;
  /** our modelled share of the clicks page 1 offers (null = the check failed) */
  shareOfVoice: number | null;
  /** how that share is modelled, shown wherever the number is shown; it is not measured clicks */
  method: string;
  above: SerpCompetitor[];
  competitors: SerpCompetitor[];
  /** the top 10 kept as proof of the reading */
  // SERP-GOTO (2026-11-08): `approximate` = Google showed this result behind a redirect link, so only its site (`host`) is known; `url` is then ''
  snapshot: { at: string | null; device: string; top: { position: number; url: string; title: string; host?: string; approximate?: boolean }[] };
  /** the mobile reading of the same keyword, when one was bought (the ladder's main keywords, weekly) */
  mobile: { position: number; checkedAt: string } | null;
}

export interface LadderRung {
  rung: number;
  pageNo: number;
  keyword: string;
  supporting: string[];
  pageType: string;
  targetUrl: string;
  pageExists: boolean;
  /** CR23 (PLAN.md D1): the page a run of this rung improves (the server guarantee's plan), '' for a new page or a rung not to write */
  existingPageUrl?: string;
  status: string;
  months: string;
  latestPosition: number | null;
  /** SERP-GOTO: set when the newest check could not tell the position because a result Google hid may be ours (latestPosition is then the last real one) */
  latestNote?: string | null;
  previousPosition: number | null;
  bestPosition: number | null;
  lastChecked: string | null;
  history: RankPoint[];
  /** G6: the results page of the latest check (features, competitors, share of voice, the mobile reading); absent before G6 */
  serp?: SerpReading | null;
  /** RP fix-app2 (REVIEW_SEO H1): Search Console's own figure for this search (rank-move.ts googleFigureOf, the engine's RPT.gscOf), which
   *  the confirmed-drop rule takes on every screen; absent when Search Console has no row for it (or from an older server) */
  google?: import('./rank-move').DropGoogleFigure | null;
  /** TR28-B (H6): the page's state as the Pipeline reads it (buildLadders: the content log, the reports, the runs, pages found live), so
   *  Rankings and the Pipeline say the same; absent when it could not be read (then `status`, the ladder row's own word, is shown) */
  state?: LadderPageState;
  /** TR28-B: written, but its draft did not pass the quality check */
  needsFix?: boolean;
}

export interface Ladder {
  ladderId: string;
  headKeyword: string;
  country: string;
  startDate: string;
  pages: number;
  published: number;
  rungs: LadderRung[];
  /** TR28-B (H6): pages live, counted as the Pipeline's ladder card counts them (absent when the states could not be read) */
  live?: number;
}

export interface TrackedKeyword {
  keyword: string;
  url: string;
  serpFeatures: string[];
  latestPosition: number | null;
  /** SERP-GOTO: set when the newest check could not tell the position because a result Google hid may be ours (latestPosition is then the last real one) */
  latestNote?: string | null;
  previousPosition: number | null;
  bestPosition: number | null;
  lastChecked: string | null;
  history: RankPoint[];
  /** G6: the results page of the latest check (features, competitors, share of voice, the mobile reading); absent before G6 */
  serp?: SerpReading | null;
  /** RP fix-app2 (REVIEW_SEO H1): Search Console's own figure for this search (rank-move.ts googleFigureOf, the engine's RPT.gscOf), which
   *  the confirmed-drop rule takes on every screen; absent when Search Console has no row for it (or from an older server) */
  google?: import('./rank-move').DropGoogleFigure | null;
}

export interface RankingsData {
  ladders: Ladder[];
  keywords: TrackedKeyword[];
  /** CR17-I (F8): the searches checked on Google every week, by the one definition (shared/src/tracked-keywords.ts): ladder keywords +
   *  your own list, each once. The Overview's "of N keywords tracked" and Settings read this count. Absent from older servers. */
  tracked?: { total: number; fromLadders: number; fromYourList: number; line: string };
  /** TR28-A (H4 / H14): the one board of positions (shared/src/tracked-keywords.ts rankBoardOf): its rows are the tracked keywords, each
   *  search once with its freshest reading; the Overview, the Rankings page and the Pipeline count and list from it. Absent from older servers. */
  board?: import('./tracked-keywords').RankBoard;
  /** G29: where the positions and the share of voice come from */
  lineage: Lineage[];
  /** P1 / B6 (2026-10-21): no page is written on its own before the author profile and the business facts are on file (readiness.ts);
   *  the planned rungs say so and point to where they are filled in. Absent from older servers: treated as ready. */
  readiness?: { ready: boolean; missingText: string; page: 'settings/profile' | 'settings/business' };
}

export interface ContentItem {
  keyword: string;
  source: string;
  pageType: string;
  rung: number;
  ladderId: string;
  requestId: string;
  startedAt: string;
  status: string;
  publishedUrl: string;
  publishedAt: string;
  week: string;
  existingPageUrl: string;
  /** R111: why a `not_ready` draft failed its last quality round ('; '-joined by the engine); empty on every other row */
  qaReasons?: string;
  /** 2026-10-27: why a page was marked published although the live page did not match the draft (the owner confirmed it after the
   *  warning); empty on every verified row */
  publishNote?: string;
  /** H3 (2026-10-28): where the page's review stands (questions, final version, approval, publishing); absent before the page has a report */
  review?: import('./page-review').PageReviewSummary;
  /** prod 2026-11-10 (devaicon.com): what the newest publish check measured on the LIVE page (the review's grade is of the version we
   *  delivered); absent before any publish check of the page */
  liveCheck?: ContentLiveCheck | null;
  /** prod 2026-11-10: the old address this page improves now redirects permanently to it, as our daily check of the website saw */
  moved?: { from: string; at: string } | null;
  /** prod 2026-11-10: the page was planned as an update of the home page and went live as a page of its own (the home page stays) */
  ownPageFromHome?: boolean;  /** CR23 (client report 2026-11-23, PLAN D5): the live page this page was written to improve ('' or absent: a new page), from the content
   *  log and its ladder row (search-duplicates.ts draftAddressesOf); the "I published it" form warns when it is sent elsewhere */
  improvesUrl?: string;
  /** CR23: the planned address of a new ladder page, and the slug the run planned (absent: none known) */
  plannedUrl?: string;
  plannedSlug?: string;
}

/** prod 2026-11-10: one publish check of a live page (the `published` report of "I published a page" / Re-check page). */
export interface ContentLiveCheck {
  at: string;
  /** checks the live page passed, of `total` */
  passed: number;
  total: number;
  /** names of the checks it failed, as the report lists them */
  failed: string[];
  /** the address that was checked */
  url: string;
  /** the report of that check */
  reportId: string;
  /** false: the check could not open the live page */
  live: boolean;
  /** client reports 2026-11-16: the content images the check found in the article (null: a check made before it read the article) */
  imagesFound?: number | null;
}

export interface CaseStudy {
  caseId: string;
  title: string;
  clientName: string;
  clientPublic: boolean;
  industry: string;
  service: string;
  results: string;
  status: string;
  pageUrl: string;
  createdAt: string;
  keyword: string;
}

export interface ProfileReadiness {
  score: number;
  missing: string[];
}

export interface ContentData {
  items: ContentItem[];
  cadence: { pagesPerWeek: number; status: string } | null;
  caseStudies: CaseStudy[];
  profile: ProfileFields | null;
  readiness: ProfileReadiness;
  generated: Report[];
}

export interface AuditPoint {
  auditId: string;
  auditedAt: string;
  reportType: string;
  healthScore: number;
  grade: string;
  pagesCrawled: number;
  findings: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  scheduled: boolean;
}

/** `no_longer_seen`: a finding that rested on one outside reading and is not seen now - never counted as fixed (R74). */
export type FindingStatus = 'new' | 'open' | 'fixed' | 'no_longer_seen';
export interface Finding {
  key: string;
  category: string;
  severity: string;
  title: string;
  affectedCount: number;
  previousCount: number | null;
  status: FindingStatus;
  /** G26: the audit's impact weight and why it ranks where it does (null on audits written before 2026-10-12). */
  impact: number | null;
  impactBasis: string;
  /** G11: the state of a re-check the owner asked for with "I fixed this" (null when nobody asked). */
  recheck: FindingRecheck | null;  /** client report 2026-11-11: the daily index check's reading of this finding today (only the "not indexed by Google" finding of the
   *  newest audit; absent = the audit's reading is all there is). See technical-live.ts. */
  live?: FindingLive | null;
}

/** G11 (2026-10-13, FIX_PLAN): "I fixed this" asks the daily key-page watch to judge this one finding again, within a day, not at the
 *  next monthly audit. `requested` = waiting for tonight's watch; `fixed` / `still_open` = it was judged on the site's key pages;
 *  `not_checked` = the watch cannot judge it without the full audit (and says so). */
export type RecheckState = 'requested' | 'fixed' | 'still_open' | 'not_checked';
export interface FindingRecheck {
  state: RecheckState;
  requestedAt: string;
  checkedAt: string;
  /** the watch rule that judged it (empty when nothing could) */
  rule: string;
  note: string;
}

/** G11: the daily key-page watch, as the technical page shows it. */
export interface PageWatch {
  running: boolean;
  lastCheckedAt: string;
  pagesWatched: number;
  pagesNotChecked: number;
  changedLast7Days: number;
  pages: WatchedPage[];
  changes: { url: string; changes: string[]; at: string }[];
}
export interface WatchedPage {
  url: string;
  kind: string;
  checkedAt: string;
  status: number;
  noindex: boolean;
  canonical: string;
  canonicalOk: boolean;
  title: string;
  robotsBlocked: boolean;
  state: string;
  changes: string[];
  lastChangeAt: string;
  /** G25: what Search Console's URL Inspection said about this page ('' / null = not checked, never "fine") */
  inspectedAt: string;
  indexed: boolean | null;
  indexState: string;
  coverage: string;
  googleCanonical: string;
  lastCrawl: string;
  mobile: 'pass' | 'fail' | '';
  richResults: string[];
  inspectError: string;
}

/** G25: Google's own view of the key pages, with what nobody asked about counted apart. */
export interface IndexCoverage {
  checked: number;
  indexed: number;
  notIndexed: number;
  notChecked: number;
  canonicalMismatch: number;
  mobileBad: number;
  quota: number;
  text: string;
}

export interface TechnicalData {
  audits: AuditPoint[];
  selectedAuditId: string | null;
  previousAuditId: string | null;
  findings: Finding[];
  byCategory: { category: string; critical: number; high: number; medium: number; low: number }[];
  reports: Report[];
  /** G11: the daily key-page watch (null before the first watch has run for this website) */
  watch: PageWatch | null;
  /** G25: Google's index view of those pages, from URL Inspection within its 2,000-a-day quota */
  indexCoverage: IndexCoverage | null;
}

/** What the app answers when somebody presses "I fixed this" on a finding. */
export interface RecheckRequest {
  findingKey: string;
  state: RecheckState;
  requestedAt: string;
  message: string;
}

export interface AiEngineStat {
  key: string;
  name: string;
  asked: number;
  answered: number;
  mentioned: number;
  cited: number;
  mentionRate: number;
  citationRate: number;
  errors: number;
  knowsBrand: boolean | null;
  carried: boolean;
  /** v4.9: answers counted over the past 7 days (this run + the daily pulse), of which from the pulse, and the 95% range of the mention rate */
  samples: number;
  pulseSamples: number;
  ci: [number, number] | null;
  /** -100..100 over the answers naming the business (null = none read) */
  sentiment: number | null;
}

export interface AiRun {
  runId: string;
  checkedAt: string;
  prompts: number;
  answers: number;
  /** null: not measured (the engine stores null when it could not measure it; shown as "not measured", never 0) */
  mentionRate: number | null;
  citationRate: number;
  shareOfVoice: number | null;
  avgRank: number;
  aioPresence: number;
  aioCitationRate: number;
  /**
   * credits (app/docs/CREDITS.md): what the credit ledger charged for this run (A9, 2026-10-23: never a figure rebuilt from the row's
   * search-data cost), null when no charge is on record (a run before credits, or one not settled yet)
   */
  credits: number | null;
  /** alert texts without their level prefix (A4: the engine joins them with " | ", a text may hold commas) */
  alerts: string[];
  /** the same alerts with their level */
  alertItems: import('./ai-compare').AiAlert[];
  /** A1 / A8: the comparison with the previous run (the engine's compare_json, else the app's like-for-like rule) and the period counted */
  compare: import('./ai-compare').AiCompare | null;
  /** v4.9 (0 / null on runs before v4.9) */
  runKind: string;
  samples: number;
  visibilityScore: number | null;
  mentionLo: number | null;
  mentionHi: number | null;
  sentimentScore: number | null;
  accuracyIssues: number;
  aiSessions: number | null;
  aiConversions: number | null;
  aiRevenue: number | null;
  indexSov: number | null;
  aiImpressions: number | null;
  /** W2-A (2026-10-23): each engine's rates in this run (engines_json), for "per engine over time" */
  engineRates?: AiEngineRate[];
  /** share of voice per brand in this run: the fixed set (sov_json) when the row has it, else every brand named (competitors_json) */
  sov?: { basis: 'set' | 'all'; brands: AiSovPoint[] };
  /** the headline ranges: ci_json when the row has it (clustered by question), else the stored Wilson range */
  ciNamed?: [number, number] | null;
  ciCited?: [number, number] | null;
  ciMethod?: string;
}

/** v4.9: one AI Pulse day (ChatGPT, Gemini and Google AI Mode on the whole panel) */
export interface AiDay {
  date: string;
  samples: number;
  /** null: not measured */
  mentionRate: number | null;
  citationRate: number;
  shareOfVoice: number | null;
  visibilityScore: number;
  alerts: string[];
  /** R104: the newest reading of the day - when the pulse really ran */
  checkedAt?: string;
  /** A7 (2026-10-23): 'sample' = a rotating sample of the panel was asked, 'full' = the whole panel, '' = the row does not say */
  sampleMode?: 'full' | 'sample' | '';
  questionsAsked?: number | null;
  panelSize?: number | null;
  /** an engine returned nothing that morning */
  partial?: boolean;
  /** enough answers for a rate (AI_MIN_RATE_SAMPLES) */
  enough?: boolean;
  /** 95% Wilson range of the named rate */
  ci?: [number, number] | null;
}

export interface AiTraffic {
  connected: boolean;
  error: string | null;
  period: { start: string; end: string } | null;
  sessions: number;
  engaged: number;
  keyEvents: number;
  revenue: number;
  prevSessions: number;
  changePct: number | null;
  shareOfSessions: number;
  convRate: number;
  organicConvRate: number;
  assistants: { name: string; sessions: number; prevSessions: number; engaged: number; keyEvents: number; revenue: number }[];
  landing: { page: string; sessions: number; keyEvents: number; revenue: number; citedByAi: boolean }[];
  weekly: { week: string; sessions: number; keyEvents: number; revenue: number }[];
}

export interface AiAccess {
  checkedAt: string;
  ok: boolean;
  robotsFound: boolean;
  llmsTxt: boolean;
  bots: { bot: string; owner: string; group: 'answer' | 'training'; allowed: boolean; rule: string; blockedPaths: string[]; fetchStatus: number | null; fetchBlocked: boolean }[];
  issues: { level: string; bot: string; text: string; fix: string }[];
}

export interface AiPerception {
  analysed: number;
  positive: number;
  neutral: number;
  negative: number;
  score: number | null;
  descriptors: string[];
  negatives: { engine: string; prompt: string; excerpt: string }[];
  /** CR1201-CLAIM: only the claims still wrong against the facts on file now; `key` = the claim's step on the website (ai_claim:...), present
   *  with `checkable` when its words can be looked for on the client's pages; cadence / nextAsk / seenAt as ai-claims.ts reads them */
  /** CR1201 review M4: the parts of the engine's fact sheet the app does not hold (absent on rows from before) */
  sheetUsed?: { siteServices: string[]; accreditation: string };
  issues: { text: string; engines: string[]; questions: string[]; new: boolean; key?: string; checkable?: boolean; cadence?: 'weekly' | 'monthly'; nextAsk?: string; seenAt?: string }[];
}

/** v4.9: the AI-answer database (DataForSEO LLM Mentions, monthly) and what the panel does not cover */
export interface AiIndex {
  checkedAt: string;
  carried: boolean;
  platforms: string[];
  sov: number | null;
  answersCitingYou: number;
  brands: { key: string; label: string; you: boolean; mentions: number; aiSearchVolume: number; share: number | null }[];
  questions: { question: string; volume: number; platform: string }[];
  suggestions: { question: string; volume: number; platform: string; youCited: boolean }[];
  fanout: { query: string; count: number; engines: string[]; questions: string[] }[];
  demand: { total: number; named: number; lost: number };
}

/** v4.9: a buyer stage or topic cluster of the panel */
export interface AiGroup {
  key: string;
  questions: number;
  volume: number;
  samples: number;
  mentionRate: number;
  leader: string;
}

/** v4.12: one key page, can AI assistants read and quote it (0-100), Bing's crawl, when it was sent to Bing / IndexNow */
export interface AiPageStat {
  url: string;
  kind: string;
  checkedAt: string;
  status: number;
  score: number | null;
  checks: { key: string; ok: boolean | 'partial'; label: string }[];
  issues: string[];
  wordsRaw: number;
  title: string;
  updatedOn: string;
  bingCrawledAt: string;
  submittedAt: string;
  submittedVia: string;
  citedBy: string[];
}
/** v4.12: a question to win in AI answers: a new answer page or a refresh of the page the site has */
export interface AiTargetStat {
  targetId: string;
  question: string;
  keyword: string;
  kind: 'answer' | 'refresh';
  pageUrl: string;
  pageType: string;
  fanout: string[];
  sources: { url: string; title: string }[];
  competitors: string[];
  stage: string;
  value: number;
  status: string;
  /** client report 2026-11-16 (issue 1, F11): the plain sentence for the client (ai-target-status.ts), never the engine's own text */
  reason: string;
  writtenAt: string;
  wonAt: string;
  updatedAt: string;
  /** the panel question it is for (seo_ai_targets.prompt_id) */
  promptId?: string;
  /** F8 / F11: the state derived with the content log (a published page shows as live), its badge and tone, the page it is about */
  state?: import('./ai-target-status').AiTargetState;
  badge?: string;
  tone?: import('./ai-target-status').AiTargetTone;
  statePageUrl?: string;
  /** answered by a keyword ladder page (one search, one page) */
  viaLadder?: boolean;
  /** listed nowhere as a question to win (AI already names the business for it) */
  hidden?: boolean;
  /** the engine's own reason, for platform admins only (absent for everyone else) */
  adminReason?: string;
}
/** v4.12: a third-party page AI cites without naming the business (earned media) */
export interface AiEarnedPage {
  url: string;
  title: string;
  host: string;
  kind: string;
  citations: number;
  engines: string[];
  questions: string[];
  mentionsUs: boolean | null;
  competitorsNamed: string[];
  action: string;
  status: string;
  drafted: boolean;
  /** a contact found on the page or added on the Backlinks page */
  contactEmail: string;
  /** the outreach draft / forum reply (from seo_link_prospects) */
  draft: { subject: string; body: string } | null;
}
/** B45 (launch gaps 2026-12-16): a Reddit or Quora thread (read from search results pages, never posted to) that names the business, a competitor or asks for a recommendation */
export interface AiCommunityThread {
  url: string;
  title: string;
  snippet: string;
  site: string;
  topic: string;
  namesUs: boolean;
  competitorsNamed: string[];
  why: string;
  firstSeen: string;
  lastSeen: string;
  action: string;
  /** first seen on the latest weekly run */
  isNew: boolean;
}
/** v4.12: is the IndexNow key file on the site? (POST .../ai/indexnow/check) */
export interface IndexNowCheck {
  verified: boolean;
  keyUrl: string;
  status: number;
  message: string;
}
export interface AiGrowth {
  checkedAt: string;
  submitted: { bing: { enabled: boolean; inAccount: boolean; submitted: number; quota: number | null; error: string }; indexnow: { keyUrl: string; key: string; verified: boolean; submitted: number; error: string } };
  pagesChecked: number;
  avgScore: number | null;
  pages: AiPageStat[];
  targets: AiTargetStat[];
  earned: AiEarnedPage[];
  /** B45: community threads to join (Reddit / Quora), advice and disclosure included; nothing is posted for anyone. Optional: absent from an API older than B45 */
  community?: AiCommunityThread[];
  entity: { checkedAt: string; found: boolean; qid: string; byName: { id: string; label: string; description: string }[] } | null;
  actions: { priority: number; type: string; action: string; why: string }[];
  alerts: { level: string; text: string }[];
  /** AI answer / refresh pages a month (settings) and how many the content run wrote this month */
  pagesPerMonth: number;
  writtenThisMonth: number;
}

export interface AiData {
  runs: AiRun[];
  latest: {
    runId: string;
    engines: AiEngineStat[];
    /** CR17-F: the businesses AI names instead of you, by the one role rule (competitorRole); a name with no website stays here */
    competitors: { domain: string; mentions: number; share: number; auto: boolean }[];
    /** CR17-F: the software makers and platforms AI names (software_json, or an older row's names of that role): never competitors, never in
     *  the share of voice */
    softwareNamed: { domain: string; name: string; answers: number; role: 'software' | 'your_platform' }[];
    /** CR26-R: `urls` the pages AI cited on the site (title + address; absent on rows before v4.12), read by the one host rule (ai-source-items.ts) */
    sources: { domain: string; citations: number; engines: string[]; topics: string[]; kind: string; urls?: { u: string; t: string }[] }[];
    pages: { url: string; citations: number; engines: string[] }[];
    gaps: { prompt: string; competitors: string[]; sources: string[]; volume: number | null; stage: string; cluster: string; fanout: string[];
      /** client report 2026-11-16 (issue 1): the question's id and own search, its topic, kind, the stored target's status and page (a newer engine; absent before) */
      promptId?: string; keyword?: string; topic?: string; kind?: string; targetStatus?: string; pageUrl?: string }[];
    traffic: AiTraffic | null;
    access: AiAccess | null;
    perception: AiPerception | null;
    index: AiIndex | null;
    stages: AiGroup[];
    clusters: AiGroup[];
    /** W2-A: the wave-2 blocks of the latest row (each null on a row written before it) */
    extras?: AiLatestExtras;
    market: {
      keyword: string;
      checkedAt: string;
      totalMentions: number;
      aiSearchVolume: number;
      top: { domain: string; mentions: number; aiSearchVolume: number }[];
      you: { mentions: number; aiSearchVolume: number } | null;
    } | null;
  } | null;
  /** G6: persona (buyer role), market (CC-lang), pinned, and the fit gate's sentence for a refused question */
  prompts: { promptId: string; prompt: string; kind: string; topic: string; keyword: string; source: string; status: string; createdAt: string; stage: string; cluster: string; volume: number | null; origin: string; persona: string; market: string; pinned: boolean; fitNote: string;
    /** W2 §3 (the engine's own record, absent on older rows): when it was last asked, by which run, how often in 28 days, the run whose gate refused it */
    lastAskedAt?: string; lastAskedRun?: string; askedN28d?: number | null; refusedAtRun?: string;
    /** AI-FOCUS (2026-10-27): the keyword, page or service it measures and that topic's state; for a retired question, when and why */
    focusTopic?: string; focusState?: string; retiredAt?: string; retireReason?: string }[];
  /** G6 (2026-10-18): the latest run's rates per engine / cluster / buyer role / market / stage, and the panel it asked */
  segments: AiSegments | null;
  panel: AiPanelInfo | null;
  /** v4.9: the AI Pulse days (last 90) */
  daily: AiDay[];
  /** A3 (2026-10-23): the panel size set NOW (the monitors row), null when the engine has no row for the website (it then asks 50) */
  promptsMax: number | null;
  answers: {
    promptId: string;
    prompt: string;
    kind: string;
    topic: string;
    engine: string;
    answered: boolean;
    mentioned: boolean;
    cited: boolean;
    rank: number;
    ourUrls: string[];
    competitors: string[];
    sources: string[];
    excerpt: string;
    error: string;
    checkedAt: string;
    runKind: string;
    sentiment: string;
    brands: string[];
    issues: string[];
    fanout: string[];
    /** v4.12: the exact third-party pages the answer cited */
    citedUrls: { url: string; title: string }[];
    /** 2026-10-23 engine contract: 1-based place the business is named in (null = not named / not recorded) and the entities named */
    position?: number | null;
    entities?: { id: string; name: string; role: 'self' | 'competitor' | 'platform' | 'source' | 'other'; position: number | null; cited: boolean }[];
    /** W2 §1: the whole answer, every citation, retrieved pages, product / ad / local cards, the model (in the paged answers endpoint) */
    detail?: AiAnswerDetail;
    /** the question's panel facets, joined from the panel row (the paged answers endpoint) */
    cluster?: string; persona?: string; market?: string; stage?: string;
  }[];
  /**
   * W2-A (A10 finished): the AI page no longer receives every answer (`answers` is empty there): each question's best result per engine
   * in the latest run, compact, and the answers themselves page in from GET .../data/ai/answers. Other callers still get `answers`.
   */
  answerResults?: { promptId: string; engine: string; result: 'cited' | 'named' | 'absent' | 'none' }[];
  /** how many answers the latest run stored (the paged endpoint's total without a filter) */
  answersStored?: number;
  /** W2-A: the filter the request was scoped to (the page's filter bar) and that scope's own figures */
  scope?: AiScope | null;
  /** W2-A (§4): the owner's alert rules as stored now (the monitors row), [] when none */
  alertRules?: import('./ai-trends').AiAlertRule[];
  /** v4.12 (n8n/seo-agent/AI_GROWTH_SPEC.md): the weekly AI growth loop, null until its first run */
  growth: AiGrowth | null;
  /** client report 2026-11-16 (issue 1): the pages the website has from us (content log), with the AI question the app's run carried, so every
   *  "write a page for this question" button knows a page already written for it (ai-question-action.ts) */
  pagesWritten?: import('./ai-question-action').AiWrittenPage[];
  /** CR17 (Q3): the main keywords of the website's keyword ladders (their main pages answer every question that carries all their words) */
  ladderHeads?: string[];
  /** CR17 (Q3): when AI answers are next checked for the website (ISO), absent when unknown */
  nextAiCheck?: string;
  /** AIR (2026-11-06): the AI-ranking plan of a website in `on` mode (its newest on-mode run and open actions). Absent or null: the website is
   *  off or in its private trial, or the engine has no run yet; the page then shows nothing new */
  aiRank?: AiRankPlanData | null;
  /** from the latest AI visibility report (when it was delivered to the app) */
  report: {
    receivedAt: string;
    brief: { headline?: string; summary?: string } | null;
    /** question x engine grid: engine key -> 'mentioned' | 'cited' | 'absent' | 'none' | 'error' | 'monthly' */
    questions: { promptId: string; prompt: string; kind: string; topic: string; won: boolean;
      /** client report 2026-11-16 (issue 1): the question's own search (a newer engine; '' before) */
      keyword?: string; engines: Record<string, string>; competitors: string[]; sources: string[]; stage: string; volume: number | null; winRate: number | null; samples: number;
      /** A15: the engine's own verdict on the question's rate (range, floor, why), passed through */
      win?: { ci: [number, number] | null; enough: boolean | null; why: string } | null }[];
    actions: EngineAction[];
    /** A6 (2026-10-23): the run the report was written for, and whether that is the latest stored run (else its blocks carry its own date) */
    runId: string;
    current: boolean;
  } | null;
}

/** W2-A: what one filter (engine, topic, buyer role, market, stage) shows: the latest run's answers in it, and its own trend */
export interface AiScopeSummary {
  answers: number;
  answered: number;
  named: number;
  cited: number;
  namedRate: number | null;
  citedRate: number | null;
  namedCi: [number, number] | null;
  citedCi: [number, number] | null;
  /** 12+ answers: under it the rates read "too few answers" */
  enough: boolean;
  questions: number;
  topRivals: { name: string; n: number }[];
  topSources: { host: string; n: number }[];
}
export interface AiScope {
  filter: AiFilter;
  /** the one dimension set (a segment the engine measures every run), null when several or none are set */
  segment: { dim: AiFilterDim; key: string } | null;
  /** the latest run's answers in the filter (null when the answers were not read) */
  summary: AiScopeSummary | null;
  /** that segment's named rate in every stored run, with its range; breaks where a run was not compared with the one before */
  trend: { runId: string; checkedAt: string; rate: number | null; ci: [number, number] | null; n: number; enough: boolean; comparable: boolean; reason: string | null }[];
  note: string;
}

/** W2-A: GET .../data/ai/answers, one page of the latest run's answers (or the run named), filtered, with the filter's summary */
export interface AiAnswersPage {
  runId: string | null;
  checkedAt: string | null;
  /** stored runs newest first, for the run picker (id, date) */
  runs: { runId: string; checkedAt: string }[];
  total: number;
  page: number;
  pageSize: number;
  items: AiData['answers'];
  summary: AiScopeSummary;
  engines: string[];
}

/** W2-A: GET .../data/ai/questions/:promptId, one question's answers on every engine across the stored runs */
export interface AiQuestionHistory {
  promptId: string;
  prompt: string;
  facets: { cluster: string; persona: string; market: string; stage: string; keyword: string };
  runs: { runId: string; checkedAt: string; answers: AiData['answers'] }[];
  series: { runId: string; checkedAt: string; n: number; named: number; cited: number; namedRate: number | null; ci: [number, number] | null }[];
  /** answers are kept about 120 days by the engine: older runs have none */
  note: string;
}

export interface BacklinkLink {
  fromDomain: string;
  fromUrl: string;
  toUrl: string;
  anchor: string;
  dofollow: boolean;
  domainRank: number;
  spam: number;
  firstSeen: string;
  lastSeen: string;
  title: string;
  /** R3-P4 (contract 11): the rel our check read ('' = not read; older rows: from the dofollow flag) */
  rel?: string;
}

export interface BacklinkSnapshot {
  checkedAt: string;
  mode: string;
  rank: number;
  backlinks: number;
  referringDomains: number;
  referringDomainsNofollow: number;
  spamScore: number;
  brokenBacklinks: number;
  newLinks: number;
  lostLinks: number;
  importantLost: number;
  spammyNew: number;
  /** credits (app/docs/CREDITS.md): the credits this check used, from its provider cost at the platform's settings */
  credits: number;
  /** v4.10: referring sites from every source (null before v4.10) */
  unionDomains: number | null;
  bestLinks: number | null;
  verifiedLive: number | null;
  atRisk: number | null;
  confirmedLost: number | null;
  referralVisits: number | null;
  /** BL-C (2026-12-10): referring sites that are real (not link farms, automatic report pages or the client's own sites); null before */
  realDomains?: number | null;
}

/** BL-C (2026-12-10): a change to a link the client won or one of its best links, found by the weekly check of that page. */
export interface BacklinkLinkAlert {
  domain: string;
  url: string;
  /** lost | redirected_away | nofollow | sponsored | ugc | noindex */
  change: string;
  /** high | medium */
  level: string;
  won: boolean;
  text: string;
}

/** v4.10: one referring site in the link ledger (every source merged, checked on the linking page; n8n/seo-agent/BACKLINKS_SPEC.md) */
export interface BacklinkRef {
  refDomain: string;
  /** web | social */
  kind: string;
  fromUrl: string;
  toUrl: string;
  anchor: string;
  /** brand | url | generic | money | image_or_empty */
  anchorKind: string;
  /** follow | nofollow | ugc | sponsored | redirect ('' = not checked yet) */
  rel: string;
  /** content | body | sidebar | nav | footer | comment */
  placement: string;
  /** the Link Analyst's label: editorial, press, resource, listing, directory, profile, partner, forum, comment, guest_post, sponsored, scraper, spam, other */
  linkType: string;
  /** 0-1 (0-3 from the analyst / 3) */
  relevance: number | null;
  note: string;
  /** dfs, bing, gsc, ga4, cc, wiki, hn, news, web, import, every source that ever reported it */
  sources: string[];
  firstSeen: string;
  lastSeen: string;
  /** live | at_risk (missed once) | lost (two misses, with the reason) | unverified (no page address: nobody can open the page yet) */
  status: string;
  lostAt: string;
  /** link_removed | page_gone | domain_gone | redirected_away | not_seen */
  lostReason: string;
  /** found | missing | gone | redirected_away (the page sends visitors to another site) | blocked | js | error | unchecked */
  verify: string;
  verifiedAt: string;
  noindex: boolean;
  pageTitle: string;
  context: string;
  authority: number;
  /** Ahrefs Domain Rating (free API; shown with the "Domain Rating by Ahrefs" credit) */
  dr: number | null;
  /** Common Crawl harmonic-centrality position (1 = best) */
  ccRank: number | null;
  pageKeywords: number;
  spamScore: number;
  /** false = inserted into an existing page later (often paid) */
  original: boolean;
  visits: number;
  keyEvents: number;
  aiCited: boolean;
  seoValue: number;
  referralValue: number;
  brandValue: number;
}

export interface BacklinkSourceStatus {
  /** authFailed (BL-C): Bing refused our own access key, which is on us, not the client */
  bing: { enabled: boolean; connected: boolean; inAccount: boolean | null; error: string; pages: number; links: number; authFailed?: boolean };
  gsc: { rows: number; domains: number; uploadedAt: string };
  ga4: { connected: boolean; error: string; property: string; sources: number; visits: number; excluded: string[] };
  cc: { release: string; links: number; checkedAt: string };
  wiki: { pages: number };
  hn: { stories: number };
}

export interface BacklinkCoverage {
  /** referring sites (web) live or at risk, all sources */
  union: number;
  social: number;
  perSource: Record<string, number>;
  /** sites only one source found */
  onlyIn: Record<string, number>;
  /** % of the union DataForSEO reports */
  dfsShare: number;
  /** sites in Google's own sample (the Search Console upload) */
  gscSample: number;
  /** % of Google's sample DataForSEO sees; null without an upload */
  dfsSeesGoogle: number | null;
  allSeeGoogle: number | null;
  verified: number;
  checkedNow: number;
  blocked: number;
  /** BL-C (2026-12-10): real linking sites, every linking site (raw) and the ones with no page to open yet; null before */
  realDomains?: number | null;
  rawDomains?: number | null;
  unverified?: number | null;
  status: BacklinkSourceStatus | null;
}

export interface Prospect {
  prospectDomain: string;
  type: string;
  rank: number;
  spamScore: number;
  detail: string;
  sourceUrl: string;
  targetUrl: string;
  status: string;
  firstSeen: string;
  lastSeen: string;
  wonAt: string;
  outreachSubject: string;
  outreachBody: string;
  note: string;
  /** v4.10: value x likelihood, 0-100 */
  score: number;
  origin: string;
  contactEmail: string;
  contactUrl: string;
  contactedAt: string;
  followupStep: number;
  followupSubject: string;
  followupBody: string;
  verifiedAt: string;
  /** CR17-E: the one link-building state of this prospect (shared link-status.ts) */
  linkState?: LinkState;
}

export interface BacklinksData {
  snapshots: BacklinkSnapshot[];
  latest: {
    lost: (BacklinkLink & { reason?: string; pending?: boolean })[];
    new: BacklinkLink[];
    competitors: { domain: string; [k: string]: unknown }[];
    timeseries: { month: string; backlinks: number; referringDomains: number; rank: number }[];
    /** v4.10 (null before) */
    coverage: BacklinkCoverage | null;
    anchors: { kinds: Record<string, number>; top: { anchor: string; referringDomains: number; backlinks: number; kind: string; farm?: boolean }[]; /** R3-P4 (item 10): the live links' mix (null before the release) */ mix?: AnchorMix | null } | null;
    pages: { url: string; referringDomains: number; backlinks: number; status: number | null }[];
    wins: { refDomain: string; url: string; why: string; seo: number; linkType: string }[];
    relChanged: { refDomain: string; url: string; rel: string; was: string }[];
    compNew: { domain: string; competitor: string; url: string; firstSeen: string; domainRank: number; title: string }[];
    lists: { domain: string; url: string; title: string; topic: string; competitors: string[]; named: boolean; linked: boolean }[];
    /** BL-C: changes to the won and best links found by the latest check */
    linkAlerts?: BacklinkLinkAlert[];
    /** R3-P3 (item 1): the pages other websites link to and the links to add from them to the pages that sell (the newest snapshot that
     *  carries them; null: none yet) */
    internal?: BacklinkedPagesReading | null;
  } | null;
  /** v4.10: the link ledger (every referring site, every source, checked on the page) */
  refs: BacklinkRef[];
  /** R3-P4 (contract 12): the last 8 weekly scorecard rows, oldest first */
  scorecard?: ScorecardWeek[];
  /** B3 (launch gaps 2026-12-16): the competitors' linking sites from DataForSEO's link index, with the latest check's new-link alerts
   *  (undefined: the table could not be read; links [] and latest null: no check has read a competitor yet) */
  competitorLinks?: CompetitorLinksView;
  /** R3-P4 (item 10): the site's exact-keyword limit (percent of linking sites, link settings) */
  anchorLimit?: number;
  /** v4.10: the uploads (latest per kind) */
  imports: { source: string; rows: number; importedAt: string; /** launch gaps B1: the tool by name ("Ahrefs", "Search Console") */ tool?: string }[];
  /** N45 (2026-11-11): the e-mail address of the Bing account the engine reads, to add as a Read only user ('' = not set) */
  bingShareWith?: string;
  /** v4.10: the Common Crawl graph rows written for this site (monthly job) */
  linkGraph: { release: string; checkedAt: string; counts: Record<string, number> } | null;
  /** R3-P1 (backlinks round 3, item 2): the one "Redirects to add" list (reclaim + Wayback, through the redirect plan) */
  redirects?: RedirectToAdd[];
  prospects: Prospect[];
  /** CR17-E (F9): the link-building counts from the one status model (shared link-status.ts): the Backlinks page and the Pipeline read these */
  linkCounts?: LinkStatusCounts;
  /** from the latest backlink report delivered to the app */
  report: {
    receivedAt: string;
    /** BL-C: a link alert also names the site, the page and the change (domain / url / change) */
    alerts: { level: string; text: string; domain?: string; url?: string; change?: string }[];
    /** R3-P2 (item 5): only sites that link to 2+ of your competitors and not to you; `pageUrl` is their page that links to one of them,
     *  `refused` why it will not be pitched ('' = it may be), `pitch` what the Link Builder made of it (contract 9) */
    gap: { domain: string; rank: number; spam: number; linksTo: string[]; backlinks: number; source: string; ccRank: number | null; pageUrl?: string; refused?: string; pitch?: BacklinkPitch }[];
    /** R3-P2: how many sites linked to only one competitor (left out of the gap) */
    gapSingle?: number;
    spammy: BacklinkLink[];
    disavowFileId: string | null;
    prospectsCsvFileId: string | null;
    /** v4.10 */
    /** R3-P2 (item 3): `who` owner = the page names the business owner by name; `pitch` the draft (excerpt, our page) or what became of it */
    mentions: { domain: string; url: string; title: string; source: string; verified: boolean; context: string; who?: 'brand' | 'owner'; pitch?: BacklinkPitch }[];
    /** R3-P2 (item 3): pages taken off the mention list (a job listing, spam, a link farm), with the reason */
    mentionsRemoved?: { domain: string; url: string; why: string }[];
    atRisk: { refDomain: string; url: string; verify: string }[];
    reclaim: { brokenUrl: string; status: number | null; links: number; domains: string[]; redirectTo: string }[];
    drEnabled: boolean;
  } | null;
}

/**
 * R3-P2 (contract 9): what the Link Builder made of one prospect, read from its review queue. `draft`: a pitch is written (Approve opens the
 * review dialog); `queued`: judged fit, the pitch is being written or waits for a contact; `refused`: left out, with the reason; `todo`: a
 * step on their site; `talks`: a conversation is under way; `none`: nothing yet ("Make a pitch").
 */
export interface BacklinkPitch {
  state: 'none' | 'queued' | 'draft' | 'refused' | 'todo' | 'talks';
  type: string;
  /** the first e-mail's opening lines (draft only) */
  excerpt?: string;
  subject?: string;
  /** our page the pitch asks them to link to */
  targetUrl?: string;
  /** why it was left out or held */
  reason?: string;
}

export interface ConsoleAlert {
  /** the engine's message id: what "Mark as seen" names (never shown) */
  id: string;
  kind: string;
  severity: string;
  subject: string;
  summary: string;
  receivedAt: string;
  status: string;
  source: string;
  /** CR17-D (build section 194): the condition seen again (same alert, not a new one) */
  lastSeenAt: string;
  count: number;
  /** when and why the condition went away ('' while it lasts) */
  resolvedAt: string;
  resolution: string;
  /** "Mark as seen" (the alert stays listed, it leaves the open count) */
  ackAt: string;
  ackBy: string;
  /** Clicks to win (2026-12-27): the change is one this company approved, so there is nothing to put right */
  expected?: boolean;
}

export interface Checkin {
  month: string;
  manualAction: boolean;
  securityIssue: boolean;
  notes: string;
  /** CR17-D (F6): null when the check-in has no Pages export (the engine stores -1 as "not recorded"): never a count */
  notIndexedTotal: number | null;
  indexedTotal: number | null;
  csvKind: string;
  submittedAt: string;
}

export interface AlertsData {
  alerts: ConsoleAlert[];
  checkins: Checkin[];
  checkinDue: boolean;
  /** B3 (launch gaps 2026-12-16): this week's new links of the competitors (DataForSEO's link index); null: none this week */
  competitorLinks?: { checkedAt: string; alerts: CompLinkAlert[]; newCount: number } | null;
}

/** CR26 fix round (review M6): the switches the sidebar's "Off" marks read (GET .../data/switches -> { monitors }); indexWatch is absent
 *  when the engine has not stored it (on). */
export interface NavSwitches {
  aiVisibility: boolean;
  backlinks: boolean;
  linkBuilder: boolean;
  indexWatch?: boolean;
}

export interface SiteSettingsData {
  tracking: TrackingConnection;
  /** CR17-F: `competitors` is THE competitor list (Site settings + the Competitors page choices - not a competitor), the same list the
   *  Competitors page and every monitor read; `declaredCompetitors` the Site settings list alone; `notCompetitors` the domains marked not one */
  monitors: (MonitorSettings & { competitors: string[]; declaredCompetitors?: string[]; notCompetitors?: string[]; updatedAt: string }) | null;
  cadence: { pagesPerWeek: number; status: string } | null;
  profile: ProfileFields | null;
  readiness: ProfileReadiness;
  /** B7-5: the website's content groups as the engine stores them (seo_sites.content_groups_json); [] when none are set */
  contentGroups?: { name: string; pattern: string }[];
  /** AIR (2026-11-06): the AI-ranking settings as the engine stores them (absent: an API from before AIR; all off when the engine has none) */
  aiRank?: AiRankSettings;
}

export type RecommendationCategory = 'search' | 'technical' | 'ai' | 'backlinks' | 'content' | 'rankings' | 'setup';
export type Priority = 'high' | 'medium' | 'low';

export interface RecommendationAction {
  label: string;
  /** open the tool form for this mode with these values filled in */
  mode?: ModeId;
  prefill?: Record<string, unknown>;
  /** or go to a page of the site, relative to /o/:org/sites/:site/ (e.g. "settings/profile") */
  page?: string;
  /** or an external link (the page in question) */
  href?: string;
  /** or one of the company's reports (E-QA 2026-10-21: a not-ready draft opens its report, where each bracket to edit is listed) */
  report?: string;
  /** keyword-first: add this keyword to one of the website's ladders (POST .../ladders/:ladderId/keywords), where its topic matches */
  addToLadder?: { ladderId: string; head: string; keyword: string };
}

export interface Recommendation {
  id: string;
  category: RecommendationCategory;
  priority: Priority;
  title: string;
  detail: string;
  /** a short evidence line, e.g. "position 11.2 · 340 impressions / week" */
  evidence?: string;
  action?: RecommendationAction;
  /** a second button (keyword-first: "Add to my ladder" beside "Write the page") */
  secondary?: RecommendationAction;
  /** B3 (pre-launch run 2026-10-21): this website's own values for the recommendation's "Show me how" guide (the IndexNow key, its file
   *  and its address), so the guide never shows its example values where the real ones exist */
  guideVars?: Record<string, string>;
  /** site tasks (2026-10-28): the step on the client's website this recommendation is (its "I've done it, check now" button) */
  taskKey?: string;
  /** REP 3.3 (benchmark pass 2026-10-14): what this is worth and why it sits where it does in the one queue (`queue.ts`).
   * Absent only on rows written before the queue existed; a reader must treat a missing score as "not ranked". */
  score?: RecommendationScore;
  // ---- CR17-H (client report 2026-11-17, Q4): one card per issue, a rule per family, a state with its date and evidence.
  // All optional: an older server sends none of them, and a reader then shows the item as it did before.
  /** what the item is about, so two sources asking about one page / AI question / link are one card (`recommendation-rules.ts`) */
  issueKey?: string;
  /** the other sources that reported the same issue, in plain words ("the weekly site report", "the technical audit") */
  alsoFrom?: string[];
  /** the pages (or questions, links) the card covers, for its check (the folded "not in Google yet" card lists its pages here) */
  subjects?: string[];
  /** the family's rule: why it matters, how to do it (with its guide), how we check it is done and when */
  rule?: RecommendationRuleView;
  /** where it stands (absent: not tracked yet) */
  state?: import('./recommendation-rules').RecommendationState;
  /** when it entered that state, and the line that says why ("Google indexed /about on 20 Nov") */
  stateAt?: string;
  stateEvidence?: string;
  /** when we first recommended it */
  firstSeenAt?: string;
  /** dismissed by the client: the reason and who */
  dismissed?: { reason: string; note: string; at: string };
  /** Launch gaps 2026-12-16 (A2): a written page the website's CMS can take, as on the Pipeline (`annotatePublishNeeds`). The card's
   *  button sends it as a draft through that connection; only staff (member and up) get it. Absent without a CMS connection. */
  cmsSend?: RecommendationCmsSend;
}

export interface RecommendationCmsSend {
  /** the page's newest report, the one the CMS publish route sends */
  reportId: string;
  connectionId: string;
  connectionLabel: string;
  /** "Send to WordPress as a draft" */
  label: string;
  /** the CMS already holds a draft of this page (sending again updates that draft) */
  draftHeld: boolean;
}

/** CR17-H: the parts of a family rule a card shows (the full registry is `REC_RULES` in recommendation-rules.ts). */
export interface RecommendationRuleView {
  why: string;
  how: string;
  /** the "Show me how" guide ('' = the button on the card does it) */
  guide: string;
  /** how we check it is done ('' = nothing checks it: it can be dismissed, never resolved) */
  check: string;
  /** when that check runs */
  checkWhen: string;
  /** "Check now" re-reads it at once */
  canCheckNow: boolean;
}

/** CR17-H: the Recommendations page's four tabs, read from the same states as the Overview and the Pipeline. */
export interface RecommendationBoard {
  todo: Recommendation[];
  waiting: Recommendation[];
  /** resolved in the last 90 days, newest first */
  resolved: Recommendation[];
  /** no longer reported by their source and not confirmed fixed by a check (never called resolved), last 90 days */
  expired: Recommendation[];
  dismissed: Recommendation[];
  /** the dismiss reasons the API accepts, with their words */
  dismissReasons: { id: string; label: string }[];
}

export interface OverviewData {
  site: { domain: string; trackingStatus: string; verified: boolean };
  /** 2026-10-28: what the weekly cycle runs on its own (shared autopilotRuns); older servers: absent */
  autopilot?: import('./autopilot').AutopilotRuns;
  /** 2026-10-28: GA4 by the shared rule (newer of the weekly report and the app's own check); older servers: absent */
  ga4?: { connected: boolean; awaitingReport: boolean };
  search: {
    latest: MetricsPoint | null;
    series: { periodEnd: string; clicks: number; impressions: number; position: number; sessions: number }[];
    /** 'weekly': rolling 28-day totals per weekly run; 'daily': the latest report's daily Search Console values (before the weekly history exists) */
    seriesKind: 'weekly' | 'daily';
    /** G12: the events marked on this chart */
    annotations: ChartAnnotation[];
    /** G29: where these figures come from */
    lineage: Lineage[];
  };
  health: { latest: AuditPoint | null; series: { auditedAt: string; healthScore: number }[] };
  ai: { latest: AiRun | null; series: { checkedAt: string; mentionRate: number | null; citationRate: number; shareOfVoice: number | null }[] };
  backlinks: { latest: BacklinkSnapshot | null; series: { month: string; referringDomains: number; backlinks: number }[] };
  rankings: {
    ladders: number;
    keywords: number;
    top3: number;
    top10: number;
    top50: number;
    /** TR28-A: the rest of the board (not in the top 50; never checked or no recent check). Absent from older servers. */
    out?: number;
    unknown?: number;
    /** TR28-A (H14 / L5): moves of the latest weekly check only, with the one movement label ("entered the top 10") */
    movers: { keyword: string; from: number | null; to: number | null; label?: string }[];
  };
  content: { started: number; published: number; pendingPublish: number; /** R111: written drafts that failed the quality check (not counted in pendingPublish) */ needsFix?: number; pagesPerWeek: number; caseStudies: number };
  alerts: { open: number; checkinDue: boolean };
  recommendations: Recommendation[];
  /** TR28-A (H3): the whole To do list's count and its High ones (the Recommendations page's figures); the list above is its top 6.
   *  Absent from older servers. */
  recommendationsTotal?: number;
  recommendationsHigh?: number;
  reports: Report[];
}

// ---------- pipeline: what runs on its own for a website, when, and what it decided ----------
export type AutomationState = 'on' | 'off' | 'paused' | 'needs_setup';

export interface AutomationStatus {
  id: import('./constants').AutomationId;
  state: AutomationState;
  /** why it is off / what is missing */
  reason: string | null;
  /** next scheduled time (UTC ISO), null when it will not run */
  nextRunAt: string | null;
  lastRunAt: string | null;
  /** one line about the last run, e.g. "29 clicks · +53%" */
  lastResult: string | null;
  lastReportId: string | null;
  /** credits (app/docs/CREDITS.md): about how many credits a month, at the platform's credit rate */
  monthlyCredits: number;
  /** extra facts, e.g. "8 questions · 6 engines" */
  detail: string | null;
}

export interface QueueItem {
  keyword: string;
  /**
   * v4.12: ai_answer / ai_refresh = the AI page of the week (AI_GROWTH_SPEC.md).
   * v4.16 (B4-3): decay = a refresh of a page the Site Tracker proved is losing traffic, queued ahead of striking and trend.
   */
  source: 'ladder' | 'decay' | 'striking' | 'trend' | 'ai_answer' | 'ai_refresh';
  why: string;
  pageType: string;
  existingPageUrl: string;
  ladder: { id: string; rung: number; head: string; pageNo: number } | null;
  /** v4.12: the AI target the page is written for. Keyword-first (R-K5): a suggestion also carries the target's searches, sources and
   * the companies AI names, so "Write it" writes it as the AI answer page it is */
  aiTarget?: { targetId: string; question: string; kind: 'answer' | 'refresh'; fanout?: string[]; sources?: { url: string; title: string }[]; competitors?: string[] } | null;
  /** v4.16 (B4-3): the clicks this page lost in 28 days, what put a `decay` refresh where it is in the queue */
  decayLost?: number;
  /** keyword-first (2026-10-19): the "Coming up" item key (cycles.ts itemKey), whether it is written on its own (`auto`) or waits for
   * an OK, and its price in credits */
  itemKey?: string;
  auto?: boolean;
  credits?: number;
}

export interface PipelineStage {
  id: 'research' | 'plan' | 'write' | 'publish' | 'track' | 'monitor' | 'improve';
  title: string;
  state: 'done' | 'active' | 'waiting' | 'attention';
  headline: string;
  detail: string;
  /** relative to the site, or a tool mode */
  action: { label: string; page?: string; mode?: import('./constants').ModeId } | null;
}

export interface PipelineData {
  /** n8n's timezone (the schedules' clock) */
  timezone: string;
  tracking: { status: 'active' | 'paused' | 'not_started'; verified: boolean; reportsToThisApp: boolean; engineEmails: boolean };
  stages: PipelineStage[];
  automations: AutomationStatus[];
  queue: {
    pagesPerWeek: number;
    /** the posts the next Monday run will write (in order) */
    next: QueueItem[];
    /** then these, week after week */
    later: QueueItem[];
    /** written, not published yet */
    /** `needsFix` (R111): the draft did not pass its quality check: finish it by hand (E-QA, never a re-run), do not publish it as it is; `reasons` say why */
    waiting: { keyword: string; startedAt: string; days: number; needsFix?: boolean; reasons?: string[] }[];
    /** opportunity posts while they are set to Manual: what Auto would write, nothing is written on its own (v4.8) */
    suggestions?: QueueItem[];
    /** the coming Monday run writes nothing because too many pages wait to be published (the pile-up guard, v4.8) */
    paused?: { reason: 'pileup'; waiting: number; max: number } | null;
    /** when the n8n cadence last reported its own plan */
    engineUpcoming: { keyword: string; source: string; why: string }[];
    engineUpcomingAt: string | null;
  };
  calendar: { at: string; automation: import('./constants').AutomationId }[];
  activity: Report[];
  /** credits (app/docs/CREDITS.md): about how many credits a month, at the platform's credit rate */
  monthlyCredits: number;
  /** automatic runs n8n's schedule started and is still executing (they cover every website, this one included) */
  running: { automation: import('./constants').AutomationId; startedAt: string }[];
  /** this website's runs started in the app that have not finished */
  activeRuns: { id: string; mode: import('./constants').ModeId; keyword: string; createdAt: string }[];
  /** pages written for this website (content log + ladder pages being written or published), newest first */
  written: {
    keyword: string; status: 'started' | 'writing' | 'published'; startedAt: string; publishedUrl: string; source: string;
    /** client report 2026-11-16 (issue 1): the AI question the app's run that wrote it carried (its target id and question), when known */
    aiTargetId?: string; aiQuestion?: string;
    /** CR17 (Q3): when the page went live, when known */
    publishedAt?: string;
  }[];
  /** CR17 (Q3, client report 2026-11-17): the pages and the stored AI questions every AI-question decision reads, the same lists the AI
   *  visibility page gets (shared/src/ai-question-action.ts aiQuestionPages / aiAnsweredView), so the write form never contradicts it;
   *  absent from an older server */
  aiPages?: import('./ai-question-action').AiWrittenPage[];
  aiTargets?: AiTargetStat[];
  /** CR17 (Q3): when AI answers are next checked for the website (ISO), absent when unknown */
  nextAiCheck?: string;
  /** CR23 D9 (ADDENDUM 1): the website's pages that belong to a search (a ladder row's page, our published page), so the form warns before
   *  a page is rewritten for another search; absent from an older server */
  ownedPages?: import('./page-plan').OwnedPage[];
  /** CR26 (client report 2026-11-26, I2): the pages we published or improved that Google is still given time with (SP.settle, by address),
   *  so a manual "improve this page" run warns before it changes one again; absent from an older server */
  settlingPages?: { url: string; until: string; since: string; why: string; /** SP.settle changed_by: 'refresh_written' = a new version written and not live yet */ changedBy?: string }[];
  /** keyword ladders with the pages still to write */
  ladders: {
    id: string;
    head: string;
    pages: number;
    published: number;
    /** CR23: `existingPageUrl`: the page the rung's run improves (its page plan), absent for a new page */
    planned: { keyword: string; rung: number; pageNo: number; pageType: string; existingPageUrl?: string }[];
    /** every page keyword of the ladder (the overlap check of a new ladder) */
    keywords?: string[];
    /** CR23 review M2: rungs stopped (our check advised against them) or failed, with their reason: a keyword typed elsewhere is not written as
     *  that ladder page (only its own "Write it anyway" / "Write it again" does), and the form says so */
    stopped?: { keyword: string; rung: number; pageNo: number; status: 'stopped' | 'failed'; reason: string }[];
    /** CR23-R2 (review M3): an archived (or deleted) ladder: it writes nothing and claims no search, so no duplicate or overlap warning names
     *  it (`activeLadders`); its live pages are still rank-checked every week (the "already checked by a ladder" warning still counts it) */
    archived?: true;
  }[];
  /** v4.8 Pipeline home (PIPELINE_FEATURE_SPEC.md §4.1): one card per keyword ladder, in priority order */
  ladderCards: LadderCard[];
  /** what only a person can do, most urgent first */
  needsYou: NeedsYouItem[];
  /** the next Monday (or 1st of the month) runs in order, with what each touches */
  thisWeek: ThisWeekItem[];
  summary: PipelineSummary;
  /** the website's automation settings (Phase 2 makes them editable; until then the defaults) */
  automation: SiteAutomation;
  /** pages the weekly site report found live on the website by itself (Phase 4, newest first; missing before it is deployed) */
  detected?: DetectedPage[];
  /** the platform switch for keyword proposals (AUTO_START_LADDERS): the server proposes the next keyword, and starts it at level 3 */
  autoStartEnabled?: boolean;
  /** keyword-first (2026-10-19, SCHEDULING_KEYWORDS_PLAN.md §4 / §5): the website's own cycle (always set by the server) */
  cycle?: import('./cycles').SiteCycleView;
  /** keyword-first: the autopilot level and what it means this cycle (always set by the server) */
  autopilot?: PipelineAutopilot;
  /** P1 (2026-10-20): is the website ready for a written page (author profile + business facts, shared/src/readiness.ts) */
  readiness?: import('./readiness').ContentReadiness | null;
  /** site tasks (2026-10-28, app/docs/SITE_TASKS.md): the steps on the client's own website, to do, done or skipped (older servers: absent) */
  siteTasks?: import('./site-tasks').SiteTask[];
  /** RP fix-app3 (REVIEW_VERIFY L-4): rank protection is on for this website (the switch row the Pipeline already read). Coming up reads the
   *  rank states (a refresh Look after planned) only when true; absent from an older server (then it reads them as before) */
  rankProtectOn?: boolean;
}

/** What the autopilot does for the website this cycle (keyword-first, plan §5.5). */
export interface PipelineAutopilot {
  level: import('./cycles').AutopilotLevel;
  /** levels 1 and 2: no keyword chosen yet, so nothing is written */
  waitingForKeyword: boolean;
  /** why the coming cycle writes nothing ('' when it writes) */
  reason: string;
  /** what waits for the client's OK (with its price), as in the "Coming up" plan */
  suggestions: QueueItem[];
  /** what the topic check refused, with the reason in plain words */
  refused: { keyword: string; source: string; reason: string; detail: string }[];
  /** the auto-pause dropped the level to 1 (rejected pages), and from which level */
  dropped: { at: string; from: number } | null;
  /** the ladders whose keyword the client did not choose (their pages wait for an OK) */
  notChosen: string[];
}

/** A written page the weekly Site Tracker found live on the website (its `detected_published`, PIPELINE_FEATURE_SPEC.md §6.5). */
export interface DetectedPage {
  keyword: string;
  url: string;
  /** '' when the page is not a ladder page */
  ladderId: string;
  /** the ladder's main keyword, '' when unknown */
  head: string;
  /** how the page was recognised: its planned address ('slug') or its title / heading ('title') */
  matchedBy: string;
  /** when the report arrived */
  at: string;
  reportId: string;
}

// ---------- v4.8: keyword ladders on the Pipeline page (PIPELINE_FEATURE_SPEC.md) ----------

/** Planning: nothing written yet · Writing: pages written, none live · Climbing: pages live, main keyword not top 3 ·
 *  Won: main keyword top 3 for 4 checks · Paused / Queued: by the settings · Stuck: no live page improved for 8 weeks ·
 *  Needs you: pages waiting to be published for 7+ days (or the pile-up guard stopped the writing) */
// CR23-L (client report 2026-11-23, techand.ai): `no_pages_left` = not won, nothing planned / gated / writing / waiting, and at least one page
// left out (stopped by our check, set aside, failed): the ladder cannot climb further on its own plan; its page shows the ways forward
/** `fell` (rank protection, CONTRACTS C10.2): display only, derived from the head's state row; never stored in seo_ladder_settings */
export type LadderStatus = 'planning' | 'writing' | 'climbing' | 'won' | 'paused' | 'queued' | 'stuck' | 'needs_you' | 'no_pages_left' | 'fell';
export type LadderMode = 'auto' | 'manual';
export type PlanType = 'direct' | 'short' | 'full';
/** planned · writing (run in progress) · waiting (written, not published) · published · gated (main page waiting for support) ·
 *  set_aside (R16: the keyword rule refused this planned page, a competitor's brand, a government portal or an off-topic search -
 *  so the Monday runs skip it and nothing is written for it; the engine marks the row `set_aside` with the reason) */
// LADDER PACKAGE (2026-11-09): `stopped` = an AVOID / clearly-low verdict (rule 4), nothing is written unless the client chooses "Write it anyway";
// `failed` = a rung whose page run stopped without a result, closed by the app's watcher (rule 5); `merged` = a section of another page of the ladder
export type LadderPageState = 'planned' | 'writing' | 'waiting' | 'published' | 'gated' | 'set_aside' | 'stopped' | 'failed' | 'merged';

export interface LadderPage {
  keyword: string;
  /** 1-3 supporting rungs, 4 = the main page */
  rung: number;
  pageNo: number;
  pageType: string;
  state: LadderPageState;
  /** the planned path / URL from the ladder plan */
  targetUrl: string;
  /** where it is live (content log or ladder row), '' when not published */
  publishedUrl: string;
  /** latest Google position: null = never checked, 0 = not in the top 50 */
  position: number | null;
  previousPosition: number | null;
  bestPosition: number | null;
  history: RankPoint[];
  /** when it was written (content log), null when not yet */
  writtenAt: string | null;
  publishedAt: string | null;
  /** the app run / report that wrote it, when the app knows it */
  runId: string | null;
  reportId: string | null;
  /** search volume / difficulty from the ladder plan report, when the app received it */
  volume: number | null;
  kd: number | null;
  supporting: string[];
  /** R111: written, but the draft did not pass the quality check: finished by hand in the draft (never "I published it" as it is, never a re-run) */
  needsFix?: boolean;
  qaReasons?: string[];
  /** LADDER PACKAGE (2026-11-09): what the page does at its address (a new page / improves your page) and why, in plain words */
  action?: 'new' | 'improve';
  /** CR23 (PLAN.md D1): the page this rung's Write now improves ('' for a new page), the server guarantee's own plan */
  existingPageUrl?: string;
  why?: string;
  /** the buyer's stage of the search: problem | solution | compare | hire | info ('' on rows from before) */
  stage?: string;
  /** stopped / failed / merged / set aside (CR23-L): the reason, in the client's words */
  reason?: string;
  /** prod 2026-11-10: a live page's own Search Console figures (every search and place, last 28 days), shown when Google reports no single
   *  search for it (rare searches are left out of the per-search rows); null when Search Console has not measured it */
  gsc?: PageSearchConsole | null;
  /** prod 2026-11-11: the results page of the latest check of this keyword (its top 10 kept as proof, the phone reading); null when never read */
  serp?: SerpReading | null;
  /** RP fix-app2 (REVIEW_SEO H1): Search Console's own figure for this search (rank-move.ts googleFigureOf, the engine's RPT.gscOf), which
   *  the confirmed-drop rule takes on every screen; absent when Search Console has no row for it (or from an older server) */
  google?: import('./rank-move').DropGoogleFigure | null;
}

/** prod 2026-11-10: one page's Search Console figures over 28 days, every search and place together (its own address and the address it
 *  moved to or from are added up). */
export interface PageSearchConsole {
  impressions: number;
  clicks: number;
  /** average position over those impressions (null when it was not shown) */
  position: number | null;
  measuredAt: string;
  /** the addresses added up */
  urls: string[];
}

/** LADDER PACKAGE (2026-11-09, rule 3): the market a ladder is measured in */
export interface LadderMarketInfo {
  country: string;
  iso: string;
  /** the website's own market ('' when unknown) */
  siteCountry: string;
  /** one plain sentence when the ladder is measured outside the website's market ('' otherwise) */
  note: string;
}

export interface LadderOverlap {
  ladderId: string;
  head: string;
  /** keywords of this ladder that overlap keywords of the other one */
  keywords: string[];
}

export interface LadderCard {
  id: string;
  head: string;
  country: string;
  startDate: string;
  /** null for ladders planned before v4.8 */
  planType: PlanType | null;
  mode: LadderMode;
  /** 1 = written first */
  priority: number;
  status: LadderStatus;
  /** one plain-language line about the status */
  statusText: string;
  /** review S1 (2026-11-12): the ladder is archived (its card status reads `paused`): no Pause / Resume is offered, the server refuses both */
  archived?: boolean;
  /** CR23-L: `leftOut` = pages stopped by our check, set aside or failed (never written; absent on cards from before) */
  counts: { total: number; published: number; waiting: number; writing: number; planned: number; leftOut?: number };
  headPosition: number | null;
  /** positive = moved up since the previous check; RANK PROTECTION C1.3: null for a fall that is not a confirmed drop (see headChangeNote) */
  headChange: number | null;
  /** RANK PROTECTION C1.3: a fall seen in one reading only (or within normal movement), in plain words; absent otherwise */
  headChangeNote?: string;
  headSeries: RankPoint[];
  top10: number;
  top3: number;
  /** CR23-L: `add_pages` = nothing is left to write while pages were left out: the ladder page shows the ways forward */
  next: { kind: 'write' | 'publish' | 'approve' | 'check' | 'wait' | 'none' | 'add_pages'; text: string; at: string | null };
  /** expected months from the plan, e.g. "9-12", '' when unknown */
  months: string;
  /** credits (app/docs/CREDITS.md): about how many credits a month, at the platform's credit rate */
  monthlyCredits: number;
  overlaps: LadderOverlap[];
  /** prod 2026-11-10: how the main keyword's position is checked (the place, the device, the date) and, when Search Console tells another
   *  story, both in one sentence ('' before any check) */
  headNote?: string;
}

export interface LadderTimelineEvent {
  at: string;
  kind: 'planned' | 'written' | 'published' | 'top10' | 'top3' | 'drop' | 'next';
  text: string;
  /** a coming event (next Mondays) */
  future: boolean;
  keyword?: string;
  /** published: the weekly site report found the page live by itself (nobody reported it) */
  detected?: boolean;
}

export interface LadderDetail extends LadderCard {
  pages: LadderPage[];
  timeline: LadderTimelineEvent[];
  /** clicks / impressions of the ladder's published pages (Search Console, by page URL) */
  traffic: {
    points: { periodEnd: string; clicks: number; impressions: number }[];
    clicks28d: number;
    impressions28d: number;
    /** prod 2026-11-10: where the 28-day totals come from: Google's per-search rows, the pages' own figures (every search and place, used
     *  when Google reports no single search for a page), or both */
    basis?: 'queries' | 'pages' | 'mixed';
  };
  reports: Report[];
  /** about how many credits this ladder has used so far (its runs, its pages, its rank checks) */
  creditsSoFar: number;
  expectedVisitsTop3: number | null;
  /** G12: the events marked on this ladder's charts, its pages going live, audit fixes, Google updates, data breaks */
  annotations: ChartAnnotation[];
  /** G12: what each of this ladder's page changes did, against the site's other pages */
  changeTests: PageChangeTest[];
  /** G29: where the positions, the traffic and the expected visits come from */
  lineage: Lineage[];
  /** LADDER PACKAGE (2026-11-09): the market this ladder is measured in (null when its rows carry no country) */
  market?: LadderMarketInfo | null;
  /** CR23-L: what the client can do when the ladder has no pages left (or is stuck); absent otherwise */
  waysForward?: LadderWaysForward | null;
  /** rank protection (2026-12-15, CONTRACTS C10.1): the keyword states of this ladder's searches; only on a website where rank protection is on */
  rank_states?: import('./rank-decisions').RankStateView[];
}

/** CR23-L (client report 2026-11-23): one page of a ladder that was left out, and why, in plain words */
export interface LadderLeftOutPage {
  keyword: string;
  kind: 'stopped' | 'set_aside' | 'failed';
  reason: string;
}

/** CR23-L: a search that could become a new supporting page of the ladder (already checked: not a search of another page of the website,
 *  not refused by the keyword rule), with the address it would get */
export interface LadderCandidate {
  keyword: string;
  /** where it comes from: your keyword research, or the ladder's own plan */
  source: 'research' | 'plan';
  volume: number | null;
  kd: number | null;
  /** the buyer's stage: problem | solution | compare | hire | info */
  stage: string;
  /** what the page does: a new page, or improves a page you have */
  action: 'new' | 'improve';
  url: string;
  why: string;
}

/** CR23-L: the ways forward of a ladder with no pages left (PLAN D7): add supporting pages, improve the main page now, plan it again from
 *  keyword research (the old ladder is archived when the new plan is saved), stop here (archive) */
export interface LadderWaysForward {
  leftOut: LadderLeftOutPage[];
  candidates: LadderCandidate[];
  /** why there are no candidates, or where they come from ('' when nothing to say) */
  candidatesNote: string;
  /** the live main page, when it can be improved now (null when it is not live, or was improved in the last 4 weeks) */
  improveMain: { keyword: string; url: string; position: number | null; pageType: string } | null;
  /** the main page was published or improved recently: the date, so the panel says to give Google time ('' when not) */
  mainChangedAt: string;
  /** plan it again: the main keyword and its market (the run costs a ladder plan; the panel quotes it) */
  replan: { keyword: string; country: string } | null;
  /** CR23-R2: a new plan of this ladder is being made (the run's id): this ladder stays as it is until that plan is saved, then it is archived */
  replanRunId?: string;
  /** the weekly rank check's own proposal for a stuck ladder (G32), when it made one */
  proposal: { headline: string; reason: string; options: { action: string; title: string; detail: string }[] } | null;
}

export interface NeedsYouItem {
  id: string;
  /** keyword-first: `keyword` (choose your first / next keyword), `proposal` (a keyword we propose or announced), `recheck` (a queued
   * ladder whose keyword fell when it became active), `level` (the autopilot level: dropped after rejections, or a nudge to raise it);
   * P1: `profile` (the author profile and the business facts the first page waits for, or that first page ready to write) */
  kind: 'publish' | 'approve' | 'overlap' | 'duplicate' | 'failed' | 'connection' | 'pileup' | 'keyword' | 'proposal' | 'recheck' | 'level' | 'profile'
    /** AI-FOCUS (2026-10-27): the AI question panel and the keywords the client works on disagree, or a ladder has no room in the panel */
    | 'ai_panel'
    /** H3 (2026-10-28): a written page has questions only the client can answer (ranked; the page is publishable without them) */
    | 'questions'
    /** site tasks (2026-10-28, app/docs/SITE_TASKS.md): a step on the client's own website we check ourselves (IndexNow file, robots.txt, a redirect) */
    | 'site_task'
    /** W0-D (2026-10-29): a page held for the client's OK before writing (the verdict scored the keyword under 50, or the website already has a page for it) */
    | 'hold'
    /** KI (2026-11-08, A1): keyword intelligence on an On website: choose your competitors, quick wins found (ids `ki:competitors`, `ki:quick-wins`) */
    | 'ki'
    /** CR23-L (2026-11-23): a keyword ladder has no pages left to write while pages were left out: its ways forward */
    | 'ladder_pages'
    /** rank protection (2026-12-15, CONTRACTS C9.4): a search that had ranked fell (confirmed); the client chooses what we do */
    | 'rank_fall'
    /** Clicks to win (2026-12-27, app/docs/CLICK_RATE.md S9): title options wait for a choice; an approved title is not on the page yet */
    | 'click_approve' | 'click_publish';
  severity: 'warning' | 'info';
  title: string;
  detail: string;
  /** one button: a page of the website, a tool (with prefill), a run, or a ladder */
  action: { label: string; page?: string; mode?: import('./constants').ModeId; prefill?: Record<string, unknown>; runId?: string; ladderId?: string; /** G2: the page's report (to send it to the CMS) */ reportId?: string } | null;
  ladderId?: string;
  /** approve items: the page the "Write it" dialog starts (with its ladder fields) */
  writeNow?: QueueItem;
  /** site_task and click_publish items: this website's own values for the item's guide (the IndexNow key, the old address and its redirect, the
   *  approved title and description) */
  guideVars?: Record<string, string>;
}

export interface ThisWeekItem {
  at: string;
  automation: import('./constants').AutomationId;
  title: string;
  /** what it touches, e.g. "2 ladders, 18 pages" or "'accredited service provider...' for ladder 'e invoicing in uae'" */
  detail: string;
  running: boolean;
}

export interface PipelineSummary {
  publishedThisMonth: number;
  /** ladder pages and main keywords in the top 10 */
  top10: number;
  /** clicks of all ladder pages, last 28 days */
  clicks28d: number;
  /** credits (app/docs/CREDITS.md): the credits the company used this calendar month (autopilot + on-demand) */
  creditsUsedThisMonth: number;
}

export interface SiteAutomation {
  /** keyword-first (§5.5): 1 only my keywords, 2 my keywords and keep my pages healthy (default), 3 full autopilot. The server always
   * sets it (the `_site` row's autopilot_level, empty = 2). */
  autopilotLevel?: import('./cycles').AutopilotLevel;
  /** default for new ladders */
  defaultMode: LadderMode;
  /** stored for older screens; it decides nothing any more (keyword-first R-K3: what runs on its own is the autopilot level) */
  opportunities: LadderMode;
  /** stored for older screens; it decides nothing any more (keyword proposals follow the autopilot level) */
  autoStartLadders: boolean;
  maxActiveLadders: number;
  /** pile-up guard: no new pages while this many are written but not published */
  maxWaiting: number;
}
