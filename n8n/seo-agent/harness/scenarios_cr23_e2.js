// CR23E2-1 .. CR23E2-11 (client report 2026-11-23, techand.ai "the CRM ladder is stuck"; package E2, build section 203; private:
// ~/seo-agent-secrets/client-reports-2026-11-23/PLAN.md D4 / D5 / D6 / D9 / D12, INV_3_engine.md C, INV_1_prod_scan.md T2 / D1 / D6).
// The publish path, on fixtures shaped from production:
//   * exec 15695: content-log row 68 (existing_page_url '', planned at the live page's slug) and ladder row 50 (page_exists true, target
//     /dynamics-365-crm-uae, "already answers this search, so it is improved"); the page went live at /crm-service-provider-uae while the old
//     page still answered 200 -> before: verify ok, refresh_of '', the row's target overwritten;
//   * run 13216's content-log row 64 (an AI-answer guide, existing_page_url '') published at /insights/dynamics-365-crm-uae;
//   * techand publish check 16189 (D9): a striking refresh rewrote the ERP ladder's main page for another search, "carries both keywords";
//   * devaicon publish check 17668 (D12): ladder row 53 moved to the copy address /services/ai-app-development-companies-2.
// Every non-control check fails on the code before this change (246dca32). Called from scenarios_v5.js (one line).
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => { try { return JSON.stringify(x); } catch (e) { return String(x); } };
  const src = (name) => { try { return fs.readFileSync(path.join(CD, name.replace(/[^A-Za-z0-9_.-]+/g, '_') + '.js'), 'utf8'); } catch (e) { return ''; } };
  const kit = (file, name) => { const s = src(file); const a = s.indexOf('const ' + name + ' = (() =>'); if (a < 0) return null; const b = s.indexOf('\n})();', a); if (b < 0) return null;
    try { return new Function('URL', 'structuredClone', s.slice(a, b + 6) + '\nreturn ' + name + ';')(undefined, undefined); } catch (e) { return null; } };
  const T = 'https://www.techand.ai', DV = 'https://devaicon.com';
  const X = T + '/dynamics-365-crm-uae', X2 = T + '/dynamics-365-crm-uae-2', Y = T + '/crm-service-provider-uae', AIG = T + '/insights/dynamics-365-crm-uae', CFC = T + '/insights/crm-for-customers';
  const NOWISH = new Date(Date.now() - 2 * 864e5).toISOString();
  const words = (n, w) => Array.from({ length: n }, () => w).join(' ');
  const html = ({ title, h1, paras }) => '<!doctype html><html><head><title>' + title + '</title><meta name="description" content="' + words(9, 'A plain description of this page for the reader.').slice(0, 140) + '">'
    + '<link rel="canonical" href="#"><script type="application/ld+json">{"@type":"WebPage"}</script></head><body><main><article><h1>' + h1 + '</h1>'
    + (paras || []).map(p => '<p>' + p + '</p>').join('') + '<p>' + words(120, 'context') + '.</p></article></main></body></html>';
  const ok200 = (h) => ({ statusCode: 200, statusMessage: 'OK', headers: { 'content-type': 'text/html; charset=utf-8' }, data: h });
  const logRow = (o) => ({ site_id: 'site_techand-ai', domain: 'techand.ai', source: 'ladder', page_type: 'Service Page', existing_page_url: '', rung: 0, ladder_id: '', request_id: '', started_at: '2026-11-16T12:19:41.582Z', status: 'written', published_url: '', published_at: '', week: '2026-11-16', planned_slug: '', planned_title: '', planned_h1: '', ...o });
  const ladRow = (o) => ({ domain: 'techand.ai', ladder_id: 'lad_mw0goinsniv1', head_keyword: 'crm service provider', country: 'United Arab Emirates', page_type: 'Service Page', supporting: '', target_why: '', ...o });
  // production rows (crm_ladder.jsonl / tech_log.jsonl), as they stood before the 11-18 publish check
  const ROW46 = ladRow({ rung: 2, keyword: 'crm for customers', target_url: CFC, page_exists: true, status: 'published', page_type: 'Guide' });
  const ROW50 = ladRow({ rung: 4, keyword: 'crm service provider', target_url: X, page_exists: true, status: 'written', target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2',
    supporting: 'crm implementation partner uae, dynamics 365 crm partner dubai, crm service provider dubai' });
  const LOG23 = logRow({ keyword: 'crm for customers', ladder_id: 'lad_mw0goinsniv1', rung: 2, request_id: '7338', status: 'published', published_url: CFC, published_at: '2026-11-06T07:37:59.297Z', page_type: 'Guide' });
  const LOG64 = logRow({ keyword: 'crm service provider in uae', source: 'app', page_type: 'Guide', request_id: '13215', status: 'published', published_url: AIG, published_at: NOWISH, planned_slug: null, planned_title: null, planned_h1: null });
  const LOG68 = logRow({ keyword: 'crm service provider', ladder_id: 'lad_mw0goinsniv1', rung: 4, request_id: '14918', planned_slug: 'dynamics-365-crm-uae', planned_title: 'CRM Service Provider in the UAE: How to Choose | Tech&', planned_h1: 'Choosing a CRM Service Provider in the UAE' });
  // seo_pages as of 2026-11-18 (neither of our two guides in it yet: the inventory lag)
  const PAGES = [{ site_id: 'site_techand-ai', url: X, title: 'Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&', h1: 'Dynamics 365 CRM Services in Dubai and the UAE', source: 'sitemap', http_status: 200, status_at: NOWISH, impressions: 410, clicks: 3 },
    { site_id: 'site_techand-ai', url: X2, title: 'Dynamics 365 CRM Services UAE | Tech&', h1: 'Dynamics 365 CRM Services in UAE', source: 'sitemap', http_status: 200, status_at: NOWISH },
    { site_id: 'site_techand-ai', url: CFC, title: 'CRM for Customers: How to Choose One in the UAE | Tech&', h1: 'CRM for Customers: What It Does and How UAE Businesses Choose One', source: 'sitemap', http_status: 200, status_at: NOWISH },
    { site_id: 'site_techand-ai', url: T + '/business-central-uae', title: 'Business Central Partner in UAE | Tech&', h1: 'Business Central for UAE companies', source: 'sitemap', http_status: 200, status_at: NOWISH },
    { site_id: 'site_techand-ai', url: T + '/contact', title: 'Contact Tech& in the UAE', h1: 'Contact us', source: 'sitemap', http_status: 200, status_at: NOWISH }];
  const Y_HTML = html({ title: 'CRM Service Provider in the UAE: How to Choose | Tech&', h1: 'Choosing a CRM Service Provider in the UAE',
    paras: ['A CRM service provider in the UAE sets up the system your team sells and serves with.', 'Compare each crm service provider on delivery, support and local data rules.', 'Ask any crm service provider for references from UAE companies like yours.'] });
  const AIG_HTML = html({ title: 'CRM Service Provider in UAE: How to Choose | Tech&', h1: 'CRM Service Provider in the UAE: How to Choose the Right Partner',
    paras: ['Choosing a crm service provider in uae starts with what your team needs.', 'A crm service provider in uae should know local rules.', 'Ask a crm service provider in uae for references.'] });
  const publish = async (o) => {
    reset();
    const n = await run('Normalize Input', { body: { mode: 'published', domain: o.domain || 'techand.ai', callback_url: 'https://hooks.example.com/x', request_id: 'pub-' + Math.random().toString(36).slice(2, 8), ...o.body } });
    mock('Load Content Log (Published)', (o.logs || []).map(json => ({ json })));
    mock('Load Ladders (Published)', ((o.ladders && o.ladders.length) ? o.ladders : [{}]).map(json => ({ json })));
    mock('Load Query History (Published)', [{ json: {} }]);
    mock('Load Pages (Published)', ((o.pages && o.pages.length) ? o.pages : [{}]).map(json => ({ json })));
    const plan = (await run('Updated Address Plan', [{ json: {} }]))[0].json;
    if (o.old) mock('Fetch Updated Address', [{ json: o.old }]);
    mock('Fetch Published Page', o.html);
    const c = (await run('Publish Check', [{ json: {} }]))[0].json;
    return { c, n: n[0].json, plan };
  };
  const PAGE_COLS = (() => { const m = src('Publish Check').match(/const PAGE_COLS = (\[[^\]]*\]);/); try { return m ? JSON.parse(m[1]) : []; } catch (e) { return []; } })();
  const cons = (row) => { try { return JSON.parse((row && row.consolidate_json) || '[]'); } catch (e) { return null; } };

  await guard('CR23E2-1 exec 15695: the ladder page published at another address', async () => {
    const SN = 'CR23E2-1 (exec 15695) the ladder\'s main page, planned as an improvement of /dynamics-365-crm-uae (row 50 page_exists, its content-log row silent), reported at /crm-service-provider-uae while the old page answers 200: refresh_other_address, nothing written, the row keeps its target';
    begin(SN); const check = mkCheck(SN);
    const { c, plan } = await publish({ body: { keyword: 'crm service provider', content_request_id: '14918', url: Y }, logs: [LOG23, LOG64, LOG68], ladders: [ROW46, ROW50], pages: PAGES, html: ok200(Y_HTML),
      old: { statusCode: 200, headers: {}, data: '<html></html>' } });
    check('the old-address plan reads the page the draft improves from the ladder row (was skipped: the content log was silent)', plan.skip === false && plan.old_url === X, J(plan));
    check('the publish check names the page it improves and refuses the other address (before: verify ok, refresh_of "")', c.improves_url === X && c.verify === 'refresh_other_address' && c.verify_evidence && c.verify_evidence.refresh_of === X && c.confirmable === true, J({ imp: c.improves_url, v: c.verify, ev: c.verify_evidence && c.verify_evidence.refresh_of }));
    check('nothing is recorded: no ladder update (before: target_url overwritten with the new address), the log row keeps its state, no page row', c.recorded_live === false && c.ladder_row === null && c.log_row.status === 'written' && c.log_row.published_url === '' && c.page_row === null, J({ rec: c.recorded_live, lad: c.ladder_row, row: c.log_row.status, pr: c.page_row }));
    check('the old address was read without following redirects and answered 200 (the evidence says so)', c.verify_evidence.old_address && c.verify_evidence.old_address.status === 200 && c.verify_evidence.old_address.moved_here === false, J(c.verify_evidence.old_address));
    // CR26 U1 (PLAN O4): "a new version of" the page, two explicit choices, no direction guessed (before: "redirect the old address to the new one")
    check('the message says what to do, in plain words', /new version of https:\/\/www\.techand\.ai\/dynamics-365-crm-uae/.test(c.verify_message) && /Put the new text on https:\/\/www\.techand\.ai\/dynamics-365-crm-uae and keep its address/.test(c.verify_message) && /permanent \(301\) redirect/.test(c.verify_message) && !/[—…“”]/.test(c.verify_message), c.verify_message);
  });

  await guard('CR23E2-2 the owner confirms the other address', async () => {
    const SN = 'CR23E2-2 (exec 15695, confirmed) recorded at /crm-service-provider-uae: the ladder row keeps improves_url, gets moved_from and a consolidate step; the content log records the page it improved, the live title and heading; the inventory gets our page at once; our AI guide for the same search is named';
    begin(SN); const check = mkCheck(SN);
    const { c } = await publish({ body: { keyword: 'crm service provider', content_request_id: '14918', url: Y, confirm_mismatch: true }, logs: [LOG23, LOG64, LOG68], ladders: [ROW46, ROW50], pages: PAGES, html: ok200(Y_HTML),
      old: { statusCode: 200, headers: {}, data: '' } });
    const L = c.ladder_row || {}, K = cons(L) || [];
    check('recorded on the owner\'s confirmation', c.recorded_live === true && c.confirmed === true && c.log_row.status === 'published' && c.log_row.published_url === Y, J({ rec: c.recorded_live, v: c.verify }));
    // CR26 fix round (PLAN O4, REVIEW_ENGINE L9, owner decision): a confirmed other address is "Keep it as a separate page": a page of its own beside
    // the one it was meant to update, with no move recorded and no redirect asked (before: existing_page_url = X, moved_from = X, an improved_elsewhere step)
    check('the content log records a page of its own (no existing_page_url: the other page did not change) and the choice in the publish note', c.log_row.existing_page_url === '' && /Kept as a separate page beside https:\/\/www\.techand\.ai\/dynamics-365-crm-uae/.test(c.log_row.publish_note || ''), J(c.log_row));
    check('the ladder row follows the live page, keeps improves_url (what the plan knew) and records no move off the other page', L.target_url === Y && L.improves_url === X && L.moved_from === '' && L.status === 'published' && L.page_exists === true, J(L));
    check('consolidate_json carries no step between the two pages the client chose to keep apart', !K.some(k => [k.from, k.to].includes(X) && [k.from, k.to].includes(Y)), J(K));
    check('published_title / published_h1 are the live page\'s own', c.log_row.published_title === 'CRM Service Provider in the UAE: How to Choose | Tech&' && c.log_row.published_h1 === 'Choosing a CRM Service Provider in the UAE', J([c.log_row.published_title, c.log_row.published_h1]));
    check('the page row for seo_pages: exactly the table columns, our title and heading, 200 now, source ours', !!c.page_row && PAGE_COLS.length > 10 && J(Object.keys(c.page_row).sort()) === J([...PAGE_COLS].sort()) && c.page_row.url === Y && c.page_row.http_status === 200 && c.page_row.source === 'ours' && /How to Choose/.test(c.page_row.title),
      J({ keys: c.page_row && Object.keys(c.page_row), cols: PAGE_COLS }));
    check('our AI guide for the same search (published 11-12, not in the inventory, no title on file) is named: "One page for this search", the ladder page kept',
      (c.same_search || []).some(x => x.url === AIG) && (c.checks || []).some(k => k.name === 'One page for this search' && k.ok === false && /insights\/dynamics-365-crm-uae/.test(k.detail)) && (c.consolidate || []).some(k => k.from === AIG && k.to === Y && k.kind === 'same_search') && K.some(k => k.from === AIG && k.to === Y && k.kind === 'same_search'),
      J({ ss: c.same_search, cons: c.consolidate }));
    check('the page it improves is never "another page" here (the verify note covers it) and the duplicate check says what it read', !(c.same_search || []).some(x => x.url === X) && c.duplicate_check && c.duplicate_check.checked === true && c.duplicate_check.pages >= 5, J(c.duplicate_check));
    check('the note says the page stays and no redirect is asked (CR26 fix round, O4)', /stays as it is/.test(c.verify_note) && /separate page/.test(c.verify_note) && !/Redirect it to/.test(c.verify_note) && !/Redirect it to/.test(c.summary), c.verify_note);
    const page = (await run('Page Row (Published)', [{ json: {} }]))[0].json;
    check('Page Row (Published) hands the row to the upsert', page.url === Y && page.site_id === 'site_techand-ai' && !page.skip, J(page));
    const cb = (await run('Build Published Response', [{ json: { ...c, stored: true } }]))[0].json;
    check('the callback carries the structured fields the app reads (improves_url, same_search, consolidate, duplicate_check, the ladder row\'s improves_url / moved_from / consolidate_json)',
      cb.improves_url === X && Array.isArray(cb.same_search) && !cb.consolidate.some(k => k.kind === 'improved_elsewhere' && k.from === X && k.to === Y) && cb.duplicate_check && cb.duplicate_check.checked === true
      && cb.ladder && cb.ladder.improves_url === X && cb.ladder.moved_from === '' && typeof cb.ladder.consolidate_json === 'string' && cb.copy_of === '' && cb.owner_lost === null, J({ imp: cb.improves_url, lad: cb.ladder, cons: cb.consolidate }));
    const lad = (await run('Published Ladder Row', [{ json: c }]))[0].json;
    check('Published Ladder Row hands the three structured columns to the update', lad.improves_url === X && lad.moved_from === '' && typeof lad.consolidate_json === 'string', J(lad));
  });

  await guard('CR23E2-3 the move done right', async () => {
    const SN = 'CR23E2-3 (control, the devaicon positive case D6) the old address answers 301 to the new one: verified, the moved note, the consolidate step already done';
    begin(SN); const check = mkCheck(SN);
    const { c } = await publish({ body: { keyword: 'crm service provider', content_request_id: '14918', url: Y }, logs: [LOG68], ladders: [ROW50], pages: PAGES, html: ok200(Y_HTML),
      old: { statusCode: 301, headers: { location: Y }, data: '' } });
    const K = cons(c.ladder_row);
    check('verify ok with the moved note, recorded', c.verify === 'ok' && c.recorded_live === true && /now redirects here permanently/.test(c.verify_note), J({ v: c.verify, note: c.verify_note }));
    check('the ladder row moved with its history; the step is recorded as done', c.ladder_row.target_url === Y && c.ladder_row.moved_from === X && (K || []).some(k => k.kind === 'improved_elsewhere' && k.from === X && k.done_at), J(c.ladder_row));
  });

  await guard('CR23E2-4 run 13216: our AI guide published', async () => {
    const SN = 'CR23E2-4 (run 13216, content-log row 64, existing_page_url "") the AI-answer guide reported at /insights/dynamics-365-crm-uae: recorded, the inventory gets it the same minute, its live title is kept, the duplicate check reads the site with our pages in it';
    begin(SN); const check = mkCheck(SN);
    const L64 = { ...LOG64, status: 'written', published_url: '', published_at: '' };
    const { c } = await publish({ body: { keyword: 'crm service provider in uae', content_request_id: '13215', url: AIG }, logs: [LOG23, L64], ladders: [ROW46, { ...ROW50, status: 'published' }], pages: PAGES.slice(0, 3), html: ok200(AIG_HTML) });
    check('recorded as a new page (row 64 improves nothing on record)', c.verify === 'ok' && c.recorded_live === true && c.improves_url === '', J({ v: c.verify, imp: c.improves_url }));
    check('the inventory row is written at publish (before: it arrived 7 days later with the sitemap read)', !!c.page_row && c.page_row.url === AIG && c.page_row.http_status === 200 && c.page_row.title === 'CRM Service Provider in UAE: How to Choose | Tech&', J(c.page_row));
    check('the content log keeps the live title and heading', c.log_row.published_title === 'CRM Service Provider in UAE: How to Choose | Tech&' && /Right Partner/.test(c.log_row.published_h1), J(c.log_row));
    check('the duplicate check ran over the site\'s pages with ours (never a silent 0)', c.duplicate_check && c.duplicate_check.checked === true && c.duplicate_check.pages >= 3, J(c.duplicate_check));
    // the ladder's main page for "crm service provider" is the same search in the UAE once the market-aware same-search rule (PLAN D2, package
    // E1: LRU.sameSearch(a, b, market)) is in this build; before it, the words differ ("uae") and this check is not asserted
    const LRU = kit('Publish Check', 'LRU');
    const marketAware = !!(LRU && LRU.sameSearch('crm service provider', 'crm service provider in uae', 'AE'));
    console.log('   market-aware same search (E1, PLAN D2) in this build:', marketAware);
    if (marketAware) check('with D2: the service page the ladder holds for the same search is named, kept (the ladder page), this guide to be redirected into it',
      (c.same_search || []).some(x => x.url === X) && (c.consolidate || []).some(k => k.from === AIG && k.to === X && k.kind === 'same_search'), J({ ss: c.same_search, cons: c.consolidate }));
  });

  await guard('CR23E2-5 a normal new page', async () => {
    const SN = 'CR23E2-5 (regression) a new ladder page published at its planned address: verified, the row\'s structured columns empty, the content log improves nothing';
    begin(SN); const check = mkCheck(SN);
    const NEW = 'https://www.techand.ai/crm-whatsapp-integration-uae';
    const lr = ladRow({ ladder_id: 'lad_new', rung: 2, keyword: 'crm whatsapp integration', target_url: NEW, page_exists: false, status: 'written', page_type: 'Guide' });
    const lg = logRow({ keyword: 'crm whatsapp integration', ladder_id: 'lad_new', rung: 2, request_id: '9001', planned_slug: 'crm-whatsapp-integration-uae', page_type: 'Guide' });
    const { c, plan } = await publish({ body: { keyword: 'crm whatsapp integration', content_request_id: '9001', url: NEW }, logs: [lg], ladders: [lr], pages: PAGES,
      html: ok200(html({ title: 'CRM WhatsApp Integration in the UAE | Tech&', h1: 'CRM WhatsApp Integration for UAE Teams', paras: ['crm whatsapp integration helps teams.', 'crm whatsapp integration setup.', 'crm whatsapp integration costs.'] })) });
    check('no old address to read', plan.skip === true, J(plan));
    check('verified and recorded, the target is the live page', c.verify === 'ok' && c.recorded_live === true && c.ladder_row.target_url === NEW && c.ladder_row.status === 'published', J({ v: c.verify, lad: c.ladder_row }));
    check('improves_url / moved_from empty, consolidate "[]", content log existing_page_url ""', c.ladder_row.improves_url === '' && c.ladder_row.moved_from === '' && c.ladder_row.consolidate_json === '[]' && c.log_row.existing_page_url === '', J(c.ladder_row));
    check('no "One page for this search" advice for a page with no twin', !(c.checks || []).some(k => k.name === 'One page for this search') && (c.same_search || []).length === 0, J(c.same_search));
  });

  await guard('CR23E2-6 a deliberate separate page', async () => {
    const SN = 'CR23E2-6 (regression, PLAN D1 choice "new") a page written on purpose at its own address (planned_slug not the target\'s) beside a live ladder page: judged as a new page, never "an update of" the ladder page';
    begin(SN); const check = mkCheck(SN);
    const lg = { ...LOG68, planned_slug: 'crm-service-provider-guide' };
    const NEWG = T + '/crm-service-provider-guide';
    const { c } = await publish({ body: { keyword: 'crm service provider', content_request_id: '14918', url: NEWG }, logs: [lg], ladders: [ROW50], pages: PAGES, html: ok200(Y_HTML) });
    check('improves nothing, verified as a new page', c.improves_url === '' && c.verify === 'ok', J({ imp: c.improves_url, v: c.verify }));
  });

  await guard('CR23E2-7 a refused refresh at another address', async () => {
    const SN = 'CR23E2-7 (regression) a content-log refresh of a named page sent at another address without a confirmation: refused, nothing written, no page row, no advice';
    begin(SN); const check = mkCheck(SN);
    const lg = logRow({ keyword: 'dynamics 365 crm', source: 'app', request_id: '9100', existing_page_url: X });
    const { c } = await publish({ body: { keyword: 'dynamics 365 crm', content_request_id: '9100', url: Y }, logs: [lg], ladders: [ROW46], pages: PAGES, html: ok200(Y_HTML), old: { statusCode: 200, headers: {}, data: '' } });
    check('refresh_other_address, nothing recorded', c.verify === 'refresh_other_address' && c.recorded_live === false && c.ladder_row === null && c.page_row === null && (c.same_search || []).length === 0 && c.log_row.status === 'written', J({ v: c.verify, pr: c.page_row }));
  });

  await guard('CR23E2-8 D9 the ERP ladder page rewritten for another search', async () => {
    const SN = 'CR23E2-8 (D9, techand publish check 16189) a striking refresh for "evergreen erp cloud dynamics 365" of the ERP ladder\'s main page: the three ladder searches are read on the live page, appear nowhere, and the check says so with the step (before: "the page now carries both keywords")';
    begin(SN); const check = mkCheck(SN);
    const ERPU = T + '/insights/is-microsoft-dynamics-365-an-erp-system';
    const er = (o) => ladRow({ ladder_id: 'lad_mvjsa7995bsr', head_keyword: 'dynamics 365 erp system', target_url: ERPU, page_exists: true, status: 'published', page_type: 'Guide', ...o });
    const lads = [er({ rung: 2, keyword: 'is microsoft dynamics 365 an erp system' }), er({ rung: 2, keyword: 'microsoft dynamics erp', status: 'merged' }), er({ rung: 4, keyword: 'dynamics 365 erp system' })];
    const lg = logRow({ keyword: 'evergreen erp cloud dynamics 365', source: 'striking', page_type: 'Guide', request_id: 'cad_20261119_techand-ai_2', existing_page_url: ERPU });
    const EV = html({ title: 'Evergreen ERP Cloud Dynamics 365 | Tech&', h1: 'Evergreen ERP in Dynamics 365 Cloud: A UAE Guide to Staying Current Without Breaking Compliance',
      paras: ['Evergreen erp cloud dynamics 365 means updates arrive in release waves.', 'Plan each release wave and test it.', 'Evergreen erp cloud dynamics 365 keeps you current.'] });
    const { c } = await publish({ body: { keyword: 'evergreen erp cloud dynamics 365', content_request_id: 'cad_20261119_techand-ai_2', url: ERPU }, logs: [lg], ladders: lads, pages: PAGES, html: ok200(EV) });
    check('verified at the page it updates (the refresh did go live)', c.verify === 'ok' && c.recorded_live === true, J({ v: c.verify }));
    // CR23 fix round (REVIEW_ENGINE M4): the search the page BELONGS to (SP.ownerOf: the ladder's main page) is read, not every keyword ever
    // published there (was: all three ladder searches, so one old word in the title hid the loss)
    check('the owner\'s search is read on the live page and is not carried', c.verify_evidence && Array.isArray(c.verify_evidence.owners_read) && c.verify_evidence.owners_read.length === 1 && c.verify_evidence.owners_read[0].keyword === 'dynamics 365 erp system' && !c.verify_evidence.owners_read[0].carried, J(c.verify_evidence && c.verify_evidence.owners_read));
    // M4 probe: a refresh keyword of 10-29 ("microsoft dynamics erp", a content-log row published there) in the new title no longer hides the loss
    const MDE = html({ title: 'Microsoft Dynamics ERP: Evergreen Cloud Updates | Tech&', h1: 'Evergreen ERP in Dynamics 365 Cloud', paras: ['Evergreen erp cloud dynamics 365 updates.', 'Evergreen erp cloud dynamics 365 waves.', 'Evergreen erp cloud dynamics 365 again.'] });
    const lg15 = logRow({ keyword: 'microsoft dynamics erp', source: 'ladder', ladder_id: 'lad_mvjsa7995bsr', status: 'published', published_url: ERPU, published_at: '2026-10-29T13:14:55.211Z', existing_page_url: ERPU, request_id: 'r15' });
    const m4 = (await publish({ body: { keyword: 'evergreen erp cloud dynamics 365', content_request_id: 'cad_20261119_techand-ai_2', url: ERPU }, logs: [lg, lg15], ladders: lads, pages: PAGES, html: ok200(MDE) })).c;
    check('M4: an old refresh keyword in the new title does not hide that the page no longer targets its own search', !!m4.owner_lost && m4.owner_lost.keywords[0] === 'dynamics 365 erp system' && !/carries both keywords/.test(m4.summary), J({ ol: m4.owner_lost, sum: m4.summary }));
    check('no "carries both keywords"; a failed check "Still the page for ..." with the step (restore, or its own address)', !/carries both keywords/.test(c.summary)
      && (c.checks || []).some(k => /^Still the page for "/.test(k.name) && k.ok === false && /Put the earlier text back on this address, or publish the new text at an address of its own/.test(k.detail)) && !!c.owner_lost && !/[—…“”]/.test(c.owner_lost.text),
      J({ sum: c.summary, ol: c.owner_lost }));
    // control: the page still uses the owner's search (PV5 shape) -> "carries both keywords", no check
    const KEEP = html({ title: 'Dynamics 365 ERP System and Evergreen Cloud Updates | Tech&', h1: 'Dynamics 365 ERP System for UAE Companies: Evergreen Updates', paras: ['Evergreen erp cloud dynamics 365 updates.', 'Evergreen erp cloud dynamics 365 waves.', 'Evergreen erp cloud dynamics 365 again.'] });
    const k2 = (await publish({ body: { keyword: 'evergreen erp cloud dynamics 365', content_request_id: 'cad_20261119_techand-ai_2', url: ERPU }, logs: [lg], ladders: lads, pages: PAGES, html: ok200(KEEP) })).c;
    check('control: the owner search still in the heading -> "carries both keywords", no lost-search check', /carries both keywords/.test(k2.summary) && !k2.owner_lost && !(k2.checks || []).some(k => /^Still the page for/.test(k.name)), J({ sum: k2.summary }));
  });

  await guard('CR23E2-9 D12 a copy address never becomes the ladder page', async () => {
    const SN = 'CR23E2-9 (D12, devaicon publish check 17668) rung 53 "ai app development" confirmed at /services/ai-app-development-companies-2, a copy of rung 52\'s page: the row keeps its target, gets the copy -> original step, the check says where the text belongs (before: target_url = the -2 address)';
    begin(SN); const check = mkCheck(SN);
    const CO = DV + '/services/ai-app-development-companies', CO2 = CO + '-2', PLAN = DV + '/services/ai-app-development';
    const dl = (o) => ({ domain: 'devaicon.com', ladder_id: 'lad_mw28vc20jc4w', head_keyword: 'agentic ai development in uae', country: 'United Arab Emirates', page_type: 'Service Page', supporting: '', ...o });
    const R52 = dl({ rung: 2, keyword: 'ai app development companies', target_url: CO, page_exists: true, status: 'published' });
    const R53 = dl({ rung: 2, keyword: 'ai app development', target_url: PLAN, page_exists: false, status: 'written' });
    const L73 = { site_id: 'site_devaicon-com', domain: 'devaicon.com', keyword: 'ai app development', source: 'ladder', page_type: 'Service Page', existing_page_url: CO, rung: 2, ladder_id: 'lad_mw28vc20jc4w', request_id: '16374', started_at: '2026-11-20T10:00:00.000Z', status: 'written', published_url: '', published_at: '', week: '2026-11-20', planned_slug: 'ai-app-development' };
    const L59 = { ...L73, keyword: 'ai app development companies', existing_page_url: '', request_id: '7700', status: 'published', published_url: CO, published_at: '2026-11-06T09:00:00.000Z', planned_slug: '' };
    const DP = [{ site_id: 'site_devaicon-com', url: CO, title: 'AI App Development Companies in the UAE | Devaicon', h1: 'AI App Development Companies in the UAE', source: 'sitemap', http_status: 200, status_at: NOWISH, impressions: 9 }];
    const AH = html({ title: 'AI App Development UAE: Arabic & PDPL-Ready | Devaicon', h1: 'AI App Development in the UAE: What It Involves, What Drives Cost and How to Start', paras: ['ai app development in the uae.', 'ai app development costs.', 'ai app development steps.'] });
    // CR26 U1 (PLAN O4, client report 2026-11-26): a NEW VERSION of a page (content log 73 improves /services/ai-app-development-companies) sent at
    // a copy of that page is refused, also on a confirmation (before: recorded on the client's one tick, with "redirect the original to -2")
    const r0 = await publish({ domain: 'devaicon.com', body: { keyword: 'ai app development', content_request_id: '16374', url: CO2, confirm_mismatch: true }, logs: [L59, L73], ladders: [R52, R53], pages: DP, html: ok200(AH), old: { statusCode: 200, headers: {}, data: '' } });
    check('a new version sent at a copy of its page: refused even when confirmed, nothing written (CR26 U1, O4)', r0.c.verify === 'refresh_copy_address' && r0.c.recorded_live === false && r0.c.confirmable === false && r0.c.ladder_row === null, J({ v: r0.c.verify, rec: r0.c.recorded_live }));
    // D12 stays for a NEW page (no page to improve) published at a copy address of a live page: recorded, the row never takes the copy
    const L73n = { ...L73, existing_page_url: '' };
    const { c } = await publish({ domain: 'devaicon.com', body: { keyword: 'ai app development', content_request_id: '16374', url: CO2, confirm_mismatch: true }, logs: [L59, L73n], ladders: [R52, R53], pages: DP, html: ok200(AH), old: { statusCode: 200, headers: {}, data: '' } });
    const K = cons(c.ladder_row) || [];
    check('recorded; the content log says where it went live', c.recorded_live === true && c.log_row.published_url === CO2, J({ rec: c.recorded_live, v: c.verify }));
    check('the ladder row keeps its own target (never the -2 copy), its status and page_exists', !!c.ladder_row && c.ladder_row.target_url === PLAN && c.ladder_row.status === 'written' && c.ladder_row.page_exists === false && c.ladder_row.moved_from === '', J(c.ladder_row));
    check('the step is copy -> original (never the original redirected into the copy)', K.some(k => k.from === CO2 && k.to === CO && k.kind === 'copy') && !K.some(k => k.to === CO2) && (c.consolidate || []).some(k => k.from === CO2 && k.to === CO) && !(c.consolidate || []).some(k => k.to === CO2), J({ K, cons: c.consolidate }));
    // CR26 U1 (INV_B #6): the copy's text was written for "ai app development", not for the original's search: redirect it, keep the original's
    // own title and heading, move only what fits (before: "Put this text on" the original)
    check('a check says the copy is redirected to the original, which keeps its own title (the text was written for another search)', c.copy_of === CO && (c.checks || []).some(k => k.name === 'Published at its own address' && k.ok === false && /redirect \/services\/ai-app-development-companies-2 to \/services\/ai-app-development-companies \(301\)/.test(k.detail) && /Keep the title and main heading/.test(k.detail) && !/Put this text on/.test(k.detail)), J(c.checks && c.checks.filter(k => k.ok === false).map(k => k.detail)));
  });

  await guard('CR23E2-10 Index coverage: an indexed old page still answering', async () => {
    const SN = 'CR23E2-10 (D5) IX.improveState: an INDEXED page whose improved version went live at another address while it still answers is "moved" (a step on the website); redirected or gone is nothing; the app twin answers the same';
    begin(SN); const check = mkCheck(SN);
    const IX = kit('Index Diagnose', 'IX');
    check('the index kit loads', !!IX && typeof IX.improveState === 'function', 'no IX');
    if (!IX) return;
    const base = { url: X, state: 'indexed', cause: '', improved_at: '2026-11-18T10:29:59.434Z', improved_to: Y };
    check('indexed + improved elsewhere + still answering (200, or never read) = moved (before: "")', IX.improveState({ ...base, http_status: 200 }) === 'moved' && IX.improveState(base) === 'moved', J([IX.improveState(base)]));
    // CR23 fix round (REVIEW_APP L6): a status is a reading only with its fetch time (techand index row 59 held a stale 404 with none)
    const F0 = { fetch_at: '2026-11-22T05:00:00Z' };
    check('indexed but redirected (final_url, 3xx) or gone = nothing', IX.improveState({ ...base, final_url: Y, http_status: 200 }) === '' && IX.improveState({ ...base, ...F0, http_status: 301 }) === '' && IX.improveState({ ...base, ...F0, http_status: 404 }) === '', 'redirect');
    check('L6: a stored 404 with no fetch time is no reading: the still-answering page is "moved"', IX.improveState({ ...base, http_status: 404 }) === 'moved', IX.improveState({ ...base, http_status: 404 }));
    check('indexed with the improvement at the same address = nothing', IX.improveState({ ...base, improved_to: 'https://techand.ai/dynamics-365-crm-uae/' }) === '' && IX.improveState({ ...base, improved_to: '' }) === '', 'same');
    // the confirmed publish of CR23E2-2 makes the pair through the content log (IX.improvementsOf)
    const imps = IX.improvementsOf([{ status: 'published', existing_page_url: X, published_url: Y, published_at: '2026-11-18T10:29:59.434Z' }]);
    check('the content-log row the publish check now writes pairs the two addresses', imps.length === 1 && imps[0].url === X && imps[0].to === Y, J(imps));
    const CO = DV + '/services/ai-app-development-companies';
    const cp = IX.improvementsOf([{ status: 'published', existing_page_url: CO, published_url: CO + '-2', published_at: '2026-11-23T08:38:00.000Z' }]);
    check('D12: an improvement published at a copy address (devaicon row 73, -2) makes no pair: the original is never sent into its copy', Array.isArray(cp) && cp.length === 0, J(cp));
    const app = (() => { try { return fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'shared', 'src', 'indexing.ts'), 'utf8'); } catch (e) { try { return fs.readFileSync('/app/shared/src/indexing.ts', 'utf8'); } catch (e2) { return ''; } } })();
    if (app) check('the app twin (improveStateOf) carries the same indexed rule', /String\(r\.state \?\? ''\) === 'indexed'\) \{/.test(app) && /final_url/.test(app.slice(app.indexOf('export function improveStateOf'), app.indexOf('export function improveStateOf') + 1200)), 'app twin');
  });

  await guard('CR23E2-11 no silent 0 without a page list', async () => {
    const SN = 'CR23E2-11 (D6) the Publish Check API workflow and Page Finalize have no list of the site\'s pages: Originality says the same-search check did not run (never "0 pages"), and the API answer lists it under not_checked';
    begin(SN); const check = mkCheck(SN);
    reset();
    const md = '# CRM service provider in the UAE\n\n' + Array.from({ length: 8 }, (_, i) => '## Part ' + (i + 1) + '\n\nA crm service provider helps UAE teams choose, set up and run a CRM. ' + words(30, 'detail') + '.').join('\n\n');
    const pb = (await run('Parse Brief', [{ json: { body: { markdown: md, keyword: 'crm service provider', domain: 'techand.ai' }, headers: {} } }], { code: 'PubCheck__Parse_Brief' }))[0].json;
    check('the request is valid', pb.ok === true, J(pb.errors));
    if (!pb.ok) return;
    const qa = await run('Content QA', [{ json: pb }]); const oc = await run('Originality Check', qa); const vd = (await run('Publish Check Verdict', oc))[0].json.body;
    const O = (oc[0].json.content_qa || {}).originality || {};
    check('Originality: same_search_check.checked false with the reason, no count of 0 pages (before: inventory_pages_by_title 0)', O.same_search_check && O.same_search_check.checked === false && /not checked/.test(O.same_search_check.reason) && O.inventory_pages_by_title === null, J(O.same_search_check));
    check('the API answer lists same_search_pages under not_checked', (vd.not_checked || []).some(x => x.check === 'same_search_pages'), J((vd.not_checked || []).map(x => x.check)));
    check('Page Finalize runs the same Originality code', /same_search_check/.test(src('Finalize__Originality_Check')) || /same_search_check/.test(src('Originality Check')), 'finalize');
  });
};
