// R3-P4 (backlinks round 3): the shared helpers behind items 9 and 10 and contracts 11 and 12.
import { describe, expect, it } from 'vitest';
import { relLabel, relCounts } from './rel-label';
import { anchorKeywordWarnings, anchorLimitOf, anchorSampleNote, parseAnchorMix } from './anchor-mix';
import { scorecardTile, scorecardWeeks } from './backlink-scorecard';
import { impactLines } from './outreach';
import { linkSettingsSchema } from './schemas';

describe('relLabel (contract 11)', () => {
  it('maps every stored rel and the dofollow flag to one label', () => {
    expect(relLabel('follow')).toBe('dofollow');
    expect(relLabel('dofollow')).toBe('dofollow');
    expect(relLabel(true)).toBe('dofollow');
    expect(relLabel(false)).toBe('nofollow');
    expect(relLabel('nofollow')).toBe('nofollow');
    expect(relLabel('nofollow noopener')).toBe('nofollow');
    expect(relLabel('ugc nofollow')).toBe('ugc');
    expect(relLabel('sponsored')).toBe('sponsored');
    expect(relLabel('')).toBe('not checked');
    expect(relLabel(null)).toBe('not checked');
    expect(relLabel(undefined)).toBe('not checked');
    expect(relLabel('weird')).toBe('not checked');
    expect(relCounts('follow')).toBe(true);
    expect(relCounts('sponsored')).toBe(false);
  });
});

describe('anchor mix (item 10)', () => {
  const raw = {
    groups: { brand: 1, domain: 1, title: 1, generic: 1, exact: 3, other: 1, image_or_empty: 0 },
    shares: { brand: 12.5, domain: 12.5, title: 12.5, generic: 12.5, exact: 37.5, other: 12.5, image_or_empty: 0 },
    sites: 8,
    by_keyword: [{ keyword: 'e invoicing in uae', sites: 2, share: 25 }, { keyword: 'peppol uae', sites: 1, share: 12.5 }],
    small_sample: true,
    note: 'Only 8 linking sites so far: one new link moves these shares a lot.',
  };
  it('reads the engine shape', () => {
    const m = parseAnchorMix(raw)!;
    expect(m.sites).toBe(8);
    expect(m.groups.exact).toBe(3);
    expect(m.byKeyword).toHaveLength(2);
    expect(m.smallSample).toBe(true);
    expect(parseAnchorMix(null)).toBeNull();
    expect(parseAnchorMix({})).toBeNull();
  });
  it('warns above the site limit with no minimum sample, and says the sample is small', () => {
    const m = parseAnchorMix(raw);
    const w10 = anchorKeywordWarnings(m, 10);
    expect(w10.over.map((k) => k.keyword)).toEqual(['e invoicing in uae', 'peppol uae']);
    expect(w10.text).toContain('above your limit of 10%');
    expect(w10.text).toContain('You have 8 linking sites');
    const w20 = anchorKeywordWarnings(m, 20);
    expect(w20.over.map((k) => k.keyword)).toEqual(['e invoicing in uae']);
    expect(anchorKeywordWarnings(m, 30).text).toBe('');
    expect(anchorSampleNote(m)).toContain('Only 8 linking sites');
    expect(anchorSampleNote(null)).toBe('No live link with its text read yet.');
  });
  it('keeps the limit between 1 and 50, default 10', () => {
    expect(anchorLimitOf(undefined)).toBe(10);
    expect(anchorLimitOf(0)).toBe(10);
    expect(anchorLimitOf(15)).toBe(15);
    expect(anchorLimitOf(80)).toBe(50);
    expect(linkSettingsSchema.safeParse({ anchorKeywordLimit: 12 }).success).toBe(true);
    expect(linkSettingsSchema.safeParse({ anchorKeywordLimit: 0 }).success).toBe(false);
    expect(linkSettingsSchema.safeParse({ anchorKeywordLimit: 51 }).success).toBe(false);
  });
  it('client text has no em dash, curly quote or ellipsis', () => {
    const m = parseAnchorMix(raw);
    for (const t of [anchorKeywordWarnings(m, 10).text, anchorSampleNote(m)]) expect(t).not.toMatch(/[—–“”‘’…]|\.\.\./);
  });
});

describe('weekly scorecard (contract 12)', () => {
  const row = (week: string, v: Partial<Record<string, unknown>>, created = `${week}T09:00`) => ({ site_id: 's', domain: 'd', week, created_at: created, real_domains: null, linked_pages_impressions: null, links_won: null, named_rate: null, ...v });
  it('keeps the last 8 weeks, oldest first, the latest write of a week', () => {
    const rows = Array.from({ length: 10 }, (_, i) => row(`2026-W${String(40 + i).padStart(2, '0')}`, { real_domains: 10 + i }));
    rows.push(row('2026-W49', { real_domains: 99 }, '2026-W49T23:00'));
    rows.push(row('bad', { real_domains: 1 }));
    const w = scorecardWeeks(rows);
    expect(w).toHaveLength(8);
    expect(w[0]!.week).toBe('2026-W42');
    expect(w[7]!.realDomains).toBe(99);
  });
  it('a tile: latest value, change over the measured weeks, null stays not measured', () => {
    const w = scorecardWeeks([row('2026-W48', { links_won: 0, named_rate: 12.5 }), row('2026-W49', { links_won: 2, named_rate: '' }), row('2026-W50', { links_won: 3, named_rate: 20 })]);
    expect(scorecardTile(w, 'linksWon')).toMatchObject({ value: 3, change: 3, measured: 3 });
    // AUDIT F-6: the AI rate of two weeks may come from different panels and has no sample size here: latest value only, no change
    expect(scorecardTile(w, 'namedRate')).toMatchObject({ value: 20, change: null, measured: 2 });
    expect(scorecardTile(w, 'realDomains')).toMatchObject({ value: null, change: null, measured: 0 });
  });
  it('AUDIT F-6: impressions of linked pages show no change when the page set behind them may have grown', () => {
    const w = scorecardWeeks([row('2026-W49', { linked_pages_impressions: 200 }), row('2026-W50', { linked_pages_impressions: 5200 })]);
    expect(scorecardTile(w, 'linkedPagesImpressions')).toMatchObject({ value: 5200, change: null, measured: 2 });
  });
});

describe('impact lines (item 9)', () => {
  it('shows impressions, clicks and position before and after with Search Console', () => {
    const l = impactLines({ baseImpressions: 20, impressions: 80, baseClicks: 1, clicks: 4, basePosition: 18.2, position: 11, basis: 'search_console', windowDays: 28 });
    expect(l.map((x) => x.label)).toEqual(['Impressions', 'Clicks', 'Position']);
    expect(l[0]).toMatchObject({ before: '20', after: '80' });
    expect(l[2]).toMatchObject({ before: '18.2', after: '11' });
  });
  it('says not yet while the second 28 days run, and positions only without Search Console', () => {
    const early = impactLines({ baseImpressions: 40, impressions: null, baseClicks: 2, clicks: null, basePosition: 20, position: null, basis: 'search_console', windowDays: 0 });
    expect(early.every((x) => x.after === 'not yet')).toBe(true);
    const pos = impactLines({ baseImpressions: null, impressions: null, baseClicks: null, clicks: null, basePosition: 30, position: 22, basis: 'positions', windowDays: 0 });
    expect(pos.map((x) => x.label)).toEqual(['Position']);
  });
});
