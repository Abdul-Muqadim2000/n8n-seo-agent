/*__RANK_STATE__*/
/*__FIT_GATE__*/
/*__RP_TRACKER__*/
// RP Read Plan (rank protection, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C3.2): who gets a CLEAN reading this week, after the
// weekly live reading is done and reported (that one is unchanged). Only a site whose rank protection is shadow or on may pay (RST.mayPay);
// the kill switch (seo_cache rp:kill) or an unreadable kill row stops every paid reading (fails closed). Per site: its live ladder rungs
// (published / main page / page exists) and its own tracked keywords, desktop only, one reading per search per CONFIG.gap_days, the searches
// the site earned first, then the best recent position, at most read_cap. Every stored rung passes the fit gate on the way (INVARIANTS rule 2:
// a live page is kept and only flagged). One item per task; nothing to read -> { skip: true } with the reason.
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}).filter(r => r && typeof r === 'object'); } catch (e) { return null; } };
const plan0 = (all('Tracker Plan') || [])[0] || {};
const scope = plan0.scope || {};
const ladders0 = (all('Load Ladders') || []).filter(r => r.ladder_id && r.keyword && !r.error);
const sites = (all('Load Sites (Tracker)') || []).filter(r => r.domain && !r.error);
// INVARIANTS rule 2: the stored rungs pass the gate once, per site; a live page is kept (flagged only), so nothing protected is ever dropped here
const doms = [...new Set(ladders0.map(r => RPT.normD(r.domain)).filter(Boolean))];
const ladders = doms.flatMap(d => { const rows = ladders0.filter(r => RPT.normD(r.domain) === d);
  return FITR.rungs(rows, FITR.ctx({ own_domain: d, heads: rows.map(r => r.head_keyword) }), { live: (r) => true, where: 'rank protection clean readings' }).keep; });
// the readings as they are after this run's carry-over (RP Carry Parse rows replace the stored row of the same key), so a task that came back
// counts as read and one that failed or expired falls back to the normal gap rule in this same run
const carriedRows = (all('RP Carry Parse') || []).filter(r => r && r.key && !r.skip);
const readings = (() => { const m = new Map((all('Load RP Readings (Tracker)') || []).filter(r => r.key && !r.error).map(r => [String(r.key), r]));
  for (const r of carriedRows) m.set(String(r.key), r); return [...m.values()]; })();
const out = RPT.plan({ protect: all('Load Rank Protect (Tracker)'), kill: all('Load RP Kill (Tracker)'), ladders, sites,
  states: (all('Load Keyword State (Tracker)') || []).filter(r => r.key && !r.error), readings,
  history: (all('Load History') || []).filter(r => r.keyword && !r.error), scope, now: new Date().toISOString() });
if (!out.items.length) return [{ json: { skip: true, reason: out.killed ? 'rank protection readings are stopped (kill switch, or it could not be read)'
  : out.sites.length ? 'every protected search was read in the last ' + RPT.CONFIG.gap_days + ' days' : 'no site in this run has rank protection on or in shadow',
  sites: out.sites, skipped: out.skipped } }];
return out.items.map(j => ({ json: j }));
