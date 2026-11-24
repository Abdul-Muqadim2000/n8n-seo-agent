import { describe, expect, it } from 'vitest';
import type { LadderPage, LadderRow, ContentLogRow, SitePageRow } from './index';
import { ladderCandidates, ladderRungRow, ladderStatus, leftOutPages, leftOutText, newRungAddress, rungForStage, topicWords, waysForwardOf, type CandidateKi, type StatusPage } from './index';

// CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"): production ladder lad_mw0goinsniv1, rows 46-50 (public addresses).
const T = 'https://www.techand.ai';
const NOW = Date.parse('2026-11-23T10:00:00Z');
const row = (o: Partial<LadderRow>): LadderRow =>
  ({ ladder_id: 'lad_mw0goinsniv1', domain: 'techand.ai', head_keyword: 'crm service provider', supporting: '', page_type: 'Guide', months: '1-3', start_date: '2026-11-03T09:14:40.979Z', country: 'United Arab Emirates', chosen_by: 'client_typed', ...o }) as LadderRow;
const CRM_ROWS: LadderRow[] = [
  row({ rung: 2, page_no: 1, keyword: 'crm for customers', target_url: `${T}/insights/crm-for-customers`, page_exists: true, status: 'published' }),
  row({ rung: 2, page_no: 2, keyword: 'what is a crm company', target_url: `${T}/what-is-a-crm-company`, page_exists: false, status: 'stopped', status_note: 'stopped: our check advised against this page (AVOID, score 22) (checked 2026-11-10). Nothing was written; choose "Write it anyway" to write it.' }),
  row({ rung: 2, page_no: 3, keyword: 'best crm software for customer service', target_url: `${T}/best-crm-software-for-customer-service`, page_exists: false, status: 'set_aside', status_note: 'a comparison of CRM software, not of CRM partners: not a search for this ladder; it is re-planned from keyword research' }),
  row({ rung: 2, page_no: 4, keyword: 'crm service module', target_url: `${T}/crm-service-module`, page_exists: false, status: 'set_aside', status_note: 'a product feature search, not a step towards choosing a CRM partner: not a search for this ladder; it is re-planned from keyword research' }),
  row({ rung: 4, page_no: 5, keyword: 'crm service provider', page_type: 'Service Page', target_url: `${T}/crm-service-provider-uae`, page_exists: true, status: 'published' }),
];
const sp = (o: Partial<StatusPage> & Pick<StatusPage, 'state'>): StatusPage => ({ writtenAt: null, publishedAt: null, history: [], ...o });
const CRM_PAGES: StatusPage[] = [
  sp({ keyword: 'crm for customers', rung: 2, state: 'published', publishedAt: '2026-11-06T00:00:00Z' }),
  sp({ keyword: 'what is a crm company', rung: 2, state: 'stopped', reason: 'our check advised against this page (AVOID, score 22)' }),
  sp({ keyword: 'best crm software for customer service', rung: 2, state: 'set_aside', reason: 'a comparison of CRM software, not of CRM partners: not a search for this ladder' }),
  sp({ keyword: 'crm service module', rung: 2, state: 'set_aside', reason: 'a product feature search, not a step towards choosing a CRM partner: not a search for this ladder' }),
  sp({ keyword: 'crm service provider', rung: 4, state: 'published', publishedAt: '2026-11-18T10:30:16Z' }),
];
const weekly = (positions: number[]) => positions.map((position, i) => ({ position, checkedAt: new Date(NOW - (positions.length - 1 - i) * 7 * 864e5).toISOString() }));
const tell = /[—–‘’“”…]/;

describe('CR23-L: a ladder with no pages left', () => {
  it('the CRM ladder (2 live, 1 stopped, 2 set aside) is "no pages left", never "climbing", and says what was left out and why', () => {
    const s = ladderStatus({ pages: CRM_PAGES, headHistory: weekly([0, 0, 0]), siteWaiting: 0, maxWaiting: 3, now: NOW });
    expect(s.status).toBe('no_pages_left');
    expect(s.statusText).toBe(
      '2 of 5 pages live and nothing is left to write: 3 planned pages were left out ("what is a crm company": our check advised against it; "best crm software for customer service" and "crm service module": not the right searches for this ladder). The main keyword is not in the top 50 yet. Choose a way forward: add supporting pages, improve the main page, plan the ladder again, or stop here.',
    );
    expect(s.statusText).not.toMatch(tell);
  });

  it('every production shape reads right (INV_1 ladder overview): all pages live is "All N pages live", never "no pages left"', () => {
    // ERP: 3 published + 1 merged; GCC: 2 published; agentic: 4 published
    const erp = ladderStatus({ pages: [sp({ state: 'published' }), sp({ state: 'published' }), sp({ state: 'merged' }), sp({ state: 'published', rung: 4 })], headHistory: weekly([12]), siteWaiting: 0, maxWaiting: 3, now: NOW });
    expect([erp.status, erp.statusText]).toEqual(['climbing', 'All 4 pages live; the main keyword is at #12. We check it every week; if no page moves up for 8 weeks, we say what to change.']);
    const gcc = ladderStatus({ pages: [sp({ state: 'published' }), sp({ state: 'published', rung: 4 })], headHistory: [], siteWaiting: 0, maxWaiting: 3, now: NOW });
    expect(gcc.status).toBe('climbing');
    expect(gcc.statusText).toMatch(/^All 2 pages live; the main keyword is not checked yet\./);
    expect(ladderStatus({ settingsStatus: 'archived', pages: CRM_PAGES, headHistory: [], siteWaiting: 0, maxWaiting: 3, now: NOW }).status).toBe('paused');
    // the main page published and every rung stopped / set aside: no pages left, 1 live
    const mainOnly = ladderStatus({ pages: [sp({ state: 'stopped', keyword: 'a' }), sp({ state: 'set_aside', keyword: 'b' }), sp({ state: 'published', rung: 4, keyword: 'h' })], headHistory: weekly([0]), siteWaiting: 0, maxWaiting: 3, now: NOW });
    expect(mainOnly.status).toBe('no_pages_left');
    expect(mainOnly.statusText).toMatch(/^1 of 3 pages live and nothing is left to write: 2 planned pages were left out \("a": our check advised against it; "b": not the right search for this ladder\)/);
    // nothing live, everything left out
    expect(ladderStatus({ pages: [sp({ state: 'failed', keyword: 'x' }), sp({ state: 'stopped', keyword: 'y', rung: 4 })], headHistory: [], siteWaiting: 0, maxWaiting: 3, now: NOW }).statusText).toMatch(/^None of the 2 pages is live and nothing is left to write: 2 planned pages were left out \("y": our check advised against it; "x": its writing stopped without a result\)/);
  });

  it('controls: a planned, gated, writing or waiting page keeps the ladder going; a won ladder is won', () => {
    for (const state of ['planned', 'gated', 'writing'] as const) expect(ladderStatus({ pages: [...CRM_PAGES.slice(0, 4), sp({ state, rung: 4, keyword: 'crm service provider' })], headHistory: [], siteWaiting: 0, maxWaiting: 3, now: NOW }).status).not.toBe('no_pages_left');
    expect(ladderStatus({ pages: CRM_PAGES, headHistory: weekly([3, 2, 1, 1]), siteWaiting: 0, maxWaiting: 3, now: NOW }).status).toBe('won');
  });

  it('left out: the kinds, the reasons and the sentence', () => {
    const list = leftOutPages(CRM_PAGES);
    expect(list.map((x) => x.kind)).toEqual(['stopped', 'set_aside', 'set_aside']);
    expect(leftOutText([{ keyword: 'a', kind: 'set_aside', reason: '' }])).toBe('1 planned page was left out ("a": not the right search for this ladder)');
    expect(leftOutText([])).toBe('');
  });
});

describe('CR23-L: ways forward', () => {
  const KI: CandidateKi[] = [
    { keyword: 'dynamics crm partner in uae', gate: 'pass', verdict: 'months', stage: 'hire', isHead: true, volume: 90, kd: 20, pageAction: 'refresh', pageUrl: `${T}/dynamics-365-crm-uae` },
    { keyword: 'microsoft dynamics crm implementation partner', gate: 'pass', verdict: 'go', stage: 'hire', isHead: true, volume: 50, kd: 15, pageAction: 'new', pageUrl: null },
    { keyword: 'microsoft dynamics crm vs erp', gate: 'pass', verdict: 'go', stage: 'compare', isHead: false, volume: 40, kd: 10, pageAction: 'new', pageUrl: null },
    { keyword: 'best crm software for customer service', gate: 'pass', verdict: 'go', stage: 'compare', isHead: true, volume: 300, kd: 30, pageAction: 'new', pageUrl: null },
    { keyword: 'erp software uae', gate: 'pass', verdict: 'go', stage: 'solution', isHead: true, volume: 500, kd: 40, pageAction: 'new', pageUrl: null },
    { keyword: 'crm jobs dubai', gate: 'fail', verdict: 'gated', stage: 'info', isHead: true, volume: 900, kd: 5, pageAction: 'none', pageUrl: null },
  ];
  const pages: SitePageRow[] = [
    { url: `${T}/dynamics-365-crm-uae`, title: 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&', http_status: 200 },
    { url: `${T}/dynamics-365-crm-uae-2`, title: 'Dynamics 365 CRM Services UAE | Tech', http_status: 200 },
  ] as SitePageRow[];
  const logs: ContentLogRow[] = [];
  const addr = (keyword: string, pageType: string, ki: CandidateKi | null) => newRungAddress({ domain: 'techand.ai', keyword, pageType, ladders: CRM_ROWS, logs, pages, ki });

  it('candidates: research first, on the ladder\'s topic, never a search the website already has (a left-out one included), never a refused one', () => {
    const r = ladderCandidates({ head: 'crm service provider', market: 'AE', taken: CRM_ROWS.map((x) => x.keyword), ki: KI, plan: [], fit: { own_domain: 'techand.ai' }, address: addr });
    expect(r.candidates.map((c) => c.keyword)).toEqual(['dynamics crm partner in uae', 'microsoft dynamics crm implementation partner', 'microsoft dynamics crm vs erp']);
    expect(r.candidates[0]).toMatchObject({ source: 'research', action: 'improve', url: `${T}/dynamics-365-crm-uae`, stage: 'hire' });
    expect(r.candidates[1]).toMatchObject({ action: 'new', url: `${T}/microsoft-dynamics-crm-implementation-partner` });
    expect(r.note).toMatch(/^From your keyword research/);
    expect(topicWords('crm service provider')).toEqual(['crm']);
  });

  it('no research: the ladder\'s own plan, else an honest note', () => {
    const plan = [{ keyword: 'crm implementation cost uae', volume: 30, kd: 12 }, { keyword: 'what is crm', volume: 900, kd: 50 }];
    const r = ladderCandidates({ head: 'crm service provider', taken: [], ki: [], plan, fit: {}, address: addr });
    expect(r.candidates.map((c) => [c.keyword, c.source])).toEqual([['crm implementation cost uae', 'plan']]);
    const none = ladderCandidates({ head: 'crm service provider', taken: [], ki: [], plan: [], fit: {}, address: addr });
    expect(none.candidates).toEqual([]);
    expect(none.note).toMatch(/No keyword research is on file/);
  });

  it('the address: a copy (-2) is never improved, its original is; a page another search holds is never taken; a 404 is not improved', () => {
    expect(addr('x', 'Guide', { keyword: 'x', gate: 'pass', verdict: 'go', stage: 'hire', isHead: true, volume: 1, kd: 1, pageAction: 'refresh', pageUrl: `${T}/dynamics-365-crm-uae-2` }).url).toBe(`${T}/dynamics-365-crm-uae`);
    const held = addr('crm help', 'Guide', { keyword: 'crm help', gate: 'pass', verdict: 'go', stage: 'solution', isHead: true, volume: 1, kd: 1, pageAction: 'refresh', pageUrl: `${T}/insights/crm-for-customers` });
    expect(held.exists).toBe(false);
    const gone = newRungAddress({ domain: 'techand.ai', keyword: 'crm audit', pageType: 'Guide', ladders: CRM_ROWS, logs, pages: [{ url: `${T}/crm-audit-page`, http_status: 404 } as SitePageRow], ki: { pageAction: 'refresh', pageUrl: `${T}/crm-audit-page` } });
    expect(gone.exists).toBe(false);
  });

  it('the add route\'s row: the rung and type of its stage, an address and why, the same search refused (a left-out one with its reason)', () => {
    const r = ladderRungRow({ site: { domain: 'techand.ai', country: 'United Arab Emirates' }, ladders: CRM_ROWS, logs, pages, ladderId: 'lad_mw0goinsniv1', keyword: 'microsoft dynamics crm implementation partner', market: 'AE', ki: KI[1], now: '2026-11-23T10:00:00Z' });
    expect('row' in r && r.row).toMatchObject({ rung: 3, page_type: 'Service Page', stage: 'hire', status: 'planned', page_no: 6, target_url: `${T}/microsoft-dynamics-crm-implementation-partner`, page_exists: false, head_keyword: 'crm service provider' });
    expect('row' in r && String(r.row.target_why)).toMatch(/^a page you do not have yet, at \/microsoft-dynamics-crm-implementation-partner/);
    const again = ladderRungRow({ site: { domain: 'techand.ai' }, ladders: CRM_ROWS, logs, pages, ladderId: 'lad_mw0goinsniv1', keyword: 'Best CRM software for customer service', now: '' });
    expect(again).toEqual({ code: 'duplicate_keyword', refused: '"best crm software for customer service" was left out of this ladder (not the right search for this ladder): choose another search.' });
    expect(ladderRungRow({ site: { domain: 'techand.ai' }, ladders: CRM_ROWS, logs, pages, ladderId: 'nope', keyword: 'x', now: '' })).toMatchObject({ code: 'not_found' });
    expect(rungForStage('compare')).toBe(3);
    expect(rungForStage('solution')).toBe(2);
    expect(rungForStage('info')).toBe(1);
  });

  it('the panel\'s data: improve the main page only when it was not changed in the last 4 weeks', () => {
    const lp = (o: Partial<LadderPage>): LadderPage => ({ keyword: 'crm service provider', rung: 4, pageNo: 5, pageType: 'Service Page', state: 'published', targetUrl: `${T}/crm-service-provider-uae`, publishedUrl: `${T}/crm-service-provider-uae`, position: 0, previousPosition: 0, bestPosition: null, history: [], writtenAt: null, publishedAt: '2026-11-18T10:30:16Z', runId: null, reportId: null, volume: null, kd: null, supporting: [], ...o });
    const ladder = { status: 'no_pages_left', head: 'crm service provider', country: 'United Arab Emirates', pages: [lp({}), lp({ keyword: 'what is a crm company', rung: 2, state: 'stopped', reason: 'our check advised against this page' })] };
    const recent = waysForwardOf({ ladder, candidates: { candidates: [], note: 'n' }, mainChangedAt: '2026-11-18T10:30:16Z', now: NOW })!;
    expect([recent.improveMain, recent.mainChangedAt]).toEqual([null, '2026-11-18T10:30:16Z']);
    expect(recent.leftOut).toEqual([{ keyword: 'what is a crm company', kind: 'stopped', reason: 'our check advised against this page' }]);
    expect(recent.replan).toEqual({ keyword: 'crm service provider', country: 'United Arab Emirates' });
    const old = waysForwardOf({ ladder, candidates: { candidates: [], note: 'n' }, mainChangedAt: '2026-09-01T00:00:00Z', now: NOW })!;
    expect(old.improveMain).toEqual({ keyword: 'crm service provider', url: `${T}/crm-service-provider-uae`, position: 0, pageType: 'Service Page' });
    expect(waysForwardOf({ ladder: { ...ladder, status: 'climbing' }, candidates: { candidates: [], note: '' }, now: NOW })).toBeNull();
  });
});
