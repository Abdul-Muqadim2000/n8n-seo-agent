// R3P6-1..R3P6-5 (backlinks upgrade round 3, 2026-12-11, package P6: link assets, items 6 and 8).
//   R3P6-1  LA.datasets: about five datasets from the site's own stored AI answers and Search Console rows, each with its sample size and
//           method; competitors anonymised (Provider A..E); Wilson ranges; a thin month is skipped with a plain reason (no figures at all)
//   R3P6-2  LA.fill / LA.reportGate: the writer types [[F3]], never a number; a stray number, an unknown figure, a named competitor, a
//           pitch line with two numbers, no pitch line: the draft is held for a person (needs_edit) with plain reasons
//   R3P6-3  Assets Plan: due once a month per site (a stored row is final, force redoes a draft / skip only), keyword research read through
//           KI.readable (mode not 'on' -> research_off), the tool search by monthly searches x fit with tool intent, at most 3 paid reads
//           with a cost cap, pitch prospects without competitors / refused rows; free_only writes nothing
//   R3P6-4  Assets Rows + Data Report Rows: real numbers filled in, a rate typed into the tool's code holds the plan, a failed writer is
//           "failed" with a plain reason, the row carries exactly the table's columns minus the app-owned ones (approval, publish, CMS)
//   R3P6-5  wiring: Link Assets has no schedule of its own, the Link Builder starts it without waiting, LB Writer Input quotes only an
//           approved and published asset (contract 10), the ledger mode, the manifest, the prompts
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, reset, begin, guard } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  const CODE = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const ROOT = path.join(__dirname, '..');
  const pj = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
  // the LA kit exactly as the build inlines it into Assets Rows (null on a build without it: the "fails on today's code" run)
  const kit = () => { const src = fs.readFileSync(path.join(CODE, 'Assets_Rows.js'), 'utf8'); const a = src.indexOf('const LA = (() => {'); const b = src.indexOf('// R3-P6 (items 6 and 8): the month');
    return new Function(src.slice(a, b) + '; return LA;')(); };
  const wf = (f) => { const w = JSON.parse(fs.readFileSync(path.join(ROOT, 'workflows', f), 'utf8')); return Array.isArray(w) ? w[0] : w; };

  const SID = 'site_techand-ai', DOM = 'techand.ai';
  const now = Date.now(); const ago = (d) => new Date(now - d * 864e5).toISOString();
  const THEMES = ['dynamics 365 crm', 'erp migration', 'e invoicing', 'managed support'];
  const prompts = THEMES.flatMap((t, i) => [0, 1].map(k => ({ site_id: SID, domain: DOM, prompt_id: 'pq_' + i + '_' + k, cluster: t, kind: 'buyer', status: 'active' })));
  // 60 answers: ChatGPT 20 (8 name us), Perplexity 20 (4), Gemini 20 (2); rivals rival-one.ae / rival-two.com / rival-three.ae named often
  const answers = (n = 60, o = {}) => Array.from({ length: n }, (_, i) => { const eng = ['chatgpt', 'perplexity', 'gemini'][i % 3]; const j = Math.floor(i / 3);
    const named = (eng === 'chatgpt' && j < 8) || (eng === 'perplexity' && j < 4) || (eng === 'gemini' && j < 2);
    const ents = [{ id: 'rival-one.ae', name: 'Rival One', role: 'competitor', named: true }, ...(i % 2 ? [{ id: 'rival-two.com', name: 'Rival Two', role: 'competitor', named: true }] : []), ...(i % 5 === 0 ? [{ id: 'rival-three.ae', name: 'Rival Three', role: 'competitor', named: true }] : []),
      ...(named ? [{ id: DOM, name: 'Tech&', role: 'self', named: true }] : [])];
    return { site_id: SID, domain: DOM, engine: eng, prompt_id: prompts[i % prompts.length].prompt_id, kind: 'buyer', checked_at: ago(2 + (i % 20)), named, mentioned: named, answered: true, error: '', entities_json: J(ents), ...o }; });
  const queries = () => { const out = []; for (let w = 0; w < 6; w++) { const pe = ago(7 * (5 - w)).slice(0, 10);
    ['dynamics 365 cost uae', 'how to migrate nav to business central', 'best dynamics partner dubai', 'dynamics 365 crm in dubai', 'e invoicing uae', 'erp uae', 'crm uae', 'what is business central', 'dynamics 365 pricing', 'top erp vendors', 'tech and', 'peppol uae']
      .forEach((q, k) => out.push({ site_id: SID, domain: DOM, query: q, period_end: pe, impressions: 20 + k * 3 + w * 4, clicks: k % 3 })); } return out; };
  const top10 = J([{ url: 'https://www.techand.ai/dynamics-365-pricing', pos: 1 }, { url: 'https://rival-one.ae/blog/dynamics-cost', pos: 2 }, { url: 'https://www.microsoft.com/en-us/dynamics-365/pricing', pos: 3 },
    { url: 'https://example-erp-guide.com/dynamics-365-cost-calculator', pos: 4 }, { url: 'https://partners-review.com/d365-implementation', pos: 5 }, { url: 'https://another-guide.net/erp-budget-estimator', pos: 6 }]);
  const kwRows = () => [
    { site_id: SID, domain: DOM, keyword: 'dynamics 365 implementation cost', gate: 'pass', verdict: 'recommended', volume: 320, fit: 0.8, top10_json: top10, service: 'Dynamics 365 ERP' },
    { site_id: SID, domain: DOM, keyword: 'erp pricing calculator', gate: 'pass', verdict: 'recommended', volume: 500, fit: 0.2, top10_json: '[]' },
    { site_id: SID, domain: DOM, keyword: 'dynamics 365 crm', gate: 'pass', verdict: 'recommended', volume: 2000, fit: 0.9, top10_json: '[]' },
    { site_id: SID, domain: DOM, keyword: 'crm cost', gate: 'fail', verdict: 'gated', volume: 5000, fit: 0.9, top10_json: '[]' },
    { site_id: SID, domain: DOM, keyword: 'erp cost', gate: 'pass', verdict: 'recommended', volume: 3000, fit: 0.3, low_confidence: true, top10_json: '[]' } ];
  const outreachRows = () => [
    { site_id: SID, domain: DOM, prospect_domain: 'itp.net', type: 'press', status: 'ready', score: 70, page_url: 'https://www.itp.net/tech', page_title: 'Tech news' },
    { site_id: SID, domain: DOM, prospect_domain: 'gulfbusiness.com', type: 'resource', status: 'ready', score: 60, page_url: 'https://gulfbusiness.com/resources', page_title: 'Resources for SMEs' },
    { site_id: SID, domain: DOM, prospect_domain: 'rival-one.ae', type: 'list', status: 'ready', score: 90, page_url: 'https://rival-one.ae/partners', page_title: 'Partners' },
    { site_id: SID, domain: DOM, prospect_domain: 'zawya.com', type: 'press', status: 'replied', score: 80, page_url: 'https://www.zawya.com/x', page_title: 'x' },
    { site_id: SID, domain: DOM, prospect_domain: 'broken-site.com', type: 'broken', status: 'ready', score: 85, page_url: 'https://broken-site.com/x', page_title: 'x' } ];
  const prospectRows = () => [{ site_id: SID, domain: DOM, prospect_domain: 'arabianbusiness.com', type: 'mention', status: 'new', score: 50, source_url: 'https://www.arabianbusiness.com/m', page_title: 'Mention' }];
  const setup = (o = {}) => {
    mock('Manual Run', [{ json: { domain: DOM, ...(o.trigger || {}) } }]);
    mock('Load Sites', [{ json: { site_id: SID, domain: DOM, country: 'United Arab Emirates', status: 'active', business_name: 'Tech&' } }]);
    mock('Load Ladders', items([]));
    mock('Load Monitors', [{ json: { site_id: SID, domain: DOM, ki_mode: o.ki_mode == null ? 'on' : o.ki_mode, competitors: ['rival-one.ae', 'rival-two.com'], link_builder: true } }]);
    mock('Load Profiles', [{ json: { site_id: SID, domain: DOM, business_name: 'Tech&', business_type: 'Microsoft Dynamics 365 partner', city: 'Dubai' } }]);
    mock('Load KI Competitors (Mon)', items([])); mock('Load KI Kill (LA)', items(o.kill ? [{ key: 'ki:kill', value: 'on' }] : []));
    mock('Load AI Answers (LA)', items(o.answers || answers())); mock('Load AI Prompts (LA)', items(prompts)); mock('Load Query History (LA)', items(o.queries || queries()));
    mock('Load KI Keywords (LA)', items(o.kw || kwRows())); mock('Load Link Outreach (LA)', items(outreachRows())); mock('Load Link Prospects (LA)', items(prospectRows()));
    mock('Load Data Reports', items(o.stored || []));
  };
  const PAGE = '## What buyers hear from AI assistants\n\nWe read the answers AI assistants gave to buyer questions about business software in the region. In all, [[F2]] answers were read, and [[F1]] of them named our business.\n\n'
    + 'ChatGPT named us in [[F3]] of its answers. The other assistants named us less often.\n\n## Who gets named\n\nMost answers named another provider. The most named provider took a larger share of the names than any other.\n\n'
    + '## What this means for buyers\n\nBuyers who ask an assistant for a partner often get a short list. Being on that list depends on being described clearly on trusted sites.\n';
  const writerOut = (o = {}) => ({ output: J({ title: 'How AI assistants answer business software questions', page_markdown: PAGE, press_summary: 'A new reading of AI answers to buyer questions found that [[F1]] of answers named the business.',
    pitch_angles: [{ figure: 'F1', hook: 'Only [[F1]] of AI answers named a local partner.' }, { figure: 'F2', hook: 'We read [[F2]] answers and [[F1]] named us.' }], ...o }) });
  const CODE_OK = '<!DOCTYPE html>\n<html><head><title>Cost estimator</title></head><body><h1>Dynamics 365 cost estimator</h1>\n<p>Rate: [your hourly rate in AED]</p><input id="h" value="10">\n'
    + '<script>\n// the rate comes from your own price list\nconst RATE = "[your hourly rate in AED]";\nfunction total() { const h = Number(document.getElementById("h").value) || 0; return h * (Number(RATE) || 0) / 1; }\n</script>\n</body></html>';
  const toolOut = (o = {}) => ({ output: J({ tool_name: 'Dynamics 365 implementation cost estimator', h1: 'Estimate your Dynamics 365 implementation cost', intro: 'Answer a few questions to get a rough cost range for your own project.',
    outline: ['What the estimate covers', 'Your inputs', 'How the range is worked out', 'Next steps'], inputs: [{ name: 'Hours', help: 'Your estimate of the hours' }], assumptions: [{ name: 'Hourly rate', bracket: '[your hourly rate in AED]' }], code_html: CODE_OK, ...o }) });
  const dfsAns = (items0, code = 20000) => ({ json: { tasks: [{ status_code: code, result: code === 20000 ? [{ items: items0 }] : [] }], __dfs_cost_usd: code === 20000 ? 0.0206 : 0 } });

  await guard('R3P6-1 datasets', async () => {
    reset(); const SN = 'R3P6-1 (item 6) the data report\'s datasets come from the site\'s own stored data, with sample sizes and methods; rivals anonymised; a thin month is skipped'; begin(SN); const check = mkCheck(SN);
    const LA = kit();
    check('the LA kit is inlined into Assets Rows', !!LA && typeof LA.datasets === 'function', 'no LA');
    const D = LA.datasets({ answers: answers(), prompts, queries: queries(), now: new Date(now), days: 30 });
    check('five datasets, all with enough data, no skip', D.datasets.length === 5 && D.usable.length === 5 && D.skip === null, J([D.usable, D.skip]));
    const e = D.datasets.find(d => d.id === 'named_by_engine');
    check('named by engine: ChatGPT 8 of 20 = 40%, Perplexity 4 of 20, Gemini 2 of 20; total 14 of 60', e.rows[0].label === 'ChatGPT' && e.rows[0].k === 8 && e.rows[0].n === 20 && e.rows[0].value === 40 && e.total.k === 14 && e.total.n === 60, J(e.rows.map(r => [r.label, r.k, r.n, r.value])));
    check('every rate has a 95% Wilson range around it (40% of 20: about 22 to 61)', e.rows[0].lo > 20 && e.rows[0].lo < 23 && e.rows[0].hi > 60 && e.rows[0].hi < 62, J([e.rows[0].lo, e.rows[0].hi]));
    const s = D.datasets.find(d => d.id === 'share_of_names');
    const labels = s.rows.map(r => r.label);
    check('who gets named: "You" + Provider A, B, C; no rival domain or name anywhere in the datasets', labels[0] === 'You' && labels.includes('Provider A') && labels.includes('Provider C') && !/rival/i.test(J(D.datasets)), J(labels));
    check('shares of names add up to 100% (one decimal each)', Math.abs(s.rows.reduce((a, r) => a + r.value, 0) - 100) < 0.5, J(s.rows.map(r => r.value)));
    check('every dataset says its sample size and method in plain words', D.datasets.every(d => d.n_label && d.method && d.method.length > 40 && !/—|“|”|\.\.\./.test(d.method)), J(D.datasets.map(d => d.n_label)));
    check('figures F1.. carry the value, what it says and the sample size; F1 = 23% of 60 answers', D.figures[0].id === 'F1' && D.figures[0].value === '23%' && D.figures[0].n === 60 && D.figures[1].value === '60', J(D.figures.slice(0, 3)));
    check('search trend: 6 weekly readings, latest point and change are figures', D.figures.some(f => f.dataset === 'search_trend' && /^\+\d/.test(f.value)), J(D.figures.filter(f => f.dataset === 'search_trend')));
    const T = LA.datasets({ answers: answers(12), prompts, queries: queries(), now: new Date(now), days: 30 });
    check('12 answers: the month is skipped (too_thin), no figures, the reason says the minimum', T.skip && T.skip.code === 'too_thin' && T.figures.length === 0 && /at least 30/.test(T.skip.text), J(T.skip));
    const Z = LA.datasets({ answers: [], prompts, queries: queries(), now: new Date(now) });
    check('no answers at all: no_ai_answers', Z.skip && Z.skip.code === 'no_ai_answers', J(Z.skip));
    const O = LA.datasets({ answers: answers(60, { checked_at: ago(45) }), prompts, queries: queries(), now: new Date(now), days: 30 });
    check('answers older than the 30-day window are not counted', O.skip && O.skip.code === 'no_ai_answers', J(O.skip));
    const B = LA.datasets({ answers: answers().map((a, i) => i < 20 ? { ...a, kind: 'brand' } : a), prompts, queries: queries(), now: new Date(now) });
    check('the brand question is left out of every rate', B.datasets[0].total.n === 40, B.datasets[0].total.n);
  });

  await guard('R3P6-2 gate', async () => {
    reset(); const SN = 'R3P6-2 (item 6) the writer never types a number: tokens are filled from the figures; any other number, a named rival or a two-number pitch holds the draft'; begin(SN); const check = mkCheck(SN);
    const LA = kit(); const D = LA.datasets({ answers: answers(), prompts, queries: queries(), now: new Date(now) }); const F = D.figures;
    const f = LA.fill('In [[F2]] answers, [[F1]] named us. In 2026 too.\n1. A list item', F);
    check('fill: [[F2]] -> 60, [[F1]] -> 23%; a year and a list marker are not stray numbers', f.text.startsWith('In 60 answers, 23% named us.') && f.stray.length === 0 && f.unknown.length === 0, J(f));
    check('fill: a typed number is stray, an unknown token is unknown', J(LA.fill('About 45% of [[F99]]', F).stray) === '["45%"]' && LA.fill('[[F99]]', F).unknown[0] === 'F99', '');
    const ok = LA.reportGate(pj(writerOut().output), F, { competitors: ['rival-one.ae'] });
    check('a clean draft passes: status draft, numbers filled in, one pitch kept (the two-number one dropped)', ok.status === 'draft' && /60 answers were read, and 23% of them/.test(ok.page_md) && ok.pitches.length === 1 && ok.pitches[0].figure === 'F1' && ok.pitches[0].value === '23%', J([ok.status, ok.reasons, ok.pitches]));
    const st = LA.reportGate(pj(writerOut({ press_summary: 'Around 70% of buyers ask AI first, and [[F1]] of answers named us.' }).output), F, {});
    check('a number the writer typed (70%) holds it: needs_edit, stray_number, the number quoted', st.status === 'needs_edit' && st.reasons.some(r => r.code === 'stray_number' && /70%/.test(r.text)), J(st.reasons));
    const cn = LA.reportGate(pj(writerOut({ page_markdown: PAGE + '\nRival-One was named most often.\n' }).output), F, { competitors: ['rival-one.ae'] });
    check('a named competitor holds it (competitor_named)', cn.status === 'needs_edit' && cn.reasons.some(r => r.code === 'competitor_named'), J(cn.reasons));
    const np = LA.reportGate(pj(writerOut({ pitch_angles: [{ figure: 'F2', hook: '[[F1]] and [[F2]]' }] }).output), F, {});
    check('no pitch quoting exactly one number: needs_edit no_pitch', np.status === 'needs_edit' && np.reasons.some(r => r.code === 'no_pitch'), J(np.reasons));
    const sh = LA.reportGate(pj(writerOut({ page_markdown: 'Short.' }).output), F, {});
    check('a page draft under 400 characters is held (too_short)', sh.reasons.some(r => r.code === 'too_short'), J(sh.reasons));
    const CL = { check: (t) => ({ flags: /award-winning/.test(t) ? [{ sentence: 'We are an award-winning partner.' }] : [] }) };
    const cl = LA.reportGate(pj(writerOut({ page_markdown: PAGE + '\nWe are an award-winning partner.\n' }).output), F, { CL, facts: 'Tech&' });
    check('a claim about the business with no fact on file is held through the claims gate', cl.status === 'needs_edit' && cl.reasons.some(r => r.code === 'claim'), J(cl.reasons));
    // LAG-1 (first live run, techand 2026-12-17): the period's own dates, a number in the site's own facts ("Dynamics 365") and a count in
    // our figures' wording are not the writer's numbers; a rival whose domain label is a word the site uses for itself is named only as its domain
    const ctxL = { facts: 'Tech& Software company (Microsoft Dynamics 365 partner) UAE', brand: 'Tech&', own_domain: 'techand.ai', competitors: ['dynamics.ae'], period: { from: '2026-11-17', to: '2026-12-17' } };
    const n60 = String((F.find(x => /answers/.test(x.says) && /\d/.test(x.says)) || {}).says || '').match(/\d+/)[0];
    const live = LA.reportGate(pj(writerOut({ page_markdown: PAGE + '\nWe read answers between 2026-11-17 and 2026-12-17. Tech& is a Microsoft Dynamics 365 partner (' + n60 + ' answers).\n' }).output), F, ctxL);
    check('LAG-1: period dates, "Dynamics 365" (own facts) and a count from the figures pass; "Dynamics" is not the rival dynamics.ae', live.status === 'draft' && !live.reasons.length, J(live.reasons));
    const dom = LA.reportGate(pj(writerOut({ page_markdown: PAGE + '\nDynamics.ae was named most often.\n' }).output), F, ctxL);
    check('LAG-1: the same rival written as its domain is still held (competitor_named dynamics.ae)', dom.reasons.some(r => r.code === 'competitor_named' && /dynamics\.ae/.test(r.text)), J(dom.reasons));
    const dsL = [{ id: 'search_trend', title: 'Search', n_label: '110 searches, 6988 impressions', method: 'Impressions in the 28 days to 2026-12-14.' }];
    const given = LA.reportGate(pj(writerOut({ page_markdown: PAGE + '\nSearch Console reported 110 searches and 6988 impressions in the 28 days to 2026-12-14.\n' }).output), F, { ...ctxL, datasets: dsL });
    check('LAG-1: a sample label and a method date the writer job gave (110 searches, 6988 impressions, 2026-12-14) are not stray', given.status === 'draft', J(given.reasons));
    const odd = LA.reportGate(pj(writerOut({ page_markdown: PAGE + '\nWe read answers between 2026-10-01 and 2026-12-17; about 70% of buyers ask AI.\n' }).output), F, ctxL);
    check('LAG-1: a date outside the period and an invented 70% are still stray numbers', odd.status === 'needs_edit' && odd.reasons.some(r => r.code === 'stray_number' && /-10-01/.test(r.text) && /70%/.test(r.text)), J(odd.reasons));
  });

  await guard('R3P6-3 plan', async () => {
    reset(); const SN = 'R3P6-3 (items 6 and 8) Assets Plan: once a month, keyword research read through KI.readable, the tool search by searches x fit, at most 3 capped paid reads, no rival prospects'; begin(SN); const check = mkCheck(SN);
    setup();
    const P = (await run('Assets Plan', [{ json: {} }]))[0].json;
    check('one job for techand.ai this month with a report and a tool plan', P.site_id === SID && !!P.report && !!P.tool && /^\d{4}-\d{2}$/.test(P.month), J(Object.keys(P)));
    check('report: 5 usable datasets, figures, writer job with ids and no values', P.report.usable.length === 5 && P.report.figures.length > 5 && P.report.writer.figures.every(f => f.id && f.says && f.value === undefined), J(P.report.usable));
    const pd = P.report.prospects.map(x => x.domain);
    check('pitch prospects: press / resource / mention sites; never a declared rival, a replied row or a broken-link row', pd.includes('itp.net') && pd.includes('gulfbusiness.com') && pd.includes('arabianbusiness.com') && !pd.includes('rival-one.ae') && !pd.includes('zawya.com') && !pd.includes('broken-site.com'), J(pd));
    check('tool search: "dynamics 365 implementation cost" (320 x 0.8 = 256) beats "erp pricing calculator" (500 x 0.2); a gated row, a low-confidence low-fit row and a search with no tool intent are never picked',
      P.tool.pick && P.tool.pick.keyword === 'dynamics 365 implementation cost' && P.tool.pick.score === 256 && P.tool.others.map(o => o.keyword).join() === 'erp pricing calculator', J([P.tool.pick, P.tool.others]));
    const pages = P.tool.pages.map(x => x.url);
    check('ranking pages read: a calculator / estimator page first, then a cost or price page; at most 3; never our own page', pages.length === 3 && pages[0].includes('calculator') && pages[1].includes('estimator') && !pages.some(u => /techand/.test(u)), J(pages));
    check('one capped DataForSEO request per page (dofollow, one per site, 20 rows); cap = 3 x $0.0206', P.tool.requests.length === 3 && P.tool.requests.every(r => r.body[0].limit === 20 && r.body[0].mode === 'one_per_domain') && P.tool.cost_cap_usd === 0.0618, J([P.tool.requests.length, P.tool.cost_cap_usd]));
    const R = await run('Tool Link Requests');
    check('Tool Link Requests sends at most 3 requests', R.length === 3 && R.every(r => r.json.endpoint.includes('/backlinks/backlinks/live')), R.length);
    // KI mode not on: keyword research is not read (fails closed)
    reset(); setup({ ki_mode: 'trial' });
    const P2 = (await run('Assets Plan', [{ json: {} }]))[0].json;
    check('keyword research in trial: no tool search, skip research_off, no paid request', P2.tool && !P2.tool.pick && P2.tool.skip.code === 'research_off' && P2.tool.requests.length === 0, J(P2.tool && P2.tool.skip));
    reset(); setup({ kill: true });
    const P3 = (await run('Assets Plan', [{ json: {} }]))[0].json;
    check('the KI kill switch: no tool search either', P3.tool && !P3.tool.pick && P3.tool.skip.code === 'research_off', J(P3.tool && P3.tool.skip));
    // due once a month
    const m = P.month; const row = (kind, status, o = {}) => ({ key: SID + ':' + kind + ':' + m, site_id: SID, domain: DOM, kind, month: m, status, ...o });
    reset(); setup({ stored: [row('data_report', 'approved'), row('tool_plan', 'draft')] });
    const P4 = (await run('Assets Plan', [{ json: {} }]))[0].json;
    check('this month already written: nothing to do, with the reason', P4.nothing_to_do === true && /already approved/.test(P4.why) && /already draft/.test(P4.why), J(P4));
    reset(); setup({ stored: [row('data_report', 'approved'), row('tool_plan', 'draft')], trigger: { force: true } });
    const P5 = (await run('Assets Plan', [{ json: {} }]))[0].json;
    check('force redoes the draft tool plan, never the approved report', !P5.report && !!P5.tool && P5.tool.pick, J([!!P5.report, !!P5.tool]));
    reset(); setup({ stored: [{ key: SID + ':tool_plan:2026-01', site_id: SID, kind: 'tool_plan', month: '2026-01', status: 'approved' }] });
    const P6 = (await run('Assets Plan', [{ json: {} }]))[0].json;
    check('an open tool plan of an earlier month: no new one (one tool, never a series); the report still runs', !!P6.report && !P6.tool, J([!!P6.report, !!P6.tool]));
    reset(); setup({ trigger: { free_only: true } });
    const P7 = (await run('Assets Plan', [{ json: {} }]))[0].json;
    check('a free-only run writes no link assets', P7.nothing_to_do === true && /free-only/.test(P7.why), J(P7));
    reset(); setup({ answers: answers(10) });
    const P8 = (await run('Assets Plan', [{ json: {} }]))[0].json;
    check('a thin month: report skipped with its reason, no writer job, no prospects', P8.report.skip && P8.report.skip.code === 'too_thin' && !P8.report.writer && P8.report.prospects.length === 0, J(P8.report.skip));
    const W = await run('Report Writer Input');
    check('a skipped month writes nothing (no Claude call)', W.length === 1 && W[0].json.skip === true, J(W[0].json));
  });

  await guard('R3P6-4 rows', async () => {
    reset(); const SN = 'R3P6-4 (items 6 and 8) Assets Rows: numbers filled in, rates in the code hold the tool plan, a failed writer says so, the rows carry exactly the table columns'; begin(SN); const check = mkCheck(SN);
    setup();
    const P = (await run('Assets Plan', [{ json: {} }]))[0].json;
    await run('Tool Link Requests');
    mock('Run Tool Links DFS Answers', [dfsAns([{ domain_from: 'smeadvisor.ae', url_from: 'https://smeadvisor.ae/tools', page_from_title: 'Useful tools', domain_from_rank: 300, backlink_spam_score: 2 },
      { domain_from: 'cheap-seo-links.com', url_from: 'https://cheap-seo-links.com/x', domain_from_rank: 400, backlink_spam_score: 5 }, { domain_from: 'spammy.biz', url_from: 'https://spammy.biz/x', domain_from_rank: 500, backlink_spam_score: 60 },
      { domain_from: 'rival-two.com', url_from: 'https://rival-two.com/x', domain_from_rank: 600, backlink_spam_score: 0 }]), dfsAns([], 40501), dfsAns([{ domain_from: 'erpnews.me', url_from: 'https://erpnews.me/calc', domain_from_rank: 200, backlink_spam_score: 0 }])]);
    const WI = await run('Report Writer Input');
    check('Report Writer Input: figures_text lists [[F1]] = what it says, no values', /\[\[F1\]\] = share of all 60 answers that named you/.test(WI[0].json.figures_text) && !/23%/.test(WI[0].json.figures_text.split('\n')[0]), WI[0].json.figures_text.split('\n')[0]);
    mock('Data Report Writer', [writerOut()]);
    await run('Tool Writer Input'); mock('Tool Plan Writer', [toolOut()]);
    const A = (await run('Assets Rows', [{ json: {} }]))[0].json;
    const rep = A.report_rows.find(r => r.kind === 'data_report'), tool = A.report_rows.find(r => r.kind === 'tool_plan');
    check('data report row: draft, numbers filled in, key site:kind:month', rep.status === 'draft' && rep.key === SID + ':data_report:' + P.month && /60 answers were read/.test(rep.page_md) && !/\[\[F/.test(rep.page_md), J([rep.status, rep.reason_text]));
    const ps = pj(rep.pitches_json, []);
    check('each pitch quotes one number and names the sites it goes to', ps.length === 1 && ps[0].value === '23%' && ps[0].for.includes('itp.net'), J(ps));
    check('method box and datasets stored for the app\'s charts', /Method\. Data from/.test(rep.method_text) && pj(rep.datasets_json, []).length === 5 && /Other providers are not named/.test(rep.method_text), rep.method_text.slice(0, 100));
    const tj = pj(tool.tool_json, {});
    check('tool plan row: draft, the search, monthly searches, outline, code, the [bracketed] assumption', tool.status === 'draft' && tj.keyword === 'dynamics 365 implementation cost' && tj.volume === 320 && tj.outline.length === 4 && /\[your hourly rate in AED\]/.test(tj.code_html), J([tool.status, tool.reason_text]));
    const ld = tj.linkers.map(l => l.domain);
    check('pages likely to link: real linkers by rank, plus known resource pages; spam score > 30, link sellers and rivals left out', ld[0] === 'smeadvisor.ae' && ld.includes('erpnews.me') && ld.includes('gulfbusiness.com') && !ld.some(d => /spammy|cheap-seo|rival-two/.test(d)), J(ld));
    check('cost recorded: 3 requests, cap $0.0618, spent $0.0412 (the refused read cost nothing); the unread page is said', tj.cost.dfs_requests === 3 && tj.cost.dfs_usd_cap === 0.0618 && tj.cost.dfs_usd === 0.0412 && /could not be read/.test(tj.links_note), J([tj.cost, tj.links_note]));
    // a typed rate holds the plan
    mock('Tool Plan Writer', [toolOut({ code_html: CODE_OK.replace('/ 1;', '* 350;') })]);
    const A2 = (await run('Assets Rows', [{ json: {} }]))[0].json; const t2 = A2.report_rows.find(r => r.kind === 'tool_plan');
    check('a number like a rate in the code (350) holds the plan: needs_edit rate_in_code', t2.status === 'needs_edit' && t2.reason_code === 'rate_in_code' && /350/.test(t2.reason_text), J([t2.status, t2.reason_text]));
    mock('Tool Plan Writer', [toolOut({ intro: 'Most projects cost AED 50,000 or more.' })]);
    const A3 = (await run('Assets Rows', [{ json: {} }]))[0].json;
    const t3 = A3.report_rows.find(r => r.kind === 'tool_plan');
    check('a price written in the plan holds it (price_named)', t3.status === 'needs_edit' && /A price is written/.test(t3.reason_text), t3.reason_text);
    mock('Tool Plan Writer', [toolOut({ code_html: CODE_OK.replace('<script>', '<script src="https://cdn.example.com/x.js"></script><script>') })]);
    const A4 = (await run('Assets Rows', [{ json: {} }]))[0].json;
    check('code that loads from another site holds it (external)', /another site/.test(A4.report_rows.find(r => r.kind === 'tool_plan').reason_text), A4.report_rows.find(r => r.kind === 'tool_plan').reason_text);
    // writer failed
    mock('Data Report Writer', [{ json: { output: 'not json' } }]); mock('Tool Plan Writer', [toolOut()]);
    const A5 = (await run('Assets Rows', [{ json: {} }]))[0].json; const r5 = A5.report_rows.find(r => r.kind === 'data_report');
    check('a writer that returned nothing usable: failed, with a plain reason, never an empty draft', r5.status === 'failed' && r5.reason_code === 'writer_failed' && /tried again/.test(r5.reason_text), J([r5.status, r5.reason_text]));
    // the table's exact columns, never the app-owned ones
    mock('Data Report Writer', [writerOut()]);
    await run('Assets Rows', [{ json: {} }]);
    const DR = await run('Data Report Rows');
    const cols = Object.keys(DR[0].json);
    check('Data Report Rows: exactly 21 columns (25 minus approved_at, approved_by, published_url, cms_json)', cols.length === 21 && !cols.some(c => /^(approved_at|approved_by|published_url|cms_json)$/.test(c)) && cols.includes('gate_json') && cols.includes('tool_json'), J(cols));
    // client words: no em dash, curly quotes or "..."
    const txt = J(A.report_rows.map(r => [r.reason_text, r.method_text]));
    check('client text has no em dash, curly quote or "..."', !/—|“|”|’|\.\.\./.test(txt), txt.slice(0, 200));
  });

  await guard('R3P6-5 wiring', async () => {
    reset(); const SN = 'R3P6-5 (contracts 9 / 10) Link Assets is started by the Link Builder without waiting, quotes only approved published assets, keeps its spend on the ledger'; begin(SN); const check = mkCheck(SN);
    const LAW = wf('SEO_Agent_Link_Assets.json'); const LBW = wf('SEO_Agent_Link_Builder.json');
    check('Link Assets has no schedule trigger of its own (it follows the Link Builder\'s run, which the dispatcher already guards)', !LAW.nodes.some(n => /scheduleTrigger|cron/i.test(n.type)), LAW.nodes.filter(n => /Trigger/.test(n.type)).map(n => n.type).join());
    const st = LBW.nodes.find(n => n.name === 'Start Link Assets');
    check('the Link Builder starts it once per site, without waiting (waitForSubWorkflow false)', st && st.parameters.workflowId.value === 'SEOagentLinkAst1' && st.parameters.options.waitForSubWorkflow === false && st.parameters.mode === 'each', J(st && st.parameters));
    check('LB loads seo_data_reports in front of its AIR kill read', J((LBW.connections['Load Data Reports (LB)'] || {}).main) .includes('Load AIR Kill (LB)'), J(LBW.connections['Load Data Reports (LB)']));
    const led = LAW.nodes.find(n => n.name === 'Run Ledger Row (LA)');
    check('the run ledger books mode link_assets (estimate from ladder_common.LEDGER_EST)', led && /link_assets/.test(led.parameters.jsCode), led ? '' : 'no ledger node');
    check('the only paid HTTP call is the capped tool links read', LAW.nodes.filter(n => /httpRequest/.test(n.type) && /dataforseo\.com\/v3\/(?!appendix)/.test(J(n.parameters))).map(n => n.name).every(n => /Tool Links DFS/.test(n)), LAW.nodes.filter(n => /httpRequest/.test(n.type)).map(n => n.name).join());
    const claude = LAW.nodes.filter(n => /lmChatAnthropic/.test(n.type));
    check('two Claude models (report writer, tool writer), each Sonnet', claude.length === 2 && claude.every(n => /sonnet/i.test(J(n.parameters))), claude.map(n => n.name + ':' + J(n.parameters.model)).join(' | '));
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'deploy_manifest.json'), 'utf8'));
    check('deploy manifest carries the new workflow and publishes it', J(man).includes('SEO_Agent_Link_Assets.json') && J(man).includes('SEOagentLinkAst1'), '');
    const pr = fs.readFileSync(path.join(ROOT, 'v5', 'prompts', 'data_report.txt'), 'utf8');
    check('the report prompt asks for [[F1]] tokens and forbids typed numbers and rival names', /\[\[F1\]\]/.test(pr) && /never type a digit/i.test(pr) && /never name/i.test(pr), pr.slice(0, 120));
    const lo = fs.readFileSync(path.join(ROOT, 'v5', 'prompts', 'link_outreach.txt'), 'utf8');
    check('the outreach writer has a data_report and a tool angle', /- data_report:/.test(lo) && /- tool:/.test(lo), '');
    // LB Writer Input quotes an approved, published asset only (contract 10)
    const plan = { site_id: SID, domain: DOM, canonical_host: 'www.techand.ai', home: 'https://www.techand.ai/', brand: 'Tech&', brand_known: true, pages: [], profile: { business_type: 'Microsoft Dynamics 365 partner', author_name: 'Tech& Technical Team' }, country: 'United Arab Emirates' };
    const job = { prospect_domain: 'itp.net', type: 'data_report', checks_json: '{}', contacts_json: J([{ email: 'editor@itp.net', kind: 'editorial', own: true }]), target_url: 'https://www.techand.ai/ai-answers-report', anchor_hint: 'title', anchor_text: 'AI answers report' };
    const rep = { key: SID + ':data_report:2026-11', site_id: SID, kind: 'data_report', month: '2026-11', status: 'published', title: 'How AI assistants answer business software questions', published_url: 'https://www.techand.ai/ai-answers-report',
      pitches_json: J([{ figure: 'F1', value: '23%', says: 'share of all 60 answers that named you', hook: 'Only 23% of AI answers named a local partner.', for: ['itp.net'] }]) };
    mock('LB Plan', [{ json: plan }]); mock('LB Assemble', [{ json: { site_id: SID, domain: DOM, jobs: [job] } }]); mock('Load Data Reports (LB)', [{ json: rep }]);
    const W = (await run('LB Writer Input', [{ json: {} }]))[0].json;
    check('LB Writer Input: the data_report pitch carries the report\'s one number for this site, and the number joins the facts', W.jobs[0].asset && W.jobs[0].asset.figure === '23%' && W.jobs[0].asset.url === rep.published_url && /23%/.test(W.facts), J([W.jobs[0].asset, W.facts.slice(-160)]));
    mock('Load Data Reports (LB)', [{ json: { ...rep, status: 'draft' } }]);
    const W2 = (await run('LB Writer Input', [{ json: {} }]))[0].json;
    check('a draft report (not approved, not published) is never quoted', !W2.jobs[0].asset && !/23%/.test(W2.facts), J(W2.jobs[0].asset));
    mock('Load Data Reports (LB)', [{ json: { key: SID + ':tool_plan:2026-11', site_id: SID, kind: 'tool_plan', month: '2026-11', status: 'approved', published_url: 'https://www.techand.ai/cost-estimator', tool_json: J({ tool_name: 'Dynamics 365 cost estimator', keyword: 'dynamics 365 implementation cost' }) } }]);
    mock('LB Assemble', [{ json: { site_id: SID, domain: DOM, jobs: [{ ...job, type: 'tool', target_url: 'https://www.techand.ai/cost-estimator' }] } }]);
    const W3 = (await run('LB Writer Input', [{ json: {} }]))[0].json;
    check('a tool pitch names the published free tool', W3.jobs[0].asset && W3.jobs[0].asset.kind === 'tool' && /Dynamics 365 cost estimator/.test(W3.facts), J(W3.jobs[0].asset));
  });
};
