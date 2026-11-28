import { describe, expect, it } from 'vitest';
import { indexPageOf, indexResolvedPages, indexVisitLine, updateImpactLine, updateImpactOf } from './indexing';
import { openFindingCounts } from './technical-live';

// TR28-F (tester report 2026-11-28): production readings of both clients (anonymised domains).
describe('TR28-F M24: a redirected address reads as a redirect, never "answered 200"', () => {
  // client D index row 5: /capabilities/application-software-development, http_status 200 after following, final_url the /services/ page
  const p = indexPageOf({ url: 'https://client-d.example/capabilities/application-software-development', state: 'excluded', cause: 'redirect', action: 'leave_out', http_status: 200, fetch_at: '2026-11-27T10:15:56.903Z', final_url: 'https://client-d.example/services/capabilities-application-software-development' });
  it('says where it redirects and what that page answered', () => expect(indexVisitLine(p)).toBe('redirects to https://client-d.example/services/capabilities-application-software-development, which answered 200'));
  it('a page that answers directly still says so', () => expect(indexVisitLine({ ...p, finalUrl: '' })).toBe('answered 200'));
});

describe('TR28-F M25: the spam-update list leads with the measure that put a page in it', () => {
  // client T, September 2026 spam update: /whywith-techand 168 -> 22 impressions while its position went 27.3 -> 10.2 and clicks 0 -> 0;
  // another page 184 -> 40 impressions while its clicks went 0 -> 1 (it read as a page that gained)
  const u = updateImpactOf({ event_id: 'e1', event_title: 'September 2026 spam update', pages_json: JSON.stringify([{ url: 'https://www.client-t.example/insights/november-2026-roadmap', before_clicks: 0, after_clicks: 1, before_impr: 184, after_impr: 40, before_pos: 8.4, after_pos: 10.7, segment: 'dropped' }]) });
  it('impressions first, clicks after', () => expect(updateImpactLine(u.rows[0])).toBe('/insights/november-2026-roadmap: shown 184 times before, 40 after (clicks 0 before, 1 after)'));
});

describe('TR28-F M22: one count of open issues for the headline, the filter and the chart', () => {
  const findings = [
    { severity: 'High', status: 'open' },
    { severity: 'High', status: 'open', live: { state: 'open', severity: 'Medium' } },
    { severity: 'Critical', status: 'open', live: { state: 'resolved', severity: '' } },
    { severity: 'Low', status: 'fixed' },
  ] as never[];
  it('today\'s severity, fixed and live-resolved left out', () => expect(openFindingCounts(findings)).toEqual({ critical: 0, high: 1, medium: 1, low: 0, info: 0, open: 2 }));
});

describe('TR28-F L19: a copy going into Google is not a win', () => {
  // client T's history (seo_index_history 2026-10-29 .. 2026-11-28): /dynamics-365-crm-uae-2 indexed on 19 Nov; its page is in Google too
  const W = 'https://www.client-t.example';
  const h = [
    { url: W + '/dynamics-365-crm-uae', at: '2026-10-29T23:56:13Z', state: 'indexed', cause: '' },
    { url: W + '/dynamics-365-crm-uae-2', at: '2026-11-05T10:16:00Z', state: 'excluded', cause: 'google_chose_other' },
    { url: W + '/dynamics-365-crm-uae-2', at: '2026-11-19T10:16:00Z', state: 'indexed', cause: '' },
    { url: W + '/insights/new-guide', at: '2026-11-10T10:16:00Z', state: 'not_indexed', cause: 'discovered_not_crawled' },
    { url: W + '/insights/new-guide', at: '2026-11-20T10:16:00Z', state: 'indexed', cause: '' },
  ];
  it('only the real page is listed', () => expect(indexResolvedPages(h, {}, Date.parse('2026-11-28T09:00:00Z')).map((r) => r.path)).toEqual(['/insights/new-guide']));
});
