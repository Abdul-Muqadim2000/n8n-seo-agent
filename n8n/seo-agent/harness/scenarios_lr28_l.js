// LR28L1.. (launch readiness 2026-11-28, agent L, build section 213): every page suggests its own internal links (v5/code/_link_pick.js, LP).
// Modelled on devaicon.com's ladder 2 (production, read 2026-11-28; anonymised here as aiworks-demo.com): the rung-2 pages "ai development
// companies" and "ai app development companies" went out with 5 of 6 link targets the same, /security on 18 of 20 pages, 7 pages linking an
// address that 301s, an improve run linking its own page, a page linking a "-2" copy. Every behaviour check failed on fix/lr28-l's base
// (04686bb0, generated code before section 213).
//   LR28L1  Collect Site URLs: two sibling pages of one ladder get different link lists (top 6 share at most 2 of 6, Jaccard <= 0.34)
//   LR28L2  Collect Site URLs: never the page itself, its "-2" copy, an address that redirects, a gone page or a page with no topic; why is said
//   LR28L3  an improve run never links its own page: left out of the list, and Content QA unlinks it and a redirecting address in the text
//   LR28L4  Parse Brief: the brief's picks follow the same rule (no excluded target, no target or anchor twice, at most 2 sibling pages, 6 links)
//   LR28L5  LP: deterministic; two unrelated pages with nothing closer never get the same list; the contact page once, as the call to action
//   LR28L6  wiring: the kit in Collect Site URLs, Parse Brief, Content QA (main + Page Finalize), the prompt explains the ordered list
//   LR28L7  "I published a page": the pages to link FROM are chosen per page (production: one article on 17 of 18 devaicon pages)
//   LR28L8  a redirect to the twin host (bare vs www) is the same page, kept at the canonical address; a redirect from the canonical host is a move
//   LR28L9  a moved page offers the page it moved to; the brief's and the text's links to the old address are re-pointed
//   LR28L10 review M2: one row per address (newest reading wins, titles kept), old 3xx / 404 readings not trusted, publish check included
//   LR28L11 review L1: the shared copy rule (LRU.copyOf)
//   LR28L12 review L2: only the exact legal / account pages and job posts are no-topic, never a page about this search
//   LR28L13 re-review N2: a 404 / 410 stays gone at any age (unless republished per the sitemap date); only redirect readings age out
//   LR28L14 re-review N3: job posts are never link targets, whatever their words
module.exports = async (ctx) => {
  const { H, run, mock, guard, reset, begin } = ctx;
  const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const DOM = 'aiworks-demo.com', W = 'https://' + DOM;
  const FRESH = new Date(Date.now() - 864e5).toISOString();   // a status read yesterday (LP trusts a 3xx / 404 for 14 days, review M2)
  const P = (p, title, st) => ({ url: W + p, path: p, title: title || '', http_status: st == null ? 200 : st, status_at: FRESH });
  const PAGES = [P('/', 'AI Works'), P('/whatwedo', 'What we do'), P('/capabilities/intelligent-systems-data', 'Intelligent Systems and Data'),
    P('/capabilities/application-software-development', 'Application and Software Development'), P('/services/engagement-models', 'Engagement Models'),
    P('/engagement-models', '', 301), P('/capabilities/consulting-transformation', '', 301), P('/industries/old-bfsi', '', 404),
    P('/security', 'Security'), P('/privacy', 'Privacy Policy'), P('/cookies', 'Cookies'), P('/careers', 'Careers'), P('/careers/ai-ml-engineer', 'AI ML Engineer'),
    P('/contact-us', 'Contact us'), P('/industries', 'Industries'), P('/industries/retail', 'Retail'), P('/insights', 'Insights'),
    P('/insights/agentic-ai', 'Agentic AI is changing industries'), P('/insights/data-sovereign-asset', 'Data is a sovereign asset'),
    P('/insights/custom-ai-solutions-uae', 'Custom AI Solutions UAE: Build vs Buy'), P('/insights/ai-automation-cost-uae', 'AI Automation Cost in the UAE'),
    P('/insights/autonomous-ai-customer-service', 'AI in Customer Service'), P('/insights/ai-in-industrial-automation', 'AI in Industrial Automation'),
    P('/insights/mobile-app-development-process', 'Mobile App Development Process'), P('/insights/how-to-hire-app-developers', 'How to Hire App Developers'),
    P('/services/ai-development-companies', 'AI Development Companies in the UAE'), P('/services/ai-app-development-companies', 'AI App Development Companies'),
    P('/services/ai-app-development-companies-2', 'AI App Development'), P('/services/agentic-ai-development-in-uae', 'Agentic AI Development in UAE'),
    P('/services/software-development-in-dubai', 'Software Development in Dubai'), P('/services/machine-learning-development', 'Machine Learning Development Services'),
    P('/capabilities/open-edx-services/open-edx-development', 'Open edX Development')];
  const XML = '<?xml version="1.0"?><urlset>' + PAGES.map(p => '<url><loc>' + p.url + '</loc></url>').join('') + '</urlset>';
  const SM = { site_model: { domain: DOM, canonical_host: DOM, pages: PAGES.map(p => ({ url: p.url, title: p.title, h1: '', source: 'sitemap', http_status: p.http_status, status_at: p.status_at })) } };
  const LAD = { top: { kw: 'agentic ai development in uae', url: W + '/services/agentic-ai-development-in-uae' }, p1: { kw: 'ai development companies', url: W + '/services/ai-development-companies' },
    p2: { kw: 'ai app development companies', url: W + '/services/ai-app-development-companies' }, p3: { kw: 'ai app development', url: W + '/services/ai-app-development-companies-2' } };
  const linksFor = (me) => Object.entries(LAD).filter(([k]) => k !== me).map(([k, v]) => ({ url: v.url, path: v.url.replace(W, ''), role: k === 'top' ? 'top' : 'sibling', keyword: v.kw, planned: false }));
  const collect = async (c) => {
    reset();
    mock('Own Coverage (Run)', [{ json: { domain: DOM, country: 'United Arab Emirates', page_type: 'Service Page', ...c } }]);
    mock('Prepare Keyword Run', [{ json: { domain: DOM, ...c } }]);
    mock('Site Model', [{ json: clone(SM) }]);
    return (await run('Collect Site URLs', [{ json: { sitemap_xml: XML, statusCode: 200 } }]))[0].json;
  };
  const ladderRun = (me) => collect({ keyword: LAD[me].kw, ladder_id: 'lad_x2', ladder_rung: 2, ladder_head: LAD.top.kw, ladder_target_url: LAD[me].url, ladder_links: linksFor(me) });
  const ctxPaths = (o) => (o.internal_link_candidates || []).map(c => String(c.path || c.url.replace(W, '')).replace(/\/$/, '') || '/');
  const jac = (a, b) => { const A = new Set(a), B = new Set(b); const i = [...A].filter(x => B.has(x)).length; const u = new Set([...A, ...B]).size; return u ? i / u : 0; };
  const ladderPaths = new Set(Object.values(LAD).map(v => v.url.replace(W, '')));
  const own6 = (o) => ctxPaths(o).filter(p => p !== '/' && !ladderPaths.has(p)).slice(0, 6);

  await guard('LR28L1 sibling pages get their own links', async () => {
    const SN = 'LR28L1 (devaicon ladder 2, rung 2, anonymised) two sibling pages of one ladder are offered different link lists'; begin(SN); const check = mkCheck(SN);
    const a = await ladderRun('p1'), b = await ladderRun('p2'), c = await ladderRun('p3');
    const la = own6(a), lb = own6(b), lc = own6(c);
    console.log('   p1', la.join(' ')); console.log('   p2', lb.join(' ')); console.log('   p3', lc.join(' '));
    check('"ai development companies" and "ai app development companies": the first six pages of the site (beyond the ladder) share at most 2 (Jaccard <= 0.34)', la.length >= 4 && lb.length >= 4 && jac(la, lb) <= 0.34, J({ la, lb, j: jac(la, lb) }));
    check('the third page of the rung ("ai app development") too', jac(la, lc) <= 0.34 && jac(lb, lc) <= 0.5, J({ lc, j1: jac(la, lc), j2: jac(lb, lc) }));
    check('the app search\'s list opens with an app page (its own topic), the shorter search\'s with none of them', /app/.test(lb[0] || '') && !la.some(p => /-app-/.test(p)), J({ p1: la, p2: lb[0] }));
  });

  await guard('LR28L2 never self, copy, redirect, gone or no topic', async () => {
    const SN = 'LR28L2 the link list never offers the page itself, its "-2" copy, an address that redirects, a gone page or a page with no topic'; begin(SN); const check = mkCheck(SN);
    const b = await ladderRun('p2'); const L = ctxPaths(b); const ex = new Map((b.link_excluded || []).map(e => [e.path, e.why]));
    const bad = ['/services/ai-app-development-companies', '/services/ai-app-development-companies-2', '/engagement-models', '/capabilities/consulting-transformation', '/industries/old-bfsi', '/security', '/privacy', '/cookies', '/careers', '/careers/ai-ml-engineer'].filter(p => L.includes(p));
    check('none of them is offered (the 301 /engagement-models was linked from 7 production pages, /security from 18 of 20)', bad.length === 0, J(bad));
    check('and the list says why: self, copy, moved, gone, no_topic', ex.get('/services/ai-app-development-companies') === 'self' && ex.get('/services/ai-app-development-companies-2') === 'copy'
      && ex.get('/engagement-models') === 'moved' && ex.get('/industries/old-bfsi') === 'gone' && ex.get('/security') === 'no_topic', J([...ex]));
    check('the contact page stays, once, as the call to action', L.filter(p => p === '/contact-us').length === 1 && (b.internal_link_candidates.find(c => c.path === '/contact-us') || {}).role === 'call_to_action', J(L));
    check('the ladder\'s live pages are still offered (top page and the real sibling), the copy page is not', L.includes('/services/agentic-ai-development-in-uae') && L.includes('/services/ai-development-companies') && !L.includes('/services/ai-app-development-companies-2'), J(L.slice(0, 6)));
  });

  await guard('LR28L3 an improve run never links itself', async () => {
    const SN = 'LR28L3 (techand 5698aad0 pattern) an improve run never links its own page, in the list or in the text'; begin(SN); const check = mkCheck(SN);
    const own = W + '/insights/custom-ai-solutions-uae';
    const o = await collect({ keyword: 'custom ai solutions uae', existing_page_url: own, run_page_check: true });
    check('the page being improved is not offered as a link and is excluded as self', !ctxPaths(o).includes('/insights/custom-ai-solutions-uae') && (o.link_excluded || []).some(e => e.path === '/insights/custom-ai-solutions-uae' && e.why === 'self'), J({ l: ctxPaths(o).slice(0, 8), ex: (o.link_excluded || []).slice(0, 4) }));
    // Content QA on the recorded techand round-2 draft (fixtures_eqa_42) with a self link, a link to a redirecting address and a good link added
    const FX = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_eqa_42.json.gz'))).toString());
    const T = 'https://www.techand.ai';
    const self = T + '/insights/is-microsoft-dynamics-365-an-erp-system', moved = T + '/dynamics-365-business-central-uae', good = T + '/dynamics-365-finance-and-operations-uae';
    const extra = '\n\nRead [our ERP guide](' + self + '), compare [Business Central](' + moved + ') and see [Finance and Operations](' + good + ').\n';
    const draft = FX.draft_round2.replace(/\n## [^\n]*\n/, (m) => extra + m);
    const over = { existing_page: { url: self, source: 'provided' }, existing_page_url: self, site_urls: [...(FX.parse_brief.site_urls || []), self, moved, good],
      internal_link_candidates: [{ url: T + '/', path: '/' }, { url: good, path: '/dynamics-365-finance-and-operations-uae' }],
      link_excluded: [{ url: self, path: '/insights/is-microsoft-dynamics-365-an-erp-system', why: 'self' }, { url: moved, path: '/dynamics-365-business-central-uae', why: 'redirects' }],
      coverage_target: { ...clone(FX.parse_brief.coverage_target || {}), subtopics: [] } };
    mock('Parse Brief', [{ json: { ...clone(FX.parse_brief), ...over } }]);
    mock('Analyze Competitor Pages', [{ json: { competitors: clone(FX.analyze_competitors) } }]);
    mock('Site Model', [{ json: { site_model: { ...(FX.parse_brief.site_model || {}), domain: 'techand.ai', canonical_host: 'www.techand.ai' } } }]);
    const q = (await run('Content QA', [{ json: { output: draft, critique: null } }], { runIndex: 1 }))[0].json;
    const md = String(q.output || '');
    check('Content QA unlinks the page\'s own address and the redirecting one (words kept) and keeps the good link',
      !md.includes('](' + self + ')') && !md.includes('](' + moved + ')') && md.includes('](' + good + ')') && md.includes('our ERP guide') && md.includes('compare Business Central'), J({ self: md.includes(self), moved: md.includes(moved), good: md.includes(good) }));
  });

  await guard('LR28L4 Parse Brief follows the rule', async () => {
    const SN = 'LR28L4 Parse Brief: the brief\'s own picks follow the same link rule'; begin(SN); const check = mkCheck(SN);
    const b = await ladderRun('p2');
    const shared = (b.internal_link_candidates || []).filter(c => c.shared_with).map(c => c.url);
    const BR = { slug: 'services/ai-app-development-companies', target_word_count: 1800, h1: 'AI App Development Companies', outline: [{ h2: 'What to expect', target_words: 900 }, { h2: 'Next step', target_words: 900 }], gaps_to_cover: [],
      internal_link_suggestions: [{ anchor: 'our app services', url: LAD.p2.url }, { anchor: 'security practices', url: W + '/security' }, { anchor: 'engagement models', url: W + '/engagement-models' },
        { anchor: 'agentic AI development', url: LAD.top.url }, { anchor: 'agentic AI development', url: W + '/insights/agentic-ai' }, { anchor: 'AI development companies', url: LAD.p1.url },
        { anchor: 'AI development companies again', url: LAD.p1.url }, { anchor: 'mobile app process', url: W + '/insights/mobile-app-development-process' },
        { anchor: 'hire app developers', url: W + '/insights/how-to-hire-app-developers' }, ...shared.slice(0, 3).map((u, i) => ({ anchor: 'shared ' + i, url: u })),
        { anchor: 'contact us', url: W + '/contact-us' }] };
    mock('Brief Context', [{ json: { ...b, page_role: 'standard', verdict_changes: [], competitor_analysis: {}, content_brief: {}, hold_ack: null } }]);
    const pb = (await run('Parse Brief', [{ json: { output: JSON.stringify(BR) } }]))[0].json;
    const got = (pb.content_brief.internal_link_suggestions || []).map(l => l.url.replace(W, ''));
    console.log('   kept', got.join(' '));
    check('the page itself, /security and the 301 address are dropped', !got.includes('/services/ai-app-development-companies') && !got.includes('/security') && !got.includes('/engagement-models'), J(got));
    check('no target twice, no anchor twice, at most 6 links, at most 2 pages that belong to a sibling page', got.length <= 6 && new Set(got).size === got.length
      && got.filter(p => shared.map(u => u.replace(W, '')).includes(p)).length <= 2 && new Set((pb.content_brief.internal_link_suggestions || []).map(l => l.anchor.toLowerCase())).size === got.length, J(got));
    check('the ladder\'s top page and the real sibling page stay', got.includes('/services/agentic-ai-development-in-uae') && got.includes('/services/ai-development-companies'), J(got));
    check('the brief says what it left out, in plain words', (pb.brief_adjustments || []).some(x => /^Internal links: left out .*\(self\).*\(no topic\)/.test(x)), J((pb.brief_adjustments || []).filter(x => /Internal links/.test(x))));
  });

  await guard('LR28L5 deterministic and per page', async () => {
    const SN = 'LR28L5 LP.pick: deterministic, per page, one call to action'; begin(SN); const check = mkCheck(SN);
    const lp = async (fn, args) => (await run('LP Kit', [{ json: { fn, args } }], { code: '_link_pick' }))[0].json.r;
    const pages = PAGES.map(p => ({ url: p.url, title: p.title, http_status: p.http_status, status_at: p.status_at }));
    const a1 = await lp('pick', [{ keyword: 'strategic consulting transformation', pages }]), a2 = await lp('pick', [{ keyword: 'strategic consulting transformation', pages }]);
    check('the same input gives the same list', J(a1) === J(a2), '');
    const x = (await lp('pick', [{ keyword: 'retail loyalty programme', pages }])).candidates.slice(0, 6).map(c => c.path);
    const y = (await lp('pick', [{ keyword: 'hospital patient portal', pages }])).candidates.slice(0, 6).map(c => c.path);
    check('two pages with nothing closer on the site (production: two service pages got the very same six) get different lists', J(x) !== J(y) && jac(x, y) < 1, J({ x, y }));
    const ct = (await lp('pick', [{ keyword: 'x', pages: [...pages, { url: W + '/contact', title: 'Contact' }] }])).candidates.filter(c => c.role === 'call_to_action');
    check('one contact page only, as the call to action', ct.length === 1, J(ct));
    const f = await lp('filter', [[{ url: W + '/a', anchor: 'A' }, { url: W + '/a/', anchor: 'B' }, { url: W + '/b', anchor: 'a' }, { url: W + '/c', anchor: 'C' }], { excluded: [{ path: '/c', why: 'gone' }], own: [] }]);
    check('LP.filter: the same page twice (trailing slash), the same anchor twice, an excluded page are dropped', f.links.length === 1 && f.dropped.map(d => d.why).join(',') === 'same_target_twice,same_anchor_twice,gone', J(f));
  });

  await guard('LR28L6 wiring', async () => {
    const SN = 'LR28L6 wiring: one rule in every place the page writer suggests links'; begin(SN); const check = mkCheck(SN);
    const WF = (f) => { const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workflows', f), 'utf8')); return Array.isArray(d) ? d[0] : d; };
    const codeOf = (w, n) => ((w.nodes.find(x => x.name === n) || {}).parameters || {}).jsCode || '';
    const main = WF('SEO_Agent_v4.json'), fin = WF('SEO_Agent_Page_Finalize.json');
    check('the LP kit is in Collect Site URLs, Parse Brief and Content QA (main) and the Page Finalize Content QA',
      ['Collect Site URLs', 'Parse Brief', 'Content QA'].every(n => codeOf(main, n).includes('const LP = (() => {')) && codeOf(fin, 'Content QA').includes('const LP = (() => {'), '');
    const pr = fs.readFileSync(path.join(__dirname, '..', 'v5', 'prompts', 'strategy_brief.txt'), 'utf8');
    check('the Strategy Brief prompt says the list is ordered for this page and anchors come from the target\'s topic', /ordered for THIS page/.test(pr) && /shared_with/.test(pr) && /page_title/.test(pr), '');
  });

  await guard('LR28L7 publish check: pages to link from', async () => {
    const SN = 'LR28L7 (devaicon "I published a page", faea793b / 5dac080c pattern) the pages to link FROM are chosen for each page: related, shared out, never self / copy / redirect / no topic'; begin(SN); const check = mkCheck(SN);
    const html = (t) => ({ statusCode: 200, statusMessage: 'OK', headers: { 'content-type': 'text/html; charset=utf-8' }, data: '<!doctype html><html><head><title>' + t + '</title><meta name="description" content="A plain description of this page for the reader, long enough to count as one."><link rel="canonical" href="#"></head><body><main><article><h1>' + t + '</h1><p>' + Array.from({ length: 300 }, () => 'context').join(' ') + '.</p></article></main></body></html>' });
    const inv = PAGES.map(p => ({ site_id: 'site_aiworks-demo-com', url: p.url, title: p.title, h1: '', source: 'sitemap', http_status: p.http_status, status_at: p.status_at }));
    // Search Console: the generic article and the home page carry the impressions (production: the customer-service article on 17 of 18 pages)
    const qh = [['/insights/autonomous-ai-customer-service', 400], ['/', 300], ['/engagement-models', 120], ['/security', 90], ['/capabilities/open-edx-services/open-edx-development', 60]]
      .map(([p, n]) => ({ domain: DOM, page: W + p, query: 'q ' + p, impressions: n, clicks: 0, period_end: '2026-11-20' }));
    const ladders = Object.entries(LAD).map(([k, v], i) => ({ ladder_id: 'lad_x2', domain: DOM, head_keyword: LAD.top.kw, keyword: v.kw, rung: k === 'top' ? 4 : 2, page_no: i + 1, target_url: v.url, status: 'published', page_exists: true }));
    const publish = async (me) => { reset();
      await run('Normalize Input', { body: { mode: 'published', domain: DOM, keyword: LAD[me].kw, content_request_id: 'r-' + me, url: LAD[me].url, callback_url: 'https://hooks.example.com/x', request_id: 'pub-lr28l-' + me } });
      mock('Load Content Log (Published)', [{ json: { domain: DOM, keyword: LAD[me].kw, ladder_id: 'lad_x2', status: 'written', request_id: 'r-' + me } }]);
      mock('Load Ladders (Published)', ladders.map(json => ({ json })));
      mock('Load Query History (Published)', qh.map(json => ({ json })));
      mock('Load Pages (Published)', inv.map(json => ({ json })));
      await run('Updated Address Plan', [{ json: {} }]);
      mock('Fetch Published Page', html(LAD[me].kw));
      return (await run('Publish Check', [{ json: {} }]))[0].json; };
    const a = await publish('p1'), b = await publish('p2');
    const lf = (o) => (o.link_from || []).map(x => String(x.page).replace(/^https?:\/\/[^\/]+/, '').replace(/\/$/, '') || '/');
    const na = lf(a).filter(p => !ladderPaths.has(p)), nb = lf(b).filter(p => !ladderPaths.has(p));
    console.log('   p1 <-', lf(a).join(' ')); console.log('   p2 <-', lf(b).join(' '));
    const bad = [...lf(a).map(p => [p, 'p1']), ...lf(b).map(p => [p, 'p2'])].filter(([p, k]) => p === LAD[k].url.replace(W, '') || ['/engagement-models', '/security', '/contact-us', '/', '/services/ai-app-development-companies-2'].includes(p));
    check('never the page itself, the "-2" copy, the 301 address, the home page or a page with no topic (security, contact)', bad.length === 0, J(bad));
    check('the two sibling pages are not sent to the same pages (beyond the ladder\'s own pages, Jaccard <= 0.5)', na.length >= 1 && nb.length >= 1 && jac(na, nb) <= 0.5, J({ na, nb }));
    check('every page proposed shares the page\'s topic (related), the ladder\'s live pages first', (a.link_from || []).every(x => x.related) && (b.link_from || []).every(x => x.related) && (b.link_from || [])[0] && b.link_from[0].ladder === true && (b.link_from || []).filter(x => x.ladder).every(x => ladderPaths.has(String(x.page).replace(W, ''))), J(b.link_from));
  });

  await guard('LR28L8 twin host vs real move', async () => {
    const SN = 'LR28L8 (techand, live 2026-11-28) a redirect to the same page on the twin host is kept at the canonical address; a redirect from the canonical host is a move to the page it went to'; begin(SN); const check = mkCheck(SN);
    const TD = 'erpworks-demo.com', TW = 'https://www.' + TD;
    const TP = [[TW + '/', 'ERP Works', '', 200], [TW + '/business-central-implementation-uae', 'Business Central ERP Solutions in UAE', 'Business Central Implementation in UAE', 200],
      [TW + '/dynamics-365-project-operations-uae', 'Dynamics 365 Project Operations Implementation UAE', 'Dynamics 365 Project Operations in UAE', 200],
      [TW + '/dynamics-365-business-central-uae', 'Business Central Implementation UAE', 'Business Central Implementation in UAE', 308],
      ['https://' + TD + '/dynamics-365-crm-uae', 'Dynamics 365 CRM UAE', '', 308],
      [TW + '/dynamics-365-finance-and-operations-uae', 'Dynamics 365 Finance and Operations UAE', '', 200], [TW + '/nav-gp-migration-to-business-central-uae', 'NAV/GP Migration to Business Central UAE', '', 200],
      [TW + '/business-central-post-go-live-support-uae', 'Business Central Support UAE', '', 200], [TW + '/insights/dynamics-erp-cost-uae', 'Dynamics ERP Cost UAE', '', 200], [TW + '/contact-us', 'Contact', '', 200]]
      .map(([url, title, h1, st]) => ({ url, title, h1, source: 'sitemap', http_status: st, status_at: FRESH }));
    reset();
    const c0 = { domain: TD, country: 'United Arab Emirates', page_type: 'Service Page', keyword: 'business central partner uae' };
    mock('Own Coverage (Run)', [{ json: c0 }]); mock('Prepare Keyword Run', [{ json: c0 }]);
    mock('Site Model', [{ json: { site_model: { domain: TD, canonical_host: 'www.' + TD, pages: TP } } }]);
    const o = (await run('Collect Site URLs', [{ json: { sitemap_xml: '<?xml version="1.0"?><urlset>' + TP.map(p => '<url><loc>' + p.url + '</loc></url>').join('') + '</urlset>', statusCode: 200 } }]))[0].json;
    const urls = (o.internal_link_candidates || []).map(c => c.url); const ex = new Map((o.link_excluded || []).map(e => [e.path, e]));
    check('the bare-host address that 308s to its www twin is the same page: offered, at the canonical www address (not dropped as a redirect)', urls.includes(TW + '/dynamics-365-crm-uae') && !ex.has('/dynamics-365-crm-uae'), J({ urls, ex: [...ex.values()] }));
    const m = ex.get('/dynamics-365-business-central-uae') || {};
    check('the www address that 308s to another path is a move: not offered, and it names the page it moved to (Business Central implementation, not Project Operations)', !urls.includes(TW + '/dynamics-365-business-central-uae') && m.why === 'moved' && m.moved_to === TW + '/business-central-implementation-uae', J(m));
    check('the page it moved to is offered', urls.includes(TW + '/business-central-implementation-uae'), J(urls));
  });

  await guard('LR28L9 a moved page offers where it went', async () => {
    const SN = 'LR28L9 (devaicon /engagement-models 301 -> /services/engagement-models, linked from 7 production pages) the page it moved to is offered and a link to the old address is re-pointed'; begin(SN); const check = mkCheck(SN);
    const b = await ladderRun('p1'); const e = (b.link_excluded || []).find(x => x.path === '/engagement-models') || {};
    check('the old address is a move to /services/engagement-models (same title), and that page is in the list', e.why === 'moved' && e.moved_to === W + '/services/engagement-models' && ctxPaths(b).includes('/services/engagement-models'), J(e));
    const lp = async (fn, args) => (await run('LP Kit', [{ json: { fn, args } }], { code: '_link_pick' }))[0].json.r;
    const f = await lp('filter', [[{ url: W + '/engagement-models', anchor: 'our engagement models' }, { url: W + '/industries/old-bfsi', anchor: 'banking' }], { excluded: b.link_excluded, own: [] }]);
    check('the brief\'s link to the old address is re-pointed to the page it moved to (kept, not dropped); a gone page is still dropped', f.links.length === 1 && f.links[0].url === W + '/services/engagement-models' && f.dropped.length === 1 && f.dropped[0].why === 'gone', J(f));
    // Content QA re-points a link in the text (the techand fixture domain)
    const FX = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_eqa_42.json.gz'))).toString());
    const T = 'https://www.techand.ai', old = T + '/dynamics-365-business-central-uae', to = T + '/business-central-implementation-uae';
    const draft = FX.draft_round2.replace(/\n## [^\n]*\n/, (mm) => '\n\nSee [Business Central in the UAE](' + old + ').\n' + mm);
    mock('Parse Brief', [{ json: { ...clone(FX.parse_brief), site_urls: [...(FX.parse_brief.site_urls || []), old, to], coverage_target: { ...clone(FX.parse_brief.coverage_target || {}), subtopics: [] },
      link_excluded: [{ url: old, path: '/dynamics-365-business-central-uae', why: 'moved', moved_to: to }] } }]);
    mock('Analyze Competitor Pages', [{ json: { competitors: clone(FX.analyze_competitors) } }]);
    mock('Site Model', [{ json: { site_model: { ...(FX.parse_brief.site_model || {}), domain: 'techand.ai', canonical_host: 'www.techand.ai' } } }]);
    const md = String(((await run('Content QA', [{ json: { output: draft, critique: null } }], { runIndex: 1 }))[0].json || {}).output || '');
    check('Content QA points the link at the page it moved to', md.includes('[Business Central in the UAE](' + to + ')') && !md.includes('](' + old + ')'), J({ old: md.includes(old), to: md.includes(to) }));
  });

  await guard('LR28L10 one row per address, newest reading', async () => {
    const SN = 'LR28L10 (review M2, techand inventory) a stale bare-host 404 row of 10-22 never hides the live www page; titles kept; old 3xx / 404 readings not trusted'; begin(SN); const check = mkCheck(SN);
    const TD = 'erpworks-demo.com', TW = 'https://www.' + TD, B0 = 'https://' + TD;
    const NOW = new Date().toISOString(), OLD = '2026-10-22T17:00:21.156Z', REC = new Date(Date.now() - 2 * 864e5).toISOString();
    // file order of production: the stale bare-host row (404, no title) BEFORE the live www row (200, titled)
    const inv = [{ url: B0 + '/ai-copilot-advisory-uae', title: '', http_status: 404, status_at: OLD }, { url: TW + '/ai-copilot-advisory-uae', title: 'Microsoft Copilot Advisory UAE | ERP Works', http_status: 200, status_at: REC },
      { url: B0 + '/d365-finance-operations-implementation-rollout-uae', title: '', http_status: 404, status_at: OLD }, { url: TW + '/d365-finance-operations-implementation-rollout-uae', title: 'D365 Finance and Operations Rollout UAE', http_status: 200, status_at: REC },
      { url: B0 + '/copilot-studio-uae', title: '', http_status: 0, status_at: '' }, { url: TW + '/copilot-studio-uae', title: 'Copilot Studio Services UAE', http_status: 200, status_at: REC },
      { url: TW + '/old-copilot-offer', title: 'Copilot Offer', http_status: 404, status_at: '2026-10-01T00:00:00.000Z' },
      { url: TW + '/dynamics-365-crm-uae', title: 'Dynamics 365 CRM UAE', http_status: 200, status_at: REC }, { url: TW + '/contact-us', title: 'Contact', http_status: 200, status_at: REC }]
      .map(p => ({ site_id: 'site_erpworks-demo-com', source: 'sitemap', h1: '', ...p }));
    const lp = async (fn, args) => (await run('LP Kit', [{ json: { fn, args } }], { code: '_link_pick' }))[0].json.r;
    const r = await lp('pick', [{ keyword: 'microsoft copilot consulting uae', own: [TW + '/some-new-page'], pages: inv, now: NOW }]);
    const cp = r.candidates.map(c => c.path); const ex = new Map(r.excluded.map(e => [e.path, e.why]));
    check('the live copilot and D365 rollout pages are offered, never "gone"', cp.includes('/ai-copilot-advisory-uae') && cp.includes('/d365-finance-operations-implementation-rollout-uae') && !ex.has('/ai-copilot-advisory-uae'), J({ cp, ex: [...ex] }));
    const c1 = r.candidates.find(c => c.path === '/copilot-studio-uae') || {};
    check('a title from the other row of the same address is kept (the first row had none)', c1.page_title === 'Copilot Studio Services UAE' && r.candidates[0].path === '/ai-copilot-advisory-uae', J({ c1, first: r.candidates[0] }));
    check('a 404 stays gone at any age (re-review N2: the inventory does not re-read it); a fresh 404 too', !cp.includes('/old-copilot-offer') && ex.get('/old-copilot-offer') === 'gone'
      && (await lp('pick', [{ keyword: 'copilot offer', pages: [{ ...inv[6], status_at: REC }, inv[1]], now: NOW }])).excluded.some(e => e.path === '/old-copilot-offer' && e.why === 'gone'), J(cp));
    // the same through the publish check (it read the raw inventory rows)
    reset();
    await run('Normalize Input', { body: { mode: 'published', domain: TD, keyword: 'microsoft copilot consulting uae', url: TW + '/microsoft-copilot-consulting-uae', content_request_id: 'r-cp', callback_url: 'https://hooks.example.com/x', request_id: 'pub-lr28l-cp' } });
    mock('Load Content Log (Published)', [{ json: { domain: TD, keyword: 'microsoft copilot consulting uae', status: 'written', request_id: 'r-cp' } }]);
    mock('Load Ladders (Published)', [{ json: {} }]); mock('Load Query History (Published)', [{ json: {} }]);
    mock('Load Pages (Published)', inv.map(json => ({ json })));
    await run('Updated Address Plan', [{ json: {} }]);
    mock('Fetch Published Page', { statusCode: 200, statusMessage: 'OK', headers: { 'content-type': 'text/html' }, data: '<html><head><title>Microsoft Copilot Consulting UAE</title></head><body><h1>Microsoft Copilot Consulting UAE</h1><p>' + Array.from({ length: 300 }, () => 'context').join(' ') + '</p></body></html>' });
    const pc = (await run('Publish Check', [{ json: {} }]))[0].json;
    const lf = (pc.link_from || []).map(x => String(x.page).replace(/^https?:\/\/[^\/]+/, ''));
    check('"Add a link to the new page from" offers the live copilot page at its www address', lf[0] === '/ai-copilot-advisory-uae' && (pc.link_from[0].page || '').startsWith(TW), J(pc.link_from));
  });

  await guard('LR28L11 shared copy rule', async () => {
    const SN = 'LR28L11 (review L1) copies are found with the shared rule (LRU.copyOf): one digit / copy / old, titles checked; /dynamics-365 and /top-10 are not copies'; begin(SN); const check = mkCheck(SN);
    const lp = async (fn, args) => (await run('LP Kit', [{ json: { fn, args } }], { code: '_link_pick' }))[0].json.r;
    const pg = [['/dynamics', 'Dynamics ERP'], ['/dynamics-365', 'Dynamics 365 Services'], ['/top', 'Top picks'], ['/top-10', 'Top 10 ERP tools'], ['/crm-uae', 'CRM UAE'], ['/crm-uae-2', 'CRM UAE Services'],
      ['/step', 'Our method'], ['/step-2', 'Pricing plans'], ['/blog/dynamics-2', 'Dynamics news']].map(([p, t]) => ({ url: W + p, title: t, http_status: 200, status_at: FRESH }));
    const r = await lp('pick', [{ keyword: 'erp tools', own: [W + '/services/dynamics-365'], pages: pg }]); const ex = new Map(r.excluded.map(e => [e.path, e.why])); const cp = r.candidates.map(c => c.path);
    check('/dynamics-365, /top-10 and /step-2 (another title) are pages, not copies; /crm-uae-2 (the same title) is a copy', cp.includes('/dynamics-365') === false && ex.get('/dynamics-365') === 'self' && cp.includes('/top-10') && cp.includes('/step-2') && ex.get('/crm-uae-2') === 'copy', J({ cp, ex: [...ex] }));
    check('an own page /services/dynamics-365 makes neither /dynamics nor /blog/dynamics-2 "self"', cp.includes('/dynamics') && cp.includes('/blog/dynamics-2'), J({ cp, ex: [...ex] }));
  });

  await guard('LR28L12 no-topic pages only the exact ones', async () => {
    const SN = 'LR28L12 (review L2) a security or law firm keeps its /security/... and /legal/... service pages; the exact legal pages stay out unless the search is about them'; begin(SN); const check = mkCheck(SN);
    const lp = async (fn, args) => (await run('LP Kit', [{ json: { fn, args } }], { code: '_link_pick' }))[0].json.r;
    const pg = ['/security', '/security/penetration-testing', '/legal', '/legal/contract-review', '/privacy', '/careers/analyst', '/account/settings', '/services/audit'].map(p => ({ url: W + p, title: '', http_status: 200, status_at: FRESH }));
    const a = await lp('pick', [{ keyword: 'compliance audit services', pages: pg }]); const ca = a.candidates.map(c => c.path); const exa = new Map(a.excluded.map(e => [e.path, e.why]));
    check('service pages under /security/ and /legal/ are offered; /security, /legal, /privacy and job posts are not', ca.includes('/security/penetration-testing') && ca.includes('/legal/contract-review') && ca.includes('/account/settings')
      && ['/security', '/legal', '/privacy', '/careers/analyst'].every(p => exa.get(p) === 'no_topic'), J({ ca, ex: [...exa] }));
    const b = await lp('pick', [{ keyword: 'cyber security consulting', pages: pg }]);
    check('a page about security may link /security', b.candidates.some(c => c.path === '/security'), J(b.candidates.map(c => c.path)));
  });

  await guard('LR28L13 old readings: redirects age out, 404s do not', async () => {
    const SN = 'LR28L13 (re-review N2) a 404 / 410 stays gone at any age unless the sitemap dates the page after it; only a redirect reading ages out after 14 days'; begin(SN); const check = mkCheck(SN);
    const lp = async (fn, args) => (await run('LP Kit', [{ json: { fn, args } }], { code: '_link_pick' }))[0].json.r;
    const NOW = new Date().toISOString(), D30 = new Date(Date.now() - 30 * 864e5).toISOString(), D10 = new Date(Date.now() - 10 * 864e5).toISOString();
    const pg = [{ url: W + '/erp-guide-old', title: 'ERP Guide', http_status: 404, status_at: D30 }, { url: W + '/erp-pricing-old', title: 'ERP Pricing', http_status: 410, status_at: D30 },
      { url: W + '/erp-republished', title: 'ERP Republished', http_status: 404, status_at: D30, lastmod: D10 }, { url: W + '/erp-hub', title: 'ERP Hub', http_status: 301, status_at: D30 },
      { url: W + '/erp-implementation', title: 'ERP Implementation', http_status: 200, status_at: D10 }];
    const r = await lp('pick', [{ keyword: 'erp software', pages: pg, now: NOW }]); const cp = r.candidates.map(c => c.path); const ex = new Map(r.excluded.map(e => [e.path, e.why]));
    check('a 30-day-old 404 and 410 are still gone (before: offered as live)', ex.get('/erp-guide-old') === 'gone' && ex.get('/erp-pricing-old') === 'gone' && !cp.includes('/erp-guide-old'), J({ cp, ex: [...ex] }));
    check('a 404 whose sitemap date is newer than the reading (republished) is offered; a 30-day-old redirect reading reads as unknown', cp.includes('/erp-republished') && cp.includes('/erp-hub'), J(cp));
  });

  await guard('LR28L14 job posts never link targets', async () => {
    const SN = 'LR28L14 (re-review N3) a job post is never a link target, whatever its words (/careers/erp-consultant on an ERP page)'; begin(SN); const check = mkCheck(SN);
    const lp = async (fn, args) => (await run('LP Kit', [{ json: { fn, args } }], { code: '_link_pick' }))[0].json.r;
    const pg = ['/careers/erp-consultant', '/careers', '/jobs/erp-developer', '/erp-consulting'].map(p => ({ url: W + p, title: '', http_status: 200, status_at: FRESH }));
    const r = await lp('pick', [{ keyword: 'erp consultant uae', pages: pg }]); const cp = r.candidates.map(c => c.path);
    check('no job post or careers page is offered; the ERP consulting page is', cp.includes('/erp-consulting') && !cp.some(p => /^\/(careers|jobs)/.test(p)), J(cp));
    const c2 = await lp('pick', [{ keyword: 'careers at erp works', pages: pg }]);
    check('not even for a search about careers', !c2.candidates.some(c => /^\/(careers|jobs)/.test(c.path)), J(c2.candidates.map(c => c.path)));
  });
};
