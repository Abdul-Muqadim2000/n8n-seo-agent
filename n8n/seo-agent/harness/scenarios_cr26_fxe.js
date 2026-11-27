// CR26FXE1.. (client report 2026-11-26 fix round, REVIEW_ENGINE H1 / M1-M6 / Lows, REVIEW_APP M1; build section 210). Every check here failed
// on fix/cr26-integration (2861117c) before this round.
//   FXE1  SP.settle H1: a not_ready draft never holds a page; a written one holds it until published or 56 days after it was written, with a date;
//         a June `written` row and a September `not_ready` row do not hold in November; techand's not_ready CRM / F&O drafts hold nothing
//   FXE2  Tracker Report: techand's CRM rung whose refresh draft failed its quality check gives the "fix the draft" step, never wait_rung;
//         a rung with no position reading is "not checked" (never "not in the top 50")
//   FXE3  SP.settle M5 / L1 / L2 / L3: improved_to elsewhere is not this page's change, a copy's row is never the original's facts, the home page
//         is never held for an update sent elsewhere; the link sentence says what was read; 404 / noindex / robots facts are a fix, not a wait;
//         a "-2" with a different title is not a copy
//   FXE4  M1: one same-search decision keeps price / "near me" / contradicting readings apart; the Ladder Plan never joins two live rung pages
//   FXE5  M2: the final version (Page Finalize) of an improve run keeps the page's full address and says it replaces that page's text
//   FXE6  M3 / M4 / L4 / L11: every refresh path asks SP.settle with the same inputs (index rows read in the Site Tracker, AI Growth, KI); AI
//         Growth's decay advice and readiness advice wait for a settling page; the question's reason says the settle date
//   FXE7  M6: a Link Builder page verdict never bans the whole site; old verdicts are not read
//   FXE8  L6 / L7: regulators by their own domain (vara.com is not VARA); a magazine article title is not a provider's claim
//   FXE9  L5: a thin reading is "too few results to compare", never "could not be read"; workflow sizes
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
  const LRU = new Function(SRC('_ladder_rules.js') + '\nreturn LRU;')();
  const CMP = new Function(SRC('_competitors.js') + '\nreturn CMP;')();
  const TELLS = /[—–‘’“”…]|\.\.\./;
  const D = 'https://devaicon.com', T = 'https://www.techand.ai';
  const NOV = '2026-11-27T06:00:00.000Z';
  const WF = (f) => { const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workflows', f), 'utf8')); return Array.isArray(d) ? d[0] : d; };
  const codeOf = (w, n) => ((w.nodes.find(x => x.name === n) || {}).parameters || {}).jsCode || '';
  const down = (w, a) => ((((w.connections || {})[a] || {}).main) || []).flat().map(t => t && t.node);

  // ======================================================================================================================
  await guard('CR26FXE1 settle H1', async () => {
    reset(); const SN = 'CR26FXE1 (REVIEW_ENGINE H1 / REVIEW_APP M1) SP.settle: a draft that failed its quality check never holds a page; a written new version holds it until it is published or 56 days after it was written'; begin(SN); const check = mkCheck(SN);
    const CRM = T + '/dynamics-365-crm-uae', FO = T + '/dynamics-365-finance-and-operations-uae';
    const pubT = [{ keyword: 'dynamics 365 crm uae', status: 'published', published_url: CRM, published_at: '2026-08-01T00:00:00.000Z' },
      { keyword: 'dynamics 365 finance and operations uae', status: 'published', published_url: FO, published_at: '2026-08-01T00:00:00.000Z' }];
    // production 2026-11-26 (techand content log): two not_ready refresh drafts on these two pages
    const nrT = [{ keyword: 'dynamics crm partner in uae', status: 'not_ready', existing_page_url: CRM, started_at: '2026-11-26T01:20:00.000Z', qa_reasons: 'placeholders left' },
      { keyword: 'finance & operations implementation uae', status: 'not_ready', existing_page_url: FO.replace('https://www.', 'https://'), started_at: '2026-11-26T01:40:00.000Z', qa_reasons: 'word count 3,100 for 2,100' }];
    const a = SP.settle(CRM, { logs: [...pubT, ...nrT], now: NOV }), b = SP.settle(FO, { logs: [...pubT, ...nrT], now: NOV });
    check('techand CRM page with a not_ready refresh draft (2026-11-26): not settling (before: refresh_written, until "")', a.settling === false && a.changed_by !== 'refresh_written', J(a));
    check('techand F&O page with a not_ready refresh draft: not settling either', b.settling === false, J(b));
    const sep = SP.settle(D + '/p', { logs: [{ keyword: 'k', status: 'not_ready', existing_page_url: D + '/p', started_at: '2026-09-01T00:00:00.000Z' }], now: NOV });
    check('a September not_ready row does not hold the page in November (before: held, 87 days and counting, no date)', sep.settling === false, J(sep));
    const jun = SP.settle(D + '/q', { logs: [{ keyword: 'k', status: 'written', existing_page_url: D + '/q', started_at: '2026-06-01T00:00:00.000Z' }], now: NOV });
    check('a June written row does not hold the page in November (56 days after it was written are long past)', jun.settling === false, J(jun));
    const w = SP.settle(D + '/q', { logs: [{ keyword: 'q search', status: 'written', existing_page_url: D + '/q', started_at: '2026-11-20T00:00:00.000Z' }], now: NOV });
    check('a version written on 2026-11-20 holds the page until 2027-01-15 (56 days), with that date (never empty) and the page it waits for',
      w.settling && w.changed_by === 'refresh_written' && w.until === '2027-01-15' && /was written on 20 Nov 2026 and waits to be published at https:\/\/devaicon\.com\/q/.test(w.why) && /at most until 15 Jan 2027/.test(w.why) && !TELLS.test(w.why), J(w));
    check('it names the waiting version (keyword, status, day, page) for every caller', w.waiting && w.waiting.keyword === 'q search' && w.waiting.status === 'written' && w.waiting.started_at === '2026-11-20' && w.waiting.url === D + '/q', J(w.waiting));
    const pubd = SP.settle(D + '/q', { logs: [{ keyword: 'q search', status: 'written', existing_page_url: D + '/q', started_at: '2026-11-20T00:00:00.000Z' }, { keyword: 'q', status: 'published', published_url: D + '/q', published_at: '2026-11-25T00:00:00.000Z' }], now: NOV });
    check('control: once a newer version is published the page settles from that publish (28 days), not on the old written row', pubd.settling && pubd.changed_by === 'publish' && pubd.since === '2026-11-25', J(pubd));
    const wr = SP.settle(D + '/q', { logs: [{ keyword: 'k', status: 'writing', existing_page_url: D + '/q', started_at: '2026-11-27T01:00:00.000Z' }], now: NOV });
    check('a run writing it right now holds it, with a date (the 12 hours a run takes)', wr.settling && wr.until === '2026-11-27' && /being written now/.test(wr.why), J(wr));
    // the Content Cadence's reason reads the waiting version from the rule (no scan of its own that would pick a not_ready row)
    const cp = codeOf(WF('SEO_Agent_Content_Cadence.json'), 'Cadence Plan');
    check('the Content Cadence names the waiting version from SP.settle (st.waiting), not from its own scan', /const w = st\.changed_by === 'refresh_written' \? st\.waiting : null/.test(cp) && !/const waitingVersion = /.test(cp), 'Cadence Plan');
    const ct = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'server', 'src', 'services', 'cadence.ts'), 'utf8');
    check('and its app mirror cadence.ts does the same', /st\.changed_by === 'refresh_written' \? st\.waiting : null/.test(ct) && !/const waitingVersion = /.test(ct), 'cadence.ts');
  });

  // ---- the Rank Tracker on a techand-shaped CRM ladder (positions synthetic) ----
  const FX = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_fl_785.json.gz'))).toString());
  const tplPlan = FX['Tracker Plan'][0], tplPos = FX['Parse Positions'][0];
  const strip = (o) => { const x = { ...o }; for (const k of ['features_json', 'competitors_json', 'snapshot_json', 'serp_features', 'share_of_voice']) delete x[k]; return x; };
  const tracker = async ({ now, ladders, plan, logs, index, history = [] }) => {
    reset();
    const planRows = plan.map((p, i) => ({ ...strip(tplPlan), deferred: false, deferred_pages: [], set_aside_pages: [], paused_ladders: [], skipped_ladders: [], ...p, body: i === 0 ? tplPlan.body : undefined }));
    const posRows = plan.map(p => ({ ...strip(tplPos), ladder_id: p.ladder_id, keyword: p.keyword, rung: p.rung, domain: p.domain, device: 'desktop', checked_at: now, position: p.pos, url: p.pos > 0 ? (p.rank_url || p.target_url) : '' }));
    const put = (n, rows) => mock(n, (rows.length ? rows : [{}]).map(j => ({ json: j })));
    put('Tracker Plan', planRows); put('Parse Positions', posRows); put('SERP Check Answers', []);
    put('Load Ladders', ladders); put('Load History', history); put('Load Content Log (Tracker)', logs); put('Load Pages (Tracker)', []);
    put('Load Monitors (Tracker)', []); put('Load AI Brands (Tracker)', []); put('Load Query History (Tracker)', []); put('Load Ladder Settings (Tracker)', []);
    put('Load Index Pages (Tracker)', index);
    delete store['Load Page Watch (Tracker)'];
    return (await run('Tracker Report', store['Parse Positions'])).map(i => i.json);
  };

  await guard('CR26FXE2 tracker not_ready', async () => {
    reset(); const SN = 'CR26FXE2 (H1) Tracker Report, techand.ai CRM ladder: the rung page whose refresh draft failed its quality check gets the "fix the draft" step, never wait_rung; a rung with no reading is "not checked"'; begin(SN); const check = mkCheck(SN);
    const TL = 'lad_mvtcrm001', TH = 'dynamics 365 crm uae', CRM = T + '/dynamics-365-crm-uae', MAIN = T + '/crm-service-provider-uae';
    const rowT = (o) => ({ ladder_id: TL, domain: 'techand.ai', head_keyword: TH, page_type: 'Service Page', country: 'United Arab Emirates', location_code: 2784, language_code: 'en', email: '', ...o });
    const lad = [rowT({ rung: 2, page_no: 1, keyword: 'dynamics crm partner in uae', target_url: CRM, page_exists: true, status: 'not_ready', improves_url: CRM }),
      rowT({ rung: 4, page_no: 2, keyword: TH, target_url: MAIN, page_exists: true, status: 'published' })];
    const logs = [{ domain: 'techand.ai', keyword: TH, source: 'ladder', status: 'published', existing_page_url: '', published_url: MAIN, published_at: '2026-08-10T08:00:00.000Z', started_at: '2026-08-10T08:00:00.000Z', ladder_id: TL, rung: 4 },
      { domain: 'techand.ai', keyword: 'dynamics 365 crm', source: 'manual', status: 'published', existing_page_url: '', published_url: CRM, published_at: '2026-07-01T08:00:00.000Z', started_at: '2026-07-01T08:00:00.000Z' },
      { domain: 'techand.ai', keyword: 'dynamics crm partner in uae', source: 'ladder', status: 'not_ready', existing_page_url: CRM, published_url: '', started_at: '2026-11-26T01:20:00.000Z', ladder_id: TL, rung: 2, qa_reasons: 'placeholders left; word count 3,100 for 2,100' }];
    const plan = lad.map(r => ({ ...r, pos: r.rung === 4 ? 18 : 22, rank_url: r.target_url }));
    const out = await tracker({ now: NOV, ladders: lad, plan, logs, index: [] });
    const r = out.find(x => x.ladder_id === TL) || {}; const n = r.next_step || {};
    console.log('   next ->', J({ action: n.action, text: String(n.text || '').slice(0, 500) }));
    check('the step is not wait_rung (before CR26 fix round: "A new version of this page is already written ... waits to be published or finished", no date)', n.action !== 'wait_rung' && !/waits to be published or finished/.test(String(n.text || '')), J({ action: n.action, text: n.text }));
    check('the rung step names the failed draft and the fix (R111 / SM.pageStep)', n.action === 'write_rung_2' && /did not pass the quality check/.test(String(n.text || '')) && /placeholders left/.test(String(n.text || '')), n.text);
    // L10: no reading for the rung pages (null) on devaicon's 11-26 ladder: "not checked", never "not in the top 50"
    const LAD = 'lad_mw28vc20jc4w', HEAD = 'agentic ai development in uae', ADC = D + '/services/ai-development-companies';
    const rowD = (o) => ({ ladder_id: LAD, domain: 'devaicon.com', head_keyword: HEAD, page_type: 'Service Page', country: 'United Arab Emirates', location_code: 2784, language_code: 'en', email: '', ...o });
    const ladD = [rowD({ rung: 2, page_no: 1, keyword: 'ai development companies', target_url: ADC, page_exists: true, status: 'published' }), rowD({ rung: 4, page_no: 2, keyword: HEAD, target_url: D + '/services/agentic-ai-development-in-uae', page_exists: true, status: 'published' })];
    const logD = [{ domain: 'devaicon.com', keyword: 'ai development companies', source: 'ladder', status: 'published', published_url: ADC, published_at: '2026-11-05T09:38:51.409Z', ladder_id: LAD, rung: 2 },
      { domain: 'devaicon.com', keyword: HEAD, source: 'ladder', status: 'published', published_url: D + '/services/agentic-ai-development-in-uae', published_at: '2026-10-08T09:00:00.000Z', ladder_id: LAD, rung: 4 }];
    const outD = await tracker({ now: '2026-11-26T01:13:00.000Z', ladders: ladD, plan: ladD.map(x => ({ ...x, pos: null })), logs: logD, index: [] });
    const nD = (outD.find(x => x.ladder_id === LAD) || {}).next_step || {};
    const wD = (nD.waiting || []).find(x => x.keyword === 'ai development companies') || {};
    check('a rung page with no position reading: its position fact is null and the step never says "not in the top 50" (before: Number(null) = 0)', wD.facts && wD.facts.position === null && !/not in the top 50/.test(String(nD.text || '')), J({ w: wD, text: nD.text }));
  });

  // ======================================================================================================================
  await guard('CR26FXE3 settle facts', async () => {
    reset(); const SN = 'CR26FXE3 (M5 / L1 / L2 / L3) SP.settle states facts about THIS page: improved_to, its own index row, the home page, what links were read, a fix is no wait, titles decide a copy'; begin(SN); const check = mkCheck(SN);
    const AADC = D + '/services/ai-app-development-companies', COPY = AADC + '-2';
    // M5 (a): prod: improved_at 2026-11-23, improved_to = its "-2" (the client published the improvement at the copy)
    const toCopy = SP.settle(AADC, { logs: [], index_rows: [{ url: AADC, state: 'indexed', improved_at: '2026-11-23T08:42:54.087Z', improved_to: COPY, last_crawl: '2026-11-21T00:00:00.000Z' }], now: NOV });
    check('an improvement published at the page\'s "-2" copy still settles it (O1: a copy counts as its original) and is said as such, never "this page was improved"',
      toCopy.settling && toCopy.since === '2026-11-23' && /^A new version of this page went live at \/services\/ai-app-development-companies-2 on 23 Nov 2026/.test(toCopy.why) && !/This page was improved/.test(toCopy.why), J(toCopy));
    const toOther = SP.settle(AADC, { logs: [], index_rows: [{ url: AADC, state: 'indexed', improved_at: '2026-11-23T08:42:54.087Z', improved_to: D + '/services/custom-ai-apps', last_crawl: '2026-11-21T00:00:00.000Z' }], now: NOV });
    check('an improvement published at ANOTHER address (not a copy) is not this page\'s change: not settling (before: "improved on 23 Nov", 28-56 days)', toOther.settling === false && toOther.changed_by === '', J(toOther));
    const home = SP.settle(D + '/', { logs: [], index_rows: [{ url: D + '/', state: 'indexed', improved_at: '2026-11-20T00:00:00.000Z', improved_to: D + '/home-2', last_crawl: '2026-11-10T00:00:00.000Z' }], now: NOV });
    check('the home page is never held for a home page update sent elsewhere', home.settling === false, J(home));
    // M5 (b): the page has no row of its own, its "-2" has one: the copy's facts are not lent to the original
    const borrow = SP.settle(AADC, { logs: [{ keyword: 'ai app development companies', status: 'published', published_url: AADC, published_at: '2026-11-06T09:22:28.110Z' }],
      index_rows: [{ url: COPY, state: 'not_indexed', last_crawl: '2026-10-01T00:00:00.000Z', impressions_28d: 0, linked_n: 0, linked_by: '' }], now: '2026-12-10T00:00:00.000Z' });
    check('no index row of its own: no Google facts from the copy\'s row and the 28 days alone (not held to the 56-day cap by the copy\'s crawl)',
      borrow.facts.indexed === null && borrow.facts.last_crawl === '' && borrow.settling === false && !/Google has not put it in search/.test(borrow.why), J(borrow));
    // L1: what was read for links
    const lk = SP.settle(D + '/services/ai-development-companies', { logs: [{ keyword: 'x', status: 'published', published_url: D + '/services/ai-development-companies', published_at: '2026-11-05T00:00:00.000Z' }],
      index_rows: [{ url: D + '/services/ai-development-companies', state: 'indexed', linked_n: 0, linked_by: '', last_crawl: '2026-11-19T00:00:00.000Z' }], now: NOV });
    check('the link sentence says what Index coverage read (the home page and the parent), never "no other page of your website links to it"',
      /Neither your home page nor \/services links to it yet/.test(lk.why) && !/No other page of your website/.test(lk.why), lk.why);
    const lkTop = SP.settle(D + '/pricing', { logs: [{ keyword: 'x', status: 'published', published_url: D + '/pricing', published_at: '2026-11-05T00:00:00.000Z' }], index_rows: [{ url: D + '/pricing', state: 'indexed', linked_n: 0, linked_by: '' }], now: NOV });
    check('a top-level page: "Your home page does not link to it yet"', /Your home page does not link to it yet/.test(lkTop.why), lkTop.why);
    // L2: a page Google cannot use needs a fix, never a wait (only a read made after the change counts)
    const pub = [{ keyword: 'x', status: 'published', published_url: D + '/x', published_at: '2026-11-10T00:00:00.000Z' }];
    const g404 = SP.settle(D + '/x', { logs: pub, index_rows: [{ url: D + '/x', state: 'not_indexed', http_status: 404, fetch_at: '2026-11-20T00:00:00.000Z' }], now: NOV });
    const gNo = SP.settle(D + '/x', { logs: pub, index_rows: [{ url: D + '/x', state: 'excluded', http_status: 200, noindex: 'meta', fetch_at: '2026-11-20T00:00:00.000Z' }], now: NOV });
    const gRb = SP.settle(D + '/x', { logs: pub, index_rows: [{ url: D + '/x', state: 'excluded', http_status: 200, robots_ok: 'no', fetch_at: '2026-11-20T00:00:00.000Z' }], now: NOV });
    check('404 / noindex / robots.txt after the change: not settling, needs_fix says which, the why says to fix it (before: "give Google time")',
      !g404.settling && g404.needs_fix === 'broken' && /answered 404/.test(g404.why) && !gNo.settling && gNo.needs_fix === 'noindex' && !gRb.settling && gRb.needs_fix === 'blocked' && ![g404, gNo, gRb].some(x => /Give Google time/.test(x.why) || TELLS.test(x.why)), J([g404, gNo, gRb]));
    const gOld = SP.settle(D + '/x', { logs: pub, index_rows: [{ url: D + '/x', state: 'unknown', http_status: 404, fetch_at: '2026-11-01T00:00:00.000Z' }], now: NOV });
    check('control: a 404 read BEFORE we published it (the address did not exist yet) is no fix: the page settles', gOld.settling && gOld.needs_fix === '', J(gOld));
    // L3: titles decide a copy
    const P1 = D + '/e-invoicing/phase', P2 = D + '/e-invoicing/phase-2';
    const idxT = [{ url: P1, title: 'Peppol Onboarding Checklist for UAE Suppliers | Devaicon', state: 'indexed' }, { url: P2, title: 'E-invoicing Penalties Explained | Devaicon', state: 'indexed' }];
    const ph = SP.settle(P1, { logs: [{ keyword: 'e invoicing penalties', status: 'published', published_url: P2, published_at: '2026-11-20T00:00:00.000Z' }], index_rows: idxT, now: NOV });
    check('/e-invoicing/phase-2 titled differently is not a copy of /e-invoicing/phase: publishing it does not settle /e-invoicing/phase (before: settled)', ph.settling === false, J(ph));
    const ph2 = SP.settle(P1, { logs: [{ keyword: 'peppol onboarding', status: 'published', published_url: P2, published_at: '2026-11-20T00:00:00.000Z' }], index_rows: [idxT[0], { ...idxT[1], title: 'Peppol Onboarding Checklist for UAE Suppliers | Devaicon' }], now: NOV });
    check('control: the same title at "-2" is a copy and settles its original', ph2.settling === true, J(ph2));
  });

  // ======================================================================================================================
  await guard('CR26FXE4 one search M1', async () => {
    reset(); const SN = 'CR26FXE4 (M1) one same-search decision: price / "near me" words and contradicting readings keep two searches apart; the Ladder Plan never joins two live rung pages'; begin(SN); const check = mkCheck(SN);
    const top = (l) => l.map(u => 'https://' + u);
    const price = LRU.searchSame('erp software price uae', 'erp software uae', { market: 'AE', near: true });
    check('"erp software price uae" is not "erp software uae" on words (a price changes the intent; before: same by words)', !price.same, J(price));
    const agree = LRU.searchSame('erp software price uae', 'erp software uae', { market: 'AE', near: true, urls_of: { 'erp software price uae': top(['a.com/1', 'b.com/1', 'c.com/1', 'd.com', 'e.com', 'f.com', 'g.com']), 'erp software uae': top(['a.com/1', 'b.com/1', 'c.com/1', 'x.com', 'y.com', 'z.com', 'w.com']) } });
    check('...unless the stored results pages agree (3 of the top 7): then they are one search', agree.same && agree.by === 'results', J(agree));
    const nearMe = LRU.searchSame('odoo partner near me', 'odoo partner', { near: true });
    check('"near me" keeps a search apart (both words are stop words of the near rule; before: same by words)', !nearMe.same, J(nearMe));
    const two = LRU.searchSame('ai app development', 'ai app development companies', { near: true, urls_of: { 'ai app development': top(['dronahq.com/b', 'anything.com', 'softgen.ai', 'devv.ai', 'bubble.io', 'glide.com', 'adalo.com']), 'ai app development companies': top(['dronahq.com/b', 'anything.com', 'designrush.com/z', 'a1.com', 'b1.com', 'c1.com', 'd1.com']) } });
    check('two readings of 5+ results that share only 2 of their top 7 contradict the words: two searches (before: 2 shared = same by words)', !two.same && two.differ === true, J(two));
    const thin = LRU.searchSame('ai app development', 'ai app development companies', { near: true, urls_of: { 'ai app development': top(['dronahq.com/b', 'anything.com']), 'ai app development companies': top(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com']) } });
    check('control: a thin reading contradicts nothing: the near form is still one search (O2)', thin.same && thin.by === 'words', J(thin));
    const lp = SRC('Ladder_Plan.js');
    check('Ladder Plan: the in-plan join never moves a live rung page onto another live page (bothLiveLP)', /const bothLiveLP = \(o, p\) => liveLP\(o\) && liveLP\(p\) && LRU\.urlKey\(o\.target_url\) !== LRU\.urlKey\(p\.target_url\)/.test(lp) && /!bothLiveLP\(o, p\) && samePlanLP\(o\.keyword, p\.keyword\)\.same/.test(lp), 'Ladder_Plan.js');
    // the join itself, replayed: "ai development companies" and "ai app development companies" both live at their own addresses (devaicon, 287 / 71 impressions)
    const S = (u) => D + u;
    const pages = [{ keyword: 'ai development companies', target_url: S('/services/ai-development-companies'), exists: true }, { keyword: 'ai app development companies', target_url: S('/services/ai-app-development-companies'), exists: true }];
    const joinOf = (ps) => { const top0 = { keyword: 'agentic ai development in uae', target_url: S('/services/agentic-ai-development-in-uae'), exists: true }; const rungPages = clone(ps);
      const samePlanLP = (a, b) => LRU.searchSame(a, b, { market: 'AE', near: true });
      const fn = new Function('top', 'rungPages', 'LRU', 'samePlanLP', (lp.match(/(?:const liveLP = [\s\S]*?\n)?\{ const seenJ = \[top\];[\s\S]*?rank\(a\) - rank\(b\)\); \} \}/) || [''])[0] + '\nreturn rungPages;');
      return fn(top0, rungPages, LRU, samePlanLP); };
    // CR26 final round (REVIEW_VERIFY N5): the join block now ends with the live-first order (the replay takes the whole block)
    const joined = joinOf(pages);
    check('replay: the two live pages keep their own addresses (before: "ai app development companies" moved onto /services/ai-development-companies)', joined[1] && joined[1].target_url === S('/services/ai-app-development-companies'), J(joined));
    const one = joinOf([pages[1], { keyword: 'ai app development', target_url: S('/services/ai-app-development'), exists: false }]);
    check('control: a planned new page of the near form still joins the live page of its search (O2)', one[1] && one[1].target_url === S('/services/ai-app-development-companies'), J(one));
  });

  // ======================================================================================================================
  await guard('CR26FXE5 finalize update', async () => {
    reset(); const SN = 'CR26FXE5 (M2, C2) Page Finalize: the final version of an improve run keeps /services/ai-app-development-companies (never the slug alone) and says it replaces that page\'s text'; begin(SN); const check = mkCheck(SN);
    const R = require('./replay')(H);
    const F36 = R.load('replay_3336.json.gz');
    const BODY0 = F36.nodes['Finalize Webhook']['0'].items[0].json.body;
    const AADC = D + '/services/ai-app-development-companies';
    const update = { url: AADC, path: '/services/ai-app-development-companies', slug: 'ai-app-development-companies', previous_title: 'AI App Development Companies in the UAE | Devaicon', previous_h1: 'AI App Development Companies in the UAE', owner_search: 'ai app development companies' };
    const gating = { qa_blocking: [], duplicate_targets: [], verdict: null, score: null, score_withheld: false, page_type: 'Service Page', verdict_acknowledged: false, copied_passages: [], content_request_id: 'cad_20261120_devaicon-com_1', length_points: null, update };
    const body = { ...clone(BODY0), domain: 'devaicon.com', answers: [], grade_only: false, page_run: gating };
    delete body.grade_live; delete body.live_read;
    delete store['Finalize Editor'];
    const lp = await run('Live Read Plan', [{ json: { body, headers: {} } }], { code: 'Finalize__Live_Read_Plan' }); mock('Live Read Plan', lp);
    const dp = await run('Duplicate Status Plan', lp, { code: 'Finalize__Duplicate_Status_Plan' });
    const pb = await run('Parse Brief', dp, { code: 'Finalize__Parse_Brief' });
    check('Parse Brief carries the update target from page_run.update (before: existing_page null, nothing about the page)', pb[0].json.ok && pb[0].json.update_target && pb[0].json.update_target.url === AADC && pb[0].json.update_target.path === '/services/ai-app-development-companies', J(pb[0].json.update_target || pb[0].json.errors));
    if (!pb[0].json.ok) return;
    mock('Parse Brief', pb); mock('Finalize Plan', pb);
    const ap = await run('Finalize Apply', pb, { code: 'Finalize__Finalize_Apply' });
    const mg = await run('Finalize Merge', ap, { code: 'Finalize__Finalize_Merge' });
    const qa = await run('Content QA', mg, { code: 'Finalize__Content_QA' });
    const oc = await run('Originality Check', qa, { code: 'Finalize__Originality_Check' });
    const vd = await run('Finalize Verdict', oc, { code: 'Finalize__Finalize_Verdict' });
    const M = vd[0].json.body.meta || {};
    check('the final version\'s meta: the full address, the path and the update (Accept all cannot make it a new page)', M.target_url === AADC && M.path === '/services/ai-app-development-companies' && M.slug === 'ai-app-development-companies' && M.update && M.update.owner_search === 'ai app development companies'
      && /^This is a new version of https:\/\/devaicon\.com\/services\/ai-app-development-companies\. Replace that page's text; do not create a new page\.$/.test(M.update_line) && vd[0].json.body.update && vd[0].json.body.update.url === AADC, J(M));
    mock('Finalize Verdict', vd);
    const doc = (await run('Final Version Document', vd, { code: 'Finalize__Final_Version_Document' }))[0].json;
    const html = String(doc.final_doc_html || '');
    check('the final document says where to publish it (the full address) and that it replaces that page\'s text; never "Planned address /ai-app-development-companies"',
      /Publish it at<\/dt><dd>https:\/\/devaicon\.com\/services\/ai-app-development-companies \(an update of the page there now\)/.test(html) && /Replace that page&#39;s text; do not create a new page|Replace that page's text; do not create a new page/.test(html) && !/Planned address/.test(html), html.slice(0, 1200));
    // the app hands the page run's update to the finalize (app/shared/src/page-review.ts pageRunOf)
    const pr = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'shared', 'src', 'page-review.ts'), 'utf8');
    check('the app forwards the improve run\'s update in page_run (pageRunOf: page_run.update, else the callback\'s update / meta.update)', /const upd = \[pr\.update, p\.update, meta\.update\]/.test(pr) && /if \(upd\) grading\.update = upd;/.test(pr), 'page-review.ts');
  });

  // ======================================================================================================================
  await guard('CR26FXE6 same inputs', async () => {
    reset(); const SN = 'CR26FXE6 (M3 / M4 / L4 / L11) every path that advises or starts a refresh asks SP.settle with the same inputs; AI Growth waits for a settling page and says the date'; begin(SN); const check = mkCheck(SN);
    const st = WF('SEO_Agent_Site_Tracker.json'), gro = WF('SEO_Agent_AI_Growth.json'), ki = WF('SEO_Agent_Keyword_Intelligence.json');
    check('the Site Tracker reads seo_index_pages once on its load chain (Load Index Pages (Site) -> Load Cycles)', down(st, 'Load Watch Cache (Site)').includes('Load Index Pages (Site)') && down(st, 'Load Index Pages (Site)').includes('Load Cycles'), J(down(st, 'Load Watch Cache (Site)')));
    const sm = codeOf(st, 'Site Metrics');
    check('Site Metrics asks SP.settle with logs, ladders and index rows (before: logs only)', /SP\.settle\(u, \{ logs: logsSettle, ladders: ladSettle, index_rows: idxSettle,/.test(sm) && /\$\('Load Index Pages \(Site\)'\)/.test(sm), 'Site Metrics');
    check('AI Growth reads seo_index_pages before Growth Plan', down(gro, 'Load Cache (Growth)').includes('Load Index Pages (Growth)') && down(gro, 'Load Index Pages (Growth)').includes('Growth Plan'), J(down(gro, 'Load Cache (Growth)')));
    const gp = codeOf(gro, 'Growth Plan'), ar = codeOf(gro, 'AI Rank Plan'), gm = codeOf(gro, 'Growth Metrics');
    check('Growth Plan and AI Rank Plan pass the same inputs (logs, ladders, index rows)', /SP\.settle\(u, \{ logs: slog, ladders: lrowsAll, index_rows: idxSiteG, now: iso \}\)/.test(gp) && /SP\.settle\(u, \{ logs: logSite, ladders: lrows, index_rows: idxSiteA, now: nowMs \}\)/.test(ar), 'Growth / AIR');
    check('a key page that settles carries it (kp.settle) and Growth Metrics gives no "Refresh" or "Improve" for it', /kp\.settle = \{ until: st\.until/.test(gp) && /filter\(k => k\.decay && !k\.settle\)/.test(gm) && /!\(keyInfo\.get\(keyOf\(r\.url\)\) \|\| \{\}\)\.settle/.test(gm) && !/ — AI has stopped citing it/.test(gm), 'Growth Metrics');
    check('a settling refresh target says the settle date (reason code settling), not "fresh_page"', /code: 'settling', args: \{ page_url: page\.url, date: settleG\.until/.test(gp), 'Growth Plan');
    const AQ = new Function(SRC('_ai_question.js') + '\nreturn AQ;')();
    const why = AQ.reason('settling', { page_url: D + '/services/ai-development-companies', date: '2026-12-03' });
    check('...in plain words with the date', AQ.CODES.includes('settling') && /^Your page \/services\/ai-development-companies answers it and changed recently, so Google gets time to read it until 2026-12-03 before it is improved again\.$/.test(why) && !TELLS.test(why), why);
    const at = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app', 'shared', 'src', 'ai-target-status.ts'), 'utf8');
    check('the app reads the new code (ai-target-status.ts lists it and words it)', /'kept_by_you', 'too_few', 'suggested', 'shared_search', 'settling',/.test(at) && /if \(code === 'settling'\)/.test(at), 'ai-target-status.ts');
    const names = new Set(ki.nodes.map(n => n.name)); const rr = codeOf(ki, 'Research Result');
    check('Keyword research reads this site\'s seo_index_pages and Research Result holds refreshes of settling pages (heads out of the plan, refresh gaps waiting)',
      names.has('Load Index Pages (KI)') && rr.split('SP.settle = (() => {').length === 2 && /settleK\(pa\.page_url\)/.test(rr) && /!h\._settling/.test(rr) && /x\.action === 'refresh' && x\.action_target && settleK\(x\.action_target\)\.settling/.test(rr), 'Research Result');
    const kiLoad = ki.nodes.find(n => n.name === 'Load Index Pages (KI)') || {};
    check('...one read, filtered to the run\'s site, continue on error', J(kiLoad.parameters || {}).includes('site_id') && kiLoad.onError === 'continueRegularOutput' && kiLoad.executeOnce === true, J({ p: kiLoad.parameters, e: kiLoad.onError }));
  });

  // ======================================================================================================================
  await guard('CR26FXE7 link builder verdicts', async () => {
    reset(); const SN = 'CR26FXE7 (M6) a Link Builder verdict about one page never bans the whole site; verdicts older than 180 days are judged again'; begin(SN); const check = mkCheck(SN);
    check('CMP.lbVerdicts exists (the one reader)', typeof CMP.lbVerdicts === 'function' && CMP.LB_VERDICT_DAYS === 180, 'missing');
    if (typeof CMP.lbVerdicts !== 'function') return;
    const rows = [{ status: 'not_fit', reason_code: 'page_gone', prospect_domain: 'gulfnews.com', page_url: 'https://gulfnews.com/business/ai-2026-old', checked_at: '2026-11-01T00:00:00.000Z' },
      { status: 'not_fit', reason_code: 'competitor', prospect_domain: 'rixdigi.com', page_url: 'https://rixdigi.com/', checked_at: '2026-11-10T00:00:00.000Z' },
      { status: 'not_fit', reason_code: 'sells_links', prospect_domain: 'oldspam.example', page_url: 'https://oldspam.example/x', checked_at: '2026-04-01T00:00:00.000Z' }];
    const ref = CMP.lbVerdicts(rows, NOV);
    check('a page verdict is keyed by its page only; a site verdict by the site; an April verdict is not read', !ref['gulfnews.com'] && ref['url:gulfnews.com/business/ai-2026-old'] === 'page_gone' && ref['rixdigi.com'] === 'competitor' && !ref['oldspam.example'], J(ref));
    const ctx = { own_domain: 'devaicon.com', services: ['AI development'], topics: ['ai development'] };
    const other = CMP.pitchTarget({ host: 'gulfnews.com', url: 'https://gulfnews.com/business/uae-ai-adoption-2026', title: 'UAE AI adoption in 2026', ctx, refused: ref });
    const same = CMP.pitchTarget({ host: 'gulfnews.com', url: 'https://gulfnews.com/business/ai-2026-old', title: 'x', ctx, refused: ref });
    check('another article of the same news site is still a place to comment (before: page_gone banned gulfnews.com for ever)', other.code !== 'page_gone' && other.ok === true, J(other));
    check('the gone page itself stays refused', same.code === 'page_gone' && same.ok === false, J(same));
    const am = codeOf(WF('SEO_Agent_AI_Visibility.json'), 'AI Metrics');
    check('AI Metrics reads the verdicts through CMP.lbVerdicts (before: every not_fit row keyed by host and registrable domain)', /const lbRefused = CMP\.lbVerdicts\(/.test(am), 'AI Metrics');
  });

  // ======================================================================================================================
  await guard('CR26FXE8 regulators and articles', async () => {
    reset(); const SN = 'CR26FXE8 (L6 / L7) regulators by their own domain; a magazine article title is no provider\'s claim'; begin(SN); const check = mkCheck(SN);
    const fg = new Function(SRC('_fit_gate.js') + '\nreturn { fitGovHost, FIT_REGULATORS };')();
    check('vara.com and dataprotection.com are not regulators (before: "vara" / "dataprotection" with any ending)', !CMP.regulator('vara.com') && !CMP.regulator('dataprotection.com') && !fg.fitGovHost('vara.com') && !fg.fitGovHost('www.dataprotection.com'), J([CMP.regulator('vara.com'), fg.fitGovHost('vara.com')]));
    check('vara.ae, rulebook.centralbank.ae, ico.org.uk, dataprotection.ie still are, in both lists', CMP.regulator('vara.ae') && CMP.regulator('rulebook.centralbank.ae') && CMP.regulator('ico.org.uk') && CMP.regulator('www.dataprotection.ie') && fg.fitGovHost('vara.ae') && J(fg.FIT_REGULATORS) === J(CMP.REGULATORS), J(CMP.REGULATORS));
    const RV = new Function(SRC('_competitors.js') + '\n' + SRC('_link_kit.js') + '\n' + SRC('_rivals.js').replace('/*__COMPETITORS__*/', '') + '\n' + SRC('_outreach_kit.js').replace('/*__RIVALS__*/', '') + '\nreturn RV;')();
    const o = { topics: ['ai development', 'ai automation'], services: ['AI development', 'AI automation'] };
    const art = RV.providerOf({ ...o, domain: 'mena-tech-review.com', title: 'AI Development Services: what UAE firms need to know', url: 'https://mena-tech-review.com/2026/11/what-uae-firms-need-to-know' });
    const art2 = RV.providerOf({ ...o, domain: 'mena-tech-review.com', title: 'AI Development Company: 7 questions to ask before you hire', url: 'https://mena-tech-review.com/2026/11/hire' });
    check('magazine article titles are not providers (before: "a competing provider")', art === '' && art2 === '', J([art, art2]));
    const prov = RV.providerOf({ ...o, domain: 'rixdigi.com', title: 'AI Development Company in Dubai | RixDigi', url: 'https://rixdigi.com/' });
    const prov2 = RV.providerOf({ ...o, domain: 'tomsher.com', title: 'Best AI Development Company in Abu Dhabi - Tomsher Technologies', url: 'https://tomsher.com/ai' });
    check('control: a provider\'s own title still is one (RixDigi, Tomsher)', !!prov && !!prov2, J([prov, prov2]));
  });

  // ======================================================================================================================
  await guard('CR26FXE9 thin wording and sizes', async () => {
    reset(); const SN = 'CR26FXE9 (L5 / L13) a thin reading is "too few results to compare"; the workflows stay under n8n\'s 16 MiB'; begin(SN); const check = mkCheck(SN);
    const main = WF('SEO_Agent_v4.json'); const lp = codeOf(main, 'Ladder Plan'), lc = codeOf(main, 'Ladder Clusters');
    check('Ladder Plan words a thin reading apart from an unread one', /too few results to compare with the others/.test(lp) && /const thinRead = new Set/.test(lp) && /serp_checks_thin/.test(lp), 'Ladder Plan');
    check('Ladder Clusters\' reason says it was read with too few results, and its note has no ellipsis', /was read but had only ' \+ x\.n \+ ' ordinary result\(s\): too few results to compare/.test(lc) && !/' …'/.test(lc), 'Ladder Clusters');
    const size = (f) => fs.statSync(path.join(__dirname, '..', 'workflows', f)).size;
    const sz = { main: size('SEO_Agent_v4.json'), ki: size('SEO_Agent_Keyword_Intelligence.json'), growth: size('SEO_Agent_AI_Growth.json'), site: size('SEO_Agent_Site_Tracker.json') };
    console.log('   sizes ->', J(sz));
    check('the main workflow and Keyword Intelligence stay under 15.5 MB (n8n refuses 16 MiB)', sz.main < 15.5e6 && sz.ki < 15.5e6, J(sz));
  });
};
