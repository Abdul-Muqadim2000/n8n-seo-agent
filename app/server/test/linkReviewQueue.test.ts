import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// BL-A (backlinks upgrade 2026-12-10, P2-1 / P2-2 / P2-3 / P2-8): the review queue lets a person approve, edit and record a pitch. Production
// had 0 conversations ever: every draft held for "[Your name]", two approvals refused with no trace, edits never saved, "I sent it myself"
// refusing every held row. Real Postgres (PGlite, every migration); the engine is an in-memory fake; no DNS, nothing is sent. Synthetic data.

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
vi.setConfig({ testTimeout: 30_000 });

const DOMAIN = 'queue.test';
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

beforeAll(async () => {
  setMxLookup({ mx: async () => [{ exchange: 'mx.example.net', priority: 10 }], a: async () => [] });
  app = await buildApp();
  const u = await signUp(app, 'owner@queue.test');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@queue.test'));
  c = u.c;
  orgId = (await c.post('/api/orgs', { name: 'Queue Co' })).body.id;
  const [s] = await db.insert(schema.sites).values({ orgId, domain: DOMAIN, country: 'Pakistan', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active', services: ['Copilot Studio AI agents', 'CRM implementation'] }).returning();
  siteId = s!.id;
  const [mb] = await db.insert(schema.mailboxes).values({ orgId, fromName: 'Queue Co', fromEmail: 'sara@queue.test', smtpHost: 'smtp.queue.test', imapHost: 'imap.queue.test', username: 'sara', secret: 'x', signatureName: 'Sara Khan', signatureTitle: 'Head of Sales', company: 'Queue Co', postalAddress: '1 Test Street, Lahore' }).returning();
  mailboxId = mb!.id;
  st.tables.linkOutreach = [
    row('slot.example'),
    row('legacy.example', { status: 'needs_edit', fit_reason: 'held for your edit: needs you: [Your name]', sequence_json: JSON.stringify(seq('[Your name]')) }),
    row('noname.example'),
    row('own.example', { sequence_json: JSON.stringify(seq('{{sender}}', 'We also build Copilot Studio AI agents. ')) }),
    row('bracket.example', { status: 'needs_edit', fit_reason: 'held for your edit: needs you: [Owner: confirm the client count]', sequence_json: JSON.stringify(seq('{{sender}}', 'We serve [Owner: confirm the client count] teams. ')) }),
    row('edit.example', { status: 'needs_edit', fit_reason: 'held for your edit: needs you: [Owner: confirm the client count]', sequence_json: JSON.stringify(seq('{{sender}}', 'We serve [Owner: confirm the client count] teams. ')) }),
    row('manual.example', { status: 'needs_edit', fit_reason: 'held for your edit: needs you: [Owner: confirm the client count]', sequence_json: JSON.stringify(seq('[Your name]', 'We serve [Owner: confirm the client count] teams. ')) }),
    row('rival.example', { status: 'needs_edit', fit_reason: 'held for your edit: a competing provider: their page sells what you sell (crm)' }),
    row('auto.example', { status: 'needs_edit', fit_reason: 'held for your edit: needs you: [Your name]', sequence_json: JSON.stringify(seq('[Your name]')) }),
  ];
  st.tables.prospects = [];
});
afterAll(async () => { await app.close(); });

describe('the sender slot is filled from the mailbox (contract 1, P2-1)', () => {
  it('approve signs {{sender}} with the mailbox\'s signature name and title: no slot goes out', async () => {
    const r = await approve('slot.example');
    expect(r.status).toBe(200);
    const q = await seqOf(r.body.id);
    expect(q.steps[0]!.body).toMatch(/Sara Khan, Head of Sales, Queue Co$/);
    expect(JSON.stringify(q.steps)).not.toMatch(/\{\{sender\}\}|\[Your name\]/);
  });
  it('a pitch held only for the legacy [Your name] is approvable: the name is filled before the gate', async () => {
    const r = await approve('legacy.example');
    expect(r.status).toBe(200);
    expect((await seqOf(r.body.id)).steps[1]!.body).toMatch(/Sara Khan, Head of Sales$/);
  });
  it('the site\'s own service name ("Copilot Studio") is not held as an AI tell', async () => {
    expect((await approve('own.example')).status).toBe(200);
  });
  it('a mailbox with no name refuses with sender_name_missing, never sends the slot', async () => {
    await setMailboxName('', '');
    const r = await approve('noname.example');
    await setMailboxName('Sara Khan', 'Queue Co');
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('sender_name_missing');
    expect(await db.query.outreachSequences.findFirst({ where: and(eq(schema.outreachSequences.orgId, orgId), eq(schema.outreachSequences.prospectDomain, 'noname.example')) })).toBeUndefined();
  });
  it('automatic mode takes a row held only for the name, and signs it', async () => {
    await db.update(schema.sites).set({ linkSettings: { mode: 'auto', autoDailyMax: 30 } }).where(eq(schema.sites.id, siteId));
    const log = { info: () => {}, warn: () => {}, error: () => {} };
    await autoApproveTick(log);
    await db.update(schema.sites).set({ linkSettings: {} }).where(eq(schema.sites.id, siteId));
    const q = await db.query.outreachSequences.findFirst({ where: and(eq(schema.outreachSequences.orgId, orgId), eq(schema.outreachSequences.prospectDomain, 'auto.example')) });
    expect(q?.steps[0]!.body).toMatch(/Sara Khan, Head of Sales, Queue Co$/);
    // the held rows with other holds stay for a person
    expect(await db.query.outreachSequences.findFirst({ where: and(eq(schema.outreachSequences.orgId, orgId), eq(schema.outreachSequences.prospectDomain, 'bracket.example')) })).toBeUndefined();
  });
});

describe('a refusal leaves a trace (P2-8)', () => {
  it('a held approval answers its reasons and writes an outreach.refused audit event', async () => {
    const r = await approve('bracket.example');
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('draft_held');
    const ev = (await db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.orgId, orgId), eq(schema.auditEvents.action, 'outreach.refused'))));
    expect(ev.length).toBeGreaterThan(0);
    expect(ev.at(-1)!.details).toMatchObject({ route: 'approve', refusal: 'draft_held', prospectDomain: 'bracket.example' });
    expect(JSON.stringify(ev.at(-1)!.details)).toMatch(/needs you/);
  });
});

describe('an edit is saved back to the engine (P2-2)', () => {
  it('an edit that clears every hold makes the pitch ready (drafted), keeps the sender as a slot', async () => {
    const steps = stepsOf('edit.example').map((x: { body: string }) => ({ ...x, body: x.body.replace('We serve [Owner: confirm the client count] teams. ', '').replace('{{sender}}', '[Your name]') }));
    const r = await c.patch(`${base()}/drafts`, { prospectDomain: 'edit.example', type: 'resource', steps });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, status: 'drafted', held: [] });
    const u = st.updates.at(-1)!;
    expect(u.table).toBe('linkOutreach');
    expect(u.filters.map((f) => f.columnName)).toEqual(['site_id', 'prospect_domain', 'type']);
    expect(u.data.status).toBe('drafted');
    expect(String(u.data.sequence_json)).toMatch(/\{\{sender\}\}, Queue Co/);
    expect(String(u.data.sequence_json)).not.toMatch(/Owner: confirm|\[Your name\]/);
  });
  it('an edit that leaves a hold stays needs_edit with the new reasons', async () => {
    const r = await c.patch(`${base()}/drafts`, { prospectDomain: 'bracket.example', type: 'resource', steps: stepsOf('bracket.example') });
    expect(r.body.status).toBe('needs_edit');
    expect(r.body.held.join(' ')).toMatch(/needs you: \[Owner: confirm the client count\]/);
    expect(String(st.tables.linkOutreach!.find((x) => x.prospect_domain === 'bracket.example')!.fit_reason)).toMatch(/^held for your edit: needs you/);
  });
  it('a hold about the recipient survives any edit', async () => {
    const r = await c.patch(`${base()}/drafts`, { prospectDomain: 'rival.example', type: 'resource', steps: stepsOf('rival.example') });
    expect(r.body.status).toBe('needs_edit');
    expect(r.body.held.join(' ')).toMatch(/competing provider/);
    expect((await approve('rival.example')).body.code).toBe('draft_held');
  });
});

describe('"I sent it myself" takes the edited text of a held pitch (P2-2)', () => {
  it('records a held row once the person cleared its holds, signed with the mailbox\'s name', async () => {
    const steps = stepsOf('manual.example').map((x: { body: string }) => ({ ...x, body: x.body.replace('We serve [Owner: confirm the client count] teams. ', '') }));
    const before = await c.post(`${base()}/manual-sent`, { prospectDomain: 'manual.example', type: 'resource', toEmail: 'editor@manual.example' });
    expect(before.body.code).toBe('draft_held');   // the stored text still holds the bracket
    const r = await c.post(`${base()}/manual-sent`, { prospectDomain: 'manual.example', type: 'resource', toEmail: 'editor@manual.example', steps });
    expect(r.status).toBe(200);
    const q = await seqOf(r.body.id);
    expect(q.manual).toBe(true);
    expect(q.steps[0]!.body).toMatch(/Sara Khan, Head of Sales, Queue Co$/);
  });
  it('never records a pitch to a competitor', async () => {
    const r = await c.post(`${base()}/manual-sent`, { prospectDomain: 'rival.example', type: 'resource', toEmail: 'editor@rival.example', steps: stepsOf('rival.example') });
    expect(r.body.code).toBe('draft_held');
  });
});

describe('the board shows why a pitch is held', () => {
  it('a held card carries its reasons; the missing name is not one when the mailbox signs', async () => {
    const lb = (await c.get(base())).body;
    const b = lb.drafts.find((x: { prospectDomain: string }) => x.prospectDomain === 'bracket.example');
    expect(b.held).toEqual(['needs you: [Owner: confirm the client count]']);
  });
});
