import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pageNewInsteadId, parseRunInput } from '@seo/shared';

// CR26 (client report 2026-11-26, devaicon.com issue I1, PLAN O4): "I published it" for a new version of a live page, end to end on a real
// Postgres (PGlite, every migration) with the engine's tables (the production rows of content log 73 and its ladder) and its front door mocked.
// On production the client sent /services/ai-app-development-companies-2 for the update of /services/ai-app-development-companies, the check
// warned, and one tick ("Mark published anyway", confirmMismatch) marked the copy published. Now: a copy address is refused whatever the request
// says, any other address waits for one of two explicit choices, and "Keep it as a separate page" (the audited page.new_instead) is the
// confirmation the engine receives.

const st = vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.CREDIT_GUARD = 'false';
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
  return { starts: [] as Record<string, unknown>[], ladders: [] as unknown[], logs: [] as unknown[] };
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  let n = 0;
  return {
    ...real,
    startRun: vi.fn(async (b: Record<string, unknown>) => (st.starts.push(b), { ok: true, status: 202, requestId: `pu-${++n}`, etaMinutes: 2, error: null, duplicate: false, firstSeenAt: null })),
    rows: vi.fn(async () => []),
    siteRows: vi.fn(async (table: string) => (table === 'ladders' ? st.ladders : table === 'contentLog' ? st.logs : [])),
    insertRows: vi.fn(async () => true),
    updateRows: vi.fn(async () => true),
    deleteRows: vi.fn(async () => true),
    invalidateSite: vi.fn(),
    executions: vi.fn(async () => []),
  };
});

const { buildApp } = await import('../src/app');
const { db, schema } = await import('../src/db');
const { signUp } = await import('./helpers/client');
const runs = await import('../src/services/runs');
const { publishedAddressRule } = await import('../src/services/twoPages');
const { addCreditEntry } = await import('../src/services/admin/credits');
vi.setConfig({ testTimeout: 60_000 });

const here = dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(readFileSync(join(here, '../../../n8n/seo-agent/harness/fixtures/cr23_prod_rows.json'), 'utf8')) as { ladders: Record<string, unknown>[]; logs: Record<string, unknown>[] };
const D = 'https://devaicon.com';
const COMPANIES = `${D}/services/ai-app-development-companies`;
const COPY = `${COMPANIES}-2`;
// content log 73 before it was published (the form reports the written draft)
const ROW73 = { ...FX.logs.find((l) => l.id === 73)!, status: 'written', published_url: '', published_at: '', request_id: 'cad_20261120_devaicon-com_1' };
const ACK = pageNewInsteadId('ai app development', COMPANIES);

let app: FastifyInstance;
let orgId = '';
let siteId = '';
const access = async () => {
  const org = (await db.query.organizations.findFirst({ where: eq(schema.organizations.id, orgId) }))!;
  const user = (await db.query.users.findFirst({ where: eq(schema.users.email, 'owner@cr26u2.test') }))!;
  return { org, user, role: 'owner' as const };
};
const published = (o: Record<string, unknown>) => {
  const p = parseRunInput({ mode: 'published', siteId, keyword: 'ai app development', contentRequestId: 'cad_20261120_devaicon-com_1', emailCopy: false, ...o });
  if (!p.success) throw new Error(JSON.stringify(p.error.issues));
  return p.data;
};
const runCount = async () => (await db.select().from(schema.runs).where(eq(schema.runs.orgId, orgId))).length;

beforeAll(async () => {
  app = await buildApp();
  const u = await signUp(app, 'owner@cr26u2.test', 'Owner');
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.email, 'owner@cr26u2.test'));
  orgId = (await u.c.post('/api/orgs', { name: 'Devaicon Test' })).body.id;
  await db.update(schema.organizations).set({ monthlyBudgetUsd: 500 }).where(eq(schema.organizations.id, orgId));
  const [s] = await db.insert(schema.sites).values({ orgId, domain: 'devaicon.com', country: 'United Arab Emirates', verificationToken: 't', verifiedAt: new Date(), trackingStatus: 'active' }).returning();
  siteId = s.id;
  await addCreditEntry(db, { orgId, kind: 'grant', credits: 2000, note: 'test', lot: { source: 'grant', expiresAt: null } });
});
afterAll(async () => {
  await app.close();
});
beforeEach(() => {
  st.starts.length = 0;
  st.ladders = FX.ladders.filter((r) => r.domain === 'devaicon.com');
  st.logs = [ROW73, ...FX.logs.filter((l) => l.domain === 'devaicon.com' && l.id !== 73)];
});

describe('the rule (pure)', () => {
  it('a copy address throws 400 publish_copy_address; another address is one page.new_instead warning; the page itself is none', () => {
    expect(() => publishedAddressRule({ keyword: 'ai app development', publishedUrl: COPY }, { improves_url: COMPANIES })).toThrow(expect.objectContaining({ statusCode: 400, code: 'publish_copy_address' }));
    const w = publishedAddressRule({ keyword: 'ai app development', publishedUrl: `${D}/services/ai-app-development` }, { improves_url: COMPANIES });
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ id: ACK, code: 'page.new_instead', confirm: 'Keep it as a separate page', accept: { label: 'Put it on /services/ai-app-development-companies', change: { kind: 'fields', set: { publishedUrl: COMPANIES } } } });
    expect(publishedAddressRule({ keyword: 'ai app development', publishedUrl: COMPANIES }, { improves_url: COMPANIES })).toEqual([]);
    expect(publishedAddressRule({ keyword: 'x', publishedUrl: COPY }, {})).toEqual([]);
  });
});

describe('createRunWithMeta: "I published it" for content log 73', () => {
  it('the -2 copy is refused, also with "Mark published anyway" (today it started and was marked published): no run, nothing sent', async () => {
    const before = await runCount();
    await expect(runs.createRunWithMeta(await access(), published({ publishedUrl: COPY }))).rejects.toMatchObject({ statusCode: 400, code: 'publish_copy_address' });
    await expect(runs.createRunWithMeta(await access(), published({ publishedUrl: COPY, confirmMismatch: true }), { acknowledge: [ACK] })).rejects.toMatchObject({ statusCode: 400, code: 'publish_copy_address' });
    expect(await runCount()).toBe(before);
    expect(st.starts).toHaveLength(0);
  });

  it('another address waits for a choice; "Keep it as a separate page" starts it confirmed, recorded on the run and in the audit log', async () => {
    const other = `${D}/services/ai-app-development`;
    await expect(runs.createRunWithMeta(await access(), published({ publishedUrl: other }))).rejects.toMatchObject({ statusCode: 409, code: 'confirm_needed' });
    // the old one-tick confirmation alone is not the choice
    await expect(runs.createRunWithMeta(await access(), published({ publishedUrl: other, confirmMismatch: true }))).rejects.toMatchObject({ statusCode: 409, code: 'confirm_needed' });
    expect(st.starts).toHaveLength(0);
    const { run } = await runs.createRunWithMeta(await access(), published({ publishedUrl: other }), { acknowledge: [ACK] });
    expect(st.starts).toHaveLength(1);
    expect(st.starts[0].confirm_mismatch).toBe(true);
    expect(st.starts[0].improves_url).toBe(COMPANIES);
    expect((run.input as Record<string, unknown>).acknowledged).toEqual(expect.arrayContaining([ACK]));
    const audits = (await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.orgId, orgId))).filter((a) => a.action === 'warning.overridden' && (a.details as { ids?: string[] }).ids?.includes(ACK));
    expect(audits).toHaveLength(1);
  });

  it('"Put it on /services/ai-app-development-companies": the page itself starts at once, unconfirmed (the engine checks it)', async () => {
    await runs.createRunWithMeta(await access(), published({ publishedUrl: COMPANIES }));
    expect(st.starts).toHaveLength(1);
    expect(st.starts[0].published_url).toBe(COMPANIES);
    expect(st.starts[0].confirm_mismatch).toBeUndefined();
  });
});
