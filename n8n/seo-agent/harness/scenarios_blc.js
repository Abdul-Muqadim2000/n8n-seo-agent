// BLC1-BLC8 (backlinks upgrade 2026-12-10, package BL-C, contract 4 "ledger truth"): the Backlink Monitor on anonymised production cases.
//   BLC1 a linking page that redirects to another site is `redirected_away` (techand.ai: 46 of 50 rows sent to one link-farm doorway)
//   BLC2 a sold-link advert that names the site is spam, its anchor a keyword anchor, never a web address (devaicon.com: ~540 rows)
//   BLC3 the free page checks are spent by priority on every run: won / pitched, best, then the oldest unread real rows, farms last
//   BLC4 the ledger: redirected away = a miss (two = lost), no page address = `unverified`, the rel read on the page wins
//   BLC5 real linking domains next to the raw count; weekly alerts for won / best links (lost, nofollow, noindex, redirected away)
//   BLC6 Bing's refused key read from the parsed answer (on us), GDELT's rate-limit text = unavailable, never "no news"
//   BLC7 one ops alert per refused free source (Bing, Ahrefs), recorded before the settle
//   BLC8 the report leads with the real number, says the raw count is junk, drops Common Crawl when it has no rows; the wiring
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const V5 = path.join(__dirname, '..', 'v5', 'code'); const rd = (f) => fs.readFileSync(path.join(V5, f), 'utf8');
  const LK = new Function(rd('_link_kit.js') + '\nreturn LK;')();
  const B = require('./fixtures_bl410');
  const D = B.DOMAIN, SID = B.SITE;
  const CD = process.env.CODE_DIR || path.join(__dirname, 'code');
  const planOn = () => { const src = fs.readFileSync(path.join(CD, 'BL_Plan.js'), 'utf8'); fs.writeFileSync(path.join(CD, 'BL_Plan__blc.js'), src.replace('bing: false', 'bing: true')); return { code: 'BL_Plan__blc' }; };
  const loadAll = (o = {}) => { mock('Load Sites', B.sites()); mock('Load Ladders', B.ladders()); mock('Load Monitors', B.monitors({ link_builder: true })); mock('Load Profiles', B.profiles()); mock('Load Backlink Snapshots', [{ json: {} }]);
    mock('Load Link Prospects', (o.prospects || []).map(j => ({ json: j })).concat(o.prospects && o.prospects.length ? [] : [{ json: {} }])); mock('Load Content Log', [{ json: {} }]); mock('Load Case Studies', [{ json: {} }]);
    mock('Load Backlinks', (o.ledger || []).map(j => ({ json: j })).concat(o.ledger && o.ledger.length ? [] : [{ json: {} }])); mock('Load Link Imports', [{ json: {} }]); mock('Load Link Graph', [{ json: {} }]); };
  const page = (status, html, headers = {}) => ({ json: { statusCode: status, headers, body: html } });
  const linkHtml = (rel = '') => '<html><head><title>Members</title></head><body><main><p>Our members: <a href="https://' + D + '/"' + (rel ? ' rel="' + rel + '"' : '') + '>Techand Systems</a></p></main></body></html>';
  const noLink = '<html><head><title>Jobs</title><link rel="canonical" href="https://cvgorilla.com/"></head><body><main><p>CV templates and jobs, nothing else here for anyone at all.</p></main></body></html>';
  const SOLD = 'Premium Link Building Services to Help ' + D + ' Websites Rank Higher';

  await guard('BLC1 redirected away', async () => {
    reset(); const SN = 'BLC1 a linking page that redirects to another site: the link is not here (redirected_away)'; begin(SN); const check = mkCheck(SN);
    const away = LK.verify({ statusCode: 301, headers: { Location: 'https://cvgorilla.com/?src=bureatag' }, body: '' }, D, { url: 'https://bureatag.com/all/2835/13.html' });
    check('a 301 to another site is redirected_away, with where it goes', away.verify === 'redirected_away' && /cvgorilla\.com/.test(away.redirect_to || ''), J(away));
    const same = LK.hopOf({ statusCode: 301, headers: { location: '/all/2835/13.html/' } }, 'http://www.bureatag.com/all/2835/13.html', D);
    check('a redirect on the same site is a hop to read again (relative address resolved)', same.kind === 'same' && same.to === 'http://www.bureatag.com/all/2835/13.html/', J(same));
    const toUs = LK.verify({ statusCode: 302, headers: { location: 'https://' + D + '/?ref=x' } }, D, { url: 'https://go.example.org/r/1' });
    check('a redirect to the client is a redirect link', toUs.verify === 'found' && toUs.rel === 'redirect', J(toUs));
    check('the kit still reads a followed 200 page as before', LK.verify({ statusCode: 200, headers: {}, body: linkHtml() }, D, { url: 'https://peppol.org/members/' }).verify === 'found');
    // the node path: Verify Requests -> Fetch Linking Pages (no redirect followed) -> Link Hop Requests -> Fetch Link Hops -> Verify Links
    mock('BL Plan', [{ json: { site_id: SID, domain: D, checked_at: new Date().toISOString(), brand_res: [] } }]);
    mock('Verify Requests', [
      { json: { site_id: SID, domain: D, purpose: 'link', ref_domain: 'bureatag.com', url: 'https://bureatag.com/all/2835/13.html', why: 'junk' } },
      { json: { site_id: SID, domain: D, purpose: 'link', ref_domain: 'peppol.org', url: 'http://peppol.org/members/full-members-list', why: 'best' } },
      { json: { site_id: SID, domain: D, purpose: 'link', ref_domain: 'thcradar.com', url: 'https://thcradar.com/all/2835/13.html', why: 'junk' } }]);
    mock('Fetch Linking Pages', [page(301, '', { location: 'https://cvgorilla.com/?src=bureatag' }), page(301, '', { location: 'https://peppol.org/members/full-members-list/' }), page(200, noLink)]);
    const hops = await run('Link Hop Requests', store['Fetch Linking Pages']);
    check('one hop: the same-site redirect only', hops.length === 1 && hops[0].json.index === 1 && hops[0].json.url === 'https://peppol.org/members/full-members-list/', J(hops.map(h => h.json)));
    mock('Fetch Link Hops', [page(200, linkHtml())]); mock('Render Requests', [{ json: { skip: true } }]);
    const vl = (await run('Verify Links', store['Fetch Link Hops'])).map(x => x.json); const V = (d) => vl.find(x => x.ref_domain === d) || {};
    check('verify: doorway redirect = redirected_away; same-site redirect read on its next hop = found; a doorway page itself = missing', V('bureatag.com').verify === 'redirected_away' && V('peppol.org').verify === 'found' && V('peppol.org').rel === 'follow' && V('thcradar.com').verify === 'missing', J(vl.map(x => [x.ref_domain, x.verify, x.rel])));
  });

  await guard('BLC2 sold adverts', async () => {
    reset(); const SN = 'BLC2 a sold-link advert naming the site is spam and a keyword anchor, never a web address'; begin(SN); const check = mkCheck(SN);
    check('the advert anchors of production are sold adverts', LK.soldAnchor(SOLD, D) && LK.soldAnchor('High Quality Dofollow Backlinks DA 50 PA 40 Premium PBN Network Service ' + D + ' Rank First Page Google Fa', D), 'sold');
    check('a naked address, the bare domain and a brand are not', !LK.soldAnchor(D, D) && !LK.soldAnchor('https://' + D + '/', D) && !LK.soldAnchor('Techand Systems', D) && !LK.soldAnchor('Read more at ' + D, D), 'naked');
    const fp = LK.footprints([{ ref_domain: 'one-seller.shop', from_url: 'https://one-seller.shop/ads', anchor: SOLD }], { domain: D });
    check('the footprint gate labels one such row a sold-link advert (no cluster needed)', /sold-link advert/.test(fp.get('one-seller.shop') || ''), J([...fp]));
  });

  await guard('BLC3 priorities', async () => {
    reset(); const SN = 'BLC3 free page checks by priority on every run: won / pitched, best, oldest unread real rows, farms last'; begin(SN); const check = mkCheck(SN);
    const old = (d) => new Date(Date.now() - d * 864e5).toISOString();
    const E = (ref, prev, extra = {}) => ({ ref_domain: ref, kind: 'web', sources: ['dfs'], from_url: 'https://' + ref + '/p', pages: [{ url: 'https://' + ref + '/p' }], prev, authority: 0, visits: 0, ...extra });
    const entries = [
      ...Array.from({ length: 30 }, (_, i) => E('farm' + i + '.shop', { status: 'live', link_type: 'spam', verify: 'unchecked', verified_at: '' })),
      E('readfarm.shop', { status: 'live', link_type: 'spam', verify: 'missing', verified_at: old(3) }),
      E('lostfarm.shop', { status: 'lost', link_type: 'spam', verify: 'missing', verified_at: old(90) }),
      ...Array.from({ length: 150 }, (_, i) => E('real' + i + '.ae', { status: 'live', link_type: '', verify: 'unchecked', verified_at: '', first_seen: old(10 + i).slice(0, 10), seo_value: 20 })),
      E('best.org', { status: 'live', verify: 'found', verified_at: old(6), seo_value: 62 }),
      E('pitched.ae', { status: 'live', verify: 'unchecked', seo_value: 5 }),
      E('wonsite.com', { status: 'live', verify: 'found', verified_at: old(1), seo_value: 10 })];
    mock('Link Merge', [{ json: { site_id: SID, domain: D, mode: 'light', entries, mention_pages: [], list_pages: [] } }]);
    mock('Load Link Prospects', [{ json: { site_id: SID, prospect_domain: 'wonsite.com', type: 'gap', status: 'won' } }, { json: { site_id: SID, prospect_domain: 'pitched.ae', type: 'gap', status: 'contacted', contacted_at: old(4) } }]);
    const vr = (await run('Verify Requests', store['Link Merge'])).map(x => x.json).filter(x => x.purpose === 'link');
    console.log('   light plan ->', vr.length, vr.slice(0, 5).map(x => x.ref_domain + ':' + x.why).join(' '));
    check('light run: more than the old 60 pages, at most 120', vr.length > 60 && vr.length <= 120, vr.length);
    check('won, then pitched, then the best link first', vr[0].ref_domain === 'wonsite.com' && vr[1].ref_domain === 'pitched.ae' && vr[1].why === 'pitched' && vr[2].ref_domain === 'best.org' && vr[2].why === 'best', J(vr.slice(0, 3)));
    const firstReal = vr.find(x => /^real/.test(x.ref_domain));
    check('the unread real rows are read on a light run, the oldest first', !!firstReal && firstReal.why === 'never_read' && firstReal.ref_domain === 'real149.ae', J(firstReal));
    check('farms never take a real row\'s slot; a lost farm and one read 3 days ago are not fetched', !vr.some(x => /farm/.test(x.ref_domain)) && !vr.some(x => x.ref_domain === 'lostfarm.shop'), J(vr.filter(x => /farm/.test(x.ref_domain)).map(x => x.ref_domain)));
    mock('Link Merge', [{ json: { site_id: SID, domain: D, mode: 'light', entries: entries.filter(e => !/^real/.test(e.ref_domain)), mention_pages: [], list_pages: [] } }]);
    const vr2 = (await run('Verify Requests', store['Link Merge'])).map(x => x.json).filter(x => x.purpose === 'link');
    check('with budget left, a labelled farm page is still never fetched (nothing to win back; D3 / 188)', !vr2.some(x => /farm/.test(x.ref_domain)) && vr2.some(x => x.ref_domain === 'wonsite.com'), J(vr2.map(x => x.ref_domain + ':' + x.why).slice(0, 8)));
    const rot = E('readlong.ae', { status: 'live', verify: 'found', verified_at: old(40), seo_value: 10 }, { prev: { status: 'live', verify: 'found', verified_at: old(40), seo_value: 10 } });
    mock('Link Merge', [{ json: { site_id: SID, domain: D, mode: 'light', entries: [rot], mention_pages: [], list_pages: [] } }]);
    const vrL = (await run('Verify Requests', store['Link Merge'])).map(x => x.json).filter(x => x.purpose === 'link');
    // R2-E2 (round 2, rolling verification): a real row last read 40 days ago is past the 4-week rule, so a light run reads it (it no longer waits for the monthly full run)
    check('a row read 40 days ago is due under the 4-week rule and read on a light run (R2-E2)', vrL.length === 1 && vrL[0].why === 'due', J(vrL));
  });

  // one Parse Backlinks run on a plan built from the S28 fixtures, with the ledger rows and page readings of these cases
  const parseWith = async (ledger, verified, prospects = [], extra = {}) => {
    reset(); loadAll({ ledger, prospects });
    const plan = await run('BL Plan', store['Load Link Graph'], planOn()); const P = plan[0].json;
    mock('BL Plan', [{ json: { ...P, mode: 'light', on_demand: true, ...extra } }]);
    const entries = ledger.map(pv => ({ ref_domain: pv.ref_domain, kind: 'web', sources: (pv._now || []), from_url: pv._from_url != null ? pv._from_url : (pv.from_url || ''), to_url: '', anchor: pv.anchor || '', rel: pv._rel || '', placement: '', pages: pv.from_url ? [{ url: pv.from_url }] : [], prev: pv, authority: 0, visits: 0, visits_28d: 0, key_events: 0, ai_cited: false }));
    mock('Link Merge', [{ json: { site_id: P.site_id, domain: P.domain, mode: 'light', entries, won_domains: prospects.filter(x => x.status === 'won').map(x => x.prospect_domain), mention_pages: [], list_pages: [], cc_gap: [], sources: extra.sources || {} } }]);
    mock('Verify Links', verified.length ? verified.map(v => ({ json: { site_id: P.site_id, domain: P.domain, purpose: 'link', ...v } })) : [{ json: { skip: true } }]);
    for (const n of ['BL Requests', 'Run BL Requests', 'Gap Requests', 'Run Gap Requests', 'Authority Requests', 'Run Authority', 'DR Requests', 'Fetch DR', 'Link Analyst Jobs', 'Link Analyst']) mock(n, [{ json: { skip: true } }]);
    const pb = await run('Parse Backlinks', store['Verify Links']); return { P, R: pb[0].json };
  };
  const row = (ref, o = {}) => ({ site_id: SID, domain: D, ref_domain: ref, kind: 'web', status: 'live', verify: 'unchecked', verified_at: '', miss_count: 0, first_seen: '2026-10-01', last_seen: new Date().toISOString().slice(0, 10), sources: 'dfs', seo_value: 0, link_type: '', anchor: '', ...o });

  await guard('BLC4 ledger truth', async () => {
    const SN = 'BLC4 redirected away is a miss (two = lost), no page address is unverified, the rel read on the page wins'; const check0 = [];
    const dw = 'https://bureatag.com/all/2835/13.html';
    const { R } = await parseWith([
      row('bureatag.com', { from_url: dw, link_type: 'spam', anchor: SOLD }),
      row('thcradar.com', { from_url: 'https://thcradar.com/all/2835/13.html', link_type: 'spam', miss_count: 1, status: 'at_risk', verify: 'redirected_away', verified_at: new Date(Date.now() - 7 * 864e5).toISOString() }),
      row('pageranking.website', { from_url: '' }),
      row('tracxn.com', { from_url: 'https://tracxn.com/d/companies/techand', verify: 'found', verified_at: new Date(Date.now() - 10 * 864e5).toISOString(), rel: 'nofollow', placement: 'content', _rel: 'follow', _now: ['dfs'] }),
    ], [{ ref_domain: 'bureatag.com', url: dw, verify: 'redirected_away', redirect_to: 'https://cvgorilla.com/?src=bureatag' }, { ref_domain: 'thcradar.com', url: 'https://thcradar.com/all/2835/13.html', verify: 'redirected_away', redirect_to: 'https://cvgorilla.com/?src=thcradar' }]);
    begin(SN); const check = mkCheck(SN); void check0;
    const LR = (d) => R.ledger_rows.find(r => r.ref_domain === d) || {};
    check('first redirect away: at risk, one miss, verify redirected_away (no longer "live")', LR('bureatag.com').status === 'at_risk' && LR('bureatag.com').miss_count === 1 && LR('bureatag.com').verify === 'redirected_away', J(LR('bureatag.com')).slice(0, 300));
    check('second redirect away: lost, reason redirected_away', LR('thcradar.com').status === 'lost' && LR('thcradar.com').lost_reason === 'redirected_away', J([LR('thcradar.com').status, LR('thcradar.com').lost_reason]));
    check('a row with no page address is never live: unverified', LR('pageranking.website').status === 'unverified', LR('pageranking.website').status);
    check('the rel our check read on the page (nofollow) wins over the index\'s "follow"', LR('tracxn.com').rel === 'nofollow' && LR('tracxn.com').placement === 'content', J([LR('tracxn.com').rel, LR('tracxn.com').placement]));
    check('the sold advert row is spam with a keyword anchor (not "url")', LR('bureatag.com').link_type === 'spam' && LR('bureatag.com').anchor_kind === 'money', J([LR('bureatag.com').link_type, LR('bureatag.com').anchor_kind, LR('bureatag.com').note]));
  });

  await guard('BLC5 real domains and alerts', async () => {
    const SN = 'BLC5 real linking domains beside the raw count; alerts for won and best links'; const now = new Date().toISOString(); const wk = new Date(Date.now() - 7 * 864e5).toISOString();
    const { R } = await parseWith([
      row('peppol.org', { from_url: 'https://peppol.org/members/full-members-list/', verify: 'found', verified_at: wk, rel: 'follow', seo_value: 62, link_type: 'directory' }),
      row('bestblog.ae', { from_url: 'https://bestblog.ae/erp', verify: 'found', verified_at: wk, rel: 'follow', seo_value: 55 }),
      row('wonsite.com', { from_url: 'https://wonsite.com/partners', verify: 'found', verified_at: wk, rel: 'follow', seo_value: 30 }),
      row('zynbox.example', { from_url: 'https://zynbox.example/', verify: 'found', verified_at: wk, rel: 'follow', anchor: 'by Techand Systems' }),
      row('seller1.shop', { from_url: 'https://seller1.shop/dir/quality-backlink-services-1', anchor: SOLD }),
      row('seller2.store', { from_url: 'https://seller2.store/dir/quality-backlink-services-1', anchor: SOLD }),
      row('pageranking.website', { from_url: '' }),
      row('trafficstats.site', { from_url: '' }),
    ], [
      { ref_domain: 'peppol.org', url: 'https://peppol.org/members/full-members-list/', verify: 'found', rel: 'follow', placement: 'content', noindex: true },
      { ref_domain: 'bestblog.ae', url: 'https://bestblog.ae/erp', verify: 'found', rel: 'nofollow', placement: 'content' },
      { ref_domain: 'wonsite.com', url: 'https://wonsite.com/partners', verify: 'redirected_away', redirect_to: 'https://elsewhere.example/' },
    ], [{ site_id: SID, prospect_domain: 'wonsite.com', type: 'gap', status: 'won', won_at: wk, contacted_at: wk, verified_at: wk }]);
    begin(SN); const check = mkCheck(SN); void now;
    console.log('   real / raw ->', R.real_domains, '/', R.raw_domains, '| link alerts ->', J(R.link_alerts.map(a => a.domain + ':' + a.change)));
    check('real linking domains: peppol, the blog and the won site (not the sister credit, the sold adverts or the automatic pages)', R.real_domains === 3 && R.raw_domains === 8 && R.coverage.real_domains === 3, J({ real: R.real_domains, raw: R.raw_domains }));
    check('link alerts: the best link turned nofollow, the other got noindex, the won link redirects away', R.link_alerts.some(a => a.domain === 'bestblog.ae' && a.change === 'nofollow') && R.link_alerts.some(a => a.domain === 'peppol.org' && a.change === 'noindex') && R.link_alerts.some(a => a.domain === 'wonsite.com' && a.change === 'redirected_away' && a.won), J(R.link_alerts));
    check('each one is an alert item with { domain, url, change } and the run delivers', R.alerts.filter(a => a.domain && a.url && a.change).length === 3 && R.deliver === true, J(R.alerts));
    check('the farm and automatic rows raise nothing', !R.link_alerts.some(a => /seller|pageranking|trafficstats/.test(a.domain)), J(R.link_alerts));
    // the report and the snapshot
    mock('Parse Backlinks', [{ json: R }]); mock('Prospect Rows', [{ json: { skip: true } }]);
    const rep = (await run('BL Report', store['Parse Backlinks']))[0].json;
    const lead = rep.html.indexOf('real site(s) link to you'), tile = rep.html.indexOf('Referring sites (all sources)');
    check('report: leads with the real number and says the rest is automatic junk Google ignores', lead > 0 && lead < tile && /3 real site\(s\) link to you/.test(rep.html) && /Google ignores them/.test(rep.html), rep.html.slice(0, 1200));
    check('report: the won and best link changes are listed; the subject counts real sites', /Changes to your won and best links/.test(rep.html) && /3 real linking sites/.test(rep.subject), rep.subject);
    const sn = (await run('BL Snapshot Rows', store['Parse Backlinks']))[0].json;
    check('snapshot: real_domains beside union_domains, the link alerts kept', sn.real_domains === 3 && sn.union_domains === R.coverage.union && JSON.parse(sn.link_alerts_json).length === 3, J({ real: sn.real_domains, union: sn.union_domains }));
  });

  await guard('BLC6 sources', async () => {
    reset(); const SN = 'BLC6 Bing\'s refused key is ours (from the parsed answer); GDELT\'s rate-limit text is "unavailable"'; begin(SN); const check = mkCheck(SN);
    const P = { site_id: SID, domain: D, mode: 'light', checked_at: new Date().toISOString(), bing: true, competitors: [], brand_names: [] };
    mock('BL Plan', [{ json: P }]);
    mock('Fetch Bing Sites', [{ json: { ErrorCode: 3, Message: 'ERROR!!! InvalidApiKey' } }]);
    mock('News Requests', [{ json: { site_id: SID, domain: D, kind: 'gdelt', url: 'https://api.gdeltproject.org/x' } }]);
    mock('Fetch News', [{ json: { data: 'Please limit requests to one every 5 seconds or contact kalev.leetaru5@gmail.com for larger queries.' } }]);
    const M = (await run('Link Merge', store['Fetch News']))[0].json; const bing = M.sources.bing;
    check('Bing: the error read from the parsed answer, marked as our access failing; the site is not called "not in the account"', bing.auth_failed === true && /on us/.test(bing.error) && /InvalidApiKey/.test(bing.error) && bing.in_account !== false, J(bing));
    check('GDELT: unavailable this run (rate limited), not zero results', M.sources.news && M.sources.news.unavailable === 'rate_limited' && M.sources.news.answered === 0, J(M.sources.news));
    mock('Fetch News', [{ json: {} }]);
    const M2 = (await run('Link Merge', store['Fetch News']))[0].json;
    check('GDELT: an empty answer is "no articles", not unavailable', M2.sources.news.unavailable === '' && M2.sources.news.answered === 1, J(M2.sources.news));
  });

  await guard('BLC7 ops alerts', async () => {
    reset(); const SN = 'BLC7 one ops alert per refused free source, recorded for the sweep'; begin(SN); const check = mkCheck(SN);
    mock('Parse Backlinks', [{ json: { site_id: SID, domain: D, coverage: { status: { bing: { auth_failed: true, error: 'our Bing access failed (on us): InvalidApiKey' } } }, dr_auth_failed: true, dr_error: '401 Unauthorized' } },
      { json: { site_id: 'site_devaicon-com', domain: 'devaicon.com', coverage: { status: { bing: { auth_failed: true } } } } }]);
    const rows = (await run('Source Alert Rows', store['Parse Backlinks'])).map(x => x.json);
    const day = new Date().toISOString().slice(0, 10);
    check('two rows (Bing for both sites in one, Ahrefs), keyed per source and day, due now, no delivery claimed', rows.length === 2 && rows.some(r => r.alert_key === 'bl_source_auth | bing | ' + day && /techand\.ai/.test(r.message) && /devaicon\.com/.test(r.message)) && rows.some(r => r.alert_key === 'bl_source_auth | ahrefs | ' + day) && rows.every(r => r.next_attempt_at && !('delivered' in r)), J(rows));
    mock('Parse Backlinks', [{ json: { site_id: SID, domain: D, coverage: { status: { bing: { connected: true } } } } }]);
    check('nothing refused: no alert', (await run('Source Alert Rows', store['Parse Backlinks']))[0].json.skip === true);
  });

  await guard('BLC8 report sources and wiring', async () => {
    reset(); const SN = 'BLC8 report: Bing on us, no Common Crawl without rows, news unavailable said; the workflow wiring'; begin(SN); const check = mkCheck(SN);
    const { R } = await parseWith([row('peppol.org', { from_url: 'https://peppol.org/members/full-members-list/', verify: 'found', verified_at: new Date().toISOString(), rel: 'follow', seo_value: 62 })], [], [],
      { mode: 'full' });
    R.mode = 'full'; R.coverage.status = { bing: { enabled: true, connected: false, in_account: false, auth_failed: true, error: 'our Bing access failed (on us): InvalidApiKey' }, cc: { release: '', links: 0 }, news: { unavailable: 'rate_limited' }, gsc: {}, ga4: {} };
    mock('Parse Backlinks', [{ json: R }]); mock('Prospect Rows', [{ json: { skip: true } }]);
    const h = (await run('BL Report', store['Parse Backlinks']))[0].json.html;
    check('Bing: our access failed (on us), never "add the site"', /our Bing access failed \(on us\)/.test(h) && !/site not in the Bing account/.test(h), (h.match(/Bing Webmaster Tools<\/td>[\s\S]{0,300}/) || [''])[0]);
    check('no Common Crawl line or credit when the graph has no rows', !/Common Crawl/.test(h), (h.match(/[^.]*Common Crawl[^.]*/) || [''])[0]);
    check('the news source is unavailable this run, said plainly', /unavailable this run/.test(h) && /not the same as no news/.test(h), (h.match(/GDELT[\s\S]{0,300}/) || [''])[0]);
    const wf0 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workflows', 'SEO_Agent_Backlink_Monitor.json'), 'utf8')); const wf = Array.isArray(wf0) ? wf0[0] : wf0; const N = Object.fromEntries(wf.nodes.map(n => [n.name, n]));
    const to = (a) => ((wf.connections[a] || {}).main || []).flat().map(c => c.node);
    check('Fetch Linking Pages follows no redirect; the hop and the source alerts are wired', ((N['Fetch Linking Pages'].parameters.options.redirect || {}).redirect || {}).followRedirects === false && to('Fetch Linking Pages').includes('Link Hop Requests') && to('Fetch Link Hops').includes('Render Requests') && to('Save Backlinks').includes('Source Alert Rows') && (to('Save Source Alert').includes('BL Snapshot Rows') || to('Save Source Alert').includes('Comp Links') || to('Save Source Alert').includes('BL Internal Links') || to('Save Source Alert').includes('Home Requests (BL)')) && N['Save Source Alert'].parameters.dataTableId.value === 'seo_ops_alerts', J({ fl: to('Fetch Linking Pages'), sb: to('Save Backlinks') }));
  });

  await guard('BLC9 FX-E walls, alert on change, source alert once', async () => {
    reset(); const SN = 'BLC9 (FX-E, review R-1 R-2 R-10) a redirect to a bot check / sign-in / consent host is blocked (never a miss), the redirected-away alert fires on the change only, a refused source alerts once per refusal'; begin(SN); const check = mkCheck(SN);
    const U = 'https://partners.example.org/list';
    const walls = ['https://validate.perfdrive.com/?ssa=1&ssb=2', 'https://login.microsoftonline.com/common/oauth2/authorize?client_id=x', 'https://accounts.google.com/ServiceLogin?continue=x', 'https://consent.google.com/ml?continue=x',
      'https://challenges.cloudflare.com/turnstile', 'https://bit.ly/3abc', 'https://elsewhere-example.com/cdn-cgi/challenge-platform/h/b', 'https://elsewhere-example.com/login?next=/list', 'https://consent.example-news.com/?return=x'];
    const res = walls.map(w => LK.verify({ statusCode: 302, headers: { Location: w }, body: '' }, D, { url: U }));
    check('R-1: a redirect to a bot check, sign-in, consent page or link shortener is blocked (not checked), never redirected_away', res.every(v => v.verify === 'blocked'), J(walls.map((w, i) => [w, res[i].verify])));
    check('R-1: a redirect to another real site is still redirected_away', LK.verify({ statusCode: 301, headers: { location: 'https://cvgorilla.com/?src=partners' } }, D, { url: U }).verify === 'redirected_away', '');
    const noLoc = LK.verify({ statusCode: 302, headers: {}, body: '' }, D, { url: U }), emptyLoc = LK.verify({ statusCode: 301, headers: { Location: '' } }, D, { url: U }), noHeaders = LK.verify({ statusCode: 307 }, D, { url: U });
    check('R-1: a 3xx with no Location (or no headers at all) is "could not read" (error), never a miss', [noLoc, emptyLoc, noHeaders].every(v => v.verify === 'error'), J([noLoc, emptyLoc, noHeaders]));
    // R-1 through Parse Backlinks: a wall twice is never lost
    const wk = new Date(Date.now() - 7 * 864e5).toISOString();
    const P1 = await parseWith([row('wallsite.example', { from_url: 'https://wallsite.example/partners', verify: 'blocked', verified_at: wk, miss_count: 0, seo_value: 60 })],
      [{ ref_domain: 'wallsite.example', url: 'https://wallsite.example/partners', ...LK.verify({ statusCode: 302, headers: { location: 'https://validate.perfdrive.com/?ssa=1' } }, D, { url: 'https://wallsite.example/partners' }) }]);
    const wr = (P1.R.ledger_rows || P1.R.rows || []).find(r => r.ref_domain === 'wallsite.example') || {};
    check('R-1: the ledger row behind a wall is not lost and raises no alert', !(P1.R.lost || []).some(l => l.ref_domain === 'wallsite.example') && !(P1.R.link_alerts || []).some(a => a.domain === 'wallsite.example') && wr.status !== 'lost', J([wr.status, P1.R.link_alerts]));
    // R-2: a won link already lost because its page redirects away raises nothing more the next week
    const P2 = await parseWith([row('wonsite.com', { from_url: 'https://wonsite.com/partners', verify: 'redirected_away', verified_at: wk, miss_count: 2, status: 'lost', lost_reason: 'redirected_away', lost_at: wk, seo_value: 30 })],
      [{ ref_domain: 'wonsite.com', url: 'https://wonsite.com/partners', verify: 'redirected_away', redirect_to: 'https://elsewhere.example/' }], [{ site_id: SID, prospect_domain: 'wonsite.com', type: 'gap', status: 'won', won_at: wk, contacted_at: wk, verified_at: wk }]);
    check('R-2: no weekly repeat of the redirected-away alert once the link is lost for that reason', !(P2.R.link_alerts || []).some(a => a.domain === 'wonsite.com'), J(P2.R.link_alerts));
    const P3 = await parseWith([row('wonsite.com', { from_url: 'https://wonsite.com/partners', verify: 'redirected_away', verified_at: wk, miss_count: 1, status: 'at_risk', seo_value: 30 })],
      [{ ref_domain: 'wonsite.com', url: 'https://wonsite.com/partners', verify: 'redirected_away', redirect_to: 'https://elsewhere.example/' }], [{ site_id: SID, prospect_domain: 'wonsite.com', type: 'gap', status: 'won', won_at: wk, contacted_at: wk, verified_at: wk }]);
    check('R-2: the second miss alerts once, as "lost" (the change), not as a second redirected-away alert', (P3.R.link_alerts || []).filter(a => a.domain === 'wonsite.com').map(a => a.change).join() === 'lost', J(P3.R.link_alerts));
    // R-10: a refused source alerts when the refusal starts, not on every run day
    const failing = [{ json: { site_id: SID, domain: D, coverage: { status: { bing: { enabled: true, auth_failed: true, error: 'our Bing access failed (on us): InvalidApiKey' } } }, dr_auth_failed: true, dr_error: '401 Unauthorized' } }];
    const snap = (cov, at) => ({ json: { site_id: SID, domain: D, checked_at: at, coverage_json: JSON.stringify(cov) } });
    mock('Load Backlink Snapshots', [snap({ status: { bing: { enabled: true, auth_failed: true } }, dr_auth_failed: true }, wk)]); mock('Parse Backlinks', failing);
    const again = (await run('Source Alert Rows', store['Parse Backlinks'])).map(x => x.json);
    check('R-10: still refused since the last run: no new alert row (the sweep does not repeat it every run day)', again.length === 1 && again[0].skip === true, J(again));
    mock('Load Backlink Snapshots', [snap({ status: { bing: { enabled: true, auth_failed: false } }, dr_auth_failed: false }, wk), snap({ status: { bing: { enabled: true, auth_failed: true } }, dr_auth_failed: true }, new Date(Date.now() - 14 * 864e5).toISOString())]); mock('Parse Backlinks', failing);
    const fresh = (await run('Source Alert Rows', store['Parse Backlinks'])).map(x => x.json);
    check('R-10: it worked last time and is refused now: one row per source again', fresh.length === 2 && fresh.every(r => /^bl_source_auth \| (bing|ahrefs) \| /.test(r.alert_key)), J(fresh.map(r => r.alert_key)));
  });
};
