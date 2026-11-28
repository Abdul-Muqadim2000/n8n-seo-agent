// LR28A1-LR28A4 (launch readiness 2026-11-28, agent A: production data audit of the engine tables; build section 214). Synthetic rows in the
// shapes production holds on 2026-11-27 (.example domains, no client data):
//   A1  AI Growth took the HOME page as the page to refresh for "best crm service provider uae" and "ms 365 erp choose" (AI cites the home page
//       for almost every question), while the site has a page for each search. The cadence never rewrites the home page, so both questions sat
//       queued for a month, telling the client to refresh the home page for a CRM search (techand questions 16, 35).
//   A2  a written question kept page_url = the home page while its page is live elsewhere (devaicon questions 38, 39; techand 20).
//   A3  the page inventory held one address twice (a bare-host 404 row of 2026-10-22, never read again, and the current www row, 200): a reader
//       that took "any row says 404" called the live page gone (AI visibility "Your pages AI cites").
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const kits = (file, names) => { const src = fs.readFileSync(path.join(CD, file), 'utf8');
    const body = names.map(n => { const a = src.indexOf('const ' + n + ' = (() => {'); const b = src.indexOf('\n})();', a); if (a < 0 || b < 0) throw new Error(n + ' is not inlined in ' + file); return src.slice(a, b + 6); }).join('\n');
    return new Function(body + '\nreturn { ' + names.join(', ') + ' };')(); };
  const T = (fn) => { try { return fn(); } catch (e) { return { __error: String(e && e.message || e) }; } };
  const key = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');

  await guard('LR28A1 AI Growth never parks a question on the home page', async () => {
    reset(); const SN = 'LR28A1-A2 (prod techand 16 / 35, devaicon 38 / 39) AI Growth: the home page is never the page a question refreshes; a written question keeps the page it went live on'; begin(SN); const check = mkCheck(SN);
    const SID = 'site_erp-crm-example', DOM = 'erp-crm.example', D = 'https://www.erp-crm.example', HOME = D + '/';
    const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
    const SVC = ['CRM service provider', 'Dynamics 365 CRM implementation', 'Microsoft 365 ERP', 'Dynamics 365 ERP implementation'];
    const gap = (pid, prompt, topic, kind) => ({ prompt_id: pid, prompt, kind: kind || 'recommend', topic, competitors: ['rival-crm.example'], sources: [], volume: 40, stage: 'decision', cluster: topic, fanout: [], cited_urls: [], engines: { chatgpt: 'absent' } });
    const G = [gap('q16', 'Who are the best CRM service providers in the UAE for a growing real estate company?', 'crm service provider'),
      gap('q35', 'What should I look for when choosing an ERP built on Microsoft 365 in the UAE?', 'ms 365 erp', 'choose'),
      gap('q38', 'Which firms in Sharjah or Abu Dhabi build custom AI solutions for a logistics company?', 'custom ai solutions', 'recommend')];
    const KW = { q16: 'best crm service provider uae', q35: 'ms 365 erp choose', q38: 'custom ai solutions uae' };
    const P = Object.keys(KW).map(pid => ({ json: { site_id: SID, status: 'active', prompt_id: pid, prompt: G.find(g => g.prompt_id === pid).prompt, keyword: KW[pid], topic: G.find(g => g.prompt_id === pid).topic, focus_topic: G.find(g => g.prompt_id === pid).topic, focus_source: 'client', focus_state: 'active', kind: 'recommend' } }));
    const MAIN = D + '/crm-service-provider-uae', ERP = D + '/ms-365-erp-uae', CUSTOM = D + '/insights/custom-ai-solutions-uae';
    const LOG = [{ site_id: SID, domain: DOM, keyword: 'ms 365 erp', source: 'app', request_id: '3298', status: 'published', published_url: ERP, published_at: day(40), started_at: day(42) },
      { site_id: SID, domain: DOM, keyword: 'crm service provider', source: 'ladder', rung: 4, ladder_id: 'lad_crm', request_id: '14918', status: 'published', published_url: MAIN, published_at: day(40), started_at: day(42) },
      { site_id: SID, domain: DOM, keyword: 'custom ai solutions uae', source: 'ai_answer', request_id: '14845', status: 'published', published_url: CUSTOM, published_at: day(11), started_at: day(11) }];
    const LAD = [{ ladder_id: 'lad_crm', domain: DOM, head_keyword: 'crm service provider', rung: 4, keyword: 'crm service provider', target_url: MAIN, page_exists: true, status: 'published', country: 'United Arab Emirates' }];
    // AI cites the home page for every question (what production shows), and Google shows the home page for the searches too
    const CITED = [{ url: HOME, citations: 9, engines: ['chatgpt', 'gemini'] }];
    const ANS = Object.keys(KW).map(pid => ({ json: { site_id: SID, prompt_id: pid, engine: 'chatgpt', our_urls: 'erp-crm.example/', named: false } }));
    const MOVED = D + '/crm-provider-old';   // LR28A5: a moved address Google still shows (301 to the CRM ladder page), with the most impressions
    const QH = [['best crm service provider uae', MOVED, 900], ['best crm service provider uae', HOME, 300], ['ms 365 erp', HOME, 500], ['ms 365 erp choose', HOME, 40], ['custom ai solutions uae', HOME, 60]]
      .map(([query, page, impressions]) => ({ json: { site_id: SID, domain: DOM, period_end: day(2).slice(0, 10), query, page, impressions, clicks: 2, position: 12 } }));
    const tid = (pid) => 'ait_erp-crm-example_' + pid;
    const TGT = [{ target_id: tid('q16'), site_id: SID, domain: DOM, prompt_id: 'q16', keyword: KW.q16, kind: 'refresh', page_url: HOME, status: 'queued', request_id: '', created_at: day(30), updated_at: day(1), reason_code: 'refresh_page', reason_args: J({ page_url: HOME }) },
      { target_id: tid('q35'), site_id: SID, domain: DOM, prompt_id: 'q35', keyword: KW.q35, kind: 'refresh', page_url: HOME, status: 'queued', request_id: '', created_at: day(30), updated_at: day(1), reason_code: 'refresh_page', reason_args: J({ page_url: HOME }) },
      { target_id: tid('q38'), site_id: SID, domain: DOM, prompt_id: 'q38', keyword: KW.q38, kind: 'refresh', page_url: HOME, status: 'written', request_id: '14845', written_at: day(11), created_at: day(30), updated_at: day(1), reason_code: 'live', reason_args: J({ page_url: CUSTOM }) }];
    mock('Load Sites', [{ json: { site_id: SID, domain: DOM, country: 'United Arab Emirates', location_code: 2784, language_code: 'en', email: '', callback_url: 'https://hooks.example.com/cb', status: 'active', canonical_host: 'www.' + DOM, declared_services: J(SVC), services_json: J(SVC) } }]);
    mock('Load Ladders', LAD.map(j => ({ json: j }))); mock('Load Monitors', [{ json: { site_id: SID, domain: DOM, ai_visibility: true, ai_growth: true } }]); mock('Load Profiles', [{ json: {} }]); mock('Load Cycles', [{ json: {} }]);
    mock('Load AI Visibility', [{ json: { site_id: SID, domain: DOM, run_id: 'ai_lr28a', checked_at: day(1), gaps_json: J(G), pages_json: J(CITED), competitors_json: J([{ domain: 'rival-crm.example', mentions: 3, auto: true }]) } }]);
    mock('Load AI Prompts', P); mock('Load Content Log', LOG.map(j => ({ json: j }))); mock('Load Query History', QH); mock('Load AI Pages', [{ json: {} }]);
    mock('Load AI Targets', TGT.map(j => ({ json: j }))); mock('Load AI Growth', [{ json: {} }]); mock('Load AI Answers', ANS); mock('Load Cache (Growth)', [{ json: {} }]); mock('Load Link Prospects (Growth)', [{ json: {} }]);
    mock('Load Pages (Growth)', [{ json: { site_id: SID, url: MOVED, title: 'Best CRM Service Provider UAE', h1: '', source: 'gsc', http_status: 301, status_at: day(1) } }, { json: { site_id: SID, url: MAIN, title: 'CRM Service Provider in the UAE', h1: '', source: 'sitemap', http_status: 200, status_at: day(1) } }]);
    const GP = (await run('Growth Plan', store['Load Cache (Growth)']))[0].json;
    const t = (pid) => (GP.targets || []).find(x => x.prompt_id === pid) || {};
    console.log('   targets ->', J((GP.targets || []).map(x => [x.prompt_id, x.status, x.kind, x.reason_code, x.page_url])));
    check('LR28A5 a moved address Google still shows (301, the most impressions for the search) is never the question\'s page', key(t('q16').page_url) !== key(MOVED), J(t('q16')));
    check('LR28A1 "ms 365 erp choose": the home page AI cites is not the page to refresh; the page the site has for "ms 365 erp" is, or a page of its own',
      !!t('q35').target_id && key(t('q35').page_url) !== key(HOME) && (key(t('q35').page_url) === key(ERP) || t('q35').kind === 'answer'), J(t('q35')));
    check('LR28A1 "best crm service provider uae": never the home page (the CRM ladder page holds the search)',
      !!t('q16').target_id && key(t('q16').page_url) !== key(HOME), J(t('q16')));
    check('LR28A1 no target of the run names the home page, in its address or in its reason',
      (GP.targets || []).every(x => key(x.page_url) !== key(HOME) && !/refresh https:\/\/www\.erp-crm\.example\/ /.test(String(x.reason || ''))), J((GP.targets || []).map(x => [x.prompt_id, x.page_url, x.reason])));
    check('LR28A2 the written question keeps the page it went live on (/insights/custom-ai-solutions-uae), never the home page',
      t('q38').status === 'written' && key(t('q38').page_url) === key(CUSTOM) && t('q38').reason_code === 'live', J(t('q38')));
  });

  await guard('LR28A3 one reading per address', async () => {
    reset(); const SN = 'LR28A3 (prod techand seo_pages 159 / 199) the page inventory read one address twice: the newest reading decides, a stale 404 never calls a live page gone'; begin(SN); const check = mkCheck(SN);
    const { GONE } = kits('AI_Metrics.js', ['GONE']);
    const rows = [{ site_id: 's', url: 'https://erp-crm.example/d365-rollout-uae', source: 'gsc', http_status: 404, status_at: '2026-10-22T17:00:21.156Z', impressions: 317 },
      { site_id: 's', url: 'https://www.erp-crm.example/d365-rollout-uae', source: 'sitemap', http_status: 200, status_at: '2026-11-19T01:20:12.466Z', impressions: 559 },
      { site_id: 's', url: 'https://www.erp-crm.example/old-page', source: 'gsc', http_status: 404, status_at: '2026-11-20T00:00:00.000Z' },
      { site_id: 's', url: 'https://erp-crm.example/old-page', source: 'sitemap', http_status: 0, status_at: '' }];
    const L = T(() => GONE.latest(rows));
    check('LR28A3 GONE.latest keeps one row per address: the live www reading (200, newer) wins over the stale bare-host 404',
      Array.isArray(L) && L.length === 2 && L.find(r => /d365-rollout/.test(r.url)).http_status === 200, J(L));
    check('LR28A3 ... a row with no status never hides a 404 that was read', Array.isArray(L) && L.find(r => /old-page/.test(r.url)).http_status === 404, J(L));
    check('LR28A3 ... the order of the rows does not matter', J(T(() => GONE.latest(rows.slice().reverse())).map(r => r.http_status).sort()) === J([200, 404]), J(T(() => GONE.latest(rows.slice().reverse()))));
    const src = fs.readFileSync(path.join(CD, 'AI_Metrics.js'), 'utf8');
    check('LR28A3 AI Metrics reads the page inventory through GONE.latest before it says a cited page no longer answers',
      /const invMine = GONE\.latest\(pageInv\.filter/.test(src), 'invMine is not built with GONE.latest');
  });
  await guard('LR28A4 a watched redirect outlives the weekly followed read', async () => {
    reset(); const SN = 'LR28A4 (prod devaicon seo_pages 249 / seo_page_watch 208) a redirect the page watch saw 9 days ago is not overwritten by the weekly read that follows it (200): the moved address stays moved'; begin(SN); const check = mkCheck(SN);
    const SID = 'site_ai-demo-com', DOM = 'ai-demo.example', D = 'https://ai-demo.example';
    const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
    const OLD = D + '/ai-automation-services-pakistan', NEW = D + '/services/ai-automation-services-pakistan';
    const stored = [{ url: OLD, title: 'AI Automation Services in Pakistan | Demo', h1: '', source: 'gsc', http_status: 200, status_at: daysAgo(1) },   // poisoned by last week's followed read
      { url: NEW, title: 'AI Automation Services in Pakistan | Demo', h1: '', source: 'sitemap', http_status: 200, status_at: daysAgo(1) }].map(r => ({ site_id: SID, queries_json: '[]', lastmod: '', ...r }));
    mock('Resolve Properties', [{ json: { site_id: SID, domain: DOM } }]);
    mock('Parse GSC', [{ json: { site_idx: 0, pages: [{ page: OLD, impressions: 9, clicks: 0 }], queries: [], page_perf: [] } }]);
    mock('Detect Published', [{ json: { site_id: SID, inventory: [{ url: NEW, lastmod: '2026-11-18' }], detected: [], page_titles: [], sitemap: { ok: true } } }]);
    mock('Load Pages (Site)', stored.map(json => ({ json })));
    const T = (await run('Status Targets (Site)', store['Load Pages (Site)'])).map(i => i.json).filter(t => t.url);
    mock('Fetch Page Status (Site)', T.map(t => ({ statusCode: 200, headers: {}, data: '' })));   // the weekly read follows the 301: it reads 200
    mock('Site Model (Site)', []); mock('Load AI Pages (Site)', []); mock('Match Slugs (Detect)', [{ json: { skip: true, sites: [] } }]);
    mock('Load Page Watch (Site)', [{ json: { site_id: SID, url: OLD, status: 301, location: '/services/ai-automation-services-pakistan', checked_at: daysAgo(9), error: '' } },
      { json: { site_id: SID, url: NEW, status: 200, location: '', checked_at: daysAgo(1), error: '' } }]);
    const INV = (await run('Page Inventory (Site)', store['Fetch Page Status (Site)']))[0].json;
    const st = (u) => Number(((INV.pages || []).find(p => key(p.url) === key(u)) || {}).http_status);
    const row = (u) => ((INV.rows || []).find(p => key(p.url) === key(u)) || null);
    check('LR28A4 the moved address keeps the 301 the watch saw 9 days ago (the weekly read followed it to a 200)', st(OLD) === 301, J((INV.pages || []).map(p => [p.url, p.http_status, p.status_at])));
    check('LR28A4 ... and the stored row is corrected to 301 this run', !!row(OLD) && Number(row(OLD).http_status) === 301, J(row(OLD)));
    check('LR28A4 the page it moved to stays a live page', st(NEW) === 200, st(NEW));
  });
  await guard('LR28A6 AI ranking never acts on a question off the panel', async () => {
    reset(); const SN = 'LR28A6 (prod devaicon q_0rb948x1w5zuz5 / action 53 / content log 79, techand action 33) AI ranking measures a question the client took off the AI panel but never chooses a step (a page, a pitch, a fix) for it'; begin(SN); const check = mkCheck(SN);
    const IX = require('./fixtures_air_integ');
    const NV = 'site_nova-ai-example';
    const planOf = (res) => (((res.last('AI Rank Plan') || []).find(i => i.json.site_id === NV) || { json: {} }).json.air || {});
    const qsOf = (a) => (Array.isArray(a.questions) && a.questions.length ? a.questions : (a.ref && a.ref.prompt_id ? [a.ref.prompt_id] : [])).map(String);
    const base = await IX.runOn({ nova: { mode: 'on' } }, {});
    const p0 = planOf(base); const work = (p0.chosen || []).filter(a => a.sink === 'ai_target' || a.sink === 'prospect' || a.sink === 'growth_action');
    const pid = (work.find(a => a.sink === 'ai_target' && qsOf(a).length === 1) || work.find(a => qsOf(a).length === 1) || {}); const q = qsOf(pid)[0];
    check('LR28A6 (setup) the synthetic site gets a step for one question when every question is on the panel', !!q, J((p0.chosen || []).map(a => [a.lever, a.sink, qsOf(a)])));
    if (!q) return;
    const tables = IX.clone(base.F.tables);
    const pr = (tables.seo_ai_prompts || []).find(x => String(x.prompt_id) === q);
    check('LR28A6 (setup) the question is a stored panel question', !!pr, q);
    if (!pr) return;
    Object.assign(pr, { status: 'retired', retired_at: '2026-10-27T13:11:02.000Z', retire_reason: 'the website no longer works on this', focus_state: 'out' });
    // as production: AI ranking keeps it in its core (it named the client before; _ai_rank_diag.js 'never retired while it does')
    tables.seo_ai_rank_questions = (tables.seo_ai_rank_questions || []).filter(x => String(x.prompt_id) !== q);
    tables.seo_ai_rank_questions.push({ site_id: NV, domain: 'nova-ai.example', prompt_id: q, question: String(pr.prompt || ''), core: true, core_since: new Date(base.F.nowMs - 20 * 864e5).toISOString(), core_until: new Date(base.F.nowMs + 40 * 864e5).toISOString(), arm: 'treated', stratum: '', arm_since: new Date(base.F.nowMs - 20 * 864e5).toISOString() });
    const off = await IX.runOn({ nova: { mode: 'on' } }, { tables });
    const p1 = planOf(off);
    const stepFor = (p1.chosen || []).filter(a => a.sink !== 'protect' && qsOf(a).length && qsOf(a).every(x => x === q));
    check('LR28A6 the question taken off the panel gets no step (no page, pitch or fix) this run', !stepFor.length, J(stepFor.map(a => [a.lever, a.sink, a.action_id])));
    check('LR28A6 (setup) the question stays in AI ranking\'s core (measured), as in production', ((p1.panel || {}).core || []).some(c => String(c.prompt_id) === q), J(((p1.panel || {}).core || []).map(c => c.prompt_id)));
    check('LR28A6 ... and the refusal says why in plain words', (p1.refused || []).some(r => /taken off your AI panel/.test(J(r))) || (p1.candidates || []).some(c => /taken off your AI panel/.test(String(c.refused || ''))), J((p1.refused || []).slice(0, 6)));
    const actRows = ((p1.rows || {}).actions || []).filter(a => a.status !== 'expired' && (() => { let qs = a.questions; try { qs = typeof qs === 'string' ? JSON.parse(qs) : qs; } catch (e) { qs = []; } return Array.isArray(qs) && qs.length > 0 && qs.every(x => String(x) === q); })() && ['ai_target', 'prospect', 'growth_action'].includes(a.sink) && !a.happened_at && a.created_at && Date.parse(a.created_at) >= Date.parse(p1.checked_at) - 1000);
    check('LR28A6 ... no new action row is registered for it alone (a step shared with questions still on the panel may stay)', !actRows.length, J(actRows.map(a => [a.lever, a.sink, a.status])));
  });
};
