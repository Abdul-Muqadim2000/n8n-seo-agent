import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, ledger, live, NEW, OLD, PAGE, show, world, fetchPublicText } from './helpers/snippets';

// CLICKS TO WIN S5: the priced run that writes title options. Real Postgres (PGlite), a made-up page and engine, no network.

vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  process.env.PLATFORM_ADMIN_EMAILS = 'boss@admin.example';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => ({ ...(await orig<typeof import('../src/n8n/client')>()), rows: vi.fn(async () => []), siteRows: vi.fn(async () => []), executions: vi.fn(async () => []), snippetCall: (await import('./helpers/snippets')).snippetCall }));
vi.mock('../src/services/verify', async (orig) => ({ ...(await orig<typeof import('../src/services/verify')>()), fetchPublicText: (await import('./helpers/snippets')).fetchPublicText }));
const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const S = await import('../src/services/snippetChanges');
const { platformSpendSince } = await import('../src/services/spend');
const { syncCosts } = await import('../src/services/admin/costSync');
vi.setConfig({ testTimeout: 30_000 });

let app: FastifyInstance;
let w: Awaited<ReturnType<typeof world>>;
let id = '';
const ask = (c = w.owner, page = id) => c.post(`${w.base}/clicks/pages/${page}/options`);
const runs = () => db.select().from(schema.runs).where(eq(schema.runs.mode, 'snippet_options'));
const changes = () => db.select().from(schema.snippetChanges);
const settled = () => vi.waitFor(async () => expect((await changes()).some((c) => c.status === 'writing')).toBe(false), { timeout: 5000 });
const page = async () => (await w.owner.get(`${w.base}/data/clicks`)).body.pages.find((p: any) => p.id === id);

beforeAll(async () => {
  app = await buildApp();
  w = await world(app, { db, schema });
});
afterAll(() => app.close());
beforeEach(async () => {
  for (const t of [schema.snippetChanges, schema.clickPages, schema.costEvents, schema.runs]) await db.delete(t);
  await w.mode('on');
  id = await w.page();
  live.calls = [];
  live.engine = null;
  live.pages.clear();
  show({});
});

describe('who and when', () => {
  it('owner or admin only; off and shadow: nothing there; another company: 404 for the website and the page', async () => {
    expect((await ask(w.member)).status).toBe(403);
    for (const m of ['off', 'shadow']) {
      await w.mode(m);
      expect((await ask()).status).toBe(404);
    }
    await w.mode('on');
    expect((await ask(w.other)).status).toBe(404);
    expect((await w.other.post(`/api/orgs/${w.otherOrg}/sites/${w.site}/clicks/pages/${id}/options`)).status).toBe(404);
    expect((await w.other.post(`/api/orgs/${w.otherOrg}/sites/${w.otherSite}/clicks/pages/${id}/options`)).status).toBe(404);
    expect([(await runs()).length, (await changes()).length, live.calls.length]).toEqual([0, 0, 0]);
  });
  it('a page whose problem is its place is refused before anything is charged', async () => {
    const r = await ask(w.owner, await w.page('https://acme.example/archive', { kind: 'ranking' }));
    expect([r.status, r.body.error?.code ?? r.body.code]).toEqual([409, 'not_a_title_problem']);
    expect(await runs()).toHaveLength(0);
  });
});

describe('the run', () => {
  it('reads the page, keeps only options our own check accepts, and waits for a person', async () => {
    const r = await ask();
    expect([r.status, r.body]).toEqual([200, expect.anything()]);
    expect(r.body.change.status).toBe('writing');
    await settled();
    const p = await page();
    expect(p.change).toMatchObject({ status: 'proposed', before: OLD, chosen: null, liveAt: null });
    expect(p.change.options.map((o: any) => [o.title, o.recommended])).toEqual([[NEW.title, true], ['Invoice software price for small teams', false]]);
    expect(live.calls[0]).toMatchObject({ domain: 'acme.example', page: { url: PAGE, ...OLD }, results_page: null, max_options: 3, searches: [{ query: 'invoice software price' }] });
    expect(live.calls[0].page.text).toMatch(/Plans start at 20/);
    const [run] = await runs();
    expect(run).toMatchObject({ status: 'completed', quotedCredits: 3, estimatedCostUsd: 0.04, actualCostUsd: 0.03, actualCostEstimated: false });
  });
  it('no credits left: refused with the price, nothing started', async () => {
    const other = `/api/orgs/${w.otherOrg}/sites/${w.otherSite}/clicks/pages/${await w.page('https://other.example/p', {}, w.otherSite, w.otherOrg)}/options`;
    const r = await w.other.post(other);
    expect([r.status, r.body.creditsNeeded, (await runs()).length, (await changes()).length]).toEqual([402, 3, 0, 0]);
  });
  it('two clicks in the same moment: one run, one call; a third one later is told so', async () => {
    const [a, b] = await Promise.all([ask(), ask()]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    await settled();
    expect([(await runs()).length, live.calls.length]).toEqual([1, 1]);
    const again = await ask();
    expect([again.status, (await runs()).length]).toEqual([409, 1]);
  });
  it.each([
    ['no option is safe', () => ({ ok: false, error: 'no_safe_option', options: [], run_ledger: ledger }), /No option passed/, 0.03],
    ['the writer gave nothing', () => ({ ok: false, error: 'writer_failed', options: [], run_ledger: ledger }), /could not be read/, 0.03],
    ['only options our check refuses', () => answer({ options: [{ ...NEW, title: 'The best price, 50% off', recommended: true }] }), /No option passed/, 0.03],
    ['too late', () => ({ kind: 'timeout', status: 0, json: {}, error: 't' }), /took too long/, 0.04],
    ['not switched on', () => ({ kind: 'answered', status: 404, json: {}, error: null }), /not switched on/, null],
  ])('%s: failed, said plainly, free, and what it cost us written down', async (_n, engine, text, cost) => {
    live.engine = engine;
    await ask();
    await settled();
    const [run] = await runs();
    expect(run).toMatchObject({ status: 'failed', actualCostUsd: cost });
    expect(run!.error).toMatch(text);
    expect(run!.error).toMatch(/Nothing was charged/);
    expect((await page()).change).toMatchObject({ status: 'failed', options: [] });
    // it may be asked again
    live.engine = null;
    expect((await ask()).status).toBe(200);
    await settled();
    expect((await page()).change.status).toBe('proposed');
  });
  it('a page we cannot read, one closed to Google and one without text never reach the engine', async () => {
    for (const [p, text] of [[404, /could not open/], ['<html><head><title>T</title><meta name="robots" content="noindex"></head><body>x</body></html>', /tells Google not to show/], ['<html><head><title>T</title></head><body></body></html>', /no text/]] as const) {
      live.pages.set(PAGE, p);
      await ask();
      await settled();
      expect((await page()).change.error).toMatch(text);
    }
    expect(live.calls).toHaveLength(0);
  });
  it('cut off by a restart: failed and free, never "writing" for ever, and a late answer changes nothing', async () => {
    let end!: (v: unknown) => void;
    live.engine = () => new Promise((r) => (end = r));
    await ask();
    await vi.waitFor(() => expect(live.calls).toHaveLength(1));
    expect(await S.closeInterrupted(Date.now())).toBe(0);
    expect(await S.closeInterrupted(Date.now() + 7 * 60_000)).toBe(1);
    expect((await runs())[0]).toMatchObject({ status: 'failed', error: expect.stringMatching(/interrupted.*Nothing was charged/) });
    end(answer());
    await new Promise((r) => setTimeout(r, 200));
    expect((await changes()).map((c) => c.status)).toEqual(['failed']);
    // free for the customer; the answer that came too late still cost us something
    expect((await runs())[0]).toMatchObject({ status: 'failed', actualCostUsd: 0.03 });
  });
  it('interrupted while the page was read: the engine is not called and not paid', async () => {
    let page!: (v: any) => void;
    fetchPublicText.mockImplementationOnce(() => new Promise((r) => (page = r)));
    await ask();
    await vi.waitFor(() => expect(page).toBeTypeOf('function'));
    await S.closeInterrupted(Date.now() + 7 * 60_000);
    page({ status: 200, text: '<html><head><title>T</title></head><body>Invoice software</body></html>', finalUrl: PAGE });
    await new Promise((r) => setTimeout(r, 200));
    expect(live.calls).toHaveLength(0);
  });
  it('a run closed by another path is not revived by a late answer', async () => {
    live.engine = async () => {
      await db.update(schema.runs).set({ status: 'failed', error: 'closed' });
      return answer();
    };
    await ask();
    await settled();
    expect([(await runs())[0]!.status, (await changes())[0]!.status]).toEqual(['failed', 'failed']);
  });
  it('the search wants something else: the page says so', async () => {
    live.engine = () => answer({ intent_match: 'mismatch', intent_note: 'They compare tools.' });
    await ask();
    await settled();
    expect(await page()).toMatchObject({ cause: 'intent', evidence: [expect.stringMatching(/They compare tools/), 'The title is vague.'] });
  });
});

describe('what it costs the customer', () => {
  const engineRow = (id: string, usd: number) => ({ run_id: id, key: 'schedule:snippet_write', mode: 'snippet_write', status: 'done', domain: 'acme.example', ai_usd: usd, dfs_usd: 0, measured_usd: usd, estimated_usd: 0, created_at: new Date().toISOString(), settled_at: new Date().toISOString() });
  const used = async (run: string) => (await db.select().from(schema.creditLedger).where(and(eq(schema.creditLedger.orgId, w.org), eq(schema.creditLedger.kind, 'usage')))).filter((x) => (x.ref as any)?.runId === run).reduce((s, x) => s + x.credits, 0);
  beforeEach(async () => {
    await db.update(schema.organizations).set({ createdAt: new Date(Date.now() - 864e5) });
    await db.update(schema.sites).set({ verifiedAt: new Date(Date.now() - 864e5) });
  });
  it('one charge through the run, never above the quote, whatever the engine spent', async () => {
    await ask();
    await settled();
    const [run] = await runs();
    await syncCosts({ readLedger: async () => [engineRow('snip-1', 0.4)], full: true, appGraceMinutes: 0 });
    expect(await db.query.costEvents.findFirst({ where: eq(schema.costEvents.engineRunId, 'snip-1') })).toMatchObject({ orgId: w.org, runId: run!.id });
    expect(await used(run!.id)).toBe(-3);
    await syncCosts({ readLedger: async () => [engineRow('snip-1', 0.4)], full: true, appGraceMinutes: 0 });
    expect(await used(run!.id)).toBe(-3);
  });
  it('three runs a day without a safe option, then tomorrow; what they cost us counts for the platform', async () => {
    live.engine = () => ({ ok: false, error: 'no_safe_option', options: [], run_ledger: ledger });
    for (let i = 0; i < 3; i++) {
      expect((await ask()).status).toBe(200);
      await settled();
    }
    const r = await ask();
    expect([r.status, live.calls.length]).toEqual([409, 3]);
    expect(await platformSpendSince(db, new Date(Date.now() - 3600_000))).toBeCloseTo(0.09, 5);
  });
  it('a failed run is free, its cost is still ours', async () => {
    live.engine = () => ({ ok: false, error: 'no_safe_option', options: [], run_ledger: ledger });
    await ask();
    await settled();
    const [run] = await runs();
    await syncCosts({ readLedger: async () => [engineRow('snip-2', 0.03)], full: true, appGraceMinutes: 0 });
    expect(await used(run!.id)).toBe(0);
    expect(await db.query.costEvents.findFirst({ where: eq(schema.costEvents.engineRunId, 'snip-2') })).toMatchObject({ runId: run!.id });
  });
});
