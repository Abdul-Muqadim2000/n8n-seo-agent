// CR1201COV1-3 (client report 2026-12-01, issue 3, build section 223; private: ~/seo-agent-secrets/client-reports-2026-12-01/HANDOFF_COV.md).
// A production panel (fixtures_cr1201_cov.json: 10 questions, every active one held by AI ranking, 3 keyword ladders, 15 pages; anonymised) had the
// Pipeline To-do "Your AI questions do not cover X and Y and 4 more yet" and a button to the AI page, where nothing named a topic, its questions or
// what to replace. Two of the six named topics HAD 2 questions each (the quota left them out), and the 22 questions it offered would still have
// left two topics out.
//   CR1201COV1  the kit on the panel: a topic is covered when it holds 2+ questions after the plan; the panel size that covers them (searched);
//               the owner's pick + the donor's questions retired = the topic covered at the next weekly check, the donor left out; AIF.instead
//               names exactly those questions (never the brand question or the owner's own); AI ranking's holds stop the automatic swap; a
//               panel without holds swaps by itself; 2 of the owner's own questions count as a pick; a skipped topic is never written
//   CR1201COV2  the engine path: AI Plan reads seo_monitors.ai_focus_pick and plans the picked topic's questions
//   CR1201COV4  review round (H2 / M5): one id marks one topic; a skipped service is left out, takes no room, can be measured again
//   CR1201COV3  Site Admin: Admin Action validates the pick, Monitor Row (Admin) stores it, "Track my site" carries it as stored
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, reset, begin } = ctx;
  const V5 = path.join(__dirname, '..', 'v5');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const items = (arr) => (arr && arr.length ? arr : [{}]).map(j => ({ json: j }));
  const { AIF } = new Function(fs.readFileSync(path.join(V5, 'code', '_fit_gate.js'), 'utf8') + '\n' + fs.readFileSync(path.join(V5, 'code', '_ai_focus.js'), 'utf8') + '\nreturn { AIF };')();
  const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures_cr1201_cov.json'), 'utf8'));
  const NOW = FX.now;
  const focusOf = (pick, over) => AIF.focusOf({ ladders: FX.ladders, settings: FX.settings, content_log: FX.content_log, keywords: [], services: FX.services, iso: FX.iso, now: NOW, pick: pick || '', ...(over || {}) });
  const recIn = (focus, stored, N) => ({ stored: stored || FX.prompts, focus, N: N || FX.N, now: NOW, full: false, weeks: 8, own_market: FX.own_market, markets: [], ladder_ids: [...new Set(FX.ladders.map(l => l.ladder_id))] });
  const OPENEDX = 'page:open edx customization services', ENG = 'page:engagement models';
  const labels = (xs) => xs.map(z => z.label).sort();

  if (typeof AIF.pickOf !== 'function' || typeof AIF.instead !== 'function') {   // today's kit: no owner's pick, nothing to say what replaces what
    reset(); const SN = 'CR1201COV1 the kit on a production panel: what is covered, what to replace, the owner\'s pick'; begin(SN);
    mkCheck(SN)('the kit takes the owner\'s pick (AIF.pickOf) and lists what makes room for a topic (AIF.instead)', false, 'AIF has no pickOf / instead');
    return;
  }

  {
    reset(); const SN = 'CR1201COV1 the kit on a production panel: what is covered, what to replace, the owner\'s pick'; begin(SN); const check = mkCheck(SN);
    const f0 = focusOf(''); const r0 = AIF.reconcile(recIn(f0));
    // 1. covered = 2+ questions after the plan: the ladder "agentic ai development in uae" and the page "engagement models" hold 2 each
    check('the To-do names only the topics with fewer than 2 questions (the ladder and the page that hold 2 are covered)', J(labels(r0.not_measured)) === J(['banking & financial services technology', 'governed vs autonomous ai agents', 'open edx customization services', 'software development in dubai', 'strategic consulting & transformation']), J(r0.not_measured));
    const atN = (n) => AIF.reconcile(recIn(f0, FX.prompts, n));
    check('the bigger panel it offers is the smallest whose own plan covers them all (26, not 22)', r0.raise_to === 26 && !atN(26).not_measured.length && atN(25).not_measured.length > 0, J({ raise: r0.raise_to, at25: atN(25).not_measured.map(z => z.label) }));
    check('nothing is written or retired on this panel this week (every active question is held by AI ranking)', !r0.write.length && !r0.retire.length, J({ w: r0.write, r: r0.retire }));
    // 2. AIF.instead for "open edx customization services"
    const ch = AIF.instead(recIn(f0), OPENEDX);
    const brand = FX.prompts.find(p => p.kind === 'brand').prompt_id;
    check('it lists every measured topic with automatic questions as a way to make room, pages before the ladder', ch.length === 4 && ch.slice(0, 3).every(c => c.donor.source === 'page') && ch[3].donor.source === 'ladder', J(ch.map(c => [c.donor.label, c.give.length])));
    check('each way gives up its own questions, verbatim, never the brand question or the owner\'s own, and says AI ranking holds them', ch.every(c => c.give.every(g => g.prompt_id !== brand && FX.prompts.find(p => p.prompt_id === g.prompt_id && p.prompt === g.prompt && !AIF.ownerQ(p)) && /^2027-/.test(g.held_until))), J(ch.map(c => c.give)));
    check('each way covers the topic with 2 new questions at the next weekly check', ch.every(c => c.covered && c.write === 2), J(ch.map(c => [c.donor.label, c.write, c.covered])));
    // 3. the owner's choice applied (what the app does): the donor's questions retired by the owner, the topic picked, the donor left out
    const pickEng = ch.find(c => c.donor.id === ENG);
    const give = new Set(pickEng.give.map(g => g.prompt_id));
    const stored1 = FX.prompts.map(p => give.has(p.prompt_id) ? { ...p, status: 'retired' } : p);
    const f1 = focusOf(J(pickEng.pick)); const r1 = AIF.reconcile(recIn(f1, stored1));
    check('the stored choice is { pick: [the topic], skip: [the topic it replaces] }', J(pickEng.pick) === J({ pick: [OPENEDX], skip: [ENG] }), J(pickEng.pick));
    check('after the owner\'s choice the next weekly check writes 2 questions for "open edx customization services" (a topic you chose)', J(r1.write.map(w => [w.topic_id, w.count, !!w.chosen])) === J([[OPENEDX, 2, true]]), J(r1.write));
    check('the topic leaves the To-do; the replaced topic is left out by the owner (not asked about again)', !r1.not_measured.some(z => z.id === OPENEDX || z.id === ENG) && J(r1.left_out.map(z => z.id)) === J([ENG]) && r1.not_measured.length === 4, J({ nm: r1.not_measured, lo: r1.left_out }));
    check('what the section promised is what the plan does (write, covered, nothing else retired)', pickEng.write === 2 && pickEng.covered && !pickEng.also_retire.length && !r1.retire.length, J({ p: pickEng, r: r1.retire }));
    // 4. the pick alone never retires a question AI ranking holds (the owner's explicit retire is the only way on this panel)
    const r2 = AIF.reconcile(recIn(focusOf(J({ pick: [OPENEDX] }))));
    check('a pick alone on a panel AI ranking holds retires nothing and says the topic is still not covered', !r2.retire.length && r2.not_measured.some(z => z.id === OPENEDX) && r2.chosen[0] === OPENEDX, J({ r: r2.retire, nm: r2.not_measured.map(z => z.id) }));
    // 5. the same panel with no holds: the pick takes room at once from the largest surplus, never from a chosen topic, the brand or the owner
    const free = FX.prompts.map(p => { const q = { ...p }; delete q.core_until; return q; });
    const r3 = AIF.reconcile(recIn(focusOf(J({ pick: [OPENEDX] })), free));
    check('without holds the pick swaps 2 automatic questions at once and writes 2 for the topic ("a topic you chose to measure")', r3.retire.length === 2 && r3.retire.every(r => r.swap && /a topic you chose to measure/.test(r.reason) && r.prompt_id !== brand) && r3.write.some(w => w.topic_id === OPENEDX && w.count === 2) && !r3.not_measured.some(z => z.id === OPENEDX), J({ r: r3.retire, w: r3.write }));
    // 6. two of the owner's own questions count as a pick
    const own = [...FX.prompts, ...[0, 1].map(i => ({ prompt_id: 'own' + i, prompt: 'Which company customizes Open edX for a corporate academy? ' + i, kind: 'custom', source: 'custom', status: 'active', cluster: 'open edx customization services', market: 'AE-en' }))];
    const r4 = AIF.reconcile(recIn(f0, own));
    check('2 of the owner\'s own questions about a topic make it covered and chosen (no other question moves)', r4.chosen.includes(OPENEDX) && !r4.not_measured.some(z => z.id === OPENEDX) && !r4.retire.length, J({ ch: r4.chosen, nm: r4.not_measured.map(z => z.id) }));
    // 7. a skipped topic is never written for, even with room
    const r5 = AIF.reconcile(recIn(focusOf(J({ pick: [], skip: [OPENEDX] })), FX.prompts, 30));
    check('a topic the owner chose not to measure is never written for, even on a bigger panel, and leaves the To-do', !r5.write.some(w => w.topic_id === OPENEDX) && r5.left_out.some(z => z.id === OPENEDX) && !r5.not_measured.some(z => z.id === OPENEDX), J({ w: r5.write.map(w => w.topic_id), lo: r5.left_out }));
    // 8. the stored value
    check('pickOf reads JSON, a plain list, nothing, junk; ids it cannot read are dropped; a picked id is never also skipped', J(AIF.pickOf('{"pick":["page:a","x"],"skip":["page:a","ladder:l1"]}')) === J({ pick: ['page:a'], skip: ['ladder:l1'] }) && J(AIF.pickOf('ladder:l1, page:b')) === J({ pick: ['ladder:l1', 'page:b'], skip: [] }) && J(AIF.pickOf('')) === J({ pick: [], skip: [] }) && J(AIF.pickOf('{bad')) === J({ pick: [], skip: [] }), J(AIF.pickOf('{"pick":["page:a","x"],"skip":["page:a","ladder:l1"]}')));
    check('a page id still finds its topic when it was stored in another market\'s wording (the one legacy alias)', AIF.idMatch(f0.topics.find(z => z.id === OPENEDX), 'page:open edx customization services pakistan', 'AE'), 'no match');
  }

  {
    // review round (2026-12-02, REVIEW.md H2 / M5): a pick or skip marks exactly the topic it names; a skipped service takes no room
    reset(); const SN = 'CR1201COV4 review: one id marks one topic; a skipped service is left out, takes no room and can be measured again'; begin(SN); const check = mkCheck(SN);
    const AUTO = 'service:automation', IND = 'page:ai in industrial automation';
    const marked = (pick) => focusOf(pick).topics.filter(z => z.skipped || z.picked).map(z => z.id).sort();
    check('skip "service:automation" marks only that service (never the page "ai in industrial automation")', J(marked(J({ pick: [], skip: [AUTO] }))) === J([AUTO]), J(marked(J({ pick: [], skip: [AUTO] }))));
    check('pick "service:automation" marks only that service', J(marked(J({ pick: [AUTO], skip: [] }))) === J([AUTO]), J(marked(J({ pick: [AUTO], skip: [] }))));
    check('an id close to another topic\'s label marks nothing ("page:automation" is no topic here)', J(marked(J({ pick: ['page:automation'], skip: ['page:industrial automation'] }))) === J([]), J(marked(J({ pick: ['page:automation'], skip: ['page:industrial automation'] }))));
    // the reviewer's path: the service holds automatic questions, the owner measures open edx instead of it
    let free = FX.prompts.map(p => { const q = { ...p }; delete q.core_until; return q; });
    free = free.map(p => (p.prompt_id === 'q26' || p.prompt_id === 'q27') ? { ...p, prompt: 'Which company offers business process automation in the UAE ' + p.prompt_id + '?', cluster: 'automation', keyword: 'automation', topic: 'automation', focus_topic: 'automation', focus_source: 'service' } : p);
    const way = AIF.instead(recIn(focusOf(''), free), OPENEDX).find(c => c.donor.id === AUTO);
    check('"measure open edx instead of automation" is offered and gives up only the service\'s own questions', !!way && J(way.give.map(g => g.prompt_id).sort()) === J(['q26', 'q27']), J(way && way.give));
    const give = new Set(way.give.map(g => g.prompt_id)); const st = free.map(p => give.has(p.prompt_id) ? { ...p, status: 'retired' } : p);
    const f1 = focusOf(J(way.pick)); const r1 = AIF.reconcile(recIn(f1, st));
    const indQ = free.filter(p => p.status === 'active' && p.focus_topic === 'ai in industrial automation').map(p => p.prompt_id);
    check('after it, the page "ai in industrial automation" keeps its 3 questions and its share', !f1.topics.find(z => z.id === IND).skipped && (r1.quota.find(q => q.id === IND) || {}).n > 0 && !r1.retire.some(r => indQ.includes(r.prompt_id)), J({ q: r1.quota.find(q => q.id === IND), r: r1.retire }));
    const r2 = AIF.reconcile(recIn(focusOf(J({ pick: [...way.pick.pick, 'ladder:lad_c'], skip: way.pick.skip })), st));
    check('a later pick never takes the page\'s questions as room (they were never left out)', !r2.retire.some(r => indQ.includes(r.prompt_id)), J(r2.retire.map(r => [r.prompt_id, r.topic])));
    check('the skipped service is listed as left out by the owner (with its undo in the app)', r1.left_out.some(z => z.id === AUTO), J(r1.left_out));
    const r30 = AIF.reconcile(recIn(f1, st, 30));
    check('on a bigger panel nothing is written for the skipped service (it takes no room)', !r30.write.some(w => w.topic_id === AUTO) && (r30.quota.find(q => q.id === AUTO) || {}).n === 0, J(r30.write.map(w => [w.topic_id, w.count])));
    const back = AIF.reconcile(recIn(focusOf(J({ pick: way.pick.pick, skip: [] })), st, 30));
    check('measured again (skip removed): the service gets its share back', back.write.some(w => w.topic_id === AUTO), J(back.write.map(w => [w.topic_id, w.count])));
  }

  {
    reset(); const SN = 'CR1201COV2 AI Plan reads the owner\'s pick (seo_monitors.ai_focus_pick) and plans the picked topic'; begin(SN); const check = mkCheck(SN);
    const SITE = 'site_example-co-com', DOM = 'example-co.com';
    // a panel without AI ranking's holds (the engine's own swap), the owner picked "open edx customization services"
    const free = FX.prompts.map(p => { const q = { ...p }; delete q.core_until; return q; });
    mock('Manual Run', [{ json: { domain: DOM } }]);
    mock('Load Sites', items([{ site_id: SITE, domain: DOM, country: 'United Arab Emirates', location_code: 2784, language_code: 'en', keywords: '', status: 'active', declared_services: J(FX.services) }]));
    mock('Load Ladders', items(FX.ladders)); mock('Load Ladder Settings (AI)', items(FX.settings)); mock('Load Content Log (AI)', items(FX.content_log));
    mock('Load Monitors', items([{ site_id: SITE, domain: DOM, ai_visibility: true, ai_prompts_max: 10, ai_engines: '', ai_focus_pick: J({ pick: [OPENEDX], skip: [] }) }]));
    mock('Load Profiles', items([])); mock('Load AI Prompts', items(free));
    mock('Load AI Visibility', items([0, 1, 2, 3, 4].map(i => ({ site_id: SITE, domain: DOM, run_id: 'ai_2026110' + i + '_example-co-com', checked_at: new Date(Date.parse(NOW) - (i + 1) * 7 * 864e5).toISOString(), run_kind: i === 4 ? 'full' : 'weekly', prompts: 9, samples: 45, engines_json: '{}' }))));
    for (const n of ['Load AI Daily', 'Load Cache (AI)', 'Load Query History', 'Load AI Run Answers', 'Load Link Prospects', 'Load Pages (AI)', 'Load AI Targets (AI)', 'Load AI Imports', 'Load SERP Cache (AI)']) mock(n, items([]));
    for (const n of ['Site Text Jobs', 'Read Site (AI)', 'Discovery Requests', 'Run Discovery', 'Prompt Jobs', 'Prompt Writer', 'Prompt Rows']) delete store[n];
    let plan = null; try { plan = (await run('AI Plan', [{ json: {} }]))[0].json; } catch (e) { check('AI Plan runs', false, e.message); }
    const F = (plan && plan.focus) || {};
    check('the plan carries the owner\'s pick first', J((F.chosen || []).slice(0, 1)) === J([OPENEDX]), J(F.chosen));
    check('the plan writes the picked topic\'s 2 questions', (F.write || []).some(w => w.topic_id === OPENEDX && w.count === 2), J((F.write || []).map(w => [w.topic_id, w.count])));
    check('and makes room inside the panel by retiring 2 automatic questions (never the brand question)', (F.retire || []).length === 2 && (F.retire || []).every(r => !/^q01$/.test(r.prompt_id)), J(F.retire));
    check('the To-do inputs no longer name the picked topic', !(F.not_measured || []).some(z => z.id === OPENEDX), J(F.not_measured));
  }

  {
    reset(); const SN = 'CR1201COV3 Site Admin stores the owner\'s pick; "Track my site" carries it'; begin(SN); const check = mkCheck(SN);
    const base = { action: 'monitors', site_id: 'site_x', domain: 'x.com', updated_at: NOW };
    const bad = await H.expectError('Admin Action', { body: { ...base, monitors: { ai_focus_pick: '{"pick":["not a topic"]}' } } }, /ai_focus_pick must be/);
    check('Admin Action refuses a pick that is not topic ids', !!(bad && bad.ok), J(bad && bad.error));
    const a = (await run('Admin Action', { body: { ...base, monitors: { ai_focus_pick: { pick: [' page:a ', 'page:a'], skip: ['ladder:l1', 'page:a'] } } } }))[0].json;
    check('Admin Action stores it as compact JSON, each id once, a picked id never skipped', a.monitors && a.monitors.ai_focus_pick === J({ pick: ['page:a'], skip: ['ladder:l1'] }), J(a.monitors));
    mock('Admin Action', [{ json: { ...base, monitors: { ai_focus_pick: J({ pick: ['page:a'], skip: [] }) } } }]);
    mock('Load Monitors (Admin)', items([{ site_id: 'site_x', domain: 'x.com', ai_prompts_max: 10 }]));
    const m1 = (await run('Monitor Row (Admin)', [{ json: {} }]))[0].json;
    check('Monitor Row (Admin) stores the pick', m1.ai_focus_pick === J({ pick: ['page:a'], skip: [] }), J(m1.ai_focus_pick));
    mock('Admin Action', [{ json: { ...base, monitors: { ai_prompts_max: 12 } } }]);
    mock('Load Monitors (Admin)', items([{ site_id: 'site_x', domain: 'x.com', ai_prompts_max: 10, ai_focus_pick: J({ pick: ['page:a'], skip: [] }) }]));
    const m2 = (await run('Monitor Row (Admin)', [{ json: {} }]))[0].json;
    check('another monitors change keeps the pick', m2.ai_focus_pick === J({ pick: ['page:a'], skip: [] }) && m2.ai_prompts_max === 12, J(m2));
    mock('Admin Action', [{ json: { ...base, monitors: { ai_focus_pick: '' } } }]);
    const m3 = (await run('Monitor Row (Admin)', [{ json: {} }]))[0].json;
    check('an empty pick clears it (the automatic order again)', m3.ai_focus_pick === '', J(m3.ai_focus_pick));
    mock('Normalize Input', [{ json: { domain: 'x.com', competitors: [], monitor_input: {} } }]);
    mock('Load Monitors (Track)', items([{ site_id: 'site_x-com', domain: 'x.com', ai_prompts_max: 10, ai_focus_pick: J({ pick: ['page:a'], skip: [] }) }]));
    const t1 = (await run('Monitor Row (Track)', [{ json: {} }]))[0].json;
    check('"Track my site" carries the pick as stored (the upsert would otherwise empty it)', t1.ai_focus_pick === J({ pick: ['page:a'], skip: [] }), J(t1.ai_focus_pick));
    const TC = JSON.parse(fs.readFileSync(path.join(__dirname, 'table_cols.json'), 'utf8'));
    check('ai_focus_pick is a seo_monitors column (sync_tables.py adds it on deploy)', (TC.MONITORS || TC.seo_monitors || []).includes('ai_focus_pick'), J(Object.keys(TC).slice(0, 8)));
  }
};
