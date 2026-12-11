import { describe, expect, it } from 'vitest';
import { LOST_REASONS, lostReasonOf, lostRowAction, redirectRule, redirectsToAdd } from './lost-links';
import { draftGate, deadNamed } from './draft-qa';

// R3-P1 (round 3, spec items 2 and 4): every lost link says why and has one action; one "Redirects to add" list; a dead-link pitch names
// the dead link.

// R3-5: the backlink check's broken pages in the shape of the site plan's inputs
const rc = (items: { brokenUrl: string; redirectTo: string; links?: number; domains?: string[]; status?: number }[]) => ({ receivedAt: '2026-12-01T00:00:00.000Z', items: items.map((x) => ({ links: 0, domains: [], ...x })) });
const row = (lostReason: string, over: Partial<Parameters<typeof lostRowAction>[0]> = {}) => ({
  refDomain: 'erp-guide.example', fromUrl: 'https://erp-guide.example/best-erp', toUrl: 'https://queue.test/erp', lostReason, linkType: 'editorial', spamScore: 0, pageTitle: 'Best ERP tools', ...over,
});

describe('every lost reason has a plain label (item 2)', () => {
  it('the four main reasons read as the client sees them', () => {
    expect(lostReasonOf('link_removed').label).toBe('Link taken out');
    expect(lostReasonOf('page_gone').label).toBe('Page removed');
    expect(lostReasonOf('redirected_away').label).toBe('URL changed');
    expect(lostReasonOf('domain_gone').label).toBe('Site down');
    expect(lostReasonOf('target_gone').label).toBe('Your page is gone');
  });
  it('no client text has an em dash, curly quote or three dots', () => {
    for (const r of Object.values(LOST_REASONS)) expect(`${r.label} ${r.text}`).not.toMatch(/[—‘’“”…]|\.\.\./);
  });
  it('an unknown reason still shows something', () => {
    expect(lostReasonOf('').label).toBe('Lost');
  });
});

describe('one action per lost row (item 2)', () => {
  it('link taken out: Ask for it back, with the pitch body of the pitch route (type lost)', () => {
    const a = lostRowAction(row('link_removed'));
    expect(a.kind).toBe('ask_back');
    expect(a.label).toBe('Ask for it back');
    expect(a.pitch).toEqual({ prospectDomain: 'erp-guide.example', type: 'lost', pageUrl: 'https://erp-guide.example/best-erp', targetUrl: 'https://queue.test/erp' });
  });
  it('their page gone or moved: Ask where it moved', () => {
    expect(lostRowAction(row('page_gone')).label).toBe('Ask where it moved');
    expect(lostRowAction(row('redirected_away')).kind).toBe('ask_moved');
  });
  it('site down: Dismiss, never a pitch', () => {
    const a = lostRowAction(row('domain_gone'));
    expect(a.kind).toBe('dismiss');
    expect(a.pitch).toBeUndefined();
  });
  it('a junk site (job board, farm, spam) is never pitched: Dismiss with the reason', () => {
    for (const over of [{ refDomain: 'jobs.example', fromUrl: 'https://indeed.com/viewjob?jk=1' }, { spamScore: 80 }, { linkType: 'spam' }]) {
      const a = lostRowAction(row('link_removed', over));
      expect(a.kind, JSON.stringify(over)).toBe('dismiss');
      expect(a.pitch).toBeUndefined();
    }
  });
  it('our own page gone: Add the redirect, with the rule from the one list', () => {
    const redirects = redirectsToAdd({ reclaim: rc([{ brokenUrl: 'https://queue.test/erp', redirectTo: 'https://queue.test/erp-services', links: 2, domains: ['erp-guide.example'], status: 404 }]) });
    const a = lostRowAction(row('target_gone'), { redirects });
    expect(a.kind).toBe('redirect');
    expect(a.redirect?.rule).toBe('301 /erp -> https://queue.test/erp-services');
  });
  it('a link taken out from a page whose target we moved is asked back to the new address', () => {
    const redirects = redirectsToAdd({ reclaim: rc([{ brokenUrl: 'https://queue.test/erp', redirectTo: 'https://queue.test/erp-services', links: 1 }]) });
    expect(lostRowAction(row('link_removed'), { redirects }).pitch?.targetUrl).toBe('https://queue.test/erp-services');
  });
  it('dismissed or already asked: no button', () => {
    expect(lostRowAction(row('link_removed'), { prospect: { status: 'rejected' } }).state).toBe('dismissed');
    expect(lostRowAction(row('link_removed'), { prospect: { status: 'new', linkState: 'to_review' } }).state).toBe('asked');
    expect(lostRowAction(row('link_removed'), { prospect: { status: 'contacted' } }).state).toBe('asked');
    expect(lostRowAction(row('link_removed'), { prospect: { status: 'new', linkState: 'to_write' } }).kind).toBe('none');
  });
});

describe('one "Redirects to add" list (item 2)', () => {
  it('reclaim (linked from other sites) first, then the Wayback addresses, each with its 301 rule', () => {
    const r = redirectsToAdd({
      reclaim: rc([{ brokenUrl: 'https://queue.test/old-crm', redirectTo: 'https://queue.test/crm', links: 3, domains: ['a.example', 'b.example'], status: 404 }]),
      wayback: [{ from: 'https://queue.test/2019/pricing', to: 'https://queue.test/pricing', reason: 'An old address that now answers 404.' }],
    });
    expect(r.map((x) => x.source)).toEqual(['reclaim', 'wayback']);
    expect(r[0]!.links).toBe(3);
    expect(r[0]!.reason).toMatch(/3 sites link/);
    expect(r[1]!.rule).toBe('301 /2019/pricing -> https://queue.test/pricing');
  });
  it('the same old address from both sources is listed once, as reclaim', () => {
    const r = redirectsToAdd({ reclaim: rc([{ brokenUrl: 'https://queue.test/old', redirectTo: 'https://queue.test/new', links: 1 }]), wayback: [{ from: 'https://www.queue.test/old/', to: 'https://queue.test/new' }] });
    expect(r).toHaveLength(1);
    expect(r[0]!.source).toBe('reclaim');
  });
  it('an entry with no target is left out', () => {
    expect(redirectsToAdd({ reclaim: rc([{ brokenUrl: 'https://queue.test/x', redirectTo: '' }]), wayback: [{ from: 'https://queue.test/y', to: '' }] })).toEqual([]);
  });
  it('the rule keeps the query', () => {
    expect(redirectRule('https://queue.test/a?b=1', 'https://queue.test/c')).toBe('301 /a?b=1 -> https://queue.test/c');
  });
});

describe('a dead-link pitch names the dead link (item 4, twin of the engine gate)', () => {
  const ctx = { domain: 'queue.test', targetUrl: 'https://queue.test/crm-services' };
  const base = { type: 'broken', to: 'editor@list.example', prospectDomain: 'list.example', pageUrl: 'https://list.example/crm-tools', pageTitle: 'CRM tools for support teams', deadUrl: 'https://oldvendor.example/crm-guide', deadAnchor: 'CRM setup guide' };
  const mail = (mid: string) => [{ subject: 'A link on your CRM tools page', body: `Hello, I read "CRM tools for support teams" on your site. ${mid} Our page https://queue.test/crm-services covers the same ground. Would it fit there?\n\nSara Khan, Queue Co` }];
  it('naming it by its link text or address passes', () => {
    expect(draftGate({ ...base, steps: mail('The link "CRM setup guide" on it no longer opens.') }, ctx).held.join(' ')).not.toMatch(/dead link/);
    expect(draftGate({ ...base, steps: mail('The link to oldvendor.example/crm-guide no longer opens.') }, ctx).held.join(' ')).not.toMatch(/dead link/);
  });
  it('not naming it is held, with the label to name', () => {
    const v = draftGate({ ...base, steps: mail('One of the links on it no longer opens.') }, ctx);
    expect(v.ok).toBe(false);
    expect(v.held.join(' ')).toMatch(/does not name the dead link on their page \("CRM setup guide"\)/);
  });
  it('a resource pitch with the broken angle is held the same way; without a dead link on file it is held too', () => {
    expect(draftGate({ ...base, type: 'resource', angle: 'broken', steps: mail('One link no longer opens.') }, ctx).held.join(' ')).toMatch(/does not name the dead link/);
    expect(draftGate({ ...base, deadUrl: '', deadAnchor: '', steps: mail('One link no longer opens.') }, ctx).held.join(' ')).toMatch(/no dead link on file/);
  });
  it('a generic link text ("click here") does not count as naming it', () => {
    expect(deadNamed('The link "click here" is dead.', { url: 'https://x.example/abc-page', anchor: 'click here' })).toBe(false);
    expect(deadNamed('The link to x.example/abc-page is dead.', { url: 'https://x.example/abc-page', anchor: 'click here' })).toBe(true);
  });
});
