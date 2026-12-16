// B3-1..B3-6 (launch gaps 2026-12-16, package B3, backlinks spec feature 5): competitor link intelligence in the Backlink Monitor.
//   B3-1  the requests: full runs read up to 5 competitors (one link per linking site, the strongest 100, spam under 30), light weeks the first
//         3 competitors' linking sites first seen since the last check (10 each), a free-only check none; the monthly cost ceiling is stated
//   B3-2  Comp Links: each linking site with its method (guest post / resource / directory or list / editorial / forum / other) from the
//         shared classifiers, rel, DataForSEO rank (never DR); junk out (ours, the competitor's own site, spam, scrapers, a farm in our own data);
//         the 2+ competitor mark merges the link gap; links_to_us from our ledger; a failed read is said, not zero
//   B3-3  the weekly alert: only a site new to that competitor since the last check, not linking to us; a known row never alerts twice;
//         "carmatec.com got a new link from X (directory)" with the rel when it is not a followed link; at most 5, the strongest first
//   B3-4  Comp Link Rows: exactly the table's columns (the upsert maps every field); nothing to save -> one skip item
//   B3-5  the report, the snapshot and the callback carry the alerts and the summary; the competitor rows' cost is in the run's DataForSEO figure
//   B3-6  wiring: Ensure + Load, Comp Links -> Comp Link Rows -> Any Comp Links? -> Save Competitor Links (upsert site + competitor + linking site)
//         between the source alert and the home page read; the purge list holds the table
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const pj = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  const B = require('./fixtures_bl410');
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const WF = path.join(__dirname, '..', 'workflows', 'SEO_Agent_Backlink_Monitor.json');
  const FIVE = 'complyance.io, cleartax.com, flick.network, azentio.com, clear.ae';
  const NOW = new Date().toISOString();
  const dfsT = (d) => new Date(d).toISOString().replace('T', ' ').slice(0, 19) + ' +00:00';
  const SINCE = dfsT(Date.now() - 7 * 864e5);
  const ago = (days) => dfsT(Date.now() - days * 864e5);

  const planOn = () => { const src = fs.readFileSync(path.join(CD, 'BL_Plan.js'), 'utf8'); fs.writeFileSync(path.join(CD, 'BL_Plan__b3.js'), src.replace('bing: false', 'bing: true')); return { code: 'BL_Plan__b3' }; };
  const loadBL = (o = {}) => { mock('Load Sites', B.sites()); mock('Load Ladders', B.ladders()); mock('Load Monitors', B.monitors({ link_builder: true, ...(o.mon || {}) }));
    mock('Load Profiles', B.profiles()); mock('Load Backlink Snapshots', [{ json: {} }]); mock('Load Link Prospects', [{ json: {} }]); mock('Load Content Log', [{ json: {} }]); mock('Load Case Studies', [{ json: {} }]);
    mock('Load Backlinks', items(o.ledger || [])); mock('Load Link Imports', [{ json: {} }]); mock('Load Link Graph', [{ json: {} }]); };
  const blPlan = async (o = {}) => { reset(); loadBL(o); return (await run('BL Plan', store['Load Link Graph'], planOn()))[0].json; };

  // a DataForSEO backlinks item, in the shape the API answers (read on the sandbox 2026-12-16)
  const it = (domain, url, x = {}) => ({ type: 'backlink', domain_from: domain, url_from: url, url_from_https: true, domain_to: x.to || 'complyance.io', url_to: x.url_to || 'https://complyance.io/uae-e-invoicing', tld_from: domain.split('.').pop(),
    is_new: false, is_lost: false, backlink_spam_score: 0, rank: 40, page_from_rank: 80, domain_from_rank: 200, domain_from_platform_type: ['organization'], domain_from_is_ip: false, domain_from_country: null,
    page_from_external_links: 4, page_from_internal_links: 30, page_from_language: 'en', page_from_title: 'Page', page_from_status_code: 200, first_seen: ago(200), prev_seen: ago(30), last_seen: ago(3),
    item_type: 'anchor', attributes: [], dofollow: true, original: false, anchor: 'Complyance', text_pre: null, text_post: null, semantic_location: 'section', links_count: 1, group_count: 1, is_broken: false, ...x });
  const ans = (list, cost = 0.0276) => ({ tasks: [{ status_code: 20000, status_message: 'Ok.', cost, result: [{ target: 'x', mode: 'one_per_domain', total_count: list.length, items_count: list.length, items: list }] }] });
  const fail = { tasks: [{ status_code: 40000, status_message: 'Internal error.', cost: 0, result: null }] };

  // ================= B3-1 =================
  await guard('B3-1 requests', async () => {
    reset(); const SN = 'B3-1 the requests: up to 5 competitors on the full run, the first 3 watched on light weeks, none on a free check; the cost ceiling'; begin(SN); const check = mkCheck(SN);
    const P = await blPlan({ mon: { competitors: FIVE } });
    check('plan: the five tracked competitors', (P.gap_competitors || []).length === 5, J(P.gap_competitors));
    const full = { ...P, mode: 'full', free_only: false }, light = { ...P, mode: 'light', free_only: false };
    reset(); loadBL({ mon: { competitors: FIVE } }); mock('BL Plan', [{ json: full }]);
    const RF = (await run('BL Requests', [{ json: {} }])).map(r => r.json); const cl = RF.filter(r => r.kind === 'comp_links');
    check('full run: one comp_links request per competitor, all 5', cl.length === 5 && J(cl.map(r => r.competitor).sort()) === J(P.gap_competitors.slice().sort()), J(cl.map(r => r.competitor)));
    const b = (cl[0] || {}).body[0] || {};
    check('full run body: backlinks/backlinks/live, one link per linking site, live, subdomains, strongest first, 100 rows, spam under 30', /backlinks\/backlinks\/live$/.test(cl[0].endpoint) && b.target === cl[0].competitor && b.mode === 'one_per_domain' && b.backlinks_status_type === 'live' && b.include_subdomains === true && J(b.order_by) === J(['domain_from_rank,desc']) && b.limit === 100 && J(b.filters) === J([['backlink_spam_score', '<', 30]]), J(b));
    const fw = RF.filter(r => r.kind === 'comp_watch');
    check('full run (launch-gaps review M2): the weekly watch is sent too, the first 3 competitors since the last check (the monthly list is the strongest 100 of all time, not the newest)', fw.length === 3 && J(fw.map(r => r.competitor)) === J(P.gap_competitors.slice(0, 3)) && J(fw[0].body[0].filters) === J([['first_seen', '>', full.since], 'and', ['backlink_spam_score', '<', 30]]), J(RF.map(r => [r.kind, r.competitor])));
    check('full run: the existing requests are still there (summary, comp_new, refdomains)', ['summary', 'refdomains', 'comp_new'].every(k => RF.some(r => r.kind === k)), J([...new Set(RF.map(r => r.kind))]));
    reset(); loadBL({ mon: { competitors: FIVE } }); mock('BL Plan', [{ json: light }]);
    const RL = (await run('BL Requests', [{ json: {} }])).map(r => r.json); const cw = RL.filter(r => r.kind === 'comp_watch');
    const w = (cw[0] || { body: [{}] }).body[0];
    check('light week: the first 3 competitors watched, no monthly list', cw.length === 3 && J(cw.map(r => r.competitor)) === J(P.gap_competitors.slice(0, 3)) && !RL.some(r => r.kind === 'comp_links'), J(RL.map(r => [r.kind, r.competitor])));
    check('light week body: linking sites first seen since the last check, spam under 30, 10 rows, strongest first', w.mode === 'one_per_domain' && J(w.filters) === J([['first_seen', '>', light.since], 'and', ['backlink_spam_score', '<', 30]]) && w.limit === 10 && J(w.order_by) === J(['domain_from_rank,desc']), J(w));
    reset(); loadBL({ mon: { competitors: FIVE } }); mock('BL Plan', [{ json: { ...full, free_only: true } }]);
    const RX = (await run('BL Requests', [{ json: {} }])).map(r => r.json);
    check('a free-sources-only check asks DataForSEO nothing', RX.length === 1 && RX[0].skip === true, J(RX));
    reset(); loadBL({ mon: { competitors: '' } }); const P0 = await blPlan({ mon: { competitors: '' } });
    reset(); loadBL({ mon: { competitors: '' } }); mock('BL Plan', [{ json: { ...P0, mode: 'full', gap_competitors: [], competitors: [] } }]);
    const R0 = (await run('BL Requests', [{ json: {} }])).map(r => r.json);
    check('no competitors on file: no competitor request', !R0.some(r => r.kind === 'comp_links' || r.kind === 'comp_watch'), J(R0.map(r => r.kind)));
    // the money, stated from the kit (BL Requests carries it inlined)
    const src = fs.readFileSync(path.join(CD, 'Comp_Links.js'), 'utf8');
    const CPL = new Function('LK', 'OK', src.slice(src.indexOf('const CPL = (() => {'), src.indexOf('const plans = ')) + '\nreturn CPL;')({}, {});
    const c5 = CPL.monthCost(5), c3 = CPL.monthCost(3), c8 = CPL.monthCost(8);
    console.log('   B3-1 cost ceilings ->', J({ five: c5, three: c3 }));
    check('cost ceiling with 5 competitors: full $0.2111 (the monthly lists + the week\'s watch, M2), a light week $0.0731, a month about $0.45 (every row limit filled)', c5.full === 0.2111 && c5.light_week === 0.0731 && Math.abs(c5.month - 0.4545) < 0.0002, J(c5));
    check('more than 5 competitors cost no more (capped)', J(c8) === J(c5) && c3.full < c5.full && c3.light_week === c5.light_week, J([c3, c8]));
  });

  // ---- Comp Links with a realistic fixture: techand.ai, three competitors ----
  const COMPS = ['complyance.io', 'cleartax.com', 'flick.network'];
  const compLinks = async (o = {}) => {
    const P = { site_id: B.SITE, domain: B.DOMAIN, mode: o.mode || 'full', since: SINCE, checked_at: NOW, free_only: false, gap_competitors: COMPS, competitors: COMPS.slice(0, 3) };
    mock('BL Plan', [{ json: P }]);
    const reqs = (o.reads || []).map(([kind, c]) => ({ site_id: B.SITE, domain: B.DOMAIN, kind, competitor: c, endpoint: 'https://api.dataforseo.com/v3/backlinks/backlinks/live', body: [{}] }));
    mock('BL Requests', items([{ site_id: B.SITE, domain: B.DOMAIN, kind: 'summary', endpoint: 'x', body: [{}] }, ...reqs]));
    mock('Run BL Requests Answers', [{ json: ans([]) }, ...(o.answers || []).map(a => ({ json: a }))]);
    mock('Parse Backlinks', [{ json: { site_id: B.SITE, domain: B.DOMAIN, refdomains: o.refdomains || ['peppol.org'], gap: o.gap || [] } }]);
    mock('Load Competitor Links', items(o.stored || []));
    mock('Load Backlinks', items(o.ledger || []));
    return (await run('Comp Links', [{ json: {} }]))[0].json;
  };
  const complyanceList = [
    it('www.clutch.co', 'https://clutch.co/profile/complyance', { domain_from_rank: 520, page_from_title: 'Complyance Reviews 2026 | Clutch.co', first_seen: ago(3) }),   // new this week: directory profile page
    it('erpinsights.ae', 'https://erpinsights.ae/guides/uae-e-invoicing-resources', { domain_from_rank: 310, page_from_title: 'UAE e-invoicing resources: useful links', page_from_external_links: 14, first_seen: ago(90) }),
    it('cfoweekly.ae', 'https://cfoweekly.ae/guest-post/how-e-invoicing-changes-closing', { domain_from_rank: 260, page_from_title: 'How e-invoicing changes the month-end close', first_seen: ago(2), dofollow: false, attributes: ['nofollow'] }),   // new: guest post, nofollow
    it('www.reddit.com', 'https://www.reddit.com/r/dubai/comments/abc123/einvoicing_provider/', { domain_from_rank: 900, domain_from_platform_type: ['message-boards'], page_from_title: 'E-invoicing provider in UAE?', attributes: ['ugc'], first_seen: ago(150) }),
    it('gulfnews.example', 'https://gulfnews.example/business/2026/11/uae-firms-race-to-meet-e-invoicing-deadline', { domain_from_rank: 640, domain_from_platform_type: ['news'], page_from_title: 'UAE firms race to meet e-invoicing deadline', semantic_location: 'article', first_seen: ago(60) }),
    it('peppol.org', 'https://peppol.org/members/full-members-list/', { domain_from_rank: 598, page_from_title: 'OpenPeppol members', first_seen: ago(1) }),   // new but already links to us: no alert
    it('techand.ai', 'https://techand.ai/insights/peppol', { domain_from_rank: 100 }),   // our own site
    it('blog.complyance.io', 'https://blog.complyance.io/x', { domain_from_rank: 300 }),   // the competitor's own
    it('spammy-links.xyz', 'https://spammy-links.xyz/all/1.html', { domain_from_rank: 150, backlink_spam_score: 62 }),
    it('websiteoutlook.com', 'https://www.websiteoutlook.com/complyance.io', { domain_from_rank: 400 }),
    it('linkfarm-hub.xyz', 'https://linkfarm-hub.xyz/all/2.html', { domain_from_rank: 220 }),   // a farm in our own link data
    it('smallblog.net', 'https://smallblog.net/notes/2026/peppol', { domain_from_rank: 40, domain_from_platform_type: [], page_from_title: 'Notes', semantic_location: 'footer', first_seen: ago(400) }),
  ];
  const cleartaxList = [
    it('erpinsights.ae', 'https://erpinsights.ae/vendors/cleartax-review', { to: 'cleartax.com', domain_from_rank: 310, page_from_title: 'ClearTax review', first_seen: ago(80) }),
    it('topsoftwarecompanies.co', 'https://topsoftwarecompanies.co/uae/e-invoicing', { to: 'cleartax.com', domain_from_rank: 280, page_from_title: 'Top 10 E-invoicing Companies in UAE', first_seen: ago(4) }),   // new, list
  ];
  const ledger = [{ site_id: B.SITE, domain: B.DOMAIN, ref_domain: 'peppol.org', status: 'live', link_type: 'listing', from_url: 'https://peppol.org/members/', anchor: 'Techand' },
    ...['linkfarm-hub.xyz'].map(d => ({ site_id: B.SITE, domain: B.DOMAIN, ref_domain: d, status: 'live', link_type: 'spam', from_url: 'https://' + d + '/all/1.html', anchor: 'buy cheap backlinks' }))];

  // ================= B3-2 =================
  await guard('B3-2 Comp Links rows', async () => {
    reset(); const SN = 'B3-2 Comp Links: each linking site with its method, rel and DataForSEO rank; junk out; 2+ competitors with the gap merged; a failed read said'; begin(SN); const check = mkCheck(SN);
    const R = await compLinks({ reads: [['comp_links', 'complyance.io'], ['comp_links', 'cleartax.com'], ['comp_links', 'flick.network']], answers: [ans(complyanceList), ans(cleartaxList), fail], ledger,
      gap: [{ domain: 'financehub-b.ae', links_to: ['complyance.io', 'flick.network'] }, { domain: 'gulfnews.example', links_to: ['complyance.io', 'cleartax.com'] }] });
    const row = (c, d) => (R.rows || []).find(r => r.competitor === c && r.ref_domain === d) || {};
    console.log('   B3-2 rows ->', J((R.rows || []).map(r => [r.competitor, r.ref_domain, r.method, r.rel, r.shared_n, r.links_to_us])));
    console.log('   B3-2 summary ->', J(R.summary));
    const kept = (R.rows || []).filter(r => r.competitor === 'complyance.io').map(r => r.ref_domain).sort();
    check('junk out: our own site, the competitor\'s own blog, a spam score of 62, an automatic report page and a farm from our own link data', J(kept) === J(['cfoweekly.ae', 'clutch.co', 'erpinsights.ae', 'gulfnews.example', 'peppol.org', 'reddit.com', 'smallblog.net']), J(kept));
    check('methods: a Clutch profile is a directory, a resource list a resource page, a guest-post URL a guest post, Reddit a forum, a news article editorial, an unknown footer link other',
      row('complyance.io', 'clutch.co').method === 'directory' && row('complyance.io', 'erpinsights.ae').method === 'resource' && row('complyance.io', 'cfoweekly.ae').method === 'guest_post'
      && row('complyance.io', 'reddit.com').method === 'forum' && row('complyance.io', 'gulfnews.example').method === 'editorial' && row('complyance.io', 'smallblog.net').method === 'other', J((R.rows || []).map(r => [r.ref_domain, r.method, r.method_why])));
    check('a "Top 10 companies" page is a directory or list', row('cleartax.com', 'topsoftwarecompanies.co').method === 'directory', J(row('cleartax.com', 'topsoftwarecompanies.co')));
    check('every row says why it got its method', (R.rows || []).every(r => r.method_why && r.method_why.length > 5), J((R.rows || []).map(r => r.method_why)));
    check('rel: followed, nofollow, ugc read from the link', row('complyance.io', 'clutch.co').rel === 'follow' && row('complyance.io', 'clutch.co').dofollow === true && row('complyance.io', 'cfoweekly.ae').rel === 'nofollow' && row('complyance.io', 'cfoweekly.ae').dofollow === false && row('complyance.io', 'reddit.com').rel === 'ugc', J([row('complyance.io', 'cfoweekly.ae'), row('complyance.io', 'reddit.com')]));
    check('the row carries source, target, anchor, DataForSEO rank, spam score and first seen; no DR field', row('complyance.io', 'clutch.co').source_url === 'https://clutch.co/profile/complyance' && row('complyance.io', 'clutch.co').target_url === 'https://complyance.io/uae-e-invoicing'
      && row('complyance.io', 'clutch.co').anchor === 'Complyance' && row('complyance.io', 'clutch.co').rank === 520 && row('complyance.io', 'clutch.co').spam_score === 0 && /^\d{4}-\d{2}-\d{2}$/.test(row('complyance.io', 'clutch.co').first_seen) && !(R.rows || []).some(r => 'dr' in r), J(row('complyance.io', 'clutch.co')));
    check('2+ competitors: erpinsights.ae (read under two) and gulfnews.example (the link gap adds cleartax.com) count 2', row('complyance.io', 'erpinsights.ae').shared_n === 2 && row('cleartax.com', 'erpinsights.ae').shared_n === 2 && row('complyance.io', 'gulfnews.example').shared_n === 2 && row('complyance.io', 'gulfnews.example').competitors === 'cleartax.com, complyance.io' && row('complyance.io', 'clutch.co').shared_n === 1, J([row('complyance.io', 'erpinsights.ae'), row('complyance.io', 'gulfnews.example')]));
    check('links_to_us from our own link data (peppol.org links to us, the farm never counts)', row('complyance.io', 'peppol.org').links_to_us === true && row('complyance.io', 'clutch.co').links_to_us === false, J(row('complyance.io', 'peppol.org')));
    const rd = (c) => (R.summary.read || []).find(x => x.competitor === c) || {};
    check('a competitor whose read failed is said (not ok, its error), never a zero picture', rd('flick.network').ok === false && /Internal error/.test(rd('flick.network').error) && rd('complyance.io').ok === true && rd('complyance.io').rows === 7, J(R.summary.read));
    check('summary: linking sites, not linking to us, linking to 2+ competitors and not to us, by method, the source named (DataForSEO, not Ahrefs)', R.summary.sites === 8 && R.summary.not_us === 7 && R.summary.shared === 2 && R.summary.by_method.directory === 3 && /DataForSEO/.test(R.summary.source) && /not Ahrefs/.test(R.summary.source)
      && (R.summary.top_shared || []).map(x => x.ref_domain).sort().join() === 'erpinsights.ae,gulfnews.example', J(R.summary));
    check('junk is counted by reason, not hidden', Object.values(R.summary.dropped || {}).reduce((a, b) => a + b, 0) === 5, J(R.summary.dropped));
    check('every row is stamped read now, seen now (first sighting), monthly', (R.rows || []).every(r => r.read_at === NOW && r.seen_at === NOW && r.source === 'monthly'), J((R.rows || []).map(r => [r.read_at, r.seen_at, r.source])));
  });

  // ================= B3-3 =================
  await guard('B3-3 weekly alert', async () => {
    reset(); const SN = 'B3-3 the weekly alert: a site new to a competitor since the last check and not linking to us; never twice; the rel said; capped'; begin(SN); const check = mkCheck(SN);
    const stored = [{ site_id: B.SITE, domain: B.DOMAIN, competitor: 'complyance.io', ref_domain: 'erpinsights.ae', source: 'monthly', seen_at: dfsT(Date.now() - 20 * 864e5).replace(' +00:00', 'Z').replace(' ', 'T'), read_at: new Date(Date.now() - 20 * 864e5).toISOString(), new_at: '', method: 'resource', rank: 310 },
      { site_id: B.SITE, domain: B.DOMAIN, competitor: 'complyance.io', ref_domain: 'clutch.co', source: 'monthly', seen_at: new Date(Date.now() - 20 * 864e5).toISOString(), read_at: new Date(Date.now() - 20 * 864e5).toISOString(), new_at: new Date(Date.now() - 20 * 864e5).toISOString(), method: 'directory', rank: 520 }];
    const watch = [it('www.clutch.co', 'https://clutch.co/profile/complyance', { domain_from_rank: 520, page_from_title: 'Complyance Reviews 2026 | Clutch.co', first_seen: ago(3) }),   // known (stored): no second alert
      it('cfoweekly.ae', 'https://cfoweekly.ae/guest-post/how-e-invoicing-changes-closing', { domain_from_rank: 260, first_seen: ago(2), dofollow: false, attributes: ['nofollow'] }),
      it('appdevelopmentcompanies.co', 'https://appdevelopmentcompanies.co/uae/e-invoicing-software', { domain_from_rank: 330, page_from_title: 'Best E-invoicing Software Companies in UAE', first_seen: ago(1) }),
      it('peppol.org', 'https://peppol.org/members/full-members-list/', { domain_from_rank: 598, first_seen: ago(1) }),
      it('oldfriend.ae', 'https://oldfriend.ae/links', { domain_from_rank: 700, page_from_title: 'Links', first_seen: ago(300) })];   // DataForSEO ignored the filter: old, not new
    const R = await compLinks({ mode: 'light', reads: [['comp_watch', 'complyance.io']], answers: [ans(watch, 0.0244)], ledger, stored });
    console.log('   B3-3 alerts ->', J(R.alerts));
    const t = (R.alerts || []).map(a => a.text);
    check('two alerts: the list site and the guest post, strongest first', t.length === 2 && t[0] === 'complyance.io got a new link from appdevelopmentcompanies.co (directory or list)' && t[1] === 'complyance.io got a new link from cfoweekly.ae (guest post, nofollow)', J(t));
    check('no alert for a site known from the monthly list, a site that already links to us, or an old link DataForSEO sent anyway', !t.some(x => /clutch\.co|peppol\.org|oldfriend\.ae/.test(x)), J(t));
    const row = (d) => (R.rows || []).find(r => r.ref_domain === d) || {};
    check('a known row keeps its first sighting, its source and its first "new" date; a new one is stamped new now, weekly', row('clutch.co').seen_at === stored[1].seen_at && row('clutch.co').source === 'monthly' && row('clutch.co').new_at === stored[1].new_at && row('appdevelopmentcompanies.co').new_at === NOW && row('appdevelopmentcompanies.co').source === 'weekly' && row('oldfriend.ae').new_at === '', J([row('clutch.co'), row('appdevelopmentcompanies.co')]));
    check('each alert carries the site, its page, the method and DataForSEO rank', (R.alerts || []).every(a => a.ref_domain && a.source_url && a.method && a.method_label && Number.isFinite(a.rank) && a.competitor === 'complyance.io'), J(R.alerts));
    check('the summary counts the new sites', R.summary.new_count === 2, J(R.summary.new_count));
    // the run after: the same answer raises nothing (the rows are stored now)
    const R2 = await compLinks({ mode: 'light', reads: [['comp_watch', 'complyance.io']], answers: [ans(watch, 0.0244)], ledger, stored: [...stored, ...R.rows.map(r => ({ ...r, read_at: new Date(Date.now() - 6 * 864e5).toISOString() }))] });
    check('the next run does not alert the same sites again', (R2.alerts || []).length === 0, J(R2.alerts));
    // a busy week: at most 5, the strongest first
    const many = Array.from({ length: 9 }, (_, i) => it('news' + i + '-site.ae', 'https://news' + i + '-site.ae/a/' + i, { domain_from_rank: 100 + i * 10, first_seen: ago(1), domain_from_platform_type: ['news'] }));
    const R3 = await compLinks({ mode: 'light', reads: [['comp_watch', 'cleartax.com']], answers: [ans(many, 0.0244)], ledger });
    check('at most 5 alert lines a week, the strongest first, the total still counted', (R3.alerts || []).length === 5 && R3.alerts[0].ref_domain === 'news8-site.ae' && R3.summary.new_count === 9, J([(R3.alerts || []).map(a => a.ref_domain), R3.summary.new_count]));
  });

  // ================= B3-4 =================
  await guard('B3-4 rows', async () => {
    reset(); const SN = 'B3-4 Comp Link Rows: exactly the table\'s columns, one item per row; nothing to save -> skip'; begin(SN); const check = mkCheck(SN);
    const wf = JSON.parse(fs.readFileSync(WF, 'utf8')); const W = Array.isArray(wf) ? wf[0] : wf; const node = (n) => W.nodes.find(x => x.name === n);
    const ensure = node('Ensure Competitor Links Table'); const cols = J(ensure ? ensure.parameters : {}).match(/"name":"([a-z_]+)"/g) || [];
    const colNames = cols.map(c => c.slice(8, -1)).filter(c => c !== 'seo_competitor_links');
    await compLinks({ reads: [['comp_links', 'complyance.io']], answers: [ans(complyanceList)], ledger });
    const rows = (await run('Comp Link Rows', [{ json: {} }])).map(r => r.json);
    const src = fs.readFileSync(path.join(CD, 'Comp_Link_Rows.js'), 'utf8'); const COLS = JSON.parse((src.match(/const COLS = (\[[^\]]*\]);/) || [])[1] || '[]');
    check('the node writes the table\'s 23 columns, no more', COLS.length === 23 && rows.length === 7 && rows.every(r => J(Object.keys(r).sort()) === J(COLS.slice().sort())), J([COLS.length, rows.length, Object.keys(rows[0] || {})]));
    check('the Ensure node creates the same columns', COLS.every(c => colNames.includes(c)), J([COLS, colNames]));
    mock('Comp Links', [{ json: { site_id: B.SITE, domain: B.DOMAIN, rows: [], alerts: [], summary: {} } }]);
    const none = (await run('Comp Link Rows', [{ json: {} }])).map(r => r.json);
    check('nothing to save: one skip item', none.length === 1 && none[0].skip === true, J(none));
  });

  // ================= B3-5 =================
  await guard('B3-5 report, snapshot, callback, cost', async () => {
    reset(); const SN = 'B3-5 the report, the snapshot and the callback carry the alerts and the picture; the competitor reads are in the run\'s DataForSEO figure'; begin(SN); const check = mkCheck(SN);
    // the run's money: Parse Backlinks counts every BL request, the competitor reads included
    const P = await blPlan({ mon: { competitors: FIVE } });
    reset(); loadBL({ mon: { competitors: FIVE } });
    const PP = { ...P, mode: 'light', on_demand: true };
    mock('BL Plan', [{ json: PP }]);
    mock('Link Merge', [{ json: { site_id: P.site_id, domain: P.domain, mode: 'light', entries: [], won_domains: [], mention_pages: [], list_pages: [], cc_gap: [], sources: {} } }]);
    mock('Source Requests', [{ json: { skip: true } }]); mock('Verify Links', [{ json: { skip: true } }]);
    for (const n of ['Authority Requests', 'Run Authority Answers', 'DR Requests', 'Fetch DR', 'Link Analyst Jobs', 'Link Analyst']) mock(n, [{ json: { skip: true } }]);
    for (const n of ['Gap Requests', 'Gap Page Requests']) mock(n, [{ json: { skip: true } }]); mock('Run Gap Requests Answers', [{ json: {} }]); mock('Run Gap Pages Answers', [{ json: {} }]);
    mock('BL Requests', items([{ site_id: P.site_id, domain: P.domain, kind: 'summary', endpoint: 'x', body: [{}] }, { site_id: P.site_id, domain: P.domain, kind: 'comp_watch', competitor: 'complyance.io', endpoint: 'x', body: [{}] }]));
    mock('Run BL Requests Answers', [{ json: { tasks: [{ status_code: 20000, cost: 0.0242, result: [{ rank: 10, backlinks: 5, referring_domains: 3 }] }] } }, { json: ans([], 0.0244) }]);
    const PB = (await run('Parse Backlinks', [{ json: {} }]))[0].json;
    check('the competitor read is in the run\'s DataForSEO figure (settled in the run ledger)', Math.abs(PB.cost_usd - (0.0242 + 0.0244)) < 1e-6, PB.cost_usd);
    // the snapshot, the report and the callback
    const S = await compLinks({ mode: 'light', reads: [['comp_watch', 'complyance.io']], answers: [ans([it('appdevelopmentcompanies.co', 'https://appdevelopmentcompanies.co/uae/e-invoicing-software', { domain_from_rank: 330, page_from_title: 'Best E-invoicing Software Companies in UAE', first_seen: ago(1) })], 0.0244)], ledger });
    mock('Comp Links', [{ json: S }]);
    const site = { ...PB, deliver: true, mode: 'full' };
    mock('Parse Backlinks', [{ json: site }]); mock('BL Internal Links', [{ json: { skip: true } }]);
    const snap = (await run('BL Snapshot Rows', [{ json: {} }]))[0].json; const vj = pj(snap.values_json, {});
    check('the snapshot keeps the week\'s alerts and the summary (the app reads them every week, quiet weeks too)', vj.comp_links && (vj.comp_links.alerts || []).length === 1 && /appdevelopmentcompanies\.co \(directory or list\)/.test(vj.comp_links.alerts[0].text) && vj.comp_links.summary && vj.comp_links.summary.sites === 1, J(vj.comp_links));
    mock('Prospect Rows', [{ json: { skip: true } }]); mock('Load Link Prospects', [{ json: {} }]);
    const REP = (await run('BL Report', [{ json: {} }]))[0].json;
    check('the report says "Your competitors got new links" with the line', /Your competitors got new links/.test(REP.html) && /complyance\.io got a new link from appdevelopmentcompanies\.co \(directory or list\)/.test(REP.html), REP.html.slice(0, 400));
    check('the full report shows the competitors\' link picture with DataForSEO rank, never DR', /Competitors&#39;|Competitors'/.test(REP.html) && /DataForSEO\\?'s link index/.test(REP.html) && !/Competitors'[^<]*DR /.test(REP.html), (REP.html.match(/Competitors'[\s\S]{0,400}/) || [''])[0]);
    check('the callback carries the alerts and the summary', REP.competitor_links && (REP.competitor_links.alerts || []).length === 1 && REP.competitor_links.summary && REP.competitor_links.summary.sites === 1, J(REP.competitor_links));
    // nothing read (no competitors): the snapshot says nothing rather than an empty picture
    mock('Comp Links', [{ json: { site_id: B.SITE, domain: B.DOMAIN, asked: 0, rows: [], alerts: [], summary: {} } }]);
    const snap2 = pj((await run('BL Snapshot Rows', [{ json: {} }]))[0].json.values_json, {});
    check('a run that read no competitor stores no competitor picture (null, never zeros)', snap2.comp_links === null, J(snap2.comp_links));
  });

  // ================= B3-6 =================
  await guard('B3-6 wiring', async () => {
    reset(); const SN = 'B3-6 wiring: Ensure + Load, Comp Links -> rows -> save (upsert site + competitor + linking site) on the main path; the purge list'; begin(SN); const check = mkCheck(SN);
    const wf = JSON.parse(fs.readFileSync(WF, 'utf8')); const W = Array.isArray(wf) ? wf[0] : wf; const C = W.connections; const node = (n) => W.nodes.find(x => x.name === n);
    const to = (n, i = 0) => ((((C[n] || {}).main || [])[i]) || []).map(t => t.node);
    check('Ensure Competitor Links Table and Load Competitor Links exist', !!node('Ensure Competitor Links Table') && !!node('Load Competitor Links') && /seo_competitor_links/.test(J(node('Load Competitor Links').parameters)), J([!!node('Ensure Competitor Links Table'), !!node('Load Competitor Links')]));
    check('chain: the source alert -> Comp Links -> Comp Link Rows -> Any Comp Links? -> Save Competitor Links -> Home Requests (BL), the skip branch straight on', to('Save Source Alert').includes('Comp Links') && to('Any Source Alerts?', 1).includes('Comp Links') && to('Comp Links').includes('Comp Link Rows') && to('Comp Link Rows').includes('Any Comp Links?') && to('Any Comp Links?', 0).includes('Save Competitor Links') && to('Any Comp Links?', 1).includes('Home Requests (BL)') && to('Save Competitor Links').includes('Prune Competitor Links') && to('Prune Competitor Links').includes('Home Requests (BL)'), J([to('Save Source Alert'), to('Comp Links'), to('Any Comp Links?', 0), to('Any Comp Links?', 1)]));
    const sv = node('Save Competitor Links'); const sp = J(sv ? sv.parameters : {});
    check('Save Competitor Links upserts by site, competitor and linking site, and never fails the run', /seo_competitor_links/.test(sp) && /upsert/.test(sp) && ['site_id', 'competitor', 'ref_domain'].every(k => sp.includes('"' + k + '"')) && sv.onError === 'continueRegularOutput', sp.slice(0, 600));
    const cl = node('Comp Links'); const code = String((cl || {}).parameters.jsCode || '');
    check('Comp Links reads the gated answers (Run BL Requests Answers) and runs the footprint gate on our ledger', /\$\(n\)/.test(code) && code.includes("'Run BL Requests Answers'") && /LK\.footprints\(/.test(code), code.slice(0, 200));
    check('no Ahrefs DR is read for competitor links (the free DR licence covers the site\'s own links only)', !/DR Requests|Fetch DR|drOf/.test(code), 'Comp Links reads DR');
    const purge = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'shared', 'src', 'engine-purge.generated.ts'), 'utf8');
    check('the table is purged with the website (app list generated from ladder_common.SITE_PURGE)', /seo_competitor_links/.test(purge), 'not in engine-purge.generated.ts');
  });

  // ================= B3-7 (launch-gaps review M1 / M2, live data 2026-12-16) =================
  await guard('B3-7 link dumps on live data', async () => {
    reset(); const SN = 'B3-7 (review M1, M2): the link kit\'s one link-dump rule on the live DataForSEO answers (complyance.io monthly, cleartax.com watch); real sites kept; a full run reads the week once'; begin(SN); const check = mkCheck(SN);
    const zlib = require('zlib');
    const L = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_b3_live.json.gz'))).toString('utf8'));
    const R = await compLinks({ reads: [['comp_links', 'complyance.io'], ['comp_watch', 'cleartax.com']], answers: [ans(L.full_complyance.items), ans(L.watch_cleartax.items)], ledger });
    const kept = new Set((R.rows || []).map(r => r.ref_domain));
    console.log('   B3-7 kept ->', J([...kept].sort())); console.log('   B3-7 dropped ->', J(R.summary.dropped));
    const planted = ['nocturnevents.fr', 'gagan.tokyo', 'aadhienterprises.co.in', 'placetopeer.com', 'focomusica.com', 'seek-space.com', 'nctaskills.com', 'centredge.com', 'elissabaker.com', 'concept.com.mk', 'cueee.jp', 'acelb.co', 'ssashram.org', 'espaciodeenergia.cl', 'drghannad.ir', 'caaguazu.com.py', 'teafellows.de'];
    check('the hacked sites with the planted "telegram-seo-linkk-mass-backlinking-black-seo" page are all out (spam 0 to 25 passed the cap)', planted.every(d => !kept.has(d)), J(planted.filter(d => kept.has(d))));
    check('a link seller, a search page, an AI search page and a spam page on a hacked test host are out', ['algolinkers.com', 'bing.com', 'glarity.app', 'bart.gov'].every(d => !kept.has(d)), J(['algolinkers.com', 'bing.com', 'glarity.app', 'bart.gov'].filter(d => kept.has(d))));
    const jobs = ['bossjob.my', 'jobspipe.dev', 'prupro.com', 'weekday.works', 'fintechjobsuae.com', 'jobassist.com', 'remoteok.com'];
    check('job boards and job pages are set aside as job listings, not as spam', jobs.every(d => !kept.has(d)) && (R.summary.dropped['a job listing (not a site to pitch)'] || 0) >= jobs.length, J([jobs.filter(d => kept.has(d)), R.summary.dropped]));
    check('the planted pages are counted as planted by a link spammer, by reason', (R.summary.dropped['a page planted by a link spammer or selling links'] || 0) >= planted.length, J(R.summary.dropped));
    const real = ['mof.gov.ae', 'peppolstatus.com', 'nazm.ae', 'compareinvoicing.ae', 'uae-asp.ae', 'businesstoday.com.my', 'mabbaz.com', 'elitemindz.co', 'g2.com', 'github.com', 'vatupdate.com', 'businessnews.com.my', 'calx-ae.com', 'uaeasp.ae'];
    check('real sites are kept: the MoF accredited list, registries and directories, news, blogs, best-of lists, G2, a GitHub wiki', real.every(d => kept.has(d)), J(real.filter(d => !kept.has(d))));
    const ct = (R.rows || []).filter(r => r.competitor === 'cleartax.com').map(r => r.ref_domain);
    check('the competitor\'s own brand on other addresses (cleartax.in, clear.in in its header) is its own site, never a new link', !ct.includes('cleartax.in') && !ct.includes('clear.in') && !(R.alerts || []).some(a => /clear\.in|cleartax\.in/.test(a.text)) && ct.includes('wise.com'), J([ct, R.alerts]));
    // the link kit's rule itself: one rule, three gates
    const src = fs.readFileSync(path.join(CD, 'Comp_Links.js'), 'utf8');
    const K = new Function('$', src.slice(0, src.indexOf('const plans = ')) + '\nreturn { LK, OK, CPL };')(() => ({ all: () => [] }));
    const dumps = ['socialbookmarkssite.com', 'video-bookmark.com', 'bookmarkingfree.com', 'dofollowbookmarking.com', 'bookmarkzones.com', 'social-bookmarking.net', 'submiturlsite.com', 'linkdirectory.org', 'addurl.nu', 'bookmarks4seo.com'];
    const fine = ['bookmark.com', 'bookmarkcontent.com', 'submittable.com', 'linkdirect.com', 'g2.com', 'clutch.co', 'goodfirms.co', 'selectedfirms.co', 'topsoftwarecompanies.co', 'carmatec.com', 'storyblok.com', 'peppol.org', 'mof.gov.ae', 'nazm.ae', 'jobber.com', 'uae-asp.ae'];
    check('LK.linkDump: social-bookmark and link-submission hosts (the 2026-12-16 probe: socialbookmarkssite.com spam 20, video-bookmark.com spam 25) are link dumps; bookmark.com, bookmarkcontent.com, submittable.com and real directories are not',
      dumps.every(d => K.LK.linkDump(d)) && fine.every(d => !K.LK.linkDump(d)), J([dumps.filter(d => !K.LK.linkDump(d)), fine.filter(d => K.LK.linkDump(d))]));
    check('LK.linkDump on the page address: Pligg story pages and planted spam slugs yes; an ordinary article or /stories/ no',
      !!K.LK.linkDump('', 'https://somesite.com/story12345/carmatec-services') && !!K.LK.linkDump('', 'https://x.net/story.php?title=carmatec') && !!K.LK.linkDump('', 'https://cueee.jp/2025/08/12/telegram-seo-linkk-mass-backlinking-black-seo-4-7/')
      && !K.LK.linkDump('', 'https://www.bbc.com/news/articles/c123') && !K.LK.linkDump('', 'https://site.com/stories/12345') && !K.LK.linkDump('', 'https://www.fastlanecareer.com/blog/uae-e-invoicing-provider-prices-comparison'), '');
    const bmRow = (d) => it(d, 'https://' + d + '/story' + (d.length * 97) + '/carmatec-software-development', { to: 'carmatec.com', domain_from_rank: 180, backlink_spam_score: d.startsWith('video') ? 25 : 20, page_from_external_links: 40, first_seen: ago(2) });
    check('the three gates agree: CPL.junk, LK.junkLink and OK.badHost refuse the probe\'s two bookmark sites and keep G2',
      ['socialbookmarkssite.com', 'video-bookmark.com'].every(d => K.CPL.junk(bmRow(d), { domain: 'techand.ai', competitors: ['carmatec.com'] }) && K.LK.junkLink({ ref_domain: d, from_url: 'https://' + d + '/story1/x' }) && K.OK.badHost(d))
      && !K.CPL.junk(it('g2.com', 'https://www.g2.com/products/carmatec/reviews', { to: 'carmatec.com' }), { domain: 'techand.ai', competitors: ['carmatec.com'] }) && !K.LK.junkLink({ ref_domain: 'g2.com', from_url: 'https://www.g2.com/products/x/reviews' }) && !K.OK.badHost('g2.com'), '');
    check('OK.badHost refuses job-board hosts (the Link Builder never pitches them), not a software maker named "jobber"', ['bossjob.my', 'jobspipe.dev', 'fintechjobsuae.com', 'jobassist.com', 'remoteok.com'].every(d => K.OK.badHost(d)) && !K.OK.badHost('jobber.com') && !K.OK.badHost('mabbaz.com'), J(['bossjob.my', 'jobspipe.dev', 'fintechjobsuae.com', 'jobassist.com', 'remoteok.com'].map(d => [d, K.OK.badHost(d)])));
    // M2: a full run reads a competitor twice (monthly list + watch): one row per site, the monthly source, one alert
    const dup = it('newlist.ae', 'https://newlist.ae/best-e-invoicing-uae', { domain_from_rank: 400, page_from_title: 'Best E-invoicing Software in UAE', first_seen: ago(2) });
    const R2 = await compLinks({ reads: [['comp_watch', 'complyance.io'], ['comp_links', 'complyance.io']], answers: [ans([dup]), ans([dup, complyanceList[1]])], ledger });
    const nl = (R2.rows || []).filter(r => r.ref_domain === 'newlist.ae');
    check('M2: a site in both the monthly list and the week\'s watch is one row (source monthly) and one alert', nl.length === 1 && nl[0].source === 'monthly' && (R2.alerts || []).filter(a => a.ref_domain === 'newlist.ae').length === 1, J([nl, R2.alerts]));
  });

  // ================= LG-FX L3 / L4 (launch-gaps review, package E1) =================
  await guard('LGFX-E1 homepage wall words and kept profiles', async () => {
    reset(); const SN = 'LGFX-E1 (review L3, L4): a short real homepage that names reCAPTCHA is read, a challenge page is not; a chosen competitor seen but not bought keeps its stored profile'; begin(SN); const check = mkCheck(SN);
    const src = fs.readFileSync(path.join(CD, 'Comp_Result.js'), 'utf8'); const a = src.indexOf('const KIW = (() => {'); const b = src.indexOf('})();', a) + 5;
    const KIW = new Function('KI', 'CAPS', src.slice(a, b) + '\nreturn KIW;')(undefined, undefined);
    const words = 'Acme Plumbing Dubai. Emergency plumbers for villas and offices, water heaters, leak detection, bathroom fitting. Call us any time. ';
    const page = (body, title) => ({ statusCode: 200, data: '<html><head><title>' + (title || 'Acme Plumbing') + '</title></head><body><p>' + body + '</p></body></html>' });
    const contact = KIW.homeRead(page(words.repeat(3) + 'Contact us: this site is protected by reCAPTCHA and the Google Privacy Policy and Terms of Service apply.'));
    check('L3: a short real homepage whose contact form says "protected by reCAPTCHA" is read (bare "captcha" refused it before)', contact.ok === true && /plumbers/.test(contact.txt), J(contact));
    const denied = KIW.homeRead(page('Access denied. You do not have permission to access this page on this server. Reference #18.' + ' '.repeat(10) + words.slice(0, 120), 'Access denied'));
    const cf = KIW.homeRead(page('Just a moment... Checking your browser before accessing the site. ' + words));
    const solve = KIW.homeRead(page('Please solve the captcha to continue. ' + words));
    const g2 = KIW.homeRead({ statusCode: 200, data: 'Title: G2\nURL Source: https://www.g2.com/\nWarning: This page maybe requiring CAPTCHA, please make sure you are authorized to access this page.\nMarkdown Content:\nVerify you are human by completing the action below. g2.com needs to review the security of your connection before proceeding.' });
    check('L3: challenge pages are still refused: "Access denied" as the page\'s first words, a Cloudflare check, "solve the captcha", and the g2.com reader answer (CAPTCHA warning)', !denied.ok && !cf.ok && !solve.ok && !g2.ok, J([denied, cf.why, solve.why, g2.why]));
    const rsrc = fs.readFileSync(path.join(CD, 'Comp_Result.js'), 'utf8');
    check('L4: Comp Result writes the stored profile of a chosen competitor seen this run when this run bought none (the same rule as a kept row)', /profile_json: status === 'chosen' \? \(profile\(d\) \|\| \(st && st\.profile_json\) \|\| null\) : null/.test(rsrc), 'the seen-row profile rule is missing');
  });
};
