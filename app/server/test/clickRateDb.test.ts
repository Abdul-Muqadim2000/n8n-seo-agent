import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// CLICKS TO WIN S1 / S8: the switch, the tables and who may do what. Real Postgres (PGlite).

vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.PLATFORM_ADMIN_EMAILS = 'boss@admin.example';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
vi.setConfig({ testTimeout: 30_000 });

let app: FastifyInstance;
type C = Awaited<ReturnType<typeof signUp>>['c'];
let owner: C, boss: C, other: C;
let org = '', site = '', otherOrg = '';
const person = async (email: string) => {
  const u = await signUp(app, email);
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, email));
  return u.c;
};
beforeAll(async () => {
  app = await buildApp();
  [owner, boss, other] = [await person('owner@acme.example'), await person('boss@admin.example'), await person('owner@other.example')];
  org = (await owner.post('/api/orgs', { name: 'Acme' })).body.id;
  otherOrg = (await other.post('/api/orgs', { name: 'Other' })).body.id;
  site = (await db.insert(schema.sites).values({ orgId: org, domain: 'acme.example', country: 'Pakistan', verificationToken: 't', verifiedAt: new Date() }).returning())[0]!.id;
});
afterAll(() => app.close());

const change = (over: Partial<typeof schema.snippetChanges.$inferInsert> = {}) => ({ orgId: org, siteId: site, urlKey: 'acme.example/a', url: 'https://acme.example/a', status: 'proposed', before: { title: 'A', description: 'b', h1: 'A' }, ...over });

describe('the switch', () => {
  it('is off for every website, and nothing about it is in the website answer', async () => {
    const s = await db.query.sites.findFirst({ where: eq(schema.sites.id, site) });
    expect([s!.clickRateMode, s!.clickRateTry]).toEqual(['off', null]);
    expect(JSON.stringify((await owner.get(`/api/orgs/${org}/sites/${site}`)).body)).not.toMatch(/clickRate/i);
  });
  it('only our team can change it, on a website of that company', async () => {
    expect((await owner.patch(`/api/orgs/${org}/sites/${site}/clicks/mode`, { mode: 'on' })).status).toBe(403);
    expect((await boss.patch(`/api/orgs/${otherOrg}/sites/${site}/clicks/mode`, { mode: 'on' })).status).toBe(404);
    expect((await boss.patch(`/api/orgs/${org}/sites/${site}/clicks/mode`, { mode: 'yes' })).status).toBe(400);
    expect((await boss.patch(`/api/orgs/${org}/sites/${site}/clicks/mode`, { mode: 'shadow' })).body).toEqual({ mode: 'shadow' });
    expect((await db.query.sites.findFirst({ where: eq(schema.sites.id, site) }))!.clickRateMode).toBe('shadow');
    // the company reads its audit log: a trial is not in it, on is, and back to a trial reads as off
    const log = async () => (await db.query.auditEvents.findMany({ where: eq(schema.auditEvents.action, 'site.click_rate_mode') })).map((x) => (x.details as any).mode);
    expect(await log()).toEqual([]);
    for (const mode of ['on', 'shadow', 'off']) await boss.patch(`/api/orgs/${org}/sites/${site}/clicks/mode`, { mode });
    expect((await log()).sort()).toEqual(['off', 'on']);
  });
});

describe('the tables', () => {
  it('one open change per page; a closed one leaves room for the next', async () => {
    const [a] = await db.insert(schema.snippetChanges).values(change()).returning();
    for (const status of ['writing', 'proposed', 'approved', 'live', 'testing']) await expect(db.insert(schema.snippetChanges).values(change({ status }))).rejects.toThrow();
    await db.update(schema.snippetChanges).set({ status: 'done' }).where(eq(schema.snippetChanges.id, a!.id));
    await db.insert(schema.snippetChanges).values(change({ status: 'writing' }));
  });
  it('go with the website', async () => {
    const [s] = await db.insert(schema.sites).values({ orgId: org, domain: 'gone.acme.example', country: 'Pakistan', verificationToken: 'g' }).returning();
    await db.insert(schema.snippetChanges).values(change({ siteId: s!.id }));
    await db.insert(schema.clickReadings).values({ orgId: org, siteId: s!.id, periodEnd: '2026-12-20', summary: {} });
    await db.insert(schema.clickPages).values({ orgId: org, siteId: s!.id, urlKey: 'k', url: 'u', kind: 'snippet', state: 'low', figures: {} });
    await db.delete(schema.sites).where(eq(schema.sites.id, s!.id));
    for (const t of [schema.snippetChanges, schema.clickReadings, schema.clickPages]) expect(await db.select().from(t).where(eq(t.siteId, s!.id))).toHaveLength(0);
  });
});
