// RPT-1..RPT-9 (rank protection, package E2, 2026-12-15: docs/rank-protect-2026-12-15/CONTRACTS.md C1.1, C1.2 engine side, C3, C12).
//   RPT-1  Tracker Plan: a rung whose status is set_aside / stopped / merged / archived is never a check (listed in `retired_pages`, also on
//          the nothing_to_do item); a rung with no usable location_code is refused (`no_market_pages`, never an item)
//   RPT-2  No Market Alert Rows: one ops alert per ladder, key rank-nomarket|<ladder_id>, not re-armed when the alert is already stored,
//          nothing written when the open alerts could not be read
//   RPT-3  Tracker Report, off and shadow: the report and the callback are the base build's byte for byte, except `confirmed_drops`
//          (C1.2, every site); shadow == off exactly
//   RPT-4  confirmed_drops: two readings on different days both worse than the fall line of the reading before them; a one-off, a
//          move with the results page, an unread or a poisoned reading is never a confirmed drop
//   RPT-5  RP on + a held search (RST.isHeld): no write action, next_step wait_rank with a plain reason, no page run body; on + holding
//          and off + held stay as they were
//   RPT-6  RP Read Plan: who is read (shadow / on only, kill unreadable = no paid read, cap, 6-day gap, earned first), the task body
//   RPT-7  RP Read Parse on the r5 probe answers (queue + resolve_poisoned_results): exact own URLs, best of ours, top 10 kinds, clean,
//          the row has exactly READINGS_COLS; a task never ready is a failed row with no position
//   RPT-8  wiring: rounds 1..5, no results-page cache node in the chain, no node retry on the paid node, free task_get with retry, the
//          measured list names the paid answers, Ensure + upsert columns are READINGS_COLS, every RP path ends in the settle
//   RPT-8  (F-TRK M3, 2026-12-16) the chain hangs behind the first settle: the report, the callback and the settle never wait for it;
//          every RP Code node isolated, every RP IF reads skip / error, RP Outcome + its own settle; M4 retry rule; every Code node parses
//   RPT-9  the reservation = the clean readings the run could buy (RPC searches, read cap, run cap) x the price; nothing for off / killed /
//          paused websites or off ladders (F-TRK M1, L4, L5)
//   RPT-12 (F-TRK) M1 paused website / scope / off ladders never read; M2 own keywords through the fit gate, one RPC kit with the Site
//          Tracker; L1 no-market rung refused with its reason; L4 one cap a run
//   RPT-13 (F-TRK) M4 postOutcome + retry only a 4xxxx refusal + post_unknown blocks a re-buy; M3 malformed answers are rows, a failing node
//          is one ops alert; failure injection: the off site's report, callback and first settle byte for byte
// GOLDEN: `RP_GOLDEN=1` prints the base build's report + callback digests instead of checking (run once on the code before E2; the
// result is harness/fixtures/rp_tracker_golden.json).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
module.exports = async (ctx) => {
  const { H, run, mock, store, reset, begin, guard } = ctx;
  const GOLDEN = process.env.RP_GOLDEN === '1';
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
  const ROOT = path.join(__dirname, '..');
  const CODE = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const wf = (f) => { const w = JSON.parse(fs.readFileSync(path.join(ROOT, 'workflows', f), 'utf8')); return Array.isArray(w) ? w[0] : w; };
  const put = (n, rows) => mock(n, (rows && rows.length ? rows : [{}]).map(j => ({ json: j })));

  // ---- the production-shaped run (fixtures_fl_785: a real Rank Tracker execution on techand.ai, two ladders + the watched list) ----
  const FX = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_fl_785.json.gz'))).toString());
  const SID = 'site_techand-ai', PEP = 'lad_muz4gf79ifhk';
  const PEP_URL = 'https://www.techand.ai/insights/upgrading-your-erp-for-uae-peppol-pint-ae-compliance-a-technical-integration-guide';
  // one moment for every clock read (the report reads `new Date()` in places): the fixture's own check time plus a minute
  const RealDate = Date, FIXED = RealDate.parse('2026-10-17T16:45:21.110Z');
  class FrozenDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(FIXED); } static now() { return FIXED; } }
  const frozen = async (fn) => { global.Date = FrozenDate; try { return await fn(); } finally { global.Date = RealDate; } };
  // variant `drop`: the peppol page was #5 on 10-03, #15 on 10-10 (both desktop, own page), #46 now: worse than the fall line (11) twice
  const dropHistory = () => [
    ...FX['Load History'].filter(h => !(h.keyword === 'peppol uae')),
    { ladder_id: PEP, domain: 'techand.ai', keyword: 'peppol uae', rung: 4, device: 'desktop', checked_at: '2026-10-03T16:00:00.000Z', position: 5, url: PEP_URL },
    { ladder_id: PEP, domain: 'techand.ai', keyword: 'peppol uae', rung: 4, device: 'desktop', checked_at: '2026-10-10T16:00:00.000Z', position: 15, url: PEP_URL },
  ];
  // C1.3 (2026-12-16): week N read the old way ('' at "not found"), week N+1 with resolve_poisoned_results ('pr1' at #8), week N+2 'pr1' at #15
  const noPep = () => FX['Load History'].filter(h => !(h.keyword === 'peppol uae'));
  const pepH = (at, p, m) => ({ ladder_id: PEP, domain: 'techand.ai', keyword: 'peppol uae', rung: 4, device: 'desktop', checked_at: at, position: p, url: p > 0 ? PEP_URL : '', ...(m != null ? { read_method: m } : {}) });
  // fix-kit H1: `drop` has ONE reading (#5) before the fall, and one reading is not a baseline (the "ms 365 erp" false alarm came from a single
  // #5 among 30s); `drop3` has three readings at #5 before the fall: a held position, so the fall is confirmed
  const drop3History = () => [...dropHistory(),
    { ladder_id: PEP, domain: 'techand.ai', keyword: 'peppol uae', rung: 4, device: 'desktop', checked_at: '2026-09-19T16:00:00.000Z', position: 5, url: PEP_URL },
    { ladder_id: PEP, domain: 'techand.ai', keyword: 'peppol uae', rung: 4, device: 'desktop', checked_at: '2026-09-26T16:00:00.000Z', position: 6, url: PEP_URL }];
  const VARIANTS = { base: () => FX['Load History'], drop: dropHistory, drop3: drop3History,
    methodN1: () => [...noPep(), pepH('2026-10-10T16:00:00.000Z', 0, '')],
    methodN2: () => [...noPep(), pepH('2026-10-03T16:00:00.000Z', 0, ''), pepH('2026-10-10T16:00:00.000Z', 8, 'pr1')] };
  const PP = { methodN1: 8, methodN2: 15 };
  // every current reading is taken the new way ('pr1', as Parse Positions now stamps it); the stored rows with no method are read as 'pr1'
  // too (harness.js rmSteady), so base / drop are one method throughout and must match the base build byte for byte
  const ppOf = (variant) => FX['Parse Positions'].map(r => ({ ...r, read_method: 'pr1', ...(PP[variant] && r.keyword === 'peppol uae' ? { position: PP[variant], url: PEP_URL } : {}) }));
  const report = async (variant, rp, extra) => frozen(async () => {
    reset();
    put('Tracker Plan', FX['Tracker Plan']); put('Parse Positions', ppOf(variant)); put('SERP Check Answers', FX['SERP Check Answers'] || []);
    put('Load Ladders', FX['Load Ladders']); put('Load History', VARIANTS[variant]()); put('Load Content Log (Tracker)', FX['Load Content Log (Tracker)']);
    put('Load Pages (Tracker)', FX['Load Pages (Tracker)']); put('Load Monitors (Tracker)', FX['Load Monitors (Tracker)']); put('Load AI Brands (Tracker)', FX['Load AI Brands (Tracker)']);
    put('Load Query History (Tracker)', FX['Load Query History (Tracker)']); put('Load Ladder Settings (Tracker)', []); put('Load Index Pages (Tracker)', []);
    delete store['Load Page Watch (Tracker)'];
    if (rp) { put('Load Rank Protect (Tracker)', rp.protect || []); put('Load RP Kill (Tracker)', rp.kill || []); put('Load Keyword State (Tracker)', rp.states || []); }
    else { for (const n of ['Load Rank Protect (Tracker)', 'Load RP Kill (Tracker)', 'Load Keyword State (Tracker)']) put(n, []); }
    if (typeof extra === 'function') extra();   // RPT-13: what the RP chain left in the run (it runs after the report now, so it cannot be read)
    return (await run('Tracker Report', store['Parse Positions'])).map(i => i.json);
  });
  // the callback exactly as POST Progress sends it: its jsonBody expression evaluated on each report item
  const bodyOf = (wfObj) => { const n = wfObj.nodes.find(x => x.name === 'POST Progress'); const e = n.parameters.jsonBody.replace(/^=\{\{\s*/, '').replace(/\s*\}\}$/, '');
    return new Function('$json', 'return ' + e + ';'); };
  const callbacks = (wfObj, outs) => { const f = bodyOf(wfObj); return outs.map(o => f(o)); };

  if (GOLDEN) {
    const g = {};
    for (const v of ['base', 'drop']) { const outs = await report(v, null); const cbs = callbacks(wf('SEO_Agent_Rank_Tracker.json'), outs);
      g[v] = { items: outs.length, report: sha(J(outs)), callbacks: cbs.map(sha), next: outs.map(o => (o.next_step || {}).action || '') }; }
    console.log('RP_GOLDEN ' + J(g));
    return;
  }

  const KIT = new Function(fs.readFileSync(path.join(ROOT, 'v5/code/_rank_state.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'v5/code/_read_method.js'), 'utf8') + '\n'
    + fs.readFileSync(path.join(ROOT, 'v5/code/_rp_cand.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'v5/code/_rp_tracker.js'), 'utf8') + '\nreturn { RST, RPT, RM, RPC };')();
  const { RST, RPT, RM, RPC } = KIT;
  const FITR = new Function(fs.readFileSync(path.join(ROOT, 'v5/code/_fit_gate.js'), 'utf8') + '\nreturn FITR;')();
  const READINGS_COLS = ['key', 'site_id', 'domain', 'ladder_id', 'keyword', 'location_code', 'checked_at', 'site_position', 'site_url', 'target_url', 'target_position',
    'own_json', 'n', 'clean', 'top10_json', 'src', 'failed', 'top20_json', 'aio'];   // fix-kit2 M-3 / H5: + the top 20 and the AI Overview flag
  const GOLD = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rp_tracker_golden.json'), 'utf8'));
  const TR = wf('SEO_Agent_Rank_Tracker.json');
  const node = (n) => TR.nodes.find(x => x.name === n);
  const DOM = 'techand.ai';
  const protectRow = (mode, extra) => ({ key: SID + '|_site', site_id: SID, domain: DOM, mode, ...(extra || {}) });

  // ===================================================================================================================================
  await guard('RPT-1 Tracker Plan: retired rungs and rungs with no market', async () => {
    const SN = 'RPT-1 Tracker Plan: a set_aside / stopped / merged / archived rung is never a check (retired_pages); a rung with no market is refused (no_market_pages, never an item)';
    reset(); begin(SN); const check = mkCheck(SN);
    const lad = (id, head, kw, rung, page, extra) => ({ id: rung * 10 + page, ladder_id: id, domain: DOM, head_keyword: head, rung, page_no: page, keyword: kw, page_type: 'Guide',
      target_url: 'https://' + DOM + '/' + kw.replace(/\s+/g, '-') + '/', page_exists: true, status: 'published', country: 'United Arab Emirates', location_code: 2784, language_code: 'en',
      email: '', callback_url: 'https://hooks.example.test/t', request_id: 'r-' + id, ...(extra || {}) });
    const LADS = [lad('lad_a', 'peppol uae', 'peppol uae', 4, 1), lad('lad_a', 'peppol uae', 'peppol access point uae', 1, 1),
      lad('lad_a', 'peppol uae', 'peppol old guide', 1, 2, { status: 'set_aside', page_exists: false, status_note: 'off topic' }),
      lad('lad_a', 'peppol uae', 'peppol merged page', 1, 3, { status: 'merged', page_exists: false }),
      lad('lad_a', 'peppol uae', 'peppol archived page', 2, 1, { status: 'archived', page_exists: false }),
      lad('lad_a', 'peppol uae', 'peppol stopped page', 2, 2, { status: 'stopped', page_exists: false }),
      lad('lad_c', 'cloud erp', 'cloud erp', 4, 1, { location_code: 0 }), lad('lad_c', 'cloud erp', 'cloud erp pricing', 1, 1, { location_code: '' })];
    const plan = async (ladders) => { reset(); put('Load Ladders', ladders); put('Load History', []); put('Load Content Log (Tracker)', []); put('Load Pages (Tracker)', []);
      put('Load Sites (Tracker)', []); put('Load Monitors (Tracker)', []); put('Load AI Brands (Tracker)', []); delete store['Manual Run'];
      return (await run('Tracker Plan', [{ json: {} }])).map(i => i.json); };
    const tp = await plan(LADS);
    const kws = tp.filter(x => !x.nothing_to_do).map(x => x.keyword);
    const ret = (tp[0] || {}).retired_pages || [], nm = (tp[0] || {}).no_market_pages || [];
    check('the four retired rungs buy no check', !kws.some(k => /old guide|merged page|archived page|stopped page/.test(k)) && kws.includes('peppol uae') && kws.includes('peppol access point uae'), J(kws));
    check('retired_pages names each one with its status (and the note)', J(ret.map(r => [r.keyword, r.status]).sort()) === J([['peppol archived page', 'archived'], ['peppol merged page', 'merged'], ['peppol old guide', 'set_aside'], ['peppol stopped page', 'stopped']])
      && ret.find(r => r.status === 'set_aside').status_note === 'off topic', J(ret));
    check('a rung with no location_code buys no check and is listed in no_market_pages (with the ladder and a reason)', !kws.some(k => /cloud erp/.test(k))
      && J(nm.map(r => r.keyword).sort()) === J(['cloud erp', 'cloud erp pricing']) && nm.every(r => r.ladder_id === 'lad_c' && /no market/.test(r.reason)), J(nm));
    check('C1.3: every live check sends resolve_poisoned_results explicitly (RM.RESOLVE), so the 2026-12-21 default changes nothing', tp.filter(x => !x.nothing_to_do).every(x => x.body[0].resolve_poisoned_results === true), J(tp.map(x => x.body && x.body[0])).slice(0, 300));
    check('every check item carries the same two lists (items pair with Parse Positions, so the lists are never items)', tp.filter(x => !x.nothing_to_do).every(x => J(x.retired_pages) === J(ret) && J(x.no_market_pages) === J(nm)), '');
    const only = await plan(LADS.filter(r => r.ladder_id === 'lad_c' || /old guide/.test(r.keyword)));
    check('nothing left to check: the nothing_to_do item still carries both lists', only.length === 1 && only[0].nothing_to_do === true && only[0].retired_pages.length === 1 && only[0].no_market_pages.length === 2, J(only).slice(0, 400));
  });

  // ===================================================================================================================================
  await guard('RPT-2 No Market Alert Rows', async () => {
    const SN = 'RPT-2 No Market Alert Rows: one ops alert per ladder (rank-nomarket|<ladder_id>), never re-armed, nothing when the alerts are unread';
    reset(); begin(SN); const check = mkCheck(SN);
    const OPS = require('./table_cols.json').OPS_ALERTS;
    const pg = (id, kw) => ({ ladder_id: id, domain: DOM, head_keyword: id === 'lad_c' ? 'cloud erp' : 'crm uae', rung: 1, page_no: 1, keyword: kw, reason: 'no market' });
    const rowsOf = async (pages, alerts) => { reset(); put('Tracker Plan', [{ keyword: 'x', no_market_pages: pages }]);
      if (alerts === null) delete store['Load No Market Alerts (Tracker)']; else put('Load No Market Alerts (Tracker)', alerts);
      return (await run('No Market Alert Rows (Tracker)', [{ json: {} }])).map(i => i.json); };
    const P = [pg('lad_c', 'cloud erp'), pg('lad_c', 'cloud erp pricing'), pg('lad_d', 'crm uae')];
    const a = await rowsOf(P, []);
    check('one row per ladder, keyed rank-nomarket|<ladder_id>, severity high', J(a.map(r => r.alert_key).sort()) === J(['rank-nomarket|lad_c', 'rank-nomarket|lad_d']) && a.every(r => r.severity === 'high'), J(a.map(r => r.alert_key)));
    check('the row has the seo_ops_alerts columns in order, except `delivered` (only a sender writes it: INVARIANTS rule 4)', a.every(r => J(Object.keys(r)) === J(OPS.filter(c => c !== 'delivered'))), J(Object.keys(a[0] || {})));
    check('the message names the pages and the fix, in plain words (no em dash, no curly quotes)', /2 pages of the ladder "cloud erp"/.test(a.find(r => r.alert_key.endsWith('lad_c')).message) && /location_code/.test(a[0].message)
      && !a.some(r => /[—“”‘’…]/.test(r.message)), a[0] && a[0].message);
    const b = await rowsOf(P, [{ alert_key: 'rank-nomarket|lad_c', delivered: 'yes' }]);
    check('an alert already stored is not written again (its delivery is not re-armed)', J(b.map(r => r.alert_key)) === J(['rank-nomarket|lad_d']), J(b.map(r => r.alert_key)));
    const c = await rowsOf(P, [{ alert_key: 'rank-nomarket|lad_c' }, { alert_key: 'rank-nomarket|lad_d' }]);
    check('every ladder already alerted: one skip item', c.length === 1 && c[0].skip === true, J(c));
    const d = await rowsOf(P, [{ error: { message: 'table not found' } }]);
    const e = await rowsOf(P, null);
    check('the open alerts could not be read (error row, or no data): nothing is written', d.length === 1 && d[0].skip === true && e.length === 1 && e[0].skip === true, J([d, e]));
    const f = await rowsOf([], []);
    check('no page without a market: one skip item', f.length === 1 && f[0].skip === true, J(f));
  });

  // ===================================================================================================================================
  await guard('RPT-3 Tracker Report off and shadow vs the base build', async () => {
    const SN = 'RPT-3 Tracker Report, off and shadow: the report and the callback are the base build\'s byte for byte (confirmed_drops aside, C1.2 every site); shadow == off';
    reset(); begin(SN); const check = mkCheck(SN);
    const strip = (o) => { const c = JSON.parse(J(o)); delete c.confirmed_drops; return c; };
    // POST Progress sends a JSON string: the same string with confirmed_drops taken out (re-serialised the way the body is, no spaces)
    const stripS = (s) => { const c = JSON.parse(s); delete c.confirmed_drops; return JSON.stringify(c); };
    for (const v of ['base', 'drop']) {
      const off = await report(v, null);
      const offRow = await report(v, { protect: [protectRow('off')], kill: [], states: [{ key: RST.stateKey(SID, 'peppol uae', 2784), site_id: SID, keyword: 'peppol uae', location_code: 2784, state: 'watch' }] });
      const shadow = await report(v, { protect: [protectRow('shadow')], kill: [], states: [{ key: RST.stateKey(SID, 'peppol uae', 2784), site_id: SID, keyword: 'peppol uae', location_code: 2784, state: 'watch' }] });
      const g = GOLD[v];
      check(v + ': every item carries confirmed_drops (an array)', off.every(o => Array.isArray(o.confirmed_drops)), J(off.map(o => typeof o.confirmed_drops)));
      check(v + ': the report minus confirmed_drops is the base build\'s byte for byte (no RP rows)', off.length === g.items && sha(J(off.map(strip))) === g.report, sha(J(off.map(strip))));
      const cbs = callbacks(TR, off);
      check(v + ': every callback minus confirmed_drops is the base build\'s byte for byte', typeof cbs[0] === 'string' && J(cbs.map(c => sha(stripS(c)))) === J(g.callbacks), J(cbs.map(c => sha(stripS(c)))));
      check(v + ': the callback sends confirmed_drops', cbs.every((c, i) => J(JSON.parse(c).confirmed_drops) === J(off[i].confirmed_drops || [])), '');
      check(v + ': a site that is off (with a held search) == no RP rows at all', J(offRow) === J(off), '');
      check(v + ': shadow == off exactly (holds are for on only)', J(shadow) === J(off), J(shadow.map(o => (o.next_step || {}).action)));
    }
  });

  // ===================================================================================================================================
  await guard('RPT-4 confirmed drops', async () => {
    const SN = 'RPT-4 confirmed_drops: two readings on different days past the fall line of the reading before them; a one-off, a move with the page, unread or poisoned is never one';
    reset(); begin(SN); const check = mkCheck(SN);
    const L = RPT.fallLine;
    check('fall line (C5.5): #1 -> 6, #3 -> 6, #4 -> 11, #6 -> 11, #10 -> 15, #11 -> 21, #15 -> 23, #20 -> 28, #21 / none / 0 -> no line',
      J([1, 3, 4, 6, 10, 11, 15, 20, 21, null, 0].map(L)) === J([6, 6, 11, 11, 15, 21, 23, 28, null, null, null]), J([1, 3, 4, 6, 10, 11, 15, 20, 21, null, 0].map(L)));
    check('past the line: worse than it, or not found (0); at the line is not past', RPT.pastLine(12, 11) && RPT.pastLine(0, 11) && !RPT.pastLine(11, 11) && !RPT.pastLine(-1, 11) && !RPT.pastLine(30, null), '');
    // fix-kit H1: this assertion used to say the `drop` variant (ONE earlier reading at #5, then #15 and #46) is a confirmed drop; one reading is
    // not a baseline (the defect behind the "ms 365 erp" false alarm), so `drop` now gives none and `drop3` (#5, #6, #5 before the fall) gives one
    const drop1 = (await report('drop', null)).find(o => o.ladder_id === PEP) || {};
    check('fix-kit H1: drop variant with ONE earlier reading (#5 on 10-03) -> #15 -> #46: not a confirmed drop (one reading is not a baseline)', !(drop1.confirmed_drops || []).length, J(drop1.confirmed_drops));
    const drop = await report('drop3', null);
    const pep = drop.find(o => o.ladder_id === PEP) || {};
    const cd = pep.confirmed_drops || [];
    check('drop3 variant: peppol uae #5 (09-19), #6 (09-26), #5 (10-03) -> #15 (10-10) -> now past line 11: one confirmed drop with baseline 5, line 11 and both readings', cd.length === 1 && cd[0].keyword === 'peppol uae' && cd[0].baseline === 5 && cd[0].line === 11
      && cd[0].readings.length === 2 && cd[0].readings[0].position === 15, J(cd));
    check('its text is plain (no em dash, curly quotes, ellipsis) and states readings, not a cause', cd.every(d => !/[—“”‘’…]|because|caused|due to/i.test(d.text)) && /below #11 in the two checks since/.test((cd[0] || {}).text || ''), (cd[0] || {}).text);
    const base = await report('base', null);
    check('base variant: no confirmed drop on any item', base.every(o => !(o.confirmed_drops || []).length), J(base.map(o => o.confirmed_drops)));
    const H = (p, at, extra) => ({ domain: DOM, keyword: 'k', device: 'desktop', checked_at: at, position: p, ...(extra || {}) });
    const cdx = (rows, hist) => RPT.confirmedDrops({ domain: DOM, rows, hist });
    const now = { keyword: 'k', current: 30, at: '2026-12-14T08:00:00.000Z' };
    // fix-kit H1: the cases below used a single #5 as the baseline; a baseline is now the position held over several checks, so each case
    // carries two more earlier readings (B2) and keeps testing what its name says
    const B2 = [H(5, '2026-11-16T08:00:00Z'), H(6, '2026-11-23T08:00:00Z')];
    check('one-off: baseline #5, then #30 once (the reading before was #6): not confirmed', cdx([now], [...B2, H(5, '2026-11-30T08:00:00Z'), H(6, '2026-12-07T08:00:00Z')]).length === 0, '');
    check('two readings past the line on different days: confirmed', cdx([now], [...B2, H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z')]).length === 1, '');
    check('fix-kit H1: the same two readings after ONE earlier reading (#5): not confirmed (few_before)', cdx([now], [H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z')]).length === 0
      && RPT.dropOf([{ position: 5, checked_at: '2026-11-30T08:00:00Z' }, { position: 20, checked_at: '2026-12-07T08:00:00Z' }, { position: 22, checked_at: '2026-12-14T08:00:00Z' }]).reason === 'few_before',
      J({ cd: cdx([now], [H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z')]), d: RPT.dropOf([{ position: 5, checked_at: '2026-11-30T08:00:00Z' }, { position: 20, checked_at: '2026-12-07T08:00:00Z' }, { position: 22, checked_at: '2026-12-14T08:00:00Z' }]) }));
    check('two readings on the SAME day count once (a second run that morning is not a second check)', cdx([now], [...B2, H(5, '2026-11-30T08:00:00Z'), H(25, '2026-12-14T06:00:00Z')]).length === 0, '');
    check('#2 -> #6 -> #6: at the line (6) is not past it', cdx([{ ...now, current: 6 }], [H(2, '2026-11-16T08:00:00Z'), H(2, '2026-11-23T08:00:00Z'), H(2, '2026-11-30T08:00:00Z'), H(6, '2026-12-07T08:00:00Z')]).length === 0, '');
    check('baseline #30: no line, never a confirmed drop', cdx([{ ...now, current: 0 }], [H(30, '2026-11-16T08:00:00Z'), H(30, '2026-11-23T08:00:00Z'), H(30, '2026-11-30T08:00:00Z'), H(0, '2026-12-07T08:00:00Z')]).length === 0, '');
    check('a move with the results page, or within its noise: never a confirmed drop', cdx([{ ...now, move_kind: 'with_page' }], [...B2, H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z')]).length === 0
      && cdx([{ ...now, move_kind: 'within_noise' }], [...B2, H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z')]).length === 0, '');
    check('an unread or poisoned reading this run: never a confirmed drop', cdx([{ ...now, unread: true }], [...B2, H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z')]).length === 0
      && cdx([{ ...now, poisoned: true }], [...B2, H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z')]).length === 0, '');
    check('mobile readings and another site\'s readings are not in the sequence', cdx([now], [...B2, H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z', { device: 'mobile' })]).length === 0
      && cdx([now], [...B2, H(5, '2026-11-30T08:00:00Z'), H(20, '2026-12-07T08:00:00Z', { domain: 'other.example' })]).length === 0, '');
  });

  // ===================================================================================================================================
  await guard('RPT-5 held searches on RP-on sites', async () => {
    const SN = 'RPT-5 RP on + a held search: no write action, next_step wait_rank with a plain reason, no page run body; on + holding and off + held stay as they were';
    reset(); begin(SN); const check = mkCheck(SN);
    const off = await report('base', null);
    const tgt = off.find(o => (o.next_step || {}).action === 'improve_top');
    if (!tgt) throw new Error('no improve_top ladder in the fixture');
    const head = tgt.head_keyword || (tgt.next_step.pages || [])[0] && tgt.next_step.pages[0].keyword;
    const st = (state) => [{ key: RST.stateKey(SID, head, 2784), site_id: SID, domain: DOM, keyword: head, location_code: 2784, state, state_since: '2026-12-07' }];
    const on = await report('base', { protect: [protectRow('on')], kill: [], states: st('watch') });
    const x = on.find(o => o.ladder_id === tgt.ladder_id) || {};
    check('the held ladder: next_step wait_rank (was improve_top), no pages, api_body null', (x.next_step || {}).action === 'wait_rank' && x.next_step.was === 'improve_top' && x.next_step.pages.length === 0 && x.api_body === null, J(x.next_step).slice(0, 400));
    // fix-kit M10: this assertion used to require "What to do is your decision in the app" on a WATCH (one lower reading, nothing to decide yet);
    // a watch now says we wait for a second check, and the decision line is asserted on a fallen state below
    check('its reason is plain: the state in words, a watch waits for a second check (no decision asked yet), no em dash / curly quotes / ellipsis / cause',
      /Rank protection is watching "/.test(x.next_step.text) && /one lower reading, not confirmed yet/.test(x.next_step.text) && /We wait for a second check/.test(x.next_step.text) && !/your decision in the app/.test(x.next_step.text)
      && !/[—“”‘’…]|because|caused|due to/i.test(x.next_step.text), x.next_step && x.next_step.text);
    check('the callback carries wait_rank too', callbacks(TR, on).some(c => (JSON.parse(c).next_step || {}).action === 'wait_rank' || String(c).includes('"wait_rank"')), '');
    check('the other ladders keep their next step', on.filter(o => o.ladder_id !== tgt.ladder_id).every(o => J(o.next_step) === J((off.find(p => p.ladder_id === o.ladder_id && p.keyword === o.keyword) || o).next_step)), '');
    for (const s of ['slipping', 'lost', 'recovering', 'parked']) { const r = (await report('base', { protect: [protectRow('on')], kill: [], states: st(s) })).find(o => o.ladder_id === tgt.ladder_id) || {};
      check('state ' + s + ' holds too', (r.next_step || {}).action === 'wait_rank', (r.next_step || {}).action);
      if (s === 'slipping' || s === 'lost') check('state ' + s + ': the choice is the client\'s ("your decision in the app")', /your decision in the app/.test((r.next_step || {}).text || ''), (r.next_step || {}).text); }
    const holding = await report('base', { protect: [protectRow('on')], kill: [], states: st('holding') });
    check('on + a search that is holding (not held): the report is the off report exactly', J(holding) === J(off), '');
    const killed = await report('base', { protect: [protectRow('on')], kill: [{ key: 'rp:kill', value: '1' }], states: st('watch') });
    check('a killed switch keeps the holds of an on site (G5: the kill stops paid reads, never a hold)', ((killed.find(o => o.ladder_id === tgt.ladder_id) || {}).next_step || {}).action === 'wait_rank', '');
    const offHeld = await report('base', { protect: [protectRow('off')], kill: [], states: st('watch') });
    check('off + a held search: unchanged', J(offHeld) === J(off), '');
    const other = await report('base', { protect: [protectRow('on')], kill: [], states: st('watch').map(r => ({ ...r, site_id: 'site_other-example', key: RST.stateKey('site_other-example', head, 2784) })) });
    check('a held search of ANOTHER site does not hold this one', J(other) === J(off), '');
    // write_rung: a held page leaves the step, the others stay
    const nx = { action: 'write_rung_2', rung: 2, main_page: 'live', text: 'Write the rung 2 pages.', pages: [{ keyword: 'a one', target_url: 'https://techand.ai/a-one/' }, { keyword: 'b two', target_url: 'https://techand.ai/b-two/' }] };
    const held = RPT.heldIndex([{ key: RST.stateKey(SID, 'a one', 2784), site_id: SID, keyword: 'a one', location_code: 2784, state: 'slipping' }], SID);
    const r1 = RPT.holdNext(nx, { site_id: SID, loc: 2784, held });
    check('write_rung: the held page leaves the step, the other stays, and the text says which one', r1.action === 'write_rung_2' && J(r1.pages.map(p => p.keyword)) === J(['b two']) && /Not changed while rank protection watches it: "a one" \(lower in two checks\)/.test(r1.text), J(r1));
    const r2 = RPT.holdNext({ ...nx, pages: [nx.pages[0]] }, { site_id: SID, loc: 2784, held });
    check('write_rung with every page held: wait_rank', r2.action === 'wait_rank' && r2.was === 'write_rung_2', J(r2));
    check('a step that writes nothing (publish_top, hold) is never changed', RPT.holdNext({ action: 'publish_top', pages: nx.pages }, { site_id: SID, loc: 2784, held }).action === 'publish_top', '');
  });

  // ===================================================================================================================================
  const RP_LADS = [
    { ladder_id: 'lad_p', domain: DOM, head_keyword: 'peppol uae', rung: 4, page_no: 1, keyword: 'peppol uae', status: 'published', page_exists: true, location_code: 2784, language_code: 'en', target_url: 'https://www.techand.ai/peppol-uae/' },
    { ladder_id: 'lad_p', domain: DOM, head_keyword: 'peppol uae', rung: 1, page_no: 1, keyword: 'peppol access point uae', status: 'published', page_exists: true, location_code: 2784, language_code: 'en', target_url: 'https://www.techand.ai/peppol-access-point-uae/' },
    { ladder_id: 'lad_p', domain: DOM, head_keyword: 'peppol uae', rung: 2, page_no: 1, keyword: 'peppol einvoicing guide', status: 'planned', page_exists: false, location_code: 2784, language_code: 'en', target_url: '' },
    { ladder_id: 'lad_p', domain: DOM, head_keyword: 'peppol uae', rung: 1, page_no: 2, keyword: 'peppol set aside page', status: 'set_aside', page_exists: true, location_code: 2784, language_code: 'en', target_url: 'https://www.techand.ai/x/' },
    { ladder_id: 'lad_o', domain: 'other.example', head_keyword: 'erp dubai', rung: 4, page_no: 1, keyword: 'erp dubai', status: 'published', page_exists: true, location_code: 2784, language_code: 'en', target_url: 'https://other.example/erp/' }];
  const RP_SITES = [{ site_id: SID, domain: DOM, location_code: 2784, language_code: 'en', keywords: 'e invoicing uae, ms 365 erp' }, { site_id: 'site_other-example', domain: 'other.example', location_code: 2784, language_code: 'en', keywords: 'erp uae' }];
  const NOW = '2026-12-15T09:00:00.000Z';
  const rpPlan = async (o) => frozenAt(NOW, async () => { reset();
    put('Tracker Plan', [{ keyword: 'x', scope: o.scope || { all_sites: true } }]); put('Load Ladders', o.ladders || RP_LADS); put('Load Sites (Tracker)', o.sites || RP_SITES);
    if (o.carried) put('RP Carry Parse', o.carried); else delete store['RP Carry Parse'];
    put('Load Ladder Settings (Tracker)', o.settings || []); put('Load Monitors (Tracker)', o.monitors || []);
    put('Load Rank Protect (Tracker)', o.protect); if (o.kill === null) delete store['Load RP Kill (Tracker)']; else put('Load RP Kill (Tracker)', o.kill || []);
    put('Load Keyword State (Tracker)', o.states || []); put('Load RP Readings (Tracker)', o.readings || []); put('Load History', o.history || []);
    return (await run('RP Read Plan', [{ json: {} }])).map(i => i.json); });
  function frozenAt(iso, fn) { const T = RealDate.parse(iso); class D extends RealDate { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }
    global.Date = D; return Promise.resolve().then(fn).finally(() => { global.Date = RealDate; }); }

  await guard('RPT-6 RP Read Plan', async () => {
    const SN = 'RPT-6 RP Read Plan: who is read (shadow / on only; kill or an unread kill row = no paid read), live rungs + own keywords, 6-day gap, earned first, cap, the task body';
    reset(); begin(SN); const check = mkCheck(SN);
    const P = [protectRow('shadow'), { key: 'site_other-example|_site', site_id: 'site_other-example', domain: 'other.example', mode: 'off' }];
    const a = await rpPlan({ protect: P });
    const kws = a.filter(x => x.rp).map(x => x.keyword);
    check('shadow site: its live rungs and its own keywords (desktop), never a planned or set-aside rung, never the off site', J(kws.slice().sort()) === J(['e invoicing uae', 'ms 365 erp', 'peppol access point uae', 'peppol uae'])
      && a.every(x => x.site_id === SID), J(a.map(x => [x.site_id, x.keyword])));
    const b0 = (a[0] || {}).body && a[0].body[0] || {};
    check('the task body: queue, depth 50, normal priority, resolve_poisoned_results, desktop, market, tag rp:<site>', b0.depth === 50 && b0.priority === 1 && b0.resolve_poisoned_results === true && b0.device === 'desktop'
      && b0.location_code === 2784 && b0.language_code === 'en' && b0.tag === 'rp:' + SID && a[0].body.length === 1, J(b0));
    const on = await rpPlan({ protect: [protectRow('on'), P[1]] });
    check('on reads the same searches as shadow', J(on.map(x => x.keyword)) === J(a.map(x => x.keyword)), J(on.map(x => x.keyword)));
    const offAll = await rpPlan({ protect: [protectRow('off'), P[1]] });
    check('every site off: one skip item, no paid read', offAll.length === 1 && offAll[0].skip === true && /no site in this run/.test(offAll[0].reason), J(offAll));
    const noTable = await rpPlan({ protect: [] });
    check('no seo_rank_protect row: no paid read', noTable.length === 1 && noTable[0].skip === true, J(noTable));
    for (const [label, kill] of [['the kill switch is on', [{ key: 'rp:kill', value: '1' }]], ['the kill row could not be read (no data)', null], ['the kill row is an error', [{ error: { message: 'x' } }]]]) {
      const k = await rpPlan({ protect: P, kill });
      check(label + ': no paid read (fails closed)', k.length === 1 && k[0].skip === true && /stopped/.test(k[0].reason), J(k)); }
    const states = [{ key: RST.stateKey(SID, 'ms 365 erp', 2784), site_id: SID, keyword: 'ms 365 erp', location_code: 2784, state: 'holding', earned: true }];
    const hist = [{ domain: DOM, keyword: 'peppol uae', device: 'desktop', checked_at: '2026-12-08T08:00:00Z', position: 3 }];
    const capped = await rpPlan({ protect: [protectRow('shadow', { read_cap: 2 }), P[1]], states, history: hist });
    check('read_cap 2: the earned search first, then the best recent position', J(capped.map(x => x.keyword)) === J(['ms 365 erp', 'peppol uae']), J(capped.map(x => x.keyword)));
    const readings = [{ key: 'r1', site_id: SID, keyword: 'peppol access point uae', location_code: 2784, checked_at: '2026-12-13T08:00:00.000Z', src: 'queue', failed: '' },
      { key: 'r2', site_id: SID, keyword: 'e invoicing uae', location_code: 2784, checked_at: '2026-12-13T08:00:00.000Z', src: 'queue', failed: 'not_sent: 40501' },
      { key: 'r3', site_id: SID, keyword: 'peppol uae', location_code: 2784, checked_at: '2026-12-01T08:00:00.000Z', src: 'queue', failed: '' },
      { key: 'r4', site_id: SID, keyword: 'ms 365 erp', location_code: 2784, checked_at: '2026-12-14T08:00:00.000Z', src: 'queue', failed: 'not_ready: the queue had not returned task t after 5 rounds' }];
    const gap = await rpPlan({ protect: P, readings });
    check('one reading per search per read_gap_days (RST.readDue): read 2 days ago -> not again; a task never sent does not count; a paid task not returned yet blocks; 14 days ago -> read',
      J(gap.map(x => x.keyword).sort()) === J(['e invoicing uae', 'peppol uae']), J(gap.map(x => x.keyword)));
    const scoped = await rpPlan({ protect: [protectRow('shadow'), { ...P[1], mode: 'shadow' }], scope: { domain: 'other.example', site_id: 'site_other-example' } });
    check('a run for one website reads that website only', scoped.length > 0 && scoped.every(x => x.site_id === 'site_other-example'), J(scoped.map(x => [x.site_id, x.keyword])));
  });

  // ===================================================================================================================================
  const PROBE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rp_probe_b1.json'), 'utf8'));
  const answerOf = (s) => ({ tasks: [{ id: s.id, status_code: 20000, status_message: 'Ok.', cost: s.cost, result: [{ keyword: s.kw, location_code: s.loc, datetime: s.datetime, items_count: s.items_count,
    items: s.organic.map(o => ({ type: 'organic', rank_group: o.g, rank_absolute: o.a, domain: o.d, url: o.u, breadcrumb: o.bc, title: o.t })) }] }] });
  const qOf = (s, extra) => ({ rp: true, site_id: SID, domain: DOM, ladder_id: '', rung: 0, keyword: s.kw, location_code: s.loc, language_code: 'en', target_url: '', src: 'watch', state_key: RST.stateKey(SID, s.kw, s.loc), ...(extra || {}) });
  await guard('RPT-7 RP Read Parse on the r5 probe answers', async () => {
    const SN = 'RPT-7 RP Read Parse on the r5 probe (queue + resolve_poisoned_results): exact own URLs, best of ours, top 10 kinds, clean, exactly READINGS_COLS; never ready = a failed row';
    reset(); begin(SN); const check = mkCheck(SN);
    const [ms, crmP, crmS] = PROBE.searches;
    const Q = [qOf(ms, { target_url: 'https://techand.ai/ms-365-erp-uae/', ladder_id: 'lad_ms' }), qOf(crmP), qOf(crmS), qOf({ kw: 'never ready uae', loc: 2784 }), qOf({ kw: 'not sent uae', loc: 2784 }), qOf({ kw: 'failed uae', loc: 2784 })];
    const ids = ['t-ms', 't-crmp', 't-crms', 't-late', '', 't-fail'];
    const parse = async (lastClean) => { reset(); put('RP Read Plan', Q);
      put('RP Read Tasks Answers', ids.map((id, i) => i === 4 ? { tasks: [{ id: '', status_code: 40501, status_message: 'Invalid Field: test' }] } : { tasks: [{ id, status_code: 20100, status_message: 'Task Created.' }] }));
      const col = (await run('RP Read Collect', [{ json: {} }])).map(i => i.json);
      // round 1: ms + crm partner ready, crm service provider + late still queued, failed one failed
      put('RP Wait (1)', col);
      put('RP Get (1)', col.map(c => c.task_id === 't-ms' ? answerOf({ ...ms, id: 't-ms' }) : c.task_id === 't-crmp' ? answerOf({ ...crmP, id: 't-crmp' })
        : c.task_id === 't-fail' ? { tasks: [{ id: 't-fail', status_code: 40102, status_message: 'No Search Results.' }] } : { tasks: [{ id: c.task_id, status_code: 40602, status_message: 'Task In Queue.' }] }));
      const ch1 = (await run('RP Check (1)', [{ json: {} }], { code: 'RP_Check_1_' })).map(i => i.json);
      put('RP Wait (2)', ch1);
      put('RP Get (2)', ch1.map(c => c.task_id === 't-crms' ? answerOf({ ...crmS, id: 't-crms' }) : { tasks: [{ id: c.task_id, status_code: 40602, status_message: 'Task In Queue.' }] }));
      for (let n = 3; n <= RPT.CONFIG.rounds; n++) { put('RP Wait (' + n + ')', [{ task_id: 't-late' }]); put('RP Get (' + n + ')', [{ tasks: [{ id: 't-late', status_code: 40601, status_message: 'Task Handed.' }] }]); }
      put('Load RP Readings (Tracker)', lastClean ? [lastClean] : []);
      return { col, ch1, rows: (await run('RP Read Parse', [{ json: {} }])).map(i => i.json) }; };
    const { col, ch1, rows } = await parse(null);
    check('RP Read Collect: one free task_get item per accepted task (5 of 6; the one not sent is left to Parse)', J(col.map(c => c.task_id)) === J(['t-ms', 't-crmp', 't-crms', 't-late', 't-fail']), J(col));
    check('RP Check (1): the tasks still queued go round again', J(ch1.map(c => c.task_id).sort()) === J(['t-crms', 't-late']) && ch1.every(c => c.round === 2), J(ch1));
    check('one row per planned search, each exactly READINGS_COLS in order', rows.length === 6 && rows.every(r => J(Object.keys(r)) === J(READINGS_COLS)), J(rows.map(r => Object.keys(r).length)));
    const R = (kw) => rows.find(r => r.keyword === kw) || {};
    const m = R('ms 365 erp'), own = JSON.parse(m.own_json || '[]'), top = JSON.parse(m.top10_json || '[]');
    check('ms 365 erp: site #8 at its exact address, the target found at #8, both own results kept (#8, #20)', m.site_position === 8 && m.site_url === 'https://www.techand.ai/ms-365-erp-uae' && m.target_position === 8
      && J(own.map(o => o.p)) === J([8, 20]) && own.every(o => o.exact), J(m).slice(0, 500));
    check('ms 365 erp: the reading time is the answer\'s, the key is the reading key of that day, src queue, n = organic results read', m.checked_at === '2026-12-14T23:41:30.000Z' && m.key === RST.readingKey(SID, 'ms 365 erp', 2784, '2026-12-14')
      && m.src === 'queue' && m.n === ms.organic.length && m.failed === '', J([m.checked_at, m.key, m.n]));
    check('ms 365 erp: top 10 with kinds (own at #8, youtube social, nothing poisoned) and clean', top.length === 10 && top.find(t => t.p === 8).k === 'own' && top.find(t => /youtube/.test(t.d)).k === 'social' && !top.some(t => t.r) && m.clean === true, J(top).slice(0, 600));
    const t20 = JSON.parse(m.top20_json || '[]');
    check('fix-kit2 M-3: ms 365 erp: the top 20 is stored too (its first 10 are the top 10, our own #20 in it), and the AI Overview flag is a plain string', t20.length > 10 && t20.length <= 20
      && J(t20.slice(0, 10)) === J(top) && t20.every(t => t.p <= 20) && t20.some(t => t.p === 20 && t.k === 'own') && ['', 'present', 'cited'].includes(m.aio), J({ n: t20.length, aio: m.aio, last: t20.slice(-2) }).slice(0, 400));
    const p2 = R('dynamics crm partner in uae');
    check('crm partner: site #22 (best of three own results), clean', p2.site_position === 22 && /dynamics-365-crm-uae$/.test(p2.site_url) && JSON.parse(p2.own_json).length === 3 && p2.clean === true && p2.target_position === 0, J([p2.site_position, p2.site_url, p2.clean]));
    const s3 = R('crm service provider');
    check('crm service provider (ready in round 2): site not found (0) and not clean with no earlier clean reading to compare', s3.site_position === 0 && s3.site_url === '' && s3.clean === false && s3.n === crmS.organic.length, J([s3.site_position, s3.clean]));
    check('never ready after 20 rounds (about 21 minutes): a failed row not_ready with the task id, no position, never clean', R('never ready uae').failed === 'not_ready: the queue had not returned task t-late after 20 rounds' && RPT.taskIdOf(R('never ready uae').failed) === 't-late' && R('never ready uae').site_position === null && R('never ready uae').clean === false, J(R('never ready uae')));
    check('not sent: failed not_sent with the provider\'s message', /^not_sent: Invalid Field/.test(R('not sent uae').failed) && R('not sent uae').site_position === null, J(R('not sent uae')));
    check('failed by the queue: failed with the provider\'s message', R('failed uae').failed === 'failed: No Search Results.' && R('failed uae').n === null, J(R('failed uae')));
    const again = await parse({ ...s3, key: 'old', checked_at: '2026-12-07T08:00:00.000Z', clean: true });
    check('crm service provider with an earlier clean reading of the same top 10: clean (C5.4 overlap)', (again.rows.find(r => r.keyword === 'crm service provider') || {}).clean === true, '');
    const T2 = [{ d: 'youtube.com', k: 'social' }, { d: 'reddit.com', k: 'forum' }, { d: 'example.com', k: 'other' }];
    // fix-kit M4: the 3-social case used to be a FOUND reading (#4) asserted not clean (the defect); it is now a not-found reading, and the
    // found one is asserted clean
    const T3 = [...T2, { d: 'facebook.com', k: 'social' }];
    check('C5.4 (RST.clean): 2 social / forum results in the top 10 is clean, 3 is not when our page was not found; fewer than 20 results read is not; a live (not queue) reading is not',
      RPT.clean({ src: 'queue', n: 50, site_position: 4, top10: T2 }) && !RPT.clean({ src: 'queue', n: 50, site_position: 0, top10: T3 }, { src: 'queue', n: 50, site_position: 4, top10: T3 })
      && RPT.clean({ src: 'queue', n: 50, site_position: 4, top10: T3 })
      && !RPT.clean({ src: 'queue', n: 12, site_position: 4, top10: T2 }) && !RPT.clean({ src: 'live', n: 50, site_position: 4, top10: T2 }), '');
    check('a redirect address left in the top 10 (a poisoned page) is never clean', !RPT.clean({ src: 'queue', n: 50, site_position: 4, top10: [{ d: 'example.com', k: 'other', r: 1 }] }), '');
    reset(); put('RP Read Plan', [{ skip: true, reason: 'x' }]);
    const none = (await run('RP Read Parse', [{ json: {} }])).map(i => i.json);
    check('nothing planned: one skip item, no row', none.length === 1 && none[0].skip === true, J(none));
  });

  // ===================================================================================================================================
  await guard('RPT-8 RP chain wiring', async () => {
    const SN = 'RPT-8 wiring (F-TRK M3): the RP chain runs AFTER the report, the callback and the first settle, isolated, with its own outcome and settle; rounds 1..20, no cache, no node retry on the paid node, READINGS_COLS';
    reset(); begin(SN); const check = mkCheck(SN);
    const C = TR.connections;
    const outs = (n) => ((C[n] || {}).main || []).flat().map(x => x.node);
    const ins = (n) => Object.keys(C).filter(s => outs(s).includes(n));
    const walk = (from, stop) => { const seen = new Set([from]); const q = [from]; while (q.length) { const n = q.shift(); if (n === stop) continue; for (const m of outs(n)) if (!seen.has(m)) { seen.add(m); q.push(m); } } return seen; };
    const anc = (n) => { const seen = new Set(); const q = [n]; while (q.length) { const m = q.shift(); for (const p of ins(m)) if (!seen.has(p)) { seen.add(p); q.push(p); } } return seen; };
    const HEAD = 'Ensure RP Readings Table (Tracker)';
    const chain = walk(HEAD, null);
    const isRp = (n) => /^RP |^Any RP |^Save RP |^Load RP |^Ensure RP /.test(n);
    // M3: the order. The report path reaches the settle with no RP node on it; the RP chain hangs behind the first settle
    const noMkt = walk('Load No Market Alerts (Tracker)', 'DFS Balance End (Tracker)');
    check('Tracker Report and Nothing To Track go to the No Market alerts and then straight to the settle chain: no RP node before the report\'s settle',
      outs('Tracker Report').includes('Load No Market Alerts (Tracker)') && outs('Nothing To Track').includes('Load No Market Alerts (Tracker)') && noMkt.has('DFS Balance End (Tracker)')
      && ![...noMkt].some(isRp), J([...noMkt].filter(isRp)));
    check('the RP chain starts only behind Settle Run Ledger (Tracker), after the ops alert sweep (n8n runs the upper branch first)',
      J(ins(HEAD)) === J(['Settle Run Ledger (Tracker)']) && J(outs('Settle Run Ledger (Tracker)')) === J(['Ensure Ops Alerts (Tracker)', HEAD])
      && node('Ensure Ops Alerts (Tracker)').position[1] < node(HEAD).position[1], J([ins(HEAD), outs('Settle Run Ledger (Tracker)')]));
    const MUST = ['POST Progress', 'Callback Ledger (Tracker)', 'Ledger Join (Tracker)', 'Ledger Settle (Tracker)', 'Settle Run Ledger (Tracker)', 'Has Report?'];
    const before = MUST.filter(n => node(n)).map(n => [n, [...anc(n)].filter(a => chain.has(a))]);
    check('no RP node is upstream of the callback, the Ledger Join, the first settle or Settle Run Ledger (G2: nothing in the chain can hold them up or fail them)',
      MUST.every(n => node(n)) && before.every(([, a]) => !a.length) && MUST.every(n => !chain.has(n)), J(before));
    check('the callback goes out before the RP chain: Ledger Settle feeds Ledger Join (above) and Settle Run Ledger (below)',
      J(outs('Ledger Settle (Tracker)').slice().sort()) === J(['Ledger Join (Tracker)', 'Settle Run Ledger (Tracker)']) && node('Ledger Join (Tracker)').position[1] < node('Settle Run Ledger (Tracker)').position[1],
      J([outs('Ledger Settle (Tracker)'), node('Ledger Join (Tracker)').position, node('Settle Run Ledger (Tracker)').position]));
    // the rounds and the carry-over (unchanged)
    for (let n = 1; n <= 20; n++) {
      const w = node('RP Wait (' + n + ')'), g = node('RP Get (' + n + ')');
      check('round ' + n + ': Wait ' + (n === 1 ? 120 : 60) + ' s, free task_get with retry 3, its Check', w && w.parameters.amount === (n === 1 ? 120 : 60) && w.parameters.unit === 'seconds' && g && g.retryOnFail === true
        && /task_get\/advanced\//.test(g.parameters.url) && g.parameters.method === 'GET' && chain.has('RP Check (' + n + ')'), J([w && w.parameters, g && g.parameters.url])); }
    check('no 21st round; the kit says 20 rounds, first look at 120 s, then every 60 s', !node('RP Wait (21)') && RPT.CONFIG.rounds === 20 && RPT.CONFIG.first_wait_s === 120 && RPT.CONFIG.round_wait_s === 60, '');
    check('the workflow timeout covers the weekly work + about 21 minutes of rounds (3600 s)', TR.settings.executionTimeout === 3600, J(TR.settings));
    const cg = node('RP Carry Get');
    check('the carry-over: Load RP Readings -> RP Carry Plan -> Any RP Carry? -> RP Carry Get (free task_get, retry) -> RP Carry Parse -> Save RP Carry Readings -> RP Read Plan, before anything is bought',
      J(outs('Load RP Readings (Tracker)')) === J(['RP Carry Plan']) && J(outs('Any RP Carry?')) === J(['RP Carry Get', 'RP Carry Parse']) && cg && /task_get\/advanced\//.test(cg.parameters.url) && cg.parameters.method === 'GET' && cg.retryOnFail === true
      && J(outs('Any RP Carry Rows?')) === J(['Save RP Carry Readings', 'RP Read Plan']) && J(outs('Save RP Carry Readings')) === J(['RP Read Plan'])
      && J((node('Save RP Carry Readings').parameters.columns.schema || []).map(c => c.id)) === J(READINGS_COLS) && !node('Save RP Carry Readings').executeOnce, J([outs('Any RP Carry?'), outs('Any RP Carry Rows?')]));
    const paid = node('RP Read Tasks');
    check('the paid node: task_post, no node-level retry (the in-200 gate retries once, counted by task id), not executeOnce', paid && /task_post$/.test(paid.parameters.url) && !paid.retryOnFail && !paid.executeOnce
      && chain.has('RP Read Tasks Retry Plan') && chain.has('RP Read Tasks Answers'), J(paid && { r: paid.retryOnFail, e: paid.executeOnce }));
    // M4: the gate re-posts a definite refusal only (a 4xxxx before the task was created), never a transport error / unknown answer
    const rp = node('RP Read Tasks Retry Plan').parameters.jsCode;
    check('M4: RP Read Tasks Retry Plan re-sends only a 4xxxx refusal (only: f.code >= 40000 && f.code < 50000), never a transport error (code 0) or a 5xxxx',
      /only: \(q, f\) => f\.code >= 40000 && f\.code < 50000/.test(rp) && !/only: \(q, f\) => !f\.code/.test(rp), (rp.match(/only: [^\n]{0,80}/) || [''])[0]);
    const dts = [...chain].map(node).filter(n => n && /dataTable/.test(n.type)).map(n => n.parameters.tableName || (n.parameters.dataTableId || {}).value);
    check('the chain touches only seo_ops_alerts, seo_rank_readings and seo_run_ledger (its own settle); never seo_cache, never seo_rank_history', dts.length && dts.every(t => ['seo_ops_alerts', 'seo_rank_readings', 'seo_run_ledger'].includes(t)), J(dts));
    check('no SC kit and no serp: cache key in any RP code node', [...chain].map(node).filter(n => n && /code/.test(n.type)).every(n => !/prefix: 'serp:'|const SC = /.test(n.parameters.jsCode)), '');
    const ens = node(HEAD), sv = node('Save RP Readings');
    check('Ensure RP Readings Table creates exactly READINGS_COLS', J(ens.parameters.columns.column.map(c => c.name)) === J(READINGS_COLS), J(ens.parameters.columns.column.map(c => c.name)));
    const svCols = (sv.parameters.columns.schema || []).map(c => c.id || c.displayName);
    check('Save RP Readings upserts on key with exactly READINGS_COLS', J(svCols) === J(READINGS_COLS) && J(sv.parameters.filters.conditions.map(c => c.keyName)) === J(['key']), J(svCols));
    // M3: every way out ends in RP Outcome, then the RP settle (only a run that posted a reading spent anything after the first settle)
    check('every end of the reads goes to Load RP Alerts -> RP Outcome: nothing to read, nothing came back, the rows saved',
      J(outs('Any RP Reads?')) === J(['RP Read Tasks', 'Load RP Alerts (Tracker)']) && J(outs('Any RP Rows?')) === J(['Save RP Readings', 'Load RP Alerts (Tracker)'])
      && J(outs('Save RP Readings')) === J(['Load RP Alerts (Tracker)']) && J(outs('Load RP Alerts (Tracker)')) === J(['RP Outcome (Tracker)']) && J(outs('RP Outcome (Tracker)')) === J(['RP Alert? (Tracker)'])
      && J(outs('RP Alert? (Tracker)')) === J(['Save RP Alert (Tracker)', 'RP Spent? (Tracker)']) && J(outs('Save RP Alert (Tracker)')) === J(['RP Spent? (Tracker)']), J([outs('Any RP Reads?'), outs('Any RP Rows?'), outs('RP Alert? (Tracker)')]));
    const spent = node('RP Spent? (Tracker)');
    check('RP Spent? settles again only when RP Read Tasks ran: true -> RP Balance End -> Load RP Run Ledger -> RP Ledger Settle -> Settle RP Run Ledger (the only end)',
      spent.parameters.conditions.conditions[0].leftValue === "={{ $('RP Read Tasks').isExecuted }}" && J(((C['RP Spent? (Tracker)'] || {}).main || []).map(o => (o || []).map(x => x.node))) === J([['RP Balance End (Tracker)'], []])
      && J(outs('RP Balance End (Tracker)')) === J(['Load RP Run Ledger (Tracker)']) && J(outs('Load RP Run Ledger (Tracker)')) === J(['RP Ledger Settle (Tracker)'])
      && J(outs('RP Ledger Settle (Tracker)')) === J(['Settle RP Run Ledger (Tracker)']) && J([...chain].filter(n => !outs(n).length)) === J(['Settle RP Run Ledger (Tracker)']), J([...chain].filter(n => !outs(n).length)));
    const rs = node('RP Ledger Settle (Tracker)'), srs = node('Settle RP Run Ledger (Tracker)'), sr = node('Settle Run Ledger (Tracker)');
    check('RP Ledger Settle is the settle code reading its own balance probe and ledger rows, once, isolated; it counts the paid answers',
      /const BAL_END = 'RP Balance End \(Tracker\)';/.test(rs.parameters.jsCode) && /const LEDGER = 'Load RP Run Ledger \(Tracker\)';/.test(rs.parameters.jsCode) && /concat\(\['RP Read Tasks Answers'\]\)/.test(rs.parameters.jsCode)
      && rs.executeOnce === true && rs.onError === 'continueRegularOutput', J({ e: rs.executeOnce, o: rs.onError }));
    check('Settle RP Run Ledger updates this run\'s row (run_id only: the first settle already marked it done) with the same columns as Settle Run Ledger',
      J(srs.parameters.filters.conditions.map(c => c.keyName)) === J(['run_id']) && J(Object.keys(srs.parameters.columns.value)) === J(Object.keys(sr.parameters.columns.value)) && srs.parameters.dataTableId.value === 'seo_run_ledger',
      J(srs.parameters.filters.conditions));
    const settle = node('Ledger Settle (Tracker)');
    check('the first settle still counts the paid answers when there are any (measured list + RP Read Tasks Answers)', /concat\(\['RP Read Tasks Answers'\]\)/.test(settle.parameters.jsCode) && /const MEASURED = 'Tracker Report';/.test(settle.parameters.jsCode), '');
    const LW = JSON.parse(fs.readFileSync(path.join(__dirname, 'ledger_wiring.json'), 'utf8'));
    const findMode = (o) => { if (!o || typeof o !== 'object') return null; if (o.mode === 'rank_tracker' && o.measured) return o; for (const v of Object.values(o)) { const f = findMode(v); if (f) return f; } return null; };
    const lw = findMode(LW) || {};
    check('ledger_wiring records measured Tracker Report + measured_extra RP Read Tasks Answers', lw.measured === 'Tracker Report' && J(lw.measured_extra) === J(['RP Read Tasks Answers']), J(lw).slice(0, 300));
    // M3: isolation
    const CODE_T = ['RP Carry Plan', 'RP Carry Parse', 'RP Read Plan', 'RP Read Tasks Retry Plan', 'RP Read Tasks Answers', 'RP Read Collect', 'RP Read Parse'].concat(Array.from({ length: 20 }, (_, i) => 'RP Check (' + (i + 1) + ')'));
    const bad = CODE_T.filter(n => !node(n) || node(n).onError !== 'continueRegularOutput' || !/^\/\/ F-TRK \(review M3\): rank protection is isolated[^\n]*\ntry \{\n/.test(node(n).parameters.jsCode) || !/\} catch \(__rpErr\) \{/.test(node(n).parameters.jsCode));
    check('M3: every RP Code node of the chain is isolated (try / catch -> one "not read this week" item, onError continue as the second net)', !bad.length, J(bad));
    const IF_T = ['Any RP Carry?', 'Any RP Carry Rows?', 'Any RP Reads?', 'Any RP Tasks?', 'Any RP Rows?', 'RP Alert? (Tracker)'].concat(Array.from({ length: 19 }, (_, i) => 'RP Pending? (' + (i + 1) + ')'));
    const badIf = IF_T.filter(n => !node(n) || node(n).parameters.conditions.conditions[0].leftValue !== '={{ !$json.skip && !$json.error }}');
    check('M3: every RP IF sends a skip item AND an n8n error item down its "nothing to do" branch', !badIf.length, J(badIf));
    const out = node('RP Outcome (Tracker)').parameters.jsCode;
    check('RP Outcome reads every isolated node and the alert rows it loaded', J(JSON.parse((out.match(/const NODES = (\[[^\n]*\]);/) || [, 'null'])[1])) === J(CODE_T) && out.includes("$('Load RP Alerts (Tracker)')") && node('Load RP Alerts (Tracker)').alwaysOutputData === true, '');
    const rpCode = ['RP Read Plan', 'RP Read Collect', 'RP Read Parse', 'RP Check (1)'].map(node);
    check('RP code nodes carry RST, RPC and RPT once each; Read Parse carries SU; Read Plan gates stored rungs and own keywords (FITR.rungs)',
      rpCode.every(n => ['const RST = \\(\\(\\) =>', 'const RPC = \\(\\(\\) =>', 'const RPT = \\(\\(\\) =>'].every(p => (n.parameters.jsCode.match(new RegExp(p, 'g')) || []).length === 1))
      && /var SU = \(typeof SU/.test(node('RP Read Parse').parameters.jsCode) && /FITR\.rungs\(/.test(node('RP Read Plan').parameters.jsCode), '');
    // every Code node of the workflow parses (an inline // comment in a build-time edit once swallowed the `});` closing RP Read Tasks Retry Plan's call)
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    const unparsed = TR.nodes.filter(n => /code/.test(n.type)).filter(n => { try { new AF('$input', '$', '$execution', '$json', n.parameters.jsCode); return false; } catch (e) { return true; } }).map(n => n.name);
    check('every Code node of the Rank Tracker parses', !unparsed.length, J(unparsed));
    const main = wf('SEO_Agent_v4.json');
    check('G1: the main workflow carries no RP node and no RPT / RPC kit', !main.nodes.some(n => /^RP |Rank Protect|No Market Alert/.test(n.name) || /const RP[TC] = /.test((n.parameters || {}).jsCode || '')), '');
  });

  // ===================================================================================================================================
  await guard('RPT-9 the reservation', async () => {
    const SN = 'RPT-9 Run Ledger Row (Tracker): the reservation holds the clean readings this run could buy (the read plan with nothing read yet) x $' + RPT.CONFIG.price_per_read + '; nothing for off / killed / paused websites or off ladders (F-TRK M1, L4)';
    reset(); begin(SN); const check = mkCheck(SN);
    const row = async (protect, kill, o) => frozenAt(NOW, async () => { const x = o || {}; reset();
      put('Tracker Plan', [{ keyword: 'peppol uae', domain: DOM, site_id: SID, scope: x.scope || { all_sites: true } }]);
      put('Load Ladders', x.ladders || RP_LADS); put('Load Sites (Tracker)', x.sites || RP_SITES); put('Load Ladder Settings (Tracker)', x.settings || []); put('Load Monitors (Tracker)', x.monitors || []);
      put('Load Rank Protect (Tracker)', protect); if (kill === null) delete store['Load RP Kill (Tracker)']; else put('Load RP Kill (Tracker)', kill || []);
      mock('Manual Run', [{ json: {} }]);
      return (await run('Run Ledger Row (Tracker)', [{ json: {} }]))[0].json; });
    const P = (m, extra) => [protectRow(m, extra), { key: 'site_other-example|_site', site_id: 'site_other-example', domain: 'other.example', mode: 'off' }];
    const base = await row([], []);
    const d = (r) => +(r.dfs_est_usd - base.dfs_est_usd).toFixed(6);
    const sh = await row(P('shadow'), []);
    const PR = RPT.CONFIG.price_per_read, usd = (n) => +(n * PR).toFixed(4);   // RP phase 8 L1: the measured price ($0.0024 since 2026-12-16)
    check('shadow: its 4 searches (2 live rungs + 2 own keywords, read cap 40 not reached) = 4 x the read price, named in the cost basis', d(sh) === usd(4) && sh.cost_basis.includes('includes $' + usd(4).toFixed(4) + ' for up to 4 clean readings') && /RP Read Tasks Answers/.test(sh.cost_basis), J([base.dfs_est_usd, sh.dfs_est_usd, sh.cost_basis]));
    const on2 = await row(P('on', { read_cap: 2 }), []);
    check('on, read cap 2: 2 reads', d(on2) === usd(2), J([base.dfs_est_usd, on2.dfs_est_usd]));
    const both = await row([protectRow('shadow'), { key: 'site_other-example|_site', site_id: 'site_other-example', domain: 'other.example', mode: 'shadow' }], []);
    check('two shadow websites: 4 + 2 searches = 6 reads', d(both) === usd(6), J(both.dfs_est_usd));
    const off = await row(P('off'), []);
    const k = await row(P('shadow'), [{ key: 'rp:kill', value: 'true' }]);
    const ku = await row(P('shadow'), null);
    check('off, killed, or the kill row unread: nothing added, the row is the base one', [off, k, ku].every(r => r.dfs_est_usd === base.dfs_est_usd && r.cost_basis === base.cost_basis && r.estimated_usd === base.estimated_usd), J([off, k, ku].map(r => r.dfs_est_usd)));
    // M1: a paused website (seo_sites.status, or the run's own scope) reserves nothing; an off ladder reserves nothing for its pages
    const ps = await row(P('shadow'), [], { sites: [{ ...RP_SITES[0], status: 'paused' }, RP_SITES[1]] });
    const pscope = await row(P('shadow'), [], { scope: { site_id: SID, domain: DOM, paused: true } });
    check('M1: a paused website (seo_sites.status paused, or the scope says paused) reserves nothing', ps.dfs_est_usd === base.dfs_est_usd && pscope.dfs_est_usd === (await row([], [], { scope: { site_id: SID, domain: DOM, paused: true } })).dfs_est_usd, J([ps.dfs_est_usd, pscope.dfs_est_usd]));
    for (const st of ['paused', 'archived', 'stopped']) {
      const r = await row(P('shadow'), [], { settings: [{ key: SID + '|lad_p', ladder_id: 'lad_p', domain: DOM, status: st }] });
      check('M1 / L5: ladder ' + st + ' -> only the 2 own keywords are reserved (2 reads)', d(r) === usd(2), J(r.dfs_est_usd)); }
    // L4: the per-run cap holds the money too
    const cap0 = RPT.CONFIG.max_reads_per_run;
    check("a website's read cap (default 40) holds the reservation too", cap0 === 200
      && RPT.reserve({ protect: [protectRow('shadow')], kill: [], cands: { [SID]: { site_id: SID, domain: DOM, cand: Array.from({ length: 300 }, (_, i) => ({ keyword: 'k' + i, location_code: 2784, language_code: 'en', state_key: SID + '|k' + i + '|2784' })) } }, scope: { all_sites: true }, now: NOW }).reads === 40, '');
  });

  // ===================================================================================================================================
  await guard('RPT-10 the carry-over of tasks the queue had not returned', async () => {
    const SN = 'RPT-10 carry-over: a not_ready task is collected for free at the start of the next run, stored under its original key and posted date; queued stays carried, failed / expired becomes failed; never bought twice';
    reset(); begin(SN); const check = mkCheck(SN);
    const NOWC = '2026-12-15T09:00:00.000Z', POSTED = '2026-12-10T09:30:00.000Z';
    const nr = (kw, at, id, extra) => ({ key: RST.readingKey(SID, kw, 2784, at.slice(0, 10)), site_id: SID, domain: DOM, ladder_id: '', keyword: kw, location_code: 2784, checked_at: at,
      site_position: null, site_url: '', target_url: '', target_position: null, own_json: '[]', n: null, clean: false, top10_json: '[]', src: 'queue',
      failed: 'not_ready: the queue had not returned task ' + id + ' after 20 rounds', ...(extra || {}) });
    const [ms, crmP] = PROBE.searches;
    const R = [nr('ms 365 erp', POSTED, 'c-ms', { target_url: 'https://techand.ai/ms-365-erp-uae/' }), nr('dynamics crm partner in uae', POSTED, 'c-crm'), nr('still queued uae', POSTED, 'c-q'),
      nr('queue failed uae', POSTED, 'c-f'), nr('old one uae', '2026-11-10T09:30:00.000Z', 'c-old'),
      { ...nr('done uae', POSTED, 'x'), failed: '', site_position: 4, n: 50, clean: true }];
    const cplan = (protect, kill) => frozenAt(NOWC, async () => { reset(); put('Load RP Readings (Tracker)', R); put('Load Rank Protect (Tracker)', protect);
      if (kill === null) delete store['Load RP Kill (Tracker)']; else put('Load RP Kill (Tracker)', kill || []);
      return (await run('RP Carry Plan', [{ json: {} }])).map(i => i.json); });
    const cp = await cplan([protectRow('shadow')], []);
    check('RP Carry Plan: one free task_get item per not_ready task younger than 25 days, with its task id; the older one is listed to expire',
      J(cp.map(x => x.task_id)) === J(['c-ms', 'c-crm', 'c-q', 'c-f']) && cp.every(x => x.carried && J(x.expired) === J([R[4].key])), J(cp));
    for (const [label, pr, kill] of [['a site that is off', [protectRow('off')], []], ['the kill switch on', [protectRow('shadow')], [{ key: 'rp:kill', value: '1' }]], ['the kill row unread', [protectRow('shadow')], null]]) {
      const x = await cplan(pr, kill); check(label + ': nothing is collected (one skip item)', x.length === 1 && x[0].skip === true, J(x)); }
    const parse = (planItems, answers) => frozenAt(NOWC, async () => { reset(); put('Load RP Readings (Tracker)', R); put('RP Carry Plan', planItems);
      if (answers) put('RP Carry Get', answers); else delete store['RP Carry Get'];
      return (await run('RP Carry Parse', [{ json: {} }])).map(i => i.json); });
    const ans = [answerOf({ ...ms, id: 'c-ms' }), answerOf({ ...crmP, id: 'c-crm' }), { tasks: [{ id: 'c-q', status_code: 40602, status_message: 'Task In Queue.' }] },
      { tasks: [{ id: 'c-f', status_code: 40102, status_message: 'No Search Results.' }] }];
    const rows = await parse(cp, ans);
    const K = (kw) => rows.find(r => r.keyword === kw) || {};
    check('every row is exactly READINGS_COLS', rows.length === 4 && rows.every(r => J(Object.keys(r)) === J(READINGS_COLS)), J(rows.map(r => [r.keyword, Object.keys(r).length])));
    const m = K('ms 365 erp');
    check('a carried task that came back: the reading under its ORIGINAL key (the posted day), checked_at the results page\'s own time (RP phase 8 L4: was the post time), src queue, #8, the target found, clean',
      m.key === R[0].key && m.checked_at === '2026-12-14T23:41:30.000Z' && m.checked_at !== POSTED && m.src === 'queue' && m.site_position === 8 && m.target_position === 8 && m.failed === '' && m.clean === true, J(m).slice(0, 400));
    check('the second one came back too (#22)', K('dynamics crm partner in uae').site_position === 22 && K('dynamics crm partner in uae').key === R[1].key, '');
    check('still queued: nothing written, it is carried again next run', !rows.some(r => r.keyword === 'still queued uae'), '');
    check('failed by the queue: a failed row under the same key with the reason and the task id', K('queue failed uae').key === R[3].key && /^failed: No Search Results\. \(carried task c-f\)$/.test(K('queue failed uae').failed) && K('queue failed uae').site_position === null, J(K('queue failed uae')));
    check('older than 25 days: expired, a failed row under the same key', K('old one uae').key === R[4].key && /^expired: the queue had not returned task c-old within 25 days$/.test(K('old one uae').failed), J(K('old one uae')));
    const only = await parse([{ skip: true, expired: [R[4].key] }], null);
    check('only expired tasks (no task_get run): the expired row is still written', only.length === 1 && only[0].key === R[4].key && /^expired:/.test(only[0].failed), J(only));
    const none = await parse([{ skip: true, expired: [] }], null);
    check('nothing carried: one skip item', none.length === 1 && none[0].skip === true, J(none));
    // the read plan after the carry-over: the carried reading counts as read; a queued one still blocks; a failed one is read again now
    const sites = [{ site_id: SID, domain: DOM, location_code: 2784, language_code: 'en', keywords: 'ms 365 erp, still queued uae, queue failed uae' }];
    const before = await rpPlan({ protect: [protectRow('shadow')], ladders: [], sites, readings: R });
    check('before the carry-over is read: every search with a task still out is blocked (never bought twice)', before.length === 1 && before[0].skip === true, J(before.map(x => x.keyword || x.reason)));
    const after = await rpPlan({ protect: [protectRow('shadow')], ladders: [], sites, readings: R, carried: rows });
    check('after it: the search the queue failed is read again in this run, the one that came back is read (5 days ago), the queued one stays blocked',
      J(after.map(x => x.keyword)) === J(['queue failed uae']), J(after.map(x => x.keyword || x.reason)));
  });

  // ===================================================================================================================================
  await guard('RPT-11 C1.3 read method', async () => {
    const SN = 'RPT-11 C1.3: readings with different read methods are never compared (no climb, no drop, no alert, a plain note); the same method compares as before; the tracker caches only its own kind';
    reset(); begin(SN); const check = mkCheck(SN);
    check('one constant: RM.READ_METHOD pr1, RM.RESOLVE true; RPT sends the same on the clean readings', RM.READ_METHOD === 'pr1' && RM.RESOLVE === true && RPT.CONFIG.resolve_poisoned_results === true, '');
    const n1 = await report('methodN1', null);
    const p1 = n1.find(o => o.ladder_id === PEP) || {};
    const pos1 = (p1.positions || []).find(r => r.keyword === 'peppol uae') || {};
    check('week N "" not found, week N+1 pr1 #8: no climb (delta null, flagged not compared)', pos1.position === 8 && pos1.delta === null && pos1.previous === null && pos1.read_method_changed === true, J(pos1).slice(0, 300));
    check('...not in gains, drops, moves, own gains or confirmed drops', !J(p1.gains || []).includes('peppol') && !J(p1.drops || []).includes('peppol') && !(p1.moves || []).some(m => m.keyword === 'peppol uae')
      && !J(p1.own_gains || []).includes('peppol') && !(p1.confirmed_drops || []).length, J({ g: p1.gains, m: p1.moves }));
    check('...the plain note is on the item, in the mail and in the callback', /^We improved how we read Google's results this week, so this week's position for "peppol uae" is not compared with earlier ones\.$/.test(p1.read_method_note || '')
      && J(p1.not_compared_reads) === J(['peppol uae']) && String(p1.html).includes('We improved how we read Google&#39;s results this week') || String(p1.html).includes("We improved how we read Google's results this week"), p1.read_method_note);
    const cb1 = JSON.parse(callbacks(TR, [p1])[0]);
    check('...callback carries read_method_note and not_compared_reads', cb1.read_method_note === p1.read_method_note && J(cb1.not_compared_reads) === J(['peppol uae']), J(cb1).slice(0, 200));
    check('the note follows the copy rules (no em dash, curly quotes, ellipsis, cause words)', !/[—“”‘’…]|because|caused|due to/i.test(RM.NOTE + RM.noteFor(['a', 'b'])), RM.noteFor(['a', 'b']));
    const n2 = await report('methodN2', null);
    const p2 = n2.find(o => o.ladder_id === PEP) || {};
    const pos2 = (p2.positions || []).find(r => r.keyword === 'peppol uae') || {};
    check('week N+2 pr1 #15 after pr1 #8: a normal comparison (delta -7, a drop line), no note for this ladder', pos2.previous === 8 && pos2.delta === -7 && J(p2.drops || []).includes('peppol uae') && !p2.read_method_note && !pos2.read_method_changed, J({ pos2, drops: p2.drops }).slice(0, 400));
    check('confirmed drops never mix methods: the "" baseline is not a step of a pr1 sequence', RPT.confirmedDrops({ domain: DOM, rows: [{ keyword: 'k', current: 30, at: '2026-12-14T08:00:00Z', read_method: 'pr1' }],
      hist: [{ domain: DOM, keyword: 'k', device: 'desktop', checked_at: '2026-11-30T08:00:00Z', position: 5 }, { domain: DOM, keyword: 'k', device: 'desktop', checked_at: '2026-12-07T08:00:00Z', position: 20, read_method: 'pr1' }] }).length === 0, '');
    // the results-page cache: a reading stored today by another path (no method) is not used by the tracker; its own kind is
    const CK = [{ keyword: 'peppol uae', body: [{ keyword: 'peppol uae', location_code: 2784, language_code: 'en', depth: 50, load_async_ai_overview: true, device: 'desktop', os: 'windows', resolve_poisoned_results: true }] }];
    const split = (marked) => frozenAt('2026-12-15T09:00:00.000Z', async () => { reset();
      const keys = (await run('SERP Cache Keys (Tracker)', CK.map(j => ({ json: j })))).map(i => i.json); put('SERP Cache Keys (Tracker)', keys);
      const v = { v: 1, keyword: 'peppol uae', location_code: 2784, language_code: 'en', device: 'desktop', day: '2026-12-15', at: '2026-12-15T07:00:00.000Z', datetime: '2026-12-15 07:00:00 +00:00', task_id: 't0', cost: 0.015,
        depth: 50, aio_loaded: true, empty: false, se_results_count: 1000, item_types: ['organic'], ai_overview_seen: false, path: '',
        items: [{ type: 'organic', rank_group: 1, rank_absolute: 1, domain: 'example.com', url: 'https://example.com/' }], ...(marked ? { read_method: 'pr1' } : {}) };
      return (await run('SERP Cache Split (Tracker)', [{ json: { key: keys[0].serp_cache_key, kind: 'serp', site_id: '', value: JSON.stringify(v), updated_at: v.at } }])).map(i => i.json); });
    const un = await split(false), mk = await split(true);
    check('a results page read today WITHOUT the tracker\'s method is bought again (not used)', un.length === 1 && !un[0].serp_cache_all_read && un[0].keyword === 'peppol uae', J(un));
    check('one read today the tracker\'s way is used at no cost', mk.length === 1 && mk[0].serp_cache_all_read === true, J(mk));
    check('what the tracker stores carries its method (RM.markCache)', JSON.parse(RM.markCache({ key: 'k', value: '{"v":1}' }).value).read_method === 'pr1' && RM.cacheOk(RM.markCache({ key: 'k', value: '{"v":1}' })), '');
  });
  // ===================================================================================================================================
  await guard('RPT-12 who is read: paused, off ladders, the fit gate, no market, one rule with the Site Tracker, the run cap', async () => {
    const SN = 'RPT-12 F-TRK M1 / M2 / L1 / L4 / L5: a paused website or an off ladder is never read; own keywords pass the fit gate; a rung with no market is refused with its reason; RP Plan and RP Read Plan share RPC; one cap a run';
    reset(); begin(SN); const check = mkCheck(SN);
    const P = [protectRow('shadow'), { key: 'site_other-example|_site', site_id: 'site_other-example', domain: 'other.example', mode: 'off' }];
    const kw = (a) => a.filter(x => x.rp).map(x => x.keyword).sort();
    const all4 = ['e invoicing uae', 'ms 365 erp', 'peppol access point uae', 'peppol uae'];
    const a = await rpPlan({ protect: P });
    check('the baseline: 2 live rungs + 2 own keywords', J(kw(a)) === J(all4), J(kw(a)));
    const ps = await rpPlan({ protect: P, sites: [{ ...RP_SITES[0], status: 'paused' }, RP_SITES[1]] });
    check('M1: a paused website (seo_sites.status paused) is never read: one skip item that says so', ps.length === 1 && ps[0].skip === true && /paused/.test(ps[0].reason), J(ps));
    const pscope = await rpPlan({ protect: P, scope: { site_id: SID, domain: DOM, paused: true } });
    check('M1: a run whose scope says the website is paused reads nothing for it', pscope.length === 1 && pscope[0].skip === true && /paused/.test(pscope[0].reason), J(pscope));
    for (const st of ['paused', 'archived', 'stopped']) {
      const r = await rpPlan({ protect: P, settings: [{ key: SID + '|lad_p', ladder_id: 'lad_p', domain: DOM, status: st }] });
      check('M1 / L5: a ' + st + ' ladder\'s pages are not read; the own keywords still are', J(kw(r)) === J(['e invoicing uae', 'ms 365 erp']), J(kw(r))); }
    const act = await rpPlan({ protect: P, settings: [{ key: SID + '|lad_p', ladder_id: 'lad_p', domain: DOM, status: 'active' }, { key: SID + '|_site', ladder_id: '', status: 'paused' }] });
    check('an active ladder (and the _site defaults row) changes nothing', J(kw(act)) === J(all4), J(kw(act)));
    const g = await rpPlan({ protect: P, sites: [{ ...RP_SITES[0], keywords: 'e invoicing uae, ms 365 erp, emaratax login, fta portal' }, RP_SITES[1]] });
    check('M2: an own keyword the fit gate refuses (a government portal) is never bought', J(kw(g)) === J(all4), J(kw(g)));
    const NOMKT = { ladder_id: 'lad_n', domain: DOM, head_keyword: 'crm uae', rung: 4, page_no: 1, keyword: 'crm uae', status: 'published', page_exists: true, location_code: '', language_code: 'en', target_url: 'https://www.techand.ai/crm/' };
    const nm = await rpPlan({ protect: P, ladders: [...RP_LADS, NOMKT] });
    const cs = RPT.candsOf({ protect: P, scope: { all_sites: true }, sites: RP_SITES, ladders: [...RP_LADS, NOMKT], settings: [], monitors: [], gate: { ctx: (c) => FITR.ctx(c), rungs: (r, c, o) => FITR.rungs(r, c, o) } })[SID];
    check('L1: a live rung with no market of its own is never read in the website\'s market; it is listed with the reason',
      J(kw(nm)) === J(all4) && cs.skipped.some(s => s.keyword === 'crm uae' && /no market is stored on its ladder \(location_code\)/.test(s.reason)), J([kw(nm), cs.skipped]));
    // M2: one rule. The Site Tracker's RP Plan and the Rank Tracker's RP Read Plan + reservation carry the same RPC kit and call it with the gate
    const ST = wf('SEO_Agent_Site_Tracker.json');
    const rpcOf = (n) => ((n && n.parameters.jsCode) || '').match(/const RPC = \(\(\) => \{[\s\S]*?\n\}\)\(\);/);
    const blocks = [rpcOf(ST.nodes.find(n => n.name === 'RP Plan')), rpcOf(node('RP Read Plan')), rpcOf(node('Run Ledger Row (Tracker)'))];
    check('M2: RP Plan (Site Tracker), RP Read Plan and the reservation carry the SAME RPC kit, byte for byte', blocks.every(b => b) && blocks.every(b => b[0] === blocks[0][0])
      && blocks[0][0] === rpcOf({ parameters: { jsCode: fs.readFileSync(path.join(ROOT, 'v5/code/_rp_cand.js'), 'utf8') } })[0], J(blocks.map(b => b && b[0].length)));
    const stPlan = ST.nodes.find(n => n.name === 'RP Plan').parameters.jsCode;
    check('M2: both call RPC.site with their own fit gate (FITR.ctx / FITR.rungs in the node code)', /RPC\.site\(/.test(stPlan) && /FITR\.rungs\(/.test(stPlan) && /FITR\.ctx\(/.test(stPlan)
      && /RPT\.candsOf\(/.test(node('RP Read Plan').parameters.jsCode) && /FITR\.ctx\(/.test(node('RP Read Plan').parameters.jsCode), '');
    const direct = RPC.site({ site_id: SID, domain: DOM, site: RP_SITES[0], ladders: RP_LADS, settings: [], competitors: [], gate: { ctx: (c) => FITR.ctx(c), rungs: (r, c, o) => FITR.rungs(r, c, o) }, stateKey: RST.stateKey });
    check('M2: the state reader\'s searches (RPC.site) are exactly the paid reader\'s (state keys)', J(direct.cand.map(c => c.state_key).sort()) === J(a.filter(x => x.rp).map(x => x.state_key).sort()), J(direct.cand.map(c => c.state_key)));
    // L4: one cap for the whole run, over every website (the website read longest ago first); the reservation holds the same number
    const many = (sid, dom, n) => ({ site_id: sid, domain: dom, cand: Array.from({ length: n }, (_, i) => ({ keyword: 'k' + i, location_code: 2784, language_code: 'en', ladder_id: '', rung: 0, target_url: '', src: 'watch', state_key: RST.stateKey(sid, 'k' + i, 2784) })) });
    const prot3 = ['site_a-example', 'site_b-example', 'site_c-example'].map(s => ({ key: s + '|_site', site_id: s, domain: s.replace(/^site_/, '').replace('-', '.'), mode: 'shadow', read_cap: 100 }));
    const cands3 = Object.fromEntries(prot3.map(p => [p.site_id, many(p.site_id, p.domain, 100)]));
    const rd = [{ key: 'x', site_id: 'site_a-example', keyword: 'old', location_code: 2784, checked_at: '2026-12-01T08:00:00.000Z', src: 'queue', failed: '' }];
    const p3 = RPT.plan({ protect: prot3, kill: [], cands: cands3, states: [], readings: rd, history: [], scope: { all_sites: true }, now: NOW });
    const rs3 = RPT.reserve({ protect: prot3, kill: [], cands: cands3, scope: { all_sites: true }, now: NOW });
    const per = (s) => p3.items.filter(i => i.site_id === s).length;
    check('L4: 3 websites x 100 searches, run cap ' + RPT.CONFIG.max_reads_per_run + ': 200 bought, the never-read websites first, the rest deferred with the reason',
      RPT.CONFIG.max_reads_per_run === 200 && p3.items.length === 200 && per('site_b-example') === 100 && per('site_c-example') === 100 && per('site_a-example') === 0
      && p3.deferred.length === 1 && p3.deferred[0].site_id === 'site_a-example' && p3.deferred[0].searches === 100 && /at most 200 searches over every website/.test(p3.deferred[0].reason), J([p3.items.length, p3.deferred]));
    check('L4: the reservation holds the same 200 readings (200 x the read price), not 300', rs3.reads === 200 && rs3.usd === +(200 * RPT.CONFIG.price_per_read).toFixed(4), J(rs3));
  });

  // ===================================================================================================================================
  await guard('RPT-13 M4 unknown posts are never re-posted; M3 a malformed answer or a failing RP node never touches the report, the callback or the settle', async () => {
    const SN = 'RPT-13 F-TRK M4 + M3: the paid post is re-sent only after a 4xxxx refusal; an unknown answer is post_unknown and blocks a re-buy; a malformed queue answer is one not_ready row; a failing RP node is one ops alert; the off sites\' report, callback and settle stay byte for byte';
    reset(); begin(SN); const check = mkCheck(SN);
    const kw2 = (a) => a.filter(x => x.rp).map(x => x.keyword).sort();
    // ---- M4 ----
    const created = { status_code: 20000, tasks: [{ id: 't-ok', status_code: 20100, status_message: 'Task Created.' }] };
    const refused = { status_code: 20000, tasks: [{ id: 't-r', status_code: 40501, status_message: 'Invalid Field: device.' }] };
    const rate = { status_code: 20000, tasks: [{ id: '', status_code: 40202, status_message: 'Rate limit per minute exceeded.' }] };
    const envRef = { status_code: 40100, status_message: 'You are not authorized.', tasks: [] };
    const sock = { error: { message: 'socket hang up', code: 'ECONNRESET' } };
    const s5 = { status_code: 20000, tasks: [{ id: 't-5', status_code: 50000, status_message: 'Internal Error.' }] };
    const odd = { tasks: 'garbage' };
    const kinds = [created, refused, rate, envRef, sock, s5, odd, null].map(x => RPT.postOutcome(x).kind);
    check('M4: postOutcome: created / refused (task 4xxxx) / refused (rate limit) / refused (envelope 4xxxx) / unknown (socket reset, 5xxxx, a shape we cannot read, no answer)',
      J(kinds) === J(['created', 'refused', 'refused', 'refused', 'unknown', 'unknown', 'unknown', 'unknown']), J(kinds));
    const Q = (k) => ({ rp: true, site_id: SID, domain: DOM, ladder_id: '', rung: 0, keyword: k, location_code: 2784, language_code: 'en', target_url: '', src: 'watch', state_key: RST.stateKey(SID, k, 2784), body: [{ keyword: k }] });
    const reqs = ['a uae', 'b uae', 'c uae', 'd uae'].map(Q);
    const retry = async (answers) => { reset(); put('Any RP Reads?', reqs); return (await run('RP Read Tasks Retry Plan', answers.map(j => ({ json: j })))).map(i => i.json); };
    const rr = await retry([sock, s5, rate, created]);
    check('M4: RP Read Tasks Retry Plan re-sends the rate-limit refusal only: never the socket reset (the task may exist and be billed) nor the 5xxxx',
      rr.length === 1 && rr[0].is_retry === true && rr[0].retry_of === 2 && rr[0].keyword === 'c uae', J(rr).slice(0, 400));
    const rr2 = await retry([sock, s5, odd, created]);
    check('M4: nothing definite to re-send -> no retry at all', rr2.length === 1 && rr2[0].skip === true && rr2[0].is_retry === false, J(rr2).slice(0, 300));
    const parse = async (plan, answers, rounds) => frozenAt('2026-12-15T09:10:00.000Z', async () => { reset(); put('RP Read Plan', plan); put('RP Read Tasks Answers', answers);
      for (const [n, w, g] of (rounds || [])) { put('RP Wait (' + n + ')', w); put('RP Get (' + n + ')', g); }
      return (await run('RP Read Parse', [{ json: {} }])).map(i => i.json); });
    const pr = await parse(reqs, [sock, s5, refused, created]);
    check('M4: RP Read Parse: socket reset and 5xxxx -> post_unknown (not posted again), 4xxxx -> not_sent, created and not back -> not_ready with its task id',
      /^post_unknown: socket hang up/.test(pr[0].failed) && /^post_unknown: Internal Error\./.test(pr[1].failed) && /^not_sent: Invalid Field/.test(pr[2].failed)
      && /^not_ready: the queue had not returned task t-ok after 20 rounds$/.test(pr[3].failed) && pr.every(r => J(Object.keys(r)) === J(READINGS_COLS)), J(pr.map(r => r.failed)));
    const rdOf = (k, at, failed) => ({ key: RST.readingKey(SID, k, 2784, at.slice(0, 10)), site_id: SID, keyword: k, location_code: 2784, checked_at: at, src: 'queue', failed });
    const sites1 = [{ site_id: SID, domain: DOM, location_code: 2784, language_code: 'en', keywords: 'a uae, b uae, c uae, d uae' }];
    const blk = await rpPlan({ protect: [protectRow('shadow')], ladders: [], sites: sites1, readings: [rdOf('a uae', '2026-12-14T09:00:00.000Z', 'post_unknown: socket hang up (the task may exist and be billed, so it is not posted again)'),
      rdOf('b uae', '2026-12-01T09:00:00.000Z', 'post_unknown: socket hang up'), rdOf('c uae', '2026-12-14T09:00:00.000Z', 'not_sent: Invalid Field: device.')] });
    check('M4: a post_unknown search is not bought again within ' + RPT.CONFIG.gap_days + ' days (an older one is); a not_sent one is read again now',
      J(kw2(blk)) === J(['b uae', 'c uae', 'd uae']), J(kw2(blk)));
    // ---- M3: a malformed queue answer is that search's row, never a failed run ----
    const ms = PROBE.searches[0];
    const bad = { status_code: 20000, tasks: [{ id: 't-bad', status_code: 20000, result: [{ keyword: 'a uae', get items() { throw new Error('malformed items'); } }] }] };
    const two = [Q('a uae'), { ...Q(ms.kw), location_code: ms.loc }];
    const pm = await parse(two, [{ status_code: 20000, tasks: [{ id: 't-bad', status_code: 20100 }] }, { status_code: 20000, tasks: [{ id: ms.id, status_code: 20100 }] }],
      [[1, [{ task_id: 't-bad' }, { task_id: ms.id }], [bad, answerOf(ms)]]]);
    check('M3: a ready answer that cannot be read -> not_ready with its task id (collected free next run); the other search is read as normal',
      pm.length === 2 && /^not_ready: the queue answer of task t-bad could not be read \(malformed items\)/.test(pm[0].failed) && RPT.taskIdOf(pm[0].failed) === 't-bad'
      && pm[1].failed === '' && pm[1].site_position > 0 && !pm.some(r => r.rp_error), J(pm.map(r => [r.keyword, r.failed, r.site_position])));
    const ck = await (async () => { reset(); put('RP Wait (1)', [{ task_id: 't-bad', keyword: 'a uae' }, { task_id: ms.id }]); put('RP Get (1)', [{ get tasks() { throw new Error('torn answer'); } }, answerOf(ms)]);
      return (await run('RP Check (1)', [{ json: {} }])).map(i => i.json); })();
    check('M3: RP Check: a torn answer stays pending (asked again next round, marked unreadable); the ready one is not', ck.length === 1 && ck[0].task_id === 't-bad' && ck[0].round === 2 && /torn answer/.test(ck[0].unreadable), J(ck));
    // ---- M3: a node that fails is one explicit item, then one ops alert row; never silent ----
    const thrower = { rp: true, get keyword() { throw new Error('injected failure'); }, site_id: SID };
    const col = await (async () => { reset(); put('RP Read Plan', [thrower]); put('RP Read Tasks Answers', [created]); return (await run('RP Read Collect', [{ json: {} }])).map(i => i.json); })();
    check('M3: a failing RP node returns ONE item { skip, rp_error, rp_node } instead of failing the run', col.length === 1 && col[0].skip === true && col[0].rp_node === 'RP Read Collect' && /injected failure/.test(col[0].rp_error), J(col));
    const outcome = (prior, stores) => frozenAt('2026-12-16T10:00:00.000Z', async () => { reset(); put('Load RP Alerts (Tracker)', prior); for (const [n, v] of stores) put(n, v);
      return (await run('RP Outcome (Tracker)', [{ json: {} }])).map(i => i.json); });
    const o1 = await outcome([], [['RP Read Plan', reqs], ['RP Read Collect', col]]);
    const OA = (node('Save RP Alert (Tracker)').parameters.columns.schema || []).map(c => c.id);
    check('M3: RP Outcome: one high ops alert row for the week (rank-protect-failed|rank-tracker|2026-12-14) naming the node and the error, booked for the retry sweep, only seo_ops_alerts columns',
      o1.length === 1 && o1[0].alert_key === 'rank-protect-failed|rank-tracker|2026-12-14' && o1[0].node === 'RP Read Collect' && /injected failure/.test(o1[0].message) && o1[0].severity === 'high'
      && o1[0].count === 1 && o1[0].mode === 'rank_protect' && o1[0].next_attempt_at && Object.keys(o1[0]).every(k => OA.includes(k)) && !('delivered' in o1[0]), J(o1).slice(0, 500));
    const o2 = await outcome([{ alert_key: 'rank-protect-failed|rank-tracker|2026-12-14', count: 2, first_seen_at: '2026-12-14T09:00:00.000Z', attempts: 1 }], [['RP Read Collect', col]]);
    check('M3: the same week again: counted (3), first sighting kept', o2[0].count === 3 && o2[0].first_seen_at === '2026-12-14T09:00:00.000Z', J(o2[0]).slice(0, 300));
    const o3 = await outcome([], [['RP Read Plan', reqs], ['RP Read Parse', pr], ['RP Read Collect', [{ error: 'Cannot read properties of undefined' }]]]);
    check('M3: the second net (an n8n error item from onError) is caught too', o3.length === 1 && o3[0].node === 'RP Read Collect' && /Cannot read properties/.test(o3[0].message), J(o3).slice(0, 300));
    const o4 = await outcome([], [['RP Read Plan', reqs], ['RP Read Parse', pr]]);
    check('M3: no failure -> no alert (a not_ready / post_unknown row is a reading, not a failure)', o4.length === 1 && o4[0].skip === true, J(o4));
    // fix-kit2 L-5: RP Outcome itself fails (the node that turns failures into alerts): one alert row says so, never silent
    const o5 = await outcome([], [['RP Read Plan', reqs], ['RP Read Collect', [{ skip: true, get rp_error() { throw new Error('injected outcome failure'); }, rp_node: 'RP Read Collect' }]]]);
    check('fix-kit2 L-5: RP Outcome failing itself writes ONE ops alert row (rank-protect-failed|rank-tracker|2026-12-14, high, the error named), only seo_ops_alerts columns',
      o5.length === 1 && o5[0].alert_key === 'rank-protect-failed|rank-tracker|2026-12-14' && o5[0].severity === 'high' && /injected outcome failure/.test(o5[0].message) && Object.keys(o5[0]).every(k => OA.includes(k)) && !o5[0].skip, J(o5).slice(0, 500));
    // fix-kit2 L-5: RP Read Tasks Answers crashes after its posts were paid: the isolation item carries the posts' estimate, never $0
    const ans = await (async () => { reset(); const torn = () => ({ get tasks() { throw new Error('torn answers'); }, get id() { throw new Error('torn answers'); } });
      put('RP Read Tasks', [torn(), torn(), torn()]); return (await run('RP Read Tasks Answers', [{ json: {} }])).map(i => i.json); })();
    check('fix-kit2 L-5: RP Read Tasks Answers crashing returns one isolation item that keeps what the 3 posted reads may have cost (extra_est_usd, counted as spent)',
      ans.length === 1 && ans[0].skip === true && ans[0].rp_node === 'RP Read Tasks Answers' && ans[0].extra_est_usd > 0 && /could not be read/.test(ans[0].extra_est_basis || ''), J(ans).slice(0, 500));
    // ---- M3 failure injection: a shadow site's malformed queue answers + a failed RP node; the off site's report, callback and settle ----
    const garbage = () => { put('Load RP Readings (Tracker)', [{ key: 'k1', site_id: 'site_shadow-example', top10_json: '{bad', checked_at: 'x' }]);
      put('RP Read Plan', [{ rp: true, site_id: 'site_shadow-example', domain: 'shadow.example', keyword: 'erp uae', location_code: 2784 }]); put('RP Read Collect', col);
      put('RP Get (1)', [bad, { tasks: 'garbage' }]); put('RP Read Parse', pm); put('RP Outcome (Tracker)', o1); };
    const P2 = { protect: [protectRow('off'), { key: 'site_shadow-example|_site', site_id: 'site_shadow-example', domain: 'shadow.example', mode: 'shadow' }], kill: [],
      states: [{ key: RST.stateKey('site_shadow-example', 'erp uae', 2784), site_id: 'site_shadow-example', keyword: 'erp uae', location_code: 2784, state: 'watch' }] };
    const strip = (o) => { const c = JSON.parse(J(o)); delete c.confirmed_drops; return c; };
    const stripS = (s) => { const c = JSON.parse(s); delete c.confirmed_drops; return JSON.stringify(c); };
    for (const v of ['base', 'drop']) {
      const outs = await report(v, P2, garbage);
      check(v + ': the off site\'s report beside a shadow site whose RP failed is the base build\'s byte for byte', outs.length === GOLD[v].items && sha(J(outs.map(strip))) === GOLD[v].report, sha(J(outs.map(strip))));
      check(v + ': and so is every callback', J(callbacks(TR, outs).map(c => sha(stripS(c)))) === J(GOLD[v].callbacks), ''); }
    const settle = async (code, extra) => frozenAt('2026-12-15T09:30:00.000Z', async () => { reset();
      put('Run Ledger Row (Tracker)', [{ id: 1, run_id: 'test-exec', key: 'schedule:rank_tracker', mode: 'rank_tracker', status: 'reserved', est_usd: 0, dfs_est_usd: 0.25, created_at: '2026-12-15T09:00:00.000Z' }]);
      put('Tracker Report', [{ ladder_id: PEP, domain: DOM, cost_usd: 0.0215 }]);
      if (extra) extra();
      return (await run(code, [{ json: {} }]))[0].json; });
    const s0 = await settle('Ledger Settle (Tracker)', null);
    const s1 = await settle('Ledger Settle (Tracker)', garbage);
    check('the first settle (before the RP chain) is the same with or without a failed RP chain beside it', J(s0) === J(s1) && s0.status === 'done' && s0.dfs_usd === 0.0215, J([s0.dfs_usd, s1.dfs_usd, s0.status]));
    const s2 = await settle('RP Ledger Settle (Tracker)', () => { garbage(); put('RP Read Tasks Answers', [{ ...created, __dfs: { cost_usd: 0.0033 } }, sock, odd]);
      put('RP Balance End (Tracker)', [{}]); put('Load RP Run Ledger (Tracker)', []); });
    check('the RP settle after a run with malformed answers still settles the row: the report\'s money + the paid post that was answered, nothing for the unknown ones',
      s2.status === 'done' && s2.run_id === 'test-exec' && s2.dfs_usd === 0.0248, J([s2.status, s2.dfs_usd, s2.cost_basis]).slice(0, 400));
    // fix-kit2 L-5: the crash above reaches the RP settle as estimated money (both settles never drop it)
    const s3 = await settle('RP Ledger Settle (Tracker)', () => { put('RP Read Tasks Answers', ans); put('RP Balance End (Tracker)', [{}]); put('Load RP Run Ledger (Tracker)', []); });
    check('fix-kit2 L-5: the RP settle after RP Read Tasks Answers crashed: the report\'s money measured, the unread posts in estimated_usd and the basis',
      s3.status === 'done' && s3.dfs_usd === 0.0215 && s3.estimated_usd >= ans[0].extra_est_usd && /could not be read/.test(s3.cost_basis), J([s3.status, s3.dfs_usd, s3.estimated_usd, s3.cost_basis]).slice(0, 500));
    // fix-kit2 L-7: the second settle on a row the FIRST settle already closed (status done, settled_at set): the RP reads billed after it
    // are still counted, on the same run's row, once (the report's money and the reads; the first settle's own figure is not added twice)
    const s4 = await frozenAt('2026-12-15T09:30:00.000Z', async () => { reset();
      const closed = { id: 1, run_id: 'test-exec', key: 'schedule:rank_tracker', mode: 'rank_tracker', status: 'done', est_usd: 0, dfs_est_usd: 0.25, dfs_usd: 0.0215, settled_usd: 0,
        created_at: '2026-12-15T09:00:00.000Z', settled_at: '2026-12-15T09:10:00.000Z', dfs_balance: 30 };
      put('Run Ledger Row (Tracker)', [closed]); put('Tracker Report', [{ ladder_id: PEP, domain: DOM, cost_usd: 0.0215 }]);
      put('RP Read Tasks Answers', [{ ...created, __dfs: { cost_usd: 0.0066 } }]); put('RP Balance End (Tracker)', [{}]); put('Load RP Run Ledger (Tracker)', [closed]);
      return (await run('RP Ledger Settle (Tracker)', [{ json: {} }]))[0].json; });
    check('fix-kit2 L-7: second settle on a row the first settle closed: status done, same run, the report\'s money + the RP reads once (0.0281)',
      s4.status === 'done' && s4.run_id === 'test-exec' && s4.dfs_usd === 0.0281, J([s4.status, s4.run_id, s4.dfs_usd, s4.dfs_source, s4.cost_basis]).slice(0, 500));
    // RP phase 8 L1: the account moved $0.0144 for 6 reads while the posts reported $0.0216 (the reservation): a 50% gap is never "which agrees"
    const s5l1 = await frozenAt('2026-12-15T09:30:00.000Z', async () => { reset();
      const mine = { id: 1, run_id: 'test-exec', key: 'schedule:rank_tracker', mode: 'rank_tracker', status: 'reserved', est_usd: 0, dfs_est_usd: 0.25, created_at: '2026-12-15T09:00:00.000Z', dfs_balance: 30 };
      put('Run Ledger Row (Tracker)', [mine]); put('Tracker Report', [{ ladder_id: PEP, domain: DOM, cost_usd: 0 }]);
      put('RP Read Tasks Answers', [{ ...created, __dfs: { cost_usd: 0.0216 } }]); put('RP Balance End (Tracker)', [{ tasks: [{ result: [{ money: { balance: 29.9856 } }] }] }]); put('Load RP Run Ledger (Tracker)', [mine]);
      return (await run('RP Ledger Settle (Tracker)', [{ json: {} }]))[0].json; });
    check('RP phase 8 L1: a 50% gap between the tasks ($0.0216) and the account ($0.0144) is reported with its size, never "which agrees"; the account is the figure',
      s5l1.dfs_usd === 0.0144 && !!s5l1.dfs_run && !/which agrees/.test(s5l1.dfs_run.basis) && /50(\.0)?%/.test(s5l1.dfs_run.basis) && s5l1.dfs_run.within === false, J([s5l1.dfs_usd, s5l1.dfs_source, s5l1.dfs_run]).slice(0, 600));
    check('RP phase 8 L1: the read price is the measured $0.0024 (phase 8, 2026-12-16)', RPT.CONFIG.price_per_read === 0.0024, RPT.CONFIG.price_per_read);
  });

  // ===================================================================================================================================
  // RPT-14 (fix-kit H1 / H6 / M6, REVIEW_SEO 2026-12-16): the confirmed-drop rule on every site. The same cases run in the app
  // (app/shared/src/rank-drop.parity.test.ts): engine and app give identical answers.
  await guard('RPT-14 fix-kit confirmed-drop rule', async () => {
    const SN = 'RPT-14 fix-kit H1 / H6 / M6: a drop is confirmed only against a baseline held over several checks, compared with the baseline pages, never across read methods, never against Search Console';
    reset(); begin(SN); const check = mkCheck(SN);
    const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'rank_drop_cases.json'), 'utf8'));
    for (const c of F.cases) {
      const list = c.readings.map(r => ({ position: r.p, checked_at: r.at, ...(r.m != null ? { read_method: r.m } : {}), poisoned: !!r.poisoned, ...(r.bp ? { before_publish: true } : {}), snapshot: r.snap || null }));
      const d = RPT.dropOf(list, { google: c.google_rows ? RPT.gscOf(c.google_rows, '', 'k') : (c.google || null) }); const got = { drop: d.drop, reason: d.reason, baseline: d.baseline, line: d.line };
      check('case: ' + c.name, J(got) === J(c.expect), J(got) + ' want ' + J(c.expect));
    }
    // the production series through the report's own entry point (as Tracker Report calls it): "ms 365 erp" 30, 39, -1, 0, 32, 0, 5, 0, 0
    const MS = [['2026-10-19', 30], ['2026-10-26', 39], ['2026-11-02', -1], ['2026-11-09', 0], ['2026-11-16', 32], ['2026-11-23', 0], ['2026-11-30', 5], ['2026-12-07', 0]];
    const hist = MS.map(([d, p]) => ({ domain: DOM, keyword: 'ms 365 erp', device: 'desktop', checked_at: d + 'T08:00:00Z', position: p }));
    const ms = RPT.confirmedDrops({ domain: DOM, rows: [{ keyword: 'ms 365 erp', current: 0, at: '2026-12-14T08:00:00Z' }], hist });
    check('fix-kit H1: techand "ms 365 erp" (30, 39, -1, 0, 32, 0, 5, 0, 0) is NOT "not in the top 50 in the last two checks (was #5)"', ms.length === 0, J(ms));
    // Search Console contradicts: the query history row for the search and the page says it holds about #6 with a usable figure
    const H5 = [['2026-10-19', 5], ['2026-10-26', 6], ['2026-11-02', 5], ['2026-11-09', 14]].map(([d, p]) => ({ domain: DOM, keyword: 'k', device: 'desktop', checked_at: d + 'T08:00:00Z', position: p }));
    const rowsNow = [{ keyword: 'k', current: 15, at: '2026-11-16T08:00:00Z' }];
    check('two readings past the line after a held #5: confirmed without a Search Console row', RPT.confirmedDrops({ domain: DOM, rows: rowsNow, hist: H5 }).length === 1, '');
    const qr = [{ domain: DOM, query: 'k', period_end: '2026-11-14', position: 6.1, impressions: 40, prev_position: 5.6, prev_impressions: 44 }];
    check('fix-kit H1: Search Console shows it at about #6 with 40 impressions (usable, fresh): not confirmed', RPT.confirmedDrops({ domain: DOM, rows: rowsNow, hist: H5, query_rows: qr }).length === 0, '');
    check('...a thin Search Console row (3 impressions) does not overrule our checks', RPT.confirmedDrops({ domain: DOM, rows: rowsNow, hist: H5, query_rows: [{ ...qr[0], impressions: 3 }] }).length === 1, '');
    // the page-changed guard compares with the BASELINE's results page, not only the reading just before
    const page = (ds) => J({ device: 'desktop', top: ds.map((d, i) => ({ p: i + 1, u: 'https://' + d + '/page' })) });   // the stored snapshot_json shape
    const A = ['a.ae', 'b.com', 'c.ae', 'd.com', 'e.ae', 'f.com', 'g.ae', 'h.com', 'i.ae', 'j.com'], Z = ['p.ae', 'q.com', 'r.ae', 's.com', 't.ae', 'u.com', 'v.ae', 'w.com', 'x.ae', 'y.com'];
    const snapRows = [['2026-10-19', 5, A], ['2026-10-26', 6, A], ['2026-11-02', 5, A], ['2026-11-09', 14, Z]].map(([d, p, t]) => ({ position: p, checked_at: d + 'T08:00:00Z', snapshot: page(t) }));
    const pc = RPT.dropOf([...snapRows, { position: 15, checked_at: '2026-11-16T08:00:00Z', snapshot: page(Z) }]);
    check('fix-kit H1: the fallen readings share the same NEW page with each other but not with the baseline\'s page: page_changed, not a drop', pc.drop === false && pc.reason === 'page_changed', J(pc));
    // H6: RM.of on both sides of the DataForSEO default switch
    check('fix-kit H6: RM.SWITCH_DATE is 2026-12-21', RM.SWITCH_DATE === '2026-12-21', RM.SWITCH_DATE);
    check('fix-kit H6: a row with no read_method checked 2026-12-20 is "" (old reading); one checked 2026-12-21 or later is pr1 (DataForSEO resolves by default)',
      RM.of({ checked_at: '2026-12-20T23:00:00Z' }) === '' && RM.of({ checked_at: '2026-12-21T06:00:00Z' }) === 'pr1' && RM.of({ checked_at: '2027-01-04T08:00:00Z' }) === 'pr1', J([RM.of({ checked_at: '2026-12-20T23:00:00Z' }), RM.of({ checked_at: '2026-12-21T06:00:00Z' })]));
    check('fix-kit H6: a stamped row keeps its stamp on either side; RM.cacheOk still needs the tracker\'s own stamp', RM.of({ checked_at: '2026-12-28', read_method: 'xx' }) === 'xx' && RM.of({ checked_at: '2026-11-28', read_method: 'pr1' }) === 'pr1'
      && !RM.cacheOk({ key: 'k', value: '{"v":1}', updated_at: '2026-12-28T00:00:00Z' }), '');
    check('fix-kit H6: unstamped readings either side of the switch are not compared (no drop across it)', RPT.confirmedDrops({ domain: DOM, rows: [{ keyword: 'k', current: 0, at: '2026-12-28T08:00:00Z' }],
      hist: [['2026-11-30', 5], ['2026-12-07', 6], ['2026-12-14', 5], ['2026-12-21', 0]].map(([d, p]) => ({ domain: DOM, keyword: 'k', device: 'desktop', checked_at: d + 'T08:00:00Z', position: p })) }).length === 0, '');
  });

  // ===================================================================================================================================
  // RPT-15 (fix-kit2 M-1, REVIEW_VERIFY): Search Console's figure from the same rows as the app: the Rank Tracker reads seo_query_history per
  // website (domain filter, 4000 newest rows, period_end DESC), never the newest rows of the whole platform
  await guard('RPT-15 fix-kit2 query history per website', async () => {
    const SN = 'RPT-15 fix-kit2 M-1: Load Query History (Tracker) runs once per website of the run, filtered by domain, with the app\'s limit and order';
    reset(); begin(SN); const check = mkCheck(SN);
    const lq = node('Load Query History (Tracker)'), qs = node('Query Scope (Tracker)');
    const ps = J(lq && lq.parameters);
    check('Load Query History: filtered by domain = the scope item\'s domain, limit 4000 (RPT.DROP.g_rows_per_site), newest period first, once per item (not executeOnce)',
      !!lq && /"domain"/.test(ps) && /\$json\.domain/.test(ps) && /4000/.test(ps) && /period_end/.test(ps) && /DESC/i.test(ps) && !lq.executeOnce && RPT.DROP.g_rows_per_site === 4000, ps.slice(0, 600));
    const into = (n) => Object.entries(TR.connections).filter(([, c]) => (c.main || []).some(b => (b || []).some(e => e.node === n))).map(([k]) => k);
    check('Query Scope feeds Load Query History', !!qs && J(into('Load Query History (Tracker)')) === J(['Query Scope (Tracker)']), J(into('Load Query History (Tracker)')));
    const scope = async (start) => { reset(); put('Manual Run', [start]); put('Load Sites (Tracker)', [{ site_id: 'site_a', domain: 'www.a-site.ae' }, { site_id: 'site_b', domain: 'b-site.com' }]);
      put('Load Ladders', [{ domain: 'https://c-site.ae/' }, { domain: 'a-site.ae' }]); return (await run('Query Scope (Tracker)', [{ json: {} }])).map(i => i.json.domain); };
    const d1 = await scope({ domain: 'https://a-site.ae/' }), d2 = await scope({ site_id: 'site_b' }), d3 = await scope({}), d4 = await scope({ site_id: 'nope' });
    check('one item per website: a start for one domain reads that site\'s own stored domain; by site id; a schedule run reads every site and ladder domain once; nothing known -> one empty read',
      J(d1) === J(['www.a-site.ae']) && J(d2) === J(['b-site.com']) && J(d3) === J(['www.a-site.ae', 'b-site.com', 'c-site.ae']) && J(d4) === J(['']), J([d1, d2, d3, d4]));
    // RP phase 8 M1: the weekly live reads resolve goto links (RM.GOTO), wait long enough for it, and it is not a new read method
    const tp = node('Tracker Plan').parameters.jsCode, sc = node('SERP Check').options || node('SERP Check').parameters.options;
    const STW = wf('SEO_Agent_Site_Tracker.json'); const sn = (n) => STW.nodes.find(x => x.name === n);
    check('RP phase 8 M1: Tracker Plan and Site SERP Requests send resolve_goto_urls: RM.GOTO (true) beside resolve_poisoned_results',
      RM.GOTO === true && /resolve_poisoned_results: RM\.RESOLVE, resolve_goto_urls: RM\.GOTO/.test(tp) && /resolve_poisoned_results: RM\.RESOLVE, resolve_goto_urls: RM\.GOTO/.test(sn('Site SERP Requests').parameters.jsCode), '');
    check('RP phase 8 M1: the four live SERP nodes wait RM.GOTO_TIMEOUT_MS (240 s) and send RM.GOTO_BATCH (4) at once',
      ['SERP Check', 'SERP Check (Retry)'].map(node).concat(['SERP Check (Site)', 'SERP Check (Site) (Retry)'].map(sn)).every(n => n && n.parameters.options.timeout === RM.GOTO_TIMEOUT_MS && n.parameters.options.batching.batch.batchSize === RM.GOTO_BATCH)
      && RM.GOTO_TIMEOUT_MS === 240000 && RM.GOTO_BATCH === 4, '');
    check('RP phase 8 M1: goto resolution is not a read method: a reading keeps its method (pr1 after the switch, "" before)', RM.READ_METHOD === 'pr1' && RM.of({ checked_at: '2026-12-28T08:00:00Z' }) === 'pr1' && RM.of({ checked_at: '2026-12-14T08:00:00Z' }) === '', '');
  });
};
