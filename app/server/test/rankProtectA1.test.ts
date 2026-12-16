import { describe, expect, it } from 'vitest';
import { ONE_READING_NOT_FOUND, type LadderRow, type RankHistoryRow, type RankPoint, type TrackedKeyword } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';
import { rankSeries } from '../src/services/data';
import { buildLadders, type LadderSchedule, type LadderSources } from '../src/services/ladders';
import { recommendQueue, type SiteBundle } from '../src/services/recommendations';
import { summarize } from '../src/services/summaries';

// RANK PROTECTION C1.3 (2026-12-15): every app surface reads a fall the same way: a drop only when two readings in a row, on different days,
// sit past the fall line of the reading before them (shared rank-move.ts). techand.ai "ms 365 erp" (2026-12-14): one weekly reading of
// "not in the top 50" after #5, a measurement artefact, read as a drop on the Rankings board, as a "dropped" card with "Refresh the page",
// on the ladder card and in its timeline.

const week = (i: number) => new Date(Date.parse('2026-10-19T08:00:00Z') + i * 7 * 864e5).toISOString();
const MS365 = [30, 39, -1, 0, 32, 0, 5, 0];
const points = (ps: number[]): RankPoint[] => ps.map((position, i) => ({ checkedAt: week(i), position }));
const kw = (keyword: string, ps: number[]): TrackedKeyword => {
  const ok = ps.filter((p) => p >= 0);
  return { keyword, url: '', serpFeatures: [], latestPosition: ok[ok.length - 1] ?? null, previousPosition: ok[ok.length - 2] ?? null, bestPosition: null, lastChecked: week(ps.length - 1), history: points(ps) };
};
function bundle(keywords: TrackedKeyword[]): SiteBundle {
  return {
    search: { connection: { tracked: true, status: 'active', gscProperty: 'sc-domain:techand.ai', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, snapshot: null, metrics: [], queries: [], periods: [], trends: [], annotations: [], dataBreaks: [], changeTests: [], lineage: [] },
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

describe('recommendation rank:drop: confirmed drops only', () => {
  it('"ms 365 erp": one reading of not found after #5 is no "dropped" card (before: "position 5 to out of the top 50", Refresh the page)', () => {
    expect(recommendQueue(techand, bundle([kw('ms 365 erp', MS365)])).some((r) => r.id.startsWith('rank:drop:'))).toBe(false);
  });
  // RP fix-app2: this test used to assert that a second not-found reading made a "dropped" card ("#5 before, then not in the top 50"). That
  // was the false alarm of REVIEW_SEO H1: the baseline was one reading, itself the outlier. Now the baseline is the position held in 2 of the 3
  // checks before the latest two (32 here, beyond the top 20), so the production series is no drop and no card.
  it('a second not-found reading is still no card: the #5 was one reading among 32 and not found (REVIEW_SEO H1)', () => {
    expect(recommendQueue(techand, bundle([kw('ms 365 erp', [...MS365, 0])])).some((r) => r.id.startsWith('rank:drop:'))).toBe(false);
  });
  it('a real fall from a held place is a card, with both readings and where it held as its evidence', () => {
    const r = recommendQueue(techand, bundle([kw('ms 365 erp', [5, 6, 5, 0, 0])])).find((x) => x.id === 'rank:drop:ms 365 erp');
    expect(r?.title).toBe('"ms 365 erp" dropped');
    expect(r?.evidence).toBe('#5 before, then not in the top 50 in the last two checks');
    expect(r?.detail).toBe('Two checks in a row found it lower than where it held: about #5 in at least 2 of our earlier checks. Check the ranking page and what moved above it.');
  });
  it('a fall within the line (5 -> 9 -> 10) or a fall below the top 20 (25 -> 40 -> 45) is no card', () => {
    const recs = recommendQueue(techand, bundle([kw('crm uae', [5, 9, 10]), kw('erp dubai', [25, 40, 45])]));
    expect(recs.some((r) => r.id.startsWith('rank:drop:'))).toBe(false);
  });
});

describe('rankSeries: what each stored reading carries for the rule', () => {
  const snap = (hosts: string[]) => JSON.stringify({ at: '', device: 'desktop', top: hosts.map((h, i) => ({ p: i + 1, u: `https://${h}/` })) });
  const ten = ['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com', 'h.com', 'i.com', 'j.com'];
  const row = (i: number, position: number, snapshot_json: string, url = '') => ({ ladder_id: 'l1', keyword: 'k', checked_at: week(i), position, url, snapshot_json }) as unknown as RankHistoryRow;
  it('a poisoned reading is marked; each reading has its overlap with the previous one', () => {
    const s = rankSeries([
      row(0, 5, snap(ten)),
      row(1, 0, snap(ten.map((h, i) => (i < 3 ? 'www.google.com/goto?x=' + i : h)))),
      row(2, 14, snap(ten)),
      row(3, 15, snap(['s.com', 't.com', 'u.com', 'v.com', 'w.com', 'x.com', ...ten.slice(0, 4)])),
    ]);
    expect(s.history.map((h) => [h.position, h.poisoned ?? false, h.overlapPrev ?? null])).toEqual([
      [5, false, null],
      [0, true, null],
      [14, false, 1],
      [15, false, 0.4],
    ]);
    expect(s.history[3].overlapPrevAt).toBe(week(2));
  });
});

describe('ladder: headChange and timeline drops', () => {
  const NOW = Date.parse('2026-12-15T12:00:00Z');
  const lad = (o: Partial<LadderRow>) =>
    ({ ladder_id: 'l1', head_keyword: 'ms 365 erp', keyword: 'ms 365 erp', status: 'published', rung: 4, page_no: 1, page_type: 'Guide', target_url: 'https://techand.ai/ms-365-erp', page_exists: true, months: '6-9', start_date: '2026-09-01T00:00:00Z', country: 'United Arab Emirates', supporting: '', ...o }) as LadderRow;
  const hist = (ps: number[]) => ps.map((position, i) => ({ ladder_id: 'l1', keyword: 'ms 365 erp', position, checked_at: week(i) }) as RankHistoryRow);
  const src = (h: RankHistoryRow[]): LadderSources => ({ ladders: [lad({})], history: h, logs: [], queries: [], settings: [], plans: [], pageReports: [], runs: [] });
  const sched: LadderSchedule = { dated: [], cadenceRuns: [], rankNextAt: null };
  const card = (ps: number[]) => buildLadders(src(hist(ps)), sched, { now: NOW }).details.get('l1')!;

  it('one reading of not found after #5: no change shown, the one-reading note instead; no drop in the timeline', () => {
    const d = card(MS365);
    expect([d.headPosition, d.headChange, d.headChangeNote]).toEqual([0, null, ONE_READING_NOT_FOUND]);
    expect(d.timeline.filter((e) => e.kind === 'drop')).toEqual([]);
  });
  // RP fix-app2: these two tests used to assert the false alarm of REVIEW_SEO H1 (a drop "from #5" after a second not-found reading, and
  // 5, 14, 15 as a drop with one reading as its baseline). A drop now needs a place held in at least 2 earlier checks.
  it('a second not-found reading is still no drop in the timeline: the #5 was one reading (REVIEW_SEO H1)', () => {
    const d = card([...MS365, 0]);
    expect([d.headChange, d.headChangeNote]).toEqual([null, undefined]);   // 0 -> 0 has no change (as before)
    expect(d.timeline.filter((e) => e.kind === 'drop')).toEqual([]);
  });
  it('a real fall on page one from a held place: 5, 6, 5, 14, 15 is one drop event; 5, 14, 15 is not confirmed yet; gains keep their change', () => {
    const d = card([5, 6, 5, 14, 15]);
    expect(d.headChange).toBe(-1);
    expect(d.timeline.filter((e) => e.kind === 'drop').map((e) => [e.at, e.text])).toEqual([[week(4), '"ms 365 erp" dropped from #5 to #15 (seen in two checks in a row)']]);
    const few = card([5, 14, 15]);
    expect([few.headChange, few.headChangeNote]).toEqual([null, 'Lower in the last two checks; not enough earlier checks to confirm a drop yet']);
    expect(few.timeline.filter((e) => e.kind === 'drop')).toEqual([]);
    expect(card([30, 20, 8]).headChange).toBe(12);
  });
});

describe('summaries: drops from the engine\'s best list', () => {
  it('confirmed_drops when present, else own_drops, else drops', () => {
    expect(summarize('rank_tracker', { confirmed_drops: [], own_drops: ['a (5 -> 0)'], drops: ['a (5 -> 0)', 'b (3 -> 9)'] }).drops).toBe(0);
    expect(summarize('rank_tracker', { own_drops: ['a (5 -> 0)'], drops: ['a (5 -> 0)', 'b (3 -> 9)'] }).drops).toBe(1);
    expect(summarize('rank_tracker', { drops: ['a (5 -> 0)', 'b (3 -> 9)'] }).drops).toBe(2);
    expect(summarize('rank_tracker', {}).drops).toBeUndefined();
  });
});
