import {
  NO_RERUN_NEEDED,
  confirmedDropOf,
  googleFigureOf,
  ONE_READING_NOT_FOUND,
  READ_METHOD_NOTE,
  readMethodChanged,
  calendarDaysSince,
  estimateRunCost,
  DEFAULT_AUTOPILOT_LEVEL,
  DEFAULT_PLATFORM_SETTINGS,
  formatCredits,
  isWon,
  keywordTokens,
  lastCheck,
  LADDER_SITE_ROW,
  ladderOverlaps,
  ladderStatus,
  MODES,
  MONITOR_COSTS,
  normKeyword,
  rungReason,
  rungPagePlan,
  WRITABLE_RUNG,
  LRU,
  COUNTRIES,
  countedPositions,
  countedReadings,
  indexImprovementsOf,
  markBeforePublish,
  n8nSiteId,
  pageSearchConsole,
  rankCheckNote,
  type SitePageRow,
  type LadderMarketInfo,
  splitList,
  type ContentLogRow,
  type DetectedPage,
  type LadderCard,
  type LadderDetail,
  type LadderMode,
  type LadderPage,
  type LadderPageState,
  type LadderRow,
  type LadderSettingsRow,
  type LadderStatus,
  type LadderTimelineEvent,
  type NeedsYouItem,
  type PlanType,
  type QueryRow,
  type QueueItem,
  type RankHistoryRow,
  type RankPoint,
  type Report,
  type SiteAutomation,
  rankHoldDecidedOf,
  rankHeadRowOf,
  rankWaitOf,
} from '@seo/shared';
import { and, desc, eq, gte, inArray, or, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import type { OrgRow, SiteRow } from '../db/schema';
import { rows as n8nRows } from '../n8n/client';
import { rankSeries, serpReading } from './data';
import { NOT_KI_TRIAL_RUN } from './ki';
import { cachedCalibration } from './engineCost';
import { actionFromApiBody } from './recommendations';
import { filesFor, toReport } from './runs';
import { quoteCredits } from './billing';
import { customerError } from '../lib/customerError';
import { PAGE_IN_FLIGHT_HOURS } from '@seo/shared';
import { creditsOfUsd } from './admin/settings';

// Keyword ladders on the Pipeline page (PIPELINE_FEATURE_SPEC.md §4, §6, §8): one card per ladder and its detail (the climb,
// timeline, results), built from the n8n Data Tables of the website (seo_ladders, seo_rank_history, seo_content_log,
// seo_query_history, seo_ladder_settings) and what the app itself knows (ladder-plan and page reports, the runs it started).
//
// Page states (LadderPageState):
// - published: the content log has the page's address (the publish check), or the ladder row says published;
// - writing: a run of the app for the keyword is going, or the page started less than 3 hours ago (content log row, or the ladder
//   row marked "writing" by the ladder run itself) and no page has arrived since, the app's own runs expire after 3 hours;
// - waiting: started longer ago, or its page arrived: written, not published. A page whose latest run failed and never arrived is
//   planned again (it was not written; the failed run shows under Needs you);
// - gated: the main page of a Short / Full ladder while fewer than half of its supporting pages are live and the main keyword is not
//   in the top 30 (§6.2), as the Content Cadence holds it back (Cadence_Plan.js, since Phase 2); MAIN_PAGE_GATE turns the rule off;
// - planned: the rest.
// Ladders without a seo_ladder_settings row take the website's default mode (the '_site' row, else Auto) and are active, in
// start-date order; beyond the website's limit of active Auto ladders they are Queued, the same rules as Cadence_Plan.js. What the
// Monday runs write (the dated pages, Queued, the pile-up guard, Manual ladders' next pages) comes from the cadence mirror
// (cadence.ts) through LadderSchedule; without it (older callers, tests) the same rules run on the page states here.

export const MAIN_PAGE_GATE = true;
/** about one DataForSEO live SERP check per keyword per week */
export const LADDER_COSTS = { rankCheckEach: 0.015 };
export const SITE_ROW = LADDER_SITE_ROW;
/** keyword-first (2026-10-19): the autopilot level decides what is written on its own (default 2); `opportunities` and `autoStartLadders`
 *  are kept for older screens and decide nothing (a stored `auto` reads as "suggest", R-K3). */
export const SITE_DEFAULTS: SiteAutomation = { autopilotLevel: DEFAULT_AUTOPILOT_LEVEL, defaultMode: 'auto', opportunities: 'auto', autoStartLadders: false, maxActiveLadders: 2, maxWaiting: 3 };
// S1-05: a page run may be on its way this long (a writing slot, then the run itself)
const WRITING_WINDOW_MS = PAGE_IN_FLIGHT_HOURS * 3600_000;
const ACTIVE_RUN = ['submitting', 'accepted', 'running'];

const norm = normKeyword;
const n = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const s = (v: unknown): string => (v == null ? '' : String(v));
const round2 = (x: number) => Math.round(x * 100) / 100;
const plural = (k: number, one: string, many = one + 's') => `${k} ${k === 1 ? one : many}`;
const q = (k: string) => `"${k}"`;
const isoOk = (v: unknown): v is string => typeof v === 'string' && v !== '' && !Number.isNaN(Date.parse(v));
/** host-agnostic page address: no protocol, no www., no query, no trailing slash */
export const urlKey = (u: string) =>
  s(u)
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
const shortUrl = (u: string) => s(u).replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');

function group<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    m.set(k, [...(m.get(k) ?? []), x]);
  }
  return m;
}

// ---------------- inputs ----------------

/** A ladder-plan report the app received: what the plan knew about each keyword. */
export interface PlanInfo {
  reportId: string;
  runId: string | null;
  ladderId: string;
  head: string;
  receivedAt: string;
  planType: PlanType | null;
  /** the plan's expected months ("4-8"), '' before v4.8 */
  months: string;
  expectedVisitsTop3: number | null;
  keywords: { keyword: string; volume: number | null; kd: number | null }[];
}

/** A page the app received (stage content, with the article). */
export interface PageReport {
  reportId: string;
  runId: string | null;
  keyword: string;
  ladderId: string;
  receivedAt: string;
}

/** A run of the website started in the app. */
export interface SiteRun {
  id: string;
  mode: string;
  status: string;
  title: string;
  error: string | null;
  keyword: string;
  /** input.ladder.id of a ladder page */
  ladderId: string;
  costUsd: number;
  createdAt: string;
  /** W06-B: the engine's request id, which the content-log row the app opened for a page run carries (a failed run's row is no page) */
  requestId?: string | null;
  /** client report 2026-11-16 (issue 1): the AI question a page run carried (its target id and question), '' / absent when none */
  aiTargetId?: string;
  aiQuestion?: string;
}

export interface LadderSources {
  ladders: LadderRow[];
  history: RankHistoryRow[];
  logs: ContentLogRow[];
  queries: QueryRow[];
  settings: LadderSettingsRow[];
  plans: PlanInfo[];
  pageReports: PageReport[];
  runs: SiteRun[];
  /** pages the weekly site report found live by itself (Phase 4 `detected_published`), newest first */
  detected?: DetectedPage[];
  /** LADDER PACKAGE (2026-11-09): the website's own market (its country in the app), to say when a ladder is measured elsewhere */
  siteCountry?: string;
  /** prod 2026-11-10: the page inventory's own Search Console figures per page (seo_pages: every search and place, 28 days) */
  sitePages?: Pick<SitePageRow, 'url' | 'impressions' | 'clicks' | 'position' | 'measured_at'>[];
  /** prod 2026-11-10: pages whose improved version is live at another address (seo_index_pages `improved_to`), so a page and the address
   *  it moved to are read together */
  indexMoves?: { url: string; to: string }[];
  /** CR23 (PLAN.md D1): the page inventory (seo_pages), so a rung's page plan (improve which page, or a new page) is the server's guarantee's
   *  own (shared/src/page-plan.ts); absent = the plan reads the ladder rows and the content log only */
  inventory?: SitePageRow[];
  /** RANK PROTECTION A2 (C10.2): the website's keyword states, only when rank protection is on (a fallen main keyword shows `fell`) */
  rankStates?: Record<string, unknown>[] | null;
  /** the ladders whose Look after is on (rank protection on only) */
  rankLookAfter?: ReadonlySet<string> | null;
  /** the client's decisions on those states (seo_rank_decisions): an answered fall no longer holds the ladder's pages */
  rankDecisions?: Record<string, unknown>[] | null;
}

/** What the schedules do next (the Pipeline's automations and the Content Cadence mirror, cadence.ts). */
export interface LadderSchedule {
  /** the pages the Content Cadence writes on its coming runs, in order, each with its run */
  dated: { item: QueueItem; at: string }[];
  /** the next Content Cadence runs (UTC ISO); empty when it is off */
  cadenceRuns: string[];
  /** the next rank check; null when the rank tracker is off */
  rankNextAt: string | null;
  /** the coming run as n8n plans it (cadence mirror) */
  plan?: SchedulePlan;
  /** the latest content_cadence report (last 8 days, nothing published since) said the pile-up guard held */
  lastRunPileup?: { at: string; waiting: number; max: number } | null;
  /**
   * D11 (pre-launch run 2026-10-21): why the weekly run writes nothing on its own right now, in the engine's words (READINESS_REASON:
   * the author profile or the business facts are missing). The card said "Next page: X, after the posts ahead of it" while no post was
   * ahead and the page was held for the profile.
   */
  held?: string | null;
}

export interface SchedulePlan {
  /** Auto ladders beyond the website's limit of active ladders */
  queued: string[];
  /** each Manual ladder's next page (written only with the person's OK) */
  awaitingApproval: QueueItem[];
  /** each ladder's next page the cadence may write (direct plans: the main page first; the gated main page left out) */
  nextOf: Map<string, QueueItem>;
  /** the pile-up guard holds for the coming run (weekly posts on) */
  pileup: boolean;
  /** pages written and not published, as the guard counts them */
  waitingPublish: number;
  maxWaiting: number;
}

export interface WaitingPage {
  keyword: string;
  ladderId: string | null;
  head: string;
  writtenAt: string | null;
  days: number;
  /**
   * R111 (2026-10-16): the draft's last quality round failed (`seo_content_log.status = 'not_ready'`). It still waits, it counts
   * toward the pile-up guard, labelled "needs a fix", but it is never offered for publishing: the customer fixes it and runs it again.
   */
  needsFix?: boolean;
  /** the quality check's reasons (`qa_reasons`, '; '-joined in the row), when the engine recorded them */
  reasons?: string[];
}

/**
 * R111: the content-log row that stands for a page right now, the newest one not yet published, and whether its draft failed the
 * quality check. Old rows only ever say `written` / `started`, so they read exactly as before.
 */
export function draftQa(logs: ContentLogRow[]): { needsFix: boolean; reasons: string[] } {
  const newest = [...logs].sort((a, b) => s(b.started_at).localeCompare(s(a.started_at))).find((l) => s(l.status) !== 'published' && !l.published_url);
  if (!newest || s(newest.status).toLowerCase() !== 'not_ready') return { needsFix: false, reasons: [] };
  const raw = (newest as ContentLogRow & { qa_reasons?: unknown }).qa_reasons;
  const reasons = (Array.isArray(raw) ? raw.map(s) : s(raw).split(';')).map((r) => r.trim()).filter(Boolean);
  return { needsFix: true, reasons };
}

/** ""kw" did not pass the quality check (reason; reason)", one line per draft, for Needs you and the pile-up note. */
export const fixLine = (w: Pick<WaitingPage, 'keyword' | 'reasons'>): string =>
  `${q(w.keyword)} did not pass the quality check${w.reasons?.length ? ` (${w.reasons.slice(0, 3).join('; ')})` : ''}`;

export interface LadderBuild {
  cards: LadderCard[];
  /** every ladder's detail (without its reports: ladderReports() adds them for the one shown) */
  details: Map<string, LadderDetail>;
  automation: SiteAutomation;
  /** every page of the website written and not published (ladder pages and other posts), oldest first */
  waiting: WaitingPage[];
  /** clicks of all published ladder pages, latest Search Console period */
  clicks28d: number;
  /** ladder pages that improve a page the website already has: `${ladderId}|${keyword}` -> its address */
  existingPages: Map<string, string>;
  /** Manual ladders' next pages (the cadence mirror's; else the first planned page) */
  awaiting: QueueItem[];
  /** the pile-up guard: holds for the coming run, or held on the last run */
  pileup: { waiting: number; max: number; lastRunAt: string | null; now: boolean } | null;
}

// ---------------- settings ----------------

const asMode = (v: unknown, d: LadderMode): LadderMode => {
  const m = s(v).toLowerCase().trim();
  return m === 'auto' || m === 'manual' ? m : d;
};
const asPlan = (v: unknown): PlanType | null => (v === 'direct' || v === 'short' || v === 'full' ? v : null);
/** n8n's rule (Cadence_Plan.js posInt): a whole number >= 1, capped; '' / null / 0 = the default */
const positive = (v: unknown, d: number, max: number) => {
  const x = Number(v);
  return v !== '' && v != null && Number.isFinite(x) && x >= 1 ? Math.min(max, Math.floor(x)) : d;
};

/** The website's automation settings: the '_site' row of seo_ladder_settings, or the defaults. */
export function siteAutomation(settings: LadderSettingsRow[]): SiteAutomation {
  const r = settings.find((x) => x.ladder_id === SITE_ROW);
  if (!r) return { ...SITE_DEFAULTS };
  const lvl = Number(r.autopilot_level);
  return {
    // the engine reads 1, 2 or 3, anything else (empty) as 2 (Cadence_Plan.js levelOf)
    autopilotLevel: lvl === 1 || lvl === 2 || lvl === 3 ? lvl : DEFAULT_AUTOPILOT_LEVEL,
    // the cadence reads 'manual' or else Auto
    defaultMode: asMode(r.mode, SITE_DEFAULTS.defaultMode),
    opportunities: asMode(r.opportunities, SITE_DEFAULTS.opportunities),
    autoStartLadders: r.auto_start === true || s(r.auto_start) === 'true',
    maxActiveLadders: positive(r.max_active, SITE_DEFAULTS.maxActiveLadders, 20),
    maxWaiting: positive(r.max_waiting, SITE_DEFAULTS.maxWaiting, 100),
  };
}

// ---------------- page states ----------------

interface LogState {
  state: LadderPageState;
  writtenAt: string | null;
}

/**
 * W06-B (2026-10-30, docs/page-quality-2026-10-29/WAVE05.md 3.2, K4 first try): a page run that FAILED wrote no page. Its content-log row
 * is `failed` once the engine's failure path or the app (releaseFailedPages) has marked it; a `started` row whose request id belongs to a
 * run the app knows failed is the same thing, read before it was marked (a run that failed before this deploy, or a mark that did not
 * land). Neither is "a page already written" nor a page waiting to be published.
 */
export function failedPageRow(l: Pick<ContentLogRow, 'status' | 'request_id'>, failedRequests?: ReadonlySet<string>): boolean {
  if (l.status === 'failed') return true;
  return l.status === 'started' && !!failedRequests && failedRequests.has(String(l.request_id ?? ''));
}

/** W06-B: the request ids of the website's page runs the app saw fail (their opening content-log rows wrote no page). */
export function failedPageRequests(runs: Pick<SiteRun, 'mode' | 'status' | 'requestId'>[]): Set<string> {
  return new Set(runs.filter((r) => r.mode === 'keyword' && r.status === 'failed' && r.requestId).map((r) => String(r.requestId)));
}

/**
 * Prod 2026-11-05 (devaicon.com "privacy policy"): ONE rule for "this content-log row stands for no page", read by every app path that
 * counts pages written and not published (the Pipeline's waiting pages and its "Publish N written page" item, the ladder cards, the
 * pile-up warning, "already written"): a row of a run that failed or finished without a page (`failed`, W06-B and the AVOID close of
 * 2026-11-03) and a keyword held for the client's OK (`held`, W05-B; it has its own Needs-you item). The engine's count
 * (v5/code/_waiting.js WAITS) agrees: only `written` / `not_ready` wait. A `not_ready` draft is a written page and still waits.
 */
export function noPageRow(l: Pick<ContentLogRow, 'status' | 'request_id'> & { started_at?: string }, failedRequests?: ReadonlySet<string>, now: number = Date.now()): boolean {
  return l.status === 'held' || failedPageRow(l, failedRequests) || unfinishedPageRow(l, now);
}

/**
 * Prod review 2026-11-12 (S1-05): a page run cancelled at its time limit, or cut off by a crash, leaves its opening content-log row at
 * `started` (the engine marks nothing; three such rows held a client's autopilot behind the pile-up limit). A `started` row older than
 * PAGE_IN_FLIGHT_HOURS did not finish: no page, shown as "did not finish". A younger one is still being written (not waiting to be published).
 */
export function unfinishedPageRow(l: { status?: string; started_at?: string }, now: number = Date.now()): boolean {
  if (l.status !== 'started') return false;
  const t = Date.parse(String(l.started_at || ''));
  return !Number.isFinite(t) || now - t >= WRITING_WINDOW_MS;
}

/** State of a page from its content-log rows (newest first), reports and app runs. */
function logState(allLogs: ContentLogRow[], reports: PageReport[], runs: SiteRun[], now: number): LogState | null {
  const active = runs.find((r) => ACTIVE_RUN.includes(r.status) && now - Date.parse(r.createdAt) < 12 * 3600_000);
  if (active) return { state: 'writing', writtenAt: null };
  const latestRun = runs[0];
  if (latestRun?.status === 'failed') {
    const after = Date.parse(latestRun.createdAt);
    const arrived = reports.some((r) => Date.parse(r.receivedAt) >= after);
    const retried = allLogs.some((l) => Date.parse(l.started_at) > after + 10 * 60_000);
    if (!arrived && !retried) return { state: 'planned', writtenAt: null };
  }
  // rows that stand for no page are not a written page; when they are all the keyword has, no page exists: it is planned again
  const logs = allLogs.filter((l) => !noPageRow(l, failedPageRequests(runs), now));
  if (!logs.length && allLogs.length) return { state: 'planned', writtenAt: null };
  const log = logs.find((l) => l.status !== 'published' && !l.published_url);
  if (!log) return null;
  const started = s(log.started_at);
  const arrived = reports.find((r) => r.receivedAt >= started);
  if (!arrived && isoOk(started) && now - Date.parse(started) < WRITING_WINDOW_MS) return { state: 'writing', writtenAt: null };
  return { state: 'waiting', writtenAt: isoOk(started) ? started : (arrived?.receivedAt ?? null) };
}

// ---------------- build ----------------

interface Built {
  id: string;
  head: string;
  rows: LadderRow[];
  settings: LadderSettingsRow | undefined;
  mode: LadderMode;
  planType: PlanType | null;
  plan: PlanInfo | null;
  pages: LadderPage[];
  /** the main keyword's readings that count (checks that worked, taken while its page was live) */
  headHistory: RankPoint[];
  /** every check that worked, those from before the page went live marked (the chart) */
  headChart: RankPoint[];
}

/** LADDER PACKAGE (2026-11-09, rule 3): the market a ladder is measured in, and one sentence when it is not the website's own (pure; tested) */
const countryOfMarket = (v: string) => { const x = String(v || '').trim(); return COUNTRIES.find((c) => c.name.toLowerCase() === x.toLowerCase() || c.iso === x.toUpperCase() || String(c.code) === x); };
export function ladderMarketInfo(country: string, siteCountry: string, head: string): LadderMarketInfo | null {
  if (!country) return null;
  const c = countryOfMarket(country);
  const site = countryOfMarket(siteCountry);
  const named = LRU.market({ keyword: head, site_iso: site?.iso ?? '', request_iso: c?.iso ?? '' });
  const note = site && c && site.iso !== c.iso
    ? named.source === 'keyword' && named.iso === c.iso
      ? `Measured in ${c.name}: "${head}" names ${named.named.join(', ')}, which is not your website's market (${site.name}).`
      : `Measured in ${c.name}, not in your website's market (${site.name}). Re-plan it in ${named.country} or keep it as it is.`
    : '';
  return { country: c?.name ?? country, iso: c?.iso ?? '', siteCountry: site?.name ?? siteCountry, note };
}


export function buildLadders(src: LadderSources, sched: LadderSchedule, opts: { now?: number; gate?: boolean; pageCredits?: number | null; timeZone?: string } = {}): LadderBuild {
  const now = opts.now ?? Date.now();
  // LT TR-H2 (launch test 2026-12-01): a draft's age in calendar days of the website's time zone ("written today" for a 28 Nov draft on 29 Nov in Asia/Karachi)
  const writtenDays = (iso: string | null | undefined) => calendarDaysSince(iso, now, opts.timeZone || undefined);
  const gate = opts.gate ?? MAIN_PAGE_GATE;
  const automation = siteAutomation(src.settings);
  const settingsOf = new Map(src.settings.filter((r) => r.ladder_id && r.ladder_id !== SITE_ROW).map((r) => [r.ladder_id, r]));

  const groups = group(
    src.ladders.filter((r) => r.ladder_id && r.keyword),
    (r) => r.ladder_id,
  );
  const hist = group(src.history, (h) => `${h.ladder_id}|${s(h.keyword).toLowerCase()}`);
  const byNewest = <T>(get: (x: T) => string) => (a: T, b: T) => get(b).localeCompare(get(a));
  const logsBy = group([...src.logs].sort(byNewest((l) => s(l.started_at))), (l) => norm(l.keyword));
  const reportsBy = group([...src.pageReports].sort(byNewest((r) => r.receivedAt)), (r) => norm(r.keyword));
  const runsBy = group(
    src.runs.filter((r) => r.mode === 'keyword').sort(byNewest((r) => r.createdAt)),
    (r) => norm(r.keyword),
  );
  const plans = [...src.plans].sort(byNewest((p) => p.receivedAt));
  // a page the weekly site report found live: published from then on, even before n8n's own rows say so
  const detectedOf = (id: string, k: string) => (src.detected ?? []).find((d) => norm(d.keyword) === k && (!d.ladderId || d.ladderId === id)) ?? null;
  const foundLive = new Set<string>();
  // search volume / difficulty are properties of the keyword: any plan of the website knows them (the ladder's own plan first)
  const metricsOf = (id: string) => {
    const m = new Map<string, { volume: number | null; kd: number | null }>();
    for (const p of [...plans.filter((x) => x.ladderId === id), ...plans.filter((x) => x.ladderId !== id)])
      for (const k of p.keywords) if (!m.has(norm(k.keyword))) m.set(norm(k.keyword), { volume: k.volume, kd: k.kd });
    return m;
  };

  // ---- priority: the settings' priority, then the oldest ladder first (as the cadence orders them) ----
  const startOf = (id: string) =>
    groups
      .get(id)!
      .map((r) => s(r.start_date))
      .filter(Boolean)
      .sort()[0] || s(settingsOf.get(id)?.created_at);
  const prio = (id: string) => (n(settingsOf.get(id)?.priority) > 0 ? n(settingsOf.get(id)?.priority) : Infinity);
  const order = [...groups.keys()].sort((a, b) => prio(a) - prio(b) || startOf(a).localeCompare(startOf(b)) || a.localeCompare(b));

  // ---- pages ----
  const existingPages = new Map<string, string>();
  const planSrc = { ladders: src.ladders, logs: src.logs, pages: src.inventory ?? [], market: s(src.siteCountry), domain: s(src.ladders[0]?.domain), now };
  const planOf = (r: LadderRow) => {
    try {
      return rungPagePlan(r, planSrc);
    } catch {
      return null;
    }
  };
  const built: Built[] = order.map((id) => {
    const rows = groups
      .get(id)!
      .slice()
      .sort((a, b) => n(a.rung) - n(b.rung) || n(a.page_no) - n(b.page_no));
    const head = s(rows[0].head_keyword) || s(rows.find((r) => n(r.rung) === 4)?.keyword);
    const st = settingsOf.get(id);
    const plan = plans.find((p) => p.ladderId === id) ?? null;
    const metrics = metricsOf(id);
    const pages = rows.map((r): LadderPage => {
      const k = norm(r.keyword);
      const logs = logsBy.get(k) ?? [];
      const reports = reportsBy.get(k) ?? [];
      const runs = runsBy.get(k) ?? [];
      const report = reports.find((x) => x.ladderId === id) ?? reports[0] ?? null;
      const pub = logs.find((l) => l.published_url || l.status === 'published');
      const status = s(r.status) || 'planned';
      const kwRows = hist.get(`${id}|${s(r.keyword).toLowerCase()}`) ?? [];
      const series = rankSeries(kwRows);
      // CR23 (PLAN.md D1): what this rung's Write now does (improve which page, or a new page), the one rule the run's server guarantee
      // applies; only for a rung a person can start (a page being written or live is shown as it is)
      const plan = WRITABLE_RUNG.has(s(r.status)) ? planOf(r) : null;
      if (plan?.action === 'improve' && plan.existingPageUrl) existingPages.set(`${id}|${k}`, plan.existingPageUrl);
      let state: LadderPageState = 'planned';
      let writtenAt: string | null = null;
      let publishedAt: string | null = null;
      let publishedUrl = '';
      // R34 (A14): the engine marks a rung whose page the site already has `live (existing page)` with that page in `covered_by`:
      // it is a live page, not a plan, so it shows as published with that URL
      const coveredLive = /^live \(existing page\)/i.test(status) ? s(r.covered_by) : '';
      if (status === 'published' || pub || coveredLive) {
        state = 'published';
        publishedUrl = s(pub?.published_url) || (status === 'published' ? s(r.target_url) : coveredLive);
        const at = pub?.published_at;
        publishedAt = isoOk(at) ? at : null;
        const started = logs.map((l) => s(l.started_at)).filter(isoOk).sort()[0];
        writtenAt = started ?? report?.receivedAt ?? null;
      } else if (status === 'stopped' || status === 'failed' || status === 'merged') {
        // LADDER PACKAGE (2026-11-09): stopped (an AVOID / clearly-low verdict: nothing is written unless the client chooses "Write it anyway"),
        // failed (its page run stopped without a result, closed by the watcher: the next rung goes on) or merged (a section of another page)
        state = status;
      } else if (status === 'set_aside') {
        // R16 (2026-10-13): the keyword rule refused this planned page (a competitor's brand, a government portal, an off-topic
        // search). n8n wrote `set_aside` on the row with the reason in its weekly note, and the Monday runs skip it, so the app
        // must not show it as a page that is coming, and must not offer "Write now" for it.
        state = 'set_aside';
      } else {
        const fromLog = logState(logs, reports, runs, now);
        if (fromLog) ({ state, writtenAt } = fromLog);
        else if (status === 'writing' || status === 'written' || status === 'not_ready') {   // A-20 (F-A1): the engine moves the row on when the page run ends
          // marked by the ladder run's own first pages (no content-log row): written with the plan
          const start = s(r.start_date);
          if (isoOk(start) && now - Date.parse(start) < WRITING_WINDOW_MS && !report) state = 'writing';
          else {
            state = 'waiting';
            writtenAt = isoOk(start) ? start : (report?.receivedAt ?? null);
          }
        }
      }
      const det = detectedOf(id, k);
      if (det) {
        foundLive.add(`${id}|${k}`);
        if (state !== 'published') {
          state = 'published';
          publishedUrl = det.url;
          publishedAt = det.at;
        } else {
          publishedUrl ||= det.url;
          publishedAt ??= det.at;
        }
      }
      // prod 2026-11-10 (devaicon.com): a check taken before the page went live stays in its chart, marked, and never counts in its position.
      // RP fix-app4 (C1.3 (c)): "before the page went live" is before its FIRST publish (the engine's Tracker_Report reads the earliest
      // content-log published_at of the search, this ladder's or unassigned rows): a later refresh or re-publish of the same page never turns
      // the checks taken while it was live into "before it existed"
      const firstPublishedAt = logs
        .filter((l) => (!s(l.ladder_id) || s(l.ladder_id) === id) && isoOk(s(l.published_at)))
        .map((l) => s(l.published_at))
        .sort()[0];
      const history = state === 'published' ? markBeforePublish(series.history, firstPublishedAt ?? publishedAt) : series.history;
      const counted = countedPositions(history);
      const run = runs.find((x) => x.status !== 'failed');
      const m = metrics.get(k);
      return {
        keyword: s(r.keyword),
        rung: n(r.rung),
        pageNo: n(r.page_no),
        pageType: s(r.page_type),
        state,
        targetUrl: s(r.target_url),
        // LADDER PACKAGE (2026-11-09): what the page does at its address and why, its buyer's stage, the reason of a stopped / failed / merged rung
        ...((rr) => ({ action: plan ? plan.action : rr.state === 'improve' ? ('improve' as const) : rr.state === 'new' ? ('new' as const) : (r.page_exists === true || s(r.page_exists) === 'true') ? ('improve' as const) : ('new' as const),
          // CR23: the page the Write now improves, sent by the climb's buttons (the panel's "Improves an existing page" and the run say the same)
          existingPageUrl: plan?.action === 'improve' ? plan.existingPageUrl : '',
          why: plan && (plan.source !== 'ladder' || !s((r as LadderRow & { target_why?: unknown }).target_why)) ? plan.why || rr.why : s((r as LadderRow & { target_why?: unknown }).target_why) || rr.why,
          stage: s((r as LadderRow & { stage?: unknown }).stage),
          // CR23-L: a set-aside rung shows its own reason too (the 11-10 repair set two aside for another reason than the keyword rule); the
          // repair's promise "it is re-planned from keyword research" is dropped (no code did it: the ladder's ways forward do)
          ...(['stopped', 'failed', 'merged', 'set_aside'].includes(rr.state) ? { reason: leftOutReason(rr.why) } : {}) }))(rungReason(r as unknown as Record<string, unknown>)),
        publishedUrl,
        position: counted.latest,
        previousPosition: counted.previous,
        bestPosition: counted.best,
        history,
        // prod 2026-11-11 (devaicon.com): what Google showed in the latest check (top 10, the phone reading), so a client can compare it with their own search
        serp: kwRows.length ? serpReading(kwRows) : null,
        writtenAt,
        publishedAt,
        runId: state === 'planned' ? null : (report?.runId ?? run?.id ?? null),
        reportId: state === 'planned' ? null : (report?.reportId ?? null),
        volume: m?.volume ?? null,
        kd: m?.kd ?? null,
        supporting: splitList(r.supporting),
        // R111 (2026-10-16): a draft whose last QA round failed is a page to fix and run again, never one to report as published
        ...(state === 'waiting' ? ((q) => (q.needsFix ? { needsFix: true, qaReasons: q.reasons } : {}))(draftQa(logs)) : {}),
      };
    });
    const planType = asPlan(st?.plan_type) ?? plan?.planType ?? null;
    const headPage = pages.find((p) => norm(p.keyword) === norm(head)) ?? pages.find((p) => p.rung === 4);
    const headChart = (headPage?.history ?? rankSeries(hist.get(`${id}|${head.toLowerCase()}`) ?? []).history).filter((p) => p.position >= 0);
    const headHistory = countedReadings(headChart);
    // the main page waits for support in Short / Full ladders (§6.2)
    const main = pages.find((p) => p.rung === 4 && p.state === 'planned');
    if (gate && main && planType !== 'direct') {
      // review M4 (LADDER PACKAGE): stopped / failed / set-aside rungs are no support; a merged rung is live as its page (as the engine counts)
      const support = pages.filter((p) => p.rung !== 4 && p.state !== 'stopped' && p.state !== 'failed' && p.state !== 'set_aside');
      const live = support.filter((p) => p.state === 'published' || p.state === 'merged').length;
      const headPos = headHistory[headHistory.length - 1]?.position ?? 0;
      if (live < support.length / 2 && !(headPos > 0 && headPos <= 30)) main.state = 'gated';
    }
    return { id, head, rows, settings: st, mode: asMode(st?.mode, automation.defaultMode), planType, plan, pages, headHistory, headChart };
  });

  // ---- pages written and not published, ladder pages and other posts (drafts older than 180 days drop out) ----
  const ladderKw = new Set(built.flatMap((b) => b.pages.map((p) => norm(p.keyword))));
  const waiting: WaitingPage[] = [];
  const seenWaiting = new Set<string>();
  // a keyword planned in two ladders is one page (the ladder with the higher priority shows it)
  for (const b of built)
    for (const p of b.pages)
      if (p.state === 'waiting' && !seenWaiting.has(norm(p.keyword))) {
        seenWaiting.add(norm(p.keyword));
        const qa = draftQa(logsBy.get(norm(p.keyword)) ?? []);
        waiting.push({ keyword: p.keyword, ladderId: b.id, head: b.head, writtenAt: p.writtenAt, days: writtenDays(p.writtenAt), ...(qa.needsFix ? { needsFix: true, reasons: qa.reasons } : {}) });
      }
  for (const [k, logs] of logsBy) {
    if (!k || ladderKw.has(k) || logs.some((l) => l.published_url || l.status === 'published') || (src.detected ?? []).some((d) => norm(d.keyword) === k)) continue;
    const st = logState(logs, reportsBy.get(k) ?? [], runsBy.get(k) ?? [], now);
    if (st?.state === 'waiting' && now - Date.parse(st.writtenAt ?? '') < 180 * 864e5)
      waiting.push({ keyword: s(logs[0].keyword), ladderId: null, head: '', writtenAt: st.writtenAt, days: writtenDays(st.writtenAt), ...((qa) => (qa.needsFix ? { needsFix: true, reasons: qa.reasons } : {}))(draftQa(logs)) });
  }
  waiting.sort((a, b) => b.days - a.days);

  // ---- focus: at most maxActiveLadders Auto ladders with pages left to write; the next ones wait as Queued (§6.3) ----
  const plan = sched.plan;
  const queued = new Set<string>(plan?.queued ?? []);
  if (!plan) {
    let free = automation.maxActiveLadders;
    for (const b of built) {
      const st = s(b.settings?.status);
      const candidate = b.mode === 'auto' && (!st || st === 'active' || st === 'queued') && !isWon(b.headHistory) && b.pages.some((p) => p.state === 'planned' || p.state === 'gated');
      if (!candidate) continue;
      if (free > 0) free--;
      else queued.add(b.id);
    }
  }
  // ---- the pile-up guard: the cadence mirror's count (n8n's rule), else the pages written and not published ----
  const pileup: LadderBuild['pileup'] = plan
    ? plan.pileup
      ? { waiting: plan.waitingPublish, max: plan.maxWaiting, lastRunAt: sched.lastRunPileup?.at ?? null, now: true }
      : sched.lastRunPileup
        ? { waiting: sched.lastRunPileup.waiting, max: sched.lastRunPileup.max, lastRunAt: sched.lastRunPileup.at, now: false }
        : null
    : automation.maxWaiting > 0 && waiting.length >= automation.maxWaiting
      ? { waiting: waiting.length, max: automation.maxWaiting, lastRunAt: null, now: true }
      : null;

  // ---- traffic: Search Console rows by page address (re-runs store a period again: the newest check counts) ----
  const latestQ = new Map<string, QueryRow>();
  for (const r of src.queries) {
    if (!r.page) continue;
    const k = `${s(r.query).toLowerCase()}|${s(r.period_end)}|${urlKey(r.page)}`;
    const cur = latestQ.get(k);
    if (!cur || s(r.checked_at) > s(cur.checked_at)) latestQ.set(k, r);
  }
  const qByUrl = group([...latestQ.values()], (r) => urlKey(r.page));
  // prod 2026-11-10 (devaicon.com): a page and the address it moved to (or from) are one page here: the engine's index rows, the content
  // log's improvement at another address, and a ladder main page that moved ("moved from <old>:")
  const linked = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    const [x, y] = [urlKey(a), urlKey(b)];
    if (!x || !y || x === y) return;
    for (const [p, q] of [[x, y], [y, x]]) linked.set(p, (linked.get(p) ?? new Set<string>()).add(q));
  };
  for (const m of src.indexMoves ?? []) link(m.url, m.to);
  for (const i of indexImprovementsOf(src.logs)) if (i.to) link(i.url, i.to);
  for (const r of src.ladders) {
    const m = s((r as LadderRow & { target_why?: unknown }).target_why).match(/^moved from (https?:\/\/\S+?):/);
    if (m && r.target_url) link(m[1], s(r.target_url));
  }
  const addressesOf = (...urls: string[]): string[] => {
    const out = new Set<string>();
    for (const u of urls) {
      const k = urlKey(u);
      if (!k) continue;
      out.add(k);
      for (const o of linked.get(k) ?? []) out.add(o);
    }
    return [...out];
  };
  // RP fix-app2 (REVIEW_SEO H1): each page's Search Console figure for its own search (the engine's RPT.gscOf), which the drop rule takes on
  // the card, the timeline and the climb
  for (const b of built)
    for (const p of b.pages) {
      const g = googleFigureOf(src.queries, p.keyword);
      if (g) p.google = g;
    }
  const pageRows = src.sitePages ?? [];
  // a live page Google reports no single search for (rare searches are left out of the per-search rows): its own figures, every search and place
  for (const b of built)
    for (const p of b.pages)
      if (p.state === 'published' && (p.publishedUrl || p.targetUrl)) {
        const keys = addressesOf(p.publishedUrl, p.targetUrl);
        if (!keys.some((k) => (qByUrl.get(k) ?? []).length)) p.gsc = pageSearchConsole(keys, pageRows);
      }
  const traffic = (urls: Set<string>): LadderDetail['traffic'] => {
    const per = new Map<string, { clicks: number; impressions: number }>();
    const fallback: string[] = [];
    let measured = 0;
    for (const u of new Set(addressesOf(...urls))) {
      const qs = qByUrl.get(u) ?? [];
      if (!qs.length) {
        fallback.push(u);
        continue;
      }
      measured++;
      for (const r of qs) {
        const p = per.get(s(r.period_end)) ?? { clicks: 0, impressions: 0 };
        p.clicks += n(r.clicks);
        p.impressions += n(r.impressions);
        per.set(s(r.period_end), p);
      }
    }
    const points = [...per.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([periodEnd, v]) => ({ periodEnd, ...v }));
    const last = points[points.length - 1];
    const own = fallback.length ? pageSearchConsole(fallback, pageRows) : null;
    const basis: LadderDetail['traffic']['basis'] = own && own.urls.length ? (measured ? 'mixed' : 'pages') : 'queries';
    return { points, clicks28d: (last?.clicks ?? 0) + (own?.clicks ?? 0), impressions28d: (last?.impressions ?? 0) + (own?.impressions ?? 0), basis };
  };

  const overlaps = ladderOverlaps(built.map((b) => ({ id: b.id, head: b.head, keywords: b.pages.map((p) => p.keyword) })));

  const cards: LadderCard[] = [];
  const details = new Map<string, LadderDetail>();
  // RANK PROTECTION A2 (C10.2): a ladder whose main keyword fell shows `fell`; while the client has not answered that fall, nothing of it is
  // written (the cadence mirror holds it too, rankHold.ts)
  const headRankOf = (b: { id: string; head: string }) => (src.rankStates?.length ? rankHeadRowOf(src.rankStates, b.id, b.head) : null);
  // review M1: the cadence's rule (Cadence_Plan.js rpDecided): "ask me later" (snooze / remind) is no decision, the ladder keeps waiting
  const rankDecided = (b: { id: string; head: string }) => {
    const r = headRankOf(b);
    return !!r && rankHoldDecidedOf(r, src.rankDecisions ?? []);
  };
  const rankWaitUntil = (b: { id: string; head: string }) => {
    const r = headRankOf(b);
    return r ? (rankWaitOf(r, src.rankDecisions ?? [], now)?.until ?? null) : null;
  };
  const fellHeld = new Set<string>();
  built.forEach((b, i) => {
    const { pages } = b;
    const { status, statusText } = ladderStatus({
      settingsStatus: s(b.settings?.status),
      queued: queued.has(b.id),
      pages,
      headHistory: b.headHistory,
      siteWaiting: pileup?.now ? pileup.waiting : 0,
      maxWaiting: pileup?.now ? pileup.max : 0,
      now,
      // TR28-B (H6): the main keyword's newest check of any kind, so "not checked yet" is said only when it never was
      headLast: lastCheck((pages.find((p) => norm(p.keyword) === norm(b.head)) ?? pages.find((p) => p.rung === 4))?.history ?? b.headChart),
      // LT-TR-B1: the whole history decides why there is no position (noPositionReason), the same rule Rankings and the ladder page read
      headChecks: (pages.find((p) => norm(p.keyword) === norm(b.head)) ?? pages.find((p) => p.rung === 4))?.history ?? null,
      headRank: headRankOf(b),
      headRankDecided: rankDecided(b),
      headRankWaitUntil: rankWaitUntil(b),
      headLookAfter: !!src.rankLookAfter?.has(b.id),
    });
    if (status === 'fell' && !rankDecided(b)) fellHeld.add(b.id);
    const count = (st: LadderPageState) => pages.filter((p) => p.state === st).length;
    const counts = { total: pages.length, published: count('published'), waiting: count('waiting'), writing: count('writing'), planned: count('planned') + count('gated'), ...((k) => (k ? { leftOut: k } : {}))(count('stopped') + count('set_aside') + count('failed')) };
    const valid = b.headHistory;
    const headPosition = valid.length ? valid[valid.length - 1].position : null;
    const headPage = pages.find((p) => norm(p.keyword) === norm(b.head)) ?? pages.find((p) => p.rung === 4);
    const market = ladderMarketInfo(s(b.rows[0].country), s(src.siteCountry), b.head);
    const prev = valid.length > 1 ? valid[valid.length - 2].position : null;
    // 0 = not in the top 50: counts as 51 when the keyword enters or leaves the top 50
    const eff = (p: number) => (p === 0 ? 51 : p);
    const rawChange = headPosition != null && prev != null && (headPosition > 0 || prev > 0) ? eff(prev) - eff(headPosition) : null;
    // RANK PROTECTION C1.3 (2026-12-15): a fall of the main keyword is shown as a change only when it is a confirmed drop (two readings
    // past the line, rank-move.ts confirmedDropOf); otherwise the change is withheld and the note says what was seen (one reading)
    // RP C1.3 (2026-12-16): the newest reading taken another way than the ones before it (read method) is not compared at all, a gain too
    const methodChanged = rawChange != null && readMethodChanged(valid);
    // RP fix-app2 (REVIEW_SEO H1): with Search Console's own figure for the main keyword, as the engine's tracker passes it
    const headDrop = !methodChanged && rawChange != null && rawChange < 0 ? confirmedDropOf(valid, { google: googleFigureOf(src.queries, b.head) }) : null;
    const headChange = methodChanged || (headDrop && !headDrop.drop) ? null : rawChange;
    const headChangeNote = methodChanged ? READ_METHOD_NOTE : headDrop && !headDrop.drop ? headDrop.label || (headPosition === 0 ? ONE_READING_NOT_FOUND : `#${headPosition} in this week's check, within normal movement`) : '';
    const ranked = pages.map((p) => p.position).filter((p): p is number => p != null && p > 0);
    const hasHeadPage = pages.some((p) => norm(p.keyword) === norm(b.head));
    if (!hasHeadPage && headPosition != null && headPosition > 0) ranked.push(headPosition);

    // the Mondays that write one of its pages (the cadence mirror: only Auto ladders that are active, not won, and not while pages pile up)
    // L6: a won ladder whose main keyword fell and was answered stays won for what is written (the engine keeps a won ladder non-writable, C8.3)
    const wonUnder = status === 'fell' && (s(b.settings?.status).toLowerCase() === 'won' || isWon(b.headHistory));
    const shown = status === 'fell' && !fellHeld.has(b.id) ? (wonUnder ? 'won' : 'climbing') : status;
    const writes = b.mode === 'auto' && !['paused', 'queued', 'won'].includes(shown) && !fellHeld.has(b.id) && !pileup?.now;
    const mine = writes
      ? sched.dated.filter((d) => d.item.ladder?.id === b.id && d.at && pages.some((p) => norm(p.keyword) === norm(d.item.keyword) && (p.state === 'planned' || p.state === 'gated')))
      : [];
    const pageNoOf = (kw: string) => pages.find((p) => norm(p.keyword) === norm(kw))?.pageNo ?? 0;
    const approve = plan ? plan.awaitingApproval.find((a) => a.ladder?.id === b.id) : undefined;
    // R111: a draft that failed its quality check waits too, but the next step for it is a fix, never "publish"
    const fixes = pages.filter((p) => p.state === 'waiting' && draftQa(logsBy.get(norm(p.keyword)) ?? []).needsFix).length;
    // TR28-H (L9): an archived ladder is shown as paused, but it can never be resumed: its next step says so, never "until you resume it"
    const next = s(b.settings?.status).toLowerCase() === 'archived' ? ARCHIVED_NEXT : nextStep(shown, b.mode, pages, mine, sched, counts.waiting, { approve, nextPage: plan?.nextOf.get(b.id), planned: !!plan, fixes });
    const kwCount = new Set([b.head, ...pages.map((p) => p.keyword)].map(norm)).size;
    const monthWrites = mine.filter((m) => Date.parse(m.at!) <= now + 28 * 864e5).length;
    // credits (app/docs/CREDITS.md): the month's rank checks and pages at the platform's credit rate
    // TR28-C (M11): a page at what this website's pages typically use (billing.ts siteCreditForecast), the price list only without history
    const pageCredits = opts.pageCredits != null && opts.pageCredits > 0 ? opts.pageCredits : creditsOfUsd(MONITOR_COSTS.blogPostEach);
    const monthlyCredits = Math.round((creditsOfUsd(LADDER_COSTS.rankCheckEach * kwCount * MONITOR_COSTS.weeksPerMonth) + monthWrites * pageCredits) * 100) / 100;
    const mainRow = b.rows.find((r) => n(r.rung) === 4) ?? b.rows[b.rows.length - 1];

    const card: LadderCard = {
      id: b.id,
      head: b.head,
      country: s(b.rows[0].country),
      startDate: s(b.rows[0].start_date),
      planType: b.planType,
      mode: b.mode,
      priority: i + 1,
      status,
      statusText,
      ...(s(b.settings?.status).toLowerCase() === 'archived' ? { archived: true } : {}),
      counts,
      headPosition,
      headChange,
      ...(headChangeNote ? { headChangeNote } : {}),
      // the chart keeps the checks from before the page went live (marked); the position and its change count only the others
      headSeries: b.headChart,
      top10: ranked.filter((p) => p <= 10).length,
      top3: ranked.filter((p) => p <= 3).length,
      next,
      months: s(mainRow?.months) || (b.plan?.months ?? ''),
      monthlyCredits,
      overlaps: overlaps.get(b.id) ?? [],
      headNote: rankCheckNote({
        head: b.head,
        country: market?.country ?? '',
        iso: market?.iso ?? '',
        // LT-TR-B1: every check of the main page (an unreadable one too), so the note says why there is no position as the status does
        history: headPage?.history ?? b.headChart,
        publishedAt: headPage?.state === 'published' ? headPage.publishedAt : null,
        gsc: headPage?.state === 'published' ? (headPage.gsc ?? null) : null,
      }),
    };
    cards.push(card);

    // ---- timeline: what happened, then the coming Mondays ----
    const ev: LadderTimelineEvent[] = [];
    if (isoOk(card.startDate)) ev.push({ at: card.startDate, kind: 'planned', text: `Ladder planned: ${plural(pages.length, 'page')} towards ${q(b.head)}`, future: false });
    for (const p of pages) {
      if (p.writtenAt && p.state !== 'writing') ev.push({ at: p.writtenAt, kind: 'written', text: `${q(p.keyword)} written`, future: false, keyword: p.keyword });
      if (p.publishedAt)
        ev.push(
          foundLive.has(`${b.id}|${norm(p.keyword)}`)
            ? { at: p.publishedAt, kind: 'published', text: `We found ${q(p.keyword)} live${p.publishedUrl ? ` at ${shortUrl(p.publishedUrl)}` : ''}: spotted automatically by the weekly site check`, future: false, keyword: p.keyword, detected: true }
            : { at: p.publishedAt, kind: 'published', text: `${q(p.keyword)} published${p.publishedUrl ? ` at ${shortUrl(p.publishedUrl)}` : ''}`, future: false, keyword: p.keyword },
        );
      const h = p.history.filter((x) => x.position >= 0 && !x.beforePublish);
      const top10 = h.find((x) => x.position > 0 && x.position <= 10);
      const top3 = h.find((x) => x.position > 0 && x.position <= 3);
      if (top10) ev.push({ at: top10.checkedAt, kind: 'top10', text: `${q(p.keyword)} reached the top 10 (#${top10.position})`, future: false, keyword: p.keyword });
      if (top3) ev.push({ at: top3.checkedAt, kind: 'top3', text: `${q(p.keyword)} reached the top 3 (#${top3.position})`, future: false, keyword: p.keyword });
      // RANK PROTECTION C1.3 (2026-12-15): a drop event only where a drop was confirmed (two readings in a row past the line of the reading
      // before them, rank-move.ts confirmedDropOf), dated at the confirming reading; one reading past the line is no event
      // RP fix-app2: Search Console's newest figure for the search (p.google, set below), for the newest check as on the card, and for an
      // earlier check only when its period ended by then (a later figure never rewrites an old event); the rule itself leaves out a figure
      // more than 3 weeks older than the check
      const pg = p.google ?? null;
      const pgFor = (at: string) => (pg && (h[h.length - 1]?.checkedAt === at || String(pg.periodEnd ?? '').slice(0, 10) <= at.slice(0, 10)) ? pg : null);
      let wasDrop = false;
      for (let j = 2; j < h.length; j++) {
        const c = confirmedDropOf(h.slice(0, j + 1), { google: pgFor(h[j].checkedAt) });
        if (c.drop && !wasDrop && c.latestAt === h[j].checkedAt)
          ev.push({ at: h[j].checkedAt, kind: 'drop', text: c.latest === 0 ? `${q(p.keyword)} dropped out of the top 50 (was #${c.baseline}; seen in two checks in a row)` : `${q(p.keyword)} dropped from #${c.baseline} to #${c.latest} (seen in two checks in a row)`, future: false, keyword: p.keyword });
        wasDrop = c.drop;
      }
    }
    for (const m of mine) ev.push({ at: m.at!, kind: 'next', text: `Writes page ${pageNoOf(m.item.keyword)}: ${q(m.item.keyword)}`, future: true, keyword: m.item.keyword });
    if (sched.rankNextAt) ev.push({ at: sched.rankNextAt, kind: 'next', text: `Rank check of ${plural(kwCount, 'keyword')}`, future: true });
    ev.sort((a, c) => a.at.localeCompare(c.at));

    // ---- cost so far: the app's runs for this ladder, the cadence's pages, the rank checks; a plan made outside the app at its list price ----
    const planRuns = new Set(plans.filter((p) => p.ladderId === b.id && p.runId).map((p) => p.runId));
    const appRuns = src.runs.filter((r) => r.status !== 'failed' && (r.ladderId === b.id || planRuns.has(r.id)));
    const keywords = new Set(pages.map((p) => norm(p.keyword)));
    const cadencePages = src.logs.filter((l) => s(l.request_id).startsWith('cad_') && (s(l.ladder_id) === b.id || keywords.has(norm(l.keyword)))).length;
    const checks = src.history.filter((h) => h.ladder_id === b.id).length;
    const creditsSoFar = creditsOfUsd(
      appRuns.reduce((t, r) => t + r.costUsd, 0) +
        (appRuns.some((r) => r.mode === 'ladder') ? 0 : MODES.ladder.costUsd) +
        cadencePages * MONITOR_COSTS.blogPostEach +
        checks * LADDER_COSTS.rankCheckEach,
    );
    const samePlan = b.plan ?? plans.find((p) => norm(p.head) === norm(b.head)) ?? null;
    details.set(b.id, {
      ...card,
      pages,
      timeline: ev,
      traffic: traffic(new Set(pages.filter((p) => p.publishedUrl).map((p) => urlKey(p.publishedUrl)))),
      reports: [],
      creditsSoFar,
      expectedVisitsTop3: samePlan?.expectedVisitsTop3 ?? null,
      // G12 / G29 (2026-10-13): the chart marks, the page-change readings and the lineage are added by ladderDetailData, which holds
      // the content log, the query history and the audits this build does not
      annotations: [],
      changeTests: [],
      lineage: [],
      market,
    });
  });

  const allUrls = new Set(built.flatMap((b) => b.pages.filter((p) => p.publishedUrl).map((p) => urlKey(p.publishedUrl))));
  // Manual ladders' next pages: the mirror's (n8n's order and gate), else each Manual ladder's first planned page
  const awaiting: QueueItem[] = plan
    ? plan.awaitingApproval.filter((a) => {
        const c = cards.find((x) => x.id === a.ladder?.id);
        return c && !['paused', 'queued', 'won'].includes(c.status) && !fellHeld.has(c.id);
      })
    : built.flatMap((b) => {
        const c = cards.find((x) => x.id === b.id)!;
        if (b.mode !== 'manual' || ['paused', 'queued', 'won'].includes(c.status) || fellHeld.has(c.id)) return [];
        const p = b.pages.find((x) => x.state === 'planned');
        const row = p && b.rows.find((r) => norm(r.keyword) === norm(p.keyword));
        if (!p || !row) return [];
        return [
          {
            keyword: p.keyword,
            source: 'ladder' as const,
            why: `Keyword ladder "${b.head}", ${p.rung === 4 ? 'the main page' : `rung ${p.rung}`}: the next planned page towards the main keyword`,
            pageType: p.pageType || 'Service Page',
            existingPageUrl: existingPages.get(`${b.id}|${norm(p.keyword)}`) ?? '',
            ladder: { id: b.id, rung: p.rung, head: s(row.head_keyword) || b.head, pageNo: p.pageNo },
          },
        ];
      });
  return { cards, details, automation, waiting, clicks28d: traffic(allUrls).clicks28d, existingPages, awaiting, pileup };
}

/** R111: "publish 2 pages", "fix 1 page that failed the quality check", or both. */
function waitingForYou(publish: number, fix: number): string {
  const parts = [publish ? `publish ${plural(publish, 'page')}` : '', fix ? `finish ${plural(fix, 'page')} that failed the quality check by hand (each bracket ${fix === 1 ? 'its' : 'their'} report lists)` : ''].filter(Boolean);
  return `Waiting for you: ${parts.join(', and ')}`;
}

/** TR28-H (L9): the next step of an archived ladder (its status line says the same in full: shared ladders.ts ladderState). */
export const ARCHIVED_NEXT: LadderCard['next'] = { kind: 'none', text: 'Archived: no new pages are written; its live pages keep their weekly rank check', at: null };

function nextStep(
  status: LadderStatus,
  mode: LadderMode,
  pages: LadderPage[],
  mine: { item: QueueItem; at: string | null }[],
  sched: LadderSchedule,
  waiting: number,
  m: { approve?: QueueItem; nextPage?: QueueItem; planned: boolean; fixes?: number },
): LadderCard['next'] {
  const fixes = Math.min(waiting, m.fixes ?? 0);
  const waitingText = waitingForYou(waiting - fixes, fixes);
  const pageOf = (kw: string) => pages.find((p) => norm(p.keyword) === norm(kw));
  if (status === 'paused') return { kind: 'wait', text: 'Paused: no new pages until you resume it', at: null };
  if (status === 'queued') return { kind: 'wait', text: 'Queued: it starts when a ladder ahead of it is won, fully written or paused', at: null };
  if (status === 'won') return { kind: 'check', text: 'Won: the rank check keeps an eye on it', at: sched.rankNextAt };
  // RANK PROTECTION A2 (C10.2): the main keyword fell; nothing on this ladder is written until the client chooses on its page
  if (status === 'fell') return { kind: 'wait', text: 'The main keyword fell: choose what to do on this ladder\'s page', at: null };
  if (status === 'needs_you') return { kind: 'publish', text: waiting ? waitingText : 'Waiting for you: publish the waiting pages', at: null };
  // CR23-L (client report 2026-11-23): nothing left to write while pages were left out is never "Every page is written"
  if (status === 'no_pages_left') return { kind: 'add_pages', text: 'Nothing left to write: choose a way forward on this ladder\'s page', at: null };
  const writing = pages.find((p) => p.state === 'writing');
  if (writing) return { kind: 'write', text: `Writing ${q(writing.keyword)} now`, at: null };
  const firstPlanned = pages.find((p) => p.state === 'planned');
  // the page the cadence would write next (the mirror's: Direct plans start with the main page), else the first planned one
  const planned = (m.nextPage && pages.find((p) => p.state === 'planned' && norm(p.keyword) === norm(m.nextPage!.keyword))) || firstPlanned;
  if (mode === 'manual') {
    const ok = m.planned ? (m.approve ? pageOf(m.approve.keyword) ?? null : null) : planned;
    if (ok) return { kind: 'approve', text: `Waiting for your OK to write ${q(ok.keyword)}`, at: null };
  }
  if (mine[0]) return { kind: 'write', text: `Writes page ${pageOf(mine[0].item.keyword)?.pageNo}: ${q(mine[0].item.keyword)}`, at: mine[0].at };
  if (waiting) return { kind: 'publish', text: waitingText, at: null };
  if (planned && sched.held && mode !== 'manual') return { kind: 'wait', text: `Next page: ${q(planned.keyword)}, ${sched.held}`, at: null };
  if (planned)
    return {
      kind: 'write',
      text:
        mode === 'manual'
          ? `Next page: ${q(planned.keyword)}. Manual: use Write now when you want it`
          : sched.cadenceRuns.length
            ? `Next page: ${q(planned.keyword)}, after the posts ahead of it`
            : `Next page: ${q(planned.keyword)}. Weekly posts are off: use Write now`,
      at: null,
    };
  if (pages.some((p) => p.state === 'gated')) return { kind: 'wait', text: 'The main page waits until half of the supporting pages are live', at: null };
  // CR23-L: a stuck ladder whose other pages were left out has nothing to write either: its ways forward, not "every page is written"
  if (pages.some((p) => p.state === 'stopped' || p.state === 'set_aside' || p.state === 'failed')) return { kind: 'add_pages', text: 'Nothing left to write: choose a way forward on this ladder\'s page', at: null };
  if (sched.rankNextAt) return { kind: 'check', text: 'All pages are live: next rank check', at: sched.rankNextAt };
  return { kind: 'none', text: 'All pages are live', at: null };
}

// ---------------- Needs you (the ladders' part) ----------------

/** CR23-L: a left-out rung's reason in the client's words: the repair's promise "it is re-planned from keyword research" is dropped (no code
 *  re-plans a stored ladder; the ladder page's ways forward do). Pure. */
export const leftOutReason = (why: string): string => String(why || '').replace(/[;,.]?\s*it is re-planned from keyword research\.?$/i, '');

/** the same words: "e invoicing in uae" and "UAE e-invoicing" */
const sameSearch = (a: string, b: string) => keywordTokens(a).sort().join(' ') === keywordTokens(b).sort().join(' ');

const KIND_RANK: Record<NeedsYouItem['kind'], number> = { connection: 0, keyword: 1, profile: 1.5, proposal: 2, level: 3, recheck: 4, pileup: 5, publish: 6, failed: 7, duplicate: 8, overlap: 9, approve: 10, ladder_pages: 10.5, ai_panel: 11, questions: 6.5, site_task: 6.8, hold: 5.5, ki: 11.5, rank_fall: 4.5, click_publish: 6.9, click_approve: 10.2 };   // W0-D: a page that waits for the client's OK comes before the pages to publish   // site tasks: a step on the website comes after the pages and their questions   // H3: questions on a written page come after the pages to publish   // AI-FOCUS: the AI panel's decisions come after the pages

/** Most urgent first: warnings, then by kind. */
export function sortNeedsYou(items: NeedsYouItem[]): NeedsYouItem[] {
  return items.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'warning' ? -1 : 1) || KIND_RANK[a.kind] - KIND_RANK[b.kind]);
}

/** Pages to publish (per ladder, oldest first), the pile-up guard, duplicate / overlapping ladders, steps of Manual ladders. */
/** `cs`: the platform's credit settings (the "write it now" quote is in credits); the shipped defaults when the caller has none */
export function ladderNeedsYou(b: LadderBuild, cs: { creditValueUsd: number; markup: number } = DEFAULT_PLATFORM_SETTINGS): NeedsYouItem[] {
  const out: NeedsYouItem[] = [];
  const pile = b.pileup;
  if (pile)
    out.push({
      id: 'pileup',
      kind: 'pileup',
      severity: 'warning',
      title: pile.now
        ? `Weekly pages stopped: ${plural(pile.waiting, 'written page')} waiting for publication`
        : `Last week's pages were skipped: ${plural(pile.waiting, 'written page')} waited for publication`,
      detail:
        (pile.lastRunAt ? 'Last week\'s run wrote nothing for this reason. ' : '') +
        // D5: ladder pages count too, so say which pages they are
        (b.waiting.length ? `Waiting: ${b.waiting.slice(0, 4).map((w) => (w.needsFix ? `${q(w.keyword)} (needs a fix)` : q(w.keyword))).join(', ')}${b.waiting.length > 4 ? ' and more' : ''}. ` : '') +
        `No new page is written while ${pile.max === 1 ? 'a page waits' : `${pile.max} or more pages wait`} to be published (the pile-up guard, your limit). ` +
        (b.waiting.some((w) => w.needsFix)
          ? 'Publish the ready ones, and finish the ones that failed the quality check by hand (fill in or delete each bracket their report lists) and publish them too, to continue: a page can only rank once it is live, and writing more while these wait only adds cost.'
          : 'Publish them to continue: a page can only rank once it is live, and writing more while these wait only adds cost.'),
      action: { label: 'See the pages', page: 'content' },
    });

  // R111: drafts that failed their quality check are never offered for publishing. E-QA (2026-10-21): they are finished BY HAND in the
  // draft (each bracket filled in or deleted), never "run it again": a new run writes and charges a whole new page and throws the edits away
  const fixByLadder = group(b.waiting.filter((w) => w.needsFix), (w) => w.ladderId ?? '');
  for (const [id, list] of fixByLadder) {
    const first = [...list].sort((x, y) => y.days - x.days)[0];
    const page = id ? b.details.get(id)?.pages.find((p) => norm(p.keyword) === norm(first.keyword)) : undefined;
    out.push({
      id: `fix:${id || 'other'}`,
      kind: 'failed',
      severity: 'warning',
      title: id ? `Finish ${plural(list.length, 'page')} of ${q(first.head)} before publishing` : `Finish ${plural(list.length, 'draft')} before publishing`,
      detail: `${list.map(fixLine).join('; ')}. ${list.length === 1 ? 'It is a draft' : 'They are drafts'} to finish by hand: fill in or delete each bracket ${list.length === 1 ? 'its' : 'their'} report lists, then publish ${list.length === 1 ? 'it' : 'them'}. ${NO_RERUN_NEEDED}`,
      // the page's report lists each bracket and what to do with it; without one, the ladder (its page panel opens the report and files)
      action: page?.reportId ? { label: 'See what to edit', reportId: page.reportId } : id ? { label: 'See what to edit', ladderId: id } : { label: 'See what to edit', page: 'content' },
      ...(id ? { ladderId: id } : {}),
    });
  }
  const byLadder = group(b.waiting.filter((w) => !w.needsFix), (w) => w.ladderId ?? '');
  const groups = [...byLadder.entries()].map(([id, list]) => ({ id, list: [...list].sort((x, y) => y.days - x.days) })).sort((x, y) => y.list[0].days - x.list[0].days);
  for (const g of groups) {
    const oldest = g.list[0];
    out.push({
      id: `publish:${g.id || 'other'}`,
      kind: 'publish',
      severity: oldest.days >= 7 ? 'warning' : 'info',
      title: g.id ? `Publish ${plural(g.list.length, 'page')} of ${q(oldest.head)}` : `Publish ${plural(g.list.length, 'written page')}`,
      detail:
        g.list.map((w) => `${q(w.keyword)} (${w.days > 1 ? `waiting ${plural(w.days, 'day')}` : w.days === 1 ? 'written yesterday' : 'written today'})`).join(', ') +
        '. Put each page on your website, then report its address so tracking starts.',
      action: { label: 'I published it', mode: 'published', prefill: { keyword: oldest.keyword } },
      ...(g.id ? { ladderId: g.id } : {}),
    });
  }

  const done = new Set<string>();
  for (const c of b.cards)
    for (const o of c.overlaps) {
      const pair = [c.id, o.ladderId].sort().join('|');
      const other = b.cards.find((x) => x.id === o.ladderId);
      if (done.has(pair) || !other) continue;
      done.add(pair);
      // the one further down the priority list is the one to look at
      const [keep, act] = c.priority <= other.priority ? [c, other] : [other, c];
      if (sameSearch(c.head, other.head))
        out.push({
          id: `duplicate:${pair}`,
          kind: 'duplicate',
          severity: 'warning',
          title: `Two ladders for ${q(keep.head)}`,
          detail: 'Both plan, write and track the same pages: double cost, and pages that compete with each other in Google. Only one of them should stay.',
          action: { label: 'Open the second ladder', ladderId: act.id },
          ladderId: act.id,
        });
      else {
        const back = other.overlaps.find((x) => x.ladderId === c.id)?.keywords ?? [];
        const shared = [...new Set([...o.keywords, ...back])];
        out.push({
          id: `overlap:${pair}`,
          kind: 'overlap',
          severity: 'warning',
          title: `${q(keep.head)} and ${q(act.head)} overlap`,
          detail: `They share searches: ${shared.slice(0, 4).map(q).join(', ')}${shared.length > 4 ? ` and ${shared.length - 4} more` : ''}. Two pages for the same search compete in Google; keep each search in one ladder.`,
          action: { label: 'Open the ladder', ladderId: act.id },
          ladderId: act.id,
        });
      }
    }

  // CR23-L (client report 2026-11-23, techand.ai): a ladder with nothing left to write while pages were left out asks the client for a way forward
  for (const c of b.cards)
    if (c.status === 'no_pages_left' && !c.archived)
      out.push({
        id: `ladder_pages:${c.id}`,
        kind: 'ladder_pages',
        severity: 'info',
        title: `Your ladder for ${q(c.head)} has nothing left to write`,
        detail: c.statusText,
        action: { label: 'See the ways forward', ladderId: c.id },
        ladderId: c.id,
      });

  // Manual ladders: the next page waits for the person's OK (the button opens Write now with the ladder fields)
  for (const a of b.awaiting) {
    const c = b.cards.find((x) => x.id === a.ladder?.id);
    if (!c || !a.ladder) continue;
    const { rung, pageNo } = a.ladder;
    out.push({
      id: `approve:${c.id}`,
      kind: 'approve',
      severity: 'info',
      title: `Next page ready: ${q(a.keyword)}`,
      detail: `Page ${pageNo} of your ladder ${q(c.head)}${rung === 4 ? ' (the main page)' : `, rung ${rung}`}. The ladder is Manual: write it now (about ${formatCredits(quoteCredits(estimateRunCost('keyword', {}, cachedCalibration()), cs))}) or leave it for later.`,   // D-2: the Write now form's own figure, as its quote in credits (app/docs/CREDITS.md)
      action:
        actionFromApiBody(
          {
            mode: 'keyword',
            keyword: a.keyword,
            page_type: a.pageType,
            existing_page_url: a.existingPageUrl,
            ladder_id: c.id,
            ladder_rung: rung,
            ladder_head: a.ladder.head || c.head,
            ladder_page_no: pageNo,
            receive: ['Keyword Report', 'Page Content'],
          },
          'Write it',
        ) ?? null,
      ladderId: c.id,
      writeNow: a,
    });
  }
  return out;
}

// ---------------- what the app knows (its database) ----------------

const numOrNull = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** Plan reports, delivered pages and the app's runs of the website. */
export async function ladderAppSources(org: OrgRow, site: SiteRow): Promise<Pick<LadderSources, 'plans' | 'pageReports' | 'runs' | 'detected' | 'sitePages' | 'indexMoves'>> {
  const R = schema.reports;
  const p = R.payload;
  const [planRows, pageRows, runRows, detectedRows, sitePages, indexMoves] = await Promise.all([
    db
      .select({
        id: R.id,
        runId: R.runId,
        receivedAt: R.receivedAt,
        ladderId: sql<string | null>`${p}->>'ladder_id'`,
        head: sql<string | null>`coalesce(${p}->>'keyword', ${p}->'head'->>'keyword')`,
        planType: sql<string | null>`${p}->>'plan_type'`,
        months: sql<string | null>`${p}->>'months'`,
        visits: sql<string | null>`${p}->'feasibility'->>'expected_visits_top3'`,
        rungs: sql<unknown>`${p}->'rungs'`,
        top: sql<unknown>`${p}->'top_page'`,
      })
      .from(R)
      .where(and(eq(R.orgId, org.id), eq(R.siteId, site.id), eq(R.stage, 'ladder_plan')))
      .orderBy(desc(R.receivedAt))
      .limit(50),
    db
      .select({ id: R.id, runId: R.runId, receivedAt: R.receivedAt, keyword: sql<string | null>`${p}->>'keyword'`, ladderId: sql<string | null>`${p}->>'ladder_id'` })
      .from(R)
      .where(and(eq(R.orgId, org.id), eq(R.siteId, site.id), eq(R.stage, 'content'), sql`${R.summary}->>'hasPage' = 'true'`))
      .orderBy(desc(R.receivedAt))
      .limit(500),
    db
      .select({
        id: schema.runs.id,
        mode: schema.runs.mode,
        status: schema.runs.status,
        title: schema.runs.title,
        error: schema.runs.error,
        requestId: schema.runs.requestId,
        keyword: sql<string | null>`${schema.runs.input}->>'keyword'`,
        ladderId: sql<string | null>`${schema.runs.input}->'ladder'->>'id'`,
        aiTargetId: sql<string | null>`${schema.runs.input}->'aiTarget'->>'targetId'`,
        aiQuestion: sql<string | null>`${schema.runs.input}->'aiTarget'->>'question'`,
        est: schema.runs.estimatedCostUsd,
        act: schema.runs.actualCostUsd,
        createdAt: schema.runs.createdAt,
      })
      .from(schema.runs)
      .where(
        and(
          eq(schema.runs.orgId, org.id),
          eq(schema.runs.siteId, site.id),
          or(inArray(schema.runs.mode, ['keyword', 'ladder']), gte(schema.runs.createdAt, new Date(Date.now() - 7 * 864e5))),
          NOT_KI_TRIAL_RUN,   // FX-A: our team's Trial runs are never on the company's Pipeline or Needs you
        ),
      )
      .orderBy(desc(schema.runs.createdAt))
      .limit(500),
    // Phase 4: weekly site reports that found written pages live on the website (missing before it is deployed)
    db
      .select({ id: R.id, receivedAt: R.receivedAt, detected: sql<unknown>`${p}->'detected_published'` })
      .from(R)
      .where(and(eq(R.orgId, org.id), eq(R.siteId, site.id), eq(R.stage, 'site_tracker'), gte(R.receivedAt, new Date(Date.now() - 180 * 864e5)), sql`jsonb_typeof(${p}->'detected_published') = 'array'`))
      .orderBy(desc(R.receivedAt))
      .limit(30),
    // prod 2026-11-10: the page inventory (the same read as the Pipeline's, shared while in flight) and the engine's moved pages; a failed
    // read is "no figures", never an error of the ladder
    n8nRows<SitePageRow>('pages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(site.domain) }], max: 3000 }).catch(() => [] as SitePageRow[]),
    n8nRows<{ url?: unknown; improved_to?: unknown; domain?: unknown }>('indexPages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(site.domain) }, { columnName: 'improved_to', condition: 'neq', value: '' }], max: 500 })
      .then((xs) => xs.filter((x) => !x.domain || String(x.domain).toLowerCase().replace(/^www\./, '') === site.domain.toLowerCase().replace(/^www\./, '')).map((x) => ({ url: s(x.url), to: s(x.improved_to) })).filter((x) => x.url && x.to))
      .catch(() => [] as { url: string; to: string }[]),
  ]);
  type PlanPage = { keyword?: unknown; volume?: unknown; kd?: unknown };
  const plans: PlanInfo[] = planRows.map((r) => {
    const rungPages = (Array.isArray(r.rungs) ? r.rungs : []).flatMap((g) => (Array.isArray((g as { pages?: unknown }).pages) ? ((g as { pages: PlanPage[] }).pages ?? []) : []));
    const top = r.top && typeof r.top === 'object' ? [r.top as PlanPage] : [];
    return {
      reportId: r.id,
      runId: r.runId,
      ladderId: s(r.ladderId),
      head: s(r.head),
      receivedAt: r.receivedAt.toISOString(),
      planType: asPlan(r.planType),
      months: asPlan(r.planType) ? s(r.months) : '',
      expectedVisitsTop3: numOrNull(r.visits),
      keywords: [...rungPages, ...top].filter((x) => x && x.keyword).map((x) => ({ keyword: s(x.keyword), volume: numOrNull(x.volume), kd: numOrNull(x.kd) })),
    };
  });
  return {
    plans,
    sitePages,
    indexMoves,
    detected: detectedRows.flatMap((r) => detectedPages(r.detected, r.receivedAt.toISOString(), r.id)),
    pageReports: pageRows.map((r) => ({ reportId: r.id, runId: r.runId, keyword: s(r.keyword), ladderId: s(r.ladderId), receivedAt: r.receivedAt.toISOString() })),
    runs: runRows.map((r) => ({
      id: r.id,
      mode: r.mode,
      status: r.status,
      title: r.title,
      error: customerError(r.error),
      keyword: s(r.keyword),
      ladderId: s(r.ladderId),
      costUsd: r.act ?? r.est,
      createdAt: r.createdAt.toISOString(),
      requestId: r.requestId,
      ...(r.aiQuestion ? { aiTargetId: s(r.aiTargetId), aiQuestion: s(r.aiQuestion) } : {}),
    })),
  };
}

/** The `detected_published` entries of one site_tracker report (Phase 4): keyword + a web address; anything else is ignored. */
export function detectedPages(v: unknown, at: string, reportId: string): DetectedPage[] {
  const out: DetectedPage[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    if (!x || typeof x !== 'object') continue;
    const d = x as Record<string, unknown>;
    const url = s(d.url).trim();
    const keyword = s(d.keyword).trim();
    if (!keyword || !/^https?:\/\/[^\s/]+/i.test(url)) continue;
    const ladderId = s(d.ladder_id).trim();
    out.push({ keyword, url, ladderId: /^[A-Za-z0-9_-]{1,80}$/.test(ladderId) && ladderId !== SITE_ROW ? ladderId : '', head: s(d.head ?? d.head_keyword).trim(), matchedBy: s(d.matched_by).trim(), at, reportId });
  }
  return out;
}

/** The reports of one ladder: its plan, its weekly rank reports and its pages. */
export async function ladderReports(org: OrgRow, site: SiteRow, ladderId: string, pageReportIds: string[]): Promise<Report[]> {
  const R = schema.reports;
  const ofLadder = and(inArray(R.stage, ['ladder_plan', 'rank_tracker', 'content']), sql`${R.payload}->>'ladder_id' = ${ladderId}`);
  const rows = await db
    .select({ id: R.id, runId: R.runId, siteId: R.siteId, stage: R.stage, status: R.status, title: R.title, summary: R.summary, receivedAt: R.receivedAt, scheduled: R.scheduled })
    .from(R)
    .where(and(eq(R.orgId, org.id), eq(R.siteId, site.id), pageReportIds.length ? or(ofLadder, inArray(R.id, pageReportIds)) : ofLadder))
    .orderBy(desc(R.receivedAt))
    .limit(60);
  const fm = await filesFor(rows.map((r) => r.id));
  return rows.map((r) => toReport(r, fm.get(r.id) ?? [], site.domain));
}

/**
 * TR28-B (tester report 2026-11-28, H6 / M16): every ladder page as the Pipeline reads it (its state, its counted positions, whether its draft
 * needs a fix), for a screen that reads the ladder rows itself. Rankings read the raw row status: a merged, stopped or failed rung showed as
 * "Planned" with "Write page" (a paid page for a search another page already holds), a ladder counted 3 of 4 live where the Pipeline counted
 * 4 of 4, and a main keyword checked only before its page went live showed that check's position. One rule now: buildLadders. Keyed
 * `${ladderId}|${keyword, normalised}`. Pure.
 */
export function ladderPageViews(src: LadderSources, now = Date.now()): Map<string, LadderPage> {
  const b = buildLadders(src, { dated: [], cadenceRuns: [], rankNextAt: null }, { now });
  const out = new Map<string, LadderPage>();
  for (const [id, d] of b.details) for (const p of d.pages) out.set(`${id}|${norm(p.keyword)}`, p);
  return out;
}
