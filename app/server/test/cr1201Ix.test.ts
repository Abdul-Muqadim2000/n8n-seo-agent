import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientTextIssues, type IndexingForRecs, type IndexPageRow } from '@seo/shared';
import rowsJson from '../../shared/src/__fixtures__/cr1201-ix-pages.json';
import type { SiteRow } from '../src/db/schema';

// CR1201-IX (client report 2026-12-01, devaicon.com issue 1): "The tool shows that most of pages are not in google yet. But when we click on
// the see pages option then it shows that pages are redirects instead of telling the actual reasons."
// Production on 2026-12-01: the card "Some of your pages are not in Google yet" listed 8 pages from its sources (the weekly site report's
// "Request indexing" items and the ask-Google list); Index coverage had /services/ai-app-development-companies in Google since 28 Nov and
// /services/ai-app-development-companies-2 redirecting to it. Client D's 67 rows of that day, anonymised (shared/src/__fixtures__).

const t = vi.hoisted(() => ({ pages: [] as Record<string, unknown>[], failAll: false, reads: [] as { table: string; max?: number; filters?: unknown }[] }));
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.N8N_BASE_URL = 'http://127.0.0.1:9';
  process.env.SEO_API_KEY = 'test-only';
});
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  type F = { columnName: string; condition?: string; value: unknown };
  const match = (xs: Record<string, unknown>[], filters: F[] = [], or = false) =>
    xs.filter((r) => {
      const ok = (f: F) => {
        const v = String(r[f.columnName] ?? '');
        if (f.condition === 'neq') return v !== String(f.value);
        if (f.condition === 'ilike') {
          const p = String(f.value).toLowerCase();
          const core = p.replace(/^%/, '').replace(/%$/, '');
          return p.endsWith('%') ? v.toLowerCase().includes(core) : v.toLowerCase().endsWith(core);
        }
        return v === String(f.value);
      };
      return or ? filters.some(ok) : filters.every(ok);
    });
  const rows = async (table: string, o: { filters?: F[]; max?: number; match?: 'or' } = {}) => {
    t.reads.push({ table, max: o.max, filters: o.filters });
    if (table === 'indexRuns') return [{ site_id: 'site_client-d-example', domain: 'client-d.example', run_at: '2026-12-01T10:16:00.000Z', known: 67, indexed: 30, inspected: 20 }];
    if (table !== 'indexPages') return [];
    if (t.failAll && (o.filters ?? []).some((f) => f.columnName === 'state' && f.condition === 'neq')) throw new Error('n8n down');
    return match(t.pages, o.filters, o.match === 'or').slice(0, o.max ?? 10000);
  };
  return { ...real, rows, siteRows: async () => [], updateRows: async () => true };
});

const { recommend } = await import('../src/services/recommendations');
const { indexingForRecs, indexingLookup } = await import('../src/services/indexing');
const ix = await import('../src/services/indexing');
type SiteBundle = import('../src/services/recommendations').SiteBundle;

const DOMAIN = 'client-d.example';
const D = `https://${DOMAIN}`;
const P = (p: string) => `${D}${p}`;
const rows = rowsJson as Partial<IndexPageRow>[];
const site = { id: 's1', domain: DOMAIN, trackingStatus: 'active', keywords: [], verifiedAt: new Date() } as unknown as SiteRow;

function bundle(indexing: IndexingForRecs): SiteBundle {
  const indexAction = (path: string, kw: string) => ({ source: 'site_tracker', priority: 1, type: 'index', action: `Request indexing for ${P(path)} in Search Console and link to it from 2-3 existing pages.`, why: `The page for "${kw}" cannot rank until Google indexes it.`, keyword: kw, url: P(path), receivedAt: '2026-11-30T09:00:00.000Z', apiBody: null });
  return {
    search: {
      connection: { tracked: true, status: 'active', gscProperty: 'sc-domain:x', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true },
      snapshot: {
        receivedAt: '2026-11-30T09:00:00.000Z',
        gsc: { connected: true, property: 'sc-domain:x', error: null },
        ga4: { connected: true },
        actions: [
          indexAction('/services/ai-app-development-companies', 'ai app development companies'),
          indexAction('/services/ai-app-development-companies-2', 'ai app development'),
          indexAction('/services/ai-automation-services-pakistan', 'ai automation services pakistan'),
        ],
      },
      metrics: [], queries: [], periods: [], trends: [], annotations: [], dataBreaks: [], changeTests: [], lineage: [],
    },
    rankings: { keywords: [], lineage: [], ladders: [{ ladderId: 'lad_1', headKeyword: 'ai development company', country: 'Pakistan', startDate: '', pages: 1, published: 1, rungs: [] }] },
    content: { items: [], cadence: { pagesPerWeek: 1, status: 'active' }, caseStudies: [], profile: null, readiness: { score: 100, missing: [] }, generated: [] },
    technical: { audits: [], selectedAuditId: null, previousAuditId: null, findings: [], byCategory: [], reports: [], watch: null, indexCoverage: null },
    ai: { runs: [], latest: null, daily: [], promptsMax: null, prompts: [], segments: null, panel: null, answers: [], growth: null, report: null },
    backlinks: { snapshots: [], latest: null, refs: [], imports: [], linkGraph: null, prospects: [], report: null },
    alerts: { alerts: [], checkins: [], checkinDue: false },
    settings: { tracking: { tracked: true, status: 'active', gscProperty: 'x', ga4PropertyId: '1', lastRunAt: null, lastStatus: null, keywords: [], reportsToThisApp: true }, monitors: null, cadence: null, profile: null, readiness: { score: 100, missing: [] } },
    rankNext: null,
    reportsElsewhere: false,
    indexing,
  } as unknown as SiteBundle;
}

const ASK = ['/services/capabilities-infrastructure-enterprise-systems', '/services/industries-hospitality', '/services/industries-manufacturing', '/services/industries-nonprofit', '/services/industries-public-sector'];
const ixOf = (over: Partial<IndexingForRecs> = {}): IndexingForRecs => ({
  on: true,
  runAt: '2026-12-01T10:16:00.000Z',
  freeze: { on: false, reason: '' },
  siteFix: [],
  other: [],
  quality: [],
  askGoogle: ASK.map((p) => ({ url: P(p), title: '' })),
  pages: rows,
  pagesComplete: true,
  ...over,
});
const card = (x: IndexingForRecs) => recommend(site, bundle(x)).find((r) => r.id === 'ix:not_indexed');
const STILL_OUT = ['/services/ai-automation-services-pakistan', ...ASK].map(P);

describe('the "not in Google yet" card reads the newest reading of each page (production case)', () => {
  it('client D: the page in Google since 28 Nov and the -2 address that redirects to it are gone; six pages with their reason', () => {
    const c = card(ixOf())!;
    expect(c).toBeTruthy();
    expect([...(c.subjects ?? [])].sort()).toEqual([...STILL_OUT].sort());
    expect(c.subjects).not.toContain(P('/services/ai-app-development-companies'));
    expect(c.subjects).not.toContain(P('/services/ai-app-development-companies-2'));
    expect(c.title).toBe('6 of your pages are not in Google yet');
    expect(c.evidence).toBe(
      '/services/ai-automation-services-pakistan: Google has not found it yet · /services/capabilities-infrastructure-enterprise-systems: Google has not found it yet · /services/industries-hospitality: Google has not found it yet · /services/industries-manufacturing: Google has not found it yet · /services/industries-nonprofit: Google has not found it yet and 1 more',
    );
    expect(c.action?.page).toBe(
      'indexing?pages=%2Fservices%2Fai-automation-services-pakistan,%2Fservices%2Fcapabilities-infrastructure-enterprise-systems,%2Fservices%2Findustries-hospitality,%2Fservices%2Findustries-manufacturing,%2Fservices%2Findustries-nonprofit,%2Fservices%2Findustries-public-sector#your-pages',
    );
    expect(c.detail).toMatch(/For 5 pages, asking Google to read them again/);
    for (const s of [c.title, c.detail, c.evidence ?? '']) expect(clientTextIssues(s), s).toEqual([]);
    // the members are folded away as before (one card)
    expect(recommend(site, bundle(ixOf())).filter((r) => /^engine:site_tracker:index:|^ix:ask_google$/.test(r.id))).toEqual([]);
  });
  it('no page left out of Google among the members and no ask-Google: no card, and the members stay folded', () => {
    const inGoogle = rows.map((r) => (STILL_OUT.includes(String(r.url)) ? { ...r, state: 'indexed', cause: '', action: 'none', indexed_since: '2026-12-01T00:00:00.000Z' } : r));
    const recs = recommend(site, bundle(ixOf({ pages: inGoogle, askGoogle: [] })));
    expect(recs.find((r) => r.id === 'ix:not_indexed')).toBeUndefined();
    expect(recs.filter((r) => /^engine:site_tracker:index:/.test(r.id))).toEqual([]);
  });
  it('review L6: a member page the daily check does not track stays, as not checked by our daily check yet (never dropped)', () => {
    const b = bundle(ixOf());
    const snap = b.search.snapshot as unknown as { actions: Record<string, unknown>[] };
    snap.actions.push({ ...snap.actions[0], keyword: 'brand new page', url: P('/services/brand-new-page'), action: `Request indexing for ${P('/services/brand-new-page')} in Search Console.` });
    const c = recommend(site, b).find((r) => r.id === 'ix:not_indexed')!;
    expect(c.subjects).toContain(P('/services/brand-new-page'));
    expect(c.title).toBe('7 of your pages are not in Google yet');
    expect(c.evidence).toMatch(/and 2 more$/);
  });
  it('a read in part (capped): a page outside it keeps its line (never dropped on a guess); a page in it is decided', () => {
    const part = rows.filter((r) => !String(r.url).endsWith('/services/industries-public-sector'));
    const c = card(ixOf({ pages: part, pagesComplete: false }))!;
    expect(c.subjects).toContain(P('/services/industries-public-sector'));
    expect(c.subjects).not.toContain(P('/services/ai-app-development-companies'));
  });
  it('the page states could not be read: only what the other reads show done is dropped, and lines carry no reason', () => {
    const c = card(ixOf({ pages: undefined, pagesComplete: undefined, settle: [{ url: P('/services/ai-app-development-companies'), state: 'indexed', last_crawl: '', impressions_28d: null, linked_n: null, linked_by: '', improved_at: '' }] }))!;
    expect(c.subjects).not.toContain(P('/services/ai-app-development-companies'));
    expect(c.subjects).toContain(P('/services/ai-app-development-companies-2'));
    expect(c.evidence).not.toMatch(/: Google/);
    expect(c.title).toBe('7 of your pages are not in Google yet');
  });
});

describe('the recommendations read (indexingForRecs) and the Indexing page lookup', () => {
  beforeEach(() => {
    t.pages = rows.map((r) => ({ ...r }));
    t.failAll = false;
    t.reads = [];
  });
  it('reads the pages out of Google once (bounded, never the whole table), marks the read complete, keeps ask-Google to pages out of Google', async () => {
    t.pages.push({ site_id: 'site_client-d-example', domain: DOMAIN, url: P('/careers'), state: 'indexed', ask_google: true });
    const r = (await indexingForRecs({ domain: DOMAIN }, Promise.resolve({ logs: [], ladders: [], indexRows: [] })))!;
    expect(r.pages?.length).toBe(rows.length + 1);
    expect(r.pagesComplete).toBe(true);
    // two filtered reads (out of Google, in Google), never one read of the whole table (CR26 M5)
    const reads = t.reads.filter((x) => x.table === 'indexPages' && x.max === ix.INDEX_RECS_PAGES_MAX).map((x) => x.filters);
    expect(reads).toEqual([
      [{ columnName: 'site_id', condition: 'eq', value: 'site_client-d-example' }, { columnName: 'state', condition: 'neq', value: 'indexed' }],
      [{ columnName: 'site_id', condition: 'eq', value: 'site_client-d-example' }, { columnName: 'state', condition: 'eq', value: 'indexed' }],
    ]);
    // and the card from that read is the same as from every row: the page in Google is not among them, so it is not listed
    const c = card(ixOf({ pages: r.pages, pagesComplete: r.pagesComplete }))!;
    expect([...(c.subjects ?? [])].sort()).toEqual([...STILL_OUT].sort());
    expect(r.askGoogle.map((p) => p.url).sort()).toEqual(ASK.map(P).sort());
  });
  it('a failed read of the pages never breaks the recommendations: no page states, the rest as before', async () => {
    t.failAll = true;
    const r = (await indexingForRecs({ domain: DOMAIN }, Promise.resolve({ logs: [], ladders: [], indexRows: [] })))!;
    expect(r).toBeTruthy();
    expect(r.pages).toBeUndefined();
  });
  it('lookup: each page of the link with the one rule\'s answer, in the order asked', async () => {
    const out = await indexingLookup({ domain: DOMAIN }, ['/services/ai-app-development-companies', '/services/ai-app-development-companies-2', '/services/industries-hospitality', '/nowhere']);
    expect(out.items.map((v) => [v.path, v.status, v.label])).toEqual([
      ['/services/ai-app-development-companies', 'in_google', 'In Google search'],
      ['/services/ai-app-development-companies-2', 'moved', 'Redirects to /services/ai-app-development-companies'],
      ['/services/industries-hospitality', 'not_in_google', 'Google has not found it yet'],
      ['/nowhere', 'not_checked', 'Not checked by our daily check yet'],
    ]);
    expect(out.items[0].nextStep).toBe('In Google since 28 Nov. Nothing to do.');
  });
});
