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
import { SP } from './site-pages';
import { pageNewInsteadId } from './page-plan';
import { updatePlaceOf, versionKeepsPageSearch } from './page-update';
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
  also?: string[];
  /** a step stored before the CR23 fix round: improved_elsewhere turned round (`from` held the improved text of `to`); never made now */
  reverse?: boolean;
  /** K1: the copy `from` holds the improved text: put it on `to` first */
  improved?: boolean;
  /** CR26 U1 (INV_B #6): the copy `from` holds text written for ANOTHER search (`otherText`); `to` keeps its own search (`keepSearch`) and its
   *  own title: only the sections that fit that search move, then the copy is redirected */
  otherText?: string;
  keepSearch?: string;
  /** why `to` is the page kept, in plain words (from the one consolidation rule) */
  reason?: string;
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
  AE: ['united arab emirates', 'the emirates', 'u.a.e.', 'u.a.e', 'uae'],   // no bare "emirates" (an airline's brand), as the kit
  SA: ['kingdom of saudi arabia', 'saudi arabia', 'ksa', 'saudi'],
  US: ['united states of america', 'united states', 'u.s.a.', 'u.s.a', 'usa'],
  GB: ['united kingdom', 'great britain', 'britain', 'u.k.', 'u.k', 'uk'],
};
/** ISO-2 of a market given as ISO-2 or a country name ('' when unknown). Module-local (page-plan.ts exports the barrel's marketIso). */
function marketIso(market: string | null | undefined): string {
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
 * Two searches are the same search on a website of `market`: the engine kit's one rule, LRU.sameSearch(a, b, market) (PLAN D2: the words
 * naming the market's own country are dropped, a city stays a search of its own; joining words dropped, plurals folded). Without a market it
 * is LRU.sameSearch on the words alone. (CR23 integration: was a local copy of the same semantics.)
 */
function sameSearch(a: string, b: string, market?: string | null): boolean {
  if (!str(a) || !str(b)) return false;
  return LRU.sameSearch(a, b, marketIso(market) || undefined);
}

/** The same rule, exported for the app's other "same search" checks (the barrel never exports a bare `sameSearch`, so it cannot collide). */
export const sameSearchInMarket = sameSearch;

// ---------------------------------------------------------------- the pairs

type LogLike = Partial<Pick<ContentLogRow, 'keyword' | 'status' | 'published_url' | 'published_at' | 'existing_page_url' | 'planned_slug' | 'ladder_id' | 'started_at' | 'updatedAt' | 'kept_separate_from'>>;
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
  /** CR23 fix round (K4): the pairs our own check already found one page again (the stored step's done pairs): never reversed or reopened */
  done?: readonly { from: string; to: string }[];
  /** seo_ladder_settings rows: an archived ladder's rows own nothing */
  settings?: readonly object[];
  /** seo_index_pages rows (url, state, impressions_28d): "indexed" for the kept-page order */
  index?: readonly object[];
}

/** "your page /x already answers this search" (Ladder_Plan.js target_why), with or without a "moved from <url>: " prefix */
const ANSWERS_RE = /(?:^|:\s*)your page (\/\S*?) already answers this search/i;
/** "moved from <url>:" (Ladder_Rows.js, the main page moved off a blog address or a copy) */
const MOVED_RE = /^moved from (https?:\/\/[^\s:]+(?::\d+)?[^\s:]*):/i;
const originOf = (u: string): string => (str(u).match(/^https?:\/\/[^/?#]+/i) || [''])[0];
const lastSeg = (u: string): string => indexPath(u).replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop()?.toLowerCase() ?? '';
/** an address ending like a copy of another page (LRU.copyOf's suffixes: -2, -copy, -old, -draft, -backup) */
const COPY_SUFFIX = /-(?:copy(?:-\d+)?|\d|old|draft|backup|bak)\/?$/i;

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
    // CR23 fix round (REVIEW_APP M5): a pair the engine or our check marked done (done_at) is no open pair
    .filter((x) => !str(x.done_at))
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
 * Every pair of live addresses of the website that answer one search and should be one page: the engine kit's ONE consolidation
 * (SP.consolidation, PLAN ADDENDUM 3 K0-K4, CR23 fix round), so the step, Needs you, the ladder's climb panel, the Content page, the page run
 * and the publish check all give the same answer, every cycle:
 *   K0 the home page is never redirected and never receives another page's text (an "improvement of the home page" published elsewhere is a
 *      page of its own: devaicon.com content-log row 17 makes no pair);
 *   K1 a copy (-2 / -copy / -old) always goes into its original (devaicon.com: /services/ai-app-development-companies-2 into
 *      /services/ai-app-development-companies, which takes the improved text);
 *   K2 of the pages that answer ONE search, the one Google shows most is kept, then indexed, then the ladder's page, then the older
 *      (techand.ai: our 0-impression /crm-service-provider-uae goes into the guide /insights/dynamics-365-crm-uae, 484 impressions);
 *   K3 an improvement published at another address follows the client's move, unless that address is itself merged into a stronger page
 *      (techand.ai: /dynamics-365-crm-uae -> /crm-service-provider-uae is dropped, so the service page stays);
 *   K4 a pair already done stays done (`done`: the pairs our daily check found one page; devaicon.com's four moves of 11-11 are never
 *      reversed or reopened by a stale inventory reading).
 * Newest first, at most 10. Pure.
 */
export function searchDuplicatesOf(o: SearchDuplicateInput): SearchDuplicatePair[] {
  const c = SP.consolidation({
    pages: (o.pages ?? []) as unknown as Record<string, unknown>[],
    logs: o.logs as unknown as Record<string, unknown>[],
    ladders: o.ladders as unknown as Record<string, unknown>[],
    settings: (o.settings ?? []) as unknown as Record<string, unknown>[],
    index: (o.index ?? []) as unknown as Record<string, unknown>[],
    done: (o.done ?? []).map((d) => ({ from: d.from, to: d.to })),
    market: marketIso(o.market) || str(o.market),
  });
  return c.pairs
    .map((p): SearchDuplicatePair => ({
      from: p.from,
      to: p.to,
      at: p.at,
      why: p.kind,
      keyword: p.keyword,
      ...(p.also?.length ? { also: p.also } : {}),
      ...(p.improved ? { improved: true } : {}),
      ...(p.other_text ? { otherText: p.other_text, keepSearch: str(p.keep_search) } : {}),
      ...(p.why ? { reason: p.why } : {}),
    }))
    .sort((a, b) => ms(b.at) - ms(a.at))
    .slice(0, MAX_PAIRS);
}

// ---------------------------------------------------------------- words

/** One plain sentence for a pair, as the step lists it. */
/** CR26: what the copy holds: newer text for the same search, or text written for another search (the engine's other_text) */
const newerOf = (p: { otherText?: string }) => (p.otherText ? `text written for "${p.otherText}"` : 'newer text');

export function duplicatePairLine(p: Pick<SearchDuplicatePair, 'from' | 'to' | 'why' | 'keyword' | 'also' | 'reverse' | 'improved' | 'otherText' | 'keepSearch'>): string {
  const from = indexPath(p.from), to = indexPath(p.to);
  const kw = str(p.keyword);
  switch (p.why) {
    case 'improved_elsewhere':
      if (p.reverse) return `${from} holds the improved text of ${to}, which is the page to keep: put the improved text on ${to}, then redirect ${from} to it.`;
      return `${to} was written to improve ${from}, but it went live at its own address and ${from} still opens.`;
    case 'same_search':
      return kw ? `${from} and ${to} both answer "${kw}".` : `${from} and ${to} answer the same search.`;
    case 'copy':
      // CR26 (PLAN O3, devaicon.com 2026-11-26): the copy's text may serve another search (content log 73 was written for "ai app development"
      // and went live on the copy of the "ai app development companies" page): the kept page keeps its own title, only fitting sections move
      // CR26 fix round (REVIEW_APP L2): newer text for the SAME search (`improved`) goes onto the original, as the engine's merge step says
      if (p.otherText) return `${from} is a copy of ${indexPath(p.also?.[0] ?? p.to)} with ${newerOf(p)}. Keep ${to} and its own title${kwFor(p.keepSearch || kw)}, move into it only the sections of ${from} that fit ${fitOf(p.keepSearch || kw)}, then redirect ${from} to ${to}.`;
      if (p.improved) return `${from} is a copy of ${indexPath(p.also?.[0] ?? p.to)} with a newer version for the same search. Put this version on ${to}, then redirect ${from} to ${to}.`;
      return `${from} is a copy of ${indexPath(p.also?.[0] ?? p.to)}.`;
    case 'moved':
      return kw ? `The main page of your ladder for "${kw}" moved from ${from} to ${to}, and ${from} still opens.` : `Your page moved from ${from} to ${to}, and ${from} still opens.`;
    default:
      return `${from} and ${to} answer the same search.`;
  }
}

/** ' for "<search>"' when the pair names its search ('' otherwise) */
const kwFor = (kw: string): string => (str(kw) ? ` for "${str(kw)}"` : '');
const fitOf = (kw: string): string => (str(kw) ? 'that search' : 'its search');

const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven'];

/** The step's title and detail when its pairs carry their kind (a step stored before CR23 has none: the caller keeps the old words). */
export function duplicateStepWords(pairs: readonly Pick<SearchDuplicatePair, 'from' | 'to' | 'why' | 'keyword' | 'also' | 'reverse' | 'improved' | 'otherText' | 'keepSearch'>[], market?: string | null): { title: string; detail: string } | null {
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
export function twoPagesLines(url: string, pairs: readonly Pick<SearchDuplicatePair, 'from' | 'to' | 'why' | 'keyword' | 'also' | 'reverse' | 'improved' | 'otherText' | 'keepSearch'>[]): string[] {
  const u = str(url);
  if (!u) return [];
  const out: string[] = [];
  for (const p of pairs) {
    const from = indexPath(p.from), to = indexPath(p.to);
    const kw = str(p.keyword) ? ` "${str(p.keyword)}"` : ' this search';
    if (samePageUrl(p.to, u)) {
      if (p.why === 'improved_elsewhere' && p.reverse) out.push(`${from} holds the improved text of this page. Put that text on this page, then redirect ${from} here with a permanent (301) redirect.`);
      else if (p.why === 'improved_elsewhere') out.push(`This page was written to improve ${from}, which is still live. Redirect ${from} here with a permanent (301) redirect, or move this text there and remove this page.`);
      else if (p.why === 'copy' && p.otherText) out.push(`${from} is a copy of this page with ${newerOf(p)}. Keep this page and its own title${kwFor(str(p.keepSearch || p.keyword))}, move into it only the sections of ${from} that fit ${fitOf(str(p.keepSearch || p.keyword))}, then redirect ${from} here with a permanent (301) redirect.`);
      else if (p.why === 'copy' && p.improved) out.push(`${from} is a copy of this page with a newer version for the same search. Put this version on this page, then redirect ${from} here with a permanent (301) redirect.`);
      else if (p.why === 'copy') out.push(`${from} is a copy of ${indexPath(p.also?.[0] ?? p.to)} and still opens. Redirect it here with a permanent (301) redirect.`);
      else if (p.why === 'moved') out.push(`This page moved here from ${from}, which still opens. Redirect ${from} here with a permanent (301) redirect.`);
      else out.push(`${from} also answers${kw}. Redirect it here with a permanent (301) redirect, after moving anything worth keeping into this page.`);
    } else if (samePageUrl(p.from, u)) {
      if (p.why === 'improved_elsewhere' && p.reverse) out.push(`This address holds the improved text of ${to}, which is the page to keep. Put the text on ${to}, then redirect this address to it with a permanent (301) redirect.`);
      else if (p.why === 'improved_elsewhere') out.push(`Its improved version went live at ${to}, and this page still opens. Redirect this page to ${to} with a permanent (301) redirect.`);
      else if (p.why === 'copy' && p.otherText) out.push(`This page is a copy of ${indexPath(p.also?.[0] ?? p.to)} with ${newerOf(p)}. Keep ${to} and its own title${kwFor(str(p.keepSearch || p.keyword))}, move into ${to} only the sections of this page that fit ${fitOf(str(p.keepSearch || p.keyword))}, then redirect this page to it with a permanent (301) redirect.`);
      else if (p.why === 'copy' && p.improved) out.push(`This page is a copy of ${indexPath(p.also?.[0] ?? p.to)} with a newer version for the same search. Put this version on ${to}, then redirect this page to it with a permanent (301) redirect.`);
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

/**
 * CR26 (client report 2026-11-26, devaicon.com, PLAN O4): what the "I published it" form and the server say when the typed address is not
 * where the page was meant to go. ONE rule, enforced by the server (services/twoPages.ts publishedAddressCheck) and shown live by the form:
 *  - `copy`: the page is a new version of a live page and the address is a copy of that page (-2, -copy, -old ...): refused, no override.
 *    A copy address is what a CMS makes when a new page is created instead of the existing one being edited (production: content log 73 went
 *    live at /services/ai-app-development-companies-2 and was marked published with one tick);
 *  - `improves`: a new version sent at any other address: two explicit choices, "Put it on <page>" (the address is changed to the page it
 *    replaces) or "Keep it as a separate page" (the audited acknowledgement `page.new_instead`, recorded on the run and in the audit log;
 *    CR26 final round, owner decision L9: both pages stay and NO redirect step is asked for that pair, now or later: the engine records
 *    `kept_separate_from` on the new page's content-log row and SP.consolidation never pairs the two);
 *  - `planned`: a new page sent at another address than planned: a note, never blocking.
 * A new version of the HOME page published at its own address is a page of its own (the home page is never redirected): no warning.
 */
export interface PublishAddressWarning {
  kind: 'copy' | 'improves' | 'planned';
  title: string;
  text: string;
  /** `copy`: the address can never be marked published */
  refuse?: boolean;
  /** `copy`: what to do instead, as numbered steps (the page's path is said here, not again and again in `text`) */
  steps?: string[];
  /** `improves`: the two choices; "Keep it as a separate page" asks once (`confirm`) before it starts the check */
  choices?: { putOn: { label: string; url: string }; separate: { label: string; ackId: string; confirm: { title: string; body: string; yes: string } } };
}

/** CR26 final round (REVIEW_VERIFY N3, owner decision L9): what "Keep it as a separate page" means, said the same way in the warning and the
 *  confirmation (the engine asks no redirect between the two pages, now or later). */
export const SEPARATE_PAGE_WORDS = 'Both pages stay. They answer the same search, so they may compete in Google. We will not ask you to redirect one of them; you can change this later.';

export function publishAddressWarning(o: { typed: string; improvesUrl?: string; plannedUrl?: string; plannedSlug?: string; ladder?: boolean; keyword?: string }): PublishAddressWarning | null {
  const typed = str(o.typed);
  if (!/^https?:\/\/\S+\.\S+/i.test(typed)) return null;
  const imp = str(o.improvesUrl);
  if (imp) {
    const place = updatePlaceOf({ url: imp }, typed);
    if (place === 'same' || place === 'own_page' || !place) return null;
    const p = indexPath(imp), t = indexPath(typed);
    // CR26 fix round (review M4, L8): one rule with the Content card (versionKeepsPageSearch): a version that keeps the page's own search
    // replaces its text; an older one written for another search only gives the page the sections that fit. The path is named in the title
    // and the steps, not nine times over (a 13-line block on a phone).
    if (place === 'copy') {
      const keeps = versionKeepsPageSearch({ improvesUrl: imp, plannedSlug: o.plannedSlug });
      return {
        kind: 'copy',
        refuse: true,
        title: `${t} is a copy of ${p}`,
        text:
          (keeps ? 'This version replaces the text of that page, so it goes on the page itself. ' : 'This version was written for another search than that page, so it does not go on a page of its own. ') +
          'A CMS makes a copy address like this when a new page is created instead of the page being edited, and the copy competes with the page in Google. A copy address cannot be marked published.',
        steps: [
          keeps ? `Open ${p} in your CMS, replace its text with this version and keep its address.` : `Open ${p} in your CMS. Keep its own title and main heading, and move into it only the sections of this version that fit its search.`,
          `Delete the copy, or redirect it to ${p} with a permanent (301) redirect.`,
        ],
      };
    }
    return {
      kind: 'improves',
      title: `This page is a new version of ${p}`,
      text:
        `You entered ${t}. Choose one: put it on ${p} (replace that page's text and keep its address), or keep it as a separate page. ` +
        `${SEPARATE_PAGE_WORDS}`,
      choices: {
        putOn: { label: `Put it on ${p}`, url: imp },
        separate: {
          label: 'Keep it as a separate page',
          ackId: pageNewInsteadId(str(o.keyword), imp),
          // CR26 fix round (review M5): asked once, in words, before the audited choice starts the check
          confirm: {
            title: 'Keep two pages for one search?',
            body: `${SEPARATE_PAGE_WORDS} We record your choice on this check and in your company's audit log, and track ${t} as its own page.`,
            yes: 'Yes, keep it as a separate page',
          },
        },
      },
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

/**
 * CR26 final round (REVIEW_VERIFY N2): THE rule the form and the server both ask (services/twoPages.ts publishedAddressRule). Two cases are not
 * "another address" and get no warning, no refusal and no two-choice block:
 *  - `recordedUrl`: a Re-check of the address the page is already recorded published at (the check only reads the live page; at a copy the
 *    engine refuses to record it and says the copy step);
 *  - `moved`: the page it improves moved to the typed address with a permanent (301) redirect (our move, the merge step done, Page Watch,
 *    Index coverage: the server's knownMovesOf; the form knows the moves its content items carry).
 * Pure.
 */
export function publishAddressWarningFor(o: Parameters<typeof publishAddressWarning>[0] & { recordedUrl?: string; moved?: boolean }): PublishAddressWarning | null {
  if (str(o.recordedUrl) && samePageUrl(str(o.recordedUrl), str(o.typed))) return null;
  const w = publishAddressWarning(o);
  return w && w.kind === 'improves' && o.moved ? null : w;
}
