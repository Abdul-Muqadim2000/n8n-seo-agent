// CR26R1-CR26R7 (client report 2026-11-26, devaicon.com "Issues-3", I4 from the screenshots; package CR26-R, build section 209): no client is
// told to get featured on, be listed on or pitch a competitor, a competitor's own "top companies" list, the platform it builds on, a software
// maker or a government / regulator page (an official LIST of approved providers excepted). ONE host rule, CMP.pitchTarget (_competitors.js).
//   R1 the one rule on the production hosts: devaicon brainboxautomations.com / lumay.ai / rixdigi.com / rulebook.centralbank.ae / u.ae, techand
//      azdan.com / microsoft.com / learn.microsoft.com; places that stay (a directory, a news site, a forum, a partner directory, an official
//      list of approved providers, an editorial page on a business that sells nothing of yours); the Link Builder's verdict read first
//   R2 AI Metrics on devaicon's week (run ai_20261120): no "Get featured on" any of the four, no "Be listed on" a policy page, rixdigi.com
//      (named by ONE answer) a rival, none of them handed on as a prospect, centralbank.ae typed government; a Link Builder refusal is read
//   R3 the Link Builder on (O5): AI visibility writes no pr / media / directory item, the places go to it as prospects (to_link_builder)
//   R4 AI Metrics on techand's week (2026-11-26): microsoft.com / learn.microsoft.com / azdan.com never; "Be listed on" only for the registry
//   R5 the Link Builder's own gate: rixdigi.com, masterofcode.com, sparkixtech.com refused as competitors, rulebook.centralbank.ae as government
//   R6 RV.providerOf reads "AI <work> Company", "for startups / SMBs" and "Best X Company in Y"; headlines and plural roundups stay as before
//   R7 AI Growth's earned media: a competitor's list is a competitor page, a regulator's page is cited not pitched, the platform maker is not pitched;
//      one regulator list in CMP and the fit gate
// Hosts, page addresses and titles are the production rows' public parts (d/ in the CR26 folder); no personal data.
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const V5 = path.join(__dirname, '..', 'v5', 'code'); const rd = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const CMP_SRC = rd('_competitors.js');
  const CMP = new Function(CMP_SRC + '\nreturn CMP;')();
  const KIT = new Function(CMP_SRC + '\n' + rd('_link_kit.js') + '\n' + rd('_rivals.js').replace('/*__COMPETITORS__*/', '') + '\n' + rd('_outreach_kit.js').replace('/*__RIVALS__*/', '') + '\nreturn { OK, LK, RV };')();
  const DEV = ['Open edX Services', 'Custom AI Solutions', 'AI Automation', 'Custom Software Development', 'Artificial Intelligence & Machine Learning', 'Dynamics 365', 'Power Platform'];
  const DEV_TOPICS = ['agentic ai development in uae', 'ai automation services dubai', 'custom ai solutions uae'];
  const TECH = ['Dynamics 365 Business Central', 'Dynamics 365 Finance & Operations', 'Dynamics 365 Sales & CRM', 'Power Platform', 'UAE e-invoicing (Peppol)', 'Copilot Studio'];
  const TECH_TOPICS = ['dynamics 365 partner uae', 'ms 365 erp', 'is microsoft dynamics 365 an erp system', 'e invoicing uae'];
  const dev = { own_domain: 'devaicon.com', services: DEV, topics: DEV_TOPICS }, tech = { own_domain: 'techand.ai', services: TECH, topics: TECH_TOPICS };
  const PT = (host, url, title, c, o) => CMP.pitchTarget({ host, url, title, ctx: c, ...(o || {}) });

  // the cited pages of devaicon's AI visibility row 23 (run ai_20261120, sources_json.list) and techand's row of 2026-11-26
  const P = {
    rulebook: ['rulebook.centralbank.ae', 'https://rulebook.centralbank.ae/en/entiresection/6963', 'Entire Section'],
    rulebook2: ['rulebook.centralbank.ae', 'https://rulebook.centralbank.ae/en/rulebook/guidance-note-consumer-protection-and-responsible-adoption-and-use-artificial-intelligence', 'Guidance Note on the Consumer Protection and Responsible Adoption and Use of Artificial Intelligence and Machine Learning by Licensed Financial Institutions'],
    brainbox: ['brainboxautomations.com', 'https://brainboxautomations.com/blogs/top-ai-automation-companies-uae', 'Top AI Automation Companies in the UAE (2026) | BrainBox'],
    lumay: ['lumay.ai', 'https://lumay.ai/blogs/best-ai-agent-development-companies-uae', '10 Best AI Agent Development Companies in the UAE (2026) | LuMay'],
    rixdigi: ['rixdigi.com', 'https://rixdigi.com/blog-post/top-ai-agent-development-companies-uae', 'AI Development Companies in Dubai & UAE (2026) - RixDigi'],
    uae: ['u.ae', 'https://u.ae/en/about-the-uae/digital-uae/data/data-protection-laws', 'Data protection laws | The Official Platform of the UAE Government'],
    aigov: ['ai.gov.ae', 'https://ai.gov.ae/strategy/', 'Strategy'],
    reddit: ['reddit.com', 'https://reddit.com/r/AINativeEconomy/comments/1tycc10/the_best_ai_automation_companies_in_uae', 'The Best AI Automation Companies in the UAE Right Now (2026)'],
    protech: ['protechnology.ae', 'https://protechnology.ae/ai-automation-business-uae', 'AI Automation for Business in the UAE - PRO TECHnology'],
    // a page that is a fair place to be named: an editorial checklist on a site that sells nothing of devaicon's (synthetic host)
    editorial: ['buyer-notes.example', 'https://buyer-notes.example/how-to-choose-an-ai-automation-partner', 'How to choose an AI automation partner: a buyer checklist'],
    ms: ['microsoft.com', 'https://microsoft.com/en-us/dynamics-365/products/business-central', 'Official website'],
    learn: ['learn.microsoft.com', 'https://learn.microsoft.com/en-us/dynamics365/business-central/m365-integration-overview', 'Microsoft 365 integration documentation'],
    azdan: ['azdan.com', 'https://azdan.com/blog/20-microsoft-dynamics-partners-gcc', '20 Microsoft Dynamics Partners in the GCC - Azdan'],
    azdan2: ['azdan.com', 'https://azdan.com/blog/best-erp-companies-in-uae-2026', 'ERP Companies in the UAE: A Complete Partner Directory'],
    coralme: ['coralme.com', 'https://coralme.com/cloud-erp-vs-on-premise-erp-in-uae/', 'Cloud ERP Vs On Premise ERP | The Ultimate UAE 2026 Guide'],
    tax: ['tax.gov.ae', 'https://tax.gov.ae/en/taxes/Vat/uae.einvoicing.aspx', 'Federal Tax Authority'],
    mofPdf: ['mof.gov.ae', 'https://mof.gov.ae/wp-content/uploads/2026/10/UAE-Electronic-Invoicing-Guidelines_En.pdf', '# 8. Phased implementation'],
    // the MoF list of accredited e-invoicing service providers (the one official page a provider is listed on; address shape synthetic)
    mofList: ['mof.gov.ae', 'https://mof.gov.ae/en/einvoicing/accredited-service-providers/', 'List of accredited e-invoicing service providers'],
  };

  await guard('CR26R1 the one host rule', async () => {
    reset(); const SN = 'CR26R1 (I4, C3) CMP.pitchTarget: never a competitor, its own list, the platform maker, a software maker or a regulator page; the real places stay'; begin(SN); const check = mkCheck(SN);
    check('the kit has the one rule', typeof CMP.pitchTarget === 'function' && typeof CMP.regulator === 'function', Object.keys(CMP).join());
    const d = (k, o) => PT(P[k][0], P[k][1], P[k][2], dev, o);
    const got = { rulebook: d('rulebook'), rulebook2: d('rulebook2'), brainbox: d('brainbox'), lumay: d('lumay'), rixdigi: d('rixdigi'), uae: d('uae'), aigov: d('aigov') };
    check('devaicon: rulebook.centralbank.ae (both cited pages) is a regulator page, never a target', got.rulebook.ok === false && got.rulebook.code === 'authority' && got.rulebook2.code === 'authority', J([got.rulebook, got.rulebook2]));
    check('devaicon: brainboxautomations.com, lumay.ai, rixdigi.com publish their own lists of AI companies: competitor_list', ['brainbox', 'lumay', 'rixdigi'].every(k => got[k].ok === false && got[k].code === 'competitor_list'), J(['brainbox', 'lumay', 'rixdigi'].map(k => got[k])));
    check('devaicon: u.ae and ai.gov.ae policy pages are no registry: nobody is "listed" there', got.uae.code === 'authority' && got.aigov.code === 'authority' && !got.uae.ok, J([got.uae, got.aigov]));
    const named = d('editorial', { named: ['buyer-notes.example'] });
    check('ONE answer naming a business keeps it out (single-answer rival rule), even on an editorial page', named.ok === false && named.code === 'competitor', J(named));
    check('the Link Builder\'s verdict is read first (protechnology.ae: competitor; brainbox: page gone; a directory verdict means get listed)',
      d('protech', { refused: { 'protechnology.ae': 'competitor' } }).code === 'competitor' && d('brainbox', { refused: { 'brainboxautomations.com': 'page_gone' } }).code === 'page_gone'
      && d('editorial', { refused: { 'buyer-notes.example': 'listing' } }).as === 'listed', J(d('protech', { refused: { 'protechnology.ae': 'competitor' } })));
    const t = (k) => PT(P[k][0], P[k][1], P[k][2], tech);
    check('techand: microsoft.com and learn.microsoft.com are the platform it builds on: never "featured"', t('ms').code === 'your_platform' && t('learn').code === 'your_platform' && !t('ms').ok, J([t('ms'), t('learn')]));
    check('techand: azdan.com\'s "20 Microsoft Dynamics Partners" and "ERP Companies ... Partner Directory" are a competitor\'s own lists', t('azdan').code === 'competitor_list' && t('azdan2').code === 'competitor_list', J([t('azdan'), t('azdan2')]));
    check('techand: tax.gov.ae and the MoF guideline PDF are rules; the MoF list of accredited providers is the one page to be listed on', t('tax').code === 'authority' && t('mofPdf').code === 'authority' && t('mofList').as === 'register', J([t('tax'), t('mofPdf'), t('mofList')]));
    // the places that stay
    const keep = [['editorial (an article on a business that sells nothing of yours)', d('editorial'), 'featured'], ['coralme.com (an ERP guide, nothing says it sells ERP)', t('coralme'), 'featured'],
      ['clutch.co (a directory)', PT('clutch.co', 'https://clutch.co/ae/developers/artificial-intelligence', 'Top AI Companies in UAE', dev), 'listed'],
      ['gulfnews.com (news)', PT('gulfnews.com', 'https://gulfnews.com/business/ai-agents-uae', 'How UAE firms use AI agents', dev), 'comment'],
      ['reddit.com (a forum)', d('reddit'), 'publish'], ['linkedin.com (a network)', PT('linkedin.com', 'https://linkedin.com/pulse/x', 'x', dev), 'publish'],
      ['microsoftpartners.microsoft.com (the platform\'s partner directory)', PT('microsoftpartners.microsoft.com', 'https://microsoftpartners.microsoft.com/abs/gtm/agentic-erp/', 'Agentic ERP', tech), 'listed'],
      ['a business the client marked not a competitor', PT('lumay.ai', P.lumay[1], P.lumay[2], { ...dev, not_competitors: ['lumay.ai'] }), 'featured']];
    for (const [label, r, as] of keep) check('stays a place: ' + label + ' -> ' + as, r.ok && r.as === as, J(r));
    check('never a place: google.com (search engine), statista.com (research firm), a booking page, the client itself',
      PT('google.com', 'https://google.com/search?q=x', '', dev).code === 'search_engine' && PT('statista.com', 'https://statista.com/x', 'x', dev).code === 'analyst'
      && PT('links.growthninjagroup.com', 'https://links.growthninjagroup.com/widget/booking/9nm9P0Oa1Ho0dxEORQnZ', 'Strategy Call', dev).code === 'not_a_page' && PT('devaicon.com', 'https://devaicon.com/x', 'x', dev).code === 'you');
    check('regulators: one list, in every government test (CMP, the fit gate)', CMP.regulator('rulebook.centralbank.ae') && CMP.regulator('rbi.org.in') && CMP.regulator('dfsa.ae') && !CMP.regulator('rbi.com') && !CMP.regulator('lumay.ai')
      && CMP.role('rulebook.centralbank.ae', dev).role === 'authority' && CMP.REGULATORS.every(n => CMP.role(n, dev).role === 'authority' && CMP.role('www.' + n, dev).role === 'authority'), J(CMP.REGULATORS));   // CR26 fix round (L6): each regulator by its own domain
    const fg = new Function(rd('_fit_gate.js') + '\nreturn { fitGovHost, FIT_REGULATORS };')();
    check('the fit gate holds the same regulator list and treats the central bank as government', J(fg.FIT_REGULATORS) === J(CMP.REGULATORS) && fg.fitGovHost('rulebook.centralbank.ae') && fg.fitGovHost('www.dfsa.ae') && !fg.fitGovHost('lumay.ai'), J(fg.FIT_REGULATORS));
    check('every reason a client may read is plain (no em dash, curly quote, ellipsis)', [...Object.values(got), named, t('ms'), t('mofList')].every(r => !/[—“”…]/.test(r.why) && r.why.length > 10));
  });

  // ---- AI Metrics on a week of answers (the F1b / AF scenarios' shapes) ----
  const NOW = new Date().toISOString();
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
  const answerRow = (site, o) => ({ site_id: site.sid, domain: site.dom, run_id: 'ai_cr26r', checked_at: NOW, prompt_id: o.pid, prompt: 'q', kind: 'recommend', topic: o.topic || '', engine: o.engine || 'chatgpt',
    answered: true, mentioned: false, cited: false, rank: 0, our_urls: '', competitors: (o.rivals || []).join(', '), sources: o.cites.map(c => c[0]).join(', '), excerpt: '', cost: 0.004, error: '', run_kind: 'weekly',
    sentiment: '', brands: '', issues: '', fanout: '', cited_urls: J(o.cites.map(c => ({ u: c[1], t: c[2] }))), named: false, position: null,
    entities: J((o.rivals || []).map((r, k) => ({ id: r, name: r, role: 'competitor', position: k + 1, cited: false }))) });
  const prompt = (i) => ({ prompt_id: 'q' + i, prompt: 'Which companies build AI agents for businesses in Dubai, question ' + i + '?', kind: 'recommend', topic: 'ai automation', keyword: 'ai automation dubai ' + i, source: 'auto', stage: 'decision', cluster: 'ai', persona: '', market: 'AE-en', volume: 100, origin: 'writer', created_at: '2026-10-01' });
  const planOf = (site, o) => [{ json: { site_id: site.sid, domain: site.dom, canonical_host: site.dom, country: 'United Arab Emirates', location_code: 2784, language_code: 'en', country_iso: 'AE', email: '', callback_url: '', request_id: '',
    on_demand: false, adhoc: false, business_name: site.name, business_type: '', city: 'Dubai', profile: {}, services: site.services, business_facts: [], accreditation: '', ...(o.link_builder === undefined ? {} : { link_builder: !!o.link_builder }),
    brand_names: [site.dom, site.name], competitors: [], configured_competitors: [], aliases: {}, topics: site.topics, engines: ['chatgpt', 'gemini', 'perplexity'], prompts_max: 20, pulse: false,
    prompts: [0, 1, 2, 3].map(prompt), full_due: false, run_kind: 'weekly', monthly_engines: [], carried: null, need_prompts: false, prompts_needed: 0, need_site_text: false, gsc_questions: [],
    discovery_due: false, volume_keywords: [], index_due: false, market_due: false, market_keyword: site.topics[0], ga4_property_id: '', pulse_rows: [], key_paths: [], set_aside: [], set_aside_note: '',
    pulse_window: { from: day(7), to: NOW, days: 7 }, previous: null, run_id: 'ai_cr26r', checked_at: NOW } }];
  const drive = async (site, rows, o) => { reset(); mock('AI Plan', planOf(site, o || {})); mock('Apply Analysis', rows.map(r => ({ json: r })));
    mock('AI Requests', [{ json: { site_id: site.sid, engine: 'chatgpt' } }]); mock('Run AI Requests', [{ json: {} }]);
    mock('Load Link Outreach (AI)', ((o || {}).outreach || [{}]).map(x => ({ json: x })));
    mock('Load Monitors', ((o || {}).monitors || [{}]).map(x => ({ json: x })));
    return (await run('AI Metrics', store['Apply Analysis']))[0].json; };
  const DEVS = { sid: 'site_devaicon-com', dom: 'devaicon.com', name: 'DevAIcon', services: DEV, topics: DEV_TOPICS };
  const TECHS = { sid: 'site_techand-ai', dom: 'techand.ai', name: 'Tech&', services: TECH, topics: TECH_TOPICS };
  // devaicon's week: every host cited by at least two answers (as on 20 Nov: rulebook 10, brainbox 6, rixdigi 5, lumay 5, protechnology 5);
  // ChatGPT names rixdigi.com as a company in ONE answer
  const devRows = () => { const out = []; const E = ['chatgpt', 'gemini', 'perplexity'];
    for (let i = 0; i < 12; i++) out.push(answerRow(DEVS, { pid: 'q' + (i % 4), engine: E[i % 3], topic: 'ai automation', rivals: i === 0 ? ['rixdigi.com'] : [],
      cites: [P.rulebook, P.brainbox, P.lumay, P.rixdigi, P.uae, P.aigov, P.reddit, P.protech, P.editorial].filter((_, k) => (i + k) % 3 !== 0) })); return out; };
  const featuredOn = (A) => A.actions.filter(a => /^(pr|media|directory)$/.test(a.type)).map(a => a.action);

  await guard('CR26R2 AI Metrics devaicon', async () => {
    const SN = 'CR26R2 (I4) AI Metrics on devaicon\'s week: no "Get featured on" a competitor, its own list or the central bank; no "Be listed on" a policy page'; begin(SN); const check = mkCheck(SN);
    const A = await drive(DEVS, devRows(), { link_builder: false, outreach: [{ site_id: DEVS.sid, prospect_domain: 'protechnology.ae', type: 'ai_source', status: 'not_fit', reason_code: 'competitor', fit_reason: 'a competing provider: its own site menu sells AI ("AI consultancy") and the page asks visitors to "Book a demo"' }] });
    const fo = featuredOn(A); const bad = ['brainboxautomations.com', 'lumay.ai', 'rixdigi.com', 'rulebook.centralbank.ae', 'protechnology.ae'];
    check('no "Get featured on" any of the five (four on the client\'s screen, protechnology.ae refused by the Link Builder)', !fo.some(a => bad.some(h => a.endsWith(' ' + h))), J(fo));
    check('the editorial page that sells nothing of devaicon\'s stays the one place to get featured', fo.length === 1 && fo[0] === 'Get featured on buyer-notes.example' && A.actions.find(a => a.type === 'pr').host === 'buyer-notes.example', J(fo));
    check('no "Be listed on u.ae, ai.gov.ae" (policy and strategy pages, no registry)', !A.actions.some(a => a.type === 'official'), J(A.actions.filter(a => a.type === 'official')));
    check('reddit.com stays "Publish where AI looks"', A.actions.some(a => a.type === 'platform' && /reddit\.com/.test(a.action)), J(A.actions.map(a => a.type)));
    const pros = A.prospect_rows.map(r => r.prospect_domain);
    check('none of them is handed on as a prospect; the editorial page is', !bad.some(h => pros.includes(h)) && !pros.includes('u.ae') && pros.includes('buyer-notes.example'), J(pros));
    const riv = JSON.parse(A.vis_row.rival_sources_json).map(r => r.domain);
    check('rixdigi.com (named in one answer), lumay.ai and brainboxautomations.com are stored as rivals for AI Growth and the Link Builder', ['rixdigi.com', 'lumay.ai', 'brainboxautomations.com'].every(h => riv.includes(h)), J(riv));
    const src = new Map(A.sources.map(s => [s.domain, s]));
    check('the central bank and u.ae are shown as official sources (cite them), never "site (PR target)"', src.get('rulebook.centralbank.ae') && src.get('rulebook.centralbank.ae').kind === 'official' && src.get('rulebook.centralbank.ae').target.ok === false && src.get('u.ae').kind === 'official', J([src.get('rulebook.centralbank.ae'), src.get('u.ae')]));
    const types = (JSON.parse(A.vis_row.sources_json).domains || []).reduce((m, d) => (m[d.host] = d.type, m), {});
    check('the answer data types centralbank.ae as government (it was "other") and rixdigi.com as a rival, as the items do', types['centralbank.ae'] === 'government' && types['rixdigi.com'] === 'rival', J(types));
  });

  await guard('CR26R3 Link Builder on', async () => {
    const SN = 'CR26R3 (O5) with the Link Builder on, AI visibility writes no pr / media / directory item: the places go to it as prospects'; begin(SN); const check = mkCheck(SN);
    // the switch as production carries it: the site's seo_monitors row (AI Plan passes no flag; an empty value is on)
    const A = await drive(DEVS, devRows(), { monitors: [{ site_id: DEVS.sid, link_builder: '' }] });
    check('no pr / media / directory item at all', !featuredOn(A).length, J(featuredOn(A)));
    check('the place it would have written goes to the Link Builder (prospect row + to_link_builder for the report)', A.to_link_builder.includes('buyer-notes.example') && A.prospect_rows.some(r => r.prospect_domain === 'buyer-notes.example'), J({ to: A.to_link_builder, pros: A.prospect_rows.map(r => r.prospect_domain) }));
    check('the platform item and the content items are not the Link Builder\'s and stay', A.actions.some(a => a.type === 'platform'), J(A.actions.map(a => a.type)));
  });

  await guard('CR26R4 AI Metrics techand', async () => {
    const SN = 'CR26R4 (I4) AI Metrics on techand\'s week: never "Get featured on" microsoft.com, learn.microsoft.com or azdan.com; "Be listed on" only the official list'; begin(SN); const check = mkCheck(SN);
    const rows = []; for (let i = 0; i < 12; i++) rows.push(answerRow(TECHS, { pid: 'q' + (i % 4), engine: ['chatgpt', 'gemini', 'perplexity'][i % 3], topic: 'dynamics 365',
      cites: [P.ms, P.learn, i % 2 ? P.azdan : P.azdan2, P.coralme, P.tax, i % 2 ? P.mofPdf : P.mofList].filter((_, k) => (i + k) % 4 !== 0) }));
    const A = await drive(TECHS, rows, { link_builder: false });
    const fo = featuredOn(A);
    check('no "Get featured on" microsoft.com, learn.microsoft.com or azdan.com', !fo.some(a => /microsoft\.com|azdan\.com/.test(a)), J(fo));
    check('coralme.com (an ERP guide, nothing says it sells ERP) stays a place to get featured', fo.includes('Get featured on coralme.com'), J(fo));
    const off = A.actions.filter(a => a.type === 'official');
    check('"Be listed on" names mof.gov.ae (its accredited-provider list) and not tax.gov.ae', off.length === 1 && /mof\.gov\.ae/.test(off[0].action) && !/tax\.gov\.ae/.test(off[0].action), J(off));
    check('microsoft.com is shown as the platform maker, never a PR target', (A.sources.find(s => s.domain === 'microsoft.com') || {}).kind === 'maker', J(A.sources.map(s => [s.domain, s.kind])));
  });

  await guard('CR26R5 Link Builder gate', async () => {
    reset(); const SN = 'CR26R5 (I4) the Link Builder refuses rixdigi.com, masterofcode.com, sparkixtech.com (competitors) and rulebook.centralbank.ae (a regulator) before drafting'; begin(SN); const check = mkCheck(SN);
    const { OK } = KIT;
    const base = (o) => ({ type: 'ai_source', competitors: [], serp_rivals: [], ai_rivals: [], topics: DEV_TOPICS, terms: DEV, ...o });
    // their own about / home text as the Link Builder reads it (site_text); public wording of their sites, shortened
    const rix = OK.competitorCheck(base({ domain: 'rixdigi.com', url: P.rixdigi[1], title: 'AI Development Companies in Dubai & UAE (2026) | RixDigi',
      site_text: 'RixDigi is an AI and workflow automation engineering agency with offices in Dubai and Karachi. We build AI agents, retrieval systems and automation for growing businesses. '
        + 'Our AI agent development services take a process from discovery to production. AI automation services for finance, sales and operations teams. Book a free call with our engineers.' }));
    check('rixdigi.com (its pitch was drafted on 20 Nov): a provider of AI, and its own list ranks itself', rix.code === 'competitor_list' && /competing provider/.test(rix.reason), J(rix));
    const moc = OK.competitorCheck(base({ domain: 'masterofcode.com', url: 'https://masterofcode.com/blog/custom-ai-solutions-vs-off-the-shelf-vs-hybrid', title: 'Custom AI Solutions vs Off-the-Shelf vs Hybrid: Your Decision-Making Matrix',
      site_text: 'Master of Code Global is a conversational AI development company. We design and build chatbots and AI agents for enterprise brands. Generative AI development services, '
        + 'from strategy to launch. Our AI consulting team helps you choose the right model and integrate it with your systems. Talk to our team about your project.' }));
    check('masterofcode.com (drafted, needs_edit on 20 Nov): a provider of AI by its own site', moc.code === 'competitor' && /competing provider/.test(moc.reason), J(moc));
    const spx = OK.competitorCheck(base({ domain: 'sparkixtech.com', url: 'https://sparkixtech.com/top-10-ai-development-companies-pakistan', title: 'AI Development Company for Startups & SMBs | Sparkix Technologies' }));
    check('sparkixtech.com (needs_contact on 20 Nov): its page title says it sells AI development', /^competitor/.test(spx.code) && /its page title says it sells AI/.test(spx.reason), J(spx));
    check('rulebook.centralbank.ae (needs_contact, score 100 on 20 Nov) is a government site to the Link Builder', OK.isGov('rulebook.centralbank.ae') && OK.reasonCode(OK.requalify({ prospect_domain: 'rulebook.centralbank.ae', type: 'ai_source', page_url: P.rulebook2[1], page_title: P.rulebook2[2] }, { topics: DEV_TOPICS, terms: DEV })) === 'government'
      && /government/.test(OK.placementVet({ domain: 'rulebook.centralbank.ae', url: P.rulebook2[1] }).refused), J(OK.placementVet({ domain: 'rulebook.centralbank.ae', url: P.rulebook2[1] })));
    // controls: what was fine stays fine
    check('a news article and a directory listing are not refused by the competitor gate', OK.competitorCheck(base({ domain: 'gulfnews.com', url: 'https://gulfnews.com/business/ai-agents-uae', title: 'How UAE firms use AI agents' })).code === ''
      && OK.competitorCheck(base({ type: 'listing', domain: 'clutch.co', url: 'https://clutch.co/ae/developers/artificial-intelligence', title: 'Top AI Companies in UAE' })).code === '');
    check('an independent buyer guide with no provider text is not refused', OK.competitorCheck(base({ domain: 'buyer-notes.example', url: P.editorial[1], title: P.editorial[2], site_text: 'Buyer Notes publishes independent checklists for operations teams who buy software and services. We do not sell software or services; we are read by finance and operations managers across the Gulf and we update each checklist twice a year with what readers report.' })).code === '');
  });

  await guard('CR26R6 providerOf words', async () => {
    reset(); const SN = 'CR26R6 (I4) RV.providerOf reads "AI <work> Company", "for startups / SMBs" and "Best X Company in Y"; headlines and plural roundups stay as before'; begin(SN); const check = mkCheck(SN);
    const { RV } = KIT; const o = (title, url) => RV.providerOf({ domain: 'x-provider.example', title, url: url || '', topics: DEV_TOPICS, services: DEV });
    check('"AI Development Company for Startups & SMBs" is a provider title', /sells AI/.test(o('AI Development Company for Startups & SMBs | Sparkix Technologies')), o('AI Development Company for Startups & SMBs | Sparkix Technologies'));
    check('"Agentic AI Development Company in Dubai, UAE" is a provider title', /sells AI/.test(o('Agentic AI Development Company in Dubai, UAE | TechGropse AE')));
    check('"Best AI Development Company in Abu Dhabi - Tomsher Technologies" is one company\'s own title', /sells AI/.test(o('Best AI Development Company in Abu Dhabi - Tomsher Technologies')));
    check('"AI Automation Agency in Dubai" is a provider title', /sells AI/.test(o('AI Automation Agency in Dubai | Example')));
    check('a plural roundup and a headline are not provider claims', o('Best AI Development Companies in Dubai (2026)') === '' && o('AI Startup Company raises $5m to expand in Dubai') === '' && o('Which AI development company should you hire?') === '');
  });

  await guard('CR26R7 earned media', async () => {
    reset(); const SN = 'CR26R7 (I4) AI Growth earned media: a competitor\'s own list is a competitor page, a regulator page is cited not pitched, the platform maker is not pitched'; begin(SN); const check = mkCheck(SN);
    const em = (k, kind) => ({ url: P[k][1], title: P[k][2], host: P[k][0], citations: 4, engines: ['chatgpt'], questions: ['Which companies build AI agents in Dubai?'], kind });
    const plan = (site, earned, o) => ({ site_id: site.sid, domain: site.dom, business_name: site.name, brand_names: [site.dom, site.name], competitors: [], rival_sources: [], services: site.services, topics: site.topics,
      profile: {}, link_builder: false, accreditation: '', checked_at: NOW, corrections: [], earned, ...(o || {}) });
    const runEM = async (p) => { reset(); mock('Growth Plan', [{ json: p }]); mock('Earned Requests', [{ json: { skip: true } }]); mock('Fetch Cited Pages', [{ json: {} }]); mock('Load Link Prospects (Growth)', [{ json: {} }]); mock('Load Cache (Growth)', [{ json: {} }]);
      return (await run('Earned Media', [{ json: p }]))[0].json; };
    const D = await runEM(plan(DEVS, [em('lumay', 'list'), em('rulebook2', 'official'), em('editorial', 'article')]));
    const it = new Map(D.earned.map(e => [e.host, e]));
    check('lumay.ai\'s own list is a competitor page (answer the question better on your site), never "ask the editor to add you"', (it.get('lumay.ai') || {}).kind === 'competitor', J(it.get('lumay.ai')));
    const rb = D.prospect_rows.find(r => r.prospect_domain === 'rulebook.centralbank.ae') || {};
    check('the central bank\'s guidance is cited on your page, never pitched (its row carries no draft, so an old draft is withdrawn)', /cite it on your page/.test((it.get('rulebook.centralbank.ae') || {}).action || '') && !rb.outreach_body && /cite it on your page/.test(rb.note || '') && !D.outreach_jobs.some(j => j.prospect_domain === 'rulebook.centralbank.ae'), J([it.get('rulebook.centralbank.ae'), rb.note]));
    check('the editorial page stays an outreach target with a prospect row', D.prospect_rows.some(r => r.prospect_domain === 'buyer-notes.example'), J(D.prospect_rows.map(r => r.prospect_domain)));
    const T = await runEM(plan(TECHS, [em('ms', 'article'), em('azdan', 'list')]));
    const ti = new Map(T.earned.map(e => [e.host, e]));
    check('techand: microsoft.com is the platform maker (cited, not pitched); azdan.com\'s list is a competitor page', (ti.get('microsoft.com') || {}).kind === 'maker' && (ti.get('azdan.com') || {}).kind === 'competitor' && !T.prospect_rows.some(r => r.prospect_domain === 'azdan.com' || r.outreach_body) && !T.outreach_jobs.length, J([...ti.values()].map(e => [e.host, e.kind])));
  });
};
