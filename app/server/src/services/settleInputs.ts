// CR26 fix round (REVIEW_APP H1 / M5 / L3): what the ONE settle rule (SP.settle, the engine kit's copy) reads in the app, read once and
// shared by every path that asks it: the Recommendations and the Overview (recommendations.ts loadBundle), the Pipeline and its cadence
// mirror (pipeline.ts, which loads the same bundle), "Improve the main page" of a ladder with no pages left (ladderWays.ts) and the run
// warnings of the API / MCP (consistency.ts). The engine reads every content-log row of the website, its ladder rows and its Index coverage
// rows; so does this, so the app and the engine give one answer for one page.
//
// Bounded (M5): Index coverage holds up to 6,000 rows a website. Only the rows of the pages that can still be settling are read: the
// addresses the content log or a ladder row says we published or improved in the last SETTLE.max_days (+2), and the addresses a written new
// version waits for, at most SETTLE_URLS_MAX of them, in a few small requests by address (n8n's `ilike` on the address without its scheme
// and www, so a copy "-2" and either host match; rows of another website are dropped here). The reads race SETTLE_DEADLINE_MS: a late or
// failed read gives no Google facts for that load only (the rule then applies its 28-day floor), and never delays or drops anything else.

import { SP, cleanDomain, urlOnHost, type ContentLogRow, type IndexingForRecs, type IndexPageRow, type LadderRow } from '@seo/shared';
import { rows, siteRows } from '../n8n/client';

/** The Google facts the settle rule reads per page (IndexingForRecs['settle'], one shape everywhere). */
export type SettleIndexRow = NonNullable<IndexingForRecs['settle']>[number];

export interface SettleInputs {
  /** every content-log row of the website (newest first, the same read as the Pipeline's); null = not read in time */
  logs: ContentLogRow[] | null;
  /** every ladder row of the website (the same read as the Pipeline's) */
  ladders: LadderRow[];
  /** Index coverage's rows of the pages that can still be settling; null = not read in time (the 28-day floor for this load) */
  indexRows: SettleIndexRow[] | null;
}

/** At most this many addresses are looked up in Index coverage per load (newest change first). */
export const SETTLE_URLS_MAX = 60;
/** Addresses per request (one `or` filter of `ilike` conditions). */
const PER_REQUEST = 12;
/** The settle reads must answer within this; late = no Google facts for this load (below the recommendations' own 8 s). */
export const SETTLE_DEADLINE_MS = 5_000;

const S = (v: unknown) => String(v ?? '').trim();
const DAY = 864e5;
/** the address without scheme, www, query and trailing slash (LRU.urlKey's shape) */
const keyOf = (u: string) => S(u).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
/** a copy suffix (-2, -copy, -old ...), so the pattern of a copy also finds its original's row */
const COPY_TAIL = /-(?:copy(?:-\d+)?|\d{1,2}|old|draft|backup|bak)$/i;
const ms = (v: unknown) => {
  const t = Date.parse(S(v));
  return Number.isFinite(t) ? t : NaN;
};

/**
 * The addresses whose settle answer can depend on Index coverage: changed (published, improved) within SETTLE.max_days + 2 days, or with a
 * new version written and waiting. Newest first, one per address, at most `max`. Pure.
 */
export function settleCandidateUrls(logs: readonly object[], ladders: readonly object[], domain: string, now = Date.now(), max = SETTLE_URLS_MAX): string[] {
  const horizon = now - (SP.SETTLE.max_days + 2) * DAY;
  const at = new Map<string, { url: string; t: number }>();
  const put = (u: unknown, t: number) => {
    const url = S(u);
    if (!/^https?:\/\//i.test(url) || !urlOnHost(url, domain)) return;
    const k = keyOf(url);
    const had = at.get(k);
    if (!had || t > had.t) at.set(k, { url, t });
  };
  for (const l of logs as Record<string, unknown>[]) {
    const st = S(l.status).toLowerCase();
    const t = ms(l.published_at) || ms(l.started_at);
    const waiting = !S(l.published_url) && ['written', 'not_ready', 'started', 'writing'].includes(st);
    if (!waiting && !(t >= horizon)) continue;
    const when = Number.isFinite(t) ? t : now;
    put(l.published_url, when);
    put(l.existing_page_url, when);
  }
  for (const r of ladders as Record<string, unknown>[]) {
    const t = ms(r.published_at);
    if (S(r.status).toLowerCase() === 'published' && t >= horizon) put(r.target_url, t);
  }
  return [...at.values()].sort((a, b) => b.t - a.t).slice(0, max).map((x) => x.url);
}

/**
 * The `ilike` patterns of an address: its host (without www) and path with a copy suffix taken off, between wildcards, so the row of either
 * host, with or without a trailing slash, and the row of its copy or original all match. The home page has no path: its own two exact forms
 * (a wildcard after it would match every page of the website). Pure.
 */
export function settlePatterns(url: string): string[] {
  const k = keyOf(url);
  if (!k) return [];
  if (!k.includes('/')) return [`%${k}`, `%${k}/`];
  return [`%${k.replace(COPY_TAIL, '')}%`];
}

const toFacts = (p: Partial<IndexPageRow>): SettleIndexRow => ({
  url: S(p.url),
  state: S(p.state),
  last_crawl: S(p.last_crawl),
  impressions_28d: p.impressions_28d == null || S(p.impressions_28d) === '' ? null : Number(p.impressions_28d),
  linked_n: p.linked_n == null || S(p.linked_n) === '' ? null : Number(p.linked_n),
  linked_by: S(p.linked_by),
  improved_at: S(p.improved_at),
});

/** Index coverage's rows of these addresses (this website's only), in requests of PER_REQUEST addresses. Throws when a read fails. */
export async function settleIndexRowsOf(domain: string, urls: readonly string[]): Promise<SettleIndexRow[]> {
  const pats = [...new Set(urls.flatMap(settlePatterns).filter((p) => p.length > 5))];
  if (!pats.length) return [];
  const d = cleanDomain(domain);
  const chunks: string[][] = [];
  for (let i = 0; i < pats.length; i += PER_REQUEST) chunks.push(pats.slice(i, i + PER_REQUEST));
  const got = await Promise.all(
    chunks.map((c) => rows<IndexPageRow>('indexPages', { filters: c.map((value) => ({ columnName: 'url', condition: 'ilike' as const, value })), match: 'or', max: 500 })),
  );
  const out = new Map<string, SettleIndexRow>();
  for (const r of got.flat())
    if (r?.url && (!r.domain || cleanDomain(r.domain) === d) && urlOnHost(String(r.url), d) && !out.has(keyOf(String(r.url)))) out.set(keyOf(String(r.url)), toFacts(r));
  return [...out.values()];
}

/** Resolves to `fallback` when `p` has not settled within `ms` (or failed). */
function within<T>(p: Promise<T>, msLimit: number, fallback: T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), msLimit);
  });
  return Promise.race([p.catch(() => fallback), late]).finally(() => clearTimeout(timer));
}

/** The Google facts of the pages that can still be settling, from rows already read; null when not read in time (the 28-day floor). */
export function settleIndexFacts(domain: string, logs: readonly object[], ladders: readonly object[], deadlineMs = SETTLE_DEADLINE_MS): Promise<SettleIndexRow[] | null> {
  const urls = settleCandidateUrls(logs, ladders, domain);
  if (!urls.length) return Promise.resolve([]);
  return within<SettleIndexRow[] | null>(settleIndexRowsOf(domain, urls), deadlineMs, null);
}

/** The website's content log and ladder rows (the same reads, by key, as the Pipeline's and the ladder pages': shared while in flight).
 *  An unreadable content log throws (no answer is better than "nothing changed"); unreadable ladder rows are none. */
export async function settleSources(domain: string): Promise<{ logs: ContentLogRow[]; ladders: LadderRow[] }> {
  const [logs, ladders] = await Promise.all([
    siteRows<ContentLogRow>('contentLog', domain, { sortBy: 'started_at:desc', max: 1000 }),
    siteRows<LadderRow>('ladders', domain, { max: 1000 }).catch(() => [] as LadderRow[]),
  ]);
  return { logs, ladders };
}

/** Everything the settle rule reads for one website, in one bounded call that never throws. `logs` null: not read in time (the caller
 *  keeps what it already has). One deadline for the whole read. */
export async function settleInputsFor(domain: string, deadlineMs = SETTLE_DEADLINE_MS): Promise<SettleInputs> {
  const t0 = Date.now();
  const src = await within<{ logs: ContentLogRow[]; ladders: LadderRow[] } | null>(settleSources(domain), deadlineMs, null);
  if (!src) return { logs: null, ladders: [], indexRows: null };
  const indexRows = await settleIndexFacts(domain, src.logs, src.ladders, Math.max(250, deadlineMs - (Date.now() - t0)));
  return { ...src, indexRows };
}
