// CR23L1-CR23L3 (client report 2026-11-23, techand.ai "the CRM ladder is stuck"; package CR23-L, build section 204). Production shape (public
// addresses only, no personal data): ladder lad_mw0goinsniv1 "crm service provider" (UAE), rows 46-50 of seo_ladders on 2026-11-23:
//   46 rung 2 "crm for customers"                       published  /insights/crm-for-customers
//   47 rung 2 "what is a crm company"                   stopped    (AVOID 22)
//   48 rung 2 "best crm software for customer service"  set_aside  (our 11-10 repair: "it is re-planned from keyword research", no code did)
//   49 rung 2 "crm service module"                      set_aside  (same)
//   50 rung 4 "crm service provider"                    published  /crm-service-provider-uae (published 2026-11-18)
// Nothing was left to write; the cadence gave no word, the Rank Tracker said "work on rung 2" / "improve the main page", the app said "climbing"
// and "Every page is written". Checks:
//   CR23L1  the kit (LRU.ladderState): exhausted, what was left out and why (the repair's empty promise taken out), and its controls
//   CR23L2  Cadence Plan: `ladders_exhausted` in the facts and the reason of a week with nothing to write (FAILS on the code before CR23-L)
//   CR23L3  Tracker Report: `refill` instead of "improve the main page"; a main page improved in the last 4 weeks is not asked to be
//           improved again (`wait_top`); an older one still is (FAILS on the code before CR23-L)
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
  const LRU = new Function(SRC('_fit_gate.js') + '\n' + SRC('_ladder_rules.js') + '\nreturn LRU;')();
  const T = 'https://www.techand.ai';
  const LAD = 'lad_mw0goinsniv1';
  const row = (o) => ({ ladder_id: LAD, domain: 'techand.ai', head_keyword: 'crm service provider', supporting: '', page_type: 'Guide', months: '1-3', start_date: '2026-11-03T09:14:40.979Z',
    country: 'United Arab Emirates', location_code: 2784, language_code: 'en', email: '', request_id: '7338', target_words: 2400, chosen_by: 'client_typed', target_why: null, ...o });
  const CRM = [
    row({ id: 46, rung: 2, page_no: 1, keyword: 'crm for customers', target_url: T + '/insights/crm-for-customers', page_exists: true, status: 'published', stage: 'solution',
      status_note: 'published although our check advised against it (AVOID, score 30): consider removing it or redirecting it to /dynamics-365-crm-uae' }),
    row({ id: 47, rung: 2, page_no: 2, keyword: 'what is a crm company', target_url: T + '/what-is-a-crm-company', page_exists: false, status: 'stopped', stage: 'info',
      status_note: 'stopped: our check advised against this page (AVOID, score 22) (checked 2026-11-10). Nothing was written; choose "Write it anyway" to write it.' }),
    row({ id: 48, rung: 2, page_no: 3, keyword: 'best crm software for customer service', target_url: T + '/best-crm-software-for-customer-service', page_exists: false, status: 'set_aside', stage: 'compare',
      status_note: 'a comparison of CRM software, not of CRM partners: not a search for this ladder; it is re-planned from keyword research' }),
    row({ id: 49, rung: 2, page_no: 4, keyword: 'crm service module', page_type: 'Service Page', target_url: T + '/crm-service-module', page_exists: false, status: 'set_aside', stage: 'solution',
      status_note: 'a product feature search, not a step towards choosing a CRM partner: not a search for this ladder; it is re-planned from keyword research' }),
    row({ id: 50, rung: 4, page_no: 5, keyword: 'crm service provider', page_type: 'Service Page', target_url: T + '/crm-service-provider-uae', page_exists: true, status: 'published', stage: 'hire', months: '4-8',
      status_note: '', target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2' }),
  ];

  // ======================================================================================================================
  await guard('CR23L1 the kit', async () => {
    reset(); const SN = 'CR23L1 LRU.ladderState: the CRM ladder has no pages left (2 live, 3 left out, each with its reason), and the controls that still have pages to write'; begin(SN); const check = mkCheck(SN);
    check('the kit exposes ladderState', typeof LRU.ladderState === 'function', typeof LRU.ladderState);
    const st = LRU.ladderState(CRM);
    check('the production ladder is exhausted: nothing open, nothing on its way, 3 pages left out, 2 live, the main page live',
      st.exhausted === true && st.left_out === 3 && st.live.length === 2 && !st.open.length && !st.waiting.length && st.main === 'live' && st.total === 5, J(st));
    check('stopped: its own reason, without the "stopped:" prefix', st.closed.stopped.length === 1 && /^our check advised against this page \(AVOID, score 22\)/.test(st.closed.stopped[0].reason), J(st.closed.stopped));
    check('set aside: the row\'s own reason, without the repair\'s promise "it is re-planned from keyword research" (no code did it)',
      st.closed.set_aside.length === 2 && st.closed.set_aside.every(c => /not a search for this ladder$/.test(c.reason) && !/re-planned/.test(c.reason)), J(st.closed.set_aside));
    const planned = LRU.ladderState(CRM.map(r => (r.id === 48 ? { ...r, status: 'planned' } : r)));
    check('control: one planned page left = not exhausted (it is written in turn)', planned.exhausted === false && planned.open.length === 1, J(planned));
    const gated = LRU.ladderState(CRM.map(r => (r.id === 48 ? { ...r, status: 'gated' } : r)));
    check('control: a gated page (the app\'s state) is still to write', gated.exhausted === false, J(gated));
    const written = LRU.ladderState(CRM.map(r => (r.id === 48 ? { ...r, status: 'written' } : r)));
    check('control: a written page waiting to be published = not exhausted (it is on its way)', written.exhausted === false && written.waiting.length === 1, J(written));
    const all = LRU.ladderState(CRM.map(r => ({ ...r, status: 'published' })));
    check('control: every page live, none left out = not exhausted (the ladder is complete, nothing to replace)', all.exhausted === false && all.left_out === 0, J(all));
    check('control: a won ladder is never exhausted', LRU.ladderState(CRM, { won: true }).exhausted === false);
    const failed = LRU.ladderState([...CRM.filter(r => r.rung === 4), row({ rung: 1, page_no: 6, keyword: 'crm partner uae', status: 'failed', status_note: '' })]);
    check('a failed rung is left out too, with a plain default reason', failed.exhausted && failed.closed.failed[0].reason === 'its writing stopped without a result', J(failed));
    check('a row the engine marked "live (existing page)" is live, a merged one too', LRU.ladderState([{ keyword: 'a', status: 'live (existing page)' }, { keyword: 'b', status: 'merged' }]).live.length === 2);
    check('nothing at all: not exhausted', LRU.ladderState([]).exhausted === false && LRU.ladderState(null).total === 0);
  });

  // ======================================================================================================================
  await guard('CR23L2 Cadence Plan', async () => {
    reset(); const SN = 'CR23L2 Cadence Plan: a ladder with no pages left is reported (ladders_exhausted, with what was left out) and named in the week\'s reason, never silent'; begin(SN); const check = mkCheck(SN);
    const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'cadence_levels.json'), 'utf8'));
    const RealDate = Date; const frozen = async (iso, fn) => { const TT = RealDate.parse(iso); class FD extends RealDate { constructor(...x) { if (x.length) super(...x); else super(TT); } static now() { return TT; } } global.Date = FD; try { return await fn(); } finally { global.Date = RealDate; } };
    const items = (arr) => (arr && arr.length ? arr : [{}]).map(j => ({ json: j }));
    const plan = async (c) => { reset(); const t = c.tables || {}; mock('Manual Run', [{ json: c.trigger || {} }]);
      for (const [k, v] of [['Load Sites', t.sites], ['Load Cadence', t.cadence], ['Load Ladders', t.ladders], ['Load Query History', t.query_history], ['Load Trends', t.trends], ['Load Content Log', t.content_log], ['Load Ladder Settings', t.ladder_settings],
        ['Load Main Keyword Ranks', t.ranks], ['Load AI Targets (Cadence)', t.ai_targets], ['Load AI Targets Writing (Cadence)', []], ['Load Monitors (Cadence)', t.monitors], ['Load Pages (Cadence)', t.pages], ['Load AI Brands (Cadence)', t.ai_brands],
        ['Load Skips (Cadence)', t.skips], ['Load Cost (Cadence)', t.cost], ['Load Cycle Jobs (Cadence)', t.cycle_jobs], ['Load Profiles (Cadence)', t.profiles]]) mock(k, items(v));
      return frozen(c.now, async () => (await run('Cadence Plan', [{ json: {} }])).map(i => i.json)); };
    const C0 = FX.cases.find(c => c.name === 'level1_ladder_only');
    const c1 = clone(C0);
    c1.now = '2026-11-23T10:00:00.000Z';
    c1.tables.ladders = clone(CRM);
    c1.tables.ladder_settings = [...(c1.tables.ladder_settings || []).filter(r => r.ladder_id === '_site'), { ladder_id: LAD, site_id: 'site_techand-ai', domain: 'techand.ai', mode: 'auto', status: 'active', priority: 1, plan_type: 'short', chosen_by: 'client_typed' }];
    c1.tables.content_log = [...(c1.tables.content_log || []), { site_id: 'site_techand-ai', domain: 'techand.ai', keyword: 'crm service provider', status: 'published', started_at: '2026-11-16T12:18:00.000Z', published_url: T + '/crm-service-provider-uae', published_at: '2026-11-18T10:30:16.413Z', ladder_id: LAD, request_id: '14918', source: 'ladder' }];
    const out = await plan(c1);
    const it = out.find(o => o.site_id === 'site_techand-ai') || out[0] || {};
    const ex = (it.ladders_exhausted || [])[0];
    console.log('   cadence ->', J({ reason: it.reason, ex: it.ladders_exhausted, body: !!it.body }));
    check('nothing is written for the ladder (no page run)', !out.some(o => o.body && o.ladder_id === LAD), J(out.map(o => o.keyword)));
    check('the ladder is reported exhausted: its head, 2 of 5 live, the 3 pages left out with kind and reason',
      !!ex && ex.ladder_id === LAD && ex.head === 'crm service provider' && ex.live === 2 && ex.total === 5 && ex.left_out.length === 3
      && J(ex.left_out.map(x => x.kind)) === J(['stopped', 'set_aside', 'set_aside']) && ex.left_out.every(x => x.reason && !/re-planned/.test(x.reason)), J(it.ladders_exhausted));
    check('the week\'s reason says so (never only "nothing to write automatically this week")',
      /the keyword ladder "crm service provider" has no pages left to write \(3 planned pages were left out\): choose a way forward on its page in the app/.test(String(it.reason || '')), it.reason);
    // control: the same ladder with one page still planned is written in turn, and nothing is reported exhausted
    const c2 = clone(c1); c2.tables.ladders = c2.tables.ladders.map(r => (r.id === 48 ? { ...r, status: 'planned' } : r));
    const out2 = await plan(c2);
    check('control: one planned page left = no exhausted entry', out2.every(o => !(o.ladders_exhausted || []).length), J(out2.map(o => o.ladders_exhausted)));
    // control: a paused ladder is the client's own pause, not "no pages left"
    const c3 = clone(c1); c3.tables.ladder_settings = c3.tables.ladder_settings.map(r => (r.ladder_id === LAD ? { ...r, status: 'paused' } : r));
    const out3 = await plan(c3);
    check('control: a paused ladder is not reported', out3.every(o => !(o.ladders_exhausted || []).length), J(out3.map(o => o.ladders_exhausted)));
  });

  // ======================================================================================================================
  await guard('CR23L3 Tracker Report', async () => {
    reset(); const SN = 'CR23L3 Tracker Report: a ladder with no pages left says so (refill), and a main page published or improved in the last 4 weeks is never asked to be improved again'; begin(SN); const check = mkCheck(SN);
    const FX = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_fl_785.json.gz'))).toString());
    const ID = 'lad_muz4gf79ifhk', HEAD = 'peppol uae';
    const NOW = String((FX['Parse Positions'].find(p => p.ladder_id === ID) || {}).checked_at || '2026-10-17T16:44:21.110Z');
    const days = (d) => new Date(Date.parse(NOW) - d * 864e5).toISOString();
    // the 785 ladder re-shaped as the CRM ladder: the main page live, one rung live, one stopped, two set aside
    const rungs = (closed, removeNote = false) => [
      { ladder_id: ID, domain: 'techand.ai', head_keyword: HEAD, rung: 2, page_no: 1, keyword: 'peppol for customers', target_url: T + '/insights/peppol-for-customers', page_exists: true, status: 'published', page_type: 'Guide',
        status_note: removeNote ? 'published although our check advised against it (AVOID, score 30): consider removing it or redirecting it to /peppol-uae' : '' },
      { ladder_id: ID, domain: 'techand.ai', head_keyword: HEAD, rung: 2, page_no: 2, keyword: 'what is a peppol company', target_url: T + '/what-is-a-peppol-company', page_exists: false, status: closed ? 'stopped' : 'published', page_type: 'Guide',
        status_note: closed ? 'stopped: our check advised against this page (AVOID, score 22) (checked 2026-10-10). Nothing was written; choose "Write it anyway" to write it.' : '' },
      { ladder_id: ID, domain: 'techand.ai', head_keyword: HEAD, rung: 2, page_no: 3, keyword: 'best peppol software', target_url: T + '/best-peppol-software', page_exists: false, status: closed ? 'set_aside' : 'published', page_type: 'Guide',
        status_note: closed ? 'a comparison of software, not of partners: not a search for this ladder; it is re-planned from keyword research' : '' },
    ];
    const tracker = async ({ closed, publishedDaysAgo, rungChecked = false, removeNote = false }) => {
      reset();
      for (const n of ['Tracker Plan', 'Parse Positions', 'SERP Check Answers', 'Load Ladders', 'Load History', 'Load Content Log (Tracker)', 'Load Pages (Tracker)', 'Load Monitors (Tracker)', 'Load AI Brands (Tracker)', 'Load Query History (Tracker)']) {
        let rows = clone(FX[n]);
        if (n === 'Tracker Plan') { rows = rows.map(p => (p.ladder_id === ID ? { ...p, status: 'published' } : p));
          if (rungChecked) { const h = rows.find(p => p.ladder_id === ID); rows.push({ ...h, keyword: 'peppol for customers', rung: 2, page_no: 1, page_type: 'Guide', target_url: T + '/insights/peppol-for-customers', status: 'published' }); } }
        if (n === 'Parse Positions' && rungChecked) { const h = rows.find(p => p.ladder_id === ID); rows.push({ ...h, keyword: 'peppol for customers', rung: '2', position: '0', url: '' }); }
        if (n === 'Load Ladders') rows = [...rows.filter(r => r.ladder_id !== ID), ...rows.filter(r => r.ladder_id === ID).map(r => ({ ...r, status: 'published', page_exists: true })), ...rungs(closed, removeNote)];
        if (n === 'Load Content Log (Tracker)') rows = [...rows.filter(r => String(r.keyword).toLowerCase() !== HEAD), { domain: 'techand.ai', keyword: HEAD, status: 'published', ladder_id: ID, started_at: days(publishedDaysAgo + 2), published_url: T + '/peppol-uae/', published_at: days(publishedDaysAgo) },
          { domain: 'techand.ai', keyword: 'peppol for customers', status: 'published', ladder_id: ID, started_at: days(80), published_url: T + '/insights/peppol-for-customers', published_at: days(79) }];
        mock(n, (rows.length ? rows : [{}]).map(j => ({ json: j })));
      }
      delete store['Load Page Watch (Tracker)'];
      return (await run('Tracker Report', store['Parse Positions'])).map(i => i.json).find(x => x.ladder_id === ID) || {};
    };
    const a = await tracker({ closed: true, publishedDaysAgo: 2 });
    const na = a.next_step || {};
    console.log('   exhausted ->', J({ action: na.action, text: na.text }));
    check('the production case (pages left out, main page improved 2 days ago): the next step is `refill`, never "improve the main page"',
      na.action === 'refill' && !/improve the main page/i.test(String(na.text || '')), J(na));
    check('it names what was left out and why, in plain words, and points at the ways forward in the app',
      /^Nothing is left to write in this ladder: 2 planned pages were left out \("what is a peppol company": our check advised against it; "best peppol software": not the right search for this ladder\)\./.test(String(na.text || ''))
      && /was last published or improved on /.test(String(na.text || '')) && /the ways forward are on the ladder's page in the app\.$/.test(String(na.text || '')) && !/[—–‘’“”…]/.test(String(na.text || '')), na.text);
    check('nothing to start from it (no page request for a refill)', !a.api_body || !a.api_body.keyword, J(a.api_body));
    const b = await tracker({ closed: false, publishedDaysAgo: 2 });
    const nb = b.next_step || {};
    check('every page live and the main page improved 2 days ago: `wait_top`, no "improve the main page"', nb.action === 'wait_top' && !/improve the main page/i.test(String(nb.text || '')) && /Google needs a few weeks to read it again/.test(String(nb.text || '')), J(nb));
    const c = await tracker({ closed: false, publishedDaysAgo: 60 });
    const nc = c.next_step || {};
    check('control: improved 60 days ago, nothing left out: "improve the main page" as before', nc.action === 'improve_top' && /improve the main page "peppol uae"/.test(String(nc.text || '')), J(nc));
    // INV_1 T3: the 11-19 report asked to "write or improve" the rung whose own note says to remove or redirect it ("crm for customers")
    const d0 = await tracker({ closed: false, publishedDaysAgo: 60, rungChecked: true });
    const n0 = d0.next_step || {};
    console.log('   rung in plan ->', J({ action: n0.action, text: String(n0.text || '').slice(0, 160) }));
    check('control: a live rung not in the top 10 is still "work on rung 2: write or improve" it', n0.action === 'write_rung_2' && /"peppol for customers"/.test(String(n0.text || '')), J(n0));
    const d1 = await tracker({ closed: false, publishedDaysAgo: 60, rungChecked: true, removeNote: true });
    const n1 = d1.next_step || {};
    check('a rung whose own note says to remove it or redirect it is never asked to be written or improved', !/"peppol for customers"/.test(String(n1.text || '')) && !(n1.pages || []).some(p => p.keyword === 'peppol for customers'), J(n1));
  });
};
