// LR28E1 .. LR28E6 (launch readiness 2026-11-28, devaicon.com "Issues-4.docx" #4; agent E, build section 212; private:
// ~/seo-agent-secrets/launch-readiness-2026-11-28/HANDOFF_E.md). On the anonymised facts of production (2026-11-27, content log 79, exec 19162):
//   * AI ranking (L06, "refresh the page that ranks") stored the folder page /capabilities/open-edx-services as the page for the question whose
//     search is "open edx customization services"; the Friday cadence started an ai_refresh of that page (existing_page_url, source "named");
//   * the run's page decision (Own Coverage (Run), SP.pageAction) improved the folder page as named; the last check (Originality Check,
//     DUP.targets) then found the child page /capabilities/open-edx-services/open-edx-development, whose title IS that search (4 of 4 words),
//     and held the finished page "Not ready: this website already has a page for the same search" (grade 59), a dead end for the client.
//   LR28E1  SP.pageAction with the last check's rule: the named folder page gives way to the child page for this search (fails before: folder)
//   LR28E2  plan and hold agree: the late check, skipping the page decided on, finds no duplicate (before: the child)
//   LR28E3  controls: the folder page's own search stays on the folder page; a child another search owns is never taken; without the kit
//           (the app's copy) nothing changes; a ladder page whose own address holds the search keeps it
//   LR28E4  the real node Own Coverage (Run): the run carries the child as its existing page (source search_page) and the folder page as planned
//   LR28E5  Content Log Row records the page actually improved (the child, source search_page), not the folder page the cadence named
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
  const PAGES = RAW.map(([p, t, h, i]) => ({ site_id: 'site_lmsco', url: D + p, title: t, h1: h, impressions: i, http_status: 200, status_at: '2026-11-26T10:45:31.907Z', source: 'sitemap' }));
  const base = (o) => ({ keyword: KW, market: 'United Arab Emirates', home: D, domain: 'lmsco.example', pages: clone(PAGES), logs: [], ladders: [], settings: [], source: 'ai', ...(o || {}) });
  // the late check's own call (Originality Check): skip the page improved, self = the ladder's planned address, self_aware, the run's market
  const late = (improved, o) => DUP.targets(KW, (o && o.pages) || PAGES, { skip: [improved], self: [(o && o.self) || ''], self_aware: true, market: 'United Arab Emirates' });

  await guard('LR28E1 page decision', async () => {
    reset(); const SN = 'LR28E1 (content log 79) SP.pageAction: an AI refresh named for the folder page improves the child page that holds the search, at its own address'; begin(SN); const check = mkCheck(SN);
    const pa = SP.pageAction(base({ existing_page_url: HUB }));
    check('the page improved is the child page for "open edx customization services" (before: the folder page /capabilities/open-edx-services)', pa.action === 'improve' && pa.existing_url === DEV && pa.url === DEV, J(pa));
    check('the decision says which page was named, which one holds the search and why, in plain words', pa.source === 'search_page' && pa.search_page && pa.search_page.from === HUB && pa.search_page.to === DEV
      && /\/capabilities\/open-edx-services\/open-edx-development is your page for this search/.test(pa.why) && /\/capabilities\/open-edx-services stays as it is/.test(pa.why) && !/[—–…“”]/.test(pa.why), J(pa));
    check('no redirect is asked between the folder page and its child (another page, not a copy)', !pa.moved && !(pa.consolidate || []).some(c => [c.from, c.to].includes(HUB)), J(pa.consolidate));
  });

  await guard('LR28E2 plan == hold', async () => {
    reset(); const SN = 'LR28E2 plan and hold agree on the same rows: the last check finds no other page for the search once the decision is used'; begin(SN); const check = mkCheck(SN);
    const before = late(HUB);
    check('production (the folder page improved): the last check holds it against the child page (the defect reproduced)', before.targets.length === 1 && before.targets[0].url === DEV, J(before.targets));
    const pa = SP.pageAction(base({ existing_page_url: HUB }));
    const after = late(pa.existing_url);
    check('with the page decision: no page of the site holds the search beside the page improved (no "Not ready" dead end)', after.targets.length === 0, J(after.targets));
  });

  await guard('LR28E3 controls', async () => {
    reset(); const SN = 'LR28E3 controls: the folder page keeps its own search; a page another search owns is never taken; the app copy without the kit is unchanged'; begin(SN); const check = mkCheck(SN);
    const own = SP.pageAction(base({ keyword: 'open edx services', existing_page_url: HUB }));
    check('"open edx services" (the folder page\'s own search) still improves the folder page', own.existing_url === HUB && own.source === 'named', J(own));
    const lad = [{ ladder_id: 'lad_x', keyword: 'open edx development', rung: 4, page_no: 1, status: 'published', target_url: DEV, page_exists: true, country: 'United Arab Emirates' }];
    const owned = SP.pageAction(base({ existing_page_url: HUB, ladders: lad, source: '' }));
    check('a child page a ladder holds for another search is not taken for a search run (the named page stays)', owned.existing_url !== DEV, J(owned));
    const app = KA.SP ? KA.SP.pageAction(base({ existing_page_url: HUB })) : null;
    check('the app\'s copy (no DUP kit in scope) decides as before: the named page', app && app.existing_url === HUB && app.source === 'named', J(app));
    const exact = SP.pageAction(base({ existing_page_url: DEV }));
    check('a run named for the child page keeps it', exact.existing_url === DEV && exact.source === 'named' && !exact.search_page, J(exact));
    // devaicon ladder row 39 (anonymised): the ladder's planned page and a twin carry the same title; the rule lists the ladder's own page as
    // `self`, so the run keeps the ladder's page (the two-page step is the consolidation's, not a silent switch)
    const twin = PAGES.concat([{ site_id: 'site_lmsco', url: D + '/services/open-edx-customization-services', title: 'Open edX Customization Services | Lmsco', h1: 'Open edX Customization Services', impressions: 0, http_status: 200, status_at: '2026-11-26T10:45:31.907Z', source: 'sitemap' }]);
    const ladT = [{ ladder_id: 'lad_y', keyword: KW, rung: 2, page_no: 1, status: 'published', target_url: D + '/services/open-edx-customization-services', page_exists: true, country: 'United Arab Emirates' }];
    const keepL = SP.pageAction(base({ pages: twin, ladders: ladT, ladder_id: 'lad_y', ladder_rung: 2, ladder_target_url: D + '/services/open-edx-customization-services', source: '' }));
    check('a ladder page whose own address holds the search keeps it (never switched to a twin with the same words)', keepL.existing_url === D + '/services/open-edx-customization-services' && keepL.source === 'ladder', J(keepL));
    const gone = SP.pageAction(base({ existing_page_url: HUB, pages: PAGES.map(p => p.url === DEV ? { ...p, http_status: 404, status_at: new Date(Date.now() - 864e5).toISOString() } : p) }));
    check('a child page that answers 404 is never the page improved (the folder page stays)', gone.existing_url === HUB, J(gone));
  });

  await guard('LR28E4 Own Coverage (Run)', async () => {
    reset(); const SN = 'LR28E4 the real node Own Coverage (Run): the cadence run for the folder page carries the child page as the page it improves'; begin(SN); const check = mkCheck(SN);
    mock('Prepare Keyword Run', [{ json: { keyword: KW, domain: 'lmsco.example', country: 'United Arab Emirates', include_content: true, mode: 'keyword', client_ip: 'cadence:site_lmsco',
      existing_page_url: HUB, ai_target: { question: 'Which Open edX service companies in the UAE offer custom theme and plugin development?', kind: 'refresh' },
      site_model: { domain: 'lmsco.example', home: D, pages: clone(PAGES) } } }]);
    mock('Load Ladders (Run)', EMPTY); mock('Load Ladder Settings (Run)', EMPTY); mock('Load Drafts (Run)', EMPTY);
    const out = (await run('Own Coverage (Run)', EMPTY))[0].json;
    check('existing_page_url is the child page, source search_page, the folder page kept as the planned one (before: the folder page, source named)',
      out.existing_page_url === DEV && out.existing_page_source === 'search_page' && out.existing_page_planned === HUB && out.page_action && out.page_action.source === 'search_page', J({ e: out.existing_page_url, s: out.existing_page_source, p: out.existing_page_planned, pa: out.page_action && out.page_action.why }));
    store['Own Coverage (Run)'] = [{ json: out }];
  });

  await guard('LR28E5 Content Log Row', async () => {
    reset(); const SN = 'LR28E5 Content Log Row records the page actually improved (the child page, search_page) and its own slug'; begin(SN); const check = mkCheck(SN);
    const pa = SP.pageAction(base({ existing_page_url: HUB }));
    mock('Normalize Input', [{ json: { domain: 'lmsco.example', keyword: KW, request_id: 'cad_20261127_lmsco_1', client_ip: 'cadence:site_lmsco', existing_page_url: HUB, page_type: 'Service Page', ai_target: { question: 'q', kind: 'refresh', target_id: 'ait_x' } } }]);
    mock('Own Coverage (Run)', [{ json: { page_action: { ...pa, applied: true } } }]);
    mock('Blog Package', [{ json: { article_meta: { slug: 'open-edx-development', update: { url: DEV, path: '/capabilities/open-edx-services/open-edx-development', slug: 'open-edx-development' }, title: 'Open edX Customization Services | Lmsco' }, article_html: '<p>x</p>', page_markdown: 'x' } }]);
    mock('Load Content Log (Run)', [{ json: { site_id: 'site_lmsco', domain: 'lmsco.example', keyword: KW, source: 'ai_refresh', existing_page_url: HUB, request_id: 'cad_20261127_lmsco_1', status: 'started', id: 79 } }]);
    mock('Parse Verdict', EMPTY);
    const row = (await run('Content Log Row', EMPTY))[0].json;
    check('the row says the child page was improved, decided by the search rule, with the child\'s own slug (before: the folder page, "named", slug capabilities-open-edx-services on production)',
      row.existing_page_url === DEV && row.existing_page_source === 'search_page' && row.planned_slug === 'open-edx-development', J({ e: row.existing_page_url, s: row.existing_page_source, slug: row.planned_slug, skip: row.skip, reason: row.reason }));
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
  });
};
