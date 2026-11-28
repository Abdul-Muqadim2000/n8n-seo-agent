// TR28K1 (tester report 2026-11-28, H7, build section 221): a research run counts as topics only the groups whose main search fits the business
// (the app's kiIsTopic). Production run 13297 (techand.ai): 258 groups in the report, 92 of them made only of searches stopped after their
// results page was read; the page listed 166 topics. Synthetic heads (.example), the count read from the generated Research Result code.
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, run, guard, reset, begin } = ctx;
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

  // TR28K2 (L14): techand.ai's research kept "tech and ai" (its own name, searched with spaces) as a buyer search: the gate joined the words
  // after dropping "and", so the label never matched. Anonymised: novaand.example, "nova and ai".
  await guard('TR28K2 own brand across stop words', async () => {
    reset(); const SN = 'TR28K2 (prod techand 13297 "tech and ai") the fit gate reads the own name across stop words'; begin(SN); const check = mkCheck(SN);
    const SV = ['AI consulting', 'Dynamics 365 Business Central', 'E-invoicing compliance'];
    const c = { own_domain: 'novaand.example', competitors: [], serp_domains: [], brands: {}, protect: [...SV, 'Microsoft partner in Dubai'], topics: [...SV, 'Microsoft partner in Dubai'], topic_label: 'what this website sells' };
    const g = Object.fromEntries((await run('_fit_gate', ['nova and ai', 'nova and ai consulting', 'novaand', 'ai consulting dubai', 'business central dubai'].map(k => ({ json: { keyword: k, intent: '', ctx: c } })))).map(i => [i.json.keyword, i.json]));
    check('TR28K2 "nova and ai" and "nova and ai consulting" are the website\'s own name', ['nova and ai', 'nova and ai consulting', 'novaand'].every(k => g[k] && g[k].reason === 'own brand'), JSON.stringify(g));
    check('TR28K2 the services stay in topic', ['ai consulting dubai', 'business central dubai'].every(k => g[k] && g[k].ok === true), JSON.stringify(g));
  });
};
