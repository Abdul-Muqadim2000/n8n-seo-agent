import { describe, expect, it } from 'vitest';
import { splitTitle, type ContentLogRow, type LadderRow, type RankHistoryRow } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';
import { buildLadders, ladderPageViews, type LadderSources } from '../src/services/ladders';
import { recommend, rankNextsOf, type SiteBundle } from '../src/services/recommendations';

// TR28-B (tester report 2026-11-28): the planner's pages as every screen reads them. The rows below are production's (read 2026-11-28 09:00
// UTC), anonymised: the domains are replaced, the keywords, addresses, dates, statuses and positions are kept.

const src = (o: Partial<LadderSources>): LadderSources => ({ ladders: [], history: [], logs: [], queries: [], settings: [], plans: [], pageReports: [], runs: [], ...o });
const NOW = Date.parse('2026-11-28T09:00:00Z');

// ---- techand.ai's ERP ladder (rows 34 / 35 / 36 / 37) and its content log (10, 11, 14, 15, 16) ----
const T = 'https://www.erp-partner.example';
const GUIDE = `${T}/insights/is-microsoft-dynamics-365-an-erp-system`;
const erpRow = (o: Partial<LadderRow>) =>
  ({ ladder_id: 'lad_erp', domain: 'erp-partner.example', head_keyword: 'dynamics 365 erp system', page_type: 'Guide', page_exists: true, months: '1-3', start_date: '2026-10-22T17:00:00.000Z', country: 'United Arab Emirates', supporting: '', ...o }) as LadderRow;
const erpRows = [
  erpRow({ rung: 2, page_no: 1, keyword: 'is microsoft dynamics 365 an erp system', target_url: GUIDE, status: 'published' }),
  erpRow({ rung: 2, page_no: 2, keyword: 'ms 365 erp', target_url: `${T}/ms-365-erp-uae`, status: 'published' }),
  erpRow({ rung: 3, page_no: 3, keyword: 'microsoft dynamics erp', target_url: GUIDE, status: 'merged', status_note: 'merged: a section of /insights/is-microsoft-dynamics-365-an-erp-system, the page Google shows for it' }),
  erpRow({ rung: 4, page_no: 4, keyword: 'dynamics 365 erp system', target_url: GUIDE, status: 'published' }),
];
const log = (o: Partial<ContentLogRow>) => ({ domain: 'erp-partner.example', source: 'ladder', ladder_id: 'lad_erp', request_id: '', existing_page_url: '', ...o }) as ContentLogRow;
const erpLogs = [
  log({ keyword: 'is microsoft dynamics 365 an erp system', status: 'published', started_at: '2026-10-22T17:21:51.322Z', published_url: GUIDE, published_at: '2026-10-23T13:21:06.099Z' }),
  log({ keyword: 'ms 365 erp', source: 'app', ladder_id: '', status: 'published', started_at: '2026-10-25T10:00:31.634Z', published_url: `${T}/ms-365-erp-uae`, published_at: '2026-10-28T11:50:37.760Z' }),
  log({ keyword: 'microsoft dynamics erp', status: 'published', started_at: '2026-10-29T08:00:00.000Z', existing_page_url: GUIDE, published_url: GUIDE, published_at: '2026-10-29T12:00:00.000Z' }),
  log({ keyword: 'dynamics 365 erp system', status: 'published', started_at: '2026-10-29T09:00:00.000Z', existing_page_url: GUIDE, published_url: GUIDE, published_at: '2026-10-29T13:00:00.000Z' }),
];

describe('TR28-B H6: one reading of a ladder page on Rankings and the Pipeline', () => {
  it('techand ERP ladder: the Pipeline counts 4 of 4 live, and Rankings now reads the same states (it counted 3 of 4 from the row status)', () => {
    const b = buildLadders(src({ ladders: erpRows, logs: erpLogs }), { dated: [], cadenceRuns: [], rankNextAt: null }, { now: NOW });
    const card = b.cards.find((c) => c.id === 'lad_erp')!;
    expect(card.counts.published).toBe(4);
    // what Rankings counted before (the ladder rows' own word)
    expect(erpRows.filter((r) => r.status === 'published').length).toBe(3);
    // what Rankings reads now: the Pipeline's states, rung by rung
    const views = ladderPageViews(src({ ladders: erpRows, logs: erpLogs }), NOW);
    expect(erpRows.map((r) => views.get(`lad_erp|${r.keyword}`)?.state)).toEqual(['published', 'published', 'published', 'published']);
  });

  // devaicon.com's agentic ladder: its main page went live on 13 Nov 09:30; the head was checked on 6 Nov (unreadable), 8 Nov and 13 Nov
  // 01:13 (before the page was live), then 20 and 27 Nov (unreadable). The Pipeline said "not checked yet"; Rankings showed the 13 Nov check.
  const D = 'https://ai-studio.example';
  const agRow = (o: Partial<LadderRow>) =>
    ({ ladder_id: 'lad_ag', domain: 'ai-studio.example', head_keyword: 'agentic ai development in uae', page_type: 'Service Page', page_exists: true, months: '1-3', start_date: '2026-11-04T15:00:00.000Z', country: 'United Arab Emirates', supporting: '', status: 'published', ...o }) as LadderRow;
  const agRows = [
    agRow({ rung: 2, page_no: 1, keyword: 'ai development companies', target_url: `${D}/services/ai-development-companies` }),
    agRow({ rung: 2, page_no: 2, keyword: 'ai app development companies', target_url: `${D}/services/ai-app-development-companies` }),
    agRow({ rung: 4, page_no: 4, keyword: 'agentic ai development in uae', target_url: `${D}/services/agentic-ai-development-in-uae` }),
  ];
  const agLogs = [
    log({ domain: 'ai-studio.example', ladder_id: 'lad_ag', keyword: 'agentic ai development in uae', status: 'published', started_at: '2026-11-13T01:28:16.132Z', published_url: `${D}/services/agentic-ai-development-in-uae`, published_at: '2026-11-13T09:30:35.792Z' }),
  ];
  const head = (checked_at: string, position: number) => ({ ladder_id: 'lad_ag', keyword: 'agentic ai development in uae', checked_at, position, device: 'desktop' }) as RankHistoryRow;
  const agHist = [head('2026-11-06T01:13:00Z', -1), head('2026-11-08T19:38:00Z', 0), head('2026-11-13T01:13:00Z', 0), head('2026-11-20T01:14:00Z', -1), head('2026-11-27T01:14:00Z', -1)];

  it('devaicon agentic ladder: the main keyword is never "not checked yet" after five checks; the pre-launch check is not its position', () => {
    const b = buildLadders(src({ ladders: agRows, logs: agLogs, history: agHist }), { dated: [], cadenceRuns: [], rankNextAt: null }, { now: NOW });
    const card = b.cards.find((c) => c.id === 'lad_ag')!;
    expect(card.statusText).not.toMatch(/not checked yet/);
    expect(card.statusText).toMatch(/the main keyword is not known yet: the last 2 checks could not read Google's results for it/);   // LT-TR-B1: the checks since it went live
    const views = ladderPageViews(src({ ladders: agRows, logs: agLogs, history: agHist }), NOW);
    // Rankings shows this position now (it showed the 13 Nov 01:13 reading, "not in the top 50", taken before the page was live)
    expect(views.get('lad_ag|agentic ai development in uae')?.position).toBeNull();
  });
});

// ---- recommendations ----
const SITE = { id: 's1', domain: 'erp-partner.example', country: 'United Arab Emirates', trackingStatus: 'active', keywords: [] } as unknown as SiteRow;
function bundle(o: { actions?: object[]; items?: object[]; rankNexts?: SiteBundle['rankNexts']; ladders?: SiteBundle['rankings']['ladders'] }): SiteBundle {
  const tracking = { tracked: true, status: 'active', gscProperty: 'sc-domain:erp-partner.example', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true };
  return {
    search: { connection: tracking, snapshot: o.actions ? ({ actions: o.actions, gsc: { connected: true, error: null }, ga4: { connected: true } } as unknown as SiteBundle['search']['snapshot']) : null, metrics: [], queries: [], periods: [], trends: [], annotations: [], dataBreaks: [], changeTests: [], lineage: [] },
    rankings: { ladders: o.ladders ?? [], keywords: [], lineage: [] },
    content: { items: (o.items ?? []) as never, cadence: { pagesPerWeek: 1, status: 'active' }, caseStudies: [], profile: null, readiness: { score: 100, missing: [] }, generated: [] },
    technical: { audits: [], selectedAuditId: null, previousAuditId: null, findings: [], byCategory: [], reports: [], watch: null, indexCoverage: null },
    ai: { runs: [], latest: null, daily: [], prompts: [], answers: [], growth: null, report: null },
    backlinks: { snapshots: [], latest: null, refs: [], imports: [], linkGraph: null, prospects: [], report: null },
    alerts: { alerts: [], checkins: [], checkinDue: false },
    settings: { tracking, monitors: null, cadence: null, profile: null, readiness: { score: 100, missing: [] } },
    rankNext: null,
    rankNexts: o.rankNexts,
    reportsElsewhere: false,
  } as unknown as SiteBundle;
}
const item = (o: object) => ({ source: 'ai_answer', pageType: 'Guide', rung: 0, ladderId: '', requestId: '', week: '', existingPageUrl: '', publishedAt: '', publishedUrl: '', ...o });

describe('TR28-B H13 / M13: a weekly report\'s "fix the draft" is about the page as it is now', () => {
  // site tracker report 2026-11-26 01:20 UTC; the page was published 2026-11-26 16:26 UTC; the card was still open on 2026-11-28
  const fixDraft = {
    source: 'site_tracker', priority: 1, type: 'fix_draft', keyword: 'dynamics erp cost uae', url: null, receivedAt: '2026-11-26T01:20:22Z', apiBody: { mode: 'keyword', keyword: 'dynamics erp cost uae', existing_page_url: '' },
    action: 'Fix the draft for "dynamics erp cost uae" and run it again - it did not pass the quality check (A second read of the page found a problem at "A business with revenue equal to or above AED 50,000,000 must appoint an Accredited Service Provider by 30 October 2026"). Do not publish it as it is.',
    why: 'The last quality round found what is listed; a page that fails it is a draft to finish, not a page to put live.',
  };
  it('a live page gets no "Do not publish it as it is" card', () => {
    const live = item({ keyword: 'dynamics erp cost uae', startedAt: '2026-11-25T13:20:40.002Z', status: 'published', publishedUrl: `${T}/insights/dynamics-erp-cost-uae`, publishedAt: '2026-11-26T16:26:06.024Z' });
    const recs = recommend(SITE, bundle({ actions: [fixDraft], items: [live] }));
    expect(recs.filter((r) => /dynamics erp cost uae/.test(`${r.title} ${r.detail}`))).toEqual([]);
  });
  it('a draft still waiting gets one card, the Content item ("by hand", no new run), not a second "run it again"', () => {
    const draft = item({ keyword: 'dynamics erp cost uae', startedAt: '2026-11-25T13:20:40.002Z', status: 'not_ready', qaReasons: 'A second read of the page found a problem' });
    const recs = recommend(SITE, bundle({ actions: [fixDraft], items: [draft] })).filter((r) => /dynamics erp cost uae/.test(`${r.title} ${r.detail}`));
    expect(recs.map((r) => r.id)).toEqual(['content:fix:dynamics erp cost uae']);
  });
  it('a long step keeps a whole sentence as its title, never one item of a quoted list (devaicon rank step 2026-11-27)', () => {
    const { title, rest } = splitTitle('Work on rung 2: 1 of 3 pages are in the top 10. Write or improve: "ai development companies", "ai app development companies", "ai app development".');
    expect(title).toBe('Work on rung 2: 1 of 3 pages are in the top 10.');
    expect(rest).toBe('Write or improve: "ai development companies", "ai app development companies", "ai app development".');
  });
});

describe('TR28-B M12: "Nothing is left to write" is not shown beside a page to write', () => {
  // techand.ai's CRM ladder: the rank report of 2026-11-26 01:13 said nothing was left; at 14:13 the client added "dynamics crm partner in uae"
  // (row 55, written 14:38, waiting for edits). The card stayed up on 2026-11-28 beside the ladder showing that page.
  const rung = (keyword: string, r: number, status: string, state?: string) => ({ keyword, rung: r, pageNo: 0, status, state, supporting: [], pageType: 'Guide', targetUrl: '', pageExists: false, months: '', latestPosition: null, previousPosition: null, bestPosition: null, lastChecked: null, history: [] });
  const crm = {
    ladderId: 'lad_crm', headKeyword: 'crm service provider', country: 'United Arab Emirates', startDate: '2026-11-03', pages: 6, published: 2,
    rungs: [rung('crm for customers', 2, 'published', 'published'), rung('what is a crm company', 2, 'stopped', 'stopped'), rung('best crm software for customer service', 2, 'set_aside', 'set_aside'), rung('crm service module', 2, 'set_aside', 'set_aside'), rung('dynamics crm partner in uae', 3, 'not_ready', 'waiting'), rung('crm service provider', 4, 'published', 'published')],
  } as unknown as SiteBundle['rankings']['ladders'][number];
  const report = { report: { receivedAt: '2026-11-26T01:13:42Z' }, payload: { ladder_id: 'lad_crm', head_keyword: 'crm service provider', next_step: { action: 'refill', text: 'Nothing is left to write in this ladder: 3 planned pages were left out ("what is a crm company": our check advised against it; "best crm software for customer service": not the right search for this ladder; "crm service module": not the right search for this ladder). Choose new supporting pages, plan the ladder again from your keyword research, or stop it here: the ways forward are on the ladder\'s page in the app.' } } };
  it('the stale step is dropped while the ladder has a page on its way; it stays when nothing is', () => {
    const steps = rankNextsOf([report]);
    expect(steps[0].ladderId).toBe('lad_crm');
    const now = recommend(SITE, bundle({ rankNexts: steps, ladders: [crm] }));
    expect(now.some((r) => /Nothing is left to write/.test(r.title))).toBe(false);
    const exhausted = { ...crm, rungs: crm.rungs.filter((r) => r.keyword !== 'dynamics crm partner in uae') };
    expect(recommend(SITE, bundle({ rankNexts: steps, ladders: [exhausted] })).some((r) => /Nothing is left to write/.test(r.title))).toBe(true);
  });
});
