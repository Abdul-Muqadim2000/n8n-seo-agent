// RANK PROTECTION E4 / E5 (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C8 + C2's Site Admin action). Every check runs the REAL generated
// nodes (harness/code_v4) or the generated workflow JSON, on synthetic data only:
//   RPC-1  the Content Cadence hold: harness/rank_hold_cases.json through the real Cadence Plan (the app's cadence.ts + rankHold.ts mirror runs the
//          same file in app/server/test/rankHold.test.ts): off and no switch row identical, shadow marks only, on holds the target / holder / site
//          page and the same search of an earned row in any state, the reserved AI ranking page, a fallen ladder until the client decides in the
//          current episode (snooze is no decision), the client's approval exempts, the kill switch keeps every hold, unread states hold rewrites
//   RPC-2  wiring: the four loads read before the plan (onError continue + always output), the kit inlined, the pageHeld choke point, the AIR loop
//   RPC-3  Site Admin rank_protect: Admin Action's validation (mode, read_cap 0-100, ladder_id + look_after / look_after_cap 0-4, by), the row
//          builder (exactly the table's columns, merge over the stored row, since / by), Admin Result answers with the stored row, the Admin API
//          door's checks, and the route Admin Route -> Ensure -> Load -> Row -> Set Rank Protect (upsert on key) -> Admin Result
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const CODE = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
const J = (x) => String(JSON.stringify(x));
const EMDASH = /[—‘’“”…]/;

module.exports = async (ctx) => {
  const { H, run, mock, reset, guard, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const items = (arr) => (arr && arr.length ? arr : [{}]).map(j => ({ json: j }));
  const RealDate = Date;
  const frozen = async (iso, fn) => { const T = RealDate.parse(iso);
    class FrozenDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }
    global.Date = FrozenDate; try { return await fn(); } finally { global.Date = RealDate; } };
  const CASES = JSON.parse(fs.readFileSync(path.join(__dirname, 'rank_hold_cases.json'), 'utf8'));
  const AIR = JSON.parse(fs.readFileSync(path.join(__dirname, 'air_cadence_cases.json'), 'utf8'));
  const airCase = (n) => AIR.cases.find(c => c.name === n);
  const loadCadence = (c) => { const t = c.tables || {};
    mock('Manual Run', [{ json: c.trigger || {} }]);
    mock('Load Sites', items(t.sites)); mock('Load Cadence', items(t.cadence)); mock('Load Ladders', items(t.ladders)); mock('Load Query History', items(t.query_history));
    mock('Load Trends', items(t.trends)); mock('Load Content Log', items(t.content_log)); mock('Load Ladder Settings', items(t.ladder_settings)); mock('Load Main Keyword Ranks', items(t.ranks));
    mock('Load AI Targets (Cadence)', items(t.ai_targets)); mock('Load AI Targets Writing (Cadence)', items(t.ai_targets_writing)); mock('Load Monitors (Cadence)', items(t.monitors));
    mock('Load Pages (Cadence)', items(t.pages)); mock('Load AI Brands (Cadence)', items(t.ai_brands)); mock('Load Skips (Cadence)', items(t.skips)); mock('Load Cost (Cadence)', items(t.cost));
    mock('Load Cycle Jobs (Cadence)', items(t.cycle_jobs)); mock('Load Profiles (Cadence)', items(t.profiles));
    mock('Load AIR Cache (Cadence)', items(t.air_cache));
    // rank protection: an empty table reads as one empty item (alwaysOutputData); keyword_state null = the read failed (an error item)
    if (t.rank_protect !== undefined) mock('Load Rank Protect (Cadence)', items(t.rank_protect));
    if (t.keyword_state !== undefined) mock('Load Keyword State (Cadence)', t.keyword_state === null ? [{ json: { error: 'read failed' } }] : items(t.keyword_state));
    if (t.rank_decisions !== undefined) mock('Load Rank Decisions (Cadence)', items(t.rank_decisions));
    if (t.rp_cache !== undefined) mock('Load RP Kill (Cadence)', items(t.rp_cache)); };
  const planCase = async (c) => { reset(); loadCadence(c);
    const out = await frozen(c.now, async () => (await run('Cadence Plan', [{ json: {} }])).map(i => i.json));
    const picks = out.filter(j => !j.nothing_to_do && !j.preview);
    const facts = out.find(j => j.preview) || out.find(j => j.site_id && !j.nothing_to_do) || out.find(j => j.report_only) || out[0] || {};
    return { out, picks, facts }; };
  const ks = (arr) => (arr || []).map(x => ({ keyword: x.keyword, source: x.source }));
  const eq = (a, b) => J(a) === J(b);

  // ===================================================================================
  // RPC-1 the shared case file through the real Cadence Plan
  // ===================================================================================
  await guard('rp cadence RPC-1 hold', async () => {
    reset(); const SN = 'RANK PROTECTION RPC-1: the Content Cadence hold through the real Cadence Plan, harness/rank_hold_cases.json (the app mirror runs the same file)'; begin(SN); const check = mkCheck(SN);
    check('the case file documents itself, names the app mirror, and holds 17 cases', /rankHold/.test(CASES._doc) && CASES.contract === 'app/server/src/services/cadence.ts' && CASES.cases.length === 17, CASES.cases.length);
    for (const c of CASES.cases) {
      const r = await planCase(c); const e = c.expect; const f = r.facts; const rp = f.rank_protect;
      console.log('   ' + c.name + ' -> picks', J(ks(r.picks)), '| suggestions', J(ks(f.suggestions)), '| rank_protect', J(rp ? { mode: rp.mode, killed: rp.killed, unread: rp.unread, held: (rp.held || []).map(x => x.keyword + ' (' + x.reason + ')'), would: (rp.would_block || []).map(x => x.keyword + ' (' + x.reason + ')'), ladders: (rp.ladders_held || []).map(x => x.ladder_id) } : null));
      if (e.same_as_base) { const b = airCase(e.same_as_base).expect;
        check(c.name + ': picks and suggestions are exactly ' + e.same_as_base + '\'s', eq(ks(r.picks), b.picks) && eq(ks(f.suggestions), b.suggestions), J({ picks: ks(r.picks), suggestions: ks(f.suggestions) })); }
      if (e.mode === null) check(c.name + ': no rank_protect key and no rp_would_block mark anywhere', !r.out.some(j => 'rank_protect' in j || 'rp_would_block' in j), J(r.out.map(j => Object.keys(j).filter(k => /^rp_|rank_protect/.test(k)))));
      else if (e.mode === 'on') check(c.name + ': rank_protect.mode ' + e.mode, !!rp && rp.mode === e.mode, J(rp));
      if (e.mode === 'shadow') {
        // F-TRK (2026-12-16, review L2, C8.4): shadow adds the rp_would_block mark on the items it would have held, and nothing else
        const srt = (a) => a.slice().sort((x, y) => (x.keyword + x.reason).localeCompare(y.keyword + y.reason));
        const marks = r.out.filter(j => j.rp_would_block).map(j => ({ keyword: j.keyword, reason: j.rp_would_block }));
        check(c.name + ': shadow marks exactly the picks it would have held (rp_would_block), and carries no rank_protect block on any item or the preview',
          eq(srt(marks), srt(e.would_block)) && e.would_block.every(w => r.picks.some(p => p.keyword === w.keyword && p.rp_would_block === w.reason)) && !r.out.some(j => 'rank_protect' in j),
          J({ marks, keys: r.out.map(j => Object.keys(j).filter(k => /^rp_|rank_protect/.test(k))) }));
        const offC = JSON.parse(J(c)); for (const x of (offC.tables.rank_protect || [])) x.mode = 'off';
        const ro = await planCase(offC);
        const unmark = (o) => o.map(j => { const k = { ...j }; delete k.rp_would_block; return k; });
        check(c.name + ': shadow minus the mark is the same website switched off, byte for byte', J(unmark(r.out)) === J(unmark(ro.out)) && !ro.out.some(j => 'rp_would_block' in j), '');
      }
      if (e.mode === 'on') {
        check(c.name + ': the held items (keyword, reason)', eq((rp.held || []).map(x => ({ keyword: x.keyword, reason: x.reason })), e.held || []), J(rp.held));
        const heldK = (e.held || []).map(x => x.keyword);
        check(c.name + ': a held item is not written and waits as a suggestion with its reason in plain words', heldK.every(k => !r.picks.some(p => p.keyword === k))
          && heldK.every(k => (f.suggestions || []).some(s => s.keyword === k && /ranks in Google|already ranks in Google|dropped in Google|could not read which of your pages rank/.test(s.why) && !EMDASH.test(s.why))), J({ picks: ks(r.picks), sug: (f.suggestions || []).map(s => [s.keyword, s.why.slice(-200)]) }));
        check(c.name + ': RP phase 8 M2: no held item is listed as coming up (upcoming)', heldK.every(k => !(f.upcoming || []).some(u => u.keyword === k)), J((f.upcoming || []).map(u => u.keyword)));
        if (e.ladders_held) check(c.name + ': the ladders that wait', eq((rp.ladders_held || []).map(x => x.ladder_id), e.ladders_held), J(rp.ladders_held));
        check(c.name + ': killed ' + !!e.killed + ', unread ' + !!e.unread, rp.killed === !!e.killed && rp.unread === !!e.unread, J({ killed: rp.killed, unread: rp.unread }));
        if (e.air_held) check(c.name + ': the AI ranking page held by the rank rule (air.held)', !!f.air && eq((f.air.held || []).map(x => ({ keyword: x.keyword, reason: x.reason })), e.air_held) && !(f.air.reserved && heldK.includes(f.air.reserved.keyword)), J(f.air));
        if (e.approved) check(c.name + ': the approved items are written (the exemption) and say so', e.approved.every(k => r.picks.some(p => p.keyword === k && p.approved === true && /approved by you for this cycle/.test(p.why))), J(r.picks.map(p => [p.keyword, p.approved])));
        check(c.name + ': no pick carries a shadow mark when on', !r.picks.some(p => 'rp_would_block' in p), '');
      }
    }
    // the switch rows of another website do not change this one
    const other = JSON.parse(J(CASES.cases.find(c => c.name === 'rp_on_holds_site_url'))); for (const x of other.tables.rank_protect) { x.key = 'site_other-com|_site'; x.site_id = 'site_other-com'; x.domain = 'other.com'; }
    const ro = await planCase(other);
    check('a switch row of another website is off for this one (picks exactly air_off_identical\'s, no rank_protect key)', eq(ks(ro.picks), airCase('air_off_identical').expect.picks) && !ro.out.some(j => 'rank_protect' in j), J(ks(ro.picks)));
    // an unmocked rank protection (a build without the loads, every other harness case) is off
    const bare = JSON.parse(J(airCase('air_off_identical'))); const rb = await planCase(bare);
    check('no rank protection loads at all: off (every other cadence case plans as before)', eq(ks(rb.picks), airCase('air_off_identical').expect.picks) && !rb.out.some(j => 'rank_protect' in j), J(ks(rb.picks)));
  });

  // ===================================================================================
  // RPC-2 wiring of the Content Cadence
  // ===================================================================================
  await guard('rp cadence RPC-2 wiring', async () => {
    reset(); const SN = 'RANK PROTECTION RPC-2: the Content Cadence reads the switch, the keyword states, the decisions and the kill switch before the plan'; begin(SN); const check = mkCheck(SN);
    const wf = JSON.parse(fs.readFileSync(path.join(ROOT, 'workflows', 'SEO_Agent_Content_Cadence.json'), 'utf8')); const w = Array.isArray(wf) ? wf[0] : wf;
    const node = (n) => w.nodes.find(x => x.name === n); const next = (n) => ((w.connections[n] || {}).main || []).flat().map(t => t.node);
    const loads = ['Load Rank Protect (Cadence)', 'Load Keyword State (Cadence)', 'Load Rank Decisions (Cadence)', 'Load RP Kill (Cadence)'];
    check('the four loads exist, read their tables, continue on error and always output', loads.every(n => node(n) && node(n).onError === 'continueRegularOutput' && node(n).alwaysOutputData === true)
      && node('Load Rank Protect (Cadence)').parameters.dataTableId.value === 'seo_rank_protect' && node('Load Keyword State (Cadence)').parameters.dataTableId.value === 'seo_keyword_state'
      && node('Load Rank Decisions (Cadence)').parameters.dataTableId.value === 'seo_rank_decisions' && node('Load RP Kill (Cadence)').parameters.dataTableId.value === 'seo_cache', J(loads.map(n => node(n) && [node(n).onError, node(n).alwaysOutputData])));
    check('the chain: Load AIR Cache -> Load Rank Protect -> Ensure Keyword State Table -> Load Keyword State -> Load Rank Decisions -> Load RP Kill -> Load Cycle Jobs',
      eq(next('Load AIR Cache (Cadence)'), ['Load Rank Protect (Cadence)']) && eq(next('Load Rank Protect (Cadence)'), ['Ensure Keyword State Table (Cadence)']) && eq(next('Ensure Keyword State Table (Cadence)'), ['Load Keyword State (Cadence)'])
      && eq(next('Load Keyword State (Cadence)'), ['Load Rank Decisions (Cadence)']) && eq(next('Load Rank Decisions (Cadence)'), ['Load RP Kill (Cadence)']) && eq(next('Load RP Kill (Cadence)'), ['Load Cycle Jobs (Cadence)']), J(loads.map(next)));
    check('L3: Ensure Keyword State Table (Cadence) runs once a run, not once per item', node('Ensure Keyword State Table (Cadence)').executeOnce === true, J(node('Ensure Keyword State Table (Cadence)').executeOnce));
    const src = fs.readFileSync(path.join(CODE, 'Cadence_Plan.js'), 'utf8');
    check('Cadence Plan inlines RST and uses its stable rules (mode, killed, urlKey, fell)', src.includes('const RST = (() => {') && !/\n\/\*__RANK_STATE__\*\/\n/.test(src) && /RST\.mode\(/.test(src) && /RST\.killed\(/.test(src) && /RST\.urlKey\(/.test(src) && /RST\.fell\(/.test(src), '');
    check('one choke point: pageHeld asks the rank rule first, and the AIR loop asks it for the reserved slot', /const pageHeld = \(p\) => \{ const rk = rankHeld\(p\); if \(rk\) return rk;/.test(src) && /const rk = rankHeld\(o\); if \(rk\) \{ air_held\.push/.test(src), '');
    check('no em dash, curly quote or ellipsis in the new reasons', !EMDASH.test(src.slice(src.indexOf('const rankWhy'), src.indexOf('const rank_held'))), '');
  });

  // ===================================================================================
  // RPC-3 Site Admin rank_protect
  // ===================================================================================
  await guard('rp cadence RPC-3 site admin', async () => {
    reset(); const SN = 'RANK PROTECTION RPC-3: Site Admin rank_protect (validation, the row, the answer, the Admin API door, the route)'; begin(SN); const check = mkCheck(SN);
    const D = 'techand.ai', SID = 'site_techand-ai';
    const aa = async (body) => { reset(); return (await run('Admin Action', { body: { domain: D, ...body } }))[0].json; };
    const s1 = await aa({ action: 'rank_protect', mode: ' Shadow ', read_cap: '25', by: 'user_1' });
    const s2 = await aa({ action: 'rank_protect', mode: '' });
    const l1 = await aa({ action: 'rank_protect', ladder_id: 'lad_crm', look_after: 'yes', look_after_cap: 2, by: 'user_2' });
    check('the website row: key <site_id>|_site, mode lower-cased, read_cap a number, by the caller; mode \'\' clears',
      s1.rp && s1.rp.key === SID + '|_site' && s1.rp.mode === 'shadow' && s1.rp.read_cap === 25 && s1.rp.by === 'user_1' && s1.rp.ladder_id === '' && s2.rp.mode === '' && !('read_cap' in s2.rp), J([s1.rp, s2.rp]));
    check('a ladder row: key <site_id>|<ladder_id>, look_after a boolean, look_after_cap a number', l1.rp && l1.rp.key === SID + '|lad_crm' && l1.rp.look_after === true && l1.rp.look_after_cap === 2 && l1.rp.by === 'user_2', J(l1.rp));
    const bad = [];
    for (const [b, re] of [[{ mode: 'auto' }, /mode must be off, shadow or on/], [{ read_cap: 101 }, /read_cap must be a whole number from 0 to 100/], [{ read_cap: 2.5 }, /read_cap must be a whole number/],
      [{}, /mode \(off, shadow or on\) or read_cap is required/], [{ look_after: true }, /set on a ladder/], [{ ladder_id: 'lad_crm' }, /look_after \(true or false\) or look_after_cap is required/],
      [{ ladder_id: 'lad_crm', look_after: 'maybe' }, /look_after must be true or false/], [{ ladder_id: 'lad_crm', look_after_cap: 5 }, /look_after_cap must be a whole number from 0 to 4/],
      [{ ladder_id: 'lad_crm', mode: 'on' }, /set on the website/], [{ ladder_id: '_site', look_after: true }, /ladder_id must be a ladder id/], [{ ladder_id: 'bad id!', look_after: true }, /ladder_id must be a ladder id/]]) {
      reset(); bad.push((await H.expectError('Admin Action', { body: { domain: D, action: 'rank_protect', ...b } }, re)).ok); }
    check('a bad value is refused with its reason (11 cases), nothing stored', bad.every(Boolean), J(bad));
    // the row builder: exactly the table's columns, merged over the stored row
    const COLS = ['key', 'site_id', 'domain', 'ladder_id', 'mode', 'read_cap', 'look_after', 'look_after_cap', 'look_after_since', 'look_after_by', 'updated_at', 'updated_by'];
    const row = async (a, stored) => { reset(); mock('Admin Action', [{ json: a }]); mock('Load Rank Protect (Admin)', items(stored)); return (await run('Rank Protect Row (Admin)', [{ json: {} }]))[0].json; };
    const r1 = await row(s1, []);
    check('the website row carries exactly the seo_rank_protect columns', eq(Object.keys(r1).sort(), COLS.slice().sort()) && r1.mode === 'shadow' && r1.read_cap === 25 && r1.look_after === null && r1.updated_by === 'user_1', J(r1));
    const r2 = await row(await aa({ action: 'rank_protect', mode: 'on' }), [{ ...r1 }]);
    check('a change of the mode keeps the stored read_cap', r2.mode === 'on' && r2.read_cap === 25, J(r2));
    const r3 = await row(await aa({ action: 'rank_protect', read_cap: '' }), [{ ...r2 }]);
    check('read_cap \'\' clears it (the readers use their default)', r3.read_cap === null && r3.mode === 'on', J(r3));
    const la = await row(l1, []);
    check('Look after switched on: since = now, by = the caller; the website columns stay empty', la.look_after === true && la.look_after_cap === 2 && la.look_after_since === l1.updated_at && la.look_after_by === 'user_2' && la.mode === '' && la.read_cap === null && eq(Object.keys(la).sort(), COLS.slice().sort()), J(la));
    const lb = await row(await aa({ action: 'rank_protect', ladder_id: 'lad_crm', look_after_cap: 3, by: 'user_3' }), [{ ...la, look_after_since: '2026-12-01T00:00:00.000Z' }]);
    check('a cap change while on keeps since and by of the switch-on', lb.look_after === true && lb.look_after_cap === 3 && lb.look_after_since === '2026-12-01T00:00:00.000Z' && lb.look_after_by === 'user_2' && lb.updated_by === 'user_3', J(lb));
    const lc2 = await row(await aa({ action: 'rank_protect', ladder_id: 'lad_crm', look_after: false, by: 'user_3' }), [{ ...lb }]);
    check('Look after switched off clears since and by, keeps the cap', lc2.look_after === false && lc2.look_after_since === '' && lc2.look_after_by === '' && lc2.look_after_cap === 3, J(lc2));
    // the answer
    reset(); mock('Admin Action', [{ json: s1 }]); const res = (await run('Admin Result', [{ json: { ...r1 } }]))[0].json;
    reset(); mock('Admin Action', [{ json: s1 }]); const resE = (await run('Admin Result', [{ json: { error: { message: 'table locked' } } }]))[0].json;
    reset(); mock('Admin Action', [{ json: await aa({ action: 'pause' }) }]); const resP = (await run('Admin Result', [{ json: { site_id: SID } }]))[0].json;
    check('Admin Result answers with the stored row (null on a failed write; no key for other actions)', res.rank_protect && res.rank_protect.key === SID + '|_site' && res.rank_protect.mode === 'shadow' && resE.rank_protect === null && /table locked/.test(resE.error) && !('rank_protect' in resP), J([res.rank_protect, resE, Object.keys(resP)]));
    // the Admin API door (the app's way in)
    const av = async (b) => { reset(); return (await run('Admin Validate', { body: b }))[0].json; };
    const v1 = await av({ action: 'rank_protect', domain: D, mode: 'on' }), v2 = await av({ action: 'rank_protect', domain: D }), v3 = await av({ action: 'rank_protect', domain: D, mode: 'sometimes' }), v4 = await av({ action: 'rank_protect', domain: D, ladder_id: 'lad_crm', look_after: true });
    check('the Admin API takes rank_protect, forwards every field, and refuses a missing switch or a bad mode', v1.ok && v1.forward.mode === 'on' && !v2.ok && /rank_protect needs mode/.test(v2.error) && !v3.ok && /mode must be off, shadow or on/.test(v3.error) && v4.ok && v4.forward.look_after === true, J([v1.ok, v2.error, v3.error, v4.ok]));
    const api = JSON.parse(fs.readFileSync(path.join(ROOT, 'workflows', 'SEO_Agent_Admin_API.json'), 'utf8')); const aw = Array.isArray(api) ? api[0] : api;
    check('the Admin API answer carries rank_protect for this action', /\$json\.action === 'rank_protect' \? \{ rank_protect: \$json\.rank_protect \|\| null \}/.test(aw.nodes.find(n => n.name === 'Respond Admin Result').parameters.responseBody), '');
    // the route
    const adm = JSON.parse(fs.readFileSync(path.join(ROOT, 'workflows', 'SEO_Agent_Site_Admin.json'), 'utf8')); const w = Array.isArray(adm) ? adm[0] : adm;
    const node = (n) => w.nodes.find(x => x.name === n); const outs = (n) => ((w.connections[n] || {}).main || []);
    const route = node('Admin Route'); const rules = route.parameters.rules.values; const idx = rules.findIndex(r => /'rank_protect'/.test(J(r)));
    check('Admin Route sends rank_protect (its own output) -> Ensure Rank Protect Table -> Load Rank Protect -> Rank Protect Row -> Set Rank Protect -> Admin Result',
      idx >= 0 && J((outs('Admin Route')[idx] || []).map(t => t.node)) === J(['Ensure Rank Protect Table (Admin)']) && J(outs('Ensure Rank Protect Table (Admin)').flat().map(t => t.node)) === J(['Load Rank Protect (Admin)'])
      && J(outs('Load Rank Protect (Admin)').flat().map(t => t.node)) === J(['Rank Protect Row (Admin)']) && J(outs('Rank Protect Row (Admin)').flat().map(t => t.node)) === J(['Set Rank Protect'])
      && J(outs('Set Rank Protect').flat().map(t => t.node)) === J(['Admin Result']), J({ idx, rules: rules.length }));
    const set = node('Set Rank Protect');
    check('Set Rank Protect upserts seo_rank_protect on key', set && set.parameters.dataTableId.value === 'seo_rank_protect' && set.parameters.operation === 'upsert' && J(set.parameters.filters).includes('"key"'), J(set && set.parameters));
    check('the Ensure node creates seo_rank_protect with its columns if it is missing', node('Ensure Rank Protect Table (Admin)') && J(node('Ensure Rank Protect Table (Admin)').parameters).includes('seo_rank_protect') && J(node('Ensure Rank Protect Table (Admin)').parameters).includes('look_after_cap'), '');
  });
};
