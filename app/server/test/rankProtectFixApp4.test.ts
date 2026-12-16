import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ContentLogRow, LadderRow, QueryRow, RankHistoryRow, RankPoint, TrackedKeyword } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';
import { toQuery } from '../src/services/data';
import { buildLadders, type LadderSchedule, type LadderSources } from '../src/services/ladders';
import { recommendQueue, type SiteBundle } from '../src/services/recommendations';
import { summarize } from '../src/services/summaries';

// RP fix-app4 (2026-12-16): the app half of the items the engine fixer F-KIT2 left open. Each case is decided against the engine's own kit.

const here = dirname(fileURLToPath(import.meta.url));
const CODE = resolve(here, '../../../n8n/seo-agent/v5/code');
const kit = (f: string) => readFileSync(join(CODE, f), 'utf8');
const RPT = new Function(`${kit('_rank_state.js')}\n${kit('_read_method.js')}\n${kit('_rp_cand.js')}\n${kit('_rp_tracker.js')}\nreturn RPT;`)() as {
  gscOf: (rows: unknown[], domain: string, keyword: string) => unknown;
  dropOf: (list: unknown[], o: { google: unknown }) => { drop: boolean; reason: string };
};

const week = (i: number) => new Date(Date.parse('2026-10-19T08:00:00Z') + i * 7 * 864e5).toISOString();
const FELL = [5, 6, 5, 14, 15];   // a place held in 3 checks, then two checks past its line (#11)
const LAST = week(FELL.length - 1);   // 2026-11-16T08:00

// ---------- 1. Search Console rows keep when they were written on the way to googleFigureOf ----------
// The Rank Tracker reads Monday 08:00, the Site Tracker writes that week's rows Monday 09:00: the engine judges the fall without that row
// (RPT.asOf). The website's rows served to the Recommendations (QueryPoint) dropped checked_at, so the app took the row as known and
// answered "Google disagrees" where the engine had a confirmed drop.
const row = (o: Partial<QueryRow> = {}) =>
  ({ site_id: 'site_techand-ai', domain: 'techand.ai', period_end: '2026-11-15', checked_at: '2026-11-16T09:00:00Z', query: 'erp uae', clicks: 1, impressions: 20, ctr: 0.05, position: 6.2, prev_clicks: 1, prev_impressions: 25, prev_position: 5.5, page: 'https://techand.ai/erp', tracked: true, serp_position: 6, ...o }) as QueryRow;
const engineSays = (rows: QueryRow[]) => RPT.dropOf(FELL.map((position, i) => ({ position, checked_at: week(i), read_method: '' })), { google: RPT.gscOf(rows, 'techand.ai', 'erp uae') });

const points = (ps: number[]): RankPoint[] => ps.map((position, i) => ({ checkedAt: week(i), position }));
const kw = (keyword: string, ps: number[]): TrackedKeyword => ({ keyword, url: '', serpFeatures: [], latestPosition: ps[ps.length - 1] ?? null, previousPosition: ps[ps.length - 2] ?? null, bestPosition: null, lastChecked: LAST, history: points(ps) });
function bundle(keywords: TrackedKeyword[], queries: ReturnType<typeof toQuery>[]): SiteBundle {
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

describe('the website\'s Search Console rows reach the drop rule with when they were written (C1.3 (b))', () => {
  it('a served query keeps checked_at (absent when the row has none)', () => {
    expect(toQuery(row()).checkedAt).toBe('2026-11-16T09:00:00Z');
    expect('checkedAt' in toQuery(row({ checked_at: '' }))).toBe(false);
  });
  it('a row written after our latest check: the engine has a drop, and so does the app (the card stays)', () => {
    expect(engineSays([row()])).toMatchObject({ drop: true });
    expect(dropCard(bundle([kw('erp uae', FELL)], [toQuery(row())]))?.id).toBe('rank:drop:erp uae');
  });
  it('a row written before our latest check: Google holds it inside the line on both sides (no card)', () => {
    const early = row({ checked_at: '2026-11-15T09:00:00Z' });
    expect(engineSays([early])).toMatchObject({ drop: false, reason: 'google_disagrees' });
    expect(dropCard(bundle([kw('erp uae', FELL)], [toQuery(early)]))).toBeUndefined();
  });
});

// ---------- 2. "before the page went live" = before its FIRST publish ----------
const NOW = Date.parse('2026-11-20T12:00:00Z');
const lad = (o: Partial<LadderRow> = {}) =>
  ({ ladder_id: 'l1', head_keyword: 'ms 365 erp', keyword: 'ms 365 erp', status: 'published', rung: 4, page_no: 1, page_type: 'Guide', target_url: 'https://techand.ai/ms-365-erp', page_exists: true, months: '6-9', start_date: '2026-09-01T00:00:00Z', country: 'United Arab Emirates', supporting: '', ...o }) as LadderRow;
const hist = (ps: number[]) => ps.map((position, i) => ({ ladder_id: 'l1', keyword: 'ms 365 erp', position, checked_at: week(i) }) as RankHistoryRow);
const log = (o: Partial<ContentLogRow>) =>
  ({ site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'ms 365 erp', source: 'ladder', page_type: 'Guide', existing_page_url: '', rung: 4, ladder_id: 'l1', request_id: 'r', status: 'published', published_url: 'https://techand.ai/ms-365-erp', week: '', ...o }) as ContentLogRow;
// first published 2026-10-01; refreshed (a new content-log row, newest first in the log) on 2026-11-10, between our checks
const LOGS = [log({ request_id: 'r1', started_at: '2026-09-28T10:00:00Z', published_at: '2026-10-01T10:00:00Z' }), log({ request_id: 'r2', started_at: '2026-11-08T10:00:00Z', published_at: '2026-11-10T10:00:00Z' })];
const sched: LadderSchedule = { dated: [], cadenceRuns: [], rankNextAt: null };
const detail = (logs: ContentLogRow[]) => buildLadders({ ladders: [lad()], history: hist(FELL), logs, queries: [], settings: [], plans: [], pageReports: [], runs: [] } as LadderSources, sched, { now: NOW }).details.get('l1')!;
// the engine (Tracker_Report.js): published_at = the earliest content-log published_at of the search; a reading before it never counts
const engineFirstPub = (logs: ContentLogRow[]) => logs.filter((l) => l.published_at).map((l) => l.published_at).sort()[0]!;
const engineDrop = (logs: ContentLogRow[]) => {
  const pub = Date.parse(engineFirstPub(logs));
  return RPT.dropOf(FELL.map((position, i) => ({ position, checked_at: week(i), read_method: '', before_publish: Date.parse(week(i)) < pub })), { google: null });
};

describe('a refreshed page keeps the checks taken while it was live (C1.3 (c))', () => {
  it('the engine counts every check after the first publish: a confirmed drop', () => {
    expect(engineFirstPub(LOGS)).toBe('2026-10-01T10:00:00Z');
    expect(engineDrop(LOGS)).toMatchObject({ drop: true, reason: 'confirmed' });
  });
  it('the app marks none of them "before the page went live" and shows the same drop', () => {
    const d = detail(LOGS);
    const page = d.pages.find((p) => p.rung === 4)!;
    expect(page.history.filter((h) => h.beforePublish)).toEqual([]);
    expect(d.headChange).toBe(-1);
    expect(d.timeline.filter((e) => e.kind === 'drop').map((e) => e.at)).toEqual([LAST]);
  });
  it('checks before the first publish are still marked (only those)', () => {
    const late = [log({ request_id: 'r1', started_at: '2026-10-30T10:00:00Z', published_at: '2026-11-01T10:00:00Z' })];
    const page = detail(late).pages.find((p) => p.rung === 4)!;
    expect(page.history.filter((h) => h.beforePublish).map((h) => h.checkedAt)).toEqual([week(0), week(1)]);
  });
  it('another ladder\'s publish of the same search does not move this page\'s first day', () => {
    const other = [log({ request_id: 'rx', ladder_id: 'l9', started_at: '2026-08-01T10:00:00Z', published_at: '2026-08-02T10:00:00Z' }), log({ request_id: 'r1', started_at: '2026-10-30T10:00:00Z', published_at: '2026-11-01T10:00:00Z' })];
    expect(detail(other).pages.find((p) => p.rung === 4)!.history.filter((h) => h.beforePublish).length).toBe(2);
  });
});

// ---------- 6. the callback's rank_protect (client-visible changes only) changes no stored summary ----------
describe('the Site Tracker callback\'s rank_protect field', () => {
  it('the stored summary is the same with it (on, with changes) and without it (off / shadow)', () => {
    const base = { domain: 'techand.ai', alerts: ['Clicks fell 40%'], summary: { clicks: 120, impressions: 4000 } };
    expect(summarize('site_tracker', { ...base, rank_protect: { changed: 3, open_decisions: 2, incident: '' } })).toEqual(summarize('site_tracker', base));
  });
});
