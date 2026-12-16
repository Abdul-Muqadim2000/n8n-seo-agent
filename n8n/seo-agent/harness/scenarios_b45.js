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
    check('every entry: https address, one-line steps, a reason, free / freemium / membership, quality 1-5, a link kind, a dated check; no duplicate id or host', data.entries.every(e => /^https:\/\//.test(e.url) && e.steps && !/\n/.test(e.steps) && e.why && ['free', 'freemium', 'membership', 'fee', 'unconfirmed'].includes(e.free) && e.quality >= 1 && e.quality <= 5 && ['followed', 'nofollow', 'unknown', 'ugc', 'website'].includes(e.link) && e.checked && e.checked.at)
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
    check('UAE software site: software directories (TechBehemoths), none that is only for another country', dAE.some(l => l.id === 'dir_techbehemoths') && !dAE.some(l => /^dir_(yelp|bbb|gelbeseiten|yell|justdial)$/.test(l.id)), J(ids(dAE)));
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
    const withMk = K.listingsFor(kindAE, 'AE', topicAE, '', { markets: ['SA', 'GB'], city: 'Dubai' }).filter(l => l.directory);
    check('markets: a UAE site that also works in Saudi Arabia and the UK is offered the Saudi directories and the UK ones too; the Riyadh chamber only for a business in Riyadh', withMk.some(l => /saudi/.test(l.id)) && withMk.some(l => /^dir_(yell|freeindex|thomsonlocal)$/.test(l.id)) && !withMk.some(l => l.id === 'dir_riyadh_chamber') && withMk.length <= 14, J(ids(withMk)));
    const scoreOrder = (arr) => arr.map(l => { const e = K.LISTING_DATA.entries.find(x => x.id === l.id); return e.countries.includes('AE') ? 4 : e.countries.includes('*') ? 1 : 2; });
    const homeFirst = K.listingsFor(['local'], 'AE', 'restaurant cafe', '', { markets: ['SA'], city: 'Dubai' }).filter(l => l.directory); const so = scoreOrder(homeFirst);
    check('markets: the home country\'s rows come before another market\'s rows', so.indexOf(2) < 0 || so.lastIndexOf(4) < so.indexOf(2), J(ids(homeFirst)));
    const noCat = K.listingsFor(['local'], 'US', 'plumber', '', { markets: [] }).filter(l => l.directory);
    check('a US plumber (construction): Yelp, BBB, Houzz; never a SaaS directory', noCat.some(l => l.id === 'dir_yelp') && noCat.some(l => l.id === 'dir_houzz') && !noCat.some(l => /^dir_(sourceforge|gartner_peer)$/.test(l.id)), J(ids(noCat)));
    const unknownCountry = K.listingsFor(kindAE, 'JP', topicAE, '', { markets: [] }).filter(l => l.directory);
    check('a country with no local data still gets the global directories for its category, never another country\'s', unknownCountry.length >= 3 && unknownCountry.every(l => (K.LISTING_DATA.entries.find(e => e.id === l.id).countries || []).includes('*')), J(ids(unknownCountry)));
    check('categories are read from the business type and topics', J(K.listingCategories('dental clinic')) === J(['healthcare']) && K.listingCategories('restaurant and hotel').includes('hospitality') && K.listingCategories('').length === 0, J(K.listingCategories('dental clinic')));
    // ---- B45 review (2026-12-16) B-1 / B-2 / B-3 / B-7 ----
    const NEVER_B2B = /^dir_(tripadvisor|foursquare|brownbook|shopify_experts|bigcommerce_partners|woocommerce_marketplace|opentable|thefork)$/;
    const techand = { bt: 'Microsoft Dynamics 365 partner (ERP, CRM, e-invoicing)', topics: 'dynamics 365 erp uae ms 365 erp dynamics 365 crm e-invoicing uae ai automation', site: 'Tech& Systems: Dynamics 365 Finance, Business Central, Power Platform, AI agents for UAE businesses' };
    const devaicon = { bt: 'Software development company', topics: 'custom ai solutions open edx development app development software house ai agents', site: 'devaicon builds custom software, AI solutions and Open edX platforms' };
    const T = techand.topics + ' ' + techand.bt, Dv = devaicon.topics + ' ' + devaicon.bt;
    const tAE = K.listingsFor(K.siteKind(techand.bt, techand.topics), 'AE', T, techand.site, { markets: ['SA'], city: 'Dubai' }).filter(l => l.directory);
    const tAEair = K.listingsFor(K.siteKind(techand.bt, techand.topics, { air: true }), 'AE', T, techand.site, { air: true, markets: [], city: '' }).filter(l => l.directory);
    const dPK = K.listingsFor(K.siteKind(devaicon.bt, devaicon.topics), 'PK', Dv, devaicon.site, { markets: [], city: 'Lahore' }).filter(l => l.directory);
    const dPKair = K.listingsFor(K.siteKind(devaicon.bt, devaicon.topics, { air: true }), 'PK', Dv, devaicon.site, { air: true, markets: ['AE-en'], city: '' }).filter(l => l.directory);
    check('B-1: a UAE and a PK software / IT site (techand.ai, devaicon.com shapes) get no Tripadvisor / Foursquare / Brownbook and no Shopify / BigCommerce / WooCommerce partner directory',
      [tAE, tAEair, dPK, dPKair].every(a => a.length >= 3 && !a.some(l => NEVER_B2B.test(l.id))), J([ids(tAE), ids(dPK)]));
    const shopAg = K.listingsFor(K.siteKind('Shopify agency', 'shopify store design ecommerce'), 'GB', 'shopify store design ecommerce Shopify agency', 'We build Shopify stores', { markets: [] }).filter(l => l.directory);
    const wooErp = K.listingsFor(['saas'], 'US', 'erp software', 'Our ERP connects to WooCommerce stores', { markets: [] }).filter(l => l.directory);
    check('B-1: a platform partner directory only for a site that names the platform (a Shopify agency gets Shopify Experts, not BigCommerce; an ERP that names WooCommerce gets only the Woo row)', shopAg.some(l => l.id === 'dir_shopify_experts') && !shopAg.some(l => l.id === 'dir_bigcommerce_partners') && wooErp.some(l => l.id === 'dir_woocommerce_marketplace') && !wooErp.some(l => l.id === 'dir_shopify_experts'), J([ids(shopAg), ids(wooErp)]));
    const cafe = K.listingsFor(['local'], 'JP', 'restaurant cafe', '', { markets: [] }).filter(l => l.directory);
    check('B-1: a restaurant still gets Tripadvisor and Foursquare; no row is for every country and every category', cafe.some(l => l.id === 'dir_tripadvisor') && cafe.some(l => l.id === 'dir_foursquare') && !data.entries.some(e => e.countries.includes('*') && e.categories.includes('*')), J(ids(cafe)));
    check('B-2: city chambers only for a business in that city: Dubai gets neither Abu Dhabi nor Sharjah, Lahore gets LCCI not KCCI, an unknown city gets none',
      !tAE.some(l => /abudhabi|sharjah/.test(l.id)) && dPK.some(l => l.id === 'dir_lcci') && !dPK.some(l => l.id === 'dir_kcci') && !dPKair.some(l => /kcci|lcci/.test(l.id)) && !tAEair.some(l => /abudhabi|sharjah/.test(l.id))
      && K.listingsFor(['saas'], 'AE', T, '', { city: 'Abu Dhabi', region: '' }).some(l => l.id === 'dir_abudhabi_chamber'), J([ids(tAE), ids(dPK), ids(dPKair)]));
    check('B-2: every city chamber row names its cities and says who it is for', ['dir_abudhabi_chamber', 'dir_sharjah_chamber', 'dir_kcci', 'dir_lcci', 'dir_riyadh_chamber'].every(i => { const e = data.entries.find(x => x.id === i); return e && e.cities.length && /Only for businesses licensed in/.test(e.why); }), 'cities');
    const gone = ['dir_businesslist_ng', 'dir_businesslist_ke', 'dir_bestinsingapore', 'dir_zawya', 'dir_edarabia', 'dir_mappy'];
    const ps = data.entries.find(e => e.id === 'dir_pseb'); const hf = data.entries.filter(e => /^dir_hotfrog/.test(e.id));
    check('B-3: pay-to-list / not-a-directory rows removed (and recorded), PSEB marked as a fee on its own site, Cylex US only, Hotfrog one row per country site, unconfirmed free claims say so',
      gone.every(i => !data.entries.some(e => e.id === i) && (data.removed || []).some(r => r.id === i)) && ps.free === 'fee' && ps.host === 'techdestination.com' && /techdestination\.com/.test(ps.url) && J(data.entries.find(e => e.id === 'dir_cylex').countries) === '["US"]'
      && hf.length >= 10 && hf.every(e => e.countries.length === 1 && e.countries[0] !== '*') && hf.find(e => e.countries[0] === 'GB').host === 'hotfrog.co.uk'
      && ['dir_sourceforge', 'dir_financesonline'].every(i => data.entries.find(e => e.id === i).free === 'unconfirmed') && dPK.find(l => l.id === 'dir_pseb') && /fee/.test(dPK.find(l => l.id === 'dir_pseb').why), J([ps, hf.map(e => e.host)]));
    const sf = K.listingsFor(['saas'], 'AE', 'software', '', {}).find(l => l.id === 'dir_sourceforge');
    check('B-3: an unconfirmed free listing is never printed as "Free listing."', sf && !/Free listing\./.test(sf.why) && /could not confirm a free listing/.test(sf.why), sf && sf.why);
    check('B-7: directory rows carry a profile address pattern where one is known (most rows), compiled', data.entries.filter(e => e.profile).length >= 50 && dAE.filter(l => l.profile_re).every(l => l.profile_re instanceof RegExp), String(data.entries.filter(e => e.profile).length));
  });
  await guard('B45-4 review fixes (markets, community threads)', async () => {
    reset(); const SN = 'B45-4 review fixes: markets stored as SA-en reach the directory finder; community: a recommendation word, one row per thread'; begin(SN); const check = mkCheck(SN);
    const F = require('./fixtures_lb413');
    const loadAll = (o = {}) => { mock('Load Sites', F.sites().map(x => x)); mock('Load Ladders', F.ladders()); mock('Load Monitors', o.monitors || F.monitors()); mock('Load Profiles', F.profiles());
      mock('Load Link Prospects', F.prospects().map(j => ({ json: j }))); mock('Load Link Outreach', F.outreachPrev().map(j => ({ json: j }))); mock('Load Listings', F.listingsPrev().map(j => ({ json: j }))); mock('Load Link Impact', [{ json: {} }]);
      mock('Load Backlinks', F.ledger().map(j => ({ json: j }))); mock('Load Backlink Snapshots', F.snaps().map(j => ({ json: j }))); mock('Load Content Log', [{ json: {} }]); mock('Load AI Targets', F.targets().map(j => ({ json: j })));
      mock('Load Query History', F.queries().map(j => ({ json: j }))); mock('Load Rank History', F.ranks().map(j => ({ json: j }))); mock('Load Cache (Links)', F.cache().map(j => ({ json: j }))); };
    loadAll({ monitors: F.monitors({ ai_markets: 'SA-en, GB-en, Pakistan' }) }); delete store['Manual Run'];
    const P = (await run('LB Plan', store['Load Cache (Links)']))[0].json;
    check('B-4: markets stored as country-language (SA-en, GB-en) and as a country name reach the directory finder as ISO codes', J([...P.markets_iso].sort()) === J(['GB', 'PK', 'SA']), J(P.markets_iso));
    // B-5 / B-6: the Community Threads node
    const G = { site_id: SID, domain: D, topics: ['peppol uae'], business_name: 'Northwind ERP', brand_names: [], competitors: ['cleartax.com'], checked_at: new Date().toISOString(),
      previous_community: [{ url: 'https://www.reddit.com/r/dubai/comments/zz9/best_erp/', title: 'Best ERP?', site: 'reddit', host: 'reddit.com', topic: 'peppol uae', names_us: false, competitors_named: [], why: 'asks for a recommendation', first_seen: new Date(Date.now() - 7 * 864e5).toISOString(), last_seen: new Date(Date.now() - 7 * 864e5).toISOString(), action: 'x' }] };
    mock('Growth Plan', [{ json: G }]);
    mock('Community Requests', [{ json: { site_id: SID, kind: 'topic', topic: 'peppol uae', url: 'http://searxng:8080/search?q=a' } }, { json: { site_id: SID, kind: 'topic', topic: 'peppol uae', url: 'http://searxng:8080/search?q=b' } }]);
    const rd = (url, title, content) => ({ url, title, content: content || '' });
    mock('Fetch Community Threads', [
      { json: { results: [rd('https://www.reddit.com/r/UAE/comments/ab12/which_peppol_provider_do_you_use/', 'Which Peppol provider do you use?'), rd('https://www.reddit.com/r/UAE/comments/cd34/what_is_peppol/', 'What is Peppol in the UAE?'), rd('https://www.reddit.com/r/UAE/comments/ef56/is_peppol_mandatory/', 'Is Peppol mandatory?'),
        rd('https://old.reddit.com/r/UAE/comments/ab12/which_peppol_provider_do_you_use/?utm_source=x', 'Which Peppol provider do you use?'), rd('https://np.reddit.com/r/UAE/comments/AB12/', 'Which Peppol provider do you use?'), rd('http://reddit.com/r/dubai/comments/zz9/best_erp#c1', 'Best ERP?')] } },
      { json: { results: [rd('https://www.quora.com/Which-Peppol-provider-is-best-in-the-UAE?share=1', 'Which Peppol provider is best in the UAE?'), rd('https://quora.com/Which-Peppol-provider-is-best-in-the-UAE/', 'Which Peppol provider is best in the UAE?'), rd('https://m.reddit.com/r/UAE/comments/ab12/which_peppol_provider_do_you_use', 'Which Peppol provider do you use?')] } }]);
    const ct = (await run('Community Threads', [{ json: {} }]))[0].json; const urls = ct.community.map(c => c.url);
    console.log('   community ->', J(ct.community.map(c => [c.url, c.why, c.is_new])));
    check('B-5: a plain question on a topic ("What is Peppol?", "Is Peppol mandatory?") is not "asks for a recommendation"; "Which provider do you use?" is', !ct.community.some(c => /cd34|ef56/.test(c.url)) && ct.community.some(c => /ab12/i.test(c.url) && c.why === 'asks for a recommendation'), J(urls));
    check('B-6: one row per thread across www / old / np / m. hosts, http, a query string, a fragment, the slug and a trailing slash (Reddit by its id, Quora by its path)',
      ct.community.filter(c => /\/comments\/ab12/i.test(c.url)).length === 1 && ct.community.filter(c => /quora/.test(c.url)).length === 1 && ct.community.filter(c => /zz9/.test(c.url)).length === 1 && ct.community.length === 3 && ct.community.every(c => /^https:\/\/www\.(reddit|quora)\.com\//.test(c.url) && !/[?#]/.test(c.url)), J(urls));
    check('B-6: the thread stored last week, found again in another form, is kept once and not new; a new thread found twice in one run is still new', ct.community.find(c => /zz9/.test(c.url)).is_new === false && ct.community.find(c => /ab12/i.test(c.url)).is_new === true && ct.community_new === 2, J(ct.community.map(c => [c.url, c.is_new])));
  });
};
