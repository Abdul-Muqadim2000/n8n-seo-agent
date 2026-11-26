import { describe, expect, it, vi } from 'vitest';
import type { ContentLogRow, LadderRow, SitePageRow } from '@seo/shared';

// CR23 (client report 2026-11-23, techand.ai "the CRM ladder is stuck"): when one search has two live pages, the merge step
// (`indexing:merge`) lists them at once with a plain why, in the right direction (PLAN D5 / D8 / D12), and the publish check knows the page
// a draft was written to improve. Rows as read on production on 2026-11-23 (INV_1 T1 / D1).

const t = vi.hoisted(() => ({ rows: {} as Record<string, Record<string, unknown>[]>, filters: [] as unknown[] }));
vi.hoisted(() => {
  process.env.N8N_BASE_URL = 'http://n8n.test';
  process.env.N8N_API_KEY = 'test-only';
  process.env.LOG_LEVEL = 'silent';
  process.env.SITE_TASK_JOBS = 'false';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.ADMIN_COST_SYNC = 'false';
  process.env.MAILBOX_KEY = 'b'.repeat(64);
});
vi.mock('../src/db', () => ({ db: {}, schema: new Proxy({}, { get: () => new Proxy({}, { get: (_t, k) => String(k) }) }) }));
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  const siteRows = vi.fn(async (table: string, _domain: string, q: { extra?: { columnName: string; value: unknown }[] } = {}) => {
    t.filters.push({ table, extra: q.extra ?? [] });
    return (t.rows[table] ?? []).filter((r) => (q.extra ?? []).every((f) => String(r[f.columnName]) === String(f.value)));
  });
  return { ...real, siteRows };
});

const { mergeReadingOf, mergeDoneOf } = await import('../src/services/siteTasks');
const { publishedDraftAddresses } = await import('../src/services/twoPages');
const { addressFields } = await import('../src/services/data');

const H = 'https://www.techand.ai';
const row = <T,>(r: Record<string, unknown>) => ({ id: 1, createdAt: '', updatedAt: '', ...r }) as unknown as T;
const L = { ladder_id: 'lad_mw0goinsniv1', domain: 'techand.ai', head_keyword: 'crm service provider', country: 'United Arab Emirates' };
const ROW50 = row<LadderRow>({
  ...L,
  id: 50,
  rung: 4,
  keyword: 'crm service provider',
  target_url: `${H}/crm-service-provider-uae`,
  page_exists: true,
  status: 'published',
  updatedAt: '2026-11-18T10:30:05.303Z',
  target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2',
});
const LADDERS = [
  row<LadderRow>({ ...L, id: 46, keyword: 'crm for customers', target_url: `${H}/insights/crm-for-customers`, page_exists: true, status: 'published', updatedAt: '2026-11-10T12:42:39.689Z', target_why: '' }),
  row<LadderRow>({ ...L, id: 48, keyword: 'best crm software for customer service', target_url: `${H}/best-crm-software-for-customer-service`, page_exists: false, status: 'set_aside', target_why: '' }),
  ROW50,
];
const LOGS = [
  row<ContentLogRow>({ id: 64, domain: 'techand.ai', keyword: 'crm service provider in uae', source: 'app', status: 'published', published_url: `${H}/insights/dynamics-365-crm-uae`, published_at: '2026-11-12T13:25:57.624Z', existing_page_url: '', request_id: '13215' }),
  row<ContentLogRow>({
    id: 68,
    domain: 'techand.ai',
    keyword: 'crm service provider',
    source: 'ladder',
    ladder_id: L.ladder_id,
    status: 'published',
    published_url: `${H}/crm-service-provider-uae`,
    published_at: '2026-11-18T10:29:59.434Z',
    existing_page_url: '',
    planned_slug: 'dynamics-365-crm-uae',
    request_id: '14918',
  }),
];
const PAGES = [
  row<SitePageRow>({ url: `${H}/dynamics-365-crm-uae`, title: 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&', http_status: 200, impressions: 707 }),
  row<SitePageRow>({ url: `${H}/dynamics-365-crm-uae-2`, title: 'Dynamics 365 CRM Services UAE | Tech&', http_status: 200, impressions: 25 }),
  row<SitePageRow>({ url: `${H}/crm-service-provider-uae`, title: 'CRM Service Provider in the UAE: How to Choose | Tech', http_status: 200, impressions: 0 }),
  row<SitePageRow>({ url: `${H}/insights/dynamics-365-crm-uae`, title: 'CRM Service Provider in UAE: How to Choose | Tech', http_status: 0, impressions: 484 }),
];
const path = (u: string) => u.replace(H, '');

describe('the merge step reads every pair of one search (CR23)', () => {
  it('ladder row 50 (planned to improve /dynamics-365-crm-uae, live at /crm-service-provider-uae): one rule decides, not the row alone (CR23 fix round, REVIEW_APP L1)', () => {
    // unmeasured, the ladder's own page is kept and the client's move is followed (K3); a "moved from" row is a move; a live page of another
    // ladder row is never redirected
    expect(mergeReadingOf({ logs: [], ladders: [ROW50], pages: [], market: 'AE' }).pairs.map((m) => [path(m.from), path(m.to), m.why])).toEqual([['/dynamics-365-crm-uae', '/crm-service-provider-uae', 'improved_elsewhere']]);
    expect(mergeReadingOf({ logs: [], ladders: [{ ...ROW50, target_why: `moved from ${H}/blog/crm: x` }], pages: [], market: 'AE' }).pairs.map((m) => [path(m.from), m.why])).toEqual([['/blog/crm', 'moved']]);
    expect(mergeReadingOf({ logs: [], ladders: [ROW50, row<LadderRow>({ ...L, keyword: 'dynamics 365 crm', target_url: `${H}/dynamics-365-crm-uae`, status: 'published' })], pages: [], market: 'AE' }).pairs).toEqual([]);
  });

  it('K4 (CR23 fix round): a pair our check found done stays done: a stale inventory reading never reopens or reverses it', () => {
    const D = 'https://devaicon.com';
    const logs = [row<ContentLogRow>({ keyword: 'application & software development', status: 'published', published_url: `${D}/services/capabilities-application-software-development`, published_at: '2026-11-11T09:47:59Z', existing_page_url: `${D}/capabilities/application-software-development` })];
    const pages = [row<SitePageRow>({ url: `${D}/capabilities/application-software-development`, http_status: 200, impressions: 1 }), row<SitePageRow>({ url: `${D}/services/capabilities-application-software-development`, http_status: 200, impressions: 0 })];
    // never reversed (the new page starts at 0 impressions: the client's move is followed), and once done it is no open pair at all
    expect(mergeReadingOf({ logs, ladders: [], pages, market: 'AE' }).pairs.map((p) => [p.from.replace(D, ''), p.to.replace(D, '')])).toEqual([['/capabilities/application-software-development', '/services/capabilities-application-software-development']]);
    const done = mergeDoneOf([{ taskKey: 'indexing:merge', lastCheck: { at: 'x', by: 'daily', ok: true, message: '', pairs: [{ from: `${D}/capabilities/application-software-development`, to: `${D}/services/capabilities-application-software-development`, done: true }, { from: `${D}/a`, to: `${D}/b`, done: false }] } }]);
    expect(done).toEqual([{ from: `${D}/capabilities/application-software-development`, to: `${D}/services/capabilities-application-software-development` }]);
    expect(mergeReadingOf({ logs, ladders: [], pages, market: 'AE', done }).pairs).toEqual([]);
  });

  it("techand's reading: the ladder page with no impressions goes into the guide Google shows; the copy into the service page it copies", () => {
    const r = mergeReadingOf({ logs: LOGS, ladders: LADDERS, pages: PAGES, market: 'United Arab Emirates' });
    expect(r.pairs.map((p) => [path(p.from), path(p.to), p.why, p.keyword]).sort()).toEqual([
      ['/crm-service-provider-uae', '/insights/dynamics-365-crm-uae', 'same_search', 'crm service provider'],
      ['/dynamics-365-crm-uae-2', '/dynamics-365-crm-uae', 'copy', 'crm service provider'],
    ]);
  });

  it("devaicon.com: rung 53's text published at rung 52's -2 copy asks to redirect the copy, never rung 52's live page", () => {
    const D = 'https://devaicon.com';
    const r = mergeReadingOf({
      logs: [
        row<ContentLogRow>({ keyword: 'ai app development companies', status: 'published', published_url: `${D}/services/ai-app-development-companies`, published_at: '2026-11-06T09:00:00Z', existing_page_url: '' }),
        row<ContentLogRow>({ keyword: 'ai app development', status: 'published', published_url: `${D}/services/ai-app-development-companies-2`, published_at: '2026-11-23T08:38:00Z', existing_page_url: `${D}/services/ai-app-development-companies` }),
      ],
      ladders: [
        row<LadderRow>({ ladder_id: 'lad_mw28vc20jc4w', keyword: 'ai app development companies', target_url: `${D}/services/ai-app-development-companies`, status: 'published', target_why: '' }),
        row<LadderRow>({ ladder_id: 'lad_mw28vc20jc4w', keyword: 'ai app development', target_url: `${D}/services/ai-app-development-companies-2`, status: 'published', target_why: '' }),
      ],
      pages: [
        row<SitePageRow>({ url: `${D}/services/ai-app-development-companies`, title: 'AI App Development Companies in the UAE', http_status: 200, impressions: 9 }),
        row<SitePageRow>({ url: `${D}/services/ai-app-development-companies-2`, title: 'AI App Development UAE: Arabic & PDPL-Ready', http_status: 200 }),
      ],
      market: 'AE',
    });
    // K1: the copy goes into its original (never the original into the copy). CR26 U1 (INV_B #6): the copy holds text written for ANOTHER
    // search ("ai app development"), so it is not "improved" text to put on the original: the original keeps its own search and title
    expect(r.pairs.map((p) => [p.from.replace(D, ''), p.to.replace(D, ''), p.improved === true, p.otherText, p.keepSearch])).toEqual([['/services/ai-app-development-companies-2', '/services/ai-app-development-companies', false, 'ai app development', 'ai app development companies']]);
  });
});

describe('the publish check knows what the draft improves (PLAN D5)', () => {
  it('row 68 as it was on 11-16: improves_url /dynamics-365-crm-uae, read by the draft id from the content log and its ladder row', async () => {
    t.rows = {
      contentLog: [{ ...LOGS[1], status: 'written', published_url: '' }],
      ladders: [{ ...ROW50, status: 'written', target_url: `${H}/dynamics-365-crm-uae` }],
    };
    expect(await publishedDraftAddresses('techand.ai', '14918', 'crm service provider')).toEqual({ improves_url: `${H}/dynamics-365-crm-uae`, planned_slug: 'dynamics-365-crm-uae' });
    // a new ladder page: its planned address
    t.rows = {
      contentLog: [row({ keyword: 'crm service module', ladder_id: L.ladder_id, request_id: 'r9', status: 'written', existing_page_url: '' })],
      ladders: [row({ ...L, keyword: 'crm service module', target_url: `${H}/crm-service-module`, page_exists: false, status: 'written' })],
    };
    expect(await publishedDraftAddresses('techand.ai', 'r9', '')).toEqual({ planned_url: `${H}/crm-service-module` });
    expect(await publishedDraftAddresses('techand.ai', 'unknown', '')).toEqual({});
    expect(addressFields({ improvesUrl: '', plannedUrl: '', plannedSlug: '' })).toEqual({});
  });
});
