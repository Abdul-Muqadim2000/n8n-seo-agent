import { describe, expect, it } from 'vitest';
import { AUTO_SEND_TYPES, autoSendHold, PITCH_TYPE_REFUSED, PITCH_TYPES, pitchKey } from './pitch-types';
import { pitchRequestSchema } from './schemas';
import { profileUrlProblem, PROFILE_URL_NOT_PUBLIC } from './brand-links';
import { publicUrlHost } from './domain';
import { redirectsToAdd } from './lost-links';
import { siteRedirectPlan } from './site-tasks';
import { planAdvises } from './redirect-plan';
import { BLUESKY_REPLY_MAX, draftGate } from './draft-qa';

// Independent review of backlinks round 3, the app half: R3-1 (auto mode allow-list), R3-13 (pitch types), R3-4 (brand profile address),
// R3-5 (one redirect plan), R3-11 (Bluesky reply length).

describe('R3-13: a pitch on demand is asked only for a type the Link Builder drafts', () => {
  it('press, digest, reclaim, redirect and unknown types are refused in plain words', () => {
    for (const type of ['press', 'digest', 'reclaim', 'redirect', 'listing', 'whatever']) {
      const r = pitchRequestSchema.safeParse({ prospectDomain: 'news-site.com', type });
      expect(r.success).toBe(false);
      expect(r.error!.issues[0]!.message).toBe(PITCH_TYPE_REFUSED);
    }
    expect(PITCH_TYPE_REFUSED).not.toMatch(/[—‘’“”…]|\.\.\./);
  });
  it('every drafting type is taken (case and spaces cleaned)', () => {
    for (const type of PITCH_TYPES) expect(pitchRequestSchema.safeParse({ prospectDomain: 'news-site.com', type }).success).toBe(true);
    expect(pitchRequestSchema.parse({ prospectDomain: 'news-site.com', type: ' Data_Report ' }).type).toBe('data_report');
  });
});

describe('R3-1: which drafted pitches the automatic mode may send', () => {
  it('only the allow-listed types, never a journalist answer or a round-3 type', () => {
    for (const type of ['gap', 'mention', 'lost', 'data_report', 'tool', 'press', 'digest', 'redirect', '']) expect(autoSendHold({ type, request_id: 'lb-1', prospect_domain: 'a.com' })).toBe('type');
    for (const type of AUTO_SEND_TYPES) expect(autoSendHold({ type, request_id: 'lb-1', prospect_domain: 'a.com' })).toBe('');
  });
  it('a pitch a person asked for: by the run that wrote it, or by the recorded request', () => {
    expect(autoSendHold({ type: 'resource', request_id: 'app-pitch-x1', prospect_domain: 'a.com' })).toBe('asked');
    expect(autoSendHold({ type: 'resource', request_id: 'lb-9', prospect_domain: 'A.com' }, new Set([pitchKey('a.com', 'resource')]))).toBe('asked');
    expect(autoSendHold({ type: 'resource', request_id: 'lb-9', prospect_domain: 'a.com' }, new Set([pitchKey('a.com', 'list')]))).toBe('');
  });
});

describe('R3-4: the brand profile address passes the safe fetcher rules', () => {
  it('IP literals, private and local names, credentials and other ports are refused', () => {
    for (const u of [
      'http://10.128.0.2:5678/healthz',
      'http://169.254.169.254/latest/meta-data',
      'https://127.0.0.1/x',
      'https://2130706433/',
      'http://0x7f.1/',
      'https://[::1]/x',
      'https://[fd00::1]/x',
      'https://localhost/acme',
      'https://n8n.internal/x',
      'https://printer.local/x',
      'https://user:pass@github.com/acme',
      'https://good.com:x@10.0.0.5/',
      'https://github.com:8443/acme',
      'ftp://github.com/acme',
    ]) expect([u, profileUrlProblem(u, 'acme.com')]).toEqual([u, u.startsWith('ftp') ? 'Enter the full address of your profile, starting with https://' : PROFILE_URL_NOT_PUBLIC]);
    expect(PROFILE_URL_NOT_PUBLIC).not.toMatch(/[—‘’“”…]|\.\.\./);
  });
  it('a public profile address is taken, ports 80 and 443 too; the own website is still refused', () => {
    for (const u of ['https://github.com/acme/tool', 'https://medium.com/@acme', 'http://www.crunchbase.com/organization/acme', 'https://github.com:443/acme', 'http://github.com:80/acme']) expect(profileUrlProblem(u, 'acme.com')).toBe('');
    expect(profileUrlProblem('https://blog.acme.com/about', 'acme.com')).toMatch(/your own website/);
  });
  it('the shared rule is the safe fetcher one: https only unless asked, any port unless limited', () => {
    expect(publicUrlHost('https://Example-Site.com:8443/x')).toBe('example-site.com');
    expect(publicUrlHost('http://example-site.com/x')).toBeNull();
    expect(publicUrlHost('http://example-site.com/x', { http: true })).toBe('example-site.com');
    expect(publicUrlHost('https://example-site.com:8443/x', { ports: [443] })).toBeNull();
    expect(publicUrlHost('not a url')).toBeNull();
  });
});

describe('R3-5: "Redirects to add" is read from the website\'s one redirect plan', () => {
  const A = 'https://queue.test/crm-guide';
  const B = 'https://queue.test/crm-guide-2';
  const reclaim = (from: string, to: string) => ({ receivedAt: '2026-12-01T00:00:00.000Z', items: [{ brokenUrl: from, redirectTo: to, links: 2, domains: ['x.example'] }] });
  const merges = { pairs: [{ from: B, to: A, at: '2026-12-01' }] };
  it('a merge step B -> A and a broken-page pair A -> B: the list never asks for A -> B (the two would loop)', () => {
    const plan = siteRedirectPlan({ merges, reclaim: reclaim(A, B), served: [] }, []);
    expect(planAdvises(plan, B, A)).toBe(true);   // the Pipeline's merge step stands
    expect(redirectsToAdd({ merges, reclaim: reclaim(A, B), served: [], stored: [] })).toEqual([]);
    // the same from the Wayback side
    expect(redirectsToAdd({ merges, reclaim: null, served: [], wayback: [{ from: A, to: B }] })).toEqual([]);
    // without the merge step the pair is listed
    expect(redirectsToAdd({ merges: null, reclaim: reclaim(A, B), served: [] }).map((x) => x.rule)).toEqual(['301 /crm-guide -> https://queue.test/crm-guide-2']);
  });
  it('the Wayback addresses never change what the plan decides for the Pipeline steps', () => {
    const inputs = { merges, reclaim: reclaim('https://queue.test/old', A), served: [] };
    const without = siteRedirectPlan(inputs, []);
    const withWb = siteRedirectPlan(inputs, [], [{ from: A, to: B, source: 'wayback' }, { from: 'https://queue.test/2019', to: A, source: 'wayback' }]);
    expect(withWb.refused.filter((r) => r.source !== 'wayback')).toEqual(without.refused);
    expect(withWb.advised.filter((a) => a.source !== 'wayback').map((a) => [a.from, a.source])).toEqual(without.advised.map((a) => [a.from, a.source]));
  });
  it('a redirect the website already serves is left out (also through a chain); a different target stays advised', () => {
    const OLD = 'https://queue.test/old-crm';
    const NEW = 'https://queue.test/crm';
    expect(redirectsToAdd({ merges: null, reclaim: reclaim(OLD, NEW), served: [{ from: 'https://www.queue.test/old-crm/', to: NEW }] })).toEqual([]);
    expect(redirectsToAdd({ merges: null, reclaim: reclaim(OLD, NEW), served: [{ from: OLD, to: 'https://queue.test/x' }, { from: 'https://queue.test/x', to: NEW }] })).toEqual([]);
    // the merge pairs our daily check found done count as served (the stored merge step)
    const stored = [{ key: 'indexing:merge', kind: 'index_merge' as const, payload: { pairs: [] }, lastCheck: { ok: true, at: '2026-12-02T00:00:00.000Z', message: '', pairs: [{ from: OLD, to: NEW, done: true }] }, doneAt: null, skippedAt: null, skippedBy: null, missAt: null, lastCheckAt: null }];
    expect(redirectsToAdd({ merges: null, reclaim: reclaim(OLD, NEW), served: [], stored: stored as never })).toEqual([]);
    expect(redirectsToAdd({ merges: null, reclaim: reclaim(OLD, NEW), served: [{ from: OLD, to: 'https://queue.test/elsewhere' }] }).map((x) => x.to)).toEqual([NEW]);
  });
});

describe('R3-11: a Bluesky reply is held past 300 characters (the engine LB Draft QA twin)', () => {
  const ctx = { domain: 'queue.test', targetUrl: 'https://queue.test/crm-services' };
  const them = { type: 'press', to: 'reporter@news.example', prospectDomain: 'news.example', replyBy: 'bluesky' };
  const reply = (extra: string) => [{ subject: 'Re: your request', body: `Hello, happy to share a view for your piece. Our page https://queue.test/crm-services has the numbers. ${extra}\n\n{{sender}}, Queue Co` }];
  it('over 300 characters (the sender slot counted as a name) it is held with the engine\'s words', () => {
    const long = reply('x'.repeat(260));
    const len = [...long[0]!.body.replace(/\{\{sender\}\}/g, 'A sender name')].length;
    expect(len).toBeGreaterThan(BLUESKY_REPLY_MAX);
    const v = draftGate({ ...them, steps: long }, ctx);
    expect(v.held).toContain(`the Bluesky reply is ${len} characters (at most 300)`);
  });
  it('a short reply, or an e-mail answer of any length, is not held for its length', () => {
    expect(draftGate({ ...them, steps: reply('') }, ctx).held.join(' ')).not.toMatch(/Bluesky/);
    expect(draftGate({ ...them, replyBy: '', steps: reply('x'.repeat(260)) }, ctx).held.join(' ')).not.toMatch(/Bluesky/);
  });
});
