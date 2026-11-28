import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentItem, IndexingForRecs } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';

// CR26 fix round (REVIEW_APP H1, M3, M4, M5, L3): the settle rule (SP.settle) in the app gets what the engine reads (every content-log row,
// the ladder rows, Index coverage's facts) from ONE bounded read shared by the recommendations and the Pipeline, and every improve / rewrite
// card asks it. Production facts (devaicon.com, client report 2026-11-26): /services/ai-development-companies published 2026-11-05, Google's
// last crawl 2026-11-03 (before the publish), so the engine holds it until Google reads it again (at most 2026-12-31) while the app let it go
// on day 28 (2026-12-03). Each case FAILS on the code before this round.

const n8n = vi.hoisted(() => ({
  pages: [] as Record<string, unknown>[],
  runs: [] as Record<string, unknown>[],
  logs: [] as Record<string, unknown>[],
  ladders: [] as Record<string, unknown>[],
  calls: [] as { table: string; q: Record<string, unknown> }[],
  slowOr: 0,
}));
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  type F = { columnName: string; condition?: string; value: unknown };
  // n8n's filters as its Data Table API applies them: eq / neq / ilike (with its % wildcards), and / or
  const one = (r: Record<string, unknown>, f: F) => {
    const v = String(r[f.columnName] ?? '');
    if (f.condition === 'neq') return v !== String(f.value);
    if (f.condition === 'ilike') {
      const re = new RegExp(`^${String(f.value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`, 'i');
      return re.test(v);
    }
    return v === String(f.value);
  };
  const match = (xs: Record<string, unknown>[], filters: F[] = [], or = false) => xs.filter((r) => (or ? filters.some((f) => one(r, f)) : filters.every((f) => one(r, f))));
  const rows = vi.fn(async (table: string, q: { filters?: F[]; max?: number; match?: string } = {}) => {
    n8n.calls.push({ table, q });
    if (table === 'indexPages') {
      if (q.match === 'or' && n8n.slowOr) await new Promise((r) => setTimeout(r, n8n.slowOr));
      return match(n8n.pages, q.filters, q.match === 'or').slice(0, q.max ?? 2000);
    }
    if (table === 'indexRuns') return match(n8n.runs, q.filters);
    return [];
  });
  const siteRows = vi.fn(async (table: string, domain: string, q: { extra?: F[] } = {}) => {
    n8n.calls.push({ table, q });
    const all = table === 'contentLog' ? n8n.logs : table === 'ladders' ? n8n.ladders : [];
    return match(all, [{ columnName: 'domain', value: domain }, ...(q.extra ?? [])]);
  });
  return { ...real, rows, siteRows };
});

const { indexingForRecs } = await import('../src/services/indexing');
const { settleInputsFor, settleCandidateUrls, settlePatterns } = await import('../src/services/settleInputs');
const { recommendQueue } = await import('../src/services/recommendations');
type SiteBundle = import('../src/services/recommendations').SiteBundle;

const DOM = 'devaicon.com';
const D = `https://${DOM}`;
const SID = 'site_devaicon-com';
const ADC = `${D}/services/ai-development-companies`;
const item = (o: Partial<ContentItem>): ContentItem => ({ keyword: '', source: 'ladder', pageType: 'Service Page', rung: 2, ladderId: '', requestId: '', startedAt: '', status: 'published', publishedUrl: '', publishedAt: '', week: '', existingPageUrl: '', ...o });
const devaicon = { id: 's1', domain: DOM, country: 'United Arab Emirates', trackingStatus: 'active', keywords: [], verifiedAt: new Date() } as unknown as SiteRow;
const published = { domain: DOM, keyword: 'ai development companies', source: 'ladder', status: 'published', published_url: ADC, published_at: '2026-11-05T09:38:51.409Z', started_at: '2026-11-04T15:36:47.469Z', existing_page_url: '' };

function bundle(over: Partial<SiteBundle> = {}): SiteBundle {
  return {
    search: { connection: { tracked: true, status: 'active', gscProperty: `sc-domain:${DOM}`, ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, snapshot: null, metrics: [], queries: [], periods: [], trends: [], annotations: [], dataBreaks: [], changeTests: [], lineage: [] },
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
const ix = (o: Partial<IndexingForRecs> = {}): IndexingForRecs => ({ on: true, runAt: '2026-12-04T05:15:00Z', freeze: { on: false, reason: '' }, siteFix: [], other: [], quality: [], askGoogle: [], settle: [], ...o });

beforeEach(() => {
  n8n.pages = [];
  n8n.runs = [];
  n8n.logs = [];
  n8n.ladders = [];
  n8n.calls = [];
  n8n.slowOr = 0;
});

describe('H1 + M5: Index coverage facts reach the settle rule on every branch, from one bounded read', () => {
  beforeEach(() => {
    n8n.runs = [{ site_id: SID, domain: DOM, run_at: '2026-12-04T05:15:00Z', known: 30, indexed: 20, inspected: 30, by_cause_json: JSON.stringify({ crawled_not_indexed: 1 }), freeze: false }];
    n8n.pages = [
      { site_id: SID, domain: DOM, url: ADC, state: 'indexed', last_crawl: '2026-11-03T00:00:00Z', impressions_28d: 287, linked_n: 0, linked_by: '', cause: 'indexed' },
      { site_id: SID, domain: DOM, url: `${D}/insights/old-guide`, state: 'not_indexed', cause: 'crawled_not_indexed', action: 'quality', title: 'Old guide', impressions_28d: 4 },
      // another website with the same path: never read as this page's facts
      { site_id: 'site_other-com', domain: 'other.com', url: 'https://other.com/services/ai-development-companies', state: 'indexed', last_crawl: '2026-12-01T00:00:00Z' },
    ];
    n8n.logs = [published];
  });

  it('a website WITH an index run gets the page facts (the run branch returned none, so every real site had the 28-day floor alone)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    try {
      const r = (await indexingForRecs({ domain: DOM })) as IndexingForRecs;
      expect(r.runAt).toBeTruthy();
      expect(r.quality.map((q) => q.url)).toEqual([`${D}/insights/old-guide`]);
      // CR26 final round (REVIEW_VERIFY N1): the row carries every field SP.settle reads (it kept 7 of them, the defect)
      expect(r.settle).toEqual([{ url: ADC, state: 'indexed', last_crawl: '2026-11-03T00:00:00Z', impressions_28d: 287, linked_n: 0, linked_by: '', improved_at: '', improved_to: '', fetch_at: '', http_status: null, noindex: '', robots_ok: '', action: '', title: '' }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('day 29 after the publish, Google has not read it since: the striking card waits (the engine waits too), with Google\'s facts', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    try {
      const x = bundle({
        content: { ...bundle().content, items: [item({ keyword: 'ai development companies', publishedUrl: ADC, publishedAt: published.published_at, startedAt: published.started_at })] },
        search: { ...bundle().search, periods: ['2026-12-01'], queries: [{ query: 'ai development companies', page: ADC, position: 8, impressions: 287, clicks: 2, ctr: 0.007, periodEnd: '2026-12-01', prevClicks: 1 }] } as unknown as SiteBundle['search'],
        indexing: ix({ settle: [{ url: ADC, state: 'indexed', last_crawl: '2026-11-03T00:00:00Z', impressions_28d: 287, linked_n: 0, linked_by: '', improved_at: '' }] }),
      });
      const recs = recommendQueue(devaicon, x);
      expect(recs.some((r) => r.id === 'search:striking:ai development companies')).toBe(false);
      const card = recs.find((r) => r.id.startsWith('settle:'))!;
      expect(card.title).toContain('until 31 Dec 2026');
      expect(card.evidence).toContain('Google last read it 3 Nov 2026');
      expect(card.evidence).toContain('not linked from the pages we read yet');
    } finally {
      vi.useRealTimers();
    }
  });

  it('M5: never the whole Index coverage table; only the pages that can still settle, by address (either host, a copy, its original)', async () => {
    const logs = [published, { ...published, keyword: 'old', published_url: `${D}/insights/old-guide`, published_at: '2026-06-01T00:00:00Z' }, { domain: DOM, keyword: 'ai app development', status: 'written', existing_page_url: `https://www.${DOM}/services/ai-app-development-companies/`, published_url: '', started_at: '2026-11-20T00:00:00Z' }];
    expect(settleCandidateUrls(logs, [], DOM, Date.parse('2026-11-26T00:00:00Z'))).toEqual([`https://www.${DOM}/services/ai-app-development-companies/`, ADC]);
    expect(settlePatterns(`${D}/services/ai-app-development-companies-2/`)).toEqual([`%${DOM}/services/ai-app-development-companies%`]);
    expect(settlePatterns(`https://www.${DOM}/`)).toEqual([`%${DOM}`, `%${DOM}/`]);
    await indexingForRecs({ domain: DOM });
    const pageReads = n8n.calls.filter((c) => c.table === 'indexPages');
    // the old full-table read had only the site filter
    expect(pageReads.some((c) => ((c.q.filters as unknown[]) ?? []).length === 1 && (c.q.filters as { columnName: string }[])[0].columnName === 'site_id')).toBe(false);
    // CR26 final round (REVIEW_VERIFY N10): one read of the exact addresses (no wildcard after them), then one of the wide patterns
    const ors = pageReads.filter((c) => c.q.match === 'or');
    expect(ors).toHaveLength(2);
    expect(((ors[0].q.filters as { value: string }[]) ?? []).every((f) => !f.value.endsWith('%'))).toBe(true);
  });

  it('M5: a late settle read gives no facts for that load (the 28-day floor), and the index items still arrive', async () => {
    n8n.slowOr = 400;
    const settle = settleInputsFor(DOM, 50);
    const r = (await indexingForRecs({ domain: DOM }, settle)) as IndexingForRecs;
    expect(r).not.toBeNull();
    expect(r.quality.map((q) => q.url)).toEqual([`${D}/insights/old-guide`]);
    expect(r.settle).toEqual([]);
    expect((await settle).logs?.length).toBe(1);
    expect((await settle).indexRows).toBeNull();
  });
});

describe('L3: the settle input is every content row of the page and the ladder rows, as the engine reads them', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());
  const striking = { ...bundle().search, periods: ['2026-11-22'], queries: [{ query: 'ai development companies', page: ADC, position: 9, impressions: 287, clicks: 2, ctr: 0.007, periodEnd: '2026-11-22', prevClicks: 1 }] } as unknown as SiteBundle['search'];

  it('a newer row of the same keyword stuck "started" hides the published one in the content items: the page still settles', () => {
    // the content items keep the newest row per keyword: a started run that never finished (more than 12 hours ago)
    const stuck = item({ keyword: 'ai development companies', status: 'started', startedAt: '2026-11-10T08:00:00Z', publishedUrl: '', publishedAt: '' });
    const x = bundle({ search: striking, content: { ...bundle().content, items: [stuck] }, settleSrc: { logs: [published, { ...published, status: 'started', published_url: '', published_at: '', started_at: '2026-11-10T08:00:00Z' }], ladders: [] } });
    const recs = recommendQueue(devaicon, x);
    expect(recs.some((r) => r.id === 'search:striking:ai development companies')).toBe(false);
    expect(recs.some((r) => r.id.startsWith('settle:'))).toBe(true);
  });

  it('a page the ladder row says it published (no content-log row of it) settles too', () => {
    const x = bundle({ search: striking, settleSrc: { logs: [], ladders: [{ domain: DOM, keyword: 'ai development companies', status: 'published', target_url: ADC, published_at: '2026-11-05T09:38:51Z' }] } });
    const recs = recommendQueue(devaicon, x);
    expect(recs.some((r) => r.id === 'search:striking:ai development companies')).toBe(false);
    expect(recs.some((r) => r.id.startsWith('settle:'))).toBe(true);
  });
});

describe('M3 + M4: every improve / rewrite path asks the rule; "do not publish the duplicate" keeps its own warning', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());
  const src = { logs: [published], ladders: [] };

  it('M3: refresh_existing is never turned into a settle card that reads as permission to publish the duplicate', () => {
    const action = { priority: 1, type: 'refresh_existing', source: 'site_tracker', keyword: 'ai developers uae', url: ADC, action: `Do not publish the new page for "ai developers uae" as a second URL: ${ADC} already answers this search. Use the new text to refresh that page instead.`, why: 'Two pages for one search split the signals and neither ranks.', apiBody: { mode: 'keyword', keyword: 'ai developers uae', existing_page_url: ADC, page_type: 'Guide' }, receivedAt: '2026-11-24T09:00:00Z' };
    const snapshot = { receivedAt: '2026-11-24T09:00:00Z', gsc: { connected: true, property: `sc-domain:${DOM}`, error: null }, ga4: { connected: true }, actions: [action] };
    const recs = recommendQueue(devaicon, bundle({ settleSrc: src, search: { ...bundle().search, snapshot } as unknown as SiteBundle['search'] }));
    const card = recs.find((r) => `${r.title} ${r.detail}`.includes('Do not publish the new page'))!;
    expect(card).toBeTruthy();
    // no paid refresh of a page that is settling; the card says until when
    expect(card.action?.mode).not.toBe('keyword');
    expect(card.detail).toContain('/services/ai-development-companies changed recently: refresh it with the new text after 3 Dec 2026');
    expect(`${card.title} ${card.detail}`).not.toMatch(/[\u2014\u2018\u2019\u201c\u201d\u2026]/);
    // and no wait card that reads "on hold: Do not publish ..."
    expect(recs.some((r) => r.id.startsWith('settle:') && /on hold: Do not/i.test(r.detail ?? ''))).toBe(false);
    // once the page has settled, the card keeps its paid "refresh that page" button
    vi.setSystemTime(new Date('2027-01-15T12:00:00Z'));
    const later = recommendQueue(devaicon, bundle({ settleSrc: src, search: { ...bundle().search, snapshot } as unknown as SiteBundle['search'] })).find((r) => `${r.title} ${r.detail}`.includes('Do not publish the new page'))!;
    expect(later.action?.mode).toBe('keyword');
  });

  it('M4: "Rewrite the title and description" waits for a page published days ago (the engine\'s ctr action already did)', () => {
    const x = bundle({ settleSrc: src, search: { ...bundle().search, periods: ['2026-11-22'], queries: [{ query: 'ai development companies', page: ADC, position: 3, impressions: 400, clicks: 2, ctr: 0.005, periodEnd: '2026-11-22', prevClicks: 1 }] } as unknown as SiteBundle['search'] });
    const recs = recommendQueue(devaicon, x);
    expect(recs.some((r) => r.id === 'search:ctr:ai development companies')).toBe(false);
    expect(recs.some((r) => r.id.startsWith('settle:'))).toBe(true);
  });

  it('M4: "Improve this page" for pages Google left out skips a page we published 10 days ago', () => {
    vi.setSystemTime(new Date('2026-11-15T12:00:00Z'));
    const x = bundle({
      settleSrc: src,
      indexing: ix({ other: [{ action: 'quality', cause: 'crawled_not_indexed', total: 2 }], quality: [{ url: ADC, title: 'AI development companies', impressions28d: 40 }, { url: `${D}/insights/old-guide`, title: 'Old guide', impressions28d: 4 }] }),
    });
    const card = recommendQueue(devaicon, x).find((r) => r.id === 'ix:quality:crawled_not_indexed')!;
    expect(card.action?.prefill?.existingPageUrl).toBe(`${D}/insights/old-guide`);
    expect(recommendQueue(devaicon, x).some((r) => r.id.startsWith('settle:'))).toBe(true);
  });
});
