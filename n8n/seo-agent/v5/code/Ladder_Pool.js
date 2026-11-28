/*__FIT_GATE__*/
// B6-9 (2026-10-15, benchmark area 6): the SERP click-loss table this node kept for itself is gone -- the one measured
// copy in the discovery kit is used instead (`KWI.calibrate` / `KWI.lossApplied`), so the AI Overview figure is corrected
// in one place for discovery, for the rank tracker and for the ladder.
/*__KW_INPUTS__*/
// Ladder mode: merges the research pulls into one pool around the head term, keeps only keywords that share its
// topic, scores opportunity (same formula as discovery) and records where the client's site ranks today.
// 2026-10-11 (FIX_PLAN D8): the shared fit gate refuses other companies' brands (a competitor, a domain on the results page — facts.ae ↔ "facts" —,
// a brand AI names), government / portal queries and navigational searches before the rungs; research.refused lists them with a reason and
// other_brands tells the AI relevance screen which names are brands.
const base = $('Parse Verdict').first().json;
const reqs = $('Ladder Requests').all().map(i => i.json);
const res = $input.all().map(i => i.json);
const head = String(base.keyword || '').toLowerCase().trim();
const goal = base.goal || 'leads';
const brand = String(base.domain || '').split('.')[0].toLowerCase();
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'near', 'me', 'vs', 'is', 'are', 'what', 'how', 'best', 'top', 'your', 'my']);
const GEO = new Set(['uae', 'dubai', 'abu', 'dhabi', 'sharjah', 'ajman', 'saudi', 'ksa', 'riyadh', 'jeddah', 'qatar', 'doha', 'oman', 'bahrain', 'kuwait', 'pakistan', 'karachi', 'lahore', 'islamabad', 'india', 'mumbai', 'delhi', 'uk', 'london', 'usa', 'us', 'australia', 'sydney', 'canada', 'toronto', 'singapore', 'germany', 'berlin', 'france', 'paris', 'spain', 'madrid', 'italy', 'netherlands', 'brazil', 'mexico', 'ireland', 'dublin', 'emirates', 'gcc', 'middle', 'east']);
const stem = (t) => t.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/[^a-z0-9]/g, '');
const tokens = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length > 1 && !STOP.has(t));
const headTok = tokens(head);
const headCore = headTok.filter(t => !GEO.has(t)).map(stem).filter(t => t.length >= 2);
const headGeo = headTok.filter(t => GEO.has(t));
const headSet = new Set(headTok.map(stem));
const sharesTopic = (kw) => { const t = tokens(kw).filter(x => !GEO.has(x)).map(stem); return headCore.length ? t.some(x => headCore.includes(x)) : true; };
const sameAsHead = (kw) => { const t = tokens(kw).map(stem); return t.length === headSet.size && t.every(x => headSet.has(x)); };
const INTENTS = ['informational', 'navigational', 'commercial', 'transactional'];
const W = { leads: { transactional: 1.3, commercial: 1.25, informational: 0.8, navigational: 0.2 }, sales: { transactional: 1.4, commercial: 1.2, informational: 0.7, navigational: 0.2 },
  traffic: { informational: 1.2, commercial: 1.0, transactional: 0.9, navigational: 0.2 }, brand: { informational: 1.1, commercial: 1.1, transactional: 1.0, navigational: 0.3 } }[goal]
  || { transactional: 1.3, commercial: 1.25, informational: 0.8, navigational: 0.2 };
const classify = (kw, intent) => {
  if (INTENTS.includes(intent)) return intent;
  const k = String(kw).toLowerCase();
  if (brand.length > 3 && k.includes(brand)) return 'navigational';
  if (/\b(price|pricing|cost|costs|buy|hire|quote|near me|licen[cs]e|subscription|free trial|demo|order|book|register|registration|apply)\b/.test(k)) return 'transactional';
  if (/\b(best|top|vs|versus|compare|comparison|review|reviews|alternatives?|services?|company|companies|agency|partner|partners|consultants?|consulting|providers?|firms?|software|solutions?|platform|systems?|tools?)\b/.test(k)) return 'commercial';
  return 'informational';
};
const pool = new Map(); const rankings = {};
const addItem = (raw, source) => {
  const kd0 = raw.keyword_data || raw;
  const kw = String(kd0.keyword || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!kw) return;
  const info = kd0.keyword_info || {}; const vol = info.search_volume ?? 0;
  if (source === 'ranked') { const se = (raw.ranked_serp_element || {}).serp_item || {}; if (se.rank_group) rankings[kw] = { position: se.rank_group, url: se.url || null, volume: vol, kd: (kd0.keyword_properties || {}).keyword_difficulty ?? null }; }   // kd: the site's reach (v4.8)
  if (vol < 10) return;
  if ((source === 'ideas' || source === 'ranked') && !sharesTopic(kw)) return;
  const props = kd0.keyword_properties || {}, serp = kd0.serp_info || {}, bl = kd0.avg_backlinks_info || {}, trend = info.search_volume_trend || {};
  let e = pool.get(kw);
  if (!e) {
    e = { keyword: kw, volume: vol, cpc: info.cpc ?? null, competition: info.competition ?? null, kd: props.keyword_difficulty ?? null,
      intent: classify(kw, (kd0.search_intent_info || {}).main_intent), trend_yearly: trend.yearly ?? null, serp_types: serp.serp_item_types || [],
      avg_rd: bl.referring_domains != null ? Math.round(bl.referring_domains) : null, words: props.words_count || kw.split(' ').length, sources: [], competitors: [],
      local: tokens(kw).some(t => GEO.has(t)) };
    pool.set(kw, e);
  }
  if (!e.sources.includes(source)) e.sources.push(source);
  if (e.kd == null && props.keyword_difficulty != null) e.kd = props.keyword_difficulty;
  if (!e.serp_types.length && Array.isArray(serp.serp_item_types)) e.serp_types = serp.serp_item_types;
  if (e.cpc == null && info.cpc != null) e.cpc = info.cpc;
};
reqs.forEach((r, i) => { const items = res[i]?.tasks?.[0]?.result?.[0]?.items || []; for (const it of items) addItem(it, r.kind); });
// LADDER PACKAGE (2026-11-09, rule 6): keyword intelligence ON for this website -> its stored clusters ARE the pool (one search per cluster:
// its head, the gate it passed, its verdict, page action, Search Console position and stage); Ladder Requests bought only the "keywords this
// site ranks for" pull, which still measures the reach. Off sites (every site today) keep the pool above, unchanged.
const ki_pool = (() => { try { const k = ($('KI Pool (Ladder)').first().json || {}).ki_pool; return k && typeof k === 'object' ? { avoid: [], rows: [], ...k } : { used: false, reason: 'not read', run_id: '', note: '', avoid: [], rows: [] }; } catch (e) { return { used: false, reason: 'not read', run_id: '', note: '', avoid: [], rows: [] }; } })();   // KI Pool (Ladder): read once, through KI.readable
if (ki_pool.used) {
  pool.clear();   // the ranked pull's own rows only feed `rankings` (the reach), never the pool
  const n0 = (v) => (v === '' || v == null || !Number.isFinite(Number(v))) ? null : Number(v);
  for (const r of ki_pool.rows) { const kw = String(r.keyword || '').toLowerCase().replace(/\s+/g, ' ').trim(); if (!kw || pool.has(kw)) continue;
    const gp = n0(r.gsc_position);
    pool.set(kw, { keyword: kw, volume: n0(r.volume) || 0, cpc: n0(r.cpc), competition: null, kd: n0(r.kd), intent: classify(kw, String(r.intent || '')), trend_yearly: null, serp_types: [],
      avg_rd: null, words: kw.split(' ').length, sources: ['ki'], competitors: [], local: tokens(kw).some(t => GEO.has(t)),
      stage: String(r.stage || ''), ki_verdict: String(r.verdict || ''), ki_page_action: String(r.page_action || ''), ki_page_url: String(r.page_url || ''), ki_striking: r.striking === true || r.striking === 'true',
      ki_cluster: String(r.cluster_id || ''), ki_score: n0(r.score) });
    if (gp != null && gp > 0 && !rankings[kw]) rankings[kw] = { position: Math.round(gp), url: String(r.gsc_page || r.page_url || '') || null, volume: n0(r.volume) || 0, kd: n0(r.kd) }; }
}
// TR28 review M4 (H20): a search keyword intelligence answers by getting listed is never a ladder page, also when too few KI searches
// were left and the ladder used its own research (devaicon's "software development agency", page_action list)
for (const k of (Array.isArray(ki_pool.listed) ? ki_pool.listed : [])) pool.delete(String(k || '').toLowerCase().replace(/\s+/g, ' ').trim());
// B6-9 (2026-10-15, benchmark area 6 -- FIX_PLAN §3.16): until today this node carried its OWN copy of the click-loss
// table, with the APRIL 2025 AI Overview figure (`ctr *= 0.65`, a flat 35% loss) that B1-3 had already removed from the
// discovery kit and B6-1 from the rank kit. Three copies of one measurement is how three answers start.
// Which of the two kits belongs here was the question B6-1 raises: a flat factor applied to every position CANCELS OUT of
// a share, so `RS.keepAt`'s per-position table is what a share of voice needs. This is not a share. `traffic_potential` is
// an absolute monthly estimate -- "what a page in the top three would get" -- and only the keywords whose results page
// HAS an AI Overview carry the factor, so the stale number both inflated the printed estimate (by 1.35x on those
// keywords) and decided which rungs were planned through `pre_score`. The figure for a top-three estimate is the kit's
// measured top-three average (Ahrefs, 300,000 keywords, December 2025 data, published 2026-02-04), which is exactly what
// `KWI.calibrate` applies -- so this is now the same call the discovery twin `Collect_Research.js` makes, and the number
// carries its basis (INVARIANTS rule 1) instead of arriving bare.
const score = (e) => {
  const cal = KWI.calibrate(e, {});                 // no Search Console row on a ladder pool entry: `modelled`, labelled as such
  const traffic_potential = cal.traffic_potential == null ? 0 : cal.traffic_potential;
  let win = Math.min(1, Math.max(0.05, (100 - (e.kd ?? 50)) / 100));
  if (e.avg_rd != null && e.avg_rd > 300) win *= 0.5; else if (e.avg_rd != null && e.avg_rd > 100) win *= 0.7;
  const value = 1 + Math.log10(1 + (e.cpc || 0));
  const iw = W[e.intent] ?? 1;
  const tr = 1 + Math.min(0.3, Math.max(-0.7, (e.trend_yearly || 0) / 100));   // R51 (2026-10-16): the same trend factor as discovery's Collect Research — a decline counts to -70%
  return { traffic_potential, traffic_basis: cal.traffic_basis, traffic_note: cal.traffic_note, modelled_traffic_potential: cal.modelled_traffic_potential,
    click_loss: KWI.lossApplied(e.serp_types).map(f => ({ key: f.key, factor: f.factor, basis: f.basis, source: f.source })),
    winnability: +win.toFixed(2), value_factor: +value.toFixed(2), pre_score: +(traffic_potential * win * value * iw * tr).toFixed(1) };
};
const all = [...pool.values()].map(e => {
  if (brand.length > 3 && e.keyword.includes(brand)) e.intent = 'navigational';
  const r = rankings[e.keyword];
  return { ...e, ...score(e), your_position: r ? r.position : null, your_url: r ? r.url : null };
}).sort((a, b) => b.pre_score - a.pre_score);
// the fit gate: the website itself, declared competitors (strict), the domains on the head term's results page (vendor-like), the brand names AI
// uses for other companies (seo_cache ai_brands:), the head term / services / business words protected
let cacheRows = []; try { cacheRows = $('Load Site Cache').all().map(i => i.json); } catch (e) { cacheRows = []; }
const sd0 = base.site_description || {};
// 2026-10-19 (agent E4): the services the client DECLARED ("What do you sell?", seo_sites.declared_services, stored by "Track my site") are
// protected too, not only the ones this request carried: a ladder started later, without services in its body, must not refuse a keyword
// about the client's own service as another company's brand. Read from the stored row and from the site model the run carries.
const declListE4 = (v) => { if (Array.isArray(v)) return v; try { const j = JSON.parse(String(v || '')); return Array.isArray(j) ? j : []; } catch (e) { return String(v || '').split(/[\n,;]+/); } };
const declared_services = (() => { const out = [];
  try { for (const r of $('Load Site Row (Model)').all().map(i => i.json || {})) if (r && !r.error) out.push(...declListE4(r.declared_services)); } catch (e) {}
  try { const m = ($('Site Model').first().json || {}).site_model || {}; out.push(...declListE4(m.declared_services)); } catch (e) {}
  out.push(...declListE4((base.site_model || {}).declared_services));
  return [...new Set(out.map(x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim()).filter(x => x.length >= 2))].slice(0, 30); })();
const fitCtx = { own_domain: base.domain || '', competitors: (base.competitors || []).map(String), serp_domains: [...new Set((base.competitors_summary || []).map(c => String(c.domain || '')).filter(Boolean))],
  brands: fitLearnedBrands(cacheRows), protect: [head, ...(sd0.products_or_services || []), ...(base.services || []), ...declared_services, String(base.business || sd0.business_description || '').slice(0, 400)],
  // MKT (2026-10-27, AUDIT M4): the rungs stay in the website's market, unless the client chose a main keyword of another market (then its own places are the point)
  market: (() => { let m = ''; try { m = String($('Normalize Input').first().json.country_iso || base.country_iso || ''); } catch (e) { m = String(base.country_iso || ''); } return m && fitMarket(head, m).ok ? m : ''; })() };
const refused = [];
const candidates = all.filter(e => e.intent !== 'navigational' && !sameAsHead(e.keyword)).filter(e => {
  const g = fitGate(e.keyword, { ...fitCtx, intent: e.intent });
  if (!g.ok) refused.push({ keyword: e.keyword, volume: e.volume, reason: g.reason, detail: g.detail });
  return g.ok;
}).slice(0, 160);
const other_brands = fitBrandList(fitCtx, fitCtx.protect);
const bySource = {}; for (const e of all) for (const s of e.sources) bySource[s] = (bySource[s] || 0) + 1;
const providerError = (raw) => { const t = String(raw == null ? '' : raw).trim(); return t.search(/\b\d{3}\s+-\s+["'{\\]|\{\s*\\?"[A-Za-z_]+\\?"\s*:|\bstatus_code\b|\btasks_error\b/) < 0 ? t : 'could not be read this time (the data provider had an error), so the research used the other sources'; };   // CR17-H (client report 2026-11-17, F1): a provider's raw answer never reaches the report (app: providerErrorText; harness CR17H holds the copies equal)
const failures = reqs.map((r, i) => [r, res[i]]).filter(([r, x]) => !x || x.error || ((x.tasks || [])[0] || {}).status_code >= 40000)
  .map(([r, x]) => r.label + ': ' + providerError((x && ((x.error && x.error.message) || ((x.tasks || [])[0] || {}).status_message)) || 'no response'));
if (!ki_pool.used && failures.length === reqs.length) throw new Error('Keyword ladder: every research pull failed (' + failures.join('; ').replace(/, so the research used the other sources/g, '') + '). Check the DataForSEO credential on "Run Ladder Research" and the account balance.');   // review R5 (L6): with every pull failed there were no other sources to use
if (!all.length && !ki_pool.used) throw new Error('Keyword ladder: no keywords with search volume were found around "' + head + '" in ' + (base.country || 'this market') + '. Try a broader destination keyword.');
const headRank = rankings[head] || null;
// v4.8: did the "keywords the site ranks for" pull answer? (reach falls back to the site's size when it did not)
const rankedIdx = reqs.findIndex(r => r.kind === 'ranked');
const rankedOk = rankedIdx >= 0 && !!res[rankedIdx] && !res[rankedIdx].error && ((((res[rankedIdx].tasks || [])[0] || {}).status_code) || 0) > 0 && (((res[rankedIdx].tasks || [])[0] || {}).status_code) < 40000;
const sd = base.site_description || {};
// Context for the AI relevance screen: anchor "relevance" on the head term, not just on the business
const business = (base.business || sd.business_description || 'unknown') + '. KEYWORD LADDER: this research is for a ladder of pages that climb towards the head keyword "' + head +
  '". A keyword is core (2) only when a page about it would naturally link up to a page about "' + head + '"; neighbouring topics are adjacent (1); jobs, courses, unrelated definitions and other brands are 0.';
return [{ json: { ...base, business, services: (sd.products_or_services || []).slice(0, 8), other_brands,
  ki_pool: { used: ki_pool.used, reason: ki_pool.reason, run_id: ki_pool.run_id, note: ki_pool.note, avoid: ki_pool.avoid.slice(0, 200), rows: ki_pool.used ? ki_pool.rows.map(r => ({ keyword: String(r.keyword || ''), stage: String(r.stage || ''), verdict: String(r.verdict || ''), page_action: String(r.page_action || ''), page_url: String(r.page_url || '') })).slice(0, 400) : [] },   // LADDER PACKAGE rule 6
  research: { pool_size: all.length, candidates, by_source: bySource, failures, requests: reqs.length, refused: refused.slice(0, 60), protected_services: declared_services },
  site_rankings: { count: Object.keys(rankings).length, head: headRank, keywords: Object.fromEntries(Object.entries(rankings).slice(0, 400)), available: rankedOk,
    top10: Object.entries(rankings).filter(([k, r]) => r.position >= 1 && r.position <= 10).map(([k, r]) => ({ keyword: k, kd: r.kd, position: r.position })) },
  head_tokens: headTok, head_geo: headGeo } }];
