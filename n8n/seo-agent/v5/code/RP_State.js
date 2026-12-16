/*__RANK_STATE__*/
/*__LADDER_RULES__*/
/*__SITE_PAGES__*/
// RP State (rank protection, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C4.2 / C5 / C6, package E3): the state of every protected search
// of each shadow / on site of this run, one rule (RST.site, v5/code/_rank_state.js). Per search the input is built exactly as the kit's production
// replays feed it (harness scenarios_rank_protect.js RP8 / RP9): the stored row (seo_keyword_state), the clean readings of 120 days
// (seo_rank_readings, plus this site's weekly live readings, shown only: a live reading never counts), Google's own figure in the search's market
// from this run's rp_q / rp_p / rp_site answers (RST.google; unread = { read: false }, never "no impressions"), the page's first publish (content
// log, ladder row), SP.settle's answer for the page (RST.settle wraps it), Google's updates (seo_google_events + the dated registry, RST.freeze)
// and the client's latest decision of the search (seo_rank_decisions; published_at = the content-log publish of its request_id).
// Shadow and on compute and write the same rows (mode recorded); only `on` is ever shown (callback field, brief, alert suppression, D0 ops
// alert). Killed: nothing is computed or written (the stored rows, and so the holds, stay as they are: G5). A search nothing measured yet (no
// stored row, no queue reading, no Google figure) gets no row. One item per site: { rows (changed rows only, C6.1), summary, held, d0 }.
const GOOGLE_UPDATES = /*__GOOGLE_UPDATES__*/;
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}).filter(r => r && typeof r === 'object'); } catch (e) { return null; } };
const S = (v) => (v == null ? '' : String(v)).trim();
const normD = (x) => S(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '');
const plan0 = all('RP Plan') || [];
const plans = plan0.filter(p => p.rp);
if (!plans.length) return [{ json: { skip: true, reason: S((plan0[0] || {}).reason) || 'no website of this run has rank protection in shadow or on' } }];
const now = new Date().toISOString(); const nowMs = Date.parse(now);
const end = RST.gscRange(now).end;
const protect = all('Load Rank Protect (Site)');
const readingsAll = (all('Load RP Readings') || []).filter(r => r.key && r.site_id && !r.error);
const prevAll = (all('Load Keyword State (Site)') || []).filter(r => r.key && r.site_id && !r.error);
const decAll = (all('Load Rank Decisions (RP)') || []).filter(r => r.state_key && !r.error);
const gEvents = (all('Load Google Events (RP)') || []).filter(r => !r.error && (r.started_at || r.title));
const events = gEvents.concat(GOOGLE_UPDATES);
const freeze = RST.freeze(events, now);
const logsAll = (all('Load Content Log') || []).filter(r => !r.error && (r.site_id || r.domain));
const idxAll = (all('Load Index Pages (Site)') || []).filter(r => !r.error && r.url);
const pwAll = (all('Load Page Watch (Site)') || []).filter(r => !r.error && r.url);
const alertsAll = (all('Load Console Alerts') || []).filter(r => !r.error && r.kind);
const pagesAll = (all('Load Pages (Site)') || []).filter(r => !r.error && r.url);
const hist = (all('Load Rank History') || []).filter(r => r.keyword && r.checked_at && !r.error);
// this run's Search Console answers, paired with their requests by index (as Parse GSC does); an error or a missing answer is unread (null)
const reqs = (all('RP GSC Requests') || []).filter(q => q.rp && q.req_key);
const res = (() => { try { return $('RP GSC Query').all().map(i => i.json); } catch (e) { return []; } })();
const answers = new Map();
reqs.forEach((q, i) => { const r = res[i]; answers.set(q.req_key, r && typeof r === 'object' && !r.error ? (Array.isArray(r.rows) ? r.rows : []) : null); });
const ans = (k) => (answers.has(k) ? answers.get(k) : null);
// A stale answer is not this week's figure: when the website's own rows in that market (rp_site, no query filter) stop more than STALE_DAYS before
// the range's end (Search Console has not processed the week yet, or it answered an old window again), or the market has no row at all, the
// search's figure is "not read this week" ({ read: false, stale }), never "no impressions" (an empty recent window would read as a fall).
const STALE_DAYS = 4;
const lastDay = (rows) => (rows || []).reduce((m, r) => { const d = String((r && (r.date || (Array.isArray(r.keys) ? r.keys[0] : ''))) || '').slice(0, 10); return d > m ? d : m; }, '');
const staleOf = (siteRows) => { if (siteRows == null) return '';
  const last = lastDay(siteRows); if (!last) return 'Search Console has no row for this website in this market in the range';
  const lag = Math.round((Date.parse(end) - Date.parse(last)) / 864e5);
  return lag > STALE_DAYS ? 'Search Console\'s latest day for this website in this market is ' + last + ', ' + lag + ' days before ' + end + ': not read this week' : ''; };
const out = [];
// F-TRK (2026-12-16, review M3): one website's failure is that website's "not read this week" item (rp_error, no rows, no state written),
// never the other websites' states and never the site report (the whole node is isolated too, rp_guard.py).
for (const p of plans) { try {
  const sid = S(p.site_id), dom = normD(p.domain), mode = RST.modeOf(p.mode);
  const prevSite = prevAll.filter(r => S(r.site_id) === sid);
  const heldOf = (rows) => rows.filter(r => RST.isHeld(r.state)).map(r => ({ keyword: S(r.keyword), location_code: Number(r.location_code) || 0, state: S(r.state),
    page: S(r.target_url) || S(r.site_url), since: S(r.state_since) }));
  if (p.killed) { out.push({ json: { rp: true, site_id: sid, domain: dom, mode, visible: !!p.visible, killed: true, rows: [], computed: 0, changed: 0,
    open_decisions: prevSite.filter(r => Number(r.tier) >= 2).length, incident: '', held: heldOf(prevSite), d0: [], unmeasured: 0,
    reason: 'rank protection is stopped for every site (kill switch, or it could not be read): the stored states are kept as they are' } }); continue; }
  const logs = logsAll.filter(r => S(r.site_id) === sid || normD(r.domain) === dom);
  const ladders = (p.ladders || []).filter(r => r && typeof r === 'object');
  const idx = idxAll.filter(r => S(r.site_id) === sid || (!S(r.site_id) && normD(r.domain) === dom));
  const pw = pwAll.filter(r => S(r.site_id) === sid);
  const alerts = alertsAll.filter(r => normD(r.domain) === dom || S(r.site_id) === sid);
  const pages = pagesAll.filter(r => S(r.site_id) === sid);
  let cons = null; try { cons = SP.consolidation({ pages, logs, ladders, market: S(p.country), index: idx, domain: dom }); } catch (e) { cons = null; }
  const settleOf = (u) => { let sp = null; try { sp = SP.settle(S(u), { logs, ladders, index_rows: idx, now, consolidation: cons }); } catch (e) { sp = null; } return RST.settle(sp, { now }); };
  const firstPublished = (u) => { if (!RST.urlKey(u)) return '';
    const ds = logs.filter(l => S(l.status).toLowerCase() === 'published' && RST.sameUrl(l.published_url, u) && S(l.published_at)).map(l => S(l.published_at).slice(0, 10))
      .concat(ladders.filter(l => RST.sameUrl(l.target_url, u) && S(l.published_at)).map(l => S(l.published_at).slice(0, 10))).filter(Boolean).sort();
    return ds[0] || ''; };
  const items = []; let unmeasured = 0; let staleN = 0;
  for (const c of (p.searches || [])) {
    const key = c.state_key; const prev = prevSite.find(r => S(r.key) === key) || null;
    const queue = readingsAll.filter(r => S(r.site_id) === sid && RST.stateKey(sid, r.keyword, r.location_code) === key);
    // the weekly live readings of this search (shown only: RST never counts a reading that is not a queue reading)
    const live = hist.filter(h => normD(h.domain) === dom && RST.norm(h.keyword) === RST.norm(c.keyword) && S(h.device || 'desktop') !== 'mobile'
      && nowMs - (Date.parse(S(h.checked_at)) || 0) <= 120 * 864e5)
      .map(h => ({ checked_at: S(h.checked_at), site_position: Number(h.position), site_url: S(h.url), n: null, src: 'live' }));
    const stale = c.gsc ? staleOf(ans('s|' + c.alpha3)) : '';
    if (stale) staleN++;
    const google = c.gsc && !stale ? RST.google({ q_rows: ans('q|' + key), p_rows: RST.urlKey(c.target_url) ? ans('p|' + c.alpha3 + '|' + RST.urlKey(c.target_url)) : null,
      site_rows: ans('s|' + c.alpha3), target_url: c.target_url, domain: dom, end }) : { read: false, ...(stale ? { stale } : {}) };
    if (!prev && !queue.length && !google.read) { unmeasured++; continue; }
    const dec = decAll.filter(d => S(d.state_key) === key && S(d.site_id || sid) === sid).sort((a, b) => S(b.at).localeCompare(S(a.at)))[0] || null;
    const decision = dec ? { ...dec, published_at: S((logs.find(l => S(dec.request_id) && S(l.request_id) === S(dec.request_id) && S(l.status).toLowerCase() === 'published' && S(l.published_at)) || {}).published_at) } : null;
    const page = S(c.target_url) || S(prev && prev.site_url);
    items.push({ prev, input: { now, site_id: sid, domain: dom, keyword: c.keyword, location_code: c.location_code, ladder_id: c.ladder_id, rung: c.rung, target_url: c.target_url,
      first_published: firstPublished(c.target_url), readings: queue.concat(live), google, freeze, decision, mode, settle: settleOf(page) },
      ctx: { lookAfter: RST.lookAfter(protect, sid, c.ladder_id) } });
  }
  const r = RST.site({ now, items, ctx: { page_watch: pw, alerts, index_rows: idx, logs, events } });
  const rows = r.rows.filter((row, i) => RST.changed(items[i].prev, row));
  // RP phase 8 L2: `changed` counts the rows whose client-visible fields changed (RST.visibleChanged); `rows` is every row to write
  out.push({ json: { rp: true, site_id: sid, domain: dom, mode, visible: !!p.visible, killed: false, rows, computed: r.rows.length, changed: r.rows.filter((row, i) => RST.visibleChanged(items[i].prev, row)).length,
    open_decisions: r.rows.filter(x => Number(x.tier) >= 2).length, incident: S(r.incident), held: heldOf(r.rows),
    d0: r.rows.filter(x => S(x.diagnosis) === 'D0' || S(x.hold_reason) === 'our_check_disagrees').map(x => ({ keyword: x.keyword, location_code: x.location_code, g_position: x.g_position, site_position: x.site_position })),
    unmeasured, stale: staleN, skipped: p.skipped || [], freeze: freeze.frozen || freeze.verdicts_held ? S(freeze.reason) : '' } });
} catch (e) { const __m = S((e && e.message) || e).slice(0, 300);
  out.push({ json: { rp_failed: true, site_id: S(p.site_id), domain: normD(p.domain), rows: [], rp_error: __m, rp_node: 'RP State',
    reason: 'rank protection was not read this week for ' + normD(p.domain) + ': RP State failed (' + __m + ')' } }); } }
return out;
