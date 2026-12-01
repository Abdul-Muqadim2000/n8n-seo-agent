import { describe, expect, it } from 'vitest';
import { closeToPageOneCount, closeToPageOneLine, type Ladder, type QueryPoint, type RankingsData } from '@seo/shared';
import { overviewRankingsOf } from '../src/services/recommendations';
import { searchQueryFlags, trackedTotalsOf } from '../src/services/data';
import { siteTrackerDetail } from '../src/services/pipeline';
import { kiNeedsYou, kiRecommendations } from '../src/services/kiData';

// Launch test 2026-12-01 (failed production checks TR-A2 / TR-A4). Shapes of production rows of 2026-12-01 for the AI services website
// (ladder rungs and the latest Search Console period, queries and figures as stored; the domain replaced).

const pts = (h: [string, number][]) => h.map(([checkedAt, position]) => ({ checkedAt, position }));
const rung = (rungNo: number, keyword: string, status: string) => ({ rung: rungNo, pageNo: 0, keyword, supporting: [], pageType: '', targetUrl: '', pageExists: true, status, months: '', latestPosition: null, previousPosition: null, bestPosition: null, lastChecked: null, history: pts([['2026-11-27', 30]]) });
const ladder = (ladderId: string, rungs: ReturnType<typeof rung>[]): Ladder => ({ ladderId, headKeyword: rungs[rungs.length - 1]!.keyword, country: 'United Arab Emirates', startDate: '', pages: rungs.length, published: 0, rungs });

const D_RANKINGS: Pick<RankingsData, 'ladders' | 'keywords'> = {
  ladders: [
    ladder('f657', [rung(2, 'ai in industrial automation', 'published'), rung(4, 'ai automation services pakistan', 'published')]),
    ladder('jc4w', [rung(2, 'ai development companies', 'published'), rung(2, 'ai app development companies', 'published'), rung(2, 'ai app development', 'merged'), rung(4, 'agentic ai development in uae', 'published')]),
    ladder('t8o8', [rung(1, 'software development agency', 'planned'), rung(2, 'software development companies in dubai', 'planned'), rung(2, 'software development companies in uae', 'planned'), rung(4, 'software development in dubai', 'published')]),
  ],
  keywords: [],
};
const D_LADDER_ROWS = D_RANKINGS.ladders.flatMap((l) => l.rungs.map((r) => ({ keyword: r.keyword, status: r.status, head_keyword: l.headKeyword })));
const D_SITE = { domain: 'aiservices.example', keywords: [] as string[], country: 'United Arab Emirates', brandNames: [], competitors: [], services: [] };

const Q = (query: string, impressions: number, position: number, periodEnd = '2026-11-24'): QueryPoint => ({ query, periodEnd, clicks: 0, impressions, ctr: 0, position, prevClicks: 0, prevImpressions: 0, prevPosition: 0, page: '', tracked: false, serpPosition: -1 });
const D_QUERIES: QueryPoint[] = [
  Q('artificial intelligence in industrial automation', 95, 45.1),
  Q('ai development company', 57, 28.9),
  Q('ai for industrial automation', 34, 39.3),
  Q('ai in industrial automation', 29, 55),
  Q('ai development company in uae', 16, 39.6),
  Q('ai app development company', 20, 17.7),
  Q('ai app development company in uae', 13, 10.9),
  Q('ai development company uae', 9, 37.7),
  Q('ai app development companies', 3, 20.7),
  Q('ai development companies', 1, 14),
  Q('ai app development', 0, 0),
  Q('ai automation services pakistan', 0, 0),
  Q('agentic ai development in uae', 0, 0),
  Q('custom chatbot development uae', 6, 29),
  // the period before: never counted in the latest period's figure
  Q('ai development companies', 4, 20, '2026-11-17'),
  Q('ai development company', 30, 25, '2026-11-17'),
];

describe('LT-A2 one tracked-keyword count on Search and traffic and the Pipeline', () => {
  const board = overviewRankingsOf(D_RANKINGS);
  it('the Overview and Rankings count 9 (the merged rung left out)', () => {
    expect(board.keywords).toBe(9);
    expect(trackedTotalsOf(D_SITE, D_LADDER_ROWS).total).toBe(9);
  });

  it('Search and traffic: one row per tracked keyword and period, never more than the tracked keywords (before: 11 rows "Tracked")', () => {
    const latest = searchQueryFlags(D_QUERIES, D_SITE, D_LADDER_ROWS).filter((q) => q.periodEnd === '2026-11-24');
    const tracked = latest.filter((q) => q.tracked).map((q) => q.query).sort();
    expect(tracked).toEqual(['agentic ai development in uae', 'ai app development companies', 'ai automation services pakistan', 'ai development companies', 'ai in industrial automation']);
    expect(tracked.length).toBeLessThanOrEqual(board.keywords);
    // the spellings of a tracked search stay in the table, without the star
    expect(latest.find((q) => q.query === 'ai development company')?.tracked).toBe(false);
  });

  it('a tracked keyword Google never showed in its own words: the spelling with the most impressions is its row', () => {
    const rows = D_QUERIES.filter((q) => q.query !== 'ai development companies');
    const latest = searchQueryFlags(rows, D_SITE, D_LADDER_ROWS).filter((q) => q.periodEnd === '2026-11-24' && q.tracked).map((q) => q.query);
    expect(latest).toContain('ai development company');
    expect(latest).not.toContain('ai development company in uae');
    expect(latest).toHaveLength(5);
  });

  it('the Pipeline\'s weekly site report line counts the same 9 (before: your own list only, "0 tracked keywords")', () => {
    const x = { rankings: D_RANKINGS, search: { snapshot: null }, settings: { tracking: { keywords: [] } } };
    expect(siteTrackerDetail(x as never)).toBe('9 tracked keywords');
  });
});

describe('LT-A4 the Recommendations card states the one "close to page one" count', () => {
  const site = { domain: 'nova.example', keywords: [] as string[], country: 'United Arab Emirates', brandNames: [], competitors: [], services: [] };
  const rows = [Q('nova', 80, 4, '2026-11-23'), Q('erp dubai', 40, 12, '2026-11-23'), Q('crm uae', 31, 8, '2026-11-23'), Q('erp abu dhabi', 29, 15, '2026-11-23'), Q('erp cloud', 100, 25, '2026-11-23'), Q('erp sharjah', 50, 9, '2026-11-16')];
  const flagged = searchQueryFlags(rows, site, []);
  const n = closeToPageOneCount({ queries: flagged, periods: ['2026-11-23', '2026-11-16'] });
  const k = { competitorsFound: 2, confirmed: true, quickWins: 4, market: 'AE' };

  it('the count: the latest period, positions 4 to 20, 30+ impressions, not the brand', () => {
    expect(n).toBe(2);
    expect(closeToPageOneCount({ queries: flagged, periods: [] })).toBe(0);
  });

  it('the card says the Overview\'s count in the one sentence, not the keyword research table\'s 4 (before: "4 searches just off page one")', () => {
    const recs = kiRecommendations(k, n).map((x) => x.rec);
    expect(recs).toHaveLength(1);
    expect(recs[0]).toMatchObject({ id: 'ki:quick-wins', title: '2 keywords are close to page 1 of Google', action: { label: 'See them', page: 'search' } });
    expect(recs[0]!.title).toBe(closeToPageOneLine(n));
    expect(`${recs[0]!.title} ${recs[0]!.detail}`).not.toMatch(/[—–…‘’“”]/);
    expect(kiNeedsYou(k, n).map((x) => x.title)).toEqual(['2 keywords are close to page 1 of Google']);
  });

  it('nothing close to page one (the AI services website: 0 on the Overview): no card, whatever the research table counts', () => {
    expect(kiRecommendations(k, 0)).toEqual([]);
    expect(closeToPageOneLine(1)).toBe('1 keyword is close to page 1 of Google');
  });
});
