import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// R3-P5 (backlinks upgrade round 3, items 7 + 11 and the profile rule): "I'm listed" keeps the profile address and the day; the topic watch
// list reaches the engine's cache; a pitch is never approved or recorded while the business profile disagrees with itself (devaicon:
// Sharjah, Pakistan, a UAE phone) only when its text shows the address, city, country or phone; a new journalist request raises one alert. Real Postgres (PGlite); the engine is a fake; nothing is sent.

const st = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, upserts: [] as { table: string; filters: { columnName: string; value: unknown }[]; data: Record<string, unknown> }[] }));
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
    siteRows: vi.fn(async (table: string) => st.tables[table] ?? []),
    insertRows: vi.fn(async () => true),
    updateRows: vi.fn(async () => true),
    deleteRows: vi.fn(async () => true),
    upsertRow: vi.fn(async (table: string, filters: { columnName: string; value: unknown }[], data: Record<string, unknown>) => (st.upserts.push({ table, filters, data }), undefined)),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const { afterLinkBuilderCallback, newExpertRequests } = await import('../src/services/brandLinks');
const { setMxLookup } = await import('../src/services/mail');
vi.setConfig({ testTimeout: 30_000 });

const DOMAIN = 'brandp5.test';
const SITE_ID = `site_${DOMAIN.replace(/\./g, '-')}`;
let app: FastifyInstance;
let c: Awaited<ReturnType<typeof signUp>>['c'];
let orgId = '';
let siteId = '';
const base = () => `/api/orgs/${orgId}/sites/${siteId}/link-building`;
const PAGE = `https://${DOMAIN}/ai-services`;
const steps = [{ step: 0, waitDays: 0, subject: 'Your AI tools list', body: `Hello, I read "AI tools for support teams" on your site. Our page ${PAGE} covers custom AI. Would you consider adding it to your list?\n\nSara Khan, Brand Co` }];
const row = (d: string) => ({ site_id: SITE_ID, domain: DOMAIN, prospect_domain: d, type: 'resource', status: 'drafted', score: 50, fit: 0.7, fit_reason: '', checks_json: '{}', page_url: `https://${d}/ai-tools`, page_title: 'AI tools for support teams',
  evidence: 'AI tools for support teams', contacts_json: JSON.stringify([{ email: `editor@${d}`, kind: 'editorial', own: true }]), contact_email: `editor@${d}`, contact_form_url: '', country: 'PK', language: 'en', target_url: PAGE, target_reason: '', anchor_hint: 'brand',
  anchor_text: 'Brand Co', sequence_json: JSON.stringify(steps.map((x) => ({ step: x.step, wait_days: 0, subject: x.subject, body: x.body }))), deadline: '', drafted_at: '2026-12-10T00:00:00.000Z', checked_at: '2026-12-10T00:00:00.000Z' });
const BAD = { site_id: SITE_ID, domain: DOMAIN, business_name: 'Brand Co', city: 'Sharjah', region: '', country_code: 'PK', phone: '+971 50 123 4567', author_bio: 'We build AI.', tagline: 'Custom AI for business', description: 'We build AI.' };

beforeAll(async () => {
  setMxLookup({ mx: async () => [{ exchange: 'mx.example.net', priority: 10 }], a: async () => [] });
  app = await buildApp();
  const u = await signUp(app, 'owner@brandp5.test');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@brandp5.test'));
  c = u.c;
  orgId = (await c.post('/api/orgs', { name: 'Brand Co' })).body.id;
  const [s] = await db.insert(schema.sites).values({ orgId, domain: DOMAIN, country: 'Pakistan', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active', services: ['Custom AI'], businessFacts: 'Custom AI for teams.' }).returning();
  siteId = s!.id;
  await db.insert(schema.mailboxes).values({ orgId, fromName: 'Brand Co', fromEmail: 'sara@brandp5.test', smtpHost: 'smtp.brandp5.test', imapHost: 'imap.brandp5.test', username: 'sara', secret: 'x', signatureName: 'Sara Khan', signatureTitle: 'Head of Sales', company: 'Brand Co', postalAddress: '1 Test Street, Lahore' });
  st.tables.linkOutreach = [row('one.example')];
  st.tables.prospects = [];
});
afterAll(async () => { await app.close(); });
beforeEach(() => { st.upserts.length = 0; });

describe('the business profile comes first (rules)', () => {
  it('an ordinary pitch is still approvable while the city, the country and the phone disagree (it signs with the mailbox sender)', async () => {
    st.tables.profiles = [BAD];
    const a = await c.post(`${base()}/approve`, { prospectDomain: 'one.example', type: 'resource', toEmail: 'editor@one.example', steps, consent: false });
    expect([a.status, a.body.code, a.body.message ?? a.body.error]).toEqual([200, undefined, undefined]);
  });
  it('refuses a pitch that shows the profile city while it disagrees, with the fix-the-profile step', async () => {
    st.tables.profiles = [BAD];
    st.tables.linkOutreach!.push(row('two.example'));
    const quoted = [{ ...steps[0]!, body: steps[0]!.body.replace('Sara Khan, Brand Co', 'Sara Khan, Brand Co, Sharjah') }];
    const m = await c.post(`${base()}/manual-sent`, { prospectDomain: 'two.example', type: 'resource', toEmail: 'editor@two.example', steps: quoted });
    expect(m.status).toBe(409);
    expect(m.body.code).toBe('profile_inconsistent');
    expect(m.body.message ?? m.body.error).toMatch(/Fix your business profile first/);
  });
  it('offers no brand link text to copy while it is held, and offers it once the profile agrees', async () => {
    st.tables.profiles = [BAD];
    let d = await c.get(base());
    expect(d.body.brandCopy).toMatchObject({ held: true, bio: '', tagline: '' });
    st.tables.profiles = [{ ...BAD, country_code: 'AE' }];
    d = await c.get(base());
    expect(d.body.brandCopy).toMatchObject({ held: false, bio: 'We build AI.', tagline: 'Custom AI for business' });
  });
});

describe('"I\'m listed" with the profile address (item 11)', () => {
  it('stores the address and the day it was marked listed', async () => {
    const r = await c.post(`${base()}/listings/github`, { status: 'listed', profileUrl: 'https://github.com/brandco/tool' });
    expect(r.status).toBe(200);
    const u = st.upserts.find((x) => x.table === 'listings')!;
    expect(u.data).toMatchObject({ status: 'listed', profile_url: 'https://github.com/brandco/tool' });
    expect(String(u.data.listed_at)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
  it('refuses the website itself as a profile address', async () => {
    const r = await c.post(`${base()}/listings/github`, { status: 'listed', profileUrl: `https://${DOMAIN}/about` });
    expect(r.status).toBe(400);
    expect(st.upserts.some((x) => x.table === 'listings')).toBe(false);
  });
});

describe('journalist requests (item 7)', () => {
  it('saves the topic watch list to the engine cache', async () => {
    const r = await c.patch(`${base()}/settings`, { pressTopics: ['AI', ' ai ', 'Software', 'UAE'] });
    expect(r.status).toBe(200);
    expect(r.body.pressTopics).toEqual(['ai', 'software', 'uae']);
    const u = st.upserts.find((x) => x.table === 'cache')!;
    expect(u.data).toMatchObject({ key: `lbtopics:${SITE_ID}`, kind: 'linkbld', value: '["ai","software","uae"]' });
  });
  it('AUDIT A-4: another company with an UNVERIFIED row of the same domain cannot overwrite the topics in the engine', async () => {
    const other = await signUp(app, 'admin@other-p5.test');
    await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'admin@other-p5.test'));
    const otherOrg = (await other.c.post('/api/orgs', { name: 'Other Co' })).body.id;
    const [dup] = await db.insert(schema.sites).values({ orgId: otherOrg, domain: DOMAIN, country: 'Pakistan', verificationToken: 'u' }).returning();
    const r = await other.c.patch(`/api/orgs/${otherOrg}/sites/${dup!.id}/link-building/settings`, { pressTopics: ['casino'] });
    expect(r.status).toBe(403);
    expect(st.upserts.filter((x) => x.table === 'cache')).toEqual([]);
  });
  it('raises one alert per new matching request, keyed by the request', async () => {
    const payload = { expert_requests_new: [{ prospect_domain: 'bsky.app', type: 'press', request: 'Looking for AI experts in the UAE', deadline: '2026-12-12', reply_by: 'bluesky' }, { nonsense: true }] };
    expect(newExpertRequests(payload)).toHaveLength(1);
    const n = await afterLinkBuilderCallback({ domain: DOMAIN }, payload, new Date('2026-12-11T09:00:00Z'));
    expect(n).toBe(1);
    const u = st.upserts.find((x) => x.table === 'consoleAlerts')!;
    expect(u.data).toMatchObject({ source: 'expert_request', kind: 'expert_request', severity: 'high', message_id: 'expert:press:bsky.app', status: 'open' });
    expect(u.filters.map((f) => f.value)).toEqual([SITE_ID, 'expert:press:bsky.app']);
  });
});
