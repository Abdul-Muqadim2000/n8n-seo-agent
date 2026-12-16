import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pageNewInsteadId, parseRunInput } from '@seo/shared';

// CR23 review M4 (2026-11-23): the page plan's wiring in createRunWithMeta, end to end on a real Postgres (PGlite, every migration) with the
// engine's tables and its front door mocked. It pins what the pure tests cannot: the plan runs before the quote, the credit check and the
// insert; the body that reaches the engine carries the plan (pagePlanBody); a 503 or a contradiction leaves no run row and starts nothing;
// "a separate page" needs its acknowledgement, which is stored on the run and in the audit log.

const st = vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  return { starts: [] as Record<string, unknown>[], logDown: false, laddersDown: false, broken: false, ladders: [] as unknown[], logs: [] as unknown[], pages: [] as unknown[] };
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  let n = 0;
  return {
    ...real,
    startRun: vi.fn(async (b: Record<string, unknown>) => (st.starts.push(b), { ok: true, status: 202, requestId: `pp-${++n}`, etaMinutes: 15, error: null, duplicate: false, firstSeenAt: null })),
    rows: vi.fn(async (table: string) => (table === 'pages' ? st.pages : [])),
    siteRows: vi.fn(async (table: string, _domain?: string, opts?: { fresh?: boolean }) => {
      if (table === 'ladders') {
        if (st.laddersDown) throw new Error('n8n down');
        return st.ladders;
      }
      // AUDIT C-10: only the bookkeeping read after a start asks for a fresh copy
      if (table === 'contentLog' && st.logDown && opts?.fresh) throw new Error('n8n down');
      if (table === 'contentLog') return st.logs;
      return [];
    }),
    insertRows: vi.fn(async () => true),
    updateRows: vi.fn(async () => true),
    deleteRows: vi.fn(async () => true),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});
// a contradiction can only come from a bug: `broken` makes the plan's input disagree with its own body once
vi.mock('../src/services/pagePlan', async (orig) => {
  const real = await orig<typeof import('../src/services/pagePlan')>();
  return {
    ...real,
    sitePagePlan: vi.fn(async (...a: Parameters<typeof real.sitePagePlan>) => {
      const r = await real.sitePagePlan(...a);
      return st.broken ? { ...r, input: { ...r.input, existingPageUrl: '' } } : r;
    }),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const runs = await import('../src/services/runs');
const engine = await import('../src/n8n/client');
const fx = await import('../../shared/src/__fixtures__/cr23-techand-crm');
const { addCreditEntry } = await import('../src/services/admin/credits');
vi.setConfig({ testTimeout: 60_000 });

let app: FastifyInstance;
let orgId = '';
let siteId = '';
const T = fx.T;

const access = async () => {
  const org = (await db.query.organizations.findFirst({ where: eq(schema.organizations.id, orgId) }))!;
  const user = (await db.query.users.findFirst({ where: eq(schema.users.email, 'owner@pageplan.test') }))!;
  return { org, user, role: 'owner' as const };
};
const input = (o: Record<string, unknown>) => {
  const p = parseRunInput({ mode: 'keyword', siteId, country: 'United Arab Emirates', pageType: 'Service Page', emailCopy: false, ...o });
  if (!p.success) throw new Error(JSON.stringify(p.error.issues));
  return p.data;
};
/** the ids of every warning a start would raise (a 409 confirm_needed lists them), so a case can answer the ones it is not about */
const warningIds = async (i: ReturnType<typeof input>, ack: string[] = []): Promise<string[]> => {
  const e = (await runs.createRunWithMeta(await access(), i, { acknowledge: ack }).then(() => null, (x) => x)) as { statusCode?: number; extra?: { warnings?: { id: string }[] } } | null;
  return e?.statusCode === 409 ? (e.extra?.warnings ?? []).map((w) => w.id) : [];
};
const runCount = async () => (await db.select().from(schema.runs).where(eq(schema.runs.orgId, orgId))).length;
// the test company has no author profile or business facts: the profile warning (content.not_ready) is answered in every start, so each case
// is about the page plan alone
const PROFILE_ACK = 'content.not_ready:author_name,author_job_title,author_bio,business_facts';
const ACK = { acknowledge: [PROFILE_ACK] };
const WRITE_NOW = { keyword: 'crm service provider', existingPageUrl: '', ladder: { id: 'lad_mw0goinsniv1', rung: 4, head: 'crm service provider', pageNo: 5 } };

beforeAll(async () => {
  app = await buildApp();
  const u = await signUp(app, 'owner@pageplan.test', 'Owner');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@pageplan.test'));
  orgId = (await u.c.post('/api/orgs', { name: 'Page Plan Co' })).body.id;
  await db.update(schema.organizations).set({ monthlyBudgetUsd: 500 }).where(eq(schema.organizations.id, orgId));
  const [s] = await db.insert(schema.sites).values({ orgId, domain: 'techand.ai', country: 'United Arab Emirates', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active' }).returning();
  siteId = s.id;
  await addCreditEntry(db, { orgId, kind: 'grant', credits: 20000, note: 'test', lot: { source: 'grant', expiresAt: null } });
});
afterAll(async () => {
  await app.close();
});
beforeEach(() => {
  st.starts.length = 0;
  st.laddersDown = false;
  st.logDown = false;
  st.broken = false;
  st.ladders = fx.ladders1116();
  st.logs = fx.logs1116();
  st.pages = fx.pages1116();
});

describe('createRunWithMeta carries the page plan (run 14918 replayed)', () => {
  it('the 11-16 "Write now" body leaves with the page it improves, and the run row is the plan\'s', async () => {
    // CR26 final round (REVIEW_VERIFY N6): the settle rule now reads the consolidation on every path, as the Rank Tracker does: the guide merged
    // into this page (published 2026-11-12) is a change of it, so until 2026-12-10 the start also asks the settle acknowledgement; this case is
    // about the page plan, so every warning is answered
    // AUDIT 2026-12-12: after the settle date nothing is left to acknowledge, so the first start already runs. Probing first and then
    // starting again made the second start a duplicate of the first (409 from 2026-12-11 on); start once, answer the warnings only if asked.
    const first = await runs.createRunWithMeta(await access(), input(WRITE_NOW), { acknowledge: [PROFILE_ACK] }).then(
      (r) => ({ r, e: null }),
      (e: { statusCode?: number; extra?: { warnings?: { id: string }[] } }) => ({ r: null, e }),
    );
    if (first.e && first.e.statusCode !== 409) throw first.e;
    const others = first.e ? (first.e.extra?.warnings ?? []).map((w) => w.id) : [];
    if (first.e) st.starts.length = 0;
    const { run } = first.r ?? (await runs.createRunWithMeta(await access(), input(WRITE_NOW), { acknowledge: [PROFILE_ACK, ...others] }));
    expect(st.starts).toHaveLength(1);
    expect(st.starts[0].existing_page_url).toBe(`${T}/dynamics-365-crm-uae`);
    expect(st.starts[0].ladder_target_url).toBe(`${T}/dynamics-365-crm-uae`);
    expect(Array.isArray(st.starts[0].ladder_links)).toBe(true);
    expect((run.input as Record<string, unknown>).existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
  });

  it('unreadable ladder rows: 503, no run row, nothing started', async () => {
    st.laddersDown = true;
    const before = await runCount();
    await expect(runs.createRunWithMeta(await access(), input(WRITE_NOW), ACK)).rejects.toMatchObject({ statusCode: 503, code: 'ladders_unreadable' });
    expect(await runCount()).toBe(before);
    expect(st.starts).toHaveLength(0);
  });

  it('a body that contradicts its plan: 500 page_plan, no run row, nothing started', async () => {
    st.broken = true;
    const before = await runCount();
    const others = await warningIds(input(WRITE_NOW));
    await expect(runs.createRunWithMeta(await access(), input(WRITE_NOW), { acknowledge: others })).rejects.toMatchObject({ statusCode: 500, code: 'page_plan' });
    expect(await runCount()).toBe(before);
    expect(st.starts).toHaveLength(0);
  });

  it('a separate page: 409 without the acknowledgement; with it, page_choice sent, the ack on the run and one audit row', async () => {
    const sep = input({ ...WRITE_NOW, pageChoice: 'new' });
    const ids = await warningIds(sep);
    expect(ids).toContain(pageNewInsteadId('crm service provider', `${T}/dynamics-365-crm-uae`));
    expect(st.starts).toHaveLength(0);
    const ack = pageNewInsteadId('crm service provider', `${T}/dynamics-365-crm-uae`);
    // every other warning answered, the separate page still asks for its own acknowledgement
    await expect(runs.createRunWithMeta(await access(), sep, { acknowledge: ids.filter((x) => x !== ack) })).rejects.toMatchObject({ statusCode: 409, code: 'confirm_needed' });
    const { run } = await runs.createRunWithMeta(await access(), sep, { acknowledge: ids });
    expect(st.starts[0].page_choice).toBe('new');
    expect(st.starts[0].existing_page_url ?? '').toBe('');
    expect(st.starts[0].ladder_target_url).toBe(`${T}/crm-service-provider`);
    expect((run.input as Record<string, unknown>).acknowledged).toEqual(expect.arrayContaining([ack]));
    const audits = (await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.orgId, orgId))).filter((a) => a.action === 'warning.overridden' && (a.details as { ids?: string[] }).ids?.includes(ack));
    expect(audits).toHaveLength(1);
  });

  // AUDIT C-10: an unreadable content log was taken as "no row yet" and a second row for the same keyword was inserted
  it('a content log that cannot be read after the start: the run starts, no content-log row is written, the failure is logged', async () => {
    st.logDown = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(engine.insertRows).mockClear();
    vi.mocked(engine.updateRows).mockClear();
    const page = input({ keyword: 'audit c10 page', existingPageUrl: '' });
    // start once; answer the other warnings only if asked (a probe that passes would itself start the run)
    const first = await runs.createRunWithMeta(await access(), page, { acknowledge: [PROFILE_ACK] }).then(
      () => null,
      (e: { statusCode?: number; extra?: { warnings?: { id: string }[] } }) => e,
    );
    if (first && first.statusCode !== 409) throw first;
    if (first) await runs.createRunWithMeta(await access(), page, { acknowledge: [PROFILE_ACK, ...(first.extra?.warnings ?? []).map((w) => w.id)] });
    expect(st.starts).toHaveLength(1);
    const wrote = [...vi.mocked(engine.insertRows).mock.calls, ...vi.mocked(engine.updateRows).mock.calls].filter((c) => c[0] === 'contentLog');
    expect(wrote).toHaveLength(0);
    expect(err.mock.calls.map((c) => String(c[0])).some((m) => m.includes('content log not read'))).toBe(true);
    err.mockRestore();
  });
});
