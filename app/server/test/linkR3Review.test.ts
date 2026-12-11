import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Review of backlinks round 3 (app half): R3-1 the automatic mode sends only the allow-listed types and never a pitch a person asked for with
// "Make a pitch"; R3-2 a website asks for at most 10 pitches a day and one at a time; a pitch the engine did not start holds nothing.
// Real Postgres (PGlite); the engine is an in-memory fake; nothing is sent.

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
    siteAdmin: vi.fn(async (b: Record<string, unknown>) => ({ ok: true, action: String(b.action), affected: 1, error: null })),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
    linkBuilderRun: vi.fn(async (b: Record<string, unknown>) => {
      st.runs.push(b);
      if (st.fail) return { ok: false, requestId: null, error: 'n8n answered 500' };
      const o = b.only as { prospect_domain: string; type: string };
      if (st.land) (st.tables.linkOutreach ??= []).push({ domain: b.domain, prospect_domain: o.prospect_domain, type: o.type, status: 'not_fit', sequence_json: '', request_id: b.request_id, checked_at: new Date().toISOString() });
      return { ok: true, requestId: String(b.request_id), error: null };
    }),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const { setMxLookup } = await import('../src/services/mail');
const { autoApproveTick } = await import('../src/services/outreachJobs');
const { PITCH_DAILY_MAX } = await import('../src/services/linkBuilder');
vi.setConfig({ testTimeout: 30_000 });

const DOMAIN = 'r3review-app.com';
const SITE_ID = `site_${DOMAIN.replace(/[^a-z0-9]+/g, '-')}`;
let app: FastifyInstance;
let c: Awaited<ReturnType<typeof signUp>>['c'];
let orgId = '';
let siteId = '';
const PAGE = `https://${DOMAIN}/crm-services`;
const body = `Hello, I read "CRM tools for support teams" on your site. Our page ${PAGE} covers the CRM side. Would you consider adding it to your list?\n\n{{sender}}, Review Co`;
const row = (d: string, o: Record<string, unknown> = {}) => ({ site_id: SITE_ID, domain: DOMAIN, prospect_domain: d, type: 'resource', status: 'drafted', score: 50, fit: 0.7, fit_reason: '', checks_json: '{}',
  page_url: `https://${d}/crm-tools-for-support-teams`, page_title: 'CRM tools for support teams', evidence: '', contacts_json: JSON.stringify([{ email: `editor@${d}`, kind: 'editorial', own: true }]), contact_email: `editor@${d}`, contact_form_url: '',
  country: 'PK', language: 'en', target_url: PAGE, target_reason: '', anchor_hint: 'brand', anchor_text: 'Review Co', sequence_json: JSON.stringify([{ step: 0, wait_days: 0, subject: 'Your CRM tools list', body }]), deadline: '',
  drafted_at: '2026-12-10T00:00:00.000Z', checked_at: '2026-12-10T00:00:00.000Z', request_id: 'lb-100', ...o });
const log = { info: () => {}, warn: () => {}, error: () => {} };
const auto = (on: boolean) => db.update(schema.sites).set({ linkSettings: on ? { mode: 'auto', autoDailyMax: 30 } : {} }).where(eq(schema.sites.id, siteId));
const seqFor = (d: string) => db.query.outreachSequences.findFirst({ where: and(eq(schema.outreachSequences.orgId, orgId), eq(schema.outreachSequences.prospectDomain, d)) });
const pitch = (b: Record<string, unknown>) => c.post(`/api/orgs/${orgId}/sites/${siteId}/link-building/pitch`, b);
const pitchRows = () => db.select().from(schema.linkPitchRequests).where(eq(schema.linkPitchRequests.siteId, siteId));

beforeAll(async () => {
  setMxLookup({ mx: async () => [{ exchange: 'mx.example.net', priority: 10 }], a: async () => [] });
  app = await buildApp();
  const u = await signUp(app, 'owner@r3review.test');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@r3review.test'));
  c = u.c;
  orgId = (await c.post('/api/orgs', { name: 'Review Co' })).body.id;
  const [s] = await db.insert(schema.sites).values({ orgId, domain: DOMAIN, country: 'Pakistan', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active', services: ['CRM implementation'], businessFacts: 'CRM implementation for support teams.' }).returning();
  siteId = s!.id;
  await db.insert(schema.mailboxes).values({ orgId, fromName: 'Review Co', fromEmail: 'sara@r3review-app.com', smtpHost: 'smtp.r3review-app.com', imapHost: 'imap.r3review-app.com', username: 'sara', secret: 'x', signatureName: 'Sara Khan', signatureTitle: 'Head of Sales', company: 'Review Co', postalAddress: '1 Test Street, Lahore' });
  st.tables.prospects = [];
  st.tables.profiles = [{ site_id: SITE_ID, domain: DOMAIN, business_name: 'Review Co' }];
});
afterAll(async () => { await app.close(); });

describe('R3-1: the automatic mode sends only the allow-listed types, never a pitch a person asked for', () => {
  it('gap, mention, lost, data report, free tool and journalist answers wait for a person; a resource pitch goes', async () => {
    st.tables.linkOutreach = [
      row('resource-site.com'),
      ...['gap', 'mention', 'lost', 'data_report', 'tool', 'press', 'digest'].map((type) => row(`${type.replace(/_/g, '-')}-site.com`, { type })),
      row('asked-site.com', { request_id: 'app-pitch-abc1' }),   // written by a "Make a pitch" run
    ];
    await auto(true);
    await autoApproveTick(log);
    await auto(false);
    expect(await seqFor('resource-site.com')).toBeDefined();
    for (const type of ['gap', 'mention', 'lost', 'data_report', 'tool', 'press', 'digest']) expect(await seqFor(`${type.replace(/_/g, '-')}-site.com`)).toBeUndefined();
    expect(await seqFor('asked-site.com')).toBeUndefined();
  });
  it('a pitch asked with "Make a pitch" stays the person\'s own even after a later run rewrote its row', async () => {
    st.tables.linkOutreach = [];
    const r = await pitch({ prospectDomain: 'listing-blog.com', type: 'list' });
    expect(r.status).toBe(200);
    // a later weekly run wrote the row again with its own request id: the recorded request still keeps it out of the automatic mode
    st.tables.linkOutreach = [row('listing-blog.com', { type: 'list', request_id: 'lb-200', checked_at: new Date().toISOString() })];
    await auto(true);
    await autoApproveTick(log);
    await auto(false);
    expect(await seqFor('listing-blog.com')).toBeUndefined();
  });
});

describe('R3-2: a pitch on demand is capped per website and one at a time', () => {
  it('a second pitch while the first is still being written is refused in plain words; once its row lands, the next one starts', async () => {
    await db.delete(schema.linkPitchRequests).where(eq(schema.linkPitchRequests.siteId, siteId));
    st.tables.linkOutreach = [];
    st.land = false;
    const first = await pitch({ prospectDomain: 'first-site.com', type: 'mention' });
    expect(first.status).toBe(200);
    expect(String(first.body.requestId)).toMatch(/^app-pitch-/);
    const runs = st.runs.length;
    const second = await pitch({ prospectDomain: 'second-site.com', type: 'gap' });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('pitch_running');
    expect(second.body.error).toBe('A pitch for this website is still being written. Try again in a few minutes, when it is in your review list.');
    expect(st.runs.length).toBe(runs);
    // the engine writes the first pitch's row (with that run's request id)
    st.tables.linkOutreach.push({ domain: DOMAIN, prospect_domain: 'first-site.com', type: 'mention', status: 'not_fit', sequence_json: '', request_id: first.body.requestId, checked_at: new Date().toISOString() });
    st.land = true;
    expect((await pitch({ prospectDomain: 'second-site.com', type: 'gap' })).status).toBe(200);
    expect((await pitchRows()).find((x) => x.prospectDomain === 'first-site.com')!.doneAt).toBeTruthy();
  });
  it('a pitch the engine did not start holds nothing and counts for nothing', async () => {
    const before = (await pitchRows()).length;
    st.fail = true;
    const r = await pitch({ prospectDomain: 'down-site.com', type: 'resource' });
    st.fail = false;
    expect(r.status).toBe(502);
    expect(r.body.error).toBe('The pitch could not be started. Try again in a few minutes.');
    expect((await pitchRows()).length).toBe(before);
    expect((await pitch({ prospectDomain: 'up-site.com', type: 'resource' })).status).toBe(200);
  });
  it(`at most ${PITCH_DAILY_MAX} pitches a day per website`, async () => {
    await db.delete(schema.linkPitchRequests).where(eq(schema.linkPitchRequests.siteId, siteId));
    for (let i = 0; i < PITCH_DAILY_MAX; i++) expect((await pitch({ prospectDomain: `cap-${i}-site.com`, type: 'resource' })).status).toBe(200);
    const runs = st.runs.length;
    const over = await pitch({ prospectDomain: 'cap-over-site.com', type: 'resource' });
    expect(over.status).toBe(409);
    expect(over.body.code).toBe('pitch_daily_cap');
    expect(over.body.error).toBe(`This website has asked for ${PITCH_DAILY_MAX} pitches today, the most in one day. Try again tomorrow.`);
    expect(st.runs.length).toBe(runs);
    // a day later the count starts again
    await db.update(schema.linkPitchRequests).set({ createdAt: new Date(Date.now() - 25 * 3600_000) }).where(eq(schema.linkPitchRequests.siteId, siteId));
    expect((await pitch({ prospectDomain: 'cap-over-site.com', type: 'resource' })).status).toBe(200);
  });
});
