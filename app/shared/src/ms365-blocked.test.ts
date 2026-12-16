// Launch gaps 2026-12-16 (A1, item 2): Microsoft 365's "SMTP AUTH is disabled" answers read as one plain message.
import { describe, expect, it } from 'vitest';
import { MS365_BLOCKED, MS365_BLOCKED_NOT_ENABLED, ms365AuthBlocked, ms365AuthRefusal, ms365BlockedText, ms365RefusedText } from './outreach';

describe('ms365AuthBlocked', () => {
  it('reads 535 5.7.139 (SMTP AUTH off for the tenant)', () => {
    expect(ms365AuthBlocked({ smtpError: 'Invalid login: 535 5.7.139 Authentication unsuccessful, SmtpClientAuthentication is disabled for the Tenant. Visit https://aka.ms/smtp_auth_disabled for more information.' })).toBe(true);
  });
  // REVIEW_APP M3 (2026-12-16): Exchange answers a mistyped password with 535 5.7.3 too, so it is not "blocked" for certain
  it('5.7.57 and a bare 535 5.7.3 are not "blocked": they can be a wrong password', () => {
    expect(ms365AuthBlocked({ smtpError: '530 5.7.57 Client not authenticated to send mail' })).toBe(false);
    expect(ms365AuthBlocked({ smtpError: 'Invalid login: 535 5.7.3 Authentication unsuccessful [AM0PR01CA0000.eurprd01.prod.exchangelabs.com]' })).toBe(false);
    expect(ms365AuthBlocked({ smtpError: '535 5.7.3 Authentication unsuccessful: basic authentication is disabled' })).toBe(true);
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

describe('ms365AuthRefusal (M3)', () => {
  const bare = 'Invalid login: 535 5.7.3 Authentication unsuccessful [AM0PR01CA0000.eurprd01.prod.exchangelabs.com]';
  it('5.7.139 and the "disabled" texts are blocked', () => {
    expect(ms365AuthRefusal({ smtpError: '535 5.7.139 Authentication unsuccessful, SmtpClientAuthentication is disabled for the Tenant.', smtpHost: 'smtp.office365.com' })).toBe('blocked');
  });
  it('a bare 535 5.7.3 or 5.7.57 on Microsoft\'s server is refused (password or the organisation)', () => {
    expect(ms365AuthRefusal({ smtpError: bare, smtpHost: 'smtp.office365.com' })).toBe('refused');
    expect(ms365AuthRefusal({ smtpError: '530 5.7.57 Client not authenticated to send mail', smtpHost: 'smtp.office365.com' })).toBe('refused');
    expect(ms365AuthRefusal({ smtpError: bare })).toBe('refused'); // host not known
  });
  it('on-premises Exchange (its own host) is not sent to a Microsoft button', () => {
    expect(ms365AuthRefusal({ smtpError: bare, smtpHost: 'mail.example-company.com' })).toBeNull();
  });
  it('the words name the password first, both causes, and keep the server\'s answer', () => {
    const on = ms365RefusedText(true, bare);
    expect(on).toMatch(/^Microsoft did not accept this sign-in\. Check the password/);
    expect(on).toMatch(/app password/);
    expect(on).toMatch(/switched password sign-in off\. Then use Sign in with Microsoft instead\./);
    expect(on).toMatch(/The mail server answered: Invalid login: 535 5\.7\.3/);
    const off = ms365RefusedText(false, '');
    expect(off).not.toMatch(/use Sign in with Microsoft instead/);
    expect(off).toMatch(/write to our support/);
    expect(off).not.toMatch(/answered/);
    expect(on + off).not.toMatch(/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026]/);
  });
});
