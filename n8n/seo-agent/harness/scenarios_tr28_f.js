// TR28F1 (tester report 2026-11-28, agent F, build section 219; private: ~/seo-agent-secrets/tester-report-2026-11-28/F/).
// H17 (devaicon.com): Index coverage's row of /services/ai-app-development-companies (production row 112) stored improved_to = the -2 copy
// on 2026-11-23, before CR23 D12 stopped improvementsOf from making such a pair. The row kept it (the merge only replaces it with a NEWER
// improvement), so every daily run wrote "Redirect this address to /services/ai-app-development-companies-2" while the Pipeline's merge step
// asks to redirect the -2 copy to it: following both is a redirect loop. Fixture: the production row, anonymised (domain renamed).
// H12 (techand.ai, site tracker reports 2026-11-05 .. 11-26): the Site Tracker inspected bare-host addresses ("Page with redirect") whose Google
// canonical is www, the site's OWN canonical host, and advised "Make Google use https://www.techand.ai ... (in place of one on
// https://www.techand.ai)": the same host twice for a redirect that works. Fixture: the production inspection rows' shape.
// Every non-control check fails on the code before this change (2758eb0c). Called from scenarios_v5.js (one line).
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, guard, begin } = ctx;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => { try { return JSON.stringify(x); } catch (e) { return String(x); } };
  const src = (name) => { try { return fs.readFileSync(path.join(CD, name.replace(/[^A-Za-z0-9_.-]+/g, '_') + '.js'), 'utf8'); } catch (e) { return ''; } };
  const kit = (file, name) => { const s = src(file); const a = s.indexOf('const ' + name + ' = (() =>'); if (a < 0) return null; const b = s.indexOf('\n})();', a); if (b < 0) return null;
    try { return new Function('URL', 'structuredClone', s.slice(a, b + 6) + '\nreturn ' + name + ';')(undefined, undefined); } catch (e) { return null; } };
  const W = 'https://client-d.example', ORIG = W + '/services/ai-app-development-companies', COPY = ORIG + '-2', OTHER = W + '/services/ai-apps';

  await guard('TR28F1 Index coverage: an improvement stored at a copy address is no "redirect this page there"', async () => {
    const SN = 'TR28F1 (H17) IX: a stored improved_to that is a -2 copy of the page is never "moved" and is dropped on the next merge, so the daily note never asks to redirect a page into its copy (loop with the merge step)';
    begin(SN); const check = mkCheck(SN);
    const IX = kit('Index Diagnose', 'IX');
    check('the index kit loads', !!IX && typeof IX.improveState === 'function' && typeof IX.merge === 'function', 'no IX');
    if (!IX) return;
    const row = { site_id: 'site_client-d-example', domain: 'client-d.example', url: ORIG, lane: 'new', sources: 'sitemap,inventory,ours,search', in_sitemap: true,
      state: 'not_indexed', cause: 'crawled_not_indexed', action: 'site_fix', last_crawl: '2026-11-18T12:08:01Z', inspect_at: '2026-11-27T01:18:47.089Z',
      fetch_at: '2026-11-27T10:15:56.903Z', http_status: 200, final_url: '', improved_at: '2026-11-23T08:42:54.087Z', improved_to: COPY, updated_at: '2026-11-27T10:15:56.903Z' };
    check('production row 112: an improvement stored at its -2 copy is not "moved" (before: moved)', IX.improveState(row) !== 'moved', IX.improveState(row));
    check('control: an improvement at another real address is still "moved"', IX.improveState({ ...row, improved_to: OTHER }) === 'moved', IX.improveState({ ...row, improved_to: OTHER }));
    const NOW = Date.parse('2026-11-28T05:15:00Z');
    const m = IX.merge({ site: { site_id: row.site_id, domain: 'client-d.example' }, now: NOW, stored: [row], inventory: [], sitemap: { read: false, urls: [] }, ours: [], search: { read: false, by: new Map() }, watch: [] });
    const p = (m.pages || []).find(x => IX.same(x.url, ORIG)) || {};
    check('the next merge drops the stale copy improvement (improved_at and improved_to empty; before: kept for ever)', p.improved_to === '' && p.improved_at === '', J({ improved_to: p.improved_to, improved_at: p.improved_at }));
    const m2 = IX.merge({ site: { site_id: row.site_id, domain: 'client-d.example' }, now: NOW, stored: [{ ...row, improved_to: OTHER }], inventory: [], sitemap: { read: false, urls: [] }, ours: [], search: { read: false, by: new Map() }, watch: [] });
    const p2 = (m2.pages || []).find(x => IX.same(x.url, ORIG)) || {};
    check('control: a stored improvement at another real address is kept', p2.improved_to === OTHER, J({ improved_to: p2.improved_to }));
  });
};
