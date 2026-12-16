import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// AUDIT C-2 (2026-12-12): the sender sent a follow-up and then wrote the sequence back as `active` with no condition. A reply read by the
// inbox poll (or Stop / Pause by the person, a win from the Link Builder) while that e-mail was going out was overwritten, and the next
// follow-up went to someone who had already answered. The send below records a reply mid-send, exactly that race.

const st = vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.LOG_LEVEL = 'silent';
  return { during: null as null | (() => Promise<void>), sends: 0 };
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => ({ ...(await orig<typeof import('../src/n8n/client')>()), siteRows: vi.fn(async () => []), siteAdmin: vi.fn(async () => ({ ok: true })) }));
vi.mock('../src/services/mail', async (orig) => {
  const real = await orig<typeof import('../src/services/mail')>();
  return {
    ...real,
    connOf: vi.fn(() => ({})),
    savesSentCopy: vi.fn(() => true),
    smtpTransport: vi.fn(() => ({
      sendMail: vi.fn(async (m: { messageId?: string }) => {
        st.sends++;
        if (st.during) await st.during();
        return { messageId: m.messageId ?? '<x@test>' };
      }),
    })),
  };
});

const { db, schema } = await import('../src/db');
const { senderTick } = await import('../src/services/outreachJobs');
const log = { info: () => undefined, warn: () => undefined, error: () => undefined };
// a Wednesday, 10:00 UTC: inside the mailbox's send window
const NOW = new Date('2026-12-09T10:00:00Z');
let seqId = '';

beforeAll(async () => {
  const [org] = await db.insert(schema.organizations).values({ name: 'Race Co', slug: 'race-co', hookToken: 'race-token-0000000000000000', monthlyBudgetUsd: 50 }).returning();
  const [site] = await db.insert(schema.sites).values({ orgId: org.id, domain: 'race.example', country: 'United Arab Emirates', verificationToken: 't', verifiedAt: new Date() }).returning();
  const [mb] = await db
    .insert(schema.mailboxes)
    .values({ orgId: org.id, fromName: 'Ann', fromEmail: 'ann@race.example', smtpHost: 'smtp.race.example', imapHost: 'imap.race.example', username: 'ann', secret: 'x', signatureName: 'Ann', company: 'Race Co', postalAddress: '1 Road', timezone: 'UTC', windowStart: 0, windowEnd: 24, startedAt: new Date('2026-10-01T00:00:00Z') })
    .returning();
  const [q] = await db
    .insert(schema.outreachSequences)
    .values({
      orgId: org.id, siteId: site.id, mailboxId: mb.id, prospectDomain: 'blog.example', prospectType: 'resource', toEmail: 'editor@blog.example', status: 'active', step: 1,
      startedAt: new Date('2026-12-01T10:00:00Z'), nextAt: new Date('2026-12-09T09:00:00Z'),
      steps: [{ step: 0, waitDays: 0, subject: 'Your list', body: 'Hello.' }, { step: 1, waitDays: 4, subject: 'Re: Your list', body: 'Following up.' }, { step: 2, waitDays: 4, subject: 'Re: Your list', body: 'Last note.' }],
    } as typeof schema.outreachSequences.$inferInsert)
    .returning();
  seqId = q.id;
});
afterAll(async () => undefined);

describe('a reply recorded while a follow-up is being sent (AUDIT C-2)', () => {
  it('keeps the reply: no next follow-up is scheduled, the e-mail is still recorded as sent', async () => {
    st.during = async () => {
      await db.update(schema.outreachSequences).set({ status: 'replied', nextAt: null }).where(eq(schema.outreachSequences.id, seqId));
    };
    const sent = await senderTick(log, NOW);
    expect(st.sends).toBe(1);
    expect(sent).toBe(1);
    const q = (await db.query.outreachSequences.findFirst({ where: eq(schema.outreachSequences.id, seqId) }))!;
    expect(q.status).toBe('replied');
    expect(q.nextAt).toBeNull();
    expect(q.step).toBe(2);
    expect(q.lastSentAt).not.toBeNull();   // sendStep stamps its own clock, not the tick's
    // and the next tick sends nothing to the person who answered
    st.during = null;
    expect(await senderTick(log, new Date('2026-12-16T10:00:00Z'))).toBe(0);
    expect(st.sends).toBe(1);
  });
});
