import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// AUDIT A-5 (2026-12-12): an API key outlives the session that made it, and an export target or an event webhook receives the company's
// data. Like SCIM tokens and SSO, creating one now needs a recent confirmation (403 reauth_required, which the web app's step-up dialog
// answers); before, a stolen admin session could mint a key that kept working after the session was revoked.
vi.hoisted(() => {
  process.env.IDENTITY_KEY = 'ab'.repeat(32);
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.LOG_LEVEL = 'silent';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
});

describe('creating a long-lived credential or a data destination needs a recent confirmation (A-5)', () => {
  it('a session older than the step-up window gets reauth_required; a fresh one creates the key', async () => {
    const { c } = await signUp(app, 'stepup-creds@a5.test', 'Owner');
    const me = (await db.query.users.findFirst({ where: eq(schema.users.email, 'stepup-creds@a5.test') }))!;
    await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.id, me.id));
    const org = (await c.post('/api/orgs', { name: 'Step Up Co' })).body;
    await db.update(schema.sessions).set({ reauthAt: new Date(Date.now() - 11 * 60_000) }).where(eq(schema.sessions.userId, me.id));
    const key = await c.post(`/api/orgs/${org.id}/api-keys`, { name: 'CI', scopes: ['read'] });
    expect(key.status).toBe(403);
    expect(key.body.code).toBe('reauth_required');
    const hook = await c.post(`/api/orgs/${org.id}/webhooks`, { name: 'Zap', url: 'https://hooks.example.com/x', events: ['run.completed'] });
    expect(hook.status).toBe(403);
    expect(hook.body.code).toBe('reauth_required');
    const exp = await c.post(`/api/orgs/${org.id}/integrations/exports`, { kind: 's3', name: 'Lake' });
    expect(exp.status).toBe(403);
    expect(exp.body.code).toBe('reauth_required');
    expect(await db.select().from(schema.apiKeys).where(eq(schema.apiKeys.orgId, org.id))).toHaveLength(0);
    // confirmed a moment ago: the key is made
    await db.update(schema.sessions).set({ reauthAt: new Date() }).where(eq(schema.sessions.userId, me.id));
    const ok = await c.post(`/api/orgs/${org.id}/api-keys`, { name: 'CI', scopes: ['read'] });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toMatch(/^asc_/);
  });
});

// AUDIT A-6: the delivery webhook address can be a capability URL (Zapier, Make, Slack-style hooks); viewers read only its origin
describe('the report-delivery webhook address (A-6)', () => {
  it('the owner reads it whole, a viewer only its origin', async () => {
    const { c } = await signUp(app, 'owner-a6@a6.test', 'Owner');
    const owner = (await db.query.users.findFirst({ where: eq(schema.users.email, 'owner-a6@a6.test') }))!;
    await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.id, owner.id));
    const org = (await c.post('/api/orgs', { name: 'Hook Co' })).body;
    const url = 'https://hooks.example.com/T0/B1/secret-part';
    const put = await c.put(`/api/orgs/${org.id}/delivery`, { frequency: 'weekly', weekday: 1, hour: 8, dayOfMonth: 1, email: { enabled: false, recipients: [], attachFiles: false }, webhook: { enabled: true, url }, stages: [], shareLinks: false });
    expect(put.status).toBe(200);
    expect((await c.get(`/api/orgs/${org.id}/delivery`)).body.settings.webhook.url).toBe(url);
    const { c: v } = await signUp(app, 'viewer-a6@a6.test', 'Viewer');
    const viewer = (await db.query.users.findFirst({ where: eq(schema.users.email, 'viewer-a6@a6.test') }))!;
    await db.insert(schema.memberships).values({ orgId: org.id, userId: viewer.id, role: 'viewer' });
    const seen = await v.get(`/api/orgs/${org.id}/delivery`);
    expect(seen.status).toBe(200);
    expect(seen.body.settings.webhook.url).toBe('https://hooks.example.com');
    expect(JSON.stringify(seen.body)).not.toContain('secret-part');
  });

  // review of A-6: the change entry an admin reads keeps where reports go out of the log (safeAuditDetails stores one nested level)
  it('the audit log an admin reads never holds the webhook address', async () => {
    const { c } = await signUp(app, 'owner-a6b@a6.test', 'Owner');
    const owner = (await db.query.users.findFirst({ where: eq(schema.users.email, 'owner-a6b@a6.test') }))!;
    await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.id, owner.id));
    const org = (await c.post('/api/orgs', { name: 'Hook Two Co' })).body;
    const url = 'https://hooks.example.com/T0/B1/secret-part';
    expect((await c.put(`/api/orgs/${org.id}/delivery`, { frequency: 'weekly', weekday: 1, hour: 8, dayOfMonth: 1, email: { enabled: false, recipients: [], attachFiles: false }, webhook: { enabled: true, url }, stages: [], shareLinks: false })).status).toBe(200);
    const { c: ad } = await signUp(app, 'admin-a6b@a6.test', 'Admin');
    const admin = (await db.query.users.findFirst({ where: eq(schema.users.email, 'admin-a6b@a6.test') }))!;
    await db.insert(schema.memberships).values({ orgId: org.id, userId: admin.id, role: 'admin' });
    const log = await ad.get(`/api/orgs/${org.id}/audit`);
    expect(log.status).toBe(200);
    const entry = (log.body.items as { action: string; details: Record<string, unknown> }[]).find((e) => e.action === 'company.delivery_changed');
    expect(entry).toBeTruthy();
    expect(JSON.stringify(log.body)).not.toContain('secret-part');
    expect(JSON.stringify(log.body)).not.toContain('hooks.example.com');
  });
});
