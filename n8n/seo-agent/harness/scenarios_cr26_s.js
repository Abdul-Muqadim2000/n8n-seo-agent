// CR26S1.. (client report 2026-11-26, devaicon.com "Issues-3.docx" I2; package CR26-S, build section 207, contract C1): ONE settle rule.
// "The tool writes the page on 'ai development companies' and after some time it says we should improve this page instead of ranking it."
// Production shape (public addresses only, no personal data):
//   devaicon.com ladder lad_mw28vc20jc4w "agentic ai development in uae" (UAE), rung 2:
//     "ai development companies"      /services/ai-development-companies        published 2026-11-05 (content log 25), indexed, last crawl
//                                                                                 2026-11-19, 287 impressions, 0 internal links in, not in the top 50
//     "ai app development companies"  /services/ai-app-development-companies    published 2026-11-06 (content log 59)
//     "ai app development"            /services/ai-app-development-companies-2  an improvement of the page above published at a copy address
//                                                                                 on 2026-11-23 (content log 73)
//   The rank report of 2026-11-20 (and 11-26) said "Work on rung 2 ... Write or improve" with the published page as the page to run: the app
//   made it "Improve your page for "ai development companies"" (a paid re-write) 15 days after we published it with grade 100.
//   techand.ai ERP ladder: the guide /insights/is-microsoft-dynamics-365-an-erp-system was rewritten by OUR striking refresh on 2026-11-19 under
//   another keyword ("evergreen erp cloud dynamics 365", content log 71); the 2026-11-26 report asked again to "write or improve" it (and listed
//   "ms 365 erp", already #5).
// Checks:
//   CR26S1  the kit SP.settle (C1): 28 days and Google's crawl, cap 56, a copy counts as its original, any keyword, a written version waiting,
//           the client's improvement, the facts and the plain why; controls (old page, crawled after 28 days, no index row)
//   CR26S2  Tracker Report, devaicon 2026-11-26: `wait_rung` with the facts and the date, no page to run (FAILS on the code before CR26-S)
//   CR26S3  Tracker Report, devaicon 2026-11-20: the two published pages wait, only the page not written yet is asked for (FAILS before)
//   CR26S4  Tracker Report, techand 2026-11-26: the guide refreshed 7 days ago under another keyword waits; "ms 365 erp" (#5) is never listed
//           (FAILS before); the main page improved by address is `wait_top` (FAILS before: the CR23-L window matched the main keyword only)
//   CR26S5  the generated workflows: the Rank Tracker reads seo_index_pages on the path to its report; every path uses SP.settle (no local window)
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const fs = require('fs');
  const path = require('path');
  const zlib = require('zlib');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const V5 = path.join(__dirname, '..', 'v5', 'code');
  const SRC = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const SP = new Function(SRC('_fit_gate.js') + '\n' + SRC('_ladder_rules.js') + '\n' + SRC('_site_pages.js') + '\nreturn SP;')();
  const TELLS = /[—–‘’“”…]|\.\.\./;
  const D = 'https://devaicon.com';
  const T = 'https://www.techand.ai';
  const LAD = 'lad_mw28vc20jc4w', HEAD = 'agentic ai development in uae';
  const ADC = D + '/services/ai-development-companies', AADC = D + '/services/ai-app-development-companies', COPY = AADC + '-2', MAIN = D + '/services/agentic-ai-development-in-uae';
  const logD = [
    { id: 25, domain: 'devaicon.com', keyword: 'ai development companies', source: 'ladder', status: 'published', existing_page_url: '', published_url: ADC, published_at: '2026-11-05T09:38:51.409Z', started_at: '2026-11-04T15:36:47.469Z', ladder_id: LAD, rung: 2 },
    { id: 59, domain: 'devaicon.com', keyword: 'ai app development companies', source: 'ladder', status: 'published', existing_page_url: '', published_url: AADC, published_at: '2026-11-06T09:22:28.110Z', started_at: '2026-11-06T01:28:11.144Z', ladder_id: LAD, rung: 2 },
    { id: 73, domain: 'devaicon.com', keyword: 'ai app development', source: 'ladder', status: 'published', existing_page_url: AADC, published_url: COPY, published_at: '2026-11-23T08:42:54.087Z', started_at: '2026-11-20T01:28:13.151Z', ladder_id: LAD, rung: 2, planned_slug: 'ai-app-development' },
    { id: 12, domain: 'devaicon.com', keyword: HEAD, source: 'ladder', status: 'published', existing_page_url: '', published_url: MAIN, published_at: '2026-10-08T09:00:00.000Z', started_at: '2026-10-07T09:00:00.000Z', ladder_id: LAD, rung: 4 },
  ];
  const idxD = [
    { site_id: 'site_devaicon-com', domain: 'devaicon.com', url: ADC, state: 'indexed', coverage: 'Submitted and indexed', last_crawl: '2026-11-19T00:00:00.000Z', impressions_28d: 287, clicks_28d: 0, linked_n: 0, linked_by: '' },
    { site_id: 'site_devaicon-com', domain: 'devaicon.com', url: AADC, state: 'indexed', last_crawl: '2026-11-21T00:00:00.000Z', impressions_28d: 120, linked_n: 1, linked_by: '["' + MAIN + '"]' },
  ];

  // ======================================================================================================================
  await guard('CR26S1 the kit', async () => {
    reset(); const SN = 'CR26S1 SP.settle (contract C1): a page we published or improved settles 28 days and until Google crawled it after the change (cap 56), keyed by address'; begin(SN); const check = mkCheck(SN);
    check('the kit exposes settle and its constants (28 / 56)', typeof SP.settle === 'function' && SP.SETTLE && SP.SETTLE.min_days === 28 && SP.SETTLE.max_days === 56, J(SP.SETTLE));
    const a = SP.settle(ADC, { logs: logD, index_rows: idxD, now: '2026-11-26T12:00:00.000Z', position: 0 });
    console.log('   devaicon 11-26 ->', J(a));
    check('devaicon "ai development companies" on 2026-11-26: settling since 2026-11-05 until 2026-12-03 (published by us)',
      a.settling === true && a.since === '2026-11-05' && a.until === '2026-12-03' && a.changed_by === 'publish', J(a));
    check('the facts: 21 days, indexed, last crawl 2026-11-19, 287 impressions, not in the top 50, 0 internal links in',
      a.facts.days === 21 && a.facts.indexed === true && a.facts.last_crawl === '2026-11-19' && a.facts.impressions === 287 && a.facts.position === 0 && a.facts.links_in === 0, J(a.facts));
    check('the why says it in plain words, with the date to wait for and the cheap step (internal links), no AI tells',
      /^This page was published on 5 Nov 2026 \(21 days ago\)\. Google has it in search \(last read on 19 Nov 2026, 287 impressions in 28 days\)\./.test(a.why) && /not in the top 50/.test(a.why)
      && /Neither your home page nor \/services links to it yet/.test(a.why)   /* CR26 fix round (L1): what was read */ && /Give Google time until 3 Dec 2026 before changing it\.$/.test(a.why) && !TELLS.test(a.why), a.why);
    const b = SP.settle(AADC, { logs: logD, index_rows: idxD, now: '2026-11-26T00:00:00.000Z' });
    check('a copy address counts as its original: the improvement published at "-2" on 2026-11-23 settles /services/ai-app-development-companies (improve, until 2026-12-21; Google has not read it since)',
      b.settling && b.changed_by === 'improve' && b.since === '2026-11-23' && b.until === '2026-12-21' && /Google has not read it since that change/.test(b.why), J(b));
    const bc = SP.settle(COPY, { logs: logD, index_rows: idxD, now: '2026-11-26T00:00:00.000Z' });
    check('and the copy itself settles with it', bc.settling && bc.since === '2026-11-23', J(bc));
    // techand: our striking refresh under ANOTHER keyword rewrote the ladder's guide
    const G = T + '/insights/is-microsoft-dynamics-365-an-erp-system';
    const logT = [{ keyword: 'dynamics 365 erp system', status: 'published', published_url: G, published_at: '2026-10-02T08:00:00.000Z', existing_page_url: '' },
      { keyword: 'evergreen erp cloud dynamics 365', source: 'striking', status: 'published', existing_page_url: G, published_url: G, published_at: '2026-11-19T10:00:00.000Z', started_at: '2026-11-19T01:00:00.000Z' }];
    const c = SP.settle(G.replace('https://www.', 'https://'), { logs: logT, now: '2026-11-26T01:13:00.000Z' });
    check('techand ERP guide: improved on 2026-11-19 under another keyword, so it settles until 2026-12-17 (host-agnostic address)', c.settling && c.changed_by === 'improve' && c.until === '2026-12-17' && c.facts.days === 6, J(c));
    // the crawl rule and the cap
    const pub = [{ keyword: 'x', status: 'published', published_url: D + '/x', published_at: '2026-10-01T00:00:00.000Z' }];
    const s30a = SP.settle(D + '/x', { logs: pub, index_rows: [{ url: D + '/x', state: 'indexed', last_crawl: '2026-10-20T00:00:00.000Z' }], now: '2026-10-31T00:00:00.000Z' });
    check('control: 30 days, Google crawled it after the change: settled (advice may come back)', s30a.settling === false && s30a.since === '2026-10-01', J(s30a));
    const s30b = SP.settle(D + '/x', { logs: pub, index_rows: [{ url: D + '/x', state: 'indexed', last_crawl: '2026-09-20T00:00:00.000Z' }], now: '2026-10-31T00:00:00.000Z' });
    check('30 days and Google has not crawled it since: still settling, until the 56-day cap (2026-11-26)', s30b.settling && s30b.until === '2026-11-26', J(s30b));
    const s60 = SP.settle(D + '/x', { logs: pub, index_rows: [{ url: D + '/x', state: 'indexed', last_crawl: '2026-09-20T00:00:00.000Z' }], now: '2026-12-01T00:00:00.000Z' });
    check('control: past 56 days it is settled whatever Google did', s60.settling === false, J(s60));
    const s30c = SP.settle(D + '/x', { logs: pub, now: '2026-10-31T00:00:00.000Z' });
    check('control: no index row (Index coverage not on): the 28 days alone', s30c.settling === false && SP.settle(D + '/x', { logs: pub, now: '2026-10-20T00:00:00.000Z' }).until === '2026-10-29', J(s30c));
    // a version written and waiting; a run writing right now; the client's own improvement
    const w = SP.settle(D + '/x', { logs: [...pub, { keyword: 'y', status: 'written', existing_page_url: D + '/x', started_at: '2026-11-26T00:00:00.000Z' }], now: '2026-12-20T00:00:00.000Z' });
    // CR26 fix round (H1, owner decision): a written version holds the page until it is published or 56 days after it was written, with the date
    check('a new version of the page written and waiting to be published holds it (refresh_written) until it is published or 56 days after it was written', w.settling && w.changed_by === 'refresh_written' && w.until === '2027-01-21' && /waits to be published at https:\/\/devaicon\.com\/x/.test(w.why), J(w));
    const nr = SP.settle(D + '/x', { logs: [...pub, { keyword: 'y', status: 'not_ready', existing_page_url: D + '/x', started_at: '2026-11-26T00:00:00.000Z' }], now: '2026-12-20T00:00:00.000Z' });
    // CR26 fix round (H1, owner decision): a draft that failed its quality check never holds the page (an O1 exception: the advice is to fix it)
    check('a new version that failed its quality check does NOT hold the page (the paths keep their "fix the draft" advice)', !nr.settling && nr.changed_by !== 'refresh_written', J(nr));
    const st0 = SP.settle(D + '/x', { logs: [...pub, { keyword: 'y', status: 'started', existing_page_url: D + '/x', started_at: '2026-12-19T23:00:00.000Z' }], now: '2026-12-20T00:00:00.000Z' });
    const st1 = SP.settle(D + '/x', { logs: [...pub, { keyword: 'y', status: 'started', existing_page_url: D + '/x', started_at: '2026-12-10T00:00:00.000Z' }], now: '2026-12-20T00:00:00.000Z' });
    check('a run writing it right now holds it; a run that started 10 days ago and never finished does not', st0.settling && !st1.settling, J([st0, st1]));
    const old = SP.settle(D + '/x', { logs: [...pub, { keyword: 'y', status: 'written', existing_page_url: D + '/x', started_at: '2026-09-01T00:00:00.000Z' }], now: '2026-12-20T00:00:00.000Z' });
    check('control: a written version OLDER than the last publish waits for nothing', old.settling === false, J(old));
    const cl = SP.settle(D + '/z', { logs: [], index_rows: [{ url: D + '/z', state: 'not_indexed', improved_at: '2026-12-01T00:00:00.000Z', last_crawl: '2026-11-01T00:00:00.000Z' }], now: '2026-12-05T00:00:00.000Z' });
    check('the client\'s own improvement (Index coverage improved_at) settles the page too', cl.settling && cl.changed_by === 'improve' && cl.since === '2026-12-01', J(cl));
    const nev = SP.settle(D + '/never', { logs: logD, index_rows: [{ url: D + '/never', state: 'indexed', impressions_28d: 4 }], now: '2026-11-26T00:00:00.000Z' });
    check('control: a page nobody changed is not settling (its facts are still read)', nev.settling === false && nev.changed_by === '' && nev.facts.impressions === 4, J(nev));
    const cons = { final: (u) => (LRUkey(u) === LRUkey(D + '/old') ? D + '/kept' : u) };
    function LRUkey(u) { return String(u).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, ''); }
    const cs = SP.settle(D + '/old', { logs: [{ keyword: 'k', status: 'published', published_url: D + '/kept', published_at: '2026-11-20T00:00:00.000Z' }], now: '2026-11-26T00:00:00.000Z', consolidation: cons });
    check('after the consolidation: an address merged into the kept page settles with the kept page', cs.settling && cs.since === '2026-11-20', J(cs));
  });

  // ---- the Rank Tracker report on a production-shaped ladder (synthetic positions, no results-page features) ----
  const FX = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_fl_785.json.gz'))).toString());
  const tplPlan = FX['Tracker Plan'][0], tplPos = FX['Parse Positions'][0];
  const strip = (o) => { const x = { ...o }; for (const k of ['features_json', 'competitors_json', 'snapshot_json', 'serp_features', 'share_of_voice']) delete x[k]; return x; };
  const tracker = async ({ now, ladders, plan, logs, index, history = [], pages = [] }) => {
    reset();
    const planRows = plan.map((p, i) => ({ ...strip(tplPlan), deferred_pages: [], set_aside_pages: [], paused_ladders: [], skipped_ladders: [], ...p, body: i === 0 ? tplPlan.body : undefined }));
    const posRows = plan.map(p => ({ ...strip(tplPos), ladder_id: p.ladder_id, keyword: p.keyword, rung: p.rung, domain: p.domain, device: 'desktop', checked_at: now, position: p.pos, url: p.pos > 0 ? (p.rank_url || p.target_url) : '' }));
    const put = (n, rows) => mock(n, (rows.length ? rows : [{}]).map(j => ({ json: j })));
    put('Tracker Plan', planRows); put('Parse Positions', posRows); put('SERP Check Answers', []);
    put('Load Ladders', ladders); put('Load History', history); put('Load Content Log (Tracker)', logs); put('Load Pages (Tracker)', pages);
    put('Load Monitors (Tracker)', []); put('Load AI Brands (Tracker)', []); put('Load Query History (Tracker)', []); put('Load Ladder Settings (Tracker)', []);
    put('Load Index Pages (Tracker)', index);
    delete store['Load Page Watch (Tracker)'];
    return (await run('Tracker Report', store['Parse Positions'])).map(i => i.json);
  };
  const rowD = (o) => ({ ladder_id: LAD, domain: 'devaicon.com', head_keyword: HEAD, page_type: 'Service Page', country: 'United Arab Emirates', location_code: 2784, language_code: 'en', email: '', ...o });
  const ladD = (copyPublished) => [
    rowD({ rung: 2, page_no: 1, keyword: 'ai development companies', target_url: ADC, page_exists: true, status: 'published' }),
    rowD({ rung: 2, page_no: 2, keyword: 'ai app development companies', target_url: AADC, page_exists: true, status: 'published' }),
    rowD({ rung: 2, page_no: 3, keyword: 'ai app development', target_url: copyPublished ? COPY : D + '/services/ai-app-development', page_exists: !!copyPublished, status: copyPublished ? 'published' : 'planned' }),
    rowD({ rung: 4, page_no: 4, keyword: HEAD, target_url: MAIN, page_exists: true, status: 'published' }),
  ];
  const planD = (copyPublished) => ladD(copyPublished).map(r => ({ ...r, pos: r.rung === 4 ? 0 : 0, rank_url: '' }));
  const hist = (kw, rung, at, pos) => ({ ladder_id: LAD, domain: 'devaicon.com', keyword: kw, rung, device: 'desktop', checked_at: at, position: pos, url: '' });
  const histD = ['2026-11-06T01:14:00.000Z', '2026-11-13T01:14:00.000Z'].flatMap(at => ladD(false).map(r => hist(r.keyword, r.rung, at, 0)));

  await guard('CR26S2 Tracker Report devaicon 11-26', async () => {
    reset(); const SN = 'CR26S2 Tracker Report, devaicon.com 2026-11-26: the rung pages we published 3 weeks ago wait for Google (wait_rung, the facts, until when), nothing to run'; begin(SN); const check = mkCheck(SN);
    const out = await tracker({ now: '2026-11-26T01:13:00.000Z', ladders: ladD(true), plan: planD(true), logs: logD, index: idxD, history: histD });
    const r = out.find(x => x.ladder_id === LAD) || {}; const n = r.next_step || {};
    console.log('   next ->', J({ action: n.action, until: n.until, text: String(n.text || '').slice(0, 600) }));
    check('the next step is `wait_rung` (before CR26-S: write_rung_2 "Write or improve: ai development companies ...")', n.action === 'wait_rung', J({ action: n.action, text: n.text }));
    check('no page to run: no API body (the app made it a paid "Improve the existing page")', !r.api_body, J(r.api_body));
    check('it never says "Write or improve" and says when the next change may come (Give Google time until 3 Dec 2026)', !/Write or improve/i.test(String(n.text || '')) && /Give Google time until 3 Dec 2026/.test(String(n.text || '')), n.text);
    const w = (n.waiting || []).find(x => x.keyword === 'ai development companies') || {};
    check('the waiting page carries its address, its dates and the facts (indexed, last crawl, 287 impressions, not in the top 50, 0 links in)',
      w.url === ADC && w.until === '2026-12-03' && w.since === '2026-11-05' && w.facts && w.facts.indexed === true && w.facts.impressions === 287 && w.facts.position === 0 && w.facts.links_in === 0, J(w));
    check('the copy "-2" counts as its original: the rung\'s other pages wait too (improved 2026-11-23)', (n.waiting || []).length === 3 && (n.waiting || []).every(x => x.until), J(n.waiting));
    check('no AI tells in the step', !TELLS.test(String(n.text || '')), n.text);
  });

  await guard('CR26S3 Tracker Report devaicon 11-20', async () => {
    reset(); const SN = 'CR26S3 Tracker Report, devaicon.com 2026-11-20: the two published pages wait, only the page not written yet is asked for'; begin(SN); const check = mkCheck(SN);
    const logs = logD.filter(l => l.id !== 73);
    const out = await tracker({ now: '2026-11-20T01:14:10.000Z', ladders: ladD(false), plan: planD(false), logs, index: idxD.map(x => ({ ...x, last_crawl: '2026-11-15T00:00:00.000Z' })), history: histD });
    const r = out.find(x => x.ladder_id === LAD) || {}; const n = r.next_step || {};
    console.log('   next ->', J({ action: n.action, text: String(n.text || '').slice(0, 400), body: r.api_body && r.api_body.keyword }));
    check('the step asks for the page not written yet ("ai app development") and only that one', n.action === 'write_rung_2' && (n.pages || []).length === 1 && (n.pages || [])[0].keyword === 'ai app development', J(n.pages));
    check('the page to run is the new one, never the published "ai development companies" (before CR26-S it was)', r.api_body && r.api_body.keyword === 'ai app development' && !r.api_body.existing_page_url, J(r.api_body));
    check('the two published pages are named as waiting for Google, with their dates', /Waiting for Google, changed recently: "ai development companies" until 2026-12-03, "ai app development companies" until 2026-12-04/.test(String(n.text || '')), n.text);
  });

  // ---- techand.ai: the ERP guide refreshed by our striking run under another keyword ----
  const TL = 'lad_mvterp001', TH = 'dynamics 365 erp system', G = T + '/insights/is-microsoft-dynamics-365-an-erp-system', MS = T + '/ms-365-erp';
  const rowT = (o) => ({ ladder_id: TL, domain: 'techand.ai', head_keyword: TH, page_type: 'Guide', country: 'United Arab Emirates', location_code: 2784, language_code: 'en', email: '', ...o });
  const ladT = [
    rowT({ rung: 2, page_no: 1, keyword: 'is microsoft dynamics 365 an erp system', target_url: G, page_exists: true, status: 'published' }),
    rowT({ rung: 2, page_no: 2, keyword: 'ms 365 erp', target_url: MS, page_exists: true, status: 'published' }),
    rowT({ rung: 4, page_no: 3, keyword: TH, target_url: G, page_exists: true, status: 'published', page_type: 'Service Page' }),
  ];
  const logT = (mainAt) => [
    { domain: 'techand.ai', keyword: TH, source: 'ladder', status: 'published', existing_page_url: '', published_url: G, published_at: mainAt, started_at: mainAt, ladder_id: TL, rung: 4 },
    { domain: 'techand.ai', keyword: 'ms 365 erp', source: 'ladder', status: 'published', existing_page_url: '', published_url: MS, published_at: '2026-09-20T08:00:00.000Z', started_at: '2026-09-19T08:00:00.000Z', ladder_id: TL, rung: 2 },
    { domain: 'techand.ai', keyword: 'evergreen erp cloud dynamics 365', source: 'striking', status: 'published', existing_page_url: G, published_url: G, published_at: '2026-11-19T10:00:00.000Z', started_at: '2026-11-19T01:00:00.000Z', ladder_id: '', rung: 0 },
  ];
  const histT = ['2026-11-12T01:13:00.000Z', '2026-11-19T01:13:00.000Z'].flatMap(at => ladT.map(r => ({ ladder_id: TL, domain: 'techand.ai', keyword: r.keyword, rung: r.rung, device: 'desktop', checked_at: at, position: r.keyword === 'ms 365 erp' ? 6 : 14, url: '' })));

  await guard('CR26S4 Tracker Report techand 11-26', async () => {
    reset(); const SN = 'CR26S4 Tracker Report, techand.ai 2026-11-26: the guide our striking refresh rewrote 7 days ago waits; a page already in the top 10 is never "write or improve"; the main page window is by address'; begin(SN); const check = mkCheck(SN);
    const plan = ladT.map(r => ({ ...r, pos: r.keyword === 'ms 365 erp' ? 5 : 14, rank_url: r.keyword === 'ms 365 erp' ? MS : G }));
    const out = await tracker({ now: '2026-11-26T01:13:00.000Z', ladders: ladT, plan, logs: logT('2026-11-02T08:00:00.000Z'), index: [], history: histT });
    const r = out.find(x => x.ladder_id === TL) || {}; const n = r.next_step || {};
    console.log('   next ->', J({ action: n.action, text: String(n.text || '').slice(0, 500) }));
    check('"ms 365 erp" (#5, in the top 10) is not a page to write or improve', !/"ms 365 erp"/.test(String(n.text || '').split('Waiting')[0]) && !(n.pages || []).some(p => p.keyword === 'ms 365 erp'), J(n));
    check('the guide improved on 2026-11-19 under another keyword waits until 2026-12-17: `wait_rung`, nothing to run (before CR26-S: write_rung_2 + a paid refresh of it)',
      n.action === 'wait_rung' && !r.api_body && (n.waiting || []).some(w => w.keyword === 'is microsoft dynamics 365 an erp system' && w.until === '2026-12-17' && w.changed_by === 'improve'), J({ n, body: r.api_body }));
    // every rung in the top 10: the main page's window is its ADDRESS (CR23-L read the main keyword's own publishes only: 2026-10-02 here)
    const plan2 = ladT.map(r => ({ ...r, pos: r.rung === 4 ? 14 : r.keyword === 'ms 365 erp' ? 5 : 8, rank_url: r.keyword === 'ms 365 erp' ? MS : G }));
    const out2 = await tracker({ now: '2026-11-26T01:13:00.000Z', ladders: ladT, plan: plan2, logs: logT('2026-10-02T08:00:00.000Z'), index: [], history: histT });
    const n2 = (out2.find(x => x.ladder_id === TL) || {}).next_step || {};
    console.log('   main ->', J({ action: n2.action, text: String(n2.text || '').slice(0, 300) }));
    check('every rung in the top 10 and the main page rewritten 7 days ago (another keyword): `wait_top` until 2026-12-17, never "improve the main page" (before: improve_top)',
      n2.action === 'wait_top' && n2.until === '2026-12-17' && !/improve the main page/i.test(String(n2.text || '')) && /Google needs a few weeks to read it again/.test(String(n2.text || '')), J(n2));
    const logOld = logT('2026-10-02T08:00:00.000Z').map(l => (l.source === 'striking' ? { ...l, published_at: '2026-10-05T10:00:00.000Z' } : l));
    const out3 = await tracker({ now: '2026-11-26T01:13:00.000Z', ladders: ladT, plan: plan2, logs: logOld, index: [], history: histT });
    const n3 = (out3.find(x => x.ladder_id === TL) || {}).next_step || {};
    check('control: nothing changed on it in the last 8 weeks: "improve the main page" as before', n3.action === 'improve_top', J(n3));
  });

  await guard('CR26S5 generated workflows', async () => {
    reset(); const SN = 'CR26S5 the generated workflows: the Rank Tracker reads seo_index_pages before its report, every advising path asks SP.settle'; begin(SN); const check = mkCheck(SN);
    const WF = (f) => { const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workflows', f), 'utf8')); return Array.isArray(d) ? d[0] : d; };
    const rt = WF('SEO_Agent_Rank_Tracker.json'); const names = new Set(rt.nodes.map(n => n.name));
    const down = (w, a) => ((((w.connections || {})[a] || {}).main) || []).flat().map(t => t && t.node);
    check('the Rank Tracker loads seo_index_pages and feeds it towards the plan and report', names.has('Load Index Pages (Tracker)') && down(rt, 'Load Page Watch (Tracker)').includes('Load Index Pages (Tracker)') && down(rt, 'Load Index Pages (Tracker)').includes('Load Ladder Settings (Tracker)'), J([...names].filter(n => /Index|Watch/.test(n))));
    const code = (w, n) => ((w.nodes.find(x => x.name === n) || {}).parameters || {}).jsCode || '';
    const trk = code(rt, 'Tracker Report');
    check('Tracker Report inlines SP.settle once and asks it for the rung step and the main page', trk.split('SP.settle = (() => {').length === 2 && /settleT\(u, posOfT\(r\)\)/.test(trk) && !/28 \* 864e5/.test(trk), 'Tracker Report');
  });

  await guard('CR26S6 cadence ADOPT on its real date', async () => {
    reset(); const SN = 'CR26S6 Content Cadence, techand.ai 2026-11-16: the main page would improve our CRM guide published 4 days earlier (ADOPT); it settles, so nothing rewrites it'; begin(SN); const check = mkCheck(SN);
    const FXC = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'cr23_e1_cadence.json'), 'utf8'));
    const c = clone(FXC.cases.find(x => x.name === 'techand_crm_adopt')); const t = c.tables;
    for (const l of t.content_log || []) if (l.keyword === 'crm service provider in uae') { l.published_at = '2026-11-12T13:25:57.624Z'; l.started_at = '2026-11-12T13:25:57.624Z'; }
    const items = (arr) => (arr && arr.length ? arr : [{}]).map(j => ({ json: j }));
    mock('Manual Run', [{ json: c.trigger || {} }]);
    for (const [n, k] of [['Load Sites', 'sites'], ['Load Cadence', 'cadence'], ['Load Ladders', 'ladders'], ['Load Query History', 'query_history'], ['Load Trends', 'trends'], ['Load Content Log', 'content_log'],
      ['Load Ladder Settings', 'ladder_settings'], ['Load Main Keyword Ranks', 'ranks'], ['Load AI Targets (Cadence)', 'ai_targets'], ['Load Monitors (Cadence)', 'monitors'], ['Load Pages (Cadence)', 'pages'],
      ['Load AI Brands (Cadence)', 'ai_brands'], ['Load Skips (Cadence)', 'skips'], ['Load Cost (Cadence)', 'cost'], ['Load Cycle Jobs (Cadence)', 'cycle_jobs'], ['Load Profiles (Cadence)', 'profiles']]) mock(n, items(t[k]));
    mock('Load AI Targets Writing (Cadence)', items([])); mock('Load Index Pages (Cadence)', items([]));
    const RealDate = Date; const TT = RealDate.parse(c.now); class FD extends RealDate { constructor(...a) { if (a.length) super(...a); else super(TT); } static now() { return TT; } }
    global.Date = FD; let out; try { out = (await run('Cadence Plan', [{ json: {} }])).map(i => i.json); } finally { global.Date = RealDate; }
    const guide = c.expect.existing;
    console.log('   adopt 11-16 ->', J(out.map(j => [j.keyword || j.reason || '', j.body ? (j.body.existing_page_url || 'new') : ''])).slice(0, 400));
    check('no page run rewrites the guide published on 2026-11-12 (before CR26-S: the main page was written as an improvement of it 4 days later)', !out.some(j => j.body && j.body.existing_page_url === guide), J(out.map(j => j.body && j.body.existing_page_url)));
    const st = out.flatMap(j => ((j.facts || {}).settling || j.settling || []));
    check('when the plan reports its facts, the held page is listed as settling until 2026-12-10', !st.length || st.some(x => x.url === guide && x.until === '2026-12-10'), J(st));
  });
};
