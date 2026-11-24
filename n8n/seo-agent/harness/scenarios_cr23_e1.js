// CR23-E1 (2026-11-23, techand.ai "the CRM ladder is stuck"; build section 202; private: ~/seo-agent-secrets/client-reports-2026-11-23/PLAN.md
// D1 D2 D4 D6 + ADDENDUM 1 D9 D10 D11, INV_3_engine.md A / B / F, INV_1_prod_scan.md T2 / D1):
//   CR23E11  LRU.sameSearch with a market: the market's own country words are ignored ("crm service provider" = "... in uae" for the UAE),
//            a city and another country are other searches, no market = every word kept (as before)
//   CR23E12  the 14919 case through the real nodes: Own Coverage (Run) decides "improve /dynamics-365-crm-uae" (the ladder's live address)
//            although the caller sent no existing page; Client Page Requests reads it as the existing page (not its "-2" copy); Collect Client
//            Pages keeps it; the content log records it (source ladder) and the ladder row gets improves_url + the consolidation steps
//            (the copy and our 11-12 guide for the same search). Fails on the code before section 202.
//   CR23E13  the 13216 case: the page the verdict found and confirmed is recorded in the content log (source found), never ''
//   CR23E14  ADOPT + regressions: our own live page of the same search is improved (an AI page and a ladder page alike); a ladder address that
//            is not live is still a new page there (H2); a copy target improves the original; a caller-named page wins; a person's
//            "separate page" choice gives a new address and keeps the consolidation advice; a report-only run changes nothing; an AI
//            question that is another search is not adopted (the AI hold path of Parse Verdict stays as it is)
//   CR23E15  D9 / D10 / D11 in the kit: a page a ladder row holds belongs to its search (merged rows and supporting keywords count, an AI
//            question on the main page's search counts); stored results pages decide two searches the words do not (3 of the top 7)
//   CR23E16  the Content Cadence on the shared fixture (harness/fixtures/cr23_e1_cadence.json, also run through the app's mirror in
//            app/server/test/cadenceOwnership.test.ts): techand.ai's ERP main page is never rewritten by the striking refresh of 2026-11-19,
//            devaicon.com's rung 53 is written at its own address (never onto rung 52's page), and a rung with no page yet adopts our guide
//   CR23E17  the Rank Tracker sends a rung whose planned address is a live page as an improvement of that page (the engine's RC1 sibling)
//   CR23E18  REVIEW_A1 M3 / M5 + coordinator 2026-11-23: on TODAY's production rows (row 50 published at /crm-service-provider-uae after the
//            11-18 overwrite, its target_why naming /dynamics-365-crm-uae, no improves_url yet) a run for "crm service provider" improves the
//            D12 kept page /dynamics-365-crm-uae, never our duplicate or the copy; an archived ladder owns no page; a ladder row's own market
//            decides its search; Normalize Input passes page_choice by its exact key
// Called from scenarios_v5.js (one appended line).
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const TELL = /[—–…“”‘’]/;
  const kitOf = (file, names) => { const src = fs.readFileSync(path.join(CD, file), 'utf8'); const parts = [];
    for (const n of names) { const a = src.indexOf('const ' + n + ' = (() => {'); const b = src.indexOf('\n})();', a); if (a < 0 || b < 0) return null; parts.push(src.slice(a, b + 6)); }
    return new Function(parts.join('\n') + '\nreturn { ' + names.join(', ') + ' };')(); };
  // the kits as the build inlined them into Own Coverage (Run); null on the code before section 202 (no SP there)
  const K = kitOf('Own_Coverage_Run_.js', ['LRU', 'SP']) || { LRU: kitOf('_ladder_rules.js', ['LRU']).LRU, SP: null };
  const LRU = K.LRU, SP = K.SP;

  // ---- techand.ai on 2026-11-16 12:19 (exec 14919): rows of crm_ladder.jsonl / tech_log.jsonl as they were then, seo_pages as read ----
  const T = 'https://www.techand.ai'; const X = T + '/dynamics-365-crm-uae'; const X2 = X + '-2'; const G = T + '/insights/dynamics-365-crm-uae';
  const LID = 'lad_mw0goinsniv1';
  const PAGES = [
    { url: T, title: 'Tech& | Turning Technology into measurable Business Impact', h1: 'Value Driven Innovation through Automation', http_status: 200, status_at: '2026-11-04T10:45:29.439Z' },
    { url: T + '/whatwedo', title: 'What We Do | Tech', h1: 'What We Do', http_status: 200, status_at: '2026-11-04T10:45:29.439Z' },
    { url: X, title: 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&', h1: 'Dynamics 365 CRM in Dubai & UAE', http_status: 200, status_at: '2026-11-04T10:45:29.439Z' },
    { url: X2, title: 'Dynamics 365 CRM Services UAE | Tech', h1: 'Dynamics 365 CRM Services UAE', http_status: 200, status_at: '2026-11-04T10:45:29.439Z' },
    { url: T + '/insights/crm-for-customers', title: 'CRM for Customers: A Guide', h1: 'CRM for customers', http_status: 200, status_at: '2026-11-12T01:20:00.000Z' },
    { url: T + '/ms-365-erp', title: 'MS 365 ERP | Tech&', h1: 'MS 365 ERP', http_status: 200, status_at: '2026-11-04T10:45:29.439Z' }];
  const LADDERS = [
    { ladder_id: LID, domain: 'techand.ai', head_keyword: 'crm service provider', rung: 2, page_no: 1, keyword: 'crm for customers', target_url: T + '/insights/crm-for-customers', page_exists: true, status: 'published', supporting: '' },
    { ladder_id: LID, domain: 'techand.ai', head_keyword: 'crm service provider', rung: 2, page_no: 2, keyword: 'what is a crm company', target_url: T + '/what-is-a-crm-company', page_exists: false, status: 'stopped', supporting: '' },
    { ladder_id: LID, domain: 'techand.ai', head_keyword: 'crm service provider', rung: 4, page_no: 5, keyword: 'crm service provider', target_url: X, page_exists: true, status: 'writing',
      target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2', supporting: 'crm implementation partner uae, dynamics 365 crm partner dubai', consolidate_json: '' }];
  const LOGS = [
    { site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'crm for customers', source: 'ladder', status: 'published', published_url: T + '/insights/crm-for-customers', published_at: '2026-11-06T07:37:59.297Z', existing_page_url: '', ladder_id: LID, rung: 2, started_at: '2026-11-03T09:34:13.805Z', page_type: 'Guide' },
    { site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'crm service provider in uae', source: 'app', status: 'published', published_url: G, published_at: '2026-11-12T13:25:57.624Z', existing_page_url: '', ladder_id: '', rung: 0, started_at: '2026-11-12T10:00:08.087Z', page_type: 'Guide' },
    { site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'crm service provider', source: 'ladder', status: 'started', published_url: '', existing_page_url: '', ladder_id: LID, rung: 4, request_id: 'req-14918', started_at: '2026-11-16T12:19:41.582Z', page_type: 'Service Page' }];
  const modelOf = async (pages) => (await run('_site_model', [{ json: { site_row: { site_id: 'site_techand-ai', domain: 'techand.ai', canonical_host: 'www.techand.ai', model_updated_at: new Date().toISOString() }, extras: { pages: pages || PAGES } } }]))[0].json.model;
  const NI14919 = { keyword: 'crm service provider', mode: 'keyword', domain: 'techand.ai', country: 'United Arab Emirates', include_content: true, verdict_only: false, ladder_id: LID, ladder_rung: 4,
    ladder_target_url: X, ladder_head: 'crm service provider', existing_page_url: '', page_type: 'Service Page', client_ip: 'app:company', request_id: 'req-14918', competitors: [] };
  const ownCoverage = async (item, o) => { const x = o || {};
    mock('Prepare Keyword Run', [{ json: item }]);
    mock('Load Ladders (Run)', (x.ladders || LADDERS).map(j => ({ json: clone(j) })));
    mock('Load Ladder Settings (Run)', [{ json: { ladder_id: LID, site_id: 'site_techand-ai', domain: 'techand.ai', status: 'active' } }]);
    mock('Load Drafts (Run)', (x.logs || LOGS).map(j => ({ json: clone(j) })));
    return (await run('Own Coverage (Run)', [{ json: item }]))[0].json; };

  await guard('CR23E11 market-aware same search', async () => {
    reset(); const SN = 'CR23E11 D2 — LRU.sameSearch with the website\'s market: its own country words are ignored, a city or another country is another search'; begin(SN); const check = mkCheck(SN);
    const rows = [['crm service provider', 'crm service provider in uae', 'AE', true], ['crm service provider', 'crm service provider in uae', 'United Arab Emirates', true],
      ['crm service provider', 'CRM service provider in the U.A.E.', 'AE', true], ['crm service providers', 'crm service provider united arab emirates', 'AE', true],
      ['crm service provider', 'crm service provider dubai', 'AE', false], ['crm service provider', 'crm service provider saudi arabia', 'AE', false],
      ['erp software', 'erp software pakistan', 'PK', true], ['erp software', 'erp software pakistan', 'AE', false], ['uae', '', 'AE', false]];
    const got = rows.map(([a, b, m]) => LRU.sameSearch(a, b, m));
    console.log('   ->', J(rows.map((r, i) => [r[0], r[1], r[2], got[i]])));
    check('the same search in the market\'s own country, never across a city or another country', rows.every((r, i) => got[i] === r[3]), J(got));
    // CR23 integration (owner decision 2026-11-24): no bare "emirates" in the UAE's own words (an airline's brand); the phrases stay
    check('"emirates airline crm" is not "airline crm"; "crm service provider in uae" is "crm service provider"; "crm in the emirates" is "crm" (AE)',
      LRU.sameSearch('emirates airline crm', 'airline crm', 'AE') === false && LRU.sameSearch('crm service provider in uae', 'crm service provider', 'AE') === true
      && LRU.sameSearch('crm in the emirates', 'crm', 'AE') === true, J([LRU.sameSearch('emirates airline crm', 'airline crm', 'AE'), LRU.sameSearch('crm in the emirates', 'crm', 'AE')]));
    check('no market: every word counts, as before (the cadence, Ladder Plan and the app callers that pass none are unchanged)', LRU.sameSearch('crm service provider', 'crm service provider in uae') === false
      && LRU.sameSearch('CRM Service Provider', 'crm service providers') === true, '');
    check('ownerOf and oneUrl take the market too', typeof LRU.marketKey === 'function' && LRU.ownerOf(X, 'crm service provider', [{ url: X, keyword: 'crm service provider in uae' }], [], 'AE') === null
      && !!LRU.ownerOf(X, 'crm service provider', [{ url: X, keyword: 'crm service provider in uae' }]), '');
  });

  await guard('CR23E12 the 14919 case', async () => {
    reset(); const SN = 'CR23E12 RC1 / RC2 / RC3 / D4 — exec 14919: the ladder\'s live main page is improved (not a new guide beside it, not its -2 copy), and the run records it'; begin(SN); const check = mkCheck(SN);
    const model = await modelOf();
    mock('Site Model', [{ json: { site_model: model } }]);
    const oc = await ownCoverage({ ...NI14919, site_model: model });
    const pa = oc.page_action || {};
    console.log('   page action ->', J({ action: pa.action, url: pa.url, existing: pa.existing_url, source: pa.source, consolidate: pa.consolidate, why: pa.why }));
    check('Own Coverage (Run) decides: improve the ladder\'s live address /dynamics-365-crm-uae (source ladder), whatever the caller sent', pa.action === 'improve' && pa.existing_url === X && pa.source === 'ladder', J(pa));
    check('the run carries it on: existing_page_url = the live page, ladder_target_url unchanged, source recorded', oc.existing_page_url === X && oc.ladder_target_url === X && oc.existing_page_source === 'ladder', J({ e: oc.existing_page_url, t: oc.ladder_target_url, s: oc.existing_page_source }));
    check('the "-2" copy and our own guide of 11-12 for the same search (in the UAE) are consolidation steps, never the page', (pa.consolidate || []).some(c => c.from === X2 && c.to === X && c.kind === 'copy')
      && (pa.consolidate || []).some(c => c.from === G && c.to === X && c.kind === 'same_search'), J(pa.consolidate));
    check('our guide of 11-12, not yet in seo_pages, is a page of the site in the model the run carries', (oc.site_model.pages || []).some(p => p.url === G), J((oc.site_model.pages || []).map(p => p.url)));
    check('the reason is plain words', !!pa.why && !TELL.test(pa.why) && !TELL.test((SP ? SP.consolidateText(pa.consolidate) : []).join(' ')), pa.why);
    // what Collect Site URLs hands on (the caller's page is now the decided page) -> Client Page Requests -> Collect Client Pages
    const ctx0 = { ...oc, existing_page: { url: oc.existing_page_url, match: 1, source: 'provided' }, internal_link_candidates: [{ url: T + '/whatwedo', path: '/whatwedo' }], site_urls: PAGES.map(p => p.url) };
    mock('Collect Site URLs', [{ json: ctx0 }]);
    const reqs = (await run('Client Page Requests', [{ json: ctx0 }])).map(r => r.json);
    console.log('   reads ->', J(reqs.map(r => [r.kind, r.url])));
    check('Client Page Requests reads /dynamics-365-crm-uae as the existing page; the copy is never the page and nothing is "left alone"', reqs.some(r => r.kind === 'existing' && r.url === X) && !reqs.some(r => r.url === X2 && r.kind === 'existing') && !reqs.some(r => r.ignored_existing), J(reqs));
    mock('Read Client Pages', reqs.map(r => ({ json: { page_text: 'Title: Dynamics 365 CRM in Dubai & UAE\n\nMarkdown Content:\n' + 'Dynamics 365 CRM for sales and service teams in Dubai and across the UAE. '.repeat(20) } })));
    const ccp = (await run('Collect Client Pages', store['Read Client Pages']))[0].json;
    check('Collect Client Pages keeps it as this run\'s existing page with its text', ccp.existing_page && ccp.existing_page.url === X && !!ccp.existing_page_text && !ccp.existing_page_ignored, J({ ep: ccp.existing_page, ig: ccp.existing_page_ignored }));
    // the content log row the run writes (the caller's Normalize Input still says '')
    mock('Normalize Input', [{ json: clone(NI14919) }]);
    mock('Own Coverage (Run)', [{ json: oc }]);
    mock('Blog Package', [{ json: { article_html: '<h1>CRM Service Provider in the UAE</h1>', page_markdown: '# CRM Service Provider in the UAE', article_meta: { slug: 'dynamics-365-crm-uae', title: 'CRM Service Provider in the UAE | Tech&', h1: 'CRM Service Provider in the UAE' }, qa_not_ready: false } }]);
    mock('Parse Verdict', [{ json: { verdict_hold: false, existing_page_action: 'improve', existing_page: { url: X, source: 'provided' } } }]);
    mock('Load Content Log (Run)', LOGS.map(j => ({ json: clone(j) })));
    const row = (await run('Content Log Row', [{ json: {} }]))[0].json;
    console.log('   content log ->', J({ existing_page_url: row.existing_page_url, existing_page_source: row.existing_page_source, status: row.status }));
    check('D4: the content log records the page the run improved (row 68 said \'\'), with who decided it', row.existing_page_url === X && row.existing_page_source === 'ladder', J(row));
    mock('Content Log Row', [{ json: row }]); mock('Save Content Log (Run)', [{ json: { ...row, id: 68 } }]);
    const lrw = (await run('Ladder Row Written', [{ json: {} }])).map(i => i.json);
    const pg = (lrw[0] || {}).page || {};
    console.log('   ladder row ->', J(lrw[0]));
    check('D4: the ladder row is written with the page it improves and the consolidation steps, the copy first', lrw[0].status === 'written' && pg.improves_url === X && pg.target_url === X && pg.page_exists === true
      && JSON.parse(pg.consolidate_json || '[]').some(c => c.from === X2 && c.kind === 'copy' && c.raised_at), J(pg));
    check('only the first update item carries the page fields (the row is updated once)', lrw.length === 2 && !lrw[1].page, J(lrw.map(x => !!x.page)));
  });

  await guard('CR23E13 the 13216 case', async () => {
    reset(); const SN = 'CR23E13 D4 — exec 13216: the page the verdict found and confirmed is the content log\'s existing page (row 64 said \'\', so the publish elsewhere was judged a new page)'; begin(SN); const check = mkCheck(SN);
    const ni = { ...NI14919, keyword: 'crm service provider in uae', ladder_id: '', ladder_rung: '', ladder_target_url: '', ladder_head: '', page_type: 'Guide', request_id: 'req-13215', ai_target: { question: 'best crm service provider in uae', kind: 'answer' } };
    mock('Normalize Input', [{ json: ni }]);
    mock('Own Coverage (Run)', [{ json: { ...ni, page_action: { action: 'new', url: '', existing_url: '', source: '', applied: true, consolidate: [] } } }]);
    mock('Blog Package', [{ json: { article_html: '<h1>x</h1>', page_markdown: '# x', article_meta: { slug: 'dynamics-365-crm-uae', title: 'CRM Service Provider in UAE: How to Choose', h1: 'x' }, qa_not_ready: false } }]);
    mock('Parse Verdict', [{ json: { verdict_hold: false, existing_page_action: 'improve', existing_page: { url: X, source: 'page inventory' } } }]);
    mock('Load Content Log (Run)', [{ json: { domain: 'techand.ai', keyword: 'zzz', status: 'published' } }]);
    const row = (await run('Content Log Row', [{ json: {} }]))[0].json;
    check('existing_page_url = the found page, source found', row.existing_page_url === X && row.existing_page_source === 'found', J({ e: row.existing_page_url, s: row.existing_page_source }));
    mock('Parse Verdict', [{ json: { verdict_hold: true, hold: { score: 30, reasons: ['x'] }, existing_page_action: 'improve', existing_page: { url: X, source: 'page inventory' } } }]);
    mock('Blog Package', [{ json: {} }]);
    const held = (await run('Content Log Row', [{ json: {} }]))[0].json;
    check('a held run wrote nothing and records no page', held.status === 'held' && held.existing_page_url === '' && held.existing_page_source === '', J({ s: held.status, e: held.existing_page_url }));
  });

  await guard('CR23E14 ADOPT and the regressions', async () => {
    reset(); const SN = 'CR23E14 D1 — our own live page of the same search is improved; a planned address that is not live, a copy target, a named page, a separate page chosen on purpose, a report and an AI question keep their own rules'; begin(SN); const check = mkCheck(SN);
    const model = await modelOf();
    // ADOPT, non-ladder (an AI answer run): our 11-12 guide is the page for "crm service provider" in the UAE
    const ai = await ownCoverage({ ...NI14919, ladder_id: '', ladder_rung: '', ladder_target_url: '', ladder_head: '', page_type: 'Guide', site_model: model, ai_target: { question: 'crm service provider', kind: 'answer' } },
      { ladders: LADDERS.filter(r => r.rung !== 4) });
    check('ADOPT: a run for "crm service provider" improves our live guide for "crm service provider in uae" (source own_page)', ai.page_action.action === 'improve' && ai.page_action.existing_url === G && ai.page_action.source === 'own_page' && ai.existing_page_url === G && !!ai.page_action.adopted, J(ai.page_action));
    // ADOPT, ladder rung whose own address is not a page yet
    const ladNew = LADDERS.map(r => r.rung === 4 ? { ...r, target_url: T + '/crm-service-provider', page_exists: false, status: 'planned' } : r);
    const lad = await ownCoverage({ ...NI14919, ladder_target_url: T + '/crm-service-provider', site_model: model }, { ladders: ladNew });
    check('ADOPT: the main page whose address is not live yet improves our guide of the same search, and the ladder address follows it', lad.page_action.action === 'improve' && lad.page_action.existing_url === G && lad.ladder_target_url === G && lad.ladder_target_url_planned === T + '/crm-service-provider', J(lad.page_action));
    // regression H2: a planned address that is not live, no own page of the same search -> a new page there
    const h2 = await ownCoverage({ ...NI14919, keyword: 'crm implementation partner abu dhabi', ladder_target_url: T + '/crm-implementation-partner-abu-dhabi', site_model: model },
      { ladders: [...LADDERS, { ladder_id: LID, keyword: 'crm implementation partner abu dhabi', rung: 3, target_url: T + '/crm-implementation-partner-abu-dhabi', page_exists: false, status: 'writing' }] });
    check('regression (H2): a ladder page planned at an address that is not live is still a NEW page there, nothing set', h2.page_action.action === 'new' && h2.page_action.url === T + '/crm-implementation-partner-abu-dhabi' && !h2.existing_page_url && h2.ladder_target_url === T + '/crm-implementation-partner-abu-dhabi', J(h2.page_action));
    // a copy target improves the original, never the copy
    const cp = await ownCoverage({ ...NI14919, ladder_target_url: X2, site_model: model }, { ladders: LADDERS.map(r => r.rung === 4 ? { ...r, target_url: X2 } : r) });
    check('a copy ("-2") as the ladder\'s target: the original is improved, the copy is a consolidation step, the address moves to the original', cp.page_action.existing_url === X && !!cp.page_action.moved && cp.page_action.moved.from === X2
      && cp.ladder_target_url === X && cp.page_action.consolidate.some(c => c.from === X2 && c.to === X && c.kind === 'copy'), J(cp.page_action));
    // a named page wins (and is recorded as named)
    const named = await ownCoverage({ ...NI14919, existing_page_url: T + '/ms-365-erp', site_model: model });
    check('a page the caller named wins: improve it, nothing on the item is rewritten', named.page_action.source === 'named' && named.page_action.existing_url === T + '/ms-365-erp' && named.existing_page_url === T + '/ms-365-erp' && named.existing_page_source === 'named', J(named.page_action));
    // choice 'new': a separate page on purpose, the advice is kept
    const sep = await ownCoverage({ ...NI14919, page_choice: 'new', site_model: model });
    check('page_choice new: a new page at its own address (never the live page\'s), the consolidation advice kept', sep.page_action.action === 'new' && sep.page_action.choice === 'new' && !!sep.page_action.url
      && LRU.urlKey(sep.page_action.url) !== LRU.urlKey(X) && !sep.existing_page_url && sep.ladder_target_url === sep.page_action.url && sep.page_action.consolidate.length > 0, J(sep.page_action));
    // a report-only run (a verdict) changes nothing on the item
    const rep = await ownCoverage({ ...NI14919, include_content: false, site_model: model });
    check('a report-only run: the decision is reported, the item is left as the caller sent it', rep.page_action.action === 'improve' && rep.page_action.applied === false && rep.existing_page_url === '' && rep.ladder_target_url === X, J({ a: rep.page_action.applied, e: rep.existing_page_url }));
    // an AI question that is another search: no adoption, Parse Verdict's AI hold path decides as before
    const q2 = await ownCoverage({ ...NI14919, keyword: 'best crm software for small business', ladder_id: '', ladder_rung: '', ladder_target_url: '', site_model: model, ai_target: { question: 'best crm software for small business', kind: 'answer' } });
    check('regression (AI-answer path): a question of another search is a new page, nothing adopted', q2.page_action.action === 'new' && !q2.page_action.adopted && !q2.existing_page_url, J(q2.page_action));
    // the kit: a fresh 404 at the target is a new page there; a permanent move improves its destination
    if (SP) {
      const gone = SP.pageAction({ keyword: 'crm service provider', market: 'AE', ladder_id: LID, ladder_target_url: X, ladder_row: { ...LADDERS[2], page_exists: true }, pages: PAGES.map(p => p.url === X ? { ...p, http_status: 404, status_at: '2026-11-15T00:00:00Z' } : p), logs: [], ladders: LADDERS });
      check('the target answers 404: a new page at its address (a stale "page exists" never resurrects it)', gone.action === 'new' && gone.url === X, J(gone));
      const mv = SP.pageAction({ keyword: 'crm service provider', market: 'AE', ladder_id: LID, ladder_target_url: X, ladder_row: LADDERS[2], pages: PAGES.map(p => p.url === X ? { ...p, http_status: 301, status_at: '2026-11-15T00:00:00Z' } : p).concat([{ url: T + '/services/crm', http_status: 200 }]), logs: [], ladders: LADDERS, moves: [{ from: X, to: T + '/services/crm' }] });
      check('the target moved permanently: its destination is improved, the move said', mv.action === 'improve' && mv.existing_url === T + '/services/crm' && mv.moved && mv.moved.from === X, J(mv));
    } else check('the site-pages kit (SP) is inlined in Own Coverage (Run)', false, 'SP missing');
  });

  await guard('CR23E15 page ownership (D9 / D10 / D11)', async () => {
    reset(); const SN = 'CR23E15 D9 / D10 / D11 — a page a ladder row holds belongs to its search; stored results pages decide what the words cannot'; begin(SN); const check = mkCheck(SN);
    if (!SP) { check('the site-pages kit (SP) is inlined', false, 'SP missing'); return; }
    const ERP = T + '/insights/is-microsoft-dynamics-365-an-erp-system';
    const erp = [{ ladder_id: 'lad_mvjsa7995bsr', keyword: 'is microsoft dynamics 365 an erp system', rung: 2, page_no: 1, status: 'published', target_url: ERP, page_exists: true },
      { ladder_id: 'lad_mvjsa7995bsr', keyword: 'microsoft dynamics erp', rung: 2, page_no: 2, status: 'merged', target_url: ERP },
      { ladder_id: 'lad_mvjsa7995bsr', keyword: 'dynamics 365 erp system', rung: 4, page_no: 3, status: 'published', target_url: ERP, page_exists: true, supporting: 'erp dynamics 365' }];
    const o = { ladders: erp, logs: [], market: 'AE' };
    const ev = SP.mayRefresh(ERP, 'evergreen erp cloud dynamics 365', o);
    console.log('   evergreen ->', J(ev));
    check('T2: "evergreen erp cloud dynamics 365" may not rewrite the ERP main page (it belongs to "dynamics 365 erp system"), the reason in plain words', !ev.ok && ev.owner.search === 'dynamics 365 erp system' && ev.owner.rung === 4 && /would rewrite your page/.test(ev.why) && !TELL.test(ev.why), J(ev));
    // CR23 fix round (REVIEW_ENGINE H3): the question rule is for AI questions only (source ai); a striking / decay query that contains the head
    // words is another search (was: every source, so "evergreen dynamics 365 erp system" could rewrite the main page as a striking refresh)
    const oAi = { ...o, source: 'ai_answer' };
    check('its own searches may: the main keyword, a merged rung, a supporting keyword, an AI question on its search; a near variant may not (only the same search)', !SP.mayRefresh(ERP, 'dynamics 365 erp cost', o).ok && ['dynamics 365 erp system', 'microsoft dynamics erp', 'erp dynamics 365'].every(k => SP.mayRefresh(ERP, k, o).ok) && SP.mayRefresh(ERP, 'best dynamics 365 erp system uae', oAi).ok,
      J(['dynamics 365 erp system', 'microsoft dynamics erp', 'erp dynamics 365'].map(k => [k, SP.mayRefresh(ERP, k, o).how]).concat([['best dynamics 365 erp system uae (ai)', SP.mayRefresh(ERP, 'best dynamics 365 erp system uae', oAi).how]])));
    const sup = ['evergreen dynamics 365 erp system', 'dynamics 365 erp system cost', 'dynamics 365 erp system implementation partner abu dhabi', 'dynamics 365 erp system saudi arabia'];
    check('H3: a longer query that carries the head words is another search for a striking / decay / trend refresh (each refused), never "a question"', sup.every(k => ['striking', 'decay', 'trend', ''].every(src => !SP.mayRefresh(ERP, k, { ...o, source: src }).ok)),
      J(sup.map(k => [k, SP.mayRefresh(ERP, k, { ...o, source: 'striking' }).how])));
    const D = 'https://devaicon.com';
    const dv = [{ ladder_id: 'lad_mw28vc20jc4w', keyword: 'ai app development companies', rung: 2, page_no: 2, status: 'published', target_url: D + '/services/ai-app-development-companies' },
      { ladder_id: 'lad_mw28vc20jc4w', keyword: 'ai app development', rung: 2, page_no: 3, status: 'planned', target_url: D + '/services/ai-app-development' }];
    const r53 = SP.mayRefresh(D + '/services/ai-app-development-companies', 'ai app development', { ladders: dv, logs: [], market: 'AE' });
    check('D1 / D10: rung 53 "ai app development" may not be written onto rung 52\'s page by words alone', !r53.ok && r53.owner.search === 'ai app development companies', J(r53));
    const top = (h) => h.map(x => 'https://' + x);
    const serps = SP.serpIndex([{ keyword: 'ai app development', checked_at: '2026-11-18T00:00:00Z', top: top(['a.com/x', 'b.com/y', 'c.com/z', 'd.com/1', 'e.com', 'f.com', 'g.com']) },
      { keyword: 'ai app development companies', checked_at: '2026-11-18T00:00:00Z', top: top(['a.com/x', 'b.com/y', 'c.com/z', 'h.com', 'i.com', 'j.com', 'k.com']) },
      { keyword: 'ai development companies', checked_at: '2026-11-18T00:00:00Z', top: top(['a.com/x', 'm.com', 'n.com', 'o.com', 'p.com', 'q.com', 'r.com']) },
      { keyword: 'old reading', checked_at: '2026-09-01T00:00:00Z', top: top(['a.com/x', 'b.com/y', 'c.com/z']) }], { since: '2026-10-20T00:00:00Z' });
    check('D11: 3 of the top 7 shared = the same search (the stored readings only); 1 of 7 = not; an old reading is not used', SP.serpSame('ai app development', 'ai app development companies', serps) && !SP.serpSame('ai app development', 'ai development companies', serps) && !serps[LRU.wordsKey('old reading')], J(Object.keys(serps)));
    check('D11: with the readings, rung 53 IS the same search as rung 52 (its page may be improved for it); words first, results pages second', SP.mayRefresh(D + '/services/ai-app-development-companies', 'ai app development', { ladders: dv, logs: [], market: 'AE', serps }).how === 'same_search', '');
    const pub = SP.ownerOf(G, { ladders: [], logs: LOGS });
    check('a page we published for a search belongs to it (the content-log page first published there)', pub && pub.search === 'crm service provider in uae' && pub.source === 'content_log', J(pub));
  });

  await guard('CR23E16 the Content Cadence (shared fixture)', async () => {
    reset(); const SN = 'CR23E16 D9 / D10 / ADOPT — the Content Cadence on harness/fixtures/cr23_e1_cadence.json (the app mirror runs the same file)'; begin(SN); const check = mkCheck(SN);
    const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'cr23_e1_cadence.json'), 'utf8'));
    const items = (arr) => (arr && arr.length ? arr : [{}]).map(j => ({ json: j }));
    const RealDate = Date;
    for (const c of FX.cases) {
      reset(); const t = c.tables;
      mock('Manual Run', [{ json: c.trigger || {} }]);
      for (const [n, k] of [['Load Sites', 'sites'], ['Load Cadence', 'cadence'], ['Load Ladders', 'ladders'], ['Load Query History', 'query_history'], ['Load Trends', 'trends'], ['Load Content Log', 'content_log'],
        ['Load Ladder Settings', 'ladder_settings'], ['Load Main Keyword Ranks', 'ranks'], ['Load AI Targets (Cadence)', 'ai_targets'], ['Load Monitors (Cadence)', 'monitors'], ['Load Pages (Cadence)', 'pages'],
        ['Load AI Brands (Cadence)', 'ai_brands'], ['Load Skips (Cadence)', 'skips'], ['Load Cost (Cadence)', 'cost'], ['Load Cycle Jobs (Cadence)', 'cycle_jobs'], ['Load Profiles (Cadence)', 'profiles']]) mock(n, items(t[k]));
      mock('Load AI Targets Writing (Cadence)', items([]));
      const TT = RealDate.parse(c.now); class FD extends RealDate { constructor(...a) { if (a.length) super(...a); else super(TT); } static now() { return TT; } }
      global.Date = FD; let out; try { out = (await run('Cadence Plan', [{ json: {} }])).map(i => i.json); } finally { global.Date = RealDate; }
      const e = c.expect; const kw = (j) => String(j.keyword || '').toLowerCase();
      const pick = out.find(j => kw(j) === e.keyword && j.body);
      const all = J(out);
      console.log('   ' + c.name + ' ->', J(pick ? { existing: pick.body.existing_page_url, target: pick.body.ladder_target_url } : null), '| items:', J(out.map(j => [j.keyword || j.reason || '', j.body ? 'body' : '', j.nothing_to_do ? 'nothing' : ''])).slice(0, 600));
      if (e.never_existing) {
        check(c.name + ': ' + c.doc, !(pick && pick.body.existing_page_url === e.never_existing) && !out.some(j => j.body && j.body.existing_page_url === e.never_existing && kw(j) === e.keyword), J(pick && pick.body));
        check(c.name + ': it waits as a suggestion with the owner\'s search named', all.includes('"owner_held"') && all.includes(e.owner_search) && /would rewrite your page/.test(all), all.slice(0, 600));
        // CR23 fix round (REVIEW_ENGINE M1): with the page's real Search Console queries the held item is still IN the suggestions (never
        // dropped as "a live page already answers" by the very page it was held off); H3: a superset query is held the same way
        const sugs = out.flatMap(j => ((j.facts || {}).suggestions || j.suggestions || []).map(x => String(x.keyword || '').toLowerCase()));
        if (e.suggested) check(c.name + ': M1, the held item is listed in the suggestions (suggestions), not under covered_by_live_pages', sugs.includes(e.keyword) && !out.some(j => ((j.facts || {}).covered_by_live_pages || j.covered_by_live_pages || []).some(x => String(x.keyword || '').toLowerCase() === e.keyword)), J(sugs));
        for (const a of e.also || []) check(c.name + ': H3, "' + a.keyword + '" is never written onto the main page and waits as a suggestion', !out.some(j => j.body && j.body.existing_page_url === a.never_existing && kw(j) === a.keyword) && sugs.includes(a.keyword), J(sugs));
      } else if (e.target_url != null) {
        check(c.name + ': ' + c.doc, pick && pick.body.ladder_target_url === e.target_url && (pick.body.existing_page_url || '') === e.existing, J(pick && pick.body));
      } else {
        check(c.name + ': ' + c.doc, pick && pick.body.existing_page_url === e.existing, J(pick && pick.body));
      }
    }
  });

  await guard('CR23E18 D12 kept page, archived owners, row market, page_choice', async () => {
    reset(); const SN = 'CR23E18 REVIEW_A1 M3 / M5 — today\'s rows: the D12 kept page is improved (not the address an improvement landed on); archived ladders own nothing; a row\'s own market; page_choice passes'; begin(SN); const check = mkCheck(SN);
    if (!SP) { check('the site-pages kit (SP) is inlined', false, 'SP missing'); return; }
    const Y = T + '/crm-service-provider-uae';
    const row50 = { ladder_id: LID, keyword: 'crm service provider', rung: 4, page_no: 5, status: 'published', target_url: Y, page_exists: true, country: 'United Arab Emirates',
      target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2' };
    const logsNow = [LOGS[0], LOGS[1], { ...LOGS[2], status: 'published', published_url: Y, published_at: '2026-11-18T10:29:59.434Z' }];
    const pagesNow = PAGES.concat([{ url: Y, title: 'CRM Service Provider in the UAE: How to Choose | Tech&', http_status: 200, status_at: '2026-11-19T01:20:00.000Z' }, { url: G, title: 'CRM Service Provider in UAE: How to Choose', http_status: 200, status_at: '2026-11-19T01:20:00.000Z' }]);
    const pa = SP.pageAction({ keyword: 'crm service provider', market: 'United Arab Emirates', ladder_id: LID, ladder_rung: 4, ladder_target_url: Y, ladder_row: row50, pages: pagesNow, logs: logsNow, ladders: [LADDERS[0], row50] });
    console.log('   today ->', J({ action: pa.action, existing: pa.existing_url, consolidate: pa.consolidate, why: pa.why }));
    // CR23 fix round (PLAN ADDENDUM 3, REVIEW_ENGINE H1): the page kept is the one consolidation's answer (K2 / K3), not E1's "the page the row
    // was meant to improve" (which flipped against the publish check every cycle). This fixture has no impressions: the ladder's own page is
    // kept (K2 third criterion), so the client's move /dynamics-365-crm-uae -> /crm-service-provider-uae is followed (K3) and the guide and the
    // copy go into it. With production's measurements (CR23R11) the guide is kept and the service page stays.
    check('ADDENDUM 3 (unmeasured): the run improves the ladder\'s own live page /crm-service-provider-uae, the page the consolidation keeps', pa.action === 'improve' && pa.existing_url === Y && pa.source === 'ladder', J(pa));
    check('ADDENDUM 3 (unmeasured): the guide, the improved page and the copy all go INTO the kept page, never the other way, never a chain', pa.consolidate.some(c => c.from === G && c.to === Y && c.kind === 'same_search')
      && pa.consolidate.some(c => c.from === X && c.to === Y && c.kind === 'improved_elsewhere') && pa.consolidate.some(c => c.from === X2 && c.to === Y && c.kind === 'copy') && !pa.consolidate.some(c => c.to !== Y), J(pa.consolidate));
    const meas = pagesNow.map(p => ({ ...p, impressions: p.url === X ? 707 : p.url === X2 ? 25 : p.url === G ? 484 : p.url === Y ? 0 : 0 }));
    const pm = SP.pageAction({ keyword: 'crm service provider', market: 'AE', ladder_id: LID, ladder_target_url: Y, ladder_row: row50, pages: meas, logs: logsNow, ladders: [LADDERS[0], row50] });
    check('ADDENDUM 3 (measured as on production): the guide Google shows is kept and improved; our 0-impression page goes into it; the service page keeps its copy', pm.existing_url === G && pm.consolidate.some(c => c.from === Y && c.to === G && c.kind === 'same_search') && !pm.consolidate.some(c => c.from === X), J(pm));
    check('improvesOf reads the old row\'s target_why too (E2 publish side)', SP.improvesOf({ existing_page_url: '' }, row50) === X, SP.improvesOf({}, row50));
    const own = SP.ownerOf(Y, { ladders: [row50], logs: logsNow, market: 'AE' });
    check('ownerOf: the ladder\'s live page belongs to row 50; the page it was meant to improve is no longer held once the row is live elsewhere (K3 decides it)', own && own.search === 'crm service provider' && SP.ownerOf(X, { ladders: [row50], logs: logsNow, market: 'AE' }) === null, J(own));
    const arch = SP.ownerOf(Y, { ladders: [row50], logs: [], market: 'AE', settings: [{ ladder_id: LID, status: 'archived' }] });
    check('an archived ladder owns no page', arch === null && SP.mayRefresh(Y, 'evergreen crm', { ladders: [row50], logs: [], market: 'AE', settings: [{ ladder_id: LID, status: 'archived' }] }).ok, J(arch));
    const pk = { ladder_id: 'lad_pk', keyword: 'crm service provider', rung: 4, status: 'published', target_url: T + '/crm-pakistan', page_exists: true, country: 'Pakistan' };
    const mr = SP.mayRefresh(T + '/crm-pakistan', 'crm service provider', { ladders: [pk], logs: [], market: 'United Arab Emirates' });
    check('a ladder row\'s own market: the Pakistan row\'s page is not rewritten for the UAE search of the same words, and it is never adopted for it', !mr.ok && mr.how === 'other_market' && !TELL.test(mr.why)
      && !SP.sameSearchOwn('crm service provider', { ladders: [pk], logs: [], pages: [{ url: T + '/crm-pakistan', http_status: 200 }], market: 'AE' }).length, J(mr));
    const ni = async (body) => (await run('Normalize Input', [{ json: { headers: { 'content-type': 'application/json' }, params: {}, query: {}, body: { mode: 'keyword', keyword: 'crm service provider', country: 'United Arab Emirates', domain: 'techand.ai', callback_url: 'https://hooks.example.com/x', ...body } } }]))[0].json;
    const a1 = await ni({ page_choice: 'new' }), a2 = await ni({ page_choice: ' NEW ' }), a3 = await ni({ page_choice: 'auto' }), a4 = await ni({});
    check('M5: Normalize Input passes page_choice by its exact key (new, or empty for anything else)', a1.page_choice === 'new' && a2.page_choice === 'new' && a3.page_choice === '' && a4.page_choice === '', J([a1.page_choice, a2.page_choice, a3.page_choice, a4.page_choice]));
  });

  await guard('CR23E17 the Rank Tracker sends the improvement', async () => {
    reset(); const SN = 'CR23E17 RC1 sibling — the Rank Tracker\'s next page for a rung whose planned address is a live page is an improvement of that page'; begin(SN); const check = mkCheck(SN);
    const src = fs.readFileSync(path.join(CD, 'Tracker_Report.js'), 'utf8');
    check('Tracker Report decides the page by the one rule (SP.pageAction) and never maps a rung onto another search\'s page (SP.mayRefresh)', /const pageActT = \(p\) => \{ const pa = SP\.pageAction\(/.test(src) && /SP\.mayRefresh\(m\.url, r\.keyword, \{ \.\.\.ownT, market: ownT\.market, source: 'ladder' \}\)/.test(src) && src.includes(': pageActT(firstPending)'), 'Tracker_Report.js');
    if (!SP) return;
    const pa = SP.pageAction({ keyword: 'crm service provider', market: 'United Arab Emirates', ladder_id: LID, ladder_target_url: X, ladder_row: LADDERS[2], pages: PAGES, logs: LOGS, ladders: LADDERS });
    check('the rule it calls: the live main page is improved', pa.action === 'improve' && pa.existing_url === X, J(pa));
  });
};
