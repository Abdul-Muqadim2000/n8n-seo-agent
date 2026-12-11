// R3P1-1..7 (backlinks round 3, 2026-12-11, package R3-P1: spec items 2 lost links and 4 broken-link replacement):
//   R3P1-1 lost rows read again on every run (light runs too), real ones only (link taken out / page gone), at most 20; a confirmed loss is no
//          "missed once" row; a site that is down is not read every week
//   R3P1-2 the pages of ours that lost / best links point to are status-checked on light runs too
//   R3P1-3 our page 404 behind a live link is a Lost reason (target_gone) and a redirect to add; it ends when the page answers again, with no
//          "restored" win; a page not checked keeps the reason
//   R3P1-4 a pitch to ask for the link back for every real link taken out (low score unless important), never a job board / farm, and through
//          the redirect when our page is gone
//   R3P1-5 dead-link pitches: 35% topic match with an inner page, never the homepage (kit + LB Assemble), the dead-link angle on a resource
//          page only when it fits, a stored pitch keeps its dead link's words when it is aimed again, one aimed at the homepage is held
//   R3P1-6 the Link Builder on lost links: page gone = ask where it moved (the 404 is the evidence), link taken out = the evidence says which
//          page and the pitch asks for the page the monitor chose; contacts read from a gone page's site
//   R3P1-7 the draft gate (engine + app twin): a dead-link pitch names the dead link in its first e-mail
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const B = require('./fixtures_bl410');
  const D = B.DOMAIN, SID = B.SITE;
  const old = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);

  // ---------------- Backlink Monitor helpers (as in scenarios_r2e2) ----------------
  const planOn = () => { const src = fs.readFileSync(path.join(CD, 'BL_Plan.js'), 'utf8'); fs.writeFileSync(path.join(CD, 'BL_Plan__r3p1.js'), src.replace('bing: false', 'bing: true')); return { code: 'BL_Plan__r3p1' }; };
  const loadAll = (o = {}) => { mock('Load Sites', B.sites()); mock('Load Ladders', B.ladders()); mock('Load Monitors', B.monitors({ link_builder: true })); mock('Load Profiles', B.profiles());
    mock('Load Backlink Snapshots', [{ json: {} }]); mock('Load Link Prospects', items(o.prospects || [])); mock('Load Content Log', [{ json: {} }]); mock('Load Case Studies', [{ json: {} }]);
    mock('Load Backlinks', items(o.ledger || [])); mock('Load Link Imports', [{ json: {} }]); mock('Load Link Graph', [{ json: {} }]); };
  const row = (ref, o = {}) => ({ site_id: SID, domain: D, ref_domain: ref, kind: 'web', status: 'live', verify: 'unchecked', verified_at: '', miss_count: 0, first_seen: '2026-10-01', last_seen: new Date().toISOString().slice(0, 10), sources: 'dfs', seo_value: 0, link_type: '', anchor: '', ...o });
  const parseWith = async (ledger, verified, o = {}) => {
    reset(); loadAll({ ledger, prospects: o.prospects || [] });
    const plan = await run('BL Plan', store['Load Link Graph'], planOn()); const P = plan[0].json;
    mock('BL Plan', [{ json: { ...P, mode: o.mode || 'light', on_demand: true } }]);
    const entries = ledger.map(pv => ({ ref_domain: pv.ref_domain, kind: 'web', sources: (pv._now || []), from_url: pv.from_url || '', to_url: '', anchor: pv.anchor || '', rel: '', placement: '', pages: pv.from_url ? [{ url: pv.from_url }] : [], prev: pv, authority: 0, visits: 0, visits_28d: 0, key_events: 0, ai_cited: false }));
    mock('Link Merge', [{ json: { site_id: P.site_id, domain: P.domain, mode: o.mode || 'light', entries, won_domains: [], mention_pages: [], list_pages: [], cc_gap: [], sources: {} } }]);
    mock('Source Requests', [{ json: { skip: true } }]);
    mock('Verify Links', verified.length ? verified.map(v => ({ json: { site_id: P.site_id, domain: P.domain, purpose: 'link', ...v } })) : [{ json: { skip: true } }]);
    for (const n of ['BL Requests', 'Run BL Requests', 'Gap Requests', 'Run Gap Requests', 'Authority Requests', 'Run Authority', 'DR Requests', 'Fetch DR', 'Link Analyst Jobs', 'Link Analyst']) mock(n, [{ json: { skip: true } }]);
    const pb = await run('Parse Backlinks', store['Verify Links']); return { P, R: pb[0].json };
  };
  const E = (ref, prev, extra = {}) => ({ ref_domain: ref, kind: 'web', sources: ['dfs'], from_url: (prev && prev.from_url) || 'https://' + ref + '/p', pages: [{ url: (prev && prev.from_url) || 'https://' + ref + '/p' }], prev, authority: 0, visits: 0, ...extra });
  const verifyAll = async (entries, mode = 'light', prospects = []) => {
    mock('Link Merge', [{ json: { site_id: SID, domain: D, mode, entries, mention_pages: [], list_pages: [] } }]);
    mock('Load Link Prospects', items(prospects)); mock('Locate Requests', [{ json: { skip: true } }]); mock('Fetch Locate', [{ json: {} }]);
    mock('BL Requests', [{ json: { skip: true } }]); mock('Run BL Requests', [{ json: {} }]);
    return (await run('Verify Requests', store['Link Merge'])).map(x => x.json);
  };
  const H0 = 'https://' + D;

  // ---------------- R3P1-1 / R3P1-2 ----------------
  await guard('R3P1-1 lost rows re-read', async () => {
    reset(); const SN = 'R3P1-1 (item 2) real lost rows (link taken out / page gone) are read again on every run, light runs too, at most 20; a site that is down is not a weekly "missed once" row'; begin(SN); const check = mkCheck(SN);
    const lostE = (ref, reason, x = {}) => E(ref, { status: 'lost', lost_reason: reason, lost_at: old(10), miss_count: 2, verify: reason === 'page_gone' ? 'gone' : 'missing', verified_at: old(6), checked_at: old(6), seo_value: 0, link_type: '', to_url: H0 + '/', ...x });
    const many = Array.from({ length: 25 }, (_, i) => lostE('lost' + i + '.ae', 'link_removed', { seo_value: i }));
    const entries = [lostE('akii.com', 'link_removed', { seo_value: 30 }), lostE('gulfleads.ae', 'page_gone', { seo_value: 30 }), lostE('dead.example', 'domain_gone'), lostE('farm.shop', 'link_removed', { link_type: 'spam' }), ...many];
    const vr = await verifyAll(entries, 'light');
    const links = vr.filter(x => x.purpose === 'link'); const why = Object.fromEntries(links.map(x => [x.ref_domain, x.why]));
    console.log('   light plan ->', links.slice(0, 8).map(x => x.ref_domain + ':' + x.why).join(' '), '... (' + links.length + ')');
    check('a link taken out and a gone page are read again on a light run as lost_recheck', why['akii.com'] === 'lost_recheck' && why['gulfleads.ae'] === 'lost_recheck', J({ akii: why['akii.com'], gulf: why['gulfleads.ae'] }));
    check('at most 20 lost rows a run, the most valuable first', links.filter(x => x.why === 'lost_recheck').length === 20 && !why['lost0.ae'] && why['lost24.ae'] === 'lost_recheck', J(links.filter(x => x.why === 'lost_recheck').length));
    check('a site that is down (domain_gone) is no weekly "missed once" row, a farm is never read', why['dead.example'] !== 'missed_once' && why['dead.example'] !== 'lost_recheck' && !why['farm.shop'], J({ dead: why['dead.example'], farm: why['farm.shop'] }));
    check('a row missed once (not yet lost) is still read first as missed_once', (await verifyAll([E('once.ae', { status: 'at_risk', miss_count: 1, verify: 'missing', verified_at: old(6), seo_value: 0 })], 'light')).some(x => x.ref_domain === 'once.ae' && x.why === 'missed_once'), 'once.ae');
  });
  await guard('R3P1-2 target pages watched', async () => {
    reset(); const SN = 'R3P1-2 (item 2) the pages of ours that lost / best / won links point to are status-checked on light runs too'; begin(SN); const check = mkCheck(SN);
    const entries = [E('best.org', { status: 'live', verify: 'found', verified_at: old(2), seo_value: 62, to_url: H0 + '/page-a' }),
      E('akii.com', { status: 'lost', lost_reason: 'link_removed', miss_count: 2, verify: 'missing', verified_at: old(6), seo_value: 0, to_url: H0 + '/page-b' }),
      E('plain.ae', { status: 'live', verify: 'found', verified_at: old(2), seo_value: 10, to_url: H0 + '/page-c' }),
      E('farm.shop', { status: 'lost', lost_reason: 'link_removed', link_type: 'spam', to_url: H0 + '/page-d' })];
    const vr = await verifyAll(entries, 'light');
    const tg = vr.filter(x => x.purpose === 'target').map(x => x.url);
    console.log('   light targets ->', J(tg));
    check('light run: the best link\'s and the lost link\'s pages of ours are checked', tg.includes(H0 + '/page-a') && tg.includes(H0 + '/page-b'), J(tg));
    check('an ordinary live link\'s page and a farm\'s are not', !tg.includes(H0 + '/page-c') && !tg.includes(H0 + '/page-d'), J(tg));
  });

  // ---------------- R3P1-3 ----------------
  await guard('R3P1-3 our page gone behind a link', async () => {
    reset(); const SN = 'R3P1-3 (item 2) our page answering 404 behind a live link is a Lost reason (target_gone) and a redirect to add; a page that answers again ends it, with no "restored" win'; begin(SN); const check = mkCheck(SN);
    const base = row('peppol.org', { from_url: 'https://peppol.org/members/', to_url: H0 + '/old-guide', verify: 'found', verified_at: old(7), rel: 'follow', seo_value: 40, anchor: 'Techand' });
    const found = { ref_domain: 'peppol.org', url: 'https://peppol.org/members/', verify: 'found', rel: 'follow', to_url: H0 + '/old-guide', anchor: 'Techand' };
    const r1 = (await parseWith([base], [found, { purpose: 'target', ref_domain: D, url: H0 + '/old-guide', status: 404, broken: true }])).R;
    const L1 = r1.ledger_rows.find(r => r.ref_domain === 'peppol.org') || {};
    console.log('   run 1 ->', L1.status, L1.lost_reason, '| reclaim', J((r1.reclaim || []).map(x => x.broken_url)));
    check('the link is on their page but our page answers 404: lost, reason target_gone', L1.status === 'lost' && L1.lost_reason === 'target_gone', J([L1.status, L1.lost_reason]));
    check('the page is a redirect to add (reclaim)', (r1.reclaim || []).some(x => /old-guide/.test(x.broken_url)), J(r1.reclaim));
    check('their link still stands: no "restore it" entry in the run\'s Links lost (the fix is the redirect)', !(r1.lost || []).some(l => l.from_domain === 'peppol.org'), J(r1.lost));
    const prev2 = { ...base, status: 'lost', lost_reason: 'target_gone', lost_at: old(7), miss_count: 0 };
    const r2 = (await parseWith([prev2], [found])).R; const L2 = r2.ledger_rows.find(r => r.ref_domain === 'peppol.org') || {};
    check('next run, our page not checked: the reason stays', L2.status === 'lost' && L2.lost_reason === 'target_gone', J([L2.status, L2.lost_reason]));
    const r3 = (await parseWith([prev2], [found, { purpose: 'target', ref_domain: D, url: H0 + '/old-guide', status: 200, broken: false }])).R; const L3 = r3.ledger_rows.find(r => r.ref_domain === 'peppol.org') || {};
    const wins = ((r3.values || {}).wins || r3.wins || []);
    check('our page answers again: the link is live again, and no "restored" win is claimed', L3.status === 'live' && !L3.lost_reason && !J(r3).includes('"why":"restored"'), J([L3.status, L3.lost_reason, wins]));
    const r4 = (await parseWith([row('lost.ae', { from_url: 'https://lost.ae/p', to_url: H0 + '/old-guide', verify: 'missing', verified_at: old(7), status: 'lost', lost_reason: 'link_removed', miss_count: 2, lost_at: old(20) })],
      [{ ref_domain: 'lost.ae', url: 'https://lost.ae/p', verify: 'missing' }, { purpose: 'target', ref_domain: D, url: H0 + '/old-guide', status: 404, broken: true }])).R;
    check('a link taken out keeps its own reason when our page is gone too', (r4.ledger_rows.find(r => r.ref_domain === 'lost.ae') || {}).lost_reason === 'link_removed', J(r4.ledger_rows.find(r => r.ref_domain === 'lost.ae')));
  });

  // ---------------- R3P1-4 ----------------
  await guard('R3P1-4 lost prospects', async () => {
    reset(); const SN = 'R3P1-4 (item 2) every real link taken out gets an "ask for it back" prospect (low score), never a job board or a farm, through the redirect when our page is gone'; begin(SN); const check = mkCheck(SN);
    const lr = (ref, o) => row(ref, { status: 'lost', lost_reason: 'link_removed', lost_at: old(20), miss_count: 2, verify: 'missing', verified_at: old(6), to_url: H0 + '/', ...o });
    const ledger = [lr('ready.pro', { from_url: 'https://ready.pro/partners/uae', seo_value: 5, anchor: 'Techand' }),
      lr('bebee.com', { from_url: 'https://us.bebee.com/job/12345', page_title: '5 AI developer jobs in Dubai | beBee' }),
      lr('farm2.shop', { from_url: 'https://farm2.shop/all/1.html', link_type: 'spam' }),
      row('gulfleads.ae', { status: 'lost', lost_reason: 'page_gone', lost_at: old(20), miss_count: 2, verify: 'gone', from_url: 'https://gulfleads.ae/c/techand', to_url: H0 + '/' }),
      lr('akii.com', { from_url: 'https://akii.com/tools', to_url: H0 + '/gone-page' })];
    const verified = [{ ref_domain: 'akii.com', url: 'https://akii.com/tools', verify: 'missing' }, { purpose: 'target', ref_domain: D, url: H0 + '/gone-page', status: 404, broken: true }];
    const { R } = await parseWith(ledger, verified);
    const lost = (R.candidates || []).filter(c => c.type === 'lost'); const by = (d) => lost.find(c => c.prospect_domain === d);
    console.log('   lost prospects ->', J(lost.map(c => [c.prospect_domain, c.score, c.target_url])));
    check('a real link taken out (ready.pro, not "important") gets a lost prospect with a low score', !!by('ready.pro') && by('ready.pro').score <= 25 && /link removed/.test(by('ready.pro').detail), J(by('ready.pro')));
    check('never a job listing (bebee.com), a farm or a gone page here', !by('bebee.com') && !by('farm2.shop') && !by('gulfleads.ae'), J(lost.map(c => c.prospect_domain)));
    check('our page gone behind it: the pitch asks for the page the redirect sends it to', !!by('akii.com') && !/gone-page/.test(by('akii.com').target_url) && /^https?:\/\//.test(by('akii.com').target_url), J(by('akii.com')));
  });

  // ---------------- Link Builder helpers (as in scenarios_r2_e1) ----------------
  const DSID = 'site_devaicon-com', DDOM = 'devaicon.com', DH = 'https://devaicon.com';
  const dPlan = (o = {}) => ({ site_id: DSID, domain: DDOM, email: '', callback_url: '', request_id: 'r3p1', on_demand: false, free_only: false, competitors: ['competenza.ae', 'carmatec.com', 'drcsystems.com'], serp_rivals: [], ai_rivals: [],
    topics: ['custom ai solutions uae', 'open edx services', 'ai automation services'], services: ['Open edX Services', 'AI automation services', 'Custom AI solutions', 'software development', 'Web Development'],
    pages: [{ url: DH + '/', title: 'Devaicon', keyword: 'Devaicon', kind: 'home' }, { url: DH + '/capabilities/open-edx-services', title: 'Open edX Services | Devaicon', keyword: 'open edx services', kind: 'money' },
      { url: DH + '/services/ai-automation', title: 'AI automation services | Devaicon', keyword: 'ai automation services', kind: 'money' }, { url: DH + '/services/custom-ai-solutions-uae', title: 'Custom AI solutions in the UAE | Devaicon', keyword: 'custom ai solutions uae', kind: 'money' }],
    home: DH + '/', profile: { business_type: 'AI and software development company', author_name: 'Devaicon', author_job_title: '' }, brand: 'Devaicon', brand_known: true, brand_names: ['Devaicon'], country: 'Pakistan', country_iso: 'PK', language_code: 'en',
    accreditation: '', budget: 10, due: { listings: false }, state: {}, ...o });
  const ORow = (o) => ({ site_id: DSID, domain: DDOM, score: 40, fit: 0.5, fit_reason: '', reason_code: '', checks_json: '{}', page_url: '', page_title: '', evidence: '', contacts_json: '[]', contact_email: '', contact_form_url: '', country: '', language: 'en',
    target_url: '', target_reason: '', anchor_hint: '', anchor_text: '', sequence_json: '', deadline: '', drafted_at: '', checked_at: '2026-12-10T01:34:00.000Z', request_id: '', ...o });
  const PRow = (o) => ({ site_id: DSID, domain: DDOM, rank: 0, spam_score: 0, detail: '', source_url: '', target_url: '', status: 'new', first_seen: '2026-11-20T00:00:00.000Z', last_seen: '2026-12-10T00:00:00.000Z', won_at: '', outreach_subject: '', outreach_body: '', note: '',
    score: 40, origin: 'web', contact_email: '', contact_url: '', contacted_at: '', followup_step: 0, followup_subject: '', followup_body: '', verified_at: '', drafted_at: '', retired_at: '', ...o });
  const contact = (d) => JSON.stringify([{ email: 'editor@' + d, kind: 'editorial', own: true, source_url: 'https://' + d + '/contact' }]);
  const assemble = async ({ plan, stored = [], prospects = [], ledger = [], reqs = [], pages = [] }) => {
    mock('LB Plan', [{ json: plan }]);
    mock('Load Link Prospects', items(prospects)); mock('Load Link Outreach', items(stored)); mock('Load AIR Kill (LB)', items([])); mock('Load Monitors', items([{ site_id: plan.site_id, domain: plan.domain }]));
    mock('Load Backlinks', items(ledger));
    for (const n of ['Load Listings', 'Load Link Impact', 'Load Query History', 'Load Content Log', 'LB Source Requests', 'Fetch LB Sources', 'LB Second Requests', 'Fetch LB Second', 'LB DFS Requests']) mock(n, items([]));
    mock('Run LB DFS', [{}]); mock('LB Page Requests', items(reqs)); mock('Fetch LB Pages', pages.length ? pages : [{}]);
    const A = (await run('LB Assemble', [{ json: {} }]))[0].json;
    const rows = A.outreach_rows || [];
    return { A, rows, by: (d, t) => rows.find(o => o.prospect_domain === d && (!t || o.type === t)) || {} };
  };
  const kits = () => { const src = fs.readFileSync(path.join(CD, 'LB_Assemble.js'), 'utf8'); const cut = src.indexOf('const CT = (() => {');
    return new Function(src.slice(0, cut) + '; return { LK, OK, DQ, LBL: typeof LBL === "undefined" ? null : LBL };')(); };
  const pj = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };

  // ---------------- R3P1-5 ----------------
  await guard('R3P1-5 dead-link pitches need a topic match', async () => {
    reset(); const SN = 'R3P1-5 (item 4) a dead-link pitch needs an inner page of ours with a 35% topic match, never the homepage; the angle on a resource page only when it fits; a stored pitch keeps the dead link\'s words'; begin(SN); const check = mkCheck(SN);
    const { OK, LBL } = kits();
    check('the LBL kit is inlined into LB Assemble', !!LBL, 'no LBL');
    if (!LBL) return;
    const df = new Map(); const home = DH + '/';
    const pagesHomeOnly = [{ url: home, title: 'Moodle and LMS hosting', keyword: 'lms hosting', kind: 'home' }, { url: DH + '/careers', title: 'Careers', keyword: 'careers', kind: 'page' }];
    const args = { type: 'broken', text: 'Useful links', topics: '', dead_text: 'LMS hosting lms hosting' };
    const kitAns = OK.pickTarget(args, pagesHomeOnly, df, 2, home, 'Devaicon', DDOM);
    const ours = LBL.brokenPick(OK, args, pagesHomeOnly, df, 2, home, 'Devaicon', DDOM);
    console.log('   kit ->', J([kitAns.url, kitAns.fit]), '| ours ->', J([ours.url, ours.hold, ours.reason]));
    check('the kit alone falls back to the homepage; ours holds: no page of yours covers their topic', kitAns.url === home && ours.hold === 'no_matching_page' && /no page of yours covers their topic/.test(ours.reason) && OK.reasonCode(ours.reason) === 'no_matching_page', J({ kitAns, ours }));
    const good = LBL.brokenPick(OK, { type: 'broken', text: 'x', topics: '', dead_text: 'open edX services guide' }, dPlan().pages, df, 4, home, 'Devaicon', DDOM);
    check('an inner page on the dead link\'s topic is chosen, with a 35%+ match', good.url === DH + '/capabilities/open-edx-services' && good.fit >= 0.35, J(good));
    check('the dead link\'s words are its text and its path, never its host', LBL.deadText({ url: 'https://carmatec.com/blog/open-edx-hosting', anchor: 'Open edX hosting' }) === 'Open edX hosting  blog open edx hosting'.replace('  ', ' '), LBL.deadText({ url: 'https://carmatec.com/blog/open-edx-hosting', anchor: 'Open edX hosting' }));
    // LB Assemble: a stored held dead-link pitch with no title / evidence words is re-aimed by its dead link's words; one aimed at the homepage is held
    const heldBroken = ORow({ prospect_domain: 'edu-links.example', type: 'broken', status: 'held', page_url: 'https://edu-links.example/resources/lms', page_title: 'Useful links', evidence: '', contacts_json: contact('edu-links.example'),
      checks_json: J({ dead: { url: 'https://oldsite.example/open-edx-services-guide', anchor: 'Open edX services guide' }, angle: 'broken' }), fit_reason: 'no page of yours covers their topic', reason_code: 'no_matching_page' });
    const homeBroken = ORow({ prospect_domain: 'news-hub.example', type: 'resource', status: 'ready', page_url: 'https://news-hub.example/tools/list', page_title: 'Tools list', evidence: 'Dead link on their page', contacts_json: contact('news-hub.example'), target_url: DH + '/',
      checks_json: J({ dead: { url: 'https://gone.example/moodle-pricing-table', anchor: 'Moodle pricing table' }, angle: 'broken' }) });
    const stored = [heldBroken, homeBroken];
    const { by } = await assemble({ plan: dPlan(), stored, prospects: stored.map(o => PRow({ prospect_domain: o.prospect_domain, type: o.type })) });
    console.log('   requalified ->', J([[by('edu-links.example').status, by('edu-links.example').target_url], [by('news-hub.example').status, by('news-hub.example').target_url]]));
    check('the held dead-link pitch is aimed by its dead link\'s words: our Open edX page, ready', by('edu-links.example').target_url === DH + '/capabilities/open-edx-services' && ['ready', 'needs_contact'].includes(by('edu-links.example').status), J(by('edu-links.example')));
    check('a dead-link pitch aimed at the homepage with no page on its topic is held', by('news-hub.example').status === 'held' && by('news-hub.example').reason_code === 'no_matching_page', J(by('news-hub.example')));
  });

  // ---------------- R3P1-6 ----------------
  await guard('R3P1-6 Link Builder on lost links', async () => {
    reset(); const SN = 'R3P1-6 (item 2) lost links in the Link Builder: page gone = ask where it moved (404 is the evidence); link taken out = evidence names the page, the pitch asks for the page the monitor chose'; begin(SN); const check = mkCheck(SN);
    const ledger = [{ site_id: DSID, domain: DDOM, ref_domain: 'gulfleads.ae', kind: 'web', status: 'lost', lost_reason: 'page_gone', from_url: 'https://gulfleads.ae/companies/devaicon', to_url: DH + '/', anchor: 'Devaicon', page_title: 'Devaicon on Gulf Leads', last_seen: '2026-11-02' },
      { site_id: DSID, domain: DDOM, ref_domain: 'ready.pro', kind: 'web', status: 'lost', lost_reason: 'link_removed', from_url: 'https://ready.pro/blog/ai-tools-roundup', to_url: DH + '/old-ai-page', anchor: 'Devaicon AI automation', page_title: 'AI tools roundup', last_seen: '2026-11-20' }];
    const prospects = [PRow({ prospect_domain: 'gulfleads.ae', type: 'lost', source_url: 'https://gulfleads.ae/companies/devaicon', target_url: DH + '/', origin: 'check', score: 10 }),
      PRow({ prospect_domain: 'ready.pro', type: 'lost', source_url: 'https://ready.pro/blog/ai-tools-roundup', target_url: DH + '/services/ai-automation', origin: 'check', score: 10 })];
    const reqs = [{ site_id: DSID, kind: 'prospect', url: 'https://gulfleads.ae/companies/devaicon', prospect_domain: 'gulfleads.ae', type: 'lost' }, { site_id: DSID, kind: 'prospect', url: 'https://ready.pro/blog/ai-tools-roundup', prospect_domain: 'ready.pro', type: 'lost' }];
    const html = '<html lang="en"><head><title>AI tools roundup</title></head><body><main><h1>AI tools roundup</h1><p>Our editors tried twenty AI automation tools for small teams this year, with notes on pricing and setup for each one.</p><p>We list them by use case so readers can compare quickly.</p></main></body></html>';
    const pages = [{ statusCode: 404, body: '<html><head><title>Not found</title></head><body>Page not found</body></html>', headers: {} }, { statusCode: 200, body: html, headers: { 'content-type': 'text/html' } }];
    const { by } = await assemble({ plan: dPlan(), prospects, ledger, reqs, pages });
    const g = by('gulfleads.ae', 'lost'), r = by('ready.pro', 'lost'); const gc = pj(g.checks_json, g.checks || {}) || {}; const rc = pj(r.checks_json, r.checks || {}) || {};
    console.log('   gulfleads ->', J([g.status, g.fit_reason, gc.angle, g.evidence]), '\n   ready.pro ->', J([r.status, r.target_url, r.evidence]));
    check('their page gone: not refused for the 404, the angle is "ask where it moved", the evidence says page not found', g.status && g.status !== 'not_fit' && (gc.angle === 'lost_moved' || (g.checks && g.checks.angle === 'lost_moved')) && /page not found/.test(g.evidence || ''), J(g));
    check('link taken out: the evidence names their page and the link text, the link is no longer on it', /ready\.pro\/blog\/ai-tools-roundup/.test(r.evidence || '') && /Devaicon AI automation/.test(r.evidence || '') && /no longer on it/.test(r.evidence || ''), J(r.evidence));
    check('the pitch asks for the page the monitor chose (through the redirect), not the old address', r.target_url === DH + '/services/ai-automation', J(r.target_url));
    // the writer gets the angle; contacts are read from the gone page's site
    mock('LB Page Requests', items(reqs)); mock('Fetch LB Pages', pages); mock('LB Plan', [{ json: dPlan() }]);
    const sec = (await run('LB Second Requests', [{ json: {} }])).map(x => x.json).filter(x => x.prospect_domain === 'gulfleads.ae');
    check('a gone page\'s site: its /contact and /about are read', sec.some(x => x.url === 'https://gulfleads.ae/contact') && sec.some(x => x.url === 'https://gulfleads.ae/about'), J(sec.map(x => x.url)));
    const wi = fs.readFileSync(path.join(CD, 'LB_Writer_Input.js'), 'utf8');
    check('the writer is told the angle lost_moved', /ck\.angle === 'lost_moved' \? 'lost_moved'/.test(wi), 'LB_Writer_Input');
  });

  // ---------------- R3P1-7 ----------------
  await guard('R3P1-7 the draft gate names the dead link', async () => {
    reset(); const SN = 'R3P1-7 (item 4) the draft gate: a dead-link pitch names the dead link (its text or its address) in its first e-mail; the app\'s twin says the same'; begin(SN); const check = mkCheck(SN);
    const { DQ } = kits();
    const dead = { url: 'https://oldsite.example/blog/open-edx-hosting-guide', anchor: 'Open edX hosting guide' };
    const mk = (body) => ({ type: 'broken', steps: [{ step: 0, subject: 'A dead link on your LMS resources page', body }], to: 'editor@edu-links.example', prospect_domain: 'edu-links.example', page_url: 'https://edu-links.example/resources/lms', page_title: 'LMS resources for universities', evidence: '', dead });
    const ctx = { facts: 'Business: Devaicon\nWhat it sells: Open edX Services', signer: 'Sara, Devaicon', brand: 'Devaicon', brand_known: true, domain: DDOM, canonical_host: DDOM, target_url: DH + '/capabilities/open-edx-services', competitors: [] };
    const tail = ' We have a current page on running Open edX: ' + DH + '/capabilities/open-edx-services. Would it fit your LMS resources for universities list?\n\nSara, Devaicon';
    const named = (b) => !DQ.check(mk(b), ctx).held.some(h => /does not name the dead link/.test(h));
    check('a first e-mail that never names the dead link is held', !named('Hello, your LMS resources for universities page has a link that no longer opens.' + tail), J(DQ.check(mk('Hello, your page has a link that no longer opens.' + tail), ctx).held));
    check('naming it by its link text passes this check', named('Hello, on your LMS resources for universities page the link "Open edX hosting guide" no longer opens.' + tail), 'anchor');
    check('naming it by its address without https:// passes this check', named('Hello, on your LMS resources for universities page oldsite.example/blog/open-edx-hosting-guide no longer opens.' + tail), 'path');
    const resourceAngle = { ...mk('Hello, your LMS resources for universities page has a link that no longer opens.' + tail), type: 'resource', angle: 'broken' };
    check('the angle counts too: a resource pitch with the dead-link angle must name it', DQ.check(resourceAngle, ctx).held.some(h => /does not name the dead link/.test(h)), J(DQ.check(resourceAngle, ctx).held));
    check('a generic link text ("here") names nothing', DQ.check({ ...mk('Hello, on your LMS resources for universities page the link here no longer opens.' + tail), dead: { url: 'https://x.example/', anchor: 'here' } }, ctx).held.some(h => /does not name the dead link/.test(h)), 'generic');
    check('a dead-link pitch with no dead link on file is held', DQ.check({ ...mk('Hello.' + tail), dead: null }, ctx).held.some(h => /no dead link on file/.test(h)), 'none');
    let app = ''; try { app = fs.readFileSync('/app/shared/src/draft-qa.ts', 'utf8'); } catch (e) { try { app = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'shared', 'src', 'draft-qa.ts'), 'utf8'); } catch (e2) { app = ''; } }
    const eng = fs.readFileSync(path.join(__dirname, '..', 'v5', 'code', '_draft_qa.js'), 'utf8');
    const genList = (t) => ((t.match(/GENERIC_ANCHOR[^=]*= new Set\(\[([^\]]*)\]/) || [])[1] || '').replace(/\s+/g, '');
    check('the app twin holds the same reasons and the same generic link texts', !!app && app.includes('the first e-mail does not name the dead link on their page (') && app.includes('a dead-link pitch with no dead link on file: there is nothing to point them to') && genList(app) && genList(app) === genList(eng), J([app.length, genList(app).slice(0, 60), genList(eng).slice(0, 60)]));
  });
};
