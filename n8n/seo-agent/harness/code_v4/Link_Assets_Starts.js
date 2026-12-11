// R3-P6: one start of SEO Agent - Link Assets per website this run covered (not for a free-only run). Only the fields it reads: never the
// cycle fields (the assets run has its own ledger row) and never a parent run id (this run settles its own money).
// R3-8 (review of round 3): never from a pitch on demand (`only`), and once per site and ISO week: LB Rows decides (la_start) and keeps the
// week in the site's seo_cache linkbld: row, so two runs in one week cannot both start (and pay for) the assets run.
const starts = new Set((() => { try { return $('LB Rows').all().map(i => i.json || {}).filter(r => r.la_start === true).map(r => r.site_id); } catch (e) { return []; } })());
const plans = $('LB Plan').all().map(i => i.json).filter(p => p && !p.nothing_to_do && p.site_id && !p.free_only && !p.only && starts.has(p.site_id));
return plans.map(p => ({ json: { domain: p.domain, site_id: p.site_id, trigger: 'link_builder', request_id: 'lb-assets-' + String($execution.id) } }));
