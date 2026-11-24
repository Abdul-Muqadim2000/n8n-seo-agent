// CR23R2-1..CR23R2-3 (client report 2026-11-23, review REVIEW_APP M1 / M2, PLAN D7; fixer CR23-R2, build section 206). "Plan it again from
// your keyword research" archived the old ladder BEFORE its ladder run started; a run that died later left the old ladder archived for good,
// and a refused plan put it back as `active` even when it had been archived. Now the app sends the ladder the plan replaces
// (`replaces_ladder`) and leaves it alone; the engine treats it as archived for this plan only and archives it in the same run, once the new
// plan's rows are stored. Production shape: techand.ai lad_mw0goinsniv1 "crm service provider" (UAE), public addresses only.
//   CR23R2-1  Normalize Input passes replaces_ladder by its exact key (a ladder id, else '')
//   CR23R2-2  Ladder Duplicate (Words): the re-plan of "crm service provider" is not refused as a duplicate of the ladder it replaces; without
//             replaces_ladder it still is (the control), and replaces_ladder names no other ladder free
//   CR23R2-3  Ladder Settings Rows: the old ladder is archived only once the new plan is stored (planned, rows saved), its mode / priority kept;
//             a refused plan or a plan with no stored rows changes nothing; an archived ladder is never written again; a ladder of another
//             website is never archived
//   CR23R2-4  Ladder Plan: the ladder a re-plan replaces is no duplicate of the new plan (the control without it is refused), so the new plan is
//             made while the old ladder is still active
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const items = (a) => a.map(json => ({ json }));
  const EMPTY = [{ json: {} }];
  const DOM = 'techand.ai';
  const OLD = 'lad_mw0goinsniv1';
  const NEW = 'lad_new0r2abc';
  const T = 'https://www.techand.ai';
  const OLD_ROWS = [
    { ladder_id: OLD, domain: DOM, head_keyword: 'crm service provider', keyword: 'crm service provider', rung: 4, status: 'published', target_url: T + '/crm-service-provider-uae', start_date: '2026-11-03T09:14:40.979Z', chosen_by: 'client_typed' },
    { ladder_id: OLD, domain: DOM, head_keyword: 'crm service provider', keyword: 'crm for customers', rung: 2, status: 'published', target_url: T + '/insights/crm-for-customers', start_date: '2026-11-03T09:14:40.979Z', chosen_by: 'client_typed' },
    { ladder_id: OLD, domain: DOM, head_keyword: 'crm service provider', keyword: 'crm service module', rung: 2, status: 'set_aside', target_url: T + '/crm-service-module', start_date: '2026-11-03T09:14:40.979Z', chosen_by: 'client_typed' },
  ];
  const ERP = { ladder_id: 'lad_erp', domain: DOM, head_keyword: 'erp software uae', keyword: 'erp software uae', rung: 4, status: 'published', start_date: '2026-10-01T00:00:00.000Z' };
  const OLD_SET = { ladder_id: OLD, site_id: 'site_techand-ai', domain: DOM, head_keyword: 'crm service provider', mode: 'manual', priority: 1, status: 'active', plan_type: 'short', reach: 20, source: 'ladder', opportunities: '', auto_start: false, max_active: null, max_waiting: null, created_at: '2026-11-03T09:20:00.000Z', updated_at: '2026-11-10T00:00:00.000Z', chosen_by: 'client_typed', autopilot_level: null, rechecked_at: '' };
  const ERP_SET = { ...OLD_SET, ladder_id: 'lad_erp', head_keyword: 'erp software uae', mode: 'auto', priority: 2 };

  await guard('CR23R2-1 Normalize Input', async () => {
    reset(); const SN = 'CR23R2-1 Normalize Input passes the ladder a re-plan replaces by its exact key'; begin(SN); const check = mkCheck(SN);
    const ni = async (body) => (await run('Normalize Input', [{ json: { headers: { 'content-type': 'application/json' }, params: {}, query: {}, body: { mode: 'ladder', keyword: 'crm service provider', country: 'United Arab Emirates', domain: DOM, business: 'Dynamics 365 partner', callback_url: 'https://hooks.example.com/x', ...body } } }]))[0].json;
    const a = await ni({ replaces_ladder: OLD }), b = await ni({ replaces_ladder: ' ' + OLD + ' ' }), c = await ni({ replaces_ladder: 'drop table' }), d = await ni({});
    check('a ladder id passes, anything else is empty', a.replaces_ladder === OLD && b.replaces_ladder === OLD && c.replaces_ladder === '' && d.replaces_ladder === '', J([a.replaces_ladder, b.replaces_ladder, c.replaces_ladder, d.replaces_ladder]));
    check('the new ladder gets its own id (never the replaced one)', /^lad_/.test(a.ladder_id) && a.ladder_id !== OLD, a.ladder_id);
  });

  await guard('CR23R2-2 Ladder Duplicate (Words)', async () => {
    reset(); const SN = 'CR23R2-2 Ladder Duplicate (Words): a re-plan is no duplicate of the ladder it replaces (that ladder is archived only when the new plan is saved)'; begin(SN); const check = mkCheck(SN);
    const ask = async (d, sets) => { reset(); mock('Rate Limit', [{ json: d }]); mock('Load Ladders (Dup Check)', items([...OLD_ROWS, ERP])); mock('Load Ladder Settings (Dup Check)', items(sets || [OLD_SET, ERP_SET]));
      mock('Load Site (Market Check)', items([{ site_id: 'site_techand-ai', domain: DOM, country: 'United Arab Emirates' }]));
      return (await run('Ladder Duplicate (Words)', EMPTY))[0].json; };
    const REQ = { mode: 'ladder', keyword: 'crm service provider', domain: DOM, ladder_id: NEW, client_ip: 'app:co_1', request_id: 'r1', country_iso: 'AE' };
    const before = await ask(REQ);
    check('control: without replaces_ladder the same main keyword is refused as a duplicate of the active ladder (what made the old flow archive first)', /already has a keyword ladder for "crm service provider"/.test(before.validation_error || ''), J(before.validation_error));
    const after = await ask({ ...REQ, replaces_ladder: OLD });
    check('with replaces_ladder the re-plan passes (the old ladder is still active and untouched)', !after.validation_error && after.keyword === 'crm service provider', J(after.validation_error));
    const other = await ask({ ...REQ, keyword: 'erp software uae', replaces_ladder: OLD });
    check('replaces_ladder frees only that ladder: a new ladder for another ladder\'s search is still refused', /already has a keyword ladder for "erp software uae"/.test(other.validation_error || ''), J(other.validation_error));
  });

  await guard('CR23R2-3 Ladder Settings Rows', async () => {
    reset(); const SN = 'CR23R2-3 Ladder Settings Rows: the replaced ladder is archived in the run that stores the new plan, never before, never another website\'s'; begin(SN); const check = mkCheck(SN);
    const NEW_ROWS = [{ ladder_id: NEW, domain: DOM, head_keyword: 'crm service provider', keyword: 'crm service provider', rung: 4, status: 'planned', start_date: '2026-11-24T10:00:00.000Z' },
      { ladder_id: NEW, domain: DOM, head_keyword: 'crm service provider', keyword: 'dynamics crm partner in uae', rung: 3, status: 'planned', start_date: '2026-11-24T10:00:00.000Z' }];
    const go = async (o) => { reset();
      mock('Attach PDF Ladder', [{ json: { domain: DOM, keyword: 'crm service provider', ladder: { ladder_id: NEW, planned: o.planned !== false, domain: DOM, head: { keyword: 'crm service provider' }, plan_type: 'short', reach: 20 } } }]);
      mock('Save Ladder Rows', o.stored === false ? EMPTY : items(NEW_ROWS.map((r, i) => ({ id: 100 + i, ...r }))));
      mock('Load Domain Ladder Settings', items(o.sets || [OLD_SET, ERP_SET]));
      mock('Load Domain Ladders', items(o.ladders || [...OLD_ROWS, ERP, ...NEW_ROWS]));
      mock('Normalize Input', [{ json: { mode: 'ladder', domain: DOM, chosen_by: 'client_typed', ladder_mode: '', replaces_ladder: o.replaces === undefined ? OLD : o.replaces } }]);
      return (await run('Ladder Settings Rows', EMPTY)).map(r => r.json); };
    const by = (rows, id) => rows.find(r => r.ladder_id === id) || null;
    const saved = await go({});
    const old = by(saved, OLD);
    check('the new plan is stored: the old ladder is archived in the same write, its mode and creation kept, and it leaves the priority order', old && old.status === 'archived' && old.mode === 'manual' && old.priority === null && old.created_at === OLD_SET.created_at, J(old));
    check('the new ladder is written active in the replaced ladder\'s place (priority 1, owner decision), the other ladder is not touched (keeps 2)', (by(saved, NEW) || {}).status === 'active' && (by(saved, NEW) || {}).priority === 1 && !by(saved, 'lad_erp'), J(saved.map(r => [r.ladder_id, r.status, r.priority])));
    const second = await go({ sets: [{ ...OLD_SET, priority: 2 }, { ...ERP_SET, priority: 1 }] });
    check('a replaced ladder second in the order: the new ladder is second, the first keeps first', (by(second, NEW) || {}).priority === 2 && !by(second, 'lad_erp'), J(second.map(r => [r.ladder_id, r.status, r.priority])));
    const refused = await go({ planned: false });
    check('a refused plan (planned: false) writes nothing: the old ladder stays exactly as it was', refused.length === 1 && refused[0].skip === true, J(refused));
    const none = await go({ stored: false });
    check('a plan whose rows were not stored writes nothing either', none.length === 1 && none[0].skip === true, J(none));
    const plain = await go({ replaces: '' });
    check('control: a new ladder that replaces nothing archives nothing and goes after the others (priority 3)', !plain.some(r => r.status === 'archived') && (by(plain, NEW) || {}).status === 'active' && (by(plain, NEW) || {}).priority === 3, J(plain.map(r => [r.ladder_id, r.status, r.priority])));
    const already = await go({ sets: [{ ...OLD_SET, status: 'archived' }, ERP_SET] });
    check('an archived ladder is never written again (D13)', !by(already, OLD), J(already.map(r => [r.ladder_id, r.status])));
    const legacy = await go({ sets: [ERP_SET] });
    const lo = by(legacy, OLD);
    check('a replaced ladder with no settings row yet gets one, archived (not a back-filled active row)', lo && lo.status === 'archived' && legacy.filter(r => r.ladder_id === OLD).length === 1, J(legacy.map(r => [r.ladder_id, r.status, r.priority])));
    const foreign = await go({ replaces: 'lad_other_site', ladders: [...OLD_ROWS, ERP, ...NEW_ROWS, { ladder_id: 'lad_other_site', domain: 'devaicon.com', keyword: 'x', head_keyword: 'x', rung: 4 }] });
    check('a ladder of another website is never archived', !by(foreign, 'lad_other_site'), J(foreign.map(r => [r.ladder_id, r.status])));
  });

  await guard('CR23R2-4 Ladder Plan', async () => {
    reset(); const SN = 'CR23R2-4 Ladder Plan: the replaced ladder (still active) does not refuse the re-plan of its own main keyword'; begin(SN); const check = mkCheck(SN);
    const F = require('./fixtures'); const V = require('./fixtures_v5');
    mock('Start Form', F.forms.startLadder);
    const nL = await run('Normalize Input', F.forms.pageLadder);
    mock('Route Mode', nL); await run('Prepare Keyword Run', nL);
    mock('Fetch Sitemaps', [{ statusCode: 200, headers: {}, sitemap_xml: F.urlset(F.siteUrls) }]);
    const cuL = await run('Collect Site URLs', store['Fetch Sitemaps']);
    mock('Parse Analysis', { ...cuL[0].json, competitor_analysis: F.competitorAnalysis, competitors: [] });
    mock('Keyword Data', F.keywordOverview); mock('Site Authority', F.rankOverview(F.OUR));
    await run('Merge Keyword Data', store['Site Authority']);
    mock('Verdict Agent', { output: { ...F.verdictGo, expected_monthly_visits_top3: 90, time_to_rank_months: 9 } });
    const pvL = await run('Parse Verdict', store['Verdict Agent']);
    mock('Load Domain Ladders', EMPTY); mock('Load Domain Ladder Settings', EMPTY);
    const lrq = await run('Ladder Requests', EMPTY);
    mock('Run Ladder Research', V.ladderResearch(lrq.map(r => r.json)));
    const lpool = await run('Ladder Pool', store['Run Ladder Research']);
    const lch = await run('Ladder Relevance Chunks', lpool);
    mock('Ladder Keyword Relevance', lch.map(c => V.ladderRelevance(c.json)));
    const PV0 = pvL[0].json; const head = String(PV0.keyword || '').toLowerCase().trim(); const dom = String(PV0.domain || '').toLowerCase();
    const OLDL = [{ ladder_id: OLD, domain: dom, head_keyword: head, keyword: head, rung: 4, status: 'published', target_url: 'https://' + dom + '/old-main', start_date: '2026-10-01T00:00:00.000Z' }];
    const plan = async (rep) => { mock('Parse Verdict', { ...PV0, ladder_id: NEW }); mock('Load Site Cache', EMPTY); mock('Load Domain Ladders', items(OLDL));
      mock('Load Domain Ladder Settings', items([{ ladder_id: OLD, domain: dom, status: 'active', mode: 'auto', priority: 1 }]));
      mock('Normalize Input', [{ json: { ...nL[0].json, ladder_id: NEW, replaces_ladder: rep } }]);
      return (await run('Ladder Plan', store['Ladder Keyword Relevance']))[0].json.ladder || {}; };
    const dup = await plan('');
    check('control: the same main keyword beside an active ladder is refused as a duplicate (planned: false)', dup.planned === false && /already has a keyword ladder/.test(String((dup.refusal || {}).message || '')), J({ planned: dup.planned, refusal: dup.refusal }));
    const re = await plan(OLD);
    check('the re-plan that names the ladder it replaces is planned (that ladder is archived only when this plan is saved)', re.planned !== false && !(re.refusal && re.refusal.reason === 'duplicate'), J({ planned: re.planned, refusal: re.refusal }));
  });
};
