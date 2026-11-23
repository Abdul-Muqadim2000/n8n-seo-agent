// CR23 (client report 2026-11-23, techand.ai "the CRM ladder is stuck", PLAN D2 / D4 / D5 / D8): one search, one page, and when a website
// has two pages for one search anyway, say so at once and give a checked step.
//
// On production techand.ai had FOUR live pages for "crm service provider": the service page /dynamics-365-crm-uae (the ladder's main page
// was planned to improve it), its copy /dynamics-365-crm-uae-2, our guide /insights/dynamics-365-crm-uae ("crm service provider in uae",
// published 11-12) and our ladder main page /crm-service-provider-uae (published 11-18 at its own address instead of on the service page).
// Nothing said so: the merge step (`indexing:merge`) only knew the content log's `existing_page_url` (empty on both runs) and the prose
// "moved from <url>:" of a ladder row; same-search pages were never compared at all.
//
// `searchDuplicatesOf` reads what the app already has (content log, ladder rows, the page inventory) and returns the pairs to make one page
// of, each with its kind and the search it is about. It reads the engine's structured fields first (ladder `consolidate_json`,
// `moved_from`, `improves_url`; absent on rows from before) and derives the same pairs from data that exists today (a ladder row that says
// "your page X already answers this search" but went live at Y, a content-log row whose planned address is a live page while it was
// published elsewhere, our own published pages of one search at two addresses, and "-2" copies of those pages). The pairs feed the existing
// `indexing:merge` step (`indexMergeVerdict` closes each, a 301 either way), so Needs you, Recommendations, the ladder climb panel and the
// Content page show the same thing. Pure: no clock, no network.

import { COUNTRIES } from './constants';
import { indexPath, isSiteRoot, samePageUrl } from './indexing';
import { LRU } from './ladder-rules';
import type { ContentLogRow, LadderRow, SitePageRow } from './tables';
import type { SiteTask } from './site-tasks';

/** Why two addresses are one search: our page meant to improve `from` went live at `to`; two of our pages answer the same search; `from`
 *  is a "-2" / "-copy" copy of the page kept; the ladder's main page moved off `from` (a blog address or a copy). */
export type SearchDuplicateKind = 'improved_elsewhere' | 'same_search' | 'copy' | 'moved';
export const SEARCH_DUPLICATE_KINDS: readonly SearchDuplicateKind[] = ['improved_elsewhere', 'same_search', 'copy', 'moved'];

export interface SearchDuplicatePair {
  /** the address to redirect (permanent 301) to `to`, or to remove */
  from: string;
  /** the page to keep */
  to: string;
  /** when we learnt it (ISO), newest first in a list */
  at: string;
  why: SearchDuplicateKind;
  /** the search both pages answer ('' when unknown) */
  keyword: string;
  /** other addresses that count as the right end of `from`'s redirect: a copy may redirect to the page it copies when that page itself
   *  becomes one page with `to` (either direction) */
  also?: string[];  /** improved_elsewhere turned round (D12): `from` holds the improved text of `to`, which is the page to keep */
  reverse?: boolean;
}

/** At most this many pairs in the step (the step's own cap, INDEXING_MERGE_MAX_PAIRS in indexing.ts). */
const MAX_PAIRS = 10;

const str = (v: unknown): string => (v == null ? '' : String(v)).trim();
const truthy = (v: unknown): boolean => v === true || /^(true|1|yes)$/i.test(str(v));
const key = (u: string): string => LRU.urlKey(u);
const ms = (v: unknown): number => {
  const t = Date.parse(str(v));
  return Number.isFinite(t) ? t : 0;
};

// ---------------------------------------------------------------- market-aware same search (PLAN D2)

/** Words naming a market's OWN country: dropped before two searches are compared ("crm service provider in uae" = "crm service provider" for
 *  a UAE website). Cities and regions stay words ("crm dubai" is another search), and another country stays a word. */
const COUNTRY_WORDS: Record<string, string[]> = {
  AE: ['united arab emirates', 'u.a.e.', 'u.a.e', 'uae', 'emirates'],
  SA: ['kingdom of saudi arabia', 'saudi arabia', 'ksa', 'saudi'],
  US: ['united states of america', 'united states', 'u.s.a.', 'u.s.a', 'usa'],
  GB: ['united kingdom', 'great britain', 'britain', 'u.k.', 'u.k', 'uk'],
};
/** ISO-2 of a market given as ISO-2 or a country name ('' when unknown). */
export function marketIso(market: string | null | undefined): string {
  const m = str(market);
  if (!m) return '';
  return COUNTRIES.find((c) => c.iso === m.toUpperCase() || c.name.toLowerCase() === m.toLowerCase())?.iso ?? '';
}
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The keyword without the words naming the market's own country ('' stays the original when nothing else is left). */
export function withoutMarketWords(keyword: string, market: string | null | undefined): string {
  const iso = marketIso(market);
  const raw = str(keyword).toLowerCase();
  if (!iso || !raw) return raw;
  const name = (COUNTRIES.find((c) => c.iso === iso)?.name ?? '').toLowerCase();
  const words = [...new Set([...(COUNTRY_WORDS[iso] ?? []), name].filter(Boolean))].sort((a, b) => b.length - a.length);
  let out = ` ${raw} `;
  for (const w of words) out = out.replace(new RegExp(`(^|[^a-z0-9])${esc(w)}(?=[^a-z0-9]|$)`, 'g'), '$1 ');
  out = out.replace(/\s+/g, ' ').trim();
  return LRU.wordsKey(out) ? out : raw;
}
/**
 * Two searches are the same search on a website of `market`: LRU.sameSearch (every word kept, joining words dropped, plurals folded) after
 * the words naming the market's own country are dropped (PLAN D2). Without a market it is LRU.sameSearch.
 * NOTE (CR23 A2): builder E1 adds `LRU.sameSearch(a, b, market)` to the engine kit with the same semantics; the integrator replaces this
 * wrapper's body with that call (one rule for the engine and the app).
 */
function sameSearch(a: string, b: string, market?: string | null): boolean {
  if (!str(a) || !str(b)) return false;
  if (LRU.sameSearch(a, b)) return true;
  if (!marketIso(market)) return false;
  return LRU.sameSearch(withoutMarketWords(a, market), withoutMarketWords(b, market));
}

/** The same rule, exported for the app's other "same search" checks (the barrel never exports a bare `sameSearch`, so it cannot collide). */
export const sameSearchInMarket = sameSearch;

// ---------------------------------------------------------------- the pairs

type LogLike = Partial<Pick<ContentLogRow, 'keyword' | 'status' | 'published_url' | 'published_at' | 'existing_page_url' | 'planned_slug' | 'ladder_id' | 'started_at' | 'updatedAt'>>;
type LadderLike = Partial<
  Pick<LadderRow, 'keyword' | 'status' | 'target_url' | 'target_why' | 'page_exists' | 'improves_url' | 'moved_from' | 'consolidate_json' | 'updatedAt' | 'ladder_id' | 'head_keyword'>
> & { page_exists?: unknown };
type PageLike = Partial<Pick<SitePageRow, 'url' | 'title' | 'http_status' | 'impressions'>>;

export interface SearchDuplicateInput {
  logs: readonly LogLike[];
  ladders: readonly LadderLike[];
  /** the page inventory (seo_pages): which addresses exist, their titles and what they answered when last read */
  pages?: readonly PageLike[];
  /** the website's market (ISO-2 or country name) for "the same search" */
  market?: string | null;
}

/** "your page /x already answers this search" (Ladder_Plan.js target_why), with or without a "moved from <url>: " prefix */
const ANSWERS_RE = /(?:^|:\s*)your page (\/\S*?) already answers this search/i;
/** "moved from <url>:" (Ladder_Rows.js, the main page moved off a blog address or a copy) */
const MOVED_RE = /^moved from (https?:\/\/[^\s:]+(?::\d+)?[^\s:]*):/i;
const originOf = (u: string): string => (str(u).match(/^https?:\/\/[^/?#]+/i) || [''])[0];
const folderOf = (u: string): string => {
  const p = indexPath(u).replace(/[?#].*$/, '').replace(/\/+$/, '');
  const i = p.lastIndexOf('/');
  return i > 0 ? p.slice(0, i) : '';
};
const lastSeg = (u: string): string => indexPath(u).replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop()?.toLowerCase() ?? '';
/** an address ending like a copy of another page (LRU.copyOf's suffixes: -2, -copy, -old, -draft, -backup) */
const COPY_SUFFIX = /-(?:copy(?:-\d+)?|\d|old|draft|backup|bak)\/?$/i;
const isStopped = (status: unknown) => ['merged', 'set_aside', 'stopped', 'failed', 'archived', 'deleted'].includes(str(status));

/** Parse a ladder row's `consolidate_json` (an array of { from, to, kind, raised_at, done_at }); anything else is none. */
export function consolidationsOf(row: Pick<LadderLike, 'consolidate_json'>): { from: string; to: string; kind: string; at: string }[] {
  let v: unknown = row.consolidate_json;
  if (typeof v === 'string') {
    if (!v.trim()) return [];
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  return (Array.isArray(v) ? v : [])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .map((x) => ({ from: str(x.from), to: str(x.to), kind: str(x.kind), at: str(x.raised_at) || str(x.at) }))
    .filter((x) => /^https?:\/\//i.test(x.from) && /^https?:\/\//i.test(x.to) && !samePageUrl(x.from, x.to));
}

/**
 * The ladder's own consolidation pairs: `consolidate_json` and `moved_from` / `improves_url` first (structured, CR23 D4), then what a
 * published row says today: the "moved from <url>:" prose of a main page that moved, and "your page X already answers this search" on a row
 * that went live at another address (production row 50: planned to improve /dynamics-365-crm-uae, live at /crm-service-provider-uae).
 */
export function ladderConsolidations(rows: readonly LadderLike[]): SearchDuplicatePair[] {
  const out: SearchDuplicatePair[] = [];
  for (const r of rows) {
    const kw = str(r.keyword), at = str(r.updatedAt), target = str(r.target_url);
    const live = str(r.status) === 'published' && /^https?:\/\//i.test(target);
    for (const c of consolidationsOf(r)) {
      const why = (SEARCH_DUPLICATE_KINDS as readonly string[]).includes(c.kind) ? (c.kind as SearchDuplicateKind) : 'same_search';
      out.push({ from: c.from, to: c.to, at: c.at || at, why, keyword: kw });
    }
    if (!live) continue;
    const moved = str(r.moved_from);
    if (/^https?:\/\//i.test(moved) && !samePageUrl(moved, target)) out.push({ from: moved, to: target, at, why: COPY_SUFFIX.test(indexPath(moved)) ? 'copy' : 'improved_elsewhere', keyword: kw });
    const imp = str(r.improves_url);
    if (/^https?:\/\//i.test(imp) && !samePageUrl(imp, target)) out.push({ from: imp, to: target, at, why: 'improved_elsewhere', keyword: kw });
    const why = str(r.target_why);
    const m = why.match(MOVED_RE);
    if (m && !samePageUrl(m[1], target)) out.push({ from: m[1], to: target, at, why: 'moved', keyword: kw });
    const a = why.match(ANSWERS_RE);
    if (a && truthy(r.page_exists)) {
      const x = originOf(target) + a[1];
      if (!samePageUrl(x, target)) out.push({ from: x, to: target, at, why: 'improved_elsewhere', keyword: kw });
    }
  }
  return out;
}

/**
 * Every pair of live addresses of the website that answer one search and should be one page (PLAN D5 / D8 / D12): see the module comment.
 *
 * Direction (D12, production 2026-11-23): a pair never asks to redirect a page Google shows (impressions in 28 days) or a live ladder page
 * INTO a copy ("-2" / "-copy" / "-old") or into a page with no impressions; such a pair is turned round (devaicon.com: the improvement of
 * rung 52's live /services/ai-app-development-companies went live at its "-2" copy, so the copy is redirected to the page, never the
 * other way). Between two of OUR pages of one search the page kept is: never a copy; a page Google shows over one it does not; the page
 * the ladder owns; more impressions; the older (techand.ai: the guide /insights/dynamics-365-crm-uae, 484 impressions at position 16 and
 * quoted by AI answers, is kept; the ladder's /crm-service-provider-uae has none). Each old address gets ONE pair, in this order: our
 * pages of one search, the ladder's structured advice, improvements published elsewhere, moves, copies (a copy goes to the page it copies).
 * Left out: the home page, an address already a redirect or gone in the inventory, the live page of a ladder row of ANOTHER search.
 * Chains are followed so every old address points at the page finally kept. Newest first, at most 10.
 */
export function searchDuplicatesOf(o: SearchDuplicateInput): SearchDuplicatePair[] {
  const pages = o.pages ?? [];
  const inv = new Map<string, PageLike>();
  for (const p of pages) if (str(p.url)) inv.set(key(str(p.url)), p);
  /** an address the inventory last read as a redirect or an error: not a live page any more */
  const gone = (u: string) => (Number(inv.get(key(u))?.http_status) || 0) >= 300;
  const inInventory = (u: string) => inv.has(key(u));
  /** impressions in 28 days, or null when the inventory does not measure the page */
  const impOf = (u: string): number | null => {
    const v = inv.get(key(u))?.impressions;
    return v == null || str(v) === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  };
  const known = pages.filter((p) => str(p.url)).map((p) => ({ url: str(p.url), title: str(p.title) }));
  /** a "-2" / "-copy" / "-old" variant of another address (of the inventory, or of `other`) */
  const isCopy = (u: string, other?: string) => !!LRU.copyOf(u, [...known, ...(other ? [{ url: other, title: '' }] : [])] as unknown as { url: string }[]);
  const logs = o.logs.filter((l) => /^published$/i.test(str(l.status)) && /^https?:\/\//i.test(str(l.published_url)));
  const ladders = o.ladders;
  const ladderLive = (u: string) => ladders.some((r) => str(r.status) === 'published' && samePageUrl(str(r.target_url), u));
  /** D12: the page to keep must not be a copy or a page Google does not show while the other is shown, or a live ladder page's loss */
  const weak = (u: string, other: string) => isCopy(u, other) || (impOf(u) === 0 && (impOf(other) ?? 0) > 0);
  const strong = (u: string, other: string) => !isCopy(u, other) && ((impOf(u) ?? 0) > 0 || ladderLive(u));
  const guard = (p: SearchDuplicatePair): SearchDuplicatePair =>
    weak(p.to, p.from) && strong(p.from, p.to) && !(isCopy(p.from, p.to)) ? { ...p, from: p.to, to: p.from, ...(p.why === 'improved_elsewhere' ? { reverse: true } : {}) } : p;

  // 1. our own published pages of one search at two addresses (no existing_page_url needed, D12 b)
  const ours: { url: string; keyword: string; at: number; ladder: boolean }[] = [];
  for (const l of logs) ours.push({ url: str(l.published_url), keyword: str(l.keyword), at: ms(l.published_at), ladder: false });
  for (const r of ladders)
    if (str(r.status) === 'published' && /^https?:\/\//i.test(str(r.target_url))) ours.push({ url: str(r.target_url), keyword: str(r.keyword), at: ms(r.updatedAt), ladder: true });
  const sameSearchPairs: SearchDuplicatePair[] = [];
  const groups: (typeof ours)[] = [];
  for (const p of ours) {
    if (!p.keyword || gone(p.url)) continue;
    const g = groups.find((x) => x.some((y) => sameSearch(y.keyword, p.keyword, o.market)));
    if (g) g.push(p);
    else groups.push([p]);
  }
  for (const g of groups) {
    const byUrl = new Map<string, (typeof ours)[number]>();
    for (const p of g) {
      const had = byUrl.get(key(p.url));
      byUrl.set(key(p.url), had ? { ...had, ladder: had.ladder || p.ladder, at: Math.min(had.at || p.at, p.at || had.at) } : p);
    }
    const addrs = [...byUrl.values()];
    if (addrs.length < 2) continue;
    const shown = (u: string) => (impOf(u) ?? 0) > 0;
    const anyShown = addrs.some((p) => shown(p.url));
    const rank = (p: (typeof ours)[number]) => [isCopy(p.url) ? 1 : 0, anyShown && !shown(p.url) ? 1 : 0, p.ladder ? 0 : 1, -(impOf(p.url) ?? 0), p.at || Number.MAX_SAFE_INTEGER];
    const keep = [...addrs].sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
      return 0;
    })[0];
    const kwKeep = g.find((p) => samePageUrl(p.url, keep.url) && p.ladder)?.keyword ?? g.find((p) => p.ladder)?.keyword ?? keep.keyword;   // the ladder's words name the search
    for (const p of addrs)
      if (p !== keep) sameSearchPairs.push({ from: p.url, to: keep.url, at: new Date(Math.max(p.at, keep.at) || 0).toISOString(), why: 'same_search', keyword: kwKeep });
  }

  const cands: SearchDuplicatePair[] = [...sameSearchPairs];
  // 2. the ladder's structured advice and what its published rows say
  cands.push(...ladderConsolidations(ladders));

  // 3. the content log: an improvement published at another address (the newest improvement of an address decides, as indexMergePairs),
  //    and a page planned at the address of a live page but published elsewhere (planned_slug: production row 68)
  const newestAt = new Map<string, { at: number; pub: string }>();
  for (const l of logs) {
    const from = str(l.existing_page_url);
    if (!from) continue;
    const t = ms(l.published_at);
    const had = newestAt.get(key(from));
    if (!had || t > had.at) newestAt.set(key(from), { at: t, pub: str(l.published_url) });
  }
  for (const l of logs) {
    const pub = str(l.published_url), at = str(l.published_at), kw = str(l.keyword);
    const from = str(l.existing_page_url);
    if (from && !samePageUrl(from, pub)) {
      const n = newestAt.get(key(from));
      if (n && samePageUrl(n.pub, pub)) cands.push({ from, to: pub, at, why: 'improved_elsewhere', keyword: kw });
    }
    const slug = str(l.planned_slug).toLowerCase().replace(/^\/+|\/+$/g, '');
    if (slug && !slug.includes('/') && lastSeg(pub) !== slug) {
      const origin = originOf(pub);
      const fold = folderOf(pub);
      const options = [...new Set([fold ? `${origin}${fold}/${slug}` : '', `${origin}/${slug}`].filter(Boolean))];
      const x = options.find((u) => inInventory(u) && !gone(u));
      if (x && !samePageUrl(x, pub)) cands.push({ from: x, to: pub, at, why: 'improved_elsewhere', keyword: kw });
    }
  }

  // 4. "-2" / "-copy" / "-old" copies of the pages above, each to the page it copies (never every copy of the website: only of addresses
  //    we work on)
  const involved = new Map<string, { url: string; keyword: string; at: string }>();
  for (const p of cands) for (const u of [p.from, p.to]) if (!involved.has(key(u))) involved.set(key(u), { url: u, keyword: p.keyword, at: p.at });
  for (const p of ours) if (!involved.has(key(p.url))) involved.set(key(p.url), { url: p.url, keyword: p.keyword, at: p.at ? new Date(p.at).toISOString() : '' });
  for (const pg of known) {
    if (gone(pg.url)) continue;
    const orig = LRU.copyOf(pg.url, known as unknown as { url: string }[]);
    const hit = orig ? involved.get(key(orig)) : undefined;
    if (hit) cands.push({ from: pg.url, to: hit.url, at: hit.at, why: 'copy', keyword: hit.keyword });
  }

  // 5. one pair per old address (the order above is the priority), the direction rule, the rules that leave a pair out, chains followed
  // re-review N1 (LADDER PACKAGE): never a redirect from the live page of a ladder row of another search
  const heldByOther = (from: string, kw: string) =>
    ladders.some((r) => !isStopped(r.status) && !!str(r.target_url) && samePageUrl(str(r.target_url), from) && !sameSearch(str(r.keyword), kw, o.market));
  const byFrom = new Map<string, SearchDuplicatePair>();
  for (const c of cands) {
    if (!c.from || !c.to || samePageUrl(c.from, c.to)) continue;
    const p = c.why === 'same_search' ? c : guard(c);
    if (isSiteRoot(p.from) || byFrom.has(key(p.from))) continue;
    if (gone(p.from) || gone(p.to)) continue;
    if (heldByOther(p.from, p.keyword)) continue;
    // a pair whose page to keep already leads (through the pairs so far) back to its own old address would make a loop: the first wins
    let t = key(p.to);
    let loop = false;
    for (let i = 0; i < 10 && byFrom.has(t); i++) {
      t = key(byFrom.get(t)!.to);
      if (t === key(p.from)) {
        loop = true;
        break;
      }
    }
    if (loop) continue;
    byFrom.set(key(p.from), { ...p });
  }
  const resolved = [...byFrom.values()].map((p) => {
    const also: string[] = [];
    let to = p.to;
    for (let i = 0; i < 10 && byFrom.has(key(to)); i++) {
      also.push(to);
      to = byFrom.get(key(to))!.to;
    }
    return also.length ? { ...p, to, also } : p;
  });
  return resolved.sort((a, b) => ms(b.at) - ms(a.at)).slice(0, MAX_PAIRS);
}

// ---------------------------------------------------------------- words

/** One plain sentence for a pair, as the step lists it. */
export function duplicatePairLine(p: Pick<SearchDuplicatePair, 'from' | 'to' | 'why' | 'keyword' | 'also' | 'reverse'>): string {
  const from = indexPath(p.from), to = indexPath(p.to);
  const kw = str(p.keyword);
  switch (p.why) {
    case 'improved_elsewhere':
      if (p.reverse) return `${from} holds the improved text of ${to}, which is the page to keep: put the improved text on ${to}, then redirect ${from} to it.`;
      return `${to} was written to improve ${from}, but it went live at its own address and ${from} still opens.`;
    case 'same_search':
      return kw ? `${from} and ${to} both answer "${kw}".` : `${from} and ${to} answer the same search.`;
    case 'copy':
      return `${from} is a copy of ${indexPath(p.also?.[0] ?? p.to)}.`;
    case 'moved':
      return kw ? `The main page of your ladder for "${kw}" moved from ${from} to ${to}, and ${from} still opens.` : `Your page moved from ${from} to ${to}, and ${from} still opens.`;
    default:
      return `${from} and ${to} answer the same search.`;
  }
}

const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven'];

/** The step's title and detail when its pairs carry their kind (a step stored before CR23 has none: the caller keeps the old words). */
export function duplicateStepWords(pairs: readonly Pick<SearchDuplicatePair, 'from' | 'to' | 'why' | 'keyword' | 'also' | 'reverse'>[], market?: string | null): { title: string; detail: string } | null {
  // a step stored before CR23 (or older pairs our check found done, kept on the step) carries pairs without their kind: the words are about
  // the pairs that have one, and a step with none keeps its old words
  const typed = pairs.filter((p) => p.why && p.keyword);
  if (!typed.length) return null;
  const kws: string[] = [];
  for (const p of typed) if (!kws.some((k) => sameSearch(k, p.keyword, market))) kws.push(p.keyword);
  const addrs = new Set<string>();
  for (const p of typed) for (const u of [p.from, p.to]) addrs.add(key(u));
  const n = addrs.size;
  const title = kws.length === 1 ? `${NUM[n] ?? n} of your pages answer "${kws[0]}"` : 'Some searches have more than one page on your website';
  const lines = typed.slice(0, 4).map(duplicatePairLine);
  const more = typed.length > 4 ? ` And ${typed.length - 4} more, listed below.` : '';
  const detail =
    `${lines.join(' ')}${more} Pages that answer the same search compete with each other in Google, and neither ranks as well as one page would. ` +
    'Redirect each old address below to the page to keep with a permanent (301) redirect, after moving anything worth keeping into that page. ' +
    'Or keep the other page and redirect the page we suggest to it: either way counts. We open them every day and tick this step off once each pair is one page again.';
  return { title, detail };
}

/** The guide of the step: improvements alone keep the old guide, any other kind gets the guide for two pages of one search. */
export function duplicateStepGuide(pairs: readonly Pick<SearchDuplicatePair, 'why'>[]): string {
  return pairs.some((p) => p.why === 'same_search' || p.why === 'copy') ? 'two-pages-one-search' : 'index-merge-improved';
}

/** Plain words about one address, from the pairs that involve it (the pairs of the open step). Empty when none does. */
export function twoPagesLines(url: string, pairs: readonly Pick<SearchDuplicatePair, 'from' | 'to' | 'why' | 'keyword' | 'also' | 'reverse'>[]): string[] {
  const u = str(url);
  if (!u) return [];
  const out: string[] = [];
  for (const p of pairs) {
    const from = indexPath(p.from), to = indexPath(p.to);
    const kw = str(p.keyword) ? ` "${str(p.keyword)}"` : ' this search';
    if (samePageUrl(p.to, u)) {
      if (p.why === 'improved_elsewhere' && p.reverse) out.push(`${from} holds the improved text of this page. Put that text on this page, then redirect ${from} here with a permanent (301) redirect.`);
      else if (p.why === 'improved_elsewhere') out.push(`This page was written to improve ${from}, which is still live. Redirect ${from} here with a permanent (301) redirect, or move this text there and remove this page.`);
      else if (p.why === 'copy') out.push(`${from} is a copy of ${indexPath(p.also?.[0] ?? p.to)} and still opens. Redirect it here with a permanent (301) redirect.`);
      else if (p.why === 'moved') out.push(`This page moved here from ${from}, which still opens. Redirect ${from} here with a permanent (301) redirect.`);
      else out.push(`${from} also answers${kw}. Redirect it here with a permanent (301) redirect, after moving anything worth keeping into this page.`);
    } else if (samePageUrl(p.from, u)) {
      if (p.why === 'improved_elsewhere' && p.reverse) out.push(`This address holds the improved text of ${to}, which is the page to keep. Put the text on ${to}, then redirect this address to it with a permanent (301) redirect.`);
      else if (p.why === 'improved_elsewhere') out.push(`Its improved version went live at ${to}, and this page still opens. Redirect this page to ${to} with a permanent (301) redirect.`);
      else if (p.why === 'copy') out.push(`This page is a copy of ${indexPath(p.also?.[0] ?? p.to)}. Redirect it to ${to} with a permanent (301) redirect.`);
      else if (p.why === 'moved') out.push(`The page moved to ${to}, and this address still opens. Redirect it to ${to} with a permanent (301) redirect.`);
      else out.push(`${to} also answers${kw}. Redirect this page to ${to} with a permanent (301) redirect, after moving anything worth keeping into it.`);
    } else if (p.also?.some((a) => samePageUrl(a, u))) out.push(`${from} is a copy of this page and still opens. Redirect it to ${to} with a permanent (301) redirect.`);
  }
  return out;
}

/**
 * What the ladder climb panel and the Content page say about ONE address (CR23): the open merge step that lists it, and the lines about
 * it. Null when no step to do lists the address (a done or skipped step says nothing here; the Pipeline shows it).
 */
export function twoPagesFor(url: string, tasks: readonly Pick<SiteTask, 'key' | 'kind' | 'state' | 'pairs' | 'guide' | 'guideVars'>[] | null | undefined): { taskKey: string; lines: string[]; guide: string; guideVars: Record<string, string> } | null {
  const t = (tasks ?? []).find((x) => x.kind === 'index_merge' && x.state === 'todo');
  if (!t || !str(url)) return null;
  const lines = twoPagesLines(url, (t.pairs ?? []).flatMap((p) => (p.why ? [{ ...p, why: p.why, keyword: p.keyword ?? '' }] : [])));
  return lines.length ? { taskKey: t.key, lines, guide: t.guide, guideVars: t.guideVars } : null;
}

// ---------------------------------------------------------------- the "I published it" form (PLAN D5)

/** What a written page was meant to do: the live page it improves, and the address it was planned at (ladder target or planned slug). */
export interface DraftAddresses {
  /** the page it was written to improve ('' for a new page) */
  improvesUrl: string;
  /** the full planned address when known (a ladder rung's new page) */
  plannedUrl: string;
  /** the slug the run planned ('' when none) */
  plannedSlug: string;
}
/** The ladder row of a content-log row (same ladder, same keyword). */
export function ladderRowOf<R extends LadderLike>(log: Pick<LogLike, 'ladder_id' | 'keyword'>, ladders: readonly R[]): R | null {
  const id = str(log.ladder_id);
  if (!id) return null;
  const kw = str(log.keyword).toLowerCase().replace(/\s+/g, ' ');
  return ladders.find((r) => str(r.ladder_id) === id && str(r.keyword).toLowerCase().replace(/\s+/g, ' ') === kw) ?? null;
}
/** The draft's planned addresses from its content-log row and its ladder row (structured fields first, then what the row says today). */
export function draftAddressesOf(log: LogLike, ladder: LadderLike | null | undefined): DraftAddresses {
  const r = ladder ?? null;
  const target = str(r?.target_url);
  const published = str(r?.status) === 'published';
  let improves = str(log.existing_page_url) || str(r?.improves_url);
  if (!improves && r && truthy(r.page_exists)) {
    const a = str(r.target_why).match(ANSWERS_RE);
    if (a && /^https?:\/\//i.test(target)) improves = originOf(target) + a[1];
    else if (!published && /^https?:\/\//i.test(target)) improves = target;
  }
  const plannedUrl = !improves && r && !published && /^https?:\/\//i.test(target) ? target : '';
  return { improvesUrl: improves, plannedUrl, plannedSlug: str(log.planned_slug).replace(/^\/+|\/+$/g, '') };
}

/** The non-blocking warning of the "I published it" form when the typed address is not where the page was meant to go (null: none). */
export function publishAddressWarning(o: { typed: string; improvesUrl?: string; plannedUrl?: string; plannedSlug?: string; ladder?: boolean }): { kind: 'improves' | 'planned'; title: string; text: string } | null {
  const typed = str(o.typed);
  if (!/^https?:\/\/\S+\.\S+/i.test(typed)) return null;
  const imp = str(o.improvesUrl);
  if (imp) {
    if (samePageUrl(typed, imp)) return null;
    const p = indexPath(imp);
    return {
      kind: 'improves',
      title: `This page was written to improve ${p}`,
      text:
        `Publish it at ${p}, as an update of that page. If you publish it at ${indexPath(typed)} instead and ${p} stays live, both pages answer the same search and compete in Google. ` +
        `You would then need to redirect ${p} to the new address with a permanent (301) redirect: your Pipeline lists that step and checks it every day.`,
    };
  }
  const planned = str(o.plannedUrl);
  const slug = str(o.plannedSlug).toLowerCase();
  const matches = planned ? samePageUrl(typed, planned) || (!!slug && lastSeg(typed) === slug) : !slug || lastSeg(typed) === slug;
  if (matches) return null;
  const where = planned ? indexPath(planned) : `an address ending in /${slug}`;
  return {
    kind: 'planned',
    title: `This page was planned at ${where}`,
    text: o.ladder
      ? `The other pages of your ladder link to that address. Another address works too: we check and track the page where you publish it, but update those links, or redirect ${where} to it.`
      : 'Another address works too: we check and track the page where you publish it.',
  };
}
