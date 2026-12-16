import { describe, expect, it } from 'vitest';
import {
  COMP_LINK_CSV_COLUMNS,
  COMP_LINK_METHODS,
  COMP_LINK_METHOD_LABEL,
  compLinkPitchType,
  compLinksSnapshotOf,
  competitorLinksCsv,
  competitorLinksOf,
  filterCompetitorLinks,
  groupCompetitorLinks,
  type CompetitorLinkRow,
} from './competitor-links';
import { TABLES } from './tables';
import { PITCH_TYPES } from './pitch-types';

const NOW = Date.parse('2026-12-16T09:00:00Z');
const day = (n: number) => new Date(NOW - n * 864e5).toISOString();
const row = (x: Partial<CompetitorLinkRow>): Partial<CompetitorLinkRow> => ({
  site_id: 'site_techand-ai', domain: 'techand.ai', source_url: `https://${x.ref_domain}/page`, source_title: '', target_url: `https://${x.competitor}/`, anchor: '',
  rank: 300, page_rank: 0, spam_score: 4, dofollow: true, rel: 'follow', first_seen: '2026-10-01', method: 'other', method_why: '', links_to_us: false, shared_n: 1,
  competitors: x.competitor ?? '', source: 'monthly', seen_at: day(10), read_at: day(10), new_at: '', ...x,
});

// the realistic picture of the engine scenario B3-2 / B3-3: two competitors, a list site linking to both, a guest post, a forum thread
const ROWS = [
  row({ competitor: 'complyance.io', ref_domain: 'clutch.co', method: 'directory', rank: 520, method_why: 'a profile page on a directory' }),
  row({ competitor: 'complyance.io', ref_domain: 'erpinsights.ae', method: 'resource', rank: 310 }),
  row({ competitor: 'cleartax.com', ref_domain: 'erpinsights.ae', method: 'directory', rank: 310, read_at: day(3) }),
  row({ competitor: 'complyance.io', ref_domain: 'cfoweekly.ae', method: 'guest_post', rank: 260, dofollow: false, rel: 'nofollow', source: 'weekly', new_at: day(2), read_at: day(2) }),
  row({ competitor: 'complyance.io', ref_domain: 'reddit.com', method: 'forum', rank: 900, rel: 'ugc', dofollow: false }),
  row({ competitor: 'complyance.io', ref_domain: 'gulfnews.example', method: 'editorial', rank: 640, competitors: 'cleartax.com, complyance.io' }),   // the link gap adds cleartax.com
  row({ competitor: 'complyance.io', ref_domain: 'peppol.org', method: 'directory', rank: 598, links_to_us: true }),
  row({ competitor: 'complyance.io', ref_domain: 'oldsite.ae', method: 'other', read_at: day(60) }),   // dropped out of the top 100: not current
  row({ competitor: 'formercompetitor.com', ref_domain: 'somewhere.ae', method: 'directory' }),   // no longer tracked
];

describe('competitorLinksOf (B3, launch gaps 2026-12-16)', () => {
  const links = competitorLinksOf(ROWS, { now: NOW, tracked: ['complyance.io', 'cleartax.com'], ours: new Set(['smallblog.net']) });
  const of = (c: string, d: string) => links.find((x) => x.competitor === c && x.refDomain === d)!;

  it('keeps the current rows of tracked competitors only', () => {
    expect(links.map((x) => x.refDomain)).not.toContain('oldsite.ae');
    expect(links.map((x) => x.competitor)).not.toContain('formercompetitor.com');
    expect(links).toHaveLength(7);
  });
  it('counts the competitors a site links to over the rows and the gap the engine merged', () => {
    expect(of('complyance.io', 'erpinsights.ae').competitors).toEqual(['cleartax.com', 'complyance.io']);
    expect(of('complyance.io', 'erpinsights.ae').sharedN).toBe(2);
    expect(of('complyance.io', 'gulfnews.example').sharedN).toBe(2);
    expect(of('complyance.io', 'clutch.co').sharedN).toBe(1);
  });
  it('the pitch type: gap for 2+ competitors, else a competitor\'s new link; both are pitch types the API takes', () => {
    expect(of('complyance.io', 'erpinsights.ae').pitchType).toBe('gap');
    expect(of('complyance.io', 'clutch.co').pitchType).toBe('comp_new');
    expect(compLinkPitchType(3)).toBe('gap');
    for (const t of ['gap', 'comp_new']) expect(PITCH_TYPES as readonly string[]).toContain(t);
  });
  it('links to us from the stored row or the link ledger now', () => {
    expect(of('complyance.io', 'peppol.org').linksToUs).toBe(true);
    const l2 = competitorLinksOf([row({ competitor: 'complyance.io', ref_domain: 'smallblog.net' })], { now: NOW, ours: new Set(['smallblog.net']) });
    expect(l2[0]!.linksToUs).toBe(true);
  });
  it('a site first seen by a weekly check this week is new; a monthly row never is', () => {
    expect(of('complyance.io', 'cfoweekly.ae').isNew).toBe(true);
    expect(of('complyance.io', 'clutch.co').isNew).toBe(false);
    const old = competitorLinksOf([row({ competitor: 'complyance.io', ref_domain: 'x.ae', source: 'weekly', new_at: day(20), read_at: day(1) })], { now: NOW });
    expect(old[0]!.isNew).toBe(false);
  });
  it('keeps one row per competitor and site, the newest read', () => {
    const l = competitorLinksOf([row({ competitor: 'complyance.io', ref_domain: 'a.ae', rank: 1, read_at: day(9) }), row({ competitor: 'complyance.io', ref_domain: 'a.ae', rank: 2, read_at: day(1) })], { now: NOW });
    expect(l).toHaveLength(1);
    expect(l[0]!.rank).toBe(2);
  });
  it('an unknown method is "other", never a new group', () => {
    expect(competitorLinksOf([row({ competitor: 'c.com', ref_domain: 'b.ae', method: 'pbn' })], { now: NOW })[0]!.method).toBe('other');
  });
  it('sorts sites linking to more competitors first, then by DataForSEO rank', () => {
    expect(links.slice(0, 3).map((x) => x.refDomain)).toEqual(['gulfnews.example', 'erpinsights.ae', 'erpinsights.ae']);
  });

  it('filters: competitor, method, 2+ competitors, not linking to us', () => {
    expect(filterCompetitorLinks(links, { competitor: 'cleartax.com' }).map((x) => x.refDomain)).toEqual(['erpinsights.ae']);
    expect(filterCompetitorLinks(links, { method: 'directory' }).map((x) => x.refDomain).sort()).toEqual(['clutch.co', 'erpinsights.ae', 'peppol.org']);
    expect(filterCompetitorLinks(links, { shared: true }).every((x) => x.sharedN >= 2)).toBe(true);
    expect(filterCompetitorLinks(links, { notUs: true }).map((x) => x.refDomain)).not.toContain('peppol.org');
    expect(filterCompetitorLinks(links, {})).toHaveLength(links.length);
  });
  it('groups in the fixed method order, only the groups with rows, with the engine\'s labels', () => {
    const g = groupCompetitorLinks(links);
    expect(g.map((x) => x.method)).toEqual(['guest_post', 'resource', 'directory', 'editorial', 'forum']);
    expect(g.find((x) => x.method === 'directory')!.label).toBe('Directory or list');
    expect(COMP_LINK_METHODS.every((m) => COMP_LINK_METHOD_LABEL[m])).toBe(true);
  });
  it('the CSV carries every column, one line per row, and neutralises formulas', () => {
    const bad = competitorLinksOf([row({ competitor: 'c.com', ref_domain: 'b.ae', anchor: '=HYPERLINK("x")' })], { now: NOW });
    const csv = competitorLinksCsv([...links, ...bad]);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(links.length + 2);
    expect(lines[0]!.split(',')).toHaveLength(COMP_LINK_CSV_COLUMNS.length);
    expect(lines[0]).toContain('dataforseo_rank');
    expect(csv).not.toMatch(/\bdr\b|ahrefs/i);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
  it('the table is in the app\'s table map', () => {
    expect(TABLES.competitorLinks).toBe('seo_competitor_links');
  });
});

describe('compLinksSnapshotOf (the week\'s alerts a backlink snapshot carries)', () => {
  it('reads the engine block', () => {
    const c = compLinksSnapshotOf({
      alerts: [{ competitor: 'complyance.io', ref_domain: 'appdevelopmentcompanies.co', source_url: 'https://appdevelopmentcompanies.co/uae', method: 'directory', method_label: 'Directory or list', rank: 330, rel: 'follow', first_seen: '2026-12-14', shared_n: 1, text: 'complyance.io got a new link from appdevelopmentcompanies.co (directory or list)' }],
      summary: { competitors: ['complyance.io'], new_count: 3, read: [{ competitor: 'complyance.io', kind: 'comp_watch', ok: true, error: '', rows: 4 }] },
    })!;
    expect(c.alerts[0]!.text).toBe('complyance.io got a new link from appdevelopmentcompanies.co (directory or list)');
    expect(c.alerts[0]!.methodLabel).toBe('Directory or list');
    expect(c.newCount).toBe(3);
    expect(c.read[0]).toEqual({ competitor: 'complyance.io', ok: true, error: '', rows: 4 });
  });
  it('null when the check read no competitor; junk lines dropped', () => {
    expect(compLinksSnapshotOf(null)).toBeNull();
    expect(compLinksSnapshotOf('x')).toBeNull();
    expect(compLinksSnapshotOf({ alerts: [{ text: '' }, null], summary: null })!.alerts).toEqual([]);
  });
});
