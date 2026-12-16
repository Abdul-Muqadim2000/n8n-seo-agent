// KI A1 (2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md §7, fixes/A1_ROUTES.md): the keyword-intelligence reads and writes of the app.
//
// The engine's four KI tables are keyed by domain, like every dashboard table, so the isolation is the route's: the website belongs to the company
// (siteAccess) and the company proved it owns the domain (requireVerified). Every read below filters by that domain in the request to n8n AND
// again on the rows that come back (a row of another domain is never mapped). The website's switch (seo_monitors.ki_mode) and the kill switch
// (seo_cache ki:kill, a read error = on) decide whether anything is shown at all; when not, the routes answer 404 as for an unknown website.
//
// Performance (owner's rule, 2026-11-08): one read of each table per website per minute (services/ki.ts kiCache, emptied by a KI callback,
// a status change and the mode switch), mapped once into the views of shared/src/ki-api.ts; filters, sort and paging run on the mapped rows.

import {
  AI_PANEL_LIMITS,
  aiPanelSize,
  isClientRole,
  KI_APPROVE_MAX,
  CLOSE_TO_PAGE_ONE_TEXT,
  closeToPageOneLine,
  kiGateWords,
  kiSourceWords,
  kiBrandTokens,
  kiCompetitorOrder,
  kiCompetitorView,
  kiCsvLine,
  kiFacetsOf,
  kiByServiceOf,
  kiGapTypesIndex,
  kiGapView,
  kiKeywordComparator,
  kiKeywordMatches,
  kiKeywordView,
  kiMaxCompetitorsOf,
  kiModeOf,
  kiPage,
  kiPlanRunId,
  kiPlanForClient,
  kiQuestionText,
  kiQuickWin,
  kiRunView,
  kiSummaryOf,
  KI_ROW_CURRENT,
  kiVisible,
  n8nSiteId,
  normKeyword,
  roleAtLeast,
  type AiPromptRow,
  type KiCompetitorRow,
  type KiCompetitorsResponse,
  type KiCompetitorView,
  type KiCompUserStatus,
  type KiGapRow,
  type KiGapStatus,
  type KiGapsResponse,
  type KiGapView,
  type KiKeywordQuery,
  type KiKeywordRow,
  type KiKeywordsResponse,
  type KiKeywordView,
  type KiMode,
  type KiOverview,
  type KiQuestionsApproveResult,
  type KiRunRow,
  type KiRunView,
  type KiStage,
  type MonitorsRow,
  type NeedsYouItem,
  type Recommendation,
  type Role,
  type RunInput,
  type ScoreInput,
  competitorList,
  splitList,
} from '@seo/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import { isPlatformAdmin } from '../auth/access';
import { db, schema } from '../db';
import type { SiteRow, UserRow } from '../db/schema';
import { HttpError, notFound } from '../lib/errors';
import { invalidateSite, rows, siteAdmin, siteRows } from '../n8n/client';
import { settingsRow } from './admin/settings';
import { quoteCredits } from './billing';
import { invalidateKi, KI_CACHE_MS, kiCache, kiKillSwitch } from './ki';

export { kiKillSwitch };
import { estimateCost } from './runs';
import { kiChangesFor, kiRefreshView } from './kiRefresh';

/** How many rows of each table one read takes at most (a website can hold thousands of keywords). */
export const KI_READ_MAX = { competitors: 2000, keywords: 20000, gaps: 5000, runs: 40 } as const;

// ---------------------------------------------------------------------------------------------------------------------------
// the switch: who sees what
// ---------------------------------------------------------------------------------------------------------------------------

export interface KiState {
  /** the stored mode */
  mode: KiMode;
  killed: boolean;
  admin: boolean;
  visible: boolean;
  maxCompetitors: number;
  monitors: MonitorsRow | null;
}

/** The website's KI state for this person. 502 when the engine's settings cannot be read (nothing is shown or started). */
export async function kiState(site: Pick<SiteRow, 'domain'>, user: UserRow | null): Promise<KiState> {
  const mons = await siteRows<MonitorsRow>('monitors', site.domain, { max: 5 }).catch(() => null);
  if (!mons) throw new HttpError(502, 'The SEO engine could not be read right now. Please try again in a minute.', 'engine_unreachable');
  const row = mons.find((m) => String(m.domain ?? '').toLowerCase() === site.domain.toLowerCase()) ?? null;
  const mode = kiModeOf(row?.ki_mode);
  const admin = isPlatformAdmin(user);
  // the kill switch only matters where something could be shown: an Off website reads nothing more (every existing page as before)
  const killed = mode === 'off' ? false : await kiKillSwitch();
  return { mode, killed, admin, visible: !killed && kiVisible(mode, admin), maxCompetitors: kiMaxCompetitorsOf(row?.ki_max_competitors), monitors: row };
}

/** The data routes: 404 (as for a website that does not exist) unless the KI pages are visible to this person. */
export function requireKiVisible(st: KiState): void {
  if (!st.visible) throw notFound('Not found');
}

// ---------------------------------------------------------------------------------------------------------------------------
// the reads (cached per website, mapped once)
// ---------------------------------------------------------------------------------------------------------------------------

export interface KiData {
  competitors: KiCompetitorView[];
  keywords: KiKeywordView[];
  gaps: KiGapView[];
  runs: KiRunView[];
  /** the raw keyword rows by kw_key, for include=serp and the question approval */
  keywordRows: Map<string, KiKeywordRow>;
}

const sameDomain = (d: string) => (r: { domain?: unknown }) => String(r?.domain ?? '').trim().toLowerCase() === d;

/**
 * FX-A (review LOGIC H9, app side; FX-L's KI_ROW_CURRENT): only CURRENT keyword and gap rows are counted or listed. The engine deletes, after a
 * keyword-research run, the rows it did not write; the app keeps, per market, only the rows of the newest keyword_research run with status
 * ok or partial that wrote rows into the table (the safety net if a delete failed). A row of a run the app does not know (older than the runs
 * read) is stale once a known run wrote the table; with no known run at all, every row is kept (nothing to compare with).
 */
export function kiCurrentRows<T extends { run_id?: unknown; market?: unknown }>(all: readonly T[], runs: readonly KiRunRow[], opts: { keepUserStatus?: boolean } = {}): T[] {
  const live = all;
  // FX-L's KI_ROW_CURRENT: the latest keyword_research run with status ok or partial (the engine also deletes the older rows)
  const delivered = [...runs]
    .filter((r) => String(r.kind) === KI_ROW_CURRENT.run_kind && (KI_ROW_CURRENT.run_status as readonly string[]).includes(String(r.status)))
    .sort((a, b) => String(b.started_at ?? '').localeCompare(String(a.started_at ?? '')));
  const runOf = new Map(delivered.map((r) => [String(r.run_id ?? ''), r]));
  const byMarket = new Map<string, T[]>();
  for (const r of live) {
    const m = String(r.market ?? '');
    byMarket.set(m, [...(byMarket.get(m) ?? []), r]);
  }
  const out: T[] = [];
  for (const [, group] of byMarket) {
    const present = new Set(group.map((r) => String(r.run_id ?? '')));
    // the newest current run that wrote rows here
    const newest = new Map<string, string>();
    for (const r of delivered) if (present.has(String(r.run_id ?? '')) && !newest.has(String(r.kind))) newest.set(String(r.kind), String(r.run_id));
    if (!newest.size) {
      out.push(...group);
      continue;
    }
    const keep = new Set(newest.values());
    const isCurrent = (r: T) => keep.has(String(r.run_id ?? '')) && runOf.has(String(r.run_id ?? ''));
    // FX-L (final round): a gap the client marked started / dismissed / done is kept by the engine across runs, so it stays visible here
    // too; one row per kind and search, the current run's first (an open row of an older run is stale)
    const userKey = (r: T) => `${String((r as { type?: unknown }).type ?? '')}|${String((r as { keyword?: unknown }).keyword ?? '').toLowerCase()}`;
    const seen = new Set<string>();
    for (const r of group) if (isCurrent(r)) { out.push(r); if (opts.keepUserStatus) seen.add(userKey(r)); }
    if (opts.keepUserStatus)
      for (const r of group) {
        const status = String((r as { status?: unknown }).status ?? 'open');
        if (isCurrent(r) || status === 'open' || !status) continue;
        if (seen.has(userKey(r))) continue;
        seen.add(userKey(r));
        out.push(r);
      }
  }
  return out;
}

export async function kiData(site: Pick<SiteRow, 'domain' | 'brandNames'>): Promise<KiData> {
  const d = site.domain.toLowerCase();
  const tokens = kiBrandTokens(d, site.brandNames ?? []);
  const key = `${d}|${tokens.join(',')}`;
  const hit = kiCache.get(key);
  if (hit && Date.now() - hit.at < KI_CACHE_MS) return hit.value as KiData;
  const [c, k, g, r] = await Promise.all([
    siteRows<KiCompetitorRow>('kiCompetitors', site.domain, { max: KI_READ_MAX.competitors }),
    siteRows<KiKeywordRow>('kiKeywords', site.domain, { max: KI_READ_MAX.keywords }),
    siteRows<KiGapRow>('kiGaps', site.domain, { max: KI_READ_MAX.gaps }),
    siteRows<KiRunRow>('kiRuns', site.domain, { sortBy: 'started_at:desc', max: KI_READ_MAX.runs }),
  ]).catch((err) => {
    throw err instanceof HttpError ? err : new HttpError(502, 'The SEO engine could not be read right now. Please try again in a minute.', 'engine_unreachable');
  });
  const own = sameDomain(d);
  const runRows = r.filter(own);
  const kRows = kiCurrentRows(k.filter(own), runRows);
  const gRows = kiCurrentRows(g.filter(own), runRows, { keepUserStatus: true });
  const value: KiData = {
    competitors: latestDecision(c.filter(own).map(kiCompetitorView).filter((x) => x.compDomain)).sort(kiCompetitorOrder),
    keywords: kRows.map((x) => kiKeywordView(x, tokens)).filter((x) => x.kwKey && x.keyword),
    gaps: gRows.map(kiGapView).filter((x) => x.gapId),
    runs: runRows.map(kiRunView).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    keywordRows: new Map(kRows.map((x) => [String(x.kw_key ?? ''), x])),
  };
  kiCache.set(key, { at: Date.now(), value });
  return value;
}

/** The market the pages show: the one asked for, else the newest run that delivered, else the commonest among the keywords; null = all. */
export function kiMarketFor(data: Pick<KiData, 'runs' | 'keywords' | 'competitors'>, asked?: string): string | null {
  if (asked) return asked;
  const run = data.runs.find((r) => (r.status === 'ok' || r.status === 'partial') && r.market);
  if (run) return run.market;
  const n = new Map<string, number>();
  for (const x of [...data.keywords, ...data.competitors]) if (x.market) n.set(x.market, (n.get(x.market) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const inMarket = (m: string | null) => <T extends { market: string }>(x: T) => !m || !x.market || x.market === m;
/**
 * FX-LINKS (review R2 L5): the competitors of one market. A market-less row is the client's own decision on a domain outside the KI set ("Not a
 * competitor" on AI visibility, "Mark as competitor" in Rankings): it is listed only when chosen (it is on the competitor list) and the market
 * has no row of that domain, and it is never counted as a competitor the research found.
 */
export function compsInMarket<T extends { market: string; compDomain: string; status: string }>(all: readonly T[], m: string | null): T[] {
  if (!m) return all.filter((x) => !!x.market || x.status === 'chosen');
  const here = new Set(all.filter((x) => x.market === m).map((x) => x.compDomain));
  return all.filter((x) => x.market === m || (!x.market && x.status === 'chosen' && !here.has(x.compDomain)));
}
/** FX-LINKS (review R2 M3): every row of a domain shows the client's latest decision on it (the engine writes every row now; older rows agree too) */
export function latestDecision<T extends { compDomain: string; market: string; status: string; statusBy: string; fetchedAt: string }>(rows: T[]): T[] {
  const latest = new Map<string, T>();
  for (const r of rows) {
    if (r.statusBy !== 'user' || !['chosen', 'watch', 'dismissed'].includes(r.status)) continue;
    const was = latest.get(r.compDomain);
    if (!was || r.fetchedAt > was.fetchedAt || (r.fetchedAt === was.fetchedAt && r.status === 'dismissed' && was.status !== 'dismissed')) latest.set(r.compDomain, r);   // same time: "not a competitor" wins (CMP.oneList)
  }
  return rows.map((r) => { const l = latest.get(r.compDomain); return l && (l.status !== r.status || r.statusBy !== 'user') ? { ...r, status: l.status, statusBy: 'user' } : r; });
}

// ---------------------------------------------------------------------------------------------------------------------------
// GET .../ki
// ---------------------------------------------------------------------------------------------------------------------------

/** The quotes of the two runs, the run path's own (estimateCost + quoteCredits): never a different number from the one the run is charged against. */
export async function kiCredits(site: Pick<SiteRow, 'domain'>): Promise<KiOverview['credits']> {
  const st = await settingsRow();
  const q = async (mode: 'competitors' | 'keyword_research') => quoteCredits(await estimateCost({ mode } as unknown as RunInput, site), st);
  const [competitors, research] = await Promise.all([q('competitors'), q('keyword_research')]);
  return { competitors, research };
}

export async function kiOverview(site: SiteRow, user: UserRow | null, role: Role, st: KiState, market?: string): Promise<KiOverview> {
  // FX-A: a Trial run is our team's check, quoted and charged 0 credits to the company (services/runs.ts createRun)
  const credits = st.mode === 'trial' ? { competitors: 0, research: 0 } : await kiCredits(site);
  const base = {
    mode: st.admin ? st.mode : st.mode === 'on' ? ('on' as const) : ('off' as const),
    visible: st.visible,
    // FX-A (UX M1): the pause is said to everyone who would see the pages (an On website, or a platform admin), so a client who used them
    // yesterday reads "paused for maintenance", not "rolling out"; a Trial website still reads as Off to a client (nothing is leaked)
    ...(st.admin || st.mode === 'on' ? { killed: st.killed } : {}),
    canSwitch: st.admin,
    canAct: st.visible && roleAtLeast(role, 'member') && !isClientRole(role),
    maxCompetitors: st.maxCompetitors,
    credits,
  };
  if (!st.visible) return { ...base, lastRuns: [], summary: null };
  const data = await kiData(site);
  const m = kiMarketFor(data, market);
  const f = inMarket(m);
  const lastRuns = [...data.runs.filter((r) => r.kind === 'competitors').slice(0, 3), ...data.runs.filter((r) => r.kind === 'keyword_research').slice(0, 3)]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const [planRows, refresh, changes] = await Promise.all([
    kiPlanFor(site.id, kiPlanRunId([...data.keywordRows.values()], data.runs, m)),
    // A3: the monthly refresh (automatic with its date, or manual) and what changed since the reading before
    kiRefreshView(site, st.monitors),
    kiChangesFor(site.id),
  ]);
  const plan = kiPlanForClient(planRows, data.keywords.filter(f), kiBrandTokens(site.domain, site.brandNames ?? []));
  return { ...base, lastRuns, summary: kiSummaryOf(m, compsInMarket(data.competitors, m), data.keywords.filter(f), data.gaps.filter(f)), ...(plan.length ? { plan } : {}), refresh, changes };
}

/**
 * TR28-K M19: the plan of the research the page shows, read from that run's report. The report is read whatever its Trial mark: this is
 * called only for a website whose research is visible to this person, and the searches of that same run are already on the page. A read
 * error leaves the plan out (the page then reads the latest report it may open, as before).
 */
export async function kiPlanFor(siteId: string, runId: string): Promise<unknown[]> {
  if (!runId) return [];
  try {
    const [r] = await db
      .select({ plan: sql<unknown>`${schema.reports.payload}->'plan'` })
      .from(schema.reports)
      .where(and(eq(schema.reports.siteId, siteId), eq(schema.reports.stage, 'ki_research'), sql`${schema.reports.payload}->>'run_id' = ${runId}`))
      .orderBy(desc(schema.reports.receivedAt))
      .limit(1);
    return Array.isArray(r?.plan) ? r.plan.slice(0, 10) : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// lists
// ---------------------------------------------------------------------------------------------------------------------------

export function kiCompetitorsOf(data: KiData, st: Pick<KiState, 'maxCompetitors'>, q: { market?: string; status?: string; class?: string }): KiCompetitorsResponse {
  const m = kiMarketFor(data, q.market);
  const all = compsInMarket(data.competitors, m);
  const items = all.filter((c) => (!q.status || c.status === q.status) && (!q.class || c.class === q.class));
  return { market: m, maxCompetitors: st.maxCompetitors, chosen: all.filter((c) => c.status === 'chosen').length, items };
}

/** The keyword rows of one query, filtered and sorted (every page and the CSV read the same list). */
export function kiKeywordList(data: KiData, q: KiKeywordQuery): { market: string | null; all: KiKeywordView[]; list: KiKeywordView[] } {
  const m = kiMarketFor(data, q.market);
  const all = data.keywords.filter(inMarket(m));
  // FX-A (review UX H2): the gap filter runs here, on every row of the market, so the total, the pager and the empty state agree
  const gapTypes = q.gapType ? kiGapTypesIndex(data.gaps.filter(inMarket(m))) : undefined;
  const list = all.filter((v) => kiKeywordMatches(v, q, gapTypes)).sort(kiKeywordComparator(q.sort));
  return { market: m, all, list };
}

export function kiKeywordsOf(data: KiData, q: KiKeywordQuery): KiKeywordsResponse {
  const { market, all, list } = kiKeywordList(data, q);
  const page = kiPage(list, q.page, q.pageSize);
  const items = q.includeSerp
    ? page.items.map((v) => {
        const raw = data.keywordRows.get(v.kwKey);
        return raw ? { ...v, top10: kiKeywordView(raw, [], true).top10 } : v;
      })
    : page.items;
  return { market, total: page.total, page: page.page, pageSize: page.pageSize, pages: page.pages, sort: q.sort, items, facets: kiFacetsOf(all), byService: kiByServiceOf(all) };
}

export function kiGapList(data: KiData, q: { market?: string; type?: string; status?: string }): { market: string | null; all: KiGapView[]; list: KiGapView[] } {
  const m = kiMarketFor(data, q.market);
  const all = data.gaps.filter(inMarket(m));
  const list = all.filter((g) => (!q.type || g.type === q.type) && (!q.status || g.status === q.status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.gapId.localeCompare(b.gapId));
  return { market: m, all, list };
}

export function kiGapsOf(data: KiData, q: { market?: string; type?: string; status?: string; page: number; pageSize: number }): KiGapsResponse {
  const { market, all, list } = kiGapList(data, q);
  const page = kiPage(list, q.page, q.pageSize);
  const byType: KiGapsResponse['byType'] = {};
  const byStatus: KiGapsResponse['byStatus'] = {};
  for (const g of all) {
    byType[g.type] = (byType[g.type] ?? 0) + 1;
    byStatus[g.status] = (byStatus[g.status] ?? 0) + 1;
  }
  return { market, total: page.total, page: page.page, pageSize: page.pageSize, pages: page.pages, items: page.items, byType, byStatus };
}

/** CSV in chunks of 500 rows (the response is streamed, never built as one string). */
export function* kiCsvChunks<T>(header: readonly string[], items: readonly T[], line: (x: T) => string, chunk = 500): Generator<string> {
  yield kiCsvLine(header);
  for (let i = 0; i < items.length; i += chunk) yield items.slice(i, i + chunk).map(line).join('');
}

// ---------------------------------------------------------------------------------------------------------------------------
// writes (through Site Admin, CONTRACTS §5)
// ---------------------------------------------------------------------------------------------------------------------------

const base = (site: Pick<SiteRow, 'domain'>, action: string) => ({ domain: site.domain, site_id: n8nSiteId(site.domain), request_id: `app-${action}-${Date.now().toString(36)}` });
const done = (site: Pick<SiteRow, 'domain'>) => {
  invalidateKi(site.domain);
  invalidateSite(site.domain);
};

const COMP_MAX_TEXT = (max: number) => `You can choose up to ${max} competitors. Move one to your watchlist or mark it as not a competitor first.`;
const hostOf = (d: unknown) => String(d ?? '').trim().toLowerCase().replace(/^www\./, '');

/**
 * CR17-F (2026-11-17): THE competitor list of a website (Site settings + the Competitors page choices - not a competitor), from the monitors
 * row and the KI set's rows (KI on or off: the engine's monitors read the same rule, CMP.oneList). `max` is not applied (the caller checks it).
 */
export function oneCompetitorList(site: Pick<SiteRow, 'domain'>, monitors: Pick<MonitorsRow, 'competitors' | 'not_competitors'> | null | undefined, kiRows: readonly (Pick<KiCompetitorView, 'compDomain' | 'status' | 'statusBy'> & Partial<Pick<KiCompetitorView, 'market' | 'fetchedAt'>>)[]): string[] {
  // FX-LINKS (review R2 M3): the market and the row's time travel with it, so the client's latest decision on a domain wins (CMP.oneList)
  return competitorList({ domain: site.domain, declared: splitList(monitors?.competitors), kiRows: kiRows.map((k) => ({ ...k, market: k.market ?? '', updatedAt: k.fetchedAt ?? '' })), notCompetitors: splitList(monitors?.not_competitors), max: 1000 }).list;
}

/**
 * A person's choice on one competitor: chosen / watch / not a competitor (or `dismissed`, the Competitors page's word for it). CR17-F: it works
 * for ANY domain, KI on or off: Site Admin ki_competitor sets the KI row when there is one and keeps seo_monitors (competitors / not_competitors)
 * in step, so the one list changes in one call. `requireKiRow` (the Competitors page's own route) keeps its 404 for a domain not in the KI set.
 * The limit counts THE one list, as the engine does.
 */
export async function setCompetitorStatus(
  site: SiteRow,
  st: KiState,
  compDomain: string,
  status: KiCompUserStatus,
  opts: { requireKiRow?: boolean } = {},
): Promise<{ ok: true; compDomain: string; status: KiCompUserStatus; chosen: number; maxCompetitors: number }> {
  const dom = hostOf(compDomain);
  if (dom === hostOf(site.domain)) throw new HttpError(400, 'This is your own website.', 'own_domain');
  const data = await kiData(site);
  // FX-LINKS (review R2 M3): a row of the KI set first (a market-less row is the client's own; the engine updates every row of the domain anyway)
  const row = data.competitors.find((c) => c.compDomain === dom && !!c.market) ?? data.competitors.find((c) => c.compDomain === dom) ?? null;
  if (opts.requireKiRow && !row) throw notFound(`${dom} is not in your competitor list.`);
  const listNow = oneCompetitorList(site, st.monitors, data.competitors);
  const others = listNow.filter((d) => d !== dom).length;
  if (status === 'chosen' && others >= st.maxCompetitors)
    throw new HttpError(409, COMP_MAX_TEXT(st.maxCompetitors), 'ki_max_competitors', undefined, { max: st.maxCompetitors });
  // the market only when the KI row has one (the engine refuses `watch` for a market the KI set does not hold the domain in)
  const r = await siteAdmin({ ...base(site, 'ki_competitor'), action: 'ki_competitor', comp_domain: dom, status, ...(row?.market ? { market: row.market } : {}) });
  done(site);
  if (!r.ok) {
    if (/max|limit|up to|at most/i.test(String(r.error ?? ''))) throw new HttpError(409, COMP_MAX_TEXT(st.maxCompetitors), 'ki_max_competitors', undefined, { max: st.maxCompetitors });
    throw new HttpError(502, r.error || 'The SEO engine could not save the change.', 'admin_failed');
  }
  if (r.affected === 0 && row) throw notFound(`${dom} is not in your competitor list.`);
  return { ok: true, compDomain: dom, status, chosen: others + (status === 'chosen' ? 1 : 0), maxCompetitors: st.maxCompetitors };
}

/**
 * CR17-F: after Site settings saved its competitor list (the one list, as shown there): a domain the KI set holds as chosen that the person took
 * off the list is set to `watch` (or it would come back through the union), and a domain the person typed in that was marked not a competitor
 * is chosen again (or the one list would leave it out). One Site Admin call each; a refusal of one is skipped. Returns what changed.
 */
/**
 * FX-LINKS (review R2 L4): Site settings shows THE one list, but only its declared part is saved as the website's own competitor list: a
 * domain the client chose on the Competitors page stays a Competitors page choice (so "Watch" there still takes it off), unless it was
 * declared in Site settings before. A domain typed in that is not chosen there is declared, as before.
 */
export async function settingsDeclaredPart(site: SiteRow, kept: readonly string[]): Promise<string[]> {
  const own = sameDomain(site.domain.toLowerCase());
  const [kiRows, mons] = await Promise.all([
    siteRows<KiCompetitorRow>('kiCompetitors', site.domain, { max: KI_READ_MAX.competitors, fresh: true }).then((x) => (Array.isArray(x) ? x.filter(own) : [])).catch(() => [] as KiCompetitorRow[]),
    siteRows<MonitorsRow>('monitors', site.domain, { max: 5, fresh: true }).then((x) => (Array.isArray(x) ? x.filter(own) : [])).catch(() => [] as MonitorsRow[]),
  ]);
  const declaredBefore = new Set(splitList(mons[0]?.competitors).map(hostOf));
  const one = competitorList({ domain: site.domain, declared: [...declaredBefore], kiRows: kiRows.map((r) => ({ compDomain: hostOf(r.comp_domain), status: String(r.status ?? ''), statusBy: String(r.status_by ?? ''), market: String(r.market ?? ''), updatedAt: String(r.updated_at ?? '') })), notCompetitors: splitList(mons[0]?.not_competitors), max: 1000 });
  const chosenThere = new Set(one.chosen.map(hostOf));
  return kept.filter((d) => { const h = hostOf(d); return !!h && (declaredBefore.has(h) || !chosenThere.has(h)); });
}

// TR28-D H8 (tester report 2026-11-28): `shown` is the list the person saw before editing. Only a chosen domain that was SHOWN and is not
// kept is demoted to watch: a save from a page whose read of the chosen ones failed (it showed the typed part alone) or from an older page
// that does not send `shown` demotes nothing (one save used to demote every Competitors page choice).
export async function syncSettingsCompetitors(site: SiteRow, kept: readonly string[], shown?: readonly string[]): Promise<{ watched: string[]; chosen: string[] }> {
  const own = sameDomain(site.domain.toLowerCase());
  const [kiRows, mons] = await Promise.all([
    siteRows<KiCompetitorRow>('kiCompetitors', site.domain, { max: KI_READ_MAX.competitors, fresh: true }).then((x) => (Array.isArray(x) ? x.filter(own) : [])).catch(() => [] as KiCompetitorRow[]),
    siteRows<MonitorsRow>('monitors', site.domain, { max: 5, fresh: true }).then((x) => (Array.isArray(x) ? x.filter(own) : [])).catch(() => [] as MonitorsRow[]),
  ]);
  const keep = new Set(kept.map(hostOf));
  // FX-LINKS (review R2 M3): what is chosen and what is off are the one list's (the client's latest decision on a domain wins)
  const one = competitorList({ domain: site.domain, declared: splitList(mons[0]?.competitors), kiRows: kiRows.map((r) => ({ compDomain: hostOf(r.comp_domain), status: String(r.status ?? ''), statusBy: String(r.status_by ?? ''), market: String(r.market ?? ''), updatedAt: String(r.updated_at ?? '') })), notCompetitors: splitList(mons[0]?.not_competitors), max: 1000 });
  const chosenKi = one.chosen;
  const off = new Set(one.removed.map(hostOf));
  const seen = new Set((shown ?? []).map(hostOf));
  const watched = chosenKi.filter((d) => d && !keep.has(d) && seen.has(d));
  const chosen = [...keep].filter((d) => d && off.has(d));
  const marketOf = (d: string) => String(kiRows.find((r) => hostOf(r.comp_domain) === d && String(r.market ?? ''))?.market ?? '');
  const out = { watched: [] as string[], chosen: [] as string[] };
  for (const [list, status] of [[watched, 'watch'], [chosen, 'chosen']] as const)
    for (const d of list) {
      const m = marketOf(d);
      const r = await siteAdmin({ ...base(site, 'ki_competitor'), action: 'ki_competitor', comp_domain: d, status, ...(m ? { market: m } : {}) });
      if (r.ok) (status === 'watch' ? out.watched : out.chosen).push(d);
    }
  if (watched.length || chosen.length) done(site);
  return out;
}

export async function setGapStatus(site: SiteRow, gapId: string, status: KiGapStatus): Promise<{ ok: true; gapId: string; status: KiGapStatus }> {
  const data = await kiData(site);
  if (!data.gaps.some((g) => g.gapId === gapId)) throw notFound('This gap is not in your list.');
  const r = await siteAdmin({ ...base(site, 'ki_gap'), action: 'ki_gap', gap_id: gapId, status });
  done(site);
  if (!r.ok) throw new HttpError(502, r.error || 'The SEO engine could not save the change.', 'admin_failed');
  if (r.affected === 0) throw notFound('This gap is not in your list.');
  return { ok: true, gapId, status };
}

/** The KI stage as the AI panel's buyer stage (aiQuestionSchema). */
const PANEL_STAGE: Record<KiStage, 'decision' | 'consideration' | 'awareness'> = { hire: 'decision', compare: 'decision', solution: 'consideration', problem: 'awareness', info: 'awareness' };

/**
 * Buyer questions into the AI question panel, as the owner's own (Site Admin `ai_prompts` add, the panel manager's path): no paid run. The
 * panel asks the owner's own questions first, so only as many are added as the panel has room for (its size minus the owner's own questions
 * already on it); the rest come back as `panel_full`. Gated rows, texts that are not questions and questions already on the panel are skipped.
 */
export async function approveQuestions(site: SiteRow, st: KiState, keys: readonly string[]): Promise<KiQuestionsApproveResult> {
  const data = await kiData(site);
  const prompts = await siteRows<AiPromptRow>('aiPrompts', site.domain, { max: AI_PANEL_LIMITS.max * 4, fresh: true }).then((r) => r.filter(sameDomain(site.domain.toLowerCase())));
  const live = prompts.filter((p) => !['off', 'refused', 'retired'].includes(String(p.status || 'active')));
  const onPanel = new Set(live.map((p) => normKeyword(String(p.prompt ?? '').replace(/\?+\s*$/, ''))));
  const own = live.filter((p) => p.source === 'custom' || p.pinned === true).length;
  const size = aiPanelSize({ siteId: st.monitors?.site_id ? String(st.monitors.site_id) : site.domain, promptsMax: st.monitors?.ai_prompts_max ?? null });
  let room = Math.max(0, size - own);
  const added: KiQuestionsApproveResult['added'] = [];
  const skipped: KiQuestionsApproveResult['skipped'] = [];
  const seen = new Set<string>();
  const add: Record<string, unknown>[] = [];
  for (const kwKey of keys.slice(0, KI_APPROVE_MAX)) {
    if (seen.has(kwKey)) { skipped.push({ kwKey, reason: 'duplicate' }); continue; }
    seen.add(kwKey);
    const v = data.keywords.find((k) => k.kwKey === kwKey);
    if (!v) { skipped.push({ kwKey, reason: 'not_found' }); continue; }
    if (v.gate === 'fail') { skipped.push({ kwKey, reason: 'gated' }); continue; }
    if (!v.question) { skipped.push({ kwKey, reason: 'not_a_question' }); continue; }
    const question = kiQuestionText(v.keyword);
    const norm = normKeyword(question.replace(/\?+\s*$/, ''));
    if (onPanel.has(norm)) { skipped.push({ kwKey, reason: 'already_on_panel' }); continue; }
    if (room <= 0) { skipped.push({ kwKey, reason: 'panel_full' }); continue; }
    room--;
    onPanel.add(norm);
    added.push({ kwKey, question });
    add.push({ prompt: question, persona: '', cluster: '', stage: v.stage ? PANEL_STAGE[v.stage] : '', market: /^[A-Z]{2}-[a-z]{2,3}$/.test(v.market) ? v.market : '', pinned: false, keyword: v.keyword.slice(0, 120) });
  }
  if (add.length) {
    const r = await siteAdmin({ ...base(site, 'ai_prompts'), action: 'ai_prompts', add, remove: [], enable: [], pin: [], unpin: [], accept: [], retire: [], edit: [] });
    invalidateSite(site.domain);
    if (!r.ok) throw new HttpError(502, r.error || 'The SEO engine could not add the questions.', 'admin_failed');
  }
  return { added, skipped, panelSize: size, ownOnPanel: own + added.length };
}

/** PATCH .../ki/mode: writes Site Admin `monitors` {ki_mode} only, then reads the stored value back. */
export async function setKiMode(site: SiteRow, mode: KiMode): Promise<{ ok: true; mode: KiMode }> {
  const r = await siteAdmin({ ...base(site, 'monitors'), action: 'monitors', monitors: { ki_mode: mode } });
  invalidateKi(site.domain);
  invalidateSite(site.domain);
  if (!r.ok) throw new HttpError(502, r.error || 'The SEO engine could not save the change.', 'admin_failed');
  const back = await siteRows<MonitorsRow>('monitors', site.domain, { max: 5, fresh: true }).catch(() => null);
  const row = back?.find((m) => String(m.domain ?? '').toLowerCase() === site.domain.toLowerCase());
  const stored = kiModeOf(row?.ki_mode);
  if (!row || stored !== mode) throw new HttpError(502, 'The SEO engine did not keep the change. Please try again in a minute.', 'admin_failed');
  return { ok: true, mode: stored };
}

// ---------------------------------------------------------------------------------------------------------------------------
// recommendations and Needs you (On websites only, never Off or Trial)
// ---------------------------------------------------------------------------------------------------------------------------

export interface KiForRecs {
  competitorsFound: number;
  confirmed: boolean;
  quickWins: number;
  market: string | null;
}

/** null unless the website is On (and the kill switch off): Trial and Off add nothing anywhere. */
export async function kiForRecs(site: SiteRow): Promise<KiForRecs | null> {
  const st = await kiState(site, null);
  if (st.mode !== 'on' || st.killed) return null;
  const data = await kiData(site);
  const m = kiMarketFor(data, undefined);
  const f = inMarket(m);
  const comps = compsInMarket(data.competitors, m).filter((c) => !!c.market).filter((c) => c.class === 'direct' || c.class === 'adjacent');
  return { competitorsFound: comps.length, confirmed: data.competitors.some((c) => c.statusBy === 'user'), quickWins: data.keywords.filter(f).filter(kiQuickWin).length, market: m };
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/**
 * `closeToPageOne`: LT-A4 (launch test 2026-12-01) the website's count of searches close to page one (shared closeToPageOneCount over its
 * Search Console rows), the Overview's figure. The quick-wins card states that count, not the keyword research table's own "Just off page
 * one" (places 8 to 20, sized by the website), so the Recommendations never say "4" beside the Overview's "13". Absent: no card.
 */
export function kiRecommendations(k: KiForRecs | null | undefined, closeToPageOne?: number): { rec: Recommendation; score?: ScoreInput }[] {
  if (!k) return [];
  const out: { rec: Recommendation; score?: ScoreInput }[] = [];
  if (!k.confirmed)
    out.push({
      rec: {
        id: 'ki:competitors',
        category: 'rankings',
        priority: 'medium',
        title: 'Choose your competitors',
        detail: k.competitorsFound
          ? `We found ${plural(k.competitorsFound, 'business', 'businesses')} that show up for the same services as you. Choose up to 5 so your keyword research compares you with the right ones.`
          : 'Find the businesses that show up for the same services as you, then choose up to 5 so your keyword research compares you with the right ones.',
        action: { label: k.competitorsFound ? 'Choose competitors' : 'Find competitors', page: 'competitors' },
      },
    });
  // LT-A4: the one "close to page one" count (shared closeToPageOne, the Overview's figure) and its one sentence; the card opens the
  // Search and traffic page, whose "Close to page one" filter lists the same rows (before: the keyword research table's count, FX-A)
  if (closeToPageOne != null && closeToPageOne > 0)
    out.push({
      rec: {
        id: 'ki:quick-wins',
        category: 'rankings',
        priority: 'high',
        title: closeToPageOneLine(closeToPageOne),
        detail: `Searches at ${CLOSE_TO_PAGE_ONE_TEXT}. A better page for each is the shortest way to more visits.`,
        action: { label: 'See them', page: 'search' },
      },
    });
  return out;
}

export function kiNeedsYou(k: KiForRecs | null | undefined, closeToPageOne?: number): NeedsYouItem[] {
  return kiRecommendations(k, closeToPageOne).map(({ rec }) => ({
    id: rec.id,
    kind: 'ki' as const,
    severity: 'info' as const,
    title: rec.title,
    detail: rec.detail,
    action: rec.action?.page ? { label: rec.action.label, page: rec.action.page } : null,
  }));
}

/** Exported for the tests: the org part of the isolation is the route's siteAccess; this is the domain part. */
export const kiOwnRow = (domain: string) => sameDomain(domain.toLowerCase());

// ---------------------------------------------------------------------------------------------------------------------------
// API v1 / MCP get_table: the four KI tables, read-only, for an On website of the key's company only (never Trial, never Off)
// ---------------------------------------------------------------------------------------------------------------------------

export const KI_V1_TABLES = { ki_competitors: 'kiCompetitors', ki_keywords: 'kiKeywords', ki_gaps: 'kiGaps', ki_runs: 'kiRuns' } as const;
export type KiV1Table = keyof typeof KI_V1_TABLES;
export const isKiV1Table = (t: unknown): t is KiV1Table => typeof t === 'string' && Object.prototype.hasOwnProperty.call(KI_V1_TABLES, t);

/**
 * FX-A (second review CONSISTENCY N1): the columns an API key gets, per table, in the engine's order. Left out on purpose: the engine's
 * gate sentence (`gate_detail`: `gate_words` carries the app's plain words instead), provider cost (`cost_dfs_usd`, `cost_claude_usd`: a
 * customer sees credits only, never provider cost) and the run's internal `config_json`. A provider name in `volume_source` is said in
 * customer words. New engine columns are never exposed by accident: only what is listed here.
 */
export const KI_V1_COLUMNS: Record<KiV1Table, readonly string[]> = {
  ki_runs: ['site_id', 'domain', 'run_id', 'request_id', 'kind', 'market', 'location_code', 'language_code', 'mode', 'rule_version', 'started_at', 'finished_at', 'status', 'reason', 'sections_json', 'counts_json'],
  ki_competitors: ['site_id', 'domain', 'market', 'comp_domain', 'class', 'class_basis', 'class_confidence', 'scored', 'score', 'score_low', 'score_high', 'serp_share', 'topic_sim', 'geo_match', 'ai_share', 'size_tag', 'seeds_seen', 'seeds_total', 'reasons_json', 'evidence_json', 'declared', 'status', 'status_by', 'first_seen', 'last_seen', 'misses', 'profile_json', 'run_id', 'updated_at'],
  ki_keywords: ['site_id', 'domain', 'market', 'keyword', 'kw_key', 'sources_json', 'source_count', 'volume', 'volume_basis', 'volume_source', 'cpc', 'kd', 'trend_json', 'gsc_impressions', 'gsc_clicks', 'gsc_position', 'gsc_page', 'intent', 'stage', 'stage_evidence_json', 'intent_confidence', 'needs_review', 'gate', 'gate_reason', 'gate_words', 'fit', 'demand', 'win', 'value', 'gap', 'score', 'score_low', 'score_high', 'low_confidence', 'verdict', 'cluster_id', 'is_head', 'cluster_size', 'cluster_demand', 'serp_read_at', 'top10_json', 'page_action', 'page_url', 'cannibal_json', 'competitors_json', 'striking', 'run_id', 'fetched_at', 'updated_at'],
  ki_gaps: ['gap_id', 'site_id', 'domain', 'market', 'type', 'keyword', 'cluster_id', 'competitor_domains_json', 'client_position', 'evidence_json', 'sample_note', 'action', 'action_target', 'credits', 'status', 'run_id', 'created_at', 'updated_at'],
};

/** One stored row as an API key may read it (the allow-list above, plain gate words, customer source words). */
export function kiV1Row(table: KiV1Table, r: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of KI_V1_COLUMNS[table]) {
    if (c === 'gate_words') out[c] = String(r.gate ?? '') === 'fail' ? kiGateWords(r.gate_detail, r.gate_reason) : '';
    else if (c === 'volume_source') out[c] = r.volume_source == null || r.volume_source === '' ? r.volume_source ?? null : kiSourceWords(r.volume_source);
    else out[c] = r[c] ?? null;
  }
  return out;
}

/**
 * One page of a KI table (JSON columns stay strings, as in the engine's table), with the company's ids beside each row. A website that is
 * not On answers exactly like an unknown table, so a key never learns that a Trial exists. FX-A (second review CONSISTENCY N2): keyword and
 * gap rows follow the pages' current-row rule (kiCurrentRows, FX-L's KI_ROW_CURRENT), so an API client never reads a row the app no longer
 * shows.
 */
export async function kiTableRowsV1(
  org: { id: string },
  site: SiteRow,
  table: KiV1Table,
  q: Record<string, unknown>,
  page: <T>(all: readonly T[], cursor: unknown, limit: unknown) => { items: T[]; nextCursor: string | null },
): Promise<{ table: string; columns: { name: string; type: string; description: string }[]; items: Record<string, unknown>[]; nextCursor: string | null }> {
  const st = await kiState(site, null);
  if (st.mode !== 'on' || st.killed) throw notFound('Unknown table: use one of rank_history, site_metrics, audit_findings, ai_visibility, backlinks, runs');
  const key = KI_V1_TABLES[table];
  const own = sameDomain(site.domain.toLowerCase());
  const raw = (await siteRows<Record<string, unknown>>(key, site.domain, { max: key === 'kiKeywords' ? KI_READ_MAX.keywords : KI_READ_MAX.gaps })).filter(own);
  const current = table === 'ki_keywords' || table === 'ki_gaps'
    ? kiCurrentRows(raw, (await siteRows<KiRunRow>('kiRuns', site.domain, { sortBy: 'started_at:desc', max: KI_READ_MAX.runs })).filter(own), { keepUserStatus: table === 'ki_gaps' })
    : raw;
  const exportedAt = new Date().toISOString();
  const all = current.map((r) => ({ company_id: org.id, website_id: site.id, website_domain: site.domain, exported_at: exportedAt, ...kiV1Row(table, r) }));
  const p = page(all, q.cursor, q.limit);
  const cols = ['company_id', 'website_id', 'website_domain', 'exported_at', ...KI_V1_COLUMNS[table]];
  return {
    table,
    columns: cols.map((name) => ({ name, type: 'STRING', description: name.endsWith('_json') ? 'JSON, as the engine stores it' : name === 'gate_words' ? 'Why the search is not for you, in plain words' : '' })),
    items: p.items,
    nextCursor: p.nextCursor,
  };
}
