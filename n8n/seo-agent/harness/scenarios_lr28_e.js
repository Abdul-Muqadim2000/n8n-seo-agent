// LR28E1 .. LR28E6 (launch readiness 2026-11-28, devaicon.com "Issues-4.docx" #4; agent E, build section 212; private:
// ~/seo-agent-secrets/launch-readiness-2026-11-28/HANDOFF_E.md). On the anonymised facts of production (2026-11-27, content log 79, exec 19162):
//   * AI ranking (L06, "refresh the page that ranks") stored the folder page /capabilities/open-edx-services as the page for the question whose
//     search is "open edx customization services"; the Friday cadence started an ai_refresh of that page (existing_page_url, source "named");
//   * the run's page decision (Own Coverage (Run), SP.pageAction) improved the folder page as named; the last check (Originality Check,
//     DUP.targets) then found the child page /capabilities/open-edx-services/open-edx-development, whose title IS that search (4 of 4 words),
//     and held the finished page "Not ready: this website already has a page for the same search" (grade 59), a dead end for the client.
//   LR28E1  SP.pageAction + SP.searchHolder (the page Google shows most first, titles only as a tie-break): the folder page (22 impressions,
//           indexed) stays the page improved; the child (0, not indexed) is a weaker page of the search, named as advice
//   LR28E2  the real node Originality Check: the improve run is NOT held against the child (before: "Not ready, same search"), the child is advice
//   LR28E3  controls: a child Google shows more is improved instead; a ladder page holding its search keeps it; a 404 child is never a holder;
//           the app's copy (no DUP kit) decides as before
//   LR28E4  the real node Own Coverage (Run): an AI refresh AI ranking pointed at the HOME page improves the page that holds the search
//   LR28E5  Content Log Row records the page actually improved (search_page) and its own slug
//   LR28E7  content log 76 (anonymised techand.ai): improving a page with 838 impressions is not held against one with 559 (plan == hold)
//   LR28E9-12 review 2026-11-28 (H1 t5, H2 t3 / t4, M1 t1): a named / ladder page is kept; impressions for THIS search only; old rule when
//           the page improved is not a candidate
//   LR28E8  content log 78: our guide written for ANOTHER search ("crm service provider in uae") is never a holder for "dynamics crm partner in uae"
//   LR28E6  Page Finalize: when the client chooses "use this text as the new version of <the page the check found>", the final version updates
//           THAT page (address, slug, update line), not the page the run was first sent to (before: two addresses)
// Called from scenarios_v5.js (one line).
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const V5 = path.join(__dirname, '..', 'v5', 'code');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => { try { return JSON.stringify(x); } catch (e) { return String(x); } };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const EMPTY = [{ json: {} }];
  const SRC = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  // the kits as Own Coverage (Run) inlines them (section 212: DUP first), and as the app copies SP (no DUP)
  const KITS = SRC('_fit_gate.js') + '\n' + SRC('_ladder_rules.js') + '\n' + SRC('_site_pages.js');
  const K = (() => { try { return new Function(SRC('_dup_targets.js') + '\n' + KITS + '\nreturn { LRU, SP, DUP };')(); } catch (e) { console.log('   kit load failed: ' + e.message); return {}; } })();
  const KA = (() => { try { return new Function(KITS + '\nreturn { SP };')(); } catch (e) { return {}; } })();
  const { LRU, SP, DUP } = K;
  const D = 'https://lmsco.example';
  const HUB = D + '/capabilities/open-edx-services', DEV = HUB + '/open-edx-development', HOST = HUB + '/open-edx-hosting';
  const KW = 'open edx customization services';
  // the site's 54 inventory pages as production read them (seo_pages, brand renamed): [path, title, h1, impressions 28 d]
  const RAW = [["/","Lmsco - Value Driven Innovation Through Automation & AI","Value Driven Innovative Through Automation AI",59],["/whatwedo","What We Do | Lmsco","What We Do",15],["/capabilities/intelligent-systems-data","Intelligent Systems Data | Lmsco","Lmsco Capabilities",1],["/capabilities/application-software-development","Application Software Development | Lmsco","Lmsco Capabilities",1],["/capabilities/infrastructure-enterprise-systems","Infrastructure Enterprise Systems | Lmsco","Lmsco Capabilities",2],["/capabilities/consulting-transformation","Strategic Consulting Transformation | Lmsco | Lmsco","Lmsco Capabilities",27],["/capabilities/open-edx-services","Open edX Services | Lmsco","Lmsco Capabilities",22],["/industries","Industries We Serve | Lmsco","Industries We Serve",11],["/engagement-models","Engagement Models | Lmsco","Outsourcing, Dedicated Teams, or Augmentation \u2013 Choose What Brings You the Most Value at Lower Costs",1],["/insights","Insights Resources | Lmsco","Insights Resources",12],["/about-devaicon","About Lmsco - Our Mission, Vision Values | Lmsco","About Lmsco",15],["/careers","Careers at Lmsco - Join Our Innovation Team | Lmsco","Build Your Career with Lmsco",3],["/contact-us","Contact Us | Lmsco","Let s Talk Business",17],["/privacy","Privacy Policy | Lmsco","Privacy Policy",1],["/security","Security Policy | Lmsco","Security Policy",3],["/cookies","Cookie Policy | Lmsco","Cookie Policy",1],["/insights/agentic-ai","Agentic AI is Revolutionizing the Industries | Lmsco","Agentic AI is Revolutionizing the Industries",1],["/insights/data-sovereign-asset","Data is Going to Be Your New Sovereign Asset | Lmsco","Data is Going to Be Your New Sovereign Asset",16],["/insights/autonomous-ai-customer-service","How Customer Services Are Achieving Productivity with AI","How Customer Services Are Achieving Productivity with AI",15],["/insights/value-driven-innovation-automation","Value Driven Innovation through Automation | Lmsco","Value Driven Innovation through Automation",0],["/careers/senior-full-stack-developer","Senior Full Stack Developer Careers | Lmsco","Senior Full Stack Developer",0],["/careers/ai-ml-engineer","AI/ML Engineer Careers | Lmsco","AI/ML Engineer",0],["/careers/cloud-solutions-architect","Cloud Solutions Architect Careers | Lmsco","Cloud Solutions Architect",0],["/careers/data-engineer","Data Engineer Careers | Lmsco","Data Engineer",0],["/careers/product-manager","Product Manager Careers | Lmsco","Product Manager",0],["/careers/frontend-developer","Frontend Developer Careers | Lmsco","Frontend Developer",0],["/industries/bfsi","Banking & Financial Services Technology | Lmsco","Banking Financial Services Technology",1],["/capabilities/open-edx-services/open-edx-hosting","Managed Open edX Hosting Support | Lmsco","Managed Open edX Hosting",0],["/capabilities/open-edx-services/open-edx-development","Open edX Development Customization Services | Lmsco","Open edX Development Customization",0],["/insights/ai-in-industrial-automation","AI in Industrial Automation: A Practical Guide for Pakistan","AI in Industrial Automation: A Practical Guide for Manufacturers in Pakistan",209],["/ai-automation-services-pakistan","AI Automation Services in Pakistan | ISO 27001 | Lmsco","AI Automation Services in Pakistan for Enterprises and Growing Businesses",9],["/industries/public-sector","Public Sector Technology Solutions | Lmsco","Public Sector Technology Solutions",1],["/industries/hospitality","Tourism Hospitality Technology | Lmsco","Tourism Hospitality Technology",1],["/industries/manufacturing","Trading & Manufacturing Technology | Lmsco","Trading Manufacturing Technology",3],["/industries/retail","Retail Technology Solutions | Lmsco","Retail Technology Solutions",2],["/industries/professional-services","Professional Services Technology | Lmsco","Professional Services Technology",0],["/industries/nonprofit","Non-Profit Technology Solutions | Lmsco","Non-Profit Technology Solutions",1],["/industries/education","Education Training Technology | Lmsco","Education Training Technology",0],["/services/ai-development-companies","AI Development Companies in the UAE | Lmsco | Lmsco","AI Development Companies in the UAE",393],["/services/engagement-models","Engagement Models for Software Development | Lmsco","Engagement Models for Software Development",26],["/services/capabilities-application-software-development","Application & Software Development Services | Lmsco","Application Software Development Services",0],["/services/industries-bfsi","Banking & Financial Services Technology | Lmsco","Banking Financial Services Technology Solutions",0],["/services/ai-automation-services-pakistan","AI Automation Services in Pakistan | ISO 27001 | Lmsco","AI Automation Services in Pakistan for Enterprises and Growing Businesses",0],["/services/consulting-transformation-pakistan","Strategic Consulting Transformation in Pakistan | Lmsco","Strategic Consulting Transformation for Organisations in Pakistan",0],["/services/capabilities-consulting-transformation","Strategic Consulting Transformation | Lmsco | Lmsco","Strategic Consulting and Transformation for UAE Organisations",4],["/services/ai-app-development-companies","AI App Development Companies in the UAE | Lmsco","AI App Development Companies in the UAE",88],["/services/agentic-ai-development-in-uae","Agentic AI Development in UAE: From Pilot to Production","Agentic AI Development in the UAE: Agents Built Around Your Workflows",47],["/insights/choose-ai-automation-provider-uae","Choose an AI Automation Provider in the UAE: Scorecard","How to Choose an AI Automation Provider in the UAE: A Buyer s Scorecard",1],["/insights/custom-ai-solutions-uae","Custom AI Solutions UAE: Build vs Buy & Cost Guide","Custom AI Solutions UAE: A Buyer s Guide to Building AI Around Your Workflows",51],["/insights/ai-automation-services-uae","AI Automation Services in the UAE: Buyer&#x27;s Guide | Lmsco","AI Automation Services in the UAE: A Buyer s Guide for Organisations",0],["/insights/governed-vs-autonomous-ai-agents","Governed vs Autonomous AI Agents: Decision Guide | Lmsco","Governed vs Autonomous AI Agents: Which Is Safer for Your Organisation?",79],["/insights/ai-automation-cost-uae","AI Automation Cost UAE: Budgeting Your Build in AED","AI Automation Cost in the UAE: What Drives Your Budget in AED",0],["/services/ai-app-development-companies-2","AI App Development UAE: Arabic PDPL-Ready | Lmsco","AI App Development in the UAE: What It Involves, What Drives Cost and How to Start",0],["/services/software-development-in-dubai","Software Development in Dubai: Scope, Cost & Partner Guide","Software Development in Dubai: A Buyer&#x27;s Guide to Scope, Cost and Choosing a Partner",0]];
  // the site model keeps each page's Search Console queries, not the page total (SM.withPages): the folder page's one query, as production read it
  const QUERIES = { '/capabilities/open-edx-services': [{ query: 'open edx service provider in india', impressions: 3, clicks: 0, position: 49.3 }] };
  const PAGES = RAW.map(([p, t, h, i]) => ({ site_id: 'site_lmsco', url: D + p, title: t, h1: h, impressions: i, queries: QUERIES[p] || [], http_status: 200, status_at: '2026-11-26T10:45:31.907Z', source: 'sitemap' }));
  const base = (o) => ({ keyword: KW, market: 'United Arab Emirates', home: D, domain: 'lmsco.example', pages: clone(PAGES), logs: [], ladders: [], settings: [], source: 'ai', ...(o || {}) });
  // the late check's own call (Originality Check): skip the page improved, self = the ladder's planned address, self_aware, the run's market
  const late = (improved, o) => DUP.targets(KW, (o && o.pages) || PAGES, { skip: [improved], self: [(o && o.self) || ''], self_aware: true, market: 'United Arab Emirates' });

  const HOMEQ = 'open edx hosting providers';
  await guard('LR28E1 page decision', async () => {
    reset(); const SN = 'LR28E1 (content log 79) one holder rule: the folder page Google shows (22 impressions, indexed) stays the page improved; its child (0) is advice'; begin(SN); const check = mkCheck(SN);
    const pa = SP.pageAction(base({ existing_page_url: HUB }));
    check('the page improved stays the folder page /capabilities/open-edx-services (the page Google shows for this topic)', pa.action === 'improve' && pa.existing_url === HUB && pa.source === 'named' && !pa.search_page, J(pa));
    check('the decision carries the holder rule: kept = the folder page, the child is a weaker page of the same search', pa.search_holder && pa.search_holder.keep === HUB && pa.search_holder.below.includes(DEV) && /it is the page this run improves, and no other page of yours does better for this search/.test(pa.search_holder.keep_why), J(pa.search_holder));
    check('no redirect is asked between the folder page and its child (another page, not a copy)', !pa.moved && !(pa.consolidate || []).some(c => [c.from, c.to].includes(DEV)), J(pa.consolidate));
  });

  await guard('LR28E2 plan == hold', async () => {
    reset(); const SN = 'LR28E2 the real node Originality Check: the improve run of the folder page is not held against its child page (plan and hold agree)'; begin(SN); const check = mkCheck(SN);
    const before = late(HUB);
    check('the title rule alone (production) names the child as "the same search" (the defect reproduced)', before.targets.length === 1 && before.targets[0].url === DEV, J(before.targets));
    const draft = '# Open edX Customization Services for UAE Organisations\n\n' + Array.from({ length: 40 }, (_, i) => 'Our team builds custom themes, plugins and integrations for learning platform number ' + i + ' with care and testing.').join('\n\n');
    const oc = (await run('Originality Check', [{ json: { keyword: KW, domain: 'lmsco.example', country: 'United Arab Emirates', existing_page_url: HUB, existing_page: { url: HUB, source: 'provided' }, output: draft,
      content_qa: { warnings: [] }, site_model: { domain: 'lmsco.example', home: D, pages: clone(PAGES) }, ai_target: { question: 'Which Open edX service companies in the UAE offer custom theme and plugin development?', kind: 'refresh' } } }]))[0].json;
    const O = (oc.content_qa || {}).originality || {};
    check('no duplicate target: the run is not held "Not ready, same search" (before: the child page)', Array.isArray(O.duplicate_targets) && O.duplicate_targets.length === 0, J(O.duplicate_targets));
    check('the child is advice: link it from the page, or merge it later (never a hold)', (O.duplicate_advice || []).some(x => x.url === DEV && x.why === 'weaker_same_search') && (oc.content_qa.warnings || []).some(w => /Your website also has https:\/\/lmsco\.example\/capabilities\/open-edx-services\/open-edx-development for this search/.test(w) && !/[—–…]/.test(w)), J({ adv: O.duplicate_advice, w: oc.content_qa.warnings }));
  });

  await guard('LR28E3 controls', async () => {
    reset(); const SN = 'LR28E3 controls: a child Google shows more takes the improvement; a ladder page keeps its search; a 404 child is never a holder; the app copy is unchanged'; begin(SN); const check = mkCheck(SN);
    const DEVQ = PAGES.map(p => p.url === DEV ? { ...p, queries: [{ query: KW, impressions: 140, clicks: 2, position: 18 }] } : p);
    const more = SP.pageAction(base({ existing_page_url: HUB, pages: DEVQ, automatic: true }));
    check('an automatic run: a child page Google shows more FOR THIS SEARCH (140 vs 0) is the page improved, at its own address, with the reason', more.existing_url === DEV && more.source === 'search_page' && more.search_page && more.search_page.from === HUB
      && /\/capabilities\/open-edx-services\/open-edx-development is your page for this search \(Google shows it for this search: 140 impressions in 28 days, 0 for \/capabilities\/open-edx-services\)/.test(more.why) && !/[—–…]/.test(more.why), J(more));
    const named = SP.pageAction(base({ existing_page_url: HUB, pages: DEVQ, automatic: false }));
    check('review H2: the same data with a page a person named: the named page is kept (the decision never changes under the client)', named.existing_url === HUB && named.source === 'named' && !named.search_page, J(named));
    const own = SP.pageAction(base({ keyword: 'open edx services', existing_page_url: HUB }));
    check('"open edx services" (the folder page\'s own search) improves the folder page', own.existing_url === HUB && own.source === 'named', J(own));
    const app = KA.SP ? KA.SP.pageAction(base({ existing_page_url: HUB, pages: DEVQ, automatic: true })) : null;
    check('the app\'s copy (no DUP kit in scope) decides as before: the named page', app && app.existing_url === HUB && app.source === 'named', J(app));
    const twin = PAGES.concat([{ site_id: 'site_lmsco', url: D + '/services/open-edx-customization-services', title: 'Open edX Customization Services | Lmsco', h1: 'Open edX Customization Services', impressions: 0, http_status: 200, status_at: '2026-11-26T10:45:31.907Z', source: 'sitemap' }]);
    const ladT = [{ ladder_id: 'lad_y', keyword: KW, rung: 2, page_no: 1, status: 'published', target_url: D + '/services/open-edx-customization-services', page_exists: true, country: 'United Arab Emirates' }];
    const keepL = SP.pageAction(base({ pages: twin, ladders: ladT, ladder_id: 'lad_y', ladder_rung: 2, ladder_target_url: D + '/services/open-edx-customization-services', source: '' }));
    check('a ladder page whose own address holds the search keeps it (the child with the same words and no impressions never takes it)', keepL.existing_url === D + '/services/open-edx-customization-services' && keepL.source === 'ladder', J(keepL));
    const gone = SP.pageAction(base({ existing_page_url: HUB, automatic: true, pages: DEVQ.map(p => p.url === DEV ? { ...p, http_status: 404, status_at: new Date(Date.now() - 864e5).toISOString() } : p) }));
    check('a child page that answers 404 is never the page improved (the folder page stays)', gone.existing_url === HUB, J(gone));
  });

  // the home page named for a question (devaicon targets 38 / 39, techand 20 on production): the dedicated page for the search holds it
  const GUIDE = D + '/insights/open-edx-hosting-providers';
  const PAGES_H = PAGES.concat([{ site_id: 'site_lmsco', url: GUIDE, title: 'Open edX Hosting Providers: How to Choose | Lmsco', h1: 'Open edX Hosting Providers: How to Choose', impressions: 12, http_status: 200, status_at: '2026-11-26T10:45:31.907Z', source: 'sitemap' }]);
  await guard('LR28E4 Own Coverage (Run)', async () => {
    reset(); const SN = 'LR28E4 the real node Own Coverage (Run): an AI refresh pointed at the HOME page improves the page that holds the search'; begin(SN); const check = mkCheck(SN);
    mock('Prepare Keyword Run', [{ json: { keyword: HOMEQ, domain: 'lmsco.example', country: 'United Arab Emirates', include_content: true, mode: 'keyword', client_ip: 'cadence:site_lmsco',
      existing_page_url: D + '/', ai_target: { question: 'Who hosts Open edX in the UAE?', kind: 'refresh' }, site_model: { domain: 'lmsco.example', home: D, pages: clone(PAGES_H) } } }]);
    mock('Load Ladders (Run)', EMPTY); mock('Load Ladder Settings (Run)', EMPTY); mock('Load Drafts (Run)', EMPTY);
    const out = (await run('Own Coverage (Run)', EMPTY))[0].json;
    check('existing_page_url is the guide for the search, source search_page, the home page kept as the planned one (before: the home page)',
      out.existing_page_url === GUIDE && out.existing_page_source === 'search_page' && out.existing_page_planned === D + '/' && out.page_action && out.page_action.source === 'search_page', J({ e: out.existing_page_url, s: out.existing_page_source, p: out.existing_page_planned, pa: out.page_action && out.page_action.why }));
  });

  await guard('LR28E5 Content Log Row', async () => {
    reset(); const SN = 'LR28E5 Content Log Row records the page actually improved (the guide for the search, search_page), not the home page the cadence named'; begin(SN); const check = mkCheck(SN);
    const pa = SP.pageAction(base({ keyword: HOMEQ, existing_page_url: D + '/', pages: clone(PAGES_H) }));
    mock('Normalize Input', [{ json: { domain: 'lmsco.example', keyword: HOMEQ, request_id: 'cad_20261127_lmsco_1', client_ip: 'cadence:site_lmsco', existing_page_url: D + '/', page_type: 'Guide', ai_target: { question: 'q', kind: 'refresh', target_id: 'ait_x' } } }]);
    mock('Own Coverage (Run)', [{ json: { page_action: { ...pa, applied: true } } }]);
    mock('Blog Package', [{ json: { article_meta: { slug: 'open-edx-hosting-providers', update: { url: GUIDE, path: '/insights/open-edx-hosting-providers', slug: 'open-edx-hosting-providers' }, title: 'Open edX Hosting Providers | Lmsco' }, article_html: '<p>x</p>', page_markdown: 'x' } }]);
    mock('Load Content Log (Run)', [{ json: { site_id: 'site_lmsco', domain: 'lmsco.example', keyword: HOMEQ, source: 'ai_refresh', existing_page_url: D + '/', request_id: 'cad_20261127_lmsco_1', status: 'started', id: 79 } }]);
    mock('Parse Verdict', EMPTY);
    const row = (await run('Content Log Row', EMPTY))[0].json;
    check('the row says the guide was improved, decided by the holder rule, with its own slug (before: the home page the cadence named, "named")',
      row.existing_page_url === GUIDE && row.existing_page_source === 'search_page' && row.planned_slug === 'open-edx-hosting-providers', J({ e: row.existing_page_url, s: row.existing_page_source, slug: row.planned_slug, skip: row.skip, reason: row.reason }));
  });

  await guard('LR28E6 finalize update elsewhere', async () => {
    reset(); const SN = 'LR28E6 Page Finalize: "use this text as the new version of <the page the check found>" updates that page, one address everywhere'; begin(SN); const check = mkCheck(SN);
    const R = require('./replay')(H);
    const F36 = R.load('replay_3336.json.gz');
    const BODY0 = F36.nodes['Finalize Webhook']['0'].items[0].json.body;
    const update = { url: HUB, path: '/capabilities/open-edx-services', slug: 'open-edx-services', previous_title: 'Open edX Services | Lmsco', previous_h1: 'Lmsco Capabilities', owner_search: KW };
    const dupText = 'This website already has a page for the same search: ' + DEV + '. Publish this text as an update of that page, or tell us how the new page differs';
    const gating = { qa_blocking: [{ code: 'duplicate_page', tier: 'hard', text: dupText, urls: [DEV] }], duplicate_targets: [{ url: DEV, title: 'Open edX Development Customization Services | Lmsco', keyword_words_shared_pct: 100 }],
      verdict: null, score: null, score_withheld: false, page_type: 'Service Page', verdict_acknowledged: false, copied_passages: [], content_request_id: 'cad_20261127_lmsco_1', length_points: null, update };
    const body = { ...clone(BODY0), domain: 'lmsco.example', answers: [], grade_only: false, page_run: gating, duplicate_decision: { choice: 'update', url: DEV } };
    delete body.grade_live; delete body.live_read;
    delete store['Finalize Editor'];
    const lp = await run('Live Read Plan', [{ json: { body, headers: {} } }], { code: 'Finalize__Live_Read_Plan' }); mock('Live Read Plan', lp);
    const dp = await run('Duplicate Status Plan', lp, { code: 'Finalize__Duplicate_Status_Plan' });
    const pb = await run('Parse Brief', dp, { code: 'Finalize__Parse_Brief' });
    check('Parse Brief takes the client\'s choice (update of the page the check found)', pb[0].json.ok && pb[0].json.prc && pb[0].json.prc.duplicate_decision && pb[0].json.prc.duplicate_decision.choice === 'update', J(pb[0].json.errors || (pb[0].json.prc || {}).duplicate_decision));
    if (!pb[0].json.ok) return;
    mock('Parse Brief', pb); mock('Finalize Plan', pb);
    const ap = await run('Finalize Apply', pb, { code: 'Finalize__Finalize_Apply' });
    const mg = await run('Finalize Merge', ap, { code: 'Finalize__Finalize_Merge' });
    const qa = await run('Content QA', mg, { code: 'Finalize__Content_QA' });
    const oc = await run('Originality Check', qa, { code: 'Finalize__Originality_Check' });
    const vd = await run('Finalize Verdict', oc, { code: 'Finalize__Finalize_Verdict' });
    const B = vd[0].json.body || {}; const M = B.meta || {};
    check('the duplicate blocker is resolved by the choice, not kept open', !(B.page_run && (B.page_run.kept_open || []).includes('duplicate_page')) && (B.page_run.resolved || []).includes('duplicate_page'), J(B.page_run));
    check('the final version updates the child page: address, path, slug, update line (before: the folder page while the note said the child)',
      M.target_url === DEV && M.path === '/capabilities/open-edx-services/open-edx-development' && M.slug === 'open-edx-development' && B.update && B.update.url === DEV
      && M.update_line === 'This is a new version of ' + DEV + '. Replace that page\'s text; do not create a new page.', J(M));
    // the client's own words: "an option to make it as an improved version" of the existing page: the page this text was written for
    reset(); delete store['Finalize Editor'];
    const body2 = { ...body, duplicate_decision: { choice: 'update', url: HUB } };
    const lp2 = await run('Live Read Plan', [{ json: { body: body2, headers: {} } }], { code: 'Finalize__Live_Read_Plan' }); mock('Live Read Plan', lp2);
    const pb2 = await run('Parse Brief', await run('Duplicate Status Plan', lp2, { code: 'Finalize__Duplicate_Status_Plan' }), { code: 'Finalize__Parse_Brief' });
    check('Parse Brief takes "the new version of the page it was written for" (before: refused, the address was not one the check found)', pb2[0].json.ok && pb2[0].json.prc.duplicate_decision.url === HUB, J(pb2[0].json.errors));
    if (!pb2[0].json.ok) return;
    mock('Parse Brief', pb2); mock('Finalize Plan', pb2);
    const vd2 = await run('Finalize Verdict', await run('Originality Check', await run('Content QA', await run('Finalize Merge', await run('Finalize Apply', pb2, { code: 'Finalize__Finalize_Apply' }), { code: 'Finalize__Finalize_Merge' }), { code: 'Finalize__Content_QA' }), { code: 'Finalize__Originality_Check' }), { code: 'Finalize__Finalize_Verdict' });
    const B2 = vd2[0].json.body || {};
    check('the hold is resolved and the final version updates the folder page it was written for', (B2.page_run.resolved || []).includes('duplicate_page') && B2.meta.target_url === HUB && B2.update && B2.update.url === HUB, J({ r: B2.page_run, m: B2.meta }));
  });
  // ---- content logs 76 / 78 (techand.ai, anonymised): two improve runs held against another page ----
  const E = 'https://erpco.example';
  const FO = E + '/dynamics-365-finance-and-operations-uae', ROLL = E + '/d365-finance-operations-implementation-rollout-uae', CRM = E + '/dynamics-365-crm-uae', GUIDE_CRM = E + '/insights/dynamics-365-crm-uae';
  const pg = (u, t, h, i) => ({ site_id: 'site_erpco', url: u, title: t, h1: h, impressions: i, http_status: 200, status_at: '2026-11-25T10:45:31.590Z', source: 'sitemap' });
  const FILL = ['/about', '/contact', '/insights', '/careers', '/dynamics-365-business-central-uae', '/e-invoicing-uae', '/dynamics-365-cloud-migration-uae', '/insights/dynamics-erp-cost-uae', '/insights/is-microsoft-dynamics-365-an-erp-system', '/privacy']
    .map(p => pg(E + p, p.replace(/[\/-]+/g, ' ').trim() + ' | Erpco', '', 3));
  const EP = FILL.concat([pg(FO, 'Dynamics 365 Finance & Operations UAE | Erpco', 'Microsoft Dynamics 365 Finance Operations Partner in UAE', 838),
    pg(ROLL, 'D365 Implementation & Rollout UAE | Microsoft Partner', 'Dynamics 365 Finance Operations Implementation Rollout Services', 559),
    pg(CRM, 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Erpco', 'Dynamics 365 CRM Services in Dubai and the UAE', 756),
    pg(GUIDE_CRM, 'CRM Service Provider in UAE: How to Choose | Erpco', 'CRM Service Provider in the UAE: How to Choose the Right Partner', 1291)]);
  const eBase = (o) => ({ market: 'United Arab Emirates', home: E, domain: 'erpco.example', pages: clone(EP), logs: [], ladders: [], settings: [], ...(o || {}) });
  const eLate = (kw, improved, o) => { const dt = DUP.targets(kw, EP, { skip: [improved], self: [(o && o.self) || ''], self_aware: true, market: 'United Arab Emirates' });
    const sh = SP.searchHolder({ keyword: kw, improving: improved, targets: dt.targets, self: [(o && o.self) || ''].filter(Boolean), pages: EP, logs: (o && o.logs) || [], ladders: (o && o.ladders) || [], market: 'United Arab Emirates', source: (o && o.source) || '' });
    return { title: dt.targets.map(t => t.url), hold: dt.targets.filter(t => sh.above.some(c => LRU.urlKey(c.url) === LRU.urlKey(t.url))).map(t => t.url), sh }; };

  await guard('LR28E7 content log 76', async () => {
    reset(); const SN = 'LR28E7 (content log 76) improving the page Google shows most (838) is not held against a page with 559 impressions'; begin(SN); const check = mkCheck(SN);
    const KW76 = 'finance & operations implementation uae';
    const r = eLate(KW76, FO);
    check('the title rule alone names the rollout page (the production hold, reproduced)', r.title.includes(ROLL), J(r.title));
    check('the holder rule keeps the page improved (838 vs 559): no hold, the rollout page is advice', r.hold.length === 0 && r.sh.keep === FO && r.sh.below.some(c => c.url === ROLL), J(r));
    const pa = SP.pageAction(eBase({ keyword: KW76, existing_page_url: FO, source: '' }));
    check('the plan improves the same page (plan == hold)', pa.existing_url === FO && !pa.search_page, J(pa));
  });

  await guard('LR28E8 content log 78', async () => {
    reset(); const SN = 'LR28E8 (content log 78) our guide written for "crm service provider in uae" is another search: never a hold or a switch for "dynamics crm partner in uae"'; begin(SN); const check = mkCheck(SN);
    const KW78 = 'dynamics crm partner in uae';
    const logs = [{ site_id: 'site_erpco', domain: 'erpco.example', keyword: 'crm service provider in uae', source: 'ai_answer', status: 'published', published_url: GUIDE_CRM, published_at: '2026-11-12T09:00:00.000Z', existing_page_url: '' }];
    const ladders = [{ ladder_id: 'lad_z', keyword: KW78, rung: 3, page_no: 2, status: 'planned', target_url: CRM, page_exists: true, country: 'United Arab Emirates' }];
    const r = eLate(KW78, CRM, { logs, ladders, self: CRM });
    check('the title rule alone names our guide (the production hold, reproduced)', r.title.includes(GUIDE_CRM), J(r.title));
    check('the holder rule: the guide belongs to "crm service provider in uae", another search: no hold (before: Not ready, same search)', r.hold.length === 0 && r.sh.other_search.some(x => x.url === GUIDE_CRM && x.search === 'crm service provider in uae'), J(r));
    const pa = SP.pageAction(eBase({ keyword: KW78, existing_page_url: CRM, logs, ladders, ladder_id: 'lad_z', ladder_rung: 3, ladder_target_url: CRM, source: '' }));
    check('the plan improves the CRM service page, never our guide of the other search (1,291 impressions or not)', pa.existing_url === CRM && !pa.search_page, J(pa));
  });
  // ---- independent review 2026-11-28 (REVIEW.md H1 / H2 / M1; probes t1, t3, t4, t5): the decision never changes under the client ----
  const X = 'https://www.x.example', NOW = new Date().toISOString();
  const xp = (u, t, q) => ({ url: X + u, title: t, http_status: 200, status_at: NOW, ...(q ? { queries: q } : {}) });
  const xBase = (o) => ({ market: 'AE', home: X, domain: 'x.example', logs: [], ladders: [], settings: [], ...(o || {}) });
  const xHold = (kw, improved, pages, o) => { const dt = DUP.targets(kw, pages, { skip: [improved], self: [(o && o.self) || ''], self_aware: true, market: 'AE' });
    const sh = SP.searchHolder({ keyword: kw, improving: improved, targets: dt.targets, self: [(o && o.self) || ''].filter(Boolean), pages, logs: (o && o.logs) || [], ladders: (o && o.ladders) || [], market: 'AE' });
    return { dt: dt.targets.map(t => t.url), sh, hold: sh.improving_candidate ? sh.above.map(c => c.url) : dt.targets.map(t => t.url) }; };

  await guard('LR28E9 review t5', async () => {
    reset(); const SN = 'LR28E9 (review H1, t5) no impressions anywhere: the page the client named keeps the improvement; its own title match counts'; begin(SN); const check = mkCheck(SN);
    const pages = [xp('/', 'Home'), xp('/crm-implementation-uae', 'CRM Implementation UAE'), xp('/blog/crm-implementation-uae-checklist', 'CRM Implementation UAE checklist for 2026')];
    for (const automatic of [false, true]) { const pa = SP.pageAction(xBase({ keyword: 'crm implementation uae', existing_page_url: X + '/crm-implementation-uae', pages, automatic }));
      check('automatic ' + automatic + ': the named page /crm-implementation-uae is improved (before: the blog checklist was rewritten)', pa.existing_url === X + '/crm-implementation-uae' && !pa.search_page, J(pa)); }
    const h = xHold('crm implementation uae', X + '/crm-implementation-uae', pages);
    check('the last check does not hold it (the blog post is a weaker page of the search: advice)', h.hold.length === 0 && h.sh.below.some(c => c.url === X + '/blog/crm-implementation-uae-checklist'), J(h));
  });

  await guard('LR28E10 review t3', async () => {
    reset(); const SN = 'LR28E10 (review H2, t3) impressions count for THIS search only: a guide with 300 impressions for "what is crm" never takes the page for "crm implementation uae"'; begin(SN); const check = mkCheck(SN);
    const pages = [xp('/', 'Home'), xp('/services/crm-implementation', 'CRM Implementation Services UAE', [{ query: 'crm implementation uae', impressions: 5 }]), xp('/insights/crm-implementation-uae-guide', 'CRM Implementation in UAE: a guide', [{ query: 'what is crm', impressions: 300 }])];
    for (const automatic of [false, true]) { const pa = SP.pageAction(xBase({ keyword: 'crm implementation uae', existing_page_url: X + '/services/crm-implementation', pages, automatic }));
      check('automatic ' + automatic + ': the service page stays the page improved (before: the guide, "Google shows it most")', pa.existing_url === X + '/services/crm-implementation' && !pa.search_page, J(pa)); }
    const h = xHold('crm implementation uae', X + '/services/crm-implementation', pages);
    check('the last check does not hold it: the guide gets no impressions for this search', h.hold.length === 0, J(h));
  });

  await guard('LR28E11 review t4', async () => {
    reset(); const SN = 'LR28E11 (review H2, t4) the ladder\'s own published rung page keeps its improvement; the ladder target never moves to the client\'s page'; begin(SN); const check = mkCheck(SN);
    const T = X + '/erp-implementation-uae';
    const pages = [xp('/', 'Home'), xp('/erp-implementation-uae', 'ERP Implementation in UAE'), xp('/services/erp-implementation', 'ERP Implementation Services UAE | X', [{ query: 'erp implementation', impressions: 40 }])];
    const ladders = [{ ladder_id: 'L1', keyword: 'erp implementation uae', rung: 2, page_no: 2, target_url: T, status: 'published', page_exists: true, head_keyword: 'erp uae', country: 'AE' },
      { ladder_id: 'L1', keyword: 'erp uae', rung: 4, page_no: 1, target_url: X + '/erp-uae', status: 'planned', head_keyword: 'erp uae', country: 'AE' }];
    const logs = [{ keyword: 'erp implementation uae', status: 'published', published_url: T, published_at: '2026-11-20T00:00:00Z', ladder_id: 'L1', request_id: 'r1' }];
    const pa = SP.pageAction(xBase({ keyword: 'erp implementation uae', ladder_id: 'L1', ladder_rung: 2, ladder_target_url: T, pages, logs, ladders, automatic: true }));
    check('the rung page /erp-implementation-uae is improved, never the client\'s service page (before: /services/erp-implementation, target moved)', pa.existing_url === T && pa.url === T && !pa.search_page, J(pa));
  });

  await guard('LR28E12 review t1', async () => {
    reset(); const SN = 'LR28E12 (review M1, t1) the page improved is not a candidate (home page, a redirected /ai): the last check keeps its old rule, never drops every duplicate'; begin(SN); const check = mkCheck(SN);
    const KW1 = 'open edx customization services';
    const pages = [xp('/', 'X home Open edX services'), xp('/open-edx-customization-services', 'Open edX Customization Services'), xp('/ai', 'AI services')];
    const hHome = xHold(KW1, X + '/', pages);
    check('improving the home page: the full-title page still holds (before: no hold, no advice)', hHome.sh.improving_candidate === false && hHome.hold.includes(X + '/open-edx-customization-services'), J(hHome));
    const p2 = pages.map(p => p.url === X + '/ai' ? { ...p, http_status: 301, status_at: NOW } : p);
    const hAi = xHold(KW1, X + '/ai', p2);
    check('improving a redirected /ai: the full-title page still holds', hAi.sh.improving_candidate === false && hAi.hold.includes(X + '/open-edx-customization-services'), J(hAi));
    const draft = '# Open edX Customization Services\n\n' + Array.from({ length: 40 }, (_, i) => 'We build custom themes and plugins for learning platform number ' + i + ' with care and tests.').join('\n\n');
    const oc = (await run('Originality Check', [{ json: { keyword: KW1, domain: 'x.example', country: 'United Arab Emirates', existing_page_url: X + '/', existing_page: { url: X + '/', source: 'provided' }, output: draft,
      content_qa: { warnings: [] }, site_model: { domain: 'x.example', home: X, pages: clone(pages) } } }]))[0].json;
    const O = (oc.content_qa || {}).originality || {};
    check('the real node Originality Check: the home-page run is held on the full-title page (the old rule)', (O.duplicate_targets || []).some(t => t.url === X + '/open-edx-customization-services'), J(O.duplicate_targets));
  });
  await guard('LR28E13 re-review r1', async () => {
    reset(); const SN = 'LR28E13 (re-review N1, r1) a one-word search after the country words ("crm uae"): a blog post with 500 impressions for "what is crm software" is not stronger for it'; begin(SN); const check = mkCheck(SN);
    const pages = [xp('/a', 'CRM UAE', []), xp('/blog/what-is-crm', 'What is CRM UAE', [{ query: 'what is crm software', impressions: 500 }])];
    const pa = SP.pageAction(xBase({ keyword: 'crm uae', existing_page_url: X + '/a', pages, automatic: true }));
    check('the automatic run keeps /a (before: moved to /blog/what-is-crm on 500 impressions for another search)', pa.existing_url === X + '/a' && !pa.search_page, J(pa));
    const pages2 = [xp('/a', 'CRM UAE', []), xp('/blog/what-is-crm', 'What is CRM UAE', [{ query: 'crm', impressions: 60 }, { query: 'crm uae', impressions: 40 }])];
    const pa2 = SP.pageAction(xBase({ keyword: 'crm uae', existing_page_url: X + '/a', pages: pages2, automatic: true }));
    check('control: impressions for the search itself ("crm uae", "crm") still count: the automatic run moves to the stronger page', pa2.existing_url === X + '/blog/what-is-crm' && pa2.source === 'search_page' && /100 impressions/.test(pa2.why), J(pa2));
  });
};
