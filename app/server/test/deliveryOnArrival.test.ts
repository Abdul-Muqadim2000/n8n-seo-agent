import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

// REVIEW_APP H1 (launch gaps 2026-12-16): a company on a weekly summary (the default for new companies since A1) got every report
// e-mailed as it arrived AND again in the Monday summary. Only `each` sends at callback time; a summary company gets its reports in
// the summary only; "Send it now" (force) still sends one report at once.
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_SMTP_HOST = 'smtp.example.com';
  process.env.SEO_SMTP_USER = 'reports@example.com';
  process.env.SEO_SMTP_PASSWORD = 'x';
});
const sent = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock('nodemailer', async (orig) => {
  const real = (await orig()) as { default: Record<string, unknown> };
  const createTransport = () => ({ sendMail: vi.fn(async (m: Record<string, unknown>) => (sent.push(m), { messageId: '<x>' })) });
  return { ...real, default: { ...real.default, createTransport } };
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());

const { db } = await import('../src/db');
const schema = await import('../src/db/schema');
const { deliverReport, deliveryTick, retryTick } = await import('../src/services/reportDelivery');
vi.setConfig({ testTimeout: 30_000 });

const log = { info: () => undefined, warn: () => undefined, error: () => undefined } as never;
let n = 0;

async function company(frequency: string, lastRunAt: Date | null = null) {
  n++;
  const [org] = await db
    .insert(schema.organizations)
    .values({
      name: `Arrival ${n}`,
      slug: `arrival-${n}-${Date.now()}`,
      hookToken: `tok-arrival-${n}-${Date.now()}`,
      monthlyBudgetUsd: 25,
      deliverySettings: { frequency, weekday: 0, hour: 8, email: { enabled: true, recipients: [`owner${n}@arrival.test`] }, webhook: { enabled: false } } as never,
      deliveryLastRunAt: lastRunAt,
    })
    .returning();
  const [report] = await db
    .insert(schema.reports)
    .values({ orgId: org!.id, stage: 'site_audit', status: 'success', title: `Technical audit ${n}`, summary: { healthScore: 80 }, payload: { health_score: 80 } })
    .returning();
  return { org: org!, report: report! };
}

const mailsTo = (orgId: string, to: string) => sent.filter((m) => JSON.stringify(m.to ?? '').includes(to) || JSON.stringify(m).includes(orgId));

describe('H1 report delivery: summary companies get no e-mail per report', () => {
  it('a weekly company receives nothing at callback time, and the report goes out once in its summary', async () => {
    const { org, report } = await company('weekly', new Date(Date.now() - 8 * 86_400_000));
    const before = sent.length;
    const res = await deliverReport(org.id, report.id, log);
    expect(res.delivered).toBe(false);
    expect(res.reason).toMatch(/weekly summary/i);
    expect(sent.length).toBe(before);
    expect(await db.query.reportDeliveries.findMany({ where: eq(schema.reportDeliveries.orgId, org.id) })).toEqual([]);
    // the summary is due (last run 8 days ago): one message carries the report
    await deliveryTick(log);
    const rows = await db.query.reportDeliveries.findMany({ where: eq(schema.reportDeliveries.orgId, org.id) });
    expect(rows.filter((r) => r.status === 'sent')).toHaveLength(1);
    expect(rows[0]!.kind).toBe('weekly');
    expect(mailsTo(org.id, `owner${n}@arrival.test`).length).toBeGreaterThanOrEqual(1);
  });

  it('daily and monthly companies are held back the same way', async () => {
    for (const f of ['daily', 'monthly']) {
      const { org, report } = await company(f, new Date());
      const before = sent.length;
      expect((await deliverReport(org.id, report.id, log)).delivered).toBe(false);
      expect(sent.length).toBe(before);
    }
  });

  it('a company that chose "as each report arrives" still gets it at once', async () => {
    const { org, report } = await company('each');
    const before = sent.length;
    const res = await deliverReport(org.id, report.id, log);
    expect(res.delivered).toBe(true);
    expect(sent.length).toBe(before + 1);
  });

  it('"Send it now" (force) sends one report at once for a weekly company too', async () => {
    const { org, report } = await company('weekly', new Date());
    const before = sent.length;
    const res = await deliverReport(org.id, report.id, log, { force: true });
    expect(res.delivered).toBe(true);
    expect(sent.length).toBe(before + 1);
    // and its log row is written (the upsert on the partial unique index used to throw 42P10 after the mail had gone)
    const rows = await db.query.reportDeliveries.findMany({ where: eq(schema.reportDeliveries.orgId, org.id) });
    expect(rows.map((r) => r.status)).toEqual(['sent']);
    // a second "Send it now" updates the same row instead of failing
    await deliverReport(org.id, report.id, log, { force: true });
    const again = await db.query.reportDeliveries.findMany({ where: eq(schema.reportDeliveries.orgId, org.id) });
    expect(again).toHaveLength(1);
    expect(again[0]!.attempts).toBe(2);
  });

  it('a failed per-report delivery of a company that moved to a summary stops being retried', async () => {
    const { org, report } = await company('weekly', new Date());
    const [row] = await db
      .insert(schema.reportDeliveries)
      .values({ orgId: org.id, reportId: report.id, channel: 'email', status: 'failed', kind: 'each', attempts: 1, nextAttemptAt: new Date(Date.now() - 60_000) })
      .returning();
    const before = sent.length;
    await retryTick(log);
    expect(sent.length).toBe(before);
    const after = await db.query.reportDeliveries.findFirst({ where: eq(schema.reportDeliveries.id, row!.id) });
    expect(after!.nextAttemptAt).toBeNull();
  });
});
