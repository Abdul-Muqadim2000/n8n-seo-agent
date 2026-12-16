// B45 (launch gaps 2026-12-16, package B4 + B5): weekly brand mentions in the light watch; the directory finder (country and category).
//   B45-3  the directory finder: the curated data (v5/data/listings.json) per country and category, picked by the site's country, markets and
//          category; the fixed list's entries are unchanged; nothing is submitted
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

  await guard('B45-3 directory finder', async () => {
    reset(); const SN = 'B45-3 the directory finder: curated directories per country and category, the fixed list unchanged'; begin(SN); const check = mkCheck(SN);
    const src = fs.readFileSync(path.join(process.env.CODE_DIR || path.join(__dirname, 'code_v4'), 'LB_Assemble.js'), 'utf8'); const cut = src.indexOf('const CT = (() => {');
    const K = new Function(src.slice(0, cut) + '; return { LISTINGS, LISTING_DATA, listingsFor, siteKind, listingCategories, directoryListings };')();
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'v5', 'data', 'listings.json'), 'utf8'));
    check('the data file is inlined whole into the code (same entries)', K.LISTING_DATA.entries.length === data.entries.length && data.entries.length >= 100, K.LISTING_DATA.entries.length + ' vs ' + data.entries.length);
    const need = ['AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'EG', 'PK', 'IN', 'GB', 'US', 'CA', 'AU', 'DE', 'FR', 'NL', 'SG', 'MY', 'ZA', 'NG', 'KE'];
    const cats = ['software_it', 'marketing_agency', 'professional_services', 'ecommerce', 'healthcare', 'education', 'hospitality', 'construction_real_estate', 'manufacturing_b2b'];
    const thin = need.filter(c => data.entries.filter(e => e.countries.includes(c) || e.countries.includes('*')).length < 8);
    check('every country asked for has directories (country-specific or global), at least 8 each', !thin.length, J(thin));
    const thinC = cats.filter(c => data.entries.filter(e => e.categories.includes(c)).length < 5);
    check('every category asked for has at least 5 entries', !thinC.length, J(thinC));
    check('every entry: https address, one-line steps, a reason, free / freemium / membership, quality 1-5, a link kind, a dated check; no duplicate id or host', data.entries.every(e => /^https:\/\//.test(e.url) && e.steps && !/\n/.test(e.steps) && e.why && ['free', 'freemium', 'membership'].includes(e.free) && e.quality >= 1 && e.quality <= 5 && ['followed', 'nofollow', 'unknown', 'ugc', 'website'].includes(e.link) && e.checked && e.checked.at)
      && new Set(data.entries.map(e => e.id)).size === data.entries.length && new Set(data.entries.map(e => e.host)).size === data.entries.length, 'shape');
    check('no AI tells: no em dash or curly quote in the data', !/[\u2014\u2013\u2018\u2019\u201c\u201d\u2026]/.test(JSON.stringify(data.entries)), 'tells');
    const ids = (arr) => arr.map(l => l.id);
    // the fixed list: a UAE e-invoicing software seller gets exactly what it got before, then directories
    const oldRule = (kinds, iso, topic, site) => K.LISTINGS.filter(l => !l.air && (kinds.some(k => l.kinds.includes(k)) || (l.kinds.includes('any') && !kinds.includes('local') && l.cat !== 'local')) && (!l.countries || !l.countries.length || l.countries.includes(iso)) && (!l.topics || l.topics.test(topic)) && (!l.integ || l.integ.test(site)));
    const topicAE = 'e-invoicing peppol software saas', siteAE = '';
    const kindAE = K.siteKind('E-invoicing software', topicAE);
    const L = K.listingsFor(kindAE, 'AE', topicAE, siteAE, { markets: [] }); const fixed = oldRule(kindAE, 'AE', topicAE, siteAE).map(l => l.id);
    check('UAE software site: the fixed list comes first and unchanged (Ministry of Finance, OpenPeppol, G2, ...), then only directory rows', J(ids(L).slice(0, fixed.length)) === J(fixed) && fixed.includes('mof_asp') && L.slice(fixed.length).every(l => l.directory && /^dir_/.test(l.id)), J([ids(L).slice(0, 4), fixed.length]));
    const dAE = L.filter(l => l.directory);
    check('UAE software site: Gulf and software directories (Zawya, a software directory), none that is only for another country', dAE.some(l => l.id === 'dir_zawya') && dAE.some(l => l.id === 'dir_techbehemoths') && !dAE.some(l => /^dir_(yelp|bbb|gelbeseiten|yell|justdial)$/.test(l.id)), J(ids(dAE)));
    check('directory rows carry what the checklist shows: steps, a reason with free / membership, the address, a link kind and a quality; at most 14 a site; none repeats a host of the fixed list',
      dAE.length >= 5 && dAE.length <= 14 && dAE.every(l => l.steps && l.why && l.submit && l.link && l.quality >= 1 && l.free) && !dAE.some(l => K.LISTINGS.some(x => x.host === l.host)), J(dAE.map(l => l.id)));
    const topicDE = 'digital marketing agency seo', kDE = K.siteKind('Marketing agency', topicDE); const DE = K.listingsFor(kDE, 'DE', topicDE, '', { markets: [] }).filter(l => l.directory);
    check('a German marketing agency: German directories (Gelbe Seiten, ProvenExpert) and agency ones; no US-only directory', DE.some(l => l.id === 'dir_gelbeseiten') && DE.some(l => l.id === 'dir_provenexpert') && !DE.some(l => /^dir_(bbb|yellowpages_us|manta|avvo)$/.test(l.id)), J(ids(DE)));
    const topicGB = 'law firm solicitors employment law', kGB = K.siteKind('Law firm', topicGB); const GB = K.listingsFor(kGB, 'GB', topicGB, '', { markets: [] }).filter(l => l.directory);
    check('a UK law firm: Yell and the legal directories; no software directory', GB.some(l => l.id === 'dir_yell') && GB.some(l => l.id === 'dir_legal500') && !GB.some(l => /^dir_(sourceforge|techbehemoths|slashdot)$/.test(l.id)), J(ids(GB)));
    const topicPK = 'software house mobile app development', PK = K.listingsFor(K.siteKind('Software house', topicPK), 'PK', topicPK, '', { markets: [] });
    check('a Pakistani software house keeps the P@SHA row (AIR on only) rules and gets PSEB and software directories', PK.some(l => l.id === 'dir_pseb') && PK.some(l => l.id === 'dir_techbehemoths') && !PK.some(l => l.id === 'pasha'), J(ids(PK)));
    const PKair = K.listingsFor(K.siteKind('Software house', topicPK, { air: true }), 'PK', topicPK, '', { air: true, markets: [] });
    check('with AI ranking on, the P@SHA row is still offered (existing behaviour)', PKair.some(l => l.id === 'pasha'), J(ids(PKair)));
    const withMk = K.listingsFor(kindAE, 'AE', topicAE, '', { markets: ['SA', 'GB'] }).filter(l => l.directory);
    check('markets: a UAE site that also works in Saudi Arabia and the UK is offered the Saudi directories and the UK ones too, its own country first', withMk.some(l => /riyadh|saudi/.test(l.id)) && withMk.length <= 14 && ids(withMk).indexOf('dir_zawya') < ids(withMk).indexOf('dir_riyadh_chamber') + 1, J(ids(withMk)));
    const noCat = K.listingsFor(['local'], 'US', 'plumber', '', { markets: [] }).filter(l => l.directory);
    check('a US plumber (construction): Yelp, BBB, Houzz; never a SaaS directory', noCat.some(l => l.id === 'dir_yelp') && noCat.some(l => l.id === 'dir_houzz') && !noCat.some(l => /^dir_(sourceforge|gartner_peer)$/.test(l.id)), J(ids(noCat)));
    const unknownCountry = K.listingsFor(kindAE, 'JP', topicAE, '', { markets: [] }).filter(l => l.directory);
    check('a country with no local data still gets the global directories for its category, never another country\'s', unknownCountry.length >= 3 && unknownCountry.every(l => (K.LISTING_DATA.entries.find(e => e.id === l.id).countries || []).includes('*')), J(ids(unknownCountry)));
    check('categories are read from the business type and topics', J(K.listingCategories('dental clinic')) === J(['healthcare']) && K.listingCategories('restaurant and hotel').includes('hospitality') && K.listingCategories('').length === 0, J(K.listingCategories('dental clinic')));
  });
};
