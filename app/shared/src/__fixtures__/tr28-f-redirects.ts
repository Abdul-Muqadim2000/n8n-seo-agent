// TR28-F H17 (tester report 2026-11-28): client D's production rows of 2026-11-28, anonymised (domain renamed). Index coverage row 112 (the
// original page, improved_to stored on 2026-11-23 before CR23 D12) and row 126 (the -2 copy), and the Pipeline's merge step pair.
import type { IndexPageRow } from '../tables';

export const D = 'client-d.example';
export const ORIG = `https://${D}/services/ai-app-development-companies`;
export const COPY = `https://${D}/services/ai-app-development-companies-2`;
export const MOVED_NOTE = `An improved version of this page went live at /services/ai-app-development-companies-2 on 2026-11-23, and this address still opens the old page, so the two compete for the same search. Redirect this address to /services/ai-app-development-companies-2 with a permanent (301) redirect, or put the improved text back on this address and remove /services/ai-app-development-companies-2, so Google treats them as one page. We check the redirect for you every day.`;
export const row112: Partial<IndexPageRow> = {
  site_id: 'site_client-d-example', domain: D, url: ORIG, lane: 'new', sources: 'sitemap,inventory,ours,search', in_sitemap: true,
  state: 'not_indexed', cause: 'crawled_not_indexed', action: 'site_fix', verdict: 'NEUTRAL', coverage: 'Crawled - currently not indexed',
  google_canonical: ORIG, last_crawl: '2026-11-18T12:08:01Z', inspect_at: '2026-11-27T01:18:47.089Z', fetch_at: '2026-11-27T10:15:56.903Z',
  http_status: 200, final_url: '', page_canonical: ORIG, words: 913, title: 'AI App Development Companies in the UAE | Client D',
  dropped_at: '2026-11-27T10:15:56.903Z', note: MOVED_NOTE, ask_google: true, improved_at: '2026-11-23T08:42:54.087Z', improved_to: COPY, priority: 5,
};
export const row126: Partial<IndexPageRow> = {
  site_id: 'site_client-d-example', domain: D, url: COPY, lane: 'new', in_sitemap: true, state: 'not_indexed', cause: 'wait_new', action: 'wait',
  coverage: 'URL is unknown to Google', http_status: 200, fetch_at: '2026-11-27T10:15:56.903Z', page_canonical: COPY, words: 1749,
  note: 'This page is new and Google has not crawled it yet, which is normal in the first weeks. We check it again on a schedule.',
};
export const mergePairD = { at: '2026-11-23T08:42:54.087Z', to: ORIG, why: 'copy' as const, from: COPY, keyword: 'ai app development companies', otherText: 'ai app development', keepSearch: 'ai app development companies' };

// H18 / M26: the rank check's stored results page of 2026-11-27 01:13 UTC (seo_rank_history, "ai app development companies", desktop):
// Google's redirect links give only the host, the title names the page (production: row 112's own title).
export const rankRow112 = {
  keyword: 'ai app development companies', checked_at: '2026-11-27T01:13:32.000Z', position: 10, url: '',
  snapshot_json: JSON.stringify({ at: '2026-11-27T01:13:32.000Z', device: 'desktop', results: 70, unavailable: false, error: '', features: ['ai_overview', 'local_pack'], own_hidden: true,
    top: [{ p: 1, u: 'https://competitor-1.example/', t: '7 Best Companies for AI-Powered Mobile App ...', x: 1 }, { p: 2, u: 'https://competitor-2.example/', t: 'Top 10 AI Development Companies in UAE', x: 1 },
      { p: 10, u: `https://${D}/`, t: 'AI App Development Companies in the UAE | Client D', x: 1 }] }),
};
