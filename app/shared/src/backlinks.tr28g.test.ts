import { describe, expect, it } from 'vitest';
import { anchorShares, backlinkFigures, linkBreakdown, onlyHereText, sourcesFromLedger } from './backlinks';
import { openProspectCount, linkStatusCounts } from './link-status';
import fx from './__fixtures__/tr28g-backlinks.json';

// TR28-G (tester report 2026-11-28): the production link ledgers of devaicon.com and techand.ai on 2026-11-28, anonymised (site names
// replaced, the shape that decides what a row is kept: ending, tool words, link type, check, sources, spam score, visits, status)
type Row = [string, string, string, string, number, number, string, number, string];
const refsOf = (rows: Row[]) => rows.map(([refDomain, linkType, verify, sources, spamScore, visits, status, hasPage, kind]) =>
  ({ refDomain, linkType, verify, sources: sources ? sources.split(',') : [], spamScore, visits, status, fromUrl: hasPage ? `https://${refDomain}/p` : '', kind }));
const site = (k: 'devaicon.com' | 'techand.ai') => (fx as unknown as Record<string, { refs: Row[]; snapshot: { referringDomains: number; newFrom: string[] }; anchors: { kinds: Record<string, number>; top: { anchor: string; referring_domains: number; kind: string; farm: boolean }[] } }>)[k]!;

describe('TR28-G M30: one population for the referring-site counts', () => {
  it('devaicon: before, the bars counted every ledger row (DataForSEO 1,310 of 1,314, "100%") while the hero counted the sites that count', () => {
    const refs = refsOf(site('devaicon.com').refs);
    const old = sourcesFromLedger(refs);
    expect(old.union).toBe(1314); expect(old.perSource.dfs).toBe(1310); expect(old.dfsShare).toBe(100);
    expect(linkBreakdown(refs.filter((r) => r.kind === 'web')).counted).toBeLessThan(old.union);   // the two numbers on one page disagreed
  });
  it('now the bars, the chips and the headline are the same sites', () => {
    for (const k of ['devaicon.com', 'techand.ai'] as const) {
      const refs = refsOf(site(k).refs);
      const f = backlinkFigures(refs);
      expect(f.sources.union).toBe(f.sites);
      expect(f.sites).toBe(linkBreakdown(refs.filter((r) => r.kind === 'web')).counted);
      expect(f.sites + f.ignored).toBe(refs.filter((r) => r.kind === 'web' && r.status !== 'lost').length);
      expect(Object.values(f.sources.onlyIn).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(f.sites);
    }
  });
  it('new links: the latest check\'s new sites that count, the automatic pages apart', () => {
    const d = site('devaicon.com');
    const f = backlinkFigures(refsOf(d.refs), d.snapshot.newFrom);
    expect(f.newSites + f.newIgnored).toBe(new Set(d.snapshot.newFrom).size);
    expect(f.newIgnored).toBeGreaterThan(0);   // rank-seo-now.shop style report page in the production list
  });
});

describe('TR28-G L21: "2626 only here"', () => {
  it('the only-here phrase stands apart from the count', () => {
    expect(`${26} ${onlyHereText(26)}`).toBe('26 (26 only here)');
    expect(onlyHereText(0)).toBeUndefined();
  });
});

describe('TR28-G M32: anchor shares are of the sites in the list', () => {
  it('techand: before, 60 / 20 / 20 over 5 checked sites under a list whose first anchor had 26 sites', () => {
    const a = site('techand.ai').anchors;
    expect(Object.values(a.kinds).reduce((x, y) => x + y, 0)).toBe(5);
    expect(a.top[0]!.referring_domains).toBe(26);
  });
  it('now: the shares add up to the non-farm sites of the list, farm anchors counted apart', () => {
    const top = site('techand.ai').anchors.top.map((t) => ({ anchor: t.anchor, referringDomains: t.referring_domains, kind: t.kind, farm: t.farm }));
    const s = anchorShares(top);
    expect(s.sites).toBe(top.filter((t) => !t.farm).reduce((n, t) => n + t.referringDomains, 0));
    expect(s.farmSites).toBe(27);
    expect(Math.round(s.shares.reduce((n, x) => n + x.pct, 0))).toBe(100);
    expect(s.shares.reduce((n, x) => n + x.sites, 0)).toBe(s.sites);
  });
});

describe('TR28-G M29: one open-prospect count', () => {
  it('approved pitches are open on every page (the Backlinks page used to leave them out)', () => {
    const c = linkStatusCounts([]);
    expect(openProspectCount({ ...c, found: 3, approved: 2, inQueue: 6 })).toBe(9);
  });
});
