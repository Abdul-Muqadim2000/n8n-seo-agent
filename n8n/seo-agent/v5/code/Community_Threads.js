// Community threads for AI visibility and link building (B45, launch gaps 2026-12-16): the Reddit and Quora threads (from search results
// pages, never the Reddit API) that name the business or a competitor, or that ask for a recommendation on one of the site's topics.
// New ones are marked; earlier ones are kept for 45 days (a thread stays a place to join). Each is a "Join the conversation" item:
// answer as yourself, say you work for the business, add a link only when it truly answers the question. Nothing is posted for anyone.
const plans = $('Growth Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
let reqs = [], res = []; try { reqs = $('Community Requests').all().map(i => i.json).filter(r => r && !r.skip); res = $('Fetch Community Threads').all().map(i => i.json); } catch (e) {}
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (t) => new RegExp('(^|[^a-z0-9])' + esc(String(t).toLowerCase()).replace(/\s+/g, '\\s+') + '($|[^a-z0-9])', 'i');
const dec = (s) => String(s || '').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;|&rsquo;/gi, "'").replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const host = (u) => { const m = String(u || '').match(/^https?:\/\/([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };
const SITES = [['reddit', /(^|\.)reddit\.com$/], ['quora', /(^|\.)quora\.com$/]];
// B45 review (B-5): the title itself asks for a recommendation (a recommendation word); a bare question mark ("What is e-invoicing?") is not one
const ASKS = /\b(best|top \d+|recommend\w*|alternatives?( to)?|vs\.?|versus|which|any(one)? (know|use|tried)|looking for|suggest\w*|experience with|worth it)\b/i;
// B45 review (B-6): one key per thread whatever form the search returned (http / https, www. / old. / np. / m. / new. reddit hosts, with or without
// the slug, a query string, a fragment, a trailing slash): Reddit by its comments id, Quora by its path; the stored address is the clean form
const threadKey = (u) => { const m = String(u || '').match(/^(?:https?:)?\/\/([^\/?#]+)([^?#]*)/i); if (!m) return String(u || '').toLowerCase();
  const h = m[1].toLowerCase().replace(/:\d+$/, '').replace(/^(www|old|new|np|m|i|amp)\./, ''); const path = m[2].replace(/\/+$/, '');
  const rc = /(^|\.)reddit\.com$/.test(h) && path.match(/\/comments\/([a-z0-9]+)/i); if (rc) return 'reddit:' + rc[1].toLowerCase();
  return h + path.toLowerCase(); };
const cleanUrl = (u) => { const m = String(u || '').match(/^(?:https?:)?\/\/([^\/?#]+)([^?#]*)/i); if (!m) return String(u || '').replace(/[?#].*$/, '');
  let h = m[1].toLowerCase().replace(/:\d+$/, ''); if (/(^|\.)reddit\.com$/.test(h)) h = 'www.reddit.com'; else if (/(^|\.)quora\.com$/.test(h) && !/^[a-z]{2}\.quora\.com$/.test(h)) h = 'www.quora.com';
  return 'https://' + h + (m[2] || '/'); };
const body = (r) => { if (!r) return {}; if (Array.isArray(r.results)) return r; const b = r.body ?? r.data; if (b && typeof b === 'object') return b; try { return JSON.parse(String(b || '{}')); } catch (e) { return {}; } };   // the HTTP node hands back the parsed answer as the item itself
const keepDays = 45, now = Date.now();
const out = [];
for (const p of plans) {
  const checked = p.checked_at || new Date().toISOString();
  const bn = String(p.business_name || '').trim();
  const names = [p.domain, ...(bn && (bn.split(/\s+/).length >= 2 || bn.length >= 8) ? [bn] : []), ...(p.brand_names || []).filter(b => /[\s.]/.test(String(b)) || String(b).length >= 8)];
  const ourRes = [...new Set(names.map(x => String(x).toLowerCase()))].map(wordRe);
  const rivals = (p.competitors || []).map(c => String(c || '').toLowerCase().replace(/^www\./, '')).filter(Boolean).map(c => ({ c, re: [wordRe(c), ...(c.split('.')[0].length >= 6 ? [wordRe(c.split('.')[0])] : [])] }));
  const stored = (p.previous_community || []).filter(x => x && x.url && (now - new Date(x.last_seen || x.first_seen || 0).getTime()) / 864e5 <= keepDays);
  const known = new Map(stored.map(x => [threadKey(x.url), x]));
  const found = new Map(); let asked = 0, answered = 0, failed = 0;
  reqs.forEach((q, i) => { if (q.site_id !== p.site_id) return; asked++; const r = res[i]; const j = body(r);
    if (!r || r.error || !Array.isArray(j.results)) { failed++; return; } answered++;
    for (const x of j.results.slice(0, 20)) {
      const h = host(x.url); const kind = (SITES.find(([, re]) => re.test(h)) || [])[0]; if (!kind) continue;
      const url = cleanUrl(x.url); const key = threadKey(url);
      if (kind === 'reddit' && !/\/comments\//.test(url)) continue;   // a thread, not a subreddit's front page
      const title = dec(x.title).slice(0, 160), snippet = dec(x.content).slice(0, 240), text = (title + ' ' + snippet).toLowerCase();
      const namesUs = ourRes.some(re => re.test(text)); const rv = rivals.filter(r2 => r2.re.some(re => re.test(text))).map(r2 => r2.c);
      const asks = q.kind === 'topic' && ASKS.test(title);
      if (!namesUs && !rv.length && !asks) continue;   // not about us, not about a competitor, not asking for a recommendation
      const why = namesUs ? 'names you' : rv.length ? 'names ' + rv.slice(0, 2).join(', ') : 'asks for a recommendation';
      const prev = found.get(key) || known.get(key);
      found.set(key, { url, title, snippet, site: kind, host: h, topic: q.topic || (prev && prev.topic) || '', names_us: namesUs || !!(prev && prev.names_us), competitors_named: [...new Set([...(prev ? prev.competitors_named || [] : []), ...rv])].slice(0, 4), why: namesUs ? 'names you' : (prev && prev.why) || why,
        first_seen: prev ? prev.first_seen : checked, last_seen: checked, is_new: !known.has(key),
        action: namesUs ? 'Read how people talk about ' + (bn || p.domain) + ' here. If something is wrong or missing, answer as yourself, say you work for the business, and keep it factual.'
          : 'Join the conversation only if you can add real help: answer the question as yourself, say you work for ' + (bn || p.domain) + ', and add a link only if it truly answers it. Do not post a sales message.' } ); } });
  // threads kept from earlier weeks stay on the list (not new any more); the newest first, at most 20
  for (const x of stored) if (!found.has(threadKey(x.url))) found.set(threadKey(x.url), { ...x, is_new: false });
  const community = [...found.values()].sort((a, b) => (b.is_new - a.is_new) || (b.names_us - a.names_us) || String(b.last_seen).localeCompare(String(a.last_seen))).slice(0, 20);
  out.push({ json: { site_id: p.site_id, domain: p.domain, community, community_new: community.filter(x => x.is_new).length,
    community_basis: { asked, answered, failed, unavailable: asked > 0 && answered === 0, note: 'Read from search results pages (no Reddit API); at most 3 searches a site a week; nothing is posted.' } } });
}
return out.length ? out : [{ json: { skip: true } }];
