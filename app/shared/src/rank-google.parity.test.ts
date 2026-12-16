import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { confirmedDropOf, dropBaselineWords, googleFigureOf, type GoogleQueryRowLike, type RankReading } from './rank-move';
import { confirmedMoveOf, rankBoardOf, rankSourcesOf } from './tracked-keywords';

// RP fix-app2 (2026-12-16, REVIEW_SEO H1, contract C1.3): Search Console's own figure for a search is part of the one drop rule. The engine's
// tracker builds it with RPT.gscOf (n8n/seo-agent/v5/code/_rp_tracker.js) from seo_query_history; the app builds it with googleFigureOf from
// the same rows. This suite loads the engine's kits as they ship and checks both build the same figure and give the same drop answer.

const here = dirname(fileURLToPath(import.meta.url));
const CODE = resolve(here, '../../../n8n/seo-agent/v5/code');
const kit = (f: string) => readFileSync(join(CODE, f), 'utf8');
type Engine = {
  gscOf: (rows: unknown[], domain: string, keyword: string) => Record<string, unknown> | null;
  dropOf: (list: unknown[], o: { google: unknown }) => { drop: boolean; reason: string; baseline: number | null; line: number | null; baseline_src: string };
};
// the order the Rank Tracker inlines them in: RANK_STATE (RST), then RM, RPC, RPT
const RPT = new Function(`${kit('_rank_state.js')}\n${kit('_read_method.js')}\n${kit('_rp_cand.js')}\n${kit('_rp_tracker.js')}\nreturn RPT;`)() as Engine;

const camel = (g: Record<string, unknown> | null) =>
  g ? { position: g.position, impressions: g.impressions, prevPosition: g.prev_position, prevImpressions: g.prev_impressions, periodEnd: g.period_end } : null;

// fix-kit2 M-1: the figure also carries its rows (`rows`), checked on their own below
const noRows = (g: ReturnType<typeof googleFigureOf>) => { if (!g) return g; const { rows: _rows, ...rest } = g; return rest; };

const ROWS: GoogleQueryRowLike[] = [
  { query: 'MS 365 ERP', domain: 'techand.ai', period_end: '2026-12-13', position: 6.2, impressions: 20, prev_position: 5.5, prev_impressions: 25, page: 'https://techand.ai/ms-365-erp' } as GoogleQueryRowLike,
  { query: 'ms 365 erp', domain: 'techand.ai', period_end: '2026-12-13', position: 11, impressions: 3, prev_position: 9, prev_impressions: 1, page: 'https://techand.ai/erp' } as GoogleQueryRowLike,
  { query: 'ms 365 erp', domain: 'techand.ai', period_end: '2026-12-06', position: 4, impressions: 40, prev_position: 4, prev_impressions: 30 },
  { query: 'ms-365  erp', domain: 'www.techand.ai', period_end: '2026-11-29', position: 3, impressions: 10, prev_position: null, prev_impressions: null },
  { query: 'ms 365 erp', domain: 'other.example', period_end: '2026-12-20', position: 1, impressions: 999 },
  { query: 'ms 365 erp', domain: 'techand.ai', period_end: '2026-12-27', position: 2, impressions: 50, error: 'read failed' },
  { query: 'erp dubai', domain: 'techand.ai', period_end: '2026-12-13', position: 30, impressions: 2 },
  { query: 'crm uae', domain: '', period_end: '2026-12-13', position: 8, impressions: 12, prev_position: '', prev_impressions: undefined },
];

describe('googleFigureOf builds the figure the engine builds (RPT.gscOf)', () => {
  const cases: [string, string][] = [
    ['ms 365 erp', 'techand.ai'],
    ['MS-365 ERP', 'https://www.techand.ai/'],
    ['ms 365 erp', ''],
    ['erp dubai', 'techand.ai'],
    ['crm uae', 'techand.ai'],
    ['not searched', 'techand.ai'],
    ['', 'techand.ai'],
  ];
  for (const [kw, dom] of cases)
    it(`"${kw}" on "${dom}"`, () => {
      const app = googleFigureOf(ROWS, kw, dom), eng = RPT.gscOf(ROWS, dom, kw);
      expect(app ? noRows(app) : null).toEqual(camel(eng));
      // fix-kit2 M-1: both carry the search's rows (when each was known), the same ones in the same order
      expect((app?.rows ?? []).map((r) => [r.position, r.impressions, r.periodEnd, r.knownAt])).toEqual(
        ((eng?.rows as Record<string, unknown>[] | undefined) ?? []).map((r) => [r.position, r.impressions, r.period_end, r.known_at]));
    });
  it('the newest period wins, then the row with most impressions; a failed row and another website are left out', () => {
    expect(noRows(googleFigureOf(ROWS, 'ms 365 erp', 'techand.ai'))).toEqual({ position: 6.2, impressions: 20, prevPosition: 5.5, prevImpressions: 25, periodEnd: '2026-12-13' });
  });
  it('reads the app\'s own rows too (QueryPoint, camel case)', () => {
    const pts = [{ query: 'crm uae', periodEnd: '2026-12-13', position: 8, impressions: 12, prevPosition: 7, prevImpressions: 15 }];
    expect(noRows(googleFigureOf(pts, 'crm uae'))).toEqual({ position: 8, impressions: 12, prevPosition: 7, prevImpressions: 15, periodEnd: '2026-12-13' });
  });
});

const weekly = (ps: number[], from = '2026-11-02') => ps.map((position, i) => ({ checkedAt: new Date(Date.parse(`${from}T08:00:00Z`) + i * 7 * 864e5).toISOString(), position }));
const engineList = (h: RankReading[]) => h.map((r) => ({ position: r.position, checked_at: r.checkedAt, read_method: r.readMethod ?? '' }));

describe('with the figure, the app gives the engine\'s answer when Google disagrees', () => {
  const series = weekly([5, 6, 5, 14, 15]);   // the last reading 2026-11-30
  const fig = (o: Record<string, unknown>) => [{ query: 'erp uae', domain: 'x.com', period_end: '2026-11-28', ...o }];
  const variants: [string, Record<string, unknown>][] = [
    ['holding inside the line, steady', { position: 6.2, impressions: 20, prev_position: 5.5, prev_impressions: 25 }],
    ['inside the line but moving down 3+ places', { position: 9, impressions: 20, prev_position: 5, prev_impressions: 25 }],
    ['too few impressions to count', { position: 6, impressions: 2, prev_position: 5, prev_impressions: 25 }],
    ['past the line too', { position: 15, impressions: 30, prev_position: 5, prev_impressions: 25 }],
    ['older than 3 weeks before the check', { position: 6, impressions: 20, prev_position: 5, prev_impressions: 25, period_end: '2026-11-01' }],
    ['no figure before', { position: 6, impressions: 20 }],
  ];
  for (const [name, o] of variants)
    it(name, () => {
      const rows = fig(o);
      const app = confirmedDropOf(series, { google: googleFigureOf(rows, 'erp uae', 'x.com') });
      const eng = RPT.dropOf(engineList(series), { google: RPT.gscOf(rows, 'x.com', 'erp uae') });
      expect({ drop: app.drop, reason: app.reason, baseline: app.baseline, line: app.line }).toEqual({ drop: eng.drop, reason: eng.reason, baseline: eng.baseline, line: eng.line });
    });
  it('the steady figure inside the line: no drop on the board either, and the label says why', () => {
    const g = googleFigureOf(fig(variants[0][1]), 'erp uae', 'x.com');
    expect(confirmedDropOf(series, { google: g })).toMatchObject({ drop: false, reason: 'google_disagrees', label: 'Search Console shows it at about #6: not counted as a drop' });
    expect(confirmedMoveOf(14, 15, series, { google: g })).toEqual({ kind: 'unconfirmed', places: 1, label: 'down 1 place (Search Console shows it holding)' });
    const board = rankBoardOf({ own: ['erp uae'], sources: rankSourcesOf({ ladders: [], keywords: [{ keyword: 'erp uae', history: series, google: g }] }) });
    expect(board.rows[0].move.kind).toBe('unconfirmed');
    expect(board.down).toBe(0);
    // without the figure the same readings are a drop, as before
    expect(rankBoardOf({ own: ['erp uae'], sources: rankSourcesOf({ ladders: [], keywords: [{ keyword: 'erp uae', history: series }] }) }).rows[0].move.kind).toBe('down');
  });
  it('two not-found readings Google contradicts are never said as "one reading"', () => {
    const h = weekly([5, 6, 5, 0, 0]);
    const g = googleFigureOf(fig(variants[0][1]), 'erp uae', 'x.com');
    expect(confirmedMoveOf(5, 0, [...h.slice(0, 4)], { google: g }).label).toBe("Not found in this week's check (one reading)");
    expect(confirmedMoveOf(0, 0, h, { google: g }).kind).toBe('same');
    const h2 = weekly([5, 6, 5, 14, 0]);
    expect(confirmedMoveOf(14, 0, h2, { google: g })).toEqual({ kind: 'unconfirmed', places: 37, label: 'left the top 50 (Search Console shows it holding)' });
  });
});

describe('where the baseline came from, in words', () => {
  it('readings, seeded, none', () => {
    expect(dropBaselineWords({ baseline: 5, baselineSrc: 'readings' })).toBe('about #5 in at least 2 of our earlier checks');
    expect(dropBaselineWords({ baseline: 7, baselineSrc: 'seeded' })).toBe('about #7 in our earlier checks, which Search Console agrees with');
    expect(dropBaselineWords({ baseline: 7, baselineSrc: '' })).toBe('about #7');
    expect(dropBaselineWords({ baseline: null, baselineSrc: '' })).toBe('');
    for (const t of [dropBaselineWords({ baseline: 5, baselineSrc: 'readings' }), dropBaselineWords({ baseline: 7, baselineSrc: 'seeded' })]) expect(t).not.toMatch(/[—–‘’“”…]|\.\.\./);
  });
});
