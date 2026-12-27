import { and, desc, eq, getTableColumns, inArray, isNull, or, sql } from 'drizzle-orm';
import {
  CLICK_RATE,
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
  type SnippetContext,
  type SnippetStatus,
  type TestInput,
  type TestResult,
} from '@seo/shared';
import { config } from '../config';
import { db, schema } from '../db';
import { HttpError } from '../lib/errors';
import type { ClickPageRow, SiteRow, SnippetChangeRow } from '../db/schema';
import { settingsRow } from './admin/settings';
import { dayPlus, pacificDay, sameText, type PageFigures, type ReadingSummary } from './clickReading';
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
/** `unread`: what holds a page could not be read, so "no hold" is not known. Whoever acts or pays must stop then */
export type Holds = Hold & { unread: boolean };
/** Why nothing may be started on a page now, one answer for the reading, the tab, Recommendations and Needs you; null = free. */
export async function holdsFor(site: SiteRow, now = Date.now()): Promise<Holds> {
  const domain = cleanDomain(site.domain);
  let unread = false;
  const rank = rankHeldFor(site, { strict: true }).catch(() => {
    unread = true;
    return null;
  });
  const [held, src, pages] = await Promise.all([rank, settleInputsFor(domain), settlePages(domain)]);
  if (!src.logs) unread = true;
  const consolidation = settleConsolidation({ domain, market: site.country, pages, logs: src.logs, ladders: src.ladders, indexRows: src.indexRows });
  const hold: Hold = (url, search) => {
    if (rankSuppressed(held, { url, keyword: search })) return 'We are looking after this page because its place in Google fell. Its title stays as it is until that is settled.';
    if (!src.logs) return null;
    const st = SP.settle(url, { logs: src.logs, ladders: src.ladders, index_rows: src.indexRows ?? [], now, consolidation });
    if (st.needs_fix) return 'Google cannot use this page right now. Fix that first: see Indexing.';
    if (!st.settling) return null;
    if (st.waiting) return 'A new version of this page is written and waits to be published. Publish it first.';
    return `Google is still reading the last change to this page. Wait until ${readableDate(st.until)}.`;
  };
  return Object.assign(hold, { unread });
}
/** For a step that changes a page or costs credits: 503 while we cannot tell whether the page is held. */
export async function holdsToAct(site: SiteRow): Promise<Holds> {
  const h = await holdsFor(site);
  if (h.unread) throw new HttpError(503, 'We could not check this page just now. Nothing was changed or charged. Please try again in a minute.', 'holds_unread');
  return h;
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
  /** the days that were compared */
  windows?: { before: { start: string; end: string }; after: { start: string; end: string } };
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
/** what a text is checked against, stored with its options: the page and facts of that day */
export const contextOf = (c: Pick<SnippetChangeRow, 'context'>): Omit<SnippetContext, 'current'> => {
  const x = c.context as Partial<SnippetContext>;
  return { pageText: x.pageText ?? '', facts: x.facts ?? '', brandNames: x.brandNames ?? [], otherTitles: x.otherTitles ?? [], mainSearch: x.mainSearch ?? '', clickedSearches: x.clickedSearches ?? [] };
};
export function changeView(c: SnippetChangeRow, names: ReadonlyMap<string, string> = new Map(), canApprove = false): SnippetChangeView {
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
    check: canApprove && c.status === 'proposed' ? contextOf(c) : null,
  };
}
export async function approverNames(rows: readonly Pick<SnippetChangeRow, 'approvedBy'>[]): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((r) => r.approvedBy).filter((x): x is string => !!x))];
  if (!ids.length) return new Map();
  return new Map((await db.select({ id: schema.users.id, name: schema.users.name, email: schema.users.email }).from(schema.users).where(inArray(schema.users.id, ids))).map((u) => [u.id, u.name.trim() || u.email]));
}

/** Waiting for the person first: a decision, a text to publish or an earlier text to put back is never below a page that only could be better. */
const waitsForPerson = (p: ClickPage) => (['undo', 'approve', 'publish'] as (ClickStage | null)[]).includes(clickStage(p));

/** The pages that ask for something, or have a change under way. The one list everything counts from. `changes`: newest first. */
export function buildPages(pages: readonly ClickPageRow[], changes: readonly SnippetChangeRow[], hold: Hold, o: { names?: ReadonlyMap<string, string>; canApprove?: boolean; now?: number } = {}): ClickPage[] {
  // the open change of a page, else its newest one when that failed (so the page says why)
  const of = new Map<string, SnippetChangeRow>();
  for (const c of changes) if (!of.has(c.urlKey) || isOpen(c)) of.set(c.urlKey, c);
  // a page whose text changed lately is read by Google first, whoever ended the change
  const now = o.now ?? Date.now();
  // the newest change that reached the page, when people clicked less after it (a clean test), it was not itself the way back, nobody decided
  // about the earlier text since, and the page does not have it again already
  const reached = new Map<string, SnippetChangeRow>();
  for (const c of changes) if (c.liveAt && !reached.has(c.urlKey)) reached.set(c.urlKey, c);
  const decided = new Set(changes.map((c) => c.restoresId));
  const wentDown = (key: string, title: string) => {
    const c = reached.get(key);
    const r = c?.status === 'done' && !c.restoresId && !decided.has(c.id) ? testOf(c)?.result : null;
    if (r?.verdict !== 'down' || !r.clean) return null;
    const back = !sameText(c!.before.title, c!.chosen?.title ?? '') && sameText(title, c!.before.title);
    return back ? null : c!.id;
  };
  const fresh = new Map<string, number>();
  for (const c of changes) if (c.liveAt && !isOpen(c)) fresh.set(c.urlKey, Math.max(fresh.get(c.urlKey) ?? 0, c.liveAt.getTime() + CLICK_RATE.test.days * 864e5));
  const settling = (key: string) => {
    const until = fresh.get(key) ?? 0;
    return until > now ? `The title of this page changed lately. Wait until ${readableDate(new Date(until).toISOString())} before you change it again.` : null;
  };
  return pages
    .map((p): ClickPage => {
      const c = of.get(p.urlKey);
      const open = !!c && isOpen(c);
      const f = p.figures as unknown as PageFigures;
      return {
        // a page with a title change under way is about that change, whatever the last reading made of it
        id: p.id, url: p.url, state: p.state as ClickPage['state'], kind: open ? 'snippet' : (p.kind as ClickPage['kind']), ...f, cause: p.cause as ClickPage['cause'], evidence: p.evidence,
        hold: hold(p.url, f.mainSearch) ?? (open ? null : settling(p.urlKey)), change: c && (open || c.status === 'failed') ? changeView(c, o.names, o.canApprove) : null,
        wentDown: open ? null : wentDown(p.urlKey, f.title),
      };
    })
    .sort((a, b) => Number(waitsForPerson(b)) - Number(waitsForPerson(a)) || b.clicksToWin - a.clicksToWin);
}
/** The website's rows: pages still open (or with a change under way) and its changes, newest first. */
export async function clickRows(site: Pick<SiteRow, 'id' | 'orgId'>): Promise<{ pages: ClickPageRow[]; changes: SnippetChangeRow[] }> {
  const C = schema.snippetChanges;
  const P = schema.clickPages;
  // the stored page text is needed for options that wait for a decision only, and it is long
  const { context: _long, ...light } = getTableColumns(C);
  const context = sql<SnippetChangeRow['context']>`case when ${C.status} = 'proposed' then ${C.context} else '{}'::jsonb end`;
  const changes = await db.select({ ...light, context }).from(C).where(and(eq(C.orgId, site.orgId), eq(C.siteId, site.id))).orderBy(desc(C.createdAt)).limit(1000);
  const open = changes.filter(isOpen).map((c) => c.urlKey);
  const pages = await db.select().from(P).where(and(eq(P.orgId, site.orgId), eq(P.siteId, site.id), open.length ? or(isNull(P.closedAt), inArray(P.urlKey, open)) : isNull(P.closedAt)));
  return { pages, changes };
}

export interface ClickAction {
  stage: ClickStage;
  page: ClickPage;
}
export interface ClickWork {
  pages: ClickPage[];
  /** what the website asks of the person now: the tab, Recommendations, Needs you and the weekly digest all count these */
  actions: ClickAction[];
}
/** Null unless the website is on: nothing is read then. */
export async function clickWork(site: SiteRow): Promise<ClickWork | null> {
  if (clickRateModeOf(site) !== 'on' || !site.verifiedAt) return null;
  const { pages: rows, changes } = await clickRows(site);
  if (!rows.length) return { pages: [], actions: [] };
  const pages = buildPages(rows, changes, await holdsFor(site));
  return { pages, actions: pages.flatMap((page) => { const stage = clickStage(page); return stage ? [{ stage, page }] : []; }) };
}

export const optionsQuote = async () => {
  const usd = keyCost('snippet_options');
  return { usd, credits: quoteOf(usd, await settingsRow()) };
};

/** The joint answer counts a page once (its newest new title), and never the return to an earlier text. `done`: newest first. */
const newTitles = (done: readonly SnippetChangeRow[]) => {
  const seen = new Set<string>();
  return done.filter((c) => !c.restoresId && !seen.has(c.urlKey) && !!seen.add(c.urlKey));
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
    mode: site.clickRateMode as ClicksData['mode'],
    // a website that had access and lost it is told so, not asked to connect for the first time
    empty: s ? (s.noData ? 'no_data' : '') : !config.serviceAccount.enabled || error === 'not_connected' ? (site.gscReadable ? 'expired' : 'not_connected') : 'first_reading',
    period: s ? { start: s.start, end: s.end } : null,
    previous: s?.previous ?? null,
    fetchedAt: s?.fetchedAt ?? null,
    stale: !!s && !!error,
    accessLost: !!s && error === 'not_connected',
    change: s?.change ?? null,
    hiddenShare: s?.hiddenShare ?? null,
    deepShare: s?.deepShare ?? null,
    notWinnable: { prompts: s?.prompts ?? 0, otherBrand: s?.otherBrand ?? 0, aiAnswers: s?.aiAnswers ?? null },
    pages: buildPages(pages, changes, hold, { names, canApprove: o.canApprove }),
    finished: done.slice(0, 30).map((c) => changeView(c, names)),
    together: judgeTogether(newTitles(done).flatMap((c) => testOf(c)?.input ?? []), s?.dispersion),
    optionsCredits: quote.credits,
    canApprove: o.canApprove,
  };
}
