/*__RANK_STATE__*/
/*__FIT_GATE__*/
// RP Plan (rank protection, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C4 / C6.1, package E3): the head of the Site Tracker's fenced
// rank protection chain (between the query rows and Trend Rows, so it runs on every path and before Brief Input). Per site of this run whose rank
// protection is shadow or on (RST.writes; off = nothing, so the chain passes through and writes nothing): the protected searches (the live rungs of
// its ladders, read through the fit gate, and the site's own tracked keywords in its market), the searches it EARNED first, then the best recent
// position, and the free Search Console requests by market for the first CONFIG.rp_gsc_max of them (rp_q / rp_p / rp_site, C4.1). The existing
// kw_* requests are never touched: these are separate requests, parsed only by RP State.
// Kill (seo_cache rp:kill; unread = killed, RST.killed): no Search Console request and no state row is written for any site (holds stay as stored,
// G5); the site is still listed so the callback of an RP-on site can say nothing changed.
// One item per RP site (the filtered loads after this node run once per item: seo_rank_readings 120 days and seo_rank_decisions, each by site_id;
// seo_keyword_state is read once at the head of the run, Load Keyword State (Site), and is written only by this chain); none -> { skip: true }.
const CONFIG = { rp_gsc_max: 25, max_searches: 100, history_days: 120 };
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}).filter(r => r && typeof r === 'object'); } catch (e) { return null; } };
const S = (v) => (v == null ? '' : String(v)).trim();
const normD = (x) => S(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '');
const kwList = (v) => [...new Set((Array.isArray(v) ? v : S(v).split(/[\n,;]+/)).map(k => S(k).toLowerCase().replace(/\s+/g, ' ')).filter(Boolean))];
const N = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const plans = (all('Site Plan') || []).filter(p => p.site_id && p.domain && !p.nothing_to_do);
const props = (all('Resolve Properties') || []).filter(p => p.site_id);
const protect = all('Load Rank Protect (Site)');     // null = the switch could not be read -> every site off
const killed = RST.killed(all('Load RP Kill (Site)'));
const ladders0 = (all('Load Ladders') || []).filter(r => r.ladder_id && r.keyword && !r.error);
const mons = (all('Load Monitors (Site)') || []).filter(r => !r.error);
const states0 = (all('Load Keyword State (Site)') || []).filter(r => r.key && !r.error);
const hist = (all('Load Rank History') || []).filter(r => r.keyword && r.checked_at && !r.error);
const now = new Date().toISOString(); const nowMs = Date.parse(now);
const RETIRED = ['set_aside', 'stopped', 'merged', 'archived'];   // one list with Site_Plan.js UNTRACKED and the Rank Tracker (C1.1)
const liveRung = (r) => Number(r.rung) === 4 || S(r.status).toLowerCase() === 'published' || r.page_exists === true || r.page_exists === 'true';
const API = 'https://www.googleapis.com/webmasters/v3/sites/';
const out = []; const off = [];
for (const p of plans) {
  const sid = S(p.site_id); const dom = normD(p.domain); const mode = RST.mode(protect, sid);
  if (!RST.writes(mode)) { off.push(sid); continue; }
  const mon = mons.find(m => S(m.site_id) === sid || normD(m.domain) === dom) || {};
  const lrows = ladders0.filter(l => normD(l.domain) === dom);
  const fitCtx = FITR.ctx({ own_domain: dom, competitors: kwList(mon.competitors).map(normD), heads: lrows.map(l => l.head_keyword), keywords: kwList(p.keywords) });
  // INVARIANTS rule 2: the stored rungs pass the gate on the way out; a live page is kept and only flagged (a protected page is never dropped here)
  const gate = FITR.rungs(lrows, fitCtx, { live: liveRung, where: 'rank protection (weekly site tracking)' });
  const watch = FITR.rungs(kwList(p.keywords).map(k => ({ keyword: k, domain: dom, ladder_id: 'watch_' + sid })), fitCtx, { where: 'rank protection (weekly site tracking)' });
  const cand = []; const seen = new Set();
  // a search with no market (no location_code on the ladder row nor on the site) cannot be read in a market: skipped with a plain reason, never guessed
  const skipped = [];
  const add = (c) => { const loc = Number(c.location_code) || 0; if (!c.keyword) return;
    if (!(loc > 0)) { if (!skipped.some(x => x.keyword === c.keyword)) skipped.push({ keyword: c.keyword, reason: 'no market is set for this search (the ladder and the website have no location), so its position cannot be read in a market' }); return; } const k = RST.stateKey(sid, c.keyword, loc); if (seen.has(k)) return; seen.add(k); cand.push({ ...c, location_code: loc, state_key: k }); };
  for (const r of gate.keep) { if (RETIRED.includes(S(r.status).toLowerCase()) || !liveRung(r)) continue;
    add({ keyword: S(r.keyword).toLowerCase(), location_code: Number(r.location_code) || Number(p.location_code) || 0, ladder_id: S(r.ladder_id), rung: Number(r.rung) || 0, target_url: S(r.target_url), src: 'ladder' }); }
  for (const r of watch.keep) add({ keyword: S(r.keyword), location_code: Number(p.location_code) || 0, ladder_id: '', rung: 0, target_url: '', src: 'watch' });
  const st = new Map(states0.filter(r => S(r.site_id) === sid).map(r => [S(r.key), r]));
  const earned = (c) => { const r = st.get(c.state_key); return !!r && (r.earned === true || S(r.earned) === 'true'); };
  const best = (c) => { const r = st.get(c.state_key) || {};
    const ps = [N(r.site_position), N(r.g_position), ...hist.filter(h => normD(h.domain) === dom && S(h.keyword).toLowerCase() === c.keyword.toLowerCase() && S(h.device || 'desktop') !== 'mobile'
      && nowMs - (Date.parse(S(h.checked_at)) || 0) <= CONFIG.history_days * 864e5).map(h => N(h.position))].filter(v => v != null && v > 0);
    return ps.length ? Math.min(...ps) : 999; };
  cand.sort((a, b) => (earned(b) ? 1 : 0) - (earned(a) ? 1 : 0) || best(a) - best(b) || a.keyword.localeCompare(b.keyword));
  const prop = props.find(x => S(x.site_id) === sid) || {};
  const gscOk = !killed && !!prop.gsc_connected && !!S(prop.gsc_property);
  const range = RST.gscRange(now);
  const searches = killed ? [] : cand.slice(0, CONFIG.max_searches).map((c, i) => ({ ...c, earned: earned(c), alpha3: RST.alpha3(c.location_code),
    gsc: gscOk && i < CONFIG.rp_gsc_max && !!RST.alpha3(c.location_code) }));
  // C4.1: rp_q per search (date x page, the search in its market), rp_p per target page and market (date, no query filter: anonymised searches
  // kept), rp_site per market (date: the site's own market impressions for the share test); final data only, 73 days ending 3 days ago
  const requests = []; const reqSeen = new Set();
  const url = API + encodeURIComponent(S(prop.gsc_property)) + '/searchAnalytics/query';
  const body = (dims, filters, limit) => ({ type: 'web', dataState: 'final', startDate: range.start, endDate: range.end, dimensions: dims, rowLimit: limit,
    dimensionFilterGroups: [{ filters }] });
  const req = (rp_kind, req_key, b, extra) => { if (reqSeen.has(req_key)) return; reqSeen.add(req_key); requests.push({ rp: true, rp_kind, req_key, site_id: sid, url, body: b, ...(extra || {}) }); };
  for (const c of searches.filter(x => x.gsc)) {
    const country = { dimension: 'country', operator: 'equals', expression: c.alpha3 };
    req('rp_q', 'q|' + c.state_key, body(['date', 'page'], [{ dimension: 'query', operator: 'equals', expression: c.keyword }, country], 5000), { keyword: c.keyword, location_code: c.location_code });
    if (RST.urlKey(c.target_url)) req('rp_p', 'p|' + c.alpha3 + '|' + RST.urlKey(c.target_url), body(['date'], [{ dimension: 'page', operator: 'equals', expression: c.target_url }, country], 200), { page: c.target_url, location_code: c.location_code });
    req('rp_site', 's|' + c.alpha3, body(['date'], [country], 200), { location_code: c.location_code });
  }
  out.push({ rp: true, site_id: sid, domain: dom, country: S(p.country), location_code: Number(p.location_code) || 0, mode, killed, visible: RST.clientVisible(mode),
    gsc_connected: !!prop.gsc_connected, range, searches, requests, candidates: cand.length, over_cap: Math.max(0, cand.length - CONFIG.max_searches),
    no_gsc: searches.filter(c => !c.gsc).length, skipped, ladders: gate.keep, set_aside: gate.set_aside.concat(watch.set_aside).filter(x => x.dropped).map(x => x.keyword) });
}
if (!out.length) return [{ json: { skip: true, reason: plans.length ? 'no website of this run has rank protection in shadow or on' : 'no website in this run', off } }];
return out.map(j => ({ json: j }));
