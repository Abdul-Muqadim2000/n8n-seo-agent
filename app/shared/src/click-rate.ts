import { GQ } from './gsc-queries';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md, contracts K1-K9): which pages get fewer Google clicks than their place on the page should
// earn, why clicks moved, where the next clicks are, whether a new title is safe to publish, and whether it helped. Pure: no reads, no clock.
//
// Three ideas carry it:
// 1. A page's clicks are compared with what the same places earn (indirect standardisation: observed / expected), never with a fixed "2% is bad".
// 2. The website's own level is learned from its other pages and pulled towards the default while it has few clicks. The pull is measured in
//    EXPECTED CLICKS, not impressions: 500 impressions are about 25 expected clicks at #1 and fewer than 2 at #10, so a pull in impressions
//    would trust a small site at the top and ignore it at the bottom.
// 3. Searches that no title can win (the client's own name, another company's name, rank tools, prompts read by an AI) are taken out first.

export const CLICK_RATE = {
  /** Google: impressions, click rate and position from 2025-05-13 to 2026-04-27 were misreported (Data anomalies page); clicks were not */
  cleanFrom: '2026-04-28',
  /** organic clicks per impression by position, no brand searches; modelled defaults, sources in app/docs/CLICK_RATE.md section 4 */
  prior: {
    DESKTOP: [0.05, 0.03, 0.019, 0.0115, 0.0085, 0.0065, 0.005, 0.0042, 0.0036, 0.0032],
    MOBILE: [0.09, 0.036, 0.025, 0.0115, 0.0085, 0.0067, 0.0052, 0.0044, 0.0038, 0.0034],
  } as Record<'DESKTOP' | 'MOBILE', readonly number[]>,
  /** below the first page: position -> rate, joined by straight lines in logs */
  priorDeep: [[10, 0.0032], [15, 0.002], [20, 0.0013], [30, 0.0005], [50, 0.0002], [100, 0.0001]] as readonly (readonly [number, number])[],
  /** how strongly a website's own level is pulled to the default, in expected clicks: weak, because published rates differ by 4 times at #1 */
  priorClicks: 5,
  levelMin: 0.1,
  levelMax: 3,
  /** the last position a title can be judged at */
  topPosition: 10.5,
  /** a page needs this many expected clicks before anything is said about its title: with 5, even no click at all proves nothing */
  minExpected: 10,
  /** and must earn at most this share of them */
  lowShare: 0.7,
  /** false alarms allowed among the pages flagged in one reading (Benjamini-Hochberg); 0.1 raised one on 1 in 10 websites with no problem, each week */
  falseShare: 0.05,
  /** clicks vary more than coin tosses: variance / mean, estimated per website within these bounds */
  dispersion: { start: 1.5, min: 1.2, max: 4 },
  /** more AI-answer impressions than this share of the judged impressions: the title cannot be judged */
  aiHeavy: 0.5,
  /** the "ranking" lever: from, to, and the place it is valued at */
  ranking: { from: 7.5, to: 30, goal: 5, minImpressions: 50 },
  prompt: { minWords: 9, longWords: 14 },
  /** ownWeight: a page's earlier clicks count against this many clicks of the website's usual rate (it was picked for being low) */
  test: { days: 28, longDays: 56, minClicks: 10, minControlClicks: 20, minControlPages: 3, noChangeWithin: 0.2, ownWeight: 15 },
  title: { desktopPx: 580, mobilePx: 600, descriptionChars: 158 },
} as const;

export type ClickDevice = 'DESKTOP' | 'MOBILE' | 'TABLET';
export type QueryUse = 'use' | 'brand' | 'other_brand' | 'tool' | 'prompt';
export interface ClickRow {
  query: string;
  page: string;
  device: ClickDevice;
  clicks: number;
  impressions: number;
  position: number;
}
export interface QueryContext {
  domain: string;
  brandNames: readonly string[];
}

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const sumBy = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

// ---------- K1: which searches a title can win ----------

const REQUEST = /^(which|what|who|how|where|when|why|can|could|should|is|are|does|do|i|i'm|we|we're|our|my|please|find|recommend|suggest|compare|list|give|tell|help|looking)\b/i;
const FIRST_PERSON = /\b(i|we|our|us|my|me)\b/i;

/**
 * A search that reads like a request to an AI assistant: long, and phrased as a question or a brief. Only a search with no clicks can be one
 * (somebody clicked: a person was there), so the test is applied to its total clicks, over every page and device.
 */
export function isPromptLike(query: string, clicks: number): boolean {
  if (clicks > 0) return false;
  const w = words(query).length;
  if (w < CLICK_RATE.prompt.minWords) return false;
  return w >= CLICK_RATE.prompt.longWords || REQUEST.test(query.trim()) || FIRST_PERSON.test(query);
}

export function queryClassifier(ctx: QueryContext): (query: string, totalClicks: number) => QueryUse {
  const brand = GQ.brandTest(ctx.domain, [...ctx.brandNames]);
  const memo = new Map<string, Exclude<QueryUse, 'prompt'>>();
  return (query, totalClicks) => {
    let k = memo.get(query);
    if (!k) {
      k = GQ.isScraper(query) ? 'tool' : brand.is(query) ? 'brand' : GQ.otherSite(query, ctx.domain, brand.keys) ? 'other_brand' : 'use';
      memo.set(query, k);
    }
    return k === 'use' && isPromptLike(query, totalClicks) ? 'prompt' : k;
  };
}

export type UsedRow = ClickRow & { use: QueryUse };
export function classifyRows(rows: readonly ClickRow[], ctx: QueryContext): UsedRow[] {
  const total = new Map<string, number>();
  for (const r of rows) total.set(r.query, (total.get(r.query) ?? 0) + n(r.clicks));
  const of = queryClassifier(ctx);
  return rows.map((r) => ({ ...r, use: of(r.query, total.get(r.query) ?? 0) }));
}

// ---------- K2: the default click rate at a position ----------

/** Joined in logs between positions: Search Console positions are averages, so rounding 1.6 to #2 would move the expectation by a third. */
export function priorRate(position: number, device: ClickDevice = 'DESKTOP'): number {
  const p = Math.max(1, n(position) || 100);
  const top = CLICK_RATE.prior[device === 'MOBILE' ? 'MOBILE' : 'DESKTOP'];
  const pts: (readonly [number, number])[] = [...top.map((r, i) => [i + 1, r] as const), ...CLICK_RATE.priorDeep.filter(([x]) => x > 10)];
  const last = pts[pts.length - 1]!;
  if (p >= last[0]) return last[1];
  const i = pts.findIndex(([x]) => x > p);
  const [x0, y0] = pts[i - 1]!;
  const [x1, y1] = pts[i]!;
  return Math.exp(Math.log(y0) + ((p - x0) / (x1 - x0)) * (Math.log(y1) - Math.log(y0)));
}
const expectedOf = (r: ClickRow) => n(r.impressions) * priorRate(r.position, r.device);

// ---------- K3: the website's own level ----------

export interface SiteLevel {
  /** clicks this website earns per default-expected click, at the same places */
  level: number;
  clicks: number;
  expected: number;
  pages: number;
}
const isTop = (r: ClickRow) => r.position > 0 && r.position <= CLICK_RATE.topPosition;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function siteLevel(rows: readonly { page: string; clicks: number; expected: number }[], leaveOut?: string): SiteLevel {
  const rest = rows.filter((r) => r.page !== leaveOut);
  const clicks = sumBy(rest, (r) => r.clicks);
  const expected = sumBy(rest, (r) => r.expected);
  const a = CLICK_RATE.priorClicks;
  return { level: clamp((clicks + a) / (expected + a), CLICK_RATE.levelMin, CLICK_RATE.levelMax), clicks, expected, pages: rest.length };
}

// ---------- K4 / K5: is this page's title earning its clicks? ----------

export type PageState = 'low' | 'ok' | 'too_little' | 'ranking' | 'ai_answers';
export interface PageJudgement {
  page: string;
  state: PageState;
  /** judged searches only: a title can win them, first page of Google */
  clicks: number;
  impressions: number;
  position: number;
  /** modelled: what this website usually earns at these places */
  expected: number;
  /** chance of so few clicks if the page earned its usual rate; null when not tested */
  p: number | null;
  /** modelled, per 28 days */
  clicksToWin: number;
  /** impressions inside Google's AI answers, null = Google did not report them */
  aiImpressions: number | null;
  /** all the page's impressions, whatever the search or place */
  allImpressions: number;
  left: Record<Exclude<QueryUse, 'use'>, number>;
  searches: { query: string; clicks: number; impressions: number; position: number; expected: number }[];
}
export interface AiPage {
  page: string;
  clicks: number;
  impressions: number;
}

/** P(X <= k) for counts with this mean and variance = spread x mean (negative binomial; spread 1 = Poisson) */
export function lowerTail(k: number, mean: number, spread: number): number {
  if (mean <= 0) return 1;
  let logP: number;
  let next: (i: number) => number;
  if (spread <= 1.0001) {
    logP = -mean;
    next = (i) => Math.log(mean / i);
  } else {
    const r = mean / (spread - 1);
    const q = 1 - 1 / spread;
    logP = -r * Math.log(spread);
    next = (i) => Math.log(((r + i - 1) / i) * q);
  }
  let total = Math.exp(logP);
  for (let i = 1; i <= Math.floor(k); i++) {
    logP += next(i);
    total += Math.exp(logP);
  }
  return Math.min(1, total);
}

export interface PagesJudged {
  pages: PageJudgement[];
  site: SiteLevel;
  dispersion: number;
}

export function judgePages(rows: readonly UsedRow[], ai: readonly AiPage[] | null): PagesJudged {
  const byPage = new Map<string, UsedRow[]>();
  for (const r of rows) {
    const list = byPage.get(r.page);
    if (list) list.push(r);
    else byPage.set(r.page, [r]);
  }
  const aiOf = new Map((ai ?? []).map((a) => [a.page, a]));
  const base = [...byPage].map(([page, list]) => {
    const top = list.filter((r) => r.use === 'use' && isTop(r));
    const impressions = sumBy(top, (r) => r.impressions);
    const promptImp = sumBy(list.filter((r) => r.use === 'prompt'), (r) => r.impressions);
    const a = aiOf.get(page);
    // Google gives AI-answer impressions per page, not per search. Whatever the prompts do not explain is assumed to sit in the judged searches:
    // the cautious side, it can only make the page look better.
    const aiHere = ai ? Math.min(impressions, Math.max(0, n(a?.impressions) - promptImp)) : 0;
    const share = impressions ? aiHere / impressions : 0;
    const clicks = sumBy(top, (r) => r.clicks);
    return { page, list, top, impressions, share, clicks, expected: sumBy(top, expectedOf) * (1 - share), aiImpressions: ai ? n(a?.impressions) : null };
  });
  const learn = base.filter((b) => b.expected > 0);
  const site = siteLevel(learn);
  const spread = dispersionOf(learn);

  const judged = base.map((b) => {
    const own = siteLevel(learn, b.page);
    const expected = b.expected * own.level;
    const all = sumBy(b.list, (r) => r.impressions);
    const left = { brand: 0, other_brand: 0, tool: 0, prompt: 0 };
    for (const r of b.list) if (r.use !== 'use') left[r.use] += n(r.impressions);
    const deep = sumBy(b.list.filter((r) => r.use === 'use' && !isTop(r)), (r) => r.impressions);
    const state: PageState = b.share > CLICK_RATE.aiHeavy ? 'ai_answers' : expected >= CLICK_RATE.minExpected ? 'ok' : deep > b.impressions ? 'ranking' : 'too_little';
    // the website's level is itself an estimate: with few clicks behind it, the test asks for more
    const p = state === 'ok' ? lowerTail(b.clicks, expected, spread + expected / (own.clicks + CLICK_RATE.priorClicks)) : null;
    const share = (b.clicks + CLICK_RATE.minExpected) / (expected + CLICK_RATE.minExpected);
    const j: PageJudgement = {
      page: b.page,
      state,
      clicks: b.clicks,
      impressions: b.impressions,
      position: b.impressions ? round(sumBy(b.top, (r) => r.position * r.impressions) / b.impressions) : 0,
      expected: round(expected),
      p,
      // shrunk towards "earns its rate": a page picked because it looked low rises a little by itself
      clicksToWin: round(Math.max(0, expected * (1 - share))),
      aiImpressions: b.aiImpressions,
      allImpressions: all,
      left,
      searches: merged(b.top).map((r) => ({ ...r, expected: round(r.expected * (1 - b.share) * own.level, 2) })).slice(0, 12),
    };
    return j;
  });

  // Benjamini-Hochberg over the pages tested in this reading
  const tested = judged.filter((j) => j.p !== null).sort((a, b) => a.p! - b.p!);
  let cut = 0;
  tested.forEach((j, i) => {
    if (j.p! <= (CLICK_RATE.falseShare * (i + 1)) / tested.length) cut = i + 1;
  });
  tested.forEach((j, i) => {
    if (i < cut && j.clicks <= CLICK_RATE.lowShare * j.expected) j.state = 'low';
  });
  for (const j of judged) if (j.state !== 'low') j.clicksToWin = 0;
  return { pages: judged.sort((a, b) => b.clicksToWin - a.clicksToWin || b.impressions - a.impressions), site, dispersion: round(spread, 2) };
}

/** one line per search of a page: devices added up, the position weighted by impressions */
function merged(rows: readonly ClickRow[]) {
  const m = new Map<string, { query: string; clicks: number; impressions: number; pw: number; expected: number }>();
  for (const r of rows) {
    const e = m.get(r.query) ?? { query: r.query, clicks: 0, impressions: 0, pw: 0, expected: 0 };
    e.clicks += r.clicks;
    e.impressions += r.impressions;
    e.pw += r.position * r.impressions;
    e.expected += expectedOf(r);
    m.set(r.query, e);
  }
  return [...m.values()].map(({ pw, ...e }) => ({ ...e, position: e.impressions ? round(pw / e.impressions) : 0 })).sort((a, b) => b.impressions - a.impressions);
}

/** Pearson dispersion of the website's pages around its own level, started from the default and kept inside the bounds */
function dispersionOf(pages: readonly { page: string; clicks: number; expected: number }[]): number {
  const D = CLICK_RATE.dispersion;
  const level = siteLevel(pages).level;
  const big = pages.filter((p) => p.expected * level >= 2);
  const startWeight = 10;
  // each page's share is capped, so one very low page (the thing we look for) cannot hide itself by raising the noise
  const chi = sumBy(big, (p) => Math.min(6, (p.clicks - p.expected * level) ** 2 / (p.expected * level)));
  return clamp((chi + D.start * startWeight) / (big.length + startWeight), D.min, D.max);
}

// ---------- K6: why the clicks moved ----------

export interface ClickChange {
  clicks: { prev: number; cur: number };
  impressions: { prev: number; cur: number };
  /** the three parts add up to the change; null when a period has no clicks */
  parts: { shown: number; place: number; clicked: number } | null;
  main: 'shown' | 'place' | 'clicked' | 'steady' | 'no_clicks';
  /** the click rate fell while clicks did not: more showings in low places, not a title problem */
  mixOnly: boolean;
}

/** clicks = impressions x (expected / impressions) x (clicks / expected), exactly; split by the log mean, so the parts add up with nothing left over */
export function explainChange(prev: readonly ClickRow[], cur: readonly ClickRow[]): ClickChange {
  const f = (rows: readonly ClickRow[]) => ({ c: sumBy(rows, (r) => r.clicks), i: sumBy(rows, (r) => r.impressions), e: sumBy(rows, expectedOf) });
  const a = f(prev);
  const b = f(cur);
  const out: ClickChange = { clicks: { prev: a.c, cur: b.c }, impressions: { prev: a.i, cur: b.i }, parts: null, main: 'no_clicks', mixOnly: false };
  const rate = (x: { c: number; i: number }) => (x.i ? x.c / x.i : 0);
  out.mixOnly = b.c >= a.c && rate(b) < rate(a);
  if (!a.c || !b.c || !a.e || !b.e) return out;
  const L = a.c === b.c ? a.c : (b.c - a.c) / Math.log(b.c / a.c);
  const shown = L * Math.log(b.i / a.i);
  const place = L * Math.log(b.e / b.i / (a.e / a.i));
  const clicked = L * Math.log(b.c / b.e / (a.c / a.e));
  out.parts = { shown: round(shown), place: round(place), clicked: round(clicked) };
  const diff = b.c - a.c;
  const noise = Math.abs(diff) < 1.96 * Math.sqrt(CLICK_RATE.dispersion.start * (a.c + b.c));
  if (noise) out.main = 'steady';
  else {
    const same = ([['shown', shown], ['place', place], ['clicked', clicked]] as const).filter(([, v]) => Math.sign(v) === Math.sign(diff));
    out.main = same.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0]?.[0] ?? 'steady';
  }
  return out;
}

// ---------- K7: where the next clicks are ----------

export interface NextClicks {
  kind: 'snippet' | 'ranking';
  page: string;
  /** modelled, per 28 days */
  clicks: number;
  impressions: number;
  position: number;
  searches: string[];
}
export function nextClicks(rows: readonly UsedRow[], judged: PagesJudged): { list: NextClicks[]; promptImpressions: number; otherBrandImpressions: number; brandImpressions: number; deepShare: number } {
  const R = CLICK_RATE.ranking;
  const list: NextClicks[] = judged.pages
    .filter((p) => p.state === 'low')
    .map((p) => ({ kind: 'snippet' as const, page: p.page, clicks: p.clicksToWin, impressions: p.impressions, position: p.position, searches: p.searches.slice(0, 3).map((s) => s.query) }));
  const byPage = new Map<string, UsedRow[]>();
  for (const r of rows) if (r.use === 'use' && r.position > R.from && r.position <= R.to) byPage.set(r.page, [...(byPage.get(r.page) ?? []), r]);
  for (const [page, rs] of byPage) {
    const impressions = sumBy(rs, (r) => r.impressions);
    if (impressions < R.minImpressions) continue;
    const gain = sumBy(rs, (r) => r.impressions * priorRate(R.goal, r.device)) * judged.site.level - sumBy(rs, (r) => r.clicks);
    if (gain < 1) continue;
    list.push({ kind: 'ranking', page, clicks: round(gain), impressions, position: round(sumBy(rs, (r) => r.position * r.impressions) / impressions), searches: merged(rs).slice(0, 3).map((s) => s.query) });
  }
  const imp = (u: QueryUse) => sumBy(rows.filter((r) => r.use === u), (r) => r.impressions);
  const all = sumBy(rows, (r) => r.impressions);
  return {
    list: list.sort((a, b) => b.clicks - a.clicks),
    promptImpressions: imp('prompt'),
    otherBrandImpressions: imp('other_brand'),
    brandImpressions: imp('brand'),
    deepShare: all ? round(sumBy(rows.filter((r) => r.position > 20.5), (r) => r.impressions) / all, 2) : 0,
  };
}

// ---------- K8: is a new title safe to publish? ----------

export interface Snippet {
  title: string;
  description: string;
  h1: string;
}
export interface SnippetContext {
  pageText: string;
  facts: string;
  current: Snippet;
  brandNames: readonly string[];
  /** the searches that already bring clicks, best first */
  clickedSearches: readonly string[];
  mainSearch: string;
  /** titles of the website's OTHER pages */
  otherTitles: readonly string[];
}
export type SnippetIssueCode = 'empty' | 'number' | 'claim' | 'duplicate' | 'search_lost' | 'brand_twice' | 'bait' | 'language' | 'markup' | 'same' | 'long_title' | 'long_description' | 'h1_apart';
export interface SnippetIssue {
  code: SnippetIssueCode;
  level: 'error' | 'warning';
  detail: string;
}

const CLAIM = /\b(best|top|leading|no\.? ?1|number one|#1|award[- ]winning|awarded|certified|accredited|guaranteed?|cheapest|lowest|fastest|largest|biggest|most trusted|world[- ]class|official|free|risk[- ]free|100%)\b/gi;
const BAIT = /\b(you won'?t believe|shocking|this one trick|secret(s)? (they|nobody)|what happens next|must[- ]see|act now|hurry|last chance)\b|!{2,}|\?{2,}/i;
const squash = (s: string) => words(s).join(' ');
const has = (text: string, phrase: string) => ` ${squash(text)} `.includes(` ${squash(phrase)} `);
/** Arabic, Persian and Hindi digits are the same numbers */
const digits = (s: string) => s.replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F]/g, (c) => String((c.charCodeAt(0) - (c < '\u06F0' ? 0x660 : c < '\u0966' ? 0x6f0 : 0x966)) % 10));
const numbers = (s: string) => (digits(s).match(/\d[\d.,]*/g) ?? []).map((x) => x.replace(/[.,]+$/, '').replace(/,/g, '')).filter(Boolean);
const SCRIPTS = [/\p{Script=Latin}/gu, /\p{Script=Arabic}/gu, /\p{Script=Cyrillic}/gu, /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/gu, /\p{Script=Devanagari}/gu, /\p{Script=Hebrew}/gu, /\p{Script=Greek}/gu, /\p{Script=Hangul}/gu, /\p{Script=Thai}/gu];
const scriptOf = (s: string) => {
  const c = SCRIPTS.map((re) => (s.match(re) ?? []).length);
  const m = Math.max(...c);
  return m ? c.indexOf(m) : -1;
};
const SMALL = new Set(['a', 'an', 'and', 'the', 'of', 'for', 'to', 'in', 'on', 'at', 'or', 'by', 'with', 'vs', 'near', 'me', 'from', 'is', 'are', 'your', 'our']);
const stem = (w: string) => (w.length > 4 ? w.replace(/(ies|es|s)$/, '') : w);
const keep = (s: string) => new Set(words(s).filter((w) => !SMALL.has(w)).map(stem));

/** A rough width of a Google title (Arial 20px), for a "may be cut off" warning only: Google sets no title length. */
export function titleWidth(title: string): number {
  let w = 0;
  for (const ch of title) w += /[iljtfr.,:;'|!I ]/.test(ch) ? 5.6 : /[mwMW@%&]/.test(ch) ? 16.5 : /[A-Z]/.test(ch) ? 13.4 : /[\u0600-\u06FF]/.test(ch) ? 9 : /[\u3000-\u9FFF\uAC00-\uD7AF]/.test(ch) ? 20 : 10.6;
  return Math.round(w);
}

export function checkSnippet(o: Snippet, ctx: SnippetContext): SnippetIssue[] {
  const out: SnippetIssue[] = [];
  const add = (code: SnippetIssueCode, level: SnippetIssue['level'], detail: string) => out.push({ code, level, detail });
  const title = o.title.trim();
  const description = o.description.trim();
  if (!title || !description) add('empty', 'error', !title ? 'The title is empty.' : 'The description is empty.');
  const text = `${title} ${description} ${o.h1}`;
  if (/[<>]/.test(text)) add('markup', 'error', 'Plain text only, without < or >.');
  const source = `${ctx.pageText} ${ctx.facts} ${ctx.current.title} ${ctx.current.h1}`;
  const known = new Set(numbers(source));
  for (const x of new Set(numbers(text))) if (!known.has(x)) add('number', 'error', `"${x}" is not on the page or in your business facts.`);
  for (const c of new Set((text.match(CLAIM) ?? []).map((x) => x.toLowerCase()))) if (!(c === '#1' || c === '100%' ? source.includes(c) : has(source, c))) add('claim', 'error', `"${c}" is a claim the page and your business facts do not support.`);
  if (ctx.otherTitles.some((t) => t && squash(t) === squash(title))) add('duplicate', 'error', 'Another page of your website already has this title.');
  // the words that already bring clicks stay: the title gives them up only if the current title did not have them either
  const now = keep(title);
  const before = keep(ctx.current.title);
  for (const q of [...new Set([ctx.mainSearch, ...ctx.clickedSearches.slice(0, 3)])].filter(Boolean)) {
    const lost = [...keep(q)].filter((w) => before.has(w) && !now.has(w));
    if (lost.length) {
      add('search_lost', 'error', `The title no longer says "${lost.join(' ')}", which people search for ("${q}").`);
      break;
    }
  }
  for (const b of ctx.brandNames) if (b.trim() && ` ${squash(title)} `.split(` ${squash(b)} `).length > 2) add('brand_twice', 'error', `The title repeats "${b}".`);
  if (BAIT.test(text)) add('bait', 'error', 'It reads like clickbait. Say what the page gives instead.');
  const page = scriptOf(ctx.pageText || ctx.current.title);
  if (page >= 0 && title && scriptOf(title) !== page) add('language', 'error', 'It is not in the language of the page.');
  if (squash(title) === squash(ctx.current.title) && squash(description) === squash(ctx.current.description)) add('same', 'error', 'It is the same as the text on the page now.');
  if (titleWidth(title) > CLICK_RATE.title.desktopPx) add('long_title', 'warning', 'Google may cut the end of this title. Keep the important words first.');
  if (description.length > CLICK_RATE.title.descriptionChars) add('long_description', 'warning', 'Google may cut the end of this description.');
  const h = keep(o.h1 || ctx.current.h1);
  if (h.size && now.size && ![...now].some((w) => h.has(w))) add('h1_apart', 'warning', 'The title and the main heading share no words, so Google may show another title. Change the heading too.');
  return out;
}
export const snippetOk = (issues: readonly SnippetIssue[]) => !issues.some((i) => i.level === 'error');

// ---------- K9: did it help? ----------

export interface TestSide {
  clicks: number;
  /** default-expected clicks at the places shown, so a ranking move is not credited to the title */
  expected: number;
  pages?: number;
}
export type TestVerdict = 'up' | 'down' | 'no_clear_change' | 'not_enough_data' | 'not_tested';
export interface TestResult {
  verdict: TestVerdict;
  /** change of the click rate at the same places, against the website's unchanged pages; 0.2 = +20% */
  change: number | null;
  range: [number, number] | null;
  clean: boolean;
  reasons: string[];
}
/** the clicks and default-expected clicks of a set of rows (one side of a test) */
export function testSide(rows: readonly UsedRow[]): TestSide {
  const top = rows.filter((r) => r.use === 'use' && r.position > 0 && r.position <= 20.5);
  return { clicks: sumBy(top, (r) => r.clicks), expected: sumBy(top, expectedOf), pages: new Set(top.map((r) => r.page)).size };
}

export interface TestInput {
  before: TestSide;
  after: TestSide;
  /** the website's unchanged pages over the same days */
  controlBefore: TestSide;
  controlAfter: TestSide;
  unclean?: readonly string[];
  /** false: Google was read and never showed the new title, so nothing was tried */
  shown?: boolean | null;
}
const H = 0.5;

/** the clicks the page would have had without the change, and how unsure that is (variance of its logarithm, before the spread) */
function forecast(t: TestInput): { clicks: number; own: number; control: number } | null {
  const T = CLICK_RATE.test;
  const { before: b, after: a, controlBefore: cb, controlAfter: ca } = t;
  if (!(b.expected > 0) || !(a.expected > 0)) return null;
  // no control group, no forecast: the whole website may have moved
  if (Math.min(cb.clicks, ca.clicks) < T.minControlClicks || Math.min(cb.pages ?? 0, ca.pages ?? 0) < T.minControlPages || !(cb.expected > 0) || !(ca.expected > 0)) return null;
  // A page picked because it was low rises by itself. Its earlier rate, relative to the website, is pulled to "earns the usual rate" first.
  const usual = (cb.clicks / cb.expected) * b.expected;
  const own = (b.clicks + T.ownWeight) / (usual + T.ownWeight);
  return { clicks: own * (ca.clicks / ca.expected) * a.expected, own: 1 / (b.clicks + T.ownWeight), control: 1 / ca.clicks + 1 / cb.clicks };
}

function verdictOf(clicks: number, expected: number, variance: number): Pick<TestResult, 'verdict' | 'change' | 'range'> {
  const d = Math.log((clicks + H) / (expected + H));
  const half = 1.96 * Math.sqrt(variance);
  const pct = (x: number) => round(Math.exp(x) - 1, 3);
  const range: [number, number] = [pct(d - half), pct(d + half)];
  const w = CLICK_RATE.test.noChangeWithin;
  // "no clear change" is a finding of its own: the whole range is small. A wide range says nothing either way.
  return { verdict: range[0] > 0 ? 'up' : range[1] < 0 ? 'down' : range[0] >= -w && range[1] <= w ? 'no_clear_change' : 'not_enough_data', change: pct(d), range };
}

/** One changed page: its clicks after, against what it would have had at the same places without the change. Never says the title caused it. */
export function judgeTest(t: TestInput & { dispersion?: number }): TestResult {
  const reasons = [...(t.unclean ?? [])];
  const base = { clean: reasons.length === 0, reasons };
  if (t.shown === false) return { ...base, verdict: 'not_tested', change: null, range: null };
  const f = forecast(t);
  if (!f || t.before.clicks + t.after.clicks < CLICK_RATE.test.minClicks) return { ...base, verdict: 'not_enough_data', change: null, range: null };
  const spread = Math.max(CLICK_RATE.dispersion.min, t.dispersion ?? CLICK_RATE.dispersion.start);
  return { ...base, ...verdictOf(t.after.clicks, f.clicks, spread * (1 / (t.after.clicks + H) + f.own + f.control)) };
}

/**
 * Every clean change of a website judged as one: a small website rarely has the clicks to judge one page, and the sum is a fair question of its own
 * ("did our title changes help, together?"). The pages share one control group, so its uncertainty is counted once, not averaged away.
 */
export function judgeTogether(tests: readonly TestInput[], dispersion: number = CLICK_RATE.dispersion.start): (TestResult & { pages: number }) | null {
  const used = tests.filter((t) => t.shown !== false && !t.unclean?.length).flatMap((t) => { const f = forecast(t); return f ? [{ t, f }] : []; });
  if (used.length < 2) return null;
  const clicks = sumBy(used, (x) => x.t.after.clicks);
  const expected = sumBy(used, (x) => x.f.clicks);
  const base = { clean: true, reasons: [], pages: used.length };
  if (clicks + sumBy(used, (x) => x.t.before.clicks) < CLICK_RATE.test.minClicks) return { ...base, verdict: 'not_enough_data', change: null, range: null };
  const own = sumBy(used, (x) => (x.f.clicks / expected) ** 2 * x.f.own);
  const control = Math.max(...used.map((x) => x.f.control));
  return { ...base, ...verdictOf(clicks, expected, Math.max(CLICK_RATE.dispersion.min, dispersion) * (1 / (clicks + H) + own + control)) };
}

/** clicks needed in the 28 days before to see a lift of this size 8 times in 10 (large control group) */
export const clicksNeeded = (lift: number, spread: number = CLICK_RATE.dispersion.start) => Math.ceil(spread * (1 + 1 / (1 + lift)) * (2.8 / Math.log(1 + lift)) ** 2);
