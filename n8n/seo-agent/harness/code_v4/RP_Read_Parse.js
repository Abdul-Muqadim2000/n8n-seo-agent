// ---- RST: rank protection's one rule (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C2 / C5) ----
// Inlined ONLY in the Rank Tracker, the Site Tracker and the Content Cadence through the marker the RANK_STATE marker (never in the main
// workflow: ground rule G1). The app's copy (app/shared/src/rank-state.generated.js) is written from this file by rank_state_app.py.
// Pure: no node access, no clock (callers pass `now` as an ISO string or ms), no network; n8n sandbox rules (no URL constructor, no
// Object.defineProperty / setPrototypeOf, no structuredClone).
// SKELETON by the orchestrator (switch, kill, keys, markets); package E1 adds CONFIG-driven readings, Google figures, states, diagnosis,
// choices, verdict and the tests. Packages E2 / E4 rely only on the functions marked [stable] below: never change their meaning.
const RST = (() => {
  const VERSION = 'rst-1';
  const S = (v) => (v == null ? '' : String(v)).trim();
  // ---- the switch [stable] ----
  const MODES = ['off', 'shadow', 'on'];
  const modeOf = (v) => { const m = S(v).toLowerCase(); return m === 'shadow' || m === 'on' ? m : 'off'; };
  const siteKey = (site_id) => S(site_id) + '|_site';
  const ladderKey = (site_id, ladder_id) => S(site_id) + '|' + S(ladder_id);
  // rows: seo_rank_protect rows (any sites); null = the table could not be read -> off (nothing new happens on an unread switch)
  const mode = (rows, site_id) => { if (!Array.isArray(rows)) return 'off';
    const r = rows.find(x => x && !x.error && S(x.key) === siteKey(site_id)); return r ? modeOf(r.mode) : 'off'; };
  const readCap = (rows, site_id) => { const r = (Array.isArray(rows) ? rows : []).find(x => x && S(x.key) === siteKey(site_id)) || {};
    const n = Number(r.read_cap); return S(r.read_cap) !== '' && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 40; };
  const lookAfter = (rows, site_id, ladder_id) => { const r = (Array.isArray(rows) ? rows : []).find(x => x && S(x.key) === ladderKey(site_id, ladder_id)) || {};
    const on = r.look_after === true || /^(true|1|yes|on)$/i.test(S(r.look_after)); const cap = Number(r.look_after_cap);
    return { on, cap: S(r.look_after_cap) !== '' && Number.isFinite(cap) ? Math.max(0, Math.min(4, Math.round(cap))) : 1, since: S(r.look_after_since) }; };
  // ---- the kill switch [stable]: seo_cache key `rp:kill`; null (unread) or any error row = killed (fails closed, as KI_Gate.js) ----
  const KILL_KEY = 'rp:kill';
  const killed = (cacheRows) => cacheRows == null || !Array.isArray(cacheRows) || cacheRows.some(r => r && r.error)
    || cacheRows.some(r => r && S(r.key) === KILL_KEY && /^(1|true|on|yes)$/i.test(S(r.value)));
  // shadow pays on purpose (unlike AIR): the clean readings are what the shadow weeks are for
  const mayPay = (m, kill) => !kill && (m === 'shadow' || m === 'on');
  const writes = (m) => m === 'shadow' || m === 'on';          // the RP tables only
  const clientVisible = (m) => m === 'on';                     // cards, holds, suppression, callback field
  const holds = (m) => m === 'on';                             // the cadence hold; a killed site keeps its holds (G5)
  // ---- keys [stable] ----
  const norm = (kw) => S(kw).toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
  const stateKey = (site_id, kw, loc) => S(site_id) + '|' + norm(kw) + '|' + (Number(loc) || 0);
  const readingKey = (site_id, kw, loc, day) => stateKey(site_id, kw, loc) + '|' + S(day).slice(0, 10);
  const decisionKey = (state_key, episode) => S(state_key) + '|' + S(episode);
  // url_key: no scheme, no www., host lower-cased, no query / fragment / trailing slash (host-agnostic comparison, as AIRF.urlKey)
  const urlKey = (url) => { const m = S(url).match(/^https?:\/\/([^\/?#]+)([^?#]*)/i); if (!m) return '';
    const host = m[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, ''); const path = m[2].replace(/\/+$/, '');
    return (host + path).slice(0, 300); };
  const sameUrl = (a, b) => { const x = urlKey(a); return !!x && x === urlKey(b); };
  // ---- states and their groups [stable] ----
  const STATES = ['new', 'climbing', 'holding', 'won', 'watch', 'slipping', 'lost', 'volatile', 'recovering', 'parked'];
  const HELD = ['watch', 'slipping', 'lost', 'recovering', 'parked'];   // nothing rewrites the page by itself; parallel advice suppressed
  const FELL = ['slipping', 'lost'];                                     // a confirmed fall (ladder hold, card)
  const isHeld = (state) => HELD.includes(S(state));
  const fell = (state) => FELL.includes(S(state));
  // ---- markets [stable]: DataForSEO location_code (2000 + ISO numeric) -> Search Console country (ISO alpha-3, lower case) ----
  const ALPHA3 = { 2784: 'are', 2586: 'pak', 2682: 'sau', 2634: 'qat', 2414: 'kwt', 2512: 'omn', 2048: 'bhr', 2818: 'egy', 2400: 'jor',
    2840: 'usa', 2826: 'gbr', 2356: 'ind', 2124: 'can', 2036: 'aus', 2554: 'nzl', 2372: 'irl', 2276: 'deu', 2250: 'fra', 2724: 'esp',
    2380: 'ita', 2528: 'nld', 2056: 'bel', 2756: 'che', 2040: 'aut', 2752: 'swe', 2578: 'nor', 2208: 'dnk', 2246: 'fin', 2616: 'pol',
    2620: 'prt', 2792: 'tur', 2710: 'zaf', 2566: 'nga', 2404: 'ken', 2702: 'sgp', 2458: 'mys', 2360: 'idn', 2608: 'phl', 2764: 'tha',
    2704: 'vnm', 2392: 'jpn', 2410: 'kor', 2344: 'hkg', 2050: 'bgd', 2144: 'lka', 2076: 'bra', 2484: 'mex', 2032: 'arg', 2152: 'chl',
    2170: 'col', 2604: 'per' };
  const alpha3 = (loc) => ALPHA3[Number(loc)] || '';

  return { VERSION, MODES, modeOf, siteKey, ladderKey, mode, readCap, lookAfter, KILL_KEY, killed, mayPay, writes, clientVisible, holds,
    norm, stateKey, readingKey, decisionKey, urlKey, sameUrl, STATES, HELD, FELL, isHeld, fell, ALPHA3, alpha3 };
})();
// ---- SERP-GOTO (2026-11-08, R5 L-1): the real site behind a Google results-page redirect (SU) ----
// Since about 2026-11-05 DataForSEO's LIVE Google organic SERP answers every organic and local-pack item with `domain: "google.com"`,
// `url: "https://google.com/goto?url=CAES..."` (an opaque token nobody can decode), `main_domain` / `relative_url` null and `links[].url`
// wrapped the same way. Google started serving /goto links in August; on 2026-11-02 DataForSEO wrote that Google now throttles how many
// of them can be resolved per results page, so "High priority and Live requests resolve about half" (live probes of 2026-11-08 resolved
// none of 50). Standard-priority tasks (task_post + task_get, about 80 s) still come back with every real URL.
//   Read as it comes, every reader took google.com for the site: the Rank Tracker never found the client (13 of 14 rows of 2026-11-05
// held goto URLs), competitors became google.com, and no two keywords ever shared a result (each token is unique).
//   What survives is `breadcrumb` ("https://www.sage.com › en-ae › erp") and sometimes `website_name` (a host, a brand, or
// "Facebook · <page name>"). The rule, applied as early as possible (every DataForSEO answer node, the SERP cache, the rank kit):
//   * an item is a REDIRECT when its url is a Google redirect (google.<tld>/goto, /url, /search/url, /aclk; or Bing /ck/a) - a normal
//     google.com result (support.google.com/..., about.google/...) is NOT one and passes untouched;
//   * its host comes from the breadcrumb (the text before the first " › "), else from website_name when that is a host, else from a
//     known social network named before " · " ("Facebook · X" -> facebook.com); otherwise the item stays UNRESOLVED: domain null,
//     url null, never google.com;
//   * a recovered url is `https://<host>/<breadcrumb segments joined by "/">` - APPROXIMATE: Google's breadcrumb segments are often the
//     path ("› en-ae › erp") but sometimes page labels ("› Home › Blog"), and a long one is cut ("› best-erp-sof..."). Only a complete
//     breadcrumb of slug segments is a path (`url_path: 'path'`); a cut one, labels or the host alone say `url_partial: true` and the url
//     is then the host's home page (review 2026-11-08, M2);
//   * every rewritten item carries `url_exact: false`, `url_recovered` ('breadcrumb' | 'website_name' | 'social' | null) and the original
//     redirect in `redirect_url`; an item that was not a redirect is returned as the SAME object (old fixtures stay byte-identical).
// What a reader may do with an approximate url (the rule every reader follows):
//   * the SITE (host) is reliable: own-site rank detection matches by host, competitors are counted by host;
//   * the PAGE is not: own-page identification says "page not identified" (url ''), never a guessed page; a cited source needs an exact
//     url; clustering compares `SU.key()` - host + the complete slug path - which is the same for the same result on two pages read
//     the same way, marked `~` so it never equals an exact url key; a partial result has NO key (review H1: two posts of one blog must
//     not look like one page);
//   * own-site rank: -1 only when a result with no site could be ours (`couldBe`: our domain label in its name / title / breadcrumb).
// Regex only: the n8n Code sandbox has no URL constructor. `var` + the guard lets two kits that both inline SU share one copy.
var SU = (typeof SU === 'object' && SU && SU.v === 1) ? SU : (() => {
  const S = (x) => (x == null ? '' : String(x));
  const REDIR = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:goto|url|search\/url|aclk)(?=[?\/#]|$)|bing\.com\/ck\/a(?=[?\/#]|$))/i;
  const isRedirect = (u) => REDIR.test(S(u).trim());
  // R-H2 (review 2026-11-08): a host may be Unicode (Google shows IDNs as "müller.de") or punycode, its TLD too ("xn--mgbaam7a8h", the UAE)
  const HOST = /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+(?:\p{L}{2,24}|xn--[a-z0-9-]{1,59})$/iu;
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);   // R-L1: "constructor" is not a social network
  const SOCIAL = { facebook: 'facebook.com', linkedin: 'linkedin.com', youtube: 'youtube.com', instagram: 'instagram.com', x: 'x.com',
    twitter: 'x.com', reddit: 'reddit.com', quora: 'quora.com', tiktok: 'tiktok.com', medium: 'medium.com', pinterest: 'pinterest.com' };
  const bare = (h) => S(h).toLowerCase().replace(/^www\./, '');
  // R-H2: the scheme is optional ("en.wikipedia.org › wiki › ERP"); a first word with no dot ("3 reactions · 1 month ago") is not a host
  const crumbHost = (b) => { const m = S(b).trim().match(/^(?:https?:\/\/)?([^\/\s›]+)/i); const h = m && !/@/.test(m[1]) ? m[1].toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '') : ''; return HOST.test(h) ? h : ''; };
  // the breadcrumb's path segments, up to (not including) the first cut one; `cut` says whether one was cut
  // R-M2: a segment is a PATH segment only when it looks like a slug (lower case, no spaces); "› Home › Blog" are page labels, not a path
  const SLUG = /^[a-z0-9%._~-]+$/;
  const crumbPath = (b) => {
    const parts = S(b).split(/\s*›\s*/).slice(1).map(x => x.trim()).filter(Boolean); const segs = []; let cut = false, labels = false;
    for (const p of parts) { if (/^(?:\.\.\.|…)$/.test(p) || /(?:\.\.\.|…)$/.test(p)) { cut = true; break; } if (!SLUG.test(p)) labels = true; segs.push(p.replace(/\s+/g, '-').replace(/[?#]/g, '')); }
    return { segs, cut, labels };
  };
  // a redirect that CARRIES its target (google.com/url?q=https://..., ?url=https%3A...) is read as that target, exactly (FU-SV kept this
  // rule for the facts search); the /goto token is opaque, so this finds nothing there
  // R-L2: one host rule for a carried target; userinfo ("https://u:p@host") or no host at all is not a target, and nothing here can throw
  const hostOfUrl = (u) => { const m = S(u).match(/^https?:\/\/([^\/?#\s]+)/i); if (!m || /@/.test(m[1])) return ''; const h = m[1].toLowerCase().replace(/:\d+$/, ''); return HOST.test(h) ? h : ''; };
  const dec = (v) => { let x = S(v); for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(x); i++) { try { x = decodeURIComponent(x); } catch (e) { break; } } return x; };
  const carried = (u) => { const s = S(u).trim(); const q = s.indexOf('?'); if (q < 0) return '';
    for (const n of ['url', 'q', 'u']) for (const p of s.slice(q + 1).replace(/#.*$/, '').split('&')) { const e = p.indexOf('=');
      if (e > 0 && p.slice(0, e).toLowerCase() === n) { const t = dec(p.slice(e + 1)).trim(); if (/^https?:\/\/[^\s\/?#]+\.[^\s<>"]*$/i.test(t) && !isRedirect(t) && hostOfUrl(t)) return t; } }
    return ''; };
  const nameHost = (n) => { const s = S(n).trim().toLowerCase(); if (HOST.test(s)) return s;
    const brand = s.split(/\s*·\s*/)[0].trim(); return has(SOCIAL, brand) ? SOCIAL[brand] : ''; };
  // one item -> the same object when it is not a redirect, else a copy with the real host (or none)
  const fixItem = (it) => {
    if (!it || typeof it !== 'object' || !isRedirect(it.url)) return fixLinks(it);
    const tgt = carried(it.url); const th = tgt ? hostOfUrl(tgt) : '';
    if (tgt && th) { const h = th;
      return fixLinks({ ...it, domain: h, url: tgt, main_domain: bare(h), relative_url: (tgt.match(/^https?:\/\/[^\/?#]+(\/[^?#]*)?/i) || [])[1] || '/', url_recovered: 'redirect', redirect_url: S(it.url) }, true); }   // exact: no url_exact flag
    const ch = crumbHost(it.breadcrumb); const nh = ch ? '' : nameHost(it.website_name);
    const host = ch || nh;
    const how = ch ? 'breadcrumb' : (nh ? (HOST.test(S(it.website_name).trim()) ? 'website_name' : 'social') : null);
    // url_path: 'path' (slug segments, complete), 'labels' (page labels, not a path), 'cut' (Google cut it), 'none' (the host only)
    // url_partial: the PAGE is not known from the breadcrumb (anything but 'path'); its url is then the host's home page
    let url = null, rel = null, partial = true, pathKind = 'none';
    if (host) {
      const p = ch ? crumbPath(it.breadcrumb) : { segs: [], cut: false, labels: false };
      pathKind = p.cut ? 'cut' : p.labels ? 'labels' : p.segs.length ? 'path' : 'none';
      partial = pathKind !== 'path'; const segs = partial ? [] : p.segs;
      rel = '/' + segs.join('/'); url = 'https://' + host + (segs.length ? rel : '/');
    }
    const out = { ...it, domain: host || null, url, main_domain: host ? bare(host) : null, relative_url: rel, url_exact: false,
      url_recovered: how, url_partial: partial, url_path: host ? pathKind : null, redirect_url: S(it.url) };
    return fixLinks(out, true);
  };
  // links / nested items (AI Overview elements, sitelinks): a redirect url there is dropped (null), never kept as google.com
  const fixLinks = (it, copied) => {
    if (!it || typeof it !== 'object') return it;
    let o = it;
    for (const f of ['links', 'items', 'references']) {
      const arr = it[f]; if (!Array.isArray(arr)) continue;
      let changed = false;
      const next = arr.map(x => { if (!x || typeof x !== 'object') return x;
        if (f === 'items' && x.type && (x.type === 'organic' || x.breadcrumb != null)) { const y = fixItem(x); if (y !== x) changed = true; return y; }
        if (isRedirect(x.url)) { changed = true; return { ...x, url: null, domain: (x.domain && !/^(?:www\.)?google\./i.test(S(x.domain))) ? x.domain : null, url_exact: false, redirect_url: S(x.url) }; }
        const y = fixLinks(x); if (y !== x) changed = true; return y; });
      if (changed) { if (o === it && !copied) o = { ...it }; o[f] = next; }   // `copied`: `it` is already this kit's own copy
    }
    return o;
  };
  // a whole DataForSEO answer -> the same object when nothing was a redirect, else a copy (result[].items rewritten, counts on the result)
  const fixAnswer = (res) => {
    if (!res || typeof res !== 'object' || !Array.isArray(res.tasks)) return res;
    let changedAny = false;
    const tasks = res.tasks.map(t => {
      if (!t || !Array.isArray(t.result)) return t;
      let ch = false;
      const result = t.result.map(r => {
        if (!r || !Array.isArray(r.items)) return r;
        let n = 0, rec = 0, unres = 0;
        const items = r.items.map(x => { const y = fixItem(x); if (y !== x) { if (y && y.redirect_url && y.type) { n++; if (y.domain) rec++; else unres++; } } return y; });
        if (!items.some((y, i) => y !== r.items[i])) return r;
        ch = true; return { ...r, items, serp_url: { redirects: n, recovered: rec, unresolved: unres, rule: 'SU (v5/code/_serp_url.js): host from the breadcrumb, url approximate' } };
      });
      if (!ch) return t; changedAny = true; return { ...t, result };
    });
    return changedAny ? { ...res, tasks } : res;
  };
  const fixItems = (items) => (Array.isArray(items) ? items.map(fixItem) : items);
  const exact = (it) => !!it && it.url_exact !== false;
  const unresolved = (it) => !!it && it.url_exact === false && !it.domain;
  // a stored compact reading written before this fix: an item still holding a redirect url with no recovery on it
  const poisoned = (v) => !!v && Array.isArray(v.items) && v.items.some(x => x && (x.type === 'organic' || x.type === 'local_pack') && isRedirect(x.url) && x.url_exact !== false);
  // the clustering key of one result: an exact url as it is (no scheme, no www, no query, no trailing slash); an approximate one as
  // "~host/segments" in lower case (the same result read on two pages gives the same key; it is never equal to an exact key)
  const urlKey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  // R-H1 (review 2026-11-08): only a COMPLETE slug path is a key. A cut, label or host-only breadcrumb has NO key ('') - two different
  // posts of one blog would otherwise share "~host/…" and merge two searches that share no page; with no key such a result neither
  // matches nor counts towards the minimum a results page needs to be compared (Ladder Clusters: "too few to compare")
  const key = (it) => { if (!it) return ''; if (exact(it)) return urlKey(it.url || it.domain);
    if (!it.domain || it.url_partial || !it.relative_url || it.relative_url === '/') return ''; return '~' + urlKey(S(it.domain) + it.relative_url); };
  // R-H2: could this unresolved result be the site's own? Its visible name, title or breadcrumb carries the site's own label
  // ("techand" for techand.ai, "gear up" for gear-up.ae), in any case and spacing
  const flat = (v) => S(v).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const labelOf = (d) => flat(bare(S(d)).replace(/^https?:\/\//, '').split('/')[0].split('.')[0]);
  const couldBe = (it, domain) => { const l = labelOf(domain); if (!it || l.length < 4) return false;
    return [it.website_name, it.title, it.breadcrumb].some(v => flat(v).includes(l)); };
  // ---- SERP-GOTO (re-review N1): unread readings of seo_rank_history, shared by the Rank Tracker and the Site Tracker ----
  // UNREAD = position -1 because a result Google hid may be ours (snapshot `mo`), or settled after that (`st`). A -1 without `mo` is a
  // failed read, which is not an unread reading and ends a streak. A row stored with bare redirects (before this fix) is no reading.
  const snapOf = (v) => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(S(v) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const poisonedRow = (h) => !!h && ((Array.isArray(snapOf(h.snapshot_json).top) && snapOf(h.snapshot_json).top.some(e => e && isRedirect(e.u))) || isRedirect(h.url));
  const unreadRow = (h) => { if (!h || Number(h.position) !== -1) return false; const x = snapOf(h.snapshot_json); return Number(x.mo) > 0 || Number(x.st) > 0; };
  const weekOf = (t) => { const d = new Date(S(t)); if (isNaN(d.getTime())) return ''; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7))).toISOString().slice(0, 10); };
  // how many earlier CALENDAR WEEKS (Monday-based, UTC) in a row ended unread, newest first: a catch-up or an app re-check in the same
  // week is one week, and this run's own week does not count. rows: one keyword's desktop rows of one tracker (any order)
  const unreadWeeks = (rows, o) => { const now = weekOf((o || {}).now || new Date().toISOString()); const weeks = new Set();
    for (const h of (rows || []).filter(r => r && !poisonedRow(r) && S(r.checked_at)).sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)))) {
      if (!unreadRow(h)) break; const w = weekOf(h.checked_at); if (w && w !== now) weeks.add(w); }
    return weeks.size; };
  // the words a report uses for an unread reading (null for any other)
  const unreadNote = (snap) => { const x = snapOf(snap); return Number(x.st) > 0 ? 'not found among the results we could read' : Number(x.mo) > 0 ? 'could not be told: a result Google hid may be yours' : null; };
  return { v: 1, REDIR, HOST, unreadRow, weekOf, unreadWeeks, unreadNote, poisonedRowSU: poisonedRow, isRedirect, carried, hostOfUrl, couldBe, labelOf, fixItem, fixItems, fixAnswer, exact, unresolved, poisoned, key, urlKey, crumbHost, crumbPath, nameHost };
})();
// ---- RPT: the Rank Tracker's part of rank protection (package E2, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C1.2 / C3) ----
// Inlined ONLY in the Rank Tracker through the RP_TRACKER marker, always after the RANK_STATE one (it uses RST's [stable] functions:
// mode, readCap, killed, mayPay, holds, norm, stateKey, readingKey, urlKey, sameUrl, isHeld). Never in the main workflow (G1).
// Pure: no node access, no clock unless the caller passes `now`, no network; n8n sandbox rules (no URL constructor, no Object.defineProperty /
// setPrototypeOf, no structuredClone).
// TODO(orchestrator): `fallLine` (C5.5) and `clean` (C5.4) are written here because the E1 kit was not on this branch. When RST carries
// them, RPT uses RST's (`typeof RST.clean === 'function'`); the two must stay one rule (parity case in scenarios_rp_tracker.js RPT-4 / RPT-7).
const RPT = (() => {
  const S = (v) => (v == null ? '' : String(v)).trim();
  const N = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  // ---- CONFIG (R5 probe 2026-12-15, ~/seo-agent-secrets/rank-protect-2026-12-15/r5/probe: queue normal priority + resolve_poisoned_results
  // gave exact own addresses on 12 of 12 searches; posted cost $0.0066 at depth 100, i.e. $0.00066 a page of 10, so depth 50 = $0.0033) ----
  const CONFIG = { depth: 50, resolve_poisoned_results: true, priority: 1, price_per_read: 0.0033, gap_days: 6, rounds: 5, round_wait_s: 60,
    history_days: 120, min_n: 20, max_social_top10: 2, min_overlap: 0.4,
    post_url: 'https://api.dataforseo.com/v3/serp/google/organic/task_post',
    get_url: 'https://api.dataforseo.com/v3/serp/google/organic/task_get/advanced/',
    // C5.4: social / forum hosts (at most 2 in a clean top 10); directories are labelled only
    social: ['facebook.com', 'linkedin.com', 'instagram.com', 'x.com', 'twitter.com', 'youtube.com', 'pinterest.com', 'tiktok.com', 'medium.com'],
    forum: ['reddit.com', 'quora.com', 'stackoverflow.com', 'stackexchange.com', 'rfp.wiki', 'community.dynamics.com', 'learn.microsoft.com/en-us/answers'],
    directory: ['clutch.co', 'goodfirms.co', 'g2.com', 'capterra.com', 'trustpilot.com', 'sortlist.com', 'designrush.com', 'themanifest.com',
      'techbehemoths.com', 'yelp.com', 'yellowpages.ae', 'crunchbase.com', 'softwareadvice.com', 'getapp.com', 'trustradius.com'] };
  const RETIRED = ['set_aside', 'stopped', 'merged', 'archived'];   // C1.1: one list with UNTRACKED_RUNG_STATUSES (Site_Plan.js) and Tracker_Report.js
  const normD = (x) => S(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '');
  const siteIdOf = (domain) => 'site_' + normD(domain).replace(/[^a-z0-9]+/g, '-');
  const hostOf = (u) => { const m = S(u).match(/^https?:\/\/([^\/?#\s]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '') : ''; };
  const ownHost = (host, domain) => { const h = normD(host), d = normD(domain); return !!h && !!d && (h === d || h.endsWith('.' + d)); };
  const inList = (host, url, list) => list.some(x => x.indexOf('/') > 0 ? S(url).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').indexOf(x) === 0 : (host === x || host.endsWith('.' + x)));
  const kindOf = (url, domain) => { const h = hostOf(url); if (!h) return 'other'; if (domain && ownHost(h, domain)) return 'own';
    if (inList(h, url, CONFIG.social)) return 'social'; if (inList(h, url, CONFIG.forum)) return 'forum'; if (inList(h, url, CONFIG.directory)) return 'directory'; return 'other'; };
  const day = (iso) => S(iso).slice(0, 10);
  const valid = (p) => p !== '' && p != null && Number.isFinite(Number(p)) && Number(p) >= 0;
  const posWords = (p) => Number(p) > 0 ? '#' + Number(p) : 'not found in the results read';

  // ---- C5.5: the fall line of a baseline position B (worse than the line = past it); B > 20 or no position -> no line ----
  const fallLine = (B) => { const b = N(B); if (b == null || b < 1) return null;
    if (b <= 3) return Math.max(b + 3, 6); if (b <= 10) return Math.max(b + 5, 11); if (b <= 20) return Math.max(b + 8, 21); return null; };
  const pastLine = (p, line) => line != null && valid(p) && (Number(p) === 0 || Number(p) > line);

  // ---- C1.2: confirmed drops. rows: this run's desktop readings [{ keyword, rung?, current, at, unread, poisoned, move_kind }];
  // hist: earlier desktop readings (already without unread / poisoned rows); domain: the site. A drop is confirmed when the last two readings
  // on different days are both past the fall line of the reading before them. A move with the results page (with_page) or within its noise,
  // an unread or poisoned reading, and a baseline that is not a position are never a confirmed drop. ----
  const confirmedDrops = (o) => {
    const x = o || {}; const dom = normD(x.domain); const out = [];
    const hist = (x.hist || []).filter(h => h && normD(h.domain) === dom && valid(h.position) && S(h.device || 'desktop') !== 'mobile');
    for (const r of (x.rows || [])) {
      if (!r || r.unread || r.poisoned || !valid(r.current) || !S(r.at)) continue;
      if (['with_page', 'within_noise'].includes(S(r.move_kind))) continue;
      const kw = S(r.keyword).toLowerCase();
      const earlier = hist.filter(h => S(h.keyword).toLowerCase() === kw && S(h.checked_at) < S(r.at))
        .sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)));
      const seq = [{ position: Number(r.current), checked_at: S(r.at) }]; const days = new Set([day(r.at)]);
      for (const h of earlier) { const d = day(h.checked_at); if (days.has(d)) continue; days.add(d); seq.push({ position: Number(h.position), checked_at: S(h.checked_at) }); if (seq.length >= 3) break; }
      if (seq.length < 3) continue;
      const [r2, r1, b] = seq; const line = fallLine(b.position);
      if (!(pastLine(r1.position, line) && pastLine(r2.position, line))) continue;
      out.push({ keyword: S(r.keyword), ...(r.rung != null ? { rung: Number(r.rung) } : {}), baseline: Number(b.position), baseline_at: b.checked_at, line,
        readings: [r1, r2], rule: 'two readings on different days past the fall line of the reading before them',
        text: '"' + S(r.keyword) + '" was ' + posWords(b.position) + ' on ' + day(b.checked_at) + ' and has been below #' + line + ' in the two checks since: '
          + posWords(r1.position) + ' on ' + day(r1.checked_at) + ' and ' + posWords(r2.position) + ' on ' + day(r2.checked_at) + '.' });
    }
    return out;
  };

  // ---- C1.2: holds. The searches of one site whose RP state is held (watch / slipping / lost / recovering / parked) ----
  const heldIndex = (stateRows, site_id) => (stateRows || []).filter(r => r && !r.error && S(r.site_id) === S(site_id) && RST.isHeld(r.state));
  const heldFor = (idx, site_id, keyword, loc, urls) => {
    const k = RST.stateKey(site_id, keyword, loc); const nk = RST.norm(keyword); const us = (urls || []).map(S).filter(Boolean);
    return (idx || []).find(r => (Number(loc) > 0 && S(r.key) === k) || (RST.norm(r.keyword) === nk && nk && (!(Number(loc) > 0) || !(Number(r.location_code) > 0) || Number(r.location_code) === Number(loc)))
      || us.some(u => [r.target_url, r.holder_url, r.site_url].some(v => RST.sameUrl(u, v)))) || null; };
  const STATE_WORDS = { watch: 'one lower reading, not confirmed yet', slipping: 'lower in two checks', lost: 'not found in recent checks',
    recovering: 'recovering after a change', parked: 'kept as it is by your choice' };
  const heldLine = (h) => '"' + h.keyword + '" (' + (STATE_WORDS[h.state] || h.state) + ')';
  const WRITE = (a) => ['improve_top', 'fix_top_page', 'fix_rung', 'refill', 'write_top'].includes(a) || /^write_rung_\d+$/.test(a);
  const waitRank = (next, held) => ({ action: 'wait_rank', rung: next.rung, main_page: next.main_page, was: next.action,
    held, pages: [],
    text: 'Rank protection is watching ' + held.map(heldLine).join(', ') + ', so nothing changes ' + (held.length === 1 ? 'this page' : 'these pages')
      + ' by itself while ' + (held.length === 1 ? 'it is' : 'they are') + ' held. What to do is your decision in the app. The weekly check keeps following '
      + (held.length === 1 ? 'its position' : 'their positions') + '.' });
  // next: the report's next step; o: { site_id, loc, held: heldIndex(...), head: { keyword, url } }. No held search -> `next` itself (same object).
  const holdNext = (next, o) => {
    const x = o || {}; if (!next || !WRITE(S(next.action)) || !(x.held || []).length) return next;
    const hit = (kw, urls) => { const r = heldFor(x.held, x.site_id, kw, x.loc, urls); return r ? { keyword: S(kw) || S(r.keyword), url: (urls || []).find(Boolean) || S(r.target_url), state: S(r.state), since: S(r.state_since) } : null; };
    if (/^write_rung_\d+$/.test(S(next.action))) {
      const pages = next.pages || [], fix = next.fix || [];
      const heldP = pages.map(p => ({ p, h: hit(p.keyword, [p.covered_by, p.target_url]) })), heldF = fix.map(f => ({ f, h: hit(f.keyword, [f.url]) }));
      const held = [...heldP, ...heldF].map(z => z.h).filter(Boolean);
      if (!held.length) return next;
      const keepP = heldP.filter(z => !z.h).map(z => z.p), keepF = heldF.filter(z => !z.h).map(z => z.f);
      if (!keepP.length && !keepF.length) return waitRank(next, held);
      return { ...next, pages: keepP, ...(next.fix ? { fix: keepF } : {}), held,
        text: S(next.text) + ' Not changed while rank protection watches ' + (held.length === 1 ? 'it' : 'them') + ': ' + held.map(heldLine).join(', ') + '.' };
    }
    const kws = [x.head && x.head.keyword].filter(Boolean);
    const urls = [x.head && x.head.url, ...(next.pages || []).flatMap(p => [p.covered_by, p.target_url]), ...(next.fix || []).map(f => f.url)].filter(Boolean);
    const held = []; for (const kw of kws) { const h = hit(kw, urls); if (h) held.push(h); }
    for (const f of (next.fix || [])) { if (held.some(h => RST.norm(h.keyword) === RST.norm(f.keyword))) continue; const h = hit(f.keyword, [f.url]); if (h) held.push(h); }
    return held.length ? waitRank(next, held) : next;
  };
  // the tracked-keyword list's next step (look_at_drop / nearest_win name one keyword)
  const holdNextW = (nextW, o) => { const x = o || {}; if (!nextW || !['look_at_drop', 'nearest_win'].includes(S(nextW.action)) || !(x.held || []).length) return nextW;
    const r = heldFor(x.held, x.site_id, nextW.keyword, x.loc, x.urls || []); if (!r) return nextW;
    return { ...waitRank({ rung: 0, main_page: '', action: nextW.action }, [{ keyword: S(nextW.keyword), url: S((x.urls || [])[0]), state: S(r.state), since: S(r.state_since) }]), keyword: S(nextW.keyword) }; };

  // ---- C3.2: who is read. o: { protect, kill, ladders, sites, states, readings, history, scope, now } -> { items, skipped, sites } ----
  const liveRung = (r) => Number(r.rung) === 4 || S(r.status).toLowerCase() === 'published' || r.page_exists === true || r.page_exists === 'true';
  const kwList = (v) => [...new Set(S(v).split(/[\n,;]+/).map(k => k.trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean))];
  const sitesOf = (protect, scope) => { const sc = scope || {}; const want = S(sc.site_id), wantD = normD(sc.domain);
    const ids = [...new Set((Array.isArray(protect) ? protect : []).filter(r => r && !r.error && /\|_site$/.test(S(r.key))).map(r => S(r.site_id) || S(r.key).replace(/\|_site$/, '')))];
    return ids.filter(id => sc.all_sites || (!want && !wantD) || id === want || id === siteIdOf(wantD)); };
  const plan = (o) => {
    const x = o || {}; const nowMs = Date.parse(S(x.now)) || 0; const kill = RST.killed(x.kill);
    const items = [], skipped = [], sites = [];
    for (const sid of sitesOf(x.protect, x.scope)) {
      const m = RST.mode(x.protect, sid);
      if (!RST.mayPay(m, kill)) { skipped.push({ site_id: sid, mode: m, reason: kill ? 'rank protection is switched off for every site (kill switch, or it could not be read)' : 'rank protection is off for this site' }); continue; }
      const prow = (x.protect || []).find(r => r && S(r.key) === RST.siteKey(sid)) || {};
      const srow = (x.sites || []).find(r => r && (S(r.site_id) === sid || siteIdOf(r.domain) === sid)) || {};
      const dom = normD(prow.domain || srow.domain || ''); const cap = RST.readCap(x.protect, sid);
      const seen = new Set(); const cand = [];
      const add = (c) => { const k = RST.stateKey(sid, c.keyword, c.location_code); if (!c.keyword || !(Number(c.location_code) > 0) || seen.has(k)) return; seen.add(k); cand.push({ ...c, state_key: k }); };
      for (const r of (x.ladders || [])) { if (!r || siteIdOf(r.domain) !== sid || RETIRED.includes(S(r.status).toLowerCase()) || !liveRung(r)) continue;
        add({ keyword: S(r.keyword), location_code: Number(r.location_code) || 0, language_code: S(r.language_code) || 'en', ladder_id: S(r.ladder_id), rung: Number(r.rung) || 0, target_url: S(r.target_url), src: 'ladder' }); }
      for (const k of kwList(srow.keywords)) add({ keyword: k, location_code: Number(srow.location_code) || 0, language_code: S(srow.language_code) || 'en', ladder_id: '', rung: 0, target_url: '', src: 'watch' });
      // one per search per gap_days: a paid reading (done or not ready) in the window blocks a second one
      const recent = new Set((x.readings || []).filter(r => r && S(r.site_id) === sid && !/^not_sent/.test(S(r.failed)) && nowMs - (Date.parse(S(r.checked_at)) || 0) < CONFIG.gap_days * 864e5)
        .map(r => RST.stateKey(sid, r.keyword, r.location_code)));
      const due = cand.filter(c => !recent.has(c.state_key));
      const st = new Map((x.states || []).filter(r => r && S(r.site_id) === sid).map(r => [S(r.key), r]));
      const best = (c) => { const ps = [...(x.readings || []).filter(r => r && S(r.site_id) === sid && !S(r.failed) && RST.stateKey(sid, r.keyword, r.location_code) === c.state_key).map(r => N(r.site_position)),
        ...(x.history || []).filter(h => h && normD(h.domain) === dom && S(h.keyword).toLowerCase() === c.keyword.toLowerCase() && S(h.device || 'desktop') !== 'mobile').map(h => N(h.position))].filter(p => p != null && p > 0);
        return ps.length ? Math.min(...ps) : 999; };
      const earned = (c) => { const s = st.get(c.state_key); return !!s && (s.earned === true || S(s.earned) === 'true'); };
      due.sort((a, b) => (earned(b) ? 1 : 0) - (earned(a) ? 1 : 0) || best(a) - best(b) || a.keyword.localeCompare(b.keyword));
      const take = due.slice(0, cap);
      sites.push({ site_id: sid, domain: dom, mode: m, read_cap: cap, candidates: cand.length, recent: cand.length - due.length, read: take.length, over_cap: Math.max(0, due.length - take.length) });
      for (const c of take) items.push({ rp: true, site_id: sid, domain: dom, ladder_id: c.ladder_id, rung: c.rung, keyword: c.keyword, location_code: c.location_code,
        language_code: c.language_code, target_url: c.target_url, src: c.src, state_key: c.state_key,
        body: [{ keyword: c.keyword, location_code: c.location_code, language_code: c.language_code, device: 'desktop', os: 'windows', depth: CONFIG.depth,
          priority: CONFIG.priority, resolve_poisoned_results: CONFIG.resolve_poisoned_results, tag: 'rp:' + sid }] });
    }
    return { items, skipped, sites, killed: kill };
  };
  // C3.1: what the reservation adds: read_cap x the price per read, for every site in the run's scope that may pay
  const reserve = (protect, kill, scope) => { const k = RST.killed(kill); let reads = 0, n = 0;
    for (const sid of sitesOf(protect, scope)) { if (!RST.mayPay(RST.mode(protect, sid), k)) continue; reads += RST.readCap(protect, sid); n++; }
    return { sites: n, reads, usd: +(reads * CONFIG.price_per_read).toFixed(4) }; };

  // ---- the queue rounds (copy of KIW.collectRound, build_ki.py QUEUE): ready / still queued / failed ----
  const QUEUED = [40601, 40602];
  const task0 = (a) => (((a || {}).tasks || [])[0]) || {};
  const collectRound = (inputs, answers) => { const ready = [], pending = [], failed = [];
    (inputs || []).forEach((q, i) => { if (!q || !q.task_id) return; const a = (answers || [])[i];
      if (!a || a.error) { pending.push(q); return; }
      const t = task0(a); const code = Number(t.status_code);
      if (code === 20000 && (t.result || [])[0]) { ready.push({ task_id: q.task_id, answer: a }); return; }
      if (QUEUED.includes(code) || !code) { pending.push(q); return; }
      failed.push({ task_id: q.task_id, why: S(t.status_message || 'the task failed') }); });
    return { ready, pending, failed }; };

  // ---- C3.4 / C5.4: one reading from one ready answer ----
  const isoOf = (dt) => { const s = S(dt); if (!s) return ''; const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/); return m ? m[1] + 'T' + m[2] + '.000Z' : ''; };
  const overlap = (a, b) => { const x = (a || []).map(r => r.u || r.d).filter(Boolean), y = new Set((b || []).map(r => r.u || r.d).filter(Boolean));
    return x.length && y.size ? x.filter(u => y.has(u)).length / Math.min(10, Math.max(x.length, y.size)) : 0; };
  const cleanOf = (reading, lastClean) => { const r = reading || {}; if (S(r.failed) || !(N(r.n) >= CONFIG.min_n)) return false;
    const top = Array.isArray(r.top10) ? r.top10 : (() => { try { return JSON.parse(S(r.top10_json) || '[]'); } catch (e) { return []; } })();
    if (top.some(t => t.r)) return false;   // a redirect address left in the top 10: a poisoned page is never clean
    if (top.filter(t => t.k === 'social' || t.k === 'forum').length > CONFIG.max_social_top10) return false;
    if (N(r.site_position) > 0) return true;
    const last = lastClean ? (Array.isArray(lastClean.top10) ? lastClean.top10 : (() => { try { return JSON.parse(S(lastClean.top10_json) || '[]'); } catch (e) { return []; } })()) : null;
    return !!last && overlap(top, last) >= CONFIG.min_overlap; };
  const clean = (reading, lastClean) => (typeof RST.clean === 'function' ? RST.clean(reading, lastClean) : cleanOf(reading, lastClean));
  // q: the plan item; a: the ready answer (SU.fixAnswer applied by the caller when SU is there); fix: SU.fixItems or identity
  const reading = (q, a, o) => {
    const x = o || {}; const fixItems = typeof x.fixItems === 'function' ? x.fixItems : ((v) => v); const isRedirect = typeof x.isRedirect === 'function' ? x.isRedirect : (() => false);
    const res = ((task0(a).result || [])[0]) || {};
    const items = (fixItems(Array.isArray(res.items) ? res.items : []) || []).filter(it => it && it.type === 'organic').sort((p, r) => (N(p.rank_group) || 999) - (N(r.rank_group) || 999));
    const dom = normD(q.domain); const at = isoOf(res.datetime) || S(x.now);
    const own = items.filter(it => ownHost(hostOf(it.url) || S(it.domain), dom)).map(it => ({ p: N(it.rank_group), u: it.url_exact === false ? '' : S(it.url), exact: it.url_exact !== false })).filter(o2 => o2.p > 0);
    const best = own[0] || null;
    const tgt = q.target_url ? own.find(o2 => o2.u && RST.sameUrl(o2.u, q.target_url)) : null;
    const top10 = items.filter(it => (N(it.rank_group) || 99) <= 10).map(it => { const u = S(it.url); const k = kindOf(u || ('https://' + S(it.domain)), dom);
      return { p: N(it.rank_group), d: hostOf(u) || normD(it.domain), u: RST.urlKey(u), k, ...((isRedirect(u) || it.redirect_url) ? { r: 1 } : {}) }; });
    const row = { key: RST.readingKey(q.site_id, q.keyword, q.location_code, day(at)), site_id: S(q.site_id), domain: dom, ladder_id: S(q.ladder_id), keyword: S(q.keyword),
      location_code: Number(q.location_code), checked_at: at, site_position: best ? best.p : 0, site_url: best ? best.u : '', target_url: S(q.target_url),
      target_position: tgt ? tgt.p : 0, own_json: JSON.stringify(own.slice(0, 10)), n: items.length, clean: false, top10_json: JSON.stringify(top10), src: 'queue', failed: '' };
    row.clean = !!clean({ ...row, top10 }, x.lastClean || null);
    return row;
  };
  const failedRow = (q, why, now) => ({ key: RST.readingKey(q.site_id, q.keyword, q.location_code, day(now)), site_id: S(q.site_id), domain: normD(q.domain), ladder_id: S(q.ladder_id),
    keyword: S(q.keyword), location_code: Number(q.location_code), checked_at: S(now), site_position: null, site_url: '', target_url: S(q.target_url), target_position: null,
    own_json: '[]', n: null, clean: false, top10_json: '[]', src: 'queue', failed: S(why).slice(0, 200) });

  return { CONFIG, RETIRED, normD, siteIdOf, hostOf, kindOf, fallLine, pastLine, confirmedDrops, heldIndex, heldFor, holdNext, holdNextW, STATE_WORDS,
    plan, reserve, sitesOf, collectRound, task0, reading, failedRow, cleanOf, clean, overlap, isoOf };
})();
// RP Read Parse (C3.4): one seo_rank_readings row per task, exactly READINGS_COLS. A ready answer: the exact own addresses (SU.fixItems: an
// address rebuilt from a breadcrumb is not exact), the site position (best of ours, 0 = not found in the `n` results read), the target's own
// position, the top 10 with each result's kind (social / forum / directory / other / own), clean (C5.4). A task the post could not create:
// `not_sent: <why>`; a task the queue failed: `failed: <why>`; a task not ready after the last round: `not_ready` (no position, never a
// reading). Never through the results-page cache (_serp_cache.js), never into seo_rank_history.
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}); } catch (e) { return []; } };
const ROUNDS = 5;
const now = new Date().toISOString();
const reqs = all('RP Read Plan').filter(r => r && !r.skip && r.rp);
if (!reqs.length) return [{ json: { skip: true, reason: 'no clean reading was planned' } }];
const ans = all('RP Read Tasks Answers');
const ready = new Map(), failed = new Map();
for (let n = 1; n <= ROUNDS; n++) { const r = RPT.collectRound(all('RP Wait (' + n + ')'), all('RP Get (' + n + ')'));
  for (const x of r.ready) if (!ready.has(x.task_id)) ready.set(x.task_id, x.answer);
  for (const x of r.failed) if (!failed.has(x.task_id)) failed.set(x.task_id, x.why); }
// the last clean reading of each search (C5.4: a reading without our site is clean only if its top 10 overlaps the last clean one)
const stored = all('Load RP Readings (Tracker)').filter(r => r && r.key && !r.error && (r.clean === true || String(r.clean) === 'true'))
  .sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)));
const lastCleanOf = (q) => stored.find(r => RST.stateKey(r.site_id, r.keyword, r.location_code) === RST.stateKey(q.site_id, q.keyword, q.location_code)) || null;
const rows = reqs.map((q, i) => {
  const t = RPT.task0(ans[i]); const id = String(t.id || ''); const code = Number(t.status_code);
  if (!id || !(code === 20100 || code === 20000)) return RPT.failedRow(q, 'not_sent: ' + String(t.status_message || (ans[i] && ans[i].error && (ans[i].error.message || ans[i].error)) || 'the task was not created'), now);
  if (ready.has(id)) return RPT.reading(q, SU.fixAnswer(ready.get(id)), { fixItems: SU.fixItems, isRedirect: SU.isRedirect, now, lastClean: lastCleanOf(q) });
  if (failed.has(id)) return RPT.failedRow(q, 'failed: ' + failed.get(id), now);
  return RPT.failedRow(q, 'not_ready: the queue had not returned task ' + id + ' after ' + ROUNDS + ' rounds', now);
});
return rows.map(j => ({ json: j }));
