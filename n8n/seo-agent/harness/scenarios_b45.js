// B45 (launch gaps 2026-12-16, package B4 + B5): weekly brand mentions in the light watch; the directory finder (country and category).
//   B45-1  the weekly (light) Backlink Monitor run asks the free mention searches too (3 requests a site at most), a full run still asks all of its sources;
//          a light run reads only mention pages it has not seen (stored prospects and earlier snapshots), so each new one becomes a prospect once
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const SID = 'site_techand-ai', D = 'techand.ai';

  await guard('B45-1 weekly mentions', async () => {
    reset(); const SN = 'B45-1 the weekly light watch searches for brand mentions (free) and reads only the ones it has not seen'; begin(SN); const check = mkCheck(SN);
    const P = (mode) => ({ site_id: SID, domain: D, mode, checked_at: new Date().toISOString(), brand_query: 'Tech& Systems', brand_names: ['Tech& Systems'], owner_queries: ['"Layla Haddad" "Tech& Systems" -site:techand.ai', '"Layla Haddad" dynamics 365 -site:techand.ai'], topics: ['dynamics 365 crm uae'], competitors: [], language_code: 'en', country_name: 'United Arab Emirates' });
    mock('BL Plan', [{ json: P('light') }]);
    const L = (await run('Source Requests', [{ json: {} }])).map(r => r.json);
    check('light run: only the free web mention searches (brand, domain, the owner), 3 requests, nothing for Wikipedia / Hacker News / lists', L.length === 3 && L.every(r => r.kind === 'searx_mention' && r.light === true && /^http:\/\/searxng:8080\//.test(r.url) && /-site%3Atechand\.ai/.test(r.url)) && L.filter(r => r.owner).length === 1, J(L.map(r => [r.kind, r.url.slice(0, 90)])));
    mock('BL Plan', [{ json: P('full') }]);
    const Fl = (await run('Source Requests', [{ json: {} }])).map(r => r.json);
    check('full run: still every source (Wikipedia, Hacker News, the searches, the best-of lists)', Fl.some(r => r.kind === 'wiki') && Fl.some(r => r.kind === 'hn') && Fl.some(r => r.kind === 'searx_list') && Fl.filter(r => r.kind === 'searx_mention').length === 4, J(Fl.map(r => r.kind)));
    // the merge: a light run drops a page a stored prospect or an earlier snapshot already has
    const res = (u, t) => ({ url: u, title: t, content: 'Tech& Systems helps with Dynamics 365.' });
    mock('BL Plan', [{ json: P('light') }]);
    mock('Source Requests', [{ json: { site_id: SID, domain: D, kind: 'searx_mention', url: 'http://searxng:8080/search?q=a', light: true } }]);
    mock('Fetch Sources', [{ json: { results: [res('https://newsblog.ae/tech-systems-review', 'A new review'), res('https://oldblog.ae/known-prospect', 'Known prospect'), res('https://snapblog.ae/in-snapshot', 'In an earlier snapshot')] } }]);
    mock('Load Link Prospects', [{ json: { site_id: SID, prospect_domain: 'oldblog.ae', type: 'mention', source_url: 'https://oldblog.ae/known-prospect', status: 'new' } }]);
    mock('Load Backlink Snapshots', [{ json: { site_id: SID, checked_at: '2026-12-08T10:00:00.000Z', coverage_json: J({ mentions_found: [{ url: 'https://snapblog.ae/in-snapshot', domain: 'snapblog.ae', found_at: '2026-12-08' }] }) } }]);
    const M = (await run('Link Merge', [{ json: {} }]))[0].json;
    check('light run: the new mention page is read; the stored prospect\'s page and the earlier snapshot\'s page are not read again', M.mention_pages.length === 1 && M.mention_pages[0].url === 'https://newsblog.ae/tech-systems-review', J(M.mention_pages.map(m => m.url)));
    mock('BL Plan', [{ json: P('full') }]);
    const M2 = (await run('Link Merge', [{ json: {} }]))[0].json;
    check('full run: nothing is left out (the monthly report counts every mention)', M2.mention_pages.length === 3, J(M2.mention_pages.map(m => m.url)));
    mock('Link Merge', [{ json: { ...M, mode: 'light', entries: [], mention_pages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(i => ({ url: 'https://s' + i + '.ae/p', domain: 's' + i + '.ae', title: 't', source: 'web' })) } }]);
    mock('Load Link Prospects', [{ json: {} }]); mock('Locate Requests', [{ json: { skip: true } }]); mock('Fetch Locate', [{ json: {} }]); mock('BL Requests', [{ json: { skip: true } }]); mock('Run BL Requests', [{ json: {} }]);
    mock('BL Plan', [{ json: P('light') }]);
    const V = (await run('Verify Requests', [{ json: {} }])).map(r => r.json).filter(r => r.purpose === 'mention');
    check('light run: at most 15 mention pages are read a week (a plain GET, no cost)', V.length === 15, String(V.length));
  });

};
