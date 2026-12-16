import { beforeEach, describe, expect, it, vi } from 'vitest';

// AUDIT B-4 (2026-12-12): a mailbox host typed by the customer must not make the API connect into its own network.
const answers: Record<string, { address: string; family: number }[]> = {};
vi.mock('node:dns/promises', async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  return { ...real, lookup: vi.fn(async (h: string) => { if (!answers[h]) throw Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' }); return answers[h]; }) };
});

const { mailHostAddress, testMailbox } = await import('../src/services/mail');

describe('mailbox host guard', () => {
  beforeEach(() => {
    for (const k of Object.keys(answers)) delete answers[k];
    answers['smtp.example.com'] = [{ address: '93.184.216.34', family: 4 }];
    answers['postgres'] = [{ address: '172.18.0.3', family: 4 }];
    answers['mixed.example.com'] = [{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.5', family: 4 }];
  });

  it('refuses private, loopback, link-local and metadata addresses, as literals or as names', async () => {
    for (const h of ['127.0.0.1', '169.254.169.254', '10.1.2.3', '192.168.1.1', '::1', '[::1]', 'postgres', 'mixed.example.com'])
      await expect(mailHostAddress(h), h).rejects.toThrow(/not a public mail server address/);
  });

  it('a name with no answer is refused as not found', async () => {
    await expect(mailHostAddress('nowhere.example')).rejects.toThrow(/could not be found/);
  });

  it('a public name connects to the checked address and keeps the name for TLS', async () => {
    expect(await mailHostAddress('smtp.example.com')).toEqual({ address: '93.184.216.34', servername: 'smtp.example.com' });
    expect(await mailHostAddress('1.1.1.1')).toEqual({ address: '1.1.1.1' });
  });

  it('the connection test reports the refusal for both servers and connects to nothing', async () => {
    const r = await testMailbox({ smtpHost: '169.254.169.254', smtpPort: 25, smtpSecure: false, imapHost: 'postgres', imapPort: 5432, imapSecure: false, username: 'u', password: 'p' }, 'me@example.com');
    expect(r.smtp).toEqual({ ok: false, error: '169.254.169.254 is not a public mail server address' });
    expect(r.imap.ok).toBe(false);
    expect(r.imap.error).toBe('postgres is not a public mail server address');
  });
});
