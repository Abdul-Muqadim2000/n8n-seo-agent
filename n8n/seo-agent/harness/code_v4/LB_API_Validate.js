// Link Builder on demand (POST /webhook/seo-link-builder, header X-API-Key; the web app's "Find opportunities now"): { domain | site_id,
// free_only?, callback_url?, request_id?, only? } — answered at once (accepted), the run starts as its own execution through Manual Run.
// R3-P2 (contract 9, PITCH ON DEMAND): `only = { prospect_domain, type, page_url?, target_url? }` asks for ONE prospect read, qualified and drafted
// (the app's "Make a pitch"); the draft lands in the review queue, nothing is sent.
// ---- LBP: pitch on demand, unlinked mentions and the backlink gap (round 3 of the backlinks upgrade, 2026-12-11, package R3-P2) ----
// Inlined (marker LB_PITCH in a block comment, build_monitors.py) into the Link Builder (LB API Validate, LB Plan, LB Page Requests,
// LB Assemble) and the Backlink Monitor (BL Plan, Source Requests, Verify Links, Gap Page Requests, Parse Backlinks), after LK / OK where
// those nodes have them. Never in the main workflow (round-2 contract 5): the shared kits are wrapped here, not edited.
//  1. contract 9 PITCH ON DEMAND: `trigger.only = { prospect_domain, type, page_url, target_url }` asks the Link Builder to read, qualify and
//     draft ONE prospect (a person pressed "Make a pitch"); the result lands in the review queue, nothing is sent.
//  2. item 3 unlinked mentions: the owner's own name (the business profile's author when it is a person's name of 2+ words) is searched with
//     the brand and a topic; job boards, spam and farms leave the mention list itself; the pitch asks for OUR page the mention is about.
//  3. item 5 backlink gap: a site counts only when it links to 2+ tracked competitors and not to us; the page that links to a competitor is
//     looked up (one capped paid call per competitor, quarterly) so the pitch is never refused as "only their homepage".
const LBP = (() => {
  const low = (x) => String(x || '').toLowerCase().trim();
  const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
  const TYPE = /^[a-z][a-z_]{1,23}$/;
  const http = (u) => /^https?:\/\/[^\s"<>]+$/i.test(String(u || '').trim()) ? String(u).trim().slice(0, 500) : '';
  const normD = (x) => low(x).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/\.$/, '');
  // ---- 1. contract 9: the one prospect a person asked a pitch for (null when the run is a normal one) ----
  function onlyOf(t) {
    let o = t && t.only; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = null; } }
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const prospect_domain = normD(o.prospect_domain || o.prospectDomain); const type = low(o.type);
    if (!DOMAIN.test(prospect_domain) || !TYPE.test(type)) return null;
    return { prospect_domain, type, page_url: http(o.page_url || o.pageUrl), target_url: http(o.target_url || o.targetUrl) };
  }
  // the reason an `only` request is refused before the run starts ('' = fine): the API answers 400 with it
  function onlyError(o) {
    if (o == null || o === '') return '';
    let x = o; if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { return 'only must be an object'; } }
    if (typeof x !== 'object' || Array.isArray(x)) return 'only must be an object';
    if (!DOMAIN.test(normD(x.prospect_domain || x.prospectDomain))) return 'only.prospect_domain must be a domain';
    if (!TYPE.test(low(x.type))) return 'only.type is not a pitch type';
    for (const k of ['page_url', 'target_url']) if (x[k] && !http(x[k])) return 'only.' + k + ' must be an http(s) URL';
    return '';
  }
  // ---- 2. the owner's name: a person's name of two words or more, never a team, a role or the business itself ----
  const NOT_PERSON = /\b(team|staff|editorial|editor|editors|admin|administrator|support|sales|marketing|company|ltd|llc|inc|fzco|fze|fz|group|technical|department|desk|office|official|founder|ceo|owner|manager|the)\b/i;
  function ownerName(author, brand) {
    const n = String(author || '').replace(/\s+/g, ' ').trim();
    const words = n.split(' ').filter(Boolean);
    if (words.length < 2 || words.length > 4 || n.length > 60 || NOT_PERSON.test(n) || /[@\d&\/|]/.test(n)) return '';
    if (!words.every(w => /^[\p{L}][\p{L}'.-]*$/u.test(w))) return '';
    const b = low(brand).replace(/[^a-z0-9]+/g, ''); if (b && low(n).replace(/[^a-z0-9]+/g, '') === b) return '';
    return n;
  }
  const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // the regex source a page is searched with (the same shape as the brand regexes BL Plan builds: words joined by any whitespace)
  const ownerRe = (name) => name ? String(name).trim().split(/\s+/).map(esc).join('\\s+') : '';
  // the free web searches for the owner: with the business name (or the domain) and with the site's first topic
  function ownerQueries(owner, brand, topic, domain) {
    if (!owner) return [];
    const q = ['"' + owner + '" "' + String(brand || domain || '').replace(/"/g, '') + '"'];
    const t = String(topic || '').replace(/"/g, '').trim(); if (t) q.push('"' + owner + '" ' + t);
    return [...new Set(q)].map(x => x + (domain ? ' -site:' + domain : ''));
  }
  // a page that names the owner is a mention of the business only when it also carries the business name or a topic word near it:
  // a common name alone ("Ali Khan") is somebody else as often as not
  function ownerMention(text, owner, ctx = {}) {
    const re = owner ? new RegExp(ownerRe(owner), 'i') : null; const t = String(text || '');
    if (!re) return null; const at = t.search(re); if (at < 0) return null;
    const near = t.slice(Math.max(0, at - 600), at + 600);
    const brandHit = (ctx.brand_res || []).some(s => { try { return new RegExp(s, 'i').test(near); } catch (e) { return false; } });
    const stems = (ctx.topics || []).flatMap(x => String(x).toLowerCase().split(/[^a-z0-9]+/)).filter(w => w.length >= 5 && !/^(services?|solutions?|company|companies|software|business)$/.test(w));
    const topicHit = stems.some(w => near.toLowerCase().includes(w));
    if (!brandHit && !topicHit) return null;
    return { at, context: t.slice(Math.max(0, at - 160), at + 200), by: brandHit ? 'owner_brand' : 'owner_topic' };
  }
  // ---- job boards, spam and farms never stay on the mention list (item 3: "skip job boards and spam") ----
  // m: { domain, url, title }; ctx: { junk: Set of ref_domains our own link data labels spam / scraper, farms: the footprint map of our own ledger }
  function mentionJunk(m, ctx = {}) {
    const d = normD(m.domain || LK.hostOf(m.url));
    if (!d) return 'no address';
    if (ctx.junk && (ctx.junk.has(d) || ctx.junk.has(LK.refKey(d)))) return 'a link-farm, scraper or spam site in your own link data';
    const k = LK.refKey(d);
    if (ctx.farms && ctx.farms.has && (ctx.farms.has(k) || ctx.farms.has(d))) return 'a link-farm or spam page';
    if (LK.isScraper(d) || LK.isAutoReport(d, { from_url: m.url || '' })) return 'an automatic report page';
    if (LK.isJobBoard(m.url || d, m.title || '')) return 'a job listing';
    if (LK.SPAM_RE && LK.SPAM_RE.test(String(m.title || '') + ' ' + String(m.url || ''))) return 'a page that sells links';
    return '';
  }
  // ---- the page of ours a mention is about (item 3): by the words around the mention, a 40% topic match, else the homepage ----
  // fitFn(a, b) -> 0..1 (OK.fit with the run's IDF); pages: LB Plan's pages ({ url, title, keyword, kind })
  const MENTION_FIT = 0.4;
  function mentionTarget(context, pages, fitFn, home) {
    const probe = String(context || '').replace(/\s+/g, ' ').trim();
    const inner = (pages || []).filter(x => x && x.url && x.kind !== 'home');
    let best = null;
    if (probe) for (const x of inner) { const f = fitFn(probe, [x.title, x.keyword, String(x.url).replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ')].join(' ')); if (!best || f > best.f) best = { x, f }; }
    if (best && best.f >= MENTION_FIT) return { url: best.x.url, title: best.x.title || '', fit: Math.round(100 * best.f) / 100, home: false, reason: 'their mention is about what this page covers (topic match ' + Math.round(best.f * 100) + '%)' };
    return { url: home, title: '', fit: best ? Math.round(100 * best.f) / 100 : 0, home: true, reason: 'their mention names the business, and no single page of yours matches it closely: the homepage' };
  }
  // ---- 3. the backlink gap ----
  const GAP_MIN = 2, GAP_MAX_COMPETITORS = 5, GAP_PAGE_DOMAINS = 30, GAP_PAGE_CALLS = 5;
  const gapKeep = (g) => !!g && Array.isArray(g.links_to) && new Set(g.links_to.map(low).filter(Boolean)).size >= GAP_MIN;
  // the competitors one gap call compares (declared / chosen first, then the ones the last full report kept), up to 5
  const gapCompetitors = (declared, kept, own) => [...new Set([...(declared || []), ...(kept || [])].map(normD).filter(d => d && d !== normD(own)))].slice(0, GAP_MAX_COMPETITORS);
  // which competitor each gap domain is looked up under: as few calls as possible (the competitor with the most uncovered domains first)
  function gapPagePlan(gap) {
    const want = (gap || []).filter(gapKeep).slice(0, GAP_PAGE_DOMAINS);
    const left = new Set(want.map(g => g.domain)); const calls = [];
    while (left.size && calls.length < GAP_PAGE_CALLS) {
      const tally = new Map(); for (const g of want) if (left.has(g.domain)) for (const c of g.links_to) tally.set(c, (tally.get(c) || 0) + 1);
      const top = [...tally.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0]; if (!top) break;
      const hit = want.filter(g => left.has(g.domain) && g.links_to.includes(top[0])); const doms = hit.map(g => g.domain);
      for (const d of doms) left.delete(d); calls.push({ competitor: top[0], domains: doms, hosts: [...new Set(hit.flatMap(g => Array.isArray(g.hosts) ? g.hosts : []))] });
    }
    return calls;
  }
  // one DataForSEO request: the pages of those domains that link to the competitor (one per domain, the strongest first)
  // R3-10 (review of round 3): domain_from is the linking HOST (www.example.com, blog.example.com), so the filter carries every host the gap
  // read reported for those sites plus each site's bare and www. form; the answer is matched back by registrable domain (gapPagesOf). Same
  // row cap as before (the cost cap): one page per site is all that is kept.
  const fromHosts = (domains, hosts) => [...new Set([...domains.slice(0, GAP_PAGE_DOMAINS).flatMap(d => [low(d), 'www.' + low(d)]), ...(hosts || []).map(low)].filter(h => DOMAIN.test(h)))].slice(0, GAP_PAGE_DOMAINS * 3);
  const gapPageBody = (competitor, domains, hosts) => [{ target: competitor, mode: 'one_per_domain', backlinks_status_type: 'live', include_subdomains: true,
    filters: [['domain_from', 'in', fromHosts(domains, hosts)], 'and', ['is_broken', '=', false]], order_by: ['domain_from_rank,desc'], limit: Math.min(100, Math.max(10, domains.length * 2)) }];
  // the answers -> Map(gap domain -> { url, competitor, anchor, title })
  function gapPagesOf(pairs) {
    const m = new Map();
    for (const { req, res } of pairs || []) {
      const items = ((((res || {}).tasks || [])[0] || {}).result || []).flatMap(r => (r || {}).items || []);
      for (const it of items) { const d = LK.refKey(normD(it.domain_from)); const u = http(it.url_from); if (!d || !u || m.has(d)) continue;
        m.set(d, { url: u, competitor: String(req.competitor || ''), anchor: String(it.anchor || '').slice(0, 120), title: String(it.page_from_title || '').slice(0, 160) }); }
    }
    return m;
  }
  return { onlyOf, onlyError, ownerName, ownerRe, ownerQueries, ownerMention, mentionJunk, mentionTarget, MENTION_FIT, GAP_MIN, GAP_MAX_COMPETITORS, GAP_PAGE_CALLS, GAP_PAGE_DOMAINS, gapKeep, gapCompetitors, gapPagePlan, gapPageBody, gapPagesOf, normD, fromHosts };
})();
const raw = $input.first().json || {}; const b = (raw.body && typeof raw.body === 'object' && !Array.isArray(raw.body)) ? raw.body : {};
const normD = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const domain = normD(b.domain); const site_id = String(b.site_id || '').trim();
const errors = []; if (!domain && !site_id) errors.push('domain or site_id is required');
if (b.callback_url && !/^https?:\/\//i.test(String(b.callback_url))) errors.push('callback_url must be an http(s) URL');
const onlyErr = LBP.onlyError(b.only); if (onlyErr) errors.push(onlyErr);
return [{ json: { ok: !errors.length, error: errors.join('; '), domain, site_id, free_only: /^(true|1|yes|on)$/i.test(String(b.free_only ?? '')), callback_url: String(b.callback_url || ''), email: '', request_id: String(b.request_id || ('lb-' + $execution.id)), only: onlyErr ? null : LBP.onlyOf(b) } }];
