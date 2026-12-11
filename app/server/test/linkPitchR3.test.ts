import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// R3-P2 (backlinks round 3, contract 9 PITCH ON DEMAND): "Make a pitch" for one site starts the Link Builder for that one prospect, after the
// checks that need no engine (own site, their page on their site, our page on ours, a pitch already waiting); members only; an audit event;
// plain errors; nothing is sent. Real Postgres (PGlite); the engine is an in-memory fake.

const st = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, runs: [] as Record<string, unknown>[], fail: false, land: true }));
vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  process.env.ENGINE_EMAILS = 'false';
  process.env.ACCOUNT_EMAILS = 'false';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/lib/mailer', async (orig) => ({ ...(await orig<typeof import('../src/lib/mailer')>()), sendMail: vi.fn(async () => true) }));
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  return {
    ...real,
    rows: vi.fn(async () => []),
    siteRows: vi.fn(async (table: string, _domain: string, q: { extra?: { columnName: string; value: unknown }[] } = {}) =>
      (st.tables[table] ?? []).filter((r) => (q.extra ?? []).every((e) => String(r[e.columnName] ?? '') === String(e.value)))),
    insertRows: vi.fn(async () => true),
    updateRows: vi.fn(async () => true),
    deleteRows: vi.fn(async () => true),
    upsertRow: vi.fn(async () => true),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
    // the engine answers at once; its row lands only when `st.land` (the default) says so (review of round 3, R3-2: one pitch at a time)
    linkBuilderRun: vi.fn(async (b: Record<string, unknown>) => {
      st.runs.push(b);
      if (st.fail) return { ok: false, requestId: null, error: 'n8n answered 500' };
      const o = b.only as { prospect_domain: string; type: string };
      if (st.land) (st.tables.linkOutreach ??= []).push({ domain: b.domain, prospect_domain: o.prospect_domain, type: o.type, status: 'not_fit', sequence_json: '', request_id: b.request_id, checked_at: new Date().toISOString() });
      return { ok: true, requestId: 'lb_1', error: null };
    }),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
vi.setConfig({ testTimeout: 30_000 });

const DOMAIN = 'pitchr3-app.com';
let app: FastifyInstance;
let c: Awaited<ReturnType<typeof signUp>>['c'];
let orgId = '';
let siteId = '';
const pitch = (body: Record<string, unknown>) => c.post(`/api/orgs/${orgId}/sites/${siteId}/link-building/pitch`, body);

beforeAll(async () => {
  app = await buildApp();
  const u = await signUp(app, 'owner@pitchr3.test');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@pitchr3.test'));
  c = u.c;
  orgId = (await c.post('/api/orgs', { name: 'Pitch Co' })).body.id;
  const [s] = await db.insert(schema.sites).values({ orgId, domain: DOMAIN, country: 'Pakistan', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active' }).returning();
  siteId = s!.id;
  st.tables.linkOutreach = [
    { domain: DOMAIN, prospect_domain: 'waiting-blog.com', type: 'mention', status: 'drafted', sequence_json: JSON.stringify([{ step: 0, subject: 'Thanks', body: 'Hello' }]) },
    { domain: DOMAIN, prospect_domain: 'left-site.com', type: 'gap', status: 'not_fit', sequence_json: '' },
  ];
});
afterAll(async () => { await app.close(); });

describe('Make a pitch (contract 9)', () => {
  it('starts the Link Builder for that one prospect, with no callback, and writes an audit event', async () => {
    const r = await pitch({ prospectDomain: 'https://www.News-Daily.com/', type: 'mention', pageUrl: 'https://news-daily.com/erp-roundup', targetUrl: `https://${DOMAIN}/erp` });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, requestId: 'lb_1' });
    const run = st.runs.at(-1)!;
    expect(run).toMatchObject({ domain: DOMAIN, free_only: false, callback_url: '', only: { prospect_domain: 'news-daily.com', type: 'mention', page_url: 'https://news-daily.com/erp-roundup', target_url: `https://${DOMAIN}/erp` } });
    const ev = await db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.orgId, orgId), eq(schema.auditEvents.action, 'outreach.pitch_requested')));
    expect(ev.length).toBe(1);
  });
  it('a site that was left out may be asked again (the engine judges it afresh)', async () => {
    const r = await pitch({ prospectDomain: 'left-site.com', type: 'gap' });
    expect(r.status).toBe(200);
    expect(st.runs.at(-1)!.only).toMatchObject({ prospect_domain: 'left-site.com', type: 'gap', page_url: '', target_url: '' });
  });
  it('a lost link may be asked back ("Ask for it back" on the Backlinks page sends type lost)', async () => {
    const r = await pitch({ prospectDomain: 'lost-site.com', type: 'lost', pageUrl: 'https://lost-site.com/old-list' });
    expect(r.status).toBe(200);
    expect(st.runs.at(-1)!.only).toMatchObject({ prospect_domain: 'lost-site.com', type: 'lost', page_url: 'https://lost-site.com/old-list' });
  });
  it('refuses the own site, a page on another site, our page off our site, and a pitch already waiting', async () => {
    const before = st.runs.length;
    expect((await pitch({ prospectDomain: DOMAIN, type: 'gap' })).status).toBe(400);
    expect((await pitch({ prospectDomain: 'blog.' + DOMAIN, type: 'gap' })).status).toBe(400);
    const off = await pitch({ prospectDomain: 'news-daily.com', type: 'mention', pageUrl: 'https://other-site.com/page' });
    expect(off.status).toBe(400);
    expect(off.body.error).toMatch(/Their page must be on news-daily\.com/);
    expect((await pitch({ prospectDomain: 'news-daily.com', type: 'mention', targetUrl: 'https://rival-site.com/erp' })).status).toBe(400);
    const w = await pitch({ prospectDomain: 'waiting-blog.com', type: 'mention' });
    expect(w.status).toBe(409);
    expect(w.body.code).toBe('draft_waiting');
    expect((await pitch({ prospectDomain: 'not a domain', type: 'mention' })).status).toBe(400);
    expect((await pitch({ prospectDomain: 'x-site.com', type: 'Gap Site!' })).status).toBe(400);
    // R3-13: only a type the Link Builder drafts (a journalist request, a broken page of yours or a redirect would write nothing)
    for (const type of ['press', 'digest', 'reclaim', 'redirect', 'anything']) {
      const r = await pitch({ prospectDomain: 'x-site.com', type });
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.body)).toContain('A pitch on demand is written for');
    }
    expect(st.runs.length).toBe(before);
  });
  it('an engine that cannot start answers in plain words (no internal names)', async () => {
    st.fail = true;
    const r = await pitch({ prospectDomain: 'third-site.com', type: 'gap' });
    st.fail = false;
    expect(r.status).toBe(502);
    expect(r.body.error).toBe('The pitch could not be started. Try again in a few minutes.');
  });
});
