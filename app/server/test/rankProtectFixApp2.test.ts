import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { confirmedDropOf, googleFigureOf, type LadderRow, type QueryPoint, type QueryRow, type RankHistoryRow, type RankPoint, type TrackedKeyword } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';
import { cadenceInputFromTables, planCadence, triggerOf, type CadenceTables } from '../src/services/cadence';
import { buildLadders, type LadderSchedule, type LadderSources } from '../src/services/ladders';
import { clientQueueItem } from '../src/services/pipeline';
import { recommendQueue, type SiteBundle } from '../src/services/recommendations';

// RP fix-app2 (2026-12-16, REVIEW_SEO H1, contract C1.3 / G2): every app surface passes Search Console's own figure for the search into the one drop
// rule, as the engine's rank tracker does (RPT.gscOf -> RPT.dropOf), so the app and the weekly report agree when Google disagrees with our checks;
// and the shadow trial's mark never reaches a client's Coming up queue.

const here = dirname(fileURLToPath(import.meta.url));
const CODE = resolve(here, '../../../n8n/seo-agent/v5/code');
const kit = (f: string) => readFileSync(join(CODE, f), 'utf8');
const RPT = new Function(`${kit('_rank_state.js')}\n${kit('_read_method.js')}\n${kit('_rp_cand.js')}\n${kit('_rp_tracker.js')}\nreturn RPT;`)() as {
  gscOf: (rows: unknown[], domain: string, keyword: string) => unknown;
  dropOf: (list: unknown[], o: { google: unknown }) => { drop: boolean; reason: string };
};

const week = (i: number) => new Date(Date.parse('2026-10-19T08:00:00Z') + i * 7 * 864e5).toISOString();
const FELL = [5, 6, 5, 14, 15];   // a place held in 3 checks, then two checks past its line (#11): a drop by our checks alone
const LAST = week(FELL.length - 1);   // 2026-11-16
// RP fix-kit2 M-1: the figure counts as known only when its row was written before the latest reading (engine asOf = app googleAsOf; the
// Rank Tracker runs Monday 08:00, the Site Tracker 09:00), so this row is written the day before the last reading (2026-11-16 08:00)
const gscRow = (keyword: string, o: Partial<QueryRow> = {}) =>
  ({ site_id: 'site_techand-ai', domain: 'techand.ai', period_end: '2026-11-14', checked_at: '2026-11-15T09:00:00Z', query: keyword, clicks: 1, impressions: 20, ctr: 0.05, position: 6.2, prev_clicks: 1, prev_impressions: 25, prev_position: 5.5, page: 'https://techand.ai/ms-365-erp', tracked: true, serp_position: 6, ...o }) as QueryRow;
const engineSays = (ps: number[], rows: QueryRow[], keyword: string) =>
  RPT.dropOf(ps.map((position, i) => ({ position, checked_at: week(i), read_method: '' })), { google: RPT.gscOf(rows, 'techand.ai', keyword) });

// ---------- the ladder: the main keyword's change and the timeline ----------
const NOW = Date.parse('2026-11-20T12:00:00Z');
const lad = (o: Partial<LadderRow>) =>
  ({ ladder_id: 'l1', head_keyword: 'ms 365 erp', keyword: 'ms 365 erp', status: 'published', rung: 4, page_no: 1, page_type: 'Guide', target_url: 'https://techand.ai/ms-365-erp', page_exists: true, months: '6-9', start_date: '2026-09-01T00:00:00Z', country: 'United Arab Emirates', supporting: '', ...o }) as LadderRow;
const hist = (ps: number[]) => ps.map((position, i) => ({ ladder_id: 'l1', keyword: 'ms 365 erp', position, checked_at: week(i) }) as RankHistoryRow);
const src = (ps: number[], queries: QueryRow[]): LadderSources => ({ ladders: [lad({})], history: hist(ps), logs: [], queries, settings: [], plans: [], pageReports: [], runs: [] });
const sched: LadderSchedule = { dated: [], cadenceRuns: [], rankNextAt: null };
const card = (ps: number[], queries: QueryRow[] = []) => buildLadders(src(ps, queries), sched, { now: NOW }).details.get('l1')!;

describe('ladder: the main keyword and its timeline take Search Console\'s figure', () => {
  it('our checks alone: a drop (the change shown, one timeline event), as the engine says', () => {
    expect(engineSays(FELL, [], 'ms 365 erp')).toMatchObject({ drop: true, reason: 'confirmed' });
    const d = card(FELL);
    expect(d.headChange).toBe(-1);
    expect(d.timeline.filter((e) => e.kind === 'drop').map((e) => e.at)).toEqual([LAST]);
  });
  it('Search Console holds it at about #6, steady: no drop, the note says why, as the engine says', () => {
    const rows = [gscRow('ms 365 erp')];
    expect(engineSays(FELL, rows, 'ms 365 erp')).toMatchObject({ drop: false, reason: 'google_disagrees' });
    const d = card(FELL, rows);
    expect([d.headChange, d.headChangeNote]).toEqual([null, 'Search Console shows it at about #6: not counted as a drop']);
    expect(d.timeline.filter((e) => e.kind === 'drop')).toEqual([]);
    // the climb reads the page's own figure (served with the page)
    const page = d.pages.find((p) => p.rung === 4)!;
    expect(page.google).toMatchObject({ position: 6.2, impressions: 20, prevPosition: 5.5, prevImpressions: 25, periodEnd: '2026-11-14' });   // fix-kit2 M-1: it carries its rows too
    expect(confirmedDropOf(page.history, { google: page.google }).drop).toBe(false);
  });
  it('Search Console moving down with it (5.5 -> 9): the drop stands, as the engine says', () => {
    const rows = [gscRow('ms 365 erp', { position: 9, prev_position: 5.5 })];
    expect(engineSays(FELL, rows, 'ms 365 erp')).toMatchObject({ drop: true });
    expect(card(FELL, rows).headChange).toBe(-1);
  });
  it('a figure whose period ended after an earlier check never rewrites that check\'s event', () => {
    // the fall happened weeks ago and came back; today's steady figure must not erase the dated event of the past fall
    const ps = [5, 6, 5, 14, 15, 5, 5];
    const rows = [gscRow('ms 365 erp', { period_end: '2026-11-28' })];
    expect(card(ps, rows).timeline.filter((e) => e.kind === 'drop').map((e) => e.at)).toEqual([week(4)]);
  });
});

// ---------- the recommendation "dropped" ----------
const points = (ps: number[]): RankPoint[] => ps.map((position, i) => ({ checkedAt: week(i), position }));
const kw = (keyword: string, ps: number[], google?: TrackedKeyword['google']): TrackedKeyword => ({
  keyword, url: '', serpFeatures: [], latestPosition: ps[ps.length - 1] ?? null, previousPosition: ps[ps.length - 2] ?? null, bestPosition: null, lastChecked: week(ps.length - 1), history: points(ps), ...(google !== undefined ? { google } : {}),
});
function bundle(keywords: TrackedKeyword[], queries: QueryPoint[] = []): SiteBundle {
  return {
    search: { connection: { tracked: true, status: 'active', gscProperty: 'sc-domain:techand.ai', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, snapshot: null, metrics: [], queries, periods: [], trends: [], annotations: [], dataBreaks: [], changeTests: [], lineage: [] },
    rankings: { ladders: [], keywords, lineage: [] },
    content: { items: [], cadence: { pagesPerWeek: 1, status: 'active' }, caseStudies: [], profile: null, readiness: { score: 100, missing: [] }, generated: [] },
    technical: { audits: [], selectedAuditId: null, previousAuditId: null, findings: [], byCategory: [], reports: [], watch: null, indexCoverage: null },
    ai: { runs: [], latest: null, daily: [], promptsMax: null, prompts: [], segments: null, panel: null, answers: [], growth: null, report: null },
    backlinks: { snapshots: [], latest: null, refs: [], imports: [], linkGraph: null, prospects: [], report: null },
    alerts: { alerts: [], checkins: [], checkinDue: false },
    settings: { tracking: { tracked: true, status: 'active', gscProperty: 'x', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, monitors: null, cadence: null, profile: null, readiness: { score: 100, missing: [] } },
    rankNext: null,
    reportsElsewhere: false,
  } as unknown as SiteBundle;
}
const techand = { id: 's2', domain: 'techand.ai', country: 'United Arab Emirates', trackingStatus: 'active', keywords: [] } as unknown as SiteRow;
const dropCard = (b: SiteBundle) => recommendQueue(techand, b).find((r) => r.id.startsWith('rank:drop:'));

describe('recommendation "dropped": Search Console\'s figure as the engine passes it', () => {
  it('our checks alone: the card', () => {
    expect(dropCard(bundle([kw('erp uae', FELL)]))?.title).toBe('"erp uae" dropped');
  });
  it('the keyword\'s own figure holds inside the line: no card (the engine has no confirmed drop either)', () => {
    const rows = [gscRow('erp uae')];
    expect(engineSays(FELL, rows, 'erp uae').drop).toBe(false);
    expect(dropCard(bundle([kw('erp uae', FELL, googleFigureOf(rows, 'erp uae', 'techand.ai'))]))).toBeUndefined();
  });
  it('an older server sent no figure with the keyword: the website\'s Search Console rows are read instead', () => {
    const q = { query: 'erp uae', periodEnd: '2026-11-14', clicks: 1, impressions: 20, ctr: 0.05, position: 6.2, prevClicks: 1, prevImpressions: 25, prevPosition: 5.5, page: '', tracked: true, serpPosition: 6 } as QueryPoint;
    expect(dropCard(bundle([kw('erp uae', FELL)], [q]))).toBeUndefined();
  });
  it('Search Console has no row for the search (null): the card stays', () => {
    expect(dropCard(bundle([kw('erp uae', FELL, null)]))?.id).toBe('rank:drop:erp uae');
  });
});

// ---------- the Coming up queue never carries the shadow mark (G2) ----------
const FIXTURE = resolve(here, '../../../n8n/seo-agent/harness/rank_hold_cases.json');
const FX = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { cases: { name: string; now: string; trigger: Record<string, unknown>; tables: CadenceTables & Record<string, unknown>; expect: { mode: string | null; would_block?: unknown[] } }[] };

describe('the Pipeline queue a client receives never carries rpWouldBlock', () => {
  const shadow = FX.cases.filter((c) => c.expect.mode === 'shadow' && (c.expect.would_block ?? []).length);
  it('the shared cases hold a shadow trial that marks picks', () => expect(shadow.length).toBeGreaterThan(0));
  for (const c of shadow)
    it(`${c.name}: the plan marks them, the queue does not`, () => {
      const p = planCadence(cadenceInputFromTables(c.tables, { estPageUsd: 0.84 }), Date.parse(c.now), triggerOf(c.trigger));
      const all = [...p.picks, ...p.suggestions, ...p.candidates];
      expect(all.some((x) => x.rpWouldBlock)).toBe(true);
      const queue = { next: p.picks.map(clientQueueItem), later: p.candidates.map(clientQueueItem), suggestions: p.suggestions.map(clientQueueItem) };
      const json = JSON.stringify(queue);
      expect(json).not.toMatch(/rpWouldBlock|rp_would_block|would_block/);
      expect(queue.next.length).toBe(p.picks.length);
      expect(queue.next.every((x) => typeof x.credits === 'number')).toBe(true);
    });
  it('every working mark of the mirror is left out, the credits are in', () => {
    const q = clientQueueItem({ keyword: 'k', source: 'ladder', why: 'w', estUsd: 0.84, inTopic: true, chosenBy: 'x', approved: true, rpWouldBlock: 'fell' } as never) as unknown as Record<string, unknown>;
    expect(Object.keys(q).filter((k) => ['estUsd', 'inTopic', 'chosenBy', 'approved', 'rpWouldBlock'].includes(k))).toEqual([]);
    expect(q.credits).toBeGreaterThan(0);
  });
});
