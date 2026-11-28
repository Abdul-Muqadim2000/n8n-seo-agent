// CR26FXV1.. (client report 2026-11-26, final fix round: REVIEW_VERIFY N4, N5, N6, N8; build section 211). Every behaviour check here failed on
// fix/cr26-integration de5110d5 before this round (the source checks are the wiring of the same fixes).
//   FXV1  N4 Rank Tracker: a rung page that answered 404 after we published it is "fix first" (fix_rung, no paid run), never "give Google
//         time" or "write or improve"; a live main page that says noindex is fix_top_page, never "improve the main page"
//   FXV2  N4 Content Cadence: the ladder page that would improve a page answering 404 is held (page_fixes), never written; the Site Tracker
//         and the app mirror read needs_fix too
//   FXV3  N5 Ladder Plan: a near-word rung whose page is live is never folded into a new page of the plan: the live page is kept and the new
//         keyword becomes its supporting keyword
//   FXV4  N6 every engine path that has the consolidation passes it to SP.settle (Cadence Plan, Site Metrics), as the Rank Tracker does
//   FXV5  N8 the client's own "not a fit" never ages out (CMP.lbVerdicts), our own verdicts still do after 180 days
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const fs = require('fs');
  const path = require('path');
  const zlib = require('zlib');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const V5 = path.join(__dirname, '..', 'v5', 'code');
  const SRC = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const CMP = new Function(SRC('_competitors.js') + '\nreturn CMP;')();
  const TELLS = /[—–‘’“”…]|\.\.\./;
  const D = 'https://devaicon.com', T = 'https://www.techand.ai';
  const NOV = '2026-11-27T06:00:00.000Z';
  const WF = (f) => { const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workflows', f), 'utf8')); return Array.isArray(d) ? d[0] : d; };
  const codeOf = (w, n) => ((w.nodes.find(x => x.name === n) || {}).parameters || {}).jsCode || '';

  // ---- the Rank Tracker (the FXE helper: real Tracker Report on synthetic positions) ----
  const FX = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_fl_785.json.gz'))).toString());
  const tplPlan = FX['Tracker Plan'][0], tplPos = FX['Parse Positions'][0];
  const strip = (o) => { const x = { ...o }; for (const k of ['features_json', 'competitors_json', 'snapshot_json', 'serp_features', 'share_of_voice']) delete x[k]; return x; };
  const tracker = async ({ now, ladders, plan, logs, index, history = [] }) => {
    reset();
    const planRows = plan.map((p, i) => ({ ...strip(tplPlan), deferred: false, deferred_pages: [], set_aside_pages: [], paused_ladders: [], skipped_ladders: [], ...p, body: i === 0 ? tplPlan.body : undefined }));
    const posRows = plan.map(p => ({ ...strip(tplPos), ladder_id: p.ladder_id, keyword: p.keyword, rung: p.rung, domain: p.domain, device: 'desktop', checked_at: now, position: p.pos, url: p.pos > 0 ? (p.rank_url || p.target_url) : '' }));
    const put = (n, rows) => mock(n, (rows.length ? rows : [{}]).map(j => ({ json: j })));
    put('Tracker Plan', planRows); put('Parse Positions', posRows); put('SERP Check Answers', []);
    put('Load Ladders', ladders); put('Load History', history); put('Load Content Log (Tracker)', logs); put('Load Pages (Tracker)', []);
    put('Load Monitors (Tracker)', []); put('Load AI Brands (Tracker)', []); put('Load Query History (Tracker)', []); put('Load Ladder Settings (Tracker)', []);
    put('Load Index Pages (Tracker)', index);
    delete store['Load Page Watch (Tracker)'];
    return (await run('Tracker Report', store['Parse Positions'])).map(i => i.json);
  };
  const LAD = 'lad_mw28vc20jc4w', HEAD = 'agentic ai development in uae', ADC = D + '/services/ai-development-companies', MAIN = D + '/services/agentic-ai-development-in-uae';
  const rowD = (o) => ({ ladder_id: LAD, domain: 'devaicon.com', head_keyword: HEAD, page_type: 'Service Page', country: 'United Arab Emirates', location_code: 2784, language_code: 'en', email: '', ...o });
  const ladD = [rowD({ rung: 2, page_no: 1, keyword: 'ai development companies', target_url: ADC, page_exists: true, status: 'published' }), rowD({ rung: 4, page_no: 2, keyword: HEAD, target_url: MAIN, page_exists: true, status: 'published' })];
  const logD = (adcAt) => [{ domain: 'devaicon.com', keyword: 'ai development companies', source: 'ladder', status: 'published', published_url: ADC, published_at: adcAt, started_at: adcAt, ladder_id: LAD, rung: 2 },
    { domain: 'devaicon.com', keyword: HEAD, source: 'ladder', status: 'published', published_url: MAIN, published_at: '2026-09-08T09:00:00.000Z', started_at: '2026-09-08T09:00:00.000Z', ladder_id: LAD, rung: 4 }];
  const ixRow = (url, o) => ({ site_id: 'site_devaicon-com', domain: 'devaicon.com', url, state: 'indexed', last_crawl: '2026-11-18T00:00:00.000Z', impressions_28d: 40, linked_n: 2, linked_by: '', ...o });

  await guard('CR26FXV1 tracker needs_fix', async () => {
    reset(); const SN = 'CR26FXV1 (REVIEW_VERIFY N4, O1 exception) Rank Tracker: a page Google cannot use gets the fix, never "give Google time", "write or improve" or a paid run'; begin(SN); const check = mkCheck(SN);
    // the probe of REVIEW_VERIFY N1 (b): published 10 days ago, our read after the publish saw a 404
    const idx404 = [ixRow(ADC, { http_status: 404, fetch_at: '2026-11-20T05:15:00.000Z', state: 'not_indexed' })];
    const plan = ladD.map(x => ({ ...x, pos: x.rung === 4 ? 18 : 0 }));
    const out = await tracker({ now: NOV, ladders: ladD, plan, logs: logD('2026-11-17T09:00:00.000Z'), index: idx404 });
    const r = out.find(x => x.ladder_id === LAD) || {}; const n = r.next_step || {};
    console.log('   404 ->', J({ action: n.action, text: String(n.text || '').slice(0, 400), body: !!r.api_body }));
    check('the rung page that answered 404 after its publish is "fix first" (fix_rung), never "write or improve" or "give Google time" (before: write_rung_2 with a paid improve of the broken page)',
      n.action === 'fix_rung' && (n.fix || []).some(f => f.url === ADC && f.needs_fix === 'broken') && /Fix first: "ai development companies" \(\/services\/ai-development-companies\): This page answered 404/.test(String(n.text || '')) && !/Give Google time/.test(String(n.text || '')), J(n));
    check('nothing to run: no paid write or improve of a broken page', !r.api_body && !(n.pages || []).length, J({ body: r.api_body, pages: n.pages }));
    check('the step text has no AI tells', !TELLS.test(String(n.text || '')), n.text);
    // a fix read BEFORE the publish is no fix (the page was published after it): the wait stays
    const old404 = [ixRow(ADC, { http_status: 404, fetch_at: '2026-11-10T05:15:00.000Z', state: 'not_indexed' })];
    const outO = await tracker({ now: NOV, ladders: ladD, plan, logs: logD('2026-11-17T09:00:00.000Z'), index: old404 });
    const nO = (outO.find(x => x.ladder_id === LAD) || {}).next_step || {};
    check('control: a 404 read before the publish is no fix (wait_rung as before)', nO.action === 'wait_rung', J({ action: nO.action }));
    // the main page: every rung in the top 10, the main page last changed long ago and says noindex: never "improve the main page"
    const idxNo = [ixRow(MAIN, { noindex: 'meta', http_status: 200, fetch_at: '2026-11-25T05:15:00.000Z' })];
    const plan2 = ladD.map(x => ({ ...x, pos: x.rung === 4 ? 14 : 6 }));
    const out2 = await tracker({ now: NOV, ladders: ladD, plan: plan2, logs: logD('2026-09-10T09:00:00.000Z'), index: idxNo });
    const r2 = out2.find(x => x.ladder_id === LAD) || {}; const n2 = r2.next_step || {};
    console.log('   main ->', J({ action: n2.action, text: String(n2.text || '').slice(0, 300) }));
    check('a live main page that says noindex is fix_top_page with the fix, never improve_top (before: improve_top and a paid run of it)',
      n2.action === 'fix_top_page' && /needs a fix before anything else: This page tells Google not to put it in search \(noindex\)/.test(String(n2.text || '')) && !r2.api_body && !/improve the main page/i.test(String(n2.text || '')), J({ n2, body: r2.api_body }));
    const out3 = await tracker({ now: NOV, ladders: ladD, plan: plan2, logs: logD('2026-09-10T09:00:00.000Z'), index: [ixRow(MAIN, { http_status: 200, fetch_at: '2026-11-25T05:15:00.000Z' })] });
    check('control: the same main page without the noindex is improve_top as before', ((out3.find(x => x.ladder_id === LAD) || {}).next_step || {}).action === 'improve_top', J(((out3.find(x => x.ladder_id === LAD) || {}).next_step || {}).action));
  });

  await guard('CR26FXV2 cadence needs_fix', async () => {
    reset(); const SN = 'CR26FXV2 (REVIEW_VERIFY N4) Content Cadence: a page that answers 404 is never rewritten (held in page_fixes); the Site Tracker and the app mirror read needs_fix too'; begin(SN); const check = mkCheck(SN);
    const FXC = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'cr23_e1_cadence.json'), 'utf8'));
    const cad = async (index) => {
      reset();
      const c = clone(FXC.cases.find(x => x.name === 'techand_crm_adopt')); const t = c.tables;
      const items = (arr) => (arr && arr.length ? arr : [{}]).map(j => ({ json: j }));
      mock('Manual Run', [{ json: c.trigger || {} }]);
      for (const [n, k] of [['Load Sites', 'sites'], ['Load Cadence', 'cadence'], ['Load Ladders', 'ladders'], ['Load Query History', 'query_history'], ['Load Trends', 'trends'], ['Load Content Log', 'content_log'],
        ['Load Ladder Settings', 'ladder_settings'], ['Load Main Keyword Ranks', 'ranks'], ['Load AI Targets (Cadence)', 'ai_targets'], ['Load Monitors (Cadence)', 'monitors'], ['Load Pages (Cadence)', 'pages'],
        ['Load AI Brands (Cadence)', 'ai_brands'], ['Load Skips (Cadence)', 'skips'], ['Load Cost (Cadence)', 'cost'], ['Load Cycle Jobs (Cadence)', 'cycle_jobs'], ['Load Profiles (Cadence)', 'profiles']]) mock(n, items(t[k]));
      mock('Load AI Targets Writing (Cadence)', items([])); mock('Load Index Pages (Cadence)', items(index));
      const RealDate = Date; const TT = RealDate.parse(c.now); class FD extends RealDate { constructor(...a) { if (a.length) super(...a); else super(TT); } static now() { return TT; } }
      global.Date = FD; let out; try { out = (await run('Cadence Plan', [{ json: {} }])).map(i => i.json); } finally { global.Date = RealDate; }
      return { out, guide: c.expect.existing };
    };
    const base = await cad([]);
    check('control: the guide published 2026-09-12 (settled) is improved by the ladder\'s main page, as before', base.out.some(j => j.body && j.body.existing_page_url === base.guide), J(base.out.map(j => j.body && j.body.existing_page_url)));
    const broken = await cad([{ site_id: 'site_techand-ai', domain: 'techand.ai', url: base.guide, state: 'not_indexed', http_status: 404, fetch_at: '2026-11-15T05:15:00.000Z', last_crawl: '2026-11-01T00:00:00.000Z' }]);
    console.log('   404 ->', J(broken.out).slice(0, 300));
    check('the guide answers 404 (read after its last change): no page run rewrites it (before: a paid improvement of a broken page)', !broken.out.some(j => j.body && j.body.existing_page_url === broken.guide), J(broken.out.map(j => j.body && j.body.existing_page_url)));
    const fx = broken.out.flatMap(j => ((j.facts || {}).page_fixes || j.page_fixes || []));
    check('when the plan reports its facts, the page is listed in page_fixes with the fix (never in settling)', !broken.out.some(j => j.facts) || fx.some(x => x.url === broken.guide && x.needs_fix === 'broken' && /answered 404/.test(x.why)), J(fx));
    const cp = codeOf(WF('SEO_Agent_Content_Cadence.json'), 'Cadence Plan');
    check('Cadence Plan: settleHold holds a page that needs a fix and lists it (page_fixes)', /if \(st\.needs_fix\) \{ const had = page_fixes\.find/.test(cp) && /page_fixes: page_fixes\.slice\(0, 10\)/.test(cp), 'Cadence Plan');
    const ct = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'server', 'src', 'services', 'cadence.ts'), 'utf8');
    check('the app mirror cadence.ts does the same (pageFixes)', /if \(st\.needs_fix\) \{/.test(ct) && /pageFixes: pageFixes\.slice\(0, 10\)/.test(ct), 'cadence.ts');
    const sm = codeOf(WF('SEO_Agent_Site_Tracker.json'), 'Site Metrics');
    check('Site Metrics: a page that needs a fix gets one fix line, never striking / title / decay advice', /if \(st\.needs_fix\) \{ if \(!settledNote\.has\(ukeyQ\(u\)\)\) \{ settledNote\.add\(ukeyQ\(u\)\); actions\.push\(\{ priority: 1, type: 'fix_page'/.test(sm), 'Site Metrics');
  });

  await guard('CR26FXV3 ladder plan keeps the live page', async () => {
    reset(); const SN = 'CR26FXV3 (REVIEW_VERIFY N5) Ladder Plan: a near-word rung whose page is live is never folded into a new page; the live page is kept, the other keyword supports it'; begin(SN); const check = mkCheck(SN);
    const F = require('./fixtures');
    const EMPTY = [{ json: {} }];
    const serpOf = (urls, kw) => ({ tasks: [{ status_code: 20000, data: { keyword: kw }, result: [{ keyword: kw, items: urls.map((u, i) => ({ type: 'organic', rank_group: i + 1, url: 'https://' + u, domain: u.split('/')[0], title: kw + ' result ' + (i + 1) })) }] }] });
    const cand = (keyword, pre_score) => ({ keyword, volume: 90, kd: 0, cpc: 4, intent: 'commercial', pre_score, words: keyword.split(' ').length, traffic_potential: 12 });
    const distinct = (kw) => Array.from({ length: 7 }, (_, i) => 'site' + i + '-' + kw.replace(/\W+/g, '') + '.example/' + i);
    const AAC = D + '/services/ai-app-development-companies';
    const planOf = async (o) => {
      reset();
      mock('Start Form', F.forms.startLadder);
      const nL = await run('Normalize Input', F.forms.pageLadder);
      mock('Route Mode', nL); await run('Prepare Keyword Run', nL);
      mock('Fetch Sitemaps', [{ statusCode: 200, headers: {}, sitemap_xml: F.urlset(F.siteUrls) }]);
      const cuL = await run('Collect Site URLs', store['Fetch Sitemaps']);
      mock('Parse Analysis', { ...cuL[0].json, competitor_analysis: F.competitorAnalysis, competitors: [] });
      mock('Keyword Data', F.keywordOverview); mock('Site Authority', F.rankOverview(F.OUR));
      await run('Merge Keyword Data', store['Site Authority']);
      mock('Verdict Agent', { output: { ...F.verdictGo, expected_monthly_visits_top3: 90, time_to_rank_months: 9 } });
      const PV0 = (await run('Parse Verdict', store['Verdict Agent']))[0].json;
      const pv = { ...PV0, keyword: o.head, domain: 'devaicon.com', country: 'United Arab Emirates', country_iso: 'AE', site_urls: [D + '/', D + '/services/engagement-models', ...(o.live ? [AAC] : [])], internal_link_candidates: [], secondary_keywords: [],
        existing_page: null, keyword_data: { search_volume: 170, keyword_difficulty: 0, google_intent: 'commercial', cpc: 6 }, verdict: 'GO', chosen_by: 'client_typed', ladder_mode: 'auto',
        competitors_summary: [{ rank: 3, domain: 'clutch.co', url: 'https://clutch.co/ae/ai', title: 'AI companies', word_count: 1400 }] };
      mock('Parse Verdict', pv);
      mock('Ladder Pool', { ...pv, research: { pool_size: o.cands.length, candidates: o.cands, refused: [], failures: [] }, site_rankings: { count: 0, head: null, keywords: {}, available: false, top10: [] }, head_tokens: o.head.split(' '), head_geo: [] });
      mock('Ladder Relevance Chunks', []); mock('Ladder Keyword Relevance', []); mock('After Count (Ladder Keyword Relevance)', []);
      const kws = o.cands.map(c => c.keyword);
      mock('Ladder Cluster Requests', kws.map((k, i) => ({ cluster_check: true, keyword: k, location_code: 2784, language_code: 'en', n: i + 1, of: kws.length, weight: (o.cands.find(c => c.keyword === k) || {}).pre_score || 0, volume: 90, asked: kws.length, cap: 24, cap_basis: '', candidates: kws.length, on_topic: kws.length, left_uncompared: 0 })));
      mock('Run Ladder Cluster SERP', kws.map(k => serpOf((o.urls || {})[k] || distinct(k), k)));
      mock('Ladder Cluster Retry', []); mock('Run Ladder Cluster SERP (Retry)', []);
      await run('Ladder Clusters', EMPTY);
      const pages = [{ url: D + '/', title: 'Devaicon', source: 'sitemap', queries: [], h1: '' }, ...(o.live ? [{ url: AAC, title: 'AI App Development Companies in UAE | Devaicon', h1: 'AI App Development Companies in UAE', source: 'sitemap', http_status: 200, queries: [{ query: 'ai app development companies', impressions: 71, clicks: 1, position: 21 }] }] : [])];
      mock('Site Model', [{ json: { site_model: { domain: 'devaicon.com', canonical_host: 'devaicon.com', business_name: 'Devaicon', pages } } }]);
      mock('Load Site Cache', EMPTY); mock('Load Domain Ladders', EMPTY); mock('Load Domain Ladder Settings', EMPTY);
      mock('Load Content Log (Ladder)', o.live ? [{ json: { domain: 'devaicon.com', site_id: 'site_devaicon-com', keyword: 'ai app development companies', source: 'ladder', status: 'published', published_url: AAC, published_at: '2026-11-06T09:00:00.000Z', started_at: '2026-11-06T08:00:00.000Z' } }] : EMPTY);
      mock('Load Site (Market Check)', [{ json: { site_id: 'site_devaicon-com', domain: 'devaicon.com', country: 'United Arab Emirates', location_code: 2784 } }]);
      mock('Load Profile (Model)', EMPTY);
      mock('Ladder Titles', { page_titles: { asked: 0, read: [], failed: [], skip_reason: 'not part of this case' } });
      const out = (await run('Ladder Plan', []))[0].json;
      return out.ladder || out;
    };
    const pagesOf = (L) => (L.rungs || []).flatMap(r => r.pages || []);
    // "ai app development" (new, higher score: earlier in the plan) and "ai app development companies" (our live page since 6 Nov), near words,
    // the readings thin (they cannot tell the two apart): ONE page, the live one
    const cands = [cand('ai development companies', 40), cand('ai app development', 38), cand('ai app development companies', 36)];
    const thin = { 'ai app development': ['dronahq.com/best-ai-app-builders', 'anything.com'] };
    const L = await planOf({ head: HEAD, cands, urls: thin, live: true });
    const P = pagesOf(L);
    console.log('   plan ->', J({ pages: P.map(p => [p.keyword, p.rung, p.target_url, p.exists, p.supporting]), one_url: (L.ladder_rules || {}).one_url }));
    const live = P.find(p => p.keyword === 'ai app development companies');
    check('the live page stays in the plan at its own address (before: it was folded into a new page for "ai app development" and left the plan)', !!live && String(live.target_url).replace(/\/$/, '') === AAC && live.exists === true, J(P.map(p => [p.keyword, p.target_url, p.exists])));
    check('"ai app development" gets no new page: it is a supporting keyword of the live page', !P.some(p => p.keyword === 'ai app development') && String((live || {}).supporting || '').includes('ai app development'), J(P.map(p => [p.keyword, p.supporting])));
    check('the plan notes say it joined the live page', ((L.ladder_rules || {}).one_url || []).some(m => m.keyword === 'ai app development' && m.to === 'ai app development companies' && m.how === 'joined'), J((L.ladder_rules || {}).one_url));
    const N = await planOf({ head: HEAD, cands, urls: thin, live: false });
    const PN = pagesOf(N);
    check('control: neither page live: the earlier keyword stays the page and the other joins it (the plan\'s order, as before)', PN.some(p => p.keyword === 'ai app development') && !PN.some(p => p.keyword === 'ai app development companies'), J(PN.map(p => [p.keyword, p.supporting])));
  });

  await guard('CR26FXV4 consolidation on every settle path', async () => {
    reset(); const SN = 'CR26FXV4 (REVIEW_VERIFY N6) the paths that have the consolidation pass it to SP.settle (Content Cadence, Site Tracker), as the Rank Tracker does'; begin(SN); const check = mkCheck(SN);
    const cp = codeOf(WF('SEO_Agent_Content_Cadence.json'), 'Cadence Plan');
    check('Cadence Plan: settleOf passes consolidation (consC, built before any settle reading)', /index_rows: idxSite, now: atIso, consolidation: consSettle \}/.test(cp) && /consSettle = consC;/.test(cp) && cp.indexOf('consSettle = consC;') < cp.indexOf("!settleHold({ keyword: x.q.query, source: 'decay'"), 'Cadence Plan');
    const sm = codeOf(WF('SEO_Agent_Site_Tracker.json'), 'Site Metrics');
    check('Site Metrics: SP.consolidation from this week\'s inventory goes with every settle reading', /consS = SP\.consolidation\(\{ pages: consPagesS/.test(sm) && /now: new Date\(\)\.toISOString\(\), consolidation: consS \}/.test(sm), 'Site Metrics');
    const ct = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'server', 'src', 'services', 'cadence.ts'), 'utf8');
    check('the app mirror passes it too', /now: atIso, consolidation: consSettle \}/.test(ct) && /consSettle = consC; \/\/ N6/.test(ct), 'cadence.ts');
  });

  await guard('CR26FXV5 client verdicts never age', async () => {
    reset(); const SN = 'CR26FXV5 (REVIEW_VERIFY N8) CMP.lbVerdicts: the client\'s own "not a fit" never ages out; our own verdicts are read again after 180 days'; begin(SN); const check = mkCheck(SN);
    const now = Date.parse(NOV); const old = new Date(now - 300 * 864e5).toISOString();
    const v = CMP.lbVerdicts([{ status: 'not_fit', reason_code: 'client_declined', prospect_domain: 'lumay.ai', checked_at: old },
      { status: 'not_fit', reason_code: 'competitor', prospect_domain: 'rixdigi.com', checked_at: old }], now);
    check('a site the client declined 300 days ago is still declined (before: aged out after 180 days, "Get featured on" could come back)', v['lumay.ai'] === 'client_declined', J(v));
    check('control: our own competitor verdict of 300 days ago is read again by the Link Builder (not read here)', !v['rixdigi.com'], J(v));
    const gen = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'shared', 'src', 'competitor-roles.generated.js'), 'utf8');
    check('the app copy carries the same rule', /c !== 'client_declined' && Number\.isFinite\(at\) && now - at > LB_VERDICT_DAYS/.test(gen), 'competitor-roles.generated.js');
  });
};
