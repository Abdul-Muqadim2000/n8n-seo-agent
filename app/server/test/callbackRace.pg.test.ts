import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// AUDIT C-3 follow-up (2026-12-12): callbacks of one run arriving at the same moment, against a real Postgres with a real connection
// pool (PGlite has one connection, so callbackRace.test.ts cannot see this). The report insert's foreign-key check holds FOR KEY SHARE
// on the run row; the C-3 re-read first took FOR UPDATE, which conflicts with it, so two callbacks deadlocked, Postgres aborted one
// and its report was lost (the hook answered 5xx). FOR NO KEY UPDATE still makes them take turns and loses nothing.
// Runs when TEST_DATABASE_URL names a throwaway database (the runner also sets DATABASE_URL to it).

const DB = process.env.TEST_DATABASE_URL;
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SITE_TASK_JOBS = 'false';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CRAWLER_JOBS = 'false';
});
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  return { ...real, rows: vi.fn(async () => []), siteRows: vi.fn(async () => []), updateRows: vi.fn(async () => true), insertRows: vi.fn(async () => true), invalidateSite: vi.fn() };
});

describe.skipIf(!DB)('callbacks of one run at the same moment (real Postgres)', () => {
  let dbm: typeof import('../src/db');
  let runs: typeof import('../src/services/runs');
  let org: import('../src/db/schema').OrgRow;

  beforeAll(async () => {
    dbm = await import('../src/db');
    await dbm.runMigrations();
    runs = await import('../src/services/runs');
    const slug = `race-pg-${Date.now()}`;
    [org] = await dbm.db.insert(dbm.schema.organizations).values({ name: 'Race PG', slug, hookToken: `tok-${slug}`, monthlyBudgetUsd: 50 }).returning();
  }, 120_000);
  afterAll(async () => {
    if (org) await dbm.db.delete(dbm.schema.organizations).where(eq(dbm.schema.organizations.id, org.id));
  });

  it('stores every report and counts each once', async () => {
    const { db, schema } = dbm;
    const N = 12;
    for (let round = 0; round < 4; round++) {
      const requestId = `race-${round}-${Date.now()}`;
      const [run] = await db
        .insert(schema.runs)
        .values({ orgId: org.id, mode: 'keyword', title: 'Page: erp dubai', status: 'accepted', requestId, input: { mode: 'keyword', keyword: 'erp dubai' }, acceptedAt: new Date() })
        .returning();
      const body = (i: number) => ({ status: 'progress', stage: 'brief', request_id: requestId, domain: 'race.example', keyword: `erp dubai ${i}` });
      const settled = await Promise.allSettled(Array.from({ length: N }, (_, i) => runs.ingestCallback(org, body(i))));
      const refused = settled.filter((s) => s.status === 'rejected').map((s) => String((s as PromiseRejectedResult).reason?.message ?? s));
      expect(refused).toEqual([]);
      const after = (await db.query.runs.findFirst({ where: eq(schema.runs.id, run!.id) }))!;
      expect(after.reportCount).toBe(N);
      expect((await db.select().from(schema.reports).where(eq(schema.reports.runId, run!.id))).length).toBe(N);
    }
  }, 60_000);
});
