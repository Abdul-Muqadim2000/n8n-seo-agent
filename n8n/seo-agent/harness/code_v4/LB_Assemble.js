// Link Builder: everything read this run turned into decisions (LINK_BUILDER_SPEC.md §2-§6), per site —
// - journalist requests matched to the site's topics (deadline kept), resource pages, competitors' broken links → new prospects;
// - every prospect read qualified: gone / blocked / sells links / other language / already linking → not a fit (with the reason); the
//   evidence a personal first line can quote (the sentence naming us, the dead link, the list, the section on our topic); up to 3 contacts
//   ranked author / named person → editorial → general; a contact form when there is no address; the recipient's country (consent rules);
//   our page to point to and the link text to ask for (pickTarget: topic match × position band × links needed, paced per page);
// - the listings checklist (linked / listed / missing / submitted / unknown — a blocked check is unknown, never missing), competitors present;
// - our old URLs that now 404 → redirects to add; what each won link did for its page (impact, with a control group);
// - L5 (2026-10-13): journalist requests from a media digest the app read in the customer's mailbox, and podcast shows that take guests
//   (qualified like every other prospect: on topic, still publishing, says it takes guests, a contact on the show's own domain);
// - L6 (2026-10-13): what kind of page earns links in this market, from the competitors' most-linked pages (never a promise of links);
// - this week's writer jobs: the best `budget` ready prospects (value × fit), not in free-only checks.
// G12 (2026-10-13, FIX_PLAN): the control-group comparison that read what a won link did now also reads what a page CHANGE did
// (section 5b). One implementation (CT, v5/code/_change_test.js), one set of graded verdicts, the same table (seo_link_impact, with a
// `kind` column: link | page_change). Nothing in it ever says a change caused a move.
// ---- JOBT: a placeholder author job title is no job title (F-29, production review 2026-11-12; build section 189) ----
// An author job title of "User" was accepted and printed on every byline ("Name, User"), in the Person schema and in the author box. The
// web app now refuses such a title; profile rows stored before that still carry it, so every engine node that PRINTS a job title reads it
// through JOBT.real: a placeholder is '' (the line is left out), never printed. The placeholders are only these words, whole, case and
// spacing aside: "User", "N/A", "-", "none", "test", "job title", "title" ("Owner", "Administrator", "Tester" are real titles). The content
// readiness rule (_readiness.js, word for word app/shared/src/readiness.ts) is not changed. Inlined by build_v4.py / build_monitors.py
// (marker JOB_TITLE in a block comment). Pure.
const JOBT = (() => {
  const LIST = ['user', 'n/a', '-', 'none', 'test', 'job title', 'title'];
  const SET = new Set(LIST);
  const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
  /** true for a job title that is not one; an empty title is missing, not a placeholder */
  const isPlaceholder = (v) => SET.has(norm(v));
  /** the job title to print: '' for a placeholder, else the title with its spacing collapsed */
  const real = (v) => (isPlaceholder(v) ? '' : String(v == null ? '' : v).replace(/\s+/g, ' ').trim());
  return { isPlaceholder, real, LIST };
})();
// ---- LBV: what a pitch may say and who signs it (the Link Builder's voice; BL-B 2026-12-10, contract 1 "SENDER SLOT") ----
// One copy for LB Writer Input (the writer's facts and signature) and LB Rows (stored held drafts re-checked under today's rules), so the
// re-check uses exactly the facts and the signature a new draft would get. Inlined by build_monitors.py (marker LB_VOICE in a block comment).
// Needs JOBT (_job_title.js) inlined before it.
// The signature: a pitch is signed by a PERSON. When the business profile names no person (an author that is the business, the domain, a
// team or a placeholder), the engine signs with the literal slot {{sender}} ("{{sender}}, Devaicon"): the web app fills it from the chosen
// mailbox's own name before its send-time gate, and both draft gates treat {{sender}} as a slot, not a bracket. "[Your name]" (the old
// signature) held every pitch of four weeks in production (12 of 12): the sender is the mailbox, not the profile.
const LBV = (() => {
  const SENDER = '{{sender}}';
  const LEGACY = '[Your name]';
  const nrm = (x) => String(x || '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9&]+/g, ' ').trim();
  const business = (p) => (p && p.brand_known ? p.brand : '[Confirm: the business name]');
  // p: the LB Plan item of the site
  const facts = (p) => { const x = p || {}; const pr = x.profile || {}; const b = business(x);
    return ['Business: ' + b + ' (' + x.domain + ')' + (pr.business_type ? ', ' + pr.business_type : ''), (x.topics || []).length ? 'Topics: ' + x.topics.join(', ') : '',
      (x.services || []).length ? 'What it sells: ' + x.services.slice(0, 30).join(', ') : '',   // TR28-D H16: the first 8 left out devaicon's Open edX services
      pr.city || pr.country_code ? 'Based in: ' + [pr.city, pr.region, pr.country_code].filter(Boolean).join(', ') : '',
      x.accreditation ? 'Accreditation on file: ' + x.accreditation : '',   // nothing on file -> the word does not appear at all: the draft gate checks every claim against these facts
      x.brand_known ? '' : 'The business name is not on file: write [Confirm: the business name], never the website address',
      (x.competitors || []).length ? 'Competitors (never praise or attack them): ' + x.competitors.join(', ') : ''].filter(Boolean).join('\n'); };
  // CR17-E (section 195): a name that is the business, the domain or a team / department is not a person
  const person = (p) => { const x = p || {}; const pr = x.profile || {}; const a = String(pr.author_name || '').trim(); if (!a) return '';
    let rest = ' ' + nrm(a) + ' '; for (const b of [x.brand_known ? x.brand : '', x.domain, String(x.domain || '').split('.')[0]]) { const nb = nrm(b); if (nb) rest = rest.split(' ' + nb + ' ').join(' '); }
    rest = rest.replace(/\b(team|teams|technical|tech|support|sales|marketing|admin|administrator|staff|company|group|office|department|dept|editorial|content|the|and|of|ltd|llc|inc|fze|fzco|fz|llp|pvt|private|limited|co|corp|user|owner|info|contact)\b/g, ' ').trim();
    return rest && nrm(a) !== nrm(business(x)) ? a : ''; };
  const signer = (p) => { const x = p || {}; const pr = x.profile || {}; const who = person(x);
    return who ? who + (JOBT.real(pr.author_job_title) ? ', ' + JOBT.real(pr.author_job_title) : '') + ', ' + business(x) : SENDER + ', ' + business(x); };
  // a stored draft signed with the old "[Your name]" gets the slot (exact text only; nothing else in the draft changes)
  const migrate = (t) => String(t == null ? '' : t).split(LEGACY).join(SENDER);
  // the holds a stored needs_edit row carries ("held for your edit: needs you: [Your name]; needs you: [Owner: …]")
  const holdsOf = (fitReason) => String(fitReason || '').replace(/^held for your edit:\s*/i, '').split(/;\s+/).map(s => s.trim()).filter(Boolean);
  const senderHold = (h) => /^needs you:\s*\[\s*your name\s*\]$/i.test(String(h || '').trim());
  const bracketHold = (h) => /^needs you:\s*\[/i.test(String(h || '').trim());
  // the fingerprint of what a draft may say: when it changes (the profile or the facts were edited), a draft held only for brackets is
  // written again from the new facts
  const factsKey = (p) => { const s = facts(p) + '|' + signer(p); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  return { SENDER, LEGACY, business, facts, person, signer, migrate, holdsOf, senderHold, bracketHold, factsKey };
})();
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

// ---- LBD: Link Builder-only rules (round 2 of the backlinks upgrade, 2026-12-11, package R2-E1) ----
// Inlined into LB Assemble only (marker LB_DIR in a block comment, build_monitors.py), after LK and OK. Never in the main workflow (contract 5).
//  1. junk keys (review R-15): a spam / scraper label in our own link data refuses the prospects of the SITE it belongs to. On a shared-hosting
//     platform (x.wordpress.com, x.blogspot.com, x.substack.com: LK.refKey keeps the whole host) that site is the exact host. A single-owner
//     domain is refused whole (R2-3), except a scraper copy on a subdomain of a domain our own data also shows as a real linking site
//     (feeds.publisher.com next to a clean publisher.com row); an automatic report host (websiteoutlook, whois ...) is always refused whole.
//  2. directory evidence (contract 7): the shared competitor test reads "sells software development" on a directory that LISTS software
//     companies. A page with many company profiles on its own domain and a route for companies to get listed is a directory, whatever the
//     competitor test said; the to-do routing in LB Assemble decides what to do with it (never for a declared, AI-named or ranking rival).
//  3. unproven asset ideas (contract 6): when the competitors' pages prove no kind of linkable page, up to 2 ideas from a fixed catalogue
//     matched to what the business sells, marked proven:false, with no examples and a basis that says so. Nothing is ever written.
const LBD = (() => {
  const low = (x) => String(x || '').toLowerCase().trim().replace(/^www\./, '').replace(/\.$/, '');
  // ---- 1. junk keys ----
  const platformHost = (h) => { const x = low(h); return !!x && LK.refKey(x) !== LK.regDomain(x); };
  // rows: the site's backlink ledger rows; isJunk(row) -> true for a spam / scraper / report label. Returns { hosts, regs }.
  function junkKeys(rows, isJunk) {
    const hosts = new Set(), regs = new Set();
    // R2-3: single-owner domains our own data shows as real linking sites (a clean row, not spam / scraper / report)
    const realRegs = new Set((rows || []).filter(l => l && !isJunk(l)).map(l => LK.regDomain(low(LK.hostOf(l.from_url)) || low(l.ref_domain))).filter(Boolean));
    for (const l of rows || []) {
      if (!l || !isJunk(l)) continue;
      const ref = low(l.ref_domain); const host = low(LK.hostOf(l.from_url)) || ref; if (!host) continue;
      const kind = String(l.link_type || '').toLowerCase();
      // a row whose source page sits on another site than its ref_domain (index data that disagrees with itself): the labelled ref_domain counts too
      if (ref && LK.regDomain(ref) !== LK.regDomain(host)) { if (platformHost(ref)) hosts.add(LK.refKey(ref)); else if (LK.regDomain(ref)) regs.add(LK.regDomain(ref)); }
      if (platformHost(host) || platformHost(ref)) { hosts.add(LK.refKey(platformHost(host) ? host : ref)); continue; }   // the blog on the platform, never the platform
      const reg = LK.regDomain(host);
      if (kind !== 'spam' && host !== reg && realRegs.has(reg) && !LK.isAutoReport(host, l)) { hosts.add(host); continue; }   // a scraper copy on a real publisher's subdomain: that subdomain only
      if (reg) regs.add(reg);
    }
    return { hosts, regs };
  }
  // true when the prospect domain belongs to a junk site: its exact host, or its registrable domain unless it lives on a platform
  const junkHit = (keys, d) => { const x = low(d); if (!x || !keys) return false; if (keys.hosts.has(x) || keys.hosts.has(LK.refKey(x))) return true;
    return !platformHost(x) && keys.regs.has(LK.regDomain(x)); };
  // ---- 2. directory evidence ----
  // R2-1: only segments that hold OTHER companies' pages ("company", "members", "category", "reviews" are an agency's own menu and blog), and never
  // a slug that is a page of the site itself (about, careers, team ...) or carries its own name
  const PROFILE_SEG = /^(firms?|profiles?|company-profiles?|agency-profiles?|vendors?|providers?|suppliers?)$/;   // one company's page
  const CATEGORY_SEG = /^(agencies|local-agencies|listings?|directory|directories|rankings?)$/;   // a list of companies (by service, city, industry)
  const OWN_PAGE = /^(about|about-us|careers?|jobs|team|our-team|people|leadership|management|contact|contact-us|news|press|media|events|partners?|blog|privacy|privacy-policy|terms|cookies?|login|log-in|signin|sign-in|signup|sign-up|register|faq|faqs|help|support|pricing|plans|services?|solutions?|products?|portfolio|work|case-studies|clients|testimonials|history|mission|values|locations?|offices?|overview|home|index|sitemap|search)$/;
  const ROUTE_HREF = /(get-?listed|list-?your-?(company|business|agency|firm)|add-?(your-?)?(company|business|agency|firm|listing)|submit-?(your-?)?(company|business|agency|firm|listing)|claim-?(your-?)?(profile|listing|business)|register-?(your-?)?company|#listing\b)/i;
  const ROUTE_TEXT = /^(get listed|list your (company|business|agency|firm)|add your (company|business|agency|firm)|submit your (company|business|agency|firm|listing)|claim (your )?(profile|listing|business)|register (your )?company)\b/i;
  const LIST_WORDS = /\b(get listed|list your (?:company|business|agency|firm)|add your (?:company|business|agency|firm)|submit your (?:company|business|agency|firm)|claim your (?:profile|listing)|view profile|visit profile|verified (?:firms|companies|reviews)|client reviews|write a review|compare (?:the )?(?:top )?(?:companies|firms|agencies))\b/gi;
  // R2-2: "free" counts only when it is about listing a company ("create a free account to save your shortlist" is the buyer's account)
  const FREE_ROUTE = /\b(free (?:company |business |agency |firm )?(?:listing|profile)s?|(?:get listed|list (?:your )?(?:company|business|agency|firm)|add (?:your )?(?:company|business|agency|firm)|submit (?:your )?(?:company|business|agency|firm)|claim (?:your )?(?:profile|listing))(?: is| it'?s)? (?:for )?free|free to (?:list|get listed)|listing is free|listed for free)\b/i;
  // a price next to a listing offer (the same idea as the paid-placement rules, read again here so the override never passes a priced listing)
  const OFFER = /\b(get (?:your (?:company|business|firm|agency) )?listed|list your (?:company|business|firm|agency)|add your (?:company|business|firm|agency|listing)|submit your (?:company|business|firm|agency|listing)|featured (?:listing|spot|placement)|premium (?:listing|profile)|paid (?:listing|profile))\b/gi;
  const PRICE = /(\$|usd|aed|€|£|pkr|sar|eur)\s?\d|\d[\d,.]*\s?(aed|usd|dirhams?|pkr|sar|eur)\b|\bper (year|month|annum)\b|\/\s?(year|yr|month|mo)\b|\b(annual|yearly|monthly) (fee|plan|package|subscription)s?\b|\b(fee|paid|pricing) (plan|package)s?\b|\blisting (fee|price|cost)s?\b/i;
  // R2-2: the one pay-to-list signal the to-do may waive: a sponsorship / advertise link on a list-named site (everything else stays a refusal)
  const SPONSOR_A = /<a\b[^>]{0,600}>[\s\S]{0,400}?<\/a>/gi;
  const isSponsorLink = (a) => { const href = String(LK.attr((a.match(/^<a\b([^>]*)>/i) || [])[1] || '', 'href') || '').toLowerCase(); const txt = LK.text(a).toLowerCase().replace(/\s+/g, ' ').trim();
    return /\/(advertise|advertising|advertise-with-us|sponsor|sponsors|sponsorship)(\/|$|\?|#|\.html?)/.test(href) || /^(advertise( with us)?|sponsorship|sponsors?)\b/.test(txt); };
  // html: the page we read; o: { domain, url }. -> { ok, entries (company profiles), lists (company lists), route, words, free, priced, why, sample }
  function directory(html, o) {
    const h = String(html || ''); const x = o || {}; const reg = LK.regDomain(low(x.domain) || low(LK.hostOf(x.url)));
    const res = { ok: false, entries: 0, lists: 0, route: false, words: 0, free: false, priced: false, sponsor_only: false, why: '', sample: [] };
    const own = reg.split('.')[0].replace(/[^a-z0-9]/g, '');
    if (!h || !reg) return res;
    const slugs = new Map(), lists = new Set();
    for (const a of h.slice(0, 600000).matchAll(/<a\b([^>]{0,600})>([\s\S]{0,400}?)<\/a>/gi)) {
      const href = String(LK.attr(a[1], 'href') || '').trim(); const txt = LK.text(a[2]).replace(/\s+/g, ' ').trim();
      if (ROUTE_HREF.test(href) || ROUTE_TEXT.test(txt)) res.route = true;
      const host = /^https?:\/\//i.test(href) ? LK.hostOf(href) : (href.startsWith('/') && !href.startsWith('//') ? reg : '');
      if (!host || LK.regDomain(host) !== reg) continue;
      const seg = href.replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').split('/').filter(Boolean).map(s => s.toLowerCase());
      if (seg.length >= 2 && seg.length <= 4 && CATEGORY_SEG.test(seg[0]) && seg.slice(1).every(x => /^[a-z0-9][a-z0-9-]{1,80}$/.test(x))) { lists.add(seg.join('/')); continue; }
      if (seg.length !== 2 || !PROFILE_SEG.test(seg[0]) || !/^[a-z0-9][a-z0-9-]{2,80}$/.test(seg[1]) || OWN_PAGE.test(seg[1]) || (own.length >= 4 && seg[1].replace(/-/g, '').includes(own))) continue;
      if (!slugs.has(seg[1])) slugs.set(seg[1], '/' + seg.join('/'));
    }
    const t = LK.text(h).slice(0, 80000);
    res.entries = slugs.size; res.lists = lists.size; res.sample = [...slugs.values()].slice(0, 3);
    res.words = new Set((t.match(LIST_WORDS) || []).map(w => w.toLowerCase())).size;
    res.free = FREE_ROUTE.test(t);
    for (const m of t.matchAll(OFFER)) { if (PRICE.test(t.slice(Math.max(0, m.index - 140), m.index + m[0].length + 140))) { res.priced = true; break; } }
    if (!res.priced && OK.PAID_LISTING_RE.test(t)) res.priced = true;
    // R2-2: the shared pay-to-list test itself (so the two never drift apart); only a verdict that disappears once the sponsorship / advertise
    // links are taken out is the waivable one, anything else is a priced listing
    const pays = OK.paysToList(h, { domain: reg, url: x.url || '' });
    if (pays) { const bare = h.slice(0, 600000).replace(SPONSOR_A, (a) => isSponsorLink(a) ? ' ' : a); if (OK.paysToList(bare, { domain: reg, url: x.url || '' })) res.priced = true; else res.sponsor_only = true; }
    // many companies: 5+ profiles of other companies on their own site and 12+ profiles and company lists together, plus a real link for
    // companies to get listed (R2-1: listing words alone never stand in for it)
    res.ok = res.entries >= 5 && res.entries + res.lists >= 12 && res.route && !res.priced;
    if (res.ok) res.why = 'their page links to ' + res.entries + ' company profiles and ' + res.lists + ' lists of companies on their own site, and has a link for companies to get listed' + (res.free ? ' for free' : '') + ': a directory, not a competitor';
    return res;
  }
  // the directory evidence on an outreach row (this run's checks, else the stored row's), at most 90 days old
  // R2-9: a valid date, not in the future (5 minutes of clock skew), not older than 90 days; anything else is no evidence
  const evidenceOf = (cks, now) => { for (const c of cks || []) { const d = c && c.directory; if (!d || !d.why) continue;
    const at = Date.parse(String(d.at || '')); if (!Number.isFinite(at) || at > now.getTime() + 5 * 60e3) continue; if ((now.getTime() - at) / 864e5 <= 90) return d; } return null; };
  // ---- 3. unproven asset ideas ----
  const CATALOGUE = [
    { id: 'rules', kind: 'guide', re: /\b(e[- ]?invoic\w*|vat|tax\w*|complian\w*|regulat\w*|laws?|legal|gdpr|zatca|peppol|licen[cs]\w*|visas?|permits?|deadlines?|rules?|mandat\w*)\b/i,
      idea: (s, c) => 'The ' + s + ' rules and deadlines' + (c ? ' in ' + c : '') + ', in one table you keep up to date', how: 'one dated table of the rules, the dates and who they apply to, with a link to each official source' },
    { id: 'calculator', kind: 'tool', re: /\b(implement\w*|develop\w*|migrat\w*|licen[cs]\w*|hosting|software|erp|crm|apps?|automat\w*|cloud|subscriptions?|integrat\w*|platforms?|lms|consult\w*)\b/i,
      idea: (s) => 'A free cost calculator for ' + s, how: 'one page that works out the cost your buyers now estimate by hand: a few questions in, a price range out' },
    { id: 'readiness', kind: 'tool', re: /\b(implement\w*|migrat\w*|complian\w*|e[- ]?invoic\w*|security|ai|automat\w*|erp|crm|cloud|integrat\w*|upgrad\w*|adoption|transformation)\b/i,
      idea: (s) => 'A readiness checker: are you ready for ' + s + '?', how: 'ten plain questions a buyer can answer in two minutes, with a score and what to do next' },
    { id: 'benchmark', kind: 'data', re: /\b(implement\w*|develop\w*|services?|consult\w*|hosting|licen[cs]\w*|support|software|solutions?)\b/i,
      idea: (s, c) => 'What ' + s + ' costs' + (c ? ' in ' + c : '') + ': a price benchmark', how: 'the price ranges you see in your own quotes, grouped by project size, with how many projects each range is based on' },
    { id: 'survey', kind: 'data', re: /./,
      idea: (s) => 'A short survey of your customers about ' + s, how: 'five questions to your own customers, then one page with the answers and the numbers behind them' },
    { id: 'glossary', kind: 'guide', re: /./,
      idea: (s) => 'A plain glossary of ' + s + ' terms', how: 'every term your buyers meet, each explained in two sentences, kept on one page' },
  ];
  const tidy = (s) => String(s || '').replace(/\s+/g, ' ').replace(/[|:;,.\s-]+$/g, '').trim();
  // p: the LB Plan item (services, topics, profile, country); read: { pages: competitor page answers actually read, competitors: how many were
  // asked } (R2-7: "not read" is never "no competitor page proves it"). -> up to `max` ideas, each proven:false
  function ideas(p, max, read) {
    const rd = read || {}; const nRead = Number(rd.pages) || 0;
    const why = nRead > 0 ? 'no competitor page of this kind has enough links to show it works'
      : (Number(rd.competitors) || 0) > 0 ? 'your competitors\' pages could not be read this month, so nothing shows yet which kind of page earns links here'
      : 'we have no competitors on file, so no competitor page was read and nothing shows yet which kind of page earns links here';
    const x = p || {}; const lim = Math.max(0, Math.min(2, Number(max == null ? 2 : max) || 0));
    const sells = [...(x.services || []), ...(x.topics || []), (x.profile || {}).business_type].map(tidy).filter(s => s && s.length >= 3 && s.length <= 60);
    if (!sells.length || !lim) return [];
    const country = String(x.country || '').trim();
    const out = []; const used = new Set();
    for (const C of CATALOGUE) {
      if (out.length >= lim) break;
      const s = sells.find(v => C.re.test(v) && !used.has(v.toLowerCase())) || (C.re.source === '.' ? sells.find(v => !used.has(v.toLowerCase())) || sells[0] : '');
      if (!s) continue;
      used.add(s.toLowerCase());
      out.push({ kind: C.kind, catalogue: C.id, idea: C.idea(s, country), how: C.how, rds: 0, pages_seen: 0, proven: false,
        basis: 'Not yet proven in your market: ' + why + '. Suggested from what you sell (' + s + ').', examples: [] });
    }
    return out;
  }
  return { junkKeys, junkHit, platformHost, directory, evidenceOf, ideas, CATALOGUE };
})();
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
// ---- R3-P1 (backlinks round 3, 2026-12-11, spec items 2 and 4): Link Builder-only rules for lost links and dead-link pitches. Inlined into
// LB Assemble only (never into the main workflow: contract 5). It wraps the outreach kit's OK.pickTarget, which it never changes.
// Item 4: a "dead link on their page" pitch is offered only when one of OUR inner pages really covers what the dead link was about: a topic
// match of BROKEN_MIN (35%) or more, never the homepage as a fallback (the kit's own floor is 20% with a homepage fallback at 40%, which let a
// generic page or the front page stand in for a guide). The dead link's words are its link text and its PATH (the host is the old site's
// name: a competitor's domain matched our pages on the competitor's name, not on the topic).
// Item 2: the evidence of a lost link (their page, the link text, until when), whether their page is gone (ask where it moved) or the link was
// taken out (ask for it back), and the page we ask for: our page as before, or where the redirect to add sends it when our page is gone.
const LBL = (() => {
  const BROKEN_MIN = 0.35;
  const pk = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const bare = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  // the words of a dead link: its text and the words of its path (never its host)
  const deadText = (dead) => { const d = dead || {}; const path = String(d.url || '').replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '');
    return [String(d.anchor || ''), path.replace(/[\/_.-]+/g, ' ')].map(x => x.trim()).filter(Boolean).join(' '); };
  const topicWords = (t) => String(t || '').replace(/https?:\/\/\S+/g, ' ').split(/\s+/).filter(w => w && !/[\/:%]/.test(w) && /[a-z]/i.test(w)).slice(0, 8).join(' ');
  // tg: OK.pickTarget's answer for a dead-link pitch -> the same answer, or a hold (no page of ours covers their topic)
  function brokenTarget(tg, home, deadWords) {
    const t = tg || {}; if (t.hold) return t;
    const f = Number(t.fit) || 0;
    if (t.url && pk(t.url) !== pk(home) && f >= BROKEN_MIN) return t;
    const w = topicWords(deadWords);
    return { url: '', hold: 'no_matching_page', anchor: '', anchor_text: '', fit: f,
      reason: 'no page of yours covers their topic: their dead link was about ' + (w ? '"' + w + '"' : 'something else') + (t.url && pk(t.url) === pk(home) ? ' and only your homepage came close' : t.url ? ' (best match ' + Math.round(f * 100) + '%, ' + Math.round(BROKEN_MIN * 100) + '% needed)' : '') + ': publish one first, then this pitch can go out' };
  }
  // the dead-link pick: OK.pickTarget among our inner pages whose own topic match is BROKEN_MIN or more (its usual order among them: position
  // band, links needed, pacing), then brokenTarget (never the homepage). args: pickTarget's first argument with dead_text set.
  function brokenPick(OKx, args, pages, df, nDocs, home, brand, domain) {
    const a = args || {}; const probe = String(a.dead_text || a.text || '');
    const pw = (x) => [x.title, x.keyword, String(x.url || '').replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ')].join(' ');
    const strong = (pages || []).filter(x => x && x.url && (x.kind === 'home' || (probe && OKx.fit(probe, pw(x), df, nDocs) >= BROKEN_MIN)));
    return brokenTarget(OKx.pickTarget({ ...a, type: 'broken' }, strong, df, nDocs, home, brand, domain), home, probe);
  }
  // does a dead link fit one of our pages? (decides whether a resource / gap page with a dead link gets the dead-link angle at all)
  function deadFits(OKx, dead, pages, df, nDocs, home, brand, domain) {
    const w = deadText(dead); if (!w) return false;
    return !brokenPick(OKx, { type: 'broken', text: w, topics: '', dead_text: w }, pages, df, nDocs, home, brand, domain).hold;
  }
  // the redirects to add we know of (stored Wayback rows: { from, to }) -> the page an address of ours now goes to ('' when none)
  const redirectFor = (u, pairs) => { const k = pk(u); if (!k) return ''; const hit = (pairs || []).find(x => x && pk(x.from) === k && String(x.to || '').trim()); return hit ? String(hit.to) : ''; };
  // the page a lost link pitch asks for: the monitor's choice when it already went through a redirect, else a redirect we know of, else as before
  function lostTarget(row, stored, pairs) {
    const r = row || {}; const st = String((stored || {}).target_url || '');
    if (st && pk(st) !== pk(r.to_url)) return st;
    return redirectFor(r.to_url, pairs) || String(r.to_url || '') || st;
  }
  const GONE = new Set(['page_gone', 'redirected_away']);
  const isGone = (row) => !!row && String(row.status || '') === 'lost' && GONE.has(String(row.lost_reason || ''));
  // the evidence a first line can quote (plain words; the writer names their page and the link text)
  function lostEvidence(row) {
    const r = row || {}; const title = String(r.page_title || '').trim(); const anchor = String(r.anchor || '').trim(); const until = String(r.last_seen || '').slice(0, 10);
    const head = 'Their page ' + bare(r.from_url) + (title ? ' ("' + title.slice(0, 120) + '")' : '') + ' linked to you' + (anchor ? ' with the text "' + anchor.slice(0, 80) + '"' : '') + (until ? ' until ' + until : '');
    const tail = String(r.lost_reason) === 'page_gone' ? '; that page now answers "page not found"' : String(r.lost_reason) === 'redirected_away' ? '; that page now sends visitors to another site' : '; the link is no longer on it';
    return (head + tail + '.').slice(0, 500);
  }
  return { BROKEN_MIN, pk, deadText, brokenTarget, brokenPick, deadFits, redirectFor, lostTarget, isGone, lostEvidence };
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
// ---- the "links you can add yourself" checklist (v4.13, LINK_BUILDER_SPEC.md §4; inlined by the build) ----
// Research 2026-10-10 (fetched profiles, platform docs): most big directories block automated checks (G2 DataDome, Capterra, Clutch, TrustRadius,
// Product Hunt, Crunchbase → 403 / challenge), so detection uses what can be seen: the site's own and its competitors' links and sameAs to
// the platform, our link ledger and GA4 referrals, a guessed profile URL where the platform answers, and the platform's public page or list.
// A blocked check is "unknown", never "missing". Link kinds as seen on real profiles (they change: re-checked, never hard-coded in the UI):
// TrustRadius followed; Clutch / GoodFirms / SaaSHub nofollow; Product Hunt ugc; G2 no crawlable link; Capterra none on free profiles.
// Nothing is submitted for the customer (the platforms' terms forbid bots; Google names automated link creation as link spam).
// fields: id, name, host (link / referral matching), cat, kinds (saas | agency | local | any), countries (ISO-2 list, empty = all), topics
// (regex on the site's topics / business type, optional), integ (regex on the site's own pages: shown only for integrations it has),
// re (profile URL), guess (profile URL from { slug, domain }), fetchable (answers a plain fetch), list (a single public page that lists
// members: fetched and searched for the domain / name), link, ai (how much AI answers draw on it), prio (1 first), submit, why.
const LISTINGS = [
  { id: 'mof_asp', name: 'UAE Ministry of Finance — accredited e-invoicing providers', host: 'mof.gov.ae', cat: 'government', kinds: ['saas', 'agency', 'any'], countries: ['AE'], topics: /e-?invoic|peppol|einvoic/i,
    list: 'https://mof.gov.ae/en/about-us/initiatives/einvoicing/pre-approved-einvoicing-service-providers/', link: 'followed', ai: 'high', prio: 1, submit: 'https://mof.gov.ae/en/about-us/initiatives/einvoicing/',
    why: 'Only accredited providers may offer e-invoicing in the UAE; each listed provider gets a followed link from the Ministry, and AI answers cite this page. Accreditation: Peppol-certified provider for 2 years, ISO 27001 + 22301, insurance — or appear through your accredited partner.' },
  { id: 'openpeppol', name: 'OpenPeppol certified service providers', host: 'peppol.org', cat: 'industry', kinds: ['saas', 'any'], countries: [], topics: /e-?invoic|peppol|einvoic/i,
    list: 'https://peppol.org/members/peppol-certified-service-providers/', link: 'none', ai: 'medium', prio: 2, submit: 'https://peppol.org/join/',
    why: 'The industry body\'s list of certified access points; a strong trust signal for buyers and AI, required for UAE accreditation.' },
  { id: 'g2', name: 'G2', host: 'g2.com', cat: 'brand', kinds: ['saas'], re: /g2\.com\/products\/([a-z0-9-]+)/i, guess: (x) => 'https://www.g2.com/products/' + x.slug + '/reviews',
    link: 'none', ai: 'high', prio: 1, submit: 'https://sell.g2.com/', why: 'Buyers and AI assistants read G2 when comparing software; G2 also runs Capterra, GetApp and Software Advice.' },
  { id: 'capterra', name: 'Capterra / GetApp / Software Advice', host: 'capterra.com', cat: 'brand', kinds: ['saas'], re: /capterra\.com\/p\/\d+\/[^\/"'\s]+/i,
    link: 'none', ai: 'high', prio: 1, submit: 'https://www.capterra.com/vendors/', why: 'One listing reaches three comparison sites that buyers and AI answers use for "best X software".' },
  { id: 'trustradius', name: 'TrustRadius', host: 'trustradius.com', cat: 'reviews', kinds: ['saas'], re: /trustradius\.com\/products\/([a-z0-9-]+)/i, guess: (x) => 'https://www.trustradius.com/products/' + x.slug + '/reviews',
    link: 'followed', ai: 'medium', prio: 1, submit: 'https://www.trustradius.com/vendors', why: 'The one big review site whose vendor button is a followed link.' },
  { id: 'saashub', name: 'SaaSHub', host: 'saashub.com', cat: 'directory', kinds: ['saas'], re: /saashub\.com\/([a-z0-9-]+)$/i, guess: (x) => 'https://www.saashub.com/' + x.slug, fetchable: true,
    link: 'nofollow', ai: 'low', prio: 3, submit: 'https://www.saashub.com/submit', why: 'Free listing with alternatives pages buyers browse.' },
  { id: 'alternativeto', name: 'AlternativeTo', host: 'alternativeto.net', cat: 'directory', kinds: ['saas'], re: /alternativeto\.net\/software\/([a-z0-9-]+)/i, guess: (x) => 'https://alternativeto.net/software/' + x.slug + '/about/',
    link: 'unknown', ai: 'low', prio: 3, submit: 'https://alternativeto.net/', why: 'Shown when people look for alternatives to your competitors.' },
  { id: 'producthunt', name: 'Product Hunt', host: 'producthunt.com', cat: 'brand', kinds: ['saas'], re: /producthunt\.com\/(products|posts)\/([a-z0-9-]+)/i, guess: (x) => 'https://www.producthunt.com/products/' + x.slug,
    link: 'ugc', ai: 'low', prio: 3, submit: 'https://www.producthunt.com/posts/new', why: 'A launch page and a burst of visitors; worth it with a real launch or new feature.' },
  { id: 'crunchbase', name: 'Crunchbase', host: 'crunchbase.com', cat: 'brand', kinds: ['saas', 'agency', 'any'], re: /crunchbase\.com\/organization\/([a-z0-9-]+)/i, guess: (x) => 'https://www.crunchbase.com/organization/' + x.slug,
    link: 'nofollow', ai: 'medium', prio: 2, submit: 'https://www.crunchbase.com/', why: 'The company database journalists, investors and AI assistants use to describe a business.' },
  { id: 'linkedin', name: 'LinkedIn company page', host: 'linkedin.com', cat: 'brand', kinds: ['saas', 'agency', 'local', 'any'], re: /linkedin\.com\/company\/([a-z0-9-]+)/i,
    link: 'nofollow', ai: 'high', prio: 1, submit: 'https://www.linkedin.com/company/setup/new/', why: 'AI answers on B2B topics cite LinkedIn; buyers check it before they reply.' },
  // ---- R3-P5 (backlinks round 3, item 11, 2026-12-11): BRAND LINKS. Profiles of the business on platforms people and AI assistants read
  // (cat 'brand', with G2, Capterra, Product Hunt, Crunchbase and LinkedIn above). They help trust and AI answers, not rankings: most carry
  // a nofollow link. GitHub counts only as a public repository whose README links the website. The Chrome Web Store is only for a business
  // that has a browser extension (`only_if`: its own pages name one), else it starts as "not relevant". Nothing is submitted for the client.
  { id: 'github', name: 'GitHub repository', host: 'github.com', cat: 'brand', kinds: ['saas', 'agency'], re: /github\.com\/([a-z0-9-]+)\/([a-z0-9._-]+)/i,
    link: 'nofollow', ai: 'medium', prio: 2, submit: 'https://github.com/new', why: 'A public repository whose README links your website: developers and AI assistants read GitHub when they look at a software company.' },
  { id: 'chrome_webstore', name: 'Chrome Web Store', host: 'chromewebstore.google.com', cat: 'brand', kinds: ['saas', 'agency'], re: /chrome(?:webstore)?\.google\.com\/(?:webstore\/)?detail\/[^"'\s]+/i,
    only_if: /chromewebstore\.google\.com|chrome\.google\.com\/webstore|chrome extension|browser extension/i,
    link: 'unknown', ai: 'low', prio: 3, submit: 'https://chrome.google.com/webstore/devconsole', why: 'Only for a browser extension: its store page links your website.' },
  { id: 'medium', name: 'Medium', host: 'medium.com', cat: 'brand', kinds: ['saas', 'agency', 'local', 'any'], re: /medium\.com\/@([a-z0-9._-]+)/i,
    link: 'nofollow', ai: 'medium', prio: 3, submit: 'https://medium.com/m/signin', why: 'A company or author profile with a link to your website; articles there are read by people and by AI assistants.' },
  { id: 'hashnode', name: 'Hashnode', host: 'hashnode.dev', cat: 'brand', kinds: ['saas', 'agency'], topics: /software|developer|engineer|\bapi\b|\bcode\b|cloud|\bdata\b|\bai\b|automation|saas|devops|app/i, re: /([a-z0-9-]+\.hashnode\.dev|hashnode\.com\/@[a-z0-9_-]+)/i,
    link: 'unknown', ai: 'low', prio: 3, submit: 'https://hashnode.com/onboard', why: 'A developer blog profile that links your website; useful for a software business that writes about its work.' },
  { id: 'substack', name: 'Substack', host: 'substack.com', cat: 'brand', kinds: ['saas', 'agency', 'local', 'any'], re: /([a-z0-9-]+)\.substack\.com/i,
    link: 'unknown', ai: 'low', prio: 3, submit: 'https://substack.com/', why: 'A newsletter profile with a link to your website.' },
  { id: 'linktree', name: 'Linktree', host: 'linktr.ee', cat: 'brand', kinds: ['saas', 'agency', 'local', 'any'], re: /linktr\.ee\/([a-z0-9._]+)/i,
    link: 'unknown', ai: 'low', prio: 3, submit: 'https://linktr.ee/register', why: 'One page with all your links, used in social profiles; it links your website.' },
  { id: 'youtube', name: 'YouTube channel', host: 'youtube.com', cat: 'social', kinds: ['saas', 'agency', 'local', 'any'], re: /youtube\.com\/(@[a-z0-9._-]+|channel\/[a-z0-9_-]+|c\/[a-z0-9_-]+)/i,
    link: 'nofollow', ai: 'high', prio: 2, submit: 'https://www.youtube.com/create_channel', why: 'YouTube mentions correlate with AI visibility more than any other signal (Ahrefs 2025); short explainers are enough.' },
  { id: 'trustpilot', name: 'Trustpilot', host: 'trustpilot.com', cat: 'reviews', kinds: ['local', 'any'], re: /trustpilot\.com\/review\/([a-z0-9.-]+)/i, guess: (x) => 'https://www.trustpilot.com/review/' + x.domain,
    link: 'nofollow', ai: 'medium', prio: 3, submit: 'https://business.trustpilot.com/', why: 'Reviews for small-business and consumer buyers.' },
  { id: 'clutch', name: 'Clutch', host: 'clutch.co', cat: 'reviews', kinds: ['agency'], re: /clutch\.co\/profile\/([a-z0-9-]+)/i, guess: (x) => 'https://clutch.co/profile/' + x.slug,
    link: 'nofollow', ai: 'medium', prio: 1, submit: 'https://clutch.co/get-listed', why: 'The review site buyers use to shortlist agencies and service firms.' },
  { id: 'goodfirms', name: 'GoodFirms', host: 'goodfirms.co', cat: 'reviews', kinds: ['agency', 'saas'], re: /goodfirms\.co\/(company|software)\/([a-z0-9-]+)/i, guess: (x) => 'https://www.goodfirms.co/company/' + x.slug,
    link: 'nofollow', ai: 'low', prio: 2, submit: 'https://www.goodfirms.co/get-listed', why: 'Agency and software directory with category rankings.' },
  { id: 'designrush', name: 'DesignRush', host: 'designrush.com', cat: 'directory', kinds: ['agency'], re: /designrush\.com\/agency\/profile\/([a-z0-9-]+)/i,
    link: 'unknown', ai: 'low', prio: 3, submit: 'https://www.designrush.com/agency/get-listed', why: 'Agency directory with "best agencies" lists.' },
  { id: 'google_business', name: 'Google Business Profile', host: 'google.com', cat: 'local', kinds: ['local'], re: /(google\.[a-z.]+\/maps\/place|g\.page|maps\.app\.goo\.gl)/i,
    link: 'website', ai: 'high', prio: 1, submit: 'https://business.google.com/', why: 'Maps and local results; only for a staffed office or a service area (online-only businesses are not eligible).' },
  { id: 'bing_places', name: 'Bing Places', host: 'bing.com', cat: 'local', kinds: ['local'], link: 'website', ai: 'medium', prio: 2, submit: 'https://www.bingplaces.com/', why: 'Bing Maps and Copilot; imports your Google profile in a few clicks.' },
  { id: 'apple_business', name: 'Apple Business', host: 'apple.com', cat: 'local', kinds: ['local'], link: 'website', ai: 'low', prio: 2, submit: 'https://business.apple.com/', why: 'Apple Maps and Siri.' },
  { id: 'facebook', name: 'Facebook page', host: 'facebook.com', cat: 'social', kinds: ['local'], re: /facebook\.com\/([a-z0-9.]+)\/?$/i, link: 'nofollow', ai: 'low', prio: 3, submit: 'https://www.facebook.com/pages/create', why: 'Local customers check it for hours and reviews.' },
  { id: 'yellowpages_uae', name: 'Yellow Pages UAE', host: 'yellowpages-uae.com', cat: 'directory', kinds: ['saas', 'agency', 'local', 'any'], countries: ['AE'], re: /yellowpages-uae\.com\/[^"'\s]+/i,
    link: 'unknown', ai: 'low', prio: 3, submit: 'https://www.yellowpages-uae.com/pages/list-your-business', why: 'Free UAE business listing with a link to your website.' },
  { id: 'dubai_chambers', name: 'Dubai Chambers commercial directory', host: 'dubaichambers.com', cat: 'chamber', kinds: ['saas', 'agency', 'local', 'any'], countries: ['AE'],
    link: 'unknown', ai: 'low', prio: 3, submit: 'https://www.dubaichambers.com/', why: 'For members: the chamber directory buyers and partners search.' },
  { id: 'appsource', name: 'Microsoft Marketplace (AppSource)', host: 'appsource.microsoft.com', cat: 'marketplace', kinds: ['saas'], integ: /microsoft dynamics|dynamics 365|business central|microsoft 365|azure/i,
    link: 'unknown', ai: 'medium', prio: 2, submit: 'https://partner.microsoft.com/', why: 'A "Contact me" listing has no technical requirements; Dynamics customers look for add-ons there.' },
  { id: 'zoho_marketplace', name: 'Zoho Marketplace', host: 'marketplace.zoho.com', cat: 'marketplace', kinds: ['saas'], integ: /\bzoho\b/i, link: 'unknown', ai: 'low', prio: 2, submit: 'https://marketplace.zoho.com/', why: 'Zoho Books / Invoice users find integrations there.' },
  { id: 'odoo_apps', name: 'Odoo Apps', host: 'apps.odoo.com', cat: 'marketplace', kinds: ['saas'], integ: /\bodoo\b/i, link: 'unknown', ai: 'low', prio: 2, submit: 'https://apps.odoo.com/', why: 'Odoo users install connectors from the app store.' },
  { id: 'sap_store', name: 'SAP Store', host: 'store.sap.com', cat: 'marketplace', kinds: ['saas'], integ: /\bsap\b/i, link: 'unknown', ai: 'low', prio: 3, submit: 'https://www.sap.com/partners.html', why: 'Through the SAP partner programme; for SAP integrations.' },
  { id: 'hubspot_marketplace', name: 'HubSpot App Marketplace', host: 'ecosystem.hubspot.com', cat: 'marketplace', kinds: ['saas'], integ: /\bhubspot\b/i, link: 'unknown', ai: 'low', prio: 3, submit: 'https://developers.hubspot.com/', why: 'Needs 3+ active installs; for a real HubSpot integration.' },
  { id: 'xero_apps', name: 'Xero App Store', host: 'apps.xero.com', cat: 'marketplace', kinds: ['saas'], integ: /\bxero\b/i, link: 'unknown', ai: 'low', prio: 3, submit: 'https://developer.xero.com/', why: 'For a Xero integration.' },
  { id: 'quickbooks_apps', name: 'QuickBooks App Store', host: 'apps.intuit.com', cat: 'marketplace', kinds: ['saas'], integ: /quickbooks/i, link: 'unknown', ai: 'low', prio: 3, submit: 'https://developer.intuit.com/', why: 'For a QuickBooks integration.' },
  // ---- AIR (2026-11-06, docs/ai-ranking-2026-11-05 DESIGN 2.F lever L09, package P6): the directories of B2B service firms that AI answers to
  // "which firm should I hire for X" draw on (R2 / R4: list- and directory-dominated recommendation answers). `air: true` = offered ONLY to a
  // website whose AI ranking is `on` (listingsFor's opts.air); every other website gets exactly the checklist it had. Clutch, GoodFirms and
  // DesignRush above already serve agencies; these add the rest of the set. Nothing is submitted for the client.
  { id: 'themanifest', name: 'The Manifest', host: 'themanifest.com', cat: 'reviews', kinds: ['agency'], air: true, re: /themanifest\.com\/company\/([a-z0-9-]+)/i,
    link: 'unknown', ai: 'medium', prio: 2, submit: 'https://themanifest.com/', why: 'A sister site of Clutch with shortlists of service firms by service and city; AI answers to "which firm should I hire" cite such lists.' },
  { id: 'sortlist', name: 'Sortlist', host: 'sortlist.com', cat: 'directory', kinds: ['agency'], air: true, re: /sortlist\.[a-z.]+\/agency\/([a-z0-9-]+)/i,
    link: 'unknown', ai: 'medium', prio: 2, submit: 'https://www.sortlist.com/', why: 'A marketplace where buyers brief and shortlist agencies and development firms; its agency pages are read by AI answers about providers.' },
  { id: 'ms_partner_dir', name: 'Microsoft partner directory', host: 'appsource.microsoft.com', cat: 'partner', kinds: ['agency', 'saas'], air: true, re: /appsource\.microsoft\.com\/[a-z-]+\/marketplace\/partner-dir\/[^"'\s]+/i, integ: /microsoft (solutions |gold |silver |certified |cloud )?partner|solutions partner|dynamics 365 partner|business central partner|partner center|microsoft partner network/i,
    link: 'unknown', ai: 'medium', prio: 1, submit: 'https://partner.microsoft.com/', why: 'For a Microsoft partner: the official directory buyers search for implementation partners; a listing needs a partner account and a published profile.' },
  { id: 'pasha', name: 'P@SHA member directory (Pakistan Software Houses Association)', host: 'pasha.org.pk', cat: 'industry', kinds: ['saas'], countries: ['PK'], air: true,
    link: 'unknown', ai: 'low', prio: 2, submit: 'https://www.pasha.org.pk/', why: 'For software firms in Pakistan: the industry association\'s member list, a trust signal buyers and AI answers read.' }];
const LISTING_HOSTS = LISTINGS.map(l => l.host);
// ---- B45 (launch gaps 2026-12-16, gap 10 "directory finder for any country and niche"): the curated directory data -----------------------------
// v5/data/listings.json (inlined by the build): real, well-known directories and business profile sites per country and per category, each with
// a one-line quality reason, whether the listing is free / freemium / a membership, what the profile link is known to be, and one line of steps.
// `listingsFor` adds them to the fixed list above by the site's country (and the other markets it asks AI questions in) and its category (read
// from the business type and topics). Nothing is submitted for anyone: a directory row is a to-do ("check and claim") for the website owner;
// pay-to-list-only directories are not in the data. Entries whose host the fixed list already carries are left out (no second row for one site).
const LISTING_DATA = {"reviewed":"2026-12-16","entries":[{"id":"dir_techbehemoths","name":"TechBehemoths","host":"techbehemoths.com","url":"https://techbehemoths.com/","countries":["*"],"categories":["software_it","marketing_agency"],"free":"free","link":"unknown","quality":3,"why":"A directory of IT, software and digital agencies with country and service pages that buyers and AI answers read.","steps":"Create a company profile, add your services, country and a short description.","profile":"techbehemoths\\.com/compan(y|ies)/[^/?#]+"},{"id":"dir_sourceforge","name":"SourceForge","host":"sourceforge.net","url":"https://sourceforge.net/software/vendors/","countries":["*"],"categories":["software_it"],"free":"unconfirmed","link":"nofollow","quality":3,"why":"A long-running software directory; vendor pages rank for product and alternative searches.","steps":"Open the vendor page, claim or add your product and complete the description.","profile":"sourceforge\\.net/(software/product|projects)/[^/?#]+"},{"id":"dir_gartner_peer","name":"Gartner Peer Insights","host":"gartner.com","url":"https://www.gartner.com/peer-insights/home","countries":["*"],"categories":["software_it"],"free":"free","link":"nofollow","quality":4,"why":"Buyers of business software read these reviews; AI answers cite Gartner pages for product comparisons.","steps":"Ask a vendor contact to register the product, then invite customers to review it.","profile":"gartner\\.com/reviews/(market/[^?#]+/)?vendor/[^/?#]+"},{"id":"dir_softwaresuggest","name":"SoftwareSuggest","host":"softwaresuggest.com","url":"https://www.softwaresuggest.com/","countries":["*"],"categories":["software_it"],"free":"free","link":"unknown","quality":2,"why":"A software directory with category pages, strongest for buyers in India and the Gulf.","steps":"Use the vendor sign-up and add your product with category and pricing."},{"id":"dir_financesonline","name":"FinancesOnline","host":"financesonline.com","url":"https://financesonline.com/","countries":["*"],"categories":["software_it"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A software review site that is often listed in \"best X software\" searches.","steps":"Contact the vendor team to get the product reviewed; listing is not guaranteed."},{"id":"dir_slashdot","name":"Slashdot software directory","host":"slashdot.org","url":"https://slashdot.org/software/","countries":["*"],"categories":["software_it"],"free":"free","link":"unknown","quality":2,"why":"Sister site of SourceForge with a business software directory.","steps":"Find your product, claim the page and complete the details.","profile":"slashdot\\.org/software/p/[^/?#]+"},{"id":"dir_clutch_services","name":"Clutch (business services)","host":"clutch.co","url":"https://clutch.co/get-listed","countries":["*"],"categories":["software_it","marketing_agency","professional_services"],"free":"free","link":"nofollow","quality":5,"why":"The review site buyers use to shortlist agencies and service firms; reviews are gathered by Clutch.","steps":"Create a free profile, add services and projects, and invite 3 to 5 clients for a verified review.","profile":"clutch\\.co/profile/[^/?#]+"},{"id":"dir_upcity","name":"UpCity","host":"upcity.com","url":"https://upcity.com/","countries":["US","CA"],"categories":["marketing_agency","software_it","professional_services"],"free":"freemium","link":"unknown","quality":3,"why":"A US directory of marketing and IT providers with a ranking built on reviews and activity.","steps":"Claim your company profile and complete it; paid tiers are optional.","profile":"upcity\\.com/profiles/[^/?#]+"},{"id":"dir_agencyspotter","name":"Agency Spotter","host":"agencyspotter.com","url":"https://www.agencyspotter.com/","countries":["US","CA","GB"],"categories":["marketing_agency"],"free":"free","link":"unknown","quality":2,"why":"A directory of marketing agencies used by brands to find a shortlist.","steps":"Create an agency profile with services, clients and work samples."},{"id":"dir_avvo","name":"Avvo","host":"avvo.com","url":"https://www.avvo.com/","countries":["US"],"categories":["professional_services"],"free":"free","link":"nofollow","quality":4,"why":"The main US directory of lawyers; a claimed profile appears for legal searches.","steps":"Claim your free lawyer profile and verify your licence.","profile":"avvo\\.com/attorneys/[^?#]+"},{"id":"dir_justia","name":"Justia lawyer directory","host":"justia.com","url":"https://www.justia.com/lawyers/","countries":["US"],"categories":["professional_services"],"free":"free","link":"nofollow","quality":3,"why":"A US legal directory that ranks for lawyer and practice searches.","steps":"Claim a free lawyer profile and add practice areas.","profile":"justia\\.com/(lawyer|firm)/[^/?#]+"},{"id":"dir_martindale","name":"Martindale-Hubbell","host":"martindale.com","url":"https://www.martindale.com/","countries":["US","CA","GB"],"categories":["professional_services"],"free":"free","link":"unknown","quality":3,"why":"An established directory of lawyers and law firms.","steps":"Claim the free profile and keep the details current.","profile":"martindale\\.com/(organization|attorney)/[^/?#]+"},{"id":"dir_legal500","name":"The Legal 500","host":"legal500.com","url":"https://www.legal500.com/","countries":["GB","US","AE","SG","AU","IN"],"categories":["professional_services"],"free":"unconfirmed","link":"unknown","quality":4,"why":"Editorial rankings of law firms: not a sign-up, but the submission process is free.","steps":"Submit your practice information in the yearly research window."},{"id":"dir_shopify_experts","name":"Shopify Experts directory","host":"shopify.com","url":"https://www.shopify.com/partners/directory","countries":["*"],"categories":["ecommerce","marketing_agency","software_it"],"free":"free","link":"unknown","quality":4,"why":"Shopify merchants hire from this directory; a listing needs a Shopify partner account and a profile.","steps":"Join the Shopify partner program, then create a partner profile.","needs":"shopify","profile":"shopify\\.com/partners/directory/partner/[^/?#]+"},{"id":"dir_bigcommerce_partners","name":"BigCommerce partner directory","host":"bigcommerce.com","url":"https://www.bigcommerce.com/partners/","countries":["*"],"categories":["ecommerce","marketing_agency","software_it"],"free":"free","link":"unknown","quality":3,"why":"The directory merchants use to find BigCommerce agencies and apps.","steps":"Apply to the partner program and complete the listing.","needs":"bigcommerce","profile":"bigcommerce\\.com/(partners|apps)/[^/?#]+"},{"id":"dir_woocommerce_marketplace","name":"WooCommerce Marketplace","host":"woocommerce.com","url":"https://woocommerce.com/products/","countries":["*"],"categories":["ecommerce","software_it"],"free":"free","link":"unknown","quality":3,"why":"The official store for WooCommerce extensions and a partner list for agencies.","steps":"Apply as a vendor or as a Woo Agency partner.","needs":"woocommerce|woo commerce","profile":"woocommerce\\.com/(products|vendor)/[^/?#]+"},{"id":"dir_healthgrades","name":"Healthgrades","host":"healthgrades.com","url":"https://www.healthgrades.com/","countries":["US"],"categories":["healthcare"],"free":"free","link":"nofollow","quality":4,"why":"A large US directory of doctors and hospitals; patients check it before booking.","steps":"Claim your provider profile and complete it.","profile":"healthgrades\\.com/(physician|dentist|group-directory)/[^?#]+"},{"id":"dir_zocdoc","name":"Zocdoc","host":"zocdoc.com","url":"https://www.zocdoc.com/","countries":["US"],"categories":["healthcare"],"free":"freemium","link":"unknown","quality":3,"why":"Patients book US appointments through it.","steps":"Request access as a provider; listing needs Zocdoc to accept the practice.","profile":"zocdoc\\.com/(doctor|practice)/[^/?#]+"},{"id":"dir_vitals","name":"Vitals","host":"vitals.com","url":"https://www.vitals.com/","countries":["US"],"categories":["healthcare"],"free":"free","link":"unknown","quality":2,"why":"A US doctor directory with reviews.","steps":"Claim your profile.","profile":"vitals\\.com/doctors/[^/?#]+"},{"id":"dir_ratemds","name":"RateMDs","host":"ratemds.com","url":"https://www.ratemds.com/","countries":["CA","US"],"categories":["healthcare"],"free":"free","link":"unknown","quality":3,"why":"A doctor review directory, widely used in Canada.","steps":"Claim your profile and add practice details.","profile":"ratemds\\.com/(doctor-ratings|clinic)/[^?#]+"},{"id":"dir_doctify","name":"Doctify","host":"doctify.com","url":"https://www.doctify.com/","countries":["GB","AE","SA","ES","PT"],"categories":["healthcare"],"free":"free","link":"unknown","quality":3,"why":"A review platform for clinics and specialists in the UK and the Gulf.","steps":"Register the practice and invite patients to review.","profile":"doctify\\.com/[a-z]{2}/(specialist|practice)/[^/?#]+"},{"id":"dir_practo","name":"Practo","host":"practo.com","url":"https://www.practo.com/","countries":["IN"],"categories":["healthcare"],"free":"freemium","link":"unknown","quality":4,"why":"The main appointment and doctor directory in India.","steps":"Register as a provider and verify your registration number.","profile":"practo\\.com/[^/?#]+/(doctor|clinic)/[^/?#]+"},{"id":"dir_doctoralia","name":"Doctoralia","host":"doctoralia.com","url":"https://www.doctoralia.com/","countries":["ES","MX","PL","IT","BR","CO","CL","AR"],"categories":["healthcare"],"free":"freemium","link":"unknown","quality":3,"why":"Doctor directory across Spain and Latin America.","steps":"Create a professional profile."},{"id":"dir_jameda","name":"jameda","host":"jameda.de","url":"https://www.jameda.de/","countries":["DE"],"categories":["healthcare"],"free":"freemium","link":"unknown","quality":4,"why":"The German doctor directory and review site.","steps":"Claim the free profile of the practice."},{"id":"dir_doctolib","name":"Doctolib","host":"doctolib.fr","url":"https://www.doctolib.fr/","countries":["FR","DE"],"categories":["healthcare"],"free":"freemium","link":"unknown","quality":4,"why":"Appointment booking and doctor directory in France and Germany.","steps":"Ask Doctolib to onboard the practice."},{"id":"dir_zorgkaart","name":"Zorgkaart Nederland","host":"zorgkaartnederland.nl","url":"https://www.zorgkaartnederland.nl/","countries":["NL"],"categories":["healthcare"],"free":"free","link":"unknown","quality":4,"why":"The Dutch review site for care providers.","steps":"Claim the provider page and complete it.","profile":"zorgkaartnederland\\.nl/zorginstelling/[^/?#]+"},{"id":"dir_whatclinic","name":"WhatClinic","host":"whatclinic.com","url":"https://www.whatclinic.com/","countries":["*"],"categories":["healthcare"],"free":"freemium","link":"unknown","quality":2,"why":"An international directory of private clinics.","steps":"Claim or add the clinic; paid options are not needed."},{"id":"dir_greatschools","name":"GreatSchools","host":"greatschools.org","url":"https://www.greatschools.org/","countries":["US"],"categories":["education"],"free":"free","link":"nofollow","quality":3,"why":"US school profiles parents read.","steps":"Claim the school profile with a school email.","profile":"greatschools\\.org/[^/?#]+/[^/?#]+/\\d+-[^/?#]+"},{"id":"dir_niche","name":"Niche","host":"niche.com","url":"https://www.niche.com/","countries":["US"],"categories":["education"],"free":"free","link":"unknown","quality":3,"why":"US school and college profiles with reviews.","steps":"Claim the school profile.","profile":"niche\\.com/(k12|colleges)/[^/?#]+"},{"id":"dir_shiksha","name":"Shiksha","host":"shiksha.com","url":"https://www.shiksha.com/","countries":["IN"],"categories":["education"],"free":"free","link":"unknown","quality":3,"why":"A large Indian directory of colleges and courses.","steps":"Register the institute through the partner form.","profile":"shiksha\\.com/(college|university)/[^/?#]+"},{"id":"dir_coursereport","name":"Course Report","host":"coursereport.com","url":"https://www.coursereport.com/","countries":["US","CA","GB","AU","SG"],"categories":["education"],"free":"free","link":"unknown","quality":3,"why":"The directory of coding bootcamps and training schools.","steps":"Create a school profile and invite alumni reviews.","profile":"coursereport\\.com/schools/[^/?#]+"},{"id":"dir_studyportals","name":"Studyportals","host":"studyportals.com","url":"https://studyportals.com/","countries":["*"],"categories":["education"],"free":"unconfirmed","link":"unknown","quality":3,"why":"Study abroad search sites; universities list programmes through partner accounts.","steps":"Contact Studyportals to publish your programmes."},{"id":"dir_tripadvisor","name":"Tripadvisor","host":"tripadvisor.com","url":"https://www.tripadvisor.com/Owners","countries":["*"],"categories":["hospitality"],"free":"free","link":"nofollow","quality":5,"why":"Travellers and AI answers read Tripadvisor for hotels, restaurants and tours; claiming the listing is free.","steps":"Search for the business, claim it as owner and add photos and hours.","profile":"tripadvisor\\.[a-z.]+/(Hotel|Restaurant|Attraction)_Review-"},{"id":"dir_yelp","name":"Yelp","host":"yelp.com","url":"https://biz.yelp.com/","countries":["US","CA","GB","AU"],"categories":["*"],"free":"free","link":"nofollow","quality":4,"why":"Local reviews; the free business page shows the website.","steps":"Claim the business page and complete the details.","profile":"yelp\\.[a-z.]+/biz/[^/?#]+"},{"id":"dir_opentable","name":"OpenTable","host":"opentable.com","url":"https://restaurant.opentable.com/","countries":["US","CA","GB","DE","AU","AE"],"categories":["hospitality"],"free":"freemium","link":"unknown","quality":3,"why":"Restaurant reservations and reviews.","steps":"Apply to list the restaurant.","profile":"opentable\\.[a-z.]+/r/[^/?#]+"},{"id":"dir_thefork","name":"TheFork","host":"thefork.com","url":"https://www.thefork.com/","countries":["FR","NL","GB","DE"],"categories":["hospitality"],"free":"freemium","link":"unknown","quality":3,"why":"Restaurant booking and reviews in Europe.","steps":"Request a restaurant listing.","profile":"thefork\\.[a-z.]+/(restaurant|restaurante|ristorante|restaurants?)/[^/?#]+"},{"id":"dir_foursquare","name":"Foursquare","host":"foursquare.com","url":"https://foursquare.com/add-place","countries":["*"],"categories":["hospitality","healthcare"],"free":"free","link":"unknown","quality":3,"why":"A places database that feeds many apps and AI assistants.","steps":"Add or claim the place with address, hours and website.","local":true,"profile":"foursquare\\.com/v/[^/?#]+"},{"id":"dir_houzz","name":"Houzz","host":"houzz.com","url":"https://www.houzz.com/pro","countries":["*"],"categories":["construction_real_estate"],"free":"unconfirmed","link":"nofollow","quality":4,"why":"Homeowners find builders, architects and designers here.","steps":"Create a professional profile with projects and photos.","profile":"houzz\\.[a-z.]+/pro/[^/?#]+"},{"id":"dir_buildzoom","name":"BuildZoom","host":"buildzoom.com","url":"https://www.buildzoom.com/","countries":["US"],"categories":["construction_real_estate"],"free":"free","link":"unknown","quality":3,"why":"US contractor directory built from licence records.","steps":"Claim the contractor profile.","profile":"buildzoom\\.com/contractor/[^/?#]+"},{"id":"dir_kompass","name":"Kompass","host":"kompass.com","url":"https://www.kompass.com/","countries":["*"],"categories":["manufacturing_b2b","professional_services","software_it"],"free":"freemium","link":"unknown","quality":4,"why":"A global B2B company directory with product and service categories.","steps":"Register the company and list products or services; the basic listing is free.","profile":"kompass\\.com/c/[^/?#]+"},{"id":"dir_europages","name":"Europages","host":"europages.com","url":"https://www.europages.com/","countries":["FR","DE","NL","GB","ES","IT","PL","BE","CH","AT"],"categories":["manufacturing_b2b","professional_services"],"free":"freemium","link":"unknown","quality":4,"why":"The European B2B directory.","steps":"Create a free company profile."},{"id":"dir_thomasnet","name":"Thomasnet","host":"thomasnet.com","url":"https://www.thomasnet.com/","countries":["US","CA"],"categories":["manufacturing_b2b"],"free":"freemium","link":"unknown","quality":4,"why":"The main North American industrial supplier directory.","steps":"Claim a basic company profile.","profile":"thomasnet\\.com/profile/[^/?#]+"},{"id":"dir_globalspec","name":"GlobalSpec","host":"globalspec.com","url":"https://www.globalspec.com/","countries":["US","CA","GB"],"categories":["manufacturing_b2b"],"free":"freemium","link":"unknown","quality":3,"why":"Engineering and industrial product search.","steps":"Register as a supplier."},{"id":"dir_indiamart","name":"IndiaMART","host":"indiamart.com","url":"https://seller.indiamart.com/","countries":["IN"],"categories":["manufacturing_b2b","ecommerce"],"free":"freemium","link":"unknown","quality":4,"why":"The largest Indian B2B marketplace.","steps":"Register as a seller with the basic free listing."},{"id":"dir_tradeindia","name":"TradeIndia","host":"tradeindia.com","url":"https://www.tradeindia.com/","countries":["IN"],"categories":["manufacturing_b2b"],"free":"freemium","link":"unknown","quality":3,"why":"An Indian B2B marketplace and directory.","steps":"Register the company profile."},{"id":"dir_brownbook","name":"Brownbook","host":"brownbook.net","url":"https://www.brownbook.net/","countries":["*"],"categories":["hospitality","healthcare","construction_real_estate"],"free":"free","link":"unknown","quality":2,"why":"A free global business directory strong in the Middle East, Africa and Asia.","steps":"Add the business with address, phone and website.","local":true,"profile":"brownbook\\.net/business/[^/?#]+"},{"id":"dir_hotfrog","name":"Hotfrog","host":"hotfrog.com","url":"https://www.hotfrog.com/","countries":["US"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_gb","name":"Hotfrog (GB)","host":"hotfrog.co.uk","url":"https://www.hotfrog.co.uk/","countries":["GB"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_au","name":"Hotfrog (AU)","host":"hotfrog.com.au","url":"https://www.hotfrog.com.au/","countries":["AU"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_ca","name":"Hotfrog (CA)","host":"hotfrog.ca","url":"https://www.hotfrog.ca/","countries":["CA"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_sg","name":"Hotfrog (SG)","host":"hotfrog.sg","url":"https://www.hotfrog.sg/","countries":["SG"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_my","name":"Hotfrog (MY)","host":"hotfrog.com.my","url":"https://www.hotfrog.com.my/","countries":["MY"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_za","name":"Hotfrog (ZA)","host":"hotfrog.co.za","url":"https://www.hotfrog.co.za/","countries":["ZA"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_in","name":"Hotfrog (IN)","host":"hotfrog.in","url":"https://www.hotfrog.in/","countries":["IN"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_nl","name":"Hotfrog (NL)","host":"hotfrog.nl","url":"https://www.hotfrog.nl/","countries":["NL"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_fr","name":"Hotfrog (FR)","host":"hotfrog.fr","url":"https://www.hotfrog.fr/","countries":["FR"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_hotfrog_de","name":"Hotfrog (DE)","host":"hotfrog.de","url":"https://www.hotfrog.de/","countries":["DE"],"categories":["*"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A free business directory with local sites in many countries.","steps":"Add the business listing for your country site.","profile":"hotfrog\\.[a-z.]+/company/[^/?#]+"},{"id":"dir_cylex","name":"Cylex","host":"cylex.us.com","url":"https://www.cylex.us.com/","countries":["US"],"categories":["*"],"free":"free","link":"unknown","quality":2,"why":"A free international business directory.","steps":"Add the business on the country site."},{"id":"dir_trustpilot_biz","name":"Trustpilot","host":"trustpilot.com","url":"https://business.trustpilot.com/","countries":["*"],"categories":["ecommerce","software_it","professional_services","hospitality"],"free":"free","link":"nofollow","quality":4,"why":"Reviews that buyers and AI answers read; the profile exists once someone reviews you.","steps":"Claim the profile, add your website and invite customers.","profile":"trustpilot\\.com/review/[^/?#]+"},{"id":"dir_abudhabi_chamber","name":"Abu Dhabi Chamber of Commerce","host":"abudhabichamber.ae","url":"https://www.abudhabichamber.ae/","countries":["AE"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The chamber of Abu Dhabi: members appear in its business directory. Only for businesses licensed in Abu Dhabi.","steps":"Join as a member and complete the directory entry.","cities":["abu dhabi","abudhabi","al ain","al dhafra","musaffah","mussafah"]},{"id":"dir_sharjah_chamber","name":"Sharjah Chamber of Commerce and Industry","host":"scci.gov.ae","url":"https://www.scci.gov.ae/","countries":["AE"],"categories":["*"],"free":"membership","link":"unknown","quality":2,"why":"The chamber of Sharjah: a members directory. Only for businesses licensed in Sharjah.","steps":"Join the chamber and complete the listing.","cities":["sharjah","khor fakkan","khorfakkan","kalba","dibba al hisn","al dhaid"]},{"id":"dir_saudi_chambers","name":"Council of Saudi Chambers","host":"csc.org.sa","url":"https://www.csc.org.sa/","countries":["SA"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The national body of the Saudi chambers.","steps":"Check membership through your chamber."},{"id":"dir_qatar_chamber","name":"Qatar Chamber","host":"qatarchamber.com","url":"https://www.qatarchamber.com/","countries":["QA"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Qatar chamber of commerce and its member directory.","steps":"Join the chamber and complete the entry."},{"id":"dir_kuwait_chamber","name":"Kuwait Chamber of Commerce and Industry","host":"kuwaitchamber.org.kw","url":"https://www.kuwaitchamber.org.kw/","countries":["KW"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Kuwait chamber of commerce member directory.","steps":"Join the chamber and complete the entry."},{"id":"dir_oman_chamber","name":"Oman Chamber of Commerce and Industry","host":"chamberoman.om","url":"https://www.chamberoman.om/","countries":["OM"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Oman chamber of commerce member directory.","steps":"Join the chamber and complete the entry."},{"id":"dir_egypt_chambers","name":"Federation of Egyptian Chambers of Commerce","host":"fedcoc.org.eg","url":"https://www.fedcoc.org.eg/","countries":["EG"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The national federation of Egyptian chambers.","steps":"Check membership through your chamber."},{"id":"dir_yellowpages_eg","name":"Yellow Pages Egypt","host":"yellowpages.com.eg","url":"https://www.yellowpages.com.eg/","countries":["EG"],"categories":["*"],"free":"freemium","link":"unknown","quality":2,"why":"An Egyptian business directory.","steps":"Add the business listing."},{"id":"dir_itida","name":"ITIDA","host":"itida.gov.eg","url":"https://itida.gov.eg/","countries":["EG"],"categories":["software_it"],"free":"free","link":"unknown","quality":3,"why":"The Egyptian IT industry development agency; registered IT companies appear in its programmes.","steps":"Check eligibility for the IT company registration."},{"id":"dir_kcci","name":"Karachi Chamber of Commerce and Industry","host":"kcci.com.pk","url":"https://www.kcci.com.pk/","countries":["PK"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Karachi chamber member directory. Only for businesses licensed in Karachi.","steps":"Join the chamber.","cities":["karachi"]},{"id":"dir_daraz_seller","name":"Daraz seller center","host":"daraz.pk","url":"https://sellercenter.daraz.pk/","countries":["PK","BD","LK","NP"],"categories":["ecommerce"],"free":"free","link":"unknown","quality":3,"why":"The main marketplace in Pakistan and South Asia.","steps":"Register as a seller.","profile":"daraz\\.(pk|com\\.bd|lk|com\\.np)/shop/[^/?#]+"},{"id":"dir_nasscom","name":"NASSCOM","host":"nasscom.in","url":"https://nasscom.in/","countries":["IN"],"categories":["software_it"],"free":"membership","link":"unknown","quality":4,"why":"The Indian IT industry body; members are listed and used in buyer research.","steps":"Apply for membership."},{"id":"dir_justdial","name":"JustDial","host":"justdial.com","url":"https://www.justdial.com/","countries":["IN"],"categories":["*"],"free":"freemium","link":"unknown","quality":4,"why":"The main local directory in India.","steps":"Add the business free; ignore paid promotions."},{"id":"dir_sulekha","name":"Sulekha","host":"sulekha.com","url":"https://www.sulekha.com/","countries":["IN"],"categories":["*"],"free":"freemium","link":"unknown","quality":2,"why":"An Indian services directory.","steps":"Register the business."},{"id":"dir_lagos_chamber","name":"Lagos Chamber of Commerce and Industry","host":"lagoschamber.com","url":"https://lagoschamber.com/","countries":["NG"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Lagos chamber of commerce member directory.","steps":"Join the chamber."},{"id":"dir_kenya_chamber","name":"Kenya National Chamber of Commerce and Industry","host":"kenyachamber.or.ke","url":"https://kenyachamber.or.ke/","countries":["KE"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Kenyan chamber of commerce.","steps":"Join the chamber."},{"id":"dir_kam","name":"Kenya Association of Manufacturers","host":"kam.co.ke","url":"https://kam.co.ke/","countries":["KE"],"categories":["manufacturing_b2b"],"free":"membership","link":"unknown","quality":3,"why":"The manufacturers body; members are listed.","steps":"Apply for membership."},{"id":"dir_yellosa","name":"Yellow Pages South Africa","host":"yellosa.co.za","url":"https://www.yellosa.co.za/","countries":["ZA"],"categories":["*"],"free":"freemium","link":"unknown","quality":3,"why":"The national South African directory.","steps":"Add the business free."},{"id":"dir_brabys","name":"Brabys","host":"brabys.com","url":"https://www.brabys.com/","countries":["ZA"],"categories":["*"],"free":"free","link":"unknown","quality":2,"why":"A South African business directory.","steps":"Add the business free."},{"id":"dir_yell","name":"Yell","host":"yell.com","url":"https://www.yell.com/","countries":["GB"],"categories":["*"],"free":"free","link":"nofollow","quality":4,"why":"The main UK business directory; the free listing shows the website.","steps":"Claim the free listing.","profile":"yell\\.com/biz/[^/?#]+"},{"id":"dir_thomsonlocal","name":"Thomson Local","host":"thomsonlocal.com","url":"https://www.thomsonlocal.com/","countries":["GB"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"A UK local directory.","steps":"Add the free listing."},{"id":"dir_freeindex","name":"FreeIndex","host":"freeindex.co.uk","url":"https://www.freeindex.co.uk/","countries":["GB"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"A free UK business directory with reviews.","steps":"Add the business and ask clients for reviews.","profile":"freeindex\\.co\\.uk/profile\\("},{"id":"dir_british_chambers","name":"British Chambers of Commerce","host":"britishchambers.org.uk","url":"https://www.britishchambers.org.uk/","countries":["GB"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The national network of UK chambers.","steps":"Join your local chamber."},{"id":"dir_techuk","name":"techUK","host":"techuk.org","url":"https://www.techuk.org/","countries":["GB"],"categories":["software_it"],"free":"membership","link":"unknown","quality":3,"why":"The UK technology trade body with a member directory.","steps":"Apply for membership."},{"id":"dir_bbb","name":"Better Business Bureau","host":"bbb.org","url":"https://www.bbb.org/","countries":["US","CA"],"categories":["*"],"free":"free","link":"nofollow","quality":4,"why":"A basic business profile is free; accreditation is paid and not needed.","steps":"Claim the free business profile.","profile":"bbb\\.org/[a-z]{2}/[^?#]+/profile/[^?#]+"},{"id":"dir_manta","name":"Manta","host":"manta.com","url":"https://www.manta.com/","countries":["US"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"A US small business directory.","steps":"Claim the free listing.","profile":"manta\\.com/c/[^/?#]+"},{"id":"dir_yellowpages_us","name":"Yellow Pages","host":"yellowpages.com","url":"https://www.yellowpages.com/","countries":["US"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"The US business directory.","steps":"Claim the free listing.","profile":"yellowpages\\.com/[^?#]+/mip/[^/?#]+"},{"id":"dir_merchantcircle","name":"MerchantCircle","host":"merchantcircle.com","url":"https://www.merchantcircle.com/","countries":["US"],"categories":["*"],"free":"free","link":"unknown","quality":2,"why":"A US local business directory.","steps":"Claim the free listing."},{"id":"dir_alignable","name":"Alignable","host":"alignable.com","url":"https://www.alignable.com/","countries":["US","CA"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"A network of small businesses; recommendations from neighbours help local trust.","steps":"Create a business profile."},{"id":"dir_nextdoor_biz","name":"Nextdoor Business","host":"nextdoor.com","url":"https://business.nextdoor.com/","countries":["US","CA","GB","AU","DE","FR","NL"],"categories":["hospitality","construction_real_estate","healthcare","professional_services"],"free":"free","link":"unknown","quality":3,"why":"A free business page that neighbours recommend.","steps":"Create a business page.","profile":"nextdoor\\.com/pages/[^/?#]+"},{"id":"dir_yellowpages_ca","name":"YellowPages.ca","host":"yellowpages.ca","url":"https://www.yellowpages.ca/","countries":["CA"],"categories":["*"],"free":"free","link":"unknown","quality":4,"why":"The main Canadian directory.","steps":"Claim the free listing.","profile":"yellowpages\\.ca/bus/[^?#]+"},{"id":"dir_canada411","name":"Canada411","host":"canada411.ca","url":"https://www.canada411.ca/","countries":["CA"],"categories":["*"],"free":"free","link":"unknown","quality":2,"why":"The Canadian business and people directory.","steps":"Add the business listing."},{"id":"dir_yellowpages_au","name":"Yellow Pages Australia","host":"yellowpages.com.au","url":"https://www.yellowpages.com.au/","countries":["AU"],"categories":["*"],"free":"free","link":"unknown","quality":4,"why":"The main Australian directory.","steps":"Claim the free listing."},{"id":"dir_truelocal","name":"True Local","host":"truelocal.com.au","url":"https://www.truelocal.com.au/","countries":["AU"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"An Australian local directory with reviews.","steps":"Add the business.","profile":"truelocal\\.com\\.au/business/[^/?#]+"},{"id":"dir_localsearch","name":"Localsearch","host":"localsearch.com.au","url":"https://www.localsearch.com.au/","countries":["AU"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"An Australian local business directory.","steps":"Claim the free listing.","profile":"localsearch\\.com\\.au/profile/[^?#]+"},{"id":"dir_startlocal","name":"Start Local","host":"startlocal.com.au","url":"https://www.startlocal.com.au/","countries":["AU"],"categories":["*"],"free":"free","link":"unknown","quality":2,"why":"A free Australian directory.","steps":"Add the business."},{"id":"dir_wordofmouth","name":"Word of Mouth","host":"wordofmouth.com.au","url":"https://www.wordofmouth.com.au/","countries":["AU"],"categories":["hospitality","healthcare"],"free":"free","link":"unknown","quality":2,"why":"An Australian directory for restaurants and local services.","steps":"Add or claim the business."},{"id":"dir_productreview_au","name":"ProductReview","host":"productreview.com.au","url":"https://www.productreview.com.au/","countries":["AU"],"categories":["ecommerce","software_it"],"free":"unconfirmed","link":"unknown","quality":3,"why":"Product and service reviews in Australia.","steps":"Claim the business page.","profile":"productreview\\.com\\.au/listings/[^/?#]+"},{"id":"dir_gelbeseiten","name":"Gelbe Seiten","host":"gelbeseiten.de","url":"https://www.gelbeseiten.de/","countries":["DE"],"categories":["*"],"free":"freemium","link":"unknown","quality":4,"why":"The German yellow pages; a basic entry is free.","steps":"Claim the basic entry.","profile":"gelbeseiten\\.de/gsbiz/[^/?#]+"},{"id":"dir_dasoertliche","name":"Das Oertliche","host":"dasoertliche.de","url":"https://www.dasoertliche.de/","countries":["DE"],"categories":["*"],"free":"freemium","link":"unknown","quality":4,"why":"The German local directory.","steps":"Claim the basic entry."},{"id":"dir_11880","name":"11880","host":"11880.com","url":"https://www.11880.com/","countries":["DE"],"categories":["*"],"free":"freemium","link":"unknown","quality":2,"why":"A German business directory.","steps":"Claim the basic entry."},{"id":"dir_wlw","name":"wlw (Wer liefert was)","host":"wlw.de","url":"https://www.wlw.de/","countries":["DE","AT","CH"],"categories":["manufacturing_b2b"],"free":"freemium","link":"unknown","quality":4,"why":"The leading German B2B supplier search.","steps":"Create a free company profile.","profile":"wlw\\.de/[a-z]{2}/firma/[^/?#]+"},{"id":"dir_provenexpert","name":"ProvenExpert","host":"provenexpert.com","url":"https://www.provenexpert.com/","countries":["DE","AT","CH","FR","NL","GB"],"categories":["professional_services","software_it","marketing_agency","healthcare"],"free":"freemium","link":"unknown","quality":3,"why":"A review platform used by service firms in the DACH region.","steps":"Create a profile and collect reviews."},{"id":"dir_pagesjaunes","name":"PagesJaunes","host":"pagesjaunes.fr","url":"https://www.pagesjaunes.fr/","countries":["FR"],"categories":["*"],"free":"freemium","link":"unknown","quality":4,"why":"The French yellow pages; a basic entry is free.","steps":"Claim the free entry.","profile":"pagesjaunes\\.fr/pros/[^/?#]+"},{"id":"dir_goudengids","name":"Gouden Gids","host":"goudengids.nl","url":"https://www.goudengids.nl/","countries":["NL"],"categories":["*"],"free":"freemium","link":"unknown","quality":4,"why":"The Dutch yellow pages.","steps":"Claim the basic entry."},{"id":"dir_telefoonboek","name":"Telefoonboek","host":"telefoonboek.nl","url":"https://www.telefoonboek.nl/","countries":["NL"],"categories":["*"],"free":"free","link":"unknown","quality":2,"why":"A Dutch business directory.","steps":"Add the business."},{"id":"dir_trustoo","name":"Trustoo","host":"trustoo.nl","url":"https://www.trustoo.nl/","countries":["NL"],"categories":["professional_services","healthcare","construction_real_estate","ecommerce"],"free":"unconfirmed","link":"unknown","quality":2,"why":"A Dutch review site.","steps":"Claim the business profile."},{"id":"dir_yellowpages_sg","name":"Yellow Pages Singapore","host":"yellowpages.com.sg","url":"https://www.yellowpages.com.sg/","countries":["SG"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"The national directory of Singapore.","steps":"Claim the free listing."},{"id":"dir_sbf","name":"Singapore Business Federation","host":"sbf.org.sg","url":"https://www.sbf.org.sg/","countries":["SG"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The national chamber of Singapore; members are listed.","steps":"Join as a member."},{"id":"dir_yellowpages_my","name":"Yellow Pages Malaysia","host":"yellowpages.my","url":"https://www.yellowpages.my/","countries":["MY"],"categories":["*"],"free":"free","link":"unknown","quality":3,"why":"The Malaysian business directory.","steps":"Claim the free listing."},{"id":"dir_pikom","name":"PIKOM","host":"pikom.org.my","url":"https://www.pikom.org.my/","countries":["MY"],"categories":["software_it"],"free":"membership","link":"unknown","quality":3,"why":"The Malaysian ICT industry association.","steps":"Apply for membership."},{"id":"dir_saudiyellowpages","name":"Saudi Yellow Pages","host":"saudiyellowpages.com","url":"https://www.saudiyellowpages.com/","countries":["SA"],"categories":["*"],"free":"freemium","link":"unknown","quality":2,"why":"A Saudi business directory.","steps":"Add the business listing."},{"id":"dir_riyadh_chamber","name":"Riyadh Chamber","host":"riyadhchamber.org.sa","url":"https://www.riyadhchamber.org.sa/","countries":["SA"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Riyadh chamber of commerce member directory. Only for businesses licensed in Riyadh.","steps":"Join the chamber and complete the entry.","cities":["riyadh"]},{"id":"dir_bahrain_chamber","name":"Bahrain Chamber of Commerce and Industry","host":"bahrainchamber.bh","url":"https://www.bahrainchamber.bh/","countries":["BH"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Bahrain chamber of commerce member directory.","steps":"Join the chamber and complete the entry."},{"id":"dir_yellowpages_qa","name":"Yellow Pages Qatar","host":"yellowpages.qa","url":"https://yellowpages.qa/","countries":["QA"],"categories":["*"],"free":"freemium","link":"unknown","quality":2,"why":"A Qatari business directory.","steps":"Add the business listing."},{"id":"dir_zillow_agents","name":"Zillow agent profiles","host":"zillow.com","url":"https://www.zillow.com/","countries":["US"],"categories":["construction_real_estate"],"free":"free","link":"nofollow","quality":3,"why":"US real estate agent profiles.","steps":"Create or claim an agent profile from your Zillow account.","profile":"zillow\\.com/profile/[^/?#]+"},{"id":"dir_jumia_seller","name":"Sell on Jumia","host":"jumia.com.ng","url":"https://www.jumia.com.ng/","countries":["NG","KE","EG"],"categories":["ecommerce"],"free":"free","link":"unknown","quality":3,"why":"The main marketplace in West and East Africa.","steps":"Use the \"Sell on Jumia\" link and register as a seller."},{"id":"dir_pseb","name":"Pakistan Software Export Board","host":"techdestination.com","url":"https://techdestination.com/pseb/member-directory/","countries":["PK"],"categories":["software_it"],"free":"fee","link":"unknown","quality":4,"why":"The directory of PSEB-registered IT companies (Pakistan Software Export Board); buyers and partners check it. Registration with PSEB has a yearly fee.","steps":"Search the member directory for your company; if you are not there, register your company with PSEB (a fee applies) and add your website to the profile."},{"id":"dir_lcci","name":"Lahore Chamber of Commerce and Industry","host":"lcci.com.pk","url":"https://lcci.com.pk/","countries":["PK"],"categories":["*"],"free":"membership","link":"unknown","quality":3,"why":"The Lahore chamber member directory. Only for businesses licensed in Lahore.","steps":"Join the chamber.","cities":["lahore"]}]};
const DIR_CATS = {
  software_it: /software|saas|\bapps?\b|\bit services|\bit (company|consult)|cloud|\berp\b|\bcrm\b|\bai\b|automation|cyber|\bapi\b|digital transformation|web development|managed services|dynamics|odoo|\bsap\b|e-?invoic|data (platform|analytics)/i,
  marketing_agency: /marketing|\bseo\b|advertis|branding|design (studio|agency)|digital agency|social media|\bpr (agency|firm)|creative agency|content agency/i,
  professional_services: /legal|\blaw\b|lawyer|attorney|\btax\b|\bvat\b|accounting|accountant|audit|consult|advisory|recruit|immigration|notary|insurance broker|\bhr\b/i,
  ecommerce: /e-?commerce|online (store|shop)|shopify|woocommerce|marketplace|webshop|dropship|retail/i,
  healthcare: /clinic|dental|dentist|doctor|medical|health|hospital|therap|pharma|wellness|physio|dermat/i,
  education: /school|universit|college|course|training|academy|tutor|education|learning|bootcamp/i,
  hospitality: /restaurant|cafe|hotel|resort|travel|\btours?\b|catering|hospitality|bakery|\bspa\b|\bgym\b/i,
  construction_real_estate: /construction|contractor|real estate|property|builder|architect|interior|renovat|plumb|electric|roofing|landscap/i,
  manufacturing_b2b: /manufactur|factory|industrial|supplier|wholesale|machinery|fabricat|packaging|\bexporter|\bimporter|b2b supply/i };
function listingCategories(text) { const t = String(text || ''); return Object.keys(DIR_CATS).filter(k => DIR_CATS[k].test(t)); }
// iso: the site's country; markets: ISO codes of the other markets it works in (optional); text: business type + topics; cap: most rows added
// o (B45 review, 2026-12-16): { site_text: the site's own pages (a platform partner directory needs the platform named, B-1), city: the
// business profile's city + region (a city chamber only for a business in that city, none when the city is unknown, B-2), kinds: siteKind() }
const dirNorm = (t) => ' ' + String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
function dirCityOk(d, city) { if (!Array.isArray(d.cities) || !d.cities.length) return true; const c = dirNorm(city); if (c.trim() === '') return false;
  return d.cities.some(x => c.includes(dirNorm(x))); }
function directoryListings(iso, markets, text, cap, o) {
  const home = String(iso || '').toUpperCase(); const mk = (markets || []).map(x => String(x || '').toUpperCase()).filter(x => x && x !== home);
  const opt = o || {}; const cats = listingCategories(text); const taken = new Set(LISTINGS.map(l => String(l.host || '').toLowerCase()));
  const local = (Array.isArray(opt.kinds) ? opt.kinds : [opt.kinds]).includes('local'); const named = String(text || '') + ' ' + String(opt.site_text || '');
  const scored = [];
  for (const d of (LISTING_DATA.entries || [])) {
    if (!d || !d.id || !d.host || taken.has(String(d.host).toLowerCase())) continue;
    const anyCountry = (d.countries || []).includes('*'); const where = anyCountry ? 1 : (d.countries || []).includes(home) ? 4 : (d.countries || []).some(c => mk.includes(c)) ? 2 : 0;
    if (!where) continue;
    const anyCat = (d.categories || []).includes('*'); const hit = !anyCat && ((d.categories || []).some(c => cats.includes(c)) || (d.local === true && local));
    if (anyCountry && anyCat) continue;   // B-1: a row for every country and every category reaches every business (Tripadvisor for an ERP firm): never
    if (!anyCat && !hit) continue;
    if (d.needs && !new RegExp(d.needs, 'i').test(named)) continue;   // B-1: Shopify Experts / BigCommerce / WooCommerce only when the site names that platform
    if (!dirCityOk(d, opt.city)) continue;   // B-2: a city chamber (Abu Dhabi, Sharjah, Karachi, Lahore, Riyadh) only for a business in that city
    const q = Math.max(1, Math.min(5, Number(d.quality) || 1));
    scored.push({ d, score: where * 10 + (hit ? 6 : 1) + q * 2 });
  }
  scored.sort((a, b) => b.score - a.score || String(a.d.id).localeCompare(String(b.d.id)));
  const freeNote = { free: 'Free listing.', freemium: 'A basic listing is free; paid upgrades are not needed.', membership: 'Comes with membership: check the cost before you join.',
    fee: 'Registration has a fee: check the cost before you apply.', unconfirmed: 'We could not confirm a free listing: check the cost before you sign up.' };
  return scored.slice(0, cap == null ? 14 : cap).map(({ d }) => ({ id: d.id, name: d.name, host: d.host, cat: d.free === 'membership' || d.free === 'fee' ? 'chamber' : 'directory', kinds: ['saas', 'agency', 'local', 'any'], countries: [], link: d.link || 'unknown',
    ai: Number(d.quality) >= 4 ? 'medium' : 'low', prio: Number(d.quality) >= 5 ? 1 : Number(d.quality) >= 4 ? 2 : 3, submit: d.url, steps: d.steps || '', free: d.free || '', quality: Number(d.quality) || 1, directory: true,
    profile_re: d.profile ? new RegExp(d.profile, 'i') : null,   // B-7: the profile address pattern; without it a link from the host is a "check by hand", never "listed"
    why: String(d.why || '').replace(/[.]?$/, '.') + ' ' + (freeNote[d.free] || '') }));
}
// which entries apply to a site: its kind (from the business type and topics), country, topics, and the integrations its own pages name
// opts.air (AIR P6): true only for a website whose AI ranking is `on`; without it the entries marked `air` are never offered (today's checklist)
function listingsFor(kinds, iso, topicText, siteText, opts) {
  const K = Array.isArray(kinds) ? kinds : [kinds]; const air = !!(opts && opts.air === true);
  return LISTINGS.filter(l => (!l.air || air) && (K.some(k => l.kinds.includes(k)) || (l.kinds.includes('any') && !K.includes('local') && l.cat !== 'local')) && (!l.countries || !l.countries.length || l.countries.includes(String(iso || '').toUpperCase()))
    && (!l.topics || l.topics.test(topicText || '')) && (!l.integ || l.integ.test(siteText || '')))
    .concat(directoryListings(iso, opts && opts.markets, topicText, opts && opts.dir_cap, { site_text: siteText, city: opts && opts.city, kinds: K }));   // B45: the curated directories of the site's country and category
}
// What a fetched listing page is allowed to claim (P34-2, live 2026-10-12): three listings came back "listed" when they were not —
// SaaSHub and the UAE Ministry of Finance list because the brand "Tech&" matched the plain word "tech" (neither page contains
// "techand"), AlternativeTo because a 403 bot wall was read as a profile found by search. A listing is claimed only on hard evidence:
// a link to our host (linked), or the page naming us distinctively (listed; OK.namesUs decides what counts as a name). A blocked or
// challenged page claims nothing — "unknown", never "listed" and never "missing" — and the caller keeps the last definite answer.
// o: { blocked, status, links_us, rel, named, as_list, guessed, gone, url }
function listingClaim(o) {
  const x = o || {}; const where = x.as_list ? 'list' : 'profile';
  if (x.blocked) return { status: 'unknown', evidence: 'the platform blocked this check' + (x.status ? ' (HTTP ' + x.status + ')' : '') + ': nothing can be read from it' };
  if (x.links_us) return { status: 'linked', evidence: 'the ' + where + ' links to you' };
  if (x.named) return { status: 'listed', evidence: 'the ' + where + ' names you ("' + String(x.named).slice(0, 40) + '") without a link' };
  if (x.gone) return x.guessed ? { status: 'missing', evidence: 'no profile at ' + String(x.url || '') } : { status: 'unknown', evidence: 'the page we found is gone: check the platform' };
  if (x.as_list) return { status: 'missing', evidence: 'the list does not name you' };
  return { status: 'unknown', evidence: 'the page at ' + String(x.url || '') + ' does not name you: it may belong to another product, or your profile may use a different name' };
}
function siteKind(businessType, topicText, opts) {   // the checklists that apply: a consultancy that also sells software gets both
  const t = String(businessType || '') + ' ' + String(topicText || '');
  // AIR P6 (opts.air, on websites only): a firm that builds or implements software FOR clients is a service firm and a software seller, so it gets
  // both checklists (the service-firm directories are where AI answers about providers look); every other website is judged as before.
  // FX-C RC-8: only when its words name software work too. A tax, VAT, HR, payroll, accounting, audit, legal or management consultancy is a
  // professional-services firm: the agency checklist only (no software marketplace), unless its own business type names software.
  const AIR_SOFT = /software|\bapps?\b|\bsaas\b|\berp\b|\bcrm\b|platform|(system|systems|software|it|api|crm|erp|data) integrat|(app|web|software|product|mobile) development|development (company|firm|agency|partner)|automation|it services|dynamics 365|salesforce|\bodoo\b|\bsap\b/i;
  const AIR_PRO = /\b(tax|vat|hr|human resources?|payroll|accounting|accountants?|bookkeeping|audit|auditing|legal|law|management consult\w*|recruit\w*|immigration)\b/i;
  if (opts && opts.air === true && !/restaurant|cafe|clinic|dental|salon|store|shop|hotel|gym|plumb|electric|lawyer|law firm|real estate|local ?business|medical|spa|bakery/i.test(t)
    && /software (development|house|company|agency|firm)|custom software|development (company|firm|agency|partner)|app development|web development|it services|implementation (partner|services)|systems? integrat|consultanc|consulting|outsourc|dedicated (team|developers)/i.test(t)
    && AIR_SOFT.test(t) && (!AIR_PRO.test(String(businessType || '')) || AIR_SOFT.test(String(businessType || '')))) return ['agency', 'saas'];
  if (/restaurant|cafe|clinic|dental|salon|store|shop|hotel|gym|plumb|electric|lawyer|law firm|real estate|local ?business|medical|spa|bakery/i.test(t)) return ['local'];
  const agency = /agency|consult|marketing services|design studio|development services|professional ?service|accounting firm|audit firm/i.test(t);
  const software = /software|saas|platform|\bapp\b|cloud|e-?invoic|\berp\b|automation|\bapi\b/i.test(t);
  return agency && software ? ['agency', 'saas'] : agency ? ['agency'] : ['saas'];
}

// ---- change test (G12, 2026-10-13, system review FIX_PLAN.md; CRITERIA_technical_tracking_reporting_ai_links.md 3.4) ----
// "We changed the page and clicks went up" is not a result: seasonality and Google's own updates move every page on a site at once
// (P1: CausalImpact, Brodersen et al. 2015 - measuring a change needs a control or a counterfactual; P2: even the most reliable test
// type SearchPilot publishes wins only about 2 times in 3). The Link Builder already measured a won link against a control group of
// the site's OTHER pages over the same weeks; this kit is that same comparison, lifted out so a PAGE CHANGE can be read the same way.
// The verdicts are graded and deliberately weak: "likely helped" / "possibly helped" / "no clear effect yet" / "too early to tell" /
// "can't tell". Nothing here ever says a change CAUSED anything - a control group narrows the alternatives, it does not prove a cause.
const CT = (() => {
  const LABELS = { likely_helped: 'Likely helped', possibly_helped: 'Possibly helped', no_effect_yet: 'No clear effect yet', too_early: 'Too early to tell', cant_tell: 'Can\'t tell' };
  const MIN_WEEKS = 6;          // a change read before 6 weeks says "too early": Google needs weeks to settle (P2: ~10 weeks per position for a link)
  const MIN_OTHERS = 3;         // fewer than 3 other pages to compare with = no usable control group, so the verdict can only be "possibly"
  const r1 = (n) => Math.round(10 * n) / 10;
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
  const S = (v) => String(v == null ? '' : v);
  const NOTES = {
    link: { early: 'read at 6, 10 and 16 weeks after the link went live', no_data: 'the page had no search impressions before or after the link' },
    page: { early: 'read at 6, 10 and 16 weeks after the change', no_data: 'the page had no search impressions before or after the change' },
  };
  const label = (v) => LABELS[v] || S(v);
  /**
   * One change, against the control group of the site's other pages over the same window. Positions: lower is better, so a positive
   * `page_change` means the page moved UP. `others` are the control pages' own moves (before - after), unrounded.
   * o: { weeks, base, now, others, joint, kind, min_weeks, min_others, no_data, early }
   */
  const compare = (o) => {
    const x = o || {}; const kind = NOTES[x.kind] ? x.kind : 'page';
    const minWeeks = x.min_weeks == null ? MIN_WEEKS : x.min_weeks, minOthers = x.min_others == null ? MIN_OTHERS : x.min_others;
    const weeks = Math.max(0, Math.floor(Number(x.weeks) || 0));
    const out = { weeks, base_position: 0, position: 0, page_change: 0, control_change: 0, control_spread: 0, control_pages: 0, effect: 0, verdict: '', verdict_label: '', note: '' };
    if (weeks < minWeeks) { out.verdict = 'too_early'; out.note = S(x.early) || NOTES[kind].early; out.verdict_label = label(out.verdict); return out; }
    const base = x.base == null || x.base === '' ? null : Number(x.base), now = x.now == null || x.now === '' ? null : Number(x.now);
    if (!Number.isFinite(base) || !Number.isFinite(now) || base <= 0 || now <= 0) {
      out.verdict = 'cant_tell'; out.note = S(x.no_data) || NOTES[kind].no_data; out.verdict_label = label(out.verdict); return out; }
    const others = (x.others || []).map(Number).filter(Number.isFinite);
    out.base_position = r1(base); out.position = r1(now); out.page_change = r1(out.base_position - out.position);
    const mid = median(others);
    out.control_change = r1(mid); out.control_spread = r1(median(others.map(d => Math.abs(d - mid)))); out.control_pages = others.length;
    out.effect = r1(out.page_change - out.control_change);
    const joint = Number(x.joint) || 0;
    out.verdict = others.length < minOthers ? (out.effect > 1 ? 'possibly_helped' : 'no_effect_yet')
      : out.effect > Math.max(1, 2 * out.control_spread) && !joint ? 'likely_helped'
      : out.effect > Math.max(0.5, out.control_spread) ? 'possibly_helped' : 'no_effect_yet';
    out.verdict_label = label(out.verdict);
    out.note = (joint ? (kind === 'link' ? 'another link to this page within 4 weeks (credit shared); ' : 'another change to this page within 4 weeks (credit shared); ') : '')
      + (others.length < minOthers ? 'few other pages to compare with; ' : '')
      + 'position ' + out.base_position + ' → ' + out.position + ' vs the site\'s other pages ' + (out.control_change >= 0 ? '+' : '') + out.control_change;
    return out;
  };
  const method = 'Each change is dated and read against a control group: the same page\'s average Google position before and after, minus what the site\'s OTHER pages did over the same weeks. That removes the part of the move that was the season, the market or a Google update. "Likely helped" means the page beat its control group by more than twice the spread of the control group itself and nothing else changed on that page in the same four weeks; "possibly helped" means it beat the control group by less than that; "no clear effect yet" means it did not. A control group narrows the alternatives: it is never proof of cause.';
  const summary = (rows) => { const list = (rows || []); const by = (v) => list.filter(r => r.verdict === v).length;
    return { total: list.length, likely_helped: by('likely_helped'), possibly_helped: by('possibly_helped'), no_effect_yet: by('no_effect_yet'), too_early: by('too_early'), cant_tell: by('cant_tell'),
      read: list.filter(r => !['too_early', 'cant_tell'].includes(r.verdict)).length }; };
  return { compare, label, summary, method, LABELS, NOTES, MIN_WEEKS, MIN_OTHERS, r1, median };
})();
// ---- podcast kit (L5, LINK_BUILDER_SPEC.md §2: podcast guest opportunities; inlined after the link kit) ----
// A guest appearance on a show in the site's topics earns an editorial link from the show's own page, and the owner has to say yes to it —
// so the shows are found for free, qualified like any other prospect and pitched only when there is a contact on the show's OWN domain.
// Where the list comes from: Apple's podcast directory (`itunes.apple.com/search`) needs no key at all. The **Podcast Index API**
// (`SEO_PODCASTINDEX_API_KEY` / `SEO_PODCASTINDEX_API_SECRET`) signs every request with sha1(key + secret + unix time); an n8n credential
// cannot compute that per request and a node may not hold the secret ($env is blocked in nodes on this instance), so the signed path waits
// for the owner's key **and** a signing step — `shows()` already reads both answers, so only the URL changes when it arrives.
// Regex only (the n8n Code sandbox has no URL and no DOM).
const PC = (() => {
  const S = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
  const APPLE = 'https://itunes.apple.com/search?media=podcast&entity=podcast&limit=25&term=';
  const INDEX = 'https://api.podcastindex.org/api/1.0/search/byterm?max=25&clean&fulltext&q=';
  /** one search URL for a topic; `signed` only when the Podcast Index key and a signing step are in place (see the note above) */
  const searchUrl = (topic, signed) => (signed ? INDEX : APPLE) + encodeURIComponent(S(topic).slice(0, 80));
  const KEEP_TITLE = /[a-z]/i;
  /** the shows in a search answer, from either shape (Apple `results`, Podcast Index `feeds`), newest-looking first, deduplicated by feed */
  function shows(j) {
    const out = []; const seen = new Set();
    const add = (o) => { const k = (o.feed || o.title).toLowerCase(); if (!o.feed || !KEEP_TITLE.test(o.title) || seen.has(k)) return; seen.add(k); out.push(o); };
    for (const r of ((j || {}).results || [])) add({ provider: 'apple', title: S(r.collectionName || r.trackName), author: S(r.artistName), feed: S(r.feedUrl),
      platform_url: S(r.collectionViewUrl || r.trackViewUrl), site: '', episodes: num(r.trackCount), genres: (Array.isArray(r.genres) ? r.genres : []).map(S).filter(Boolean), updated: S(r.releaseDate).slice(0, 10) });
    for (const r of ((j || {}).feeds || [])) add({ provider: 'podcastindex', title: S(r.title), author: S(r.author || r.ownerName), feed: S(r.url || r.originalUrl),
      platform_url: '', site: S(r.link), episodes: num(r.episodeCount), genres: Object.values((r.categories && typeof r.categories === 'object') ? r.categories : {}).map(S).filter(Boolean),
      updated: r.lastUpdateTime ? new Date(Number(r.lastUpdateTime) * 1000).toISOString().slice(0, 10) : '' });
    return out;
  }
  const tag = (xml, name) => { const m = String(xml || '').match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)</' + name + '>', 'i')); return m ? m[1] : ''; };
  const strip = (t) => S(String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
  const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
  /** what an RSS feed says about the show: its own website, its description, the owner's address, how many episodes and how fresh it is */
  function feed(xml) {
    const x = String(xml || '');
    const chan = (x.match(/<channel\b[\s\S]*?(?:<item\b|<\/channel>)/i) || [x])[0];
    const link = strip(tag(chan, 'link')) || (chan.match(/<atom:link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) || [])[1] || '';
    const owner = tag(chan, 'itunes:owner');
    const mail = strip(tag(owner, 'itunes:email')) || (owner.match(EMAIL) || [])[0] || (strip(tag(chan, 'managingEditor')).match(EMAIL) || [])[0] || '';
    const dates = [...x.matchAll(/<pubDate>([^<]{6,60})<\/pubDate>/gi)].map(m => Date.parse(m[1])).filter(t => Number.isFinite(t)).sort((a, b) => b - a);
    return { site: /^https?:\/\//i.test(link) ? link.slice(0, 300) : '', title: strip(tag(chan, 'title')).slice(0, 160),
      description: strip(tag(chan, 'description') || tag(chan, 'itunes:summary')).slice(0, 2000), owner_email: S(mail).toLowerCase(),
      author: strip(tag(chan, 'itunes:author')).slice(0, 120), episodes: (x.match(/<item\b/gi) || []).length,
      last_episode: dates.length ? new Date(dates[0]).toISOString().slice(0, 10) : '', episode_titles: [...x.matchAll(/<item\b[\s\S]*?<title>([\s\S]*?)<\/title>/gi)].slice(0, 12).map(m => strip(m[1]).slice(0, 160)).filter(Boolean) };
  }
  // does the show take guests? Said in its own words — a page that invites guests, or a run of episodes that are interviews.
  const INVITE = /(be (?:a|our|my) guest|guest application|apply to (?:be|come on)[^.]{0,30}guest|pitch (?:a|us a|your)[^.]{0,20}(?:guest|story|topic|idea)|(?:suggest|nominate|recommend) a guest|guest form|want to be (?:on|a guest on) the (?:show|podcast)|submit (?:a |your )?guest|guest inquir|guest request|appear on the (?:show|podcast)|come on the (?:show|podcast))/i;
  const INTERVIEW = /\b(interview[sd]?|in conversation with|we (?:talk|speak) (?:to|with)|joins? (?:me|us) (?:on|to)|my guest|our guest|guest[s]?:)\b/i;
  // R27 (2026-10-14, the second re-rating): the week's report offered "Alchemy Uncensored" with the evidence
  // `They say: "b-0"> Efficient Hiring Process We respect your time by managing streamlined, back-to-back interview schedule…` — a
  // leftover HTML attribute from an unrelated page of the show's site, quoted at the owner. A stripper that cuts at the first ">"
  // leaves the rest of an attribute behind whenever a ">" sits inside one, so the text we quote from is cleaned of attribute
  // remains first, and every quote is cut at word and sentence boundaries. A quote that is still not prose is dropped: an
  // opportunity with no quote is honest, a quote of markup is not.
  const ATTR = /(?:^|[\s"'])[a-z-]{1,24}\s*=\s*["'][^"']{0,200}["']/gi;
  const FRAGMENT = /(^|\s)[^\s]{0,40}["']\s*>/g;                       // `b-0">` and friends: the tail of an attribute the stripper cut
  const prose = (t) => S(String(t || '').replace(ATTR, ' ').replace(FRAGMENT, ' ').replace(/[{}<>]|\/?>/g, ' ').replace(/&[a-z#0-9]{2,8};/gi, ' '));
  const PROSE_OK = /^[A-Za-z0-9À-ɏ"'(]/;
  /** a quote a person can read: no markup, starting and ending on a whole word, nothing left of an attribute */
  function cleanQuote(q, max) {
    let x = prose(q).replace(/^[^A-Za-z0-9À-ɏ"'(]+/, '').trim();
    if (!x) return '';
    const limit = Number(max) || 220;
    if (x.length > limit) { const cut = x.slice(0, limit); const at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(' ')); x = (at > 40 ? cut.slice(0, at) : cut).trim() + '…'; }
    const letters = (x.match(/[A-Za-zÀ-ɏ]/g) || []).length;
    return (x.length >= 24 && letters >= x.length * 0.55 && PROSE_OK.test(x)) ? x : '';
  }
  /** { ok, strength: 'invites' | 'interviews', quote } — with nothing of the sort, ok is false and the show is not pitched */
  function guestSignal(texts) {
    const list = (Array.isArray(texts) ? texts : [texts]).map(t => prose(t)).filter(Boolean);
    for (const t of list) { const m = t.match(INVITE); if (m) { const i = Math.max(0, m.index - 90); return { ok: true, strength: 'invites', quote: cleanQuote(t.slice(i, m.index + 160)) }; } }
    const hits = list.flatMap(t => (t.match(new RegExp(INTERVIEW.source, 'gi')) || []));
    if (hits.length >= 2) { const t = list.find(x => INTERVIEW.test(x)) || ''; const m = t.match(INTERVIEW); return { ok: true, strength: 'interviews', quote: cleanQuote(t.slice(Math.max(0, m.index - 90), m.index + 160)) }; }
    return { ok: false, strength: '', quote: '' };
  }
  /** the show's own description wins over its website, and a stronger signal wins over a weaker one (R27) */
  const RANK = { invites: 2, interviews: 1 };
  function pickSignal(fromFeed, fromSite) {
    const a = fromFeed && fromFeed.ok ? fromFeed : null, b = fromSite && fromSite.ok ? fromSite : null;
    if (a && b) return (RANK[b.strength] || 0) > (RANK[a.strength] || 0) ? b : a;   // the feed is the show's own voice: it only loses to a stronger signal
    return a || b || { ok: false, strength: '', quote: '' };
  }
  // a show with no episode in the last half year is not worth a pitch (the feed is the only evidence either way)
  const STALE_DAYS = 200;
  const stale = (last, now) => { if (!last) return false; const d = (new Date(now || Date.now()).getTime() - new Date(last).getTime()) / 864e5; return d > STALE_DAYS ? Math.round(d) : 0; };
  // R27: a guest appearance costs the owner an hour of their own time, so a show has to be further inside our topics than the 25% that
  // qualifies a page for a link (OK.OFF_TOPIC). 29% is not a show worth an hour.
  const MIN_FIT = 0.4;
  return { searchUrl, shows, feed, guestSignal, pickSignal, cleanQuote, prose, stale, STALE_DAYS, MIN_FIT, APPLE, INDEX, strip };
})();
// ---- AIRF: the AI-ranking algorithm's settings, kill switch, ids and shared vocabulary (inlined by build_monitors.py through its marker) ----
// AIR (2026-11-06, docs/ai-ranking-2026-11-05/DESIGN.md §4.1, frozen in CONTRACTS.md §2-§3). Written by W0 and FROZEN: the packages read it,
// none changes it (a change is a contract change: CONTRACTS.md first, then this file, then every caller). Pure: no node access, no clock, no
// network; n8n sandbox rules (no URL constructor, no Object.defineProperty / setPrototypeOf, no structuredClone).
// Every setting is OFF when empty: a site without the columns, or with them empty, runs exactly as before AIR.
const AIRF = (() => {
  const VERSION = 'air-flags-1';
  // air-2 (FX-B, 2026-11-06, for FX-A's counting changes: a t test across questions, control handling, one trial per action): rows of another rule are
  // never compared or learned from (ai_rank_wiring.py loads priors and runs of this rule only, and hides actions pre-registered under another one)
  const RULE_VERSION = 'air-2';   // the rule AIR's rows are written under (seo_ai_rank_* .rule_version); bump it when a counting rule changes
  const MODES = ['off', 'shadow', 'on'];
  const S = (v) => (v == null ? '' : String(v)).trim();
  const flag = (v) => v === true || /^(true|1|yes|on)$/i.test(S(v));
  const modeOf = (v) => { const m = S(v).toLowerCase(); return MODES.includes(m) ? m : 'off'; };
  const fanoutOf = (v) => { const n = Number(v); return S(v) === '' || !Number.isFinite(n) ? 0 : Math.min(50, Math.max(0, Math.round(n))); };
  // seo_monitors row -> s.settings.rank (package P4 puts it on every monitor site in _monitor_sites.js; P3 and P6 read it there)
  const settingsOf = (m) => { const r = m || {};
    return { mode: modeOf(r.ai_rank_mode), reserve: flag(r.ai_rank_reserve), fanout_n: fanoutOf(r.ai_rank_fanout_n), mentions: flag(r.ai_rank_mentions), brave: flag(r.ai_rank_brave) }; };
  // Site Admin `monitors` (package P4 calls it from Admin_Action.js / Monitor_Row_Admin.js): only the fields GIVEN are returned, normalised;
  // '' clears a field to null (= off); a bad value is an error message, never a silent default
  const COLS = ['ai_rank_mode', 'ai_rank_reserve', 'ai_rank_fanout_n', 'ai_rank_mentions', 'ai_rank_brave'];
  const validate = (given) => { const g = given || {}; const values = {}; const errors = [];
    for (const k of COLS) {
      if (!(k in g) || g[k] === undefined || g[k] === null) continue;
      const v = g[k];
      if (S(v) === '') { values[k] = null; continue; }
      if (k === 'ai_rank_mode') { const m = S(v).toLowerCase(); if (MODES.includes(m)) values[k] = m; else errors.push('ai_rank_mode must be off, shadow or on'); continue; }
      if (k === 'ai_rank_fanout_n') { const n = Number(v); if (Number.isFinite(n) && n >= 0 && n <= 50 && Math.round(n) === n) values[k] = n; else errors.push('ai_rank_fanout_n must be a whole number from 0 to 50'); continue; }
      if (v === true || v === false) { values[k] = v; continue; }
      if (/^(true|1|yes|on)$/i.test(S(v))) values[k] = true; else if (/^(false|0|no|off)$/i.test(S(v))) values[k] = false; else errors.push(k + ' must be true or false');
    }
    return { values, errors }; };
  // the global kill switch: seo_cache row key `air:kill`, value '1' (or true / on / yes) -> AIR skips every site, without a deploy
  const CACHE_KIND = 'air';
  const KILL_KEY = 'air:kill';
  const protectKey = (site_id) => 'air:protect:' + S(site_id);
  const mentionsKey = (site_id, ym) => 'air:mentions:' + S(site_id) + ':' + S(ym);
  const killed = (cacheRows) => (Array.isArray(cacheRows) ? cacheRows : []).some(r => r && S(r.key) === KILL_KEY && /^(1|true|on|yes)$/i.test(S(r.value)));
  // what a site in a mode may do (CONTRACTS.md §5): shadow computes and writes only the five AIR tables, pays nothing; on writes the sinks
  const runs = (rank, kill) => !kill && !!rank && (rank.mode === 'shadow' || rank.mode === 'on');
  const writesSinks = (rank, kill) => !kill && !!rank && rank.mode === 'on';
  const mayPay = (rank, kill) => writesSinks(rank, kill);
  // shared vocabulary (CONTRACTS.md §3.1)
  const ENGINES = ['chatgpt', 'gemini', 'ai_mode', 'ai_overview', 'perplexity', 'claude', 'copilot', 'chatgpt_api'];
  const EXCLUDED_ENGINES = ['gemini_api'];   // owner decision 9: never diagnosed or learned from until DataForSEO answers in writing
  const GROUP_OF = { ai_overview: 'google', ai_mode: 'google', gemini: 'google', chatgpt: 'chatgpt', chatgpt_api: 'chatgpt', perplexity: 'perplexity', copilot: 'copilot', claude: 'claude' };
  const GROUPS = ['google', 'chatgpt', 'perplexity', 'copilot', 'claude'];
  const STAGES = ['S0', 'S1', 'S2', 'S3', 'S4', 'S5'];
  const STAGE_LABELS = ['unmeasured', ...STAGES];
  const ACTION_STATUSES = ['shadow', 'proposed', 'queued', 'in_progress', 'done', 'verified', 'not_happened', 'expired', 'refused'];
  const ARMS = ['treated', 'control'];
  const usable = (engine) => ENGINES.includes(S(engine).toLowerCase());
  // ids (one rule for every writer and reader)
  const hash = (s) => { let h = 2166136261 >>> 0; const t = String(s); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };   // FNV-1a, as AVX.hash
  const hex8 = (s) => ('0000000' + hash(s).toString(16)).slice(-8);
  // url_key: no scheme, no www., host lower-cased, no query, no fragment, no trailing slash, at most 300 characters ('' when it is not an http(s) URL)
  const urlKey = (url) => { const m = S(url).match(/^https?:\/\/([^\/?#]+)([^?#]*)/i); if (!m) return '';
    const host = m[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, ''); const path = m[2].replace(/\/+$/, '');
    return (host + path).slice(0, 300); };
  const refKey = (ref) => { const r = ref || {}; return r.prompt_id ? 'p:' + S(r.prompt_id) : r.url ? 'u:' + urlKey(r.url) : r.listing_id ? 'l:' + S(r.listing_id) : 's:site'; };
  const actionId = (site_id, lever, ref) => 'air_' + S(site_id) + '_' + S(lever) + '_' + hex8(refKey(ref));
  const day = (now) => { const d = new Date(typeof now === 'number' ? now : Date.parse(S(now))); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10).replace(/-/g, '') : ''; };
  const runId = (site_id, now) => 'air_' + day(now) + '_' + S(site_id);
  const priorId = (lever, stage, group, scope) => [S(lever), S(stage), S(group), S(scope) || 'global'].join(':');
  const targetId = (site_id, prompt_id) => 'ait_' + S(site_id).replace(/^site_/, '') + '_' + S(prompt_id);   // the AI Growth format, unchanged
  return { VERSION, RULE_VERSION, MODES, COLS, settingsOf, validate, CACHE_KIND, KILL_KEY, protectKey, mentionsKey, killed, runs, writesSinks, mayPay,
    ENGINES, EXCLUDED_ENGINES, GROUP_OF, GROUPS, STAGES, STAGE_LABELS, ACTION_STATUSES, ARMS, usable, hash, urlKey, refKey, actionId, runId, priorId, targetId };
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
// ---- LBF: the link-building funnel per tactic (BL-B 2026-12-10, contract 3) ----
// The engine's report and callback count the same stages, with the same names, as the app's linkFunnel() (app/shared/src/link-funnel.ts):
// found -> qualified (not left out) -> pitch_ready (in the client's review queue: drafted, held for the client's edit, or a "do it yourself" to-do) -> contacted (prospect contacted
// or later) -> replied -> won -> live (our own check found the link on the page, rel follow, no noindex). A later stage counts toward every
// earlier one, so the numbers never grow from left to right. Tactic = the outreach row's type (redirect rows are fixes on our own site, not
// a tactic). As in the app, a pitch held for the client's edit IS pitch_ready (the app lets the client edit, save and approve it); the
// held count is reported apart ("why nothing went out"), and the stall alert counts approvable drafts, not this stage. Inlined by build_monitors.py (marker LB_FUNNEL in a block comment). Pure.
const LBF = (() => {
  const STAGES = ['found', 'qualified', 'pitch_ready', 'contacted', 'replied', 'won', 'live'];
  const S = (v) => String(v == null ? '' : v);
  const zero = () => ({ found: 0, qualified: 0, pitch_ready: 0, contacted: 0, replied: 0, won: 0, live: 0 });
  const jp = (t) => { try { return JSON.parse(t || '{}') || {}; } catch (e) { return {}; } };
  const key = (d, t) => S(d).toLowerCase() + '|' + S(t);
  const follow = (rel) => !/\b(nofollow|ugc|sponsored)\b/i.test(S(rel));
  /** rows: the site's outreach rows (stored merged with this run's); prospects: its prospect rows; ledger: its seo_backlinks rows */
  function count(rows, prospects, ledger) {
    const P = new Map((prospects || []).map(p => [key(p.prospect_domain, p.type), p]));
    const live = new Set((ledger || []).filter(l => S(l.verify) === 'found' && follow(l.rel) && !(l.noindex === true || /^(true|1)$/i.test(S(l.noindex))) && !/^(lost|gone)$/i.test(S(l.status))).map(l => S(l.ref_domain).toLowerCase().replace(/^www\./, '')));
    const by = {}; const total = zero(); const held = {}; const left = {}; let open = 0;
    for (const o of rows || []) {
      const type = S(o.type); if (!type || type === 'redirect') continue;
      const st = S(o.status); const pr = P.get(key(o.prospect_domain, type)) || {}; const ps = S(pr.status);
      const ck = jp(o.checks_json); const w = ck.won || {};
      const won = ps === 'won' || (w.state === 'live' && !!w.won_at);
      const replied = won || ps === 'replied';
      const contacted = replied || ps === 'contacted' || !!S(pr.contacted_at) || ['contacted', 'replied', 'won', 'lost', 'done'].includes(st);   // FX-E: a to-do the client did (done) is a step taken, as in the app's linkFunnel
      const ready = contacted || st === 'drafted' || st === 'needs_edit' || st === 'todo';
      const qualified = ready || st !== 'not_fit';
      const isLive = won && ((w.state === 'live' && follow(w.rel) && !w.noindex) || live.has(S(o.prospect_domain).toLowerCase().replace(/^www\./, '')));
      if (st === 'drafted' && !contacted) open++;   // a draft not sent yet (a won row may still read drafted)
      const c = by[type] || (by[type] = zero());
      for (const [k, on] of [['found', true], ['qualified', qualified], ['pitch_ready', ready], ['contacted', contacted], ['replied', replied], ['won', won], ['live', isLive]]) if (on) { c[k]++; total[k]++; }
      if (st === 'needs_edit') for (const h of S(o.fit_reason).replace(/^held for your edit:\s*/i, '').split(/;\s+/).filter(Boolean)) held[h] = (held[h] || 0) + 1;
      if (st === 'not_fit') { const rc = S(o.reason_code) || 'other'; left[rc] = (left[rc] || 0) + 1; }
    }
    const statusN = (x) => (rows || []).filter(o => S(o.status) === x && S(o.type) !== 'redirect').length;
    return { by, total, held, left, needs_edit: statusN('needs_edit'), needs_contact: statusN('needs_contact'), drafted: open, todo: statusN('todo') };
  }
  const top = (m) => Object.entries(m || {}).sort((a, b) => b[1] - a[1])[0] || null;
  const LEFT_WORDS = { competitor: 'a competitor of yours', competitor_list: "a competitor's own list", government: 'a government site', platform: 'a platform page', off_topic: 'off your topics',
    sells_links: 'it sells links or is a link farm', page_gone: 'the page is gone', homepage_only: 'only a homepage', job_board: 'a job listing', low_authority: 'too little authority', writer_skip: 'the writer saw no fit' };
  /** one plain line: why no pitch can go out this week ('' when one can) */
  function whyNothing(f, o) {
    const x = f || {}; const opt = o || {};
    if (opt.free_only) return 'This was a free check: pitches are only written in the weekly run.';
    if ((x.drafted || 0) > 0) return '';
    if ((x.needs_edit || 0) > 0) { const h = top(x.held); return 'Every pitch written waits for your edit (' + x.needs_edit + ' held' + (h ? '; most often: ' + String(h[0]).replace(/^needs you:\s*/i, 'fill in ') : '') + '). Open Link building to fix and approve them.'; }
    if ((x.needs_contact || 0) > 0) return 'The sites worth a pitch have no e-mail address on their own site (' + x.needs_contact + '): use their contact forms in Link building.';
    if ((x.total || {}).found && !(x.total || {}).qualified) { const l = top(x.left); return 'Every site found was left out' + (l ? ' (most often: ' + (LEFT_WORDS[l[0]] || l[0].replace(/_/g, ' ')) + ')' : '') + '.'; }
    if ((x.todo || 0) > 0) return 'No e-mail pitch this week. ' + x.todo + ' listing step(s) wait for you to do yourself.';
    return 'No site worth a pitch was found this week.';
  }
  return { STAGES, count, whyNothing };
})();
const plans = $('LB Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const rows = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && Object.keys(r).length && !r.error && !r.skip); } catch (e) { return []; } };
const pair = (a, b) => { try { const R = $(a).all().map(i => i.json); const S = $(b).all().map(i => i.json || {}); return R.map((r, i) => ({ r, x: S[i] || {} })).filter(o => !o.r.skip); } catch (e) { return []; } };
const prospects = rows('Load Link Prospects'), outreach = rows('Load Link Outreach'), listingRows = rows('Load Listings'), ledger = rows('Load Backlinks'), impacts = rows('Load Link Impact'), queries = rows('Load Query History');
const dataReports = rows('Load Data Reports (LB)');   // R3-6: the published link assets (a pitch of one keeps its address before the sitemap read)
const contentLog = rows('Load Content Log');   // G12: the dates pages went live, for the page-change test of section 5b
const sources = pair('LB Source Requests', 'Fetch LB Sources'), pagesRead = pair('LB Page Requests', 'Fetch LB Pages'), second = pair('LB Second Requests', 'Fetch LB Second');
const dfs = pair('LB DFS Requests', 'Run LB DFS Answers');   // L6: the competitors' most-linked pages (kind `pages`); the broken-link answers are read in LB Page Requests
const now = new Date(); const iso = now.toISOString(); const day = iso.slice(0, 10);
const htmlOf = (x) => String(x.body ?? x.data ?? ''); const statusOf = (x) => Number(x.statusCode || x.status || 0);
const jsonOf = (x) => { if (!x) return null; if (x.body && typeof x.body === 'object') return x.body; if (x.posts || Array.isArray(x)) return x; try { return JSON.parse(String(x.body ?? x.data ?? '')); } catch (e) { return null; } };
const errOf = (x) => x.error ? String(x.error.message || x.error.description || x.error).slice(0, 160) : '';
const pathKey = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
// the median and the one-decimal rounding of the control-group reading live in CT now (v5/code/_change_test.js), used by both kinds
// AIR (2026-11-06, docs/ai-ranking-2026-11-05 DESIGN 2.F lever L08 / L09, package P6), for a website whose AI ranking is `on` ONLY (AIRF.settingsOf on
// its seo_monitors row): (1) the listings checklist adds the service-firm directories (listingsFor / siteKind with { air: true }); (2) a placement
// AI ranking chose (seo_link_prospects type ai_source, origin 'ai_rank') is scored with AI ranking's own probability (its stored score / 100) in place
// of the flat ai_source likelihood, and (3) the writer budget takes the ready rows by expected value (score x fit), AI ranking's placements
// included, with at most AIR_PITCH_MAX of them a week: a placement drafted only when its expected value is inside the budget's cut-off, so AI
// ranking's weakest pitches never push out a better one (FX-C RC-7). Every other row is scored as before; a website that is off or in shadow
// runs today's path. RC-7: the kill switch (seo_cache `air:kill`, the one row `Load AIR Kill (LB)` reads) stops all of it on every website.
const airMons = rows('Load Monitors');
const airKill = AIRF.killed(rows('Load AIR Kill (LB)'));
const airOnOf = (sid, dom) => { const m = airMons.find(x => x.site_id === sid) || airMons.find(x => String(x.domain || '').toLowerCase().replace(/^www\./, '') === String(dom || '').toLowerCase().replace(/^www\./, '')) || {};
  return AIRF.writesSinks(AIRF.settingsOf(m), airKill); };
const AIR_PITCH_MAX = 2;
const LIKELY = { lost: 0.7, mention: 0.9, list: 0.5, comp_new: 0.55, gap: 0.4, ai_source: 0.35, resource: 0.45, broken: 0.6, press: 0.5, digest: 0.55, podcast: 0.35 };
// L6: the kinds of page that earn links, each with the words that give it away, how many referring domains make it worth saying, and
// what the work actually is. A kind nobody in this market has links for is not suggested.
const ASSET_MIN_RDS = 3, ASSET_MIN_TOTAL = 5;
const ASSET_KINDS = [
  { kind: 'data', label: 'A data study of your market', re: /\b(report|survey|statistic|statistics|benchmark|benchmarks|data|study|research|index|trends?|salaries|salary|state of|insights?)\b/, how: 'numbers nobody else publishes: ask your own customers, or count what you already see' },
  { kind: 'tool', label: 'A free tool or calculator', re: /\b(calculator|calculate|tool|tools|generator|checker|estimator|simulator|quiz)\b/, how: 'one page that does one calculation your buyers make by hand' },
  { kind: 'template', label: 'A template or checklist to download', re: /\b(template|templates|checklist|checklists|sample|samples|form|forms|policy|contract|spreadsheet|download|downloads)\b/, how: 'the document your buyers rebuild every time' },
  { kind: 'guide', label: 'A definitive guide', re: /\b(guide|guides|handbook|what-is|what is|how-to|how to|ultimate|complete|101|basics|explained|glossary|definition|requirements|rules|deadlines?)\b/, how: 'the one page that answers the whole question, kept up to date and dated' },
];
// the posts of #journorequest (one shared fetch + per-topic searches), newest first, deduplicated
const posts = new Map();
for (const { r, x } of sources.filter(o => o.r.kind === 'press')) for (const pst of ((jsonOf(x) || {}).posts || [])) { const rec = pst.record || {}; if (!pst.uri || posts.has(pst.uri)) continue;
  const handle = (pst.author || {}).handle || ''; const rkey = String(pst.uri).split('/').pop();
  posts.set(pst.uri, { uri: pst.uri, rkey, handle, name: (pst.author || {}).displayName || handle, text: String(rec.text || ''), at: String(rec.createdAt || pst.indexedAt || ''), url: 'https://bsky.app/profile/' + handle + '/post/' + rkey, site_id: r.site_id, topic: r.topic || '' }); }
const deadlineOf = (t) => { for (const m of String(t).matchAll(/deadline[:\s-]+([^\n.]{2,40})/gi)) if (/\d|today|tomorrow|tonight|asap|eod|monday|tuesday|wednesday|thursday|friday|saturday|sunday/i.test(m[1])) return m[1].trim(); return ''; };   // the deadline followed by a date, not "the 2027 deadline means…"
const out = [];
for (const p of plans) {
  const sid = p.site_id; const comp = p.competitors.map(c => LK.regDomain(c));
  const airOn = airOnOf(sid, p.domain);   // AIR P6: false for every website that is not `on` (today's path)
  const myLedger = ledger.filter(l => l.site_id === sid); const linking = new Set(myLedger.filter(l => l.status !== 'lost').map(l => l.ref_domain));
  // R3-P2 (contract 9, PITCH ON DEMAND): a run for ONE prospect reads, judges and drafts that site only; every stored-row pass below (re-judging,
  // healing, to-dos) sees that site's rows only, so a pitch run never rewrites anything else
  const only = p.only || null; const onlyMine = (x) => !only || LK.sameSite(x.prospect_domain, only.prospect_domain);
  const myProspects = prospects.filter(x => x.site_id === sid && onlyMine(x)); const myOutreach = outreach.filter(o => o.site_id === sid && onlyMine(o));
  const redirPairs = myOutreach.filter(o => o.type === 'redirect').map(o => ({ from: o.page_url, to: o.target_url }));   // R3-P1: the redirects to add we know of (Wayback)
  // BL-B (2026-12-10, research 2D / P2-12): a site our own link data labels spam, scraper or link farm is never a prospect (devaicon's ledger is
  // 99% such rows: 774 scraper + 554 spam). The reason names a link farm, so its code is sells_links and it is a website-level verdict.
  const junkFarms = LK.footprints(myLedger, { domain: p.domain, brands: p.brand_names || [] });
  // R2-E1 (review R-15): the label belongs to a SITE: the exact host on a shared-hosting platform (x.wordpress.com) and for a scraper / report page
  // on a subdomain (feeds.publisher.com), the registrable domain otherwise (LBD.junkKeys); one bad blog never refuses its platform's other blogs
  const junkKeys = LBD.junkKeys(myLedger, (l) => ['spam', 'scraper'].includes(String(l.link_type || '').toLowerCase()) || LK.isAutoReport(l.ref_domain, l));
  const junkWhy = (d) => { const x = String(d || '').toLowerCase().replace(/^www\./, ''); if (!LK.regDomain(x)) return '';
    if (LBD.junkHit(junkKeys, x) || junkFarms.has(LK.refKey(x)) || junkFarms.has(x)) return 'a link-farm, scraper or spam site in your own link data: never a prospect'; return ''; };
  // IDF over our own pages: a site's topic words are everywhere; the rare shared words decide the topic match
  const df = new Map(); const docs = p.pages.map(x => [x.title, x.keyword].join(' ')); for (const d of docs) for (const w of new Set(OK.words(d).map(OK.stem))) df.set(w, (df.get(w) || 0) + 1);
  const topicText = [...p.topics, p.profile.business_type].join(' ');
  // D13: what we sell (the site model's services, else the topics) and whether the facts say we hold an accreditation — the two things
  // that decide whether a prospect is a competitor and whether an accredited-provider list may be asked to add us
  const sellTerms = (p.services && p.services.length ? p.services : [...p.topics, p.profile.business_type]).filter(Boolean);
  const weAreAccredited = OK.accredited(p.accreditation);
  // CR17-E (195): a page's topic match against the site's own services too (each service of two words or more), for the topic floor only:
  // an "Open edX cost" article is on topic for a business that sells Open edX services even when the ladders are about AI
  const svcTerms = (p.services || []).filter(x => OK.words(x).length >= 2).slice(0, 40);
  const svcFit = (txt) => svcTerms.reduce((m, sv) => Math.max(m, OK.fit(txt, sv, df, docs.length)), 0);
  const brandText = p.brand_known ? p.brand : '';
  const outreach_rows = [], prospect_rows = [], listing_rows = [], fixes = [];
  const base = (o) => ({ site_id: sid, domain: p.domain, prospect_domain: o.prospect_domain, type: o.type, status: o.status, score: o.score || 0, fit: o.fit || 0, fit_reason: o.fit_reason || '', checks_json: JSON.stringify(o.checks || {}),
    page_url: o.page_url || '', page_title: o.page_title || '', evidence: String(o.evidence || '').slice(0, 600), contacts_json: JSON.stringify(o.contacts || []), contact_email: (o.contacts || [])[0] ? o.contacts[0].email : '', contact_form_url: o.contact_form_url || '',
    country: o.country || '', language: o.language || '', target_url: o.target_url || '', target_reason: o.target_reason || '', anchor_hint: o.anchor_hint || '', sequence_json: o.sequence_json || '', deadline: o.deadline || '', drafted_at: o.drafted_at || '', checked_at: iso, request_id: p.request_id || '',
    // CR17-E (195): the link text itself and the verdict's code (OK.reasonCode), on every row
    anchor_text: o.anchor_text != null ? LK.ent(o.anchor_text) : (o.anchor_hint === 'brand' && p.brand_known ? p.brand : ''), reason_code: o.reason_code != null ? String(o.reason_code) : (o.status === 'not_fit' ? OK.reasonCode(o.fit_reason) : o.status === 'held' ? OK.NO_PAGE : '') });
  const newProspect = (o) => ({ site_id: sid, domain: p.domain, prospect_domain: o.prospect_domain, type: o.type, rank: o.rank || 0, spam_score: 0, detail: String(o.detail || '').slice(0, 300), source_url: o.page_url || '', target_url: o.target_url || '',
    status: 'new', first_seen: iso, last_seen: iso, won_at: '', outreach_subject: '', outreach_body: '', note: '', score: o.score || 0, origin: o.origin || 'link_builder', contact_email: (o.contacts || [])[0] ? o.contacts[0].email : '', contact_url: (o.contacts || [])[0] ? o.contacts[0].source_url || '' : '',
    contacted_at: '', followup_step: 0, followup_subject: '', followup_body: '', verified_at: '', drafted_at: '', retired_at: '' });   // CR17-F: a new prospect is not retired   // the Link Builder's own sequence lives in seo_link_outreach; this row never carries a draft
  // ---- 1. journalist requests (Bluesky #journorequest): recent, on our topics, deadline not past ----
  // R3-P5 (item 7, 2026-12-11): the website's topic watch list counts in the match (LB Plan press_topics), the deadline is read to a date
  // (LBB.deadlineDate; the words as written stay in checks.deadline_text) and a request whose deadline has passed is dropped. A request with
  // no e-mail in it is answered on Bluesky: it is written like every other answer (type press, checks.reply_by 'bluesky'), in the owner's
  // name, for the person to copy into a reply by hand. Nothing is ever posted for them.
  const watch = (Array.isArray(p.press_topics) ? p.press_topics : []).join(' ');
  const expert_new = [];
  const press = [...posts.values()].filter(x => !only && (!x.site_id || x.site_id === sid) && (now.getTime() - new Date(x.at).getTime()) / 864e5 <= 10)
    .map(x => ({ ...x, f: OK.fit(x.text, topicText + ' ' + p.topics.join(' ') + ' ' + watch, df, docs.length), dl: LBB.deadlineDate(x.text, x.at, iso) }))
    .filter(x => x.f >= 0.34 && !LBB.expired(x.dl, iso)).sort((a, b) => b.f - a.f).slice(0, 3);
  for (const x of press) { if (myOutreach.some(o => o.type === 'press' && o.page_url === x.url)) continue;
    const em = (String(x.text).match(/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/i) || [])[0];
    const rawDl = LBB.deadlineText(x.text) || deadlineOf(x.text);
    const o = { prospect_domain: (String(x.handle || 'bsky') + '/' + x.rkey).toLowerCase(), type: 'press',   /* one row per request: a journalist account posts many */ status: 'ready', score: Math.round(60 * x.f + 20), fit: x.f, fit_reason: 'request on your topic (' + Math.round(x.f * 100) + '% match)', page_url: x.url, page_title: 'Journalist request by ' + x.name,
      evidence: x.text.slice(0, 500), contacts: em ? [{ email: em.toLowerCase(), kind: 'person', own: false, source_url: x.url }] : [], contact_form_url: em ? '' : x.url, deadline: x.dl || rawDl, target_url: p.home, target_reason: 'an expert answer names the business: the homepage', anchor_hint: 'brand',
      checks: { posted: x.at.slice(0, 10), how: em ? 'e-mail in the request' : 'reply to the post on Bluesky: copy the answer and paste it as your reply', ...(em ? {} : { reply_by: 'bluesky' }), ...(rawDl ? { deadline_text: rawDl } : {}), ...(x.dl ? { deadline_date: x.dl } : {}) } };
    outreach_rows.push(base(o)); prospect_rows.push(newProspect({ ...o, detail: 'Journalist request: ' + x.text.slice(0, 240), origin: 'bluesky' }));
    expert_new.push({ prospect_domain: o.prospect_domain, type: 'press', title: o.page_title, url: x.url, request: x.text.slice(0, 280), deadline: x.dl || '', deadline_text: rawDl, reply_by: em ? 'email' : 'bluesky', posted: x.at.slice(0, 10) }); }
  // ---- 1b. L5: journalist requests from a media digest (HARO / Source of Sources), read in the customer's own mailbox ----
  // A digest arrives as e-mail, so the web app parses it (app/shared/src/digest.ts) and writes one `digest` prospect per request; with no
  // mailbox connected nothing arrives and this does nothing. Here each new request becomes a pitch: the request itself is the evidence to
  // quote, the deadline is kept, and the reply goes to the address the digest gives (an anonymised address on the service's own domain is
  // how these are answered — the own-domain contact rule is for sites we found ourselves). Off-topic requests, outlets nobody may pitch and
  // competitors are refused with the reason, exactly as for every other kind.
  const digests = myProspects.filter(x => x.type === 'digest' && (x.status || 'new') === 'new' && !String(x.retired_at || '').trim() && !myOutreach.some(o => o.prospect_domain === x.prospect_domain && o.type === 'digest'));
  for (const x of digests) {
    const text = String(x.detail || ''); const noteOf = String(x.note || '');
    const f = OK.fit(text + ' ' + noteOf, topicText + ' ' + p.topics.join(' '), df, docs.length);
    // most requests are anonymised (the digest names the outlet but no website), so the row is keyed by the service and the query's
    // own id: the checks that need a real domain are then skipped, never failed. The topic fit and the draft gate always apply.
    const named = /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(String(x.prospect_domain || ''));
    const why = (named ? (OK.noPitch(x.prospect_domain, { title: noteOf, spam: Number(x.spam_score) || 0, accredited: weAreAccredited })
      || OK.sellsSame({ type: 'digest', domain: x.prospect_domain, competitors: p.competitors, serp_rivals: p.serp_rivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [] })) : '')   // R21: a SERP rival counts here too
      || (f < 0.3 ? 'off topic for you (' + Math.round(f * 100) + '% match with your pages)' : '');
    const em = String(x.contact_email || '').toLowerCase() || (text.match(/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/i) || [])[0] || '';
    const dl = (noteOf.match(/\d{4}-\d{2}-\d{2}/) || [])[0] || '';
    const o = { prospect_domain: x.prospect_domain, type: 'digest', score: Number(x.score) || Math.round(100 * LIKELY.digest * (0.4 + 0.6 * Math.min(1, f + 0.2))), fit: f,
      fit_reason: why || 'a journalist request on your topic (' + Math.round(f * 100) + '% match)', page_url: x.source_url || '', page_title: (noteOf || 'Journalist request').slice(0, 140),
      evidence: text.slice(0, 500), contacts: em ? [{ email: em, kind: OK.kindOf(em), own: false, source_url: x.source_url || '' }] : [], contact_form_url: em ? '' : (x.source_url || ''),
      country: OK.countryOf(x.prospect_domain), language: '', deadline: dl, target_url: p.home, target_reason: 'an expert answer names the business: the homepage', anchor_hint: 'brand',
      checks: { source: 'journalist digest read in your mailbox', how: em ? 'answer the address the digest gives' : 'the digest gives no address: answer in the digest itself', reasons: why ? [why] : [] } };
    o.status = why ? 'not_fit' : (em ? 'ready' : 'needs_contact');
    if (!why && LBB.expired(dl, iso)) { o.status = 'not_fit'; o.fit_reason = 'the deadline (' + dl + ') has passed'; o.reason_code = 'expired'; o.checks.reasons = [o.fit_reason]; }   // R3-P5 (item 7): an expired request is dropped
    outreach_rows.push(base(o));
    if (o.status !== 'not_fit') expert_new.push({ prospect_domain: o.prospect_domain, type: 'digest', title: o.page_title, url: o.page_url, request: text.slice(0, 280), deadline: dl, deadline_text: dl, reply_by: em ? 'email' : '', posted: String(x.first_seen || '').slice(0, 10) });
  }
  // ---- 2. every prospect page read: qualify, evidence, contacts, our page ----
  const contactsBy = new Map(); const formBy = new Map(); const deadBy = new Map();
  // R86: the prospect's own SITE, from the about / contact / home pages this run already fetched for contacts — read by the competitor
  // test next to the prospect page, so a provider selling our services in our market is refused whatever its article is about
  const siteBy = new Map();
  for (const { r, x } of second.filter(o => o.r.site_id === sid)) {
    const html = htmlOf(x); const st = statusOf(x);
    if (r.kind === 'contact' && html && st < 400 && !LK.challenge(st, html)) { const sb = siteBy.get(r.prospect_domain) || { text: '', pages: [] }; if (sb.text.length < 60000) { sb.text += ' ' + LK.text(html).slice(0, 30000); sb.pages.push(String(r.url || '').replace(/^https?:\/\/(www\.)?/i, '')); } siteBy.set(r.prospect_domain, sb);
      const l = contactsBy.get(r.prospect_domain) || []; l.push(...OK.contactsIn(html, r.prospect_domain, r.url)); contactsBy.set(r.prospect_domain, l); const f = OK.contactForm(html, r.url); if (f && !formBy.has(r.prospect_domain)) formBy.set(r.prospect_domain, f); }
    if (r.kind === 'outbound') { const e = errOf(x); const dead = st === 404 || st === 410 || /ENOTFOUND|NXDOMAIN|EAI_AGAIN.*ENOTFOUND|certificate has expired/i.test(e);
      if (dead) { const l = deadBy.get(r.prospect_domain) || []; l.push({ url: r.url, anchor: r.anchor, status: st || 'no DNS', on_page: r.on_page }); deadBy.set(r.prospect_domain, l); } }
  }
  const siteOf = (dom) => { const sb = siteBy.get(dom); return sb ? { site_text: sb.text, site_pages: sb.pages, country: p.country || '', country_iso: p.country_iso || '' } : { country: p.country || '', country_iso: p.country_iso || '' }; };
  for (const { r, x } of pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'prospect')) {
    const stored = myProspects.find(y => y.prospect_domain === r.prospect_domain && y.type === r.type) || {};
    // R3-P1 (spec item 2): a lost link whose page is gone (or now sends visitors to another site) is asked where it moved: the 404 is the
    // evidence, not a refusal, and what that address serves now (another site's page) is never judged as theirs
    const lostRow = r.type === 'lost' ? myLedger.find(l => l.ref_domain === r.prospect_domain) : null; const goneLost = LBL.isGone(lostRow);
    const html = goneLost ? '' : htmlOf(x); const st = statusOf(x); const e = errOf(x);
    const o = { prospect_domain: r.prospect_domain, type: r.type, page_url: r.url, score: Number(stored.score) || 0, checks: {}, country: OK.countryOf(r.prospect_domain) };
    const isNew = !stored.prospect_domain;
    if (linking.has(LK.refKey(r.prospect_domain)) && !(r.only && r.type === 'lost')) {   // already links to us (the Backlink Monitor marks it won)
      if (r.only) outreach_rows.push(base({ ...o, status: 'not_fit', fit_reason: 'this site already links to you: there is nothing to ask', reason_code: 'already_linked', page_title: r.title || '', checks: { reasons: ['already links to you'], only: true } }));   // R3-P2: the person who asked gets the reason
      continue; }
    let reasons = [];
    if (OK.isGov(r.prospect_domain)) reasons.push('government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)');
    if (goneLost ? /ENOTFOUND|NXDOMAIN|EAI_AGAIN|ECONNREFUSED/i.test(e) : ((!html && e) || st === 404 || st === 410)) reasons.push(st && !goneLost ? 'their page answers ' + st : 'their site does not answer');
    const blocked = !!html && LK.challenge(st, html);
    const facts = html && !blocked ? LK.pageFacts(html, x.headers, r.url) : {};
    if (html && !blocked) { reasons.push(...OK.sellSignals(html, facts, { title: r.title, url: r.url, domain: r.prospect_domain }));
      const lang = String(facts.lang || '').slice(0, 2).toLowerCase(); const L = String(p.language_code || 'en').slice(0, 2).toLowerCase();
      if (lang && lang !== L && !(lang === 'ar' && /^(AE|SA|QA|KW|BH|OM|EG|JO)$/.test(p.country_iso || ''))) reasons.push('page in another language (' + lang + ')'); }   // Arabic pages in Arab markets are fine for an English pitch
    const t = html && !blocked ? LK.text(html) : '';
    o.page_title = facts.title || (lostRow && lostRow.page_title) || r.title || stored.detail || '';
    if (html && !blocked) o.checks.heads = [...String(html).slice(0, 400000).matchAll(/<h[1-3][^>]*>([\s\S]{3,300}?)<\/h[1-3]>/gi)].map(m => LK.ent(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 140)).filter(Boolean).slice(0, 12);   // R2-10: what their page says, for the draft gate's quote check
    // the evidence a first line can quote
    let evidence = '';
    if (r.type === 'broken' && r.dead_url) { const at = html.indexOf(r.dead_url.replace(/^https?:/, '')); if (html && at < 0 && !blocked) reasons.push('the dead link is no longer on their page');
      evidence = 'Dead link on their page: "' + (r.dead_anchor || r.dead_url) + '" → ' + r.dead_url + (at >= 0 ? ' — ' + LK.contextAt(html, at, 120) : ''); o.checks.dead = { url: r.dead_url, anchor: r.dead_anchor, competitor: r.competitor }; }
    const dead = (deadBy.get(r.prospect_domain) || []).filter(d => !LK.sameSite(LK.hostOf(d.url), p.domain));
    // R3-P1 (spec item 4): the dead-link angle only when one of our inner pages covers what the dead link was about (LBL.deadFits)
    if (dead.length && !o.checks.dead) { o.checks.dead = dead[0]; if (['resource', 'gap', 'comp_new'].includes(r.type) && !evidence && LBL.deadFits(OK, dead[0], p.pages, df, docs.length, p.home, brandText, p.domain)) { evidence = 'Dead link on their page: "' + (dead[0].anchor || dead[0].url) + '" → ' + dead[0].url + ' (' + dead[0].status + ')'; o.checks.angle = 'broken'; } }   // on a list or a mention the ask stays "add us"
    if (!evidence && r.type === 'lost' && lostRow) { evidence = LBL.lostEvidence(lostRow); o.checks.lost = { reason: String(lostRow.lost_reason || ''), from_url: String(lostRow.from_url || ''), anchor: String(lostRow.anchor || '').slice(0, 120), last_seen: String(lostRow.last_seen || '').slice(0, 10) }; if (goneLost) o.checks.angle = 'lost_moved'; }   // R3-P1
    if (!evidence && r.type === 'mention' && t) { const bn = OK.brandIn(t, p.brand_names, p.domain); const i = bn ? t.search(OK.nameRe(bn)) : -1;   // TR28-G M31: a short name (Tech&) never names you alone
      const om = i < 0 ? LBP.ownerMention(t, p.owner_name, { brand_res: (p.brand_names || []).map(b => OK.nameRe(b).source), topics: [...(p.topics || []), ...(p.services || [])] }) : null;   // R3-P2 (item 3): the owner named by name, with the business or a topic beside it
      if (i < 0 && !om && !blocked) reasons.push('the page does not name you: only a phrase like your name, or a scan error, matched'); if (i >= 0) evidence = 'They name you: "…' + t.slice(Math.max(0, i - 140), i + 160).trim() + '…"';
      if (om) { evidence = 'They name ' + p.owner_name + ': "…' + om.context.trim() + '…"'; o.checks.mention_by = om.by; } o.checks.mention_context = i >= 0 ? t.slice(Math.max(0, i - 300), i + 300) : om ? om.context : ''; }
    if (!evidence && t) { const named = comp.filter(c => t.toLowerCase().includes(c.split('.')[0])); const sent = t.split(/(?<=[.!?])\s+/).find(s => s.length > 40 && s.length < 400 && OK.proseQuote(s) && OK.fit(s, topicText, df, docs.length) >= 0.3);   // TR28-G L22: never a menu
      evidence = [named.length ? 'Names ' + named.join(', ') : '', sent ? '"' + sent.trim().slice(0, 300) + '"' : ''].filter(Boolean).join(' — '); o.checks.competitors_named = named; }
    if (!evidence) evidence = stored.detail || '';
    o.evidence = evidence;
    // topic fit (their page vs our topics); a low match is a note, not a refusal — the writer decides with the evidence
    o.fit = t ? OK.fit(o.page_title + ' ' + t.slice(0, 4000), topicText, df, docs.length) : (blocked ? 0.3 : 0);
    const siteFit = t ? Math.max(o.fit, svcFit(o.page_title + ' ' + t.slice(0, 4000))) : o.fit; o.checks.site_fit = siteFit;
    o.fit_reason = blocked ? 'their page blocks automated reading: check it yourself' : 'topic match ' + Math.round(o.fit * 100) + '%' + (facts.noindex ? ' · page is noindex (no search value)' : '');
    o.language = String(facts.lang || '').slice(0, 5);
    // ---- D13: who is never pitched (live 2026-10-11: competitors, bare homepages, mailbox providers and contact databases were) ----
    const bad = OK.badHost(r.prospect_domain); if (bad) reasons.push(bad);
    const junk = junkWhy(r.prospect_domain); if (junk) reasons.push(junk);   // BL-B: a farm never becomes a prospect
    // CR17-E (195): a job listing, too little authority, the index's spam score (the data the run already has; nothing new is bought)
    if (r.type === 'resource' && html && !OK.isResourcePage(o.page_title, r.url, t, facts.outbound_domains, blocked)) reasons.push('not a resource page: it does not list other sites\' pages, so there is no list to add you to');   // TR28-G M31: news, jobs, a staff profile
    if (!bad && LK.isJobBoard(r.url, o.page_title)) reasons.push('a job listing (' + r.prospect_domain + '): nobody there adds a link');
    const weak = OK.lowAuthority(r.rank || stored.rank); if (weak) reasons.push(weak);
    if (Number(stored.spam_score) >= 30) reasons.push('a spam score of ' + Math.round(Number(stored.spam_score)) + ' of 100 in the link index');
    const onlyHome = OK.homepageOnly(r.type, r.url); if (onlyHome) reasons.push(onlyHome);
    const competing = OK.sellsSame({ type: r.type, domain: r.prospect_domain, competitors: p.competitors, serp_rivals: p.serp_rivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [], title: o.page_title, text: t, terms: sellTerms, url: r.url, fit: o.fit, page_html: html && !blocked ? html : '', ...siteOf(r.prospect_domain) });   /* C-8 leftover (F-L): the page itself, for its own menu and sales buttons */   // R4: a SERP rival counts as a competitor; R21: the page's URL and the topic match it just measured
    if (competing) reasons.push(competing);
    // R2-E1 (contract 7): the page evidence that the "competitor" is a directory listing companies like the client (read here, decided in 6d)
    if (competing && html && !blocked) { const dv = LBD.directory(html, { domain: r.prospect_domain, url: r.url }); if (dv.ok) o.checks.directory = { why: dv.why, entries: dv.entries, free: dv.free, sponsor_only: !!dv.sponsor_only, sample: dv.sample, at: iso }; }
    if (!weAreAccredited && OK.accreditedList(o.page_title + ' ' + r.url))   // the page IS such a list (its title / address says so); a page that merely names accredited providers is fine
      reasons.push('a list of accredited / approved providers: you get on it by applying with the accreditation, and the facts on file do not say you hold one (asking to be added claims it)');
    // contacts: the page itself + author / contact / about pages
    const cands = [...(html && !blocked ? OK.contactsIn(html, r.prospect_domain, r.url) : []), ...(contactsBy.get(r.prospect_domain) || [])];
    if (stored.contact_email && !cands.some(c => c.email === stored.contact_email)) cands.push({ email: stored.contact_email, kind: OK.kindOf(stored.contact_email), own: LK.sameSite(stored.contact_email.split('@')[1], r.prospect_domain), w: 2, source_url: stored.contact_url || '' });
    o.contacts = OK.rankContacts(cands); o.contact_form_url = o.contacts.length ? '' : (formBy.get(r.prospect_domain) || '');
    // our page and the link text
    const toCanon = (u) => { const hit = (p.pages || []).find(x => pathKey(x.url) === pathKey(u)); return hit ? hit.url : u; };   // D13 / D15: the page we ask them to link to is the one on our canonical host, not the host an old ledger row stored
    // R3-P1: a dead-link pitch through LBL.brokenPick (35% topic match with an inner page, never the homepage); a lost link asks for our page
    // as before, or where the redirect to add sends it when that page is gone
    const brk = o.checks.angle === 'broken' || r.type === 'broken';
    const tgArgs = { type: r.type === 'ai_source' && /list|best|top/i.test(o.page_title) ? 'ai_list' : (brk ? 'broken' : r.type), text: o.page_title + ' ' + evidence, topics: p.topics.slice(0, 2).join(' '), dead_text: o.checks.dead ? LBL.deadText(o.checks.dead) : '', to_url: lostRow ? toCanon(LBL.lostTarget(lostRow, stored, redirPairs)) : '' };
    const tg = brk ? LBL.brokenPick(OK, tgArgs, p.pages, df, docs.length, p.home, brandText, p.domain) : OK.pickTarget(tgArgs, p.pages, df, docs.length, p.home, brandText, p.domain);
    o.target_url = tg.url; o.target_reason = tg.reason; o.anchor_hint = tg.anchor; o.anchor_text = tg.anchor_text || '';
    // R3-P2 (item 3): a mention asks for OUR page it is about (the words around it, a 40% topic match), else the homepage; the link text stays the brand
    if (r.type === 'mention' && t) { const mt = LBP.mentionTarget(o.checks.mention_context || evidence, p.pages, (a, b) => OK.fit(a, b, df, docs.length), p.home);
      const pg = (p.pages || []).find(x => x.url === mt.url) || { url: mt.url, title: mt.title }; const a = OK.anchorText('brand', pg, brandText, p.domain);
      o.target_url = mt.url; o.target_reason = mt.reason; o.anchor_hint = a.kind; o.anchor_text = a.text; o.checks.mention_fit = mt.fit; }
    // R3-P2 (contract 9): the page of ours the person chose, when it is one of our pages
    // R3-6 (review of round 3): a published data report / free tool is usually in no inventory until the weekly sitemap read; its address is
    // kept when it is on this site's own host (www or not) AND is the published_url of this site's seo_data_reports row, or answered 200 in
    // this run's own reading. Anything else falls back to the page picked above.
    const assetPage = (u) => { if (!/^https?:\/\//i.test(String(u || '')) || !LK.sameSite(LK.hostOf(u), p.domain)) return null;
      const rep = dataReports.find(x => x.site_id === sid && String(x.published_url || '').trim() && pathKey(x.published_url) === pathKey(u));
      const read = !rep && [...pagesRead, ...second].some(o => o.r.site_id === sid && pathKey(o.r.url) === pathKey(u) && statusOf(o.x) === 200);
      return rep ? { url: String(rep.published_url).trim(), title: String(rep.title || '').slice(0, 160), kind: 'asset' } : read ? { url: String(u).trim(), title: '', kind: 'asset' } : null; };
    if (r.only && only && only.target_url) { const pg = (p.pages || []).find(x => pathKey(x.url) === pathKey(only.target_url)) || assetPage(only.target_url);
      if (pg) { const a = OK.anchorText(o.anchor_hint && o.anchor_hint !== 'as before' ? o.anchor_hint : 'brand', pg, brandText, p.domain); o.target_url = pg.url; o.target_reason = 'the page you chose'; o.anchor_hint = a.kind; o.anchor_text = a.text; tg.hold = ''; } }
    // CR17-E (195): the topic floor for "link to our page" pitches is 40% of the site's topics or one of its services (a list page asks
    // "add us", so it keeps no floor); a dead-link pitch keeps 15%
    // R3-17 (review of round 3): a data report / free tool pitch needs the off-topic floor (25%) like the other kinds of pitch
    const floor = r.type === 'broken' ? 0.15 : ['data_report', 'tool'].includes(r.type) ? OK.OFF_TOPIC : (OK.TOPIC_FLOOR_TYPES.has(r.type) && !(r.type === 'ai_source' && OK.isRoundup({ title: o.page_title, url: r.url }))) ? OK.TOPIC_FLOOR : 0;
    if (!blocked && t && floor && siteFit < floor) reasons.push('off topic for you (' + Math.round(siteFit * 100) + '% match with your topics and services, ' + Math.round(floor * 100) + '% needed)');
    if (isNew) o.score = Math.round(100 * (LIKELY[r.type] || 0.3) * (0.4 + 0.6 * Math.min(1, o.fit + 0.2)) * (r.rank ? Math.min(1.2, 0.6 + Number(r.rank) / 600) : 1));
    else if (airOn && r.type === 'ai_source' && String(stored.origin || '') === 'ai_rank') { const pAir = Math.min(0.95, Math.max(0.01, (Number(stored.score) || 0) / 100));   // AIR P6: AI ranking's probability, not the flat 0.35
      o.score = Math.round(100 * pAir * (0.4 + 0.6 * Math.min(1, o.fit + 0.2))); o.checks.air = { p: pAir, basis: 'AI ranking\'s estimate that this placement gets you named (its stored score)' }; }
    o.status = reasons.length ? 'not_fit' : tg.hold ? 'held' : (o.contacts.length ? 'ready' : 'needs_contact');   // CR17-E: no page of ours on their topic -> held, never the homepage
    o.checks.reasons = reasons; o.checks.page_status = st || (e ? 'error' : ''); o.checks.blocked = blocked; o.checks.noindex = !!facts.noindex;
    if (o.status === 'not_fit') o.fit_reason = reasons.join('; ');
    if (o.status === 'held') { o.fit_reason = tg.reason; o.checks.held = tg.hold; }
    outreach_rows.push(base(o));
    if (isNew && o.status !== 'not_fit') prospect_rows.push(newProspect({ ...o, rank: r.rank || 0, detail: r.type === 'broken' ? 'Links to ' + (r.competitor || 'a competitor') + "'s dead page " + r.dead_url : r.type === 'resource' ? 'Resource page on "' + (r.topic || p.topics[0] || '') + '": ' + o.page_title : o.page_title, origin: r.type === 'broken' ? 'dfs' : 'web' }));
  }
  // ---- 2b. prospects nobody can be written to, refused without reading their site (D13): a mailbox provider, a contact database, a CDN,
  //      a statistics page, a government portal or a declared competitor. The Backlink Monitor and AI Growth keep finding them. ----
  for (const x of myProspects.filter(x => (x.status || 'new') === 'new' && x.type !== 'reclaim' && !String(x.retired_at || '').trim()   // CR17-F: a prospect retired with its AI question is never offered
      && !outreach_rows.some(o => o.prospect_domain === x.prospect_domain && o.type === x.type)
      && !myOutreach.some(o => o.prospect_domain === x.prospect_domain && o.type === x.type && o.status === 'drafted'))) {
    const why = OK.badHost(x.prospect_domain) || junkWhy(x.prospect_domain)   // BL-B: a farm in our own link data, refused without reading it
      || (OK.isGov(x.prospect_domain) ? 'government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)' : '')
      // CR17-E (195): a platform (a post there belongs to whoever wrote it: never "a competitor"), a job listing, too little authority, the index's spam score
      || (OK.PLATFORM.test(x.prospect_domain) ? OK.PLATFORM_WHY(LK.regDomain(x.prospect_domain) || x.prospect_domain) : '')
      || (LK.isJobBoard(x.source_url || x.prospect_domain, x.detail) ? 'a job listing (' + x.prospect_domain + '): nobody there adds a link' : '')
      || OK.lowAuthority(x.rank) || (Number(x.spam_score) >= 30 ? 'a spam score of ' + Math.round(Number(x.spam_score)) + ' of 100 in the link index' : '')
      || OK.sellsSame({ type: x.type, domain: x.prospect_domain, competitors: p.competitors, serp_rivals: p.serp_rivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [], title: x.detail || '', url: x.page_url || '', terms: sellTerms, ...siteOf(x.prospect_domain) });   // R4 / R21; R86: their own site, when this run read it
    if (!why) continue;
    outreach_rows.push(base({ prospect_domain: x.prospect_domain, type: x.type, status: 'not_fit', score: Number(x.score) || 0, fit: 0, fit_reason: why,
      page_url: x.source_url || '', page_title: String(x.detail || '').slice(0, 140), evidence: String(x.detail || ''), country: OK.countryOf(x.prospect_domain), checks: { reasons: [why], read: false } }));
  }
  // ---- 2c. L5: podcast shows that take guests (free; the show's own website came from its RSS feed and was fetched this run) ----
  // A guest appearance earns an editorial link from the show's own page, and only the owner can accept the invitation. A show is pitched
  // only when it is on our topics, still publishing, says somewhere that it takes guests, and has a contact on its OWN domain: an address
  // on a podcast platform or a free mailbox belongs to nobody we can write to about the show.
  for (const { r, x } of second.filter(o => o.r.site_id === sid && o.r.kind === 'podcast_site')) {
    if (linking.has(LK.refKey(r.prospect_domain))) continue;
    if (outreach_rows.some(o => o.prospect_domain === r.prospect_domain && o.type === 'podcast')) continue;
    const stored = myProspects.find(y => y.prospect_domain === r.prospect_domain && y.type === 'podcast') || {};
    const html = htmlOf(x); const st = statusOf(x); const e = errOf(x);
    const blocked = !!html && LK.challenge(st, html);
    const facts = html && !blocked ? LK.pageFacts(html, x.headers, r.url) : {};
    const t = html && !blocked ? LK.text(html) : '';
    const reasons = [];
    if ((!html && e) || st === 404 || st === 410) reasons.push(st ? "the show's site answers " + st : "the show's site does not answer");
    if (html && !blocked) reasons.push(...OK.sellSignals(html, facts));
    const bad = OK.noPitch(r.prospect_domain, { title: r.show_title, accredited: weAreAccredited }); if (bad) reasons.push(bad);
    const competing = OK.sellsSame({ type: 'podcast', domain: r.prospect_domain, competitors: p.competitors, serp_rivals: p.serp_rivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [] }); if (competing) reasons.push(competing);
    const fit = OK.fit([r.show_title, r.summary, t.slice(0, 3000)].join(' '), topicText, df, docs.length);
    // R27 (2026-10-14): "Alchemy Uncensored" was offered to the owner at a 29% match. A guest appearance is the owner's own hour, so the
    // show has to be on our topics by more than the 25% that qualifies a page for a link (PC.MIN_FIT).
    if (fit < PC.MIN_FIT) reasons.push('the show is off your topics (' + Math.round(fit * 100) + '% match; a guest appearance needs at least ' + Math.round(PC.MIN_FIT * 100) + '%)');
    const quiet = PC.stale(r.last_episode, now); if (quiet) reasons.push('no new episode for ' + quiet + ' days: the show looks finished');
    // R27: the quote comes from the show's OWN description (the feed), and only then from its website, read as prose - the live report
    // quoted `"b-0"> Efficient Hiring Process …`, an attribute fragment from an unrelated page of the site.
    const fromFeed = r.guest_strength ? { ok: true, strength: r.guest_strength, quote: PC.cleanQuote(r.guest_quote), from: 'the show’s own description' } : { ok: false, strength: '', quote: '' };
    const own = t ? { ...PC.guestSignal([PC.prose(t).slice(0, 20000)]), from: 'the show’s website' } : { ok: false, strength: '', quote: '' };
    const guest = PC.pickSignal(fromFeed, own);
    if (!guest.ok) reasons.push('nothing on the show or in its feed says it takes guests: not pitched');
    const cands = [...(html && !blocked ? OK.contactsIn(html, r.prospect_domain, r.url) : []), ...(contactsBy.get(r.prospect_domain) || [])];
    if (r.owner_email) cands.push({ email: String(r.owner_email).toLowerCase(), kind: OK.kindOf(r.owner_email), own: LK.sameSite(String(r.owner_email).split('@')[1] || '', r.prospect_domain), w: 2, source_url: r.feed_url || '' });
    const contacts = OK.rankContacts(cands);
    const form = contacts.length ? '' : (formBy.get(r.prospect_domain) || OK.contactForm(html, r.url) || '');
    if (!reasons.length && !contacts.length && !form) reasons.push('no contact on the show’s own domain (' + r.prospect_domain + '): the address it publishes is on a podcast platform or a free mailbox, so there is nobody to write to about the show');
    const o = { prospect_domain: r.prospect_domain, type: 'podcast', page_url: r.url, page_title: String(r.show_title || facts.title || '').slice(0, 140), fit,
      fit_reason: reasons.length ? reasons.join('; ') : 'a show on your topics (' + Math.round(fit * 100) + '% match) that ' + (guest.strength === 'invites' ? 'invites guests' : 'runs interviews'),
      evidence: [r.show_title ? '“' + r.show_title + '”' + (r.show_author ? ' by ' + r.show_author : '') : '', r.episodes ? r.episodes + ' episodes' : '', r.last_episode ? 'last episode ' + r.last_episode : '',
        guest.quote ? 'They say (' + (guest.from || 'the show’s own description') + '): "' + PC.cleanQuote(guest.quote, 220) + '"' : ''].filter(Boolean).join(' · ').slice(0, 500),
      contacts, contact_form_url: form, country: OK.countryOf(r.prospect_domain), language: String(facts.lang || '').slice(0, 5),
      target_url: p.home, target_reason: 'a guest appearance names the business: the homepage', anchor_hint: 'brand',
      score: Math.round(100 * LIKELY.podcast * (0.4 + 0.6 * Math.min(1, fit + 0.2)) * (guest.strength === 'invites' ? 1.2 : 1)),
      checks: { reasons, guest: guest.strength, guest_quote_from: guest.quote ? (guest.from || '') : '', episodes: r.episodes || 0, last_episode: r.last_episode || '', feed: r.feed_url || '', platform: r.platform_url || '', page_status: st || (e ? 'error' : ''), blocked } };
    o.status = reasons.length ? 'not_fit' : (contacts.length ? 'ready' : 'needs_contact');
    outreach_rows.push(base(o));
    if (!stored.prospect_domain && o.status !== 'not_fit') prospect_rows.push(newProspect({ ...o, detail: 'Podcast: ' + String(r.show_title || r.prospect_domain) + (r.episodes ? ' (' + r.episodes + ' episodes)' : ''), origin: 'podcast' }));
  }
  // ---- 3. our old URLs that now 404 (Wayback) → a redirect to the closest live page ----
  for (const { r, x } of pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'wayback_check')) {
    const st = statusOf(x); if (st !== 404 && st !== 410) continue;
    const words = String(r.url).replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ');
    const best = p.pages.filter(pg => pg.kind !== 'home').map(pg => ({ pg, f: OK.fit(words, [pg.title, pg.keyword, pg.url.replace(/[\/_.-]+/g, ' ')].join(' '), df, docs.length) })).sort((a, b) => b.f - a.f)[0];
    fixes.push({ from: r.url, to: best && best.f >= 0.3 ? best.pg.url : p.home, archived_at: r.archived_at, status: st });
  }
  for (const f of fixes.slice(0, 30)) outreach_rows.push(base({ prospect_domain: LK.normUrl(f.from), type: 'redirect',   /* one row per old URL */ status: 'fix', page_url: f.from, target_url: f.to, target_reason: 'answered ' + f.status + '; archived ' + String(f.archived_at).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'), evidence: 'Add a 301 redirect from ' + f.from + ' to ' + f.to + ' (links and bookmarks to the old URL keep working).', checks: { kind: 'wayback' } }));
  // ---- 3b. B11-2 (2026-10-15, benchmark area 11): the links already won, read again on their own page ----------------------
  // A link won through outreach was proven exactly once — at the moment of the reply — and then nothing looked at it again. When no
  // crawler indexes the linking page (the normal case for a small site's first links) it never enters the backlink ledger either, so
  // the Backlink Monitor's weekly re-check never reaches it: the links the customer worked hardest for were the ones nobody verified
  // twice, while "Links won" went on counting them for ever. Criterion 4C.7 is "confirmed live by our own check, THEN monitored"
  // (INVARIANTS rule 4: a record says a thing exists only while the thing exists).
  // The state machine, which is the whole point:
  //   found                      -> `live`, the miss count back to 0
  //   missing / gone             -> a miss. ONE miss is `at_risk`, never a loss; TWO readings in a row make it `lost` (the peppol.org
  //                                 rule: one reading is not evidence, and a page can come back)
  //   blocked / JavaScript shell / fetch error -> `not_checked`, the miss count UNTOUCHED (INVARIANTS rule 3: a call that failed is
  //                                 evidence we do not have, and nothing may be concluded from it — a bot wall is not a removed link)
  // Only a confirmed loss moves the prospect off `won`, and it carries the date it was won and the reason it is no longer there.
  const won_checks = [];
  // CR17-E (client report 2026-11-17, build section 195): every reading goes through the one won rule (LK.wonCheck): a site we wrote to
  // (`claim`) becomes won when our reading finds a link on a page that passes the junk gates; a stored "won" whose page is a job listing,
  // a profile or a farm, or that nobody was written to, is taken off won with the reason (it was a domain collision, not a win)
  const farmMap = LK.footprints(myLedger, { domain: p.domain, brands: p.brand_names || [] });
  for (const { r, x } of pagesRead.filter(o => o.r.site_id === sid && (o.r.kind === 'won' || o.r.kind === 'claim'))) {
    if (outreach_rows.some(o => o.prospect_domain === r.prospect_domain && o.type === r.type)) continue;
    const stored = myOutreach.find(o => o.prospect_domain === r.prospect_domain && o.type === r.type) || {};
    let ck = {}; try { ck = JSON.parse(stored.checks_json || '{}') || {}; } catch (e) { ck = {}; }
    const before = ck.won || {};
    const v = LK.verify(x, p.domain, { url: r.url });
    const prow = myProspects.find(y => y.prospect_domain === r.prospect_domain && y.type === r.type) || {};
    const wc = LK.wonCheck({ prospect: { ...prow, prospect_domain: r.prospect_domain, contacted_at: prow.contacted_at || r.contacted_at || '' }, reading: { ...v, url: r.url }, site: p.domain, farms: farmMap, now: iso });
    if (r.kind === 'claim') {   // not won yet: only a found, clean link on a site we wrote to changes anything
      if (!wc.won) continue;
      // FX-LINKS (review R2): a claim is a site we wrote to, a person's "won" our check had not confirmed yet (M2: its won date is kept), or a
      // lost link that came back (M1: won again). L2: the outreach row always carries its own keys (a site contacted outside the Link Builder
      // has no stored row, and an upsert with empty keys would land on no prospect at all).
      const was = String(prow.status || 'contacted'); const wonAt = was === 'won' && prow.won_at ? String(prow.won_at) : iso;
      const why = was === 'lost' ? 'our check found your link on their page again' : 'our check found your link on their page';
      const wonCk = { url: r.url, at: iso, state: 'live', misses: 0, verify: v.verify, rel: v.rel || '', placement: v.placement || '', anchor: String(v.anchor || '').slice(0, 120), why, won_at: wonAt, was };
      won_checks.push({ prospect_domain: r.prospect_domain, type: r.type, ...wonCk, new_win: was !== 'won' });
      outreach_rows.push(base({ ...stored, prospect_domain: r.prospect_domain, type: r.type, contacts: (() => { try { return JSON.parse(stored.contacts_json || '[]'); } catch (e) { return []; } })(), status: stored.status || 'drafted', checks: { ...ck, won: wonCk } }));
      if (prow.prospect_domain) prospect_rows.push({ ...prow, status: 'won', won_at: wonAt, verified_at: iso, last_seen: iso, note: LK.noteWith(prow.note, (was === 'lost' ? 'won again ' : 'won ') + day + ': our check found your link on ' + r.url) });
      continue;
    }
    if (v.verify === 'found' && !wc.won) {   // a "won" that is not one: a junk page, or nobody was written to
      const status = wc.state === 'already_links' ? 'linked' : 'low_value';
      won_checks.push({ prospect_domain: r.prospect_domain, type: r.type, url: r.url, at: iso, state: 'not_won', misses: 0, verify: v.verify, rel: v.rel || '', placement: v.placement || '', anchor: '', why: wc.reason, won_at: String(r.won_at || ''), was: before.state || '' });
      if (prow.prospect_domain) prospect_rows.push({ ...prow, status, won_at: '', verified_at: '', last_seen: iso, note: LK.noteWith(prow.note, 'not a won link: ' + wc.reason + ' (corrected ' + day + ')') });
      continue;
    }
    const readable = ['found', 'missing', 'gone'].includes(v.verify);
    const misses = v.verify === 'found' ? 0 : readable ? (Number(before.misses) || 0) + 1 : (Number(before.misses) || 0);
    const state = v.verify === 'found' ? 'live' : !readable ? 'not_checked' : misses >= 2 ? 'lost' : 'at_risk';
    const why = v.verify === 'found' ? (v.rel === 'follow' ? 'the link is on the page' : 'the link is on the page, marked ' + v.rel)
      : v.verify === 'gone' ? 'their page answered ' + (v.status || 'nothing') + ': the page itself is gone'
      : v.verify === 'missing' ? 'their page no longer carries a link to you'
      : v.verify === 'blocked' ? 'their site blocks automatic checks, so this was not read'
      : v.verify === 'js' ? 'their page needs JavaScript to show its links, so this was not read'
      : 'their page could not be read (' + String(v.error || v.status || 'no answer').slice(0, 80) + ')';
    const w = { url: r.url, at: iso, state, misses, verify: v.verify, rel: v.verify === 'found' ? v.rel : '', placement: v.verify === 'found' ? v.placement : '',
      anchor: v.verify === 'found' ? String(v.anchor || '').slice(0, 120) : '', why, won_at: String(r.won_at || ''), was: before.state || '' };
    won_checks.push({ prospect_domain: r.prospect_domain, type: r.type, ...w });
    outreach_rows.push(base({ prospect_domain: r.prospect_domain, type: r.type, status: stored.status || 'won', score: Number(stored.score) || 0, fit: Number(stored.fit) || 0,
      fit_reason: state === 'live' ? 'the link is live (checked ' + day + ')' : state === 'not_checked' ? 'the link could not be checked: ' + why : why,
      checks: { ...ck, won: w }, page_url: r.url, page_title: stored.page_title || '', evidence: stored.evidence || '', contacts: [], contact_form_url: stored.contact_form_url || '',
      country: stored.country || '', language: stored.language || '', target_url: v.verify === 'found' ? (v.to_url || stored.target_url || '') : (stored.target_url || ''),
      target_reason: stored.target_reason || '', anchor_hint: stored.anchor_hint || '', sequence_json: stored.sequence_json || '', deadline: stored.deadline || '', drafted_at: stored.drafted_at || '' }));
    if (state === 'lost') { const pr = myProspects.find(y => y.prospect_domain === r.prospect_domain && y.type === r.type);
      if (pr) prospect_rows.push({ ...pr, status: 'lost', last_seen: iso, verified_at: iso, note: LK.noteWith(pr.note, 'won ' + String(r.won_at || '').slice(0, 10) + ', gone by ' + day + ': ' + why) }); }
  }
  // ---- 4. the listings checklist ----
  // R3-P5 (item 11, 2026-12-11): brand links. A profile the person marked listed / submitted with its address is read every run (LB Page
  // Requests `listing_recheck`), so "I'm listed" becomes linked (with its rel) the next run our own reading finds the link. The AI visibility
  // "Named" share is recorded at the reading on or before the day it was marked listed (named_before) and at the first reading 4+ weeks after
  // it went linked (named_after): a record next to it, never a claim that the profile caused a change.
  const visRows = rows('Load AI Visibility (LB)');
  const recheckOf = (lid) => { const o = pagesRead.find(y => y.r.site_id === sid && y.r.kind === 'listing_recheck' && y.r.listing_id === lid); if (!o) return null;
    const h = htmlOf(o.x), st = statusOf(o.x); const blocked = !h || LK.challenge(st, h) || (st >= 400 && st !== 404 && st !== 410);
    const v = blocked ? { verify: 'blocked' } : LK.verify(o.x, p.domain, { url: o.r.url });
    return { blocked, status: st, links_us: v.verify === 'found', rel: v.verify === 'found' ? (v.rel || 'follow') : '', gone: st === 404 || st === 410, url: o.r.url }; };
  const brandTrack = (old, status) => { const was = String(old.status || '');
    const listed_at = String(old.listed_at || '').trim() || (['listed', 'linked'].includes(status) && !['listed', 'linked'].includes(was) ? iso : '');
    const linked_at = String(old.linked_at || '').trim() || (status === 'linked' ? iso : '');
    let named_before = old.named_before, named_before_at = String(old.named_before_at || '');
    if ((named_before === '' || named_before == null) && listed_at) { const r = LBB.namedAt(visRows, sid, listed_at, 'before'); if (r) { named_before = r.rate; named_before_at = r.at; } }
    let named_after = old.named_after, named_after_at = String(old.named_after_at || '');
    if ((named_after === '' || named_after == null) && linked_at && status === 'linked') { const due = new Date(Date.parse(linked_at) + LBB.AFTER_DAYS * 864e5).toISOString();
      if (due <= iso) { const r = LBB.namedAt(visRows, sid, due, 'after'); if (r) { named_after = r.rate; named_after_at = r.at; } } }
    return { listed_at, linked_at, named_before: named_before === '' || named_before == null ? null : Number(named_before), named_before_at, named_after: named_after === '' || named_after == null ? null : Number(named_after), named_after_at }; };
  if (!p.due.listings) {   // not the monthly checklist: only the profiles the person gave us, read again
    for (const old of listingRows.filter(y => y.site_id === sid && ['listed', 'submitted', 'linked'].includes(String(y.status || '')))) {
      // R3-4 (review of round 3): an address that is not a public web address was never requested (LB Page Requests); the row says why
      // (written once: the status and our last reading stay as they were)
      const badUrl = /^https?:\/\//i.test(String(old.profile_url || '')) ? LBB.profileUrlProblem(old.profile_url) : '';
      if (badUrl) { if (!String(old.why || '').startsWith(badUrl)) listing_rows.push({ ...Object.fromEntries(Object.entries(old).filter(([k]) => !['id', 'createdAt', 'updatedAt'].includes(k))), site_id: sid, domain: p.domain,
        why: (badUrl + ' · ' + String(old.why || '').replace(/^we do not open this profile address[^·]* · /, '')).slice(0, 1000) }); continue; }
      const rc = recheckOf(old.listing_id); if (!rc) continue;   // R3-18: not due this run (read once a month): the row stays as it is
      const r = LBB.recheck(old, rc); const status = r.status || String(old.status || '');
      listing_rows.push({ ...Object.fromEntries(Object.entries(old).filter(([k]) => !['id', 'createdAt', 'updatedAt'].includes(k))), site_id: sid, domain: p.domain, status, rel: status === 'linked' ? (r.rel || old.rel || '') : (old.rel || ''),
        why: (r.evidence + ' · ' + String(old.why || '').replace(/^(your profile links to your website \(checked by us\)|we read your profile and found no link[^·]*|the platform blocks automatic checks[^·]*|the profile address answered[^·]*|we do not open this profile address[^·]*) · /, '')).slice(0, 1000),
        checked_at: iso, ...brandTrack(old, status) });
    }
  }
  if (p.due.listings) {
    const selfHtml = pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'self').map(o => htmlOf(o.x)).join(' ');
    const kind = siteKind(p.profile.business_type, p.topics.join(' '), airOn ? { air: true } : undefined);   // AIR P6: the service-firm directories on `on` websites only
    for (const l of listingsFor(kind, p.country_iso, topicText, LK.text(selfHtml), { air: airOn, markets: p.markets_iso || [], city: [p.profile.city, p.profile.region].filter(Boolean).join(' ') })) {   // B45: + the curated directories of the site's country, markets and category
      const old = listingRows.find(y => y.site_id === sid && y.listing_id === l.id) || {};
      let status = 'unknown', profile_url = '', rel = l.link, evidence = '', blocked_now = false;
      // B45 review (B-7): a curated directory row is matched on its profile address pattern only (profile_re); a row without one is never
      // "linked" by any link from that host (an app listing or a blog post on shopify.com is not the directory profile): a check by hand
      const pre = l.re || l.profile_re || null; const onHost = (y) => y.status !== 'lost' && (y.ref_domain === l.host || LK.sameSite(y.ref_domain, l.host) || LK.sameSite(l.host, y.ref_domain));
      const led = myLedger.find(y => onHost(y) && (l.list ? LK.normUrl(y.from_url) === LK.normUrl(l.list) : pre ? pre.test(y.from_url || '') : !l.directory));   // the list page itself, the profile pattern, else the host (fixed list only)
      if (led) { status = 'linked'; profile_url = led.from_url || ''; rel = led.rel || rel; evidence = 'their page links to you (link check)'; }
      const hostOnly = !led && l.directory ? myLedger.find(y => onHost(y)) : null;
      if (hostOnly) evidence = 'a page on ' + l.host + ' links to you (' + String(hostOnly.from_url || '').slice(0, 200) + '): check by hand whether it is your profile';
      const selfLink = pre ? [...selfHtml.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]).find(u => pre.test(u)) || (selfHtml.match(new RegExp('"(https?:[^"]*' + l.host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^"]*)"', 'i')) || [])[1] : '';
      if (status === 'unknown' && selfLink && (!pre || pre.test(selfLink))) { status = 'listed'; profile_url = selfLink; evidence = 'your site links to the profile'; }
      const comps = [];
      for (const o of pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'comp_home')) { const h = htmlOf(o.x); if (pre && [...h.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].some(m => pre.test(m[1]))) comps.push(o.r.competitor); }
      for (const o of pagesRead.filter(o => o.r.site_id === sid && ((o.r.listing_id === l.id && (o.r.kind === 'listing_list' || o.r.kind === 'listing_profile')) || (l.list && o.r.kind === 'prospect' && LK.normUrl(o.r.url) === LK.normUrl(l.list))))) {   // a list page read as a prospect counts too
        const h = htmlOf(o.x); const st = statusOf(o.x); const asList = o.r.kind === 'listing_list' || o.r.kind === 'prospect';
        // P34-2 (live 2026-10-12): a page nobody could read claims nothing. A challenge, any 4xx that is not a 404 / 410 and any 5xx is
        // "blocked": AlternativeTo answered 403 ("Just a moment…") and was reported "listed" because a search had found the URL.
        const blocked = !h || LK.challenge(st, h) || (st >= 400 && st !== 404 && st !== 410);
        const v = blocked ? { verify: 'blocked' } : LK.verify(o.x, p.domain, { url: o.r.url });
        const claim = listingClaim({ blocked, status: st, links_us: v.verify === 'found', named: blocked ? '' : OK.namesUs(LK.text(h), [p.brand, ...(p.brand_names || []), p.domain]),
          as_list: asList, guessed: !!o.r.guessed, gone: st === 404 || st === 410, url: o.r.url });   // OK.namesUs: a whole brand token or the domain, never "tech" for "Tech&"
        if (blocked) { blocked_now = true;   // a URL a search found is still worth opening by hand — but it is not a listing until someone sees it
          const found = o.r.kind === 'listing_profile' && !o.r.guessed;
          if (found && !profile_url) profile_url = o.r.url;
          if (status === 'unknown') evidence = found ? 'a profile was found by search (' + o.r.url + ') but the platform blocks checks' + (st ? ' (HTTP ' + st + ')' : '') + ': open it to confirm — it is not counted as a listing' : claim.evidence;
          continue; }
        if (claim.status === 'linked') { status = 'linked'; profile_url = o.r.url; rel = v.rel; evidence = claim.evidence; }
        else if (claim.status === 'listed' && status !== 'linked') { status = 'listed'; profile_url = o.r.url; evidence = claim.evidence; }
        else if (status === 'unknown' && claim.status === 'missing') { status = 'missing'; evidence = claim.evidence; }
        else if (status === 'unknown') { evidence = evidence || claim.evidence; }
        if (asList) for (const c of p.competitors) if (h.toLowerCase().includes(c.toLowerCase()) && !comps.includes(c)) comps.push(c);
      }
      // R3-P5 (item 11): the person's own profile address, read by us this run, decides linked / listed for a row they marked
      const rc = ['listed', 'submitted', 'linked'].includes(String(old.status || '')) ? recheckOf(l.id) : null;
      if (rc && status !== 'linked') { const r = LBB.recheck(old, rc);
        if (r.status === 'linked') { status = 'linked'; profile_url = rc.url; rel = r.rel; evidence = r.evidence; } else if (!rc.blocked) { status = old.status === 'linked' ? 'listed' : String(old.status); profile_url = profile_url || old.profile_url || rc.url; evidence = r.evidence; } }
      // D13: a platform that blocks this week's check keeps the last definite answer with the date it was checked — never a fresh "unknown"
      // (the Ministry of Finance list flipped from "missing" to "unknown" within one day, live 2026-10-11)
      if (status === 'unknown' && ['linked', 'listed', 'missing'].includes(String(old.status || ''))) {
        status = old.status; profile_url = profile_url || old.profile_url || '';
        evidence = old.status + ' (checked ' + String(old.checked_at || '').slice(0, 10) + ')' + (blocked_now ? ' · the platform blocks checks now' : ' · nothing new could be read this week'); }
      if (['submitted', 'ignored'].includes(old.status) && !['linked', 'listed'].includes(status)) { status = old.status; }
      // R3-4: the person's profile address is not a public web address: it was not read, and the row says why
      const badUrl = ['listed', 'submitted', 'linked'].includes(String(old.status || '')) && /^https?:\/\//i.test(String(old.profile_url || '')) ? LBB.profileUrlProblem(old.profile_url) : '';
      if (badUrl && status !== 'linked') evidence = badUrl;
      // BL-B (2026-12-10, P2-9): "unknown" is never silent. Production: 33 of 36 listing rows unknown with an empty note, listings_missing 0 in
      // every report, so nobody was ever asked to list anywhere. An unknown listing is a "check and claim" to-do: the address to open (the
      // profile a search found, our guessed profile address, else the platform's own sign-up page) and a note in plain words.
      let check_url = '';
      if (status === 'unknown') {
        const guessed = pagesRead.find(o => o.r.site_id === sid && o.r.listing_id === l.id && o.r.kind === 'listing_profile');
        check_url = profile_url || old.profile_url || (guessed ? guessed.r.url : '') || l.submit || ('https://' + l.host + '/');
        if (!evidence) evidence = 'we could not check it automatically';
      }
      // FX-E (review R-9): `note` is the person's own note: never written here (it keeps what they wrote, or stays empty). The step to take
      // goes in `why`. An accreditation list, an industry body or a chamber is applied to (or checked), never "create a free profile".
      const accredited = ['government', 'industry', 'chamber'].includes(String(l.cat || ''));
      const stepNow = status !== 'unknown' ? '' : l.steps ? 'Check and claim: open ' + check_url + ' and search for ' + (brandText || p.domain) + '. ' + l.steps + (l.submit && l.submit !== check_url ? ' (' + l.submit + ')' : '') + ' Then mark it as submitted. Nothing is submitted for you.' : accredited
        ? 'To check: open ' + check_url + ' and look for ' + (brandText || p.domain) + '. If you are not listed, check whether you qualify and apply through their own process' + (l.submit && l.submit !== check_url ? ' (' + l.submit + ')' : '') + '. Then mark it as submitted.'
        : 'Check and claim: open ' + check_url + ' and search for ' + (brandText || p.domain) + '. If a profile is there, claim it and add your website. If not, create a free profile' + (l.submit && l.submit !== check_url ? ' at ' + l.submit : '') + '. Then mark it as submitted. Free listing only.';
      // R3-P5: a listing that is only for some businesses (the Chrome Web Store: a browser extension) starts as "not relevant" when the site's
      // own pages name none; the person can show it again (then it is theirs to decide and stays shown)
      let onlyNote = '';
      if (l.only_if && !old.status && !['linked', 'listed'].includes(status) && !l.only_if.test(selfHtml)) { status = 'ignored'; onlyNote = 'Not relevant unless you have a browser extension: show it again if you do.'; }
      listing_rows.push({ site_id: sid, domain: p.domain, listing_id: l.id, name: l.name, category: l.cat, status, profile_url: profile_url || old.profile_url || check_url || '', rel: status === 'linked' ? rel : l.link, competitors: comps.join(', '), submit_url: l.submit || '',
        priority: l.prio + (comps.length ? -0.5 : 0), why: ((onlyNote ? onlyNote + ' · ' : '') + (status === 'unknown' ? (accredited ? 'to check: ' : 'to check and claim: ') : '') + (evidence ? evidence + ' · ' : '') + l.why + (stepNow ? ' · ' + stepNow : '')).slice(0, 1000), checked_at: iso, submitted_at: old.submitted_at || '', note: String(old.note || ''), ...brandTrack(old, status) });
    }
  }
  // ---- 4b. L6: what kind of page earns links in this market (the competitors' most-linked pages, DataForSEO domain_pages, monthly) ----
  // Their pages with the most referring domains say what this market links to; the idea is a kind of page to make, tied to the pages that
  // prove it and the referring domains those hold. An idea is never a promise: it is what worked for someone else, with the evidence.
  const asset_ideas = [];
  const compPages = [];
  let assetAsked = 0, assetRead = 0;   // R2-7: competitor page answers asked for and actually read (status 20000)
  for (const { r, x } of dfs.filter(o => o.r.site_id === sid && (o.r.kind || '') === 'pages')) {
    const tasks = (x && x.tasks) ? x.tasks : ((jsonOf(x) || {}).tasks || []);   // the DataForSEO node answers with a parsed object, as LB Page Requests reads it
    assetAsked++; if (Number((tasks[0] || {}).status_code) === 20000) assetRead++;
    const items = (((tasks[0] || {}).result) || []).flatMap(q => (q || {}).items || []);
    for (const it of items) {
      const url = String(it.url || it.page_address || ''); const rds = Number(it.referring_domains) || 0;
      if (!/^https?:\/\//i.test(url) || rds < ASSET_MIN_RDS) continue;
      const title = String(((it.meta || {}).title) || '').slice(0, 160);
      const path = url.replace(/^https?:\/\/[^\/]+/, '');
      compPages.push({ competitor: r.competitor, url, title, rds, home: /^\/?$/.test(path.replace(/[?#].*$/, '')), words: (title + ' ' + path.replace(/[\/_.?=&+-]+/g, ' ')).toLowerCase() });
    }
  }
  for (const K of ASSET_KINDS) {
    const hits = compPages.filter(x => !x.home && K.re.test(x.words)).sort((a, b) => b.rds - a.rds).slice(0, 3);
    const rds = hits.reduce((n, x) => n + x.rds, 0);
    if (!hits.length || rds < ASSET_MIN_TOTAL) continue;
    const who = [...new Set(hits.map(h => h.competitor))];
    asset_ideas.push({ kind: K.kind, idea: K.label + ' — ' + (p.topics[0] || p.profile.business_type || 'your topic'), how: K.how, rds, pages_seen: hits.length, proven: true,
      basis: hits.length + ' page' + (hits.length === 1 ? '' : 's') + ' of this kind on ' + who.join(', ') + ' hold ' + rds + ' referring domain' + (rds === 1 ? '' : 's') + ' between them',
      examples: hits.map(h => ({ url: h.url, title: h.title, competitor: h.competitor, rds: h.rds })) });
  }
  asset_ideas.sort((a, b) => b.rds - a.rds); asset_ideas.splice(4);   // at most a handful, the best-evidenced first
  // R2-E1 (contract 6): the monthly check ran and no competitor page proves a kind (their pages hold too few linking sites): at most 2 ideas from
  // what the client sells, proven:false, rds 0, no examples, a basis that says no competitor page proves it yet. Never a page written for them.
  if (!asset_ideas.length && p.due && p.due.assets && !p.free_only) asset_ideas.push(...LBD.ideas(p, 2, { pages: assetRead, competitors: assetAsked }));
  // ---- 5. what each won link did for its page (Search Console positions, control group of the site's other pages) ----
  const myQ = queries.filter(q => q.site_id === sid && q.page);
  const periods = [...new Set(myQ.map(q => String(q.period_end || '')))].filter(Boolean).sort();
  const pagePos = (period) => { const m = new Map(); for (const q of myQ.filter(q => String(q.period_end) === period)) { const k = pathKey(q.page); const i = Math.max(1, Number(q.impressions) || 0); const pos = Number(q.position) || 0; if (!pos) continue; const e = m.get(k) || { w: 0, s: 0, c: 0, q: q.query, qi: 0 }; e.w += i; e.s += pos * i; e.c += Number(q.clicks) || 0; if (i > e.qi) { e.q = q.query; e.qi = i; } m.set(k, e); } return m; };
  const impact_rows = [];
  // links that appeared after tracking began (the first run records every existing link as first seen that day: no t0 for them; live 2026-10-11)
  const trackStart = myLedger.map(l => String(l.first_seen || '')).filter(Boolean).sort()[0] || '';
  const farms = LK.footprints(myLedger, { domain: p.domain, brands: p.brand_names || [] });   // link-farm pages (D3): no impact tracking, whatever an older ledger row says
  const won = LBI.won(myLedger, { farms, now });   // R3-P4: the one rule, shared with LB Impact Requests (same filter as before)
  const lastPeriod = periods[periods.length - 1];
  // one reading: the page's own move before / after the date, minus what the site's OTHER pages did over the same weeks (CT.compare).
  // `exclude` keeps pages that changed inside the same window out of the control group, as the link reading always did.
  const readChange = (o) => {
    const t0 = String(o.t0).slice(0, 10); const weeks = Math.floor((now.getTime() - new Date(t0).getTime()) / (7 * 864e5)); const k = pathKey(o.target_url);
    const before = periods.filter(x => x <= t0).pop(); const after = lastPeriod;
    const B = before ? pagePos(before) : null, A = after && after !== before ? pagePos(after) : null;
    const pb = B && B.get(k), pa = A && A.get(k);
    const others = (B && A) ? [...A.keys()].filter(x => x !== k && B.has(x) && !o.exclude(x, before)).map(x => (B.get(x).s / B.get(x).w) - (A.get(x).s / A.get(x).w)) : [];
    const cmp = CT.compare({ kind: o.kind === 'page_change' ? 'page' : 'link', weeks, base: pb ? pb.s / pb.w : null, now: pa ? pa.s / pa.w : null, others, joint: o.joint,
      no_data: !myQ.length ? 'no Search Console data for this site' : (!before && o.kind === 'page_change') ? 'no stored Search Console period from before the change' : '' });
    const read = !['too_early', 'cant_tell'].includes(cmp.verdict);
    return { site_id: sid, domain: p.domain, kind: o.kind, change: o.change || '', ref_domain: o.ref_domain || '', from_url: o.from_url || '', target_url: o.target_url, t0, weeks: cmp.weeks,
      base_position: cmp.base_position, base_clicks: read ? pb.c : 0, position: cmp.position, clicks: read ? pa.c : 0, page_change: cmp.page_change, control_change: cmp.control_change,
      control_spread: cmp.control_spread, effect: cmp.effect, verdict: cmp.verdict, note: cmp.note, keyword: read ? (pa.q || pb.q || '') : '', updated_at: iso };
  };
  // R3-P4 (item 9): the page's impressions, clicks and position in the 28 days before and after (Search Console by page, LB Impact Requests);
  // "likely helped" only when impressions rose, nothing else reached the page in those weeks and the site's other pages rose less (LBI.read).
  // The position reading above stays the fallback when Search Console has nothing, and then it can never say "likely helped" (LBI.merge).
  const gscT = LBI.tables(pair('LB Impact Requests', 'GSC LB Impact Query'));
  const pageChanges = contentLog.filter(r => r.site_id === sid && String(r.published_at || '').slice(0, 10) && String(r.published_url || '')).map(r => ({ t0: String(r.published_at).slice(0, 10), url: String(r.published_url) }));
  for (const l of won.slice(0, 30)) {
    const t0 = String(l.first_seen).slice(0, 10); const k = pathKey(l.to_url);
    const pos = readChange({ kind: 'link', t0, target_url: l.to_url, ref_domain: l.ref_domain, from_url: l.from_url || '',
      exclude: (x, before) => won.some(w => pathKey(w.to_url) === x && String(w.first_seen).slice(0, 10) >= before),
      joint: won.filter(w => w !== l && pathKey(w.to_url) === k && Math.abs(new Date(w.first_seen).getTime() - new Date(t0).getTime()) <= 28 * 864e5).length });
    const imp = LBI.read({ site_id: sid, t0, target_url: l.to_url, now, T: gscT, other_changes: LBI.otherChanges({ t0, target_url: l.to_url, ref_domain: l.ref_domain, self: l, won, changes: pageChanges, now }),
      exclude: LBI.changedPages({ t0, won, changes: pageChanges, now }) });
    impact_rows.push({ ...LBI.merge(pos, imp, LBI.storedOf(impacts, sid, l)), rel: String(l.rel || '') });   // contract 11: the app labels the new link dofollow / nofollow
  }
  // ---- 5b. G12: what each PAGE CHANGE did for its page, read exactly the same way (seo_content_log dates, kind page_change) ----
  const changes = new Map();
  for (const r of contentLog.filter(r => r.site_id === sid && String(r.published_at || '').slice(0, 10) && String(r.published_url || ''))) {
    const t0 = String(r.published_at).slice(0, 10); const k = pathKey(r.published_url);
    const kind = (String(r.existing_page_url || '') && pathKey(r.existing_page_url) === k) ? 'rewritten' : 'published';
    const old = changes.get(k);
    if (!old || t0 > old.t0) changes.set(k, { t0, url: String(r.published_url), change: kind, keyword: String(r.keyword || '') });
  }
  const changeList = [...changes.values()].filter(c => (now.getTime() - new Date(c.t0).getTime()) / 864e5 <= 400).sort((a, b) => b.t0.localeCompare(a.t0)).slice(0, 30);
  for (const c of changeList) {
    impact_rows.push(readChange({ kind: 'page_change', t0: c.t0, target_url: c.url, change: c.change,
      exclude: (x, before) => changes.has(x) && changes.get(x).t0 >= before && x !== pathKey(c.url),
      joint: won.filter(w => pathKey(w.to_url) === pathKey(c.url) && Math.abs(new Date(w.first_seen).getTime() - new Date(c.t0).getTime()) <= 28 * 864e5).length }));
  }
  // ---- 6. this week's writer jobs: the best ready prospects (new rows of this run + stored ready rows), not in free-only checks ----
  // R86: a `ready` row stored by an earlier run is put through the same site test when this run read that site, so a competing
  // provider qualified before the rule existed is refused now instead of being drafted
  const storedRivals = p.serp_rivals;
  for (const o of myOutreach.filter(o => o.status === 'ready' && !o.sequence_json && siteBy.has(o.prospect_domain) && !outreach_rows.some(n => n.prospect_domain === o.prospect_domain && n.type === o.type))) {
    const cc = OK.competitorCheck({ type: o.type, domain: o.prospect_domain, competitors: p.competitors, serp_rivals: storedRivals, ai_rivals: p.ai_rivals || [], topics: p.topics || [], title: o.page_title || '', url: o.page_url || '', terms: sellTerms, ...siteOf(o.prospect_domain) });   // R21's SERP rivals too (build section 58 counts the four first-pass calls); CR17 integration: the gate's own code, not a regex over its words
    const why = cc.reason;
    if (!why) continue;
    let ck = {}; try { ck = JSON.parse(o.checks_json || '{}') || {}; } catch (e) { ck = {}; }
    outreach_rows.push(base({ ...o, status: 'not_fit', fit_reason: why, reason_code: cc.code || OK.reasonCode(why), contacts: (() => { try { return JSON.parse(o.contacts_json || '[]'); } catch (e) { return []; } })(), checks: { ...ck, reasons: [why] } }));
  }
  // ---- 6b. CR17-E (client report 2026-11-17, C4e; build section 195): stored rows judged again under today's rules, then ONE verdict per
  // website. Nothing is fetched here: the rules that need no page (a government portal, a platform, a job board, a mailbox / database / CDN
  // host, a link seller, too little authority, a declared or ranking competitor) run on every open stored row; a website-level verdict on
  // any row of a registrable domain (this run's or stored) takes every open row of that domain off the queue with the same reason; a stored
  // verdict whose rule no longer holds (a domain list that changed) is read again next run (`recheck`); a pitch held for want of a page of
  // ours is re-aimed when one now matches; an open pitch aimed at a page that is no longer one of ours (a redirect) is re-aimed; and every
  // open row gets its link text. A conversation in progress (contacted / replied / won) is never touched.
  const jlq = (v, d) => { try { const x = JSON.parse(v || ''); return x == null ? d : x; } catch (e) { return d; } };
  const rv = p.serp_rivals;   // the SERP rivals under their own name (build section 58 counts the first-pass gate calls)
  const ctxQ = { competitors: p.competitors, serp_rivals: rv, ai_rivals: p.ai_rivals || [], topics: p.topics || [], terms: sellTerms, accredited: weAreAccredited };
  const OPEN = new Set(['ready', 'needs_contact', 'drafted', 'needs_edit', 'held']);
  const SKIP_TYPES = new Set(['press', 'digest', 'redirect', 'reclaim']);
  const IN_TALKS = new Set(['contacted', 'replied', 'won', 'lost', 'rejected', 'ignored']);
  const kOf = (o) => o.prospect_domain + '|' + o.type;
  const prospectOf = (o) => myProspects.find(y => y.prospect_domain === o.prospect_domain && y.type === o.type) || {};
  // FX-E (orchestrator, with the app's to-do buttons): a to-do the client marked `done` (they claimed the profile / asked the list) stays done,
  // like a contacted prospect (only a reply or a win moves it on), and a row the client declined ("Not for us": not_fit, client_declined) is
  // never re-qualified, re-opened or turned into a to-do again. Every rewrite of a stored row goes through here.
  const FINAL_BY_CLIENT = (o) => !!o && (String(o.status || '') === 'done' || (String(o.status || '') === 'not_fit' && String(o.reason_code || '') === 'client_declined'));
  const keepsClient = (row) => { const was = myOutreach.find(m => kOf(m) === kOf(row)); return FINAL_BY_CLIENT(was) && !(String(was.status) === 'done' && ['replied', 'won'].includes(String(row.status || ''))); };
  for (let i = outreach_rows.length - 1; i >= 0; i--) if (keepsClient(outreach_rows[i])) outreach_rows.splice(i, 1);   // rows the qualification above wrote again
  const put = (row) => { if (keepsClient(row)) return;
    const i = outreach_rows.findIndex(n => kOf(n) === kOf(row)); if (i >= 0) outreach_rows[i] = row; else outreach_rows.push(row); };
  const again = (o, patch) => { const { checks, ...rest } = patch; return base({ ...o, contacts: jlq(o.contacts_json, []), ...rest, checks: { ...jlq(o.checks_json, {}), ...(checks || {}) } }); };
  const pageKeys = new Set((p.pages || []).map(x => pathKey(x.url)));
  const pageOf = (u) => (p.pages || []).find(x => pathKey(x.url) === pathKey(u)) || null;
  const RULE_ONLY = /^(a competing site of yours|government site|a platform page|a job board|a job listing|a mailbox provider|a contact \/ company database|infrastructure \(|an automatically generated statistics page)/i;
  for (const o of myOutreach.filter(o => !outreach_rows.some(n => kOf(n) === kOf(o)) && !SKIP_TYPES.has(o.type))) {
    const pr = prospectOf(o); if (IN_TALKS.has(String(pr.status || ''))) continue;
    const st = String(o.status || ''); const qctx = { ...ctxQ, spam: pr.spam_score, rank: pr.rank };
    if (OPEN.has(st)) {
      const why = OK.requalify(o, qctx);
      if (why) { put(again(o, { status: 'not_fit', fit_reason: why, reason_code: OK.reasonCode(why), checks: { reasons: [why], requalified: day } })); continue; }
      // R3-P1 (spec item 4): a dead-link pitch keeps its type and the dead link's words when it is aimed again, and one aimed at the homepage
      // is judged again (the homepage is never a dead link's replacement); a lost link is aimed through the redirect to add
      const ck0 = jlq(o.checks_json, {}) || {}; const brk = o.type === 'broken' || ck0.angle === 'broken';
      const brkHome = brk && !!o.target_url && pathKey(o.target_url) === pathKey(p.home);
      const stale = st === 'held' || brkHome || (!['drafted', 'needs_edit'].includes(st) && o.target_url && pathKey(o.target_url) !== pathKey(p.home) && !pageKeys.has(pathKey(o.target_url)));
      if (stale) {
        const tgArgs = { type: brk ? 'broken' : o.type === 'ai_source' && /list|best|top/i.test(o.page_title || '') ? 'ai_list' : o.type, text: (o.page_title || '') + ' ' + (o.evidence || ''), topics: p.topics.slice(0, 2).join(' '), dead_text: brk ? LBL.deadText(ck0.dead) : '', to_url: o.type === 'lost' ? LBL.redirectFor(o.target_url, redirPairs) : '' };
        const tg = brk ? LBL.brokenPick(OK, tgArgs, p.pages, df, docs.length, p.home, brandText, p.domain) : OK.pickTarget(tgArgs, p.pages, df, docs.length, p.home, brandText, p.domain);
        if (brkHome && !tg.hold && ['drafted', 'needs_edit'].includes(st)) continue;   // a written e-mail is not re-aimed under the writer's feet (the gate would refuse its link)
        const contacts = jlq(o.contacts_json, []);
        if (tg.hold) { if (st !== 'held') put(again(o, { status: 'held', target_url: '', target_reason: tg.reason, anchor_hint: '', anchor_text: '', fit_reason: tg.reason, reason_code: OK.NO_PAGE, checks: { held: tg.hold } })); }
        else put(again(o, { status: st === 'held' ? (contacts.length ? 'ready' : 'needs_contact') : st, target_url: tg.url, target_reason: tg.reason, anchor_hint: tg.anchor, anchor_text: tg.anchor_text || '', fit_reason: st === 'held' ? 'a page of yours now covers their topic' : o.fit_reason, reason_code: '' }));
        continue;
      }
      if (!String(o.anchor_text || '') && o.target_url) { const a = OK.anchorText(o.anchor_hint || 'brand', pageOf(o.target_url) || { url: o.target_url, title: '' }, brandText, p.domain); put(again(o, { anchor_hint: a.kind, anchor_text: a.text })); }
      continue;
    }
    if (st === 'not_fit') {
      const code = String(o.reason_code || '') || OK.reasonCode(o.fit_reason);
      if (OK.DOMAIN_CODES.has(code) && RULE_ONLY.test(String(o.fit_reason || '').replace(/^the same website is left out: /, ''))) {
        const still = OK.requalify(o, qctx);
        if (!still) { put(again(o, { status: 'recheck', fit_reason: 'checked again under the current rules: it is read again in the next run', reason_code: '', checks: { requalified: day, was: String(o.fit_reason || '').slice(0, 200) } })); continue; }
        if (OK.reasonCode(still) !== code || !o.reason_code) { put(again(o, { fit_reason: still, reason_code: OK.reasonCode(still), checks: { reasons: [still], requalified: day } })); continue; }
      }
      if (!o.reason_code && code) put(again(o, { reason_code: code }));
    }
  }
  const finalRows = () => { const m = new Map(); for (const o of myOutreach) m.set(kOf(o), o); for (const o of outreach_rows) m.set(kOf(o), o); return [...m.values()]; };
  const verdicts = OK.domainVerdicts(finalRows());
  for (const o of finalRows()) {
    if (!OPEN.has(String(o.status || '')) || SKIP_TYPES.has(o.type) || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    const v = verdicts.get(LK.regDomain(String(o.prospect_domain || '').toLowerCase().replace(/^www\./, '')));
    if (!v) continue;
    const why = ('the same website is left out: ' + v.why.replace(/^the same website is left out: /, '')).slice(0, 600);
    put(again(o, { status: 'not_fit', fit_reason: why, reason_code: v.code, checks: { reasons: [why], domain_verdict: v.type } }));
  }
  // ---- 6c. BL-B (2026-12-10, P2-1 / P2-7, contract 1 SENDER SLOT): stored held drafts healed, never left for ever ----
  // Production: 18 needs_edit rows, 12 of 12 drafts of four weeks held for "[Your name]" (the profile names a team, not a person), and a row
  // with a sequence was never written again (P2-7). Each run: (a) a draft held ONLY for the sender bracket gets the {{sender}} slot (the app
  // fills it from the mailbox) and goes through the same draft gate again: `drafted` when it passes; (b) a draft held only for brackets
  // ([Owner: confirm ...], [Your name]) whose facts or profile changed since it was written (or that predates the fingerprint) goes back to
  // the writer's queue for a fresh draft from today's facts. Nothing in talks is touched; a free check rewrites nothing.
  const fkNow = LBV.factsKey(p);
  const gateCtx = { facts: LBV.facts(p), signer: LBV.signer(p), brand: p.brand, brand_known: !!p.brand_known, domain: p.domain, canonical_host: p.canonical_host || p.domain,
    competitors: p.competitors || [], serp_rivals: rv || [], ai_rivals: p.ai_rivals || [], topics: p.topics || [], accredited: weAreAccredited };   // the gate's own call (LB Draft QA) with the same rivals (rv: section 6b)
  const regated = [], requeued = new Set();
  for (const o of finalRows()) {
    if (String(o.status || '') !== 'needs_edit' || !String(o.sequence_json || '').trim() || SKIP_TYPES.has(o.type) && o.type !== 'press' && o.type !== 'digest' || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    const steps0 = jlq(o.sequence_json, []); if (!Array.isArray(steps0) || !steps0.length) continue;
    const holds = LBV.holdsOf(o.fit_reason); const ck = jlq(o.checks_json, {});
    if (holds.length && holds.every(LBV.senderHold)) {
      const steps1 = steps0.map(x => ({ ...x, subject: LBV.migrate(x.subject), body: LBV.migrate(x.body), ...(x.subject_alt != null ? { subject_alt: LBV.migrate(x.subject_alt) } : {}) }));
      const c0 = jlq(o.contacts_json, [])[0] || {};
      const v = DQ.check({ type: o.type, steps: steps1.map((x, k) => ({ step: k, subject: k === 0 ? x.subject : '', body: x.body })), to: c0.email || o.contact_email || '', prospect_domain: o.prospect_domain,
        page_url: o.page_url, page_title: o.page_title, evidence: o.evidence, dead: ck.dead || null, angle: ck.angle || '' }, { ...gateCtx, target_url: o.target_url });
      const steps2 = steps1.map((x, k) => ({ ...x, body: v.steps[k] ? v.steps[k].body : x.body }));
      put(again(o, { status: v.ok ? 'drafted' : 'needs_edit', sequence_json: JSON.stringify(steps2), reason_code: '',
        fit_reason: v.ok ? 'passed the draft check: your name is added from your mailbox when it is sent' : ('held for your edit: ' + v.held.join('; ')).slice(0, 600),
        checks: { regated: day, sender_slot: true } }));
      regated.push({ prospect_domain: o.prospect_domain, type: o.type, ok: v.ok, held: v.held });
      continue;
    }
    // FX-E (review R-8): a row with no stored fingerprint (written before it existed) is "facts unknown", not "facts changed": only a stored,
    // non-empty key that differs re-queues it. A draft a person edited and saved is never thrown away here (their text is the draft).
    const editedByYou = !!(ck.edited_at || ck.edited_by || ck.edited) || /^edited by you\b/i.test(String(o.fit_reason || '')) || /^held for your edit:.*\bedited\b/i.test(String(ck.was || ''));
    if (!p.free_only && holds.length && holds.every(LBV.bracketHold) && String(ck.facts_key || '').trim() && String(ck.facts_key) !== fkNow && !editedByYou) {
      const contacts = jlq(o.contacts_json, []);
      put(again(o, { status: contacts.length || o.contact_form_url ? 'ready' : 'needs_contact', sequence_json: '', drafted_at: '', reason_code: '',
        fit_reason: 'written again: the facts on file changed since this draft was held', checks: { requeued: day, was_held: holds.join('; ').slice(0, 300) } }));
      requeued.add(kOf(o));
    }
  }
  // ---- 6d. BL-B (2026-12-10, contract 2): directories and listings become the client's own to-dos ----
  // A row refused as "a directory ... add yourself to it instead" (reason `listing`), and a link-gap site that links to 2 or more of the
  // competitors but not to us and is a directory, a "top companies" list or a company-profile site, is a `todo` with the address and the plain
  // steps (claim or submit the free profile; ask a list to include you through its own form). Never a paid placement: a row refused for selling
  // links or a page that shows a paid slot stays refused; never a declared / AI-named / ranking competitor; nothing in talks is touched.
  const rivalSet = new Set([...(p.competitors || []), ...(p.ai_rivals || []).map(r => r && typeof r === 'object' ? (r.domain || r.host) : r), ...(p.serp_rivals || []).map(r => r && typeof r === 'object' ? (r.domain || r.host) : r)]
    .map(d => LK.regDomain(String(d || '').toLowerCase().replace(/^www\./, ''))).filter(Boolean));
  const paidBy = new Map();
  for (const { r, x } of pagesRead.filter(o => o.r.site_id === sid && o.r.kind === 'prospect')) { const why = OK.paidPlacement(htmlOf(x)); if (why) paidBy.set(r.prospect_domain, why); }
  for (const o of finalRows()) {   // BL-B: a stored open row on a farm leaves the queue with the reason
    if (!OPEN.has(String(o.status || '')) || SKIP_TYPES.has(o.type) || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    const jw = junkWhy(o.prospect_domain); if (jw) put(again(o, { status: 'not_fit', fit_reason: jw, reason_code: 'sells_links', checks: { reasons: [jw], requalified: day } }));
  }
  // FX-E (review R-3): a competing provider, a rival's own list, a platform / software page, the client's own platform and an off-topic site are
  // never a "claim your profile" to-do
  const NO_TODO = new Set(['government', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'client_declined', 'page_gone', 'language', 'accreditation',
    'competitor', 'competitor_list', 'platform', 'your_platform', 'software', 'off_topic']);
  // R2-E1: the only refusals a directory may carry: the competitor verdict, "only their homepage", "a directory", and (R2-2) the pay-to-list
  // verdict ONLY when the evidence proved it came from a sponsorship / advertise link alone and the page offers a FREE listing (the to-do says free only)
  const DIR_OK = new Set(['competitor', 'homepage_only', 'listing']);
  const PAYS_SIGNAL = /^sells posts or links: a list that charges companies to be on it/;
  const regOf = (r) => LK.regDomain(String(r.prospect_domain || '').toLowerCase().replace(/^www\./, ''));
  const SIB_WHY = 'a directory or list where companies are listed: add yourself to it instead (see the to-do for this website)';
  const dirOverride = (o, why, code) => {
    if (code !== 'competitor' && OK.reasonCode(why) !== 'competitor') return null;
    const stored = myOutreach.find(m => kOf(m) === kOf(o)) || {};
    const ev = LBD.evidenceOf([jlq(o.checks_json, {}), jlq(stored.checks_json, {})], now); if (!ev) return null;
    const reg = LK.regDomain(String(o.prospect_domain || '').toLowerCase().replace(/^www\./, ''));
    if (!reg || rivalSet.has(reg) || paidBy.has(o.prospect_domain) || junkWhy(o.prospect_domain)) return null;
    const rs = jlq(o.checks_json, {}).reasons; const list = (Array.isArray(rs) && rs.length ? rs : why.replace(/^the same website is left out: /, '').split(/;\s+/)).map(x => String(x || '').trim()).filter(Boolean);
    if (!list.every(x => DIR_OK.has(OK.reasonCode(x)) || (ev.free === true && ev.sponsor_only === true && PAYS_SIGNAL.test(x)))) return null;
    // R2-4: any other website-level verdict on the same site (sells links, government, platform, low authority, a rival's own list ...) wins
    if (finalRows().some(r => kOf(r) !== kOf(o) && String(r.status || '') === 'not_fit' && regOf(r) === reg && OK.DOMAIN_CODES.has(String(r.reason_code || '') || OK.reasonCode(r.fit_reason))
      && (String(r.reason_code || '') || OK.reasonCode(r.fit_reason)) !== 'competitor')) return null;
    const t = OK.todoSteps('profile', { url: 'https://' + reg + '/', domain: reg, brand: brandText });
    const linked = OK.gapCompetitors(prospectOf(o).detail || o.page_title || o.evidence);
    const wd = String(ev.why).replace(/: a directory, not a competitor$/, '').slice(0, 200);
    return again(o, { status: 'todo', reason_code: 'gap_listing', target_url: p.home, target_reason: 'a listing names the business: the homepage', anchor_hint: 'brand', anchor_text: brandText,
      fit_reason: (t.text + ' A directory, not a competitor: ' + wd + '.' + (linked.length ? ' It already lists ' + linked.join(', ') + '.' : '')).slice(0, 600),
      checks: { directory: ev, todo: { kind: 'profile', url: t.url, page: '', steps: t.steps, competitors: linked, why_directory: wd }, was: why.slice(0, 200) } });
  };
  // R2-E1 (contract 7, DIRECTORY OVERRIDE): a row the shared test calls a competitor becomes a listing to-do only with the page evidence of a
  // directory (LBD.directory, read in section 2 this run or stored by an earlier one), and only when nothing else refuses it: never a declared,
  // AI-named or ranking rival, a rival's own list, a link farm, a priced listing or any other refusal. First pass, so the directory's own row is
  // the site's to-do; R2-4: its sibling rows that carry the same "competitor" verdict say "a directory" instead (one state for the website)
  for (const o of finalRows()) {
    if (String(o.status || '') !== 'not_fit' || SKIP_TYPES.has(o.type) || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    if (finalRows().some(r => String(r.status || '') === 'todo' && regOf(r) === regOf(o))) continue;   // one to-do per website
    const why = String(o.fit_reason || ''); const code = String(o.reason_code || '') || OK.reasonCode(why);
    const dirTodo = dirOverride(o, why, code); if (!dirTodo) continue;
    put(dirTodo);
    for (const r of finalRows()) if (r !== o && kOf(r) !== kOf(o) && regOf(r) === regOf(o) && String(r.status || '') === 'not_fit' && !IN_TALKS.has(String(prospectOf(r).status || ''))
      && (String(r.reason_code || '') || OK.reasonCode(r.fit_reason)) === 'competitor') put(again(r, { status: 'not_fit', fit_reason: SIB_WHY, reason_code: 'listing', checks: { reasons: [SIB_WHY], domain_verdict: 'todo', requalified: day } }));
  }
  for (const o of finalRows()) {
    if (String(o.status || '') !== 'not_fit' || SKIP_TYPES.has(o.type) || IN_TALKS.has(String(prospectOf(o).status || ''))) continue;
    if (finalRows().some(r => String(r.status || '') === 'todo' && regOf(r) === regOf(o) && kOf(r) !== kOf(o))) continue;   // R2-4: one to-do per website
    const why = String(o.fit_reason || ''); const code = String(o.reason_code || '') || OK.reasonCode(why);
    if (OK.SELLS_WHY_RE.test(why) || NO_TODO.has(code) || NO_TODO.has(OK.reasonCode(why)) || paidBy.has(o.prospect_domain)) continue;   // FX-E (R-3): the stored code or the verdict's own words
    // FX-E (review R-4): the link-farm / junk check runs on every row it converts (the farm sweep above covers open rows only), so a stored
    // refusal on a site our own ledger labels spam, scraper or farm never becomes a "create a free profile" to-do
    if (junkWhy(o.prospect_domain)) continue;
    const reg = LK.regDomain(String(o.prospect_domain || '').toLowerCase().replace(/^www\./, ''));
    let kind = '', dir = '';
    if (code === 'listing') { kind = 'listing_todo'; dir = OK.isDirectorySite(o.prospect_domain, o.page_title, o.page_url) || 'directory'; }
    else if (o.type === 'gap' && !rivalSet.has(reg)) {
      const pr = prospectOf(o); const linked = OK.gapCompetitors(pr.detail || o.page_title || o.evidence);
      dir = OK.isDirectorySite(o.prospect_domain, /^Links to /i.test(String(o.page_title || '')) ? '' : o.page_title, o.page_url);
      if (linked.length >= 2 && dir) kind = 'gap_listing';
    }
    if (!kind) continue;
    const pu = String(o.page_url || (myOutreach.find(m => kOf(m) === kOf(o)) || {}).page_url || '').trim();   // a website verdict clears the row's page; the stored row keeps it
    const listPage = pu && !OK.isHomeUrl(pu) ? pu : '';
    const t = OK.todoSteps(dir === 'list' && listPage ? 'list' : 'profile', { url: dir === 'list' && listPage ? listPage : ('https://' + reg + '/'), domain: reg, brand: brandText });   // a profile is claimed on the site; the list page is named beside it
    const linked = kind === 'gap_listing' ? OK.gapCompetitors(prospectOf(o).detail || o.page_title || o.evidence) : [];
    put(again(o, { status: 'todo', reason_code: kind, target_url: p.home, target_reason: 'a listing names the business: the homepage', anchor_hint: 'brand', anchor_text: brandText,
      fit_reason: (t.text + (linked.length ? ' It already lists ' + linked.join(', ') + '.' : '') + (listPage && t.url !== listPage ? (o.type === 'ai_source' ? ' AI answers cite their page ' : ' Their page: ') + listPage + '.' : '')).slice(0, 600),
      checks: { todo: { kind: dir === 'list' && listPage ? 'list' : 'profile', url: t.url, page: listPage || '', steps: t.steps, competitors: linked }, was: why.slice(0, 200) } }));
  }
  const ready = [...outreach_rows.filter(o => o.status === 'ready'), ...myOutreach.filter(o => o.status === 'ready' && !o.sequence_json && !outreach_rows.some(n => n.prospect_domain === o.prospect_domain && n.type === o.type))]
    .map(o => { const pr = prospectOf(o); return { ...o, rankv: (Number(o.score) || 0) * (0.5 + Number(o.fit || 0)) * (String(pr.origin || '') === 'ai_rank' ? 1 : OK.aiBoost(pr.origin, pr.detail || o.page_title)) }; }).sort((a, b) => b.rankv - a.rankv);   // BL-B: pages AI already cites for your questions first; FX-E (R-16): never AI ranking's own placements (origin ai_rank keep their order)
  // AIR (on only, RC-7): every ready row by expected value (rankv), AI ranking's placements included; at most AIR_PITCH_MAX of them a week, the
  // others wait for a later week (still `ready`). Off and shadow: `ready` exactly as it was.
  const isAirRow = (o) => airOn && o.type === 'ai_source' && myProspects.some(y => y.prospect_domain === o.prospect_domain && y.type === 'ai_source' && String(y.origin || '') === 'ai_rank');
  const readyOrdered = airOn ? (() => { let n = 0; return ready.filter(o => !isAirRow(o) || n++ < AIR_PITCH_MAX); })() : ready;
  // P2-10 (BL-B): a row whose stored draft is kept is never a job, and the budget is taken AFTER that filter (the report said to_draft 5
  // while the writer got 2 jobs); a row re-queued in 6c is a job again
  const stillOld = (k) => requeued.has(k) || !(myOutreach.find(o => o.prospect_domain + '|' + o.type === k) || {}).sequence_json;
  // R3-P5 (rules, narrowed 2026-12-12): while the business profile disagrees with itself (devaicon's Sharjah / PK / +971) the plain "fix your
  // business profile first" step is said (report, app), and only what copies the profile waits: brand link texts (the app), listings that show
  // the address (profile_hold counts them) and a pitch whose text quotes the address or phone (LB Draft QA holds it). Every other pitch is
  // written: pitches sign with the mailbox sender (contract 1). A journalist request whose deadline has passed is never written.
  const profileProblems = Array.isArray(p.profile_problems) ? p.profile_problems : [];
  const pastDeadline = (o) => ['press', 'digest'].includes(o.type) && LBB.expired(String(o.deadline || ''), iso);
  const writable = readyOrdered.filter(o => stillOld(o.prospect_domain + '|' + o.type) && !pastDeadline(o));
  const profile_hold = profileProblems.length ? listing_rows.filter(l => LBB.needsProfile(l) && !['linked', 'listed', 'ignored'].includes(l.status)).length : 0;
  const jobs = p.free_only ? [] : writable.slice(0, p.budget).map(({ rankv, ...o }) => o);
  // R3-P4 (contract 12): this week's scorecard row: real referring sites (the latest backlink check), impressions of the pages real links point to
  // (last 28 complete days), links won (the funnel's own won stage), the AI "Named" rate (the latest AI visibility run). Null = not measured yet.
  const scFunnel = LBF.count(finalRows(), [...myProspects, ...prospect_rows], myLedger.filter(l => !junkWhy(l.ref_domain)));
  const linkedPaths = new Set(myLedger.filter(l => l.status !== 'lost' && (l.kind || 'web') === 'web' && !['spam', 'scraper'].includes(String(l.link_type || '')) && !junkWhy(l.ref_domain) && !LK.isAutoReport(l.ref_domain, l) && l.to_url).map(l => pathKey(l.to_url)));
  const scorecard_rows = [LBI.scorecard({ site_id: sid, domain: p.domain, now, snapshots: rows('Load Backlink Snapshots'), vis: rows('Load AI Visibility (LB)'), links_won: scFunnel.total.won, linked: linkedPaths, T: gscT })];
  out.push({ json: { site_id: sid, domain: p.domain, email: p.email, callback_url: p.callback_url, request_id: p.request_id, on_demand: p.on_demand, free_only: p.free_only, checked_at: iso,
    outreach_rows, prospect_rows, listing_rows, impact_rows: only ? [] : impact_rows, scorecard_rows: only ? [] : scorecard_rows, jobs, fixes, regated, facts_key: fkNow, only,
    // R3-P2 (contract 9): what became of the one prospect a person asked a pitch for (the row itself is what the app shows)
    pitch: only ? (() => { const k = (o) => LK.sameSite(o.prospect_domain, only.prospect_domain) && o.type === only.type; const row = finalRows().find(k) || null; const was = outreach.find(o => o.site_id === sid && k(o)) || {};
      const state = jobs.some(k) ? 'to_draft' : row && !outreach_rows.some(k) && (row.sequence_json || IN_TALKS.has(String(row.status || ''))) ? 'exists' : row ? String(row.status || '') : 'not_read';
      return { prospect_domain: only.prospect_domain, type: only.type, state, reason: row && state !== 'to_draft' ? String(row.fit_reason || '').slice(0, 300) : '', target_url: row ? String(row.target_url || '') : '', had_draft: !!was.sequence_json }; })() : null,
    profile_problems: profileProblems.map(x => x.message), profile_step: profileProblems.length ? LBB.PROFILE_STEP : '', expert_new,   // R3-P5
    // BL-B (contract 3): what the report's funnel counts - every row of the site after this run's verdicts (the gates above ran on them), the
    // prospects' own statuses, and the referring sites our own check found live (rel follow, no noindex); LB Report puts the writer's rows on top
    funnel_base: { rows: finalRows().map(o => ({ prospect_domain: o.prospect_domain, type: o.type, status: o.status, reason_code: o.reason_code || '', fit_reason: String(o.fit_reason || '').slice(0, 300), checks_json: (() => { const c = jlq(o.checks_json, {}); return JSON.stringify({ won: c.won || undefined, todo: c.todo || undefined }); })(), page_url: o.page_url || '' })),
      prospects: [...myProspects, ...prospect_rows].map(x => ({ prospect_domain: x.prospect_domain, type: x.type, status: x.status || '', contacted_at: x.contacted_at || '' })),
      live: myLedger.filter(l => String(l.verify || '') === 'found' && !/\b(nofollow|ugc|sponsored)\b/i.test(String(l.rel || '')) && !(l.noindex === true || /^(true|1)$/i.test(String(l.noindex || ''))) && !/^(lost|gone)$/i.test(String(l.status || '')) && !junkWhy(l.ref_domain)).map(l => ({ ref_domain: l.ref_domain, verify: 'found', rel: l.rel || '', status: l.status || '' })) }, asset_ideas, won_checks,
    cache_row: { key: 'linkbld:' + sid, kind: 'linkbld', site_id: sid, value: JSON.stringify({ ...p.state, listings_at: p.due.listings ? iso : p.state.listings_at, resources_at: p.due.resources ? iso : p.state.resources_at, wayback_at: p.due.wayback ? iso : p.state.wayback_at, broken_at: p.due.broken ? iso : p.state.broken_at,
      podcasts_at: p.due.podcasts ? iso : p.state.podcasts_at, assets_at: p.due.assets ? iso : p.state.assets_at, last_run: iso }), updated_at: iso },
    summary: { press: press.length, digests: outreach_rows.filter(o => o.type === 'digest' && o.status !== 'not_fit').length,
      podcasts: outreach_rows.filter(o => o.type === 'podcast' && o.status !== 'not_fit').length, podcasts_read: second.filter(o => o.r.site_id === sid && o.r.kind === 'podcast_site').length,
      asset_ideas: asset_ideas.length, asset_pages: compPages.length, qualified: outreach_rows.filter(o => !['not_fit', 'fix'].includes(o.status)).length, not_fit: outreach_rows.filter(o => o.status === 'not_fit').length, needs_contact: outreach_rows.filter(o => o.status === 'needs_contact').length,
      ready: ready.length, to_draft: jobs.length, redirects: fixes.length, listings_missing: listing_rows.filter(l => l.status === 'missing' || l.status === 'unknown').length, listings_to_check: listing_rows.filter(l => l.status === 'unknown').length,   /* BL-B P2-9: an unknown listing is a to-do too */ listings_linked: listing_rows.filter(l => l.status === 'linked').length,
      impact_reads: impact_rows.filter(r => r.kind === 'link' && !['too_early', 'cant_tell'].includes(r.verdict)).length,
      page_changes: impact_rows.filter(r => r.kind === 'page_change').length,
      change_reads: impact_rows.filter(r => r.kind === 'page_change' && !['too_early', 'cant_tell'].includes(r.verdict)).length,
      // B11-2: what our own re-read of the won links found. `won_unchecked` is deliberately its own number: a bot wall is not a lost link.
      won_checked: won_checks.length, won_live: won_checks.filter(w => w.state === 'live').length, won_at_risk: won_checks.filter(w => w.state === 'at_risk').length,
      won_lost: won_checks.filter(w => w.state === 'lost').length, won_unchecked: won_checks.filter(w => w.state === 'not_checked').length,
      // CR17-E (195): new wins (a site we wrote to now links), "won" rows that were not wins, pitches waiting for a page of yours
      won_new: won_checks.filter(w => w.new_win).length, won_corrected: won_checks.filter(w => w.state === 'not_won').length, no_page: outreach_rows.filter(o => o.status === 'held').length,
      // BL-B: the client's own to-dos (directories, lists), held drafts healed or re-queued, farms refused
      todo: finalRows().filter(o => o.status === 'todo').length, todo_new: outreach_rows.filter(o => o.status === 'todo' && (myOutreach.find(m => kOf(m) === kOf(o)) || {}).status !== 'todo').length,
      profile_hold, expert_new: expert_new.length, brand_links: listing_rows.filter(l => l.category === 'brand').length, brand_linked: listing_rows.filter(l => l.category === 'brand' && l.status === 'linked').length,   // R3-P5
      regated: regated.length, regated_drafted: regated.filter(x => x.ok).length, requeued: requeued.size, farms_refused: outreach_rows.filter(o => /link-farm, scraper or spam site in your own link data/.test(String(o.fit_reason || ''))).length } } });
}
return out.length ? out : [{ json: { skip: true } }];
