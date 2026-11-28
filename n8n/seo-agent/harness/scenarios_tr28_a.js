// TR28A1 (tester report 2026-11-28, agent A, L7): the Site Tracker stored its tracked-keyword query rows without the previous 28 days'
// impressions (always 0), so every tracked search read as a "new" query each week (production: "microsoft dynamics erp" 124 impressions,
// previous 0 on every row since 2026-10-22, while the week before held 116). The tracked rows now carry the figure the engine already had.
const fs = require('fs'); const path = require('path');
module.exports = async (ctx) => {
  const { H, guard, reset, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  await guard('TR28A1 tracked query rows keep their previous impressions', async () => {
    reset(); const SN = 'TR28A1 (prod T "microsoft dynamics erp": prev_impressions 0 on every tracked row) Site Metrics stores the previous 28 days on tracked rows'; begin(SN);
    const src = fs.readFileSync(path.join(CD, 'Site_Metrics.js'), 'utf8');
    const line = (src.match(/const query_rows = \[\.\.\.tracked\.map\(t => qrow\(\{[^\n]*/) || [''])[0];
    const ok = /prev_impressions: t\.prev_impressions/.test(line) && /prev_impressions: q\.prev_impressions \|\| 0/.test(src);
    H.results.push({ scenario: SN, node: 'assert TR28A1 tracked rows pass prev_impressions to qrow', ok, ms: 0, error: ok ? '' : line.slice(0, 400), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + 'TR28A1 tracked rows pass prev_impressions to qrow');
  });
};
