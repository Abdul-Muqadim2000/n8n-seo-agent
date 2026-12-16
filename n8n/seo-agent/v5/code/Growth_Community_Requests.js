// Community threads (B45, launch gaps 2026-12-16, RESEARCH.md F): Reddit and Quora are among the most cited sources in AI answers (Google AI
// surfaces, Perplexity), so the threads where the business or its competitors are discussed are worth knowing. Read through search results
// pages only (the stack's own SearXNG, free), never through the Reddit API (it needs Reddit's approval and a commercial contract).
// Three queries a site a week at most: the brand on Reddit, one topic on Reddit, the same topic on Quora. The topic rotates with the week,
// so every topic of the site is covered over a month. Nothing is posted anywhere: the threads are listed as "Join the conversation".
const plans = $('Growth Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const out = [];
const enc = encodeURIComponent;
const week = Math.floor(Date.now() / (7 * 864e5));
const STOPW = /^(the|and|for|with|from|your|our|best|top|how|what|why|guide|services?|company|solutions?|in|of|to|a|an|near|me)$/i;
const SEARX = 'http://searxng:8080/search?format=json&time_range=year&q=';
const CAP = 3;   // queries a site a week
for (const p of plans) {
  const bn = String(p.business_name || '').trim();
  const distinctive = bn && (bn.split(/\s+/).length >= 2 || bn.length >= 8) && bn.toLowerCase() !== p.domain.split('.')[0];
  const brand = distinctive ? bn : p.domain;   // a short label such as "techand" matches other companies
  const topics = [...new Set((p.topics || []).map(x => String(x || '').trim().toLowerCase()).filter(x => x && x.split(/\s+/).some(w => !STOPW.test(w))))];
  const qs = [{ kind: 'brand', site: 'reddit', q: 'site:reddit.com "' + brand.replace(/"/g, '') + '"' }];
  if (topics.length) { const t = topics[week % topics.length]; qs.push({ kind: 'topic', site: 'reddit', topic: t, q: 'site:reddit.com ' + t }); qs.push({ kind: 'topic', site: 'quora', topic: t, q: 'site:quora.com ' + t }); }
  for (const x of qs.slice(0, CAP)) out.push({ json: { site_id: p.site_id, domain: p.domain, kind: x.kind, site: x.site, topic: x.topic || '', url: SEARX + enc(x.q), query: x.q } });
}
return out.length ? out : [{ json: { skip: true } }];
