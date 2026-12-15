// B3 (launch gaps 2026-12-16, competitor link intelligence; kit _comp_links.js): per site, the competitors' linking sites this run read
// (BL Requests kinds comp_links / comp_watch, through the in-200 retry gate), each with how it was likely won, the competitors it links to
// (the link gap's links_to merged in) and whether it links to us; the weekly alert lines for new ones; a summary for the report, the snapshot
// and the callback. Rows go to seo_competitor_links (Comp Link Rows -> Save Competitor Links). The money is counted by Parse Backlinks
// (every BL request) and settled in the run ledger like the other paid pulls.
/*__LINK_KIT__*/
/*__OUTREACH_KIT__*/
/*__COMP_LINKS__*/
const plans = $('BL Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const all = (n) => { try { return $(n).all().map(i => i.json || {}); } catch (e) { return []; } };
const reqs = all('BL Requests'), resps = all('Run BL Requests');
const parsed = all('Parse Backlinks');
const stored = all('Load Competitor Links').filter(r => r && r.site_id && r.ref_domain);
const ledger = all('Load Backlinks').filter(r => r && r.site_id);
const answer = (i) => { const r = resps[i] || {}; const t = ((r.tasks || [])[0]) || {};
  return { ok: t.status_code === 20000, items: (((t.result || [])[0] || {}).items) || [], error: t.status_code && t.status_code !== 20000 ? String(t.status_message || t.status_code) : (r.error ? String(r.error.message || r.error) : (t.status_code ? '' : 'no answer')) }; };
return plans.map(p => {
  const reads = []; reqs.forEach((r, i) => { if (r.site_id === p.site_id && (r.kind === 'comp_links' || r.kind === 'comp_watch')) reads.push({ kind: r.kind, competitor: r.competitor, ...answer(i) }); });
  const s = parsed.find(x => x.site_id === p.site_id) || {};
  // our own link data: a link farm (the footprint gate, D3) or a spam / scraper label never counts as "links to us", and is no lesson either
  const mine = ledger.filter(l => l.site_id === p.site_id); const farms = LK.footprints(mine, { domain: p.domain });
  const bad = (l) => l.link_type === 'spam' || l.link_type === 'scraper' || farms.has(l.ref_domain);
  const key = (d) => LK.refKey(String(d || '').toLowerCase());
  const junk = new Set([...mine.filter(bad).map(l => key(l.ref_domain)), ...[...farms.keys()].map(key)].filter(Boolean));
  const linking = new Set([...(s.refdomains || []).map(key), ...mine.filter(l => l.status !== 'lost' && !bad(l)).map(l => key(l.ref_domain))].filter(d => d && !junk.has(d)));
  const gap = (s.gap || []).map(g => ({ domain: g.domain, links_to: g.links_to || [] }));
  const B = CPL.build({ p, reads, stored: stored.filter(r => r.site_id === p.site_id), linking, gap, junk, now: p.checked_at });
  return { json: { site_id: p.site_id, domain: p.domain, mode: p.mode, asked: reads.length, rows: B.rows, alerts: B.alerts, summary: B.summary } };
});
