// Query Scope (Tracker) (rank protection fix-kit2, 2026-12-16, REVIEW_VERIFY M-1): which websites' Search Console rows the Rank Tracker reads.
// The drop rule takes Search Console's own figure for a search (RPT.gscOf / asOf); the app reads it from the newest 4000 seo_query_history rows
// of the website's domain (newest period first). The tracker read the newest 5000 rows of the WHOLE platform, so on a platform with more sites
// a website's rows fell outside them and the weekly report said "dropped" where the app said "Search Console disagrees". Now Load Query History
// (Tracker) runs once per item of this node: one item per website of the run (the start's domain / site_id; with neither, every website and
// every ladder's domain), each read filtered by `domain` with the app's own limit and order (RPT.DROP.g_rows_per_site, period_end DESC).
// The domain is the seo_sites row's own value (the Site Tracker writes it on every query row); a domain with no site row is read normalised.
const S = (v) => (v == null ? '' : String(v)).trim();
const normD = (x) => S(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '');
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}); } catch (e) { return []; } };
let start = {}; try { const j = $('Manual Run').first().json || {}; start = { ...j, ...((j && j.body && typeof j.body === 'object') ? j.body : {}) }; } catch (e) { start = {}; }
const sites = all('Load Sites (Tracker)').filter(r => r && !r.error && S(r.domain));
const own = (d) => { const n = normD(d); const r = sites.find(x => normD(x.domain) === n); return r ? S(r.domain) : n; };
const wantD = normD(start.domain), wantId = S(start.site_id);
let doms = [];
if (wantD) doms = [own(wantD)];
else if (wantId) { const r = sites.find(x => S(x.site_id) === wantId); doms = r ? [S(r.domain)] : []; }
else doms = [...sites.map(r => S(r.domain)), ...all('Load Ladders').filter(l => l && !l.error && S(l.domain)).map(l => own(l.domain))];
doms = [...new Set(doms.filter(Boolean))];
return (doms.length ? doms : ['']).map(d => ({ json: { domain: d } }));
