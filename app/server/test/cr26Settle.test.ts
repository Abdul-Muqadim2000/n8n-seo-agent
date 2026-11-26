import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SP, waysForwardOf, type ContentItem } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';
import { rankNextsOf, recommendQueue, type SiteBundle } from '../src/services/recommendations';

// CR26 (client report 2026-11-26, devaicon.com I2; package S, build section 207, contract C1): ONE settle rule (SP.settle, the engine's kit).
// "The tool writes the page on 'ai development companies' and after some time it says we should improve this page instead of ranking it."
// Production: recommendation `engine:rank_tracker:write_rung_2:ai development companies` became "Improve your page for ..." (a paid re-write)
// 13 days after we published the page; techand.ai's ERP guide, rewritten by our own striking refresh on 2026-11-19 under another keyword,
// was offered for another paid refresh on 2026-11-26. These cases FAIL on the code before CR26-S.

const D = 'https://devaicon.com';
const ADC = `${D}/services/ai-development-companies`;
const T = 'https://www.techand.ai';
const G = `${T}/insights/is-microsoft-dynamics-365-an-erp-system`;
const LAD = 'lad_mw28vc20jc4w';

const item = (o: Partial<ContentItem>): ContentItem => ({ keyword: '', source: 'ladder', pageType: 'Service Page', rung: 2, ladderId: '', requestId: '', startedAt: '', status: 'published', publishedUrl: '', publishedAt: '', week: '', existingPageUrl: '', ...o });

function bundle(domain: string, over: Partial<SiteBundle> = {}): SiteBundle {
  return {
    search: { connection: { tracked: true, status: 'active', gscProperty: `sc-domain:${domain}`, ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, snapshot: null, metrics: [], queries: [], periods: [], trends: [], annotations: [], dataBreaks: [], changeTests: [], lineage: [] },
    rankings: { ladders: [], keywords: [], lineage: [] },
    content: { items: [], cadence: { pagesPerWeek: 1, status: 'active' }, caseStudies: [], profile: null, readiness: { score: 100, missing: [] }, generated: [] },
    technical: { audits: [], selectedAuditId: null, previousAuditId: null, findings: [], byCategory: [], reports: [], watch: null, indexCoverage: null },
    ai: { runs: [], latest: null, daily: [], promptsMax: null, prompts: [], segments: null, panel: null, answers: [], growth: null, report: null },
    backlinks: { snapshots: [], latest: null, refs: [], imports: [], linkGraph: null, prospects: [], report: null },
    alerts: { alerts: [], checkins: [], checkinDue: false },
    settings: { tracking: { tracked: true, status: 'active', gscProperty: 'x', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, monitors: null, cadence: null, profile: null, readiness: { score: 100, missing: [] } },
    rankNext: null,
    reportsElsewhere: false,
    ...over,
  } as unknown as SiteBundle;
}

const devaicon = { id: 's1', domain: 'devaicon.com', country: 'United Arab Emirates', trackingStatus: 'active', keywords: [] } as unknown as SiteRow;
const techand = { id: 's2', domain: 'techand.ai', country: 'United Arab Emirates', trackingStatus: 'active', keywords: [] } as unknown as SiteRow;
const devLogs = [
  item({ keyword: 'ai development companies', ladderId: LAD, publishedUrl: ADC, publishedAt: '2026-11-05T09:38:51.409Z', startedAt: '2026-11-04T15:36:47.469Z' }),
  item({ keyword: 'ai app development companies', ladderId: LAD, publishedUrl: `${D}/services/ai-app-development-companies`, publishedAt: '2026-11-06T09:22:28.110Z' }),
  item({ keyword: 'ai app development', ladderId: LAD, publishedUrl: `${D}/services/ai-app-development-companies-2`, publishedAt: '2026-11-23T08:42:54.087Z', existingPageUrl: `${D}/services/ai-app-development-companies` }),
];
const devIndex = [{ url: ADC, state: 'indexed', last_crawl: '2026-11-19T00:00:00.000Z', impressions_28d: 287, linked_n: 0, linked_by: '', improved_at: '' }];
const rungReport = (keyword: string, text: string, ladder = LAD, head = 'agentic ai development in uae') => ({
  report: { receivedAt: '2026-11-26T01:13:00.000Z' },
  payload: { ladder_id: ladder, head_keyword: head, next_step: { action: 'write_rung_2', text }, api_body: { mode: 'keyword', keyword, page_type: 'Service Page', country: 'United Arab Emirates', existing_page_url: '', ladder_id: ladder, ladder_rung: 2 } },
});

describe('CR26 settle: no "improve your page" for a page we published or improved days ago', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T12:00:00.000Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('devaicon 2026-11-26: the rank step on "ai development companies" (published 5 Nov) is a wait card with the facts and the date, never a paid improve', () => {
    const rankNexts = rankNextsOf([rungReport('ai development companies', 'Work on rung 2: none of its pages is in the top 10 yet. Write or improve: "ai development companies".')]);
    const recs = recommendQueue(devaicon, bundle('devaicon.com', { content: { ...bundle('devaicon.com').content, items: devLogs }, rankNexts, indexing: { on: true, runAt: null, freeze: { on: false, reason: '' }, siteFix: [], other: [], quality: [], askGoogle: [], settle: devIndex } }));
    expect(recs.some((r) => r.id === 'engine:rank_tracker:write_rung_2:ai development companies')).toBe(false);
    expect(recs.some((r) => r.action?.label === 'Improve the existing page' || r.action?.prefill?.existingPageUrl === ADC)).toBe(false);
    const w = recs.find((r) => r.id === 'settle:devaicon.com/services/ai-development-companies');
    expect(w?.title).toBe('Give Google time with /services/ai-development-companies until 3 Dec 2026');
    expect(w?.detail).toMatch(/^This page was published on 5 Nov 2026 \(21 days ago\)\. Google has it in search/);
    expect(w?.detail).toMatch(/Neither your home page nor \/services links to it yet/);   // engine fix round: says what was read
    expect(w?.evidence).toBe('published 5 Nov 2026 · in Google · Google last read it 19 Nov 2026 · 287 impressions in 28 days · not linked from the pages we read yet');
    expect(`${w?.title} ${w?.detail} ${w?.evidence}`).not.toMatch(/[—–‘’“”…]|\.\.\./);
  });

  it('control: a page published 60 days ago is still advised, and the card keeps the engine\'s own reason', () => {
    vi.setSystemTime(new Date('2027-01-05T12:00:00.000Z'));
    const rankNexts = rankNextsOf([rungReport('ai development companies', 'Work on rung 2: none of its pages is in the top 10 yet. Write or improve: "ai development companies".')]);
    const recs = recommendQueue(devaicon, bundle('devaicon.com', { content: { ...bundle('devaicon.com').content, items: devLogs }, rankNexts }));
    const r = recs.find((x) => x.id === 'engine:rank_tracker:write_rung_2:ai development companies');
    expect(r?.title).toBe('Improve your page for "ai development companies"');
    expect(r?.detail).toContain('none of its pages is in the top 10 yet');
  });

  it('techand 2026-11-26: a striking query on the ERP guide our refresh rewrote on 19 Nov (another keyword) waits until 17 Dec 2026', () => {
    const items = [item({ keyword: 'evergreen erp cloud dynamics 365', source: 'striking', publishedUrl: G, publishedAt: '2026-11-19T10:00:00.000Z', existingPageUrl: G })];
    const q = { query: 'microsoft erp system for marine infrastructure', page: G, position: 9, impressions: 140, clicks: 1, ctr: 0.007, prevClicks: 0, prevPosition: 11, periodEnd: '2026-11-24' };
    const b = bundle('techand.ai', { content: { ...bundle('techand.ai').content, items } });
    const recs = recommendQueue(techand, { ...b, search: { ...b.search, periods: ['2026-11-24'], queries: [q] } } as unknown as SiteBundle);
    expect(recs.some((r) => r.id.startsWith('search:striking:'))).toBe(false);
    expect(recs.find((r) => r.id === 'settle:techand.ai/insights/is-microsoft-dynamics-365-an-erp-system')?.title).toBe('Give Google time with /insights/is-microsoft-dynamics-365-an-erp-system until 17 Dec 2026');
  });

  it('techand: a refresh of the page already written (waiting to be published) means no card at all, never a second paid run', () => {
    const P = `${T}/dynamics-ax-to-d365-upgrade-uae`;
    const items = [item({ keyword: 'microsoft dynamics ax abu dhabi', source: 'striking', status: 'written', existingPageUrl: P, startedAt: '2026-11-26T01:30:00.000Z' })];
    const q = { query: 'microsoft dynamics ax abu dhabi', page: P, position: 7, impressions: 90, clicks: 1, ctr: 0.01, prevClicks: 0, prevPosition: 9, periodEnd: '2026-11-24' };
    const b = bundle('techand.ai', { content: { ...bundle('techand.ai').content, items } });
    const recs = recommendQueue(techand, { ...b, search: { ...b.search, periods: ['2026-11-24'], queries: [q] } } as unknown as SiteBundle);
    expect(recs.some((r) => r.id.startsWith('search:striking:') || r.id.startsWith('settle:'))).toBe(false);
  });

  it('A1: one rank-tracker card per ladder (the second ladder\'s step is no longer hidden)', () => {
    vi.setSystemTime(new Date('2027-01-05T12:00:00.000Z'));
    const rankNexts = rankNextsOf([
      rungReport('ai development companies', 'Work on rung 2: none of its pages is in the top 10 yet. Write or improve: "ai development companies".'),
      rungReport('ai in industrial automation', 'Work on rung 2: none of its pages is in the top 10 yet. Write or improve: "ai in industrial automation".', 'lad_mvpd7x01f657', 'ai automation services pakistan'),
    ]);
    expect(rankNexts).toHaveLength(2);
    const recs = recommendQueue(devaicon, bundle('devaicon.com', { content: { ...bundle('devaicon.com').content, items: devLogs }, rankNexts }));
    expect(recs.filter((r) => r.id.startsWith('engine:rank_tracker:')).map((r) => r.id).sort()).toEqual(['engine:rank_tracker:write_rung_2:ai development companies', 'engine:rank_tracker:write_rung_2:ai in industrial automation']);
  });

  it('INV_B #17: the next rung is never a rung our content log shows published (the ladder row lagging, or live at a copy address)', () => {
    const ladder = { ladderId: LAD, headKeyword: 'agentic ai development in uae', country: 'United Arab Emirates', startDate: '', pages: 4, published: 3,
      rungs: [{ rung: 2, pageNo: 1, keyword: 'ai development companies', status: 'published' }, { rung: 2, pageNo: 3, keyword: 'ai app development', status: 'planned', pageType: 'Service Page' }, { rung: 4, pageNo: 4, keyword: 'agentic ai development in uae', status: 'published' }] };
    const b = bundle('devaicon.com', { content: { ...bundle('devaicon.com').content, items: devLogs } });
    const recs = recommendQueue(devaicon, { ...b, rankings: { ...b.rankings, ladders: [ladder] } } as unknown as SiteBundle);
    expect(recs.some((r) => r.id === `rank:next:${LAD}`)).toBe(false);
  });

  it('Ways forward: "Improve the main page" waits while the main page settles by ADDRESS (a change under another keyword counts)', () => {
    const main = { keyword: 'dynamics 365 erp system', rung: 4, state: 'published', publishedUrl: G, targetUrl: G, position: 14, pageType: 'Service Page' };
    const base = { ladder: { status: 'no_pages_left', head: 'dynamics 365 erp system', country: 'United Arab Emirates', pages: [main] }, candidates: { candidates: [], note: '' }, mainChangedAt: '2026-10-02T08:00:00.000Z' } as unknown as Parameters<typeof waysForwardOf>[0];
    const logs = [{ keyword: 'evergreen erp cloud dynamics 365', status: 'published', published_url: G, published_at: '2026-11-19T10:00:00.000Z', existing_page_url: G }];
    const held = waysForwardOf({ ...base, settle: { logs }, now: Date.parse('2026-11-26T12:00:00.000Z') });
    expect(held?.improveMain).toBeNull();
    expect(held?.mainChangedAt).toBe('2026-11-19');
    const free = waysForwardOf({ ...base, now: Date.parse('2026-11-26T12:00:00.000Z') });
    expect(free?.improveMain?.url).toBe(G);
    expect(SP.SETTLE).toMatchObject({ min_days: 28, max_days: 56 });
  });
});
