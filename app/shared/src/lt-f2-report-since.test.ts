import { describe, expect, it } from 'vitest';
import { engineAlertsOf, sinceReport } from './report-since';
import { withResultsSightings } from './indexing';

// LT-TR-F2 / F1 (launch test 2026-12-01): production rows of devaicon.com read 2026-12-01, the domain replaced. The weekly report of
// 27 Nov 01:19 UTC (seo_site_metrics row 95, 500 characters, the last alert cut) and its steps; Index coverage rows 112 and 126.
const D = 'https://ai-studio.example';
const REPORT_AT = '2026-11-27T01:19:17.125Z';
const STORED =
  `Page not indexed: ${D}/services/ai-app-development-companies (Crawled - currently not indexed) | Page not indexed: ${D}/services/ai-app-development-companies-2 (URL is unknown to Google) | Page not indexed: ${D}/services/ai-automation-services-pakistan (URL is unknown to Google) | Page not indexed: ${D}/services/capabilities-application-software-development (Discovered - currently not indexed) | Page not indexed: https://ai-stu`.padEnd(500, 'x').slice(0, 500);
const rows = [
  { url: `${D}/services/ai-app-development-companies`, state: 'indexed', cause: '', coverage: 'Submitted and indexed', inspect_at: '2026-11-28T10:16:12.237Z', last_crawl: '2026-11-18T12:08:01Z', evidence: 'inspection', final_url: '' },
  { url: `${D}/services/ai-app-development-companies-2`, state: 'excluded', cause: 'redirect', coverage: 'Discovered - currently not indexed', inspect_at: '2026-11-30T10:16:25.658Z', evidence: 'inspection', final_url: `${D}/services/ai-app-development-companies` },
  { url: `${D}/services/ai-automation-services-pakistan`, state: 'not_indexed', cause: 'unknown', coverage: 'URL is unknown to Google', inspect_at: '2026-11-30T10:00:00Z', evidence: 'inspection', final_url: '' },
];

describe('a stored weekly report read against the newest page readings', () => {
  it('splits the engine\'s " | " list and leaves out the last alert its 500-character store cut', () => {
    const items = engineAlertsOf(STORED).items;
    expect(STORED.length).toBe(500);
    expect(items).toHaveLength(4);   // the fifth, "Page not indexed: https://ai-stu...", was cut by the store
    expect(items.every((t) => /\)$/.test(t))).toBe(true);
    expect(engineAlertsOf(STORED).cut).toBe(true);
    const short = engineAlertsOf('Page not indexed: https://a.example/x (URL is unknown to Google) | Clicks fell 30%');
    expect(short).toEqual({ items: ['Page not indexed: https://a.example/x (URL is unknown to Google)', 'Clicks fell 30%'], cut: false });
  });

  it('F2: the page Google\'s check of 28 Nov says is indexed is no "not indexed" alert for today; one still out stays', () => {
    const [a1, a2, a3] = engineAlertsOf(STORED).items;
    expect(sinceReport(a1, REPORT_AT, rows)).toBe("Since this report, Google's check of 28 Nov 2026 says /services/ai-app-development-companies is in Google.");
    expect(sinceReport(a2, REPORT_AT, rows)).toBe('Since this report, /services/ai-app-development-companies-2 redirects to /services/ai-app-development-companies.');
    expect(sinceReport(a3, REPORT_AT, rows)).toBe('');
  });

  it('F1: the report\'s step to link to the -2 copy is settled by its redirect; a step that is not about Google leaving a page out stays', () => {
    expect(sinceReport(`Link to ${D}/services/ai-app-development-companies-2 from 2 or 3 indexed pages. Google does not know this URL yet.`, REPORT_AT, rows)).toMatch(/redirects to \/services\/ai-app-development-companies\.$/);
    expect(sinceReport(`Strengthen ${D}/services/ai-app-development-companies with a clearer title and a link from the home page.`, REPORT_AT, rows)).toBe('');
  });

  it('a page seen in Google\'s results after Google\'s last read (the H18 rule) counts as in Google; an inspection older than the report does not', () => {
    const old = [{ ...rows[0], state: 'not_indexed', cause: 'crawled_not_indexed', coverage: 'Crawled - currently not indexed', inspect_at: '2026-11-27T10:15:56Z' }];
    const seen = withResultsSightings(old, [{ url: `${D}/services/ai-app-development-companies`, title: '', host: 'ai-studio.example', position: 10, keyword: 'ai app development companies', at: '2026-11-27T01:14:02Z' }], Date.parse('2026-12-01T09:00:00Z')).rows;
    expect(sinceReport(engineAlertsOf(STORED).items[0], REPORT_AT, seen)).toBe("Google's results showed /services/ai-app-development-companies on 27 Nov 2026, after Google's last read of it, so it is in Google.");   // LT review: the sighting (01:14) came before the report (01:19), so never "since this report"
    expect(sinceReport(engineAlertsOf(STORED).items[0], REPORT_AT, [{ ...rows[0], inspect_at: '2026-11-20T00:00:00Z' }])).toBe('');
  });

  it('copy rules: no em dash, curly quotes or ellipsis character', () => {
    for (const r of [rows[0], rows[1]]) expect(sinceReport(`Page not indexed: ${r.url} (x)`, REPORT_AT, rows)).not.toMatch(/[—–‘’“”…]/);
  });
});
