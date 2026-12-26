import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import {
  cleanDomain,
  clickStage,
  judgeTogether,
  keyCost,
  rankSuppressed,
  readableDate,
  SNIPPET_OPEN,
  snippetOk,
  SP,
  type ClickPage,
  type ClickRateMode,
  type ClicksData,
  type ClickStage,
  type SnippetChangeView,
  type SnippetStatus,
  type TestInput,
  type TestResult,
} from '@seo/shared';
import { config } from '../config';
import { db, schema } from '../db';
import type { ClickPageRow, SiteRow, SnippetChangeRow } from '../db/schema';
import { settingsRow } from './admin/settings';
import { dayPlus, pacificDay, type PageFigures, type ReadingSummary } from './clickReading';
import { rankHeldFor } from './rankProtect';
import { quoteOf } from './runCredits';
import { settleConsolidation, settleInputsFor, settlePages } from './settleInputs';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md): the switch and what the app shows. The weekly reading is clickReading.ts, the title and
// description changes are snippetChanges.ts. Off (the default): nothing here is read, asked or shown.

export const clickRateModeOf = (site: Pick<SiteRow, 'clickRateMode'>): ClickRateMode => (site.clickRateMode === 'on' || site.clickRateMode === 'shadow' ? site.clickRateMode : 'off');

/** Platform admins only (the route checks). Off keeps what was read; it is only no longer read, checked or shown. */
export async function setClickRateMode(site: SiteRow, mode: ClickRateMode): Promise<{ mode: ClickRateMode }> {
  await db.update(schema.sites).set({ clickRateMode: mode }).where(and(eq(schema.sites.id, site.id), eq(schema.sites.orgId, site.orgId)));
  return { mode };
}

type Hold = (url: string, search: string) => string | null;
/** Why nothing may be started on a page now, one answer for the reading, the tab, Recommendations and Needs you; null = free. */
export async function holdsFor(site: SiteRow, now = Date.now()): Promise<Hold> {
  const domain = cleanDomain(site.domain);
  const [held, src, pages] = await Promise.all([rankHeldFor(site).catch(() => null), settleInputsFor(domain), settlePages(domain)]);
  const consolidation = settleConsolidation({ domain, market: site.country, pages, logs: src.logs, ladders: src.ladders, indexRows: src.indexRows });
  return (url, search) => {
    if (rankSuppressed(held, { url, keyword: search })) return 'We are looking after this page because its place in Google fell. Its title stays as it is until that is settled.';
    if (!src.logs) return null;
    const st = SP.settle(url, { logs: src.logs, ladders: src.ladders, index_rows: src.indexRows ?? [], now, consolidation });
    if (st.needs_fix) return 'Google cannot use this page right now. Fix that first: see Indexing.';
    if (!st.settling) return null;
    if (st.waiting) return 'A new version of this page is written and waits to be published. Publish it first.';
    return `Google is still reading the last change to this page. Wait until ${readableDate(st.until)}.`;
  };
}

/** what the proof of a change stores (snippet_changes.test): its days, its inputs and its answer, written once */
export interface StoredTest {
  days: number;
  /** the last day the page certainly had its earlier text */
  beforeTo: string;
  /** extended once to the longer period, because the page has few clicks (never because the result looks close) */
  extended?: boolean;
  /** the live page stopped showing the approved title while the proof ran */
  textLeftAt?: string;
  input?: TestInput;
  result?: TestResult;
}
export const testOf = (c: Pick<SnippetChangeRow, 'test'>): StoredTest | null => (c.test as unknown as StoredTest | null) ?? null;
/** Google's figures are final after about three days */
export const FINAL_AFTER = 3;
/** the proof's "after" days: from the day after Google read the page */
export const afterDays = (c: Pick<SnippetChangeRow, 'testFrom' | 'test'>) => {
  const start = dayPlus(pacificDay(c.testFrom!.getTime()), 1);
  return { start, end: dayPlus(start, testOf(c)!.days - 1) };
};

const isOpen = (c: Pick<SnippetChangeRow, 'status'>) => SNIPPET_OPEN.includes(c.status as SnippetStatus);
const iso = (d: Date | null) => d?.toISOString() ?? null;
export function changeView(c: SnippetChangeRow, names: ReadonlyMap<string, string> = new Map()): SnippetChangeView {
  const t = testOf(c);
  return {
    id: c.id,
    url: c.url,
    status: c.status as SnippetStatus,
    before: c.before,
    options: c.options.filter((o) => snippetOk(o.issues)),
    chosen: c.chosen ?? null,
    approvedAt: iso(c.approvedAt),
    approvedBy: c.approvedBy ? (names.get(c.approvedBy) ?? null) : null,
    liveAt: iso(c.liveAt),
    lastCheck: c.lastCheck ?? null,
    crawledAt: iso(c.crawledAt),
    resultFrom: c.testFrom && t ? dayPlus(afterDays(c).end, FINAL_AFTER) : null,
    result: t?.result && t.input ? { ...t.result, days: t.days, before: { clicks: t.input.before.clicks }, after: { clicks: t.input.after.clicks } } : null,
    restoresId: c.restoresId,
    error: c.error,
    createdAt: c.createdAt.toISOString(),
  };
}
export async function approverNames(rows: readonly Pick<SnippetChangeRow, 'approvedBy'>[]): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((r) => r.approvedBy).filter((x): x is string => !!x))];
  if (!ids.length) return new Map();
  return new Map((await db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(inArray(schema.users.id, ids))).map((u) => [u.id, u.name]));
}

/** The pages that ask for something, or have a change under way. The one list everything counts from. `changes`: newest first. */
export function buildPages(pages: readonly ClickPageRow[], changes: readonly SnippetChangeRow[], hold: Hold, names?: ReadonlyMap<string, string>): ClickPage[] {
  // the open change of a page, else its newest one when that failed (so the page says why)
  const of = new Map<string, SnippetChangeRow>();
  for (const c of changes) if (!of.has(c.urlKey) || isOpen(c)) of.set(c.urlKey, c);
  return pages
    .map((p): ClickPage => {
      const c = of.get(p.urlKey);
      const f = p.figures as unknown as PageFigures;
      return {
        id: p.id, url: p.url, state: p.state as ClickPage['state'], kind: p.kind as ClickPage['kind'], ...f, cause: p.cause as ClickPage['cause'], evidence: p.evidence,
        hold: hold(p.url, f.mainSearch), change: c && (c.status === 'failed' || isOpen(c)) ? changeView(c, names) : null,
      };
    })
    .sort((a, b) => b.clicksToWin - a.clicksToWin);
}
/** The website's rows: pages still open (or with a change under way) and its changes, newest first. */
export async function clickRows(site: Pick<SiteRow, 'id' | 'orgId'>): Promise<{ pages: ClickPageRow[]; changes: SnippetChangeRow[] }> {
  const C = schema.snippetChanges;
  const P = schema.clickPages;
  const changes = await db.select().from(C).where(and(eq(C.orgId, site.orgId), eq(C.siteId, site.id))).orderBy(desc(C.createdAt)).limit(300);
  const open = changes.filter(isOpen).map((c) => c.urlKey);
  const pages = await db.select().from(P).where(and(eq(P.orgId, site.orgId), eq(P.siteId, site.id), open.length ? or(isNull(P.closedAt), inArray(P.urlKey, open)) : isNull(P.closedAt)));
  return { pages, changes };
}

export interface ClickAction {
  stage: ClickStage;
  page: ClickPage;
}
/** What the website asks of the person now: null unless the website is on. The tab, Recommendations and Needs you all count these. */
export async function clickActions(site: SiteRow): Promise<ClickAction[] | null> {
  if (clickRateModeOf(site) !== 'on') return null;
  const { pages, changes } = await clickRows(site);
  if (!pages.length) return [];
  return buildPages(pages, changes, await holdsFor(site)).flatMap((page) => {
    const stage = clickStage(page);
    return stage ? [{ stage, page }] : [];
  });
}

export const optionsQuote = async () => {
  const usd = keyCost('snippet_options');
  return { usd, credits: quoteOf(usd, await settingsRow()) };
};

/** GET /data/clicks. The caller decided that this reader may see it (on, or shadow for our team). */
export async function clicksData(site: SiteRow, o: { canApprove: boolean }): Promise<ClicksData> {
  const R = schema.clickReadings;
  const [[last], { pages, changes }, quote] = await Promise.all([
    db.select().from(R).where(and(eq(R.orgId, site.orgId), eq(R.siteId, site.id))).orderBy(desc(R.periodEnd)).limit(1),
    clickRows(site),
    optionsQuote(),
  ]);
  const s = last ? (last.summary as unknown as ReadingSummary) : null;
  const error = site.clickRateTry?.error ?? '';
  const [hold, names] = await Promise.all([pages.length ? holdsFor(site) : Promise.resolve<Hold>(() => null), approverNames(changes)]);
  const done = changes.filter((c) => c.status === 'done');
  return {
    mode: clickRateModeOf(site),
    // a website that had access and lost it is told so, not asked to connect for the first time
    empty: s ? (s.noData ? 'no_data' : '') : !config.serviceAccount.enabled || error === 'not_connected' ? (site.gscReadable ? 'expired' : 'not_connected') : 'first_reading',
    period: s ? { start: s.start, end: s.end } : null,
    previous: s?.previous ?? null,
    fetchedAt: s?.fetchedAt ?? null,
    stale: !!s && !!error,
    change: s?.change ?? null,
    hiddenShare: s?.hiddenShare ?? null,
    deepShare: s?.deepShare ?? null,
    notWinnable: { prompts: s?.prompts ?? 0, otherBrand: s?.otherBrand ?? 0, aiAnswers: s?.aiAnswers ?? null },
    pages: buildPages(pages, changes, hold, names),
    finished: done.slice(0, 30).map((c) => changeView(c, names)),
    together: judgeTogether(done.flatMap((c) => testOf(c)?.input ?? []), s?.dispersion),
    optionsCredits: quote.credits,
    canApprove: o.canApprove,
  };
}
