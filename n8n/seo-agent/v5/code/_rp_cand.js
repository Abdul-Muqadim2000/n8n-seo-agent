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
