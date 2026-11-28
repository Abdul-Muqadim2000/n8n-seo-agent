// TR28B1 .. TR28B4 (tester report 2026-11-28, agent B, "Planner and duplicate content"; private: ~/seo-agent-secrets/tester-report-2026-11-28/
// HANDOFF_B.md). The tester's page-decision cases, replayed on production's rows of 2026-11-28 (anonymised: domains and brand renamed; keywords,
// addresses, statuses and impressions kept) through the kits production runs since the 07:50 UTC deploy. They pin what is already right, so a
// later change cannot bring the reported behaviour back:
//   TR28B1 (M21) an improve run keeps the address of the page it improves: the slug is the page's own last segment, never its old path
//          flattened ("/capabilities/open-edx-services" gave "capabilities-open-edx-services" on 27 Nov, "/industries/bfsi" gave the
//          client's "/services/industries-bfsi" on 2 Nov), and the delivery says "do not create a new page"
//   TR28B2 (H1, devaicon) "ai app development" (row 53, merged into its sibling after CR26 repair_u1) never plans a new page: the run improves
//          /services/ai-app-development-companies, and the -2 copy the client published on 23 Nov is one redirect into that page
//   TR28B3 (H1, techand) the ERP guide that four runs wrote is owned by its ladder: a striking refresh for another search ("evergreen erp
//          cloud dynamics 365", content log 71 of 19 Nov) may not rewrite it again; the ladder's own searches may
//   TR28B4 (L1) a ladder's main page is never "rung 4" in the Site Tracker's index advice, and the rank report lists only the rungs the
//          ladder has (a short plan starts at rung 2: the e-mail listed "Rung 1: 0/0"). The app side (ladderStepName, Rankings reading the
//          Pipeline's page states) is pinned in server test/tr28b.test.ts and web test/tr28bRungs.test.ts
// Called from scenarios_v5.js (one line).
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, guard, reset, begin } = ctx;
  const V5 = path.join(__dirname, '..', 'v5', 'code');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => { try { return JSON.stringify(x); } catch (e) { return String(x); } };
  const SRC = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const KITS = SRC('_fit_gate.js') + '\n' + SRC('_ladder_rules.js') + '\n' + SRC('_site_pages.js');
  const K = (() => { try { return new Function(SRC('_dup_targets.js') + '\n' + KITS + '\nreturn { LRU, SP, DUP };')(); } catch (e) { console.log('   kit load failed: ' + e.message); return {}; } })();
  const { SP } = K;

  // ---- devaicon.com (renamed lmsco.example): the pages these cases read, as seo_pages held them on 2026-11-28 ----
  const D = 'https://lmsco.example';
  const page = (p, title, imp, st) => ({ site_id: 'site_lmsco', url: D + p, title, h1: title, impressions: imp, queries: [], http_status: st == null ? 200 : st, status_at: '2026-11-26T10:45:31.907Z', source: 'sitemap' });
  const PAGES = [
    page('/', 'Lmsco - Value Driven Innovation Through Automation & AI', 59),
    page('/capabilities/open-edx-services', 'Open edX Services | Lmsco', 22),
    page('/capabilities/open-edx-services/open-edx-development', 'Open edX Development Customization Services | Lmsco', 0, 0),
    page('/industries/bfsi', 'Banking & Financial Services Technology | Lmsco', 1, 301),
    page('/services/industries-bfsi', 'Banking & Financial Services Technology | Lmsco', 0),
    page('/services/ai-development-companies', 'AI Development Companies in the UAE | Lmsco | Lmsco', 393),
    page('/services/ai-app-development-companies', 'AI App Development Companies in the UAE | Lmsco', 88),
    page('/services/ai-app-development-companies-2', 'AI App Development UAE: Arabic PDPL-Ready | Lmsco', 0),
    page('/services/agentic-ai-development-in-uae', 'Agentic AI Development in UAE: From Pilot to Production', 47),
  ];
  const lad = (o) => ({ ladder_id: 'lad_ag', domain: 'lmsco.example', head_keyword: 'agentic ai development in uae', page_type: 'Service Page', page_exists: true, country: 'United Arab Emirates', supporting: '', status: 'published', ...o });
  const LADDERS = [
    lad({ rung: 2, page_no: 1, keyword: 'ai development companies', target_url: D + '/services/ai-development-companies' }),
    lad({ rung: 2, page_no: 2, keyword: 'ai app development companies', target_url: D + '/services/ai-app-development-companies', supporting: 'ai app development' }),
    lad({ rung: 2, page_no: 3, keyword: 'ai app development', target_url: D + '/services/ai-app-development-companies-2', status: 'merged', status_note: 'merged: a supporting keyword of "ai app development companies" (/services/ai-app-development-companies): one search, one page' }),
    lad({ rung: 4, page_no: 4, keyword: 'agentic ai development in uae', target_url: D + '/services/agentic-ai-development-in-uae' }),
  ];
  const LOGS = [
    { keyword: 'ai app development companies', source: 'ladder', ladder_id: 'lad_ag', status: 'published', published_url: D + '/services/ai-app-development-companies', published_at: '2026-11-06T09:22:28.110Z', started_at: '2026-11-06T01:28:11.144Z', existing_page_url: '' },
    { keyword: 'ai app development', source: 'ladder', ladder_id: 'lad_ag', status: 'published', published_url: D + '/services/ai-app-development-companies-2', published_at: '2026-11-23T08:42:54.087Z', started_at: '2026-11-20T01:28:13.151Z', existing_page_url: D + '/services/ai-app-development-companies', planned_slug: 'ai-app-development' },
    { keyword: 'banking & financial services technology', source: 'app', ladder_id: '', status: 'published', published_url: D + '/services/industries-bfsi', published_at: '2026-11-11T09:36:27.419Z', started_at: '2026-11-02T17:11:21.126Z', existing_page_url: D + '/industries/bfsi' },
  ];

  await guard('TR28B1 slug', async () => {
    reset(); const SN = 'TR28B1 (M21) an improve run keeps its page\'s own address: never the old path flattened into a new slug'; begin(SN); const check = mkCheck(SN);
    const t1 = SP.updateTarget('open edx customization services', { url: D + '/capabilities/open-edx-services', pages: PAGES, logs: LOGS, ladders: LADDERS, market: 'United Arab Emirates', domain: 'lmsco.example' });
    check('/capabilities/open-edx-services keeps slug "open-edx-services" (27 Nov stored "capabilities-open-edx-services")', t1 && t1.slug === 'open-edx-services' && t1.path === '/capabilities/open-edx-services', J(t1));
    const t2 = SP.updateTarget('banking & financial services technology', { url: D + '/services/industries-bfsi', pages: PAGES, logs: LOGS, ladders: LADDERS, market: 'United Arab Emirates', domain: 'lmsco.example' });
    check('the page the client moved to /services/industries-bfsi keeps that address: no third address', t2 && t2.slug === 'industries-bfsi' && t2.url === D + '/services/industries-bfsi', J(t2));
    check('the delivery line says it replaces that page\'s text', /^This is a new version of https:\/\/lmsco\.example\/capabilities\/open-edx-services\. Replace that page's text; do not create a new page\.$/.test(SP.UPDATE_LINE(t1.url)), SP.UPDATE_LINE(t1.url));
    const pa = SP.pageAction({ keyword: 'banking & financial services technology', existing_page_url: D + '/industries/bfsi', market: 'United Arab Emirates', home: D, domain: 'lmsco.example', pages: PAGES, logs: LOGS, ladders: LADDERS, settings: [], source: '' });
    check('a run named at the old address /industries/bfsi (it now redirects) improves the page it moved to, not the old path', pa.action === 'improve' && pa.existing_url === D + '/services/industries-bfsi', J({ action: pa.action, existing_url: pa.existing_url, source: pa.source, moved: pa.moved }));
  });

  await guard('TR28B2 -2 copy', async () => {
    reset(); const SN = 'TR28B2 (H1, content log 73) "ai app development" never plans a new page: it improves its sibling, the -2 copy is one redirect into it'; begin(SN); const check = mkCheck(SN);
    const pa = SP.pageAction({ keyword: 'ai app development', ladder_target_url: D + '/services/ai-app-development-companies-2', market: 'United Arab Emirates', home: D, domain: 'lmsco.example', pages: PAGES, logs: LOGS, ladders: LADDERS, settings: [], source: '' });
    check('the run improves /services/ai-app-development-companies (never a new page, never the -2 copy)', pa.action === 'improve' && pa.existing_url === D + '/services/ai-app-development-companies', J({ action: pa.action, url: pa.url, existing_url: pa.existing_url, source: pa.source }));
    const c = SP.consolidation({ pages: PAGES, logs: LOGS, ladders: LADDERS, settings: [], market: 'United Arab Emirates', domain: 'lmsco.example' });
    const pair = (c.pairs || []).find((p) => /-companies-2$/.test(p.from));
    check('one redirect: the -2 copy into /services/ai-app-development-companies (the client\'s step, checked daily)', pair && pair.to === D + '/services/ai-app-development-companies' && pair.kind === 'copy', J(c.pairs));
    check('no pair runs the other way (no loop)', !(c.pairs || []).some((p) => p.from === D + '/services/ai-app-development-companies'), J(c.pairs));
  });

  await guard('TR28B3 ERP guide owner', async () => {
    reset(); const SN = 'TR28B3 (H1, techand content logs 10 / 15 / 16 / 71) the ERP guide is its ladder\'s page: another search\'s refresh may not rewrite it'; begin(SN); const check = mkCheck(SN);
    const T = 'https://www.erp-partner.example', G = T + '/insights/is-microsoft-dynamics-365-an-erp-system';
    const tl = (o) => ({ ladder_id: 'lad_erp', domain: 'erp-partner.example', head_keyword: 'dynamics 365 erp system', page_type: 'Guide', page_exists: true, country: 'United Arab Emirates', supporting: '', status: 'published', target_url: G, ...o });
    const TL = [tl({ rung: 2, page_no: 1, keyword: 'is microsoft dynamics 365 an erp system' }), tl({ rung: 2, page_no: 2, keyword: 'ms 365 erp', target_url: T + '/ms-365-erp-uae' }), tl({ rung: 3, page_no: 3, keyword: 'microsoft dynamics erp', status: 'merged' }), tl({ rung: 4, page_no: 4, keyword: 'dynamics 365 erp system' })];
    const m1 = SP.mayRefresh(G, 'evergreen erp cloud dynamics 365', { ladders: TL, logs: [], settings: [], market: 'United Arab Emirates', source: 'striking' });
    check('a striking refresh for "evergreen erp cloud dynamics 365" is refused on the guide (other_search): the 19 Nov rewrite cannot repeat', m1.ok === false && m1.how === 'other_search', J(m1));
    const m2 = SP.mayRefresh(G, 'dynamics 365 erp system', { ladders: TL, logs: [], settings: [], market: 'United Arab Emirates', source: 'ladder' });
    check('the ladder\'s own main search may improve it', m2.ok === true, J(m2));
  });

  await guard('TR28B4 rung names', async () => {
    reset(); const SN = 'TR28B4 (L1) a main page is never "rung 4", a rank report lists only the rungs a ladder has'; begin(SN); const check = mkCheck(SN);
    const CODE = (f) => { try { return fs.readFileSync(path.join(__dirname, 'code_v4', f), 'utf8'); } catch (e) { return ''; } };
    const sm = CODE('SiteTracker__Site_Metrics.js') || CODE('Site_Metrics.js') || SRC('Site_Metrics.js');
    const tr = CODE('Tracker__Tracker_Report.js') || CODE('Tracker_Report.js') || SRC('Tracker_Report.js');
    // the index advice's reason, as the node builds it, for a main page (rung 4) and a rung page
    const why = (rung) => { const m = sm.match(/why: \(p\.rung \? (.*?) :\s*(?:\/\*.*?\*\/\s*)?'The page for "'/); if (!m) return 'expression not found'; try { return new Function('p', 'return ' + m[1] + ';')({ rung, keyword: 'kw' }); } catch (e) { return 'eval: ' + e.message; } };
    check('the main page\'s index advice says "The main page of the ladder", never "Ladder rung 4"', why(4) === 'The main page of the ladder for "kw"' && why(2) === 'Ladder rung 2 for "kw"', J([why(4), why(2)]));
    check('the rank report lists only rungs with pages', /rungs\.filter\(r => r\.pages > 0\)\.map\(r => 'Rung '/.test(tr), 'Tracker_Report does not filter the empty rungs');
  });
};
