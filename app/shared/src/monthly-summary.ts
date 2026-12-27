// R1 (launch gaps 2026-12-16, PLAN.md R1, SURVEY_A section 12, RESEARCH.md J): one client-ready page per website and month,
// "what we did this month and what it won", shareable.
//
// This file is the composer: a pure function from the rows the app already stores or reads (the content log, the technical audits, the
// steps on the client's website, the outreach, the AI answer checks, Search Console's daily figures, the weekly rank readings, the link
// ledger, Google's index readings) to one summary object. The server reads the rows (services/monthlySummary.ts) and stores the result
// as a report row (stage `monthly_summary`), so a share link, its expiry and revocation, the delivery and the agency portal work
// unchanged, and a shared link never changes under its reader: the summary is a snapshot.
//
// Honesty rules (the product's own, RESEARCH.md J item 3):
// - Every figure says where it comes from and which days it covers.
// - Nothing is claimed as caused by us: "after", never "because". A result is listed next to the work, never tied to it.
// - A rank move counts only when two readings in a row agree (one weekly reading is never a win or a fall).
// - Search Console months are compared over the same number of days, and the page says when Google's data is not complete.
// - An AI rate carries its sample size and its range; two months are compared only on the same number of questions.
// - A section with nothing in it is left out, never shown as zero.
// - A result that went the wrong way is not hidden: it is listed under "Worth knowing".
// - No provider, table or vendor name (the page can carry an agency's brand): "we", "our check", "Google Search Console".

export const MONTHLY_SUMMARY_STAGE = 'monthly_summary';
export const MONTHLY_SUMMARY_VERSION = 1;
/** the request id of a stored summary: one whole-month snapshot per website and month; a "so far" one carries its time */
export const monthlySummaryRequestId = (siteId: string, month: string, final: boolean, at?: Date | string): string =>
  final ? `msum:${siteId}:${month}` : `msum:${siteId}:${month}:sofar:${new Date(at ?? Date.now()).toISOString()}`;

/** how many listed items an item keeps (the rest is a count) */
const MAX_ITEMS = 12;

// ---------------------------------------------------------------------------------------------------------------------------
// shapes
// ---------------------------------------------------------------------------------------------------------------------------

export interface MonthlySummaryLink {
  label: string;
  url?: string;
  note?: string;
}

export interface MonthlySummaryItem {
  /** stable id: pages_written, pages_published, pages_improved, technical, links_pursued, ai_tracked, client_steps, search, rank_top3,
   *  rank_top10, new_links, ai_named, indexed, rank_fell, search_down, issues_fixed, titles_live, titles_up, titles_down */
  id: string;
  title: string;
  /** the main figure (a count, or the clicks for Search Console) */
  value: number;
  /** one or two plain sentences */
  text: string;
  /** where the figure comes from, in the client's words */
  source: string;
  /** the days the figure covers */
  period: string;
  items?: MonthlySummaryLink[];
  /** listed items left out (only the first ones are kept) */
  more?: number;
  tone?: 'good' | 'neutral' | 'down';
}

export interface MonthlySummary {
  kind: 'monthly_summary';
  version: number;
  domain: string;
  /** YYYY-MM */
  month: string;
  /** "November 2026" */
  monthLabel: string;
  /** the days covered (a "so far" summary ends on the day it was made) */
  period: { start: string; end: string; label: string };
  /** true: the whole month, made after it ended; false: the month so far */
  final: boolean;
  generatedAt: string;
  /** one sentence built from the figures */
  headline: string;
  did: MonthlySummaryItem[];
  won: MonthlySummaryItem[];
  /** results that went the other way, said plainly */
  watch: MonthlySummaryItem[];
  /** caveats about the data (Google's delay, a source that could not be read) */
  notes: string[];
  /** how the page counts, short */
  method: string[];
}

export interface MonthlySummaryInput {
  domain: string;
  /** YYYY-MM */
  month: string;
  /** when the summary is made (decides "so far" and the last day counted) */
  now: Date | string;
  /** true: the whole month (the 1st-of-the-month job); false: the month so far */
  final: boolean;
  /** content log rows of the website */
  content?: { keyword: string; status: string; startedAt: string; publishedAt: string; publishedUrl: string; existingPageUrl: string }[];
  /** technical audits (full reports are left out by the caller or by `reportType: 'full'`), with their finding keys */
  audits?: { id: string; auditedAt: string; reportType: string; findings: { key: string; title: string }[]; notFixed: string[] }[];
  /** findings a person marked fixed and our recheck confirmed */
  rechecksFixed?: { key: string; title: string; at: string }[];
  /** steps on the client's website our check found done */
  siteTasks?: { title: string; doneAt: string }[];
  /** outreach: first e-mails sent (one per website), directory listings done, links won (our check found the link) */
  outreach?: { pitches: { site: string; at: string }[]; listings: { name: string; at: string; url?: string }[]; won: { site: string; at: string }[] };
  /** weekly AI answer checks: questions asked, answers counted, the share that named the business (percent) and its range */
  ai?: { checkedAt: string; questions: number; answers: number; mentionRate: number | null; lo: number | null; hi: number | null }[];
  /** Search Console's daily figures (newest reading per day) */
  search?: { connected: boolean; daily: { date: string; clicks: number; impressions: number }[] };
  /** weekly rank readings: 0 = not in the top 50, -1 = the check failed */
  ranks?: { keyword: string; checkedAt: string; position: number }[];
  /** the link ledger: one row per linking website */
  links?: { refDomain: string; fromUrl: string; firstSeen: string; verified: boolean; live: boolean; counts: boolean }[];
  /** Google's index readings */
  indexed?: { url: string; indexedSince: string; indexedNow: boolean }[];
  /** Clicks to win (websites where it is on): titles our check saw live on their page, and the finished comparison of their clicks */
  titles?: { url: string; title: string; liveAt: string; doneAt: string; verdict: string; clean: boolean }[];
  /** sources that could not be read when the summary was made (said on the page, never silently empty) */
  unread?: string[];
}

// ---------------------------------------------------------------------------------------------------------------------------
// dates
// ---------------------------------------------------------------------------------------------------------------------------

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const isSummaryMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

const pad = (n: number) => String(n).padStart(2, '0');
const parts = (month: string) => ({ y: Number(month.slice(0, 4)), m: Number(month.slice(5, 7)) });
const daysIn = (month: string) => {
  const { y, m } = parts(month);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const dateOf = (month: string, day: number) => `${month}-${pad(day)}`;
const toDate = (v: Date | string) => (v instanceof Date ? v : new Date(v));

/** the month a date falls in (UTC), YYYY-MM */
export const summaryMonthOf = (d: Date | string): string => toDate(d).toISOString().slice(0, 7);

/** the month before (YYYY-MM) */
export function summaryPreviousMonth(month: string): string {
  const { y, m } = parts(month);
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
}

/** "November 2026" */
export function summaryMonthLabel(month: string): string {
  const { y, m } = parts(month);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** "1 to 30 November 2026" (one day: "1 November 2026") */
export function summaryDayRange(start: string, end: string): string {
  const a = Number(start.slice(8, 10));
  const b = Number(end.slice(8, 10));
  const label = summaryMonthLabel(end.slice(0, 7));
  return a === b ? `${a} ${label}` : `${a} to ${b} ${label}`;
}

/** the YYYY-MM-DD part of a stored date ('' when there is none) */
const day = (v: unknown): string => {
  const t = String(v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  if (!t) return '';
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

/** The days a summary covers: the whole month, or (so far) up to the day it is made. */
export function summaryBounds(month: string, now: Date | string, final: boolean): { start: string; end: string } {
  const start = dateOf(month, 1);
  const last = dateOf(month, daysIn(month));
  if (final) return { start, end: last };
  const today = day(toDate(now).toISOString());
  return { start, end: today < last ? (today < start ? start : today) : last };
}

const inRange = (v: unknown, b: { start: string; end: string }) => {
  const d = day(v);
  return !!d && d >= b.start && d <= b.end;
};

// ---------------------------------------------------------------------------------------------------------------------------
// words
// ---------------------------------------------------------------------------------------------------------------------------

const num = (n: number) => Math.round(n).toLocaleString('en-GB');
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const pctOf = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
const fmtPct = (v: number) => `${Math.round(v * 10) / 10}%`;
const take = (list: MonthlySummaryLink[]) => ({ items: list.slice(0, MAX_ITEMS), ...(list.length > MAX_ITEMS ? { more: list.length - MAX_ITEMS } : {}) });
const shortDay = (d: string) => `${Number(d.slice(8, 10))} ${MONTH_NAMES[Number(d.slice(5, 7)) - 1]}`;

/** an address without scheme, www, query, hash or trailing slash, lower case: two spellings of one page compare equal */
export function summarySamePage(a: string, b: string): boolean {
  const k = (u: string) =>
    String(u || '')
      .trim()
      .toLowerCase()
      .replace(/^[a-z]+:\/\//, '')
      .replace(/^www\./, '')
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '');
  return !!k(a) && k(a) === k(b);
}

/** the path of an address, for a short label ("/blog/erp-guide"); the host's root is "your home page" */
const pathLabel = (url: string) => {
  const m = String(url || '').match(/^[a-z]+:\/\/[^/]+(\/[^?#]*)?/i);
  const p = (m?.[1] ?? '').replace(/\/+$/, '');
  return p || (url ? 'your home page' : '');
};

// ---------------------------------------------------------------------------------------------------------------------------
// the parts
// ---------------------------------------------------------------------------------------------------------------------------

const WRITTEN = new Set(['written', 'published']);

function contentItems(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): MonthlySummaryItem[] {
  const rows = input.content ?? [];
  const out: MonthlySummaryItem[] = [];
  // one page per keyword: the newest row of a keyword stands for it (a second opening row is a duplicate, not a second page)
  const byKey = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const k = String(r.keyword || '').trim().toLowerCase() || `#${byKey.size}`;
    const cur = byKey.get(k);
    if (!cur || String(r.startedAt) > String(cur.startedAt)) byKey.set(k, r);
  }
  const pages = [...byKey.values()];
  const written = pages.filter((r) => WRITTEN.has(String(r.status)) && inRange(r.startedAt, b));
  if (written.length)
    out.push({
      id: 'pages_written',
      title: 'Pages written',
      value: written.length,
      text: `We wrote ${plural(written.length, 'page')} for your website.`,
      source: 'Our record of the pages we wrote',
      period,
      ...take(written.sort((x, y) => String(x.startedAt).localeCompare(String(y.startedAt))).map((r) => ({ label: r.keyword, note: `written ${shortDay(day(r.startedAt))}` }))),
    });
  // published: the publish check found the page live in the month; a page that replaced the live page at the same address is an update
  const live = rows.filter((r) => String(r.status) === 'published' && r.publishedUrl && inRange(r.publishedAt, b));
  const seen = new Set<string>();
  const unique = live.filter((r) => {
    const k = String(r.publishedUrl).toLowerCase().replace(/\/+$/, '');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const improved = unique.filter((r) => r.existingPageUrl && summarySamePage(r.existingPageUrl, r.publishedUrl));
  const fresh = unique.filter((r) => !improved.includes(r));
  const linkOf = (r: (typeof rows)[number]): MonthlySummaryLink => ({ label: r.keyword || pathLabel(r.publishedUrl), url: r.publishedUrl, note: `live since ${shortDay(day(r.publishedAt))}` });
  if (fresh.length)
    out.push({
      id: 'pages_published',
      title: 'New pages live',
      value: fresh.length,
      text: `${plural(fresh.length, 'new page')} went live on your website. Our publish check opened each one.`,
      source: 'Our publish check of the live page',
      period,
      ...take(fresh.map(linkOf)),
    });
  if (improved.length)
    out.push({
      id: 'pages_improved',
      title: 'Pages improved',
      value: improved.length,
      text: `${plural(improved.length, 'existing page')} ${improved.length === 1 ? 'was' : 'were'} updated and went live again at the same address.`,
      source: 'Our publish check of the live page',
      period,
      ...take(improved.map(linkOf)),
    });
  return out;
}

function technicalItem(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): MonthlySummaryItem | null {
  // only technical audits are compared with each other (a full report counts other findings on other weights)
  const audits = (input.audits ?? []).filter((a) => String(a.reportType) !== 'full' && day(a.auditedAt)).sort((x, y) => day(x.auditedAt).localeCompare(day(y.auditedAt)));
  const inMonth = audits.filter((a) => inRange(a.auditedAt, b));
  const gone = new Map<string, string>();
  for (const cur of inMonth) {
    const prev = audits[audits.indexOf(cur) - 1];
    if (!prev) continue;
    const now = new Set(cur.findings.map((f) => f.key));
    const notFixed = new Set(cur.notFixed);
    for (const f of prev.findings) if (f.key && !now.has(f.key) && !notFixed.has(f.key)) gone.set(f.key, f.title || f.key);
  }
  for (const r of input.rechecksFixed ?? []) if (inRange(r.at, b) && r.key) gone.set(r.key, r.title || r.key);
  if (!inMonth.length && !gone.size) return null;
  const parts: string[] = [];
  if (inMonth.length) parts.push(`We ran ${plural(inMonth.length, 'technical check')} of your website.`);
  if (gone.size) parts.push(`${plural(gone.size, 'issue')} found earlier ${gone.size === 1 ? 'is' : 'are'} no longer found.`);
  // no check this month, only fixes our recheck confirmed: the figure is the issues, not a count of checks
  return {
    id: inMonth.length ? 'technical' : 'issues_fixed',
    title: inMonth.length ? 'Technical checks' : 'Issues no longer found',
    value: inMonth.length || gone.size,
    text: parts.join(' '),
    source: 'Our technical checks of your website',
    period,
    ...(gone.size ? take([...gone.values()].map((t) => ({ label: t }))) : {}),
  };
}

function linksPursuedItem(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): MonthlySummaryItem | null {
  const o = input.outreach;
  if (!o) return null;
  const sites = [...new Map(o.pitches.filter((p) => inRange(p.at, b) && p.site).map((p) => [p.site.toLowerCase(), p])).values()];
  const listings = [...new Map(o.listings.filter((l) => inRange(l.at, b) && l.name).map((l) => [l.name.toLowerCase(), l])).values()];
  if (!sites.length && !listings.length) return null;
  const parts: string[] = [];
  if (sites.length) parts.push(`We sent a pitch to ${plural(sites.length, 'website')} asking for a link.`);
  if (listings.length) parts.push(`${plural(listings.length, 'directory listing')} ${listings.length === 1 ? 'was' : 'were'} completed.`);
  return {
    id: 'links_pursued',
    title: 'Links pursued',
    value: sites.length + listings.length,
    text: parts.join(' '),
    source: 'Your outreach e-mails and listings checklist',
    period,
    ...take([...sites.map((p) => ({ label: p.site, note: `pitched ${shortDay(day(p.at))}` })), ...listings.map((l) => ({ label: l.name, url: l.url || undefined, note: 'listing done' }))]),
  };
}

/** Clicks to win: the titles that went live, and the clean results of the month (an unclean or unclear one is not a result, so it is not listed) */
function titleItems(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): { did: MonthlySummaryItem[]; won: MonthlySummaryItem[]; watch: MonthlySummaryItem[] } {
  const rows = input.titles ?? [];
  const live = rows.filter((r) => inRange(r.liveAt, b));
  const link = (r: (typeof rows)[number], note: string): MonthlySummaryLink => ({ label: r.title || pathLabel(r.url), url: r.url, note });
  const result = (verdict: 'up' | 'down', words: string, tone: 'good' | 'down'): MonthlySummaryItem[] => {
    const xs = rows.filter((r) => r.clean && r.verdict === verdict && inRange(r.doneAt, b));
    return xs.length
      ? [{ id: `titles_${verdict}`, title: `${words} clicks after a new title`, value: xs.length, tone,
          text: `${plural(xs.length, 'page')} earned ${words.toLowerCase()} clicks at the same places in Google after the new title, compared with your pages that did not change.`,
          source: 'Google Search Console, the same number of days before and after', period, ...take(xs.map((r) => link(r, `new title live since ${shortDay(day(r.liveAt))}`))) }]
      : [];
  };
  return {
    did: live.length
      ? [{ id: 'titles_live', title: 'New titles live', value: live.length, text: `${plural(live.length, 'page')} of your website got a new title for Google. Our check read ${live.length === 1 ? 'it' : 'each one'} on the page.`, source: 'Our read of the live page', period, ...take(live.map((r) => link(r, `live since ${shortDay(day(r.liveAt))}`))) }]
      : [],
    won: result('up', 'More', 'good'),
    watch: result('down', 'Fewer', 'down'),
  };
}

const aiRuns = (input: MonthlySummaryInput) => (input.ai ?? []).filter((r) => day(r.checkedAt) && r.questions > 0).sort((x, y) => String(x.checkedAt).localeCompare(String(y.checkedAt)));

function aiTrackedItem(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): MonthlySummaryItem | null {
  const runs = aiRuns(input).filter((r) => inRange(r.checkedAt, b));
  if (!runs.length) return null;
  const last = runs[runs.length - 1]!;
  return {
    id: 'ai_tracked',
    title: 'AI questions tracked',
    value: last.questions,
    text: `We asked AI assistants the ${plural(last.questions, 'question')} your buyers ask and read every answer, in ${plural(runs.length, 'check')} this month.`,
    source: 'Our checks of AI assistants\' answers',
    period,
  };
}

function clientStepsItem(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): MonthlySummaryItem | null {
  const done = (input.siteTasks ?? []).filter((t) => inRange(t.doneAt, b) && t.title);
  if (!done.length) return null;
  return {
    id: 'client_steps',
    title: 'Steps you completed',
    value: done.length,
    text: `You completed ${plural(done.length, 'step')} on your website, and our check confirmed ${done.length === 1 ? 'it' : 'each one'}.`,
    source: 'Our check of your website',
    period,
    ...take(done.sort((x, y) => day(x.doneAt).localeCompare(day(y.doneAt))).map((t) => ({ label: t.title, note: `done ${shortDay(day(t.doneAt))}` }))),
  };
}

/** Search Console: this month against the same days of the month before. */
function searchItems(input: MonthlySummaryInput, b: { start: string; end: string }, final: boolean, notes: string[]): { won: MonthlySummaryItem[]; watch: MonthlySummaryItem[] } {
  const none = { won: [], watch: [] };
  const s = input.search;
  if (!s || !s.daily.length) return none;
  const byDay = new Map<string, { clicks: number; impressions: number }>();
  for (const d of s.daily) if (day(d.date)) byDay.set(day(d.date), { clicks: Number(d.clicks) || 0, impressions: Number(d.impressions) || 0 });
  const month = b.start.slice(0, 7);
  const inMonth = [...byDay.keys()].filter((d) => d >= b.start && d <= b.end).sort();
  if (!inMonth.length) return none;
  const lastDay = inMonth[inMonth.length - 1]!;
  const prevMonth = summaryPreviousMonth(month);
  // the same number of days in both months (31 days against a 30-day month: the first 30 of each)
  const n = Math.min(Number(lastDay.slice(8, 10)), daysIn(prevMonth));
  const window = (m: string) => Array.from({ length: n }, (_, i) => dateOf(m, i + 1));
  const sum = (days: string[]) => days.reduce((t, d) => ({ clicks: t.clicks + (byDay.get(d)?.clicks ?? 0), impressions: t.impressions + (byDay.get(d)?.impressions ?? 0) }), { clicks: 0, impressions: 0 });
  const curDays = window(month);
  const prevDays = window(prevMonth);
  const curMissing = curDays.filter((d) => !byDay.has(d)).length;
  const prevMissing = prevDays.filter((d) => !byDay.has(d)).length;
  const cur = sum(curDays);
  const prev = sum(prevDays);
  if (!cur.clicks && !cur.impressions) return none;
  const curLabel = summaryDayRange(curDays[0]!, curDays[curDays.length - 1]!);
  const prevLabel = summaryDayRange(prevDays[0]!, prevDays[prevDays.length - 1]!);
  if (final && lastDay < dateOf(month, daysIn(month)))
    // REVIEW_APP M5 (2026-12-16): the real cause is our last weekly reading, not only Google's lag; the note names the days covered
    notes.push(`The search figures come from our weekly Google Search Console reading. The latest one we have runs to ${shortDay(lastDay)}, so the search figures cover ${curLabel} and are compared with ${prevLabel}.`);
  if (!final) notes.push(`The month is not over yet. Search Console figures run to ${shortDay(lastDay)} and are compared with the same days of ${summaryMonthLabel(prevMonth)}.`);
  if (curMissing) notes.push(`Search Console figures are missing for ${plural(curMissing, 'day')} of ${summaryMonthLabel(month)}, so the search totals cover only the days we have.`);
  const comparable = !curMissing && !prevMissing;
  if (!comparable && !curMissing) notes.push(`We do not have Search Console figures for every day of ${prevLabel}, so this month is not compared with it.`);
  const change = comparable ? pctOf(cur.clicks, prev.clicks) : null;
  const impChange = comparable ? pctOf(cur.impressions, prev.impressions) : null;
  /** "up 18% from 1,050", "down 4% from 980", "about the same as 1,050", "up from none" */
  const against = (pct: number | null, c: number, p: number) =>
    pct == null ? (c > 0 ? 'up from none' : 'also none') : Math.abs(pct) < 2 ? `about the same as ${num(p)}` : pct > 0 ? `up ${pct}% from ${num(p)}` : `down ${Math.abs(pct)}% from ${num(p)}`;
  const clicksText = comparable
    ? `${plural(cur.clicks, 'click')} from Google search, ${against(change, cur.clicks, prev.clicks)} on the same days of ${summaryMonthLabel(prevMonth)}.`
    : `${plural(cur.clicks, 'click')} from Google search.`;
  const impText = comparable
    ? ` Your pages were shown ${num(cur.impressions)} times in search results, ${against(impChange, cur.impressions, prev.impressions)}.`
    : ` Your pages were shown ${num(cur.impressions)} times in search results.`;
  const rose = comparable && (prev.clicks === 0 ? cur.clicks > 0 : (change ?? 0) >= 2);
  const fell = comparable && prev.clicks > 0 && (change ?? 0) <= -2;
  const item: MonthlySummaryItem = {
    id: fell ? 'search_down' : 'search',
    title: 'Visits from Google search',
    value: cur.clicks,
    text: clicksText + impText,
    source: 'Google Search Console',
    period: comparable ? `${curLabel}, compared with ${prevLabel}` : curLabel,
    tone: rose ? 'good' : fell ? 'down' : 'neutral',
  };
  // a fall is listed under "Worth knowing", never left out; flat or not comparable sits with the results as a plain figure
  return fell ? { won: [], watch: [item] } : { won: [item], watch: [] };
}

interface Reading {
  day: string;
  position: number;
}

/** The readings of one search, one per day (the day's last), failed checks left out. */
function readingsByKeyword(input: MonthlySummaryInput): Map<string, { keyword: string; list: Reading[] }> {
  const out = new Map<string, { keyword: string; at: Map<string, { t: string; position: number }> }>();
  for (const r of input.ranks ?? []) {
    const k = String(r.keyword || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const d = day(r.checkedAt);
    const p = Number(r.position);
    if (!k || !d || !Number.isFinite(p) || p < 0) continue;
    const e = out.get(k) ?? { keyword: String(r.keyword).trim(), at: new Map() };
    const cur = e.at.get(d);
    if (!cur || String(r.checkedAt) >= cur.t) e.at.set(d, { t: String(r.checkedAt), position: p });
    out.set(k, e);
  }
  const res = new Map<string, { keyword: string; list: Reading[] }>();
  for (const [k, e] of out)
    res.set(k, {
      keyword: e.keyword,
      list: [...e.at.entries()].map(([d, v]) => ({ day: d, position: v.position })).sort((x, y) => x.day.localeCompare(y.day)),
    });
  return res;
}

export interface ConfirmedMove {
  keyword: string;
  /** the reading before the move (0 = not in the top 50) */
  from: number;
  /** the latest reading */
  to: number;
  /** the day the second reading in a row confirmed it */
  confirmedOn: string;
}

/**
 * The searches whose move across `top` was confirmed inside the window: the readings up to the window's end end with a run of at least
 * two readings on the new side, the second of them inside the window, and the reading before that run was on the other side. One reading
 * is never a move, and a search we have no earlier reading for did not move anywhere.
 */
export function confirmedMoves(readings: readonly Reading[], keyword: string, top: number, b: { start: string; end: string }, into: boolean): ConfirmedMove | null {
  const list = readings.filter((r) => r.day <= b.end);
  const inside = (p: number) => p > 0 && p <= top;
  const want = (p: number) => (into ? inside(p) : !inside(p));
  let i = list.length - 1;
  while (i >= 0 && want(list[i]!.position)) i--;
  const run = list.slice(i + 1);
  const before = list[i];
  if (run.length < 2 || !before) return null;
  const confirmedOn = run[1]!.day;
  if (confirmedOn < b.start || confirmedOn > b.end) return null;
  return { keyword, from: before.position, to: run[run.length - 1]!.position, confirmedOn };
}

const posWord = (p: number) => (p > 0 ? `position ${p}` : 'not in the top 50');

function rankItems(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): { won: MonthlySummaryItem[]; watch: MonthlySummaryItem[] } {
  const all = readingsByKeyword(input);
  const top3: ConfirmedMove[] = [];
  const top10: ConfirmedMove[] = [];
  const fell: ConfirmedMove[] = [];
  for (const { keyword, list } of all.values()) {
    const in3 = confirmedMoves(list, keyword, 3, b, true);
    if (in3) top3.push(in3);
    const in10 = confirmedMoves(list, keyword, 10, b, true);
    if (in10 && !in3) top10.push(in10);
    const out10 = confirmedMoves(list, keyword, 10, b, false);
    if (out10) fell.push(out10);
  }
  const line = (m: ConfirmedMove): MonthlySummaryLink => ({ label: m.keyword, note: `from ${posWord(m.from)} to ${posWord(m.to)}` });
  const byGain = (x: ConfirmedMove, y: ConfirmedMove) => x.to - y.to || x.keyword.localeCompare(y.keyword);
  const source = 'Our weekly Google results checks (one country, desktop)';
  const won: MonthlySummaryItem[] = [];
  if (top3.length)
    won.push({
      id: 'rank_top3',
      title: 'Searches into the top 3',
      value: top3.length,
      text: `${plural(top3.length, 'search', 'searches')} moved into Google's top 3 and stayed there for at least two checks in a row.`,
      source,
      period,
      tone: 'good',
      ...take(top3.sort(byGain).map(line)),
    });
  if (top10.length)
    won.push({
      id: 'rank_top10',
      title: 'Searches into the top 10',
      value: top10.length,
      text: `${plural(top10.length, 'search', 'searches')} moved onto Google's first page (the top 10) and stayed there for at least two checks in a row.`,
      source,
      period,
      tone: 'good',
      ...take(top10.sort(byGain).map(line)),
    });
  const watch: MonthlySummaryItem[] = fell.length
    ? [
        {
          id: 'rank_fell',
          title: 'Searches that left the top 10',
          value: fell.length,
          text: `${plural(fell.length, 'search', 'searches')} dropped out of Google's top 10 and stayed out for at least two checks in a row.`,
          source,
          period,
          tone: 'down',
          ...take(fell.sort((x, y) => x.keyword.localeCompare(y.keyword)).map(line)),
        },
      ]
    : [];
  return { won, watch };
}

function newLinksItem(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): MonthlySummaryItem | null {
  const won = new Set((input.outreach?.won ?? []).filter((w) => w.site).map((w) => regDomain(w.site)));
  const seen = new Set<string>();
  const rows = (input.links ?? []).filter((l) => {
    if (!l.live || !l.verified || !l.counts || !inRange(l.firstSeen, b)) return false;
    const k = regDomain(l.refDomain);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!rows.length) return null;
  const asked = rows.filter((r) => won.has(regDomain(r.refDomain))).length;
  return {
    id: 'new_links',
    title: 'New websites linking to you',
    value: rows.length,
    text:
      `${plural(rows.length, 'new website')} ${rows.length === 1 ? 'links' : 'link'} to you, and our own check found each link live on their page.` +
      (asked ? ` ${asked === rows.length ? (asked === 1 ? 'It came' : 'All of them came') : `${num(asked)} of them came`} after we asked.` : ''),
    source: 'Our own check of the linking page',
    period,
    tone: 'good',
    ...take(rows.sort((x, y) => x.refDomain.localeCompare(y.refDomain)).map((r) => ({ label: r.refDomain, url: r.fromUrl || undefined, note: won.has(regDomain(r.refDomain)) ? 'after our pitch' : undefined }))),
  };
}

/** the ledger and the outreach both store hosts: www is the only other spelling of one website */
const regDomain = (h: string) => String(h || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');

function aiNamedItem(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): MonthlySummaryItem | null {
  const runs = aiRuns(input);
  const mine = runs.filter((r) => inRange(r.checkedAt, b));
  const last = mine[mine.length - 1];
  if (!last || !(last.answers > 0) || last.mentionRate == null) return null;
  const named = Math.round((last.mentionRate * last.answers) / 100);
  if (named <= 0) return null;
  const range = last.lo != null && last.hi != null ? ` (${fmtPct(last.mentionRate)}; with this many answers the true share is likely between ${fmtPct(last.lo)} and ${fmtPct(last.hi)})` : ` (${fmtPct(last.mentionRate)})`;
  // compared only with a check of the same number of questions (a changed panel is a different measure)
  const before = runs.filter((r) => day(r.checkedAt) < b.start).pop();
  const prevNamed = before && before.questions === last.questions && before.answers > 0 && before.mentionRate != null ? Math.round((before.mentionRate * before.answers) / 100) : null;
  const prevText = before && prevNamed != null ? ` In the last check of ${summaryMonthLabel(day(before.checkedAt).slice(0, 7))}: ${num(prevNamed)} of ${num(before.answers)}.` : '';
  return {
    id: 'ai_named',
    title: 'AI answers that name you',
    value: named,
    text: `In our latest check, AI assistants named your business in ${num(named)} of ${plural(last.answers, 'answer')}${range}.${prevText}`,
    source: 'Our checks of AI assistants\' answers',
    period: `${period}, latest check ${shortDay(day(last.checkedAt))}`,
    tone: prevNamed != null && prevNamed > named ? 'neutral' : 'good',
  };
}

function indexedItem(input: MonthlySummaryInput, b: { start: string; end: string }, period: string): MonthlySummaryItem | null {
  const seen = new Set<string>();
  const rows = (input.indexed ?? []).filter((r) => {
    if (!r.indexedNow || !r.url || !inRange(r.indexedSince, b)) return false;
    const k = r.url.toLowerCase().replace(/\/+$/, '');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!rows.length) return null;
  return {
    id: 'indexed',
    title: 'Pages Google indexed',
    value: rows.length,
    text: `Google added ${plural(rows.length, 'page')} of your website to its index, so ${rows.length === 1 ? 'it' : 'they'} can now show in search results.`,
    source: 'Google Search Console page inspection',
    period,
    tone: 'good',
    ...take(rows.sort((x, y) => day(x.indexedSince).localeCompare(day(y.indexedSince))).map((r) => ({ label: pathLabel(r.url), url: r.url, note: `indexed ${shortDay(day(r.indexedSince))}` }))),
  };
}

// ---------------------------------------------------------------------------------------------------------------------------
// the composer
// ---------------------------------------------------------------------------------------------------------------------------

const METHOD = [
  'Every figure names its source and the days it covers.',
  'Results are shown beside the work. Search results move for many reasons, so a result that came after our work is not proof that the work made it happen.',
  'A search counts as moved only when two checks in a row agree. One reading is never a win or a fall.',
  'Search Console months are compared over the same number of days.',
  'A section with nothing to report is left out.',
];

/** the headline sentence, built only from what is on the page */
function headlineOf(month: string, final: boolean, did: MonthlySummaryItem[], won: MonthlySummaryItem[]): string {
  const v = (list: MonthlySummaryItem[], id: string) => list.find((i) => i.id === id)?.value ?? 0;
  const work: string[] = [];
  if (v(did, 'pages_written')) work.push(`${plural(v(did, 'pages_written'), 'page')} written`);
  const fresh = v(did, 'pages_published');
  if (fresh) work.push(`${num(fresh)} new ${fresh === 1 ? 'page' : 'pages'} live`);
  if (v(did, 'pages_improved')) work.push(`${plural(v(did, 'pages_improved'), 'page')} improved`);
  if (v(did, 'technical')) work.push(plural(v(did, 'technical'), 'technical check'));
  if (v(did, 'issues_fixed')) work.push(`${plural(v(did, 'issues_fixed'), 'issue')} no longer found`);
  if (v(did, 'links_pursued')) work.push(plural(v(did, 'links_pursued'), 'link', 'links') + ' pursued');
  const results: string[] = [];
  const search = won.find((i) => i.id === 'search');
  if (search?.tone === 'good') results.push('more visits from Google');
  const moved = v(won, 'rank_top3') + v(won, 'rank_top10');
  if (moved) results.push(`${plural(moved, 'search', 'searches')} onto page one`);
  if (v(won, 'new_links')) results.push(plural(v(won, 'new_links'), 'new linking website'));
  if (v(won, 'indexed')) results.push(`${plural(v(won, 'indexed'), 'page')} newly in Google`);
  const when = final ? summaryMonthLabel(month) : `${summaryMonthLabel(month)} so far`;
  if (!work.length && !results.length) return did.length || won.length ? `${when}: the figures below.` : `Nothing to report for ${when} yet.`;
  const a = work.length ? `${when}: ${joinWords(work)}.` : `${when}.`;
  return results.length ? `${a} Results: ${joinWords(results)}.` : a;
}

const joinWords = (list: string[]) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/**
 * The month's summary from the rows. Pure: the same input gives the same page, so a stored snapshot is what the rows said that day.
 */
export function composeMonthlySummary(input: MonthlySummaryInput): MonthlySummary {
  if (!isSummaryMonth(input.month)) throw new Error(`not a month: ${input.month}`);
  const b = summaryBounds(input.month, input.now, input.final);
  const period = summaryDayRange(b.start, b.end);
  const notes: string[] = [];

  const titles = titleItems(input, b, period);
  const did: MonthlySummaryItem[] = [
    ...contentItems(input, b, period),
    ...titles.did,
    technicalItem(input, b, period),
    linksPursuedItem(input, b, period),
    aiTrackedItem(input, b, period),
    clientStepsItem(input, b, period),
  ].filter((x): x is MonthlySummaryItem => !!x);

  const search = searchItems(input, b, input.final, notes);
  const ranks = rankItems(input, b, period);
  const won: MonthlySummaryItem[] = [...search.won, ...ranks.won, ...titles.won, newLinksItem(input, b, period), aiNamedItem(input, b, period), indexedItem(input, b, period)].filter(
    (x): x is MonthlySummaryItem => !!x,
  );
  const watch = [...search.watch, ...ranks.watch, ...titles.watch];

  if (input.search && !input.search.connected && !input.search.daily.length) notes.push('Google Search Console is not connected for this website, so there are no search figures.');
  for (const u of [...new Set(input.unread ?? [])]) notes.push(`${u} could not be read when this summary was made, so that part is not shown.`);
  if (!input.final) notes.push('This is the month so far. The whole month\'s summary is made early next month, once the search figures for the whole month are in.');

  return {
    kind: 'monthly_summary',
    version: MONTHLY_SUMMARY_VERSION,
    domain: input.domain,
    month: input.month,
    monthLabel: summaryMonthLabel(input.month),
    period: { start: b.start, end: b.end, label: period },
    final: input.final,
    generatedAt: toDate(input.now).toISOString(),
    headline: headlineOf(input.month, input.final, did, won),
    did,
    won,
    watch,
    notes,
    method: METHOD,
  };
}

/** The report title of a stored summary. */
export function monthlySummaryTitle(s: Pick<MonthlySummary, 'monthLabel' | 'final' | 'period'>): string {
  return s.final ? `Monthly summary: ${s.monthLabel}` : `Monthly summary so far: ${s.period.label}`;
}

/** The headline figures a stored summary shows in lists, deliveries and the share page (summaries.ts `summarize`). */
export function monthlySummaryFigures(s: MonthlySummary): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = { month: s.monthLabel };
  if (!s.final) out.soFar = true;
  const v = (list: MonthlySummaryItem[], id: string) => list.find((i) => i.id === id)?.value;
  const put = (k: string, n: number | undefined) => {
    if (n) out[k] = n;
  };
  put('pagesWritten', v(s.did, 'pages_written'));
  put('pagesLive', (v(s.did, 'pages_published') ?? 0) + (v(s.did, 'pages_improved') ?? 0));
  put('searchClicks', v(s.won, 'search'));
  put('searchesIntoTop10', (v(s.won, 'rank_top3') ?? 0) + (v(s.won, 'rank_top10') ?? 0));
  put('newLinkingWebsites', v(s.won, 'new_links'));
  put('pagesIndexed', v(s.won, 'indexed'));
  return out;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const linkOf = (v: unknown): MonthlySummaryLink | null => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const label = str(o.label);
  if (!label) return null;
  const url = str(o.url);
  return { label, ...(/^https?:\/\//i.test(url) ? { url } : {}), ...(str(o.note) ? { note: str(o.note) } : {}) };
};
const itemOf = (v: unknown): MonthlySummaryItem | null => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!str(o.id) || !str(o.title) || typeof o.value !== 'number') return null;
  const items = Array.isArray(o.items) ? o.items.map(linkOf).filter((x): x is MonthlySummaryLink => !!x) : undefined;
  const tone = o.tone === 'good' || o.tone === 'down' || o.tone === 'neutral' ? o.tone : undefined;
  return {
    id: str(o.id),
    title: str(o.title),
    value: o.value,
    text: str(o.text),
    source: str(o.source),
    period: str(o.period),
    ...(items?.length ? { items } : {}),
    ...(typeof o.more === 'number' && o.more > 0 ? { more: o.more } : {}),
    ...(tone ? { tone } : {}),
  };
};

/**
 * A stored payload read back as a summary, keeping only the fields the page shows (a share link passes nothing else of the row), or null
 * when the payload is not one.
 */
export function readMonthlySummary(payload: unknown): MonthlySummary | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as Record<string, unknown>;
  if (p.kind !== 'monthly_summary' || !isSummaryMonth(p.month)) return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.map(itemOf).filter((x): x is MonthlySummaryItem => !!x) : []);
  const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const per = (p.period && typeof p.period === 'object' ? p.period : {}) as Record<string, unknown>;
  return {
    kind: 'monthly_summary',
    version: typeof p.version === 'number' ? p.version : MONTHLY_SUMMARY_VERSION,
    domain: str(p.domain),
    month: p.month,
    monthLabel: str(p.monthLabel) || summaryMonthLabel(p.month),
    period: { start: str(per.start), end: str(per.end), label: str(per.label) },
    final: p.final === true,
    generatedAt: str(p.generatedAt),
    headline: str(p.headline),
    did: list(p.did),
    won: list(p.won),
    watch: list(p.watch),
    notes: words(p.notes),
    method: words(p.method),
  };
}
