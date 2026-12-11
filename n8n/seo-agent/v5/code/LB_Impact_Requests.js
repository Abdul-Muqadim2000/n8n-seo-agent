// R3-P4 (2026-12-11, item 9 + contract 12): the Search Console requests of this run, by page (free; the pattern of IX_Impact_Requests.js).
// Per website with a Search Console property: the last 28 complete days (the scorecard's impressions of linked pages), then the 28 days before and
// the 28 days from the day each new link was first seen (a link date already read in full is never asked again). At most 40 requests a run.
/*__LINK_KIT__*/
/*__LB_IMPACT__*/
const plans = $('LB Plan').all().map(i => i.json).filter(p => p && !p.nothing_to_do && p.site_id);
const rows = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && Object.keys(r).length && !r.error && !r.skip); } catch (e) { return []; } };
const siteRows = rows('Load Sites'), ledger = rows('Load Backlinks'), stored = rows('Load Link Impact');
const now = new Date();
const sites = plans.map(p => { const s = siteRows.find(x => x.site_id === p.site_id) || {}; const myLedger = ledger.filter(l => l.site_id === p.site_id);
  return { site_id: p.site_id, gsc_property: String(s.gsc_property || ''), ledger: myLedger, stored, farms: LK.footprints(myLedger, { domain: p.domain, brands: p.brand_names || [] }) }; });
const out = LBI.requests(sites, now);
return out.length ? out.map(j => ({ json: j })) : [{ json: { skip: true, reason: 'no Search Console property or no new link to read' } }];
