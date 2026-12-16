import { describe, expect, it } from 'vitest';
import type { BacklinkRow, BacklinkSnapshotRow, CompetitorLinkRow } from '@seo/shared';
import { competitorLinkAlertsOf, competitorLinksView } from '../src/services/data';

// B3 (launch gaps 2026-12-16, backlinks spec feature 5): the Backlinks page's "Competitors' links" section and the week's "competitor got a
// new link" lines on the Alerts page, read from seo_competitor_links and the backlink snapshot's values_json.comp_links.

const NOW = Date.parse('2026-12-16T09:00:00Z');
const day = (n: number) => new Date(NOW - n * 864e5).toISOString();
const link = (o: Partial<CompetitorLinkRow>): CompetitorLinkRow =>
  ({
    id: 1, createdAt: 'x', updatedAt: 'x', site_id: 'site_techand-ai', domain: 'techand.ai', competitor: 'complyance.io', ref_domain: 'clutch.co',
    source_url: 'https://clutch.co/profile/complyance', source_title: 'Complyance Reviews', target_url: 'https://complyance.io/', anchor: 'Complyance', rank: 520, page_rank: 0,
    spam_score: 3, dofollow: true, rel: 'follow', first_seen: '2026-09-01', method: 'directory', method_why: 'a profile page on a directory', links_to_us: false, shared_n: 1,
    competitors: 'complyance.io', source: 'monthly', seen_at: day(10), read_at: day(10), new_at: '', ...o,
  }) as CompetitorLinkRow;
const snap = (checked: string, comp: unknown): BacklinkSnapshotRow => ({ id: 1, createdAt: 'x', updatedAt: 'x', site_id: 'site_techand-ai', domain: 'techand.ai', checked_at: checked, mode: 'light', values_json: JSON.stringify({ comp_links: comp }) }) as unknown as BacklinkSnapshotRow;
const ALERT = { competitor: 'complyance.io', ref_domain: 'appdevelopmentcompanies.co', source_url: 'https://appdevelopmentcompanies.co/uae', method: 'directory', rank: 330, rel: 'follow', first_seen: '2026-12-14', text: 'complyance.io got a new link from appdevelopmentcompanies.co (directory or list)' };
const COMP = { alerts: [ALERT], summary: { competitors: ['complyance.io', 'cleartax.com'], new_count: 1, read: [{ competitor: 'complyance.io', ok: true, error: '', rows: 4 }, { competitor: 'cleartax.com', ok: false, error: 'Internal error.', rows: 0 }] } };

describe('competitorLinksView', () => {
  const rows = [
    link({}),
    link({ ref_domain: 'appdevelopmentcompanies.co', source: 'weekly', new_at: day(2), read_at: day(2), source_url: 'https://appdevelopmentcompanies.co/uae' }),
    link({ ref_domain: 'peppol.org', source_url: 'https://peppol.org/members/' }),
    link({ competitor: 'oldrival.com', ref_domain: 'x.ae' }),   // marked "not a competitor" since
  ];
  const refs = [{ ref_domain: 'peppol.org', status: 'live', kind: 'web' }] as unknown as BacklinkRow[];
  const v = competitorLinksView(rows, [snap(day(9), null), snap(day(2), COMP), snap(day(1), null)], refs, ['oldrival.com'], [], [], NOW);

  it('reads the newest check that read competitors, its alerts and what each read returned', () => {
    expect(v.latest?.checkedAt).toBe(day(2));
    expect(v.latest?.alerts.map((a) => a.text)).toEqual([ALERT.text]);
    expect(v.latest?.read.find((r) => r.competitor === 'cleartax.com')?.ok).toBe(false);
    expect(v.competitors).toEqual(['complyance.io', 'cleartax.com']);
  });
  it('leaves out a competitor marked "not a competitor"', () => {
    expect(v.links.some((x) => x.competitor === 'oldrival.com')).toBe(false);
  });
  it('a site in our live link ledger links to us (no pitch offered); the others carry the pitch state for "Make a pitch"', () => {
    const p = v.links.find((x) => x.refDomain === 'peppol.org')!;
    expect(p.linksToUs).toBe(true);
    expect(p.pitch).toBeUndefined();
    const c = v.links.find((x) => x.refDomain === 'clutch.co')!;
    expect(c.pitch).toEqual({ state: 'none', type: 'comp_new' });
    expect(v.links.find((x) => x.refDomain === 'appdevelopmentcompanies.co')!.isNew).toBe(true);
  });
  it('the newest read', () => {
    expect(v.readAt).toBe(day(2));
  });
  it('no check read a competitor yet: no latest, the rows still listed', () => {
    const w = competitorLinksView([link({})], [snap(day(1), null)], [], [], [], [], NOW);
    expect(w.latest).toBeNull();
    expect(w.links).toHaveLength(1);
    expect(w.competitors).toEqual(['complyance.io']);
  });
});

describe('competitorLinkAlertsOf (Alerts page)', () => {
  it('this week\'s new competitor links from the newest check that read competitors', () => {
    const a = competitorLinkAlertsOf([snap(day(1), null), snap(day(3), COMP)], NOW);
    expect(a?.alerts[0]?.text).toBe(ALERT.text);
    expect(a?.newCount).toBe(1);
  });
  it('nothing when that check is older than a week or found nothing new', () => {
    expect(competitorLinkAlertsOf([snap(day(12), COMP)], NOW)).toBeNull();
    expect(competitorLinkAlertsOf([snap(day(1), { alerts: [], summary: { new_count: 0 } }), snap(day(3), COMP)], NOW)).toBeNull();
    expect(competitorLinkAlertsOf([], NOW)).toBeNull();
  });
});
