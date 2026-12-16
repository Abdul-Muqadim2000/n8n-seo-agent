import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';

// AUDIT C-3 (2026-12-12): two callbacks of one run processed at once. The non-final one read the run as `accepted` before its
// transaction; the final one then committed `completed`; the non-final one wrote `running` over it, and three hours later the stale-run
// sweep failed the delivered run and refunded it. The run is now re-read under a row lock inside the transaction. Real Postgres (PGlite).
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SITE_TASK_JOBS = 'false';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  return { ...real, rows: vi.fn(async () => []), siteRows: vi.fn(async () => []), updateRows: vi.fn(async () => true), insertRows: vi.fn(async () => true), invalidateSite: vi.fn() };
});

const { db, schema } = await import('../src/db');
const runs = await import('../src/services/runs');

let org: typeof schema.organizations.$inferSelect;
beforeAll(async () => {
  [org] = await db.insert(schema.organizations).values({ name: 'Race Co', slug: 'race-co', hookToken: 'tok-race', monthlyBudgetUsd: 50 }).returning();
});

describe('a late non-final callback (C-3)', () => {
  it('never moves a run the final callback completed back to running', async () => {
    const [run] = await db
      .insert(schema.runs)
      .values({ orgId: org.id, mode: 'keyword', title: 'Page: erp dubai', status: 'accepted', requestId: '7001', input: { mode: 'keyword', keyword: 'erp dubai' }, acceptedAt: new Date() })
      .returning();
    // the final report lands first
    await runs.ingestCallback(org, { status: 'completed', stage: 'content', request_id: '7001', domain: 'race.example', keyword: 'erp dubai', html: '<h1>ERP</h1>' });
    expect((await db.query.runs.findFirst({ where: eq(schema.runs.id, run!.id) }))!.status).toBe('completed');
    // the progress notice was read while the run was still `accepted` (what the overlap looks like from inside ingestCallback)
    const spy = vi.spyOn(db.query.runs, 'findFirst').mockResolvedValueOnce({ ...run!, status: 'accepted' });
    await runs.ingestCallback(org, { status: 'progress', stage: 'brief', request_id: '7001', domain: 'race.example', keyword: 'erp dubai' });
    spy.mockRestore();
    const after = (await db.query.runs.findFirst({ where: eq(schema.runs.id, run!.id) }))!;
    expect(after.status).toBe('completed');
    expect(after.reportCount).toBe(2);
  });
});
