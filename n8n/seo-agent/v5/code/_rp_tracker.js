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
  // gave exact own addresses on 12 of 12 searches). price_per_read is an ESTIMATE: the probe posted $0.0066 a task at depth 100, read here as
  // $0.00066 a page of 10, so depth 50 = $0.0033 (phase 8 checks it with one paid task). Depth 50 is enough: fall lines stop at #21, and "lost"
  // needs not found here AND Google's own figure gone. The queue answered in 446-1194 s in the probe, so the run looks first after
  // first_wait_s, then every round_wait_s, `rounds` looks in all (about 20 minutes); a task still queued is a `not_ready` row carrying its task
  // id, collected for free at the start of the next run's clean readings while it is younger than carry_days (DataForSEO keeps ~30 days). ----
  const CONFIG = { depth: 50, resolve_poisoned_results: RM.RESOLVE, priority: 1, price_per_read: 0.0033, gap_days: RST.CONFIG.read_gap_days, rounds: 20, first_wait_s: 120, round_wait_s: 60,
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
  // list: readings [{ position, checked_at, read_method, poisoned?, snapshot? }]; o.google: { position, impressions, prev_position,
  // prev_impressions, period_end } or null. -> { drop, reason, baseline, baseline_src, baseline_at, line, latest, previous, latest_at, overlap,
  // google_position, pair } (reason: confirmed | one_reading | page_changed | deep | within_line | too_few | method_changed | few_before |
  // google_disagrees, the app's DropReason). ----
  const DROP = { base_n: 3, base_min: 2, base_days: 120, page_changed_below: 0.5, g_toward: 3, g_stale_days: 21 };
  const dayDiff = (a, b) => { const x = Date.parse(day(a) + 'T00:00:00Z'), y = Date.parse(day(b) + 'T00:00:00Z'); return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 864e5) : null; };
  const heldBy2 = (ps) => { const a = ps.map(p => (Number(p) > 0 ? Number(p) : Infinity)).sort((m, k) => m - k); return a.length >= 2 && Number.isFinite(a[1]) ? a[1] : null; };
  const gUsable = (g) => !!g && N(g.position) != null && N(g.position) > 0 && (N(g.impressions) || 0) >= RST.CONFIG.thin.cur_min_impr;
  const gFresh = (g, at) => { if (!S(g && g.period_end)) return true; const d = dayDiff(g.period_end, at); return d != null && d <= DROP.g_stale_days; };
  const perDay = (rs) => { const out = []; for (const h of rs) { if (out.length && day(out[out.length - 1].checked_at) === day(h.checked_at)) out[out.length - 1] = h; else out.push(h); } return out; };
  const dropOf = (list, o) => {
    const x = o || {}; const g = x.google || null;
    const ok = (list || []).filter(h => h && valid(h.position) && !h.poisoned && !snapPoisoned(h.snapshot) && S(h.checked_at)).slice().sort((a, b) => S(a.checked_at).localeCompare(S(b.checked_at)));
    const all = perDay(ok); const L1 = all[all.length - 1] || null;
    const res = (drop, reason, extra) => ({ drop, reason, baseline: null, baseline_src: '', baseline_at: '', line: null, latest: L1 ? Number(L1.position) : null, previous: null,
      latest_at: L1 ? S(L1.checked_at) : '', overlap: null, google_position: null, pair: [], ...(extra || {}) });
    if (!L1) return res(false, 'too_few');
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
    if (B == null && before.length === 1) { const l1 = fallLine(Number(before[0].position));
      if (l1 != null && pastLine(Number(P1.position), l1) && pastLine(Number(P2.position), l1)) return res(false, 'few_before', { ...ext, line: l1 }); }
    const deep = (B != null && line == null) || (B == null && before.length >= DROP.base_min) || (B == null && before.length === 1 && fallLine(Number(before[0].position)) == null);
    return res(false, deep ? 'deep' : 'within_line', ext);
  };
  // Search Console's figure for one search from seo_query_history rows (the Site Tracker's newest period, all countries: enough for C1)
  const gscOf = (rows, domain, keyword) => { const k = RST.norm(keyword); const dom = normD(domain); if (!k) return null;
    const mine = (rows || []).filter(q => q && !q.error && RST.norm(q.query) === k && (!dom || !S(q.domain) || normD(q.domain) === dom));
    if (!mine.length) return null;
    const last = mine.reduce((a, q) => (S(q.period_end) > S(a.period_end) || (S(q.period_end) === S(a.period_end) && (N(q.impressions) || 0) > (N(a.impressions) || 0)) ? q : a));
    return { position: N(last.position), impressions: N(last.impressions), prev_position: N(last.prev_position), prev_impressions: N(last.prev_impressions), period_end: S(last.period_end) }; };

  // ---- C1.2: confirmed drops (the rule above, per search). rows: this run's desktop readings [{ keyword, rung?, current, at, read_method,
  // snapshot?, unread, poisoned, move_kind }]; hist: earlier desktop readings (seo_rank_history rows, each with its stored results page as
  // `snapshot`: the caller maps it, so this kit never reads a stored page itself, SERP-GOTO rule D); domain: the site;
  // query_rows: seo_query_history rows (optional). A move with the results page (with_page) or within its noise, an unread or poisoned
  // reading this run is never a confirmed drop. ----
  const confirmedDrops = (o) => {
    const x = o || {}; const dom = normD(x.domain); const out = [];
    const hist = (x.hist || []).filter(h => h && normD(h.domain) === dom && valid(h.position) && S(h.device || 'desktop') !== 'mobile');
    for (const r of (x.rows || [])) {
      if (!r || r.unread || r.poisoned || !valid(r.current) || !S(r.at)) continue;
      if (['with_page', 'within_noise'].includes(S(r.move_kind))) continue;
      const kw = S(r.keyword).toLowerCase();
      const list = hist.filter(h => S(h.keyword).toLowerCase() === kw && S(h.checked_at) < S(r.at))
        .map(h => ({ position: Number(h.position), checked_at: S(h.checked_at), read_method: RM.of(h), poisoned: !!h.poisoned, snapshot: h.snapshot }))
        .concat([{ position: Number(r.current), checked_at: S(r.at), read_method: RM.of(r), snapshot: r.snapshot }]);
      const d = dropOf(list, { google: gscOf(x.query_rows, dom, kw) });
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
    const items = (fixItems(Array.isArray(res.items) ? res.items : []) || []).filter(it => it && it.type === 'organic').sort((p, r) => (N(p.rank_group) || 999) - (N(r.rank_group) || 999));
    const dom = normD(q.domain); const at = S(x.at) || isoOf(res.datetime) || S(x.now);   // x.at: a carried task keeps the day it was posted (its key)
    const own = items.filter(it => ownHost(hostOf(it.url) || S(it.domain), dom)).map(it => ({ p: N(it.rank_group), u: it.url_exact === false ? '' : S(it.url), exact: it.url_exact !== false })).filter(o2 => o2.p > 0);
    const best = own[0] || null;
    const tgt = q.target_url ? own.find(o2 => o2.u && RST.sameUrl(o2.u, q.target_url)) : null;
    const top10 = items.filter(it => (N(it.rank_group) || 99) <= 10).map(it => { const u = S(it.url); const k = kindOf(u || ('https://' + S(it.domain)), dom);
      return { p: N(it.rank_group), d: hostOf(u) || normD(it.domain), u: RST.urlKey(u), k, ...((isRedirect(u) || it.redirect_url) ? { r: 1 } : {}) }; });
    const row = { key: RST.readingKey(q.site_id, q.keyword, q.location_code, day(at)), site_id: S(q.site_id), domain: dom, ladder_id: S(q.ladder_id), keyword: S(q.keyword),
      location_code: Number(q.location_code), checked_at: at, site_position: best ? best.p : 0, site_url: best ? best.u : '', target_url: S(q.target_url),
      target_position: tgt ? tgt.p : 0, own_json: JSON.stringify(own.slice(0, 10)), n: items.length, clean: false, top10_json: JSON.stringify(top10), src: 'queue', failed: '' };
    row.clean = clean({ ...row, top10 }, x.lastClean || null);
    return row;
  };
  const failedRow = (q, why, now) => ({ key: RST.readingKey(q.site_id, q.keyword, q.location_code, day(now)), site_id: S(q.site_id), domain: normD(q.domain), ladder_id: S(q.ladder_id),
    keyword: S(q.keyword), location_code: Number(q.location_code), checked_at: S(now), site_position: null, site_url: '', target_url: S(q.target_url), target_position: null,
    own_json: '[]', n: null, clean: false, top10_json: '[]', src: 'queue', failed: S(why).slice(0, 200) });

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

  return { CONFIG, RETIRED, taskIdOf, carryPlan, qOfRow, normD, siteIdOf, hostOf, kindOf, fallLine, pastLine, DROP, dropOf, gscOf, serpTop, serpOverlap, confirmedDrops, heldIndex, heldFor, holdNext, holdNextW, STATE_WORDS,
    plan, reserve, candsOf, sitesOf, collectRound, task0, reading, failedRow, cleanOf, clean, isoOf, postOutcome, postRetryable };
})();
