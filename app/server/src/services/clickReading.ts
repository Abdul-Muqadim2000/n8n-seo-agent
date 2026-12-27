import { and, desc, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import {
  CLICK_RATE,
  classifyRows,
  cleanDomain,
  countryOf,
  decodeEntities,
  explainChange,
  isRedirectUrl,
  isUtilityPage,
  judgePages,
  n8nSiteId,
  nextClicks,
  pageKey,
  poisonedSnapshot,
  priorRate,
  readableDate,
  SNIPPET_OPEN,
  urlOnHost,
  type AiPage,
  type ClickCause,
  type ClickChange,
  type ClickDevice,
  type ClickPage,
  type ClickRow,
  type PageState,
  type RankHistoryRow,
  type SitePageRow,
  type UsedRow,
} from '@seo/shared';
import { db, schema } from '../db';
import type { SiteRow } from '../db/schema';
import { readPage, type PageRead } from '../lib/htmlScan';
import { rows as n8nRows, siteRows } from '../n8n/client';
import { GoogleRefused, gscReader, type GscReader, type GscRow } from './google';
import { indexPageRows } from './indexing';
import { settlePages } from './settleInputs';
import { fetchPublicText } from './verify';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md S3 / S4): the weekly reading of a website's Google clicks. Two periods of 28 final days, by
// search, page, device and country; why the clicks moved; the pages that earn fewer clicks than their places should, and why. A reading that
// fails stores nothing: the last good one stays, with its date. What Google or a page did not tell us is written down as not read.

type Log = Pick<FastifyBaseLogger, 'info' | 'warn'>;
const DAY = 864e5;
const S = (v: unknown) => (v == null ? '' : String(v)).trim();
export const dayPlus = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
/** Google's days are Pacific days */
export const pacificDay = (now: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
/** Google reports showings inside its AI answers from this day on */
const AI_FROM = '2026-05-18';
const DAYS = CLICK_RATE.test.days;

export class ReadingFailed extends Error {
  constructor(public code: 'not_connected' | 'late' | 'failed', message: string) {
    super(message);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Google's rows, one line per search, page and device
// ---------------------------------------------------------------------------------------------------------------------------------

const TRACKING = /^(utm_\w+|gclid|gbraid|wbraid|fbclid|msclkid|srsltid|ref)$/i;
/** the page an address is, without its #jump and its campaign tags; null when a query string is left (it may be another page) */
export function cleanPageUrl(url: string): string | null {
  const [base = '', query = ''] = url.split('#')[0]!.split('?');
  return query.split('&').some((p) => p && !TRACKING.test(p.split('=')[0]!)) ? null : base;
}

export interface MergedRows {
  rows: ClickRow[];
  /** page key -> the address Google showed most */
  urls: Map<string, string>;
}
/** Countries (and http / www / campaign copies of one address) added up, the position weighted by impressions. Pages of other hosts are left out. */
export function mergeGscRows(raw: readonly GscRow[], domain: string, dims: { query: number; page: number; device: number }): MergedRows {
  const m = new Map<string, ClickRow & { pw: number }>();
  const shown = new Map<string, Map<string, number>>();
  for (const r of raw) {
    const url = r.keys[dims.page] ?? '';
    const clean = cleanPageUrl(url);
    if (!clean || !urlOnHost(clean, domain)) continue;
    const page = pageKey(clean);
    const query = dims.query < 0 ? '' : (r.keys[dims.query] ?? '');
    const device = (r.keys[dims.device] ?? 'DESKTOP').toUpperCase() as ClickDevice;
    const k = `${page}\n${device}\n${query}`;
    const e = m.get(k) ?? { query, page, device, clicks: 0, impressions: 0, position: 0, pw: 0 };
    e.clicks += r.clicks;
    e.impressions += r.impressions;
    e.pw += r.position * r.impressions;
    m.set(k, e);
    const u = shown.get(page) ?? new Map<string, number>();
    u.set(clean, (u.get(clean) ?? 0) + r.impressions);
    shown.set(page, u);
  }
  return {
    rows: [...m.values()].map(({ pw, ...e }) => ({ ...e, position: e.impressions ? pw / e.impressions : 0 })),
    urls: new Map([...shown].map(([k, u]) => [k, [...u].sort((a, b) => b[1] - a[1])[0]![0]])),
  };
}

/** Google leaves rare searches out of the search list but counts them in the page totals: one line per page and device for that rest. */
export function withUnnamed(named: readonly ClickRow[], totals: readonly ClickRow[]): { rows: ClickRow[]; hiddenShare: number | null } {
  const have = new Map<string, { clicks: number; impressions: number; pw: number }>();
  for (const r of named) {
    const e = have.get(`${r.page}\n${r.device}`) ?? { clicks: 0, impressions: 0, pw: 0 };
    e.clicks += r.clicks;
    e.impressions += r.impressions;
    e.pw += r.position * r.impressions;
    have.set(`${r.page}\n${r.device}`, e);
  }
  const rest: ClickRow[] = [];
  let clicks = 0;
  let hidden = 0;
  for (const t of totals) {
    const h = have.get(`${t.page}\n${t.device}`) ?? { clicks: 0, impressions: 0, pw: 0 };
    const c = Math.max(0, t.clicks - h.clicks);
    const i = Math.max(c, t.impressions - h.impressions);
    clicks += t.clicks;
    hidden += c;
    if (i > 0) rest.push({ query: '', page: t.page, device: t.device, clicks: c, impressions: i, position: Math.min(100, Math.max(1, (t.position * t.impressions - h.pw) / i)) });
  }
  return { rows: [...named, ...rest], hiddenShare: clicks ? Math.round((hidden / clicks) * 100) / 100 : null };
}

export interface Period {
  start: string;
  end: string;
}
export interface GscPeriod extends Period {
  named: ClickRow[];
  all: ClickRow[];
  urls: Map<string, string>;
  /** null: not known (nothing clicked, or the list was cut) */
  hiddenShare: number | null;
  /** the website has more searches than one reading takes: the rarest are only in the page totals */
  capped: boolean;
  /** null: Google did not report it */
  ai: AiPage[] | null;
}

/** One period of Google's final figures. The AI part may be refused (null); anything else that fails fails the reading. */
export async function readPeriod(google: GscReader, domain: string, p: Period, withAi = true): Promise<GscPeriod> {
  const q = { start: p.start, end: p.end };
  const list = await google.read({ ...q, dimensions: ['query', 'page', 'device', 'country'] });
  const named = mergeGscRows(list.rows, domain, { query: 0, page: 1, device: 2 });
  const totals = mergeGscRows((await google.read({ ...q, dimensions: ['page', 'device'] })).rows, domain, { query: -1, page: 0, device: 1 });
  const ai =
    withAi && p.start >= AI_FROM
      ? await google.read({ ...q, dimensions: ['page'], ai: true }).then((r) => {
          const m = new Map<string, AiPage>();
          for (const x of mergeGscRows(r.rows, domain, { query: -1, page: 0, device: 9 }).rows) m.set(x.page, { page: x.page, clicks: x.clicks, impressions: x.impressions });
          return [...m.values()];
        }, () => null)
      : null;
  const all = withUnnamed(named.rows, totals.rows);
  return { ...p, named: named.rows, all: all.rows, hiddenShare: list.capped ? null : all.hiddenShare, capped: list.capped, urls: new Map([...totals.urls, ...named.urls]), ai };
}

/** The newest whole period of final days (`first` = the first day Google has anything), or 'none' when Google has shown the website nothing. Google that is late is an error, never zeros. */
export async function finalPeriod(google: GscReader, now: number): Promise<{ end: string; empty: boolean; first: string }> {
  const today = pacificDay(now);
  const from = dayPlus(today, -2 * DAYS - 10);
  // one period more than is compared: a website that is rarely shown may have nothing in the first days of the earlier period and still be old
  const since = dayPlus(from, -DAYS);
  const all = (await google.read({ start: since < CLICK_RATE.cleanFrom ? CLICK_RATE.cleanFrom : since, end: dayPlus(today, -1), dimensions: ['date'] })).rows.map((r) => r.keys[0] ?? '').filter(Boolean).sort();
  const days = all.filter((d) => d >= from);
  const last = days.at(-1);
  const usual = dayPlus(today, -4);
  if (!last) return { end: usual, empty: true, first: '' };
  const first = all[0]!;
  // days without a showing have no row: on a website shown on few days a gap is normal, on any other it means Google is late
  if (last < dayPlus(today, -10)) {
    if (days.length < DAYS && all.length < Math.round(DAYS * 1.4)) return { end: usual, empty: false, first };
    throw new ReadingFailed('late', `The newest final day is ${last}`);
  }
  return { end: last > usual || days.length >= DAYS ? last : usual, empty: false, first };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// S4: why a page is clicked less, with the evidence
// ---------------------------------------------------------------------------------------------------------------------------------

/** A stored results page of one search: what Google showed on that day. We never buy one here. */
export interface StoredResults {
  at: string;
  results: { position: number; host: string; url: string; title: string; description: string }[];
  aiOverview: boolean | null;
  ads: boolean | null;
}
const RESULTS_DAYS = 35;
const json = (v: unknown): any => {
  if (v && typeof v === 'object') return v;
  try {
    return JSON.parse(S(v) || 'null');
  } catch {
    return null;
  }
};
const hostOf = (u: string) => (u.match(/^https?:\/\/([^/?#:]+)/i)?.[1] ?? '').toLowerCase().replace(/^www\./, '');
const plain = (v: unknown, max: number) => decodeEntities(S(v).slice(0, max * 2)).replace(/[<>\s]+/g, ' ').trim().slice(0, max);

/** The newest stored results page of a search in the website's market (desktop), at most RESULTS_DAYS old; null = none, or it cannot be read. */
export async function storedResults(site: Pick<SiteRow, 'domain' | 'country'>, search: string, now: number, read: { cache?: typeof n8nRows; ranks?: typeof siteRows } = {}): Promise<StoredResults | null> {
  const kw = search.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const market = countryOf(site.country)?.code;
  if (!kw || !market) return null;
  const fresh = (at: string) => {
    const t = Date.parse(at);
    return Number.isFinite(t) && now - t < RESULTS_DAYS * DAY;
  };
  const [cached, ranks] = await Promise.all([
    (read.cache ?? n8nRows)<Record<string, unknown>>('cache', { filters: [{ columnName: 'key', condition: 'ilike', value: `serp:${kw.replace(/[%_\\]/g, '_')}|${market}|%` }], max: 6 }).catch(() => []),
    (read.ranks ?? siteRows)<RankHistoryRow>('rankHistory', site.domain, { extra: [{ columnName: 'keyword', condition: 'eq', value: search }], sortBy: 'checked_at:desc', max: 5 }).catch(() => []),
  ]);
  const out: StoredResults[] = [];
  for (const row of cached) {
    const v = json(row.value);
    if (!S(row.key).startsWith(`serp:${kw}|${market}|`) || !S(row.key).endsWith('|desktop') || !v || !fresh(S(v.at)) || !Array.isArray(v.items)) continue;
    const organic = v.items.filter((x: any) => x?.type === 'organic');
    if (!organic.length || organic.some((x: any) => isRedirectUrl(x.url))) continue;
    out.push({
      at: S(v.at),
      results: organic.slice(0, 10).map((x: any) => ({ position: Number(x.rank_group) || 0, host: hostOf(S(x.url)) || S(x.domain), url: S(x.url), title: plain(x.title, 120), description: plain(x.description, 160) })),
      aiOverview: typeof v.ai_overview_seen === 'boolean' ? v.ai_overview_seen : null,
      // ads are not always reported: seen = true, else we do not know
      ads: Array.isArray(v.item_types) && v.item_types.includes('paid') ? true : null,
    });
  }
  for (const r of ranks) {
    const snap = json(r.snapshot_json);
    if ((S(r.device) && S(r.device) !== 'desktop') || !snap || !Array.isArray(snap.top) || !snap.top.length || poisonedSnapshot(snap) || !fresh(S(r.checked_at))) continue;
    const f = json(r.features_json);
    out.push({
      at: S(r.checked_at),
      results: snap.top.slice(0, 10).map((x: any) => ({ position: Number(x.p) || 0, host: hostOf(S(x.u)), url: S(x.u), title: plain(x.t, 120), description: '' })),
      aiOverview: typeof f?.ai_overview?.shown === 'boolean' ? f.ai_overview.shown : null,
      ads: null,
    });
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] ?? null;
}

const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
export const sameText = (a: string, b: string) => wordsOf(a).join(' ') === wordsOf(b).join(' ');
/**
 * Google cuts long titles and adds or drops the site name, before or after: those are still the page's own title. A shorter title without a
 * sign that it was cut ("Pricing" for "Pricing plans for teams") is another title, often the earlier one.
 */
export function sameTitle(shown: string, own: string, brands: readonly string[] = []): boolean {
  return titleMatch(shown, own, brands) !== 'other';
}
/** 'exact' = the whole title, but for the site's name; 'part' = cut, or without its first or last part */
function titleMatch(shown: string, own: string, brands: readonly string[]): 'exact' | 'part' | 'other' {
  const flat = (s: string) => wordsOf(s.replace(/&/g, ' and ')).join(' ');
  const names = new Set(brands.map(flat).filter(Boolean));
  const partsOf = (s: string) => s.split(/\s+[|:\u00B7\u00BB\u2010-\u2015-]\s+|\s*\|\s*|:\s+/).filter((x) => flat(x));
  const bare = (s: string) => flat(partsOf(s).filter((x) => !names.has(flat(x))).join(' '));
  const forms = (s: string) => {
    const parts = partsOf(s);
    return new Set([flat(s), bare(s), ...(parts.length > 1 ? [parts.slice(1).join(' '), parts.slice(0, -1).join(' ')].map(flat) : [])].filter(Boolean));
  };
  const full = forms(own);
  const [head = '', tail] = shown.split(/\.{3,}|\u2026/);
  if (tail !== undefined) return flat(head).length > 0 && [...forms(head)].some((h) => [...full].some((f) => f.startsWith(h) && (h.split(' ').length > 1 || f === h))) ? 'part' : 'other';
  if (flat(shown) === flat(own) || (!!bare(own) && bare(shown) === bare(own))) return 'exact';
  return full.has(flat(shown)) || forms(shown).has(flat(own)) ? 'part' : 'other';
}
/** Does Google show the new title and not the earlier one? Null: what it shows fits both ("CRM soft..."). */
export function showsNew(shown: string, before: string, chosen: string, brands: readonly string[] = []): boolean | null {
  const now = titleMatch(shown, chosen, brands);
  const old = titleMatch(shown, before, brands);
  if (now === 'other' || old === 'other') return now !== 'other';
  return now === old ? null : now === 'exact';
}
/** the title Google showed for this page in a stored results page; null when the page is not in it */
export const shownTitle = (r: StoredResults | null, key: string): string | null => r?.results.find((x) => x.url && pageKey(x.url) === key)?.title || null;

const VAGUE = new Set(['home', 'homepage', 'home page', 'welcome', 'untitled', 'services', 'products', 'blog', 'page', 'about us', 'contact us', 'index']);
const count = (n: number) => Math.round(n).toLocaleString('en-US');

export interface CauseInput {
  key: string;
  mainSearch: string;
  rows: readonly UsedRow[];
  urls: ReadonlyMap<string, string>;
  period: Period;
  /** the live page as read in this reading; null = we could not read it */
  page: Pick<PageRead, 'title' | 'description'> | null;
  /** the other pages that carry the same title */
  sameTitleAs: string[];
  results: StoredResults | null;
  aiRead: boolean;
  brandNames?: readonly string[];
}
export function causeOf(o: CauseInput): { cause: ClickCause; evidence: string[] } {
  const causes: ClickCause[] = [];
  const evidence: string[] = [];
  const add = (cause: ClickCause, line: string) => {
    causes.push(cause);
    evidence.push(line);
  };
  const days = `${readableDate(o.period.start)} to ${readableDate(o.period.end)}`;
  const mine = o.rows.filter((r) => r.page === o.key);
  const sum = (xs: readonly UsedRow[]) => xs.reduce((a, r) => a + r.impressions, 0);
  const of = o.rows.filter((r) => r.query === o.mainSearch && r.position <= 20.5);
  const own = sum(of.filter((r) => r.page === o.key));
  const others = [...new Set(of.map((r) => r.page))].filter((p) => p !== o.key).map((p) => ({ p, n: sum(of.filter((r) => r.page === p)) })).filter((x) => x.n >= Math.max(20, own * 0.25)).sort((a, b) => b.n - a.n);
  if (others[0]) add('two_pages', `Google showed two of your pages for "${o.mainSearch}": this one ${count(own)} times and ${o.urls.get(others[0].p) ?? others[0].p} ${count(others[0].n)} times (${days}).`);
  const brandShown = sum(mine.filter((r) => r.use === 'other_brand'));
  if (brandShown > sum(mine) / 2) add('other_brand', `Most of its showings (${count(brandShown)} of ${count(sum(mine))}, ${days}) are searches for another company's name.`);
  if (o.results) {
    const on = readableDate(new Date(Date.parse(o.results.at)).toISOString());
    const crowd = [o.results.aiOverview ? 'an AI answer' : '', o.results.ads ? 'ads' : ''].filter(Boolean);
    if (crowd.length) add('crowded', `Google's results for "${o.mainSearch}" also showed ${crowd.join(' and ')} (read ${on}).`);
    const shown = shownTitle(o.results, o.key);
    if (shown && o.page?.title && !sameTitle(shown, o.page.title, o.brandNames)) add('google_other_title', `Google showed "${shown}" instead of your title "${o.page.title}" (read ${on}).`);
    else if (!shown) evidence.push(`This page was not among the results we read on ${on}, so we do not know which title Google shows.`);
  } else evidence.push(`Google's results page for "${o.mainSearch}" was not read in the last ${RESULTS_DAYS} days, so we do not know what is above you or which title Google shows.`);
  if (o.page) {
    const t = o.page.title;
    const tw = new Set(wordsOf(t));
    if (!t) add('weak_text', 'The page has no title.');
    else if (VAGUE.has(wordsOf(t).join(' ')) || tw.size < 2) add('weak_text', `The title "${t}" does not say what the page is about.`);
    else if (o.mainSearch && !wordsOf(o.mainSearch).some((w) => w.length > 2 && tw.has(w))) add('weak_text', `The title "${t}" has none of the words of "${o.mainSearch}".`);
    if (t && o.sameTitleAs.length) add('weak_text', `${o.sameTitleAs[0]} has the same title.`);
    if (!o.page.description) add('weak_text', 'The page has no description, so Google writes one from the page text.');
  } else evidence.push('We could not open the page, so its title and description were not checked.');
  if (!o.aiRead) evidence.push('Google did not tell us how often this page was shown inside its AI answers.');
  const order: ClickCause[] = ['two_pages', 'other_brand', 'crowded', 'google_other_title', 'weak_text'];
  return { cause: order.find((c) => causes.includes(c)) ?? (o.page && o.results ? 'none' : 'not_checked'), evidence: evidence.map((e) => e.slice(0, 500)).slice(0, 8) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The reading
// ---------------------------------------------------------------------------------------------------------------------------------

export interface ReadingSummary extends Period {
  previous: Period | null;
  noData: boolean;
  fetchedAt: string;
  change: ClickChange | null;
  hiddenShare: number | null;
  /** the list of searches was cut at its limit */
  capped?: boolean;
  deepShare: number | null;
  prompts: number;
  otherBrand: number;
  /** showings inside Google's AI answers; null = Google did not report them */
  aiAnswers: number | null;
  aiAnswersPrev: number | null;
  /** this website's clicks per usual click, and how much its pages vary (the proof uses it) */
  level: number;
  dispersion: number;
}
export type PageFigures = Pick<ClickPage, 'title' | 'mainSearch' | 'position' | 'impressions' | 'clicks' | 'allClicks' | 'usualClicks' | 'clicksToWin' | 'searches'>;
export interface FoundPage {
  urlKey: string;
  url: string;
  kind: ClickPage['kind'];
  state: PageState;
  cause: ClickCause;
  evidence: string[];
  figures: PageFigures;
}

export interface ReadingDeps {
  google: (domain: string) => Promise<GscReader | null>;
  fetchPage: typeof fetchPublicText;
  results: (site: SiteRow, search: string, now: number) => Promise<StoredResults | null>;
  /** the pages that are not judged (gone, moved, kept out of Google); `strict`: throws when a list cannot be read */
  unusable: (site: SiteRow, strict?: boolean) => Promise<Set<string>>;
  titles: (site: SiteRow) => Promise<{ url: string; title: string }[]>;
  /** page and search -> why nothing may be started now; null = free */
  holds: (site: SiteRow) => Promise<((url: string, search: string) => string | null) & { unread?: boolean }>;
}
const LOGIN = /\/(log-?in|sign-?in|sign-?up|register|my-?account|account|cart|checkout|wp-login\.php|wp-admin|reset-password|forgot-password)(\/|$)/i;
const NO = new Set(['', 'no', 'false', '0', 'unread']);

export const readingDeps: ReadingDeps = {
  google: (domain) => gscReader(domain),
  fetchPage: (...a) => fetchPublicText(...a),
  results: (site, search, now) => storedResults(site, search, now),
  unusable: async (site, strict = false) => {
    const out = new Set<string>();
    const [index, pages] = strict
      ? await Promise.all([indexPageRows(site.domain), n8nRows<SitePageRow>('pages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(site.domain) }], max: 3000 })])
      : await Promise.all([indexPageRows(site.domain).catch(() => []), settlePages(site.domain)]);
    for (const r of index) if (Number(r.http_status) >= 400 || !NO.has(S(r.noindex).toLowerCase()) || (S(r.final_url) && pageKey(S(r.final_url)) !== pageKey(r.url))) out.add(pageKey(r.url));
    for (const r of pages) if (Number(r.http_status) >= 300) out.add(pageKey(r.url));
    return out;
  },
  titles: async (site) => (await settlePages(site.domain)).filter((p: SitePageRow) => S(p.title) && !(Number(p.http_status) >= 300)).map((p) => ({ url: S(p.url), title: S(p.title) })),
  holds: async (site) => (await import('./clickRate')).holdsFor(site),
};

const MAX_SNIPPET = 10;
const MAX_RANKING = 15;
export const MAX_HTML = 1024 * 1024;
/** a page that trickles must not hold the weekly job, or a person, for longer than this */
const PAGE_READ = { totalMs: 20_000, charset: true };

/** Reads the live page of a website: null when it did not open, is another page now, or is on another host. */
export async function readLivePage(url: string, domain: string, fetchPage: typeof fetchPublicText = fetchPublicText, maxText?: number): Promise<(PageRead & { url: string }) | null> {
  if (!urlOnHost(url, domain)) return null;
  const r = await fetchPage(url.replace(/^http:/i, 'https:'), MAX_HTML, 4, PAGE_READ).catch(() => null);
  if (!r || r.status < 200 || r.status >= 300 || !r.text || pageKey(r.finalUrl) !== pageKey(url)) return null;
  const page = readPage(r.text, decodeEntities, maxText);
  return page.title || page.h1 || page.text ? { ...page, url: r.finalUrl } : null;
}

export async function makeReading(site: SiteRow, now: number, deps: ReadingDeps = readingDeps): Promise<{ summary: ReadingSummary; pages: FoundPage[]; held: string[] }> {
  const domain = cleanDomain(site.domain);
  const google = await deps.google(domain);
  if (!google) throw new ReadingFailed('not_connected', 'No Search Console property of this website can be read');
  const { end, empty, first } = await finalPeriod(google, now);
  const cur: Period = { start: dayPlus(end, 1 - DAYS), end };
  const before: Period = { start: dayPlus(end, 1 - 2 * DAYS), end: dayPlus(end, -DAYS) };
  if (cur.start < CLICK_RATE.cleanFrom) throw new ReadingFailed('late', 'Not enough reliable days yet');
  // a website Google knows for less than two periods has nothing to be compared with: half a period would read as a rise
  const previous = before.start >= CLICK_RATE.cleanFrom && (empty || first <= dayPlus(before.start, 3)) ? before : null;
  const blank: ReadingSummary = { ...cur, previous, noData: true, fetchedAt: new Date(now).toISOString(), change: null, hiddenShare: null, deepShare: null, prompts: 0, otherBrand: 0, aiAnswers: null, aiAnswersPrev: null, level: 1, dispersion: CLICK_RATE.dispersion.start };
  if (empty) return { summary: blank, pages: [], held: [] };

  const a = await readPeriod(google, domain, cur);
  const b = previous ? await readPeriod(google, domain, previous) : null;
  const [unusable, titles, hold] = await Promise.all([deps.unusable(site), deps.titles(site), deps.holds(site)]);
  // nothing new is opened while we cannot tell which pages are held; the earlier reading stays and this one is tried again
  if (hold.unread) throw new ReadingFailed('failed', 'What holds the pages could not be read');
  const skip = (key: string) => unusable.has(key) || isUtilityPage(`https://${key}`) || LOGIN.test(`${key}/`);
  const used = classifyRows(a.named, { domain, brandNames: site.brandNames });
  const judgeRows = used.filter((r) => !skip(r.page));
  const judged = judgePages(judgeRows, a.ai);
  const next = nextClicks(judgeRows, judged);
  const aiSum = (p: GscPeriod | null) => (p?.ai ? p.ai.reduce((s, x) => s + x.impressions, 0) : null);
  const summary: ReadingSummary = {
    ...blank,
    noData: !a.all.length,
    change: b ? explainChange(b.all, a.all) : null,
    hiddenShare: a.hiddenShare,
    ...(a.capped ? { capped: true } : {}),
    deepShare: next.deepShare,
    prompts: next.promptImpressions,
    otherBrand: next.otherBrandImpressions,
    aiAnswers: aiSum(a),
    aiAnswersPrev: aiSum(b),
    level: judged.site.level,
    dispersion: judged.dispersion,
  };

  const pages: FoundPage[] = [];
  const held: string[] = [];
  const seen = new Set<string>();
  const left = { snippet: MAX_SNIPPET, ranking: MAX_RANKING };
  // a page whose title is the problem is one row about its title, also when it has searches further down
  for (const x of [...next.list.filter((n) => n.kind === 'snippet'), ...next.list.filter((n) => n.kind === 'ranking')]) {
    if (seen.has(x.page) || !left[x.kind]) continue;
    seen.add(x.page);
    const j = judged.pages.find((p) => p.page === x.page)!;
    const url = a.urls.get(x.page) ?? `https://${x.page}`;
    const mainSearch = x.searches[0] ?? '';
    // S3: nothing new is opened on a page rank protection looks after, or while Google still reads its last change
    if (hold(url, mainSearch)) {
      held.push(x.page);
      continue;
    }
    const live = x.kind === 'snippet' ? await deps.fetchPage(url.replace(/^http:/i, 'https:'), MAX_HTML, 4, PAGE_READ).catch(() => null) : null;
    // gone or moved: not a title problem. Any other error (a wall against robots, a busy server) only means that we did not read it
    if (live && (live.status === 404 || live.status === 410 || pageKey(live.finalUrl) !== x.page)) continue;
    const read = live && live.status >= 200 && live.status < 300 && live.text ? readPage(live.text, decodeEntities) : null;
    if (read?.noindex) continue;
    left[x.kind]--;
    const why =
      x.kind === 'snippet'
        ? causeOf({
            key: x.page, mainSearch, rows: judgeRows, urls: a.urls, period: cur, page: read, aiRead: !!a.ai, brandNames: site.brandNames,
            sameTitleAs: read?.title ? titles.filter((t) => pageKey(t.url) !== x.page && sameText(t.title, read.title)).map((t) => t.url).slice(0, 3) : [],
            results: await deps.results(site, mainSearch, now).catch(() => null),
          })
        : { cause: 'none' as const, evidence: [`Google showed this page ${count(x.impressions)} times at about place ${x.position} for searches like "${mainSearch}" (${readableDate(cur.start)} to ${readableDate(cur.end)}). A better place brings more here than a new title.`] };
    const lines = x.kind === 'snippet' ? j.searches : searchLines(judgeRows, x.page);
    pages.push({
      urlKey: x.page,
      url,
      kind: x.kind,
      state: j.state,
      ...why,
      figures: {
        title: read?.title || titles.find((t) => pageKey(t.url) === x.page)?.title.slice(0, 300) || '',
        mainSearch,
        position: x.position,
        impressions: x.impressions,
        clicks: x.kind === 'snippet' ? j.clicks : lines.reduce((s, l) => s + l.clicks, 0),
        allClicks: a.all.reduce((s, r) => s + (r.page === x.page ? r.clicks : 0), 0),
        usualClicks: x.kind === 'snippet' ? j.expected : usualAt(judgeRows, x.page, judged.site.level),
        clicksToWin: x.clicks,
        searches: lines.slice(0, 12).map(({ query, clicks, impressions, position }) => ({ query: query.slice(0, 200), clicks, impressions, position })),
      },
    });
  }
  return { summary, pages, held };
}

/** the rows a better place could win for a page (positions 8 to 30) */
const deepRows = (rows: readonly UsedRow[], page: string) => rows.filter((r) => r.page === page && r.use === 'use' && r.position > CLICK_RATE.ranking.from && r.position <= CLICK_RATE.ranking.to);
const usualAt = (rows: readonly UsedRow[], page: string, level: number) => Math.round(deepRows(rows, page).reduce((s, r) => s + r.impressions * priorRate(r.position, r.device), 0) * level * 10) / 10;
function searchLines(rows: readonly UsedRow[], page: string) {
  const m = new Map<string, { query: string; clicks: number; impressions: number; pw: number }>();
  for (const r of deepRows(rows, page)) {
    const e = m.get(r.query) ?? { query: r.query, clicks: 0, impressions: 0, pw: 0 };
    e.clicks += r.clicks;
    e.impressions += r.impressions;
    e.pw += r.position * r.impressions;
    m.set(r.query, e);
  }
  return [...m.values()].map(({ pw, ...e }) => ({ ...e, position: Math.round((pw / e.impressions) * 10) / 10 })).sort((a, b) => b.impressions - a.impressions);
}

/** Stores a finished reading: the row of its period, the pages it found, and the ones that no longer ask for anything closed (never deleted). */
export async function storeReading(site: Pick<SiteRow, 'id' | 'orgId'>, r: { summary: ReadingSummary; pages: FoundPage[]; held?: string[] }, now: Date): Promise<void> {
  const own = { orgId: site.orgId, siteId: site.id };
  const P = schema.clickPages;
  await db.transaction(async (tx) => {
    const summary = r.summary as unknown as Record<string, unknown>;
    await tx.insert(schema.clickReadings).values({ ...own, periodEnd: r.summary.end, summary, createdAt: now }).onConflictDoUpdate({ target: [schema.clickReadings.siteId, schema.clickReadings.periodEnd], set: { summary, createdAt: now } });
    const open = await tx.select({ urlKey: schema.snippetChanges.urlKey }).from(schema.snippetChanges).where(and(eq(schema.snippetChanges.orgId, site.orgId), eq(schema.snippetChanges.siteId, site.id), inArray(schema.snippetChanges.status, [...SNIPPET_OPEN])));
    for (const p of r.pages) {
      const set = { url: p.url, kind: p.kind, state: p.state, cause: p.cause, evidence: p.evidence, figures: p.figures as unknown as Record<string, unknown>, lastSeenAt: now, closedAt: null };
      await tx.insert(P).values({ ...own, urlKey: p.urlKey, firstSeenAt: now, ...set }).onConflictDoUpdate({ target: [P.siteId, P.urlKey], set });
    }
    // a page with a change under way stays until the change is finished, and a page on hold was not judged: it is not "solved"
    const keep = [...new Set([...r.pages.map((p) => p.urlKey), ...(r.held ?? []), ...open.map((o) => o.urlKey)])];
    const stale = await tx.select({ id: P.id, urlKey: P.urlKey }).from(P).where(and(eq(P.orgId, site.orgId), eq(P.siteId, site.id), isNull(P.closedAt)));
    const close = stale.filter((x) => !keep.includes(x.urlKey)).map((x) => x.id);
    if (close.length) await tx.update(P).set({ closedAt: now }).where(inArray(P.id, close));
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The weekly job
// ---------------------------------------------------------------------------------------------------------------------------------

const WEEK = 7 * DAY;
export const READING_EVERY_MS = 15 * 60_000;
const PER_TICK = 2;
/** a reading that gave nothing is tried again after this long; one that never ended (a restart) sooner */
const RETRY_MS = 6 * 3600_000;
const STUCK_MS = 3600_000;

/** The website's own moment of the week, so the readings of all websites are spread; the newest one that is past. */
export function lastSlot(siteId: string, now: number): number {
  let h = 0;
  for (const c of siteId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const offset = (h % (7 * 24 * 60)) * 60_000;
  return now - ((((now - offset) % WEEK) + WEEK) % WEEK);
}
type Try = NonNullable<SiteRow['clickRateTry']>;
export function readingDue(o: { siteId: string; last: Date | null; tried: Try | null; now: number }): boolean {
  if (o.last && o.last.getTime() >= lastSlot(o.siteId, o.now)) return false;
  const at = Date.parse(o.tried?.at ?? '');
  if (!Number.isFinite(at) || (o.last && at <= o.last.getTime())) return true;
  return o.now - at >= (o.tried?.error ? RETRY_MS : STUCK_MS);
}

const lastReadingAt = async (q: Pick<typeof db, 'select'>, site: Pick<SiteRow, 'id' | 'orgId'>) =>
  (await q.select({ at: schema.clickReadings.createdAt }).from(schema.clickReadings).where(and(eq(schema.clickReadings.orgId, site.orgId), eq(schema.clickReadings.siteId, site.id))).orderBy(desc(schema.clickReadings.createdAt)).limit(1))[0]?.at ?? null;

/** Takes the website's turn (one server only, checked again under its lock), reads and stores. False: another one has it, or nothing is due. */
export async function readSite(site: SiteRow, now: number, deps: ReadingDeps, log: Log | null): Promise<boolean> {
  const where = and(eq(schema.sites.id, site.id), eq(schema.sites.orgId, site.orgId));
  const mine = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`alaventra.click_reading:${site.id}`}))`);
    const [s] = await tx.select({ mode: schema.sites.clickRateMode, tried: schema.sites.clickRateTry }).from(schema.sites).where(where);
    if (!s || s.mode === 'off' || !readingDue({ siteId: site.id, last: await lastReadingAt(tx as unknown as typeof db, site), tried: s.tried, now })) return false;
    await tx.update(schema.sites).set({ clickRateTry: { at: new Date(now).toISOString() } }).where(where);
    return true;
  });
  if (!mine) return false;
  const done = (error: Try['error']) => db.update(schema.sites).set({ clickRateTry: { at: new Date(now).toISOString(), error } }).where(where);
  try {
    await storeReading(site, await makeReading(site, now, deps), new Date(now));
    await done('');
  } catch (err) {
    // Google refusing the property itself (403) is a lost connection, anything else a reading to try again
    const code = err instanceof ReadingFailed ? err.code : err instanceof GoogleRefused && [401, 403, 404].includes(err.status) ? 'not_connected' : 'failed';
    log?.warn({ site: site.id, code, err: String((err as Error)?.message ?? err).slice(0, 200) }, 'click reading: nothing stored, the last reading stays');
    await done(code);
  }
  return true;
}

let ticking = false;
/** Every 15 minutes: the websites whose weekly moment has passed since their last reading (so a restart catches up), a few at a time. */
export async function clickReadingTick(log: Log | null, now = Date.now(), deps: ReadingDeps = readingDeps): Promise<number> {
  if (ticking) return 0;
  ticking = true;
  try {
    const list = await db
      .select({ site: schema.sites })
      .from(schema.sites)
      .innerJoin(schema.organizations, eq(schema.organizations.id, schema.sites.orgId))
      .where(and(inArray(schema.sites.clickRateMode, ['shadow', 'on']), isNotNull(schema.sites.verifiedAt), ne(schema.sites.trackingStatus, 'paused'), eq(schema.organizations.disabled, false)));
    let n = 0;
    for (const { site } of list) {
      if (n >= PER_TICK) break;
      try {
        if (!readingDue({ siteId: site.id, last: await lastReadingAt(db, site), tried: site.clickRateTry, now })) continue;
        if (await readSite(site, now, deps, log)) n++;
      } catch (err) {
        log?.warn({ site: site.id, err: String((err as Error)?.message ?? err) }, 'click reading failed');
      }
    }
    return n;
  } finally {
    ticking = false;
  }
}
