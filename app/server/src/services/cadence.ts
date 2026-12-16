import {
  AUTO_SOURCES,
  contentReadiness,
  cycleNorm,
  READINESS_REASON,
  DEFAULT_AUTOPILOT_LEVEL,
  fitEvidence,
  fitGate,
  fitLearnedBrands,
  fitOwnLabels,
  fitStored,
  fitTokens,
  LADDER_SITE_ROW,
  LRU,
  SP,
  type AiTargetRow,
  type AutopilotLevel,
  type ChosenBy,
  type ContentReadiness,
  type ContentLogRow,
  type FitContext,
  type LadderMode,
  type LadderRow,
  type LadderSettingsRow,
  type PlanType,
  type QueryRow,
  type QueueItem,
  type RankHistoryRow,
  type SitePageRow,
  type SkipRow,
  type TopicSource,
  type TrendRow,
  CADENCE_IN_FLIGHT_HOURS,
} from '@seo/shared';
import { rankHoldOf, rankHoldWhy, type RankHoldCode, type RankHoldInput } from './rankHold';

// The app's mirror of the Content Cadence (n8n/seo-agent/v5/code/Cadence_Plan.js, the source of truth): what one cycle of a website
// writes on its own, what waits for the client's OK, what is refused and why. Pure functions, rule for rule the engine's, so the
// Pipeline ("This week", the ladder cards, Needs you, Coming up) never promises a page the engine would not write. Both suites run
// every case of the shared fixture n8n/seo-agent/harness/fixtures/cadence_levels.json (server/test/cadenceLevels.test.ts here,
// harness KF2 there): a disagreement is a defect on one side.
//
// The rules (SCHEDULING_KEYWORDS_PLAN.md §5.1 / §5.5 / §5.7, the contract app/shared/src/cycles.ts):
// - per ladder (seo_ladder_settings; no row = the website's default mode, else Auto; status active; priority by oldest start date):
//   only Auto ladders with status active / queued that are not won are written; the max_active highest-priority ones that still
//   have planned pages are active, the others wait (queued). Inside a ladder by rung, then page number; a Direct plan writes the
//   main page (rung 4) first; the main page waits until half of its supporting pages are published, or its keyword ranks 1-30.
// - R-K1: a ladder is written only when the client chose its keyword (`chosen_by` client_typed / client_picked / empty = legacy or
//   API); a `system_announced` ladder only at level 3; any other ladder waits for an OK.
// - R-K2: at levels 1 and 2 nothing at all is written until the website has a client-chosen ladder (any status but archived):
//   `waitingForKeyword`. Level 3 needs no ladder.
// - R-K3: what else runs on its own depends on the level (AUTO_SOURCES): 1 ladder pages only; 2 also refreshes of EXISTING pages
//   in topic (decay, striking distance with a page, AI refresh); 3 also new topics. Everything else is a suggestion with its price.
// - R-K4: the fit gate (shared/src/fit-gate.ts, the engine's kit) runs on every non-ladder candidate, at every level; a refusal is
//   listed with its reason and is never suggested. A stored rung the gate refuses is set aside; a ladder whose main keyword is set
//   aside (R87) is paused.
// - `pages_per_week` bounds everything automatic, 0 = nothing; at level 3 the AI page of the week comes on top.
// - R-K7, one cycle one budget: pages a ladder start wrote in the cycle, and pages an earlier run of this cycle's cadence started,
//   count against `pages_per_week`.
// - skips (seo_skips): `skip` (always, or this cycle) -> not written, not suggested; `approve` (this cycle) -> written within the
//   budget, FIRST (earliest approval first; owner 2026-11-16), then the ladder pages and the level's own items. An approval is the client's choice, so it is written
//   even while the website waits for its first keyword (E4, 2026-10-19); skips still win, the budget and the pile-up guard still apply.
// - pile-up guard: max_waiting or more pages written and not published -> nothing is written (`pausedReason: 'pileup'`).
// - D11, one search one page: a candidate a live page already answers is a refresh (ladder) or left out (anything else).
// - P1 (2026-10-20, rehearsal §4 item 1): no page before the author profile and the business facts (shared/src/readiness.ts, the engine's
//   v5/code/_readiness.js): while either is missing, everything the run would write is held (`heldForProfile`, with the reason), an
//   approval waits too (approvedNotWritten reason `profile`), and the first run after both are on file writes it within its budget.

export const CADENCE = {
  maxPerWeek: 3,
  skipRecentDays: 90,
  /** W0-D (page-quality 2026-10-29, owner D1): a keyword a page run held for the client's OK (`seo_content_log.status = 'held'`) is not picked
   *  again for this many days; the cadence takes its next candidate (the engine's Cadence_Plan.js HELD_RECHECK_DAYS) */
  heldRecheckDays: 90,
  strikingMinImpressions: 30,
  strikingMin: 4,
  strikingMax: 20,
  maxActive: 2,
  maxWaiting: 3,
  waitingDays: 120,
  gateHeadPosition: 30,
  wonChecks: 4,
  wonPosition: 3,
  suggestions: 5,
  /** v4.16 (B4-3): refreshes of decaying pages offered in one week (CR26: a page left to settle after a change is SP.settle's, no window here) */
  decayPerWeek: 2,
  /** R-K7: outside a cycle, the pages started in the last 6 days count as this week's */
  cycleWindowDays: 6,
  /** mirrors Cadence_Plan.js `in_flight_hours` (2; 8 when the writing-slot gate of plan P1 ships) */
  inFlightHours: CADENCE_IN_FLIGHT_HOURS,
  /** F-KW: a ladder planned longer ago than this waits for a fresh keyword check before its first page (cycles.ts QUEUED_RECHECK_DAYS) */
  recheckDays: 60,
  cycleDays: 7,
  /** the n8n cadence reports 4 as `upcoming`; the app shows a few more */
  upcoming: 4,
  later: 8,
  /** what a written page is quoted at when no figure is passed (D8, 2026-10-29: its measured cost, shared/src/cost.ts COST_TABLE.content;
   *  was the engine's shipped $0.84) */
  defaultPageUsd: 1.9,
} as const;

const STATUSES = ['active', 'queued', 'paused', 'won', 'stuck', 'archived'] as const;
export type SettingsStatus = (typeof STATUSES)[number];
const LEVELS: AutopilotLevel[] = [1, 2, 3];
/** '' = a ladder started before `chosen_by` existed, or through the public API (the caller is the client) */
const CLIENT_CHOSEN = new Set(['', 'client_typed', 'client_picked']);

const norm = cycleNorm;
const lc = (v: unknown) => String(v == null ? '' : v).toLowerCase().trim();
const num = (v: unknown) => Number(v) || 0;
const ms = (iso: unknown) => {
  const t = Date.parse(String(iso || ''));
  return Number.isFinite(t) ? t : 0;
};
const normD = (x: unknown) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
const jparse = <T>(v: unknown, d: T): T => {
  if (v && typeof v === 'object') return v as T;
  try {
    const o = JSON.parse(String(v ?? '') || 'null');
    return o == null ? d : (o as T);
  } catch {
    return d;
  }
};
const listOf = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : String(v ?? '').split(/[\n,;|]+/)).map((x) => x.trim()).filter(Boolean);
/** n8n's posInt: a whole number >= 1 (capped), else the default ('' and null are "not set") */
export const posInt = (v: unknown, d: number, max: number) => {
  const x = Number(v);
  return v !== '' && v != null && Number.isFinite(x) && x >= 1 ? Math.min(max, Math.floor(x)) : d;
};
/** the website's autopilot level as the engine reads it from the '_site' row: empty or invalid = 2 */
export const levelOf = (row: Pick<LadderSettingsRow, 'autopilot_level'> | null | undefined): AutopilotLevel => {
  const n = Number(row?.autopilot_level);
  return (LEVELS as number[]).includes(n) ? (n as AutopilotLevel) : DEFAULT_AUTOPILOT_LEVEL;
};

// ---- D11: does a live page of the website already answer this search? (SM.matchPage in v5/code/_site_model.js, rule for rule) ----
const PAGE_STOP = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'vs', 'with', 'your', 'our', 'my']);
const S = (v: unknown) => String(v == null ? '' : v).trim();
const tokensOf = (s: unknown) => S(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
const termsOf = (s: unknown) => [...new Set(tokensOf(s).filter((t) => t.length > 1 && !PAGE_STOP.has(t)))];
const SYN: [RegExp, string][] = [
  [/\bd\s?365\b/g, 'dynamics 365'], [/\bdynamics365\b/g, 'dynamics 365'], [/\bf\s?&\s?o\b|\bfno\b/g, 'finance operations'], [/\bunited arab emirates\b/g, 'uae'],
  [/\babu dhabi\b/g, 'abudhabi'], [/\bras al khaimah\b/g, 'rasalkhaimah'], [/\bumm al quwain\b/g, 'ummalquwain'], [/\bal ain\b/g, 'alain'],
];
const EMIRATES = new Set(['dubai', 'abudhabi', 'sharjah', 'ajman', 'fujairah', 'rasalkhaimah', 'rak', 'ummalquwain', 'alain']);
const synNorm = (s: unknown) => {
  let t = S(s).toLowerCase().replace(/&amp;/g, '&');
  for (const [re, to] of SYN) t = t.replace(re, to);
  return t;
};
const stem = (t: string) => (t.length >= 5 ? t.replace(/(ings?|ed|es|(?<!s)s)$/, '').replace(/e$/, '') : t);
const matchTerms = (s: unknown) => [...new Set(termsOf(synNorm(s)).map(stem))];
const covers = (set: string[], t: string) => set.includes(t) || (EMIRATES.has(t) && (set.includes('uae') || set.includes('emirat')));
const shareIn = (want: string[], set: string[]) => (want.length ? want.filter((t) => covers(set, t)).length / want.length : 0);
const hostOf = (u: unknown) => S(u).toLowerCase().match(/^https?:\/\/([^/?#]+)/i)?.[1]?.replace(/:\d+$/, '').replace(/^www\./, '') ?? '';
const pathOf = (u: unknown) => S(u).replace(/^https?:\/\/[^/]*/i, '') || '/';
const LISTING = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:insights|blog|blogs|news|articles|resources|posts|updates|knowledge|learn|library|stories|press|media|case-studies)\/?$|\/(?:category|categories|tag|tags|page|author|topics?)\/[^/]+\/?$/i;
const isListing = (u: unknown) => LISTING.test(pathOf(u).replace(/[?#].*$/, ''));
export const PAGE_MATCH_MIN = 0.75;
export interface PageMatch { url: string; title: string; matchedBy: 'query' | 'slug' | 'title'; score: number }
const queriesOf = (p: SitePageRow): Array<{ query?: unknown; keyword?: unknown; impressions?: unknown }> => {
  const x = jparse<unknown>((p as unknown as { queries?: unknown }).queries ?? p.queries_json, []);
  return Array.isArray(x) ? x : [];
};
/** The page that already answers `keyword`, or null: impressions for the exact query first (a dedicated page before a listing), then 75% of its words in the slug or title. */
export function matchPage(pages: SitePageRow[], keyword: string, prefer?: string): PageMatch | null {
  const want = matchTerms(keyword);
  if (!want.length || !pages.length) return null;
  const key = tokensOf(keyword).join(' ');
  const keyU = (u: string) => hostOf(u) + pathOf(u).replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase();
  const isPref = (u: string) => !!prefer && keyU(u) === keyU(prefer);
  const byQuery: { url: string; title: string; impressions: number }[] = [];
  for (const p of pages) {
    if (!p?.url) continue;
    const q = queriesOf(p).find((x) => tokensOf(typeof x === 'object' && x ? x.query || x.keyword : x).join(' ') === key && (Number((x || {}).impressions) || 0) > 0);
    if (q) byQuery.push({ url: p.url, title: p.title || '', impressions: Number(q.impressions) || 0 });
  }
  byQuery.sort((a, b) => Number(isListing(a.url)) - Number(isListing(b.url)) || b.impressions - a.impressions);
  const qHit = byQuery[0] ?? null;
  if (qHit && !isListing(qHit.url)) return { url: qHit.url, title: qHit.title, matchedBy: 'query', score: 1 };
  let best: PageMatch | null = null;
  for (const p of pages) {
    if (!p?.url || (qHit && isListing(p.url))) continue;
    const slug = matchTerms(pathOf(p.url).replace(/\.[a-z]{2,5}$/i, ''));
    const title = matchTerms(`${p.title || ''} ${p.h1 || ''}`);
    const inSlug = shareIn(want, slug);
    const inTitle = shareIn(want, title);
    const score = Math.max(inSlug, inTitle);
    if (score + 1e-9 >= PAGE_MATCH_MIN && (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && isPref(p.url) && !isPref(best.url))))
      best = { url: p.url, title: p.title || '', matchedBy: inSlug >= inTitle ? 'slug' : 'title', score: Math.round(score * 100) / 100 };
  }
  if (best) return best;
  return qHit ? { url: qHit.url, title: qHit.title, matchedBy: 'query', score: 1 } : null;
}

// ---- the results page the Rank Tracker stored for a keyword (RS.prevReading + RS.serpHosts in v5/code/_rank_serp.js) ----
type RankLike = RankHistoryRow & { snapshot_json?: unknown; competitors_json?: unknown };
const bareHost = (v: unknown) => S(v).toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/^www\./, '');
export function serpHosts(row: RankLike, depth = 10): string[] {
  const snap = jparse<{ unavailable?: boolean; top?: { p?: unknown; u?: unknown }[] } | null>(row.snapshot_json, null);
  const top = (snap && !snap.unavailable && Array.isArray(snap.top) ? snap.top : [])
    .map((e) => ({ p: Number(e?.p) || 0, h: hostOf(S(e?.u)) }))
    .filter((e) => e.p > 0 && e.h)
    .sort((a, b) => a.p - b.p);
  if (top.length) return top.filter((e) => e.p <= depth).map((e) => e.h);
  const c = jparse<{ above?: { p?: unknown; d?: unknown }[] } | null>(row.competitors_json, null);
  return (c && Array.isArray(c.above) ? c.above : [])
    .map((x) => ({ p: Number(x?.p) || 0, h: bareHost(S(x?.d)) }))
    .filter((e) => e.p > 0 && e.p <= depth && e.h)
    .sort((a, b) => a.p - b.p)
    .map((e) => e.h);
}
// SERP-GOTO (2026-11-08, mirror of RS.poisonedSnap / RS.poisonedRow in v5/code/_rank_serp.js): a reading stored while Google's redirect
// links (google.com/goto?url=...) were read as the site is no reading of the page; it is never the baseline, here as in the engine.
const GOOGLE_REDIRECT = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:goto|url|search\/url|aclk)(?=[?\/#]|$)|bing\.com\/ck\/a(?=[?\/#]|$))/i;
export const isSerpRedirect = (u: unknown) => GOOGLE_REDIRECT.test(S(u).trim());
export function poisonedRow(h: RankLike): boolean {
  const snap = jparse<{ top?: { u?: unknown }[] } | null>(h?.snapshot_json, null);
  return !!h && ((!!snap && Array.isArray(snap.top) && snap.top.some((e) => isSerpRedirect(e?.u))) || isSerpRedirect(h.url));
}
export function prevReading(rows: RankLike[], o: { keyword: string; domain: string; before: string; withSnapshot?: boolean }): RankLike | null {
  const kwKey = (k: unknown) => S(k).toLowerCase().replace(/\s+/g, ' ').trim();
  const kw = kwKey(o.keyword), dom = bareHost(o.domain);
  return (
    rows
      .filter(
        (h) =>
          h &&
          S(h.device || 'desktop') !== 'mobile' &&
          kwKey(h.keyword) === kw &&
          (!dom || bareHost(h.domain) === dom) &&
          S(h.checked_at) &&
          S(h.checked_at) < o.before &&
          String(h.position) !== '' &&
          h.position != null &&
          Number(h.position) >= 0 &&
          !poisonedRow(h) &&
          (!o.withSnapshot || !!jparse(h.snapshot_json, null) || !!jparse(h.competitors_json, null)),
      )
      .sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)))[0] ?? null
  );
}

// ---- WAITING.waiting (v5/code/_waiting.js): the pages written and not published ----
const WAITS = new Set(['written', 'not_ready']);
const LADDER_WRITTEN = new Set(['writing', 'written', 'not_ready']);
export function waitingOf(log: ContentLogRow[], ladders: LadderRow[], now: number, days: number = CADENCE.waitingDays) {
  const fresh = (t: unknown) => {
    const v = ms(t);
    return v > 0 && now - v < days * 864e5;
  };
  const publishedKw = new Set(log.filter((l) => S(l.published_url)).map((l) => norm(l.keyword)));
  const writtenOf = (k: string) =>
    log.filter((r) => norm(r.keyword) === k && (WAITS.has(r.status) || r.status === 'published' || S(r.published_url))).sort((a, b) => S(b.started_at).localeCompare(S(a.started_at)))[0] ?? null;
  const fixOf = (l: ContentLogRow | null) => (l && l.status === 'not_ready' ? { needsFix: true, reasons: S(l.qa_reasons).split(/;\s+/).filter(Boolean).slice(0, 3) } : { needsFix: false, reasons: [] as string[] });
  const map = new Map<string, { keyword: string; writtenAt: string; needsFix: boolean; reasons: string[] }>();
  for (const l of log) {
    if (!WAITS.has(l.status) || !fresh(l.started_at)) continue;
    const k = norm(l.keyword);
    if (!k || map.has(k)) continue;
    map.set(k, { keyword: l.keyword, writtenAt: S(l.started_at), ...fixOf(l) });
  }
  for (const l of ladders) {
    if (!LADDER_WRITTEN.has(l.status)) continue;
    const k = norm(l.keyword);
    if (!k || map.has(k) || publishedKw.has(k)) continue;
    const lg = writtenOf(k);
    if (!lg) continue; // R1: no written log row = the page was never written
    const at = S(lg.started_at || l.start_date);
    if (!fresh(at)) continue;
    map.set(k, { keyword: l.keyword, writtenAt: at, ...fixOf(lg) });
  }
  const list = [...map.values()].sort((a, b) => a.writtenAt.localeCompare(b.writtenAt));
  return { list, keys: new Set(map.keys()) };
}

const isTop = (l: LadderRow) => Number(l.rung) === 4;
const byRung = (a: LadderRow, b: LadderRow) => num(a.rung) - num(b.rung) || num(a.page_no) - num(b.page_no);

/** How the cadence is asked: the Cycle Dispatcher's run of one cycle (`cycle`, its preview), an on-demand run, or the old batch. */
export interface CadenceTrigger {
  kind: 'batch' | 'cycle' | 'on_demand';
  /** cyc:<site_id>:<YYYY-MM-DD> */
  cycleKey?: string;
  /** the cycle's due time (ISO): R-K7's budget starts there */
  scheduledFor?: string;
  /** the 48-hour "Coming up" plan: plans exactly what the cycle would write */
  preview?: boolean;
  /** on demand only: write despite the pile-up guard (never in a preview) */
  force?: boolean;
  /** on demand only: the caller's own pages a week */
  pages?: number;
}

/** F-KW: the line a ladder waiting for its fresh keyword check carries (the engine's RECHECK_WHY, word for word) */
export const RECHECK_WHY = `checking this keyword again before writing: it was planned more than ${CADENCE.recheckDays} days ago`;

export interface CadenceInput {
  domain: string;
  /** the engine's site id (site_<domain>), for rows keyed by site_id */
  siteId?: string;
  /** seo_cadence pages per week (0, or the cadence `off`: nothing automatic); null = the website has no cadence row (an on-demand run then writes 1) */
  pagesPerWeek: number | null;
  /** seo_sites.status: a paused website's cycle writes nothing */
  siteStatus?: string;
  /** seo_sites.country: the website's market (review 2026-11-16 L2: an AI question is a ladder main page's search only in this market) */
  country?: string;
  ladders: LadderRow[];
  queries: QueryRow[];
  trends: TrendRow[];
  logs: ContentLogRow[];
  settings: LadderSettingsRow[];
  /** the website's rank checks (every rung; the main keywords decide won / the gate, every reading feeds the fit gate) */
  history: RankHistoryRow[];
  /** the AI growth loop's targets (queued ones are candidates) and the AI pages a month (0 = none, or AI visibility / growth off) */
  aiTargets?: AiTargetRow[];
  aiPagesPerMonth?: number;
  /** the website's page inventory (seo_pages) */
  pages?: SitePageRow[];
  /** CR26 (section 207): Index coverage's rows (seo_index_pages: indexed, last crawl, improved_at) for the settle rule; absent = the 28-day floor alone */
  indexRows?: Record<string, unknown>[];
  /** what the website sells (the site model: what the client declared and what the weekly crawl read) */
  services?: string[];
  /** F-KW: what the CLIENT said they sell ("What do you sell?"), kept apart: only these (and the client's ladders) make a keyword "in topic" at levels 1-2 */
  declaredServices?: string[];
  /** F-KW: the website's main menu pages (seo_sites.nav_pages_json): never rewritten on their own, like the homepage */
  navPages?: { url: string; title?: string }[];
  /** F-KW (R-K7): the content_cadence jobs of earlier cycles (seo_cycle_jobs): when the previous cadence ran */
  cycleJobs?: { site_id?: string; job?: string; cycle_key?: string; due_at?: string; started_at?: string }[];
  /** the competitors it declared (domains) */
  competitors?: string[];
  /** seo_cache ai_brands:<site_id> rows, or the map they hold */
  aiBrands?: Record<string, string> | unknown[];
  /** the client's decisions on the "Coming up" plan (seo_skips) */
  skips?: SkipRow[];
  /** the engine's price of one page (a content run), USD */
  estPageUsd?: number;
  /** P1: the website's readiness for a written page (author profile + business facts, shared/src/readiness.ts). Undefined = not judged
   * (callers that plan what the rules would do once both are on file); the Pipeline and the fixture always pass it. */
  readiness?: ContentReadiness;
  /** AIR (2026-11-06, package P6; the engine's Cadence_Plan.js AIR block): the website's seo_monitors.ai_rank_mode / ai_rank_reserve (empty = off)
   * and the seo_cache rows of kind 'air' (the kill switch `air:kill`, the protect lists `air:protect:<site>`). Nothing changes unless the mode is
   * `on` and the kill switch is off. Undefined = off, exactly today's plan. */
  aiRankMode?: unknown;
  aiRankReserve?: unknown;
  aiRankCache?: { key?: string; value?: unknown }[];
  /** RANK PROTECTION (2026-12-15, C8; the engine's Cadence_Plan.js RANK PROTECTION blocks, rules in rankHold.ts): the website's seo_rank_protect
   * rows, its seo_keyword_state rows (null = could not be read) and seo_rank_decisions rows. Undefined (or no `_site` row) = off, today's plan. */
  rankProtect?: RankHoldInput;
}

/** The website's defaults as the engine reads them from the '_site' row. `opportunities` is reported only: it decides nothing. */
export interface CadenceSiteConfig {
  mode: LadderMode;
  opportunities: LadderMode;
  maxActive: number;
  maxWaiting: number;
  level: AutopilotLevel;
}

export function cadenceSiteConfig(settings: LadderSettingsRow[]): CadenceSiteConfig {
  const r = settings.find((x) => String(x.ladder_id) === LADDER_SITE_ROW);
  return {
    mode: lc(r?.mode) === 'manual' ? 'manual' : 'auto',
    opportunities: lc(r?.opportunities) === 'manual' ? 'manual' : 'auto',
    maxActive: posInt(r?.max_active, CADENCE.maxActive, 20),
    maxWaiting: posInt(r?.max_waiting, CADENCE.maxWaiting, 100),
    level: levelOf(r),
  };
}

export interface CadenceLadder {
  id: string;
  head: string;
  mode: LadderMode;
  status: SettingsStatus;
  planType: PlanType | '';
  /** settings priority (>= 1), null when not set */
  priority: number | null;
  start: string;
  /** who chose its keyword ('' = legacy / API, read as the client) */
  chosenBy: ChosenBy | '';
  /** the main keyword's latest valid check (0 = not in the top 50), null before the first one */
  headPosition: number | null;
  /** LADDER PACKAGE (re-review Low): the address the head's latest readable rank check found ('' = not known) */
  headUrl?: string;
  won: boolean;
  supporting: number;
  published: number;
  gateOpen: boolean;
  /** the gated main page is all that is left to write */
  mainWaiting: boolean;
  /** pages still to write, in writing order (the gated main page included) */
  remaining: QueueItem[];
  /** pages that may be written now (remaining without the gated main page) */
  eligible: QueueItem[];
  /** what the coming run does with it ('not_chosen': an Auto ladder whose keyword the client did not choose, its pages wait for an OK) */
  role: 'active' | 'queued' | 'manual' | 'not_chosen' | 'paused' | 'won' | 'done';
  /** R87: '' or why the ladder is paused, its main keyword is set aside */
  headSetAside: string;
}

/** A candidate as the plan carries it: the shared queue item plus what the engine knows about it. */
export interface CadenceItem extends QueueItem {
  itemKey: string;
  /** true: written in the cycle unless skipped; false: written only after an approval */
  auto: boolean;
  approved?: boolean;
  estUsd: number;
  inTopic?: boolean;
  chosenBy?: ChosenBy | '';
  /** F-KW: the next page of a ladder planned more than 60 days ago, waiting for its fresh keyword check */
  recheck?: boolean;
  /** F-KW: an existing page that is the homepage or a main menu page (never rewritten on its own) */
  mainPage?: boolean;
  /** P1: written once the author profile and the business facts are on file */
  held?: 'profile';
  /** CR17 (F4): a ladder page written as a new page: the address it is written at (in the website's own folder for its kind) */
  plannedUrl?: string;
  /** RANK PROTECTION shadow: what the hold would have done to this item (the engine's rp_would_block); nothing is held */
  rpWouldBlock?: RankHoldCode;
}

export interface CadenceRefusal { keyword: string; source: TopicSource; reason: string; detail: string; note: string; targetId?: string }
export interface CadenceSetAside { ladderId: string; keyword: string; source: TopicSource; reason: string; detail: string; note: string; written: boolean; dropped: boolean }

export interface CadencePlan {
  config: CadenceSiteConfig;
  level: AutopilotLevel;
  trigger: CadenceTrigger['kind'];
  /** R-K2: levels 1 and 2 with no client-chosen ladder: nothing is written */
  waitingForKeyword: boolean;
  /** the pages the run writes, in order (the AI page of the week last) */
  picks: CadenceItem[];
  /** every candidate (ladder pages, approved items, the level's automatic items), each keyword once; picks take the approved ones first */
  candidates: CadenceItem[];
  /** what waits for the client's OK, with its price (max 5, AI first) */
  suggestions: CadenceItem[];
  /** the next page of every Manual (and every not-chosen Auto) ladder, waiting for the client's OK */
  awaitingApproval: CadenceItem[];
  /** a preview only (`trigger.preview`; its `picks` are empty, it starts nothing): what the cycle would write (auto) and the ladder
   * pages waiting for an OK (not auto) */
  items: CadenceItem[];
  /** R-K4: candidates the fit gate refused (never written, never suggested) */
  refused: CadenceRefusal[];
  /** every gate decision: refused candidates and stored rungs set aside (a written one only flagged) */
  setAside: CadenceSetAside[];
  /** item keys the client skipped */
  skipped: { itemKey: string; keyword: string; source: TopicSource; scope: 'always' | 'cycle' }[];
  /** what the client approved for this cycle */
  approvedItems: { keyword: string; source: TopicSource; itemKey: string }[];
  /** approvals not written this cycle, with the reason */
  approvedNotWritten: { keyword: string; source: TopicSource | ''; reason: 'pileup' | 'budget' | 'covered_by_live_page' | 'ambiguous' | 'profile' | 'same_page'; detail?: string }[];
  /** P1: the website's readiness for a written page (null = not judged) */
  readiness: ContentReadiness | null;
  /** P1: the author profile or the business facts are missing, so nothing is written */
  waitingForProfile: boolean;
  /** P1: what this run would have written, held until both are on file (each with the reason in its `why`) */
  heldForProfile: CadenceItem[];
  /** R-K7: this cycle's budget (ladder starts count from `ladderStartWindow`) */
  budget: { pagesPerWeek: number; spent: number; room: number; windowStart: string; ladderStartWindow: string; spentKeywords: { keyword: string; how: string }[] };
  /** F-KW: ladders planned more than 60 days ago, never written, that wait for the app's fresh keyword check (rechecked_at) */
  recheckLadders: { ladderId: string; head: string; plannedAt: string; reason: string }[];
  ladders: CadenceLadder[];
  queued: string[];
  won: string[];
  /** ladders whose gated main page is all that is left */
  waitingForSupport: string[];
  /** CR23-L (client report 2026-11-23, mirror of Cadence_Plan.js `ladders_exhausted`): active ladders with nothing planned or on its way while
   *  pages were left out (stopped, set aside, failed): no page is written for them, and Coming up says so */
  exhausted?: { ladderId: string; head: string; live: number; total: number; leftOut: { keyword: string; kind: 'stopped' | 'set_aside' | 'failed'; reason: string }[] }[];
  pausedReason: '' | 'pileup' | 'site_paused';
  /** distinct keywords written and not published (the pile-up count) */
  waitingPublish: number;
  waitingKeywords: string[];
  /** R111: of those, the drafts whose last quality round failed */
  needsFix: string[];
  /** D11: candidates a live page of the website already answers */
  coveredByLivePages: Array<{ keyword: string; source: QueueItem['source']; url: string }>;
  /** CR23 (D9): refreshes held because the page belongs to another search (they wait as suggestions for a page of their own) */
  ownerHeld?: Array<{ keyword: string; source: QueueItem['source']; url: string; ownerSearch: string }>;
  /** CR26 (section 207, contract C1): refreshes held while their page settles after a change (SP.settle): until when, and why */
  settling?: Array<{ keyword: string; source: QueueItem['source']; url: string; until: string; since: string; changedBy: string; why: string }>;
  /** CR26 final round (REVIEW_VERIFY N4): refreshes held because their page needs a fix first (SP.settle needs_fix: it answered 4xx / 5xx, says
   *  noindex or robots.txt blocks it): never a paid rewrite of a page Google cannot use */
  pageFixes?: Array<{ keyword: string; source: QueueItem['source']; url: string; needsFix: string; why: string }>;
  /** the AI pages of the month */
  aiPages: { perMonth: number; usedThisMonth: number; thisWeek: boolean; onTop: boolean };
  /** AIR (on only; absent for a website that is off or in shadow): the reserved AI ranking page, the topic verdicts the reserved slot honoured,
   * the pages AI answers cite that the plan did not rewrite */
  air?: CadenceAir;
  /** RANK PROTECTION (on / shadow only; absent for a website that is off): what the hold stopped (on), or would have stopped (shadow) */
  rankProtect?: CadenceRankProtect;
  /** the sentence the engine reports when it writes nothing ('' when it writes) */
  reason: string;
  estPageUsd: number;
}

/** RANK PROTECTION (C8): the engine's facts `rank_protect`, camel-cased */
export type CadenceRankProtect =
  | { mode: 'on'; killed: boolean; unread: boolean; held: { keyword: string; source: string; reason: RankHoldCode; search: string; state: string; url: string }[]; laddersHeld: { ladderId: string; keyword: string; state: string; episode: string }[] }
  | { mode: 'shadow'; killed: boolean; unread: boolean; wouldBlock: { keyword: string; source: string; reason: RankHoldCode; search: string; url: string }[] };

export interface CadenceAir {
  mode: 'on';
  reserve: boolean;
  reserved: { keyword: string; source: TopicSource; targetId: string } | null;
  next: { keyword: string; source: TopicSource; targetId: string; why: string } | null;
  queued: number;
  honoured: { keyword: string; targetId: string; reason: string; detail: string }[];
  protected: { keyword: string; source: TopicSource; url: string; until: string; why: string }[];
  /** FX-C RC-2: the AIR targets held because a page of this run already covers them (same search, same page) or a live page answers them */
  held: { keyword: string; targetId: string; reason: 'same search' | 'same page' | 'covered' | 'rank' }[];
  protectUrls: number;
}

type Cand = CadenceItem & { targetId?: string; head?: string; targetUrl?: string; air?: boolean; airHonoured?: string };

// ---- AIR (2026-11-06, package P6): the engine's AIRF rules this mirror needs (v5/code/_ai_rank_flags.js settingsOf / killed / writesSinks) ----
// FX-C RC-6 (the engine's rule): the reserved slot honours only "too broad", and only when the keyword shares a meaningful word with what the
// site sells; "off topic" and every safety refusal refuse. AIR_SVC_STOP is the engine's list word for word.
const AIR_TOPIC_REASONS = new Set(['too broad']);
const AIR_SVC_STOP = new Set(['the', 'and', 'for', 'with', 'what', 'how', 'which', 'are', 'can', 'does', 'your', 'you', 'that', 'this', 'from', 'into', 'best', 'top', 'list', 'guide', 'who', 'near', 'online', 'free', 'cost', 'price', 'prices',
  'company', 'companies', 'service', 'services', 'solution', 'solutions', 'provider', 'providers', 'firm', 'firms', 'agency', 'agencies', 'partner', 'partners', 'consultant', 'consultants', 'consulting', 'consultancy',
  'expert', 'experts', 'specialist', 'specialists', 'software', 'business', 'businesses', 'uae', 'dubai', 'abu', 'dhabi', 'sharjah', 'saudi', 'ksa', 'riyadh', 'jeddah', 'qatar', 'doha', 'oman', 'bahrain', 'kuwait', 'pakistan', 'karachi', 'lahore', 'islamabad', 'india', 'usa', 'london']);
const airFlag = (v: unknown) => v === true || /^(true|1|yes|on)$/i.test(S(v));
const airModeOf = (v: unknown) => {
  const m = S(v).toLowerCase();
  return m === 'shadow' || m === 'on' ? m : 'off';
};
const airKilled = (rows: { key?: string; value?: unknown }[] | undefined) => (rows ?? []).some((r) => r && S(r.key) === 'air:kill' && /^(1|true|on|yes)$/i.test(S(r.value)));

const EMPTY_BUDGET = (pages: number, from: number) => ({ pagesPerWeek: pages, spent: 0, room: pages, windowStart: new Date(from).toISOString(), ladderStartWindow: new Date(from).toISOString(), spentKeywords: [] });
const urlKey = (u: unknown) => S(u).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
/** CR23-F: who holds a page this week (Cadence_Plan.js pageHeld): a page of this plan, an earlier run still writing it, held for the client's OK, or one that changed it */
export interface CadenceHolder {
  kind: 'plan' | 'running' | 'held' | 'earlier' | 'rank';
  /** kind 'rank' (RANK PROTECTION): the rule's code, the earned search and the page it names */
  code?: RankHoldCode;
  search?: string;
  url?: string;
  keyword: string;
  /** the earlier run's start day (YYYY-MM-DD), '' for a page of this plan */
  at: string;
}
/** CR23-F: the hold's reason, word for word the engine's (Cadence_Plan.js holdWhy) */
export function cadenceHoldWhy(url: string, h: CadenceHolder | null): string {
  if (h?.kind === 'rank') return rankHoldWhy({ code: h.code ?? 'rank_unread', search: h.search ?? '', url: h.url ?? '' });
  if (h?.kind === 'running') return `; an earlier page run for "${h.keyword}" is still writing ${url} (started ${h.at}), so it waits`;
  if (h?.kind === 'held') return `; an earlier page run for "${h.keyword}" on ${url} waits for your OK (${h.at}), and a page is changed only once a week, so it waits`;
  if (h?.kind === 'earlier') return `; a page for "${h.keyword}" already changed ${url} on ${h.at}, and a page is changed only once a week, so it waits`;
  return `; another page of this week's plan${h?.keyword ? ` ("${h.keyword}")` : ''} already rewrites ${url}, so it waits`;
}
const MAIN_WHY = '; it is your homepage or a main menu page, so it is only suggested and never rewritten on its own';

/** The Content Cadence's plan for one website at `now` (Cadence_Plan.js for one site). */
export function planCadence(input: CadenceInput, now: number, trigger: CadenceTrigger = { kind: 'cycle' }): CadencePlan {
  const cfg = cadenceSiteConfig(input.settings);
  const level = cfg.level;
  const isCycle = trigger.kind === 'cycle';
  const scoped = trigger.kind !== 'batch';
  const onDemand = trigger.kind === 'on_demand';
  // F-KW: ANY preview is a preview (with or without a cycle), and a preview never forces past the pile-up guard
  const preview = trigger.preview === true;
  const force = onDemand && !preview && trigger.force === true;
  const cycleKey = isCycle ? S(trigger.cycleKey) : '';
  const schedT = isCycle ? ms(trigger.scheduledFor) : 0;
  const windowStart = isCycle && schedT ? schedT : now - CADENCE.cycleWindowDays * 864e5;
  // F-KW: the clock the plan is judged at. A preview runs 48 h before its cycle and shows what the cycle will write THEN: every time
  // window (the AI month, an AI page this week, recent keywords, the decay and refresh windows, the pile-up window, in-flight runs)
  // is read at the cycle's due time; a real run reads the wall clock
  const at = preview && schedT ? schedT : now;
  const atIso = new Date(at).toISOString();
  const estPageUsd = input.estPageUsd && input.estPageUsd > 0 ? Math.round(input.estPageUsd * 10000) / 10000 : CADENCE.defaultPageUsd;
  const siteId = input.siteId || 'site_' + normD(input.domain).replace(/[^a-z0-9]+/g, '-');
  const domain = normD(input.domain);
  // pages a week: the cadence row (0-3; `off` = 0); an on-demand caller may name its own number; no row = 1 on demand, else 0
  const pagesRaw = onDemand && trigger.pages != null ? trigger.pages : input.pagesPerWeek == null ? (onDemand ? 1 : 0) : input.pagesPerWeek;
  const pages = Math.min(CADENCE.maxPerWeek, Math.max(0, Math.floor(Number(pagesRaw) || 0)));
  const nowIso = atIso;
  const base = (over: Partial<CadencePlan>): CadencePlan => ({
    config: cfg, level, trigger: trigger.kind, waitingForKeyword: false, picks: [], candidates: [], suggestions: [], awaitingApproval: [], items: [], refused: [], setAside: [], skipped: [], approvedItems: [], approvedNotWritten: [], recheckLadders: [],
    readiness: input.readiness ?? null, waitingForProfile: !!input.readiness && !input.readiness.ready, heldForProfile: [],
    budget: EMPTY_BUDGET(pages, windowStart), ladders: [], queued: [], won: [], waitingForSupport: [], pausedReason: '', waitingPublish: 0, waitingKeywords: [], needsFix: [], coveredByLivePages: [],
    aiPages: { perMonth: Math.max(0, Math.floor(Number(input.aiPagesPerMonth ?? 0))), usedThisMonth: 0, thisWeek: false, onTop: level === 3 }, reason: '', estPageUsd, ...over,
  });
  // a paused website: the batch leaves it out; a cycle run of it writes nothing and says why
  if (lc(input.siteStatus || 'active') === 'paused' && !onDemand)
    return base({ pausedReason: isCycle ? 'site_paused' : '', reason: isCycle ? 'the website is paused, so its next cycle writes nothing' : '', budget: EMPTY_BUDGET(0, windowStart) });
  // pages_per_week bounds everything automatic: the batch skips a website set to 0; a run for this one website still reports its status
  if (!pages && !scoped) return base({ budget: EMPTY_BUDGET(0, windowStart) });

  const aiQuota = Math.max(0, Math.floor(Number(input.aiPagesPerMonth ?? 0)));
  const slog = input.logs.filter((l) => l && l.keyword && (!l.domain || normD(l.domain) === domain));
  const recent = new Set(slog.filter((l) => l.status === 'published' || at - ms(l.started_at) < CADENCE.skipRecentDays * 864e5).map((l) => norm(l.keyword)));
  // W0-D: a held keyword waits for the client's "Write it anyway" (a run with hold_ack) or the re-check; it is never written on its own
  for (const l of slog) if (l.status === 'held' && at - ms(l.started_at) < CADENCE.heldRecheckDays * 864e5) recent.add(norm(l.keyword));
  const publishedKw = new Set(slog.filter((l) => l.published_url).map((l) => norm(l.keyword)));
  const lrows = input.ladders.filter((l) => l && l.ladder_id && l.keyword).sort(byRung);
  const ladderKw = new Set(lrows.map((l) => norm(l.keyword)));
  for (const l of lrows) if (LADDER_WRITTEN.has(l.status) || l.status === 'published') recent.add(norm(l.keyword));

  // ---- the fit gate's context: the website's own domain, its competitors, the brand names AI uses for other companies, and,
  // protected, the ladder heads and the services ----
  // the site model's services (SM.from): what the client declared first, then what the crawl read
  const declared = [...new Set((input.declaredServices ?? []).map((s) => S(s).slice(0, 80)).filter(Boolean))].slice(0, 30);
  const services = [...new Set([...declared, ...(input.services ?? [])].map((s) => S(s).slice(0, 80)).filter(Boolean))].slice(0, 30);
  const brands = Array.isArray(input.aiBrands) ? fitLearnedBrands((input.aiBrands as unknown[]).filter((r) => S((r as { key?: unknown })?.key) === 'ai_brands:' + siteId)) : input.aiBrands ?? {};
  const fitCtx: FitContext = {
    own_domain: domain,
    brands,
    competitors: [...new Set((input.competitors ?? []).map((c) => bareHost(c)).filter((d) => d && d !== domain))].slice(0, 8),
    protect: [...new Set([...lrows.map((l) => S(l.head_keyword)), ...services].filter(Boolean))],
  };
  // AIR (the engine's AIRF.writesSinks): on and not killed, or nothing changes; the reserve; the protect list (entries past their date dropped)
  const airOn = airModeOf(input.aiRankMode) === 'on' && !airKilled(input.aiRankCache);
  const airReserve = airOn && airFlag(input.aiRankReserve);
  const airProtect = new Map<string, { url: string; until: string; why: string }>();
  if (airOn)
    for (const r of (input.aiRankCache ?? []).filter((x) => x && S(x.key) === 'air:protect:' + siteId)) {
      const v = typeof r.value === 'string' ? jparse<{ urls?: unknown }>(r.value, {}) : ((r.value ?? {}) as { urls?: unknown });
      for (const u of Array.isArray(v?.urls) ? (v.urls as { url?: unknown; until?: unknown; why?: unknown }[]) : []) {
        const k = urlKey(u?.url);
        const until = Date.parse(S(u?.until));
        if (!k || (Number.isFinite(until) && until <= at)) continue;
        airProtect.set(k, { url: S(u?.url), until: S(u?.until), why: S(u?.why).slice(0, 200) });
      }
    }
  const allRanks = (input.history ?? []).filter((r) => r && r.ladder_id && r.keyword) as RankLike[];
  const headRanks = allRanks.filter((r) => Number(r.rung) === 4 || String(r.rung ?? '') === '' || r.rung == null);
  // CR23 (D9 / D11, mirror of Cadence_Plan.js): a page a ladder row holds, or that we published for a search, belongs to that search (SP.ownerOf);
  // a decay / striking / AI refresh for another search waits as a suggestion for a page of its own, with the reason. The same search: words
  // first (the market's own country words ignored), then the stored results pages of the last 30 days (3 of the top 7 shared)
  const marketC = S(input.country);
  const topOf = (v: unknown): unknown[] => {
    try {
      const o = typeof v === 'string' ? JSON.parse(v) : v;
      return o && typeof o === 'object' && Array.isArray((o as { top?: unknown }).top) ? ((o as { top: unknown[] }).top) : [];
    } catch {
      return [];
    }
  };
  const serpsC = SP.serpIndex(
    allRanks.filter((r) => (!r.domain || normD(S(r.domain)) === domain) && !poisonedRow(r)).map((r) => ({ keyword: S(r.keyword), checked_at: S(r.checked_at), top: topOf(r.snapshot_json) as string[] })),
    { since: new Date(at - 30 * 864e5).toISOString() },
  );
  const ownC = { ladders: lrows, logs: slog, market: marketC, serps: serpsC, domain, settings: input.settings }; // an archived ladder owns no page
  const ownerHeld: Array<Cand & { ownerUrl: string; ownerSearch: string; ownerHeld?: boolean }> = [];
  // CR23 fix round (REVIEW_ENGINE H3 / M1, mirror of Cadence_Plan.js): the check knows the item's source (only an AI question may use the
  // question rule); a held item is marked so it is never "covered" by the very page it was held off
  const ownerHold = (o: Cand, mr: ReturnType<typeof SP.mayRefresh>) => ownerHeld.push({ ...o, existingPageUrl: '', ownerHeld: true, ownerUrl: o.existingPageUrl, ownerSearch: mr.owner ? mr.owner.search : '', why: `${o.why}; ${mr.why}` });
  // CR26 (section 207, contract C1, mirror of Cadence_Plan.js): ONE settle rule. A page we published or improved (any keyword, by address; a copy
  // counts as its original; the client's own improvement; a new version written and waiting) is never refreshed on its own for 28 days and until
  // Google crawled it after the change (at most 56). Every refresh source asks SP.settle; what it holds is listed in `settling`. APPROVALS FIRST
  // keeps every hold for an approved item too.
  const settleMemo = new Map<string, ReturnType<typeof SP.settle>>();
  const settling: NonNullable<CadencePlan['settling']> = [];
  const idxSite = (input.indexRows ?? []).filter((r) => r && r.url && (!r.site_id || r.site_id === siteId) && (!r.domain || normD(S(r.domain)) === domain));
  // CR26 final round (REVIEW_VERIFY N6, mirror of Cadence_Plan.js): SP.consolidation (consC below) goes with every settle reading; every
  // settle call runs after it is built
  let consSettle: ReturnType<typeof SP.consolidation> | null = null;
  const settleOf = (u: string) => {
    const k = S(u).toLowerCase();
    if (!settleMemo.has(k)) settleMemo.set(k, SP.settle(u, { logs: slog as unknown as Record<string, unknown>[], ladders: lrows as unknown as Record<string, unknown>[], index_rows: idxSite, now: atIso, consolidation: consSettle }));
    return settleMemo.get(k)!;
  };
  // a new version waiting: SP.settle names the content-log row that holds the page (its keyword and day go in the reason). CR26 fix round (H1):
  // a draft that failed its quality check never holds a page, and a written one holds it at most SETTLE.max_days, so the rule decides
  const settleWhy = (u: string, st: ReturnType<typeof SP.settle>) => {
    const w = st.changed_by === 'refresh_written' ? st.waiting : null;
    if (!w) return st.why;
    return `a new version of ${u} for "${w.keyword}" ${w.status === 'written' ? `was written on ${w.started_at} and waits to be published` : `is being written (started ${w.started_at})`}, so nothing else changes the page before that version is live${w.status === 'written' && st.until ? ` (at most until ${st.until})` : ''}`;
  };
  /** true (and listed) when the item's page is settling (APPROVALS FIRST keeps every hold for an approval too: the engine reports it) */
  // CR26 final round (REVIEW_VERIFY N4, mirror of Cadence_Plan.js): a page Google cannot use as it is (SP.settle needs_fix) is never refreshed:
  // the item is held and listed in `pageFixes`, and comes back once the page is fixed
  const pageFixes: NonNullable<CadencePlan['pageFixes']> = [];
  const settleHold = (o: { keyword: string; source: QueueItem['source']; existingPageUrl: string }) => {
    if (!o.existingPageUrl) return false;
    const st = settleOf(o.existingPageUrl);
    if (st.needs_fix) {
      const had = pageFixes.find((x) => LRU.urlKey(x.url) === LRU.urlKey(o.existingPageUrl));
      if (!had) pageFixes.push({ keyword: o.keyword, source: o.source, url: o.existingPageUrl, needsFix: st.needs_fix, why: st.why });
      else if (!had.keyword && o.keyword) Object.assign(had, { keyword: o.keyword, source: o.source });
      return true;
    }
    if (!st.settling) return false;
    if (!settling.some((x) => norm(x.keyword) === norm(o.keyword) && x.url === o.existingPageUrl)) settling.push({ keyword: o.keyword, source: o.source, url: o.existingPageUrl, until: st.until, since: st.since, changedBy: st.changed_by, why: settleWhy(o.existingPageUrl, st) });
    return true;
  };
  // the ownership check first: an item held off another search's page becomes a page of its own (it rewrites nothing, so it does not wait)
  const pushOwned = (list: Cand[], o: Cand) => {
    const mr = o.existingPageUrl ? SP.mayRefresh(o.existingPageUrl, o.keyword, { ...ownC, market: marketC, source: o.source }) : null;
    if (mr && !mr.ok) ownerHold(o, mr);
    else if (!settleHold(o)) list.push(o);
  };
  const serpFor = (kw: string): string[] => {
    const h = prevReading(allRanks, { keyword: kw, domain, before: nowIso, withSnapshot: true });
    return h && at - ms(h.checked_at) <= 60 * 864e5 ? serpHosts(h, 10) : [];
  };
  const ladderDoms = new Map<string, Set<string>>();
  for (const l of lrows) {
    const d0 = ladderDoms.get(l.ladder_id) ?? new Set<string>();
    for (const h of serpFor(l.keyword)) d0.add(h);
    ladderDoms.set(l.ladder_id, d0);
  }
  const fitOf = new Map<LadderRow, ReturnType<typeof fitStored>>();
  const setAside: CadenceSetAside[] = [];
  for (const l of lrows) {
    const serp = serpFor(l.keyword);
    const g = fitStored(l as unknown as Record<string, unknown>, { ...fitCtx, serp, serp_domains: [...new Set([...serp, ...(ladderDoms.get(l.ladder_id) ?? [])])].filter((h) => normD(h) !== domain) });
    fitOf.set(l, g);
    if (g.flagged) setAside.push({ ladderId: l.ladder_id, keyword: l.keyword, source: 'ladder', reason: g.reason, detail: g.detail, note: g.note, written: g.live, dropped: !g.ok });
  }
  const fitOk = (l: LadderRow) => fitOf.get(l)?.ok ?? true;
  // R-K4: the gate every non-ladder candidate passes; topics = the ladders' heads and kept rungs, and the services
  const topics = [...new Set([...lrows.map((l) => S(l.head_keyword)), ...lrows.filter(fitOk).map((l) => S(l.keyword)), ...services].filter(Boolean))];
  const gateCtx: FitContext = { ...fitCtx, topics: topics.length ? topics : null, topic_label: 'what this website sells and the keywords you chose' };
  const refused: CadenceRefusal[] = [];
  const gateOf = (kw: string) => {
    const serp = serpFor(kw);
    return fitGate(kw, { ...gateCtx, serp, serp_domains: serp.filter((h) => normD(h) !== domain) });
  };
  const refuse = (o: Cand, g: { reason?: string; detail?: string }) => {
    const note = `"${o.keyword}" (${o.source}) is not a search this website should target: ${g.detail} (${g.reason}), so it is not written and not suggested`;
    setAside.push({ ladderId: '', keyword: o.keyword, source: o.source, reason: String(g.reason), detail: String(g.detail), note, written: false, dropped: true });
    refused.push({ keyword: o.keyword, source: o.source, reason: String(g.reason), detail: String(g.detail), note, ...(o.targetId ? { targetId: o.targetId } : {}) });
  };
  const settingOf = new Map(input.settings.filter((r) => r.ladder_id && String(r.ladder_id) !== LADDER_SITE_ROW).map((r) => [String(r.ladder_id), r]));
  // ---- F-KW: who chose each ladder. Its settings row says it; when that is empty (a settings save that failed), the ladder's OWN rows
  // say it (the ladder run writes chosen_by on every row first). Empty on both = a ladder from before the column, read as the client's. ----
  const chooserOf = (id: string): ChosenBy | '' => {
    const sv = lc(settingOf.get(String(id))?.chosen_by);
    if (sv) return sv as ChosenBy;
    return (lrows.filter((l) => String(l.ladder_id) === String(id)).map((l) => lc((l as LadderRow & { chosen_by?: unknown }).chosen_by)).find(Boolean) ?? '') as ChosenBy | '';
  };
  const statusOfL = (id: string): SettingsStatus => {
    const st0 = settingOf.get(String(id));
    return st0 && (STATUSES as readonly string[]).includes(lc(st0.status)) ? (lc(st0.status) as SettingsStatus) : 'active';
  };
  const ladderIds = [...new Set(lrows.map((l) => String(l.ladder_id)))];
  const clientIds = new Set(ladderIds.filter((id) => CLIENT_CHOSEN.has(chooserOf(id)) && statusOfL(id) !== 'archived'));
  const okIds = new Set(ladderIds.filter((id) => {
    const c = chooserOf(id);
    return CLIENT_CHOSEN.has(c) || (c === 'system_announced' && level === 3);
  }));
  // the ladders whose subject may make a page "in topic": chosen, and not paused or archived
  const liveTopic = (id: string) => !['paused', 'archived'].includes(statusOfL(id));
  const ladderTopics = (ids: Set<string>) =>
    lrows.filter((l) => ids.has(String(l.ladder_id)) && liveTopic(String(l.ladder_id))).flatMap((l) => [S(l.head_keyword), ...(isTop(l) || fitOk(l) ? [S(l.keyword)] : [])]);
  const cleanT = (a: string[]) => [...new Set(a.map((x) => S(x)).filter(Boolean))];
  // "in topic" = what the CLIENT chose (their ladders and their declared services); level 3 also what the site sells (the crawl)
  const chosenTopics = cleanT([...ladderTopics(clientIds), ...declared]);
  const fullTopics = cleanT([...chosenTopics, ...ladderTopics(okIds), ...services]);
  const evidenceTopics = level === 3 ? fullTopics : chosenTopics;
  const evidenceOf = (kw: string) => fitEvidence(kw, evidenceTopics, { topic_label: level === 3 ? 'what this website sells and the keywords you chose' : 'the keywords and services you chose' });
  // F-KW: the website's root and its main menu pages are never rewritten on their own, at any level (a suggestion at most)
  const navKeys = new Set((input.navPages ?? []).slice(0, 12).map((p) => urlKey(p?.url)).filter(Boolean));
  const mainPage = (u: unknown) => {
    const k = urlKey(u);
    return !!k && (!/\//.test(k) || navKeys.has(k));
  };
  const markTopic = (o: Cand): Cand => {
    o.inTopic = evidenceOf(o.keyword).verdict === 'in';
    o.mainPage = !!o.existingPageUrl && mainPage(o.existingPageUrl);
    if (o.mainPage) o.why += MAIN_WHY;
    return o;
  };

  // ---- RANK PROTECTION (C8, the engine's rpMode / rpRule / rankHeld; rules in rankHold.ts): on holds, shadow marks, off changes nothing ----
  const rp = rankHoldOf(input.rankProtect, { siteId, domain, market: marketC, ladders: lrows });
  const rpOn = rp.mode === 'on';
  const rpRule = (p: Cand) => rp.rule({ keyword: p.keyword, source: p.source, existingPageUrl: p.existingPageUrl, targetUrl: p.targetUrl, ladderId: p.ladder?.id, approved: p.approved });
  const rankHeldL: { keyword: string; source: string; reason: RankHoldCode; search: string; state: string; url: string }[] = [];
  const rpWould: { keyword: string; source: string; reason: RankHoldCode; search: string; url: string }[] = [];
  // on: the holder for pageHeld (listed in rankProtect.held); shadow: the mark on the item, nothing held
  const rankHeld = (p: Cand): CadenceHolder | null => {
    const h = rpRule(p);
    if (!h) return null;
    if (!rpOn) {
      if (!p.rpWouldBlock) {
        p.rpWouldBlock = h.code;
        rpWould.push({ keyword: p.keyword, source: p.source, reason: h.code, search: h.search, url: h.url });
      }
      return null;
    }
    if (!rankHeldL.some((x) => norm(x.keyword) === norm(p.keyword) && x.source === p.source)) rankHeldL.push({ keyword: p.keyword, source: p.source, reason: h.code, search: h.search, state: h.state, url: h.url });
    return { kind: 'rank', keyword: h.search, at: '', code: h.code, search: h.search, url: h.url };
  };

  // ---- skips and approvals (seo_skips) ----
  const mySkips = (input.skips ?? []).filter((r) => r && r.item_key && r.decision && (!r.site_id || r.site_id === siteId));
  const skipAlways = new Set(mySkips.filter((r) => lc(r.decision) === 'skip' && lc(r.scope) === 'always').map((r) => cycleNorm(r.item_key)));
  const skipCycle = new Set(cycleKey ? mySkips.filter((r) => lc(r.decision) === 'skip' && lc(r.scope) !== 'always' && S(r.cycle_key) === cycleKey).map((r) => cycleNorm(r.item_key)) : []);
  const approveRows = cycleKey ? mySkips.filter((r) => lc(r.decision) === 'approve' && S(r.cycle_key) === cycleKey) : [];
  // F-KW: an approval is for ONE item: the row's source / ladder when the app recorded them; an older keyword-only row only when one item alone has the keyword
  const rowFits = (r: SkipRow, o: Cand) =>
    cycleNorm(r.item_key) === cycleNorm(o.keyword) && (!S(r.source) || lc(r.source) === lc(o.source)) && (!S(r.ladder_id) || S(r.ladder_id) === S(o.ladder?.id));
  const skipped: CadencePlan['skipped'] = [];
  const isSkipped = (kw: string) => skipAlways.has(cycleNorm(kw)) || skipCycle.has(cycleNorm(kw));
  const noteSkip = (kw: string, source: TopicSource) => {
    const k = cycleNorm(kw);
    if (!skipped.some((x) => x.itemKey === k)) skipped.push({ itemKey: k, keyword: kw, source, scope: skipAlways.has(k) ? 'always' : 'cycle' });
  };

  const open = (l: LadderRow) => S(l.status || 'planned') === 'planned' && !recent.has(norm(l.keyword)) && fitOk(l);
  const groups = new Map<string, LadderRow[]>();
  for (const l of lrows) groups.set(l.ladder_id, [...(groups.get(l.ladder_id) ?? []), l]);
  const info = [...groups.entries()]
    .map(([id, rows]) => {
      const st = settingOf.get(String(id)) ?? null;
      const top = rows.find(isTop) ?? null;
      const head = top?.keyword || rows[0].head_keyword || '';
      const mode: LadderMode = st && (lc(st.mode) === 'auto' || lc(st.mode) === 'manual') ? (lc(st.mode) as LadderMode) : cfg.mode;
      const status: SettingsStatus = st && (STATUSES as readonly string[]).includes(lc(st.status)) ? (lc(st.status) as SettingsStatus) : 'active';
      const planType: PlanType | '' = st && ['direct', 'short', 'full'].includes(lc(st.plan_type)) ? (lc(st.plan_type) as PlanType) : '';
      const prio = st && Number(st.priority) >= 1 ? Number(st.priority) : Infinity;
      const start = rows.map((r) => S(r.start_date)).filter(Boolean).sort()[0] || S(st?.created_at);
      const chosenBy = chooserOf(id);
      const chosenOk = okIds.has(String(id));
      const hist = headRanks
        .filter((h) => String(h.ladder_id) === String(id) && norm(h.keyword) === norm(head) && String(h.position) !== '' && h.position != null && Number.isFinite(Number(h.position)) && Number(h.position) >= 0)
        .sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)));
      const headPosition = hist.length ? Number(hist[0].position) : null;
      const headUrl = hist.length ? S((hist[0] as RankHistoryRow).url) : '';
      const lastN = hist.slice(0, CADENCE.wonChecks);
      const won = lastN.length >= CADENCE.wonChecks && lastN.every((h) => Number(h.position) >= 1 && Number(h.position) <= CADENCE.wonPosition);
      // review M4 (LADDER PACKAGE, mirror of Cadence_Plan.js): stopped / failed / set-aside rungs are no support; a merged rung is live as its page
      const support = rows.filter((r) => !isTop(r) && !['stopped', 'failed', 'set_aside'].includes(S(r.status)));
      const published = support.filter((r) => r.status === 'published' || r.status === 'merged' || publishedKw.has(norm(r.keyword))).length;
      const gateOpen = planType === 'direct' || !support.length || published * 2 >= support.length || (headPosition != null && headPosition >= 1 && headPosition <= CADENCE.gateHeadPosition);
      const ordered = planType === 'direct' ? [...rows.filter(isTop), ...rows.filter((r) => !isTop(r))] : rows;
      // R87: a ladder whose main keyword is set aside (its row says so, or the gate refuses it now) is paused
      const hf = top ? fitOf.get(top) : undefined;
      const headSetAside = top && S(top.status) === 'set_aside' ? S((top as LadderRow & { status_note?: string }).status_note) || 'its main keyword was set aside' : top && hf && hf.flagged && !hf.ok ? `${hf.detail} (${hf.reason})` : '';
      const remaining = headSetAside ? [] : ordered.filter(open);
      const eligible = remaining.filter((r) => !isTop(r) || gateOpen);
      const mainWaiting = !headSetAside && !gateOpen && remaining.some(isTop) && !eligible.length;
      // F-KW (plan §5.6): a ladder planned more than 60 days ago that never had a page written waits for the app's fresh keyword check
      // (`rechecked_at` on its settings row, no older than the plan and itself within 60 days); a check that fell pauses it instead
      const plannedAt = Date.parse(start);
      const everWritten =
        rows.some((r) => LADDER_WRITTEN.has(S(r.status)) || (S(r.status) === 'published' && !(r.page_exists === true || String(r.page_exists) === 'true'))) ||
        slog.some((l) => S(l.ladder_id) === String(id) || rows.some((r) => norm(r.keyword) === norm(l.keyword)));
      const recheckedT = Date.parse(S((st as (LadderSettingsRow & { rechecked_at?: unknown }) | null)?.rechecked_at));
      const recheckDue =
        !headSetAside &&
        Number.isFinite(plannedAt) &&
        at - plannedAt > CADENCE.recheckDays * 864e5 &&
        !everWritten &&
        !(Number.isFinite(recheckedT) && recheckedT >= plannedAt && at - recheckedT <= CADENCE.recheckDays * 864e5);
      return { id, rows, top, head, mode, status, planType, prio, start, chosenBy, chosenOk, headPosition, headUrl, won, wonChecks: lastN.length, supporting: support.length, published, gateOpen, mainWaiting, remaining, eligible, headSetAside, recheckDue };
    })
    .sort((a, b) => a.prio - b.prio || a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  type Info = (typeof info)[number];
  // R-K2
  const clientLadders = info.filter((x) => clientIds.has(String(x.id)));
  const waitingForKeyword = level < 3 && !clientLadders.length;
  const writable = info.filter((x) => (x.status === 'active' || x.status === 'queued') && !x.won);
  const autoL = writable.filter((x) => x.mode === 'auto' && x.remaining.length && x.chosenOk);
  const active = autoL.slice(0, cfg.maxActive);
  const queued = autoL.slice(cfg.maxActive);
  const manualL = writable.filter((x) => x.mode === 'manual');
  const unchosenL = writable.filter((x) => x.mode === 'auto' && !x.chosenOk);

  // LADDER PACKAGE (2026-11-09, rule 1, mirror of Cadence_Plan.js addressOf): a ladder page is never written onto an address another search of
  // this website already holds (a published or existing ladder page, a published content-log page); the main page never onto a blog address
  // (its own page instead), and a "-2" / "-copy" copy of a live page improves the original
  const ownersC = [
    // review M2: never a row merged into the page; a content-log page only where it was FIRST published (not a one-off refresh)
    ...lrows.filter((r) => r.target_url && S(r.status) !== 'merged' && (S(r.status) === 'published' || r.page_exists === true || String(r.page_exists) === 'true')).map((r) => ({ url: r.target_url, keyword: r.keyword, supporting: r.supporting, ladder_id: r.ladder_id })),
    ...slog.filter((l) => S(l.published_url) && !S(l.existing_page_url)).map((l) => ({ url: l.published_url, keyword: l.keyword })),
  ];
  // CR23: the inventory + our published pages (SP.sitePages), as Cadence Plan
  const sitePagesC = SP.sitePages((input.pages ?? []).filter((p) => p && p.url && (!p.site_id || p.site_id === siteId)), slog, lrows, { domain });
  // CR23 fix round (ADDENDUM 3, mirror): the one consolidation (which page each search keeps), as Cadence Plan
  const consC = SP.consolidation({ pages: (input.pages ?? []).filter((p) => p && p.url && (!p.site_id || p.site_id === siteId)), logs: slog, ladders: lrows, settings: input.settings, market: marketC, serps: serpsC, domain });
  consSettle = consC; // N6
  // re-review N3: titles travel with the addresses, so the copy rule reads the pages as Ladder Plan / Cadence Plan do
  const knownC = (() => {
    const m = new Map<string, { url: string; title: string }>();
    for (const p of sitePagesC) if (!m.has(LRU.urlKey(S(p.url)))) m.set(LRU.urlKey(S(p.url)), { url: S(p.url), title: S(p.title) || S(p.h1) });
    for (const o of ownersC) if (S(o.url) && !m.has(LRU.urlKey(S(o.url)))) m.set(LRU.urlKey(S(o.url)), { url: S(o.url), title: '' });
    return [...m.values()];
  })();
  const pagesQ = (input.pages ?? []).filter((p) => p && p.url && (!p.site_id || p.site_id === siteId)).map((p) => ({ url: S(p.url), queries: (() => { try { const q = JSON.parse(S(p.queries_json) || '[]'); return Array.isArray(q) ? q : []; } catch { return []; } })() }));
  // client report 2026-11-17 (F4, mirror of Cadence_Plan.js): a page that gets its own address gets it in the site's folder for its kind
  // (LRU.folderFor), and a rung planned at the root of a site that keeps that kind of page in a folder is written at the folder address
  // review R5 (M1): the evidence and the folder move are the kit's (LRU.folderEvidence / LRU.folderAddress), as in Cadence Plan and Write now
  const folderEvC = LRU.folderEvidence(slog, lrows, (input.pages ?? []).filter((p) => p && p.url && (!p.site_id || p.site_id === siteId)));
  const folderMemoC = new Map<string, ReturnType<typeof LRU.folderFor>>();
  const folderC = (type: string) => {
    const k = LRU.classOf(type);
    if (!folderMemoC.has(k)) folderMemoC.set(k, LRU.folderFor(type, folderEvC));
    return folderMemoC.get(k)!;
  };
  const addressOf = (l: LadderRow, x?: Info): { existing: string; target: string } => {
    const was = S(l.target_url);
    const exists = l.page_exists === true || String(l.page_exists) === 'true';
    const home = (was.match(/^https?:\/\/[^/?#]+/i) || [''])[0];
    const slash = /\/$/.test(was);
    const fo = folderC(LRU.rowType(l));
    const own = (u: string) => LRU.plannedUrl(home, l.keyword, slash, fo.folder) || u;
    const moved = LRU.folderAddress(l, fo);
    if (moved) return { existing: '', target: moved };
    if (num(l.rung) === 4) {
      const orig = exists ? LRU.copyOf(was, knownC) : '';
      if (orig) return { existing: orig, target: orig };
      // review H5: a blog address that ranks for the main keyword keeps it
      const ranks = LRU.ranksFor(was, l.keyword, { rank: x && x.headPosition != null ? { position: x.headPosition, url: x.headUrl ?? '' } : null, pages: pagesQ });   // re-review Low: the head's own address
      if (LRU.isBlog(was) && !ranks && ['solution', 'compare', 'hire'].includes(LRU.stageOf(l.keyword, '', S((l as LadderRow & { stage?: string }).stage)))) { const nu = own(was); if (LRU.urlKey(nu) !== LRU.urlKey(was)) return { existing: '', target: nu }; }
    }
    if (exists && was && LRU.ownerOf(was, l.keyword, ownersC, S(l.supporting).split(',').map((x) => x.trim()).filter(Boolean), marketC)) {
      const nu = own(was);
      if (LRU.urlKey(nu) !== LRU.urlKey(was)) return { existing: '', target: nu };
    }
    // CR23 (ADOPT, mirror of Cadence_Plan.js): our own live page of the same search is improved rather than a second page written
    if (!exists && !['published', 'merged'].includes(S(l.status))) {
      // CR23 fix round (ADDENDUM 3, REVIEW_ENGINE H2): the page the consolidation keeps for the search, and only when it belongs to it
      const ad0 = SP.sameSearchOwn(l.keyword, { ...ownC, market: marketC, pages: sitePagesC, skip: [was] })[0];
      const adU = ad0 ? consC.final(ad0.url) : '';
      if (ad0 && SP.mayRefresh(adU, l.keyword, { ...ownC, market: marketC, source: 'ladder' }).ok) return { existing: adU, target: adU };
    }
    return { existing: exists ? was : '', target: was };
  };
  const ladderCand = (x: Info, l: LadderRow): Cand => {
    const rung = num(l.rung);
    const addr = addressOf(l, x);
    return {
      keyword: l.keyword,
      source: 'ladder',
      why: `Keyword ladder "${l.head_keyword || ''}", ${rung === 4 ? 'the main page' : `rung ${rung}`}: the next planned page towards the main keyword`,
      pageType: l.page_type || 'Service Page',
      existingPageUrl: addr.existing,
      ladder: { id: l.ladder_id, rung, head: l.head_keyword || '', pageNo: num(l.page_no) },
      targetUrl: addr.target,
      itemKey: cycleNorm(l.keyword),
      auto: true,
      estUsd: estPageUsd,
      chosenBy: x.chosenBy,
    };
  };
  const cands: Cand[] = [];
  // F-KW: an active ladder waiting for its fresh check keeps its place (the next ladder does not jump the queue) and writes nothing
  const recheckL = active.filter((x) => x.recheckDue);
  for (const x of active)
    for (const l of x.recheckDue ? [] : x.eligible) {
      if (isSkipped(l.keyword)) {
        noteSkip(l.keyword, 'ladder');
        continue;
      }
      cands.push(ladderCand(x, l));
    }

  // ---- opportunities: refreshes of pages losing traffic, striking distance, rising searches ----
  const opps: Cand[] = [];
  const pageKey = (u: unknown) => S(u).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const invRows = (input.pages ?? []).filter((p) => p && p.url && (!p.site_id || p.site_id === siteId));
  const decayRows = invRows.filter((r) => S(r.decay_state) === 'decaying');
  const topQueryRow = (r: SitePageRow) => {
    let best: { query: string; impressions: number } | null = null;
    for (const q of queriesOf(r)) {
      const k = S((q as { query?: unknown }).query);
      if (!k) continue;
      if (!best || (Number(q.impressions) || 0) > best.impressions) best = { query: k, impressions: Number(q.impressions) || 0 };
    }
    return best;
  };
  const decayCands = decayRows
    .map((r) => ({ row: r, q: topQueryRow(r), lost: num(r.decay_lost) }))
    .filter((x) => x.q && !recent.has(norm(x.q.query)) && !ladderKw.has(norm(x.q.query)) && !settleHold({ keyword: x.q!.query, source: 'decay', existingPageUrl: S(x.row.url) })) // CR26: SP.settle, not a 60-day window
    .sort((a, b) => b.lost - a.lost)
    .slice(0, CADENCE.decayPerWeek);
  const item = (o: Omit<Cand, 'itemKey' | 'auto' | 'estUsd' | 'ladder'> & { ladder?: QueueItem['ladder'] }): Cand => ({ ladder: null, ...o, itemKey: cycleNorm(o.keyword), auto: false, estUsd: estPageUsd });
  for (const x of decayCands)
    pushOwned(
      opps,
      item({
        keyword: x.q!.query,
        source: 'decay',
        pageType: 'Guide',
        existingPageUrl: x.row.url,
        decayLost: x.lost,
        why: `This page is losing traffic: ${x.lost} clicks lost in 28 days (${num(x.row.prev_clicks)} to ${num(x.row.clicks)})${S(x.row.decay_kind) === 'clickthrough' ? ', and it is still shown as often, so the title and description come first' : ''}. It is refreshed, not written again.`,
      }),
    );
  const sq = input.queries.filter((q) => q && q.query && (!q.domain || normD(q.domain) === domain));
  const latest = sq.reduce((m, q) => (S(q.period_end) > m ? S(q.period_end) : m), '');
  // F-KW: a brand query names the site's DISTINCTIVE label (fitOwnLabels): on an exact-match domain the client's own subject is not a brand query
  const protectT = [...new Set((fitCtx.protect ?? []).flatMap((x) => fitTokens(x)))];
  const brandQuery = (q: string) => {
    const t = fitTokens(q);
    const sq0 = t.join('');
    return fitOwnLabels(domain, t, protectT).some((l) => t.includes(l) || sq0.includes(l));
  };
  const strikes = sq
    .filter(
      (q) =>
        S(q.period_end) === latest &&
        Number(q.position) >= CADENCE.strikingMin &&
        Number(q.position) <= CADENCE.strikingMax &&
        Number(q.impressions) >= CADENCE.strikingMinImpressions &&
        !brandQuery(q.query) &&
        !recent.has(norm(q.query)) &&
        !ladderKw.has(norm(q.query)),
    )
    .sort((a, b) => Number(b.impressions) - Number(a.impressions));
  const decayUrls = new Set(decayCands.map((x) => pageKey(x.row.url)));
  for (const q of strikes) {
    if (q.page && decayUrls.has(pageKey(q.page))) continue;
    // CR23 (D9): the striking refresh never rewrites another search's page
    pushOwned(
      opps,
      item({
        keyword: q.query,
        source: 'striking',
        pageType: q.page && !/\/(blog|news|insights|articles)\//i.test(q.page) ? 'Service Page' : 'Guide',
        existingPageUrl: q.page || '',
        why: `Ranks #${Math.round(Number(q.position))} with ${q.impressions} impressions in 28 days (Search Console): one push from the top 3`,
      }),
    );
  }
  const rising = input.trends.filter((t) => t && t.direction === 'rising' && t.rising && (!t.domain || normD(t.domain) === domain));
  const latestT = rising.reduce((m, t) => (S(t.checked_at) > m ? S(t.checked_at) : m), '');
  for (const t of rising.filter((x) => S(x.checked_at) === latestT))
    for (const rq of S(t.rising)
      .split(',')
      .map((x) => x.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase())
      .filter(Boolean)) {
      if (recent.has(norm(rq)) || ladderKw.has(norm(rq)) || cands.some((c) => norm(c.keyword) === norm(rq)) || opps.some((c) => norm(c.keyword) === norm(rq))) continue;
      opps.push(item({ keyword: rq, source: 'trend', pageType: 'Guide', existingPageUrl: '', why: `Rising related search for "${t.keyword}" (Google Trends, ${t.change_pct > 0 ? '+' : ''}${t.change_pct}% against the 12-month average)` }));
    }
  // R-K3 / F-KW: what runs on its own at this level. Every automatic item needs positive topic evidence (against what the client chose; at
  // level 3 also what the site sells), level 2 also an existing page, and never the homepage or a main menu page
  const autoFor = (o: Cand) => (AUTO_SOURCES[level] as readonly string[]).includes(o.source) && o.inTopic === true && !o.mainPage && (level === 3 || !!o.existingPageUrl);
  const okOpps: Cand[] = [];
  for (const o of opps) {
    const g = gateOf(o.keyword);
    if (!g.ok) {
      refuse(o, g);
      continue;
    }
    if (isSkipped(o.keyword)) {
      noteSkip(o.keyword, o.source);
      continue;
    }
    okOpps.push(markTopic(o));
  }

  // ---- the AI page (v4.12): the most valuable queued AI target the gate lets through, within the month's allowance, one a week ----
  const isAi = (l: { source?: string }) => l.source === 'ai_answer' || l.source === 'ai_refresh';
  // review 2026-11-16 (L1, the engine's rule): only the cadence's own AI pages (request ids cad_...) use the month's allowance; an AI page the
  // client starts in the app is a page on top, as before the 2026-11-16 fix logged it ai_answer / ai_refresh
  const isAutoAi = (l: ContentLogRow) => isAi(l) && (!S(l.request_id) || /^cad_/.test(S(l.request_id))); // a row with no run id is an older cadence row
  const aiUsed = slog.filter((l) => isAutoAi(l) && S(l.started_at).slice(0, 7) === atIso.slice(0, 7)).length;
  const aiThisWeek = slog.some((l) => isAutoAi(l) && at - ms(l.started_at) < 6 * 864e5);
  // F-38 (AIR P3) / CR26 (section 207, the engine's Cadence_Plan.js): a page refreshed or PUBLISHED recently is settling (SP.settle by address): no AI refresh of it yet
  const refreshedRecently = { has: (u: string) => settleHold({ keyword: '', source: 'ai_refresh', existingPageUrl: u }) };
  // client reports 2026-11-16 (devaicon.com, INV1 F7; the engine's Cadence_Plan.js): a question is a ladder page's search only when it IS the same
  // search (LRU.sameQuestion: scaffolding out, plurals folded, places as their market), or the ladder's main page when the question carries every
  // word of its main keyword (LRU.coversHead). The old rule stripped every head word and folded on one shared word ("companies").
  // review 2026-11-16 (L2 / L3 / L5): the one rule LRU.questionPage, in the website's market (the engine's Cadence_Plan.js)
  const qMarket = S(input.country);
  const sameSearch = (a: string, b: string) => LRU.sameQuestion(a, b);
  const ladderFor = (t: AiTargetRow) => lrows.find((l) => LRU.sameQuestion(t.keyword, l.keyword)) ?? lrows.find((l) => LRU.questionPage(t.keyword, l, qMarket)) ?? null;
  // INV1 F13: a refresh of a guide (/insights/, /blog/ ...) stays a Guide; "Comparison Page" is written as a Guide (the form has no such type)
  const refreshType = (u: string) => (LRU.isBlog(S(u)) ? 'Guide' : 'Service Page');
  const answerType = (t: AiTargetRow) => (S(t.page_type) === 'Comparison Page' ? 'Guide' : t.page_type || 'Guide');
  const aiTargetOf = (t: AiTargetRow): NonNullable<QueueItem['aiTarget']> => ({
    targetId: t.target_id,
    question: t.question,
    kind: t.kind === 'refresh' ? 'refresh' : 'answer',
    fanout: S(t.fanout).split(' | ').filter(Boolean),
    sources: jparse<unknown[]>(t.sources_json, []).filter((x) => x && typeof x === 'object').map((x) => ({ url: S((x as { u?: unknown; url?: unknown }).u ?? (x as { url?: unknown }).url), title: S((x as { t?: unknown; title?: unknown }).t ?? (x as { title?: unknown }).title) })).filter((x) => x.url),
    competitors: S(t.competitors).split(', ').filter(Boolean),
  });
  const aiTargets = (input.aiTargets ?? []).filter((t) => t && t.target_id && t.status === 'queued' && (!t.site_id || t.site_id === siteId));
  const aiQueue: Cand[] = [];
  const isAirTarget = (t: AiTargetRow) => S(t.origin) === 'ai_rank';
  const aiEligible = (t: AiTargetRow) => !!t.keyword && !(t.kind !== 'refresh' && ladderFor(t)) && (t.kind === 'refresh' ? !!t.page_url && !refreshedRecently.has(t.page_url) : !recent.has(norm(t.keyword)) && !ladderKw.has(norm(t.keyword)));
  for (const t of aiTargets) if (t.kind === 'refresh' && t.page_url && (settleOf(t.page_url).settling || !!settleOf(t.page_url).needs_fix)) settleHold({ keyword: t.keyword || t.question || '', source: 'ai_refresh', existingPageUrl: t.page_url });
  const aiCandOf = (t: AiTargetRow): Cand =>
    item({
      keyword: t.keyword,
      source: t.kind === 'refresh' ? 'ai_refresh' : 'ai_answer',
      pageType: t.kind === 'refresh' ? refreshType(t.page_url) : answerType(t),
      existingPageUrl: t.kind === 'refresh' ? t.page_url : '',
      targetId: t.target_id,
      why: `AI answers "${t.question}" without you${t.competitors ? ` (it names ${S(t.competitors).split(', ').slice(0, 3).join(', ')})` : ''}${t.kind === 'refresh' ? `: refresh ${t.page_url}` : ': a new answer page'}`,
      aiTarget: aiTargetOf(t),
    });
  for (const t of aiTargets
    .filter((t) => !(airReserve && isAirTarget(t)))
    .filter((t) => t.keyword && !(t.kind !== 'refresh' && ladderFor(t)) && (t.kind === 'refresh' ? !!t.page_url && !refreshedRecently.has(t.page_url) : !recent.has(norm(t.keyword)) && !ladderKw.has(norm(t.keyword))))
    .sort((a, b) => num(b.value) - num(a.value))) {
    const o = item({
      keyword: t.keyword,
      source: t.kind === 'refresh' ? 'ai_refresh' : 'ai_answer',
      pageType: t.kind === 'refresh' ? refreshType(t.page_url) : answerType(t),
      existingPageUrl: t.kind === 'refresh' ? t.page_url : '',
      targetId: t.target_id,
      why: `AI answers "${t.question}" without you${t.competitors ? ` (it names ${S(t.competitors).split(', ').slice(0, 3).join(', ')})` : ''}${t.kind === 'refresh' ? `: refresh ${t.page_url}` : ': a new answer page'}`,
      aiTarget: aiTargetOf(t),
    });
    const g = gateOf(o.keyword);
    if (!g.ok) {
      refuse(o, g);
      continue;
    }
    const mrA = o.existingPageUrl ? SP.mayRefresh(o.existingPageUrl, o.keyword, { ...ownC, market: marketC, source: o.source }) : null; // CR23 (D9): an AI refresh never rewrites another search's page
    if (mrA && !mrA.ok) {
      ownerHold(o, mrA);
      continue;
    }
    if (isSkipped(o.keyword)) {
      noteSkip(o.keyword, o.source);
      continue;
    }
    aiQueue.push(markTopic(o));
  }
  // F-KW: the client's own subject first (stable: by value inside each group)
  aiQueue.sort((a, b) => (b.inTopic === true ? 1 : 0) - (a.inTopic === true ? 1 : 0));
  const aiDue = aiQuota > aiUsed && !aiThisWeek;
  // AIR RESERVE + HONOUR (on, ai_rank_reserve; the engine's block): AIR's queued targets by value; a safety refusal refuses, a topic verdict is honoured
  const airQueue: Cand[] = [];
  const airHonoured: CadenceAir['honoured'] = [];
  const airSvcWords = new Set(services.flatMap((x) => norm(x).split(' ')).filter((w) => w.length > 2 && !AIR_SVC_STOP.has(w)));
  const airSvcMatch = (kw: string) => norm(kw).split(' ').some((w) => w.length > 2 && !AIR_SVC_STOP.has(w) && airSvcWords.has(w));
  // LIVE1 (2026-11-07, the engine's block): an AIR target the reserved slot cannot write is listed in `refused` with a plain reason, never
  // dropped silently; the slot passes to the next eligible AIR target
  const airWhyNot = (t: AiTargetRow): string => {
    if (!t.keyword) return 'it has no keyword';
    const lf = t.kind !== 'refresh' ? ladderFor(t) : null;
    if (lf) return `a keyword ladder already covers this search ("${lf.keyword}")`;
    if (t.kind === 'refresh') return !t.page_url ? 'it asks to refresh a page but names no page address' : settleOf(t.page_url).needs_fix ? `its page needs a fix first: ${settleOf(t.page_url).why}` : `its page was published or improved recently, so Google gets time to read it${settleOf(t.page_url).until ? ` (until ${settleOf(t.page_url).until})` : ''}`;
    return recent.has(norm(t.keyword)) ? 'a page for this search was written or published recently' : 'a keyword ladder already targets this keyword';
  };
  if (airReserve)
    for (const t of aiTargets.filter((x) => isAirTarget(x) && !aiEligible(x))) {
      const detail = airWhyNot(t);
      const kw = S(t.keyword) || S(t.question);
      refused.push({ keyword: kw, source: t.kind === 'refresh' ? 'ai_refresh' : 'ai_answer', reason: 'cannot be written now', detail, note: `the AI ranking page "${kw}" is not written this week: ${detail}`, targetId: t.target_id });
    }
  if (airReserve)
    for (const t of aiTargets.filter((x) => isAirTarget(x) && aiEligible(x)).sort((a, b) => num(b.value) - num(a.value))) {
      const o = aiCandOf(t);
      const g = gateOf(o.keyword);
      if (!g.ok && !(AIR_TOPIC_REASONS.has(S(g.reason)) && airSvcMatch(o.keyword))) {
        refuse(o, g);
        continue;
      }
      if (isSkipped(o.keyword)) {
        noteSkip(o.keyword, o.source);
        continue;
      }
      // CR23 fix round (REVIEW_ENGINE H4, mirror): an AI-ranking refresh never rewrites a page another search owns
      if (o.existingPageUrl) {
        const mrR = SP.mayRefresh(o.existingPageUrl, o.keyword, { ...ownC, market: marketC, source: 'air' });
        if (!mrR.ok) {
          ownerHold({ ...o, air: true }, mrR);
          continue;
        }
      }
      markTopic(o);
      o.air = true;
      o.why += '; chosen by AI ranking'; // FX-C RC-1: never an internal id in a reason
      if (!g.ok) {
        o.airHonoured = S(g.reason);
        airHonoured.push({ keyword: o.keyword, targetId: t.target_id, reason: S(g.reason), detail: S(g.detail) });
        o.why += `; the keyword rule reads it as ${S(g.reason)}, and it is kept because it is one of the AI questions you track`;
      }
      airQueue.push(o);
    }
  const airCand0 = airQueue.find((o) => !o.mainPage) ?? null;
  const airClaims = !!airCand0 && aiDue && level >= 2;
  const aiCand0 = aiQueue[0] ?? null;
  const aiAuto2 = level === 2 && aiCand0 && aiDue && aiCand0.source === 'ai_refresh' && !!aiCand0.existingPageUrl && aiCand0.inTopic === true && !aiCand0.mainPage && !airClaims ? aiCand0 : null;
  const autoOpps = [...okOpps.filter(autoFor), ...(aiAuto2 ? [aiAuto2] : [])];
  // the level-3 AI page needs evidence too
  const aiTop3 = level === 3 && aiCand0 && aiCand0.inTopic === true && !aiCand0.mainPage && !airClaims && !(airOn && airProtect.size && airProtect.has(urlKey(aiCand0.existingPageUrl))) ? aiCand0 : null;
  // CR23 (D9, mirror): a refresh held because its page belongs to another search is offered as a page of its own (needs your OK)
  const needOk = [...okOpps.filter((o) => !autoFor(o)), ...aiQueue.filter((o) => o !== aiAuto2 && o !== aiTop3), ...ownerHeld];
  // while the website waits for its first keyword the level's automatic items are shown as suggestions, so they may be approved too
  // FX-C RC-5 (on only): an automatic item or an active ladder's rung that AIR's protect list holds is suggested, so the client may approve it
  const protUrlOf = (x: Cand) => {
    const u = x.existingPageUrl || (x.source === 'ladder' ? S(x.targetUrl) : '') || '';
    return !!u && airProtect.has(urlKey(u));
  };
  const protApprovable = airOn && airProtect.size ? [...autoOpps, ...cands].filter(protUrlOf) : [];
  // RANK PROTECTION (on only): an automatic item or an active ladder's page the rank hold would stop is offered for the client's OK (like RC-5)
  const rankApprovable = rpOn ? [...autoOpps, ...cands].filter((x) => !protApprovable.includes(x) && !!rpRule(x)) : [];
  const approvable = [...needOk, ...(waitingForKeyword ? autoOpps : []), ...[...manualL, ...unchosenL].flatMap((x) => x.eligible.filter((l) => !isSkipped(l.keyword)).map((l) => ladderCand(x, l))), ...protApprovable, ...rankApprovable];
  const approvedSeen = new Set<string>();
  const approvalAmbiguous: { itemKey: string; keyword: string; sources: string[] }[] = [];
  // the approval row that names this item (source / ladder), or a keyword-only row when no other item shares the keyword
  const approvalFor = (o: Cand) => {
    const k = cycleNorm(o.keyword);
    const rows0 = approveRows.filter((r) => cycleNorm(r.item_key) === k);
    if (!rows0.length) return false;
    if (rows0.some((r) => S(r.source) && rowFits(r, o))) return true;
    if (!rows0.some((r) => !S(r.source) && rowFits(r, o))) return false;
    const same = approvable.filter((x) => cycleNorm(x.keyword) === k);
    const kinds = new Set(same.map((x) => `${lc(x.source)}|${S(x.ladder?.id)}|${S(x.existingPageUrl)}`));
    if (kinds.size > 1) {
      if (!approvalAmbiguous.some((a) => a.itemKey === k)) approvalAmbiguous.push({ itemKey: k, keyword: o.keyword, sources: same.map((x) => x.source) });
      return false;
    }
    return true;
  };
  const approved = approvable
    .filter((o) => {
      const k = cycleNorm(o.keyword);
      if (approvedSeen.has(k) || !approvalFor(o)) return false;
      approvedSeen.add(k);
      return true;
    })
    .map((o) => ({ ...o, approved: true, auto: false, why: `${o.why}; approved by you for this cycle` }));
  // RC-5: an active ladder's protected rung the client approved is already in cands: that item itself is marked approved (uniq keeps the first)
  if (protApprovable.length)
    for (const c of cands)
      if (approvedSeen.has(cycleNorm(c.keyword)) && protUrlOf(c) && !c.approved) {
        c.approved = true;
        c.auto = false;
        c.why += '; approved by you for this cycle';
      }
  if (rankApprovable.length)
    for (const c of cands)
      if (approvedSeen.has(cycleNorm(c.keyword)) && rankApprovable.includes(c) && !c.approved) {
        c.approved = true;
        c.auto = false;
        c.why += '; approved by you for this cycle';
      }
  cands.push(...approved, ...autoOpps.filter((o) => !approvedSeen.has(cycleNorm(o.keyword))).map((o) => ({ ...o, auto: true })));

  // ---- D11: one search, one page ----
  const covered: CadencePlan['coveredByLivePages'] = [];
  // CR23 (RC3): our own published pages answer searches too (SP.sitePages)
  const coverRows = SP.sitePages(invRows, slog, lrows, { domain }) as SitePageRow[];
  // CR23 fix round (REVIEW_ENGINE M1, mirror): a page answers a candidate only when the candidate may be written on it (SP.mayRefresh)
  const coverOf = (x: Cand) => {
    if (x.existingPageUrl || !coverRows.length) return null;
    const m = matchPage(coverRows, x.keyword);
    return m && SP.mayRefresh(m.url, x.keyword, { ...ownC, market: marketC, source: x.source }).ok ? m : null;
  };
  const seen = new Set<string>();
  const uniq = cands.filter((x) => {
    const k = norm(x.keyword);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    const c = coverOf(x);
    if (!c) return true;
    // CR23 (D10): a rung is never mapped onto a page another search owns unless it is the same search: written at its own address
    if (x.source === 'ladder' && !SP.mayRefresh(c.url, x.keyword, { ...ownC, market: marketC, source: 'ladder' }).ok) return true;
    covered.push({ keyword: x.keyword, source: x.source, url: c.url });
    if (x.source !== 'ladder') return false;
    x.existingPageUrl = c.url;
    x.why += `. ${c.url} already answers this search, so it is refreshed, not written again`;
    return true;
  });

  // ---- the pile-up guard ----
  const W = waitingOf(slog, lrows, at, CADENCE.waitingDays);
  const pileup = W.keys.size >= cfg.maxWaiting;
  const pausedReason: CadencePlan['pausedReason'] = pileup && !force ? 'pileup' : '';

  // ---- R-K7: one cycle, one budget ----
  const inWin = (t: unknown) => {
    const v = ms(t);
    return v > 0 && v >= windowStart;
  };
  const inFlight = (t: unknown) => {
    const v = ms(t);
    return v > 0 && at - v < CADENCE.inFlightHours * 36e5;
  };
  // F-KW: a page a LADDER START wrote counts against the first cadence run after it, wherever in the cycle it happened: inside a cycle every
  // start since the previous cycle's cadence ran (seo_cycle_jobs started_at, else its due time, else this due time minus 7 days)
  const jobTime = (r: { due_at?: string; started_at?: string }) => S(r.due_at || r.started_at);
  const prevJob =
    isCycle && schedT
      ? (input.cycleJobs ?? [])
          .filter((r) => r && (!r.site_id || r.site_id === siteId) && S(r.job) === 'content_cadence' && S(r.cycle_key) !== cycleKey && Number.isFinite(Date.parse(jobTime(r))) && Date.parse(jobTime(r)) < schedT)
          .sort((a, b) => jobTime(b).localeCompare(jobTime(a)))[0] ?? null
      : null;
  const prevRan = prevJob ? Date.parse(S(prevJob.started_at)) || Date.parse(S(prevJob.due_at)) : NaN;
  const startWindow = isCycle && schedT ? Math.min(schedT, Number.isFinite(prevRan) ? prevRan : schedT - CADENCE.cycleDays * 864e5) : windowStart;
  const inStartWin = (t: unknown) => {
    const v = Date.parse(S(t));
    return Number.isFinite(v) && v >= startWindow && v <= at;
  };
  const EXISTS = new Set(['written', 'not_ready', 'published']);
  const spentKeys = new Map<string, string>();
  const spend = (kw: string, how: string) => {
    const k = norm(kw);
    if (k && !spentKeys.has(k)) spentKeys.set(k, how);
  };
  // FX-C RC-11 (on only): a page written ON TOP of pages_per_week (the reserved AI ranking page, any AI page at level 3) spends nothing
  const airKw = airOn
    ? new Set((input.aiTargets ?? []).filter((t) => t && t.target_id && (t.status === 'queued' || t.status === 'writing') && (!t.site_id || t.site_id === siteId) && S(t.origin) === 'ai_rank').map((t) => norm(t.keyword)).filter(Boolean))
    : new Set<string>();
  for (const l of slog) {
    const own = /^cad_/.test(S(l.request_id));
    if (own ? !inWin(l.started_at) : !inStartWin(l.started_at)) continue; // this cycle's cadence from its due time; ladder starts since the last cadence run
    if (own && isAi(l) && (level === 3 || airKw.has(norm(l.keyword)))) continue; // FX-C (owner 2026-11-06, every website): the level-3 AI page is on top, a retry never loses an ordinary page to it
    if (!own && S(l.source) !== 'ladder') continue; // the app's "Write it" is a page the client asked for on top
    const st = S(l.status);
    if (EXISTS.has(st) || S(l.published_url) || (st === 'started' && inFlight(l.started_at))) spend(l.keyword, own ? "this cycle's cadence" : 'ladder start');
  }
  for (const l of lrows)
    if (LADDER_WRITTEN.has(l.status) && inStartWin(l.start_date) && inFlight(l.start_date) && !/^cad_/.test(S((l as LadderRow & { request_id?: string }).request_id)) && !slog.some((g) => norm(g.keyword) === norm(l.keyword) && inStartWin(g.started_at)))
      spend(l.keyword, 'ladder start (being written)');
  const spent = spentKeys.size;
  const room = Math.max(0, pages - spent);
  const budget = { pagesPerWeek: pages, spent, room, windowStart: new Date(windowStart).toISOString(), ladderStartWindow: new Date(startWindow).toISOString(), spentKeywords: [...spentKeys.entries()].slice(0, 10).map(([keyword, how]) => ({ keyword, how })) };
  // R-K2 stops what the system would choose before the first keyword, never what the client approved for this cycle
  const blocked = !!pausedReason || waitingForKeyword;
  // AIR PROTECT (on only): what the system would rewrite on a page AI answers cite is held as a suggestion, with the reason
  const airProtected: CadenceAir['protected'] = [];
  const protectedItems: Cand[] = [];
  const protOf = (x: Cand) => {
    if (!airOn || !airProtect.size || x.approved || x.air) return null;
    const u = x.existingPageUrl || (x.source === 'ladder' ? S(x.targetUrl) : '') || '';
    return u ? airProtect.get(urlKey(u)) ?? null : null;
  };
  const protWhy = (pr: { why: string }) => `; AI answers cite this page${pr.why ? ` (${pr.why})` : ''}: a rewrite for another keyword could lose it, so it is only suggested`;
  // CR26 (section 207): a ladder page (or any item) that would rewrite a page settling waits (listed in `settling`; an approval is reported by the engine)
  const uniqS = uniq.filter((x) => !settleHold(x));
  const uniqP =
    airOn && airProtect.size
      ? uniqS.filter((x) => {
          const pr = protOf(x);
          if (!pr) return true;
          airProtected.push({ keyword: x.keyword, source: x.source, url: pr.url, until: pr.until, why: pr.why });
          protectedItems.push({ ...x, auto: false, why: x.why + protWhy(pr) });
          return false;
        })
      : uniqS;
  if (airOn && airProtect.size && aiCand0 && !aiCand0.air && airProtect.has(urlKey(aiCand0.existingPageUrl)) && !/AI answers cite this page/.test(aiCand0.why)) aiCand0.why += protWhy(airProtect.get(urlKey(aiCand0.existingPageUrl))!);
  // client report 2026-11-16 (the engine's rule, Cadence_Plan.js): a slot freed by the one-page-one-rewrite hold passes to the next item instead of
  // being lost. APPROVALS FIRST (owner 2026-11-16): the client's approvals for this cycle take the pages a week first, the earliest approval first,
  // then the ladder pages, then the other automatic items; an approval never raises pages_per_week and every hold still applies to it
  const approvedAt = (x: Cand): string => approveRows.filter((r) => rowFits(r, x)).map((r) => S(r.created_at)).filter(Boolean).sort()[0] || '~';
  const ordered = [...uniqP.filter((x) => x.approved).sort((a, b) => { const ta = approvedAt(a), tb = approvedAt(b); return ta < tb ? -1 : ta > tb ? 1 : 0; }), ...uniqP.filter((x) => !x.approved)];
  const pickable = pausedReason ? [] : waitingForKeyword ? ordered.filter((x) => x.approved) : ordered;
  // FX-C RC-2 (the engine's rule): one page, one rewrite. A pick whose page another pick of this run already rewrites, or that another keyword's
  // run started in the last 7 days (AI ranking `on`), waits as a suggestion with the reason. The in-run rule holds for EVERY website.
  const pageOfPick = (x: Cand) => urlKey(x.existingPageUrl || '');
  const urlHeld: Cand[] = [];
  // CR23-F (the engine's rule, Cadence_Plan.js; INV_1 T7 / D2): the hold names its REAL holder, and a run of the last 7 days that stopped before
  // it wrote the page (failed, or still `started` past the in-flight hours: canceled, crashed) changed nothing on the page, so it holds nothing
  const stoppedRun = (l: ContentLogRow) => !S(l.published_url) && (S(l.status) === 'failed' || (S(l.status) === 'started' && !inFlight(l.started_at)));
  const weekU = new Map<string, ContentLogRow>();
  for (const l of airOn ? slog : [])
    if (at - ms(l.started_at) < 7 * 864e5 && !stoppedRun(l))
      for (const u of [l.existing_page_url, l.published_url]) {
        const k = urlKey(u);
        if (k && !weekU.has(k)) weekU.set(k, l);
      }
  const seenU = new Map<string, Cand>();
  const pageHeld = (p: Cand): CadenceHolder | null => {
    const rk = rankHeld(p);
    if (rk) return rk;
    const u = pageOfPick(p);
    if (!u) return null;
    const mine = seenU.get(u);
    if (mine) return { kind: 'plan', keyword: mine.keyword, at: '' };
    const l = weekU.get(u);
    if (l && norm(l.keyword) !== norm(p.keyword)) return { kind: S(l.status) === 'started' ? 'running' : S(l.status) === 'held' ? 'held' : 'earlier', keyword: S(l.keyword), at: S(l.started_at).slice(0, 10) };
    seenU.set(u, p);
    return null;
  };
  const holdPage = (p: Cand, h: CadenceHolder | null) => urlHeld.push({ ...p, auto: false, why: `${p.why}${cadenceHoldWhy(p.existingPageUrl, h)}` });
  const picks: Cand[] = [];
  for (const p of pickable) {
    if (picks.length >= room) break;
    const h = pageHeld(p);
    if (h) {
      holdPage(p, h);
      continue;
    }
    picks.push(p);
  }
  // a ladder page that answers a queued AI question is written for it (one search, one page)
  for (let i = 0; i < picks.length; i++) {
    const p = picks[i];
    if (p.source !== 'ladder' || p.aiTarget) continue;
    const t = aiTargets.find((x) => x.kind !== 'refresh' && LRU.questionPage(x.keyword, { keyword: p.keyword, rung: p.ladder?.rung ?? null, head_keyword: p.ladder?.head ?? '' }, qMarket));
    if (t) picks[i] = { ...p, aiTarget: aiTargetOf(t), targetId: t.target_id, why: `${p.why}. Written to answer "${t.question}" in AI answers` };
  }
  const aiCand = aiCand0 && !picks.some((x) => norm(x.keyword) === norm(aiCand0.keyword)) ? aiCand0 : null;
  const aiPick = level === 3 && pages > 0 && aiCand && aiCand === aiTop3 && aiDue && !blocked ? { ...aiCand, auto: true } : null;
  // the level-3 AI page (on top) obeys the one-page-one-rewrite rule too
  if (aiPick) {
    const h = pageHeld(aiPick);
    if (h) holdPage(aiPick, h);
    else picks.push(aiPick);
  }
  // AIR RESERVE: the reserved AI ranking page of the week, on top of pages_per_week (never for 0 pages a week, never while blocked). RC-2: an AIR
  // target a page of this run already covers (the same search or the same page), or that a live page answers, is held; the slot passes on
  const airHeld: CadenceAir['held'] = [];
  const airHeldSug: Cand[] = [];
  let airCand: Cand | null = null;
  if (airClaims && pages > 0 && !blocked)
    for (const o of airQueue) {
      if (o.mainPage) continue;
      const rk = rankHeld(o); // RANK PROTECTION (C8.1)
      if (rk) {
        airHeld.push({ keyword: o.keyword, targetId: S(o.targetId), reason: 'rank' });
        airHeldSug.push({ ...o, why: o.why + cadenceHoldWhy(o.existingPageUrl, rk) });
        continue;
      }
      const ss = picks.find((x) => norm(x.keyword) === norm(o.keyword) || sameSearch(x.keyword, o.keyword));
      const sp = !ss && pageOfPick(o) ? picks.find((x) => pageOfPick(x) === pageOfPick(o)) : undefined;
      const cv = !ss && !sp && o.source === 'ai_answer' ? coverOf(o) : null;
      if (!ss && !sp && !cv) {
        airCand = o;
        break;
      }
      airHeld.push({ keyword: o.keyword, targetId: S(o.targetId), reason: ss ? 'same search' : sp ? 'same page' : 'covered' });
      if (cv) {
        if (!covered.some((c) => norm(c.keyword) === norm(o.keyword))) covered.push({ keyword: o.keyword, source: o.source, url: cv.url });
        continue;
      }
      airHeldSug.push({ ...o, why: o.why + (ss ? `; a page of this week's plan already targets the same search ("${ss.keyword}"), so it waits` : cadenceHoldWhy(o.existingPageUrl, { kind: 'plan', keyword: sp?.keyword ?? '', at: '' })) });
    }
  const airPick = airCand ? { ...airCand, auto: true, why: `${airCand.why}; the reserved AI ranking page of the week (on top of your pages a week)` } : null;
  if (airPick) picks.push(airPick);

  // ---- suggestions: every needs-OK candidate the gate let through, not skipped, not written now (max 5, AI first) ----
  const pickedK = new Set(picks.map((p) => norm(p.keyword)));
  const sugSeen = new Set<string>();
  const sugPool = [...airHeldSug, ...urlHeld, ...(airReserve && airQueue[0] && aiDue && !airPick && !airHeld.length ? [airQueue[0]] : []), ...(aiCand && aiDue && aiCand !== aiAuto2 && !(aiPick && norm(aiPick.keyword) === norm(aiCand.keyword)) ? [aiCand] : []), ...protectedItems, ...ownerHeld.filter(isAi), ...needOk.filter((o) => !isAi(o)), ...autoOpps.filter((o) => !pickedK.has(norm(o.keyword)) && blocked)];
  const suggestions = sugPool
    .filter((o) => {
      const k = norm(o.keyword);
      if (!k || sugSeen.has(k) || pickedK.has(k) || approvedSeen.has(k)) return false;
      sugSeen.add(k);
      const c = coverOf(o);
      if (c) {
        if (!covered.some((x) => norm(x.keyword) === k)) covered.push({ keyword: o.keyword, source: o.source, url: c.url });
        return false;
      }
      return true;
    })
    .slice(0, CADENCE.suggestions)
    .map((o) => {
      // AIR P6: a suggestion that rewrites a protected page says so
      const pr = protOf(o);
      return { ...o, auto: false, ...(pr && !/AI answers cite this page/.test(o.why) ? { why: o.why + protWhy(pr) } : {}) };
    });
  // P1: nothing is written before the author profile and the business facts are on file (the engine's heldForProfile, right after its
  // suggestions): what this run would write is held, listed with the reason, and never offered again as a suggestion
  const readiness = input.readiness ?? null;
  const heldWhy = readiness && !readiness.ready ? `; ${READINESS_REASON}: it is written once you add ${readiness.missingText}` : '';
  const held: Cand[] = readiness && !readiness.ready ? picks.splice(0, picks.length).map((p) => ({ ...p, held: 'profile' as const, why: p.why + heldWhy })) : [];
  const heldK = new Set(held.map((p) => norm(p.keyword)));
  const awaitOf = (x: Info, why: string): Cand | null => {
    const l = x.eligible.find((r) => !isSkipped(r.keyword) && !approvedSeen.has(cycleNorm(r.keyword)));
    if (!l) return null;
    const c = ladderCand(x, l);
    return { ...c, auto: false, why: why || `The next page of your ladder "${x.head}": it waits for your OK` };
  };
  const awaitingApproval = [
    ...manualL.map((x) => awaitOf(x, '')),
    ...unchosenL.map((x) =>
      awaitOf(x, x.chosenBy === 'system_announced' ? 'A keyword we announced: its pages are written on their own only at full autopilot (level 3)' : `A ladder whose keyword you did not choose: its pages wait for your OK`),
    ),
    ...recheckL.map((x) => {
      const a = awaitOf(x, RECHECK_WHY);
      return a ? { ...a, recheck: true } : null;
    }),
  ].filter((x): x is Cand => !!x);
  const recheckLadders = recheckL.map((x) => ({ ladderId: x.id, head: x.head, plannedAt: x.start, reason: RECHECK_WHY }));
  const pickedNow = new Set(picks.map((p) => norm(p.keyword)));
  // an approval not written this cycle, with the reason: the pile-up guard, the budget, or a live page already answering its search
  const approvedNotWritten: CadencePlan['approvedNotWritten'] = [
    ...approved
      .filter((o) => !pickedNow.has(norm(o.keyword)))
      .map((o) => {
        // client report 2026-11-16 b (the engine's rule): held because another page of this run rewrites its address
        const samePage = urlHeld.some((u) => norm(u.keyword) === norm(o.keyword));
        const reason = (pausedReason || (heldK.has(norm(o.keyword)) ? 'profile' : samePage ? 'same_page' : covered.some((c) => norm(c.keyword) === norm(o.keyword)) ? 'covered_by_live_page' : 'budget')) as 'pileup' | 'budget' | 'covered_by_live_page' | 'profile' | 'same_page';
        return { keyword: o.keyword, source: o.source as TopicSource | '', reason, ...(samePage && o.existingPageUrl ? { detail: o.existingPageUrl } : {}) };
      }),
    ...approvalAmbiguous.map((a) => ({
      keyword: a.keyword,
      source: '' as const,
      reason: 'ambiguous' as const,
      detail: `your approval names only the keyword, and ${a.sources.length} different pages share it (${a.sources.join(', ')}): approve the one you want again`,
    })),
  ];
  const profileR = held.length && readiness
    ? `${READINESS_REASON}: ${held.length} page${held.length === 1 ? '' : 's'} ${held.length === 1 ? 'is' : 'are'} ready to write once you add ${readiness.missingText} (Website settings); nothing is written or charged until then`
    : '';
  const reason = waitingForKeyword
    ? `waiting for your first keyword: choose the keyword you want to be found for${picks.length ? '; until then only what you approved is written' : ', nothing is written until you do'}${suggestions.length ? ` (${suggestions.length} suggestion${suggestions.length === 1 ? '' : 's'} wait for your OK)` : ''}${profileR ? `; and ${profileR}` : ''}`
    : pausedReason
      ? `${W.keys.size} written pages are waiting to be published (limit ${cfg.maxWaiting}): nothing new is written until they are`
      : !pages
        ? 'no pages a week are set for this website, so nothing is written at any autopilot level'
        : profileR
          ? profileR
        : !picks.length && !room && spent
          ? `this cycle's ${pages} page${pages === 1 ? '' : 's'} a week ${spent === 1 ? 'is' : 'are'} already used`
          : !picks.length
            ? 'nothing to write automatically this week'
            : '';
  const activeIds = new Set(active.map((x) => x.id));
  const queuedIds = new Set(queued.map((x) => x.id));
  const unchosenIds = new Set(unchosenL.map((x) => x.id));
  const toQueue = (x: Info, l: LadderRow): QueueItem => {
    const c = ladderCand(x, l);
    return { keyword: c.keyword, source: c.source, why: c.why, pageType: c.pageType, existingPageUrl: c.existingPageUrl, ladder: c.ladder };
  };
  const ladders: CadenceLadder[] = info.map((x) => ({
    id: x.id,
    head: x.head,
    mode: x.mode,
    status: x.status,
    planType: x.planType,
    priority: Number.isFinite(x.prio) ? x.prio : null,
    start: x.start,
    chosenBy: x.chosenBy,
    headPosition: x.headPosition,
    won: x.won || x.status === 'won',
    supporting: x.supporting,
    published: x.published,
    gateOpen: x.gateOpen,
    mainWaiting: x.mainWaiting,
    remaining: x.remaining.map((l) => toQueue(x, l)),
    eligible: x.eligible.map((l) => toQueue(x, l)),
    role:
      x.won || x.status === 'won'
        ? 'won'
        : !['active', 'queued'].includes(x.status) || x.headSetAside
          ? 'paused'
          : x.mode === 'manual'
            ? 'manual'
            : unchosenIds.has(x.id)
              ? 'not_chosen'
              : activeIds.has(x.id)
                ? 'active'
                : queuedIds.has(x.id)
                  ? 'queued'
                  : 'done',
    headSetAside: x.headSetAside,
  }));
  const clean = (c: Cand): CadenceItem => {
    const { targetId: _t, head: _h, targetUrl, air: _a, airHonoured: _ah, ...rest } = c;
    // CR17 (F4): a ladder page written as a new page says the address it is written at (the site's folder, LRU.folderFor)
    return { ...rest, ...(rest.source === 'ladder' && targetUrl && !rest.existingPageUrl ? { plannedUrl: targetUrl } : {}) };
  };
  const items = preview
    ? [
        ...picks.map((p) => ({ ...clean(p), auto: true })),
        ...held.map((p) => ({ ...clean(p), auto: true })),
        ...awaitingApproval.map((a) => ({ ...clean(a), auto: false, ...(heldWhy ? { held: 'profile' as const, why: a.why + heldWhy } : {}) })),
      ]
    : [];
  return {
    config: cfg,
    level,
    trigger: trigger.kind,
    waitingForKeyword,
    // a preview starts nothing: what the cycle would write is in `items`
    picks: preview ? [] : picks.map(clean),
    // RP phase 8 M2 (the engine's `upcoming`): a candidate rank protection holds (on) is never shown as coming; it waits for the client's yes
    candidates: uniqP.filter((x) => !(rpOn && rpRule(x))).map(clean),
    suggestions: suggestions.map(clean),
    awaitingApproval: awaitingApproval.map(clean),
    items,
    refused,
    setAside,
    skipped,
    approvedItems: approved.map((o) => ({ keyword: o.keyword, source: o.source, itemKey: cycleNorm(o.keyword) })),
    approvedNotWritten,
    readiness,
    waitingForProfile: !!readiness && !readiness.ready,
    heldForProfile: held.map(clean),
    budget,
    recheckLadders,
    ladders,
    queued: queued.map((x) => x.id),
    won: info.filter((x) => x.won || x.status === 'won').map((x) => x.id),
    waitingForSupport: info.filter((x) => x.mainWaiting && (x.status === 'active' || x.status === 'queued') && !x.won).map((x) => x.id),
    // CR23-L: the engine's rule (LRU.ladderState), the same ladders as Cadence_Plan.js `ladders_exhausted`
    exhausted: info
      .filter((x) => (x.status === 'active' || x.status === 'queued' || x.status === 'stuck') && !x.won && !x.headSetAside)
      .map((x) => ({ x, st: LRU.ladderState(x.rows, { won: x.won }) }))
      .filter((o) => o.st.exhausted)
      .map(({ x, st }) => ({ ladderId: String(x.id), head: x.head, live: st.live.length, total: st.total, leftOut: (['stopped', 'set_aside', 'failed'] as const).flatMap((kind) => st.closed[kind].map((c) => ({ keyword: c.keyword, kind, reason: c.reason }))) })),
    pausedReason,
    waitingPublish: W.keys.size,
    waitingKeywords: W.list.map((w) => w.keyword),
    needsFix: W.list.filter((w) => w.needsFix).map((w) => w.keyword),
    coveredByLivePages: covered,
    ownerHeld: ownerHeld.slice(0, 10).map((o) => ({ keyword: o.keyword, source: o.source, url: o.ownerUrl, ownerSearch: o.ownerSearch })),
    settling: settling.filter((x) => x.keyword).slice(0, 10),
    pageFixes: pageFixes.slice(0, 10),
    aiPages: { perMonth: aiQuota, usedThisMonth: aiUsed, thisWeek: !!aiPick && picks.includes(aiPick), onTop: level === 3 },
    ...(airOn
      ? {
          air: {
            mode: 'on' as const,
            reserve: airReserve,
            reserved: airPick ? { keyword: airPick.keyword, source: airPick.source, targetId: S(airPick.targetId) } : null,
            next: airQueue[0] ? { keyword: airQueue[0].keyword, source: airQueue[0].source, targetId: S(airQueue[0].targetId), why: airQueue[0].why } : null,
            queued: airQueue.length,
            honoured: airHonoured,
            protected: airProtected,
            held: airHeld,
            protectUrls: airProtect.size,
          },
        }
      : {}),
    // RANK PROTECTION (on / shadow only; an off website's plan carries no such key)
    ...(rpOn
      ? { rankProtect: { mode: 'on' as const, killed: rp.killed, unread: rp.unread, held: rankHeldL.slice(0, 20), laddersHeld: [...rp.fell.values()].map((r) => ({ ladderId: S(r.ladder_id), keyword: S(r.keyword), state: S(r.state), episode: S(r.episode) })) } }
      : {}),   // shadow (C8.4, as the engine's Cadence_Plan.js after REVIEW_ENGINE L2): only the per-item rpWouldBlock mark, no block
    reason,
    estPageUsd,
  };
}

export interface CadenceWeek extends CadencePlan {
  /** the cycle (UTC ISO), '' for a plan at `now` */
  at: string;
  /** the cycle's key, when the website's cycle is known */
  cycleKey: string;
}

/**
 * The coming cycles, one after the other: each cycle's picks are logged as written (content log 'written' at the cycle, as the
 * real runs do), so later cycles move on, and stop once the pile-up guard holds. Nothing is assumed to get published or to rank.
 * Without cycles, one plan at `now` shows what would be written. `runs` are the cycles' due times; `keys` their cycle keys.
 */
export function simulateCadence(input: CadenceInput, runs: string[], now = Date.now(), keys: string[] = []): CadenceWeek[] {
  if (!runs.length) return [{ ...planCadence(input, now, { kind: 'cycle' }), at: '', cycleKey: '' }];
  const logs = [...input.logs];
  const weeks: CadenceWeek[] = [];
  runs.forEach((at, i) => {
    const t = Date.parse(at);
    const cycleKey = keys[i] ?? '';
    const plan = planCadence({ ...input, logs }, Number.isFinite(t) ? t : now, { kind: 'cycle', cycleKey, scheduledFor: at });
    weeks.push({ ...plan, at, cycleKey });
    for (const p of plan.picks)
      logs.push({
        keyword: p.keyword,
        status: 'written',
        started_at: at,
        published_url: '',
        published_at: '',
        domain: input.domain,
        ladder_id: p.ladder?.id ?? '',
        source: p.source,
        existing_page_url: p.existingPageUrl || '',
        request_id: 'cad_simulated',
      } as ContentLogRow);
  });
  return weeks;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The engine's tables, read as the cadence reads them (the fixture's rows, and the rows the Pipeline loads from n8n)
// ---------------------------------------------------------------------------------------------------------------------------------

/** One website's seo_sites row as the cadence reads it (the site model's services and competitors). */
export interface CadenceSiteRow {
  site_id?: string;
  domain: string;
  status?: string;
  /** the website's market (country name or ISO-2) */
  country?: string;
  services_json?: string;
  declared_services?: string;
  competitors?: string;
  /** F-KW: the website's main menu pages ([{url, title}]) */
  nav_pages_json?: string;
  /** P1: the business facts the engine holds for the website (Track my site / Site Admin facts) */
  business_facts?: string;
}

/** What the client said they sell: the app's own list first, then the engine row's declared_services (SM.from's declListOf). */
export function declaredServicesOf(site: CadenceSiteRow | null | undefined, extra: string[] = []): string[] {
  const v = site?.declared_services;
  const j = jparse<unknown>(v, null);
  const list = Array.isArray(v) ? (v as unknown[]).map(String) : Array.isArray(j) ? j.map(String) : listOf(v);
  return [...new Set([...extra, ...list].map((s) => S(s).slice(0, 80)).filter(Boolean))].slice(0, 30);
}

/** The website's main menu pages as the engine stored them (seo_sites.nav_pages_json), at most 12. */
export function navPagesOf(site: CadenceSiteRow | null | undefined): { url: string; title: string }[] {
  const j = jparse<unknown>(site?.nav_pages_json, []);
  return (Array.isArray(j) ? j : [])
    .map((p) => ({ url: S((p as { url?: unknown })?.url), title: S((p as { title?: unknown })?.title) }))
    .filter((p) => p.url)
    .slice(0, 12);
}
export interface CadenceMonitorsRow {
  site_id?: string;
  domain?: string;
  ai_visibility?: unknown;
  ai_growth?: unknown;
  ai_pages_month?: unknown;
  competitors?: unknown;
  /** AIR (P6): the AI-ranking mode and the reserved AI page slot (empty = off) */
  ai_rank_mode?: unknown;
  ai_rank_reserve?: unknown;
}

const on = (v: unknown) => !(v === false || /^(false|0|no|off)$/i.test(String(v == null ? '' : v)));
/** The AI pages a month, as the engine reads them from seo_monitors: 0 when AI visibility or AI growth is off; empty = 2 (max 8). */
export function aiQuotaOf(m: CadenceMonitorsRow | null | undefined): number {
  const r = m ?? {};
  if (!on(r.ai_visibility) || !on(r.ai_growth)) return 0;
  return r.ai_pages_month === '' || r.ai_pages_month == null || !Number.isFinite(Number(r.ai_pages_month)) ? 2 : Math.min(8, Math.max(0, Math.round(Number(r.ai_pages_month))));
}

/** The site model's services (SM.from): what the client declared first, then what the crawl read; plus the app's own list. */
export function servicesOf(site: CadenceSiteRow | null | undefined, extra: string[] = []): string[] {
  const declared = (() => {
    const v = site?.declared_services;
    const j = jparse<unknown>(v, null);
    return Array.isArray(j) ? j.map(String) : listOf(v);
  })();
  const crawled = jparse<unknown>(site?.services_json, []);
  return [...new Set([...extra, ...declared, ...(Array.isArray(crawled) ? crawled.map(String) : [])].map((s) => S(s).slice(0, 80)).filter(Boolean))].slice(0, 30);
}

export function competitorsOf(site: CadenceSiteRow | null | undefined, monitors: CadenceMonitorsRow | null | undefined, extra: string[] = []): string[] {
  const own = normD(site?.domain);
  return [...new Set([...listOf(monitors?.competitors), ...extra, ...listOf(site?.competitors)].map(bareHost).filter((d) => d && d !== own))].slice(0, 8);
}

/** The engine tables of one website (the fixture's `tables`) as the mirror's input. */
export interface CadenceTables {
  sites?: CadenceSiteRow[];
  cadence?: { site_id?: string; domain?: string; pages_per_week?: unknown; status?: string }[];
  ladders?: LadderRow[];
  ladder_settings?: LadderSettingsRow[];
  content_log?: ContentLogRow[];
  query_history?: QueryRow[];
  trends?: TrendRow[];
  pages?: SitePageRow[];
  /** CR26 (section 207): seo_index_pages rows (the engine's Load Index Pages (Cadence)) */
  index_pages?: Record<string, unknown>[];
  ai_targets?: AiTargetRow[];
  /** FX-C RC-11: seo_ai_targets rows being written (the engine's Load AI Targets Writing); the app's pipeline reads every status in ai_targets */
  ai_targets_writing?: AiTargetRow[];
  skips?: SkipRow[];
  monitors?: CadenceMonitorsRow[];
  ranks?: RankHistoryRow[];
  ai_brands?: unknown[];
  /** F-KW: seo_cycle_jobs (the content_cadence jobs of earlier cycles) */
  cycle_jobs?: { site_id?: string; job?: string; cycle_key?: string; due_at?: string; started_at?: string }[];
  /** P1: seo_profiles (the author fields the readiness rule reads) */
  profiles?: { site_id?: string; domain?: string; author_name?: string; author_job_title?: string; author_bio?: string }[];
  /** AIR (P6): seo_cache rows of kind 'air' (the kill switch, the protect lists) */
  air_cache?: { key?: string; kind?: string; site_id?: string; value?: unknown }[];
  /** RANK PROTECTION (C8): seo_rank_protect rows, seo_keyword_state rows (null = could not be read), seo_rank_decisions rows, the seo_cache rp:kill rows */
  rank_protect?: Record<string, unknown>[] | null;
  keyword_state?: Record<string, unknown>[] | null;
  rank_decisions?: Record<string, unknown>[];
  rp_cache?: Record<string, unknown>[] | null;
}

/** One website's input from the engine's own rows: pages a week from seo_cadence (`off` = 0), the AI quota from seo_monitors. */
export function cadenceInputFromTables(t: CadenceTables, o: { siteId?: string; domain?: string; estPageUsd?: number; services?: string[]; competitors?: string[] } = {}): CadenceInput {
  const site = (t.sites ?? []).find((s) => (o.siteId && s.site_id === o.siteId) || (o.domain && normD(s.domain) === normD(o.domain))) ?? (t.sites ?? [])[0] ?? { domain: o.domain ?? '' };
  const domain = normD(site.domain || o.domain);
  const siteId = site.site_id || o.siteId || 'site_' + domain.replace(/[^a-z0-9]+/g, '-');
  const mine = <T extends { site_id?: string; domain?: string }>(rows: T[] | undefined) => (rows ?? []).filter((r) => r && (r.site_id === siteId || normD(r.domain) === domain));
  const cad = mine(t.cadence)[0];
  const pages = cad ? (lc(cad.status || 'active') === 'off' ? 0 : Number(cad.pages_per_week) || 0) : null;
  const mon = mine(t.monitors)[0] ?? null;
  return {
    domain,
    siteId,
    siteStatus: S(site.status) || 'active',
    country: S(site.country),
    pagesPerWeek: pages,
    ladders: (t.ladders ?? []).filter((l) => normD(l.domain) === domain),
    queries: t.query_history ?? [],
    trends: t.trends ?? [],
    logs: t.content_log ?? [],
    settings: (t.ladder_settings ?? []).filter((r) => r.site_id === siteId || normD(r.domain) === domain),
    history: t.ranks ?? [],
    aiTargets: [...(t.ai_targets ?? []), ...(t.ai_targets_writing ?? [])],
    aiPagesPerMonth: aiQuotaOf(mon),
    pages: t.pages ?? [],
    indexRows: (t.index_pages ?? []) as Record<string, unknown>[],
    services: servicesOf(site, o.services ?? []),
    declaredServices: declaredServicesOf(site, o.services ?? []),
    navPages: navPagesOf(site),
    competitors: competitorsOf(site, mon, o.competitors ?? []),
    aiBrands: t.ai_brands ?? [],
    skips: t.skips ?? [],
    cycleJobs: (t.cycle_jobs ?? []).filter((r) => r && (!r.site_id || r.site_id === siteId)),
    estPageUsd: o.estPageUsd,
    // P1: the engine's own readiness reading (its seo_profiles row and the facts on its seo_sites row)
    readiness: contentReadiness({ profile: mine(t.profiles)[0] ?? null, businessFacts: site.business_facts }),
    // AIR (P6): the mode and the reserve from seo_monitors, the kind-'air' cache rows (empty = off: today's plan)
    aiRankMode: mon?.ai_rank_mode,
    aiRankReserve: mon?.ai_rank_reserve,
    aiRankCache: t.air_cache ?? [],
    // RANK PROTECTION (C8): absent = off
    ...(t.rank_protect !== undefined ? { rankProtect: { switchRows: t.rank_protect, states: t.keyword_state === undefined ? [] : t.keyword_state, decisions: t.rank_decisions ?? [], ...(t.rp_cache !== undefined ? { killRows: t.rp_cache } : {}) } } : {}),
  };
}

/** The Manual Run input of the engine (the fixture's `trigger`) as the mirror's trigger. */
export function triggerOf(t: Record<string, unknown> | null | undefined): CadenceTrigger {
  const x = t ?? {};
  const isCycle = lc(x.trigger) === 'cycle';
  // F-KW: ANY `preview: true` is a preview (with or without a cycle), and writes nothing
  const preview = x.preview === true || lc(x.preview) === 'true' || (isCycle && lc(x.job) === 'preview');
  if (isCycle) return { kind: 'cycle', cycleKey: S(x.cycle_key), scheduledFor: S(x.scheduled_for), preview };
  if (S(x.domain) || S(x.site_id))
    return { kind: 'on_demand', preview, force: !preview && (x.force === true || lc(x.force) === 'true'), ...(x.pages != null && x.pages !== '' ? { pages: Number(x.pages) } : {}) };
  return { kind: 'batch', preview };
}

/**
 * The forecast's question (shared/src/autopilot.ts `writing`, plan §5.4): does a ladder the client chose (or, at level 3, one we
 * announced) still have a page to write in Auto mode? Levels 1 and 2 write nothing else on their own. Pure.
 */
export function chosenLadderWriting(ladders: LadderRow[], settings: LadderSettingsRow[], level: AutopilotLevel): boolean {
  const cfg = cadenceSiteConfig(settings);
  const settingOf = new Map(settings.filter((r) => r.ladder_id && String(r.ladder_id) !== LADDER_SITE_ROW).map((r) => [String(r.ladder_id), r]));
  const planned = new Set(ladders.filter((l) => l && l.ladder_id && l.keyword && S(l.status || 'planned') === 'planned').map((l) => l.ladder_id));
  for (const id of planned) {
    const st = settingOf.get(String(id));
    const mode = st && (lc(st.mode) === 'auto' || lc(st.mode) === 'manual') ? lc(st.mode) : cfg.mode;
    const status = st && (STATUSES as readonly string[]).includes(lc(st.status)) ? lc(st.status) : 'active';
    // F-KW: the settings row names the chooser, else the ladder's own rows (the ladder run writes chosen_by on them first)
    const chosen = lc(st?.chosen_by) || (ladders.filter((l) => l && l.ladder_id === id).map((l) => lc(l.chosen_by)).find(Boolean) ?? '');
    if (mode === 'auto' && (status === 'active' || status === 'queued') && (CLIENT_CHOSEN.has(chosen) || (chosen === 'system_announced' && level === 3))) return true;
  }
  return false;
}

/**
 * CR17-I (client report 2026-11-17, M2): how many pages the keyword ladders the autopilot writes on its own (the ones chosenLadderWriting
 * counts) still have to write: their planned rungs. The credit forecast never forecasts more pages than this from the ladders (it was two a
 * week whatever was left). Pure.
 */
export function chosenLadderPagesLeft(ladders: LadderRow[], settings: LadderSettingsRow[], level: AutopilotLevel): number {
  const cfg = cadenceSiteConfig(settings);
  const settingOf = new Map(settings.filter((r) => r.ladder_id && String(r.ladder_id) !== LADDER_SITE_ROW).map((r) => [String(r.ladder_id), r]));
  let left = 0;
  for (const id of new Set(ladders.filter((l) => l && l.ladder_id && l.keyword).map((l) => String(l.ladder_id)))) {
    const st = settingOf.get(id);
    const mode = st && (lc(st.mode) === 'auto' || lc(st.mode) === 'manual') ? lc(st.mode) : cfg.mode;
    const status = st && (STATUSES as readonly string[]).includes(lc(st.status)) ? lc(st.status) : 'active';
    const chosen = lc(st?.chosen_by) || (ladders.filter((l) => l && String(l.ladder_id) === id).map((l) => lc(l.chosen_by)).find(Boolean) ?? '');
    if (!(mode === 'auto' && (status === 'active' || status === 'queued') && (CLIENT_CHOSEN.has(chosen) || (chosen === 'system_announced' && level === 3)))) continue;
    left += ladders.filter((l) => l && String(l.ladder_id) === id && l.keyword && S(l.status || 'planned') === 'planned').length;
  }
  return left;
}
