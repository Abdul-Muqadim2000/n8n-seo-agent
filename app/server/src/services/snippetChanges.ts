import { randomUUID } from 'node:crypto';
import { and, eq, inArray, lt } from 'drizzle-orm';
import type { FastifyBaseLogger, FastifyRequest } from 'fastify';
import {
  checkSnippet,
  cleanDomain,
  n8nSiteId,
  pageKey,
  SNIPPET_OPEN,
  snippetOk,
  type ClickPage,
  type FactAnswer,
  type SnippetContext,
  type SnippetOption,
} from '@seo/shared';
import { requireVerified, type SiteAccess } from '../auth/access';
import { db, schema } from '../db';
import type { ClickPageRow, SiteRow, SnippetChangeRow } from '../db/schema';
import { conflict, forbidden, notFound } from '../lib/errors';
import { snippetCall, type AssessCallResult } from '../n8n/client';
import { audit } from './audit';
import { assertCredits, siteForecasts } from './billing';
import { approverNames, buildPages, clickRateModeOf, holdsFor, optionsQuote } from './clickRate';
import { readingDeps, readLivePage, type PageFigures } from './clickReading';
import { assertBudget, assertPlatformCapacity, lockCompany } from './spend';
import { emitRunsFailed } from './webhooks';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md S5 / S6): the title and description changes of one page. The options are a priced run of
// one engine call; everything after it is free and is decided by a person. We never change the customer's page, and only a read of the page
// says that a text is on it.

type Log = Pick<FastifyBaseLogger, 'info' | 'warn'>;
const C = schema.snippetChanges;
const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').trim();
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** the engine stops at 180 s: ours is later, so a late answer is never bought twice */
export const OPTIONS_TIMEOUT_MS = 190_000;
/** a run still "writing" after this was cut off by a restart */
const WRITING_STALE_MS = 6 * 60_000;
/** what an approval is checked against again: more of the page than the engine reads */
const CONTEXT_TEXT = 40_000;
const FREE = 'Nothing was charged; try again in a few minutes.';

/** The website answers these only while it is on: in shadow and off nobody outside our team knows about it. */
export function requireOn(site: SiteRow): void {
  if (clickRateModeOf(site) !== 'on') throw notFound('Clicks to win is not switched on for this website.');
  requireVerified(site);
}

const ownPage = (site: SiteRow, pageId: string) => and(eq(schema.clickPages.id, pageId), eq(schema.clickPages.orgId, site.orgId), eq(schema.clickPages.siteId, site.id));
const ofSite = (site: Pick<SiteRow, 'id' | 'orgId'>) => and(eq(C.orgId, site.orgId), eq(C.siteId, site.id));

/** PG 23505: the page's one open change was taken in the same moment */
const taken = (err: unknown) => [err, (err as { cause?: unknown })?.cause].some((e) => (e as { code?: string } | undefined)?.code === '23505');

/** One page as the tab shows it now. */
async function pageNow(site: SiteRow, page: ClickPageRow): Promise<ClickPage> {
  const changes = await db.query.snippetChanges.findMany({ where: and(ofSite(site), eq(C.urlKey, page.urlKey)), orderBy: (t, { desc }) => [desc(t.createdAt)], limit: 20 });
  return buildPages([page], changes, await holdsFor(site), await approverNames(changes))[0]!;
}

/** Ends a run that gave no options: the change says why, the run is failed, so it is free. The provider's real cost is still written down. */
async function failOptions(changeId: string, runId: string | null, error: string, cost?: { usd: number; estimated: boolean }): Promise<void> {
  const now = new Date();
  await db.update(C).set({ status: 'failed', error, updatedAt: now }).where(and(eq(C.id, changeId), eq(C.status, 'writing')));
  if (!runId) return;
  const done = await db
    .update(schema.runs)
    .set({ status: 'failed', error, completedAt: now, ...(cost ? { actualCostUsd: cost.usd, actualCostEstimated: cost.estimated } : {}) })
    .where(and(eq(schema.runs.id, runId), inArray(schema.runs.status, ['submitting', 'accepted', 'running'])))
    .returning({ id: schema.runs.id });
  if (done.length) void emitRunsFailed(done.map((r) => r.id)).catch(() => undefined);
}

/** Runs cut off by a restart end as failed and free; their pages can be asked again. */
export async function closeInterrupted(now = Date.now(), site?: Pick<SiteRow, 'id' | 'orgId'>): Promise<number> {
  const old = await db.select({ id: C.id, runId: C.runId }).from(C).where(and(eq(C.status, 'writing'), lt(C.createdAt, new Date(now - WRITING_STALE_MS)), site ? ofSite(site) : undefined)).limit(50);
  for (const c of old) await failOptions(c.id, c.runId, `Writing the options was interrupted. ${FREE}`);
  return old.length;
}

/** Starts the options run: a charged run, answered at once ("writing"); the page is read and the engine called in the background. */
export async function startOptions(a: SiteAccess, req: FastifyRequest | null, pageId: string, opts: { wait?: boolean } = {}): Promise<ClickPage> {
  const { org, user, site } = a;
  requireOn(site);
  if (org.disabled) throw forbidden('This company is disabled. Contact the platform administrator.');
  if (user.suspendedAt) throw forbidden('Your access is suspended. Contact the company owner.');
  const page = await db.query.clickPages.findFirst({ where: ownPage(site, pageId) });
  if (!page) throw notFound('Page not found');
  await closeInterrupted(Date.now(), site);
  const open = await db.query.snippetChanges.findFirst({ where: and(ofSite(site), eq(C.urlKey, page.urlKey), inArray(C.status, [...SNIPPET_OPEN])) });
  if (open?.status === 'writing') throw conflict('The options are being written now. They appear here in a minute or two.', 'options_running');
  if (open) throw conflict('This page already has a title change under way.', 'change_open');
  if (page.closedAt || page.kind !== 'snippet') throw conflict('A new title is not what this page needs now.', 'not_a_title_problem');
  const figures = page.figures as unknown as PageFigures;
  const hold = (await holdsFor(site))(page.url, figures.mainSearch);
  if (hold) throw conflict(hold, 'page_on_hold');

  const quote = await optionsQuote();
  const requestId = `app-snip-${randomUUID()}`;
  const what = 'Writing title options';
  await siteForecasts(org.id).catch(() => []);
  const { change, run } = await db
    .transaction(async (tx) => {
      await lockCompany(tx, org.id);
      if (!org.creditsEnforced) await assertBudget(tx, org, quote.usd, what);
      else await assertPlatformCapacity(tx, quote.usd);
      const quotedCredits = await assertCredits(tx, org, quote.usd, what);
      const [run] = await tx
        .insert(schema.runs)
        .values({
          orgId: org.id,
          siteId: site.id,
          userId: user.id,
          mode: 'snippet_options',
          title: `Title options: ${page.url}`.slice(0, 300),
          status: 'running',
          requestId,
          input: { mode: 'snippet_options', siteId: site.id, url: page.url, keyword: figures.mainSearch },
          estimatedCostUsd: quote.usd,
          quotedCredits,
          etaMinutes: 3,
          acceptedAt: new Date(),
        })
        .returning();
      // the partial unique index lets one of two clicks in the same moment through; the other one's run is rolled back with it
      const [change] = await tx
        .insert(C)
        .values({ orgId: org.id, siteId: site.id, urlKey: page.urlKey, url: page.url, status: 'writing', before: { title: '', description: '', h1: '' }, runId: run!.id })
        .returning();
      return { change: change!, run: run! };
    })
    .catch((err) => {
      if (taken(err)) throw conflict('The options are being written now. They appear here in a minute or two.', 'options_running');
      throw err;
    });
  await audit(req, org.id, { action: 'page.snippet_options', target: { type: 'page', id: page.id, label: page.url }, details: { runId: run.id, credits: run.quotedCredits } });
  const work = runOptions({ site, page, change, runId: run.id, requestId, log: req?.log ?? null });
  if (opts.wait) await work;
  else void work.catch(() => undefined);
  return pageNow(site, page);
}

/** What a set of options is checked against, stored with the change so an approval is checked against the same page. */
export interface StoredContext extends Omit<SnippetContext, 'current'> {
  intent?: { match: string; note: string };
}
export const contextOf = (c: Pick<SnippetChangeRow, 'context' | 'before'>): SnippetContext => {
  const x = c.context as Partial<StoredContext>;
  return { pageText: x.pageText ?? '', facts: x.facts ?? '', current: c.before, brandNames: x.brandNames ?? [], clickedSearches: x.clickedSearches ?? [], mainSearch: x.mainSearch ?? '', otherTitles: x.otherTitles ?? [] };
};

export type OptionsOutcome = { ok: true; json: Record<string, unknown> } | { ok: false; error: string };
/** The engine's answer as an outcome (pure). */
export function interpretOptions(res: Pick<AssessCallResult, 'kind' | 'status' | 'json'>): OptionsOutcome {
  const no = (error: string): OptionsOutcome => ({ ok: false, error });
  if (res.kind === 'unreachable') return no(`Writing options is not reachable right now. ${FREE}`);
  if (res.kind === 'timeout') return no(`Writing the options took too long. ${FREE}`);
  const j = res.json;
  if (res.status === 200 && j.ok === true && Array.isArray(j.options) && j.options.length) return { ok: true, json: j };
  if (res.status === 200 && j.error === 'no_safe_option') return no(NO_SAFE);
  if (res.status === 200 && j.error === 'writer_failed') return no(`The options could not be read. ${FREE}`);
  if (res.status === 404) return no('Writing options is not switched on yet. Nothing was charged.');
  if (res.status === 400) return no('This page could not be used to write options. Nothing was charged.');
  return no(`The options could not be written right now. ${FREE}`);
}
const NO_SAFE = 'No option passed our checks, for example because it said something your page and your business facts do not say. Add what is missing to your page or your business facts, then try again. Nothing was charged.';

/** The options that pass the kit's own check, at most three, exactly one recommended (pure). */
export function safeOptions(raw: unknown, ctx: SnippetContext): SnippetOption[] {
  const out: SnippetOption[] = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, 6) : []) {
    const o = obj(x);
    const s = { title: str(o.title).slice(0, 200), description: str(o.description).slice(0, 400), h1: str(o.h1).slice(0, 200) };
    const issues = checkSnippet(s, ctx);
    if (!snippetOk(issues) || out.some((y) => y.title === s.title && y.description === s.description)) continue;
    out.push({ ...s, reason: str(o.reason).replace(/[<>]/g, ' ').slice(0, 400), recommended: o.recommended === true, issues });
    if (out.length === 3) break;
  }
  const pick = Math.max(0, out.findIndex((o) => o.recommended));
  return out.map((o, i) => ({ ...o, recommended: i === pick }));
}

const factsOf = (site: SiteRow) => [site.businessFacts, ...Object.values((site.factAnswers ?? {}) as Record<string, FactAnswer>).map((f) => f?.text)].map(str).filter(Boolean).join('\n').slice(0, 20_000);

async function runOptions(o: { site: SiteRow; page: ClickPageRow; change: SnippetChangeRow; runId: string; requestId: string; log: Log | null }): Promise<void> {
  const { site, page, change, runId } = o;
  const fail = (error: string, cost?: { usd: number; estimated: boolean }) => failOptions(change.id, runId, error, cost);
  let cost: { usd: number; estimated: boolean } | undefined;
  try {
    const live = await readLivePage(page.url, site.domain, undefined, CONTEXT_TEXT);
    if (!live) return await fail('We could not open this page, so no options were written. Check that it opens without a login. Nothing was charged.');
    if (live.noindex) return await fail('This page tells Google not to show it, so a new title would not help. Nothing was charged.');
    if (!live.text) return await fail('We found no text on this page to write from. Nothing was charged.');
    const figures = page.figures as unknown as PageFigures;
    const titles = (await readingDeps.titles(site).catch(() => [])).filter((t) => pageKey(t.url) !== page.urlKey);
    const results = await readingDeps.results(site, figures.mainSearch, Date.now()).catch(() => null);
    const before = { title: live.title, description: live.description, h1: live.h1 };
    const context: StoredContext = {
      pageText: [live.headings.join('\n'), live.text].join('\n'),
      facts: factsOf(site),
      brandNames: site.brandNames.slice(0, 20),
      mainSearch: figures.mainSearch,
      clickedSearches: figures.searches.filter((s) => s.clicks > 0).sort((a, b) => b.clicks - a.clicks).map((s) => s.query).slice(0, 12),
      otherTitles: titles.map((t) => t.title.slice(0, 200)).slice(0, 200),
    };
    const res = await snippetCall(
      {
        request_id: o.requestId,
        domain: cleanDomain(site.domain),
        site_id: n8nSiteId(site.domain),
        page: { url: page.url, ...before, headings: live.headings.slice(0, 20), text: live.text.slice(0, 12_000), language: live.language },
        searches: figures.searches.slice(0, 12),
        site_titles: titles.slice(0, 60),
        brand_names: context.brandNames.slice(0, 10),
        business_facts: context.facts.slice(0, 4000),
        results_page: results && { read_at: results.at, results: results.results.map(({ position, host, title, description }) => ({ position, host, title, description })), ai_overview: results.aiOverview, ads: results.ads },
        cause: page.cause,
        max_options: 3,
      },
      site.orgId,
      OPTIONS_TIMEOUT_MS,
    );
    const ledger = obj(res.json.run_ledger);
    const usd = Number(ledger.ai_usd) + Number(ledger.dataforseo_usd || 0);
    if (Number.isFinite(usd) && usd >= 0) cost = { usd: Math.round(usd * 10_000) / 10_000, estimated: ledger.ai_cost_estimated === true };
    const out = interpretOptions(res);
    if (!out.ok) return await fail(out.error, cost);
    const options = safeOptions(out.json.options, { ...context, current: before });
    if (!options.length) return await fail(NO_SAFE, cost);
    const intent = { match: str(out.json.intent_match) || 'unsure', note: str(out.json.intent_note).replace(/[<>]/g, ' ').slice(0, 400) };
    const now = new Date();
    await db.transaction(async (tx) => {
      // a run closed as interrupted, or a change dismissed meanwhile, is not brought back by a late answer
      const [c] = await tx.update(C).set({ status: 'proposed', before, options, context: { ...context, intent }, error: null, updatedAt: now }).where(and(eq(C.id, change.id), eq(C.status, 'writing'))).returning({ id: C.id });
      if (!c) return;
      await tx
        .update(schema.runs)
        .set({ status: 'completed', completedAt: now, error: null, ...(cost ? { actualCostUsd: cost.usd, actualCostEstimated: cost.estimated } : {}) })
        .where(eq(schema.runs.id, runId));
      if (intent.match === 'mismatch') await tx.update(schema.clickPages).set({ cause: 'intent', evidence: [`People who search "${figures.mainSearch}" may want something else than this page gives. ${intent.note}`.trim().slice(0, 500), ...page.evidence].slice(0, 8) }).where(ownPage(site, page.id));
    });
  } catch (err) {
    o.log?.warn({ err: String((err as Error)?.message ?? err).slice(0, 200) }, 'title options failed');
    await fail(`The options could not be written right now. ${FREE}`, cost);
  }
}
