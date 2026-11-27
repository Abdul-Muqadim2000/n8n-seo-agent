import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SP, type ContentItem, type IndexingForRecs } from '@seo/shared';
import type { SiteRow } from '../src/db/schema';

// CR26 final round (REVIEW_VERIFY N1, N4, N6, N7, N9, N10; client report 2026-11-26, devaicon.com). Each case FAILS on de5110d5:
//   N1  the app's settle input kept 7 of the index-row fields the engine's SP.settle reads, so the app said "improved" for a page whose
//       improvement went live at another address and "give Google time" for a page that answers 404 (engine-vs-app parity on the same rows)
//   N4  a page that needs a fix gets the fix card, never an improve card or a paid run; the cadence mirror never refreshes it
//   N6  the recommendations ask SP.settle with the consolidation, as the engine's paths do
//   N7  the API / MCP settle warning carries changedBy (a written version: "already written", never "Give Google time ... until <56 days>")
//   N9  a paused / archived / deleted ladder's rank card is not shown
//   N10 the settle index read finds each page's own row by its exact address first

const n8n = vi.hoisted(() => ({
  pages: [] as Record<string, unknown>[],
  logs: [] as Record<string, unknown>[],
  ladders: [] as Record<string, unknown>[],
  inventory: [] as Record<string, unknown>[],
}));
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  type F = { columnName: string; condition?: string; value: unknown };
  const one = (r: Record<string, unknown>, f: F) => {
    const v = String(r[f.columnName] ?? '');
    if (f.condition === 'ilike') return new RegExp(`^${String(f.value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`, 'i').test(v);
    return v === String(f.value);
  };
  const match = (xs: Record<string, unknown>[], filters: F[] = [], or = false) => xs.filter((r) => (or ? filters.some((f) => one(r, f)) : filters.every((f) => one(r, f))));
  const rows = vi.fn(async (table: string, q: { filters?: F[]; max?: number; match?: string } = {}) => {
    if (table === 'indexPages') return match(n8n.pages, q.filters, q.match === 'or').slice(0, q.max ?? 2000);
    if (table === 'pages') return match(n8n.inventory, q.filters).slice(0, q.max ?? 3000);
    return [];
  });
  const siteRows = vi.fn(async (table: string, domain: string) => {
    const all = table === 'contentLog' ? n8n.logs : table === 'ladders' ? n8n.ladders : [];
    return match(all, [{ columnName: 'domain', value: domain }]);
  });
  return { ...real, rows, siteRows };
});

const { settleInputsFor, settleIndexRowsOf, toFacts } = await import('../src/services/settleInputs');
const { settleRunWarnings } = await import('../src/services/consistency');
const { rankNextsOf, recommendQueue, stoppedLaddersOf } = await import('../src/services/recommendations');
const { cadenceInputFromTables, planCadence, triggerOf } = await import('../src/services/cadence');
type SiteBundle = import('../src/services/recommendations').SiteBundle;
type CadenceTables = import('../src/services/cadence').CadenceTables;

// the engine's kit, straight from the engine folder (the app's copy must answer as it does)
const here = dirname(fileURLToPath(import.meta.url));
const ENGINE = resolve(here, '../../../n8n/seo-agent');
const read = (p: string) => readFileSync(resolve(ENGINE, p), 'utf8');
const KIT = new Function(read('v5/code/_fit_gate.js') + '\n' + read('v5/code/_ladder_rules.js') + '\n' + read('v5/code/_site_pages.js').replace(/\n+$/, '') + '\nreturn SP;')() as typeof SP;

const DOM = 'devaicon.com';
const D = `https://${DOM}`;
const SID = 'site_devaicon-com';
const NOW = Date.parse('2026-11-27T06:00:00.000Z');
const ADC = `${D}/services/ai-development-companies`;

beforeEach(() => {
  n8n.pages = [];
  n8n.logs = [];
  n8n.ladders = [];
  n8n.inventory = [];
});
afterEach(() => vi.useRealTimers());

// ---------------------------------------------------------------------------------------------------- N1
describe('N1: the app\'s settle rule reads every index-row field the engine reads (parity on the same rows)', () => {
  // devaicon.com: the client published its improvement of /ai-consulting at /services/ai-consulting on 2026-11-20 (the four /services/ moves)
  const OLD = `${D}/ai-consulting`, NEW = `${D}/services/ai-consulting`;
  const movedLog = { domain: DOM, keyword: 'ai consulting', source: 'app', status: 'published', existing_page_url: OLD, published_url: NEW, published_at: '2026-11-20T10:00:00.000Z', started_at: '2026-11-19T10:00:00.000Z' };
  const movedRow = { site_id: SID, domain: DOM, url: OLD, state: 'indexed', last_crawl: '2026-11-10T00:00:00.000Z', impressions_28d: 30, linked_n: 3, linked_by: '', improved_at: '2026-11-20T10:00:00.000Z', improved_to: NEW, fetch_at: '2026-11-21T05:15:00.000Z', http_status: 301, title: 'AI Consulting | Devaicon' };
  // a page we published 10 days ago that answered 404 when the daily check read it after the publish
  const brokenLog = { domain: DOM, keyword: 'ai development companies', source: 'ladder', status: 'published', existing_page_url: '', published_url: ADC, published_at: '2026-11-17T09:00:00.000Z', started_at: '2026-11-16T09:00:00.000Z' };
  const brokenRow = { site_id: SID, domain: DOM, url: ADC, state: 'not_indexed', last_crawl: '2026-11-03T00:00:00.000Z', impressions_28d: 0, linked_n: 0, linked_by: '', improved_at: '', fetch_at: '2026-11-20T05:15:00.000Z', http_status: 404, noindex: '', robots_ok: 'yes', action: 'fix', title: '' };

  it('toFacts keeps improved_to, fetch_at, http_status, noindex, robots_ok, action and title', () => {
    expect(toFacts(brokenRow as never)).toMatchObject({ http_status: 404, fetch_at: '2026-11-20T05:15:00.000Z', robots_ok: 'yes', action: 'fix', noindex: '' });
    expect(toFacts(movedRow as never)).toMatchObject({ improved_to: NEW, title: 'AI Consulting | Devaicon', http_status: 301 });
  });

  it('(a) an improvement that went live at another address: the app is not settling, as the engine (before: "improved on 20 Nov", until 18 Dec)', async () => {
    n8n.logs = [movedLog];
    n8n.pages = [movedRow];
    const src = await settleInputsFor(DOM);
    const app = SP.settle(OLD, { logs: src.logs ?? [], ladders: src.ladders, index_rows: src.indexRows ?? [], now: NOW });
    const eng = KIT.settle(OLD, { logs: [movedLog], ladders: [], index_rows: [movedRow], now: NOW });
    expect(eng.settling).toBe(false);
    expect(app.settling).toBe(eng.settling);
    expect(app.until).toBe(eng.until);
    expect(app.why).toBe(eng.why);
  });

  it('(b) a page published 10 days ago that now answers 404 needs a fix, never "give Google time", in the app as in the engine', async () => {
    n8n.logs = [brokenLog];
    n8n.pages = [brokenRow];
    const src = await settleInputsFor(DOM);
    const app = SP.settle(ADC, { logs: src.logs ?? [], ladders: src.ladders, index_rows: src.indexRows ?? [], now: NOW });
    const eng = KIT.settle(ADC, { logs: [brokenLog], ladders: [], index_rows: [brokenRow], now: NOW });
    expect(eng).toMatchObject({ settling: false, needs_fix: 'broken' });
    expect(app).toEqual(eng);
    expect(app.why).not.toMatch(/Give Google time/);
  });
});

// ---------------------------------------------------------------------------------------------------- N10
describe('N10: each page\'s own index row is read by its exact address first', () => {
  it('a parent page (/services) with 600 child rows ahead of it still gets its own row (before: cut off at 500, the 28-day floor alone)', async () => {
    const SV = `${D}/services`;
    n8n.pages = [
      ...Array.from({ length: 600 }, (_, i) => ({ site_id: SID, domain: DOM, url: `${D}/services/page-${i}`, state: 'indexed', last_crawl: '2026-11-01T00:00:00.000Z' })),
      { site_id: SID, domain: DOM, url: SV, state: 'indexed', last_crawl: '2026-11-25T00:00:00.000Z', impressions_28d: 900 },
    ];
    const got = await settleIndexRowsOf(DOM, [SV]);
    const own = got.find((r) => r.url === SV);
    expect(own).toMatchObject({ state: 'indexed', last_crawl: '2026-11-25T00:00:00.000Z', impressions_28d: 900 });
  });
});

// ---------------------------------------------------------------------------------------------------- N7
describe('N7: the API / MCP settle warning says a written version is already written (the form\'s words)', () => {
  it('a new version written on 20 Nov and waiting: "A new version of ... is already written", never "Give Google time ... until 15 Jan 2027"', async () => {
    n8n.logs = [{ domain: DOM, keyword: 'ai development companies', source: 'ladder', status: 'written', existing_page_url: ADC, published_url: '', started_at: '2026-11-20T00:00:00.000Z' }];
    const ws = await settleRunWarnings(DOM, 'ai development companies', ADC, NOW);
    expect(ws).toHaveLength(1);
    expect(ws[0].title).toMatch(/^A new version of (devaicon\.com)?\/services\/ai-development-companies is already written$/);
    expect(ws[0].title).not.toMatch(/Give Google time/);
  });
});

// ---------------------------------------------------------------------------------------------------- recommendations (N4, N6, N9)
const item = (o: Partial<ContentItem>): ContentItem => ({ keyword: '', source: 'ladder', pageType: 'Service Page', rung: 2, ladderId: '', requestId: '', startedAt: '', status: 'published', publishedUrl: '', publishedAt: '', week: '', existingPageUrl: '', ...o });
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
const devaicon = { id: 's1', domain: DOM, country: 'United Arab Emirates', trackingStatus: 'active', keywords: [], verifiedAt: new Date() } as unknown as SiteRow;
const ix = (settle: NonNullable<IndexingForRecs['settle']>): IndexingForRecs => ({ on: true, runAt: '2026-11-27T05:15:00Z', freeze: { on: false, reason: '' }, siteFix: [], other: [], quality: [], askGoogle: [], settle });
const striking = (page: string, query: string) => ({ ...bundle().search, periods: ['2026-11-24'], queries: [{ query, page, position: 8, impressions: 287, clicks: 2, ctr: 0.007, periodEnd: '2026-11-24', prevClicks: 1 }] }) as unknown as SiteBundle['search'];

describe('N4: a page Google cannot use gets the fix, never an improve card or a paid run', () => {
  it('a striking query on a page that answers 404 since its publish: one fix card, no striking card, no settle card (before: "Give Google time until 15 Dec")', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
    const x = bundle({
      content: { ...bundle().content, items: [item({ keyword: 'ai development companies', publishedUrl: ADC, publishedAt: '2026-11-17T09:00:00.000Z' })] },
      search: striking(ADC, 'ai development companies'),
      indexing: ix([{ url: ADC, state: 'not_indexed', last_crawl: '2026-11-03T00:00:00.000Z', impressions_28d: 0, linked_n: 0, linked_by: '', improved_at: '', fetch_at: '2026-11-20T05:15:00.000Z', http_status: 404 }]),
    });
    const recs = recommendQueue(devaicon, x);
    const fix = recs.find((r) => r.id === 'pagefix:devaicon.com/services/ai-development-companies');
    expect(fix?.title).toBe('Fix /services/ai-development-companies before changing its text');
    expect(fix?.detail).toMatch(/This page answered 404 when we last read it/);
    expect(fix?.action).toMatchObject({ page: 'indexing' });
    expect(recs.some((r) => r.id.startsWith('search:striking'))).toBe(false);
    expect(recs.some((r) => r.id.startsWith('settle:'))).toBe(false);
    expect(recs.some((r) => r.action?.mode === 'keyword')).toBe(false);
  });

  it('a fix_rung step from the Rank Tracker becomes one card for its page, with no paid run', () => {
    const acts = rankNextsOf([{ report: { receivedAt: '2026-11-27T01:13:00.000Z' }, payload: { ladder_id: 'lad_a', head_keyword: 'h', next_step: { action: 'fix_rung', text: 'Rung 2: Fix first: ...', fix: [{ keyword: 'k', url: ADC, needs_fix: 'broken' }] }, api_body: null } }]);
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ type: 'fix_rung', url: ADC, apiBody: null });
  });

  it('the cadence mirror never refreshes a page that answers 404 (pageFixes), as the engine\'s Cadence Plan', () => {
    const FX = JSON.parse(readFileSync(resolve(ENGINE, 'harness/fixtures/cr23_e1_cadence.json'), 'utf8')) as { cases: { name: string; now: string; trigger: Record<string, unknown>; tables: CadenceTables; expect: { existing: string } }[] };
    const c = FX.cases.find((k) => k.name === 'techand_crm_adopt')!;
    const base = planCadence(cadenceInputFromTables(c.tables, { estPageUsd: 0.84 }), Date.parse(c.now), triggerOf(c.trigger));
    expect(base.picks.some((p) => p.existingPageUrl === c.expect.existing)).toBe(true);
    const tables = { ...c.tables, index_pages: [{ site_id: 'site_techand-ai', domain: 'techand.ai', url: c.expect.existing, state: 'not_indexed', http_status: 404, fetch_at: '2026-11-15T05:15:00.000Z', last_crawl: '2026-11-01T00:00:00.000Z' }] };
    const p = planCadence(cadenceInputFromTables(tables, { estPageUsd: 0.84 }), Date.parse(c.now), triggerOf(c.trigger));
    expect([...p.picks, ...p.suggestions].some((x) => x.existingPageUrl === c.expect.existing)).toBe(false);
    expect(p.pageFixes?.some((x) => x.url === c.expect.existing && x.needsFix === 'broken')).toBe(true);
    expect((p.settling ?? []).some((x) => x.url === c.expect.existing)).toBe(false);
  });
});

describe('N6: the recommendations ask SP.settle with the consolidation (as the Rank Tracker, the Site Tracker and the cadence do)', () => {
  it('an old address merged into the page its improvement went live at (7 days ago) is held with that page (before: "improve /ai-consulting" at once)', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
    const OLD = `${D}/ai-consulting`, NEW = `${D}/services/ai-consulting`;
    const logs = [{ domain: DOM, keyword: 'ai consulting', source: 'app', status: 'published', existing_page_url: OLD, published_url: NEW, published_at: '2026-11-20T10:00:00.000Z', started_at: '2026-11-19T10:00:00.000Z' }];
    const pages = [{ site_id: SID, url: OLD, title: 'AI Consulting', http_status: 200 }, { site_id: SID, url: NEW, title: 'AI Consulting Services', http_status: 200 }];
    const cons = SP.consolidation({ pages, logs, ladders: [], market: 'United Arab Emirates', domain: DOM });
    expect(cons.final(OLD)).toBe(NEW);
    const x = (settleCons: ReturnType<typeof SP.consolidation> | null) =>
      bundle({ search: striking(OLD, 'ai consulting dubai'), settleSrc: { logs, ladders: [], indexRows: [] }, settleCons } as Partial<SiteBundle>);
    const held = recommendQueue(devaicon, x(cons));
    expect(held.some((r) => r.id.startsWith('search:striking'))).toBe(false);
    expect(held.some((r) => r.id.startsWith('settle:'))).toBe(true);
    // control: without the consolidation the old address is read as itself (the striking card stays)
    expect(recommendQueue(devaicon, x(null)).some((r) => r.id.startsWith('search:striking'))).toBe(true);
  });
});

describe('N9: a stopped ladder\'s rank card is not shown', () => {
  const rep = (ladder: string) => ({ report: { receivedAt: '2026-11-26T01:13:00.000Z' }, payload: { ladder_id: ladder, head_keyword: `head ${ladder}`, next_step: { action: 'write_rung_2', text: 'Work on rung 2' }, api_body: { mode: 'keyword', keyword: `kw ${ladder}`, ladder_id: ladder, ladder_rung: 2 } } });
  it('paused, archived and deleted (no rows left) ladders give no card; an active one does (before: every report of the last 15 days)', () => {
    const stopped = stoppedLaddersOf([{ ladder_id: 'lad_p', status: 'paused' }, { ladder_id: 'lad_a', status: 'archived' }, { ladder_id: 'lad_ok', status: 'active' }], ['lad_p', 'lad_a', 'lad_ok']);
    const acts = rankNextsOf([rep('lad_p'), rep('lad_a'), rep('lad_gone'), rep('lad_ok')], stopped);
    expect(acts.map((a) => a.keyword)).toEqual(['kw lad_ok']);
  });
  it('control: with no ladder rows known nothing is dropped for being unknown', () => {
    expect(rankNextsOf([rep('lad_x')], stoppedLaddersOf([], null))).toHaveLength(1);
  });
});
