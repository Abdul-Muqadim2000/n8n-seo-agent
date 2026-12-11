// R3-P6 (item 8): the paid read of the free tool plan - who links to the pages that rank for the tool's search (DataForSEO Backlinks,
// dofollow, one link per site, 20 rows, at most 3 pages a website a month: about $0.06). Only for a plan whose search was found.
const plans = $('Assets Plan').all().map(i => i.json).filter(p => !p.nothing_to_do && p.tool && p.tool.pick);
const out = [];
for (const p of plans) for (const q of (p.tool.requests || []).slice(0, 3)) out.push({ json: q });
return out.length ? out : [{ json: { skip: true } }];
