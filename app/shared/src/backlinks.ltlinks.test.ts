import { describe, expect, it } from 'vitest';
import { backlinkFigures, farmAlertText, newLinksThatCount } from './backlinks';
import { pitchesWaitingText } from './link-status';
import fx from './__fixtures__/tr28g-backlinks.json';

// LT-G2 / LT-G4 (launch test 2026-12-01): the production ledgers of 2026-11-28 (anonymised fixture of TR28-G)
type Row = [string, string, string, string, number, number, string, number, string];
const site = (k: 'devaicon.com' | 'techand.ai') => (fx as unknown as Record<string, { refs: Row[]; snapshot: { newFrom: string[] } }>)[k]!;
const refsOf = (rows: Row[]) => rows.map(([refDomain, linkType, verify, sources, spamScore, visits, status, hasPage, kind]) =>
  ({ refDomain, linkType, verify, sources: sources ? sources.split(',') : [], spamScore, visits, status, fromUrl: hasPage ? `https://${refDomain}/p` : '', kind }));

describe('LT-G2: the New tab and the New links tile are one list', () => {
  it('devaicon: the check listed 4 new links, one an automatic report page; tile and tab both read 3', () => {
    const d = site('devaicon.com');
    const refs = refsOf(d.refs);
    const links = d.snapshot.newFrom.map((fromDomain) => ({ fromDomain }));
    expect(links).toHaveLength(4);   // what the New tab counted before
    const f = backlinkFigures(refs, d.snapshot.newFrom);
    const t = newLinksThatCount(refs, links);
    expect(t.counted).toHaveLength(3);
    expect(t.counted.length).toBe(f.newSites);
    expect(t.ignored.length).toBe(f.newIgnored);
  });
  it('one row per referring site; a site the ledger does not know yet counts', () => {
    const t = newLinksThatCount([], [{ fromDomain: 'a.example' }, { fromDomain: 'www.a.example' }, { fromDomain: 'b.example' }]);
    expect(t.counted.map((x) => x.fromDomain)).toEqual(['a.example', 'b.example']);
  });
  it('devaicon: the Lost tile is 2 and the 2 links missed once are named apart (the tab counted 4)', () => {
    const f = backlinkFigures(refsOf(site('devaicon.com').refs));
    expect(f.lost).toBe(2);
    expect(f.atRisk).toBe(2);
  });
  it('techand: still 4 sites, 0 lost, 0 new', () => {
    const f = backlinkFigures(refsOf(site('techand.ai').refs), site('techand.ai').snapshot.newFrom);
    expect([f.sites, f.lost, f.newSites]).toEqual([4, 0, 0]);
  });
});

describe('LT-G2: the link-farm alert says what it counts', () => {
  const prod = '534 link(s) from link farms / PBN pages set aside (no value, on the disavow candidates for review): urls-shortener.eu, merrigoldfinance.com, lorentius.com …. Google ignores them unless you get a manual action.';
  it('on the Backlinks page it reads the page\'s own figure (the headline\'s automatic or spam pages)', () => {
    const f = backlinkFigures(refsOf(site('devaicon.com').refs));
    const t = farmAlertText(prod, f.ignored);
    expect(t).toBe('1,308 automatic or spam pages link to you; they are set aside and not counted, as Google ignores them.');
    expect(t).not.toContain('534');
  });
  it('in the report it names the engine\'s figure as referring sites', () => {
    expect(farmAlertText(prod)).toBe('534 referring sites labelled link farms are set aside and not counted, as Google ignores them.');
  });
  it('other alerts are untouched; no dash, curly quote or ellipsis', () => {
    const other = '1 valuable link(s) not found on their page this week (akii.com); checked again next week before calling them lost.';
    expect(farmAlertText(other, 5)).toBe(other);
    for (const t of [farmAlertText(prod, 1308), farmAlertText(prod), farmAlertText(prod, 1)]) expect(t).not.toMatch(/[—–‘’“”…]/);
  });
});

describe('LT-G4: one rule for pitches waiting', () => {
  it('devaicon: 0 to review and 3 held for an edit are 3 pitches waiting, not "no pitches waiting"', () => {
    expect(pitchesWaitingText({ toReview: 0, needsEdit: 3 })).toBe('3 pitches waiting for your edit before they can go');
  });
  it('both kinds, one kind, none', () => {
    expect(pitchesWaitingText({ toReview: 2, needsEdit: 1 })).toBe('3 pitches waiting for you: 2 ready to approve, 1 needs your edit');
    expect(pitchesWaitingText({ toReview: 1, needsEdit: 0 })).toBe('1 pitch ready for your approval');
    expect(pitchesWaitingText({ toReview: 0, needsEdit: 0 })).toBeNull();
  });
});
