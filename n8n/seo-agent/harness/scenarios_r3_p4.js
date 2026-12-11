// R3P4-1..R3P4-5 (backlinks upgrade round 3, 2026-12-11, package R3-P4: items 9 + 10, contracts 11 + 12).
//   R3P4-1  item 9 requests: per website with Search Console, the last 28 complete days + the 28 days before / from each new link date (a date
//           whose second window is not complete asks only the first; a link read in full is never asked again; no property = no request)
//   R3P4-2  item 9 readings in LB Assemble: impressions / clicks / position before and after; "likely helped" only when impressions rose, nothing
//           else reached the page and the site's other pages rose less; shared credit = "possibly"; other pages rose as much = "no clear effect";
//           the second window not complete = "too early" with the first window's numbers
//   R3P4-3  item 9 rule: with no Search Console reading the position reading stays and can never say "likely helped"; a final stored reading kept
//   R3P4-4  contract 12: the scorecard row (week, real referring sites, impressions of linked pages, links won, AI Named rate; null = not measured)
//   R3P4-5  item 10 + contract 11: the anchor mix of the live links (brand, domain, page title, generic, exact keyword; per keyword share; the
//           warning above 10% with no minimum; a small sample said plainly), the report line, lost rows keep the rel; the wiring
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, reset, begin, guard } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  const V5 = path.join(__dirname, '..', 'v5', 'code'); const rd = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const WF = path.join(__dirname, '..', 'workflows'); const wf = (f) => { const x = JSON.parse(fs.readFileSync(path.join(WF, f), 'utf8')); return Array.isArray(x) ? x[0] : x; };
  const DAY = 864e5; const ymd = (t) => new Date(t).toISOString().slice(0, 10); const ago = (d) => ymd(Date.now() - d * DAY);

  const DSID = 'site_devaicon-com', DDOM = 'devaicon.com', DH = 'https://devaicon.com';
  const dPlan = (o = {}) => ({ site_id: DSID, domain: DDOM, email: '', callback_url: '', request_id: 'r3p4', on_demand: false, free_only: false, competitors: ['competenza.ae'], serp_rivals: [], ai_rivals: [],
    topics: ['custom ai solutions uae', 'open edx services', 'ai automation services'], services: ['Open edX Services', 'AI automation services', 'Custom AI solutions'],
    pages: [{ url: DH + '/', title: 'Devaicon', keyword: 'Devaicon', kind: 'home' }, { url: DH + '/capabilities/open-edx-services', title: 'Open edX Services | Devaicon', keyword: 'open edx services', kind: 'money' },
      { url: DH + '/services/ai-automation', title: 'AI automation services | Devaicon', keyword: 'ai automation services', kind: 'money' }, { url: DH + '/services/custom-ai-solutions-uae', title: 'Custom AI solutions in the UAE | Devaicon', keyword: 'custom ai solutions uae', kind: 'money' }],
    home: DH + '/', profile: { business_type: 'AI and software development company', author_name: 'Devaicon', author_job_title: '' }, brand: 'Devaicon', brand_known: true, brand_names: ['Devaicon'], country: 'United Arab Emirates', country_iso: 'AE', language_code: 'en',
    accreditation: '', budget: 10, due: { listings: false }, state: {}, ...o });
  const L = (ref, to, first, o = {}) => ({ site_id: DSID, domain: DDOM, ref_domain: ref, kind: 'web', from_url: 'https://' + ref + '/post', to_url: DH + to, anchor: 'Devaicon', rel: 'follow', link_type: 'editorial', status: 'live', verify: 'found', first_seen: first, seo_value: 40, ...o });
  // the new links: t0 45 / 60 / 55 / 90 / 12 days ago, plus the first row ever recorded (tracking start, never a new link)
  const T = { a: ago(45), b: ago(60), b2: ago(55), c: ago(90), e: ago(12) };
  const ledger = [L('oldsite-example.com', '/', ago(150)), L('alpha-news.com', '/services/ai-automation', T.a), L('beta-blog.com', '/capabilities/open-edx-services', T.b),
    L('gamma-review.org', '/capabilities/open-edx-services', T.b2), L('delta-mag.io', '/services/custom-ai-solutions-uae', T.c), L('epsilon-dir.net', '/', T.e)];
  // what Search Console says for each new link date's windows: the linked page, and the site's other pages (/about, /blog/x, /contact)
  const SPEC = { [T.a]: { page: '/services/ai-automation', b: [20, 1, 30], a: [80, 4, 18], ob: 100, oa: 100 }, [T.b]: { page: '/capabilities/open-edx-services', b: [10, 0, 40], a: [60, 2, 22], ob: 100, oa: 100 },
    [T.b2]: { page: '/capabilities/open-edx-services', b: [15, 0, 38], a: [60, 2, 22], ob: 100, oa: 100 }, [T.c]: { page: '/services/custom-ai-solutions-uae', b: [30, 1, 25], a: [50, 2, 21], ob: 300, oa: 600 },
    [T.e]: { page: '/', b: [40, 3, 9], a: [40, 3, 9], ob: 100, oa: 100 } };
  const CURRENT = { '/': 40, '/services/ai-automation': 80, '/capabilities/open-edx-services': 60, '/services/custom-ai-solutions-uae': 50, '/about': 100 };
  const grow = (k, v, c, pos) => ({ keys: [DH + k], impressions: v, clicks: c, position: pos, ctr: 0 });
  const answerFor = (r) => {
    if (r.side === 'current') return { rows: Object.entries(CURRENT).map(([k, v]) => grow(k, v, 1, 12)), responseAggregationType: 'byPage' };
    const t0 = r.side === 'before' ? ymd(Date.parse(r.to + 'T00:00:00Z') + DAY) : r.from; const sp = SPEC[t0]; if (!sp) return { responseAggregationType: 'byPage' };
    const v = r.side === 'before' ? sp.b : sp.a; const o = r.side === 'before' ? sp.ob : sp.oa;
    return { responseAggregationType: 'byPage', rows: [grow(sp.page, v[0], v[1], v[2]), grow('/about', Math.round(o / 3), 0, 15), grow('/blog/x', Math.round(o / 3), 0, 15), grow('/contact', o - 2 * Math.round(o / 3), 0, 15)] };
  };
  const SITES = [{ site_id: DSID, domain: DDOM, gsc_property: 'sc-domain:devaicon.com' }];
  const commonMocks = (o = {}) => {
    mock('LB Plan', [{ json: dPlan(o.plan || {}) }]); mock('Load Sites', items(o.sites || SITES)); mock('Load Backlinks', items(o.ledger || ledger)); mock('Load Link Impact', items(o.stored || []));
  };
  const requestsOf = async (o = {}) => { reset(); commonMocks(o); return (await run('LB Impact Requests', [{ json: {} }])).map(x => x.json); };
  const assemble = async (o = {}) => {
    const reqs = await requestsOf(o);
    commonMocks(o);
    mock('LB Impact Requests', reqs.map(j => ({ json: j }))); mock('GSC LB Impact Query', reqs.map(r => ({ json: r.skip ? {} : (o.answer ? o.answer(r) : answerFor(r)) })));
    mock('Load Link Prospects', items(o.prospects || [])); mock('Load Link Outreach', items(o.outreach || [])); mock('Load AIR Kill (LB)', items([])); mock('Load Monitors', items([{ site_id: DSID, domain: DDOM }]));
    mock('Load Backlink Snapshots', items(o.snaps || [])); mock('Load AI Visibility (LB)', items(o.vis || []));
    for (const n of ['Load Listings', 'Load Query History', 'Load Content Log', 'LB Source Requests', 'Fetch LB Sources', 'LB Second Requests', 'Fetch LB Second', 'LB DFS Requests', 'Run LB DFS', 'LB Page Requests', 'Fetch LB Pages']) mock(n, items([]));
    const A = (await run('LB Assemble', [{ json: {} }]))[0].json;
    return { reqs, A, imp: (ref) => (A.impact_rows || []).find(r => r.kind === 'link' && r.ref_domain === ref) || {} };
  };

  await guard('R3P4-1 impact requests', async () => {
    const SN = 'R3P4-1 (item 9) Search Console by page: the last 28 days, then the 28 days before / from each new link date; complete windows only; never asked twice'; begin(SN); const check = mkCheck(SN);
    const reqs = await requestsOf();
    const sides = (s) => reqs.filter(r => r.side === s);
    console.log('   R3P4-1 ->', J(reqs.map(r => [r.side, r.from, r.to])));
    check('one request for the last 28 complete days (the scorecard), ending 3 days ago', sides('current').length === 1 && sides('current')[0].to === ago(3) && sides('current')[0].from === ago(30), J(sides('current')));
    check('five new links: five "before" windows (the tracking-start row is not a new link)', sides('before').length === 5 && !reqs.some(r => r.from === ymd(Date.parse(ago(150) + 'T00:00:00Z') - 28 * DAY)), J(sides('before').map(r => r.to)));
    check('four "after" windows: the link first seen 12 days ago has no complete second window yet', sides('after').length === 4 && !sides('after').some(r => r.from === T.e), J(sides('after').map(r => r.from)));
    const r0 = reqs.find(r => r.side === 'after');
    check('each request asks by page, final data, on the website\'s own property (sc-domain:devaicon.com)', r0 && r0.body.dimensions[0] === 'page' && r0.body.dataState === 'final' && /sc-domain%3Adevaicon\.com\/searchAnalytics\/query$/.test(r0.url) && r0.body.rowLimit === 25000, J(r0));
    check('a window is 28 days (before: t0-28 .. t0-1; after: t0 .. t0+27)', reqs.some(r => r.side === 'before' && r.from === ymd(Date.parse(T.a + 'T00:00:00Z') - 28 * DAY) && r.to === ymd(Date.parse(T.a + 'T00:00:00Z') - DAY)) && reqs.some(r => r.side === 'after' && r.from === T.a && r.to === ymd(Date.parse(T.a + 'T00:00:00Z') + 27 * DAY)), '');
    const stored = [{ site_id: DSID, kind: 'link', ref_domain: 'alpha-news.com', target_url: DH + '/services/ai-automation', basis: 'search_console', window_days: 28, verdict: 'likely_helped' }];
    const again = await requestsOf({ stored });
    check('a link already read in full is never asked again (both its windows gone)', !again.some(r => r.from === T.a || r.to === ymd(Date.parse(T.a + 'T00:00:00Z') - DAY)) && again.length === reqs.length - 2, J(again.map(r => [r.side, r.from])));
    const none = await requestsOf({ sites: [{ site_id: DSID, domain: DDOM, gsc_property: '' }] });
    check('no Search Console property: no request, the IF is skipped', none.length === 1 && none[0].skip === true, J(none));
  });

  await guard('R3P4-2 impact readings', async () => {
    const SN = 'R3P4-2 (item 9) before / after impressions, clicks and position; "likely helped" only when impressions rose, nothing else changed and the other pages rose less'; begin(SN); const check = mkCheck(SN);
    const { A, imp } = await assemble();
    console.log('   R3P4-2 ->', J((A.impact_rows || []).filter(r => r.kind === 'link').map(r => [r.ref_domain, r.verdict, r.base_impressions, r.impressions, r.other_changes, r.basis])));
    const a = imp('alpha-news.com');
    check('alpha-news.com: impressions 20 -> 80, clicks 1 -> 4, position 30 -> 18 over 28 days each', a.base_impressions === 20 && a.impressions === 80 && a.base_clicks === 1 && a.clicks === 4 && a.base_position === 30 && a.position === 18 && a.window_days === 28 && a.basis === 'search_console', J(a));
    check('alpha-news.com: nothing else reached the page and the other pages stayed flat -> likely helped', a.verdict === 'likely_helped' && a.other_changes === 0 && a.page_lift === 300 && a.control_lift === 0, J([a.verdict, a.other_changes, a.page_lift, a.control_lift, a.note]));
    const b = imp('beta-blog.com'), g = imp('gamma-review.org');
    check('beta-blog.com and gamma-review.org link one page within the same weeks: credit shared, "possibly helped", never "likely"', b.verdict === 'possibly_helped' && g.verdict === 'possibly_helped' && b.other_changes >= 1 && /credit shared/.test(b.note), J([b.verdict, g.verdict, b.other_changes, b.note]));
    const d = imp('delta-mag.io');
    check('delta-mag.io: the page rose (30 -> 50) but the site\'s other pages doubled: no clear effect, said why', d.verdict === 'no_effect_yet' && d.control_lift === 100 && /rose as much/.test(d.note), J([d.verdict, d.page_lift, d.control_lift, d.note]));
    const e = imp('epsilon-dir.net');
    check('epsilon-dir.net (12 days): too early, the 28 days before already shown (40 impressions), the after side empty', e.verdict === 'too_early' && e.base_impressions === 40 && (e.impressions == null) && e.window_days === 0, J(e));
    check('the stored row carries the new columns (base_impressions, impressions, window_days, other_changes, page_lift, control_lift, basis, rel)', ['base_impressions', 'impressions', 'window_days', 'other_changes', 'page_lift', 'control_lift', 'basis'].every(k => k in a) && a.rel === 'follow', Object.keys(a).join(',') + ' rel=' + a.rel);
    // Impact Rows feeds the save with exact columns, the new ones included
    mock('LB Rows', [{ json: { site_id: DSID, impact_rows: A.impact_rows } }]);
    const ir = (await run('Impact Rows', [{ json: {} }])).map(x => x.json).find(r => r.ref_domain === 'alpha-news.com') || {};
    check('Impact Rows passes the new columns to the save node', ir.base_impressions === 20 && ir.impressions === 80 && ir.basis === 'search_console', J(ir));
  });

  await guard('R3P4-3 impact rule fallbacks', async () => {
    const SN = 'R3P4-3 (item 9) no Search Console reading: the position reading stays and never says "likely helped"; a final stored reading is kept'; begin(SN); const check = mkCheck(SN);
    const LBI = new Function('const LK = { footprints: () => new Set() };\n' + rd('_lb_impact.js') + '\nreturn LBI;')();
    const pos = { site_id: DSID, kind: 'link', ref_domain: 'x.com', target_url: DH + '/a', t0: ago(70), weeks: 10, base_position: 20, base_clicks: 2, position: 9, clicks: 5, page_change: 11, control_change: 0, control_spread: 0.5, effect: 11, verdict: 'likely_helped', note: 'position 20 → 9 vs the site\'s other pages +0', keyword: 'k', updated_at: 'now' };
    const none = LBI.merge(pos, LBI.read({ site_id: DSID, t0: ago(70), target_url: DH + '/a', now: new Date(), T: new Map(), other_changes: 0 }), null);
    check('no Search Console tables: "likely helped" by position becomes "possibly helped", basis positions, the reason said', none.verdict === 'possibly_helped' && none.basis === 'positions' && /read by position only/.test(none.note), J([none.verdict, none.basis, none.note]));
    const failedT = new Map([[DSID + '|' + ymd(Date.parse(ago(70) + 'T00:00:00Z') - 28 * DAY) + '|' + ymd(Date.parse(ago(70) + 'T00:00:00Z') - DAY), { ok: false, pages: new Map(), error: 'forbidden' }]]);
    const failed = LBI.merge(pos, LBI.read({ site_id: DSID, t0: ago(70), target_url: DH + '/a', now: new Date(), T: failedT, other_changes: 0 }), null);
    check('a refused Search Console answer is no reading either (never a 0 that reads as no impressions)', failed.verdict === 'possibly_helped' && failed.base_impressions == null, J([failed.verdict, failed.base_impressions]));
    const fin = { verdict: 'no_effect_yet', basis: 'search_console', window_days: 28, base_impressions: 12, impressions: 14, note: 'kept', weeks: 9 };
    const kept = LBI.merge({ ...pos, weeks: 12 }, LBI.read({ site_id: DSID, t0: ago(70), target_url: DH + '/a', now: new Date(), T: new Map(), other_changes: 0 }), fin);
    check('a stored reading with both full windows is final: its numbers and verdict are kept, weeks move on', kept.verdict === 'no_effect_yet' && kept.base_impressions === 12 && kept.impressions === 14 && kept.weeks === 9, J(kept));
    const zero = new Map(); const t0 = ago(60); const w = LBI.windows(t0, new Date());
    zero.set(DSID + '|' + w.before_from + '|' + w.before_to, { ok: true, pages: new Map([['devaicon.com/about', { clicks: 0, impressions: 50, position: 10 }]]) });
    zero.set(DSID + '|' + w.after_from + '|' + w.after_to, { ok: true, pages: new Map([['devaicon.com/about', { clicks: 0, impressions: 50, position: 10 }]]) });
    const z = LBI.read({ site_id: DSID, t0, target_url: DH + '/new', now: new Date(), T: zero, other_changes: 0 });
    check('a page with no impressions before or after: "can\'t tell", not "no effect"', z.verdict === 'cant_tell' && z.base_impressions === 0 && z.impressions === 0, J(z));
    const small = new Map(); small.set(DSID + '|' + w.before_from + '|' + w.before_to, { ok: true, pages: new Map([['devaicon.com/p', { clicks: 0, impressions: 100, position: 10 }]]) });
    small.set(DSID + '|' + w.after_from + '|' + w.after_to, { ok: true, pages: new Map([['devaicon.com/p', { clicks: 0, impressions: 112, position: 10 }]]) });
    const s = LBI.read({ site_id: DSID, t0, target_url: DH + '/p', now: new Date(), T: small, other_changes: 0 });
    check('100 -> 112 impressions is inside normal week to week change (2 x the square root): no clear effect', s.verdict === 'no_effect_yet' && /normal week to week/.test(s.note), J([s.verdict, s.note]));
  });

  await guard('R3P4-4 scorecard', async () => {
    const SN = 'R3P4-4 (contract 12) one scorecard row per site and week: real referring sites, impressions of linked pages, links won, AI Named rate'; begin(SN); const check = mkCheck(SN);
    const won = { site_id: DSID, domain: DDOM, prospect_domain: 'alpha-news.com', type: 'gap', status: 'contacted', score: 40, fit: 0.5, fit_reason: '', reason_code: '', checks_json: '{}', page_url: '', page_title: '', evidence: '', contacts_json: '[]', contact_email: '', contact_form_url: '', country: '', language: 'en', target_url: DH + '/services/ai-automation', target_reason: '', anchor_hint: '', anchor_text: '', sequence_json: '[{"step":0,"subject":"s","body":"b"}]', deadline: '', drafted_at: ago(80), checked_at: ago(7), request_id: '' };
    const { A } = await assemble({ outreach: [won], prospects: [{ site_id: DSID, domain: DDOM, prospect_domain: 'alpha-news.com', type: 'gap', status: 'won', won_at: ago(45), contacted_at: ago(80) }],
      snaps: [{ site_id: DSID, checked_at: ago(14), real_domains: 4 }, { site_id: DSID, checked_at: ago(2), real_domains: 6 }], vis: [{ site_id: DSID, checked_at: ago(9), mention_rate: 8 }, { site_id: DSID, checked_at: ago(3), mention_rate: 12.5 }] });
    const sc = (A.scorecard_rows || [])[0] || {};
    console.log('   R3P4-4 ->', J(sc));
    check('the row is keyed by site and ISO week (2026-Www) with created_at', sc.site_id === DSID && /^\d{4}-W\d{2}$/.test(sc.week || '') && !!sc.created_at, J(sc));
    check('real referring sites from the latest backlink check (6, not 4)', sc.real_domains === 6, J(sc.real_domains));
    check('impressions of the pages real links point to over the last 28 days: 40 + 80 + 60 + 50 = 230 (/about has no link)', sc.linked_pages_impressions === 230, J(sc.linked_pages_impressions));
    check('links won = the funnel\'s won stage (1)', sc.links_won === 1, J(sc.links_won));
    check('AI "Named" rate from the latest AI visibility run (12.5%)', sc.named_rate === 12.5, J(sc.named_rate));
    mock('LB Assemble', [{ json: A }]);
    const lbr = (await run('LB Rows', [{ json: {} }]))[0].json;
    check('LB Rows passes the scorecard row on', (lbr.scorecard_rows || []).length === 1, J(lbr.scorecard_rows));
    mock('LB Rows', [{ json: lbr }]);
    const scr = (await run('Scorecard Rows', [{ json: {} }])).map(x => x.json);
    check('Scorecard Rows writes exactly the table columns', scr.length === 1 && J(Object.keys(scr[0]).sort()) === J(['created_at', 'domain', 'linked_pages_impressions', 'links_won', 'named_rate', 'real_domains', 'site_id', 'week']), J(scr));
    const { A: B2 } = await assemble({ sites: [{ site_id: DSID, domain: DDOM, gsc_property: '' }] });
    const sc2 = (B2.scorecard_rows || [])[0] || {};
    check('nothing measured yet: null, never a 0 that reads as a measurement (no Search Console, no backlink check, no AI run)', sc2.linked_pages_impressions === null && sc2.real_domains === null && sc2.named_rate === null && sc2.links_won === 0, J(sc2));
  });

  await guard('R3P4-5 anchor mix and labels', async () => {
    const SN = 'R3P4-5 (item 10 + contract 11) the anchor mix of the live links, per keyword shares, the warning above 10% with no minimum; lost rows keep the rel; wiring'; begin(SN); const check = mkCheck(SN);
    const B = require('./fixtures_bl410'); const D = B.DOMAIN, SID = B.SITE;
    reset();
    mock('Load Sites', B.sites()); mock('Load Ladders', B.ladders()); mock('Load Monitors', B.monitors({ link_builder: true })); mock('Load Profiles', B.profiles()); mock('Load Backlink Snapshots', [{ json: {} }]);
    mock('Load Link Prospects', [{ json: {} }]); mock('Load Content Log', [{ json: {} }]); mock('Load Case Studies', [{ json: {} }]); mock('Load Backlinks', [{ json: {} }]); mock('Load Link Imports', [{ json: {} }]); mock('Load Link Graph', [{ json: {} }]);
    const P = (await run('BL Plan', store['Load Link Graph']))[0].json;
    check('BL Plan hands the tracked keywords and the ladder head searches to the anchor check', (P.anchor_keywords || []).includes('e invoicing in uae') && (P.anchor_keywords || []).includes('peppol uae') && (P.anchor_keywords || []).includes('e invoicing uae'), J(P.anchor_keywords));
    mock('BL Plan', [{ json: { ...P, mode: 'light', on_demand: true } }]);
    mock('Load Pages (BL)', [{ json: { site_id: SID, url: 'https://techand.ai/insights/e-invoicing-in-uae-guide', title: 'E-invoicing in the UAE: a 2026 guide | Techand Systems', h1: '' } }]);
    const row = (ref, anchor, o = {}) => ({ site_id: SID, domain: D, ref_domain: ref, kind: 'web', status: 'live', verify: 'found', verified_at: new Date(Date.now() - 5 * DAY).toISOString(), miss_count: 0, first_seen: '2026-10-01', last_seen: ymd(Date.now()), sources: 'dfs', seo_value: 30, link_type: 'editorial',
      from_url: 'https://' + ref + '/p', to_url: 'https://techand.ai/', anchor, rel: 'follow', placement: 'content', _now: ['dfs'], ...o });
    const rows = [row('a1-example.com', 'Techand Systems'), row('a2-example.com', 'https://techand.ai/'), row('a3-example.com', 'E-invoicing in the UAE: a 2026 guide'), row('a4-example.com', 'click here'),
      row('a5-example.com', 'e invoicing in uae'), row('a6-example.com', 'E-Invoicing in UAE'), row('a7-example.com', 'peppol uae'), row('a8-example.com', 'erp partner dubai'),
      row('lostpartner-example.com', 'Techand', { status: 'at_risk', miss_count: 1, verify: 'missing', rel: 'nofollow', link_type: 'partner' })];
    const entries = rows.map(pv => ({ ref_domain: pv.ref_domain, kind: 'web', sources: pv._now, from_url: pv.from_url, to_url: '', anchor: pv.anchor, rel: '', placement: '', pages: [{ url: pv.from_url }], prev: pv, authority: 0, visits: 0, visits_28d: 0, key_events: 0, ai_cited: false }));
    mock('Link Merge', [{ json: { site_id: SID, domain: D, mode: 'light', entries, won_domains: [], mention_pages: [], list_pages: [], cc_gap: [], sources: {} } }]);
    mock('Verify Links', [{ json: { site_id: SID, domain: D, purpose: 'link', ref_domain: 'lostpartner-example.com', url: 'https://lostpartner-example.com/p', verify: 'missing' } }]);
    for (const n of ['BL Requests', 'Run BL Requests', 'Gap Requests', 'Run Gap Requests', 'Authority Requests', 'Run Authority', 'DR Requests', 'Fetch DR', 'Link Analyst Jobs', 'Link Analyst']) mock(n, [{ json: { skip: true } }]);
    const R = (await run('Parse Backlinks', store['Verify Links']))[0].json;
    const M = (R.anchors || {}).mix || {};
    console.log('   R3P4-5 ->', J({ groups: M.groups, by_keyword: M.by_keyword, over: M.over, note: M.note }));
    check('eight live linking sites in the mix (the lost one out)', M.sites === 8, J(M.sites));
    check('groups: brand 1, domain 1, page title 1, generic 1, exact keyword 3, other 1', M.groups && M.groups.brand === 1 && M.groups.domain === 1 && M.groups.title === 1 && M.groups.generic === 1 && M.groups.exact === 3 && M.groups.other === 1, J(M.groups));
    const kw = (k) => (M.by_keyword || []).find(x => x.keyword === k) || {};
    check('per keyword share of the linking sites: "e invoicing in uae" 2 of 8 = 25%, "peppol uae" 1 of 8 = 12.5%', kw('e invoicing in uae').sites === 2 && kw('e invoicing in uae').share === 25 && kw('peppol uae').share === 12.5, J(M.by_keyword));
    check('both are above the default 10% and warned with only 8 sites (no 10-site minimum)', (M.over || []).length === 2 && M.limit_default === 10, J(M.over));
    check('the small sample is said plainly', M.small_sample === true && /Only 8 linking sites so far/.test(M.note || ''), J(M.note));
    const lostRow = (R.lost || []).find(l => l.from_domain === 'lostpartner-example.com') || {};
    check('contract 11: a lost link keeps the rel our check read (nofollow), so the app labels it', lostRow.rel === 'nofollow', J(lostRow));
    mock('Parse Backlinks', [{ json: { ...R, mode: 'full' } }]); mock('Prospect Rows', [{ json: { skip: true } }]);   // the anchor block is in the monthly (full) report
    const rep = (await run('BL Report', store['Parse Backlinks']))[0].json;
    check('the backlink report prints the mix and warns on the two searches above 10%', /exact keyword 37\.5%/.test(rep.html || '') && /&quot;e invoicing in uae&quot;, &quot;peppol uae&quot; above 10% of your linking sites|"e invoicing in uae", "peppol uae" above 10% of your linking sites/.test(rep.html || ''), String(rep.html || '').slice(0, 200));
    // wiring
    const lb = wf('SEO_Agent_Link_Builder.json'), bl = wf('SEO_Agent_Backlink_Monitor.json'), main = fs.readFileSync(path.join(WF, 'SEO_Agent_v4.json'), 'utf8');
    const node = (w, n) => w.nodes.find(x => x.name === n); const to = (w, n, i = 0) => (((w.connections[n] || {}).main || [])[i] || []).map(t => t.node);
    const g = node(lb, 'GSC LB Impact Query');
    check('Link Builder: LB Second -> LB Impact Requests -> Any LB Impact? -> GSC LB Impact Query -> LB Assemble (Google service account, retried, never fails the run)',
      g && g.credentials && g.credentials.googleApi && g.onError === 'continueRegularOutput' && g.retryOnFail === true && to(lb, 'LB Impact Requests')[0] === 'Any LB Impact?' && to(lb, 'Any LB Impact?', 0)[0] === 'GSC LB Impact Query' && to(lb, 'Any LB Impact?', 1)[0] === 'LB Assemble' && to(lb, 'GSC LB Impact Query')[0] === 'LB Assemble' && to(lb, 'Fetch LB Second').includes('LB Impact Requests'), J(g && { cred: g.credentials, onError: g.onError }));
    const sv = node(lb, 'Save Backlink Scorecard');
    check('Link Builder saves the scorecard (seo_backlink_scorecard, upsert by site + week) between the impact save and the cache rows', sv && J(sv.parameters).includes('seo_backlink_scorecard') && to(lb, 'Save Link Impact')[0] === 'Scorecard Rows' && to(lb, 'Save Backlink Scorecard')[0] === 'LB Cache Rows' && !!node(lb, 'Ensure Backlink Scorecard Table'), J(sv && sv.parameters).slice(0, 300));
    check('Backlink Monitor loads our pages\' titles (Load Pages (BL)) and Parse Backlinks carries the anchor kit', !!node(bl, 'Load Pages (BL)') && /const BLA = \(\(\) => \{/.test(node(bl, 'Parse Backlinks').parameters.jsCode), '');
    check('neither new kit reaches the main workflow (round-3 rule)', !main.includes('const LBI = (() =>') && !main.includes('const BLA = (() =>'), '');
  });
};
