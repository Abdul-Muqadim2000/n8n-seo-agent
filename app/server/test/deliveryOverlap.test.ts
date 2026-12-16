import { describe, expect, it, vi } from 'vitest';

// AUDIT D-3 (2026-12-12): account / report mail has timeouts, and the scheduled digest timer never runs two passes at once.
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_SMTP_HOST = 'smtp.example.com';
  process.env.SEO_SMTP_USER = 'reports@example.com';
  process.env.SEO_SMTP_PASSWORD = 'x';
});
const made = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock('nodemailer', async (orig) => {
  const real = (await orig()) as { default: Record<string, unknown> };
  const createTransport = (o: Record<string, unknown>) => (made.push(o), { sendMail: vi.fn(async () => ({ messageId: '<x>' })) });
  return { ...real, default: { ...real.default, createTransport } };
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());

const { db } = await import('../src/db');
const { deliveryTick } = await import('../src/services/reportDelivery');
const schema = await import('../src/db/schema');
const { sendReportMail, ACCOUNT_SMTP_TIMEOUTS } = await import('../src/lib/mailer');

const log = { info: () => undefined, warn: () => undefined, error: () => undefined } as never;

describe('mail timeouts and the digest timer (D-3)', () => {
  it('the account / report transport carries connection, greeting and socket timeouts', async () => {
    await sendReportMail({ to: 'a@example.com', subject: 's', lines: ['x'] } as never, log).catch(() => undefined);
    expect(made.length).toBeGreaterThan(0);
    expect(made[0]).toMatchObject(ACCOUNT_SMTP_TIMEOUTS);
    expect(ACCOUNT_SMTP_TIMEOUTS.socketTimeout).toBeLessThan(120_000);
  });

  it('a second tick while the first is still running does nothing', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const spy = vi.spyOn(db.query.organizations, 'findMany').mockImplementation((async () => {
      await gate;
      return [];
    }) as never);
    const first = deliveryTick(log);
    expect(await deliveryTick(log)).toBe(0);
    release();
    expect(await first).toBe(0);
    expect(spy).toHaveBeenCalledTimes(1);
    // and the next one after it runs again
    await deliveryTick(log);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  // AUDIT D-9: the pass read one unordered page of 500 companies; companies past it never got a digest
  it('walks every company, a page at a time, in id order', async () => {
    for (let i = 0; i < 5; i++)
      await db.insert(schema.organizations).values({ name: `Digest ${i}`, slug: `digest-${i}-${Date.now()}`, hookToken: `tok-digest-${i}-${Date.now()}`, monthlyBudgetUsd: 25 });
    const all = (await db.query.organizations.findMany()).filter((o) => !o.disabled).map((o) => o.id).sort();
    expect(all.length).toBeGreaterThanOrEqual(5);
    const seen: string[] = [];
    let calls = 0;
    const real = db.query.organizations.findMany.bind(db.query.organizations);
    const spy = vi.spyOn(db.query.organizations, 'findMany').mockImplementation((async (q: never) => {
      calls++;
      const rows = (await real(q)) as { id: string }[];
      seen.push(...rows.map((r) => r.id));
      return rows;
    }) as never);
    await deliveryTick(log, new Date(), 2);
    spy.mockRestore();
    expect(seen).toEqual(all);
    expect(calls).toBeGreaterThanOrEqual(3);
  });
});
