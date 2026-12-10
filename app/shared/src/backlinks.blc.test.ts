import { describe, expect, it } from 'vitest';
import { LINK_CHANGES, backlinkFigures, bingSourceText, checkNote, linkAlertsOf, linkChangeOf } from './backlinks';

// BL-C (backlinks upgrade 2026-12-10): ledger truth, real vs raw linking sites, Bing on us, and the weekly alerts on the won and best links.
// Shapes from the production ledgers of 2026-12-10, anonymised (site names replaced).
const ref = (o: Partial<{ refDomain: string; kind: string; fromUrl: string; linkType: string; verify: string; sources: string[]; spamScore: number; visits: number; status: string }>) =>
  ({ refDomain: 'blog-example.ae', kind: 'web', fromUrl: 'https://blog-example.ae/post', linkType: '', verify: 'found', sources: ['dfs'], spamScore: 0, visits: 0, status: 'live', ...o });

describe('BL-C: a row with no page address is never live', () => {
  it('says there is no page to open, whatever the kind', () => {
    expect(checkNote(ref({ fromUrl: '', verify: 'unchecked', status: 'unverified' }))).toBe('No page to open yet');
    expect(checkNote(ref({ fromUrl: '', verify: 'unchecked', status: 'unverified', linkType: 'editorial' }))).toBe('No page to open yet');
  });
  it('a row read on its page keeps its badge (no note)', () => {
    expect(checkNote(ref({ verify: 'redirected_away', status: 'at_risk' }))).toBe('');
  });
  it('the figures count unverified sites apart, still as sites that count', () => {
    const f = backlinkFigures([ref({}), ref({ refDomain: 'partner-example.com', fromUrl: '', verify: 'unchecked', status: 'unverified' }), ref({ refDomain: 'farm-a.shop', linkType: 'spam' })]);
    expect(f.sites).toBe(2);
    expect(f.unverified).toBe(1);
    expect(f.ignored).toBe(1);
  });
});

describe('BL-C (P2-5): Bing refusing our key is on us', () => {
  it('never asks the client to add the site when our access failed', () => {
    const t = bingSourceText({ enabled: true, connected: false, inAccount: null, error: 'our Bing access failed (on us): InvalidApiKey', links: 0, authFailed: true }, null);
    expect(t.text).toMatch(/on us/);
    expect(t.text).not.toMatch(/User management|Add user/);
  });
  it('the old reading still asks for the permission when Bing says the site is not in the account', () => {
    expect(bingSourceText({ enabled: true, connected: false, inAccount: false, error: '', links: 0 }, null).text).toMatch(/User management/);
  });
});

describe('BL-C: the weekly alerts on the won and best links', () => {
  it('reads the check\'s own alerts first, else the report alerts that name a site and a change', () => {
    const own = [{ domain: 'won-example.org', url: 'https://won-example.org/resources', change: 'redirected_away', level: 'high', won: true, text: 'A link you won (won-example.org): ...' }];
    expect(linkAlertsOf(own, [])).toEqual(own);
    const fromReport = linkAlertsOf(undefined, [
      { level: 'high', text: 'A link you won (won-example.org) is gone: the link was removed.', domain: 'won-example.org', url: 'https://won-example.org/p', change: 'lost' },
      { level: 'medium', text: '3 new spammy links' },
    ]);
    expect(fromReport).toHaveLength(1);
    expect(fromReport[0]).toMatchObject({ domain: 'won-example.org', change: 'lost', won: true });
  });
  it('every change the engine raises has plain words and a tone', () => {
    for (const c of ['lost', 'redirected_away', 'nofollow', 'sponsored', 'ugc', 'noindex']) {
      expect(LINK_CHANGES[c]).toBeTruthy();
      expect(linkChangeOf(c).label).not.toMatch(/[\u2014\u2013\u2026\u201c\u201d]|redirected_away|ugc\b/);
    }
    expect(linkChangeOf('something_new').label).toBe('Changed');
  });
});

