// R2E1-1..R2E1-3 (backlinks upgrade round 2, 2026-12-11, package R2-E1: the Link Builder).
//   R2E1-1  review R-15: a spam / scraper label on a shared-hosting subdomain (x.substack.com) or a scraper subdomain of a single-owner domain
//           refuses that site only, never every prospect on the registrable domain; a spam label on a single-owner domain still refuses it all
//   R2E1-2  contract 7 DIRECTORY OVERRIDE: two directories the shared competitor test calls competitors (topsoftwarecompanies.co,
//           appdevelopmentcompanies.co, production devaicon.com rows) become listing to-dos from their own page (fixture: the real pages,
//           fetched once, contacts and reviewer names removed); three real competing providers (code-brew.ae, arcitech.ai, trangotech.ae,
//           production rows) stay refused; a declared rival never becomes a to-do, whatever its page shows
//   R2E1-3  contract 6 ASSET IDEAS: with no proven idea, at most 2 ideas from what the client sells, proven:false, rds 0, no examples, a basis
//           that says so; the report labels them "Not yet proven in your market"; proven ideas keep today's rule (proven:true, no fallback)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
module.exports = async (ctx) => {
  const { H, run, mock, reset, begin, guard } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  const CODE = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const pj = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
  // the kits exactly as the build inlines them into LB Assemble; LBD is null on a build without it (the "fails on today's code" run)
  const kits = () => { const src = fs.readFileSync(path.join(CODE, 'LB_Assemble.js'), 'utf8'); const cut = src.indexOf('const CT = (() => {');
    return new Function(src.slice(0, cut) + '; return { LK, OK, LBD: typeof LBD === "undefined" ? null : LBD };')(); };
  const PAGES = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', 'r2e1_directory_pages.json.gz'))).toString('utf8')).pages;

  const DSID = 'site_devaicon-com', DDOM = 'devaicon.com', DH = 'https://devaicon.com';
  const TSID = 'site_techand-ai', TDOM = 'techand.ai', TH = 'https://www.techand.ai';
  // devaicon.com as production holds it (services from the site model, the three declared competitors, the AI-named rival)
  const dPlan = (o = {}) => ({ site_id: DSID, domain: DDOM, email: '', callback_url: '', request_id: 'r2e1', on_demand: false, free_only: false, competitors: ['competenza.ae', 'carmatec.com', 'drcsystems.com'], serp_rivals: [], ai_rivals: ['revenuebase.ai'],
    topics: ['custom ai solutions uae', 'open edx services', 'ai automation services'], services: ['Open edX Services', 'AI automation services', 'Custom AI solutions', 'software development', 'Mobile App Development', 'Managed Services', 'Web Development', 'AI Development'],
    pages: [{ url: DH + '/', title: 'Devaicon', keyword: 'Devaicon', kind: 'home' }, { url: DH + '/capabilities/open-edx-services', title: 'Open edX Services | Devaicon', keyword: 'open edx services', kind: 'money' },
      { url: DH + '/services/ai-automation', title: 'AI automation services | Devaicon', keyword: 'ai automation services', kind: 'money' }, { url: DH + '/services/custom-ai-solutions-uae', title: 'Custom AI solutions in the UAE | Devaicon', keyword: 'custom ai solutions uae', kind: 'money' }],
    home: DH + '/', profile: { business_type: 'AI and software development company', author_name: 'Devaicon', author_job_title: '' }, brand: 'Devaicon', brand_known: true, brand_names: ['Devaicon'], country: 'Pakistan', country_iso: 'PK', language_code: 'en',
    accreditation: '', budget: 10, due: { listings: false }, state: {}, ...o });
  const tPlan = (o = {}) => ({ site_id: TSID, domain: TDOM, canonical_host: 'www.techand.ai', email: '', callback_url: '', request_id: 'r2e1', on_demand: false, free_only: false, competitors: [], serp_rivals: [], ai_rivals: [],
    topics: ['dynamics 365 crm uae', 'dynamics 365 erp', 'e invoicing in uae'], services: ['Microsoft Dynamics 365 partner', 'Dynamics 365 CRM implementation', 'Dynamics 365 Sales and Customer Service', 'migrations from NAV, GP and AX', 'post-go-live and managed support', 'AI software development'],
    pages: [{ url: TH + '/', title: 'Tech& | Microsoft Dynamics 365 partner in Dubai', keyword: 'Tech&', kind: 'home' }, { url: TH + '/dynamics-365-crm-uae-2', title: 'Dynamics 365 CRM in the UAE | Tech&', keyword: 'dynamics 365 crm uae', kind: 'money' }],
    home: TH + '/', profile: { business_type: 'Microsoft Dynamics 365 partner', author_name: 'Tech& Technical Team', author_job_title: '', city: 'Dubai', country_code: 'AE' },
    brand: 'Tech&', brand_known: true, brand_names: ['Tech&'], country: 'United Arab Emirates', country_iso: 'AE', language_code: 'en', accreditation: '', budget: 10, due: { listings: false }, state: {}, ...o });
  const ORow = (sid, dom, o) => ({ site_id: sid, domain: dom, score: 40, fit: 0.5, fit_reason: '', reason_code: '', checks_json: '{}', page_url: '', page_title: '', evidence: '', contacts_json: '[]', contact_email: '', contact_form_url: '', country: '', language: 'en',
    target_url: '', target_reason: '', anchor_hint: '', anchor_text: '', sequence_json: '', deadline: '', drafted_at: '', checked_at: '2026-12-10T01:34:00.000Z', request_id: '', ...o });
  const PRow = (sid, dom, o) => ({ site_id: sid, domain: dom, rank: 0, spam_score: 0, detail: '', source_url: '', target_url: '', status: 'new', first_seen: '2026-11-20T00:00:00.000Z', last_seen: '2026-12-10T00:00:00.000Z', won_at: '', outreach_subject: '', outreach_body: '', note: '',
    score: 40, origin: 'web', contact_email: '', contact_url: '', contacted_at: '', followup_step: 0, followup_subject: '', followup_body: '', verified_at: '', drafted_at: '', retired_at: '', ...o });
  const contact = (d) => JSON.stringify([{ email: 'editor@' + d, kind: 'editorial', own: true, source_url: 'https://' + d + '/contact' }]);
  const assemble = async ({ plan, stored = [], prospects = [], ledger = [], reqs = [], pages = [], dfsReqs = [], dfsAns = [] }) => {
    mock('LB Plan', [{ json: plan }]);
    mock('Load Link Prospects', items(prospects)); mock('Load Link Outreach', items(stored)); mock('Load AIR Kill (LB)', items([])); mock('Load Monitors', items([{ site_id: plan.site_id, domain: plan.domain }]));
    mock('Load Backlinks', items(ledger));
    for (const n of ['Load Listings', 'Load Link Impact', 'Load Query History', 'Load Content Log', 'LB Source Requests', 'Fetch LB Sources', 'LB Second Requests', 'Fetch LB Second']) mock(n, items([]));
    mock('LB DFS Requests', items(dfsReqs)); mock('Run LB DFS', dfsAns.length ? dfsAns : [{}]);
    mock('LB Page Requests', items(reqs)); mock('Fetch LB Pages', pages.length ? pages : [{}]);
    const A = (await run('LB Assemble', [{ json: {} }]))[0].json;
    const rows = A.outreach_rows || [];
    return { A, rows, by: (d, t) => rows.find(o => o.prospect_domain === d && (!t || o.type === t)) || {} };
  };

  await guard('R2E1-1 junk keys', async () => {
    reset(); const SN = 'R2E1-1 (review R-15) one spam / scraper label on a shared-hosting or scraper subdomain refuses that site only; a spam single-owner domain is still refused whole'; begin(SN); const check = mkCheck(SN);
    const { LK, LBD } = kits();
    check('LBD kit is inlined into LB Assemble', !!LBD, 'no LBD');
    // our own ledger: one spam blog on substack, a scraper copy on a subdomain of a real publisher (the ledger keys it by the registrable
    // domain, the source page names the subdomain), and a spam farm on a single-owner domain with a subdomain page
    const ledger = [
      { site_id: DSID, domain: DDOM, ref_domain: 'cheap-links-hub.substack.com', link_type: 'spam', status: 'live', from_url: 'https://cheap-links-hub.substack.com/p/best-ai-companies', to_url: DH + '/', anchor: 'best ai company dubai', kind: 'web' },
      { site_id: DSID, domain: DDOM, ref_domain: 'edtechreview-example.com', link_type: 'scraper', status: 'live', from_url: 'https://feeds.edtechreview-example.com/copy/open-edx', to_url: DH + '/', kind: 'web' },
      { site_id: DSID, domain: DDOM, ref_domain: 'spamfarm-example.xyz', link_type: 'spam', status: 'live', from_url: 'https://a.spamfarm-example.xyz/links', to_url: DH + '/', kind: 'web' },
    ];
    // open stored pitches on the same registrable domains (a podcast on substack is never swept by the platform rule; a resource page on the publisher)
    const show = ORow(DSID, DDOM, { prospect_domain: 'edtech-founders.substack.com', type: 'podcast', status: 'drafted', page_url: 'https://edtech-founders.substack.com/', page_title: 'EdTech Founders podcast', target_url: DH + '/', contacts_json: contact('edtech-founders.substack.com'), sequence_json: '[{"step":0,"subject":"Guest","body":"Hello"}]' });
    const pub = ORow(DSID, DDOM, { prospect_domain: 'edtechreview-example.com', type: 'resource', status: 'ready', page_url: 'https://edtechreview-example.com/open-edx-resources', page_title: 'Open edX resources', target_url: DH + '/capabilities/open-edx-services', contacts_json: contact('edtechreview-example.com'), score: 60, fit: 0.8 });
    const farm = ORow(DSID, DDOM, { prospect_domain: 'spamfarm-example.xyz', type: 'gap', status: 'ready', target_url: DH + '/', contacts_json: contact('spamfarm-example.xyz'), score: 90, fit: 1 });
    const blog = ORow(DSID, DDOM, { prospect_domain: 'cheap-links-hub.substack.com', type: 'podcast', status: 'drafted', page_url: 'https://cheap-links-hub.substack.com/', page_title: 'Links hub', target_url: DH + '/', contacts_json: contact('cheap-links-hub.substack.com'), sequence_json: '[{"step":0,"subject":"x","body":"y"}]' });
    const stored = [show, pub, farm, blog];
    const prospects = stored.map(o => PRow(DSID, DDOM, { prospect_domain: o.prospect_domain, type: o.type, origin: 'web', status: o.status === 'drafted' ? 'new' : 'new' }));
    const { A, by } = await assemble({ plan: dPlan(), stored, prospects, ledger });
    const st = (d) => { const r = by(d); return r.status || 'kept'; };
    console.log('   R2E1-1 ->', J(A.outreach_rows.map(o => [o.prospect_domain, o.type, o.status, o.reason_code])));
    check('another blog on the same platform (edtech-founders.substack.com, a drafted pitch) stays in the queue: the spam label is on cheap-links-hub.substack.com only', ['kept', 'drafted'].includes(st('edtech-founders.substack.com')), J(by('edtech-founders.substack.com')));
    check('the real publisher (edtechreview-example.com) is not refused for a scraper copy on feeds.edtechreview-example.com', ['kept', 'ready'].includes(st('edtechreview-example.com')) && !/link-farm, scraper or spam/.test(String(by('edtechreview-example.com').fit_reason || '')), J(by('edtechreview-example.com')));
    check('the labelled blog itself and a spam single-owner domain (label on a.spamfarm-example.xyz) are still refused as link farms (sells_links)', st('cheap-links-hub.substack.com') === 'not_fit' && by('cheap-links-hub.substack.com').reason_code === 'sells_links' && st('spamfarm-example.xyz') === 'not_fit' && by('spamfarm-example.xyz').reason_code === 'sells_links', J([by('cheap-links-hub.substack.com'), by('spamfarm-example.xyz')]));
    if (LBD) {
      const keys = LBD.junkKeys(ledger, l => ['spam', 'scraper'].includes(l.link_type));
      check('junkKeys: exact hosts for the platform blog and the scraper subdomain, the registrable domain for the spam farm', keys.hosts.has('cheap-links-hub.substack.com') && keys.hosts.has('feeds.edtechreview-example.com') && keys.regs.has('spamfarm-example.xyz') && !keys.regs.has('substack.com') && !keys.regs.has('edtechreview-example.com'), J([[...keys.hosts], [...keys.regs]]));
      check('junkHit: the scraper subdomain itself and any page of the farm are hits; www. and the bare platform are not', LBD.junkHit(keys, 'feeds.edtechreview-example.com') && LBD.junkHit(keys, 'www.spamfarm-example.xyz') && LBD.junkHit(keys, 'b.spamfarm-example.xyz') && !LBD.junkHit(keys, 'substack.com') && !LBD.junkHit(keys, 'www.edtechreview-example.com'), '');
      check('LK.refKey is the suffix rule used (read-only): a platform keeps the host, a single-owner domain its registrable domain', LK.refKey('x.blogspot.com') === 'x.blogspot.com' && LK.refKey('news.example.co.uk') === 'example.co.uk', '');
    }
  });

  await guard('R2E1-2 directory override', async () => {
    reset(); const SN = 'R2E1-2 (contract 7) two directories the competitor test refuses become listing to-dos from their own page; real competing providers and a declared rival never do'; begin(SN); const check = mkCheck(SN);
    const { OK, LBD } = kits();
    const page = (u) => ({ statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, data: PAGES[u] });
    const U = { tsc: 'https://topsoftwarecompanies.co/', adc: 'https://appdevelopmentcompanies.co/', cb: 'https://code-brew.ae/top-ai-automation-companies-dubai-uae/', arc: 'https://arcitech.ai/ai-automation-company-in-dubai-uae/', tt: 'https://trangotech.ae/' };
    check('fixture: the five real pages are there, with no e-mail address left', Object.values(U).every(u => PAGES[u] && PAGES[u].length > 50000 && !/@/.test(PAGES[u])), Object.keys(PAGES).join(', '));
    // production rows (devaicon.com, 2026-12-10): the two directories as link-gap prospects, code-brew.ae (its own "Top 10" post) and arcitech.ai (a service page)
    const reqs = [
      { site_id: DSID, kind: 'prospect', prospect_domain: 'topsoftwarecompanies.co', type: 'gap', url: U.tsc, title: 'Top Software Development Companies & Software Developers - November 2026', rank: 0 },
      { site_id: DSID, kind: 'prospect', prospect_domain: 'appdevelopmentcompanies.co', type: 'gap', url: U.adc, title: 'Top App Development Companies & Mobile App Developers - November 2026', rank: 0 },
      { site_id: DSID, kind: 'prospect', prospect_domain: 'code-brew.ae', type: 'ai_source', url: U.cb, title: 'Top 10 AI Automation Companies in Dubai, UAE (2026)', rank: 0 },
      { site_id: DSID, kind: 'prospect', prospect_domain: 'arcitech.ai', type: 'resource', url: U.arc, title: 'AI Automation Company In Dubai, UAE | Arcitech', rank: 0 },
    ];
    const detail = { 'topsoftwarecompanies.co': 'Links to competenza.ae, drcsystems.com, carmatec.com (310 links), not to you', 'appdevelopmentcompanies.co': 'Links to competenza.ae, drcsystems.com, carmatec.com (29 links), not to you' };
    const prospects = reqs.map(r => PRow(DSID, DDOM, { prospect_domain: r.prospect_domain, type: r.type, detail: detail[r.prospect_domain] || r.title, origin: r.type === 'gap' ? 'dfs' : 'web', source_url: r.url }));
    const { A, by } = await assemble({ plan: dPlan(), prospects, reqs, pages: reqs.map(r => page(r.url)) });
    console.log('   R2E1-2 ->', J(A.outreach_rows.map(o => [o.prospect_domain, o.status, o.reason_code, String(pj(o.checks_json, {}).was || o.fit_reason).slice(0, 90)])));
    const ck = (d) => pj(by(d).checks_json, {});
    const refusedAsCompetitor = (d) => /competing (site|provider)|competitor of yours/.test([...(ck(d).reasons || []), ck(d).was || '', by(d).fit_reason || ''].join(' | '));
    check('the shared competitor test still refuses both directories on their own page (the case the override exists for)', refusedAsCompetitor('topsoftwarecompanies.co') && refusedAsCompetitor('appdevelopmentcompanies.co'), J(['topsoftwarecompanies.co', 'appdevelopmentcompanies.co'].map(d => [by(d).fit_reason, ck(d).was])));
    for (const d of ['topsoftwarecompanies.co', 'appdevelopmentcompanies.co']) {
      const t = ck(d).todo || {};
      check(d + ': a listing to-do (todo, gap_listing) with why_directory, the address and the free-only steps', by(d).status === 'todo' && by(d).reason_code === 'gap_listing' && /company profiles and \d+ lists of companies/.test(String(t.why_directory || '')) && t.url === 'https://' + d + '/' && (t.steps || []).length >= 3 && /free/i.test((t.steps || []).join(' ')) && /A directory, not a competitor/.test(by(d).fit_reason),
        J([by(d).status, by(d).reason_code, t, by(d).fit_reason]));
    }
    check('topsoftwarecompanies.co: the page sells featured "sponsorship" spots, so the to-do keeps "free listing only" and names the other listed competitors', /free listing only/i.test((ck('topsoftwarecompanies.co').todo || {}).steps.join(' ')) && /competenza\.ae/.test(by('topsoftwarecompanies.co').fit_reason), by('topsoftwarecompanies.co').fit_reason);
    for (const d of ['code-brew.ae', 'arcitech.ai']) check(d + ' (a real competing provider) stays refused as a competitor: never a to-do, no directory evidence', by(d).status === 'not_fit' && OK.reasonCode(by(d).fit_reason) === 'competitor' && !ck(d).directory, J([by(d).status, by(d).fit_reason, ck(d).directory]));
    check('no writer job and no draft for any of them', !A.jobs.some(j => Object.keys(detail).includes(j.prospect_domain) || ['code-brew.ae', 'arcitech.ai'].includes(j.prospect_domain)), J(A.jobs.map(j => j.prospect_domain)));
    // techand.ai: trangotech.ae, a provider whose homepage is titled "Best AI Software Development Company in UAE"
    const tr = [{ site_id: TSID, kind: 'prospect', prospect_domain: 'trangotech.ae', type: 'ai_source', url: U.tt, title: 'Best AI Software Development Company in UAE 2026', rank: 0 }];
    const T = await assemble({ plan: tPlan(), prospects: [PRow(TSID, TDOM, { prospect_domain: 'trangotech.ae', type: 'ai_source', origin: 'ai_visibility', detail: 'Cited 4x in AI answers' })], reqs: tr, pages: [page(U.tt)] });
    check('trangotech.ae (techand.ai, a provider homepage titled "Best ... Company in UAE") is never a to-do', T.by('trangotech.ae').status !== 'todo' && !pj(T.by('trangotech.ae').checks_json, {}).directory, J([T.by('trangotech.ae').status, T.by('trangotech.ae').fit_reason]));
    if (LBD) {
      const ev = (u, d) => LBD.directory(PAGES[u], { domain: d, url: u });
      const a = ev(U.tsc, 'topsoftwarecompanies.co'), b = ev(U.adc, 'appdevelopmentcompanies.co');
      check('LBD.directory: both directories link to 5+ company profiles and 12+ profiles and lists on their own site, with a route to get listed; topsoftwarecompanies.co says free', a.ok && b.ok && a.entries >= 5 && b.entries >= 5 && a.entries + a.lists >= 12 && b.entries + b.lists >= 12 && (a.route || a.words >= 2) && a.free, J([a, b]));
      check('LBD.directory: the three providers are not directories (no profile list on their own site)', ['cb', 'arc', 'tt'].every(k => !ev(U[k], LBD ? U[k].replace(/^https:\/\/([^\/]+).*$/, '$1') : '').ok), J(['cb', 'arc', 'tt'].map(k => ev(U[k], U[k].replace(/^https:\/\/([^\/]+).*$/, '$1')))));
      const priced = PAGES[U.adc].replace(/<\/body>/i, '<p>Get your company listed from $299 per month.</p></body>');
      check('a directory page with a price next to "get listed" is never evidence (a paid listing)', !LBD.directory(priced, { domain: 'appdevelopmentcompanies.co', url: U.adc }).ok, '');
    }
    // a declared rival with the same page evidence never becomes a to-do; stored evidence carries over when the page is not read again
    const D = await assemble({ plan: dPlan({ competitors: ['competenza.ae', 'carmatec.com', 'drcsystems.com', 'appdevelopmentcompanies.co'] }), prospects: prospects.slice(0, 2), reqs: reqs.slice(0, 2), pages: reqs.slice(0, 2).map(r => page(r.url)) });
    check('a declared competitor never becomes a to-do, whatever its page shows', D.by('appdevelopmentcompanies.co').status === 'not_fit' && D.by('topsoftwarecompanies.co').status === 'todo', J([D.by('appdevelopmentcompanies.co').status, D.by('topsoftwarecompanies.co').status]));
    const stored = A.outreach_rows.filter(o => o.prospect_domain === 'appdevelopmentcompanies.co');
    const S = await assemble({ plan: dPlan(), stored, prospects: prospects.slice(1, 2) });   // next week: not read again, the prospect is refused unread
    check('next run, not read again: the to-do stays a to-do (the stored directory evidence counts, 90 days)', ['kept', 'todo'].includes((S.by('appdevelopmentcompanies.co').status) || 'kept'), J(S.A.outreach_rows.map(o => [o.prospect_domain, o.status, o.reason_code])));
    const old = stored.map(o => ({ ...o, status: 'not_fit', reason_code: 'competitor', fit_reason: 'a competing provider: their page sells what you sell', checks_json: JSON.stringify({ ...pj(o.checks_json, {}), todo: undefined, directory: { ...pj(o.checks_json, {}).directory, at: '2026-08-01T00:00:00.000Z' } }) }));
    const O = await assemble({ plan: dPlan(), stored: old, prospects: prospects.slice(1, 2) });
    check('evidence older than 90 days is not enough: the row stays refused until the page is read again', (O.by('appdevelopmentcompanies.co').status || 'not_fit') !== 'todo', J(O.A.outreach_rows.map(o => [o.prospect_domain, o.status])));
  });

  await guard('R2E1-3 asset ideas', async () => {
    reset(); const SN = 'R2E1-3 (contract 6) no proven asset idea -> at most 2 ideas from what the client sells, proven:false, labelled "Not yet proven in your market"; proven ideas unchanged'; begin(SN); const check = mkCheck(SN);
    const { LBD } = kits();
    const dfsAns = (items) => ({ tasks: [{ result: [{ items }] }] });
    // devaicon.com production 2026-12: the competitors' pages hold 1-2 linking sites each (under ASSET_MIN_RDS), so no kind is proven
    const thin = [{ url: 'https://competenza.ae/blog/ai-automation-agencies-uae/', referring_domains: 2, meta: { title: 'AI automation agencies in the UAE' } }, { url: 'https://carmatec.com/ai-cost-calculator/', referring_domains: 1, meta: { title: 'AI app cost calculator' } }];
    const dReq = [{ site_id: DSID, kind: 'pages', competitor: 'competenza.ae' }];
    const A = (await assemble({ plan: dPlan({ due: { listings: false, assets: true } }), dfsReqs: dReq, dfsAns: [dfsAns(thin)] })).A;
    const ideas = A.asset_ideas || [];
    console.log('   R2E1-3 ->', J(ideas));
    check('0 proven ideas -> 1 or 2 unproven ideas (never more), each proven:false, rds 0, no examples', ideas.length >= 1 && ideas.length <= 2 && ideas.every(i => i.proven === false && i.rds === 0 && Array.isArray(i.examples) && i.examples.length === 0), J(ideas));
    check('each says plainly that no competitor page proves it yet, and names a service the client sells', ideas.every(i => /^Not yet proven in your market: no competitor page/.test(i.basis) && dPlan().services.concat(dPlan().topics).some(s => i.basis.includes(s))), J(ideas.map(i => i.basis)));
    check('the ideas come from the fixed catalogue and keep today\'s kinds (tool / data / template / guide)', ideas.every(i => ['calculator', 'benchmark', 'readiness', 'rules', 'glossary', 'survey'].includes(i.catalogue) && ['tool', 'data', 'template', 'guide'].includes(i.kind)), J(ideas.map(i => [i.catalogue, i.kind])));
    check('plain customer text: no em dash, no ellipsis, no curly quotes in the new ideas', ideas.every(i => !/[—…“”‘’]/.test(i.idea + i.how + i.basis)), J(ideas));
    check('summary counts them; nothing is written (no writer job is an idea)', A.summary.asset_ideas === ideas.length && !A.jobs.some(j => /idea/i.test(j.type || '')), J(A.summary.asset_ideas));
    // proven ideas: today's rule, proven:true, no fallback
    const rich = [{ url: 'https://competenza.ae/uae-ai-adoption-report-2026/', referring_domains: 9, meta: { title: 'UAE AI adoption report 2026' } }, { url: 'https://carmatec.com/state-of-ai-survey/', referring_domains: 4, meta: { title: 'State of AI survey' } }];
    const B = (await assemble({ plan: dPlan({ due: { listings: false, assets: true } }), dfsReqs: dReq, dfsAns: [dfsAns(rich)] })).A;
    check('a proven idea keeps today\'s fields with proven:true, and no unproven idea is added beside it', B.asset_ideas.length >= 1 && B.asset_ideas.every(i => i.proven === true && i.rds >= 5 && i.examples.length >= 1), J(B.asset_ideas));
    const C = (await assemble({ plan: dPlan({ due: { listings: false, assets: false } }) })).A;
    check('the monthly check did not run this week: no idea at all (nothing invented between checks)', (C.asset_ideas || []).length === 0, J(C.asset_ideas));
    const F = (await assemble({ plan: dPlan({ free_only: true, due: { listings: false, assets: true } }) })).A;
    check('a free check proposes nothing', (F.asset_ideas || []).length === 0, J(F.asset_ideas));
    if (LBD) {
      const t = LBD.ideas(tPlan(), 5);
      check('techand.ai (e-invoicing in its topics): at most 2, the rules-and-deadlines table first, then a calculator for a service it sells', t.length === 2 && t[0].catalogue === 'rules' && /e invoicing in uae/i.test(t[0].idea) && t[1].catalogue === 'calculator' && /Dynamics 365 CRM implementation/.test(t[1].idea), J(t));
      check('nothing to match (no services, no topics, no business type): no idea', LBD.ideas({ services: [], topics: [], profile: {} }).length === 0, '');
    }
    // the report: an unproven idea is labelled in its own row and the heading says so
    mock('LB Assemble', [{ json: { ...A } }]);
    mock('LB Draft QA', [{ json: { site_id: DSID, domain: DDOM, facts_key: 'k', verdicts: [], writer_skip: [], checked: 0, held: 0, writer_error: '' } }]);
    await run('LB Rows', [{ json: {} }]);
    const R = (await run('LB Report', [{ json: {} }]))[0].json;
    check('LB Report: "Not yet proven in your market" beside each unproven idea, not under the proven heading, and the callback keeps proven:false', /Not yet proven in your market/.test(R.html) && !/Assets that earn links in your market/.test(R.html) && (R.asset_ideas || []).every(i => i.proven === false) && (R.html.match(/Not yet proven in your market<\/div>/g) || []).length === ideas.length, R.html.slice(R.html.indexOf('Ideas for a page'), R.html.indexOf('Ideas for a page') + 600));
    check('LB Report: the lineage says the unproven ideas are matched to the services on your site', (R.lineage || []).some(l => /could earn links/.test(l.figure) && /not yet proven/.test(l.note)), J((R.lineage || []).map(l => l.figure)));
  });
};
