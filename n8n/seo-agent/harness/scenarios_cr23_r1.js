// CR23R11 .. CR23R17 (CR23 fix round R1, 2026-11-24; private: ~/seo-agent-secrets/client-reports-2026-11-23/PLAN.md ADDENDUM 2 / ADDENDUM 3,
// REVIEW_ENGINE.md H1-H5 / M1-M9, REVIEW_APP.md H1-H3 / M4-M6):
//   CR23R11  ADDENDUM 3 pinned on PRODUCTION rows (harness/fixtures/cr23_prod_rows.json, read 2026-11-24; the app pins the same answers in
//            app/shared/src/consolidation.prod.test.ts): techand.ai keeps /dynamics-365-crm-uae and the guide /insights/dynamics-365-crm-uae,
//            /crm-service-provider-uae goes into the guide, the "-2" into the service page; devaicon.com: no pair from content-log row 17 (the
//            home page), row 19's move stays done (never reversed or reopened), the "-2" into /services/ai-app-development-companies
//   CR23R12  no flip: three cycles of the page run's row write (the real Ladder Row Written) and of the consolidation give the same target_url,
//            the same consolidate_json and the same pairs every cycle (techand row 50, devaicon row 53)
//   CR23R13  REVIEW_ENGINE probes: the ERP main page is never rewritten for "evergreen erp cloud dynamics 365" through ADOPT, a named page (the
//            API) or AI ranking; a longer query carrying the head words is another search unless it is an AI question; rung 53 is never
//            written onto rung 52's page; after ADOPT the main page published on our guide stays `published` (H5: never `merged`)
//   CR23R14  page_choice 'new' (M2): the row says the new page does not exist yet, and its publish is never read as a move
//   CR23R15  Client Page Requests (M3): a person's separate page and a page another search owns are never this run's existing page
//   CR23R16  Index coverage: an improvement live elsewhere is "moved" only when the consolidation follows that move; the home page never
//   CR23R17  REVIEW_ENGINE L1 / L2: a country word inside a name ("bank of america") is kept; the home page belongs to no one search
// Called from scenarios_v5.js (one appended line).
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => { try { return JSON.stringify(x); } catch (e) { return String(x); } };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const TELL = /[—–…“”‘’]/;
  const kitOf = (file, names) => { let src = ''; try { src = fs.readFileSync(path.join(CD, file), 'utf8'); } catch (e) { return null; } const parts = [];
    for (const n of names) { const a = src.indexOf('const ' + n + ' = (() => {'); const b = src.indexOf('\n})();', a); if (a < 0 || b < 0) return null; parts.push(src.slice(a, b + 6)); }
    return new Function('URL', 'structuredClone', parts.join('\n') + '\nreturn { ' + names.join(', ') + ' };')(undefined, undefined); };
  const K = kitOf('Own_Coverage_Run_.js', ['LRU', 'SP']) || {}; const SP = K.SP;
  const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'cr23_prod_rows.json'), 'utf8'));
  const siteOf = (d) => ({ ladders: clone(FX.ladders.filter(r => r.domain === d)), logs: clone(FX.logs.filter(r => r.domain === d)),
    pages: clone(FX.pages.filter(r => r.site_id === (d === 'techand.ai' ? 'site_techand-ai' : 'site_devaicon-com'))), settings: clone(FX.settings.filter(r => r.domain === d)) });
  const P = (u) => String(u || '').replace(/^https?:\/\/[^/]+/, '') || '/';
  const pairsOf = (c) => c.pairs.map(p => [P(p.from), P(p.to), p.kind]).sort();
  const T = 'https://www.techand.ai', D = 'https://devaicon.com';
  const X = T + '/dynamics-365-crm-uae', X2 = X + '-2', G = T + '/insights/dynamics-365-crm-uae', Y = T + '/crm-service-provider-uae', ERP = T + '/insights/is-microsoft-dynamics-365-an-erp-system';
  const CO = D + '/services/ai-app-development-companies', CO2 = CO + '-2';
  const MK = FX.market;
  const doneDv = FX.devaicon_merge_step.last_check.pairs.filter(p => p.done).map(p => ({ from: p.from, to: p.to }));

  await guard('CR23R11 ADDENDUM 3 on production rows', async () => {
    reset(); const SN = 'CR23R11 PLAN ADDENDUM 3 (K0-K4) — the one consolidation on PRODUCTION rows of 2026-11-24 gives the pinned answer for techand.ai and devaicon.com'; begin(SN); const check = mkCheck(SN);
    if (!SP || typeof SP.consolidation !== 'function') { check('the site-pages kit has SP.consolidation (CR23 fix round)', false, 'SP.consolidation missing'); return; }
    const t = siteOf('techand.ai'); const ct = SP.consolidation({ ...t, market: MK, domain: 'techand.ai' });
    console.log('   techand ->', J(pairsOf(ct)));
    check('techand: exactly two pairs: /crm-service-provider-uae into the guide (one search), the "-2" into the service page (a copy)',
      J(pairsOf(ct)) === J([['/crm-service-provider-uae', '/insights/dynamics-365-crm-uae', 'same_search'], ['/dynamics-365-crm-uae-2', '/dynamics-365-crm-uae', 'copy']].sort()), J(pairsOf(ct)));
    check('techand: the service page and the guide are both kept (final address = itself); the improvement published at /crm-service-provider-uae is not followed (K3: it is itself merged into a stronger page)',
      ct.final(X) === X && ct.final(G) === G && ct.final(Y) === G && !ct.pairs.some(p => P(p.from) === '/dynamics-365-crm-uae'), J({ x: ct.final(X), g: ct.final(G), y: ct.final(Y) }));
    check('techand: the pair says why in plain words (Google shows the guide more), the search is the ladder\'s words', /Google shows it more \(484 impressions/.test((ct.pairs.find(p => p.kind === 'same_search') || {}).why || '') && (ct.pairs.find(p => p.kind === 'same_search') || {}).keyword === 'crm service provider' && !ct.pairs.some(p => TELL.test(p.why || '')), J(ct.pairs));
    const r50 = t.ladders.find(r => r.id === 50);
    const pa = SP.pageAction({ keyword: 'crm service provider', market: MK, domain: 'techand.ai', ladder_id: r50.ladder_id, ladder_rung: 4, ladder_row: r50, pages: t.pages, logs: t.logs, ladders: t.ladders, settings: t.settings });
    check('techand: the ladder\'s next main-page run improves the kept page (the guide), with the step that merges /crm-service-provider-uae into it', pa.action === 'improve' && pa.existing_url === G && pa.consolidate.some(c => c.from === Y && c.to === G) && !pa.consolidate.some(c => c.to === Y || c.to === X2), J(pa));
    const dv = siteOf('devaicon.com');
    const cd = SP.consolidation({ ...dv, market: MK, domain: 'devaicon.com', done: doneDv });
    console.log('   devaicon ->', J(pairsOf(cd)), 'done', cd.done.length);
    // CR26 U1 (client report 2026-11-26, INV_B #6): the copy holds text written for ANOTHER search ("ai app development", content log 73), so it is
    // only redirected and the original keeps its own title and heading (other_text); before: improved, "put its new text on" the original
    check('devaicon: exactly one open pair, the "-2" copy into /services/ai-app-development-companies (K1); its text was written for another search, so it is only redirected (CR26 U1)',
      J(pairsOf(cd)) === J([['/services/ai-app-development-companies-2', '/services/ai-app-development-companies', 'copy']]) && !cd.pairs[0].improved && cd.pairs[0].other_text === 'ai app development', J(cd.pairs));
    check('devaicon: content-log row 17 (an improvement of the home page published at its own address) makes no pair (K0)', !cd.pairs.some(p => P(p.from) === '/' || P(p.to) === '/') && !cd.pairs.some(p => /ai-automation-services-pakistan/.test(p.from + p.to)), J(cd.pairs));
    check('devaicon: row 19\'s move of 11-11 stays done in its own direction (K4), never reversed, never reopened as an open pair',
      cd.done.some(p => P(p.from) === '/capabilities/application-software-development' && P(p.to) === '/services/capabilities-application-software-development') && !cd.pairs.some(p => /application-software-development/.test(p.from + p.to)), J(cd.done));
    const cd0 = SP.consolidation({ ...dv, market: MK, domain: 'devaicon.com' });
    check('devaicon without the step\'s record (the engine side): the stale inventory reading of the old address still gives the move in its own direction (old -> new), never new -> old',
      !cd0.pairs.some(p => P(p.from) === '/services/capabilities-application-software-development') && !cd0.pairs.some(p => P(p.to) === '/') , J(pairsOf(cd0)));
    check('devaicon: the two AI automation guides and the Pakistan page are different searches (no pair between them)', !cd.pairs.some(p => /ai-automation/.test(p.from + p.to)) && !cd0.pairs.some(p => /ai-automation/.test(p.from + p.to)), J(pairsOf(cd0)));
  });

  // the real Ladder Row Written for one page run, from a page decision
  const rowWrite = async (row, pa, rows) => {
    reset();
    mock('Normalize Input', [{ json: { ladder_id: row.ladder_id, keyword: row.keyword, ladder_target_url: row.target_url } }]);
    mock('Content Log Row', [{ json: { status: 'written', keyword: row.keyword } }]);
    mock('Save Content Log (Run)', [{ json: { id: 1, status: 'written' } }]);
    mock('Parse Verdict', [{ json: { verdict_hold: false } }]);
    mock('Own Coverage (Run)', [{ json: { page_action: { ...pa, applied: true } } }]);
    mock('Load Ladders (Run)', rows.map(j => ({ json: clone(j) })));
    return ((await run('Ladder Row Written', [{ json: {} }]))[0] || {}).json || {};
  };
  const cycles = async (site, rowId, keyword, n) => { const s = siteOf(site); let lads = s.ladders; const seen = [];
    // each cycle is a page run of the row: the cadence (or "Write now") sets it `writing` first, as on production
    for (let i = 0; i < n; i++) { lads = lads.map(r => r.id === rowId ? { ...r, status: 'writing' } : r); const row = lads.find(r => r.id === rowId);
      const pa = SP.pageAction({ keyword, market: MK, domain: site, ladder_id: row.ladder_id, ladder_row: row, pages: s.pages, logs: s.logs, ladders: lads, settings: s.settings, home: site === 'techand.ai' ? T : D });
      const w = await rowWrite(row, pa, lads); const pg = w.page || {};
      lads = lads.map(r => r.id === rowId ? { ...r, ...pg } : r);
      const c = SP.consolidation({ ...s, ladders: lads, market: MK, domain: site, done: site === 'devaicon.com' ? doneDv : [] });
      seen.push({ action: pa.action, url: pa.url, existing: pa.existing_url, target_url: pg.target_url, page_exists: pg.page_exists, improves_url: pg.improves_url, consolidate_json: pg.consolidate_json, pairs: J(pairsOf(c)) }); }
    return seen; };

  await guard('CR23R12 three cycles, no flip', async () => {
    reset(); const SN = 'CR23R12 ADDENDUM 2 R1 / ADDENDUM 3 — the same rows give the same target_url, consolidate_json and pairs every cycle (the real Ladder Row Written writes what the next cycle reads)'; begin(SN); const check = mkCheck(SN);
    if (!SP || typeof SP.consolidation !== 'function') { check('SP.consolidation', false, 'missing'); return; }
    const t = await cycles('techand.ai', 50, 'crm service provider', 3);
    console.log('   techand cycles ->', J(t.map(x => [x.target_url, x.consolidate_json])));
    check('techand row 50: cycle 1 moves the row to the kept page (the guide) with one step (/crm-service-provider-uae into it)', t[0].target_url === G && JSON.parse(t[0].consolidate_json).length === 1 && JSON.parse(t[0].consolidate_json)[0].from === Y, J(t[0]));
    check('techand row 50: cycles 2 and 3 write exactly what cycle 1 wrote (target_url, consolidate_json with its first raised date, pairs)', t.every(x => x.target_url === t[0].target_url && x.consolidate_json === t[0].consolidate_json && x.pairs === t[0].pairs), J(t));
    check('techand row 50: no pair ever in both directions', t.every(x => { const L = JSON.parse(x.consolidate_json); return !L.some(a => L.some(b => a.from === b.to && a.to === b.from)); }), J(t.map(x => x.consolidate_json)));
    const d = await cycles('devaicon.com', 53, 'ai app development', 3);
    console.log('   devaicon cycles ->', J(d.map(x => [x.action, x.url, x.target_url, x.consolidate_json])));
    check('devaicon row 53: a new page at its own address every cycle (never rung 52\'s page), the copy step kept, the same every cycle', d.every(x => x.action === 'new' && x.url === D + '/services/ai-app-development' && x.target_url === x.url && x.page_exists === false
      && x.consolidate_json === d[0].consolidate_json && x.pairs === d[0].pairs) && JSON.parse(d[0].consolidate_json).some(c => c.from === CO2 && c.to === CO && c.kind === 'copy'), J(d));
  });

  // the publish path (as scenarios_cr23_e2.js): Normalize Input -> Updated Address Plan -> Publish Check
  const html = ({ title, h1, paras }) => '<!doctype html><html><head><title>' + title + '</title><meta name="description" content="A plain description of this page for the reader, long enough to count as one.">'
    + '<link rel="canonical" href="#"><script type="application/ld+json">{"@type":"WebPage"}</script></head><body><main><article><h1>' + h1 + '</h1>'
    + (paras || []).map(p => '<p>' + p + '</p>').join('') + '<p>' + Array.from({ length: 120 }, () => 'context').join(' ') + '.</p></article></main></body></html>';
  const ok200 = (h) => ({ statusCode: 200, statusMessage: 'OK', headers: { 'content-type': 'text/html; charset=utf-8' }, data: h });
  const publish = async (o) => { reset();
    await run('Normalize Input', { body: { mode: 'published', domain: o.domain || 'techand.ai', callback_url: 'https://hooks.example.com/x', request_id: 'pub-' + Math.random().toString(36).slice(2, 8), ...o.body } });
    mock('Load Content Log (Published)', (o.logs || []).map(json => ({ json })));
    mock('Load Ladders (Published)', ((o.ladders && o.ladders.length) ? o.ladders : [{}]).map(json => ({ json })));
    mock('Load Query History (Published)', [{ json: {} }]);
    mock('Load Pages (Published)', ((o.pages && o.pages.length) ? o.pages : [{}]).map(json => ({ json })));
    await run('Updated Address Plan', [{ json: {} }]);
    if (o.old) mock('Fetch Updated Address', [{ json: o.old }]);
    mock('Fetch Published Page', o.html);
    return (await run('Publish Check', [{ json: {} }]))[0].json; };

  await guard('CR23R13 REVIEW_ENGINE probes', async () => {
    reset(); const SN = 'CR23R13 REVIEW_ENGINE H2 / H3 / H4 / H5 probes — evergreen via ADOPT / a named page / AI ranking, a longer head-word query, rung 53 -> 52, ADOPT then publish'; begin(SN); const check = mkCheck(SN);
    if (!SP || typeof SP.consolidation !== 'function') { check('SP.consolidation', false, 'missing'); return; }
    const t = siteOf('techand.ai'); const base = { market: MK, domain: 'techand.ai', home: T, pages: t.pages, logs: t.logs, ladders: t.ladders, settings: t.settings };
    const ad = SP.pageAction({ ...base, keyword: 'evergreen erp cloud dynamics 365' });
    check('H2 a: ADOPT never takes the ERP main page for "evergreen erp cloud dynamics 365" (row 71 refreshed it for that keyword; the page belongs to its ladder\'s search)', ad.action === 'new' && !ad.adopted && ad.existing_url === '', J(ad));
    const api = SP.pageAction({ ...base, keyword: 'evergreen erp cloud dynamics 365', existing_page_url: ERP });
    check('H2 b: a named page another search owns (the API, "Improve this page") is not rewritten: a page of its own, with the owner\'s reason', api.action === 'new' && api.owner_refused && api.owner_refused.search === 'dynamics 365 erp system' && /would rewrite your page/.test(api.why) && !TELL.test(api.why), J(api));
    const itemOC = { keyword: 'evergreen erp cloud dynamics 365', mode: 'keyword', domain: 'techand.ai', country: MK, include_content: true, verdict_only: false, existing_page_url: ERP, client_ip: 'api:x', request_id: 'r' };
    reset(); mock('Prepare Keyword Run', [{ json: itemOC }]); mock('Load Ladders (Run)', t.ladders.map(json => ({ json }))); mock('Load Ladder Settings (Run)', t.settings.map(json => ({ json }))); mock('Load Drafts (Run)', t.logs.map(json => ({ json })));
    const oc = (await run('Own Coverage (Run)', [{ json: itemOC }]))[0].json;
    check('H2 b through Own Coverage (Run): the named ERP page is dropped from the run (existing_page_url \'\'), the refusal is recorded', oc.existing_page_url === '' && oc.existing_page_refused && oc.existing_page_refused.search === 'dynamics 365 erp system', J({ e: oc.existing_page_url, r: oc.existing_page_refused }));
    check('H4: AI ranking may not refresh the ERP main page for "evergreen erp cloud dynamics 365" (source air)', !SP.mayRefresh(ERP, 'evergreen erp cloud dynamics 365', { ladders: t.ladders, logs: t.logs, market: MK, source: 'air' }).ok, '');
    const src = (n) => { try { return fs.readFileSync(path.join(CD, n), 'utf8'); } catch (e) { return ''; } };
    check('H4 wiring: AI Rank Plan checks its L06 page with SP.mayRefresh (source air); the cadence checks the reserved AI ranking refresh before it queues it',
      /SP\.mayRefresh\(pageUrl, [^;]*source: 'air' \}\)/.test(src('AI_Rank_Plan.js')) && /SP\.mayRefresh\(o\.existing_page_url, o\.keyword, \{ \.\.\.ownC, market: marketC, source: 'air' \}\)/.test(src('Cadence_Plan.js')), 'AI_Rank_Plan.js / Cadence_Plan.js');
    const sup = SP.pageAction({ ...base, keyword: 'evergreen dynamics 365 erp system', existing_page_url: ERP });
    const supAi = SP.pageAction({ ...base, keyword: 'evergreen dynamics 365 erp system', existing_page_url: ERP, source: 'ai' });
    check('H3: a longer query carrying every head word is another search (refused); as an AI question about the page\'s search it may improve it', sup.action === 'new' && !!sup.owner_refused && supAi.action === 'improve' && supAi.existing_url === ERP, J({ s: sup.owner_refused, a: supAi.action }));
    const dv = siteOf('devaicon.com'); const r53 = dv.ladders.find(r => r.id === 53);
    const p53 = SP.pageAction({ keyword: 'ai app development', market: MK, domain: 'devaicon.com', home: D, ladder_id: r53.ladder_id, ladder_row: r53, pages: dv.pages, logs: dv.logs, ladders: dv.ladders, settings: dv.settings });
    check('rung 53 -> 52: "ai app development" is never written onto rung 52\'s page (its target is that page\'s copy): a new page at its own address, the copy merged into its original', p53.action === 'new' && p53.url === D + '/services/ai-app-development'
      && p53.owner_refused && p53.owner_refused.search === 'ai app development companies' && p53.consolidate.some(c => c.from === CO2 && c.to === CO && c.kind === 'copy'), J(p53));
    // H5: ADOPT pointed the main page at our guide; the client publishes the improvement there: the row stays the main page, never `merged`
    const r50a = { ...t.ladders.find(r => r.id === 50), target_url: G, status: 'written', page_exists: true, improves_url: G, target_why: '' };
    const log68a = { ...t.logs.find(l => l.id === 68), status: 'written', published_url: '', published_at: '', existing_page_url: G, planned_slug: 'dynamics-365-crm-uae', site_id: 'site_techand-ai', request_id: 'req-adopt' };
    const lads = t.ladders.map(r => r.id === 50 ? r50a : r); const logs = t.logs.map(l => l.id === 68 ? log68a : l);
    const GH = html({ title: 'CRM Service Provider in UAE: How to Choose | Tech&', h1: 'CRM Service Provider in the UAE: How to Choose the Right Partner', paras: ['Choosing a crm service provider in uae starts with your team.', 'A crm service provider in uae knows the rules.', 'Ask a crm service provider for references.'] });
    const c = await publish({ body: { keyword: 'crm service provider', content_request_id: 'req-adopt', url: G }, logs, ladders: lads, pages: t.pages, html: ok200(GH) });
    console.log('   ADOPT publish ->', J({ v: c.verify, lad: c.ladder_row, fail: c.failed }));
    check('H5: after ADOPT, publishing the main page on our guide keeps rung 4 `published` at the guide (never `merged`), and no "One search, one page" failure calls one search two',
      c.recorded_live === true && c.ladder_row && c.ladder_row.status === 'published' && c.ladder_row.target_url === G && !(c.failed || []).includes('One search, one page'), J({ lad: c.ladder_row, failed: c.failed, v: c.verify }));
    check('H5: the publish-time pairs come from the one consolidation: /crm-service-provider-uae goes into the guide, the service page stays', (c.consolidate || []).some(k => k.from === Y && k.to === G && k.kind === 'same_search') && !(c.consolidate || []).some(k => k.from === X || k.to === Y), J(c.consolidate));
  });

  await guard('CR23R14 page_choice new', async () => {
    reset(); const SN = 'CR23R14 ADDENDUM 2 R5 / REVIEW_ENGINE M2 — a page the person chose to write separately: the row says it does not exist yet, and its publish is never read as a move'; begin(SN); const check = mkCheck(SN);
    if (!SP) { check('SP', false, 'missing'); return; }
    const t = siteOf('techand.ai');
    const row = { ...t.ladders.find(r => r.id === 50), target_url: X, status: 'writing', page_exists: true, improves_url: X, target_why: '' };
    const lads = t.ladders.map(r => r.id === 50 ? row : r);
    const pa = SP.pageAction({ keyword: 'crm service provider', market: MK, domain: 'techand.ai', home: T, ladder_id: row.ladder_id, ladder_row: row, pages: t.pages, logs: t.logs, ladders: lads, choice: 'new' });
    const w = await rowWrite(row, pa, lads); const pg = w.page || {};
    check('the run writes a new page at its own address; the row records page_exists false there (before: true on an address that does not exist)', pa.action === 'new' && !!pa.url && pg.target_url === pa.url && pg.page_exists === false && pg.improves_url === X, J({ pa: pa.url, pg }));
    const slug = String(pa.url).replace(/^https?:\/\/[^/]+\//, '').replace(/\/$/, '');
    const imp = SP.improvesOf({ keyword: 'crm service provider', planned_slug: slug, existing_page_url: '' }, { ...row, ...pg });
    check('its publish at its own address is never "an update of" the ladder page (SP.improvesOf answers \'\', so no move and no pair)', imp === '', imp);
  });

  await guard('CR23R15 Client Page Requests', async () => {
    reset(); const SN = 'CR23R15 REVIEW_ENGINE M3 — the run\'s own inventory match never overrides a separate page chosen on purpose, nor reads a page another search owns as the existing page'; begin(SN); const check = mkCheck(SN);
    const model = { domain: 'techand.ai', canonical_host: 'www.techand.ai', pages: [{ url: X, title: 'Dynamics 365 CRM in Dubai & UAE: CRM Service Provider | Tech&', h1: 'CRM service provider', source: 'sitemap', http_status: 200, queries: [] }, { url: T, title: 'Tech&', source: 'sitemap', http_status: 200, queries: [] }] };
    const t = siteOf('techand.ai');
    mock('Load Drafts (Run)', [{ json: {} }]); mock('Load Ladders (Run)', [{ json: {} }]); mock('Load Ladder Settings (Run)', [{ json: {} }]);
    const d1 = { keyword: 'crm service provider', domain: 'techand.ai', country: MK, site_model: model, page_action: { applied: true, action: 'new', choice: 'new', why: 'you chose a separate page' } };
    const r1 = (await run('Client Page Requests', [{ json: d1 }])).map(i => i.json);
    check('a person\'s separate page: the matched service page is read as a related page and left as it is, never this run\'s existing page', !r1.some(r => r.kind === 'existing') && r1.some(r => r.url === X && r.kind === 'related' && r.ignored_existing), J(r1));
    const dv = siteOf('devaicon.com');
    const dmodel = { domain: 'devaicon.com', canonical_host: 'devaicon.com', pages: [{ url: CO, title: 'AI App Development Companies in the UAE | Devaicon', h1: 'AI App Development Companies in the UAE', source: 'sitemap', http_status: 200, queries: [] }] };
    reset(); mock('Load Drafts (Run)', dv.logs.map(json => ({ json }))); mock('Load Ladders (Run)', dv.ladders.map(json => ({ json }))); mock('Load Ladder Settings (Run)', dv.settings.map(json => ({ json })));
    const d2 = { keyword: 'ai app development', domain: 'devaicon.com', country: MK, site_model: dmodel, ai_target: { question: 'best ai app development uae', kind: 'answer' }, page_action: { applied: true, action: 'new' } };
    const r2 = (await run('Client Page Requests', [{ json: d2 }])).map(i => i.json);
    check('an AI answer run for "ai app development": rung 52\'s page (another search owns it) is never the existing page', !r2.some(r => r.kind === 'existing' && r.url === CO) && r2.some(r => r.url === CO && r.ignored_existing && /another search/.test(r.ignored_existing.why)), J(r2));
    void t;
  });

  await guard('CR23R17 market words in names, the home page', async () => {
    reset(); const SN = 'CR23R17 REVIEW_ENGINE L1 / L2 — a country word after "of" is part of a name; the home page belongs to no one search'; begin(SN); const check = mkCheck(SN);
    const L = K.LRU; if (!L || !SP) { check('LRU and SP', false, 'missing'); return; }
    check('L1: "bank of america login" is not "bank login" (US); "crm in america" is "crm" (US); "crm service provider in uae" is still "crm service provider" (AE)',
      !L.sameSearch('bank of america login', 'bank login', 'US') && L.sameSearch('crm in america', 'crm', 'US') && L.sameSearch('crm service provider in uae', 'crm service provider', 'AE') && L.sameSearch('crm in the emirates', 'crm', 'AE'), '');
    const lg = [{ keyword: 'ai automation services pakistan', status: 'published', published_url: D + '/', published_at: '2026-10-30T07:52:35Z', existing_page_url: '' }];
    check('L2: a content-log row published at the home page gives it no owner (every refresh of the home page is not held)', SP.ownerOf(D + '/', { ladders: [], logs: lg, market: 'PK' }) === null && SP.mayRefresh(D + '/', 'ai development companies', { ladders: [], logs: lg, market: 'AE' }).ok, '');
  });

  await guard('CR23R16 Index coverage moves', async () => {
    reset(); const SN = 'CR23R16 ADDENDUM 3 / REVIEW_ENGINE H1 (_index_kit) — "moved" only when the consolidation follows the move; the home page never'; begin(SN); const check = mkCheck(SN);
    const IXK = kitOf('Index_Inventory.js', ['IX', 'LRU', 'SP']);
    if (!IXK) { check('Index Inventory inlines IX, LRU and SP', false, 'missing'); return; }
    check('IX.improveState: the home page with an improvement recorded elsewhere is never "moved" (K0; devaicon index row 2)', IXK.IX.improveState({ url: D + '/', state: 'indexed', improved_at: '2026-10-30T07:52:35Z', improved_to: D + '/services/ai-automation-services-pakistan', http_status: 200 }) === '', '');
    const t = siteOf('techand.ai'); const logs = t.logs.map(l => l.id === 68 ? { ...l, existing_page_url: X } : l);   // what a publish writes now (E2: the content log records the page it improved)
    const imps = IXK.IX.improvementsOf(logs.filter(l => l.status === 'published'));
    const cons = IXK.SP.consolidation({ pages: t.pages, logs, ladders: [], market: MK, domain: 'techand.ai' });
    const followed = (i) => cons.pairs.some(p => p.kind === 'improved_elsewhere' && IXK.IX.same(p.from, i.url) && IXK.IX.same(p.to, i.to)) || cons.done.some(p => IXK.IX.same(p.from, i.url));
    check('techand: the improvement of /dynamics-365-crm-uae live at /crm-service-provider-uae is NOT a move (that address goes into the guide), so the indexed service page never reads "moved"',
      imps.some(i => i.url === X && i.to === Y) && !imps.filter(i => i.to).filter(followed).some(i => i.url === X), J(imps));
    const src = fs.readFileSync(path.join(CD, 'Index_Inventory.js'), 'utf8');
    check('Index Inventory filters the improvements through SP.consolidation (the one rule)', /const improved = IX\.improvementsOf\(siteLogs\)\.filter\(i => !i\.to \|\| followed\(i\)\)/.test(src) && /SP\.consolidation\(\{ pages: inventory/.test(src), 'Index_Inventory.js');
  });
};
