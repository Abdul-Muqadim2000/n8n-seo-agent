// ---- RST: rank protection's one rule (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C2 / C5) ----
// Inlined ONLY in the Rank Tracker, the Site Tracker and the Content Cadence through the block-comment marker __RANK_STATE__ (never in the main
// workflow: ground rule G1). The app's copy (app/shared/src/rank-state.generated.js) is written from this file by rank_state_app.py.
// Pure: no node access, no clock (callers pass `now` as an ISO string or ms), no network; n8n sandbox rules (no URL constructor, no
// Object.defineProperty / setPrototypeOf, no structuredClone).
// SKELETON by the orchestrator (switch, kill, keys, markets); package E1 adds CONFIG-driven readings, Google figures, states, diagnosis,
// choices, verdict and the tests. Packages E2 / E4 rely only on the functions marked [stable] below: never change their meaning.
// RS (_rank_serp.js) stays outside (V2 M5): the engine node passes per-reading flags (unread, poisoned, src, move_kind) computed with RS, and
// SP.settle's answer for the page (RST.settle wraps it, it never defines a second settle rule).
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

  // ================================================================================================================================
  // E1 (2026-12-15): readings, Google figures, states, diagnosis, choices. Every number is in this ONE block (C5.1); the reasons are in
  // docs/rank-protect-2026-12-15/CONTRACTS.md C5 (private evidence: V1_SEO_REVIEW F1-F11, F17, F20, F21).
  // ================================================================================================================================
  const CONFIG = {
    // bands are for chips and display; the fall line (fallLine) decides a fall (V1 F3)
    bands: [['top3', 3], ['p1', 10], ['p2', 20], ['p3', 30], ['deep', 50]],
    noise: { top3: 3, p1: 5, p2: 8, p3: 8, deep: 8, beyond: 8 },
    honeymoon_days: 56,                 // V1 F4: the first 8 weeks after a page's first publish count toward neither earned nor baseline
    // R5 (2026-12-15, prod data: 21 tracked searches, 3 strong, 5 thin, 11 never shown): thin = under 4 impressions in the cur 14 days or under
    // 3 days with impressions in the last 28; strong = 10+ in 14 days (a 3-place move counts); moderate = 4-9 (needs 2 more places past the line)
    thin: { cur_min_impr: 4, days28_min: 3, strong_impr: 10, moderate_margin: 2, base_min_impr: 8 },
    agree_places: 12,                   // R5: our clean reading and Google's figure agree within 12 places (our check is one moment, Google a 14-day mean)
    windows: { cur: 14, base: 28, baseline_n: 4, baseline_len: 14, last: 7, week: 7, lag_days: 3, range_days: 73 },
    alpha: 0.05, binom_min_n: 20, share_fall: 0.5,
    lost: { lambda_k: 4.6, min_days: 14, min_lambda: 1 / 7, clean_n: 3, span_days: 14 },
    sitewide: { n: 3, share: 0.3, days: 14, min_n: 2 },
    top3_grace_days: 28, read_gap_days: 6, history_days: 120, recent_days: 35, clean_apart_days: 7,
    earned: { window: 28, min_days: 5, max_pos: 20, clean_n: 3, step_days: 7, expire_days: 180 },   // fix-kit L2: earned lapses after 180 days without evidence
    won: { of: 4, need: 3, top: 3, g_max: 3, g_days: 5 },
    climb_places: 3,
    volatile: { week_min_impr: 5, week_min_days: 3, clean_bands: 2 },
    clean: { min_n: 20, max_social: 2, min_overlap: 0.4,
      social: ['facebook.com', 'linkedin.com', 'medium.com', 'reddit.com', 'quora.com', 'x.com', 'twitter.com', 'instagram.com', 'youtube.com',
        'pinterest.com', 'tiktok.com', 'rfp.wiki', 'threads.net', 'tumblr.com', 'slideshare.net', 'scribd.com', 'issuu.com', 'wordpress.com',
        'blogspot.com', 'substack.com', 'github.com', 'stackexchange.com', 'stackoverflow.com'] },
    // fix-kit2 L5 (REVIEW_SEO): verdict cards are held while an update rolls out and for its settle days after the end (actions_after), then
    // they open: no longer a week longer than the actions themselves (a fall a client is told about weeks after it was clear)
    freeze: { kinds: ['core', 'spam'], max_days: 30, actions_after: 7, verdicts_after: 7, due_days: 7 },
    title_settle_days: 14,
    d3o: { min_days: 3, max_days: 28 },
    d7_depth: 20,                       // fix-kit H3 / fix-kit2 M-3: a page counts as new only when it was not in the top d7_depth of the clean readings before the fall (top20_json)
    anchor_days: 120,                   // fix-kit M1: the best sustained baseline is the anchor for 120 days (a slow slide is measured against it)
    d5_clicks_fall: 0.2,
    console_days: 90,
    large_fall: { from: 10, to: 20, days: 28 },
    outcome_days: 56,                   // a refresh is judged 8 weeks after it went live (DESIGN 4.9: 6-8 weeks)
    refresh_wait_days: 28,              // fix-kit: a refresh with no published content-log row 28 days after the decision never went live (undecided again)
    leave_remind_days: 56,              // "Leave it for now": one reminder line 8 weeks later if still fallen (V1 F23)
    look_after: { per_page_6m: 2, misses_pause: 2 },
    events_max: 20,
  };
  const DAY = 864e5;
  const num = (v) => (v === '' || v == null || v === true || v === false || !Number.isFinite(Number(v)) ? null : Number(v));
  const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
  const arr = (v) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  const bool = (v) => v === true || /^(true|1|yes)$/i.test(S(v));
  const tsOf = (v) => { if (typeof v === 'number') return v; const t = Date.parse(S(v)); return Number.isFinite(t) ? t : NaN; };
  const isoOf = (v) => { const t = tsOf(v); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
  const dayOf = (v) => { const s = S(v); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); const i = isoOf(v); return i ? i.slice(0, 10) : ''; };
  const dts = (d) => Date.parse(S(d).slice(0, 10) + 'T00:00:00Z');
  const addDays = (d, n) => { const t = dts(d); return Number.isFinite(t) ? new Date(t + n * DAY).toISOString().slice(0, 10) : ''; };
  const daysBetween = (a, b) => { const x = dts(a), y = dts(b); return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / DAY) : null; };
  const median = (xs) => { const a = xs.filter(v => v != null && Number.isFinite(v)).slice().sort((p, q) => p - q); if (!a.length) return null;
    const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const pj = (v, d) => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(S(v) || 'null'); return o == null ? d : o; } catch (e) { return d; } };

  // ---- bands and the fall line ----
  const BAND_IDS = ['top3', 'p1', 'p2', 'p3', 'deep', 'beyond'];
  /** band of a position: 0 = not found = 'beyond'; -1 / null (unread) = '' */
  const band = (pos) => { const p = num(pos); if (p == null || p < 0) return ''; if (p === 0) return 'beyond';
    for (const [id, hi] of CONFIG.bands) if (p <= hi) return id; return 'beyond'; };
  const bandIdx = (b) => BAND_IDS.indexOf(S(b));
  /** V1 F3: the line a position must pass before anything is a fall, by baseline position B. B > 20: never slipping (a line only). */
  const fallLine = (B) => { const b = num(B);
    if (b == null || b <= 0) return { B: null, line: null, can_slip: false, band: '', grace: false };
    const line = b <= 3 ? Math.max(b + 3, 6) : b <= 10 ? Math.max(b + 5, 11) : b <= 20 ? Math.max(b + 8, 21) : null;
    return { B: r1(b), line: r1(line), can_slip: line != null, band: band(b), grace: b <= 3 }; };
  /** a position past the line: a found position worse than it, or not found among n results when n reaches the line (n unknown: past) */
  const pastLine = (pos, line, n) => { const p = num(pos); if (line == null || p == null || p < 0) return false;
    if (p === 0) { const k = num(n); return k == null || k >= line; } return p > line; };

  // ---- clean readings (C5.4) ----
  const hostOf = (u) => { const m = S(u).toLowerCase().match(/^(?:[a-z][a-z0-9+.-]*:\/\/)?([^\/?#:\s]+)/); return m ? m[1].replace(/^www\./, '').replace(/\.$/, '') : ''; };
  // fix-kit2 M-3: a depth past 10 reads the reading's top 20 (top20_json, stored since 2026-12-16) when it has one, else its top 10
  const top20Raw = (r) => { const t = pj(r && (r.top20 != null ? r.top20 : r.top20_json), null); return Array.isArray(t) && t.length ? t : null; };
  const topOf = (r, depth) => { const t = ((depth || 10) > 10 && top20Raw(r)) || pj(r && (r.top10 != null ? r.top10 : r.top10_json), []);
    return (Array.isArray(t) ? t : []).slice(0, depth || 10).map((x, i) => (typeof x === 'string' ? { domain: hostOf(x), kind: '', p: i + 1 }
      : { domain: hostOf(x && (x.domain || x.d || x.url || x.u || x.host)), kind: S(x && (x.kind || x.k)), p: num(x && x.p) > 0 ? num(x.p) : i + 1 })).filter(x => x.domain); };
  const top10Of = (r) => topOf(r, 10);
  const isSocial = (d, kind) => /^(social|forum|ugc|video)$/i.test(S(kind)) || CONFIG.clean.social.some(s => d === s || d.endsWith('.' + s));
  /** top-10 overlap of two readings by site (domain), 0..1; null when either has no top 10 */
  const overlap = (a, b) => { const A = new Set(top10Of(a).map(x => x.domain)), B = new Set(top10Of(b).map(x => x.domain));
    if (!A.size || !B.size) return null; let k = 0; for (const d of A) if (B.has(d)) k++; return Math.round(k / Math.max(A.size, B.size) * 100) / 100; };
  const posOf = (r) => num(r && (r.site_position != null && r.site_position !== '' ? r.site_position : r.position));
  /** C5.4: a reading counts only when it is a queue reading of the full page (n >= 20), with at most 2 social / forum hosts in its top 10, and
   *  our site found or the same results page as the last clean reading (top-10 overlap >= 40%). Live weekly readings never count; a reading the
   *  engine flagged unread / poisoned (RS) or failed never counts. */
  const clean = (reading, lastClean) => { const r = reading || {}; const c = CONFIG.clean;
    const no = (why) => ({ clean: false, why, overlap: null, social: null });
    if (S(r.failed)) return no('failed');
    if (bool(r.unread)) return no('unread');
    if (bool(r.poisoned)) return no('poisoned');
    if (S(r.src).toLowerCase() !== 'queue') return no('not_queue');
    if (r.clean === false || S(r.clean) === 'false') return no('stored_not_clean');
    const p = posOf(r); if (p == null || p < 0) return no('unread');
    const n = num(r.n); if (n == null || n < c.min_n) return no('few_results');
    const top = top10Of(r); const social = top.filter(x => isSocial(x.domain, x.kind)).length;
    const ov = lastClean ? overlap(r, lastClean) : null;
    // fix-kit M4: a reading that FOUND our page is the poison check passed (resolve_poisoned_results is on): the social / forum cap only
    // judges a not-found reading (a page of social results may be a substitute page that hides ours)
    if (p > 0) return { clean: true, why: '', overlap: ov, social };
    if (social > c.max_social) return { clean: false, why: 'social', overlap: null, social };
    if (ov == null) return { clean: false, why: 'no_anchor', overlap: null, social };
    return ov >= c.min_overlap ? { clean: true, why: '', overlap: ov, social } : { clean: false, why: 'moved', overlap: ov, social };
  };
  /** readings (seo_rank_readings rows and, shown only, the weekly live rows) -> sorted oldest first, each with its clean verdict */
  const readingsOf = (list, now) => { const today = dayOf(now);
    const rows = arr(list).map(r => ({ ...r, day: dayOf(r.checked_at || r.day) })).filter(r => r.day && (!today || (r.day <= today && daysBetween(r.day, today) <= CONFIG.history_days)))
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : S(a.checked_at) < S(b.checked_at) ? -1 : S(a.checked_at) > S(b.checked_at) ? 1 : 0));
    let last = null;
    return rows.map(r => { const v = clean(r, last); const o = { ...r, site_position: posOf(r), clean: v.clean, clean_why: v.why }; if (v.clean) last = o; return o; }); };
  /** one read per search per read_gap_days (C3.2) */
  const readDue = (readings, now) => { const today = dayOf(now);
    const qs = arr(readings).filter(r => S(r.src).toLowerCase() === 'queue' && !S(r.failed)).map(r => dayOf(r.checked_at)).filter(Boolean).sort();
    const last = qs[qs.length - 1]; return !last || daysBetween(last, today) >= CONFIG.read_gap_days; };

  // ---- Google's own figure (C4 / C5.3) ----
  /** the Search Console range the rp_* requests read: range_days ending lag_days before `now` (final data only) */
  const gscRange = (now) => { const end = addDays(dayOf(now), -CONFIG.windows.lag_days); return { start: addDays(end, -(CONFIG.windows.range_days - 1)), end }; };
  const rowOf = (r) => { const k = Array.isArray(r.keys) ? r.keys : [];
    return { date: dayOf(r.date != null ? r.date : k[0]), page: S(r.page != null ? r.page : k[1]), impressions: num(r.impressions != null ? r.impressions : r.imp) || 0,
      clicks: num(r.clicks) || 0, position: num(r.position != null ? r.position : r.pos) }; };
  const byDay = (rows) => { const m = new Map(); for (const r of arr(rows).map(rowOf)) { if (!r.date) continue; if (!m.has(r.date)) m.set(r.date, []); m.get(r.date).push(r); } return m; };
  const eachDay = (from, to, f) => { for (let d = from, i = 0; d && d <= to && i < 400; d = addDays(d, 1), i++) f(d); };
  // query level (rp_q, dimensions date + page): per day the site's best page; the window's position = impression-weighted daily best
  const qWin = (m, from, to, target) => { let imp = 0, clicks = 0, days = 0, w = 0, wi = 0, ti = 0, tw = 0; const pages = new Map(); const best = [];
    eachDay(from, to, (d) => { const rs = (m.get(d) || []).filter(r => r.impressions > 0 && r.position != null && r.position > 0); if (!rs.length) return; days++;
      for (const r of rs) { imp += r.impressions; clicks += r.clicks; const k = urlKey(r.page) || r.page; const p = pages.get(k) || { url: r.page, imp: 0, w: 0 };
        p.imp += r.impressions; p.w += r.position * r.impressions; pages.set(k, p); if (target && sameUrl(r.page, target)) { ti += r.impressions; tw += r.position * r.impressions; } }
      const b = rs.reduce((a, x) => (x.position < a.position ? x : a)); w += b.position * b.impressions; wi += b.impressions; best.push(b.position); });
    const top = [...pages.values()].sort((a, b) => b.imp - a.imp || a.w / a.imp - b.w / b.imp)[0] || null;
    return { from, to, position: wi ? r1(w / wi) : null, impressions: imp, clicks, days, top_page: top ? top.url : '', median: r1(median(best)),
      target_position: ti ? r1(tw / ti) : null, target_impressions: ti }; };
  // page level (rp_p) and site level (rp_site), dimensions date only
  const dWin = (m, from, to) => { let imp = 0, clicks = 0, days = 0, w = 0, last = '';
    eachDay(from, to, (d) => { const rs = (m.get(d) || []); const i = rs.reduce((s, r) => s + r.impressions, 0); if (!i) return; days++; imp += i;
      clicks += rs.reduce((s, r) => s + r.clicks, 0); w += rs.reduce((s, r) => s + (r.position || 0) * r.impressions, 0); last = d; });
    return { from, to, impressions: imp, clicks, days, position: imp && w ? r1(w / imp) : null, last }; };
  /** one-sided binomial P(X <= k | n, p) */
  const binomCdf = (k, n, p) => { if (n <= 0 || p <= 0) return 1; if (p >= 1) return k >= n ? 1 : 0; if (k >= n) return 1;
    let lp = n * Math.log(1 - p); let s = Math.exp(lp); const ratio = Math.log(p / (1 - p));
    for (let i = 1; i <= k; i++) { lp += Math.log((n - i + 1) / i) + ratio; s += Math.exp(lp); } return Math.min(1, s); };
  /** V1 F1 / F8 / F24: did the page's share of the site's market impressions fall? The expected part of the page's impressions in the cur window
   *  follows the site's own impressions (1/3 for 14 vs 28 days when there is no site figure), so fewer searches overall are not a fall. */
  const shareTest = (pageCur, pageBase, siteCur, siteBase) => { const W = CONFIG.windows;
    const n = pageCur + pageBase, k = pageCur; const p0 = siteCur + siteBase > 0 ? siteCur / (siteCur + siteBase) : W.cur / (W.cur + W.base);
    const share = siteCur > 0 ? pageCur / siteCur : null, share_prev = siteBase > 0 ? pageBase / siteBase : null;
    const p = n ? binomCdf(k, n, p0) : 1;
    const drop = share != null && share_prev != null ? share < CONFIG.share_fall * share_prev : pageCur / W.cur < CONFIG.share_fall * (pageBase / W.base);
    return { n, k, p0: Math.round(p0 * 1000) / 1000, p: Math.round(p * 10000) / 10000, falls: n >= CONFIG.binom_min_n && p < CONFIG.alpha && drop,
      share: share == null ? null : Math.round(share * 10000) / 10000, share_prev: share_prev == null ? null : Math.round(share_prev * 10000) / 10000 }; };
  /** C5.3: Google's figure for one search in one market from the daily rp_q / rp_p / rp_site rows ({date, page, impressions, clicks, position}
   *  or the API's {keys, ...}). end = the last final day the request read ('YYYY-MM-DD', RST.gscRange(now).end). q_rows not an array = Search
   *  Console could not be read: { read: false } (never "no impressions"). */
  const google = (o) => { const x = o || {}; if (!Array.isArray(x.q_rows)) return { read: false };
    const W = CONFIG.windows; const E = dayOf(x.end); if (!E) return { read: false };
    let target = S(x.target_url); const dom = hostOf(x.domain);
    const pageOfRow = (r) => S(r.page != null ? r.page : (Array.isArray(r.keys) ? r.keys[1] : ''));
    const ours = (u) => !dom || !u || hostOf(u) === dom || hostOf(u).endsWith('.' + dom);
    const q = byDay(arr(x.q_rows).filter(r => ours(pageOfRow(r))));
    const pm = Array.isArray(x.p_rows) ? byDay(x.p_rows) : null; const sm = Array.isArray(x.site_rows) ? byDay(x.site_rows) : null;
    const w = (back, len) => ({ from: addDays(E, -(back + len - 1)), to: addDays(E, -back) });
    const cw = w(0, W.cur), bw = w(W.cur, W.base), lw = w(0, W.last), pw = w(W.week, W.cur);
    // fix-kit L1: a watched search with no target page (no ladder) is followed on Google's own top page of ours for it (base window first)
    let target_from = target ? 'input' : '';
    if (!target) { const t0 = qWin(q, bw.from, bw.to, '').top_page || qWin(q, cw.from, cw.to, '').top_page; if (t0) { target = t0; target_from = 'gsc'; } }
    const bl = []; for (let i = 0; i < W.baseline_n; i++) bl.push(w(W.cur + i * W.baseline_len, W.baseline_len));
    const cur = qWin(q, cw.from, cw.to, target), base = qWin(q, bw.from, bw.to, target), last7 = qWin(q, lw.from, lw.to, target), prev = qWin(q, pw.from, pw.to, target);
    const baseline = bl.map(b => qWin(q, b.from, b.to, target));
    const weeks = []; for (let i = 3; i >= 0; i--) { const ww = w(i * W.week, W.week); weeks.push(qWin(q, ww.from, ww.to, target)); }
    const m28w = qWin(q, w(0, CONFIG.earned.window).from, E, target);
    const thin = cur.impressions < CONFIG.thin.cur_min_impr || m28w.days < CONFIG.thin.days28_min;
    const thin_why = !thin ? '' : cur.impressions < CONFIG.thin.cur_min_impr ? 'few_impressions' : 'few_days';
    // fix-kit H2: thinness is judged on the period BEFORE the fall too. A search that had a usable figure in the base window and lost most of
    // its impressions while the site's market impressions did not (the share test on the QUERY's impressions) collapsed: that is Google's own
    // evidence of a fall, never "Google shows this search too rarely"
    const base_thin = base.impressions < CONFIG.thin.base_min_impr || base.days < CONFIG.thin.days28_min;
    const strength = thin ? 'thin' : cur.impressions >= CONFIG.thin.strong_impr ? 'strong' : 'moderate';
    // the page (the target address, no query filter: keeps anonymised searches); without rp_p rows, the target's rows of the search
    const pageWin = (from, to) => { if (pm) return dWin(pm, from, to); const v = qWin(q, from, to, target); return { from, to, impressions: v.target_impressions, clicks: null, days: null, position: v.target_position, last: '' }; };
    const pc = pageWin(cw.from, cw.to), pb = pageWin(bw.from, bw.to);
    const blFrom = bl[bl.length - 1].from, blTo = bl[0].to; const pbl = pageWin(blFrom, blTo);
    const lambda = Math.round(pbl.impressions / (daysBetween(blFrom, blTo) + 1) * 1000) / 1000;
    let lastImp = ''; const rangeFrom = addDays(E, -(W.range_days - 1));
    if (pm) eachDay(rangeFrom, E, (d) => { if ((pm.get(d) || []).some(r => r.impressions > 0)) lastImp = d; });
    else eachDay(rangeFrom, E, (d) => { if ((q.get(d) || []).some(r => r.impressions > 0 && (!target || sameUrl(r.page, target)))) lastImp = d; });
    const zero_days = lastImp ? daysBetween(lastImp, E) : W.range_days;
    const sc = sm ? dWin(sm, cw.from, cw.to) : null, sb = sm ? dWin(sm, bw.from, bw.to) : null;
    const st = shareTest(pc.impressions, pb.impressions, sc ? sc.impressions : 0, sb ? sb.impressions : 0);
    const qst = shareTest(cur.impressions, base.impressions, sc ? sc.impressions : 0, sb ? sb.impressions : 0);
    const collapse = !base_thin && qst.falls;
    // fix-kit M3: the last 7 final days lost most of the search's impressions (pro rata of the base window): Google's 14-day figure lags a fall
    const fading = !base_thin && last7.impressions / W.last < CONFIG.share_fall * (base.impressions / W.base);
    const qbl = baseline.reduce((t, b) => t + b.impressions, 0); const q_lambda = Math.round(qbl / (W.baseline_n * W.baseline_len) * 1000) / 1000;
    let lastQ = ''; eachDay(rangeFrom, E, (d) => { if ((q.get(d) || []).some(r => r.impressions > 0)) lastQ = d; });
    const q_zero_days = lastQ ? daysBetween(lastQ, E) : W.range_days;
    const clicks_fall = sc && sb && sb.clicks > 0 ? Math.round((1 - (sc.clicks / W.cur) / (sb.clicks / W.base)) * 1000) / 1000 : null;
    const demand_fell = !thin && base.impressions >= CONFIG.thin.base_min_impr && cur.impressions / W.cur < CONFIG.share_fall * (base.impressions / W.base);
    const m28 = m28w;
    const daily = []; eachDay(rangeFrom, E, (d) => { const rs = (q.get(d) || []).filter(r => r.impressions > 0 && r.position != null && r.position > 0); if (!rs.length) return;
      const b = rs.reduce((a, v) => (v.position < a.position ? v : a)); daily.push({ date: d, position: b.position, impressions: rs.reduce((s, v) => s + v.impressions, 0), page: b.page }); });
    return { read: true, end: E, thin, thin_why, strength, base_thin, collapse, fading, q_share_test: qst, q_lambda, q_zero_days, target_url: target, target_from,
      windows: { cur, base, last7, prev, baseline, weeks }, median28: { position: m28.median, days: m28.days },
      page: { read: !!pm, cur: pc, base: pb, lambda, last_impression: lastImp, zero_days },
      site: sc ? { cur: sc, base: sb, clicks_fall } : null, share: st.share, share_prev: st.share_prev, share_test: st, demand_fell, daily }; };

  // ---- honeymoon, earned, baseline (C5.6 / C5.7) ----
  const honeymoonEnd = (first) => { const d = dayOf(first); return d ? addDays(d, CONFIG.honeymoon_days) : ''; };
  const cleanSince = (readings, now, hm) => { const today = dayOf(now);
    return readingsOf(readings, now).filter(r => r.clean && (!hm || r.day >= hm) && (!today || daysBetween(r.day, today) <= CONFIG.history_days)); };
  /** C5.6 (V1 F4, F20): the search really ranked, outside the first honeymoon_days after the page's first publish: Google's figure on >= 5 days
   *  of a 28-day window with a median position <= 20, or 3 clean readings <= 20 within 120 days. Sticky once earned (prev row). */
  // fix-kit L2: sticky while its evidence is recent: a search earned once and never seen again within expire_days (180) is no longer earned
  // (seen = the last day Google's figure or the clean readings showed it earned, kept in basis_json.earned_seen)
  const earned = (o) => { const x = o || {}; const p = x.prev || null; const today = dayOf(x.now);
    const hm = honeymoonEnd(x.first_published); const E = CONFIG.earned;
    const g = x.google && x.google.read ? x.google : null;
    if (g) { const daily = g.daily.filter(d => !hm || d.date >= hm);
      for (let e = g.end, i = 0; i < 12; e = addDays(e, -E.step_days), i++) { if (hm && e < hm) break; const from = addDays(e, -(E.window - 1));
        const ds = daily.filter(d => d.date >= from && d.date <= e); if (ds.length >= E.min_days && median(ds.map(d => d.position)) <= E.max_pos) return { earned: true, by: 'google', seen: today }; } }
    if (cleanSince(x.readings, x.now, hm).filter(r => r.site_position > 0 && r.site_position <= E.max_pos).length >= E.clean_n) return { earned: true, by: 'clean', seen: today };
    if (p && bool(p.earned)) { const seen = S((pj(p.basis_json, {}) || {}).earned_seen) || dayOf(p.updated_at);
      if (!seen || !today || daysBetween(seen, today) <= E.expire_days) return { earned: true, by: 'before', seen }; }
    return { earned: false, by: '', seen: '' }; };
  /** C5.7: the baseline position: Google (median of the 4 x 14-day windows before cur) when they hold enough data, else the best position held
   *  in 2 of 3 consecutive clean readings within 120 days; the honeymoon never counts. */
  const heldBest = (cl) => { let best = null; for (let i = 0; i + 2 < cl.length; i++) { const t = cl.slice(i, i + 3).map(r => (r.site_position > 0 ? r.site_position : Infinity)).sort((a, b) => a - b);
    if (Number.isFinite(t[1]) && (best == null || t[1] < best)) best = t[1]; } return best; };
  const baseline = (o) => { const x = o || {}; const hm = honeymoonEnd(x.first_published);
    const g = x.google && x.google.read ? x.google : null; const cl = cleanSince(x.readings, x.now, hm);
    if (g) { const ws = g.windows.baseline.filter(w => w.days > 0 && w.position != null && (!hm || w.from >= hm));
      const imp = ws.reduce((s, w) => s + w.impressions, 0), days = ws.reduce((s, w) => s + w.days, 0);
      if (ws.length >= 2 && imp >= CONFIG.thin.base_min_impr && days >= CONFIG.thin.days28_min) { const gb = r1(median(ws.map(w => w.position)));
        // fix-kit H5: Search Console counts an AI Overview citation at the block's place; when our clean ORGANIC readings of the same weeks (before
        // Google's cur window, at least 3) already held a place past the line of Google's figure, the organic place is the baseline
        const org = heldBest(cl.filter(r => r.day < g.windows.cur.from)); const Lg = fallLine(gb);
        if (org != null && Lg.line != null && org > Lg.line && cl.filter(r => r.day < g.windows.cur.from).length >= 3) return { baseline: org, baseline_src: 'tracker' };
        return { baseline: gb, baseline_src: 'gsc' }; } }
    const best = heldBest(cl);
    return best == null ? { baseline: null, baseline_src: '' } : { baseline: best, baseline_src: 'tracker' }; };

  // ---- settle and freeze (C5.8) ----
  /** RST.settle takes SP.settle's answer for the page (never a second settle rule) and adds only the title-only change (14 days). It blocks
   *  actions, never detection. An unread answer (null) blocks actions too (fails safe). o: { now, title_changed_at } */
  const settle = (sp, o) => { const x = o || {}; const today = dayOf(x.now);
    if (!sp || typeof sp !== 'object') return { settling: true, until: '', since: '', by: 'unread', why: 'We could not read when this page last changed, so nothing changes it this week.', needs_fix: '' };
    const out = { settling: !!sp.settling, until: S(sp.until), since: S(sp.since), by: sp.settling ? 'sp' : '', why: S(sp.why), needs_fix: S(sp.needs_fix) };
    const tc = dayOf(x.title_changed_at);
    if (!out.settling && !out.needs_fix && tc && today) { const until = addDays(tc, CONFIG.title_settle_days);
      if (today < until) return { ...out, settling: true, since: tc, until, by: 'title', why: 'The page title changed on ' + tc + '. Give Google until ' + until + ' before changing the page again.' }; }
    return out; };
  /** Google updates as windows: seo_google_events rows ({kind, status, started_at, ended_at, title}) or seo_events.json marks ({name, start, end}) */
  const updateWindows = (events) => arr(events).map(e => { const name = S(e.title || e.name);
    const kind = S(e.kind).toLowerCase() || (/core update/i.test(name) ? 'core' : /spam update/i.test(name) ? 'spam' : 'other');
    const start = dayOf(e.started_at || e.start), end = dayOf(e.ended_at || e.end); const status = S(e.status).toLowerCase() || (end ? 'complete' : '');
    return { kind, title: name, start, end, status, event_id: S(e.event_id) }; })
    .filter(w => CONFIG.freeze.kinds.includes(w.kind) && w.start)
    .filter((w, i, all) => all.findIndex(v => v.kind === w.kind && v.start === w.start) === i);
  /** C5.8 (as IX.freeze, _index_kit.js): actions held from an update's start to its end + 7 days, verdict cards to its end + 14; a rollout still
   *  open after freeze.max_days does not hold; an announced update starting within 7 days holds refreshes (due). */
  const freeze = (events, now) => { const today = dayOf(now); const F = CONFIG.freeze;
    const out = { frozen: false, verdicts_held: false, due: false, until_actions: '', until_verdicts: '', event: null, reason: '' };
    if (!today) return out;
    // every window is read: an update still rolling out holds with no end date (it wins), else the finished window that holds the longest
    let rolling = null, done = null, due = null;
    for (const w of updateWindows(events)) {
      if (w.start > today) { if (/announc|schedul|due|upcoming/.test(w.status) && daysBetween(today, w.start) <= F.due_days && (!due || w.start < due.start)) due = w; continue; }
      if (!w.end || w.status === 'rolling_out') { if (daysBetween(w.start, today) <= F.max_days && (!rolling || w.start > rolling.start)) rolling = w; continue; }
      const uv = addDays(w.end, F.verdicts_after); if (today <= uv && (!done || uv > addDays(done.end, F.verdicts_after))) done = w; }
    if (done) { const ua = addDays(done.end, F.actions_after), uv = addDays(done.end, F.verdicts_after);
      out.verdicts_held = true; out.until_verdicts = uv; out.event = done; if (today <= ua) { out.frozen = true; out.until_actions = ua; }
      out.reason = 'Google\'s ' + (done.title || 'update') + ' ran from ' + done.start + ' to ' + done.end + '. We look again on ' + (today <= ua ? ua : uv) + '.'; }
    if (rolling) { out.frozen = true; out.verdicts_held = true; out.until_actions = ''; out.until_verdicts = ''; out.event = rolling;
      out.reason = 'Google\'s ' + (rolling.title || 'update') + ' is rolling out (since ' + rolling.start + '): changes wait until it finishes.'; }
    if (due) { out.due = true; if (!out.event) { out.event = due; out.reason = 'Google has announced ' + (due.title || 'an update') + ' for ' + due.start + '. We suggest waiting until it ends.'; } }
    return out; };

  // ---- displaced (C5.10) ----
  /** Google's top page for the search in the market is another of ours in both windows, or 2 of the last 3 clean readings show another of ours.
   *  One window or one reading is a flicker, never displaced. */
  const displaced = (o) => { const x = o || {}; const target = S(x.target_url); if (!urlKey(target)) return { displaced: false, holder_url: '', src: '' };
    const g = x.google && x.google.read ? x.google : null;
    if (g) { const c = g.windows.cur.top_page, b = g.windows.base.top_page;
      if (c && b && !sameUrl(c, target) && !sameUrl(b, target)) return { displaced: true, holder_url: c, src: 'google' }; }
    const cl = readingsOf(x.readings, x.now).filter(r => r.clean && r.site_position > 0 && S(r.site_url)).slice(-3);
    const other = cl.filter(r => !sameUrl(r.site_url, target));
    if (cl.length >= 2 && other.length >= 2) { const cnt = new Map(); for (const r of other) { const k = urlKey(r.site_url); if (!cnt.has(k)) cnt.set(k, { url: r.site_url, n: 0 }); cnt.get(k).n++; }
      const h = [...cnt.values()].sort((a, b) => b.n - a.n)[0]; return { displaced: true, holder_url: h.url, src: 'clean' }; }
    return { displaced: false, holder_url: '', src: '' }; };

  // ---- basis (C5.14): every figure says what it stands on ----
  const basis = (o) => { const x = o || {}; const g = x.google && x.google.read ? x.google : null; const rs = arr(x.readings);
    return { clean_n: rs.filter(r => r.clean === true).length, google_days: g ? g.windows.cur.days : null, google_impr: g ? g.windows.cur.impressions : null,
      checked_of: rs.filter(r => S(r.src).toLowerCase() === 'queue').length, window_days: CONFIG.windows.cur, g_thin: g ? g.thin : null, g_end: g ? g.end : '',
      g_base_thin: g ? !!g.base_thin : null, g_collapse: g ? !!g.collapse : null }; };

  // ---- states (C5.9, C6.3) ----
  const OPEN = ['watch', 'slipping', 'lost', 'recovering'];   // an episode is open while the row is in one of these
  const episodeOpen = (row) => OPEN.includes(S(row && row.state));
  const evList = (row) => { const e = pj(row && row.events_json, []); return Array.isArray(e) ? e.filter(v => v && typeof v === 'object') : []; };
  /** 0 chip only, 1 weekly report line, 2 decision card (a confirmed fall of an earned search), 3 same-day alert (the ranked page is broken) */
  const tier = (row, ctx) => { const r = row || {}; const c = ctx || {}; const st = S(r.state);
    if ((S(r.diagnosis) === 'D1' || S(r.diagnosis) === 'D1b') && S(r.diagnosis_sure) === 'sure') return bool(r.earned) ? 3 : 1;
    if (FELL.includes(st) && bool(r.earned)) {
      if (S(r.diagnosis) === 'D0') return 1;
      if (S(r.diagnosis) === 'D5' && S(r.diagnosis_sure) === 'sure') return 1;
      if (['update', 'top3_grace', 'decided', 'refresh_waiting'].includes(S(r.hold_reason))) return 1;
      return 2; }
    return c.changed || ['demand_down', 'displaced', 'line_only', 'settled_lower', 'thin', 'lost_unsure', 'leave_reminder', 'organic_held', 'ai_answer', 'drifting'].includes(S(r.hold_reason)) ? 1 : 0; };
  const COLS = ['key', 'site_id', 'domain', 'keyword', 'location_code', 'ladder_id', 'rung', 'target_url', 'holder_url', 'site_url', 'displaced', 'earned',
    'state', 'state_since', 'prev_state', 'hold_reason', 'episode', 'episode_at', 'band', 'baseline', 'baseline_src', 'site_position', 'target_position',
    'g_position', 'g_impressions', 'g_days', 'g_prev_position', 'g_prev_impressions', 'share', 'share_prev', 'diagnosis', 'diagnosis_sure', 'diagnosis_json',
    'choices_json', 'incident', 'tier', 'action', 'action_at', 'action_ref', 'outcome', 'outcome_at', 'attempts', 'events_json', 'basis_json', 'mode', 'updated_at'];
  /** the state of one search after this run (C5.9). prev = the stored seo_keyword_state row (or null); input = { now, site_id, domain, keyword,
   *  location_code, ladder_id, rung, target_url, first_published (first publish of the page), readings (queue rows + live rows of 120 days),
   *  google (RST.google answer), freeze (RST.freeze answer), decision (the latest seo_rank_decisions row of this key, published_at = the
   *  content-log publish of its request_id), mode }. A -1 / failed / not-clean reading never moves a state; an unread Google with no new clean
   *  reading changes nothing. Returns exactly the KEYWORD_STATE_COLS; RST.step adds diagnosis, choices and the final tier. */
  const next = (prev, input) => { const x = input || {}; const p = prev && typeof prev === 'object' ? prev : null;
    const now = isoOf(x.now); const today = now.slice(0, 10); const C = CONFIG;
    const g = x.google && x.google.read ? x.google : null;
    const readings = readingsOf(x.readings, now); const cl = readings.filter(r => r.clean);
    const fresh = !p || !!g || cl.some(r => !S(p.updated_at) || r.day > dayOf(p.updated_at) || S(r.checked_at) > S(p.updated_at));
    const key = S(x.key) || stateKey(x.site_id || (p && p.site_id), x.keyword || (p && p.keyword), x.location_code != null ? x.location_code : p && p.location_code);
    const base = { key, site_id: S(x.site_id || (p && p.site_id)), domain: S(x.domain || (p && p.domain)), keyword: S(x.keyword || (p && p.keyword)),
      location_code: num(x.location_code != null ? x.location_code : p && p.location_code), ladder_id: S(x.ladder_id != null ? x.ladder_id : p && p.ladder_id),
      rung: num(x.rung != null ? x.rung : p && p.rung), target_url: S(x.target_url || (p && p.target_url)) };
    if (p && !fresh) { const keep = {}; for (const c of COLS) keep[c] = p[c] == null ? '' : p[c]; return { ...keep, ...base, mode: modeOf(x.mode || p.mode) }; }
    const hm = honeymoonEnd(x.first_published); const inHoney = !!hm && today < hm;
    const ea = earned({ google: g, readings: x.readings, first_published: x.first_published, now, prev: p });
    const prevState = p ? S(p.state) : ''; const wasOpen = OPEN.includes(prevState);
    // an open episode keeps the baseline it opened with (a fall must not become the new normal while it is being decided)
    const bl0 = wasOpen && num(p.baseline) != null ? { baseline: num(p.baseline), baseline_src: S(p.baseline_src) } : baseline({ google: g, readings: x.readings, first_published: x.first_published, now });
    // fix-kit M1: a slow slide moves the 56-day baseline down with the page, so it never crosses a line. The best sustained baseline of the last
    // anchor_days is kept (basis_json.anchor / anchor_at, refreshed while the page holds within a place of it) and the line is drawn from it
    const pbj = (p && pj(p.basis_json, {})) || {};
    let anchor = num(pbj.anchor), anchor_at = S(pbj.anchor_at), anchored = false;
    if (anchor != null && (!anchor_at || daysBetween(anchor_at, today) > C.anchor_days)) { anchor = null; anchor_at = ''; }
    let bl = bl0;
    if (!wasOpen && bl0.baseline != null) {
      if (anchor == null || bl0.baseline <= anchor + 1) { if (anchor == null || bl0.baseline < anchor) anchor = bl0.baseline; anchor_at = today; }
      else if (fallLine(anchor).can_slip) { bl = { baseline: anchor, baseline_src: bl0.baseline_src }; anchored = true; }
    }
    const L = fallLine(bl.baseline); const line = L.line;
    const thin = !g || g.thin;
    const collapse = !!g && !!g.collapse, fading = !!g && !!g.fading;
    const thinHold = thin && !collapse;   // fix-kit H2: a collapsed search is never "too rare to tell"
    const gCur = g && !g.thin ? g.windows.cur.position : null, gPrevW = g && !g.thin ? g.windows.prev.position : null, g7 = g ? g.windows.last7.position : null;
    const latest = cl[cl.length - 1] || null;
    const pos = gCur != null ? gCur : latest ? latest.site_position : null;
    const recent = cl.filter(r => daysBetween(r.day, today) <= C.recent_days);
    const past = (r) => pastLine(r.site_position, line, r.n);
    const epFrom = wasOpen ? dayOf(p.episode_at) : '';
    // signals past the line
    const gPast = L.can_slip && gCur != null && gCur > line;
    // R5: a moderate figure (4-9 impressions in 14 days) must be 2 more places past the line than a strong one
    const gMargin = g && g.strength === 'moderate' ? C.thin.moderate_margin : 0;
    const gConf = gPast && gCur > line + gMargin && g7 != null && g7 > line;
    const gGone = L.can_slip && !!g && g.windows.base.days >= C.thin.days28_min && g.windows.cur.impressions === 0;
    const cPastLatest = L.can_slip && !!latest && daysBetween(latest.day, today) <= C.recent_days && past(latest);
    const pastList = recent.filter(past);
    const cPast2 = cPastLatest && pastList.length >= 2 && daysBetween(pastList[0].day, pastList[pastList.length - 1].day) >= C.clean_apart_days;
    // signals back (hysteresis), counted from the episode's start
    const after = cl.filter(r => !epFrom || r.day >= epFrom);
    const cBack = L.can_slip && after.length >= 1 && !past(after[after.length - 1]);
    const cBack2 = L.can_slip && after.length >= 2 && !past(after[after.length - 1]) && !past(after[after.length - 2]);
    const gBack = L.can_slip && gCur != null && gCur <= line;
    const gBack2 = gBack && gPrevW != null && gPrevW <= line;
    // lost (V1 F1): not found in 3 clean readings over >= 14 days AND no page impressions for >= max(14, 4.6 / lambda) days; never when lambda < 1/7
    const last3 = cl.slice(-C.lost.clean_n);
    const nf3 = last3.length === C.lost.clean_n && last3.every(r => r.site_position === 0) && daysBetween(last3[0].day, last3[last3.length - 1].day) >= C.lost.span_days;
    const lambda = g ? g.page.lambda : null;
    const lostP = nf3 && !!g && lambda != null && lambda >= C.lost.min_lambda && g.page.zero_days >= Math.max(C.lost.min_days, C.lost.lambda_k / lambda);
    // fix-kit H2: a page that also earns other searches never loses all its impressions: the SEARCH's own impressions (query lambda) decide
    const qLam = g ? num(g.q_lambda) : null;
    const lostQ = nf3 && collapse && qLam != null && qLam >= C.lost.min_lambda && num(g.q_zero_days) >= Math.max(C.lost.min_days, C.lost.lambda_k / qLam);
    const lostOk = lostP || lostQ;
    const lostUnsure = nf3 && !lostOk;
    const shareFalls = !!g && g.share_test.falls;
    // slipping (earned only): Google not thin: the cur window AND the last 7 final days past the line; Google thin: 2 clean readings >= 7 days apart
    // past the line AND the page's share of the market falls (binomial); otherwise watch with hold_reason thin
    // fix-kit H2: or the search's impressions collapsed (Google's own evidence) and 2 clean readings >= 7 days apart are past the line
    const slipG = L.can_slip && !thin && gConf;
    const slipC = L.can_slip && cPast2 && ((thin && shareFalls) || collapse);
    // fix-kit H5: a fall in Google's figure only, while 2+ clean ORGANIC readings in Google's cur window stayed found within the line (an AI
    // Overview citation lost, a results-page feature): no fall of the page's organic place. A line (tier 1), never a card. The readings name
    // an AI Overview only when they carry one (aio: present / cited); the step-1 read does not ask for it, so the hold is 'organic_held'
    const orgNow = g ? cl.filter(r => r.day >= g.windows.cur.from) : [];
    const organicHeld = slipG && !slipC && orgNow.length >= 2 && orgNow.every(r => r.site_position > 0 && !past(r));
    const aioSeen = orgNow.some(r => /^(present|cited)$/i.test(S(r.aio)));
    const slip = (slipG && !organicHeld) || slipC;
    let hold = '';
    const nonFall = () => {
      if (inHoney && !ea.earned) return 'new';
      // RP phase 8 L3 (2026-12-16): a search we never ranked for (not earned, no clean reading found us, no Google figure) is `new`, whether it is a
      // ladder rung or a watched search; it was `holding` for a watched search (no publish date, so no honeymoon), which a "Holding" chip misreads
      const gEver = !!g && [g.windows && g.windows.cur, g.windows && g.windows.base, g.windows && g.windows.prev, g.median28].some(w => w && w.position != null);
      if (!ea.earned && !gEver && !(x.readings || []).some(r => r && Number(r.site_position) > 0) && !(Number(pos) > 0)) return 'new';
      const bands = cl.slice(-3).map(r => bandIdx(band(r.site_position))).filter(i => i >= 0);
      const cleanSplit = thin && bands.length >= 2 && Math.max(...bands) - Math.min(...bands) >= C.volatile.clean_bands;
      let swing = false;
      if (g && !g.thin) { const ws = g.windows.weeks.filter(w => w.position != null && w.impressions >= C.volatile.week_min_impr && w.days >= C.volatile.week_min_days);
        const nz = C.noise[band(bl.baseline != null ? bl.baseline : gCur)] || 8; let up = false, down = false;
        for (let i = 1; i < ws.length; i++) { const d = ws[i].position - ws[i - 1].position; if (d >= nz) down = true; if (d <= -nz) up = true; } swing = up && down; }
      if (cleanSplit || swing) return 'volatile';
      const top4 = cl.slice(-C.won.of);
      const wonC = top4.length >= C.won.need && top4.filter(r => r.site_position > 0 && r.site_position <= C.won.top).length >= C.won.need;
      const wonG = !!g && g.median28.days >= C.won.g_days && g.median28.position != null && g.median28.position <= C.won.g_max;
      if (wonC || wonG) return 'won';
      const gBase = g && !g.thin ? g.windows.base.position : null;
      if (gCur != null && gBase != null && gBase - gCur >= C.climb_places) return 'climbing';
      const ref = bl.baseline != null ? bandIdx(band(bl.baseline)) : cl.length >= 3 ? bandIdx(band(cl[0].site_position)) : -1;
      const two = cl.slice(-2); if (ref > 0 && two.length === 2 && two.every(r => r.site_position > 0 && bandIdx(band(r.site_position)) < ref)) return 'climbing';
      return 'holding'; };
    let raw;
    if (!ea.earned || !L.can_slip) { raw = nonFall();
      if (ea.earned && !L.can_slip && bl.baseline != null && pos != null && pos > 0 && pos - bl.baseline >= C.noise.deep) hold = 'line_only'; }
    else if (lostOk) raw = 'lost';
    else if (slip) raw = 'slipping';
    else if (organicHeld) { raw = 'watch'; hold = aioSeen ? 'ai_answer' : 'organic_held'; }
    else if (gPast || gGone || (thin && cPastLatest) || ((collapse || fading) && cPastLatest) || lostUnsure) { raw = 'watch'; hold = lostUnsure ? 'lost_unsure' : thinHold ? 'thin' : ''; }
    else { raw = nonFall();
      // fix-kit M3: Google's 14-day figure lags a fall by about 10 days. Our check "disagrees" only when the last 7 days do not agree with it
      // either, are not moving towards it, and the search's impressions are not fading
      const lp = latest ? latest.site_position : null;
      const toward = g7 != null && gCur != null && lp != null && (g7 - gCur) * (lp - gCur) > 0 && Math.abs(g7 - gCur) >= C.climb_places;
      // fix-kit2 (H5 residue): a gap that was already there in the 3 clean readings before Google's cur window (our organic place far below
      // Google's base figure, as an AI Overview citation counted at the block's place makes it) is not a new disagreement: no weekly D0 alert
      const prevCl = g ? cl.filter(r => r.day < g.windows.cur.from).slice(-3) : []; const gRef = g ? g.windows.base.position : null;
      const stableGap = prevCl.length >= 3 && gRef != null && lp > gCur && prevCl.every(r => (r.site_position > 0 ? r.site_position : 100) - gRef > C.agree_places);
      if (!thin && cPastLatest && gCur != null && lp > 0 && Math.abs(lp - gCur) > C.agree_places && !fading && !(g7 != null && Math.abs(lp - g7) <= C.agree_places) && !toward && !stableGap) hold = 'our_check_disagrees'; }
    // the client's decision for this episode (C9): stop -> parked; a refresh that went live -> recovering until outcome_at
    const dec0 = x.decision && typeof x.decision === 'object' && S(x.decision.choice) && (!p || !S(x.decision.episode) || S(x.decision.episode) === S(p.episode)) ? x.decision : null;
    // fix-kit (app fixer note 3): a refresh is live only through a published content-log row of its request (published_at). A refresh whose run
    // never published within refresh_wait_days of the decision is no decision at all (the choices open again); a missing decision row (the app
    // deletes the row of a failed run) is undecided, and a 'refresh' action carried from the previous row is dropped unless it went live
    const deadRefresh = !!dec0 && S(dec0.choice) === 'refresh' && !dayOf(dec0.published_at) && !!dayOf(dec0.at) && daysBetween(dayOf(dec0.at), today) > C.refresh_wait_days;
    const dec = deadRefresh ? null : dec0;
    const carryAction = !!p && !(S(p.action) === 'refresh' && !dec && prevState !== 'recovering' && !S(p.outcome));
    const choice = dec ? S(dec.choice) : '';
    let outcome = p ? S(p.outcome) : '', outcome_at = p ? S(p.outcome_at) : '';
    const fz = x.freeze || null;
    const events = evList(p);
    const push = (e) => { events.unshift({ at: today, ...e }); };
    let state = raw;
    if (choice === 'stop') state = 'parked';
    else if (choice === 'refresh' && dayOf(dec.published_at)) {
      const due = addDays(dayOf(dec.published_at), C.outcome_days);
      if (!outcome_at || prevState === 'recovering') outcome_at = due;
      if (today < due || (fz && fz.verdicts_held)) state = 'recovering';
      else if (prevState === 'recovering' || !outcome) { outcome = FELL.includes(raw) ? 'not_back' : ['holding', 'climbing', 'won'].includes(raw) ? 'back_up' : 'cant_tell'; push({ kind: 'outcome', outcome }); }
    }
    // hysteresis (C5.9): leaving watch needs one clean reading or a Google window back at or better than the line; leaving slipping / lost needs 2
    if (state === raw && p) {
      if (prevState === 'watch' && !FELL.includes(raw) && raw !== 'watch' && !(cBack || gBack)) { state = 'watch'; if (!hold) hold = S(p.hold_reason); }
      if (FELL.includes(prevState) && !FELL.includes(raw)) { const votes = (cBack2 ? 2 : cBack ? 1 : 0) + (gBack2 ? 2 : gBack ? 1 : 0); if (votes < 2) state = prevState; }
      if (prevState === 'lost' && raw === 'slipping') { const found = cl.filter(r => !epFrom || r.day >= epFrom).filter(r => r.site_position > 0).length
        + (g && g.windows.cur.impressions > 0 ? 1 : 0) + (g && g.windows.prev.impressions > 0 && g.windows.cur.impressions > 0 ? 1 : 0); if (found < 2) state = 'lost'; }
    }
    // episodes (C6.3): opened when a row enters watch / slipping / lost from a calm state; closed when it returns or is parked. A judged refresh that
    // left the search fallen, or a "leave" overtaken by a further fall past the next line, opens a new one (one decision per episode)
    let episode = p ? S(p.episode) : '', episode_at = p ? S(p.episode_at) : '';
    const openNew = (why) => { const id = 'ep' + today.replace(/-/g, ''); episode = id === S(p && p.episode) ? id + 'b' : id; episode_at = today; push({ kind: 'episode_open', episode, why }); };
    const nowOpen = OPEN.includes(state);
    if (nowOpen && !wasOpen && prevState !== 'parked') openNew(state);
    else if (!nowOpen && wasOpen) push({ kind: 'episode_close', episode, to: state });
    else if (nowOpen && prevState === 'recovering' && state !== 'recovering' && outcome === 'not_back') openNew('not_back');
    let attempts = num(p && p.attempts) || 0;
    const decEp = dec ? S(dec.episode) || episode : '';
    if (choice && !events.some(e => e.kind === 'decision' && e.episode === decEp && e.choice === choice)) { push({ kind: 'decision', episode: decEp, choice, by: S(dec.by), pos }); if (choice === 'refresh') attempts++; }
    let reminder = false;
    if (choice === 'leave' && FELL.includes(state) && decEp === episode) { const d = events.find(e => e.kind === 'decision' && e.choice === 'leave' && e.episode === episode);
      // the next line below the position the client left it at (past 20 there is none: "no longer found in the top 50" is the next one)
      const dp = d ? num(d.pos) : null; const nl = dp != null && dp > 0 ? (fallLine(dp).line || 50) : null;
      if (nl != null && pos != null && pastLine(pos, nl, null) && !events.some(e => e.kind === 'reopened' && e.episode === episode)) { push({ kind: 'reopened', episode }); openNew('further_fall'); }
      else if (d && daysBetween(d.at, today) >= C.leave_remind_days && !events.some(e => e.kind === 'leave_reminder' && e.episode === episode)) { push({ kind: 'leave_reminder', episode }); reminder = true; } }
    const disp = displaced({ google: g, readings: x.readings, target_url: base.target_url, now });
    // hold reasons: why a fall has no card this week (C5.9, C9.3)
    const decidedNow = !!dec && decEp === episode && ['leave', 'snooze', 'remind'].includes(choice) && (!S(dec.until) || today < dayOf(dec.until));
    if (FELL.includes(state)) {
      if (choice === 'refresh' && !dayOf(dec.published_at) && decEp === episode) hold = 'refresh_waiting';
      else if (reminder) hold = 'leave_reminder';
      else if (decidedNow) hold = 'decided';
      else if (fz && fz.verdicts_held) hold = 'update';
      else if (L.grace && daysBetween(episode_at || today, today) < C.top3_grace_days && !(pos != null && (pos === 0 || pos > 10))) hold = 'top3_grace';
      // fix-kit2 M-2 (REVIEW_VERIFY): a confirmed fall never carries a reason that says the fall is not confirmed ('thin', 'lost_unsure', a
      // reason carried by the hysteresis from the raw watch branch): the fall stands on the evidence that confirmed it
      else hold = '';
    }
    if (!FELL.includes(state) && !hold && disp.displaced && !(p && bool(p.displaced))) hold = 'displaced';
    // fix-kit M2: "fewer people searched, its position held" only when the last 7 days and the clean readings hold too and the search's share
    // of the site's impressions did not collapse (the week after a real fall the 14-day figure still reads the old place)
    if (!isHeld(state) && !hold && g && g.demand_fell && !g.share_test.falls && !collapse && !gPast && !(L.can_slip && g7 != null && g7 > line) && !cPastLatest) hold = 'demand_down';
    // fix-kit M1: below its anchor by 3+ places but not past the anchor's line: a tier 1 "drifting lower" line
    if (!isHeld(state) && !hold && anchored && pos != null && pos > 0 && pos - anchor >= C.climb_places) hold = 'drifting';
    if (!hold && prevState === 'new' && state !== 'new' && !ea.earned && cl.some(r => r.site_position > 0 && r.site_position <= 20 && hm && r.day < hm) && pos != null && (pos === 0 || pos > 20)) hold = 'settled_lower';
    const changedState = !p || prevState !== state;
    if (changedState && p) push({ kind: 'state', from: prevState, to: state, pos });
    const row = { ...base, holder_url: disp.holder_url, site_url: latest ? S(latest.site_url) : g ? S(g.windows.cur.top_page) : '', displaced: disp.displaced, earned: ea.earned,
      state, state_since: changedState ? today : S(p.state_since) || today, prev_state: changedState ? prevState : S(p.prev_state), hold_reason: hold, episode, episode_at,
      band: band(pos), baseline: bl.baseline, baseline_src: bl.baseline_src, site_position: latest ? latest.site_position : null, target_position: latest ? num(latest.target_position) : null,
      g_position: g ? g.windows.cur.position : null, g_impressions: g ? g.windows.cur.impressions : null, g_days: g ? g.windows.cur.days : null,
      g_prev_position: g ? g.windows.base.position : null, g_prev_impressions: g ? g.windows.base.impressions : null,
      share: g ? g.share : null, share_prev: g ? g.share_prev : null,
      diagnosis: p ? S(p.diagnosis) : '', diagnosis_sure: p ? S(p.diagnosis_sure) : '', diagnosis_json: p ? S(p.diagnosis_json) : '', choices_json: p ? S(p.choices_json) : '',
      incident: p && FELL.includes(state) ? S(p.incident) : '', tier: 0,
      action: dec ? choice : carryAction ? S(p.action) : '', action_at: dec ? S(dec.at) : carryAction ? S(p.action_at) : '', action_ref: dec ? S(dec.request_id) : carryAction ? S(p.action_ref) : '',
      outcome, outcome_at, attempts, events_json: JSON.stringify(events.slice(0, C.events_max)),
      basis_json: JSON.stringify({ ...basis({ google: g, readings }), line, first_bad_at: '', anchor, anchor_at, earned_seen: ea.seen || '',
        // fix-kit2 M8: could Look after ever act on this search (the app says it per ladder); the rule itself (lookAfterMay) is unchanged
        ...(() => { const la = lookAfterReach({ earned: ea.earned, baseline: bl.baseline, state }, g); return { look_after_can: la.can, look_after_why: la.why }; })() }),
      mode: modeOf(x.mode || (p && p.mode)), updated_at: now };
    if (!isHeld(state) || state === 'parked') { row.diagnosis = ''; row.diagnosis_sure = ''; row.diagnosis_json = ''; row.choices_json = ''; }
    row.tier = tier(row, { changed: changedState && !!p });
    return row; };
  /** did anything the client or the app reads change (upsert changed rows only, C6.1)? */
  const changed = (prev, row) => !prev || COLS.some(c => c !== 'updated_at' && S(prev[c]) !== S(row && row[c]));
  /** RP phase 8 L2 (2026-12-16): did anything the CLIENT sees change? (the callback's rank_protect.changed). A rewritten row whose only change is
   *  the mode (shadow -> on), a position or a basis is written (changed above) but is not news to the client. A new row counts. */
  const VISIBLE = ['state', 'hold_reason', 'displaced', 'holder_url', 'earned', 'episode', 'baseline', 'diagnosis', 'diagnosis_sure', 'choices_json', 'incident', 'tier', 'action', 'outcome'];
  const visibleChanged = (prev, row) => !prev || VISIBLE.some(c => S(prev[c]) !== S(row && row[c]));

  // ---- the first bad day (for D3o / D5 / large falls): the start of the trailing run past the line in Google's days and the clean readings ----
  const firstBad = (row, o) => { const x = o || {}; const L = fallLine(row && row.baseline); const g = x.google && x.google.read ? x.google : null;
    let at = '';
    if (L.can_slip && g) { const d = g.daily; let i = d.length - 1, first = ''; while (i >= 0 && d[i].position > L.line) { first = d[i].date; i--; } if (first) at = first; }
    if (L.can_slip) { const cl = readingsOf(x.readings, x.now).filter(r => r.clean); let j = cl.length - 1, first = '';
      while (j >= 0 && pastLine(cl[j].site_position, L.line, cl[j].n)) { first = cl[j].day; j--; } if (first && (!at || first < at)) at = first; }
    return at || dayOf(x.known) || dayOf(row && row.episode_at) || dayOf(x.now); };   // known: the first bad day this open episode already recorded (an unread week never moves it)

  // ---- diagnosis (C5.11, step 1 codes D0 D1 D1b D2 D4 D3o D5 D7 D9; D-AIO D3c D6 D8 come in step 2 and are never returned here) ----
  /** one cause, the first certain, cheapest and most certain first (V1 F9). input: { row (RST.next answer), now, google, readings, page_watch
   *  (seo_page_watch rows), alerts (seo_console_alerts rows), index_rows (seo_index_pages rows), logs (content log rows), events (Google updates),
   *  sitewide (bool: the site-wide rule holds for this row), domain }. -> { code, sure: sure|likely|unsure, reason_args, evidence[] } or null when
   *  the row needs no cause (not watch / slipping / lost and our check agrees with Google). */
  const diagnose = (input) => { const x = input || {}; const row = x.row || {}; const st = S(row.state); const today = dayOf(x.now);
    if (!(['watch', 'slipping', 'lost'].includes(st) || S(row.hold_reason) === 'our_check_disagrees')) return null;
    const urls = [S(row.target_url), S(row.site_url), S(row.holder_url)].filter(u => urlKey(u));
    const mine = (u) => urls.some(v => sameUrl(u, v));
    const out = (code, sure, reason_args, evidence) => ({ code, sure, reason_args: reason_args || {}, evidence: evidence || [] });
    const g = x.google && x.google.read ? x.google : null;
    // D0: our own check disagrees with Google's figure: ours, never the client's
    if (S(row.hold_reason) === 'our_check_disagrees') return out('D0', 'sure', { g_position: row.g_position, site_position: row.site_position },
      ['Search Console shows the page at about ' + row.g_position + ' in this market; our own check this week did not agree.']);
    // D1: the page is broken (Page Watch, Index coverage); bypasses freeze and settle
    for (const w of arr(x.page_watch).filter(w => mine(w.url))) { const hs = num(w.status) || 0;
      const why = hs >= 400 ? 'http_' + hs : bool(w.noindex) ? 'noindex' : bool(w.robots_blocked) ? 'blocked' : S(w.moved_to) ? 'redirect'
        : (w.canonical_ok === false || S(w.canonical_ok) === 'false') && S(w.canonical) ? 'canonical' : '';
      if (why) return out('D1', 'sure', { url: S(w.url), why, status: hs, to: S(w.moved_to || (why === 'canonical' ? w.canonical : '')) }, ['Page Watch read ' + S(w.url) + ' on ' + dayOf(w.checked_at) + ': ' + why + '.']); }
    for (const r of arr(x.index_rows).filter(r => mine(r.url) && S(r.action).toLowerCase() !== 'leave_out')) { const hs = num(r.http_status) || 0;
      if (hs >= 400 || S(r.noindex)) return out('D1', 'sure', { url: S(r.url), why: hs >= 400 ? 'http_' + hs : 'noindex', status: hs }, ['Index coverage read ' + S(r.url) + ': ' + (hs >= 400 ? 'it answered ' + hs : 'noindex') + '.']); }
    // D1b: a manual action or a security issue on the site (Console Alerts mail or the monthly check-in), still open
    const ca = arr(x.alerts).filter(a => ['manual_action', 'security'].includes(S(a.kind)) && S(a.status).toLowerCase() !== 'resolved' && !S(a.resolved_at)
      && (!today || !dayOf(a.received_at) || daysBetween(dayOf(a.received_at), today) <= CONFIG.console_days));
    if (ca.length) return out('D1b', 'sure', { kind: S(ca[0].kind), received_at: dayOf(ca[0].received_at) }, [S(ca[0].subject)]);
    // D2: Google has not got the page in search
    const ix = arr(x.index_rows).find(r => (sameUrl(r.url, row.target_url) || sameUrl(r.url, row.site_url)) && ['not_indexed', 'excluded'].includes(S(r.state).toLowerCase()) && S(r.action).toLowerCase() !== 'leave_out');
    if (ix) return out('D2', 'sure', { url: S(ix.url), cause: S(ix.cause), state: S(ix.state) }, ['Index coverage: ' + S(ix.url) + ' is not in Google' + (S(ix.cause) ? ' (' + S(ix.cause) + ')' : '') + '.']);
    // D4: another page of ours holds the search
    if (bool(row.displaced) && S(row.holder_url)) return out('D4', 'sure', { holder_url: S(row.holder_url), target_url: S(row.target_url) }, ['Google shows ' + S(row.holder_url) + ' for this search, not ' + S(row.target_url) + '.']);
    const fb = firstBad(row, x);
    // D3o: our own publish 3-28 days before the first bad signal
    const pub = arr(x.logs).filter(l => S(l.status).toLowerCase() === 'published' && (mine(l.published_url) || mine(l.existing_page_url)) && dayOf(l.published_at))
      .map(l => ({ at: dayOf(l.published_at), url: S(l.published_url) })).filter(l => { const d = daysBetween(l.at, fb); return d != null && d >= CONFIG.d3o.min_days && d <= CONFIG.d3o.max_days; })
      .sort((a, b) => (a.at < b.at ? 1 : -1));
    if (pub.length) return out('D3o', 'sure', { published_at: pub[0].at, url: pub[0].url, first_bad_at: fb }, ['We published a new version of ' + pub[0].url + ' on ' + pub[0].at + '; the fall started on ' + fb + '.']);
    // D5: a Google update; sure only with a control (the site-wide rule, or the site's market clicks down >= 20%); else likely, and go on
    let likely = null;
    const w5 = updateWindows(x.events).find(w => w.start <= fb && fb <= addDays(w.end || addDays(w.start, CONFIG.freeze.max_days), CONFIG.freeze.actions_after));
    if (w5) { const cf = g && g.site ? g.site.clicks_fall : null; const control = !!x.sitewide || (cf != null && cf >= CONFIG.d5_clicks_fall);
      // fix-kit M7: the update's state on this day (rolling = no end yet; ended = its end is past), so no screen says "is rolling out" after it ended
      const rolling = !w5.end, ended = !!w5.end && !!today && w5.end < today;
      const d5 = out('D5', control ? 'sure' : 'likely', { title: w5.title, start: w5.start, end: w5.end, first_bad_at: fb, sitewide: !!x.sitewide, clicks_fall: cf, rolling, ended },
        ['The fall started on ' + fb + ', during ' + (w5.title || 'a Google update') + ' (' + w5.start + (w5.end ? ' to ' + w5.end : ', still rolling out') + ').']);
      if (control) return d5; likely = d5; }
    // D7 (fix-kit H3, fix-kit2 M-3): a page NEW to the results that now holds our OLD place or better, in >= 2 clean readings since the fall
    // (social / forum hosts and our own site excluded). NEW = not in the top d7_depth (20) of any clean reading before the fall: a page that sat at
    // #11-#20 and moved up into the slot we left is not a competitor gain (and an entrant at #20 itself could be a one-slot move from #21, so
    // it must be above #20). `sure` only when every reading before the fall kept its top 20 (top20_json, stored since 2026-12-16); with only a
    // top 10 kept the same finding is `likely` and its sentence says "the top 10", so nothing suggests a refresh or lets Look after act on it
    const cl = readingsOf(x.readings, x.now).filter(r => r.clean); const dom = hostOf(x.domain || row.domain);
    const before = cl.filter(r => r.day < fb), since = cl.filter(r => r.day >= fb);
    const oldFound = before.map(r => r.site_position).filter(v => v > 0);
    const oldPos = num(row.baseline) > 0 ? num(row.baseline) : oldFound.length ? Math.min(...oldFound) : null;
    let d7likely = null;
    if (before.length && since.length >= 2 && oldPos != null) { const D = CONFIG.d7_depth; const deep = before.every(r => !!top20Raw(r)); const depth = deep ? D : 10;
      const was = new Set(before.flatMap(r => topOf(r, depth).map(t => t.domain))); const lim = Math.min(Math.ceil(oldPos), D - 1);
      const above = (r) => topOf(r, D).filter(v => v.p <= lim && (!(r.site_position > 0) || v.p < r.site_position)).map(v => v.domain)
        .filter(d => !was.has(d) && !isSocial(d, '') && !(dom && (d === dom || d.endsWith('.' + dom))));
      const cnt = new Map(); for (const r of since) for (const d of new Set(above(r))) cnt.set(d, (cnt.get(d) || 0) + 1);
      const entrants = [...cnt.entries()].filter(([, n]) => n >= 2).map(([d]) => d).sort();
      if (entrants.length) { const d7 = out('D7', deep ? 'sure' : 'likely', { entrants: entrants.slice(0, 5), first_bad_at: fb, old_position: oldPos, depth },
        ['Pages from ' + entrants.slice(0, 3).join(', ') + ' that were not in the top ' + depth + ' of our checks before the fall now rank at #' + Math.ceil(oldPos)
          + ' or higher, where yours was, in ' + since.length + ' of our checks' + (deep ? '.' : ' (before the fall we kept only the top 10, so they may have been just below it).')]);
        if (deep) return d7; d7likely = d7; } }
    if (likely) return likely;
    if (d7likely) return d7likely;
    return out('D9', 'unsure', { first_bad_at: fb }, []); };

  // ---- choices (C5.13) and Look after (C7.2) ----
  /** from the top 10 to worse than 20 for >= 28 days, or lost */
  const largeLastingFall = (row, o) => { const x = o || {}; const r = row || {}; if (S(r.state) === 'lost') return true; const B = num(r.baseline);
    if (B == null || B > CONFIG.large_fall.from) return false; const bj = pj(r.basis_json, {}) || {};
    const pos = num(r.g_position) != null && bj.g_thin === false ? num(r.g_position) : num(r.site_position);
    if (pos == null || !(pos === 0 || pos > CONFIG.large_fall.to)) return false;
    const fb = S(x.first_bad_at) || S(bj.first_bad_at) || S((pj(r.diagnosis_json, {}).reason_args || {}).first_bad_at) || S(r.episode_at);
    return !!fb && daysBetween(fb, dayOf(x.now)) >= CONFIG.large_fall.days; };
  /** fix-kit2 M8 (REVIEW_SEO): could "Look after this ladder" EVER refresh this search's page by itself? It acts only on a large lasting fall
   *  from the top 10 of an earned search, and only when Google's own figure for the search is not thin (lookAfterMay: never on thin evidence).
   *  Thinness is judged on the search's usual window: the current one while it holds, the one before the fall while an episode is open.
   *  -> { can: true | false | null (Google not read), why: '' | 'not_earned' | 'not_top10' | 'google_unread' | 'google_thin' }. The app says
   *  per ladder "this search has too few searches in your market for us to act by ourselves" on google_thin. */
  const lookAfterReach = (row, google) => { const r = row || {}; const g = google && google.read ? google : null;
    if (!bool(r.earned)) return { can: false, why: 'not_earned' };
    const B = num(r.baseline); if (B == null || B <= 0 || B > CONFIG.large_fall.from) return { can: false, why: 'not_top10' };
    if (!g) return { can: null, why: 'google_unread' };
    if (OPEN.includes(S(r.state)) ? !!g.base_thin : !!g.thin) return { can: false, why: 'google_thin' };
    return { can: true, why: '' }; };
  /** C7.2: may "Look after this ladder" refresh this page now? lookAfter: { on, cap, used_month, used_page_6m, misses } (the app counts them) */
  const lookAfterMay = (row, lookAfterIn, ctx) => { const r = row || {}; const la = lookAfterIn || {}; const c = ctx || {};
    const no = (why) => ({ ok: false, why });
    if (!la.on) return no('off');
    if ((num(la.misses) || 0) >= CONFIG.look_after.misses_pause) return no('paused');
    if (!FELL.includes(S(r.state))) return no('not_fallen');
    if ((pj(r.basis_json, {}) || {}).look_after_why === 'google_thin') return no('google_thin'); // fix-kit2 M8: the search itself is too rarely shown to act on, whatever the cause
    if (!(S(r.diagnosis) === 'D7' && S(r.diagnosis_sure) === 'sure')) return no('cause_not_sure');
    if ((pj(r.basis_json, {}) || {}).g_thin !== false) return no('google_thin');
    if (!largeLastingFall(r, c)) return no('not_large');
    if (c.freeze && (c.freeze.frozen || c.freeze.due)) return no('update');
    if (c.settle && c.settle.settling) return no('settle');
    if (S(r.incident)) return no('incident');
    if ((num(la.used_month) || 0) >= (num(la.cap) == null ? 1 : num(la.cap))) return no('cap_month');
    if ((num(la.used_page_6m) || 0) >= CONFIG.look_after.per_page_6m) return no('cap_page');
    return { ok: true, why: '' }; };
  /** C5.13: the ordered choices for a fallen row (or a watch row whose page is broken); `suggested` only when the diagnosis is sure. A refresh
   *  that must wait (settle / update) carries blocked + until. ctx: { now, settle, freeze, first_bad_at } */
  const choices = (row, lookAfterIn, ctx) => { const r = row || {}; const c = ctx || {}; const code = S(r.diagnosis); const sure = S(r.diagnosis_sure) === 'sure';
    const fix = ['D1', 'D1b', 'D2'].includes(code);
    if (!FELL.includes(S(r.state)) && !(fix && S(r.state) === 'watch')) return [];
    if (code === 'D0') return [];
    const ch = (choice, extra) => ({ choice, suggested: false, ...(extra || {}) });
    const wait = (o) => ({ ...o, ...(c.settle && c.settle.settling ? { blocked: 'settle', until: S(c.settle.until) }
      : c.freeze && (c.freeze.frozen || c.freeze.due) ? { blocked: 'update', until: S(c.freeze.until_actions) } : {}) });
    let out;
    if (fix) out = [ch('fix', { task: code === 'D1' ? 'page_fix' : code === 'D1b' ? 'console' : 'index', suggested: sure }), ch('snooze')];
    else if (code === 'D4') { const ra = (pj(r.diagnosis_json, {}) || {}).reason_args || {};
      out = [ch('replan', { variant: 'holder', holder_url: S(r.holder_url || ra.holder_url), suggested: sure }), ch('replan', { variant: 'keep_target', target_url: S(r.target_url) }), ch('leave')]; }
    else if (code === 'D5') out = [ch('remind', { suggested: sure, until: S((c.freeze && (c.freeze.until_verdicts || c.freeze.until_actions)) || '') }), ch('leave'), ch('snooze')];
    else if (code === 'D3o') out = [ch('leave', { suggested: sure }), ch('snooze'), ch('replan'), ch('stop')];
    else { const big = largeLastingFall(r, c);
      out = [ch('leave', { suggested: sure && !big }), ch('refresh', wait({ suggested: sure && code === 'D7' && big })), ch('replan'), ch('stop'), ch('snooze')]; }
    const la = lookAfterMay(r, lookAfterIn, c);
    return out.map(o => (o.choice === 'refresh' ? { ...o, look_after: la.ok, look_after_why: la.why } : o)); };

  // ---- site-wide incident (C5.12, V1 F17) ----
  /** >= 3 of a site's earned searches (or >= 2 that are >= 30% of them; one fall is never an incident) confirm a fall within 14 days: one incident
   *  id `<site_id>:<first day>`, reused while its rows stay fallen. rows: the site's state rows after RST.next. */
  const incident = (rows, now) => { const all = arr(rows); const today = dayOf(now); const W = CONFIG.sitewide;
    const earnedN = all.filter(r => bool(r.earned)).length;
    const falls = all.filter(r => bool(r.earned) && FELL.includes(S(r.state)) && dayOf(r.episode_at)).sort((a, b) => (dayOf(a.episode_at) < dayOf(b.episode_at) ? -1 : 1));
    let best = [];
    for (let i = 0; i < falls.length; i++) { const grp = falls.filter(r => { const d = daysBetween(dayOf(falls[i].episode_at), dayOf(r.episode_at)); return d != null && d >= 0 && d <= W.days; });
      if (grp.length > best.length) best = grp; }
    const known = best.map(r => S(r.incident)).find(Boolean);
    const ok = best.length >= W.min_n && (best.length >= W.n || (earnedN > 0 && best.length / earnedN >= W.share))
      && (!!known || !today || daysBetween(dayOf(best[best.length - 1].episode_at), today) <= W.days * 2);
    if (!ok) return { incident: '', keys: [] };
    return { incident: known || S(best[0].site_id) + ':' + dayOf(best[0].episode_at), keys: best.map(r => S(r.key)) }; };

  // ---- one row, one site ----
  /** next + diagnosis + choices + tier for one search (without the site-wide pass). ctx: { page_watch, alerts, index_rows, logs, events, sitewide,
   *  lookAfter }; input as RST.next plus settle (RST.settle answer) */
  const step = (prev, input, ctx) => { const x = input || {}; const c = ctx || {}; const row = next(prev, x);
    const needs = (['watch', 'slipping', 'lost'].includes(row.state)) || row.hold_reason === 'our_check_disagrees';
    const known = prev && S(prev.episode) && S(prev.episode) === S(row.episode) ? S(pj(prev.basis_json, {}).first_bad_at) : '';
    const d = needs ? diagnose({ ...c, row, now: x.now, google: x.google, readings: x.readings, domain: x.domain, known }) : null;
    if (d) { const fb = d.reason_args.first_bad_at || firstBad(row, { google: x.google, readings: x.readings, now: x.now, known });
      row.diagnosis = d.code; row.diagnosis_sure = d.sure; row.diagnosis_json = JSON.stringify(d);
      const bj = pj(row.basis_json, {}); bj.first_bad_at = fb; row.basis_json = JSON.stringify(bj);
      if (d.code === 'D5' && d.sure === 'sure' && FELL.includes(row.state) && !row.hold_reason) row.hold_reason = 'update';
      row.choices_json = JSON.stringify(choices(row, c.lookAfter, { now: x.now, settle: x.settle, freeze: x.freeze, first_bad_at: fb })); }
    else if (!isHeld(row.state)) { row.diagnosis = ''; row.diagnosis_sure = ''; row.diagnosis_json = ''; row.choices_json = ''; }
    row.tier = tier(row, { changed: !!prev && S(prev.state) !== row.state });
    return row; };
  /** every protected search of one site: o = { now, items: [{ prev, input, ctx }], ctx (shared: page_watch, alerts, index_rows, logs, events) }.
   *  Runs next for every row, the site-wide incident, then the diagnosis with that incident as D5's control. */
  const site = (o) => { const x = o || {}; const items = arr(x.items); const shared = x.ctx || {};
    const first = items.map(it => next(it.prev || null, it.input || {}));
    const inc = incident(first, x.now);
    const rows = items.map((it, i) => { const r = step(it.prev || null, it.input || {}, { ...shared, ...(it.ctx || {}), sitewide: inc.keys.includes(first[i].key) });
      r.incident = inc.keys.includes(r.key) ? inc.incident : FELL.includes(r.state) ? S(r.incident) : '';
      return r; });
    return { rows, incident: inc.incident, incident_keys: inc.keys, changed: rows.filter((r, i) => changed(items[i].prev || null, r)).length }; };

  return { VISIBLE, visibleChanged, VERSION, MODES, modeOf, siteKey, ladderKey, mode, readCap, lookAfter, KILL_KEY, killed, mayPay, writes, clientVisible, holds,
    norm, stateKey, readingKey, decisionKey, urlKey, sameUrl, STATES, HELD, FELL, isHeld, fell, ALPHA3, alpha3,
    CONFIG, COLS, band, fallLine, pastLine, overlap, clean, readingsOf, readDue, gscRange, binomCdf, shareTest, google, honeymoonEnd, earned, baseline,
    settle, updateWindows, freeze, displaced, basis, episodeOpen, tier, next, changed, firstBad, diagnose, largeLastingFall, lookAfterReach, lookAfterMay, choices,
    incident, step, site };
})();
