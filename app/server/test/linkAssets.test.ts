import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CmsHttpRequest, CmsHttpResponse } from '../src/services/cms/http';

// R3-P6 (backlinks round 3, items 6 and 8): the monthly data report and free tool plan on Link building. Read, approve (a held draft only
// with "I read the reasons"), dismiss / reopen, the address it went live at (on the website only), and the approved report sent to the
// CMS as a DRAFT: never live, and a page already live under the same slug is never touched. Real Postgres (PGlite); the engine's table is
// an in-memory fake; the CMS is a fake WordPress; nothing is sent anywhere.

const st = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, updates: [] as { table: string; data: Record<string, unknown> }[] }));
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
  process.env.MAILBOX_KEY = process.env.MAILBOX_KEY || 'a'.repeat(64);
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  return {
    ...real,
    rows: vi.fn(async () => []),
    siteRows: vi.fn(async (table: string, domain: string, q: { extra?: { columnName: string; value: unknown }[] } = {}) =>
      (st.tables[table] ?? []).filter((r) => r.domain === domain && (q.extra ?? []).every((e) => String(r[e.columnName] ?? '') === String(e.value)))),
    updateRows: vi.fn(async (table: string, filters: { columnName: string; value: unknown }[], data: Record<string, unknown>) => {
      st.updates.push({ table, data });
      for (const r of st.tables[table] ?? []) if (filters.every((f) => String(r[f.columnName] ?? '') === String(f.value))) Object.assign(r, data);
      return true;
    }),
    insertRows: vi.fn(async () => true),
    upsertRow: vi.fn(async () => true),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const { seal } = await import('../src/lib/secretBox');
const { setCmsTransport } = await import('../src/services/cms/http');
vi.setConfig({ testTimeout: 30_000 });

const DOMAIN = 'assets-co.test';
const SID = `site_${DOMAIN.replace(/\./g, '-')}`;
const M = '2026-12';
let app: FastifyInstance;
let c: Awaited<ReturnType<typeof signUp>>['c'];
let orgId = '';
let siteId = '';
let connId = '';
const sent: CmsHttpRequest[] = [];
const posts = new Map<string, { id: number; slug: string; status: string }>();
const base = () => `/api/orgs/${orgId}/sites/${siteId}/link-building/assets`;
const ds = JSON.stringify([{ id: 'named_by_engine', title: 'How often each AI assistant names you', chart: 'bar', unit: '%', n: 60, n_label: '60 answers', method: 'Answers to buyer questions.', enough: true, rows: [{ label: 'ChatGPT', key: 'chatgpt', value: 40, k: 8, n: 20 }] }]);
const report = (o: Record<string, unknown> = {}) => ({ key: `${SID}:data_report:${M}`, site_id: SID, domain: DOMAIN, kind: 'data_report', month: M, status: 'draft', reason_code: '', reason_text: '', title: 'How AI assistants answer buyer questions',
  datasets_json: ds, figures_json: '[]', method_text: 'Method. Other providers are not named.', page_md: '## What we found\n\nIn all, 60 answers were read.', press_summary: 'A new reading of AI answers.', pitches_json: '[]', prospects_json: '[]',
  tool_json: '', gate_json: '{"reasons":[],"used":[]}', run_id: '1', created_at: '', updated_at: '', approved_at: '', approved_by: '', published_url: '', cms_json: '', ...o });
const tool = (o: Record<string, unknown> = {}) => report({ key: `${SID}:tool_plan:${M}`, kind: 'tool_plan', title: 'Cost estimator', tool_json: JSON.stringify({ keyword: 'crm cost', volume: 90, outline: ['a', 'b', 'c'], assumptions: [{ name: 'Rate', bracket: '[your rate]' }], code_html: '<html></html>' }), ...o });
const row = (key: string) => st.tables.dataReports!.find((r) => r.key === key)!;

beforeAll(async () => {
  app = await buildApp();
  const u = await signUp(app, 'owner@assets-co.test');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@assets-co.test'));
  c = u.c;
  orgId = (await c.post('/api/orgs', { name: 'Assets Co' })).body.id;
  const [s] = await db.insert(schema.sites).values({ orgId, domain: DOMAIN, country: 'Pakistan', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active' }).returning();
  siteId = s!.id;
  const [cn] = await db.insert(schema.cmsConnections).values({ orgId, siteId, kind: 'wordpress', label: 'Our blog', baseUrl: 'https://blog.example.org', username: 'editor', secret: seal('app pass word'), settings: {} }).returning();
  connId = cn!.id;
  st.tables.dataReports = [
    report(), tool(),
    report({ key: `${SID}:data_report:2026-11`, month: '2026-11', status: 'needs_edit', reason_code: 'stray_number', reason_text: 'The page has a number that is not from your data: 45%.', gate_json: '{"reasons":[{"code":"stray_number"}]}' }),
    report({ key: 'site_other-test:data_report:2026-12', site_id: 'site_other-test', domain: 'other.test' }),
  ];
  setCmsTransport(async (r) => {
    sent.push(r);
    const ok = (status: number, json: unknown): CmsHttpResponse => ({ status, headers: {}, text: JSON.stringify(json), json });
    const u = r.url;
    if (/\/users\/me/.test(u)) return ok(200, { id: 1, name: 'Editor', capabilities: { edit_posts: true, publish_posts: true, unfiltered_html: true } });
    const slug = u.match(/[?&]slug=([^&]+)/)?.[1];
    if (r.method === 'GET' && slug) return ok(200, [...posts.values()].filter((p) => p.slug === slug).map((p) => ({ id: p.id, link: `https://blog.example.org/?p=${p.id}`, status: p.status })));
    const one = u.match(/\/wp\/v2\/posts\/(\d+)/);
    if (r.method === 'GET' && one) { const p = [...posts.values()].find((x) => x.id === Number(one[1])); return p ? ok(200, { id: p.id, status: p.status, link: `https://blog.example.org/?p=${p.id}` }) : ok(404, {}); }
    if (r.method === 'POST' && /\/wp\/v2\/posts(\/\d+)?$/.test(u)) {
      const b = JSON.parse(String(r.body));
      const p = one ? [...posts.values()].find((x) => x.id === Number(one[1]))! : { id: 50 + posts.size, slug: b.slug, status: 'draft' };
      p.status = b.status; posts.set(p.slug, p);
      return ok(one ? 200 : 201, { id: p.id, status: p.status, link: `https://blog.example.org/?p=${p.id}` });
    }
    return ok(200, {});
  });
});
afterAll(async () => { setCmsTransport(null); await app.close(); });

describe('link assets: read and decide (R3-P6)', () => {
  it('reads the newest report and tool plan of this website only; the older month is history', async () => {
    const r = await c.get(base());
    expect(r.status).toBe(200);
    expect(r.body.report).toMatchObject({ key: `${SID}:data_report:${M}`, status: 'draft', statusLabel: 'Ready for your review' });
    expect(r.body.report.datasets[0].rows[0]).toMatchObject({ label: 'ChatGPT', value: 40 });
    expect(r.body.tool).toMatchObject({ kind: 'tool_plan', tool: { keyword: 'crm cost', volume: 90 } });
    expect(r.body.history.map((h: { month: string }) => h.month)).toEqual(['2026-11']);
    expect(JSON.stringify(r.body)).not.toContain('other.test');
  });
  it('a key of another website is refused (404), never written', async () => {
    const r = await c.post(`${base()}/action`, { key: 'site_other-test:data_report:2026-12', action: 'approve' });
    expect(r.status).toBe(404);
    expect(st.tables.dataReports!.find((x) => x.domain === 'other.test')!.status).toBe('draft');
  });
  it('a held draft is approved only with "I read the reasons" (409 needs_review first); the approval is recorded and audited', async () => {
    const k = `${SID}:data_report:2026-11`;
    const r1 = await c.post(`${base()}/action`, { key: k, action: 'approve' });
    expect(r1.status).toBe(409); expect(r1.body.code).toBe('needs_review'); expect(r1.body.error ?? r1.body.message).toMatch(/45%/);
    expect(row(k).status).toBe('needs_edit');
    const r2 = await c.post(`${base()}/action`, { key: k, action: 'approve', confirmReviewed: true });
    expect(r2.status).toBe(200); expect(row(k)).toMatchObject({ status: 'approved' }); expect(String(row(k).approved_at)).toMatch(/^20/);
    const ev = await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.action, 'link_asset.approve'));
    expect(ev.length).toBe(1);
  });
  it('dismiss and reopen a tool plan; a published address must be on the website and needs an approval first', async () => {
    const k = `${SID}:tool_plan:${M}`;
    expect((await c.post(`${base()}/action`, { key: k, action: 'dismiss' })).status).toBe(200); expect(row(k).status).toBe('dismissed');
    expect((await c.post(`${base()}/action`, { key: k, action: 'reopen' })).status).toBe(200); expect(row(k).status).toBe('draft');
    expect((await c.post(`${base()}/published`, { key: k, url: `https://${DOMAIN}/crm-cost-estimator` })).status).toBe(409);
    await c.post(`${base()}/action`, { key: k, action: 'approve' });
    expect((await c.post(`${base()}/published`, { key: k, url: 'https://elsewhere.example/crm-cost' })).status).toBe(400);
    const ok = await c.post(`${base()}/published`, { key: k, url: `https://www.${DOMAIN}/crm-cost-estimator` });
    expect(ok.status).toBe(200); expect(row(k)).toMatchObject({ status: 'published', published_url: `https://www.${DOMAIN}/crm-cost-estimator` });
    expect((await c.post(`${base()}/cms-draft`, { key: k, connectionId: connId })).status).toBe(400);
  });
});

describe('the approved report to the CMS as a draft only (R3-P6)', () => {
  const k = `${SID}:data_report:${M}`;
  it('refused before approval; after it, sent as a WordPress draft with the data tables; cms_json recorded; nothing live', async () => {
    expect((await c.post(`${base()}/cms-draft`, { key: k, connectionId: connId })).status).toBe(409);
    await c.post(`${base()}/action`, { key: k, action: 'approve' });
    sent.length = 0;
    const r = await c.post(`${base()}/cms-draft`, { key: k, connectionId: connId });
    expect(r.status).toBe(200); expect(r.body.ok).toBe(true); expect(r.body.message).toMatch(/as a draft/);
    const post = sent.find((x) => x.method === 'POST' && /\/wp\/v2\/posts$/.test(x.url))!;
    const b = JSON.parse(String(post.body));
    expect(b.status).toBe('draft'); expect(b.slug).toBe('how-ai-assistants-answer-buyer-questions'); expect(JSON.stringify(b)).toContain('<table>');
    expect(sent.some((x) => /"status":"publish"/.test(String(x.body ?? '')))).toBe(false);
    expect(JSON.parse(String(row(k).cms_json))).toMatchObject({ connection_label: 'Our blog', status: 'draft' });
    expect(row(k).status).toBe('approved');
  });
  it('R3-3: sending again updates the draft this report created (its id in cms_json), never a new page', async () => {
    expect(JSON.parse(String(row(k).cms_json)).remote_id).toBe('50');
    sent.length = 0;
    const r = await c.post(`${base()}/cms-draft`, { key: k, connectionId: connId });
    expect(r.body.ok).toBe(true);
    expect(sent.some((x) => x.method === 'POST' && /\/wp\/v2\/posts\/50$/.test(x.url))).toBe(true);
    expect(sent.some((x) => x.method === 'POST' && /\/wp\/v2\/posts$/.test(x.url))).toBe(false);
  });
  it('R3-3: a scheduled, private, pending or owner draft page at that address is never touched (only our own item is updated)', async () => {
    const slug = 'how-ai-assistants-answer-buyer-questions';
    for (const status of ['future', 'private', 'pending', 'draft']) {
      posts.clear();
      posts.set(slug, { id: 8, slug, status });   // the client's own page (our draft 50 was deleted in WordPress)
      sent.length = 0;
      const r = await c.post(`${base()}/cms-draft`, { key: k, connectionId: connId });
      expect(r.body.ok).toBe(false);
      expect(r.body.message).toBe('A page with this address is already in Our blog. Nothing was changed. Rename the report title, or change that page there yourself.');
      expect(sent.some((x) => x.method === 'POST')).toBe(false);
      expect(posts.get(slug)!.status).toBe(status);
    }
    // no id of ours on file (a report sent before, or to another connection): the same refusal
    st.tables.dataReports!.find((x) => x.key === k)!.cms_json = '';
    sent.length = 0;
    const r = await c.post(`${base()}/cms-draft`, { key: k, connectionId: connId });
    expect(r.body.ok).toBe(false);
    expect(sent.some((x) => x.method === 'POST')).toBe(false);
    posts.clear();
  });
  it('a page already live under that slug is never touched', async () => {
    posts.set('how-ai-assistants-answer-buyer-questions', { id: 7, slug: 'how-ai-assistants-answer-buyer-questions', status: 'publish' });
    await db.update(schema.cmsConnections).set({ settings: {} }).where(eq(schema.cmsConnections.id, connId));
    st.tables.dataReports!.find((x) => x.key === k)!.cms_json = '';
    sent.length = 0;
    const r = await c.post(`${base()}/cms-draft`, { key: k, connectionId: connId });
    expect(r.status).toBe(200); expect(r.body.ok).toBe(false); expect(r.body.message).toMatch(/already in Our blog\. Nothing was changed/);
    expect(sent.some((x) => x.method === 'POST')).toBe(false);
  });
  it('a connection of another website is not found', async () => {
    const r = await c.post(`${base()}/cms-draft`, { key: k, connectionId: '00000000-0000-4000-8000-000000000000' });
    expect(r.status).toBe(404);
  });
});
