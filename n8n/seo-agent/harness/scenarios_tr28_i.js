// TR28I1 (tester report 2026-11-28, H20, integrator; research by agent K, rule agreed by agent B): the ladder planner wrote pages its own
// keyword research said not to write. devaicon.com's ladder (run 13298, AE-en) planned "software development agency" and "software
// development companies in dubai", both researched as page_action "list" ("get onto the lists that rank", Google shows directories there).
// LRU.kiPool passed every passing head whatever its page_action. Now a "list" search is never a ladder page; the note says how many went to
// Link building. Anonymised: the searches are generic, no client name; the run id is synthetic.
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, guard, reset, begin } = ctx;
  const SRC = (f) => fs.readFileSync(path.join(__dirname, '..', 'v5', 'code', f), 'utf8');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  await guard('TR28I1 a "list" search is never a ladder page', async () => {
    reset(); const SN = 'TR28I1 (prod devaicon run 13298) kiPool leaves "get listed" searches to Link building'; begin(SN); const check = mkCheck(SN);
    const LRU = new Function(SRC('_fit_gate.js') + '\n' + SRC('_ladder_rules.js') + '\nreturn LRU;')();
    const runs = [{ kind: 'keyword_research', status: 'ok', market: 'AE-en', run_id: 'kr_13298', finished_at: '2026-11-12T20:00:00Z' }];
    const row = (k, action) => ({ keyword: k, market: 'AE-en', run_id: 'kr_13298', gate: 'pass', verdict: 'hard', is_head: true, page_action: action });
    const rows = [row('software development agency', 'list'), row('software development companies in dubai', 'list'), row('software development services in dubai', 'list'),
      row('software development companies in uae', 'new'), row('custom software development uae', 'new'), row('mobile app development company uae', 'improve')];
    const kp = LRU.kiPool({ mode: 'on', killed: false, rows, runs, market: 'AE-en' });
    const kws = kp.rows.map(r => r.keyword);
    check('TR28I1 the three "list" searches are not in the pool', !kws.some(k => /agency|companies in dubai|services in dubai/.test(k)), JSON.stringify(kws));
    check('TR28I1 the searches the research says to write or improve stay', kp.used && ['software development companies in uae', 'custom software development uae', 'mobile app development company uae'].every(k => kws.includes(k)), JSON.stringify(kp));
    check('TR28I1 the note says how many searches were left to Link building', /3 searches .*Link building/.test(kp.note), kp.note);
    const few = LRU.kiPool({ mode: 'on', killed: false, rows: rows.slice(0, 4), runs, market: 'AE-en' });
    check('TR28I1 too few left: the ladder keeps its own research and still says why', !few.used && few.reason === 'too_few' && /Link building/.test(few.note), JSON.stringify(few));
    check('TR28I1 review M4: the listed searches travel in every answer, so the fallback research drops them too', JSON.stringify(few.listed) === JSON.stringify(['software development agency', 'software development companies in dubai', 'software development services in dubai'])
      && kp.listed.length === 3, JSON.stringify({ few: few.listed, kp: kp.listed }));
    const lp = fs.readFileSync(path.join(__dirname, '..', 'v5', 'code', 'Ladder_Pool.js'), 'utf8');
    check('TR28I1 review M4: Ladder Pool deletes the listed searches from its own pool', /for \(const k of \(Array\.isArray\(ki_pool\.listed\)[^\n]*pool\.delete\(/.test(lp), 'no listed filter in Ladder_Pool.js');
  });
};
