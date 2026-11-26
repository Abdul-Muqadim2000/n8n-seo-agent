import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseRunInput, type RunInput } from '@seo/shared';
import type { CmsHttpRequest, CmsHttpResponse } from '../src/services/cms/http';

// CR26 fix round (REVIEW_APP M2, L4, L5, L6) on a real Postgres (PGlite, every migration) with the engine's tables and front door mocked.
// Production facts (devaicon.com): content-log rows 19 / 20 / 22 / 24 were published on 2026-11-10 at /services/ addresses after the client
// moved the old pages there with 301s; row 73 is recorded published at the copy /services/ai-app-development-companies-2. Each case FAILS on
// the code before this round.

const st = vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  process.env.MAILBOX_KEY = process.env.MAILBOX_KEY || 'c'.repeat(64);
  return { starts: [] as Record<string, unknown>[], ladders: [] as unknown[], logs: [] as unknown[], pageWatch: [] as unknown[], pipelineDown: false };
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  let n = 0;
  return {
    ...real,
    startRun: vi.fn(async (b: Record<string, unknown>) => (st.starts.push(b), { ok: true, status: 202, requestId: `fa-${++n}`, etaMinutes: 2, error: null, duplicate: false, firstSeenAt: null })),
    rows: vi.fn(async () => []),
    siteRows: vi.fn(async (table: string) => (table === 'ladders' ? st.ladders : table === 'contentLog' ? st.logs : table === 'pageWatch' ? st.pageWatch : [])),
    insertRows: vi.fn(async () => true),
    updateRows: vi.fn(async () => true),
    deleteRows: vi.fn(async () => true),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});
// L6: the Pipeline's read is the heaviest of all; when it gives nothing, the settle warning must still be there
vi.mock('../src/services/pipeline', async (orig) => {
  const real = await orig<typeof import('../src/services/pipeline')>();
  return { ...real, pipelineData: vi.fn(async (...a: Parameters<typeof real.pipelineData>) => (st.pipelineDown ? Promise.reject(new Error('n8n API answered 502')) : real.pipelineData(...a))) };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const runs = await import('../src/services/runs');
const { runWarnings } = await import('../src/services/consistency');
const { publishReport } = await import('../src/services/cms/service');
const { setCmsTransport } = await import('../src/services/cms/http');
const { addCreditEntry } = await import('../src/services/admin/credits');
vi.setConfig({ testTimeout: 60_000 });

const here = dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(readFileSync(join(here, '../../../n8n/seo-agent/harness/fixtures/cr23_prod_rows.json'), 'utf8')) as { ladders: Record<string, unknown>[]; logs: Record<string, unknown>[] };
const D = 'https://devaicon.com';
const COMPANIES = `${D}/services/ai-app-development-companies`;
const COPY = `${COMPANIES}-2`;
const BFSI_OLD = `${D}/industries/bfsi`;
const BFSI = `${D}/services/industries-bfsi`;
const row = (id: number) => FX.logs.find((l) => l.id === id)!;

let app: FastifyInstance;
let orgId = '';
let siteId = '';
let client: Awaited<ReturnType<typeof signUp>>['c'];
const access = async () => {
  const org = (await db.query.organizations.findFirst({ where: eq(schema.organizations.id, orgId) }))!;
  const user = (await db.query.users.findFirst({ where: eq(schema.users.email, 'owner@cr26fxa.test') }))!;
  return { org, user, role: 'owner' as const };
};
const input = (o: Record<string, unknown>): RunInput => {
  const p = parseRunInput({ siteId, emailCopy: false, ...o });
  if (!p.success) throw new Error(JSON.stringify(p.error.issues));
  return p.data;
};

beforeAll(async () => {
  app = await buildApp();
  const u = await signUp(app, 'owner@cr26fxa.test', 'Owner');
  client = u.c;
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@cr26fxa.test'));
  orgId = (await u.c.post('/api/orgs', { name: 'Devaicon FXA' })).body.id;
  await db.update(schema.organizations).set({ monthlyBudgetUsd: 500 }).where(eq(schema.organizations.id, orgId));
  const [s] = await db.insert(schema.sites).values({ orgId, domain: 'devaicon.com', country: 'United Arab Emirates', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active' }).returning();
  siteId = s.id;
  await addCreditEntry(db, { orgId, kind: 'grant', credits: 2000, note: 'test', lot: { source: 'grant', expiresAt: null } });
});
afterAll(async () => {
  setCmsTransport(null);
  await app.close();
});
beforeEach(() => {
  st.starts.length = 0;
  st.ladders = FX.ladders.filter((r) => r.domain === 'devaicon.com');
  st.logs = FX.logs.filter((l) => l.domain === 'devaicon.com');
  st.pageWatch = [];
  st.pipelineDown = false;
});

describe('M2: "I published it" / Re-check of a page moved with a 301 is not "another address"', () => {
  it('Re-check of row 22, recorded published at /services/industries-bfsi after the 301 from /industries/bfsi, runs at once (was a two-choice warning)', async () => {
    await runs.createRunWithMeta(await access(), input({ mode: 'published', keyword: 'banking & financial services technology', publishedUrl: BFSI }));
    expect(st.starts).toHaveLength(1);
    expect(st.starts[0].improves_url).toBe(BFSI_OLD);
  });

  it('the first report at the address the engine\'s Page Watch saw the old page move to runs at once; with no move known, the two choices stay', async () => {
    st.logs = [{ ...row(22), status: 'written', published_url: '', published_at: '' }];
    await expect(runs.createRunWithMeta(await access(), input({ mode: 'published', keyword: 'banking & financial services technology', publishedUrl: BFSI }))).rejects.toMatchObject({ statusCode: 409, code: 'confirm_needed' });
    st.pageWatch = [{ domain: 'devaicon.com', url: BFSI_OLD, status: 301, moved_to: `https://www.devaicon.com/services/industries-bfsi/` }];
    await runs.createRunWithMeta(await access(), input({ mode: 'published', keyword: 'banking & financial services technology', publishedUrl: BFSI }));
    expect(st.starts).toHaveLength(1);
  });

  it('Re-check of row 73, recorded at the copy: the check runs (read only) without any confirmation; a first report at the copy stays refused', async () => {
    const r73 = { ...row(73), request_id: 'cad_20261120_devaicon-com_1' };
    st.logs = [r73];
    await runs.createRunWithMeta(await access(), input({ mode: 'published', keyword: 'ai app development', contentRequestId: 'cad_20261120_devaicon-com_1', publishedUrl: COPY, confirmMismatch: true }));
    expect(st.starts).toHaveLength(1);
    expect(st.starts[0].improves_url).toBe(COMPANIES);
    expect(st.starts[0].confirm_mismatch).toBeUndefined();
    st.logs = [{ ...r73, status: 'written', published_url: '', published_at: '' }];
    await expect(runs.createRunWithMeta(await access(), input({ mode: 'published', keyword: 'ai app development', contentRequestId: 'cad_20261120_devaicon-com_1', publishedUrl: COPY }))).rejects.toMatchObject({ statusCode: 400, code: 'publish_copy_address' });
  });
});

describe('L6: an API / MCP run that improves a settling page gets the form\'s warning, with acknowledge', () => {
  it('the Pipeline read failed: the settle warning still comes from the rule itself, and the start waits for it', async () => {
    st.pipelineDown = true;
    // devaicon published /services/ai-development-companies on 2026-11-05 (content log 25): it settles until Google read it, at least 28 days
    const page = `${D}/services/ai-development-companies`;
    st.logs = [{ domain: 'devaicon.com', keyword: 'ai development companies', source: 'ladder', status: 'published', published_url: page, published_at: new Date(Date.now() - 10 * 864e5).toISOString(), started_at: new Date(Date.now() - 11 * 864e5).toISOString() }];
    const run = input({ mode: 'keyword', keyword: 'ai development companies', country: 'United Arab Emirates', existingPageUrl: page, receiveContent: true, receiveReport: true });
    const site = (await db.query.sites.findFirst({ where: eq(schema.sites.id, siteId) }))!;
    const a = await access();
    const ws = await runWarnings(a.org, site, run);
    const w = ws.find((x) => x.id.startsWith('settle:'))!;
    expect(w).toMatchObject({ code: 'pipeline.settle', tone: 'warning', confirm: 'Improve it anyway' });
    expect(w.title).toContain('/services/ai-development-companies');
    await expect(runs.createRunWithMeta(a, run)).rejects.toMatchObject({ statusCode: 409, code: 'confirm_needed' });
    expect(st.starts).toHaveLength(0);
  });
});

describe('L4: the newest rank report PER LADDER', () => {
  it('a later report of one ladder no longer hides the other ladders\' steps', async () => {
    const at = (h: number) => new Date(Date.parse('2026-11-24T08:00:00Z') + h * 3600e3);
    const rep = (ladder: string, h: number) => ({ orgId, siteId, stage: 'rank_tracker', status: 'completed', title: `Rank ${ladder}`, receivedAt: at(h), payload: { ladder_id: ladder, head_keyword: ladder, next_step: { action: 'next_rung', text: `Next for ${ladder}` } } });
    await db.insert(schema.reports).values([rep('lad_a', 0), rep('lad_b', 0), rep('lad_a', -168), rep('lad_c', -24 * 30), rep('lad_a', 5)]);
    const got = await runs.latestRankReports(orgId, siteId);
    expect(got.map((r) => String(r.payload.ladder_id)).sort()).toEqual(['lad_a', 'lad_b']);
    expect(got.find((r) => r.payload.ladder_id === 'lad_a')!.report.receivedAt).toBe(at(5).toISOString());
  });
});

describe('L5: a new version sent to a CMS that already holds the duplicate made before the deploy', () => {
  it('updates the page\'s own item, never the saved duplicate, and tells the engine the page\'s own address', async () => {
    const posts = new Map<number, { id: number; slug: string; status: string; link: string }>([
      [10, { id: 10, slug: 'ai-app-development-companies', status: 'publish', link: `${COMPANIES}/` }],
      [11, { id: 11, slug: 'ai-app-development-companies-2', status: 'publish', link: `${COPY}/` }],
    ]);
    const sent: CmsHttpRequest[] = [];
    setCmsTransport(async (r) => {
      sent.push(r);
      const ok = (status: number, json: unknown): CmsHttpResponse => ({ status, headers: {}, text: JSON.stringify(json), json });
      const u = r.url;
      if (/\/users\/me/.test(u)) return ok(200, { id: 1, name: 'Editor', capabilities: { edit_posts: true, publish_posts: true, unfiltered_html: true } });
      if (r.method === 'OPTIONS' || /\/wp-json\/?$/.test(u)) return ok(200, {});
      const slug = u.match(/[?&]slug=([^&]+)/)?.[1];
      if (r.method === 'GET' && slug) return ok(200, [...posts.values()].filter((p) => p.slug === slug));
      const one = u.match(/\/wp\/v2\/(?:posts|pages)\/(\d+)/);
      if (r.method === 'GET' && one) return posts.has(Number(one[1])) ? ok(200, posts.get(Number(one[1]))) : ok(404, {});
      if (r.method === 'POST' && one) return ok(200, posts.get(Number(one[1])));
      if (r.method === 'POST') return ok(201, { id: 99, slug: 'new', status: 'publish', link: `${D}/new/` });
      return ok(200, []);
    });
    const conn = await client.post(`/api/orgs/${orgId}/sites/${siteId}/cms/connections`, { kind: 'wordpress', baseUrl: 'https://devaicon.com', username: 'editor', secret: 'abcd efgh ijkl mnop qrst' });
    expect(conn.status, JSON.stringify(conn.body)).toBe(200);
    const connectionId = conn.body.connection.id as string;
    const words = Array.from({ length: 90 }, (_, i) => `w${i}`).join(' ');
    const [rep] = await db
      .insert(schema.reports)
      .values({
        orgId, siteId, stage: 'content', status: 'completed', title: 'ai app development',
        payload: { status: 'completed', stage: 'content', keyword: 'ai app development', domain: 'devaicon.com', qa_publishable: true, qa_summary: 'Quality check passed', html: `<article><h1>AI app development</h1><p>${words}</p></article>`, markdown: `# AI app development\n\n${words}`, meta: { title: 'AI app development', h1: 'AI app development', slug: 'ai-app-development-companies', meta_description: 'A page.', domain: 'devaicon.com', publishable: true }, update: { url: COMPANIES, path: '/services/ai-app-development-companies', previous_title: 'AI App Development Companies', previous_h1: 'AI App Development Companies', owner_search: 'ai app development companies' } },
      })
      .returning();
    // before the deploy the same page went to the CMS as a NEW item: the CMS gave it the "-2" address, and that id is the saved one
    await db.insert(schema.cmsItems).values({ orgId, siteId, connectionId, slug: 'ai-app-development-companies', keyword: 'ai app development', lastReportId: rep.id, remoteId: '11', remoteUrl: `${COPY}/`, remoteStatus: 'published' });
    st.logs = [{ ...row(73), request_id: 'cad_x', status: 'written', published_url: '', published_at: '' }];
    const out = await publishReport(await access(), rep.id, { connectionId, mode: 'live', confirmLive: true });
    expect(sent.some((s) => s.method === 'POST' && /\/wp\/v2\/(posts|pages)\/10$/.test(s.url))).toBe(true);
    expect(sent.some((s) => s.method === 'POST' && /\/wp\/v2\/(posts|pages)\/11$/.test(s.url))).toBe(false);
    expect(out.engine.told).toBe(true);
    expect(st.starts.map((b) => b.published_url)).toEqual([`${COMPANIES}/`]);
  });
});
