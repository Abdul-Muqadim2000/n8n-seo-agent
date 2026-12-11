// BL-D: the link funnel on the shape of production on 2026-12-10 (243 pitch rows, 154 left out, 1 drafted, 18 held for an edit, no sequence ever).
import { describe, expect, it } from 'vitest';
import { funnelBlock, linkFunnel, ledgerLive, type FunnelOutreach } from './link-funnel';
import type { LinkStatusProspect, LinkStatusSequence } from './link-status';

const steps = JSON.stringify([{ step: 0, subject: 'A resource for your readers', body: 'Hello, your list of Open edX guides ...' }]);
const mk = (n: number, type: string, status: string, extra: Partial<FunnelOutreach> = {}): FunnelOutreach[] =>
  Array.from({ length: n }, (_, i) => ({ prospect_domain: `${type}${status.replace(/_/g, '')}${i}.org`, type, status, fit_reason: status === 'not_fit' ? 'off topic' : '', ...extra }));
const prod = (): FunnelOutreach[] => [
  ...mk(100, 'gap', 'not_fit'), ...mk(54, 'ai_source', 'not_fit'),
  ...mk(1, 'resource', 'drafted', { sequence_json: steps }), ...mk(18, 'ai_source', 'needs_edit', { sequence_json: steps }),
  ...mk(40, 'gap', 'needs_contact'), ...mk(20, 'resource', 'held'), ...mk(10, 'gap', 'ready'),
];

describe('linkFunnel', () => {
  it('shows where production stops: 243 found, 1 + 18 pitches written, nothing sent', () => {
    const f = linkFunnel(prod(), [], [], []);
    expect(prod()).toHaveLength(243);
    expect(f.total).toEqual({ found: 243, qualified: 89, pitch_ready: 19, contacted: 0, replied: 0, won: 0, live: 0 });
    expect(f.block).toMatchObject({ stage: 'contacted', code: 'needs_edit' });
    expect(f.block!.text).toBe('18 pitches wait for your edit before they can go.');
    expect(f.byType.map((t) => t.type)).toEqual(['gap', 'ai_source', 'resource']);
    expect(f.byType[0]!.counts.found).toBe(150);
  });
  it('a mailbox problem is the reason when it blocks sending', () => {
    const f = linkFunnel(mk(2, 'gap', 'drafted', { sequence_json: steps }), [], [], [], { canSend: { ok: false, why: 'Add your name to your mailbox.' } });
    expect(f.block).toMatchObject({ code: 'cannot_send', text: 'Add your name to your mailbox.' });
  });
  it('todo rows are ready, not sent, and counted', () => {
    const f = linkFunnel([...mk(3, 'listing', 'todo')], [], [], []);
    expect(f.total).toMatchObject({ found: 3, qualified: 3, pitch_ready: 3, contacted: 0 });
    expect(f.todo).toBe(3);
    expect(f.block!.code).toBe('todo');
  });
  // FX-A (review R-5): "Done" and "Not for us" on a to-do clear it from the open steps
  it('a to-do the client marked done counts as sent; one marked not for us is left out; neither waits for the client', () => {
    const f = linkFunnel([...mk(1, 'listing', 'todo'), ...mk(1, 'listing', 'done'), ...mk(1, 'gap', 'not_fit', { reason_code: 'client_declined', fit_reason: 'not for us (marked in the app)' })], [], [], []);
    expect(f.total).toMatchObject({ found: 3, qualified: 2, pitch_ready: 2, contacted: 1 });
    expect(f.todo).toBe(1);
  });
  it('walks one pitch from sent to a live link, and only a followed, indexable, found link is live', () => {
    const o: FunnelOutreach[] = [{ prospect_domain: 'blog.partner.com', type: 'resource', status: 'drafted', sequence_json: steps }, { prospect_domain: 'other.example.net', type: 'resource', status: 'drafted', sequence_json: steps }];
    const seq = (d: string, extra: Partial<LinkStatusSequence>): LinkStatusSequence => ({ prospectDomain: d, type: 'resource', status: 'active', startedAt: '2026-12-01T09:00:00Z', approvedAt: '2026-12-01T08:00:00Z', replyAt: null, replyClass: null, wonAt: null, ...extra });
    const p: LinkStatusProspect[] = [{ prospect_domain: 'blog.partner.com', type: 'resource', status: 'won', contacted_at: '2026-12-01', won_at: '2026-12-05', verified_at: '2026-12-05' }];
    const sq = [seq('blog.partner.com', { replyAt: '2026-12-03T10:00:00Z', replyClass: 'positive' }), seq('other.example.net', {})];
    const ledger = [{ ref_domain: 'partner.com', verify: 'found', rel: '', noindex: false, status: 'live' }];
    const f = linkFunnel(o, p, sq, ledger);
    expect(f.total).toEqual({ found: 2, qualified: 2, pitch_ready: 2, contacted: 2, replied: 1, won: 1, live: 1 });
    expect(f.block).toBeNull();
    const nofollow = linkFunnel(o, p, sq, [{ ref_domain: 'partner.com', verify: 'found', rel: 'nofollow', noindex: false }]);
    expect(nofollow.total.live).toBe(0);
    expect(nofollow.block).toMatchObject({ code: 'not_live' });
    expect(linkFunnel(o, p, sq, [{ ref_domain: 'partner.com', verify: 'found', rel: '', noindex: true }]).total.live).toBe(0);
    expect(linkFunnel(o, p, sq, [{ ref_domain: 'partner.com', verify: 'redirected_away', rel: '' }]).total.live).toBe(0);
  });
  it('a site the client declined after we wrote is contacted; a not_fit site is not qualified', () => {
    const sq: LinkStatusSequence[] = [{ prospectDomain: 'a.example.com', type: 'gap', status: 'finished', startedAt: '2026-12-01', approvedAt: '2026-12-01', replyAt: '2026-12-02', replyClass: 'declined', wonAt: null }];
    const f = linkFunnel([{ prospect_domain: 'a.example.com', type: 'gap', status: 'drafted', sequence_json: steps }, ...mk(1, 'gap', 'not_fit')], [], sq, []);
    expect(f.total).toMatchObject({ found: 2, qualified: 1, contacted: 1, replied: 1, won: 0 });
  });
  it('ledgerLive and funnelBlock edge cases', () => {
    expect(ledgerLive({ verify: 'found', rel: 'sponsored' })).toBe(false);
    expect(ledgerLive({ verify: 'found', rel: 'follow', noindex: 'false' })).toBe(true);
    expect(funnelBlock({ found: 0, qualified: 0, pitch_ready: 0, contacted: 0, replied: 0, won: 0, live: 0 })!.code).toBe('nothing_found');
    expect(funnelBlock({ found: 9, qualified: 0, pitch_ready: 0, contacted: 0, replied: 0, won: 0, live: 0 })!.code).toBe('all_left_out');
  });
});

// R2-APP (R-13): the live stage and the to-do state match the engine
describe('R-13 live stage and todo state', () => {
  it('a won row whose own won check is live with a followed link is live, before the ledger has read it', () => {
    const o: FunnelOutreach[] = [{ prospect_domain: 'won.example', type: 'resource', status: 'contacted', checks_json: JSON.stringify({ won: { state: 'live', rel: '', noindex: false } }) },
      { prospect_domain: 'nofollow.example', type: 'resource', status: 'contacted', checks_json: JSON.stringify({ won: { state: 'live', rel: 'nofollow' } }) }];
    const p: LinkStatusProspect[] = o.map((x) => ({ prospect_domain: x.prospect_domain, type: x.type, status: 'won', contacted_at: '2026-12-01', won_at: '2026-12-05', verified_at: '2026-12-05' }));
    const f = linkFunnel(o, p, [], []);
    expect(f.total).toMatchObject({ won: 2, live: 1 });
  });
});
