// R3-P6: one start of SEO Agent - Link Assets per website this run covered (not for a free-only run). Only the fields it reads: never the
// cycle fields (the assets run has its own ledger row) and never a parent run id (this run settles its own money).
const plans = $('LB Plan').all().map(i => i.json).filter(p => p && !p.nothing_to_do && p.site_id && !p.free_only);
return plans.map(p => ({ json: { domain: p.domain, site_id: p.site_id, trigger: 'link_builder', request_id: 'lb-assets-' + String($execution.id) } }));
