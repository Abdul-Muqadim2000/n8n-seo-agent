import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// AUDIT A-2 (2026-12-12): "SSO required" must hold for a member who linked a personal Google account with another address. Real Postgres
// (PGlite, every migration); Google is a fake.
vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  process.env.GOOGLE_OAUTH_CLIENT_ID = 'test-client';
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'test-secret';
});
const g = vi.hoisted(() => ({ profile: { sub: 'g-pat', email: 'pat.personal@gmail.test', emailVerified: true, name: 'Pat', picture: null as string | null, accessToken: null as string | null } }));
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/auth/google', async (orig) => ({ ...(await orig<typeof import('../src/auth/google')>()), exchangeGoogleCode: vi.fn(async () => g.profile) }));

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { Client, signUp } = await import('./helpers/client');
vi.setConfig({ testTimeout: 30_000 });

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
});

const googleRound = async (c: InstanceType<typeof Client>) => {
  const r = await c.get('/api/auth/google');
  const state = String(new URL(String(r.headers.location)).searchParams.get('state'));
  return c.get(`/api/auth/google/callback?code=x&state=${state}`);
};

describe('Google sign-in and an enforced identity provider', () => {
  it('a member of a company that enforces SSO cannot sign in with a linked Google account of another address', async () => {
    const owner = await signUp(app, 'owner@corp-a2.test');
    const org = (await owner.c.post('/api/orgs', { name: 'Corp' })).body;
    const pat = await signUp(app, 'pat@corp-a2.test');
    const patRow = (await db.query.users.findFirst({ where: eq(schema.users.email, 'pat@corp-a2.test') }))!;
    await db.insert(schema.memberships).values({ orgId: org.id, userId: patRow.id, role: 'member' });
    // Pat links a personal Google account while signed in
    expect(String((await googleRound(pat.c)).headers.location)).toBe('/account?linked=google');
    expect((await db.query.users.findFirst({ where: eq(schema.users.id, patRow.id) }))!.googleSub).toBe('g-pat');
    // Corp then enforces its identity provider on corp-a2.test
    await db.insert(schema.ssoDomains).values({ orgId: org.id, domain: 'corp-a2.test', verificationToken: 't', verifiedAt: new Date() });
    await db.insert(schema.ssoConnections).values({ orgId: org.id, protocol: 'oidc', enabled: true, enforced: true });
    // Pat, signed out, tries the personal Google account
    const r = await googleRound(new Client(app));
    expect(r.status).toBe(302);
    expect(String(r.headers.location)).toMatch(/^\/login\?error=sso_required/);
    // the owner (break-glass) is not affected by the same rule
    g.profile = { ...g.profile, sub: 'g-owner', email: 'owner.personal@gmail.test' };
    expect(String((await googleRound(owner.c)).headers.location)).toBe('/account?linked=google');
    expect(String((await googleRound(new Client(app))).headers.location)).not.toMatch(/sso_required/);
  });
});
