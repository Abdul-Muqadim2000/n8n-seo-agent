// Find the linking page for referrers known only by domain (v4.10): GA4 usually reports just the referring site (browsers send the origin),
// the Search Console "Top linking sites" table and the Common Crawl graph have no URLs. A `site:<referrer> "<your domain>"` web search through
// the stack's SearXNG finds the page (live 2026-10-08: GA4 said peppol.org; the search found peppol.org/members/full-members-list/, which the
// link check confirmed as a followed link). 6 per site on full runs, 3 on light runs.
// R2-E2 (round 2, 2026-12-11, URL-LESS ROWS): the search only asked for referrers a URL-less source reported THIS run, so a ledger row carried
// from an earlier week (no source this run) was never looked up again, whatever its value, and the order did not use what the row is worth.
// Now every row with no page address is a candidate, carried or not, from any source, EXCEPT junk: a farm / spam / automatic report page
// (its ledger label, the footprint tag, LK.isScraper / LK.isAutoReport) or an infrastructure host is never looked up (devaicon.com's 773 rows
// with no address are all labelled automatic report pages: none of them is asked). Highest value first (SEO value, visits, authority, Common
// Crawl rank); half the slots go to the most valuable, the other half rotate through the rest by week, so every candidate is asked within a
// few weeks even when the search keeps answering nothing for the top ones (its upstream engines often refuse). Free: our own SearXNG, never a
// paid lookup. A page found here is read by the link check the same run (*Verify Requests*, why `located`); until that reading finds the link
// on it the row stays `unverified` (*Parse Backlinks*: a located page without the link is no miss).
/*__LINK_KIT__*/
const merged = $('Link Merge').all().map(i => i.json).filter(m => !m.skip);
const JUNK = ['spam', 'scraper'];
const valueOf = (e) => { const pv = e.prev || {};
  return [Number(pv.seo_value) || 0, Math.max(Number(e.visits) || 0, Number(pv.visits) || 0), Math.max(Number(e.authority) || 0, Number(pv.authority) || 0), -(Number(e.cc_rank) || Number(pv.cc_rank) || 9e9)]; };
const byValue = (a, b) => { const x = valueOf(a), y = valueOf(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i]; return String(a.ref_domain).localeCompare(String(b.ref_domain)); };
const week = Math.floor(Date.now() / (7 * 864e5));
const out = [];
for (const m of merged) {
  const cap = m.mode === 'full' ? 6 : 3;
  const want = (m.entries || []).filter(e => { const pv = e.prev || {};
    if (e.kind !== 'web' || e.from_url || pv.from_url || (e.pages || []).some(x => x && x.url)) return false;
    if (JUNK.includes(String(pv.link_type || e.link_type || '')) || e.footprint || LK.isScraper(e.ref_domain) || LK.isAutoReport(e.ref_domain, pv) || LK.isInfra(e.ref_domain)) return false;
    return pv.status !== 'lost';
  }).sort(byValue);
  const top = Math.ceil(cap / 2), rest = want.slice(top);
  const off = rest.length ? (week * (cap - top)) % rest.length : 0;
  const pick = [...want.slice(0, top), ...rest.slice(off), ...rest.slice(0, off)].slice(0, cap);
  for (const e of pick) out.push({ json: { site_id: m.site_id, domain: m.domain, ref_domain: e.ref_domain, url: 'http://searxng:8080/search?format=json&q=' + encodeURIComponent('site:' + e.ref_domain + ' "' + m.domain + '"') } });
}
return out.length ? out : [{ json: { skip: true } }];
