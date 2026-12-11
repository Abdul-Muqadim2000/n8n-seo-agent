// ---- R3-P3 (backlinks round 3, 2026-12-11, owner spec item 1): internal links FROM the pages other websites link to (BLI) ----
// A link from another website passes value to the page it points at; a link from that page to the pages that sell passes part of it on.
// devaicon.com and techand.ai had no rule for it: the Backlinks page listed "Your most-linked pages" (full runs only, raw index counts) and
// nothing asked the client to link from them. BLI ranks the site's pages by REAL linking sites (Parse Backlinks' own `realOf` rule: live,
// read on the page by our own check, not a farm, a scraper, an automatic report page or the client's own site), one count per referring
// site, pages that no longer answer 200 left out. For the top pages it suggests 3-5 links to the pages that sell (service
// / product / pricing / the ladders' pages), chosen for the page's topic with the one link rule (LP.pick, _link_pick.js), each with link text
// (the target page's own title without the brand) and one sentence from a template (no model call, nothing paid). Pure, deterministic.
// Backlink Monitor only (BL Internal Links); never inlined into the main workflow (its size budget): main reads the result from seo_cache.
// Home page as a SOURCE (orchestrator, 2026-12-11: on devaicon.com and techand.ai every real link lands on the home page): the home page is
// ranked like any page and suggests links only to pages that sell that its MAIN CONTENT does not link to yet (a link in the navigation,
// header, footer or a sidebar does not count as linked). Its links are read from our own free fetch of the home page (LK placement); when
// the home page could not be read, it suggests nothing. The home page is never a target, and stays out of the publish check's list.
const BLI = (() => {
  const CFG = { pages_max: 3, links_min: 3, links_max: 5, cache_pages_max: 50, refs_max: 10, anchor_max: 70 };
  const S = (v) => String(v == null ? '' : v).trim();
  const hostOf = (u) => ((S(u).match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '').toLowerCase().replace(/:\d+$/, '');
  const bare = (h) => S(h).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
  const pathOf = (u) => { let p = S(u); if (/^https?:\/\//i.test(p)) p = p.replace(/^https?:\/\/[^\/?#]+/i, ''); p = p.split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase(); return p || '/'; };
  const rawPath = (u) => S(u).replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  const esc = (s) => S(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // the pages that sell: service / solution / product / pricing folders (an optional language folder first) and the ladders' own pages;
  // a one-level page that is not content (techand.ai keeps its services at the root) is a weaker match
  const MONEY = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:services?|solutions?|products?|pricing|plans?|capabilit(?:y|ies)|offerings?|industries|platform|features?|hire)(?:\/|$)/i;
  const CONTENT = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:blogs?|insights?|news|articles?|posts?|resources?|guides?|learn|knowledge(?:-base)?|academy|case-stud(?:y|ies)|stories|events?|webinars?|press|media|podcasts?|videos?|docs?|documentation|help|support|faqs?|glossary|about(?:-us)?|team|company|partners?|tags?|category|categories|author|page|careers?|jobs|contact(?:-us)?|legal|privacy(?:-policy)?|terms(?:-[a-z-]+)?|cookies?(?:-policy)?|sitemap)(?:\/|$)/i;
  /** 2 = a page that sells (folder or ladder page), 1 = a one-level page that is not content, 0 = not a page to send value to */
  const sells = (path, ladderPaths) => { const p = pathOf(path); if (p === '/') return 0; if (ladderPaths && ladderPaths.has(p)) return 2; if (MONEY.test(p)) return 2; if (CONTENT.test(p)) return 0; return p.split('/').filter(Boolean).length === 1 ? 1 : 0; };
  // one row per address (newest status reading wins, a title kept from any row), the shape LP.pick reads
  const inventory = (pages) => { const by = new Map();
    for (const p of pages || []) { const u = S(p && p.url); if (!/^https?:\/\//i.test(u)) continue; const k = pathOf(u); const o = by.get(k);
      const n = !o ? { ...p } : (Number(p.http_status) && S(p.status_at) >= S(o.status_at)) ? { ...o, ...p } : { ...o };
      if (o) { if (!S(n.title)) n.title = S(p.title) || S(o.title); if (!S(n.h1)) n.h1 = S(p.h1) || S(o.h1); }
      by.set(k, n); }
    return by; };
  /**
   * rank(landing, { domain, pages }) -> [{ url, path, title, domains, dofollow, refs }]: the site's pages by distinct real linking sites.
   * landing = [{ to_url, ref_domain, rel }]: the run's real, live, verified ledger rows (Parse Backlinks). The home page, addresses of other
   * sites and pages the inventory last read as anything but 200 are left out; ties by dofollow sites, then the address.
   */
  const rank = (landing, o) => {
    const x = o || {}; const own = bare(x.domain); const inv = inventory(x.pages);
    const canon = S(x.canonical_host).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '');
    const by = new Map();
    for (const r of Array.isArray(landing) ? landing : []) {
      const to = S(r && r.to_url); const rd = bare(r && r.ref_domain); if (!to || !rd) continue;
      const h = bare(hostOf(to)); if (!h || h !== own) continue;
      const path = pathOf(to);
      const st = Number((inv.get(path) || {}).http_status) || 0; if (st && st !== 200) continue;
      const g = by.get(path) || { path, url: '', refs: new Set(), follow: new Set() };
      if (!g.url) g.url = 'https://' + (canon && bare(canon) === own ? canon : hostOf(to) || own) + rawPath(to);   // the canonical host, the address's own case
      g.refs.add(rd); if (!/nofollow|sponsored|ugc/i.test(S(r.rel))) g.follow.add(rd);
      by.set(path, g);
    }
    return [...by.values()].map(g => ({ url: g.path === '/' ? g.url.replace(/\/?$/, '/') : g.url, path: g.path, title: S((inv.get(g.path) || {}).title || (inv.get(g.path) || {}).h1), domains: g.refs.size, dofollow: g.follow.size, refs: [...g.refs].sort().slice(0, CFG.refs_max), ...(g.path === '/' ? { home: true } : {}) }))
      .sort((a, b) => b.domains - a.domains || b.dofollow - a.dofollow || (a.path < b.path ? -1 : 1));
  };
  const ACRO = new Set(['ai', 'ml', 'erp', 'crm', 'seo', 'uae', 'uk', 'us', 'usa', 'ksa', 'gcc', 'api', 'saas', 'it', 'hr', 'b2b', 'b2c', 'ui', 'ux', 'iot', 'llm', 'aws', 'gcp']);
  const fromSlug = (path) => { const seg = pathOf(path).split('/').filter(Boolean).pop() || ''; const w = seg.replace(/\.(html?|php|aspx?)$/i, '').split(/[^a-z0-9]+/i).filter(Boolean);
    return w.map((t, i) => ACRO.has(t.toLowerCase()) ? t.toUpperCase() : i === 0 ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : t.toLowerCase()).join(' '); };
  /** the link text: the target page's own title without the brand (never the brand, never a bare address); its address words when untitled */
  const anchorOf = (title, path, brands) => {
    let t = S(title).replace(/\s+/g, ' ');
    const parts = t.split(/\s+[|–—\-:]\s+|\s*\|\s*/).map(S).filter(Boolean);
    const isBrand = (s) => (brands || []).some(b => S(b) && S(s).toLowerCase().replace(/[^a-z0-9]+/g, '') === S(b).toLowerCase().replace(/[^a-z0-9]+/g, ''));
    t = parts.filter(p => !isBrand(p))[0] || '';
    for (const b of (brands || []).map(S).filter(b => b.length >= 3)) t = t.replace(new RegExp('^' + esc(b) + '(?:\\s*[\'’]s)?\\s+', 'i'), '').replace(new RegExp('\\s+(?:by|at|from|with)\\s+' + esc(b) + '$', 'i'), '').replace(new RegExp('\\s+' + esc(b) + '$', 'i'), '');
    t = S(t);
    if (t.length > CFG.anchor_max) t = S(t.split(/[(:,;]/)[0]);
    if (t.length > CFG.anchor_max) t = S(t.slice(0, CFG.anchor_max).replace(/\s+\S*$/, ''));
    if (t.length < 3 || isBrand(t)) t = fromSlug(path);
    return t;
  };
  // one plain sentence the client can add with the link (the link text inside it); chosen per source and target, so a page's lines differ
  const TEMPLATES = [(a) => 'If you need help with this, see our page on ' + a + '.', (a) => 'To see how we can help, read about ' + a + '.', (a) => 'Want this done for you? See ' + a + '.'];
  const sentenceOf = (anchor, source, target, i) => TEMPLATES[(hash(pathOf(source) + '|' + pathOf(target)) + (i || 0)) % TEMPLATES.length](anchor);
  /**
   * bodyLinks(html, domain, url) -> Set of the site's own paths the page links to in its main content (LK placement 'content' or 'body'; a
   * link in the navigation, the header, the footer, a sidebar or a comment does not count), or null when the page could not be read (no
   * HTML, a client-rendered shell, LK not in scope). Relative and absolute addresses on the site's own host both count. Pure.
   */
  const MAIN_PLACES = new Set(['content', 'body']);
  const bodyLinks = (html, domain, url) => {
    const h = S(html); if (typeof LK === 'undefined' || h.length < 200 || !/<a\b/i.test(h)) return null;
    try { if (LK.pageFacts(h, {}, url || ('https://' + bare(domain) + '/')).js_shell) return null; } catch (e) { return null; }
    const own = bare(domain); const place = LK.anchorPlacements(h); const out = new Set();
    const re = /<a\b([^>]*)>/gi; let m;
    while ((m = re.exec(h))) {
      const href = S(LK.attr(m[1], 'href')); if (!href || /^(#|mailto:|tel:|javascript:|data:)/i.test(href)) continue;
      let path = '';
      if (/^https?:\/\//i.test(href) || /^\/\//.test(href)) { if (bare(hostOf(/^\/\//.test(href) ? 'https:' + href : href)) !== own) continue; path = pathOf(/^\/\//.test(href) ? 'https:' + href : href); }
      else if (href.startsWith('/')) path = pathOf(href);
      else continue;
      if (MAIN_PLACES.has(place.get(m.index) || 'body')) out.add(path);
    }
    return out;
  };
  /**
   * suggest(page, { pages, canonical_host, brands, ladder_urls, now }) -> [{ target, target_title, anchor, sentence }] (at most 5): links FROM
   * the backlinked page TO the pages that sell, ranked for the page's topic by LP.pick (never the page itself, a copy, a moved or gone page, a
   * page with no topic, the contact page or the home page); a page that sells and shares the page's words first. Needs LP in scope.
   */
  const suggest = (page, o) => {
    const x = o || {}; if (typeof LP === 'undefined' || !page || !page.url) return [];
    const ladderPaths = new Set((x.ladder_urls || []).map(pathOf).filter(p => p !== '/'));
    const topic = S(page.title) ? S(page.title).split(/\s+[|–—\-]\s+/)[0] : fromSlug(page.path || page.url);
    const r = LP.pick({ keyword: topic, own: [page.url], pages: [...inventory(x.pages).values()], canonical_host: x.canonical_host || '', max: 40, now: x.now });
    const inv = inventory(x.pages);
    const picks = (r.candidates || []).map((c, i) => ({ c, i, s: sells(c.path, ladderPaths) }))
      .filter(e => e.s > 0 && e.c.role !== 'call_to_action' && e.c.path !== '/' && e.c.path !== pathOf(page.url) && !(x.skip && x.skip.has(e.c.path)))
      .sort((a, b) => ((b.c.relevance > 0 ? 2 : 0) + (b.s === 2 ? 1 : 0)) - ((a.c.relevance > 0 ? 2 : 0) + (a.s === 2 ? 1 : 0)) || a.i - b.i);
    const out = []; const seenA = new Set();
    for (const e of picks) { if (out.length >= CFG.links_max) break;
      const title = S(e.c.page_title) || S((inv.get(e.c.path) || {}).title);
      const anchor = anchorOf(title, e.c.path, x.brands); if (!anchor || seenA.has(anchor.toLowerCase())) continue; seenA.add(anchor.toLowerCase());
      out.push({ target: e.c.url, target_title: title, anchor, sentence: sentenceOf(anchor, page.url, e.c.url, out.length) }); }
    return out;
  };
  /**
   * build({ landing, pages, domain, canonical_host, brands, ladder_urls, now }) -> { at, pages: [{ path, url, domains }], suggestions }: the
   * ranked pages (for the publish check's "add a link to the new page from" order, at most 50) and the top pages with their suggested links
   * (at most 3 pages, each with 1-5 links; a page with no page to send value to is skipped).
   */
  // home_html: our own fetch of the home page ('' / absent: not read, so the home page suggests nothing)
  // R3-9 (review of round 3): page_html { path: html | null } is our own fetch of the other source pages (Home Requests (BL) reads the top
  // ranked pages too). EVERY source page we read skips the pages that sell its main content already links to, and a page we asked for and
  // could not read suggests nothing (as the home page always did). Under links_min (3) suggestions, the page says plainly why there are fewer.
  const fewerWhy = (n, already) => already > 0
    ? 'This page already links to ' + already + ' of your pages that sell in its main text, so only ' + n + ' more ' + (n === 1 ? 'link is' : 'links are') + ' suggested.'
    : 'Only ' + n + ' of your pages that sell ' + (n === 1 ? 'matches' : 'match') + ' what this page is about, so only ' + (n === 1 ? 'one link is' : n + ' links are') + ' suggested.';
  const build = (o) => {
    const x = o || {}; const ranked = rank(x.landing, x);
    // page_html[path]: the page's HTML, or null when we asked and it could not be read; a path we did not ask for is judged as before
    const asked = (p) => !!x.page_html && typeof x.page_html === 'object' && Object.prototype.hasOwnProperty.call(x.page_html, p.path);
    const htmlOf = (p) => p.home ? (x.home_html || (asked(p) ? x.page_html['/'] : '')) : (asked(p) ? x.page_html[p.path] : '');
    const suggestions = [];
    for (const p of ranked) { if (suggestions.length >= CFG.pages_max) break;
      const judged = p.home || asked(p);
      const body = judged ? bodyLinks(htmlOf(p), x.domain, p.url) : null;
      if (judged && !body) continue;
      const links = suggest(p, body ? { ...x, skip: body } : x); if (!links.length) continue;
      const row = { ...p, links };
      if (links.length < CFG.links_min) { const already = body ? suggest(p, x).filter(l => body.has(pathOf(l.target))).length : 0; row.fewer_why = fewerWhy(links.length, already); }
      suggestions.push(row); }
    return { at: S(x.now) || new Date().toISOString(), pages: ranked.filter(p => !p.home).slice(0, CFG.cache_pages_max).map(p => ({ path: p.path, url: p.url, domains: p.domains })), suggestions };
  };
  return { CFG, rank, suggest, build, anchorOf, sells, pathOf, bodyLinks };
})();
