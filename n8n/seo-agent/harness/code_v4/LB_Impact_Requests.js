// R3-P4 (2026-12-11, item 9 + contract 12): the Search Console requests of this run, by page (free; the pattern of IX_Impact_Requests.js).
// Per website with a Search Console property: the last 28 complete days (the scorecard's impressions of linked pages), then the 28 days before and
// the 28 days from the day each new link was first seen (a link date already read in full is never asked again). At most 40 requests a run.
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

// ---- LBI: what a new link did for its page, in Search Console's own numbers, and the weekly scorecard (R3-P4, 2026-12-11) ----
// Inlined into the Link Builder only (marker LB_IMPACT in a block comment, build_monitors.py): LB Impact Requests asks Search Console, LB Assemble
// reads the answers. Never in the main workflow (round-3 rules). Needs LK (the link kit) for the link-farm gate.
//  Item 9: for each new link (won or first seen after tracking began), the linked page's impressions, clicks and position for the 28 days before
//  the link was first seen and the 28 days from that day (Search Console by page, free: two requests per new link date, the pattern of
//  IX_Impact_Requests.js). "Likely helped" only when the page's impressions rose beyond normal week to week change (2 x the square root of the
//  count before, at least 3), no other link or page change reached that page inside the 56 days, and the site's other pages did not rise as
//  much (their summed impressions, the pages changed in the window left out). Otherwise the existing graded verdicts. Nothing here ever says a
//  link caused a move. With no Search Console reading the old position reading stays, and it can never say "likely helped".
//  Contract 12: one scorecard row per site and week (referring sites that are real, impressions of the pages real links point to over the last
//  28 complete days, links won, the AI "Named" rate).
const LBI = (() => {
  const WINDOW = 28, LAG = 3, DAY = 864e5, MAX_LINKS = 12, MAX_REQ = 40;   // GSC data is final about 3 days later; a link date asks 2 requests, a site 1 more
  const API = 'https://www.googleapis.com/webmasters/v3/sites/';
  const S = (v) => String(v == null ? '' : v);
  const ymd = (t) => new Date(t).toISOString().slice(0, 10);
  const dayOf = (v) => Date.parse(S(v).slice(0, 10) + 'T00:00:00Z');
  const pathKey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v))) ? null : Number(v);
  const r1 = (n) => Math.round(10 * n) / 10;
  const lift = (b, a) => b > 0 ? Math.round(100 * (a - b) / b) : (a > 0 ? 100 : 0);
  /** the two windows of a link first seen on t0, and whether Search Console has every day of the second yet */
  const windows = (t0, now) => { const t = dayOf(t0); const last = ymd((now instanceof Date ? now.getTime() : Number(now)) - LAG * DAY);
    const w = { before_from: ymd(t - WINDOW * DAY), before_to: ymd(t - DAY), after_from: ymd(t), after_to: ymd(t + (WINDOW - 1) * DAY) };
    return { ...w, after_ready: w.after_to <= last }; };
  /** the last 28 complete days (the scorecard's impressions of linked pages) */
  const current = (now) => { const t = (now instanceof Date ? now.getTime() : Number(now)) - LAG * DAY; return { from: ymd(t - (WINDOW - 1) * DAY), to: ymd(t) }; };
  /** the new links of a site: the Link Builder's own rule (section 5 of LB Assemble, moved here so both nodes read the same links) */
  const won = (ledger, o) => { const L = (ledger || []).filter(l => l && l.site_id); const now = o.now instanceof Date ? o.now : new Date(o.now);
    const farms = o.farms || new Set();
    const trackStart = L.map(l => S(l.first_seen)).filter(Boolean).sort()[0] || '';
    return L.filter(l => l.status !== 'lost' && l.kind === 'web' && l.link_type !== 'spam' && !farms.has(l.ref_domain) && l.to_url && l.first_seen && trackStart
      && new Date(l.first_seen).getTime() - new Date(trackStart).getTime() >= 7 * DAY && (now.getTime() - new Date(l.first_seen).getTime()) / DAY <= 200
      && (l.verify === 'found' || Number(l.seo_value) >= 20)); };
  /** a stored reading that already has both full windows: never asked again (Search Console's final data does not change) */
  const isFinal = (row) => !!row && S(row.basis) === 'search_console' && Number(row.window_days) === WINDOW && !['too_early', ''].includes(S(row.verdict));
  const storedOf = (stored, sid, l) => (stored || []).find(r => r.site_id === sid && S(r.kind || 'link') === 'link' && S(r.ref_domain) === S(l.ref_domain) && pathKey(r.target_url) === pathKey(l.to_url));
  const req = (s, side, from, to) => ({ site_id: s.site_id, side, from, to, url: API + encodeURIComponent(s.gsc_property) + '/searchAnalytics/query',
    body: { startDate: from, endDate: to, dimensions: ['page'], type: 'web', dataState: 'final', rowLimit: 25000 } });
  /** the Search Console requests of this run: per site, the current window, then the two windows of each new link date not read in full yet */
  function requests(sites, now) {
    const out = [];
    for (const s of sites || []) {
      if (!s || !s.site_id || !S(s.gsc_property)) continue;
      const c = current(now); const seen = new Set([c.from + '|' + c.to]); out.push(req(s, 'current', c.from, c.to));
      const links = won(s.ledger, { now, farms: s.farms }).slice(0, 30).filter(l => !isFinal(storedOf(s.stored, s.site_id, l))).slice(0, MAX_LINKS);
      for (const l of links) { const w = windows(l.first_seen, now);
        for (const [side, f, t, ok] of [['before', w.before_from, w.before_to, true], ['after', w.after_from, w.after_to, w.after_ready]]) {
          if (!ok || seen.has(f + '|' + t)) continue; seen.add(f + '|' + t); out.push(req(s, side, f, t)); } }
    }
    return out.slice(0, MAX_REQ);
  }
  /** the answers by site and window: { ok, pages: Map(path -> { clicks, impressions, position }) } */
  function tables(pairs) {
    const m = new Map();
    for (const { r, x } of pairs || []) {
      if (!r || r.skip || !r.site_id) continue;
      const a = x && typeof x === 'object' ? x : {};
      const ok = !a.error && (Array.isArray(a.rows) || 'responseAggregationType' in a);
      const pages = new Map();
      if (ok) for (const row of a.rows || []) { const k = pathKey((row.keys || [])[0]); if (!k) continue; const e = pages.get(k) || { clicks: 0, impressions: 0, position: 0, w: 0 };
        const imp = Number(row.impressions) || 0; e.clicks += Number(row.clicks) || 0; e.impressions += imp; e.w += Math.max(1, imp); e.position += (Number(row.position) || 0) * Math.max(1, imp); pages.set(k, e); }
      for (const e of pages.values()) { e.position = e.w ? r1(e.position / e.w) : 0; delete e.w; }   // http / https / www twins of one page summed, position weighted by impressions
      m.set(r.site_id + '|' + r.from + '|' + r.to, { ok, pages, error: ok ? '' : S((a.error && (a.error.message || a.error.status)) || a.error || 'no answer').slice(0, 160) });
    }
    return m;
  }
  const tableOf = (T, sid, f, t) => (T && T.get(sid + '|' + f + '|' + t)) || null;
  /** other links and page changes that reached the same page inside the 56 days (each one shares the credit) */
  const otherChanges = (o) => { const w = windows(o.t0, o.now); const k = pathKey(o.target_url);
    const links = (o.won || []).filter(l => l !== o.self && S(l.ref_domain) !== S(o.ref_domain) && pathKey(l.to_url) === k && S(l.first_seen).slice(0, 10) >= w.before_from && S(l.first_seen).slice(0, 10) <= w.after_to).length;
    const pages = (o.changes || []).filter(c => pathKey(c.url) === k && c.t0 >= w.before_from && c.t0 <= w.after_to).length;
    return links + pages; };
  /** pages that changed inside the window (a new link or a page change): out of the control group */
  const changedPages = (o) => { const w = windows(o.t0, o.now); const set = new Set();
    for (const l of o.won || []) { const d = S(l.first_seen).slice(0, 10); if (d >= w.before_from && d <= w.after_to) set.add(pathKey(l.to_url)); }
    for (const c of o.changes || []) if (c.t0 >= w.before_from && c.t0 <= w.after_to) set.add(pathKey(c.url));
    return set; };
  const NOTE = { early: 'read 28 days after the link was first seen, once Search Console has those days', none: 'no Search Console impressions for these weeks: read by position only',
    zero: 'the page had no search impressions in the 28 days before or after the link' };
  /**
   * One new link read on the two windows. o: { site_id, t0, target_url, now, T (tables), other_changes, exclude (Set of paths) }.
   * Returns { read, why, ...columns } where read = both full windows answered.
   */
  function read(o) {
    const w = windows(o.t0, o.now); const k = pathKey(o.target_url);
    const B = tableOf(o.T, o.site_id, w.before_from, w.before_to), A = w.after_ready ? tableOf(o.T, o.site_id, w.after_from, w.after_to) : null;
    const out = { read: false, why: '', basis: 'positions', window_days: 0, other_changes: Number(o.other_changes) || 0, base_impressions: null, impressions: null, base_clicks: null, clicks: null, base_position: null, position: null, page_lift: null, control_lift: null, verdict: '', note: '' };
    if (!B || !B.ok) return { ...out, why: B ? 'failed' : 'none' };
    const pb = B.pages.get(k) || { clicks: 0, impressions: 0, position: 0 };
    Object.assign(out, { base_impressions: pb.impressions, base_clicks: pb.clicks, base_position: pb.position || null });
    if (!w.after_ready) return { ...out, why: 'early', basis: 'search_console', verdict: 'too_early', note: NOTE.early };
    if (!A || !A.ok) return { ...out, why: A ? 'failed' : 'none' };
    const pa = A.pages.get(k) || { clicks: 0, impressions: 0, position: 0 };
    const ex = o.exclude || new Set(); let ob = 0, oa = 0;
    for (const [p, e] of B.pages) if (p !== k && !ex.has(p)) ob += e.impressions;
    for (const [p, e] of A.pages) if (p !== k && !ex.has(p)) oa += e.impressions;
    const b = pb.impressions, a = pa.impressions;
    Object.assign(out, { read: true, basis: 'search_console', window_days: WINDOW, impressions: a, clicks: pa.clicks, position: pa.position || null, page_lift: lift(b, a), control_lift: lift(ob, oa) });
    const rose = a > b && (a - b) >= Math.max(3, 2 * Math.sqrt(Math.max(b, 1)));
    const nums = 'impressions ' + b + ' → ' + a + ', clicks ' + pb.clicks + ' → ' + pa.clicks + ' in the 28 days before and after; the site\'s other pages ' + (out.control_lift >= 0 ? '+' : '') + out.control_lift + '%';
    if (!a && !b) { out.verdict = 'cant_tell'; out.note = NOTE.zero; }
    else if (rose && out.other_changes) { out.verdict = 'possibly_helped'; out.note = 'another link or a page change reached this page in the same weeks (credit shared); ' + nums; }
    else if (rose && out.page_lift > out.control_lift) { out.verdict = 'likely_helped'; out.note = nums; }
    else if (rose) { out.verdict = 'no_effect_yet'; out.note = 'the site\'s other pages rose as much; ' + nums; }
    else { out.verdict = 'no_effect_yet'; out.note = 'impressions did not rise beyond normal week to week change; ' + nums; }
    return out;
  }
  /** the stored row when it is final, else the position reading with the Search Console reading on top */
  function merge(pos, imp, stored) {
    if (isFinal(stored)) return { ...pos, ...pick(stored), updated_at: pos.updated_at };
    const base = { ...pos, base_impressions: imp.base_impressions, impressions: imp.impressions, window_days: imp.window_days, other_changes: imp.other_changes, page_lift: imp.page_lift, control_lift: imp.control_lift, basis: imp.basis };
    if (imp.read) return { ...base, base_clicks: imp.base_clicks, clicks: imp.clicks, base_position: imp.base_position || 0, position: imp.position || 0,
      page_change: imp.base_position && imp.position ? r1(imp.base_position - imp.position) : 0, control_change: 0, control_spread: 0, effect: 0, verdict: imp.verdict, note: imp.note };
    if (imp.why === 'early') return { ...base, base_clicks: imp.base_clicks, base_position: imp.base_position || 0, verdict: 'too_early', note: imp.note };
    // no Search Console reading: the position reading stays, and it may never say "likely helped" (the owner's rule needs impressions)
    return { ...base, basis: 'positions', verdict: pos.verdict === 'likely_helped' ? 'possibly_helped' : pos.verdict,
      note: (['too_early', 'cant_tell'].includes(pos.verdict) ? '' : NOTE.none + '; ') + S(pos.note) };
  }
  const PICK = ['weeks', 'base_position', 'base_clicks', 'position', 'clicks', 'page_change', 'control_change', 'control_spread', 'effect', 'verdict', 'note', 'keyword', 'base_impressions', 'impressions', 'window_days', 'other_changes', 'page_lift', 'control_lift', 'basis'];
  const pick = (r) => { const o = {}; for (const c of PICK) if (r[c] !== undefined) o[c] = ['verdict', 'note', 'keyword', 'basis'].includes(c) ? S(r[c]) : num(r[c]); o.weeks = Math.max(Number(o.weeks) || 0, 0); return o; };
  /** ISO week of a date: 2026-W50 */
  const isoWeek = (now) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); const dow = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - dow);
    const y = d.getUTCFullYear(); const wk = Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / DAY + 1) / 7); return y + '-W' + String(wk).padStart(2, '0'); };
  /**
   * Contract 12: the site's weekly scorecard row. o: { site_id, domain, now, snapshots, vis, links_won, linked (Set of paths real links point to), T }
   * Every figure is null when its source has nothing yet (never a 0 that reads as a measurement).
   */
  function scorecard(o) {
    const now = o.now instanceof Date ? o.now : new Date(o.now);
    const snap = (o.snapshots || []).filter(x => x && x.site_id === o.site_id && num(x.real_domains) != null).sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)))[0];
    const vis = (o.vis || []).filter(x => x && x.site_id === o.site_id && num(x.mention_rate) != null).sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)))[0];
    const c = current(now); const T = tableOf(o.T, o.site_id, c.from, c.to);
    let imp = null; if (T && T.ok) { imp = 0; for (const [p, e] of T.pages) if ((o.linked || new Set()).has(p)) imp += e.impressions; }
    return { site_id: o.site_id, domain: o.domain, week: isoWeek(now), real_domains: snap ? num(snap.real_domains) : null, linked_pages_impressions: imp,
      links_won: num(o.links_won), named_rate: vis ? num(vis.mention_rate) : null, created_at: now.toISOString() };
  }
  return { WINDOW, LAG, windows, current, won, isFinal, storedOf, requests, tables, read, merge, otherChanges, changedPages, scorecard, isoWeek, pathKey, NOTE };
})();
const plans = $('LB Plan').all().map(i => i.json).filter(p => p && !p.nothing_to_do && p.site_id);
const rows = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && Object.keys(r).length && !r.error && !r.skip); } catch (e) { return []; } };
const siteRows = rows('Load Sites'), ledger = rows('Load Backlinks'), stored = rows('Load Link Impact');
const now = new Date();
const sites = plans.map(p => { const s = siteRows.find(x => x.site_id === p.site_id) || {}; const myLedger = ledger.filter(l => l.site_id === p.site_id);
  return { site_id: p.site_id, gsc_property: String(s.gsc_property || ''), ledger: myLedger, stored, farms: LK.footprints(myLedger, { domain: p.domain, brands: p.brand_names || [] }) }; });
const out = LBI.requests(sites, now);
return out.length ? out.map(j => ({ json: j })) : [{ json: { skip: true, reason: 'no Search Console property or no new link to read' } }];
