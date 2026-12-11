// R3P2-1..R3P2-4 (backlinks upgrade round 3, 2026-12-11, package R3-P2):
//   R3P2-1  contract 9 PITCH ON DEMAND: the Link Builder API takes `only = { prospect_domain, type, page_url?, target_url? }` (refused when it is
//           not one), hands it to the run, and that run reads, judges and drafts ONE prospect: no journalist request, listing, Wayback, podcast
//           or DataForSEO search, one page read, one writer job, the impact rows and the stall streak untouched; a competitor gets its reason;
//           a prospect that already has a draft is never rewritten ("exists")
//   R3P2-2  item 3 in the Link Builder: a mention asks for OUR page it is about (40% topic match on the words around it), else the homepage,
//           the link text stays the brand; a page that names the owner (Sara Khan) with a topic beside it is a mention; the owner's name
//           alone (a footballer of the same name) is not
//   R3P2-3  item 3 in the Backlink Monitor: the owner's name (the profile's author, a person's name of 2+ words; never "Technical Team") is
//           searched with the business name and a topic (free web search); a page naming the owner with a topic is a mention; job boards,
//           spam and link farms leave the mention list itself (listed apart with the reason)
//   R3P2-4  item 5 backlink gap: up to 5 tracked competitors in ONE gap call; a site counts only when it links to 2+ of them and not to us;
//           the page on it that links to a competitor is looked up (fewest calls, capped), so the gap prospect carries a real page; its cost
//           is in the run's DataForSEO figure; each gap row says why it will not be pitched when it will not
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const pj = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  const F = require('./fixtures_lb413');
  const B = require('./fixtures_bl410');
  const html = (title, body) => '<!doctype html><html lang="en"><head><title>' + title + '</title></head><body><main>' + body + '</main></body></html>';

  // ---- the Link Builder with the S30 fixtures (techand.ai), started by Manual Run ----
  const loadLB = (o = {}) => { mock('Load Sites', F.sites()); mock('Load Ladders', F.ladders()); mock('Load Monitors', F.monitors()); mock('Load Profiles', o.profiles || F.profiles());
    mock('Load Link Prospects', F.prospects().map(j => ({ json: j }))); mock('Load Link Outreach', (o.outreach || F.outreachPrev()).map(j => ({ json: j }))); mock('Load Listings', F.listingsPrev().map(j => ({ json: j }))); mock('Load Link Impact', [{ json: {} }]);
    mock('Load Backlinks', F.ledger().map(j => ({ json: j }))); mock('Load Backlink Snapshots', F.snaps().map(j => ({ json: j }))); mock('Load Content Log', [{ json: {} }]); mock('Load AI Targets', F.targets().map(j => ({ json: j })));
    mock('Load Query History', F.queries().map(j => ({ json: j }))); mock('Load Rank History', F.ranks().map(j => ({ json: j }))); mock('Load Cache (Links)', F.cache().map(j => ({ json: j }))); };
  const sourceFor = (r) => r.kind === 'press' ? F.bsky(r.topic ? [] : [F.onTopicPost()]) : r.kind === 'wayback' ? F.cdx() : { statusCode: 200, data: '{"results":[]}' };
  const pitchRun = async (only, o = {}) => {
    loadLB(o); mock('Manual Run', { body: { domain: 'techand.ai', only } });
    const P = (await run('LB Plan', store['Load Cache (Links)']))[0].json;
    const SR = (await run('LB Source Requests', [{ json: P }])).map(r => r.json); mock('Fetch LB Sources', SR.map(r => sourceFor(r)));
    const DR = (await run('LB DFS Requests', [{ json: P }])).map(r => r.json); mock('Run LB DFS', DR.map(() => F.dfsBroken()));
    const PR = (await run('LB Page Requests', [{ json: {} }])).map(r => r.json); mock('Fetch LB Pages', PR.map(r => F.fetchPage(r.url)));
    const S2 = (await run('LB Second Requests', [{ json: {} }])).map(r => r.json); mock('Fetch LB Second', S2.map(r => F.fetchPage(r.url)));
    const AS = (await run('LB Assemble', [{ json: {} }]))[0].json;
    return { P, SR, DR, PR, S2, AS, O: (d, t) => (AS.outreach_rows || []).find(x => x.prospect_domain === d && (!t || x.type === t)) || {} };
  };

  // ================= R3P2-1 =================
  await guard('R3P2-1 pitch on demand', async () => {
    reset(); const SN = 'R3P2-1 (contract 9) a pitch for ONE prospect: the API takes `only`, the run reads, judges and drafts that one only, nothing sent'; begin(SN); const check = mkCheck(SN);
    const MENTION = 'https://erpdaily.ae/2026/09/uae-e-invoicing-partners';
    // the API front door
    const v1 = (await run('LB API Validate', { body: { domain: 'techand.ai', only: { prospect_domain: 'https://www.ErpDaily.ae/x', type: 'mention', page_url: MENTION } } }))[0].json;
    const v2 = (await run('LB API Validate', { body: { domain: 'techand.ai', only: { prospect_domain: 'erpdaily.ae', type: 'Make A Pitch' } } }))[0].json;
    const v3 = (await run('LB API Validate', { body: { domain: 'techand.ai', only: { prospect_domain: 'erpdaily.ae', type: 'gap', page_url: 'javascript:alert(1)' } } }))[0].json;
    const v4 = (await run('LB API Validate', { body: { domain: 'techand.ai' } }))[0].json;
    check('API: `only` is read and normalised (the prospect domain bare, the page kept)', v1.ok && v1.only && v1.only.prospect_domain === 'erpdaily.ae' && v1.only.type === 'mention' && v1.only.page_url === MENTION, J(v1));
    check('API: an `only` that is not one is refused with the reason (a type that is no pitch type, a page that is not http(s))', v2.ok === false && /only\.type/.test(v2.error) && v3.ok === false && /only\.page_url/.test(v3.error), J([v2.error, v3.error]));
    check('API: a normal run carries no `only` (null)', v4.ok && v4.only == null, J(v4));
    mock('LB API Validate', [{ json: v1 }]);
    const pay = (await run('LB Payload', [{ json: {} }]))[0].json;
    check('the run\'s input carries `only` to Manual Run', pay.only && pay.only.prospect_domain === 'erpdaily.ae' && pay.only.type === 'mention', J(pay));
    // the run
    const R = await pitchRun({ prospect_domain: 'erpdaily.ae', type: 'mention', page_url: MENTION });
    console.log('   R3P2-1 pitch ->', J({ due: R.P.due, budget: R.P.budget, reads: R.PR.map(r => [r.kind, r.url]), rows: (R.AS.outreach_rows || []).map(o => [o.prospect_domain, o.type, o.status]), jobs: (R.AS.jobs || []).map(j => j.prospect_domain), pitch: R.AS.pitch }));
    check('plan: the one prospect, one writer job at most, nothing searched (every source off), never a free check', R.P.only && R.P.only.prospect_domain === 'erpdaily.ae' && R.P.budget === 1 && Object.values(R.P.due || {}).every(x => x === false) && R.P.free_only === false, J([R.P.only, R.P.budget, R.P.due]));
    check('sources: no per-site search (only the one shared journalist-request read the fetch node needs)', R.SR.length === 1 && R.SR[0].kind === 'press' && !R.SR[0].site_id, J(R.SR.map(r => [r.kind, r.site_id])));
    check('DataForSEO: nothing asked', R.DR.length === 1 && R.DR[0].skip === true, J(R.DR));
    check('pages: exactly one read, the page the person pressed the button on', R.PR.length === 1 && R.PR[0].kind === 'prospect' && R.PR[0].prospect_domain === 'erpdaily.ae' && R.PR[0].url === MENTION, J(R.PR));
    check('verdict: rows for that site only (no journalist request, no other prospect, no stored row re-judged), ready with its contact', (R.AS.outreach_rows || []).length >= 1 && R.AS.outreach_rows.every(o => o.prospect_domain === 'erpdaily.ae') && R.O('erpdaily.ae', 'mention').status === 'ready', J((R.AS.outreach_rows || []).map(o => [o.prospect_domain, o.type, o.status])));
    check('one writer job, that prospect; the pitch summary says it goes to the writer', (R.AS.jobs || []).length === 1 && R.AS.jobs[0].prospect_domain === 'erpdaily.ae' && R.AS.pitch && R.AS.pitch.state === 'to_draft', J([(R.AS.jobs || []).map(j => j.prospect_domain), R.AS.pitch]));
    check('no impact rows rewritten and no listing rows on a pitch run', Array.isArray(R.AS.impact_rows) && R.AS.impact_rows.length === 0 && (R.AS.listing_rows || []).length === 0, J([(R.AS.impact_rows || []).length, (R.AS.listing_rows || []).length]));
    const WI = (await run('LB Writer Input', [{ json: {} }]))[0].json;
    mock('Outreach Sequence Writer', [F.writer(WI.jobs || [])]);
    await run('LB Draft QA', [{ json: {} }]);
    const RW = (await run('LB Rows', [{ json: {} }]))[0].json; const cv = pj((RW.cache_row || {}).value, {});
    const was = pj((F.cache().find(c => /^linkbld:/.test(c.key)) || {}).value, {});
    check('the draft lands in the review queue (drafted or held for an edit), nothing is sent', ['drafted', 'needs_edit'].includes((RW.outreach_rows.find(o => o.prospect_domain === 'erpdaily.ae') || {}).status) && !RW.outreach_rows.some(o => ['contacted', 'sent'].includes(o.status)), J(RW.outreach_rows.map(o => [o.prospect_domain, o.status])));
    check('a pitch run is not a week of the stall streak', (cv.lb_weeks || []).length === (was.lb_weeks || []).length, J([cv.lb_weeks, was.lb_weeks]));
    // a competitor's own page: refused with the reason, no job
    const C = await pitchRun({ prospect_domain: 'bemea.com', type: 'resource' });
    check('a competitor asked for by hand is refused with its reason (never drafted)', C.O('bemea.com', 'resource').status === 'not_fit' && /competing provider/.test(C.O('bemea.com', 'resource').fit_reason) && (C.AS.jobs || []).length === 0 && C.AS.pitch && C.AS.pitch.state === 'not_fit' && /competing/.test(C.AS.pitch.reason), J([C.O('bemea.com'), C.AS.pitch]));
    // a site that already links to us: the reason, not silence
    const L = await pitchRun({ prospect_domain: 'peppol.org', type: 'gap' });
    check('a site that already links to you gets the reason "already links to you"', L.O('peppol.org', 'gap').status === 'not_fit' && /already links to you/.test(L.O('peppol.org', 'gap').fit_reason) && L.AS.pitch && L.AS.pitch.state === 'not_fit', J([L.O('peppol.org'), L.AS.pitch]));
    // a prospect that already has a draft: never read again, never rewritten
    const D = await pitchRun({ prospect_domain: 'invoicefatura.com', type: 'gap' });
    check('a prospect with a draft waiting is not read again and its draft is never replaced by a fresh pitch', D.PR.every(r => r.prospect_domain !== 'invoicefatura.com') && (D.AS.outreach_rows || []).filter(o => o.prospect_domain === 'invoicefatura.com').every(o => !!o.sequence_json) && (D.AS.jobs || []).length === 0
      && D.AS.pitch && ['exists', 'drafted', 'needs_edit'].includes(D.AS.pitch.state) && D.AS.pitch.had_draft === true, J([D.PR, D.AS.pitch, (D.AS.outreach_rows || []).map(o => [o.prospect_domain, o.status, !!o.sequence_json])]));
    // a normal scheduled run is unchanged: no `only`
    loadLB(); delete store['Manual Run'];
    const Pn = (await run('LB Plan', store['Load Cache (Links)']))[0].json;
    check('a scheduled run carries no `only` and keeps its budget and sources', Pn.only == null && Pn.budget === 10 && Pn.due.press === true, J([Pn.only, Pn.budget, Pn.due]));
  });

  // ================= R3P2-2 =================
  await guard('R3P2-2 mention target + owner', async () => {
    reset(); const SN = 'R3P2-2 (item 3) a mention asks for our page it is about, else the homepage; the owner named with a topic is a mention, the name alone is not'; begin(SN); const check = mkCheck(SN);
    loadLB(); delete store['Manual Run'];
    const P = (await run('LB Plan', store['Load Cache (Links)']))[0].json;
    check('plan: the owner\'s name from the business profile (a person, two words)', P.owner_name === 'Sara Khan', J(P.owner_name));
    const pg = (d, title, body) => ({ url: 'https://' + d + '/2026/11/story', page: { statusCode: 200, headers: { 'content-type': 'text/html' }, data: html(title, '<article>' + body + '<p>Write to <a href="mailto:editor@' + d + '">editor@' + d + '</a></p></article>') } });
    const pages = [
      ['providerlist-a.ae', pg('providerlist-a.ae', 'How UAE finance teams pick an e-invoicing provider', '<p>Techand Systems keeps an up-to-date list of the accredited Peppol service providers in the UAE, which finance teams use to pick an accredited provider.</p>')],
      ['dubaievents-b.ae', pg('dubaievents-b.ae', 'Dubai finance breakfast: who came', '<p>Guests at the Dubai finance breakfast on Tuesday included Techand Systems, two banks and a law firm.</p>')],
      ['cfoweekly-c.ae', pg('cfoweekly-c.ae', 'Are UAE companies ready for e-invoicing?', '<p>Sara Khan, who advises companies on e-invoicing in the UAE, said most firms still have to choose an accredited Peppol provider.</p>')],
      ['sportsdaily-d.ae', pg('sportsdaily-d.ae', 'Cup final report', '<p>Sara Khan scored twice in the final match of the season and lifted the cup with her team.</p>')],
    ];
    mock('LB Plan', [{ json: P }]);
    mock('Load Link Prospects', items(pages.map(([d, x]) => ({ site_id: F.SITE, domain: F.DOMAIN, prospect_domain: d, type: 'mention', status: 'new', source_url: x.url, score: 50, detail: 'Mentions you', rank: 0, spam_score: 0 }))));
    mock('Load Link Outreach', [{ json: {} }]); mock('Load AIR Kill (LB)', [{ json: {} }]);
    for (const n of ['Load Listings', 'Load Link Impact', 'Load Content Log', 'LB Source Requests', 'Fetch LB Sources', 'LB Second Requests', 'Fetch LB Second', 'LB DFS Requests', 'Run LB DFS']) mock(n, [{ json: {} }]);
    mock('LB Page Requests', pages.map(([d, x]) => ({ json: { site_id: F.SITE, kind: 'prospect', url: x.url, prospect_domain: d, type: 'mention' } })));
    mock('Fetch LB Pages', pages.map(([, x]) => x.page));
    const A = (await run('LB Assemble', [{ json: {} }]))[0].json; const O = (d) => (A.outreach_rows || []).find(o => o.prospect_domain === d) || {};
    console.log('   R3P2-2 ->', J((A.outreach_rows || []).map(o => [o.prospect_domain, o.status, o.target_url, o.anchor_text, String(o.target_reason).slice(0, 60), String(o.evidence).slice(0, 50)])));
    check('a mention about our accredited-providers guide asks for that guide (not the homepage), link text the brand', O('providerlist-a.ae').status === 'ready' && O('providerlist-a.ae').target_url === F.GUIDE && O('providerlist-a.ae').anchor_text === 'Techand Systems' && /topic match/.test(O('providerlist-a.ae').target_reason), J(O('providerlist-a.ae')));
    check('a mention that matches no page of ours closely asks for the homepage, with the reason', O('dubaievents-b.ae').status === 'ready' && /^https:\/\/techand\.ai\/?$/.test(O('dubaievents-b.ae').target_url) && /homepage/.test(O('dubaievents-b.ae').target_reason), J(O('dubaievents-b.ae')));
    check('a page naming the owner with a topic beside it is a mention: ready, the evidence quotes the owner', O('cfoweekly-c.ae').status === 'ready' && /Sara Khan/.test(O('cfoweekly-c.ae').evidence) && pj(O('cfoweekly-c.ae').checks_json, {}).mention_by === 'owner_topic', J(O('cfoweekly-c.ae')));
    check('the owner\'s name alone (somebody else with the same name) is not a mention of the business', O('sportsdaily-d.ae').status === 'not_fit' && /does not name you/.test(O('sportsdaily-d.ae').fit_reason), J(O('sportsdaily-d.ae')));
    // the writer is told to name their page and ask for our page
    const pr = fs.readFileSync(path.join(__dirname, '..', 'v5', 'prompts', 'link_outreach.txt'), 'utf8');
    const ml = (pr.match(/^- mention:.*$/m) || [''])[0];
    check('the writer: a mention names their page and its address and asks for the page given (not always the homepage)', /their page/.test(ml) && /address/.test(ml) && /page given/.test(ml) && !/link to our homepage\.$/.test(ml), ml);
  });

  // ---- the Backlink Monitor with the BL410 fixtures ----
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const planOn = () => { const src = fs.readFileSync(path.join(CD, 'BL_Plan.js'), 'utf8'); fs.writeFileSync(path.join(CD, 'BL_Plan__r3p2.js'), src.replace('bing: false', 'bing: true')); return { code: 'BL_Plan__r3p2' }; };
  const loadBL = (o = {}) => { mock('Load Sites', B.sites()); mock('Load Ladders', B.ladders()); mock('Load Monitors', B.monitors({ link_builder: true, ...(o.mon || {}) }));
    mock('Load Profiles', o.profiles || B.profiles()); mock('Load Backlink Snapshots', [{ json: {} }]); mock('Load Link Prospects', items(o.prospects || [])); mock('Load Content Log', [{ json: {} }]); mock('Load Case Studies', [{ json: {} }]);
    mock('Load Backlinks', items(o.ledger || [])); mock('Load Link Imports', [{ json: {} }]); mock('Load Link Graph', [{ json: {} }]); };
  const blPlan = async (o = {}) => { reset(); loadBL(o); return (await run('BL Plan', store['Load Link Graph'], planOn()))[0].json; };
  const withAuthor = (a) => [{ json: { ...B.profiles()[0].json, author_name: a } }];
  const row = (ref, x = {}) => ({ site_id: B.SITE, domain: B.DOMAIN, ref_domain: ref, kind: 'web', status: 'live', verify: 'found', verified_at: new Date().toISOString(), miss_count: 0, first_seen: '2026-10-01', last_seen: new Date().toISOString().slice(0, 10), sources: 'dfs', seo_value: 10, link_type: '', anchor: '', from_url: 'https://' + ref + '/p', ...x });
  const parse = async (P, o = {}) => {
    mock('BL Plan', [{ json: { ...P, mode: o.mode || 'light', on_demand: true } }]);
    const entries = (o.ledger || []).map(pv => ({ ref_domain: pv.ref_domain, kind: 'web', sources: pv.status === 'lost' ? [] : ['dfs'], from_url: pv.from_url || '', to_url: '', anchor: pv.anchor || '', rel: '', placement: '', pages: pv.from_url ? [{ url: pv.from_url }] : [], prev: pv, authority: 0, visits: 0 }));
    mock('Link Merge', [{ json: { site_id: P.site_id, domain: P.domain, mode: o.mode || 'light', entries, won_domains: [], mention_pages: [], list_pages: [], cc_gap: o.cc_gap || [], sources: {} } }]);
    mock('Source Requests', [{ json: { skip: true } }]);
    mock('Verify Links', (o.verified || []).length ? o.verified.map(v => ({ json: { site_id: P.site_id, domain: P.domain, purpose: 'link', ...v } })) : [{ json: { skip: true } }]);
    for (const n of ['BL Requests', 'Run BL Requests Answers', 'Authority Requests', 'Run Authority Answers', 'DR Requests', 'Fetch DR', 'Link Analyst Jobs', 'Link Analyst']) mock(n, [{ json: { skip: true } }]);
    mock('Gap Requests', o.greqs ? o.greqs.map(j => ({ json: j })) : [{ json: { skip: true } }]); mock('Run Gap Requests Answers', o.gresps || [{ json: {} }]);
    mock('Gap Page Requests', o.gpreqs ? o.gpreqs.map(j => ({ json: j })) : [{ json: { skip: true } }]); mock('Run Gap Pages Answers', o.gpresps || [{ json: {} }]);
    return (await run('Parse Backlinks', store['Verify Links']))[0].json;
  };

  // ================= R3P2-3 =================
  await guard('R3P2-3 owner name + mention list cleaned', async () => {
    reset(); const SN = 'R3P2-3 (item 3) the owner\'s name is searched (free) and read; job boards, spam and farms leave the mention list itself'; begin(SN); const check = mkCheck(SN);
    const P = await blPlan({ profiles: withAuthor('Layla Haddad') });
    check('plan: the owner\'s name (a person of 2+ words) and two free searches, with the business name and with a topic, never on our own site', P.owner_name === 'Layla Haddad' && (P.owner_queries || []).length === 2 && P.owner_queries.every(q => /^"Layla Haddad" /.test(q) && /-site:techand\.ai$/.test(q)) && P.owner_queries.some(q => /"Techand Systems"/.test(q)), J([P.owner_name, P.owner_queries]));
    const Pt = await blPlan({ profiles: withAuthor('Techand Technical Team') }); const P1 = await blPlan({ profiles: withAuthor('Sara') });
    check('a team or a single word is no owner name: nothing searched', Pt.owner_name === '' && (Pt.owner_queries || []).length === 0 && P1.owner_name === '' && (P1.owner_queries || []).length === 0, J([Pt.owner_name, Pt.owner_queries, P1.owner_name]));
    reset(); loadBL({ profiles: withAuthor('Layla Haddad') }); mock('BL Plan', [{ json: { ...P, mode: 'full' } }]);
    const SR = (await run('Source Requests', [{ json: {} }])).map(r => r.json);
    check('full run: the owner searches go to the free web search, marked as the owner\'s', SR.filter(r => r.kind === 'searx_mention' && r.owner === true).length === 2 && SR.filter(r => r.owner).every(r => /Layla%20Haddad/.test(r.url)), J(SR.filter(r => r.kind === 'searx_mention').map(r => [r.owner, r.url.slice(40, 140)])));
    // the check on the page
    const page = (body) => ({ statusCode: 200, headers: { 'content-type': 'text/html' }, body: html('Story', body) });
    mock('BL Plan', [{ json: P }]);
    mock('Verify Requests', [{ site_id: B.SITE, domain: B.DOMAIN, purpose: 'mention', ref_domain: 'cfoweekly.ae', url: 'https://cfoweekly.ae/e-invoicing-ready' }, { site_id: B.SITE, domain: B.DOMAIN, purpose: 'mention', ref_domain: 'sportsdaily.ae', url: 'https://sportsdaily.ae/cup' }].map(j => ({ json: j })));
    mock('Fetch Linking Pages', [page('<p>Layla Haddad, who advises UAE companies on e-invoicing and Peppol, said most firms are not ready.</p>'), page('<p>Layla Haddad scored twice in the cup final.</p>')]);
    for (const n of ['Link Hop Requests', 'Render Requests']) mock(n, [{ json: { skip: true } }]);
    const VL = (await run('Verify Links', [{ json: {} }])).map(r => r.json); const vl = (d) => VL.find(v => v.ref_domain === d) || {};
    check('a page naming the owner with a topic beside it is a mention (named, by the owner)', vl('cfoweekly.ae').named === true && vl('cfoweekly.ae').who === 'owner' && /Layla Haddad/.test(vl('cfoweekly.ae').context), J(vl('cfoweekly.ae')));
    check('the owner\'s name alone is not a mention', vl('sportsdaily.ae').named === false, J(vl('sportsdaily.ae')));
    // the mention list: the owner's mention kept, a job board, a farm in our own ledger and a link seller out, each with the reason
    const ledger = [row('peppol.org', { from_url: 'https://peppol.org/members/' }), row('linkfarm-hub.xyz', { link_type: 'spam', status: 'lost', verify: 'missing', from_url: 'https://linkfarm-hub.xyz/all/1.html' })];   // a farm that no longer links: only the label keeps it off the list
    const mv = (d, url, title, x = {}) => ({ purpose: 'mention', ref_domain: d, url, title, verify: 'missing', named: true, context: 'Techand Systems helps companies with e-invoicing in the UAE.', source: 'web', ...x });
    const R = await parse(P, { ledger, verified: [mv('bayt.com', 'https://www.bayt.com/en/uae/jobs/erp-consultant-123/', 'ERP Consultant job in Dubai - Techand Systems'),
      mv('linkfarm-hub.xyz', 'https://linkfarm-hub.xyz/all/2.html', 'Top companies'), mv('seo-deals.ae', 'https://seo-deals.ae/buy-backlinks-uae', 'Buy backlinks UAE: high quality dofollow links'),
      mv('erpnews.ae', 'https://erpnews.ae/uae-e-invoicing', 'UAE e-invoicing partners'), mv('cfoweekly.ae', 'https://cfoweekly.ae/e-invoicing-ready', 'Are UAE companies ready?', { who: 'owner', context: 'Layla Haddad, who advises UAE companies on e-invoicing and Peppol' })] });
    const md = (R.mentions || []).map(m => m.domain);
    console.log('   R3P2-3 mentions ->', J(md), 'removed ->', J(R.mentions_removed));
    check('the brand mention and the owner\'s mention stay on the list (the owner\'s marked as such)', md.includes('erpnews.ae') && md.includes('cfoweekly.ae') && (R.mentions.find(m => m.domain === 'cfoweekly.ae') || {}).who === 'owner', J(R.mentions));
    check('a job board, a farm from our own ledger and a link seller leave the mention list itself', !md.includes('bayt.com') && !md.includes('linkfarm-hub.xyz') && !md.includes('seo-deals.ae'), J(md));
    check('each removed mention is listed apart with its reason', ['bayt.com', 'linkfarm-hub.xyz', 'seo-deals.ae'].every(d => (R.mentions_removed || []).some(x => x.domain === d && x.why)) && /job/.test(((R.mentions_removed || []).find(x => x.domain === 'bayt.com') || {}).why || ''), J(R.mentions_removed));
    check('no prospect is made from a removed mention', !(R.candidates || []).some(c => c.type === 'mention' && ['bayt.com', 'linkfarm-hub.xyz', 'seo-deals.ae'].includes(c.prospect_domain)), J((R.candidates || []).filter(c => c.type === 'mention').map(c => c.prospect_domain)));
  });

  // ================= R3P2-4 =================
  await guard('R3P2-4 backlink gap', async () => {
    reset(); const SN = 'R3P2-4 (item 5) up to 5 competitors in one gap call; 2+ competitors only; the linking page found so the pitch is not "homepage only"; cost counted; refusals said'; begin(SN); const check = mkCheck(SN);
    const FIVE = 'complyance.io, cleartax.com, azentio.com, flick.network, clear.ae';
    const P = await blPlan({ mon: { competitors: FIVE } });
    check('plan: the gap compares every tracked competitor, up to 5', (P.gap_competitors || []).length === 5 && P.gap_competitors.includes('clear.ae'), J(P.gap_competitors));
    reset(); loadBL({ mon: { competitors: FIVE } }); mock('BL Plan', [{ json: { ...P, mode: 'full', gap_due: true, free_only: false } }]); mock('BL Requests', [{ json: { skip: true } }]);
    const GR = (await run('Gap Requests', [{ json: {} }])).map(r => r.json);
    check('ONE gap call with all 5 competitors as targets', GR.length === 1 && Object.keys(GR[0].body[0].targets).length === 5 && GR[0].competitors.length === 5, J(GR.map(g => g.competitors)));
    const comps = GR[0].competitors;
    const di = (d, idx, rank = 200, spam = 2) => ({ domain_intersection: Object.fromEntries(idx.map(i => [String(i), { target: d, rank, backlinks_spam_score: spam, backlinks: 3 }])) });
    const gapAns = { tasks: [{ status_code: 20000, cost: 0.0262, result: [{ items: [di('erpinsights-a.ae', [1, 2], 300), di('financehub-b.ae', [2, 3], 250), di('onlyone-c.ae', [1], 400), di('spammy-d.ae', [1, 2], 200, 45), di('linkfarm-hub.xyz', [1, 2, 3], 220)] }] }] };
    const ledger = [row('peppol.org'), row('linkfarm-hub.xyz', { link_type: 'spam', from_url: 'https://linkfarm-hub.xyz/all/1.html' })];
    reset(); loadBL({ mon: { competitors: FIVE }, ledger }); mock('BL Plan', [{ json: { ...P, mode: 'full', gap_due: true } }]); mock('Gap Requests', GR.map(j => ({ json: j }))); mock('Run Gap Requests Answers', [gapAns]);
    const GP = (await run('Gap Page Requests', [{ json: {} }])).map(r => r.json);
    console.log('   R3P2-4 page requests ->', J(GP.map(g => [g.competitor, g.domains])));
    check('page lookups: only the 2+ competitor sites (not the single-competitor one, the spammy one or the farm in our ledger), as few calls as cover them', GP.length === 1 && !GP[0].skip && J(GP[0].domains.slice().sort()) === J(['erpinsights-a.ae', 'financehub-b.ae']) && GP[0].competitor === comps[1], J(GP));
    check('page lookup request: backlinks of that competitor from those sites only, one page per site, live, capped', /backlinks\/backlinks\/live$/.test(GP[0].endpoint) && GP[0].body[0].target === comps[1] && GP[0].body[0].mode === 'one_per_domain' && GP[0].body[0].filters[0][0] === 'domain_from' && GP[0].body[0].filters[0][1] === 'in' && GP[0].domains.every(d => GP[0].body[0].filters[0][2].includes(d) && GP[0].body[0].filters[0][2].includes('www.' + d)) && GP[0].body[0].limit <= 100, J(GP[0].body));
    const pagesAns = { tasks: [{ status_code: 20000, cost: 0.0206, result: [{ items: [{ domain_from: 'www.erpinsights-a.ae', url_from: 'https://www.erpinsights-a.ae/guides/uae-e-invoicing-providers', anchor: 'ClearTax', page_from_title: 'UAE e-invoicing providers compared' }, { domain_from: 'financehub-b.ae', url_from: 'https://financehub-b.ae/blog/peppol-in-the-uae', anchor: 'cleartax.com', page_from_title: 'Peppol in the UAE' }] }] }] };
    const R = await parse({ ...P, competitors: comps }, { ledger, greqs: GR, gresps: [gapAns], gpreqs: GP, gpresps: [pagesAns] });
    const g = (d) => (R.gap || []).find(x => x.domain === d) || {};
    console.log('   R3P2-4 gap ->', J((R.gap || []).map(x => [x.domain, x.links_to, x.page_url, x.refused])), 'single', R.gap_single, 'cost', R.cost_usd);
    check('the gap keeps only sites linking to 2+ competitors and not to us (the single-competitor site counted apart, the farm out)', J((R.gap || []).map(x => x.domain).sort()) === J(['erpinsights-a.ae', 'financehub-b.ae']) && R.gap_single >= 1, J([(R.gap || []).map(x => x.domain), R.gap_single]));
    check('each gap row names the competitors it links to and the page that links to one of them', g('erpinsights-a.ae').links_to.length === 2 && g('erpinsights-a.ae').page_url === 'https://www.erpinsights-a.ae/guides/uae-e-invoicing-providers' && g('financehub-b.ae').page_url === 'https://financehub-b.ae/blog/peppol-in-the-uae', J([g('erpinsights-a.ae'), g('financehub-b.ae')]));
    const cand = (d) => (R.candidates || []).find(c => c.type === 'gap' && c.prospect_domain === d) || {};
    check('the gap prospect carries that page, so the Link Builder reads it (never "only their homepage")', cand('erpinsights-a.ae').source_url === 'https://www.erpinsights-a.ae/guides/uae-e-invoicing-providers' && cand('financehub-b.ae').source_url === 'https://financehub-b.ae/blog/peppol-in-the-uae', J((R.candidates || []).filter(c => c.type === 'gap')));
    check('the page lookups\' cost is in the run\'s DataForSEO figure', Math.abs(R.cost_usd - (0.0262 + 0.0206)) < 1e-6, R.cost_usd);
    check('every gap row carries a refusal field (empty when it may be pitched)', (R.gap || []).every(x => typeof x.refused === 'string') && !g('erpinsights-a.ae').refused, J((R.gap || []).map(x => [x.domain, x.refused])));
    // a gap site that is off topic says so
    const R2 = await parse({ ...P, competitors: comps, country_iso: 'US' }, { ledger, greqs: GR, gresps: [{ tasks: [{ status_code: 20000, cost: 0.02, result: [{ items: [di('travelbooker.com', [1, 2], 500)] }] }] }] });
    check('an off-topic gap site is shown with the reason it will not be pitched', /off topic/.test(((R2.gap || []).find(x => x.domain === 'travelbooker.com') || {}).refused || ''), J(R2.gap));
  });
};
