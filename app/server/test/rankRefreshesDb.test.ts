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

// RP fix-app3 (REVIEW_VERIFY L-6, L-3) on real Postgres: the queries under the decision lock run on the lock's own connection (PGlite has one
// connection, so a query on the pool inside the lock would wait for ever), and switching off cancels only planned refreshes.
describe('rank_refreshes: the decision lock and cancelling on switch-off', () => {
  let s2: typeof schema.sites.$inferSelect;
  beforeAll(async () => {
    [s2] = await db.insert(schema.sites).values({ orgId: org.id, domain: 'contoso-lock.com', country: 'United Arab Emirates', verificationToken: 'vt-lock' }).returning();
  });
  const c2 = (over: Partial<typeof schema.rankRefreshes.$inferInsert> = {}) => ({ orgId: org.id, siteId: s2.id, stateKey: 'erp|2784', episode: 'e1', keyword: 'erp', by: 'look_after', status: 'planned', ...over });

  it('the claim check inside the lock runs on its connection and the transaction ends', async () => {
    const rp = await import('../src/services/rankProtect');
    await db.insert(schema.rankRefreshes).values(c2({ ladderId: 'lad_a' }));
    const timeout = new Promise((_, no) => setTimeout(() => no(new Error('the lock waited for a second connection')), 5000));
    const claim = await Promise.race([rp.underDecisionLock(s2.id, 'erp|2784|e1', (tx) => rp.liveClaimOf(s2.id, 'erp|2784', 'e1', tx)), timeout]);
    expect(claim).toMatchObject({ status: 'planned', ladderId: 'lad_a' });
  }, 30_000);   // the first import of the service takes ~4 s on a loaded machine; the 5 s race above still catches a second connection

  it('cancels the planned refreshes of one ladder, or of the whole website; started ones stay', async () => {
    const rp = await import('../src/services/rankProtect');
    await db.insert(schema.rankRefreshes).values([c2({ stateKey: 'crm|2784', ladderId: 'lad_b' }), c2({ stateKey: 'hr|2784', ladderId: 'lad_a', status: 'started', requestId: 'r-9' })]);
    expect(await rp.cancelPlannedRefreshes(s2.id, { ladderId: 'lad_b', reason: 'look_after_off' })).toHaveLength(1);
    expect(await rp.cancelPlannedRefreshes(s2.id, { reason: 'rank_protect_off' })).toHaveLength(1);
    const rows = await db.select().from(schema.rankRefreshes).where(eq(schema.rankRefreshes.siteId, s2.id));
    expect(rows.map((r) => `${r.stateKey}:${r.status}:${r.reason}`).sort()).toEqual(['crm|2784:cancelled:look_after_off', 'erp|2784:cancelled:rank_protect_off', 'hr|2784:started:']);
    // a cancelled claim does not lock the fall: a new refresh of it can be claimed
    await db.insert(schema.rankRefreshes).values(c2({ status: 'starting', by: 'user-1' }));
  });
});
