import { describe, expect, it } from 'vitest';
import { rankBoardOf, rankMoveOf, trackedKeywordsOf, type RankSource } from './tracked-keywords';

// TR28-A (tester report 2026-11-28, H4 / H14 / L5): one board of positions. The rows below are production's rank-tracker rows of the two
// client websites on 2026-11-28 (desktop checks; ladder ids shortened, nothing else changed). T = the ERP / CRM website (own list of two
// keywords), D = the AI services website (no own list).

const L = (ladder: string, rung: number, keyword: string, status: string, h: [string, number][]): RankSource => ({ keyword, source: 'ladder', status, ladderId: ladder, rung, history: h.map(([checkedAt, position]) => ({ checkedAt, position })) });
const O = (keyword: string, h: [string, number][]): RankSource => ({ keyword, source: 'own', history: h.map(([checkedAt, position]) => ({ checkedAt, position })) });

export const T_OWN = ['dynamics 365 erp system', 'crm service provider in uae'];
export const T_SOURCES: RankSource[] = [
  L('5bsr', 2, 'is microsoft dynamics 365 an erp system', 'published', [['2026-10-25', 0], ['2026-10-29', 28], ['2026-11-05', -1], ['2026-11-08', 29], ['2026-11-12', 0], ['2026-11-19', 0], ['2026-11-26', 0]]),
  L('5bsr', 2, 'ms 365 erp', 'published', [['2026-10-25', 30], ['2026-10-29', 39], ['2026-11-05', -1], ['2026-11-08', 0], ['2026-11-12', 32], ['2026-11-19', 0], ['2026-11-26', 5]]),
  L('5bsr', 3, 'microsoft dynamics erp', 'merged', [['2026-10-25', 37], ['2026-10-29', 0], ['2026-11-05', -1], ['2026-11-08', 0], ['2026-11-12', 0], ['2026-11-19', 0], ['2026-11-26', 0]]),
  L('5bsr', 4, 'dynamics 365 erp system', 'published', [['2026-10-25', 46], ['2026-10-29', 22], ['2026-11-05', -1], ['2026-11-08', 28], ['2026-11-12', 22], ['2026-11-19', 0], ['2026-11-26', 0]]),
  L('niv1', 2, 'crm for customers', 'published', [['2026-11-05', -1], ['2026-11-08', 0], ['2026-11-12', 0], ['2026-11-19', 0], ['2026-11-26', 0]]),
  L('niv1', 2, 'what is a crm company', 'stopped', [['2026-11-05', -1], ['2026-11-08', 0]]),
  L('niv1', 2, 'best crm software for customer service', 'set_aside', [['2026-11-05', -1], ['2026-11-08', 0]]),
  L('niv1', 2, 'crm service module', 'set_aside', [['2026-11-05', -1], ['2026-11-08', 0]]),
  L('niv1', 3, 'dynamics crm partner in uae', 'not_ready', []),
  L('niv1', 4, 'crm service provider', 'published', [['2026-11-05', -1], ['2026-11-08', 0], ['2026-11-12', 0], ['2026-11-19', 0], ['2026-11-26', 0]]),
  O('dynamics 365 erp system', [['2026-10-22', 0], ['2026-10-25', 12]]),
  O('crm service provider in uae', [['2026-10-22', 0], ['2026-10-25', 0], ['2026-10-29', 0], ['2026-11-05', -1], ['2026-11-12', -1], ['2026-11-19', 0], ['2026-11-26', 0]]),
];
export const D_SOURCES: RankSource[] = [
  L('f657', 2, 'ai in industrial automation', 'published', [['2026-10-30', 0], ['2026-11-06', -1], ['2026-11-08', 0], ['2026-11-13', 0], ['2026-11-20', 0], ['2026-11-27', 0]]),
  L('f657', 4, 'ai automation services pakistan', 'published', [['2026-10-30', 0], ['2026-11-06', -1], ['2026-11-08', 0], ['2026-11-13', 0], ['2026-11-20', 0], ['2026-11-27', 0]]),
  L('jc4w', 2, 'ai development companies', 'published', [['2026-11-06', -1], ['2026-11-08', 0], ['2026-11-13', 0], ['2026-11-20', 0], ['2026-11-27', 16]]),
  L('jc4w', 2, 'ai app development companies', 'published', [['2026-11-06', -1], ['2026-11-08', 0], ['2026-11-13', 0], ['2026-11-20', 17], ['2026-11-27', 10]]),
  L('jc4w', 2, 'ai app development', 'merged', [['2026-11-06', -1], ['2026-11-08', 0], ['2026-11-27', 0]]),
  L('jc4w', 4, 'agentic ai development in uae', 'published', [['2026-11-06', -1], ['2026-11-08', 0], ['2026-11-13', 0], ['2026-11-20', -1], ['2026-11-27', -1]]),
  L('t8o8', 1, 'software development agency', 'planned', []),
  L('t8o8', 2, 'software development companies in dubai', 'planned', []),
  L('t8o8', 2, 'software development companies in uae', 'planned', []),
  L('t8o8', 4, 'software development in dubai', 'published', []),
];

/** The Overview's rankings card BEFORE TR28-A (server/src/services/recommendations.ts overviewData, copied): every rung and every own
 *  keyword, set-aside / stopped / merged ones and both copies of one search included; movers by the last two readings, however old. */
function overviewBefore(sources: RankSource[]) {
  const series = (s: RankSource) => {
    const ok = [...s.history].sort((a, b) => a.checkedAt.localeCompare(b.checkedAt)).filter((h) => h.position >= 0);
    return { latest: ok.length ? ok[ok.length - 1]!.position : null, previous: ok.length > 1 ? ok[ok.length - 2]!.position : null };
  };
  const rows = sources.map((s) => ({ keyword: s.keyword, ...series(s) }));
  const positions = rows.map((r) => r.latest).filter((p): p is number => p != null && p > 0);
  const movers = rows.filter((r) => r.previous != null && r.latest != null && r.previous !== r.latest).map((r) => r.keyword);
  return { rows: rows.length, top50: positions.filter((p) => p <= 50).length, movers };
}

describe('TR28A1 the rank board on production rows', () => {
  it('T: before the fix the Overview counted 12 rows and showed a month-old mover (fail-before evidence)', () => {
    const before = overviewBefore(T_SOURCES);
    expect(before.rows).toBe(12); // the Pipeline's "12 keywords checked" (2 own + 10 ladder rows)
    expect(before.movers).toContain('dynamics 365 erp system'); // 0 -> 12 on 2026-10-25, shown as this week's mover
    expect(before.top50).toBe(2); // the stale #12 counted as a current top-50 position
  });

  it('T: one count (6), one position per search, no stale mover', () => {
    const b = rankBoardOf({ own: T_OWN, sources: T_SOURCES, market: 'United Arab Emirates' });
    const t = trackedKeywordsOf({ own: T_OWN, ladder: T_SOURCES.filter((s) => s.source === 'ladder'), market: 'United Arab Emirates' });
    expect(b.total).toBe(t.total);
    expect(b.rows).toHaveLength(b.total);
    expect(b.total).toBe(6);
    const erp = b.rows.find((r) => r.keyword === 'dynamics 365 erp system')!;
    expect(erp).toMatchObject({ latest: 0, latestAt: '2026-11-26', source: 'ladder' }); // the ladder's fresh reading, not the own list's 12
    expect(b.movers.map((r) => r.keyword)).toEqual(['ms 365 erp']);
    expect(b.top10).toBe(1);
    expect(b.top50).toBe(1);
    expect(b.buckets.unknown).toBe(1); // "dynamics crm partner in uae": never checked
    expect(b.checkedAt).toBe('2026-11-26');
  });

  it('L5: a search coming in at #5 entered the top 10, not "the top 50"', () => {
    const b = rankBoardOf({ own: T_OWN, sources: T_SOURCES, market: 'United Arab Emirates' });
    expect(b.movers[0]!.move).toMatchObject({ kind: 'entered', label: 'entered the top 10' });
    expect(rankMoveOf(0, 2).label).toBe('entered the top 3');
    expect(rankMoveOf(0, 30).label).toBe('entered the top 50');
    expect(rankMoveOf(17, 10).label).toBe('up 7 places');
    expect(rankMoveOf(10, 0).label).toBe('left the top 50');
  });

  it('D: the ladder searches only, the merged rung out, both movers of the 27 Nov check', () => {
    const before = overviewBefore(D_SOURCES);
    expect(before.rows).toBe(10);
    const b = rankBoardOf({ own: [], sources: D_SOURCES, market: 'United Arab Emirates' });
    expect(b.total).toBe(b.rows.length);
    expect(b.rows.map((r) => r.keyword)).not.toContain('ai app development');
    expect(b.movers.map((r) => `${r.keyword}: ${r.move.label}`)).toEqual(['ai development companies: entered the top 50', 'ai app development companies: up 7 places']);
    expect(b.top10).toBe(1);
    expect(b.up).toBe(2);
    expect(b.down).toBe(0);
  });

  it('a reading older than 35 days is no recent check, never a current position', () => {
    const b = rankBoardOf({ own: ['old search'], sources: [O('old search', [['2026-09-01', 0], ['2026-09-08', 7]]), L('x', 1, 'fresh search', 'published', [['2026-11-26', 3]])] });
    expect(b.rows.find((r) => r.keyword === 'old search')).toMatchObject({ latest: null, thisCycle: false, move: { kind: 'unknown' } });
    expect(b.top10).toBe(1);
    expect(b.buckets.unknown).toBe(1);
  });
});
