// RPS1-RPS9 (rank protection, 2026-12-15, package E3 "the Site Tracker": docs/rank-protect-2026-12-15/CONTRACTS.md C4 / C6 / C9.5 / C12).
//   RPS1  off and shadow change nothing a client sees: Site Metrics, Brief Input (and so the prompt), Site Report and the callback are the same
//         bytes with no rank protection data, with an `off` switch and with `shadow` (held states on record); `on` leaves out the position alert
//         of a held search, adds the brief's rank_protected_searches + one prompt line and the callback's rank_protect field; Site Plan never
//         reads a rank_fall row as a Search Console notice; the existing Search Console request list has no rank protection request
//   RPS2  RP Plan: the searches it earned first, then the best position; alpha-3 country, the range RST.gscRange, rp_q / rp_p / rp_site,
//         the cap of 25 Search Console searches; a search with no market is skipped with a plain reason; an off site is not planned
//   RPS3  the real Search Console answers (techand.ai, UAE, read 2026-12-15) parsed by RP State into Google's figure, the same as the kit's
//   RPS4  PRODUCTION REPLAY through the node: techand "ms 365 erp" over 9 weekly runs never reaches slipping or lost
//   RPS5  a fall replayed through the node ("microsoft dynamics erp", real rows then 16 places worse) reaches slipping
//   RPS6  writes: changed rows only (a second run on the same evidence writes nothing), exactly the seo_keyword_state columns; shadow
//         writes no alert row; on raises ONE D0 ops alert per website per week; a stale Search Console answer is "not read this week"
//   RPS7  kill switch (G5): no rank protection Search Console request, nothing computed or written, the stored holds kept, the callback of an
//         RP-on site says nothing changed
//   RPS8  wiring: the chain sits between the query rows and Trend Rows on every path (no query rows included), before Brief Input; one
//         Search Console HTTP node of its own; the only tables written are seo_keyword_state and seo_ops_alerts; gate_lint pairs RP Plan
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, reset, begin, guard } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const ROOT = path.join(__dirname, '..');
  const RST = new Function(fs.readFileSync(path.join(ROOT, 'v5', 'code', '_rank_state.js'), 'utf8') + '\nreturn RST;')();
  const wf = (f) => { const w = JSON.parse(fs.readFileSync(path.join(ROOT, 'workflows', f), 'utf8')); return Array.isArray(w) ? w[0] : w; };
  const DAY = 864e5;
  const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  // the node's clock: n8n has no fake clock, so the replay swaps the realm's Date for one fixed instant while the node runs
  const RealDate = Date;
  const at = async (iso, fn) => { const fix = RealDate.parse(iso);
    class FD extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fix); } static now() { return fix; } }
    global.Date = FD; try { return await fn(); } finally { global.Date = RealDate; } };
  const T = require('./fixtures_tracking');
  const SID = 'site_northwind-erp-com';
  const GSC = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rp_site_gsc.json'), 'utf8'));
  const unmock = (...ns) => { for (const n of ns) delete store[n]; };
  const RP_LOADS = ['Load Rank Protect (Site)', 'Load RP Kill (Site)', 'Load Keyword State (Site)', 'RP State', 'RP Plan', 'Load RP Readings', 'Load Rank Decisions (RP)',
    'Load Google Events (RP)', 'RP GSC Requests', 'RP GSC Query', 'Load Ops Alerts (RP)', 'RP Ops Alert', 'Save RP Ops Alert', 'RP Ops Channels'];

  // ---- the weekly Site Tracker of fixtures_tracking (northwind-erp.com, UAE) up to Site Metrics, with one tracked search that fell 10 places ----
  const NOW = '2026-12-16T09:00:00.000Z';
  const siteRun = async () => {
    mock('Manual Run', { site_id: SID, on_demand: true, request_id: 'req-rp' });
    mock('Load Sites', T.sitesRows()); mock('Load Ladders', [{ json: {} }]); mock('Load Rank History', [{ json: {} }]); mock('Load Site Metrics', [{ json: {} }]);
    mock('Load Query History', [{ json: {} }]); mock('Load Content Log', [{ json: {} }]); mock('Load Check-ins', [{ json: {} }]);
    mock('Load Console Alerts', [{ json: { site_id: SID, domain: 'northwind-erp.com', kind: 'rank_fall', severity: 'high', subject: 'rank fall', summary: 'x', received_at: new Date(Date.now() - 2 * DAY).toISOString(), message_id: 'rf1', status: 'new', source: 'engine' } }]);
    const plan = await run('Site Plan', store['Load Query History']);
    mock('GSC Sites', T.gscSites()); const rp = await run('Resolve Properties', store['GSC Sites']);
    const gq = await run('GSC Requests', rp);
    mock('GSC Query', gq.map(q => T.gscResponse(q.json))); const pg = await run('Parse GSC', store['GSC Query']);
    const g = pg[0].json; const kw = (rp[0].json.tracked || [])[0].keyword;
    const tracked = (g.tracked || []).filter(t => t.keyword !== kw).concat([{ keyword: kw, position: 15.2, prev_position: 5.1, impressions: 600, prev_impressions: 700, clicks: 6, prev_clicks: 60, page: 'https://www.northwind-erp.com/erp-implementation-dubai/' }]);
    mock('Parse GSC', [{ json: { ...g, tracked } }]);
    return { plan, rp, gq, kw };
  };
  const tail = async () => {
    const sm = await run('Site Metrics', store['Parse GSC']);
    const bi = await run('Brief Input', sm);
    mock('Site Brief', [{ json: { error: 'model failed' } }]);
    const rep = await run('Site Report', bi);
    const cb = await run('Build Site Callback', [{ json: rep[0].json, binary: { ...rep[0].binary, pdf: { data: Buffer.from('%PDF-1.4 test').toString('base64'), fileName: 'x.pdf', mimeType: 'application/pdf' } } }]);
    return { sm: sm[0].json, bi: bi[0].json, html: rep[0].json.html, cb: cb[0].json };
  };
  const posAlerts = (m) => (m.alerts || []).filter(a => a.stat === 'position').map(a => a.keyword);

  await guard('RPS1 off and shadow change nothing', async () => {
    reset(); const SN = 'RPS1 rank protection off / shadow: Site Metrics, brief, report and callback byte-identical; on: held search without a position alert, brief line, callback field'; begin(SN); const check = mkCheck(SN);
    await at(NOW, async () => {
      const { plan, gq, kw } = await siteRun();
      check('Site Plan: a rank_fall row is never a Search Console notice (the notice list is empty)', (plan[0].json.console_alerts || []).length === 0, J(plan[0].json.console_alerts));
      check('the existing Search Console request list has no rank protection request (kinds as before, no rp_*)', gq.length > 0 && gq.every(q => !/^rp_/.test(String(q.json.kind || '')) && !q.json.rp), J([...new Set(gq.map(q => q.json.kind))]));
      unmock(...RP_LOADS);
      const none = await tail();
      check('the fixture has a position alert for the fallen search', posAlerts(none.sm).includes(kw), J(posAlerts(none.sm)));
      const held = { key: RST.stateKey(SID, kw, 2784), site_id: SID, domain: 'northwind-erp.com', keyword: kw, location_code: 2784, state: 'slipping', state_since: '2026-12-09T09:00:00Z', target_url: 'https://www.northwind-erp.com/erp-implementation-dubai/', earned: true, tier: 2 };
      const variant = async (mode, rpState) => { mock('Load Rank Protect (Site)', [{ json: { key: RST.siteKey(SID), site_id: SID, mode } }]); mock('Load Keyword State (Site)', [{ json: held }]);
        mock('RP State', [{ json: rpState }]); return tail(); };
      const off = await variant('off', { skip: true, reason: 'no website of this run has rank protection in shadow or on' });
      const shadow = await variant('shadow', { rp: true, site_id: SID, domain: 'northwind-erp.com', mode: 'shadow', visible: false, killed: false, rows: [held], changed: 1, open_decisions: 1, incident: '', held: [{ keyword: kw, location_code: 2784, state: 'slipping', page: held.target_url, since: held.state_since }], d0: [] });
      for (const [nm, v] of [['off', off], ['shadow', shadow]]) {
        check(nm + ': Site Metrics item byte-identical to a run with no rank protection data', J(v.sm) === J(none.sm), 'differs');
        check(nm + ': Brief Input (facts, so the prompt) byte-identical, no rp_rule key', J(v.bi) === J(none.bi) && !('rp_rule' in v.bi), J(Object.keys(v.bi)));
        check(nm + ': Site Report html byte-identical', v.html === none.html, 'differs');
        check(nm + ': callback byte-identical, no rank_protect key', J(v.cb) === J(none.cb) && !('rank_protect' in v.cb), J(Object.keys(v.cb)));
      }
      const on = await variant('on', { ...JSON.parse(J({ rp: true, site_id: SID, domain: 'northwind-erp.com', mode: 'on', visible: true, killed: false, rows: [held], changed: 1, open_decisions: 1, incident: '', held: [{ keyword: kw, location_code: 2784, state: 'slipping', page: held.target_url, since: held.state_since }], d0: [] })) });
      check('on: the held search has no position alert (C9.5); every other alert kept', !posAlerts(on.sm).includes(kw) && on.sm.alerts.length === none.sm.alerts.length - 1, J([posAlerts(on.sm), on.sm.alerts.length, none.sm.alerts.length]));
      const f = JSON.parse(on.bi.facts);
      check('on: the brief carries rank_protected_searches and the prompt line (never advise rewriting those pages)', Array.isArray(f.rank_protected_searches) && f.rank_protected_searches[0].search === kw && /never advise rewriting/.test(on.bi.rp_rule) && /^\n- /.test(on.bi.rp_rule), J([f.rank_protected_searches, on.bi.rp_rule]));
      check('on: callback rank_protect = { changed, open_decisions, incident }', J(on.cb.rank_protect) === J({ changed: 1, open_decisions: 1, incident: '' }), J(on.cb.rank_protect));
      mock('Load Keyword State (Site)', [{ json: { ...held, state: 'holding' } }]); const onHolding = await tail();
      check('on, the search holding (not held): its position alert stays', posAlerts(onHolding.sm).includes(kw), J(posAlerts(onHolding.sm)));
      const prompt = fs.readFileSync(path.join(ROOT, 'v5', 'prompts', 'site_brief.txt'), 'utf8');
      check("the prompt reads the line as {{ $json.rp_rule || '' }} at the end of a rule line (empty for off / shadow)", prompt.includes("- Keep the summary to 3-4 sentences.{{ $json.rp_rule || '' }}\n"), '');
    });
  });

  // ---- RP Plan ----
  const SITE = 'site_example-site-ae', DOM = 'example-site.ae', HOST = 'https://www.example-site.ae';
  const planItem = (o = {}) => ({ site_id: SITE, domain: DOM, country: 'United Arab Emirates', location_code: 2784, keywords: 'erp partner dubai, erp support uae', ...o });
  const rungs = () => { const out = []; for (let i = 0; i < 30; i++) out.push({ ladder_id: 'lad_' + Math.floor(i / 5), domain: DOM, head_keyword: 'erp software uae', keyword: 'erp software uae option ' + i, rung: 4, status: 'published',
    target_url: HOST + '/erp-' + i, location_code: 2784, page_exists: true }); return out; };
  const planMocks = (o = {}) => {
    mock('Site Plan', [{ json: planItem(o.site) }].concat(o.extraPlans || []));
    mock('Resolve Properties', [{ json: { site_id: SITE, gsc_connected: true, gsc_property: 'sc-domain:' + DOM } }]);
    mock('Load Rank Protect (Site)', [{ json: { key: RST.siteKey(SITE), site_id: SITE, mode: o.mode || 'on' } }]);
    if (o.killed) unmock('Load RP Kill (Site)'); else mock('Load RP Kill (Site)', [{ json: {} }]);
    mock('Load Ladders', (o.rungs || rungs()).map(j => ({ json: j })));
    mock('Load Monitors (Site)', [{ json: { site_id: SITE, domain: DOM, competitors: '' } }]);
    mock('Load Keyword State (Site)', items(o.states || []));
    mock('Load Rank History', items(o.hist || []));
  };
  await guard('RPS2 RP Plan', async () => {
    reset(); const SN = 'RPS2 RP Plan: earned first, alpha-3, gscRange, rp_q / rp_p / rp_site, cap 25 of the protected searches, no market = skipped with a reason'; begin(SN); const check = mkCheck(SN);
    await at(NOW, async () => {
      const earnedKw = ['erp software uae option 29', 'erp software uae option 27'];
      planMocks({ states: earnedKw.map(k => ({ key: RST.stateKey(SITE, k, 2784), site_id: SITE, keyword: k, location_code: 2784, earned: true, site_position: 40 })),
        hist: [{ domain: DOM, keyword: 'erp software uae option 3', position: 4, checked_at: new Date(Date.now() - 5 * DAY).toISOString(), device: 'desktop' }],
        rungs: rungs().concat([{ ladder_id: 'lad_x', domain: DOM, head_keyword: 'erp software uae', keyword: 'erp software abu dhabi', rung: 4, status: 'published', target_url: HOST + '/erp-ad', location_code: '', page_exists: true }]) });
      mock('Site Plan', [{ json: planItem({ location_code: '' }) }]);
      const noLoc = await run('RP Plan', [{ json: {} }]);
      check('a search with no market (no location on the rung nor the site) is skipped with a plain reason, never guessed', noLoc[0].json.skipped.some(x => x.keyword === 'erp software abu dhabi' && /no market/.test(x.reason)), J(noLoc[0].json.skipped));
      mock('Site Plan', [{ json: planItem() }]);
      const p = (await run('RP Plan', [{ json: {} }]))[0].json;
      const range = RST.gscRange(new Date().toISOString());
      check('one item for the RP site, mode on, visible', p.rp && p.mode === 'on' && p.visible === true && !p.killed, J(p));
      check('the earned searches come first, then the best recent position (#4 from the live history)', p.searches[0].earned && p.searches[1].earned && earnedKw.includes(p.searches[0].keyword) && p.searches[2].keyword === 'erp software uae option 3', J(p.searches.slice(0, 4).map(s => [s.keyword, s.earned])));
      check('32 protected searches (30 rungs + 2 own keywords), at most 25 with Search Console', p.searches.length === 32 && p.searches.filter(s => s.gsc).length === 25 && p.searches.slice(0, 25).every(s => s.gsc), J([p.searches.length, p.searches.filter(s => s.gsc).length]));
      // F-TRK L1 (C1.1): a rung with no market of its own is refused with the reason even when the website has one (the Rank Tracker never reads it
      // in the website's market either); before the fix it was read in the website's market (33 searches)
      check('L1: the rung with no market of its own is NOT read in the website\'s market: skipped with a plain reason', !p.searches.some(x => x.keyword === 'erp software abu dhabi')
        && (p.skipped || []).some(x => x.keyword === 'erp software abu dhabi' && /no market is stored on its ladder/.test(x.reason)), J(p.skipped));
      check('alpha-3 are for 2784 (Search Console\'s own lower-case code); range = RST.gscRange(now) (73 days ending 3 days ago)', p.searches.every(s => s.alpha3 === 'are') && J(p.range) === J(range), J([p.range, range]));
      const q = p.requests.filter(r => r.rp_kind === 'rp_q'), pp = p.requests.filter(r => r.rp_kind === 'rp_p'), ss = p.requests.filter(r => r.rp_kind === 'rp_site');
      check('rp_q per Search Console search (date x page, query + country filters, final data, the range)', q.length === 25 && q.every(r => J(r.body.dimensions) === J(['date', 'page']) && r.body.dataState === 'final' && r.body.startDate === range.start && r.body.endDate === range.end
        && r.body.dimensionFilterGroups[0].filters.some(f => f.dimension === 'country' && f.expression === 'are') && r.body.dimensionFilterGroups[0].filters.some(f => f.dimension === 'query' && f.operator === 'equals')), J(q[0]));
      check('rp_p per target page and market (date, page + country), rp_site once per market', pp.length === 24 && pp.every(r => J(r.body.dimensions) === J(['date'])) && ss.length === 1 && J(ss[0].body.dimensionFilterGroups[0].filters) === J([{ dimension: 'country', operator: 'equals', expression: 'are' }]), J([pp.length, ss.length]));
      check('requests go to the property\'s searchAnalytics/query', p.requests.every(r => r.url === 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent('sc-domain:' + DOM) + '/searchAnalytics/query'), p.requests[0].url);
      const fl = await run('RP GSC Requests', [{ json: {} }]);
      check('RP GSC Requests: one item per request, in order', fl.length === p.requests.length && fl.every((x, i) => x.json.req_key === p.requests[i].req_key), J(fl.length));
      planMocks({ mode: 'off' });
      const off = await run('RP Plan', [{ json: {} }]);
      check('an off site is not planned (skip with the reason)', off.length === 1 && off[0].json.skip && /shadow or on/.test(off[0].json.reason), J(off[0].json));
      const offReq = await run('RP GSC Requests', [{ json: {} }]);
      check('off: no rank protection Search Console request', offReq.length === 1 && offReq[0].json.skip, J(offReq[0].json));
      planMocks({ mode: 'shadow' });
      const sh = (await run('RP Plan', [{ json: {} }]))[0].json;
      check('shadow plans and reads like on (states are computed), but is not visible', sh.rp && sh.mode === 'shadow' && sh.visible === false && sh.requests.length === p.requests.length, J([sh.mode, sh.visible]));
      // F-TRK M1 / L5 (review): a paused website and a paused / archived / stopped ladder have no protected searches (RPC.site, the Rank Tracker's rule)
      planMocks({ mode: 'shadow' }); mock('Load Sites', [{ json: { site_id: SITE, domain: DOM, status: 'paused' } }]);
      const ps = (await run('RP Plan', [{ json: {} }]))[0].json;
      check('M1: a paused website: no protected search, no Search Console request, the reason said', ps.rp && ps.paused === true && ps.searches.length === 0 && ps.requests.length === 0
        && (ps.skipped || []).some(x => /website is paused/.test(x.reason)), J({ paused: ps.paused, n: ps.searches.length, skipped: ps.skipped }));
      unmock('Load Sites');   // the next cases read the website as active again
      for (const st of ['paused', 'archived', 'stopped']) {
        planMocks({ mode: 'shadow' }); mock('Load Ladder Settings (Site)', [{ json: { ladder_id: 'lad_0', status: st } }, { json: { ladder_id: 'lad_1', status: 'active' } }]);
        const pl = (await run('RP Plan', [{ json: {} }]))[0].json;
        check('M1 / L5: a ' + st + ' ladder (seo_ladder_settings): its 5 rungs are not protected, the others are, the reason said', pl.searches.length === 27 && !pl.searches.some(x => x.ladder_id === 'lad_0')
          && pl.ladders_off.some(x => x.ladder_id === 'lad_0' && x.status === st) && pl.skipped.some(x => x.ladder_id === 'lad_0' && new RegExp('ladder is ' + st).test(x.reason)), J({ n: pl.searches.length, off: pl.ladders_off }));
      }
      // M2: an own keyword that is a government portal query is dropped by the fit gate (the B-G3 rule Site Plan uses), as the stored rungs are
      planMocks({ mode: 'shadow', site: { keywords: 'erp partner dubai, emaratax login' } });
      const cg = (await run('RP Plan', [{ json: {} }]))[0].json;
      check('M2: the own keyword "emaratax login" (a government portal) is set aside by the fit gate, "erp partner dubai" is kept', !cg.searches.some(x => x.keyword === 'emaratax login') && cg.searches.some(x => x.keyword === 'erp partner dubai')
        && (cg.set_aside || []).includes('emaratax login'), J({ set_aside: cg.set_aside, watch: cg.searches.filter(x => x.src === 'watch').map(x => x.keyword) }));
    });
  });

  // ---- RP State on real Search Console answers ----
  const TA = 'https://www.techand.ai', TSID = 'site_techand-ai';
  const P0 = TA + '/insights/is-microsoft-dynamics-365-an-erp-system', P1 = TA + '/ms-365-erp-uae';
  const siteRowsTo = (end, from) => { const out = []; for (let d = from; d <= end; d = add(d, 1)) out.push({ keys: [d], clicks: 2, impressions: 120, ctr: 0.0167, position: 30 }); return out; };
  // one search of techand.ai in the UAE through RP State: the plan item, its requests and Search Console's answers (rows up to the range end)
  const stateRun = async (now, o) => {
    const range = RST.gscRange(now); const kw = o.keyword; const key = RST.stateKey(TSID, kw, 2784);
    const c = { keyword: kw, location_code: 2784, ladder_id: 'lad_mvjsa7995bsr', rung: o.rung || 2, target_url: o.target, src: 'ladder', state_key: key, earned: false, alpha3: 'are', gsc: o.gsc !== false };
    const reqs = c.gsc ? [{ rp: true, rp_kind: 'rp_q', req_key: 'q|' + key, site_id: TSID, url: 'x', body: {} }, { rp: true, rp_kind: 'rp_site', req_key: 's|are', site_id: TSID, url: 'x', body: {} }] : [];
    mock('RP Plan', [{ json: { rp: true, site_id: TSID, domain: 'techand.ai', country: 'United Arab Emirates', location_code: 2784, mode: o.mode || 'shadow', killed: !!o.killed, visible: (o.mode || 'shadow') === 'on',
      gsc_connected: true, range, searches: [c], requests: reqs, ladders: [{ ladder_id: 'lad_mvjsa7995bsr', domain: 'techand.ai', keyword: kw, rung: c.rung, target_url: o.target, published_at: o.published || '', status: 'published', page_exists: true }] } }]);
    mock('RP GSC Requests', reqs.length ? reqs.map(j => ({ json: j })) : [{ json: { skip: true } }]);
    if (reqs.length) mock('RP GSC Query', [{ json: o.q_answer || { rows: o.q_rows.filter(r => r.keys[0] <= range.end) } }, { json: o.site_answer || { rows: siteRowsTo(range.end, range.start) } }]); else unmock('RP GSC Query');
    mock('Load Keyword State (Site)', items(o.prev ? [o.prev] : []));
    mock('Load RP Readings', items((o.readings || []).filter(r => r.checked_at.slice(0, 10) <= now.slice(0, 10))));
    mock('Load Rank History', items((o.live || []).filter(r => r.checked_at.slice(0, 10) <= now.slice(0, 10))));
    mock('Load Rank Decisions (RP)', items([])); mock('Load Google Events (RP)', items(o.events || [])); mock('Load Rank Protect (Site)', items([]));
    for (const n of ['Load Content Log', 'Load Index Pages (Site)', 'Load Page Watch (Site)', 'Load Console Alerts', 'Load Pages (Site)']) mock(n, items([]));
    return (await at(now, () => run('RP State', [{ json: {} }])))[0].json;
  };
  // the weekly runs: the stored row is what the last run upserted (changed rows only), so an unchanged week keeps the stored row
  const weekly = async (days, o) => { let prev = o.prev || null; const out = [];
    for (const d of days) { const s = await stateRun(d + 'T09:00:00.000Z', { ...o, prev }); const row = s.rows[0] || prev; out.push({ day: d, s, row }); if (s.rows[0]) prev = s.rows[0]; }
    return out; };
  const fmt = (out) => out.map(w => w.day.slice(5) + ' ' + (w.row ? w.row.state + (w.row.hold_reason ? '(' + w.row.hold_reason + ')' : '') + ' g=' + w.row.g_position + '/' + w.row.g_impressions : '-') + (w.s.rows.length ? '' : ' (unchanged)')).join(' | ');

  await guard('RPS3 real Search Console answers', async () => {
    reset(); const SN = 'RPS3 RP State reads the real Search Console answers (techand.ai, UAE, 2026-12-15) into the same figure as the kit'; begin(SN); const check = mkCheck(SN);
    const now = '2026-12-16T09:00:00.000Z'; const range = RST.gscRange(now);
    for (const kw of ['dynamics crm partner in uae', 'microsoft dynamics erp']) {
      const q_rows = GSC.queries[kw].rows; const target = kw === 'microsoft dynamics erp' ? P0 : TA + '/dynamics-crm-partner-uae';
      const s = await stateRun(now, { keyword: kw, target, q_rows, published: '2026-08-01' });
      const g = RST.google({ q_rows: q_rows.filter(r => r.keys[0] <= range.end), p_rows: null, site_rows: siteRowsTo(range.end, range.start), target_url: target, domain: 'techand.ai', end: range.end });
      const row = s.rows[0] || {};
      console.log('      ' + kw + ': ' + J({ state: row.state, g_position: row.g_position, g_impressions: row.g_impressions, g_days: row.g_days, strength: g.strength, cur: g.windows.cur.impressions }));
      check(kw + ': one row, Google read (' + q_rows.length + ' real rows), the figure the kit computes from the same answer', s.rows.length === 1 && g.read && Number(row.g_impressions) === g.windows.cur.impressions && row.g_position !== '' && row.g_position != null, J([row.g_impressions, g.windows.cur.impressions, row.g_position]));
      check(kw + ': the row carries exactly the seo_keyword_state columns, mode shadow', J(Object.keys(row)) === J(RST.COLS) && row.mode === 'shadow', J(Object.keys(row)));
    }
    const err = await stateRun(now, { keyword: 'microsoft dynamics erp', target: P0, q_rows: [], q_answer: { error: { code: 500, message: 'backend' } } });
    check('an error answer is unread: no Google figure (never "no impressions") and no row for a search nothing else measured', err.rows.length === 0 && err.unmeasured === 1, J([err.rows.length, err.unmeasured]));
  });

  await guard('RPS4 ms 365 erp replay', async () => {
    reset(); const SN = 'RPS4 PRODUCTION REPLAY through RP State: techand "ms 365 erp" (UAE, real Search Console rows, live readings 30, 39, -1, 0, 32, 0, 5, 0, 0) never slipping or lost'; begin(SN); const check = mkCheck(SN);
    const live = [['2026-10-25', 30], ['2026-10-29', 39], ['2026-11-05', -1], ['2026-11-08', 0], ['2026-11-12', 32], ['2026-11-19', 0], ['2026-11-26', 5], ['2026-12-03', 0], ['2026-12-10', 0]]
      .map(([d, p]) => ({ domain: 'techand.ai', keyword: 'ms 365 erp', checked_at: d + 'T08:00:00Z', position: p, url: p > 0 ? P0 : '', device: 'desktop' }));
    const days = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-16', '2026-12-23', '2026-12-30'];
    const out = await weekly(days, { keyword: 'ms 365 erp', target: P1, q_rows: GSC.queries['ms 365 erp'].rows, published: '2026-10-28', live });
    console.log('      ms 365 erp through the node: ' + fmt(out));
    check('every weekly run has a row; never slipping or lost, never a card (tier < 2)', out.every(w => w.row) && out.every(w => !RST.fell(w.row.state) && Number(w.row.tier) < 2), fmt(out));
    check('never earned (live readings never count)', out.every(w => w.row.earned === false || w.row.earned === 'false'), '');
  });

  await guard('RPS5 fall replay', async () => {
    reset(); const SN = 'RPS5 a fall replayed through RP State: "microsoft dynamics erp" (real rows at about 16, then 16 places worse) reaches slipping'; begin(SN); const check = mkCheck(SN);
    const MDE = GSC.queries['microsoft dynamics erp'].rows.map(r => ({ ...r, keys: [r.keys[0], P0] }));
    const before = MDE.concat(MDE.map(r => ({ ...r, keys: [add(r.keys[0], -42), P0] })));
    const after = []; for (let k = 0; k < 3; k++) for (const r of MDE.filter(x => x.keys[0] >= '2026-11-27')) { const d = add(r.keys[0], 17 + k * 17); if (d >= '2026-12-14') after.push({ ...r, keys: [d, P0], position: r.position + 16, impressions: Math.max(1, Math.round(r.impressions * 0.6)) }); }
    const tops = (us) => J([...['erp-a.ae', 'erp-b.com', 'erp-c.ae'], ...(us ? ['techand.ai'] : []), 'microsoft.com', 'oracle.com', 'sap.com', 'erp-d.com', 'erp-e.ae', 'erp-f.com'].slice(0, 10).map(d => ({ domain: d })));
    const topsAfter = J(['new-rival.ae', 'erp-a.ae', 'other-new.com', 'erp-b.com', 'erp-c.ae', 'microsoft.com', 'oracle.com', 'sap.com', 'erp-d.com', 'erp-e.ae'].map(d => ({ domain: d })));
    const readings = [['2026-11-20', 17, tops(true)], ['2026-11-27', 15, tops(true)], ['2026-12-04', 16, tops(true)], ['2026-12-11', 14, tops(true)], ['2026-12-18', 31, topsAfter], ['2026-12-25', 33, topsAfter], ['2027-01-01', 34, topsAfter], ['2027-01-08', 32, topsAfter]]
      .map(([d, p, t]) => ({ key: RST.readingKey(TSID, 'microsoft dynamics erp', 2784, d), site_id: TSID, domain: 'techand.ai', keyword: 'microsoft dynamics erp', location_code: 2784, checked_at: d + 'T08:00:00Z', site_position: p, site_url: P0, target_url: P0, target_position: p, n: 60, clean: true, src: 'queue', top10_json: t }));
    const out = await weekly(['2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31', '2027-01-07', '2027-01-14'], { keyword: 'microsoft dynamics erp', target: P0, rung: 3, q_rows: before.concat(after), published: '2026-08-01', readings });
    console.log('      microsoft dynamics erp through the node: ' + fmt(out));
    check('before the fall: earned, holding or climbing', out[0].row && (out[0].row.earned === true) && ['holding', 'climbing'].includes(out[0].row.state), fmt(out));
    const first = out.findIndex(w => w.row && w.row.state === 'slipping');
    check('the fall from 2026-12-14 reaches slipping within 4 weekly runs', first >= 1 && first <= 4, fmt(out));
  });

  await guard('RPS6 writes', async () => {
    reset(); const SN = 'RPS6 changed rows only, exact columns; shadow writes no alert row; on: one D0 ops alert per website per week; a stale answer is not read'; begin(SN); const check = mkCheck(SN);
    const now = '2026-12-16T09:00:00.000Z';
    const o = { keyword: 'dynamics crm partner in uae', target: TA + '/dynamics-crm-partner-uae', q_rows: GSC.queries['dynamics crm partner in uae'].rows, published: '2026-08-01' };
    const s1 = await stateRun(now, o);
    const kr = await run('Keyword State Rows', [{ json: s1 }]);
    check('Keyword State Rows: one row, exactly the seo_keyword_state columns in order, numbers are numbers or null', kr.length === 1 && J(Object.keys(kr[0].json)) === J(RST.COLS) && ['location_code', 'rung', 'g_position'].every(c => kr[0].json[c] === null || typeof kr[0].json[c] === 'number') && typeof kr[0].json.earned === 'boolean', J(kr[0].json));
    // the kit settles a first-seen row on the next step (a first reading of a displaced page holds once): the run after that, on the same
    // evidence, must change nothing
    const s1b = await stateRun(now, { ...o, prev: s1.rows[0] }); const base = s1b.rows[0] || s1.rows[0];
    const s2 = await stateRun(now, { ...o, prev: base });
    check('a run on the same evidence as the stored row changes nothing: no row to upsert', s1.changed === 1 && s2.changed === 0 && s2.rows.length === 0 && s2.computed === 1, J([s1.changed, s1b.changed, s2.changed, s2.computed, s2.rows[0] ? RST.COLS.filter(c => c !== 'updated_at' && String(base[c] == null ? '' : base[c]).trim() !== String(s2.rows[0][c] == null ? '' : s2.rows[0][c]).trim()).map(c => [c, base[c], s2.rows[0][c]]) : []]));
    const kr2 = await run('Keyword State Rows', [{ json: s2 }]);
    check('... and Keyword State Rows hands the upsert nothing (skip)', kr2.length === 1 && kr2[0].json.skip, J(kr2[0].json));
    // RP phase 8 L2: shadow -> on on the same evidence rewrites the row (its mode) but nothing the client sees changed: changed 0, the row written
    const s3 = await stateRun(now, { ...o, prev: base, mode: 'on' });
    check('RP phase 8 L2: shadow -> on with no state change: the row is rewritten (its mode) but rank_protect.changed counts 0 client-visible changes',
      s3.rows.length === 1 && s3.rows[0].mode === 'on' && s3.changed === 0 && s1.changed === 1, J([s3.rows.length, s3.changed, s3.rows[0] && s3.rows[0].mode]));
    // stale: Search Console's own rows for the market stop 10 days before the range end
    const range = RST.gscRange(now);
    const st = await stateRun(now, { ...o, site_answer: { rows: siteRowsTo(add(range.end, -10), range.start) } });
    const sr = st.rows[0] || {};
    check('a stale answer (the market\'s latest day 10 days before the end) is "not read this week": no Google figure, never "no impressions", no fall', st.stale === 1 && (sr.g_impressions === '' || sr.g_impressions == null) && !RST.fell(sr.state), J([st.stale, sr.state, sr.g_impressions]));
    const st2 = await stateRun(now, { ...o, site_answer: { rows: [] } });
    check('the market with no row at all is not read either', st2.stale === 1, J(st2.stale));
    // D0 ops alert
    const d0 = { rp: true, site_id: TSID, domain: 'techand.ai', mode: 'shadow', visible: false, killed: false, rows: [], d0: [{ keyword: 'ms 365 erp', location_code: 2784, g_position: 9, site_position: 0 }] };
    mock('RP State', [{ json: d0 }]); mock('Load Ops Alerts (RP)', items([]));
    const a0 = await run('RP Ops Alert', [{ json: {} }]);
    check('shadow: no ops alert row', a0.length === 1 && a0[0].json.skip, J(a0[0].json));
    mock('RP State', [{ json: { ...d0, mode: 'on', visible: true } }]);
    const a1 = await run('RP Ops Alert', [{ json: {} }]);
    const OPS = require('./table_cols.json').OPS_ALERTS;
    check('on: one row with exactly the seo_ops_alerts columns, pending, booked for the sweep', a1.length === 1 && J(Object.keys(a1[0].json).sort()) === J([...OPS].sort()) && a1[0].json.delivered === 'pending' && a1[0].json.mode === 'rank_protect' && a1[0].json.severity === 'high', J(a1[0].json));
    mock('Load Ops Alerts (RP)', [{ json: { ...a1[0].json, last_seen_at: new Date().toISOString() } }]);
    const a2 = await run('RP Ops Alert', [{ json: {} }]);
    check('a second run the same week writes no second alert', a2.length === 1 && a2[0].json.skip, J(a2[0].json));
    mock('Load Ops Alerts (RP)', [{ json: { ...a1[0].json, last_seen_at: new Date(Date.now() - 8 * DAY).toISOString() } }]);
    const a3 = await run('RP Ops Alert', [{ json: {} }]);
    check('the next week: the same row again (same key, counted)', a3.length === 1 && a3[0].json.alert_key === a1[0].json.alert_key && Number(a3[0].json.count) === 2, J(a3[0].json));
    mock('Load Ops Alerts (RP)', [{ json: { error: 'table missing' } }]);
    const a4 = await run('RP Ops Alert', [{ json: {} }]);
    check('an unreadable alert table: nothing written', a4[0].json.skip, J(a4[0].json));
    // fix-kit2 L-5: the node that turns rank protection failures into alerts fails itself: one alert row says so (never silent)
    mock('Load Ops Alerts (RP)', items([])); mock('RP State', [{ json: { rp: true, get visible() { throw new Error('injected alert failure'); }, d0: [{ keyword: 'x' }] } }]);
    const a5 = await run('RP Ops Alert', [{ json: {} }]);
    check('fix-kit2 L-5: RP Ops Alert failing itself writes ONE seo_ops_alerts row (rank-protect-failed|site-tracker|<Monday>, high, pending, the error named), exactly the table columns',
      a5.length === 1 && /^rank-protect-failed\|site-tracker\|\d{4}-\d{2}-\d{2}$/.test(a5[0].json.alert_key) && a5[0].json.severity === 'high' && a5[0].json.delivered === 'pending'
      && /injected alert failure/.test(a5[0].json.message) && J(Object.keys(a5[0].json).sort()) === J([...OPS].sort()), J(a5[0].json));
    mock('RP Ops Alert', a1); mock('Save RP Ops Alert', a1);
    const ch = await run('RP Ops Channels', [{ json: {} }]);
    check('no alert webhook configured (placeholder): recorded, not posted', ch[0].json.send_webhook === false && ch[0].json.alerts === 1, J(ch[0].json));
  });

  await guard('RPS7 kill switch', async () => {
    reset(); const SN = 'RPS7 kill switch (G5): no rank protection Search Console request, nothing computed or written, stored holds kept, RP-on callback says nothing changed'; begin(SN); const check = mkCheck(SN);
    await at(NOW, async () => {
      planMocks({ killed: true });
      const p = (await run('RP Plan', [{ json: {} }]))[0].json;
      check('killed (rp:kill unread): the site is listed, no search planned, no request', p.rp && p.killed === true && p.searches.length === 0 && p.requests.length === 0, J([p.killed, p.searches.length, p.requests.length]));
      mock('Load RP Kill (Site)', [{ json: { key: 'rp:kill', value: 'on' } }]);
      const pk = (await run('RP Plan', [{ json: {} }]))[0].json;
      check('killed (rp:kill row on record): the same', pk.killed === true && pk.requests.length === 0, J(pk.killed));
      const rq = await run('RP GSC Requests', [{ json: {} }]);
      check('no rank protection Search Console request', rq.length === 1 && rq[0].json.skip, J(rq[0].json));
      const stored = { key: RST.stateKey(SITE, 'erp software uae option 1', 2784), site_id: SITE, keyword: 'erp software uae option 1', location_code: 2784, state: 'lost', tier: 2, target_url: HOST + '/erp-1', state_since: '2026-12-01' };
      mock('Load Keyword State (Site)', [{ json: stored }]); mock('Load Rank Protect (Site)', [{ json: { key: RST.siteKey(SITE), site_id: SITE, mode: 'on' } }]);
      const s = (await run('RP State', [{ json: {} }]))[0].json;
      check('RP State: nothing computed, no row; the stored hold is still reported (open decision kept)', s.killed && s.rows.length === 0 && s.computed === 0 && s.open_decisions === 1 && s.held.length === 1 && s.held[0].state === 'lost', J(s));
      const kr = await run('Keyword State Rows', [{ json: s }]);
      check('nothing written to seo_keyword_state', kr.length === 1 && kr[0].json.skip, J(kr[0].json));
      mock('RP State', [{ json: { ...s, d0: [{ keyword: 'x', g_position: 3, site_position: 0 }] } }]); mock('Load Ops Alerts (RP)', items([]));
      const a = await run('RP Ops Alert', [{ json: {} }]);
      check('no D0 ops alert while killed', a[0].json.skip, J(a[0].json));
      mock('RP State', [{ json: s }]);
      const cb = await run('Build Site Callback', [{ json: { site_id: SITE, domain: DOM, stage: 'site_tracker' } }]);
      check('the RP-on callback says nothing changed (changed 0, the stored open decision, no incident)', J(cb[0].json.rank_protect) === J({ changed: 0, open_decisions: 1, incident: '' }), J(cb[0].json.rank_protect));
    });
  });

  await guard('RPS8 wiring', async () => {
    reset(); const SN = 'RPS8 wiring: the chain between the query rows and Trend Rows on every path, before Brief Input; writes seo_keyword_state and seo_ops_alerts only; gate_lint pairs RP Plan'; begin(SN); const check = mkCheck(SN);
    const w = wf('SEO_Agent_Site_Tracker.json'); const C = w.connections; const byName = Object.fromEntries(w.nodes.map(n => [n.name, n]));
    const outs = (n, i = 0) => (((C[n] || {}).main || [])[i] || []).map(t => t.node);
    check('Save Query Rows and Any Query Rows? (no rows) both lead to RP Plan, not Trend Rows', J(outs('Save Query Rows')) === J(['RP Plan']) && J(outs('Any Query Rows?', 1)) === J(['RP Plan']), J([outs('Save Query Rows'), outs('Any Query Rows?', 1)]));
    // every path from RP Plan reaches Trend Rows, and nothing in the chain leaves it elsewhere
    const chain = new Set(); const stack = ['RP Plan']; let leaks = [];
    while (stack.length) { const n = stack.pop(); if (chain.has(n) || n === 'Trend Rows') continue; chain.add(n); const all = ((C[n] || {}).main || []).flat().map(t => t.node);
      if (!all.length) leaks.push(n); for (const m of all) stack.push(m); }
    check('every node of the chain leads on (no dead end) and the chain ends only at Trend Rows', leaks.length === 0 && chain.size >= 20, J([leaks, [...chain]]));
    const ifs = [...chain].filter(n => byName[n].type === 'n8n-nodes-base.if');
    check('every IF of the chain has both branches wired (the false branch carries on)', ifs.every(n => outs(n, 0).length && outs(n, 1).length), J(ifs.map(n => [n, outs(n, 0), outs(n, 1)])));
    const writes = [...chain].filter(n => byName[n].type === 'n8n-nodes-base.dataTable' && ['upsert', 'insert', 'update'].includes(byName[n].parameters.operation)).map(n => [n, byName[n].parameters.dataTableId.value]);
    check('the chain writes only seo_keyword_state (upsert on key) and seo_ops_alerts', writes.length === 3 && writes.every(([, t]) => t === 'seo_keyword_state' || t === 'seo_ops_alerts')
      && byName['Save Keyword State'].parameters.filters.conditions[0].keyName === 'key', J(writes));
    const http = [...chain].filter(n => byName[n].type === 'n8n-nodes-base.httpRequest');
    check('its own Search Console node (googleApi credential, retry rule) and the alert POST (fullResponse)', J(http.sort()) === J(['Post RP Alert', 'RP GSC Query']) && byName['RP GSC Query'].credentials.googleApi && byName['RP GSC Query'].retryOnFail
      && byName['Post RP Alert'].parameters.options.response.response.fullResponse === true, J(http));
    check('RP Plan / RP State run once (executeOnce); the readings load runs once per RP site (filtered by site_id, 120 days)', byName['RP Plan'].executeOnce && byName['RP State'].executeOnce && !byName['Load RP Readings'].executeOnce
      && J(byName['Load RP Readings'].parameters.filters.conditions.map(c => [c.keyName, c.condition])) === J([['site_id', 'eq'], ['checked_at', 'gte']]), '');
    // head: the switch, the kill switch and the stored states are loaded before Site Plan (Site Metrics reads them)
    let n = 'Load Watch Cache (Site)'; const head = []; for (let i = 0; i < 8; i++) { n = outs(n)[0]; head.push(n); }
    check('head loads: Load Watch Cache -> Load Index Pages -> Load Cycles -> Load Rank Protect -> Load RP Kill -> Ensure Keyword State Table -> Load Keyword State -> Load Ladder Settings (F-TRK M1) -> Site Plan', J(head) === J(['Load Index Pages (Site)', 'Load Cycles', 'Load Rank Protect (Site)', 'Load RP Kill (Site)', 'Ensure Keyword State Table (Site)', 'Load Keyword State (Site)', 'Load Ladder Settings (Site)', 'Site Plan']), J(head));
    check('Load Ladder Settings (Site) reads seo_ladder_settings once, continues on error and always outputs', byName['Load Ladder Settings (Site)'].parameters.dataTableId.value === 'seo_ladder_settings'
      && byName['Load Ladder Settings (Site)'].onError === 'continueRegularOutput' && byName['Load Ladder Settings (Site)'].alwaysOutputData === true && byName['Load Ladder Settings (Site)'].executeOnce === true, J(byName['Load Ladder Settings (Site)']).slice(0, 300));
    // F-TRK M3 (G2): every RP Code node of the chain is isolated (one explicit "not read this week" item, onError as the second net) and every IF
    // sends such an item down its "nothing to do" branch, so no RP failure can fail the site report
    const WRAP = '// F-TRK (review M3): rank protection is isolated';
    const rpCode = [...chain].filter(x => byName[x].type === 'n8n-nodes-base.code');
    check('M3: every RP Code node of the chain is isolated (try / catch to an rp_error item + onError continue)', rpCode.length === 7 && rpCode.every(x => byName[x].parameters.jsCode.startsWith(WRAP) && /catch \(__rpErr\)/.test(byName[x].parameters.jsCode)
      && byName[x].onError === 'continueRegularOutput'), J(rpCode.map(x => [x, byName[x].onError, byName[x].parameters.jsCode.slice(0, 40)])));
    check('M3: every RP IF reading skip also routes an error item to its "nothing to do" branch', ['Any RP Sites?', 'Any RP GSC?', 'Any Keyword State Rows?', 'Any RP Ops Alert?'].every(x => byName[x].parameters.conditions.conditions[0].leftValue === '={{ !$json.skip && !$json.error }}'), '');
    // before Brief Input: Trend Rows -> ... -> Save Sites -> Brief Input
    const reach = (from, to) => { const seen = new Set(); const st = [from]; while (st.length) { const x = st.pop(); if (x === to) return true; if (seen.has(x)) continue; seen.add(x); for (const m of ((C[x] || {}).main || []).flat()) st.push(m.node); } return false; };
    check('RP State runs before Brief Input and Build Site Callback (both reachable from it)', reach('RP State', 'Brief Input') && reach('RP State', 'Build Site Callback'), '');
    const gp = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate_pairs.json'), 'utf8'));
    check('gate_lint: RP Plan reads Load Ladders through FITR.rungs (paired)', JSON.stringify(gp).includes('SEO Agent \\u2014 Site Tracker / RP Plan') || J(gp).includes('Site Tracker / RP Plan'), '');
    const main = wf('SEO_Agent_v4.json');
    check('the main workflow has no rank protection node', !main.nodes.some(x => /^RP |Keyword State/.test(x.name)), '');
  });
  // F-TRK (2026-12-16, review M3, CONTRACTS G2): an RP failure in the Site Tracker never fails or changes the site report
  await guard('RPS10 rank protection failure isolation', async () => {
    reset(); const SN = 'RPS10 M3 isolation: a failing RP node is one "not read this week" item; one failing website leaves the others\' states; the site report and callback stay byte-identical; one ops alert row'; begin(SN); const check = mkCheck(SN);
    const now = '2026-12-16T09:00:00.000Z';
    // per website: RP State on the real techand answers, then a second website whose plan item throws when read
    const good = await stateRun(now, { keyword: 'microsoft dynamics erp', target: P0, q_rows: GSC.queries['microsoft dynamics erp'].rows });
    check('the base run computes a state for the good website', good.rp && good.site_id === TSID, J(good).slice(0, 200));
    const A = store['RP Plan'][0].json; const B = { ...A, site_id: 'site_bad-example', domain: 'bad.example' };
    Object.defineProperty(B, 'skipped', { enumerable: false, get() { throw new Error('injected failure in one website'); } });
    mock('RP Plan', [{ json: A }, { json: B }]);
    const two = (await at(now, () => run('RP State', [{ json: {} }]))).map(i => i.json);
    const gA = two.find(x => x.site_id === TSID) || {}, gB = two.find(x => x.site_id === 'site_bad-example') || {};
    check('per website: the good website keeps its state item (byte-identical to the run alone); the failing one is a not-read item (rp_error, no rp, no rows)', J(gA) === J(good)
      && gB.rp_failed === true && !gB.rp && /injected failure/.test(gB.rp_error) && (gB.rows || []).length === 0 && /not read this week for bad\.example/.test(gB.reason), J(two.map(x => [x.site_id, x.rp, x.rp_error])));
    mock('RP State', two.map(j => ({ json: j })));
    const ksr = (await run('Keyword State Rows', [{ json: {} }])).map(i => i.json);
    check('Keyword State Rows writes the good website\'s rows only', ksr.every(r => r.site_id === TSID || r.skip), J(ksr.map(r => r.site_id || r.reason)));
    // the whole node: a throw outside the per-website guard is one explicit item, never a failed run
    const bad = {}; Object.defineProperty(bad, 'rp', { enumerable: false, get() { throw new Error('injected node failure'); } });
    mock('RP Plan', [{ json: bad }]);
    const whole = (await at(now, () => run('RP State', [{ json: {} }]))).map(i => i.json);
    check('the whole RP State node failing: one item { skip, rp_error, rp_node } (the IF sends it on to Trend Rows)', whole.length === 1 && whole[0].skip === true && /injected node failure/.test(whole[0].rp_error) && whole[0].rp_node === 'RP State', J(whole));
    // the failure reaches the people who run the platform: one ops alert row, also for a shadow website
    mock('RP State', two.map(j => ({ json: j }))); mock('Load Ops Alerts (RP)', [{ json: {} }]); unmock('RP GSC Requests', 'Keyword State Rows'); mock('RP Plan', [{ json: A }]);
    const oa = (await run('RP Ops Alert', [{ json: {} }])).map(i => i.json);
    const fr = oa.filter(r => r.node === 'rank protection');
    check('RP Ops Alert: ONE ops alert row naming the failed node and website (seo_ops_alerts columns, pending for the sweep)', fr.length === 1 && /RP State \(bad\.example\): injected failure/.test(fr[0].message)
      && fr[0].workflow === 'SEO Agent \u2014 Site Tracker' && fr[0].delivered === 'pending' && !('rp_error' in fr[0]), J(oa));
    mock('Load Ops Alerts (RP)', [{ json: { error: { message: 'table unreadable' } } }]);
    const oa2 = (await run('RP Ops Alert', [{ json: {} }])).map(i => i.json);
    check('...written even when the alert table could not be read (a failure is never silent)', oa2.some(r => r.node === 'rank protection'), J(oa2));
    // the site report: a failed RP State changes nothing the client sees (off and shadow), the same bytes as a run with no rank protection data
    reset();
    await at(NOW, async () => {
      await siteRun(); unmock(...RP_LOADS); const none = await tail();
      for (const mode of ['off', 'shadow']) {
        mock('Load Rank Protect (Site)', [{ json: { key: RST.siteKey(SID), site_id: SID, mode } }]); mock('Load Keyword State (Site)', [{ json: {} }]);
        mock('RP State', [{ json: { skip: true, rp_error: 'injected', rp_node: 'RP State', reason: 'rank protection was not read this week: RP State failed (injected)' } }]);
        const v = await tail();
        check(mode + ' + an RP failure: Site Metrics, brief, report and callback byte-identical to a run with no rank protection data', J(v.sm) === J(none.sm) && J(v.bi) === J(none.bi) && v.html === none.html && J(v.cb) === J(none.cb), 'differs');
      }
    });
  });
};
