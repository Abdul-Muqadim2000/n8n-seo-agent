import { and, eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { MONTHLY_SUMMARY_STAGE, monthlySummaryRequestId } from '@seo/shared';

// REVIEW_APP (launch gaps 2026-12-16), on a real Postgres (PGlite, every migration):
// - M5: the whole-month summary waits for the weekly site report that covers the month's last day (until the 10th), not the 1st
// - L3: no summary job for a disabled company, a website whose tracking never started, or a stopped website with nothing to report
// - L4: two makers of one whole-month summary at the same moment store (and deliver) one
// - L5: "What changed" in keyword research never compares with our team's Trial readings
const st = vi.hoisted(() => ({ delivered: [] as string[] }));
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  return { ...real, rows: vi.fn(async () => []), siteRows: vi.fn(async () => []), executions: vi.fn(async () => []) };
});
vi.mock('../src/services/reportDelivery', async (orig) => {
  const real = await orig<typeof import('../src/services/reportDelivery')>();
  return { ...real, deliverReport: vi.fn(async (_o: string, id: string) => (st.delivered.push(id), { delivered: true, reason: '', outcomes: [] })) };
});

const { db } = await import('../src/db');
const schema = await import('../src/db/schema');
const { makeMonthlySummary, monthlySummaryTick, searchCoversMonth } = await import('../src/services/monthlySummary');
const { kiChangesFor } = await import('../src/services/kiRefresh');
vi.setConfig({ testTimeout: 30_000 });

const log = { info: () => undefined, warn: () => undefined, error: () => undefined };
let k = 0;
async function company(o: { disabled?: boolean } = {}) {
  k++;
  const [org] = await db
    .insert(schema.organizations)
    .values({ name: `Review ${k}`, slug: `review-${k}-${Date.now()}`, hookToken: `tok-review-${k}-${Date.now()}`, monthlyBudgetUsd: 25, disabled: o.disabled ?? false })
    .returning();
  return org!;
}
async function website(orgId: string, extra: Partial<typeof schema.sites.$inferInsert> = {}) {
  const [s] = await db
    .insert(schema.sites)
    .values({ orgId, domain: `review${k}-${Math.random().toString(36).slice(2, 7)}.test`, country: 'United States', verificationToken: 't', verifiedAt: new Date('2026-09-01T00:00:00Z'), trackingStatus: 'active', trackingStartedAt: new Date('2026-09-01T00:00:00Z'), createdAt: new Date('2026-09-01T00:00:00Z'), ...extra })
    .returning();
  return s!;
}
const days = (from: string, to: string) => {
  const out: { date: string; clicks: number; impressions: number }[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 864e5) out.push({ date: new Date(t).toISOString().slice(0, 10), clicks: 10, impressions: 100 });
  return out;
};
const siteReport = (orgId: string, siteId: string, receivedAt: string, lastDay: string) =>
  db.insert(schema.reports).values({ orgId, siteId, stage: 'site_tracker', status: 'completed', title: 'Weekly site report', receivedAt: new Date(receivedAt), payload: { gsc: { connected: true, daily: days('2026-10-01', lastDay) } } });
const finals = (siteId: string, month: string) =>
  db.query.reports.findMany({ where: and(eq(schema.reports.siteId, siteId), eq(schema.reports.stage, MONTHLY_SUMMARY_STAGE), eq(schema.reports.requestId, monthlySummaryRequestId(siteId, month, true))) });

describe('M5 the whole-month summary waits for the search figures of the whole month', () => {
  it('on the 1st the last weekly reading stops on 24 November: no summary yet; once a reading covers the 30th, it is made', async () => {
    const org = await company();
    const site = await website(org.id, { gscProperty: 'sc-domain:x.test' });
    await siteReport(org.id, site.id, '2026-11-27T09:00:00Z', '2026-11-24');
    expect(await searchCoversMonth(org.id, site.id, '2026-11')).toBe(false);
    await monthlySummaryTick(log, new Date('2026-12-01T01:00:00Z'), 1000);
    expect(await finals(site.id, '2026-11')).toHaveLength(0);
    // the Monday reading after the month ended carries the 30th
    await siteReport(org.id, site.id, '2026-12-07T09:00:00Z', '2026-12-04');
    expect(await searchCoversMonth(org.id, site.id, '2026-11')).toBe(true);
    await monthlySummaryTick(log, new Date('2026-12-07T10:00:00Z'), 1000);
    const made = await finals(site.id, '2026-11');
    expect(made).toHaveLength(1);
    const notes = ((made[0]!.payload as { notes?: string[] }).notes ?? []).join(' ');
    expect(notes).not.toMatch(/delay/);
  });

  it('after the wait day it is made with what there is, and the note names the days covered', async () => {
    const org = await company();
    const site = await website(org.id, { gscProperty: 'sc-domain:y.test' });
    await siteReport(org.id, site.id, '2026-11-27T09:00:00Z', '2026-11-24');
    await monthlySummaryTick(log, new Date('2026-12-11T01:00:00Z'), 1000);
    const made = await finals(site.id, '2026-11');
    expect(made).toHaveLength(1);
    const notes = ((made[0]!.payload as { notes?: string[] }).notes ?? []).join(' ');
    expect(notes).toMatch(/our weekly Google Search Console reading/);
    expect(notes).toMatch(/cover 1 to 24 November 2026/);
  });

  it('a website without Search Console is made on the 1st', async () => {
    const org = await company();
    const site = await website(org.id);
    await monthlySummaryTick(log, new Date('2026-12-01T01:00:00Z'), 1000);
    expect(await finals(site.id, '2026-11')).toHaveLength(1);
  });
});

describe('L3 no summaries for disabled companies or stopped websites with nothing in them', () => {
  it('disabled company, never-tracked website, paused website with nothing: none; an active website: one', async () => {
    const off = await company({ disabled: true });
    const offSite = await website(off.id);
    const org = await company();
    const never = await website(org.id, { trackingStatus: 'not_started', trackingStartedAt: null });
    const stopped = await website(org.id, { trackingStatus: 'paused' });
    const active = await website(org.id);
    await monthlySummaryTick(log, new Date('2026-12-02T01:00:00Z'), 1000);
    expect(await finals(offSite.id, '2026-11')).toHaveLength(0);
    expect(await finals(never.id, '2026-11')).toHaveLength(0);
    expect(await finals(stopped.id, '2026-11')).toHaveLength(0);
    expect(await finals(active.id, '2026-11')).toHaveLength(1);
  });

  it('a summary with nothing done and nothing won is kept in the app but not delivered', async () => {
    const org = await company();
    const site = await website(org.id);
    st.delivered.length = 0;
    const r = await makeMonthlySummary(org, site, { month: '2026-11', now: new Date('2026-12-02T01:00:00Z'), scheduled: true, log });
    expect(r.reused).toBe(false);
    expect(st.delivered).toEqual([]);
  });
});

describe('L4 one whole-month summary per website and month', () => {
  it('the job and a person at the same moment store one row and deliver once', async () => {
    const org = await company();
    const site = await website(org.id);
    // something in the month, so the summary is delivered
    await siteReport(org.id, site.id, '2026-12-01T00:30:00Z', '2026-11-30');
    st.delivered.length = 0;
    const now = new Date('2026-12-02T01:00:00Z');
    const [a, b] = await Promise.all([
      makeMonthlySummary(org, site, { month: '2026-11', now, scheduled: true, log }),
      makeMonthlySummary(org, site, { month: '2026-11', now, log }),
    ]);
    expect(await finals(site.id, '2026-11')).toHaveLength(1);
    expect(a.reportId).toBe(b.reportId);
    expect([a.reused, b.reused].filter(Boolean)).toHaveLength(1);
    expect(st.delivered).toEqual([a.reused ? b.reportId : a.reportId]);
  });
});

describe('L5 "What changed" leaves out our team\'s Trial readings', () => {
  const comp = (siteId: string, orgId: string, runId: string, at: string, domains: string[], trial: boolean) =>
    db.insert(schema.reports).values({
      orgId,
      siteId,
      stage: 'ki_competitors',
      status: 'completed',
      title: 'Competitors',
      receivedAt: new Date(at),
      summary: trial ? { trial: true } : {},
      payload: { status: 'ok', run_id: runId, market: 'US', ...(trial ? { mode: 'trial' } : { mode: 'on' }), competitors: domains.map((d) => ({ comp_domain: d, class: 'direct', status: '' })) },
    });

  it('the first On reading after Trial readings has nothing to compare with; a second On reading is compared with the first', async () => {
    const org = await company();
    const site = await website(org.id);
    await comp(site.id, org.id, 'r1', '2026-11-08T10:00:00Z', ['a.com', 'b.com', 'old-trial.com'], true);
    await comp(site.id, org.id, 'r2', '2026-11-13T10:00:00Z', ['a.com', 'b.com'], false);
    expect((await kiChangesFor(site.id)).competitors).toBeNull();
    await comp(site.id, org.id, 'r3', '2026-12-13T10:00:00Z', ['a.com', 'c.com'], false);
    const c = (await kiChangesFor(site.id)).competitors;
    expect(c).not.toBeNull();
    expect(JSON.stringify(c)).not.toMatch(/old-trial\.com/);
  });
});
