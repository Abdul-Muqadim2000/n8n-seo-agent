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
      const earlier = hist.filter(h => S(h.keyword).toLowerCase() === kw && S(h.checked_at) < S(r.at) && RM.of(h) === RM.of(r))   // C1.3: never across read methods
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

  return { CONFIG, RETIRED, taskIdOf, carryPlan, qOfRow, normD, siteIdOf, hostOf, kindOf, fallLine, pastLine, confirmedDrops, heldIndex, heldFor, holdNext, holdNextW, STATE_WORDS,
    plan, reserve, candsOf, sitesOf, collectRound, task0, reading, failedRow, cleanOf, clean, isoOf, postOutcome, postRetryable };
})();
