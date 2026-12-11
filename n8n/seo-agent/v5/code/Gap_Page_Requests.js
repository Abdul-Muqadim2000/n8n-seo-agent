// R3-P2 (backlinks upgrade round 3, 2026-12-11, item 5): the page on each gap site that links to a competitor. The gap call (Gap Requests)
// names the linking DOMAINS only, so a gap pitch had nothing to read but their homepage and the Link Builder refused it as "only their
// homepage". Here, on the runs where the gap was asked (quarterly, full runs, never free-only), the sites that link to 2+ competitors and not
// to us are looked up: one DataForSEO backlinks request per competitor, as few competitors as cover the sites (LBP.gapPagePlan), at most
// LBP.GAP_PAGE_CALLS requests and LBP.GAP_PAGE_DOMAINS sites, one page per site. Through the run ledger and the in-200 gate like every paid pull.
/*__LINK_KIT__*/
/*__LB_PITCH__*/
const API = 'https://api.dataforseo.com/v3/';
const plans = $('BL Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const all = (n) => { try { return $(n).all().map(i => i.json || {}); } catch (e) { return []; } };
const greqs = all('Gap Requests'), gresps = all('Run Gap Requests');
const ledger = all('Load Backlinks').filter(r => r && r.site_id);
const BIG = /(^|\.)(google|youtube|facebook|linkedin|wikipedia|amazon|apple|microsoft|reddit|quora|instagram|twitter|x|tiktok|medium|github|pinterest|blogspot|wordpress|tumblr)\.[a-z.]+$/i;
const out = [];
for (const p of plans) {
  const gi = greqs.findIndex(g => g.site_id === p.site_id && !g.skip); if (gi < 0) continue;
  const t = ((gresps[gi] || {}).tasks || [])[0] || {}; if (t.status_code !== 20000) continue;
  const comps = greqs[gi].competitors || [];
  const mine = ledger.filter(l => l.site_id === p.site_id);
  const linking = new Set(mine.filter(l => l.status !== 'lost').map(l => l.ref_domain));
  const farms = LK.footprints(mine, { domain: p.domain });   // a site our own link data shows is a farm is never paid for
  const junk = new Set(mine.filter(l => l.link_type === 'spam' || l.link_type === 'scraper').map(l => l.ref_domain));
  const gap = (((t.result || [])[0] || {}).items || []).map(it => { const vals = Object.entries(it.domain_intersection || {}); const f = (vals[0] || [])[1] || {};
    const raw = String(f.target || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');   // R3-10: the linking host itself (blog.example.com), for the page lookup's filter
    return { domain: LK.refKey(raw), hosts: raw ? [raw] : [], rank: Number(f.rank) || 0, spam: Number(f.backlinks_spam_score) || 0, links_to: vals.map(([k]) => comps[Number(k) - 1]).filter(Boolean) }; })
    .filter(g => g.domain && g.spam < 30 && !BIG.test(g.domain) && !LK.isInfra(g.domain) && !LK.isWire(g.domain) && !linking.has(g.domain) && !farms.has(g.domain) && !junk.has(g.domain) && !LK.sameSite(g.domain, p.domain) && LBP.gapKeep(g))
    .sort((a, b) => (b.links_to.length - a.links_to.length) || (b.rank - a.rank));
  for (const c of LBP.gapPagePlan(gap)) out.push({ json: { site_id: p.site_id, domain: p.domain, kind: 'gap_pages', competitor: c.competitor, domains: c.domains, endpoint: API + 'backlinks/backlinks/live', body: LBP.gapPageBody(c.competitor, c.domains, c.hosts) } });
}
return out.length ? out : [{ json: { skip: true } }];
