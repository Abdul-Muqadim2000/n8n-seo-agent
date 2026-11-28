// CR23F1-CR23F6 (client report 2026-11-23, techand.ai / devaicon.com; package CR23-F, build section 205; INV_1 T4 T5 T7 D2). Synthetic rows in the
// shapes production holds (.example domains, no client data):
//   T7  content-log rows 61-63 said `started` from 2026-11-12 on (their page runs, executions 13063-13065, were canceled by n8n) and AI question 23
//       said `writing` for 11 days: the dispatcher freed only runs whose ledger row it saw die young. Now every sweep closes a row still `started`
//       12 hours after its run began with nothing of the run open in the ledger (CYC.deadPages, Cycle Page Releases), with a plain note.
//   D2  the cadence held a pick with "another page of this week's plan already rewrites ..." when the holder was a run of a past week (canceled,
//       even): the hold names its real holder, and a run that stopped before it wrote holds nothing.
//   T4  AI Growth parked the ERP cost question on our CRM guide (its Search Console queries matched the words), so it was never worked.
//   T5  two panel questions of one search ("best crm service provider uae", "crm service provider dubai") held two targets on two pages.
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const TELLS = /[—–“”‘’…]|\.\.\./;
  const kits = (file, names) => { const src = fs.readFileSync(path.join(CD, file), 'utf8');
    const body = names.map(n => { const a = src.indexOf('const ' + n + ' = (() => {'); const b = src.indexOf('\n})();', a); if (a < 0 || b < 0) throw new Error(n + ' is not inlined in ' + file); return src.slice(a, b + 6); }).join('\n');
    return new Function(body + '\nreturn { ' + names.join(', ') + ' };')(); };
  const items = (arr) => (arr && arr.length ? arr : [{}]).map(j => ({ json: j }));
  const RealDate = Date;
  const frozen = async (iso, fn) => { const T = RealDate.parse(iso);
    class FrozenDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }
    global.Date = FrozenDate; try { return await fn(); } finally { global.Date = RealDate; } };

  // ===================================================================================
  await guard('CR23F1 dead page rows', async () => {
    reset(); const SN = 'CR23F1 (T7) a page run that died while nothing watched it: its started row is closed every sweep with a plain note, a live one is left alone'; begin(SN); const check = mkCheck(SN);
    const { CYC } = kits('Cycle__Cycle_Plan.js', ['CU', 'RG', 'CYC']);
    const NOW = '2026-11-23T10:00:00.000Z';
    const row = (n, kw, x) => ({ id: n, site_id: 'site_erp-crm-example', domain: 'erp-crm.example', keyword: kw, source: 'striking', status: 'started', request_id: 'cad_20261112_erp-crm-example_' + n, started_at: '2026-11-12T01:28:25.455Z', published_url: '', ...(x || {}) });
    const ROWS = [row(1, 'dynamics ax dubai'), row(2, 'business central implementation uae'), row(3, 'erp project management uae', { source: 'ai_answer' }),
      row(4, 'fresh one', { started_at: '2026-11-23T07:00:00.000Z' }),   // 3 hours old: may still be in line or writing
      row(5, 'still held by the ledger', { started_at: '2026-11-22T20:00:00.000Z' }),   // 14 hours old, but its request has an open ledger row 1 hour old (a hand-off)
      row(6, 'published meanwhile', { published_url: 'https://erp-crm.example/x' }), row(7, 'written', { status: 'written' })];
    const LEDGER = [{ run_id: '20001', status: 'waiting', created_at: '2026-11-23T09:00:00.000Z', page: true, request_id: 'cad_20261112_erp-crm-example_5', keyword: 'still held by the ledger' },
      { run_id: '13063', status: 'stale', created_at: '2026-11-12T01:28:30.000Z', page: true, request_id: 'cad_20261112_erp-crm-example_1' }];
    const dead = T(() => CYC.deadPages(ROWS, LEDGER, { now: NOW }));
    check('CR23F1 rows 1-3 (started 11 days ago, their ledger rows stale or gone) are closed: failed, with the plain note; a 3-hour-old row, one whose request is still open in the ledger, a published and a written row are left alone',
      Array.isArray(dead) && eq(dead.map(r => r.keyword), ['dynamics ax dubai', 'business central implementation uae', 'erp project management uae']) && dead.every(r => r.status === 'failed' && r.publish_note === 'the run was stopped before it wrote the page' && /no page run lives over 12 hours/.test(r.qa_reasons)), J(dead));
    check('CR23F1 the plain note carries no internal word or AI tell', dead.every && dead.every(r => !TELLS.test(r.publish_note) && !/cad_|seo_|n8n/.test(r.publish_note)), J(dead && dead[0]));
    // the generated node: every sweep (Release Dead Runs did not run this sweep), start mode only
    mock('Cycle Plan', [{ json: { mode: 'start', release: [] } }]); mock('Load Run Ledger (Cycle)', items(LEDGER));
    const out = await frozen(NOW, async () => (await run('Cycle Page Releases', items(ROWS), { code: 'Cycle__Cycle_Page_Releases' })).map(i => i.json));
    check('CR23F2 Cycle Page Releases closes them on a sweep that released no ledger row (the 11 days the rows waited)', eq(out.map(r => [r.request_id, r.status, r.publish_note]), [1, 2, 3].map(n => ['cad_20261112_erp-crm-example_' + n, 'failed', 'the run was stopped before it wrote the page'])), J(out));
    mock('Cycle Plan', [{ json: { mode: 'plan_only', release: [] } }]);
    const po = await frozen(NOW, async () => (await run('Cycle Page Releases', items(ROWS), { code: 'Cycle__Cycle_Page_Releases' })).map(i => i.json));
    check('CR23F2 a dispatcher in plan_only closes nothing', po.length === 1 && po[0].skip === true, J(po));
    mock('Cycle Plan', [{ json: { mode: 'start', release: [] } }]); mock('Load Run Ledger (Cycle)', [{ json: { error: { message: 'table unreadable' } } }]);
    const bad = await frozen(NOW, async () => (await run('Cycle Page Releases', items(ROWS), { code: 'Cycle__Cycle_Page_Releases' })).map(i => i.json));
    check('CR23F2 a ledger that could not be read closes nothing (no evidence, no release)', bad.length === 1 && bad[0].skip === true, J(bad));
    // the wiring: a sweep that released nothing still reaches the page check; the requeued question gets the code the app words itself
    const wf = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workflows', 'SEO_Agent_Cycle_Dispatcher.json'), 'utf8')); const w = Array.isArray(wf) ? wf[0] : wf;
    const nd = Object.fromEntries(w.nodes.map(n => [n.name, n]));
    const falseOut = ((w.connections['Any Releases?'] || {}).main || [[], []])[1].map(t => t.node);
    check('CR23F2 wiring: Any Releases? (false) reaches Started Pages (Cycle); Mark Dead Pages writes the note; the requeued question says run_failed, with no run id in its reason',
      falseOut.includes('Started Pages (Cycle)') && /publish_note/.test(J(nd['Mark Dead Pages (Cycle)'].parameters)) && /run_failed/.test(J(nd['Requeue Dead AI Targets (Cycle)'].parameters)) && !/cad_|request_id \+/.test(J(nd['Requeue Dead AI Targets (Cycle)'].parameters.columns || nd['Requeue Dead AI Targets (Cycle)'].parameters)), J(falseOut));
  });
  function T(fn) { try { return fn(); } catch (e) { return { __error: String(e && e.message || e) }; } }

  // ===================================================================================
  const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'cadence_levels.json'), 'utf8'));
  const caseOf = (n) => JSON.parse(J(FX.cases.find(c => c.name === n)));
  const planCase = async (c) => { reset(); const t = c.tables || {}; const it = (rows) => (rows || []).map(json => ({ json }));
    mock('Manual Run', [{ json: c.trigger || {} }]);
    mock('Load Sites', it(t.sites)); mock('Load Cadence', it(t.cadence)); mock('Load Ladders', it(t.ladders)); mock('Load Query History', it(t.query_history));
    mock('Load Trends', it(t.trends)); mock('Load Content Log', it(t.content_log)); mock('Load Ladder Settings', it(t.ladder_settings)); mock('Load Main Keyword Ranks', it(t.ranks));
    mock('Load AI Targets (Cadence)', it(t.ai_targets)); mock('Load AI Targets Writing (Cadence)', it([])); mock('Load Monitors (Cadence)', it(t.monitors));
    mock('Load Pages (Cadence)', it(t.pages)); mock('Load AI Brands (Cadence)', it(t.ai_brands)); mock('Load Skips (Cadence)', it(t.skips)); mock('Load Cost (Cadence)', it(t.cost));
    mock('Load Cycle Jobs (Cadence)', it(t.cycle_jobs)); mock('Load Profiles (Cadence)', it(t.profiles));
    const out = await frozen(c.now, async () => (await run('Cadence Plan', [{ json: {} }])).map(i => i.json));
    const picks = out.filter(j => !j.nothing_to_do && !j.preview);
    const facts = out.find(j => j.site_id && !j.nothing_to_do) || out[0] || {};
    return { out, picks, facts }; };

  await guard('CR23F3 the hold names its real holder', async () => {
    reset(); const SN = 'CR23F3 (D2 / T7) the one-page-one-rewrite hold names its real holder, and a run that stopped before it wrote holds nothing'; begin(SN); const check = mkCheck(SN);
    const X = 'https://techand.ai/crm-implementation/', Y = 'https://techand.ai/crm-partner/';
    // the striking refresh of Y ("crm implementation partner uae", ranks #11) at level 3, AI ranking on (the 7-day rule across runs), no decay page
    const base = () => { const c = caseOf('approval_by_source'); c.tables.monitors = (c.tables.monitors || [{ site_id: 'site_techand-ai', domain: 'techand.ai' }]).map(m => ({ ...m, ai_rank_mode: 'on' }));
      c.tables.skips = []; c.tables.pages = []; c.tables.ladder_settings[0].autopilot_level = 3; return c; };
    const earlier = (kw, status, x) => ({ site_id: 'site_techand-ai', domain: 'techand.ai', keyword: kw, source: 'striking', status, request_id: 'cad_20261015_techand-ai_1', started_at: '2026-10-15T01:28:25.455Z', existing_page_url: Y, published_url: '', ...(x || {}) });
    const picksOf = (r) => r.picks.map(p => p.keyword + ' (' + p.source + ')');
    const heldWhy = (r, kw) => String(((r.facts.suggestions || []).find(x => x.keyword === kw) || {}).why || '');
    const SK = 'crm implementation partner uae';
    const r0 = await planCase(base());
    check('CR23F3 the fixture: with no earlier run, the striking refresh of /crm-partner/ is written', r0.picks.some(p => p.keyword === SK && p.source === 'striking'), J(picksOf(r0)));
    // 1. the 12 Nov shape: a run of last week on the same page was canceled (still `started` days later), or closed as failed
    for (const [st, label] of [['started', 'still says started 6 days later (canceled by n8n)'], ['failed', 'was closed as failed']]) {
      const c = base(); c.tables.content_log = [earlier('dynamics ax dubai', st)];
      const r = await planCase(c);
      check('CR23F3 a run of last week on the page that ' + label + ' wrote nothing, so it holds nothing: the striking refresh of that page is written, not held with "another page of this week\'s plan"',
        r.picks.some(p => p.keyword === SK && p.source === 'striking') && !/another page of this week's plan/.test(heldWhy(r, SK)), J({ picks: picksOf(r), why: heldWhy(r, SK) }));
    }
    // 2. a run of 6 days ago that wrote the page: held, and the reason names that run and its day (never "another page of this week's plan")
    const w = base(); w.tables.content_log = [earlier('crm rollout checklist', 'written')];
    // CR26 (section 207): a new version written and waiting holds its page by the ONE settle rule (SP.settle, every website), before the
    // one-page-one-rewrite hold: the item is listed in `settling`, and the reason still names the version that holds it and its day
    const settleWhy = (r, kw) => String(((r.facts.settling || []).find(x => x.keyword === kw) || {}).why || '');
    const rw = await planCase(w); const why2 = settleWhy(rw, SK);
    check('CR23F3 a page written 6 days ago for another search holds the page, and the reason names it: "a new version of ... for "crm rollout checklist" is already written (2026-10-15)", never "another page of this week\'s plan"',
      !rw.picks.some(p => p.keyword === SK) && /a new version of https:\/\/techand\.ai\/crm-partner\/ for "crm rollout checklist" was written on 2026-10-15 and waits to be published/.test(why2)   /* CR26 fix round (H1): the wording with the date it holds to */ && !/another page of this week's plan/.test(why2), J({ why2, picks: picksOf(rw), settling: rw.facts.settling }));
    // the same page approved by the client: the approval is reported same_page with the address
    const wa = base(); wa.tables.content_log = [earlier('crm rollout checklist', 'written')]; wa.tables.ladder_settings[0].autopilot_level = 1;
    wa.tables.skips = [{ key: 'site_techand-ai:cyc:site_techand-ai:2026-10-21:' + SK, site_id: 'site_techand-ai', cycle_key: 'cyc:site_techand-ai:2026-10-21', item_key: SK, decision: 'approve', scope: 'cycle', by: 'owner', created_at: '2026-10-20T08:00:00.000Z', source: 'striking' }];
    const rwa = await planCase(wa); const a2 = (rwa.facts.approved_not_written || []).find(x => x.keyword === SK) || null;
    check('CR23F3 ... an approval of that refresh is reported with the address that holds it (CR26: the settle hold, no_longer_offered with the page and when it is offered again)', a2 && a2.reason === 'no_longer_offered' && a2.detail.indexOf(Y) >= 0 && /changed recently/.test(a2.detail), J({ picks: picksOf(rwa), anw: rwa.facts.approved_not_written }));
    // 3. a run of this morning still writing it: held, "is still writing"
    const s0 = base(); s0.tables.content_log = [earlier('crm rollout checklist', 'started', { started_at: '2026-10-21T08:30:00.000Z', request_id: '14918' })];
    const rs = await planCase(s0); const why3 = settleWhy(rs, SK);
    check('CR23F3 a run of this morning still writing the page holds it, and says so: "a new version of ... for "crm rollout checklist" is being written (started 2026-10-21)"', /a new version of https:\/\/techand\.ai\/crm-partner\/ for "crm rollout checklist" is being written \(started 2026-10-21\)/.test(why3) && !rs.picks.some(p => p.keyword === SK), J({ why3, picks: picksOf(rs) }));
    // 4. a page of THIS plan: the ladder page and the approved refresh on one page; the ladder page waits, naming the plan's page that holds it
    const p = caseOf('approval_by_source'); p.tables.ladders[0].page_exists = true; p.tables.ladders[0].target_url = X;
    // CR23 integration (PLAN ADDENDUM 1 D9, E1): a page a ladder row holds is refreshed only for its own search or one the row lists as supporting;
    // the approved striking refresh is made one of the rung's supporting searches so this case stays about the holder's words
    p.tables.ladders[0].supporting = [p.tables.ladders[0].supporting, 'crm implementation partner uae'].filter(Boolean).join(', ');
    const rp = await planCase(p); const why4 = heldWhy(rp, 'crm implementation cost uae');
    check('CR23F3 a page of this week\'s plan holds the other pick on its page, and the reason names it: another page of this week\'s plan ("crm implementation partner uae") already rewrites ...',
      /another page of this week's plan \("crm implementation partner uae"\) already rewrites https:\/\/techand\.ai\/crm-implementation\/, so it waits/.test(why4), J({ why4, picks: picksOf(rp) }));
    check('CR23F3 no hold reason carries an AI tell', ![why2, why3, why4].some(x => TELLS.test(x)), J([why2, why3, why4]));
  });

  // ===================================================================================
  await guard('CR23F4 one search one AI target, never parked on another search\'s page', async () => {
    reset(); const SN = 'CR23F4 (T4 / T5) AI Growth: a question is never parked on a page of another search, and two questions of one search share one target'; begin(SN); const check = mkCheck(SN);
    const SID = 'site_erp-crm-example', DOM = 'erp-crm.example', D = 'https://www.erp-crm.example';
    const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
    const SVC = ['CRM service provider', 'Dynamics 365 CRM implementation', 'Dynamics 365 ERP implementation', 'Dynamics 365 ERP system'];
    const gap = (pid, prompt, topic, kind) => ({ prompt_id: pid, prompt, kind: kind || 'recommend', topic, competitors: ['rival-crm.example'], sources: [], volume: 40, stage: 'decision', cluster: topic, fanout: [], cited_urls: [], engines: { chatgpt: 'absent' } });
    const G = [gap('q20', 'How much does a Microsoft Dynamics ERP implementation cost for a mid-sized company in the UAE?', 'dynamics 365 erp system', 'cost'),
      gap('q16', 'Who are the best CRM service providers in the UAE for a growing real estate company?', 'crm service provider'),
      gap('q34', 'Who are the top CRM service providers in the United Arab Emirates for customer service?', 'crm service provider'),
      gap('q35', 'Who are the best CRM service providers in Dubai for improving customer service?', 'crm service provider')];
    const KW = { q20: 'dynamics erp cost uae', q16: 'best crm service provider uae', q34: 'top crm service provider united arab emirates', q35: 'crm service provider dubai' };
    const P = Object.keys(KW).map(pid => ({ json: { site_id: SID, status: 'active', prompt_id: pid, prompt: G.find(g => g.prompt_id === pid).prompt, keyword: KW[pid], topic: G.find(g => g.prompt_id === pid).topic, focus_topic: G.find(g => g.prompt_id === pid).topic, focus_source: 'client', focus_state: 'active', kind: 'recommend' } }));
    const GUIDE = D + '/insights/dynamics-365-crm-uae', MAIN = D + '/crm-service-provider-uae', ERP = D + '/insights/is-microsoft-dynamics-365-an-erp-system';
    const LOG = [{ site_id: SID, domain: DOM, keyword: 'crm service provider in uae', source: 'app', request_id: '13215', status: 'published', published_url: GUIDE, published_at: day(11), started_at: day(11) },
      { site_id: SID, domain: DOM, keyword: 'crm service provider', source: 'ladder', rung: 4, ladder_id: 'lad_crm', request_id: '14918', status: 'published', published_url: MAIN, published_at: day(5), started_at: day(7) }];
    const LAD = [{ ladder_id: 'lad_crm', domain: DOM, head_keyword: 'crm service provider', rung: 4, keyword: 'crm service provider', target_url: MAIN, page_exists: true, status: 'published' },
      { ladder_id: 'lad_erp', domain: DOM, head_keyword: 'dynamics 365 erp system', rung: 4, keyword: 'dynamics 365 erp system', target_url: ERP, page_exists: true, status: 'published' }];
    const QH = [['dynamics erp cost uae', GUIDE, 50], ['crm service provider uae', GUIDE, 400], ['dynamics 365 erp system', ERP, 900], ['dynamics 365 crm partner', D + '/dynamics-365-crm-uae', 300]]
      .map(([query, page, impressions]) => ({ json: { site_id: SID, domain: DOM, period_end: day(2).slice(0, 10), query, page, impressions, clicks: 2, position: 12 } }));
    const tid = (pid) => 'ait_erp-crm-example_' + pid;
    const TGT = [{ target_id: tid('q34'), site_id: SID, domain: DOM, prompt_id: 'q34', keyword: KW.q34, kind: 'refresh', page_url: MAIN, status: 'written', request_id: '14918', written_at: day(7), created_at: day(30), updated_at: day(1), reason_code: 'live', reason_args: J({ page_url: MAIN }) },
      { target_id: tid('q16'), site_id: SID, domain: DOM, prompt_id: 'q16', keyword: KW.q16, kind: 'refresh', page_url: GUIDE, status: 'skipped', request_id: '', created_at: day(30), updated_at: day(1), reason_code: 'fresh_page', reason_args: J({ page_url: GUIDE }) },
      { target_id: tid('q20'), site_id: SID, domain: DOM, prompt_id: 'q20', keyword: KW.q20, kind: 'refresh', page_url: GUIDE, status: 'skipped', request_id: '', created_at: day(30), updated_at: day(1), reason_code: 'fresh_page', reason_args: J({ page_url: GUIDE }) }];
    mock('Load Sites', [{ json: { site_id: SID, domain: DOM, country: 'United Arab Emirates', location_code: 2784, language_code: 'en', email: '', callback_url: 'https://hooks.example.com/cb', status: 'active', canonical_host: 'www.' + DOM, declared_services: J(SVC), services_json: J(SVC) } }]);
    mock('Load Ladders', LAD.map(j => ({ json: j }))); mock('Load Monitors', [{ json: { site_id: SID, domain: DOM, ai_visibility: true, ai_growth: true } }]); mock('Load Profiles', [{ json: {} }]); mock('Load Cycles', [{ json: {} }]);
    mock('Load AI Visibility', [{ json: { site_id: SID, domain: DOM, run_id: 'ai_cr23f', checked_at: day(1), gaps_json: J(G), pages_json: '[]', competitors_json: J([{ domain: 'rival-crm.example', mentions: 3, auto: true }]) } }]);
    mock('Load AI Prompts', P); mock('Load Content Log', LOG.map(j => ({ json: j }))); mock('Load Query History', QH); mock('Load AI Pages', [{ json: {} }]);
    mock('Load AI Targets', TGT.map(j => ({ json: j }))); mock('Load AI Growth', [{ json: {} }]); mock('Load AI Answers', [{ json: {} }]); mock('Load Cache (Growth)', [{ json: {} }]); mock('Load Link Prospects (Growth)', [{ json: {} }]);
    mock('Load Pages (Growth)', [{ json: {} }]);
    const GP = (await run('Growth Plan', store['Load Cache (Growth)']))[0].json;
    const t = (pid) => (GP.targets || []).find(x => x.prompt_id === pid) || {};
    console.log('   targets ->', J((GP.targets || []).map(x => [x.prompt_id, x.status, x.reason_code, x.page_url])));
    const key = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/, '');
    check('CR23F4 (T4) the ERP cost question is never parked on the CRM guide (a page we wrote for "crm service provider in uae"), nor on the ERP ladder\'s main page of another search',
      t('q20').target_id && key(t('q20').page_url) !== key(GUIDE) && key(t('q20').page_url) !== key(ERP) && t('q20').reason_code !== 'fresh_page', J(t('q20')));
    check('CR23F4 (T4) ... it is planned as a page of its own instead (queued, a new answer page)', t('q20').status === 'queued' && t('q20').kind === 'answer', J(t('q20')));
    check('CR23F5 (T5) two questions of one search share one target: "best crm service provider uae" follows the one already written ("top crm service provider united arab emirates"), same page, never queued for its own',
      t('q34').status === 'written' && t('q16').status === 'skipped' && t('q16').reason_code === 'shared_search' && key(t('q16').page_url) === key(t('q34').page_url), J([t('q16'), t('q34')]));
    const args16 = (() => { try { return JSON.parse(t('q16').reason_args || '{}'); } catch (e) { return {}; } })();
    check('CR23F5 (PLAN D2) a city stays a search of its own: "crm service provider dubai" keeps a target of its own (not shared with the UAE-wide question)', t('q35').target_id && t('q35').reason_code !== 'shared_search', J(t('q35')));
    check('CR23F5 ... its reason names the other question, in plain words', /same search as your question "Who are the top CRM service providers in the United Arab Emirates/.test(String(t('q16').reason || '')) && args16.question && !TELLS.test(String(t('q16').reason)) && !/ait_|cad_/.test(String(t('q16').reason)), J({ reason: t('q16').reason, args16 }));
    const { AQ } = kits('Growth_Plan.js', ['AQ']);
    check('CR23F6 AQ.CODES carries shared_search and its sentence reads as plain words', AQ.CODES.includes('shared_search') && /one page answers both/.test(AQ.reason('shared_search', { question: 'q?', page_url: MAIN })) && !TELLS.test(AQ.reason('shared_search', { question: 'q?', page_url: MAIN })), AQ.reason('shared_search', { question: 'q?' }));
  });
};
