// CR23 (2026-11-23): techand.ai's CRM ladder lad_mw0goinsniv1 as production held it, reduced to the columns the page plan reads.
// Rows of seo_ladders (ids 46-50), seo_content_log (ids 23, 26, 64, 68) and seo_pages, read on 2026-11-23 (client-reports-2026-11-23
// crm_ladder.jsonl, tech_log.jsonl, INV_3_engine.md section 0). `on1116()` is the state when the client pressed "Write now" on the main page
// (run 14918, 2026-11-16 12:19): row 50 still planned at /dynamics-365-crm-uae, our guide for "crm service provider in uae" live at
// /insights/dynamics-365-crm-uae since 11-12 (content log 64) but not in the page inventory yet (seo_pages got it on 11-19).
import type { ContentLogRow, LadderRow, SitePageRow } from '../tables';

export const T = 'https://www.techand.ai';
const base = { createdAt: '', updatedAt: '' };

export const lad = (o: Partial<LadderRow> & { id: number }): LadderRow =>
  ({
    ...base, ladder_id: 'lad_mw0goinsniv1', domain: 'techand.ai', head_keyword: 'crm service provider', keyword: '', rung: 2, page_no: 1, supporting: '',
    page_type: 'Guide', target_url: '', page_exists: false, status: 'planned', months: '', start_date: '2026-11-03', country: 'United Arab Emirates',
    location_code: 2784, language_code: 'en', email: '', callback_url: '', request_id: '', status_note: '', target_why: '', stage: '',
    ...o,
  }) as LadderRow;

export const log = (o: Partial<ContentLogRow> & { id: number }): ContentLogRow =>
  ({
    ...base, site_id: 'site_techand-ai', domain: 'techand.ai', keyword: '', source: 'app', page_type: 'Guide', existing_page_url: '', rung: 0, ladder_id: '',
    request_id: '', started_at: '', status: 'started', published_url: '', published_at: '', week: '',
    ...o,
  }) as ContentLogRow;

export const page = (url: string, title: string, http = 200, at = '2026-11-15T01:20:00Z'): SitePageRow =>
  ({ ...base, id: 0, site_id: 'site_techand-ai', url, title, h1: title, source: 'sitemap', lastmod: '', queries_json: '[]', updated_at: at, http_status: http, status_at: at }) as SitePageRow;

export const ROW50_PLANNED = lad({
  id: 50, rung: 4, page_no: 5, keyword: 'crm service provider', page_type: 'Service Page', stage: 'hire', status: 'planned', page_exists: true,
  target_url: `${T}/dynamics-365-crm-uae`,
  supporting: 'crm implementation partner uae, dynamics 365 crm partner dubai, crm service provider dubai, best crm for uae businesses, crm consultants uae',
  target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2',
});

export function ladders1116(): LadderRow[] {
  return [
    lad({ id: 46, rung: 2, page_no: 1, keyword: 'crm for customers', target_url: `${T}/insights/crm-for-customers`, page_exists: true, status: 'published', stage: 'solution' }),
    lad({ id: 47, rung: 2, page_no: 2, keyword: 'what is a crm company', target_url: `${T}/what-is-a-crm-company`, status: 'stopped', status_note: 'stopped: our check advised against this page (AVOID, score 22)', stage: 'info' }),
    lad({ id: 48, rung: 2, page_no: 3, keyword: 'best crm software for customer service', target_url: `${T}/best-crm-software-for-customer-service`, status: 'set_aside', stage: 'compare',
      status_note: 'a comparison of CRM software, not of CRM partners: not a search for this ladder; it is re-planned from keyword research' }),
    lad({ id: 49, rung: 2, page_no: 4, keyword: 'crm service module', page_type: 'Service Page', target_url: `${T}/crm-service-module`, status: 'set_aside', stage: 'solution' }),
    ROW50_PLANNED,
  ];
}

export function logs1116(): ContentLogRow[] {
  return [
    log({ id: 23, keyword: 'crm for customers', source: 'ladder', rung: 2, ladder_id: 'lad_mw0goinsniv1', started_at: '2026-11-03T09:34:13.805Z', status: 'published', published_url: `${T}/insights/crm-for-customers`, published_at: '2026-11-06T07:37:59.297Z' }),
    log({ id: 26, keyword: 'what is a crm company', started_at: '2026-11-10T15:24:02.947Z', status: 'failed' }),
    log({ id: 64, keyword: 'crm service provider in uae', started_at: '2026-11-12T10:00:08.087Z', status: 'published', published_url: `${T}/insights/dynamics-365-crm-uae`, published_at: '2026-11-12T13:25:57.624Z' }),
  ];
}

/** the page inventory on 2026-11-16: the service page, its live "-2" copy (not redirected), the CRM guide; the 11-12 guide not yet read */
export function pages1116(): SitePageRow[] {
  return [
    page(`${T}/dynamics-365-crm-uae`, 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&'),
    page(`${T}/dynamics-365-crm-uae-2`, 'Dynamics 365 CRM Services UAE | Tech'),
    page(`${T}/insights/crm-for-customers`, 'CRM for Customers | Tech&'),
    page(`${T}/`, 'Tech&'),
    page(`${T}/about`, 'About | Tech&'),
  ];
}

/** 2026-11-12 10:00 (run 13215): the same rows before our guide existed (row 64 not written yet) */
export function logs1112(): ContentLogRow[] {
  return logs1116().filter((l) => l.id !== 64);
}
