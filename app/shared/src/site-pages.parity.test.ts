import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LRU } from './ladder-rules';
import { SP } from './site-pages';

// CR23 (2026-11-23, build section 202): ONE page action. The app's module (site-pages.generated.js, written by build_v4.py through
// site_pages_app.py) must be the engine's kit (n8n/seo-agent/v5/code/_site_pages.js) byte for byte and answer every case below exactly as the
// kit does. The kit is evaluated here straight from the engine folder (with the ladder rules and the fit gate it reads), so a kit change
// without a rebuild fails this suite. Needs the repo root (CI checks it out whole).

const here = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(here, '../../../n8n/seo-agent');
const read = (p: string) => readFileSync(join(ENGINE, p), 'utf8');
const KIT_SRC = read('v5/code/_site_pages.js').replace(/\n+$/, '');
const GENERATED = readFileSync(join(here, 'site-pages.generated.js'), 'utf8');
const KIT = new Function(read('v5/code/_fit_gate.js') + '\n' + read('v5/code/_ladder_rules.js') + '\n' + KIT_SRC + '\nreturn SP;')() as typeof SP;

// techand.ai on 2026-11-16 (exec 14919): the ladder's main page, its "-2" copy and our AI guide of 11-12 for the same search in the UAE
const T = 'https://www.techand.ai';
const X = `${T}/dynamics-365-crm-uae`;
const G = `${T}/insights/dynamics-365-crm-uae`;
const PAGES = [
  { url: X, title: 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&', http_status: 200, status_at: '2026-11-04T10:45:29Z' },
  { url: `${X}-2`, title: 'Dynamics 365 CRM Services UAE | Tech', http_status: 200, status_at: '2026-11-04T10:45:29Z' },
  { url: `${T}/whatwedo`, title: 'What We Do | Tech', http_status: 200 },
];
const LOGS = [{ keyword: 'crm service provider in uae', status: 'published', published_url: G, published_at: '2026-11-12T13:25:57.624Z', source: 'app', domain: 'techand.ai' }];
const LADDERS = [{ ladder_id: 'lad_mw0goinsniv1', keyword: 'crm service provider', rung: 4, page_no: 5, status: 'writing', target_url: X, page_exists: true }];
const CASES = [
  { keyword: 'crm service provider', market: 'United Arab Emirates', ladder_id: 'lad_mw0goinsniv1', ladder_rung: 4, ladder_target_url: X, existing_page_url: '' },
  { keyword: 'crm service provider', market: 'AE', ladder_id: 'lad_mw0goinsniv1', ladder_rung: 4, ladder_target_url: `${X}-2`, existing_page_url: '' },
  { keyword: 'crm service provider', market: 'AE', ladder_id: 'lad_mw0goinsniv1', ladder_rung: 4, ladder_target_url: X, existing_page_url: '', choice: 'new', home: T },
  { keyword: 'crm service provider', market: 'AE', existing_page_url: '' },
  { keyword: 'best crm software', market: 'AE', existing_page_url: '' },
  { keyword: 'crm service provider', market: 'AE', existing_page_url: `${T}/whatwedo` },
];

describe('the app runs the engine\'s site-pages kit', () => {
  it('site-pages.generated.js is _site_pages.js unchanged (rebuild with python3 build_v4.py when this fails)', () => {
    expect(GENERATED.includes(KIT_SRC)).toBe(true);
  });
  it('the same page action on the 14919 case and its controls', () => {
    for (const c of CASES) expect(SP.pageAction({ ...c, pages: PAGES, logs: LOGS, ladders: LADDERS })).toEqual(KIT.pageAction({ ...c, pages: PAGES, logs: LOGS, ladders: LADDERS }));
    const pa = SP.pageAction({ ...CASES[0], pages: PAGES, logs: LOGS, ladders: LADDERS });
    expect(pa.action).toBe('improve');
    expect(pa.existing_url).toBe(X);
    expect(pa.consolidate.map((c) => c.kind).sort()).toEqual(['copy', 'same_search']);
  });
  it('the same own pages, site pages and ownership answers', () => {
    expect(SP.ownPages(LOGS, LADDERS, { domain: 'techand.ai' })).toEqual(KIT.ownPages(LOGS, LADDERS, { domain: 'techand.ai' }));
    expect(SP.sitePages(PAGES, LOGS, LADDERS, { domain: 'techand.ai' })).toEqual(KIT.sitePages(PAGES, LOGS, LADDERS, { domain: 'techand.ai' }));
    const erp = [{ ladder_id: 'l', keyword: 'dynamics 365 erp system', rung: 4, status: 'published', target_url: `${T}/insights/erp`, page_exists: true }];
    for (const k of ['evergreen erp cloud dynamics 365', 'dynamics 365 erp system', 'best dynamics 365 erp system uae'])
      expect(SP.mayRefresh(`${T}/insights/erp`, k, { ladders: erp, logs: [], market: 'AE' })).toEqual(KIT.mayRefresh(`${T}/insights/erp`, k, { ladders: erp, logs: [], market: 'AE' }));
    expect(SP.mayRefresh(`${T}/insights/erp`, 'evergreen erp cloud dynamics 365', { ladders: erp, logs: [], market: 'AE' }).ok).toBe(false);
  });
  // CR23 fix round (PLAN ADDENDUM 3): the page kept is the one consolidation's answer. Unmeasured, the ladder's own live page is kept and the
  // client's move into it is followed; measured as on production, the guide Google shows is kept and the service page stays (CR23R11)
  it('ADDENDUM 3: on today\'s rows (row 50 published at the landed address, target_why naming the service page) the kept page is improved', () => {
    const Y = `${T}/crm-service-provider-uae`;
    const row50 = { ladder_id: 'lad_mw0goinsniv1', keyword: 'crm service provider', rung: 4, status: 'published', target_url: Y, page_exists: true, country: 'United Arab Emirates',
      target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2' };
    const logs = [...LOGS, { keyword: 'crm service provider', status: 'published', published_url: Y, published_at: '2026-11-18T10:29:59Z', ladder_id: 'lad_mw0goinsniv1', rung: 4 }];
    const pages = [...PAGES, { url: Y, title: 'CRM Service Provider in the UAE', http_status: 200 }];
    const input = { keyword: 'crm service provider', market: 'AE', ladder_id: 'lad_mw0goinsniv1', ladder_target_url: Y, ladder_row: row50, pages, logs, ladders: [row50] };
    const pa = SP.pageAction(input);
    expect(pa).toEqual(KIT.pageAction(input));
    expect(pa.existing_url).toBe(Y);
    expect(pa.consolidate.some((c) => c.from === X && c.to === Y && c.kind === 'improved_elsewhere')).toBe(true);
    expect(pa.consolidate.some((c) => c.from === G && c.to === Y && c.kind === 'same_search')).toBe(true);
    const measured = { ...input, pages: pages.map((p) => ({ ...p, impressions: p.url === X ? 707 : p.url === Y ? 0 : 0 })).concat([{ url: G, title: 'CRM Service Provider in UAE', http_status: 200, impressions: 484 } as never]) };
    const pm = SP.pageAction(measured);
    expect(pm).toEqual(KIT.pageAction(measured));
    expect(pm.existing_url).toBe(G);
    expect(pm.consolidate.some((c) => c.from === Y && c.to === G)).toBe(true);
    expect(SP.consolidation({ pages: measured.pages, logs, ladders: [row50], market: 'AE' })).toEqual(expect.objectContaining({ kept: [G] }));
    expect(SP.ownerOf(X, { ladders: [row50], settings: [{ ladder_id: 'lad_mw0goinsniv1', status: 'archived' }] })).toBeNull();
    expect(SP.mayRefresh(`${T}/crm-pk`, 'crm service provider', { ladders: [{ ...row50, target_url: `${T}/crm-pk`, target_why: '', country: 'Pakistan' }], market: 'AE' }).how).toBe('other_market');
  });
  it('one market-aware same search for the app and the engine (D2)', () => {
    expect(LRU.sameSearch('crm service provider', 'crm service provider in uae', 'AE')).toBe(true);
    expect(LRU.sameSearch('crm service provider', 'crm service provider in uae')).toBe(false);
    expect(LRU.sameSearch('crm service provider', 'crm service provider dubai', 'AE')).toBe(false);
  });
});
