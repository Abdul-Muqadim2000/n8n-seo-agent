import { and, desc, eq, gte, isNotNull } from 'drizzle-orm';
import {
  CLICK_RATE,
  classifyRows,
  cleanDomain,
  clicksNeeded,
  judgeTest,
  pageKey,
  readableDate,
  RST,
  testSide,
  type ContentLogRow,
  type GoogleEventRow,
  type LadderRow,
  type PageWatchRow,
  type TestInput,
  type UsedRow,
} from '@seo/shared';
import { db, schema } from '../db';
import type { SiteRow, SnippetChangeRow } from '../db/schema';
import { rows, siteRows } from '../n8n/client';
import { afterDays, contextOf, FINAL_AFTER, testOf, type StoredTest } from './clickRate';
import { dayPlus, finalPeriod, pacificDay, readingDeps, readPeriod, sameText, sameTitle, shownTitle, type Period, type ReadingDeps, type ReadingSummary } from './clickReading';
import { settleIndexRowsOf } from './settleInputs';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md S7): did a new title help? The page's clicks after Google read it, against the clicks before
// and against the website's pages nobody touched, at the same places in Google. Its days and its extension are decided from the days BEFORE,
// never from a result. The answer is written once. Whatever cannot be read today is tried again tomorrow, never guessed.

export type ProofDeps = Pick<ReadingDeps, 'google' | 'results' | 'unusable'>;
type Step = Partial<typeof schema.snippetChanges.$inferInsert> | null;
const DAY = 864e5;
const T = CLICK_RATE.test;
/** without a sign that Google read the page, the proof starts this long after the text was seen on it */
const CRAWL_WAIT = 7 * DAY;
const S = (v: unknown) => (v == null ? '' : String(v)).trim();

/** live -> testing: from the day Google read the page with the new text, else a week after we saw it there. Null: not yet. */
export async function startOfTest(c: SnippetChangeRow, site: SiteRow, now: number): Promise<Step> {
  const key = pageKey(c.url);
  const row = (await settleIndexRowsOf(site.domain, [c.url]).catch(() => [])).find((r) => pageKey(r.url) === key);
  const crawl = Date.parse(S(row?.last_crawl));
  if (crawl > c.liveAt!.getTime() && crawl <= now) return { status: 'testing', crawledAt: new Date(crawl), testFrom: new Date(crawl) };
  if (now - c.liveAt!.getTime() < CRAWL_WAIT) return null;
  return { status: 'testing', crawledAt: null, testFrom: new Date(c.liveAt!.getTime() + CRAWL_WAIT) };
}

const NOT = new Set(['', 'no', 'false', '0', 'unread']);
/** pages with a place where a title can matter */
const pagesOf = (xs: readonly UsedRow[]) => new Set(xs.filter((r) => r.use === 'use' && r.position <= 20.5).map((r) => r.page));

/** testing -> done, or the one extension. Null: the days are not over, or something could not be read (tomorrow again). */
export async function endOfTest(c: SnippetChangeRow, site: SiteRow, now: number, deps: ProofDeps = readingDeps): Promise<Step> {
  const test = testOf(c)!;
  const after: Period = afterDays(c);
  if (dayPlus(after.end, FINAL_AFTER) > pacificDay(now)) return null;
  const domain = cleanDomain(site.domain);
  const google = await deps.google(domain);
  if (!google || (await finalPeriod(google, now)).end < after.end) return null;
  const from = dayPlus(test.beforeTo, 1 - test.days);
  const before: Period = { start: from < CLICK_RATE.cleanFrom ? CLICK_RATE.cleanFrom : from, end: test.beforeTo };
  const read = async (p: Period) => classifyRows((await readPeriod(google, domain, p, false)).named, { domain, brandNames: site.brandNames });
  const b = await read(before);
  const own = (xs: readonly UsedRow[]) => testSide(xs.filter((r) => r.page === c.urlKey));

  const R = schema.clickReadings;
  const [last] = await db.select({ summary: R.summary }).from(R).where(and(eq(R.orgId, site.orgId), eq(R.siteId, site.id))).orderBy(desc(R.periodEnd)).limit(1);
  const dispersion = (last?.summary as unknown as ReadingSummary | undefined)?.dispersion ?? CLICK_RATE.dispersion.start;
  if (!test.extended && own(b).clicks < clicksNeeded(0.5, dispersion) && dayPlus(test.beforeTo, 1 - T.longDays) >= CLICK_RATE.cleanFrom)
    return { test: { ...test, days: T.longDays, extended: true } satisfies StoredTest as unknown as Record<string, unknown> };

  // what else happened: a list that cannot be read throws, and the proof waits
  const [a, logs, ladders, watch, events, index, unusable, titles] = await Promise.all([
    read(after),
    siteRows<ContentLogRow>('contentLog', site.domain, { max: 2000, fresh: true }),
    siteRows<LadderRow & { published_at?: string }>('ladders', site.domain, { max: 2000, fresh: true }),
    siteRows<PageWatchRow>('pageWatch', site.domain, { max: 500, fresh: true }),
    rows<GoogleEventRow>('googleEvents', { sortBy: 'started_at:desc', max: 50 }),
    settleIndexRowsOf(site.domain, [c.url]),
    deps.unusable(site),
    db.select({ urlKey: schema.snippetChanges.urlKey, liveAt: schema.snippetChanges.liveAt }).from(schema.snippetChanges)
      .where(and(eq(schema.snippetChanges.orgId, site.orgId), eq(schema.snippetChanges.siteId, site.id), isNotNull(schema.snippetChanges.liveAt), gte(schema.snippetChanges.liveAt, new Date(`${before.start}T00:00:00Z`)))),
  ]);
  const within = (at: unknown) => {
    const t = Date.parse(S(at));
    return Number.isFinite(t) && pacificDay(t) >= before.start && pacificDay(t) <= after.end;
  };
  const changed = new Set<string>(titles.filter((t) => within(t.liveAt!.toISOString())).map((t) => t.urlKey));
  const written = new Set<string>();
  for (const l of logs) if (within(l.published_at)) for (const u of [l.published_url, l.existing_page_url]) if (S(u)) written.add(pageKey(S(u)));
  for (const l of ladders) if (within(l.published_at) && S(l.target_url)) written.add(pageKey(S(l.target_url)));
  for (const w of watch) if (within(w.last_change_at) && S(w.changes)) changed.add(pageKey(S(w.url)));
  const shownAfter = pagesOf(a);
  const controls = new Set([...pagesOf(b)].filter((p) => p !== c.urlKey && shownAfter.has(p) && !written.has(p) && !changed.has(p) && !unusable.has(p)));

  const unclean: string[] = [];
  if (written.has(c.urlKey)) unclean.push('The text of the page was changed in the same weeks.');
  if (test.textLeftAt && within(test.textLeftAt)) unclean.push(`The approved title was not on the page on ${readableDate(pacificDay(Date.parse(test.textLeftAt)))}.`);
  const facts = index.find((r) => pageKey(r.url) === c.urlKey);
  if (unusable.has(c.urlKey) || Number(facts?.http_status) >= 400 || !NOT.has(S(facts?.noindex).toLowerCase())) unclean.push('The page was closed to Google, moved or gone in these weeks.');
  for (const w of RST.updateWindows(events as unknown as Parameters<typeof RST.updateWindows>[0])) {
    const end = w.end || (w.status === 'rolling_out' ? pacificDay(now) : w.start);
    if (w.start <= after.end && end >= before.start) unclean.push(`Google changed how it ranks pages in these weeks (${w.title}, from ${readableDate(w.start)}).`);
  }

  const results = c.crawledAt && !sameText(c.chosen!.title, c.before.title) ? await deps.results(site, contextOf(c).mainSearch, now).catch(() => null) : null;
  const title = results && Date.parse(results.at) > c.crawledAt!.getTime() ? shownTitle(results, c.urlKey) : null;
  const group = (xs: readonly UsedRow[]) => testSide(xs.filter((r) => controls.has(r.page)));
  const input: TestInput = { before: own(b), after: own(a), controlBefore: group(b), controlAfter: group(a), unclean, shown: title ? sameTitle(title, c.chosen!.title) : null };
  const result = judgeTest({ ...input, dispersion });
  return {
    status: 'done',
    checkAt: null,
    verdict: result.verdict,
    clean: result.clean,
    test: { ...test, windows: { before, after }, input, result } satisfies StoredTest as unknown as Record<string, unknown>,
  };
}
