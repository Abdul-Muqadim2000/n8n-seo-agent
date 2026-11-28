// Research Result (E2, DESIGN.md §3.4-§3.13 + §4, CONTRACTS.md §2 KI_KW / KI_GAPS / §4): the keyword universe of this site and market.
//   * stage and intent from what ranks first (page types of the top 10), words second, Labs intent third (KI.stage); a probability under 0.65
//     or a stage read without a results page is "needs your review";
//   * one head-based clustering rule (KI.cluster: 3 shared of the top 10, no chaining), score with its range (KI.score: gated, multiplicative,
//     monotone; a range wider than 25 points is "low confidence"), one verdict word (KI.verdict from Win: Go / Takes a few months / Hard for your
//     site now; a gated search says why) - no verdict is typed by a model;
//   * the page each cluster maps to (SM.matchPage + the page Search Console credits): refresh it when the site ranks or has the page, a new page
//     otherwise, "get on these lists" when the top 10 is mostly lists / directories (R3 #5); two of the site's pages with impressions for one
//     cluster is a cannibalisation flag (R3 #6);
//   * striking distance (one definition): positions 8-20 with >= 100 impressions in 28 days (>= 30 on a small site);
//   * buyer questions: People also ask, autocomplete questions and Search Console question queries, deduplicated;
//   * gaps against the CHOSEN set only (KI.gaps), reconciled with the provider's intersection total or labelled "sample of N of M";
//   * the plan: up to 10 ranked actions (KI.plan), each with why, credits and its target.
/*__KI_KITS__*/
const p = $('KI Plan').first().json || {};
const g = $('KI Gate').first().json || {};
const c = $('Research Candidates').first().json || {};
const rp = $('Research Picture').first().json || {};
const sp = $('Research SERP Picture').first().json || {};
const all = (n) => { try { return $(n).all(0).map(i => (i && i.json) || {}); } catch (e) { return []; } };
const now = p.now || new Date().toISOString();
const N = KIW.N, S = KIW.S;
const client = KIW.host(p.domain);
const chosen = p.chosen || [];
// KI-JUDGE (2026-11-12, fixes/JUDGE.md): the judge's labels (Claude Opus 5.5 read each search with its top results); none when it was off or
// could not answer, and then a soft word-rule stop decides as before
let jp = {}; try { jp = $('Research Judge Picture').first().json || {}; } catch (e) { jp = {}; }
const JL = jp.labels || {};
const sections = [...(c.sections || []), ...(rp.sections || []), ...(sp.sections || []), ...(jp.sections || [])];
const saveRows = [...(c.cache_rows || []), ...(rp.cache_rows || []), ...(sp.cache_rows || [])];
// ---- traffic potential of the #1 page (exact addresses only) ----
const cache = all('Load KI Cache').filter(r => r && r.key);
const tpKey = KIW.cacheKey(p.site_id, 'tp', p.market);
const tpOld = KIW.cacheRead(cache, tpKey) || {}; const tp = { ...((tpOld && tpOld.map) || {}) };
const tpReq = all('Any Research Traffic?').filter(r => r && !r.skip && r.ki_call); const tpPairs = KIW.paired(tpReq, all('Run Research Traffic Answers'));
let tpRead = 0; for (const x of tpPairs.filter(x => x.q.ki_call === 'tp')) { if (!x.ok) continue; for (const it of KIW.itemsOf(x.a)) { const u = S(it.target); if (!u) continue; tp[u] = { etv: N((((it.metrics || {}).organic) || {}).etv), at: now }; tpRead++; } }
if (tpRead) saveRows.push(KIW.cacheRow(p.site_id, tpKey, { fetched_at: now, map: tp }));
if (tpPairs.some(x => x.q.ki_call === 'tp')) sections.push({ key: 'traffic_potential', ...KIW.callState(tpPairs.filter(x => x.q.ki_call === 'tp'), 'the traffic potential of the #1 pages'), rows: tpRead });
// ---- FX-L H2: referring domains (this run's bulk read, then the 7-day cache shared with the Competitors run): Strength = the client's
// against the median of each top 10; a host with no count stays unknown, and with no count for the client Strength is "not measured" ----
const rd = {};
for (const r of cache) { const mm = S(r.key).match(/^ki:[^:]+:rd:(.+)$/); if (mm && KIW.fresh(KIW.cacheRead(cache, r.key), 'backlinks', now, p.ki_force)) rd[mm[1]] = N((KIW.cacheRead(cache, r.key) || {}).refdomains); }
const rdPair = tpPairs.find(x => x.q.ki_call === 'bulk_rd');
if (rdPair && rdPair.ok) for (const it of KIW.itemsOf(rdPair.a)) { const d = KIW.host(it.target); const v = N(it.referring_main_domains != null ? it.referring_main_domains : it.referring_domains);
  rd[d] = v; saveRows.push(KIW.cacheRow(p.site_id, KIW.cacheKey(p.site_id, 'rd', d), { refdomains: v, fetched_at: now })); }
if (rdPair) sections.push({ key: 'strength', ...KIW.callState([rdPair], 'the referring domains of you and the top results'), rows: rdPair.ok ? KIW.itemsOf(rdPair.a).length : 0 });
// ---- the site's pages (page mapping) ----
const pages = all('Load Pages (KI)').filter(r => r && r.url);
let model = null; try { model = SM.withPages(SM.from(g.site || { domain: p.domain }, {}), pages); } catch (e) { model = null; }
// ---- every row, scored with the kit (KI.stage / KI.demand / KI.win / KI.value / KI.gap / KI.score / KI.verdict) ----
const vm = sp.vol_map || rp.vol_map || {};
const by = sp.by || {};
const siteQ = (p.gsc || []).map(q => ({ query: q.query, impressions: q.impressions, position: q.position, page: q.page }));
const siteCtx = { domain: p.domain, queries: siteQ, total_impressions: N(p.site_impressions), model, pages, refdomains: rd[client] != null ? rd[client] : null, owners: (p.ladder_owners || []).slice() };
const cfg = KI.cfg({ now });
// FX-L 2026-11-10: the median referring domains of the results pages read in this market (each page's own median first), the yardstick of
// Strength for a search whose own page was not read (most of the top N: only the top M are read)
const medOf = (v) => { const a = v.filter(x => x != null && Number.isFinite(x)).sort((x, y) => x - y); return a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null; };
const pageMeds = Object.values(by).map(r => medOf((r.top10 || []).map(t => rd[KIW.host(t.host)]).filter(x => x != null))).filter(x => x != null);
const marketMed = pageMeds.length >= 3 ? medOf(pageMeds) : null;
const rows = (rp.rows || []).map(r0 => {
  const v = vm[r0.kw_key] || {};
  const r = { ...r0 }; if (r.volume == null && v.ads_v != null) { r.volume = v.ads_v; r.volume_source = 'Google Ads (Keyword Planner ranges)'; r.volume_basis = 'provider_estimate'; if (r.cpc == null) r.cpc = v.ads_cpc; }
  const sr = by[r.keyword] || null; const top10 = sr ? (sr.top10 || []).map(t => ({ ...t, refdomains: rd[KIW.host(t.host)] != null ? rd[KIW.host(t.host)] : null })) : [];
  // FX-L H5: with its results page read, a search naming a business on that page is another company's brand
  if (sr && r.gate === 'pass') { const g2 = KI.gate(r.keyword, { ...(p.fit_ctx || {}), serp_domains: KI.brandDomains(top10.map(t => t.host).filter(h => KIW.host(h) !== client), { services: p.services }), serp_hosts: top10.slice().sort((a, b) => (a.pos || 99) - (b.pos || 99)).map(t => t.host) });   // KI-GATE2: a top-3 website the search names
    if (g2.gate !== 'pass' && (!g2.soft || !JL[KIW.normKw(r.keyword)])) { r.gate = 'fail'; r.gate_reason = g2.reason; r.gate_code = g2.reason; r.gate_detail = (g2.text || g2.reason) + (g2.detail ? ' (' + g2.detail + ')' : ''); r.hard_after_serp = !g2.soft; } }
  // KI-JUDGE: the judge decides every search it labelled, except one a final rule stopped after its results page was read (another
  // company's brand on that page); a search it could not label keeps the word rules' opinion
  const jl = JL[KIW.normKw(r.keyword)] || '';
  if (jl && !r.hard_after_serp) { r.judge = jl;
    if (jl === 'pass') { r.gate = 'pass'; r.gate_reason = ''; r.gate_code = ''; r.gate_detail = ''; }
    else { const why = KIW.JUDGE_REASON[jl] || 'off_topic'; r.gate = 'fail'; r.gate_reason = why; r.gate_code = why;
      r.gate_detail = ((KI.GATE_TEXT || {})[why] || why) + ' (read from the search and its top results' + (r.soft_gate ? '; the word rules said: ' + r.soft_gate.reason : '') + ')'; } }
  else if (!jl && r.soft_gate && r.gate === 'pass') { r.gate = 'fail'; r.gate_reason = r.soft_gate.reason; r.gate_code = r.soft_gate.reason; r.gate_detail = r.soft_gate.detail; }
  const intentP = N(r.intent_p);
  const st = KI.stage(top10, r.keyword, r.intent_label ? { label: r.intent_label, probability: intentP } : r.labs_intent, { own_domain: client, cfg });
  const row = { ...r, top10, serp: sr, market_refdomains_median: sr ? null : marketMed, stage: st.stage, intent: st.intent || null, intent_confidence: N(st.confidence), needs_review: !!st.needs_review || !sr, stage_evidence: st.evidence ? [st.evidence] : [],
    aio: sr ? !!(sr.extras || {}).aio : r.aio };
  // the chosen set's positions for the gap (the results page read; else the provider's stored positions, an estimate)
  const labsTop = (r.competitors || []).filter(x => chosen.includes(KIW.host(x.domain)) && N(x.position)).map(x => ({ url: KIW.S(x.url), host: KIW.host(x.domain), pos: N(x.position), exact: false }));
  row.gap_top10 = top10.length ? top10 : labsTop;
  const dm = KI.demand([row], cfg), wn = KI.win(row, siteCtx, cfg), vl = KI.value(row, siteCtx, cfg), gp = KI.gap({ top10: row.gap_top10 }, chosen, cfg);
  const fitO = { fit: N(r.fit), low: N(r.fit_low), high: N(r.fit_high) };
  const sc = KI.score({ gate: r.gate, gate_reason: r.gate_reason, fit: fitO, stage: row.stage, demand: dm, win: wn, value: vl, gap: gp.gap }, cfg);
  row.demand = dm.demand; row.demand_note = dm.note; row.click_demand = dm.clicks; row.win = wn.win; row.value_f = vl.value; row.gap = gp.gap;
  row.score = sc.score; row.score_low = sc.low; row.score_high = sc.high; row.score_mid = sc.mid; row.low_confidence = !!sc.low_confidence || !sr; row.factors = sc.factors;
  row.client_position = wn.position; row.competitors_out = gp.competitors;
  row.verdict = KI.verdict({ gate: r.gate, fit: fitO, win: wn }, cfg);
  row.striking = r.gate === 'pass' && KI.striking(row, siteCtx, cfg);
  return row; });
// ---- clusters (head-based, KI.cluster: 3 shared of the top 10, no chaining; rows with too few known results stand alone) ----
const clustered = KI.cluster(rows, cfg);
const byKey = {}; for (const r of clustered) byKey[r.kw_key] = r;
for (const r of rows) { const x = byKey[r.kw_key] || {}; r.cluster_id = x.cluster_id || ('c_' + KI.hash(r.kw_key)); r.is_head = x.is_head !== false; r.cluster_size = N(x.cluster_size) || 1; r.cluster_demand = N(x.cluster_demand); r.hub_id = x.hub_id || ''; }
const clusters = {};
for (const r of rows) (clusters[r.cluster_id] = clusters[r.cluster_id] || []).push(r);
const heads = [];
// CR26 fix round (M4): ONE settle reading per page, with the run's content log, ladder rows and Index coverage's rows (one read each, this site only)
const settleMemoK = new Map(); const logsK = all('Load Content Log (KI)').filter(r => r && r.keyword); const ladK = all('Load Ladders (KI)').filter(r => r && r.keyword);
const idxK = all('Load Index Pages (KI)').filter(r => r && r.url);
const settleK = (u) => { const k = LRU.urlKey(u); if (!settleMemoK.has(k)) { let st = null; try { st = SP.settle(u, { logs: logsK, ladders: ladK, index_rows: idxK, now }); } catch (e) { st = null; } settleMemoK.set(k, st || { settling: false }); } return settleMemoK.get(k); };
// KI-ONEURL: the clusters take their pages in score order, so the strongest search keeps a page and a weaker one with other words gets its own
const headOf = (mem) => mem.find(r => r.is_head) || mem[0];
const order = Object.entries(clusters).sort(([, a], [, b]) => (N(headOf(b).score_mid) || 0) - (N(headOf(a).score_mid) || 0) || headOf(a).kw_key.localeCompare(headOf(b).kw_key));
for (const [id, mem] of order) {
  const head = headOf(mem);
  const pa = KI.pageAction({ keyword: head.keyword, members: mem, top10: head.top10, gate: head.gate, verdict: head.verdict, stage: head.stage }, siteCtx, cfg);
  if (pa.page_url && (pa.action === 'refresh' || pa.action === 'list') && !pa.shared) siteCtx.owners.push({ url: pa.page_url, keyword: head.keyword, supporting: mem.map(r => r.keyword).join(','), by: 'cluster' });
  const cannibal = (pa.cannibal || []).length ? { pages: pa.cannibal, why: pa.cannibal.length + ' of your pages get impressions for the searches of this cluster: one should be the page, the others link to it' } : null;
  for (const r of mem) { r.page_action = pa.action; r.page_url = pa.page_url || ''; r.cannibal = cannibal; r.list_hosts = pa.list_hosts || []; }
  // CR26 fix round (REVIEW_ENGINE L4 / M4): a refresh of a page that settles after we published or improved it is not offered yet (SP.settle,
  // the same inputs as the Rank Tracker and the Content Cadence); the reason says until when, and the plan leaves it out
  const stK = pa.action === 'refresh' && pa.page_url ? settleK(pa.page_url) : null; const holdK = !!stK && stK.settling;
  heads.push({ ...head, cluster_id: id, head: head.keyword, members: mem.length, page_action: pa.action, page_url: pa.page_url || null, list_hosts: pa.list_hosts || [], _gate: head.gate,
    _why: pa.reason + (holdK ? '; it changed recently, so Google gets time to read it' + (stK.until ? ' until ' + stK.until : '') + ' before it is improved again' : ''), _settling: holdK ? stK.until || true : false });
}
heads.sort((a, b) => (N(b.score_mid) || 0) - (N(a.score_mid) || 0) || (N(b.cluster_demand) || 0) - (N(a.cluster_demand) || 0) || a.head.localeCompare(b.head));
// ---- striking distance (one definition, KI.striking) ----
const striking = rows.filter(r => r.striking).sort((a, b) => (N(b.gsc_impressions) || 0) - (N(a.gsc_impressions) || 0) || a.kw_key.localeCompare(b.kw_key)).slice(0, 30)
  .map(r => ({ keyword: r.keyword, position: N(r.gsc_position), impressions: N(r.gsc_impressions) || 0, page: S(r.gsc_page), change: 'position ' + Math.round(N(r.gsc_position)) + ' with ' + (N(r.gsc_impressions) || 0) + ' impressions in 28 days: improve this page for the search (title, a section that answers it, internal links)' }));
// ---- buyer questions (deduplicated by meaning: KI.key; through the KI gate) ----
const QW = /^(what|how|why|which|who|when|where|is|are|can|does|do|should|will)\b/;
const qs = {}; const addQ = (q, src) => { const t = KIW.normKw(q).replace(/\?$/, ''); if (!QW.test(t) || t.split(' ').length < 3) return; if (KI.gate(t, { ...(p.fit_ctx || {}) }).gate !== 'pass') return; const k = KI.key(t);
  const x = qs[k] || (qs[k] = { question: t + '?', cluster_id: (rows.find(r => r.kw_key === k) || {}).cluster_id || null, sources: [] }); if (!x.sources.includes(src)) x.sources.push(src); };
for (const q of ((c.questions_src || {}).paa || [])) addQ(q, 'paa');
for (const q of ((c.questions_src || {}).autocomplete || [])) addQ(q, 'autocomplete');
for (const q of (p.gsc || [])) addQ(q.query, 'gsc');
for (const r of rows) for (const q of (((r.serp || {}).extras || {}).paa || [])) addQ(q, 'paa');
const questions = Object.values(qs).sort((a, b) => b.sources.length - a.sources.length || a.question.localeCompare(b.question)).slice(0, 30);
// ---- gaps against the chosen set (KI.gaps: stored rows; the intersection's total gives "sample of N of M"); the client's status on a gap is kept ----
// FX-L H9: the client's status on a gap follows the KEYWORD (a gap of the same search changes type between runs: missing -> weak)
const storedGaps = {}, storedByKw = {}; for (const gr of all('Load KI Gaps').filter(r => r && r.gap_id && S(r.market) === p.market)) { storedGaps[S(gr.gap_id)] = gr;
  const kk = KI.key(gr.keyword || gr.action_target || ''); if (kk && ['dismissed', 'started', 'done'].includes(S(gr.status)) && !storedByKw[kk]) storedByKw[kk] = gr; }
const inter = c.intersection || null;
const gapClient = { site_id: p.site_id, domain: p.domain, market: p.market, run_id: p.run_id, now, total_impressions: N(p.site_impressions), gsc_complete: false };
const gapIn = rows.filter(r => r.gate === 'pass').map(r => ({ ...r, top10: r.gap_top10, serp_read: !!r.serp }));
const kg0 = KI.gaps(gapClient, chosen, gapIn, { sample: inter && N(inter.read) != null && N(inter.total) != null ? { n: N(inter.read), m: N(inter.total) } : null }, cfg);
// CR26 fix round (M4): a "refresh" gap on a page that settles waits for the next run after its date (never a refresh advised or started meanwhile)
const kg = kg0.filter(x => !(x.action === 'refresh' && x.action_target && settleK(x.action_target).settling));
const settlingGaps = kg0.length - kg.length;
const positionUnread = KI.gapsUnread ? KI.gapsUnread(gapClient, chosen, gapIn, cfg) : 0;
const gapRows = kg.map(x => { const old = storedGaps[x.gap_id] || storedByKw[KI.key(x.keyword || x.action_target || '')] || {};
  return { ...x, sample_note: x.sample_note ? x.sample_note + ' searches the data provider holds for these competitors' : '', status: ['dismissed', 'started', 'done'].includes(S(old.status)) ? S(old.status) : x.status, created_at: S(old.created_at) || x.created_at }; });
const gapsSummary = {}; for (const x of gapRows) gapsSummary[x.type] = (gapsSummary[x.type] || 0) + 1;
// ---- the plan (KI.plan: up to 10 ranked actions; Start creates the existing pipeline item, W2) ----
// CR17-F (section 196): the picks keep a balance between the client's services (lead services first, none over 40%, every service a place)
const plan = KI.plan(heads.filter(h => h._gate !== 'fail' && !h._settling).slice(0, 30).map(h => ({ ...h, keyword: h.head, score: { score: h.score, low: h.score_low, high: h.score_high, mid: h.score_mid } })), gapRows, cfg, { services: p.services || [], lead: p.lead_services || [] })
  .map(a => { const o = { action_id: a.action_id, kind: a.kind, title: a.title, why: a.why, target: a.target, credits: N(a.credits) || 0, service: KIW.S(a.service) }; if (a.gap_id) o.gap_id = a.gap_id; if (a.cluster_id) o.cluster_id = a.cluster_id; return o; });
// ---- rows for seo_ki_keywords (the scored ones, then the gated ones with their reason) ----
const srcOf = (r) => (r.sources || []).map(x => ({ source: x.source, fetched_at: x.fetched_at, detail: x.detail || '' }));
const volBasis = (r) => r.volume == null ? null : 'provider_estimate';
// FX-L L3: top10_json keeps exact / url_partial, so a later re-cluster never keys a recovered address as exact
const kwRow = (r) => KIW.shape('KI_KW', { site_id: p.site_id, domain: p.domain, market: p.market, keyword: r.keyword, kw_key: r.kw_key, service: r.gate === 'fail' ? '' : KI.serviceOf(r.keyword, p.services || []),   // CR17-F: the service it belongs to ('' = none)
  sources_json: srcOf(r), source_count: (r.sources || []).length,
  volume: N(r.volume), volume_basis: volBasis(r), volume_source: r.volume == null ? ((r.families || []).length >= 2 ? 'evidenced, volume not measured' : '') : (KIW.S(r.volume_source) === 'labs' ? 'DataForSEO keyword data' : (KIW.S(r.volume_source) || 'DataForSEO keyword data')),
  cpc: N(r.cpc), kd: N(r.kd), trend_json: r.trend || null, gsc_impressions: N(r.gsc_impressions), gsc_clicks: N(r.gsc_clicks), gsc_position: N(r.gsc_position), gsc_page: r.gsc_page || null,
  intent: ['commercial', 'transactional', 'informational', 'navigational'].includes(r.intent) ? r.intent : null, stage: r.stage || null, stage_evidence_json: r.stage_evidence || [], intent_confidence: N(r.intent_confidence),
  needs_review: !!r.needs_review, gate: r.gate, gate_reason: r.gate === 'fail' ? (r.gate_code || r.gate_reason || 'off_topic') : '', gate_detail: r.gate === 'fail' ? (r.gate_detail || '') : '', fit: N(r.fit), demand: N(r.demand), win: N(r.win), value: N(r.value_f), gap: N(r.gap),
  score: r.gate === 'fail' ? 0 : N(r.score), score_low: r.gate === 'fail' ? 0 : N(r.score_low), score_high: r.gate === 'fail' ? 0 : N(r.score_high), low_confidence: !!r.low_confidence, verdict: r.gate === 'fail' ? 'gated' : r.verdict,
  cluster_id: r.cluster_id || null, is_head: r.gate === 'fail' ? false : !!r.is_head, cluster_size: N(r.cluster_size), cluster_demand: N(r.cluster_demand), serp_read_at: r.serp ? (r.serp.at || now) : null,
  top10_json: (r.top10 || []).map(t => ({ url: t.url, host: t.host, type: t.type, pos: t.pos, exact: t.exact !== false, url_partial: !!t.url_partial })), page_action: r.gate === 'fail' ? 'none' : (r.page_action || 'none'), page_url: r.page_url || null,
  cannibal_json: r.cannibal || null, competitors_json: (r.competitors || []).filter(x => chosen.includes(KIW.host(x.domain)) || !chosen.length).slice(0, 10).map(x => ({ domain: KIW.host(x.domain), position: N(x.position), url: x.url || '' })), striking: !!r.striking, run_id: p.run_id, fetched_at: now, updated_at: now });
const gatedRows = (c.gated || []).map(r => ({ ...r, gate: 'fail', verdict: 'gated', stage: null, top10: [], competitors: r.competitors || [], cluster_id: null, score: 0, score_low: 0, score_high: 0 }));
const kwRows = [...rows, ...gatedRows].map(kwRow);
const missing = sections.filter(s => s.state === 'missing');
const status = !rows.length && missing.length ? 'failed' : (missing.length || sections.some(s => s.state === 'partial') ? 'partial' : 'ok');
const reason = status === 'failed' ? 'no candidate search could be read (' + missing.map(s => s.key).join(', ') + ' could not be read); nothing was guessed, and this is not "no demand"' : '';
const summary = { candidates: N(c.merged) || 0, scored: rows.length, gated: gatedRows.length, dropped_below_top_n: N(c.dropped) || 0, clusters: heads.filter(h => h._gate !== 'fail').length, results_pages_read: N(sp.read) || 0,
  results_pages_missing: N(sp.missing) || 0, results_pages_bought: N(sp.live) || 0, striking: striking.length, questions: questions.length, gaps: gapRows.length, plan: plan.length,
  go: rows.filter(r => r.gate === 'pass' && r.verdict === 'go').length, months: rows.filter(r => r.gate === 'pass' && r.verdict === 'months').length, hard: rows.filter(r => r.gate === 'pass' && r.verdict === 'hard').length,
  unknown: rows.filter(r => r.gate === 'pass' && r.verdict === 'unknown').length, gated_after_read: rows.filter(r => r.gate === 'fail').length, needs_review: rows.filter(r => r.needs_review).length,
  strength_measured: siteCtx.refdomains != null ? 1 : 0, gaps_position_unread: positionUnread, gaps_settling: settlingGaps };
const clustersOut = heads.slice(0, 50).map(h => ({ cluster_id: h.cluster_id, head: h.head, members: h.members, demand: N(h.cluster_demand), stage: h.stage || null, verdict: h.verdict, score: N(h.score), score_low: N(h.score_low), score_high: N(h.score_high), page_action: h.page_action, page_url: h.page_url }));
return [{ json: { kind: 'keyword_research', status, reason, sections, summary, notes: p.notes || [], kw_rows: kwRows, gap_rows: gapRows.map(x => KIW.shape('KI_GAPS', x)), cache_rows: saveRows, serp_cache_rows: sp.serp_cache_rows || [],
  lists: { clusters: clustersOut, striking, questions, gaps_summary: gapsSummary, plan } } }];
