// CR1201CLAIM1-CR1201CLAIM4 (client report 2026-12-01, devaicon.com issues 2 and 4; build section 222): ONE judge of a claim AI makes about
// the client (AIC, v5/code/_ai_claims.js).
//   1 the kit on the labelled set (harness/accuracy/ai_claims.json): every case as labelled; the two production claims of execution 19149
//   2 Apply Analysis on the analyst output of execution 19149 (anonymised: ClientD / client-d.example): "offers Open edX services" (the facts
//     only do not list it) is not stored, "18+ years of expertise, 550+ projects" (5 years / 100+ projects on file) is, and the dropped one is
//     counted on the answer's detail_json
//   3 AI Metrics on the next WEEKLY run (no brand question, no Claude): the monthly claim is carried (not dropped because nobody asked), judged
//     again with today's facts, no new alert; the action says Claude asks it once a month and when, and carries the markers and cited pages;
//     the stored Open edX claim of an old row is dropped by the facts on file now
//   4 AI Metrics on the next MONTHLY run: Claude answers the brand question again without the claim -> the claim ends; says it again -> kept,
//     not a new alert
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const J = (x) => JSON.stringify(x);
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const kitFrom = (file, name) => { const src = fs.readFileSync(path.join(CD, file), 'utf8'); const a = src.indexOf('const ' + name + ' = (() => {'); const b = src.indexOf('\n})();', a);
    if (a < 0 || b < 0) throw new Error(name + ' is not inlined in ' + file); return new Function(src.slice(a, b + 6) + '\nreturn ' + name + ';')(); };

  const Q = 'What is ClientD (client-d.example) and what services does it offer?';
  const FACTS = 'Our engineers work with Python and Django on the server and React in the browser.\nOffices in Sharjah (UAE) and Multan (Pakistan)\nA journey of 5 years with 100+ projects and 20+ tech partnerships\n95% client satisfaction rate\nISO 27001 certified\nAWS partner';
  const SVC_THEN = ['Dynamics 365', 'Microsoft Fabric', 'Power Platform', 'Artificial Intelligence & Machine Learning', 'Custom Software Development', 'Managed Services', 'Application & Software Development'];
  const site = { sid: 'site_client-d-example', dom: 'client-d.example', name: 'ClientD' };
  const NOW = new Date().toISOString();
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
  const WRONG = [{ claim: 'ClientD has 18+ years of expertise, 550+ projects', correct: 'A journey of 5 years with 100+ projects' }, { claim: 'ClientD offers Open edX services', correct: 'Services listed do not include Open edX' }];
  const plan = (o) => ({ site_id: site.sid, domain: site.dom, canonical_host: site.dom, country: 'United Arab Emirates', location_code: 2784, language_code: 'en', country_iso: 'AE', email: '', callback_url: '', request_id: '',
    on_demand: false, adhoc: false, business_name: site.name, business_type: 'Software Company', city: 'Sharjah', profile: { city: 'Sharjah', phone: '+971 50 000 0000', service_areas: 'Sharjah, Dubai, Abu Dhabi' },
    services: o.services || SVC_THEN, declared_services: o.declared || [], business_facts: o.facts || FACTS, accreditation: '', brand_names: [site.dom, site.name], competitors: [], configured_competitors: [], aliases: {},
    topics: ['ai automation services'], engines: o.engines || ['chatgpt', 'gemini', 'perplexity', 'claude'], prompts_max: 10, pulse: false, prompts: o.prompts || [{ prompt_id: 'qb', prompt: Q, kind: 'brand' }, { prompt_id: 'q1', prompt: 'Which companies build AI agents in Dubai?', kind: 'recommend' }],
    full_due: !!o.full, run_kind: o.full ? 'full' : 'weekly', monthly_engines: ['claude'], carried: null, need_prompts: false, prompts_needed: 0, need_site_text: false, gsc_questions: [], discovery_due: false,
    volume_keywords: [], index_due: false, market_due: false, market_keyword: 'ai automation services', ga4_property_id: '', pulse_rows: [], key_paths: [], set_aside: [], set_aside_note: '',
    pulse_window: { from: day(7), to: NOW, days: 7 }, previous: o.previous || null, run_id: o.run_id || 'ai_cr1201', checked_at: o.at || NOW });
  const ans = (o) => ({ site_id: site.sid, domain: site.dom, run_id: o.run_id || 'ai_cr1201', checked_at: o.at || NOW, prompt_id: o.pid, prompt: o.prompt, kind: o.kind, topic: 'ai automation services', engine: o.engine,
    answered: true, mentioned: !!o.named, cited: !!o.named, rank: o.named ? 1 : 0, our_urls: o.named ? 'https://client-d.example/whatwedo https://client-d.example/capabilities/open-edx-services' : '', competitors: '', sources: o.named ? 'client-d.example' : 'rival.example',
    excerpt: '', cost: 0.004, error: '', run_kind: o.full ? 'full' : 'weekly', sentiment: o.named ? 'neutral' : '', brands: o.named ? 'ClientD' : '', issues: o.issues || '', fanout: '', cited_urls: '', named: !!o.named, position: o.named ? 1 : null,
    entities_json: o.named ? J([{ id: site.dom, name: 'ClientD', role: 'self', position: 1, cited: true }]) : '', answer_text: o.text || '', detail_json: o.analysed ? J({ v: 1, analysed: true }) : J({ v: 1 }),
    cited_json: o.named ? J([{ url: 'https://client-d.example/whatwedo', host: site.dom, entity_id: site.dom, role: 'self', position: 1 }, { url: 'https://client-d.example/capabilities/open-edx-services', host: site.dom, entity_id: site.dom, role: 'self', position: 2 }]) : '' });
  // the production row of 2026-11-27 (seo_ai_visibility.perception_json issues), as the previous run of the next week
  const PREV = { run_id: 'ai_20261127', checked_at: '2026-11-27T01:03:00.000Z', run_kind: 'full', perception: { fact_check: 'checked', issues: [
    { text: 'ClientD has 18+ years of expertise, 550+ projects → A journey of 5 years with 100+ projects', engines: ['Claude'], questions: [Q], new: true },
    { text: 'ClientD offers Open edX services → Services listed do not include Open edX', engines: ['Claude'], questions: [Q], new: true }] } };
  const metrics = async (p, rows, opt) => { reset(); mock('AI Plan', [{ json: p }]); mock('Apply Analysis', rows.map(r => ({ json: r })));
    mock('AI Requests', [{ json: { site_id: site.sid, engine: 'chatgpt' } }]); mock('Run AI Requests', [{ json: {} }]);
    if (opt && opt.notChecked) { mock('Analyst Jobs', [{ json: { skip: true } }]); mock('Answer Analyst', []); }
    else { mock('Analyst Jobs', [{ json: { site_id: site.sid, ids: rows.map(r => r.prompt_id + '|' + r.engine), facts_ok: true } }]); mock('Answer Analyst', [{ json: { output: { answers: [], descriptors: [] } } }]); }
    mock('Load Link Outreach (AI)', [{ json: {} }]); mock('Load Monitors', [{ json: {} }]);
    return (await run('AI Metrics', store['Apply Analysis']))[0].json; };
  const weekRows = (o) => [ans({ pid: 'q1', prompt: 'Which companies build AI agents in Dubai?', kind: 'recommend', engine: 'chatgpt', ...o }), ans({ pid: 'q1', prompt: 'Which companies build AI agents in Dubai?', kind: 'recommend', engine: 'gemini', ...o }),
    ans({ pid: 'q1', prompt: 'Which companies build AI agents in Dubai?', kind: 'recommend', engine: 'perplexity', ...o })];

  await guard('CR1201CLAIM1 the claim judge on the labelled set', async () => {
    reset(); const SN = 'CR1201CLAIM1 (client report 2026-12-01, issues 2 and 4) the one claim judge (AIC) decides every labelled claim as labelled: unknown or true is never wrong, a fact on file that differs is'; begin(SN); const check = mkCheck(SN);
    const AIC = kitFrom('AI_Metrics.js', 'AIC');
    const L = JSON.parse(fs.readFileSync(path.join(__dirname, 'accuracy', 'ai_claims.json'), 'utf8'));
    let tp = 0, fp = 0, fn = 0, tn = 0; const miss = [];
    for (const c of L.cases) { const j = AIC.judge({ claim: c.claim, correct: c.correct }, AIC.sheet(L.sheets[c.sheet]));
      if (j.keep && c.keep) tp++; else if (j.keep) fp++; else if (c.keep) fn++; else tn++;
      if (j.keep !== c.keep || (c.verdict && c.verdict !== j.verdict) || (c.markers && J(j.markers.map(m => m.text.toLowerCase())) !== J(c.markers))) miss.push(c.id + ' ' + j.verdict + ' ' + J(j.markers.map(m => m.text))); }
    console.log('   accuracy -> ' + J({ cases: L.cases.length, tp, fp, fn, tn, precision: tp / Math.max(1, tp + fp), recall: tp / Math.max(1, tp + fn) }));
    check('every labelled case decided as labelled (' + L.cases.length + ' cases: precision ' + tp + '/' + (tp + fp) + ', recall ' + tp + '/' + (tp + fn) + ')', !miss.length, J(miss));
    const d2 = AIC.judge(WRONG[1], AIC.planSheet(plan({})));
    check('production claim 2 (issue 4): "offers Open edX services" -> "do not include" quotes no fact on file: never wrong', d2.verdict === 'unverified' && !d2.keep, J(d2));
    const d1 = AIC.judge(WRONG[0], AIC.planSheet(plan({})));
    check('production claim 1 (issue 2): "18+ years, 550+ projects" against "5 years, 100+ projects" is kept, markers 18+ years and 550+ projects', d1.keep && J(d1.markers.map(m => m.text)) === J(['18+ years', '550+ projects']), J(d1));
    check('a page that still says it is read as saying it; the corrected page is not', AIC.found(d1.markers, AIC.pageText('<h2>18+ <b>Years</b> of Expertise</h2><p>550+ Successful Projects</p>')).length === 2
      && AIC.found(d1.markers, AIC.pageText('<p>A journey of 5 years with 100+ projects</p><script>var x="18+ years"</script>')).length === 0);
    const yr = AIC.markers('ClientD has operated since 2010-2024 with 550 projects', AIC.planSheet(plan({})));
    check('review L1: a year range is never a phone marker, and a phone is matched as one run of its own digits', !yr.some(m => m.kind === 'phone')
      && AIC.found([{ kind: 'phone', n: '97142223333', text: '+971 4 222 3333' }], AIC.pageText('<p>Call +971 4 222 3333</p>')).length === 1
      && AIC.found([{ kind: 'phone', n: '97142223333', text: '+971 4 222 3333' }], AIC.pageText('<p>© 971422 and 23333 visitors</p>')).length === 0, J(yr));
    check('review L5: opposite claims get two steps; a claim with no Latin letters gets a valid key', AIC.key('X has an office in Dubai') !== AIC.key('X does not have an office in Dubai')
      && /^ai_claim:[a-z0-9-]+$/.test(AIC.key('ديفايكون لديها 18 سنة خبرة')) && AIC.key('ديفايكون لديها 18 سنة خبرة') !== AIC.key('ديفايكون لديها 5 سنوات'), J([AIC.key('X has an office in Dubai'), AIC.key('X does not have an office in Dubai'), AIC.key('ديفايكون لديها 18 سنة خبرة')]));
    check('the next ask: the monthly brand question of Fri 27 Nov is asked again on Fri 4 Dec; a weekly one a week later', AIC.nextAsk('2026-11-27T01:04:44Z', 'monthly') === '2026-12-04' && AIC.nextAsk('2026-11-20T01:04:44Z', 'weekly') === '2026-11-27');
  });

  await guard('CR1201CLAIM2 Apply Analysis judges the analyst', async () => {
    reset(); const SN = 'CR1201CLAIM2 (exec 19149, anonymised) Apply Analysis stores only the claim a fact on file contradicts; the Open edX claim the facts only do not mention is dropped and counted'; begin(SN); const check = mkCheck(SN);
    const row = { ...ans({ pid: 'qb', prompt: Q, kind: 'brand', engine: 'claude', named: true, full: true, run_id: 'ai_20261127', at: '2026-11-27T01:04:44.026Z' }), _text: 'ClientD has 18+ years of expertise, 550+ projects, and offers Open edX services.' };
    mock('AI Plan', [{ json: plan({ full: true, run_id: 'ai_20261127', at: '2026-11-27T01:04:44.026Z' }) }]); mock('Parse AI Answers', [{ json: row }]); mock('Load AI Run Answers', [{ json: {} }]);
    mock('Analyst Jobs', [{ json: { site_id: site.sid, ids: ['qb|claude'], stored_ids: [], facts_ok: true } }]);
    mock('Answer Analyst', [{ json: { output: { answers: [{ n: 1, brands: [{ name: 'ClientD', domain: 'client-d.example', role: 'competitor' }], sentiment: 'neutral', why: 'Described factually', wrong: WRONG }], descriptors: [] } } }]);
    const out = (await run('Apply Analysis', [{ json: row }])).map(x => x.json);
    const r = out.find(x => x.engine === 'claude') || {};
    check('stored: only "18+ years of expertise, 550+ projects"', /18\+ years/.test(r.issues) && !/Open edX/i.test(r.issues), J(r.issues));
    let d = {}; try { d = JSON.parse(r.detail_json); } catch (e) {}
    check('the dropped claim is counted on the answer (claims_dropped 1, absence), for us, never in client text', d.claims_dropped === 1 && J(d.claims_dropped_why) === J(['unverified']) && d.analysed === true, r.detail_json);
  });

  await guard('CR1201CLAIM3 the weekly run carries the monthly claim', async () => {
    reset(); const SN = 'CR1201CLAIM3 (issue 2) the weekly run after the monthly one: the brand question is not asked, so the claim stays (carried), judged with the facts now; the Open edX claim of the stored row is dropped; the action says when Claude asks again'; begin(SN); const check = mkCheck(SN);
    const X = await metrics(plan({ declared: ['custom AI solutions', 'Open edX services'], facts: FACTS + '\nClientD provides Open edX services: development and customization, hosting, and upgrades', previous: PREV, at: '2026-12-01T01:03:00.000Z' }), weekRows({}));   // the weekly run of 1 Dec (the next ask, 4 Dec, is ahead of it: review L7 prints it)
    const I = X.perception.issues;
    check('one claim left: 18+ years (carried, monthly, next ask after 27 Nov), Open edX gone', I.length === 1 && /18\+ years/.test(I[0].text) && I[0].carried === true && I[0].cadence === 'monthly' && I[0].next_ask === '2026-12-04' && J(I[0].markers) === J(['18+ years', '550+ projects']), J(I));
    check('the dropped claim is counted for us (perception.claims_dropped)', X.perception.claims_dropped === 1, J(X.perception.claims_dropped));
    check('no "AI states something wrong about you" alert for a claim nobody said again', !X.alerts.some(a => /wrong about you/.test(a.text)), J(X.alerts));
    const A = X.actions.filter(a => a.type === 'accuracy');
    check('one accuracy action: the claim, its facts and markers, "Claude is asked this question once a month, next on 4 Dec", never "weekly"', A.length === 1 && A[0].claim === 'ClientD has 18+ years of expertise, 550+ projects' && A[0].cadence === 'monthly' && /Claude is asked this question once a month, next on 4 Dec 2026/.test(A[0].why) && !/weekly/i.test(A[0].why) && A[0].carried === true && J(A[0].markers) === J(['18+ years', '550+ projects']), J(A));
    check('the action text is plain (no em dash, no curly quote, no ellipsis)', A.every(a => !/[—“”…]/.test(a.action + a.why)), J(A));
    check('the accuracy count is the claims kept (1)', X.metrics.accuracy_issues === 1, J(X.metrics.accuracy_issues));
  });

  await guard('CR1201CLAIM4 a newer answer decides', async () => {
    reset(); const SN = 'CR1201CLAIM4 (issue 2) the next monthly run: Claude answers the brand question again without the claim -> it ends; says it again -> it stays, not a new alert'; begin(SN); const check = mkCheck(SN);
    const brand = (o) => ans({ pid: 'qb', prompt: Q, kind: 'brand', engine: 'claude', named: true, full: true, analysed: true, ...o });
    const p = plan({ full: true, engines: ['chatgpt', 'gemini', 'perplexity', 'claude'], previous: PREV });
    const X1 = await metrics(p, [...weekRows({ full: true }), brand({ issues: '' })]);
    check('Claude answered again without it: no claim, no accuracy action', !X1.perception.issues.length && !X1.actions.some(a => a.type === 'accuracy'), J(X1.perception.issues));
    const X2 = await metrics(p, [...weekRows({ full: true }), brand({ issues: PREV.perception.issues[0].text })]);
    const I = X2.perception.issues;
    check('Claude says it again: kept, not carried, not new (no second High alert), seen this run, the cited pages of that answer kept', I.length === 1 && !I[0].carried && !I[0].new && I[0].seen_at === NOW && I[0].pages.includes('https://client-d.example/whatwedo') && !X2.alerts.some(a => /wrong about you/.test(a.text)), J({ I, alerts: X2.alerts }));
  });
  await guard('CR1201CLAIM5 review round: carry, endings and dates', async () => {
    reset(); const SN = 'CR1201CLAIM5 (review M2 M6 L3 L7) a carried claim survives a not-checked run, ends only for a reason on record (answered, retired), never cut by the cap, never a past date'; begin(SN); const check = mkCheck(SN);
    const prevNew = { ...PREV, perception: { fact_check: 'not_checked', issues: [{ ...PREV.perception.issues[0], claim: 'ClientD has 18+ years of expertise, 550+ projects', correct: 'A journey of 5 years with 100+ projects', engine_keys: ['claude'], prompt_ids: ['qb'], seen_at: '2026-11-27T01:04:44.026Z', cadence: 'monthly', carried: true }] } };
    const X1 = await metrics(plan({ previous: prevNew }), weekRows({}));
    check('M2: the previous run was not checked: the claim is still carried', X1.perception.issues.length === 1 && X1.perception.issues[0].carried === true, J(X1.perception));
    const X2 = await metrics(plan({ previous: prevNew }), weekRows({}), { notChecked: true });
    check('M2: this run is not checked: still carried, nothing closed', X2.perception.issues.length === 1 && !(X2.perception.closed || []).length, J(X2.perception));
    const X3 = await metrics(plan({ previous: prevNew, prompts: [{ prompt_id: 'q1', prompt: 'Which companies build AI agents in Dubai?', kind: 'recommend' }] }), weekRows({}));
    check('M6: the brand question left the panel: closed as retired, not carried', !X3.perception.issues.length && J((X3.perception.closed || []).map(c => c.reason)) === J(['retired']), J(X3.perception.closed));
    const X4 = await metrics(plan({ previous: prevNew, engines: ['chatgpt', 'gemini', 'perplexity'] }), weekRows({}));
    check('M6 / round 2 N-L5: Claude was removed from the engines: closed as engine_removed (its own words)', !X4.perception.issues.length && (X4.perception.closed || [])[0].reason === 'engine_removed', J(X4.perception.closed));
    const reworded = { ...prevNew, perception: { ...prevNew.perception, issues: [{ ...prevNew.perception.issues[0], questions: ['What is ClientD and what does it do?'] }] } };
    const X5 = await metrics(plan({ previous: reworded, full: true }), [...weekRows({ full: true }), ans({ pid: 'qb', prompt: Q, kind: 'brand', engine: 'claude', named: true, full: true, analysed: true })]);
    check('M6: matched by the question id (the text was reworded): Claude answered qb again without it -> closed as answered', !X5.perception.issues.length && (X5.perception.closed || [])[0].reason === 'answered', J(X5.perception.closed));
    const many = ['Dubai', 'Abu Dhabi', 'Riyadh', 'Doha', 'Muscat', 'Lahore', 'Karachi', 'London', 'Paris', 'Berlin', 'Cairo'].map(c => 'ClientD is based in ' + c + ' → City: Sharjah').join(' | ');
    const X6 = await metrics(plan({ previous: prevNew }), [ans({ pid: 'q1', prompt: 'Which companies build AI agents in Dubai?', kind: 'recommend', engine: 'chatgpt', named: true, analysed: true, issues: many })]);
    check('L3: eleven new claims do not push the carried one out', X6.perception.issues.some(i => i.carried) && X6.perception.issues.length >= 6, J(X6.perception.issues.map(i => i.text.slice(0, 30))));
    const old = { ...prevNew, perception: { ...prevNew.perception, issues: [{ ...prevNew.perception.issues[0], seen_at: day(40), cadence: 'monthly' }] } };
    const X7 = await metrics(plan({ previous: old }), weekRows({}));
    const A7 = X7.actions.find(a => a.type === 'accuracy') || {};
    check('L7: a next ask already past is never printed ("once a month." and no date)', /asked this question once a month\./.test(A7.why || '') && !/next on/.test(A7.why || ''), J(A7.why));
    const X8 = await metrics(plan({ previous: { ...old, perception: { ...old.perception, issues: [{ ...old.perception.issues[0], seen_at: day(70) }] } } }), weekRows({}));
    check('M6: no answer for more than 62 days: closed as expired', !X8.perception.issues.length && (X8.perception.closed || [])[0].reason === 'expired', J(X8.perception.closed));
  });
  await guard('CR1201CLAIM6 review round 2: exact endings', async () => {
    reset(); const SN = 'CR1201CLAIM6 (review 2 N-M3 N-M4 N-L4) an ending says the true reason: facts when the AI repeats what the facts now say, still carried while an answer still carries its words, only the pairs the panel asks, every ending recorded'; begin(SN); const check = mkCheck(SN);
    const prevNew = { ...PREV, perception: { fact_check: 'checked', issues: [{ ...PREV.perception.issues[0], claim: 'ClientD has 18+ years of expertise, 550+ projects', correct: 'A journey of 5 years with 100+ projects', engine_keys: ['claude'], prompt_ids: ['qb'], seen_at: '2026-11-27T01:04:44.026Z', cadence: 'monthly', carried: true }] } };
    const brand = (o) => ans({ pid: 'qb', prompt: Q, kind: 'brand', engine: 'claude', named: true, full: true, analysed: true, ...o });
    const facts2 = FACTS.replace('A journey of 5 years with 100+ projects', 'A journey of 18+ years with 550+ projects');
    const P = plan({ full: true, previous: prevNew, engines: ['chatgpt', 'gemini', 'perplexity', 'claude'] });
    const X1 = await metrics({ ...P, business_facts: facts2 }, [...weekRows({ full: true }), brand({ issues: 'ClientD has 18+ years of expertise, 550+ projects → A journey of 5 years with 100+ projects', text: 'ClientD has 18+ years of expertise, 550+ projects.' })]);
    check('N-M3: Claude repeats it word for word, the facts on file now say it -> closed as facts (never "answered")', J((X1.perception.closed || []).map(c => c.reason)) === J(['facts']) && !X1.perception.issues.length, J(X1.perception.closed));
    const X2 = await metrics(P, [...weekRows({ full: true }), brand({ issues: 'ClientD has 18+ years of expertise → The facts do not specify this', text: 'ClientD has 18+ years of expertise and many clients.' })]);
    check('N-M3: Claude still says "18+ years" (the analyst worded it so our judge drops it): not "answered", carried and seen again', !(X2.perception.closed || []).some(c => c.reason === 'answered') && X2.perception.issues.some(i => i.carried && i.seen_at === NOW), J({ closed: X2.perception.closed, issues: X2.perception.issues.map(i => [i.text.slice(0, 30), i.carried, i.seen_at]) }));
    const X3 = await metrics(P, [...weekRows({ full: true }), brand({ issues: '', text: 'ClientD builds AI and Open edX solutions.' })]);
    check('Claude answered again without its words: closed as answered', J((X3.perception.closed || []).map(c => c.reason)) === J(['answered']), J(X3.perception.closed));
    const prev2 = { ...PREV, perception: { fact_check: 'checked', issues: [{ text: 'ClientD is based in Lahore → City: Sharjah', claim: 'ClientD is based in Lahore', correct: 'City: Sharjah', engines: ['ChatGPT', 'Google AI Overview'], engine_keys: ['chatgpt', 'ai_overview'], questions: [Q, 'Which companies build AI agents in Dubai?'], prompt_ids: ['qb', 'q1'], seen_at: day(20), cadence: 'monthly', new: true }] } };
    const rows = [ans({ pid: 'q1', prompt: 'Which companies build AI agents in Dubai?', kind: 'recommend', engine: 'chatgpt', named: true, full: true, analysed: true }), ans({ pid: 'q1', prompt: 'Which companies build AI agents in Dubai?', kind: 'recommend', engine: 'ai_overview', named: true, full: true, analysed: true }),
      ans({ pid: 'qb', prompt: Q, kind: 'brand', engine: 'chatgpt', named: true, full: true, analysed: true }), ans({ pid: 'qb', prompt: Q, kind: 'brand', engine: 'claude', named: true, full: true, analysed: true })];
    const X4 = await metrics(plan({ full: true, previous: prev2, engines: ['chatgpt', 'ai_overview', 'claude'] }), rows);
    check('N-M4: a claim of two questions and two engines ends once every pair the panel asks was answered (AI Overview never asks the brand question)', J((X4.perception.closed || []).map(c => c.reason)) === J(['answered']), J({ closed: X4.perception.closed, issues: X4.perception.issues, fc: X4.perception.fact_check }));
    const many = Array.from({ length: 13 }, (_, k) => ({ text: 'ClientD is based in ' + ['Lahore', 'Karachi', 'Riyadh', 'Doha', 'Muscat', 'London', 'Paris', 'Berlin', 'Cairo', 'Amman', 'Beirut', 'Mumbai', 'Delhi'][k] + ' → City: Sharjah', engines: ['ChatGPT'], engine_keys: ['chatgpt'], questions: ['Which companies build AI agents in Dubai?'], prompt_ids: ['q1'], seen_at: day(3), cadence: 'weekly' }));
    const X5 = await metrics(plan({ previous: { ...PREV, perception: { fact_check: 'checked', issues: many } } }), weekRows({ named: true, analysed: true }));
    check('N-L4: thirteen claims answered at once: all thirteen endings recorded', (X5.perception.closed || []).length === 13, J((X5.perception.closed || []).length));
  });
};
