// RANK PROTECTION C1.3 (2026-12-15, contract n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md): ONE rule for "this search dropped",
// for every site and every screen.
//
// Why: techand.ai read "ms 365 erp: not in the top 50" after a single weekly reading that was a measurement artefact (a results page
// full of Google redirect links; two live reads minutes apart gave #46 and #12; Search Console said the page was improving). Every app
// surface turned one raw reading into a drop. Now a drop counts only when it is CONFIRMED:
// - the latest two readings, on different days, are BOTH worse than the fall line of the reading before them (fallLineOf: the line
//   depends on where the page stood, so a page at #2 falls sooner than a page at #18; a page beyond #20 never "drops", it only moves);
// - an unread reading (-1), a poisoned one (its stored results page holds Google redirect links) and one taken before the page went live
//   are not readings;
// - and it is never a drop when the two readings' stored top 10s share fewer than half their pages ("the whole results page changed"):
//   the same measurement as the engine's RS.churn (v5/code/_rank_serp.js), checked by a parity test against the kit.
// A single reading past the line is said as such ("Not found in this week's check (one reading)"), never as a drop. Gains are unchanged.
// The engine's rank tracker callback carries its own `confirmed_drops` (package E2); the callback readers prefer it (callbackDropsOf).
// The movement label with the rule applied is tracked-keywords.ts confirmedMoveOf (the board's).
// RP C1.3 read method (2026-12-16): the engine now sends resolve_poisoned_results explicitly (DataForSEO changes its default on 2026-12-21)
// and stamps every reading with read_method ('' before, 'pr1' after). A reading is compared only with earlier readings of the SAME method:
// the newest reading against an earlier one of another kind is "not compared" (no climb, no drop), said with READ_METHOD_NOTE, the
// engine's own words (v5/code/_read_method.js RM.NOTE).
// RP fix-kit (2026-12-16, review REVIEW_SEO H1 / H6 / M6): the baseline is the position held in at least 2 of the up to 3 readings before the
// latest two (never one reading: "ms 365 erp" 30, 39, -1, 0, 32, 0, 5, 0, 0 is no drop any more); each fallen results page is compared with
// the baseline's page; Search Console's own figure for the search (when the caller passes it) can contradict a drop; a reading with no
// stamp taken on or after READ_METHOD_SWITCH_DATE counts as 'pr1'. The engine's RPT.dropOf (v5/code/_rp_tracker.js) gives the same answer
// on every case of n8n/seo-agent/harness/rank_drop_cases.json (rank-drop.parity.test.ts).
// RP fix-kit2 (2026-12-16, REVIEW_VERIFY M-1 / L-1 / L-2): Search Console's figure is the one known when the newest reading was taken
// (googleAsOf: rows checked at or before it, newest period, most impressions), so the app and the weekly report judge by the same period
// (the Rank Tracker runs before the Site Tracker, so that is usually LAST week's period: a one-week lag, on both sides). Both read the newest
// DROP_RULE.googleRowsPerSite rows of the website's domain. Right after a change of read method with no baseline of the new method:
// `few_since_switch`. The server annotates every reading with the overlaps of up to EARLIER_N earlier readings (the deepest baseline the rule
// can use, a seeded one, sits 6 back).

/** One stored reading. `top` / `overlapPrev` come from the stored results page (server rankSeries); absent on older readings. */
export interface RankReading {
  checkedAt: string;
  /** > 0 the position, 0 = not found in the results read, -1 = the check could not read the results (not a reading) */
  position: number;
  /** taken before the page went live (never counted) */
  beforePublish?: boolean;
  /** the stored results page held Google redirect links (SERP-GOTO, 2026-10-30 to 2026-11-07): not a reading of the page */
  poisoned?: boolean;
  /** the stored top 10, as overlap keys (serpTopOf); only set where the caller has it at hand */
  top?: SerpTop | null;
  /** the share (0..1) of this reading's top 10 that was in the top 10 of the reading at `overlapPrevAt` (server-side, small to ship) */
  overlapPrev?: number;
  overlapPrevAt?: string;
  /** the overlaps of this reading's top 10 with the 2nd to 4th earlier readings that count (server-side, for the baseline comparison) */
  overlapEarlier?: { at: string; overlap: number }[];
  /** how the results were read ('' / absent = before 2026-12-16, 'pr1' = after); different methods are never compared */
  readMethod?: string;
}

// ---------- the read method (RP C1.3) ----------

/** The plain note for a reading that is not compared with earlier ones (the engine's RM.NOTE, word for word). */
export const READ_METHOD_NOTE = "We improved how we read Google's results this week, so this week's position is not compared with earlier ones.";
/** The short form beside a position in a table. */
export const READ_METHOD_LABEL = "not compared: we improved how we read Google's results";
/** RP fix-kit H6: DataForSEO resolves poisoned results by default from this day, whatever an old build sent (RM.SWITCH_DATE). */
export const READ_METHOD_SWITCH_DATE = '2026-12-21';
type MethodLike = { readMethod?: string; checkedAt?: string } | null | undefined;
/** How a reading was taken: its stamp; with none, 'pr1' on or after READ_METHOD_SWITCH_DATE, else '' (the engine's RM.of). */
export const readMethodOf = (h: MethodLike): string => {
  const s = String(h?.readMethod ?? '').trim();
  if (s) return s;
  const d = String(h?.checkedAt ?? '').trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= READ_METHOD_SWITCH_DATE ? 'pr1' : '';
};
/** Two readings taken the same way (the absent method is '' before the switch date, 'pr1' from it). */
export const sameReadMethod = (a: MethodLike, b: MethodLike): boolean => readMethodOf(a) === readMethodOf(b);

// ---------- the fall line ----------

/**
 * The fall line of a baseline position B (contract C5.5): B 1-3 -> worse than max(B+3, 6); B 4-10 -> worse than max(B+5, 11);
 * B 11-20 -> worse than max(B+8, 21); B > 20 (or not found) -> null: never a drop, only a line on the chart.
 */
export function fallLineOf(b: number | null | undefined): number | null {
  if (b == null || !Number.isFinite(b) || b <= 0) return null;
  if (b <= 3) return Math.max(b + 3, 6);
  if (b <= 10) return Math.max(b + 5, 11);
  if (b <= 20) return Math.max(b + 8, 21);
  return null;
}

/** Past the line: not found (0), or a position worse than the line. */
export const pastLine = (p: number, line: number | null): boolean => line != null && (p === 0 || p > line);

// ---------- the results page overlap (parity with RS.churn) ----------

/** One stored results page, ready to compare: its entries by position, with the address key and the site. */
export interface SerpTop {
  top: { p: number; k: string; h: string }[];
  device: string;
  /** an address recovered from Google's breadcrumb only (SERP-GOTO): pages are then compared by site */
  approx: boolean;
}

const S = (v: unknown) => String(v == null ? '' : v).trim();
// the engine's urlKey / bare / hostOf (v5/code/_rank_serp.js), and SU.REDIR (v5/code/_serp_url.js)
const urlKey = (u: unknown) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
const bare = (v: unknown) => S(v).toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/^www\./, '');
const hostOf = (u: unknown) => bare((S(u).match(/^https?:\/\/([^/?#]+)/i) || [])[1] || '');
const REDIR = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:goto|url|search\/url|aclk)(?=[?/#]|$)|bing\.com\/ck\/a(?=[?/#]|$))/i;
/** A Google (or Bing) redirect link: a result whose site the reading could not see. */
export const isRedirectUrl = (u: unknown) => REDIR.test(S(u));
/** The engine compares at most the top 10 (RS.CTR has 10 entries). */
const MAX_DEPTH = 10;
/** Fewer results than this kept in both readings: nothing can be compared (RS.CHURN.min_depth). */
export const OVERLAP_MIN_DEPTH = 5;
/** Below this share of shared pages the whole results page changed (RS.CHURN.high_pct: half the page). */
export const PAGE_CHANGED_BELOW = 0.5;

type SnapLike = { unavailable?: unknown; device?: unknown; top?: unknown } | null;
const unpack = (v: unknown): SnapLike => {
  if (v && typeof v === 'object') return v as SnapLike;
  try {
    const o = JSON.parse(S(v) || 'null');
    return o && typeof o === 'object' ? (o as SnapLike) : null;
  } catch {
    return null;
  }
};

/** A stored snapshot (`snapshot_json`, the packed string or the object) holds Google redirect links (RS.poisonedSnap). */
export function poisonedSnapshot(v: unknown): boolean {
  const x = unpack(v);
  return !!x && Array.isArray(x.top) && x.top.some((e) => !!e && isRedirectUrl((e as { u?: unknown }).u));
}

/** The comparable results page of a stored snapshot, or null when it is missing, unreadable, poisoned or empty (RS.churn's snapOf). */
export function serpTopOf(v: unknown): SerpTop | null {
  const x = unpack(v);
  if (!x || x.unavailable || poisonedSnapshot(x)) return null;
  const list = Array.isArray(x.top) ? (x.top as { p?: unknown; u?: unknown; x?: unknown }[]) : [];
  const top = list.map((e) => ({ p: Number(e && e.p) || 0, k: urlKey(e && e.u), h: hostOf(e && e.u), x: !!(e && e.x) })).filter((e) => e.p > 0 && e.k);
  return top.length ? { top: top.map(({ p, k, h }) => ({ p, k, h })), device: S(x.device) || 'desktop', approx: top.some((e) => e.x) } : null;
}

/**
 * The share of the newer reading's top results that were in the older reading's top results, over the depth both kept (at most 10).
 * Null when it cannot be told (a page missing or unreadable, different devices, fewer than 5 results in both). Same measurement as
 * RS.churn: overlap = 1 - entered / depth.
 */
export function serpOverlap(older: SerpTop | null | undefined, newer: SerpTop | null | undefined): number | null {
  if (!older || !newer || older.device !== newer.device) return null;
  const approx = older.approx || newer.approx;
  const keyOf = (e: SerpTop['top'][number]) => (approx ? e.h || e.k : e.k);
  const depth = Math.min(older.top.length, newer.top.length, MAX_DEPTH);
  if (depth < OVERLAP_MIN_DEPTH) return null;
  const a = new Set(older.top.filter((e) => e.p <= depth).map(keyOf));
  const entered = newer.top.filter((e) => e.p <= depth && !a.has(keyOf(e))).length;
  return Math.round((1 - entered / depth) * 1000) / 1000;
}

// ---------- the readings that count ----------

const dayOf = (s: string) => String(s ?? '').slice(0, 10);

/** The readings that count, oldest first, one per day (the newest of a day): unread, poisoned and pre-launch checks left out. */
export function readingsOf(history: readonly RankReading[] | null | undefined): RankReading[] {
  const ok = [...(history ?? [])]
    .filter((h) => h && h.checkedAt && Number.isFinite(h.position) && h.position >= 0 && !h.poisoned && !h.beforePublish)
    .sort((a, b) => a.checkedAt.localeCompare(b.checkedAt));
  const out: RankReading[] = [];
  for (const h of ok) {
    if (out.length && dayOf(out[out.length - 1].checkedAt) === dayOf(h.checkedAt)) out[out.length - 1] = h;
    else out.push(h);
  }
  return out;
}

/**
 * The server's annotation of a stored series (rankSeries): each reading that counts gets the overlap of its top 10 with the previous
 * reading that counts, and (RP fix-kit H1) with the 2nd to 4th earlier ones, so the board, the ladder and the recommendations can tell
 * "the whole results page changed" against the baseline's page without shipping the pages. Returns one entry per input reading, in the
 * input order.
 */
export function overlapAnnotations(rows: readonly { checkedAt: string; position: number; snapshot?: unknown; poisoned?: boolean }[]): { overlapPrev?: number; overlapPrevAt?: string; overlapEarlier?: { at: string; overlap: number }[] }[] {
  const tops = rows.map((r) => (r.poisoned ? null : serpTopOf(r.snapshot)));
  const counted = readingsOf(rows.map((r, i) => ({ checkedAt: r.checkedAt, position: r.position, poisoned: r.poisoned, idx: i }) as RankReading & { idx: number })) as (RankReading & { idx: number })[];
  const out: { overlapPrev?: number; overlapPrevAt?: string; overlapEarlier?: { at: string; overlap: number }[] }[] = rows.map(() => ({}));
  for (let j = 1; j < counted.length; j++) {
    const o: { overlapPrev?: number; overlapPrevAt?: string; overlapEarlier?: { at: string; overlap: number }[] } = {};
    const ov = serpOverlap(tops[counted[j - 1].idx], tops[counted[j].idx]);
    if (ov != null) Object.assign(o, { overlapPrev: ov, overlapPrevAt: counted[j - 1].checkedAt });
    const earlier: { at: string; overlap: number }[] = [];
    for (let k = 2; k <= EARLIER_N && j - k >= 0; k++) {
      const e = serpOverlap(tops[counted[j - k].idx], tops[counted[j].idx]);
      if (e != null) earlier.push({ at: counted[j - k].checkedAt, overlap: e });
    }
    if (earlier.length) o.overlapEarlier = earlier;
    out[counted[j].idx] = o;
  }
  return out;
}
/** how many earlier readings the server compares each reading with: the previous one plus every baseline reading the rule can use (a
 *  seeded baseline of the old method sits up to 6 back from the newest reading; RP fix-kit2 L-2: the engine compares any of them) */
const EARLIER_N = 8;

/** The overlap between two readings that count: their own pages when both carry them, else the server's annotations on the newer one. */
function overlapBetween(older: RankReading, newer: RankReading): number | null {
  if (older.top && newer.top) return serpOverlap(older.top, newer.top);
  if (newer.overlapPrev != null && newer.overlapPrevAt === older.checkedAt) return newer.overlapPrev;
  const e = (newer.overlapEarlier ?? []).find((x) => x && x.at === older.checkedAt);
  return e ? e.overlap : null;
}

/**
 * RP C1.3: the readings that count, of the newest reading's method only (readingsOf on that method's readings), and whether an earlier
 * reading of another method was left out. `changed` with a single reading left = the newest reading is "not compared".
 */
export function sameMethodReadings(history: readonly RankReading[] | null | undefined): { readings: RankReading[]; changed: boolean } {
  const all = readingsOf(history);
  const last = all[all.length - 1];
  if (!last) return { readings: all, changed: false };
  const readings = readingsOf((history ?? []).filter((h) => h && sameReadMethod(h, last)));
  return { readings, changed: readings.length < all.length };
}

/** RP C1.3: the newest reading has no earlier reading of its own method but one of another: it is not compared (no move of any kind). */
export function readMethodChanged(history: readonly RankReading[] | null | undefined): boolean {
  const m = sameMethodReadings(history);
  return m.changed && m.readings.length === 1;
}

// ---------- the confirmed drop ----------

export type DropReason =
  /** two readings in a row past the line of the position held before them: a drop */
  | 'confirmed'
  /** only the newest reading is past the line (or it is a single not-found reading) */
  | 'one_reading'
  /** both past the line, but a fallen results page shares fewer than half its pages with the baseline's page (or with the other) */
  | 'page_changed'
  /** the baseline is beyond #20 or not found: never a drop, only a line */
  | 'deep'
  /** the readings stay within the line */
  | 'within_line'
  /** fewer than two readings */
  | 'too_few'
  /** RP C1.3: the newest reading was taken another way than the readings before it: not compared */
  | 'method_changed'
  /** RP fix-kit H1: both lower than the one earlier reading there is, but no baseline of several readings yet */
  | 'few_before'
  /** RP fix-kit H1: Search Console's own figure for the search holds within the line (and is not moving down): not a drop */
  | 'google_disagrees'
  /** RP fix-kit2 L-1: the read method changed and the new method has no baseline of several checks yet (none seeded from Search Console) */
  | 'few_since_switch';

/** Search Console's own figure for the search (the Site Tracker's newest period; all countries is enough), for confirmedDropOf. */
export interface DropGoogleFigure {
  position: number | null;
  impressions: number | null;
  prevPosition?: number | null;
  prevImpressions?: number | null;
  /** 'YYYY-MM-DD', the period's last day; a figure older than 21 days before the newest reading is not used */
  periodEnd?: string;
  /** RP fix-kit2 M-1: every row of the search (googleFigureOf), so the rule takes the one known when the newest reading was taken */
  rows?: { position: number | null; impressions: number | null; prevPosition: number | null; prevImpressions: number | null; periodEnd: string; knownAt: string }[];
}

/**
 * One Search Console row of seo_query_history: as stored (snake case, QueryRow) or as the app serves it (camel case, QueryPoint). Only the
 * fields the figure needs.
 */
export interface GoogleQueryRowLike {
  query?: unknown;
  domain?: unknown;
  error?: unknown;
  position?: unknown;
  impressions?: unknown;
  period_end?: unknown;
  periodEnd?: unknown;
  prev_position?: unknown;
  prevPosition?: unknown;
  prev_impressions?: unknown;
  prevImpressions?: unknown;
  checked_at?: unknown;
  checkedAt?: unknown;
}

// the engine's N (Number, else null: a stored null reads 0, a missing field null), RST.norm and RPT.normD, word for word
const engineN = (v: unknown): number | null => (Number.isFinite(Number(v)) ? Number(v) : null);
const searchNorm = (kw: unknown) => S(kw).toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
const siteNorm = (x: unknown) => S(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '');
const pick = (r: GoogleQueryRowLike, snake: keyof GoogleQueryRowLike, camel: keyof GoogleQueryRowLike): unknown => (r[snake] !== undefined ? r[snake] : r[camel]);

/**
 * RP fix-app2 (REVIEW_SEO H1, contract C1.3): Search Console's own figure for one search, built exactly as the engine builds the figure it
 * passes to its drop rule (RPT.gscOf, v5/code/_rp_tracker.js): the rows of that search (the engine's word normalisation; the website's rows
 * only when they name a website), the newest period, and within it the row with most impressions; all countries and pages together, as the
 * engine reads it. Null when Search Console has no row for the search. Every app screen passes this to confirmedDropOf, so the app and the
 * weekly rank report give one answer when Google disagrees with our checks.
 */
export function googleFigureOf(rows: readonly GoogleQueryRowLike[] | null | undefined, keyword: string, domain?: string | null): DropGoogleFigure | null {
  const k = searchNorm(keyword);
  const dom = siteNorm(domain);
  if (!k) return null;
  const mine = (rows ?? []).filter((q) => q && !q.error && searchNorm(q.query) === k && (!dom || !S(q.domain) || siteNorm(q.domain) === dom));
  if (!mine.length) return null;
  const end = (q: GoogleQueryRowLike) => S(pick(q, 'period_end', 'periodEnd'));
  const last = mine.reduce((a, q) => (end(q) > end(a) || (end(q) === end(a) && (engineN(q.impressions) || 0) > (engineN(a.impressions) || 0)) ? q : a));
  return {
    position: engineN(last.position),
    impressions: engineN(last.impressions),
    prevPosition: engineN(pick(last, 'prev_position', 'prevPosition')),
    prevImpressions: engineN(pick(last, 'prev_impressions', 'prevImpressions')),
    periodEnd: end(last),
    rows: mine.map((q) => ({
      position: engineN(q.position),
      impressions: engineN(q.impressions),
      prevPosition: engineN(pick(q, 'prev_position', 'prevPosition')),
      prevImpressions: engineN(pick(q, 'prev_impressions', 'prevImpressions')),
      periodEnd: end(q),
      knownAt: S(pick(q, 'checked_at', 'checkedAt')) || end(q),
    })),
  };
}

const msOf = (v: unknown): number | null => {
  const s = S(v);
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s);
  return Number.isFinite(t) ? t : null;
};
/**
 * RP fix-kit2 M-1 (the engine's RPT.asOf): the figure Search Console had given by `at` (the newest reading's time): among the rows known by
 * then, the newest period and its row with most impressions. A figure without rows is used as it is; none known by then: null.
 */
export function googleAsOf(g: DropGoogleFigure | null | undefined, at: string | null | undefined): DropGoogleFigure | null {
  if (!g || !Array.isArray(g.rows)) return g ?? null;
  const t = msOf(at);
  if (t == null) return g.rows.length ? g : null;
  const known = g.rows.filter((q) => { const k = msOf(q.knownAt); return k != null && k <= t; });
  if (!known.length) return null;
  const last = known.reduce((a, q) => (q.periodEnd > a.periodEnd || (q.periodEnd === a.periodEnd && (q.impressions || 0) > (a.impressions || 0)) ? q : a));
  return { position: last.position, impressions: last.impressions, prevPosition: last.prevPosition, prevImpressions: last.prevImpressions, periodEnd: last.periodEnd };
}

/** How the baseline of a drop was found, in the words "How we know" uses ('' when there is nothing to say). */
export function dropBaselineWords(c: Pick<ConfirmedDrop, 'baseline' | 'baselineSrc'>): string {
  if (c.baseline == null || !(c.baseline > 0)) return '';
  if (c.baselineSrc === 'seeded') return `about #${c.baseline} in our earlier checks, which Search Console agrees with`;
  if (c.baselineSrc === 'readings') return `about #${c.baseline} in at least 2 of our earlier checks`;
  return `about #${c.baseline}`;
}

export interface ConfirmedDrop {
  drop: boolean;
  reason: DropReason;
  /** the position held in the readings before the latest two (the one the line is drawn from) */
  baseline: number | null;
  /** 'readings' (same method), 'seeded' (the old method's readings, Search Console agreeing) or '' */
  baselineSrc?: '' | 'readings' | 'seeded';
  line: number | null;
  /** the latest reading and the one before it (0 = not found) */
  latest: number | null;
  previous: number | null;
  latestAt: string | null;
  /** the results pages: the smallest share of pages in both (fallen vs baseline, and the two fallen ones); null = could not be told */
  overlap: number | null;
  /** plain words ('' when there is nothing to say) */
  label: string;
}

/** The single not-found reading, in the words every screen uses. */
export const ONE_READING_NOT_FOUND = "Not found in this week's check (one reading)";
/** RP fix-kit2 L-1: the words of `few_since_switch` */
export const FEW_SINCE_SWITCH = "Not enough checks since we changed how we read Google's results";

/** the rule's numbers (the engine's RPT.DROP + RST.CONFIG.agree_places / thin.cur_min_impr / climb_places) */
export const DROP_RULE = { baseN: 3, baseMin: 2, baseDays: 120, googleMinImpressions: 4, agreePlaces: 12, googleToward: 3, googleStaleDays: 21, googleRowsPerSite: 4000 } as const;

const dayDiff = (a: string, b: string): number | null => {
  const x = Date.parse(`${dayOf(a)}T00:00:00Z`), y = Date.parse(`${dayOf(b)}T00:00:00Z`);
  return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 864e5) : null;
};
/** the position held by at least 2 of the readings (the second best; not found = worse than any position); null when that is not found */
const heldBy2 = (ps: number[]): number | null => {
  const a = ps.map((p) => (p > 0 ? p : Infinity)).sort((m, k) => m - k);
  return a.length >= 2 && Number.isFinite(a[1]) ? a[1] : null;
};
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const gUsable = (g: DropGoogleFigure | null | undefined): g is DropGoogleFigure =>
  !!g && (num(g.position) ?? 0) > 0 && (num(g.impressions) ?? 0) >= DROP_RULE.googleMinImpressions;

/** The one rule (see the header). Pure. `opts.google`: Search Console's figure for the search, when the caller has it. */
export function confirmedDropOf(history: readonly RankReading[] | null | undefined, opts?: { google?: DropGoogleFigure | null }): ConfirmedDrop {
  // RP C1.3: only readings of the newest reading's method count; none earlier of its kind but one of another = not compared
  const all = readingsOf(history);
  const sm = sameMethodReadings(history);
  const r = sm.readings;
  const n = r.length;
  const L1 = r[n - 1] ?? null;
  const L2 = r[n - 2] ?? null;
  const out = (drop: boolean, reason: DropReason, x: Partial<ConfirmedDrop> = {}): ConfirmedDrop => ({
    drop, reason, baseline: null, baselineSrc: '', line: null, latest: L1 ? L1.position : null, previous: L2 ? L2.position : null, latestAt: L1 ? L1.checkedAt : null, overlap: null, label: '', ...x,
  });
  if (!L1) return out(false, 'too_few');
  const g = googleAsOf(opts?.google ?? null, L1.checkedAt);
  if (sm.changed && n === 1) return out(false, 'method_changed', { label: READ_METHOD_NOTE });
  const before = L2 ? r.slice(0, n - 2).filter((h) => { const d = dayDiff(h.checkedAt, L2.checkedAt); return d != null && d <= DROP_RULE.baseDays; }).slice(-DROP_RULE.baseN) : [];
  let B = before.length >= DROP_RULE.baseMin ? heldBy2(before.map((h) => h.position)) : null;
  let src: '' | 'readings' | 'seeded' = B != null ? 'readings' : '';
  let refs = before;
  // RP fix-kit M6: right after a change of read method, the old method's readings seed the baseline when Search Console agrees with them
  if (L2 && before.length < DROP_RULE.baseN) {
    const m = readMethodOf(L1);
    const old = all.filter((h) => readMethodOf(h) !== m && h.checkedAt < L2.checkedAt).slice(-DROP_RULE.baseN);
    const sB = old.length >= DROP_RULE.baseMin ? heldBy2(old.map((h) => h.position)) : null;
    if (sB != null && gUsable(g) && [num(g.prevPosition), num(g.position)].some((p) => p != null && p > 0 && Math.abs(p - sB) <= DROP_RULE.agreePlaces) && (B == null || sB < B)) {
      B = sB;
      src = 'seeded';
      refs = old;
    }
  }
  const line = B != null ? fallLineOf(B) : null;
  const ext: Partial<ConfirmedDrop> = { baseline: B, baselineSrc: src, line };
  if (L2 && line != null && pastLine(L1.position, line) && pastLine(L2.position, line)) {
    // the whole results page changed: each fallen reading against the newest baseline reading that can be compared, and the two together
    const ovs: number[] = [];
    for (const f of [L2, L1]) {
      for (let i = refs.length - 1; i >= 0; i--) { const v = overlapBetween(refs[i], f); if (v != null) { ovs.push(v); break; } }
    }
    const pair = overlapBetween(L2, L1);
    if (pair != null) ovs.push(pair);
    const overlap = ovs.length ? Math.min(...ovs) : null;
    if (overlap != null && overlap < PAGE_CHANGED_BELOW)
      return out(false, 'page_changed', { ...ext, overlap, label: 'The whole results page changed between the checks: not counted as a drop' });
    const fresh = !g?.periodEnd || (() => { const d = dayDiff(String(g.periodEnd), L1.checkedAt); return d != null && d <= DROP_RULE.googleStaleDays; })();
    const gp = gUsable(g) && fresh ? num(g.position) : null;
    const prevOk = g && (num(g.prevPosition) ?? 0) > 0 && (num(g.prevImpressions) == null || (num(g.prevImpressions) ?? 0) >= DROP_RULE.googleMinImpressions);
    const gDown = gp != null && prevOk && gp - (num(g!.prevPosition) ?? 0) >= DROP_RULE.googleToward;
    if (gp != null && gp <= line && !gDown)
      return out(false, 'google_disagrees', { ...ext, overlap, label: `Search Console shows it at about #${Math.round(gp)}: not counted as a drop` });
    const label = L1.position === 0 ? `Not in the top 50 in the last two checks (was about #${B})` : `Down from about #${B} to #${L1.position}, seen in two checks in a row`;
    return out(true, 'confirmed', { ...ext, overlap, label });
  }
  // the newest reading alone past the line of the one before it (or a single not-found reading): said as one reading, never a drop
  const prevLine = L2 ? fallLineOf(L2.position) : null;
  if (L1.position === 0 && (!L2 || L2.position > 0)) return out(false, 'one_reading', { ...ext, line: prevLine, label: ONE_READING_NOT_FOUND });
  if (L2 && pastLine(L1.position, prevLine)) return out(false, 'one_reading', { ...ext, line: prevLine, label: `#${L1.position} in this week's check (one reading)` });
  if (!L2) return out(false, 'too_few', ext);
  // RP fix-kit2 L-1: readings of the other method within baseDays before the pair, no baseline of the new one (none seeded), and the pair
  // past the line of the newest of them (it would read as a fall): too few checks since the switch, never "within normal movement"
  const olds = all.filter((h) => readMethodOf(h) !== readMethodOf(L1) && h.checkedAt < L2.checkedAt && (dayDiff(h.checkedAt, L2.checkedAt) ?? 0) <= DROP_RULE.baseDays);
  const oLine = olds.length ? fallLineOf(olds[olds.length - 1].position) : null;
  if (oLine != null && B == null && before.length < DROP_RULE.baseMin && pastLine(L1.position, oLine) && pastLine(L2.position, oLine))
    return out(false, 'few_since_switch', { ...ext, label: FEW_SINCE_SWITCH });
  if (B == null && before.length === 1) {
    const l1 = fallLineOf(before[0].position);
    if (l1 != null && pastLine(L1.position, l1) && pastLine(L2.position, l1))
      return out(false, 'few_before', { ...ext, line: l1, label: 'Lower in the last two checks; not enough earlier checks to confirm a drop yet' });
  }
  const deep = (B != null && line == null) || (B == null && before.length >= DROP_RULE.baseMin) || (B == null && before.length === 1 && fallLineOf(before[0].position) == null);
  return out(false, deep ? 'deep' : 'within_line', ext);
}

// ---------- the engine's callback ----------

/**
 * The drops of a rank tracker callback, best list first: `confirmed_drops` (engine, two readings), else `own_drops` (moves larger than
 * the results page's own churn), else `drops` (every five-place fall). Each entry is the engine's line ("kw (#a -> #b; note)") or an object
 * with `keyword`. `source` = which list was read; null when the payload has none.
 */
export function callbackDropsOf(p: Record<string, unknown> | null | undefined): { list: unknown[]; source: 'confirmed' | 'own' | 'raw' } | null {
  const x = p ?? {};
  if (Array.isArray(x.confirmed_drops)) return { list: x.confirmed_drops, source: 'confirmed' };
  if (Array.isArray(x.own_drops)) return { list: x.own_drops, source: 'own' };
  if (Array.isArray(x.drops)) return { list: x.drops, source: 'raw' };
  return null;
}

/** Is this keyword in the callback's drop list (an object's `keyword`, or a line starting with the keyword and " (")? */
export function inDropList(list: readonly unknown[], keyword: string): boolean {
  const k = S(keyword).toLowerCase();
  if (!k) return false;
  return list.some((e) => {
    if (e && typeof e === 'object') return S((e as { keyword?: unknown }).keyword).toLowerCase() === k;
    const line = S(e).toLowerCase();
    return line === k || line.startsWith(`${k} (`);
  });
}
