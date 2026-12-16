/*__RANK_STATE__*/
/*__FIT_GATE__*/
/*__RP_TRACKER__*/
// RP Read Plan (rank protection, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C3.2): who gets a CLEAN reading this week. It runs after
// the weekly live reading is reported, the callback posted and the run settled once (review M3, 2026-12-16: the client's report never waits
// for the queue). Only a site whose rank protection is shadow or on may pay (RST.mayPay); the kill switch (seo_cache rp:kill) or an unread
// kill row stops every paid reading (fails closed). The searches of each website are RPC.site's (_rp_cand.js, through RPT.candsOf): the ONE
// rule the Site Tracker's RP Plan uses too (review M2), so a paused website, a paused / archived / stopped ladder, a rung with no market of
// its own and a stored rung or own keyword the fit gate drops are never bought (M1 / L1 / L5, INVARIANTS rule 2: the gate is called here).
// Desktop only, one reading per search per CONFIG.gap_days, the searches the site earned first, then the best recent position, at most read_cap
// a website and CONFIG.max_reads_per_run a run (L4). One item per task; nothing to read -> { skip: true } with the reason.
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}).filter(r => r && typeof r === 'object'); } catch (e) { return null; } };
const plan0 = (all('Tracker Plan') || [])[0] || {};
const scope = plan0.scope || {};
const protect = all('Load Rank Protect (Tracker)');
const cands = RPT.candsOf({ protect, scope, sites: (all('Load Sites (Tracker)') || []).filter(r => r.domain && !r.error),
  ladders: (all('Load Ladders') || []).filter(r => r.ladder_id && r.keyword && !r.error), settings: all('Load Ladder Settings (Tracker)'),
  monitors: all('Load Monitors (Tracker)'), where: 'rank protection clean readings',
  gate: { ctx: (c) => FITR.ctx(c), rungs: (rows, ctx, opt) => FITR.rungs(rows, ctx, opt) } });
// the readings as they are after this run's carry-over (RP Carry Parse rows replace the stored row of the same key), so a task that came back
// counts as read and one that failed or expired falls back to the normal gap rule in this same run
const carriedRows = (all('RP Carry Parse') || []).filter(r => r && r.key && !r.skip);
const readings = (() => { const m = new Map((all('Load RP Readings (Tracker)') || []).filter(r => r.key && !r.error).map(r => [String(r.key), r]));
  for (const r of carriedRows) m.set(String(r.key), r); return [...m.values()]; })();
const out = RPT.plan({ protect, kill: all('Load RP Kill (Tracker)'), cands,
  states: (all('Load Keyword State (Tracker)') || []).filter(r => r.key && !r.error), readings,
  history: (all('Load History') || []).filter(r => r.keyword && !r.error), scope, now: new Date().toISOString() });
if (!out.items.length) return [{ json: { skip: true, reason: out.killed ? 'rank protection readings are stopped (kill switch, or it could not be read)'
  : out.sites.some(s => s.candidates > 0) ? 'every protected search was read in the last ' + RPT.CONFIG.gap_days + ' days'
  : out.sites.length ? 'no protected search to read (no live ladder page with a market of its own, no own keyword that passes the fit gate)'
  : out.skipped.some(s => s.mode === 'shadow' || s.mode === 'on') ? 'no site in this run may buy a clean reading: ' + out.skipped.map(s => s.reason).filter((v, i, a) => a.indexOf(v) === i).join('; ')
  : 'no site in this run has rank protection on or in shadow',
  sites: out.sites, skipped: out.skipped, deferred: out.deferred } }];
return out.items.map(j => ({ json: j }));
