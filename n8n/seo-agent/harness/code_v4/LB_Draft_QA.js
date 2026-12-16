// The draft gate (L2, system review 2026-10-11): every sequence the Outreach Sequence Writer wrote is checked here before the app may offer
// it for approval — the claims against the facts on file (wrapped for the owner), nothing left in brackets, the address on the prospect's own
// domain, a real quote from their page, one link to the page we chose on our canonical host, the length and one clear ask, the words we never
// use, and the business name as the site model has it (DQ, v5/code/_draft_qa.js). A draft that fails is held ("needs_edit") with its reasons:
// the owner edits it in the app, automatic mode skips it, and nothing is sent. The steps carry the waits in working days (follow-ups after 4
// and 8; a journalist request — on Bluesky or from a digest — gets one follow-up after 3).
// L7 (2026-10-13): the writer gives every sequence a second subject in the other style; it is kept only when it passes the same
// checks (length, nothing left in brackets, none of the words we never use, not a copy of the first). LB Rows then gives half the
// batch each subject, so the app can read the reply rate per style.
// ---- link kit (v4.10, inlined by build_monitors.py): reads a fetched page the way a link checker does — the links to a site with their rel,
// anchor and placement, page facts (noindex, canonical, outbound links, language) and contact e-mails. Regex only: the n8n sandbox has no URL
// constructor and no DOM. Hosts are compared without "www." (crawls report www. URLs while canonicals often use the bare host).
const LK = (() => {
  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param']);
  const ent = (() => {
    const N = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·', laquo: '«', raquo: '»', euro: '€', pound: '£', deg: '°' };
    return (s) => String(s == null ? '' : s).replace(/&(?:#[xX]([0-9a-fA-F]+)|#(\d+)|([a-zA-Z][a-zA-Z0-9]*));/g, (m, h, d, n) => {
      if (h !== undefined || d !== undefined) { const cp = h !== undefined ? parseInt(h, 16) : Number(d); if (cp === 160) return ' '; try { return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m; } catch (e) { return m; } }
      const k = n.toLowerCase(); return Object.prototype.hasOwnProperty.call(N, k) ? N[k] : m;
    });
  })();   // R62: named + decimal + hex, one pass (the same body as v5/code/_entities.js)
  const text = (s) => ent(String(s || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const attr = (attrs, name) => { const m = String(attrs || '').match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? ent(m[1] ?? m[2] ?? m[3] ?? '') : null; };
  const hostOf = (u) => { const m = String(u || '').trim().match(/^(?:[a-z][a-z0-9+.-]*:)?\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '').replace(/\.$/, '') : ''; };
  // RV-8 (2026-10-21): suffixes that are sold one level down like a TLD ("ggmap.us.com" is a site of its own; "us.com" is nobody). Without them
  // the disavow file held `domain:us.com`, which would disavow every *.us.com site. The country second levels (co.uk, com.au, co.ae ...)
  // are the rule below; these are the private ones a link profile meets.
  const MULTI = new Set(['us.com', 'uk.com', 'eu.com', 'de.com', 'br.com', 'cn.com', 'gb.com', 'gr.com', 'hu.com', 'jpn.com', 'kr.com', 'no.com', 'qc.com', 'ru.com', 'sa.com', 'se.com', 'uy.com', 'za.com', 'ae.org', 'us.org', 'gb.net', 'uk.net', 'se.net', 'jp.net', 'in.net', 'eu.org']);
  const regDomain = (h) => { const p = String(h || '').toLowerCase().replace(/^www\./, '').split('.').filter(Boolean); if (p.length <= 2) return p.join('.');
    if (MULTI.has(p.slice(-2).join('.'))) return p.slice(-3).join('.');
    const sld = /^(co|com|net|org|gov|edu|ac|ltd|plc|sch|nic|or|ne|go|mil|biz|info)$/; return (sld.test(p[p.length - 2]) && p[p.length - 1].length === 2) ? p.slice(-3).join('.') : p.slice(-2).join('.'); };
  // a public (or privately sold) suffix on its own: never a site, never a line in a disavow file
  const isSuffix = (d) => { const p = String(d || '').toLowerCase().replace(/^www\./, '').split('.').filter(Boolean); if (p.length < 2) return true;
    return p.length === 2 && (MULTI.has(p.join('.')) || (/^(co|com|net|org|gov|edu|ac|ltd|plc|sch|nic|or|ne|go|mil|biz|info)$/.test(p[0]) && p[1].length === 2)); };
  // the ledger key of a linking host: its registrable domain, except on hosting platforms where every subdomain is a different site
  const PLATFORM = /\.(blogspot\.[a-z.]+|wordpress\.com|tumblr\.com|medium\.com|substack\.com|github\.io|gitlab\.io|wixsite\.com|weebly\.com|webflow\.io|squarespace\.com|netlify\.app|vercel\.app|pages\.dev|herokuapp\.com|web\.app|firebaseapp\.com|blogger\.com|livejournal\.com|over-blog\.com|jimdosite\.com|site123\.me|webnode\.[a-z]+|strikingly\.com|carrd\.co|notion\.site|super\.site|hashnode\.dev|dev\.to|translate\.goog)$/;
  const refKey = (h) => { const x = String(h || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, ''); return PLATFORM.test(x) ? x : regDomain(x); };
  const sameSite = (host, domain) => { const h = String(host || '').toLowerCase().replace(/^www\./, ''), d = String(domain || '').toLowerCase().replace(/^www\./, ''); return !!h && !!d && (h === d || h.endsWith('.' + d)); };
  // D23 (2026-10-11 system review): one list of tracking parameters, for comparing URLs (normUrl) and for the URLs we store and show
  // (cleanUrl). `srsltid` (Google Shopping) and `utm_source=chatgpt.com` were kept in stored links before, so the same page counted
  // twice and outreach quoted a tagged URL.
  const TRACK = /^(utm_[a-z_]*|srsltid|gclid|gbraid|wbraid|dclid|fbclid|msclkid|yclid|twclid|igshid|mc_cid|mc_eid|ref|ref_src|referrer|_hsenc|_hsmi|hsa_[a-z]+|spm|at_[a-z_]+|mkt_tok)$/i;
  const dropTrack = (q) => String(q || '').replace(/^\?/, '').split('&').filter(kv => kv && !TRACK.test(kv.split('=')[0])).join('&');
  const normUrl = (u) => { const s = String(u || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/#.*$/, '');
    const i = s.indexOf('?'); const q = i < 0 ? '' : dropTrack(s.slice(i)); const base = (i < 0 ? s : s.slice(0, i)).replace(/\/+$/, '');
    return base + (q ? '?' + q : ''); };
  // the URL as we keep it (scheme and host as they are, the real query kept): for from_url, source_url and anything a person opens
  const cleanUrl = (u) => { const s = String(u || '').trim().replace(/#.*$/, ''); const i = s.indexOf('?');
    if (i < 0) return s; const q = dropTrack(s.slice(i)); return s.slice(0, i) + (q ? '?' + q : ''); };
  const decodeAll = (s) => { let x = String(s || ''); for (let i = 0; i < 3; i++) { try { const y = decodeURIComponent(x); if (y === x) break; x = y; } catch (e) { break; } } return x; };
  // where on the page an index sits: the innermost structural element decides (an "aside" inside "main" is a sidebar, a "header" inside "article" is nav)
  // the innermost structural element decides: an "aside" inside "main" is a sidebar, a "header" inside "article" is nav
  // whole class / id / role tokens, not substrings: page builders put "widget" or "header" in every wrapper (Elementor's "elementor-widget-container")
  function placeOf(stack) {
    const is = (toks, re) => toks.some(t => re.test(t));
    for (let i = stack.length - 1; i >= 0; i--) {
      const { tag } = stack[i]; const toks = stack[i].cls.split(/[\s"'=]+/).filter(t => t && !/^(class|id|role|itemprop)$/.test(t));
      if (is(toks, /^(comments?|comment-[a-z-]+|[a-z-]+-comments?|commentlist|disqus[a-z_-]*|reply|respond)$/)) return 'comment';
      if (tag === 'footer' || is(toks, /^(footer|site-footer|[a-z]+-footer|footer-[a-z-]+|colophon|site-info|copyright|contentinfo)$/)) return 'footer';
      if (tag === 'aside' || is(toks, /sidebar|^(widget|widget-area|widget_[a-z_-]+|secondary|blogroll|related|related-posts|yarpp[a-z-]*|jp-relatedposts|partner-logos|sponsors?|complementary)$/)) return 'sidebar';
      if (tag === 'nav' || tag === 'header' || is(toks, /^(nav|navbar|navigation|menu|[a-z]+-menu|menu-[a-z-]+|[a-z]+-nav|nav-[a-z-]+|breadcrumbs?|masthead|topbar|banner|site-header|header|[a-z]+-header)$/)) return 'nav';
      if (tag === 'article' || tag === 'main' || is(toks, /^(article|entry|entry-content|post|post-content|[a-z]+-content|content|story|prose|main|articlebody|blog-post|single-post|hentry)$/)) return 'content';
    }
    return 'body';
  }
  // one walk over the tags up to `upto` (or the whole page): calls onA(index, stack) at every <a>; scripts / styles skipped
  function walkTags(html, upto, onA) {
    const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g; const stack = []; let m; let low = null;
    while ((m = re.exec(html)) && m.index < upto) {
      const close = m[1] === '/', tag = m[2].toLowerCase(), attrs = m[3] || '';
      if (!close && (tag === 'script' || tag === 'style' || tag === 'template')) { if (low === null) low = html.toLowerCase(); const end = low.indexOf('</' + tag, re.lastIndex); if (end < 0 || end > upto) break; re.lastIndex = end; continue; }
      if (!close && tag === 'a' && onA) onA(m.index, stack);
      if (VOID.has(tag) || /\/\s*$/.test(attrs)) continue;
      if (close) { let at = -1; for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tag === tag) { at = i; break; } if (at >= 0) stack.length = at; }
      else stack.push({ tag, cls: ((attrs.match(/\b(?:class|id|role|itemprop)\s*=\s*["'][^"']*["']/gi) || []).join(' ')).toLowerCase() });
    }
    return stack;
  }
  // where on the page an index sits (one link: verify)
  function placementAt(html, idx) { return placeOf(walkTags(html, idx, null)); }
  // where every link of a page sits, in one walk (many links: the Link Builder's dead-link check; v4.13 — placementAt per link re-walked the
  // page each time: 11 minutes on real list pages, live 2026-10-11)
  function anchorPlacements(html) { const out = new Map(); walkTags(String(html || ''), Infinity, (i, stack) => out.set(i, placeOf(stack))); return out; }
  // every <a> on the page that points to the site (directly, or through a redirect / tracking URL that carries it)
  function linksTo(html, domain) {
    const out = []; const re = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi; let m;
    while ((m = re.exec(html))) {
      const href = attr(m[1], 'href'); if (!href) continue;
      const h = hostOf(href); let indirect = false; let to = href;
      if (!sameSite(h, domain)) { const dec = decodeAll(href); const i = dec.toLowerCase().search(new RegExp('https?:\\/\\/(?:[a-z0-9-]+\\.)*' + String(domain).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[\\/?#:&]|$)', 'i'));
        if (i < 0 || h === '') continue; indirect = true; to = dec.slice(i).split(/[&\s"'<>]/)[0]; }
      const rel = String(attr(m[1], 'rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
      const img = (m[2].match(/<img\b[^>]*>/i) || [])[0]; const anchor = text(m[2]).slice(0, 160) || (img ? '[image] ' + String(attr(img, 'alt') || '').slice(0, 120) : '');
      out.push({ href: to, rel, anchor, image: !!img && !text(m[2]), indirect, index: m.index });
    }
    return out;
  }
  function pageFacts(html, headers, url) {
    const H = {}; for (const [k, v] of Object.entries(headers || {})) H[String(k).toLowerCase()] = String(v);
    const robots = [...String(html).matchAll(/<meta\b[^>]*>/gi)].map(x => x[0]).filter(t => /name\s*=\s*["']?(robots|googlebot)\b/i.test(t)).map(t => String(attr(t, 'content') || '').toLowerCase()).join(',') + ',' + String(H['x-robots-tag'] || '').toLowerCase();
    const canonTag = [...String(html).matchAll(/<link\b[^>]*>/gi)].map(x => x[0]).find(t => /rel\s*=\s*["']?canonical\b/i.test(t)); const canonical = canonTag ? attr(canonTag, 'href') || '' : '';
    const own = hostOf(url); const hosts = new Set(); let anchors = 0;
    for (const a of String(html).matchAll(/<a\b([^>]*)>/gi)) { anchors++; const h = hostOf(attr(a[1], 'href')); if (h && !sameSite(h, regDomain(own))) hosts.add(regDomain(h)); }
    const body = text((String(html).match(/<body\b[\s\S]*$/i) || [html])[0]);
    return { title: text((String(html).match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1]).slice(0, 160), lang: String(attr((String(html).match(/<html\b[^>]*>/i) || [''])[0], 'lang') || '').slice(0, 10),
      noindex: /noindex|\bnone\b/.test(robots), nofollow_page: /nofollow|\bnone\b/.test(robots), canonical, canonical_elsewhere: !!canonical && /^(https?:)?\/\//i.test(canonical) && normUrl(canonical) !== normUrl(url),
      outbound_domains: hosts.size, anchors, words: body ? body.split(' ').length : 0,
      js_shell: anchors < 3 && body.split(' ').length < 80 && /<script\b/i.test(html) && (/<(div|main|body)\b[^>]*\bid\s*=\s*["']?(root|app|__next|__nuxt|svelte|main-app)\b/i.test(html) || /enable javascript|requires javascript|javascript is (disabled|required)/i.test(body)) };   // a client-rendered app, not just a short page
  }
  const contextAt = (html, idx, len = 170) => text(String(html).slice(Math.max(0, idx - 1500), idx + 1500).replace(/^[^<]*>/, '')).slice(0, 2 * len + 40);
  const challenge = (status, html) => { const s = Number(status) || 0; const h = String(html || '').slice(0, 60000);
    return /cf-browser-verification|challenge-platform|cf_chl_|Just a moment\.\.\.|Attention Required! \| Cloudflare|Enable JavaScript and cookies to continue|_Incapsula_Resource|Request unsuccessful\. Incapsula|px-captcha|perimeterx|datadome|captcha-delivery|Access Denied<\/title>|Pardon Our Interruption/i.test(h) || ((s === 403 || s === 429 || s === 503) && h.length < 30000); };
  // e-mail addresses an outreach could go to (mailto first, then text), without image names, tracking and platform addresses
  function emailsIn(html, domain) {
    const BAD = /\.(png|jpe?g|gif|webp|svg|css|js)$|@(sentry|wixpress|example|domain|email|yoursite|sentry-next)\.|^(no-?reply|donotreply|privacy|abuse|postmaster|webmaster|dpo|legal|gdpr|unsubscribe)@|@2x|u00/i;
    const found = new Map(); const add = (e, w) => { const x = ent(String(e || '')).toLowerCase().replace(/^mailto:/, '').split('?')[0].trim(); if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(x) || BAD.test(x)) return; found.set(x, Math.max(found.get(x) || 0, w + (sameSite(x.split('@')[1], domain) ? 2 : 0) + (/^(editor|editorial|news|press|media|pr|content|hello|info|contact|partnerships?|marketing)@/.test(x) ? 1 : 0))); };
    for (const m of String(html).matchAll(/href\s*=\s*["']mailto:([^"'>\s]+)/gi)) add(m[1], 3);
    for (const m of text(html).matchAll(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi)) add(m[0], 1);
    for (const m of String(html).matchAll(/"email"\s*:\s*"([^"]+)"/gi)) add(m[1], 2);
    return [...found.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e).slice(0, 3);
  }
  // BL-C (backlinks upgrade 2026-12-10, contract 4 "ledger truth"): the Backlink Monitor reads a linking page WITHOUT following redirects, so a
  // page that answers 301 / 302 says where it goes. 46 of techand.ai's 50 linking pages answered a redirect to one link-farm doorway on another
  // site (cvgorilla.com/?src=<host>) and were shown live: the link is not on any page of the site we were told about. hopOf(page, url, domain):
  // { kind: 'away' (another site: the link is not here), 'to_site' (the redirect goes to the client: a redirect link), 'same' (the same site:
  // read the next hop), 'none' (no redirect) , to }. Callers that follow redirects themselves (the Link Builder) never see a 3xx here.
  const headerOf = (page, name) => { const h = (page && page.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? String(h[k] == null ? '' : h[k]).trim() : ''; };
  const absUrl = (loc, from) => { const l = String(loc || '').trim(); if (!l) return ''; if (/^https?:\/\//i.test(l)) return l; if (/^\/\//.test(l)) return 'https:' + l;
    const o = (String(from || '').match(/^https?:\/\/[^\/?#]+/i) || [''])[0]; if (!o) return ''; if (l.startsWith('/')) return o + l;
    const base = String(from || '').replace(/[?#].*$/, '').replace(/[^\/]*$/, ''); return (base.length > o.length ? base : o + '/') + l; };
  // FX-E (R-1): a redirect to a bot check, sign-in, consent or infrastructure host is a wall (blocked), never a miss
  const WALL_H = /(^|\.)(perfdrive\.com|shieldsquare\.net|captcha-delivery\.com|hcaptcha\.com|recaptcha\.net|challenges\.cloudflare\.com|login\.(microsoftonline|live|microsoft)\.com|(accounts|consent)\.google\.com|consent\.(youtube|yahoo)\.com|guce\.[a-z0-9.-]+|okta(preview)?\.com|auth0\.com|onelogin\.com|duosecurity\.com|incapsula\.com|imperva\.com|perimeterx\.net|datadome\.co)$|^(log(in|on)|sign-?in|accounts?|auth|sso|idp|consent|cmp|captcha|challenge|validate|security-check)\./i;
  const WALL_P = /^\/(cdn-cgi\/|captcha|challenge|log-?in|sign-?in|sso|auth|oauth|saml|adfs|account\/login|users?\/(login|sign_in)|wp-login|consent|cookie-?consent|gdpr|_incapsula)/i;
  const isWall = (to) => { const h = hostOf(to); return !!h && (WALL_H.test(h) || isInfra(h) || WALL_P.test((String(to).match(/^https?:\/\/[^\/?#]+(\/[^?#]*)/i) || [])[1] || '')); };
  function hopOf(page, url, domain) {
    const status = Number((page || {}).statusCode || (page || {}).status || 0);
    if (!(status >= 300 && status < 400)) return { kind: 'none', to: '' };
    const to = absUrl(headerOf(page, 'location'), url); const th = hostOf(to);
    if (!to || !th) return { kind: 'none', to: '', status };
    if (domain && sameSite(th, domain)) return { kind: 'to_site', to, status };
    if (isWall(to)) return { kind: 'wall', to, status };
    const fh = hostOf(url);
    if (fh && refKey(th) === refKey(fh)) return { kind: 'same', to, status };
    return { kind: 'away', to, status };
  }
  // one fetched page against the site: was the link found, how, and where
  function verify(page, domain, opts = {}) {
    const status = Number(page.statusCode || page.status || 0); const html = String(page.body ?? page.data ?? '');
    const err = page.error ? String(page.error.message || page.error.description || page.error).slice(0, 160) : '';
    if (err && !html) { const gone = /ENOTFOUND|getaddrinfo ENOTFOUND|NXDOMAIN|certificate has expired|ERR_TLS_CERT_ALTNAME|ECONNREFUSED/i.test(err); return { verify: gone ? 'gone' : 'error', status, error: err }; }
    // BL-C: a redirect we did not follow. Another site = the link is not here (a miss toward "lost = two misses"); to the client = a redirect
    // link; the same site with no next hop read = not checked (an error, never a miss)
    if (status >= 300 && status < 400) { const h = hopOf(page, opts.url || '', domain);
      if (h.kind === 'away') return { verify: 'redirected_away', status, redirect_to: h.to.slice(0, 300) };
      if (h.kind === 'wall') return { verify: 'blocked', status, error: 'redirect to a wall', redirect_to: h.to.slice(0, 300) };
      if (h.kind === 'to_site') return { verify: 'found', status, to_url: h.to.slice(0, 300), anchor: '', rel: 'redirect', placement: 'body', image: false, links_on_page: 1, context: '', redirect_to: h.to.slice(0, 300) };
      return { verify: 'error', status, error: 'redirect not followed', redirect_to: h.to.slice(0, 300) }; }
    if (status === 404 || status === 410) return { verify: 'gone', status };
    if (challenge(status, html)) return { verify: 'blocked', status };
    if (status >= 500 || (status && status >= 400)) return { verify: 'error', status };
    const facts = pageFacts(html, page.headers, opts.url || '');
    const links = linksTo(html, domain);
    if (!links.length) return { verify: facts.js_shell ? 'js' : 'missing', status, ...facts };
    const best = links.map(l => ({ ...l, placement: placementAt(html, l.index), follow: !l.rel.some(r => r === 'nofollow' || r === 'sponsored' || r === 'ugc') && !l.indirect && !facts.nofollow_page }))
      .sort((a, b) => (b.follow - a.follow) || ((b.placement === 'content') - (a.placement === 'content')))[0];
    const relKind = best.rel.includes('sponsored') ? 'sponsored' : best.rel.includes('ugc') ? 'ugc' : (best.rel.includes('nofollow') || facts.nofollow_page) ? 'nofollow' : best.indirect ? 'redirect' : 'follow';
    return { verify: 'found', status, ...facts, to_url: best.href, anchor: best.anchor, rel: relKind, placement: best.placement, image: best.image, links_on_page: links.length, context: contextAt(html, best.index) };
  }
  // a page that names the brand: with or without a link to the site (unlinked mentions are the warmest outreach)
  function mention(page, domain, brandRes, url) {
    const v = verify(page, domain, { url: url || '' }); const html = String(page.body ?? page.data ?? '');
    if (v.verify === 'found') return { ...v, named: true };
    if (v.verify !== 'missing') return { ...v, named: false };
    const t = text(html); let at = -1; for (const re of brandRes) { const i = t.search(re); if (i >= 0 && (at < 0 || i < at)) at = i; }
    return { ...v, named: at >= 0, context: at >= 0 ? t.slice(Math.max(0, at - 160), at + 200) : '' };
  }
  // what kind of site a referrer is: GA4 referrals include e-mail, chat, search and payment hosts that are not links on the web
  const KIND = [
    ['search', /(^|\.)(google|bing|yahoo|duckduckgo|baidu|yandex|ecosia|qwant|brave|startpage|naver|seznam|search\.yahoo|aol|ask)\.[a-z.]+$/],
    ['ai', /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com|claude\.ai|deepseek\.com|grok\.com|meta\.ai|you\.com|poe\.com|phind\.com|mistral\.ai|kagi\.com)$/],
    ['mail', /(^|\.)(mail\.google|outlook\.(live|office|office365)|mail\.yahoo|webmail|zimbra|roundcube|teams\.(microsoft|live)|teams\.public\.onecdn\.static\.microsoft|statics\.teams\.cdn\.office\.net|slack|discord|web\.whatsapp|web\.telegram|zoom\.us|mail\.)/],
    ['tool', /(^|\.)(stripe|paypal|checkout|accounts\.google|login\.microsoftonline|okta|auth0|hubspot|salesforce|zendesk|intercom|calendly|docs\.google|drive\.google|sharepoint|notion\.so|trello|asana|atlassian|github\.dev|localhost|127\.0\.0\.1|translate\.goog|googleusercontent|ampproject|webcache)\b/],
    ['social', /(^|\.)(linkedin|lnkd|facebook|fb|instagram|twitter|x|t|tiktok|youtube|youtu|pinterest|reddit|quora|threads|snapchat|tumblr|medium|vk|weibo|wechat|telegram|t\.co)\.[a-z.]+$|^(t\.co|lnkd\.in|youtu\.be|fb\.me)$/],
  ];
  // infrastructure: CDNs, storage, link shorteners and whole hosting platforms (the Common Crawl graph reports "blogspot.com" or
  // "amazonaws.com" as one domain) — they appear in link graphs but nobody there can be asked for a link (live finding 2026-10-08)
  const INFRA = /(^|\.)(amazonaws\.com|cloudfront\.net|akamai(hd|edge|ized)?\.net|edgesuite\.net|azureedge\.net|azurewebsites\.net|windows\.net|googleusercontent\.com|googleapis\.com|gstatic\.com|ggpht\.com|appspot\.com|app\.link|bit\.ly|t\.co|goo\.gl|ow\.ly|lnkd\.in|tinyurl\.com|rebrand\.ly|blogspot\.com|wordpress\.com|wixsite\.com|weebly\.com|squarespace\.com|github\.io|gitlab\.io|herokuapp\.com|netlify\.app|vercel\.app|pages\.dev|web\.app|firebaseapp\.com|doubleclick\.net|addthis\.com|sharethis\.com|cdninstagram\.com|fbcdn\.net|jsdelivr\.net|cloudflare\.com|wp\.com|gravatar\.com|archive\.org|translate\.goog)$/i;
  const isInfra = (d) => INFRA.test(String(d || '').toLowerCase().replace(/^www\./, ''));
  // auto-generated pages that name every domain (WHOIS, "site worth", site statistics, similar-site lists): not mentions, not prospects
  // (live finding 2026-10-08: whois.com came back as an "unlinked mention" of techand.ai)
  const SCRAPER = /(^|[.-])(whois|who\.is|worth|siteprice|sitestats?|site-?info|hypestat|similarsites?|sitelike|sitesimilar|websiteoutlook|statshow|domaintools|robtex|builtwith|urlscan|siteindices|dnslytics|ipaddress|host\.io|domainbigdata|webstatsdomain|siteliner|rank2traffic|websiteinformer|informer|valuation|traffic-?estimate|seo-?analy[sz]er|seositecheckup|sitechecker|webrank|domainstats)/i;
  const isScraper = (d) => SCRAPER.test(String(d || '').toLowerCase().replace(/^www\./, ''));
  // LG-FX M1 (launch gaps review 2026-12-16): LINK-DUMP pages, one named rule for every gate (CPL.junk for competitors' links, LK.junkLink for
  // the ledger and won links, OK.badHost for the Link Builder, which knows the host only). A page anyone (or a spammer) can put a link on is
  // no lesson, no prospect and no win, whatever its spam score. Live 2026-12-16 (DataForSEO, the exact B3 requests, complyance.io and
  // cleartax.com / carmatec.com): social-bookmark sites (socialbookmarkssite.com spam 20, video-bookmark.com spam 25); about 15 hacked sites
  // each carrying an injected "telegram-seo-linkk-mass-backlinking-black-seo-4-N" page (spam 0 to 25); a link seller's post
  // ("...-our-link-building-services-..."); a spam download page on a hacked test host (certtest.bart.gov/download/...). Every spam cap missed
  // them. The signals:
  // - the host: a social-bookmarking / link-submission name. Bare "bookmark" is NOT enough (bookmark.com is a website builder,
  //   bookmarkcontent.com a content agency): the word must come with a link-dump companion, or be "bookmarking" itself;
  // - the page address: Pligg / bookmark-script story pages (/story12345/..., /story.php?title=...), per-user bookmark lists, and link-selling
  //   or black-hat slugs (mass-backlinking, black-seo, seo-linkk, buy-backlinks, link-building-services, backlink-package ...);
  // - the anchor or title (when the caller has them): the same link-selling words;
  // - a test / staging copy of a site (certtest., staging., uat. ...): nobody reads it, a link there is an injection or a leak.
  // (the code is kept short on purpose: the link kit is inlined into 17 nodes of the main workflow, which has a size guard)
  const DUMP_LABEL = /bookmarking|social-?bookmark|(?:^|-)(?:video|free|top|best|seo|dofollow|web|links?|news|story|social)-?bookmarks?|bookmarks?-?(?:sites?|lists?|zones?|hubs?|dir|feeds?|seo|links?|spot|4[a-z]+|wiki|planet|tube|maps?|submit)(?:-|$|\d)|linkdir(?:-|$|\d|s)|link-?director|submit-?(?:urls?|links?|sites?|your-?site|articles?)|addurl|add-url|pligg/;
  const DUMP_PATH = /^\/(?:story\d+(?:\/|$)|story\.php\?(?:title|id)=|bookmarks?\/\d|user\/[^\/?#]+\/bookmarks?\/?(?:$|\?))/i;
  const DUMP_SLUG = /\b(?:mass ?backlink|black ?(?:hat ?)?seo|seo ?linkk|buy ?(?:cheap ?)?backlinks?|link ?building ?services?|backlinks? ?(?:service|package)s?)/i;
  const TEST_HOST = /^(?:cert)?test\d*$|^staging|^uat\d*$|^preprod$/;
  // d: a host or registrable domain, url: the linking page (optional), text: its anchor / title (optional) -> '' or the reason in plain words
  const linkDump = (d, url, text) => { const h = String(d || hostOf(url)).toLowerCase().replace(/^www\./, ''), u = hostOf(url) || h, p = /:\/\//.test(url || '') ? pathOf(url) + (String(url).match(/\?[^#]*/) || [''])[0] : '';
    if (h.split('.').slice(0, -1).some(l => DUMP_LABEL.test(l))) return 'a social-bookmarking or link-submission site (anyone can post a link there)';
    if (u.split('.').length > 2 && u !== regDomain(u) && TEST_HOST.test(u.split('.')[0])) return 'a test copy of a website (nobody reads it)';
    if (DUMP_PATH.test(p)) return 'a social-bookmarking story page (anyone can post a link there)';
    return DUMP_SLUG.test((p.replace(/\?.*/, '') + ' ' + (text || '')).replace(/[-_\/.]+/g, ' ')) ? 'a page planted by a link spammer or selling links' : ''; };
  // LG-FX (coordinator, live 2026-12-16): a JOB page in a competitor's or our link data (bossjob.my, jobspipe.dev/hiring/..., prupro.com/internships/...,
  // remoteok.com/@user): an employer page or a listing names the company, nobody there adds a link. isJobBoard (the app's equal copy) plus job
  // words in the host name, or a job path with a job title. Not spam: it is just not a site to pitch or learn from.
  // a job word in the host name ("career" alone is not one: fastlanecareer.com is a blog about prices) counts with a job / employer path, or
  // on its own when only the host is known (OK.badHost); jobber.com (field-service software) is not a job site
  const JOB_LABEL = /jobs|^job(?!ber)|job$|hiring|recruit|remoteok|remotive/;
  const jobPage = (u, title) => { const h = hostOf(u) || String(u || '').toLowerCase().replace(/^www\./, '').replace(/\/.*/, ''), p = /:\/\//.test(u || '') ? pathOf(u) : '';
    return isJobBoard(u, title) || (h.split('.').slice(0, -1).some(l => JOB_LABEL.test(l)) ? !p || p === '/' || /\/(?:@|employers?\/|compan(?:y|ies)\/|hiring\/|jobs?\/|careers?\/|internships?\/)/i.test(p + '/')
      : /\/(?:hiring|internships?)\//i.test(p) && /\b(?:intern|hiring|jobs?)\b/i.test(title || '')); };
  // G18-1 (2026-10-12, the accuracy set): a SEARCH-RESULTS page of someone else's site. Its content is whatever was typed into a search box,
  // it is noindex or canonicalised away on most sites, and Google passes nothing from it — yet robuta.com/?q=business+impact came back as
  // techand.ai's best link (SEO value 57, above OpenPeppol's members list at 35) because only whois / stats / valuation hosts counted as
  // scrapers. The shapes: a path segment "search" / "suche" / "recherche" / "busca" (/search, /en/search/), a search script
  // (/search.php, /results.aspx), or a query that carries the search term (?q= / ?s= / ?query= / ?search= / ?keyword= / ?term= / ?k=).
  // Query keys only, never a value, and only on a whole key, so ?qid=, ?src= and ?ref= are not searches. The caller decides what to do with
  // it (Parse Backlinks labels such a page "scraper" when nothing ties the host to our topics, so LK.values' cap of 5 applies).
  const SEARCH_PATH = /(^|\/)(search|searchresults|suche|recherche|busca|buscar|zoeken)(\/|\.(php|html?|aspx?|jsp)$|$)/i;   // "results" alone is left out on purpose: /results/ is a real page on plenty of sites
  const SEARCH_Q = /^(q|s|k|kw|query|search|searchterm|search_term|searchword|keyword|keywords|term|suche|wd)$/i;
  const isSearchPage = (u) => { const s = String(u || '').trim(); if (!s) return false;
    const noHost = s.replace(/^[a-z][a-z0-9+.-]*:\/\/[^\/?#]*/i, ''); const i = noHost.indexOf('?');
    const path = (i < 0 ? noHost : noHost.slice(0, i)).replace(/#.*$/, '');
    if (SEARCH_PATH.test(path)) return true;
    if (i < 0) return false;
    return noHost.slice(i + 1).replace(/#.*$/, '').split('&').some(kv => kv.includes('=') && SEARCH_Q.test(kv.split('=')[0]) && kv.split('=').slice(1).join('=').length > 0); };
  // press-release wires: a competitor's link there is a paid release (usually nofollow), not a site to pitch (live finding 2026-10-08:
  // prnewswire.co.uk and kyodonewsprwire.jp ranked among techand.ai's top gap prospects once Ahrefs DR was on)
  const WIRE = /(^|\.)(prnewswire|businesswire|globenewswire|einpresswire|einnews|accesswire|newswire|prweb|prlog|openpr|newsfilecorp|issuewire|presswire|kyodonewsprwire|marketwired|newsdirect|pressat|24-7pressrelease|prunderground|send2press|realwire|pressebox|presseportal|newsvoir|prfire|cision)\.[a-z.]+$/i;
  const isWire = (d) => WIRE.test(String(d || '').toLowerCase().replace(/^www\./, ''));
  const domainKind = (d, site) => { const x = String(d || '').toLowerCase().replace(/^www\./, ''); if (!x) return 'unknown'; if (site && sameSite(x, site)) return 'self'; for (const [k, re] of KIND) if (re.test(x)) return k; return 'web'; };
  // A link's value on three scales, 0-100 each (a link can matter for one and not the others):
  // - seo: what it passes in search. Weighted signals (authority 30, relevance 20, traffic of the linking page 15, placement 10, editorial
  //   integrity 10, cleanliness 10, anchor 5) times hard gates — a lost link, a noindex page or a canonical pointing elsewhere passes (almost)
  //   nothing; rel nofollow / ugc / sponsored are hints (partial weight). Missing inputs count as average.
  // - referral: the visits it sends (GA4 referral sessions a year; key events add).
  // - brand: earned media and sources AI assistants cite (editorial / press / resource / listing, AI-cited domains, authority).
  // authority: DataForSEO rank 0-1000 (or a Tranco position); relevance 0-1 (Link Analyst 0-3 / 3, else topic words); link_type from the analyst.
  function values(l) {
    const clamp = (x) => Math.max(0, Math.min(1, x));
    const auth = Math.max(l.authority > 0 ? clamp((Number(l.authority) - 40) / 520) : 0, l.tranco > 0 ? clamp(1 - Math.log10(Number(l.tranco)) / 6.2) * 0.9 : 0);
    const authKnown = l.authority > 0 || l.tranco > 0;
    const rel = l.relevance == null || l.relevance === '' ? 0.5 : clamp(Number(l.relevance));
    const visits = Number(l.visits) || 0, kw = Number(l.page_keywords) || 0;
    const traffic = kw > 0 ? clamp(Math.log10(1 + kw) / 2.5) : visits > 0 ? 0.5 : 0.2;
    // client reports 2026-11-11 (188): a row an index named with no page we ever read (no address, no visits, never found) is not an average
    // link: its placement and editorial weight are unknown, so they count below average (devaicon: 775 such rows reached 50 and filled "Best")
    const unseen = !l.from_url && !(Number(l.visits) > 0) && l.verify !== 'found';
    const place = unseen ? 0.4 : ({ content: 1, body: 0.65, sidebar: 0.4, nav: 0.3, footer: 0.2, comment: 0.1 }[l.placement || 'body'] ?? 0.6);
    const editorial = (unseen ? 0.6 : 1) * (l.original === false ? 0.4 : 1) * (Number(l.sitewide) >= 20 ? 0.5 : 1) * (['guest_post', 'sponsored'].includes(l.link_type) ? 0.4 : 1);
    const clean = clamp(1 - (Number(l.spam) || 0) / 100) * (Number(l.outbound) > 150 ? 0.5 : Number(l.outbound) > 60 ? 0.8 : 1);
    const anchor = l.anchor_kind === 'money' && rel < 0.5 ? 0.2 : 1;
    let seo = 100 * (0.3 * (authKnown ? auth : 0.15) + 0.2 * rel + 0.15 * traffic + 0.1 * place + 0.1 * editorial + 0.1 * clean + 0.05 * anchor);
    const gate = (l.status === 'lost' ? 0 : 1)   // a link missed once (at risk) keeps its value until a second miss confirms the loss
      * (l.noindex ? 0.1 : 1) * (l.canonical_elsewhere ? 0.3 : 1)
      * (l.kind === 'social' ? 0.3 : ({ follow: 1, redirect: 0.8, ugc: 0.3, nofollow: 0.3, sponsored: 0.15 }[l.rel] ?? 0.8));   // social profile links are nofollow; a rel nobody checked yet counts 0.8
    seo *= gate;
    const cap = { scraper: 5, spam: 0, directory: 40, profile: 35, comment: 15, forum: 50 }[l.link_type || ''];
    if (cap != null) seo = Math.min(seo, cap);
    const keyEvents = Number(l.key_events) || 0;
    const referral = visits > 0 ? Math.min(100, 22 * Math.log10(1 + visits) + (keyEvents > 0 ? 15 + 10 * Math.log10(1 + keyEvents) : 0)) : 0;
    const earned = { editorial: 1, press: 1, resource: 0.8, listing: 0.85, partner: 0.6, forum: 0.45, profile: 0.35, directory: 0.3 }[l.link_type || ''] ?? (l.kind === 'social' ? 0.3 : l.placement === 'content' ? 0.5 : 0.25);
    const brand = l.link_type === 'spam' || l.link_type === 'scraper' ? 0 : Math.min(100, 100 * (0.55 * earned + 0.25 * (authKnown ? auth : 0.15) + (l.ai_cited ? 0.25 : 0)));
    return { seo: Math.round(seo), referral: Math.round(referral), brand: Math.round(brand) };
  }
  const quality = (l) => values(l).seo;
  // anchor kinds (a money-keyword anchor from an off-topic page is a flag; branded / URL / generic anchors are natural)
  const anchorKind = (anchor, domain, brands = []) => { const a = String(anchor || '').toLowerCase().trim(); if (!a || /^\[image\]/.test(a)) return 'image_or_empty';
    const label = String(domain || '').toLowerCase().replace(/^www\./, '').split('.')[0];
    if (a.includes(String(domain).toLowerCase()) || /^(https?:\/\/|www\.)/.test(a)) return 'url';
    if ((label.length >= 4 && a.replace(/[^a-z0-9]/g, '').includes(label)) || brands.some(b => b && a.includes(String(b).toLowerCase()))) return 'brand';
    if (/^(click here|here|this|read more|more|website|link|source|visit( site| website)?|learn more|this article|this post|view|official site|homepage)$/.test(a)) return 'generic';
    return 'money'; };
  // ---- footprint gate (D3, 2026-10-11) ----
  // Link farms sell the same page on many domains: one PBN network linked techand.ai from 16 domains with one path (/all/2835/13.html) and
  // one anchor ("High Quality Dofollow Backlinks DA 50 PA 40 Premium PBN Network Service …"), some on casino hosts; the index flagged 4 and
  // the other 12 ranked above peppol.org as "best links" (live 2026-10-11). A cluster is: the same page path or the same keyword anchor on 3+
  // referring sites, an anchor or page title that advertises link selling or gambling, a gambling host, or a page path shared with such a
  // page. Members get link_type "spam" (SEO and brand value 0), stay out of best links, alerts and impact tracking and go on the disavow
  // candidates (review-only). Bounds: a path with one plain segment (/partners, /links) or made of generic words (/en/partners) never
  // clusters, nor do brand / URL / generic anchors or anchors under 4 words (every partner page and every brand mention would); an anchor
  // that is one of the site's own page titles is a citation, not a footprint. One list of link-selling words for every consumer (SPAM_RE).
  const SPAM_RE = /\b(?:pbn|private blog network|buy (?:cheap |quality |high[- ]quality )?(?:backlinks?|links?)|backlinks? (?:service|package|for sale|provider)|dofollow (?:backlinks?|links?)|high[- ]quality (?:backlinks?|links?)|link ?farms?|guest post services?|link building services?|da ?\d{1,2}\W{0,3}pa ?\d{1,2}|casinos?|betting|slots?|gambling|poker|jackpot|sportsbook|bookmakers?|porn|xxx|viagra|cialis|payday loans?|escorts?|essay writing)\b/i;
  // BL-C (contract 4, part 4 of the backlinks audit): a SOLD-LINK ADVERT that names the client's domain inside its text ("Premium Link Building
  // Services to Help devaicon.com Websites Rank Higher", 496 devaicon.com rows; "High Quality Dofollow Backlinks DA 50 PA 40 Premium PBN Network
  // Service devaicon.com Rank First Page ...", 31). anchorKind read the domain and called it a naked web address ("url"): 540 rows. It is an
  // advert: at least three words of its own besides the domain and the link-selling words (SPAM_RE) or the advert words below.
  const SOLD_AD = /\b(?:premium|backlinks?|dofollow|rank (?:higher|first)|first page|da ?\d{1,2}|pa ?\d{1,2}|seo (?:services?|packages?)|telegram|whatsapp|niche edits?|guest posts?)\b/i;
  const soldAnchor = (anchor, domain) => { const a = String(anchor || '').toLowerCase().replace(/\s+/g, ' ').trim(); const d = String(domain || '').toLowerCase().replace(/^www\./, '');
    if (!a || !d || !a.includes(d)) return false;
    const rest = a.split(d).join(' ').replace(/https?:\/\/|www\./g, ' ').replace(/\s+/g, ' ').trim();
    if (rest.split(' ').filter(w => /[a-z]/.test(w)).length < 3) return false;
    return SPAM_RE.test(rest) || SOLD_AD.test(rest); };
  const GAMBLING = /casino|poker|gambl|jackpot|sportsbook|bookmaker|roulette|blackjack|baccarat|betwinner|1xbet|mostbet|melbet|parimatch|bet365|betway|unibet|bwin|slotgacor/i;   // unambiguous substrings only ("alphabet" is not a bet)
  const isGambling = (d) => { const x = String(d || '').toLowerCase().replace(/^www\./, ''); return GAMBLING.test(x) || x.split(/[.-]/).some(t => /^(bets?|betting|slots?|lotto|lottery|toto|togel|judi|gacor)$/.test(t)); };
  const GENERIC = /^(en|de|fr|es|it|ar|nl|pt|ru|zh|ja|blog|news|partners?|links?|resources?|clients?|about|about-us|directory|members?|sponsors?|vendors?|tools?|category|tag|page|pages|home|contact|sitemap|index|posts?|articles?|press|media|portfolio|services?|products?|solutions?|team|company)$/;
  const footPath = (u) => { const p = String(u || '').replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase().replace(/\/index\.(html?|php)$/, ''); const seg = p.split('/').filter(Boolean);
    if (!seg.length || seg.every(x => GENERIC.test(x)) || (seg.length === 1 && !/\d/.test(p))) return ''; return p; };
  // rows: anything with ref_domain (or from_url), from_url, anchor and page_title / title. Returns Map ref_domain → reason.
  function footprints(rows, opts = {}) {
    const out = new Map(); const set = (d, why) => { if (d && !out.has(d)) out.set(d, why); };
    const titles = (opts.titles || []).map(t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim()).filter(t => t.length >= 8);
    const items = []; const byPath = new Map(), byAnchor = new Map();
    for (const r of rows || []) { if (!r) continue; const d = String(r.ref_domain || refKey(hostOf(r.from_url)) || '').toLowerCase(); if (!d) continue;
      const path = footPath(r.from_url); const a = String(r.anchor || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const ak = a && a.split(' ').length >= 4 && anchorKind(a, opts.domain || '', opts.brands || []) === 'money' && !titles.some(t => t.includes(a) || a.includes(t)) ? a : '';
      items.push({ d, path, ak, r });
      if (path) { if (!byPath.has(path)) byPath.set(path, new Set()); byPath.get(path).add(d); }
      if (ak) { if (!byAnchor.has(ak)) byAnchor.set(ak, new Set()); byAnchor.get(ak).add(d); } }
    for (const [p, ds] of byPath) if (ds.size >= 3) for (const d of ds) set(d, 'the same page path on ' + ds.size + ' sites (' + p.slice(0, 60) + ')');
    for (const [a, ds] of byAnchor) if (ds.size >= 3) for (const d of ds) set(d, 'the same keyword anchor on ' + ds.size + ' sites ("' + a.slice(0, 60) + '")');
    for (const x of items) { const txt = String(x.r.anchor || '') + ' | ' + String(x.r.page_title || x.r.title || '');
      if (opts.domain && soldAnchor(x.r.anchor, opts.domain)) set(x.d, 'a sold-link advert that names your site ("' + String(x.r.anchor || '').replace(/\s+/g, ' ').slice(0, 60) + '")');
      else if (SPAM_RE.test(txt)) set(x.d, 'the anchor or page title sells links or gambling ("' + String(x.r.anchor || x.r.page_title || x.r.title || '').replace(/\s+/g, ' ').slice(0, 60) + '")');
      else if (isGambling(x.d)) set(x.d, 'a gambling site'); }
    for (const [p, ds] of byPath) if (ds.size >= 2 && [...ds].some(d => out.has(d))) for (const d of ds) set(d, 'shares its page path with a link-farm page (' + p.slice(0, 60) + ')');
    return out;
  }
  // client reports 2026-11-11 (section 188, devaicon.com: 774 of 1,289 rows): an AUTOMATIC REPORT PAGE (a site checker / WHOIS / "worth" /
  // trust checker on an established domain, or a name made of SEO-tool words on a new cheap ending that only a link index has named and our
  // own check never found a link on). Every site gets hundreds; Google ignores them. Same rule as the app (app/shared/src/backlinks.ts
  // isAutoReportSite); keep the two equal.
  const AR_CHEAP_TLD = new Set(['shop', 'store', 'site', 'online', 'website', 'space', 'xyz', 'top', 'icu', 'click', 'link', 'fun', 'buzz', 'monster', 'cfd', 'sbs', 'cyou', 'bond', 'quest', 'rest', 'lol', 'pw', 'cam', 'bar', 'mom', 'vip', 'win', 'bid', 'loan', 'work', 'party']);
  const AR_TOOL_WORD = /seo|traffic|backlink|rank|serp|visit|audit|analy[sz]|metric|stat|report|monitor|check|crawl|index|domain|url|page|site|web|link|organic|keyword|score|worth|value|bot|hits|click|track|insight|spy|lookup|search|position|authority|referr|views?|boost|signal|scan|tool|data|info|trend|rate|test|review|list|dir|catalog|submit/;
  // review D11: a token counts only as a whole part of the name (followed by a dot or a hyphen), so worthington.edu, informer.ae,
  // valuationexperts.com, webrankinfo.com or builtwithdesign.co are not report pages; the bare words worth / informer / valuation are gone
  const AR_REPORT_HOST = /(^|[.-])(whois|who\.is|siteprice|sitestats?|site-?info|hypestat|similarsites?|sitelike|sitesimilar|websiteoutlook|statshow|domaintools|robtex|builtwith|urlscan|siteindices|dnslytics|ipaddress|host\.io|domainbigdata|webstatsdomain|siteliner|rank2traffic|websiteinformer|traffic-?estimate|seo-?analy[sz]er|seositecheckup|sitechecker|domainstats|scamadviser|scam-?detector|trustscam|isitlegit|urlvoid|siteadvisor|scamdoc|gridinsoft)(?=[.-])/;
  const isAutoReport = (domain, row) => { const d = String(domain || '').toLowerCase().trim().replace(/^www\./, '').replace(/\.$/, ''); if (!d) return false; const r = row || {};
    if (Number(r.visits) > 0 || /\.(?:edu|gov|mil|ac\.[a-z]{2}|edu\.[a-z]{2}|gov\.[a-z]{2})$/.test(d)) return false;   // review D11: real people came, or a public body
    if (AR_REPORT_HOST.test(d)) return true;
    const dot = d.lastIndexOf('.'); if (dot < 0) return false;
    let src = r.sources; if (typeof src === 'string') { try { src = JSON.parse(src); } catch (e) { src = src.split(/[,\s]+/); } }
    const onlyIndex = Array.isArray(src) && src.length > 0 && src.every(x => String(x) === 'dfs');
    return AR_CHEAP_TLD.has(d.slice(dot + 1)) && AR_TOOL_WORD.test(d.slice(0, dot)) && onlyIndex && r.verify !== 'found' && !(Number(r.visits) > 0); };
  // ---- CR17-E (client report 2026-11-17, devaicon.com C4; build section 195): what a WON link is ----
  // Live, three "links won this month" were domain collisions: a bebee.com job listing that names the client (a Search Console sample row,
  // no address of ours, never read by us), another bebee page, and github.com/hassan1818 (a developer's profile, nofollow) matched to a
  // github.com prospect about an Open edX theme. Nobody had been written to. The rule now, one for every path (Backlink Monitor, Link
  // Builder, Reply Reader, the app): a link counts as WON only when (1) we contacted that site (contacted_at: our sender, or "I sent it
  // myself" in the app), (2) our own reading found a link to the client's host on a page of that site, and (3) that page passes the junk
  // gates below. A clean link nobody asked for is "already links to you" (the Backlinks page's business, never a link-building result);
  // a link on a junk page is "found, low value". A won link turns lost when its ledger row is lost (two misses).
  // Job boards and job pages: a scraped listing names the employer, nobody there adds a link (bebee "Machine Learning Engineer - DEVAICON").
  const JOB_HOST = /(^|\.)(bebee|indeed|glassdoor|rozee|naukri|naukrigulf|bayt|monster|ziprecruiter|jooble|careerjet|simplyhired|wuzzuf|gulftalent|mustakbil|jobstreet|seek|reed|totaljobs|stepstone|dice|jobrapido|adzuna|neuvoo|careerbuilder|jobsdb|laimoon|workable|recruitee|smartrecruiters|greenhouse|lever|wellfound)\.[a-z.]+$|^(jobs|careers)\.[a-z0-9-]+\.[a-z.]+$/;
  const JOB_PATH = /(^|\/)(jobs?|job-listings?|vacanc(?:y|ies)|careers?\/jobs?)(\/|$)/i;
  const JOB_TITLE = /\b\d+\+?\s+[^|]{0,60}\bjobs?\b|\bjobs?\s*(?:\||$)|\bjobs? in\b|\bhiring\b|\bvacanc(?:y|ies)\b|\bapply now\b|\|\s*bebee\b/i;
  const pathOf = (u) => String(u || '').replace(/^[a-z][a-z0-9+.-]*:\/\/[^\/?#]*/i, '').replace(/[?#].*$/, '');
  const isJobBoard = (u, title) => { const h = hostOf(u) || String(u || '').toLowerCase().replace(/^www\./, '').replace(/[\/?#].*$/, ''); if (!h) return false;
    if (JOB_HOST.test(h)) return true;
    const path = /^[a-z][a-z0-9+.-]*:\/\//i.test(String(u || '')) ? pathOf(u) : '';
    return (/(^|\.)linkedin\.[a-z.]+$/.test(h) && /^\/jobs(\/|$)/i.test(path)) || (JOB_PATH.test(path) && JOB_TITLE.test(String(title || ''))); };
  // A profile on a platform (a person's or a company's own page there) or anything on a code host: the page belongs to whoever posted it,
  // so a link there is theirs to keep, not a placement anyone won (github.com/hassan1818, linkedin.com/in/..., medium.com/@...).
  const PROFILE = [
    [/(^|\.)(github\.com|gitlab\.com|bitbucket\.org|sourceforge\.net)$/, /./, 'a code host'],
    [/(^|\.)linkedin\.[a-z.]+$/, /^\/(in|pub|company|school|showcase)\//i, 'a profile'],
    [/(^|\.)(x\.com|twitter\.com|facebook\.com|instagram\.com|tiktok\.com|threads\.net|pinterest\.[a-z.]+|behance\.net|dribbble\.com|about\.me|linktr\.ee|producthunt\.com)$/, /^\/[^\/]+\/?$|^\/@/, 'a profile'],
    [/(^|\.)medium\.com$/, /^\/@/, 'a profile'], [/(^|\.)youtube\.com$/, /^\/(@|channel\/|c\/|user\/)/i, 'a channel page'],
    [/(^|\.)reddit\.com$/, /^\/(u|user)\//i, 'a profile'], [/(^|\.)quora\.com$/, /^\/profile\//i, 'a profile'], [/(^|\.)stackoverflow\.com$/, /^\/users\//i, 'a profile'],
    [/(^|\.)crunchbase\.com$/, /^\/person\//i, 'a profile'], [/(^|\.)dev\.to$/, /^\/[^\/]+\/?$/, 'a profile'],
  ];
  const profilePage = (u) => { const h = hostOf(u); if (!h) return ''; const path = pathOf(u) || '/';
    for (const [hr, pr, what] of PROFILE) if (hr.test(h) && pr.test(path)) return what + ' on ' + regDomain(h);
    return ''; };
  // the one junk gate for a page that links to the client (o: a ledger row or a fresh reading: ref_domain, from_url, page_title, link_type,
  // noindex, canonical_elsewhere, sources, verify, visits; opts.farms: LK.footprints' map) -> '' or the reason in plain words
  function junkLink(o, opts = {}) {
    const r = o || {}; const url = String(r.from_url || r.url || ''); const d = String(r.ref_domain || refKey(hostOf(url)) || '').toLowerCase();
    if (r.link_type === 'spam' || (opts.farms && opts.farms.has && opts.farms.has(d))) return 'a link-farm or spam page';
    if (r.link_type === 'scraper' || isScraper(d) || isAutoReport(d, r)) return 'an automatic report page';
    if (isGambling(d)) return 'a gambling site';
    if (isWire(d)) return 'a press-release wire';
    if (isInfra(d)) return 'a hosting or link-shortener page';
    const dump = linkDump(d, url, [r.anchor, r.page_title || r.title].filter(Boolean).join(' ')); if (dump) return dump;   // LG-FX M1: the one link-dump rule
    const kind = domainKind(d); if (['search', 'ai', 'mail', 'tool'].includes(kind)) return 'not a website page';
    if (jobPage(url || d, r.page_title || r.title)) return 'a job listing';   // LG-FX: + job words in the host, job paths with a job title
    const prof = profilePage(url); if (prof) return prof;
    if (isSearchPage(url)) return "a search-results page of someone else's site";
    if (r.noindex === true || r.noindex === 'true') return 'a page search engines are told not to index';
    if (r.canonical_elsewhere === true || r.canonical_elsewhere === 'true') return 'a page that points search engines to another address';
    return '';
  }
  // o: { prospect: { prospect_domain, status, contacted_at, won_at, verified_at, type, source_url }, rows: ledger rows (any site; filtered here),
  //      site: the client's domain, reading: a fresh LK.verify result with its url (optional), contacted: true when the caller knows we wrote
  //      (optional), won_url: the page the won link was found on (the Link Builder's checks.won.url; else the prospect's source_url), farms, now,
  //      max_age_days (a ledger reading older than this is not evidence, default 35) }
  // -> { state: won | already_links | low_value | lost | not_found, won, contacted, reason, url, rel, gone, before_contact }
  // FX-LINKS (review R2, 2026-11-18):
  //  * M1: a won link is `lost` only when the ledger row of THE WON PAGE is lost (the Backlink Monitor's own two-miss rule on that page) and it
  //    was lost AFTER the win; a lost row of another page of the domain, or one lost before the win (the reason we pitched "restore the
  //    link"), is not about this link. A link never confirmed by our check (a person's claim, verified_at empty) cannot be lost either.
  //  * L3: a link the ledger saw before anyone wrote to them is `already_links` (not a result), except for a pitch to restore a link (type
  //    lost) and for a prospect that was already won or lost (its win stands while the link is there; a lost one comes back when found).
  //  * L1: `gone` says every ledger row of the domain to us is lost: a stale reading (older than max_age_days) is "read again", never "gone".
  function wonCheck(o) {
    const x = o || {}; const p = x.prospect || {}; const site = String(x.site || '').toLowerCase().replace(/^www\./, '');
    const pd = String(p.prospect_domain || '').toLowerCase().replace(/^www\./, ''); const key = refKey(pd), reg = regDomain(pd);
    const contacted = !!x.contacted || !!String(p.contacted_at || '').trim();
    const now = x.now ? new Date(x.now).getTime() : Date.now(); const maxAge = (Number(x.max_age_days) || 35) * 864e5;
    const ofSite = (r) => { const rd = String(r.ref_domain || '').toLowerCase(); const h = hostOf(r.from_url || r.url); return !!pd && (rd === key || (!!reg && regDomain(rd) === reg) || (!!h && (sameSite(h, reg) || refKey(h) === key))); };
    const mine = (x.rows || []).filter(r => r && ofSite(r));
    const toUs = (u) => !!site && sameSite(hostOf(u), site);
    const fresh = (r) => { const t = Date.parse(r.verified_at || r.last_seen || ''); return !Number.isFinite(t) || now - t <= maxAge; };
    const was = String(p.status || '');
    const ct = Date.parse(String(p.contacted_at || ''));
    // L3: when the ledger first saw this page link to us (a fresh reading takes the ledger row of the same page)
    const firstSeen = (e) => { const own = Date.parse(String(e.first_seen || '')); if (Number.isFinite(own)) return own;
      const u = normUrl(e.from_url || e.url || ''); const r = u ? mine.find(m => normUrl(m.from_url) === u && m.status !== 'lost') : null; return r ? Date.parse(String(r.first_seen || '')) : NaN; };
    const beforeContact = (e) => { if (!Number.isFinite(ct) || ['won', 'lost'].includes(was) || String(p.type || '') === 'lost') return false; const f = firstSeen(e); return Number.isFinite(f) && f < ct - 864e5; };
    const ev = [];
    if (x.reading && x.reading.verify === 'found') ev.push({ ...x.reading, from_url: x.reading.url || x.reading.from_url || '', ref_domain: key, page_title: x.reading.title || x.reading.page_title || '' });
    for (const r of mine) if (r.status !== 'lost' && r.verify === 'found' && toUs(r.to_url) && fresh(r)) ev.push(r);
    const judged = ev.map(e => ({ e, junk: junkLink(e, { farms: x.farms }) }));
    const clean = judged.find(j => !j.junk);
    const toUsRows = mine.filter(r => !r.to_url || toUs(r.to_url));
    const gone = toUsRows.length > 0 && toUsRows.every(r => r.status === 'lost');
    if (clean) {
      const early = contacted && beforeContact(clean.e);
      const won = contacted && !early;
      return { state: won ? 'won' : 'already_links', won, contacted, gone: false, before_contact: early,
        reason: won ? 'our check found your link on their page' : early ? 'they linked to you before anyone wrote to them: not a link-building result' : 'they link to you, but nobody was written to: not a link-building result',
        url: String(clean.e.from_url || ''), rel: String(clean.e.rel || '') };
    }
    if (judged.length) return { state: 'low_value', won: false, contacted, gone: false, before_contact: false, reason: 'a link to you is there, but on ' + judged[0].junk + ': it does not count', url: String(judged[0].e.from_url || ''), rel: String(judged[0].e.rel || '') };
    if (was === 'won' && String(p.verified_at || '').trim()) {
      const wonUrl = normUrl(x.won_url || p.source_url || ''); const wonT = Date.parse(String(p.won_at || p.verified_at || ''));
      const lostT = (r) => Date.parse(String(r.lost_at || r.verified_at || r.last_seen || ''));
      const about = mine.filter(r => r.status === 'lost' && (!r.to_url || toUs(r.to_url)) && (wonUrl ? normUrl(r.from_url) === wonUrl : gone) && (!Number.isFinite(wonT) || (Number.isFinite(lostT(r)) && lostT(r) > wonT)));
      const lost = about[0];
      if (lost) return { state: 'lost', won: false, contacted, gone, before_contact: false, reason: 'the link is gone (' + String(lost.lost_reason || 'missing twice').replace(/_/g, ' ') + ')', url: String(lost.from_url || ''), rel: '' };
    }
    return { state: 'not_found', won: false, contacted, gone, before_contact: false, reason: 'no link to you was found on their pages', url: '', rel: '' };
  }
  // FX-LINKS (review R2 M2, 2026-11-18): a note a PERSON wrote on a prospect ("who you contacted, replies, follow-up dates") is never
  // overwritten by the engine or the app: our own line goes after it, behind "Our check: ", and replaces only our earlier line. A note that is
  // ours (empty, or one of the sentences the engine / the app write) is replaced as before.
  const NOTE_MARK = '\nOur check: ';
  const SYS_NOTE = /^(not a won link:|won \d{4}-\d\d-\d\d|won again \d{4}|they link(ed)? to you|a link to you is there|no link to you|our check found|sent by you from your own e-mail|you said the link is live|not a fit \(marked|the AI question|the draft written for them earlier was withdrawn|the link builder writes to them|set aside:|found again)/i;
  const personNote = (n) => { const t = String(n || '').split(NOTE_MARK)[0].trim(); return !!t && !SYS_NOTE.test(t); };
  const noteWith = (old, add, max = 300) => {
    const own = String(old || '').split(NOTE_MARK)[0].trim(); const a = String(add || '').trim();
    if (!personNote(own)) return a.slice(0, max);
    if (!a) return own.slice(0, Math.max(max, own.length));
    return own.length + NOTE_MARK.length + a.length <= max ? own + NOTE_MARK + a : own.length + NOTE_MARK.length + 20 <= max ? own + NOTE_MARK + a.slice(0, max - own.length - NOTE_MARK.length) : own;   // the person's text is never cut
  };
  return { hopOf, absUrl, soldAnchor, isJobBoard, profilePage, junkLink, linkDump, jobPage, wonCheck, noteWith, personNote, text, ent, attr, hostOf, regDomain, isSuffix, refKey, sameSite, isInfra, isScraper, isAutoReport, isSearchPage, isWire, normUrl, cleanUrl, placementAt, anchorPlacements, linksTo, pageFacts, contextAt, challenge, emailsIn, verify, mention, domainKind, quality, values, anchorKind, SPAM_RE, isGambling, footPath, footprints };
})();

// ---- outreach kit (v4.13 Link Builder, LINK_BUILDER_SPEC.md; inlined after the link kit): contacts, qualification, topic fit, our page and
// the link text to ask for. Regex only (the n8n sandbox has no URL / DOM).
// ---- C-2 / C-8 (re-rating 2026-10-17): one answer to "is this site a rival?", for every path that labels a site a PR target or a prospect ----
// The 2026-10-17 run told the customer to "ask the editor of flick.network to add Tech& to this list" (AI Growth) ten minutes after the AI
// visibility run listed flick.network among "businesses AI recommends instead of you", while the Link Builder refused the same site as a
// competitor; AI visibility labelled erp-dubai.ae ("ERPNext Implementation Partner in UAE & Dubai") and penieltech.com ("Odoo
// Implementation in Umm Al Quwain") "site (PR target)" and wrote them as prospects; the Link Builder qualified erp-dubai.ae, penieltech.com,
// halsimplify.com (HAL ERP) and pactsoft.ae (named by the AI answers as "PACT REVENU") as `needs_contact`. Four paths, four rival sets.
// This kit is the shared part, inlined by itself into AI Metrics and through the outreach kit (OK) everywhere else:
//  * RV.set(...)        - one rival set: the declared competitors, the businesses AI names (the Answer Analyst's `ai_brands:` aliases, the
//                         stored `rival_sources_json` / `competitors_json`), and the sites that outrank you (stored SERP competitors).
//                         `business` rivals (declared, named by AI, or selling what you sell) are never a pitch, not even their own
//                         "best X" list - a competitor ranks itself first and does not add you; a SERP-only rival (a publisher that
//                         outranks you) keeps the old rule: its list page is still fair to pitch.
//  * RV.providerOf(...) - a site that sells your CATEGORY whatever product names it uses: its page title, URL or its own about / contact
//                         text says "<category word> <provider word>" ("ERPNext Implementation Partner", "Odoo Implementation", "ERP
//                         Software", "IT Company"). The services list of a site names products (Azure, Dynamics 365 Finance …), which is
//                         why the service-overlap rule never matched an ERP or e-invoicing implementer that names other products.
//                         A roundup ("Top 10 …", "Best …") and a directory of providers (plural: "Service Providers", "Partners") is
//                         not a provider claim.
// ---- KW-COMP (2026-10-21, K6 / A-24 / RV-6): who is a COMPETITOR, one answer for research, the ladder and the full report ----
// Research took its competitors from ONE results page and its #2 was a job board (naukrigulf.com): 545 of 1,168 pool keywords came from
// job and directory sites. On 2026-10-21 the set held help.ardoq.com and job boards again. The leaders (Semrush, Ahrefs) pick organic
// competitors by keyword OVERLAP. A competitor here is a business that ranks for several of the client's in-topic keywords and sells
// something comparable; never a job board, directory, marketplace, review site, news or media site, government or free-zone authority,
// search engine, social network, Q&A site, the help / docs / community pages of another product, a course provider, an encyclopedia, a
// global platform, a "top 10 companies" list, or the client itself.
//  * CMP.kindOf(domain, url, title, snippet) -> { kind, label, by: 'host' | 'result' }: 'business' when nothing rules it out.
//    A HOST kind (naukrigulf.com, help.ardoq.com, difc.ae) rules the whole domain out; a RESULT kind (a jobs page, a list article, a
//    course page on an ordinary business domain) only means that one result is no evidence of competing.
//  * CMP.select({ serps: [{ keyword, items }], declared, own_domain, n, boost }) -> { picked, excluded, too_few, serps_read, note }
//    Scores each business by how many of the results pages the run already bought it appears in, weighted by position. With three or more
//    pages read a business must appear on at least two ("several of your keywords"). The competitors the owner declared stay first.
//    Nothing here buys anything.
const CMP = (() => {
  const S = (v) => String(v == null ? '' : v);
  // KIT-LINEAR (2026-11-18, CodeQL on PR #71): s cut at the first of `chars` with no line break after it, which is exactly
  // s.replace(/[chars].*$/, '') in one pass (that pattern backtracks over every "#" of "####...\n": quadratic on a crafted address)
  const cutTail = (s, chars) => { let i = s.length; while (i > 0 && !'\n\r\u2028\u2029'.includes(s[i - 1])) i--;
    for (; i < s.length; i++) if (chars.includes(s[i])) return s.slice(0, i); return s; };
  const host = (h) => cutTail(S(h).toLowerCase().trim().replace(/^[a-z]+:\/\//, '').replace(/^www\d?\./, ''), '/?#:').replace(/\.$/, '');
  const reg = (h) => { const x = host(h); const p = x.split('.').filter(Boolean); if (p.length <= 2) return x;
    const sl = p.slice(-2).join('.'); return /^(co|com|org|net|gov|ac|edu|ltd|plc|sch|nic|mil|gob|gouv)\.[a-z]{2}$/.test(sl) ? p.slice(-3).join('.') : sl; };
  const LABEL = { you: 'your own site', job: 'job board', directory: 'business directory', marketplace: 'marketplace or freelance platform',
    review: 'review or comparison site', media: 'news or media site', gov: 'government or free-zone authority', search: 'search engine',
    social: 'social network', qa: 'Q&A site or forum', help: 'help, docs or community pages of another product', education: 'course or education provider',
    reference: 'encyclopedia or reference site', platform: 'global software platform', list: 'list of companies, not a seller', business: 'business', unknown: 'unreadable address' };
  // the name, then only a public suffix (indeed.com, uk.indeed.com, indeed.ae, x.co.uk): a business's own subdomain "connect.acme.com" is not "connect"
  // KIT-LINEAR: a host list is read label by label, never built into a pattern: test(h) is true when the host ends in one of `names` as
  // whole labels, then one public ending (SUF_ONE or two letters) and an optional two-letter country. The same answer as the pattern
  // /(^|\.)(names)\.(?:com|net|org|co|io|ai|info|biz|me|tv|ly|app|fyi|news|[a-z]{2})(?:\.[a-z]{2})?$/ it replaces (CR17 CodeQL test).
  const SUF_ONE = new Set(['com', 'net', 'org', 'co', 'io', 'ai', 'info', 'biz', 'me', 'tv', 'ly', 'app', 'fyi', 'news']);
  const cc2 = (l) => /^[a-z]{2}$/.test(l);
  const alt = (names) => { const set = new Set(names); const most = Math.max(1, ...names.map(n => n.split('.').length));
    return { names, test: (h) => { const p = String(h).split('.');
      for (const k of [1, 2]) {   // the ending: one label, or one label plus a two-letter country
        const e = p.length - k; if (e < 1 || !(SUF_ONE.has(p[e]) || cc2(p[e])) || (k === 2 && !cc2(p[e + 1]))) continue;
        for (let j = 1; j <= most && j <= e; j++) if (set.has(p.slice(e - j, e).join('.'))) return true;
      }
      return false; } }; };
  // host lists: the name before the public suffix, any country ending (indeed.com, indeed.ae)
  const HOSTS = [
    ['search', alt(['google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'yandex', 'ask', 'ecosia', 'naver', 'brave'])],
    ['social', alt(['linkedin', 'facebook', 'instagram', 'twitter', 'x', 'tiktok', 'youtube', 'youtu', 'pinterest', 'threads', 'snapchat', 'vimeo', 'telegram', 't', 'whatsapp', 'slideshare', 'scribd'])],
    ['qa', alt(['reddit', 'quora', 'stackoverflow', 'stackexchange', 'superuser', 'serverfault', 'answers', 'discord', 'spiceworks'])],
    ['job', alt(['naukrigulf', 'naukri', 'indeed', 'glassdoor', 'bayt', 'monster', 'monstergulf', 'foundit', 'gulftalent', 'ziprecruiter', 'jooble', 'careerjet',
      'simplyhired', 'wellfound', 'laimoon', 'drjobpro', 'jobsdb', 'jobstreet', 'seek', 'reed', 'totaljobs', 'careerbuilder', 'rozee', 'dubaicareers', 'gulfjobs', 'naukrigulf', 'akhtaboot', 'tanqeeb', 'wuzzuf', 'payscale', 'salary', 'levels'])],
    ['review', alt(['g2', 'capterra', 'getapp', 'softwareadvice', 'trustradius', 'trustpilot', 'peerspot', 'softwaresuggest', 'gartner', 'sitejabber', 'saashub',
      'alternativeto', 'producthunt', 'selecthub', 'financesonline', 'comparably', 'reviews', 'softwareworld', 'crozdesk', 'technologyadvice'])],
    ['directory', alt(['clutch', 'themanifest', 'goodfirms', 'sortlist', 'designrush', 'techbehemoths', '2gis', 'yellowpages', 'yelp', 'crunchbase', 'dnb', 'zoominfo',
      'kompass', 'hidubai', 'uaeyp', 'serchen', 'topdevelopers', 'itfirms', 'appfutura', 'f6s', 'owler', 'cbinsights', 'tracxn', 'pitchbook', 'dubaidirectory',
      'uaecompanies', 'yello', 'cybo', 'tradeindia', 'europages', 'expertmarket', 'agencyspotter', 'upcity', 'bark', 'thumbtack', 'emiratesyellowpages'])],
    ['marketplace', alt(['upwork', 'fiverr', 'freelancer', 'toptal', 'peopleperhour', 'guru', 'amazon', 'noon', 'daraz', 'ebay', 'alibaba', 'aliexpress', 'dubizzle',
      'bayut', 'propertyfinder', 'appsource.microsoft', 'apps.shopify', 'marketplace.microsoft', 'aws.amazon', 'apps.odoo', 'play.google', 'apps.apple'])],
    ['media', alt(['khaleejtimes', 'gulfnews', 'thenationalnews', 'thenational', 'arabianbusiness', 'zawya', 'gulfbusiness', 'emirates247', 'wam', 'bloomberg', 'reuters',
      'forbes', 'forbesmiddleeast', 'cnbc', 'bbc', 'cnn', 'nytimes', 'theguardian', 'businessinsider', 'techcrunch', 'wired', 'zdnet', 'computerweekly', 'itp', 'economymiddleeast',
      'wamda', 'medium', 'substack', 'entrepreneur', 'inc', 'fastcompany', 'venturebeat', 'techradar', 'theverge', 'engadget', 'mashable', 'hbr', 'techtarget', 'cio',
      'computerworld', 'infoworld', 'analyticsinsight', 'towardsdatascience', 'kdnuggets', 'marktechpost', 'abcmoney', 'ft', 'wsj', 'economist', 'aljazeera', 'alarabiya',
      'skynewsarabia', 'albayan', 'alkhaleej', 'emaratalyoum', 'gitex', 'menabytes', 'magnitt', 'smeadvisor', 'cxotoday', 'datacenterdynamics', 'itnewsafrica', 'tahawultech'])],
    ['reference', alt(['wikipedia', 'wikihow', 'wikidata', 'britannica', 'investopedia', 'merriam-webster', 'dictionary', 'thefreedictionary', 'wiktionary', 'statista'])],
    ['education', alt(['coursera', 'udemy', 'edx', 'simplilearn', 'greatlearning', 'mygreatlearning', 'upgrad', 'udacity', 'datacamp', 'skillshare', 'pluralsight',
      'euro-training', 'usaii', 'iabac', 'knowledgehut', 'edureka', 'intellipaat', 'futurelearn', 'khanacademy', 'britishcouncil', 'emeritus', 'classcentral', 'w3schools'])],
    // free zones and authorities of the UAE (a business sets up THROUGH them; they compete with no one), plus the region's tax portals
    ['gov', alt(['difc', 'dmcc', 'dafz', 'jafza', 'rakez', 'ifza', 'meydanfz', 'shams', 'adgm', 'dso', 'dwtc', 'kezad', 'saif-zone', 'srtip', 'hfz', 'dic', 'dubaiinternetcity',
      'dubaicommercity', 'fujairahfreezone', 'ajmanfreezone', 'uaqftz', 'adafz', 'twofour54', 'dubaichamber', 'abudhabichamber', 'sharjahchamber', 'ded', 'dubaided', 'tamm',
      'u', 'zatca', 'mof', 'mohre', 'dubai', 'abudhabi', 'investindubai', 'gdrfad', 'moec', 'tdra',
      // KWL-RES D10: government foundations and initiatives (dubaifuture.ae was a ladder's #1 "competitor"); the title rule below finds the rest
      'dubaifuture', 'digitaldubai', 'smartdubai', 'dub', 'dubaiai', 'museumofthefuture', 'mbrf', 'mbrsg', 'adio', 'dubaiaicampus', 'aiseer'])],
    ['platform', alt(['microsoft', 'dynamics', 'office', 'apple', 'oracle', 'sap', 'salesforce', 'hubspot', 'ibm', 'aws', 'azure', 'github', 'gitlab', 'atlassian', 'zoho',
      'shopify', 'wix', 'wordpress', 'squarespace', 'adobe', 'openai', 'nvidia', 'meta', 'notion', 'odoo', 'intuit', 'quickbooks', 'xero', 'netsuite', 'workday', 'servicenow', 'cloudflare'])],
  ];
  const HELP_SUB = /^(help|support|docs|doc|documentation|kb|knowledge|knowledgebase|community|communities|techcommunity|academy|developer|developers|dev|learn|forum|forums|answers|faq|status|wiki|careers|jobs|training|university|partners?)\./;
  const kindOfHost = (domainOrUrl, own) => {
    const h = host(domainOrUrl); if (!h || !/\./.test(h)) return 'unknown';
    const o = host(own); if (o && (h === o || h.endsWith('.' + o) || reg(h) === reg(o))) return 'you';
    if (/(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h)) return 'gov';
    if (/(^|\.)(edu|ac)\.[a-z]{2}$/.test(h) || /\.edu$/.test(h)) return 'education';
    for (const [k, re] of HOSTS) if (re.test(h)) return k;
    if (HELP_SUB.test(h) && h.split('.').length >= 3) return 'help';
    const lab = reg(h).split('.')[0];
    if (/(jobs|careers|recruit|vacanc|hiring)/.test(lab)) return 'job';
    if (/(freezone|free-zone|freezon)/.test(lab) || /^[a-z]{2,10}fz$/.test(lab)) return 'gov';
    if (/(news|times|magazine|herald|tribune|gazette|journal|chronicle|insider|digest|money)$/.test(lab) || /^(the)?news/.test(lab)) return 'media';
    if (/(directory|yellowpages|listings?)$/.test(lab) || /^(top|best)(firms|companies|agencies|developers|vendors)/.test(lab)) return 'directory';
    if (/(university|college|institute|academy|school)$/.test(lab) || /^(university|college)/.test(lab)) return 'education';
    return 'business';
  };
  // what ONE result is, on an ordinary business domain: a jobs page, a list of companies, a course page (the domain may still compete elsewhere)
  const JOB_T = /\b(jobs?|vacanc(?:y|ies)|careers?|hiring|recruit\w*|salar(?:y|ies)|job openings?)\b/i;
  const JOB_AR = /(وظائف|وظيفة|رواتب|توظيف)/;
  const LIST_T = /\b(?:top|best|leading)\s+(?:\d+\s+)?[\w\s&.,-]{0,50}?\b(?:companies|firms|agencies|providers|consultants|consultancies|partners|vendors|developers|integrators|implementers|tools)\b|\b\d+\s+(?:best|top|leading)\b|\blist of\b|\btop\s*\d+\b/i;
  // the address of a list article: /rankings/..., /top-10-ai-consulting-companies, /blog/ai-companies-in-dubai (r04: consultancy-me.com, leewayhertz.com)
  const LIST_P = /\/(?:rankings?\/|[^\/?#]*\b(?:top|best)-(?:\d+-)?[^\/?#]*(?:companies|firms|agencies|providers|consultants|consultancies|vendors|partners|developers|tools)\b|[^\/?#]*\b(?:companies|firms|agencies)-in-)/;   // not "consultants-in-dubai": that is a vendor's own service page (hlbhamt.com)
  const LIST_AR = /(أفضل\s*(?:\d+\s*)?شركات|قائمة)/;   // KIT-LINEAR: \s*\d*\s* (two space runs side by side) backtracked on long space runs
  const COURSE_T = /\b(course|courses|certification (?:course|program(?:me)?|exam|training)|certificate program(?:me)?|bootcamp|diploma|program fee|enrol(?:l|ment)?|syllabus|curriculum|online training)\b/i;
  const COURSE_AR = /(دورة|دورات|شهادة معتمدة)/;
  const kindOfResult = (url, title, snippet) => {
    const t = S(title); const u = S(url).toLowerCase(); const p = u.replace(/^[a-z]+:\/\/[^\/]+/, '');
    if (JOB_T.test(t) || JOB_AR.test(t) || /\/(jobs?|careers?|vacanc\w*)(\/|$|-|\?)/.test(p)) return 'job';
    if (LIST_T.test(t) || LIST_AR.test(t) || LIST_P.test(p)) return 'list';
    if (COURSE_T.test(t) || COURSE_AR.test(t) || /\/(courses?|certifications?|training-courses?)(\/|$|-)/.test(p)) return 'education';
    return 'business';
  };
  // KWL-RES D10 (2026-10-21 live keyword test, exec 125): dubaifuture.ae (Dubai Future Foundation) was the ladder's top competitor: no host list
  // can name every authority, foundation, council or chamber, but their own results say what they are. A NAMED body ("Dubai Future Foundation",
  // "Roads and Transport Authority", "UAE Cyber Security Council", "Dubai Chamber") in the title, or a snippet that calls the site a government
  // entity / initiative, rules the whole domain out (a business result that merely mentions government work is not one: the name must end in
  // the word, or the snippet must say the site is the government's).
  // the name must be a whole segment of the title (the site name before or after "|", " - ", ":"), so a case study titled "How we helped
  // the Roads and Transport Authority" on a business's site is not read as the authority's own page
  const GOV_NAME_SEG = /^(?:the\s+)?(?:[A-Z][\w'&.-]*\s+(?:(?:of|and|for|the|de)\s+)?){1,6}(?:Foundation|Authority|Council|Chamber(?: of Commerce(?: and Industry)?)?|Municipality)(?:\s*\([A-Z]{2,6}\))?$|^(?:the\s+)?(?:Ministry|Government) of\s+[A-Z][\w\s&'-]{1,60}$/;
  // KIT-LINEAR: the parts of a title around "|" (any spaces) and a spaced " - ", " \u2013 ", " \u2014 ", " : ", exactly what
  // split(/\s+[|\u2013\u2014:-]\s+|\s*\|\s*/) gives, in one pass (that pattern re-read every space of a long run from each space)
  const isWs = (c) => /\s/.test(c);
  const titleParts = (t) => { const out = []; const n = t.length; let seg = '', i = 0;
    const skipWs = (k) => { while (k < n && isWs(t[k])) k++; return k; };
    while (i < n) {
      if (t[i] === '|') { out.push(seg); seg = ''; i = skipWs(i + 1); continue; }
      if (isWs(t[i])) { const j = skipWs(i);
        if (j < n && (t[j] === '|' || ('\u2013\u2014:-'.includes(t[j]) && j + 1 < n && isWs(t[j + 1])))) { out.push(seg); seg = ''; i = skipWs(j + 1); continue; }
        seg += t.slice(i, j); i = j; continue; }
      seg += t[i]; i++;
    }
    out.push(seg); return out; };
  const GOV_NAME_T = { test: (t) => titleParts(S(t)).map(x => x.trim()).filter(Boolean).some(x => GOV_NAME_SEG.test(x)) };
  const GOV_SNIP = /\b(?:(?:a|an|the)\s+(?:federal|government|governmental|public)\s+(?:entity|initiative|agency|body|authority|department|foundation|organi[sz]ation|program(?:me)?|platform)|government[- ](?:owned|backed|led|initiative|entity)|established by (?:the )?(?:government|(?:an? |royal |emiri )?decree|law)|chamber of commerce|ministry of)\b/i;
  const govSignal = (title, snippet) => GOV_NAME_T.test(S(title)) || GOV_SNIP.test(S(title) + ' ' + S(snippet));
  const kindOf = (domain, url, title, snippet, own) => {
    const hk = kindOfHost(domain || url, own);
    if (hk !== 'business') return { kind: hk, label: LABEL[hk] || hk, by: 'host' };
    if (govSignal(title, snippet)) return { kind: 'gov', label: LABEL.gov, by: 'host' };
    const rk = kindOfResult(url, title, snippet);
    return { kind: rk, label: LABEL[rk] || rk, by: rk === 'business' ? '' : 'result' };
  };
  const weight = (p) => { const n = Number(p) || 99; return n <= 10 ? +(1 - (n - 1) * 0.07).toFixed(2) : n <= 20 ? 0.25 : n <= 30 ? 0.1 : 0; };
  const listOf = (v) => (Array.isArray(v) ? v : S(v).split(/[,;\n]+/)).map(host).filter(Boolean);
  const select = (o) => {
    o = o || {}; const own = host(o.own_domain); const n = Math.max(1, Number(o.n) || 3);
    const serps = (Array.isArray(o.serps) ? o.serps : []).filter(s => s && Array.isArray(s.items) && s.items.some(x => x && (!x.type || x.type === 'organic')));
    const read = serps.length;
    const cand = new Map(); const excl = new Map();
    // KWL-RES D10: a domain one of whose results names it a government body is a government body on every results page
    const govRegs = new Set(); for (const s of serps) for (const it of s.items) { if (!it || (it.type && it.type !== 'organic')) continue; const h = host(it.domain || it.url);
      if (h && kindOfHost(h, own) === 'business' && govSignal(it.title, it.description || it.snippet)) govRegs.add(reg(h)); }
    serps.forEach((s, si) => {
      const kw = S(s.keyword).trim();
      const seenHere = new Set();
      for (const it of s.items) {
        if (!it || (it.type && it.type !== 'organic')) continue;
        const h = host(it.domain || it.url); if (!h) continue;
        const pos = Number(it.rank_group || it.rank_absolute || it.rank || it.position) || 99;
        const k0 = kindOf(h, it.url, it.title, it.description || it.snippet, own);
        const k = (k0.kind === 'business' || k0.by === 'result') && govRegs.has(reg(h)) ? { kind: 'gov', label: LABEL.gov, by: 'host' } : k0;
        const d = k.by === 'host' ? (k.kind === 'gov' && govRegs.has(reg(h)) ? reg(h) : h) : reg(h);
        if (k.kind === 'you') continue;
        if (k.kind !== 'business') {
          const e = excl.get(d) || { domain: d, kind: k.kind, label: k.label, by: k.by, seen_in: 0, best_position: 99, example: '', kinds: {} };
          e.best_position = Math.min(e.best_position, pos);
          e.kinds[k.kind] = (e.kinds[k.kind] || 0) + 1;
          if (!seenHere.has('x:' + d)) { e.seen_in++; seenHere.add('x:' + d); }
          if (!e.example) e.example = S(it.title).replace(/\s+/g, ' ').trim().slice(0, 90) + (kw ? ' (for "' + kw + '")' : '');
          excl.set(d, e); continue;
        }
        if (seenHere.has(d)) continue; seenHere.add(d);
        const c = cand.get(d) || { domain: d, serps: 0, score: 0, best_position: 99, keywords: [] };
        const b = typeof o.boost === 'function' ? (Number(o.boost(it, d)) || 1) : 1;
        c.serps++; c.score = +(c.score + weight(pos) * b).toFixed(3); c.best_position = Math.min(c.best_position, pos);
        if (kw && c.keywords.length < 6) c.keywords.push(kw + ' #' + pos);
        cand.set(d, c);
      }
    });
    // a domain with result-level exclusions AND a counting appearance is a business: its list / jobs page is not held against it
    for (const d of cand.keys()) { const e = excl.get(d); if (e && e.by === 'result') excl.delete(d); }
    for (const e of excl.values()) if (e.by === 'result') { const top = Object.entries(e.kinds).sort((a, b) => b[1] - a[1])[0]; e.kind = top[0]; e.label = LABEL[e.kind] || e.kind; }
    const minSerps = read >= 3 ? 2 : 1;
    const ev = (c) => read <= 1 ? 'ranks #' + c.best_position + (c.keywords[0] ? ' for "' + c.keywords[0].replace(/ #\d+$/, '') + '"' : '') + ' (the only results page read)'
      : 'ranks for ' + c.serps + ' of your ' + read + ' keywords (best #' + c.best_position + ')';
    const ranked = [...cand.values()].sort((a, b) => b.score - a.score || b.serps - a.serps || a.best_position - b.best_position || a.domain.localeCompare(b.domain));
    const too_few = ranked.filter(c => c.serps < minSerps).map(c => ({ domain: c.domain, serps: c.serps, why: 'seen on only ' + c.serps + ' of your ' + read + ' results pages' }));
    const fromSerps = ranked.filter(c => c.serps >= minSerps);
    // the owner's own list first: kept unless the address itself is a job board, a directory, an authority… (said, not silently dropped)
    const declared = []; const declaredRefused = [];
    for (const d0 of [...new Set(listOf(o.declared))]) {
      const hk = kindOfHost(d0, own); if (hk === 'you') continue;
      const d = hk === 'business' || hk === 'unknown' ? reg(d0) : d0;
      if (hk !== 'business' && hk !== 'unknown') { declaredRefused.push({ domain: d, kind: hk, label: LABEL[hk], by: 'host', seen_in: 0, example: 'you named it as a competitor, but it is a ' + LABEL[hk] }); continue; }
      if (declared.some(x => x.domain === d)) continue;
      const c = cand.get(d);
      declared.push({ domain: d, source: 'declared', serps: c ? c.serps : 0, of: read, score: c ? c.score : 0, best_position: c ? c.best_position : null,
        keywords: c ? c.keywords : [], evidence: 'declared by you as a competitor' + (c ? '; ' + ev(c) : read ? '; not seen on the ' + read + ' results page(s) read' : '') });
    }
    const picked = [...declared, ...fromSerps.filter(c => !declared.some(x => x.domain === c.domain))
      .map(c => ({ domain: c.domain, source: 'results', serps: c.serps, of: read, score: c.score, best_position: c.best_position, keywords: c.keywords, evidence: ev(c) }))].slice(0, Math.max(n, declared.length));
    const excluded = [...declaredRefused, ...[...excl.values()].sort((a, b) => b.seen_in - a.seen_in || a.best_position - b.best_position || a.domain.localeCompare(b.domain))]
      .map(({ kinds, ...e }) => e);
    const exText = excluded.slice(0, 6).map(e => e.domain + ' (' + e.label + ')').join(', ');
    const note = !read
      ? (declared.length ? 'No results page was read on this run, so only the competitor(s) you declared are used: ' + declared.map(d => d.domain).join(', ') + '.'
        : 'No results page was read on this run and you declared no competitor, so no competitor was used.')
      : (declared.length ? declared.length + ' competitor(s) you declared, then ' : '')
        + (read === 1 ? (picked.length > declared.length ? 'the businesses on Google\'s results page for "' + S(serps[0].keyword) + '"' : 'no other business on Google\'s results page for "' + S(serps[0].keyword) + '"')
          + ' (one results page only, so this is a thin read)'
          : picked.length > declared.length ? 'the businesses that rank for the most of your ' + read + ' keywords on the results pages this run read' : 'no other business ranked often enough on the ' + read + ' results pages read')
        + (minSerps > 1 ? '; a business must rank for at least ' + minSerps + ' of them' : '')
        + (exText ? '. Passed over: ' + exText : '') + '.';
    return { picked, excluded: excluded.slice(0, 20), too_few: too_few.slice(0, 10), serps_read: read, min_serps: minSerps, note };
  };
  // ---- CR17-F (2026-11-17, client report C5, build section 196): ONE role per site, for every screen and every engine path ----
  // devaicon.com saw LinkedIn, Clutch and edX called "a competing site of yours" (the Link Builder), and SAP, Salesforce and Oracle as the
  // businesses AI recommends instead of it (AI visibility), while the keyword research labelled the same hosts a platform, a directory and an
  // education site. Five kits held five host lists (_ki.js, _rivals.js, _ai_entities.js, _link_kit.js and this one) and the consumers that put
  // the word "competitor" on screen used the weakest. CMP.role is the one answer; every list below is the union of theirs (the harness holds
  // each kit's list to it, scenarios_cr17_f.js CR17F1).
  //  * CMP.role(host, ctx) -> { role, class, by, reason, words }
  //    role: competitor (sells a comparable service, or chosen by the client), listing (directories, review sites, marketplaces: a place to be
  //    listed, never a rival), also_ranks (platforms, social networks, publishers, education portals, Q&A, code hosts: they rank, they compete
  //    for no customer), authority (government, regulators, standards bodies), software (a maker of software the buyer may consider, named by
  //    AI or ranking: SAP, Salesforce, Zapier), your_platform (the maker of the platform the client builds on, named by its own services:
  //    Microsoft for a Dynamics partner, openedx.org for an Open edX shop), not_competitor (the client said so), you, unknown.
  //    ctx: { own_domain, services, topics, principals, chosen, declared, not_competitors, overrides: { host: 'chosen' | 'not_competitor' },
  //           ki: { host: KI class }, url }. The client's word wins (chosen, then not_competitor), then the platform the client builds on,
  //    then the host lists, then the KI class read from evidence, then the host's own name; a host nothing rules out is a business: competitor.
  //  * CMP.partnerDirectory(url) - a principal's partner / marketplace directory (openedx.org/partners, microsoftpartners.microsoft.com,
  //    appsource.microsoft.com): a place to be listed, whoever's site it is on.
  //  * CMP.listPage(title, url) - a page that lists companies ("AI / Automation Agencies in Pakistan", "/agencies/..."), beyond "best" / "top".
  //  * CMP.oneList({ declared, ki_rows, not_competitors, own_domain, max }) - THE competitor list of a site: what the client declared in Site
  //    settings, plus what it chose on the Competitors page, minus what it marked not a competitor (or dismissed there). Monitors and the app
  //    read this one list.
  //  * CMP.LEFT_OUT - the reason codes (and plain words) of a prospect the competitor gate leaves out; the Link Builder stores the code.
  const RX = alt;   // the role lists use the one host-list reader above (KIT-LINEAR)
  const ROLE_LISTS = {
    // makers of software a buyer may consider (KI PLATFORM_HOSTS / PRINCIPALS, AIE PLATFORMS, CMP platform): never a competitor of a services firm
    software: RX(['microsoft', 'dynamics', 'office', 'azure', 'sap', 'oracle', 'netsuite', 'salesforce', 'hubspot', 'zoho', 'odoo', 'infor', 'epicor', 'ifs', 'unit4', 'sage', 'acumatica',
      'syspro', 'xero', 'quickbooks', 'intuit', 'freshbooks', 'tally', 'tallysolutions', 'workday', 'servicenow', 'shopify', 'magento', 'adobe', 'atlassian', 'notion', 'slack', 'zapier', 'make',
      'monday', 'asana', 'trello', 'clickup', 'airtable', 'freshworks', 'freshdesk', 'zendesk', 'pipedrive', 'intercom', 'mailchimp', 'dropbox', 'box', 'docusign', 'stripe', 'paypal',
      'twilio', 'okta', 'bitrix24', 'insightly', 'keap', 'sugarcrm', 'vtiger', 'creatio', 'openai', 'anthropic', 'nvidia', 'ibm', 'aws', 'apple', 'meta', 'canva', 'figma', 'uipath',
      'automationanywhere', 'blueprism', 'n8n', 'moodle', 'openedx', 'axim', 'totara', 'docebo', 'talentlms', 'cornerstoneondemand', 'wave', 'cloudflare', 'mulesoft', 'tableau', 'qlik',
      'snowflake', 'databricks', 'elastic', 'mongodb', 'redhat', 'vmware', 'cisco', 'google']),
    // places to be listed (CMP directory / review / marketplace, KI DIRECTORY_HOSTS, AIE DIRECTORY, RV NOT_RIVAL directories)
    listing: RX(['clutch', 'themanifest', 'goodfirms', 'sortlist', 'designrush', 'techbehemoths', 'topdevelopers', 'itfirms', 'appfutura', 'f6s', 'g2', 'capterra', 'getapp', 'softwareadvice',
      'trustradius', 'trustpilot', 'peerspot', 'softwaresuggest', 'gartner', 'saashub', 'alternativeto', 'producthunt', 'selecthub', 'financesonline', 'softwareworld', 'crozdesk',
      'technologyadvice', 'appvizer', 'softwarefinder', 'softwareconnect', 'top10erp', 'erpfocus', 'upcity', 'agencyspotter', 'expertise', 'yelp', 'yell', 'yellowpages', '2gis', 'crunchbase',
      'zoominfo', 'dnb', 'kompass', 'hidubai', 'uaeyp', 'serchen', 'bark', 'thumbtack', 'rightfirms', 'techreviewer', 'vendorland', 'builtin', 'zoftwarehub', 'sitejabber', 'comparably',
      'reviews', 'owler', 'cbinsights', 'tracxn', 'pitchbook', 'dubaidirectory', 'uaecompanies', 'yello', 'cybo', 'tradeindia', 'europages', 'expertmarket', 'emiratesyellowpages',
      'selectedfirms', 'featuredcustomers', 'justdial', 'sulekha', 'businesslist', 'ensun', 'wadline', 'softwarereviews', 'sourceforge', 'dubizzle', 'upwork', 'fiverr', 'freelancer',
      'toptal', 'peopleperhour', 'guru', 'appsource.microsoft', 'marketplace.microsoft', 'microsoftpartners.microsoft', 'apps.shopify', 'apps.odoo', 'itprofiles', 'brandmentions', 'connect', 'expatwoman']),
    // they rank, they compete for no customer (CMP social / qa / reference / education / media / search / job, KI PLATFORM_HOSTS publishers and
    // code hosts, KI MEDIA_HOSTS, AIE MEDIA / SOCIAL / RESEARCH, LK social, RV NOT_RIVAL social / news)
    also_ranks: RX(['linkedin', 'lnkd', 'facebook', 'fb', 'instagram', 'twitter', 'x', 'tiktok', 'youtube', 'youtu', 'pinterest', 'threads', 'snapchat', 'vimeo', 'telegram', 'whatsapp',
      'slideshare', 'scribd', 'issuu', 'reddit', 'quora', 'stackoverflow', 'stackexchange', 'superuser', 'serverfault', 'discord', 'spiceworks', 'tumblr', 'medium', 'substack',
      'github', 'gitlab', 'bitbucket', 'npmjs', 'readthedocs', 'wordpress', 'blogspot', 'wix', 'weebly', 'squarespace', 'fandom', 'wikipedia', 'wikimedia', 'wikihow', 'wikidata',
      'britannica', 'investopedia', 'merriam-webster', 'dictionary', 'statista', 'researchgate', 'academia', 'sciencedirect', 'springer', 'ieee', 'arxiv', 'mdpi', 'ncbi',
      'forrester', 'idc', 'mckinsey', 'bcg', 'bain', 'business', 'khaleej', 'marketsandmarkets', 'mordorintelligence', 'grandviewresearch', 'frost',
      'coursera', 'udemy', 'edx', 'simplilearn', 'greatlearning', 'mygreatlearning', 'upgrad', 'udacity', 'datacamp', 'skillshare', 'pluralsight', 'edureka', 'intellipaat',
      'futurelearn', 'khanacademy', 'classcentral', 'w3schools', 'emeritus', 'knowledgehut',
      'google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'yandex', 'ecosia', 'brave', 'chatgpt', 'perplexity', 'gemini', 'claude',
      'indeed', 'glassdoor', 'naukri', 'naukrigulf', 'bayt', 'monster', 'gulftalent', 'rozee', 'mustakbil', 'wuzzuf', 'bebee', 'ziprecruiter', 'jooble',
      'gulfnews', 'khaleejtimes', 'thenationalnews', 'thenational', 'zawya', 'arabianbusiness', 'gulfbusiness', 'reuters', 'bloomberg', 'forbes', 'forbesmiddleeast', 'cnbc', 'bbc', 'cnn',
      'ft', 'wsj', 'techcrunch', 'entrepreneur', 'economist', 'businessinsider', 'arabnews', 'timesofindia', 'dawn', 'tribune', 'propakistani', 'techjuice', 'techradar', 'pcmag', 'zdnet',
      'cio', 'computerweekly', 'itpro', 'techtarget', 'wired', 'theverge', 'engadget', 'mashable', 'venturebeat', 'inc', 'fastcompany', 'hbr', 'nytimes', 'theguardian', 'itp',
      'economymiddleeast', 'wamda', 'magnitt', 'cxotoday', 'tahawultech', 'menabytes', 'analyticsinsight', 'towardsdatascience', 'kdnuggets', 'marktechpost', 'erpresearch',
      'erpsoftwareblog', 'msdynamicsworld', 'dynamicscommunity', 'technologyevaluation', 'panorama-consulting', 'erpnews', 'tradearabia', 'emirates247', 'wam', 'albayan', 'alkhaleej',
      'argaam', 'saudigazette', 'nerdwallet', 'aljazeera', 'alarabiya', 'about', 'linktr', 'carrd', 'bio', 'beacons']),
    // regulators and public bodies whose addresses do not end in .gov (KI GOV_HOSTS, AIE GOV, CMP gov)
    authority: RX(['centralbank', 'cbuae', 'ico', 'fca', 'cma', 'sbp', 'secp', 'pta', 'fbr', 'sama', 'zatca', 'rbi', 'sebi', 'ecb', 'europa', 'edpb', 'vara', 'dfsa', 'fsra',
      'tdra', 'citra', 'qcb', 'cbb', 'cbo', 'cbk', 'mas', 'bnm', 'bis', 'imf', 'worldbank', 'oecd', 'who', 'difc', 'adgm', 'dmcc', 'dafz', 'dafza', 'jafza', 'rakez', 'dso', 'ifza', 'shams',
      'kezad', 'dwtc', 'dubaichamber', 'abudhabichamber', 'dubaided', 'saifzone', 'ajmanfreezone', 'fujairahfreezone', 'hamriyahfz', 'mof', 'mohre', 'u', 'ai.gov', 'peppol', 'openpeppol', 'w3', 'iso',
      // CR26-R (section 209): the regulators of CMP.REGULATORS that were not here yet (one list: a regulator is always an authority)
      'qfcra', 'bankofengland', 'ofcom', 'cnil', 'bafin', 'finma', 'dataprotection', 'uaelegislation']),
    // global consultancies and the Big Four: they sell IT and AI consulting, so they compete (class enterprise; owner decision, HANDOFF_F.md)
    enterprise: RX(['deloitte', 'pwc', 'kpmg', 'ey', 'accenture', 'capgemini', 'cognizant', 'infosys', 'wipro', 'tcs', 'hcltech', 'kearney', 'protiviti', 'grantthornton', 'bdo'])
  };
  // the platform a client builds on, named by its own services (the KI table of principals, kept in step by CR17F1)
  const PRINCIPALS = [
    { re: /\b(microsoft|dynamics|d365|business central|power platform|power bi|power apps|power automate|fabric|copilot|azure|sharepoint|office 365|microsoft 365|m365|navision|nav|great plains|dynamics gp|dynamics ax)\b/i,
      hosts: ['microsoft.com', 'dynamics.com', 'microsoft.ae', 'azure.com', 'powerbi.com', 'powerplatform.com', 'office.com', 'microsoftonline.com', 'windows.net', 'sharepoint.com'] },
    { re: /\bopen ?edx\b/i, hosts: ['openedx.org', 'axim.org', 'edx.readthedocs.io', 'openedx.atlassian.net'] },
    { re: /\bodoo\b/i, hosts: ['odoo.com'] }, { re: /\bsap\b|s\/?4 ?hana/i, hosts: ['sap.com'] }, { re: /\bsalesforce\b/i, hosts: ['salesforce.com'] },
    { re: /\bhubspot\b/i, hosts: ['hubspot.com'] }, { re: /\bzoho\b/i, hosts: ['zoho.com'] }, { re: /\bnetsuite\b/i, hosts: ['netsuite.com', 'oracle.com'] },
    { re: /\boracle\b/i, hosts: ['oracle.com'] }, { re: /\bsage\b/i, hosts: ['sage.com'] }, { re: /\bshopify\b/i, hosts: ['shopify.com'] },
    { re: /\baws\b|amazon web services/i, hosts: ['aws.amazon.com', 'amazonaws.com'] }, { re: /\bgoogle cloud\b|\bgcp\b/i, hosts: ['cloud.google.com'] },
    { re: /\bgoogle workspace\b/i, hosts: ['workspace.google.com'] }, { re: /\bpeppol\b/i, hosts: ['peppol.org', 'peppol.eu'] },
    { re: /\bmoodle\b/i, hosts: ['moodle.org', 'moodle.com'] }, { re: /\bservicenow\b/i, hosts: ['servicenow.com'] }, { re: /\bacumatica\b/i, hosts: ['acumatica.com'] },
    { re: /\bwordpress\b/i, hosts: ['wordpress.org', 'wordpress.com'] }, { re: /\bmagento\b|adobe commerce/i, hosts: ['magento.com', 'adobe.com'] }
  ];
  // a software maker COMPETES with a client that sells the same kind of software (Odoo for a Dynamics 365 ERP partner, SAP and Oracle for an
  // Odoo partner, Zoho Payroll for a payroll firm: harness accuracy set ai_entities.json T06 T13 T30); for anyone else (an AI or software
  // services firm named next to SAP and Salesforce in an AI-automation answer) it is a software maker. A client "sells" a category when two of
  // its services name it (or one of three or fewer); with no services known nothing can be judged and the maker stays a competitor, as before.
  const SOFT_CAT = {
    erp: { client: /\b(?:erp|dynamics 365|d365|business central|navision|nav|great plains|dynamics (?:gp|ax|nav)|finance (?:&|and) operations|odoo|netsuite|sap|acumatica|sage|syspro|epicor|infor|tally|zoho books|erpnext)\b/i,
      makers: RX(['sap', 'oracle', 'netsuite', 'odoo', 'sage', 'xero', 'quickbooks', 'intuit', 'tally', 'tallysolutions', 'infor', 'epicor', 'ifs', 'unit4', 'acumatica', 'syspro', 'workday', 'microsoft', 'dynamics', 'zoho', 'freshbooks']) },
    crm: { client: /\b(?:crm|salesforce|hubspot|customer engagement|dynamics 365 sales|pipedrive|zoho crm|sugarcrm)\b/i,
      makers: RX(['salesforce', 'hubspot', 'pipedrive', 'freshworks', 'zendesk', 'sugarcrm', 'vtiger', 'creatio', 'bitrix24', 'insightly', 'keap', 'zoho', 'microsoft', 'dynamics', 'oracle', 'sap']) },
    lms: { client: /\b(?:lms|open ?edx|moodle|learning management|e-?learning platform|docebo|totara)\b/i,
      makers: RX(['moodle', 'openedx', 'axim', 'docebo', 'totara', 'talentlms', 'cornerstoneondemand']) },
    payroll: { client: /\b(?:payroll|wps|hr software|hrms|hcm)\b/i, makers: RX(['zoho', 'sage', 'xero', 'quickbooks', 'intuit', 'workday', 'sap', 'oracle']) },
    ecommerce: { client: /\b(?:shopify|magento|woocommerce|e-?commerce platform)\b/i, makers: RX(['shopify', 'magento', 'adobe', 'wix', 'squarespace', 'bigcommerce']) }
  };
  const clientCats = (ctx) => { const o = ctx || {}; const sv = [].concat(o.services || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).filter(Boolean);
    if (!sv.length) return null; const out = new Set();
    for (const [k, c] of Object.entries(SOFT_CAT)) { const n = sv.filter(x => c.client.test(x)).length; if (n >= 2 || (n >= 1 && sv.length <= 3)) out.add(k); }
    return out; };
  const sellsSameSoftware = (h, ctx) => { const cats = clientCats(ctx); if (cats === null) return true; for (const k of cats) if (SOFT_CAT[k].makers.test(h)) return true; return false; };
  const ROLES = ['competitor', 'listing', 'also_ranks', 'authority', 'software', 'your_platform', 'not_competitor', 'you', 'unknown'];
  // the words a client reads for each role (Rankings "Above you", AI visibility, the Link Builder's left-out list)
  const ROLE_WORDS = { competitor: 'a competitor', listing: 'a directory or list where companies are listed', also_ranks: 'a platform or publisher that also ranks',
    authority: 'a government or public body', software: 'a software maker', your_platform: 'the maker of the platform you work with', not_competitor: 'not a competitor (your choice)',
    you: 'your own site', unknown: 'not a web address' };
  // KI classes -> roles (the KI page's evidence, when the caller has it)
  const KI_ROLE = { direct: 'competitor', adjacent: 'competitor', principal: 'your_platform', directory: 'listing', publisher_list: 'listing', platform: 'also_ranks', media: 'also_ranks',
    education: 'also_ranks', job_board: 'also_ranks', government: 'authority' };
  // CMP host kinds -> roles
  const KIND_ROLE = { job: 'also_ranks', directory: 'listing', review: 'listing', marketplace: 'listing', media: 'also_ranks', gov: 'authority', search: 'also_ranks', social: 'also_ranks',
    qa: 'also_ranks', reference: 'also_ranks', education: 'also_ranks', help: 'also_ranks', platform: 'software' };
  const listOfH = (v) => (Array.isArray(v) ? v : S(v).split(/[,;\n]+/)).map(x => host(x && typeof x === 'object' ? (x.domain || x.host || x.comp_domain) : x)).filter(Boolean);
  const sameOrSub = (h, d) => !!d && (h === d || h.endsWith('.' + d) || reg(h) === reg(d));
  const principalHosts = (ctx) => { const o = ctx || {}; const txt = [].concat(o.services || [], o.topics || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).join(' | ');
    const out = new Set(listOfH(o.principals)); for (const p of PRINCIPALS) if (p.re.test(txt)) p.hosts.forEach(x => out.add(x)); return [...out]; };
  // a principal's partner / app directory: a place to be listed, whoever's site it is on
  const PARTNER_HOST = /^(microsoftpartners\.microsoft\.com|appsource\.microsoft\.com|marketplace\.microsoft\.com|partner\.microsoft\.com|partners\.salesforce\.com|appexchange\.salesforce\.com|ecosystem\.hubspot\.com|apps\.odoo\.com|apps\.shopify\.com|partnerfinder\.sap\.com|aws\.amazon\.com\/partners|marketplace\.zoho\.com)/;
  const PARTNER_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:partners?|partner-directory|find-a-partner|partner-finder|service-providers|providers|marketplace|solution-providers)(?:\/|$|\?)/i;
  const partnerDirectory = (url) => { const u = S(url).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, ''); if (!u) return false;
    if (PARTNER_HOST.test(u)) return true; const p = u.replace(/^[^\/?#]+/, '') || '/'; return PARTNER_PATH.test(p); };
  // a page that lists companies: CMP's list rule, or a plural seller noun as its head ("AI / Automation Agencies in Pakistan"), or an address
  // made for listings (/agencies/..., /companies/..., /directory/...)
  const SELLERS_HEAD = /(?:^|[|\-:]\s*)(?:[\w&\/.+-]+\s+){0,5}(?:companies|firms|agencies|providers|consultants|consultancies|vendors|partners|developers|integrators|specialists|studios)(?:\s+(?:in|for|near|across)\s+[\w\s,&-]{2,40})?\s*(?:$|[|\-:(])/i;
  const LISTING_PATH = /\/(?:agencies|companies|firms|vendors|providers|directory|directories|listings?|rankings?|top-[\w-]+)\//i;
  const listPage = (title, url) => { const t = S(title); const p = S(url).replace(/^[a-z]+:\/\/[^\/]+/i, '');
    return kindOfResult(url, title, '') === 'list' || SELLERS_HEAD.test(t) || LISTING_PATH.test(p + '/'); };
  /** CMP.role(host, ctx) -> { role, class, by, reason, words } (see above) */
  const role = (h0, ctx) => {
    const o = ctx || {}; const h = host(h0 && typeof h0 === 'object' ? (h0.domain || h0.host) : h0);
    const out = (r, cls, by, reason) => ({ role: r, class: cls, by, reason, words: ROLE_WORDS[r] || r, host: h, reg: h ? reg(h) : '' });
    if (!h || !/\./.test(h)) return out('unknown', '', 'rule', 'not a web address');
    const own = host(o.own_domain); if (own && sameOrSub(h, own)) return out('you', '', 'rule', 'your own site');
    const R = reg(h);
    const ov = o.overrides && typeof o.overrides === 'object' ? (o.overrides[h] || o.overrides[R] || '') : '';
    const inL = (v) => listOfH(v).some(d => sameOrSub(h, d) || reg(d) === R);
    if (ov === 'not_competitor' || inL(o.not_competitors)) return out('not_competitor', 'user', 'user', 'you marked it as not a competitor');
    if (ov === 'chosen' || inL(o.chosen) || inL(o.declared)) return out('competitor', 'user', 'user', 'you chose it as a competitor');
    const pr = principalHosts(o);
    if (pr.some(d => sameOrSub(h, d))) return out('your_platform', 'principal', 'rule', 'the maker of a platform your services are built on');
    if (/(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h)) return out('authority', 'government', 'rule', 'a government or public body');
    if (/(^|\.)(edu|ac)\.[a-z]{2}$/.test(h) || /\.edu$/.test(h)) return out('also_ranks', 'education', 'rule', 'a school or university');
    if (ROLE_LISTS.authority.test(h)) return out('authority', 'government', 'rule', 'a government, regulator or standards body');
    if (ROLE_LISTS.listing.test(h)) return out('listing', 'directory', 'rule', 'a directory, review site or marketplace where companies are listed');
    if (ROLE_LISTS.software.test(h)) return sellsSameSoftware(h, o) ? out('competitor', 'software_vendor', 'rule', 'it makes software of a kind you sell') : out('software', 'software', 'rule', 'a maker of software buyers may consider');
    if (ROLE_LISTS.also_ranks.test(h)) return out('also_ranks', 'platform', 'rule', 'a platform, network, publisher or course site that ranks for searches but sells no comparable service');
    if (ROLE_LISTS.enterprise.test(h)) return out('competitor', 'enterprise', 'rule', 'a global consultancy that sells IT and AI services');
    const kc = o.ki && typeof o.ki === 'object' ? (o.ki[h] || o.ki[R] || '') : '';
    if (KI_ROLE[kc]) return out(KI_ROLE[kc], kc, 'ki', 'read from its own pages on the Competitors page');
    const k = kindOfHost(h, own);
    if (k === 'you') return out('you', '', 'rule', 'your own site');
    if (KIND_ROLE[k]) return out(KIND_ROLE[k], k, 'rule', LABEL[k] || k);
    return out('competitor', 'business', 'rule', 'a business site');
  };
  const isCompetitor = (h, ctx) => role(h, ctx).role === 'competitor';
  // the left-out reasons of the competitor gate (the Link Builder stores the code in seo_link_outreach.reason_code; the app reads the words)
  const LEFT_OUT = {
    competitor: 'a competitor of yours: it does not link to a competitor',
    competitor_list: 'a competitor of yours: its own list ranks itself, not you',
    listing: 'a directory or list where companies are listed: add yourself to it instead (see Listings)',
    your_platform: 'the maker of the platform you work with, not a competitor: get listed in its partner directory instead',
    software: 'a software maker, not a competitor: its pages link to its own product, not to service providers'
  };
  /** CMP.oneList({ declared, ki_rows, not_competitors, own_domain, max }) -> { list, chosen, declared, removed } - THE competitor list of a site */
  const oneList = (o0) => {
    const o = o0 || {}; const own = host(o.own_domain); const max = Math.max(1, Number(o.max) || 5);
    const rows = (Array.isArray(o.ki_rows) ? o.ki_rows : []).filter(r => r && r.comp_domain && (!o.site_id || !r.site_id || S(r.site_id) === S(o.site_id)));
    const st = (r) => S(r.status).toLowerCase();
    // FX-LINKS (review R2 M3, 2026-11-18): the client's LATEST decision on a domain wins, whichever row holds it (the market-less row of
    // "Not a competitor" on AI visibility, or a market row of the Competitors page). Site Admin now writes every row of the domain at once;
    // this keeps rows written before that consistent too. A domain with no decision of the client keeps the old rule.
    const at = (r) => { const t = Date.parse(S(r.updated_at)); return Number.isFinite(t) ? t : 0; };
    const latest = new Map();
    for (const r of rows) { if (S(r.status_by) !== 'user' || !['chosen', 'watch', 'dismissed', 'not_competitor'].includes(st(r))) continue;
      const d = host(r.comp_domain); const was = latest.get(d); const offR = ['dismissed', 'not_competitor'].includes(st(r));
      if (!was || at(r) > at(was) || (at(r) === at(was) && offR && !['dismissed', 'not_competitor'].includes(st(was)))) latest.set(d, r); }   // same time (or none): "not a competitor" wins, as before
    const decided = (d) => latest.has(d) ? st(latest.get(d)) : '';
    const chosen = [...new Set(rows.filter(r => st(r) === 'chosen').map(r => host(r.comp_domain)))].filter(d => !decided(d) || decided(d) === 'chosen');
    const offOf = (d) => decided(d) ? ['dismissed', 'not_competitor'].includes(decided(d)) : rows.some(r => host(r.comp_domain) === d && st(r) === 'not_competitor');
    const off = new Set([...listOfH(o.not_competitors), ...[...new Set(rows.map(r => host(r.comp_domain)))].filter(offOf)]);   // the undated list (seo_monitors.not_competitors) has no time to compare: it stays off, as before
    const declared = listOfH(o.declared);
    const list = []; for (const d of [...declared, ...chosen]) { if (!d || (own && sameOrSub(d, own)) || off.has(d) || [...off].some(x => reg(x) === reg(d)) || list.includes(d)) continue; list.push(d); }
    return { list: list.slice(0, max), chosen, declared, removed: [...off] };
  };
  // ---- CR26-R (2026-11-27, client report 2026-11-26 I4, build section 209): who a client may be told to get featured on, listed on or pitch ----
  // devaicon.com read "Get featured on brainboxautomations.com / lumay.ai / rixdigi.com / rulebook.centralbank.ae": three AI agencies selling
  // what it sells (the pages AI cited were their OWN "top companies" lists) and the UAE Central Bank's rulebook; techand.ai read "Get featured on
  // azdan.com" (a Dynamics partner's own partner list) and on microsoft.com (the platform it builds on). The Link Builder had refused two of
  // them the same night, the AI visibility row typed rixdigi.com a rival, and the central bank was in no government list of the regex copies.
  // ONE answer now, for AI visibility (its pr / media / directory / official items and the prospects it hands on), AI Growth's earned media and
  // the app's filter of stored items:
  //  * CMP.REGULATORS / CMP.regulator(host) - a government address or a regulator (central banks, financial / data / telecom regulators) whose
  //    address does not end in .gov. The fit gate (fitGovHost) and the Link Builder (OK.isGov) carry the same list (section 209 holds it equal).
  //  * CMP.registryPage(title, url) - an official list of accredited / approved / registered providers: the one page of an authority a business
  //    can be listed on ("Be listed on"); a rulebook, a law or a strategy page is not one.
  //  * CMP.categoryList(title, url, ctx) - a page that lists companies of the client's own category (its services / topics name it): on a
  //    business's own site it is that business's own list, which ranks itself first and never adds a competitor.
  //  * CMP.pitchTarget({ host, url, title, ctx, named, refused }) -> { ok, as, code, role, why, host }
  //      as: featured (a business site: a guest article, a quote, a mention) | comment (a news site: an expert comment) | listed (a directory,
  //          review site, marketplace or a platform maker's partner directory) | register (an official list of approved providers) |
  //          publish (a social network or forum: post there yourself) | '' (never a target; `code` says why)
  //      code (refused): competitor (chosen, read from its own pages, a global consultancy, or named by an AI answer as a business like yours:
  //          ONE answer is enough), competitor_list (a list of your category on a business's own site), you, your_platform, software,
  //          authority (a government or regulator page that is no registry), search_engine, analyst, also_ranks (a reference, course, job or
  //          code site), not_a_page (a booking, sign-up or contact page), unknown, and the Link Builder's own stored verdicts (refused: { host: code },
  //          read before anything else: it read their pages). ctx is CMP.role's context; named the hosts AI answers name as businesses.
  // CR26 fix round (REVIEW_ENGINE L6): each regulator by its own registrable domain, matched exactly (the address or a subdomain of it): a label
  // with any ending made vara.com (a business) and dataprotection.com "government" everywhere the fit gate types a site
  const REGULATORS = ['centralbank.ae', 'centralbank.ie', 'cbuae.gov.ae', 'rbi.org.in', 'sbp.org.pk', 'fca.org.uk', 'ico.org.uk', 'cma.org.sa', 'dfsa.ae', 'vara.ae', 'qfcra.com', 'bankofengland.co.uk', 'ofcom.org.uk', 'cnil.fr', 'bafin.de', 'finma.ch', 'dataprotection.ie', 'uaelegislation.gov.ae'];
  const REG_LIST = { test: (h) => REGULATORS.some(d => h === d || h.endsWith('.' + d)) };
  const GOV_HOST = (h) => /(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h);
  const regulator = (h0) => { const h = host(h0 && typeof h0 === 'object' ? (h0.domain || h0.host) : h0); return !!h && (GOV_HOST(h) || REG_LIST.test(h)); };
  // the page of an authority a business can be on: an official list or register of approved providers (never "licensed financial institutions",
  // which is who a rule applies to)
  const REGISTRY_T = /\b(?:accredited|approved|registered|certified|authori[sz]ed|licen[cs]ed)\s+(?:[a-z&-]+\s+){0,2}(?:providers?|vendors?|partners?|suppliers?|consultants?|agents?)\b|\b(?:list|register|registry|directory)\s+of\s+(?:the\s+)?(?:accredited|approved|registered|certified|licen[cs]ed|authori[sz]ed|members|providers|partners|vendors|suppliers)\b|\bmembers?(?:hip)?\s+(?:directory|list)\b|\bpublic\s+register\b|\bpartner\s+(?:directory|finder|list)\b/i;
  const slugText = (u) => S(u).toLowerCase().replace(/^[a-z]+:\/\/[^\/]+/, '').replace(/[\/_?.&=#+-]+/g, ' ').trim();
  const registryPage = (title, url) => REGISTRY_T.test(S(title)) || REGISTRY_T.test(slugText(url));
  // the client's category words: its services and topics, without the words every list carries
  const CAT_STOP = new Set(('companies company firms firm agencies agency providers provider services service solutions solution partners partner vendors vendor consultants consultant '
    + 'consultancy consultancies consulting developers developer experts expert specialists best top leading list lists guide guides review reviews ranking rankings compared comparison '
    + 'the and for with near across based your our you are what which who how why from into custom new official complete ultimate picks options year '
    + 'uae dubai abu dhabi sharjah ajman emirates gcc saudi ksa riyadh jeddah qatar doha oman muscat bahrain kuwait pakistan karachi lahore islamabad india uk usa london middle east mena').split(/\s+/));
  const SHORT_CAT = new Set(['ai', 'ml', 'bi', 'hr', 'crm', 'erp', 'lms', 'rpa', 'seo', 'iot', 'ux', 'ui']);
  const catWords = (t) => S(t).toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).filter(w => w && !CAT_STOP.has(w) && !/^\d+$/.test(w) && (w.length >= 3 || SHORT_CAT.has(w)));
  const categoryList = (title, url, ctx) => {
    if (!listPage(title, url)) return false;
    const o = ctx || {}; const mine = new Set([].concat(o.services || [], o.topics || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).flatMap(catWords));
    if (!mine.size) return true;   // nothing known of what the client sells: a list of companies on a business's site is taken as that business's own list
    return catWords(S(title) + ' ' + slugText(url)).some(w => mine.has(w));
  };
  const ANALYSTS = RX(['forrester', 'idc', 'mckinsey', 'bcg', 'bain', 'statista', 'marketsandmarkets', 'mordorintelligence', 'grandviewresearch', 'frost', 'cbinsights']);
  const PUBLISH = RX(['linkedin', 'lnkd', 'medium', 'substack', 'reddit', 'quora', 'youtube', 'youtu', 'x', 'twitter', 'facebook', 'instagram', 'tiktok', 'threads', 'pinterest', 'vimeo', 'slideshare', 'tumblr', 'wordpress', 'blogspot']);
  // a business's own blog (lumay.ai/blogs/, rixdigi.com/blog-post/, azdan.com/blog/): its list of companies of your category ranks itself first;
  // a list at a site's root or under /top/ or /rankings/ is an independent list site's own product, judged by the Link Builder on its page
  const BLOG_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:blog|blogs|blog-post|blog-posts|post|posts|insights|articles|resources|knowledge-base|learn)\//i;
  const NOT_A_PAGE = /\/(?:widget|booking|bookings|book-a-(?:call|demo|meeting)|calendar|schedule|checkout|cart|login|log-in|signin|sign-in|signup|sign-up|register|contact(?:-us)?|pricing)(?:\/|$|\?)/i;
  // the Link Builder's stored verdicts (seo_link_outreach.reason_code) that rule a site out as a place to get featured
  const LB_REFUSED = new Set(['competitor', 'competitor_list', 'government', 'platform', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'page_gone', 'your_platform', 'software', 'client_declined']);
  // CR26 fix round (REVIEW_ENGINE M6): which verdicts are about the SITE (it is a competitor, a government body, sells links, is a platform, the
  // client declined it ...) and which about ONE page (page_gone: the cited article no longer opens). A page verdict never rules out the whole
  // site: it is keyed by the page's address ('url:' + its key); verdicts older than LB_VERDICT_DAYS are read again by the Link Builder, not here
  const HOST_REFUSED = new Set(['competitor', 'competitor_list', 'government', 'platform', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'your_platform', 'software', 'client_declined']);
  const LB_VERDICT_DAYS = 180;
  const urlKeyOf = (u) => S(u).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  /** the Link Builder's not_fit rows -> { host / registrable domain / 'url:' + page key: code } (rows: seo_link_outreach; now: ms or ISO) */
  const lbVerdicts = (rows, now0) => { const now = typeof now0 === 'number' ? now0 : (Date.parse(S(now0)) || Date.now()); const out = {};
    for (const r of (Array.isArray(rows) ? rows : [])) { if (!r || S(r.status) !== 'not_fit') continue; const c = S(r.reason_code); const h = host(r.prospect_domain); if (!c || !h) continue;
      const at = Date.parse(S(r.checked_at || r.updatedAt || r.updated_at || r.createdAt || r.created_at)); if (c !== 'client_declined' && Number.isFinite(at) && now - at > LB_VERDICT_DAYS * 864e5) continue;   // CR26 final round (REVIEW_VERIFY N8): the client's own "not a fit" never ages out (a person decided it; only our checks are read again)
      if (HOST_REFUSED.has(c) || c === 'listing') { if (!out[h] || c !== 'listing') out[h] = c; const R = reg(h); if (R && !out[R]) out[R] = c; }
      else if (S(r.page_url)) out['url:' + urlKeyOf(r.page_url)] = c; }
    return out; };
  const LB_WORDS = { government: 'a government site: you get on its lists by applying or being accredited, not by a pitch', platform: 'a platform page: a post there belongs to whoever wrote it',
    job_board: 'a job board', not_a_site: 'not a website whose editor could add you', sells_links: 'a site that sells links or posts', low_authority: 'too little authority to matter',
    page_gone: 'the page AI cited no longer opens', client_declined: 'you marked it not a fit' };
  const pitchTarget = (o0) => {
    const o = o0 || {}; const url = S(o.url); const title = S(o.title); const ctx = o.ctx || {};
    const h = host(o.host || (o.domain) || url); const R = h ? reg(h) : '';
    const r = role(h, { ...ctx, url });
    const out = (as, code, why) => ({ ok: !!as, as, code, role: r.role, why, host: h });
    if (r.role === 'unknown') return out('', 'unknown', 'not a web address');
    if (r.role === 'you') return out('', 'you', 'your own site');
    // the Link Builder read their pages: its verdict on the site comes first (a directory verdict is "get listed", every other one rules it out)
    const lb = o.refused && typeof o.refused === 'object' ? S(o.refused[h] || o.refused[R] || (url ? o.refused['url:' + urlKeyOf(url)] : '') || '') : '';
    if (lb === 'listing') return out('listed', 'listing', LEFT_OUT.listing);
    if (LB_REFUSED.has(lb)) return out('', lb, 'the Link Builder checked it and left it out: ' + (LEFT_OUT[lb] || LB_WORDS[lb] || lb));
    if (r.role === 'not_competitor') return out('featured', 'not_competitor', 'you marked it as not a competitor');
    if ((r.role === 'software' || r.role === 'also_ranks') && h === R && kindOfHost(h) === 'search') return out('', 'search_engine', 'a search engine: where AI looked, not a place to be featured');
    if (r.role === 'authority') return registryPage(title, url) ? out('register', 'registry', 'an official list of approved or registered providers: you get on it by applying')
      : out('', 'authority', 'a government or regulator page: it publishes rules, nobody is featured or listed there; cite it on your own page instead');
    if (r.role === 'your_platform' || r.role === 'software') return partnerDirectory(url) ? out('listed', 'partner_directory', 'the partner directory of a platform maker: get listed there')
      : out('', r.role, LEFT_OUT[r.role]);
    if (r.role === 'listing') return out('listed', 'listing', 'a directory, review site or marketplace where companies are listed');
    if (r.role === 'also_ranks') {
      const k = kindOfHost(h);
      if (k === 'search') return out('', 'search_engine', 'a search engine: where AI looked, not a place to be featured');
      if (PUBLISH.test(h) || k === 'social' || k === 'qa') return out('publish', 'platform', 'a network or forum where you post yourself');
      if (ANALYSTS.test(h)) return out('', 'analyst', 'a research firm: it does not feature providers on request');
      if (k === 'media') return out('comment', 'media', 'a news or media site: editors quote experts');
      if (['reference', 'education', 'job', 'platform', 'help'].includes(k)) return out('', 'also_ranks', 'a reference, course, job or code site: it does not feature providers');
      return out('comment', 'publisher', 'a publisher that covers your topics');
    }
    // a business site: competitor by default (CMP.role); only a page whose publisher shows no sign of selling what you sell may be "featured on"
    if (r.class === 'software_vendor') return out('', 'software', LEFT_OUT.software);   // a software maker (of a kind you may sell): it features its own product
    if (r.by === 'user' || r.by === 'ki' || r.class === 'enterprise') return out('', 'competitor', 'a competitor of yours: a competitor does not feature you');
    const named = listOfH(o.named || []).some(d => sameOrSub(h, d) || reg(d) === R);
    if (named) return out('', 'competitor', 'AI answers name it as a business like yours: a competitor does not feature you');
    if (categoryList(title, url, ctx) && BLOG_PATH.test(url.replace(/^[a-z]+:\/\/[^\/]+/i, ''))) return out('', 'competitor_list', LEFT_OUT.competitor_list);
    if (NOT_A_PAGE.test(url.replace(/^[a-z]+:\/\/[^\/]+/i, '') || '/')) return out('', 'not_a_page', 'a booking, sign-up or contact page, not an article that could name you');
    return out('featured', 'business', 'a business site whose page AI cites; nothing we read says it sells what you sell');
  };
  return { kindOf, kindOfHost, kindOfResult, govSignal, titleParts, select, weight, host, reg, LABEL, role, isCompetitor, oneList, partnerDirectory, listPage, principalHosts, ROLES, ROLE_WORDS, LEFT_OUT, ROLE_LISTS, PRINCIPALS, KI_ROLE, SOFT_CAT,
    REGULATORS, regulator, registryPage, categoryList, pitchTarget, LB_REFUSED, HOST_REFUSED, LB_VERDICT_DAYS, lbVerdicts };
})();
// CR17-F (2026-11-17, section 196): the one role classifier (CMP.role, v5/code/_competitors.js) comes with this kit; the build inlines it once per node.
const RV = (() => {
  const S = (v) => String(v == null ? '' : v);
  const norm = (h) => S(h).toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '').replace(/\.$/, '');
  const reg = (h) => { const x = norm(h); const p = x.split('.').filter(Boolean); if (p.length <= 2) return x;
    const sl = p.slice(-2).join('.'); return /^(co|com|org|net|gov|ac|edu|ltd|plc|sch|nic|mil)\.[a-z]{2}$/.test(sl) ? p.slice(-3).join('.') : sl; };
  // the categories a business can sell, each a family of words that name it (products of the category count: Odoo is an ERP)
  const FAMILIES = {
    erp: { label: 'ERP', words: ['erp', 'erpnext', 'odoo', 'netsuite', 'business central', 'dynamics 365', 'dynamics', 'sap business one', 'sap', 'acumatica', 'sage x3', 'tally', 'zoho books', 'oracle fusion', 'epicor', 'infor'] },
    einvoicing: { label: 'e-invoicing', words: ['e-invoicing', 'einvoicing', 'e invoicing', 'e-invoice', 'einvoice', 'peppol', 'asp'] },
    crm: { label: 'CRM', words: ['crm', 'salesforce', 'hubspot'] },
    it: { label: 'IT services', words: ['it'] },
    ai: { label: 'AI', words: ['ai', 'artificial intelligence', 'machine learning', 'copilot', 'generative ai'] },
    cloud: { label: 'cloud', words: ['azure', 'cloud', 'aws', 'cloud migration'] },
  };
  // singular provider words only: "Service Providers", "Partners", "Companies" are a directory OF providers, not a provider
  const PROV = '(software|system|systems|solution|solutions|platform|provider|partner|implementation|implementer|consulting|consultancy|consultant|services|service|reseller|integrator|company|agency|firm|expert)';
  // for the broad categories (AI, cloud, IT) only the words of a business that SELLS the work: "AI platform" or "cloud software" is too
  // often a news headline; "AI consulting", "Cloud Services", "IT Company" is a provider
  const PROV_SELL = '(consulting|consultancy|consultant|company|agency|partner|implementation|implementer|services|service|reseller|integrator|firm|expert)';
  const BROAD = new Set(['ai', 'cloud', 'it']);
  const BROAD_WORK = '(?:development|developer|automation|agents?|agentic|apps?|software|chatbots?|engineering|integration|transformation|solutions?|ml|machine[\\s-]+learning|data|analytics|migration|conversational|generative|workflow)';   // CR26-R: the work a broad category names
  const NOT_AFTER = '(?![\\s-]+(?:providers|partners|companies|vendors|consultants|firms|agencies|experts|list|lists|directory|rules?|requirements?|deadlines?|guide))';
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+');
  const ROUNDUP = /\b(best|top\s*\d+|top ten|alternatives?|round-?up|shortlist|directory|listing|list of|compar(?:e|ed|ison)|vs)\b/i;
  const SINGULAR_BEST = /^\s*(?:the\s+)?(?:#\s?1\s+|no\.?\s?1\s+)?(?:best|top|leading|#\s?1)\s+(?:[\w&.\/+-]+\s+){0,4}?(?:company|agency|firm|partner|consultancy|consultant|provider|developer|integrator|implementer|studio)\b(?!s)(?![\s-]+(?:list|lists|directory|guide))/i;   // CR26-R: one company's own title   // 'Top ERP System' is a vendor's SEO title, not a list (R89)
  const res = {};
  const reOf = (fam, w) => { const k = fam + ':' + w; if (res[k]) return res[k];
    // "IT" is only the category in capitals ("IT Company", "IT Services"), never the pronoun
    const P = BROAD.has(fam) ? PROV_SELL : PROV;
    // CR26-R (section 209): a broad category may carry up to two words of the WORK it names before the provider word ("AI Development
    // Company", "AI Agent Development Company", "AI Automation Agency": sparkixtech.com, rixdigi.com, masterofcode.com were drafted as pitches),
    // never any word ("AI Startup Company raises" stays a headline)
    const MID = BROAD.has(fam) ? '(?:[\\s-]+' + BROAD_WORK + '){0,2}' : '(?:[\\s-]+[A-Za-z0-9&.]+){0,1}?';
    return (res[k] = fam === 'it' ? new RegExp('\\bIT[\\s-]+' + P + '(?:[\\s-]+' + P + ')?\\b' + NOT_AFTER, 'gi')
      : new RegExp('\\b' + esc(w) + '\\b' + MID + '[\\s-]+' + P + '(?:[\\s-]+' + P + ')?\\b' + NOT_AFTER, 'gi')); };
  // the categories THIS site sells: a family is active when one of its words is in the site's own topics or services
  const families = (o) => { const t = ' ' + [...(o.topics || []), ...(o.services || []), ...(o.terms || [])].map(S).join(' | ').toLowerCase() + ' ';
    return Object.keys(FAMILIES).filter(f => f === 'it' ? /\bit (consult|servic|solution|support|compan|managed)/.test(t) || /\bmanaged it\b/.test(t)
      : FAMILIES[f].words.some(w => new RegExp('(^|[^a-z0-9])' + esc(w) + '([^a-z0-9]|$)').test(t))); };
  // a CLAIM in a title is the category phrase standing for what the page sells: at the end, before a separator, a place or a year
  // ("ERPNext Implementation Partner in UAE", "Elate ERP | ERP Software in Dubai") - not a topic phrase inside a sentence ("ERP software for
  // distributors in the UAE: what to ask" is an article). The address and the site's own pages are read without that condition.
  const TAIL = /^\s*(?:$|[|\-\u2013\u2014:,(&]|(?:in|across|for (?:businesses|companies|smes|smbs|startups|small businesses|enterprises))\b|(?:uae|dubai|saudi|ksa|qatar|oman|bahrain|kuwait)\b|\d{4}\b)/i;   // CR26-R: + startups / SMBs ("AI Development Company for Startups & SMBs")
  // CR26 fix round (REVIEW_ENGINE L7): a magazine's article title opens with the category and goes on to the article ("AI Development Services:
  // what UAE firms need to know", "AI Development Company: 7 questions to ask"): a colon followed by an article's words is no provider's claim
  const ARTICLE_AFTER = /^\s*:\s*(?:what|how|why|when|which|who|where|is|are|do|does|can|should|will|everything|things|tips|guide\b|a\s+(?:guide|complete|practical|buyer|beginner|short|quick)|the\s+(?:guide|complete|buyer|ultimate|definitive|real)|\d+\s+(?:things|ways|tips|questions|steps|reasons|mistakes|trends|signs|lessons|facts|myths)|key\s|explained|trends|myths|lessons|faqs?\b|pros\b|costs?\b|benefits\b|risks?\b|challenges?\b|opportunit)/i;
  const ARTICLE_ANY = /\b(?:need to know|explained|a guide|the guide|what to (?:ask|look for|expect)|how to choose|lessons from)\b/i;
  const claims = (text, fams, strict) => { const out = []; const src = S(text);
    for (const f of fams) for (const w of FAMILIES[f].words) { const re = reOf(f, w); re.lastIndex = 0;
      const m = [...src.matchAll(re)].find(x => (f !== 'it' || src.slice(x.index, x.index + 2) === 'IT') && (!strict || (TAIL.test(src.slice(x.index + x[0].length)) && !ARTICLE_AFTER.test(src.slice(x.index + x[0].length)) && !ARTICLE_ANY.test(src))));
      if (m) { out.push({ family: f, label: FAMILIES[f].label, phrase: m[0].replace(/\s+/g, ' ').trim().slice(0, 80) }); break; } }
    return out; };
  const QSLUG = /^(?:how|what|which|who|why|when|where|is|are|do|does|can|should|choosing|choose|guide|tips|checklist)\b/i;
  const slugWords = (u) => S(u).replace(/^https?:\/\/[^\/]+/i, '').replace(/[\/_?.&=#-]+/g, ' ').trim();
  // CR17-F: a host whose ONE role (CMP.role) is not `competitor` is never a rival or a provider of your category; NOT_RIVAL stays the floor
  const roleCtx = (c) => ({ own_domain: c.own || c.own_domain || '', services: [...(c.services || []), ...(c.terms || [])], topics: c.topics || [], principals: c.principals || [], not_competitors: c.not_competitors || [], declared: c.declared_ctx || [] });
  const nonCompetitor = (d, c) => typeof CMP === 'object' && CMP && CMP.role ? CMP.role(d, roleCtx(c || {})).role !== 'competitor' : false;
  const NOT_RIVAL_HOST = (d, c) => NOT_RIVAL.test(reg(d)) || NOT_RIVAL.test(norm(d)) || nonCompetitor(d, c);
  // ---- C-8 leftover (F-L, 2026-10-18): the STOREFRONT of the page itself. halsimplify.com (HAL ERP) and tradeshift.com (an e-invoicing
  // network) were qualified from an article and a buyer's guide whose titles and addresses claim nothing - but the same page's own menu sells
  // the category ("Conversational ERP", "E-invoicing (VAT CARE)", "HAL vs Odoo / SAP B1 / Microsoft Dynamics"; "Compliance for e-Invoicing
  // Software") and the page asks the reader to "Request a demo". Both halves are required: a menu that names the category (a provider phrase,
  // or two different words of a specific category: ERP / e-invoicing / CRM products - never the broad AI / cloud / IT words a news menu
  // carries) AND a sales call to action (demo, trial, pricing, quote, sales). A ministry, a publisher, a guide site or a directory has the
  // first at most; a roundup page is not judged here at all (the caller exempts lists, and a "Best …" title is skipped below).
  const STRONG_CTA = /\b(?:request|book|get|schedule)(?:\s+a|\s+your)?\s+demo\b|\bfree\s+trial\b|\bstart\s+(?:for\s+)?free\b|\bpricing\b|\bget\s+a\s+quote\b|\b(?:contact|talk\s+to)\s+sales\b/i;
  const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
  const textOf = (h) => S(h).replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<svg\b[\s\S]*?<\/svg>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, k) => k[0] === '#' ? ' ' : (ENT[k.toLowerCase()] || ' ')).replace(/\s+/g, ' ').trim();
  const menuOf = (html) => (S(html).match(/<(nav|header)\b[\s\S]*?<\/\1>/gi) || []).slice(0, 6).map(textOf).join(' | ').slice(0, 12000);
  const storefront = (c, fams) => {
    const html = S(c.page_html); if (html.length < 200) return '';
    const menu = menuOf(html); if (menu.length < 20) return '';
    // "pricing" counts only as a menu link: an article body says "pricing" whenever it discusses cost; a demo / trial / quote / sales button
    // counts anywhere on the page
    const cta = (menu.match(STRONG_CTA) || textOf(html).replace(/\bpricing\b/gi, ' ').match(STRONG_CTA) || [])[0]; if (!cta) return '';
    const said = claims(menu, fams, false);
    let what = said.length ? said[0].label + ' ("' + said[0].phrase + '")' : '';
    if (!what) {
      const hits = []; for (const f of fams.filter(x => !BROAD.has(x))) for (const w of FAMILIES[f].words) {
        const k = w.toLowerCase().replace(/[\s-]+/g, '');   // "e-invoicing", "e invoicing" and "einvoicing" are one word
        if (new RegExp('(^|[^a-z0-9])' + esc(w) + '([^a-z0-9]|$)', 'i').test(menu) && !hits.some(h => h.k === k)) hits.push({ f, w, k }); }
      if (hits.length >= 2) what = [...new Set(hits.map(h => FAMILIES[h.f].label))].join(' / ') + ' (its menu names ' + hits.slice(0, 4).map(h => '"' + h.w + '"').join(', ') + ')';
    }
    return what ? 'its own site menu sells ' + what + ' and the page asks visitors to "' + cta.replace(/\s+/g, ' ').trim() + '"' : '';
  };
  // o: { title, url, site_text, page_html, topics, services, domain } -> '' or the reason it is a competing provider of your category
  const providerOf = (o) => {
    const c = o || {}, fams = families(c); if (!fams.length) return '';
    if (c.domain && NOT_RIVAL_HOST(c.domain, c)) return '';   // a platform, an official body, a news site, a directory or a consultancy is never a provider of your category
    const title = S(c.title);
    // a question ("Which e-invoicing provider are you using?" on a forum) asks about providers; it does not claim to be one
    // CR26-R (section 209): "Best AI Development Company in Abu Dhabi - Tomsher Technologies" is a provider's own SEO title (ONE company, the
    // writer's), not a roundup or a question: a singular provider noun after "best" / "top" / "#1" is a claim
    const bestSelf = SINGULAR_BEST.test(title);
    const question = /\?\s*$/.test(title) || (!bestSelf && /^(which|what|who|how|where|why|is|are|do|does|can|should|best)\b/i.test(title));
    const roundT = ROUNDUP.test(title) && !bestSelf;
    if (title && !roundT && !question) { const t = claims(title, fams, true); if (t.length) return 'its page title says it sells ' + t[0].label + ' ("' + title.slice(0, 90) + '")'; }
    if (!roundT && !question) { const sf = storefront(c, fams); if (sf) return sf; }   // C-8 leftover: the page's own menu + a sales call to action
    // CR26-R: an address that asks or guides ("how-to-choose-an-ai-automation-partner") is a buyer's article, not a provider's own page
    const slug = slugWords(c.url); if (slug && !ROUNDUP.test(slug) && !QSLUG.test(slug)) { const t = claims(slug, fams); if (t.length) return 'its page address says it sells ' + t[0].label + ' (' + S(c.url).replace(/^https?:\/\/(www\.)?/i, '').slice(0, 90) + ')'; }
    const site = S(c.site_text).slice(0, 60000); if (site.length < 200) return '';
    // its own about / contact pages: two different phrases presenting it as a provider of your category
    const seen = new Map();
    for (const f of fams) for (const w of FAMILIES[f].words) { const re = new RegExp(reOf(f, w).source, 'gi');
      for (const m of site.matchAll(re)) { if (f === 'it' && site.slice(m.index, m.index + 2) !== 'IT') continue; const ph = m[0].replace(/\s+/g, ' ').trim().toLowerCase(); if (!seen.has(ph)) seen.set(ph, FAMILIES[f].label); if (seen.size >= 6) break; } }
    if (seen.size < 2) return '';
    const ph = [...seen.keys()].slice(0, 2);
    return 'its own site presents it as a provider of ' + [...new Set(seen.values())].slice(0, 2).join(' / ') + ' ("' + ph.join('", "') + '")';
  };
  // the one rival set. Each input is a list of domains or {domain, why}; `kind` says whether it is a business rival or a SERP-only one.
  const set = (o) => {
    const c = o || {}, own = reg(c.own), m = new Map();
    const add = (d, kind, why) => { const x = reg(d && typeof d === 'object' ? (d.domain || d.host) : d); if (!x || !/\./.test(x) || x === own) return;
      const old = m.get(x); if (old && old.kind === 'business') return; m.set(x, { domain: x, kind, why: S(why || (d && d.why)) }); };
    for (const d of (c.declared || [])) add(d, 'business', 'a competitor you declared');
    // CR17-F: a directory, a platform, a software maker, an authority or the platform you build on is never a rival, however it was met
    const biz = (d) => !nonCompetitor(d && typeof d === 'object' ? (d.domain || d.host) : d, c);
    for (const d of (c.ai || [])) if (biz(d)) add(d, 'business', 'a business AI recommends instead of you');
    for (const d of (c.serp || [])) if (biz(d)) add(d, 'serp', 'a site that outranks you for one of your own keywords');
    const of = (h) => m.get(reg(h)) || null;
    return { of, has: (h) => !!of(h), business: (h) => { const e = of(h); return !!e && e.kind === 'business'; }, size: m.size, entries: () => [...m.values()] };
  };
  // the businesses AI recommends instead of the site, as the AI Visibility Tracker last stored them: its latest seo_ai_visibility row
  // (rival_sources_json: the cited rivals, vendors and every named business; competitors_json: the share-of-voice rows) and the Answer
  // Analyst's learned names (seo_cache `ai_brands:<site>`). Official bodies, platforms, news sites, directories and consultancies are never
  // "rivals" (they keep their own kind); neither is the site itself.
  const NOT_RIVAL = /\.gov(\.[a-z]{2})?$|(^|\.)u\.ae$|\.int$|\.edu(\.[a-z]{2})?$|(^|\.)(youtube|linkedin|facebook|instagram|x|twitter|tiktok|reddit|quora|wikipedia|medium|github|google|bing|apple|amazon)\.[a-z.]+$|(^|\.)(gulfnews|khaleejtimes|thenationalnews|zawya|arabianbusiness|gulfbusiness|reuters|bloomberg|forbes|cnbc|bbc|ft|wsj|techcrunch|entrepreneur|economist|businessinsider|thenational|arabnews)\.[a-z.]+$|(^|\.)(g2|capterra|clutch|trustpilot|goodfirms|getapp|softwareadvice|crunchbase|yelp)\.[a-z.]+$|(^|\.)(deloitte|pwc|kpmg|ey|gartner|forrester|mckinsey|accenture|statista|bcg|bain|idc)\.[a-z.]+$/i;
  const parseJ = (v, d) => { if (v && typeof v === 'object') return v; try { return JSON.parse(S(v) || ''); } catch (e) { return d; } };
  const aiRivals = (o) => {
    const c = o || {}, sid = S(c.site_id), own = reg(c.own), out = new Map();
    const add = (d, why) => { const x = reg(d); if (!x || !/\./.test(x) || x === own || NOT_RIVAL.test(x) || nonCompetitor(x, c) || out.has(x)) return; out.set(x, { domain: x, why }); };   // CR17-F: CMP.role, with the client's services and its not-a-competitor list
    const rows = (c.vis_rows || []).filter(r => r && S(r.site_id) === sid && S(r.checked_at)).sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)));
    const v = rows[0];
    if (v) {
      for (const r of (parseJ(v.rival_sources_json, []) || [])) add(r && (r.domain || r), r && r.kind === 'vendor' ? 'sells what you sell: ' + S(r.why) : 'a business AI recommends instead of you');
      for (const r of (parseJ(v.competitors_json, []) || [])) add(r && r.domain, 'a business AI recommends instead of you (' + (Number(r && r.mentions) || 0) + ' answers)');
    }
    const cache = (c.cache_rows || []).find(r => r && S(r.key) === 'ai_brands:' + sid);
    const names = cache ? parseJ(cache.value, {}) : {};
    for (const [nm, d] of Object.entries(names || {})) add(d, 'a business AI recommends instead of you (named "' + S(nm).slice(0, 40) + '")');
    return [...out.values()];
  };
  // C-10: a national news publisher of the market is in the market whatever its domain ending (gulfnews.com is a UAE paper; the link gap
  // refused it as "neither its name, its page nor its country ties it to dynamics 365 partner uae")
  const MARKET_MEDIA = { AE: /(^|\.)(gulfnews|khaleejtimes|thenationalnews|thenational|zawya|arabianbusiness|gulfbusiness|emirates247|wam|albayan|alkhaleej|emaratalyoum|timeoutdubai|whatson|constructionweekonline|itp|tahawultech|gulfmagazine|edgemiddleeast)\.[a-z.]+$/i,
    SA: /(^|\.)(arabnews|saudigazette|argaam|okaz|aleqt|spa)\.[a-z.]+$/i, QA: /(^|\.)(gulf-times|thepeninsulaqatar|qna|alraya)\.[a-z.]+$/i,
    GB: /(^|\.)(bbc|theguardian|telegraph|thetimes|ft|independent|cityam)\.[a-z.]+$/i, IN: /(^|\.)(timesofindia|economictimes|livemint|thehindu|business-standard|moneycontrol)\.[a-z.]+$/i };
  const marketMedia = (d, iso) => { const re = MARKET_MEDIA[S(iso).toUpperCase()]; return !!re && re.test(norm(d)); };
  // CR17-F (2026-11-17, client report C5, section 196): a link prospect found through an AI question keeps that question's topic after the panel
  // retired it (AI-FOCUS retired devaicon's 12 Open edX questions on 2026-10-27; 25 of its 54 prospects still came from them). RV.retiredSource
  // (prospect, prompts) -> the retired question it came from, or null: its question (the quoted text of `detail`, "for \"...\"") or its topics
  // ("about a, b") match stored questions, and every one of them is retired. A prospect already pitched, replied or won is never retired.
  const PITCHED = /^(contacted|replied|won|sent|followup|follow_up|in_progress|approved|scheduled)$/;
  const retiredSource = (pr, prompts) => {
    const r = pr || {}; if (S(r.retired_at) || PITCHED.test(S(r.status).toLowerCase()) || S(r.contacted_at)) return null;
    const lo = (x) => S(x).toLowerCase().replace(/\s+/g, ' ').trim();
    const det = S(r.detail); const q = lo((det.match(/for "([^"]{12,})"/) || [])[1] || '');
    const about = lo((det.match(/\babout ([^—"]+?)(?: — |$)/) || [])[1] || '').split(/\s*,\s*/).filter(x => x.length >= 3);
    const mine = (prompts || []).filter(x => x && S(x.site_id) === S(r.site_id) && S(x.prompt));
    const hits = mine.filter(x => (q && lo(x.prompt).startsWith(q.replace(/\s*$/, ''))) || (about.length && about.some(t => t === lo(x.keyword) || t === lo(x.topic))));
    if (!hits.length || hits.some(x => S(x.status || 'active') !== 'retired')) return null;
    return hits.sort((a, b) => S(b.retired_at).localeCompare(S(a.retired_at)))[0];
  };
  return { set, providerOf, storefront, menuOf, families, reg, aiRivals, marketMedia, ROUNDUP, FAMILIES, NOT_RIVAL, nonCompetitor, retiredSource };
})();
const OK = (() => {
  const STOP = new Set('a an and are as at be but by for from has have how i in into is it its of on or our that the their this to was what when where which who why will with you your best top guide vs new more most about all can do does get here how'.split(' '));
  const words = (s) => String(s || '').toLowerCase().replace(/&[a-z]+;/g, ' ').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').split(' ').filter(w => w.length > 2 && !STOP.has(w));
  const stem = (w) => w.length > 5 ? w.replace(/(ingly|ings|ing|ments|ment|ations|ation|ions|ion|ies|ers|er|ed|es|s|e)$/, '') : w;   // invoice / invoices / invoicing → invoic (S30: a 5-letter prefix matched consultancy ~ consumer)
  // shared distinctive words, weighted by how rare each word is among the site's own pages (a site's topic words appear everywhere: IDF)
  function fit(a, b, df, nDocs) {
    const A = new Set(words(a).map(stem)), B = new Set(words(b).map(stem)); if (!A.size || !B.size) return 0;
    let num = 0, den = 0; const w = (t) => Math.log(1 + (nDocs || 1) / (1 + ((df && df.get(t)) || 0)));
    for (const t of B) { den += w(t); if (A.has(t)) num += w(t); }
    return den ? Math.round(100 * num / den) / 100 : 0;
  }
  // contacts on a page: who to write to, best first (a named person or the author on their own domain, then editorial, then general)
  const ROLE = { editorial: /^(editor|editors|editorial|news|newsroom|press|media|pr|content|stories|tips|submissions?|contribute|features)@/, general: /^(info|hello|hi|contact|team|office|enquir(y|ies)|inquir(y|ies)|admin|marketing|partnerships?|partner|sales|business|support|help)@/ };
  const BAD = /^(no-?reply|donotreply|privacy|abuse|postmaster|webmaster|dpo|legal|gdpr|unsubscribe|jobs|careers|hr|recruit(ing|ment)?|billing|invoices?|accounts?payable|security|noc)@/;
  const kindOf = (e) => ROLE.editorial.test(e) ? 'editorial' : ROLE.general.test(e) ? 'general' : /^[a-z]+([._-][a-z]+)?@/.test(e) ? 'person' : 'other';
  function contactsIn(html, domain, url) {
    const out = []; const seen = new Set(); const add = (e, w, src) => { const x = String(e || '').toLowerCase().trim(); if (seen.has(x) || BAD.test(x)) return; seen.add(x); out.push({ email: x, kind: kindOf(x), own: LK.sameSite(x.split('@')[1], domain), w, source_url: src }); };
    for (const e of LK.emailsIn(html, domain)) add(e, 1, url);
    return out; }
  // only addresses on the prospect's own domain: a page often lists other companies' addresses (live 2026-10-11: an address on a provider's
  // own site was stored as the Ministry of Finance's contact, because the Ministry's provider list names that provider)
  const rankContacts = (list) => uniqContacts([...list].filter(c => c.own).sort((a, b) => (b.own - a.own) || ({ person: 3, editorial: 2, general: 1, other: 0 }[b.kind] - { person: 3, editorial: 2, general: 1, other: 0 }[a.kind]) || (b.w - a.w))).slice(0, 3);   // TR28-G L22: one contact per address
  // the author's page and the contact form of a prospect page
  function authorUrl(html, base) {
    const h = String(html || ''); let u = '';
    const rel = h.match(/<a\b[^>]*\brel\s*=\s*["'][^"']*\bauthor\b[^"']*["'][^>]*>/i); if (rel) u = LK.attr(rel[0], 'href') || '';
    if (!u) { const m = h.match(/"author"\s*:\s*(?:\[\s*)?\{[^{}]*?"url"\s*:\s*"([^"]+)"/i); if (m) u = m[1]; }
    if (!u) { const m = h.match(/<a\b[^>]*href\s*=\s*["']([^"']*\/(?:author|authors|writer|team|people|profile)\/[^"'#?]+)["']/i); if (m) u = m[1]; }
    if (!u) return ''; if (/^\/\//.test(u)) u = 'https:' + u; else if (/^\//.test(u)) u = String(base || '').replace(/^(https?:\/\/[^\/]+).*$/i, '$1') + u;
    return /^https?:\/\//i.test(u) ? u.slice(0, 300) : ''; }
  const OFF_TOPIC = 0.25;   // gap / competitor / resource / broken prospects below this topic match are not pitched (live 2026-10-11: Navan, Stripe, WEF from the Common Crawl gap)
  const contactForm = (html, url) => /<form\b[\s\S]{0,4000}?<textarea\b/i.test(String(html || '')) && /contact|enquir|inquir|get-in-touch|reach|write-for-us|contribute/i.test(String(url || '')) ? url : '';
  // signs a site sells links or is a link farm (Google: "sites used for the purpose of passing outgoing links"; research 2026-10-10)
  function sellSignals(html, facts, o) {
    const t = LK.text(html).toLowerCase().slice(0, 60000); const r = [];
    if (/(sponsored|guest) post[^.]{0,80}(\$|usd|eur|£|price|pricing|rate card|fee)|(\$|usd)\s?\d+[^.]{0,40}(per|a) (post|article|link)|dofollow (link|backlink)s? (guaranteed|included)|buy (a )?(guest post|backlink)|link insertion/.test(t)) r.push('sells posts or links');
    // LIVE1 (2026-11-07): read without the choices of a form's drop-down (<select>): code-brew.ae, a software firm, was refused as gambling
    // because its quote form's "Industry" list offers "Fantasy & Betting"; the options a form offers are not what the page is about
    const tg = /<select\b/i.test(String(html || '')) ? LK.text(String(html).replace(/<select\b[\s\S]*?<\/select>/gi, ' ')).toLowerCase().slice(0, 60000) : t;
    if (/\b(casino|betting|sportsbook|cbd oil|essay writing|payday loan|escort|replica watches)\b/.test(tg)) r.push('gambling / CBD / essay-mill topics');
    if (facts && facts.outbound_domains > 150) r.push(facts.outbound_domains + ' different sites linked from one page');
    if (/(write for us|guest post|sponsored post|contribute)[^.]{0,150}(\$\s?\d|usd\s?\d|€\s?\d|£\s?\d|\bfee\b|\bpaid\b|\bpricing\b)|(\$\s?\d+|\bfee\b)[^.]{0,80}(guest post|sponsored post|write for us)/.test(t)) r.push('paid guest posts');   // a price next to the offer (S30: "with prices and setup time" on an ordinary list page)
    const pay = paysToList(html, o); if (pay && !r.length) r.push(pay);   // BL-B: a list that charges companies to be on it (Google's link-spam policy)
    return r; }
  // BL-B (2026-12-10, orchestrator: dubaitop10.ae passed every draft check, but such "top 10" sites charge to list a company): a list page
  // that charges for inclusion is a paid link. Signals, any one: a paid / featured listing offered for money; "get listed" / "list your
  // company" next to a price (AED, USD, $, per year, /month); a link from the list page to its "get listed" / "list your company" / listing
  // pricing page (never a bare "get listed": the big directories list for free); an "advertise" or "pricing" link only when the site itself is a list site (its name says top / best / list / directory),
  // because ordinary news sites carry "Advertise with us" in every footer. Only list pages are judged (a news story or a blog post is not).
  const LIST_SITE_RE = /(top|best)\d|\d(best|top)|^(top|best)[a-z]|(directory|directories|listings?|rankings?|toplist)/;
  const OFFER_RE = /\b(get (?:your (?:company|business|firm|agency) )?listed|list your (?:company|business|firm|agency|brand)|add your (?:company|business|firm|agency|listing)|submit your (?:company|business|firm|agency|listing)|featured (?:listing|spot|placement)|claim (?:a|your) (?:featured |top )?(?:spot|position))\b/i;
  const PRICE_RE = /(\$|usd|aed|€|£|pkr|sar|eur)\s?\d|\d[\d,.]*\s?(aed|usd|dirhams?|pkr|sar|eur)\b|\bper (year|month|annum)\b|\/\s?(year|yr|month|mo)\b|\b(annual|yearly|monthly) (fee|plan|package)\b/i;
  function paysToList(html, o) {
    const h = String(html || ''); if (!h) return '';
    const x = o || {}; const title = String(x.title || (h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim(); const url = String(x.url || '');
    const t = LK.text(h).slice(0, 60000);
    const why = 'sells posts or links: a list that charges companies to be on it (a paid link breaks Google\'s rules)';
    const listed = isRoundup({ title, url }) || /\b(top|best)\s+\d+\b|\b\d+\s+(best|top)\b/i.test(title);
    if (!listed) return '';
    if (PAID_LISTING_RE.test(t)) return why;
    for (const m of t.matchAll(new RegExp(OFFER_RE.source, 'gi'))) { const win = t.slice(Math.max(0, m.index - 140), m.index + m[0].length + 140); if (PRICE_RE.test(win)) return why; }
    const dom = String(x.domain || ((url.match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '')).toLowerCase().replace(/^www\./, '');
    const listSite = LIST_SITE_RE.test(dom.split('.')[0] || '');
    for (const a of h.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const href = ((a[1].match(/\bhref\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || '').toLowerCase(); const txt = LK.text(a[2]).toLowerCase().trim();
      if (/(featured-?listing|listing-?(pricing|plans?|packages?|fees?)|(pricing|plans?|packages?)-?(for-?)?listing)/.test(href) || /\b(featured listing|listing (plans?|packages?|pricing|fees?))\b/.test(txt)) return why;   // a free "get listed" link alone is not paid (Clutch, G2)
      if (listSite && (/\/(advertise|advertising|advertise-with-us|pricing|plans|packages|sponsor(ship)?)(\/|$|\?|#|\.html?)/.test(href) || /^(advertise( with us)?|pricing|our packages|sponsorship)$/.test(txt))) return why;
    }
    return ''; }
  // the recipient's country from the top-level domain (else the site's own market) — for the consent rules the app applies
  const CC = { de: 'DE', at: 'AT', ch: 'CH', fr: 'FR', uk: 'GB', ie: 'IE', es: 'ES', it: 'IT', nl: 'NL', be: 'BE', se: 'SE', no: 'NO', dk: 'DK', fi: 'FI', pl: 'PL', pt: 'PT', cz: 'CZ', gr: 'GR', ro: 'RO', hu: 'HU',
    ae: 'AE', sa: 'SA', qa: 'QA', kw: 'KW', bh: 'BH', om: 'OM', eg: 'EG', jo: 'JO', in: 'IN', pk: 'PK', sg: 'SG', my: 'MY', au: 'AU', nz: 'NZ', ca: 'CA', us: 'US', za: 'ZA', ng: 'NG', ke: 'KE', br: 'BR', mx: 'MX', jp: 'JP', cn: 'CN', tr: 'TR' };
  const countryOf = (domain) => { const d = String(domain || '').toLowerCase(); const m = d.match(/\.([a-z]{2})$/); return m && CC[m[1]] ? CC[m[1]] : ''; };
  // our page to point to and the link text to ask for (LINK_BUILDER_SPEC.md §5). pages: [{ url, title, keyword, kind, page_type, position,
  // rds, kw_share, pitched }] (kind: home | hub | guide | answer | article | case | money); p: the prospect { type, text, dead_text, to_url }
  const HOME_TYPES = new Set(['mention', 'list', 'listing', 'press', 'digest', 'podcast', 'ai_list']);   // L5: an answer in the press and a guest appearance name the business, so they point at the homepage
  // CR17-E (client report 2026-11-17, C4; build section 195): the link text is REAL text, never a kind. Live every card read "Link text: Your
  // brand name" (a label for the kind `brand`) although "Devaicon" was on file. Brand = the business name; title = our page's own title
  // without the brand suffixes ("Open edX Services | Devaicon" -> "Open edX Services"); url = the bare address. Never a search keyword.
  const normName = (s) => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9&]+/g, '');
  function stripBrand(title, brand, domain) {
    const segs = LK.ent(title).replace(/\s+/g, ' ').trim().split(/\s+[|–—-]\s+|\s*\|\s*/).map(x => x.trim()).filter(Boolean);
    const b = normName(brand), lab = normName(String(domain || '').replace(/^www\./, '').split('.')[0]);
    const keep = segs.filter(x => { const n = normName(x); return n && n !== b && n !== lab && n !== normName(domain); });
    return (keep[0] || '').slice(0, 90);
  }
  const bareUrl = (u) => String(u || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  // -> { kind: brand | title | url | as before, text }: the text an editor would write anyway (Google's link spam policy names optimised
  // anchor text in requested links); with no title on record the brand stands in, with no brand on file the bare address does
  function anchorText(kind, page, brand, domain) {
    const k = String(kind || 'brand');
    if (k === 'as before') return { kind: k, text: '' };
    if (k === 'url') return { kind: 'url', text: bareUrl((page && page.url) || '') || bareUrl(domain) };
    if (k === 'title') { const t = stripBrand(page && page.title, brand, domain); if (t) return { kind: 'title', text: t }; }
    const b = String(brand || '').trim();
    return b && normName(b) !== normName(domain) ? { kind: 'brand', text: b.slice(0, 80) } : { kind: 'url', text: bareUrl((page && page.url) || '') || bareUrl(domain) };
  }
  // an editorial "top / best X companies" article (an ai_source or list page) asks for the page that sells X; a directory profile, a mention
  // or a journalist answer names the business (the homepage)
  const EDITORIAL_LIST = /\b(top\s*\d+|top ten|best|leading|companies|firms|agencies|providers|vendors|alternatives?|vs\.?|versus|compar(?:e|ed|ison))\b/i;
  const NO_PAGE = 'no_matching_page';
  // a page of ours aimed at ANOTHER market than their page (a Pakistan list pitched our UAE page): half the score
  const PLACES = /\b(uae|u\.a\.e|dubai|abu dhabi|sharjah|emirates|pakistan|lahore|karachi|islamabad|saudi|ksa|riyadh|jeddah|qatar|doha|kuwait|bahrain|oman|egypt|cairo|india|uk|london|usa|canada|australia|singapore|gcc)\b/gi;
  const placesOf = (t) => new Set((String(t || '').toLowerCase().match(PLACES) || []).map(x => x.replace(/\./g, '')));
  const otherMarket = (probe, x) => { const a = placesOf(probe), b = placesOf([x.title, String(x.url || '').replace(/[\/_.-]+/g, ' ')].join(' ')); return a.size > 0 && b.size > 0 && ![...b].some(w => a.has(w)); };
  function pickTarget(p, pages, df, nDocs, home, brand, domain) {
    const done = (r) => { const pg = r.url ? (pages.find(x => x.url === r.url) || { url: r.url, title: r.title || '' }) : null; const a = r.url ? anchorText(r.anchor, pg, brand, domain || '') : { kind: '', text: '' }; return { ...r, anchor: a.kind || r.anchor, anchor_text: a.text }; };
    if (p.type === 'lost' && p.to_url) return done({ url: p.to_url, reason: 'the page it used to link to', anchor: 'as before', fit: 1 });
    const inner = (pages || []).filter(x => x.url && x.kind !== 'home');
    const fitOf = (probe, x) => fit(probe, [x.title, x.keyword, String(x.url || '').replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ')].join(' '), df, nDocs);   // the URL's words too: titles come from Search Console queries (live 2026-10-11)
    if ((p.type === 'list' || p.type === 'ai_list') && EDITORIAL_LIST.test(String(p.text || ''))) {
      const best = inner.filter(x => (x.kind === 'money' || x.kind === 'service') && !otherMarket(p.text, x)).map(x => ({ x, f: fitOf(p.text, x) })).filter(s => s.f >= 0.4).sort((a, b) => b.f - a.f)[0];
      if (best) return done({ url: best.x.url, reason: 'their article lists providers of what this page sells (topic match ' + Math.round(best.f * 100) + '%)', anchor: 'brand', fit: best.f, title: best.x.title });
    }
    if (HOME_TYPES.has(p.type)) return done({ url: home, reason: p.type === 'list' || p.type === 'ai_list' ? 'lists link to the homepage' : 'a mention or a listing names the business: the homepage', anchor: 'brand', fit: 1 });
    const probe = p.type === 'broken' ? (p.dead_text || p.text) : ['gap', 'comp_new'].includes(p.type) ? p.text + ' ' + (p.topics || '') : p.text;   // they link to competitors for OUR topics: aim at our page on them
    const scored = inner.map(x => {
      const f = fit(probe, [x.title, x.keyword, String(x.url || '').replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ')].join(' '), df, nDocs);   // the URL's words too: titles come from Search Console queries (live 2026-10-11)
      const pos = Number(x.position) || 0; const band = pos >= 4 && pos <= 15 ? 1 : pos >= 16 && pos <= 30 ? 0.6 : pos >= 1 && pos <= 3 ? 0.3 : 0.4;
      const rds = Number(x.rds) || 0; const need = rds === 0 ? 1 : rds <= 5 ? 0.9 : rds <= 20 ? 0.7 : 0.5;
      const type = x.kind === 'money' ? 0.6 : 1;   // publishers link to guides; the guide links on to the service page
      const paced = (Number(x.pitched) || 0) >= (rds < 20 ? 4 : Math.max(4, Math.round(rds * 0.2)));
      return { x, f, score: paced ? 0 : f * band * need * type * (otherMarket(probe, x) ? 0.5 : 1), band, pos, rds, paced };
    }).filter(s => s.f >= 0.2 && s.score > 0).sort((a, b) => b.score - a.score);
    if (!scored.length) {
      // CR17-E: no silent homepage. Live 7 of devaicon's 20 open pitches went to the homepage "because no page matched" (an "Open edX vs
      // Moodle" article while /capabilities/open-edx-services exists). The homepage stays only when it really is about their topic.
      const hp = (pages || []).find(x => x.kind === 'home') || { url: home, title: '' };
      const hf = fit(probe, [hp.title, brand, ...(pages || []).filter(x => x.kind === 'home').map(x => x.keyword)].join(' '), df, nDocs);
      if (hf >= 0.4) return done({ url: home, reason: 'your homepage is about their topic (topic match ' + Math.round(hf * 100) + '%)', anchor: 'brand', fit: hf });
      const topic = topicPhrase(probe);   // TR28-G M34: words, never an address
      return { url: '', hold: NO_PAGE, reason: 'no page of yours covers their topic' + (topic ? ' ("' + topic + '")' : '') + ': publish one first, then this pitch can go out', anchor: '', anchor_text: '', fit: 0 };
    }
    const s = scored[0]; const why = [s.pos >= 4 && s.pos <= 15 ? 'ranks #' + s.pos + ' (close to the top)' : s.pos ? 'ranks #' + s.pos : 'not ranking yet', s.rds ? s.rds + ' linking sites' : 'no links yet', 'topic match ' + Math.round(s.f * 100) + '%'];
    return done({ url: s.x.url, reason: why.join(' · '), anchor: (Number(s.x.kw_share) || 0) > 0.15 ? 'brand' : 'title', fit: s.f, title: s.x.title });
  }
  // government sites list providers through accreditation or an application, never through a pitch (the listings checklist covers them).
  // CR17-E (195): the fit gate's own government list (v5/code/_fit_gate.js fitGovHost; build section 195 asserts these four patterns are
  // the fit gate's, character for character). This kit had a shorter rule of its own, so u.ae (the UAE government portal) was a pitch.
  const GOV_RE = [/(^|\.)gov(\.[a-z]{2,3})?$/, /(^|\.)(gouv|gob|go|gv)\.[a-z]{2}$/, /(^|\.)mil(\.[a-z]{2})?$/, /(^|\.)(u\.ae|government\.ae|dubai\.ae|abudhabi\.ae|sharjah\.ae|ajman\.ae|rak\.ae|tax\.gov\.ae|europa\.eu)$/];
  const isGov = (d) => { const h = String(d || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/^(www|m|app|en|ar)\./, '');
    return GOV_RE.some(re => re.test(h)) || /(^|\.)govt(\.[a-z]{2})?$/.test(h)
      || (typeof CMP === 'object' && !!CMP && typeof CMP.regulator === 'function' && CMP.regulator(h)); };   // CR26-R (section 209): + the regulators (rulebook.centralbank.ae was `needs_contact`, score 100)
  // ---- who is never worth a pitch (D13, live 2026-10-11) ----
  // a mailbox provider, a generated contact / company database, a CDN or a statistics page: they turn up in link data as hosts, but there is
  // nobody there who could add a link (outlook.com and zoominfo.com were listed as broken-link prospects)
  const MAILHOST = /^(gmail\.com|googlemail\.com|outlook\.[a-z.]{2,6}|hotmail\.[a-z.]{2,6}|live\.[a-z.]{2,6}|msn\.com|yahoo\.[a-z.]{2,6}|ymail\.com|aol\.com|icloud\.com|me\.com|gmx\.[a-z.]{2,5}|web\.de|mail\.(com|ru)|email\.com|protonmail\.com|proton\.me|tutanota\.com|yandex\.[a-z.]{2,5}|fastmail\.com|rediffmail\.com|qq\.com|naver\.com|163\.com|office\.com|office365\.com|microsoftonline\.com|sharepoint\.com|mimecast\.com)$/i;
  const DATABROKER = /^(zoominfo\.[a-z.]+|apollo\.io|lusha\.com|rocketreach\.co|signalhire\.com|leadiq\.com|cognism\.com|seamless\.ai|hunter\.io|snov\.io|clearbit\.com|uplead\.com|datanyze\.com|contactout\.com|anymailfinder\.com|skrapp\.io|getprospect\.com|kaspr\.io|lead411\.com|slintel\.com|6sense\.com|owler\.com|dnb\.com|bizapedia\.com|opencorporates\.com|zaubacorp\.com|tofler\.in|signal\.ai)$/i;
  function badHost(domain) {
    const d = String(domain || '').toLowerCase().trim().replace(/^www\./, '');
    if (!d || !/\./.test(d)) return '';
    if (MAILHOST.test(d)) return 'a mailbox provider (' + d + '), not a website whose editor could add a link';
    if (DATABROKER.test(d)) return 'a contact / company database (' + d + '): its pages are generated, nobody there edits them';
    if (LK.isInfra(d)) return 'infrastructure (' + d + ': a CDN, a hosting platform or a link shortener), not a site to write to';
    if (LK.isScraper(d)) return 'an automatically generated statistics page (' + d + '), not a site to write to';
    if (LK.jobPage(d, '')) return 'a job board (' + d + '): its pages are job listings, nobody there adds a link';   // CR17-E: bebee.com was drafted a pitch
    if (LK.linkDump(d)) return 'a social-bookmarking or link-submission site (' + d + '): anyone can post a link there, a pitch earns nothing';   // LG-FX M1: the one link-dump rule
    return '';
  }
  // a bare homepage is no place for a link to add: only a listing, a list, a mention or a journalist request is pitched on the front page
  const HOME_OK = new Set(['mention', 'list', 'listing', 'ai_list', 'press', 'digest', 'podcast', 'lost', 'reclaim']);   // L5: a show's front page is where its contact and its guest invitation live
  const isHomeUrl = (u) => /^https?:\/\/[^\/?#]+\/?([?#]|$)/i.test(String(u || ''));
  const homepageOnly = (type, url) => (isHomeUrl(url) && !HOME_OK.has(String(type || '')))
    ? 'only their homepage was found: a front page has no section a link could be added to (find the page on your topic first)' : '';
  // "accredited / pre-approved / certified provider" lists: a business gets on them by applying with the accreditation, never by a pitch —
  // and asking to be added without it claims something we cannot stand behind (live 2026-10-11: two ASP lists were asked to add Tech&)
  const ACCRED_RE = /\b(accredited|accreditation|pre-?approved|approved|certified|licen[cs]ed|authori[sz]ed|registered)\b[^.\n]{0,40}\b(service providers?|providers?|asps?|partners?|vendors?|suppliers?|list|lists|directory|register|registry)\b|\b(service providers?|providers?|asps?|partners?|vendors?)\b[^.\n]{0,25}\b(accredited|pre-?approved|approved|certified|licen[cs]ed)\b/i;
  const accreditedList = (text) => ACCRED_RE.test(String(text || ''));
  // the facts on file say the business itself holds an accreditation ("none" / "not accredited" / "applying" do not)
  const accredited = (fact) => { const f = String(fact || '').trim(); if (!f) return false;
    if (/^(no\b|none|not\b|non-|never|pending|in progress|planned|applying|applied|n\/?a|unknown|tbc|tbd)/i.test(f)) return false;
    return /accredit|certif|licen|authoris|authoriz|approved|peppol|iso ?\d|registered|member/i.test(f); };
  // a prospect that sells what we sell: a declared competitor, or their own page offering our services with the signals of a vendor selling
  // them. A publisher writing about our topic has the words but not the signals; a list that leaves us out, a mention or a journalist
  // request is still pitched when the publisher also sells something (the ask there is "add us", not "link to us").
  const VENDOR_RE = /(book|schedule|request)(?: a| your)? (?:demo|call|consultation)|free trial|start (?:for )?free|talk to (?:sales|an expert|our advisor)|our (?:software|platform|product|products|solution|solutions|services|suite)|request (?:a )?quote|why choose us|our (?:clients|customers) (?:include|trust)|pricing plans?|per user ?\/ ?month|we (?:provide|offer|deliver|implement|build) /gi;
  const SELL_EXEMPT = new Set(['list', 'listing', 'ai_list', 'mention', 'press', 'digest', 'podcast', 'lost', 'reclaim']);   // L5: a journalist request and a podcast that takes guests are asked "will you cover us", not "link to us" — the declared-competitor check above still runs
  const THEIRS_RE = /\b(solutions?|services?|software|platform|suite|provider|providers|consultan\w+|implementation|company)\b/i;
  // R4 (2026-10-13, re-rating): the gate only read the prospect's page, so a competitor's *guide* passed. Live, flick.network was a `ready`
  // resource prospect with a drafted sequence while the same run's Rank Tracker had just found it at #1 for the ladder head "e invoicing in
  // uae", and basware.com (an AP / e-invoicing vendor) reached `needs_contact`. The refusal now matches the prospect's REGISTRABLE domain
  // against the declared competitors (seo_monitors.competitors) and the SERP competitors the ladder / verdict measured, and says which it was.
  // A list page ("best X", a directory, a mention, a journalist request) stays pitchable even on a rival's domain: the ask there is "add us to
  // your list", which is legitimate; pitching their guide or resource page is not.
  const LIST_TYPES = new Set(['list', 'listing', 'ai_list', 'mention', 'press']);
  const domOf = (c) => String((c && typeof c === 'object' ? (c.domain || c.d || c.host) : c) || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/\.$/, '');
  // R21 (2026-10-14, the second re-rating): three prospects that sell exactly what the owner sells reached `ready`, two of them as drafted
  // pitches waiting for the owner. `ae.invoiceq.com` had been recorded ABOVE techand.ai for "peppol uae" on two days, yet `invoiceq.com`
  // was pitched for a brand link to the home page: the stored SERP host was matched as it stands, so a rival on a SUBDOMAIN was a
  // different site. Every host on both sides is now reduced to its registrable domain before it is matched (the host the rank check
  // really saw is quoted in the reason), and a prospect whose own page sells our service is refused on that evidence alone - whether or
  // not it is on the declared list and whether or not the rank checks happened to see it.
  const rivalEntry = (c, label) => {
    const x = domOf(c); if (!x) return null;
    const o = (c && typeof c === 'object') ? c : {};
    const pos = Number(o.position || o.p) || 0; const kw = String(o.keyword || '').slice(0, 60);
    const reg = LK.regDomain(x) || x;
    const seen = String(o.host || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '') || x;   // the host the rank check really showed
    const where = ((seen !== reg ? seen + ' ranks ' : '') + (pos ? '#' + pos : '') + (kw ? ' for "' + kw + '"' : '')).trim();
    return { domain: reg, host: seen, why: label + ((pos || seen !== reg) ? ' (' + where + ')' : '') };
  };
  // C-2 / C-8 (re-rating 2026-10-17): the one rival set (RV, v5/code/_rivals.js) - a declared competitor or a business AI recommends
  // instead of you (`ai_rivals`: the Answer Analyst's aliases and the stored AI-visibility rivals) is a BUSINESS rival; a site that only
  // outranks you is a SERP rival. `kind` says which, because only a SERP rival's "best X" list stays pitchable.
  function rivalOf(o) {
    const d = String(o.domain || '').toLowerCase().replace(/^www\./, ''); const dr = LK.regDomain(d);
    // LIVE1 (2026-11-07): a social or professional network is never a competitor (linkedin.com, where any author posts, was refused as "a site
    // that outranks you" because a LinkedIn article ranked #3 for one of the client's keywords); what its pages say is judged by the other rules
    if (d && LK.domainKind(d) === 'social') return null;
    // CR17-F (2026-11-17, client report C5, section 196): only a COMPETITOR (CMP.role, the one classifier) is a rival. clutch.co, edx.org,
    // github.com, brandmentions.pk's agency list, openedx.org and Microsoft (for a Microsoft partner) outranked the client or were named by
    // AI, and were left out as "a competing site of yours". What they really are is said by competitorCheck below.
    if (d && !isRivalRole(o, d)) return null;
    const hit = (list, label, kind) => {
      for (const c of (list || [])) { const x = domOf(c); if (!x || !d) continue;
        if (LK.sameSite(d, x) || LK.sameSite(x, d) || (dr && dr === LK.regDomain(x))) { const e = rivalEntry(c, (c && typeof c === 'object' && c.why) || label); return e ? { ...e, kind } : null; }
      }
      return null;
    };
    return hit(o.competitors, 'a competitor of yours', 'business') || hit(o.ai_rivals, 'a business AI recommends instead of you', 'business')
      || hit(o.serp_rivals, 'a site that outranks you for one of your own keywords', 'serp');
  }
  // a rival's "best X" list is still fair game - but only when the page really IS such a list. A mention, a resource page or the rival's
  // own front page is not: "add us to your list" has somewhere to go, "link to our guide" has not.
  const ROUNDUP_RE = /\b(best|top\s*\d+|top ten|alternatives?|round-?up|shortlist|directory|listing|list of|compar(?:e|ed|ison)|vs)\b/i;
  const isRoundup = (o) => ROUNDUP_RE.test(String(o.title || '')) || ROUNDUP_RE.test(String(o.url || o.page_url || '').replace(/[\/_?.&=-]+/g, ' '))
    || (typeof CMP === 'object' && !!CMP && !!CMP.listPage && CMP.listPage(o.title, o.url || o.page_url));   // CR17-F: "AI / Automation Agencies in Pakistan", /agencies/...
  // ---- R86 (2026-10-16, re-rating defect C-10): the competitor test judged only the prospect PAGE. daxin-global.ae (whose own pages
  // sell Odoo, Dynamics 365, Business Central and e-invoicing in Dubai) and qzinfomatics.com ("Microsoft Dynamics 365 Partner in Dubai")
  // reached `ready` because their blog article named too few of the customer's 30 services to reach the 45% bar — a bar over a
  // 30-service list is the problem, not its value. The SITE is now judged too, on the pages the run already fetched for contacts
  // (about / contact / home): a business whose own pages offer at least SITE_MIN_SERVICES of our services — each service matched by
  // all of its words, single-word services left out because one word ("builder", "finance") proves nothing — with the signals of a
  // vendor selling them, in our market (the country named, or its domain ending), is a competing provider whatever its article is.
  const SITE_MIN_SERVICES = 2, SITE_MIN_SIGNALS = 2;
  const SITE_EXEMPT = new Set(['lost', 'reclaim', 'digest', 'podcast']);   // a lost link, a journalist request, a show: the ask is not "link to our page"
  const MARKET = { AE: ['uae', 'u\\.a\\.e', 'dubai', 'abu dhabi', 'sharjah', 'ajman', 'united arab emirates', 'emirates'], SA: ['ksa', 'saudi', 'riyadh', 'jeddah', 'dammam'], QA: ['qatar', 'doha'],
    KW: ['kuwait'], BH: ['bahrain', 'manama'], OM: ['oman', 'muscat'], EG: ['egypt', 'cairo'], GB: ['uk', 'united kingdom', 'london', 'england'], US: ['usa', 'united states'], IN: ['india'], PK: ['pakistan'],
    SG: ['singapore'], AU: ['australia'], CA: ['canada'], DE: ['germany', 'deutschland'] };
  const TLD_OF = Object.fromEntries(Object.entries(CC).map(([k, v]) => [v, k]));
  const marketRe = (o) => { const iso = String(o.country_iso || '').toUpperCase(); const words = [...(MARKET[iso] || []), ...(o.country ? [String(o.country).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')] : [])];
    return words.length ? new RegExp('(^|[^a-z])(' + words.join('|') + ')($|[^a-z])', 'i') : null; };
  function siteOffer(o) {
    const text = String(o.site_text || '').slice(0, 60000); if (text.length < 200) return null;
    const T = new Set(words(text).map(stem));
    const offered = []; const seen = new Set();
    for (const sv of (o.terms || [])) { const st = [...new Set(words(sv).map(stem))]; const key = st.slice().sort().join(' ');
      if (st.length < 2 || seen.has(key)) continue; seen.add(key); if (st.every(w => T.has(w))) offered.push(String(sv)); }
    const signals = [...new Set((text.match(VENDOR_RE) || []).map(x => x.toLowerCase().replace(/\s+/g, ' ').trim()))];
    const re = marketRe(o); const iso = String(o.country_iso || '').toUpperCase(); const d = String(o.domain || '').toLowerCase();
    const local = !re ? true : re.test(text) || (TLD_OF[iso] ? d.endsWith('.' + TLD_OF[iso]) : false);
    return { offered, signals, local, pages: (o.site_pages || []).slice(0, 3) };
  }
  // CR17-F: the one role of a prospect's site, with the client's own services (the platform it builds on) and choices
  const roleCtxOf = (o) => ({ services: [...(o.terms || []), ...(o.services || [])], topics: o.topics || [], declared: (o.competitors || []).map(domOf).filter(Boolean),
    not_competitors: o.not_competitors || [], principals: o.principals || [], url: o.url || o.page_url || '' });
  const roleOfSite = (o, d) => (typeof CMP === 'object' && CMP && CMP.role) ? CMP.role(d, roleCtxOf(o)) : null;
  const isRivalRole = (o, d) => { const r = roleOfSite(o, d); return !r || r.role === 'competitor'; };
  /** OK.competitorCheck(o) -> { code, role, reason }: why the competitor gate leaves a prospect out ('' when it does not). `code` is one of
   *  CMP.LEFT_OUT's keys (competitor, competitor_list, listing, your_platform, software), stored by the Link Builder as reason_code; `reason` is
   *  the sentence sellsSame always returned (a competitor's wording is unchanged). */
  function competitorCheck(o) {
    const type = String(o.type || '');
    const d = String(o.domain || '').toLowerCase().replace(/^www\./, '');
    const r = d ? roleOfSite(o, d) : null;
    const LO = (typeof CMP === 'object' && CMP && CMP.LEFT_OUT) || {};
    // a directory, the partner directory of the platform you build on, that platform's maker or a software maker: never "a competing site";
    // a list, a mention, a journalist request, a show or a lost link on them is still asked (the ask there is "add us" / "put it back")
    if (r && !SELL_EXEMPT.has(type)) {
      const pd = typeof CMP === 'object' && CMP.partnerDirectory && CMP.partnerDirectory(o.url || o.page_url || '');
      if (r.role === 'listing' || (pd && ['your_platform', 'software'].includes(r.role))) return { code: 'listing', role: r.role, reason: LO.listing || 'a directory: add yourself to it instead' };
      if (r.role === 'your_platform') return { code: 'your_platform', role: r.role, reason: LO.your_platform || 'the platform you work with, not a competitor' };
      if (r.role === 'software') return { code: 'software', role: r.role, reason: LO.software || 'a software maker, not a competitor' };
    }
    // a platform, a publisher, an authority or a site the client marked not a competitor: the other rules judge its page, never this one
    if (r && r.role !== 'competitor') return { code: '', role: r.role, reason: '' };
    const why = sellsSameBiz(o);
    return { code: why ? (/its own list ranks itself/.test(why) ? 'competitor_list' : 'competitor') : '', role: r ? r.role : '', reason: why };
  }
  function sellsSame(o) { return competitorCheck(o).reason; }
  function sellsSameBiz(o) {
    const type = String(o.type || '');
    const rival = rivalOf(o);
    // a SERP rival's "best X" list is fair game (a publisher that outranks you); a business rival's own list is not - it ranks itself first
    // and does not add a competitor (C-2: flick.network, named by AI instead of you, was pitched "ask the editor to add you to this list")
    if (rival && rival.kind === 'serp' && (LIST_TYPES.has(type) || type === 'ai_source') && isRoundup(o)) return '';
    if (rival) return 'a competing site of yours (' + rival.domain + '): ' + rival.why + (rival.kind === 'business' && isRoundup(o) ? ', and its own list ranks itself, not you' : ', and a competitor does not link to your page');
    const site = (SITE_EXEMPT.has(type) || (LIST_TYPES.has(type) && isRoundup(o))) ? null : siteOffer(o);
    if (site && site.offered.length >= SITE_MIN_SERVICES && site.signals.length >= SITE_MIN_SIGNALS && site.local)
      return 'a competing provider: their own site' + (site.pages.length ? ' (' + site.pages.join(', ') + ')' : '') + ' offers ' + site.offered.length + ' of your services ("'
        + site.offered.slice(0, 3).join('", "') + '"' + (site.offered.length > 3 ? ' …' : '') + ') with the signals of a vendor selling them ("' + site.signals.slice(0, 2).join('", "') + '")'
        + (o.country ? ' in ' + o.country : '');
    // C-8 (after the service-overlap evidence above, which names what their site offers): a site that sells your CATEGORY (ERP, e-invoicing, IT, AI, cloud) by its title, its address or its own about / contact text,
    // whatever product names it uses - erp-dubai.ae "ERPNext Implementation Partner", penieltech.com "Odoo Implementation"
    if (!SITE_EXEMPT.has(type) && typeof RV !== 'undefined') {
      const cat = RV.providerOf({ domain: o.domain, title: o.title, url: o.url || o.page_url, site_text: o.site_text, page_html: o.page_html, topics: o.topics, services: o.terms });   // C-8 leftover (F-L): page_html = the prospect page itself (its menu + sales buttons)
      if (cat) return 'a competing provider: ' + cat + (typeof CMP === 'object' && !!CMP && CMP.listPage(o.title, o.url || o.page_url) ? ', and its own list ranks itself, not you' : '');   // CR26-R: a provider's list of companies is its own list (rixdigi.com)
    }
    const terms = [...new Set((o.terms || []).flatMap(t => words(t).map(stem)))];
    if (terms.length < 2) return '';
    const title = String(o.title || ''); const text = String(o.text || '').slice(0, 30000);
    const T = new Set(words(title + ' ' + text).map(stem));
    const share = terms.filter(t => T.has(t)).length / terms.length;
    const signals = [...new Set((text.match(VENDOR_RE) || []).map(x => x.toLowerCase().replace(/\s+/g, ' ').trim()))];
    const theirs = THEIRS_RE.test(title) && words(title).map(stem).some(w => terms.includes(w));
    const topic = Number(o.fit) > 0 ? Number(o.fit) : 0;   // the topic match this run measured on their page, where it read one
    // their page sells our service: our words AND the signals of a vendor selling them, confirmed by the title or by that measured match
    // (deloitte.com at 54% and alaan.com at 65% were `ready` on 2026-10-14 with no title THEIRS_RE could read)
    if (!(signals.length >= 2 && share >= 0.45 && (theirs || topic >= 0.5))) return '';
    if (SELL_EXEMPT.has(type) && (!LIST_TYPES.has(type) || isRoundup(o))) return '';   // a roundup, a journalist request, a podcast, a lost link: the ask there is not "link to our guide"
    return 'a competing provider: their page sells what you sell (' + Math.round(share * 100) + '% of your service words'
      + (topic ? ', topic match ' + Math.round(topic * 100) + '%' : '') + ', "' + signals.slice(0, 2).join('", "') + '")';
  }
  // does a page name the business? Punctuation in a name ("Tech&") breaks \b, so every name is matched by its letter / digit runs with a
  // little punctuation allowed between them, and the domain counts as a name too.
  // P34-2 (live 2026-10-12): "Tech&" collapses to the four-letter run "tech", which matched the plain word "tech" on three unrelated
  // pages and claimed listings the site does not have — SaaSHub ("Tech Alternatives", 20x "tech", 0x "techand"), AlternativeTo and the
  // UAE Ministry of Finance accredited-provider list. A name decides that on its own only when it is distinctive: the domain, or letter /
  // digit runs of at least MIN_NAME_RUN characters. A shorter name is matched only with its own punctuation in place ("Tech&", "Tech &"),
  // never as the bare letters, so the stripped-ampersand form is never evidence on its own. (Entities are decoded by LK.text first.)
  const MIN_NAME_RUN = 5;
  const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function nameRe(n) {
    const s = String(n || '').trim(); const runs = s.toLowerCase().match(/[a-z0-9]+/g) || [];
    if (!runs.length) return null;
    const isDomain = runs.length >= 2 && /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(s);
    if (isDomain || runs.join('').length >= MIN_NAME_RUN) return new RegExp('(^|[^a-z0-9])' + runs.join('[^a-z0-9]{0,3}') + '($|[^a-z0-9])', 'i');
    if (!/[^a-z0-9\s]/i.test(s)) return null;   // four letters and nothing else: too common a word to claim anything by itself
    return new RegExp('(^|[^a-z0-9])' + s.toLowerCase().split(/\s+/).map(reEsc).join('\\s*'), 'i');
  }
  function namesUs(text, names) {
    const t = String(text || '');
    for (const n of (names || [])) { const re = nameRe(n); if (re && re.test(t)) return String(n); }
    return '';
  }
  // ---- the cold link gap: who is never pitched when all we know is the domain (P34-4, live 2026-10-12) ----
  // The full SEO report's "Link opportunities" told the owner to "reach out with a listing request, partnership or useful resource" to
  // mof.gov.ae (a ministry you join by accreditation), backlinkcheckers.space and buyhighda.space (sites whose business is selling
  // links). The Backlink Monitor refuses all three on the same data; this is the rule both of them use. The spam score is the link
  // index's own 0-100 (DataForSEO `backlinks_spam_score`).
  const SELLWORD = /(backlink|dofollow|link ?building|link ?farm|guest ?post|high ?da|seo ?link|buy ?link|authority ?link|link ?juice|link ?exchange|pbn)/i;
  function noPitch(domain, o) {
    const x = o || {}; const d = String(domain || '').toLowerCase().replace(/^www\./, '');
    if (!d || !/\./.test(d)) return 'not a website';
    if (isGov(d)) return 'a government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)';
    const bad = badHost(d); if (bad) return bad;
    if (LK.isWire(d)) return 'a press-release wire (' + d + '): a link there is a paid release, not an editorial link';
    if (LK.isGambling(d)) return 'a gambling site (' + d + ')';
    const name = d.replace(/\.[a-z.]{2,}$/, '').replace(/[.-]+/g, ' ');
    if (SELLWORD.test(name)) return 'its own name offers links ("' + name.slice(0, 40) + '"): a site that sells links passes nothing on and risks a penalty';
    if (Number(x.spam) >= 30) return 'a spam score of ' + Math.round(Number(x.spam)) + ' of 100 in the link index';
    if (!x.accredited && accreditedList(String(x.title || '') + ' ' + name)) return 'a list of accredited / approved providers: you get on it by applying with the accreditation, and the facts on file do not say you hold one';
    return '';
  }
  // and whether anything ties a bare domain to our topics: a topic word inside its own name, a title we know for it, or our own market's
  // domain ending (the 25% rule the Link Builder applies to the page it fetches, OFF_TOPIC)
  function gapTopic(domain, o) {
    const x = o || {}; const d = String(domain || '').toLowerCase().replace(/^www\./, '');
    const name = d.replace(/\.[a-z.]{2,}$/, '').replace(/[.-]+/g, ' ');
    const topicStems = new Set(words(x.topics || '').map(stem).filter(w => w.length >= 4));
    if (words(name).map(stem).some(w => topicStems.has(w))) return { ok: true, why: 'its name carries your topic' };
    const f = x.title ? fit(x.topics, x.title, x.df, x.docs) : 0;
    if (f >= OFF_TOPIC) return { ok: true, why: 'its page matches your topics (' + Math.round(100 * f) + '%)' };
    const tld = String(x.country_tld || '').toLowerCase();
    if (tld.length === 2 && tld !== 'us' && d.endsWith('.' + tld)) return { ok: true, why: 'a site in your market (.' + tld + ')' };
    return { ok: false, why: 'off topic for you: neither its name, its page nor its country ties it to ' + (String(x.topic_label || '') || 'your topics') };
  }
  // ---- LIVE1 (2026-11-07, the first live AI ranking run): a placement AI ranking would pitch, through the Link Builder's own verdicts and rules,
  // BEFORE it is chosen. Live, AI ranking chose five lists the Link Builder had already refused (competitors' own lists, paid guest posts) or
  // had already written to, so the Link Builder drafted none. Read from the stored rows only (no fetch): the Link Builder's latest verdict on
  // this site's page (not_fit, with its reason), any earlier pitch to the same site (a drafted sequence, a sent or answered e-mail, a stored
  // draft), and the rules that need no page: a mailbox / database / CDN host, a government site, a bare homepage, a competing site.
  // -> { refused: '' | why, contact: 'email' | 'form' | '', email, form }. A contact form only is allowed: the caller marks it a manual step.
  // the platforms the Link Builder never reads for a pitch (LB_Page_Requests' BIG list, kept identical; harness LIVE1-3 compares the two): a page
  // there belongs to whoever posted it, nobody edits it for a pitch, and the Link Builder would never qualify or draft it
  const PLATFORM = /(^|\.)(google|youtube|facebook|linkedin|wikipedia|amazon|apple|microsoft|reddit|quora|instagram|twitter|x|tiktok|medium|github|pinterest|bing|yahoo|duckduckgo)\.[a-z.]+$/i;
  const PITCHED = new Set(['drafted', 'needs_edit', 'approved', 'scheduled', 'sending', 'sent', 'replied', 'won', 'bounced', 'opted_out', 'stopped', 'contacted', 'declined']);
  const pkey = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  function placementVet(o) {
    const x = o || {}; const host = domOf(x.domain || LK.hostOf(x.url)); const d = LK.regDomain(host) || host; if (!d) return { refused: 'no site address', contact: '', email: '', form: '' };
    const mine = (r) => { const y = domOf(r && r.prospect_domain); return !!y && (LK.sameSite(y, d) || LK.regDomain(y) === d); };
    const outs = (x.outreach || []).filter(mine), pros = (x.prospects || []).filter(mine);
    const when = (r) => String(r.drafted_at || r.contacted_at || r.checked_at || r.updated_at || r.updatedAt || '').slice(0, 10);
    const pitched = outs.find(r => PITCHED.has(String(r.status || '')) || String(r.sequence_json || '').length > 2 || !!String(r.drafted_at || ''))
      || pros.find(r => PITCHED.has(String(r.status || '')) || !!String(r.contacted_at || '') || !!String(r.drafted_at || '') || !!String(r.outreach_body || '').trim());
    if (pitched) return { refused: 'the Link Builder already wrote to ' + d + (when(pitched) ? ' (' + when(pitched) + ')' : '') + ': one pitch per site, nothing new to send', contact: '', email: '', form: '' };
    const nf = outs.filter(r => String(r.status || '') === 'not_fit' && (String(r.type || '') === 'ai_source' || (pkey(r.page_url) && pkey(r.page_url) === pkey(x.url))))
      .sort((a, b) => String(b.checked_at || b.updatedAt || '').localeCompare(String(a.checked_at || a.updatedAt || '')))[0];
    if (nf) return { refused: 'the Link Builder ruled it out' + (when(nf) ? ' on ' + when(nf) : '') + ': ' + String(nf.fit_reason || 'not a fit').slice(0, 240), contact: '', email: '', form: '' };
    const why = badHost(d) || (PLATFORM.test(host) || PLATFORM.test(d) ? 'a platform page (' + d + '): the Link Builder does not pitch a platform, a post there belongs to whoever wrote it' : '') || (isGov(d) ? 'government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)' : '') || homepageOnly('ai_source', x.url)
      || sellsSame({ type: 'ai_source', domain: d, competitors: x.competitors || [], serp_rivals: x.serp_rivals || [], ai_rivals: x.ai_rivals || [], topics: x.topics || [], title: x.title || '', url: x.url || '', terms: x.terms || [] });
    if (why) return { refused: why, contact: '', email: '', form: '' };
    const jl = (v) => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    const email = String(x.contact_email || '').trim() || (outs.map(r => String(r.contact_email || '') || String((jl(r.contacts_json)[0] || {}).email || '')).find(Boolean) || '') || (pros.map(r => String(r.contact_email || '')).find(Boolean) || '');
    const form = email ? '' : (String(x.contact_url || '').trim() || outs.map(r => String(r.contact_form_url || '')).find(Boolean) || pros.map(r => String(r.contact_url || '')).find(Boolean) || '');
    return { refused: '', contact: email ? 'email' : form ? 'form' : '', email, form };
  }
  // ---- CR17-E (client report 2026-11-17, C4e; build section 195): one verdict per WEBSITE, kept across runs ----
  // Live, abstract-technology.de was "Ready to send" (its blog post, type ai_source) and "Checked and left out: a competing provider" (its
  // free-trial page, type resource) on the same screen: each (site, type) row was judged alone. A reason that is about the WEBSITE (a
  // competitor, a government portal, a platform, a job board, a site that sells links, too little authority) now applies to every row and
  // type of that registrable domain, this run and every later run (stored verdicts are re-read each run with a code), and stored rows are
  // re-judged under the current rules without fetching anything, so a row qualified before a rule existed heals by itself.
  const REASON_CODES = [
    ['client_declined', /marked (in the app|not a fit)|not a fit \(marked/i],
    ['government', /government site/i],
    ['platform', /a platform page|a code host on|a profile on|a channel page on/i],
    ['job_board', /job board|job listing/i],
    ['not_a_site', /mailbox provider|contact \/ company database|infrastructure \(|statistics page|not a website/i],
    ['competitor_list', /its own list ranks itself/i],
    ['competitor', /competing (site|provider)|competitor of yours|recommends instead of you/i],
    ['listing', /a directory or list where companies are listed/i],
    ['your_platform', /the maker of the platform you work with/i],
    ['software', /a software maker, not a competitor/i],
    ['sells_links', /sells posts or links|paid guest posts|offers links|link-farm|spam score|gambling|essay-mill|press-release wire|different sites linked from one page/i],
    ['low_authority', /too little authority/i],
    ['accreditation', /accredited \/ approved providers/i],
    ['no_matching_page', /no page of yours covers their topic/i],
    ['off_topic', /off topic|off your topics/i],
    ['language', /another language/i],
    ['page_gone', /answers 4\d\d|does not answer|page itself is gone/i],
    ['homepage_only', /only their homepage/i],
    ['page_changed', /no longer carr|dead link is no longer/i],
    ['writer_skip', /^writer:/i],
  ];
  const reasonCode = (why) => { const t = String(why || ''); if (!t.trim()) return ''; for (const [c, re] of REASON_CODES) if (re.test(t)) return c; return 'other'; };
  const DOMAIN_CODES = new Set(['government', 'platform', 'job_board', 'not_a_site', 'competitor', 'competitor_list', 'sells_links', 'low_authority']);
  // the topic floor for pitches that ask "link to our page" (0.25 let course listings, a stock exchange and accounting bodies through at 30-33%)
  const TOPIC_FLOOR = 0.4, TOPIC_FLOOR_TYPES = new Set(['resource', 'ai_source', 'gap', 'comp_new']);
  // the link index's own authority (DataForSEO domain rank 0-1000; 0 = unknown, never a refusal)
  const MIN_RANK = 40;
  const lowAuthority = (rank) => { const r = Number(rank) || 0; return r > 0 && r < MIN_RANK ? 'too little authority to pass anything on (rank ' + Math.round(r) + ' of 1,000 in the link index)' : ''; };
  const PLATFORM_WHY = (d) => 'a platform page (' + d + '): a post there belongs to whoever wrote it, nobody edits it for a pitch';
  // a stored row judged again under today's rules, with nothing fetched: '' when it still passes. row: { prospect_domain, type, page_url,
  // page_title }; c: { competitors, serp_rivals, ai_rivals, topics, terms, accredited, spam, rank }
  const NO_REQUALIFY = new Set(['press', 'digest', 'podcast', 'redirect', 'reclaim']);
  function requalify(row, c) {
    const x = row || {}; const o = c || {}; const d = domOf(x.prospect_domain); const type = String(x.type || '');
    if (!d || !/\./.test(d) || NO_REQUALIFY.has(type)) return '';
    if (isGov(d)) return 'government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)';
    const bad = badHost(d); if (bad) return bad;
    const host = LK.hostOf(x.page_url) || d;
    if (PLATFORM.test(d) || PLATFORM.test(host)) return PLATFORM_WHY(LK.regDomain(d) || d);
    if (LK.isJobBoard(x.page_url || d, x.page_title)) return 'a job listing (' + d + '): nobody there adds a link';
    const np = noPitch(d, { title: x.page_title, spam: o.spam, accredited: !!o.accredited }); if (np) return np;
    const la = lowAuthority(o.rank); if (la) return la;
    return sellsSame({ type, domain: d, competitors: o.competitors || [], serp_rivals: o.serp_rivals || [], ai_rivals: o.ai_rivals || [], topics: o.topics || [], title: x.page_title || '', url: x.page_url || '', terms: o.terms || [] });
  }
  // rows: every outreach row of a site (this run's and the stored ones) -> Map registrable domain -> { why, code, type } for the domain-level
  // verdicts; the newest verdict wins, a verdict the client gave on one pitch stays on that pitch
  function domainVerdicts(rows) {
    const m = new Map();
    for (const r of [...(rows || [])].sort((a, b) => String(a.checked_at || '').localeCompare(String(b.checked_at || '')))) {
      if (String(r.status || '') !== 'not_fit') continue; const code = String(r.reason_code || '') || reasonCode(r.fit_reason); if (!DOMAIN_CODES.has(code)) continue;
      const d = LK.regDomain(domOf(r.prospect_domain)); if (d) m.set(d, { why: String(r.fit_reason || ''), code, type: String(r.type || '') });
    }
    return m;
  }
  // ---- TR28-G (tester report 2026-11-28) -------------------------------------------------------------------------------------------
  // M34: ONE rule for a link address read from a page or a link index. A href with a stray quote ("…/cloud-migration/%22") is the
  // page's typo, not a dead page; a host without a dot ("http://b", "https://automatem") is no website at all.
  const cleanHref = (u) => String(u || '').trim().replace(/(?:%22|%27|%3[cCeE]|["'<>\\])+$/, '');
  const webUrl = (u) => { const c = cleanHref(u); return c === String(u || '').trim() && /^https?:\/\/(?:[^@\/?#\s]*@)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?=[\/?#]|$)/i.test(c); };
  // the topic a person reads in "no page of yours covers their topic (...)": words, never an address or our own row note
  const topicPhrase = (t) => { const w = String(t || '').replace(/https?:\/\/\S+|\bhttps?:?(?=\s|$)|\bcited for \d+ question\(s\) on \d+ engine\(s\)/gi, ' ').split(/\s+/).filter(x => x && !/[\/.:%]/.test(x));
    const out = []; for (const x of w) { if (out.join(' ').length + x.length > 70) break; if (!out.some(y => y.toLowerCase() === x.toLowerCase())) out.push(x); } return out.length >= 2 ? out.join(' ') : ''; };
  // M31: a brand name found in a page's text. A name of under 8 letters ("Tech&") is a common phrase ("Canada Tech& AI Innovation
  // Conference") and counts only beside the domain or a longer name; a match whose word is mixed case inside ("Lu- deVaicon-" in an OCR
  // scan) is not the name.
  const letters = (n) => (String(n).toLowerCase().match(/[a-z0-9]/g) || []).length;
  function brandIn(text, names, domain) {
    const t = String(text || ''); const all = [...new Set([domain, ...(names || [])].map(x => String(x || '').trim()).filter(Boolean))];
    const hit = (n) => { const re = nameRe(n); if (!re) return false; const g = new RegExp(re.source, 'gi'); let m;
      while ((m = g.exec(t))) { const word = (m[0].match(/[A-Za-z0-9][\s\S]*[A-Za-z0-9&]|[A-Za-z0-9]/) || [''])[0]; if (!/^[a-z][a-z0-9]*[A-Z]/.test(word)) return true; if (g.lastIndex === m.index) g.lastIndex++; } return false; };
    const strong = all.filter(n => /\.[a-z]{2,}$/i.test(n) || letters(n) >= 8).find(hit);
    if (strong) return strong;
    return '';
  }
  // L22: a quote for a first line is a sentence somebody wrote, never a run of menu items ("CBS Brochure – pdf Quick links ERP Software
  // Dubai UAE HRMS Software Dubai …")
  const proseQuote = (q) => { const w = String(q || '').trim().split(/\s+/); if (w.length < 8 || w.length > 70 || !/[.!?]["”')]*$/.test(String(q).trim())) return false;
    let run = 0, caps = 0, turns = 0, pairs = 0; const T = (x) => /^[A-Z][a-z]/.test(x);
    for (let i = 1; i < w.length; i++) { const x = w[i]; if (/^[A-Z0-9&]/.test(x)) { caps++; run++; if (run >= 4) return false; } else run = 0;
      if (T(x) && /[a-z]$/.test(w[i - 1])) turns++; if (T(x) && i > 1 && T(w[i - 1])) pairs++; }
    return caps / w.length < 0.45 && !(turns >= 2 && pairs >= 2); };   // menu items run together: "with ease Finance Tools Empower"
  // M31: a resource page names itself one (a links / resources / tools / reading list page, a guide or a list)
  const RESOURCE_RE = /\b(resources?|useful links|links|directory|tools|toolkit|reading list|further reading|bibliograph\w*|recommended|guides?|lists?|top \d+|best|vs\.?|versus|compar\w+)\b/i;
  // BL-B (2026-12-10, P2-12): a resource page is a page that LINKS OUT to several third-party sites and calls itself a list / resources /
  // guide. Production exec 24354: a news item ("Electra Announces Key Leadership Appointments", timesofdubai.ae) passed on its 8+ outbound
  // links alone (ads, social, sister titles), and two vendor product pages passed on their titles. Now: at least RESOURCE_MIN_OUT other sites
  // linked, never a news announcement, never a vendor's product / pricing page.
  const RESOURCE_MIN_OUT = 3;
  const NEWS_RE = /\b(announces?|announced|announcement|appoints?|appointed|appointments?|press release|acquires?|acquisition of|earnings|quarterly results|final results|succession|joins as|steps down|names new|launches|unveils?)\b/i;
  const NEWS_PATH = /\/(?:news|press|press-releases?|newsroom|media-centre|media-center|pr)\/(?:\d{4}\/)?/i;
  const PRODUCT_RE = /\b(pricing|price list|plans and pricing|free trial|request a demo|book a demo|buy now|add to cart|download now|product tour|features and benefits|datasheet|data sheet)\b/i;
  const PRODUCT_TITLE = /\b(software|platform|solution|app|suite|edition|module|add-?on|plugin)\b\s*(?:[|–—-]|$)/i;
  const isNewsItem = (title, url) => NEWS_RE.test(String(title || '')) || (NEWS_PATH.test(String(url || '').replace(/^https?:\/\/[^\/]+/i, '')) && !RESOURCE_RE.test(String(title || '')));
  const isProductPage = (title, url, text) => PRODUCT_RE.test(String(title || '') + ' ' + String(url || '')) || (PRODUCT_TITLE.test(String(title || '')) && !RESOURCE_RE.test(String(title || '')))
    || (PRODUCT_RE.test(String(text || '').slice(0, 4000)) && !RESOURCE_RE.test(String(title || '')));
  const isResourcePage = (title, url, text, outbound, blocked) => !blocked && Number(outbound) >= RESOURCE_MIN_OUT && !isNewsItem(title, url) && !isProductPage(title, url, text)
    && (RESOURCE_RE.test(String(title || '') + ' ' + String(url || '')) || /\b(resource list|useful links|further reading|reading list|recommended (?:reading|resources|tools))\b/i.test(String(text || '').slice(0, 20000)) || Number(outbound) >= 8);
  // BL-B (research 2D): a prospect AI answers already cite for the site's questions is worth more than one nobody reads ("AI cites this
  // review 4x", "Cited 3x in AI answers"): the citations multiply its place in the writer's queue, up to 1.5x. A tie-breaker, never a pass.
  const aiCitations = (detail) => { const m = String(detail || '').match(/\b(?:cites? this[^0-9]{0,40}|cited\s+)(\d{1,4})\s*x\b/i); return m ? Number(m[1]) || 0 : 0; };
  const aiBoost = (origin, detail) => { if (!/^ai_/.test(String(origin || ''))) return 1; const n = aiCitations(detail); return n ? 1 + Math.min(0.5, 0.1 * n) : 1; };
  // ---- BL-B (2026-12-10, contract 2): directories and listings are the client's own to-dos, never "not a fit" ----------------------
  // Production 2026-12-10: 11 outreach rows refused as "a directory ... add yourself to it instead" and 6 link-gap sites that link to 2 or 3
  // competitors but not to us (topsoftwarecompanies.co, techreviewer.co, appdevelopmentcompanies.co, topdevelopers.co, hiredeveloper.ae,
  // partnerbase.com) were left out, so nobody was ever asked to claim or submit the free profile. A directory / "top companies" list /
  // company-profile site is a to-do (status `todo`) with its address and plain steps. A paid placement is never one: a page that shows a
  // price, a "sponsored" or "featured" paid slot next to the listing stays refused.
  const DIR_LABEL = /(directory|directories|listings?|reviews|reviewer|ratings|firms|companies|agencies|vendors)$|^partners?base$|^(top|best)[a-z]*(companies|firms|agencies|developers|vendors|partners)|^hire(developers?|devs?|talent|coders?|programmers?)/;
  const DIR_TITLE = /\b(directory|marketplace|company profiles?|business listings?|find (?:a|the) (?:partner|provider|company|developer|agency))\b|\b(?:top|best|leading)\s+(?:\d+\s+)?[\w\s&.,-]{0,50}?\b(?:companies|firms|agencies|providers|developers|vendors|partners|consultants)\b|\bhire (?:top |the best )?(?:remote )?(?:developers?|talent|programmers?)\b/i;
  /** OK.isDirectorySite(domain, title, url) -> '' or the kind ('directory' | 'list' | 'profile'): a place where companies are listed */
  function isDirectorySite(domain, title, url) {
    const d = domOf(domain); if (!d) return '';
    const r = (typeof CMP === 'object' && CMP && CMP.role) ? CMP.role(d, {}) : null;
    if (r && r.role === 'listing') return 'directory';
    const lab = (LK.regDomain(d) || d).split('.')[0].replace(/[^a-z0-9]/g, '');
    if (DIR_LABEL.test(lab)) return 'directory';
    if (DIR_TITLE.test(String(title || ''))) return /\b(top|best|leading)\b/i.test(String(title || '')) ? 'list' : 'directory';
    if (typeof CMP === 'object' && CMP && CMP.partnerDirectory && CMP.partnerDirectory(url || '')) return 'directory';
    return '';
  }
  /** the competitors a link-gap prospect links to, read from its stored detail ("Links to a.com, b.com (16 links), not to you") */
  const gapCompetitors = (detail) => { const m = String(detail || '').match(/links to ([^()]+?)\s*(?:\(\d[\d,]* links?\))?,?\s*not to you/i); if (!m) return [];
    return [...new Set(m[1].split(/\s*,\s*|\s+and\s+/).map(x => domOf(x)).filter(x => /\./.test(x)))]; };
  // a paid placement next to the listing: a price, a "sponsored" / "featured" / "premium" listing or a pay-to-be-listed offer
  const PAID_LISTING_RE = /\b(sponsored|featured|premium|paid|promoted|boost(?:ed)?)\s+(listing|placement|profile|spot|position|slot)s?\b[^.]{0,100}(\$|usd|eur|€|£|aed|pkr|\bprice\b|per month|\/mo\b|a month|per year)|(\$|usd|aed|€|£)\s?\d[\d,.]*[^.]{0,60}\b(listing|placement|to be listed|to get listed|featured)\b|\bpay(?:ment)? (?:to|for) (?:be|get) listed\b|\blisting fee\b/i;
  const paidPlacement = (html) => { const t = String(html || ''); if (!t) return ''; const x = LK.text(t).slice(0, 60000); return PAID_LISTING_RE.test(x) ? 'a paid placement: the page offers listings for money, and we never pay for a link' : ''; };
  const SELLS_WHY_RE = /sells posts or links|paid guest posts|paid placement|offers links|link-farm|spam score|gambling|essay-mill|press-release wire|different sites linked from one page/i;
  /** the plain steps of a to-do (claim / submit a free profile, or ask a list to include you through its own form) */
  function todoSteps(kind, o) {
    const x = o || {}; const url = String(x.url || '').trim() || ('https://' + domOf(x.domain) + '/'); const brand = String(x.brand || '').trim() || 'your business';
    const where = domOf(x.domain) || url;
    const steps = kind === 'list'
      ? ['Open ' + url + ' and look for how companies are added (a "submit", "get listed" or contact form on the site).',
        'Ask to be included with the facts a reader needs: what ' + brand + ' does, for whom and where.',
        'Use the free route only. If they ask for money to list you, leave it.']
      : ['Open ' + url + ' and search for ' + brand + '.',
        'If a profile is there, claim it and add your website, services and location. If not, create a free profile.',
        'Use the free listing only. If a paid or "featured" slot is the only way in, leave it.'];
    return { url, where, steps, text: (kind === 'list' ? 'Ask ' + where + ' to include you: ' : 'Claim or submit your free profile on ' + where + ': ') + steps.join(' ') };
  }
  // L22: one contact per address (the same address read on the article, /contact and /about was three contacts)
  const uniqContacts = (list) => { const seen = new Set(); return (list || []).filter(c => { const e = String(c && c.email || '').toLowerCase().trim(); if (!e || seen.has(e)) return false; seen.add(e); return true; }); };
  return { OFF_TOPIC, TOPIC_FLOOR, TOPIC_FLOOR_TYPES, MIN_RANK, lowAuthority, reasonCode, DOMAIN_CODES, requalify, domainVerdicts, PLATFORM_WHY, NO_PAGE, anchorText, stripBrand, isGov, words, stem, fit, contactsIn, placementVet, PLATFORM, rankContacts, authorUrl, contactForm, sellSignals, countryOf, pickTarget, kindOf,
    badHost, isHomeUrl, homepageOnly, accreditedList, accredited, sellsSame, competitorCheck, siteOffer, rivalOf, isRoundup, LIST_TYPES, namesUs, nameRe, MIN_NAME_RUN, noPitch, gapTopic, SELLWORD, cleanHref, webUrl, topicPhrase, brandIn, proseQuote, uniqContacts, RESOURCE_RE, isResourcePage, isDirectorySite, gapCompetitors, paidPlacement, PAID_LISTING_RE, SELLS_WHY_RE, todoSteps, isNewsItem, isProductPage, RESOURCE_MIN_OUT, aiCitations, aiBoost, paysToList };
})();

// ---- claims kit (D14, 2026-10-11; inlined by build_monitors.py): statements about the business that only the owner can vouch for. With no
// facts on file the Reply Reader's suggested answer invented "we're not directly accredited by the Ministry, but we work with accredited
// providers" (live 2026-10-11). A sentence that claims an accreditation, certification, partnership, licence, registration, approval, award,
// membership, founding year, location, age, size, client count, percentage or price is kept only when the facts on file carry the same word
// stem (or the same number); otherwise it is wrapped in [Owner: confirm — …] and the answer needs the owner. One list for every draft
// (CL.CLAIM_RE; L2 reuses it for the outreach sequences). Regex only, no model.
const CL = (() => {
  const CLAIM_RE = /\b(?:accredit\w*|certif\w*|iso[ -]?\d{4,5}|partner\w*|authori[sz]ed|licen[cs]ed|registered|approved|award\w*|member(?:s|ship)? of|founded|since \d{4}|headquarter\w*|based in|offices? in|\d[\d,.]*\+? ?(?:years?|yrs|clients?|customers?|projects?|companies|countries|employees|staff|users|installations?|implementations?)|\d[\d,.]*\s?%|(?:aed|usd|eur|gbp|sar|inr|\$|€|£)\s?\d[\d,.]*|\d[\d,.]*\s?(?:aed|usd|eur|gbp|sar|dirhams?|dollars?)|pric(?:e|es|ed|ing)|fees?|free of charge|no charge|discount\w*)\b/gi;
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9%$€£]+/g, ' ').replace(/\s+/g, ' ').trim();
  // the piece of a claim that the facts must carry: its number, else the first word's stem (7 letters: "accredited" → "accredi", "authorised" / "authorized" → "authori")
  const keyOf = (m) => { const x = norm(m); const num = x.match(/\d[\d,.]*/); if (num) return num[0].replace(/[,.]+$/, '');
    const w = x.split(' ')[0]; const st = w.replace(/(ations?|ation|ings?|ed|es|s|ship|ships)$/, ''); return (st.length >= 5 ? st : w).slice(0, 7); };
  // L2 (2026-10-11): a claim is only ours when the sentence speaks about us -- "the date it was approved" on their own list says nothing
  // about our business. The outreach draft gate passes { ours: true, brand }, so a sentence about the prospect's page is left alone; the
  // Reply Reader checks every sentence (its whole answer is about us).
  const OURS_RE = /\b(we|we.?re|we.?ve|our|ours|us|i|i.?m|i.?ve|my)\b/i;
  // text: a draft; facts: what we know (any string); opts.skip: a string that is never a claim (the signature); opts.ours / opts.brand:
  // see above. Returns the text with every unsupported claim sentence wrapped and the list of what was wrapped.
  function check(text, facts, opts = {}) {
    const t = String(text || ''); if (!t.trim()) return { text: t, flags: [] };
    const F = norm(facts); const body = opts.skip ? t.split(String(opts.skip)).join(' ') : t;
    const flags = []; let out = t;
    for (const s0 of body.split(/(?<=[.!?])\s+|\n+/)) { const s = s0.trim(); if (s.length < 4 || /^\[[^\]]*\]$/.test(s)) continue;
      if (opts.ours && !(OURS_RE.test(s) || (opts.brand && s.toLowerCase().includes(String(opts.brand).toLowerCase())))) continue;
      let plain = s.replace(/\[[^\]]*\]/g, ' ').replace(/https?:\/\/\S+/g, ' ');   // a word in a URL is not a claim (our own slug says "accredited-service-providers")
      if (opts.ours) plain = plain.replace(/["\u201c\u201d][^"\u201c\u201d]{3,200}["\u201c\u201d]/g, ' ');   // L2: words inside quotation marks are THEIR words (a pitch quotes their page title), never our claim
      const bad = [...plain.matchAll(CLAIM_RE)].map(m => m[0]).filter(m => { const k = keyOf(m); return k && !F.includes(k); });
      if (!bad.length) continue;
      flags.push({ claim: bad[0], sentence: s.slice(0, 200) });
      if (out.includes(s)) out = out.replace(s, '[Owner: confirm — ' + s + ']'); }
    return { text: out, flags };
  }
  // ---- A-15 (2026-10-17, re-rating 2026-10-17): what a written PAGE says about the business's own terms and scope ----
  // Live (exec 771, business facts and profile empty) the page told buyers "We charge for advice and delivery. Licences sit on a separate
  // line of the quote, you can buy them through any channel …", "Some can, but Tech& does not [manage a complete office IT setup]" and
  // "Tech& does not handle company formation" — none of it on any of the site's 33 pages, and the quality check listed none of it.
  // CL.business(text, corpus, opts) reads every sentence that speaks about the business (we / our / us, or one of its names in
  // opts.names) and holds three kinds of statement against `corpus` (the business facts, the profile, the site model and the site's own
  // pages this run read):
  //   * its commercial terms — what it charges, quotes, bills, licenses, guarantees, refunds, discounts, how it contracts or resells;
  //   * its scope — what it does NOT do, NEVER or ONLY does ("Tech& does not handle company formation");
  //   * its credentials — accreditation, certification, partnership, awards, founding year, a count of years / clients / staff.
  // A statement is supported when ONE sentence of the corpus carries its trigger (the same number, the trigger's stem; for a scope
  // statement, a negation) and at least half of its own content words. Anything else is returned as unsupported, with the sentence; the
  // caller marks it [Confirm: …] for the owner. Sentences already holding a bracket are left alone (a note is never nested).
  // The subject must be the business: "we …", "<name> …", "our <team / prices / quotes …>" — "configuration does not meet your needs" and
  // "you can act on it with another partner" say nothing about it. Questions (a buyer's checklist) are never claims.
  const BIZ_TERMS = /\b(?:charg(?:e|es|ed|ing)|quot(?:e|es|ed|ing)|bill(?:s|ed|ing)?|invoice (?:you|clients|customers)|pricing|priced|fixed[- ]price|flat[- ](?:fee|rate)|fees?|retainers?|contracts?|lock[- ]?in|refund\w*|money[- ]back|guarantee[sd]?|warrant(?:y|ies)|discount\w*|commissions?|mark-?ups?|resell(?:er|ers|s|ing)?|sells?|payment terms|free of charge|at no (?:extra )?cost|no (?:hidden )?(?:fees|charges|costs))\b/i;
  const BIZ_CRED = /\b(?:accredit\w*|certified|certifications?|iso[ -]?\d{4,5}|(?:gold|silver|solutions|certified|official|premier|authori[sz]ed|preferred|cloud solution) partner(?:s|ship)?|partner of the year|award\w*|member(?:s|ship)? of|founded|since (?:19|20)\d\d|headquarter\w*|offices? in|\d[\d,.]*\+? ?(?:years?|yrs|clients?|customers?|projects?|employees|staff|consultants|engineers|implementations?))\b/i;
  const BIZ_ADVICE = /\b(?:do|does|did|will|would|can|could)(?:\s+not|n['’]t)\s+(?:need|have to|recommend|suggest|advise|expect|know|mean|matter|depend|apply|require you|replace|guarantee you)\b/i;   // advice to the reader, not a statement of our scope
  const OURS_PAGE = /\b(?:[Ww]e|[Ww]e['’](?:re|ve|ll|d)|[Oo]ur|[Oo]urs|us)\b/;
  const escR = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const STOPW = new Set('the a an and or of for to in on with by at from as is are was were be been it its this that these those you your they them their there here can could will would should may might must do does did not no never only also just than then so such some any all each other more most very into over under about through which who whom what when where why how our we us ours has have had'.split(' '));
  const stem = (w) => { let x = String(w).toLowerCase().replace(/licens/g, 'licenc'); if (x.length > 5) x = x.replace(/(?:ations?|ings?|ies|ed|es|s)$/, ''); else if (x.length > 3) x = x.replace(/s$/, ''); return x; };
  const words = (s, drop) => norm(s).split(' ').filter(w => w.length > 2 && !STOPW.has(w) && !(drop || []).includes(w)).map(stem);
  function business(text, corpus, opts = {}) {
    const t = String(text || ''); const out = { flags: [], checked: 0 };
    if (!t.trim()) return out;
    const names = (opts.names || []).map(n => String(n || '').trim()).filter(n => n.length >= 3);
    const nameWords = [...new Set(names.flatMap(n => norm(n).split(' ')).filter(Boolean))];
    const SUBJ = '(?:\\b[Ww]e|\\b[Oo]ur (?:team|consultants|engineers|people|firm|company|prices|fees|quotes|contracts|recommendations)' + names.map(n => '|' + (/^\w/.test(n) ? '\\b' : '') + escR(n)).join('') + ')';
    const SCOPE = new RegExp(SUBJ + '\\s+(?:(?:do|does|did|will|would|can|could)(?:\\s+not|n[\'’]t)\\b|(?:never|only)\\b)|(?:\\b[Ww]e[\'’]re|\\b[Ww]e are' + names.map(n => '|' + escR(n) + ' is').join('') + ')\\s+not\\s+an?\\b');
    const SUBJ_RE = new RegExp(SUBJ);
    const NEG_ANY = /\b(?:do|does|did|will|would|can|could)(?:\s+not|n['’]t)\b|\b(?:never|only)\b|\bnot an?\b/i;
    const cs = String(corpus || '').split(/(?<=[.!?])\s+|\n+/).map(s => ({ n: norm(s), w: new Set(words(s, nameWords)), neg: NEG_ANY.test(s) })).filter(x => x.n.length > 3);
    const lines = t.split('\n'); let prevLine = '';
    for (const line of lines) {
      const L = line.trim();
      if (!L || /^#{1,6}\s/.test(L) || /^\|/.test(L) || /^(?:Title|Meta Description|Slug|Primary Keyword|Secondary Keywords):/i.test(L)) { if (L) prevLine = L.replace(/^#+\s*/, ''); continue; }
      const sents = L.replace(/\*\*/g, '').split(/(?<=[.!?])\s+(?=[A-Z"“(])/);
      for (let i = 0; i < sents.length; i++) {
        const s = sents[i].trim().replace(/^[-*]\s+/, '');
        if (s.length < 6 || /\?\s*$/.test(s) || /[\[\]]/.test(s.replace(/\[[^\[\]]*\]\([^)]*\)/g, ''))) continue;
        const plain = s.replace(/\[([^\[\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]+/g, '');
        if (!(OURS_PAGE.test(plain) || SUBJ_RE.test(plain))) continue;
        let kind = null, trig = null, m;
        if ((m = plain.match(SCOPE)) && !BIZ_ADVICE.test(plain) && !/\b(?:what|whether|if)\s+$/i.test(plain.slice(0, m.index))) { kind = 'scope'; trig = m[0]; }
        else if (SUBJ_RE.test(plain) && (m = plain.match(BIZ_TERMS))) { kind = 'terms'; trig = m[0]; }
        else if (SUBJ_RE.test(plain) && (m = plain.match(BIZ_CRED)) && !(/^member/i.test(m[0]) && names.some(n => plain.slice(m.index + m[0].length).trim().toLowerCase().startsWith(n.toLowerCase())))) { kind = 'credential'; trig = m[0]; }   // CT-FIX: "membership of <the business>" is joining it, not a credential it holds
        if (!kind) continue;
        out.checked++;
        // an elliptical sentence ("Some can, but Tech& does not.") is read with the sentence or heading before it
        let W = words(plain, nameWords);
        if (W.length < 2) W = [...new Set(W.concat(words(i > 0 ? sents[i - 1] : prevLine, nameWords)))];
        const key = kind === 'credential' ? keyOf(trig) : stem((norm(trig).split(' ').filter(w => !STOPW.has(w) && !nameWords.includes(w))[0]) || norm(trig));
        const supported = cs.some(c => {
          if (kind === 'scope' ? !c.neg : !(key && c.n.includes(key))) return false;
          if (kind === 'credential' && /\d/.test(key)) return true;   // the same number on the site's own pages: "20+ Years"
          const hit = W.filter(w => c.w.has(w)).length; return W.length ? hit / W.length >= 0.5 : false;
        });
        if (!supported) out.flags.push({ kind, trigger: trig, sentence: s, rewrite: neutral(s, { kind, corpus, business: names[0] }) });   // CT-FIX: the whole sentence (Content QA finds and wraps it); a display cut is the reader's
      }
      prevLine = L;
    }
    return out;
  }
  // ---- E-CLAIM (2026-10-21, pre-launch run exec 42): what a page PROMISES in the business's name must be on file ----
  // Live (exec 42, techand.ai "ai consultant") the page promised "You receive a prioritised use-case backlog, data readiness findings and
  // an ROI case", "We test a proof of concept ... documented test results", "You receive a runbook and monitoring dashboards", a training
  // plan and "a self-study pack", "document each decision for your audit team" and "we stop there". The client states none of it.
  // CT-FIX (2026-10-22, labelled set harness/accuracy/claims.json): the first version listed commitment VERBS, so it missed every promise
  // phrased another way ("we have delivered 150 projects", "our fixed fee starts at USD 15,000", "training is included at no extra cost",
  // a verb-less deliverable under "What you get", every Arabic sentence) and flagged a page's own call to action and a guide's narration.
  // It now decides by SUBJECT, not by verb. A sentence is a commitment of the business when:
  //   * the business is its grammatical subject: "we / we'll / we're / we have", a sentence that opens with "our <anything>", the
  //     business's name in the first words ("Every Azdan implementation takes ...", "As a Microsoft partner, Tech& implements ..."), the
  //     name followed by a verb anywhere, or "with us / from us / by <name>";
  //   * in a section about the business (its H2 group names it, speaks as we / our in a subject, or is headed by a phase on file): an offer
  //     to the reader ("you will receive / your team gets ..."), a passive line ("is delivered / are included / are part of the service"),
  //     a cost or duration line ("Membership costs EUR 2,500"), a phase or training line;
  //   * a list item under a business lead-in ("Our engagement includes:", or a heading such as "What you get from Tech&"): each item
  //     inherits the lead-in, verb or not. Table rows, headings and the meta description are read the same way (subject rules only).
  // Never a commitment: a question; the page's call to action (an imperative in the closing / CTA section, "<imperative> and we will
  // ...", "our team will reply ..."), unless it names a price, quote, fee or guarantee; guide narration ("in this guide we cover ...",
  // "below we map ..."); words inside quotation marks; a worked example ("say we start with ..."); a sentence whose agent is a named third
  // party ("you receive a TRN from the FTA"); "we" inside a relative clause ("most distributors we work with ...").
  // Support: one corpus sentence (or two adjacent ones: a fact is often split over a line break) carries at least half of its content
  // words, every number it states is on file as a whole number (number words are digits, "two decades" = 20 years, "round-the-clock" =
  // 24/7), and every strong qualifier it uses (only, exclusive, platinum, gold, largest, leading, first ...) is on that same fact.
  // Arabic: normalised like the keyword gate (alef forms, ta marbuta, alef maqsura, diacritics, tatweel, Arabic-Indic digits); a sentence
  // in the first person plural ("نحن / نقدم / نضمن / لدينا / فريقنا ...") or an offer ("ستحصل") is a commitment; its business terms are
  // read through a small bilingual lexicon and held against the same facts with the same rule (fewer than two terms read = cannot be
  // checked = flagged for the owner).
  const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, hundred: 100 };
  // the same meaning in the words a writer or a site uses: applied to the claim and to the facts before anything is compared
  // CT-FIX2 (live page 2026-10-22, D1): the long and the short name of a place are one name ("United Arab Emirates" = "UAE")
  const canon = (s) => String(s || '')
    .replace(/\bthe united arab emirates\b|\bunited arab emirates\b/gi, 'UAE').replace(/\bkingdom of saudi arabia\b|\bsaudi arabia\b/gi, 'KSA').replace(/\bgulf cooperation council\b/gi, 'GCC')
    .replace(/\b(?:a|one) decade\b/gi, '10 years').replace(/\b(two|three|four|five) decades\b/gi, (m, n) => (NUMW[n.toLowerCase()] * 10) + ' years')
    .replace(/\b(?:a|one) dozen\b/gi, '12').replace(/\b(?:around|round)[- ]the[- ]clock\b|\b24\s*x\s*7\b|\b24 hours a day,? 7 days a week\b|\b24 hours a day\b/gi, '24/7')
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|hundred)\b/gi, (m) => String(NUMW[m.toLowerCase()]))
    .replace(/(\d)\s*-\s*(day|week|month|year|hour|minute)s?\b/gi, '$1 $2s');
  // whole numbers only: "within 10 days" is not supported by "2010", "100" or "10x"; a single digit counts only with its unit ("8 weeks")
  const UNIT = '(?:days?|weeks?|months?|years?|hours?|minutes?|business days|working days)';
  const numsOf = (s) => {
    const t = canon(s); const out = [];
    for (const m of t.matchAll(/(?<![\w.,])(\d[\d,]*(?:\.\d+)?)(?![\w])/g)) { const n = m[1].replace(/,/g, '').replace(/\.0+$/, '');
      if (/^\d$/.test(n)) { const u = t.slice(m.index + m[0].length).match(new RegExp('^\\+?\\s+(?:to \\d+\\s+)?(' + UNIT + ')', 'i')); if (u) out.push(n + ' ' + stem(u[1].split(' ').pop())); }
      else out.push(n); }
    return out;
  };
  const STRONG = /\b(?:only|sole|exclusive\w*|platinum|gold|silver|diamond|elite|premier|largest|biggest|leading|first|#1|number one|best|official|award[- ]winning)\b/gi;
  const ARABIC = /[؀-ۿ]/;
  const arNorm = (s) => String(s || '').replace(/[ً-ْٰـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/٬/g, ',');
  // business terms in Arabic (normalised, without the article) -> the English word the facts use; phrases first
  const AR_LEX = [['على مدار الساعه', '24/7'], ['طوال ايام الاسبوع', '24/7'], ['المنطقه الحره', 'freezone'], ['دليل تشغيل', 'runbook'], ['لوحات متابعه', 'monitoring dashboards'],
    ['نموذج تجريبي', 'pilot'], ['النموذج التجريبي', 'pilot'], ['نت سويت', 'netsuite'], ['ذكاء اصطناعي', 'ai'], ['عامين', '2 years'], ['سنتين', '2 years'],
    ['دعم', 'support'], ['خبره', 'experience'], ['عام', 'years'], ['عاما', 'years'], ['اعوام', 'years'], ['سنه', 'years'], ['سنوات', 'years'], ['قطاع', 'industry'],
    ['مكتب', 'office'], ['مقر', 'based'], ['مطار', 'airport'], ['دبي', 'dubai'], ['امارات', 'uae'], ['خليج', 'gcc'], ['سعوديه', 'ksa'], ['مصر', 'egypt'], ['شريك', 'partner'],
    ['مايكروسوفت', 'microsoft'], ['اوراكل', 'oracle'], ['تنفيذ', 'implementation'], ['ضمان', 'guarantee'], ['نضمن', 'guarantee'], ['استرداد', 'refund'], ['اموال', 'money'],
    ['شهاده', 'certification'], ['معتمد', 'certified'], ['رسوم', 'fee'], ['تكلفه', 'cost'], ['سعر', 'price'], ['درهم', 'aed'], ['تقييم', 'assessment'], ['جاهزيه', 'readiness'],
    ['اطلاق', 'go-live'], ['تدريب', 'training'], ['اسبوع', 'weeks'], ['اسابيع', 'weeks'], ['شهر', 'months'], ['اشهر', 'months'], ['يوم', 'days'], ['ايام', 'days'], ['مجاني', 'free'],
    ['مجانا', 'free'], ['خصم', 'discount'], ['مستشار', 'consultant'], ['مستشارون', 'consultants'], ['عملاء', 'clients'], ['مشروع', 'project'], ['مشاريع', 'projects'], ['ترخيص', 'licence'],
    ['بيانات', 'data'], ['واحد', '1'], ['اثنان', '2'], ['ثلاثه', '3'], ['اربعه', '4'], ['خمسه', '5'], ['سته', '6'], ['سبعه', '7'], ['ثمانيه', '8'], ['تسعه', '9'], ['عشره', '10'], ['عشرين', '20']]
    .map(([a, e]) => [arNorm(a).split(' ').map(w => w.replace(/^ال(?=\S{3,})/, '')).join(' '), e]);
  const AR_WE = new Set(['نحن', 'لدينا', 'عندنا', 'نقدم', 'نوفر', 'نضمن', 'نلتزم', 'نتعهد', 'نعمل', 'نساعد', 'نبني', 'نصمم', 'ننفذ', 'نسلم', 'نتقاضى', 'نفرض', 'ندير', 'نخدم', 'نختبر', 'ندرب', 'نراجع', 'نرد', 'سنقوم', 'سنقدم', 'سنوفر', 'سنرسل', 'سنسلم'].map(arNorm));
  const AR_OFFER = new Set(['ستحصل', 'تحصل', 'ستتلقى', 'تتلقى', 'ستستلم'].map(arNorm));
  const AR_CTA = /^(?:احجز|تواصل|اتصل|اطلب|ابدا|سجل|راسلنا|ارسل|انضم|جرب|تحدث)/;
  const AR_NOT_OURS = new Set(['هنا', 'احيانا', 'لنا'].map(arNorm));
  const arTokens = (s) => arNorm(s).replace(/[^؀-ۿ0-9a-z%\s]/gi, ' ').split(/\s+/).filter(Boolean);
  const arStrip = (w) => w.replace(/^(?:وال|بال|لل|فال|كال|ال|و|ب|ل|ف)(?=\S{3,})/, '');
  const arOurs = (s) => { const T = arTokens(s); if (AR_CTA.test(T[0] || '')) return null;
    if (T.some(w => AR_WE.has(w) || AR_WE.has(arStrip(w)) || (w.length >= 5 && /نا$/.test(w) && !AR_NOT_OURS.has(w)))) return 'we';
    if (T.some(w => AR_OFFER.has(w))) return 'offer'; return null; };
  const arToEnglish = (s) => { let t = ' ' + arTokens(s).map(arStrip).join(' ') + ' '; const hits = [];
    for (const [a, e] of AR_LEX) { const re = new RegExp('(?:^|\\s)(?:ال)?' + a.replace(/\s+/g, '\\s+(?:ال)?') + '(?:نا|ها|كم|ك)?(?=\\s)', 'g'); if (re.test(t)) { hits.push(e); t = t.replace(re, ' '); } }
    const digits = (s.match(/\d[\d,]*/g) || []).concat((arNorm(s).match(/\d[\d,]*/g) || []));
    const lat = (String(s).match(/[A-Za-z][A-Za-z0-9&-]+/g) || []);
    return { text: [...new Set(digits)].join(' ') + ' ' + lat.join(' ') + ' ' + hits.join(' '), terms: hits.length + lat.length };
  };
  const SAY_RE = /\b(?:says?|said|states?|stated|notes?|noted|told|according to|writes?|wrote|explains?|explained)\b/i;
  const NARR_OPEN = /^(?:in this (?:guide|article|post|page|section|piece|checklist)|in the (?:next|following) sections?|in the sections? below|below|above|here|next|throughout this (?:guide|article|page)|as we (?:saw|said|noted|explained|mentioned)|later in this (?:guide|article))\b/i;
  const NARR_VERB = /^(?:we|we['’]ll)\s+(?:will\s+)?(?:cover|explain|walk (?:you )?through|look at|outline|list|compare|answer|explore|discuss|break down|summari[sz]e|unpack|examine|describe|go through|show you)\s+(?:the|these|this|what|how|why|when|which|each|every|\d+|both|all)\b/i;
  const EXAMPLE_RE = /^(?:say|suppose|imagine|assume|picture|let['’]?s say|for (?:example|instance), (?:say|suppose|imagine|if))\b/i;
  const ADVICE_WE = /^(?:we|we['’]d)\s+(?:would\s+|always\s+|strongly\s+)?(?:recommend|suggest|advise|encourage|urge)\b/i;
  const CTA_START = /^(?:book|call|contact|talk|email|e-mail|schedule|get in[- ]touch|arrange|request|get a|get your|get started|share|send|ask|tell us|reach|start|join|sign up|try|download|visit|speak|let['’]s|fill in|message|claim|see how|find out|learn more|ready to|read|see|explore|discover|check out|browse|compare)\b/i;
  // CT-FIX2 (live page 2026-10-22, D2): "To test one use case first, [book a discovery call]" is an invitation behind a purpose clause
  const PURPOSE_LEAD = /^(?:to|if you (?:want|need|would like) to|when you are ready to|for)\s+[^,]{3,80},\s+/i;
  const CTA_HEAD = /\b(?:next steps?|get started|getting started with us|contact|talk to|book|ready to|let['’]s talk|work with us|request|speak to|get in touch|start (?:your|a|with))\b/i;
  const CTA_FOLLOW = /\b(?:reply|replies|respond|responds|get back to you|call you back|be in touch|contact you|review (?:it|them|your|the details)|(?:confirm|check|tell you) (?:whether|which|if)|send (?:you )?(?:a |the )?(?:written )?(?:plan|proposal|summary|recommendation|outline|next steps)|prepare a (?:fixed-scope |short )?(?:proposal|plan)|set up a call|arrange a call)\b/i;
  const CTA_TERMS = /\b(?:quotes?|quoted|price[sd]?|pricing|fees?|cost|guarantee\w*|refund\w*|money[- ]back|warrant\w*|discount\w*)\b|(?:aed|usd|eur|gbp|sar|\$|€|£)\s?\d/i;
  // ---- H2 (2026-10-27, R1_PIPELINE_ANALYSIS.md: the four production pages 949 / 2195 / 2552 / 2575) ----
  // Of 33 sentences flagged as unsupported statements about the client, 9 were generic advice to the reader and 4 calls to action. The
  // shapes the rules read as commitments, and are not:
  //   * an instruction to the reader, also as a list item under "We use five steps:" ("Inventory every customisation ...", "Map each
  //     report ...", "Run a parallel close ...") or after a short label ("AED and multi-currency. Ask how ...");
  //   * a buyer checklist item ("Why it matters: ... What to ask: ...") and an item of a readiness checklist ("One controls engineer and
  //     one data owner are named to own the pilot." under "Is your plant ready? A readiness checklist");
  //   * an invitation whose only promise is the conversation itself ("Book a consultation and we will test your shortlist against these
  //     criteria"), "Get in-touch" written with a hyphen, and "We will confirm whether ..." in the closing section.
  // An imperative under a lead-in that lists what the business delivers ("Our engagement includes:") is still read as a commitment.
  const IMPER = /^(?:inventory|classify|map|cleanse|clean up|run|check|ask|confirm|test|review|agree|define|document|set|plan|choose|pick|list|compare|budget|train|measure|start|keep|make|use|write|build|decide|identify|assess|validate|verify|prepare|involve|name|assign|segment|fit|skip|shortlist|avoid|limit|track|record|collect|export|archive|retire|replace|rebuild|reconcile|complete|schedule|estimate|secure|protect|align|prioriti[sz]e|score|rank|interview|gather|capture|label|monitor|log|weigh|insist on|require|treat|give|separate|apply|bring|move|freeze|lock|switch|upgrade|migrate|connect|integrate|expect|look for|watch|note|read|tie|link|cut|drop|add|remove|split|group|sort|count)\s+(?:every|each|all|the|a|an|your|our|one|two|three|four|five|six|how|whether|what|which|who|when|where|any|this|these|those|it|them|only|no|master|data|for|on|in|with|at|up|down|out|off|vendors|partners|reports|systems|users|staff|people|teams?|both|several|key|critical|current|existing|legacy|old|new)\b/i;
  const LABEL_LEAD = /^[A-Z][^.:!?]{1,50}[.:]\s+(?=[A-Z])/;   // "AED and multi-currency. Ask how ..." -> "Ask how ..."
  const CHECK_ITEM = /\b(?:what to ask|why it matters|what to check|questions? to ask|ask (?:how|whether|which|who|what|if|for|about))\b/i;
  const CHECKLIST_HEAD = /\b(?:checklist|check before|is your [^?]{1,40} ready|are you ready|readiness (?:check|test|questions)|self[- ]check|questions to ask|what to ask|before you (?:choose|buy|sign|start|shortlist|commit))\b/i;
  const INVITE_AND = /^(?:book|request|schedule|arrange|get in[- ]touch|contact|call|talk to|speak to|ask for|start with)\b[^.]{0,80}?\b(?:consultation|call|meeting|session|demo|review|assessment|chat|conversation)\b[^.]{0,40}?\b(?:and|then|so)\s+(?:we|our team)(?:\s+will|['’]ll)?\s+(?:review|test|check|confirm|assess|discuss|answer|walk you through|look at|go through|map|compare)\b/i;
  const TIME_TERM = /\b(?:within|in under|in less than)\s+\d|\b\d+\s*(?:hours?|days?|weeks?|months?|business days|working days)\b/i;
  const STANCE_VERB = /^(?:say|says|believe|think|feel|know|mean|tell|note|see|find|prefer|like|love|value|care|treat|consider|admit|agree|disagree)\b/i;
  const COMMIT_VERB = /\b(?:test|tests|build|builds|design|designs|deliver|delivers|provide|provides|offer|offers|document|documents|train|trains|run|runs|give|gives|hand|hands|include|includes|cover|covers|stop|stops|tell|tells|guarantee|guarantees|commit|commits|charge|charges|bill|bills|invoice|invoices|quote|quotes|set up|sets up|assign|assigns|monitor|monitors|support|supports|manage|manages|handle|handles|migrate|migrates|implement|implements|deploy|deploys|integrate|integrates|review|reviews|audit|audits|write|writes|create|creates|produce|produces|prepare|prepares|assess|assesses|track|tracks|measure|measures|refund|refunds|promise|promises|ensure|ensures|keep|keeps|work|works|serve|serves|start|starts|begin|begins|complete|completes|respond|responds|reply|replies|host|hosts|maintain|maintains|operate|operates|resell|resells|sell|sells|license|licenses|certif(?:y|ies)|has|have|had|is|are|was|were|holds?|employs?|costs?|takes?|lasts?|comes?|wins?|won)\b/;
  const OFFER_RE = /\b(?:you|your (?:team|teams|staff|people|users|admins|organisation|organization|business|company))\s+(?:will\s+|['’]ll\s+|also\s+|then\s+|always\s+)?(?:receive|receives|get|gets|keep|keeps|walk away with|leave with|are given|are handed|can expect|will have)\b|\b(?:business users|users|admins|makers)\s+(?:will\s+)?(?:get|gets|receive)\b/i;
  const TRAIN_RE = /^(?:admins|makers|(?:business )?users|staff|employees|your (?:team|staff|admins|users|people))\s+(?:learn|are trained|get trained|receive training)\b/i;
  const PHASE_RE = /^(?:this|each|every|the)\s+(?:phase|stage|step|engagement|service|workstream|programme|program|package|plan)\s+(?:covers|includes|ends|delivers|starts|runs|takes|comes with)\b/i;
  const PASSIVE_RE = /\b(?:is|are|will be|comes?|come)\s+(?:also\s+|always\s+)?(?:delivered|included|provided|offered|covered|handled|priced|billed|charged|backed|guaranteed|agreed|named|assigned|documented|defined|signed off|set up|tested|trained|reviewed|free of charge|at no (?:extra )?cost|part of (?:the|every|each|our|all)|available (?:to|for|with|at)|bundled|built in|supplied)\b/i;
  const COSTTIME_RE = /\b(?:costs?|starts? at|is priced at|takes|lasts|runs for)\s+(?:about\s+|around\s+|from\s+|just\s+|only\s+)?(?:(?:aed|usd|eur|gbp|sar|\$|€|£)\s?)?\d/i;
  const BILL_RE = /\b(?:quote|quotes|quoted|invoice\w*|billed|billing|line item|separate line|fees?|payment|deposit|retainer|hourly|day rate|licen[cs]es? (?:sit|are|is)|charged?)\b/i;
  const LEAD_HEAD = /\b(?:what you get|you get|you receive|deliverables?|includes?|included|what (?:we|\S+) (?:deliver|delivers|does|do|handles?|offers?|covers?|provides?)|our (?:services|engagement|approach|offer|packages?|scope))\b/i;
  // words that say nothing on their own about what is promised: they never count for or against support
  const GENERIC = new Set('you your receive get gets keep give gives offer provide include includes cover covers phase stage step engagement service then also each every well real live new own way part make makes work business client clients team teams solution solutions reason scope sometimes have has more than over typical typically either before after'.split(' ').map(stem));
  // a name that is only part of a fuller name of the business names something else ("peppol" is the network, "OpenPeppol" the
  // organisation): only the full names are a subject
  const fullNames = (list) => { const ns = (list || []).map(n => String(n || '').trim()).filter(n => n.length >= 3); const k = (n) => norm(String(n).replace(/&/g, 'and')).replace(/ /g, '');
    return ns.filter(n => !ns.some(o => k(o) !== k(n) && k(o).includes(k(n)))); };
  function commitments(text, corpus, opts = {}) {
    const t = String(text || ''); const out = { flags: [], checked: 0 };
    if (!t.trim()) return out;
    const names = fullNames(opts.names);
    const nameWords = [...new Set(names.flatMap(n => norm(n).split(' ')).filter(Boolean))];
    const skip = new Set((opts.skip || []).map(s => norm(s)));
    const NAMES = names.map(n => (/^\w/.test(n) ? '\\b' : '') + escR(n) + (/\w$/.test(n) ? '\\b' : '')).join('|');
    const NAME_RE = NAMES ? new RegExp('(?:' + NAMES + ')', 'i') : null;
    const NAME_VERB = NAMES ? new RegExp('(?:' + NAMES + ')(?:[\'’]s)?(?:\\s+(?:also|then|now|always|typically|usually|will|can|has|have))*\\s+' + COMMIT_VERB.source.slice(2), 'i') : null;
    const NAME_BY = NAMES ? new RegExp('\\b(?:with|from|by|at)\\s+(?:' + NAMES + ')', 'i') : null;
    // H2 (2026-10-27, exec 2195): "Nova& explains which edition suits UAE firms." says what the page explains, like "in this guide we cover ..."
    const NAME_NARR = NAMES ? new RegExp('^(?:' + NAMES + ')(?:\\s*\\([^)]*\\))?\\s+(?:explains|describes|outlines|shows|covers|compares|walks you through|sets out|answers)\\s+(?:which|how|what|why|when|whether|the|each|every)\\b', 'i') : null;
    const WE_SUBJ = /(?:^|[,;:]\s*|\b(?:and|but|so|then|that|because|where|when|if|once|after|before|until|while|which|or)\s+)(?:we|we['’](?:ll|re|ve|d))\s+(?!recommend|suggest|advise|encourage|urge)\S/i;
    const OUR_SUBJ = /(?:^|\b(?:and|but|so|then|because|while)\s+|[;:]\s*)our\s+\S+(?:\s+\S+){0,5}?\s+(?:is|are|was|were|has|have|will|can|also|costs?|starts?|takes?|includes?|covers?|runs?|lets?|helps?|handles?|monitors?|provides?|delivers?|offers?|works?|holds?|builds?|designs?|comes?|begins?|ends?|means?|gives?|charges?|bills?|supports?|serves?|keeps?|treats?|does|did|consists?)\b/i;
    const WITH_US = /\b(?:with|from|by)\s+us\b/i;
    const lead = (s) => s.replace(/^(?:yes|no|in short|in practice|today|also|first|next|finally|then|so|and|but|instead|however|in addition|for that reason|as a result|on top of that|after go-live|unlike [^,]{3,60}|as an? [^,]{3,60}|for [^,]{3,40}|after [^,]{3,40}|once [^,]{3,40}|during [^,]{3,40}|in [^,]{3,40}|at [^,]{3,40}|with [^,]{3,40}|if [^,]{3,80}|when [^,]{3,60}|where [^,]{3,60}),\s+/i, '');
    const nameFirst = (s) => { if (!NAME_RE) return false; const w = s.split(/\s+/).slice(0, 4).join(' '); const m = w.match(NAME_RE); if (!m) return false;
      const before = w.slice(0, m.index).trim().toLowerCase(); return !/\b(?:of|for|to|with|from|about|by|at|than|like|on|in)$/.test(before); };
    const bizSubject = (p) => { const s = lead(p);
      if (WE_SUBJ.test(s) && !ADVICE_WE.test(s)) return 'we';
      if (OUR_SUBJ.test(s)) return 'our';
      if (nameFirst(s) || (NAME_VERB && NAME_VERB.test(s))) return 'name';
      if (WITH_US.test(s) || (NAME_BY && NAME_BY.test(s))) return 'with';
      return null; };
    const quoteless = (s) => s.replace(/["“][^"“”]{3,300}["”]/g, ' ').replace(/\s+/g, ' ').trim();
    // the third party who acts: "from the FTA", "issued by the Ministry", "<Org> says"
    const thirdParty = (s) => { const m = s.match(/\b(?:from|by|issued by|with)\s+(?:the\s+)?([A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*)*)/); return !!(m && !(NAME_RE && NAME_RE.test(m[1])) && !/^(?:Us|Our|We)$/.test(m[1])); };
    const cnorm = norm(canon(corpus));
    const cnums = new Set(numsOf(corpus));
    const csents = String(corpus || '').split(/(?<=[.!?])\s+|\n+/).map(s => canon(s)).filter(s => s.trim());
    const cs = []; for (let i = 0; i < csents.length; i++) { const one = csents[i]; const two = i + 1 < csents.length ? one + ' ' + csents[i + 1] : one;
      for (const x of (two === one ? [one] : [one, two])) { const w = new Set(words(x, nameWords)); if (w.size) cs.push({ w, low: x.toLowerCase() }); } }
    // H2 (2026-10-27, exec 949): a site's own page states one phase as a paragraph of short sentences ("We at Nova& begin with business
    // discovery ... translated into business requirements ... through gap-fit analysis ... with an ROI assessment"), and a page sentence
    // that names the phase sums it up; no single sentence of the paragraph carries half of it. A whole paragraph (one line of the text on
    // file, at most 1,200 characters) counts too, with a higher bar: 65% of the content words and at least three of them.
    const PARA_MIN = 0.65;
    const cpara = String(corpus || '').split(/\n+/).map(x => canon(x)).filter(x => x.length <= 1200 && (x.match(/[.!?](?:\s|$)/g) || []).length >= 2)
      .map(x => ({ w: new Set(words(x, nameWords)), low: x.toLowerCase() })).filter(x => x.w.size);
    const support = (plain, english) => {
      const c0 = canon(english || plain);
      const W = [...new Set(words(c0, nameWords))].filter(w => !GENERIC.has(w));
      const nums = numsOf(c0);
      const numsOk = nums.every(n => cnums.has(n) || (/ /.test(n) && cnorm.includes(n.split(' ')[0] + ' ' + n.split(' ')[1].slice(0, 4))));
      const strong = [...new Set((c0.match(STRONG) || []).map(x => x.toLowerCase()))];
      let best = 0, para = 0;
      for (const c of cs) { const r = W.length ? W.filter(w => c.w.has(w)).length / W.length : 0; if (r > best && strong.every(q => c.low.includes(q))) best = r; }
      if (W.length >= 3) for (const c of cpara) { const r = W.filter(w => c.w.has(w)).length / W.length; if (r > para && strong.every(q => c.low.includes(q))) para = r; }
      const byPara = best < 0.5 && para >= PARA_MIN;
      return { W, best: byPara ? para : best, numsOk, ok: numsOk && W.length > 0 && (best >= 0.5 || byPara), ...(byPara ? { paragraph: true } : {}) };
    };
    // H2 (2026-10-27, execs 949 / 2552 / 2575): "We work from Faisalabad as well as Ajman, so site visits ... are practical" and "We are a
    // Microsoft partner, so weigh our view of SAP with that in mind" state one fact on file and draw a consequence from it. The fact is
    // what is held against the file; the consequence is read only when it is itself a term (a price, a guarantee, a number not on file)
    // or a commitment in the business's own voice ("..., so we deliver it in 4 weeks"); a stance ("so we also say where ...") is not. Only a
    // head in the business's own voice (we / our / its name) is split, and a consequence that limits or ranks ("only", "first") is read whole.
    const SO_RE = /^(.{8,}?),\s+so\s+(.{6,})$/i; const STRONG_ONE = new RegExp(STRONG.source, 'i');
    const supportSo = (plain) => { const sp = supportJoined(plain); if (sp.ok) return sp; const m = plain.match(SO_RE); if (!m) return sp;
      const tail = m[2]; const tn = numsOf(tail); const hb = bizSubject(m[1]);
      if (!hb || hb === 'with' || STRONG_ONE.test(tail.replace(/\bnot (?:always )?(?:the|a)\s+(?:best|first|only|right)\b/gi, ' ')) || CTA_TERMS.test(tail) || TIME_TERM.test(canon(tail)) || !tn.every(n => cnums.has(n))) return sp;
      const tw = tail.match(/^(?:we|we['’]ll|our team)\s+(?:(?:also|then|always|will|can|usually|typically)\s+)*(\S+)/i);
      if (tw && !STANCE_VERB.test(tw[1]) && !supportJoined(tail).ok) return sp;
      const hs = supportJoined(m[1]); return hs.ok ? { ...hs, so_split: true } : sp; };
    // CT-FIX2 (live page 2026-10-22, D1): "We serve enterprises across the UAE and the GCC and bring 20+ years of industry experience" joins
    // two facts that sit in two places on file; each half is held against the facts on its own, and the sentence is supported when both are
    const JOIN_RE = /,?\s+and\s+(?=(?:we\s+|also\s+)?(?:bring|brings|have|has|hold|holds|serve|serves|offer|offers|deliver|delivers|run|runs|work|works|employ|employs|support|supports|operate|operates)\b)/i;
    const supportJoined = (plain, english) => { const sp = support(plain, english); if (sp.ok || english || !JOIN_RE.test(plain)) return sp;
      const parts = plain.split(JOIN_RE).map(x => x.trim()).filter(x => x.length >= 8); if (parts.length < 2) return sp;
      const subj = (plain.match(/^(\S+(?:\s+\S+)?)\s/) || [])[1] || '';
      const sps = parts.map((x, i) => support(i === 0 ? x : subj + ' ' + x));
      return sps.every(x => x.ok) ? { ...sp, best: Math.min(...sps.map(x => x.best)), ok: true, joined: true } : sp; };
    // the facts on file closest to a sentence (for the second reader): up to 3, the best word overlap first
    const topFacts = (plain) => { const W = [...new Set(words(canon(plain), nameWords))].filter(w => !GENERIC.has(w)); if (!W.length) return [];
      const sc = []; for (let i = 0; i < csents.length; i++) { const ws = new Set(words(csents[i], nameWords)); const r = W.filter(w => ws.has(w)).length / W.length; if (r > 0) sc.push([r, i]); }
      sc.sort((a, b) => b[0] - a[0]); return sc.slice(0, 3).map(([, i]) => csents[i].trim().slice(0, 400)); };
    // a phase or a service the business names on file, as the subject: "Run & Optimize covers ...", "Assess & Envision includes ..."
    const PHASE_SUBJ = /^([A-Z][\w-]*(?:\s+(?:&|and)\s+[A-Z][\w-]*)+)\s+(?:also\s+|then\s+)?(?:covers?|includes?|adds?|extends?|delivers?|provides?|ends?|starts?|runs?|takes?|gives?|keeps?|sets?|handles?|brings?|is|are)\b/;
    const phaseSubject = (s) => { const m = s.match(PHASE_SUBJ); return !!(m && norm(m[1]).length >= 6 && cnorm.includes(norm(m[1]))); };
    const TITLE_SUBJ = /^((?:[A-Z][\w&-]*\s+){0,3}[A-Z][\w&-]*)\s+(?:also\s+)?[a-z]+s\b/;
    const onFileSubject = (s) => { const m = s.match(TITLE_SUBJ); return !!(m && norm(m[1]).length >= 6 && cnorm.includes(norm(m[1]))); };
    const cands = []; const seenC = new Set();
    const addCand = (o) => { const k = norm(o.plain); if (!k || seenC.has(k)) return; seenC.add(k); cands.push(o); };
    // sections: one H2 group = the H2 and the H3s under it; a list item remembers its lead-in
    const groups = []; let g = null, para = [], lastLead = null, headLead = null;
    const flushPara = () => { if (para.length && g) { const p = para.join(' '); g.items.push({ p, kind: 'para' }); lastLead = /:\s*$/.test(p) ? p : null; } para = []; };
    for (const line of t.split('\n')) {
      const L = line.trim();
      const h = L.match(/^(#{1,6})\s+(.*)$/);
      if (h) { flushPara(); if (h[1].length <= 2 || !g) { g = { heads: [], items: [] }; groups.push(g); } g.heads.push(h[2]); headLead = h[2]; lastLead = null; g.items.push({ p: h[2], kind: 'head' }); continue; }
      if (!g) { g = { heads: [], items: [] }; groups.push(g); }
      // W0-A (2026-10-29, page-quality PLAN Fix 1, R4 D1): the meta description is search-result copy written from the brief, not a
      // statement on the page. Read as a claim, its call to action ("then book a consultation with ...") was wrapped, emptied and asked as a
      // client question (production run 3299). It is skipped like the title and the slug; PF.meta (_page_fix.js) gives it one narrow field
      // check (a price, a guarantee, a timeline or a number not on file is dropped) instead.
      if (!L || /^\[[^\]]*\]$/.test(L) || /^(?:Title|Meta Description|Meta Title|Slug|Primary Keyword|Secondary Keywords)\s*:/i.test(L)) { flushPara(); if (!L) { /* a blank line keeps the lead-in for the list below it */ } continue; }
      if (/^\|/.test(L)) { flushPara(); if (/^\|[\s:|-]+\|?$/.test(L)) { const hd = g.items[g.items.length - 1]; if (hd && hd.kind === 'table') g.items.pop(); continue; }   // the header row is labels, not a statement
        g.items.push({ p: L.replace(/^\||\|$/g, '').split('|').map(x => x.trim()).filter(Boolean).join('; ') + '.', kind: 'table' }); continue; }
      if (/^(?:[-*]|\d+[.)])\s+/.test(L)) { const leadIn = para.length ? para.join(' ') : null; flushPara(); g.items.push({ p: L.replace(/^(?:[-*]|\d+[.)])\s+/, ''), kind: 'li', lead: leadIn && /:\s*$/.test(leadIn) ? leadIn : lastLead, head: headLead }); continue; }
      para.push(L);
    }
    flushPara();
    // CT-FIX2 (live page 2026-10-22, D3): an image caption is read as a statement on the page (card 3 repeated the go / no-go promise)
    for (const c of (opts.captions || [])) { const txt = String(c || '').trim(); if (txt) groups.push({ heads: [], items: [{ p: txt, kind: 'caption' }], captions: true }); }
    const headOnFile = (hd) => { const pre = norm(String(hd).split(':')[0]); return pre.length >= 6 && cnorm.includes(pre); };
    const clean = (s) => s.replace(/!?\[([^\[\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim();
    const sentsOf = (p) => p.replace(/\*\*/g, '').split(/(?<=[.!?])\s+(?=[A-Z"(\[“؀-ۿ])|(?<=[.!?؟])\s+/).map(s => s.trim()).filter(Boolean);
    const isLast = (G) => groups.filter(x => x.heads.length).slice(-1)[0] === G && groups.filter(x => x.heads.length).length >= 2;
    const ctaGroup = (G) => G.heads.some(hd => CTA_HEAD.test(hd) || /\?\s*$/.test(hd) && /\b(?:ready|want|need) to\b/i.test(hd)) || isLast(G);
    for (const G of groups) {
      const aboutBiz = !!G.captions || G.heads.some(hd => headOnFile(hd) || (NAME_RE && NAME_RE.test(hd)) || /\b(?:we|our|us)\b/i.test(hd))
        || G.items.some(it => it.kind === 'para' && sentsOf(it.p).some(s => bizSubject(quoteless(clean(s)))));
      const cta = ctaGroup(G);
      for (const it of G.items) {
        if (it.kind === 'head' && !(WE_SUBJ.test(lead(clean(it.p))) || (NAME_VERB && NAME_VERB.test(clean(it.p))))) continue;   // a heading is read only when it is a sentence with the business as subject ("Why Tech&" is a label)
        const sents = (it.kind === 'li' || it.kind === 'table' || it.kind === 'head' || it.kind === 'caption') ? [it.p] : sentsOf(it.p); let lastBill = false;
        for (const s of sents) {
          const plain0 = clean(s);
          const full = s.replace(/^[-*]\s+/, '');
          if (plain0.length < 12 || /[?؟]\s*$/.test(plain0) || /[\[\]]/.test(s.replace(/!?\[[^\[\]]*\]\([^)]*\)/g, '')) || skip.has(norm(s))) { lastBill = skip.has(norm(s)) && BILL_RE.test(plain0); continue; }
          if (ARABIC.test(plain0)) {   // Arabic: the first person plural or an offer; the same support rule through the lexicon
            const why = arOurs(plain0); if (!why || (why === 'offer' && !aboutBiz)) continue;
            out.checked++;
            const en = arToEnglish(plain0); const sp = support(plain0, en.text);
            if (opts.trace) out.trace = (out.trace || []).concat([{ s: plain0.slice(0, 90), why: 'ar-' + why, W: sp.W, best: Math.round(100 * sp.best), numsOk: sp.numsOk }]);
            if (sp.ok && en.terms >= 2) { if (opts.collect) addCand({ sentence: full, plain: plain0, why: 'ar-' + why, rule_flag: false, support: Math.round(100 * sp.best), kind: 'process', where: it.kind, facts: topFacts(en.text) }); continue; }
            const ek = en.text;
            const akind = /guarantee|refund/.test(ek) ? 'guarantee' : /fee|cost|price|aed|discount|free/.test(ek) ? 'pricing' : /certif/.test(ek) ? 'credential' : /weeks|days|months/.test(ek) ? 'timeline' : why === 'offer' ? 'deliverable' : 'process';
            out.flags.push({ kind: akind, sentence: full, support: Math.round(100 * sp.best), where: it.kind, rewrite: neutral(full, { kind: akind, corpus, business: names[0] }) });
            if (opts.collect) addCand({ sentence: full, plain: plain0, why: 'ar-' + why, rule_flag: true, support: Math.round(100 * sp.best), kind: akind, where: it.kind, facts: topFacts(en.text) });
            continue;
          }
          if (it.kind === 'para' && /:\s*$/.test(plain0)) { lastBill = false; continue; }   // a lead-in ("Our engagement includes:") introduces the list; its items are read
          const hasQuote = /["“][^"“”]{3,300}["”]/.test(plain0);
          const plain = quoteless(plain0);
          if (hasQuote && SAY_RE.test(plain)) { lastBill = false; continue; }   // a quotation with its speaker: their words, not ours
          const L0 = lead(plain);
          if (ADVICE_WE.test(L0) && opts.collect && !NARR_OPEN.test(plain)) addCand({ sentence: full, plain, why: 'advice', rule_flag: false, support: 0, kind: 'process', where: it.kind, facts: topFacts(plain) });   // "we recommend a go / no-go review ...": the second reader decides
          if (NARR_OPEN.test(plain) || NARR_VERB.test(L0) || EXAMPLE_RE.test(plain) || ADVICE_WE.test(L0)) { lastBill = false; continue; }
          const pc = plain.replace(PURPOSE_LEAD, '');   // CT-FIX2 (D2): "To test one use case first, [book a call]" is the invitation itself
          if (cta && (CTA_START.test(pc) || CTA_FOLLOW.test(pc)) && !CTA_TERMS.test(pc)) { lastBill = false; continue; }   // the call to action invites a conversation; a price or a guarantee in it is still a term
          if (CTA_START.test(pc) && !/\b(?:and|then)\s+(?:we|our team)\b/i.test(pc) && !CTA_TERMS.test(pc)) { lastBill = false; continue; }   // an imperative on its own is advice or an invitation
          // H2 (2026-10-27): advice to the reader, a buyer or readiness checklist item, an invitation to the conversation on file, the page's
          // own narration in the business's name (see IMPER above); an imperative under a lead-in that lists deliverables is still read
          const pcl = (it.kind === 'li' || it.kind === 'table') ? pc.replace(LABEL_LEAD, '') : pc;
          const bizLead = it.kind === 'li' && !!it.lead && LEAD_HEAD.test(it.lead);
          if (!bizLead && !CTA_TERMS.test(pc) && !/\b(?:and|then)\s+(?:we|our team)\b/i.test(pcl) && (IMPER.test(pc) || IMPER.test(pcl) || CTA_START.test(pcl))) { lastBill = false; continue; }
          if (it.kind === 'li' && !bizLead && !bizSubject(plain) && (CHECK_ITEM.test(plain) || G.heads.some(hd => CHECKLIST_HEAD.test(hd)))) { lastBill = false; continue; }
          if (INVITE_AND.test(pc) && !CTA_TERMS.test(pc) && !TIME_TERM.test(canon(pc))) { lastBill = false; continue; }
          if (NAME_NARR && NAME_NARR.test(pc)) { lastBill = false; continue; }
          let why = null; const subj = bizSubject(plain);
          if (subj) why = subj;
          else if (phaseSubject(plain)) why = 'phase';   // CT-FIX2 (D3): a phase on file as the subject is the business speaking
          else if (it.kind === 'li' && ((it.lead && (bizSubject(clean(it.lead)) || (NAME_RE && NAME_RE.test(it.lead)) || LEAD_HEAD.test(it.lead) || /\b(?:we|our)\b/i.test(it.lead))) || (!it.lead && it.head && LEAD_HEAD.test(it.head) && (aboutBiz || (NAME_RE && NAME_RE.test(it.head)))))) why = 'list';
          else if (aboutBiz && it.kind !== 'head' && !thirdParty(plain)) {
            if (OFFER_RE.test(plain)) why = 'offer';
            else if (TRAIN_RE.test(plain) || PHASE_RE.test(plain)) why = 'phase';
            else if (PASSIVE_RE.test(plain) || COSTTIME_RE.test(plain)) why = 'passive';
            else if (lastBill && BILL_RE.test(plain)) why = 'billing';
          }
          if (why && (why === 'offer' || why === 'with') && thirdParty(plain)) why = null;
          lastBill = !!why && BILL_RE.test(plain);
          if (!why) {   // not a commitment to the rules; a wider net for the second reader: a section about the business, a name on file as the subject, the business named
            if (opts.collect && !thirdParty(plain) && ((aboutBiz && (COMMIT_VERB.test(plain.toLowerCase()) || OFFER_RE.test(plain) || PASSIVE_RE.test(plain))) || onFileSubject(plain) || (NAME_RE && NAME_RE.test(plain)) || /\b(?:we|our|us)\b/i.test(plain)))
              addCand({ sentence: full, plain, why: 'wide', rule_flag: false, support: 0, kind: 'process', where: it.kind, facts: topFacts(plain) });
            continue;
          }
          out.checked++;
          const lab = why === 'list' && s.match(/^\s*\*\*([^*]{3,60}?):?\*\*:?\s+\S/);   // "**AI strategy:** candidate use cases ...": the label is the service the lead-in commits to
          const sp0 = supportSo(plain); const sp = (!sp0.ok && lab && support(lab[1]).ok) ? support(lab[1]) : sp0;
          if (opts.trace) out.trace = (out.trace || []).concat([{ s: plain.slice(0, 90), why, W: sp.W, best: Math.round(100 * sp.best), numsOk: sp.numsOk }]);
          if (sp.ok || !sp.W.length) { if (opts.collect) addCand({ sentence: full, plain, why, rule_flag: false, support: Math.round(100 * sp.best), kind: 'process', where: it.kind, facts: topFacts(plain) }); continue; }   // nothing but generic words: nothing to hold against the facts
          const kind = /\b(?:charg|bill|fee|price|pricing|quote|invoice|payment|licen[cs]es? (?:sit|are)|separate line|cost|free|discount)/i.test(plain) ? 'pricing'
            : /\b(?:guarantee|warrant|refund|promise)/i.test(plain) ? 'guarantee'
              : /\b(?:within|\d+\s*(?:days?|weeks?|months?|hours?|minutes?))\b|\b(?:days|weeks|months)\b/i.test(canon(plain)) ? 'timeline'
                : /\b(?:certified|certif|accredit|partner|iso)/i.test(plain) ? 'credential'
                  : /\b(?:stop|only|not|never|scope|covers|includes)\b/i.test(plain) ? 'scope'
                    : (why === 'offer' || why === 'phase' || why === 'list' || why === 'passive' || /\b(?:deliver|provide|runbook|pack|report|dashboard|document)/i.test(plain)) ? 'deliverable' : 'process';
          // E-CLAIM / CT-FIX: the WHOLE sentence is returned (Content QA finds and wraps it in the copy); a display cut belongs to the reader
          out.flags.push({ kind, sentence: full, support: Math.round(100 * sp.best), where: it.kind, rewrite: neutral(full, { kind, corpus, business: names[0] }) });   // H2: what to do with it (additive)
          if (opts.collect) addCand({ sentence: full, plain, why, rule_flag: true, support: Math.round(100 * sp.best), kind, where: it.kind, facts: topFacts(plain) });
        }
      }
    }
    if (opts.collect) out.candidates = cands;
    return out;
  }
  // CT-FIX2 (2026-10-22): does ONE fact carry a sentence? Every number of the sentence is on that fact and at least 40% of its content
  // words. The second reader's "supported by F3" is accepted only when this holds (evaluation run 2: Haiku named a fact for "Our
  // fixed-price readiness assessment costs AED 25,000" that carries no price).
  const backs = (sent, fact) => { const c0 = canon(sent); const nums = numsOf(c0); const fn = new Set(numsOf(fact));
    if (!nums.every(n => fn.has(n))) return false;
    const W = [...new Set(words(c0, []))].filter(w => !GENERIC.has(w)); if (!W.length) return true;
    const F = new Set(words(canon(fact), [])); return W.filter(w => F.has(w)).length / W.length >= 0.4; };
  // ---- H2 (2026-10-27): what to do with a flagged sentence (R1 §3.3 and recommendation 3 / 9) ----
  // CL.neutral(sentence, { kind, corpus, business }) -> { action, neutral, needs_client_fact, question, suggestion, why }. Deterministic,
  // no model. Three outcomes:
  //   * reword: a method or step written in the business's voice keeps its value as advice to the reader, so it is rewritten without the
  //     business as subject ("We use five steps:" -> "A five-step approach works well:", "In those projects, we check that every VAT
  //     code ..." -> "Check that every VAT code ...", "As an ISO 27001 certified team, we give each AI service ..." -> "Give each AI
  //     service ..."); needs_client_fact false;
  //   * delete: a stance in the business's name with nothing to keep ("When Business Central is enough, we say so"); false as well;
  //   * ask: a deliverable, term, price, time, guarantee, credential, location or number only the client can confirm. `question` is the
  //     plain question to put to the client and `suggestion` the closest thing their own site and facts on file already say (empty when
  //     nothing is close), so the answer can start from it. needs_client_fact true.
  const NEUTRAL_KEEP = /^(?:are|is|was|were|have|has|had|hold|holds|employ|employs|serve|serves|work|works|bring|brings|deliver|delivers|offer|offers|provide|provides|charge|charges|guarantee|guarantees|promise|promises|send|sends|give you|hand)\b/i;
  const NEUTRAL_STANCE = /^(?:say|says|believe|think|feel|know|mean|tell|note|admit|agree|disagree)\b/i;
  const capFirst = (x) => x ? x.charAt(0).toUpperCase() + x.slice(1) : x;
  function neutral(sentence, o = {}) {
    const raw = String(sentence || '').replace(/^\[(?:Confirm|Owner)[^:]*:\s*/i, '').replace(/\]$/, '');
    const s0 = raw.replace(/!?\[([^\[\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim();
    const biz = String(o.business || '').trim() || 'the business';
    const kind = String(o.kind || '');
    const out = { action: 'ask', neutral: '', needs_client_fact: true, question: '', suggestion: '', why: '' };
    if (!s0) return out;
    // the closest statement the business already makes about itself (its own pages, facts, profile)
    const W = [...new Set(words(canon(s0), []))].filter(w => !GENERIC.has(w));
    let best = 0, bestS = '';
    if (W.length) for (const c of String(o.corpus || '').split(/(?<=[.!?])\s+|\n+/)) { const t = c.trim(); if (t.length < 20 || t.length > 400) continue;
      const cw = new Set(words(canon(t), [])); const r = W.filter(w => cw.has(w)).length / W.length; if (r > best) { best = r; bestS = t; } }
    const suggestion = best >= 0.25 ? bestS.slice(0, 300) : '';
    let s = s0.replace(/^(?:in (?:those|these|our|such|all|most) (?:projects|engagements|cases|implementations|rollouts),?\s+|in practice,?\s+|as an? [^,]{3,60},\s+|before [^,]{3,60},\s+)/i, '');
    // what is left once the lead is gone decides: "As an ISO 27001 certified team, we give ..." keeps only the method
    const nums = numsOf(canon(s)).filter(n => !/^365$/.test(n));
    const termy = CTA_TERMS.test(s) || TIME_TERM.test(canon(s)) || nums.length > 0 || OFFER_RE.test(s);
    const kindNow = /\b(?:guarantee|warrant|refund)/i.test(s) ? 'guarantee' : /\b(?:certified|certif|accredit|partner|iso)\b/i.test(s) ? 'credential' : (kind === 'credential' || kind === 'guarantee') ? 'process' : kind;
    const ownWork = /\b(?:consultations?|engagements?|our clients|with clients|client projects|projects we)\b/i;   // "We use this self-check in first consultations": the business's own practice, only it can say
    if (/\b(?:we|our team)\s+(?:(?:also|will|always|simply)\s+)*(?:say so|tell you so|say where|admit|believe|think|feel)\b/i.test(s0) && !termy) {
      out.action = 'delete'; out.needs_client_fact = false; out.why = 'a stance in the business\'s name that adds nothing the reader can use; delete it'; return out; }
    // "We use five steps:" -> "A five-step approach works well:"
    let m = s.match(/^(?:we|our team)\s+(?:use|follow|run|apply)\s+(?:a\s+)?([a-z0-9]+)[- ](?:steps?|stages?|phases?|checks?|questions?)\b\s*(.*)$/i);
    if (m && !termy) { const tail = m[2].replace(/^[:.]\s*/, '');
      out.neutral = 'A ' + m[1].toLowerCase() + '-step approach works well' + (tail ? ': ' + tail : ':'); out.action = 'reword'; out.needs_client_fact = false; out.why = 'a method, rewritten as advice to the reader'; return out; }
    m = s.match(/^(?:we|we['’]ll|our team)\s+((?:(?:also|then|always|first|will|can|usually|typically|carefully|still)\s+)*)([a-z-]+)\b\s*(.*)$/i);
    if (m && NEUTRAL_STANCE.test(m[2]) && !termy) { out.action = 'delete'; out.needs_client_fact = false; out.why = 'a stance in the business\'s name that adds nothing the reader can use; delete it'; return out; }
    if (m && !termy && !ownWork.test(m[3]) && !NEUTRAL_KEEP.test(m[2]) && !['guarantee', 'credential'].includes(kindNow) && m[3].length >= 8) {
      const verb = m[2].toLowerCase().replace(/^(\w+?)(?:ies)$/, '$1y');
      const rest = m[3].replace(/,?\s+and\s+(?:we|our team)\s+(?:also\s+|then\s+|will\s+)*/gi, ', and ').replace(/\bour\b/gi, 'your').replace(/\bus\b/g, 'your team');
      out.neutral = capFirst(verb) + ' ' + rest.replace(/\s+$/, ''); if (!/[.!?:]$/.test(out.neutral)) out.neutral += '.';
      out.action = 'reword'; out.needs_client_fact = false; out.why = 'a method or step, rewritten as advice to the reader'; return out; }
    // everything else needs the client: a question with the closest fact on file
    const q = s0.length > 140 ? s0.slice(0, 137).replace(/\s+\S*$/, '') + ' ...' : s0;
    const Q = { pricing: 'What does ' + biz + ' charge for this, and may the page say it?',
      guarantee: 'Does ' + biz + ' offer this guarantee in writing, and may the page say it?',
      timeline: 'How long does this take with ' + biz + ', and may the page give that time?',
      credential: 'Which certification or partner status does ' + biz + ' hold for this, and may the page name it?',
      deliverable: 'What does a client of ' + biz + ' receive at this step?',
      scope: 'Does ' + biz + ' do this, and is it part of every engagement?' };
    out.question = (Q[kindNow] || 'Is this true for ' + biz + '?') + ' The page says: "' + q + '"';
    out.suggestion = suggestion;
    out.why = suggestion ? 'only the client can confirm it; the closest thing on file is offered as a starting point' : 'only the client can confirm it; nothing on file is close';
    return out;
  }
  // ---- FU-SV voice (2026-10-29, page-quality BEFORE run: 5 of 8 pages) ----
  // The page is published on the client's own site, yet 5 of 8 delivered pages spoke about the client as an outsider would: "Its website
  // states 20+ years of industry experience", "Devaicon's site reports 5 years of work", "its site states 5 years and 100+ projects",
  // "Tech& lists Project Operations among its business applications". The business facts on file are often worded that way ("The website
  // states ...") and the writer copied the frame. CL.voice(text, { names }) removes the frame and keeps the claim, said plainly with the
  // business as its subject, so the claim check (CL.business, §9d) reads it as a statement in the business's name:
  //   "<its | their | the | Name's> [own] website/site/homepage <states | says | reports | ...> that X"  ->  "X"
  //   "... <states | reports | ...> <a figure>"            ->  "Name has <figure>"      (20+ years, 100+ projects; never a date)
  //   "... <states | reports | ...> <services, support>"   ->  "Name offers <...>"
  //   "according to <its | the | Name's> website, X"         ->  "X"
  //   "Name lists X among its Y"                             ->  "Name's Y include X";   "Name lists X"  ->  "Name offers X"
  // "its" / "their" / "the website" belong to the business only when the sentence starts with its name, or starts with "It" / "Its" /
  // "The website" / "We" and the sentence before it does (up to four back, across paragraphs); and not when another organisation is
  // named in between ("works with the FTA, and its website states ..."): that one is the FTA's, or unclear. Anything else in that shape,
  // and "the company says / states", is returned in `flags` (whole sentences) for the editor; it is never guessed at.
  // Headings, meta lines, table rows, block quotes and text inside double quotes are left alone.
  function voice(text, opts = {}) {
    const given = (opts.names || []).map(n => String(n || '').trim()).filter(n => n.length >= 3);
    const names = [...new Set(given)].sort((a, b) => b.length - a.length);   // every name (not fullNames: "Nova&" inside "Nova& systems LLC" is still the business here)
    const out = { text: String(text == null ? '' : text), fixed: [], flags: [] };
    if (!names.length) return out;
    const display = given.find(n => /[A-Z&]/.test(n) && !/\b(?:LLC|Ltd|Limited|Inc|FZ-?LLC|FZE|FZCO|GmbH|PLC|Corp)\b\.?/i.test(n)) || given.find(n => /[A-Z&]/.test(n)) || given[0];   // the name the business goes by, not its legal name
    const NM = '(?<![\\w&])(?:' + names.map(escR).join('|') + ')(?![\\w&])';
    const SITE = "(?:own\\s+)?(?:web\\s?site|site|homepage|home\\s+page|about(?:\\s+us)?\\s+page|services?\\s+page)";
    const VERB = '(?:states|says|reports|claims|notes|mentions|cites|shows|highlights|describes|advertises|lists|names)';
    const SUBJ = "(?:\\b(?:[Ii]ts|[Tt]heir|[Tt]he)\\s+|" + NM + "['’]s\\s+)" + SITE;
    const POSS = new RegExp(NM + "['’]s", 'i');
    const NM_START = new RegExp('^' + NM, 'i');
    const CHAIN = /^(?:it|its|they|their|we|our|the\s+(?:web\s?site|site|company|team|firm|business))\b/i;
    const OTHER_ORG = /\b(?:with|by|from|of|to|for|at|via|under)\s+(?:the\s+)?[A-Z][\w&.-]*/g;
    const FIG = /^(?:over |more than |nearly |around |about |almost |up to |a |an )?\d/i;
    const DATE = /^(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|(?:19|20)\d{2}\b|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})/i;
    const OFFER = /\b(?:support|services?|consult\w*|implementation|training|maintenance|integration|migration|development|audits?|assessments?)\b/i;
    const atStart = (pre) => /(?:^|[.!?:]\s+|^\s*(?:[-*+]|\d+[.)])\s+|^[*_]+)$/.test(pre);
    const inQuotes = (line, at) => ((line.slice(0, at).match(/["“”]/g) || []).length % 2) === 1;
    const sentenceAt = (line, at) => { const a = Math.max(line.lastIndexOf('. ', at), line.lastIndexOf('! ', at), line.lastIndexOf('? ', at)); const b0 = line.slice(at).search(/[.!?](?:\s|$)/); return line.slice(a < 0 ? 0 : a + 2, b0 < 0 ? line.length : at + b0 + 1).trim(); };
    const skipLine = (l) => !String(l || '').trim() || /^\s*(?:#|>|\||Title:|Meta Description:|Slug:|Primary Keyword:|Secondary Keywords:)/i.test(l);
    const starts = (l) => { const st = [0]; for (const m of String(l).matchAll(/[.!?]["')\]*_]*\s+/g)) st.push(m.index + m[0].length); return st; };
    const lead = (t) => String(t).replace(/^\s*(?:(?:[-*+]|\d+[.)])\s+)?[*_("\[\s]*/, '');
    const lines = out.text.split('\n');
    // does the "its / their / the website" at `off` of line `li` belong to the business?
    const owner = (li, off) => {
      let st = starts(lines[li]); let k = st.filter(x => x <= off).length - 1; let L = li;
      const sent0 = lead(lines[li].slice(st[k]));
      if (!NM_START.test(sent0) && !CHAIN.test(sent0)) return false;
      // another organisation named between the start of the sentence and "its" ("works with the FTA, and its website ...")
      const between = lead(lines[li].slice(st[k], off)).replace(NM_START, ''); const others = [...between.matchAll(OTHER_ORG)].filter(m => !new RegExp(NM, 'i').test(m[0]));
      if (others.length) return false;
      for (let step = 0; step < 5; step++) {
        const s = lead(lines[L].slice(st[k]));
        if (NM_START.test(s)) return true;
        if (!CHAIN.test(s)) return false;
        k--;
        if (k < 0) { L--; while (L >= 0 && !String(lines[L]).trim()) L--; if (L < 0 || skipLine(lines[L])) return false; st = starts(lines[L]); k = st.length - 1; }
      }
      return false;
    };
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      if (skipLine(line)) continue;
      const before = line;
      // 1. "according to its website, X"
      line = line.replace(new RegExp('\\b([Aa])ccording to (?:' + SUBJ + '|the company[\'’]s\\s+' + SITE + '),?\\s+', 'g'), (m, a, off, s) => {
        const after = s.slice(off + m.length);   // "According to its website, Nova& ..." / "..., we ...": the clause that follows is the business's
        if (inQuotes(s, off) || !(POSS.test(m) || NM_START.test(after) || /^(?:we|our)\b/i.test(after) || owner(i, off))) return m;
        return a === 'A' ? '\u0000CAP' : ''; });
      lines[i] = line;
      // 2. "<subject> states that X" / "<subject> states <figure | services>"
      line = line.replace(new RegExp('(' + SUBJ + ')(\\s+also)?\\s+(' + VERB + ')\\s+(that\\s+)?', 'g'), (m, subj, also, verb, that, off, s) => {
        if (inQuotes(s, off)) return m;
        const own = POSS.test(subj); if (!own && !owner(i, off)) return m;
        const rest = s.slice(off + m.length);
        const who = (own ? subj.match(new RegExp(NM, 'i'))[0] : display) + (also ? ' also' : '');
        if (that) return atStart(s.slice(0, off)) ? '\u0000CAP' : '';
        if (/^(?:lists|names)$/i.test(verb)) return m;
        if (FIG.test(rest) && !DATE.test(rest)) return who + ' has ';
        if (OFFER.test(rest.split(/[.!?](?:\s|$)/)[0])) return who + ' offers ';
        return m; });
      // 3. "Name lists X among its Y" / "Name (also) lists X"
      line = line.replace(new RegExp('(' + NM + ')(\\s+also)?\\s+lists\\s+([^.;:\\n]{2,160}?)\\s+among\\s+its\\s+([^.;:\\n]{2,140}?)(?=[.;:]|$)', 'gi'), (m, nm, also, x, y, off, s) => inQuotes(s, off) ? m : nm + "'s " + y + (also ? ' also' : '') + ' include ' + x);
      line = line.replace(new RegExp('(' + NM + ')(\\s+also)?\\s+lists\\s+(?!among\\b)', 'gi'), (m, nm, also, off, s) => inQuotes(s, off) ? m : nm + (also || '') + ' offers ');
      line = line.replace(/\u0000CAP\s*(\S)/g, (m, c) => c.toUpperCase()).replace(/\u0000CAP/g, '');
      lines[i] = line;
      if (line !== before) out.fixed.push({ from: before.trim().slice(0, 400), to: line.trim().slice(0, 400) });
      // what is still in that shape, and is the business's, is named for the editor
      const left = new RegExp('(' + SUBJ + ')(?:\\s+also)?\\s+' + VERB + '\\b|\\bthe company\\s+(?:says|states|claims|reports)\\b', 'g');
      for (const m of line.matchAll(left)) {
        if (inQuotes(line, m.index)) continue;
        if (!/the company/i.test(m[0]) && !POSS.test(m[0]) && !owner(i, m.index)) continue;
        const sent = sentenceAt(line, m.index); if (sent && !out.flags.includes(sent)) out.flags.push(sent);
      }
    }
    out.text = lines.join('\n');
    return out;
  }
  return { CLAIM_RE, keyOf, check, business, commitments, canon, numsOf, arNorm, backs, neutral, voice };
})();

// ---- the draft gate (L2, system review 2026-10-11; inlined by the build next to the link kit, the outreach kit and the claims kit) ----
// Every outreach e-mail passes the same deterministic checks before it is offered for approval: it says nothing about the business that the
// facts do not carry (CL, D14), it leaves nothing for the owner to fill in, it writes to an address on the prospect's own domain, it quotes
// something that is really on their page, it carries exactly one link — our chosen page on our canonical host —, it is short, it makes one
// clear ask, it avoids the words we never use, and it writes the business name as the site model has it. A draft that fails is held
// ("needs_edit") with its reasons instead of being offered; nothing is ever sent from here.
// The app mirrors these rules in app/shared/src/draft-qa.ts (the approval queue refuses a held draft, automatic mode skips it): the two must
// change together, as Cadence_Plan.js and app/server/src/services/cadence.ts do.
const DQ = (() => {
  const LIMITS = { first: 120, press_first: 200, followup: 60, subject: 70 };
  const BANNED = [[/\bback\s?links?\b/i, 'the word "backlink"'], [/\b(do|no)-?follow\b/i, 'link jargon'], [/\blink (building|exchange|swap|juice)\b/i, 'link jargon'],
    [/\b(seo|serps?)\b/i, 'SEO jargon'], [/\b(domain authority|domain rating|\bda\s?\d{1,3}\b|\bdr\s?\d{1,3}\b)/i, 'authority metrics'],
    [/\b(ai (answers?|assistants?|search|overview|overviews|mode|visibility)|chatgpt|perplexity|copilot|gemini)\b/i, 'how we found them (AI answers)'],
    [/\b(ranks?|ranking|rankings|rank higher|search rankings)\b/i, 'talk of rankings'],
    [/\b(world.?class|best.in.class|revolutionary|cutting.edge|game.chang\w+|one.stop.shop|leading provider)\b/i, 'hype'],
    [/i hope (this|you) (e-?mail |message )?(finds you well|are doing well)|i('ve| have) been (reading|following) (your|the) (blog|site|work|newsletter) for (years|a while|some time)/i, 'filler or fake familiarity'],
    [/\b(guest post|sponsored post|paid (link|placement)|in exchange for a link)\b/i, 'an offer we never make']];
  const STOPW = new Set('the and for with from your our you are was has have that this they their them will can into out about more most than then when what which who why how not but any one two all its also been being here there over under per via'.split(' '));
  const S = (v) => String(v == null ? '' : v);
  const wordCount = (t) => S(t).replace(/\[[^\]]*\]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  const linksIn = (t) => [...S(t).matchAll(/https?:\/\/[^\s<>()"'\]]+/gi)].map(m => m[0].replace(/[.,;:!?)\]]+$/, ''));
  const bracketsIn = (t) => [...S(t).matchAll(/\[[^\]\n]{1,160}\]/g)].map(m => m[0]);
  const tokensIn = (t) => [...S(t).matchAll(/\{\{[^{}\n]{0,60}\}\}/g)].map(m => m[0]).filter(m => !/^\{\{sender\}\}$/.test(m));   // FX-E (R-7): only {{sender}} exactly
  const hostOf = (u) => S((S(u).match(/^https?:\/\/([^\/?#]+)/i) || [])[1]).toLowerCase().replace(/^www\./, '');   // the sandbox has no URL constructor
  const pathKey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const grams = (t, n) => { const w = S(t).toLowerCase().replace(/[^a-z0-9\s]+/g, ' ').split(/\s+/).filter(x => x.length > 2 && !STOPW.has(x)); const out = [];
    for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n).join(' ')); return out; };
  // something from their page really said back to them: three distinctive words in a row from the page title, the evidence we stored or the
  // dead link's text / address (it is what makes a first line personal, and what the research says doubles replies)
  const quotesThem = (body, cands) => { const B = new Set(grams(body, 3));
    for (const c of cands) { for (const g of grams(c, 3)) if (B.has(g)) return g; } return ''; };
  // BL-A (backlinks upgrade 2026-12-10, P2-3; the app's twin is the same): a quotation from their page ("AI Visibility Score", "Top 10 ...")
  // and the site's own names from the facts ("Copilot Studio" for a Microsoft partner) are not tells; the other rules hold anyway. The
  // sender slot {{sender}} (contract 1) is not a bracket: the app fills it from the mailbox before it sends, and refuses it unfilled.
  const QUOTABLE = new Set(['how we found them (AI answers)', 'talk of rankings', 'hype']);
  const QUOTED_RE = /["\u201c\u201d][^"\u201c\u201d\n]{2,200}["\u201c\u201d]|\u2018[^\u2018\u2019\n]{2,200}\u2019/g;
  const normW = (t) => S(t).toLowerCase().replace(/[^a-z0-9&+]+/g, ' ').replace(/\s+/g, ' ').trim();
  const bizName = (c) => S((S(c.facts).split('\n').map(l => l.trim().match(/^business:\s*([^(,\n]+)/i)).find(Boolean) || [])[1]);   // R2-6: the name part of the Business line, not its description
  const ownOf = (c) => ' ' + normW(S(c.facts).split('\n').filter(l => /^what it sells\b/i.test(l.trim())).join(' ') + ' ' + S(c.own_text) + ' ' + S(c.brand) + ' ' + bizName(c)) + ' ';   // R2-APP (R-12): services names only, not free text
  const tells = (text, re, own, page) => { const t = S(text).replace(QUOTED_RE, (q) => { const n = normW(q); return n && S(page).includes(' ' + n + ' ') ? ' ' : q; });   // R2-APP (R-12): quoted words are exempt only when they are on their page
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (const m of t.matchAll(g)) { const term = normW(m[0]);
      const before = (t.slice(0, m.index).match(/([A-Za-z0-9&+]+)[ \t-]+$/) || [])[1] || ''; const after = (t.slice(m.index + m[0].length).match(/^[ \t-]+([A-Za-z0-9&+]+)/) || [])[1] || '';
      const names = [before ? normW(before) + ' ' + term : '', after ? term + ' ' + normW(after) : ''].filter((x, i) => x && !STOPW.has(normW(i ? after : before)) && normW(i ? after : before).length > 1);
      if (!(own.trim() && names.some(x => own.includes(' ' + x + ' ')))) return true; }
    return false; };
  // R3-P1 (round 3, spec item 4; the app's twin is the same): a dead-link pitch names the dead link in its first e-mail, by its link text or by
  // its address (the path, or host + path; written without https:// it is no second link). A generic link text ("here", "read more") does not
  // name anything; a dead link with no text and no address on file cannot be named at all.
  const GENERIC_ANCHOR = new Set(['here', 'click here', 'this', 'link', 'this link', 'read more', 'more', 'learn more', 'website', 'source', 'this page', 'page']);
  const deadNamed = (text, dead) => { const t = ' ' + normW(text) + ' '; const low = S(text).toLowerCase(); const dd = dead || {};
    const a = normW(dd.anchor); if (a.length >= 4 && !GENERIC_ANCHOR.has(a) && t.includes(' ' + a + ' ')) return true;
    const u = S(dd.url).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, ''); const path = u.replace(/^[^\/]+/, '');
    return (path.length >= 4 && low.includes(path)) || (!!u && low.includes(u)); };
  const deadLabel = (dead) => { const dd = dead || {}; const a = normW(dd.anchor); if (a.length >= 4 && !GENERIC_ANCHOR.has(a)) return '"' + S(dd.anchor).trim().slice(0, 60) + '"';
    return S(dd.url).replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[?#].*$/, '').slice(0, 80) || 'the dead link'; };
  const mask = (e) => { const [u = '', d = ''] = S(e).toLowerCase().split('@'); return u.slice(0, 1) + '***@' + d; };
  /** d: { type, steps: [{ subject, body }], to, prospect_domain, page_url, page_title, evidence, dead, angle }
   *  ctx: { facts, signer, brand, brand_known, domain, canonical_host, target_url, competitors, accreditation / accredited } */
  function check(d, ctx) {
    const c = ctx || {}; const type = S(d.type); const press = type === 'press' || type === 'digest';   // L5: a request from a journalist digest is a press answer (its reply address is the digest's, and an answer may be longer than a pitch)
    const steps = (d.steps || []).map(x => ({ step: Number(x.step) || 0, subject: S(x.subject), body: S(x.body) }));
    const held = [], notes = [];
    const add = (why) => { if (why && !held.includes(why)) held.push(why); };
    if (!steps.length || !steps[0].body.trim()) { return { ok: false, held: ['no e-mail was written'], notes, steps }; }
    if (!steps[0].subject.trim()) add('the first e-mail has no subject');
    // 1. nothing left for the owner to fill in (a bracket is deliberate: the writer must not guess — but it cannot be sent as it stands)
    for (const st of steps) for (const b of bracketsIn(st.body + ' ' + st.subject)) add('needs you: ' + b.slice(0, 80));
    // FX-E (review R-7): a template token other than exactly the sender slot ("Hi {{first_name}},", "{{company}}") is never filled by anyone
    // and would reach the recipient as it stands: held like a bracket
    for (const st of steps) for (const t of tokensIn(st.body + ' ' + st.subject)) add('needs you: ' + t.slice(0, 80));
    // 2. claims the facts on file do not carry are wrapped for the owner (CL, D14) and held
    for (const st of steps) { const r = CL.check(st.body, c.facts, { skip: c.signer, ours: true, brand: c.brand }); st.body = r.text;
      for (const f of r.flags) add('needs your confirmation: "' + S(f.claim).slice(0, 60) + '"'); }
    // 3. the recipient is on the prospect's own domain (never an address found on their page that belongs to someone else)
    const toDomain = S(d.to).toLowerCase().split('@')[1] || '';
    // a journalist request is answered at the address in the request (the "prospect" is a post, not a website), so it is exempt
    if (d.to && d.prospect_domain && !press && !d.prospect_domain.includes('/') && !(LK.sameSite(toDomain, d.prospect_domain) || LK.sameSite(d.prospect_domain, toDomain)))
      add('the address ' + mask(d.to) + ' is not on ' + d.prospect_domain);
    // 4. exactly one link per e-mail, ours, on our canonical host, and the page we chose
    const host = S(c.canonical_host || c.domain).toLowerCase().replace(/^www\./, '');
    steps.forEach((st, i) => { const ls = linksIn(st.body);
      if (ls.length > 1) add((i ? 'follow-up ' + i : 'the first e-mail') + ' carries ' + ls.length + ' links (one, to your page)');
      for (const u of ls) { const h = hostOf(u);
        if (!LK.sameSite(h, c.domain) && !LK.sameSite(c.domain, h)) add((i ? 'follow-up ' + i : 'the first e-mail') + ' links to ' + (h || 'nowhere') + ', not to your site');
        else if (host && h !== host) add('the link uses ' + h + '; your site is served on ' + host); } });
    if (!linksIn(steps.map(x => x.body).join('\n')).length) add('no link to your page');
    else if (c.target_url && !steps.some(st => linksIn(st.body).some(u => pathKey(u) === pathKey(c.target_url)))) add('none of the e-mails links to the page we chose (' + S(c.target_url).slice(0, 80) + ')');
    // 5. who is being written to (a stored "ready" row from an older run can still be one of these)
    add(OK.badHost(d.prospect_domain));
    if (OK.isGov(d.prospect_domain)) add('a government site: it lists providers through accreditation or an application, never through a pitch');
    add(OK.homepageOnly(type, d.page_url));
    add(OK.sellsSame({ type, domain: d.prospect_domain, competitors: c.competitors || [], serp_rivals: c.serp_rivals || [], ai_rivals: c.ai_rivals || [], topics: c.topics || [], title: d.page_title, url: d.page_url }));   // R21
    if (!(c.accredited === undefined ? OK.accredited(c.accreditation) : c.accredited) && OK.accreditedList(S(d.page_title) + ' ' + S(d.page_url)))
      add('a list of accredited / approved providers: the facts on file do not say you hold that accreditation');
    // 6. a real quote from their page (only when we have evidence to quote)
    if (S(d.evidence).trim() || S(d.page_title).trim()) {
      const cands = [d.page_title, d.evidence, (d.dead || {}).anchor, S((d.dead || {}).url).replace(/[\/_.-]+/g, ' ')].map(S).filter(Boolean);
      if (!quotesThem(steps[0].body + ' ' + steps[0].subject, cands)) add('the first e-mail quotes nothing that is on their page');
    }
    // 6b. R3-P1: a dead-link pitch names the dead link (its text or its address) in the first e-mail
    if (type === 'broken' || S(d.angle) === 'broken') { const dd = d.dead || {};
      if (!S(dd.url).trim() && !S(dd.anchor).trim()) add('a dead-link pitch with no dead link on file: there is nothing to point them to');
      else if (!deadNamed(steps[0].subject + '\n' + steps[0].body, dd)) add('the first e-mail does not name the dead link on their page (' + deadLabel(dd) + ')'); }
    // 7. length, subject, one clear ask
    const w0 = wordCount(steps[0].body); const lim = press ? LIMITS.press_first : LIMITS.first;
    if (w0 > lim) add('the first e-mail is ' + w0 + ' words (at most ' + lim + ')');
    if (steps[0].subject.length > LIMITS.subject) add('the subject is ' + steps[0].subject.length + ' characters (at most ' + LIMITS.subject + ')');
    steps.slice(1).forEach((st, i) => { const w = wordCount(st.body); if (w > LIMITS.followup) add('follow-up ' + (i + 1) + ' is ' + w + ' words (at most ' + LIMITS.followup + ')'); });
    const asks = (steps[0].body.match(/\?/g) || []).length;
    if (asks > 2) add('the first e-mail asks ' + asks + ' questions: make one clear ask');
    if (!press && !asks && !/\b(would you|could you|can you|are you|let me know|happy to (send|share)|glad to send|glad to share|shall i|if (it|that|this) (helps|fits|is useful|would help))\b/i.test(steps[0].body))
      add('the first e-mail makes no clear ask');
    // 8. words we never use
    const own = ownOf(c);
    const page = ' ' + normW([d.page_title, d.evidence, (d.dead || {}).anchor, S((d.dead || {}).url).replace(/[\/_.-]+/g, ' '), (d.heads || []).slice(0, 12).join(' | ')].map(S).join(' | ')) + ' ';
    for (const st of steps) for (const [re, why] of BANNED) if (QUOTABLE.has(why) ? (tells(st.body, re, own, page) || tells(st.subject, re, own, page)) : (re.test(st.body) || re.test(st.subject))) add('uses ' + why);
    // 9. the business name exactly as the site model has it (the domain label is not a brand: "techand" for Tech&)
    const brandKey = S(c.brand).toLowerCase().replace(/[^a-z0-9]+/g, '');
    const label = S(c.domain).split('.')[0].toLowerCase();
    if (c.brand_known && label.length >= 4 && !brandKey.includes(label)) {
      const re = new RegExp('(^|[^a-z0-9.@/])' + label + '($|[^a-z0-9.@-])', 'i');
      if (steps.some(st => re.test(st.body) || re.test(st.subject))) add('writes the business name as "' + label + '"; it is "' + c.brand + '"');
    }
    if (c.brand_known && !OK.namesUs(steps[0].body, [c.brand])) notes.push('the first e-mail never names the business');
    return { ok: !held.length, held, notes, steps };
  }
  return { LIMITS, check, quotesThem, grams, linksIn, bracketsIn, tokensIn, wordCount, tells, deadNamed };
})();

// ---- subject-line A/B (L7, LINK_BUILDER_SPEC.md §2): two subjects a batch, the reply rate per variant, and silence until there is
// enough to read. The writer gives every batch two subjects; each drafted sequence carries one of them (A, B, A, B … across the batch),
// so the two go out in equal numbers. Nothing is sent that a person has not approved: this only decides which subject a draft carries.
// **No verdict under MIN_SENDS first e-mails per variant** — at 12 sends a 2-point difference in reply rate is noise, so the counts are
// shown and the line reads "not enough sends yet". Mirrored in app/shared/src/outreach.ts (`subjectAbStats`, `subjectVariantFor`):
// the two must change together.
const AB = (() => {
  const MIN_SENDS = 30;            // per variant, before anything may be called ahead (first e-mails only; follow-ups ride the same thread)
  const MIN_GAP_POINTS = 2;        // reply rates closer than this are read as "no difference"
  const VARIANTS = ['A', 'B'];
  /** which variant the nth draft of a batch carries (A, B, A, B …) */
  const variantFor = (i) => VARIANTS[Math.abs(Math.round(Number(i) || 0)) % VARIANTS.length];
  const rate = (replied, sent) => (sent > 0 ? Math.round((1000 * replied) / sent) / 10 : null);
  /** o: { variants: [{ variant, subject, sent, replied }] } -> the counts per variant, whether they may be read, and one honest line */
  function read(o) {
    const given = ((o || {}).variants || []).filter(x => x && VARIANTS.includes(String(x.variant || '').toUpperCase()));
    const rows = VARIANTS.map(v => {
      const hit = given.find(x => String(x.variant).toUpperCase() === v) || {};
      const sent = Math.max(0, Math.round(Number(hit.sent) || 0));
      const replied = Math.min(sent, Math.max(0, Math.round(Number(hit.replied) || 0)));
      return { variant: v, subject: String(hit.subject || '').slice(0, 140), sent, replied, reply_rate: rate(replied, sent), enough: sent >= MIN_SENDS };
    });
    const live = rows.filter(r => r.sent > 0);
    const enough = live.length >= 2 && live.every(r => r.enough);
    const counts = rows.map(r => r.variant + ': ' + r.replied + ' replies from ' + r.sent + ' e-mail' + (r.sent === 1 ? '' : 's')).join(' · ');
    if (!live.length) return { rows, enough: false, leader: '', verdict: 'nothing_sent', min_sends: MIN_SENDS, note: 'No first e-mails have gone out yet, so there is nothing to compare.', counts };
    if (!enough) {
      const short = rows.filter(r => r.sent < MIN_SENDS).map(r => r.variant + ' (' + r.sent + ' of ' + MIN_SENDS + ')').join(', ');
      return { rows, enough: false, leader: '', verdict: 'not_enough', min_sends: MIN_SENDS,
        note: 'Not enough sends yet to call a subject better: ' + MIN_SENDS + ' first e-mails per variant are needed, and ' + short + ' ' + (short.includes(',') ? 'are' : 'is') + ' short. ' + counts + '.', counts };
    }
    const sorted = [...live].sort((a, b) => b.reply_rate - a.reply_rate);
    const gap = Math.round((sorted[0].reply_rate - sorted[sorted.length - 1].reply_rate) * 10) / 10;
    if (gap < MIN_GAP_POINTS) return { rows, enough: true, leader: '', verdict: 'no_difference', min_sends: MIN_SENDS, gap,
      note: 'Both subjects reply about equally well (' + counts + '): keep either.', counts };
    return { rows, enough: true, leader: sorted[0].variant, verdict: 'ahead', min_sends: MIN_SENDS, gap,
      note: 'Subject ' + sorted[0].variant + ' is ahead by ' + gap + ' points (' + counts + '). One test on this many e-mails is a hint, not a rule.', counts };
  }
  // the second subject a draft may carry: different from the first, short, nothing left in brackets, none of the words we never use
  const BAD_SUBJECT = /(backlink|dofollow|do-follow|link exchange|link swap|guest post|sponsored post|\bSEO\b)/i;
  const MAX_SUBJECT = 70;
  function altOk(alt, first) {
    const a = String(alt || '').replace(/\s+/g, ' ').trim(); const f = String(first || '').replace(/\s+/g, ' ').trim();
    if (!a) return 'no second subject was written';
    if (a.length > MAX_SUBJECT) return 'the second subject is ' + a.length + ' characters (at most ' + MAX_SUBJECT + ')';
    if (/[[\]{}]|\(confirm/i.test(a)) return 'the second subject still has something to fill in';
    if (BAD_SUBJECT.test(a)) return 'the second subject uses a word we never use';
    if (a.toLowerCase() === f.toLowerCase()) return 'the second subject is the same as the first';
    return '';
  }
  return { read, variantFor, altOk, VARIANTS, MIN_SENDS, MIN_GAP_POINTS, MAX_SUBJECT };
})();
// ---- LBB: brand links, the business profile gate and expert requests (backlinks round 3, 2026-12-11, package P5: items 7 + 11) ----
// Link Builder-only kit (inlined by build_monitors.py at the LB_BRAND marker; never in the main workflow, contract 5 / round-3 rules).
//  - profileProblems(profile): the engine twin of the app's profileLocationProblems (app/shared/src/profile.ts, TR28-D H19): the city, the
//    region and the phone of the business profile must point to the address's country. devaicon.com held city Sharjah, country PK and a
//    +971 phone: while that lasts no bio is offered for copying and no pitch that signs with the profile is written. The city / region are
//    read with the fit gate's own gazetteer (fitPlaces, _fit_gate.js inlined before this kit), the phone by its calling code. Unknown places
//    and local numbers (no + / 00) are never judged, exactly as in the app.
//  - deadlineDate(text, posted, now): a journalist request's deadline as a date (YYYY-MM-DD), '' when it cannot be read; expired(date, now).
//  - pressTopics(saved, services, topics): the topic watch list for journalist requests (the site's saved list, else its services / topics).
//  - namedAt(rows, site_id, at, dir): the AI visibility "Named" share (seo_ai_visibility.mention_rate, a percent) at or before a date
//    (dir 'before') or the first reading on or after it ('after').
//  - recheck(row, reading): what our own reading of a profile the person marked listed / submitted says (linked with its rel, still listed,
//    or the platform blocks checks), for the Link Builder's every-run brand link check.
const LBB = (() => {
  const S = (v) => String(v == null ? '' : v);
  const DIAL = { US: '1', CA: '1', GB: '44', AU: '61', NZ: '64', IE: '353', PK: '92', IN: '91', AE: '971', SA: '966', SG: '65', ZA: '27', DE: '49', FR: '33',
    ES: '34', IT: '39', NL: '31', BR: '55', MX: '52', QA: '974', OM: '968', BH: '973', KW: '965', EG: '20', JO: '962', LB: '961' };
  const NAMES = { US: 'United States', CA: 'Canada', GB: 'United Kingdom', AU: 'Australia', NZ: 'New Zealand', IE: 'Ireland', PK: 'Pakistan', IN: 'India', AE: 'United Arab Emirates',
    SA: 'Saudi Arabia', SG: 'Singapore', ZA: 'South Africa', DE: 'Germany', FR: 'France', ES: 'Spain', IT: 'Italy', NL: 'Netherlands', BR: 'Brazil', MX: 'Mexico', QA: 'Qatar', OM: 'Oman',
    BH: 'Bahrain', KW: 'Kuwait', EG: 'Egypt', JO: 'Jordan', LB: 'Lebanon' };
  const nameOf = (iso) => { const i = S(iso).toUpperCase(); if (NAMES[i]) return NAMES[i];
    try { const e = Object.entries(typeof COUNTRIES === 'object' ? COUNTRIES : {}).find(([, c]) => S(c.iso).toUpperCase() === i); if (e) return e[0]; } catch (e) {} return i; };
  const isoOf = (v) => { const t = S(v).trim(); if (!t) return ''; if (/^[a-z]{2}$/i.test(t)) return t.toUpperCase();
    if (NAMES) { const hit = Object.entries(NAMES).find(([, n]) => n.toLowerCase() === t.toLowerCase()); if (hit) return hit[0]; }
    try { const c = (typeof COUNTRIES === 'object' ? COUNTRIES : {})[Object.keys(COUNTRIES).find(k => k.toLowerCase() === t.toLowerCase())]; if (c && c.iso) return S(c.iso).toUpperCase(); } catch (e) {} return ''; };
  const phoneCountries = (phone) => { const m = /^\s*(?:\+|00)\s*([\d\s().-]+)/.exec(S(phone)); if (!m) return [];
    const digits = m[1].replace(/\D/g, ''); for (let n = 3; n >= 1; n--) { const code = digits.slice(0, n); const isos = Object.keys(DIAL).filter(k => DIAL[k] === code); if (isos.length) return isos; } return []; };
  const placeCountries = (name) => { const t = S(name).trim(); if (!t || typeof fitPlaces !== 'function') return [];
    return [...new Set(fitPlaces(t).filter(p => !p.region).flatMap(p => p.iso))]; };
  const ONE = 'The business profile is one office: use the city, country and phone of the same place (a second office goes in the areas you serve).';
  // p: a seo_profiles row (city, region, country_code, phone) -> [{ field, message }] (the app's wording, one per mixed field)
  const profileProblems = (p) => { const x = p || {}; const out = [];
    const city = S(x.city).trim(), region = S(x.region).trim(); const cityIsos = placeCountries(city), regionIsos = placeCountries(region);
    const set = isoOf(x.country_code || x.country); const home = set || (cityIsos.length === 1 ? cityIsos[0] : '');
    if (set && cityIsos.length && !cityIsos.includes(set)) out.push({ field: 'city', message: city + ' is in ' + nameOf(cityIsos[0]) + ', not ' + nameOf(set) + '. ' + ONE });
    if (home && regionIsos.length && !regionIsos.includes(home)) out.push({ field: 'region', message: region + ' is in ' + nameOf(regionIsos[0]) + ', not ' + nameOf(home) + '. ' + ONE });
    const ph = phoneCountries(x.phone); if (home && ph.length && !ph.includes(home)) out.push({ field: 'phone', message: 'This is a ' + nameOf(ph[0]) + ' number, and the address is in ' + nameOf(home) + '. ' + ONE });
    return out; };
  const PROFILE_STEP = 'Fix your business profile first: the city, the country and the phone must be one office. Brand link texts, listings that show your address and pitches that quote it wait until it agrees with itself.';
  // R3-P5 (rules, narrowed 2026-12-12): the hold covers only what COPIES the profile. usesProfile(text, profile) names the part of the profile a
  // pitch text carries (the street, the city or the country, or the phone; '' = none): only such a pitch waits. Other pitches sign with the
  // mailbox sender (contract 1) and go on. needsProfile(listing): a listing that shows the business address or phone (a local listing).
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const usesProfile = (text, p) => { const t = S(text), x = p || {}; if (!t.trim()) return '';
    const digits = S(x.phone).replace(/\D/g, ''); if (digits.length >= 7 && t.replace(/\D/g, '').includes(digits.slice(-7))) return 'phone';
    const street = S(x.street_address || x.street).trim(); if (street.length >= 6 && t.toLowerCase().includes(street.toLowerCase())) return 'address';
    const word = (w) => { const v = S(w).trim(); return v.length >= 3 && new RegExp('(^|[^\\p{L}])' + esc(v) + '($|[^\\p{L}])', 'iu').test(t); };
    if (word(x.city)) return 'city'; const iso = isoOf(x.country_code || x.country); if (iso && word(nameOf(iso))) return 'country';
    return ''; };
  const needsProfile = (l) => { const x = l || {}; return S(x.cat || x.category) === 'local' || (Array.isArray(x.kinds) && x.kinds.includes('local')); };
  const PITCH_HELD = 'it shows your business address, city, country or phone, and your business profile disagrees with itself: fix your business profile first';

  // ---- deadlines ----
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  const DOW = { sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6 };
  const ymd = (d) => d.toISOString().slice(0, 10);
  const day0 = (iso) => { const t = Date.parse(S(iso)); const d = new Date(Number.isFinite(t) ? t : Date.now()); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); };
  const plus = (d, n) => new Date(d.getTime() + n * 864e5);
  const valid = (y, m, dd) => { const d = new Date(Date.UTC(y, m, dd)); return d.getUTCMonth() === m && d.getUTCDate() === dd ? d : null; };
  // the phrase after "deadline" (or "by" / "due" / "needed by"), then a date in it. A date with no year takes the posting year, or the next
  // year when that would put it more than 7 days before the post (a request posted on 28 December for "5 January").
  const WHEN = '(?:today|tonight|tomorrow|asap|eod|end of (?:the )?day|cob|noon|midday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\\b|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?[a-z]{3,9}|[a-z]{3,9}\\.?\\s+\\d{1,2}\\b|\\d{1,2}[\\/.]\\d{1,2}|20\\d\\d-\\d{1,2}-\\d{1,2})';
  const DATEISH = /\d|today|tonight|tomorrow|asap|eod|end of (?:the )?day|cob|noon|midday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b/i;
  const deadlineText = (t) => { const s = S(t);
    for (const m of s.matchAll(/(?:deadline|due(?: date| by| on)?|needed by|need(?:ed)? (?:it|this|these|responses?|answers?|comments?|quotes?) by|(?:responses?|replies|answers?|quotes?|comments?) by)\s*(?:is|:|-|\u2014)?\s*(?=([^\n]{2,60}))/gi))   // a look-ahead: a later 'Deadline 20 Oct' inside the read of an earlier 'deadline' is still seen
      { const c = m[1].replace(/[.;,]\s.*$/, '').trim(); if (DATEISH.test(c)) return c.slice(0, 60); }   // the sentence after the word, not the next one ('the Peppol deadline means ... Deadline 20 Oct.')
    const b = s.match(new RegExp('\\bby\\s+(' + WHEN + '[^\\n.;]{0,30})', 'i')); if (b) return b[1].trim().slice(0, 60);
    return ''; };
  const deadlineDate = (text, posted, now) => {
    const raw = deadlineText(text); if (!raw) return '';
    const base = day0(posted || now); const t = raw.toLowerCase();
    let m = t.match(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/); if (m) { const d = valid(+m[1], +m[2] - 1, +m[3]); return d ? ymd(d) : ''; }
    const withYear = (y0, mo, dd, hasYear) => { let d = valid(y0, mo, dd); if (!d) return '';
      if (!hasYear && d.getTime() < base.getTime() - 7 * 864e5) d = valid(y0 + 1, mo, dd) || d;   /* a request is not posted with a deadline long gone: a date with no year more than a week before the post is next year's */ return ymd(d); };
    const by = base.getUTCFullYear();
    // 15 Dec / 15th December 2026 / Dec 15 / December 15th, 2026
    m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?\s+([a-z]{3,9})\.?(?:,?\s+(20\d\d))?\b/);
    if (m && MON[m[2].slice(0, 3)] !== undefined) return withYear(m[3] ? +m[3] : by, MON[m[2].slice(0, 3)], +m[1], !!m[3]);
    m = t.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d\d))?\b/);
    if (m && MON[m[1].slice(0, 3)] !== undefined) return withYear(m[3] ? +m[3] : by, MON[m[1].slice(0, 3)], +m[2], !!m[3]);
    // 15/12, 15.12.2026, 12/15 (day first unless the first number cannot be a month day pair that way: #journorequest is mostly UK)
    m = t.match(/\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](20\d\d|\d\d))?\b/);
    if (m) { let a = +m[1], b = +m[2]; const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : by; let dd = a, mo = b; if (b > 12 && a <= 12) { dd = b; mo = a; }
      if (mo >= 1 && mo <= 12) return withYear(y, mo - 1, dd, !!m[3]); }
    if (/\b(today|tonight|eod|end of (?:the )?day|cob|noon|midday)\b/.test(t)) return ymd(base);
    if (/\btomorrow\b/.test(t)) return ymd(plus(base, 1));
    if (/\basap\b/.test(t)) return ymd(plus(base, 1));
    m = t.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\b/);
    if (m && DOW[m[1]] !== undefined) { const want = DOW[m[1]]; const n = (want - base.getUTCDay() + 7) % 7; return ymd(plus(base, n)); }
    return ''; };
  const expired = (date, now) => !!date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date < ymd(day0(now));
  const daysLeft = (date, now) => /^\d{4}-\d{2}-\d{2}$/.test(S(date)) ? Math.round((Date.parse(date + 'T00:00:00Z') - day0(now).getTime()) / 864e5) : null;

  // ---- the topic watch list for journalist requests ----
  // saved: what the person keeps in the website's link settings (a list or a JSON / comma text); else the site's services and topics, with
  // the market's country words kept as their own topic ("UAE" for a UAE business: requests often name the market, not the service)
  const STOPW = /^(services?|solutions?|company|companies|agency|the|and|for|best|top|in|of|to|a|an|near|me|consulting|development)$/i;
  const pressTopics = (saved, services, topics, country) => {
    let list = Array.isArray(saved) ? saved : (() => { const t = S(saved).trim(); if (!t) return []; try { const j = JSON.parse(t); if (Array.isArray(j)) return j; } catch (e) {} return t.split(/[,;\n]+/); })();
    list = list.map(x => S(x).trim().toLowerCase()).filter(Boolean);
    if (list.length) return [...new Set(list)].slice(0, 8);
    const out = [];
    for (const x of [...(services || []), ...(topics || [])]) { const w = S(x).toLowerCase().split(/\s+/).filter(t => t.length > 1 && !STOPW.test(t) && !/^(uae|dubai|pakistan|ksa|saudi|lahore|karachi|abu|dhabi|sharjah)$/.test(t));
      const k = w.slice(0, 2).join(' '); if (k && !out.includes(k)) out.push(k); if (out.length >= 5) break; }
    const c = S(country).trim(); const cw = /united arab emirates|^uae$/i.test(c) ? 'uae' : /saudi/i.test(c) ? 'saudi arabia' : c.toLowerCase();
    if (cw && !out.includes(cw)) out.push(cw);
    return out.slice(0, 6); };

  // ---- AI visibility "Named" share (percent) ----
  const namedAt = (rows, sid, at, dir) => { const t = S(at); if (!t) return null;
    const mine = (rows || []).filter(r => r && r.site_id === sid && r.checked_at && r.mention_rate !== '' && r.mention_rate != null && Number.isFinite(Number(r.mention_rate)) && S(r.run_kind) !== 'pulse')
      .sort((a, b) => S(a.checked_at).localeCompare(S(b.checked_at)));
    const hit = dir === 'after' ? mine.find(r => S(r.checked_at) >= t) : mine.filter(r => S(r.checked_at) <= t).pop();
    return hit ? { rate: Math.round(10 * Number(hit.mention_rate)) / 10, at: S(hit.checked_at) } : null; };
  const AFTER_DAYS = 28;

  // ---- our own reading of a profile the person marked listed / submitted ----
  // reading: { blocked, status, links_us, rel, gone }; old: the stored listing row. Returns { status, rel, evidence, linked_now }
  const recheck = (old, reading) => { const o = old || {}; const r = reading || {}; const was = S(o.status);
    if (r.blocked) return { status: was, rel: S(o.rel), evidence: 'the platform blocks automatic checks' + (r.status ? ' (HTTP ' + r.status + ')' : '') + ': open your profile to check the link yourself', linked_now: false };
    if (r.links_us) return { status: 'linked', rel: S(r.rel || 'follow'), evidence: 'your profile links to your website (checked by us)', linked_now: was !== 'linked' };
    if (r.gone) return { status: was === 'linked' ? 'listed' : was, rel: '', evidence: 'the profile address answered ' + (r.status || 'nothing') + ': check that it is right', linked_now: false };
    return { status: was === 'linked' ? 'listed' : was, rel: '', evidence: 'we read your profile and found no link to your website: add your website address to it', linked_now: false }; };
  // ---- R3-4 (review of round 3, 2026-12-12): the profile address a person typed is fetched by the engine, so it is refused BEFORE any
  // request unless it is a public web address: no IP literal (v4, v6, decimal / hex forms), no localhost / private / link-local / .internal /
  // .local / single-label host, no user name or password, no port other than 80 / 443. The app's safe-fetcher rules, parsed with a regex
  // (the n8n Code sandbox has no URL constructor). '' = fine; else the plain "why" the listing shows, and nothing is fetched.
  const urlWhy = (what) => 'we do not open this profile address: ' + what + '. Enter the public address of your profile on the platform, starting with https://';
  const profileUrlProblem = (u) => { const s = S(u).trim();
    const m = /^https?:\/\/([^\/?#]*)/i.exec(s); if (!m || /[\s\\]/.test(s)) return urlWhy('it is not a web address');
    const auth = m[1];
    if (auth.includes('@')) return urlWhy('it carries a user name or password');
    if (/^\[/.test(auth) || (auth.match(/:/g) || []).length > 1) return urlWhy('it is a numeric (IP) address, not a website name');
    const hp = /^([^:]*)(?::(\d*))?$/.exec(auth); if (!hp) return urlWhy('it is not a web address');
    const host = S(hp[1]).toLowerCase().replace(/\.$/, ''); const port = S(hp[2]);
    if (port && !['80', '443'].includes(String(Number(port)))) return urlWhy('it uses port ' + port + ', and only normal web addresses are read');
    if (!host || /%/.test(host)) return urlWhy('it is not a web address');
    const labels = host.split('.');
    if (labels.every(l => /^(0x[0-9a-f]*|\d+)$/i.test(l))) return urlWhy('it is a numeric (IP) address, not a website name');
    if (labels.length < 2 || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa|in-addr\.arpa|ip6\.arpa)$/.test(host)) return urlWhy('it points to a private or local address, not a public web page');
    if (!labels.every(l => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)) || !/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(labels[labels.length - 1])) return urlWhy('it is not a public web address');
    return ''; };
  // ---- R3-18 (review of round 3): a profile the person gave us is read once a month, not every run (also the fetch surface of R3-4). Due
  // when we never read it, when it was marked listed / submitted after our last reading (the next run reads it), or 30+ days after that
  // reading. `checked_at` is the row's last reading by us (the monthly checklist reads every marked profile too, and dates the row).
  const RECHECK_DAYS = 30;
  const recheckDue = (row, now) => { const o = row || {}; const t = (now instanceof Date ? now : new Date(now || Date.now())).getTime();
    const chk = Date.parse(S(o.checked_at)); if (!Number.isFinite(chk)) return true;
    if ([o.listed_at, o.submitted_at].map(x => Date.parse(S(x))).some(x => Number.isFinite(x) && x > chk)) return true;
    return (t - chk) / 864e5 >= RECHECK_DAYS - 0.5; };
  return { profileProblems, PROFILE_STEP, usesProfile, needsProfile, PITCH_HELD, deadlineText, deadlineDate, expired, daysLeft, pressTopics, namedAt, AFTER_DAYS, recheck, phoneCountries, placeCountries, profileUrlProblem, recheckDue, RECHECK_DAYS };
})();
const plans = $('LB Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
let inputs = [], outs = [];
try { inputs = $('LB Writer Input').all().map(i => i.json).filter(j => !j.skip); outs = $('Outreach Sequence Writer').all().map(i => i.json); } catch (e) {}
const parse = (raw) => { if (raw && typeof raw === 'object') return raw; const s = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '');
  try { return JSON.parse(s); } catch (e) { const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e2) { return null; } } };
const clean = (t, n) => LK.ent(t).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);   // TR28-G H15: plain-text e-mail, never an HTML entity
const out = [];
inputs.forEach((job, i) => {
  const p = plans.find(x => x.site_id === job.site_id) || {};
  const o = outs[i] || {}; const res = o && !o.error ? (parse(o.output) || {}) : {};
  const verdicts = [];
  for (const sq of (res.sequences || [])) {
    const j = (job.jobs || []).find(x => x.n === Number(sq.n)); if (!j) continue;
    const press = ['press', 'digest'].includes(j.type);
    const bsky = j.reply_by === 'bluesky';   // R3-P5 (item 7): an answer posted by hand as a Bluesky reply: one step, at most 300 characters (its subject is only a label for the person's records)
    const raw = (sq.steps || []).filter(x => clean(x.body, 10)).sort((a, b) => Number(a.step) - Number(b.step)).slice(0, bsky ? 1 : press ? 2 : 3);
    if (!raw.length) { verdicts.push({ n: j.n, prospect_domain: j.prospect_domain, type: j.type, ok: false, held: ['no e-mail was written'], notes: [], steps: [] }); continue; }
    const v = DQ.check({ type: j.type, steps: raw.map((x, k) => ({ step: k, subject: k === 0 ? clean(x.subject, 90) : '', body: clean(x.body, k === 0 ? 2200 : 900) })),
      to: j.to || '', prospect_domain: j.prospect_domain, page_url: j.page_url, page_title: j.page_title, evidence: j.evidence, heads: j.heads, dead: j.dead, angle: j.angle },
      { facts: job.facts, signer: job.signer, brand: p.brand || job.business, brand_known: !!p.brand_known, domain: p.domain || job.domain, canonical_host: p.canonical_host || p.domain || job.domain,
        target_url: j.target_url, competitors: p.competitors || [], serp_rivals: p.serp_rivals || [], ai_rivals: p.ai_rivals || [], topics: p.topics || [], accredited: OK.accredited(p.accreditation) });   // R21: the last gate sees the SERP rivals too
    if (bsky) { const len = [...String((v.steps[0] || {}).body || '').replace(/\{\{sender\}\}/g, 'A sender name')].length;
      if (len > 300) { v.ok = false; v.held = [...(v.held || []), 'the Bluesky reply is ' + len + ' characters (at most 300)']; } }
    if ((p.profile_problems || []).length && v.steps.some(x => LBB.usesProfile(x.body + ' ' + (x.subject || ''), p.profile))) { v.ok = false; v.held = [...(v.held || []), LBB.PITCH_HELD]; }   // R3-P5 (rules, narrowed): only a pitch that quotes the profile waits for it
    const waits = press ? [0, 3] : [0, 4, 8];
    const alt = press ? '' : clean(sq.subject_b, 90);   // a journalist answer keeps "Re: " + their request: there is nothing to test there
    const altWhy = press ? '' : AB.altOk(alt, v.steps[0] ? v.steps[0].subject : '');
    verdicts.push({ n: j.n, prospect_domain: j.prospect_domain, type: j.type, ok: v.ok, held: v.held, notes: altWhy ? [...v.notes, altWhy] : v.notes,
      subject_alt: altWhy ? '' : alt,
      steps: v.steps.map((x, k) => ({ step: k, wait_days: waits[k], subject: k === 0 ? x.subject : '', body: x.body })) });
  }
  const writer_skip = (res.skip || []).map(sk => { const j = (job.jobs || []).find(x => x.n === Number(sk.n)); return j ? { n: j.n, prospect_domain: j.prospect_domain, type: j.type, reason: clean(sk.reason, 200) } : null; }).filter(Boolean);
  out.push({ json: { site_id: job.site_id, domain: job.domain, facts_key: job.facts_key || '', verdicts, writer_skip, checked: verdicts.length, held: verdicts.filter(v => !v.ok).length,
    writer_error: o && o.error ? String(o.error.message || o.error).slice(0, 200) : '' } });
});
return out.length ? out : [{ json: { skip: true } }];
