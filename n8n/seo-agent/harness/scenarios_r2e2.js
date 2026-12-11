// R2M-1..4 (backlinks upgrade round 2, 2026-12-11, package R2-E2):
//   R2M-1 contract 5 HEADROOM: the main workflow inlines the link kit (17 nodes) and the outreach kit (1 node) without whole-line comments;
//        the inlined copy parses to the SAME syntax tree as the kit file (acorn), exposes the same keys and gives the same answers on a
//        battery of inputs; the main workflow is at least 150 KB under the 15,500,000-byte build guard; other workflows keep the kit as written
//   R2M-5 (R2-5): only rows the check can read are counted; refused pages said by cause, with a back-off; checked_at = last attempt
//   R2M-2 ROLLING VERIFICATION: every real row with a page address is read at least every 4 weeks (light runs too), oldest reading first,
//        won / best still every week, junk never; the two-miss rule unchanged; overdue rows counted
//   R2M-3 URL-LESS ROWS: rows with no page address (carried or not, any source) are looked up by value through our own web search, junk
//        never; a page found is read the same run; a found page without the link is no miss and the row stays unverified
//   R2M-4 contract 8 MENTIONS: mentions_month { linked, unlinked, total, sources } over the last 30 days (this run + earlier snapshots),
//        omitted when no mention source ran; the report says it in plain words; the callback carries it
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const ROOT = path.join(__dirname, '..');
  const V5 = path.join(ROOT, 'v5', 'code'); const rd = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code');
  const LK = new Function(rd('_link_kit.js') + '\nreturn LK;')();
  const B = require('./fixtures_bl410');
  const D = B.DOMAIN, SID = B.SITE;
  const old = (d) => new Date(Date.now() - d * 864e5).toISOString();

  // ---------------- R2M-1 ----------------
  await guard('R2M-1 lean kits in main', async () => {
    reset(); const SN = 'R2M-1 (contract 5) the main workflow inlines the link and outreach kits without comment lines, same syntax tree, same answers, 150 KB+ under the guard'; begin(SN); const check = mkCheck(SN);
    const KIT_RE = (v) => new RegExp('^const ' + v + ' = \\(\\(\\) => \\{[\\s\\S]*?^\\}\\)\\(\\);[ \\t]*$', 'm');
    const chunk = (src, v) => { const m = String(src).match(KIT_RE(v)); return m ? m[0] : ''; };
    const MAIN_LK = ['Analyze Backlinks', 'Collect Client Pages', 'Ladder Plan', 'Render Diff', 'Client Render Plan', 'Client Render More', 'Read Website', 'Read Competitor Pages', 'Read Competitor Homes',
      'Read Client Pages', 'Retry Blocked Pages', 'Read Nav Pages', 'Render Key Pages', 'Fetch Refresh Sources', 'Read Regulatory Pages', 'Render Client Pages', 'Render More Client Pages'];
    const rawLK = chunk(rd('_link_kit.js'), 'LK'), rawOK = chunk(rd('_outreach_kit.js'), 'OK');
    check('the kit files define LK and OK as one block each', rawLK.length > 30000 && rawOK.length > 30000, [rawLK.length, rawOK.length]);
    const wl = (s) => s.split('\n').filter(l => /^\s*\/\//.test(l) || !l.trim()).length;   // whole-line comments and blank lines (neither kit has a multi-line template literal)
    const nodeSrc = {}; for (const n of MAIN_LK) { try { nodeSrc[n] = fs.readFileSync(path.join(CD, n.replace(/[^A-Za-z0-9_.-]+/g, '_') + '.js'), 'utf8'); } catch (e) { nodeSrc[n] = ''; } }
    const leanLK = MAIN_LK.map(n => [n, chunk(nodeSrc[n], 'LK')]);
    check('all 17 main nodes carry the link kit, none with a whole-line comment or blank line left in it', leanLK.every(([, c]) => c.length > 20000 && wl(c) === 0), J(leanLK.map(([n, c]) => [n, c.length, wl(c)])));
    check('every copy is the same lean text, shorter than the kit by its comment lines', new Set(leanLK.map(([, c]) => c)).size === 1 && rawLK.length - leanLK[0][1].length > 10000, J([rawLK.length, leanLK[0][1].length]));
    const leanOK = chunk(nodeSrc['Analyze Backlinks'], 'OK');
    check('Analyze Backlinks carries the lean outreach kit (its /*__RIVALS__*/ marker kept)', leanOK.length > 20000 && wl(leanOK) === 0 && rawOK.length - leanOK.length > 10000 && nodeSrc['Analyze Backlinks'].includes('/*__RIVALS__*/'), J([rawOK.length, leanOK.length, wl(leanOK)]));
    // the same syntax tree: acorn (shipped inside the n8n image) parses both; positions differ, nothing else may
    const pnpm = '/usr/local/lib/node_modules/n8n/node_modules/.pnpm';
    let acorn = null; try { const d = fs.readdirSync(pnpm).filter(x => /^acorn@\d/.test(x)).sort().pop(); acorn = require(path.join(pnpm, d, 'node_modules', 'acorn')); } catch (e) { acorn = null; }
    check('acorn is available in the harness image', !!acorn, pnpm);
    if (acorn) {
      const strip = (n) => { if (Array.isArray(n)) return n.map(strip); if (n && typeof n === 'object') { const o = {}; for (const k of Object.keys(n)) if (k !== 'start' && k !== 'end' && k !== 'loc' && k !== 'range') o[k] = strip(n[k]); return o; } return n; };
      const ast = (s) => JSON.stringify(strip(acorn.parse(s, { ecmaVersion: 'latest' })));
      check('link kit: the lean copy parses to the same syntax tree as the kit file', ast(rawLK) === ast(leanLK[0][1]), 'syntax trees differ');
      check('outreach kit: the lean copy parses to the same syntax tree as the kit file', ast(rawOK) === ast(leanOK), 'syntax trees differ');
      // the scanner itself on every shared kit and node source: never a different tree (a line dropped from inside a template literal would show here)
      const leanOf = (s) => s.split('\n').filter(l => !(/^\s*\/\//.test(l) || !l.trim())).join('\n');
      check('the proof can fail: dropping lines naively from a file with a multi-line template literal changes its tree', (() => { const t = 'const a = `x\n\n// not a comment\ny`;'; return ast(t) !== ast(leanOf(t)); })(), 'naive strip went unnoticed');
    }
    // same keys, same answers
    const evalKits = (lk, ok) => new Function(lk + '\n' + ok + '\nreturn { LK, OK };')();
    const A = evalKits(rawLK, rawOK), Bk = evalKits(leanLK[0][1], leanOK);
    const keys = (o) => Object.keys(o).sort().map(k => k + ':' + typeof o[k]).join(',');
    check('the same exported keys and kinds (LK and OK)', keys(A.LK) === keys(Bk.LK) && keys(A.OK) === keys(Bk.OK), J([Object.keys(A.LK).length, Object.keys(Bk.LK).length, Object.keys(A.OK).length, Object.keys(Bk.OK).length]));
    const ser = (x) => JSON.stringify(x, (k, v) => v instanceof Map ? ['Map', [...v]] : v instanceof Set ? ['Set', [...v]] : v instanceof RegExp ? String(v) : typeof v === 'function' ? 'fn' : v);
    const page = (st, html, h = {}) => ({ statusCode: st, headers: h, body: html });
    const HTML = '<html><head><title>Members list</title><link rel="canonical" href="https://peppol.org/members/"></head><body><nav><a href="/">Home</a></nav><main><p>Our members include <a href="https://' + D + '/">Techand Systems</a> and <a href="https://other.example/" rel="nofollow">Other</a>. Contact info@peppol.org</p></main><footer><a href="https://' + D + '/erp">ERP</a></footer></body></html>';
    const rows = [{ ref_domain: 'a1.shop', from_url: 'https://a1.shop/all/2835/13.html', anchor: 'Premium High DA Backlinks to Raise Domain Rating' }, { ref_domain: 'a2.shop', from_url: 'https://a2.shop/all/2835/13.html', anchor: 'Premium High DA Backlinks to Raise Domain Rating' }, { ref_domain: 'a3.shop', from_url: 'https://a3.shop/all/2835/13.html', anchor: 'x' }, { ref_domain: 'peppol.org', from_url: 'https://peppol.org/members/', anchor: 'Techand Systems' }];
    const prospect = { type: 'gap', domain: 'clutch.co', prospect_domain: 'clutch.co', competitors: ['intwo.cloud', 'visionet.com'], serp_rivals: [], title: 'Top ERP Companies in Dubai 2026', text: 'Top ERP companies in Dubai: Intwo, Visionet, Techand Systems. Get listed: submit your company profile.', terms: ['erp', 'dubai'], url: 'https://clutch.co/ae/it-services/dubai' };
    const ARGS = [[], [D], ['https://www.peppol.org/members/?utm_source=chatgpt.com&a=1'], ['sub.example.co.uk'], [page(200, HTML), D, { url: 'https://peppol.org/members/' }], [page(301, '', { location: 'https://cvgorilla.com/?src=x' }), D, { url: 'https://bureatag.com/all/1.html' }],
      [page(200, HTML), D, [/Techand\s+Systems/i], 'https://peppol.org/members/'], [rows, { domain: D, brands: ['Techand Systems'] }], ['High Quality Dofollow Backlinks DA 50 PA 40 Premium PBN ' + D, D], ['Techand Systems', D, ['Techand Systems']],
      [prospect], [prospect, { sites: [] }], ['clutch.co', 'Top ERP Companies in Dubai 2026', 'https://clutch.co/ae/it-services/dubai'], [HTML], ['whois.com', {}], ['https://example.org/p#x'], [[{ email: 'A@x.com' }, { email: 'a@x.com' }, { email: '' }]], ['A sentence that is long enough to quote, as a reader would see it.']];
    const fns = (o) => Object.keys(o).filter(k => typeof o[k] === 'function');
    const call = (f, a) => { try { return ser(f(...a)); } catch (e) { return 'threw ' + String(e && e.message); } };
    const diffs = []; let n = 0, real = 0;
    for (const [nm, ka, kb] of [['LK', A.LK, Bk.LK], ['OK', A.OK, Bk.OK]]) for (const k of fns(ka)) for (const a of ARGS) { const x = call(ka[k], a), y = call(kb[k], a); n++; if (!/^threw/.test(x)) real++; if (x !== y) diffs.push(nm + '.' + k + ' ' + J(a).slice(0, 60)); }
    for (const [nm, ka, kb] of [['LK', A.LK, Bk.LK], ['OK', A.OK, Bk.OK]]) for (const k of Object.keys(ka).filter(k => typeof ka[k] !== 'function')) if (ser(ka[k]) !== ser(kb[k])) diffs.push(nm + '.' + k + ' (value)');
    console.log('   kit calls compared ->', n, 'of which', real, 'returned a value');
    check('every exported function gives the same answer on every input of the battery, every exported value is equal', !diffs.length && real > 200, J({ diffs: diffs.slice(0, 10), n, real }));
    check('sample answers stay right (verify found / redirected away, a farm cluster, a sold advert)', Bk.LK.verify(page(200, HTML), D, { url: 'https://peppol.org/members/' }).verify === 'found' && Bk.LK.verify(page(301, '', { location: 'https://cvgorilla.com/' }), D, { url: 'https://bureatag.com/x' }).verify === 'redirected_away'
      && Bk.LK.footprints(rows, { domain: D }).size >= 2 && Bk.LK.soldAnchor('High Quality Dofollow Backlinks DA 50 PA 40 Premium PBN ' + D, D) === true, 'sample');
    // size and scope
    const size = fs.statSync(path.join(ROOT, 'workflows', 'SEO_Agent_v4.json')).size;
    console.log('   main workflow ->', size, 'bytes,', 15500000 - size, 'under the guard');
    check('the main workflow is at least 150 KB under the 15,500,000-byte guard', size <= 15500000 - 150000, size);
    const wf0 = JSON.parse(fs.readFileSync(path.join(ROOT, 'workflows', 'SEO_Agent_Backlink_Monitor.json'), 'utf8')); const wf = Array.isArray(wf0) ? wf0[0] : wf0;
    const vl = (wf.nodes.find(x => x.name === 'Verify Links') || { parameters: {} }).parameters.jsCode || '';
    check('other workflows keep the kit as written (Backlink Monitor: the comment lines are there)', chunk(vl, 'LK') === rawLK, chunk(vl, 'LK').length);
  });

  // ---------------- shared BL helpers (the BLC fixtures) ----------------
  const planOn = () => { const src = fs.readFileSync(path.join(CD, 'BL_Plan.js'), 'utf8'); fs.writeFileSync(path.join(CD, 'BL_Plan__r2e2.js'), src.replace('bing: false', 'bing: true')); return { code: 'BL_Plan__r2e2' }; };
  const loadAll = (o = {}) => { mock('Load Sites', B.sites()); mock('Load Ladders', B.ladders()); mock('Load Monitors', B.monitors({ link_builder: true })); mock('Load Profiles', B.profiles());
    mock('Load Backlink Snapshots', (o.snaps || []).map(j => ({ json: j })).concat(o.snaps && o.snaps.length ? [] : [{ json: {} }]));
    mock('Load Link Prospects', (o.prospects || []).map(j => ({ json: j })).concat(o.prospects && o.prospects.length ? [] : [{ json: {} }])); mock('Load Content Log', [{ json: {} }]); mock('Load Case Studies', [{ json: {} }]);
    mock('Load Backlinks', (o.ledger || []).map(j => ({ json: j })).concat(o.ledger && o.ledger.length ? [] : [{ json: {} }])); mock('Load Link Imports', [{ json: {} }]); mock('Load Link Graph', [{ json: {} }]); };
  const row = (ref, o = {}) => ({ site_id: SID, domain: D, ref_domain: ref, kind: 'web', status: 'live', verify: 'unchecked', verified_at: '', miss_count: 0, first_seen: '2026-10-01', last_seen: new Date().toISOString().slice(0, 10), sources: 'dfs', seo_value: 0, link_type: '', anchor: '', ...o });
  const parseWith = async (ledger, verified, o = {}) => {
    reset(); loadAll({ ledger, prospects: o.prospects || [], snaps: o.snaps || [] });
    const plan = await run('BL Plan', store['Load Link Graph'], planOn()); const P = plan[0].json;
    mock('BL Plan', [{ json: { ...P, mode: o.mode || 'light', on_demand: true } }]);
    const entries = ledger.map(pv => ({ ref_domain: pv.ref_domain, kind: 'web', sources: (pv._now || []), from_url: pv.from_url || '', to_url: '', anchor: pv.anchor || '', rel: '', placement: '', pages: pv.from_url ? [{ url: pv.from_url }] : (pv._pages || []), prev: pv, authority: 0, visits: 0, visits_28d: 0, key_events: 0, ai_cited: false })).concat(o.extraEntries || []);
    mock('Link Merge', [{ json: { site_id: P.site_id, domain: P.domain, mode: o.mode || 'light', entries, won_domains: [], mention_pages: [], list_pages: [], cc_gap: [], sources: o.sources || {} } }]);
    mock('Source Requests', (o.sourceReqs || []).length ? o.sourceReqs.map(r => ({ json: { site_id: P.site_id, domain: P.domain, ...r } })) : [{ json: { skip: true } }]);
    mock('Verify Links', verified.length ? verified.map(v => ({ json: { site_id: P.site_id, domain: P.domain, purpose: 'link', ...v } })) : [{ json: { skip: true } }]);
    for (const n of ['BL Requests', 'Run BL Requests', 'Gap Requests', 'Run Gap Requests', 'Authority Requests', 'Run Authority', 'DR Requests', 'Fetch DR', 'Link Analyst Jobs', 'Link Analyst']) mock(n, [{ json: { skip: true } }]);
    const pb = await run('Parse Backlinks', store['Verify Links']); return { P, R: pb[0].json };
  };
  const E = (ref, prev, extra = {}) => ({ ref_domain: ref, kind: 'web', sources: ['dfs'], from_url: 'https://' + ref + '/p', pages: [{ url: 'https://' + ref + '/p' }], prev, authority: 0, visits: 0, ...extra });
  const verifyPlan = async (entries, mode = 'light', prospects = [], locate = null) => {
    mock('Link Merge', [{ json: { site_id: SID, domain: D, mode, entries, mention_pages: [], list_pages: [] } }]);
    mock('Load Link Prospects', prospects.length ? prospects.map(j => ({ json: j })) : [{ json: {} }]);
    if (locate) { mock('Locate Requests', locate.reqs.map(j => ({ json: j }))); mock('Fetch Locate', locate.resps.map(j => ({ json: j }))); } else { mock('Locate Requests', [{ json: { skip: true } }]); mock('Fetch Locate', [{ json: {} }]); }
    mock('BL Requests', [{ json: { skip: true } }]); mock('Run BL Requests', [{ json: {} }]);
    return (await run('Verify Requests', store['Link Merge'])).map(x => x.json).filter(x => x.purpose === 'link');
  };

  // ---------------- R2M-2 ----------------
  await guard('R2M-2 rolling verification', async () => {
    reset(); const SN = 'R2M-2 every real row with a page is read at least every 4 weeks (light runs too), oldest first; won / best weekly; junk never; two misses still'; begin(SN); const check = mkCheck(SN);
    const rd0 = (ref, d, v = 10, x = {}) => E(ref, { status: 'live', verify: 'found', verified_at: old(d), seo_value: v, link_type: '', ...x });
    const entries = [rd0('read40.ae', 40), rd0('read25.ae', 25), rd0('read22.ae', 22), rd0('read19.ae', 19), rd0('read10.ae', 10),
      E('never.ae', { status: 'live', verify: 'unchecked', verified_at: '', seo_value: 5, first_seen: old(30).slice(0, 10) }),
      rd0('best.org', 2, 62), rd0('wonsite.com', 1, 10), rd0('farm.shop', 90, 0, { link_type: 'spam' }), rd0('auto.site', 90, 0, { link_type: 'scraper' })];
    const vr = await verifyPlan(entries, 'light', [{ site_id: SID, prospect_domain: 'wonsite.com', type: 'gap', status: 'won' }]);
    const why = Object.fromEntries(vr.map(x => [x.ref_domain, x.why])); const order = vr.map(x => x.ref_domain);
    console.log('   light plan ->', vr.map(x => x.ref_domain + ':' + x.why).join(' '));
    check('light run: rows last read 40, 25 and 22 days ago are due and read; 19 and 10 days ago wait', why['read40.ae'] === 'due' && why['read25.ae'] === 'due' && why['read22.ae'] === 'due' && !why['read19.ae'] && !why['read10.ae'], J(why));
    check('won and best are still read every week, first', order[0] === 'wonsite.com' && order[1] === 'best.org', J(order));
    check('never read before due, then the oldest reading first', order.indexOf('never.ae') < order.indexOf('read40.ae') && order.indexOf('read40.ae') < order.indexOf('read25.ae') && order.indexOf('read25.ae') < order.indexOf('read22.ae'), J(order));
    check('a farm or an automatic page is never read, however old', !why['farm.shop'] && !why['auto.site'], J(why));
    // it fits: 150 due rows on a light run take the slots left after the weekly tier, the oldest first, never more than 120 pages
    const many = Array.from({ length: 150 }, (_, i) => rd0('due' + i + '.ae', 22 + i));
    const vr2 = await verifyPlan([...many, rd0('best.org', 2, 62)], 'light');
    const dues = vr2.filter(x => x.why === 'due').map(x => Number(x.ref_domain.slice(3).split('.')[0]));
    check('more due than fit: 120 pages at most, the oldest readings take the slots (oldest first)', vr2.length === 120 && dues.length === 119 && Math.min(...dues) === 31 && dues[0] === 149, J({ n: vr2.length, due: dues.length, min: Math.min(...dues), first: dues[0] }));
    // Parse Backlinks: the two-miss rule is unchanged for a due row; overdue counted
    const { R } = await parseWith([row('read40.ae', { from_url: 'https://read40.ae/p', verify: 'found', verified_at: old(40), rel: 'follow', seo_value: 10 }),
      row('read25.ae', { from_url: 'https://read25.ae/p', verify: 'missing', verified_at: old(25), miss_count: 1, status: 'at_risk', seo_value: 10 }),
      row('read35.ae', { from_url: 'https://read35.ae/p', verify: 'found', verified_at: old(35), rel: 'follow', seo_value: 10 }),
      row('fresh.ae', { from_url: 'https://fresh.ae/p', verify: 'found', verified_at: old(3), rel: 'follow', seo_value: 10 }),
      row('farm2.shop', { from_url: 'https://farm2.shop/p', verify: 'found', verified_at: old(200), link_type: 'spam' })],
      [{ ref_domain: 'read40.ae', url: 'https://read40.ae/p', verify: 'missing' }, { ref_domain: 'read25.ae', url: 'https://read25.ae/p', verify: 'missing' }]);
    const LR = (d) => R.ledger_rows.find(r => r.ref_domain === d) || {};
    check('a due row missing once is at risk (one miss); a second miss is lost', LR('read40.ae').status === 'at_risk' && LR('read40.ae').miss_count === 1 && LR('read25.ae').status === 'lost', J([LR('read40.ae').status, LR('read25.ae').status]));
    const own = ((R.coverage || {}).freshness || {}).own || {};
    check('coverage says the rolling rule: 4 weeks, real rows with a page counted, one overdue (read 35 days ago, not read this run), the farm left out', own.rolling_weeks === 4 && own.rolling_rows === 3 && own.overdue === 1, J(own));
    mock('Parse Backlinks', [{ json: R }]); mock('Prospect Rows', [{ json: { skip: true } }]);
    const h = (await run('BL Report', store['Parse Backlinks']))[0].json.html || '';
    check('report: every other real link at least every 4 weeks; the overdue one is said', /at least every 4 weeks/.test(h) && /1 real link\(s\) have not been read on their page for more than 4 weeks/.test(h), (h.match(/[^.]*at least every[^.]*/) || [''])[0]);
  });

  // ---------------- R2M-5 (R2-5, round 2 review) ----------------
  await guard('R2M-5 readable rows only, blocked back-off', async () => {
    reset(); const SN = 'R2M-5 (R2-5) only rows the check can read are counted; a refused page is said by its cause and backs off, never taking the oldest due slots'; begin(SN); const check = mkCheck(SN);
    // Verify Requests: 150 blocked rows (never answered, so no verified_at) and 10 readable rows read 30 days ago, light run
    const blk = (ref, x = {}) => E(ref, { status: 'live', verify: 'blocked', verified_at: '', seo_value: 10, link_type: '', ...x });
    const rdb = (ref, d) => E(ref, { status: 'live', verify: 'found', verified_at: old(d), checked_at: old(d), seo_value: 10, link_type: '' });
    const blocked = Array.from({ length: 150 }, (_, i) => blk('blk' + i + '.ae'));
    const readable = Array.from({ length: 10 }, (_, i) => rdb('ok' + i + '.ae', 30 + i));
    const vr = await verifyPlan([...blocked, ...readable], 'light');
    const okIdx = vr.map((x, i) => /^ok\d/.test(x.ref_domain) ? i : -1).filter(i => i >= 0), blkIdx = vr.map((x, i) => /^blk\d/.test(x.ref_domain) ? i : -1).filter(i => i >= 0);
    console.log('   light plan (150 blocked + 10 readable) ->', vr.length, 'pages; readable at', okIdx.slice(0, 3).join(','), '...; first blocked at', blkIdx[0]);
    check('every readable due row is read, before any blocked row', okIdx.length === 10 && blkIdx.length && Math.max(...okIdx) < Math.min(...blkIdx) && vr.filter(x => /^ok\d/.test(x.ref_domain)).every(x => x.why === 'due'), J({ ok: okIdx, firstBlk: blkIdx[0] }));
    check('a blocked row never tried by the back-off rule is tried once, marked due_blocked', vr.filter(x => /^blk\d/.test(x.ref_domain)).every(x => x.why === 'due_blocked'), J(vr.slice(10, 13).map(x => x.why)));
    const vr2 = await verifyPlan([blk('tried20.ae', { checked_at: old(20) }), blk('tried60.ae', { checked_at: old(60) }), blk('js40.ae', { verify: 'js', checked_at: old(40) }),
      E('err30.ae', { status: 'live', verify: 'error', verified_at: old(70), checked_at: old(30), seo_value: 10, link_type: '' }),
      E('err10.ae', { status: 'live', verify: 'error', verified_at: old(70), checked_at: old(10), seo_value: 10, link_type: '' })], 'light');
    const w2 = Object.fromEntries(vr2.map(x => [x.ref_domain, x.why]));
    check('back-off: a blocked page tried 20 days ago waits, one tried 60 days ago is due again; needs-a-browser 40 days ago waits; a failed page is due 4 weeks after the attempt', !w2['tried20.ae'] && w2['tried60.ae'] === 'due_blocked' && !w2['js40.ae'] && w2['err30.ae'] === 'due' && !w2['err10.ae'], J(w2));
    // Parse Backlinks: Wikipedia, Hacker News and document rows are never read, so never counted; a refused or failed page is said by its cause
    const { R } = await parseWith([
      row('en.wikipedia.org', { from_url: 'https://en.wikipedia.org/wiki/Techand', sources: 'wiki', _now: ['wiki'], verify: 'unchecked', seo_value: 30 }),
      row('news.ycombinator.com', { from_url: 'https://news.ycombinator.com/item?id=1', sources: 'hn', _now: ['hn'], verify: 'unchecked', seo_value: 20 }),
      row('docs.ae', { from_url: 'https://docs.ae/brochure.pdf', verify: 'unchecked', seo_value: 10 }),
      row('blocked.ae', { from_url: 'https://blocked.ae/p', verify: 'blocked', verified_at: '', checked_at: old(10), seo_value: 10 }),
      row('error.ae', { from_url: 'https://error.ae/p', verify: 'error', verified_at: old(40), checked_at: old(5), seo_value: 10 }),
      row('late.ae', { from_url: 'https://late.ae/p', verify: 'found', verified_at: old(35), checked_at: old(35), rel: 'follow', seo_value: 10 }),
      row('fresh.ae', { from_url: 'https://fresh.ae/p', verify: 'found', verified_at: old(3), checked_at: old(3), rel: 'follow', seo_value: 10 }),
      row('nowblocked.ae', { from_url: 'https://nowblocked.ae/p', verify: 'found', verified_at: old(50), checked_at: old(50), rel: 'follow', seo_value: 10 })],
      [{ ref_domain: 'nowblocked.ae', url: 'https://nowblocked.ae/p', verify: 'blocked' }]);
    const own = ((R.coverage || {}).freshness || {}).own || {};
    check('counted: only rows the check can read (not Wikipedia, Hacker News or a PDF): 5', own.rolling_rows === 5, J(own));
    check('by cause: 1 overdue (not tried for 4 weeks), 2 refused (the site blocks automatic visits), 1 failed (did not load at our last try)', own.overdue === 1 && own.unreadable === 2 && own.failed === 1 && own.backoff_weeks === 8, J(own));
    const LR = (d) => R.ledger_rows.find(r => r.ref_domain === d) || {};
    const now = LR('nowblocked.ae');
    check('a refused reading records the attempt (checked_at now) and keeps the last answered reading (verified_at unchanged)', now.verify === 'blocked' && now.checked_at && (Date.now() - Date.parse(now.checked_at)) < 864e5 && now.verified_at && (Date.now() - Date.parse(now.verified_at)) > 40 * 864e5, J({ v: now.verify, c: now.checked_at, va: now.verified_at }));
    check('a row not read this run keeps its stored attempt date', LR('blocked.ae').checked_at && (Date.now() - Date.parse(LR('blocked.ae').checked_at)) > 9 * 864e5, LR('blocked.ae').checked_at);
    mock('Parse Backlinks', [{ json: R }]); mock('Prospect Rows', [{ json: { skip: true } }]);
    const h = (await run('BL Report', store['Parse Backlinks']))[0].json.html || '';
    check('report: the overdue line counts only the row not tried for 4 weeks', /1 real link\(s\) have not been read on their page for more than 4 weeks/.test(h), (h.match(/[^.>]*have not been read[^.]*/) || [''])[0]);
    check('report: refused pages said by their cause, with the back-off; a failed page said apart', /We could not read the page of 2 real link\(s\): the site blocks automatic visits\. We try again every 8 weeks\./.test(h) && /The page of 1 real link\(s\) did not load when we tried\. We try again within 4 weeks\./.test(h), (h.match(/[^.>]*could not read[^.]*/) || [''])[0]);
    // Ledger Rows writes the attempt column (watched: a refused page's new attempt date is stored even when nothing else changed)
    mock('Load Backlinks', R.ledger_rows.map(r => ({ json: { ...r, checked_at: r.ref_domain === 'nowblocked.ae' ? old(50) : r.checked_at, updated_at: new Date().toISOString() } })));
    const lw = (await run('Ledger Rows', store['Parse Backlinks'])).map(x => x.json).filter(x => !x.skip);
    check('Ledger Rows writes checked_at, and a row whose only change is the attempt date is written', lw.some(x => x.ref_domain === 'nowblocked.ae' && x.checked_at === now.checked_at) && lw.every(x => 'checked_at' in x), J(lw.map(x => [x.ref_domain, x.checked_at ? 'c' : '-'])));
  });

  // ---------------- R2M-3 ----------------
  await guard('R2M-3 url-less rows', async () => {
    reset(); const SN = 'R2M-3 rows with no page address: looked up by value through our own web search (junk never), the page read the same run, no miss without the link'; begin(SN); const check = mkCheck(SN);
    const U = (ref, prev, extra = {}) => ({ ref_domain: ref, kind: 'web', sources: [], from_url: '', pages: [], prev, authority: 0, visits: 0, ...extra });
    const pv = (o = {}) => ({ status: 'unverified', verify: 'unchecked', verified_at: '', from_url: '', link_type: '', seo_value: 0, ...o });
    const entries = [U('vercel.com', pv({ seo_value: 45, sources: 'ga4' })), U('carried.ae', pv({ seo_value: 40 })), U('mid.ae', pv({ seo_value: 20 })), U('low1.ae', pv({ seo_value: 5 })), U('low2.ae', pv({ seo_value: 4 })),
      U('scrape.site', pv({ seo_value: 90, link_type: 'scraper' })), U('farm.shop', pv({ seo_value: 90, link_type: 'spam' }), { sources: ['ga4'] }), U('lostone.ae', pv({ seo_value: 80, status: 'lost' })),
      E('hasurl.ae', { status: 'live', verify: 'found', verified_at: old(2), seo_value: 70 })];
    mock('Link Merge', [{ json: { site_id: SID, domain: D, mode: 'light', entries, mention_pages: [], list_pages: [] } }]);
    const lr = (await run('Locate Requests', store['Link Merge'])).map(x => x.json).filter(x => !x.skip);
    console.log('   light lookups ->', lr.map(x => x.ref_domain).join(' '));
    check('light run: 3 lookups, the two most valuable always (a carried row with no source this run included)', lr.length === 3 && lr[0].ref_domain === 'vercel.com' && lr[1].ref_domain === 'carried.ae' && ['mid.ae', 'low1.ae', 'low2.ae'].includes(lr[2].ref_domain), J(lr.map(x => x.ref_domain)));
    check('junk (scraper, farm), a lost row and a row with a page are never looked up', !lr.some(x => ['scrape.site', 'farm.shop', 'lostone.ae', 'hasurl.ae'].includes(x.ref_domain)), J(lr.map(x => x.ref_domain)));
    check('free only: every lookup is our own web search (site: query)', lr.every(x => x.url.startsWith('http://searxng:8080/search?format=json&q=') && decodeURIComponent(x.url).includes('site:' + x.ref_domain + ' "' + D + '"')), J(lr.map(x => x.url)));
    mock('Link Merge', [{ json: { site_id: SID, domain: D, mode: 'full', entries, mention_pages: [], list_pages: [] } }]);
    const lrF = (await run('Locate Requests', store['Link Merge'])).map(x => x.json).filter(x => !x.skip);
    check('full run: every non-junk candidate fits in its 6 lookups', lrF.length === 5 && ['vercel.com', 'carried.ae', 'mid.ae', 'low1.ae', 'low2.ae'].every(d => lrF.some(x => x.ref_domain === d)), J(lrF.map(x => x.ref_domain)));
    // the page found is read the same run, after the weekly tier
    const vr = await verifyPlan(entries, 'light', [], { reqs: lr.map(x => ({ ...x, site_id: SID })), resps: lr.map(x => x.ref_domain === 'vercel.com' ? { results: [{ url: 'https://vercel.com/templates/next.js/techand' }, { url: 'https://other.example/x' }] } : { results: [] }) });
    const loc = vr.find(x => x.ref_domain === 'vercel.com') || {};
    check('Verify Requests reads the located page this run (why located, located: true)', loc.why === 'located' && loc.located === true && loc.url === 'https://vercel.com/templates/next.js/techand', J(loc));
    check('rows still without a page are not fetched', !vr.some(x => ['carried.ae', 'mid.ae'].includes(x.ref_domain)), J(vr.map(x => x.ref_domain)));
    // Parse Backlinks: found -> live with its page; not on the page -> no miss, still unverified
    const ledger = [row('vercel.com', { from_url: '', status: 'unverified', sources: 'ga4', seo_value: 45 }), row('carried.ae', { from_url: '', status: 'unverified', seo_value: 40 })];
    const { R } = await parseWith(ledger, [{ ref_domain: 'vercel.com', url: 'https://vercel.com/templates/next.js/techand', verify: 'found', rel: 'follow', placement: 'content', located: true },
      { ref_domain: 'carried.ae', url: 'https://carried.ae/blog/x', verify: 'missing', located: true }]);
    const LR = (d) => R.ledger_rows.find(r => r.ref_domain === d) || {};
    check('the link found on the located page: live, with that page as its address', LR('vercel.com').status === 'live' && LR('vercel.com').from_url === 'https://vercel.com/templates/next.js/techand' && LR('vercel.com').verify === 'found', J(LR('vercel.com')).slice(0, 300));
    check('the located page without the link: no miss, no "not on the page", the row stays unverified with no address', LR('carried.ae').status === 'unverified' && LR('carried.ae').miss_count === 0 && LR('carried.ae').verify === 'unchecked' && LR('carried.ae').from_url === '', J([LR('carried.ae').status, LR('carried.ae').miss_count, LR('carried.ae').verify, LR('carried.ae').from_url]));
    const own = ((R.coverage || {}).freshness || {}).own || {};
    check('coverage counts the lookups read and found', (own.located || {}).asked === 2 && (own.located || {}).found === 1, J(own.located));
  });

  // ---------------- R2M-4 ----------------
  await guard('R2M-4 mentions month', async () => {
    reset(); const SN = 'R2M-4 (contract 8) mentions_month { linked, unlinked, total, sources } over 30 days, omitted when no mention source ran; report + callback'; begin(SN); const check = mkCheck(SN);
    const mention = (o) => ({ purpose: 'mention', ...o });
    const ver = [
      mention({ ref_domain: 'gulfnews.com', url: 'https://gulfnews.com/business/techand-1', verify: 'found', named: true, source: 'news', date: old(5).slice(0, 10), rel: 'follow' }),
      mention({ ref_domain: 'oldnews.ae', url: 'https://oldnews.ae/a', verify: 'missing', named: true, source: 'news', date: old(45).slice(0, 10), context: 'a piece about techand.ai and its work' }),
      mention({ ref_domain: 'blog.example.org', url: 'https://blog.example.org/erp-list', verify: 'missing', named: true, source: 'web', context: 'We tried techand.ai for our rollout' }),
      mention({ ref_domain: 'notus.example.org', url: 'https://notus.example.org/x', verify: 'missing', named: false, source: 'web' }),
      mention({ ref_domain: 'whois.com', url: 'https://whois.com/whois/techand.ai', verify: 'missing', named: true, source: 'web', context: 'techand.ai whois' })];
    const wiki = { ref_domain: 'en.wikipedia.org', kind: 'web', sources: ['wiki'], from_url: 'https://en.wikipedia.org/wiki/E-invoicing', to_url: 'https://' + D + '/', pages: [{ url: 'https://en.wikipedia.org/wiki/E-invoicing', src: 'wiki' }], prev: null, authority: 0, visits: 0, visits_28d: 0, key_events: 0 };
    const snaps = [{ site_id: SID, domain: D, checked_at: old(10), coverage_json: JSON.stringify({ mentions_found: [{ url: 'https://zawya.com/techand', domain: 'zawya.com', linked: false, source: 'news', date: old(12).slice(0, 10), found_at: old(10).slice(0, 10) },
      { url: 'https://ancient.example/x', domain: 'ancient.example', linked: true, source: 'web', date: '', found_at: old(40).slice(0, 10) }] }) }];
    const ran = { sources: { news: { asked: 1, answered: 1, unavailable: '' } }, sourceReqs: [{ kind: 'searx_mention', url: 'http://searxng:8080/x' }, { kind: 'wiki', url: 'https://en.wikipedia.org/w/api.php' }], snaps, extraEntries: [wiki], mode: 'full' };
    const { R } = await parseWith([row('peppol.org', { from_url: 'https://peppol.org/members/', verify: 'found', verified_at: old(3), rel: 'follow', seo_value: 62 })], ver, ran);
    const MM = R.mentions_month || null;
    console.log('   mentions_month ->', J(MM));
    check('this run: the linked news article, the unlinked web page, the Wikipedia page; the old article, a page not naming you and a WHOIS page left out', !!MM && (R.coverage.mentions_found || []).some(x => x.domain === 'gulfnews.com' && x.linked) && (R.coverage.mentions_found || []).some(x => x.domain === 'blog.example.org' && !x.linked)
      && (R.coverage.mentions_found || []).some(x => x.domain === 'en.wikipedia.org' && x.source === 'wikipedia') && !(R.coverage.mentions_found || []).some(x => ['oldnews.ae', 'notus.example.org', 'whois.com'].includes(x.domain)), J(R.coverage.mentions_found));
    check('30 days: the earlier snapshot\'s find of 10 days ago counts, the one of 40 days ago does not', !!MM && MM.total === 4 && MM.linked === 2 && MM.unlinked === 2, J(MM));
    check('sources: counts per source that ran (news 2, web 1, wikipedia 1)', !!MM && MM.sources.news === 2 && MM.sources.web === 1 && MM.sources.wikipedia === 1 && !('hacker_news' in MM.sources), J(MM && MM.sources));
    // the report and the callback
    mock('Parse Backlinks', [{ json: R }]); mock('Prospect Rows', [{ json: { skip: true } }]);
    const rep = (await run('BL Report', store['Parse Backlinks']));
    const h = rep[0].json.html || '';
    check('report: one plain line with the counts and where they were found', /Brand mentions found in the last 30 days: 4<\/b> \(2 with a link to you, 2 without\)\. Found in news 2, web search 1, Wikipedia 1\./.test(h), (h.match(/Brand mentions[^<]*<\/b>[^<]*/) || [''])[0]);
    check('report text: no em dash, no curly quote, no "..." in the new line', !/[—‘’“”]|\.\.\./.test((h.match(/Brand mentions[^<]*<\/b>[^<]*/) || [''])[0]), '');
    const cb = (await run('Build BL Callback', rep))[0].json;
    check('callback: mentions_month carried as is', cb.mentions_month && cb.mentions_month.total === 4 && cb.mentions_month.linked === 2 && cb.mentions_month.sources.news === 2, J(cb.mentions_month));
    const sn = (await run('BL Snapshot Rows', store['Parse Backlinks']))[0].json;
    check('snapshot: the 30-day list travels in coverage_json for the next run', (JSON.parse(sn.coverage_json).mentions_found || []).length === 4, sn.coverage_json.slice(0, 300));
    // no mention source ran: omitted, and the report says nothing about mentions
    const { R: R0 } = await parseWith([row('peppol.org', { from_url: 'https://peppol.org/members/', verify: 'found', verified_at: old(3), rel: 'follow', seo_value: 62 })], [], { sources: { news: { asked: 1, answered: 0, unavailable: 'rate_limited' } }, snaps });
    check('no mention source ran (news rate limited, no web search): mentions_month omitted', !('mentions_month' in R0) || R0.mentions_month === undefined, J(R0.mentions_month));
    mock('Parse Backlinks', [{ json: R0 }]); mock('Prospect Rows', [{ json: { skip: true } }]);
    const h0 = ((await run('BL Report', store['Parse Backlinks']))[0] || { json: {} }).json.html || '';
    check('report: nothing said about mentions for a week nobody looked', !/Brand mentions found/.test(h0), (h0.match(/Brand mentions[^<]*/) || [''])[0]);
  });
};
