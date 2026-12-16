// R9 (2026-10-13, re-rating RESULTS §3.2): the daily spend guard saw only the main workflow and the Keyword Check. seo_run_ledger had no row at
// all for the AI Pulse, the Rank Tracker, the Content Cadence, the Link Builder, AI Growth or the Site Tracker (execs 502, 505, 506, 508, 511,
// 515), although the pulse alone cost $0.084 and the monitors accounted for about $0.18 of that run's $0.578 of DataForSEO — so two
// customer-facing runs were refused for AI estimates while the measured money went out unguarded.
// This is the same reservation the main workflow makes (one appended row per execution, settled at the end), hung BESIDE the plan node: a Data
// Table node answers with the row it wrote, not with its input, so the ledger must never sit in the monitor's own data path. The row is for the
// record and for the main workflow's guard, which now sees what the schedules spend; a monitor is never refused by it.
// MODE / EST / HEAVY are written in by the builder at build time (one source: build_monitors.py's WF.run_ledger).
const PLAN = 'Tracker Plan';
const MODE = 'rank_tracker';
const EST = {"ai": 0.0, "dfs": 0.015};   // { ai: <usd per site>, dfs: <usd per site>, dfs_full?: <usd per site for a full run> }
const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
let rows = [];
try { rows = $(PLAN).all().map(i => i.json || {}).filter(r => !r.nothing_to_do && !r.skip && (r.domain || r.site_id)); } catch (e) { rows = []; }
const full = (r) => EST.dfs_full != null && (String(r.mode || '') === 'full' || r.full === true || r.full_report === true);
// R31 (2026-10-14, FIX_PLAN §3.13): a `free_only` run calls no paid API and no model at all — it uses the free sources and our own link
// check ($0, and the callback tells the caller `cost_usd: 0`). It used to reserve the full per-site figure anyway ($0.05 Claude + $0.45
// DataForSEO on exec 586) and then settle the Claude half, so the guard held back money the run could not spend and the ledger said it
// had. A free run reserves nothing.
const free = (r) => r.free_only === true || r.free === true || String(r.mode || '') === 'free';
const paid = rows.filter(r => !free(r));
const freeRows = rows.length - paid.length;
// G6 (2026-10-18): a plan that prices its own sites (the AI Visibility Tracker and the AI Pulse: the exact estimate of THIS panel — up to 500
// questions on up to 9 engines — minus what earlier executions of a split run already spent) is reserved at that figure, not at a flat per-site
// one; the run guard's balance floor then refuses a run the account cannot pay for. Every other plan keeps the per-site figure.
const own = (r, k) => r[k] !== undefined && r[k] !== null && r[k] !== '' && Number.isFinite(Number(r[k]));
const priced = paid.filter(r => own(r, 'est_dfs_usd') || own(r, 'est_ai_usd')).length;
const ai = +paid.reduce((s, r) => s + (own(r, 'est_ai_usd') ? n0(r.est_ai_usd) : n0(EST.ai)), 0).toFixed(4);
const dfs0 = +paid.reduce((s, r) => s + (own(r, 'est_dfs_usd') ? n0(r.est_dfs_usd) : (full(r) ? n0(EST.dfs_full) : n0(EST.dfs))), 0).toFixed(4);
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
// ---- RM: how the Rank Tracker reads Google's results (rank protection C1.3, 2026-12-16) ----
// DataForSEO turns resolve_poisoned_results ON by default on 2026-12-21. The tracker sends it explicitly from now on, and every
// seo_rank_history row it writes says how it was read: read_method '' = before (no resolve sent), 'pr1' = resolve_poisoned_results sent.
// Two readings with different methods are never compared: no climb, no drop, no confirmed drop, no alert, and the report says so plainly.
// One constant for every read in the Rank Tracker (the weekly live checks, the tracked keywords, the clean readings). n8n sandbox rules.
// RP fix-kit H6 (2026-12-16): a row with no stamp checked ON OR AFTER SWITCH_DATE was resolved by DataForSEO's new default whatever the old
// build sent, so it counts as 'pr1'; before it ''. The app's rank-move.ts read-method helpers apply the same date.
const RM = (() => {
  const READ_METHOD = 'pr1';
  const RESOLVE = true;
  // RP phase 8 M1 (2026-12-16): the weekly LIVE reads also send resolve_goto_urls. Since 2026-10-30 every live organic result came back as a
  // google.com/goto link (480 of 480 in phase 8 run a), so the stored url was '' and our page was never identified (the site only, from the
  // breadcrumb). The queue resolves goto links by default; live does not. R5 option (d) (live + both flags): 100% exact addresses. It is NOT a
  // new read method: the position (rank_group) and the results read are the same, only the address of each result is filled in (the overlap
  // rule already compares approximate rows by host), so readings either side of it stay comparable. Price: R5 measured no extra page for it
  // (live is billed per page returned); it makes a live task slower (R5: 78-163 s with both flags vs 4-27 s), so the live SERP nodes wait up
  // to GOTO_TIMEOUT_MS and send GOTO_BATCH requests at once (build_ladder_extras.py / build_site_tracker.py read both from here).
  const GOTO = true;
  const GOTO_TIMEOUT_MS = 240000;
  const GOTO_BATCH = 4;
  const SWITCH_DATE = '2026-12-21';
  const stamp = (r) => String((r && r.read_method) == null ? '' : r.read_method).trim();
  const dayOfRow = (r) => String((r && (r.checked_at != null && r.checked_at !== '' ? r.checked_at : r.at != null && r.at !== '' ? r.at : r.day)) || '').trim().slice(0, 10);
  const of = (r) => { const s = stamp(r); if (s) return s; const d = dayOfRow(r); return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= SWITCH_DATE ? READ_METHOD : ''; };
  const same = (a, b) => of(a) === of(b);
  const NOTE = "We improved how we read Google's results this week, so this week's position is not compared with earlier ones.";
  const noteFor = (kws) => { const k = (kws || []).filter(Boolean); if (!k.length) return '';
    return k.length === 1 ? 'We improved how we read Google\'s results this week, so this week\'s position for "' + k[0] + '" is not compared with earlier ones.'
      : 'We improved how we read Google\'s results this week, so this week\'s positions for ' + k.map(x => '"' + x + '"').join(', ') + ' are not compared with earlier ones.'; };
  // the results-page cache (seo_cache serp:): a reading the tracker stores carries its method; the tracker uses only readings read its way
  // (the cache keeps the strict stamp: only a value the tracker itself marked is used)
  const parse = (row) => { let v = row && row.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } } return v && typeof v === 'object' ? v : null; };
  const cacheOk = (row) => { const v = parse(row); return !!v && stamp(v) === READ_METHOD; };
  const markCache = (row) => { const v = parse(row); if (!v) return row; return { ...row, value: JSON.stringify({ ...v, read_method: READ_METHOD }) }; };
  return { READ_METHOD, RESOLVE, GOTO, GOTO_TIMEOUT_MS, GOTO_BATCH, SWITCH_DATE, stamp, of, same, NOTE, noteFor, cacheOk, markCache };
})();
// ---- RPC: the protected searches of ONE website (rank protection fix F-TRK, 2026-12-16, engine review M1 / M2 / L1 / L5) ----
// The one rule both planners use, so the paid reader and the state reader can never disagree about which searches exist:
//   * the Site Tracker's RP Plan (free Search Console figures by market -> the states, seo_keyword_state);
//   * the Rank Tracker's RP Read Plan and its reservation (paid clean readings, seo_rank_readings), through RPT.candsOf.
// Inlined through the RP_CAND marker (and in the Rank Tracker inside the RP_TRACKER marker, before RPT). Never in the main workflow (G1).
// Pure: no node access, no clock, no network; n8n sandbox rules (no URL constructor, no Object.defineProperty / setPrototypeOf, no structuredClone).
// The fit gate is PASSED IN (`gate: { ctx, rungs }`, the caller's own `FITR.ctx` / `FITR.rungs` calls), so every caller's own code calls the
// gate (INVARIANTS rule 2, gate_lint.py) and this kit never needs FITR inlined beside it.
// A search exists for rank protection when:
//   * the website is not paused (seo_sites.status `paused`, the Rank Tracker's scope.paused): a paused website has none (M1);
//   * a ladder rung: its ladder is not paused / archived / stopped by the client (seo_ladder_settings status, M1 / L5), its own status is
//     not one of the four retired statuses (C1.1), its page is live (main page, published, or the page exists), it passes the fit gate on
//     the way out (a live page is kept and only flagged) and it has its OWN market (location_code on the ladder row). No market = refused
//     with the reason, never read in the website's market (C1.1, L1: the Rank Tracker never reads it either);
//   * a watch keyword (seo_sites.keywords): it passes the fit gate (a competitor brand or a government portal is dropped, M2) and the
//     website has a market.
// One row per website x normalised keyword x market (the caller's stateKey).
const RPC = (() => {
  const S = (v) => (v == null ? '' : String(v)).trim();
  const normD = (x) => S(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '');
  const kwList = (v) => [...new Set((Array.isArray(v) ? v : S(v).split(/[\n,;]+/)).map(k => S(k).toLowerCase().replace(/\s+/g, ' ')).filter(Boolean))];
  const RETIRED = ['set_aside', 'stopped', 'merged', 'archived'];   // C1.1: one list with UNTRACKED_RUNG_STATUSES (Site_Plan.js), Tracker_Plan.js, Tracker_Report.js
  const LADDER_OFF = ['paused', 'archived', 'stopped'];          // seo_ladder_settings status: the client stopped the ladder (Tracker_Report.js ladderStateOf + stopped)
  const liveRung = (r) => Number(r.rung) === 4 || S(r.status).toLowerCase() === 'published' || r.page_exists === true || r.page_exists === 'true';
  const sitePaused = (row) => S((row || {}).status || 'active').toLowerCase() === 'paused';
  const ladderOff = (settings, ladder_id) => { const r = (Array.isArray(settings) ? settings : []).find(x => x && !x.error && S(x.ladder_id) === S(ladder_id));
    const st = S((r || {}).status).toLowerCase(); return LADDER_OFF.includes(st) ? st : ''; };
  const OFF_WORDS = { paused: 'its ladder is paused', archived: 'its ladder is archived', stopped: 'its ladder is stopped' };
  // o: { site_id, domain, site (seo_sites row or the Site Plan item: status, keywords, location_code, language_code), paused (scope),
  //      ladders (rows of any site), settings (seo_ladder_settings rows; null = unread = none off), competitors (list or text),
  //      gate: { ctx: (c) => FITR.ctx(c), rungs: (rows, ctx, opt) => FITR.rungs(rows, ctx, opt) }, stateKey: RST.stateKey, where }
  // -> { site_id, domain, paused, cand: [{ keyword, location_code, language_code, ladder_id, rung, target_url, src, state_key }], skipped:
  //      [{ keyword, ladder_id, reason }], set_aside: [names the gate dropped], ladders: the gated ladder rows kept, ladders_off: [{ ladder_id, status }] }
  const site = (o) => {
    const x = o || {}; const sid = S(x.site_id); const srow = x.site || {}; const dom = normD(x.domain || srow.domain);
    const out = { site_id: sid, domain: dom, paused: false, cand: [], skipped: [], set_aside: [], ladders: [], ladders_off: [] };
    if (x.paused === true || sitePaused(srow)) { out.paused = true; out.skipped.push({ keyword: '', ladder_id: '', reason: 'the website is paused, so none of its searches is read' }); return out; }
    const gate = x.gate || {}; if (typeof gate.ctx !== 'function' || typeof gate.rungs !== 'function') throw new Error('RPC.site: the fit gate was not passed in');
    const key = typeof x.stateKey === 'function' ? x.stateKey : ((s, k, l) => s + '|' + k + '|' + l);
    const where = S(x.where) || 'rank protection';
    const lrows = (Array.isArray(x.ladders) ? x.ladders : []).filter(l => l && !l.error && l.ladder_id && l.keyword && normD(l.domain) === dom);
    const offSeen = new Set(); const lrowsOn = [];
    for (const l of lrows) { const st = ladderOff(x.settings, l.ladder_id);
      if (!st) { lrowsOn.push(l); continue; }
      if (!offSeen.has(S(l.ladder_id))) { offSeen.add(S(l.ladder_id)); out.ladders_off.push({ ladder_id: S(l.ladder_id), status: st, head_keyword: S(l.head_keyword) }); } }
    const watchKw = kwList(srow.keywords);
    // every ladder head of the website is protected (a paused ladder's topic is still the website's own), the declared competitors are refused
    const ctx = gate.ctx({ own_domain: dom, competitors: kwList(x.competitors).map(normD), heads: lrows.map(l => l.head_keyword), keywords: watchKw });
    const g = gate.rungs(lrowsOn, ctx, { live: liveRung, where });
    const w = gate.rungs(watchKw.map(k => ({ keyword: k, domain: dom, ladder_id: 'watch_' + sid })), ctx, { where });
    out.ladders = g.keep || [];
    out.set_aside = [...(g.set_aside || []), ...(w.set_aside || [])].filter(a => a && a.dropped).map(a => S(a.keyword));
    for (const st of out.ladders_off) out.skipped.push({ keyword: S(st.head_keyword), ladder_id: st.ladder_id, reason: (OFF_WORDS[st.status] || 'its ladder is off') + ', so its pages are not read' });
    const seen = new Set();
    const add = (c, noMarket) => { if (!c.keyword) return; const loc = Number(c.location_code) || 0;
      if (!(loc > 0)) { if (!out.skipped.some(s => s.keyword === c.keyword && s.ladder_id === c.ladder_id)) out.skipped.push({ keyword: c.keyword, ladder_id: c.ladder_id, reason: noMarket }); return; }
      const k = key(sid, c.keyword, loc); if (seen.has(k)) return; seen.add(k); out.cand.push({ ...c, location_code: loc, state_key: k }); };
    for (const r of out.ladders) { if (RETIRED.includes(S(r.status).toLowerCase()) || !liveRung(r)) continue;
      add({ keyword: S(r.keyword).toLowerCase().replace(/\s+/g, ' '), location_code: Number(r.location_code) || 0, language_code: S(r.language_code) || 'en', ladder_id: S(r.ladder_id),
        rung: Number(r.rung) || 0, target_url: S(r.target_url), src: 'ladder' },
        'no market is stored on its ladder (location_code), so its position is not read in any market: re-plan the ladder with its country');
    }
    for (const r of (w.keep || [])) add({ keyword: S(r.keyword), location_code: Number(srow.location_code) || 0, language_code: S(srow.language_code) || 'en', ladder_id: '', rung: 0,
      target_url: '', src: 'watch' }, 'no market is set for the website (location), so its own keywords are not read in a market');
    return out;
  };
  return { RETIRED, LADDER_OFF, liveRung, sitePaused, ladderOff, site, kwList, normD };
})();
// ---- RPT: the Rank Tracker's part of rank protection (package E2, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C1.2 / C3) ----
// Inlined ONLY in the Rank Tracker through the RP_TRACKER marker (which brings RM, _read_method.js, and RPC, _rp_cand.js, first), always after the RANK_STATE one
// (it uses RST's [stable] functions: mode, readCap, killed, mayPay, writes, holds, norm, stateKey, readingKey, urlKey, sameUrl, isHeld).
// Never in the main workflow (G1).
// Pure: no node access, no clock unless the caller passes `now`, no network; n8n sandbox rules (no URL constructor, no Object.defineProperty /
// setPrototypeOf, no structuredClone).
// One rule: the fall line (C5.5), past the line, clean (C5.4) and the read gap (C3.2) are RST's (E1 kit: RST.fallLine, RST.pastLine,
// RST.clean, RST.readDue); RPT only adapts its own row shape to them.
const RPT = (() => {
  const S = (v) => (v == null ? '' : String(v)).trim();
  const N = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  // ---- CONFIG (R5 probe 2026-12-15, ~/seo-agent-secrets/rank-protect-2026-12-15/r5/probe: queue normal priority + resolve_poisoned_results
  // gave exact own addresses on 12 of 12 searches). price_per_read is MEASURED 2026-12-16 (phase 8, run b: the account moved $0.0144 for 6
  // clean readings = $0.0024 a read; the task_post answer reports the $0.0036 it reserves, the kept cost is lower). It was $0.0033, an estimate. Depth 50 is enough: fall lines stop at #21, and "lost"
  // needs not found here AND Google's own figure gone. The queue answered in 446-1194 s in the probe, so the run looks first after
  // first_wait_s, then every round_wait_s, `rounds` looks in all (about 20 minutes); a task still queued is a `not_ready` row carrying its task
  // id, collected for free at the start of the next run's clean readings while it is younger than carry_days (DataForSEO keeps ~30 days). ----
  const CONFIG = { depth: 50, resolve_poisoned_results: RM.RESOLVE, priority: 1, price_per_read: 0.0024, gap_days: RST.CONFIG.read_gap_days, rounds: 20, first_wait_s: 120, round_wait_s: 60,
    carry_days: 25,
    // L4 (review, 2026-12-16): one run buys at most this many clean readings over every website (an all-sites run of a large platform would
    // otherwise post read_cap x websites tasks, hold that much of the day's budget and run toward the 3600 s limit); the rest waits a run
    max_reads_per_run: 200,
    post_url: 'https://api.dataforseo.com/v3/serp/google/organic/task_post',
    get_url: 'https://api.dataforseo.com/v3/serp/google/organic/task_get/advanced/',
    // the kinds labelled in top10_json (social / forum / directory); what counts against a clean reading is RST.clean's own list (C5.4)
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

  // ---- C5.5: the fall line of a baseline position B (RST.fallLine: B > 20 or no position -> no line); past it = RST.pastLine ----
  const fallLine = (B) => { const L = RST.fallLine(B); return L && L.line != null ? Number(L.line) : null; };
  const pastLine = (p, line, n) => RST.pastLine(p, line, n);

  // ---- the results page overlap: a port of the app's rank-move.ts serpTopOf / serpOverlap (= RS.churn's 1 - entered / depth over the top 10
  // both readings kept, at least 5; a poisoned, unreadable or other-device page cannot be compared: null). Parity: harness/rank_drop_cases.json ----
  const REDIR = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:goto|url|search\/url|aclk)(?=[?\/#]|$)|bing\.com\/ck\/a(?=[?\/#]|$))/i;
  const uKey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const bareH = (v) => S(v).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/^www\./, '');
  const hostU = (u) => bareH((S(u).match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '');
  const unpack = (v) => { if (v && typeof v === 'object') return v; try { const o2 = JSON.parse(S(v) || 'null'); return o2 && typeof o2 === 'object' ? o2 : null; } catch (e) { return null; } };
  const snapPoisoned = (v) => { const x = unpack(v); return !!x && Array.isArray(x.top) && x.top.some(e => !!e && REDIR.test(S(e.u))); };
  const serpTop = (v) => { const x = unpack(v); if (!x || x.unavailable || snapPoisoned(x)) return null;
    const top = (Array.isArray(x.top) ? x.top : []).map(e => ({ p: Number(e && e.p) || 0, k: uKey(e && e.u), h: hostU(e && e.u), x: !!(e && e.x) })).filter(e => e.p > 0 && e.k);
    return top.length ? { top, device: S(x.device) || 'desktop', approx: top.some(e => e.x) } : null; };
  const serpOverlap = (older, newer) => { if (!older || !newer || older.device !== newer.device) return null; const approx = older.approx || newer.approx;
    const keyOf = (e) => (approx ? e.h || e.k : e.k); const depth = Math.min(older.top.length, newer.top.length, 10); if (depth < 5) return null;
    const a = new Set(older.top.filter(e => e.p <= depth).map(keyOf)); const entered = newer.top.filter(e => e.p <= depth && !a.has(keyOf(e))).length;
    return Math.round((1 - entered / depth) * 1000) / 1000; };
  const ovOf = (older, newer) => serpOverlap(serpTop(older && older.snapshot), serpTop(newer && newer.snapshot));

  // ---- C1.2 / RP fix-kit H1 (2026-12-16): ONE rule for "this search dropped" (the app's rank-move.ts confirmedDropOf gives the same answer on
  // every case of harness/rank_drop_cases.json). The production series of "ms 365 erp" (30, 39, -1, 0, 32, 0, 5, 0, 0) used to end in "not in
  // the top 50 in the last two checks (was #5)": the baseline was ONE reading, itself the outlier. Now:
  // - readings: a position (0 = not found), never -1, never poisoned, one per day (the newest), of the newest reading's read method only;
  // - the baseline is the position held by at least 2 of the up to 3 readings before the latest two (the second best of them; not found
  //   counts as worse than any position), within 120 days: one lucky or unlucky reading never is the baseline. Fewer than 2 = no drop yet;
  // - right after a change of read method the old method's readings may seed the baseline, only when Search Console agrees with them
  //   (within RST.CONFIG.agree_places), so a fall that runs through the switch is not measured against its own fallen level (M6);
  // - the latest two readings both past the fall line of that baseline; never when a fallen reading's results page shares under half its
  //   pages with the newest baseline reading's page, or with each other ("the whole results page changed");
  // - never when Search Console has a usable figure for the search (RST.CONFIG.thin.cur_min_impr impressions, fresh) inside the line that is
  //   not itself moving down ("Search Console disagrees").
  // RP fix-kit2 (2026-12-16, REVIEW_VERIFY M-1 / L-1 / L-2):
  // - Search Console's figure is the one KNOWN WHEN THE NEWEST READING WAS TAKEN: among the search's seo_query_history rows whose checked_at
  //   (else period_end) is at or before that reading, the newest period, the row with most impressions (asOf). The Rank Tracker runs before
  //   the Site Tracker in a week, so the figure it judges by is usually LAST week's period (a one-week lag, documented in CONTRACTS C1.3); the
  //   app reading the same rows later judges by that same period, never by the week written an hour after the reading, so both answer alike.
  //   Both read the newest g_rows_per_site (4000) rows of the website's own domain, newest period first;
  // - a reading taken before the page went live (`before_publish`, the app's beforePublish) is not a reading;
  // - right after a change of read method with no baseline of the new method yet (and none seeded): reason `few_since_switch` ("not enough
  //   checks since we changed how we read Google's results"), never "within normal movement".
  // list: readings [{ position, checked_at, read_method, poisoned?, before_publish?, snapshot? }]; o.google: { position, impressions,
  // prev_position, prev_impressions, period_end, rows? } (gscOf) or null. -> { drop, reason, baseline, baseline_src, baseline_at, line, latest,
  // previous, latest_at, overlap, google_position, pair } (reason: confirmed | one_reading | page_changed | deep | within_line | too_few |
  // method_changed | few_before | few_since_switch | google_disagrees, the app's DropReason). ----
  const DROP = { base_n: 3, base_min: 2, base_days: 120, page_changed_below: 0.5, g_toward: 3, g_stale_days: 21, g_rows_per_site: 4000 };
  const dayDiff = (a, b) => { const x = Date.parse(day(a) + 'T00:00:00Z'), y = Date.parse(day(b) + 'T00:00:00Z'); return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 864e5) : null; };
  const heldBy2 = (ps) => { const a = ps.map(p => (Number(p) > 0 ? Number(p) : Infinity)).sort((m, k) => m - k); return a.length >= 2 && Number.isFinite(a[1]) ? a[1] : null; };
  const gUsable = (g) => !!g && N(g.position) != null && N(g.position) > 0 && (N(g.impressions) || 0) >= RST.CONFIG.thin.cur_min_impr;
  const gFresh = (g, at) => { if (!S(g && g.period_end)) return true; const d = dayDiff(g.period_end, at); return d != null && d <= DROP.g_stale_days; };
  const tms = (v) => { const s = S(v); const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T00:00:00Z' : s); return Number.isFinite(t) ? t : null; };
  // the figure Search Console had given by `at` (gscOf's rows); a figure without rows is used as it is (callers that pass one figure)
  const asOf = (g, at) => { if (!g || !Array.isArray(g.rows)) return g || null; const t = tms(at); if (t == null) return g.rows.length ? g : null;
    const known = g.rows.filter(q => { const k = tms(q.known_at); return k != null && k <= t; }); if (!known.length) return null;
    const last = known.reduce((a, q) => (S(q.period_end) > S(a.period_end) || (S(q.period_end) === S(a.period_end) && (N(q.impressions) || 0) > (N(a.impressions) || 0)) ? q : a));
    return { position: N(last.position), impressions: N(last.impressions), prev_position: N(last.prev_position), prev_impressions: N(last.prev_impressions), period_end: S(last.period_end) }; };
  const perDay = (rs) => { const out = []; for (const h of rs) { if (out.length && day(out[out.length - 1].checked_at) === day(h.checked_at)) out[out.length - 1] = h; else out.push(h); } return out; };
  const dropOf = (list, o) => {
    const x = o || {};
    const ok = (list || []).filter(h => h && valid(h.position) && !h.poisoned && !h.before_publish && !snapPoisoned(h.snapshot) && S(h.checked_at)).slice().sort((a, b) => S(a.checked_at).localeCompare(S(b.checked_at)));
    const all = perDay(ok); const L1 = all[all.length - 1] || null;
    const res = (drop, reason, extra) => ({ drop, reason, baseline: null, baseline_src: '', baseline_at: '', line: null, latest: L1 ? Number(L1.position) : null, previous: null,
      latest_at: L1 ? S(L1.checked_at) : '', overlap: null, google_position: null, pair: [], ...(extra || {}) });
    if (!L1) return res(false, 'too_few');
    const g = asOf(x.google || null, L1.checked_at);
    const m = RM.of(L1); const r = perDay(ok.filter(h => RM.of(h) === m)); const n = r.length;
    const P1 = r[n - 1], P2 = r[n - 2] || null;
    if (r.length < all.length && n === 1) return res(false, 'method_changed');
    const before = P2 ? r.slice(0, n - 2).filter(h => { const d = dayDiff(h.checked_at, P2.checked_at); return d != null && d <= DROP.base_days; }).slice(-DROP.base_n) : [];
    let B = before.length >= DROP.base_min ? heldBy2(before.map(h => h.position)) : null; let src = B != null ? 'readings' : ''; let refs = before;
    if (P2 && before.length < DROP.base_n) {
      const old = all.filter(h => RM.of(h) !== m && S(h.checked_at) < S(P2.checked_at)).slice(-DROP.base_n);
      const sB = old.length >= DROP.base_min ? heldBy2(old.map(h => h.position)) : null;
      if (sB != null && gUsable(g) && [N(g.prev_position), N(g.position)].some(p => p != null && p > 0 && Math.abs(p - sB) <= RST.CONFIG.agree_places) && (B == null || sB < B)) { B = sB; src = 'seeded'; refs = old; }
    }
    const line = B != null ? fallLine(B) : null;
    const ext = { baseline: B, baseline_src: src, baseline_at: refs.length ? S(refs[refs.length - 1].checked_at) : '', line, previous: P2 ? Number(P2.position) : null, pair: P2 ? [P2, P1] : [P1] };
    if (P2 && line != null && pastLine(Number(P1.position), line) && pastLine(Number(P2.position), line)) {
      const ovs = [];
      for (const f of [P2, P1]) for (let i = refs.length - 1; i >= 0; i--) { const v = ovOf(refs[i], f); if (v != null) { ovs.push(v); break; } }
      const pairOv = ovOf(P2, P1); if (pairOv != null) ovs.push(pairOv);
      const ov = ovs.length ? Math.min(...ovs) : null;
      if (ov != null && ov < DROP.page_changed_below) return res(false, 'page_changed', { ...ext, overlap: ov });
      const gp = gUsable(g) && gFresh(g, P1.checked_at) ? N(g.position) : null;
      const gDown = gp != null && N(g.prev_position) > 0 && (N(g.prev_impressions) == null || N(g.prev_impressions) >= RST.CONFIG.thin.cur_min_impr) && gp - N(g.prev_position) >= DROP.g_toward;
      if (gp != null && gp <= line && !gDown) return res(false, 'google_disagrees', { ...ext, overlap: ov, google_position: gp });
      return res(true, 'confirmed', { ...ext, overlap: ov });
    }
    const prevLine = P2 ? fallLine(Number(P2.position)) : null;
    if (Number(P1.position) === 0 && (!P2 || Number(P2.position) > 0)) return res(false, 'one_reading', { ...ext, line: prevLine });
    if (P2 && pastLine(Number(P1.position), prevLine)) return res(false, 'one_reading', { ...ext, line: prevLine });
    if (!P2) return res(false, 'too_few', ext);
    // L-1: other-method readings within base_days before the pair, no baseline of the new method (none seeded), and the pair is past the
    // line of the newest of those readings (it would read as a fall): too few checks since the switch, never "within normal movement"
    const olds = all.filter(h => RM.of(h) !== m && S(h.checked_at) < S(P2.checked_at) && (dayDiff(h.checked_at, P2.checked_at) || 0) <= DROP.base_days);
    const oLine = olds.length ? fallLine(Number(olds[olds.length - 1].position)) : null;
    if (oLine != null && B == null && before.length < DROP.base_min && pastLine(Number(P1.position), oLine) && pastLine(Number(P2.position), oLine)) return res(false, 'few_since_switch', ext);
    if (B == null && before.length === 1) { const l1 = fallLine(Number(before[0].position));
      if (l1 != null && pastLine(Number(P1.position), l1) && pastLine(Number(P2.position), l1)) return res(false, 'few_before', { ...ext, line: l1 }); }
    const deep = (B != null && line == null) || (B == null && before.length >= DROP.base_min) || (B == null && before.length === 1 && fallLine(Number(before[0].position)) == null);
    return res(false, deep ? 'deep' : 'within_line', ext);
  };
  // Search Console's figure for one search from seo_query_history rows (the Site Tracker's newest period, all countries: enough for C1)
  // fix-kit2 M-1: the figure carries the search's rows (`rows`, with known_at = checked_at, else period_end) so dropOf takes the one known when
  // its newest reading was taken (asOf); the top-level fields are the newest period, as before (shown, never judged on by dropOf)
  const gscOf = (rows, domain, keyword) => { const k = RST.norm(keyword); const dom = normD(domain); if (!k) return null;
    const mine = (rows || []).filter(q => q && !q.error && RST.norm(q.query) === k && (!dom || !S(q.domain) || normD(q.domain) === dom));
    if (!mine.length) return null;
    const last = mine.reduce((a, q) => (S(q.period_end) > S(a.period_end) || (S(q.period_end) === S(a.period_end) && (N(q.impressions) || 0) > (N(a.impressions) || 0)) ? q : a));
    return { position: N(last.position), impressions: N(last.impressions), prev_position: N(last.prev_position), prev_impressions: N(last.prev_impressions), period_end: S(last.period_end),
      rows: mine.map(q => ({ position: N(q.position), impressions: N(q.impressions), prev_position: N(q.prev_position), prev_impressions: N(q.prev_impressions), period_end: S(q.period_end),
        known_at: S(q.checked_at) || S(q.period_end) })) }; };
  // the query rows one website's drop rule reads (the app reads the same: its domain, newest period first, g_rows_per_site)
  const queryRowsOf = (rows, domain) => { const dom = normD(domain);
    return (rows || []).filter(q => q && !q.error && (!dom || normD(q.domain) === dom)).sort((a, b) => S(b.period_end).localeCompare(S(a.period_end))).slice(0, DROP.g_rows_per_site); };

  // ---- C1.2: confirmed drops (the rule above, per search). rows: this run's desktop readings [{ keyword, rung?, current, at, read_method,
  // snapshot?, unread, poisoned, move_kind }]; hist: earlier desktop readings (seo_rank_history rows, each with its stored results page as
  // `snapshot`: the caller maps it, so this kit never reads a stored page itself, SERP-GOTO rule D); domain: the site;
  // query_rows: seo_query_history rows (optional). A move with the results page (with_page) or within its noise, an unread or poisoned
  // reading this run is never a confirmed drop. ----
  const confirmedDrops = (o) => {
    const x = o || {}; const dom = normD(x.domain); const out = [];
    const hist = (x.hist || []).filter(h => h && normD(h.domain) === dom && valid(h.position) && S(h.device || 'desktop') !== 'mobile');
    const qrows = queryRowsOf(x.query_rows, dom);
    for (const r of (x.rows || [])) {
      if (!r || r.unread || r.poisoned || !valid(r.current) || !S(r.at)) continue;
      if (['with_page', 'within_noise'].includes(S(r.move_kind))) continue;
      const kw = S(r.keyword).toLowerCase();
      // fix-kit2 L-2: a reading taken before the page went live (r.published_at: the page's publish, as the app's markBeforePublish) never counts
      const pub = tms(r.published_at); const bp = (at) => pub != null && tms(at) != null && tms(at) < pub;
      const list = hist.filter(h => S(h.keyword).toLowerCase() === kw && S(h.checked_at) < S(r.at))
        .map(h => ({ position: Number(h.position), checked_at: S(h.checked_at), read_method: RM.of(h), poisoned: !!h.poisoned, before_publish: bp(h.checked_at), snapshot: h.snapshot }))
        .concat([{ position: Number(r.current), checked_at: S(r.at), read_method: RM.of(r), before_publish: bp(r.at), snapshot: r.snapshot }]);
      const d = dropOf(list, { google: gscOf(qrows, dom, kw) });
      if (!d.drop) continue;
      const [r1, r2] = d.pair.map(p => ({ position: Number(p.position), checked_at: S(p.checked_at) }));
      out.push({ keyword: S(r.keyword), ...(r.rung != null ? { rung: Number(r.rung) } : {}), baseline: d.baseline, baseline_at: d.baseline_at, baseline_src: d.baseline_src, line: d.line,
        readings: [r1, r2], rule: 'two readings on different days past the fall line of the position held in the checks before them',
        text: '"' + S(r.keyword) + '" held about #' + d.baseline + ' in the checks up to ' + day(d.baseline_at) + ' and has been below #' + d.line + ' in the two checks since: '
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
  // RP fix-kit M10 (2026-12-16): "your decision" only where a confirmed fall can ask for one (slipping / lost); a search only watched (one lower
  // reading) has nothing to decide, so its line says we wait for a second check
  const waitRank = (next, held) => { const one = held.length === 1; const fallen = held.some(h => RST.fell(h.state)); const watched = held.some(h => S(h.state) === 'watch');
    return { action: 'wait_rank', rung: next.rung, main_page: next.main_page, was: next.action, held, pages: [],
      text: 'Rank protection is watching ' + held.map(heldLine).join(', ') + ', so nothing changes ' + (one ? 'this page' : 'these pages')
        + ' by itself while ' + (one ? 'it is' : 'they are') + ' held.' + (fallen ? ' What to do is your decision in the app.' : watched ? ' We wait for a second check before calling it a fall.' : '')
        + ' The weekly check keeps following ' + (one ? 'its position' : 'their positions') + '.' }; };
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

  // ---- C3.2: who is read. The searches of each website come from RPC.site (_rp_cand.js), the ONE rule the Site Tracker's RP Plan uses too
  // (review M2: the paid reader and the state reader agree on which searches exist; fit gate on rungs AND watch keywords; a paused website,
  // a paused / archived / stopped ladder and a rung with no market of its own are never read, M1 / L1 / L5).
  // candsOf(o): o = { protect, scope, sites (seo_sites rows), ladders, settings (seo_ladder_settings), monitors (seo_monitors), gate, where }
  //   -> { [site_id]: RPC.site(...) } for every website of the run's scope that has a seo_rank_protect row
  const sitesOf = (protect, scope) => { const sc = scope || {}; const want = S(sc.site_id), wantD = normD(sc.domain);
    const ids = [...new Set((Array.isArray(protect) ? protect : []).filter(r => r && !r.error && /\|_site$/.test(S(r.key))).map(r => S(r.site_id) || S(r.key).replace(/\|_site$/, '')))];
    return ids.filter(id => sc.all_sites || (!want && !wantD) || id === want || id === siteIdOf(wantD)); };
  const monOf = (monitors, sid, dom) => (Array.isArray(monitors) ? monitors : []).find(m => m && !m.error && (S(m.site_id) === sid || (dom && normD(m.domain) === dom))) || {};
  const candsOf = (o) => { const x = o || {}; const sc = x.scope || {}; const out = {};
    for (const sid of sitesOf(x.protect, sc)) {
      const prow = (Array.isArray(x.protect) ? x.protect : []).find(r => r && S(r.key) === RST.siteKey(sid)) || {};
      const srow = (Array.isArray(x.sites) ? x.sites : []).find(r => r && !r.error && (S(r.site_id) === sid || siteIdOf(r.domain) === sid)) || {};
      const dom = normD(prow.domain || srow.domain || '');
      const paused = !!(sc.paused && (S(sc.site_id) === sid || (normD(sc.domain) && siteIdOf(sc.domain) === sid)));
      out[sid] = RPC.site({ site_id: sid, domain: dom, site: srow, paused, ladders: x.ladders, settings: x.settings, competitors: monOf(x.monitors, sid, dom).competitors,
        gate: x.gate, stateKey: RST.stateKey, where: x.where }); }
    return out; };
  // plan(o): o = { protect, kill, cands (candsOf), states, readings, history, scope, now } -> { items, skipped, sites, killed, deferred }.
  // One reading per search per gap_days; a task we paid for that the queue has not returned yet (`not_ready`, carried while younger than
  // carry_days) or whose post answer was lost (`post_unknown`: DataForSEO may have created and billed it, review M4) blocks too, so a search is
  // never bought twice. Per website at most read_cap; per run at most CONFIG.max_reads_per_run over all websites (review L4), the website read
  // longest ago first, the rest waits for the next run (it stays due).
  const plan = (o) => {
    const x = o || {}; const nowMs = Date.parse(S(x.now)) || 0; const kill = RST.killed(x.kill); const cands = x.cands || {};
    const items = [], skipped = [], sites = [], deferred = [];
    const lastRead = (sid) => (x.readings || []).filter(r => r && S(r.site_id) === sid && S(r.src || 'queue') === 'queue' && !S(r.failed)).map(r => S(r.checked_at)).sort().pop() || '';
    const order = sitesOf(x.protect, x.scope).map(sid => ({ sid, last: lastRead(sid) })).sort((a, b) => a.last.localeCompare(b.last) || a.sid.localeCompare(b.sid)).map(z => z.sid);
    let room = Math.max(0, Number(CONFIG.max_reads_per_run) || 0);
    for (const sid of order) {
      const m = RST.mode(x.protect, sid);
      if (!RST.mayPay(m, kill)) { skipped.push({ site_id: sid, mode: m, reason: kill ? 'rank protection is switched off for every site (kill switch, or it could not be read)' : 'rank protection is off for this site' }); continue; }
      const c0 = cands[sid];
      if (!c0) { skipped.push({ site_id: sid, mode: m, reason: 'its protected searches were not listed in this run' }); continue; }
      if (c0.paused) { skipped.push({ site_id: sid, mode: m, reason: 'the website is paused, so no clean reading is bought for it' }); continue; }
      const dom = S(c0.domain); const cap = RST.readCap(x.protect, sid); const cand = c0.cand || [];
      const ofKey = (k) => (x.readings || []).filter(r => r && S(r.site_id) === sid && RST.stateKey(sid, r.keyword, r.location_code) === k);
      const paidLate = (k) => ofKey(k).some(r => { const age = nowMs - (Date.parse(S(r.checked_at)) || 0);
        return (/^not_ready/.test(S(r.failed)) && age < CONFIG.carry_days * 864e5) || (/^post_unknown/.test(S(r.failed)) && age < CONFIG.gap_days * 864e5); });
      const due = cand.filter(c => RST.readDue(ofKey(c.state_key), S(x.now)) && !paidLate(c.state_key));
      const st = new Map((x.states || []).filter(r => r && S(r.site_id) === sid).map(r => [S(r.key), r]));
      const best = (c) => { const ps = [...(x.readings || []).filter(r => r && S(r.site_id) === sid && !S(r.failed) && RST.stateKey(sid, r.keyword, r.location_code) === c.state_key).map(r => N(r.site_position)),
        ...(x.history || []).filter(h => h && normD(h.domain) === dom && S(h.keyword).toLowerCase() === c.keyword.toLowerCase() && S(h.device || 'desktop') !== 'mobile').map(h => N(h.position))].filter(p => p != null && p > 0);
        return ps.length ? Math.min(...ps) : 999; };
      const earned = (c) => { const s = st.get(c.state_key); return !!s && (s.earned === true || S(s.earned) === 'true'); };
      due.sort((a, b) => (earned(b) ? 1 : 0) - (earned(a) ? 1 : 0) || best(a) - best(b) || a.keyword.localeCompare(b.keyword));
      const want = due.slice(0, cap); const take = want.slice(0, room); room -= take.length;
      if (want.length > take.length) deferred.push({ site_id: sid, searches: want.length - take.length, reason: 'the run reads at most ' + CONFIG.max_reads_per_run + ' searches over every website; these wait for the next run' });
      sites.push({ site_id: sid, domain: dom, mode: m, read_cap: cap, candidates: cand.length, recent: cand.length - due.length, read: take.length, over_cap: Math.max(0, due.length - want.length),
        over_run_cap: want.length - take.length, skipped: (c0.skipped || []).length, set_aside: (c0.set_aside || []).length });
      for (const c of take) items.push({ rp: true, site_id: sid, domain: dom, ladder_id: c.ladder_id, rung: c.rung, keyword: c.keyword, location_code: c.location_code,
        language_code: c.language_code, target_url: c.target_url, src: c.src, state_key: c.state_key,
        body: [{ keyword: c.keyword, location_code: c.location_code, language_code: c.language_code, device: 'desktop', os: 'windows', depth: CONFIG.depth,
          priority: CONFIG.priority, resolve_poisoned_results: CONFIG.resolve_poisoned_results, tag: 'rp:' + sid }] });
    }
    return { items, skipped, sites, killed: kill, deferred };
  };
  // C3.1: what the reservation holds: the clean readings this run COULD buy - the same plan with nothing read yet (an upper bound: a reading
  // stored since only lowers it), so a paused website, an off ladder or a website with nothing to read reserves nothing, and the per-run cap
  // applies to the money too. o: plan's input without readings.
  const reserve = (o) => { const p = plan({ ...(o || {}), readings: [], states: [], history: [] });
    return { sites: p.sites.filter(s => s.read > 0).length, reads: p.items.length, usd: +(p.items.length * CONFIG.price_per_read).toFixed(4) }; };
  // M4 (review, 2026-12-16): what a task_post answer says about the task. `created`: an id with 20100 / 20000. `refused`: DataForSEO refused
  // it before creating a task (a 4xxxx status on the envelope or the task): no task, no charge, it may be sent again. Anything else (no answer,
  // a transport error, no status, a 5xxxx) is `unknown`: the task may exist and be billed, so it is never posted again in this run and the
  // search is recorded `post_unknown` (it blocks a re-buy for gap_days).
  const postOutcome = (a) => { let t = {}, env = {}; try { env = (a && typeof a === 'object') ? a : {}; t = task0(env); } catch (e) { return { kind: 'unknown', why: 'the answer could not be read' }; }
    const code = Number(t.status_code), ecode = Number(env.status_code), id = S(t.id);
    if (id && (code === 20100 || code === 20000)) return { kind: 'created', id };
    const said = S(t.status_message || env.status_message || (env.error && (env.error.message || env.error)) || '');
    if ((code >= 40000 && code < 50000) || (!code && ecode >= 40000 && ecode < 50000)) return { kind: 'refused', why: said || ('error ' + (code || ecode)), code: code || ecode };
    return { kind: 'unknown', why: said || (env.error ? 'the request failed' : 'no answer'), code: code || ecode || 0 }; };
  const postRetryable = (f) => { const c = Number((f || {}).code); return c >= 40000 && c < 50000; };

  // ---- the queue rounds (copy of KIW.collectRound, build_ki.py QUEUE): ready / still queued / failed ----
  const QUEUED = [40601, 40602];
  const task0 = (a) => (((a || {}).tasks || [])[0]) || {};
  // M3 (review, 2026-12-16): an answer that cannot be read (a malformed shape) is never a throw that takes the run with it: it stays pending
  // (asked again next round; after the last round a not_ready row with its task id, collected for free next run), and the others go on.
  const collectRound = (inputs, answers) => { const ready = [], pending = [], failed = [];
    (inputs || []).forEach((q, i) => { if (!q || !q.task_id) return;
      try { const a = (answers || [])[i];
        if (!a || a.error) { pending.push(q); return; }
        const t = task0(a); const code = Number(t.status_code);
        if (code === 20000 && (t.result || [])[0]) { ready.push({ task_id: q.task_id, answer: a }); return; }
        if (QUEUED.includes(code) || !code) { pending.push(q); return; }
        failed.push({ task_id: q.task_id, why: S(t.status_message || 'the task failed') });
      } catch (e) { pending.push({ ...q, unreadable: S((e && e.message) || e).slice(0, 120) }); } });
    return { ready, pending, failed }; };

  // ---- C3.4 / C5.4: one reading from one ready answer ----
  const isoOf = (dt) => { const s = S(dt); if (!s) return ''; const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/); return m ? m[1] + 'T' + m[2] + '.000Z' : ''; };
  const topOf = (r) => (r && Array.isArray(r.top10)) ? r.top10 : (() => { try { return JSON.parse(S(r && r.top10_json) || '[]'); } catch (e) { return []; } })();
  // C5.4 is RST.clean; a redirect address left in our top 10 (`r`) is a poisoned page, so it is passed as poisoned. Returns true / false.
  const clean = (reading, lastClean) => { const r = { ...(reading || {}) }; delete r.clean; if (topOf(r).some(t => t && t.r)) r.poisoned = true;
    return !!(RST.clean(r, lastClean || null) || {}).clean; };
  const cleanOf = clean;
  // q: the plan item; a: the ready answer (SU.fixAnswer applied by the caller when SU is there); fix: SU.fixItems or identity
  const reading = (q, a, o) => {
    const x = o || {}; const fixItems = typeof x.fixItems === 'function' ? x.fixItems : ((v) => v); const isRedirect = typeof x.isRedirect === 'function' ? x.isRedirect : (() => false);
    const res = ((task0(a).result || [])[0]) || {};
    const all = fixItems(Array.isArray(res.items) ? res.items : []) || [];
    const items = all.filter(it => it && it.type === 'organic').sort((p, r) => (N(p.rank_group) || 999) - (N(r.rank_group) || 999));
    const dom = normD(q.domain); const at = isoOf(res.datetime) || S(x.at) || S(x.now);   // RP phase 8 L4: the results page's own time (DataForSEO's datetime), also for a carried task (its key keeps the posted day); x.at only when the answer has none
    const own = items.filter(it => ownHost(hostOf(it.url) || S(it.domain), dom)).map(it => ({ p: N(it.rank_group), u: it.url_exact === false ? '' : S(it.url), exact: it.url_exact !== false })).filter(o2 => o2.p > 0);
    const best = own[0] || null;
    const tgt = q.target_url ? own.find(o2 => o2.u && RST.sameUrl(o2.u, q.target_url)) : null;
    const entry = (it) => { const u = S(it.url); const k = kindOf(u || ('https://' + S(it.domain)), dom);
      return { p: N(it.rank_group), d: hostOf(u) || normD(it.domain), u: RST.urlKey(u), k, ...((isRedirect(u) || it.redirect_url) ? { r: 1 } : {}) }; };
    const top10 = items.filter(it => (N(it.rank_group) || 99) <= 10).map(entry);
    // fix-kit2 M-3 (REVIEW_VERIFY): the top 20 too (top20_json), so D7 can tell a page new to the results from one that sat at #11-#20 and moved up
    const top20 = items.filter(it => (N(it.rank_group) || 99) <= RST.CONFIG.d7_depth).map(entry);
    // fix-kit2 (H5 residue): an AI Overview the answer carries (no extra request is bought: an asynchronous one comes without its sources), and
    // whether it cites our site: 'cited' | 'present' | '' (none in the answer). RST reads it as `aio` (hold ai_answer instead of organic_held)
    const aioIt = all.filter(it => it && it.type === 'ai_overview');
    const refs = aioIt.flatMap(it => [...(Array.isArray(it.references) ? it.references : []), ...(Array.isArray(it.items) ? it.items : []).flatMap(e => (e && Array.isArray(e.references)) ? e.references : [])]);
    const aio = !aioIt.length ? '' : refs.some(r => r && ownHost(hostOf(r.url) || S(r.domain), dom)) ? 'cited' : 'present';
    const row = { key: RST.readingKey(q.site_id, q.keyword, q.location_code, day(at)), site_id: S(q.site_id), domain: dom, ladder_id: S(q.ladder_id), keyword: S(q.keyword),
      location_code: Number(q.location_code), checked_at: at, site_position: best ? best.p : 0, site_url: best ? best.u : '', target_url: S(q.target_url),
      target_position: tgt ? tgt.p : 0, own_json: JSON.stringify(own.slice(0, 10)), n: items.length, clean: false, top10_json: JSON.stringify(top10), src: 'queue', failed: '',
      top20_json: JSON.stringify(top20), aio };
    row.clean = clean({ ...row, top10 }, x.lastClean || null);
    return row;
  };
  const failedRow = (q, why, now) => ({ key: RST.readingKey(q.site_id, q.keyword, q.location_code, day(now)), site_id: S(q.site_id), domain: normD(q.domain), ladder_id: S(q.ladder_id),
    keyword: S(q.keyword), location_code: Number(q.location_code), checked_at: S(now), site_position: null, site_url: '', target_url: S(q.target_url), target_position: null,
    own_json: '[]', n: null, clean: false, top10_json: '[]', src: 'queue', failed: S(why).slice(0, 200), top20_json: '[]', aio: '' });

  // ---- the carry-over: tasks a run paid for that the queue had not returned (failed `not_ready: ... task <id> ...`) ----
  const taskIdOf = (failed) => { const m = S(failed).match(/^not_ready\b.*?\btask ([A-Za-z0-9-]+)/); return m ? m[1] : ''; };
  // rows: seo_rank_readings rows; -> { live: [{ task_id, row }] (posted within carry_days: a free task_get), expired: [rows] (older: failed) }.
  // Only sites whose rank protection writes (shadow / on) and only when the switch is not killed (fails closed, as every RP write).
  const carryPlan = (rows, o) => { const x = o || {}; const nowMs = Date.parse(S(x.now)) || 0; const kill = RST.killed(x.kill); const live = [], expired = [];
    if (kill) return { live, expired, killed: true };
    for (const r of (rows || [])) { if (!r || r.error || !S(r.key)) continue; const id = taskIdOf(r.failed); if (!id) continue;
      if (!RST.writes(RST.mode(x.protect, S(r.site_id)))) continue;
      const age = nowMs - (Date.parse(S(r.checked_at)) || 0);
      if (age > CONFIG.carry_days * 864e5) expired.push(r); else live.push({ task_id: id, row: r }); }
    return { live, expired, killed: false }; };
  const qOfRow = (r) => ({ site_id: S(r.site_id), domain: S(r.domain), ladder_id: S(r.ladder_id), keyword: S(r.keyword), location_code: Number(r.location_code), target_url: S(r.target_url) });

  return { CONFIG, RETIRED, taskIdOf, carryPlan, qOfRow, normD, siteIdOf, hostOf, kindOf, fallLine, pastLine, DROP, dropOf, gscOf, asOf, queryRowsOf, serpTop, serpOverlap, confirmedDrops, heldIndex, heldFor, holdNext, holdNextW, STATE_WORDS,
    plan, reserve, candsOf, sitesOf, collectRound, task0, reading, failedRow, cleanOf, clean, isoOf, postOutcome, postRetryable };
})();
// rank protection (C3.1): the clean readings this run may buy. F-TRK (2026-12-16, review M1 / M2 / L4): the SAME plan RP Read Plan makes,
// with nothing read yet (an upper bound): a paused website, a paused / archived / stopped ladder, a search the fit gate refuses and a rung
// with no market reserve nothing, and the per-run cap (RPT.CONFIG.max_reads_per_run) caps the money too. A failure here reserves nothing for
// rank protection and never fails the run (G2).
const __rp = (() => { try { const __a = (n) => { try { return $(n).all().map(i => i.json || {}); } catch (e) { return null; } };
// ---- fit gate (2026-10-11, FIX_PLAN D4 / D8): ONE rule for keywords that no page of this website should target. Inlined by the build
// (the FIT_GATE placeholder) into Analyze Keywords (full report: keyword gap, easy wins, opportunities), Rank Keywords (discovery), Ladder Pool /
// Ladder Plan (ladder rungs and the main keyword), Relevance Chunks (the brands the AI screen is told about) and Brief Context (the hub
// page's cluster list); a copy goes to harness/code_v4/_fit_gate.js as a shim (S34). fitGate(keyword, ctx) -> { ok: true } or
// { ok: false, reason, detail } with reason one of:
//   'own brand'    — the keyword names the website itself (its domain label, 4+ letters);
//   'navigational' — DataForSEO Labs says the intent is navigational (ctx.intent);
//   'government'   — the keyword is a public body or an identity document and nothing else (FTA, EmaraTax, MoHRE, GDRFA, ICP, RTA, DEWA,
//                    ZATCA, GOSI, "ministry …", "… authority", Emirates ID, UAE Pass, visa / labour card status …), or a body with a portal /
//                    status word ("fta portal", "emirates id status"), or, with its results page in hand (ctx.serp), 3+ of the top 5 results
//                    are on government hosts (.gov / .gov.xx / .gouv.xx / u.ae …);
//   'portal'       — a login / portal / password / status check / renewal / verification / application task: people want the owner's own site;
//   'off topic'    — with topics on file (ctx.topics, R13): under a quarter of the keyword's own words have anything to do with what the
//                    site sells ("character ai", "mofa attestation dubai", "mh enterprises uae");
//   'too broad'    — with topics on file: nothing but generic or place words is left of it ("ai", "google ai", "microsoft ai");
//   'other brand'  — one of its words is the label of a declared competitor (cleartax.com ↔ "cleartax"), of a domain on the results page
//                    (facts.ae ↔ "facts"), or a brand name AI uses for another company (seo_cache ai_brands: name -> domain); with the
//                    keyword's own results page in hand also when one domain whose label is in the keyword holds 3+ of the top 5.
// Bounds, so that legitimate keywords survive:
//   * a public body with a topic word is a topic, not a destination: "zatca e invoicing", "fta vat registration", "mohre wps" are kept — only
//     the body alone (plus country words) or with a portal / status word is refused;
//   * a portal word with a content / buying word is kept ("best erp software with mobile login", "emaratax registration guide"); a plain
//     category noun is not enough ("erp software login" is still a login);
//   * a results-page or AI-named brand with a partner-type word ("sap implementation dubai", "microsoft dynamics 365 partner uae") or a
//     comparison word ("facts erp vs odoo") is kept; a declared competitor is kept only when compared ("cleartax vs zoho"); a results-page
//     label (often a dictionary word) counts only where a product name sits — first, or right before a category word ("facts erp", not
//     "erp facts and figures guide");
//   * a domain label shorter than 4 letters, a word of the keyword being researched (ctx.protect: head term / seeds / services) or a generic
//     word (erp, software, tax …) never counts as a brand; "www", "m", "app" prefixes are dropped before the label is taken.
// Relevance to the website's services is NOT judged here. ctx.relevance (FIX_PLAN G19) is the hook: a function (keyword) -> { ok, reason,
// detail } called last, so the first version of G19 plugs in without touching the callers.
const FIT_CFG = { min_label: 4, serp_top: 5, serp_hold: 3 };
const FIT_STOP = new Set(['the', 'a', 'an', 'and', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'my', 'your', 'our', 'is', 'are', 'what', 'how', 'me']);
const FIT_GEO = new Set(['uae', 'u.a.e', 'dubai', 'abu', 'dhabi', 'sharjah', 'ajman', 'fujairah', 'ras', 'al', 'khaimah', 'umm', 'quwain', 'emirates', 'gcc', 'saudi', 'arabia', 'ksa', 'riyadh', 'jeddah', 'qatar', 'doha', 'oman', 'muscat', 'bahrain', 'kuwait', 'egypt', 'india', 'pakistan', 'uk', 'usa', 'us', 'online', 'portal',
  // KW-GATE (2026-10-21): regions and the markets e-invoicing and ERP searches name ("e invoicing europe", "belgium", "bpo company in middle east")
  'middle', 'east', 'mena', 'emea', 'apac', 'europe', 'european', 'eu', 'africa', 'asia', 'belgium', 'germany', 'france', 'netherlands', 'italy', 'spain', 'portugal', 'poland', 'austria',
  'switzerland', 'ireland', 'luxembourg', 'denmark', 'sweden', 'norway', 'finland', 'greece', 'singapore', 'malaysia', 'australia', 'zealand', 'canada', 'japan', 'china', 'turkey', 'jordan', 'lebanon',
  'morocco', 'nigeria', 'kenya', 'london', 'england', 'britain', 'america', 'states', 'united', 'world', 'worldwide', 'global']);
// R13 (2026-10-13): 'ai' joined this list — it is a category word, not a topic. With it in, "ai" (165,000/mo) and "google ai" are left with
// nothing of their own ("too broad") while "character ai", "humanize ai", "meta ai" and "blackbox ai" are judged on the word that is really
// theirs; a keyword that names a service of the site ("ai automation uae") still matches on that service's own words.
const FIT_GENERIC = new Set(['ai', 'software', 'softwares', 'services', 'service', 'erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'tax', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll', 'finance', 'financial', 'cloud', 'digital', 'online', 'web', 'data', 'tech', 'technology', 'technologies', 'solutions', 'solution', 'systems', 'system', 'business', 'company', 'group', 'global', 'international', 'gulf', 'arab', 'arabia', 'emirates', 'national', 'consulting', 'consultants', 'consultancy', 'partners', 'partner', 'network', 'news', 'blog', 'guide', 'guides', 'info', 'best', 'top', 'free', 'app', 'apps', 'shop', 'store', 'market', 'media', 'academy', 'institute', 'university', 'school', 'bank', 'pay', 'pro', 'plus', 'hub', 'one', 'first', 'smart', 'easy', 'get', 'go', 'ae', 'com', 'net', 'org', 'home', 'house', 'world', 'city', 'daily', 'times', 'post', 'review', 'reviews', 'compare', 'comparison', 'list', 'directory', 'jobs', 'careers', 'businesses', 'companies', 'firms', 'wiki', 'wikipedia', 'youtube', 'linkedin', 'facebook', 'instagram', 'twitter', 'reddit', 'quora', 'medium', 'google', 'microsoft', 'amazon', 'apple']);
const FIT_GOV_WORDS = /\b(ministry|ministries|authority|authorities|federal|government|govt|municipality|municipal|embassy|consulate|police|courts?|customs|immigration|department of|public prosecution|parliament|chamber of commerce|free zone authority)\b/;
// KW-GATE (2026-10-21): other countries' tax and identity bodies too ("hmrc vat login" was a plain portal refusal, not a government one)
const FIT_GOV_NAMES = /\b(hmrc|irs|cra|ato|finanzamt|elster|agenzia entrate|belastingdienst|skatteverket|spf finances|dgfip|impots\.gouv|fta|emaratax|emara ?tax|tax authority|mohre|mohap|mofa|moec|gdrfa|icp|ica|rta|dewa|sewa|fewa|addc|aadc|dha|doh|ded|tdra|adjd|ejari|dubai land department|dld|dubai economy|dubai courts|zatca|gazt|gosi|qiwa|absher|muqeem|mudad|hrsd|misa|nafath|tawtheeq|uae pass|smart pass|amer cent(er|re)|tasheel|tawjeeh|emirates id|emirates identity|national id|i ?d card|identity card|labou?r card|work permit status|visa status|visa check|passport status|establishment card|golden visa status|trn verification|trn check|trn lookup|tax registration number check)\b/;
const FIT_PORTAL = /\b(log ?in|logins|sign ?in|sign ?up|password|passwords|portal|portals|e ?services?|customer care|customer service number|helpline|toll ?free|contact number|phone number|status|status check|check status|status enquiry|application status|track(ing)? (status|application|order)|renewal|renew|verification|verify|apply online|online application|download (the )?app|app download|complaint|complaints|fine check|traffic fines?|balance check|otp)\b/;
// content / buying words that turn a portal or government query into a topic ("best erp software with mobile login", "emaratax registration guide");
// plain category nouns (software, system, services …) do not — "erp software login" is still a login
const FIT_CONTENT = /\b(best|top|vs|versus|compar(e|ison)|review|reviews|alternatives?|how to|guide|guides|checklist|requirements?|pricing|price|prices|cost|costs|quote|quotes|hire|consultan(t|ts|cy|cies)|consulting|partner|partners|provider|providers|vendor|vendors|agency|agencies|accredited|approved|certified|compliant|compliance|implementation|integration|integrations|training|course|courses|template|templates|examples?|explained|meaning|benefits|registration|register|filing|return|returns|refund|refunds|deadline|deadlines|penalt(y|ies)|rules?|regulations?|free trial|demo|tutorial|steps|process|procedure)\b/;
const FIT_PARTNER = /\b(partner|partners|partnership|reseller|resellers|implementation|implement|implementer|implementers|consultan(t|ts|cy|cies)|consulting|integration|integrations|integrate|migration|migrate|support|training|developer|developers|development|customi[sz]ation|customi[sz]e|add-?ons?|plugins?|specialist|specialists|expert|experts|agency|agencies|services?)\b/;
// R60: the words of a public body's own service to a person (with FIT_GOV_NAMES only): nothing a business sells is left once they are taken out
const FIT_GOV_SERVICE = /^(attestation|attestations|attest|attested|legali[sz]ation|legali[sz]e|apostille|notari[sz]ation|passport|passports|visa|visas|residency|iqama|renewal|renew|renewing|fines?|penalty|appointment|appointments|booking|stamp|stamping|medical|fitness|typing|cancellation|cancel|replacement|lost|reprint|fees?|charges?|timings?|working|hours|office|offices|centre|center|centres|centers|near|location|locations|track|tracking|apply|application|form|forms|download|print|copy|expiry|expired|validity|valid|enquiry|inquiry|document|documents|certificate|certificates|degree|degrees|diploma|marriage|birth|educational|personal)$/;
// B-3 (2026-10-17, re-rating 2026-10-17, exec 767): the same refusal WITHOUT a body's name. "mofa attestation dubai" was refused but "uae document
// attestation" and "mofa document attestation" were offered as keyword-gap targets under a High finding: attesting, legalising or notarising a
// person's document is a public service whatever words surround it. A keyword whose own words are such a service word plus document / service
// words is refused as 'government'; "attestation software" or "document attestation management system" keep a product word and stay.
const FIT_DOC_SERVICE = /^(attestation|attestations|attest|attested|attesting|apostille|legali[sz]ation|legali[sz]e|notari[sz]ation|notari[sz]e|notary)$/;
// B-3: a person looking for work is not a buyer ("finance jobs in uae", "finance manager jobs in uae" were offered as easy wins). A job word with no
// product word ("recruitment software", "hr jobs portal system") is refused as 'job search'.
const FIT_JOBS = /\b(jobs?|careers?|vacanc(y|ies)|salary|salaries|internships?|walk ?in interviews?|job openings?|cv|resume)\b/;
const FIT_COURSE_ONLY = /\b(courses?|bootcamps?|diploma|degree|syllabus|exam|exams|dumps|study material)\b/;
const FIT_PRODUCT = /\b(software|system|systems|platform|platforms|tool|tools|app|apps|module|modules|solution|solutions|crm|erp|hrms|hcm|ats|portal software)\b/;
// B-3: words common enough in English that, lifted out of a longer service NAME, they say nothing about the topic: "intelligent" out of
// "Intelligent Document Processing" let "intelligent software solutions" (another company's name) through; "management" out of "Supply Chain
// Management" let "top facilities management companies uae" through; "commerce" out of "Dynamics 365 Commerce" let "commercial companies law
// uae" through. Such a word counts as on topic only when the keyword carries the whole name, or at least two of its words (fitTopic).
const FIT_COMMON = new Set(['management', 'manager', 'document', 'documents', 'processing', 'process', 'processes', 'intelligent', 'intelligence', 'central', 'operations', 'operation', 'operational',
  'project', 'projects', 'field', 'customer', 'customers', 'client', 'clients', 'sales', 'human', 'resources', 'resource', 'commerce', 'commercial', 'supply', 'chain', 'identity', 'model', 'models',
  'predictive', 'virtual', 'desktop', 'studio', 'builder', 'factory', 'pipeline', 'pipelines', 'modernization', 'modernisation', 'enterprise', 'enterprises', 'advanced', 'modern', 'integrated',
  'unified', 'professional', 'premium', 'standard', 'basic', 'core', 'general', 'public', 'private', 'social', 'mobile', 'facility', 'facilities', 'experience', 'insights', 'transformation',
  'innovation', 'value', 'impact', 'productivity', 'efficiency', 'assets', 'asset', 'people', 'team', 'teams', 'growth', 'performance']);
const FIT_COMPARE = /\b(vs|versus|compare|comparison|alternatives?|instead of|better than|difference between|against)\b/;
// F-KW (2026-10-20, finding 8): letters and digits of EVERY script, not a-z only. An Arabic keyword ("برنامج محاسبة في الإمارات") was
// no tokens at all, so a ladder the client chose in Arabic was set aside as `empty` and every Arabic item key was ''. NFKC folds
// full-width and compatibility forms, toLowerCase (never the locale form) folds case; marks (\p{M}) stay inside their word.
const FIT_SPLIT = /[^\p{L}\p{M}\p{N}.]+/u, FIT_SPLIT_WORDS = /[^\p{L}\p{M}\p{N}]+/u;
const fitLow = (s) => String(s || '').normalize('NFKC').toLowerCase();
// KWL-RES D2 (2026-10-21 live keyword test, exec 111): "artificial intelligence consultancy" (170/mo, KD 5) was judged "not one of the services
// you listed" while "AI consulting" was the first service declared: the topic words never read "artificial intelligence" as "ai". fitSyn writes
// one spelling for the same thing, and the topic paths run it on BOTH sides (the keyword and the client's services / topics), so it can only
// make two spellings of one subject agree. An acronym the rules already treat as a category ("ai", "erp", "crm") is the canonical form; "ml"
// and "bi" are written out (a two-letter word is never a topic word on its own); advisory and advisor read as "consultant"; every spelling
// of e-invoicing reads as "e invoicing" (so "invoicing" stays a word of it).
const FIT_SYNONYMS = [[/\bartificial[\s-]+intelligence\b/g, 'ai'], [/\bcustomer[\s-]+relationship[\s-]+management\b/g, 'crm'], [/\benterprise[\s-]+resource[\s-]+planning\b/g, 'erp'],
  [/\bml\b/g, 'machine learning'], [/\bbi\b/g, 'business intelligence'],
  [/\b(?:advisory|advisors?|advisers?)\b/g, 'consultant'],   // consultancy, consulting and consultant already agree (one stem, "consult"); a consultant word stays a word of its own ("hire ai consultant dubai")
  [/\b(?:e[\s-]?|electronic[\s-]+)(invoic\w*)/g, 'e $1'],
  // N1 (KW recheck 2026-10-21, exec 149): "d365 cloud migration uae" was out for a Dynamics 365 partner: d365 is how buyers write Dynamics 365
  [/\b(?:d365|dynamics365|ms ?d365)\b/g, 'dynamics 365']];
const fitSyn = (s) => FIT_SYNONYMS.reduce((t, [re, to]) => t.replace(re, to), String(s || '').normalize('NFKC').toLowerCase());
const fitTokens = (s) => fitLow(s).replace(/[’']/g, '').split(FIT_SPLIT).map(t => t.replace(/^\.+|\.+$/g, '')).filter(t => t.length > 1 && !FIT_STOP.has(t));
const fitHost = (d) => String(d || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/^(www|m|app|en|ar)\./, '');
// CR26-R (2026-11-27, build section 209): the regulators whose address does not end in .gov (a central bank's rulebook is a government
// source); the same list as CMP.REGULATORS in _competitors.js (section 209 holds the two equal). Matched as whole labels before a public ending.
// CR26 fix round (L6): the regulators by their own registrable domains, matched exactly (CMP.REGULATORS holds the same list, build section 209)
const FIT_REGULATORS = ['centralbank.ae', 'centralbank.ie', 'cbuae.gov.ae', 'rbi.org.in', 'sbp.org.pk', 'fca.org.uk', 'ico.org.uk', 'cma.org.sa', 'dfsa.ae', 'vara.ae', 'qfcra.com', 'bankofengland.co.uk', 'ofcom.org.uk', 'cnil.fr', 'bafin.de', 'finma.ch', 'dataprotection.ie', 'uaelegislation.gov.ae'];
const fitRegulator = (h) => FIT_REGULATORS.some(d => h === d || h.endsWith('.' + d));
const fitGovHost = (d) => { const h = fitHost(d); return /(^|\.)gov(\.[a-z]{2,3})?$/.test(h) || /(^|\.)(gouv|gob|go|gv)\.[a-z]{2}$/.test(h) || /(^|\.)mil(\.[a-z]{2})?$/.test(h) || /(^|\.)(u\.ae|government\.ae|dubai\.ae|abudhabi\.ae|sharjah\.ae|ajman\.ae|rak\.ae|tax\.gov\.ae|europa\.eu)$/.test(h) || fitRegulator(h); };
// the brand label(s) of a domain: "facts.ae" -> ["facts"], "northwind-erp.com" -> ["northwind"] (generic / short parts dropped), "e-invoicing.ae" -> []
const fitLabels = (domain, protect) => { const h = fitHost(domain); if (!h) return []; const first = h.split('.')[0]; const parts = [...new Set([first, ...first.split(/[-_]/)])];
  return parts.map(p => p.replace(/[^a-z0-9]/g, '')).filter(p => p.length >= FIT_CFG.min_label && !FIT_GENERIC.has(p) && !FIT_GEO.has(p) && !(protect || []).includes(p)); };
// F-KW (2026-10-20, finding 5): a label is the website's own BRAND only when it is distinctive. A label that splits entirely into category,
// generic or place words, or into the words of the keyword or of what the client protected (its ladder heads, its services), describes what
// the site sells ("erp-software.ae", "crmexperts.ae", "accountingsoftware.ae", "interiordesign-dubai.com"); it is not a name, and a keyword
// built from those words is the client's own subject. "techand" does not split ("tech" + the stop word "and" is not allowed), so "techand crm"
// stays the site's own brand. The label itself is never part of its own vocabulary, so "crmexperts reviews" (one word) is still the brand.
const FIT_CATEGORY = new Set(['expert', 'experts', 'specialist', 'specialists', 'consultant', 'advisor', 'advisors', 'advisory', 'agency', 'agencies', 'design', 'designs', 'designer', 'designers',
  'interior', 'interiors', 'outsourcing', 'marketing', 'seo', 'legal', 'law', 'lawyer', 'lawyers', 'clinic', 'clinics', 'dental', 'medical', 'health', 'care', 'realty', 'property', 'properties', 'homes',
  'travel', 'tours', 'logistics', 'cargo', 'shipping', 'trading', 'auto', 'autos', 'cars', 'motors', 'insurance', 'printing', 'events', 'cleaning', 'maintenance', 'security', 'training', 'courses',
  'implementation', 'integration', 'migration', 'support', 'hosting', 'it', 'hr', 'audit', 'auditing', 'bookkeeping', 'consult', 'advice', 'pros', 'works', 'labs', 'studio', 'studios',
  'center', 'centre', 'source', 'point', 'zone', 'link', 'links', 'line', 'now', 'hq', 'co', 'inc', 'llc', 'ltd', 'fz', 'fzco', 'fze', 'dmcc']);
const fitWordBreak = (label, vocab) => { const n = label.length; const ok = new Array(n + 1).fill(false); ok[0] = true;
  for (let i = 1; i <= n; i++) for (let j = Math.max(0, i - 30); j < i; j++) if (ok[j] && vocab.has(label.slice(j, i))) { ok[i] = true; break; }
  return ok[n]; };
const fitOwnLabels = (domain, toks, protect) => fitLabels(domain, []).filter(l => {
  const words = [...FIT_GENERIC, ...FIT_GEO, ...FIT_CATEGORY, ...(toks || []), ...(protect || [])].map(w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(w => w.length >= 2 && w !== l && !FIT_STOP.has(w));
  const vocab = new Set(); for (const w of words) { vocab.add(w); vocab.add(w + 's'); if (w.length > 3 && w.endsWith('s')) vocab.add(w.slice(0, -1)); }
  vocab.delete(l);
  return !fitWordBreak(l, vocab); });
// the learned "name -> domain" map from seo_cache rows (key ai_brands:<site_id>), any shape of row list
const fitLearnedBrands = (rows) => { const out = {}; for (const r of (rows || [])) { const j = r && r.json ? r.json : r; if (!j || typeof j !== 'object' || !/^ai_brands:/.test(String(j.key || ''))) continue; let v = j.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } if (v && typeof v === 'object') for (const [name, d] of Object.entries(v)) if (name && d) out[String(name)] = String(d); } return out; };
// the organic domains of a DataForSEO SERP answer, in rank order (for ctx.serp)
// ---- KW-GATE (2026-10-21, keyword accuracy set: in recall 54%): Arabic keywords are READ, not guessed ----
// Every Arabic keyword was "0% of its own words match" (the topics are English), so "استشارات الذكاء الاصطناعي في دبي" (AI consulting in Dubai)
// was refused as off topic and "وظائف الذكاء الاصطناعي في دبي" (AI jobs in Dubai) was refused for the wrong reason. The keyword is normalised
// (alef forms, ta marbuta, alef maqsura, hamza seats, diacritics, tatweel, Arabic digits), split, its article / prefixes taken off, and the
// common search words are mapped to the English words the rules below already judge, through a small glossary (phrases first). No
// machine translation call. A word the glossary does not know stays as it is (fitTopic treats it as unread, not as evidence either way).
const FIT_AR = /[؀-ۿ]/;
const FIT_AR_PHRASES_SRC = [['ذكاء اصطناعي', 'ai'], ['فاتوره الكترونيه', 'e invoicing'], ['فواتير الكترونيه', 'e invoicing'], ['فوتره الكترونيه', 'e invoicing'],
  ['فوتره', 'invoicing'], ['ضريبه قيمه مضافه', 'vat'], ['قيمه مضافه', 'vat'], ['تخطيط موارد موسسات', 'erp'], ['تخطيط موارد', 'erp'], ['موارد بشريه', 'hr'],
  ['اداره علاقات عملاء', 'crm'], ['علاقات عملاء', 'crm'], ['هويه اماراتيه', 'emirates id'], ['بطاقه هويه', 'id card'], ['وزاره خارجيه', 'ministry of foreign affairs'],
  ['هيئه اتحاديه للضرائب', 'fta'], ['هيئه اتحاديه ضرائب', 'fta'], ['تعلم اله', 'machine learning'], ['ابو ظبي', 'abu dhabi'], ['راس خيمه', 'ras al khaimah'],
  ['خدمه عملاء', 'customer service'], ['تسجيل دخول', 'login'], ['سيره ذاتيه', 'cv'], ['عن بعد', 'remote']];
const FIT_AR_WORDS_SRC = { 'استشارات': 'consulting', 'استشاره': 'consulting', 'استشاري': 'consulting', 'استشاريه': 'consulting', 'مستشار': 'consultant', 'مستشارين': 'consultants', 'مستشارون': 'consultants',
  'شركه': 'company', 'شركات': 'companies', 'مكتب': 'firm', 'برنامج': 'software', 'برامج': 'software', 'نظام': 'system', 'انظمه': 'systems', 'حلول': 'solutions', 'خدمات': 'services',
  'خدمه': 'service', 'تطبيق': 'app', 'تطبيقات': 'apps', 'منصه': 'platform', 'اتمته': 'automation', 'ذكاء': 'intelligence', 'اصطناعي': 'artificial', 'فاتوره': 'invoice', 'فواتير': 'invoices',
  'الكترونيه': 'electronic', 'الكتروني': 'electronic', 'ضريبه': 'tax', 'ضرائب': 'tax', 'ضريبي': 'tax', 'محاسبه': 'accounting', 'محاسبي': 'accounting', 'محاسب': 'accountant', 'محاسبين': 'accountants',
  'راتب': 'salary', 'رواتب': 'salary', 'وظائف': 'jobs', 'وظيفه': 'job', 'توظيف': 'recruitment', 'دوره': 'course', 'دورات': 'courses', 'تدريب': 'training', 'شهاده': 'certificate', 'شهادات': 'certificates',
  'تصديق': 'attestation', 'توثيق': 'attestation', 'تجديد': 'renewal', 'هويه': 'id', 'تاشيره': 'visa', 'اقامه': 'residency', 'جواز': 'passport', 'حكومه': 'government', 'حكومي': 'government',
  'حكوميه': 'government', 'وزاره': 'ministry', 'هيئه': 'authority', 'بوابه': 'portal', 'تسجيل': 'registration', 'دخول': 'login', 'سعر': 'price', 'اسعار': 'prices', 'تكلفه': 'cost', 'افضل': 'best',
  'اكبر': 'top', 'مايكروسوفت': 'microsoft', 'دايناميكس': 'dynamics', 'داينامكس': 'dynamics', 'ديناميكس': 'dynamics', 'كوبايلوت': 'copilot', 'سيلزفورس': 'salesforce', 'ساب': 'sap',
  'اوراكل': 'oracle', 'نتسويت': 'netsuite', 'اودو': 'odoo', 'دبي': 'dubai', 'امارات': 'uae', 'اماراتي': 'uae', 'اماراتيه': 'uae', 'ابوظبي': 'abu dhabi', 'شارقه': 'sharjah', 'عجمان': 'ajman',
  'سعوديه': 'saudi', 'رياض': 'riyadh', 'جده': 'jeddah', 'قطر': 'qatar', 'دوحه': 'doha', 'مصر': 'egypt', 'كويت': 'kuwait', 'بحرين': 'bahrain', 'عمان': 'oman', 'خليج': 'gcc',
  'كيف': 'how to', 'ماهي': 'what is', 'ماهو': 'what is', 'ما': 'what', 'هو': '', 'هي': '', 'في': '', 'من': '', 'على': '', 'الى': '', 'عن': '', 'مع': 'with', 'او': '', 'و': '',
  'مبيعات': 'sales', 'بيع': 'sales', 'ماليه': 'finance', 'مالي': 'finance', 'اعمال': 'business', 'سحابه': 'cloud', 'سحابي': 'cloud', 'بيانات': 'data', 'امن': 'security', 'سيبراني': 'cyber',
  'تسويق': 'marketing', 'موقع': 'website', 'عقارات': 'real estate', 'تصنيع': 'manufacturing', 'مخزون': 'inventory', 'تنفيذ': 'implementation', 'شريك': 'partner', 'شركاء': 'partners',
  'مرخص': 'certified', 'معتمد': 'certified', 'معتمده': 'certified', 'متطلبات': 'requirements', 'دليل': 'guide', 'مقارنه': 'comparison', 'مجاني': 'free', 'تحميل': 'download' };
const fitArNorm = (s) => String(s || '').normalize('NFKC').replace(/[ً-ٰٟۖ-ۭ]/g, '').replace(/ـ/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
// the glossary in the same normal form as the keyword (so "وظائف" and "وظايف", "شركة" and "شركه" are one word)
const FIT_AR_WORDS = Object.fromEntries(Object.entries(FIT_AR_WORDS_SRC).map(([k, v]) => [fitArNorm(k), v]));
const FIT_AR_PHRASES = FIT_AR_PHRASES_SRC.map(([k, v]) => [fitArNorm(k), v]);
// the article and the one-letter prefixes glued to it ("الامارات", "بالامارات", "للشركات"); a word of 3 letters or less is never cut
const fitArStem = (w) => { if (FIT_AR_WORDS[w] !== undefined) return w; const m = w.match(/^(?:وال|بال|كال|فال|لل|ال)(.{2,})$/); if (m && m[1].length >= 2) return m[1];
  const v = w.match(/^و(.{3,})$/); return v && FIT_AR_WORDS[v[1]] !== undefined ? v[1] : w; };
// "استشارات الذكاء الاصطناعي في دبي" -> { text: "consulting ai dubai", read: true, unread: [] }; an English keyword comes back unchanged
const fitArabic = (s) => {
  const raw = String(s || '');
  if (!FIT_AR.test(raw)) return { text: raw, read: false, unread: [] };
  const toks = fitArNorm(raw).split(/[^\p{L}\p{M}\p{N}.&]+/u).filter(Boolean).map(t => FIT_AR.test(t) ? fitArStem(t) : t.toLowerCase());
  const out = [], unread = [];
  for (let i = 0; i < toks.length;) {
    let hit = null;
    for (const [p, en] of FIT_AR_PHRASES) { const pw = p.split(' '); if (pw.length > 1 && pw.every((w, j) => toks[i + j] === w)) { hit = [pw.length, en]; break; } }
    if (hit) { out.push(hit[1]); i += hit[0]; continue; }
    const t = toks[i++];
    if (!FIT_AR.test(t)) { out.push(t); continue; }
    const one = FIT_AR_PHRASES.find(([p]) => p === t);
    if (one) { out.push(one[1]); continue; }
    if (FIT_AR_WORDS[t] !== undefined) { if (FIT_AR_WORDS[t]) out.push(FIT_AR_WORDS[t]); continue; }
    out.push(t); unread.push(t);
  }
  return { text: out.join(' ').replace(/\s+/g, ' ').trim(), read: true, unread };
};
// ---- MKT (2026-10-27, docs/mismatch-audit-2026-10-27/AUDIT.md §2.4, M4 / M5 / M7): WHERE a keyword or a text points ----
// FIT_GEO above says only "this word is a place", so "ai automation solutions gcc" for a Pakistan website passed as "in your market". The
// gazetteer attaches countries (ISO-2) to the place words: a country, its people, its capital and largest cities; a region is the set of its
// countries. One table for the engine (fitGate's `ctx.market`) and the app (shared/src/markets.ts imports it through fit-gate.generated.js).
// Never the bare word "us"; demonyms that are also languages (german, french, spanish, italian, dutch, english) are not places
// ("spanish translation services" is not about Spain); "online", "near me", "global", "worldwide" are not places.
const FIT_PLACES_SRC = [
  ['AE', 'uae|united arab emirates|emirates|emirati|dubai|abu dhabi|sharjah|ajman|fujairah|ras al khaimah|umm al quwain|al ain'],
  ['SA', 'saudi|saudi arabia|ksa|riyadh|jeddah|dammam|khobar|al khobar|mecca|makkah|medina|madinah'],
  ['PK', 'pakistan|pakistani|lahore|karachi|islamabad|rawalpindi|faisalabad|multan|peshawar|quetta|sialkot|gujranwala'],
  ['IN', 'india|indian|delhi|new delhi|mumbai|bangalore|bengaluru|chennai|pune|kolkata|ahmedabad|noida|gurgaon|gurugram'],
  ['IN PK', 'hyderabad'],
  ['GB', 'uk|united kingdom|britain|great britain|british|england|scotland|wales|london|manchester|birmingham|leeds|glasgow|edinburgh'],
  ['US', 'usa|united states|united states of america|new york|nyc|california|texas|florida|chicago|los angeles|san francisco|houston|seattle|boston'],
  ['CA', 'canada|canadian|ottawa|toronto|montreal|vancouver|calgary'],
  ['AU', 'australia|australian|canberra|sydney|melbourne|brisbane'],
  ['NZ', 'new zealand|wellington|auckland|christchurch'],
  ['IE', 'ireland|irish|dublin|galway|limerick'],
  ['SG', 'singapore|singaporean'],
  ['ZA', 'south africa|south african|pretoria|johannesburg|cape town|durban'],
  ['DE', 'germany|deutschland|berlin|hamburg|munich|cologne|frankfurt'],
  ['FR', 'france|paris|marseille|lyon'],
  ['ES', 'spain|madrid|barcelona|valencia|seville'],
  ['IT', 'italy|rome|milan|naples|turin'],
  ['NL', 'netherlands|holland|amsterdam|rotterdam|the hague|utrecht'],
  ['BR', 'brazil|brazilian|brasilia|sao paulo|rio de janeiro'],
  ['MX', 'mexico|mexican|mexico city|guadalajara|monterrey'],
  // markets the product cannot measure (not in the COUNTRIES table): a keyword about them is flagged, and their rankings cannot be tracked
  ['QA', 'qatar|qatari|doha'], ['OM', 'oman|omani|muscat'], ['BH', 'bahrain|bahraini|manama'], ['KW', 'kuwait|kuwaiti'],
  ['EG', 'egypt|egyptian|cairo|alexandria'], ['JO', 'jordan|amman'], ['LB', 'lebanon|beirut'], ['TR', 'turkiye|istanbul|ankara'],
  ['CN', 'china|beijing|shanghai|shenzhen'], ['JP', 'japan|tokyo|osaka'], ['MY', 'malaysia|kuala lumpur'], ['ID', 'indonesia|jakarta'],
  ['PH', 'philippines|manila'], ['NG', 'nigeria|lagos|abuja'], ['KE', 'kenya|nairobi'], ['BD', 'bangladesh|dhaka'], ['LK', 'sri lanka|colombo'],
  ['NP', 'nepal|kathmandu'], ['AF', 'afghanistan|kabul'],
  // regions: the set of their countries ("gcc" is fine for a UAE website, not for a Pakistan one)
  ['AE SA QA OM BH KW', 'gcc|gcc countries|gulf|gulf countries|gulf region|arabian gulf|persian gulf|khaleej'],
  ['AE SA QA OM BH KW EG JO LB', 'middle east|mena|arab world|arab countries'],
  ['DE FR ES IT NL IE GB', 'europe|european|eu|european union'],
  ['US CA', 'north america'], ['BR MX', 'latin america|latam'], ['IN PK BD LK NP', 'south asia']];
const FIT_PLACES = FIT_PLACES_SRC.flatMap(([iso, ws]) => ws.split('|').map(w => ({ word: w, iso: iso.split(' '), region: iso.split(' ').length > 2 || iso === 'US CA' || iso === 'BR MX' })))
  .sort((a, b) => b.word.split(' ').length - a.word.split(' ').length || b.word.length - a.word.length);
// a one-word place is neutral for the topic rules, like the places FIT_GEO already held ("ai automation lahore" is about automation)
for (const p of FIT_PLACES) if (p.word.indexOf(' ') < 0) FIT_GEO.add(p.word);
// the comparable form of a text: Arabic read through the glossary, NFKC, lower case, dots dropped (u.a.e -> uae), every other mark a space
const fitPlaceText = (s) => { const raw = String(s || ''); const AR = fitArabic(raw);
  return ' ' + fitLow((AR.read ? AR.text + ' ' : '') + raw).replace(/\./g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '; };
// every place a text names, longest phrase first (each word read once): [{ word, iso: [..], region }], in the order found
const fitPlaces = (s) => { let t = fitPlaceText(s); const out = [];
  for (const p of FIT_PLACES) { const k = ' ' + p.word + ' '; let i = t.indexOf(k);
    while (i >= 0) { out.push({ word: p.word, iso: p.iso.slice(), region: p.region, at: i }); t = t.slice(0, i) + ' | ' + t.slice(i + k.length - 1); i = t.indexOf(k); } }
  return out.sort((a, b) => a.at - b.at).map(({ word, iso, region }) => ({ word, iso, region })); };
// the keyword without the given place words (and the "in" / "for" left dangling): "ai automation solutions gcc" -> "ai automation solutions"
const FIT_PLACE_GLUE = /^(in|for|across|at|of|the|and|near|from|within|around|throughout|to)$/;
const fitDropPlaces = (keyword, words) => { if (FIT_AR.test(String(keyword || ''))) return '';
  let t = fitPlaceText(keyword); for (const w of (words || [])) t = t.split(' ' + w + ' ').join(' | ');
  const parts = t.split('|').map(x => x.trim().split(' ').filter(Boolean));
  for (const p of parts) { while (p.length && FIT_PLACE_GLUE.test(p[p.length - 1])) p.pop(); while (p.length && FIT_PLACE_GLUE.test(p[0])) p.shift(); }
  return parts.map(p => p.join(' ')).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(); };
// does a text point to the market `iso`? ok = it names no place, or at least one place that includes the market
//   { ok, iso, places, inside: [words], outside: [words], without: the text with the outside words dropped ('' when it cannot be said) }
const fitMarket = (s, iso) => { const m = String(iso || '').toUpperCase(); const places = fitPlaces(s);
  const inside = places.filter(p => p.iso.includes(m)).map(p => p.word), outside = places.filter(p => !p.iso.includes(m)).map(p => p.word);
  const ok = !m || !places.length || inside.length > 0;
  return { ok, iso: m, places, inside, outside, without: ok ? String(s || '').trim() : fitDropPlaces(s, outside) }; };
// ---- KW-GATE: what the client DECLARED it sells, widened by a small category tree, and the products of OTHER vendors ----
// A category search of what the client sells is in topic ("erp software uae" for a Business Central partner, "peppol uae" for an e-invoicing
// firm, "vat registration uae" next to e-invoicing compliance, "it company dubai" for an IT firm). A family is declared only by the client's
// own words (ctx.services / ctx.protect: services, business line, chosen keywords), never by a crawl or the research pool. `anchors` are product
// categories that count as matched words of the keyword; `words` join the topic words; `wide` are two-letter categories ("ai", "it") that
// count only with a word naming a seller ("best ai companies uae", "ai firm dubai"), so "ai online", "ai uae" and "best ai apps" stay too broad.
const FIT_FAMILIES = [
  // N1: `cat` = a product family; a service the client declared in it (Business Central, Dynamics 365 Finance, F&O; Dynamics 365 Sales; any
  // e-invoicing service) makes the family's category word one of the client's own (fitServiceAnchors), so "erp consultants" and "finance erp
  // system" are the work of a Business Central partner. `subj` = the names of the standard itself (not a vendor): a keyword about PINT-AE is
  // an e-invoicing firm's subject whatever else it asks ("pint-ae xml format mandatory fields").
  { re: /\b(erp|erps|enterprise resource planning|business central|dynamics 365 (finance|f ?& ?o|supply chain)|finance and operations|netsuite|sap|odoo|acumatica|epicor|sage (x3|intacct|200)|oracle (fusion|cloud erp|epm|erp))\b/, anchors: ['erp', 'erps'], words: ['erp'], cat: true },
  { re: /\b(e ?-?invoic\w*|einvoic\w*|electronic invoic\w*|peppol|fatoora)\b/, anchors: ['invoicing', 'invoice', 'invoices', 'einvoicing'], words: ['peppol', 'pint', 'fatoora', 'invoicing', 'einvoicing'], svc: ['vat'], cat: true, subj: ['peppol', 'pint', 'fatoora'] },
  { re: /\b(crm|dynamics 365 (sales|customer service|marketing)|customer engagement|salesforce|hubspot)\b/, anchors: ['crm'], words: ['crm'], cat: true },
  { re: /\b(vat|value added tax|tax (registration|consultan\w*|advis\w*|filing|compliance))\b/, anchors: ['vat'], words: [] },
  { re: /\b(ai|artificial intelligence|machine learning|copilot|genai|generative ai)\b/, anchors: [], words: [], wide: ['ai'] },   // no extra topic words: "generative ai" and "ai agent" stay as wide as "ai" (R13)
  { re: /\b(it (services|support|solutions|consulting|company|outsourcing|infrastructure)|managed it|information technology)\b/, anchors: [], words: [], wide: ['it'] }];
const FIT_TAX_SERVICE = /\b(registration|register|registering|deregistration|filing|returns?|compliance|compliant|consultants?|consultancy|consulting|advisors?|advisory|agents?|services?|refunds?|audit|auditing)\b/;
const FIT_SELLER = /\b(company|companies|firm|firms|agency|agencies|provider|providers|consultants?|consultancy|consultancies|consulting|services|service|partners?|vendors?|specialists?|experts?|solutions|integrators?)\b/;
const FIT_REAL_GEO = (t) => FIT_GEO.has(t) && t !== 'online' && t !== 'portal';
// the declared side, once per context: { text, toks: Set, anchors: Set, words: Set (stemmed), wide: Set }
const fitDeclared = (ctx) => {
  const o = ctx || {};
  const src = [...(Array.isArray(o.services) ? o.services : [o.services]), ...(o.protect || []), ...(o.brand_names || [])].filter(Boolean).map(x => fitLow(x)).join(' | ');
  const d = { text: src, toks: new Set(src.split(FIT_SPLIT_WORDS).filter(Boolean)), anchors: new Set(), words: new Set(), wide: new Set() };
  d.svc = new Set();
  for (const f of FIT_FAMILIES) if (f.re.test(src)) { f.anchors.forEach(a => d.anchors.add(a)); f.words.forEach(w => d.words.add(fitStem(w))); (f.wide || []).forEach(w => d.wide.add(w)); (f.svc || []).forEach(w => d.svc.add(w)); }
  // a product category the client named in a service ("CRM implementation", "Payroll outsourcing") is an anchor too (F-REH's rule, for every caller)
  for (const t of d.toks) if (FIT_SERVICE_CATS_K.has(t)) d.anchors.add(t);
  // what makes a vendor the client's own: everything the client told us, the topics included (some callers pass services only as topics)
  const topicsTxt = (Array.isArray(o.topics) ? o.topics : [o.topics]).filter(Boolean).map(x => fitLow(x)).join(' | ');
  d.vtext = src + ' | ' + topicsTxt; d.vtoks = new Set(d.vtext.split(FIT_SPLIT_WORDS).filter(Boolean));
  return d;
};
const FIT_SERVICE_CATS_K = new Set(['erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll']);
// Another company's PRODUCT or firm. Refused as 'other brand' unless the client declared it (its services, business line, chosen keywords or
// domain name it), or the keyword compares it ("dynamics 365 vs sap business one"). A partner word does not make SAP the client's: "sap
// implementation dubai" is a page for SAP's partners, not for a Dynamics 365 partner.
const FIT_VENDORS = [['SAP', ['sap', 's4hana']], ['Oracle NetSuite', ['netsuite'], ['oracle']], ['Oracle', ['oracle'], ['netsuite']], ['Odoo', ['odoo']], ['Sage', ['sage']], ['Acumatica', ['acumatica']],
  ['Epicor', ['epicor']], ['Infor', ['infor']], ['Syspro', ['syspro']], ['QuickBooks', ['quickbooks']], ['Xero', ['xero']], ['Tally', ['tally']], ['Zoho', ['zoho']], ['FreshBooks', ['freshbooks']],
  ['Microsoft Dynamics 365', ['dynamics', 'navision', 'axapta'], ['microsoft', 'business central']], ['Business Central', ['business central'], ['dynamics', 'microsoft']], ['Microsoft Copilot', ['copilot'], ['microsoft']],
  ['Salesforce', ['salesforce']], ['HubSpot', ['hubspot']], ['Pipedrive', ['pipedrive']], ['Freshworks', ['freshworks', 'freshsales']], ['Zendesk', ['zendesk']], ['ServiceNow', ['servicenow']], ['Workday', ['workday']],
  ['Storecove', ['storecove']], ['Pagero', ['pagero']], ['Avalara', ['avalara']], ['Sovos', ['sovos']], ['ClearTax', ['cleartax']], ['Edicom', ['edicom']], ['Tungsten', ['tungsten']], ['Basware', ['basware']],
  ['Comarch', ['comarch']], ['Banqup', ['banqup']], ['Unifiedpost', ['unifiedpost']], ['Tradeshift', ['tradeshift']], ['Coupa', ['coupa']],
  ['Capgemini', ['capgemini']], ['Deloitte', ['deloitte']], ['Accenture', ['accenture']], ['KPMG', ['kpmg']], ['PwC', ['pwc']], ['McKinsey', ['mckinsey']], ['IBM', ['ibm']], ['Infosys', ['infosys']],
  ['TCS', ['tcs']], ['Wipro', ['wipro']], ['Cognizant', ['cognizant']],
  ['OpenAI', ['openai', 'chatgpt']], ['Google Gemini', ['gemini']], ['Perplexity', ['perplexity']], ['Meta', ['meta']], ['Anthropic', ['anthropic', 'claude']], ['DeepSeek', ['deepseek']], ['Mistral', ['mistral']],
  ['Midjourney', ['midjourney']], ['Jasper', ['jasper']]];
// the first vendor the keyword names that the client did not declare: { name, word } or null
const fitVendor = (toks, decl, ownLabels) => {
  const line = ' ' + toks.join(' ') + ' ';
  const said = (w) => w.indexOf(' ') > 0 ? line.includes(' ' + w + ' ') : toks.includes(w);
  const declared = (w) => w.indexOf(' ') > 0 ? (' ' + String(decl.vtext || decl.text).replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ').includes(' ' + w + ' ') : ((decl.vtoks || decl.toks).has(w) || (ownLabels || []).includes(w));
  for (const [name, words, also] of FIT_VENDORS) {
    const w = words.find(said); if (!w) continue;
    if ([...words, ...(also || [])].some(declared)) continue;
    return { name, word: w };
  }
  return null;
};
const fitSerpDomains = (res) => { try { return ((((res || {}).tasks || [])[0] || {}).result || [])[0].items.filter(x => x && x.type === 'organic').sort((a, b) => (a.rank_group || 99) - (b.rank_group || 99)).map(x => fitHost(x.domain || String(x.url || '').replace(/^https?:\/\//, '').split('/')[0])).filter(Boolean); } catch (e) { return []; } };
// ---- R13 (2026-10-13, re-rating §3.11): TOPIC DISTANCE, the same 25% bar the outreach gate uses (OK.OFF_TOPIC in _outreach_kit.js) ----
// The full report's §4a offered "ai" (165,000/mo), "character ai" (110,000), "google ai", "humanize ai", "meta ai", "blackbox ai",
// "mh enterprises uae" and "microsoft ai", and the gap kept "mofa attestation dubai" and "how to check emirates id status with passport
// number", under a High finding telling the owner to build pages for them: the gate only ever refused classes somebody had listed
// (navigational, a declared competitor, a results-page label), so a brand or a subject nobody listed walked straight through. fitTopic()
// measures what share of a keyword's OWN distinctive words the site's topics carry. Place names and generic category words are neutral —
// they count for neither side, so "best erp software dubai" is judged on "erp" — and a keyword left with nothing but generic or place
// words ("ai", "google ai", "microsoft ai") is too broad for any page of this site to win.
const FIT_TOPIC_BAR = 0.25;
// B-3: category words too wide to stand for what a site sells on their own: "dubai business tax" and "uae businesses" were judged "a category you
// sell (business) in your market" because the site's services name "Dynamics 365 Business Central". They never count for a head term.
const FIT_WIDE = new Set(['business', 'businesses', 'company', 'companies', 'firms', 'finance', 'financial', 'tax', 'data', 'digital', 'online', 'web', 'technology', 'technologies', 'tech',
  'solutions', 'solution', 'services', 'service', 'systems', 'system', 'global', 'group', 'national', 'international', 'best', 'top', 'free', 'news', 'jobs', 'careers', 'smart', 'consulting',
  'consultants', 'consultancy', 'partners', 'partner', 'network', 'info', 'guide', 'guides', 'blog', 'list', 'directory', 'review', 'reviews', 'compare', 'comparison', 'pro', 'plus', 'one', 'first',
  'get', 'go', 'easy', 'home', 'world', 'city', 'market', 'media', 'shop', 'store', 'gulf', 'arab', 'arabia', 'emirates', 'google', 'microsoft', 'amazon', 'apple']);
const fitStem = (w) => w.length > 5 ? w.replace(/(ingly|ings|ing|ments|ment|ations|ation|ions|ion|ies|ers|er|ed|es|s|e)$/, '') : w;   // the outreach kit's stem: invoice / invoices / invoicing -> invoic
// E-GATE (2026-10-21, pre-launch run D4): the topic words drop every word of two letters (below), so "ai" is never one of them, and a client
// whose first declared service is "AI consulting" was told "ai consulting services uae", "ai consulting dubai" and "best ai consulting firms
// dubai" were "too broad" (only category or place words, none of them the site's). Making "ai" a topic word on its own is not the fix: it is a
// category word (R13), and with it every "ai" + category or place search of an AI-selling site passed ("ai online", "ai in cloud", "best ai
// apps", harness S103). The short word counts through the client's own phrase instead (fitCarriedName below): a keyword made only of category
// and place words that carries the WHOLE of a short topic phrase (a service the client named, a keyword they chose: "AI consulting", "Power
// BI", "HR software") names that service. Two-letter words count there because fitTokens keeps them.
const fitTopicWords = (topics) => new Set(fitSyn(Array.isArray(topics) ? topics.filter(Boolean).join(' ') : String(topics || ''))
  .split(FIT_SPLIT_WORDS).filter(t => t.length > 2 && !FIT_STOP.has(t) && !FIT_GEO.has(t)).map(fitStem));
// E-GATE (D4): words a buyer adds to any service search ("ai consulting cost uae", "best ai consulting firm dubai"). They say how the person
// buys, not what they buy, so they are neutral like a place: "ai consulting cost uae" was refused as off topic on the word "cost" alone.
const FIT_BUYER = new Set(['cost', 'costs', 'price', 'prices', 'pricing', 'fee', 'fees', 'quote', 'quotes', 'cheap', 'cheapest', 'affordable', 'firm', 'near', 'nearby']);
const fitAnd = (a) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// the short topic phrase (2 to 6 words, never prose) whose every word the keyword carries ("consultants" carries "consulting": the same stem rule as fitTopic)
const fitCarriedName = (toks, topics) => { const ks = toks.filter(t => !FIT_GEO.has(t)).map(fitStem);
  const hit = (x) => { const s = fitStem(x); return ks.some(k => k === s || (k.length >= 5 && s.length >= 5 && (k.indexOf(s) === 0 || s.indexOf(k) === 0))); };
  for (const t of (Array.isArray(topics) ? topics : [topics])) { const raw0 = String(t || '').replace(/\s+/g, ' ').trim(); if (!raw0) continue; const raw = fitSyn(raw0);
    const w = fitTokens(raw).filter(x => !FIT_GEO.has(x) && !/^\d+$/.test(x));
    if (w.length < 2 || w.length > 6) continue;
    if (w.every(hit)) return raw0; }
  return ''; };
// B-3: the topics as PHRASES (one service name, one configured keyword, one description), so a common word can be judged against the name
// it came from. `dist` = the phrase's own distinctive words (stemmed); prose (more than 6 of them) never vouches for a common word.
const fitTopicPhrases = (topics) => (Array.isArray(topics) ? topics.filter(Boolean).map(String) : [String(topics || '')])
  .map(t => { const w = fitSyn(t).split(FIT_SPLIT_WORDS).filter(x => x.length > 2 && !FIT_STOP.has(x) && !FIT_GEO.has(x) && !/^\d+$/.test(x));
    return { dist: [...new Set(w.filter(x => !FIT_GENERIC.has(x)).map(fitStem))], words: [...new Set(w.map(fitStem))] }; })
  .filter(p => p.dist.length).map(p => ({ ...p, prose: p.dist.length > 6 }));
function fitTopic(keyword, topics, ctx) {
  const o = ctx || {};
  const bar = typeof o.topic_bar === 'number' ? o.topic_bar : FIT_TOPIC_BAR;
  const label = String(o.topic_label || 'what this website sells');
  const T = fitTopicWords(topics);
  const PH = fitTopicPhrases(topics);
  // With little on file the measure would refuse good keywords, so under topic_min_words (12) distinctive words it judges nothing: a site
  // whose services and description are a single line gets no topic refusals at all ("no evidence, no refusal").
  if (T.size < (typeof o.topic_min_words === 'number' ? o.topic_min_words : 12)) return { ok: true, reason: '', detail: T.size ? 'too few topic words on file (' + T.size + ') to judge topic distance' : 'no topics on file, so topic distance was not judged', share: null };
  // KW-GATE (2026-10-21): an Arabic keyword is judged on its English reading; a "number 1" claim says nothing about the subject
  const AR = fitArabic(keyword);
  const toks = fitTokens(fitSyn(AR.text).replace(/(^|\s)(no\.? ?1|number (one|1)|#1)(?=\s|$)/gi, ' '));
  const decl = o._decl || fitDeclared(o);
  for (const w of decl.words) T.add(w);
  const unread = new Set(AR.unread);
  let own = toks.filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !FIT_BUYER.has(t) && !/^[\d.]+$/.test(t));   // F-KW: a year or a number ("2026", "3.0") is neutral, like a place; E-GATE: so is a buyer's word (cost, firm)
  // KW-GATE: a product category the client declared (erp for a Business Central partner, vat and invoicing next to e-invoicing) is a matched word of the keyword
  // a neighbouring tax word ("vat" next to e-invoicing compliance) counts only when the keyword asks for a service done for the buyer:
  // "vat registration uae" is the client's work, "uae vat", "vat tax uae" and "online vat calculator" are not
  const svcAsk = FIT_TAX_SERVICE.test(' ' + toks.join(' ') + ' ');
  const anchors = [...new Set(toks.filter(t => decl.anchors.has(t) || (svcAsk && (decl.svc || new Set()).has(t))))];
  const known = [...T];
  const stemHit = (s, x) => x === s || (x.length >= 5 && s.length >= 5 && (s.indexOf(x) === 0 || x.indexOf(s) === 0));
  const matches = (t) => { const s = fitStem(t); return T.has(s) || known.some(x => stemHit(s, x)); };
  // B-3: a common word (FIT_COMMON) is on topic only through a service NAME the keyword carries whole, or two words of (prose never vouches)
  // ("business central partner uae" carries two words of "Dynamics 365 Business Central"; "intelligent software solutions" one of "Intelligent Document Processing")
  const ownStems = toks.filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !FIT_BUYER.has(t) && !/^\d+$/.test(t)).map(fitStem);
  const allStems = toks.filter(t => t.length > 2 && !FIT_GEO.has(t)).map(fitStem);
  const viaName = (t) => { const s = fitStem(t); return PH.some(ph => !ph.prose && ph.dist.some(x => stemHit(s, x))
    && (ph.dist.every(x => ownStems.some(k => stemHit(k, x))) || ph.words.filter(x => allStems.some(k => stemHit(k, x))).length >= 2)); };
  const matchOwn = (t) => FIT_COMMON.has(t) ? viaName(t) : matches(t);
  // a keyword made only of category and place words is a head term: it is on topic when at least two of those categories are the site's own
  // ("erp software uae", "best erp software dubai"), and too broad when only one is and there is no market in it either ("ai", "google ai")
  // an Arabic word the glossary cannot read is neither evidence nor a refusal once another word of the keyword matched
  if (unread.size && own.some(t => !unread.has(t) && matchOwn(t))) own = own.filter(t => !unread.has(t));
  if (!own.length) {
    const cats = [...new Set(toks.filter(t => (FIT_GENERIC.has(t) && !FIT_WIDE.has(t) && matches(t)) || decl.anchors.has(t)))];   // B-3: a wide word never stands for a category
    // MKT (2026-10-27): with the website's market given, only a place IN that market is "your market" ("erp software gcc" for a Pakistan site is not)
    const hasPlace = o.market ? fitMarket(keyword, o.market).inside.length > 0 : toks.some(FIT_REAL_GEO);
    if (cats.length >= 2 || (cats.length >= 1 && hasPlace)) return { ok: true, reason: '', detail: 'a category you sell (' + cats.join(', ') + ')' + (hasPlace ? ' in your market' : ''), share: 1 };
    // KW-GATE (review 13): "it company dubai" for an IT firm, "best ai companies uae" for an AI consultancy: a two-letter category the client
    // declared, with a word naming a seller. "ai", "ai uae", "ai online", "best ai apps" carry no seller and stay too broad.
    const wide = toks.filter(t => decl.wide.has(t));
    if (wide.length && FIT_SELLER.test(' ' + toks.join(' ') + ' ')) return { ok: true, reason: '', detail: 'a search for a provider of ' + wide[0].toUpperCase() + ', a category you sell', share: 1 };
    const carried = fitCarriedName(toks, topics);
    if (carried) return { ok: true, reason: '', detail: 'it names "' + carried + '", part of ' + label, share: 1 };
    // E-GATE (D4): the sentence names the words, not the keyword again (it read "... and the keywords you chose ("<the keyword itself>")")
    return { ok: false, reason: 'too broad', detail: (toks.length === 1 ? 'its one word, "' + toks[0] + '", is a category or a place' : 'it has only category or place words, ' + fitAnd(toks.map(t => '"' + t + '"'))) + ', so nothing in it points to ' + label, share: cats.length ? 0.5 : 0 };
  }
  const hits = own.filter(matchOwn);
  const share = Math.round(100 * (hits.length + anchors.length) / (own.length + anchors.length)) / 100;
  const readAs = AR.read ? ' (read as "' + AR.text + '")' : '';
  if (share < bar) return { ok: false, reason: 'off topic', detail: Math.round(share * 100) + '% of its own words match ' + label + ' (' + Math.round(bar * 100) + '% is the bar): '
    + own.filter(t => hits.indexOf(t) < 0).slice(0, 4).join(', ') + readAs + '. Add it to your services if you do sell it.', share };
  return { ok: true, reason: '', detail: Math.round(share * 100) + '% of its own words match ' + label + (anchors.length ? ' ("' + anchors.join('", "') + '" is a category you listed)' : ''), share };
}
// ---- F-KW (2026-10-20, findings 1 and 2): POSITIVE topic evidence, for the decisions that write on their own ----
// fitTopic answers "may we refuse it?" and, with fewer than 12 topic words on file, refuses nothing ("no evidence, no refusal"). That is the
// right rule for a refusal and the wrong one for writing a page on our own: a site that lists two services passed every keyword. fitEvidence
// answers "is there evidence it is the client's subject?": `in` = at least the topic bar of the keyword's own words is in the topics given (any
// number of topic words); `out` = with 12+ topic words on file the keyword misses the bar (a refusal); `unknown` = too little on file to say,
// which a caller must treat as NOT in topic (a suggestion at most) and say so in plain words.
// F-REH (2026-10-20, real-credit rehearsal): a DECLARED service's product-category word is positive evidence. "crm service provider uae" for a
// client who listed "CRM implementation" came back "not enough information": `crm` is a category word (FIT_GENERIC), which the share rule
// treats as neutral, so the keyword was judged on "provider" alone. When the client named the category in a service (ctx.services = the
// services they DECLARED, never the crawl's guesses), that word counts as one of the keyword's own words AND as a hit, at any number of topic
// words on file. Only product categories qualify: `ai`, `software`, `cloud` and the wide words never do ("character ai" stays off topic for an
// "AI consulting" site); a FIT_COMMON word ("sales", "central") still needs the whole service name, as in fitTopic.
const FIT_SERVICE_CATS = new Set(['erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll']);
// the declared product families (FIT_FAMILIES `cat`) of these services, read on the services alone (never the crawl)
const fitServiceFamilies = (services) => { const txt = (Array.isArray(services) ? services : [services]).filter(Boolean).map(x => fitSyn(x)).join(' | ');
  return txt ? FIT_FAMILIES.filter(f => f.cat && f.re.test(txt)) : []; };
const fitServiceAnchors = (keyword, services) => {
  const svc = new Set((Array.isArray(services) ? services : [services]).filter(Boolean).flatMap(x => fitTokens(fitSyn(x))).filter(t => FIT_SERVICE_CATS.has(t)).map(fitStem));
  for (const f of fitServiceFamilies(services)) f.anchors.forEach(a => svc.add(fitStem(a)));   // N1: Business Central / D365 Finance -> erp, D365 Sales -> crm
  if (!svc.size) return [];
  return [...new Set(fitTokens(fitSyn(keyword)).filter(t => FIT_SERVICE_CATS.has(t) && svc.has(fitStem(t))))];
};
function fitEvidence(keyword, topics, ctx) {
  const o = ctx || {};
  const T = fitTopicWords(topics);
  const anchors = fitServiceAnchors(keyword, o.services || []);
  // KW-GATE: judged on the topics alone here (no declared-category anchors), so a keyword that passes only through a declared category says so (basis below)
  const t = T.size ? fitTopic(keyword, topics, { ...o, topic_min_words: 1, _decl: { ...fitDeclared(o), anchors: new Set(), svc: new Set() } }) : { ok: false, share: null, detail: '' };
  if (t.ok && t.share != null) return { verdict: 'in', share: t.share, words: T.size, detail: t.detail, basis: 'topics' };
  // N1: the name of a standard the client works in (PINT-AE, Peppol, FATOORA for an e-invoicing service) makes the search the client's subject
  const subjToks = fitTokens(fitSyn(keyword));
  for (const f of fitServiceFamilies(o.services || [])) { const w = (f.subj || []).find(x => subjToks.includes(x));
    if (w) return { verdict: 'in', share: t.share == null ? null : t.share, words: T.size, basis: 'declared service', anchors: [w],
      detail: '"' + w + '" is part of a service you listed (' + (o.services || []).find(s => f.re.test(fitSyn(s))) + ')' }; }
  if (anchors.length) {
    // the share again, with the declared category word counted as the keyword's own and as matched
    const toks = fitTokens(fitSyn(keyword));
    const own = toks.filter(x => x.length > 2 && !FIT_GEO.has(x) && !FIT_GENERIC.has(x) && !FIT_BUYER.has(x) && !/^\d+$/.test(x));
    const PH = fitTopicPhrases(topics), known = [...T];
    const stemHit = (s, x) => x === s || (x.length >= 5 && s.length >= 5 && (s.indexOf(x) === 0 || x.indexOf(s) === 0));
    const ownStems = own.map(fitStem), allStems = toks.filter(x => x.length > 2 && !FIT_GEO.has(x)).map(fitStem);
    const viaName = (w) => { const s = fitStem(w); return PH.some(ph => !ph.prose && ph.dist.some(x => stemHit(s, x)) && (ph.dist.every(x => ownStems.some(k => stemHit(k, x))) || ph.words.filter(x => allStems.some(k => stemHit(k, x))).length >= 2)); };
    const hit = (w) => FIT_COMMON.has(w) ? viaName(w) : (T.has(fitStem(w)) || known.some(x => stemHit(fitStem(w), x)));
    const hits = own.filter(hit).length + anchors.length, all = own.length + anchors.length;
    const share = Math.round(100 * hits / all) / 100;
    const bar = typeof o.topic_bar === 'number' ? o.topic_bar : FIT_TOPIC_BAR;
    // N1: a category reached through a product the client listed is named with that product ("erp" for Dynamics 365 Business Central)
    const said = new Set((o.services || []).flatMap(x => fitTokens(fitSyn(x))).map(fitStem));
    const via = anchors.every(a => said.has(fitStem(a))) ? '' : ((o.services || []).find(s => fitServiceFamilies([s]).some(f => f.anchors.some(a => anchors.includes(a)))) || '');
    if (share >= bar) return { verdict: 'in', share, words: T.size, basis: 'declared service', anchors,
      detail: '"' + anchors.join('", "') + '" ' + (via ? 'is the category of ' + via + ', one of the services you listed' : 'is one of the services you listed') + (own.length ? ' (' + Math.round(share * 100) + '% of its own words match)' : '') };
  }
  if (!T.size) return { verdict: 'unknown', share: null, words: 0, detail: 'nothing is on file yet about what this website sells or which keywords you chose' };
  if (T.size >= 12) return { verdict: 'out', share: t.share == null ? null : t.share, words: T.size, detail: t.detail };
  return { verdict: 'unknown', share: t.share == null ? null : t.share, words: T.size, detail: 'too little is on file about what this website sells to tell whether this keyword is part of it' };
}
// ---- E-GATE (2026-10-21, pre-launch run RV-11): a search made by people looking for WORK or TRAINING, read from its results page ----
// The job-search rule (4b) reads the keyword's own words only, so it refused "ai consultant jobs" and "ai consultant salary" and let "ai
// consultant" through: research labelled it commercial, "buyers comparing providers", Easy, and it became the client's ladder head, while its
// results page was ae.indeed.com, usaii.org (a certification course) and upwork, and the questions people also ask were "What is AI
// consulting's salary?" and "How do I become an AI consultant?". fitCareer reads three kinds of evidence a caller may have:
//   pages   - the top results ({ domain, url, title } or domains): job boards, salary sites and course / certification sites, or a page whose
//             address or title is a job listing or a course;
//   paa     - the "people also ask" questions: pay, jobs, careers, becoming one, courses, certification;
//   related - the research pool: of the searches that contain all of this keyword's own words, the share that are about jobs, pay or courses.
// Points: 3+ such pages 1.5, 2 pages 1, 1 page 0.5; 2+ questions 1, one 0.5; related 40%+ of 4+ variants 1. A career search needs 1.5, so
// one kind of evidence alone is never enough unless the results page itself is mostly job and course pages. A keyword with a product or
// buyer word ("ai consulting services uae", "hire an ai consultant", "recruitment software") is never one. A site whose own short topics
// (a service name, a chosen keyword; never prose) are recruitment keeps its job searches, one that sells training keeps its course searches.
const FIT_JOB_HOSTS = /(^|\.)(naukrigulf|naukri|indeed|glassdoor|bayt|monster|monstergulf|foundit|gulftalent|ziprecruiter|jooble|careerjet|simplyhired|wellfound|laimoon|drjobpro|jobsdb|jobstreet|seek|reed|totaljobs|careerbuilder|dice|payscale|salary|salaryexplorer|ambitionbox|talent|adzuna|jobrapido|levels)\.[a-z.]+$/;
const FIT_COURSE_HOSTS = /(^|\.)(coursera|udemy|edx|simplilearn|udacity|usaii|iabac|greatlearning|mygreatlearning|upgrad|datacamp|skillshare|futurelearn|pluralsight|classcentral|emeritus|edureka|intellipaat|knowledgehut|careerfoundry|springboard|codecademy|alison)\.[a-z.]+$/;
const FIT_JOB_PATH = /\/(jobs?|careers?|vacanc[a-z]*|salar[a-z]*)(\/|$|-|\?)/i, FIT_COURSE_PATH = /\/(courses?|certifications?|learning)(\/|$|-|\?)/i;
const FIT_JOB_TITLE = /\b(jobs?|vacanc(y|ies)|hiring now|salar(y|ies))\b/i, FIT_COURSE_TITLE = /\b(courses?|certification|certificate program(me)?|program fee|bootcamp|diploma|degree)\b/i;
const FIT_JOB_Q = /\b(salary|salaries|earn|earns|earning|become|becoming|jobs?|careers?|qualifications?)\b/i, FIT_COURSE_Q = /\b(courses?|certifications?|degree|study)\b/i;
const FIT_JOB_KW = /\b(jobs?|careers?|vacanc(y|ies)|salary|salaries|internships?|cv|resume|become|becoming)\b/, FIT_COURSE_KW = /\b(courses?|certifications?|degree|diploma)\b/;
const FIT_BUYER_KW = /\b(services?|company|companies|firms?|agency|agencies|provider|providers|vendor|vendors|partners?|hire|cost|costs|price|prices|pricing|quote|quotes|outsourc\w*)\b/;
// KW-GATE (review 8): what a recruitment or a training business calls what it sells. Read from the client's own short topics (service names,
// chosen keywords; never prose), so "Manpower supply", "Executive search", "Employment agency" keep job searches and "Power BI workshops",
// "Corporate learning programs", "Excel bootcamps" keep course searches. One definition for rule 4b and for fitCareer.
const FIT_SELLS_JOBS = /\b(recruit\w*|staffing|staff augmentation|hiring|headhunt\w*|talent (acquisition|search|solutions)|manpower|employment (agenc\w*|services?)|placements?|executive search|job (board|portal)s?|careers? (services?|coaching))\b/;
const FIT_SELLS_COURSES = /\b(train\w*|courses?|educat\w*|academ\w*|tutor\w*|learning|e-?learning|workshops?|bootcamps?|class(es)?|institutes?|institution|certification (training|courses?|programs?|preparation))\b/;
const fitSells = (topics) => { const short = (Array.isArray(topics) ? topics : [topics]).filter(t => t && fitTokens(t).length <= 6).map(fitLow).join(' | ');
  return { jobs: FIT_SELLS_JOBS.test(short), courses: FIT_SELLS_COURSES.test(short) }; };
// KW-GATE (review 6): a word the keyword itself carries is not evidence about the results page ("certification" in "iso 27001 certification
// dubai" is in every buyer's title too). The title / question is read without the keyword's own words.
const fitWithout = (text, toks) => { let t = ' ' + fitLow(text) + ' '; for (const w of toks) t = t.split(new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g')).join(' '); return t; };
function fitCareer(keyword, o) {
  o = o || {};
  const kw = fitLow(fitArabic(keyword).text).replace(/\s+/g, ' ').trim();
  const none = (why) => ({ career: false, points: 0, signals: [], detail: '', why });
  if (!kw) return none('no keyword');
  if (FIT_PRODUCT.test(' ' + kw + ' ') || FIT_BUYER_KW.test(' ' + kw + ' ')) return none('it carries a product or buyer word');
  const S = fitSells(o.topics);
  const sellsJobs = S.jobs, sellsCourses = S.courses;
  if (sellsJobs && sellsCourses) return none('this website sells recruitment and training');
  const kwToks = fitTokens(kw);
  const isJob = (p) => !sellsJobs && (FIT_JOB_HOSTS.test(p.domain) || FIT_JOB_PATH.test(p.path) || FIT_JOB_TITLE.test(fitWithout(p.title, kwToks)));
  const isCourse = (p) => !sellsCourses && (FIT_COURSE_HOSTS.test(p.domain) || FIT_COURSE_PATH.test(p.path) || FIT_COURSE_TITLE.test(fitWithout(p.title, kwToks)));
  const pages = (o.pages || []).map(p => typeof p === 'string' ? { domain: p, url: '', title: '' } : (p || {}))
    .map(p => ({ domain: fitHost(p.domain || p.url || ''), path: String(p.url || '').replace(/^https?:\/\/[^/]+/i, ''), title: String(p.title || '') })).filter(p => p.domain).slice(0, 10);
  const careerDom = [...new Set(pages.filter(p => isJob(p) || isCourse(p)).map(p => p.domain))];
  const qs = [...new Set((o.paa || []).map(q => String(q || '').trim()).filter(q => q && ((!sellsJobs && FIT_JOB_Q.test(fitWithout(q, kwToks))) || (!sellsCourses && FIT_COURSE_Q.test(fitWithout(q, kwToks))))))];
  const own = fitTokens(kw).filter(t => !FIT_GEO.has(t));
  const variants = [...new Set((o.related || []).map(r => fitLow(typeof r === 'string' ? r : (r || {}).keyword).replace(/\s+/g, ' ').trim()))]
    .filter(r => r && r !== kw && own.length && own.every(t => fitTokens(r).includes(t)));
  const careerVar = variants.filter(r => (!sellsJobs && FIT_JOB_KW.test(' ' + r + ' ')) || (!sellsCourses && FIT_COURSE_KW.test(' ' + r + ' ')));
  const pp = careerDom.length >= 3 ? 1.5 : careerDom.length === 2 ? 1 : careerDom.length === 1 ? 0.5 : 0;
  const qp = qs.length >= 2 ? 1 : qs.length === 1 ? 0.5 : 0;
  const rp = variants.length >= 4 && careerVar.length / variants.length >= 0.4 ? 1 : 0;
  const points = pp + qp + rp;
  const signals = [];
  if (careerDom.length) signals.push('job, salary or course pages rank for it (' + careerDom.slice(0, 4).join(', ') + ')');
  if (qs.length) signals.push('the questions people also ask are about pay, jobs or training ("' + qs[0].replace(/["\u201c\u201d]/g, '') + '")');
  if (rp) signals.push(careerVar.length + ' of the ' + variants.length + ' related searches are about jobs, pay or courses');
  if (points < 1.5) return { career: false, points, signals, detail: '', why: 'not enough evidence' };
  // KW-GATE (review 5): questions and related searches alone never make a career search: at least one job, salary or course page must rank for it
  if (!careerDom.length) return { career: false, points, signals, detail: '', why: 'no job, salary or course page ranks for it' };
  return { career: true, points, signals, why: '',
    detail: 'people searching it are mostly looking for work or training, not for a provider: ' + signals.join('; ') };
}
// ctx: { intent, own_domain, competitors: [domains, declared], serp_domains: [domains on the results page / auto-detected rivals], brands: { name: domain } (learned),
//       serp: [this keyword's own top domains, in rank order] (optional), protect: [words of the head term / seeds / services], relevance: fn (G19 hook) }
// F-10 (production review 2026-11-12, section 189): a search for one website by its ADDRESS ("zylo com", "zylo.com", "www zylo", "zylo co uk")
// is navigational whatever the search data says: people want that site, not a page of yours (the Recommendations told a client to move
// "otherbrand com" into the top 3). The same rule as the web app's addressSearchLabel (app/shared/src/search-advice.ts). "net" is left out
// ("asp net" is a subject), and so are "node.js" / "asp.net" (js and net are not a top-level domain people type here).
// Kept identical in effect to the app's addressSearchLabel after its review (2026-11-12): the whole search is a host ("zylo.com"); a name
// followed by com / net / org (org only after one word) or by "co" and a country ("zylo com pk", "zylo co uk"); "www" and one name. "info",
// "io" and "ai" as a separate word never ("vat info", "generative ai"); the label must be a distinctive name (4+ letters, the gate's own
// label rule), so "erp com", "company info", "non profit org" and "socket.io developers" are subjects, not addresses.
const FIT_CC = 'uk|ae|in|za|nz|au|pk|sa|qa|om|kw|bh|eg|jp|sg|my';
const FIT_HOST_ONLY = new RegExp('^(?:https?://)?(?:www\\.)?([a-z0-9-]+)\\.(?:com|net|org|io|ai|co|ae|sa|pk|qa|om|kw|bh|eg|in|uk|us|de|fr)(?:\\.(?:' + FIT_CC + '))?(?:/\\S*)?$');
const FIT_NAME_TAIL = new RegExp('^(\\S+(?:\\s\\S+)?)\\s(com|net|org|co)(?:\\s(' + FIT_CC + '))?$');
/** a search for one website by its address: the label typed ("zylo"), or '' (own = the site's own label, always an address of it) */
const fitAddressLabel = (query, own) => {
  let q = String(query == null ? '' : query).replace(/\s+/g, ' ').trim().toLowerCase();
  if (!q) return '';
  const www = /^www(\s|\.)/.test(q) && !/^www\.[a-z0-9-]+\.[a-z]/.test(q) ? (q = q.replace(/^www[\s.]+/, ''), true) : false;
  let label = '';
  const host = q.match(FIT_HOST_ONLY);
  if (host) label = host[1];
  else {
    const t = q.match(FIT_NAME_TAIL);
    if (t) { const words = t[1].split(' '); const tld = t[2]; if ((tld === 'co' && t[3]) || (tld !== 'co' && (tld !== 'org' || words.length === 1))) label = words.join(''); }
    else if (www && /^[a-z0-9-]+$/.test(q)) label = q;
  }
  if (!label) return '';
  if (own && own.length >= 4 && label.startsWith(own)) return label;
  return label.replace(/-/g, '').length >= 4 && fitOwnLabels(label + '.example', [], []).length ? label : '';
};
function fitGate(keyword, ctx) {
  ctx = ctx || {};
  // KW-GATE (2026-10-21): an Arabic keyword is judged on its English reading (fitArabic); the sentence says how it was read
  const AR = fitArabic(String(keyword || ''));
  const kw = AR.text.toLowerCase().replace(/\s+/g, ' ').trim();
  const res = (r) => (AR.read && r && r.ok === false && r.detail && !/read as "/.test(r.detail)) ? { ...r, detail: r.detail + ' (read as "' + AR.text + '")' } : r;
  const toks = fitTokens(kw); const squashed = toks.join('');
  if (!toks.length) return { ok: false, reason: 'empty', detail: 'no keyword' };
  const protect = [...new Set((ctx.protect || []).flatMap(p => fitTokens(p)))];
  const decl = fitDeclared(ctx);
  const has = (re) => re.test(' ' + kw + ' ');
  const contentWord = has(FIT_CONTENT), partnerWord = has(FIT_PARTNER), compareWord = has(FIT_COMPARE), portalWord = has(FIT_PORTAL);
  const topicsOn = !!(ctx.topics && (Array.isArray(ctx.topics) ? ctx.topics.length : String(ctx.topics).trim()));
  const sellsWhat = fitSells(ctx.topics || []);
  // 1. the website itself
  // F-KW (2026-10-20, finding 5): only a DISTINCTIVE label is a brand. On an exact-match domain the label is made of the very words the client
  //    sells ("erp-software.ae" -> "erpsoftware"), and "erp software uae" was refused as the site's own brand (fitOwnLabels above).
  // KW-GATE (2026-10-21): a label that is also a word of what the client declared is its TOPIC as well as its name: "peppol" for peppol.org
  //    (services "Peppol network", "Peppol access point certification") made "what is peppol", "peppol access point" and "peppol uae"
  //    navigational. Such a label is judged like any other topic word; a login, a job or a course search for it is still refused below.
  const ownLabels = fitOwnLabels(ctx.own_domain, toks, protect);
  // TR28-K L14: also across stop words
  for (const l of ownLabels) if ((toks.includes(l) || (squashed + ' ' + kw.replace(/[^\p{L}\p{N}]/gu, '')).includes(l)) && !decl.toks.has(l)) {
    if (has(FIT_JOBS) && !sellsWhat.jobs) return { ok: false, reason: 'job search', detail: 'people looking for work at this company (' + l + '), not buyers of what it sells' };
    return { ok: false, reason: 'own brand', detail: 'names the website itself (' + l + ')' };
  }
  // 1b. F-10 (section 189): a search for a website by its address (the website's own, or another one)
  { const own = fitHost(ctx.own_domain).split('.')[0]; const al = fitAddressLabel(kw, own); if (al) {
    return (own && (al === own || (own.length >= 4 && al.includes(own))))
      ? { ok: false, reason: 'own brand', detail: 'people looking for your own website by its address (' + kw + ')' }
      : { ok: false, reason: 'navigational', detail: 'people looking for one website by its address (' + kw + '), not for what you sell' }; } }
  // 2. the search data says navigational
  if (String(ctx.intent || '').toLowerCase() === 'navigational') return { ok: false, reason: 'navigational', detail: 'the search data classifies it as navigational (people look for one particular website)' };
  // 2b. MKT (2026-10-27, AUDIT M4): with the website's market given (ctx.market, ISO-2), a keyword that names only places outside it is a
  //     search of another market ("ai automation solutions gcc" for a Pakistan website). The keyword the client chose itself (ctx.protect,
  //     the whole keyword) is never refused here: the app asked them first, and they decided.
  if (ctx.market) {
    const mk = fitMarket(String(keyword || ''), ctx.market);
    const chosen = (ctx.protect || []).some(p => fitLow(p).replace(/\s+/g, ' ').trim() === fitLow(keyword).replace(/\s+/g, ' ').trim());
    if (!mk.ok && !chosen) return res({ ok: false, reason: 'other market', detail: 'a search about ' + fitAnd(mk.outside.map(w => '"' + w + '"')) + ', outside the market this website is measured in (' + mk.iso + ')' });
  }
  // 3. a public body or an identity document: "ministry of finance", "federal tax authority" (no content / buying word), "fta", "emaratax uae",
  //    "emirates id status" (the body alone, or with a portal / status word); "zatca e invoicing" and "fta vat registration" are topics and stay
  const govWord = (' ' + kw + ' ').match(FIT_GOV_WORDS);
  if (govWord && !contentWord) return { ok: false, reason: 'government', detail: 'a public body, not a topic (' + String(govWord[1] || govWord[0]).trim() + ')' };
  const govName = (' ' + kw + ' ').match(FIT_GOV_NAMES);
  if (govName) {
    const body = String(govName[1] || govName[0]).trim();
    const rest = toks.filter(t => !fitTokens(body).includes(t) && !FIT_GEO.has(t) && !/^(check|checking|card|number|no|online|status)$/.test(t));
    if (!rest.length || (portalWord && !contentWord)) return { ok: false, reason: 'government', detail: 'a public body or an identity document, not a topic (' + body + ')' };
    // R60 (2026-10-16, re-rating 2026-10-15): "mofa attestation dubai" and "how to check emirates id status with passport number" walked
    // through because one more word ("attestation", "passport") or a content word ("how to") made them look like a topic. A word that only
    // names what the public body does FOR A PERSON (attest a document, issue a passport or visa, renew a card, collect a fine, book an
    // appointment) adds no topic: the searcher still wants the body's own service, whatever "how to" is in front of it. "fta vat registration"
    // and "zatca e invoicing" keep a business topic word of their own, so they stay.
    if (rest.every(t => FIT_GOV_SERVICE.test(t))) return { ok: false, reason: 'government', detail: 'a service a public body provides to a person, not a topic for this website (' + body + ': ' + rest.join(' ') + ')' };
  }
  const serp = (ctx.serp || []).map(fitHost).filter(Boolean).slice(0, FIT_CFG.serp_top);
  // KW-GATE (review 2): a results page full of government sites says the searcher may want the public body, unless the keyword carries what
  //    the client declared it sells: "vat registration uae" for a VAT consultancy (tax.gov.ae, u.ae, mof.gov.ae, ey, pwc) is its own service
  const declaredHere = () => topicsOn && (toks.some(t => decl.anchors.has(t)) || fitTopic(AR.read ? keyword : kw, ctx.topics, { ...ctx, topic_min_words: 1, _decl: decl }).ok);
  if (serp.length >= FIT_CFG.serp_hold && serp.filter(fitGovHost).length >= FIT_CFG.serp_hold && !partnerWord && !declaredHere()) return { ok: false, reason: 'government', detail: 'the results page belongs to government sites (' + [...new Set(serp.filter(fitGovHost))].slice(0, 3).join(', ') + ')' };
  // B-3 (2026-10-17): what the site's own topics say it sells (empty when none are on file), for the two rules below
  const topicT = topicsOn ? fitTopicWords(ctx.topics) : null;
  const sells = (re) => !!topicT && [...topicT].some(w => re.test(w));
  // 3b. a document service a public body provides to a person, without the body's name ("uae document attestation"): refused unless the
  //     site's own topics say it sells that service (an attestation agency keeps it)
  const docSvc = toks.filter(t => FIT_DOC_SERVICE.test(t));
  if (docSvc.length && !sells(/^(attest|apostill|legali|notar)/)) {
    const restD = toks.filter(t => !FIT_GEO.has(t) && !FIT_DOC_SERVICE.test(t) && !FIT_GOV_SERVICE.test(t) && !FIT_GOV_NAMES.test(' ' + t + ' ')
      && !/^(online|services?|centre|center|centres|centers|near|price|prices|cost|costs|company|companies|agency|agencies|best|top|cheap|fast|same|day|requirements?|procedure|process|steps)$/.test(t));
    if (!restD.length) return { ok: false, reason: 'government', detail: 'a document service public bodies (a ministry, an embassy, a notary) provide to a person (' + docSvc.join(' ') + '), not a topic for this website' };
  }
  // 4. a login / portal / status task
  if (portalWord && !contentWord) return { ok: false, reason: 'portal', detail: 'a login, portal, status or application task: people want the owner\'s own site' };
  // 4b. a person looking for work (B-3): no product word in it, and the site's topics are not recruitment
  //     (KW-GATE review 8: manpower, employment agencies, executive search and placements are recruitment too)
  if (has(FIT_JOBS) && !has(FIT_PRODUCT) && !sellsWhat.jobs && !sells(/^(recruit|staff|hiring|job|career|headhunt|talent)/)) return res({ ok: false, reason: 'job search', detail: 'people looking for work, not buyers of what this website sells' });
  //     KW-GATE: a person looking for a course for themselves ("netsuite certification course"), unless the client sells training
  if (has(FIT_COURSE_ONLY) && !has(FIT_PRODUCT) && !has(FIT_BUYER_KW) && !sellsWhat.courses) return res({ ok: false, reason: 'job search', detail: 'people looking for a course or a certificate for themselves, not buyers of what this website sells' });
  // 4c. the same, read from the keyword's results page when the caller has it (E-GATE RV-11: ctx.career = { pages, paa, related })
  if (ctx.career && typeof ctx.career === 'object') { const c = fitCareer(kw, { ...ctx.career, topics: ctx.career.topics || ctx.topics || [] }); if (c.career) return { ok: false, reason: 'job search', detail: c.detail, career: c }; }
  // 5. another company's brand. A declared competitor's label counts anywhere in the keyword; a results-page label (often a dictionary word:
  //    facts.ae) only where a product name sits — first, or right before a category word ("facts erp", "best facts erp"; not "erp facts and figures")
  const rescue = partnerWord || compareWord;
  const leads = (l) => { const i = toks.indexOf(l); return i === 0 || (i > 0 && i + 1 < toks.length && (FIT_GENERIC.has(toks[i + 1]) || protect.includes(toks[i + 1]))); };
  for (const d of (ctx.competitors || [])) for (const l of fitLabels(d, protect)) if ((toks.includes(l) || squashed.includes(l)) && !compareWord) return { ok: false, reason: 'other brand', detail: 'names a competitor: ' + l + ' (' + fitHost(d) + ')' };
  for (const d of (ctx.serp_domains || [])) for (const l of fitLabels(d, protect)) if (toks.includes(l) && leads(l) && !rescue) return { ok: false, reason: 'other brand', detail: 'names another company on the results page: ' + l + ' (' + fitHost(d) + ')' };
  // E-GATE (2026-10-21, pre-launch run RV-7): a learned name counts only through its DISTINCTIVE words. "Microsoft UAE" (seo_cache ai_brands:)
  // lost "microsoft" as a generic word and kept "uae", so every "... uae" keyword without a partner word ("ai for finance operations uae", "erp
  // software uae") was refused as "a brand of Microsoft UAE" in research, ladders, AI Growth and the pulse. Place, generic, category and common
  // words and numbers are never a brand's own part; a name with nothing else left is ignored here, so a stored bad name is harmless on read.
  for (const [name, d] of Object.entries(ctx.brands || {})) {
    const nt = fitTokens(name).filter(t => !FIT_GENERIC.has(t) && !FIT_GEO.has(t) && !FIT_WIDE.has(t) && !FIT_CATEGORY.has(t) && !FIT_COMMON.has(t) && !FIT_BUYER.has(t)
      && !/^\d+$/.test(t) && !protect.includes(t));
    if (!nt.length || !nt.some(t => t.length >= 3) || rescue) continue;
    const phrase = nt.join(' ');
    if ((' ' + toks.join(' ') + ' ').includes(' ' + phrase + ' ') || fitLabels(d, protect).some(l => toks.includes(l))) return { ok: false, reason: 'other brand', detail: 'a brand AI names for another company: ' + name + ' (' + fitHost(d) + ')' };
  }
  if (serp.length >= FIT_CFG.serp_hold) {
    const count = {}; for (const h of serp) count[h] = (count[h] || 0) + 1;
    for (const [h, n] of Object.entries(count)) if (n >= FIT_CFG.serp_hold && fitLabels(h, protect).some(l => toks.includes(l))) return { ok: false, reason: 'other brand', detail: h + ' holds ' + n + ' of the top ' + serp.length + ' results: a brand query' };
  }
  // 5c. KW-GATE (review 3, 4, 14; moved here from the full report so every path decides the same): a company's own name in front of a colon
  //     ("ingoude: erp solutions dubai") or of a "number 1" claim ("ibt no 1 bpo company in middle east"). The name must be a word that is no
  //     category, place or topic word: "dynamics 365: business central pricing" and "no 1 erp company in uae" are searches for what the client sells.
  const nameWords = (s) => fitTokens(s).filter(t => !FIT_GENERIC.has(t) && !FIT_GEO.has(t) && !FIT_WIDE.has(t) && !FIT_BUYER.has(t) && !/^[\d.]+$/.test(t)
    && !decl.toks.has(t) && !protect.includes(t) && !(topicT && topicT.has(fitStem(t))));
  // only a short name (one or two words) of a keyword, never a question ("Odoo or Business Central: which ERP ...?" is a comparison)
  const colon = String(keyword || '').includes('?') ? null : kw.match(/^([\p{L}\p{N}&.' -]{2,24}):\s+\S/u);
  if (colon && fitTokens(colon[1]).length <= 2 && !compareWord && !/\bor\b/.test(colon[1]) && nameWords(colon[1]).length) return res({ ok: false, reason: 'other brand', detail: 'starts with a company\'s own name (' + nameWords(colon[1]).join(' ') + '), not a topic' });
  const claim = kw.match(/^(.*?)(?:^|\s)(no\.? ?1|number (?:one|1)|#1)(?=\s|$)/);
  if (claim && nameWords(claim[1]).length) return res({ ok: false, reason: 'other brand', detail: 'a company\'s own "number 1" claim (' + nameWords(claim[1]).join(' ') + '), not a topic' });
  // 5d. a list of companies in ANOTHER industry ("top facilities management companies uae"), judged even when few topic words are on file;
  //     category words are neutral ("best erp companies in dubai" is judged by the topic rule below)
  const list = kw.match(/^(?:top|best|leading|biggest|largest)\s+(?:\d+\s+)?(.+?)\s+(?:companies|firms|providers|agencies|suppliers|contractors)\b/);
  if (list && topicT && topicT.size) {
    const T2 = new Set([...topicT, ...decl.words]);
    const w = fitTokens(list[1]).filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !decl.anchors.has(t) && !/^[\d.]+$/.test(t));
    const hit = (t) => { const st = fitStem(t); return T2.has(st) || [...T2].some(x => x.length >= 5 && st.length >= 5 && (st.indexOf(x) === 0 || x.indexOf(st) === 0)); };
    if (w.length && !w.some(hit)) return res({ ok: false, reason: 'off topic', detail: 'a list of companies in another industry (' + w.join(' ') + '), nothing this website sells' });
  }
  // 6. relevance to the website's services: the caller's own hook (G19) first, else the topic bar when the caller gave topics (R13)
  if (typeof ctx.relevance === 'function') { const r = ctx.relevance(kw); if (r && r.ok === false) return res({ ok: false, reason: r.reason || 'off topic', detail: r.detail || '' }); }
  else if (topicsOn) {
    const t = fitTopic(AR.read ? keyword : kw, ctx.topics, { ...ctx, _decl: decl });
    if (!t.ok) {
      // KW-GATE: off topic only BECAUSE every word of its own is another vendor's product ("netsuite pricing", "meta ai", "cleartax vs zoho"):
      // the client reads the real reason, another company's brand
      const ownW = toks.filter(x => x.length > 2 && !FIT_GEO.has(x) && !FIT_GENERIC.has(x) && !FIT_BUYER.has(x) && !/^[\d.]+$/.test(x));
      const vs = ownW.length && t.reason === 'off topic' ? ownW.map(x => fitVendor([x], decl, ownLabels)) : [];
      if (vs.length && vs.every(Boolean)) return res({ ok: false, reason: 'other brand', detail: 'names ' + [...new Set(vs.map(v => v.name))].join(' and ') + ', another company\'s product or firm, which is not among what you sell' });
      return res({ ok: false, reason: t.reason, detail: t.detail });
    }
  }
  // 7. KW-GATE (2026-10-21): a product or a firm of ANOTHER vendor the client did not declare ("netsuite pricing" and "sap implementation dubai"
  //     for a Dynamics 365 partner, "storecove pricing" for peppol.org, "tech consultant deloitte"). A comparison is a topic of its own and stays
  //     ("dynamics 365 vs sap business one"); the client's own products never count (its services, business line, chosen keywords, domain).
  //     No evidence, no refusal: only with the client's services, or 12+ topic words, on file. It runs after the topic rule, so a keyword that is off topic anyway keeps that reason (the app's port of this gate, app/shared/src/fit-gate.ts, and the shared cadence fixture agree on it).
  if (!compareWord && ((topicT && topicT.size >= 12) || (Array.isArray(ctx.services) && ctx.services.filter(Boolean).length))) { const v = fitVendor(toks, decl, ownLabels.length ? ownLabels : fitLabels(ctx.own_domain, [])); if (v) return res({ ok: false, reason: 'other brand', detail: 'names ' + v.name + ', another company\'s product or firm, which is not among what you sell' }); }
  return { ok: true };
}
// one line for reports and prompts: "facts (facts.ae), cleartax (cleartax.com), Zoho Books (zoho.com)"
const fitBrandList = (ctx, protect) => { const out = []; const seen = new Set(); const add = (s) => { if (s && !seen.has(s)) { seen.add(s); out.push(s); } };
  for (const d of (ctx.competitors || [])) for (const l of fitLabels(d, protect)) add(l + ' (' + fitHost(d) + ')');
  for (const d of (ctx.serp_domains || [])) for (const l of fitLabels(d, protect)) add(l + ' (' + fitHost(d) + ')');
  for (const [n, d] of Object.entries(ctx.brands || {})) add(n + ' (' + fitHost(d) + ')');
  return out.slice(0, 40).join(', '); };
// ---- R16 (2026-10-13, system review FIX_PLAN §3.11): the same gate, run over a row somebody stored BEFORE the gate existed ----
// The gate stops a new keyword, but nothing ever revisited the rows already in `seo_ladders`: rung 2 of lad_mv40b6s9h5a8 still held
// "facts erp" (facts.ae, a competing UAE ERP vendor) as a planned page, so the Rank Tracker's report of 2026-10-12 listed it and the
// Content Cadence would have written it. `fitStored` is `fitGate` plus the one rule a stored row needs: a rung whose page is already
// written or published is never dropped — that page is live work, it keeps being tracked, and it is flagged instead of hidden.
// Returns { ok, live, flagged, reason, detail, note }: ok false = leave it out of what is written and reported; `note` is the sentence
// a report or the repair script prints, so the reason always travels with the decision.
const fitStoredLive = (row) => { const r = row || {}; const st = String(r.status || '').toLowerCase();
  return st === 'writing' || st === 'written' || st === 'not_ready' || st === 'published' || r.page_exists === true || r.page_exists === 'true' || !!String(r.published_url || '').trim(); };
const fitStored = (row, ctx) => {
  const r = row || {}; const kw = String(r.keyword || '').trim();
  const live = fitStoredLive(r) || (ctx || {}).written === true;
  if (!kw) return { ok: false, live, flagged: false, reason: 'empty', detail: 'the row has no keyword', note: 'a stored row with no keyword' };
  const g = fitGate(kw, ctx || {});
  if (g.ok) return { ok: true, live, flagged: false, reason: '', detail: '', note: '' };
  const why = '"' + kw + '" is not a search this website should target: ' + g.detail + ' (' + g.reason + ')';
  // F-KW (2026-10-20, finding 10): plain sentences, and no claim about WHEN the row was planned: a row written after the gate existed (its
  // results page changed, a competitor was declared later) is set aside by the same rule, and "planned before this rule existed" was false for it
  if (live) return { ok: true, live: true, flagged: true, reason: g.reason, detail: g.detail,
    note: why + '. Its page is already written, so it stays tracked; decide whether to keep it.' };
  return { ok: false, live: false, flagged: true, reason: g.reason, detail: g.detail,
    note: why + '. It is set aside, so no page is written for it.' };
};
// ---- B-G1 / B-G2 / B-G3 (2026-10-15, FIX_PLAN §3.16; INVARIANTS rule 2): the READ path, written once ----
// R16 put `fitStored` on two read paths — the Rank Tracker and the Content Cadence — and wrote the loop around it twice. Three more
// readers of the same stored rungs were written afterwards without it, and every one of them ACTS on what it reads: *AI Plan* (the AI
// Visibility Tracker and the AI Pulse) turns a stored rung into a question asked of ChatGPT and then scores the site against the answer;
// *Growth Plan* turns it into a "question to win" and then into a page the Content Cadence writes; *Site Plan* buys it a live rank check
// every week and prints it in the weekly report. Three copies of one loop are three chances to drift, and the drift IS this defect — so
// the loop lives here, once, and every reader calls it. FITR.rungs() never throws a refusal away: `set_aside` carries the row, the reason
// and the sentence to print, because a list that is shorter because a gate ran has to say so (INVARIANTS rule 1).
const FITR = {
  // The context a stored row is judged in. Deliberately the shape R16's two callers build by hand: the site's own domain, the
  // competitors it declared, the brand names AI uses for other companies, and — PROTECTED, so the ladder's own subject can never look
  // like somebody's brand — the ladder head terms, the site's services and its own tracked keywords. Topics are optional: with none on
  // file the topic bar judges nothing (fitTopic's own "no evidence, no refusal" rule).
  ctx(o) {
    o = o || {};
    const own = fitHost(o.own_domain || o.domain || '');
    const protect = [...new Set([...(o.heads || []), ...(o.services || []), ...(o.keywords || []), ...(o.protect || [])]
      .map(x => String(x || '').trim()).filter(Boolean))];
    return { own_domain: own, brands: o.brands || {}, intent: o.intent || '',
      competitors: [...new Set((o.competitors || []).map(fitHost).filter(d => d && d !== own))],
      serp_domains: (o.serp_domains || []).map(fitHost).filter(Boolean), protect,
      topics: o.topics && (Array.isArray(o.topics) ? o.topics.length : String(o.topics).trim()) ? o.topics : null,
      topic_label: o.topic_label || 'what this website sells' };
  },
  // Every stored row, gated once. Returns { keep, set_aside, dropped, flagged, refused_keywords }:
  //   keep      — what the caller may act on (a row whose page is already written stays: that page is live work);
  //   set_aside — one record per refusal, with `reason`, `detail`, `note` (the sentence to print), `written` and `dropped`.
  // opts: { keyword: row -> the keyword (default row.keyword), live: row -> true when the row must be kept and only flagged,
  //         serpFor: (keyword, row) -> [domains in rank order] for the results-page rules, where: a label naming this read path }.
  rungs(rows, ctx, opts) {
    const o = opts || {}; const C = ctx || {};
    const kwOf = typeof o.keyword === 'function' ? o.keyword : ((r) => (r || {}).keyword);
    const liveOf = typeof o.live === 'function' ? o.live : null;
    const serpFor = typeof o.serpFor === 'function' ? o.serpFor : null;
    const keep = []; const set_aside = [];
    for (const r0 of (rows || [])) {
      const r = (r0 && typeof r0 === 'object') ? r0 : {};
      const kw = String(kwOf(r0) || '').trim();
      if (!kw) { keep.push(r0); continue; }   // a row with no keyword is not this gate's business (the caller's own emptiness rules apply)
      const serp = serpFor ? (serpFor(kw, r0) || []).map(fitHost).filter(Boolean) : [];
      let c = C;
      if (serp.length) c = { ...c, serp, serp_domains: [...new Set([...(C.serp_domains || []), ...serp])] };
      if (liveOf && liveOf(r0)) c = { ...c, written: true };
      const g = fitStored({ ...r, keyword: kw }, c);
      if (g.ok) keep.push(r0);
      if (!g.flagged) continue;
      set_aside.push({ keyword: kw, reason: g.reason, detail: g.detail, note: g.note, written: !!g.live, dropped: !g.ok,
        where: String(o.where || ''), ladder_id: r.ladder_id || '', head_keyword: r.head_keyword || '', rung: Number(r.rung) || 0,
        page_no: Number(r.page_no) || 0, status: r.status || '', target_url: r.target_url || '', prompt_id: r.prompt_id || '' });
    }
    return { keep, set_aside, dropped: set_aside.filter(x => x.dropped), flagged: set_aside.filter(x => !x.dropped),
      refused_keywords: set_aside.filter(x => x.dropped).map(x => x.keyword) };
  },
  // The sentence a human reads. INVARIANTS rule 1: a list that is shorter because a gate ran says so, with the reason, every time.
  // `what` finishes "so they are not …" ("asked of the AI engines", "tracked", "written as a page").
  line(set_aside, what) {
    const a = (set_aside || []).filter(x => x && x.dropped);
    if (!a.length) return '';
    return a.length + ' stored keyword' + (a.length === 1 ? ' was' : 's were') + ' set aside, so ' + (a.length === 1 ? 'it is' : 'they are')
      + ' not ' + String(what || 'used') + ': ' + a.slice(0, 6).map(x => '"' + x.keyword + '" (' + (x.detail || x.reason) + ')').join('; ')
      + (a.length > 6 ? ' (and ' + (a.length - 6) + ' more)' : '')
      + '. A page that is already written is kept and only flagged.';
  }
};
  const __protect = __a('Load Rank Protect (Tracker)'), __scope = ((__a(PLAN) || [])[0] || {}).scope || {};
  const __cands = RPT.candsOf({ protect: __protect, scope: __scope, sites: __a('Load Sites (Tracker)') || [], ladders: __a('Load Ladders') || [], settings: __a('Load Ladder Settings (Tracker)'),
    monitors: __a('Load Monitors (Tracker)') || [], gate: { ctx: (c) => FITR.ctx(c), rungs: (rows, ctx, opt) => FITR.rungs(rows, ctx, opt) }, where: 'rank protection (clean readings, reservation)' });
  return RPT.reserve({ protect: __protect, kill: __a('Load RP Kill (Tracker)'), cands: __cands, scope: __scope, now: new Date().toISOString() });
} catch (e) { return { sites: 0, reads: 0, usd: 0, error: String((e && e.message) || e).slice(0, 200) }; } })();
const dfs = +(dfs0 + __rp.usd).toFixed(4);
// one site in the run: name it, as the main workflow's reservation does (P34-5 reads `domain` to refuse a second heavy crawl of the same site).
// 2026-10-19: one site even when the plan emits one item per CHECK (the Rank Tracker of one website: every item carries the same domain), and
// a cycle / on-demand run names its site from the trigger when its plan had nothing to do - the run guard's twin rule is per site now
// (RG.gate `site`) and the Cycle Dispatcher reads the row of a job that ran nothing like any other.
const __doms = [...new Set(rows.map(r => String(r.domain || '').toLowerCase().trim()).filter(Boolean))];
let __trig0 = {};
for (const __n of ['Manual Run', 'Watch Run']) { try { const __t = $(__n).first(); if (__t && __t.json) { __trig0 = __t.json; break; } } catch (e) {} }
if (__trig0.body && typeof __trig0.body === 'object') __trig0 = { ...__trig0, ...__trig0.body };
const __trigDom = String(__trig0.domain || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const domain = __doms.length === 1 ? __doms[0] : (!__doms.length ? __trigDom : '');
// R32: the account balance at the moment this row is reserved, from the free appendix/user_data probe on the ledger chain.
let dfs_balance = 0;
try { const __b = $('DFS Balance (Tracker)').first().json || {}; const __t = (__b.tasks || [])[0] || {}; const __r = (__t.result || [])[0] || {};
  const __v = Number((__r.money || {}).balance); if (Number.isFinite(__v) && __v > 0) dfs_balance = +__v.toFixed(6); } catch (e) {}
// R77 (2026-10-16, re-rating C-1): an on-demand run started by the main workflow's front door carries that run's execution id as
// `parent_run_id` on its trigger item (Monitor Start). The row names it in its key — `parent:<id>` instead of `schedule:<mode>` — so the gate
// (RG.parentOf) does not count the parent's own reserved row as a twin, and the two rows of one request are linked in the table (R81: the
// parent settles $0 as handed off; the money is on this row). A scheduled run has no trigger item and keeps `schedule:<mode>`.
let __trig = {};
for (const __n of ['Manual Run', 'Watch Run']) { try { const __t = $(__n).first(); if (__t && __t.json) { __trig = __t.json; break; } } catch (e) {} }
if (__trig.body && typeof __trig.body === 'object') __trig = { ...__trig, ...__trig.body };
const parent_run_id = String(__trig.parent_run_id == null ? '' : __trig.parent_run_id).trim();
// 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §4.5 / §14.2 / §15): a run of a website's weekly cycle is keyed `cycle:<cycle_key>:<job>` - the
// Cycle Dispatcher reads exactly that row to know the job is done (settled), refused for capacity (retried without spending an attempt) or
// failed. It is autopilot spend, like `schedule:`. A job that runs in several executions (the AI Visibility Tracker's split run) settles that
// key only in its FINAL execution; every earlier part is `cycle:<cycle_key>:<job>:part<n>`, so a part that finished is never read as the job
// finished. The parent of a continuation is still known to the run guard by the trigger's `parent_run_id`.
const JOB_OF = { ai_visibility: 'ai_visibility', backlinks: 'backlinks', rank_tracker: 'rank_tracker', site_tracker: 'site_tracker', ai_growth: 'ai_growth',
  content_cadence: 'content_cadence', link_builder: 'link_builder', audit_schedule: 'audit', ai_pulse: 'ai_pulse', page_watch: 'page_watch' };
const __cycKey = String(__trig.trigger || '') === 'cycle' ? String(__trig.cycle_key || '').trim() : '';
const __job = String(__trig.job || '').trim() || JOB_OF[MODE] || MODE;
const __part = (() => { const c = (rows[0] || {}).chunk; return c && typeof c === 'object' && c.final_expected === false ? Math.max(1, Number(c.no) || 1) : 0; })();
const __key = __cycKey ? 'cycle:' + __cycKey + ':' + __job + (__part ? ':part' + __part : '') : (parent_run_id ? 'parent:' + parent_run_id : 'schedule:' + MODE);
return [{ json: { run_id: String($execution.id), key: __key, mode: MODE, est_usd: ai, created_at: new Date().toISOString(),
  status: 'reserved', settled_usd: 0, domain, heavy: false, dfs_est_usd: dfs, dfs_usd: 0,
  // R28 (2026-10-14): the DataForSEO balance at reservation time, read for free from appendix/user_data so the day's reported spend can be
  // held against the account. R32 (2026-10-14, FIX_PLAN §3.13): a scheduled run takes the reading too — until now only main-workflow runs
  // did, so a Monday of monitor spend reconciled against nothing at all. One free call per run (not per site); 0 = the probe did not answer.
  dfs_balance,
  // G23 (2026-10-13): a row must say which part of its money was measured and which estimated; at reservation time none of it is measured.
  // `cost_mode` is the key of the self-correcting rolling figure in seo_cache (`cost:<kind>:<mode>`) this run will settle into.
  cost_mode: MODE, ai_usd: 0, measured_usd: 0, estimated_usd: +(ai + dfs).toFixed(4),
  // R31 (2026-10-14): $0 is never called an estimate - a run that reserves nothing says so, with the reason.
  cost_basis: ((ai + dfs) > 0
    ? (priced ? 'reserved: Claude $' + ai.toFixed(4) + ' ESTIMATED (' + priced + ' site(s) priced from their own panel and engines' + (paid.length > priced ? ', ' + (paid.length - priced) + ' at the per-site figure' : '') + '), DataForSEO $' + dfs.toFixed(4) + ' ESTIMATED - nothing measured yet'
      : 'reserved: Claude $' + ai.toFixed(4) + ' ESTIMATED (' + paid.length + ' keyword check(s) x the measured per-check price), DataForSEO $' + dfs.toFixed(4) + ' ESTIMATED - nothing measured yet')
    : 'reserved: nothing - this run spends no model and no paid API money'
    ) + (freeRows ? '; ' + freeRows + ' free-only site(s) reserve nothing (no paid API, no model call)' : '') + (__rp.usd > 0 ? '; includes $' + __rp.usd.toFixed(4) + ' for up to ' + __rp.reads + ' clean readings (rank protection: ' + __rp.sites + ' site(s), read cap x $' + RPT.CONFIG.price_per_read + ' each; paid answers: RP Read Tasks Answers)' : ''),
  // B-A5 (2026-10-15, build section 62): filled in by the settle — when it settled, what the account read then, and whether the figure
  // the row carries is the account's ('account') or the run's own tasks' ('tasks').
  settled_at: '', dfs_balance_end: 0, dfs_source: 'tasks',
  // P1 (2026-11-12): only a page run of the main workflow takes a writing slot; this row is never one
  page: false, request_id: '', keyword: '', queued_at: '' } }];
