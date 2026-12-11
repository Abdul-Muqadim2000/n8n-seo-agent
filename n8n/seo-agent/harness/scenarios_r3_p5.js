// R3P5-1..R3P5-6 (backlinks upgrade round 3, 2026-12-11, package P5: owner items 7 + 11 and the "brand links" / profile rules; Link Builder).
//   R3P5-1  item 11: the brand links group (cat 'brand': Crunchbase, GitHub, Chrome Web Store, Medium, Hashnode, Substack, Linktree, and G2,
//           Capterra, Product Hunt, LinkedIn moved in); the Chrome Web Store starts "not relevant" for a site with no browser extension
//   R3P5-2  item 11: "I'm listed" with a profile address is read EVERY run (not only the monthly checklist): our own reading turns it linked
//           with its rel; the AI visibility "Named" share is recorded at the reading before it was marked listed and 4+ weeks after it linked
//   R3P5-3  rules: the business profile gate (devaicon: city Sharjah, country PK, a +971 phone): LB Plan names the problems, LB Assemble writes
//           only what copies the profile waits (local listings = profile_hold, a pitch quoting the address in LB Draft QA); ordinary pitches go on
//   R3P5-4  item 7: a journalist request's deadline read to a date, an expired request dropped (Bluesky and digest), a request with no e-mail
//           drafted as a Bluesky reply copied by hand (type press, checks.reply_by 'bluesky'), each new request listed for the app's alert
//   R3P5-5  item 7: the topic watch list (saved in the link settings as seo_cache lbtopics:<site>, else services / topics + market) feeds
//           the Bluesky searches; short topics ("ai", "uae") are searched
//   R3P5-6  item 7: the writer is told to reply on Bluesky, the draft gate keeps one step and holds a reply over 300 characters; the report
//           callback carries the new requests and the profile step
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, reset, begin, guard, store } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  const CODE = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const pj = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
  const src = (f) => { try { return fs.readFileSync(path.join(CODE, f), 'utf8'); } catch (e) { return ''; } };
  // the listings kit and LBB exactly as the build inlines them into LB Assemble (null on a build without them: the fail-first run)
  const kits = () => { const s = src('LB_Assemble.js'); const cut = s.indexOf('const plans = $(');
    try { return new Function(s.slice(0, cut) + '; return { LISTINGS, listingsFor, LBB: typeof LBB === "undefined" ? null : LBB };')(); } catch (e) { return { LISTINGS: [], listingsFor: () => [], LBB: null, err: String(e) }; } };
  const NOW = new Date(); const iso = NOW.toISOString(); const daysAgo = (n) => new Date(NOW.getTime() - n * 864e5).toISOString();
  const ymd = (d) => d.toISOString().slice(0, 10);

  const SID = 'site_devaicon-com', DOM = 'devaicon.com', D = 'https://devaicon.com';
  const plan = (o = {}) => ({ site_id: SID, domain: DOM, email: '', callback_url: '', request_id: 'r3p5', on_demand: false, free_only: false, competitors: ['competenza.ae'], serp_rivals: [], ai_rivals: [],
    topics: ['custom ai solutions uae', 'open edx services', 'ai automation services'], services: ['Open edX Services', 'AI automation services', 'Custom AI solutions', 'software development'],
    pages: [{ url: D + '/', title: 'Devaicon', keyword: 'Devaicon', kind: 'home' }, { url: D + '/services/ai-automation', title: 'AI automation services | Devaicon', keyword: 'ai automation services', kind: 'money' },
      { url: D + '/services/custom-ai-solutions-uae', title: 'Custom AI solutions in the UAE | Devaicon', keyword: 'custom ai solutions uae', kind: 'money' }],
    home: D + '/', profile: { business_type: 'AI and software development company', author_name: 'Sara Example', author_job_title: 'Founder' }, brand: 'Devaicon', brand_known: true, brand_names: ['Devaicon'],
    country: 'United Arab Emirates', country_iso: 'AE', language_code: 'en', accreditation: '', budget: 10, due: { listings: false }, state: {}, press_topics: ['ai', 'software', 'uae'], profile_problems: [], ...o });
  const LRow = (o) => ({ site_id: SID, domain: DOM, listing_id: '', name: '', category: 'brand', status: 'listed', profile_url: '', rel: 'nofollow', competitors: '', submit_url: '', priority: 2, why: 'x', checked_at: daysAgo(3), submitted_at: '', note: '', ...o });
  const ORow = (o) => ({ site_id: SID, domain: DOM, score: 60, fit: 0.6, fit_reason: '', reason_code: '', checks_json: '{}', page_url: '', page_title: '', evidence: '', contacts_json: '[]', contact_email: '', contact_form_url: '', country: '', language: '',
    target_url: D + '/', target_reason: '', anchor_hint: 'brand', anchor_text: 'Devaicon', sequence_json: '', deadline: '', drafted_at: '', checked_at: daysAgo(7), request_id: '', ...o });
  const page = (html, st) => ({ statusCode: st || 200, headers: { 'content-type': 'text/html; charset=utf-8' }, data: html });
  const post = (rkey, text, at, handle) => ({ uri: 'at://did:plc:x/app.bsky.feed.post/' + rkey, author: { handle: handle || 'journo.bsky.social', displayName: 'A Journalist' }, record: { text, createdAt: at }, indexedAt: at });
  const assemble = async ({ p, stored = [], prospects = [], listings = [], vis = [], reqs = [], pages = [], posts = [] }) => {
    mock('LB Plan', [{ json: p }]);
    mock('Load Link Prospects', items(prospects)); mock('Load Link Outreach', items(stored)); mock('Load AIR Kill (LB)', items([])); mock('Load Monitors', items([{ site_id: SID, domain: DOM }]));
    mock('Load Listings', items(listings)); mock('Load AI Visibility (LB)', items(vis)); mock('Load Backlinks', items([]));
    for (const n of ['Load Link Impact', 'Load Query History', 'Load Content Log', 'LB Second Requests', 'Fetch LB Second', 'LB DFS Requests']) mock(n, items([]));
    mock('Run LB DFS', [{}]);
    mock('LB Source Requests', items(posts.length ? [{ site_id: '', kind: 'press', url: 'https://api.bsky.app/x' }] : []));
    mock('Fetch LB Sources', posts.length ? [{ json: { posts } }] : [{}]);
    mock('LB Page Requests', items(reqs)); mock('Fetch LB Pages', pages.length ? pages.map(x => ({ json: x })) : [{}]);
    return (await run('LB Assemble', [{ json: {} }]))[0].json;
  };

  await guard('R3P5-1 brand links group', async () => {
    reset(); const SN = 'R3P5-1 (item 11) brand links: one group of profiles (cat brand), the Chrome Web Store only for a browser extension'; begin(SN); const check = mkCheck(SN);
    const { LISTINGS, listingsFor, LBB } = kits();
    check('LBB kit is inlined into LB Assemble', !!LBB, 'no LBB');
    const brand = LISTINGS.filter(l => l.cat === 'brand').map(l => l.id).sort();
    const want = ['capterra', 'chrome_webstore', 'crunchbase', 'g2', 'github', 'hashnode', 'linkedin', 'linktree', 'medium', 'producthunt', 'substack'];
    check('the brand group holds the 11 profiles of the spec', J(brand) === J(want), J(brand));
    const soft = listingsFor(['agency', 'saas'], 'AE', 'custom ai solutions uae software development', '').map(l => l.id);
    check('a software firm is offered GitHub, Medium, Hashnode, Substack, Linktree and the Chrome Web Store', ['github', 'medium', 'hashnode', 'substack', 'linktree', 'chrome_webstore'].every(x => soft.includes(x)), J(soft));
    const local = listingsFor(['local'], 'AE', 'dental clinic', '').map(l => l.id);
    check('a local business gets Medium / Substack / Linktree / LinkedIn but not GitHub', ['medium', 'substack', 'linktree', 'linkedin'].every(x => local.includes(x)) && !local.includes('github'), J(local));
    // the monthly checklist on a site whose pages name no extension: the Chrome Web Store row starts "not relevant"
    const selfReq = [{ site_id: SID, kind: 'self', url: D + '/' }];
    const A = await assemble({ p: plan({ due: { listings: true } }), reqs: selfReq, pages: [page('<html><body><h1>Devaicon</h1><a href="https://www.linkedin.com/company/devaicon">LinkedIn</a></body></html>')] });
    const rows = A.listing_rows || [];
    const cws = rows.find(r => r.listing_id === 'chrome_webstore') || {};
    check('the Chrome Web Store row is "not relevant" by default (no browser extension on the site)', cws.status === 'ignored' && /browser extension/.test(cws.why || ''), J(cws));
    check('LinkedIn is in the brand group and found from the site\'s own link', (rows.find(r => r.listing_id === 'linkedin') || {}).category === 'brand' && (rows.find(r => r.listing_id === 'linkedin') || {}).status === 'listed', J(rows.find(r => r.listing_id === 'linkedin')));
    check('the run counts its brand links', (A.summary || {}).brand_links >= 8, J(A.summary && A.summary.brand_links));
    const B = await assemble({ p: plan({ due: { listings: true } }), reqs: selfReq, pages: [page('<html><body><a href="https://chromewebstore.google.com/detail/devaicon-helper/abc">Get our Chrome extension</a></body></html>')] });
    const cws2 = (B.listing_rows || []).find(r => r.listing_id === 'chrome_webstore') || {};
    check('a site that links its extension gets the Chrome Web Store as a real row', cws2.status && cws2.status !== 'ignored', J(cws2));
    const C = await assemble({ p: plan({ due: { listings: true } }), reqs: selfReq, pages: [page('<html><body>Devaicon</body></html>')], listings: [LRow({ listing_id: 'chrome_webstore', name: 'Chrome Web Store', status: 'missing', profile_url: '' })] });
    check('"Show again" (status missing) is the person\'s choice: it is never set back to not relevant', ((C.listing_rows || []).find(r => r.listing_id === 'chrome_webstore') || {}).status !== 'ignored', J((C.listing_rows || []).find(r => r.listing_id === 'chrome_webstore')));
  });

  await guard('R3P5-2 listed profile checked every run', async () => {
    reset(); const SN = 'R3P5-2 (item 11) "I\'m listed" with a profile address: read every run, linked with its rel, AI Named share before / after'; begin(SN); const check = mkCheck(SN);
    const { LBB } = kits(); check('LBB kit present', !!LBB, 'no LBB'); if (!LBB) return;
    // page requests: a listed GitHub row with its repository address is queued on a week with no monthly checklist
    const gh = LRow({ listing_id: 'github', name: 'GitHub repository', profile_url: 'https://github.com/devaicon/open-edx-tools', status: 'listed', listed_at: daysAgo(36), checked_at: daysAgo(31), rel: 'nofollow' });   // R3-18: read a month ago, due again
    const sub = LRow({ listing_id: 'substack', name: 'Substack', profile_url: '', status: 'listed' });
    mock('LB Plan', [{ json: plan() }]); mock('Load Listings', items([gh, sub]));
    for (const n of ['Load Link Prospects', 'Load Link Outreach', 'Load Backlinks', 'LB Source Requests', 'Fetch LB Sources', 'LB DFS Requests', 'Run LB DFS']) mock(n, items([]));
    const R = (await run('LB Page Requests', [{ json: {} }])).map(i => i.json);
    const rq = R.filter(r => r.kind === 'listing_recheck');
    check('the listed profile with an address is read this run (listing_recheck)', rq.length === 1 && rq[0].url === gh.profile_url && rq[0].listing_id === 'github', J(R));
    // assemble: the repository README links the site (GitHub marks README links nofollow)
    const vis = [{ site_id: SID, checked_at: daysAgo(45), mention_rate: 5, run_kind: 'weekly' }, { site_id: SID, checked_at: daysAgo(38), mention_rate: 7.5, run_kind: 'weekly' }, { site_id: SID, checked_at: daysAgo(1), mention_rate: 12, run_kind: 'weekly' }];
    const html = '<html><body><article class="markdown-body"><h1>Open edX tools</h1><p>Built by <a href="https://devaicon.com/" rel="nofollow">Devaicon</a>.</p></article></body></html>';
    const A = await assemble({ p: plan(), listings: [gh, sub], vis, reqs: [{ site_id: SID, kind: 'listing_recheck', url: gh.profile_url, listing_id: 'github' }], pages: [page(html)] });
    const row = (A.listing_rows || []).find(r => r.listing_id === 'github') || {};
    check('our reading found the link: the row is linked, with the rel of the link (nofollow)', row.status === 'linked' && row.rel === 'nofollow', J(row));
    check('the day it went linked is recorded', /^\d{4}-\d{2}-\d{2}T/.test(String(row.linked_at || '')), J(row.linked_at));
    check('the Named share before: the reading on or before the day it was marked listed (7.5%)', row.named_before === 7.5 && !!row.named_before_at, J([row.named_before, row.named_before_at]));
    check('no "after" share before 4 weeks have passed since it linked', row.named_after == null, J(row.named_after));
    check('a row with no profile address is not touched on a week without the checklist', !(A.listing_rows || []).some(r => r.listing_id === 'substack'), J(A.listing_rows));
    // 4+ weeks after it linked: the first reading after is recorded
    const ghLinked = { ...gh, status: 'linked', rel: 'nofollow', linked_at: daysAgo(30), named_before: 7.5, named_before_at: daysAgo(38) };
    const B = await assemble({ p: plan(), listings: [ghLinked], vis, reqs: [{ site_id: SID, kind: 'listing_recheck', url: gh.profile_url, listing_id: 'github' }], pages: [page(html)] });
    const row2 = (B.listing_rows || []).find(r => r.listing_id === 'github') || {};
    check('the Named share 4+ weeks after it linked is the first reading after that day (12%)', row2.named_after === 12 && row2.named_before === 7.5, J(row2));
    // the link taken out: back to listed with a plain step
    const C = await assemble({ p: plan(), listings: [ghLinked], vis, reqs: [{ site_id: SID, kind: 'listing_recheck', url: gh.profile_url, listing_id: 'github' }], pages: [page('<html><body><p>Open edX tools</p></body></html>')] });
    const row3 = (C.listing_rows || []).find(r => r.listing_id === 'github') || {};
    check('a profile whose link is gone goes back to listed and says to add the website address', row3.status === 'listed' && /add your website address/.test(row3.why || ''), J(row3));
    const Dd = await assemble({ p: plan(), listings: [ghLinked], vis, reqs: [{ site_id: SID, kind: 'listing_recheck', url: gh.profile_url, listing_id: 'github' }], pages: [page('<html><head><title>Just a moment...</title></head><body>cf-challenge</body></html>', 403)] });
    const row4 = (Dd.listing_rows || []).find(r => r.listing_id === 'github') || {};
    check('a blocked reading claims nothing: the stored status stays', row4.status === 'linked', J(row4));
  });

  await guard('R3P5-3 profile gate', async () => {
    reset(); const SN = 'R3P5-3 (rules) the business profile gate: devaicon\'s Sharjah / PK / +971 profile holds only what copies it (brand texts, local listings, a pitch quoting the address); ordinary pitches go on'; begin(SN); const check = mkCheck(SN);
    const { LBB } = kits();
    mock('Load Sites', items([{ site_id: SID, domain: DOM, status: 'active', keywords: 'custom ai solutions uae', country: 'United Arab Emirates', location_code: 2784, language_code: 'en' }]));
    mock('Load Monitors', items([{ site_id: SID, domain: DOM, link_builder: true }]));
    mock('Load Profiles', items([{ site_id: SID, domain: DOM, business_name: 'Devaicon', city: 'Sharjah', country_code: 'PK', phone: '+971 50 000 0000', author_bio: 'We build AI for companies.' }]));
    mock('Load Ladders', items([]));
    for (const n of ['Load Link Prospects', 'Load Link Outreach', 'Load Backlinks', 'Load Backlink Snapshots', 'Load Content Log', 'Load AI Targets', 'Load Query History', 'Load Rank History', 'Load Cache (Links)', 'Load AI Visibility (LB)', 'Load Cache (LB Rivals)', 'Load Listings', 'Load Link Impact', 'Load Pages (LB)', 'Load Index Pages (LB)', 'Load Cycles', 'Load KI Competitors (Mon)', 'Load AIR Kill (LB)']) mock(n, items([]));
    delete store['Manual Run']; mock('Manual Run', [{ json: { domain: DOM } }]);
    const P = (await run('LB Plan', [{ json: {} }])).map(i => i.json)[0] || {};
    const probs = P.profile_problems || [];
    check('LB Plan names the mixed city and phone (two problems, the app\'s wording)', probs.length === 2 && probs.some(x => x.field === 'city' && /Sharjah is in United Arab Emirates, not Pakistan/.test(x.message)) && probs.some(x => x.field === 'phone' && /United Arab Emirates number/.test(x.message)), J(probs));
    check('the plan output keeps the production profile shape (the app reads the bio from the profile row itself)', !('author_bio' in (P.profile || {})), J(P.profile));
    mock('Load Profiles', items([{ site_id: SID, domain: DOM, business_name: 'Devaicon', city: 'Sharjah', country_code: 'AE', phone: '+971 50 000 0000' }]));
    const P2 = (await run('LB Plan', [{ json: {} }])).map(i => i.json)[0] || {};
    check('a profile of one office has no problem', (P2.profile_problems || []).length === 0, J(P2.profile_problems));
    // assemble (narrowed 2026-12-12): an ordinary pitch is still written while the profile disagrees with itself; only what copies the profile waits
    const ready = ORow({ prospect_domain: 'edtech-blog-example.com', type: 'resource', status: 'ready', page_url: 'https://edtech-blog-example.com/resources', page_title: 'Open edX resources', contacts_json: J([{ email: 'editor@edtech-blog-example.com', kind: 'editorial', own: true }]), target_url: D + '/services/ai-automation' });
    const pr = [{ site_id: SID, domain: DOM, prospect_domain: 'edtech-blog-example.com', type: 'resource', status: 'new', origin: 'web', score: 60, detail: '' }];
    const A = await assemble({ p: plan({ profile_problems: probs }), stored: [ready], prospects: pr });
    check('an ordinary pitch is still written while the profile mixes two places (it signs with the mailbox sender)', (A.jobs || []).some(j => j.prospect_domain === 'edtech-blog-example.com'), J((A.jobs || []).map(j => j.prospect_domain)));
    check('the run still says the plain step and the problems (the hold counts only listings that show the address)', /Fix your business profile first/.test(A.profile_step || '') && (A.profile_problems || []).length === 2 && !(A.summary || {}).profile_hold, J([A.summary && A.summary.profile_hold, A.profile_step, A.profile_problems]));
    const B = await assemble({ p: plan(), stored: [ready], prospects: pr });
    check('a local listing (it shows the address and phone) needs the profile; a brand profile does not', LBB.needsProfile({ cat: 'local' }) && LBB.needsProfile({ category: 'local' }) && !LBB.needsProfile({ category: 'brand' }), '');
    const PRF = { street_address: '12 Al Majaz Street', city: 'Sharjah', country_code: 'PK', phone: '+971 50 000 0000' };
    check('a pitch quoting the city, the country, the street or the phone uses the profile; an ordinary pitch does not', LBB.usesProfile('Our office in Sharjah can help.', PRF) === 'city' && LBB.usesProfile('We serve teams across Pakistan.', PRF) === 'country' && LBB.usesProfile('Visit us at 12 Al Majaz Street.', PRF) === 'address' && LBB.usesProfile('Call 050 000 0000 any time.', PRF) === 'phone' && LBB.usesProfile('Our guide covers AI automation for schools.', PRF) === '', J([LBB.usesProfile('Our office in Sharjah can help.', PRF), LBB.usesProfile('Call 050 000 0000 any time.', PRF)]));
    check('with a consistent profile the same pitch is written as before', (B.jobs || []).some(j => j.prospect_domain === 'edtech-blog-example.com') && !(B.summary || {}).profile_hold, J([(B.jobs || []).map(j => j.prospect_domain), B.summary && B.summary.profile_hold]));
  });

  await guard('R3P5-4 expert requests', async () => {
    reset(); const SN = 'R3P5-4 (item 7) journalist requests: deadline as a date, expired dropped, no e-mail = a Bluesky reply drafted for copying, each new request listed for an alert'; begin(SN); const check = mkCheck(SN);
    const { LBB } = kits(); check('LBB kit present', !!LBB, 'no LBB'); if (!LBB) return;
    const P0 = '2026-12-08T10:00:00Z';
    check('"Deadline: 15 Dec" -> 2026-12-15', LBB.deadlineDate('Looking for AI experts. Deadline: 15 Dec', P0, P0) === '2026-12-15', LBB.deadlineDate('Looking for AI experts. Deadline: 15 Dec', P0, P0));
    check('"deadline Friday 5pm" -> the Friday after the post', LBB.deadlineDate('deadline Friday 5pm', P0, P0) === '2026-12-11', LBB.deadlineDate('deadline Friday 5pm', P0, P0));
    { const t = 'Explain what the 2027 Peppol deadline means for SMEs and their ERP systems. Deadline 20 Oct. Email desk@x.example';
      check('the word "deadline" inside a sentence is not the deadline: the next sentence\'s "Deadline 20 Oct" is', LBB.deadlineText(t) === '20 Oct', LBB.deadlineText(t)); }
    check('"Deadline 20 Oct" posted on 11 December is next year\'s 20 October', LBB.deadlineDate('Deadline 20 Oct', '2026-12-11T09:00:00Z', P0) === '2027-10-20', LBB.deadlineDate('Deadline 20 Oct', '2026-12-11T09:00:00Z', P0));
    check('"comments by Dec 20th" -> 2026-12-20', LBB.deadlineDate('Need comments by Dec 20th please', P0, P0) === '2026-12-20', '');
    check('"due by 5 January" posted in December -> next year', LBB.deadlineDate('due by 5 January', P0, P0) === '2027-01-05', LBB.deadlineDate('due by 5 January', P0, P0));
    check('"posted by Sarah on Monday" is not a deadline', LBB.deadlineDate('posted by Sarah on Monday about AI', P0, P0) === '', '');
    check('a past date is expired, today is not', LBB.expired('2026-12-07', P0) && !LBB.expired('2026-12-08', P0), '');
    const fut = ymd(new Date(NOW.getTime() + 5 * 864e5)), past = ymd(new Date(NOW.getTime() - 3 * 864e5));
    const fmt = (s) => { const d = new Date(s + 'T00:00:00Z'); return d.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
    const posts = [
      post('aaa1', '#journorequest Looking for custom AI solutions experts in the UAE on AI automation services for a feature. Deadline: ' + fmt(fut) + '. Reply here.', daysAgo(1)),
      post('bbb2', '#journorequest Custom AI solutions UAE experts wanted on AI automation services. Deadline: ' + fmt(past) + '. Email me at writer@news-example.com', daysAgo(5)),
      post('ccc3', '#journorequest Custom AI solutions in the UAE: AI automation services experts, email me at desk@paper-example.com, deadline ' + fmt(fut), daysAgo(1)),
    ];
    const digestFut = { site_id: SID, domain: DOM, prospect_domain: 'sos-q-101', type: 'digest', status: 'new', detail: 'Seeking experts on custom AI solutions and AI automation services in the UAE', note: 'Deadline ' + fut, contact_email: 'q101@sourceofsources-example.com', source_url: '', first_seen: daysAgo(1), score: 0 };
    const digestPast = { ...digestFut, prospect_domain: 'sos-q-102', note: 'Deadline ' + past };
    const A = await assemble({ p: plan(), posts, prospects: [digestFut, digestPast] });
    const rows = A.outreach_rows || [];
    const bs = rows.find(o => o.prospect_domain === 'journo.bsky.social/aaa1') || {};
    const ck = pj(bs.checks_json, {});
    check('the request with no e-mail is a press row ready to be written as a Bluesky reply', bs.type === 'press' && bs.status === 'ready' && ck.reply_by === 'bluesky' && bs.contact_form_url === 'https://bsky.app/profile/journo.bsky.social/post/aaa1', J(bs));
    check('its deadline is a date', bs.deadline === fut && ck.deadline_date === fut && !!ck.deadline_text, J([bs.deadline, ck]));
    check('the expired Bluesky request is dropped', !rows.some(o => o.prospect_domain === 'journo.bsky.social/bbb2'), J(rows.map(o => o.prospect_domain)));
    const em = rows.find(o => o.prospect_domain === 'journo.bsky.social/ccc3') || {};
    check('a request with an e-mail stays an e-mail answer', em.status === 'ready' && em.contact_email === 'desk@paper-example.com' && !pj(em.checks_json, {}).reply_by, J(em));
    check('the expired digest request is dropped with its reason', ((rows.find(o => o.prospect_domain === 'sos-q-102') || {}).status === 'not_fit') && /deadline .* has passed/.test((rows.find(o => o.prospect_domain === 'sos-q-102') || {}).fit_reason || ''), J(rows.find(o => o.prospect_domain === 'sos-q-102')));
    const exp = A.expert_new || [];
    check('each new request is listed for the app\'s alert (two Bluesky + one digest)', exp.length === 3 && exp.some(x => x.reply_by === 'bluesky' && x.deadline === fut) && exp.some(x => x.type === 'digest' && x.deadline === fut), J(exp));
    check('the Bluesky reply is handed to the writer this week', (A.jobs || []).some(j => j.prospect_domain === 'journo.bsky.social/aaa1'), J((A.jobs || []).map(j => j.prospect_domain)));
    // a stored ready request whose deadline passed since is never handed to the writer
    const old = ORow({ prospect_domain: 'journo.bsky.social/zzz9', type: 'press', status: 'ready', deadline: past, page_url: 'https://bsky.app/profile/journo.bsky.social/post/zzz9', checks_json: J({ reply_by: 'bluesky' }) });
    const B = await assemble({ p: plan(), stored: [old], prospects: [{ site_id: SID, domain: DOM, prospect_domain: 'journo.bsky.social/zzz9', type: 'press', status: 'new', origin: 'bluesky' }] });
    check('a stored request past its deadline is not written', !(B.jobs || []).some(j => j.prospect_domain === 'journo.bsky.social/zzz9'), J((B.jobs || []).map(j => j.prospect_domain)));
  });

  await guard('R3P5-5 topic watch list', async () => {
    reset(); const SN = 'R3P5-5 (item 7) the topic watch list: saved in the link settings, else services / topics and the market; short topics searched'; begin(SN); const check = mkCheck(SN);
    mock('Load Sites', items([{ site_id: SID, domain: DOM, status: 'active', keywords: 'custom ai solutions uae', country: 'United Arab Emirates', location_code: 2784, language_code: 'en', services: 'Open edX Services, AI automation services, software development' }]));
    mock('Load Monitors', items([{ site_id: SID, domain: DOM, link_builder: true }]));
    mock('Load Profiles', items([{ site_id: SID, domain: DOM, business_name: 'Devaicon', city: 'Dubai', country_code: 'AE' }]));
    for (const n of ['Load Ladders', 'Load Link Prospects', 'Load Link Outreach', 'Load Backlinks', 'Load Backlink Snapshots', 'Load Content Log', 'Load AI Targets', 'Load Query History', 'Load Rank History', 'Load AI Visibility (LB)', 'Load Cache (LB Rivals)', 'Load Listings', 'Load Link Impact', 'Load Pages (LB)', 'Load Index Pages (LB)', 'Load Cycles', 'Load KI Competitors (Mon)', 'Load AIR Kill (LB)']) mock(n, items([]));
    mock('Load Cache (Links)', items([]));
    delete store['Manual Run']; mock('Manual Run', [{ json: { domain: DOM } }]);
    const P = (await run('LB Plan', [{ json: {} }])).map(i => i.json)[0] || {};
    check('with nothing saved the watch list comes from the site and names its market (uae)', Array.isArray(P.press_topics) && P.press_topics.includes('uae') && P.press_topics.length >= 2, J(P.press_topics));
    mock('Load Cache (Links)', items([{ key: 'lbtopics:' + SID, kind: 'linkbld', site_id: SID, value: J(['AI', 'software', 'UAE']) }]));
    const P2 = (await run('LB Plan', [{ json: {} }])).map(i => i.json)[0] || {};
    check('the saved watch list wins (AI, software, UAE)', J(P2.press_topics) === J(['ai', 'software', 'uae']), J(P2.press_topics));
    mock('LB Plan', [{ json: { ...plan(), press_topics: ['ai', 'software', 'uae'], due: {} } }]);
    const S = (await run('LB Source Requests', [{ json: {} }])).map(i => i.json).filter(r => r.kind === 'press' && r.site_id === SID);
    const qs = S.map(r => decodeURIComponent((r.url.match(/q=([^&]+)/) || [])[1] || ''));
    check('each watched topic is searched on Bluesky, short words included', ['journorequest ai', 'journorequest software', 'journorequest uae'].every(q => qs.includes(q)), J(qs));
  });

  await guard('R3P5-6 writer, gate, report', async () => {
    reset(); const SN = 'R3P5-6 (item 7) the writer replies on Bluesky, the gate keeps one step under 300 characters, the callback carries new requests'; begin(SN); const check = mkCheck(SN);
    const p = plan();
    const job = ORow({ prospect_domain: 'journo.bsky.social/aaa1', type: 'press', status: 'ready', page_url: 'https://bsky.app/profile/journo.bsky.social/post/aaa1', page_title: 'Journalist request by A Journalist',
      evidence: 'Looking for custom AI solutions experts in the UAE on AI automation services', checks_json: J({ reply_by: 'bluesky' }), contact_form_url: 'https://bsky.app/profile/journo.bsky.social/post/aaa1' });
    mock('LB Plan', [{ json: p }]); mock('LB Assemble', [{ json: { site_id: SID, domain: DOM, jobs: [job], outreach_rows: [], listing_rows: [], summary: {} } }]);
    const W = (await run('LB Writer Input', [{ json: {} }]))[0].json;
    check('the writer is told this answer is a Bluesky reply', (W.jobs || [])[0] && W.jobs[0].reply_by === 'bluesky' && /Bluesky/.test(W.jobs[0].contact), J(W.jobs));
    const prompt = src('Outreach_Sequence_Writer.prompt.txt') || fs.readFileSync(path.join(__dirname, '..', 'v5', 'prompts', 'link_outreach.txt'), 'utf8');
    check('the prompt says one reply of at most 280 characters', /at most 280 characters/.test(prompt) && /reply on Bluesky/.test(prompt), '');
    const body = 'Custom AI solutions experts in the UAE: AI automation services pay back when one workflow is automated end to end first. Sara Example, Founder, Devaicon https://devaicon.com/';
    const long = body + ' ' + 'More detail on the approach and the steps we take with each client in the region. '.repeat(3);
    mock('LB Writer Input', [{ json: W }]);
    mock('Outreach Sequence Writer', [{ json: { output: J({ sequences: [{ n: 1, steps: [{ step: 0, subject: 'Re: custom AI solutions experts in the UAE', body }, { step: 1, body: 'Following up on my reply.' }] }] }) } }]);
    const Q = (await run('LB Draft QA', [{ json: {} }]))[0].json; const v = (Q.verdicts || [])[0] || {};
    check('a Bluesky reply keeps one step (no follow-up)', (v.steps || []).length === 1, J(v));
    check('a reply under 300 characters is not held for its length', !(v.held || []).some(h => /Bluesky reply is/.test(h)), J(v.held));
    mock('Outreach Sequence Writer', [{ json: { output: J({ sequences: [{ n: 1, steps: [{ step: 0, subject: 'Re: custom AI solutions experts in the UAE', body: long }] }] }) } }]);
    const Q2 = (await run('LB Draft QA', [{ json: {} }]))[0].json; const v2 = (Q2.verdicts || [])[0] || {};
    check('a reply over 300 characters is held with the reason', v2.ok === false && (v2.held || []).some(h => /Bluesky reply is \d+ characters \(at most 300\)/.test(h)), J(v2.held));
    // R3-P5 (rules, narrowed): with the profile mixing two places, a pitch that quotes its city is held with the step; the ordinary one is not
    const pm = plan({ profile_problems: [{ field: 'city', message: 'Sharjah is in United Arab Emirates, not Pakistan.' }], profile: { ...(p.profile || {}), city: 'Sharjah', country_code: 'PK', phone: '+971 50 000 0000' } });
    mock('LB Plan', [{ json: pm }]);
    mock('Outreach Sequence Writer', [{ json: { output: J({ sequences: [{ n: 1, steps: [{ step: 0, subject: 'Re: custom AI solutions experts in the UAE', body }] }] }) } }]);
    const Q3 = (await run('LB Draft QA', [{ json: {} }]))[0].json; const v3 = (Q3.verdicts || [])[0] || {};
    check('an ordinary reply is not held while the profile disagrees with itself', !(v3.held || []).some(h => /business profile/.test(h)), J(v3.held));
    mock('Outreach Sequence Writer', [{ json: { output: J({ sequences: [{ n: 1, steps: [{ step: 0, subject: 'Re: custom AI solutions experts in the UAE', body: body.replace('Founder, Devaicon', 'Founder, Devaicon, Sharjah') }] }] }) } }]);
    const Q4 = (await run('LB Draft QA', [{ json: {} }]))[0].json; const v4 = (Q4.verdicts || [])[0] || {};
    check('a reply that shows the profile city is held with the fix-the-profile step', v4.ok === false && (v4.held || []).some(h => /fix your business profile first/.test(h)), J(v4.held));
    mock('LB Plan', [{ json: p }]);
    // the report callback
    const exp = [{ prospect_domain: 'journo.bsky.social/aaa1', type: 'press', title: 'Journalist request by A Journalist', url: 'https://bsky.app/x', request: 'Looking for experts', deadline: '2026-12-15', deadline_text: '15 Dec', reply_by: 'bluesky', posted: '2026-12-10' }];
    mock('LB Assemble', [{ json: { site_id: SID, domain: DOM, email: '', callback_url: 'https://app/x', request_id: '', checked_at: iso, free_only: false, outreach_rows: [], prospect_rows: [], listing_rows: [{ listing_id: 'github', name: 'GitHub repository', category: 'brand', status: 'linked', priority: 2, why: '', profile_url: 'https://github.com/x/y', submit_url: '' }], impact_rows: [], jobs: [], fixes: [], regated: [],
      asset_ideas: [], won_checks: [], funnel_base: { rows: [], prospects: [], live: [] }, expert_new: exp, profile_problems: ['Sharjah is in United Arab Emirates, not Pakistan.'], profile_step: 'Fix your business profile first: x', summary: { press: 1, profile_hold: 2, listings_missing: 0, redirects: 0 } } }]);
    mock('LB Rows', [{ json: { site_id: SID, outreach_rows: [], drafted: 0 } }]);
    const R = (await run('LB Report', [{ json: {} }]))[0].json;
    check('the callback carries the new requests for the app\'s alerts', J(R.expert_requests_new) === J(exp), J(R.expert_requests_new));
    check('the callback and the report carry the profile step', (R.profile_problems || []).length === 1 && /Fix your business profile first/.test(R.html || '') && /2 listings that show your address wait/.test(R.html || '') && /Other pitches go on as usual/.test(R.html || ''), J([R.profile_problems, (R.html || '').slice(0, 0)]));
    check('the report names brand links (trust and AI answers, not rankings)', /Brand links/.test(R.html || '') && /not your rankings/.test(R.html || ''), '');
  });
};
