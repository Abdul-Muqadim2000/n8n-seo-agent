import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// FX-A (independent review of the backlinks upgrade, 2026-12-10): R-6 an edited pitch waits for a person's Approve in automatic mode, and the
// gate re-run on save knows the facts and the business name; R-7 a {{token}} nobody fills is held; R-17 only a written pitch is approved;
// R-5 a "do it yourself" step is marked done or not for us. Real Postgres (PGlite); the engine is an in-memory fake; nothing is sent.

const st = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, admin: [] as Record<string, unknown>[], updates: [] as { table: string; filters: { columnName: string; value: unknown }[]; data: Record<string, unknown> }[] }));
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
      st.updates.push({ table, filters, data });
      for (const r of st.tables[table] ?? []) if (filters.every((f) => String(r[f.columnName] ?? '') === String(f.value))) Object.assign(r, data);
      return true;
    }),
    deleteRows: vi.fn(async () => true),
    upsertRow: vi.fn(async () => true),
    siteAdmin: vi.fn(async (b: Record<string, unknown>) => (st.admin.push(b), { ok: true, action: String(b.action), affected: 1, error: null })),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const { setMxLookup } = await import('../src/services/mail');
const { autoApproveTick } = await import('../src/services/outreachJobs');
const { linkSummary } = await import('../src/services/linkBuilder');
vi.setConfig({ testTimeout: 30_000 });

const DOMAIN = 'fxaqueue.test';
const SITE_ID = `site_${DOMAIN.replace(/\./g, '-')}`;
let app: FastifyInstance;
let c: Awaited<ReturnType<typeof signUp>>['c'];
let orgId = '';
let siteId = '';
let mailboxId = '';
const base = () => `/api/orgs/${orgId}/sites/${siteId}/link-building`;
const PAGE = `https://${DOMAIN}/crm-services`;
const first = (sign: string, extra = '') => `Hello, I read "CRM tools for support teams" on your site. ${extra}Our page ${PAGE} covers the CRM side. Would you consider adding it to your list?\n\n${sign}, Queue Co`;
const seq = (sign: string, extra = '') => [
  { step: 0, wait_days: 0, subject: 'Your CRM tools list', body: first(sign, extra) },
  { step: 1, wait_days: 4, subject: '', body: `A short follow-up on ${PAGE}. Would it fit your list?\n\n${sign}` },
];
const row = (d: string, o: Record<string, unknown> = {}) => ({ site_id: SITE_ID, domain: DOMAIN, prospect_domain: d, type: 'resource', status: 'drafted', score: 50, fit: 0.7, fit_reason: '', checks_json: '{}',
  page_url: `https://${d}/crm-tools-for-support-teams`, page_title: 'CRM tools for support teams', evidence: '', contacts_json: JSON.stringify([{ email: `editor@${d}`, kind: 'editorial', own: true }]), contact_email: `editor@${d}`, contact_form_url: '',
  country: 'PK', language: 'en', target_url: PAGE, target_reason: '', anchor_hint: 'brand', anchor_text: 'Queue Co', sequence_json: JSON.stringify(seq('{{sender}}')), deadline: '', drafted_at: '2026-12-10T00:00:00.000Z', checked_at: '2026-12-10T00:00:00.000Z', ...o });
const stepsOf = (d: string) => JSON.parse(String(st.tables.linkOutreach!.find((r) => r.prospect_domain === d)!.sequence_json)).map((x: { step: number; wait_days: number; subject: string; body: string }) => ({ step: x.step, waitDays: x.wait_days, subject: x.subject, body: x.body }));
const approve = (d: string, steps = stepsOf(d)) => c.post(`${base()}/approve`, { prospectDomain: d, type: 'resource', toEmail: `editor@${d}`, steps, consent: false });
const seqOf = async (id: string) => (await db.query.outreachSequences.findFirst({ where: eq(schema.outreachSequences.id, id) }))!;
const setMailboxName = (signatureName: string, fromName: string) => db.update(schema.mailboxes).set({ signatureName, fromName }).where(eq(schema.mailboxes.id, mailboxId));

const auto = async (on: boolean) => db.update(schema.sites).set({ linkSettings: on ? { mode: 'auto', autoDailyMax: 30 } : {} }).where(eq(schema.sites.id, siteId));
const seqFor = (d: string) => db.query.outreachSequences.findFirst({ where: and(eq(schema.outreachSequences.orgId, orgId), eq(schema.outreachSequences.prospectDomain, d)) });
const log = { info: () => {}, warn: () => {}, error: () => {} };
const todoRow = (d: string, o: Record<string, unknown> = {}) => row(d, { type: 'gap', status: 'todo', reason_code: 'gap_listing', sequence_json: '', contacts_json: '[]', contact_email: '', fit_reason: 'Suggest your business through their form.', ...o });

beforeAll(async () => {
  setMxLookup({ mx: async () => [{ exchange: 'mx.example.net', priority: 10 }], a: async () => [] });
  app = await buildApp();
  const u = await signUp(app, 'owner@fxaqueue.test');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@fxaqueue.test'));
  c = u.c;
  orgId = (await c.post('/api/orgs', { name: 'Queue Co' })).body.id;
  const [s] = await db.insert(schema.sites).values({ orgId, domain: DOMAIN, country: 'Pakistan', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active', services: ['CRM implementation'], businessFacts: 'CRM implementation for support teams. 40 clients in Pakistan.' }).returning();
  siteId = s!.id;
  const [mb] = await db.insert(schema.mailboxes).values({ orgId, fromName: 'Queue Co', fromEmail: 'sara@fxaqueue.test', smtpHost: 'smtp.fxaqueue.test', imapHost: 'imap.fxaqueue.test', username: 'sara', secret: 'x', signatureName: 'Sara Khan', signatureTitle: 'Head of Sales', company: 'Queue Co', postalAddress: '1 Test Street, Lahore' }).returning();
  mailboxId = mb!.id;
  const held = { status: 'needs_edit', fit_reason: 'held for your edit: needs you: [Owner: confirm the client count]', sequence_json: JSON.stringify(seq('{{sender}}', 'We serve [Owner: confirm the client count] teams. ')) };
  st.tables.linkOutreach = [
    row('edited.example', held), row('claim.example', held), row('label.example', held), row('plain.example'),
    row('token.example', { sequence_json: JSON.stringify([{ step: 0, wait_days: 0, subject: 'Your CRM tools list', body: first('{{sender}}').replace('Hello,', 'Hi {{first_name}},') }]) }),
    todoRow('list1.example'), todoRow('list2.example'), todoRow('list3.example'),
    row('left.example', { status: 'not_fit', fit_reason: 'sells posts or links' }), row('nocontact.example', { status: 'needs_contact', contacts_json: '[]', contact_email: '' }),
  ];
  st.tables.prospects = [];
  st.tables.profiles = [{ site_id: SITE_ID, domain: DOMAIN, business_name: 'Queue Co' }];
});
afterAll(async () => { await app.close(); });
const cleared = (d: string) => stepsOf(d).map((x: { body: string }) => ({ ...x, body: x.body.replace('We serve [Owner: confirm the client count] teams. ', '') }));
const save = (d: string, steps: unknown) => c.patch(`${base()}/drafts`, { prospectDomain: d, type: 'resource', steps });

describe('an edited pitch waits for a person in automatic mode (R-6)', () => {
  it('"Save changes" clears the holds and marks the row edited; the automatic mode leaves it; Approve sends it', async () => {
    const r = await save('edited.example', cleared('edited.example'));
    expect(r.body).toMatchObject({ ok: true, status: 'drafted', held: [] });
    expect(String(st.tables.linkOutreach!.find((x) => x.prospect_domain === 'edited.example')!.fit_reason)).toMatch(/^edited by you/);
    await auto(true);
    await autoApproveTick(log);
    await auto(false);
    expect(await seqFor('edited.example')).toBeUndefined();
    expect(await seqFor('plain.example')).toBeDefined();   // an engine-drafted pitch still goes in automatic mode
    const a = await approve('edited.example');
    expect(a.status).toBe(200);
    expect((await seqOf(a.body.id)).approvedAt).toBeTruthy();
  });
  it('the gate re-run on save checks the business facts: a client count the facts do not carry stays held', async () => {
    const steps = stepsOf('claim.example').map((x: { body: string }) => ({ ...x, body: x.body.replace('We serve [Owner: confirm the client count] teams. ', 'We serve 500 clients. ') }));
    const r = await save('claim.example', steps);
    expect(r.body.status).toBe('needs_edit');
    expect(r.body.held.join(' ')).toMatch(/needs your confirmation: "500 clients"/);
    const ok = stepsOf('claim.example').map((x: { body: string }) => ({ ...x, body: x.body.replace(/We serve .*? teams\. |We serve 500 clients\. /, 'We serve 40 clients. ') }));
    expect((await save('claim.example', ok)).body.status).toBe('drafted');
  });
  it('the gate re-run on save knows the business name: the domain label is not it', async () => {
    const steps = stepsOf('label.example').map((x: { body: string }) => ({ ...x, body: x.body.replace('We serve [Owner: confirm the client count] teams. ', 'Fxaqueue builds CRM setups. ') }));
    const r = await save('label.example', steps);
    expect(r.body.status).toBe('needs_edit');
    expect(r.body.held.join(' ')).toMatch(/writes the business name as "fxaqueue"; it is "Queue Co"/);
  });
});

describe('a template token nobody fills is never sent (R-7)', () => {
  it('approve holds "{{first_name}}"', async () => {
    const r = await approve('token.example');
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('draft_held');
    expect(JSON.stringify(r.body)).toMatch(/first_name/);
  });
});

describe('only a written pitch is approved (R-17)', () => {
  it('a to-do, a site left out and one with no address are refused, whatever text comes with them', async () => {
    const text = stepsOf('plain.example');
    for (const d of ['list1.example', 'left.example', 'nocontact.example']) {
      const type = d.startsWith('list') ? 'gap' : 'resource';
      const r = await c.post(`${base()}/approve`, { prospectDomain: d, type, toEmail: `editor@${d}`, steps: text, consent: false });
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('not_written');
      expect(await seqFor(d)).toBeUndefined();
    }
  });
});

describe('a "do it yourself" step is marked done or not for us (R-5)', () => {
  const mark = (d: string, action: string) => c.post(`${base()}/todo`, { prospectDomain: d, type: 'gap', action });
  it('the steps promise no weekly check of their page', async () => {
    const lb = (await c.get(base())).body;
    expect(lb.todo.map((x: { prospectDomain: string }) => x.prospectDomain).sort()).toEqual(['list1.example', 'list2.example', 'list3.example']);
    expect(JSON.stringify(lb.todo)).not.toMatch(/check (the page )?every week/i);
    expect(JSON.stringify(lb.todo)).toMatch(/press Done/);
  });
  it('Done and Not for us leave the list, the funnel and the recommendation count; a second mark is refused', async () => {
    expect((await mark('list1.example', 'done')).body).toMatchObject({ ok: true, status: 'done' });
    expect((await mark('list2.example', 'not_for_us')).body).toMatchObject({ ok: true, status: 'not_fit' });
    const l2 = st.tables.linkOutreach!.find((x) => x.prospect_domain === 'list2.example')!;
    expect(l2).toMatchObject({ status: 'not_fit', reason_code: 'client_declined' });
    expect((await mark('list1.example', 'done')).body.code).toBe('not_todo');
    expect((await mark('list3.example', 'later')).status).toBe(400);
    const lb = (await c.get(base())).body;
    expect(lb.todo.map((x: { prospectDomain: string }) => x.prospectDomain)).toEqual(['list3.example']);
    expect(lb.funnel.todo).toBe(1);
    const org = (await db.query.organizations.findFirst({ where: eq(schema.organizations.id, orgId) }))!;
    const site = (await db.query.sites.findFirst({ where: eq(schema.sites.id, siteId) }))!;
    expect((await linkSummary(org, site)).todo).toBe(1);
  });
});
