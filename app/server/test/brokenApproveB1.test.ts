import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Launch gaps B1 (2026-12-16, backlinks spec item 1d): a broken-link pitch is re-checked when it is approved. Only a 404 / 410 at the end of
// the redirects, or a website with no DNS, counts as dead; a 5xx / timeout / bot wall = "could not confirm", nothing sent and the pitch
// stays ready; a dead page that opens again, or their page without the link, sets the pitch aside with a plain reason. Every read is a fake
// (setDeadLinkFetch); nothing leaves the machine. Real Postgres (PGlite); the engine's rows are an in-memory store.

const st = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }));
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
    updateRows: vi.fn(async (table: string, filters: { columnName: string; value: unknown }[], data: Record<string, unknown>) => {
      for (const r of st.tables[table] ?? []) if (filters.every((f) => String(r[f.columnName] ?? '') === String(f.value))) Object.assign(r, data);
      return true;
    }),
    deleteRows: vi.fn(async () => true),
    upsertRow: vi.fn(async () => true),
    siteAdmin: vi.fn(async (b: Record<string, unknown>) => ({ ok: true, action: String(b.action), affected: 1, error: null })),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const { setMxLookup } = await import('../src/services/mail');
const { setDeadLinkFetch, readDeadLink, pageStillLinks, recheckBrokenPitch } = await import('../src/services/deadLinkCheck');
const { brokenPitchOf, unconfirmedRecently, UNCONFIRMED_MAX } = await import('../src/services/linkBuilder');
vi.setConfig({ testTimeout: 30_000, hookTimeout: 120_000 });

// ---- the fake web: one answer per address (a function may throw like the real fetcher does) ----
type Ans = { status: number; location?: string; body?: string } | (() => never);
let web: Record<string, Ans> = {};
const reads: string[] = [];
const fake = async (url: string): Promise<Response> => {
  reads.push(url);
  const a = web[url];
  if (!a) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${new URL(url).hostname}`), { code: 'ENOTFOUND' });
  if (typeof a === 'function') return a();
  return new Response(a.status >= 300 && a.status < 400 ? null : (a.body ?? ''), { status: a.status, headers: a.location ? { location: a.location } : {} });
};
const throws = (msg: string, code = '') => () => {
  throw Object.assign(new Error(msg), code ? { code } : {});
};
const DEAD = 'https://oldtool.example.com/crm-guide';
const PAGE_URL = 'https://blog.example.org/best-crm-resources';
const pageWith = (href: string) => `<html><body><h1>Best CRM resources</h1><p>See <a href="${href}">the CRM guide</a> and <a href="/about">about</a>.</p></body></html>`;

describe('readDeadLink: what counts as dead', () => {
  beforeEach(() => {
    setDeadLinkFetch(fake);
    reads.length = 0;
  });
  it('404 and 410 are dead, also at the end of redirects', async () => {
    web = { [DEAD]: { status: 404 } };
    expect(await readDeadLink(DEAD)).toMatchObject({ state: 'dead', status: 404 });
    web = { 'http://oldtool.example.com/crm-guide': { status: 301, location: DEAD }, [DEAD]: { status: 302, location: '/gone' }, 'https://oldtool.example.com/gone': { status: 410 } };
    expect(await readDeadLink('http://oldtool.example.com/crm-guide')).toMatchObject({ state: 'dead', status: 410, finalUrl: 'https://oldtool.example.com/gone' });
    expect(reads).toEqual([DEAD, 'http://oldtool.example.com/crm-guide', DEAD, 'https://oldtool.example.com/gone']);
  });
  it('a website with no DNS is dead; a DNS server that did not answer is not', async () => {
    web = {};
    expect(await readDeadLink(DEAD)).toMatchObject({ state: 'dead', status: null });
    web = { [DEAD]: throws('getaddrinfo EAI_AGAIN oldtool.example.com', 'EAI_AGAIN') };
    expect((await readDeadLink(DEAD)).state).toBe('unsure');
  });
  it('a broken security certificate is dead, as for the engine (launch-gaps review M3)', async () => {
    for (const code of ['CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID', 'DEPTH_ZERO_SELF_SIGNED_CERT']) {
      web = { [DEAD]: throws('certificate problem', code) };
      expect(await readDeadLink(DEAD)).toMatchObject({ state: 'dead', status: null, why: `its security certificate is broken (${code})` });
    }
    web = { [DEAD]: throws('certificate has expired') };
    expect((await readDeadLink(DEAD)).state).toBe('dead');
  });
  it('every read has a total time limit, and the hops of one address share one (launch-gaps review L1)', async () => {
    const seen: number[] = [];
    setDeadLinkFetch(async (u, init) => {
      seen.push(Number(init.totalTimeoutMs));
      return fake(u);
    });
    web = { [DEAD]: { status: 301, location: 'https://oldtool.example.com/b' }, 'https://oldtool.example.com/b': { status: 404 } };
    await readDeadLink(DEAD);
    expect(seen.length).toBe(2);
    expect(seen.every((x) => x > 0 && x <= 20_000)).toBe(true);
    setDeadLinkFetch(fake);
  });
  it('a page that opens (also after a redirect) is alive', async () => {
    web = { [DEAD]: { status: 301, location: 'https://oldtool.example.com/crm' }, 'https://oldtool.example.com/crm': { status: 200, body: 'ok' } };
    expect(await readDeadLink(DEAD)).toMatchObject({ state: 'alive', status: 200, finalUrl: 'https://oldtool.example.com/crm' });
  });
  it('5xx, a timeout, a bot wall, a refused address and endless redirects are "could not confirm"', async () => {
    for (const a of [{ status: 503 }, { status: 500 }, { status: 403 }, { status: 429 }, throws('did not answer in time'), throws('That address is not a public address'), throws('connect ECONNREFUSED', 'ECONNREFUSED')] as Ans[]) {
      web = { [DEAD]: a };
      expect((await readDeadLink(DEAD)).state).toBe('unsure');
    }
    web = { [DEAD]: { status: 301, location: DEAD } };
    expect(await readDeadLink(DEAD)).toMatchObject({ state: 'unsure', why: 'it redirects too many times' });
    expect((await readDeadLink('not a url')).state).toBe('unsure');
  });
});

describe('pageStillLinks', () => {
  beforeEach(() => setDeadLinkFetch(fake));
  it('finds the link in any of its forms; says no only on a page it could read in full', async () => {
    web = { [PAGE_URL]: { status: 200, body: pageWith('http://oldtool.example.com/crm-guide/') } };
    expect(await pageStillLinks(PAGE_URL, DEAD)).toEqual({ state: 'yes' });
    web = { [PAGE_URL]: { status: 200, body: pageWith('https://another.example.com/') } };
    expect(await pageStillLinks(PAGE_URL, DEAD)).toEqual({ state: 'no' });
    web = { [PAGE_URL]: { status: 200, body: '<html><title>Just a moment...</title><a href="/x">x</a></html>' } };
    expect((await pageStillLinks(PAGE_URL, DEAD)).state).toBe('unknown');
    web = { [PAGE_URL]: { status: 200, body: '<div id="root"></div><script src="/app.js"></script>' } };
    expect((await pageStillLinks(PAGE_URL, DEAD)).state).toBe('unknown');
    web = { [PAGE_URL]: { status: 410 } };
    expect(await pageStillLinks(PAGE_URL, DEAD)).toEqual({ state: 'gone', status: 410 });
    web = { [PAGE_URL]: { status: 503 } };
    expect((await pageStillLinks(PAGE_URL, DEAD)).state).toBe('unknown');
  });
});

describe('recheckBrokenPitch / brokenPitchOf', () => {
  beforeEach(() => setDeadLinkFetch(fake));
  it('a broken-link pitch is the type, or the dead-link angle with the dead address on the row', () => {
    expect(brokenPitchOf({ type: 'broken', checks_json: JSON.stringify({ dead: { url: DEAD } }), page_url: PAGE_URL })).toEqual({ deadUrl: DEAD, pageUrl: PAGE_URL });
    expect(brokenPitchOf({ type: 'resource', checks_json: JSON.stringify({ angle: 'broken', dead: { url: DEAD } }), page_url: PAGE_URL })).toEqual({ deadUrl: DEAD, pageUrl: PAGE_URL });
    expect(brokenPitchOf({ type: 'resource', checks_json: JSON.stringify({ dead: { url: DEAD } }), page_url: PAGE_URL })).toBeNull();
    expect(brokenPitchOf({ type: 'broken', checks_json: '{}', page_url: PAGE_URL })).toBeNull();
  });
  it('the words of each outcome are plain', async () => {
    web = { [DEAD]: { status: 200 } };
    const v = await recheckBrokenPitch(DEAD, PAGE_URL);
    expect(v).toMatchObject({ ok: false, action: 'set_aside', code: 'dead_link_alive' });
    expect(JSON.stringify(v)).not.toMatch(/[—–“”‘’]/);
  });
});

// ---- through the approve route ----
const DOMAIN = 'b1broken.test';
const SITE_ID = `site_${DOMAIN.replace(/\./g, '-')}`;
const OUR = `https://${DOMAIN}/crm-guide`;
let app: FastifyInstance;
let c: Awaited<ReturnType<typeof signUp>>['c'];
let orgId = '';
let siteId = '';
const body = (sign: string) => `Hello, your page "Best CRM resources" links to "the CRM guide", which no longer opens. Our guide ${OUR} covers the same ground. Would it work as a replacement?\n\n${sign}, Broken Co`;
const steps = [{ step: 0, waitDays: 0, subject: 'A dead link on your CRM resources page', body: body('Sara Khan') }];
const row = (d: string, o: Record<string, unknown> = {}) => ({ site_id: SITE_ID, domain: DOMAIN, prospect_domain: d, type: 'broken', status: 'drafted', score: 50, fit: 0.7, fit_reason: '',
  checks_json: JSON.stringify({ dead: { url: DEAD, anchor: 'the CRM guide', competitor: 'oldtool.example.com' } }), page_url: `https://${d}/best-crm-resources`, page_title: 'Best CRM resources',
  evidence: `Dead link on their page: "the CRM guide" -> ${DEAD}`, contacts_json: JSON.stringify([{ email: `editor@${d}`, kind: 'editorial', own: true }]), contact_email: `editor@${d}`, contact_form_url: '',
  country: 'PK', language: 'en', target_url: OUR, target_reason: '', anchor_hint: 'brand', anchor_text: 'Broken Co', sequence_json: JSON.stringify([{ step: 0, wait_days: 0, subject: steps[0]!.subject, body: body('{{sender}}') }]),
  deadline: '', drafted_at: '2026-12-10T00:00:00.000Z', checked_at: '2026-12-10T00:00:00.000Z', ...o });
const approve = (d: string) => c.post(`/api/orgs/${orgId}/sites/${siteId}/link-building/approve`, { prospectDomain: d, type: 'broken', toEmail: `editor@${d}`, steps, consent: false });
const outreach = (d: string) => st.tables.linkOutreach!.find((r) => r.prospect_domain === d)!;
const seqFor = (d: string) => db.query.outreachSequences.findFirst({ where: and(eq(schema.outreachSequences.orgId, orgId), eq(schema.outreachSequences.prospectDomain, d)) });

beforeAll(async () => {
  setMxLookup({ mx: async () => [{ exchange: 'mx.example.net', priority: 10 }], a: async () => [] });
  setDeadLinkFetch(fake);
  app = await buildApp();
  const u = await signUp(app, 'owner@b1broken.test');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@b1broken.test'));
  c = u.c;
  orgId = (await c.post('/api/orgs', { name: 'Broken Co' })).body.id;
  const [s] = await db.insert(schema.sites).values({ orgId, domain: DOMAIN, country: 'Pakistan', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active', services: ['CRM implementation'], businessFacts: 'CRM implementation for support teams.' }).returning();
  siteId = s!.id;
  await db.insert(schema.mailboxes).values({ orgId, fromName: 'Broken Co', fromEmail: 'sara@b1broken.test', smtpHost: 'smtp.b1broken.test', imapHost: 'imap.b1broken.test', username: 'sara', secret: 'x', signatureName: 'Sara Khan', signatureTitle: 'Head of Sales', company: 'Broken Co', postalAddress: '1 Test Street, Lahore' });
  st.tables.linkOutreach = [row('stilldead.example'), row('back.example'), row('removed.example'), row('flaky.example'), row('blocked.example')];
  st.tables.prospects = [];
  st.tables.profiles = [{ site_id: SITE_ID, domain: DOMAIN, business_name: 'Broken Co' }];
});
afterAll(async () => {
  setDeadLinkFetch(null);
  await app.close();
});

describe('Approve re-checks the dead link (launch gaps B1)', () => {
  it('still dead and still on their page: approved, the sequence waits for the sender', async () => {
    web = { [DEAD]: { status: 404 }, 'https://stilldead.example/best-crm-resources': { status: 200, body: pageWith(DEAD) } };
    const r = await approve('stilldead.example');
    expect(r.status).toBe(200);
    expect((await seqFor('stilldead.example'))!.status).toBe('scheduled');
  });
  it('the dead page opens again: refused, the pitch set aside with the reason, nothing scheduled', async () => {
    web = { [DEAD]: { status: 200, body: 'back' } };
    const r = await approve('back.example');
    expect([r.status, r.body.code]).toEqual([409, 'dead_link_alive']);
    expect(r.body.error ?? r.body.message).toMatch(/link on their page works again/);
    expect(outreach('back.example')).toMatchObject({ status: 'not_fit', reason_code: 'page_changed' });
    expect(String(outreach('back.example').fit_reason)).toMatch(/^the dead link is no longer dead/);
    expect(await seqFor('back.example')).toBeUndefined();
  });
  it('their page no longer has the dead link: set aside', async () => {
    web = { [DEAD]: { status: 410 }, 'https://removed.example/best-crm-resources': { status: 200, body: pageWith('https://another.example.com/') } };
    const r = await approve('removed.example');
    expect([r.status, r.body.code]).toEqual([409, 'dead_link_removed']);
    expect(outreach('removed.example')).toMatchObject({ status: 'not_fit', reason_code: 'page_changed', fit_reason: 'the dead link is no longer on their page (checked when the pitch was approved)' });
  });
  it('a 5xx on the dead page: "could not confirm", nothing sent, the pitch stays ready', async () => {
    web = { [DEAD]: { status: 503 } };
    const r = await approve('flaky.example');
    expect([r.status, r.body.code]).toEqual([409, 'dead_link_unconfirmed']);
    expect(outreach('flaky.example').status).toBe('drafted');
    expect(await seqFor('flaky.example')).toBeUndefined();
    // later the server answers 404 again: the same approval goes through
    web = { [DEAD]: { status: 404 }, 'https://flaky.example/best-crm-resources': { status: 200, body: pageWith(DEAD) } };
    expect((await approve('flaky.example')).status).toBe(200);
  });
  it('an unconfirmed check is recorded on the row; the automatic mode leaves it alone for 24 hours; after several over days it is set aside with the reason (launch-gaps review M3)', async () => {
    st.tables.linkOutreach!.push(row('unsure.example'));
    web = { [DEAD]: { status: 503 } };
    const r1 = await approve('unsure.example');
    expect([r1.status, r1.body.code]).toEqual([409, 'dead_link_unconfirmed']);
    const ck1 = JSON.parse(String(outreach('unsure.example').checks_json)).approve_check;
    expect(ck1).toMatchObject({ code: 'dead_link_unconfirmed', n: 1 });
    expect(ck1.why).toMatch(/503/);
    expect(outreach('unsure.example').status).toBe('drafted');
    expect(unconfirmedRecently(outreach('unsure.example') as never)).toBe(true);
    expect(unconfirmedRecently(outreach('unsure.example') as never, Date.now() + 25 * 3600_000)).toBe(false);
    // checks on the same day never set it aside (it needs several over days)
    for (let i = 0; i < UNCONFIRMED_MAX; i++) await approve('unsure.example');
    expect(outreach('unsure.example').status).toBe('drafted');
    // the first unconfirmed check was four days ago: the next one sets it aside, with the reason in plain words
    const ck = JSON.parse(String(outreach('unsure.example').checks_json));
    outreach('unsure.example').checks_json = JSON.stringify({ ...ck, approve_check: { ...ck.approve_check, first_at: new Date(Date.now() - 4 * 864e5).toISOString() } });
    const r2 = await approve('unsure.example');
    expect([r2.status, r2.body.code]).toEqual([409, 'dead_link_unconfirmed']);
    expect(r2.body.error ?? r2.body.message).toMatch(/set aside/);
    expect(outreach('unsure.example')).toMatchObject({ status: 'not_fit' });
    expect(String(outreach('unsure.example').fit_reason)).toMatch(/^the dead link could not be confirmed as still dead: \d+ checks over 4 days/);
    expect(await seqFor('unsure.example')).toBeUndefined();
  });
  it('their page blocks our read: the dead-link reading alone decides', async () => {
    web = { [DEAD]: { status: 404 }, 'https://blocked.example/best-crm-resources': { status: 403 } };
    expect((await approve('blocked.example')).status).toBe(200);
  });
});
