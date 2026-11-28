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
  const { H, guard, begin, run, mock, store, reset } = ctx;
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
  await guard('TR28F2 Site Tracker: a working bare-to-www redirect is no host split', async () => {
    const SN = 'TR28F2 (H12) Site Metrics: inspected bare-host addresses Google reads as "Page with redirect" with the canonical on the site\'s own www host raise no host split (before: "Make Google use https://www.techand.ai ... in place of one on https://www.techand.ai")';
    reset(); begin(SN); const check = mkCheck(SN);
    const A4 = (() => { try { return JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures_live', 'r_a4_live.json.gz'))).toString()); } catch (e) { return null; } })();
    const A4J = (rows) => (rows || []).map(j => ({ json: JSON.parse(JSON.stringify(j)) })); const A4E = [{ json: {} }];
    if (!A4) { check('the live fixture is readable', false, 'missing'); return; }
    const R = A4.rank632; const D = 'techand.ai', SITE = 'site_techand-ai', W = 'https://www.techand.ai', B = 'https://techand.ai';
    mock('Manual Run', A4E); mock('Load Sites', A4J(R.sites)); mock('Load Ladders', A4J(R.ladders)); mock('Load Rank History', A4E); mock('Load Site Metrics', A4E); mock('Load Query History', A4E);
    mock('Load Content Log', A4J(R.log)); mock('Load Console Alerts', A4E); mock('Load Check-ins', A4E); mock('Load Profiles (Site)', A4E); mock('Load Monitors (Site)', A4J(R.monitors));
    const plan = await run('Site Plan', A4E);
    mock('Resolve Properties', plan.map(p => ({ json: { ...p.json, gsc_connected: true, gsc_property: 'sc-domain:' + D } })));
    mock('Site Model (Site)', [{ json: { site_id: SITE, model: { site_id: SITE, domain: D, canonical_host: 'www.' + D } } }]);
    mock('Page Inventory (Site)', [{ json: { site_id: SITE, pages: R.pages, total: R.pages.length, with_queries: 0, changed: 0, by_source: {}, sitemap_read: true } }]);
    const PATHS = ['/d365-finance-operations-implementation-rollout-uae', '/insights/how-microsoft-dynamics-365-finance-operations-supports-uae-vat-compliance', '/power-platform-analytics-uae'];
    const zero = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    const gsc = [{ json: { site_idx: 0, totals: { cur: { clicks: 32, impressions: 5715, ctr: 0.0056, position: 18 }, prev: { ...zero, clicks: 30, impressions: 5000 } }, deltas: {}, daily: [], errors: [], striking: [], ctr_gaps: [], decaying_pages: [], not_decay: [], cannibal: [], queries: [], tracked: [], top_pages: [], pages: [],
      winners: [], losers: [], new_queries: [], lost_queries: [], rows_read: 539, query_count: 539, truncated: [], devices: { read: true, rows: [], total: 0 }, countries: { read: true, rows: [], total: 0 } } }];
    const home = { site_idx: 0, site_id: SITE, url: W + '/', kind: 'home', verdict: 'PASS', indexed: true, coverage: 'Submitted and indexed', canonical_ok: true, google_canonical: W + '/', inspect_error: '', not_checked: '' };
    // production (techand site tracker reports 2026-11-05 .. 2026-11-26): the bare address, "Page with redirect", Google's canonical on www
    const redirected = PATHS.map(p => ({ site_idx: 0, site_id: SITE, url: B + p, kind: 'search', verdict: 'NEUTRAL', indexed: false, coverage: 'Page with redirect', canonical_ok: true, google_canonical: W + p, user_canonical: '', inspect_error: '', not_checked: '' }));
    mock('Parse Inspection', [...redirected, home].map(j => ({ json: j })));
    mock('Parse GSC', JSON.parse(JSON.stringify(gsc)));
    const sm = (await run('Site Metrics', store['Parse Inspection']))[0].json;
    check('no host split for a working bare-to-www redirect (before: alert + "Make Google use https://www.techand.ai ... in place of one on https://www.techand.ai")',
      !sm.host_split && !sm.actions.some(a => a.type === 'host_split') && !sm.alerts.some(a => a.stat === 'host_split'), J({ hs: sm.host_split, acts: sm.actions.filter(a => a.type === 'host_split').map(a => a.action) }));
    // control (R59, exec 634): Google keeps the pages under the bare host while the site names www: a real split, still reported
    mock('Parse Inspection', [...PATHS.map(p => ({ site_idx: 0, site_id: SITE, url: W + p, kind: 'search', verdict: 'NEUTRAL', indexed: false, coverage: 'Duplicate, Google chose different canonical than user', canonical_ok: true, google_canonical: B + p, user_canonical: W + p, inspect_error: '', not_checked: '' })), home].map(j => ({ json: j })));
    mock('Parse GSC', JSON.parse(JSON.stringify(gsc)));
    const sm2 = (await run('Site Metrics', store['Parse Inspection']))[0].json;
    const act = (sm2.actions.find(a => a.type === 'host_split') || {}).action || '';
    check('control: a real split (Google keeps the bare host) is still reported, and the action names two different hosts', !!sm2.host_split && /Make Google use https:\/\/www\.techand\.ai/.test(act) && /in place of one on https:\/\/techand\.ai\)/.test(act), act);
  });
  await guard('TR28F3 Page Watch: closing a condition closes every open row of it', async () => {
    const SN = 'TR28F3 (L23) the alert lifecycle: rows written before section 194 that hold one condition twice (techand.ai, title alerts of 27 Oct, 30 Oct and 3 Nov) are all closed when it closes (before: one per event, the 3 Nov row open for 25 days)';
    reset(); begin(SN); const check = mkCheck(SN);
    const pw = async (j) => (await run('_pw194', [{ json: j }]))[0].json;
    const SITEW = 'site_client-t-example', DW = 'client-t.example', P = 'https://www.' + DW + '/insights/is-microsoft-dynamics-365-an-erp-system';
    const hashOf = async (t) => (await run('_page_watch', [{ json: { hash_text: t } }]))[0].json.hash;
    const ph = await hashOf(P.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase());
    // production rows 5 (keyed, open) and 9 (legacy: no condition key, read back from its message id), same page, same family
    const r5 = { site_id: SITEW, domain: DW, kind: 'page_watch', source: 'page_watch', severity: 'medium', subject: 'Title changed: www.' + DW + '/insights/is-microsoft-dynamics-365-an-erp-system', summary: 'The title changed.', received_at: '2026-10-30T09:45:28.730Z',
      message_id: 'watch:' + SITEW + ':title_changed:' + ph + ':2026-10-30', status: 'new', condition_key: 'watch:' + SITEW + ':title:' + ph, last_seen_at: '2026-10-30T09:45:28.730Z', count: 1, resolved_at: '', resolution: '' };
    const r9 = { ...r5, received_at: '2026-11-03T10:45:29.335Z', message_id: 'watch:' + SITEW + ':title_changed:' + ph + ':2026-11-03', condition_key: null, last_seen_at: null, count: null, resolved_at: null, resolution: null };
    const own = { code: 'title_changed', severity: 'info', label: 'title changed', text: 'Your new title is live: "Dynamics 365 ERP System: Right App for UAE Firms | Tech&".', url: P, kind: 'content' };
    const l = (await pw({ lifecycle: { site_id: SITEW, domain: DW, now: '2026-11-25T10:45:31.590Z', changes: [own], pages: [{ url: P, ok: true, status: 200 }], open: [r5, r9] } })).lifecycle;
    const ids = (l.rows || []).filter(x => x.status === 'resolved').map(x => x.message_id);
    check('both rows of the condition are resolved with the same sentence (before: only the first, the 3 Nov row stayed open)', ids.includes(r5.message_id) && ids.includes(r9.message_id), J(l.rows));
  });
  await guard('TR28F4 Index coverage: no "link it from your home page" for a page the home page links', async () => {
    const SN = 'TR28F4 (L18) IX.escalationNote: Google did not come after the client asked, and the home page already links the page: the note never says "link it from your home page" (before: it did, circular advice)';
    begin(SN); const check = mkCheck(SN);
    const IX = kit('Index Diagnose', 'IX');
    if (!IX) { check('the index kit loads', false, 'no IX'); return; }
    const row = { url: 'https://client-d.example/industries/education', escalate_why: 'asked_no_visit,weak_links', link_depth: 1, linked_n: 1, words: 900, escalated_at: '2026-11-27T10:15:56.903Z' };
    const a = IX.escalationNote(row, {}), b = IX.escalationNote({ ...row, link_depth: 0 }, {});
    check('linked from the home page: "already links here", no home-page step', /home page already links here/.test(a) && !/link it from your home page/.test(a), a);
    check('control: not linked from the home page: the home-page step stays', /link it from your home page or main menu/.test(b), b);
  });
};
