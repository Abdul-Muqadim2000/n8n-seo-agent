import { LRU } from './ladder-rules';
import { confirmedDropOf, ONE_READING_NOT_FOUND, READ_METHOD_LABEL, readMethodChanged, type DropGoogleFigure, type RankReading } from './rank-move';

// CR17-I (client report 2026-11-17, F8): what "tracked keywords" means, once, for every screen and report.
//
// The client read "0 keywords tracked" on the tracking report, "of 7 keywords tracked" on the Overview, and 12 rows in the weekly report's
// "Tracked keywords" table: three screens counted three different lists (the client's own list in the engine, the app's own list plus every
// ladder row, ladder pages plus written pages).
//
// The definition: TRACKED KEYWORDS = the searches we check on Google every week = the keywords of your keyword ladders (their rungs still
// in play) + your own list, after the keyword fit gate, each search counted once (two spellings of one search are one search: LRU.sameSearch).
// Written pages that are not ladder pages are "pages we follow" in Search Console: a separate count, never part of the tracked total.
// The engine's weekly report mirrors the count (v5/code/Site_Report.js "Keywords we check on Google").

/** Ladder rungs that are no longer checked: set aside by the fit gate, stopped by the owner, merged into another page. */
export const UNTRACKED_RUNG_STATUSES: readonly string[] = ['set_aside', 'stopped', 'merged', 'archived'];

export interface TrackedKeywordInput {
  /** the website's own keyword list (Settings > Tracking) */
  own: readonly string[];
  /** the rungs of its keyword ladders */
  ladder: readonly { keyword: string; status?: string | null }[];
  /** written pages that are not ladder pages (their keywords), followed in Search Console */
  pages?: readonly { keyword: string }[];
  /** the keyword fit gate for this website (fitGate with its context): false = not checked; absent = every keyword passes */
  fits?: (keyword: string) => boolean;
  /** CR23 fix round (R3): the website's market (ISO-2 or country name): one search in its own country's words, as the engine's Site Plan */
  market?: string | null;
}

export interface TrackedKeywordSet {
  /** the searches we check every week, each once, ladder keywords first */
  keywords: { keyword: string; source: 'ladder' | 'own' }[];
  /** how many of them come from the keyword ladders and from your own list (a search in both counts as a ladder search) */
  fromLadders: number;
  fromYourList: number;
  total: number;
  /** written pages we follow in Search Console that are not one of the searches above */
  pagesFollowed: number;
}

const clean = (k: unknown) => String(k ?? '').trim().replace(/\s+/g, ' ');

/** The one definition (see the header). Pure. */
export function trackedKeywordsOf(input: TrackedKeywordInput): TrackedKeywordSet {
  const out: { keyword: string; source: 'ladder' | 'own' }[] = [];
  const mk = String(input.market ?? '');
  const has = (k: string) => out.some((x) => x.keyword.toLowerCase() === k.toLowerCase() || LRU.sameSearch(x.keyword, k, mk));
  const fits = input.fits ?? (() => true);
  for (const r of input.ladder) {
    const k = clean(r.keyword);
    if (!k || UNTRACKED_RUNG_STATUSES.includes(String(r.status ?? '').trim().toLowerCase()) || !fits(k) || has(k)) continue;
    out.push({ keyword: k, source: 'ladder' });
  }
  for (const raw of input.own) {
    const k = clean(raw);
    if (!k || !fits(k) || has(k)) continue;
    out.push({ keyword: k, source: 'own' });
  }
  let pagesFollowed = 0;
  const seenPages: string[] = [];
  for (const p of input.pages ?? []) {
    const k = clean(p.keyword);
    if (!k || has(k) || seenPages.some((x) => x.toLowerCase() === k.toLowerCase() || LRU.sameSearch(x, k, mk))) continue;
    seenPages.push(k);
    pagesFollowed++;
  }
  const fromLadders = out.filter((x) => x.source === 'ladder').length;
  return { keywords: out, fromLadders, fromYourList: out.length - fromLadders, total: out.length, pagesFollowed };
}

/** "7 keywords checked on Google: 6 from your keyword ladders, 1 from your list" (or the empty case), the line Settings and reports show. */
export function trackedKeywordsLine(t: Pick<TrackedKeywordSet, 'total' | 'fromLadders' | 'fromYourList'>): string {
  if (!t.total) return 'No keyword checked on Google yet: Search Console queries only';
  const parts = [t.fromLadders ? `${t.fromLadders} from your keyword ladders` : '', t.fromYourList ? `${t.fromYourList} from your list` : ''].filter(Boolean);
  return `${t.total} keyword${t.total === 1 ? '' : 's'} checked on Google${parts.length ? `: ${parts.join(', ')}` : ''}`;
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// TR28-A (tester report 2026-11-28, H4 / H14 / L5): ONE board of positions for every screen.
//
// The tracked-keyword COUNT above was shared, but each screen still built its own list of POSITIONS: the Overview counted every ladder rung
// and every own keyword (set-aside, stopped and merged rungs too, and a search in both lists twice), the Rankings page listed every rung plus
// the own list (11 rows for techand.ai against "of 6 keywords tracked"), the Pipeline added the two lists (12), and "Ranking movers" showed a
// keyword whose last check was a month old as this week's move (techand.ai "dynamics 365 erp system", 0 -> 12 on 2026-10-25, while the same
// search on its ladder read "not in the top 50" on 2026-11-26). The board below is built once, on the server, from the rows the rank tracker
// stored, and every screen reads it:
// - its rows are exactly the tracked keywords (trackedKeywordsOf), each search once, with the freshest reading any of its sources holds;
// - a position counts only when it is recent (RANK_STALE_DAYS); an older one is "no recent check", never a current position;
// - a mover is a search whose newest check is in the latest weekly cycle (RANK_CYCLE_DAYS before the board's newest check), compared with the
//   check before it;
// - a search that comes into the results is labelled by the band it reached ("entered the top 10"), not always "entered the top 50" (L5).

/** A weekly check, with a day of slack: checks this close to the board's newest check belong to the same weekly cycle. */
export const RANK_CYCLE_DAYS = 8;
/** Unpublished pages are checked monthly: a reading older than this is not a current position any more. */
export const RANK_STALE_DAYS = 35;

/** One stored series of checks for a keyword: a ladder rung (with its status) or a keyword of your own list. Desktop checks only. */
export interface RankSource {
  keyword: string;
  source: 'ladder' | 'own';
  status?: string | null;
  ladderId?: string;
  rung?: number;
  /** the checks, any order: position 0 = not in the top 50, -1 = the check failed (skipped), > 0 = the position (rank-move.ts RankReading:
   *  a poisoned reading and the results page overlap ride along for the confirmed-drop rule) */
  history: readonly RankReading[];
  /** RP fix-app2 (REVIEW_SEO H1): Search Console's own figure for the search (rank-move.ts googleFigureOf), passed to the drop rule as
   *  the engine passes it; absent / null = none */
  google?: DropGoogleFigure | null;
}

/** RANK PROTECTION C1.3: `unconfirmed` = a fall that is not a confirmed drop (rank-move.ts confirmedDropOf): shown muted, never counted
 *  as a drop or listed as a mover. */
export type RankMoveKind = 'up' | 'down' | 'same' | 'entered' | 'dropped' | 'unconfirmed' | 'unknown';
export interface RankMove {
  kind: RankMoveKind;
  /** places moved (up / down); for entered / dropped, the places gained or lost against position 51 (only used to sort) */
  places: number;
  /** plain words: "up 3 places", "entered the top 10", "left the top 50", "no change" ('' when unknown) */
  label: string;
}

/** The band a position reached, in the words the movement label uses. */
const bandWords = (p: number) => (p <= 3 ? 'the top 3' : p <= 10 ? 'the top 10' : 'the top 50');

/** The one movement rule between two checks (0 = not in the top 50, negative or null = no reading). */
export function rankMoveOf(prev: number | null | undefined, cur: number | null | undefined): RankMove {
  const p = prev != null && prev >= 0 ? prev : null;
  const c = cur != null && cur >= 0 ? cur : null;
  if (c == null) return { kind: 'unknown', places: 0, label: '' };
  if (p == null) return c > 0 ? { kind: 'entered', places: 51 - c, label: `entered ${bandWords(c)}` } : { kind: 'unknown', places: 0, label: '' };
  if (p === 0 && c === 0) return { kind: 'same', places: 0, label: 'no change' };
  if (p === 0) return { kind: 'entered', places: 51 - c, label: `entered ${bandWords(c)}` };
  if (c === 0) return { kind: 'dropped', places: 51 - p, label: 'left the top 50' };
  const d = p - c;
  if (Math.abs(d) < 0.05) return { kind: 'same', places: 0, label: 'no change' };
  const n = Math.round(Math.abs(d) * 10) / 10;
  return { kind: d > 0 ? 'up' : 'down', places: Math.abs(d), label: `${d > 0 ? 'up' : 'down'} ${n} place${n === 1 ? '' : 's'}` };
}

/**
 * RANK PROTECTION C1.3 (2026-12-15): the movement between two readings with the confirmed-drop rule applied (rank-move.ts). With a
 * history whose newest reading was taken another way than the ones before it (read method, 2026-12-16), every move is `unconfirmed`
 * with READ_METHOD_LABEL, a gain too. A fall that
 * is not a confirmed drop (one reading past the line, the whole results page changed, a move within the normal range or below the top 20)
 * is `unconfirmed`, with its reason in the label; gains and steady readings are rankMoveOf's own. Without a history: rankMoveOf.
 */
export function confirmedMoveOf(prev: number | null | undefined, cur: number | null | undefined, history: readonly RankReading[] | null | undefined, opts?: { google?: DropGoogleFigure | null }): RankMove {
  const m = rankMoveOf(prev, cur);
  // RP C1.3: the newest reading was taken another way than the ones before it: not compared (no climb, no drop)
  if (history && m.kind !== 'unknown' && readMethodChanged(history)) return { kind: 'unconfirmed', places: 0, label: READ_METHOD_LABEL };
  if (!history || (m.kind !== 'down' && m.kind !== 'dropped')) return m;
  const c = confirmedDropOf(history, { google: opts?.google ?? null });
  if (c.drop) return m;
  // a single not-found reading only: two not-found readings that Search Console contradicts (or with too few checks before) are said as such
  if (cur === 0 && c.reason === 'one_reading') return { kind: 'unconfirmed', places: m.places, label: ONE_READING_NOT_FOUND };
  // RP fix-kit H1: two more reasons a fall is not a drop (no baseline of several checks yet; Search Console's own figure disagrees)
  const why = c.reason === 'one_reading' ? 'one reading' : c.reason === 'page_changed' ? 'the whole results page changed' : c.reason === 'few_before' ? 'not confirmed yet'
    : c.reason === 'google_disagrees' ? 'Search Console shows it holding'
    : c.reason === 'few_since_switch' ? "not enough checks since we changed how we read Google's results" : c.reason === 'deep' || (prev != null && prev > 20) ? 'outside the top 20' : 'within normal movement';
  return { kind: 'unconfirmed', places: m.places, label: `${m.kind === 'down' ? m.label : 'left the top 50'} (${why})` };
}

export interface RankBoardRow {
  keyword: string;
  source: 'ladder' | 'own';
  ladderId?: string;
  rung?: number;
  /** the newest reading (0 = not in the top 50), null when there is none or it is older than RANK_STALE_DAYS */
  latest: number | null;
  /** the reading before it (null when there is none) */
  previous: number | null;
  /** the date of the newest reading (also when it is too old to count) */
  latestAt: string | null;
  /** the newest check of any kind, failed ones included */
  lastChecked: string | null;
  /** the newest reading is in the board's latest weekly cycle (only these can be movers) */
  thisCycle: boolean;
  move: RankMove;
  /** every stored keyword this search was read under (a ladder rung and an own keyword of one search), lower case */
  readAs: string[];
}

export type RankBucket = 'top3' | 'top10' | 'top20' | 'top50' | 'out' | 'unknown';
export function rankBucketOf(p: number | null | undefined): RankBucket {
  if (p == null || p < 0) return 'unknown';
  if (p === 0 || p > 50) return 'out';
  return p <= 3 ? 'top3' : p <= 10 ? 'top10' : p <= 20 ? 'top20' : 'top50';
}

export interface RankBoard {
  rows: RankBoardRow[];
  /** the tracked-keyword counts (trackedKeywordsOf) */
  total: number;
  fromLadders: number;
  fromYourList: number;
  /** rows per band (exclusive: top10 = 4-10, top20 = 11-20, top50 = 21-50; unknown = never checked or no recent check) */
  buckets: Record<RankBucket, number>;
  /** cumulative: in the top 3, top 10, top 50 */
  top3: number;
  top10: number;
  top50: number;
  /** the newest reading on the board */
  checkedAt: string | null;
  /** rows that moved in the latest weekly cycle, the biggest move first */
  movers: RankBoardRow[];
  up: number;
  down: number;
}

const day = (s: string | null | undefined) => String(s ?? '').slice(0, 10);
const daysBetween = (a: string, b: string) => (Date.parse(day(a)) - Date.parse(day(b))) / 864e5;

/** The board (see the header). Pure; `now` decides what is too old to count (default: the board's own newest check). */
export function rankBoardOf(input: { own: readonly string[]; sources: readonly RankSource[]; market?: string | null; fits?: (keyword: string) => boolean; now?: string }): RankBoard {
  const mk = String(input.market ?? '');
  const t = trackedKeywordsOf({ own: input.own, ladder: input.sources.filter((x) => x.source === 'ladder').map((x) => ({ keyword: x.keyword, status: x.status })), market: mk, fits: input.fits });
  const usable = input.sources.filter((x) => !UNTRACKED_RUNG_STATUSES.includes(String(x.status ?? '').trim().toLowerCase()));
  const read = (x: RankSource) => {
    const h = [...x.history].filter((c) => c.checkedAt).sort((a, b) => a.checkedAt.localeCompare(b.checkedAt));
    const ok = h.filter((c) => Number.isFinite(c.position) && c.position >= 0);
    return { ok, last: h[h.length - 1]?.checkedAt ?? null };
  };
  const picked = t.keywords.map((k) => {
    const same = usable.filter((x) => clean(x.keyword).toLowerCase() === k.keyword.toLowerCase() || LRU.sameSearch(x.keyword, k.keyword, mk));
    // the freshest reading of the search wins (a ladder rung and an own keyword are one search: one row, one position)
    let best: { x: RankSource; r: ReturnType<typeof read> } | null = null;
    for (const x of same) {
      const r = read(x);
      const at = r.ok[r.ok.length - 1]?.checkedAt ?? '';
      const bestAt = best?.r.ok[best.r.ok.length - 1]?.checkedAt ?? '';
      if (!best || at > bestAt || (at === bestAt && x.source === 'ladder' && best.x.source !== 'ladder')) best = { x, r };
    }
    return { k, best, readAs: [...new Set(same.map((x) => clean(x.keyword).toLowerCase()))] };
  });
  const newest = picked.reduce((m, p) => {
    const at = p.best?.r.ok[p.best.r.ok.length - 1]?.checkedAt ?? '';
    return at > m ? at : m;
  }, '');
  const now = input.now ?? newest;
  const rows: RankBoardRow[] = picked.map(({ k, best, readAs }) => {
    const ok = best?.r.ok ?? [];
    const last = ok[ok.length - 1] ?? null;
    const prev = ok[ok.length - 2] ?? null;
    const recent = !!last && !!now && daysBetween(now, last.checkedAt) <= RANK_STALE_DAYS;
    const thisCycle = !!last && !!newest && daysBetween(newest, last.checkedAt) <= RANK_CYCLE_DAYS;
    const latest = recent ? last!.position : null;
    const previous = prev ? prev.position : null;
    return {
      keyword: k.keyword,
      source: k.source,
      ...(best?.x.ladderId ? { ladderId: best.x.ladderId } : {}),
      ...(best?.x.rung != null ? { rung: best.x.rung } : {}),
      latest,
      previous,
      latestAt: last?.checkedAt ?? null,
      lastChecked: best?.r.last ?? null,
      thisCycle,
      // RANK PROTECTION C1.3: a fall is a move only when it is a confirmed drop (two readings past the line); else `unconfirmed`
      move: thisCycle ? confirmedMoveOf(previous, latest, ok, { google: best?.x.google ?? null }) : { kind: 'unknown', places: 0, label: '' },
      readAs,
    };
  });
  const buckets: Record<RankBucket, number> = { top3: 0, top10: 0, top20: 0, top50: 0, out: 0, unknown: 0 };
  for (const r of rows) buckets[rankBucketOf(r.latest)]++;
  const movers = rows.filter((r) => r.previous != null && ['up', 'down', 'entered', 'dropped'].includes(r.move.kind)).sort((a, b) => b.move.places - a.move.places || a.keyword.localeCompare(b.keyword));
  return {
    rows,
    total: t.total,
    fromLadders: t.fromLadders,
    fromYourList: t.fromYourList,
    buckets,
    top3: buckets.top3,
    top10: buckets.top3 + buckets.top10,
    top50: buckets.top3 + buckets.top10 + buckets.top20 + buckets.top50,
    checkedAt: newest || null,
    movers,
    up: movers.filter((r) => r.move.kind === 'up' || r.move.kind === 'entered').length,
    down: movers.filter((r) => r.move.kind === 'down' || r.move.kind === 'dropped').length,
  };
}

/** The board's sources from the rankings the server already built (ladder rungs + your own keywords; desktop series). */
export function rankSourcesOf(d: { ladders: readonly { ladderId: string; rungs: readonly { keyword: string; status: string; rung: number; history: readonly RankReading[]; google?: DropGoogleFigure | null }[] }[]; keywords: readonly { keyword: string; history: readonly RankReading[]; google?: DropGoogleFigure | null }[] }): RankSource[] {
  const g = (x: { google?: DropGoogleFigure | null }) => (x.google ? { google: x.google } : {});
  return [
    ...d.ladders.flatMap((l) => l.rungs.map((r): RankSource => ({ keyword: r.keyword, source: 'ladder', status: r.status, ladderId: l.ladderId, rung: r.rung, history: r.history, ...g(r) }))),
    ...d.keywords.map((k): RankSource => ({ keyword: k.keyword, source: 'own', history: k.history, ...g(k) })),
  ];
}

/** TR28-A (H4): is this Search Console query one of the tracked keywords (the same search, in the website's market)? */
export function trackedSearchTest(t: Pick<TrackedKeywordSet, 'keywords'>, market?: string | null): (query: string) => boolean {
  const mk = String(market ?? '');
  const keys = t.keywords.map((k) => k.keyword);
  return (query: string) => {
    const q = clean(query);
    return !!q && keys.some((k) => k.toLowerCase() === q.toLowerCase() || LRU.sameSearch(k, q, mk));
  };
}
