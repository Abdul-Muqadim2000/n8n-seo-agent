// Index coverage: every page we know of this website, and which of them Google is asked about today (DESIGN §1.1-§1.4, §3). Merged from the
// stored index rows, the sitemap tree, the Site Tracker's inventory (seo_pages), the pages we wrote and published (seo_content_log) and
// Search Console's pages with impressions (seo_ladders is not read: publish detection writes every published ladder page to the content
// log); evidence that costs no quota first (impressions in the last 28 days; a Site Tracker inspection of the same URL in the last 3 days,
// reused); then the plan inside the day's cap. Fix wave 1: the sitemap tree counts only when read COMPLETELY (E1); the site's host is the
// canonical host or the home page's final host (E5); Search Console by page per window with truncation known (E8); our own and the
// sitemap's pages first when the 6,000 cap is reached (E12); stored rows on another form of an address move (E4), long-gone rows are pruned
// (X16); only addresses inside a URL-prefix property are asked (E5). A website with no Search Console access keeps its stored rows (E14).
// Wave 2 (DESIGN_WAVE2.md): the website's own links (Site Links: the home page and up to 10 parent pages) give every page its `linked_by`
// ('unread' when the home page could not be read) and add the pages they link to that no other source names (source `home`, §2.1); the
// opt-in sitemap submission is decided here (IX.submitPlan, §2.5: the client's switch, the build's kill switch, full access, the property).
// Wave 2 review: sitemaps.list counts only as a real answer (W2, IX.sitemapsListOf); a page whose parent was not read today keeps what was
// stored (W5, `unread_parents`); the plan carries its outlook for the app (`will_submit`, `blocked`, W1).
// ---- the daily key-page watch and Google's view of those pages (G11 + G25, 2026-10-13; system review FIX_PLAN.md) ----
// G11: a monthly audit cannot see a page that went noindex on the 3rd. Every day the key pages are fetched raw and cheaply (one plain GET
// each, no JavaScript, no paid API) and compared with what we stored: HTTP status, a redirect that appeared, `noindex`, the canonical, the
// title - plus a hash of robots.txt per site. A change that matters raises an alert the same day; an unchanged page raises none.
// G11's second half: when somebody presses "I fixed this" in the app on an audit finding, that one finding is re-checked on these pages
// within a day instead of waiting for the next monthly audit (PW.recheck).
// G25: Search Console's URL Inspection API says what *Google* thinks of a page - indexed or not, which canonical it chose, when it last
// crawled it, mobile usability and rich results. Its quota is 2,000 queries a day and 600 a minute per property, so the pages rotate
// (never inspected first, then the oldest inspection) and whatever the budget does not reach is reported as "not checked", never as fine.
const PW = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  // the n8n Code sandbox has no URL constructor (live finding 2026-10-02), so hosts and paths are read with regexes
  const hostOf = (u) => { const m = S(u).match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase() : ''; };
  const bare = (h) => S(h).toLowerCase().replace(/^www\./, '');
  const pathOf = (u) => { const p = S(u).replace(/^https?:\/\/[^\/]*/i, '').replace(/#.*$/, ''); return p || '/'; };
  // host-agnostic identity of a URL: crawls, sitemaps and canonicals disagree about www and the trailing slash
  const ukey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/$/, '') || S(u).toLowerCase();
  const same = (a, b) => !!a && !!b && ukey(a) === ukey(b);
  // >>> LOCALE RULE (CR17-FX-INDEX, review R1 M4): ONE text in _index_kit.js, _page_watch.js and _moves.js (build_v4.py section 194 checks they are the
  // same). A same-site redirect that only adds a language / country prefix (/x -> /ae/x, / -> /en/), or sends a deep page to a bare locale root,
  // answers where OUR server sits (Doha), not what Google's crawler sees: never a move, never a cause.
  const localeRedirect = (from, to) => {
    const LOC = /^\/[a-z]{2}(?:[-_][a-z]{2,4})?(?=\/|$)/i;
    const pa = (u) => String(u == null ? '' : u).trim().replace(/^https?:\/\/[^\/?#]*/i, '').replace(/[?#].*$/, '') || '/';
    const f = pa(from), t = pa(to);
    if (!LOC.test(t) || LOC.test(f)) return false;
    if ((t.replace(LOC, '') || '/').replace(/\/+$/, '').toLowerCase() === f.replace(/\/+$/, '').toLowerCase()) return true;
    return /^\/[a-z]{2}(?:[-_][a-z]{2,4})?\/?$/i.test(t) && f !== '/';
  };
  // <<< LOCALE RULE
  // the shared entity decoder, inlined (v5/code/_entities.js; build section 122 asserts the two stay identical): named, decimal and hex, one pass
  const entDecode = /*__ENT_BEGIN__*/(() => {
  const N = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·', laquo: '«', raquo: '»', euro: '€', pound: '£', deg: '°' };
  return (s) => String(s == null ? '' : s).replace(/&(?:#[xX]([0-9a-fA-F]+)|#(\d+)|([a-zA-Z][a-zA-Z0-9]*));/g, (m, h, d, n) => {
    if (h !== undefined || d !== undefined) { const cp = h !== undefined ? parseInt(h, 16) : Number(d); if (cp === 160) return ' '; try { return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m; } catch (e) { return m; } }
    const k = n.toLowerCase(); return Object.prototype.hasOwnProperty.call(N, k) ? N[k] : m;
  });
})()/*__ENT_END__*/;
  const strip = (s) => entDecode(S(s).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

  // ---- a small, stable fingerprint (FNV-1a, 32 bit): no crypto module is available in the sandbox ----
  const hash = (text) => {
    const t = S(text); let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  };

  // ---- what one raw fetch tells us about a page ----
  // `res` is an n8n HTTP Request answer with fullResponse + responseFormat text (so the body is under `data`, not `body`) and redirects NOT
  // followed: a key page that starts redirecting is itself a change worth knowing about.
  const signals = (res) => {
    const r = res || {};
    const status = n0(r.statusCode ?? r.status);
    const headers = r.headers || {};
    const hdr = (name) => { const k = Object.keys(headers).find(x => x.toLowerCase() === name); return k ? S(Array.isArray(headers[k]) ? headers[k].join(', ') : headers[k]) : ''; };
    const body = S(r.body ?? r.data);
    const failed = !status && (r.error || !body);
    if (failed) return { ok: false, error: S((r.error && (r.error.message || r.error.description)) || r.error || 'no answer').slice(0, 200), status: 0 };
    const xrobots = hdr('x-robots-tag');
    const head = body.slice(0, 200000);
    const metas = head.match(/<meta\b[^>]*>/gi) || [];
    const metaOf = (name) => {
      for (const m of metas) {
        if (!new RegExp('\\b(?:name|property)\\s*=\\s*["\']?' + name + '["\']?', 'i').test(m)) continue;
        const c = m.match(/\bcontent\s*=\s*"([^"]*)"/i) || m.match(/\bcontent\s*=\s*'([^']*)'/i) || m.match(/\bcontent\s*=\s*([^\s>]+)/i);
        if (c) return S(c[1]);
      }
      return '';
    };
    const robotsMeta = metaOf('robots') || metaOf('googlebot');
    const noindex = /\bnone\b|\bnoindex\b/i.test(robotsMeta) || /\bnone\b|\bnoindex\b/i.test(xrobots);
    const titles = (head.match(/<title[^>]*>[\s\S]*?<\/title>/gi) || []).map(t => strip(t.replace(/<\/?title[^>]*>/gi, '')));
    const canonRe = /<link\b[^>]*\brel\s*=\s*["']?canonical["']?[^>]*>/gi;
    const canons = (head.match(canonRe) || []).map(l => { const h = l.match(/\bhref\s*=\s*"([^"]*)"/i) || l.match(/\bhref\s*=\s*'([^']*)'/i); return h ? S(h[1]) : ''; }).filter(Boolean);
    const h1s = (body.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi) || []).map(x => strip(x).slice(0, 200)).filter(Boolean);
    return {
      ok: true, status,
      location: status >= 300 && status < 400 ? S(hdr('location')).slice(0, 500) : '',
      noindex, noindex_source: noindex ? (/\bnone\b|\bnoindex\b/i.test(robotsMeta) ? 'meta robots' : 'X-Robots-Tag header') : '',
      robots_meta: robotsMeta.slice(0, 120), canonical: (canons[0] || '').slice(0, 500), canonicals: canons.length,
      title: (titles[0] || '').slice(0, 300), titles: titles.length, description: metaOf('description').slice(0, 400),
      h1: (h1s[0] || ''), h1s: h1s.length, bytes: body.length, error: '',
    };
  };

  // ---- robots.txt: a state machine that follows what Google does (client report 2026-11-17, devaicon.com F5; build section 194) ----
  // Google's robots.txt rules (developers.google.com/search/docs/crawling-indexing/robots/robots_txt): 2xx is read as served; 3xx is followed
  // up to five hops and an unresolved chain counts as a 404; 4xx (except 429) means "no robots.txt": Google crawls everything; 5xx and 429
  // mean Google stops crawling for 12 hours, then uses its last copy for up to 30 days; an HTML page served as robots.txt is parsed for rules
  // and the rest ignored. The watch used to hash whatever came back: devaicon's 404 page (20 KB of Next.js HTML) became "2,085 characters of
  // rules" and a High alert, and every new deploy id in that page raised it again. Now: a state (ok / missing / unreachable / html), the
  // PARSED rules (groups, allow / disallow lines, sitemap lines) compared as rules, and a severity that says what Google will do.
  const ROBOTS_V = 2;   // the fingerprint below is of the parsed rules; a stored fingerprint of another version is a baseline, never a change
  const robotsParse = (text) => {
    const groups = []; const sitemaps = []; let cur = null; let lastUA = false;
    for (const raw of S(text).replace(/\r/g, '').split('\n')) {
      const line = raw.replace(/#.*$/, '').trim(); if (!line) continue;
      const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) { lastUA = false; continue; }
      const field = m[1].toLowerCase(), value = S(m[2]);
      if (field === 'user-agent') { if (!cur || !lastUA) { cur = { agents: [], lines: [] }; groups.push(cur); } cur.agents.push(value.toLowerCase()); lastUA = true; continue; }
      lastUA = false;
      if (field === 'sitemap') { if (value) sitemaps.push(value); continue; }
      if (field !== 'disallow' && field !== 'allow') continue;
      if (!cur) { cur = { agents: ['*'], lines: [] }; groups.push(cur); }
      cur.lines.push({ allow: field === 'allow', path: value });
    }
    // which groups apply to Googlebot: its own group wins over `*`, and groups naming the same agent are merged (as Google's parser does)
    const forGoogle = groups.filter(g => g.agents.includes('googlebot'));
    const applies = (forGoogle.length ? forGoogle : groups.filter(g => g.agents.includes('*'))).flatMap(g => g.lines);
    const text2 = groups.map(g => 'user-agent: ' + g.agents.join(', ') + (g.lines.length ? '\n' + g.lines.map(l => (l.allow ? 'allow: ' : 'disallow: ') + l.path).join('\n') : '')).join('\n')
      + (sitemaps.length ? (groups.length ? '\n' : '') + sitemaps.map(x => 'sitemap: ' + x).join('\n') : '');
    // one line per rule, with the agents it is for: what a diff compares (a reordered file or a comment changes nothing)
    const facts = [...new Set(groups.flatMap(g => g.lines.map(l => (l.allow ? 'Allow: ' : 'Disallow: ') + (l.path || '(empty)') + ' for ' + g.agents.map(a => a === '*' ? 'every crawler' : a === 'googlebot' ? 'Googlebot' : a).join(', ')))
      .concat(sitemaps.map(x => 'Sitemap: ' + x)))];
    return { groups, sitemaps, applies, text: text2, facts, google_group: forGoogle.length ? 'googlebot' : '*' };
  };
  const isHtml = (ctype, text) => /text\/html|application\/xhtml/i.test(S(ctype)) || /^\s*(?:<!doctype html|<html[\s>]|<head[\s>])/i.test(S(text).slice(0, 400));
  const robotsRead = (res) => {
    const r = res || {}; const status = n0(r.statusCode ?? r.status); const text = S(r.body ?? r.data);
    const headers = r.headers || {};
    const ctype = S((Object.keys(headers).find(k => k.toLowerCase() === 'content-type') && headers[Object.keys(headers).find(k => k.toLowerCase() === 'content-type')]) || '');
    const errText = S((r.error && (r.error.message || r.error.description)) || r.error || '');
    const none = { groups: [], sitemaps: [], applies: [], text: '', facts: [] };
    const out = (state, p, extra) => ({ ok: true, state, status, hash: state === 'ok' || state === 'html' ? hash(p.text) : '', v: ROBOTS_V, length: p.text.length,
      rules: p.applies, groups: p.groups.slice(0, 30), sitemaps: p.sitemaps.slice(0, 20), text: p.text.slice(0, 1500), facts: p.facts.slice(0, 60), content_type: ctype.slice(0, 80),
      blocks: (url) => {
        if ((state !== 'ok' && state !== 'html') || !p.applies.length) return null;   // no file, or nothing that applies: nothing is blocked by it
        const path = pathOf(url);
        let best = null;
        for (const l of p.applies) {
          if (!l.path) continue;                                              // `Disallow:` with no path allows everything
          const pat = l.path.replace(/\*+/g, '*');
          const rx = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
          if (!rx.test(path)) continue;
          if (!best || l.path.length > best.path.length || (l.path.length === best.path.length && l.allow)) best = l;   // longest rule wins, Allow wins a tie
        }
        return best ? !best.allow : false;
      }, error: '', ...(extra || {}) });
    if (!status) {
      // a chain longer than Google's five hops is treated as a 404 by Google: "missing", not "could not be read"
      if (/redirect/i.test(errText)) return out('missing', none, { reason: 'redirect_chain', status: 0 });
      return { ok: false, state: 'not_read', status: 0, error: (errText || 'no answer').slice(0, 200), hash: '', rules: [], groups: [], sitemaps: [], text: '', facts: [], v: ROBOTS_V };
    }
    if (status >= 300 && status < 400) return { ...out('unresolved', none), ok: false, location: S((Object.keys(headers).find(k => k.toLowerCase() === 'location') && headers[Object.keys(headers).find(k => k.toLowerCase() === 'location')]) || ''), error: 'robots.txt redirects (' + status + ')' };
    if (status === 429 || status >= 500) return out('unreachable', none);
    if (status >= 400) return out('missing', none);
    if (isHtml(ctype, text)) return out('html', robotsParse(text));
    return out('ok', robotsParse(text));
  };
  const BAD_ROBOTS = ['missing', 'unreachable', 'html'];
  const prevRobots = (prev) => {
    if (typeof prev === 'string') return prev ? { v: ROBOTS_V, hash: prev, state: 'ok', text: '', facts: null } : {};
    const p = prev || {};
    const st = S(p.state) || (n0(p.status) >= 200 && n0(p.status) < 300 ? 'ok' : n0(p.status) === 429 || n0(p.status) >= 500 ? 'unreachable' : n0(p.status) >= 400 ? 'missing' : '');
    return { v: n0(p.v), hash: S(p.hash), state: st, text: S(p.text), facts: Array.isArray(p.facts) ? p.facts : null, last_good_hash: S(p.last_good_hash), last_good_at: S(p.last_good_at),
      last_good_text: S(p.last_good_text), bad_runs: n0(p.bad_runs) };
  };
  const disallowsOf = (text) => [...new Set(S(text).split('\n').filter(l => /^disallow: \S/.test(l)).map(l => l.slice(10).trim()))];
  // the whole site closed to Google, or to every crawler (`*` covers Bing and the AI search fetchers too)
  const rootBlock = (robots) => (robots.groups || []).some(g => (g.agents || []).some(a => a === '*' || a === 'googlebot') && (g.lines || []).some(l => !l.allow && l.path === '/'))
    || (robots.rules || []).some(l => !l.allow && l.path === '/');
  /**
   * The site's robots.txt as a change of its own. prev: the stored reading (seo_cache `watch:<site>`: v, hash, state, text, facts, last good
   * copy, bad_runs) or, in the older form, only a fingerprint string; robots: robotsRead() of today; o.newly_blocked: key pages the new rules
   * block that were crawlable before. -> null (nothing to say) or { code, severity, label, text, from, to, state }
   */
  const robotsChange = (prev, robots, o) => {
    const opts = o || {};
    if (!robots || robots.ok === false) return null;                       // not read, or a redirect we could not follow: no claim at all
    const P = prevRobots(prev); const now = S(robots.state) || 'ok';
    const mk = (code, severity, text) => ({ code, severity, label: CODES[code].label, text, from: P.hash || P.state, to: S(robots.hash) || now, state: now });
    if (!P.state && !P.hash) return null;                                   // the first reading is a baseline
    const legacy = P.v !== ROBOTS_V;                                          // a fingerprint of the old kind: the state compares, the rules do not
    const rulesLine = (txt) => { const d = disallowsOf(txt); return d.length ? ' (' + d.slice(0, 4).map(x => 'Disallow ' + x).join(', ') + (d.length > 4 ? ', and ' + (d.length - 4) + ' more' : '') + ')' : ''; };
    const prevText = P.text || P.last_good_text;
    if (now === 'missing') {
      if (P.state === 'missing') return null;
      const blockedNothing = !legacy && P.state === 'ok' && !disallowsOf(prevText).length;
      return mk('robots_missing', blockedNothing ? 'low' : 'medium', 'robots.txt is missing' + (robots.reason === 'redirect_chain' ? ' (it redirects more than five times, which Google treats as missing)' : ' (it answers ' + robots.status + ')')
        + '. Google then crawls everything: nothing is blocked, but your rules' + rulesLine(prevText) + ' and the Sitemap line no longer apply. Put the file back if this was not on purpose.');
    }
    if (now === 'unreachable') {
      if (P.state === 'unreachable') return P.bad_runs === 1
        ? mk('robots_unreachable', 'critical', 'robots.txt still answers ' + robots.status + ' (second check in a row). Google has paused crawling your site and uses its last copy of the file; fix the server so robots.txt answers again.')
        : null;
      return mk('robots_unreachable', 'high', 'robots.txt answers ' + robots.status + ' (a server error). While this lasts Google stops crawling your site for up to 12 hours, then uses its last copy of the file for up to 30 days. Check the server or the CDN in front of it.');
    }
    if (now === 'html') {
      if (P.state === 'html') return null;
      return mk('robots_html', 'medium', 'robots.txt answers a web page instead of a rules file. Google tries to read rules from it and ignores the rest, so your rules' + rulesLine(prevText) + ' may no longer apply. Serve the plain text file at /robots.txt.');
    }
    // now === 'ok'
    if (BAD_ROBOTS.includes(P.state)) {
      const same = P.last_good_hash && P.last_good_hash === S(robots.hash);
      if (!same && P.last_good_hash && rootBlock(robots)) return mk('robots_changed', 'high', 'robots.txt is back, but it now closes the whole site to crawlers (Disallow: /). Remove that line unless you mean to leave search.');
      return mk('robots_back', 'info', 'robots.txt is back' + (same ? ' with the same rules as on ' + (S(P.last_good_at).slice(0, 10) || 'the last good check') + '.' : P.last_good_hash ? ' with rules that differ from the last good copy: read it once.' : '.'));
    }
    if (legacy || !P.hash || P.hash === S(robots.hash)) return null;
    // a real change of the rules: say which rules, and how much it matters for Google
    const was = P.facts ? new Set(P.facts) : null; const isNow = new Set(robots.facts || []);
    const added = was ? [...isNow].filter(x => !was.has(x)) : []; const removed = was ? [...was].filter(x => !isNow.has(x)) : [];
    const blocked = (opts.newly_blocked || []).filter(Boolean);
    const severity = (blocked.length || rootBlock(robots)) ? 'high' : 'medium';
    const diff = (added.length ? ' Added: ' + added.slice(0, 5).join('; ') + (added.length > 5 ? '; and ' + (added.length - 5) + ' more' : '') + '.' : '')
      + (removed.length ? ' Removed: ' + removed.slice(0, 5).join('; ') + (removed.length > 5 ? '; and ' + (removed.length - 5) + ' more' : '') + '.' : '');
    return mk('robots_changed', severity, 'robots.txt changed.' + (diff || ' Its rules are different from the last check.')
      + (blocked.length ? ' It now stops Google crawling ' + blocked.length + ' of your key pages: ' + blocked.slice(0, 3).map(pathOf).join(', ') + (blocked.length > 3 ? ', and more' : '') + '.' : '')
      + (rootBlock(robots) && !blocked.length ? ' It closes the whole site to crawlers (Disallow: /), so Google and the AI search tools stop reading it.' : ''));
  };

  // ---- a page that started redirecting: where does it land? (build section 194) ----
  // Google: a 301 / 308 tells the indexing pipeline the target should be canonical (the old address's place moves to the new one); a 302 / 307
  // does not, and keeps the old address in search (developers.google.com/search/docs/crawling-indexing/301-redirects). So a permanent move to
  // a working page of the same site is good news (Info), a temporary one is Medium, and a redirect to a broken, unindexable or foreign page,
  // or a deep page sent to the home page (a soft 404 for Google), is High or Critical. `hop` is the target read with the redirect followed.
  const absUrl = (location, base) => {
    const l = S(location); if (!l) return '';
    if (/^https?:\/\//i.test(l)) return l;
    const origin = (S(base).match(/^(https?:\/\/[^\/?#]+)/i) || [])[1] || ''; if (!origin) return '';
    if (/^\/\//.test(l)) return (S(base).match(/^(https?:)/i) || ['', 'https:'])[1] + l;
    if (l.charAt(0) === '/') return origin + l;
    return origin + (pathOf(base).replace(/[^\/]*$/, '') || '/') + l;
  };
  const redirectVerdict = (x) => {
    const o = x || {}; const status = n0(o.status); const from = S(o.url); const to = absUrl(o.location, from);
    const hop = o.hop || null; const permanent = status === 301 || status === 308;
    const where = to ? pathOf(to) : '';
    const v = (verdict, code, severity, text) => ({ verdict, code, severity, label: CODES[code].label, text, to });
    if (!to) return v('broken', 'page_redirect_bad', 'high', 'The page now redirects (' + status + ') but does not say where to, so visitors and Google land nowhere.');
    if (bare(hostOf(to)) !== bare(hostOf(from))) return v('offsite', 'page_redirect_bad', 'high', 'The page now sends visitors to another website (' + to + '). Google drops it from your site\'s results; if this is not on purpose, remove the redirect.');
    // CR17-FX-INDEX (M4): a language / country redirect for our server's location is not a move and not a problem we can judge
    if (localeRedirect(from, to)) return v('locale', 'page_locale', 'info', 'The page sends our reader to ' + where + ', a language or country version for where our server is. Google crawls from elsewhere and may not get this redirect, so the page is not treated as moved.');
    if (pathOf(from).replace(/\/+$/, '') !== '' && where.replace(/\/+$/, '') === '') return v('home', 'page_redirect_bad', 'high', 'The page now sends visitors to your home page. Google treats a page sent to the home page like a page that is gone, so its place in search is lost. Redirect it to the page that replaced it, or keep it.');
    const hostOnly = ukey(to) === ukey(from);
    if (!hop || hop.ok === false) {
      if (hop && /redirect/i.test(S(hop.error))) return v('loop', 'page_redirect_bad', 'high', 'The page now redirects (' + status + ' to ' + where + ') and the redirects never end in a page (more than five hops or a loop).');
      return v('unread', 'page_redirects', 'medium', 'The page now redirects (' + status + ' to ' + where + '). The new address could not be read today; we check it again with the next watch.');
    }
    const hs = n0(hop.status);
    if (hs >= 400 && hs < 500) return v('gone', 'page_redirect_bad', 'critical', 'The page now redirects to ' + where + ', which is gone (' + hs + '): visitors and Google land on an error page.');
    if (hs >= 500) return v('error', 'page_redirect_bad', 'high', 'The page now redirects to ' + where + ', which answers a server error (' + hs + ').');
    if (hs >= 300) return v('loop', 'page_redirect_bad', 'high', 'The page now redirects to ' + where + ', which redirects again too many times.');
    if (hop.noindex) return v('noindex', 'page_redirect_bad', 'high', 'The page now redirects to ' + where + ', which asks search engines not to index it, so neither address can be found in Google.');
    const canonOk = !S(hop.canonical) || ukey(hop.canonical) === ukey(to);
    if (!permanent) return v('temporary', 'page_redirects', 'medium', 'The page now redirects temporarily (' + status + ') to ' + where + '. Google keeps the old address in search while a redirect is temporary; use a permanent (301) redirect if the move is final.');
    if (!canonOk) return v('canonical_elsewhere', 'page_redirects', 'medium', 'The page moved permanently to ' + where + ', but that page names ' + S(hop.canonical) + ' as its main version, so Google may show neither. Point the redirect at the main version.');
    if (hostOnly) return v('moved', 'page_moved', 'info', 'The page now opens at ' + to + ', the same page on your main address. Nothing to do.');
    return v('moved', 'page_moved', 'info', 'The page moved permanently to ' + where + ', which works' + (o.expected ? '. This is the redirect your Steps on your website asked for' : '')
      + '. Google moves the old address\'s place in search to the new one. We watch the new address from now on.');
  };

  /**
   * CR17-FX-INDEX (review R1 L3): a moved address read again (once a week) no longer redirects permanently to the page it moved to. The move is
   * cleared (the address is watched again); our rows stay on the new address, said here so a person decides. -> one change (Low).
   */
  const moveUndone = (url, movedTo, status, redirectTo) => {
    const st = n0(status); const now = (st === 301 || st === 308) && S(redirectTo) ? 'it now redirects to ' + pathOf(redirectTo)
      : st >= 300 && st < 400 ? 'it now redirects temporarily (' + st + ')' + (S(redirectTo) ? ' to ' + pathOf(redirectTo) : '') : 'it answers ' + st;
    return { code: 'move_undone', severity: 'low', label: CODES.move_undone.label, from: S(movedTo), to: st + (S(redirectTo) ? ' ' + S(redirectTo) : ''),
      text: 'This address no longer redirects permanently to ' + pathOf(movedTo) + ': ' + now + '. We watch it again from the next check. Your keyword ladder, published pages and AI questions still use ' + pathOf(movedTo) + '.' };
  };

  // ---- what changed since the stored reading, and how loudly to say it ----
  // `prev` is the stored seo_page_watch row (or null for a page nobody has watched yet), `now` the signals of this run.
  // Build section 194: the severity is what Google does with the change, not the fact that something changed - a permanent move to a working
  // page and a canonical that now names the page itself are fixes (Info), a changed title is Low (Info when it is a page we just published).
  const CODES = {
    page_gone: { severity: 'critical', label: 'page gone' },
    page_error: { severity: 'critical', label: 'server error' },
    noindex_added: { severity: 'critical', label: 'noindex added' },
    robots_blocked: { severity: 'critical', label: 'blocked by robots.txt' },
    page_redirects: { severity: 'medium', label: 'page now redirects' },
    page_redirect_bad: { severity: 'high', label: 'redirects to a page that does not work' },
    page_moved: { severity: 'info', label: 'page moved' },
    page_locale: { severity: 'info', label: 'language or country redirect' },
    move_undone: { severity: 'low', label: 'redirect removed' },
    canonical_moved: { severity: 'high', label: 'canonical moved' },
    canonical_removed: { severity: 'low', label: 'canonical removed' },
    canonical_fixed: { severity: 'info', label: 'canonical points at the page itself' },
    robots_changed: { severity: 'medium', label: 'robots.txt changed' },
    robots_missing: { severity: 'medium', label: 'robots.txt missing' },
    robots_unreachable: { severity: 'high', label: 'robots.txt unreachable' },
    robots_html: { severity: 'medium', label: 'robots.txt is a web page' },
    robots_back: { severity: 'info', label: 'robots.txt is back' },
    title_changed: { severity: 'low', label: 'title changed' },
    page_back: { severity: 'info', label: 'page answers again' },
    noindex_removed: { severity: 'info', label: 'noindex gone' },
  };
  const compare = (prev, now, o) => {
    const opts = o || {}; const out = [];
    const add = (code, text, from, to, sev) => out.push({ code, severity: sev || CODES[code].severity, label: CODES[code].label, text, from: S(from), to: S(to) });
    if (!now || now.ok === false) return out;                                 // a failed fetch is "not checked", never a change
    const first = !prev || !S(prev.checked_at);
    const was = prev || {};
    const wasStatus = n0(was.status), nowStatus = n0(now.status);
    const url = S(opts.url);
    if (!first) {
      if (wasStatus >= 200 && wasStatus < 400 && nowStatus >= 500) add('page_error', 'The page answers ' + nowStatus + ' (it answered ' + wasStatus + ' before)', wasStatus, nowStatus);
      else if (wasStatus >= 200 && wasStatus < 400 && nowStatus >= 400) add('page_gone', 'The page is gone: it answers ' + nowStatus + ' (it answered ' + wasStatus + ' before)', wasStatus, nowStatus);
      else if (wasStatus >= 400 && nowStatus >= 200 && nowStatus < 300) add('page_back', 'The page answers ' + nowStatus + ' again (it answered ' + wasStatus + ' before)', wasStatus, nowStatus);
      if (nowStatus >= 300 && nowStatus < 400 && !(wasStatus >= 300 && wasStatus < 400)) {
        const rv = opts.redirect || null;   // the verdict on where it lands (Watch Compare reads the target); without it: Medium, said as such
        if (rv) add(rv.code, rv.text, wasStatus, nowStatus + ' ' + S(now.location), rv.severity);
        else add('page_redirects', 'The page now redirects (' + nowStatus + ' to ' + (S(now.location) || 'an address it does not name') + '). Where it lands was not checked in this run.', wasStatus, nowStatus + ' ' + S(now.location));
      } else if (nowStatus >= 300 && nowStatus < 400 && opts.redirect) {
        // CR17-FX-INDEX (review R1 M1): a page that keeps redirecting is judged again every day by where it lands. When today's verdict differs
        // from the stored one (seo_page_watch.redirect_verdict; '' on rows before this fix = a baseline, nothing said), the change is raised:
        // a target that broke after a move (moved -> gone) is Critical the same day, a temporary redirect whose target is gone gets louder.
        // An unread target ('unread') says nothing; a target that works again closes the open alert in the lifecycle (present() is false).
        const rv = opts.redirect; const pv = S(was.redirect_verdict);
        if (pv && rv.verdict !== 'unread' && rv.verdict !== pv && rv.verdict !== 'moved' && rv.verdict !== 'locale') add(rv.code, rv.text, wasStatus + ' ' + pv, nowStatus + ' ' + S(now.location), rv.severity);
      }
      if (now.noindex && !was.noindex) add('noindex_added', 'The page tells search engines not to index it (' + S(now.noindex_source) + ': "' + S(now.robots_meta || 'noindex') + '")', '', S(now.noindex_source));
      if (!now.noindex && was.noindex) add('noindex_removed', 'The page no longer tells search engines to leave it out', S(was.noindex_source), '');
      // the title and the canonical are only compared between two readings of a page that was answering: the title of yesterday's 404
      // ("Not found") is not a baseline, so a page that comes back is "answers again", never "the title changed".
      const wasOk = wasStatus >= 200 && wasStatus < 300;
      if (wasOk && nowStatus >= 200 && nowStatus < 300) {
        const selfNow = S(now.canonical) && same(now.canonical, url || now.url || '');
        const selfWas = S(was.canonical) && same(was.canonical, url || was.url || '');
        if (S(was.canonical) && !S(now.canonical)) {
          if (selfWas) add('canonical_removed', 'The canonical tag is gone (it pointed at the page itself). Google usually still treats the page as its own main version; put the tag back to be sure.', S(was.canonical), '');
          else add('canonical_fixed', 'The canonical tag that pointed at ' + S(was.canonical) + ' is gone, so Google can index this page under its own address again.', S(was.canonical), '');
        } else if (S(now.canonical) && S(was.canonical) && !same(now.canonical, was.canonical)) {
          if (selfNow) add('canonical_fixed', 'The canonical now points at the page itself (it pointed at ' + S(was.canonical) + '). That is right: Google can index this page under its own address.', S(was.canonical), S(now.canonical));
          else add('canonical_moved', 'The canonical now points at ' + S(now.canonical) + ' (it pointed at ' + S(was.canonical) + '), so Google is asked to show that page instead of this one.', S(was.canonical), S(now.canonical));
        }
        if (S(was.title) && S(now.title) && S(was.title) !== S(now.title)) {
          if (opts.own_title) add('title_changed', 'Your new title is live: "' + S(now.title) + '" (it was "' + S(was.title) + '").', S(was.title), S(now.title), 'info');
          else add('title_changed', 'The title changed to "' + S(now.title) + '" (it was "' + S(was.title) + '").', S(was.title), S(now.title));
        }
      }
    }
    // a page we are seeing for the first time is a baseline, never a change — that includes one robots.txt already blocked before we looked
    if (!first && opts.robots_blocked === true && opts.robots_blocked_before !== true) add('robots_blocked', 'robots.txt now stops Google crawling ' + (url || 'this page'), '', 'disallowed');
    return out;
  };
  const state = (changes, now) => (!now || now.ok === false) ? 'not_checked' : ((changes || []).some(c => c.severity !== 'info') ? 'changed' : 'ok');
  const worst = (changes) => { const order = ['critical', 'high', 'medium', 'low', 'info']; return (changes || []).map(c => c.severity).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] || ''; };

  // ---- the alert lifecycle (build section 194; Conductor's model: one incident per condition, closed when the condition is gone) ----
  // Every alert names its condition: the site, the page (or robots.txt) and the family of the change. While the condition lasts there is ONE
  // open alert (last_seen_at, count), never a new row a day; when the watch reads the page and the condition is gone the alert is resolved
  // with the sentence that says why (resolved_at, resolution). A change that is good news (a page moved to a working address, a canonical
  // that now names the page) is recorded resolved at once: nothing is left for the client to do. Rows written before section 194 carry no
  // condition key; it is read back from their message id (watch:<site>:<code>:<page hash>:<day>).
  const FAMILY = { page_gone: 'status', page_error: 'status', page_back: 'status', noindex_added: 'noindex', noindex_removed: 'noindex', robots_blocked: 'robots_blocked',
    page_redirects: 'redirect', page_redirect_bad: 'redirect', page_moved: 'redirect', page_locale: 'redirect', canonical_moved: 'canonical', canonical_removed: 'canonical_tag', canonical_fixed: 'canonical',
    title_changed: 'title', move_undone: 'move', robots_missing: 'robots_state', robots_unreachable: 'robots_state', robots_html: 'robots_state', robots_back: 'robots_state', robots_changed: 'robots_rules' };
  // the codes that close their family's open alert instead of opening one
  const CLOSES = { page_back: true, noindex_removed: true, page_moved: true, canonical_fixed: true, robots_back: true };
  const conditionKey = (site_id, code, page) => 'watch:' + S(site_id) + ':' + (FAMILY[code] || code) + ':' + hash(ukey(page));
  /** The condition of a stored alert row: its own key, or read back from a message id written before section 194. */
  const conditionOf = (row) => {
    const r = row || {};
    if (S(r.condition_key)) {
      const m = S(r.condition_key).match(/^watch:(.+):([a-z_]+):([0-9a-f]{8})$/); if (!m) return null;
      // CR17-FX-INDEX (L1): a "canonical removed" row stored under the shared canonical family (its message id names the code) is its own condition
      if (m[2] === 'canonical' && /^watch:.+:canonical_removed:[0-9a-f]{8}:/.test(S(r.message_id))) return { key: 'watch:' + m[1] + ':canonical_tag:' + m[3], site_id: m[1], family: 'canonical_tag', page_hash: m[3] };
      return { key: S(r.condition_key), site_id: m[1], family: m[2], page_hash: m[3] };
    }
    const m = S(r.message_id).match(/^watch:(.+):([a-z_]+):([0-9a-f]{8}):\d{4}-\d\d-\d\d$/);
    if (!m || m[2] === 'recheck') return null;
    const family = FAMILY[m[2]] || m[2];
    return { key: 'watch:' + m[1] + ':' + family + ':' + m[3], site_id: m[1], family, page_hash: m[3], legacy: true, code: m[2] };
  };
  const isOpenRow = (r) => S((r || {}).status || 'new') !== 'resolved' && !S((r || {}).resolved_at);
  /** Is the condition of `family` still true of a page read today? null = this family cannot be judged from one reading (an event). */
  const present = (family, p, ctx) => {
    if (!p || p.ok === false) return null;
    const st = n0(p.status);
    if (family === 'status') return st >= 400;
    if (family === 'noindex') return !!p.noindex;
    // CR17-FX-INDEX (review R1 M2): robots.txt not read today or unreachable (Google keeps its last copy) cannot judge a block: unknown, kept open
    if (family === 'robots_blocked') return p.robots_blocked === true ? true : p.robots_blocked === false ? false : null;
    if (family === 'redirect') return st >= 300 && st < 400 && S((ctx || {}).verdict) !== 'moved' && S((ctx || {}).verdict) !== 'locale';
    if (family === 'canonical') return st >= 200 && st < 300 && !!S(p.canonical) && !same(p.canonical, p.url);
    // CR17-FX-INDEX (review R1 L1): "canonical removed" lasts while the page has no canonical tag
    if (family === 'canonical_tag') return st >= 200 && st < 300 ? !S(p.canonical) : null;
    // CR17-FX-INDEX (L3): a removed redirect is a notice until the address redirects permanently again
    if (family === 'move') return (st === 301 || st === 308) ? false : null;
    return null;   // title / robots rules: events, open until somebody marks them seen
  };
  const RESOLVED_TEXT = {
    status: (p) => n0(p.status) >= 300 && n0(p.status) < 400 ? 'The address no longer answers with an error: it now redirects (' + n0(p.status) + ').' : 'The page answers ' + n0(p.status) + ' again.',
    noindex: () => 'The page no longer asks search engines to leave it out.',
    robots_blocked: () => 'robots.txt no longer blocks this page.',
    redirect: (p, ctx) => n0(p.status) >= 200 && n0(p.status) < 300 ? 'The page answers at its own address again.'
      : S((ctx || {}).verdict) === 'locale' ? 'The redirect is a language or country version for where our server is, not a move.'
      : 'The page now moves permanently to ' + pathOf((ctx || {}).to || p.location) + ', which works.',
    canonical: () => 'The canonical now points at the page itself.',
    move: () => 'The address redirects permanently again.',
    canonical_tag: (p) => 'The canonical tag is back' + (same(p.canonical, p.url) ? ', pointing at the page itself.' : ', and it names ' + S(p.canonical) + ' as the main version.'),
  };
  /**
   * One run's alert rows for one site. o: { site_id, domain, now, changes, pages (Watch Compare page states with `verdict` / `moved_to`),
   * robots (today's robots state), open (stored alert rows of this site), moved ([{ from, to }] addresses the watch stopped reading because
   * they moved), ran_late (sentence or '') }. -> { rows (exact seo_console_alerts columns), resolved, updated, opened }
   */
  const lifecycle = (o) => {
    const x = o || {}; const nowIso = S(x.now) || new Date().toISOString(); const day = nowIso.slice(0, 10);
    const site_id = S(x.site_id), domain = S(x.domain);
    const openRows = (x.open || []).filter(r => r && isOpenRow(r) && S(r.source || 'page_watch') === 'page_watch');
    const byKey = new Map();
    // TR28-F L23 (techand.ai, alert of 2026-11-03): rows written before section 194 can hold one condition twice; closing it closes them all
    for (const r of openRows) { const c = conditionOf(r); if (!c || c.site_id !== site_id) continue; if (!byKey.has(c.key)) byKey.set(c.key, { row: r, c, more: [] }); else byKey.get(c.key).more.push(r); }
    const pageByHash = new Map((x.pages || []).filter(p => p && p.ok !== false && S(p.url)).map(p => [hash(ukey(p.url)), p]));
    const movedByHash = new Map((x.moved || []).filter(m => m && S(m.from)).map(m => [hash(ukey(m.from)), m]));
    const rows = []; const out = { rows, resolved: 0, updated: 0, opened: 0 };
    const late = S(x.ran_late) ? ' Ran late: ' + S(x.ran_late) : '';
    const base = (r) => ({ site_id, domain, kind: 'page_watch', source: 'page_watch', severity: S(r.severity), subject: S(r.subject).slice(0, 200), summary: S(r.summary).slice(0, 1000),
      received_at: S(r.received_at) || nowIso, message_id: S(r.message_id).slice(0, 200), status: S(r.status) || 'new', condition_key: S(r.condition_key), last_seen_at: S(r.last_seen_at) || S(r.received_at) || nowIso,
      count: n0(r.count) || 1, resolved_at: S(r.resolved_at), resolution: S(r.resolution).slice(0, 500) });
    // CR17-FX-INDEX (review R1 L6): "Mark as seen" (ack_by / ack_at) is written by the app only. A row this run creates starts with both empty; a
    // row it updates or resolves carries neither field, so the upsert (auto-mapped, partial on update) never overwrites a mark saved while the
    // watch ran. FRESH = the columns of a new row.
    const FRESH = { ack_by: '', ack_at: '' };
    const done = new Set();
    const resolve = (k, sentence) => { const e = byKey.get(k); if (!e || done.has(k)) return; done.add(k);
      for (const r of [e.row, ...(e.more || [])]) rows.push({ ...base(r), condition_key: k, status: 'resolved', resolved_at: nowIso, resolution: S(sentence).slice(0, 500), last_seen_at: S(r.last_seen_at) || S(r.received_at) || nowIso });
      out.resolved += 1; };
    const subjectOf = (c, page) => (S(c.label).charAt(0).toUpperCase() + S(c.label).slice(1) + ': ' + (S(page).replace(/^https?:\/\//, '') || domain)).slice(0, 200);
    const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    // 1. today's changes: open, update or resolve
    for (const c of (x.changes || [])) {
      const page = S(c.url); const k = conditionKey(site_id, c.code, page);
      if (done.has(k)) continue;   // one condition, one row per run
      const text = (S(c.text) + (/^robots_/.test(c.code) ? '' : ' Checked ' + nowIso.slice(0, 16).replace('T', ' ') + ' UTC by the daily key-page watch.') + late).slice(0, 1000);
      if (CLOSES[c.code] || c.severity === 'info') {
        if (byKey.has(k)) { resolve(k, S(c.text)); continue; }
        // good news with nothing open: recorded as a resolved notice, so the history shows it and nobody has to act on it
        rows.push({ ...base({}), ...FRESH, severity: 'info', subject: subjectOf(c, page), summary: text, received_at: nowIso, message_id: ('watch:' + site_id + ':' + S(c.code) + ':' + hash(ukey(page)) + ':' + day).slice(0, 200),
          status: 'resolved', condition_key: k, last_seen_at: nowIso, count: 1, resolved_at: nowIso, resolution: 'Nothing to do.' });
        out.opened += 1; continue;
      }
      if (byKey.has(k) && !done.has(k)) {
        const e = byKey.get(k); done.add(k);
        // a condition only grows louder in place; robots.txt's state is replaced by its new state (missing after unreachable is Medium again), and so
        // is where a redirect lands (CR17-FX-INDEX M1: a gone target fixed back to a temporary redirect is Medium again, never a stale Critical)
        const sev = FAMILY[c.code] === 'robots_state' || FAMILY[c.code] === 'redirect' || (order[c.severity] ?? 5) < (order[S(e.row.severity)] ?? 5) ? c.severity : S(e.row.severity);
        rows.push({ ...base(e.row), condition_key: k, severity: sev, subject: subjectOf(c, page), summary: text, last_seen_at: nowIso, count: (n0(e.row.count) || 1) + 1, status: 'new' });
        out.updated += 1; continue;
      }
      rows.push({ ...base({}), ...FRESH, severity: S(c.severity), subject: subjectOf(c, page), summary: text, received_at: nowIso,
        message_id: ('watch:' + site_id + ':' + S(c.code) + ':' + hash(ukey(page)) + ':' + day).slice(0, 200), status: 'new', condition_key: k, last_seen_at: nowIso, count: 1 });
      done.add(k); byKey.set(k, { row: rows[rows.length - 1], c: { key: k } }); out.opened += 1;
    }
    // 2. the open alerts nobody touched today: still true (seen again) or gone (resolved)
    for (const [k, e] of byKey) {
      if (done.has(k)) continue;
      const fam = e.c.family;
      if (fam === 'robots_state') {
        const rs = x.robots || null; if (!rs || rs.ok === false) continue;
        if (S(rs.state) === 'ok') { resolve(k, 'robots.txt answers again.'); continue; }
        done.add(k); rows.push({ ...base(e.row), condition_key: k, last_seen_at: nowIso, count: (n0(e.row.count) || 1) + 1, status: 'new' }); out.updated += 1; continue;
      }
      const p = pageByHash.get(e.c.page_hash);
      if (!p) {
        const mv = movedByHash.get(e.c.page_hash);
        if (mv && ['status', 'redirect', 'canonical', 'canonical_tag', 'noindex', 'robots_blocked', 'title'].includes(fam)) resolve(k, 'This address now moves permanently to ' + pathOf(mv.to) + ', which works. We watch the new address.');
        continue;   // not read today: nothing is claimed
      }
      const st3 = n0(p.status) >= 300 && n0(p.status) < 400;
      if (st3 && S(p.verdict) === 'moved' && fam !== 'redirect') { resolve(k, 'This address now moves permanently to ' + pathOf(p.moved_to || p.redirect_to) + ', which works. We watch the new address.'); continue; }
      const isNow = present(fam, p, { verdict: p.verdict, to: p.moved_to || p.redirect_to });   // null: cannot be judged today (kept open, nothing claimed)
      if (isNow === null) {
        // an event (title, robots rules) that started before section 194: it stays open until marked seen, but a title alert on a page that
        // moved away is closed with the move
        if (fam === 'title' && n0(p.status) >= 300 && n0(p.status) < 400 && S(p.verdict) === 'moved') resolve(k, 'This address now moves permanently to ' + pathOf(p.moved_to || p.redirect_to) + ', which works.');
        continue;
      }
      if (!isNow) resolve(k, (RESOLVED_TEXT[fam] || (() => 'The condition is gone.'))(p, { to: p.moved_to || p.redirect_to, verdict: p.verdict }));
      else { done.add(k); rows.push({ ...base(e.row), condition_key: k, last_seen_at: nowIso, count: (n0(e.row.count) || 1) + 1, status: 'new' }); out.updated += 1; }
    }
    return out;
  };

  // ---- "I fixed this": one audit finding, re-checked on the key pages we just fetched ----
  // Only what a raw fetch of the key pages can honestly answer is answered. Anything else (a crawl of the whole site, Search Console,
  // speed data) says so and waits for the audit - it never comes back "fixed" on a guess.
  const RULES = [
    { rule: 'broken_pages', re: /broken pages|do not return 200|not return 200|4xx|5xx/i, label: 'a key page that does not answer 200',
      test: (p) => n0(p.status) >= 400 },
    { rule: 'redirecting_pages', re: /internal urls that redirect|meta refresh/i, label: 'a key page that redirects',
      test: (p) => n0(p.status) >= 300 && n0(p.status) < 400 },
    { rule: 'noindex', re: /noindex|not indexable/i, label: 'a key page that asks not to be indexed', test: (p) => !!p.noindex },
    { rule: 'robots_blocked', re: /blocked by robots\.txt/i, label: 'a key page robots.txt blocks', test: (p) => p.robots_blocked === true },
    { rule: 'missing_title', re: /missing title tag/i, label: 'a key page with no title', test: (p) => n0(p.status) < 300 && !S(p.title) },
    { rule: 'multiple_titles', re: /more than one title tag/i, label: 'a key page with more than one title tag', test: (p) => n0(p.titles) > 1 },
    { rule: 'title_short', re: /title shorter than/i, label: 'a key page title under 30 characters', test: (p) => n0(p.status) < 300 && S(p.title) && S(p.title).length < 30 },
    { rule: 'title_long', re: /title longer than/i, label: 'a key page title over 60 characters', test: (p) => S(p.title).length > 60 },
    { rule: 'missing_description', re: /missing meta description/i, label: 'a key page with no meta description', test: (p) => n0(p.status) < 300 && !S(p.description) },
    { rule: 'description_short', re: /meta description shorter than/i, label: 'a key page description under 70 characters', test: (p) => n0(p.status) < 300 && S(p.description) && S(p.description).length < 70 },
    { rule: 'description_long', re: /meta description longer than/i, label: 'a key page description over 160 characters', test: (p) => S(p.description).length > 160 },
    { rule: 'missing_h1', re: /missing h1/i, label: 'a key page with no H1', test: (p) => n0(p.status) < 300 && !S(p.h1) },
    { rule: 'multiple_h1', re: /more than one h1/i, label: 'a key page with more than one H1', test: (p) => n0(p.h1s) > 1 },
    { rule: 'missing_canonical', re: /missing canonical tag/i, label: 'a key page with no canonical tag', test: (p) => n0(p.status) < 300 && !S(p.canonical) },
    { rule: 'canonical_other', re: /canonical points to a different page/i, label: 'a key page whose canonical points elsewhere',
      test: (p) => n0(p.status) < 300 && S(p.canonical) && !same(p.canonical, p.url) },
    { rule: 'http_pages', re: /served over http\b|link to http urls/i, label: 'a key page on http', test: (p) => /^http:\/\//i.test(S(p.url)) },
  ];
  const recheckRule = (finding) => {
    const text = S((finding || {}).title) || S((finding || {}).finding_key).split('|').slice(1).join('|');
    if (!text) return null;
    return RULES.find(r => r.re.test(text)) || null;
  };
  /** finding + the pages this run read -> { state: 'fixed' | 'still_open' | 'not_checked', note, checked, hits } */
  const recheck = (finding, pages) => {
    const list = (pages || []).filter(p => p && p.ok !== false && S(p.url) && S(p.kind) !== 'robots');
    const r = recheckRule(finding);
    const title = S((finding || {}).title) || S((finding || {}).finding_key);
    if (!r) return { state: 'not_checked', rule: '', checked: list.length, hits: [],
      note: 'The daily key-page watch cannot judge "' + title + '" on its own (it needs the full crawl, Search Console or speed data). The next audit decides it.' };
    if (!list.length) return { state: 'not_checked', rule: r.rule, checked: 0, hits: [],
      note: 'No key page could be read in this check, so nothing was judged. It is tried again with the next daily watch.' };
    const hits = list.filter(p => { try { return !!r.test(p); } catch (e) { return false; } }).map(p => S(p.url));
    return hits.length
      ? { state: 'still_open', rule: r.rule, checked: list.length, hits: hits.slice(0, 10),
          note: 'Still open on ' + hits.length + ' of the ' + list.length + ' key pages checked (' + r.label + '): ' + hits.slice(0, 3).join(', ') + (hits.length > 3 ? ' …' : '') + '.' }
      : { state: 'fixed', rule: r.rule, checked: list.length, hits: [],
          note: 'Fixed on the ' + list.length + ' key pages checked (no ' + r.label + ' left). The next full audit checks the rest of the site.' };
  };

  // ---- B5-8 (2026-10-15, benchmark area 5): what we already know changed, and what that orders ----
  // Ahrefs' Always-On Audit picks the next URL to re-crawl partly from IndexNow pings (ahrefs.com/blog/always-on-audit). We OPERATE
  // IndexNow for the customer (v4.12) and we write their pages ourselves, so we hold the same signal and used it for nothing: the
  // queues were ordered "oldest reading first", which puts the page we changed on Monday behind a page nobody has touched in a year.
  // Three free signals, all already stored:
  //   * seo_ai_pages.submitted_at / submitted_via  - the IndexNow and Bing submissions AI Growth makes every week
  //   * seo_content_log.published_at / started_at  - the published-page log (what the Content Cadence wrote, and when it went live)
  //   * seo_ai_targets.written_at                  - the AI answer / refresh pages
  // INVARIANTS rule 1 lives in the return value: a table that could NOT be read is `not_read` with its reason, which is not the same
  // answer as "nothing changed this week", and every consumer prints whichever of the two it got.
  const FRESH_DAYS = 7;
  const CHANGE_LABEL = { indexnow: 'submitted to IndexNow', bing: 'submitted to Bing', published: 'published', written: 'written' };
  const changedPages = (sources, o) => {
    const opts = o || {};
    const days = Math.max(1, n0(opts.days) || FRESH_DAYS);
    const nowMs = Date.parse(S(opts.now)) || Date.now();
    const cutoff = nowMs - days * 864e5;
    const map = new Map(); const sources_read = []; const not_read = [];
    for (const src of (sources || [])) {
      const name = S(src && src.name) || 'a stored table';
      if (!src || src.read === false) { not_read.push({ source: name, reason: S(src && src.reason) || 'the table could not be read in this run' }); continue; }
      let used = 0;
      for (const r of (src.rows || [])) {
        const url = S(src.url ? src.url(r) : r.url);
        const ts = Date.parse(S(src.at ? src.at(r) : r.updated_at));
        if (!/^https?:\/\//i.test(url) || !Number.isFinite(ts) || ts < cutoff || ts > nowMs + 864e5) continue;
        const kind = S(src.kind ? src.kind(r) : src.default_kind) || 'written';
        const k = ukey(url); const prev = map.get(k);
        if (!prev || ts > prev.ts) map.set(k, { url, ts, at: new Date(ts).toISOString().slice(0, 10), kind, label: CHANGE_LABEL[kind] || kind, source: name });
        used += 1;
      }
      sources_read.push({ source: name, rows: (src.rows || []).length, within_window: used });
    }
    const read = sources_read.length > 0;
    const count = map.size;
    const basis = !read
      ? 'not available: none of the recent-change signals could be read in this run (' + (not_read.map(x => x.source + ' - ' + x.reason).join('; ') || 'no source was offered') + ')'
      : count
        ? 'measured: ' + count + ' page(s) we submitted or wrote in the last ' + days + ' days, from ' + sources_read.map(x => x.source).join(' + ')
          + (not_read.length ? ' (' + not_read.map(x => x.source + ' could not be read: ' + x.reason).join('; ') + ')' : '')
        : 'measured: no page was submitted or written in the last ' + days + ' days by the signals we hold (' + sources_read.map(x => x.source).join(' + ') + ')'
          + (not_read.length ? '; ' + not_read.map(x => x.source + ' could not be read: ' + x.reason).join('; ') : '');
    return { map, read, count, window_days: days, as_of: new Date(nowMs).toISOString().slice(0, 10), sources_read, not_read, basis,
      pages: [...map.values()].sort((a, b) => b.ts - a.ts).slice(0, 25).map(p => ({ url: p.url, at: p.at, kind: p.kind, label: p.label, source: p.source })) };
  };
  /** The freshness of one URL against a changedPages() result, or null when nothing is known about it. */
  const changeOf = (changed, url) => (changed && changed.map && changed.map.get(ukey(url))) || null;
  /**
   * B5-8: puts the pages we know changed at the front of a queue and leaves the rest in the order they arrived.
   * `then` is the queue's own comparator, so the existing order survives underneath. Returns the sentence a report prints:
   * a signal that could not be read NEVER reads as "nothing changed".
   */
  const freshFirst = (list, changed, o) => {
    const opts = o || {};
    const then = typeof opts.then === 'function' ? opts.then : () => 0;
    const ts = (p) => { const c = changeOf(changed, p && p.url); return c ? c.ts : 0; };
    const ordered = (list || []).slice().sort((a, b) => (ts(b) - ts(a)) || then(a, b));
    const first = ordered.filter(p => ts(p) > 0);
    const days = (changed && changed.window_days) || FRESH_DAYS;
    const order = S(opts.order) || 'oldest reading first';
    const note = !changed ? ''
      : !changed.read ? 'The pages we know changed could not be read in this run, so the order is the usual one: ' + order + '.'
        : first.length ? first.length + ' page(s) we submitted or wrote in the last ' + days + ' days are checked first ('
            + first.slice(0, 3).map(p => { const c = changeOf(changed, p.url); return pathOf(p.url) + ' ' + c.label + ' ' + c.at; }).join(', ')
            + (first.length > 3 ? ', ...' : '') + '), because a page that has just changed is the page most likely to have changed again.'
          : 'No page was submitted or written in the last ' + days + ' days, so the order is the usual one: ' + order + '.';
    return { ordered, first, note, changed_known: !!(changed && changed.read), changed_count: first.length };
  };
  // ---- G25: URL Inspection within the quota ----
  const QUOTA_PER_DAY = 2000;        // Search Console URL Inspection API, per property (developers.google.com/webmaster-tools/limits)
  const QUOTA_PER_MINUTE = 600;      // the same page, per property
  const PER_RUN = 150;               // what one weekly Site Tracker run spends per property: 7.5% of the day's quota
  const PER_AUDIT = 100;             // what one audit spends (it also runs on demand, several times a day on a bad day)
  /**
   * Chooses which pages to inspect now: never inspected first, then the oldest inspection, importance breaking ties. Everything the
   * budget does not reach comes back under `skipped` so the report can say "not checked" instead of implying the page is fine.
   * pages: [{ url, weight, inspect_at }]; cap: how many this run may spend.
   */
  const inspectBudget = (pages, cap, o) => {
    const opts = o || {};
    const limit = Math.max(0, Math.min(n0(cap) || PER_RUN, QUOTA_PER_DAY - n0(opts.used)));
    const seen = new Set(); const list = [];
    for (const p of (pages || [])) { const k = ukey(p.url); if (!S(p.url) || seen.has(k)) continue; seen.add(k); list.push(p); }
    const ts = (p) => { const t = Date.parse(S(p.inspect_at)); return Number.isFinite(t) ? t : 0; };   // 0 = never inspected, so it goes first
    // B5-8 (2026-10-15): a page we submitted to IndexNow or wrote this week goes in front of the rotation - it is the one most likely
    // to have changed since Google last looked. Without that signal (or when it could not be read) the order is exactly what it was.
    const fresh = freshFirst(list, opts.changed || null,
      { then: (a, b) => ts(a) - ts(b) || n0(b.weight) - n0(a.weight) || S(a.url).localeCompare(S(b.url)), order: 'oldest inspection first' });
    const ordered = fresh.ordered;
    const take = ordered.slice(0, limit), skipped = ordered.slice(limit);
    return { take, skipped, limit, quota: QUOTA_PER_DAY, changed_first: fresh.changed_count, changed_known: fresh.changed_known, order_note: fresh.note,
      note: 'URL Inspection is capped at ' + QUOTA_PER_DAY + ' pages a day per Search Console property (Google\'s quota); this run asked about '
        + take.length + ' of ' + ordered.length + ' key pages, oldest inspection first'
        + (skipped.length ? ', so ' + skipped.length + ' are reported as "not checked" until the next run.' : '.')
        + (fresh.note ? ' ' + fresh.note : '') };
  };
  /** One URL Inspection answer -> what Google thinks. A permission or quota error is an error, never "not indexed". */
  const inspection = (res) => {
    const r = res || {};
    const ir = (r.inspectionResult || {});
    const idx = ir.indexStatusResult || null;
    const mob = ir.mobileUsabilityResult || null;
    const rich = ir.richResultsResult || null;
    const gErr = () => { const e = r.error; if (!e) return ''; if (typeof e === 'string') return e.slice(0, 200); const ctx = (e.context && e.context.data) || {}; const inner = (ctx.error && typeof ctx.error === 'object') ? ctx.error : null; return S((inner && inner.message) || e.message || e.description || e.status || JSON.stringify(e)).slice(0, 200); };
    const err = r.error ? gErr() : (idx ? '' : 'no inspection result');
    const quota = /quota|rate limit|RESOURCE_EXHAUSTED|429/i.test(err);
    const denied = /permission|forbidden|403|unauthor|invalid_grant/i.test(err);
    if (err) return { ok: false, error: err, error_kind: quota ? 'quota' : denied ? 'access' : 'error', indexed: null, verdict: '', coverage: '',
      robots: '', last_crawl: '', google_canonical: '', user_canonical: '', canonical_ok: null, canonical_host_only: false, mobile_usable: null, mobile_issues: [], mobile_verdict: '', mobile_note: '', rich_results: [], rich_verdict: '',
      not_checked: quota ? 'Google\'s daily URL Inspection quota for this property is used up: not checked today.' : denied ? 'Search Console access is missing for this property: not checked.' : 'The inspection failed: not checked (' + err + ').' };
    // R10 (2026-10-13, re-rating §3.11): Google retired the Mobile Usability report and the API now answers `VERDICT_UNSPECIFIED` with no
    // issue list for every page (45 of 45 live on 2026-10-13). That is NOT CHECKED. The live run read it as "not mobile-friendly" and raised
    // a High finding on 45 of 47 pages with empty evidence, ranked second of 60. Only a FAIL that names at least one issue is a real problem;
    // every other answer (unspecified, neutral, missing, a FAIL with nothing behind it) is unknown, with the reason said out loud.
    const mobVerdict = S(mob && mob.verdict).toUpperCase();
    const mobIssues = mob && Array.isArray(mob.issues) ? mob.issues.map(i => S(i.message) || S(i.issueType)).filter(Boolean).slice(0, 5) : [];
    const mobUsable = mobVerdict === 'PASS' ? true : (mobVerdict === 'FAIL' && mobIssues.length) ? false : null;
    const mobNote = mobUsable !== null ? ''
      : (mobVerdict === 'FAIL' ? 'Search Console reports a mobile problem without naming an issue, so mobile usability was not checked.'
        : mobVerdict === 'NEUTRAL' ? 'Search Console gave no mobile verdict for this page, so mobile usability was not checked.'
          : 'Search Console no longer answers mobile usability (Google retired the Mobile Usability report), so it was not checked.');
    return {
      ok: true, error: '', error_kind: '', verdict: S(idx.verdict), indexed: S(idx.verdict) === 'PASS', coverage: S(idx.coverageState),
      indexing_state: S(idx.indexingState), robots: S(idx.robotsTxtState), last_crawl: S(idx.lastCrawlTime),
      google_canonical: S(idx.googleCanonical), user_canonical: S(idx.userCanonical),
      // R59 (2026-10-16): Google choosing the SAME page on the OTHER host (https://techand.ai/x for our https://www.techand.ai/x) is a
      // canonical Google did not take — `same` is host-agnostic on purpose (crawls and sitemaps disagree about www), so it called this "same
      // as ours" and the daily watch could never see the split. The host is compared here, and a host-only difference is named.
      canonical_ok: (!S(idx.googleCanonical) || !S(idx.userCanonical)) ? null : (same(idx.googleCanonical, idx.userCanonical) && hostOf(idx.googleCanonical) === hostOf(idx.userCanonical)),
      canonical_host_only: !!S(idx.googleCanonical) && !!S(idx.userCanonical) && same(idx.googleCanonical, idx.userCanonical) && hostOf(idx.googleCanonical) !== hostOf(idx.userCanonical),
      mobile_usable: mobUsable, mobile_issues: mobIssues, mobile_verdict: mobVerdict, mobile_note: mobNote,
      rich_verdict: rich ? S(rich.verdict) : '',
      rich_results: rich && rich.detectedItems ? rich.detectedItems.map(d => S(d.richResultType)).filter(Boolean) : [],
      not_checked: '',
    };
  };
  /** The index picture over a set of inspections, with what was not checked said out loud (G25). */
  const coverage = (inspections, o) => {
    const opts = o || {};
    const list = (inspections || []).filter(Boolean);
    const ok = list.filter(i => i.ok !== false && !i.error);
    const by = {}; for (const i of ok) { const k = S(i.coverage) || S(i.verdict) || 'unknown'; by[k] = (by[k] || 0) + 1; }
    const failed = list.filter(i => i.ok === false || i.error);
    const indexed = ok.filter(i => i.indexed === true).length;
    const notIndexed = ok.filter(i => i.indexed === false);
    const canonMismatch = ok.filter(i => i.canonical_ok === false);
    const mobileBad = ok.filter(i => i.mobile_usable === false);
    const richTypes = [...new Set(ok.flatMap(i => i.rich_results || []))];
    const notChecked = n0(opts.not_checked) + failed.length;
    // R10: mobile usability is reported on its own terms — how many pages Google really answered about, and the reason when it answered about none
    const mobileChecked = ok.filter(i => i.mobile_usable !== null).length;
    const mobileNote = (ok.length && !mobileChecked)
      ? (S((ok.find(i => S(i.mobile_note)) || {}).mobile_note) || 'Search Console no longer answers mobile usability (Google retired the Mobile Usability report), so it was not checked.')
      : '';
    return { checked: ok.length, indexed, not_indexed: notIndexed.length, by_state: by, failed: failed.length, not_checked: notChecked,
      not_checked_reason: notChecked ? (S(opts.not_checked_reason) || (failed[0] && failed[0].not_checked) || 'not checked in this run') : '',
      canonical_mismatch: canonMismatch.length, mobile_bad: mobileBad.length, mobile_checked: mobileChecked,
      mobile_not_checked: ok.length - mobileChecked, mobile_note: mobileNote,
      rich_results: richTypes, quota: QUOTA_PER_DAY, quota_note: S(opts.quota_note),
      // never "fine": a page nobody inspected is counted apart from the ones Google answered about
      text: ok.length
        ? indexed + ' of ' + ok.length + ' key pages are indexed' + (notIndexed.length ? ', ' + notIndexed.length + ' are not' : '')
          + (notChecked ? ', ' + notChecked + ' were not checked' : '') + ' (Search Console URL Inspection; quota ' + QUOTA_PER_DAY + ' pages a day per property)'
        : 'No page could be inspected in Search Console' + (notChecked ? ' (' + notChecked + ' not checked: ' + (S(opts.not_checked_reason) || (failed[0] && failed[0].not_checked) || 'no access') + ')' : '') };
  };

  return { signals, robotsRead, robotsParse, compare, robotsChange, redirectVerdict, moveUndone, state, worst, recheck, recheckRule, inspectBudget, inspection, coverage, hash,
    changedPages, changeOf, freshFirst, conditionKey, conditionOf, lifecycle, present,
    CODES, FAMILY, RULES, QUOTA_PER_DAY, QUOTA_PER_MINUTE, PER_RUN, PER_AUDIT, FRESH_DAYS, ROBOTS_V,
    helpers: { hostOf, bare, pathOf, ukey, same, strip, S, n0, absUrl, localeRedirect } };
})();
// ---- Index coverage (2026-10-29, docs/indexing-2026-10-29/DESIGN.md): which pages Google left out, why, and what to do ----
// Pure functions only (no clock, no network, no table): every caller passes `now`, so the harness replays any day. Inlined by
// build_index_coverage.py into the nodes of SEO Agent - Index Coverage, AFTER the page-watch kit (PW): the URL Inspection answer is read with
// PW.inspection (one reading rule for every caller) and the raw page with PW.signals; the fields PW does not read (pageFetchState, crawledAs,
// referringUrls, sitemap) are read here from the same answer, so PW and its three callers are untouched.
// What this never does: claim a page "will be indexed", call "not checked" fine or not indexed, inspect more than its cap, or advise a fix
// for a page Google is right to leave out (alternates, redirects, intended noindex / robots blocks, removed pages, low-value listings).
// The n8n Code sandbox has no URL constructor and makes Object.defineProperty / setPrototypeOf no-ops: hosts and paths are read with regexes.
const IX = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const DAY = 864e5;
  const CFG = {
    cap_default: 300, cap_min: 20, cap_max: 1200,   // URL Inspection a site a day (Google: 2,000 a day per property, shared by every tool)
    quota_per_day: 2000,
    fetch_cap: 60,                                 // our own page reads a site a day (not-indexed pages only)
    sitemaps_max: 50, urls_max: 5000, pages_max: 6000,
    probe_per_site: 2,                             // inspections asked first; a quota / access answer stops the site's rest for the day
    new_days: 30, wait_days: 21, reuse_days: 3, lag_days: 3,
    new_schedule: [1, 3, 7, 14, 28],               // days after publish / first sight a new page is inspected
    improve_schedule: [0.5, 3, 7, 14, 28],         // days after the client published an improved version (improved_at) the page is inspected
    recheck: [7, 14, 28],                          // a not-indexed page: 7, then 14, then every 28 days
    person_after: 4,                               // unchanged re-checks before a person is asked to look
    watch_days: 28, watch_quiet_days: 56, leave_out_days: 56, lost_recheck_days: 7, fetch_refresh_days: 7,
    freeze_max_days: 30,                           // a rollout still "open" in the feed after this many days no longer freezes anything
    impact_after_days: 7, impact_window_max: 28, impact_window_min: 7, impact_recent_days: 60, impact_min_impr: 50,
    impact_refresh_days: 7, impact_z: 1.96, impact_rel: 0.2,
    links_max: 5, dropped_max: 20, impact_pages_max: 30,
    // fix wave 1 (2026-10-29, docs/indexing-2026-10-29/FIX_CONTRACT.md)
    google_fresh_days: 14,                         // E2: a Google crawl younger than this is never overruled by our own fetch
    sa_rows: 25000, sa_max_rows: 50000,            // X3: Search Analytics page rows per request, and the hard stop per window (two pages)
    sa_windows: [90, 28, 14, 7],                   // X3: one page-dimension query per window (no date dimension)
    robots_max: 50000, home_links_max: 500,        // what the run keeps of robots.txt and of the home page's own links
    moves_max: 500, prune_gone_days: 120, history_keep_days: 400,   // E4 URL moves, X16 retention
    fix_recheck_days: 1, fix_slow_after_days: 7, fix_slow_recheck_days: 7,   // X7: a fix seen on the site is re-inspected within a day
    ask_max: 5, ask_ours_days: 7,                  // X8: "ask Google to read it", at most 5 pages a site a week
    rate_retry_max: 100,                           // E13: inspections answered with a per-minute limit, asked again after a minute
    // fix wave 2 (2026-10-29, ENGINE_BUILD.md "Fix wave 2")
    ask_window_days: 7,                            // N6: at most ask_max NEW "ask Google" marks a site in any 7 days (rolling)
    sitemap_rounds: 7,                             // N7: rounds of the sitemap tree (1: home, robots.txt, the roots; then children in batches)
    sitemap_batch_first: 2, sitemap_batch_max: 10, // N7: sitemaps read in one round: 2 while nothing is known of their size, then sized by
                                                   //     the addresses the children read so far held, never more than 10 at once
    sitemap_read_bytes: 8e6, page_read_bytes: 3e6, // N7 / X2: the most of one answer a Code node reads (a longer sitemap is read in part)
    watch_minutes: 50, watch_refused_minutes: 30, watch_max: 30,   // N5: the day's chain is watched (every 50 minutes, so the waiting
                                                   //     dispatch stays inside the 3,600 s execution limit even if n8n counted the wait) until every website is done
    gave_up_after: 2,                              // N5: a website whose run of the day did not finish twice is left for tomorrow
    // fix wave 3 (2026-10-30, ENGINE_BUILD.md "Fix wave 3")
    sitemap_batch_deep: 8,                         // R3: unknown-size sitemaps read at once after an index of indexes was read (three-level trees)
    run_max_minutes: 62,                           // R8: an unfinished run row younger than this may still be running (executionTimeout 3,600 s)
    // wave 2 (2026-10-30, docs/indexing-2026-10-29/DESIGN_WAVE2.md)
    parents_max: 10,                               // §2.1: parent pages (/a/b -> /a) read a run, besides the home page
    linked_by_max: 3,                              // §2.1: source URLs kept in seo_index_pages.linked_by
    link_from_max: 3, link_min_score: 1.0,         // §2.2: link suggestions: at most 3, each with a real topic overlap (IDF-weighted)
    link_generic_share: 0.4,                       // §2.2: a word on more than 40% of the candidate pages (the site's name, its menu) says nothing
    ask_reoffer_days: 28, ask_wait_note_days: 14,  // §2.3: a page the client asked Google about is offered again after 28 days; the 14-day note
    ask_first_check_hours: 20, ask_recheck_days: 3, ask_read_note_days: 28,   // §2.3: the check-back inspections after "I asked Google"
    submit_space_days: 7, submit_max: 3, submit_denied_days: 28,   // §2.5: one submission per sitemap per 7 days, 3 sitemaps a run; a 403 holds
    submissions_keep: 10,                          // §2.5: submissions carried in seo_index_runs.sitemaps_json
    // wave 3 (2026-11-12, docs/indexing-2026-10-29/DESIGN_WAVE3.md)
    escalate_days: 21,                             // §2.2: a page Google never visited in 3 weeks of watching goes to "Needs you"
    short_words: 300,                              // §2.2: a page under this many words (our read) is short
    ask_daily_new: 3, ask_daily_hours: 20,         // §2.6: at most 3 NEW "ask Google" marks a day (a 20-hour window: the daily run's start
                                                   //     drifts by minutes, and a strict 24 hours would skip every other day)
    ask_window_max: 10,                            // §2.6: at most 10 NEW marks in any ask_window_days (7); at most ask_max (5) shown at once
    read_after_ask_days: 7,                        // §2.8: "read after asking" in the weekly summary
    do_first: 5,                                   // §2.7: the top of the priority list
    indexnow_cap: 500, indexnow_ai_days: 30,       // §2.3: URLs a site a run; a URL AI Growth sent in the last 30 days is not sent again
    indexnow_space_hours: 20,                      // §4: one IndexNow POST a site a day
    dates_min_urls: 5, dates_share: 0.5, dates_flat_urls: 10,   // §2.5: "no usable dates" = >= 5 URLs and (< 50% with lastmod, or >= 10 URLs and one date)
  };
  // ---- URLs: strict parsing (E11), canonical host, host-agnostic keys, own host only ----
  // A URL is read only when it is plain http(s)://host[:80|443]/path?query: no userinfo, no backslash, no whitespace, no IP literal, no bare
  // name, no other port. Everything this workflow fetches is REBUILT from that parse ('https://' + host + path + query), so a string that a
  // WHATWG parser would read differently (http://169.254.169.254\@site.com/) is refused instead of fetched.
  const parseUrl = (u) => {
    const s = S(u).replace(/#[\s\S]*$/, '');
    if (!s || /[\\\s<>"`{}|^]/.test(s)) return null;
    const m = s.match(/^(https?):\/\/([^\/?#]*)([^?#]*)(\?[^#]*)?$/i); if (!m) return null;
    const auth = m[2]; if (!auth || /[@\\[\]]/.test(auth)) return null;
    const hm = auth.match(/^([a-z0-9.-]+)(?::(\d{1,5}))?$/i); if (!hm) return null;
    const host = hm[1].toLowerCase().replace(/\.$/, '');
    if (hm[2] && hm[2] !== '80' && hm[2] !== '443') return null;
    if (!/\./.test(host) || /^[.-]|\.\.|[.-]$/.test(host) || host === 'localhost' || /\.(?:localhost|local|internal|arpa)$/.test(host)) return null;
    if (/^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+)){0,3}$/i.test(host)) return null;   // 127.0.0.1, 10.0.0.1, 169.254.169.254, 0x7f000001, 2130706433
    return { scheme: m[1].toLowerCase(), host, path: m[3] || '/', query: m[4] && m[4] !== '?' ? m[4] : '' };
  };
  const hostOf = (u) => { const p = parseUrl(u); return p ? p.host : ''; };
  const bare = (h) => S(h).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '');
  const pathOf = (u) => { const p = parseUrl(u); if (p) return p.path; const m = S(u).match(/^https?:\/\/[^\/?#]*([^?#]*)/i); return (m && m[1]) || '/'; };
  const queryOf = (u) => { const p = parseUrl(u); if (p) return p.query; const m = S(u).match(/^[^?#]*(\?[^#]*)/); return m && m[1] !== '?' ? m[1] : ''; };
  /** Host-agnostic identity: scheme, www, a trailing slash and the fragment do not make another page; the query does (a filter page is another page). */
  const key = (u) => {
    const x = parseUrl(decodeXml(u)); if (!x) return '';
    return (bare(x.host) + x.path.replace(/\/+$/, '') + x.query).toLowerCase();
  };
  const same = (a, b) => !!key(a) && key(a) === key(b);
  const decodeXml = (t) => S(t).replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();
  /**
   * The host every URL we store and inspect uses (E5, FIX_CONTRACT decision 4): the site model's canonical host when it is the same site (www
   * or bare); when that is empty, the host the home page really ends on after redirects (`home_host`, read by this run's first sitemap round
   * and stored in the run's sitemaps_json); the bare domain only when neither is known.
   */
  const sameSiteHost = (h, site) => { const x = S(h).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#:].*$/, ''); return x && bare(x) === bare((site || {}).domain) ? x : ''; };
  const siteHost = (site) => sameSiteHost((site || {}).canonical_host, site) || sameSiteHost((site || {}).home_host, site) || bare((site || {}).domain);
  const own = (u, site) => { const x = parseUrl(decodeXml(u)); return !!x && bare(x.host) === bare((site || {}).domain); };
  /** A URL on the site's own domain, rebuilt from its strict parse on its OWN host (www or bare as given): the only form this workflow fetches. */
  const safe = (u, site) => { const x = parseUrl(decodeXml(u)); return x && bare(x.host) === bare((site || {}).domain) ? 'https://' + x.host + x.path + x.query : ''; };
  /** The absolute URL on the site's canonical host, or '' for another host / not a page. Relative paths are resolved against the site. */
  const norm = (u, site) => {
    let s = decodeXml(u).replace(/#.*$/, '');
    if (!s) return '';
    if (/^\/\//.test(s)) s = 'https:' + s;
    if (/^\//.test(s)) s = 'https://' + siteHost(site) + s;
    const x = parseUrl(s);
    if (!x || bare(x.host) !== bare((site || {}).domain)) return '';
    if (ASSET.test(x.path)) return '';
    return 'https://' + siteHost(site) + x.path + x.query;
  };
  const ASSET = /\.(?:jpe?g|png|gif|webp|avif|svg|ico|bmp|css|js|mjs|json|xml|gz|zip|rar|7z|mp4|mov|webm|mp3|wav|woff2?|ttf|eot|txt|rss|atom)$/i;
  const depth = (u) => pathOf(u).split('/').filter(Boolean).length;

  // ---- low-value addresses: never forced into the index ----
  // E15: a path segment named search / login / account / feed ... is a low-value page only as the FIRST segment (the site's own search, cart,
  // account and feed), a tag / category / author / archive listing only in the first or second segment (/tag/x, /blog/tag/x), a date archive
  // only at the top or under one section; /products/search/ (an enterprise-search product page) is a real page. A page the site lists in its
  // sitemap, or one we wrote, is never low value: the site says it wants it found.
  const LOW_VALUE = [
    /^\/(?:[^\/]+\/)?(?:tag|tags|category|categories|author|authors|archive|archives)(?:\/|$)/i,
    /^\/(?:[^\/]+\/)?page\/\d+\/?$/i,
    /^\/(?:search|cart|basket|checkout|login|log-in|signin|sign-in|signup|sign-up|register|account|my-account|wp-admin|wp-login\.php|feed|rss)(?:\/|$|\?)/i,
    /[?&](?:s|q|search|query|filter|filters|sort|orderby|order|page|paged|replytocom|add-to-cart|utm_[a-z]+|fbclid|gclid|ref|sessionid|sid)=/i,
    /^\/(?:[^\/]+\/)?\d{4}\/\d{2}\/?$/,   // date archives (/2025/03/, /blog/2025/03/)
  ];
  const isLowValue = (u, p) => {
    if (p && (p.in_sitemap === true || p.in_sitemap === 'true' || S(p.sources).split(',').includes('ours'))) return false;
    return LOW_VALUE.some(rx => rx.test(pathOf(u) + queryOf(u)));
  };

  // ---- sitemaps: robots.txt Sitemap lines, urlset + sitemapindex, caps ----
  const robotsSitemaps = (text) => (S(text).match(/^[ \t]*sitemap[ \t]*:[ \t]*(\S+)/gim) || []).map(l => l.replace(/^[ \t]*sitemap[ \t]*:[ \t]*/i, '').trim()).filter(Boolean);
  const MOD_RX = /<((?:[A-Za-z][\w-]*:)?)lastmod\s*>([\s\S]*?)<\/\1lastmod\s*>/i;
  const firstLoc = (block) => {
    const rx = /<((?:[A-Za-z][\w-]*:)?)loc\s*>([\s\S]*?)<\/\1loc\s*>/gi; let m;
    while ((m = rx.exec(block))) { if (!/^(?:image|video|news|xhtml):$/i.test(m[1])) return decodeXml(m[2]); }
    return '';
  };
  /** One sitemap document -> { kind: 'urlset' | 'index' | 'unknown', urls: [{loc, lastmod}], sitemaps: [{loc, lastmod}] }. */
  const parseSitemap = (xml) => {
    const t = S(xml);
    const isIndex = /<(?:[A-Za-z][\w-]*:)?sitemapindex\b/i.test(t), isSet = /<(?:[A-Za-z][\w-]*:)?urlset\b/i.test(t);
    if (!isIndex && !isSet) return { kind: 'unknown', urls: [], sitemaps: [] };
    const tag = isIndex ? 'sitemap' : 'url';
    const rx = new RegExp('<((?:[A-Za-z][\\w-]*:)?)' + tag + '\\b[^>]*>([\\s\\S]*?)<\\/\\1' + tag + '\\s*>', 'gi');
    const list = []; let m;
    while ((m = rx.exec(t))) {
      const loc = firstLoc(m[2]); if (!loc) continue;
      const lm = m[2].match(MOD_RX);
      list.push({ loc, lastmod: lm ? decodeXml(lm[2]).slice(0, 25) : '' });
    }
    return isIndex ? { kind: 'index', urls: [], sitemaps: list } : { kind: 'urlset', urls: list, sitemaps: [] };
  };
  /** The roots of one site's sitemap tree: robots.txt lines, /sitemap.xml and the sitemaps submitted in Search Console (own domain only, rebuilt). */
  const sitemapRoots = (site, robotsText, gscPaths) => {
    const seen = new Set(), out = [];
    const add = (u, from) => { const s = safe(u, site); if (!s) return; const k = key(s); if (seen.has(k)) return; seen.add(k); out.push({ url: s, from }); };
    for (const u of robotsSitemaps(robotsText)) add(u, 'robots');
    add('https://' + siteHost(site) + '/sitemap.xml', 'default');
    for (const u of (gscPaths || [])) add(u, 'gsc');
    return out;
  };
  /** Queue one more sitemap of the site (rebuilt, own domain only, never twice, never past sitemaps_max). */
  const sitemapQueue = (st, url, from, site, extra) => {
    const cu = safe(url, site); if (!cu) return false;
    const ck = key(cu); if ((st.fetched || []).includes(ck) || (st.next || []).some(x => key(x.url) === ck)) return false;
    if ((st.urls || []).length >= CFG.urls_max) { st.capped = true; return false; }   // E10: the tree stops at the address cap
    if ((st.fetched || []).length + (st.next || []).length >= CFG.sitemaps_max) { st.capped_sitemaps = true; return false; }
    st.next.push({ url: cu, from, ...(extra || {}) }); return true;
  };
  /**
   * Accumulates one round of sitemap answers into the site's state. state: { fetched: [key], urls: [{loc, lastmod, gsc}], next: [], errors: [],
   * read: n }. Children of an index go to `next`, bounded by sitemaps_max, and no child is queued once the 5,000-address cap is reached (E10).
   * The fetch never follows a redirect (E11): a 3xx to the site's own domain is queued as the next sitemap to read, anywhere else is an error.
   */
  const sitemapAccept = (state, asked, res, site) => {
    const st = state; const r = res || {};
    const status = n0(r.statusCode ?? r.status); const body = S(r.body ?? r.data);
    st.fetched = st.fetched || []; st.urls = st.urls || []; st.next = st.next || []; st.errors = st.errors || []; st.read = n0(st.read);
    const k = key(asked.url); if (!st.fetched.includes(k)) st.fetched.push(k);
    if (/\.gz$/i.test(pathOf(asked.url))) { st.errors.push({ url: asked.url, error: 'compressed sitemap (.gz) not read' }); return st; }
    if (status >= 300 && status < 400) {
      const loc = S((r.headers || {}).location || (r.headers || {}).Location);
      const abs = /^\//.test(loc) && !/^\/\//.test(loc) ? 'https://' + hostOf(asked.url) + loc : loc;
      // the same sitemap on the other host / with a slash (example.com -> www.example.com): read it there, once
      if (safe(abs, site) && same(abs, asked.url) && safe(abs, site) !== safe(asked.url, site) && !asked.redirected_from) st.fetched = st.fetched.filter(x => x !== k);
      if (safe(abs, site)) { if (!sitemapQueue(st, abs, asked.from, site, { redirected_from: asked.url, ...(n0(asked.depth) ? { depth: n0(asked.depth) } : {}) }) && !st.fetched.includes(key(abs)) && !st.next.some(x => same(x.url, abs))) st.errors.push({ url: asked.url, error: 'redirects to another sitemap that was not read (cap)' }); }
      else st.errors.push({ url: asked.url, error: 'redirects off the site (' + status + ')' });
      return st;
    }
    if (!status || status >= 400 || !body) { if (asked.from !== 'default' || status !== 404) st.errors.push({ url: asked.url, error: status ? 'answered ' + status : S((r.error && (r.error.message || r.error)) || 'no answer').slice(0, 120) }); return st; }
    const doc = parseSitemap(body);
    if (doc.kind === 'unknown') { st.errors.push({ url: asked.url, error: 'not a sitemap (no urlset / sitemapindex)' }); return st; }
    st.read++; if (doc.kind === 'urlset') st.sets = n0(st.sets) + 1;
    // wave 2 (§2.5): the sitemaps read as real sitemaps, with where they came from (robots.txt, /sitemap.xml, Search Console, a child):
    // only a sitemap we could read is ever submitted
    st.ok = (st.ok || []); if (st.ok.length < CFG.sitemaps_max && !st.ok.some(x => same(x.url, asked.url))) st.ok.push({ url: safe(asked.url, site) || S(asked.url), from: S(asked.from) });
    // R3 (fix wave 3): an index found BELOW the roots (an index of indexes) says the tree has a third level: its leaves are many and an
    // index answer is a short list, so the first leaves are read in a larger batch (sitemapBatch) and the rounds are not used up by the indexes
    if (doc.kind === 'index' && n0(asked.depth) >= 1) st.deep_index = true;
    const fromGsc = asked.from === 'gsc' || !!asked.gsc;
    const have = new Set(st.urls.map(x => key(x.loc)));
    for (const u of doc.urls) {
      if (st.urls.length >= CFG.urls_max) { st.capped = true; break; }
      const loc = norm(u.loc, site); if (!loc) continue;
      const kk = key(loc);
      if (have.has(kk)) { if (fromGsc) { const x = st.urls.find(y => key(y.loc) === kk); if (x) x.gsc = true; } continue; }
      have.add(kk); st.urls.push({ loc, lastmod: u.lastmod, gsc: fromGsc });
    }
    for (const c of doc.sitemaps) {
      if (!safe(c.loc, site)) continue;
      if (st.urls.length >= CFG.urls_max) { st.capped = true; break; }
      sitemapQueue(st, c.loc, fromGsc ? 'gsc' : 'child', site, { lastmod: c.lastmod, depth: n0(asked.depth) + 1 });
      if (st.capped_sitemaps) break;
    }
    return st;
  };
  /**
   * N7 (fix wave 2): how many sitemaps the next round may read for one website. Nothing is known of a sitemap's size before it is read (an
   * index names its children, not their size), so the first rounds read sitemap_batch_first; after that the batch is the addresses still
   * under the cap divided by what one sitemap held on average so far (one large child at a time, many small ones at once), never more than
   * sitemap_batch_max, and nothing once the cap is reached. With the answers read as files (bodies on disk, not in the run's saved data) and
   * at most sitemap_read_bytes of one answer read, a tree of 49 children of 50,000 addresses costs one or two children, not all of them.
   */
  // R3 (fix wave 3): the rounds spent on indexes do not count against the leaves. Wave 2 read 2 unknown sitemaps a round until the first
  // urlset was read, so a root index -> 2 sub-indexes -> 46 leaves spent rounds 2 AND 3 at 2 and could read at most 42 leaves in 7 rounds
  // (it was complete in wave 1). Once an index of indexes was read (st.deep_index), the first leaves are read sitemap_batch_deep at once;
  // the memory stays bounded because Sitemap Read reads one answer at a time and refuses a file above sitemap_read_bytes (R6).
  const sitemapBatch = (st) => {
    const x = st || {}; const left = CFG.urls_max - (x.urls || []).length; if (left <= 0) return 0;
    const sets = n0(x.sets); if (!sets) return x.deep_index ? CFG.sitemap_batch_deep : CFG.sitemap_batch_first;
    const avg = Math.max(1, (x.urls || []).length / sets);
    return Math.max(1, Math.min(CFG.sitemap_batch_max, Math.floor(left / avg)));
  };
  /**
   * N7 / X2: the text of a fetched answer - the JSON body (text response) or the file the HTTP node wrote (read here, at most `max` bytes).
   * R6 (fix wave 3): n8n has no way to read PART of a file from a Code node: the task runner's getBinaryDataBuffer sends the WHOLE file over
   * its RPC as JSON (one array element per byte, ~10x the file in the runner's 512 MB), and a getBinaryStream cannot cross that RPC. So the
   * size is known BEFORE reading - the binary's `bytes` (n8n 2.41 writes it on every stored file), its `fileSize` text, or the answer's
   * Content-Length - and a file above `max` is NOT read: { text: '', cut: true, too_large: true, bytes }. The caller turns that into a clean
   * partial reading (a sitemap tree that is not complete, a page that could not be checked), never a crash before the run's rows are saved.
   * The download itself streams to disk (HTTP Request V3 `useStream` for file answers), so the n8n main process is not the limit either.
   */
  const sizeOf = (r, b) => {
    const prettyBytes = (v) => { const m = S(v).match(/^([\d.]+)\s*(B|kB|KB|MB|GB)$/i); if (!m) return 0; const u = { b: 1, kb: 1e3, mb: 1e6, gb: 1e9 }[m[2].toLowerCase()]; return Math.round(Number(m[1]) * u) || 0; };
    const h = (r && r.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === 'content-length');
    return Math.max(n0(b && b.bytes), prettyBytes(b && b.fileSize), k ? n0(Array.isArray(h[k]) ? h[k][0] : h[k]) : 0);
  };
  const answerText = async (r, item, i, helpers, max) => {
    const t = (r && (r.body ?? r.data)); if (t != null && (typeof t === 'string' ? t !== '' : true)) { const x = typeof t === 'string' ? t : JSON.stringify(t); const cut = x.length > max; return { text: cut ? x.slice(0, max) : x, cut }; }
    const b = item && item.binary && (item.binary.data || Object.values(item.binary)[0]);
    if (!b) return { text: '', cut: false };
    const bytes = sizeOf(r, b);
    if (bytes > max) return { text: '', cut: true, too_large: true, bytes };   // R6: never sent through the runner's RPC
    if (!helpers || typeof helpers.getBinaryDataBuffer !== 'function') return { text: '', cut: false };
    const prop = item.binary.data ? 'data' : Object.keys(item.binary)[0];
    try { const buf = await helpers.getBinaryDataBuffer(i, prop); const cut = buf.length > max; return { text: (cut ? buf.subarray(0, max) : buf).toString('utf8'), cut, ...(cut ? { too_large: true, bytes: buf.length } : {}) }; }
    catch (e) { return { text: '', cut: false }; }
  };
  /**
   * R5 (fix wave 3): the reason a website could not be checked, as the client reads it (the run row's note, the callback's summary.note, the
   * report). Never a fragment of an internal error: the raw message stays in `why_detail` (the execution's data, and the run row's
   * sitemaps_json.error_detail for ops). A reason this kit or the nodes wrote in plain words passes; anything that looks like an exception
   * ("TypeError", "x.y is undefined", "failed:", a stack line, braces) becomes the plain sentence.
   */
  const PLAIN_FAIL = 'something went wrong on our side while reading it';
  const plainWhy = (w) => {
    const s = S(w).replace(/\s+/g, ' ');
    if (!s) return 'not checked';
    if (/failed:|\b[A-Z][a-z]+Error\b|\bexception\b|undefined|\bnull\b|\bNaN\b|is not a function|cannot read|\bat [\w$.<>]+ \(|[{}\[\]<>]|=>|\$\(|\bnode\b|\bstack\b/i.test(s)) return PLAIN_FAIL;
    return s.slice(0, 200);
  };
  /**
   * E1 (FIX_CONTRACT decision 2): was the whole tree read? Only then is "not in the sitemap" a fact. Any sitemap that failed (an error, a
   * compressed child, a redirect off the site), a cap that was hit, a child left unread after the last round, or a robots.txt that could not
   * be read (no answer, 5xx, a redirect we could not follow) leaves the tree PARTIAL: a page not found keeps what was stored and no "add it to
   * the sitemap" advice is given that day. A site with no sitemap at all (nothing read, /sitemap.xml 404, nothing listed) is complete-and-empty.
   */
  const sitemapComplete = (st) => {
    const x = st || {}; const rs = n0(x.robots_status);
    const robotsOk = rs === 404 || rs === 410 || (rs >= 200 && rs < 300);
    return robotsOk && !(x.errors || []).length && !x.capped && !x.capped_sitemaps && !(x.next || []).length;
  };

  // ---- Search Console: what the page rows of four windows say, per page (X3, E8) ----
  const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
  /** The windows Search Analytics is asked about (page dimension only, final data, ending lag_days back): [{ days, start, end }]. */
  const saWindows = (now) => { const end = n0(now) - CFG.lag_days * DAY; return CFG.sa_windows.map(d => ({ days: d, start: isoDay(end - (d - 1) * DAY), end: isoDay(end) })); };
  /**
   * win: { 90: rows, 28: rows, 14: rows, 7: rows, truncated: { 90: bool, ... }, end } - Search Analytics rows with keys [page] per window (one
   * row per page, `startRow` paging, at most sa_max_rows a window). A page Google cut from a TRUNCATED window is unknown there, never zero:
   * its figure for that window is null and the merge keeps what was stored (E8). `last_at` is the first day of the newest window with
   * impressions (a page with impressions in the last 7 days had them on or after that day) - there is no date dimension any more.
   */
  const searchEvidence = (win, site, o) => {
    const W = win || {}; const opts = o || {};
    const tr = W.truncated || {};
    const end = S(W.end) || (opts.now ? isoDay(n0(opts.now) - CFG.lag_days * DAY) : '');
    const endMs = Date.parse(end + 'T00:00:00Z');
    const first = (d) => Number.isFinite(endMs) ? isoDay(endMs - (d - 1) * DAY) : '';
    const by = new Map(); let rows = 0;
    const blank = (loc) => ({ url: loc, impr90: tr[90] ? null : 0, impr28: tr[28] ? null : 0, clicks28: tr[28] ? null : 0, impr14: tr[14] ? null : 0, impr7: tr[7] ? null : 0, impr_before: null, last_at: '' });
    for (const d of CFG.sa_windows) {
      for (const r of (W[d] || [])) {
        if (!r || !Array.isArray(r.keys) || !r.keys.length) continue;
        const loc = norm(r.keys[0], site); if (!loc) continue; rows++;
        const k = key(loc); const e = by.get(k) || blank(loc);
        const imp = n0(r.impressions);
        if (d === 90) e.impr90 = n0(e.impr90) + imp;
        if (d === 28) { e.impr28 = n0(e.impr28) + imp; e.clicks28 = n0(e.clicks28) + n0(r.clicks); }
        if (d === 14) e.impr14 = n0(e.impr14) + imp;
        if (d === 7) e.impr7 = n0(e.impr7) + imp;
        by.set(k, e);
      }
    }
    for (const e of by.values()) {
      for (const d of CFG.sa_windows) if (e['impr' + d] == null && !tr[d]) e['impr' + d] = 0;
      if (e.clicks28 == null && !tr[28]) e.clicks28 = 0;
      e.impr_before = (e.impr90 != null && e.impr14 != null) ? Math.max(0, e.impr90 - e.impr14) : null;
      const newest = [7, 14, 28, 90].find(d => n0(e['impr' + d]) > 0);
      e.last_at = newest ? first(newest) : '';
    }
    const truncated = CFG.sa_windows.some(d => !!tr[d]);
    return { by, end, rows, truncated, truncated_windows: CFG.sa_windows.filter(d => !!tr[d]) };
  };

  // ---- the URL Inspection answer: PW's reading plus the fields PW leaves out ----
  const readInspection = (res) => {
    const base = (typeof PW !== 'undefined') ? PW.inspection(res) : { ok: false, error: 'page-watch kit missing', error_kind: 'error' };
    const idx = (((res || {}).inspectionResult || {}).indexStatusResult) || {};
    if (!base.ok) {
      const e = (res || {}).error; const code = n0(e && typeof e === 'object' ? (e.code || e.httpCode || (e.context && e.context.data && e.context.data.error && e.context.data.error.code)) : 0);
      const msg = S(base.error);
      let kind = S(base.error_kind) || 'error', why = S(base.not_checked);
      // E5: a URL outside a URL-prefix property answers 403 "...the inspected URL is not part of this property": an access error, not a page fault
      if (/not part of this property|do not own this site|not (?:a )?(?:verified )?owner/i.test(msg) || (kind === 'error' && code === 403)) { kind = 'access'; why = 'Search Console access does not cover this address (it is not part of the property): not checked.'; }
      // E13: Google's per-minute limit is not the daily quota. Only an answer that names the day is the daily quota; any other 429 / quota
      // answer is a rate limit (asked again after a minute; a second one in the same run is then taken as the day's quota)
      if (kind === 'quota' || code === 429) {
        if (/per\s*day|daily|per_day|perday|queries per day/i.test(msg)) { kind = 'quota'; why = 'Google\'s daily URL Inspection quota for this property is used up: not checked today.'; }
        else { kind = 'rate'; why = 'Google asked us to slow down (a per-minute limit): not checked this time.'; }
      }
      return { ...base, error_kind: kind, not_checked: why, page_fetch_state: '', crawled_as: '', referring_count: 0, google_sitemaps: 0 };
    }
    return { ...base, page_fetch_state: S(idx.pageFetchState), crawled_as: S(idx.crawledAs),
      referring_count: Array.isArray(idx.referringUrls) ? idx.referringUrls.length : 0,
      google_sitemaps: Array.isArray(idx.sitemap) ? idx.sitemap.length : 0,
      link: S(((res || {}).inspectionResult || {}).inspectionResultLink) };
  };
  /**
   * Today's inspection answers by `site_id|key`: groups = [[requests, answers, isRetry], ...] in the order they were asked; a later answer
   * replaces an earlier one (the retry after a per-minute limit). E13: a retry that is answered with the per-minute limit AGAIN is read as the
   * day's quota (two strikes), so the site stops for the day and the note says why.
   */
  const readingsOf = (groups) => {
    const m = new Map();
    for (const g of (groups || [])) { const reqs = g[0] || [], res = g[1] || [], retry = !!g[2];
      reqs.forEach((q, i) => { if (!q || q.skip) return; let r = readInspection(res[i] || {});
        if (retry && !r.ok && r.error_kind === 'rate') r = { ...r, error_kind: 'quota', not_checked: 'Google\'s daily URL Inspection quota for this property is used up: not checked today.' };
        m.set(S(q.site_id) + '|' + key(q.inspect_url), r); }); }
    return m;
  };
  /** A Site Tracker reading of the same URL (seo_page_watch) within reuse_days, or null. It carries only verdict / coverage / canonical / crawl. */
  const reuseOf = (watch, now) => {
    const w = watch || null; if (!w) return null;
    const at = Date.parse(S(w.inspect_at)); if (!Number.isFinite(at) || n0(now) - at > CFG.reuse_days * DAY || S(w.inspect_error)) return null;
    if (!S(w.index_state) && !S(w.coverage)) return null;
    return { ok: true, at: new Date(at).toISOString(), verdict: S(w.index_state), indexed: S(w.index_state) === 'PASS' || S(w.indexed) === 'yes', coverage: S(w.coverage),
      indexing_state: '', robots: '', page_fetch_state: '', crawled_as: '', google_canonical: S(w.google_canonical), user_canonical: '', last_crawl: S(w.last_crawl),
      referring_count: 0, google_sitemaps: 0, reused: true };
  };
  /** The reading stored on the row (an earlier inspection), so a page fetched again without a new inspection is judged on the same answer. */
  const storedReading = (row) => {
    const r = row || {}; if (!S(r.inspect_at) || (!S(r.verdict) && !S(r.coverage))) return null;
    return { ok: true, at: S(r.inspect_at), verdict: S(r.verdict), indexed: S(r.verdict) === 'PASS', coverage: S(r.coverage), indexing_state: S(r.indexing_state),
      robots: S(r.robots_state), page_fetch_state: S(r.page_fetch_state), crawled_as: S(r.crawled_as), google_canonical: S(r.google_canonical),
      user_canonical: S(r.user_canonical), last_crawl: S(r.last_crawl), referring_count: n0(r.referring_count), google_sitemaps: n0(r.google_sitemaps), stored: true };
  };

  // ---- our own read of the page ----
  const mainWords = (html) => {
    let h = S(html);
    const pick = h.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || h.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) || h.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    h = pick ? pick[1] : h;
    h = h.replace(/<(script|style|noscript|svg|template|nav|header|footer|form|iframe)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
    return (h.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
  };
  // E2: what a bot wall or a challenge looks like from our side. Google's own crawler is not served these, so they say nothing about the page.
  const CHALLENGE = /cf-chl|challenge-platform|cf_chl_opt|<title>\s*(?:just a moment|attention required|access denied|pardon our interruption|please wait|ddos-guard|security check)|_incapsula_resource|request unsuccessful\. incapsula|px-captcha|perimeterx|sucuri website firewall/i;
  const CHALLENGE_WEAK = /captcha|are you a robot|verify you are (?:a )?human|akamai.{0,40}reference #/i;   // only on an error status (a contact form has a captcha too)
  // >>> LOCALE RULE (CR17-FX-INDEX, review R1 M4): ONE text in _index_kit.js, _page_watch.js and _moves.js (build_v4.py section 194 checks they are the
  // same). A same-site redirect that only adds a language / country prefix (/x -> /ae/x, / -> /en/), or sends a deep page to a bare locale root,
  // answers where OUR server sits (Doha), not what Google's crawler sees: never a move, never a cause.
  const localeRedirect = (from, to) => {
    const LOC = /^\/[a-z]{2}(?:[-_][a-z]{2,4})?(?=\/|$)/i;
    const pa = (u) => String(u == null ? '' : u).trim().replace(/^https?:\/\/[^\/?#]*/i, '').replace(/[?#].*$/, '') || '/';
    const f = pa(from), t = pa(to);
    if (!LOC.test(t) || LOC.test(f)) return false;
    if ((t.replace(LOC, '') || '/').replace(/\/+$/, '').toLowerCase() === f.replace(/\/+$/, '').toLowerCase()) return true;
    return /^\/[a-z]{2}(?:[-_][a-z]{2,4})?\/?$/i.test(t) && f !== '/';
  };
  // <<< LOCALE RULE
  /**
   * first: the answer of a GET that did NOT follow redirects; final: the answer of the one hop we follow ourselves (only asked when `first` was
   * a 3xx to the site's own domain; E11: every hop is re-checked). -> { ok, blocked, block_reason, http_status, final_url, moved_to, noindex
   * ('meta' | 'header' | ''), page_canonical, words, title, error }.
   * E2 / FIX_CONTRACT decision 3: a 401 / 403 / 429 / 503, a challenge page or a geo / language redirect from OUR side is `blocked` (we could
   * not read the page): never a cause and never a fix. `moved_to` is a same-site redirect that only changes the slash, the case or the www
   * (E4): the same page under its final address, not "redirects elsewhere".
   */
  const readFetch = (url, first, final) => {
    const f = first || {}; const st1 = n0(f.statusCode ?? f.status);
    const none = { ok: false, blocked: false, block_reason: '', http_status: 0, final_url: '', moved_to: '', noindex: '', page_canonical: '', words: 0, title: '', redirect_status: 0 };
    // CR17-C (build section 193): the status of the FIRST answer when it redirected (301 / 308 = permanent), so a move is told from a detour
    const rs1 = st1 >= 300 && st1 < 400 ? st1 : 0;
    if (!st1) return { ...none, error: S((f.error && (f.error.message || f.error)) || 'no answer').slice(0, 160) };
    const hdr = (r, name) => { const h = (r && r.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? S(Array.isArray(h[k]) ? h[k].join(', ') : h[k]) : ''; };
    const blocked = (why) => ({ ...none, ok: true, blocked: true, block_reason: why, http_status: st1, error: '' });
    const wall = (r, st) => {
      const body = S(r && (r.body ?? r.data)).slice(0, 20000);
      if (/challenge/i.test(hdr(r, 'cf-mitigated'))) return 'a challenge page (' + st + ')';
      if (st === 401 || st === 403 || st === 429 || st === 503) return 'the site turned our reader away (' + st + ')';
      if (CHALLENGE.test(body) || (st >= 400 && CHALLENGE_WEAK.test(body))) return 'a challenge page (' + st + ')';
      return '';
    };
    const w1 = wall(f, st1); if (w1) return blocked(w1);
    let final_url = '', moved_to = '';
    const host1 = hostOf(url);
    if (st1 >= 300 && st1 < 400) {
      const loc = hdr(f, 'location');
      const abs = /^https?:\/\//i.test(loc) ? loc : /^\/\//.test(loc) ? 'https:' + loc : /^\//.test(loc) ? 'https://' + host1 + loc : loc;
      const pa = parseUrl(abs), pu = parseUrl(url);
      if (pa && pu && bare(pa.host) === bare(pu.host)) {
        if (same(abs, url)) moved_to = 'https://' + pa.host + pa.path + pa.query;   // slash / case / www only: the same page
        else if (localeRedirect(url, abs)) return blocked('a language or country redirect for our location');   // CR17-FX-INDEX (M4): the shared LOCALE RULE
        else final_url = 'https://' + pa.host + pa.path + pa.query;
      } else if (abs) final_url = pa ? 'https://' + pa.host + pa.path + pa.query : S(abs).slice(0, 500);
    }
    const fin = final && n0(final.statusCode ?? final.status) ? final : null;
    const use = (st1 >= 300 && st1 < 400) ? fin : f;
    if (st1 >= 300 && st1 < 400 && !use) return { ...none, ok: true, http_status: st1, final_url, moved_to, redirect_status: rs1, error: '' };   // the hop was not read (off site, or not asked)
    const st2 = n0(use.statusCode ?? use.status);
    if (use !== f) { const w2 = wall(use, st2); if (w2) return blocked(w2); }
    if (use !== f && st2 >= 300 && st2 < 400) {   // a second redirect: we do not follow it; the page redirects (to where the chain points next)
      const loc2 = hdr(use, 'location'); const p2 = parseUrl(/^\//.test(loc2) && !/^\/\//.test(loc2) ? 'https://' + hostOf(final_url || moved_to || url) + loc2 : loc2);
      return { ...none, ok: true, http_status: st2, final_url: p2 ? 'https://' + p2.host + p2.path + p2.query : (final_url || moved_to), moved_to: '', redirect_status: rs1, error: '' };
    }
    const sig = (typeof PW !== 'undefined') ? PW.signals(use) : { ok: false };
    const body = S(use.body ?? use.data);
    // N13: the header counts only for Google (no crawler named, or googlebot); the meta tags named robots or googlebot
    const xrRaw = (() => { const h = (use && use.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === 'x-robots-tag'); return k ? h[k] : ''; })();
    const noindex = !sig.ok ? '' : metaNoindex(body) ? 'meta' : xRobotsNoindex(xrRaw) ? 'header' : '';
    return { ok: true, blocked: false, block_reason: '', http_status: st2, final_url, moved_to, noindex,
      page_canonical: S(sig.canonical).slice(0, 500), words: st2 >= 200 && st2 < 300 ? mainWords(body) : 0, title: S(sig.title).slice(0, 300), redirect_status: rs1, error: '' };
  };
  /** The next hop of a page read that answered a redirect: only to the site's own domain, rebuilt (E11). '' = not followed. */
  const hopOf = (url, first, site) => {
    const f = first || {}; const st = n0(f.statusCode ?? f.status); if (!(st >= 300 && st < 400)) return '';
    const h = f.headers || {}; const k = Object.keys(h).find(x => x.toLowerCase() === 'location'); const loc = k ? S(h[k]) : '';
    const abs = /^https?:\/\//i.test(loc) ? loc : /^\/\//.test(loc) ? 'https:' + loc : /^\//.test(loc) ? 'https://' + hostOf(url) + loc : '';
    return safe(abs, site);
  };
  /** Googlebot's robots.txt rules (E-X7): may Google crawl this path? true / false, or null when robots.txt was not read as a real answer. */
  // wave 3 (§2.1 robots_ok): every page of a site is judged against the same robots.txt, so its rules are parsed once (the last text kept)
  let robotsMemo = { k: null, rules: null };
  const robotsAllows = (text, status, path) => {
    const st = n0(status);
    if (st === 404 || st === 410) return true;
    if (!(st >= 200 && st < 300)) return null;
    const P = S(path) || '/';
    const mk = st + '|' + S(text).slice(0, CFG.robots_max);
    const rules = robotsMemo.k === mk ? robotsMemo.rules : (() => {
    const lines = S(text).slice(0, CFG.robots_max).replace(/\r/g, '').split('\n').map(l => l.replace(/#.*$/, '').trim()).filter(Boolean);
    const groups = []; let cur = null, lastUa = false;
    for (const l of lines) {
      const m = l.match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue;
      const f = m[1].toLowerCase(), v = m[2].trim();
      if (f === 'user-agent') { if (!lastUa || !cur) { cur = { ua: [], rules: [] }; groups.push(cur); } cur.ua.push(v.toLowerCase()); lastUa = true; continue; }
      lastUa = false;
      if (!cur) continue;
      if (f === 'allow' || f === 'disallow') cur.rules.push({ allow: f === 'allow', p: v });
    }
    const pick = groups.filter(g => g.ua.includes('googlebot'));
    const rl = (pick.length ? pick : groups.filter(g => g.ua.includes('*'))).flatMap(g => g.rules).filter(r => r.p !== '' || !r.allow);
    robotsMemo = { k: mk, rules: rl }; return rl; })();
    const match = (pat) => {   // Google's rules: '*' any run, '$' end; matched left to right without backtracking blow-ups (patterns are short)
      if (pat === '') return false;
      const parts = pat.replace(/\$$/, '').split('*'); const anchored = /\$$/.test(pat);
      if (P.indexOf(parts[0]) !== 0) return false;
      let i = parts[0].length;
      for (let j = 1; j < parts.length; j++) { const at = P.indexOf(parts[j], i); if (at < 0) return false; i = at + parts[j].length; }
      return anchored ? (parts.length === 1 ? P.length === i : P.endsWith(parts[parts.length - 1])) : true;
    };
    let best = null;
    for (const r of rules) { if (r.p === '' ) continue; if (!match(r.p)) continue; const len = r.p.length; if (!best || len > best.len || (len === best.len && r.allow && !best.allow)) best = { len, allow: r.allow }; }
    return best ? best.allow : true;
  };

  // ---- causes -> actions -> states ----
  // E9: `redirect_error` (Google could not follow the redirect: a loop, a chain too long, a redirect to a bad address) is the site's fix, never
  // "a redirect is normal" - there is no working final address to list. An addition to DESIGN §4 (ENGINE_BUILD.md "Fix wave 1").
  const ACTION = { indexed: 'none', indexed_not_in_sitemap: 'site_fix', wait_new: 'wait', unknown_to_google: 'links', not_in_sitemap: 'site_fix',
    discovered_not_crawled: 'links', crawled_not_indexed: 'quality', noindex: 'site_fix', noindex_intended: 'leave_out', robots_blocked: 'site_fix',
    robots_intended: 'leave_out', canonical_elsewhere: 'site_fix', alternate: 'leave_out', google_chose_other: 'duplicate', duplicate_no_canonical: 'duplicate',
    not_found: 'site_fix', soft_404: 'site_fix', server_error: 'site_fix', access_denied: 'site_fix', redirect: 'site_fix', redirect_error: 'site_fix', low_value: 'leave_out',
    not_checked: 'none', unclassified: 'none' };
  const CAUSES = Object.keys(ACTION);
  /**
   * Client report 2026-11-05 (devaicon.com): the client improved pages Google had read and left out ("Improve this page"), published them at
   * the same address and reported them; the Indexing page still offered "Improve this page" and looked as if nothing had happened, and the
   * improvement (a content-log row with `ours`) moved the page into the new-pages lane. Google decides again only after it reads the page again
   * (RESEARCH.md §B: crawled-not-indexed is a judgement), so the page is not called indexed, and it does not leave its group by itself: it is
   * "improved, waiting for Google" until Google's last crawl is newer than the improvement, and then either in search, or "Google read your
   * improved version and still left it out". THE SHARED RULE (engine and app, app/shared/src/indexing.ts improveStateOf).
   */
  const IMPROVABLE = ['crawled_not_indexed', 'google_chose_other', 'duplicate_no_canonical'];
  /**
   * The content-log rows that improve a page (existing_page_url): published at that very address (`to` = ''), or (production 2026-11-05,
   * devaicon.com: the publish check warned "planned as an update of /industries/bfsi, but you sent /services/industries-bfsi" and the client
   * confirmed it) at ANOTHER address (`to` = where it went live). -> [{ url: the improved page, to, at }]
   */
  // CR23 D12 (devaicon.com 2026-11-23, content-log row 73): an improvement published at a COPY address of the page it improves (/x-2, /x-copy,
  // /x-old) is never "the improved version lives elsewhere, redirect this page there": that would send the original into its copy. The copy is
  // the ladder's consolidation step (copy -> original, the publish check); here it makes no pair.
  const copyAddr = (u, of) => { const a = key(u), b = key(of); return !!a && !!b && a.indexOf(b + '-') === 0 && /^(copy(-\d+)?|\d|old|draft|backup|bak)$/.test(a.slice(b.length + 1)); };
  const improvementsOf = (logs) => (logs || []).filter(l => l && /^published$/i.test(S(l.status)) && S(l.existing_page_url) && S(l.published_url) && S(l.published_at) && !copyAddr(l.published_url, l.existing_page_url))
    .map(l => same(l.existing_page_url, l.published_url) ? { url: S(l.published_url), to: '', at: S(l.published_at) } : { url: S(l.existing_page_url), to: S(l.published_url), at: S(l.published_at) });
  /**
   * '' (no improvement that matters: in search, another reason, none), 'moved' (the improved version is live at another address while this
   * one still shows the old page: the two compete, the step is a permanent redirect), 'waiting' (Google has not read it since), 'read'
   * (Google read it since and still leaves it out)
   */
  // CR23 (build section 203, PLAN D5, techand.ai 2026-11-18): an INDEXED page whose improved version went live at another address while it
  // still answers (no redirect we read, not gone) is the cannibalisation case itself: two pages of one search, both in Google. It was '' here,
  // so Index coverage said nothing and only the app's site step knew. It is 'moved' now (a step on the website: a permanent redirect).
  // CR23 fix round (REVIEW_APP L6, the app twin): a stored status with no fetch time is not a reading (a stale 404 never hides "moved")
  const stillAnswers = (x) => { const st = S(x.fetch_at) ? n0(x.http_status) : 0; return !S(x.final_url) && !(st >= 300); };
  // CR23 fix round (ADDENDUM 3 K0): the home page is never "moved" into another address (an improvement of it published elsewhere is a page of its own)
  const homeAddr = (u) => /^[^\/]+$/.test(key(u));
  // TR28-F H17 (build section 219, devaicon 2026-11-28 row 112): an improvement stored as live at a COPY of this page before CR23 D12 is not one
  const improveState = (r) => {
    const x = r || {}; if (homeAddr(x.url) || (S(x.improved_to) && copyAddr(x.improved_to, x.url))) return '';
    if (S(x.state) === 'indexed') { const at0 = ts(x.improved_at); return at0 && S(x.improved_to) && !same(x.improved_to, x.url) && stillAnswers(x) ? 'moved' : ''; }
    if (!IMPROVABLE.includes(S(x.cause))) return '';
    const at = ts(x.improved_at); if (!at) return '';
    if (S(x.improved_to) && !same(x.improved_to, x.url)) return 'moved';
    return ts(x.last_crawl) >= at ? 'read' : 'waiting';
  };
  const EXCLUDED = ['noindex', 'noindex_intended', 'robots_blocked', 'robots_intended', 'canonical_elsewhere', 'alternate', 'google_chose_other',
    'duplicate_no_canonical', 'not_found', 'redirect', 'low_value'];
  const SOFT = ['unknown_to_google', 'not_in_sitemap', 'discovered_not_crawled', 'crawled_not_indexed', 'unclassified', 'wait_new'];
  const stateOf = (cause) => (cause === '' || cause === 'indexed' || cause === 'indexed_not_in_sitemap') ? 'indexed' : cause === 'not_checked' ? 'error' : EXCLUDED.includes(cause) ? 'excluded' : 'not_indexed';
  const normCov = (c) => S(c).toLowerCase().replace(/[‘’'"`]/g, '').replace(/[–—-]+/g, '-').replace(/\s+/g, ' ').trim();
  const covCause = (c) => {
    const s = normCov(c);
    if (!s) return '';
    if (/^submitted and indexed$|^indexed, not submitted in sitemap$|^indexed, though blocked by robots\.txt$|^url is on google/.test(s)) return 'indexed';
    if (/unknown to google/.test(s)) return 'unknown';
    if (/^discovered - currently not indexed/.test(s)) return 'discovered_not_crawled';
    if (/^crawled - currently not indexed/.test(s)) return 'crawled_not_indexed';
    if (/^alternate page with proper canonical/.test(s)) return 'alternate';
    if (/^duplicate, google chose different canonical/.test(s) || /^duplicate, submitted url not selected as canonical/.test(s)) return 'google_chose_other';
    if (/^duplicate without user-selected canonical/.test(s)) return 'duplicate_no_canonical';
    if (/^redirect error/.test(s)) return 'redirect_error';
    if (/^page with redirect/.test(s)) return 'redirect';
    if (/^not found \(404\)|^submitted url not found/.test(s)) return 'not_found';
    if (/soft 404/.test(s)) return 'soft_404';
    if (/^server error/.test(s)) return 'server_error';
    if (/noindex/.test(s)) return 'noindex';
    if (/blocked by robots\.txt/.test(s)) return 'robots';
    if (/unauthorized request \(401\)|access forbidden \(403\)|other 4xx/.test(s)) return 'access_denied';
    return 'unclassified';
  };
  const ENUM_FETCH = { NOT_FOUND: 'not_found', SOFT_404: 'soft_404', SERVER_ERROR: 'server_error', ACCESS_DENIED: 'access_denied', ACCESS_FORBIDDEN: 'access_denied',
    BLOCKED_4XX: 'access_denied', REDIRECT_ERROR: 'redirect_error', BLOCKED_ROBOTS_TXT: 'robots' };

  /**
   * Lane of one page (E3, FIX_CONTRACT decision 5): `new` = a page we wrote (published in the last new_days), or one that first appeared in
   * the sitemap AFTER a run that had read the site's sitemap tree completely (`prev_complete`) and whose lastmod is not older than that run.
   * The first complete read of a site puts everything in `existing`; a page decided `existing` stays existing; a `new` page leaves the lane
   * new_days after it was first seen.
   */
  const laneOf = (p, ctx) => {
    const c = ctx || {}; const now = n0(c.now);
    const pub = Date.parse(S(p.published_at));
    if (Number.isFinite(pub) && S(p.sources).split(',').includes('ours') && now - pub <= CFG.new_days * DAY) return 'new';
    const prevLane = S((p._prev || {}).lane);
    if (prevLane === 'existing') return 'existing';
    const fs = Date.parse(S(p.first_seen_at));
    if (prevLane === 'new') return Number.isFinite(fs) && now - fs <= CFG.new_days * DAY ? 'new' : 'existing';
    // first sight of the page (no stored row)
    if (!p._prev && p.in_sitemap && c.prev_complete) {
      const lm = Date.parse(S(p.sitemap_lastmod)); const since = Date.parse(S(c.prev_complete_at));
      if (Number.isFinite(lm) && Number.isFinite(since) && lm < since - DAY) return 'existing';
      return 'new';
    }
    return 'existing';
  };
  const anchorOf = (p) => {
    const pub = Date.parse(S(p.published_at)); if (Number.isFinite(pub) && S(p.sources).split(',').includes('ours')) return pub;
    const fs = Date.parse(S(p.first_seen_at));
    return S(p.lane) === 'new' && Number.isFinite(fs) ? fs : 0;
  };

  /**
   * One cause per page. Documented enum fields first (verdict, pageFetchState, indexingState, robotsTxtState, the canonicals), the coverageState
   * string second (Google documents no values for it), our own fetch third.
   * E2 / FIX_CONTRACT decision 3: Google's documented fields win. Our fetch can only ADD a hard fact (404 / 410, 5xx, noindex, a redirect to
   * another page, a canonical elsewhere) when Google's reading is vague (a soft reason) AND Google has not itself read the page lately (no
   * successful fetch within google_fresh_days). A blocked fetch (bot wall, challenge, 401 / 403 / 429 / 503, geo redirect) is never read.
   * E7: a reused Site Tracker reading carries no user canonical, so it is classified from Google's coverage words, never from the canonicals.
   * reading: readInspection / reuseOf / storedReading (or null); fetch: readFetch (or null); p: the merged page (in_sitemap, sources, lane, ...).
   * ctx.sitemap_complete: the sitemap tree was read completely today (E1) - only then is "not in the sitemap" said.
   */
  /**
   * CR17-C (build section 193, client report 2026-11-17 F3): the only address that belongs in a sitemap is one whose newest read by us answers
   * 200 directly (no redirect), carries no noindex and names itself (or nothing) as its canonical. f: today's readFetch (or null: the stored
   * read on the row). An address we never read is not one (it is read first: IX_Page_Fetch_Requests).
   */
  const direct200 = (p, f) => {
    const x = f ? { fetch_at: 'today', http_status: f.http_status, final_url: f.final_url, noindex: f.noindex, page_canonical: f.page_canonical } : (p || {});
    const st = n0(x.http_status);
    return !!S(x.fetch_at) && st >= 200 && st < 300 && !S(x.final_url) && !S(x.noindex) && (!S(x.page_canonical) || same(x.page_canonical, (p || {}).url));
  };
  /** CR17-C: a permanent redirect is 301 or 308 (a 302 / 307 is a detour, the address stays). */
  const PERMANENT = [301, 308];
  /**
   * CR17-C: the stored row says WE saw the address move (cause redirect, a final address on the site itself) after Google's last visit
   * (lastCrawl): until Google reads it again, the move stands over Google's older word (and over impressions of the old address).
   */
  /**
   * CR17-FX-INDEX (review R1 H1): a redirect is a MOVE only when the page it lands on works: it answers 2xx (our read of the hop, http_status),
   * carries no noindex, and a deep address is not sent to the home page. A 301 into a 404 / 5xx / noindex page is a broken page, never
   * "moved, nothing to do". f: a readFetch result or a stored row (same field names). THE SHARED RULE (app twin: indexing.ts permanentMoveLands).
   */
  const rootPath = (u) => { const x = parseUrl(u); return !!x && /^\/?$/.test(x.path); };
  const landsWell = (url, f) => { const x = f || {}; const st = n0(x.http_status); return !!S(x.final_url) && st >= 200 && st < 300 && !S(x.noindex) && !(rootPath(x.final_url) && !rootPath(url)); };
  const movedByUs = (p, lastCrawl, site) => {
    const x = p || {}; const fu = S(x.final_url);
    if (S(x.cause) !== 'redirect' || !fu || same(fu, x.url)) return false;
    if (!landsWell(x.url, x)) return false;   // CR17-FX-INDEX H1: a stored move whose target did not work is no move
    const sameSite = site && S(site.domain) ? own(fu, site) : bare(hostOf(fu)) === bare(hostOf(x.url));
    return sameSite && ts(x.fetch_at) > 0 && ts(x.fetch_at) > ts(lastCrawl);
  };
  const diagnose = (p, reading, fetch, ctx) => {
    const c = ctx || {}; const now = n0(c.now);
    const srcs = S(p.sources); const ours = srcs.split(',').includes('ours');
    const hadImpr = !!S(p.last_impression_at) || n0(p.impressions_28d) > 0;
    const important = !!p.in_sitemap || ours || hadImpr;
    const smKnown = c.sitemap_complete === true;
    const r = reading || null; const f = fetch && fetch.ok && !fetch.blocked ? fetch : null;
    const out = (cause, extra) => ({ cause, action: actionOf(cause, p, r, f), state: stateOf(cause), merge_into: '', ...(extra || {}) });
    let cause = '';
    if (r && r.ok === false) return out('not_checked', { not_checked: S(r.not_checked) || 'the inspection failed' });
    if (r) {
      if (S(r.verdict) === 'PASS' || covCause(r.coverage) === 'indexed') cause = 'indexed';
      if (!cause && ENUM_FETCH[S(r.page_fetch_state)]) cause = ENUM_FETCH[S(r.page_fetch_state)];
      if (!cause && /^BLOCKED_BY_(META_TAG|HTTP_HEADER)$/.test(S(r.indexing_state))) cause = 'noindex';
      if (!cause && S(r.robots) === 'DISALLOWED') cause = 'robots';
      // a redirect Google followed names its target as Google's canonical: that is a redirect, not a duplicate (X4: never a drop-out)
      if (!cause && /^redirect/.test(covCause(r.coverage))) cause = covCause(r.coverage);
      if (!r.reused) {
        if (!cause && S(r.user_canonical) && !same(r.user_canonical, p.url)) cause = p.in_sitemap ? 'canonical_elsewhere' : 'alternate';
        if (!cause && S(r.google_canonical) && !(same(r.google_canonical, p.url) && hostOf(r.google_canonical) === hostOf(p.url))) cause = S(r.user_canonical) ? 'google_chose_other' : 'duplicate_no_canonical';
      }
      if (!cause) {
        const cc = covCause(r.coverage);
        cause = cc === 'unknown' ? ((p.in_sitemap || ours || !smKnown) ? 'unknown_to_google' : 'not_in_sitemap')
          : (r.reused && cc === 'alternate' && p.in_sitemap) ? 'canonical_elsewhere' : (cc || 'unclassified');
      }
      if (cause === 'not_in_sitemap' && !smKnown) cause = 'unknown_to_google';
      // Google naming THIS exact address as its canonical cannot be "a redirect" or "a copy of another page" for this address: the reading
      // belongs to another form of it (e.g. the bare host that 308s to www). Google chose this page: it is the indexed one.
      if (/^redirect$|^google_chose_other$|^duplicate_no_canonical$/.test(cause) && S(r.google_canonical) && same(r.google_canonical, p.url) && hostOf(r.google_canonical) === hostOf(p.url)) cause = 'indexed';
    }
    // our fetch: third, and only a hard fact over a vague reading Google has not refreshed itself
    const gRead = !!r && (S(r.page_fetch_state) === 'SUCCESSFUL' || (!S(r.page_fetch_state) && /^crawled/.test(normCov(r.coverage))) || S(r.verdict) === 'PASS');
    const gFresh = gRead && ts(r.last_crawl) > 0 && now - ts(r.last_crawl) <= CFG.google_fresh_days * DAY;
    if (f && (!cause || (SOFT.includes(cause) && !gFresh))) {
      const st = n0(f.http_status);
      const hard = (st === 404 || st === 410) ? 'not_found' : (st >= 500 && st !== 503) ? 'server_error'
        : S(f.final_url) ? 'redirect' : f.noindex ? 'noindex' : (S(f.page_canonical) && !same(f.page_canonical, p.url) && !same(f.page_canonical, f.moved_to)) ? (p.in_sitemap ? 'canonical_elsewhere' : 'alternate') : '';
      if (hard) cause = hard;
    }
    // CR17-C (build section 193, F3): Google's reading is only as new as Google's last visit (last_crawl). A permanent redirect (301 / 308) to
    // a page of the same site that our read saw AFTER that visit is the truth today: the address moved (cause redirect, whatever Google's
    // older reading said: never "indexed, add it to your sitemap", never a drop-out). A 404 / 410 or a noindex over Google's word needs two
    // reads on two days, both after Google's visit (one flaky answer must not move an indexed page). The freshness guard: Google's word wins
    // whenever Google read the page after us. With no read today, a move we stored stands until Google visits again.
    if (r && cause) {
      const gLast = ts(r.last_crawl);
      const sameSite = (u) => !!S(u) && (c.site && S(c.site.domain) ? own(u, c.site) : bare(hostOf(u)) === bare(hostOf(p.url)));
      if (f) {
        const fAt = ts(c.fetch_at) || now;
        if (gLast < fAt && cause !== 'redirect' && cause !== 'redirect_error') {
          const st = n0(f.http_status); const pv = p._prev || {};
          if (S(f.final_url) && PERMANENT.includes(n0(f.redirect_status)) && sameSite(f.final_url) && landsWell(p.url, f)) cause = 'redirect';
          else if (!SOFT.includes(cause) && cause !== 'not_found' && cause !== 'noindex') {
            const hard2 = (st === 404 || st === 410) ? 'not_found' : f.noindex ? 'noindex' : '';
            const pAt = ts(pv.fetch_at);
            const before = hard2 === 'not_found' ? (n0(pv.http_status) === 404 || n0(pv.http_status) === 410) : hard2 === 'noindex' ? !!S(pv.noindex) : false;
            if (hard2 && before && pAt > gLast && fAt - pAt >= 20 * 3600e3) cause = hard2;
          }
        }
      } else if (cause !== 'redirect' && cause !== 'redirect_error' && movedByUs(p, r.last_crawl, c.site)) cause = 'redirect';
    }
    if (!cause) return null;   // nothing read: the caller keeps what was stored
    // what the client meant: a block on a page nobody lists, links to or found in Google is intended
    if (cause === 'noindex' && !important) cause = 'noindex_intended';
    if (cause === 'robots') cause = important ? 'robots_blocked' : 'robots_intended';
    // CR17-C (F3): "add it to your sitemap" only for an address that answers 200 directly and names itself (direct200)
    if (cause === 'indexed' && !p.in_sitemap && !isLowValue(p.url, p) && smKnown && c.has_sitemap && direct200(p, f)) cause = 'indexed_not_in_sitemap';
    // wave 3 (§2.4): a page the client marked important is never a low-value listing either
    if (stateOf(cause) !== 'indexed' && typeOverride(p) !== 'important' && isLowValue(p.url, p) && (SOFT.includes(cause) || cause === 'duplicate_no_canonical' || cause === 'google_chose_other')) cause = 'low_value';
    if ((cause === 'unknown_to_google' || cause === 'discovered_not_crawled') && p.lane === 'new') {
      const a = anchorOf(p); if (a && now - a <= CFG.wait_days * DAY) cause = 'wait_new';
    }
    if (cause === 'indexed') cause = '';
    const merge_into = (cause === 'google_chose_other' || cause === 'duplicate_no_canonical') && r && S(r.google_canonical) ? S(r.google_canonical) : '';
    return { ...out(cause), merge_into, host_only: !!(merge_into && same(merge_into, p.url) && hostOf(merge_into) !== hostOf(p.url)) };
  };
  const actionOf = (cause, p, r, f) => {
    if (cause === 'not_found') { const linked = r && n0(r.referring_count) > 0; return (p.in_sitemap || !!S(p.last_impression_at) || n0(p.impressions_28d) > 0 || linked) ? 'site_fix' : 'leave_out'; }
    if (cause === 'redirect') return p.in_sitemap ? 'site_fix' : 'leave_out';
    return ACTION[cause] || 'none';
  };
  /**
   * X7 (FIX_CONTRACT `fix_seen_at`): does OUR read of the site today show that the page's site-fix cause is gone? true (the exact positive
   * signal for that cause), false (the problem is still there), null (cannot tell: a blocked read, no read, or a cause our read cannot see).
   * f: readFetch; robots: { allows } for robots_blocked; c.sitemap_complete for the "the sitemap no longer lists it" fixes.
   */
  const fixSeen = (row, f, robots, c) => {
    const cause = S(row.cause); const x = c || {};
    if (cause === 'robots_blocked') return robots == null ? null : !!robots;
    if (cause === 'indexed_not_in_sitemap') return x.sitemap_complete === true ? !!row.in_sitemap : null;
    const smGone = x.sitemap_complete === true && !row.in_sitemap;
    if (!f || !f.ok || f.blocked) return ((cause === 'canonical_elsewhere' && !row._own_title) || (cause === 'redirect' && S(row.action) === 'site_fix')) && smGone ? true : null;
    const st = n0(f.http_status); const ok200 = st >= 200 && st < 300 && !S(f.final_url);
    switch (cause) {
      case 'noindex': return ok200 && !f.noindex && n0(f.words) > 0;
      case 'server_error': case 'access_denied': return ok200;
      case 'not_found': return ok200 || (st >= 200 && st < 300 && !!S(f.final_url) && own(f.final_url, x.site));
      // wave 2 (§2.2): a page with its own title that names another page as its canonical is fixed only when it names ITSELF
      case 'canonical_elsewhere': return row._own_title ? (ok200 && !!S(f.page_canonical) && same(f.page_canonical, row.url)) : (smGone || (ok200 && !!S(f.page_canonical) && same(f.page_canonical, row.url)));
      case 'redirect': return S(row.action) === 'site_fix' ? (smGone || ok200) : null;
      case 'redirect_error': return ok200 || (st >= 200 && st < 300 && !!S(f.final_url));
      default: return null;
    }
  };
  /**
   * N3 / N4 (fix wave 2): the fix state of a page with a step on the client's site, after this run. THE SHARED RULE (engine and app):
   * `fix_seen_at` non-empty = "fixed on your site, waiting for Google" - whatever the order of `fix_seen_at` and `inspect_at` - and only the
   * engine sets or clears it. It is cleared when Google's reading changes (another cause, or the page is in the index: the caller), when our
   * own read sees the problem again, and (N3) when Google crawled the page AFTER the fix we saw and still reports the same cause: then
   * `fix_failed_at` keeps that crawl's time and no new `fix_seen_at` is set from the same fixed read (the step goes back to the site, with a
   * note) until our read sees the problem again or Google's reason changes.
   * o: { prev: the stored row when today's cause is the SAME as its cause, else null; seen: fixSeen() today (true / false / null);
   *      fresh: today's Google reading (inspection or reused) or null; now_iso }. -> { fix_seen_at, fix_failed_at, expired }
   */
  const fixState = (o) => {
    const x = o || {}; const p = x.prev || {};
    const prevFix = S(p.fix_seen_at), prevFail = S(p.fix_failed_at);
    const crawl = x.fresh ? ts(x.fresh.last_crawl) : 0;
    if (x.seen === false) return { fix_seen_at: '', fix_failed_at: '', expired: false };   // the problem is back on the site: a later fix is a new one
    if (prevFix && crawl > ts(prevFix)) return { fix_seen_at: '', fix_failed_at: new Date(crawl).toISOString(), expired: true };
    if (prevFix) return { fix_seen_at: prevFix, fix_failed_at: '', expired: false };
    if (x.seen === true && !prevFail) return { fix_seen_at: S(x.now_iso), fix_failed_at: '', expired: false };
    return { fix_seen_at: '', fix_failed_at: prevFail, expired: false };
  };
  /**
   * N13 (fix wave 2): does an X-Robots-Tag answer tell GOOGLE not to index? Only a rule with no crawler name or named for googlebot counts
   * (`bingbot: noindex` does not). A token `name: rule` names a crawler unless `name` is a rule that itself takes a value (unavailable_after,
   * max-snippet, max-image-preview, max-video-preview); the crawler named applies to the rules after it in the same header.
   */
  const X_ROBOTS_VALUED = /^(?:unavailable_after|max-snippet|max-image-preview|max-video-preview)$/i;
  const xRobotsNoindex = (values) => {
    for (const v of (Array.isArray(values) ? values : [values])) {
      let ua = '';
      for (const raw of S(v).split(',')) {
        let t = raw.trim(); if (!t) continue;
        const m = t.match(/^([a-z0-9_.-]+)\s*:\s*(.*)$/i);
        if (m && !X_ROBOTS_VALUED.test(m[1])) { ua = m[1].toLowerCase(); t = m[2].trim(); }
        if ((ua === '' || ua === 'googlebot') && /^(?:noindex|none)$/i.test(t)) return true;
      }
    }
    return false;
  };
  /** The page's own robots meta rules for Google: <meta name="robots"> and <meta name="googlebot"> (either one saying noindex / none). */
  const metaNoindex = (html) => {
    const metas = S(html).slice(0, 200000).match(/<meta\b[^>]*>/gi) || [];
    return metas.some(m => /\bname\s*=\s*["']?(?:robots|googlebot)["']?(?:[\s\/>])/i.test(m) && /\bcontent\s*=\s*["']?[^"'>]*\b(?:noindex|none)\b/i.test(m));
  };

  // ---- the client sentence: what it means and what to do (plain words; never "will be indexed", never "guaranteed") ----
  const pathLabel = (u) => { const h = hostOf(u); return h ? h + pathOf(u) : S(u); };
  const noteOf = (row, ctx) => {
    const c = ctx || {}; const cause = S(row.cause); const st = n0(row.http_status);
    const freeze = c.freeze && c.freeze.freeze;
    const T = {
      '': 'Google has this page in its index.',
      indexed_not_in_sitemap: 'Google has this page, but your sitemap does not list it. Add it to the sitemap so Google keeps finding it.',
      wait_new: 'This page is new and Google has not crawled it yet, which is normal in the first weeks. We check it again on a schedule.',
      unknown_to_google: 'Google does not know this page yet. Link to it from pages Google already has and keep it in your sitemap.',
      not_in_sitemap: linkedList(row.linked_by).length
        ? 'Google does not know this page and your sitemap does not list it. Add it to the sitemap; it is already linked from your website (' + pathOf(linkedList(row.linked_by)[0]) + ').'
        : 'Google does not know this page and your sitemap does not list it. Add it to the sitemap and link to it from your other pages.',
      discovered_not_crawled: 'Google has found this page but has not crawled it yet. Links from your pages that Google already has help it decide to crawl it.',
      crawled_not_indexed: freeze
        ? 'Google read this page and chose not to add it for now. Google is rolling out an update (' + S(c.freeze.title) + '), so wait until it finishes before changing this page.'
        : 'Google read this page and chose not to add it for now. That is usually about how useful the page looks next to similar pages. Improving the page is the step that helps; we suggest it one page at a time and you approve it.',
      noindex: 'The page tells search engines not to index it (' + (S(row.noindex) === 'header' ? 'in an HTTP header' : 'in a meta tag') + '). Remove the noindex if you want this page in Google.',
      noindex_intended: 'The page asks search engines not to index it, and nothing points to it, so that looks intended. Nothing to do.',
      robots_blocked: 'Your robots.txt stops Google from crawling this page. Allow it in robots.txt if you want this page in Google.',
      robots_intended: 'Your robots.txt blocks this page and nothing points to it, so that looks intended. Nothing to do.',
      canonical_elsewhere: 'Your sitemap lists this address, but the page names another address as its main version. List the main version in the sitemap instead.',
      alternate: 'This address points Google to another page as its main version. That is normal. Nothing to do.',
      google_chose_other: row.host_only
        ? 'Google keeps this page under your other address (' + pathLabel(row.merge_into) + '). Make one address of your site redirect to the other so Google keeps one.'
        : 'Google treats this page as a copy of ' + pathLabel(row.merge_into) + ' and shows that one instead. Merge the two pages, or make this one clearly different.',
      duplicate_no_canonical: 'Google sees this page as a copy of another page' + (S(row.merge_into) ? ' (' + pathLabel(row.merge_into) + ')' : '') + '. Point it to the main version with a canonical tag, or make it clearly different.',
      not_found: S(row.action) === 'site_fix'
        ? 'This address answers "not found"' + (st ? ' (' + st + ')' : '') + ', but your sitemap still lists it or people found it in Google. Redirect it to the closest live page, or take it out of the sitemap.'
        : 'This address no longer exists and nothing points to it. Nothing to do.',
      soft_404: 'Google thinks this page looks empty or like an error page. Add real content, or answer "not found" if the page is gone.',
      server_error: 'Your server answered with an error when this page was read' + (st >= 500 ? ' (' + st + ')' : '') + '. Check the server or the hosting.',
      access_denied: 'This page asks for a login or turns visitors away' + (st === 401 || st === 403 ? ' (' + st + ')' : '') + ', so Google cannot read it. Open it to everyone if you want it in Google.',
      // CR17-C (F3): a redirect in the sitemap is the one step (take the old address out, list where it goes); an address that moved while
      // Google still lists it is waiting for Google, never "add it to the sitemap"
      redirect: S(row.action) === 'site_fix'
        ? 'This address redirects' + (S(row.final_url) ? ' to ' + pathLabel(row.final_url) : '') + ', so it does not belong in your sitemap. Take it out and list ' + (S(row.final_url) ? pathLabel(row.final_url) : 'the address it redirects to') + ' instead.'
        : (S(row.verdict) === 'PASS' || covCause(row.coverage) === 'indexed') && S(row.final_url)
          ? 'Google still shows this old address. It now redirects permanently to ' + pathLabel(row.final_url) + ', and Google swaps the two after its next visit (usually a few days to a few weeks). Nothing to do. Keep the redirect for at least a year.'
          : 'This address redirects to another page. That is normal. Nothing to do.',
      redirect_error: 'Google could not follow the redirect on this address (a loop, a chain that is too long, or a redirect to a broken address). Fix the redirect so it goes straight to a working page, or answer "not found" if the page is gone.',
      low_value: 'This is a listing, filter, search or account page that does not need to be in Google. Nothing to do.',
      not_checked: 'We could not check this page today' + (S(row._why) ? ' (' + S(row._why).replace(/[.:]+$/, '') + ')' : '') + '. We try again on the next run.',
      unclassified: 'Google gave a reason we do not recognise ("' + S(row.coverage).slice(0, 80) + '"). Check this address in Search Console.',
    };
    let s = Object.prototype.hasOwnProperty.call(T, cause) ? T[cause] : 'We have not checked this page yet.';
    // wave 2 (DESIGN_WAVE2.md §2.2): a page already linked from the website that Google has not visited yet; a page with a title of its own
    // that tells Google it is a copy of another page; a policy / utility page
    const lk = linkedList(row.linked_by);
    if ((cause === 'unknown_to_google' || cause === 'discovered_not_crawled') && S(row.action) === 'wait' && lk.length)
      s = 'Already linked from your website (' + pathOf(lk[0]) + ')' + (row.in_sitemap === true || row.in_sitemap === 'true' ? ' and listed in your sitemap' : '') + '. Google has not visited it yet, which is common for a young website. '
        + 'What helps: links from other websites to your site, and asking Google to read your most important pages.';
    if (cause === 'canonical_elsewhere' && row._own_title) {
      const tgt = S(row.user_canonical) && own(row.user_canonical, c.site || { domain: row.domain }) && !same(row.user_canonical, row.url) ? S(row.user_canonical) : S(row.page_canonical) || S(row.user_canonical);
      s = 'This page tells Google it is a copy of ' + pathOf(tgt) + ', so Google shows that page instead. If this page should be found on its own, point its canonical tag to itself'
        + (row.in_sitemap === true || row.in_sitemap === 'true' ? '.' : ' and add it to your sitemap.');
    }
    if (cause === 'low_value' && typeOverride(row) === 'utility') s = 'You marked this page as fine to leave out of Google.';   // wave 3 (§2.4)
    else if (cause === 'low_value' && isUtilityRow(row)) s = 'Policy and utility pages do not need to be in Google.';
    if (S(row.state) === 'unknown') s = 'We have not checked this page with Google yet. It is in the queue.';
    if (S(row.fix_seen_at) && S(row.action) === 'wait') s = 'Fixed on your site. Waiting for Google to read it again.';
    // N3: Google read the page after the change we saw on the site and still reports the same reason
    else if (S(row.fix_failed_at) && S(row.action) === 'site_fix') s = 'Google read this page again on ' + S(row.fix_failed_at).slice(0, 10) + ', after the change we saw on your site, and still sees the same problem. '
      + 'It may only be shown to Google\'s crawler (by a plugin, a CDN or a server rule). ' + s;
    // 2026-11-05: the client published an improved version of a page Google left out (improveState: THE SHARED RULE with the app)
    const imp = improveState(row);
    if (imp === 'moved') s = 'An improved version of this page went live at ' + pathOf(row.improved_to) + ' on ' + S(row.improved_at).slice(0, 10) + ', and this address still opens the old page, so the two compete for the same search. '
      + 'Redirect this address to ' + pathOf(row.improved_to) + ' with a permanent (301) redirect, or put the improved text back on this address and remove ' + pathOf(row.improved_to) + ', so Google treats them as one page. We check the redirect for you every day.';
    else if (imp === 'waiting') s = 'You published an improved version on ' + S(row.improved_at).slice(0, 10) + '. Google last read this page '
      + (S(row.last_crawl) ? 'on ' + S(row.last_crawl).slice(0, 10) + ', before that' : 'before that') + ', so it still shows its older reading. '
      + 'We look up Google\'s reading again in the days after, and this updates once Google reads the new version. Asking Google to read it again in Search Console can help; Google still decides.';
    else if (imp === 'read') s = 'Google read your improved version on ' + S(row.last_crawl).slice(0, 10) + ' and still left it out for now. '
      + (cause === 'crawled_not_indexed'
        ? 'Google judges a page next to similar pages, often across the whole website. Check whether it repeats another of your pages (then merge them), link to it from your strongest pages, and improve it again only with something new to say.'
        : s);
    if (row.needs_person) s += ' We have checked it ' + CFG.person_after + ' times with no change, so it needs a person to look at it.';
    // wave 2 (§2.3): the client asked Google to read the page (asked_google_at, written by the app): what Google did since
    const ak = askState(row, c.now);
    if (ak.state === 'read' && ak.days_since_read <= CFG.ask_read_note_days) s = 'Google read it again on ' + S(row.google_read_after_ask_at).slice(0, 10) + '. ' + s;
    // Wave 2 review W9: "nothing more to do on your side" only for a page that has nothing to do (wait / none); a site step, "improve it",
    // "add links", a duplicate or "fine to leave out" keeps its own note, after the line about the ask
    else if (ak.state === 'quiet') s = ['wait', 'none', ''].includes(S(row.action))
      ? 'You asked Google on ' + S(row.asked_google_at).slice(0, 10) + '; Google has not read it again yet. There is nothing more to do on your side for now.'
      : 'You asked Google on ' + S(row.asked_google_at).slice(0, 10) + '; Google has not read it again yet. ' + s;
    // wave 3 (§2.2): 3 weeks with no visit from Google: the likely reasons, the first one's step
    if (S(row.escalated_at)) s = escalationNote(row, c) + (row.needs_person ? ' We have checked it ' + CFG.person_after + ' times with no change, so it needs a person to look at it.' : '');
    return s.replace(/[—–]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...');
  };

  // ---- every page we know for one website ----
  const yes = (v) => v === true || v === 'true';
  /** What a later step needs of the stored row (E10: the whole stored row is no longer carried twice), plus its fingerprint for `changed`. */
  const slimPrev = (r) => ({ url: S(r.url), state: S(r.state), cause: S(r.cause), action: S(r.action), checks: n0(r.checks), inspect_at: S(r.inspect_at),
    indexed_since: S(r.indexed_since), dropped_at: S(r.dropped_at), lane: S(r.lane), in_sitemap: yes(r.in_sitemap), first_seen_at: S(r.first_seen_at),
    fix_seen_at: S(r.fix_seen_at), ask_google: yes(r.ask_google), next_check_at: S(r.next_check_at), sig: rowSig(r), improved_at: S(r.improved_at),
    fix_failed_at: S(r.fix_failed_at), ask_google_at: S(r.ask_google_at), sources: S(r.sources),
    linked_by: S(r.linked_by), asked_google_at: S(r.asked_google_at), google_read_after_ask_at: S(r.google_read_after_ask_at),
    escalated_at: S(r.escalated_at), indexnow_at: S(r.indexnow_at), type_override: S(r.type_override), link_depth: n0(r.link_depth), linked_n: n0(r.linked_n),
    fetch_at: S(r.fetch_at), http_status: n0(r.http_status), noindex: S(r.noindex), final_url: S(r.final_url) });   // CR17-C: the previous read (two-reads rule)
  /**
   * c: { site, now, stored (seo_index_pages rows), inventory (seo_pages rows), sitemap: { read, complete, urls: [{loc, lastmod, gsc}] },
   * ours: [{url, published_at}], search: searchEvidence() result + { read }, watch: seo_page_watch rows, prev_complete, prev_complete_at }.
   * - E1: `in_sitemap` is a fact only from a COMPLETE read of the tree; a page found in a partial read is in it, a page not found keeps what
   *   was stored. A failed Search Console read never erases impressions, and neither does a truncated one for a page it cut (E8).
   * - E4 / decision 4: the URL is the canonical host + the path as the sitemap lists it; a stored row on another form of the same address
   *   (slash, case, the other host) MOVES to that form (`moves`: the caller deletes the old row and carries its history over).
   * - E12 / X16: when the 6,000 cap is reached our own pages and the sitemap win over the rest (`capped`); a stored row no source names any
   *   more, gone (404 / 410) and untouched for prune_gone_days is pruned (`prune`), only when the sitemap and Search Console were fully read.
   * Pages with impressions in the last 28 days of data and no reading yet are indexed by that evidence (no quota spent); a stored "not
   * indexed" reading older than the page's last impression is replaced by the same evidence.
   */
  const merge = (c) => {
    const site = c.site || {}; const now = n0(c.now); const nowIso = new Date(now).toISOString();
    const sm = c.sitemap || { read: false, complete: false, urls: [] };
    const smComplete = sm.complete === true; const smUrls = (sm.urls || []).length;
    const sr = c.search || { read: false, by: new Map(), truncated: false };
    const host = siteHost(site);
    // N10: two stored rows of one address (a move whose delete failed, an old form): the newest row stands; an older row on ANOTHER form of
    // the address is pruned (deleted by its exact url); a second row with the very same url is never deleted (the delete would take both)
    const storedBy = new Map(); const dupes = [];
    const fresher = (a, b) => (Math.max(ts(a.updated_at), ts(a.inspect_at), ts(a.fetch_at)) - Math.max(ts(b.updated_at), ts(b.inspect_at), ts(b.fetch_at))) || 0;
    for (const r of (c.stored || [])) { if (!r || !S(r.url) || !own(r.url, site)) continue; const k = key(r.url); if (!k) continue;
      const had = storedBy.get(k); if (!had) { storedBy.set(k, r); continue; }
      const keep = fresher(r, had) > 0 ? r : had, drop = keep === r ? had : r; storedBy.set(k, keep);
      if (S(drop.url) !== S(keep.url)) dupes.push({ site_id: S(site.site_id), url: S(drop.url), why: 'duplicate', keep: S(keep.url) }); }
    const pages = new Map(); const order = []; let capped = false;
    const get = (loc) => { if (!loc) return null; const k = key(loc); if (!k) return null; let p = pages.get(k);
      if (!p) { if (pages.size >= CFG.pages_max) { capped = true; return null; } p = { url: loc, _src: new Set() }; pages.set(k, p); order.push(k); } return p; };
    for (const o of (c.ours || [])) { const loc = norm(o.url, site); const p = get(loc); if (p) { p._src.add('ours'); p._ourLoc = p._ourLoc || loc; if (S(o.published_at) && (!S(p._pub) || S(o.published_at) < S(p._pub))) p._pub = S(o.published_at); } }
    // 2026-11-05: an improved version the client published at the same address (the latest one counts); not `ours`: the page keeps its lane
    for (const o of (c.improved || [])) { const p = get(norm(o.url, site)); if (p && S(o.at) > S(p._impr)) { p._impr = S(o.at); p._imprTo = S(o.to) ? (norm(o.to, site) || S(o.to)) : ''; } }
    for (const u of (sm.urls || [])) { const loc = norm(u.loc, site); const p = get(loc); if (!p) continue; p._src.add('sitemap'); if (u.gsc) p._src.add('gsc'); p._lastmod = S(u.lastmod) || S(p._lastmod); p._insm = true; p._smLoc = p._smLoc || loc; }
    if (sr.by) for (const e of sr.by.values()) { if (!(n0(e.impr90) > 0 || n0(e.impr28) > 0)) continue; const p = get(e.url); if (p) { p._src.add('search'); p._search = e; } }
    for (const r of (c.inventory || [])) { if (!r || !S(r.url)) continue; const p = get(norm(r.url, site)); if (!p) continue; p._src.add('inventory'); p._inv = r; }
    // wave 2 (§2.1): pages the home page or a parent links to; a page no other source names is added with the source `home`
    const linkIdx = c.link_index || null; const linksRead = !!c.links_read && !!linkIdx;
    const unreadPar = new Set((c.unread_parents || []).map(u => key(u) || S(u)).filter(Boolean));   // W5: parents planned and not read today
    for (const u of (c.linked || [])) { const loc = norm(u, site); if (!loc) continue; const had = pages.has(key(loc)); const p = get(loc); if (p && (!had || !p._src.size)) p._src.add('home'); }
    // A Site Tracker reading is borrowed only for the exact address it was taken for: `key` ignores www, but techand.ai/x (308 to www) and
    // www.techand.ai/x are different URLs to Google ("Page with redirect" vs indexed). Production, first run 2026-10-29.
    const watchBy = new Map(); for (const w of (c.watch || [])) if (w && S(w.url)) { const a = watchBy.get(key(w.url)) || []; a.push(w); watchBy.set(key(w.url), a); }
    const prune = dupes.slice(0, CFG.moves_max);
    for (const [k, r] of storedBy) {
      if (pages.has(k)) continue;
      const gone = n0(r.http_status) === 404 || n0(r.http_status) === 410;
      const last = Math.max(ts(r.updated_at), ts(r.inspect_at), ts(r.fetch_at), ts(r.first_seen_at));
      if (gone && smComplete && sr.read && !sr.truncated && last && now - last > CFG.prune_gone_days * DAY) { prune.push({ site_id: S(site.site_id), url: S(r.url), why: 'gone' }); continue; }
      if (pages.size >= CFG.pages_max) { capped = true; continue; }
      pages.set(k, { url: S(r.url), _src: new Set() }); order.push(k);
    }
    const moves = [];
    const ctx = { now, prev_complete: !!c.prev_complete, prev_complete_at: S(c.prev_complete_at) };
    let since = ''; for (const r of storedBy.values()) if (S(r.first_seen_at) && (!since || S(r.first_seen_at) < since)) since = S(r.first_seen_at);
    const ZERO = { impr90: 0, impr28: 0, clicks28: 0, impr14: 0, impr7: 0, impr_before: 0, last_at: '' };
    const out = [];
    for (const k of order) {
      const p = pages.get(k); const prev = storedBy.get(k) || null;
      // the address: where a listed form REDIRECTS when we have seen it redirect (N1: the redirect's final URL wins, the sitemap's form maps
      // onto it - the `final` source), else the sitemap's form, else the stored one on the canonical host, else what the first source gave
      const keepFinal = !!prev && S(prev.sources).split(',').includes('final') && own(prev.url, site);
      let url = keepFinal ? S(prev.url) : p._smLoc || (prev ? (hostOf(prev.url) === host ? S(prev.url) : (norm(prev.url, site) || S(prev.url))) : '') || p._ourLoc || p.url;
      if (prev && url !== S(prev.url)) { if (moves.length < CFG.moves_max) moves.push({ site_id: S(site.site_id), from: S(prev.url), to: url, why: p._smLoc ? 'the sitemap lists it as ' + url : 'the site\'s main host is ' + host }); else url = S(prev.url); }
      const src = new Set(p._src); const pv = prev || {}; if (keepFinal) src.add('final');
      if (!smComplete && !p._insm) for (const x of ['sitemap', 'gsc']) if (S(pv.sources).split(',').includes(x)) src.add(x);
      if ((!sr.read || (sr.truncated && !p._search)) && S(pv.sources).split(',').includes('search')) src.add('search');
      if (!linksRead && !src.size && S(pv.sources).split(',').includes('home')) src.add('home');   // wave 2: an unread day keeps it
      const ev = sr.read ? (p._search || (sr.truncated ? null : ZERO)) : null;
      const keep = (f, fallback) => (ev && ev[f] != null) ? ev[f] : fallback;
      const inv = p._inv || {};
      const row = { ...pv, site_id: S(site.site_id), domain: bare(site.domain), url,
        sources: ['sitemap', 'gsc', 'inventory', 'ours', 'search', 'final', 'home'].filter(x => src.has(x)).join(','),
        in_sitemap: p._insm ? true : smComplete ? false : yes(pv.in_sitemap),
        sitemap_lastmod: p._insm ? S(p._lastmod) : smComplete ? '' : S(pv.sitemap_lastmod),
        first_seen_at: S(pv.first_seen_at) || nowIso,
        published_at: S(p._pub) || S(pv.published_at),
        improved_at: S(p._impr) > S(pv.improved_at) ? S(p._impr) : copyAddr(pv.improved_to, url) ? '' : S(pv.improved_at),
        improved_to: S(p._impr) > S(pv.improved_at) ? S(p._imprTo) : copyAddr(pv.improved_to, url) ? '' : S(pv.improved_to),
        impressions_28d: keep('impr28', n0(pv.impressions_28d)), clicks_28d: keep('clicks28', n0(pv.clicks_28d)),
        last_impression_at: ev ? (S(ev.last_at) || (CFG.sa_windows.some(d => ev['impr' + d] == null) ? S(pv.last_impression_at) : '')) : S(pv.last_impression_at),
        title: S(pv.title) || S(inv.title).slice(0, 300),
        http_status: n0(pv.http_status) || (n0(inv.http_status) >= 400 ? n0(inv.http_status) : 0),
        state: S(pv.state) || 'unknown', checks: n0(pv.checks),
        _prev: prev ? slimPrev(prev) : null, _moved_from: prev && url !== S(prev.url) ? S(prev.url) : '',
        _search: ev, _impr7: ev && ev.impr7 != null ? ev.impr7 : 0, _watch: (watchBy.get(k) || []).find(w => hostOf(w.url) === hostOf(url)) || null };
      // wave 2 (§2.1): who links here today (up to 3 sources); 'unread' when the home page could not be read: nothing is concluded
      // Wave 2 review W5: no link found AND the page's parent was planned but not read today (it failed, or was past the parents cap): nothing
      // is concluded either - the stored linked_by stands ('unread' when there is none), exactly as on a day the home page is not read
      row.linked_by = linksRead ? (() => { const a = linkedOf(url, linkIdx).slice(0, CFG.linked_by_max); if (a.length) return JSON.stringify(a);
        const pk = key(parentOf(url)); if (pk && unreadPar.has(pk)) return S(pv.linked_by) || 'unread';
        return ''; })() : 'unread';
      // wave 3 (§2.1): how deep the website links it (1 = from the home page, 2 = from a page the home page links, 0 = unknown / deeper /
      // not linked) and from how many of the pages read; a day the links could not be read keeps what was stored
      if (S(row.linked_by) === 'unread') { row.link_depth = n0(pv.link_depth); row.linked_n = n0(pv.linked_n); row._links_known = !!prev && S(pv.linked_by) !== 'unread'; }
      else { const lk = linkedOf(url, linkIdx); Object.assign(row, linkDepthOf(url, lk, c.home_keys, site)); row._links_known = true; }
      if (!S(row.title) && c.titles && c.titles[k]) row.title = S(c.titles[k]).slice(0, 300);
      row.lane = laneOf(row, ctx);
      // our own sitemap check settles the sitemap half of a cause without waiting for Google (a complete read only)
      if (smComplete && row.in_sitemap && S(row.cause) === 'indexed_not_in_sitemap') Object.assign(row, { cause: '', action: 'none' });
      if (smComplete && row.in_sitemap && S(row.cause) === 'not_in_sitemap') Object.assign(row, { cause: 'unknown_to_google', action: 'links' });
      // evidence without quota: impressions in the last 28 days of data and no newer inspection saying otherwise
      // CR17-C (F3): impressions of an address we saw move after Google's last visit say Google still lists the OLD address, not that it is a
      // page to keep: the move stands (movedByUs), and only an address that answers 200 directly may be "missing from the sitemap"
      if (ev && n0(ev.impr28) > 0 && !movedByUs(row, row.last_crawl, site) && (row.state === 'unknown' || row.state === 'error' || (row.state !== 'indexed' && S(ev.last_at) > S(row.inspect_at).slice(0, 10)))) {
        row._search_flip = row.state !== 'unknown';
        Object.assign(row, { state: 'indexed', evidence: 'search', cause: (!row.in_sitemap && smComplete && smUrls && !isLowValue(row.url, row) && direct200(row, null)) ? 'indexed_not_in_sitemap' : '', action: '', dropped_at: S(pv.dropped_at), fix_seen_at: '', fix_failed_at: '' });
        row.action = ACTION[row.cause] || 'none';
        row.indexed_since = S(pv.state) === 'indexed' ? (S(pv.indexed_since) || nowIso) : nowIso;
        row.next_check_at = nextCheck(row, ctx);
        row._evidence_search = true;
      }
      out.push(row);
    }
    return { pages: out, watch_since: since || nowIso, capped, moves, prune };
  };

  // ---- the plan: which pages to inspect today, inside the cap ----
  const capOf = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? Math.min(CFG.cap_max, Math.max(CFG.cap_min, n)) : CFG.cap_default; };
  const ts = (v) => { const t = Date.parse(S(v)); return Number.isFinite(t) ? t : 0; };
  const isGone = (p) => S(p.cause) === 'not_found' && (n0(p.http_status) === 404 || n0(p.http_status) === 410) && !p.in_sitemap;
  /** E5: a URL-prefix property covers only the addresses under its prefix (scheme and host compared without case). '' / sc-domain: = all. */
  const inProperty = (url, property) => {
    const pr = S(property); if (!pr || /^sc-domain:/i.test(pr)) return true;
    const a = parseUrl(url), b = parseUrl(pr); if (!a || !b || a.scheme !== b.scheme || a.host !== b.host) return false;
    return b.path === '/' || (a.path + a.query).indexOf(b.path) === 0;
  };
  /**
   * pages: merged pages (with `_prev`, `_search`, `_reuse`); o: { cap, used_today, now, stop, property }. Order (DESIGN §3): 1 new pages on day
   * 1/3/7/14/28, then (X7) pages whose fix we saw on the site, 2 indexed pages that lost every impression in the last 14 days, 3 never-inspected
   * existing pages (sitemap first, then Search Console pages, shallower first, newer lastmod first), 4 not-indexed pages due a re-check,
   * 5 indexed pages due a watch. Addresses outside a URL-prefix property are never asked (`outside`). Returns { take, limit, backlog_left, by_bucket }.
   */
  const plan = (pages, o) => {
    const opts = o || {}; const now = n0(opts.now);
    const limit = opts.stop ? 0 : Math.max(0, Math.min(capOf(opts.cap), CFG.quota_per_day) - n0(opts.used_today));
    const due = []; let outside = 0;
    for (const p of (pages || [])) {
      if (p._reuse || isGone(p)) continue;
      if (!inProperty(p.url, opts.property)) { outside++; continue; }
      const last = ts(p.inspect_at); const next = ts(p.next_check_at);
      const state = S(p.state) || 'unknown';
      const ev = p._search || null;
      let bucket = 0;
      if (p.lane === 'new' && state !== 'indexed') {
        const a = anchorOf(p); const age = a ? (now - a) / DAY : -1;
        const m = CFG.new_schedule.filter(d => d <= age).pop();
        if (m !== undefined && last < a + m * DAY) bucket = 1;
      }
      if (!bucket && S(p.fix_seen_at) && (!next || next <= now)) bucket = 1.5;
      // 2026-11-05: an improved version Google has not read yet: inspected half a day, 3, 7, 14 and 28 days after the client published it
      if (!bucket && improveState(p) === 'waiting') {
        const a = ts(p.improved_at); const m = CFG.improve_schedule.filter(d => d <= (now - a) / DAY).pop();
        if (m !== undefined && last < a + m * DAY) bucket = 1.5;
      }
      // wave 2 (§2.3): the client asked Google to read the page: inspected the day after (within 2 days), then every 3 days until Google
      // has read it again or 14 days have passed
      if (!bucket) { const ak = askState(p, now); if (ak.state === 'waiting' && (last < ak.asked ? now - ak.asked >= CFG.ask_first_check_hours * 3600e3 : now - last >= CFG.ask_recheck_days * DAY)) bucket = 1.6; }
      if (!bucket && state === 'indexed' && ev && opts.search_read !== false && ev.impr14 === 0 && n0(ev.impr_before) > 0 && now - last >= CFG.lost_recheck_days * DAY) bucket = 2;
      if (!bucket && state === 'unknown' && !last) bucket = 3;
      if (!bucket && (state === 'not_indexed' || state === 'excluded' || state === 'error') && (!next || next <= now)) bucket = 4;
      if (!bucket && state === 'indexed' && (!next || next <= now)) bucket = 5;
      if (bucket) due.push({ p, bucket });
    }
    const srcRank = (p) => (p.in_sitemap ? 0 : (S(p.sources).indexOf('search') >= 0 || S(p.sources).indexOf('gsc') >= 0) ? 1 : 2);
    due.sort((a, b) => a.bucket - b.bucket
      || (a.bucket === 3 ? (srcRank(a.p) - srcRank(b.p)) || (depth(a.p.url) - depth(b.p.url)) || (S(b.p.sitemap_lastmod).localeCompare(S(a.p.sitemap_lastmod))) : 0)
      || (ts(a.p.next_check_at) - ts(b.p.next_check_at)) || S(a.p.url).localeCompare(S(b.p.url)));
    const take = due.slice(0, limit).map(d => ({ ...d.p, _bucket: d.bucket }));
    const taken = new Set(take.map(p => key(p.url)));
    const backlog_left = (pages || []).filter(p => (S(p.state) || 'unknown') === 'unknown' && !p._reuse && !(p._search && n0(p._search.impr28) > 0) && !taken.has(key(p.url)) && inProperty(p.url, opts.property)).length;
    const by_bucket = {}; for (const d of due) by_bucket[d.bucket] = (by_bucket[d.bucket] || 0) + 1;
    return { take, limit, due: due.length, backlog_left, by_bucket, outside };
  };
  /** When the planner may inspect the page again (DESIGN §3), from the row as it is after this run. */
  const nextCheck = (row, ctx) => {
    const c = ctx || {}; const now = n0(c.now); const st = S(row.state);
    const at = (d) => new Date(now + d * DAY).toISOString();
    if (isGone(row)) return '';
    if (S(row.fix_seen_at)) return at(now - ts(row.fix_seen_at) < CFG.fix_slow_after_days * DAY ? CFG.fix_recheck_days : CFG.fix_slow_recheck_days);   // X7
    if (improveState(row) === 'waiting') {   // 2026-11-05: the next step of the improvement's schedule, else the usual re-check
      const a = ts(row.improved_at); const m = CFG.improve_schedule.find(d => a + d * DAY > now + 3600e3);
      if (m !== undefined) return new Date(a + m * DAY).toISOString();
    }
    if (st === 'error') return at(1);
    if (st === 'indexed') return at(row._impr7 > 0 ? CFG.watch_quiet_days : CFG.watch_days);
    if (S(row.action) === 'leave_out') return at(CFG.leave_out_days);
    if (row.lane === 'new') {
      const a = anchorOf(row); const age = a ? (now - a) / DAY : 0;
      const m = CFG.new_schedule.find(d => d > age + 0.01);
      if (m !== undefined && a) return new Date(a + m * DAY).toISOString();
    }
    const k = Math.max(1, n0(row.checks));
    return at(CFG.recheck[Math.min(k, CFG.recheck.length) - 1]);
  };
  /**
   * X8 (FIX_CONTRACT `ask_google`) + N6 (fix wave 2): where pressing "Request indexing" in Search Console is the right next step - pages whose
   * fix we saw on the site, our own pages not indexed ask_ours_days after publishing, and important existing pages (in the sitemap and linked
   * from the home page or its menu) Google has not crawled or does not know. Never a page left out on purpose, never a page waiting for
   * quality work during an update. At most ask_max pages carry the mark at once, and at most ask_max pages are NEWLY marked in any
   * ask_window_days (rolling): `ask_google_at` is when a page was last newly marked and is kept after its mark ends, so a page Google indexed
   * the day after it was marked still counts against the week. A marked page keeps its mark (and its date) while it still qualifies.
   * `opts.reselect` is no longer used (the rolling window replaced the Monday choice).
   */
  // wave 3 (DESIGN_WAVE3.md §2.6): a daily to-do - at most ask_max (5) marked at once, at most ask_daily_new (3) NEW marks a day and
  // ask_window_max (10) in any ask_window_days (7); job postings are eligible as the LAST value tier, a page the client marked important is
  // tier 1 whatever its address, a page marked fine to leave out is never offered (isUtilityRow). Kept marks never spend the budget.
  const askGoogle = (rows, o) => {
    const opts = o || {}; const now = n0(opts.now); const nowIso = new Date(now).toISOString(); const home = opts.home_keys || new Set(); const frz = !!(opts.freeze && opts.freeze.freeze);
    // wave 2 (DESIGN_WAVE2.md §2.3): never a utility page; a page the client already asked Google about waits ask_reoffer_days;
    // important existing pages are the ones in the sitemap OR linked from the website (linked_by)
    // CR17-C (build section 193, client report 2026-11-17 Q1): the pages an old address now redirects to (a move we saw) are asked first, at the
    // "fix we saw" tier: they carry the old page's history and the client is waiting for them; a policy page marked important comes after
    const movedTargets = new Set((rows || []).filter(r => S(r.cause) === 'redirect' && S(r.final_url) && !same(r.final_url, r.url)).map(r => key(r.final_url)));
    const eligible = (r) => {
      if (S(r.state) === 'indexed' || S(r.action) === 'leave_out' || S(r.action) === 'none' && !S(r.fix_seen_at)) return 0;
      if (frz && S(r.action) === 'quality') return 0;
      if (isUtilityRow(r)) return 0;
      const ak = ts(r.asked_google_at); if (ak && now - ak < CFG.ask_reoffer_days * DAY) return 0;
      if (S(r.fix_seen_at) || improveState(r) === 'waiting' || movedTargets.has(key(r.url))) return 3;   // a fix we saw, an improved version Google has not read yet, or where an old address now goes
      const pub = ts(r.published_at);
      if (S(r.sources).split(',').includes('ours') && pub && now - pub >= CFG.ask_ours_days * DAY) return 2;
      if ((r.in_sitemap || linkedList(r.linked_by).length || home.has(key(r.url)) || typeOverride(r) === 'important') && UNSEEN.includes(S(r.cause))) return 1;
      return 0;
    };
    const R = rows || [];
    const wasMarked = (r) => !!(r._prev ? r._prev.ask_google : yes(r.ask_google));
    const markedAt = (r) => S(r._prev && S(r._prev.ask_google_at) ? r._prev.ask_google_at : r.ask_google_at);
    // wave 2 follow-up (production 2026-10-30, devaicon.com): one ranking for marked and unmarked pages, so a capability page takes the slot of
    // a lower-value page the client has not asked about yet; only NEW marks spend the budget, and a mark the current rules no longer allow (a
    // utility page, a page left out) does not count against it
    const counts = (r, ms) => { const t = ts(markedAt(r)); return !!t && now - t < ms && !isUtilityRow(r) && S(r.action) !== 'leave_out'; };
    const inWindow = R.filter(r => counts(r, CFG.ask_window_days * DAY)).length, inDay = R.filter(r => counts(r, CFG.ask_daily_hours * 3600e3)).length;
    let budget = Math.max(0, Math.min(CFG.ask_window_max - inWindow, CFG.ask_daily_new - inDay));
    const pool = R.map(r => ({ r, w: eligible(r), v: askValue(r, home), m: wasMarked(r) })).filter(x => x.w > 0)
      .sort((a, b) => ((b.w === 3) - (a.w === 3)) || a.v - b.v || (b.m - a.m) || n0(b.r.impressions_28d) - n0(a.r.impressions_28d) || depth(a.r.url) - depth(b.r.url) || S(a.r.url).localeCompare(S(b.r.url)));
    const kept = [], fresh = [];
    for (const x of pool) {
      if (kept.length + fresh.length >= CFG.ask_max) break;
      if (x.m) kept.push(x.r); else if (budget > 0) { fresh.push(x.r); budget--; }
    }
    const keptKeys = new Set(kept.map(r => key(r.url)));
    const freshKeys = new Set(fresh.map(r => key(r.url)));
    for (const r of R) {
      const k = key(r.url);
      r.ask_google = keptKeys.has(k) || freshKeys.has(k);
      r.ask_google_at = freshKeys.has(k) ? nowIso : (markedAt(r) || (keptKeys.has(k) ? nowIso : ''));
    }
    return kept.length + fresh.length;
  };
  /** The home page's own links (E-X8 "linked from the home page or its menu"): the keys of the same-site addresses it links to, bounded. */
  const homeLinks = (html, pageUrl, site) => {
    const out = new Set(); const h = S(html).slice(0, 400000);
    const rx = /<a\b([^>]*)>/gi; let m;   // W14: nofollow links are not the home page's links
    while ((m = rx.exec(h)) && out.size < CFG.home_links_max) {
      const href = followHref(m[1]); if (href == null) continue;
      let u = S(href).replace(/#[\s\S]*$/, ''); if (!u) continue; if (/^\//.test(u) && !/^\/\//.test(u)) u = 'https://' + hostOf(pageUrl) + u;
      const n = norm(u, site); if (n) out.add(key(n));
    }
    return [...out];
  };

  // ---- internal links for a page Google has not found / crawled: existing indexed pages on the same topic ----
  const STOP = new Set('the and for with from that this your you our are was were has have had not but all any can will into about over more most how what why when who which their them they its it is in on of to a an or as at by be we us uae www com html php htm page pages index home amp'.split(' '));
  const words = (s) => (S(s).toLowerCase().replace(/https?:\/\/[^\/]+/g, ' ').match(/[\p{L}\p{N}]+/gu) || []).filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
  const topicOf = (p) => [...new Set(words(S(p.title) + ' ' + pathOf(p.url).replace(/[-_\/.]+/g, ' ')))];
  /**
   * <= link_from_max existing indexed pages that share real topic words with the target (IDF-weighted overlap of at least link_min_score);
   * never the page itself, a not-indexed page, a listing / utility page or a job posting, never a page that already links to it (o.linked_from),
   * and never a generic filler: the site's own name and the words on most pages (its menu, its title suffix) are not a topic, and an empty
   * list is better than a wrong one (wave 2, DESIGN_WAVE2.md §2.2: devaicon.com got the same 5 pages for every target, through "devaicon").
   */
  const linkSuggestions = (target, pages, o) => {
    const opts = o || {}; const already = new Set((opts.linked_from || []).map(key));
    const brand = new Set(words(bare(S((opts.site || {}).domain) || hostOf(target.url)).split('.')[0]));
    const cands = (pages || []).filter(q => q && S(q.state) === 'indexed' && !same(q.url, target.url) && !isLowValue(q.url) && !isUtility(q.url) && !isJobPosting(q.url) && !notSource(q.url) && !already.has(key(q.url)));
    if (!cands.length) return [];
    // the topic of a page is its title (without the site's name) and the LAST segment of its address: a section (/insights/, /capabilities/)
    // says where a page sits, not what it is about, so two articles of one section do not share a topic through it
    const parts = (p) => [titleCore(p.title, opts.site || { domain: p.domain }), (pathOf(p.url).split('/').filter(Boolean).pop() || '').replace(/[-_.]+/g, ' ')]
      .map(t => words(t).filter(w => !brand.has(w)));
    const tw0 = (p) => [...new Set(parts(p).flat())];
    // W12: an exact phrase = two words next to each other in the title or in the last segment of the address, stop words and the site's name
    // left out but short words kept, so a compound like "e-invoicing" ("e invoicing") is a phrase
    const rawParts = (p) => [titleCore(p.title, opts.site || { domain: p.domain }), (pathOf(p.url).split('/').filter(Boolean).pop() || '').replace(/[-_.]+/g, ' ')]
      .map(t => (S(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(w => !STOP.has(w) && !brand.has(w)));
    const phrases = (p) => { const s = new Set(); for (const a of rawParts(p)) for (let i = 0; i + 1 < a.length; i++) if (a[i] !== a[i + 1]) s.add(a[i] + ' ' + a[i + 1]); return s; };
    const df = new Map(); for (const q of cands) for (const w of tw0(q)) df.set(w, (df.get(w) || 0) + 1);
    const N = cands.length;
    const generic = (w) => N >= 3 && (df.get(w) || 0) / N > CFG.link_generic_share;
    const tw = tw0(target).filter(w => !generic(w)); const tp = phrases(target);
    // Wave 2 review W12: a real topic overlap = at least TWO shared informative words, or one exact multi-word phrase - and the IDF score;
    // one shared rare word ("innovation") is not a topic (devaicon.com's /careers was the first suggestion for an article through it)
    const scored = cands.map(q => { const qw = new Set(tw0(q)); let s = 0, n = 0; for (const w of tw) if (qw.has(w)) { s += Math.log((N + 1) / (df.get(w) || 1)); n++; }
      const qp = phrases(q); const phrase = [...tp].some(x => qp.has(x)); return { q, s, ok: n >= 2 || phrase }; })
      .filter(x => x.ok && x.s >= CFG.link_min_score).sort((a, b) => b.s - a.s || n0(b.q.impressions_28d) - n0(a.q.impressions_28d) || S(a.q.url).localeCompare(S(b.q.url)));
    return scored.slice(0, CFG.link_from_max).map(x => ({ url: x.q.url, title: S(x.q.title).slice(0, 160) }));
  };

  // ---- Google's Search Status Dashboard and the spam-policies page ----
  const kindOf = (title) => /\bcore update\b/i.test(S(title)) ? 'core' : /\bspam update\b/i.test(S(title)) ? 'spam' : 'other';
  /** incidents.json (array) -> events. Every product is kept (an indexing or crawling incident explains a drop that is not the client's fault). */
  const parseEvents = (list) => (Array.isArray(list) ? list : []).filter(x => x && S(x.id)).map(x => {
    const mru = x.most_recent_update || {}; const open = !S(x.end) || (S(mru.status) && S(mru.status) !== 'AVAILABLE');
    const title = S(x.external_desc) || 'Google Search incident';
    return { event_id: 'gssd:' + S(x.id), source: 'status_dashboard', kind: kindOf(title), title: title.slice(0, 200), started_at: S(x.begin), ended_at: open ? '' : S(x.end),
      status: open ? 'rolling_out' : 'complete', url: 'https://status.search.google.com/' + (S(x.uri) || ('incidents/' + S(x.id))),
      product: ((x.affected_products || [])[0] || {}).title || S(x.service_name), modified: S(x.modified) };
  });
  const EVENT_COLS = ['event_id', 'source', 'kind', 'title', 'started_at', 'ended_at', 'status', 'url', 'seen_at', 'updated_at'];
  /** The rows to upsert (new or changed only) and what is news today: started (a new rollout) and completed (a rollout that finished). */
  const eventRows = (parsed, stored, now) => {
    const nowIso = new Date(n0(now)).toISOString(); const by = new Map((stored || []).filter(e => e && S(e.event_id)).map(e => [S(e.event_id), e]));
    const rows = [], started = [], completed = [];
    // X13: the first reading of the feed is a baseline (as the policy page's is): an update already rolling out, or one that finished
    // recently, is stored but is not "news today" - otherwise every site gets a same-day callback on its first day
    const baseline = !by.size;
    const fresh = (iso) => { const t = ts(iso); return t && n0(now) - t <= 2 * DAY; };
    for (const e of (parsed || [])) {
      const old = by.get(e.event_id);
      const row = { event_id: e.event_id, source: e.source, kind: e.kind, title: e.title, started_at: e.started_at, ended_at: e.ended_at, status: e.status, url: e.url,
        seen_at: old ? S(old.seen_at) || nowIso : nowIso, updated_at: nowIso };
      const changed = !old || EVENT_COLS.filter(k => k !== 'seen_at' && k !== 'updated_at').some(k => S(old[k]) !== S(row[k]));
      if (changed) rows.push(row);
      if (!baseline && (e.kind === 'core' || e.kind === 'spam')) {
        if (e.status === 'rolling_out' && (!old || S(old.status) !== 'rolling_out')) started.push(row);
        if (e.status === 'complete' && ((old && S(old.status) === 'rolling_out') || (!old && fresh(e.ended_at)))) completed.push(row);
      }
    }
    return { rows, started, completed };
  };
  /** The main text of the spam-policies page (the article, without the page chrome), its fingerprint and the "Last updated" date. */
  const policyText = (html) => {
    const h = S(html);
    const a = h.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    let t = a ? a[1] : (h.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [])[1] || '';
    t = t.replace(/<(script|style|noscript|svg|template|button|devsite-[a-z-]+)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/\b(?:Send feedback|Was this helpful\?)/g, ' ').replace(/\s+/g, ' ').trim();
    const lu = (h.match(/Last updated\s+(\d{4}-\d{2}-\d{2})/i) || [])[1] || '';
    const hash = (typeof PW !== 'undefined') ? PW.hash(t) : String(t.length);
    return { text_len: t.length, hash, last_updated: lu };
  };
  const POLICY_URL = 'https://developers.google.com/search/docs/essentials/spam-policies';
  /** A new policy_doc event when the page's main text changed (first reading = the baseline, never news). null when not read. */
  const policyEvent = (res, stored, now) => {
    const r = res || {}; const status = n0(r.statusCode ?? r.status); const body = S(r.body ?? r.data);
    if (!status || status >= 400 || !body) return { read: false, why: status ? 'answered ' + status : 'no answer', row: null, news: false };
    const fp = policyText(body);
    if (fp.text_len < 2000) return { read: false, why: 'the page text could not be found (' + fp.text_len + ' characters)', row: null, news: false };
    const mine = (stored || []).filter(e => e && S(e.source) === 'spam_policies').sort((a, b) => S(b.started_at).localeCompare(S(a.started_at)) || S(b.seen_at).localeCompare(S(a.seen_at)));
    const id = 'spam_policies:' + fp.hash;
    if (mine.some(e => S(e.event_id) === id)) return { read: true, row: null, news: false, hash: fp.hash, last_updated: fp.last_updated };
    const nowIso = new Date(n0(now)).toISOString();
    const first = !mine.length;
    const row = { event_id: id, source: 'spam_policies', kind: 'policy_doc',
      title: (first ? 'Spam policies page, first reading' : 'Google changed its spam policies page') + (fp.last_updated ? ' (last updated ' + fp.last_updated + ')' : ''),
      started_at: first && fp.last_updated ? fp.last_updated + 'T00:00:00.000Z' : nowIso, ended_at: '', status: 'changed', url: POLICY_URL, seen_at: nowIso, updated_at: nowIso };
    return { read: true, row, news: !first, hash: fp.hash, last_updated: fp.last_updated };
  };
  /** Quality suggestions are held while a core or spam update rolls out (DESIGN §4). A rollout the feed still shows open after freeze_max_days does not hold. */
  const freeze = (events, now) => {
    const open = (events || []).filter(e => e && (S(e.kind) === 'core' || S(e.kind) === 'spam') && S(e.status) === 'rolling_out'
      && ts(e.started_at) && ts(e.started_at) <= n0(now) && n0(now) - ts(e.started_at) <= CFG.freeze_max_days * DAY)
      .sort((a, b) => S(b.started_at).localeCompare(S(a.started_at)));
    if (!open.length) return { freeze: false, reason: '', title: '', event_id: '' };
    const e = open[0];
    return { freeze: true, title: S(e.title), event_id: S(e.event_id),
      reason: 'Google\'s ' + S(e.title) + ' is rolling out (since ' + S(e.started_at).slice(0, 10) + '): page improvements wait until it finishes.' };
  };

  // ---- what an update did to the site's pages ----
  /** The before / after windows of one finished update, or null while Search Console data does not cover enough days after it. */
  const impactWindows = (ev, now) => {
    const st = ts(ev && ev.started_at), en = ts(ev && ev.ended_at); if (!st || !en) return null;
    const dataEnd = Date.parse(isoDay(n0(now) - CFG.lag_days * DAY) + 'T00:00:00Z');
    const afterFrom = Date.parse(isoDay(en + DAY) + 'T00:00:00Z');
    if (n0(now) - en < CFG.impact_after_days * DAY) return null;
    const afterTo = Math.min(afterFrom + (CFG.impact_window_max - 1) * DAY, dataEnd);
    const days = Math.round((afterTo - afterFrom) / DAY) + 1;
    if (days < CFG.impact_window_min) return null;
    const beforeTo = Date.parse(isoDay(st - DAY) + 'T00:00:00Z');
    const beforeFrom = beforeTo - (days - 1) * DAY;
    return { before_from: isoDay(beforeFrom), before_to: isoDay(beforeTo), after_from: isoDay(afterFrom), after_to: isoDay(afterTo), days };
  };
  /** Finished core / spam updates of the last impact_recent_days whose comparison for this site is missing or can cover more days now. */
  const impactDue = (events, stored, siteId, now) => (events || []).filter(e => e && (S(e.kind) === 'core' || S(e.kind) === 'spam') && S(e.status) === 'complete'
      && ts(e.ended_at) && n0(now) - ts(e.ended_at) <= CFG.impact_recent_days * DAY).map(e => {
    const w = impactWindows(e, now); if (!w) return null;
    const old = (stored || []).find(x => x && S(x.site_id) === S(siteId) && S(x.event_id) === S(e.event_id));
    if (old) {
      const oldDays = Math.round((ts(old.after_to) - ts(old.after_from)) / DAY) + 1;
      if (oldDays >= CFG.impact_window_max || S(old.after_to) >= w.after_to || n0(now) - ts(old.compared_at) < CFG.impact_refresh_days * DAY) return null;
    }
    return { event: e, windows: w };
  }).filter(Boolean);
  /**
   * before / after: Search Analytics rows with keys [page] over two windows of the same length. A page is compared only with at least
   * impact_min_impr impressions over both; it dropped / gained when the impressions moved by 20%+ AND a two-sample Poisson test on equal windows
   * passes at 95% (z = (a - b) / sqrt(a + b)); everything else is stable. indexRows: the site's rows after this run (state and cause per page).
   */
  const impactCompare = (before, after, site, indexRows) => {
    const m = new Map();
    const take = (rows, side) => { for (const r of (rows || [])) { if (!r || !Array.isArray(r.keys)) continue; const loc = norm(r.keys[0], site); if (!loc) continue; const k = key(loc);
      const e = m.get(k) || { url: loc, b: { c: 0, i: 0, p: 0 }, a: { c: 0, i: 0, p: 0 } }; e[side] = { c: n0(r.clicks), i: n0(r.impressions), p: n0(r.position) }; m.set(k, e); } };
    take(before, 'b'); take(after, 'a');
    const rowsBy = new Map((indexRows || []).map(r => [key(r.url), r]));
    const out = [];
    for (const e of m.values()) {
      const bi = e.b.i, ai = e.a.i; if (bi + ai < CFG.impact_min_impr) continue;
      const z = (ai - bi) / Math.sqrt(ai + bi); const rel = (ai - bi) / Math.max(bi, 1);
      const segment = (z <= -CFG.impact_z && rel <= -CFG.impact_rel) ? 'dropped' : (z >= CFG.impact_z && rel >= CFG.impact_rel) ? 'gained' : 'stable';
      const ir = rowsBy.get(key(e.url)) || {};
      // E16: a window with no impressions has no position ("no data"), never position 0
    out.push({ url: e.url, before_clicks: e.b.c, after_clicks: e.a.c, before_impr: bi, after_impr: ai, before_pos: bi > 0 ? +e.b.p.toFixed(1) : null, after_pos: ai > 0 ? +e.a.p.toFixed(1) : null,
        segment, state: S(ir.state), cause: S(ir.cause), _d: ai - bi });
    }
    const order = { dropped: 0, gained: 1, stable: 2 };
    out.sort((a, b) => order[a.segment] - order[b.segment] || (a.segment === 'gained' ? b._d - a._d : a._d - b._d) || S(a.url).localeCompare(S(b.url)));
    const cnt = (s) => out.filter(x => x.segment === s).length;
    return { pages: out.length, dropped: cnt('dropped'), stable: cnt('stable'), gained: cnt('gained'),
      pages_json: out.slice(0, CFG.impact_pages_max).map(({ _d, ...x }) => x) };
  };
  const impactNote = (ev, cmp, w) => !cmp.pages
    ? 'Not enough Search Console data on your pages to compare before and after ' + S(ev.title) + ' (each page needs ' + CFG.impact_min_impr + '+ impressions over the two periods).'
    : S(ev.title) + ': ' + cmp.dropped + ' page(s) lost visibility, ' + cmp.gained + ' gained and ' + cmp.stable + ' held, comparing ' + w.days + ' days before with ' + w.days
      + ' days after (pages with ' + CFG.impact_min_impr + '+ impressions; a change counts only when it is 20%+ and unlikely to be chance).'
      + (cmp.dropped ? ' Only the pages that lost visibility are worth a review.' : '');

  // ---- the stored row: exact columns, changed rows only ----
  const PAGE_COLS = ['site_id', 'domain', 'url', 'lane', 'sources', 'in_sitemap', 'sitemap_lastmod', 'first_seen_at', 'published_at', 'impressions_28d', 'clicks_28d',
    'last_impression_at', 'state', 'evidence', 'cause', 'action', 'verdict', 'coverage', 'indexing_state', 'robots_state', 'page_fetch_state', 'crawled_as',
    'google_canonical', 'user_canonical', 'last_crawl', 'referring_count', 'google_sitemaps', 'inspect_at', 'fetch_at', 'http_status', 'final_url', 'noindex',
    'page_canonical', 'words', 'title', 'indexed_since', 'dropped_at', 'checks', 'next_check_at', 'needs_person', 'link_from', 'merge_into', 'note', 'updated_at',
    'fix_seen_at', 'ask_google', 'fix_failed_at', 'ask_google_at', 'linked_by', 'asked_google_at', 'google_read_after_ask_at', 'improved_at', 'improved_to',
    'priority', 'escalated_at', 'escalate_why', 'type_override', 'robots_ok', 'link_depth', 'linked_n', 'indexnow_at'];   // wave 3 (DESIGN_WAVE3.md §2.1)
  // fix wave 1 (FIX_CONTRACT.md): our fetch saw the site fix (X7), and "ask Google to read it" (X8); fix wave 2: Google read the page after
  // that fix and still saw the cause (N3), and when the page was last newly marked (N6)
  const NUM = ['impressions_28d', 'clicks_28d', 'referring_count', 'google_sitemaps', 'http_status', 'words', 'checks', 'priority', 'link_depth', 'linked_n'];
  const BOOL = ['in_sitemap', 'needs_person', 'ask_google'];
  const colVal = (p, k) => NUM.includes(k) ? n0(p[k]) : BOOL.includes(k) ? (p[k] === true || p[k] === 'true') : S(p[k]);
  const rowOut = (p) => { const o = {}; for (const k of PAGE_COLS) o[k] = colVal(p, k); return o; };
  /** A fingerprint of a row's stored columns (all but updated_at), as written: two FNV-1a passes, so an unchanged row is never written again. */
  const rowSig = (r) => { const t = JSON.stringify(PAGE_COLS.filter(k => k !== 'updated_at').map(k => colVal(r || {}, k)));
    return (typeof PW !== 'undefined') ? PW.hash(t) + PW.hash(t.length + '|' + t) : String(t.length) + t.slice(0, 64); };
  /** prev: the stored row, or its slim copy carrying `sig` (merge); row: rowOut(). */
  const changed = (prev, row) => !prev || (prev.sig ? prev.sig !== rowSig(row) : PAGE_COLS.some(k => k !== 'updated_at' && colVal(prev, k) !== colVal(row, k)));

  // ---- the run: the site's figures, the client's report ----
  /**
   * CR17-C (build section 193, client report 2026-11-17 F6): "pages that should be in Google" - THE SHARED RULE with the app
   * (app/shared/src/indexing.ts inGooglePopulation): a page Google gave a reading of, not left out on purpose, not an address that is not a
   * page of its own (moved, gone, another page's copy), and not an address our newest read saw redirect to another page. A moved address
   * counts once, through the page it moved to.
   */
  const NOT_A_PAGE = ['redirect', 'redirect_error', 'not_found', 'canonical_elsewhere', 'alternate'];
  const inPopulation = (r) => ['indexed', 'not_indexed', 'excluded'].includes(S(r.state)) && S(r.action) !== 'leave_out' && !NOT_A_PAGE.includes(S(r.cause))
    && !(S(r.final_url) && !same(r.final_url, r.url));
  const summarize = (rows, run) => {
    const R = rows || []; const cnt = (f) => R.filter(f).length;
    const by_cause = {}, by_action = {};
    for (const r of R) { if (S(r.cause)) by_cause[r.cause] = (by_cause[r.cause] || 0) + 1; const a = S(r.action) || 'none'; by_action[a] = (by_action[a] || 0) + 1; }
    return { known: R.length, indexed: cnt(r => r.state === 'indexed'), not_indexed: cnt(r => r.state === 'not_indexed'), excluded: cnt(r => r.state === 'excluded'),
      unknown: cnt(r => r.state === 'unknown'), errors: cnt(r => r.state === 'error'), new_pages: cnt(r => r.lane === 'new'), new_indexed: cnt(r => r.lane === 'new' && r.state === 'indexed'),
      needs_person: cnt(r => r.needs_person === true), should_index: cnt(r => r.action !== 'leave_out'), by_cause, by_action,
      should_be: cnt(inPopulation), in_google: cnt(r => inPopulation(r) && r.state === 'indexed'),   // CR17-C (F6): the app's population
      backlog_left: n0((run || {}).backlog_left) };
  };
  const ACTION_LABEL = { fixed: 'Fixed on your site, waiting for Google', improved: 'Improved by you, waiting for Google', moved: 'Improved version published at another address', site_fix: 'Steps on your website', links: 'Help Google find these pages (internal links and sitemap)', quality: 'Pages Google read and left out',
    duplicate: 'Pages Google treats as copies', wait: 'New pages Google has not reached yet (normal)', leave_out: 'Left out on purpose or not needed (no action)', none: 'Not checked or not recognised' };
  const CAUSE_LABEL = { indexed_not_in_sitemap: 'In Google but missing from the sitemap', wait_new: 'New, not crawled yet', unknown_to_google: 'Unknown to Google',
    not_in_sitemap: 'Unknown to Google and missing from the sitemap', discovered_not_crawled: 'Found by Google, not crawled yet', crawled_not_indexed: 'Read by Google, not added',
    noindex: 'Marked noindex', noindex_intended: 'Marked noindex (intended)', robots_blocked: 'Blocked by robots.txt', robots_intended: 'Blocked by robots.txt (intended)',
    canonical_elsewhere: 'Sitemap lists a non-main address', alternate: 'Alternate address of another page', google_chose_other: 'Google chose another page as the main one',
    duplicate_no_canonical: 'Copy with no main version named', not_found: 'Not found (404 / 410)', soft_404: 'Looks empty to Google (soft 404)', server_error: 'Server error',
    access_denied: 'Login or access blocked', redirect: 'Redirects elsewhere', redirect_error: 'Redirect error', low_value: 'Listing / filter / account page', not_checked: 'Could not be checked', unclassified: 'Reason not recognised' };
  // the sentence for a group of pages of one cause: the per-page details (which address, which status) go on the page lines, not in the sentence
  const GROUP = { google_chose_other: 'Google treats these pages as copies of other addresses and shows those instead. Merge the copies, make each page clearly different, or (when the other address is the same page on your other host) redirect one host to the other.',
    duplicate_no_canonical: 'Google sees these pages as copies of other pages. Point each one to its main version with a canonical tag, or make it clearly different.',
    redirect: 'These addresses redirect. Your sitemap should list the final addresses instead.',
    redirect_error: 'Google could not follow the redirects on these addresses (a loop, a chain that is too long, or a redirect to a broken address). Fix each redirect so it goes straight to a working page.',
    server_error: 'Your server answered with an error when these pages were read. Check the server or the hosting.',
    access_denied: 'These pages ask for a login or turn visitors away, so Google cannot read them. Open them to everyone if you want them in Google.',
    noindex: 'These pages tell search engines not to index them. Remove the noindex if you want them in Google.',
    not_checked: 'We could not check these pages on the last try. We try again on the next run.', unclassified: 'Google gave a reason we do not recognise. Check these addresses in Search Console.' };
  const groupNote = (row, ctx) => GROUP[S(row.cause)] && !(S(row.cause) === 'redirect' && S(row.action) !== 'site_fix') ? GROUP[S(row.cause)]
    : (S(row.action) === 'wait' && (S(row.cause) === 'unknown_to_google' || S(row.cause) === 'discovered_not_crawled') && !S(row.fix_seen_at))
      ? 'Already linked from your website. Google has not visited these pages yet, which is common for a young website. What helps: links from other websites to your site, and asking Google to read your most important pages.'
    : (S(row.cause) === 'low_value' && typeOverride(row) === 'utility') ? 'You marked these pages as fine to leave out of Google.'
    : (S(row.cause) === 'low_value' && isUtilityRow(row)) ? 'Policy and utility pages do not need to be in Google.'
    : noteOf({ cause: row.cause, action: row.action, state: row.state }, ctx).replace(/ We have checked it [\s\S]*$/, '');
  const lineOf = (r) => '  - ' + r.url + (improveState(r) === 'moved' ? ' (improved version at ' + S(r.improved_to) + ')' : '') + (S(r.merge_into) ? ' (Google uses ' + r.merge_into + ')' : '') + (S(r.final_url) ? ' (redirects to ' + r.final_url + ')' : '')
    + (n0(r.http_status) >= 400 ? ' (answers ' + n0(r.http_status) + ')' : '') + (r.needs_person ? ' (needs a person: checked ' + CFG.person_after + ' times with no change)' : '');
  const reportMarkdown = (site, sum, run, o) => {
    const opts = o || {}; const L = [];
    const should = n0(sum.should_index);
    L.push('# Index coverage: ' + S(site.domain));
    L.push('');
    // E14: a website that could not be checked is said to be not checked - never "0 of 0", never a measured zero
    if (opts.failed) L.push('**We could not check this website today: ' + S(opts.why || 'not checked').replace(/[.:]+$/, '') + '.**' + (sum.known ? ' The figures below are from the last check.' : ' Nothing has been checked yet.'));
    // CR17-C (F6): the headline counts the pages that should be in Google (one population with the app); the known-pages figure stays as context
    const sb = sum.should_be != null ? n0(sum.should_be) : should; const ig = sum.in_google != null ? n0(sum.in_google) : sum.indexed;
    if (sum.known) L.push(sb ? 'Google has **' + ig + ' of the ' + sb + '** pages that should be in Google (' + sum.known + ' addresses known, old addresses that redirect and pages left out on purpose not counted).'
      : 'Google has **' + sum.indexed + ' of ' + sum.known + '** known pages in its index.');
    if (sum.unknown) L.push(sum.unknown + ' page(s) are not checked yet; at up to ' + n0(run.quota_cap) + ' checks a day that takes about ' + Math.max(1, Math.ceil(sum.unknown / Math.max(1, n0(run.quota_cap)))) + ' more day(s).');
    if (sum.errors) L.push(sum.errors + ' page(s) could not be checked on the last try; they are tried again, never counted as missing.');
    if (S(run.note) && !opts.failed) L.push(S(run.note));
    if (opts.freeze && opts.freeze.freeze) L.push('**' + opts.freeze.reason + '**');
    L.push('');
    // wave 3 (DESIGN_WAVE3.md §2.8): the to-do in one short block - only the lines that apply
    const td = opts.todo || null;
    if (td && !opts.failed) {
      const T = [];
      if (n0(td.waiting) || n0(td.escalated)) T.push('- Google has not visited ' + (n0(td.waiting) + n0(td.escalated)) + ' page(s) yet' + (n0(td.escalated) ? '; ' + n0(td.escalated) + ' of them in the 3 weeks or more we have watched them, so they need you (the likely reasons are listed with each page)' : '') + '.');
      if (n0(td.asked_waiting) || n0(td.read_after_ask_7d)) T.push(('- ' + (n0(td.asked_waiting) ? 'You asked Google about ' + n0(td.asked_waiting) + ' page(s) it has not read yet. ' : '') + (n0(td.read_after_ask_7d) ? 'Google read ' + n0(td.read_after_ask_7d) + ' page(s) in the last 7 days after you asked.' : '')).trim());
      if (n0(td.indexnow_sent)) T.push('- We told Bing and the other IndexNow search engines about ' + n0(td.indexnow_sent) + ' page(s) today.');
      if (td.sitemap_dates && td.sitemap_dates.usable === false) T.push('- Your sitemap does not give the date each page last changed: add it, so search engines know what is new.');
      const df = (td.do_first || []).slice(0, CFG.do_first);
      if (df.length) { T.push('- Do first:'); df.forEach((x, i) => T.push('  ' + (i + 1) + '. ' + S(x.url) + ': ' + S(x.why))); }
      if (T.length) { L.push('## Your to-do'); L.push(...T); L.push(''); }
    }
    for (const a of ['moved', 'site_fix', 'fixed', 'links', 'quality', 'improved', 'duplicate', 'wait', 'none', 'leave_out']) {
      // X7: a fix we saw on the site, waiting for Google to read it again, is its own group (not "new pages"); so is (2026-11-05) a page the
      // client improved that Google has not read since
      const waitsImp = (r) => r.action === 'wait' && improveState(r) === 'waiting';
      const moved = (r) => improveState(r) === 'moved';
      const rows = (opts.rows || []).filter(r => a === 'fixed' ? (r.action === 'wait' && S(r.fix_seen_at)) : a === 'improved' ? waitsImp(r) : a === 'moved' ? moved(r)
        : r.action === a && !(a === 'wait' && (S(r.fix_seen_at) || waitsImp(r))) && !(a === 'site_fix' && moved(r)) && (a !== 'none' || (S(r.cause) && r.state !== 'indexed')));
      if (!rows.length) continue;
      L.push('## ' + ACTION_LABEL[a] + ' (' + rows.length + ')');
      // wave 2: a canonical to another page from a page with its own title is a group of its own (another step than a non-main address in the sitemap)
      const gk = (r) => S(r.cause) + (r.own_title ? '#own' : '') + (typeOverride(r) === 'utility' ? '#mine' : '');   // wave 3: pages the client marked fine to leave out
      const causes = [...new Set(rows.map(gk))];
      for (const c0 of causes) {
        const cr = rows.filter(r => gk(r) === c0); const c = S(cr[0].cause);
        L.push('- **' + (cr[0].own_title ? 'Tells Google it is a copy of another page' : (CAUSE_LABEL[c] || c)) + '** (' + cr.length + '): ' + (a === 'fixed' ? 'Fixed on your site. Waiting for Google to read these pages again.' : a === 'improved' ? 'You published improved versions of these pages. Google has not read the new versions yet; we look again in the days after.' : a === 'moved' ? 'The improved version of each page went live at another address, while the old address still opens the old page, so the two compete. Redirect each old address to its improved version with a permanent (301) redirect, or put the improved text back on the old address and remove the new one.' : cr[0].own_title ? 'These pages name another page as their main version although they have their own titles, so Google shows that page instead. If they should be found on their own, point each canonical tag to the page itself and list them in your sitemap.' : groupNote(cr[0], { freeze: opts.freeze })));
        for (const r of cr.slice(0, 5)) L.push(lineOf(r));
        if (cr.length > 5) L.push('  - and ' + (cr.length - 5) + ' more');
      }
      L.push('');
    }
    if ((opts.dropped || []).length) { L.push('## Dropped out of Google (' + opts.dropped.length + ')'); for (const d of opts.dropped) L.push('- ' + d.url + ' (' + (CAUSE_LABEL[d.cause] || d.cause || 'reason not known yet') + ')'); L.push(''); }
    if ((opts.events || []).length) { L.push('## Google updates'); for (const e of opts.events) L.push('- ' + e.title + ': ' + (e.status === 'rolling_out' ? 'rolling out since ' + S(e.started_at).slice(0, 10) : e.status === 'complete' ? 'finished ' + S(e.ended_at).slice(0, 10) : 'seen ' + S(e.started_at).slice(0, 10))); L.push(''); }
    if (opts.impact && S(opts.impact.note)) { L.push('## What the last update did'); L.push(S(opts.impact.note)); L.push(''); }
    L.push(opts.submit_on
      ? 'We find which pages Google left out, why, and what to do. Google decides what it indexes. We only read your Search Console, except your sitemap: you switched on sitemap submission, which lets us submit your sitemap and nothing else. Nothing on your site is changed.'
      : 'We find which pages Google left out, why, and what to do. Google decides what it indexes; nothing here is submitted to Google or changed on your site.');
    return L.join('\n').replace(/[—–]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...');
  };

  // =================================================================================================================================
  // wave 2 (2026-10-30, docs/indexing-2026-10-29/DESIGN_WAVE2.md): the site's own links, utility pages, a canonical to another page with
  // its own title, "I asked Google" checked back, and the opt-in sitemap submission. Pure functions, like the rest of the kit.
  // =================================================================================================================================
  /**
   * §2.4: utility pages - ONE list for the engine and the app (the app mirrors IX.UTILITY). The FIRST path segment matched whole and without
   * case (`/privacy`, `/privacy.html`, `/legal/privacy`; never `/industries/legal`); `security` only as the whole path (/security). Job postings:
   * a page under /careers/ or /jobs/ with a further segment (the listing /careers itself is a normal page). Job postings are not utility
   * pages for the cause (a job page may well want to be found: it keeps its own cause and note) but are never offered to "ask Google" and
   * never suggested as a link source.
   */
  // Wave 2 review W3 (2026-10-30): the rule is the FIRST path segment only (`/privacy`, `/terms.html`, `/account/settings`), never a segment
  // deeper down (/industries/legal, /features/search, /solutions/accessibility, /blog/thanks are content pages); `dirs` = the directory page
  // and everything under it (/legal/*, /policies/*); `top_level_only` = only as the whole path (/security). The app mirrors exactly this:
  // isUtility(path) = g = the path's segments (decoded, lower case, .html / .htm / .php / .asp / .aspx dropped); g non-empty AND
  // ((g.length === 1 AND top_level_only has g[0]) OR dirs has g[0] OR segments has g[0]).
  const UTILITY = {
    rule: 'first_segment',
    segments: ['privacy', 'privacy-policy', 'cookies', 'cookie-policy', 'terms', 'terms-of-service', 'terms-and-conditions', 'legal', 'imprint', 'impressum',
      'disclaimer', 'accessibility', 'sitemap', 'login', 'signin', 'sign-in', 'register', 'signup', 'account', 'cart', 'checkout', 'search', 'thank-you', 'thanks'],
    dirs: ['legal', 'policies'],
    top_level_only: ['security'],
    job_dirs: ['careers', 'jobs'],
  };
  const segsOf = (u) => pathOf(u).split('/').filter(Boolean).map(x => { let y = x; try { y = decodeURIComponent(x); } catch (e) { y = x; } return y.toLowerCase().replace(/\.(?:html?|php|aspx?)$/, ''); });
  const isUtility = (u) => { const g = segsOf(u); if (!g.length) return false;
    if (g.length === 1 && UTILITY.top_level_only.includes(g[0])) return true;
    return UTILITY.dirs.includes(g[0]) || UTILITY.segments.includes(g[0]); };
  const isJobPosting = (u) => { const g = segsOf(u); return g.length >= 2 && UTILITY.job_dirs.includes(g[0]); };
  /**
   * wave 3 (DESIGN_WAVE3.md §2.4): the client's own word on a page (`type_override`, written by the APP only; the engine reads it and writes
   * back what it read, like asked_google_at). 'important' = never a utility page (its own cause, ranked, escalated, offered to "ask Google"
   * first); 'utility' = fine to leave out (a page Google does not have: low_value / leave_out, never escalated, never asked, never sent to
   * IndexNow; an indexed page stays indexed); '' (or anything else) = the rules decide.
   */
  const typeOverride = (r) => { const t = S(r && r.type_override).toLowerCase(); return t === 'important' || t === 'utility' ? t : ''; };
  const isUtilityRow = (r) => { const t = typeOverride(r); return t === 'important' ? false : t === 'utility' ? true : isUtility(r && r.url); };
  // Wave 2 review W12: careers, contact and about pages are never suggested as the page to add a link from (their topic is the company)
  const NOT_SOURCE = { dirs: ['careers', 'career', 'jobs', 'contact', 'contact-us', 'about', 'about-us'], prefixes: ['about-', 'contact-'] };
  const notSource = (u) => { const g = segsOf(u); return !!g.length && (NOT_SOURCE.dirs.includes(g[0]) || NOT_SOURCE.prefixes.some(p => g[0].indexOf(p) === 0)); };

  // ---- §2.1: the links of the home page and of parent pages ----
  const LINK_SKIP = /^(?:mailto|tel|javascript|data|sms|fax|ftp|whatsapp|skype|callto|intent|file):/i;
  const NOT_PAGE = /\.(?:webmanifest|pdf|docx?|xlsx?|pptx?|csv|odt|ods|rtf|epub|dmg|exe|apk|msi|iso)$/i;
  /** An <a href> value resolved against the page it is on (absolute, protocol-relative, root-relative, relative with ./ and ../, or "?q"). */
  const resolveHref = (raw, base) => {
    let s = S(raw).replace(/#[\s\S]*$/, ''); if (!s || LINK_SKIP.test(s) || !base) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^\/\//.test(s)) return 'https:' + s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return '';
    let q = ''; const qi = s.indexOf('?'); if (qi >= 0) { q = s.slice(qi); s = s.slice(0, qi); }
    let path = s === '' ? base.path : s[0] === '/' ? s : base.path.replace(/[^\/]*$/, '') + s;
    const parts = []; for (const seg of path.split('/')) { if (seg === '..') { if (parts.length > 1) parts.pop(); } else if (seg !== '.') parts.push(seg); }
    path = parts.join('/'); if (path[0] !== '/') path = '/' + path;
    return 'https://' + base.host + path + (q && q !== '?' ? q : '');
  };
  /** The same-site pages one page links to (plain HTML <a href>), on the canonical host, fragments dropped, files left out; bounded. */
  // Wave 2 review W14: the href of one <a> tag, '' when the link carries rel="nofollow" (a nofollow link is not a link Google follows to find
  // a page, so it never counts as "linked from your website")
  const attrOf = (attrs, name) => { const m = (' ' + attrs).match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i'));
    return m ? (m[1] != null ? m[1] : m[2] != null ? m[2] : (m[3] || '')) : null; };
  const followHref = (attrs) => { const rel = attrOf(attrs, 'rel'); if (rel != null && /(?:^|\s)nofollow(?:\s|$)/i.test(rel)) return null; return attrOf(attrs, 'href'); };
  const pageLinks = (html, pageUrl, site) => {
    const base = parseUrl(pageUrl); if (!base) return [];
    const out = []; const seen = new Set(); const h = S(html).slice(0, 600000);
    const rx = /<a\b([^>]*)>/gi; let m;
    while ((m = rx.exec(h)) && out.length < CFG.home_links_max) {
      const href = followHref(m[1]); if (href == null) continue;
      const raw = decodeXml(href);
      const abs = resolveHref(raw, base); if (!abs) continue;
      const n = norm(abs, site); if (!n || NOT_PAGE.test(pathOf(n))) continue;
      const k = key(n); if (!k || seen.has(k)) continue; seen.add(k); out.push(n);
    }
    return out;
  };
  /**
   * { key -> [source urls] } from the pages read (the home page, the parents): which pages link where. A link carrying a query also counts
   * for the page without it; a page is matched with its query only when the page itself has one (§2.1). A page is never its own source.
   */
  const linkIndex = (sources) => {
    const m = {}; let n = 0;
    for (const s of (sources || [])) { const su = S(s && s.url); const sk = key(su); if (!sk) continue;
      for (const l of (s.links || [])) {
        const ks = [key(l)]; const nq = S(l).replace(/\?[\s\S]*$/, ''); if (nq !== S(l)) ks.push(key(nq));
        for (const k of ks) {
          if (!k || k === sk) continue;
          let a = m[k]; if (!a) { if (n >= CFG.pages_max) continue; a = m[k] = []; n++; }
          if (a.length < 5 && !a.includes(su)) a.push(su);
        } } }
    return m;
  };
  const linkedOf = (url, index) => ((index || {})[key(url)] || []).filter(x => !same(x, url));
  /**
   * wave 3 (§2.1): { link_depth, linked_n } of a page from the sources that link to it (the home page, the parents read) and the keys the home
   * page links to (homeLinks). 1 = the home page links it, 2 = a page the home page links links it, 0 = deeper, not linked, or the home page
   * itself. linked_n = the pages read that link here (at most 5 kept per page by linkIndex).
   */
  const linkDepthOf = (url, sources, homeKeys, site) => {
    const lk = (sources || []).filter(Boolean); const hk = new Set(Array.isArray(homeKeys) ? homeKeys : homeKeys instanceof Set ? [...homeKeys] : []);
    const homeK = key('https://' + siteHost(site || {}) + '/');
    if (!depth(url)) return { link_depth: 0, linked_n: lk.length };
    const isHome = (u) => { const k = key(u); return !!k && k === homeK; };
    const d = (hk.has(key(url)) || lk.some(isHome)) ? 1 : lk.some(u => hk.has(key(u))) ? 2 : 0;
    return { link_depth: d, linked_n: lk.length };
  };
  /** The JSON list stored in linked_by ('' and 'unread' are no list). */
  const linkedList = (v) => { const s = S(v); if (!s || s === 'unread' || s[0] !== '[') return []; try { const a = JSON.parse(s); return Array.isArray(a) ? a.filter(x => typeof x === 'string' && x) : []; } catch (e) { return []; } };
  const parentOf = (u) => { const p = parseUrl(u); if (!p) return ''; const g = p.path.split('/').filter(Boolean); return g.length < 2 ? '' : 'https://' + p.host + '/' + g.slice(0, -1).join('/'); };
  /**
   * §2.1: the parent pages to read this run (/a/b -> /a): for each page not in Google (or not checked yet) whose parent is a page we know,
   * that parent; never the home page (read already), never through a utility page; the parents with the most such children first, at most
   * parents_max. known: [{ url, state }] - the stored rows first, then the sitemap's and the home page's addresses.
   */
  /** What parentPlan is given: the stored rows (with their state), then the sitemap's and the home page's addresses (not checked yet). */
  const parentKnown = (stored, st) => (stored || []).filter(r => r && S(r.url)).map(r => ({ url: r.url, state: S(r.state) }))
    .concat(((st || {}).urls || []).map(u => ({ url: u && u.loc, state: '' }))).concat(((st || {}).home_link_urls || []).map(u => ({ url: u, state: '' })));
  const parentPlan = (known, site, all) => {
    const byKey = new Map(); for (const p of (known || [])) { const k = key(p && p.url); if (k && !byKey.has(k)) byKey.set(k, p); }
    const cnt = new Map();
    for (const p of byKey.values()) {
      if (S(p.state) === 'indexed' || isUtility(p.url)) continue;
      const par = parentOf(p.url); if (!par) continue;
      const pk = key(par); if (!byKey.has(pk)) continue;
      cnt.set(pk, (cnt.get(pk) || 0) + 1);
    }
    return [...cnt.entries()].map(([k, n]) => ({ url: safe(byKey.get(k).url, site), children: n })).filter(x => x.url)
      .sort((a, b) => b.children - a.children || depth(a.url) - depth(b.url) || a.url.localeCompare(b.url)).slice(0, all ? CFG.pages_max : CFG.parents_max);
  };
  /**
   * Wave 2 review W11: the pages we suggested as link sources (stored `links` rows' link_from), read in what is left of the parents budget
   * (parents first), so a link the client adds where we asked is seen and the page moves to `wait`. Own domain only, never a page already
   * planned, at most `room`. -> [{ url }]
   */
  const sourcePlan = (stored, site, taken, room) => {
    const have = new Set((taken || []).map(u => key(u)).filter(Boolean)); const out = [];
    for (const r of (stored || [])) {
      if (out.length >= room) break;
      if (!r || S(r.action) !== 'links' || S(r.state) === 'indexed' || S(r.link_from)[0] !== '[') continue;
      let a = []; try { a = JSON.parse(S(r.link_from)); } catch (e) { a = []; }
      for (const x of (Array.isArray(a) ? a : [])) {
        if (out.length >= room) break;
        const u = safe(S(x && typeof x === 'object' ? x.url : x), site); const k = key(u); if (!u || !k || have.has(k)) continue;
        have.add(k); out.push({ url: u });
      }
    }
    return out;
  };
  /** The page's own <title>, entities decoded. */
  const titleOf = (html) => { const m = S(html).slice(0, 300000).match(/<title[^>]*>([\s\S]*?)<\/title>/i); return m ? decodeEnt(m[1]).replace(/\s+/g, ' ').trim().slice(0, 300) : ''; };
  const decodeEnt = (t) => S(t).replace(/&#(\d+);/g, (x, d) => { const n = Number(d); return n > 0 && n < 0x110000 ? String.fromCharCode(n) : ' '; })
    .replace(/&#x([0-9a-f]+);/gi, (x, h) => { const n = parseInt(h, 16); return n > 0 && n < 0x110000 ? String.fromCharCode(n) : ' '; })
    .replace(/&amp;/gi, '&').replace(/&apos;/gi, "'").replace(/&quot;/gi, '"').replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
  /** A title without the site's name ("Banking & Financial Services Technology | Devaicon" -> "banking financial services technology"). */
  const titleCore = (t, site) => {
    const brand = bare(S((site || {}).domain)).split('.')[0].replace(/[^a-z0-9]/g, '');
    const parts = decodeEnt(t).split(/\s+[|\-–—·:•»]\s+/).map(x => x.trim()).filter(Boolean);
    const flat = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
    const keep = brand ? parts.filter(x => flat(x) !== brand && flat(x) !== brand + 'com') : parts;
    return (keep.length ? keep : parts).join(' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  };
  /**
   * §2.2: does this page name ANOTHER page of the website as its canonical while having a title of its own? true = a page in its own right
   * that tells Google it is a copy; false = the same title (a real duplicate, pagination, a tracking variant); null = cannot tell (no canonical
   * to another page of the site, or a title we do not know). The canonical Google read (user_canonical) is the one Google acts on; our own
   * read's canonical is used when Google has none. titles: Map(key -> title) of the website's pages (rows, our reads, the parents read).
   */
  const canonicalOwn = (row, titles, site) => {
    const st = site || { domain: row.domain };
    const g = S(row.user_canonical); const mine = S(row.page_canonical);
    const target = g && own(g, st) && !same(g, row.url) ? g : (mine && own(mine, st) && !same(mine, row.url) ? mine : '');
    if (!target) return null;
    // Wave 2 review W4: an address with a query string (a filter / facet / tracking variant) and a page whose canonical names the same path
    // (another host, another query) are variants of their target, whatever their title says: never "a page in its own right"
    if (queryOf(row.url)) return false;
    if (pathOf(target).replace(/\/+$/, '').toLowerCase() === pathOf(row.url).replace(/\/+$/, '').toLowerCase()) return false;
    const a = titleCore(row.title, st); const b = titleCore((titles && typeof titles.get === 'function' ? titles.get(key(target)) : (titles || {})[key(target)]) || '', st);
    if (!a || !b) return null;
    return a !== b;
  };
  const UNSEEN = ['unknown_to_google', 'discovered_not_crawled'];
  // §2.2: what a utility page keeps of its own cause: real faults of the address and causes that are already "nothing to do"
  const UTILITY_KEEP = ['not_found', 'soft_404', 'server_error', 'redirect', 'redirect_error', 'robots_intended', 'noindex_intended', 'low_value', 'alternate'];
  /**
   * §2.2: the cause and action of one page Google does not have, after what the website's own links, its title and the utility list say.
   * row: { url, domain, cause, action, state, title, page_canonical, user_canonical, in_sitemap, linked_by, fix_seen_at }; c: { titles, site,
   * prev (the stored row's slim copy) } -> { cause, action, state, own_title, changed }. Indexed, never-checked and not-checked rows pass.
   *  1. a canonical to another page of the site from a page with its own title -> canonical_elsewhere / site_fix (in the sitemap or not)
   *  2. a utility page -> low_value / leave_out (never quality, never ask_google)
   *  3. unknown to Google / found but not crawled AND already linked from the site -> action wait (no link suggestions); no link found ->
   *     links; the home page unread today -> what was stored (nothing is concluded)
   */
  const refine = (row, c) => {
    const x = c || {}; let cause = S(row.cause), action = S(row.action); let own_title = false;
    const pass = { cause, action, state: S(row.state) || stateOf(cause), own_title: false, changed: false };
    if (!cause || stateOf(cause) === 'indexed' || cause === 'not_checked' || S(row.state) === 'unknown' || S(row.state) === 'indexed') return pass;
    if (cause === 'alternate' || cause === 'canonical_elsewhere') { if (canonicalOwn(row, x.titles, x.site) === true) { cause = 'canonical_elsewhere'; action = 'site_fix'; own_title = true; } }
    // wave 3 (§2.4): the client marked it fine to leave out -> left out whatever Google's reason; marked important -> never a utility page
    if (typeOverride(row) === 'utility') { cause = 'low_value'; action = 'leave_out'; own_title = false; }
    else if (isUtilityRow(row) && !UTILITY_KEEP.includes(cause)) { cause = 'low_value'; action = 'leave_out'; own_title = false; }
    if (UNSEEN.includes(cause) && (action === 'links' || action === 'wait') && !S(row.fix_seen_at)) {
      const lb = S(row.linked_by);
      // 'unread': the home page, or (W5) this page's parent, could not be read today - the stored action stands (a cause that moved between
      // "unknown" and "found, not crawled" keeps it too)
      if (lb === 'unread') { const p = x.prev; if (p && UNSEEN.includes(S(p.cause)) && (S(p.action) === 'wait' || S(p.action) === 'links')) action = S(p.action); }
      else action = linkedList(lb).length ? 'wait' : 'links';
    }
    return { cause, action, state: stateOf(cause), own_title, changed: cause !== S(row.cause) || action !== S(row.action) };
  };
  /**
   * §2.3: where a page stands after the client said "I asked Google" (asked_google_at, written by the app). -> { state, asked, read, ... }:
   * 'none' (no ask), 'read' (Google's crawl after the ask: google_read_after_ask_at), 'waiting' (fewer than ask_wait_note_days since the ask),
   * 'quiet' (ask_wait_note_days and more with no new crawl, until the page can be offered again), 'expired' (offered again).
   */
  const askState = (row, now) => {
    const r = row || {}; const asked = ts(r.asked_google_at); const nw = n0(now) || Date.now();
    if (!asked) return { state: 'none', asked: 0 };
    const read = ts(r.google_read_after_ask_at);
    if (read && read >= asked) return { state: 'read', asked, read, days_since_read: (nw - read) / DAY };
    const age = (nw - asked) / DAY;
    return { state: age < CFG.ask_wait_note_days ? 'waiting' : age < CFG.ask_reoffer_days ? 'quiet' : 'expired', asked, age };
  };
  /** §2.3: Google's crawl after the client's ask, from the page's reading (last_crawl after asked_google_at); '' while none. */
  const readAfterAsk = (row) => { const a = ts(row && row.asked_google_at); const c = ts(row && row.last_crawl); const was = ts(row && row.google_read_after_ask_at);
    if (was && was >= a) return S(row.google_read_after_ask_at); return a && c > a ? new Date(c).toISOString() : (was ? S(row.google_read_after_ask_at) : ''); };
  // §2.3: the value classes of "ask Google to read it" - 1 a service / product / capability / solution / industry page linked from the home page,
  // 2 an article (under /insights/, /blog/, /news/, /guides/ ..., or a dated path), 3 any other content page
  const SERVICE_RX = /(?:^|[\s\/_-])(?:services?|products?|capabilit(?:y|ies)|solutions?|industr(?:y|ies)|whatwedo|what-we-do|offerings?|platforms?|features?)(?=$|[\s\/_-])/i;
  const ARTICLE_RX = /^\/(?:[^\/]+\/)?(?:insights?|blog|blogs|news|guides?|articles?|posts?|stories)\/[^\/]+/i;
  const DATED_RX = /\/(?:19|20)\d{2}\/\d{1,2}\/(?:\d{1,2}\/)?[^\/]+/;
  // wave 3 (§2.6 / §2.7): 0 = the client marked it important (first), 4 = a job posting (last: eligible, after every other content page)
  const askValue = (r, home) => {
    const p = pathOf(r.url);
    if (typeOverride(r) === 'important') return 0;
    if (isJobPosting(r.url)) return 4;
    if (home && home.has(key(r.url)) && (SERVICE_RX.test(p) || SERVICE_RX.test(' ' + titleCore(r.title, { domain: r.domain }) + ' '))) return 1;
    if (ARTICLE_RX.test(p) || DATED_RX.test(p)) return 2;
    return 3;
  };

  // ---- §2.5: the opt-in sitemap submission ----
  const FULL_ACCESS = ['siteOwner', 'siteFullUser'];
  /** The fingerprint of the whole sitemap tree (the addresses it lists), '' when the tree was not read completely. */
  const treeFp = (urls, complete) => {
    if (!complete) return '';
    const t = (urls || []).map(u => key(u.loc || u)).filter(Boolean).sort().join('\n');
    return ((typeof PW !== 'undefined') ? PW.hash(t) + PW.hash(t.length + '|' + t) : String(t.length)) + ':' + (urls || []).length;
  };
  const listedAs = (gsc, url) => (gsc || []).find(e => e && S(e.path) && same(e.path, url)) || null;
  /**
   * Wave 2 review W2: Search Console's sitemaps.list answer -> [{ path, errors, warnings, pending, last_downloaded, last_submitted }] when it
   * was READ, null when it was not. Read = an object with a `sitemap` array, or `{}` from a 200 whose body is JSON (Google leaves an empty list
   * out: the property has no sitemap). A full response (statusCode) is required for `{}`: an empty 502 also comes out of n8n as `{}`; an HTML
   * error page comes out as { data: '<html...' }; an error item, any non-200, an empty or non-JSON body is "not read" - never "no sitemap".
   */
  const sitemapsListOf = (ans) => {
    const a = ans && typeof ans === 'object' && !Array.isArray(ans) ? ans : null; if (!a || a.error) return null;
    const list = (b) => Array.isArray(b.sitemap) ? b.sitemap.filter(x => x && typeof x === 'object' && S(x.path)).map(x => ({ path: S(x.path), errors: n0(x.errors), warnings: n0(x.warnings),
      pending: x.isPending === true || x.isPending === 'true', last_downloaded: S(x.lastDownloaded), last_submitted: S(x.lastSubmitted) })) : null;
    if (a.statusCode === undefined) return list(a);   // a plain body (no status code): only a real list is a reading
    if (n0(a.statusCode) !== 200) return null;
    let b = a.body !== undefined ? a.body : a.data;
    if (typeof b === 'string') { const t = b.trim(); if (t[0] !== '{') return null; try { b = JSON.parse(t); } catch (e) { return null; } }
    if (!b || typeof b !== 'object' || Array.isArray(b) || b.error) return null;
    if (b.sitemap !== undefined) return list(b);
    return Object.keys(b).length === 0 ? [] : null;
  };
  /**
   * Which of the website's sitemaps to submit today. Writes to the client's Search Console only when EVERY gate passes: the client's switch
   * (index_sitemap_submit), the build's kill switch (SEO_SITEMAP_SUBMIT), Google reporting FULL access (siteOwner / siteFullUser), no 403 on an
   * earlier submission at the same access level (submit_denied_days), Search Console's list read today, and the property (and the website's
   * own domain, when `site` is given) covering the address. The sitemap is the one robots.txt names, else /sitemap.xml - and only one we read
   * as a real sitemap today. When (`due`): (a) Search Console does not list it; (b) it is listed with errors and its addresses changed since
   * our last submission; (c) its addresses changed since Search Console's lastSubmitted. Never an unchanged resubmit, at most one attempt per
   * sitemap per 7 days (whatever the answer), at most submit_max a run. A change is known only between two complete reads (the first reading
   * is a baseline). Also -> `picks` (every sitemap considered: { url, path, due, block }) and the outlook (`will_submit`, `blocked`, W1).
   * `permission_full` is Google's raw fact (siteOwner / siteFullUser), a 403 does not change it (W7: the hold is `blocked: 'refused'`).
   * o: { on, kill_off, permission, property, site, ok: [{url, from}], gsc: [{path, errors, last_submitted, last_downloaded}] | null, complete,
   *      urls, prev: { submissions, tree_fp, submit_denied }, now }
   */
  const submitPlan = (o) => {
    const x = o || {}; const now = n0(x.now); const nowIso = new Date(now).toISOString(); const prev = x.prev || {};
    const fp = treeFp(x.urls, x.complete === true);
    const pf = prev.tree_fp && typeof prev.tree_fp === 'object' ? prev.tree_fp : {};
    const tree_fp = fp ? (!S(pf.fp) ? { fp, changed_at: '' } : S(pf.fp) !== fp ? { fp, changed_at: nowIso } : { fp, changed_at: S(pf.changed_at) }) : { fp: S(pf.fp), changed_at: S(pf.changed_at) };
    // the submissions carried from the last run, checked back against today's sitemaps.list (lastSubmitted / lastDownloaded after ours);
    // W13: an attempt recorded before its PUT ('pending': the run stopped before it recorded the answer) is confirmed the same way
    const slack = 5 * 60e3;
    const submissions = (Array.isArray(prev.submissions) ? prev.submissions : []).filter(e => e && S(e.path) && S(e.at)).slice(0, CFG.submissions_keep).map(e => {
      const y = { ...e }; const l = Array.isArray(x.gsc) ? listedAs(x.gsc, e.path) : null;
      if (l && /^(submitted|confirmed|pending)$/.test(S(y.status))) {
        if (ts(l.last_submitted) && ts(l.last_submitted) >= ts(y.at) - slack) { y.status = 'confirmed'; y.confirmed_at = S(l.last_submitted); }
        if (ts(l.last_downloaded) && ts(l.last_downloaded) >= ts(y.at) - slack && S(y.status) === 'confirmed') { y.status = 'read'; y.read_at = S(l.last_downloaded); }
      }
      return y; });
    const perm = S(x.permission);
    const den = prev.submit_denied && typeof prev.submit_denied === 'object' ? prev.submit_denied : null;
    const denied = !!(den && S(den.level) === perm && ts(den.at) && now - ts(den.at) < CFG.submit_denied_days * DAY);
    const permission_full = FULL_ACCESS.includes(perm);
    const gate = !x.on ? 'off' : x.kill_off ? 'kill_switch' : !perm ? 'not_checked' : !FULL_ACCESS.includes(perm) ? 'not_full_access' : denied ? 'denied_before'
      : !Array.isArray(x.gsc) ? 'list_not_read' : 'ok';
    const out = { gate, on: !!x.on, kill_off: !!x.kill_off, permission: perm, permission_full, submit_denied: denied ? den : null, tree_fp, submissions, submit: [], skipped: [], picks: [], no_sitemap: false };
    const done = () => Object.assign(out, submitOutlook(out, out.submissions, now));
    if (gate !== 'ok') return done();
    const ok = (x.ok || []).filter(e => e && S(e.url));
    const robots = ok.filter(e => e.from === 'robots'); const pick0 = robots.length ? robots : ok.filter(e => e.from === 'default');
    const seen = new Set(); const pick = pick0.filter(e => { const k = key(e.url); if (!k || seen.has(k)) return false; seen.add(k); return true; });
    if (!pick.length) { out.no_sitemap = true; out.skipped.push({ url: '', why: 'no sitemap read today (robots.txt names none and /sitemap.xml is not a sitemap)' }); return done(); }
    const changedAt = ts(tree_fp.changed_at);
    for (const e of pick) {
      if (!inProperty(e.url, x.property) || (x.site && !safe(e.url, x.site))) { out.picks.push({ url: e.url, path: e.url, due: '', block: 'outside_property' }); out.skipped.push({ url: e.url, why: 'outside the Search Console property' }); continue; }
      const l = listedAs(x.gsc, e.url);
      const path = l ? S(l.path) : e.url;   // a listed sitemap is resubmitted under the address Search Console has it
      const ours = submissions.filter(s => same(s.path, e.url)).sort((a, b) => S(b.at).localeCompare(S(a.at)))[0] || null;
      let due = '', block = '';
      if (!l) due = 'not_listed';
      else {
        const since = ours ? ts(ours.at) : ts(l.last_submitted);
        if (changedAt && n0(l.errors) > 0 && changedAt > since) due = 'errors_changed';
        else if (changedAt && changedAt > ts(l.last_submitted)) due = 'changed';
        else block = n0(l.errors) > 0 ? 'unchanged' : '';   // listed with errors, nothing changed: a resubmit would do nothing
      }
      out.picks.push({ url: e.url, path, due, block });
      if (ours && now - ts(ours.at) < CFG.submit_space_days * DAY) { out.skipped.push({ url: e.url, why: 'submitted on ' + S(ours.at).slice(0, 10) }); continue; }
      if (!due) { out.skipped.push({ url: path, why: 'unchanged' }); continue; }
      if (out.submit.length >= CFG.submit_max) { out.skipped.push({ url: e.url, why: 'more than ' + CFG.submit_max + ' sitemaps' }); continue; }
      out.submit.push({ url: path, reason: due });
    }
    return done();
  };
  /**
   * Wave 2 review W1 (the contract the app reads in sitemaps_json.submit): would the engine submit on its NEXT run if nothing changes?
   * -> { will_submit, blocked }. blocked is '' when will_submit, or when nothing is due (and when today's gate could not be read: Google's
   * access or its list; `gate` says which); else: 'switch_off' | 'not_full_access' | 'paused' (the kill switch) | 'refused' (Google answered
   * 403, held 28 days at that level, or another 4xx in the last 7 days) | 'no_sitemap' (none read today) | 'outside_property' | 'unchanged'
   * (listed with errors, its addresses unchanged) | 'too_soon' (an attempt in the last 7 days) | 'not_set_up' (our write credential is
   * missing). `submissions` = the history after today's attempts (Index Run Rows) or before them (Index Inventory).
   */
  const GATE_BLOCK = { off: 'switch_off', kill_switch: 'paused', not_full_access: 'not_full_access', denied_before: 'refused', not_checked: '', list_not_read: '' };
  const BLOCK_ORDER = ['not_set_up', 'refused', 'too_soon', 'outside_property', 'unchanged'];
  const submitOutlook = (plan, submissions, now) => {
    const p = plan || {};
    if (p.gate !== 'ok') return { will_submit: false, blocked: Object.prototype.hasOwnProperty.call(GATE_BLOCK, S(p.gate)) ? GATE_BLOCK[S(p.gate)] : '' };
    if (p.no_sitemap) return { will_submit: false, blocked: 'no_sitemap' };
    const subs = (Array.isArray(submissions) ? submissions : (p.submissions || [])).filter(e => e && S(e.path) && S(e.at));
    const found = new Set(); let will = 0;
    for (const k of (p.picks || [])) {
      if (S(k.block) === 'outside_property') { found.add('outside_property'); continue; }
      if (!S(k.due)) { if (S(k.block)) found.add(S(k.block)); continue; }
      const last = subs.filter(s => same(s.path, k.url) || same(s.path, k.path)).sort((a, b) => S(b.at).localeCompare(S(a.at)))[0] || null;
      if (last && n0(now) - ts(last.at) < CFG.submit_space_days * DAY) found.add(/^(denied|refused)$/.test(S(last.status)) ? 'refused' : S(last.status) === 'not_set_up' ? 'not_set_up' : 'too_soon');
      else will++;
    }
    if (will) return { will_submit: true, blocked: '' };
    return { will_submit: false, blocked: BLOCK_ORDER.find(b => found.has(b)) || '' };
  };
  /**
   * The PUTs of one website's plan (Sitemap Submit Requests sends them; Index Reservation records them as 'pending' BEFORE they are sent,
   * W13): every gate checked again, own domain only, inside the property. v: the Index Inventory item. -> [{ site_id, path, reason }]
   */
  const submitRequests = (v, killOff) => {
    const out = []; if (killOff || !v) return out;
    const p = v.submit || {}; const s = v.site || {};
    if (p.gate !== 'ok' || !p.on || p.kill_off || !p.permission_full || !FULL_ACCESS.includes(S(s.gsc_permission))) return out;
    for (const q of (p.submit || []).slice(0, CFG.submit_max)) {
      const path = safe(q.url, s); if (!path || !inProperty(path, s.gsc_property)) continue;
      out.push({ site_id: S(v.site_id), path: S(q.url), reason: S(q.reason) });
    }
    return out;
  };
  /** W13: the attempts about to be made, as the reservation records them (status 'pending'), newest first, before the carried history. */
  const submitPending = (v, killOff, now) => {
    const nowIso = new Date(n0(now) || Date.now()).toISOString(); const p = (v && v.submit) || {};
    return submitRequests(v, killOff).map(q => ({ path: q.path, at: nowIso, status: 'pending', reason: q.reason, http_status: 0, fp: S((p.tree_fp || {}).fp) }))
      .concat(p.submissions || []).slice(0, CFG.submissions_keep);
  };
  /**
   * The submissions after today's answers: asked[i] ({ path, reason }: what Sitemap Submit Requests sent) was answered with answers[i] (full
   * responses). 2xx = submitted; 403 = denied (no new attempt before submit_denied_days at that access level); another 4xx = refused; an
   * n8n error naming the credential (status 0: our write credential is missing, W8) = not_set_up (nothing reached Google); anything else =
   * failed. -> { submissions (newest first, at most submissions_keep), submit_denied, permission_full (Google's raw fact), today: [...] }
   */
  const submitResults = (plan, asked, answers, now) => {
    const p = plan || {}; const nowIso = new Date(n0(now) || Date.now()).toISOString();
    const today = (asked || []).map((q0, i) => { const q = { url: S(q0.path || q0.url), reason: S(q0.reason) }; const r = (answers || [])[i] || {};
      const st = n0(r.statusCode ?? r.status ?? (r.error && typeof r.error === 'object' ? (r.error.httpCode || r.error.code) : 0));
      const err = r.error ? (typeof r.error === 'string' ? r.error : S(r.error.message || r.error.description || JSON.stringify(r.error))) : '';
      const status = st >= 200 && st < 300 ? 'submitted' : st === 403 ? 'denied' : st >= 400 && st < 500 ? 'refused' : (!st && /credential/i.test(err)) ? 'not_set_up' : 'failed';
      return { path: S(q.url), at: nowIso, status, reason: S(q.reason), http_status: st, fp: S((p.tree_fp || {}).fp) }; });
    const deniedNow = today.some(t => t.status === 'denied');
    const submit_denied = deniedNow ? { at: nowIso, level: S(p.permission) } : (p.submit_denied || null);
    return { today, submissions: today.concat(p.submissions || []).slice(0, CFG.submissions_keep), submit_denied, permission_full: !!p.permission_full };
  };

  // =================================================================================================================================
  // wave 3 (2026-11-12, docs/indexing-2026-10-29/DESIGN_WAVE3.md): a to-do for every page Google left out - the escalation after 3 weeks,
  // the priority, the sitemap's dates, IndexNow. Pure functions, like the rest of the kit.
  // =================================================================================================================================
  /** §2.5: the dates a sitemap gives: { urls, with_lastmod, distinct } (distinct = different YYYY-MM-DD days among the lastmods). */
  const sitemapDates = (urls) => {
    const L = Array.isArray(urls) ? urls : []; const days = new Set(); let w = 0;
    for (const u of L) { const m = S(u && u.lastmod).match(/^(\d{4}-\d{2}-\d{2})/); if (m && Number.isFinite(Date.parse(m[1]))) { w++; days.add(m[1]); } }
    return { urls: L.length, with_lastmod: w, distinct: days.size };
  };
  /** §2.5: false = "no usable dates": at least 5 URLs AND (fewer than half carry a lastmod, OR 10+ URLs that all carry one single date). */
  const datesUsable = (d) => { const x = d || {}; const u = n0(x.urls);
    if (u < CFG.dates_min_urls) return true;
    return !(n0(x.with_lastmod) < CFG.dates_share * u || (u >= CFG.dates_flat_urls && n0(x.distinct) <= 1)); };
  /**
   * §2.2: is this page escalated, and why. A page Google never crawled (last_crawl empty), not indexed, unknown to Google or found and not
   * crawled, with nothing on the client's site left to do but wait or link it (action wait / links), watched for escalate_days since it was
   * published (our page) or first seen. -> { on, why: [codes in the contract's order] }. c: { now, dates_usable, freeze }.
   */
  const ESC_WHY = ['not_asked', 'asked_no_visit', 'weak_links', 'short_page', 'not_in_sitemap', 'sitemap_no_dates'];
  const escalation = (row, c) => {
    const r = row || {}; const x = c || {}; const now = n0(x.now);
    const off = { on: false, why: [] };
    if (S(r.state) !== 'not_indexed' || !UNSEEN.includes(S(r.cause)) || !['wait', 'links'].includes(S(r.action)) || S(r.last_crawl)) return off;
    if (typeOverride(r) === 'utility') return off;
    const anchor = ts(r.published_at) || ts(r.first_seen_at); if (!anchor || now - anchor < CFG.escalate_days * DAY) return off;
    const why = []; const ak = ts(r.asked_google_at);
    if (!ak || now - ak > CFG.ask_reoffer_days * DAY) why.push('not_asked');
    if (ak && now - ak >= CFG.ask_wait_note_days * DAY) why.push('asked_no_visit');
    if (r._links_known !== false && n0(r.link_depth) !== 1) why.push('weak_links');   // review M1: a page the home page links is not weakly linked
    const w = n0(r.words); if (w > 0 && w < CFG.short_words && !isJobPosting(r.url)) why.push('short_page');
    if (!yes(r.in_sitemap)) why.push('not_in_sitemap');
    if (x.dates_usable === false) why.push('sitemap_no_dates');
    return { on: true, why };
  };
  const escalationNote = (row, c) => {
    const r = row || {}; const x = c || {}; const frz = !!(x.freeze && x.freeze.freeze);
    const first = S(r.escalate_why).split(',').map(S).filter(Boolean)[0] || '';
    const n = n0(r.linked_n), dp = n0(r.link_depth);
    const step = first === 'not_asked' ? (yes(r.ask_google) ? 'Ask Google to read it in Search Console (it is on your list today).' : 'Ask Google to read it in Search Console (it comes onto your daily list as the pages before it are done).')
      : first === 'asked_no_visit' ? (dp === 1 ? 'Google did not come even after you asked, so it does not see the page as important yet. Your home page already links here: link it from related pages too, and get a link from another website.'
        : 'Google did not come even after you asked, so it does not see the page as important yet: link it from your home page or main menu, and get a link from another website.')
      : first === 'weak_links' ? (dp === 1 ? 'Only your home page links here: also link it from related pages.'
        : n === 0 ? 'No page of your website links here that we could find: link it from your home page or main menu.'
        : 'Only ' + n + (n === 1 ? ' page links' : ' pages link') + ' here and your home page does not: link it from your home page or main menu.')   // TR28 L2: never "page(s)"
      : first === 'short_page' ? 'The page is short (' + n0(r.words) + ' words): add what a buyer needs to know' + (frz ? ' after Google\'s current update finishes.' : '.')
      : first === 'not_in_sitemap' ? 'Add it to your sitemap.'
      : first === 'sitemap_no_dates' ? 'Add the date each page last changed to your sitemap.'
      : 'Keep it linked from your important pages and in your sitemap.';
    return 'Google has not visited this page in the 3 weeks we have watched it. ' + step;
  };
  /** §2.7: the order of the work: 1 a fix we saw / an improvement waiting for Google, then the ask value tier, impressions, depth, url. */
  const priorityTier = (r) => (S(r.fix_seen_at) || improveState(r) === 'waiting') ? 0 : 1;
  const priorityRank = (rows, o) => {
    const opts = o || {}; const home = opts.home_keys || new Set(); const R = rows || [];
    const ranked = R.filter(r => S(r.state) !== 'indexed' && !['leave_out', 'none', ''].includes(S(r.action)) && !isUtilityRow(r))
      .map(r => ({ r, t: priorityTier(r), v: askValue(r, home) }))
      .sort((a, b) => a.t - b.t || a.v - b.v || n0(b.r.impressions_28d) - n0(a.r.impressions_28d) || depth(a.r.url) - depth(b.r.url) || S(a.r.url).localeCompare(S(b.r.url)));
    const at = new Map(); ranked.forEach((x, i) => at.set(x.r, i + 1));
    for (const r of R) r.priority = at.get(r) || 0;
    return ranked.length;
  };
  /** §2.8: one plain reason a page is on the "do first" list. */
  const doFirstWhy = (r, c) => {
    if (S(r.fix_seen_at)) return 'Fixed on your site: waiting for Google to read it again.';
    if (improveState(r) === 'waiting') return 'Improved by you: waiting for Google to read it again.';
    if (S(r.escalated_at)) return escalationNote(r, c).replace(/^Google has not visited this page in the 3 weeks we have watched it\. /, '');
    if (yes(r.ask_google)) return 'Ask Google to read it in Search Console.';
    const a = S(r.action);
    return a === 'site_fix' ? 'A step on your website.' : a === 'links' ? 'Link to it from your other pages.' : a === 'quality' ? 'Improve the page.'
      : a === 'duplicate' ? 'Merge it with the page Google prefers, or make it clearly different.' : 'Waiting for Google to visit it.';
  };
  const doFirst = (rows, c) => (rows || []).filter(r => n0(r.priority) > 0).sort((a, b) => n0(a.priority) - n0(b.priority)).slice(0, CFG.do_first)
    .map(r => ({ url: S(r.url), why: doFirstWhy(r, c) }));
  /**
   * §2.3: the pages to tell IndexNow about (Bing, Yandex, Seznam, Naver, Yep: never Google). o: { now, host (the site's host: IndexNow takes
   * one host a POST), ai_sent: Map(key -> ISO of AI Growth's last submission) }. A page qualifies when it opens (200 in our read, or not
   * read and indexed / in the sitemap), is not left out / noindex / a redirect / gone, and was never sent (and not sent by AI Growth in the
   * last 30 days), or changed since it was sent (sitemap lastmod, an improvement, a fix we saw). Pages Google does not have first, then the
   * priority. -> [url] (at most indexnow_cap).
   */
  const INDEXNOW_NO = ['redirect', 'redirect_error', 'not_found', 'soft_404', 'noindex', 'noindex_intended', 'robots_blocked', 'robots_intended', 'server_error', 'access_denied', 'low_value', 'alternate', 'canonical_elsewhere'];
  const indexnowCandidates = (rows, o) => {
    const x = o || {}; const now = n0(x.now); const host = S(x.host).toLowerCase(); const ai = x.ai_sent || new Map();
    const out = [];
    for (const r of (rows || [])) {
      const u = S(r.url); const p = parseUrl(u); if (!p || (host && p.host !== host)) continue;
      if (S(r.action) === 'leave_out' || (INDEXNOW_NO.includes(S(r.cause)) && !S(r.fix_seen_at)) || S(r.noindex) || isGone(r)) continue;   // a fix we saw on the site is sent
      const st = n0(r.http_status);
      const opens = st ? (st >= 200 && st < 300 && !S(r.final_url)) : (S(r.state) === 'indexed' || yes(r.in_sitemap));
      if (!opens) continue;
      const sent = ts(r.indexnow_at);
      if (sent) { const changed = [x.dates_usable === false ? '' : r.sitemap_lastmod, r.improved_at, r.fix_seen_at].some(v => ts(v) > sent); if (!changed) continue; }   // review L1: build-time sitemap dates are no change
      else { const a = ts(ai.get(key(u))); if (a && now - a < CFG.indexnow_ai_days * DAY) continue; }
      out.push(r);
    }
    out.sort((a, b) => ((S(a.state) === 'indexed') - (S(b.state) === 'indexed')) || ((n0(a.priority) || 1e9) - (n0(b.priority) || 1e9)) || S(a.url).localeCompare(S(b.url)));
    return out.slice(0, CFG.indexnow_cap).map(r => S(r.url));
  };
  /** §2.3 / §4: one IndexNow POST a site a day - the newest indexnow_at of the site's rows. */
  const indexnowSentRecently = (rows, now) => (rows || []).some(r => { const t = ts(r.indexnow_at); return t && n0(now) - t < CFG.indexnow_space_hours * 3600e3; });
  /** §2.3: an IndexNow answer that accepted the list (200 OK, 202 Accepted); anything else records nothing. */
  const indexnowAccepted = (ans) => { const st = n0((ans || {}).statusCode ?? (ans || {}).status); return st === 200 || st === 202; };
  /** §2.3: an IndexNow key as the protocol allows it (8-128 of a-z A-Z 0-9 -). */
  const indexnowKeyOk = (k) => /^[A-Za-z0-9-]{8,128}$/.test(S(k));
  /** §2.8: the weekly figures of wave 3, from the run's rows (after Index Diagnose). */
  const summaryWave3 = (rows, o) => {
    const x = o || {}; const now = n0(x.now); const R = rows || [];
    const unseenWait = (r) => S(r.action) === 'wait' && UNSEEN.includes(S(r.cause)) && !S(r.fix_seen_at) && improveState(r) !== 'waiting';
    const asked = (r) => { const a = askState(r, now); return S(r.state) !== 'indexed' && (a.state === 'waiting' || a.state === 'quiet'); };
    const readRecent = (r) => { const t = ts(r.google_read_after_ask_at); return t && ts(r.asked_google_at) && t >= ts(r.asked_google_at) && now - t <= CFG.read_after_ask_days * DAY; };
    return { waiting: R.filter(r => unseenWait(r) && !S(r.escalated_at)).length, escalated: R.filter(r => S(r.escalated_at)).length,
      asked_waiting: R.filter(asked).length, read_after_ask_7d: R.filter(readRecent).length };
  };

  return { CFG, key, same, norm, own, safe, parseUrl, siteHost, hostOf, bare, pathOf, depth, isLowValue, LOW_VALUE, robotsSitemaps, parseSitemap, sitemapRoots, sitemapAccept,
    sitemapQueue, sitemapComplete, searchEvidence, saWindows, readInspection, readingsOf, reuseOf, storedReading, readFetch, hopOf, robotsAllows, mainWords, diagnose, direct200, movedByUs, landsWell, PERMANENT, fixSeen, covCause,
    stateOf, ACTION, CAUSES, laneOf, anchorOf, noteOf, plan, inProperty, nextCheck, capOf, isGone, askGoogle, homeLinks, linkSuggestions, topicOf, kindOf, parseEvents,
    eventRows, policyText, policyEvent, POLICY_URL, freeze, impactWindows, impactDue, impactCompare, impactNote, PAGE_COLS, rowOut, rowSig, changed, summarize, inPopulation,
    reportMarkdown, groupNote, isoDay, DAY, merge, ts,
    fixState, xRobotsNoindex, metaNoindex, sitemapBatch, answerText, sizeOf, plainWhy, PLAIN_FAIL,
    UTILITY, isUtility, isJobPosting, resolveHref, pageLinks, linkIndex, linkedOf, linkedList, parentOf, parentPlan, titleOf, titleCore, canonicalOwn,
    refine, askState, readAfterAsk, askValue, FULL_ACCESS, treeFp, submitPlan, submitResults,
    sitemapsListOf, submitOutlook, submitRequests, submitPending, parentKnown, sourcePlan, NOT_SOURCE, notSource, IMPROVABLE, improvementsOf, improveState,
    typeOverride, isUtilityRow, linkDepthOf, sitemapDates, datesUsable, ESC_WHY, escalation, escalationNote, priorityRank, doFirst, doFirstWhy,
    indexnowCandidates, indexnowSentRecently, indexnowAccepted, indexnowKeyOk, summaryWave3, UNSEEN };
})();
// ---- LADDER PACKAGE (2026-11-09, docs/keyword-intel-2026-11-08/fixes/LADDER.md): the five ladder rules, ONE copy ----
// Production (2026-10-22 .. 11-08, R3_PROD_OUTPUTS.md F1 F6 F7 F9): three rungs of techand.ai's ERP ladder, the main page included, were written onto
// ONE blog address (/insights/is-microsoft-dynamics-365-an-erp-system); the CRM ladder's main page pointed at "/dynamics-365-crm-uae-2", a copy
// of the live CRM page; a rung the verdict called AVOID was written and published because ladder page runs carry force_content; a rung sat
// in "writing" for days after its run died; devaicon.com's "ai automation solutions gcc" was measured in Pakistan. The rules:
//   1. one search, one address: two rungs never share a target, a rung whose address already answers its search improves that page, and the
//      main page is never a blog / insights address or a "-2" / "-copy" variant of a live page (addresses compared without scheme / www);
//   2. the rungs step towards the main keyword (stage: problem, solution, compare, hire); a plan with no compare / hire rung before the main
//      page is re-planned from its own pool, and a pure definition ("what is a crm company") is a rung only when its results page is
//      informational (guides) and it links to the main page;
//   3. the market is the website's market, or the market the keyword names ("gcc", "uae", "dubai" -> AE); never another country;
//   4. an AVOID verdict, or a score clearly under the line (40), stops the rung: no page is written until the client says "Write it anyway";
//   5. a rung "writing" for longer than three times its expected time (at least 60 minutes) with nothing of its run still alive is closed as
//      failed with its reason, so the next rung can go.
// Inlined into Ladder Plan, Ladder Duplicate (Words), Parse Verdict's ladder stop (Ladder Row Written), Cadence Plan, Publish Candidates and
// Publish Check (through _publish_rows.js); the app runs the same source (app/shared/src/ladder-rules.generated.js, ladder_rules_app.py) for
// its warnings, its rung reasons and its stuck-rung watcher. Pure: no clock (pass `now`), no table, no network. Needs fitPlaces
// (_fit_gate.js) only for the market rule; everything else stands alone.
const LRU = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const CFG = {
    stuck_min_minutes: 60, stuck_eta_factor: 3, page_eta_minutes: 20,   // page runs take 15-19 minutes on production (2026-11-08)
    clear_score: 40,                                                    // Parse Verdict's "clearly low" line (HOLD CFG.clear)
    rank_keep_position: 30, rank_keep_impressions: 10,                  // review H5: a page that ranks for the main keyword keeps it
    blog_dirs: ['blog', 'blogs', 'insights', 'insight', 'articles', 'article', 'news', 'resources', 'resource', 'posts', 'post', 'learn', 'guides', 'guide', 'knowledge', 'academy', 'stories', 'magazine'],
    // the measurable markets (Normalize Input COUNTRIES): ISO-2 -> the country name the engine and the app use
    countries: { US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia', NZ: 'New Zealand', IE: 'Ireland', PK: 'Pakistan', IN: 'India',
      AE: 'United Arab Emirates', SA: 'Saudi Arabia', SG: 'Singapore', ZA: 'South Africa', DE: 'Germany', FR: 'France', ES: 'Spain', IT: 'Italy',
      NL: 'Netherlands', BR: 'Brazil', MX: 'Mexico' },
  };
  const STAGES = ['problem', 'solution', 'compare', 'hire', 'info'];
  const COMMERCIAL = ['compare', 'hire'];

  // ---- addresses (rule 1) ----
  /** the comparable form of an address: no scheme, no www., no query / fragment, no trailing slash, lower case ('' for nothing) */
  const urlKey = (u) => low(u).replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const pathOf = (u) => { const k = urlKey(u); const i = k.indexOf('/'); return i < 0 ? '' : k.slice(i); };
  const segs = (u) => pathOf(u).split('/').filter(Boolean);
  // a language prefix (/en/, /ar-ae/) is not the first folder that says what the page is
  const LOCALE = /^[a-z]{2}(?:-[a-z]{2})?$/;
  /** a blog / insights / news ... address: its first folder (after a language prefix) is one of CFG.blog_dirs */
  const isBlog = (u) => { let s = segs(u); if (s.length > 2 && LOCALE.test(s[0])) s = s.slice(1); return s.length > 1 && CFG.blog_dirs.includes(s[0]); };
  // review L1 (2026-11-10): only suffixes that mean "another copy of the same page"; -new, -v9, a bare word like /windows-11 are not copies
  const COPY_RE = /^(.+?)-(copy(?:-\d+)?|\d|old|draft|backup|bak)$/;
  // a page title's own words: the brand after "|" / " - " dropped, joining words out, plurals folded (re-review N3: production's "-2" copy of
  // "Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&" is titled "Dynamics 365 CRM Services UAE | Tech")
  const titleWords = (t) => { const x = low(t).split(/\s[|\u2013\u2014]\s|\s-\s/)[0] || ''; return wordsKey(x).split(' ').filter(Boolean); };
  const sameTitle = (a, b) => { const A = titleWords(a), Bw = new Set(titleWords(b)); if (!A.length || !Bw.size) return true;
    const short = A.length <= Bw.size ? A : [...Bw]; const long = A.length <= Bw.size ? Bw : new Set(A); return short.filter(w => long.has(w)).length >= Math.ceil(0.6 * short.length); };
  /** a "-2" / "-copy" / "-old" variant of another address of the site: -> the original's address, or ''. `known`: the site's pages, as
   *  addresses or { url, title }. A one-digit suffix counts only when the address without it is a page the site has AND, when both titles
   *  are known, they are the same page title (so /step-2 beside a different /step is not a copy); "-copy" always counts. */
  const copyOf = (u, known) => {
    const s = segs(u); if (!s.length) return '';
    const m = s[s.length - 1].match(COPY_RE); if (!m) return '';
    const base = urlKey(u).replace(/[^/]+$/, m[1]);
    const list = (Array.isArray(known) ? known : []).map(x => x && typeof x === 'object' ? { k: urlKey(x.url), url: S(x.url), title: S(x.title) } : { k: urlKey(x), url: S(x), title: '' }).filter(x => x.k);
    const orig = list.find(x => x.k === base), self = list.find(x => x.k === urlKey(u));
    // a one-digit suffix is a copy unless both titles are known and share under 60% of the shorter title's words (a different page)
    if (orig) { if (/^\d$/.test(m[2]) && orig.title && self && self.title && !sameTitle(orig.title, self.title)) return ''; return orig.url || base; }
    return /^copy/.test(m[2]) ? base : '';
  };
  // the same search in other words: every word kept, joining words dropped, a plural folded (the H2 target_guard rule of Ladder_Plan.js)
  const JOIN = new Set(['in', 'the', 'a', 'an', 'of', 'for', 'to', 'on', 'at', 'and', 'with', 'by', 'from']);
  const wordsKey = (kw) => [...new Set(low(kw).split(/[^a-z0-9؀-ۿ]+/).filter(t => t && !JOIN.has(t)).map(t => t.length > 3 ? t.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : t))].sort().join(' ');
  // CR23 (D2, 2026-11-23, techand.ai: "crm service provider" and "crm service provider in uae" were two searches, so two guides and the service
  // page they were meant to improve went live for one search): with a `market` (ISO-2 or country name), the words naming that market's OWN
  // country ("uae", "the emirates", "united arab emirates" for AE; never a bare "emirates") are dropped from both sides first. A city stays a word ("crm dubai" is not "crm")
  // and another country is another search ("crm service provider saudi arabia"). No market: every word kept, as before.
  const exactSame = (a, b, market) => { const x = low(a), y = low(b); if (!x || !y) return false; if (x === y) return true;
    if (S(market)) { const ka = marketKey(x, market); return !!ka && ka === marketKey(y, market); }
    const wa = wordsKey(x); return !!wa && wa === wordsKey(y); };
  // ---- CR26 U1 (client report 2026-11-26, devaicon.com I1; PLAN O2): ONE same-search decision, the three old rules are its parts ----
  // Three rules disagreed on "ai app development" vs "ai app development companies" (devaicon ladder lad_mw28vc20jc4w rungs 52 / 53): the words
  // rule of other ladders (LDUP.sameWords, 75% of the folded words: same), the exact rule (LRU.sameSearch: different) and the stored results
  // pages (SP.serpSame: unknown, the readings were Google's redirect links). The plan kept two rungs, the client got two pages for one search.
  // searchSame() is the one call; the old names are wrappers that keep their own answers exactly:
  //   exact   the same words (joining words out, plurals folded), with a market the words naming its own country ignored (LRU.sameSearch);
  //   results both searches read with 3+ results and 3 or more of their top 7 shared (SP.serpSame, the ladder's 40% cluster rule);
  //   words   (o.near only: a near form inside ONE plan, PLAN O2) 75% of the folded words shared (LDUP.sameWords) UNLESS both results pages
  //           were read with 5 or more real results each and share fewer than 2 of their top 7 (then Google answers them with other pages),
  //           or the words that differ name another kind of page (CFG.near_kind_words: calculator, template, jobs, course ...) or a number.
  // o: { market, near, exact (false: skip the words-equal test), serps ({ wordsKey: [top url keys] }, SP.serpIndex), urls_of ({ keyword:
  //      [urls] }, today's readings of Ladder Clusters), top (7) } -> { same, by: 'exact' | 'results' | 'words' | '', shared, of, known: [a, b], differ }
  // CR26 fix round (REVIEW_ENGINE M1, owner decision): near words alone join only when no stored results pages contradict them: two readings of
  // 5+ real results each that do not share 3 of their top 7 (the `results` rule's own bar) keep the searches apart (2 shared was "same by words")
  CFG.near_words = 0.75; CFG.serp_same_shared = 3; CFG.serp_split_shared = 3; CFG.serp_known_min = 5;
  CFG.word_families = [[/^consult/, 'consult'], [/^compan/, 'company'], [/^agenc/, 'agency'], [/^servic/, 'service'], [/^provid/, 'provider'], [/^firm/, 'firm'],
    [/^solution/, 'solution'], [/^develop/, 'develop'], [/^automat/, 'automat'], [/^implement/, 'implement'], [/^integrat/, 'integrat'], [/^special/, 'special']];
  // the words of _reach.js overlapTokens (one-letter and stop words out, a light stem), then the word families folded (LDUP.fam): the same tokens
  const NEAR_STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'near', 'me', 'vs', 'is', 'are', 'what', 'how', 'best', 'top', 'your', 'my']);
  const nearTokens = (s) => { const out = []; for (const t of String(s || '').toLowerCase().split(/[^a-z0-9]+/)) { if (t.length <= 1 || NEAR_STOP.has(t)) continue;
    const w = t.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/[^a-z0-9]/g, ''); if (w && !out.includes(w)) out.push(w); } return out; };
  const famOf = (s) => [...new Set(nearTokens(s).map(t => { for (const [re, f] of CFG.word_families) if (re.test(t)) return f; return t; }))];
  const jaccard = (a, b) => { if (!a.length || !b.length) return 0; const sb = new Set(b); const c = a.filter(t => sb.has(t)).length; return c / (a.length + b.length - c); };
  /** LDUP.sameWords, the same answer: the same keyword, or 75% of the folded words shared */
  const wordsNear = (a, b) => { const ka = low(a), kb = low(b); if (!ka || !kb) return false; return ka === kb || jaccard(famOf(ka), famOf(kb)) >= CFG.near_words; };
  /** the top results two readings share: lists of address keys (or urls) -> { shared, of, known: [na, nb] } (Google's own links never count) */
  const serpShared = (A, B, top) => { const n = Math.min(7, Number(top) || 7);
    const clean = (l) => [...new Set((Array.isArray(l) ? l : []).map(u => urlKey(u)).filter(k => k && !/(^|\.)google\./.test(k.split('/')[0])))].slice(0, n);
    const a = clean(A), b = clean(B); const sb = new Set(b); return { shared: a.filter(k => sb.has(k)).length, of: n, known: [a.length, b.length] }; };
  // a near form whose extra words name ANOTHER KIND of page (a calculator, a template, jobs, a course ...) is another search: the words rule
  // joins "ai app development" with "ai app development companies", never "uae e invoicing penalties" with "e invoicing penalty calculator uae"
  CFG.near_kind_words = ['calculator', 'calculators', 'template', 'templates', 'checklist', 'checklists', 'generator', 'tool', 'tools', 'example', 'examples',
    'sample', 'samples', 'pdf', 'download', 'free', 'course', 'courses', 'training', 'certification', 'certificate', 'jobs', 'job', 'salary', 'salaries', 'career',
    'careers', 'vs', 'versus', 'alternative', 'alternatives', 'login', 'definition', 'meaning', 'news',
    // CR26 fix round (M1): words that change the intent ("erp software price uae" is not "erp software uae")
    'price', 'prices', 'pricing', 'cost', 'costs', 'fee', 'fees', 'quote', 'quotes', 'rate', 'rates', 'cheap', 'cheapest'];
  // a phrase that changes the intent ("near me": both words are stop words of the near rule)
  CFG.near_kind_phrases = [/\bnear me\b/];
  const kindApart = (a, b) => { const A = new Set(low(a).split(/[^a-z0-9]+/).filter(Boolean)), B = new Set(low(b).split(/[^a-z0-9]+/).filter(Boolean));
    const extra = [...A].filter(w => !B.has(w)).concat([...B].filter(w => !A.has(w)));
    // a number that differs is another search too ("e invoicing phase 1 uae" / "phase 2 e invoicing in uae"): the words rule drops one-letter tokens
    if (CFG.near_kind_phrases.some(re => re.test(low(a)) !== re.test(low(b)))) return true;
    return extra.some(w => CFG.near_kind_words.includes(w) || /\d/.test(w)); };
  const listOf = (kw, x) => { const s = (x.serps || {})[wordsKey(kw)]; if (Array.isArray(s)) return s; const u = (x.urls_of || {})[low(kw)]; return Array.isArray(u) ? u : null; };
  const searchSame = (a, b, o) => {
    const x = o || {}; const none = { same: false, by: '', shared: null, of: null, known: null, differ: false };
    if (!low(a) || !low(b)) return none;
    if (x.exact !== false && exactSame(a, b, x.market)) return { ...none, same: true, by: 'exact' };
    const A = listOf(a, x), B = listOf(b, x); const sh = A && B ? serpShared(A, B, x.top) : null;
    if (sh && sh.known[0] >= 3 && sh.known[1] >= 3 && sh.shared >= CFG.serp_same_shared) return { ...none, same: true, by: 'results', shared: sh.shared, of: sh.of, known: sh.known };
    if (x.near && wordsNear(a, b) && !kindApart(a, b)) {
      const differ = !!sh && sh.known[0] >= CFG.serp_known_min && sh.known[1] >= CFG.serp_known_min && sh.shared < CFG.serp_split_shared;
      return differ ? { ...none, differ: true, shared: sh.shared, of: sh.of, known: sh.known } : { ...none, same: true, by: 'words', shared: sh ? sh.shared : null, of: sh ? sh.of : null, known: sh ? sh.known : null };
    }
    return sh ? { ...none, shared: sh.shared, of: sh.of, known: sh.known } : none; };
  /** the exact rule (CR23 D2, market-aware): a wrapper of searchSame, the same answer as before */
  const sameSearch = (a, b, market) => searchSame(a, b, { market }).by === 'exact';
  /** why two keywords are one page, in plain words (the plan's notes) */
  const sameText = (m, a, b) => !m || !m.same ? '' : m.by === 'exact' ? '"' + a + '" is the same search as "' + b + '"'
    : m.by === 'results' ? 'Google shows ' + m.shared + ' of the same top ' + m.of + ' pages for "' + a + '" and "' + b + '"'
    : '"' + a + '" and "' + b + '" are the same search in other words' + (!m.known || Math.min(m.known[0], m.known[1]) < CFG.serp_known_min ? ' (their results pages could not tell them apart)' : '');
  /** who already holds an address: owners [{ url, keyword, supporting?: [..], ladder_id?, by? }] -> the owner of `url` whose search is NOT
   *  `keyword` (nor one of its supporting keywords), or null. The same search may always improve its own page. */
  const ownerOf = (url, keyword, owners, mine, market) => {   // CR23 (D2): `market` makes the same search market-aware
    const k = urlKey(url); if (!k) return null;
    const kws = [keyword, ...(Array.isArray(mine) ? mine : [])].map(low).filter(Boolean);
    for (const o of (Array.isArray(owners) ? owners : [])) {
      if (!o || urlKey(o.url) !== k || !S(o.keyword)) continue;
      const theirs = [o.keyword, ...(Array.isArray(o.supporting) ? o.supporting : String(o.supporting || '').split(','))].map(low).filter(Boolean);
      if (kws.some(a => theirs.some(b => sameSearch(a, b, market)))) continue;   // the same search: its own page (another owner may still hold it)
      return o;
    }
    return null;
  };
  /** the address a new page gets on the site: home + folder + slug(keyword), with the site's trailing-slash form. `folder` (client report
   *  2026-11-17 F4): the site's folder for this kind of page (folderFor(...).folder, e.g. '/services/'); none or '/' = the root, as before */
  const plannedUrl = (home, keyword, slash, folder) => { const h = S(home).replace(/\/+$/, ''); const sl = low(keyword).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const f = S(folder && typeof folder === 'object' ? folder.folder : folder).replace(/^\/*/, '/').replace(/\/+$/, '');
    return h && sl ? h + (f && f !== '/' ? f : '') + '/' + sl + (slash ? '/' : '') : ''; };

  // ---- client report 2026-11-17 (F4, devaicon.com): the address of a new page follows the site ----
  // Every address our ladders planned for devaicon.com was at the root (/ai-app-development) while its service pages live under /services/ and
  // its articles under /insights/: the client published five of six elsewhere and moved its own pages into /services/ with 301s. A new page
  // now goes where the site puts that kind of page. Two kinds: `service` (service, product, landing, local, category and pillar pages, the
  // main page of a ladder) and `article` (guides, blog posts, comparisons, case studies, FAQ and AI answer pages). Evidence, newest habit first:
  //   1. where the client published the pages WE wrote of that kind (the content log's live address, after a permanent redirect the client
  //      made) and where it moved its own pages (its 301s, the target's folder): the client's own choice;
  //   2. else the live inventory (sitemap / seo_pages, pages answering): articles = the blog folder holding most of them, services = the
  //      folder (or the root) holding most pages that are neither articles nor company pages (about, contact, careers, legal ...).
  // A folder is used only with at least 3 pages behind it and 60% of them; else the root, as before (no change for a site we cannot read).
  // A service page is never planned in a blog folder (rule 1). Pure: callers pass what they have read.
  CFG.folder_min = 3; CFG.folder_share = 0.6;
  CFG.company_segs = ['about', 'about-us', 'company', 'contact', 'contact-us', 'careers', 'career', 'jobs', 'team', 'people', 'privacy', 'privacy-policy', 'cookies',
    'cookie-policy', 'terms', 'terms-of-service', 'terms-and-conditions', 'legal', 'policies', 'imprint', 'impressum', 'disclaimer', 'accessibility', 'sitemap',
    'login', 'signin', 'sign-in', 'register', 'signup', 'account', 'cart', 'checkout', 'search', 'thank-you', 'thanks', 'security', 'author', 'authors', 'tag', 'tags', 'category'];
  // CR17 review R5 (M2): only a folder whose name says it holds what the business sells is a folder of SERVICE pages. Every other folder
  // (case studies, portfolio, work, projects, clients, industries, docs, help, locations, events, press, careers ...) is neither kind, so it
  // never decides where a new service page goes (9 /case-studies/ pages beside 3 /services/ pages planned "/case-studies/ai-app-development").
  // The root still counts for service pages (techand.ai keeps them there). Evidence of 17 Nov 2026: devaicon.com /services/ (its service
  // pages), /capabilities/ (its service groups), /industries/ (industry pages, not services); techand.ai /whatwedo/ and /capabilities/.
  CFG.service_dirs = ['services', 'service', 'our-services', 'solutions', 'solution', 'products', 'product', 'capabilities', 'capability', 'offerings', 'offering',
    'what-we-do', 'whatwedo', 'expertise', 'practice-areas'];
  const ARTICLE_TYPE = /guide|blog|post|article|compar|case stud|faq|answer|news|how.?to|review/;
  /** the kind of a page type: 'article' (guides, posts, comparisons, case studies, FAQ, AI answers) or 'service' (everything else) */
  const classOf = (pageType) => (ARTICLE_TYPE.test(low(pageType)) ? 'article' : 'service');
  /** the folder of an address: '/services/' for /services/x, '/' for /x ('' for no address or the home page) */
  const folderOf = (u) => { const s = segs(u); if (!s.length) return ''; return '/' + s.slice(0, -1).map(x => x + '/').join(''); };
  const blogFolder = (f) => { let s = S(f).split('/').filter(Boolean); if (s.length > 1 && LOCALE.test(s[0])) s = s.slice(1); return s.length > 0 && CFG.blog_dirs.includes(s[0]); };
  const companyPage = (u) => { const s = segs(u); if (!s.length) return true; let a = s; if (a.length > 1 && LOCALE.test(a[0])) a = a.slice(1);
    return CFG.company_segs.includes(a[0]) || /^(?:about|contact)-/.test(a[0]); };
  const gone = (st) => Number(st) >= 300;   // 0 / empty = never read (a sitemap page): it counts as live
  /** the kind of page a folder holds: 'article' (a blog folder), 'service' (the root, or a folder of CFG.service_dirs), '' (neither: case
   *  studies, industries, docs ... never decide where a new page goes). A language prefix is skipped. */
  // a language root (/en/x beside /ar/x) is the root of that language: service pages there count as at the root (a two-letter folder that is
  // not a common language, such as /ai/ or /hr/, is a folder like any other)
  const LANG_ROOT = /^(?:en|ar|fr|de|es|it|nl|pt|ur|hi|zh|ja|ko|ru|tr)(?:-[a-z]{2})?$/;
  const folderKind = (f) => { let s = S(f).split('/').filter(Boolean); if (!s.length || (s.length === 1 && LANG_ROOT.test(s[0]))) return 'service'; if (s.length > 1 && LOCALE.test(s[0])) s = s.slice(1);
    return CFG.blog_dirs.includes(s[0]) ? 'article' : CFG.service_dirs.includes(s[0]) ? 'service' : ''; };
  // review R5 (L5): a dated or category blog path (/blog/2024/05/x, /blog/news/x) votes for the blog folder itself, so the site's habit is
  // not split by month or category; a language prefix stays (/en/blog/)
  const voteFolder = (f) => { const s = S(f).split('/').filter(Boolean); if (!blogFolder(f)) return f; const n = s.length > 1 && LOCALE.test(s[0]) ? 2 : 1; return '/' + s.slice(0, n).join('/') + '/'; };
  /** pageType: the new page's type; ev: { published: [{ url, page_type }] (our pages the client published: content log / published ladder rows),
   *  moves: [{ from, to }] (the client's permanent redirects), pages: [{ url, http_status? } | url] (the live inventory) }
   *  -> { folder ('/' = the root), kind ('service' | 'article'), basis ('published' | 'inventory' | 'default'), votes, of, why ('' at the root) } */
  const folderFor = (pageType, ev) => {
    const x = ev || {}; const kind = classOf(pageType);
    const pages = (Array.isArray(x.pages) ? x.pages : []).map(p => p && typeof p === 'object' ? { url: S(p.url), st: p.http_status } : { url: S(p), st: null }).filter(p => p.url);
    const bad = new Set(pages.filter(p => gone(p.st)).map(p => urlKey(p.url)));
    const moveTo = new Map();
    // review R5 (L4): only the site's own permanent moves (301 / 308 on the same host; a move with no status given is taken as read): a
    // redirect to another website or a temporary one says nothing about where this site keeps its pages
    const hostK = (k) => k.split('/')[0];
    for (const m of (Array.isArray(x.moves) ? x.moves : [])) { const a = urlKey(m && m.from), b = urlKey(m && m.to); const st = m && m.status != null && S(m.status) !== '' ? Number(m.status) : 0;
      if (a && b && hostK(a) === hostK(b) && pathOf(a) !== pathOf(b) && pathOf(b) && (!st || st === 301 || st === 308)) moveTo.set(a, S(m.to)); }
    const fits = (f) => kind === 'article' || !blogFolder(f);
    const pick = (votes, basis) => {   // votes: Map(url key -> folder)
      const by = new Map(); for (const f of votes.values()) by.set(f, (by.get(f) || 0) + 1);
      const of = votes.size; const top = [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      if (!top || of < CFG.folder_min || top[1] < CFG.folder_share * of) return null;
      const what = kind === 'article' ? 'guides and articles' : 'service pages';
      const where = top[0] === '/' ? 'at the top level of the site' : 'under ' + top[0];
      return { folder: top[0], kind, basis, votes: top[1], of,
        why: top[0] === '/' ? '' : 'your ' + what + ' live ' + where + ' (' + top[1] + ' of the ' + of + (basis === 'published' ? ' you published or moved' : ' on your website') + ')' };
    };
    // 1. the client's own choices: our pages it published (at the address they answer now) and its own moves
    const direct = new Map();
    for (const p of (Array.isArray(x.published) ? x.published : [])) {
      if (!p || classOf(p.page_type) !== kind) continue;
      const k0 = urlKey(p.url); if (!k0) continue;
      const u = moveTo.get(k0) || S(p.url); const k = urlKey(u);
      if (!pathOf(u) || (bad.has(k) && !moveTo.has(k0))) continue;   // a page that no longer answers (and was not moved) says nothing
      const f = folderOf(u); if (f && fits(f)) direct.set(k, voteFolder(f));
    }
    for (const [from, to] of moveTo) { const f = folderOf(to); if (!f || companyPage(to) || folderOf(from) === f) continue;
      if (folderKind(f) !== kind) continue; direct.set(urlKey(to), voteFolder(f)); }
    const d = pick(direct, 'published'); if (d) return d;
    // 2. the live inventory: a folder index page (/insights beside /insights/x) and company pages are not pages of either kind
    const live = pages.filter(p => !gone(p.st) && pathOf(p.url));
    const dirs = new Set(live.map(p => folderOf(p.url)).filter(f => f && f !== '/'));
    const inv = new Map();
    for (const p of live) { const k = urlKey(p.url); if (inv.has(k) || companyPage(p.url) || dirs.has(pathOf(p.url) + '/')) continue;
      const f = folderOf(p.url); if (!f || folderKind(f) !== kind) continue; inv.set(k, voteFolder(f)); }
    const i = pick(inv, 'inventory'); if (i) return i;
    return { folder: '/', kind, basis: 'default', votes: 0, of: direct.size || inv.size, why: '' };
  };
  /** review R5 (M1): the evidence folderFor reads, built ONE way by every caller (Cadence Plan, the app's cadence mirror and its Write now):
   *  logs: the website's content-log rows, ladders: its ladder rows, pages: its page inventory (seo_pages rows). Ladder Plan adds the moves. */
  const folderEvidence = (logs, ladders, pages) => ({
    published: [...(Array.isArray(logs) ? logs : []).filter(l => l && S(l.status) === 'published' && S(l.published_url)).map(l => ({ url: S(l.published_url), page_type: S(l.page_type) })),
      ...(Array.isArray(ladders) ? ladders : []).filter(r => r && S(r.status) === 'published' && S(r.target_url)).map(r => ({ url: S(r.target_url), page_type: S(r.page_type) }))],
    pages: (Array.isArray(pages) ? pages : []).filter(p => p && S(p.url)).map(p => ({ url: S(p.url), http_status: p.http_status })) });
  /** the page type a ladder row is placed by: its main page (rung 4) is the page people choose a provider on, a service page */
  const rowType = (r) => (Number((r || {}).rung) === 4 ? 'Service Page' : S((r || {}).page_type) || 'Service Page');
  /** review R5 (M1): a rung planned at the ROOT (its address is the root address of its keyword) before the folder rule, not written, not
   *  published, not merged, on a site that keeps that kind of page in a folder: -> its folder address (`fo`: folderFor for its kind), or ''
   *  when it keeps its address. The one rule for the weekly pages, their hub and sibling links, "Write now" and "Coming up". */
  const folderAddress = (row, fo) => { const r = row || {}; const was = S(r.target_url); const exists = r.page_exists === true || r.page_exists === 'true';
    const f = S(fo && typeof fo === 'object' ? fo.folder : fo);
    if (!was || exists || !f || f === '/' || ['published', 'merged'].includes(S(r.status))) return '';
    const home = (was.match(/^https?:\/\/[^\/?#]+/i) || [''])[0]; const slash = /\/$/.test(was);
    if (!home || urlKey(was) !== urlKey(plannedUrl(home, r.keyword, slash))) return '';
    const nu = plannedUrl(home, r.keyword, slash, f); return nu && urlKey(nu) !== urlKey(was) ? nu : ''; };
  /** review H5: does this address already rank for the main keyword? o: { rank: { position, url } (the rank check or the ranked pull),
   *  pages: [{ url, queries: [{ query, impressions, position }] }] (Search Console per page) } -> true when the rank reading puts this
   *  address at position <= 30, or Search Console shows it for a search holding every word of the keyword at position <= 30 or with
   *  10+ impressions. A page that ranks is improved, never left for a competing new page. */
  const ranksFor = (url, keyword, o) => {
    const x = o || {}; const k = urlKey(url); if (!k) return false;
    const r = x.rank || null; const rp = r ? Number(r.position) : NaN;
    if (r && Number.isFinite(rp) && rp >= 1 && rp <= CFG.rank_keep_position && (!S(r.url) || urlKey(r.url) === k)) return true;
    const want = wordsKey(keyword).split(' ').filter(Boolean); if (!want.length) return false;
    for (const p of (Array.isArray(x.pages) ? x.pages : [])) {
      if (!p || urlKey(p.url) !== k) continue;
      for (const q of (Array.isArray(p.queries) ? p.queries : [])) {
        const have = new Set(wordsKey((q || {}).query || (q || {}).keyword).split(' '));
        if (!want.every(w => have.has(w))) continue;
        const pos = Number((q || {}).position), imp = Number((q || {}).impressions) || 0;
        if ((Number.isFinite(pos) && pos >= 1 && pos <= CFG.rank_keep_position) || imp >= CFG.rank_keep_impressions) return true;
      }
    }
    return false;
  };
  /** rule 1 for the MAIN page: a blog address, or a copy of a live page, is never its target. -> null (fine) or { reason, was, to, exists }:
   *  a copy points back to the original page (improve it); a blog address gets the commercial page the site has (`commercial`, a URL
   *  found by the caller among non-blog pages), else a new page at `planned`. */
  const headTarget = (url, o) => {
    const opt = o || {}; const u = S(url); if (!u) return null;
    // production review 2026-11-12 (F-05): the home page is never a ladder's main page (it would be rewritten): a new page at `planned`
    if (/^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(pathOf(u))) return { reason: 'home', was: u, to: S(opt.planned), exists: false, text: 'the home page is never rewritten as the main page of a ladder: it gets its own page at ' + S(opt.planned).replace(/^https?:\/\/[^\/]+/i, '') };
    const orig = copyOf(u, opt.known || []);
    if (orig) return { reason: 'copy', was: u, to: S(orig).startsWith('http') ? S(orig) : (S(opt.home).replace(/\/+$/, '') + pathOf(orig)), exists: true,
      text: u.replace(/^https?:\/\/[^\/]+/i, '') + ' is a copy of ' + pathOf(orig) + ', a page your website already has: the main page improves that page instead of a second copy' };
    if (isBlog(u)) { const c = S(opt.commercial);
      return c ? { reason: 'blog', was: u, to: c, exists: true, text: 'the main page is a page people choose a provider on, not a blog post: ' + c.replace(/^https?:\/\/[^\/]+/i, '') + ' improves instead of ' + u.replace(/^https?:\/\/[^\/]+/i, '') }
        : { reason: 'blog', was: u, to: S(opt.planned), exists: false, text: 'the main page is a page people choose a provider on, not a blog post (' + u.replace(/^https?:\/\/[^\/]+/i, '') + '): it gets its own page at ' + S(opt.planned).replace(/^https?:\/\/[^\/]+/i, '') }; }
    return null;
  };
  /** rule 1 inside one plan: pages [{ keyword, target_url, exists, rung, supporting }] in plan order (the main page first) -> { pages, moved }.
   *  Two pages on one address: the first keeps it; a later page of the SAME search joins it as a supporting keyword, any other gets its own
   *  new address (`planned(keyword)`). */
  const oneUrl = (pages, planned, market, same) => {   // CR23 (D2): `market` makes the same search market-aware
    // CR26 U1 (PLAN O2): `same` (a, b) -> searchSame's answer, when the plan joins near forms of one search (the caller's own rule, one decision)
    const isSame = (a, b) => { if (typeof same !== 'function') return { same: sameSearch(a, b, market), by: 'exact' }; const m = same(a, b); return m && typeof m === 'object' ? m : { same: !!m, by: 'exact' }; };
    const seen = new Map(); const out = []; const moved = [];
    for (const p of (Array.isArray(pages) ? pages : [])) {
      const k = urlKey(p && p.target_url); if (!p || !k) { out.push(p); continue; }
      const o = seen.get(k);
      if (!o) { seen.set(k, p); out.push(p); continue; }
      const sm = isSame(o.keyword, p.keyword);
      if (sm.same) { o.supporting = [...new Set([...(o.supporting || []), p.keyword, ...(p.supporting || [])])]; moved.push({ keyword: p.keyword, to: o.keyword, url: o.target_url, how: 'joined', by: sm.by || 'exact',
        text: (sm.by && sm.by !== 'exact' ? sameText(sm, p.keyword, o.keyword) : '"' + p.keyword + '" is the same search as "' + o.keyword + '"') + ', so it is a supporting keyword of that page' }); continue; }
      const nu = typeof planned === 'function' ? S(planned(p.keyword)) : '';
      if (!nu || seen.has(urlKey(nu))) { moved.push({ keyword: p.keyword, to: o.keyword, url: o.target_url, how: 'dropped', text: '"' + p.keyword + '" had the same address as "' + o.keyword + '" and no address of its own could be made, so it waits' }); continue; }
      moved.push({ keyword: p.keyword, from: p.target_url, url: nu, how: 'own address', text: '"' + p.keyword + '" had the same address as "' + o.keyword + '" (' + pathOf(p.target_url) + '): one search, one page, so it gets its own page at ' + pathOf(nu) });
      Object.assign(p, { target_url: nu, exists: false, status: 'new', existing_source: null, existing_confidence: null, existing_evidence: '' });
      seen.set(urlKey(nu), p); out.push(p);
    }
    return { pages: out, moved };
  };

  // ---- the buyer's stage (rule 2) ----
  const Q_START = /^(?:what|who|why|when|where|which|is|are|does|do|can|should|will|how)\b/;
  const W_COMPARE = /\b(?:best|top|vs|versus|alternatives?|compare|comparison|comparing|pricing|prices?|costs?|fees?|quotes?|reviews?|rated|cheapest|affordable|rankings?|list of)\b/;
  const W_HIRE = /\b(?:compan(?:y|ies)|agenc(?:y|ies)|firms?|providers?|partners?|consultants?|consultanc(?:y|ies)|contractors?|developers?|vendors?|integrators?|resellers?|specialists?|experts?|freelancers?|hire|hiring|near me|services|consulting)\b|\b(?:consulting|implementation|development|support|migration|integration|outsourcing) services?\b/;
  const W_PROBLEM = /\b(?:deadlines?|penalt(?:y|ies)|fines?|mandate|mandatory|requirements?|compliance|compliant|regulations?|law|laws|problems?|issues?|errors?|not working|fix|risks?|challenges?|obligations?)\b/;
  const W_SOLUTION = /\b(?:software|system|systems|platform|platforms|tools?|solutions?|apps?|applications?|modules?|features?|implementation|migration|integration|upgrade|automation|development|hosting|cloud|erp|crm|hrms|lms|setup|service)\b/;
  const W_DEFINE = /^(?:what (?:is|are|does)|what's|whats|define|definition of|meaning of)\b/;
  const W_SELLER_NOUN = /\b(?:compan(?:y|ies)|agenc(?:y|ies)|firms?|providers?|partners?|consultants?|consultanc(?:y|ies)|vendors?|integrators?|specialists?)\b/;
  /** the stage of a search: a stored KI stage when there is one, else the words, else the intent the research gave -> one of STAGES */
  const stageOf = (keyword, intent, stored) => {
    const st = low(stored); if (STAGES.includes(st)) return st;
    const k = low(keyword).replace(/[^a-z0-9؀-ۿ&]+/g, ' ').trim();
    if (!k) return 'info';
    if (W_COMPARE.test(k)) return 'compare';
    if (Q_START.test(k)) return W_PROBLEM.test(k) ? 'problem' : 'info';
    if (W_HIRE.test(k)) return 'hire';
    if (W_PROBLEM.test(k)) return 'problem';
    if (W_SOLUTION.test(k)) return 'solution';
    const i = low(intent);
    return i === 'commercial' || i === 'transactional' ? 'solution' : 'info';
  };
  const isCommercial = (stage) => COMMERCIAL.includes(low(stage));
  /** a pure definition of a seller ("what is a crm company", "meaning of erp partner"): a page for people learning a word, not buyers */
  const isDefinitional = (keyword) => { const k = low(keyword); return W_DEFINE.test(k) && W_SELLER_NOUN.test(k); };
  /** rule 2: may a definitional rung stay? only when its results page was read and is informational (guides lead) and it links to the main page */
  const definitionalOk = (o) => { const x = o || {}; return !!x.serp_informational && !!x.links_up; };
  const STAGE_WORDS = { problem: 'people with a problem to solve', solution: 'people looking for a solution', compare: 'people comparing providers or options', hire: 'people ready to choose a provider', info: 'people learning about the topic' };
  const stageText = (stage) => STAGE_WORDS[low(stage)] || STAGE_WORDS.info;

  // ---- the market (rule 3) ----
  // review 2026-11-16 (L2): a node that inlines the duplicate rule (DUP) but not the fit gate (Parse Verdict) reads places through DUP's copy of
  // the same gazetteer, so the market rules of an AI question hold there too
  const placesOf = (s) => { try { return typeof fitPlaces === 'function' ? fitPlaces(s) : (typeof DUP === 'object' && DUP && typeof DUP.placesIn === 'function') ? DUP.placesIn(s) : []; } catch (e) { return []; } };
  const countryName = (iso) => CFG.countries[S(iso).toUpperCase()] || '';
  /** -> { iso, country, source: 'keyword' | 'site' | 'request', named: [place words], keyword_iso, ok (the request market is the lock), changed,
   *  measurable, note }. o: { keyword, site_iso (the website's market), request_iso (what the run was sent with) }.
   *  A keyword that names places stands for those places: the website's market when it is among them ("gcc" for a UAE website), else the
   *  first measurable country it names (a region: its first country, "gcc" -> AE); a keyword that names no place is the website's market.
   *  Never a third country: the request's market is used only when there is neither a place in the keyword nor a website market. */
  const market = (o) => {
    const x = o || {}; const site = S(x.site_iso).toUpperCase(), req = S(x.request_iso).toUpperCase();
    const places = placesOf(x.keyword); const named = places.map(p => p.word);
    let iso = '', source = '', keyword_iso = '';
    if (places.length) {
      const isos = [...new Set(places.flatMap(p => p.iso || []))];
      keyword_iso = site && isos.includes(site) ? site : (isos.find(i => CFG.countries[i]) || isos[0] || '');
      iso = keyword_iso; source = site && iso === site ? 'site' : 'keyword';
    } else if (site) { iso = site; source = 'site'; }
    else { iso = req; source = 'request'; }
    const unmeasured = !CFG.countries[iso] && !!site;
    if (unmeasured) { iso = site; source = 'site'; }   // a named market we cannot measure (Qatar): the website's own, said so
    // review M1: a request for a measurable country INSIDE the places the keyword names is that market ("erp software gcc" sent with Saudi Arabia)
    const namedIsos = [...new Set(places.flatMap(p => p.iso || []))];
    if (req && req !== iso && namedIsos.includes(req) && CFG.countries[req]) { iso = req; source = 'keyword'; }
    const ok = !req || req === iso;
    const nm = (i) => countryName(i) || i;
    const note = !iso ? '' : source === 'keyword'
      ? 'The keyword names ' + named.join(', ') + ', so this ladder is measured in ' + nm(iso) + (site ? ', not in your website\'s market (' + nm(site) + ')' : '') + '.'
      : places.length && keyword_iso && keyword_iso !== iso ? 'The keyword names ' + named.join(', ') + ', which we cannot measure, so this ladder is measured in your website\'s market (' + nm(iso) + ').'
      : places.length ? 'The keyword names ' + named.join(', ') + ', which includes your website\'s market (' + nm(iso) + '), so it is measured there.'
      : source === 'site' ? 'Measured in your website\'s market (' + nm(iso) + ').' : '';
    return { iso, country: nm(iso), source, named, keyword_iso, request_iso: req, ok, changed: !!req && req !== iso, measurable: !!CFG.countries[iso], note };
  };
  /** the sentence a refused run carries when its market contradicts the lock (Ladder Duplicate (Words), before anything is paid) */
  const marketRefusal = (m, keyword) => !m || m.ok ? '' : 'This ladder was sent to be measured in ' + (countryName(m.request_iso) || m.request_iso) + ', but "' + S(keyword) + '" '
    + (m.source === 'keyword' ? 'names ' + m.named.join(', ') + ' (' + m.country + ')' : 'names no place and your website\'s market is ' + m.country)
    + '. A ladder is measured in one market, so nothing was planned and nothing was charged: start it again in ' + m.country
    + (m.source === 'site' && !m.named.length ? ', or confirm that you want it measured in ' + (countryName(m.request_iso) || m.request_iso) + ' on purpose.' : '.');

  // ---- an AI question beside a page planned for another keyword (client reports 2026-11-16, devaicon.com, INV1 F7) ----
  // The cadence folded "agentic ai development companies uae" into the rung "ai app development companies": it stripped every word of every
  // ladder head and then called one shared word ("companies") the same search, in either direction. Now a question is folded into a page only
  // when it IS that page's search: the same words once the question's own scaffolding ("best", "top", "which") and joining words are out,
  // plurals folded and places read as their market ("dubai" and "uae" are both the UAE). `coversHead`: the question carries every word of a
  // ladder's main keyword (two words or more), so the main page is the page that answers it ("agentic ai development companies uae" and the
  // main keyword "agentic ai development in uae"). Nothing is stripped because a ladder head holds it.
  const Q_MOD = new Set(['best', 'top', 'leading', 'trusted', 'recommended', 'recommend', 'recommendation', 'recommendations', 'which', 'who', 'what', 'how', 'list', 'guide', 'is', 'are']);
  const qWords = (kw) => {
    let t = ' ' + low(kw).replace(/\./g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim() + ' '; const tags = [];
    for (const p of placesOf(kw)) { const w = ' ' + low(p.word) + ' '; if (t.indexOf(w) >= 0) { t = t.split(w).join(' '); tags.push('in:' + [...(p.iso || [])].sort().join('+')); } }
    const ws = t.split(' ').filter(x => x && !JOIN.has(x) && !Q_MOD.has(x)).map(x => x.length > 3 ? x.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : x);
    return [...new Set([...ws, ...tags])].sort();
  };
  /** the same search for a question and a page keyword: the same words (scaffolding out, plurals folded, places as their market) */
  const sameQuestion = (a, b) => { const A = qWords(a), B = qWords(b); return A.length > 0 && A.join(' ') === B.join(' '); };
  // review 2026-11-16 (L2 / L3): a place tag is not a topic word ("crm dubai" is ONE topic word, so it covers nothing), and a main keyword with no
  // place covers a question only in the website's own market ("crm service provider" does not take "best crm service provider saudi arabia" for
  // a UAE website). `market`: ISO-2 or a country name; with none given a question that names a place is not covered by a head that names none.
  const isoOfM = (m) => { const x = S(m).trim(); if (/^[A-Za-z]{2}$/.test(x)) return x.toUpperCase(); const k = Object.keys(CFG.countries).find(c => low(CFG.countries[c]) === low(x)); return k || ''; };
  // CR23 (D2): the words that name a market's own country (the usual short forms too); "us" alone is not one (contact us)
  // CR23 integration (owner decision 2026-11-24): no bare "emirates" (an airline's brand: "emirates airline crm" is not "airline crm"); the
  // phrases "united arab emirates" / "the emirates" are removed as a whole
  CFG.market_words = { AE: ['united arab emirates', 'the emirates', 'uae'], SA: ['kingdom of saudi arabia', 'saudi arabia', 'saudi', 'ksa'],
    US: ['united states of america', 'united states', 'usa', 'america'], GB: ['united kingdom', 'great britain', 'britain', 'uk'], CA: ['canada'], AU: ['australia'],
    NZ: ['new zealand', 'nz'], IE: ['ireland'], PK: ['pakistan'], IN: ['india'], SG: ['singapore'], ZA: ['south africa'], DE: ['germany', 'deutschland'], FR: ['france'],
    ES: ['spain'], IT: ['italy'], NL: ['netherlands', 'holland'], BR: ['brazil'], MX: ['mexico'] };
  /** the search without the words naming the market's own country (then wordsKey): the one form LRU.sameSearch compares with a market */
  // CR23 fix round (REVIEW_ENGINE L1): a country word right after "of" is part of a name ("bank of america", "university of pakistan"): kept
  const marketKey = (kw, market) => { const words = CFG.market_words[isoOfM(market)] || [];
    const toks = low(kw).replace(/\./g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim().split(' ').filter(Boolean);
    for (const w of words) { const ph = w.split(' ');
      for (let i = 0; i + ph.length <= toks.length;) { if (ph.every((x, j) => toks[i + j] === x) && toks[i - 1] !== 'of') toks.splice(i, ph.length); else i++; } }
    return wordsKey(toks.join(' ')); };
  const inMarket = (tags, market) => { const iso = isoOfM(market); return !!iso && tags.every(t => t.slice(3).split('+').includes(iso)); };
  /** the question carries every word of the ladder's main keyword: at least two topic words (place tags do not count), and the question's
   *  places are the head's own, or the website's market when the head names none */
  const coversHead = (q, head, market) => { const H = qWords(head), Q = qWords(q), QS = new Set(Q);
    if (H.filter(w => !/^in:/.test(w)).length < 2 || !H.every(w => QS.has(w))) return false;
    const qTags = Q.filter(w => /^in:/.test(w)), hTags = H.filter(w => /^in:/.test(w));
    return !qTags.length || qTags.every(t => hTags.includes(t)) || (!hTags.length && inMarket(qTags, market)); };
  /** review 2026-11-16 (L5): ONE rule for "this ladder page is the question's page", shared by Cadence Plan, AI Growth, AI Target Settle,
   *  Parse Verdict and the app's cadence.ts: the page's keyword IS the question's search, or the page is its ladder's MAIN page (rung 4, or
   *  its keyword is the main keyword, or part 'head') and the question carries all of it (coversHead, in the market). row: { keyword,
   *  head_keyword?, rung?, part? } (a ladder row, an own-coverage entry or a content-log row of a ladder page). */
  const isHeadRow = (r) => { const x = r || {}; return S(x.part) === 'head' || Number(x.rung) === 4 || (!!S(x.head_keyword) && wordsKey(x.keyword) === wordsKey(x.head_keyword)); };
  const questionPage = (q, row, market) => { const x = row || {}; return !!S(x.keyword) && (sameQuestion(q, x.keyword) || (isHeadRow(x) && coversHead(q, x.keyword, market))); };

  // ---- verdicts (rule 4) ----
  /** o: { verdict: 'GO' | 'GO_WITH_CHANGES' | 'AVOID' | ..., score: 0-100 | null, ack: the client said "Write it anyway" } -> { stop, reason, band } */
  const verdictStop = (o) => {
    const x = o || {}; const v = S(x.verdict).toUpperCase(); const sc = x.score === '' || x.score == null || !Number.isFinite(Number(x.score)) ? null : Math.round(Number(x.score));
    const band = v === 'AVOID' ? 'avoid' : sc != null && sc < CFG.clear_score ? 'clearly_low' : '';
    if (!band) return { stop: false, reason: '', band: '' };
    if (x.ack) return { stop: false, reason: 'you chose to write it anyway', band, overridden: true };
    return { stop: true, band, score: sc,
      reason: band === 'avoid' ? 'our check advised against this page (AVOID' + (sc != null ? ', score ' + sc : '') + ')' : 'our check scored it ' + sc + ' out of 100, clearly under the ' + CFG.clear_score + ' we write without asking' };
  };

  // ---- stuck rungs (rule 5) ----
  /** o: { status, since (ISO: when it went to writing / was started), eta_minutes, live: true | false | null (null = could not be asked), now (ISO or ms) }
   *  -> { stuck, minutes, limit, reason } */
  const stuck = (o) => {
    const x = o || {}; const st = low(x.status);
    const eta = Number.isFinite(Number(x.eta_minutes)) && Number(x.eta_minutes) > 0 ? Number(x.eta_minutes) : CFG.page_eta_minutes;
    const limit = Math.max(CFG.stuck_min_minutes, CFG.stuck_eta_factor * eta);
    const t = Date.parse(S(x.since)); const now = typeof x.now === 'number' ? x.now : Date.parse(S(x.now));
    if (!['writing', 'started'].includes(st) || !Number.isFinite(t) || !Number.isFinite(now)) return { stuck: false, minutes: null, limit, reason: '' };
    const minutes = Math.max(0, Math.round((now - t) / 60000));
    if (minutes < limit) return { stuck: false, minutes, limit, reason: '' };
    if (x.live !== false) return { stuck: false, minutes, limit, reason: x.live === true ? 'still running' : 'the engine could not be asked whether it is still running' };
    return { stuck: true, minutes, limit, reason: 'the page run stopped without a result: it was being written for ' + minutes + ' minutes (more than ' + limit + ') and nothing of it is still running' };
  };

  // ---- what a rung row tells the client (the app's ladder page) ----
  /** row: a seo_ladders row; o: { next: the keyword the ladder writes next, now } -> { state, label, why, url } */
  const rungState = (row, o) => {
    const r = row || {}; const st = low(r.status || 'planned'); const url = S(r.target_url); const note = S(r.status_note);
    const exists = r.page_exists === true || r.page_exists === 'true';
    const path = url.replace(/^https?:\/\/[^\/]+/i, '') || '/';
    const tw = S(r.target_why);
    if (st === 'stopped') return { state: 'stopped', label: 'Stopped', why: note.replace(/^stopped:\s*/i, '') || 'our check advised against this page', url };
    if (st === 'failed') return { state: 'failed', label: 'Stopped without a result', why: note.replace(/^failed:\s*/i, '') || 'the page run stopped without a result', url };
    if (st === 'merged') return { state: 'merged', label: 'Part of another page', why: note.replace(/^merged:\s*/i, '') || 'it is a section of another page of this ladder', url };
    if (st === 'set_aside') return { state: 'set_aside', label: 'Set aside', why: note || 'it is not a search for this website', url };
    if (st === 'published') return { state: 'published', label: 'Live', why: 'published at ' + path, url };
    if (st === 'written' || st === 'not_ready') return { state: st, label: st === 'written' ? 'Written, waiting to be published' : 'Written, needs a fix', why: note || (exists ? 'improves ' + path : 'a new page at ' + path), url };
    if (st === 'writing') return { state: 'writing', label: 'Being written', why: exists ? 'improves ' + path : 'a new page at ' + path, url };
    const nxt = (o || {}).next ? sameSearch((o || {}).next, r.keyword) : false;
    return { state: exists ? 'improve' : 'new', label: exists ? 'Improves an existing page' : 'New page', why: (tw || (exists ? 'your page ' + path + ' already answers this search, so it is improved, not written twice' : 'a page you do not have yet, at ' + path))
      + (nxt ? '' : note ? ' (' + note + ')' : ''), url, waiting: !nxt };
  };

  // ---- rule 6: keyword intelligence as the ladder's pool ----
  /** o: { mode (seo_monitors.ki_mode), killed (true | false | null = unread: counts as killed), rows (seo_ki_keywords of the site), runs
   *  (seo_ki_runs of the site), market ('AE-en'), min (default 3) } -> { used, reason, run_id, rows (one head per cluster, gate pass, not
   *  gated), avoid (keywords the client's checks advised against), note }. Read only when the site's mode is exactly 'on' and the kill
   *  switch reads off (fails closed, KI.readable's rule); only the rows of the latest finished keyword-research run of this market
   *  (CONTRACTS KI_ROW_CURRENT). Fewer than `min` usable heads: not used, and the ladder keeps its own research, said so. */
  const kiPool = (o) => {
    const x = o || {}; const mode = low(x.mode); const mk = S(x.market);
    const off = (reason, note) => ({ used: false, reason, run_id: '', rows: [], avoid: [], note: note || '' });
    if (mode !== 'on') return off(mode ? 'ki_' + mode : 'ki_off');
    if (x.killed !== false) return off('killed', 'Keyword intelligence is paused for every website, so this ladder used its own keyword research.');
    const runs = (Array.isArray(x.runs) ? x.runs : []).filter(r => r && low(r.kind) === 'keyword_research' && ['ok', 'partial'].includes(low(r.status)) && (!mk || S(r.market) === mk))
      .sort((a, b) => S(b.finished_at || b.started_at).localeCompare(S(a.finished_at || a.started_at)));
    const cur = runs[0] ? S(runs[0].run_id) : '';
    if (!cur) return off('no_run', 'Keyword intelligence is on, but no finished keyword research is on file for ' + (mk || 'this market') + ', so this ladder used its own keyword research.');
    const all = (Array.isArray(x.rows) ? x.rows : []).filter(r => r && S(r.keyword) && S(r.run_id) === cur && (!mk || S(r.market) === mk));
    const yes = (v) => v === true || v === 'true';
    const pass = all.filter(r => low(r.gate) === 'pass' && low(r.verdict) !== 'gated');
    const anyHead = pass.some(r => yes(r.is_head));
    // TR28 H20: a search the research answers with "get onto the lists that rank" (page_action list) is never a page to write
    const hd = pass.filter(r => !anyHead || yes(r.is_head)); const heads = hd.filter(r => low(r.page_action) !== 'list');
    const listed = hd.filter(r => low(r.page_action) === 'list').map(r => S(r.keyword));   // also kept out of the ladder's own research
    const nl = listed.length; const lt = nl ? ' ' + nl + ' search' + (nl === 1 ? ' is' : 'es are') + ' answered by getting listed, so they went to Link building.' : '';
    const avoid = all.filter(r => low(r.gate_reason) === 'avoid').map(r => S(r.keyword));
    const min = Number(x.min) > 0 ? Number(x.min) : 3;
    if (heads.length < min) return { ...off('too_few', 'Keyword intelligence holds only ' + heads.length + ' usable search' + (heads.length === 1 ? '' : 'es') + ' for ' + (mk || 'this market') + ' (at least ' + min + ' are needed), so this ladder used its own keyword research.' + lt), run_id: cur, avoid, listed };
    return { used: true, reason: '', run_id: cur, rows: heads, avoid, listed,
      note: 'The supporting pages come from keyword intelligence: ' + heads.length + ' search groups of its last keyword research (' + cur + '), one search per group, with its verdict, page action and Search Console position.' + lt };
  };

  return { CFG, STAGES, COMMERCIAL, kiPool, ranksFor, urlKey, pathOf, isBlog, copyOf, wordsKey, marketKey, sameSearch, searchSame, wordsNear, serpShared, sameText, ownerOf, plannedUrl, classOf, folderOf, folderFor, folderKind, folderEvidence, rowType, folderAddress, headTarget, oneUrl,
    stageOf, isCommercial, isDefinitional, definitionalOk, stageText, countryName, market, marketRefusal, verdictStop, stuck, rungState, qWords, sameQuestion, coversHead, isHeadRow, questionPage };
})();
// ---- CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"): what is left of a ladder, ONE rule ----
// The CRM ladder had 2 pages live, 1 stopped by our check (AVOID) and 2 set aside by a repair; nothing was planned, and the app said "climbing"
// and "Every page is written: next rank check" while 3 of its 5 pages were never written. A ladder with nothing open (planned / gated) and
// nothing on its way (writing / written / not ready), with at least one page left out (stopped, set aside, failed), is EXHAUSTED: the Content
// Cadence reports it (ladders_exhausted), the Rank Tracker says so instead of "improve the main page", and the app shows "No pages left" with
// its ways forward. rows: the ladder's seo_ladders rows (the app passes its pages with their states as statuses); o: { won }
// -> { total, open, waiting, live (keywords), closed: { stopped, set_aside, failed } ([{ keyword, rung, reason }]), left_out, exhausted, main }
LRU.ladderState = (rows, o) => {
  const S = (v) => String(v == null ? '' : v).trim(); const low = (v) => S(v).toLowerCase();
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && S(r.keyword));
  const out = { total: list.length, open: [], waiting: [], live: [], closed: { stopped: [], set_aside: [], failed: [] }, left_out: 0, exhausted: false, main: '' };
  const why = (r, st) => S(r.status_note || r.reason).replace(/^(?:stopped|failed|set aside):\s*/i, '').replace(/[;,.]?\s*it is re-planned from keyword research\.?$/i, '')
    || (st === 'stopped' ? 'our check advised against this page' : st === 'failed' ? 'its writing stopped without a result' : 'not a search for this ladder');
  for (const r of list) {
    const st = low(r.status || 'planned'); const rung = Number(r.rung) || 0; let at;
    if (st === 'stopped' || st === 'set_aside' || st === 'failed') { out.closed[st].push({ keyword: S(r.keyword), rung, reason: why(r, st) }); at = 'closed'; }
    else if (st === 'published' || st === 'merged' || /^live\b/.test(st)) { out.live.push(S(r.keyword)); at = 'live'; }
    else if (['writing', 'written', 'not_ready', 'waiting'].includes(st)) { out.waiting.push(S(r.keyword)); at = 'waiting'; }
    else { out.open.push(S(r.keyword)); at = 'open'; }   // planned, gated and anything unknown are still to write
    if (rung === 4) out.main = at;
  }
  out.left_out = out.closed.stopped.length + out.closed.set_aside.length + out.closed.failed.length;
  out.exhausted = !(o || {}).won && !out.open.length && !out.waiting.length && out.left_out > 0;
  return out;
};
// ---- CR26 U1 (client report 2026-11-26, PLAN O3): does a title / main heading keep a search? The search's words (joining words out, plurals folded, the words naming the market's own country
// left out) as a phrase in one part of the text (parts split at ? ! : | and spaced dashes), or all of them inside one short part: the rule the
// publish check reads the live page with (_publish_verify.js carriedOf), here before delivery. -> true | false ('' search: true)
LRU.keepsSearch = (text, search, market) => {
  const STOP = new Set(['a', 'an', 'the', 'in', 'of', 'for', 'to', 'and', 'on', 'at', 'by', 'with', 'is', 'are', 'vs', 'versus', 'or', 'from', 'into', 'about', 'your', 'our', 'its']);
  const stem = (t) => (t.length > 4 && /ies$/.test(t)) ? t.slice(0, -3) + 'y' : (t.length > 4 && /(sses|shes|ches|xes|zes)$/.test(t)) ? t.slice(0, -2) : (t.length > 3 && /s$/.test(t) && !/(ss|us|is)$/.test(t)) ? t.slice(0, -1) : t;
  const toks = (s) => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/'s\b/g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').split(' ').filter(t => t && !STOP.has(t)).map(stem);
  const iso = (() => { const m = String(market || '').trim(); if (/^[A-Za-z]{2}$/.test(m)) return m.toUpperCase(); return Object.keys(LRU.CFG.countries).find(c => LRU.CFG.countries[c].toLowerCase() === m.toLowerCase()) || ''; })();
  let q = ' ' + String(search || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ') + ' ';
  for (const w of ((LRU.CFG.market_words || {})[iso] || [])) q = q.split(' ' + w + ' ').join(' ');
  const want = toks(q); if (!want.length) return true;
  const parts = String(text || '').split(/[?!|:;\u00b7\u2022\u2013\u2014]|\.(?=\s|$)|\s-\s/).map(toks).filter(p => p.length);
  const phraseIn = (p) => { for (let i = 0; i + want.length <= p.length; i++) { let ok = true; for (let j = 0; j < want.length; j++) if (p[i + j] !== want[j]) { ok = false; break; } if (ok) return true; } return false; };
  return parts.some(p => phraseIn(p) || (p.length <= want.length + 6 && want.every(t => p.includes(t))));
};
// ---- CR23 (2026-11-23, techand.ai "the CRM ladder is stuck"): ONE page action for every path, and our own pages are pages of the site ----
// Production: the ladder's "Write now" for the main page "crm service provider" (run 14918 / exec 14919) wrote a NEW guide although the ladder
// row said the live service page /dynamics-365-crm-uae "already answers this search, so it is improved": the caller sent no existing page,
// the engine took the ladder's planned address to mean "a new page" and read its "-2" copy as a related page; four days earlier an AI-answer
// run for "crm service provider in uae" had produced a guide of ours for the same search, which the duplicate check could not see because our
// own published pages reach the page inventory (seo_pages) only with the weekly sitemap read. Three pages for one search went live.
// The rule, ONE copy for the engine and the app (app/shared/src/site-pages.generated.js, site_pages_app.py; parity test in app/shared):
//   1. the caller named the page to improve: improve it (a "-2" / "-copy" copy is never improved: its original is);
//   2. a ladder page whose planned address is a live page of the site (or the row says the page exists and nothing says it is gone): improve
//      that page; a copy of a live page improves the original; a fresh permanent move improves its destination;
//   3. ADOPT: our own published page of the same search (market words of the site's own country ignored, LRU.sameSearch) and nothing else to
//      improve: improve that page (the ladder's target first, else the most recent); the others become consolidation steps;
//   4. else a new page (at the ladder's planned address, which is not live); the run's own inventory match then still applies.
// Only `choice: 'new'` (a person who chose a separate page on purpose) gives a second page, and the advice to consolidate is kept.
// ADDENDUM 1 (D9 / D10 / D11, INV_1 T2 + D1): a page a ladder row holds (or that we published for a search) belongs to that search. techand.ai's
// ERP main page was rewritten on 2026-11-19 by a striking-distance refresh for "evergreen erp cloud dynamics 365"; devaicon.com's rung "ai app
// development" was written onto rung 52's page "ai app development companies". ownerOf() names the search a page belongs to, mayRefresh() says
// whether a run for another keyword may rewrite it: only for the same search (words first, the market's own country words ignored, then a
// stored results-page reading: 3 or more of the top 7 shared, never a paid call), a keyword the ladder row lists as supporting or merged into
// the page, or an AI question on the main page's own search. "ai app development" is not "ai app development companies" (devaicon rung 53).
// Our pages count from the minute we see them published: ownPages() turns the content log and the ladder rows into pages (address, title,
// heading, the search they were written for), sitePages() merges them with the inventory by path. Pure: no clock, no table, no network, no
// URL constructor. Needs LRU (_ladder_rules.js) inlined before it; siteModel() also uses SM (_site_model.js) when it is there.
const SP = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  const yes = (v) => v === true || v === 'true';
  const key = (u) => LRU.urlKey(u);
  const pk = (u) => S(u).replace(/^https?:\/\/[^\/?#]*/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();   // the path, as SM.withPages merges
  const hostOf = (u) => (S(u).match(/^https?:\/\/[^\/?#]+/i) || [''])[0];
  const bare = (d) => low(d).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '');
  const pathText = (u) => LRU.pathOf(u) || '/';
  const isHome = (u) => /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(LRU.pathOf(u));
  const status = (p) => Number((p || {}).http_status) || 0;
  const goneSt = (n) => n >= 300;   // 3xx (moved), 404 / 410 (gone): what SM.isMoved / SM.isGone call not a page
  const abs = (u, like) => (/^https?:\/\//i.test(S(u)) ? S(u) : (hostOf(like) ? hostOf(like) + LRU.pathOf(u) : S(u)));
  const homeOf = (o, rows) => { const h = S((o || {}).home).replace(/\/+$/, ''); if (h) return h;
    const d = bare((o || {}).domain); const u = rows.map(r => S(r.published_url || r.target_url)).find(x => x && (!d || bare(hostOf(x)) === d));
    return u ? hostOf(u) : ''; };   // no address of the site at hand: no home is made up (the canonical host is the site model's)
  const onSite = (u, d) => !d || !hostOf(u) || bare(hostOf(u)) === d;
  // the market of a row (REVIEW_A1 M1 / coordinator 2026-11-23): a ladder row's own country; two known markets that differ are two searches
  const isoM = (m) => { const x = S(m); if (/^[A-Za-z]{2}$/.test(x)) return x.toUpperCase(); const k = Object.keys(LRU.CFG.countries).find(c => low(LRU.CFG.countries[c]) === low(x)); return k || ''; };
  const otherMarket = (a, b) => !!isoM(a) && !!isoM(b) && isoM(a) !== isoM(b);
  /** D4 / D12 (REVIEW_A1 M3): the page a ladder row improves: its improves_url, else (a row written before the column) the page its target_why
   *  names ("your page /x already answers this search"), on the row's own host; '' when it improves nothing */
  const improvesRow = (r) => { const x = r || {}; const iu = S(x.improves_url); if (iu) return iu; if (!yes(x.page_exists)) return '';
    const m = S(x.target_why).match(/your page (\/[^\s,;:"]*) already answers this search/i); const h = hostOf(x.target_url);
    return m && h ? h + m[1] : ''; };
  /** the ladder ids the client archived (seo_ladder_settings status archived): their rows own no page */
  const archivedOf = (settings) => new Set(arr(settings).filter(r => low(r.status) === 'archived').map(r => S(r.ladder_id)).filter(Boolean));

  /** an own publish of an address: a content-log row published there that was not an in-place refresh of it (its existing_page_url is empty,
   *  the home page (K0: an "improvement" of the home page published elsewhere is a page of its own) or another address) */
  const ownPublish = (l) => { const ex = S((l || {}).existing_page_url); return !ex || isHome(ex) || key(ex) !== key((l || {}).published_url); };
  const BAD_ROW = ['merged', 'set_aside', 'stopped', 'failed', 'refused', 'deleted', 'archived'];
  /** our own pages: content-log rows published (url = published_url, title = published_title || planned_title, status 200 at published_at,
   *  the reading our publish check made) and ladder rows published at their target; `written`: pages written and not published yet (a
   *  reserved address = home + planned_slug), never inventory, only a list. -> [{ url, title, h1, source: 'ours', keyword, kind, ladder_id,
   *  rung, ai, http_status, status_at, improves }] newest first, one per address (a published row wins over a written one).
   *  CR23 fix round (REVIEW_ENGINE H2 a): a published page's `keyword` is the search it belongs to: its ladder row's (the main page first), else
   *  the search it was FIRST published for (an own publish, never a later refresh's keyword); a page we only refreshed in place has none. */
  const ownPages = (logs, ladders, o) => {
    const d = bare((o || {}).domain); const L = arr(logs), R = arr(ladders); const home = homeOf(o, [...L, ...R]);
    const out = new Map();
    const put = (p) => { const k = key(p.url); if (!k || !onSite(p.url, d)) return; const was = out.get(k);
      if (!was || (was.kind !== 'published' && p.kind === 'published') || (was.kind === p.kind && S(p.status_at) > S(was.status_at))) out.set(k, { ...p, title: p.title || (was && was.title) || '', h1: p.h1 || (was && was.h1) || '' });
      else if (was && !was.title && p.title) was.title = p.title; };
    for (const l of L) {
      const st = low(l.status); const kw = S(l.keyword); if (!kw) continue;
      const ai = /^ai_/.test(low(l.source));
      if (st === 'published' && S(l.published_url)) put({ url: S(l.published_url), title: S(l.published_title) || S(l.planned_title), h1: S(l.published_h1) || S(l.planned_h1), source: 'ours', keyword: kw,
        kind: 'published', ladder_id: S(l.ladder_id), rung: Number(l.rung) || 0, ai, http_status: 200, status_at: S(l.published_at), improves: S(l.existing_page_url) });
      // CR26 U1 (INV_B #14): a new version of a page is written for that page's own address, never "home + slug" (which had no folder)
      else if (['written', 'not_ready', 'started', 'writing'].includes(st) && (S(l.planned_slug) || /^https?:\/\//i.test(S(l.existing_page_url))) && (home || /^https?:\/\//i.test(S(l.existing_page_url)))) put({ url: /^https?:\/\//i.test(S(l.existing_page_url)) && !isHome(l.existing_page_url) ? S(l.existing_page_url) : home + '/' + S(l.planned_slug).replace(/^\/+/, ''), title: S(l.planned_title), h1: S(l.planned_h1),
        source: 'ours', keyword: kw, kind: 'written', ladder_id: S(l.ladder_id), rung: Number(l.rung) || 0, ai, http_status: 0, status_at: S(l.started_at), improves: S(l.existing_page_url) });
    }
    for (const r of R) if (low(r.status) === 'published' && S(r.target_url) && S(r.keyword))
      put({ url: S(r.target_url), title: '', h1: '', source: 'ours', keyword: S(r.keyword), kind: 'published', ladder_id: S(r.ladder_id), rung: Number(r.rung) || 0, ai: false,
        http_status: 0, status_at: '', improves: improvesRow(r), market: S(r.country) });
    // the search each published address belongs to (H2 a): the ladder row that holds it (rung 4 first), else its first own publish
    for (const p of out.values()) { if (p.kind !== 'published') continue; const k = key(p.url);
      const hold = R.filter(r => S(r.keyword) && key(r.target_url) === k && !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists)))
        .sort((a, b) => (Number(b.rung) === 4) - (Number(a.rung) === 4) || (Number(a.page_no) || 99) - (Number(b.page_no) || 99))[0];
      if (hold) { p.keyword = S(hold.keyword); p.ladder_id = S(hold.ladder_id); p.rung = Number(hold.rung) || 0; if (S(hold.country)) p.market = S(hold.country); continue; }
      const first = L.filter(l => low(l.status) === 'published' && key(l.published_url) === k && S(l.keyword) && ownPublish(l)).sort((a, b) => S(a.published_at).localeCompare(S(b.published_at)))[0];
      p.keyword = first ? S(first.keyword) : ''; p.refresh_only = !first; }
    return [...out.values()].sort((a, b) => S(b.status_at).localeCompare(S(a.status_at)));
  };

  /** the site's pages: the inventory (seo_pages rows, any extra fields kept) merged by path with our published pages (title / heading filled
   *  where the inventory has none, the newest status reading wins, as SM.withPages). Works on a plain array (the app); the engine wraps a
   *  model with siteModel(). */
  const sitePages = (pages, logs, ladders, o) => {
    const own = ownPages(logs, ladders, o).filter(p => p.kind === 'published');
    const out = []; const at = new Map();
    for (const p of arr(pages)) { const k = pk(p.url); if (!S(p.url) || at.has(k)) continue; at.set(k, out.length); out.push({ ...p }); }
    for (const p of own) { const k = pk(p.url); const i = at.get(k);
      if (i == null) { at.set(k, out.length); out.push({ url: p.url, title: p.title, h1: p.h1, source: 'ours', http_status: p.http_status, status_at: p.status_at, ours: true, keyword: p.keyword, ladder_id: p.ladder_id, ai: !!p.ai }); continue; }
      // an inventory page that is ours carries the search we wrote it for (Publish Check's same-search advice reads it, CR23E2-4)
      const x = out[i]; x.ours = true; if (!S(x.title) && p.title) x.title = p.title; if (!S(x.h1) && p.h1) x.h1 = p.h1;
      if (!S(x.keyword) && p.keyword) x.keyword = p.keyword; if (!S(x.ladder_id) && p.ladder_id) x.ladder_id = p.ladder_id; if (x.ai == null) x.ai = !!p.ai;   // REVIEW_ENGINE M6
      if (p.http_status && S(p.status_at) > S(x.status_at)) { x.http_status = p.http_status; x.status_at = p.status_at; } }
    return out;
  };
  /** the engine's form: the site model with our published pages in it (SM.withPages); marked so a second call adds nothing new */
  const siteModel = (model, logs, ladders, o) => {
    if (!model || typeof model !== 'object') return model;
    const own = ownPages(logs, ladders, { domain: model.domain, ...(o || {}) }).filter(p => p.kind === 'published');
    const more = own.map(p => ({ url: p.url, title: p.title, h1: p.h1, source: 'ours', http_status: p.http_status, status_at: p.status_at }));
    const merged = (typeof SM === 'object' && SM && typeof SM.withPages === 'function') ? SM.withPages(model, more) : { ...model, pages: sitePages(model.pages, logs, ladders, o) };
    return { ...merged, site_pages: 'inventory+ours', own_pages_n: Math.max(Number(model.own_pages_n) || 0, own.length) };
  };

  /** is this address a live page of the site? ctx: { pages, logs, ladders } -> { live: true | false | null, ok, by, http_status, status_at }.
   *  true: the inventory read it 2xx, or our publish is newer than any other reading; false: its last reading is a redirect or gone (404 /
   *  410) and nothing of ours is newer; null: never read (a sitemap page: ok, it counts as live), or nothing knows it (ok false). */
  const liveOf = (url, ctx) => {
    const c = ctx || {}; const k = key(url); const none = { live: null, ok: false, by: '', http_status: 0, status_at: '' };
    if (!k) return none;
    const inv = arr(c.pages).find(p => key(p.url) === k) || null;
    let oursAt = '', oursBy = '';
    for (const l of arr(c.logs)) if (low(l.status) === 'published' && key(l.published_url) === k && S(l.published_at) >= oursAt) { oursAt = S(l.published_at); oursBy = 'content_log'; }
    if (!oursBy) for (const r of arr(c.ladders)) if (low(r.status) === 'published' && key(r.target_url) === k) { oursBy = 'ladder'; break; }
    const st = inv ? status(inv) : 0; const sa = inv ? S(inv.status_at) : '';
    if (inv && goneSt(st)) return oursBy && oursAt && oursAt > sa ? { live: true, ok: true, by: oursBy, http_status: 200, status_at: oursAt } : { live: false, ok: false, by: 'inventory', http_status: st, status_at: sa };
    if (inv && st >= 200 && st < 300) return { live: true, ok: true, by: oursBy && !(sa > oursAt) ? oursBy : 'inventory', http_status: st, status_at: sa };
    if (oursBy) return { live: true, ok: true, by: oursBy, http_status: 200, status_at: oursAt };
    if (inv) return { live: null, ok: true, by: S(inv.source) || 'sitemap', http_status: 0, status_at: sa };
    return none;
  };
  /** a "-2" / "-copy" / "-old" copy of another LIVE page of the site -> the original's full address, or '' */
  const copyOf = (url, pages) => { const known = (Array.isArray(pages) ? pages : []).map(p => (typeof p === 'string' ? { url: p } : p)).filter(p => p && typeof p === 'object' && !goneSt(status(p))).map(p => ({ url: S(p.url), title: S(p.title || p.h1) }));
    const c = LRU.copyOf(url, known); return c ? abs(c, url) : ''; };
  /** the page an improvement was meant for (the publish side, E2): the content log's existing page, the ladder row's improves_url (or, on a row
   *  from before the column, the page its target_why names), else the address of a ladder row that says the page exists. A merged row improves
   *  nothing; the two ladder answers apply only when the run did not plan the page at ANOTHER address (its planned_slug, kept since 11-16,
   *  is not the address's last segment): a page the person deliberately wrote as a separate page (PLAN D1 choice 'new') is never "an update
   *  of" the ladder page (CR23 integration: E1's improvesRow + E2's guards, HANDOFF_E2 "SP merge") */
  const isUrl = (u) => /^https?:\/\/[^\s]+$/i.test(S(u));
  const lastSeg = (u) => { const p = S(u).replace(/^https?:\/\/[^\/]+/i, '').replace(/[?#].*$/, '').split('/').filter(Boolean); return p.length ? low(p[p.length - 1]) : ''; };
  const plannedElsewhere = (log, url) => { const ps = lastSeg('/' + S((log || {}).planned_slug)); return !!ps && !!lastSeg(url) && ps !== lastSeg(url); };
  const improvesOf = (log, ladder) => {
    const l = log || {}, r = ladder || {};
    const named = S(l.existing_page_url); if (isUrl(named)) return named;
    if (!ladder || low(r.status) === 'merged') return '';
    const imp = improvesRow(r); if (isUrl(imp) && !plannedElsewhere(log, imp)) return imp;
    const tgt = S(r.target_url); if (yes(r.page_exists) && isUrl(tgt) && !plannedElsewhere(log, tgt)) return tgt;
    return '';
  };
  /** the ladder row of a run: ladder id + keyword (the same search in the row's own market, else the website's: REVIEW_ENGINE H5), else ladder
   *  id + rung 4 for a main-page run */
  const rowFor = (ladders, ladder_id, keyword, rung, market) => { const id = S(ladder_id); if (!id) return null; const rows = arr(ladders).filter(r => S(r.ladder_id) === id);
    return rows.find(r => low(r.keyword) === low(keyword)) || rows.find(r => LRU.sameSearch(r.keyword, keyword, S(r.country) || S(market))) || (Number(rung) === 4 ? rows.find(r => Number(r.rung) === 4) : null) || null; };
  /** our own live published pages of the same search (newest first), the addresses in `skip` left out */
  const sameSearchOwn = (keyword, o) => { const x = o || {}; const skip = new Set((Array.isArray(x.skip) ? x.skip : []).map(key).filter(Boolean)); const ctx = { pages: x.pages, logs: x.logs, ladders: x.ladders };
    return ownPages(x.logs, x.ladders, x).filter(p => p.kind === 'published' && !skip.has(key(p.url)) && !isHome(p.url) && !otherMarket(p.market, x.market)
      && same(keyword, p.keyword, { ...x, market: p.market || x.market }) && liveOf(p.url, ctx).live !== false && !copyOf(p.url, x.pages)); };
  /** a new page's own address when the ladder's planned one is a live page (a person chose a separate page) */
  const newAddress = (home, keyword, near, pages) => { const h = S(home) || hostOf(near); const slash = /\/$/.test(S(near)); const f = LRU.folderOf(near) || '';
    const taken = new Set(arr(pages).map(p => key(p.url))); for (const k of [keyword, keyword + ' guide', keyword + ' overview']) { const u = LRU.plannedUrl(h, k, slash, f); if (u && !taken.has(key(u))) return u; } return ''; };

  // ---- D11: the same search, second signal (stored results pages only) ----
  /** rows: stored readings { keyword, checked_at, top: [url | { p, u }] } (the caller reads the Rank Tracker's stored top 10 through its own
   *  kit, which refuses a reading stored with Google's redirect links); o.since: ISO, older readings are ignored (the caller passes 30
   *  days back) -> { '<words key>': [top 7 address keys] }, the newest reading of each search */
  const serpIndex = (rows, o) => { const since = S((o || {}).since); const best = {};
    for (const r of arr(rows)) { const k = LRU.wordsKey(r.keyword); if (!k || !Array.isArray(r.top) || (since && S(r.checked_at) && S(r.checked_at) < since)) continue;
      const urls = r.top.map((t, i) => (t && typeof t === 'object') ? { p: Number(t.p) || i + 1, k: key(t.u) } : { p: i + 1, k: key(t) })
        .filter(t => t.k && !/(^|\.)google\./.test(t.k.split('/')[0])).sort((a, b) => a.p - b.p).slice(0, 7).map(t => t.k);
      if (urls.length < 3) continue;
      if (!best[k] || S(r.checked_at) > best[k].at) best[k] = { at: S(r.checked_at), urls }; }
    const out = {}; for (const k of Object.keys(best)) out[k] = best[k].urls; return out; };
  /** both searches were read and share 3 or more of their top 7 results (the ladder's own 40% cluster rule) */
  // CR26 U1 (PLAN O2): the results part of the one same-search decision (LRU.searchSame), the same answer as before
  const serpSame = (a, b, idx) => LRU.searchSame(a, b, { serps: idx || {}, exact: false }).by === 'results';
  /** one search: the words (market words of the site's own country ignored), else the stored results pages. o: { market, serps } */
  const same = (a, b, o) => LRU.sameSearch(a, b, (o || {}).market) || serpSame(a, b, (o || {}).serps);
  const splitList = (v) => (Array.isArray(v) ? v : S(v).split(',')).map(S).filter(Boolean);
  /** D9: the search a page belongs to. o: { ladders, logs, market } -> { search, also: [keywords that may refresh it too], ladder_id, rung, source:
   *  'ladder' | 'content_log', url } | null. A ladder row holds its target (published, or the page exists) unless merged away; the main page
   *  (rung 4) first; the rows merged into it and the supporting keywords count as its searches. Else the content-log page FIRST published
   *  there for a search of its own (a later refresh does not make the page that keyword's). */
  const ownerOf = (url, o) => { const x = o || {}; const k = key(url); if (!k || isHome(url)) return null; const arch = archivedOf(x.settings);   // REVIEW_ENGINE L2: the home page belongs to no one search
    // a row holds its address, and the page it improves while that improvement is still to be written (CR23 fix round, ADDENDUM 3 K3: once
    // the row's page is live at its own address, the page it was meant to improve is either merged into it or kept as a page of its own by
    // SP.consolidation, never still "the ladder's page"); an archived ladder holds nothing
    const rows = arr(x.ladders).filter(r => S(r.keyword) && !arch.has(S(r.ladder_id)) && (key(r.target_url) === k || (low(r.status) !== 'published' && key(improvesRow(r)) === k)));
    const holders = rows.filter(r => !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists)))
      .sort((a, b) => (Number(b.rung) === 4) - (Number(a.rung) === 4) || (Number(a.page_no) || 99) - (Number(b.page_no) || 99));
    if (holders.length) { const h = holders[0];
      const also = [...new Set([...rows.filter(r => r !== h && !['set_aside', 'stopped', 'failed', 'refused', 'deleted'].includes(low(r.status))).map(r => S(r.keyword)), ...rows.flatMap(r => splitList(r.supporting))])].filter(w => low(w) !== low(h.keyword));
      return { url: S(url), search: S(h.keyword), also, supporting: splitList(h.supporting), ladder_id: S(h.ladder_id), rung: Number(h.rung) || 0, source: 'ladder', market: S(h.country) }; }
    const first = arr(x.logs).filter(l => low(l.status) === 'published' && key(l.published_url) === k && ownPublish(l) && S(l.keyword)).sort((a, b) => S(a.published_at).localeCompare(S(b.published_at)))[0];
    return first ? { url: S(first.published_url), search: S(first.keyword), also: [], supporting: [], ladder_id: S(first.ladder_id), rung: Number(first.rung) || 0, source: 'content_log', market: '' } : null; };
  /** the sources whose keyword is a question asked ABOUT a page's subject (AI answers, AI refreshes, AI ranking): only they may use the
   *  question rule below (REVIEW_ENGINE H3: a striking / decay / trend query that merely contains the head words is another search) */
  const isAiSource = (src) => /^(ai|ai_answer|ai_refresh|air|ai_rank|question)$/.test(low(src));
  /** D9 (CR23 fix round R2: the ONE ownership check, called by every writer): may a run for `keyword` rewrite `url`? o: { ladders, logs,
   *  market, serps, settings, source ('ai' / 'ai_answer' / 'ai_refresh' / 'air' for an AI question; anything else is a search) }
   *  -> { ok, owner, why, how } */
  const mayRefresh = (url, keyword, o) => { const x = { ...(o || {}) }; const ow = ownerOf(url, x);
    if (!ow) return { ok: true, owner: null, why: '', how: 'no_owner' };
    if (otherMarket(ow.market, x.market)) return { ok: false, owner: ow, how: 'other_market',
      why: 'it would rewrite your page ' + pathText(url) + ' for "' + ow.search + '" in ' + (LRU.countryName(isoM(ow.market)) || S(ow.market)) + ', another market, so "' + S(keyword) + '" gets a page of its own instead' };
    if (ow.market) x.market = ow.market;   // the row's own market decides its search words
    if (same(keyword, ow.search, x)) return { ok: true, owner: ow, why: '', how: 'same_search' };
    if (ow.also.some(w => same(keyword, w, x))) return { ok: true, owner: ow, why: '', how: 'supporting' };
    // a search (an AI question) that carries every word of the owner's search (two topic words or more), in the owner's market: it is asked
    // ABOUT the page's own subject ("ai project engagement models" on the page for "engagement models"); "evergreen erp cloud dynamics 365"
    // lacks "system" of "dynamics 365 erp system", so it is another search
    if (isAiSource(x.source) && (LRU.questionPage(keyword, { keyword: ow.search, rung: ow.rung }, x.market) || LRU.coversHead(keyword, ow.search, x.market))) return { ok: true, owner: ow, why: '', how: 'question' };
    return { ok: false, owner: ow, how: 'other_search',
      why: 'it would rewrite your page ' + pathText(url) + ' for "' + ow.search + '"' + (ow.source === 'ladder' ? ' (' + (ow.rung === 4 ? 'the main page' : 'a page') + ' of your keyword ladder)' : '') + ', so "' + S(keyword) + '" gets a page of its own instead' }; };

  // ---- CR23 fix round (PLAN ADDENDUM 3, K0-K4): ONE kept-page rule and ONE consolidation, for the engine and the app ----
  // Production 2026-11-24: the engine kept the page an improvement was MEANT for (E1) while the publish check kept the address it landed on
  // (E2) and the app turned every improvement round because the new page had no impressions yet (A2): three directions for one pair of
  // pages, a step that flipped every cycle, and once a redirect loop. Now every reader asks this function, and it decides over the WHOLE group
  // of a search's pages at once (never pair by pair, never appended to an earlier answer), so the same rows give the same answer every cycle:
  //   K0 the home page is never redirected and never receives another page's text; an "improvement of the home page" published at another
  //      address is a page of its own (no pair);
  //   K1 a copy (-2 / -copy / -old of a live page) always goes into its original (which takes the improved text when the copy holds it);
  //   K2 our pages and the client's pages that answer ONE search (D2 words, D11 stored results pages) keep ONE: the page Google shows most
  //      (impressions in 28 days), then an indexed page over one that is not, then the ladder's planned / improved page, then the older page;
  //      every other page of the group goes into it. Pages of different searches are never paired. A page answers a search when a ladder row
  //      holds it for that search (published, or the page exists) or we published it for that search; the page an improvement was MEANT for
  //      is not thereby in the improvement's group (that is K3);
  //   K3 an improvement published at another address (X meant, Y live) follows the client's move X -> Y unless Y is itself a page merged into a
  //      stronger page of its search (then the K2 answer wins and X -> Y is dropped: never into a page that is itself being redirected, never a
  //      chain), Y is a copy (K1), or X is the page kept for a search of its own;
  //   K4 a pair already done (our check found the 301, a row's done_at, a redirect a publish check read) stays done: its old address is no page
  //      any more, so stale inventory data never reverses or reopens it.
  const jsonArr = (v) => { if (Array.isArray(v)) return v; try { const a = JSON.parse(S(v) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  /** the measures of each address: impressions in 28 days (null: not measured) and indexed (true / false / null), from the inventory rows
   *  (impressions; indexed when a row says), index rows (impressions_28d, state) and o.metrics [{ url, impressions, indexed }] */
  const measuresOf = (o) => { const m = new Map();
    const put = (u, imp, idx) => { const k = key(u); if (!k) return; const was = m.get(k) || { imp: null, indexed: null };
      const n = (imp === '' || imp == null || !Number.isFinite(Number(imp))) ? null : Number(imp);
      m.set(k, { imp: n == null ? was.imp : Math.max(was.imp == null ? 0 : was.imp, n), indexed: idx == null ? was.indexed : (was.indexed === true || idx === true) }); };
    // a site-model page carries its Search Console queries, not the page's total: their impressions add up to it
    const qImp = (p) => { const q = Array.isArray(p.queries) ? p.queries : jsonArr(p.queries_json); return q.length ? q.reduce((n, z) => n + (Number((z || {}).impressions) || 0), 0) : null; };
    for (const p of arr(o.pages)) put(p.url, p.impressions != null && p.impressions !== '' ? p.impressions : qImp(p), p.indexed == null || p.indexed === '' ? null : yes(p.indexed));
    for (const r of arr(o.index)) put(r.url, r.impressions_28d, S(r.state) ? S(r.state) === 'indexed' : null);
    for (const r of arr(o.metrics)) put(r.url, r.impressions, r.indexed == null || r.indexed === '' ? null : yes(r.indexed));
    return m; };
  /** "your page /x already answers this search" (Ladder_Plan.js target_why) on a row from before improves_url */
  const ANSWERS_RE = /your page (\/[^\s,;:"]*) already answers this search/i;
  /** o: { pages (the inventory: url, title, http_status, impressions), logs (content log), ladders (ladder rows), settings (archived ladders own
   *  nothing), market, serps, index (seo_index_pages rows), metrics, done ([{ from, to }] pairs our own check found done), involve (addresses
   *  whose copies count too), domain, home }
   *  -> { pairs: [{ from, to, kind: 'copy' | 'same_search' | 'improved_elsewhere' | 'moved', keyword, at, why, also?, improved? }] (open, newest first),
   *       done: [{ from, to, kind, keyword, at, done: true }], kept: [addresses kept for a search of several pages], final(url) (where an
   *       address ends up: itself when it is kept or paired with nothing) } */
  const consolidation = (o) => {
    const x = o || {}; const mk = S(x.market); const dom = bare(x.domain); const arch = archivedOf(x.settings);
    const lads = arr(x.ladders).filter(r => !arch.has(S(r.ladder_id))); const logs = arr(x.logs);
    const pages = sitePages(arr(x.pages), logs, lads, x); const ctx = { pages, logs, ladders: lads };
    const M = measuresOf({ pages: arr(x.pages), index: x.index, metrics: x.metrics });
    // K4: done pairs (the step's own check, a ladder row's done_at)
    const done = []; const doneFrom = new Set();
    const addDone = (d, kw) => { const f = S(d.from), t = S(d.to); if (!f || !t || key(f) === key(t) || doneFrom.has(key(f))) return; doneFrom.add(key(f)); done.push({ from: f, to: t, kind: S(d.kind) || 'improved_elsewhere', keyword: S(d.keyword) || S(kw), at: S(d.at || d.done_at), done: true }); };
    for (const d of arr(x.done)) addDone(d, '');
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && typeof c === 'object' && S(c.done_at)) addDone(c, r.keyword);
    const live = (u) => { const k = key(u); return !!k && !doneFrom.has(k) && !isHome(u) && onSite(u, dom) && liveOf(u, ctx).live !== false; };
    const known = pages.filter(p => !goneSt(status(p))).map(p => ({ url: S(p.url), title: S(p.title || p.h1) }));
    const origOf = (u) => { const c = LRU.copyOf(u, known); const a = c ? abs(c, u) : ''; return a && key(a) !== key(u) && live(a) ? a : ''; };
    // the searches each address answers by our records
    const F = new Map();
    const fact = (u) => { const k = key(u); let f = F.get(k); if (!f) { f = { url: S(u), k, searches: [], ours: false, at: '' }; F.set(k, f); } return f; };
    const addSearch = (f, kw, market, byLadder) => { if (!S(kw)) return; const was = f.searches.find(z => low(z.kw) === low(kw) && z.market === S(market));
      if (was) { was.ladder = was.ladder || !!byLadder; return; } f.searches.push({ kw: S(kw), market: S(market), ladder: !!byLadder }); };
    // a content-log page's market: its ladder's own country (a Pakistan ladder's page is a Pakistan search), else the website's
    const ladMarket = new Map(); for (const r of lads) if (S(r.ladder_id) && S(r.country) && !ladMarket.has(S(r.ladder_id))) ladMarket.set(S(r.ladder_id), S(r.country));
    for (const l of logs) if (low(l.status) === 'published' && S(l.published_url) && S(l.keyword)) { const f = fact(l.published_url); f.ours = true; addSearch(f, l.keyword, ladMarket.get(S(l.ladder_id)) || mk, false);
      const t = S(l.published_at); if (t && (!f.at || t < f.at)) f.at = t; }
    for (const r of lads) if (S(r.target_url) && S(r.keyword) && !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists))) {
      const f = fact(r.target_url); if (low(r.status) === 'published') f.ours = true; addSearch(f, r.keyword, S(r.country) || mk, true); }
    // a pair a ladder row stored as "the same search" (a page a publish check found by its title, say) keeps both pages in the row's search, so
    // every reader that has the rows sees the same group; o.also: [{ url, keyword }] pages a caller found answer a search (the same use)
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && S(c.kind) === 'same_search' && !S(c.done_at) && S(r.keyword)) for (const u of [c.from, c.to]) if (isUrl(u)) addSearch(fact(u), r.keyword, S(r.country) || mk, true);
    for (const a0 of arr(x.also)) if (isUrl(a0.url) && S(a0.keyword)) addSearch(fact(a0.url), a0.keyword, S(a0.market) || mk, false);
    // CR26 final round (REVIEW_VERIFY N3, owner decision L9): a pair the client chose to keep as two pages ("Keep it as a separate page" on the
    // publish check: the content-log row of the new page records kept_separate_from = the page it stands beside) is never paired by this rule,
    // now or later: no same-search step and no "improved elsewhere" move between the two (a copy address can never be kept: it is refused)
    const sepPair = new Set(); for (const l of logs) { const a = S(l.published_url), b = S(l.kept_separate_from); if (isUrl(a) && isUrl(b) && key(a) !== key(b)) { sepPair.add(key(a) + '|' + key(b)); sepPair.add(key(b) + '|' + key(a)); } }
    const keptApart = (u, v) => sepPair.has(key(u) + '|' + key(v));
    const sameS = (a, b) => !otherMarket(a.market, b.market) && same(a.kw, b.kw, { market: S(a.market) || S(b.market) || mk, serps: x.serps });
    const shares = (f, g) => f.searches.some(a => g.searches.some(b => sameS(a, b)));
    // the ladder's planned / improved pages (K2's third criterion) and every address the decision touches (K1's copies)
    const planned = new Set(); for (const r of lads) if (!BAD_ROW.includes(low(r.status))) { if (S(r.target_url)) planned.add(key(r.target_url)); const iu = improvesRow(r); if (iu) planned.add(key(iu)); }
    const impOf = (u) => { const v = (M.get(key(u)) || {}).imp; return v == null ? 0 : v; };
    const idxOf = (u) => ((M.get(key(u)) || {}).indexed === true ? 1 : 0);
    const ageOf = (u) => { const f = F.get(key(u)); return f && f.ours ? (f.at || '9') : ''; };   // a page that is not ours was there before ours
    /** why `keep` is kept over `other`, in plain words (the first criterion of K2 that tells them apart) */
    const reasonOf = (keep, other) => impOf(keep.url) !== impOf(other.url) ? 'Google shows it more (' + impOf(keep.url) + ' impressions in 28 days, ' + impOf(other.url) + ' for ' + pathText(other.url) + ')'
      : idxOf(keep.url) !== idxOf(other.url) ? 'Google has it in search and not ' + pathText(other.url)
      : planned.has(key(keep.url)) !== planned.has(key(other.url)) ? 'it is the page your keyword ladder plans for this search' : 'it is the older page';
    const order = (a, b) => (impOf(b.url) - impOf(a.url)) || (idxOf(b.url) - idxOf(a.url)) || ((planned.has(key(b.url)) ? 1 : 0) - (planned.has(key(a.url)) ? 1 : 0)) || cmp(ageOf(a.url), ageOf(b.url)) || cmp(key(a.url), key(b.url));
    // K3's facts: improvements published at another address than the page they were meant for
    const events = [];
    const ev = (from, to, kw, at, kind) => { const f = abs(from, to); if (!S(f) || !S(to) || key(f) === key(to) || isHome(f) || isHome(to)) return; events.push({ from: f, to: S(to), kw: S(kw), at: S(at), kind: kind || 'improved_elsewhere' }); };
    for (const l of logs) if (low(l.status) === 'published' && S(l.published_url)) { const pub = S(l.published_url); const ex = S(l.existing_page_url);
      if (isUrl(ex)) { if (key(ex) !== key(pub)) ev(ex, pub, l.keyword, l.published_at); continue; }
      const slug = low(l.planned_slug).replace(/^\/+|\/+$/g, ''); if (!slug || slug.indexOf('/') >= 0 || lastSeg(pub) === slug) continue;
      const host = hostOf(pub); const fo = (LRU.pathOf(pub) || '').replace(/\/+$/, '').replace(/\/[^\/]*$/, '');
      const opts = [...new Set([fo ? host + fo + '/' + slug : '', host + '/' + slug].filter(Boolean))];
      const xa = opts.find(u => arr(x.pages).some(p => key(p.url) === key(u)) && live(u)); if (xa) ev(xa, pub, l.keyword, l.published_at); }
    for (const r of lads) if (low(r.status) === 'published' && !S(r.improves_url) && yes(r.page_exists) && isUrl(r.target_url)) { const m = S(r.target_why).match(ANSWERS_RE); if (m) ev(hostOf(r.target_url) + m[1], S(r.target_url), r.keyword, ''); }
    // the structured form a publish writes when it followed the client's move: improves_url = moved_from = the page meant, target = where it went live
    for (const r of lads) if (low(r.status) === 'published' && isUrl(r.improves_url) && key(r.improves_url) === key(r.moved_from) && isUrl(r.target_url)) ev(S(r.improves_url), S(r.target_url), r.keyword, S(r.updatedAt));
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && S(c.kind) === 'improved_elsewhere' && !S(c.done_at)) ev(S(c.from), S(c.to), r.keyword, S(c.raised_at));
    // a ladder's main page that moved off an address (Ladder_Rows.js "moved from <old>:", a blog address or a copy): the old address still opening is a move to make
    for (const r of lads) if (low(r.status) === 'published' && isUrl(r.target_url)) { const m = S(r.target_why).match(/^moved from (https?:\/\/[^\s:]+(?::\d+)?[^\s:]*):/i); if (m) ev(m[1], S(r.target_url), r.keyword, S(r.updatedAt), 'moved'); }
    events.sort((a, b) => cmp(b.at, a.at) || cmp(key(a.from), key(b.from)));
    const pairs = []; const pairOf = new Map(); const kept = new Set();
    const add = (p) => { if (pairOf.has(key(p.from))) return false; pairOf.set(key(p.from), p); pairs.push(p); return true; };
    // K2: the groups of one search (connected through shared searches), one kept page each; the rest of a group that shares no search with
    // the kept page is grouped again on its own
    const members = [...F.values()].filter(f => f.searches.length && live(f.url) && !origOf(f.url)).sort((a, b) => cmp(a.k, b.k));
    const comps = (list) => { const out = []; const seen = new Set();
      for (const f of list) { if (seen.has(f.k)) continue; const c = [f]; seen.add(f.k);
        for (let i = 0; i < c.length; i++) for (const g of list) if (!seen.has(g.k) && shares(c[i], g)) { seen.add(g.k); c.push(g); } out.push(c); }
      return out; };
    const work = comps(members);
    while (work.length) { const c = work.shift(); if (c.length < 2) continue;
      const keep = c.slice().sort(order)[0]; kept.add(keep.k);
      const into = c.filter(g => g !== keep && shares(g, keep) && !keptApart(g.url, keep.url));
      for (const g of into) { const sh = [...keep.searches.filter(a => g.searches.some(b => sameS(a, b))), ...g.searches.filter(a => keep.searches.some(b => sameS(a, b)))];
        const kw = (sh.find(z => z.ladder) || sh[0] || keep.searches[0]).kw;   // the ladder's words name the search
        add({ from: g.url, to: keep.url, kind: 'same_search', keyword: kw, at: [g.at, keep.at].sort().pop() || '', why: pathText(keep.url) + ' is kept: ' + reasonOf(keep, g) }); }
      const rest = c.filter(g => g !== keep && into.indexOf(g) < 0); if (rest.length > 1) work.push(...comps(rest)); }
    // K1: copies of the addresses this decision touches go into their originals
    const involved = new Set([...F.keys(), ...events.flatMap(e => [key(e.from), key(e.to)]), ...[...planned], ...arr(x.involve).map(u => key(typeof u === 'string' ? u : (u || {}).url))].filter(Boolean));
    for (const p of pages.slice().sort((a, b) => cmp(key(a.url), key(b.url)))) { const u = S(p.url); if (!live(u)) continue; const og = origOf(u); if (!og) continue;
      if (!involved.has(key(og)) && !involved.has(key(u))) continue;
      const fo = F.get(key(og)), fc = F.get(key(u)); const evK = events.find(e => [key(e.from), key(e.to)].some(k => k === key(og) || k === key(u)));
      const kw = ((fo && fo.searches[0]) || (fc && fc.searches[0]) || {}).kw || (evK ? evK.kw : '');
      const holds = !!(fc && fc.ours) || events.some(e => key(e.to) === key(u));
      // CR26 U1 (INV_B #6, devaicon.com 2026-11-26): the copy's text goes onto the original only when it was written for the original's OWN
      // search (SP.mayRefresh's same-search answer). devaicon's "-2" holds text written for "ai app development" (a new title and heading)
      // while /services/ai-app-development-companies is the page for "ai app development companies": putting that text there rewrites the
      // page for another search. Then the copy is only redirected, the original keeps its own title and heading, and only the sections that
      // fit its search move (other_text: the copy's search, keep_search: the original's).
      const copyKw = (() => { const ls = logs.filter(l => low(l.status) === 'published' && key(l.published_url) === key(u) && S(l.keyword)).sort((a, b) => S(b.published_at).localeCompare(S(a.published_at)));
        if (ls.length) return S(ls[0].keyword); const r0 = lads.find(r => key(r.target_url) === key(u) && S(r.keyword)); return r0 ? S(r0.keyword) : ''; })();
      const ow = holds && copyKw ? ownerOf(og, { ladders: lads, logs, market: mk, serps: x.serps, settings: x.settings }) : null;
      const forOrig = !ow || same(copyKw, ow.search, { market: S(ow.market) || mk, serps: x.serps });
      add({ from: u, to: og, kind: 'copy', keyword: kw, at: (fc && fc.at) || '', why: pathText(u) + ' is a copy of ' + pathText(og),
        ...(holds && forOrig ? { improved: true } : {}), ...(holds && !forOrig ? { other_text: copyKw, keep_search: ow.search } : {}) }); }
    // K3: an improvement published elsewhere follows the client's move, unless the K2 / K1 answer says otherwise
    for (const e of events) {
      if (pairOf.has(key(e.from)) || !live(e.from) || !live(e.to) || origOf(e.to) || kept.has(key(e.from)) || pairOf.has(key(e.to)) || keptApart(e.from, e.to)) continue;
      const fx = F.get(key(e.from)), fy = F.get(key(e.to));
      // the page meant answers a search of its own (another ladder row's page, our page for another search): never redirected for this one
      if (fx && fx.searches.length && !(fy && shares(fx, fy)) && !fx.searches.some(z => sameS(z, { kw: e.kw, market: '' }))) continue;
      add({ from: e.from, to: e.to, kind: e.kind, keyword: e.kw, at: e.at, why: e.kind === 'moved' ? 'the page moved from ' + pathText(e.from) + ' to ' + pathText(e.to) : 'the improved version of ' + pathText(e.from) + ' went live at ' + pathText(e.to) }); }
    // every old address points at the page finally kept (a copy whose original is itself merged goes straight to the kept page)
    const final = (u) => { let k = key(u), out = S(u); for (let i = 0; i < 10 && pairOf.has(k); i++) { const p = pairOf.get(k); out = p.to; k = key(p.to); } return out; };
    const open = pairs.map(p => { const to = final(p.to); return key(to) !== key(p.to) ? { ...p, to, also: [p.to] } : p; }).filter(p => key(p.from) !== key(p.to))
      .sort((a, b) => cmp(b.at, a.at) || cmp(key(a.from), key(b.from)));
    return { pairs: open, done, kept: [...kept].map(k => F.get(k).url), final };
  };
  /** K1 + K2 over addresses a caller already knows answer one search -> { keep, redirect: [{ from, why }], why } */
  const keptPage = (urls, o) => { const x = o || {}; const list = [...new Set(arr((urls || []).map(u => ({ url: S(typeof u === 'string' ? u : (u || {}).url) }))).map(u => u.url).filter(Boolean))];
    if (!list.length) return { keep: '', redirect: [], why: '' };
    const kw = S(x.keyword) || '__one_search__';
    const c = consolidation({ ...x, ladders: arr(x.ladders), logs: [...arr(x.logs), ...list.map(u => ({ keyword: kw, status: 'published', published_url: u, published_at: '' }))], involve: list });
    const fin = list.map(u => c.final(u)); const keep = fin.find((u, i) => key(u) === key(list[i])) || fin[0];
    const redirect = list.filter(u => key(u) !== key(keep)).map(u => { const p = c.pairs.find(q => key(q.from) === key(u)); return { from: u, why: p && p.kind === 'copy' ? 'a copy of ' + pathText(p.to) : 'the same search as ' + pathText(keep) }; });
    return { keep, redirect, why: list.length > 1 ? pathText(keep) + ' is kept: ' + (impKept(keep, x) ? 'Google shows it most' : 'the page this search keeps by our rule') : '' }; };
  const impKept = (u, o) => { const v = (measuresOf(o || {}).get(key(u)) || {}).imp; return v != null && v > 0; };

  /** THE page action. o: { keyword, market, home, domain, ladder_id, ladder_rung, ladder_target_url, existing_page_url, ladder_row, pages
   *  (the inventory, or SP.sitePages / SM.pages of siteModel), logs (content log), ladders (ladder rows), choice ('new' = a separate page
   *  chosen on purpose), moves ([{ from, to }], the site's permanent redirects), source ('ai' for an AI question run), settings, serps, index,
   *  metrics, done, automatic (true: a run no person started; only then may the page move to one stronger for this search, LR28 E) }
   *  -> { action: 'improve' | 'new', url (where the page is written), existing_url ('' for new), source ('named' | 'ladder' | 'own_page' | ''),
   *       live (liveOf of the address decided on), copies [{ url, of }], moved { from, to, why } | null, adopted { url, keyword, why } | null,
   *       consolidate [{ from, to, kind: 'copy' | 'same_search' | 'improved_elsewhere' }] (SP.consolidation's pairs that concern this page),
   *       owner_refused { url, search, why } | null, ladder_row (found or given), why (plain words) }
   *  CR23 fix round: the page decided on is the one SP.consolidation keeps for the search (ADDENDUM 3), and every candidate (named, the
   *  ladder's, adopted) goes through SP.mayRefresh (REVIEW_ENGINE H2): a page another search owns is never rewritten, the run writes a page of
   *  its own and says why. */
  const pageAction = (o) => {
    const x = o || {}; const kw = S(x.keyword); const mk = S(x.market);
    const logs = arr(x.logs), lads = arr(x.ladders);
    const pages = sitePages(arr(x.pages), logs, lads, x);
    const ctx = { pages, logs, ladders: lads };
    const row = (x.ladder_row && typeof x.ladder_row === 'object') ? x.ladder_row : rowFor(lads, x.ladder_id, kw, x.ladder_rung, mk);
    const T = S(x.ladder_target_url) || S(row && row.target_url);
    const named = S(x.existing_page_url); const choiceNew = low(x.choice) === 'new';
    const X0 = !named && row ? improvesRow(row) : '';
    const cons = consolidation({ ...x, pages: arr(x.pages), logs, ladders: lads, involve: [named, T, X0].filter(Boolean) });
    const ownO = { ladders: lads, logs, market: mk, serps: x.serps, settings: x.settings, source: S(x.source) };
    const origOf = (u) => { const c = copyOf(u, pages); return c && liveOf(c, ctx).live !== false ? c : ''; };
    let improve = '', source = '', moved = null, why = '';
    if (named) {
      const orig = origOf(named); improve = orig || named; source = 'named';
      if (orig) moved = { from: named, to: orig, why: pathText(named) + ' is a copy of ' + pathText(orig) + ': the original page is improved and the copy should point to it' };
      why = moved ? moved.why : 'the page you named, ' + pathText(named) + ', is improved';
    } else if (T && !isHome(T)) {
      // the ladder's page: its own address when it is a live page (or the row says it exists); a copy improves its original; a page that moved
      // permanently improves its destination; else (its address is not live) the page the row was planned to improve, when that is live
      const lv = liveOf(T, ctx); const exists = !!row && yes(row.page_exists) && key(row.target_url) === key(T);
      const orig = origOf(T);
      const mv = lv.live === false ? arr(x.moves).find(m => key(m.from) === key(T) && hostOf(m.to) && bare(hostOf(m.to)) === bare(hostOf(T)) && liveOf(m.to, ctx).live !== false) : null;
      if (orig) { improve = orig; source = 'ladder'; moved = { from: T, to: orig, why: pathText(T) + ' is a copy of ' + pathText(orig) + ', a page your website already has: the original is improved, never the copy' }; why = moved.why; }
      else if (lv.live === true || (lv.live === null && (lv.ok || exists))) { improve = T; source = 'ladder'; why = 'your page ' + pathText(T) + ' already answers this search, so it is improved, not written again'; }
      else if (mv) { improve = S(mv.to); source = 'ladder'; moved = { from: T, to: improve, why: pathText(T) + ' now redirects to ' + pathText(improve) + ': that page is improved' }; why = moved.why; }
      else if (X0 && !isHome(X0) && key(X0) !== key(T) && liveOf(X0, ctx).live !== false) { const o2 = origOf(X0); improve = o2 || X0; source = 'ladder'; why = 'your page ' + pathText(improve) + ' already answers this search, so it is improved, not written again'; }
    } else if (X0 && !isHome(X0) && liveOf(X0, ctx).live !== false) { const o2 = origOf(X0); improve = o2 || X0; source = 'ladder'; why = 'your page ' + pathText(improve) + ' already answers this search, so it is improved, not written again'; }
    // rule 3 (ADOPT): our own published pages of the same search (the search each page belongs to, never a refresh's keyword: H2 a)
    const own = sameSearchOwn(kw, { ...x, pages, logs, ladders: lads, skip: [improve, T, X0] });
    let adopted = null;
    if (!improve && own.length) { const best = own.map(p => p.url).map(u => cons.final(u)).find(u => liveOf(u, ctx).live !== false) || own[0].url; const p = own.find(q => key(q.url) === key(best)) || own[0];
      adopted = { url: best, keyword: p.keyword, why: 'your page ' + pathText(best) + ' (written for "' + p.keyword + '") already answers this search, so it is improved rather than a second page written' }; }
    if (adopted && !choiceNew) { improve = adopted.url; source = 'own_page'; why = adopted.why; }
    // ADDENDUM 3: a page the consolidation merges into another page of its search improves that page (the kept one), never itself
    if (improve) { const f = cons.final(improve); if (key(f) !== key(improve) && liveOf(f, ctx).live !== false) { const pr = cons.pairs.find(p => key(p.from) === key(improve)) || {};
      moved = { from: improve, to: f, why: pr.kind === 'copy' ? pathText(improve) + ' is a copy of ' + pathText(f) + ': the original is improved, never the copy'
        : pathText(improve) + ' and ' + pathText(f) + ' answer the same search and ' + S(pr.why || (pathText(f) + ' is kept')) + ', so ' + pathText(f) + ' is improved' };
      why = moved.why; improve = f; } }
    // LR28 E (section 212, devaicon content logs 76 / 78 / 79): the page improved is the page that HOLDS the search by the one rule the last
    // check also asks (SP.searchHolder: the pages the title rule finds and this page; the page Google shows most first, then indexed, then the
    // ladder's planned page, the title words only as a tie-break; a page another search owns is never one). The cadence sent the folder page
    // /capabilities/open-edx-services (indexed, 22 impressions) and the last check held it against its child page (not indexed, 0
    // impressions) by title words: now both keep the folder page and the child is advice. When another page holds the search (a named
    // address that now redirects, an AI refresh of the home page, a page Google shows more), that page is improved at its own address.
    // Same rows, same answer, so the last check cannot contradict the plan. Without the DUP kit in scope (the app's copy) nothing changes.
    let search_page = null, search_holder = null;
    if (improve && !choiceNew && typeof DUP === 'object' && DUP && typeof DUP.targets === 'function') {
      const dt = DUP.targets(kw, arr(x.pages), { self: [T].filter(Boolean), self_aware: true, market: mk, max: 10 });
      search_holder = SP.searchHolder({ keyword: kw, improving: improve, targets: dt.targets, self: [T].filter(Boolean), pages: arr(x.pages), logs, ladders: lads, settings: x.settings, market: mk, serps: x.serps,
        index: x.index, metrics: x.metrics, source: S(x.source), domain: x.domain });
      const h = search_holder.keep;
      // REVIEW H2 (2026-11-28): the decision never changes under the client. A page a person named (Write now, the app, the form) and the
      // ladder's own page are kept, unless that page cannot be used (gone, redirected, a copy, the home page, another search's page: not a
      // candidate). Only a fully automatic run (cadence, tracker, AI ranking: o.automatic) moves to another page, and only when that page is
      // strictly stronger FOR THIS SEARCH (search_holder.above). The last check holds on the same rule, so the two still agree.
      const unusable = !search_holder.improving_candidate;
      const ladderOwn = !!T && key(T) === key(improve);
      const mayMove = unusable || (x.automatic === true && !ladderOwn && search_holder.above.some(c => key(c.url) === key(h)));
      if (h && mayMove && key(h) !== key(improve) && key(cons.final(h)) === key(h) && liveOf(h, ctx).live !== false) {
        search_page = { from: improve, to: S(h), why: pathText(h) + ' is your page for this search (' + (search_holder.keep_why || 'its title and address carry it') + '), so it is improved at its own address and ' + pathText(improve) + ' stays as it is' };
        why = search_page.why; improve = S(h); source = 'search_page'; } }
    // R2 / H2 b: the page decided on must belong to this search (or to no other)
    let owner_refused = null;
    if (improve && !choiceNew) { const mr = mayRefresh(improve, kw, ownO); if (!mr.ok) { owner_refused = { url: improve, search: mr.owner ? mr.owner.search : '', why: mr.why }; improve = ''; source = ''; moved = null; } }
    let url = improve || (T && !isHome(T) && liveOf(T, ctx).live !== true && !owner_refused ? T : '');
    let action = improve ? 'improve' : 'new';
    if (choiceNew && improve) { action = 'new'; const keep = improve; url = newAddress(x.home, kw, T || keep, pages);
      why = 'you chose a separate page' + (url ? ' at ' + pathText(url) : '') + '; ' + pathText(keep) + ' stays as it is (two pages for one search compete, so consider pointing one to the other later)'; improve = ''; source = ''; }
    else if (owner_refused) { const near = T || owner_refused.url; const planned0 = T && !isHome(T) && liveOf(T, ctx).live !== true && key(T) !== key(owner_refused.url) ? T : '';
      url = planned0 || newAddress(x.home, kw, near, pages); why = owner_refused.why.replace(/^it would/, 'improving that page would') + (url ? ' (' + pathText(url) + ')' : ''); }
    else if (!improve) why = url ? 'a new page at ' + pathText(url) : 'a new page';
    const target = improve || url;
    // the consolidation steps that concern this page: the pages merged into it (copies first), and the page itself when it is a copy
    const consolidate = []; const seen = new Set();
    const push = (p) => { const k = key(p.from) + '>' + key(p.to); if (seen.has(k)) return; seen.add(k); consolidate.push({ from: S(p.from), to: S(p.to), kind: p.kind, ...(p.improved ? { improved: true } : {}), ...(p.other_text ? { other_text: p.other_text, keep_search: p.keep_search } : {}) }); };
    const keptT = target ? cons.final(target) : '';
    // the addresses this run is about: its own page, the ladder's address, the page it was meant for, and every page we published for this
    // search (a copy of one of them stays this row's step every cycle: devaicon row 53's "-2")
    const mineAll = ownPages(logs, lads, x).filter(p => p.kind === 'published' && same(kw, p.keyword, { market: p.market || mk, serps: x.serps })).map(p => p.url);
    const about = new Set([target, T, X0, named, moved && moved.from, ...mineAll].filter(Boolean).map(key));
    for (const p of cons.pairs.filter(p => p.kind === 'copy')) if ((target && key(p.to) === key(keptT)) || about.has(key(p.from))) push(p);
    for (const p of cons.pairs.filter(p => p.kind !== 'copy')) if ((target && key(p.to) === key(keptT)) || about.has(key(p.from))) push(p);
    // a separate page chosen on purpose keeps the advice about the page it stands beside
    if (choiceNew) for (const p of own) if (target && key(p.url) !== key(target)) push({ from: target, to: cons.final(p.url), kind: 'same_search' });
    const copies = consolidate.filter(c => c.kind === 'copy').map(c => ({ url: c.from, of: c.to }));
    return { action, url, existing_url: improve, source, live: target ? liveOf(target, ctx) : { live: null, ok: false, by: '', http_status: 0, status_at: '' }, copies, moved,
      adopted, consolidate, owner_refused, ladder_row: row ? { ladder_id: S(row.ladder_id), keyword: S(row.keyword), rung: Number(row.rung) || 0, target_url: S(row.target_url), page_exists: yes(row.page_exists), status: S(row.status) } : null,
      choice: choiceNew ? 'new' : '', search_page, search_holder: search_holder ? { keep: search_holder.keep, keep_why: search_holder.keep_why, below: search_holder.below.map(c => c.url), other_search: search_holder.other_search } : null, why };
  };
  /** one plain line per consolidation step, for a report */
  // CR26 U1 (INV_B #6): a copy holding text written for another search is only redirected; the original keeps its own title and heading
  const consolidateText = (c) => arr(c).map(s => s.kind === 'copy' ? (s.other_text
      ? pathText(s.from) + ' is a copy of ' + pathText(s.to) + ': redirect ' + pathText(s.from) + ' to ' + pathText(s.to) + ' (301). Keep the title and main heading of ' + pathText(s.to) + ' (its search is "' + S(s.keep_search) + '") and move only the sections that fit that search'
      : pathText(s.from) + ' is a copy of ' + pathText(s.to) + ': ' + (s.improved ? 'put its new text on ' + pathText(s.to) + ', then ' : '') + 'redirect it there (301) so one page answers the search')
    : s.kind === 'improved_elsewhere' ? 'the improved version of ' + pathText(s.from) + ' is live at ' + pathText(s.to) + ': redirect ' + pathText(s.from) + ' there (301) so one page answers the search'
    : pathText(s.from) + ' answers the same search as ' + pathText(s.to) + ': merge what it adds into ' + pathText(s.to) + ' and redirect it there (301)');
  // the app's names for the one same-search rule (LRU.sameSearch / LRU.marketKey, never a second copy) and the freshness the kit reads
  const FRESH_DAYS = 14;
  return { FRESH_DAYS, MARKET_WORDS: LRU.CFG.market_words, sameSearch: (a, b, market) => LRU.sameSearch(a, b, market), marketKey: (k, market) => LRU.marketKey(k, market), ownPages, sitePages, siteModel, liveOf, copyOf, improvesOf, rowFor, sameSearchOwn, pageAction, consolidateText, serpIndex, serpSame, same, ownerOf, mayRefresh, consolidation, keptPage, measuresOf, isAiSource };
})();

// ---- CR26 (2026-11-26, devaicon.com "the tool writes the page and after some time says we should improve it"; build section 207, contract C1) ----
// ONE settle rule for every path that advises or starts an improve / rewrite / refresh of a page. Production: the Rank Tracker told devaicon to
// "improve" /services/ai-development-companies 13 days after we published it (grade 100), and techand's ERP guide was offered for a paid refresh
// 7 days after our own striking refresh rewrote it. Four windows existed (28 / 60 / 90 days), keyed by keyword or by URL, and the rung step and
// the app's cards had none. The rule (owner decision O1):
//   a page changed by us or published (ANY keyword: the content log by address, a copy "-2" / "-copy" counted as its original, the address after
//   SP.consolidation when the caller passes it; an improvement the client published, seo_index_pages.improved_at) is SETTLING for at least
//   SETTLE.min_days (28) AND until Google crawled it after the change (seo_index_pages.last_crawl), at most SETTLE.max_days (56). With no index row
//   (Search Console not connected, a page the daily check has not read yet) the 28 days alone apply. A new version of the page that is written and
//   waiting to be published also holds it, until it is published or SETTLE.max_days after it was written (a run writing it right now: 12 hours).
//   A draft that failed its quality check (not_ready) never holds it: fixing that draft is the advice (O1 exception, CR26 fix round H1).
// While settling, no path advises or starts an improvement of that address; the card says until when, with the facts (days, indexed, last crawl,
// impressions, position, internal links in). The O1 exceptions: a broken / noindex / blocked page (the index row) and a draft that failed its
// quality check are answered here (never settling); a wrong market stays the caller's. Pure: the clock is ctx.now, no table, no network, no URL constructor.
// ctx: { logs (content log rows), ladders (ladder rows), index_rows (seo_index_pages rows), now (ISO or ms), consolidation (SP.consolidation's
// answer: its final() maps an address to the page kept), position (the page's position for its search, 0 = not in the top 50, optional) }
// -> { settling, until 'YYYY-MM-DD' | '' (only when not settling), since 'YYYY-MM-DD' | '', changed_by 'publish' | 'improve' | 'refresh_written' | '',
//      facts { days, indexed, last_crawl, impressions, position, links_in }, why, needs_fix 'broken' | 'noindex' | 'blocked' | '' (a page Google
//      cannot use as our last read after the change saw it: never settling), waiting { keyword, status, started_at, url } | null }
SP.SETTLE = { min_days: 28, max_days: 56, writing_hours: 12 };
SP.settle = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  const key = (u) => LRU.urlKey(u);
  const DAY = 864e5;
  const ts = (v) => { if (typeof v === 'number') return v; const t = Date.parse(S(v)); return Number.isFinite(t) ? t : NaN; };
  const iso = (t) => (Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : '');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const human = (t) => { const d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const finalOf = (u, c) => { const f = c && typeof c.final === 'function' ? S(c.final(S(u))) : ''; return f || S(u); };
  const settle = (url, ctx) => {
    const x = ctx || {}; const c = x.consolidation; const cfg = SP.SETTLE;
    const now = Number.isFinite(ts(x.now)) ? ts(x.now) : Date.now();
    const target = finalOf(url, c); const k = key(target);
    const facts = { days: null, indexed: null, last_crawl: '', impressions: null, position: num(x.position), links_in: null };
    const out = { settling: false, until: '', since: '', changed_by: '', facts, why: '', needs_fix: '', waiting: null };
    if (!k) return out;
    // CR26 fix round (REVIEW_ENGINE L3): a page's title, so "/x/phase-2" beside a different "/x/phase" is not a copy of it (LRU.copyOf's title test):
    // Index coverage's read of the page, else our own live / written title from the content log
    const titleOf = (u) => { const ku = key(u); if (!ku) return '';
      const r = arr(x.index_rows).find(r => key(r.url) === ku && S(r.title)); if (r) return S(r.title);
      const l = arr(x.logs).find(l => key(l.published_url) === ku && S(l.published_title || l.planned_title)); return l ? S(l.published_title || l.planned_title) : ''; };
    const selfOf = (u) => { const s = S(u); return !!s && (key(s) === k || key(finalOf(s, c)) === k); };
    const copyOfT = (u) => { const s = S(u); if (!s) return false; const og = LRU.copyOf(s, [{ url: target, title: titleOf(target) }, { url: s, title: titleOf(s) }]); return !!og && key(og) === k; };
    // the page itself: its own address, the address it ends up at, or a copy of it ("-2" of this page counts as this page, PLAN O1)
    const isPage = (u) => selfOf(u) || copyOfT(u);
    let at = NaN, by = '', atUrl = '';
    const take = (t, b, u) => { if (Number.isFinite(t) && t <= now + DAY && (!Number.isFinite(at) || t > at)) { at = t; by = b; atUrl = S(u); } };
    // CR26 fix round (REVIEW_ENGINE H1 / REVIEW_APP M1, owner decision): a new version waiting holds the page only while it can still go live:
    //   written   until it is published or SETTLE.max_days after it was written, whichever first (an abandoned draft never holds a page for ever);
    //   started / writing   the 12 hours a run takes;
    //   not_ready (the quality check failed) NEVER holds the page: it is an O1 exception, every path keeps its "fix the draft" advice.
    let wait = null;
    for (const l of arr(x.logs)) { const st = low(l.status);
      if (st === 'published' && isPage(l.published_url)) take(ts(l.published_at) || ts(l.started_at), S(l.existing_page_url) && isPage(l.existing_page_url) ? 'improve' : 'publish', l.published_url);
      else if (S(l.existing_page_url) && isPage(l.existing_page_url) && !S(l.published_url)) { const t = ts(l.started_at); if (!Number.isFinite(t) || t > now + DAY) continue;
        const end = st === 'written' ? t + cfg.max_days * DAY : ['started', 'writing'].includes(st) ? t + cfg.writing_hours * 36e5 : NaN;
        if (Number.isFinite(end) && now < end && (!wait || t > wait.t)) wait = { t, end, status: st, keyword: S(l.keyword), url: S(l.existing_page_url) }; } }
    for (const r of arr(x.ladders)) if (low(r.status) === 'published' && isPage(r.target_url)) take(ts(r.published_at), 'publish', r.target_url);
    // CR26 fix round (REVIEW_ENGINE M5): the facts are the page's OWN index row, never a copy's (a "-2" row would lend its state and its crawl)
    const idx = arr(x.index_rows).find(r => key(r.url) === k) || null;
    // the client's improvement (Index coverage improved_at) counts when it went live at this address or at a copy of it; one published at another
    // address (improved_to) is about that address (a home page update sent elsewhere is a page of its own)
    if (idx) { const to = S(idx.improved_to); if (!to || key(to) === k || (!!LRU.pathOf(target) && copyOfT(to))) take(ts(idx.improved_at), 'improve', to || target); }
    const crawl = idx ? ts(idx.last_crawl) : NaN;
    if (idx) { const st = low(idx.state); facts.indexed = st ? st === 'indexed' : null; facts.last_crawl = iso(crawl); facts.impressions = num(idx.impressions_28d);
      facts.links_in = low(idx.linked_by) === 'unread' ? null : num(idx.linked_n); }
    const hasIdx = !!idx && (!!S(idx.state) || Number.isFinite(crawl));
    // the words of the facts, one sentence each
    const google = () => { if (!idx) return '';
      const more = [Number.isFinite(crawl) ? 'last read on ' + human(crawl) : '', facts.impressions != null ? facts.impressions + ' impressions in 28 days' : ''].filter(Boolean).join(', ');
      const base = facts.indexed === true ? 'Google has it in search' : facts.indexed === false ? 'Google has not put it in search yet' : more ? 'Google knows it' : '';
      return base ? base + (more ? ' (' + more + ')' : '') + '.' : ''; };
    const posLine = () => (facts.position == null ? '' : facts.position === 0 ? 'It is not in the top 50 for its search yet.' : facts.position > 0 ? 'It is at position ' + facts.position + ' for its search.' : '');
    // CR26 fix round (REVIEW_ENGINE L1): Index coverage reads links from the home page and the page's parent only: say what was read
    const parentOf = () => { const p = LRU.pathOf(target); const i = p.lastIndexOf('/'); return i > 0 ? p.slice(0, i) : ''; };
    const linkLine = () => (facts.links_in !== 0 ? '' : (parentOf() ? 'Neither your home page nor ' + parentOf() + ' links to it yet' : 'Your home page does not link to it yet')
      + ': a link from your related pages is the step that helps now.');
    if (Number.isFinite(at)) facts.days = Math.max(0, Math.floor((now - at) / DAY));
    // CR26 fix round (REVIEW_ENGINE L2, O1 exception): a page Google cannot use as it is needs a fix, never "give Google time"
    // (only a read made after the last change counts: a page we published at an address that answered 404 the week before is not broken; a page
    // the client keeps out of Google on purpose, Index coverage's leave_out, is no fix to make)
    const readAt = idx ? ts(idx.fetch_at) : NaN;
    if (idx && low(idx.action) !== 'leave_out' && (!Number.isFinite(at) || (Number.isFinite(readAt) && readAt >= at))) { const hs = Number(idx.http_status) || 0;
      out.needs_fix = hs >= 400 ? 'broken' : S(idx.noindex) ? 'noindex' : low(idx.robots_ok) === 'no' ? 'blocked' : '';
      if (out.needs_fix) { out.since = Number.isFinite(at) ? iso(at) : ''; out.changed_by = Number.isFinite(at) ? by : '';
        out.why = (out.needs_fix === 'broken' ? 'This page answered ' + hs + ' when we last read it'
          : out.needs_fix === 'noindex' ? 'This page tells Google not to put it in search (noindex)' : 'Your robots.txt stops Google from reading this page')
          + ': fix that first. Waiting does not help a page Google cannot use.';
        return out; } }
    // a new version waiting to be published (newer than the last change) holds the page until it is live, or until its date
    if (wait && !(Number.isFinite(at) && at >= wait.t)) {
      const writing = wait.status !== 'written';
      out.settling = true; out.changed_by = 'refresh_written'; out.since = iso(wait.t); out.until = iso(wait.end);
      out.waiting = { keyword: wait.keyword, status: wait.status, started_at: iso(wait.t), url: wait.url };
      out.why = [(writing ? 'A new version of this page is being written now (started ' + human(wait.t) + ')' : 'A new version of this page was written on ' + human(wait.t) + ' and waits to be published at ' + (wait.url || target))
        + ', so nothing else changes the page before that version is live' + (writing ? '.' : ' (at most until ' + human(wait.end) + ').'), google(), posLine()].filter(Boolean).join(' ');
      return out; }
    if (!Number.isFinite(at)) { out.why = [google(), posLine()].filter(Boolean).join(' '); return out; }
    out.since = iso(at); out.changed_by = by;
    const minU = at + cfg.min_days * DAY, maxU = at + cfg.max_days * DAY;
    const crawledAfter = Number.isFinite(crawl) && crawl >= at;
    const untilT = (!hasIdx || crawledAfter) ? minU : (now < minU ? minU : maxU);
    out.settling = now < minU || (hasIdx && !crawledAfter && now < maxU);
    const ago = ' (' + facts.days + ' day' + (facts.days === 1 ? '' : 's') + ' ago).';
    // CR26 fix round (REVIEW_ENGINE M5): a version that went live at a copy address is said as such, never "this page was improved"
    const head = atUrl && !selfOf(atUrl) ? 'A new version of this page went live at ' + (LRU.pathOf(atUrl) || atUrl) + ' on ' + human(at) + ago
      : (by === 'publish' ? 'This page was published on ' : 'This page was improved on ') + human(at) + ago;
    const notRead = hasIdx && !crawledAfter ? 'Google has not read it since that change.' : '';
    if (out.settling) { out.until = iso(untilT);
      out.why = [head, google(), notRead, posLine(), linkLine(), 'Give Google time until ' + human(untilT) + ' before changing it' + (hasIdx && !crawledAfter && untilT === minU ? ' (longer if Google has not read it again by then, at most until ' + human(maxU) + ')' : '') + '.'].filter(Boolean).join(' '); }
    else out.why = [head, google(), posLine(), linkLine()].filter(Boolean).join(' ');
    return out; };
  return settle;
})();

// ---- CR26 U1 (client report 2026-11-26, devaicon.com I1; PLAN O3, contract C2): an improve run is delivered as a new version of ITS page ----
// Production (exec 16374, content log 73): the run decided "improve /services/ai-app-development-companies" (existing_page_url) but delivered
// the slug "ai-app-development", a new title and H1 written for "ai app development", files named ai-app-development.*, and a checklist that
// said "Keep the slug" and "Publish it at ...". Nothing said "replace that page's text". The client created a new page, the CMS made it
// ".../ai-app-development-companies-2", and the site had two pages for one search. The rule, one place for the engine and the app:
//   * an improve run keeps the page's address: its slug is the last segment of the improved page's path, never the keyword's;
//   * the title and H1 may be improved but keep the search the page belongs to (SP.ownerOf; the run's keyword when no search owns it);
//   * every delivered artifact says "This is a new version of <url>. Replace that page's text; do not create a new page."
// updateTarget(keyword, ctx) -> { url, path, slug, previous_title, previous_h1, owner_search } | null (null: a new page).
// ctx: { url (the page this run improves, as the run decided it), read: { title, h1 } (what this run read on the page), pages (the inventory),
//        logs (content log), ladders (ladder rows), settings, market, domain }
SP.UPDATE_LINE = (url) => 'This is a new version of ' + String(url || '').trim() + '. Replace that page\'s text; do not create a new page.';
SP.updateTarget = (keyword, ctx) => {
  const x = ctx || {}; const S = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const url = S(x.url); if (!/^https?:\/\/[^\s\/]+/i.test(url)) return null;
  const path = (url.replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '')) || '/';
  const segs = path.split('/').filter(Boolean); const slug = segs.length ? segs[segs.length - 1] : '';
  const k = LRU.urlKey(url); const rows = (v) => (Array.isArray(v) ? v : []).filter(r => r && typeof r === 'object');
  // the page as it is: what this run read on it first, else the inventory (with our own published pages in it: their live title / heading)
  const inv = SP.sitePages(rows(x.pages), rows(x.logs), rows(x.ladders), { domain: x.domain }).find(p => LRU.urlKey(p.url) === k) || {};
  const read = x.read && typeof x.read === 'object' ? x.read : {};
  const ow = SP.ownerOf(url, { ladders: rows(x.ladders), logs: rows(x.logs), settings: rows(x.settings), market: S(x.market) });
  return { url, path, slug, previous_title: S(read.title || inv.title).slice(0, 300), previous_h1: S(read.h1 || inv.h1).slice(0, 300), owner_search: S((ow && ow.search) || keyword) };
};
// does a title / main heading keep a search? (LRU.keepsSearch: one rule, also in Content QA, which carries the ladder rules kit)
SP.keepsSearch = (text, search, market) => LRU.keepsSearch(text, search, market);
// ---- LR28 E (2026-11-28, build section 212; devaicon.com Issues-4 #4, content logs 76 / 78 / 79): ONE answer to "which page holds this search" ----
// The plan (SP.pageAction) and the last check (Originality Check) asked two rules: the plan trusted the page it was sent to, the last check
// held any page whose title carried the search's words. Content log 79 improved the folder page /capabilities/open-edx-services (indexed,
// 22 impressions) and was held against its child page (not indexed, 0 impressions); 76 improved a page with 838 impressions and was held
// against one with 559; 78 was held against our guide written for ANOTHER search ("crm service provider in uae"). Now both ask this:
//   candidates: the pages the title rule finds (DUP.targets, handed in as `targets`) and the page being improved (`improving`); a page that
//               is gone, a copy, the home page, or a page another search owns (SP.mayRefresh: other_search / other_market) is not one;
//   order:      Google's evidence FOR THIS SEARCH (review H2): the impressions, then the clicks, then the best position of the page's own
//               Search Console queries that are this search; on a tie the page being improved wins (review H1), then the ladder's planned
//               page; the title words only break what is left, then the address.
// -> { keep, keep_why, candidates: [{ url, title, impressions, clicks, position, planned, plain, weighted, improving }], above: [pages
//      strictly stronger than `improving` for this search: the only ones that may hold it], below: [the rest: advice, never a hold],
//      other_search: [{ url, search }], improving_candidate (false: the page improved is home / gone / a copy / another search's page, and
//      the caller keeps its old rule: review M1) }. Pure; no DUP inside (the caller runs it).
// o: { keyword, improving, targets (DUP.targets(...).targets), self ([urls], the ladder's own page), pages, logs, ladders, settings, market,
//      serps, index, metrics, source, domain }
SP.searchHolder = (o) => {
  const x = o || {}; const S = (v) => String(v == null ? '' : v).trim();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(r => r && typeof r === 'object');
  const key = (u) => LRU.urlKey(u); const kw = S(x.keyword); const mk = S(x.market);
  const isHome = (u) => /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(LRU.pathOf(u));
  const pages = SP.sitePages(arr(x.pages), arr(x.logs), arr(x.ladders), { domain: x.domain });
  const ctx = { pages, logs: arr(x.logs), ladders: arr(x.ladders) };
  const own = { ladders: arr(x.ladders), logs: arr(x.logs), settings: arr(x.settings), market: mk, serps: x.serps, source: S(x.source) };
  const planned = new Set(); for (const r of arr(x.ladders)) { if (S(r.target_url)) planned.add(key(r.target_url)); if (S(r.improves_url)) planned.add(key(r.improves_url)); }
  for (const u of (Array.isArray(x.self) ? x.self : [])) if (S(u)) planned.add(key(u));
  // REVIEW H2 (2026-11-28): Google's evidence FOR THIS SEARCH, never the page's total: the Search Console queries of the page that are this
  // search (LRU.sameSearch, the market's own country words ignored) or carry every word of it of 3 letters or more (a plural counts)
  const toks = (t) => S(t).toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').split(' ').filter(w => w.length > 2);
  const mWords = new Set(((LRU.CFG.market_words || {})[S(mk).length === 2 ? S(mk).toUpperCase() : ''] || []).flatMap(w => toks(w)));
  const kwT = toks(kw).filter(w => !mWords.has(w));
  const hasW = (set, w) => set.has(w) || set.has(w + 's') || (w.endsWith('s') && set.has(w.slice(0, -1)));
  // re-review N1: the word cover needs two words or more left after the country words; with one word left ("crm" of "crm uae") only the
  // search itself counts (a query that is that word, the country words aside), never every query that contains it ("what is crm software")
  const isThis = (q) => { const t = S(q); if (!t) return false; if (LRU.sameSearch(t, kw, mk)) return true; const qt = toks(t).filter(w => !mWords.has(w));
    if (kwT.length >= 2) { const qs = new Set(qt); return kwT.every(w => hasW(qs, w)); }
    return kwT.length === 1 && qt.length === 1 && hasW(new Set(qt), kwT[0]); };
  const qOf = (p) => { if (Array.isArray(p.queries)) return p.queries; try { const a = JSON.parse(S(p.queries_json) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const stats = new Map();
  for (const p of arr(x.pages)) { const k = key(p.url); if (!k) continue; let imp = 0, clicks = 0, pos = 0;
    for (const q of qOf(p)) { if (!q || !isThis(q.query || q.keyword)) continue; imp += Number(q.impressions) || 0; clicks += Number(q.clicks) || 0; const ps = Number(q.position) || 0; if (ps > 0 && (!pos || ps < pos)) pos = ps; }
    const was = stats.get(k); if (!was || imp > was.imp || (imp === was.imp && clicks > was.clicks)) stats.set(k, { imp, clicks, pos }); }
  const st = (u) => stats.get(key(u)) || { imp: 0, clicks: 0, pos: 0 };
  const out = { keep: '', keep_why: '', candidates: [], above: [], below: [], other_search: [], improving_candidate: false };
  const seen = new Set(); const imK = key(x.improving);
  const add = (url, title, plain, weighted) => { const k = key(url); if (!k || seen.has(k)) return; seen.add(k);
    if (isHome(url) || SP.liveOf(url, ctx).live === false || SP.copyOf(url, pages)) return;
    // a page another search owns is not a page of this search, the page this run was sent to included (the plan then refuses it anyway: techand log 71)
    { const mr = SP.mayRefresh(url, kw, { ...own, market: mk }); if (!mr.ok && ['other_search', 'other_market'].includes(mr.how)) { out.other_search.push({ url: S(url), search: mr.owner ? S(mr.owner.search) : '' }); return; } }
    const g = st(url);
    out.candidates.push({ url: S(url), title: S(title), impressions: g.imp, clicks: g.clicks, position: g.pos, planned: planned.has(k), plain: Number(plain) || 0, weighted: Number(weighted) || 0, improving: k === imK }); };
  // REVIEW H1: the title rule's own entry for the page being improved is kept (targets first), the page alone only when the rule did not list it
  for (const t of arr(x.targets)) add(t.url, t.title, t.keyword_words_shared_pct, t.weighted_pct);
  if (S(x.improving)) add(x.improving, '', 0, 0);
  // order: impressions for this search, clicks for it, its best position (only when both have one); on a tie the page being improved wins
  // (REVIEW H1), then the ladder's planned page, then the title words, then the address
  const posK = (a, b) => (a.position > 0 && b.position > 0 ? a.position - b.position : 0);
  const order = (a, b) => (b.impressions - a.impressions) || (b.clicks - a.clicks) || posK(a, b) || ((b.improving ? 1 : 0) - (a.improving ? 1 : 0)) || ((b.planned ? 1 : 0) - (a.planned ? 1 : 0)) || (b.plain - a.plain) || (b.weighted - a.weighted) || (key(a.url) < key(b.url) ? -1 : key(a.url) > key(b.url) ? 1 : 0);
  out.candidates.sort(order);
  const k0 = out.candidates[0]; if (!k0) return out;
  out.keep = k0.url;
  const path = (u) => LRU.pathOf(u) || '/';
  const second = out.candidates[1];
  out.keep_why = !second ? '' : k0.impressions !== second.impressions ? 'Google shows it for this search: ' + k0.impressions + ' impressions in 28 days, ' + second.impressions + ' for ' + path(second.url)
    : k0.clicks !== second.clicks ? 'it gets the clicks for this search: ' + k0.clicks + ', ' + second.clicks + ' for ' + path(second.url)
    : posK(k0, second) ? 'it ranks higher for this search: position ' + Math.round(k0.position) + ', ' + Math.round(second.position) + ' for ' + path(second.url)
    : k0.improving ? 'it is the page this run improves, and no other page of yours does better for this search'
    : k0.planned !== second.planned ? 'it is the page your keyword ladder plans for this search' : 'its title and address carry the search';
  const at = out.candidates.findIndex(c => c.improving);
  out.improving_candidate = at >= 0;
  if (at >= 0) { out.above = out.candidates.slice(0, at); out.below = out.candidates.slice(at + 1); }
  return out;
};
const S = (v) => String(v == null ? '' : v).trim();
const now = Date.now();
const rowsOf = (name) => { try { return $(name).all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error); } catch (e) { return []; } };
const sites = rowsOf('Index Sites').filter(s => s.site_id);
const stored = rowsOf('Load Index Pages').filter(r => r.site_id && r.url);
const inventory = rowsOf('Load Pages (Index)').filter(r => r.site_id && r.url);
const watch = rowsOf('Load Page Watch (Index)').filter(r => r.site_id && r.url);
const logs = rowsOf('Load Content Log (Index)');
// the sitemap tree as the LAST round left it (N7: IX.CFG.sitemap_rounds rounds; every round's node runs, a round with nothing to read passes it on)
let smState = []; for (let r = IX.CFG.sitemap_rounds; r >= 1 && !smState.length; r--) { try { smState = $('Sitemap Read ' + r).all().map(i => i.json).filter(x => x && x.site_id); } catch (e) { smState = []; } }
const grab = (n) => { try { return $(n).all().map(i => i.json); } catch (e) { return []; } };
const saReqs = grab('Pages Query Requests').filter(q => q && !q.skip), saRes = grab('GSC Pages Query');
const saReqs2 = grab('Pages Query More').filter(q => q && !q.skip), saRes2 = grab('GSC Pages Query 2');
let smLists = []; try { smLists = $('GSC Sitemaps List').all().map(i => i.json); } catch (e) { smLists = []; }
let smReqs = []; try { smReqs = $('Sitemaps List Requests').all().map(i => i.json).filter(q => q && !q.skip); } catch (e) { smReqs = []; }
const slimStored = (r) => { const o = {}; for (const k of IX.PAGE_COLS) o[k] = r[k]; return o; };
const siteLinks = (() => { try { return $('Site Links').all().map(i => i.json).filter(x => x && x.site_id); } catch (e) { return null; } })();
const SUBMIT_KILL_OFF = 'on' === 'off';   // SEO_SITEMAP_SUBMIT=off in n8n/.env, baked at build (the per-site switch stays the primary control)
const prevOf = (s) => ({ submissions: Array.isArray(s.prev_submissions) ? s.prev_submissions : [], tree_fp: s.prev_tree_fp || null, submit_denied: s.prev_submit_denied || null });
const out = [];
for (const s of sites) {
  const mineStored = stored.filter(r => r.site_id === s.site_id);
  if (!s.gsc_connected) {
    // E14: nothing is checked, nothing is called zero: the stored rows stand, the run says why
    out.push({ json: { site_id: s.site_id, domain: s.domain, site: s, failed: false, no_access: true, why: IX.plainWhy(s.gsc_error), why_detail: S(s.gsc_error_detail || s.gsc_error), pages: mineStored.map(slimStored), take: [], reuse: [],
      submit: IX.submitPlan({ on: s.sitemap_submit === true, kill_off: SUBMIT_KILL_OFF, permission: '', property: s.gsc_property, ok: [], gsc: null, complete: false, urls: [], prev: prevOf(s), now }) } });
    continue;
  }
  try {
    const st = smState.find(x => x.site_id === s.site_id) || { urls: [], read: 0, errors: [], robots_status: 0 };
    const complete = IX.sitemapComplete(st);
    const site = { ...s, home_host: S(st.home_host) || S(s.home_host_prev) };
    // Search Console: one answer per window (page 1, and page 2 when page 1 was full); any page-1 failure = not read (nothing erased)
    const win = { truncated: {} }; let saOk = saReqs.length > 0, saWhy = saReqs.length ? '' : 'not asked';
    saReqs.forEach((q, i) => { if (q.site_id !== s.site_id) return; const r = saRes[i] || {};
      if (r.error || !(Array.isArray(r.rows) || r.rows === undefined)) { saOk = false; saWhy = saWhy || S((r.error && (r.error.message || r.error)) || 'no answer').slice(0, 160); return; }
      win[q.days] = (win[q.days] || []).concat(r.rows || []); });
    saReqs2.forEach((q, i) => { if (q.site_id !== s.site_id) return; const r = saRes2[i] || {};
      if (r.error || !Array.isArray(r.rows)) { win.truncated[q.days] = true; return; }   // the second page did not come: the window is cut
      win[q.days] = (win[q.days] || []).concat(r.rows);
      if (r.rows.length >= IX.CFG.sa_rows) win.truncated[q.days] = true; });   // 50,000 rows: the hard stop
    win.end = IX.saWindows(now)[0].end;
    const ev = IX.searchEvidence(saOk ? win : {}, site, { now });
    const li = smReqs.findIndex(q => q.site_id === s.site_id);
    // wave 2 review W2: only a real sitemaps.list answer is a reading (IX.sitemapsListOf: a `sitemap` array, or `{}` from a 200 whose body is
    // JSON - Google leaves an empty list out); an HTML / empty / error answer is "not read" (null): no "submit your sitemap" step, no PUT
    const gscSitemaps = li >= 0 && smLists.length > li ? IX.sitemapsListOf(smLists[li]) : null;
    // wave 2 (§2.1): the website's own links - Site Links (the home page + the parents), or the home page alone when that node did not run
    const sl = (siteLinks || []).find(x => x.site_id === s.site_id) || null;
    const linkIndex = sl ? (sl.index || {}) : (st.home_read ? IX.linkIndex([{ url: S(st.home_url), links: st.home_link_urls || [] }]) : null);
    const linksRead = sl ? !!sl.home_read : !!st.home_read;
    const linked = sl ? (sl.linked || []) : (st.home_read ? (st.home_link_urls || []).filter(u => !IX.isLowValue(u) && !IX.isUtility(u) && IX.depth(u) > 0) : []);
    const linkTitles = (sl && sl.titles) || {};
    const dom = IX.bare(s.domain);
    // 2026-11-05: a page the client IMPROVED (published at the address it improved) is not a page we wrote: it keeps its lane and is
    // "improved, waiting for Google" (IX.improvementsOf / IX.improveState); every other published row is ours
    const siteLogs = logs.filter(l => S(l.published_url) && (S(l.site_id) === s.site_id || IX.bare(S(l.domain)) === dom) && /^published$/i.test(S(l.status)));
    // CR23 fix round (PLAN ADDENDUM 3 K0 / K3 / K4, REVIEW_ENGINE H1): an improvement live at ANOTHER address makes the old page "moved" (a
    // redirect step) only when the one consolidation (SP.consolidation: the content log, the page inventory with its impressions, the index
    // rows' states, in the site's market) follows that move: never when the new address is itself merged into a stronger page of the same
    // search, never from or into the home page, and a move already done stays done. The app and the page run answer the same.
    const allLogs = logs.filter(l => (S(l.site_id) === s.site_id || IX.bare(S(l.domain)) === dom));
    const consIX = SP.consolidation({ pages: inventory.filter(r => r.site_id === s.site_id), index: mineStored, logs: allLogs, ladders: [], market: S(s.country), domain: s.domain });
    const followed = (i) => consIX.pairs.some(p => p.kind === 'improved_elsewhere' && IX.same(p.from, i.url) && IX.same(p.to, i.to)) || consIX.done.some(p => IX.same(p.from, i.url));
    const improved = IX.improvementsOf(siteLogs).filter(i => !i.to || followed(i));
    const isImp = (l) => S(l.existing_page_url) && IX.same(l.existing_page_url, l.published_url);   // an improvement at ANOTHER address is our new page there (lane new) and a step on the old one
    const ours = siteLogs.filter(l => !isImp(l)).map(l => ({ url: S(l.published_url), published_at: S(l.published_at) }));
    const m = IX.merge({ site, now, stored: mineStored, inventory: inventory.filter(r => r.site_id === s.site_id),
      sitemap: { read: (st.read || 0) > 0, complete, urls: st.urls || [] }, ours, improved, search: { read: saOk, by: ev.by, truncated: ev.truncated },
      watch: watch.filter(r => r.site_id === s.site_id), prev_complete: !!s.prev_complete, prev_complete_at: S(s.prev_complete_at),
      link_index: linkIndex, links_read: linksRead, linked, titles: linkTitles, unread_parents: sl ? (sl.unread_parents || []) : [], home_keys: linksRead ? (st.home_links || []) : [] });
    // wave 2 (§2.5): the sitemap submission, decided before anything is written (Sitemap Submit Requests asks; Index Run Rows records)
    const submit = IX.submitPlan({ on: s.sitemap_submit === true, kill_off: SUBMIT_KILL_OFF, permission: S(s.gsc_permission), property: s.gsc_property, site, ok: st.ok || [],
      gsc: gscSitemaps, complete, urls: st.urls || [], prev: prevOf(s), now });
    // a Site Tracker inspection of the same URL in the last 3 days is reused, not repeated
    for (const p of m.pages) { const r = IX.reuseOf(p._watch, now); if (r && (!p.inspect_at || Date.parse(p.inspect_at) < Date.parse(r.at))) p._reuse = r; }
    const quota_stop = !!s.quota_hit;
    const pl = IX.plan(m.pages, { cap: s.cap, used_today: s.used_today, now, stop: quota_stop, search_read: saOk, property: s.gsc_property });
    out.push({ json: { site_id: s.site_id, domain: s.domain, site, pages: m.pages.map(p => ({ ...p, _watch: undefined })), watch_since: m.watch_since, capped: m.capped,
      moves: m.moves, prune: m.prune, home_links: (st.home_links || []).slice(0, IX.CFG.home_links_max), robots: { status: Number(st.robots_status) || 0, text: S(st.robots_txt).slice(0, IX.CFG.robots_max) },
      take: pl.take.map(p => ({ url: p.url, bucket: p._bucket })), reuse: m.pages.filter(p => p._reuse).map(p => p.url),
      plan: { limit: pl.limit, due: pl.due, backlog_left: pl.backlog_left, by_bucket: pl.by_bucket, outside: pl.outside },
      sitemap: { read: st.read || 0, fetched: (st.fetched || []).length, urls: (st.urls || []).length, errors: (st.errors || []).slice(0, 10), capped: !!(st.capped || st.capped_sitemaps),
        complete, left: (st.next || []).length, robots_status: st.robots_status || 0, home_host: S(site.home_host),
        // wave 3 (§2.5): the dates the sitemap gives; a day nothing of it could be read keeps the last run's reading
        dates: (st.urls || []).length || complete ? { ...IX.sitemapDates(st.urls || []), read: !!complete } : (s.prev_sitemap_dates ? { ...s.prev_sitemap_dates, read: false } : { ...IX.sitemapDates([]), read: false }) },
      gsc_sitemaps: gscSitemaps, search: { read: saOk, rows: ev.rows, end: ev.end, truncated: ev.truncated, truncated_windows: ev.truncated_windows, why: saOk ? '' : saWhy },
      quota_stop, failed: false, submit, links: { read: linksRead, parents: sl ? (sl.parents || []) : [], sources: sl ? (sl.sources || []).length : (st.home_read ? 1 : 0), found: linked.length,
        suggested: sl ? (sl.suggested || []) : [], unread_parents: sl ? (sl.unread_parents || []).length : 0 }, link_titles: linkTitles } });
  } catch (e) {
    // R5 (fix wave 3): the client reads a plain reason; the exception stays in why_detail (ops: the execution, the run row's sitemaps_json.error_detail)
    out.push({ json: { site_id: s.site_id, domain: s.domain, site: s, failed: true, why: IX.PLAIN_FAIL, why_detail: 'inventory failed: ' + S(e && e.message).slice(0, 160), pages: mineStored.map(slimStored), take: [], reuse: [],
      submit: IX.submitPlan({ on: s.sitemap_submit === true, kill_off: SUBMIT_KILL_OFF, permission: '', property: s.gsc_property, ok: [], gsc: null, complete: false, urls: [], prev: prevOf(s), now }) } }); }
}
return out.length ? out : [{ json: { skip: true, reason: 'no website' } }];
