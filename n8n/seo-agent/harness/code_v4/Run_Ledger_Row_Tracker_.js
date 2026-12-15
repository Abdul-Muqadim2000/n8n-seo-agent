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
// rank protection (C3.1): the clean readings this run may buy, reserved at read_cap x RPT.CONFIG.price_per_read per site that may pay
const __rp = (() => { const __a = (n) => { try { return $(n).all().map(i => i.json || {}); } catch (e) { return null; } };
  return RPT.reserve(__a('Load Rank Protect (Tracker)'), __a('Load RP Kill (Tracker)'), ((__a(PLAN) || [])[0] || {}).scope || {}); })();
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
