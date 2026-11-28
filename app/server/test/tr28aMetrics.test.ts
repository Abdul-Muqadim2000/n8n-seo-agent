import { describe, expect, it } from 'vitest';
import { closeToPageOne, rankBoardOf, rankSourcesOf, type Ladder, type QueryPoint, type RankingsData, type TrackedKeyword } from '@seo/shared';
import { overviewRankingsOf } from '../src/services/recommendations';
import { searchQueryFlags } from '../src/services/data';

// TR28-A (tester report 2026-11-28): the same metric on every page. Production rows of 2026-11-28 (ladder ids shortened, nothing else
// changed). T = the ERP / CRM website (own list of two keywords), D = the AI services website.

const pts = (h: [string, number][]) => h.map(([checkedAt, position]) => ({ checkedAt, position }));
const rung = (rungNo: number, keyword: string, status: string, h: [string, number][]) => ({ rung: rungNo, pageNo: 0, keyword, supporting: [], pageType: '', targetUrl: '', pageExists: true, status, months: '', latestPosition: null, previousPosition: null, bestPosition: null, lastChecked: null, history: pts(h) });
const ladder = (ladderId: string, rungs: ReturnType<typeof rung>[]): Ladder => ({ ladderId, headKeyword: rungs[rungs.length - 1]!.keyword, country: 'United Arab Emirates', startDate: '', pages: rungs.length, published: 0, rungs });
const own = (keyword: string, h: [string, number][]): TrackedKeyword => ({ keyword, url: '', serpFeatures: [], latestPosition: null, previousPosition: null, bestPosition: null, lastChecked: null, history: pts(h) });

const T_RANKINGS: Pick<RankingsData, 'ladders' | 'keywords'> = {
  ladders: [
    ladder('5bsr', [
      rung(2, 'is microsoft dynamics 365 an erp system', 'published', [['2026-10-25', 0], ['2026-10-29', 28], ['2026-11-08', 29], ['2026-11-12', 0], ['2026-11-19', 0], ['2026-11-26', 0]]),
      rung(2, 'ms 365 erp', 'published', [['2026-10-25', 30], ['2026-10-29', 39], ['2026-11-08', 0], ['2026-11-12', 32], ['2026-11-19', 0], ['2026-11-26', 5]]),
      rung(3, 'microsoft dynamics erp', 'merged', [['2026-10-25', 37], ['2026-10-29', 0], ['2026-11-26', 0]]),
      rung(4, 'dynamics 365 erp system', 'published', [['2026-10-25', 46], ['2026-10-29', 22], ['2026-11-08', 28], ['2026-11-12', 22], ['2026-11-19', 0], ['2026-11-26', 0]]),
    ]),
    ladder('niv1', [
      rung(2, 'crm for customers', 'published', [['2026-11-08', 0], ['2026-11-12', 0], ['2026-11-19', 0], ['2026-11-26', 0]]),
      rung(2, 'what is a crm company', 'stopped', [['2026-11-08', 0]]),
      rung(2, 'best crm software for customer service', 'set_aside', [['2026-11-08', 0]]),
      rung(2, 'crm service module', 'set_aside', [['2026-11-08', 0]]),
      rung(3, 'dynamics crm partner in uae', 'not_ready', []),
      rung(4, 'crm service provider', 'published', [['2026-11-08', 0], ['2026-11-12', 0], ['2026-11-19', 0], ['2026-11-26', 0]]),
    ]),
  ],
  keywords: [own('dynamics 365 erp system', [['2026-10-22', 0], ['2026-10-25', 12]]), own('crm service provider in uae', [['2026-10-22', 0], ['2026-10-25', 0], ['2026-10-29', 0], ['2026-11-19', 0], ['2026-11-26', 0]])],
};
const T_OWN = ['dynamics 365 erp system', 'crm service provider in uae'];

describe('TR28A2 one board on the Overview, the Rankings page and the Pipeline (H4 / H14 / L5)', () => {
  const board = rankBoardOf({ own: T_OWN, sources: rankSourcesOf(T_RANKINGS), market: 'United Arab Emirates' });
  const overview = overviewRankingsOf({ ...T_RANKINGS, board });

  it('the Overview counts the board: 6 keywords, one in the top 10, the stale #12 gone', () => {
    expect(overview).toMatchObject({ keywords: 6, top3: 0, top10: 1, top50: 1, out: 4, unknown: 1 });
    expect(overview.keywords).toBe(board.rows.length);
  });

  it('the movers are this week\'s, with the band reached (before: "dynamics 365 erp system" 0 -> 12 from 25 Oct, "entered top 50" for #5)', () => {
    expect(overview.movers).toEqual([{ keyword: 'ms 365 erp', from: 0, to: 5, label: 'entered the top 10' }]);
  });

  it('a server without the board falls back to the same rule', () => {
    expect(overviewRankingsOf({ ...T_RANKINGS, board: undefined }).top50).toBe(1);
  });
});

// The latest 28 days of the ERP / CRM website as stored (query, clicks, impressions, position, previous impressions, engine's tracked flag)
const Q = (query: string, clicks: number, impressions: number, position: number, prevImpressions: number, tracked: boolean): QueryPoint => ({ query, periodEnd: '2026-11-23', clicks, impressions, ctr: 0, position, prevClicks: 0, prevImpressions, prevPosition: 0, page: '', tracked, serpPosition: -1 });
const T_QUERIES: QueryPoint[] = [
  Q('techandkey com', 0, 811, 7.2, 554, false),
  Q('microsoft erp system for marine infrastructure', 0, 168, 17.2, 15, false),
  Q('microsoft dynamics erp', 0, 124, 46.7, 0, true),
  Q('dynamics 365 erp system', 0, 85, 33, 0, true),
  Q('techand', 5, 71, 4, 74, false),
  Q('finance & operations implementation uae', 0, 67, 19.5, 27, false),
  Q('ai-driven e-invoice compliance platform', 0, 58, 55.3, 0, false),
  Q('microsoft dynamics ax abu dhabi', 0, 50, 14.3, 21, false),
  Q('dynamics ax dubai', 0, 48, 13.2, 31, false),
  Q('business central implementation uae', 0, 43, 16.4, 5, false),
  Q('d365 finance uae', 0, 41, 18.2, 23, false),
  Q('pdf vs e-invoice uae', 0, 41, 12, 36, false),
  Q('is microsoft dynamics cloud based', 0, 40, 76.8, 0, false),
  Q('evergreen erp cloud dynamics 365', 0, 38, 18.4, 0, true),
  Q('value-driven it services', 0, 37, 10.7, 2, false),
  Q('d365 operations uae', 0, 35, 17.2, 35, false),
  Q('microsoft erp for aec firms', 0, 32, 30.7, 0, false),
  Q('dynamics 365 erp company in europe', 0, 31, 9.4, 0, false),
  Q('erp from microsoft', 0, 31, 74.1, 0, false),
  Q('dynamics 365 erp services in europe', 0, 30, 7.1, 1, false),
  Q('evaluate the ies company microsoft dynamics 365 on erp software', 0, 30, 7, 0, false),
  Q('dynamics 365 sales uae', 0, 29, 19.4, 5, false),
  Q('ms 365 erp', 0, 10, 25.9, 0, true),
  Q('is microsoft dynamics 365 an erp system', 0, 8, 34.9, 0, true),
  Q('crm service provider in uae', 0, 0, 0, 0, true),
  Q('crm for customers', 0, 0, 0, 0, true),
  Q('cloud vs on-premise erp', 0, 0, 0, 0, true),
  Q('dynamics 365 cloud migration services uae', 0, 0, 0, 0, true),
];
// the tracked rows the engine stored without previous figures, in the stored periods before: the week before (28 days to 16 Nov, it
// overlaps the current 28 days) and the 28 days before the current ones (to 26 Oct)
const T_WEEK_BEFORE: QueryPoint[] = [
  { ...Q('microsoft dynamics erp', 0, 116, 49.5, 0, true), periodEnd: '2026-11-16' },
  { ...Q('dynamics 365 erp system', 0, 78, 35, 0, true), periodEnd: '2026-11-16' },
  { ...Q('evergreen erp cloud dynamics 365', 0, 34, 19.3, 0, false), periodEnd: '2026-11-16' },
  { ...Q('microsoft dynamics erp', 0, 15, 32.9, 0, true), periodEnd: '2026-10-26' },
  { ...Q('dynamics 365 erp system', 0, 8, 24.1, 0, true), periodEnd: '2026-10-26' },
];
const T_SITE = { domain: 'techand.ai', keywords: T_OWN, country: 'United Arab Emirates', brandNames: [], competitors: [], services: ['Microsoft Dynamics 365 consulting and implementation in the UAE and GCC: Busines', 'Finance & Operations', 'CRM and Project Operations. We also do NAV', 'GP and AX migrations', 'post-go-live and managed support', 'Copilot Studio AI agents', 'Power Platform and Power BI', 'and UAE e-invoicing (Peppol) and VAT compliance.'] };
const T_LADDER_ROWS = T_RANKINGS.ladders.flatMap((l) => l.rungs.map((r) => ({ keyword: r.keyword, status: r.status, head_keyword: l.headKeyword })));

describe('TR28A3 the query rules on Search & traffic, the Overview and Recommendations (H4 / M2 / L7)', () => {
  const flagged = searchQueryFlags([...T_QUERIES, ...T_WEEK_BEFORE], T_SITE, T_LADDER_ROWS).filter((q) => q.periodEnd === '2026-11-23');

  it('before: the table chip counted 16 queries "4-20", the weekly report 13, the Recommendations used 20+ impressions (fail-before evidence)', () => {
    expect(T_QUERIES.filter((q) => q.impressions > 0 && q.position >= 4 && q.position <= 20)).toHaveLength(16);
    expect(T_QUERIES.filter((q) => q.tracked)).toHaveLength(9); // the engine's flag: written pages counted as tracked keywords
  });

  it('close to page one: one rule, the brand and another site\'s address left out, the weekly report\'s 13', () => {
    const close = flagged.filter((q) => q.closeToPageOne).map((q) => q.query);
    expect(close).not.toContain('techand');
    expect(close).not.toContain('techandkey com');
    expect(close).not.toContain('dynamics 365 sales uae'); // 29 impressions
    expect(close).toHaveLength(13);
    expect(flagged.filter((q) => closeToPageOne(q)).length).toBeGreaterThanOrEqual(close.length);
  });

  it('tracked: the tracked keywords only (ladder searches + your list), not every written page', () => {
    expect(flagged.filter((q) => q.tracked).map((q) => q.query).sort()).toEqual(
      ['crm for customers', 'crm service provider in uae', 'dynamics 365 erp system', 'is microsoft dynamics 365 an erp system', 'ms 365 erp'].sort(),
    );
  });

  it('new: 20+ impressions, none the 28 days before; a tracked row stored without previous figures reads the period 28 days earlier, not last week', () => {
    const n = flagged.filter((q) => q.newQuery).map((q) => q.query);
    expect(n).not.toContain('microsoft dynamics erp');
    expect(n).not.toContain('dynamics 365 erp system');
    expect(n).toContain('evergreen erp cloud dynamics 365');
    expect(n).toContain('ai-driven e-invoice compliance platform');
  });
});
