import { describe, expect, it } from 'vitest';
import { deriveSiteTasks, INDEXING_MERGE_KEY, indexImprovementsOf, indexMergePairs, indexMergeVerdict, mergeHasNewPairs, mergePayloadKeepingDone, type SiteTaskInputs } from './index';
import {
  draftAddressesOf,
  duplicateStepWords,
  ladderConsolidations,
  ladderRowOf,
  publishAddressWarning,
  sameSearchInMarket,
  searchDuplicatesOf,
  twoPagesFor,
  twoPagesLines,
  withoutMarketWords,
} from './search-duplicates';
import { guideById } from './guides';

// CR23 (client report 2026-11-23, techand.ai): the production rows as read on 2026-11-23 (seo_content_log 23 / 64 / 68, seo_ladders 46-50 of
// lad_mw0goinsniv1, seo_pages 152 / 216 / 261 / 266 / 267 with their 28-day impressions, INV_1 T1). Four live pages answer "crm service
// provider": the service page the ladder's main page was planned to improve, its "-2" copy, our guide of 11-12 (484 impressions at position
// 16, quoted by AI answers) and our ladder main page of 11-18 (no impressions). Nothing said so.
const H = 'https://www.techand.ai';
const LOGS = [
  { id: 23, keyword: 'crm for customers', source: 'ladder', ladder_id: 'lad_mw0goinsniv1', status: 'published', published_url: `${H}/insights/crm-for-customers`, published_at: '2026-11-06T07:37:59.297Z', existing_page_url: '' },
  { id: 26, keyword: 'what is a crm company', source: 'app', status: 'failed', published_url: '', published_at: '', existing_page_url: '' },
  { id: 64, keyword: 'crm service provider in uae', source: 'app', status: 'published', published_url: `${H}/insights/dynamics-365-crm-uae`, published_at: '2026-11-12T13:25:57.624Z', existing_page_url: '' },
  {
    id: 68,
    keyword: 'crm service provider',
    source: 'ladder',
    ladder_id: 'lad_mw0goinsniv1',
    status: 'published',
    published_url: `${H}/crm-service-provider-uae`,
    published_at: '2026-11-18T10:29:59.434Z',
    existing_page_url: '',
    planned_slug: 'dynamics-365-crm-uae',
  },
].map((r) => ({ ...r, domain: 'techand.ai' }));
const L = { ladder_id: 'lad_mw0goinsniv1', domain: 'techand.ai', head_keyword: 'crm service provider', country: 'United Arab Emirates' };
const LADDERS = [
  { ...L, id: 46, rung: 2, keyword: 'crm for customers', target_url: `${H}/insights/crm-for-customers`, page_exists: true, status: 'published', updatedAt: '2026-11-10T12:42:39.689Z', target_why: '' },
  { ...L, id: 47, rung: 2, keyword: 'what is a crm company', target_url: `${H}/what-is-a-crm-company`, page_exists: false, status: 'stopped', updatedAt: '2026-11-10T15:10:06.355Z', target_why: '' },
  { ...L, id: 48, rung: 2, keyword: 'best crm software for customer service', target_url: `${H}/best-crm-software-for-customer-service`, page_exists: false, status: 'set_aside', updatedAt: '2026-11-19T01:13:33.785Z', target_why: '' },
  { ...L, id: 49, rung: 2, keyword: 'crm service module', target_url: `${H}/crm-service-module`, page_exists: false, status: 'set_aside', updatedAt: '2026-11-19T01:13:33.834Z', target_why: '' },
  {
    ...L,
    id: 50,
    rung: 4,
    keyword: 'crm service provider',
    target_url: `${H}/crm-service-provider-uae`,
    page_exists: true,
    status: 'published',
    updatedAt: '2026-11-18T10:30:05.303Z',
    target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2',
  },
];
const PAGES = [
  { id: 152, url: `${H}/dynamics-365-crm-uae`, title: 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&', http_status: 200, impressions: 707 },
  { id: 216, url: `${H}/dynamics-365-crm-uae-2`, title: 'Dynamics 365 CRM Services UAE | Tech&', http_status: 200, impressions: 25 },
  { id: 261, url: `${H}/insights/crm-for-customers`, title: 'CRM for Customers: How to Choose One in the UAE | Tech&', http_status: 200, impressions: 13 },
  { id: 266, url: `${H}/crm-service-provider-uae`, title: 'CRM Service Provider in the UAE: How to Choose | Tech', http_status: 200, impressions: 0 },
  { id: 267, url: `${H}/insights/dynamics-365-crm-uae`, title: 'CRM Service Provider in UAE: How to Choose | Tech', http_status: 0, impressions: 484 },
  { id: 300, url: `${H}/about`, title: 'About | Tech&', http_status: 200, impressions: 3 },
];
/** the same inventory before the weekly read measured the pages (no impressions on any row) */
const PAGES_UNMEASURED = PAGES.map(({ impressions: _i, ...p }) => p);
const path = (u: string) => u.replace(H, '').replace('https://devaicon.com', '');

describe('the same search on a website of one market (PLAN D2)', () => {
  it("drops the words naming the market's own country, keeps cities and other countries", () => {
    expect(sameSearchInMarket('crm service provider', 'crm service provider in uae', 'AE')).toBe(true);
    expect(sameSearchInMarket('crm service provider', 'crm service provider in the united arab emirates', 'United Arab Emirates')).toBe(true);
    expect(sameSearchInMarket('crm service provider', 'crm service provider uae', 'AE')).toBe(true);
    expect(sameSearchInMarket('crm service provider', 'crm service provider dubai', 'AE')).toBe(false);
    expect(sameSearchInMarket('crm service provider', 'crm service provider in saudi arabia', 'AE')).toBe(false);
    expect(sameSearchInMarket('erp dubai', 'erp abu dhabi', 'AE')).toBe(false);
    // a website in the United Kingdom keeps "uae" as a word, and no market is the engine's word rule
    expect(sameSearchInMarket('crm service provider', 'crm service provider uae', 'GB')).toBe(false);
    expect(sameSearchInMarket('crm service provider', 'crm service provider in uae', '')).toBe(false);
    expect(withoutMarketWords('uae', 'AE')).toBe('uae');
  });
});

describe('two pages for one search: techand.ai on 2026-11-23 (CR23 T1, D12)', () => {
  const pairs = searchDuplicatesOf({ logs: LOGS, ladders: LADDERS, pages: PAGES, market: 'United Arab Emirates' });
  const byFrom = Object.fromEntries(pairs.map((p) => [path(p.from), p]));

  it('our two pages of one search: the guide Google shows is kept, the ladder page with no impressions is redirected into it; the copy goes to the page it copies', () => {
    expect(pairs.map((p) => [path(p.from), path(p.to), p.why]).sort()).toEqual([
      ['/crm-service-provider-uae', '/insights/dynamics-365-crm-uae', 'same_search'],
      ['/dynamics-365-crm-uae-2', '/dynamics-365-crm-uae', 'copy'],
    ]);
    expect(byFrom['/crm-service-provider-uae'].keyword).toBe('crm service provider');
    // the client's service page is never redirected into a page with no impressions (it stays the service page)
    expect(pairs.some((p) => path(p.from) === '/dynamics-365-crm-uae')).toBe(false);
    // other pages of the website and of the ladder are left alone
    expect(pairs.some((p) => /crm-for-customers|about/.test(p.from))).toBe(false);
  });

  it("today's rule saw none of them (the content log carried no existing_page_url and row 50 no \"moved from\")", () => {
    expect(indexMergePairs(indexImprovementsOf(LOGS))).toEqual([]);
  });

  it('before the pages were measured: the ladder owns the search, the planned improvement and the copy follow the chain', () => {
    const ps = searchDuplicatesOf({ logs: LOGS, ladders: LADDERS, pages: PAGES_UNMEASURED, market: 'AE' });
    expect(ps.map((p) => [path(p.from), path(p.to), p.why]).sort()).toEqual([
      ['/dynamics-365-crm-uae', '/crm-service-provider-uae', 'improved_elsewhere'],
      ['/dynamics-365-crm-uae-2', '/crm-service-provider-uae', 'copy'],
      ['/insights/dynamics-365-crm-uae', '/crm-service-provider-uae', 'same_search'],
    ]);
    expect(ps.find((p) => p.why === 'copy')?.also).toEqual([`${H}/dynamics-365-crm-uae`]);
  });

  it('is caught from row 50 alone, from row 68 alone, and from the two guides alone (each source on its own)', () => {
    expect(ladderConsolidations(LADDERS).map((p) => [path(p.from), path(p.to), p.why])).toEqual([['/dynamics-365-crm-uae', '/crm-service-provider-uae', 'improved_elsewhere']]);
    const onlyLog = searchDuplicatesOf({ logs: [LOGS[3]], ladders: [], pages: PAGES_UNMEASURED, market: 'AE' });
    expect(onlyLog.find((p) => path(p.from) === '/dynamics-365-crm-uae')).toMatchObject({ why: 'improved_elsewhere' });
    // CR23 fix round (PLAN ADDENDUM 3 K3, REVIEW_APP H3): measured, the client's move is followed all the same (a new page starts at 0
    // impressions by definition, so the impressions rule never turns an improvement round any more): /dynamics-365-crm-uae -> the new address
    const measured = searchDuplicatesOf({ logs: [LOGS[3]], ladders: [], pages: PAGES, market: 'AE' });
    expect(measured.find((p) => path(p.from) === '/dynamics-365-crm-uae')).toMatchObject({ why: 'improved_elsewhere', to: `${H}/crm-service-provider-uae` });
    expect(measured.some((p) => p.reverse)).toBe(false);
    const guides = searchDuplicatesOf({ logs: [LOGS[2], { ...LOGS[3], planned_slug: '' }], ladders: [], pages: [], market: 'AE' });
    // neither measured nor a ladder page: the older page is kept
    expect(guides.map((p) => [path(p.from), path(p.to), p.why])).toEqual([['/crm-service-provider-uae', '/insights/dynamics-365-crm-uae', 'same_search']]);
  });

  it("reads the engine's structured fields first (consolidate_json, improves_url) and skips what is already a redirect or gone", () => {
    const structured = LADDERS.map((r) =>
      r.id === 50
        ? { ...r, target_why: '', improves_url: `${H}/dynamics-365-crm-uae`, moved_from: `${H}/dynamics-365-crm-uae`, consolidate_json: JSON.stringify([{ from: `${H}/dynamics-365-crm-uae-2`, to: `${H}/dynamics-365-crm-uae`, kind: 'copy', raised_at: '2026-11-24T00:00:00Z' }]) }
        : r,
    );
    const ps = searchDuplicatesOf({ logs: [], ladders: structured, pages: PAGES_UNMEASURED, market: 'AE' });
    expect(ps.find((p) => path(p.from) === '/dynamics-365-crm-uae-2')).toMatchObject({ why: 'copy', to: `${H}/crm-service-provider-uae`, also: [`${H}/dynamics-365-crm-uae`] });
    expect(ps.find((p) => path(p.from) === '/dynamics-365-crm-uae')).toMatchObject({ why: 'improved_elsewhere' });
    // the ladder page now answers a 301, read after our publish (the client redirected it; the kit's one liveness rule: a reading newer than our publish wins): nothing to ask about it any more
    const moved = searchDuplicatesOf({ logs: LOGS, ladders: LADDERS, pages: PAGES.map((p) => (p.id === 266 ? { ...p, http_status: 301, status_at: '2026-11-22T01:20:00Z' } : p)), market: 'AE' });
    expect(moved.map((p) => path(p.from))).not.toContain('/crm-service-provider-uae');
    expect(moved.map((p) => path(p.from))).toContain('/dynamics-365-crm-uae-2');
  });

  it("never asks to redirect the home page or the live page of another search's ladder row", () => {
    const home = searchDuplicatesOf({ logs: [], ladders: [{ ...LADDERS[4], target_why: 'your page / already answers this search, so it is improved' }], pages: [], market: 'AE' });
    expect(home).toEqual([]);
    const other = searchDuplicatesOf({ logs: [], ladders: [...LADDERS.slice(4), { ...LADDERS[0], keyword: 'dynamics 365 crm', target_url: `${H}/dynamics-365-crm-uae` }], pages: [], market: 'AE' });
    expect(other.map((p) => path(p.from))).not.toContain('/dynamics-365-crm-uae');
  });

  it('the step (indexing:merge) says it in plain words, with the guide for two pages of one search, and a 301 either way closes a pair', () => {
    const inputs: SiteTaskInputs = { domain: 'techand.ai', indexnow: null, access: null, reclaim: null, merges: { pairs } };
    const [t] = deriveSiteTasks(inputs, []).filter((x) => x.key === INDEXING_MERGE_KEY);
    expect(t).toMatchObject({ kind: 'index_merge', state: 'todo', title: 'Four of your pages answer "crm service provider"', guide: 'two-pages-one-search' });
    expect(t.detail).toContain('/crm-service-provider-uae and /insights/dynamics-365-crm-uae both answer "crm service provider".');
    expect(t.detail).toContain('/dynamics-365-crm-uae-2 is a copy of /dynamics-365-crm-uae.');
    expect(t.detail).not.toMatch(/[—–‘’“”…]|\.\.\./);
    expect(t.values.map((v) => [v.label, path(v.value)])).toContainEqual(['Redirect /crm-service-provider-uae to', '/insights/dynamics-365-crm-uae']);
    const g = guideById('two-pages-one-search');
    expect(g?.title).toBeTruthy();
    expect(JSON.stringify(g)).not.toMatch(/[—–‘’“”…]|\.\.\./);
    const p = byFrom['/crm-service-provider-uae'];
    expect(indexMergeVerdict(p, { status: 301, location: p.to }, { status: 200, finalUrl: p.to }, null).done).toBe(true);
    expect(indexMergeVerdict(p, { status: 200 }, null, { status: 301, location: p.from }).done).toBe(true);
    expect(indexMergeVerdict(p, { status: 200 }, null, { status: 200 }).done).toBe(false);
    // a copy whose original became the page kept elsewhere: redirecting it to the original counts too (`also`)
    const ps = searchDuplicatesOf({ logs: LOGS, ladders: LADDERS, pages: PAGES_UNMEASURED, market: 'AE' });
    const c = ps.find((x) => x.why === 'copy')!;
    expect(indexMergeVerdict(c, { status: 301, location: `${H}/dynamics-365-crm-uae` }, { status: 200, finalUrl: `${H}/dynamics-365-crm-uae` }, null).done).toBe(true);
    // a step stored before (pairs without their kind) keeps its old words; a new old address opens a done step again
    const [old] = deriveSiteTasks({ ...inputs, merges: { pairs: pairs.map(({ from, to, at }) => ({ from, to, at })) } }, []).filter((x) => x.key === INDEXING_MERGE_KEY);
    expect(old.title).toBe('Redirect your old pages to their improved versions');
    expect(mergeHasNewPairs({ pairs: pairs.slice(0, 1) }, { pairs })).toBe(true);
    expect(mergeHasNewPairs({ pairs }, { pairs: pairs.slice(0, 1) })).toBe(false);
    // devaicon.com's step of 2026-11-22 (four improvements checked done): a new reading keeps them beside the new pair, so the Content page
    // still says "Moved" for them and the daily check keeps confirming them
    const D = 'https://devaicon.com';
    const olds = [{ from: `${D}/industries/bfsi`, to: `${D}/services/industries-bfsi`, at: '2026-11-04T12:27:05Z' }];
    const last = { at: '2026-11-22T18:12:00Z', ok: true, by: 'daily' as const, message: '', pairs: [{ from: olds[0].from, to: olds[0].to, done: true }] };
    const fresh = { pairs: [{ from: `${D}/services/x-2`, to: `${D}/services/x`, at: '2026-11-23T08:38:00Z', why: 'improved_elsewhere', keyword: 'x', reverse: true }] };
    expect(mergePayloadKeepingDone({ pairs: olds }, last, fresh)).toEqual({ pairs: [...fresh.pairs, ...olds] });
    expect(mergePayloadKeepingDone({ pairs: olds }, { ...last, pairs: [{ ...last.pairs[0], done: false }] }, fresh)).toEqual(fresh);
    // the words are about the pairs that carry their kind
    expect(duplicateStepWords([...fresh.pairs, ...olds] as never)?.title).toBe('Two of your pages answer "x"');
  });

  it('each page says what concerns it (ladder climb panel, Content page)', () => {
    expect(twoPagesLines(`${H}/crm-service-provider-uae`, pairs)).toEqual([
      '/insights/dynamics-365-crm-uae also answers "crm service provider". Redirect this page to /insights/dynamics-365-crm-uae with a permanent (301) redirect, after moving anything worth keeping into it.',
    ]);
    expect(twoPagesLines(`${H}/insights/dynamics-365-crm-uae`, pairs)).toEqual([
      '/crm-service-provider-uae also answers "crm service provider". Redirect it here with a permanent (301) redirect, after moving anything worth keeping into this page.',
    ]);
    expect(twoPagesLines(`${H}/dynamics-365-crm-uae`, pairs).join(' ')).toContain('/dynamics-365-crm-uae-2 is a copy of /dynamics-365-crm-uae');
    expect(twoPagesLines(`${H}/insights/crm-for-customers`, pairs)).toEqual([]);
    // through the step itself: the open pairs (our last check found none done yet), and nothing once a pair is one page again
    const inputs: SiteTaskInputs = { domain: 'techand.ai', indexnow: null, access: null, reclaim: null, merges: { pairs } };
    const tasks = deriveSiteTasks(inputs, []);
    expect(twoPagesFor(`${H}/crm-service-provider-uae/`, tasks)).toMatchObject({ taskKey: INDEXING_MERGE_KEY, guide: 'two-pages-one-search', lines: [expect.stringContaining('Redirect this page to /insights/dynamics-365-crm-uae')] });
    const checked = deriveSiteTasks(inputs, [
      {
        key: INDEXING_MERGE_KEY,
        kind: 'index_merge',
        payload: { pairs },
        lastCheck: { at: '2026-11-24T08:00:00Z', ok: false, by: 'daily', message: '', pairs: pairs.map((p) => ({ from: p.from, to: p.to, done: p.why === 'same_search' })) },
        doneAt: null,
        skippedAt: null,
        skippedBy: null,
        createdAt: '2026-11-23T00:00:00Z',
      },
    ]);
    expect(twoPagesFor(`${H}/crm-service-provider-uae`, checked)).toBeNull();
    expect(twoPagesFor(`${H}/dynamics-365-crm-uae`, checked)?.lines[0]).toContain('is a copy of');
  });

  it('two different searches stay two pages (no pair)', () => {
    expect(duplicateStepWords([])).toBeNull();
    const two = searchDuplicatesOf({
      logs: [
        { keyword: 'crm service provider dubai', status: 'published', published_url: `${H}/crm-dubai`, published_at: '2026-11-01T00:00:00Z' },
        { keyword: 'crm service provider', status: 'published', published_url: `${H}/crm`, published_at: '2026-11-02T00:00:00Z' },
      ],
      ladders: [],
      pages: [],
      market: 'AE',
    });
    expect(two).toEqual([]);
  });
});

// devaicon.com on 2026-11-23 (INV_1 D1 / D3 / D6): rung 53 ("ai app development") was written as an update of rung 52's live page and the
// client published it at that page's "-2" copy; the daily sync would have asked to redirect rung 52's live page INTO the copy.
describe('direction of a pair: devaicon.com (CR23 D1, D12)', () => {
  const D = 'https://devaicon.com';
  const DL = { ladder_id: 'lad_mw28vc20jc4w', domain: 'devaicon.com', head_keyword: 'agentic ai development in uae' };
  const ladders = [
    { ...DL, id: 51, keyword: 'ai development companies', target_url: `${D}/services/ai-development-companies`, page_exists: false, status: 'published', updatedAt: '2026-11-05T10:00:00Z', target_why: '' },
    { ...DL, id: 52, keyword: 'ai app development companies', target_url: `${D}/services/ai-app-development-companies`, page_exists: false, status: 'published', updatedAt: '2026-11-06T10:00:00Z', target_why: '' },
    {
      ...DL,
      id: 53,
      keyword: 'ai app development',
      target_url: `${D}/services/ai-app-development-companies-2`,
      page_exists: false,
      status: 'published',
      updatedAt: '2026-11-23T08:44:00Z',
      target_why: 'a page you do not have yet, at /services/ai-app-development: your service pages live under /services/...',
    },
  ];
  const logs = [
    { id: 59, keyword: 'ai app development companies', ladder_id: DL.ladder_id, status: 'published', published_url: `${D}/services/ai-app-development-companies`, published_at: '2026-11-06T09:00:00Z', existing_page_url: '' },
    {
      id: 73,
      keyword: 'ai app development',
      ladder_id: DL.ladder_id,
      status: 'published',
      published_url: `${D}/services/ai-app-development-companies-2`,
      published_at: '2026-11-23T08:38:00Z',
      existing_page_url: `${D}/services/ai-app-development-companies`,
      planned_slug: 'ai-app-development',
    },
    // D3: two buyer guides of ours whose searches differ in words (the words rule cannot tell; a results-page reading is D11, engine side)
    { id: 60, keyword: 'ai automation services', status: 'published', published_url: `${D}/insights/ai-automation-services-uae`, published_at: '2026-11-16T09:19:00Z', existing_page_url: '' },
    { id: 70, keyword: 'choose ai automation provider', status: 'published', published_url: `${D}/insights/choose-ai-automation-provider-uae`, published_at: '2026-11-18T14:27:00Z', existing_page_url: '' },
    // D6: improvements confirmed at a clean new address (all four redirected): the machinery that works stays as it is
    { id: 19, keyword: 'web development', status: 'published', published_url: `${D}/services/web-development`, published_at: '2026-11-11T10:00:00Z', existing_page_url: `${D}/web-development` },
  ];
  const pages = [
    { url: `${D}/services/ai-development-companies`, title: 'AI Development Companies in the UAE', http_status: 200, impressions: 4 },
    { url: `${D}/services/ai-app-development-companies`, title: 'AI App Development Companies in the UAE', http_status: 200, impressions: 9 },
    { url: `${D}/services/ai-app-development-companies-2`, title: 'AI App Development UAE: Arabic & PDPL-Ready', http_status: 200 },
    { url: `${D}/insights/ai-automation-services-uae`, title: "AI Automation Services in the UAE: A Buyer's Guide", http_status: 200 },
    { url: `${D}/insights/choose-ai-automation-provider-uae`, title: 'How to Choose an AI Automation Provider in the UAE', http_status: 200 },
    { url: `${D}/web-development`, title: 'Web development', http_status: 301 },
  ];

  it("the copy is redirected to rung 52's live page, never the live page into the copy", () => {
    const ps = searchDuplicatesOf({ logs, ladders, pages, market: 'AE' });
    expect(ps.map((p) => [path(p.from), path(p.to)])).toEqual([['/services/ai-app-development-companies-2', '/services/ai-app-development-companies']]);
    // K1 (CR23 fix round): the copy goes into its original
    // CR26 U1 (INV_B #6): the -2 holds text written for "ai app development", not for the original's own search: the pair carries other_text /
    // keep_search (not "improved"), and (U2, PLAN O3) the original keeps its own title; only the sections that fit its search move, then the
    // copy is redirected (was "holds its improved text. Put that text on this page")
    expect(ps[0]).toMatchObject({ why: 'copy', otherText: 'ai app development', keepSearch: 'ai app development companies' });
    expect(ps[0].improved).toBeUndefined();
    const line = twoPagesLines(`${D}/services/ai-app-development-companies`, ps)[0];
    expect(line).not.toContain('holds its improved text');
    expect(line).toContain('Keep this page and its own title for "ai app development companies"');
    expect(line).toContain('text written for "ai app development"');
    expect(ps.some((p) => /ai-automation/.test(p.from))).toBe(false);
  });

  it('the Index coverage improvement never says the live page moved into its copy (indexImprovementsOf guard)', () => {
    expect(indexImprovementsOf(logs).map((i) => i.url)).toEqual([`${D}/web-development`]);
  });
});

describe('"I published it": what the page improves and where it was planned (PLAN D5)', () => {
  it('row 68 before it was published (11-16): written to improve /dynamics-365-crm-uae, warned when sent at another address, never blocked', () => {
    const row50Then = { ...LADDERS[4], status: 'written', target_url: `${H}/dynamics-365-crm-uae` };
    const log = { ...LOGS[3], status: 'written', published_url: '' };
    expect(ladderRowOf(log, [...LADDERS.slice(0, 4), row50Then])).toBe(row50Then);
    const a = draftAddressesOf(log, row50Then);
    expect(a).toEqual({ improvesUrl: `${H}/dynamics-365-crm-uae`, plannedUrl: '', plannedSlug: 'dynamics-365-crm-uae' });
    // CR26 (PLAN O4): another address than the page it is a new version of needs one of two explicit choices (was a note saying "redirect
    // /dynamics-365-crm-uae to the new address", the direction CR23's consolidation forbids for a copy)
    const w = publishAddressWarning({ typed: `${H}/crm-service-provider-uae`, ...a, ladder: true, keyword: 'crm service provider' });
    expect(w).toMatchObject({ kind: 'improves', title: 'This page is a new version of /dynamics-365-crm-uae' });
    expect(w!.choices?.putOn.url).toBe(`${H}/dynamics-365-crm-uae`);
    expect(w!.choices?.separate.label).toBe('Keep it as a separate page');
    expect(w!.text).not.toMatch(/[—–‘’“”…]|\.\.\./);
    expect(publishAddressWarning({ typed: 'https://techand.ai/dynamics-365-crm-uae/', ...a })).toBeNull();
    // row 50 as it is today (published elsewhere) still names the page it was meant to improve
    expect(draftAddressesOf(LOGS[3], LADDERS[4]).improvesUrl).toBe(`${H}/dynamics-365-crm-uae`);
  });

  it('a new page: the planned address, or the planned slug in any folder', () => {
    const lad = { ...LADDERS[2], status: 'written' };
    const a = draftAddressesOf({ keyword: lad.keyword, ladder_id: lad.ladder_id, existing_page_url: '', planned_slug: 'best-crm-software-for-customer-service' }, lad);
    expect(a.plannedUrl).toBe(`${H}/best-crm-software-for-customer-service`);
    expect(publishAddressWarning({ typed: `${H}/blog/crm-service-software`, ...a, ladder: true })).toMatchObject({ kind: 'planned', title: 'This page was planned at /best-crm-software-for-customer-service' });
    expect(publishAddressWarning({ typed: `${H}/best-crm-software-for-customer-service`, ...a })).toBeNull();
    const slugOnly = draftAddressesOf({ keyword: 'cloud vs on-premise erp', existing_page_url: '', planned_slug: 'cloud-vs-on-premise-erp-uae' }, null);
    expect(publishAddressWarning({ typed: `${H}/insights/cloud-vs-on-premise-erp-uae`, ...slugOnly })).toBeNull();
    expect(publishAddressWarning({ typed: `${H}/insights/cloud-erp`, ...slugOnly })?.kind).toBe('planned');
    expect(publishAddressWarning({ typed: 'not a url', ...a })).toBeNull();
  });
});
