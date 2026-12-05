import {
  buildIndexingData,
  clampIndexDailyCap,
  cleanDomain,
  indexHistoryLabel,
  indexPageOf,
  indexPagesPage,
  indexRunOf,
  indexingCauseOfKey,
  indexWatchOn,
  indexSitemapSubmitOn,
  indexImprovementsOf,
  improveStateOf,
  withImprovements,
  isUtilityPage,
  isIndexPageType,
  INDEX_ASK_QUIET_DAYS,
  INDEX_ASKED_SHOWN_DAYS,
  INDEX_DAILY_CAP,
  INDEX_RESOLVED_DAYS,
  n8nSiteId,
  urlOnHost,
  type GoogleEventRow,
  type IndexCause,
  type IndexHistoryEntry,
  type IndexHistoryRow,
  type ContentLogRow,
  type IndexImprovement,
  type IndexingData,
  type IndexingForRecs,
  type IndexPage,
  type IndexPagesPage,
  type IndexPageRow,
  type IndexRunRow,
  type SitePageRow,
  type IndexSiteFixCause,
  type MonitorsRow,
  type UpdateImpactRow,
  indexMovedAdviceOf,
  mergedPairsOf,
  resultsSightingsOf,
  withResultsSightings,
  indexPageStatusOf,
  indexPageVerdicts,
  type IndexPageVerdict,
  type ResultsSighting,
  indexIssueKey,
  INDEX_LINK_PAGES,
  type RankHistoryRow,
  samePageUrl,
  redirectPlan,
  servedRedirectsOf,
  withRedirectPlan,
  type RedirectAdvice,
  type RedirectPlan,
} from '@seo/shared';
import type { FastifyRequest } from 'fastify';
import type { SiteAccess } from '../auth/access';
import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import { db, schema } from '../db';
import type { SiteRow } from '../db/schema';
import { HttpError, notFound } from '../lib/errors';
import { rows, siteRows, updateRows } from '../n8n/client';
import { audit } from './audit';
import { settleInputsFor, type SettleInputs } from './settleInputs';

// Index coverage (2026-10-29, n8n/seo-agent/docs/indexing-2026-10-29/DESIGN.md §6): the app's reads of the engine's daily index check.
// Read only (the engine writes every row); every read is bounded (pages capped, runs 12, events 12, impacts 3) and every failure is a
// "could not read" answer for this page alone: nothing here is awaited by the Pipeline, the Overview or Technical health, and the
// recommendations read it through `indexingForRecs` with their own catch.

/** At most this many page rows of one website are read at once (the engine knows up to 6,000; the page says when it is capped). */
export const INDEX_PAGES_MAX = 5000;
/** the in-search pages that still carry something to do (in search but missing from the sitemap) are read on their own */
const INDEXED_WITH_CAUSE_MAX = 1000;
/** CR1201-IX: the recommendations read at most this many rows of the pages NOT in Google search (the Indexing page's own read; devaicon.com
 *  has 37 of 67) and at most this many of the pages in it, two filtered reads, never one read of the whole table (CR26 M5); a website with
 *  more is read in part, and a page outside the read keeps its card line */
export const INDEX_RECS_PAGES_MAX = 2000;
/** CR1201-IX: the columns the one page rule (indexPageVerdicts) reads, so the recommendations keep a small copy of each row */
const STATE_COLUMNS = ['url', 'domain', 'lane', 'state', 'cause', 'action', 'final_url', 'indexed_since', 'last_crawl', 'inspect_at', 'fetch_at', 'in_sitemap', 'linked_by', 'linked_n', 'link_depth', 'ask_google', 'asked_google_at', 'google_read_after_ask_at', 'type_override', 'note', 'improved_at', 'improved_to', 'http_status', 'fix_seen_at', 'fix_failed_at', 'coverage', 'title', 'escalated_at', 'escalate_why', 'priority', 'impressions_28d', 'evidence'] as const;
const stateRowOf = (r: Partial<IndexPageRow>): Partial<IndexPageRow> => {
  const o: Record<string, unknown> = {};
  for (const k of STATE_COLUMNS) if (r[k as keyof IndexPageRow] != null) o[k] = r[k as keyof IndexPageRow];
  return o as Partial<IndexPageRow>;
};
/** A15: the recommendations' reads must fit in this (Recommendations and the Overview wait on them); late = no index items */
const RECS_DEADLINE_MS = 8_000;

type Logger = { warn: (o: object, msg: string) => void };
const quiet: Logger = { warn: (o, msg) => console.warn(JSON.stringify({ level: 'warn', msg, ...o })) };

/** The engine's rows of this website only: the tables are keyed by the engine's site id, and two domains can share one (engineIdCollides). */
const mine = <T extends { domain?: string }>(domain: string, xs: T[]): T[] => xs.filter((r) => !r.domain || cleanDomain(r.domain) === cleanDomain(domain));
const bySite = (domain: string) => ({ columnName: 'site_id', condition: 'eq' as const, value: n8nSiteId(domain) });
type F = { columnName: string; condition: 'eq' | 'neq' | 'gte'; value: string | boolean };

/** The website's page rows (capped). */
export async function indexPageRows(domain: string, extra: F[] = [], max = INDEX_PAGES_MAX): Promise<IndexPageRow[]> {
  return mine(domain, await rows<IndexPageRow>('indexPages', { filters: [bySite(domain), ...extra], max }));
}

/**
 * 2026-11-05 (client report, devaicon.com): the pages the client improved and reported published (the content log's published rows at the
 * address they improved). The engine records them on its next daily run; reading them here shows "improved, waiting for Google" at once.
 * A failure is "no improvement known yet", never an error of the page.
 */
// CR23 fix round (PLAN ADDENDUM 3): with the website's page inventory, an improvement live at another address is a move only when the one
// consolidation follows it (indexImprovementsOf's site rows), the rule the engine's Index Inventory applies; the inventory unread = as before
const improvementsFor = (d: string, market = '') =>
  Promise.all([
    siteRows<ContentLogRow>('contentLog', d, { extra: [{ columnName: 'status', condition: 'eq', value: 'published' }], max: 1000 }),
    rows<SitePageRow>('pages', { filters: [bySite(d)], max: 3000 }).catch(() => null),
  ])
    .then(([logs, pages]) => indexImprovementsOf(logs, pages ? { pages, market } : null))
    .catch(() => [] as IndexImprovement[]);

/**
 * X15: the rows the Indexing page needs. Pages in Google search with nothing to do are most of a healthy website and the page never lists
 * them, so they are not read one by one: their counts come from the newest run that read the website (`indexedCounts`). Two reads: every
 * page not in search (capped), and the in-search pages missing from the sitemap. Without such a run the whole table is read as before.
 */
async function pageView(domain: string, runs: IndexRunRow[], market = '', site?: SiteIds): Promise<{ rows: IndexPageRow[]; capped: boolean; indexedCounts?: { all: number; newLane: number } }> {
  const good = runs.map(indexRunOf).sort((a, b) => (b.runAt > a.runAt ? 1 : -1)).find((r) => r.runAt && !r.failed && !r.reservation);
  const improved = improvementsFor(domain, market);
  const steps = redirectStepsOf(site);
  const seen = sightingsOf(domain);
  if (!good) {
    const [all, imp, st, sg] = await Promise.all([indexPageRows(domain), improved, steps, seen]);
    return { rows: viewOf(all, imp, sg, st), capped: all.length >= INDEX_PAGES_MAX };
  }
  const [out, flagged, imp, st, sg] = await Promise.all([
    indexPageRows(domain, [{ columnName: 'state', condition: 'neq', value: 'indexed' }]),
    indexPageRows(domain, [{ columnName: 'state', condition: 'eq', value: 'indexed' }, { columnName: 'cause', condition: 'eq', value: 'indexed_not_in_sitemap' }], INDEXED_WITH_CAUSE_MAX),
    improved,
    steps,
    seen,
  ]);
  // TR28-F H18: a page Google's results showed lately is in search; the run's in-search count did not hold it, so it is added once
  const shown = withResultsSightings(withImprovements([...out, ...flagged], imp), sg);
  return { rows: planned(shown.rows, st), capped: out.length >= INDEX_PAGES_MAX, indexedCounts: { all: good.indexed + shown.found.all, newLane: good.newIndexed + shown.found.newLane } };
}

/** TR28-F H18: the website's own results on the rank checks of the last 10 days (a failed read: none). */
const sightingsOf = (d: string) =>
  siteRows<RankHistoryRow>('rankHistory', d, { extra: [{ columnName: 'checked_at', condition: 'gte', value: new Date(Date.now() - 10 * 864e5).toISOString() }], max: 500 })
    .then((xs) => resultsSightingsOf(xs, d))
    .catch(() => []);

type SiteIds = { id?: string | null; orgId?: string | null };
type RedirectSteps = { advice: RedirectAdvice[]; done: { from: string; to: string }[] };
/**
 * TR28-F H17: the redirect advice the website's Pipeline already gives (the merge step and the broken-page steps, as stored), and the merge
 * pairs our daily check found done (redirects the website serves). Unread (no ids, a failed read): none, so the rows stay as the engine wrote
 * them apart from the copy rule of `improveStateOf`.
 */
async function redirectStepsOf(site?: SiteIds): Promise<RedirectSteps> {
  if (!site?.id || !site.orgId) return { advice: [], done: [] };
  try {
    const xs = await db
      .select({ kind: schema.siteTasks.kind, payload: schema.siteTasks.payload, lastCheck: schema.siteTasks.lastCheck })
      .from(schema.siteTasks)
      .where(and(eq(schema.siteTasks.orgId, site.orgId), eq(schema.siteTasks.siteId, site.id), inArray(schema.siteTasks.kind, ['index_merge', 'redirect']), isNull(schema.siteTasks.skippedAt)))
      .limit(50);
    const advice: RedirectAdvice[] = [];
    const done: { from: string; to: string }[] = [];
    for (const x of xs) {
      const p = (x.payload ?? {}) as Record<string, unknown>;
      if (x.kind === 'index_merge') {
        for (const q of Array.isArray(p.pairs) ? (p.pairs as Record<string, unknown>[]) : []) advice.push({ from: String(q?.from ?? ''), to: String(q?.to ?? ''), source: 'merge' });
        done.push(...mergedPairsOf({ payload: p, lastCheck: x.lastCheck ?? null }));
      } else advice.push({ from: String(p.brokenUrl ?? ''), to: String(p.redirectTo ?? ''), source: 'reclaim' });
    }
    return { advice, done };
  } catch {
    return { advice: [], done: [] };
  }
}
/** TR28-F H17: the one redirect plan of the website over its index rows (`redirectPlan`, `withRedirectPlan`). */
export function indexRedirectPlan(rows: readonly IndexPageRow[], st: RedirectSteps): RedirectPlan {
  return redirectPlan([...st.advice, ...indexMovedAdviceOf(rows)], servedRedirectsOf({ index: rows, done: st.done }));
}
const planned = (rows: IndexPageRow[], st: RedirectSteps): IndexPageRow[] => withRedirectPlan(rows, indexRedirectPlan(rows, st));
/** CR1201-IX: the rows as the Indexing page reads them (improvements, then Google's results lately, then the redirect plan), one view for the
 *  page, its "pages from your recommendation" panel and the recommendations. */
const viewOf = (rows: IndexPageRow[], imp: IndexImprovement[], sg: ResultsSighting[], st: RedirectSteps): IndexPageRow[] => planned(withResultsSightings(withImprovements(rows, imp), sg).rows, st);

/** Indexing on/off and the daily checks, from the website's monitor row (empty = on, 300). */
export async function indexSettings(domain: string): Promise<{ on: boolean; dailyCap: number }> {
  return (await indexMonitor(domain)).settings;
}
/** The same row, with wave 2's sitemap switch (empty = off). */
async function indexMonitor(domain: string): Promise<{ settings: { on: boolean; dailyCap: number }; sitemapSubmit: boolean }> {
  const m = (await siteRows<MonitorsRow>('monitors', domain, { max: 5 }).catch(() => [] as MonitorsRow[]))[0];
  const cap = m?.index_daily_cap;
  return {
    settings: { on: indexWatchOn(m?.index_watch), dailyCap: cap == null || cap === '' ? INDEX_DAILY_CAP.default : clampIndexDailyCap(cap) },
    sitemapSubmit: indexSitemapSubmitOn(m?.index_sitemap_submit),
  };
}

/** wave 2 (§3.2): the pages the client said they asked Google about lately (an engine without the column answers nothing, never an error). */
const askedRows = (d: string) =>
  indexPageRows(d, [{ columnName: 'asked_google_at', condition: 'gte', value: new Date(Date.now() - INDEX_ASKED_SHOWN_DAYS * 864e5).toISOString() }], 50);

const unreadable = (settings: { on: boolean; dailyCap: number }, error: string): IndexingData => ({
  ...buildIndexingData({ rows: [], runs: [], events: [], impacts: [], settings }),
  status: 'unreadable',
  error,
});

const runsOf = (d: string) => rows<IndexRunRow>('indexRuns', { filters: [bySite(d)], sortBy: 'run_at:desc', max: 12 }).then((xs) => mine(d, xs));

/**
 * The Indexing page in one answer. The page rows and the runs decide whether the page can be shown; the Google events and the update
 * impact are extras (an unreadable events table leaves the timeline empty, never the page).
 */
/**
 * ENGINE_BUILD wave 2 contract 6: the newest "I asked Google" per page from the app's own audit log (last 45 days), so a write an
 * overlapping engine run put back is shown as not recorded (the client presses again) instead of silently vanishing.
 */
async function askedByApp(orgId: string, siteId: string): Promise<Record<string, string>> {
  const since = new Date(Date.now() - INDEX_ASKED_SHOWN_DAYS * 864e5);
  const xs = await db
    .select({ at: schema.auditEvents.at, details: schema.auditEvents.details })
    .from(schema.auditEvents)
    .where(and(eq(schema.auditEvents.orgId, orgId), eq(schema.auditEvents.action, 'indexing.asked_google'), eq(schema.auditEvents.targetId, siteId), gte(schema.auditEvents.at, since)))
    .orderBy(desc(schema.auditEvents.at))
    .limit(200);
  const out: Record<string, string> = {};
  for (const x of xs) {
    const url = String((x.details as Record<string, unknown> | null)?.url ?? '');
    if (url && !out[url]) out[url] = x.at.toISOString();
  }
  return out;
}

/**
 * CR17-C (client report 2026-11-17 Q1): "Resolved recently" reads the website's index history of the last 60 days (a page that went into
 * Google in the last 28 days needs the reading before it) and its finished indexing steps. Extras: a failure leaves the list empty.
 */
const RESOLVED_HISTORY_DAYS = 60;
const RESOLVED_HISTORY_MAX = 2000;
const recentHistory = (d: string) =>
  rows<IndexHistoryRow>('indexHistory', { filters: [bySite(d), { columnName: 'at', condition: 'gte', value: new Date(Date.now() - RESOLVED_HISTORY_DAYS * 864e5).toISOString() }], sortBy: 'at:desc', max: RESOLVED_HISTORY_MAX });
async function finishedIndexSteps(orgId: string, siteId: string): Promise<{ key: string; doneAt: string | null; notNeeded: boolean; message: string }[]> {
  const xs = await db
    .select({ key: schema.siteTasks.taskKey, doneAt: schema.siteTasks.doneAt, lastCheck: schema.siteTasks.lastCheck, skippedAt: schema.siteTasks.skippedAt })
    .from(schema.siteTasks)
    .where(and(eq(schema.siteTasks.orgId, orgId), eq(schema.siteTasks.siteId, siteId), gte(schema.siteTasks.doneAt, new Date(Date.now() - INDEX_RESOLVED_DAYS * 864e5))))
    .limit(100);
  // a done step that a later reading reopened is not finished (its last reading says not done)
  return xs
    .filter((x) => !x.skippedAt && x.key.startsWith('indexing:') && (!x.lastCheck || x.lastCheck.ok))
    .map((x) => ({ key: x.key, doneAt: x.doneAt ? x.doneAt.toISOString() : null, notNeeded: !!x.lastCheck?.notNeeded, message: x.lastCheck?.notNeeded ? String(x.lastCheck.message ?? '').slice(0, 300) : '' }));
}

export async function indexingData(site: Pick<SiteRow, 'domain'> & Partial<Pick<SiteRow, 'id' | 'orgId'>>, log: Logger = quiet): Promise<IndexingData> {
  const d = site.domain;
  const mon = await indexMonitor(d).catch(() => ({ settings: { on: true, dailyCap: INDEX_DAILY_CAP.default }, sitemapSubmit: false }));
  const settings = mon.settings;
  const runsP = runsOf(d);
  const [view, runs, events, impacts, asked, byApp, history, steps] = await Promise.allSettled([
    runsP.then((r) => pageView(d, r, (site as Partial<Pick<SiteRow, 'country'>>).country ?? '', site)),
    runsP,
    rows<GoogleEventRow>('googleEvents', { sortBy: 'started_at:desc', max: 12 }),
    rows<UpdateImpactRow>('updateImpact', { filters: [bySite(d)], sortBy: 'compared_at:desc', max: 3 }),
    askedRows(d),
    site.id && site.orgId ? askedByApp(site.orgId, site.id) : Promise.resolve({}),
    recentHistory(d),
    site.id && site.orgId ? finishedIndexSteps(site.orgId, site.id) : Promise.resolve([]),
  ]);
  if (view.status === 'rejected' || runs.status === 'rejected') {
    const err = view.status === 'rejected' ? view.reason : (runs as PromiseRejectedResult).reason;
    log.warn({ site: d, err: String((err as Error)?.message ?? err).slice(0, 200) }, 'index coverage not read');
    return unreadable(settings, 'We could not read your index check just now. Nothing is lost; try again in a few minutes.');
  }
  // the pages asked about that the page view did not read (in search now): added once each, so every figure stays the same
  const seen = new Set(view.value.rows.map((r) => String(r.url)));
  const extra = asked.status === 'fulfilled' ? asked.value.filter((r) => r.url && !seen.has(String(r.url))) : [];
  return buildIndexingData({
    rows: [...view.value.rows, ...extra],
    runs: runs.value,
    sitemapSubmit: mon.sitemapSubmit,
    askedByApp: byApp.status === 'fulfilled' ? byApp.value : undefined,
    events: events.status === 'fulfilled' ? events.value : [],
    impacts: impacts.status === 'fulfilled' ? mine(d, impacts.value) : [],
    settings,
    capped: view.value.capped,
    indexedCounts: view.value.indexedCounts,
    history: history.status === 'fulfilled' ? history.value : [],
    finishedSteps: steps.status === 'fulfilled' ? steps.value : [],
  });
}

/** One page of a group's addresses (the same reads as the page, so they are the read cache's, not a second set). */
export async function indexingPages(site: Pick<SiteRow, 'domain'> & Partial<Pick<SiteRow, 'id' | 'orgId'>>, q: Record<string, unknown>): Promise<IndexPagesPage> {
  const pick = (k: string, max = 40) => {
    const v = typeof q[k] === 'string' ? (q[k] as string) : '';
    return /^[a-z_]{1,40}$/.test(v) ? v.slice(0, max) : undefined;
  };
  const lane = pick('lane');
  const view = await pageView(site.domain, await runsOf(site.domain), (site as Partial<Pick<SiteRow, 'country'>>).country ?? '', site);
  return indexPagesPage(view.rows, {
    lane: lane === 'new' || lane === 'existing' ? lane : undefined,
    action: pick('action'),
    cause: pick('cause'),
    dropped: q.dropped === '1' || q.dropped === 'true',
    page: Number(q.page),
    pageSize: Number(q.pageSize),
  });
}

/**
 * CR1201-IX (client report 2026-12-01, devaicon.com): the Indexing page's "pages from your recommendation" panel. The card's "See the pages"
 * opens `indexing?pages=/a,/b#your-pages`; this answers, for each of those pages of the website, the one rule's verdict (in Google, redirects,
 * left out on purpose, not in Google with Google's reason and the next step, not checked yet) from the same view of the rows as the page and
 * the card. Reads every row up to INDEX_RECS_PAGES_MAX, and the asked pages by their own address when that read was capped.
 */
export async function indexingLookup(site: Pick<SiteRow, 'domain'> & Partial<Pick<SiteRow, 'id' | 'orgId' | 'country'>>, paths: readonly string[]): Promise<{ items: IndexPageVerdict[]; checkedAt: string }> {
  const d = site.domain;
  const urls = paths.slice(0, INDEX_LINK_PAGES).map((p) => `https://${cleanDomain(d)}${p.startsWith('/') ? p : `/${p}`}`);
  if (!urls.length) return { items: [], checkedAt: '' };
  const [all, imp, st, sg, runs] = await Promise.all([indexPageRows(d, [], INDEX_RECS_PAGES_MAX), improvementsFor(d, site.country ?? ''), redirectStepsOf(site), sightingsOf(d), runsOf(d).catch(() => [] as IndexRunRow[])]);
  let complete = all.length < INDEX_RECS_PAGES_MAX;
  let rowsRead = all;
  if (!complete) {
    let failed = false;
    // the website has more rows than one read: the asked pages by their own address (scheme, www and trailing slash aside)
    const pats = [...new Set(urls.flatMap((u) => { const k = indexIssueKey(u); return [`%${k}`, `%${k}/`]; }))];
    const chunks: string[][] = [];
    for (let i = 0; i < pats.length; i += 24) chunks.push(pats.slice(i, i + 24));
    const exact = await Promise.all(chunks.map((c) => rows<IndexPageRow>('indexPages', { filters: c.map((value) => ({ columnName: 'url', condition: 'ilike' as const, value })), match: 'or', max: 200 }).catch(() => ((failed = true), [] as IndexPageRow[]))));
    complete = !failed;
    const have = new Set(all.map((r) => String(r.url)));
    rowsRead = [...all, ...mine(d, exact.flat()).filter((r) => urlOnHost(String(r.url ?? ''), d) && !have.has(String(r.url)))];
  }
  const run = runs.map(indexRunOf).filter((r) => r.runAt && !r.reservation && !r.failed).sort((a, b) => (b.runAt > a.runAt ? 1 : -1))[0];
  return { items: indexPageVerdicts(viewOf(rowsRead, imp, sg, st), urls, { complete }), checkedAt: run?.runAt ?? '' };
}

/** What happened to one page over time (newest first, at most 20 changes). Only an address on the website's own host is read. */
export async function indexingHistory(site: Pick<SiteRow, 'domain'>, url: string): Promise<IndexHistoryEntry[] | null> {
  if (!url || url.length > 2000 || !/^https?:\/\//i.test(url) || !urlOnHost(url, site.domain)) return null;
  const xs = await rows<IndexHistoryRow>('indexHistory', { filters: [bySite(site.domain), { columnName: 'url', condition: 'eq', value: url }], sortBy: 'at:desc', max: 20 });
  return xs.map((h) => ({ at: String(h.at ?? ''), state: String(h.state ?? ''), cause: String(h.cause ?? ''), label: indexHistoryLabel(String(h.state ?? ''), String(h.cause ?? '')), evidence: String(h.evidence ?? ''), coverage: String(h.coverage ?? '') }));
}

/**
 * What the recommendations need (services/recommendations.ts): the newest run's counts and freeze, the pages Google read and left out
 * (one recommendation with "Improve this page" for the most important), and the pages to ask Google about. Small bounded reads with a
 * deadline (A15); the caller catches, and a late answer is "no index items".
 */
export async function indexingForRecs(site: Pick<SiteRow, 'domain'> & Partial<Pick<SiteRow, 'id' | 'orgId'>>, settle?: Promise<SettleInputs>): Promise<IndexingForRecs | null> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), RECS_DEADLINE_MS);
  });
  try {
    return await Promise.race([readForRecs(site.domain, settle, site), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function readForRecs(d: string, settleP?: Promise<SettleInputs>, site?: SiteIds): Promise<IndexingForRecs | null> {
  const [settings, runs, readOut0, ask, imp, settleIn, steps, sg, all0, inGoogle] = await Promise.all([
    indexSettings(d),
    rows<IndexRunRow>('indexRuns', { filters: [bySite(d)], sortBy: 'run_at:desc', max: 5 }).then((xs) => mine(d, xs)),
    // 2026-11-05: every page Google read and left out (an improved one waiting for Google is `wait` in the engine, or not yet recorded)
    indexPageRows(d, [{ columnName: 'cause', condition: 'eq', value: 'crawled_not_indexed' }], 50).catch(() => [] as IndexPageRow[]),
    indexPageRows(d, [{ columnName: 'ask_google', condition: 'eq', value: true }], 10).catch(() => [] as IndexPageRow[]),
    improvementsFor(d),
    // CR26 (section 207) / fix round (REVIEW_APP H1, M5): the Google facts of the pages that can still be settling, for the settle rule
    // (SP.settle). One bounded read shared with the Pipeline and the bundle (settleInputs.ts), with its own shorter deadline: late or failed =
    // no facts for this load (the 28-day floor), never a late answer here that would drop the index items
    (settleP ?? settleInputsFor(d)).catch(() => null),
    redirectStepsOf(site),
    sightingsOf(d),
    // CR1201-IX (client report 2026-12-01): the newest reading of every page NOT in Google search (bounded, the Indexing page's own read; never
    // the whole table, CR26 M5), for the one page rule of the "not in Google yet" card: a page the card names that is not among them, from a
    // complete read, is in Google or unknown to the check, and is not listed. A failed read = null (the card then drops only what the other
    // reads show done, never throws)
    indexPageRows(d, [{ columnName: 'state', condition: 'neq', value: 'indexed' }], INDEX_RECS_PAGES_MAX).catch(() => null),
    // review L6: and the pages in Google search, so a page the card names that has no row at all (not tracked by the daily check) is told apart
    // from one in Google: the first stays on the card as not checked yet, the second leaves it
    indexPageRows(d, [{ columnName: 'state', condition: 'eq', value: 'indexed' }], INDEX_RECS_PAGES_MAX).catch(() => null),
  ]);
  const settle: NonNullable<IndexingForRecs['settle']> = settleIn?.indexRows ?? [];
  // the same view of the rows as the Indexing page (results sightings, improvements, the redirect plan), so the card and the page agree
  const pages = all0 && inGoogle ? viewOf([...all0, ...inGoogle], imp, sg, steps).map(stateRowOf) : undefined;
  const statesOf = pages ? { pages, pagesComplete: all0!.length < INDEX_RECS_PAGES_MAX && inGoogle!.length < INDEX_RECS_PAGES_MAX } : {};
  // a page the client improved that Google has not read since is waiting for Google: never "Improve this page" again, never counted as
  // a page to improve (the run's cause count still holds it)
  // (and one whose improved version went live at another address is the redirect step, `indexing:merge`, not a page to improve again)
  // TR28-F H18: a page Google's results showed lately is in search: never "Improve this page" for being left out
  const readOut = withResultsSightings(readOut0, sg).rows.filter((p) => String(p.state) !== 'indexed');
  const readOutNow = withImprovements(readOut, imp);
  // TR28-F H17: a page the Pipeline's redirect step keeps (another address is redirected to it) is that step's, never "Improve this page"
  const kept = (p: IndexPageRow) => steps.advice.some((a) => a.source === 'merge' && samePageUrl(a.to, String(p.url ?? '')));
  const handled = (p: IndexPageRow) => ['waiting', 'moved'].includes(improveStateOf(p)) || kept(p);
  const waiting = readOutNow.filter(handled).length;
  const quality = readOutNow.filter((p) => !handled(p) && !['wait', 'site_fix'].includes(String(p.action)));
  // a reservation row (a run that had not finished, or crashed) is never the latest reading
  const all = runs.map(indexRunOf).filter((r) => r.runAt && !r.reservation).sort((a, b) => (b.runAt > a.runAt ? 1 : -1));
  // A11: the freeze is the engine's newest run's flag; the counts are the newest run that read the website (A4)
  const latest = all[0];
  const run = all.find((r) => !r.failed);
  const freeze = latest?.freeze ? { on: true, reason: latest.freezeReason } : { on: false, reason: '' };
  if (!run) return { on: settings.on, runAt: null, freeze, siteFix: [], other: [], quality: [], askGoogle: [], settle, ...statesOf };
  const count = (c: IndexCause) => Math.max(0, Math.round(run.byCause[c] ?? 0));
  // wave 2 (DESIGN_WAVE2 §3.2): pages that need a link are the `indexing:links` step's recommendation (the cause counts also hold pages the
  // website already links to, which wait for Google with nothing to do)
  const other: IndexingForRecs['other'] = [
    { action: 'duplicate' as const, cause: 'google_chose_other' as const, total: count('google_chose_other') },
    { action: 'duplicate' as const, cause: 'duplicate_no_canonical' as const, total: count('duplicate_no_canonical') },
    { action: 'quality' as const, cause: 'crawled_not_indexed' as const, total: Math.max(count('crawled_not_indexed') - waiting, quality.length) },
  ].filter((x) => x.total > 0);
  const byImpr = (a: IndexPageRow, b: IndexPageRow) => (Number(b.impressions_28d) || 0) - (Number(a.impressions_28d) || 0) || (Number(b.clicks_28d) || 0) - (Number(a.clicks_28d) || 0);
  return {
    on: settings.on,
    runAt: run.runAt,
    freeze,
    siteFix: [],
    // REVIEW_APP H1: on every branch (this one was missing it, so every website with an index run got the 28-day floor alone)
    settle,
    ...statesOf,
    other,
    quality: quality
      // wave 2 (DESIGN_WAVE2 §2.4): a policy or utility page is never a page to improve
      .filter((p) => p.url && String(p.state) !== 'indexed' && !isUtilityPage(String(p.url)))
      .sort(byImpr)
      .slice(0, 3)
      .map((p) => ({ url: String(p.url), title: String(p.title ?? '').slice(0, 200), impressions28d: Number(p.impressions_28d) || 0 })),
    // FIX_CONTRACT (X8): at most 5, never a page left out on purpose, never a rewrite candidate while an update rolls out
    askGoogle: withResultsSightings(ask, sg).rows
      .map(indexPageOf)
      // wave 2: a page the client asked about in the last 14 days is waiting for Google, not asked for again
      // CR1201-IX: only a page the one rule has out of Google (never one that is in Google, redirects or is left out on purpose)
      .filter((p) => p.askGoogle && indexPageStatusOf(p) === 'not_in_google' && !(freeze.on && p.action === 'quality') && !askedLately(p))
      .sort((a, b) => b.impressions28d - a.impressions28d || a.url.localeCompare(b.url))
      .slice(0, 5)
      .map((p) => ({ url: p.url, title: p.title })),
  };
}

const askedLately = (p: IndexPage, now = Date.now()) => !!p.askedGoogleAt && now - Date.parse(p.askedGoogleAt) < INDEX_ASK_QUIET_DAYS * 864e5 && !(p.googleReadAfterAskAt >= p.askedGoogleAt);

/**
 * wave 2 (DESIGN_WAVE2 §3.2): "I asked Google" for one page. Members and above, verified websites only; the page must be a page of this
 * website the daily index check knows. Writes `asked_google_at` on that page's row of the engine's table (the same Data Table write the app
 * uses for the engine's other tables), which makes the engine read Google's view of the page again within two days. Written to the audit log.
 * A second click within a day keeps the first time. Nothing is sent to Google: the client asked in Search Console themselves.
 */
export async function markAskedGoogle(a: SiteAccess, req: FastifyRequest, body: unknown): Promise<{ page: IndexPage }> {
  const d = a.site.domain;
  const url = String((body as Record<string, unknown> | null)?.url ?? '').trim();
  if (!url || url.length > 2000 || !/^https?:\/\//i.test(url) || !urlOnHost(url, d)) throw notFound('That address is not a page of this website');
  let found: IndexPageRow[];
  try {
    found = mine(d, await rows<IndexPageRow>('indexPages', { filters: [bySite(d), { columnName: 'url', condition: 'eq', value: url }], max: 1, fresh: true }));
  } catch {
    throw new HttpError(503, 'We could not reach your index check just now, so nothing was saved. Try again in a few minutes.', 'engine_unreachable');
  }
  const row = found[0];
  if (!row) throw notFound('The daily index check does not know this page yet.');
  const page = indexPageOf(row);
  if (page.state === 'indexed') throw new HttpError(409, 'This page is in Google search already, so there is nothing to ask.', 'already_in_search');
  const now = new Date();
  const recent = !!page.askedGoogleAt && now.getTime() - Date.parse(page.askedGoogleAt) < 864e5 && !(page.googleReadAfterAskAt >= page.askedGoogleAt);
  const at = recent ? page.askedGoogleAt : now.toISOString();
  if (!recent) {
    let ok = false;
    try {
      ok = await updateRows('indexPages', [bySite(d), { columnName: 'url', condition: 'eq', value: url }], { asked_google_at: at });
    } catch {
      ok = false;
    }
    // the engine's table without the column (an engine from before wave 2) or n8n not answering: nothing was saved, and the person is told
    if (!ok) throw new HttpError(503, 'We could not save it just now, so nothing changed. Try again in a few minutes.', 'engine_not_saved');
    await audit(req, a.org.id, { action: 'indexing.asked_google', target: { type: 'site', id: a.site.id, label: d }, details: { url: url.slice(0, 500) } });
  }
  return { page: indexPageOf({ ...row, asked_google_at: at }) };
}

/**
 * wave 3 (DESIGN_WAVE3 §3.4): the client's own mark on one page ({ url, type: 'important' | 'utility' | '' }). Members and above, verified
 * websites only, a page of this website the daily index check knows. Writes ONLY `type_override` on that page's row (the same Data Table write
 * as "I asked Google"); the engine reads it and keeps it, and files the page again on its next run. Until then the page shows the new state
 * from the row itself (`indexPageOf`). A page in search cannot be marked as fine to leave out (nothing to leave out). Written to the audit log;
 * the same mark twice writes nothing.
 */
export async function markPageType(a: SiteAccess, req: FastifyRequest, body: unknown): Promise<{ page: IndexPage }> {
  const d = a.site.domain;
  const b = (body as Record<string, unknown> | null) ?? {};
  const url = String(b.url ?? '').trim();
  const type = b.type == null ? '' : b.type;
  if (!isIndexPageType(type)) throw new HttpError(400, 'Choose important, fine to leave out, or undo.', 'bad_type');
  if (!url || url.length > 2000 || !/^https?:\/\//i.test(url) || !urlOnHost(url, d)) throw notFound('That address is not a page of this website');
  let found: IndexPageRow[];
  try {
    found = mine(d, await rows<IndexPageRow>('indexPages', { filters: [bySite(d), { columnName: 'url', condition: 'eq', value: url }], max: 1, fresh: true }));
  } catch {
    throw new HttpError(503, 'We could not reach your index check just now, so nothing was saved. Try again in a few minutes.', 'engine_unreachable');
  }
  const row = found[0];
  if (!row) throw notFound('The daily index check does not know this page yet.');
  if (type === 'utility' && String(row.state ?? '') === 'indexed') throw new HttpError(409, 'This page is in Google search, so there is nothing to leave out.', 'already_in_search');
  const had = String(row.type_override ?? '').trim().toLowerCase();
  if (had !== type) {
    let ok = false;
    try {
      ok = await updateRows('indexPages', [bySite(d), { columnName: 'url', condition: 'eq', value: url }], { type_override: type });
    } catch {
      ok = false;
    }
    // an engine table without the column (an engine from before wave 3) or n8n not answering: nothing was saved, and the person is told
    if (!ok) throw new HttpError(503, 'We could not save it just now, so nothing changed. Try again in a few minutes.', 'engine_not_saved');
    await audit(req, a.org.id, { action: 'indexing.page_type', target: { type: 'site', id: a.site.id, label: d }, details: { url: url.slice(0, 500), type, was: had } });
  }
  return { page: indexPageOf({ ...row, type_override: type }) };
}

/** The cause a task key names, for the recommendations (re-exported for one import). */
export const causeOfTaskKey = (key: string): IndexSiteFixCause | null => indexingCauseOfKey(key);

/** LT-TR-F2 (launch test 2026-12-01): every page of the website as Index coverage reads it today, a page Google's results showed lately in
 *  search (withResultsSightings, the H18 rule), for screens that check a stored report's lines against it. A failed read: none. */
export async function indexPagesNow(domain: string): Promise<IndexPageRow[]> {
  const [all, sg] = await Promise.all([indexPageRows(domain).catch(() => [] as IndexPageRow[]), sightingsOf(domain)]);
  return withResultsSightings(all, sg).rows;
}
