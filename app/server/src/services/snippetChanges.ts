import { randomUUID } from 'node:crypto';
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, ne, sql } from 'drizzle-orm';
import type { FastifyBaseLogger, FastifyRequest } from 'fastify';
import {
  approveSnippetSchema,
  checkSnippet,
  CLICK_RATE,
  cleanDomain,
  issueField,
  n8nSiteId,
  pageKey,
  SNIPPET_OPEN,
  snippetOk,
  type ClickPage,
  type FactAnswer,
  type Snippet,
  type SnippetChangeView,
  type SnippetContext,
  type SnippetOption,
} from '@seo/shared';
import { requireVerified, type SiteAccess } from '../auth/access';
import { db, schema } from '../db';
import type { ClickPageRow, SiteRow, SnippetChangeRow } from '../db/schema';
import { conflict, forbidden, HttpError, notFound, parse } from '../lib/errors';
import { snippetCall, type AssessCallResult } from '../n8n/client';
import { audit } from './audit';
import { assertCredits, siteForecasts } from './billing';
import type { PageRead } from '../lib/htmlScan';
import { approverNames, buildPages, changeView, clickRateModeOf, contextOf, holdsFor, holdsToAct, optionsQuote, testOf, type Holds, type StoredTest } from './clickRate';
import { dayPlus, pacificDay, readingDeps, readLivePage, sameText, type PageFigures } from './clickReading';
import { endOfTest, startOfTest, type ProofDeps } from './snippetProof';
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
/** what an approval is checked against again, and what the editor gets to check while a person types: the part of the page that was read */
const CONTEXT_TEXT = 12_000;
const CONTEXT_TITLES = 60;
/** a run without a safe option is free for the customer and costs us: this many a page and day */
const FAILED_A_DAY = 3;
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
async function pageNow(site: SiteRow, page: ClickPageRow, holds?: Holds): Promise<ClickPage> {
  const changes = await db.query.snippetChanges.findMany({ where: and(ofSite(site), eq(C.urlKey, page.urlKey)), orderBy: (t, { desc }) => [desc(t.createdAt)], limit: 20 });
  return buildPages([page], changes, holds ?? (await holdsFor(site)), { names: await approverNames(changes), canApprove: true })[0]!;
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
  // closed before its answer came: what it cost us is still written down
  else if (cost) await db.update(schema.runs).set({ actualCostUsd: cost.usd, actualCostEstimated: cost.estimated }).where(and(eq(schema.runs.id, runId), eq(schema.runs.status, 'failed'), isNull(schema.runs.actualCostUsd)));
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
  const { hold } = await pageNow(site, page, await holdsToAct(site));
  if (hold) throw conflict(hold, 'page_on_hold');

  const [tries] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(C)
    .innerJoin(schema.runs, eq(schema.runs.id, C.runId))
    .where(and(ofSite(site), eq(C.urlKey, page.urlKey), eq(C.status, 'failed'), gte(C.createdAt, new Date(Date.now() - DAY)), gt(schema.runs.actualCostUsd, 0)));
  if (Number(tries?.n) >= FAILED_A_DAY) throw conflict('We tried this page three times today and got no option we can offer. Add what is missing to the page or to your business facts, and try again tomorrow.', 'tried_today');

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
interface StoredContext extends Omit<SnippetContext, 'current'> {
  intent?: { match: string; note: string };
}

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

const pageTextOf = (p: PageRead) => [p.headings.join('\n'), p.text].join('\n').trim().slice(0, CONTEXT_TEXT);
const factsOf = (site: SiteRow) => [site.businessFacts, ...Object.values((site.factAnswers ?? {}) as Record<string, FactAnswer>).map((f) => f?.text)].map(str).filter(Boolean).join('\n').slice(0, 8000);

async function runOptions(o: { site: SiteRow; page: ClickPageRow; change: SnippetChangeRow; runId: string; requestId: string; log: Log | null }): Promise<void> {
  const { site, page, change, runId } = o;
  const fail = (error: string, cost?: { usd: number; estimated: boolean }) => failOptions(change.id, runId, error, cost);
  let cost: { usd: number; estimated: boolean } | undefined;
  try {
    const live = await readLivePage(page.url, site.domain);
    if (!live) return await fail('We could not open this page, so no options were written. Check that it opens without a login. Nothing was charged.');
    if (live.noindex) return await fail('This page tells Google not to show it, so a new title would not help. Nothing was charged.');
    if (!live.text) return await fail('We found no text on this page to write from. Nothing was charged.');
    const figures = page.figures as unknown as PageFigures;
    const titles = (await readingDeps.titles(site).catch(() => [])).filter((t) => pageKey(t.url) !== page.urlKey);
    const results = await readingDeps.results(site, figures.mainSearch, Date.now()).catch(() => null);
    const before = { title: live.title, description: live.description, h1: live.h1 };
    const context: StoredContext = {
      pageText: pageTextOf(live),
      facts: factsOf(site),
      brandNames: site.brandNames.slice(0, 20),
      mainSearch: figures.mainSearch,
      clickedSearches: figures.searches.filter((s) => s.clicks > 0).sort((a, b) => b.clicks - a.clicks).map((s) => s.query).slice(0, 12),
      otherTitles: titles.slice(0, CONTEXT_TITLES).map((t) => t.title.slice(0, 200)),
    };
    // the page read takes time: a run closed meanwhile is not paid for
    if (!(await db.query.snippetChanges.findFirst({ where: and(eq(C.id, change.id), eq(C.status, 'writing')), columns: { id: true } }))) return;
    const res = await snippetCall(
      {
        request_id: o.requestId,
        domain: cleanDomain(site.domain),
        site_id: n8nSiteId(site.domain),
        page: { url: page.url, ...before, headings: live.headings.slice(0, 20), text: live.text, language: live.language },
        searches: figures.searches.slice(0, 12),
        site_titles: titles.slice(0, CONTEXT_TITLES),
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
    // no answer in time says nothing about its price: the engine may have paid for it, so it counts as the quote
    if (res.kind === 'timeout') cost = { usd: (await optionsQuote()).usd, estimated: true };
    const out = interpretOptions(res);
    if (!out.ok) return await fail(out.error, cost);
    const options = safeOptions(out.json.options, { ...context, current: before });
    if (!options.length) return await fail(NO_SAFE, cost);
    const intent = { match: str(out.json.intent_match) || 'unsure', note: str(out.json.intent_note).replace(/[<>]/g, ' ').slice(0, 400) };
    const now = new Date();
    await db.transaction(async (tx) => {
      // a run closed as interrupted, or a change dismissed meanwhile, is not brought back by a late answer
      const [c] = await tx.update(C).set({ status: 'proposed', before, options, context: { ...context, intent }, error: null, updatedAt: now }).where(and(eq(C.id, change.id), eq(C.status, 'writing'))).returning({ id: C.id });
      if (!c) throw new Error('the change was closed before its answer came');
      const [open] = await tx
        .update(schema.runs)
        .set({ status: 'completed', completedAt: now, error: null, ...(cost ? { actualCostUsd: cost.usd, actualCostEstimated: cost.estimated } : {}) })
        .where(and(eq(schema.runs.id, runId), inArray(schema.runs.status, ['submitting', 'accepted', 'running'])))
        .returning({ id: schema.runs.id });
      if (!open) throw new Error('the run was closed before its answer came');
      if (intent.match === 'mismatch') await tx.update(schema.clickPages).set({ cause: 'intent', evidence: [`People who search "${figures.mainSearch}" may want something else than this page gives. ${intent.note}`.trim().slice(0, 500), ...page.evidence].slice(0, 8) }).where(ownPage(site, page.id));
    });
  } catch (err) {
    o.log?.warn({ err: String((err as Error)?.message ?? err).slice(0, 200) }, 'title options failed');
    await fail(`The options could not be written right now. ${FREE}`, cost);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// S6: a person decides, and the live page says what is on it
// ---------------------------------------------------------------------------------------------------------------------------------

const DAY = 864e5;
async function loadChange(site: SiteRow, id: string): Promise<SnippetChangeRow> {
  const c = await db.query.snippetChanges.findFirst({ where: and(ofSite(site), eq(C.id, id)) });
  if (!c) throw notFound('This title change was not found.');
  return c;
}
const view = async (c: SnippetChangeRow, canApprove: boolean) => changeView(c, await approverNames([c]), canApprove);
/** Writes only while the change is still in one of these states; undefined: somebody (or the daily check) was first. */
const update = async (c: Pick<SnippetChangeRow, 'id' | 'status'>, set: Partial<typeof C.$inferInsert>, from: readonly string[] = [c.status]) =>
  (await db.update(C).set({ ...set, updatedAt: new Date() }).where(and(eq(C.id, c.id), inArray(C.status, [...from]))).returning())[0];
const MOVED_ON = () => conflict('Somebody else just decided about this change. Reload the page to see it.', 'already_decided');
const UNREAD = () => conflict('We could not open the page just now, so we do not know which text is on it. Check that it opens without a login, then try again.', 'page_unread');
const snippetOf = (p: PageRead): Snippet => ({ title: p.title, description: p.description, h1: p.h1 });

/** Owner / admin: this text, for this page. Nothing on the customer's website changes: they put it there, and we look. */
export async function approveChange(a: SiteAccess, req: FastifyRequest | null, id: string, body: unknown): Promise<SnippetChangeView> {
  const { site } = a;
  requireOn(site);
  const text = parse(approveSnippetSchema, body ?? {});
  const c = await loadChange(site, id);
  if (c.status !== 'proposed') throw c.status === 'writing' ? conflict('The options are still being written.', 'options_running') : MOVED_ON();
  const chosen = { ...text, h1: text.h1 || c.before.h1 };
  // the earlier text is the customer's own: put back word for word it only has to be there, and plain text (the schema)
  const earlier = !!c.restoresId && c.options.some((o) => o.title === chosen.title && o.description === chosen.description && o.h1 === chosen.h1);
  const errors = earlier ? [] : checkSnippet(chosen, { ...contextOf(c), current: c.before }).filter((i) => i.level === 'error');
  if (errors.length) throw new HttpError(400, errors[0]!.detail, 'snippet_refused', Object.fromEntries(errors.map((i) => [issueField(chosen, i), i.detail]).reverse()), { issues: errors });
  if (!c.restoresId) {
    const main = contextOf(c).mainSearch;
    const hold = (await holdsToAct(site))(c.url, main);
    if (hold) throw conflict(hold, 'page_on_hold');
  }
  const live = await readLivePage(c.url, site.domain);
  if (!live) throw UNREAD();
  const now = snippetOf(live);
  const there = foundOn(now, { ...c, chosen }, site).found === 'new_text';
  if (!there && !(sameText(now.title, c.before.title) && sameText(now.description, c.before.description)))
    throw new HttpError(409, c.restoresId
      ? 'The title or description of this page changed since you asked for the earlier text. Choose "Keep the text of today", then put the earlier text back again if you still want it. That is free.'
      : 'The title or description of this page changed after these options were written, so they may not fit it any more. Choose "Keep my current text" to set them aside. New options cost credits.', 'page_changed', undefined, { before: c.before, now });
  const at = new Date();
  const test: StoredTest = { days: CLICK_RATE.test.days, beforeTo: dayPlus(pacificDay(there ? c.createdAt.getTime() : at.getTime()), -1) };
  const row = await update(c, { status: 'approved', chosen, approvedBy: a.user.id, approvedAt: at, checkAt: new Date(at.getTime() + DAY), test: test as unknown as Record<string, unknown> });
  if (!row) throw MOVED_ON();
  await audit(req, site.orgId, { action: 'page.snippet_approved', target: { type: 'page', id: c.id, label: c.url }, details: { title: chosen.title.slice(0, 200), restore: !!c.restoresId } });
  return view(await recordCheck(row, live, site, at), true);
}

type Seen = Pick<NonNullable<SnippetChangeView['lastCheck']>, 'found' | 'missing'>;
/** Which text the live page carries (pure). A website tool may add the company's name to a title: that is still the approved title. */
export function foundOn(now: Snippet, c: Pick<SnippetChangeRow, 'before'> & { chosen: Snippet | null }, site: Pick<SiteRow, 'domain' | 'brandNames'>): Seen {
  const chosen = c.chosen!;
  const flat = (t: string) => ` ${(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')} `;
  const brands = [...site.brandNames, cleanDomain(site.domain).split('.')[0]!].map(flat).filter((b) => b.trim()).sort((a, b) => b.length - a.length);
  const bare = (t: string) => {
    let x = flat(t);
    for (const b of brands) {
      if (x !== b && x.endsWith(b)) x = `${x.slice(0, -b.length)} `;
      else if (x !== b && x.startsWith(b)) x = ` ${x.slice(b.length)}`;
      else continue;
      break;
    }
    return x.trim();
  };
  const loose = bare(chosen.title) !== bare(c.before.title);
  const title = sameText(now.title, chosen.title) || (loose && bare(now.title) === bare(chosen.title));
  const description = sameText(now.description, chosen.description);
  // when only the description (or only the heading) changes, that is what must be there
  const titleSame = sameText(chosen.title, c.before.title);
  const h1Same = sameText(chosen.h1, c.before.h1);
  const h1 = h1Same || sameText(now.h1, chosen.h1);
  const proof = !titleSame ? title : title && (sameText(chosen.description, c.before.description) ? h1 : description);
  if (proof) {
    const missing = [...(description ? [] : ['description' as const]), ...(h1 ? [] : ['h1' as const])];
    return { found: 'new_text', ...(missing.length ? { missing } : {}) };
  }
  return { found: sameText(now.title, c.before.title) || (loose && bare(now.title) === bare(c.before.title)) ? 'old_text' : 'other_text' };
}

/** Writes down what a read of the page found (null = not read), and what follows from it. Only this makes a change live. */
async function recordCheck(c: SnippetChangeRow, page: PageRead | null, site: SiteRow, at: Date): Promise<SnippetChangeRow> {
  const seen: Seen = page ? foundOn(snippetOf(page), c, site) : { found: 'unread' };
  const set: Partial<typeof C.$inferInsert> = { lastCheck: { at: at.toISOString(), title: page?.title ?? '', ...seen } };
  const test = testOf(c)!;
  if (c.status === 'approved' && seen.found === 'new_text') Object.assign(set, { status: 'live', liveAt: at });
  // the days that certainly had the earlier text end with the day before it was last seen
  if (c.status === 'approved' && seen.found === 'old_text') set.test = { ...test, beforeTo: dayPlus(pacificDay(at.getTime()), -1) };
  if (seen.found === 'old_text' || seen.found === 'other_text') {
    // gone again before Google read it: it waits to be published. During the proof it is written down and the result says so
    if (c.status === 'live') Object.assign(set, { status: 'approved', liveAt: null });
    if (c.status === 'testing' && !test.textLeftAt) set.test = { ...test, textLeftAt: at.toISOString() };
  }
  return (await update(c, set)) ?? (await db.query.snippetChanges.findFirst({ where: eq(C.id, c.id) }))!;
}

const WATCHED = ['approved', 'live', 'testing'];
/** Anyone in the company who works on the website: look at the page now. */
export async function checkChange(a: SiteAccess, id: string, canApprove: boolean): Promise<SnippetChangeView> {
  requireOn(a.site);
  const c = await loadChange(a.site, id);
  if (!WATCHED.includes(c.status)) throw conflict('There is no approved text to look for on this page.', 'nothing_to_check');
  return view(await recordCheck(c, await readLivePage(c.url, a.site.domain), a.site, new Date()), canApprove);
}

export async function dismissChange(a: SiteAccess, req: FastifyRequest | null, id: string): Promise<SnippetChangeView> {
  requireOn(a.site);
  const c = await loadChange(a.site, id);
  if (c.status === 'live' || c.status === 'testing') throw conflict('The new text is already on the page. To undo it, bring back the earlier text.', 'already_live');
  if (c.status === 'writing') throw conflict('The options are still being written.', 'options_running');
  const row = c.status === 'proposed' || c.status === 'approved' ? await update(c, { status: 'dismissed', checkAt: null }) : undefined;
  if (!row) throw MOVED_ON();
  await audit(req, a.org.id, { action: 'page.snippet_dismissed', target: { type: 'page', id: c.id, label: c.url } });
  return view(row, true);
}

/** The earlier text as a new proposal: approved and put on the page like any other. Free: nothing is written by a machine. */
export async function restoreChange(a: SiteAccess, req: FastifyRequest | null, id: string): Promise<SnippetChangeView> {
  const { site } = a;
  requireOn(site);
  const c = await loadChange(site, id);
  if (!c.liveAt || !['live', 'testing', 'done'].includes(c.status)) throw conflict('This text was never seen on the page, so there is nothing to bring back.', 'nothing_to_restore');
  const other = await db.query.snippetChanges.findFirst({ where: and(ofSite(site), eq(C.urlKey, c.urlKey), inArray(C.status, [...SNIPPET_OPEN])), columns: { id: true } });
  const busy = () => conflict('This page has another title change under way. Finish or set that one aside first.', 'change_open');
  if (other && other.id !== c.id) throw busy();
  // no hold stops the way back: a page we look after because its search fell is the one that may need its earlier title
  const live = await readLivePage(c.url, site.domain);
  if (!live) throw UNREAD();
  const before = snippetOf(live);
  // an earlier text we have as empty would leave the page without one: the text of today stays there
  const earlier = { title: c.before.title || before.title, description: c.before.description || before.description, h1: c.before.h1 || before.h1 };
  if (sameText(earlier.title, before.title) && sameText(earlier.description, before.description) && sameText(earlier.h1, before.h1)) throw conflict('The page already shows the earlier text.', 'nothing_to_restore');
  const context = { ...contextOf(c), pageText: pageTextOf(live) };
  const options: SnippetOption[] = [{ ...earlier, reason: 'The text this page had before the change.', recommended: true, issues: checkSnippet(earlier, { ...context, current: before }).filter((i) => i.level === 'warning') }];
  const row = await db
    .transaction(async (tx) => {
      if (c.status !== 'done') {
        const gone = await tx.update(C).set({ status: 'dismissed', checkAt: null, error: 'The earlier text was asked for again, so the result of this change was not measured.', updatedAt: new Date() }).where(and(eq(C.id, c.id), eq(C.status, c.status))).returning({ id: C.id });
        if (!gone.length) throw MOVED_ON();
      }
      return (await tx.insert(C).values({ orgId: site.orgId, siteId: site.id, urlKey: c.urlKey, url: c.url, status: 'proposed', before, options, context, restoresId: c.id }).returning())[0]!;
    })
    .catch((err) => {
      throw taken(err) ? busy() : err;
    });
  await audit(req, site.orgId, { action: 'page.snippet_restore', target: { type: 'page', id: row.id, label: c.url }, details: { restores: c.id } });
  return view(row, true);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The daily look at the pages
// ---------------------------------------------------------------------------------------------------------------------------------

export const SNIPPET_EVERY_MS = 10 * 60_000;
const PER_TICK = 20;
let ticking = false;
/** Closes cut-off runs and looks once a day at every page with an approved, live or measured text, on websites that are on. One page that
 *  fails never stops the others; two servers never look twice (the next look is moved first). */
export async function snippetTick(log: Log | null, now = Date.now(), deps: ProofDeps = readingDeps): Promise<number> {
  if (ticking) return 0;
  ticking = true;
  try {
    await closeInterrupted(now);
    const due = await db
      .select({ change: C, site: schema.sites })
      .from(C)
      .innerJoin(schema.sites, and(eq(schema.sites.id, C.siteId), eq(schema.sites.orgId, C.orgId)))
      .innerJoin(schema.organizations, eq(schema.organizations.id, C.orgId))
      .where(and(inArray(C.status, WATCHED), lte(C.checkAt, new Date(now)), eq(schema.sites.clickRateMode, 'on'), isNotNull(schema.sites.verifiedAt), ne(schema.sites.trackingStatus, 'paused'), eq(schema.organizations.disabled, false)))
      .orderBy(asc(C.checkAt))
      .limit(PER_TICK);
    let n = 0;
    for (const { change, site } of due) {
      try {
        const [mine] = await db.update(C).set({ checkAt: new Date(now + DAY) }).where(and(eq(C.id, change.id), eq(C.status, change.status), eq(C.checkAt, change.checkAt!))).returning();
        if (!mine) continue;
        n++;
        const seen = await recordCheck(mine, await readLivePage(mine.url, site.domain), site, new Date(now));
        const next = seen.status === 'live' ? await startOfTest(seen, site, now) : seen.status === 'testing' ? await endOfTest(seen, site, now, deps) : null;
        if (next) await update(seen, next);
      } catch (err) {
        log?.warn({ change: change.id, err: String((err as Error)?.message ?? err).slice(0, 200) }, 'title change not checked');
      }
    }
    return n;
  } finally {
    ticking = false;
  }
}
