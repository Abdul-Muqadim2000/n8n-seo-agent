import { and, eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';

// Rank protection fix round (REVIEW_APP M2 / M8 / M9): one live refresh claim per fall. The claim row in `rank_refreshes` is what stops two
// people (or a person and the Look-after job) from starting and charging two refreshes for one fall, and a failed or skipped claim must not
// lock the fall. Real Postgres (PGlite) so the partial unique index of migration 0031 is the one tested.

vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SITE_TASK_JOBS = 'false';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());

const { db, schema } = await import('../src/db');

let org: typeof schema.organizations.$inferSelect;
let site: typeof schema.sites.$inferSelect;
beforeAll(async () => {
  [org] = await db.insert(schema.organizations).values({ name: 'Refresh Co', slug: 'refresh-co', hookToken: 'tok-refresh', monthlyBudgetUsd: 50 }).returning();
  [site] = await db.insert(schema.sites).values({ orgId: org.id, domain: 'northwind-erp.com', country: 'United Arab Emirates', verificationToken: 'vt-refresh' }).returning();
});

const claim = (over: Partial<typeof schema.rankRefreshes.$inferInsert> = {}) => ({
  orgId: org.id, siteId: site.id, stateKey: 'ms 365 erp|2784', episode: '2026-12-01', keyword: 'ms 365 erp', by: 'look_after', status: 'planned', ...over,
});

describe('rank_refreshes: one live refresh per fall', () => {
  it('refuses a second live claim (planned, starting or started) for the same fall', async () => {
    await db.insert(schema.rankRefreshes).values(claim({ status: 'planned', dueAt: new Date(Date.now() + 48 * 3600_000) }));
    await expect(db.insert(schema.rankRefreshes).values(claim({ status: 'starting', by: 'user-1' }))).rejects.toThrow();
    await expect(db.insert(schema.rankRefreshes).values(claim({ status: 'started', by: 'user-2' }))).rejects.toThrow();
  });

  it('a failed, skipped or dropped claim does not lock the fall', async () => {
    await db.update(schema.rankRefreshes).set({ status: 'skipped', reason: 'client' }).where(and(eq(schema.rankRefreshes.siteId, site.id), eq(schema.rankRefreshes.status, 'planned')));
    const [a] = await db.insert(schema.rankRefreshes).values(claim({ status: 'starting', by: 'user-1' })).returning();
    await db.update(schema.rankRefreshes).set({ status: 'failed', reason: 'run_failed' }).where(eq(schema.rankRefreshes.id, a.id));
    const [b] = await db.insert(schema.rankRefreshes).values(claim({ status: 'started', by: 'user-1', requestId: 'r-2' })).returning();
    expect(b.status).toBe('started');
    const rows = await db.select().from(schema.rankRefreshes).where(eq(schema.rankRefreshes.siteId, site.id));
    expect(rows.map((r) => r.status).sort()).toEqual(['failed', 'skipped', 'started']);
  });

  it('a new episode of the same search is a new fall', async () => {
    const [c] = await db.insert(schema.rankRefreshes).values(claim({ episode: '2027-01-10', status: 'planned' })).returning();
    expect(c.episode).toBe('2027-01-10');
  });

  it('only one of two concurrent claims wins', async () => {
    const res = await Promise.allSettled([
      db.insert(schema.rankRefreshes).values(claim({ stateKey: 'erp dubai|2784', status: 'starting', by: 'user-1' })),
      db.insert(schema.rankRefreshes).values(claim({ stateKey: 'erp dubai|2784', status: 'starting', by: 'user-2' })),
    ]);
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('deleting the website deletes its claims', async () => {
    await db.delete(schema.sites).where(eq(schema.sites.id, site.id));
    const rows = await db.select().from(schema.rankRefreshes).where(eq(schema.rankRefreshes.siteId, site.id));
    expect(rows).toHaveLength(0);
  });
});
