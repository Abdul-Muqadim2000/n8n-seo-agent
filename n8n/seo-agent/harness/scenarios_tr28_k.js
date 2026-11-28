// TR28K1 (tester report 2026-11-28, H7, build section 221): a research run counts as topics only the groups whose main search fits the business
// (the app's kiIsTopic). Production run 13297 (techand.ai): 258 groups in the report, 92 of them made only of searches stopped after their
// results page was read; the page listed 166 topics. Synthetic heads (.example), the count read from the generated Research Result code.
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  await guard('TR28K1 the run counts only topics that fit', async () => {
    reset(); const SN = 'TR28K1 (prod techand 13297) Research Result: counts.clusters = groups whose main search fits'; begin(SN); const check = mkCheck(SN);
    const src = fs.readFileSync(path.join(CD, 'Research_Result.js'), 'utf8');
    const m = /clusters: (heads\.filter\([^)]*\)\.length),/.exec(src);
    check('TR28K1 the count is a filter over the groups, not every group', !!m, 'no filtered count in Research_Result.js');
    if (!m) return;
    const heads = [];
    for (let i = 0; i < 166; i++) heads.push({ head: 'erp search ' + i + ' example', _gate: 'pass' });
    for (let i = 0; i < 92; i++) heads.push({ head: 'stopped search ' + i + ' example', _gate: 'fail' });
    const n = new Function('heads', 'return ' + m[1] + ';')(heads);
    check('TR28K1 258 groups, 92 of stopped searches: 166 topics, as the page lists', n === 166, 'got ' + n);
  });
};
