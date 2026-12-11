// Where new opportunities come from this week (free): journalist requests on Bluesky (#journorequest — public API, weekly; matched to the
// site's topics later), and monthly: resource / "useful links" pages on the site's topics (web search, plain phrases: our SearXNG's site:
// searches return nothing since its Brave / DuckDuckGo engines are rate-limited — probe 2026-10-10), best-effort searches for the brand on
// the listing platforms, and our own old URLs in the Wayback Machine (CDX; those that now 404 get a redirect suggestion).
// L5 (2026-10-13): and monthly, podcast shows on the site's topics from a free podcast directory (PC.searchUrl; the Podcast Index key
// cannot be used from a node yet — see v5/code/_podcast.js). Journalist digests (HARO / Source of Sources) are not read here: they
// arrive in the customer's own mailbox, so the web app reads them and writes the requests as `digest` prospects.
/*__LISTINGS__*/
/*__PODCAST__*/
const plans = $('LB Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const enc = encodeURIComponent; const out = [];
const add = (p, kind, url, extra = {}) => out.push({ json: { site_id: p ? p.site_id : '', kind, url, ...extra } });
add(null, 'press', 'https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=' + enc('#journorequest') + '&sort=latest&limit=100');
// R3-P2 (contract 9): a pitch for one prospect searches nothing new; the shared journalist-request read above stays (one free request, and the
// fetch node after this one needs an item), LB Assemble leaves its posts alone on such a run
for (const p of plans) {
  if (p.only) continue;
  // R3-P5 (item 7): the website's topic watch list (LB Plan press_topics: the link settings, else its services / topics and market), up to 4
  // searches; a short topic ("ai", "uae") is searched as it is (the old 4-letter floor dropped exactly the words a watch list holds)
  const watch = (Array.isArray(p.press_topics) && p.press_topics.length ? p.press_topics : p.topics).slice(0, 4);
  for (const t of watch) { const w = String(t).split(/\s+/).filter(x => x.length > 1).slice(0, 2).join(' '); if (w) add(p, 'press', 'https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=' + enc('journorequest ' + w) + '&sort=latest&limit=50', { topic: t }); }
  if (p.due.resources) for (const t of p.topics.slice(0, 2)) {
    add(p, 'resource_search', 'http://searxng:8080/search?format=json&q=' + enc('"' + t + '" "useful links"'), { topic: t });
    add(p, 'resource_search', 'http://searxng:8080/search?format=json&q=' + enc(t + (p.country && !t.includes(p.country.toLowerCase()) ? ' ' + p.country : '') + ' resources links'), { topic: t });
  }
  if (p.due.listings) { const kind = siteKind(p.profile.business_type, p.topics.join(' ')); for (const l of listingsFor(kind, p.country_iso, p.topics.join(' ') + ' ' + p.profile.business_type, '').filter(l => l.re && !l.list).slice(0, 8))
    add(p, 'listing_search', 'http://searxng:8080/search?format=json&q=' + enc('"' + p.brand + '" ' + l.name.split(/[\s(—/]/)[0]), { listing_id: l.id }); }
  if (p.due.podcasts) for (const t of p.topics.slice(0, 2)) add(p, 'podcast_search', PC.searchUrl(t, false), { topic: t });
  if (p.due.wayback) add(p, 'wayback', 'https://web.archive.org/cdx/search/cdx?url=' + enc(p.domain) + '&matchType=domain&output=json&fl=original,statuscode,timestamp&collapse=urlkey&filter=statuscode:200&limit=3000');
}
return out;
