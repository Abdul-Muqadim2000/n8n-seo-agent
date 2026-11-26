// CR26 (client report 2026-11-26, devaicon.com issue I1, PLAN O3 / O4 / C2): a page run that improves a live page is a NEW VERSION of that
// page, never a new page. On production the run of 20 Nov (content log 73, "ai app development") was planned as an update of
// /services/ai-app-development-companies, but nothing the client saw said so: the package carried a new slug, a new title and H1, the Content
// card named only the address it went live at (the CMS made it /services/ai-app-development-companies-2) and the report showed "URL slug
// ai-app-development" beside "Suggested URL .../ai-app-development-companies". The client read two pages for one search.
//
// One reading of "this run updates <url>" for every screen: the engine's `update` block (C2, on the callback and in meta.json), else, for
// runs from before it, the page the run improved (`existing_page.url` / `existing_page_url`, or the content log row's). Pure.

import { indexPath, isSiteRoot, samePageUrl } from './indexing';
import { LRU } from './ladder-rules';

/** The live page a page run replaces the text of. */
export interface PageUpdate {
  /** the page's address (absolute when known) */
  url: string;
  /** its path ('/' for the home page) */
  path: string;
  /** the last part of its address: the slug a CMS knows it by ('' for the home page) */
  slug: string;
  /** what the page said before (absent on runs from before the engine sent it) */
  previousTitle: string;
  previousH1: string;
  /** the search the page belongs to (its title and main heading keep it) */
  ownerSearch: string;
}

/** The step, in the words every screen uses. */
export const UPDATE_STEP = "Replace that page's text; keep its address.";

/** The step for a version written for another search than its page's (runs from before the engine kept the page's own search): the page
 *  keeps its own title and main heading, and only the sections that fit its search move into it. */
export const UPDATE_STEP_OTHER_SEARCH = "Keep that page's own title and main heading; move into it only the sections that fit its search.";

/** "New version of /services/x" */
export const updateHeadline = (u: Pick<PageUpdate, 'path'>): string => `New version of ${u.path}`;

/** Why a new page would hurt, in one sentence (the report's callout and the publish form). */
export const updateWhy = (u: Pick<PageUpdate, 'path'>): string =>
  `Do not create a new page for it: a new page gets another address (often ${u.path === '/' ? '/home-2' : `${u.path.replace(/\/+$/, '')}-2`}) and competes with ${u.path} in Google.`;

type P = Record<string, unknown>;
const obj = (v: unknown): P => (v && typeof v === 'object' && !Array.isArray(v) ? (v as P) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const isUrl = (u: string): boolean => /^https?:\/\/[^/\s]+/i.test(u);

/** The last part of a page's address ('' for the home page). */
export function slugOfUrl(url: string): string {
  const p = indexPath(url).replace(/[?#].*$/, '').replace(/\/+$/, '');
  return p.split('/').pop()?.toLowerCase() ?? '';
}

/** An update block from its parts; null without an address. A path is made absolute with `domain` when given. */
export function pageUpdateFrom(o: { url?: unknown; path?: unknown; previous_title?: unknown; previous_h1?: unknown; owner_search?: unknown; domain?: unknown }): PageUpdate | null {
  let url = str(o.url);
  const p = str(o.path);
  if (!url && p.startsWith('/')) {
    const d = str(o.domain).replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    url = d ? `https://${d}${p}` : p;
  }
  if (!url || (!isUrl(url) && !url.startsWith('/'))) return null;
  const path = isUrl(url) ? indexPath(url).replace(/[?#].*$/, '') : url;
  return { url, path: path || '/', slug: slugOfUrl(url), previousTitle: str(o.previous_title), previousH1: str(o.previous_h1), ownerSearch: str(o.owner_search) };
}

/**
 * The page a content report's run replaces the text of: the engine's `update` block (callback, then meta.json), else the page the run
 * improved on runs from before it (`existing_page.url`, then `existing_page_url`). Null for a new page, and for a run that looked at a page and
 * left it alone (`existing_page_unconfirmed` / `existing_page_unread`: written as a page of its own).
 */
export function pageUpdateOf(payload: P | null | undefined): PageUpdate | null {
  const p = obj(payload);
  const meta = obj(p.meta);
  const domain = str(p.domain) || str(meta.domain);
  // C2: `update: null` is the engine saying "a new page" (it wins over an older field the same payload may still carry)
  if ('update' in p && (p.update === null || typeof p.update === 'object')) return p.update ? pageUpdateFrom({ ...obj(p.update), domain }) : null;
  if ('update' in meta && (meta.update === null || typeof meta.update === 'object')) return meta.update ? pageUpdateFrom({ ...obj(meta.update), domain }) : null;
  if (str(obj(p.existing_page_unconfirmed).url) || str(obj(p.existing_page_unread).url)) return null;
  const ex = obj(p.existing_page);
  const url = str(ex.url) || str(p.existing_page_url);
  return url ? pageUpdateFrom({ url, previous_title: ex.title, previous_h1: ex.h1, domain }) : null;
}

/** The page a written page (a Content item, a content log row) replaces the text of: the page it improves, else none. */
export function pageUpdateOfItem(i: { improvesUrl?: string | null; existingPageUrl?: string | null; existing_page_url?: string | null }): PageUpdate | null {
  const url = str(i.improvesUrl) || str(i.existingPageUrl) || str(i.existing_page_url);
  return url ? pageUpdateFrom({ url }) : null;
}

const lastSegOf = (slug: string): string => str(slug).toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? '';

/**
 * CR26 fix round (review M4): ONE answer to "does this written version keep its page's own search?", read by the Content card (written and
 * live), the "I published it" form and its copy refusal, so they never give two opposite steps for one page.
 *  - yes for every run that carries the engine's `update` block (PLAN O3, C2): its title and main heading keep the page's own search and its
 *    slug is the page's own (the content log keeps planned_slug = that slug), so the version simply replaces the page's text;
 *  - no when the merge step's pair says the copy holds text written for another search (`otherText`, SP.consolidation), or when the run
 *    planned ANOTHER slug than its page's (a run from before C2: production content log 73 planned "ai-app-development" for
 *    /services/ai-app-development-companies, with a title and heading written for "ai app development"). Then the page keeps its own title and
 *    heading and only the sections that fit its search move into it (the engine's consolidateText says the same).
 * No planned slug known: yes (nothing says the text was written for another search).
 */
export function versionKeepsPageSearch(i: { improvesUrl?: string | null; existingPageUrl?: string | null; existing_page_url?: string | null; plannedSlug?: string | null; otherText?: string | null }): boolean {
  if (str(i.otherText)) return false;
  const u = pageUpdateOfItem(i);
  if (!u || !u.slug) return true;
  const planned = lastSegOf(str(i.plannedSlug));
  return !planned || planned === u.slug;
}

/** The rule above for a content report's payload: a run that carries the engine's `update` block keeps its page's search (C2); an older
 *  run is read from the slug it delivered (`meta.slug`, exec 16374: "ai-app-development" for /services/ai-app-development-companies). */
export function payloadKeepsPageSearch(payload: P | null | undefined): boolean {
  const p = obj(payload);
  const meta = obj(p.meta);
  if (('update' in p && p.update && typeof p.update === 'object') || ('update' in meta && meta.update && typeof meta.update === 'object')) return true;
  const u = pageUpdateOf(p);
  return u ? versionKeepsPageSearch({ improvesUrl: u.url, plannedSlug: str(meta.slug) }) : true;
}

/** The step before a new version is live, by the rule above. */
export const updateStepOf = (i: Parameters<typeof versionKeepsPageSearch>[0]): string => (versionKeepsPageSearch(i) ? UPDATE_STEP : UPDATE_STEP_OTHER_SEARCH);

/** The step once a new version went live at a copy of its page (`where`: the copy's path), by the rule above. */
export function copyMergeStep(u: Pick<PageUpdate, 'path'>, where: string, keeps: boolean): string {
  return keeps
    ? `Put this version on ${u.path} (replace its text, keep its address), then redirect ${where} to ${u.path} with a permanent (301) redirect.`
    : `Keep ${u.path} and its own title, move into it only the sections that fit its search, then redirect ${where} to ${u.path} with a permanent (301) redirect.`;
}

/** Where a new version went live, against the page it replaces: at that page, at a copy of it (-2, -copy, -old), elsewhere, or (the home
 *  page's new version) at a page of its own, which keeps the home page as it is. */
export type UpdatePlace = 'same' | 'copy' | 'elsewhere' | 'own_page';

export function updatePlaceOf(update: Pick<PageUpdate, 'url'>, at: string): UpdatePlace | null {
  const u = str(update.url), a = str(at);
  if (!u || !a) return null;
  if (samePageUrl(u, a)) return 'same';
  if (isSiteRoot(u)) return 'own_page';
  return isCopyAddress(a, u) ? 'copy' : 'elsewhere';
}

/** `at` is a copy address of `original` (the engine kit's one copy rule, LRU.copyOf: -2, -copy, -old, -draft, -backup). */
export function isCopyAddress(at: string, original: string): boolean {
  if (!str(at) || !str(original) || samePageUrl(at, original)) return false;
  const c = LRU.copyOf(at, [original]);
  return !!c && LRU.urlKey(c) === LRU.urlKey(original);
}

/**
 * The Content card's words about a new version of a page (null for a new page): the headline, where it stands (`fact`) and the step
 * (`step`, '' when there is none). Once it is live, where it went live against the page it replaces. The direction always follows the one
 * consolidation rule (SP.consolidation, K1): a copy goes into its original, never the other way. The card shows `step` only when no open
 * merge step on the Pipeline already says it (TwoPagesNote).
 */
export function updateCardLines(i: { improvesUrl?: string | null; existingPageUrl?: string | null; publishedUrl?: string | null; live: boolean; moved?: { from: string } | null; ownPageFromHome?: boolean; plannedSlug?: string | null; otherText?: string | null }): { headline: string; fact: string; step: string; tone: 'info' | 'warning' } | null {
  const u = pageUpdateOfItem(i);
  if (!u) return null;
  const headline = updateHeadline(u);
  const keeps = versionKeepsPageSearch(i);
  if (!i.live) return { headline, fact: '', step: keeps ? UPDATE_STEP : UPDATE_STEP_OTHER_SEARCH, tone: 'info' };
  const at = str(i.publishedUrl);
  const place = updatePlaceOf(u, at);
  if (!place || place === 'same') return { headline, fact: `Live at ${u.path}, the page it replaces.`, step: '', tone: 'info' };
  const where = indexPath(at);
  if (i.ownPageFromHome || place === 'own_page') return { headline, fact: `Published at ${where} as a page of its own; your home page stays as it is.`, step: '', tone: 'info' };
  // the card's dated "Moved:" line says the rest (our daily check saw the old address redirect here)
  if (i.moved && samePageUrl(i.moved.from, u.url)) return { headline, fact: '', step: '', tone: 'info' };
  if (place === 'copy')
    return {
      headline,
      fact: `It went live at ${where}, a copy of ${u.path}, instead of on ${u.path} itself.`,
      step: copyMergeStep(u, where, keeps),
      tone: 'warning',
    };
  return {
    headline,
    fact: `It went live at ${where}, a separate page, while ${u.path} still answers the same search.`,
    step: 'Make them one page: redirect one to the other with a permanent (301) redirect. The step on your Pipeline says which one to keep.',
    tone: 'warning',
  };
}

/** CR26 (plain help next to a rung number): a rung is a group of pages, not one page. */
export const RUNG_HELP = 'A rung is a group of pages of similar difficulty. A ladder climbs from the easiest rung to its main page, and one rung can hold several pages, each for its own search.';
