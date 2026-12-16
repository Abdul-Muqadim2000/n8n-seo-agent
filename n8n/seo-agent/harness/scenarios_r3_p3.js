// R3P3-1..R3P3-5 (backlinks upgrade round 3, 2026-12-11, package P3, owner spec item 1 "internal links to backlinked pages"; build_monitors.py
// Backlink Monitor + build_v4.py section 225). Every check failed on the branch base (65db5308: no `landing`, no BL Internal Links node, no
// `internal` in the snapshot, the publish check blind to backlinks).
//   R3P3-1  Parse Backlinks: `landing` = the real, live, verified links with the page they point to (farms, the sister credit, unread rows out)
//   R3P3-2  BL Internal Links (BLI + LP): pages ranked by distinct real linking sites (home, other hosts, non-200 out); 3-5 links from each top
//           page to the pages that sell (never itself, the home page, the contact page, an article, a moved page); link text = the title
//           without the brand; one template sentence; deterministic; one seo_cache row per site with exactly the table's columns
//   R3P3-3  BL Snapshot Rows: values_json `internal` carries the top pages and their links (the app's card and panel)
//   R3P3-4  pin: the publish check's "Add a link to the new page from" prefers pages other websites link to (ordering only; no backlink row =
//           the list as before)
//   R3P3-5  wiring: the Backlink Monitor's chain, the cache upsert by key, main's Load BL Pages (Published), BLI never in main, main growth
//   R3P3-6  home page as a SOURCE (orchestrator 2026-12-11; failed on 31496458): a home page with 4 linking sites suggests links to the pages
//           that sell its main content does not link to yet (nav / header / footer links do not count); unread home page = no suggestion;
//           the free home fetch is wired (Home Requests (BL) -> Any Home (BL)? -> Fetch Home (BL) -> BL Internal Links)
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const fs = require('fs'); const path = require('path');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const WF = path.join(__dirname, '..', 'workflows');
  const wf = (f) => { const w = JSON.parse(fs.readFileSync(path.join(WF, f), 'utf8')); return Array.isArray(w) ? w[0] : w; };
  const next = (w, n, o = 0) => (((w.connections[n] || {}).main || [])[o] || []).map(t => t.node);
  const NO_TELLS = /[—‘’“”]|\.\.\./;

  // ---------------- R3P3-1: Parse Backlinks hands on the pages real links land on ----------------
  await guard('R3P3-1 landing', async () => {
    const B = require('./fixtures_bl410'); const D = B.DOMAIN, SID = B.SITE;
    const CD = process.env.CODE_DIR || path.join(__dirname, 'code');
    const planOn = () => { const src = fs.readFileSync(path.join(CD, 'BL_Plan.js'), 'utf8'); fs.writeFileSync(path.join(CD, 'BL_Plan__r3p3.js'), src.replace('bing: false', 'bing: true')); return { code: 'BL_Plan__r3p3' }; };
    reset();
    mock('Load Sites', B.sites()); mock('Load Ladders', B.ladders()); mock('Load Monitors', B.monitors({ link_builder: true })); mock('Load Profiles', B.profiles()); mock('Load Backlink Snapshots', [{ json: {} }]);
    mock('Load Link Prospects', [{ json: {} }]); mock('Load Content Log', [{ json: {} }]); mock('Load Case Studies', [{ json: {} }]); mock('Load Link Imports', [{ json: {} }]); mock('Load Link Graph', [{ json: {} }]);
    const wk = new Date(Date.now() - 7 * 864e5).toISOString();
    const row = (ref, o = {}) => ({ site_id: SID, domain: D, ref_domain: ref, kind: 'web', status: 'live', verify: 'unchecked', verified_at: '', miss_count: 0, first_seen: '2026-10-01', last_seen: new Date().toISOString().slice(0, 10), sources: 'dfs', seo_value: 0, link_type: '', anchor: '', ...o });
    const ledger = [
      row('peppol.org', { from_url: 'https://peppol.org/members/', to_url: 'https://techand.ai/insights/e-invoicing-in-uae', verify: 'found', verified_at: wk, rel: 'follow', link_type: 'directory' }),
      row('bestblog.ae', { from_url: 'https://bestblog.ae/erp', to_url: 'https://techand.ai/insights/e-invoicing-in-uae', verify: 'found', verified_at: wk, rel: 'nofollow' }),
      row('zynbox.example', { from_url: 'https://zynbox.example/', to_url: 'https://techand.ai/insights/e-invoicing-in-uae', verify: 'found', verified_at: wk, rel: 'follow', anchor: 'by Techand Systems' }),
      row('farm1.shop', { from_url: 'https://farm1.shop/x', to_url: 'https://techand.ai/insights/e-invoicing-in-uae', verify: 'found', verified_at: wk, link_type: 'spam' }),
      row('unread.example', { from_url: 'https://unread.example/a', to_url: 'https://techand.ai/insights/e-invoicing-in-uae' }),
      row('noaddress.example', { from_url: '', to_url: 'https://techand.ai/insights/e-invoicing-in-uae', verify: 'found', verified_at: wk }),
    ];
    mock('Load Backlinks', ledger.map(j => ({ json: j })));
    const plan = await run('BL Plan', store['Load Link Graph'], planOn()); const P = plan[0].json;
    mock('BL Plan', [{ json: { ...P, mode: 'light', on_demand: true } }]);
    const entries = ledger.map(pv => ({ ref_domain: pv.ref_domain, kind: 'web', sources: [], from_url: pv.from_url || '', to_url: '', anchor: pv.anchor || '', rel: '', placement: '', pages: pv.from_url ? [{ url: pv.from_url }] : [], prev: pv, authority: 0, visits: 0, visits_28d: 0, key_events: 0, ai_cited: false }));
    mock('Link Merge', [{ json: { site_id: P.site_id, domain: P.domain, mode: 'light', entries, won_domains: [], mention_pages: [], list_pages: [], cc_gap: [], sources: {} } }]);
    mock('Verify Links', [{ json: { skip: true } }]);
    for (const n of ['BL Requests', 'Run BL Requests', 'Gap Requests', 'Run Gap Requests', 'Authority Requests', 'Run Authority', 'DR Requests', 'Fetch DR', 'Link Analyst Jobs', 'Link Analyst']) mock(n, [{ json: { skip: true } }]);
    const R = (await run('Parse Backlinks', store['Verify Links']))[0].json;
    const SN = 'R3P3-1 Parse Backlinks hands on the pages real, live, verified links land on (landing)'; begin(SN); const check = mkCheck(SN);
    const L = Array.isArray(R.landing) ? R.landing : null;
    console.log('   landing ->', J(L));
    check('landing is a list of { to_url, ref_domain, rel }', !!L && L.every(x => x.to_url && x.ref_domain && 'rel' in x), J(L));
    check('the two real links read on their pages are in it (peppol.org dofollow, bestblog.ae nofollow)', !!L && L.some(x => x.ref_domain === 'peppol.org' && x.rel === 'follow') && L.some(x => x.ref_domain === 'bestblog.ae' && x.rel === 'nofollow'), J(L));
    check('never the farm, the client\'s own site (credit "by Techand Systems"), an unread row or a row with no page address', !!L && !L.some(x => ['farm1.shop', 'zynbox.example', 'unread.example', 'noaddress.example'].includes(x.ref_domain)), J(L));
  });

  // ---------------- R3P3-2: BL Internal Links ----------------
  const DOM = 'linkworks-demo.com', W = 'https://' + DOM, SID = 'site_linkworks-demo-com';
  const FRESH = new Date(Date.now() - 864e5).toISOString();
  const P = (p, title, st) => ({ site_id: SID, url: W + p, title: title || '', h1: '', source: 'sitemap', http_status: st == null ? 200 : st, status_at: FRESH });
  const INV = [P('/', 'Linkworks | AI and software'), P('/services/ai-development', 'AI Development Services | Linkworks'), P('/services/ai-app-development', 'AI App Development | Linkworks'),
    P('/services/machine-learning', 'Machine Learning Consulting - Linkworks'), P('/services/chatbot-development', 'Linkworks Chatbot Development'), P('/services/cloud-migration', 'Cloud Migration Services'),
    P('/pricing', 'Pricing'), P('/services/old-ai-offer', '', 301), P('/contact-us', 'Contact us'), P('/privacy', 'Privacy Policy'), P('/about', 'About Linkworks'),
    P('/blog/ai-chatbot-cost', 'How Much Does an AI Chatbot Cost? | Linkworks'), P('/blog/ai-in-retail', 'AI in Retail: 7 Use Cases'), P('/blog/gone-post', 'Gone post', 404),
    P('/blog/machine-learning-guide', 'Machine Learning Guide for Managers'), P('/careers/ai-engineer', 'AI Engineer')];
  const LAND = [
    { to_url: W + '/blog/ai-chatbot-cost', ref_domain: 'technews.example', rel: 'follow' }, { to_url: 'https://www.' + DOM + '/blog/ai-chatbot-cost/', ref_domain: 'dev.to', rel: 'nofollow' },
    { to_url: W + '/blog/ai-chatbot-cost?utm=x', ref_domain: 'technews.example', rel: 'follow' }, { to_url: W + '/blog/ai-chatbot-cost', ref_domain: 'gulfbiz.example', rel: 'follow' },
    { to_url: W + '/blog/ai-in-retail', ref_domain: 'retailweek.example', rel: 'follow' }, { to_url: W + '/', ref_domain: 'crunchbase.com', rel: 'nofollow' }, { to_url: W + '/', ref_domain: 'technews.example', rel: 'follow' },
    { to_url: W + '/blog/gone-post', ref_domain: 'oldblog.example', rel: 'follow' }, { to_url: 'https://other-site.example/x', ref_domain: 'x.example', rel: 'follow' },
    { to_url: W + '/about', ref_domain: 'partner.example', rel: 'follow' }];
  const PB = (o = {}) => ({ site_id: SID, domain: DOM, canonical_host: DOM, business_name: 'Linkworks', label: 'linkworks', brand_names: [DOM, 'Linkworks'], checked_at: '2026-12-11T06:00:00.000Z',
    assets: [{ url: W + '/services/ai-development', title: 'ai development services', kind: 'hub page' }], landing: LAND, ...o });
  const internal = async (pb, inv) => { reset(); mock('Parse Backlinks', [{ json: pb }]); mock('Load Pages (BL)', (inv || INV).map(json => ({ json }))); return (await run('BL Internal Links', [{ json: {} }])).map(x => x.json); };

  await guard('R3P3-2 internal links', async () => {
    const SN = 'R3P3-2 BL Internal Links: the pages other websites link to, and 3-5 links from each to the pages that sell'; begin(SN); const check = mkCheck(SN);
    const rows = await internal(PB());
    const r = rows[0] || {}; let v = {}; try { v = JSON.parse(r.value || '{}'); } catch (e) {}
    console.log('   pages ->', J(v.pages)); console.log('   top ->', J((v.suggestions || [])[0]));
    check('one seo_cache row per site with exactly key / kind / site_id / value / updated_at (bl_pages:<site_id>)', rows.length === 1 && r.key === 'bl_pages:' + SID && r.kind === 'bl_pages' && r.site_id === SID && Object.keys(r).sort().join(',') === 'key,kind,site_id,updated_at,value', J(Object.keys(r)));
    const pg = (p) => (v.pages || []).find(x => x.path === p);
    check('ranked by distinct linking sites: the chatbot article 3 (one site counted once, www / slash / query the same page), retail 1, about 1', pg('/blog/ai-chatbot-cost') && pg('/blog/ai-chatbot-cost').domains === 3 && (v.pages || [])[0].path === '/blog/ai-chatbot-cost' && pg('/blog/ai-in-retail') && pg('/blog/ai-in-retail').domains === 1, J(v.pages));
    check('the home page, a page that answers 404 and another website\'s address are left out', !pg('/') && !pg('/blog/gone-post') && !(v.pages || []).some(x => /other-site/.test(x.url)), J(v.pages));
    const top = (v.suggestions || [])[0] || {}; const L = top.links || [];
    check('the top page gets 3 to 5 links, with its linking sites and how many are dofollow', top.path === '/blog/ai-chatbot-cost' && L.length >= 3 && L.length <= 5 && top.domains === 3 && top.dofollow === 2 && (top.refs || []).length === 3, J({ path: top.path, n: L.length, d: top.domains, f: top.dofollow }));
    const paths = L.map(l => l.target.replace(/^https?:\/\/[^\/]+/, ''));
    check('every link goes to a page that sells (services / pricing), never the page itself, the home page, contact, an article, a job or a moved page', paths.length && paths.every(p => /^\/(services\/|pricing$)/.test(p)) && !paths.includes('/services/old-ai-offer') && !paths.includes('/blog/ai-chatbot-cost'), J(paths));
    check('the chatbot page links to chatbot development first (its own topic)', paths[0] === '/services/chatbot-development', J(paths));
    check('link text is the target\'s title without the brand (never "Linkworks", never an address)', L.every(l => l.anchor && !/linkworks/i.test(l.anchor) && !/https?:|\//.test(l.anchor)) && L.some(l => l.anchor === 'Chatbot Development') && L.some(l => l.anchor === 'AI Development Services'), J(L.map(l => l.anchor)));
    check('each link has one plain sentence that carries the link text (no em dash, no curly quote, no "...")', L.every(l => l.sentence && l.sentence.includes(l.anchor) && !NO_TELLS.test(l.sentence) && l.sentence.length < 160), J(L.map(l => l.sentence)));
    check('at most 3 pages get suggestions, each with at least one link', (v.suggestions || []).length <= 3 && (v.suggestions || []).every(s => (s.links || []).length >= 1), J((v.suggestions || []).map(s => s.path)));
    const again = await internal(PB()); let v2 = {}; try { v2 = JSON.parse(again[0].value); } catch (e) {}
    check('deterministic: the same inputs give the same pages, links and sentences', J(v2.pages) === J(v.pages) && J(v2.suggestions) === J(v.suggestions), '');
    // a site with no page that sells: ranked pages kept for the publish check, no suggestion
    const none = await internal(PB(), INV.filter(p => !/\/services\/|\/pricing/.test(p.url))); let v3 = {}; try { v3 = JSON.parse(none[0].value); } catch (e) {}
    check('a site with no page that sells: the ranked pages are kept, no card is made', (v3.pages || []).length >= 2 && (v3.suggestions || []).length === 0, J(v3));
    // no real link to an inner page (production today: devaicon.com and techand.ai, every verified link lands on the home page)
    const home = await internal(PB({ landing: LAND.filter(l => /\/$/.test(l.to_url) && l.to_url.startsWith(W)) })); let v4 = {}; try { v4 = JSON.parse(home[0].value); } catch (e) {}
    check('only home-page links: an empty row is still written (clears an old list), nothing suggested', home.length === 1 && (v4.pages || []).length === 0 && (v4.suggestions || []).length === 0 && home[0].key === 'bl_pages:' + SID, J(v4));
  });

  await guard('R3P3-3 snapshot internal', async () => {
    const SN = 'R3P3-3 BL Snapshot Rows: values_json carries `internal` (the top pages and their links) for the app'; begin(SN); const check = mkCheck(SN);
    await internal(PB());
    const S = { site_id: SID, domain: DOM, checked_at: '2026-12-11T06:00:00.000Z', mode: 'light', summary: { rank: 0, backlinks: 0, referring_domains: 0, referring_domains_nofollow: 0, spam_score: 0, broken_backlinks: 0 }, new_links: [], lost: [], important_lost: [], spammy: [],
      competitors: [], timeseries: [], cost_usd: 0, coverage: { union: 4, verified: 4 }, real_domains: 4, link_alerts: [], best_links: 0, at_risk: [], referral: { visits: 0, key_events: 0 }, anchors: {}, pages: [], values: {}, wins: [], rel_changed: [], comp_new: [], lists: [] };
    mock('Parse Backlinks', [{ json: S }]);
    const sn = (await run('BL Snapshot Rows', [{ json: {} }]))[0].json; let vals = {}; try { vals = JSON.parse(sn.values_json); } catch (e) {}
    const I = vals.internal || null;
    check('values_json.internal = { at, pages: [{ url, path, title, domains, dofollow, refs, links: [{ target, target_title, anchor, sentence }] }] }', !!I && I.at && Array.isArray(I.pages) && I.pages.length >= 1 && I.pages[0].path === '/blog/ai-chatbot-cost' && I.pages[0].links.every(l => l.target && l.anchor && l.sentence && 'target_title' in l), J(I).slice(0, 600));
    mock('BL Internal Links', [{ json: { skip: true } }]);
    const sn2 = (await run('BL Snapshot Rows', [{ json: {} }]))[0].json; let vals2 = {}; try { vals2 = JSON.parse(sn2.values_json); } catch (e) {}
    check('no row for the site: internal is null (the app keeps its card from the last reading)', vals2.internal === null, J(vals2.internal));
  });

  // ---------------- R3P3-4: the content engine's same rule (publish check ordering; pin) ----------------
  await guard('R3P3-4 publish check prefers backlinked pages', async () => {
    const SN = 'R3P3-4 pin: "Add a link to the new page from" prefers the pages other websites link to (ordering only; no backlink row = as before)'; begin(SN); const check = mkCheck(SN);
    const PD = 'appworks-demo.com', PW = 'https://' + PD, PSID = 'site_appworks-demo-com';
    const Q = (p, title) => ({ site_id: PSID, url: PW + p, title, h1: '', source: 'sitemap', http_status: 200, status_at: FRESH });
    const inv = [Q('/', 'Appworks'), Q('/services/ai-app-development', 'AI App Development'), Q('/insights/ai-app-cost', 'AI App Cost Explained'), Q('/insights/ai-app-process', 'The AI App Development Process'),
      Q('/insights/ai-app-ideas', 'AI App Ideas for Retail'), Q('/insights/hire-app-developers', 'How to Hire App Developers'), Q('/services/ai-development', 'AI Development Services'),
      Q('/insights/ai-tools', 'AI Tools We Use'), Q('/insights/development-team', 'Building a Development Team'), Q('/services/cloud-migration', 'Cloud Migration'), Q('/about', 'About us'), Q('/contact-us', 'Contact us'), Q('/privacy', 'Privacy Policy')];
    const html = (t) => ({ statusCode: 200, statusMessage: 'OK', headers: { 'content-type': 'text/html; charset=utf-8' }, data: '<!doctype html><html><head><title>' + t + '</title><meta name="description" content="A plain description of this page for the reader, long enough to count as one."><link rel="canonical" href="#"></head><body><main><article><h1>' + t + '</h1><p>' + Array.from({ length: 300 }, () => 'context').join(' ') + '.</p></article></main></body></html>' });
    const kw = 'ai app development', url = PW + '/services/ai-app-development';
    const publish = async (blRows) => { reset();
      await run('Normalize Input', { body: { mode: 'published', domain: PD, keyword: kw, content_request_id: 'r-r3p3', url, callback_url: 'https://hooks.example.com/x', request_id: 'pub-r3p3' } });
      mock('Load Content Log (Published)', [{ json: { domain: PD, keyword: kw, status: 'written', request_id: 'r-r3p3' } }]);
      mock('Load Ladders (Published)', [{ json: {} }]); mock('Load Query History (Published)', [{ json: {} }]);
      mock('Load Pages (Published)', inv.map(json => ({ json })));
      if (blRows) mock('Load BL Pages (Published)', blRows.map(json => ({ json })));
      await run('Updated Address Plan', [{ json: {} }]);
      mock('Fetch Published Page', html(kw));
      return (await run('Publish Check', [{ json: {} }]))[0].json; };
    const lf = (o) => (o.link_from || []).map(x => String(x.page).replace(/^https?:\/\/[^\/]+/, ''));
    const base = await publish(null);
    const empty = await publish([{ key: 'bl_pages:' + PSID, kind: 'bl_pages', site_id: PSID, value: J({ at: FRESH, pages: [], suggestions: [] }) }]);
    console.log('   before ->', lf(base).join(' '));
    check('no backlink reading, or an empty one: the very same list as before (5 related pages, by relevance)', lf(base).length === 5 && J(lf(empty)) === J(lf(base)) && (base.link_from || []).every(x => !('linked_sites' in x)), J({ base: lf(base), empty: lf(empty) }));
    const related = ['/insights/ai-app-cost', '/insights/ai-app-process', '/insights/ai-app-ideas', '/insights/hire-app-developers', '/services/ai-development', '/insights/ai-tools', '/insights/development-team'];
    const outside = related.find(p => !lf(base).includes(p));
    const third = lf(base)[2];
    const bl = [{ key: 'bl_pages:' + PSID, kind: 'bl_pages', site_id: PSID, value: J({ at: FRESH, pages: [{ path: outside, url: PW + outside, domains: 3 }, { path: third, url: PW + third, domains: 1 }, { path: '/services/cloud-migration', url: PW + '/services/cloud-migration', domains: 9 }], suggestions: [] }) },
      { key: 'bl_pages:site_other-com', kind: 'bl_pages', site_id: 'site_other-com', value: J({ pages: [{ path: lf(base)[4], domains: 50 }] }) }];
    const after = await publish(bl);
    console.log('   after  ->', lf(after).join(' '));
    check('with linking sites: the related page with 3 sites first, the one with 1 next, then the rest by relevance (still 5)', !!outside && lf(after)[0] === outside && lf(after)[1] === third && lf(after).length === 5 && J(lf(after).slice(2)) === J(lf(base).filter(p => p !== third).slice(0, 3)), J({ outside, third, after: lf(after), base: lf(base) }));
    check('an unrelated page is never added because it has links (ordering only), another site\'s row is ignored', !lf(after).includes('/services/cloud-migration'), J(lf(after)));
    const top = (after.link_from || [])[0] || {};
    check('the entry says why: linked_sites and a plain reason (no em dash / curly quote)', top.linked_sites === 3 && /Other websites link to this page \(3\)/.test(top.reason || '') && !NO_TELLS.test(top.reason || '') && top.related === true, J(top));
    check('the page text is untouched: the check never rewrites the page (no draft fields changed)', after.published_url === base.published_url && J(after.checks.map(c => c.name)) === J(base.checks.map(c => c.name)), '');
  });

  // ---------------- R3P3-5: wiring and size ----------------
  await guard('R3P3-5 wiring', async () => {
    const SN = 'R3P3-5 wiring: the Backlink Monitor computes, the cache row is upserted by key, main reads it before Publish Check; BLI never in main'; begin(SN); const check = mkCheck(SN);
    const B = wf('SEO_Agent_Backlink_Monitor.json'); const by = Object.fromEntries(B.nodes.map(n => [n.name, n]));
    check('Source Alert Rows -> (alert saved or not) -> Comp Links (B3) -> (rows saved or not) -> Home Requests (BL) ... -> BL Internal Links -> Any BL Pages? -> Save BL Pages (Cache) -> BL Snapshot Rows', next(B, 'Any Source Alerts?', 1).includes('Comp Links') && next(B, 'Save Source Alert').includes('Comp Links') && next(B, 'Any Comp Links?', 1).includes('Home Requests (BL)') && next(B, 'Save Competitor Links').includes('Prune Competitor Links') && next(B, 'Prune Competitor Links').includes('Home Requests (BL)')
      && next(B, 'BL Internal Links').includes('Any BL Pages?') && next(B, 'Any BL Pages?', 0).includes('Save BL Pages (Cache)') && next(B, 'Any BL Pages?', 1).includes('BL Snapshot Rows') && next(B, 'Save BL Pages (Cache)').includes('BL Snapshot Rows'), J({ a: next(B, 'Any Source Alerts?', 1), b: next(B, 'BL Internal Links') }));
    const sv = by['Save BL Pages (Cache)'] || {}; const pr = sv.parameters || {};
    check('Save BL Pages (Cache): upsert into seo_cache by key, never stops the run', pr.operation === 'upsert' && (pr.dataTableId || {}).value === 'seo_cache' && J(pr.filters).includes('"keyName":"key"') && sv.onError === 'continueRegularOutput', J({ op: pr.operation, t: (pr.dataTableId || {}).value, e: sv.onError }));
    const lp = by['Load Pages (BL)'] || {};
    check('Load Pages (BL) reads the page inventory in the load chain; the node inlines LP and BLI once', ((lp.parameters || {}).dataTableId || {}).value === 'seo_pages' && Object.values(B.connections).some(o => ((o.main || [])[0] || []).some(t => t.node === 'Load Pages (BL)'))
      && ((by['BL Internal Links'] || {}).parameters || {}).jsCode.split('const BLI = (() => {').length === 2 && by['BL Internal Links'].parameters.jsCode.split('const LP = (() => {').length === 2, '');
    const M = wf('SEO_Agent_v4.json'); const mby = Object.fromEntries(M.nodes.map(n => [n.name, n]));
    check('main: Load Pages (Published) -> Load BL Pages (Published) -> Updated Address Plan; it reads seo_cache by key bl_pages:site_<domain>', J(next(M, 'Load Pages (Published)')) === J(['Load BL Pages (Published)']) && J(next(M, 'Load BL Pages (Published)')) === J(['Updated Address Plan'])
      && ((mby['Load BL Pages (Published)'] || {}).parameters || {}).dataTableId.value === 'seo_cache' && /bl_pages:site_/.test(J(mby['Load BL Pages (Published)'].parameters.filters)) && mby['Load BL Pages (Published)'].alwaysOutputData === true, '');
    check('the BLI kit never reaches the main workflow', !M.nodes.some(n => ((n.parameters || {}).jsCode || '').includes('const BLI = (() => {')), '');
    const sz = fs.statSync(path.join(WF, 'SEO_Agent_v4.json')).size;
    // LG-FX (launch-gaps review M1, 2026-12-16): the link kit's one link-dump / job-page rule is inlined into the 17 main nodes that carry the kit
    // (R2M-1 requires the same kit everywhere): +40 KB, measured. The ratchet moves by 45 KB for it; the 15,500,000 guard and R2M-1's 150 KB
    // headroom are unchanged.
    console.log('   main workflow bytes ->', sz, '(round-3 base 15,246,560; P3 may add 30 KB; LG-FX link-dump rule 45 KB)');
    check('main grows by at most 30 KB (P3) + 45 KB (LG-FX link-dump rule) over the round-3 base and stays under the 15,500,000 guard', sz <= 15246560 + 30000 + 45000 && sz < 15500000, String(sz));
  });

  // ---------------- R3P3-6: the home page as a source ----------------
  await guard('R3P3-6 home page as a source', async () => {
    const SN = 'R3P3-6 home page as a source: links to the pages that sell its main content does not link to yet; nav links do not count'; begin(SN); const check = mkCheck(SN);
    const HOME_LAND = [...LAND, { to_url: 'https://www.' + DOM + '/', ref_domain: 'gulfbiz.example', rel: 'follow' }, { to_url: W, ref_domain: 'peppol.example', rel: 'follow' }];
    const HOME_HTML = '<!doctype html><html><head><title>Linkworks | AI and software</title></head><body>'
      + '<header class="site-header"><nav class="main-menu"><a href="/services/ai-development">AI Development</a><a href="/services/chatbot-development">Chatbots</a><a href="/services/ai-app-development">AI Apps</a><a href="/contact-us">Contact</a></nav></header>'
      + '<main><section class="hero"><h1>AI and software for growing businesses</h1><p>' + Array.from({ length: 60 }, () => 'We build AI products and software for companies.').join(' ') + '</p>'
      + '<p>See our <a href="/services/machine-learning">machine learning consulting</a> and our <a href="https://www.' + DOM + '/pricing/">pricing</a>.</p></section></main>'
      + '<footer class="site-footer"><a href="/services/cloud-migration">Cloud migration</a><a href="/privacy">Privacy</a></footer></body></html>';
    const run6 = async (fetchHome, landing) => { reset(); mock('Parse Backlinks', [{ json: PB({ landing: landing || HOME_LAND }) }]); mock('Load Pages (BL)', INV.map(json => ({ json })));
      if (fetchHome) { mock('Home Requests (BL)', [{ json: { site_id: SID, url: W + '/' } }]); mock('Fetch Home (BL)', [{ json: fetchHome }]); }
      const rows = (await run('BL Internal Links', [{ json: {} }])).map(x => x.json); let v = {}; try { v = JSON.parse(rows[0].value || '{}'); } catch (e) {} return v; };
    const v = await run6({ statusCode: 200, headers: { 'content-type': 'text/html' }, body: HOME_HTML });
    const home = (v.suggestions || []).find(s => s.path === '/') || {}; const paths = (home.links || []).map(l => l.target.replace(/^https?:\/\/[^\/]+/, ''));
    console.log('   home ->', J({ d: home.domains, paths, anchors: (home.links || []).map(l => l.anchor) }));
    check('a home page with 4 linking sites gives suggestions (3-5 links), counted once per site', home.domains === 4 && paths.length >= 3 && paths.length <= 5, J({ d: home.domains, paths }));
    check('targets its main content already links to are skipped (machine learning in the text, pricing by full address with www and a slash)', !paths.includes('/services/machine-learning') && !paths.includes('/pricing'), J(paths));
    check('a page linked only from the navigation or the footer is still suggested (nav / footer links do not count)', paths.includes('/services/ai-development') && paths.includes('/services/chatbot-development') && paths.includes('/services/cloud-migration'), J(paths));
    check('never the home page itself, the contact page or a page that does not sell; link text without the brand; a template sentence', paths.length && paths.every(p => p !== '/' && /^\/(services\/|pricing$)/.test(p)) && (home.links || []).every(l => !/linkworks/i.test(l.anchor) && l.sentence.includes(l.anchor) && !NO_TELLS.test(l.sentence)), J(home.links));
    check('the home page stays out of the publish check\'s list of pages, the inner pages keep their suggestions', !(v.pages || []).some(p => p.path === '/') && (v.suggestions || []).some(s => s.path === '/blog/ai-chatbot-cost') && (v.suggestions || []).length <= 3, J((v.suggestions || []).map(s => s.path)));
    const un = await run6(null);
    check('home page not read (no fetch): it suggests nothing; the inner pages still do', !(un.suggestions || []).some(s => s.path === '/') && (un.suggestions || []).some(s => s.path === '/blog/ai-chatbot-cost'), J((un.suggestions || []).map(s => s.path)));
    const err = await run6({ statusCode: 503, body: 'down' });
    check('home page answered 503: it suggests nothing', !(err.suggestions || []).some(s => s.path === '/'), J((err.suggestions || []).map(s => s.path)));
    const only = await run6({ statusCode: 200, body: HOME_HTML }, HOME_LAND.filter(l => /^https?:\/\/(www\.)?linkworks-demo\.com\/?$/.test(l.to_url)));
    check('only home-page links (production today): the home page alone gets the card', (only.suggestions || []).length === 1 && only.suggestions[0].path === '/' && only.suggestions[0].domains === 4, J((only.suggestions || []).map(s => [s.path, s.domains])));
    // Home Requests (BL): one GET of the site's own home page, only when real links land on it
    // R3-9 (review of round 3): the top inner source pages are read too (each with its path), so every source page skips its own links
    reset(); mock('Parse Backlinks', [{ json: PB({ landing: HOME_LAND }) }]); mock('Load Pages (BL)', INV.map(json => ({ json })));
    const hr = (await run('Home Requests (BL)', [{ json: {} }])).map(x => x.json); const hHome = hr.filter(r => r.path === '/');
    check('Home Requests (BL): one request for the site\'s own home page on its canonical host (plus its top inner source pages, each with its path)', hHome.length === 1 && hHome[0].site_id === SID && hHome[0].url === W + '/' && hr.every(r => r.site_id === SID && r.path && r.url.startsWith(W + '/')), J(hr));
    reset(); mock('Parse Backlinks', [{ json: PB({ landing: LAND.filter(l => !/\/$/.test(l.to_url)) }) }]); mock('Load Pages (BL)', INV.map(json => ({ json })));
    const hr2 = (await run('Home Requests (BL)', [{ json: {} }])).map(x => x.json);
    check('no real link lands on the home page: no home request (the inner source pages are still read)', !hr2.some(r => r.path === '/') && hr2.some(r => r.path && r.path !== '/'), J(hr2));
    const B = wf('SEO_Agent_Backlink_Monitor.json'); const by = Object.fromEntries(B.nodes.map(n => [n.name, n])); const fh = by['Fetch Home (BL)'] || {};
    check('wiring: Home Requests (BL) -> Any Home (BL)? -> Fetch Home (BL) -> BL Internal Links (the IF\'s false branch skips the fetch); a free GET with the retry rule',
      next(B, 'Home Requests (BL)').includes('Any Home (BL)?') && next(B, 'Any Home (BL)?', 0).includes('Fetch Home (BL)') && next(B, 'Any Home (BL)?', 1).includes('BL Internal Links') && next(B, 'Fetch Home (BL)').includes('BL Internal Links')
      && (fh.parameters || {}).method === 'GET' && !fh.credentials && fh.retryOnFail === true && fh.onError === 'continueRegularOutput', J({ n: next(B, 'Home Requests (BL)'), m: (fh.parameters || {}).method, r: fh.retryOnFail }));
  });
};
