// R3-P6 (item 8): one writer job per website with a tool search this month: the search, its monthly searches, the service it belongs to and
// the business. The writer drafts the page outline and ONE single-file calculator; every rate is a [bracketed] value the owner fills.
const plans = $('Assets Plan').all().map(i => i.json).filter(p => !p.nothing_to_do && p.tool && p.tool.pick);
const out = plans.map(p => ({ json: { site_id: p.site_id, domain: p.domain, brand: p.tool.brand || p.domain, business_type: p.tool.business_type || '', country: p.tool.country || '',
  keyword: p.tool.pick.keyword, volume: p.tool.pick.volume, service: p.tool.pick.service || '', intent: p.tool.pick.intent || '' } }));
return out.length ? out : [{ json: { skip: true } }];
