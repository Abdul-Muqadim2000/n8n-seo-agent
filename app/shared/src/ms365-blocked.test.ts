// Launch gaps 2026-12-16 (A1, item 2): Microsoft 365's "SMTP AUTH is disabled" answers read as one plain message.
import { describe, expect, it } from 'vitest';
import { MS365_BLOCKED, MS365_BLOCKED_NOT_ENABLED, ms365AuthBlocked, ms365BlockedText } from './outreach';

describe('ms365AuthBlocked', () => {
  it('reads 535 5.7.139 (SMTP AUTH off for the tenant)', () => {
    expect(ms365AuthBlocked({ smtpError: 'Invalid login: 535 5.7.139 Authentication unsuccessful, SmtpClientAuthentication is disabled for the Tenant. Visit https://aka.ms/smtp_auth_disabled for more information.' })).toBe(true);
  });
  it('reads 5.7.57 and 535 5.7.3', () => {
    expect(ms365AuthBlocked({ smtpError: '530 5.7.57 Client not authenticated to send mail' })).toBe(true);
    expect(ms365AuthBlocked({ smtpError: 'Invalid login: 535 5.7.3 Authentication unsuccessful [AM0PR01CA0000.eurprd01.prod.exchangelabs.com]' })).toBe(true);
  });
  it('an IMAP login refused by Microsoft counts; the same words on another host do not', () => {
    expect(ms365AuthBlocked({ imapError: 'AUTHENTICATE failed.', imapHost: 'outlook.office365.com' })).toBe(true);
    expect(ms365AuthBlocked({ imapError: 'AUTHENTICATE failed.', imapHost: 'imap.zoho.com' })).toBe(false);
  });
  it('a wrong Gmail password or a network error is not Microsoft', () => {
    expect(ms365AuthBlocked({ smtpError: 'Invalid login: 535-5.7.8 Username and Password not accepted.' })).toBe(false);
    expect(ms365AuthBlocked({ smtpError: 'connect ETIMEDOUT 1.2.3.4:587', imapHost: 'outlook.office365.com', imapError: 'connect ETIMEDOUT' })).toBe(false);
    expect(ms365AuthBlocked({})).toBe(false);
  });
  it('promises the button only when Sign in with Microsoft is switched on', () => {
    expect(ms365BlockedText(true)).toBe(MS365_BLOCKED);
    expect(MS365_BLOCKED).toBe('Your Microsoft 365 organisation blocks this sign-in method. Use Sign in with Microsoft instead.');
    expect(ms365BlockedText(false)).toBe(MS365_BLOCKED_NOT_ENABLED);
    expect(MS365_BLOCKED_NOT_ENABLED).not.toMatch(/Use Sign in with Microsoft instead/);
  });
});
