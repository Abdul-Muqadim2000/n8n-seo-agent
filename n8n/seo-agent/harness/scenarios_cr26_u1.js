// CR26U1-1 .. CR26U1-10 (client report 2026-11-26, devaicon.com "Issues-3.docx" I1; package U1, build section 208; private:
// ~/seo-agent-secrets/client-reports-2026-11-26/PLAN.md O2 / O3 / O4, contract C2, INV_B_update_delivery.md).
// On the devaicon.com facts of production (2026-11-26):
//   * exec 16374 / content log 73: the run for "ai app development" decided "improve /services/ai-app-development-companies" (existing_page_url)
//     and delivered slug "ai-app-development", a title / H1 for another search, files ai-app-development.* and a new-page checklist;
//   * publish checks 17658 / 17664 / 17668: the client published it at ".../ai-app-development-companies-2" (a copy) and confirmed it with one
//     tick; the note said "redirect the original to -2" while the merge step said the opposite;
//   * ladder lad_mw28vc20jc4w rows 51 / 52 / 53 / 54: "ai app development" (53) and "ai app development companies" (52) two rungs of one
//     search, planned on readings that held Google's redirect links (2 real results).
//   CR26U1-1  SP.updateTarget (C2) and LRU.keepsSearch on the devaicon rows
//   CR26U1-2  the one same-search decision (LRU.searchSame): the old names keep their answers (wrappers), the near rule of one plan (O2)
//   CR26U1-3  Blog Package: exec 16374 delivered as a new version of /services/ai-app-development-companies (slug, files, meta.update, checklist)
//   CR26U1-4  Content Log Row keeps planned_slug = the page's own slug; SP.ownPages puts the written version at the page's own address
//   CR26U1-5  Content QA: a Title / H1 that lost the page's search gets the page's own back, the Slug line is the page's slug
//   CR26U1-6  the brief and the copywriter are told the address, the title / H1 of today and the owner search (prompts render)
//   CR26U1-7  publish: a copy address of the page a draft updates is refused and cannot be confirmed (O4); another address confirmed gets ONE
//             direction (SP.consolidation)
//   CR26U1-8  the merge step never moves text written for another search onto the original (K1 other_text; devaicon -2)
//   CR26U1-9  Ladder Plan (real nodes): "ai app development" joins "ai app development companies" as a supporting keyword when the results pages
//             cannot tell them apart; stays a page of its own when both were read and clearly differ; a 2-result reading is not "compared"
//   CR26U1-10 Parse Verdict computes update_target; Build Word File / the callback carry it
// Every non-control check fails on the code before this change (823c7f93). Called from scenarios_v5.js (one line).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const V5 = path.join(__dirname, '..', 'v5', 'code');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => { try { return JSON.stringify(x); } catch (e) { return String(x); } };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const EMPTY = [{ json: {} }];
  const SRC = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const codeOf = (name) => { try { return fs.readFileSync(path.join(CD, name.replace(/[^A-Za-z0-9_.-]+/g, '_') + '.js'), 'utf8'); } catch (e) { return ''; } };
  const TELL = /[—–…“”‘’]/;
  // the kits as the engine inlines them (and the app copies them): fit gate, ladder rules, site pages, reach + the ladder-duplicate words rule
  const K = (() => { try { return new Function(SRC('_fit_gate.js') + '\n' + SRC('_reach.js') + '\n' + SRC('_ladder_dup.js') + '\n' + SRC('_ladder_rules.js') + '\n' + SRC('_site_pages.js') + '\nreturn { LRU, SP, LDUP, overlapScore, overlapTokens };')(); } catch (e) { console.log('   kit load failed: ' + e.message); return {}; } })();
  const { LRU, SP, LDUP } = K;

  // ---- devaicon.com as production holds it (seo_ladders 51-54, seo_content_log 25 / 59 / 73, seo_pages), public addresses only ----
  const D = 'https://devaicon.com';
  const LID = 'lad_mw28vc20jc4w';
  const ADC = D + '/services/ai-development-companies', AAC = D + '/services/ai-app-development-companies', AAC2 = AAC + '-2', AGE = D + '/services/agentic-ai-development-in-uae';
  const lad = (o) => ({ domain: 'devaicon.com', ladder_id: LID, head_keyword: 'agentic ai development in uae', country: 'United Arab Emirates', page_type: 'Service Page', supporting: '', improves_url: null, moved_from: null, consolidate_json: null, target_why: null, ...o });
  const R51 = lad({ id: 51, keyword: 'ai development companies', rung: 2, page_no: 1, status: 'published', target_url: ADC, page_exists: true });
  const R52 = lad({ id: 52, keyword: 'ai app development companies', rung: 2, page_no: 2, status: 'published', target_url: AAC, page_exists: true });
  const R53 = lad({ id: 53, keyword: 'ai app development', rung: 2, page_no: 3, status: 'published', target_url: AAC2, page_exists: true, target_why: 'a page you do not have yet, at /services/ai-app-development: your service pages live under /services/ (8 of the 8 you published or moved recently)' });
  const R54 = lad({ id: 54, keyword: 'agentic ai development in uae', rung: 4, page_no: 4, status: 'published', target_url: AGE, page_exists: true, supporting: 'agentic ai company uae, agentic ai consulting uae, agentic ai cost uae, ai agent development services' });
  const log = (o) => ({ site_id: 'site_devaicon-com', domain: 'devaicon.com', source: 'ladder', page_type: 'Service Page', existing_page_url: '', rung: 2, ladder_id: LID, request_id: '', status: 'published', published_url: '', published_at: '', planned_slug: null, planned_title: null, planned_h1: null, publish_note: '', ...o });
  const L25 = log({ id: 25, keyword: 'ai development companies', published_url: ADC, published_at: '2026-11-05T09:38:51.409Z' });
  const L59 = log({ id: 59, keyword: 'ai app development companies', published_url: AAC, published_at: '2026-11-06T09:22:28.110Z' });
  const L73 = log({ id: 73, keyword: 'ai app development', existing_page_url: AAC, published_url: AAC2, published_at: '2026-11-23T08:42:54.087Z', planned_slug: 'ai-app-development',
    planned_title: 'AI App Development UAE: Arabic & PDPL-Ready | Devaicon', planned_h1: 'AI App Development in the UAE: What It Involves, What Drives Cost and How to Start',
    publish_note: 'Marked published by you after a warning: sent at another address than the page it updates (checked 2026-11-23)', request_id: 'cad_20261120_devaicon-com_1' });
  const NOWISH = '2026-11-25T06:00:00.000Z';
  const PAGES = [{ site_id: 'site_devaicon-com', url: D + '/', title: 'Devaicon | AI development in the UAE', http_status: 200, status_at: NOWISH, source: 'sitemap' },
    { site_id: 'site_devaicon-com', url: ADC, title: 'AI Development Companies in UAE | Devaicon', h1: 'AI Development Companies in the UAE', http_status: 200, status_at: NOWISH, source: 'sitemap', impressions: 120 },
    { site_id: 'site_devaicon-com', url: AAC, title: 'AI App Development Companies in UAE | Devaicon', h1: 'AI App Development Companies in the UAE', http_status: 200, status_at: NOWISH, source: 'sitemap', impressions: 85 },
    { site_id: 'site_devaicon-com', url: AAC2, title: 'AI App Development UAE: Arabic & PDPL-Ready | Devaicon', h1: 'AI App Development in the UAE: What It Involves, What Drives Cost and How to Start', http_status: 200, status_at: NOWISH, source: 'sitemap' },
    { site_id: 'site_devaicon-com', url: AGE, title: 'Agentic AI Development in UAE | Devaicon', h1: 'Agentic AI Development in the UAE', http_status: 200, status_at: NOWISH, source: 'sitemap' },
    { site_id: 'site_devaicon-com', url: D + '/services/engagement-models', title: 'Engagement Models | Devaicon', http_status: 200, status_at: NOWISH, source: 'sitemap' }];
  const UPDATE_LINE = 'This is a new version of ' + AAC + '. Replace that page\'s text; do not create a new page.';

  await guard('CR26U1-1 update target', async () => {
    reset(); const SN = 'CR26U1-1 (exec 16374 / content log 73) SP.updateTarget: the page an improve run writes a new version of keeps its address, slug, title / H1 of today and the search it belongs to'; begin(SN); const check = mkCheck(SN);
    if (!SP || typeof SP.updateTarget !== 'function') { check('SP.updateTarget exists (contract C2)', false, 'SP.updateTarget is not defined'); return; }
    const u = SP.updateTarget('ai app development', { url: AAC, pages: PAGES, logs: [L25, L59, { ...L73, status: 'written', published_url: '', published_at: '' }], ladders: [R51, R52, { ...R53, status: 'planned', target_url: AAC }, R54], market: 'AE', domain: 'devaicon.com' });
    console.log('   update ->', J(u));
    check('C2 fields, exactly: url, path, slug, previous_title, previous_h1, owner_search', u && J(Object.keys(u).sort()) === J(['owner_search', 'path', 'previous_h1', 'previous_title', 'slug', 'url']), J(u));
    check('the address is kept: path /services/ai-app-development-companies, slug ai-app-development-companies (was "ai-app-development")', u.url === AAC && u.path === '/services/ai-app-development-companies' && u.slug === 'ai-app-development-companies', J(u));
    check('the page belongs to "ai app development companies" (row 52 holds it), not to the run\'s keyword', u.owner_search === 'ai app development companies', u.owner_search);
    check('its title and H1 of today, from the inventory', u.previous_title === 'AI App Development Companies in UAE | Devaicon' && u.previous_h1 === 'AI App Development Companies in the UAE', J(u));
    const r = SP.updateTarget('x', { url: AAC, read: { title: 'Read Title', h1: 'Read H1' }, pages: PAGES });
    check('what this run read on the page wins over the inventory', r.previous_title === 'Read Title' && r.previous_h1 === 'Read H1', J(r));
    check('a new page: null; the home page: path "/" and an empty slug', SP.updateTarget('x', { url: '' }) === null && J(SP.updateTarget('x', { url: D + '/' })) === J({ url: D + '/', path: '/', slug: '', previous_title: '', previous_h1: '', owner_search: 'x' }), J(SP.updateTarget('x', { url: D + '/' })));
    check('a page no search owns belongs to the run\'s keyword', SP.updateTarget('ai chatbot dubai', { url: D + '/services/chatbots', pages: [] }).owner_search === 'ai chatbot dubai', '');
    check('SP.UPDATE_LINE says it in plain words', SP.UPDATE_LINE(AAC) === UPDATE_LINE && !TELL.test(SP.UPDATE_LINE(AAC)), SP.UPDATE_LINE(AAC));
    const T1 = 'AI App Development UAE: Arabic & PDPL-Ready | Devaicon', T2 = 'AI App Development Companies in UAE | Devaicon';
    check('LRU.keepsSearch: exec 16374\'s title lost "ai app development companies"; the page\'s own title keeps it (the UAE words of the market left out)',
      LRU.keepsSearch(T1, 'ai app development companies', 'AE') === false && LRU.keepsSearch(T2, 'ai app development companies in uae', 'AE') === true && LRU.keepsSearch('Top AI App Development Companies in the UAE (2026)', 'ai app development companies', 'AE') === true
      && SP.keepsSearch(T2, 'ai app development companies', 'United Arab Emirates') === true, J([LRU.keepsSearch(T1, 'ai app development companies', 'AE'), LRU.keepsSearch(T2, 'ai app development companies in uae', 'AE')]));
  });

  await guard('CR26U1-2 one same-search decision', async () => {
    reset(); const SN = 'CR26U1-2 (PLAN O2) LRU.searchSame: the old rules are its wrappers with their old answers; the near rule only inside one plan'; begin(SN); const check = mkCheck(SN);
    if (!LRU || typeof LRU.searchSame !== 'function') { check('LRU.searchSame exists', false, 'not defined'); return; }
    // the old answers, computed with the old formulas
    const oldSame = (a, b, m) => { const x = String(a || '').toLowerCase().trim(), y = String(b || '').toLowerCase().trim(); if (!x || !y) return false; if (x === y) return true;
      if (String(m || '').trim()) { const ka = LRU.marketKey(x, m); return !!ka && ka === LRU.marketKey(y, m); } const wa = LRU.wordsKey(x); return !!wa && wa === LRU.wordsKey(y); };
    const oldWords = (a, b) => { const ka = String(a || '').toLowerCase().trim(), kb = String(b || '').toLowerCase().trim(); if (!ka || !kb) return false; return ka === kb || K.overlapScore(LDUP.fam(ka), LDUP.fam(kb)) >= 0.75; };
    const pairs = [['ai app development', 'ai app development companies'], ['ai development companies', 'ai app development companies'], ['crm service provider', 'crm service provider in uae'],
      ['crm service provider', 'crm service provider uae'], ['ai consulting dubai', 'ai consulting company dubai'], ['ai consultant dubai', 'ai consulting dubai'], ['erp software', 'erp softwares'],
      ['dynamics 365 erp system', 'microsoft dynamics erp'], ['the best crm', 'crm'], ['crm dubai', 'crm'], ['crm service provider saudi arabia', 'crm service provider'], ['', 'x'], ['ERP Software UAE', 'erp software uae'],
      ['open edx hosting', 'open edx hosting services'], ['what is a crm company', 'crm company'], ['ai automation services pakistan', 'ai automation services']];
    const mk = ['', 'AE', 'United Arab Emirates', 'PK'];
    const diffS = [], diffW = [];
    for (const [a, b] of pairs) { for (const m of mk) if (LRU.sameSearch(a, b, m) !== oldSame(a, b, m)) diffS.push([a, b, m]); if (LDUP.sameWords(a, b) !== oldWords(a, b)) diffW.push([a, b]); }
    check('LRU.sameSearch keeps its answer on every pair and market (a wrapper of searchSame)', !diffS.length, J(diffS));
    check('LDUP.sameWords keeps its answer (the words part of searchSame)', !diffW.length, J(diffW));
    const top = (h) => h.map(x => 'https://' + x);
    const idx = SP.serpIndex([{ keyword: 'ai app development', checked_at: '2026-11-18T00:00:00Z', top: top(['a.com/x', 'b.com/y', 'c.com/z', 'd.com/1', 'e.com', 'f.com', 'g.com']) },
      { keyword: 'ai app development companies', checked_at: '2026-11-18T00:00:00Z', top: top(['a.com/x', 'b.com/y', 'c.com/z', 'h.com', 'i.com', 'j.com', 'k.com']) },
      { keyword: 'ai development companies', checked_at: '2026-11-18T00:00:00Z', top: top(['a.com/x', 'm.com', 'n.com', 'o.com', 'p.com', 'q.com', 'r.com']) }]);
    check('SP.serpSame keeps its answer (3 of 7 shared: same; 1 of 7: not)', SP.serpSame('ai app development', 'ai app development companies', idx) && !SP.serpSame('ai app development', 'ai development companies', idx), '');
    check('mayRefresh is unchanged: words alone never let rung 53 rewrite rung 52\'s page (CR23E15)', !SP.mayRefresh(AAC, 'ai app development', { ladders: [R52], logs: [], market: 'AE' }).ok, '');
    const near = LRU.searchSame('ai app development', 'ai app development companies', { market: 'AE', near: true });
    check('inside one plan, the near form is one search when nothing tells them apart (O2)', near.same && near.by === 'words', J(near));
    const thin = LRU.searchSame('ai app development', 'ai app development companies', { near: true, urls_of: { 'ai app development': ['https://dronahq.com/x', 'https://www.google.com/goto?x'], 'ai app development companies': top(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com']) } });
    check('a reading of Google\'s redirect links (2 real results) tells nothing: still one search', thin.same && thin.by === 'words' && thin.known[0] === 1, J(thin));
    const differ = LRU.searchSame('ai app development', 'ai app development companies', { near: true, urls_of: { 'ai app development': top(['dronahq.com/b', 'anything.com', 'softgen.ai', 'devv.ai', 'bubble.io', 'glide.com', 'adalo.com']), 'ai app development companies': top(['clutch.co/x', 'goodfirms.co/y', 'designrush.com/z', 'a1.com', 'b1.com', 'c1.com', 'd1.com']) } });
    check('both read with 5+ results and fewer than 2 of the top 7 shared: two searches (builder tools vs companies)', !differ.same && differ.differ === true, J(differ));
    const kind = LRU.searchSame('uae e invoicing penalties', 'e invoicing penalty calculator uae', { market: 'AE', near: true }), num = LRU.searchSame('e invoicing phase 1 uae', 'phase 2 e invoicing in uae', { market: 'AE', near: true });
    check('near words that name another kind of page (a calculator) or another number (phase 1 / phase 2) stay two searches', !kind.same && !num.same, J({ kind, num }));
    check('the near rule never applies without near (other ladders, ownership, consolidation)', !LRU.searchSame('ai app development', 'ai app development companies', { market: 'AE' }).same, '');
    check('the plan note says why in plain words', /are the same search in other words/.test(LRU.sameText(near, 'ai app development', 'ai app development companies')) && !TELL.test(LRU.sameText(near, 'a', 'b')), LRU.sameText(near, 'ai app development', 'ai app development companies'));
  });

  // ---- exec 16374's package, as Build Word File handed it to the Blog Package (the run's own words; devaicon) ----
  const FX42 = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_eqa_42.json.gz'))).toString());
  const MD16374 = 'Title: AI App Development UAE: Arabic & PDPL-Ready | Devaicon\nMeta Description: AI app development in the UAE with Arabic support and PDPL-ready data handling. See what it involves, what drives cost and how to start with Devaicon.\nSlug: ai-app-development\nPrimary Keyword: ai app development\nSecondary Keywords: ai app development uae, ai app builder\n\n'
    + '# AI App Development in the UAE: What It Involves, What Drives Cost and How to Start\n\n**Quick answer:** AI app development in the UAE means building an app that uses AI models, with Arabic support and data handling that fits the PDPL.\n\n## What AI app development involves\n\nText about the work.\n\n## What drives the cost\n\nText about cost drivers.\n\n## How to start\n\nText about the first steps.\n\n## Talk to Devaicon\n\nBook a call.';
  const UPD = { url: AAC, path: '/services/ai-app-development-companies', slug: 'ai-app-development-companies', previous_title: 'AI App Development Companies in UAE | Devaicon', previous_h1: 'AI App Development Companies in the UAE', owner_search: 'ai app development companies' };
  const DEV_MODEL = { site_model: { domain: 'devaicon.com', canonical_host: 'devaicon.com', business_name: 'Devaicon', pages: PAGES.map(p => ({ url: p.url, title: p.title, h1: p.h1 || '', http_status: 200, source: 'sitemap', queries: [] })) } };
  const bw16374 = () => ({ ...clone(FX42.build_word_file), keyword: 'ai app development', domain: 'devaicon.com', country: 'United Arab Emirates', content_brief_slug: 'ai-app-development', page_markdown: MD16374,
    ladder_id: LID, ladder_rung: 2, ladder_head: 'agentic ai development in uae', ladder_target_url: D + '/services/ai-app-development', qa_page_url: AAC, qa_page_url_why: '', ladder_links: [], content_links_to_add: [],
    existing_page: { url: AAC, source: 'ladder' }, update_target: clone(UPD), author: null, reviewer: null, site_profile: null, page_type: 'Service Page', recommended_page: 'Service Page', inbound_links: null });
  const pkg = async () => { reset(); mock('Site Model', [{ json: clone(DEV_MODEL) }]); return (await run('Blog Package', [{ json: bw16374() }]))[0]; };
  let PKG = null;

  await guard('CR26U1-3 Blog Package', async () => {
    reset(); const SN = 'CR26U1-3 (exec 16374) the package of an improve run is a new version of /services/ai-app-development-companies: its slug, file names, meta.update, the first checklist line'; begin(SN); const check = mkCheck(SN);
    PKG = await pkg(); const P = PKG.json; const M = P.article_meta || {}; const B = PKG.binary || {};
    console.log('   meta ->', J({ slug: M.slug, url: M.suggested_url, update: M.update, files: [B.article_html && B.article_html.fileName, B.article_md && B.article_md.fileName, B.meta_json && B.meta_json.fileName], first: (M.publish_checklist || [])[0] }));
    check('meta.slug is the page\'s own slug (was "ai-app-development")', M.slug === 'ai-app-development-companies' && P.article_slug === 'ai-app-development-companies', J([M.slug, P.article_slug]));
    check('the files carry the page\'s slug (was ai-app-development.*)', B.article_html.fileName === 'ai-app-development-companies.html' && B.article_md.fileName === 'ai-app-development-companies.md' && B.meta_json.fileName === 'ai-app-development-companies.meta.json',
      J([B.article_html.fileName, B.article_md.fileName, B.meta_json.fileName]));
    check('meta.update (contract C2): url, path, previous_title, previous_h1, owner_search', J(M.update) === J({ url: AAC, path: UPD.path, previous_title: UPD.previous_title, previous_h1: UPD.previous_h1, owner_search: UPD.owner_search }), J(M.update));
    check('the suggested address is the page itself', M.suggested_url === AAC, M.suggested_url);
    const C = M.publish_checklist || [];
    check('the checklist\'s first line: "This is a new version of <url>. Replace that page\'s text; do not create a new page." (SP.UPDATE_LINE)', C[0] === UPDATE_LINE && (!SP || !SP.UPDATE_LINE || SP.UPDATE_LINE(AAC) === C[0]), C[0]);
    check('no new-page steps: no "Keep the slug", no "Publish it at ... the URL this keyword ladder planned"', !C.some(x => /Keep the slug|^Publish it at /.test(x)), J(C));
    check('the address is kept and the page\'s search named, in plain words', C.some(x => /Keep the address \/services\/ai-app-development-companies/.test(x)) && C.some(x => /keep "ai app development companies"/.test(x)) && !C.slice(0, 3).some(x => TELL.test(x)), J(C));
    const html = Buffer.from(B.article_html.data, 'base64').toString('utf8'), mdf = Buffer.from(B.article_md.data, 'base64').toString('utf8'), mj = JSON.parse(Buffer.from(B.meta_json.data, 'base64').toString('utf8'));
    check('the downloaded files say it on their first line (an HTML comment), meta.json carries update and the page\'s slug', html.includes('<!-- ' + UPDATE_LINE + ' -->') && mdf.startsWith('<!-- ' + UPDATE_LINE + ' -->') && mj.update && mj.update.url === AAC && mj.slug === 'ai-app-development-companies',
      J({ h: html.slice(0, 200), m: mdf.slice(0, 160) }));
    check('the article text itself carries no note of ours', !String(P.article_html || '').includes('new version of') && !String(P.article_markdown || '').includes('new version of'), '');
    reset(); mock('Site Model', [{ json: clone(DEV_MODEL) }]);
    const N = (await run('Blog Package', [{ json: { ...bw16374(), update_target: null, existing_page: null, qa_page_url: '' } }]))[0].json.article_meta;
    check('control: a new page keeps its own slug, no update block, the new-page checklist', N.slug === 'ai-app-development' && !N.update && (N.publish_checklist || []).includes('Keep the slug (URL) unless your CMS needs another'), J({ s: N.slug, u: N.update }));
  });

  await guard('CR26U1-4 content log', async () => {
    reset(); const SN = 'CR26U1-4 (content log 73) the content log keeps the page\'s own slug for a new version, and our written version sits at the page\'s own address'; begin(SN); const check = mkCheck(SN);
    if (!PKG) PKG = await pkg();
    reset();
    mock('Normalize Input', [{ json: { domain: 'devaicon.com', keyword: 'ai app development', request_id: 'cad_20261120_devaicon-com_1', client_ip: 'cadence:x', ladder_id: LID, ladder_rung: 2, existing_page_url: AAC, page_type: 'Service Page' } }]);
    mock('Blog Package', [{ json: PKG.json }]);
    mock('Load Content Log (Run)', [{ json: { ...L73, status: 'started', published_url: '', published_at: '', planned_slug: '', planned_title: '', planned_h1: '', existing_page_url: '', publish_note: '' } }]);
    mock('Parse Verdict', EMPTY); mock('Own Coverage (Run)', EMPTY);
    const row = (await run('Content Log Row', EMPTY))[0].json;
    check('planned_slug = ai-app-development-companies (was ai-app-development), the page it improves recorded', row.planned_slug === 'ai-app-development-companies' && row.existing_page_url === AAC && ['written', 'not_ready'].includes(row.status), J({ s: row.planned_slug, e: row.existing_page_url, st: row.status }));
    if (SP) {
      const own = SP.ownPages([{ ...L73, status: 'written', published_url: '', published_at: '', planned_slug: 'ai-app-development-companies' }], [], { domain: 'devaicon.com', home: D });
      check('SP.ownPages: the written version is at the page\'s own address (was home + "/" + slug, no folder)', own.length === 1 && own[0].url === AAC && own[0].kind === 'written', J(own));
    }
  });

  await guard('CR26U1-5 Content QA', async () => {
    reset(); const SN = 'CR26U1-5 Content QA: a new version whose Title / H1 lost the page\'s search gets the page\'s own back, the Slug line is the page\'s slug (techand exec 42 draft as an update)'; begin(SN); const check = mkCheck(SN);
    const UQ = { url: 'https://www.techand.ai/ai-consulting-services', path: '/ai-consulting-services', slug: 'ai-consulting-services', previous_title: 'AI Consulting Services in Dubai and the UAE | Tech&', previous_h1: 'AI Consulting Services in the UAE', owner_search: 'ai consulting services' };
    const SITE_MODEL = { site_model: { ...(FX42.parse_brief.site_model || {}), domain: 'techand.ai', canonical_host: 'www.techand.ai' } };
    const qa = async (over) => { reset();
      mock('Parse Brief', [{ json: { ...clone(FX42.parse_brief), ...(over || {}) } }]);
      mock('Analyze Competitor Pages', [{ json: { competitors: clone(FX42.analyze_competitors) } }]);
      mock('Site Model', [{ json: clone(SITE_MODEL) }]);
      return (await run('Content QA', [{ json: { output: FX42.draft_round2, critique: null } }], { runIndex: 1 }))[0].json; };
    const q = await qa({ update_target: UQ, existing_page: { url: UQ.url, source: 'ladder' } });
    const C = q.content_qa || {};
    console.log('   update_check ->', J(C.update_check), ' meta ->', J(q.meta));
    check('the check ran and says what it did', C.update_check && C.update_check.title === 'restored' && C.update_check.h1 === 'restored' && C.update_check.slug === 'restored', J(C.update_check));
    check('the Title line is the page\'s own title (the draft\'s lacked "ai consulting services")', q.meta && q.meta.title === UQ.previous_title && /^Title: AI Consulting Services in Dubai and the UAE \| Tech&$/m.test(q.output), J(q.meta));
    check('the H1 is the page\'s own heading, the Slug line its own slug', /^# AI Consulting Services in the UAE$/m.test(q.output) && /^Slug: ai-consulting-services$/m.test(q.output) && q.meta.slug === 'ai-consulting-services', J({ m: q.meta, h: (q.output.match(/^# .+$/m) || [])[0] }));
    check('the fixes say so in plain words', (C.auto_fixes || []).some(f => /no longer named "ai consulting services"/.test(f)) && !(C.auto_fixes || []).some(f => TELL.test(f) && /ai consulting services/.test(f)), J(C.auto_fixes));
    const kept = await qa({ update_target: { ...UQ, owner_search: 'ai consultant', previous_title: '', previous_h1: '' }, existing_page: { url: UQ.url, source: 'ladder' } });
    check('a draft that keeps the page\'s search keeps its own title and H1', kept.content_qa.update_check && kept.content_qa.update_check.title === 'kept' && kept.content_qa.update_check.h1 === 'kept' && /^Title: AI Consultant UAE/m.test(kept.output), J(kept.content_qa.update_check));
    const miss = await qa({ update_target: { ...UQ, previous_title: '', previous_h1: '' }, existing_page: { url: UQ.url, source: 'ladder' } });
    check('nothing to restore: a warning the client reads, never silence', miss.content_qa.update_check.title === 'missing' && (miss.content_qa.warnings || []).some(w => /does not name "ai consulting services"/.test(w)), J([miss.content_qa.update_check, (miss.content_qa.warnings || []).slice(-3)]));
    const none = await qa({});
    check('control: a new page has no update check and its own slug', none.content_qa.update_check == null && none.meta.slug === 'ai-consultant', J([none.content_qa.update_check, none.meta]));
  });

  await guard('CR26U1-6 prompts', async () => {
    reset(); const SN = 'CR26U1-6 the brief and the copywriter are told the page keeps its address and its search (the prompts render with update_target)'; begin(SN); const check = mkCheck(SN);
    const pr = (n) => { for (const f of [n + '.prompt.txt', n.replace(/ /g, '_') + '.prompt.txt']) { try { return fs.readFileSync(path.join(CD, f), 'utf8'); } catch (e) { /* next */ } } return fs.readFileSync(path.join(__dirname, '..', 'v5', 'prompts', n.toLowerCase().replace(/ /g, '_') + '.txt'), 'utf8'); };
    const render = (tpl, json) => { const exprs = [...tpl.matchAll(/\{\{([\s\S]*?)\}\}/g)].map(m => m[1]).filter(e => /update_target/.test(e)); return exprs.map(e => new Function('$json', 'return (' + e + ');')(json)).join('\n'); };
    for (const [n, f] of [['Strategy Brief', 'strategy_brief'], ['Copywriter', 'copywriter']]) {
      let tpl = ''; try { tpl = pr(n); } catch (e) { tpl = fs.readFileSync(path.join(__dirname, '..', 'v5', 'prompts', f + '.txt'), 'utf8'); }
      const out = render(tpl, { update_target: UPD });
      check(n + ': the page\'s slug, its title and H1 today and the search both must keep', out.includes('ai-app-development-companies') && out.includes(UPD.previous_title) && out.includes(UPD.previous_h1) && out.includes('"ai app development companies"'), out.slice(0, 400));
      check(n + ': nothing extra for a new page', render(tpl, { update_target: null }).trim() === '', '');
    }
  });

  // ---- the publish path (Publish Check, real node), devaicon publish checks 17658 / 17664 / 17668 ----
  const words = (n, w) => Array.from({ length: n }, () => w).join(' ');
  const html = ({ title, h1, paras }) => '<!doctype html><html><head><title>' + title + '</title><meta name="description" content="' + words(9, 'A plain description of this page for the reader.').slice(0, 140) + '">'
    + '<link rel="canonical" href="#"></head><body><main><article><h1>' + h1 + '</h1>' + (paras || []).map(p => '<p>' + p + '</p>').join('') + '<p>' + words(120, 'context') + '.</p></article></main></body></html>';
  const ok200 = (h) => ({ statusCode: 200, statusMessage: 'OK', headers: { 'content-type': 'text/html; charset=utf-8' }, data: h });
  const COPY_HTML = html({ title: 'AI App Development UAE: Arabic & PDPL-Ready | Devaicon', h1: 'AI App Development in the UAE: What It Involves, What Drives Cost and How to Start', paras: ['AI app development in the UAE starts with the data.', 'Plan AI app development with Arabic support.', 'AI app development costs depend on scope.'] });
  const publish = async (o) => {
    reset();
    await run('Normalize Input', { body: { mode: 'published', domain: 'devaicon.com', callback_url: 'https://hooks.example.com/x', request_id: 'pub-' + Math.random().toString(36).slice(2, 8), ...o.body } });
    mock('Load Content Log (Published)', (o.logs || []).map(json => ({ json })));
    mock('Load Ladders (Published)', ((o.ladders && o.ladders.length) ? o.ladders : [{}]).map(json => ({ json })));
    mock('Load Query History (Published)', [{ json: {} }]);
    mock('Load Pages (Published)', ((o.pages && o.pages.length) ? o.pages : [{}]).map(json => ({ json })));
    await run('Updated Address Plan', [{ json: {} }]);
    if (o.old) mock('Fetch Updated Address', [{ json: o.old }]);
    mock('Fetch Published Page', o.html);
    return (await run('Publish Check', [{ json: {} }]))[0].json; };
  // as the rows stood on 23 Nov before the client's publish: content log 73 written as a new version of the companies page, row 53 planned onto it
  const L73w = { ...L73, status: 'written', published_url: '', published_at: '', publish_note: '', planned_slug: 'ai-app-development-companies' };
  const R53w = { ...R53, status: 'written', target_url: AAC, page_exists: true, target_why: 'your page /services/ai-app-development-companies already answers this search, so it is improved, not written again', improves_url: AAC };
  const PAGES_PUB = PAGES.filter(p => p.url !== AAC2).concat([{ ...PAGES.find(p => p.url === AAC2) }]);

  await guard('CR26U1-7 publish direction', async () => {
    reset(); const SN = 'CR26U1-7 (publish checks 17658 / 17668, PLAN O4) a copy address of the page a draft updates is refused and cannot be confirmed; another address confirmed gets ONE direction'; begin(SN); const check = mkCheck(SN);
    const c = await publish({ body: { keyword: 'ai app development', content_request_id: 'cad_20261120_devaicon-com_1', url: AAC2 }, logs: [L25, L59, L73w], ladders: [R51, R52, R53w, R54], pages: PAGES_PUB, html: ok200(COPY_HTML), old: { statusCode: 200, headers: {}, data: '' } });
    console.log('   copy ->', J({ v: c.verify, conf: c.confirmable, rec: c.recorded_live, msg: c.verify_message }));
    check('the "-2" copy: refresh_copy_address, nothing recorded, not confirmable (was refresh_other_address, confirmable)', c.verify === 'refresh_copy_address' && c.confirmable === false && c.recorded_live === false, J({ v: c.verify, conf: c.confirmable }));
    check('the message says the one step: paste the text into the original, keep its address, delete or redirect the copy there', /new version of https:\/\/devaicon\.com\/services\/ai-app-development-companies/.test(c.verify_message) && /Paste the new text into https:\/\/devaicon\.com\/services\/ai-app-development-companies and keep its address/.test(c.verify_message)
      && /redirect it to https:\/\/devaicon\.com\/services\/ai-app-development-companies/.test(c.verify_message) && !/redirect the old address to the new one/.test(c.verify_message) && !TELL.test(c.verify_message), c.verify_message);
    const cc = await publish({ body: { keyword: 'ai app development', content_request_id: 'cad_20261120_devaicon-com_1', url: AAC2, confirm_mismatch: true }, logs: [L25, L59, L73w], ladders: [R51, R52, R53w, R54], pages: PAGES_PUB, html: ok200(COPY_HTML), old: { statusCode: 200, headers: {}, data: '' } });
    check('one tick changes nothing: still refused, nothing written (was: recorded with "Redirect the original to -2")', cc.recorded_live === false && cc.confirmed === false && cc.log_row.status === 'written' && cc.ladder_row === null, J({ rec: cc.recorded_live, conf: cc.confirmed, row: cc.log_row && cc.log_row.status }));
    // another address that is not a copy: two explicit choices; confirmed ("Keep it as a separate page") gets the ONE direction of SP.consolidation.
    // A new version of the companies page for its own search ("ai app development companies"), published at another, non-copy address:
    const NEWU = D + '/services/ai-apps-for-uae-businesses';
    const NEW_HTML = html({ title: 'AI App Development Companies in the UAE: How to Choose | Devaicon', h1: 'AI App Development Companies in the UAE', paras: ['Compare ai app development companies in the UAE.', 'Ask ai app development companies for references.', 'Choose ai app development companies with Arabic support.'] });
    const L59w = { ...L59, status: 'written', published_url: '', published_at: '', existing_page_url: AAC, planned_slug: 'ai-app-development-companies', request_id: 'cad_x_59' };
    const R52w = { ...R52, status: 'written', improves_url: AAC };
    const o1 = await publish({ body: { keyword: 'ai app development companies', content_request_id: 'cad_x_59', url: NEWU }, logs: [L25, L59w], ladders: [R51, R52w, R54], pages: PAGES_PUB, html: ok200(NEW_HTML), old: { statusCode: 200, headers: {}, data: '' } });
    check('another address: refresh_other_address, confirmable, the message offers both choices and guesses no direction', o1.verify === 'refresh_other_address' && o1.confirmable === true && /Put the new text on https:\/\/devaicon\.com\/services\/ai-app-development-companies and keep its address/.test(o1.verify_message) && /should stay a separate page, confirm that/.test(o1.verify_message) && !/redirect the old address to the new one/.test(o1.verify_message), o1.verify_message);
    const o2 = await publish({ body: { keyword: 'ai app development companies', content_request_id: 'cad_x_59', url: NEWU, confirm_mismatch: true }, logs: [L25, L59w], ladders: [R51, R52w, R54], pages: PAGES_PUB, html: ok200(NEW_HTML), old: { statusCode: 200, headers: {}, data: '' } });
    const pair = (o2.consolidate || []).find(p => [p.from, p.to].includes(AAC) && [p.from, p.to].includes(NEWU));
    console.log('   confirmed ->', J({ note: o2.verify_note, pair, checks: (o2.checks || []).filter(k => k.ok === false).map(k => k.name + ': ' + k.detail) }));
    const esc = (u) => u.replace(/[.\/?]/g, '\\$&');
    // CR26 fix round (PLAN O4, REVIEW_ENGINE L9, owner decision): confirming another address is "Keep it as a separate page": no redirect is asked
    check('confirmed: recorded as a separate page, no redirect note and no step between the two (before: the redirect direction of the pair)', o2.recorded_live === true && !pair && /separate page/.test(o2.verify_note) && !/Redirect it to|Put this text on/.test(o2.verify_note) && o2.log_row.existing_page_url === '', J({ note: o2.verify_note, pair, ex: o2.log_row.existing_page_url }));
    const opposite = (o2.checks || []).some(k => k.ok === false && pair && new RegExp('redirect ' + esc(LRU.pathOf(pair.to)) + ' to ' + esc(LRU.pathOf(pair.from)), 'i').test(k.detail));
    check('no check in the same output says the opposite redirect', !opposite, J((o2.checks || []).map(k => k.detail)));
    // the draft of ANOTHER search (row 53's "ai app development") confirmed at a non-copy address: the one consolidation pairs nothing
    const o3 = await publish({ body: { keyword: 'ai app development', content_request_id: 'cad_20261120_devaicon-com_1', url: NEWU, confirm_mismatch: true }, logs: [L25, L59, L73w], ladders: [R51, R52, R53w, R54], pages: PAGES_PUB, html: ok200(NEW_HTML.replace(/Companies/g, '')), old: { statusCode: 200, headers: {}, data: '' } });
    const pair3 = (o3.consolidate || []).find(p => [p.from, p.to].includes(AAC) && [p.from, p.to].includes(NEWU));
    check('...when SP.consolidation pairs nothing, no redirect is made up: the page meant stays the page for its own search', o3.recorded_live === true && !pair3 && /stays as it is: it is your page for "ai app development companies"/.test(o3.verify_note) && !/Redirect it to/.test(o3.verify_note) && !TELL.test(o3.verify_note), J({ note: o3.verify_note, cons: o3.consolidate }));
  });

  await guard('CR26U1-8 merge step', async () => {
    reset(); const SN = 'CR26U1-8 (devaicon -2, INV_B #6) the merge step never moves text written for another search onto the original: redirect the copy, the original keeps its own title and heading'; begin(SN); const check = mkCheck(SN);
    if (!SP) { check('SP loaded', false, ''); return; }
    const c = SP.consolidation({ pages: PAGES, logs: [L25, L59, L73], ladders: [R51, R52, R53, R54], market: 'AE', domain: 'devaicon.com' });
    const p = c.pairs.find(x => x.from === AAC2) || null;
    console.log('   pair ->', J(p));
    check('-2 goes into /services/ai-app-development-companies (K1, unchanged)', p && p.to === AAC && p.kind === 'copy', J(c.pairs));
    check('the copy holds text written for "ai app development": not "improved", other_text / keep_search say whose search (was improved: true)', p && !p.improved && p.other_text === 'ai app development' && p.keep_search === 'ai app development companies', J(p));
    const t = SP.consolidateText([p])[0] || '';
    check('the step: redirect -2 to the original, keep its title and main heading, move only the sections that fit its search (never "put its new text on")', /redirect \/services\/ai-app-development-companies-2 to \/services\/ai-app-development-companies \(301\)/.test(t) && /Keep the title and main heading of \/services\/ai-app-development-companies/.test(t) && /move only the sections that fit that search/.test(t) && !/put its new text/.test(t) && !TELL.test(t), t);
    const pa = SP.pageAction({ keyword: 'ai app development companies', market: 'AE', home: D, domain: 'devaicon.com', ladder_id: LID, ladder_rung: 2, ladder_target_url: AAC, pages: PAGES, logs: [L25, L59, L73], ladders: [R51, R52, R53, R54] });
    check('the page run of row 52 carries the same step (pageAction.consolidate)', (pa.consolidate || []).some(s => s.from === AAC2 && s.to === AAC && s.other_text === 'ai app development' && !s.improved), J(pa.consolidate));
    // control: a copy that holds the original's own search keeps "put its new text on the original"
    const L59b = { ...L59, published_url: AAC2, existing_page_url: AAC, published_at: '2026-11-23T08:42:54.087Z' };
    const c2 = SP.consolidation({ pages: PAGES, logs: [L25, L59b], ladders: [R51, R52, R54], market: 'AE', domain: 'devaicon.com' });
    const p2 = c2.pairs.find(x => x.from === AAC2) || null;
    check('control: the update of the page\'s own search published at -2 is still "put its new text on the original, then redirect"', p2 && p2.improved === true && !p2.other_text && /put its new text on/.test(SP.consolidateText([p2])[0]), J(p2));
  });

  // ---- a ladder plan through the real nodes (as scenarios_ladder_pkg.js), devaicon's head and rung keywords ----
  const serpOf = (urls, kw) => ({ status_code: 20000, tasks: [{ id: 't-' + kw.replace(/\W+/g, '-'), status_code: 20000, status_message: 'Ok.', cost: 0.002,
    result: [{ keyword: kw, items: urls.map((u, i) => ({ type: 'organic', rank_group: i + 1, url: 'https://' + u, domain: u.split('/')[0], title: kw + ' result ' + (i + 1) })) }] }] });
  const cand = (keyword, pre_score) => ({ keyword, volume: 90, kd: 0, cpc: 4, intent: 'commercial', pre_score, words: keyword.split(' ').length, traffic_potential: 12 });
  const distinct = (kw) => Array.from({ length: 7 }, (_, i) => 'site' + i + '-' + kw.replace(/\W+/g, '') + '.example/' + i);
  const planOf = async (o) => {
    const F = require('./fixtures');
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
    const pv = { ...PV0, keyword: o.head, domain: 'devaicon.com', country: 'United Arab Emirates', country_iso: 'AE', site_urls: [D + '/', D + '/services/engagement-models'], internal_link_candidates: [], secondary_keywords: [],
      existing_page: null, keyword_data: { search_volume: 170, keyword_difficulty: 0, google_intent: 'commercial', cpc: 6 }, verdict: 'GO', chosen_by: 'client_typed', ladder_mode: 'auto',
      competitors_summary: [{ rank: 3, domain: 'clutch.co', url: 'https://clutch.co/ae/ai', title: 'AI companies', word_count: 1400 }] };
    mock('Parse Verdict', pv);
    mock('Ladder Pool', { ...pv, research: { pool_size: o.cands.length, candidates: o.cands, refused: [], failures: [] }, site_rankings: { count: 0, head: null, keywords: {}, available: false, top10: [] }, head_tokens: o.head.split(' '), head_geo: [] });
    mock('Ladder Relevance Chunks', []); mock('Ladder Keyword Relevance', []); mock('After Count (Ladder Keyword Relevance)', []);
    const kws = o.cands.map(c => c.keyword);
    mock('Ladder Cluster Requests', kws.map((k, i) => ({ cluster_check: true, keyword: k, location_code: 2784, language_code: 'en', n: i + 1, of: kws.length, weight: (o.cands.find(c => c.keyword === k) || {}).pre_score || 0, volume: 90, asked: kws.length, cap: 24, cap_basis: '', candidates: kws.length, on_topic: kws.length, left_uncompared: 0 })));
    mock('Run Ladder Cluster SERP', kws.map(k => serpOf((o.urls || {})[k] || distinct(k), k)));
    mock('Ladder Cluster Retry', []); mock('Run Ladder Cluster SERP (Retry)', []);
    const cl = (await run('Ladder Clusters', EMPTY))[0].json;
    mock('Site Model', [{ json: { site_model: { domain: 'devaicon.com', canonical_host: 'devaicon.com', business_name: 'Devaicon', pages: [{ url: D + '/', title: 'Devaicon', source: 'sitemap', queries: [], h1: '' }] } } }]);
    mock('Load Site Cache', EMPTY); mock('Load Domain Ladders', EMPTY); mock('Load Domain Ladder Settings', EMPTY); mock('Load Content Log (Ladder)', EMPTY);
    mock('Load Site (Market Check)', [{ json: { site_id: 'site_devaicon-com', domain: 'devaicon.com', country: 'United Arab Emirates', location_code: 2784 } }]);
    mock('Load Profile (Model)', EMPTY);
    mock('Ladder Titles', { page_titles: { asked: 0, read: [], failed: [], skip_reason: 'not part of this case' } });
    const out = (await run('Ladder Plan', []))[0].json;
    return { L: out.ladder || out, clusters: cl.serp_clusters || null };
  };
  const pagesOf = (L) => (L.rungs || []).flatMap(r => r.pages || []);

  await guard('CR26U1-9 ladder plan', async () => {
    reset(); const SN = 'CR26U1-9 (lad_mw28vc20jc4w, PLAN O2) Ladder Plan: "ai app development" joins "ai app development companies" when the results pages cannot tell them apart; stays its own page when both were read and clearly differ'; begin(SN); const check = mkCheck(SN);
    const cands = [cand('ai development companies', 40), cand('ai app development companies', 36), cand('ai app development', 30)];
    // the readings of 4 Nov: Google's redirect links, 2 real results for "ai app development"
    const thin = { 'ai app development': ['dronahq.com/best-ai-app-builders', 'anything.com'] };
    const { L, clusters } = await planOf({ head: 'agentic ai development in uae', cands, urls: thin });
    const P = pagesOf(L); const ks = P.map(p => p.keyword);
    console.log('   plan ->', J({ pages: P.map(p => [p.keyword, p.rung, p.supporting]), one_url: (L.ladder_rules || {}).one_url, not_compared: clusters && clusters.not_compared }));
    check('the plan was made', L.planned === true && P.length >= 1, J(L.refusal || L.planned));
    check('one rung, one page: no page of its own for "ai app development" (was its own rung 53)', !ks.includes('ai app development'), J(ks));
    const own = P.find(p => p.keyword === 'ai app development companies');   // on 4 Nov none of the three pages was live: the join is the plan's own
    check('it is a supporting keyword of "ai app development companies" (status merged in the plan notes)', own && String(own.supporting || '').includes('ai app development') && ((L.ladder_rules || {}).one_url || []).some(m => m.keyword === 'ai app development' && m.how === 'joined' && m.by === 'words'), J({ own, ou: (L.ladder_rules || {}).one_url }));
    check('"ai development companies" stays a page (its reading and the companies reading were read and differ)', ks.includes('ai development companies'), J(ks));
    check('a 2-result reading is not "compared" (5 real results now), with the reason', clusters && (clusters.not_compared || []).some(x => x.keyword === 'ai app development' && /only 2 ordinary result/.test(x.reason)), J(clusters && clusters.not_compared));
    const three = await planOf({ head: 'agentic ai development in uae', cands, urls: { 'ai app development': ['dronahq.com/a', 'anything.com', 'softgen.ai'] } });
    check('a 3-result reading is not "compared" either (was compared on 3)', three.clusters && (three.clusters.not_compared || []).some(x => x.keyword === 'ai app development' && /only 3 ordinary result/.test(x.reason)), J(three.clusters && three.clusters.not_compared));
    const clean = await planOf({ head: 'agentic ai development in uae', cands, urls: { 'ai app development': ['dronahq.com/b', 'anything.com', 'softgen.ai', 'devv.ai', 'bubble.io', 'glide.com', 'adalo.com'] } });
    const ks2 = pagesOf(clean.L).map(p => p.keyword);
    check('control: both read (7 real results each) and none shared: "ai app development" keeps a page of its own', ks2.includes('ai app development') && ks2.includes('ai app development companies'), J(ks2));
  });

  await guard('CR26U1-10 update target travels', async () => {
    reset(); const SN = 'CR26U1-10 Parse Verdict computes update_target; Build Word File, the Word note and the callback carry it'; begin(SN); const check = mkCheck(SN);
    const pv = codeOf('Parse Verdict'), bwf = codeOf('Build Word File'), cb = codeOf('Build Webhook Response');
    check('Parse Verdict: SP.updateTarget on the page it improves (EXP), the page read in this run first', /const update_target = \(\(\) =>/.test(pv) && /SP\.updateTarget\(SU\(prev\.keyword\)/.test(pv) && /    update_target,/.test(pv), 'missing');
    check('Build Word File passes it on and its note says it', /update_target: d\.update_target \|\| null/.test(bwf) && /This is a new version of /.test(bwf), 'missing');
    check('the callback carries update (C2)', /update: \(d\.article_meta && d\.article_meta\.update\) \|\| null/.test(cb), 'missing');
    if (PKG) {
      reset(); let out = null;
      try { out = (await run('Build Webhook Response', [{ json: { ...PKG.json, via_webhook: true, callback_url: 'https://hooks.example.com/x', request_id: 'r1' }, binary: PKG.binary }]))[0].json; } catch (e) { out = { error: e.message }; }
      check('the callback built from exec 16374\'s package: update = meta.update', out && out.update && out.update.url === AAC && out.update.owner_search === 'ai app development companies' && out.meta && out.meta.slug === 'ai-app-development-companies', J(out && (out.update || out.error)));
    }
  });
};
