import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// TR28-C (tester report 2026-11-28): credits charged for work that was never delivered, and runs that keep saying "quote" after they
// finished. The cases are production's, anonymised (domain, keyword and ids changed; amounts, quotes, verdicts and timings kept):
//   H2  techand run 8f0a4bc3 "Write it anyway" for "what is a crm company" (2026-11-10): the engine stopped on the AVOID verdict the client
//       had just accepted, wrote nothing, and the run was charged 6.27 credits (the check that held it, run b3af6cae, was charged 6.77);
//       devaicon run c077f29a "privacy policy" (2026-10-30): AVOID, no page, quoted 86, charged 5.85;
//   M38 devaicon final versions (runs 7110c794 ... dda1189b, 2026-11-03..11-18): quoted 6, the engine settled $0, no usage entry: "6 · quote".
// Real Postgres (PGlite, every migration); the callback through ingestCallback, the money through the cost sync with the engine row stubbed.

vi.hoisted(() => {
  process.env.PLATFORM_ADMIN_EMAILS = 'boss@admin.test';
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  return {
    ...real,
    rows: vi.fn(async () => []),
    siteRows: vi.fn(async () => []),
    insertRows: vi.fn(async () => true),
    updateRows: vi.fn(async () => true),
    deleteRows: vi.fn(async () => true),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const { ingestCallback } = await import('../src/services/runs');
const { syncCosts } = await import('../src/services/admin/costSync');
const { creditsForRuns, noPageQuote } = await import('../src/services/runCredits');
vi.setConfig({ testTimeout: 30_000 });

let app: FastifyInstance;
const DAY = 86_400_000;
const MIN = 60_000;
const LIST = { creditValueUsd: 0.05, markup: 3 };

async function company(email: string, name: string) {
  const u = await signUp(app, email);
  const org = (await u.c.post('/api/orgs', { name })).body;
  await db.update(schema.organizations).set({ createdAt: new Date(Date.now() - DAY) }).where(eq(schema.organizations.id, org.id));
  return (await db.query.organizations.findFirst({ where: eq(schema.organizations.id, org.id) }))!;
}
async function site(orgId: string, domain: string) {
  const [s] = await db.insert(schema.sites).values({ orgId, domain, country: 'United Arab Emirates', verificationToken: 't', verifiedAt: new Date(Date.now() - 30 * DAY), trackingStatus: 'active' }).returning();
  return s!;
}
/** the engine's settled row of a page run (keyed app:<company>, as the front door writes it) */
const engineRow = (o: { id: string; orgId: string; domain: string; mode: string; ai: number; dfs: number; startedMin: number; settledMin: number }) => ({
  run_id: o.id, key: `app:${o.orgId}`, mode: o.mode, status: 'done', domain: o.domain, ai_usd: o.ai, dfs_usd: o.dfs, measured_usd: o.ai + o.dfs, estimated_usd: 0,
  created_at: new Date(Date.now() - o.startedMin * MIN).toISOString(), settled_at: new Date(Date.now() - o.settledMin * MIN).toISOString(),
});
const chargedFor = async (orgId: string, runId: string) => {
  const rows = await db.query.creditLedger.findMany({ where: eq(schema.creditLedger.orgId, orgId) });
  return Math.round(-rows.filter((r) => (r.ref as Record<string, unknown> | null)?.runId === runId && r.kind === 'usage').reduce((t, r) => t + r.credits, 0) * 100) / 100 || 0;   // -0 is 0
};

beforeAll(async () => {
  app = await buildApp();
  await db.update(schema.platformSettings).set({ creditsSince: new Date(0), creditValueUsd: 0.05, markup: 3 });
});
afterAll(async () => {
  await app.close();
});

describe('H2: a page run that wrote no page is never charged a page', () => {
  it('noPageQuote: "Write it anyway" with nothing written is 0; an AVOID with no page is the check (9); a keyword report is untouched', () => {
    expect(noPageQuote({ quotedCredits: 114, input: { holdAck: { score: 22 } } }, true, LIST)).toBe(0);
    expect(noPageQuote({ quotedCredits: 114, input: {} }, false, LIST)).toBe(0);
    expect(noPageQuote({ quotedCredits: 86, input: {} }, true, LIST)).toBe(9);
    expect(noPageQuote({ quotedCredits: 7, input: {} }, true, LIST)).toBe(7);
    expect(noPageQuote({ quotedCredits: 8, input: { receiveContent: false } }, true, LIST)).toBeNull();
  });

  it('techand 8f0a4bc3: "Write it anyway" that wrote nothing is charged 0, not 6.27; the check that held it keeps its 6.77 (D8)', async () => {
    const org = await company('h2@tr28c.test', 'Novaand');
    const s = await site(org.id, 'novaand.example');
    const at = (min: number) => new Date(Date.now() - min * MIN);
    // the held check (b3af6cae): page quote 114, held -> the check's quote
    const [held] = await db.insert(schema.runs).values({
      orgId: org.id, siteId: s.id, mode: 'keyword', title: 'Page: what is a crm company', status: 'running', requestId: '12465', quotedCredits: 114, estimatedCostUsd: 1.9,
      input: { mode: 'keyword', siteId: s.id, keyword: 'what is a crm company', receiveContent: true, ladder: { id: 'lad_x', head: 'crm service provider', rung: 2, pageNo: 2 } }, createdAt: at(100),
    }).returning();
    await ingestCallback(org, {
      status: 'completed', stage: 'content', request_id: '12465', execution_id: '12466', domain: 'novaand.example', keyword: 'what is a crm company', verdict: 'AVOID', score: 22,
      markdown: '', html: '', verdict_acknowledged: false,
      hold: { held: true, mode: 'enforce', kinds: ['ladder_stop'], score: 22, reasons: ['This page of your keyword ladder is stopped.'] },
      run_ledger: { ai_usd: 0.0887, dataforseo_usd: 0.0241, ai_cost: { usd: 0.0887, estimated: false } },
    });
    // the client's "Write it anyway" (8f0a4bc3): quoted as a page, the engine stops again and writes nothing
    const [anyway] = await db.insert(schema.runs).values({
      orgId: org.id, siteId: s.id, mode: 'keyword', title: 'Page: what is a crm company', status: 'running', requestId: '12477', quotedCredits: 114, estimatedCostUsd: 1.9,
      input: { mode: 'keyword', siteId: s.id, keyword: 'what is a crm company', receiveContent: true, holdAck: { score: 22 } }, createdAt: at(70),
    }).returning();
    await ingestCallback(org, {
      status: 'completed', stage: 'content', request_id: '12477', execution_id: '12478', domain: 'novaand.example', keyword: 'what is a crm company', verdict: 'AVOID', score: 22,
      markdown: '', html: '', verdict_acknowledged: true, hold: null,
      run_ledger: { ai_usd: 0.0884, dataforseo_usd: 0.0161, ai_cost: { usd: 0.0884, estimated: false } },
    });
    await db.update(schema.runs).set({ createdAt: at(100), completedAt: at(84) }).where(eq(schema.runs.id, held!.id));
    await db.update(schema.runs).set({ createdAt: at(70), completedAt: at(60) }).where(eq(schema.runs.id, anyway!.id));
    const rows = [
      engineRow({ id: '12466', orgId: org.id, domain: 'novaand.example', mode: 'keyword', ai: 0.0887, dfs: 0.0241, startedMin: 100, settledMin: 84 }),
      engineRow({ id: '12478', orgId: org.id, domain: 'novaand.example', mode: 'keyword', ai: 0.0884, dfs: 0.0161, startedMin: 69, settledMin: 60 }),
    ];
    await syncCosts({ readLedger: async () => rows, full: true });
    expect(await chargedFor(org.id, held!.id)).toBe(6.77);
    expect(await chargedFor(org.id, anyway!.id)).toBe(0);   // was 6.27
    const credits = await creditsForRuns(org.id, [(await db.query.runs.findFirst({ where: eq(schema.runs.id, held!.id) }))!, (await db.query.runs.findFirst({ where: eq(schema.runs.id, anyway!.id) }))!]);
    expect(credits.get(held!.id)).toMatchObject({ quoted: 9, charged: 6.77, state: 'charged' });
    expect(credits.get(anyway!.id)!.quoted).toBe(0);
    expect(credits.get(anyway!.id)!.charged ?? 0).toBe(0);
    // a second sync (a retry, the daily full read) charges nothing more
    await syncCosts({ readLedger: async () => rows, full: true });
    expect(await chargedFor(org.id, anyway!.id)).toBe(0);
    expect(await chargedFor(org.id, held!.id)).toBe(6.77);
  });

  it('devaicon c077f29a: AVOID, no hold, no page: quoted the check (9, not 86) and charged what the check used (5.85)', async () => {
    const org = await company('h2b@tr28c.test', 'Brightcode');
    const s = await site(org.id, 'brightcode.example');
    const [run] = await db.insert(schema.runs).values({
      orgId: org.id, siteId: s.id, mode: 'keyword', title: 'Page: privacy policy', status: 'running', requestId: '4491', quotedCredits: 86, estimatedCostUsd: 1.4,
      input: { mode: 'keyword', siteId: s.id, keyword: 'privacy policy', receiveContent: true }, createdAt: new Date(Date.now() - 50 * MIN),
    }).returning();
    await ingestCallback(org, {
      status: 'completed', stage: 'content', request_id: '4491', execution_id: '4492', domain: 'brightcode.example', keyword: 'privacy policy', verdict: 'AVOID', score: 18,
      markdown: '', html: '', hold: null, run_ledger: { ai_usd: 0.0815, dataforseo_usd: 0.016, ai_cost: { usd: 0.0815, estimated: false } },
    });
    await db.update(schema.runs).set({ completedAt: new Date(Date.now() - 40 * MIN) }).where(eq(schema.runs.id, run!.id));
    await syncCosts({ readLedger: async () => [engineRow({ id: '4492', orgId: org.id, domain: 'brightcode.example', mode: 'keyword', ai: 0.0815, dfs: 0.016, startedMin: 49, settledMin: 40 })], full: true });
    const r = (await db.query.runs.findFirst({ where: eq(schema.runs.id, run!.id) }))!;
    expect(r.quotedCredits).toBe(9);   // was 86
    expect(await chargedFor(org.id, run!.id)).toBe(5.85);
  });

  it('a keyword report (no page asked) keeps its quote and its charge', async () => {
    const org = await company('h2c@tr28c.test', 'Reportco');
    const s = await site(org.id, 'reportco.example');
    const [run] = await db.insert(schema.runs).values({
      orgId: org.id, siteId: s.id, mode: 'keyword', title: 'Keyword report: erp uae', status: 'running', requestId: '7001', quotedCredits: 12, estimatedCostUsd: 0.2,
      input: { mode: 'keyword', siteId: s.id, keyword: 'erp uae', receiveContent: false }, createdAt: new Date(Date.now() - 50 * MIN),
    }).returning();
    await ingestCallback(org, { status: 'completed', stage: 'content', request_id: '7001', execution_id: '7002', domain: 'reportco.example', keyword: 'erp uae', verdict: 'GO', markdown: '', html: '', run_ledger: { ai_usd: 0.15, dataforseo_usd: 0.02 } });
    expect((await db.query.runs.findFirst({ where: eq(schema.runs.id, run!.id) }))!.quotedCredits).toBe(12);
  });
});

describe('M38: a finished run whose cost settled at nothing says charged 0, never "quote"', () => {
  it('devaicon final version (quoted 6, engine settled $0, no usage entry): charged 0', async () => {
    const org = await company('m38@tr28c.test', 'Finalco');
    const s = await site(org.id, 'finalco.example');
    const [run] = await db.insert(schema.runs).values({
      orgId: org.id, siteId: s.id, mode: 'finalize', title: 'Final version: "engagement models"', status: 'completed', requestId: 'app-fin-1', quotedCredits: 6, actualCostUsd: 0,
      input: { mode: 'finalize' }, createdAt: new Date(Date.now() - 3 * DAY), completedAt: new Date(Date.now() - 3 * DAY + 10_000),
    }).returning();
    // the cost sync's app event of the run ($0: no usage entry is ever written for it)
    await db.insert(schema.costEvents).values({ eventKey: `run:${run!.id}`, source: 'app', runId: run!.id, orgId: org.id, siteId: s.id, domain: 'finalco.example', mode: 'finalize', origin: 'app', occurredAt: new Date(Date.now() - 3 * DAY) });
    // a finished run still settling (no event yet) keeps its quote
    const [fresh] = await db.insert(schema.runs).values({ orgId: org.id, siteId: s.id, mode: 'finalize', title: 'Final version: "x"', status: 'completed', requestId: 'app-fin-2', quotedCredits: 6, input: { mode: 'finalize' } }).returning();
    const c = await creditsForRuns(org.id, [run!, fresh!]);
    expect(c.get(run!.id)).toEqual({ quoted: 6, charged: 0, state: 'charged', capped: false });   // was { charged: null, state: 'quoted' }
    expect(c.get(fresh!.id)).toMatchObject({ quoted: 6, charged: null, state: 'quoted' });
  });
});
