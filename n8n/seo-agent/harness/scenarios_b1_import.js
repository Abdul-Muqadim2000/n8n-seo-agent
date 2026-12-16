// B1IMP1-2 (launch gaps 2026-12-16, package B1): an uploaded backlink export (Ahrefs, Semrush, Moz, Majestic) carries the link type and the
// Ahrefs Domain rating; the Backlink Monitor uses them until its own reading of the page says otherwise.
//   B1IMP1 Link Merge: the export's rel fills an empty rel (only follow / nofollow / ugc / sponsored), its DR is kept as import_dr (0-100 only)
//   (Parse Backlinks then takes the free DR check first, the export's DR next, the ledger's last; the rel read on the page wins over all)
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const B = require('./fixtures_bl410');
  const D = B.DOMAIN, SID = B.SITE;
  const AT = '2026-12-16T08:00:00.000Z';
  const imp = (ref, o = {}) => ({ site_id: SID, domain: D, import_id: 'imp_1', source: 'ahrefs', ref_domain: ref, from_url: 'https://' + ref + '/page', to_url: 'https://' + D + '/', anchor: 'Techand', links: 0, last_crawled: '2026-12-01', imported_at: AT, ...o });

  await guard('B1IMP1 link merge', async () => {
    reset(); const SN = 'B1IMP1 Link Merge keeps the export\'s link type and Ahrefs DR (launch gaps B1)'; begin(SN); const check = mkCheck(SN);
    mock('BL Plan', [{ json: { site_id: SID, domain: D, mode: 'light', checked_at: AT, bing: false, competitors: [], brand_names: [] } }]);
    mock('Load Link Imports', [
      { json: imp('peppol.org', { rel: 'nofollow', dr: 72 }) },
      { json: imp('uaeforum.ae', { rel: 'ugc', dr: 45 }) },
      { json: imp('oddlinks.net', { rel: 'whatever', dr: 150 }) },
      { json: imp('gscsample.org', { source: 'gsc_latest', rel: '', dr: '' }) },
      { json: imp('oldlist.org', { rel: 'sponsored', dr: 30, imported_at: '2026-10-01T00:00:00.000Z' }) },
      { json: imp('oldlist.org', { rel: 'follow', dr: 33 }) },
    ]);
    const M = (await run('Link Merge', store['BL Plan']))[0].json;
    const E = (d) => M.entries.find(e => e.ref_domain === d) || {};
    check('the export\'s rel and DR reach the entry (nofollow, 72; ugc, 45)', E('peppol.org').rel === 'nofollow' && E('peppol.org').import_dr === 72 && E('uaeforum.ae').rel === 'ugc' && E('uaeforum.ae').import_dr === 45, J([E('peppol.org'), E('uaeforum.ae')].map(e => [e.rel, e.import_dr])));
    check('an unknown link type and a DR outside 0-100 are left out', E('oddlinks.net').rel === '' && !E('oddlinks.net').import_dr, J([E('oddlinks.net').rel, E('oddlinks.net').import_dr]));
    check('a Search Console row without them changes nothing (still counted as Google\'s sample)', E('gscsample.org').rel === '' && !E('gscsample.org').import_dr && E('gscsample.org').sources.includes('gsc'), J(E('gscsample.org')));
    check('only the newest upload of a tool counts (an older Ahrefs file is ignored)', E('oldlist.org').rel === 'follow' && E('oldlist.org').import_dr === 33, J([E('oldlist.org').rel, E('oldlist.org').import_dr]));
    check('uploaded tools stay the source "import"', E('peppol.org').sources.includes('import'), J(E('peppol.org').sources));
  });
};
