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
