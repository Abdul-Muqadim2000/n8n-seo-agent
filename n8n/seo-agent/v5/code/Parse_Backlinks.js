// Per site: link profile now vs the last check, links lost (important ones = alert), new links (spammy ones flagged), links pointing to broken
// pages on the site (reclaim with a redirect), 12 months of history, unlinked brand mentions, the link gap (domains linking to competitors, not
// to you), alerts and the prospect candidates. Rank and spam score are DataForSEO's 0-1000 and 0-100 scales.
// v4.10 (BACKLINKS_SPEC.md): the ledger — every referring site from every source, with the result of our own link check:
// - a link is LOST only after two misses in a row (or one miss of a link DataForSEO also reports lost), with the reason: link removed, page
//   gone (404 / 410 / domain gone), or not seen by any source for 120 days; a bot challenge or a JavaScript-only page is "not checked", never lost;
//   a link that turns nofollow or whose page turns noindex is flagged, not lost;
// - three values per link (SEO / referral / brand, LK.values) and the "best links" (SEO value 50+);
// - coverage: how many referring sites each source sees, how many only one source sees, and the share of Google's own sample (the uploaded
//   Search Console export) that DataForSEO and all sources together see;
// - mentions checked on the page (named without a link = the warmest outreach), "best X" list pages that name competitors and not you,
//   sites that just linked to a competitor (DataForSEO, since the last full run) and the Common Crawl gap;
// - prospects scored value x likelihood (an unlinked mention converts far more often than a cold gap site).
// D3 (2026-10-11): the footprint gate (LK.footprints) runs on the whole ledger before scoring — the same page path or keyword anchor on 3+
// sites, link-selling / gambling anchors, gambling hosts — and makes its members "spam" whatever the index or the analyst said: value 0,
// out of best links / wins / at-risk / important-lost / prospects, on the disavow candidates (review-only), listed as farms in the report.
/*__LINK_KIT__*/
/*__BL_ANCHOR__*/
/*__DFS_RETRY__*/
/*__OUTREACH_KIT__*/
/*__SITE_MODEL__*/
/*__LB_PITCH__*/
const plans = $('BL Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const all = (n) => { try { return $(n).all().map(i => i.json || {}); } catch (e) { return []; } };
const reqs = all('BL Requests'), resps = all('Run BL Requests');
const greqs = all('Gap Requests'), gresps = all('Run Gap Requests');
const gpreqs = all('Gap Page Requests').filter(r => !r.skip), gpresps = all('Run Gap Pages');   // R3-P2 (item 5): the page on each gap site that links to a competitor
const areqs = all('Authority Requests'), aresps = all('Run Authority');
const dreqs = all('DR Requests'), dresps = all('Fetch DR');
const merged = all('Link Merge').filter(m => !m.skip);
const ver = all('Verify Links').filter(v => !v.skip);
const ljobs = all('Link Analyst Jobs').filter(j => !j.skip), louts = all('Link Analyst');
const sreqs = all('Source Requests').filter(r => !r.skip), snaps = all('Load Backlink Snapshots').filter(x => x && x.site_id);   // R2-E2: which mention sources ran; the mentions found by earlier runs
const SPAM_WORDS = LK.SPAM_RE;   // one list of link-selling words for new links, the ledger gate and the Link Builder (D3)
const BIG = /(^|\.)(google|youtube|facebook|linkedin|wikipedia|amazon|apple|microsoft|reddit|quora|instagram|twitter|x|tiktok|medium|github|pinterest|blogspot|wordpress|tumblr)\.[a-z.]+$/i;
// B-A10 / R28 (2026-10-15): the cost is both attempts of the in-200 gate, each task counted once by its own id — the gate
// puts that figure on the item, because the merged answer is the retry's and a first attempt that was billed and then
// replaced (a task answering 20000 with an empty result did the work) would otherwise vanish from the bill.
const result = (rs, i) => { const t = ((rs[i] || {}).tasks || [])[0] || {}; return { ok: t.status_code === 20000, res: (t.result || [])[0] || null, cost: Number.isFinite(Number((rs[i] || {}).__dfs_cost_usd)) ? Number((rs[i] || {}).__dfs_cost_usd) : (Number(t.cost) || 0), error: t.status_code && t.status_code !== 20000 ? t.status_message : ((rs[i] || {}).error ? String((rs[i].error.message || rs[i].error)).slice(0, 160) : null) }; };
const pathOf = (u) => String(u || '').replace(/^https?:\/\/[^\/]+/i, '') || '/';
const toks = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(t => t.length > 2);
const parseJ = (raw) => { if (raw && typeof raw === 'object') return raw; const s = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, ''); try { return JSON.parse(s); } catch (e) { const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e2) { return null; } } };
const clamp = (x) => Math.max(0, Math.min(1, x));
const authOf = (x) => Math.max(x.authority > 0 ? clamp((Number(x.authority) - 40) / 520) : 0, x.dr > 0 ? clamp(Number(x.dr) / 90) : 0, x.cc_rank > 0 ? clamp(1 - Math.log10(Number(x.cc_rank)) / 7.2) : 0);
const LIKELY = { reclaim: 1, mention: 0.9, lost: 0.7, comp_new: 0.55, list: 0.5, gap: 0.4, ai_source: 0.35 };
// household names (Common Crawl top 5,000, rank 700+, DR 85+) rarely link to a small business: their value is real, the chance is not
// (live finding 2026-10-08: stripe.com outranked mof.gov.ae, which links to both competitors)
const effortOf = (x) => (Number(x.cc_rank) > 0 && Number(x.cc_rank) < 5000) || Number(x.authority) >= 700 || Number(x.dr) >= 85 ? 0.7 : 1;
const scoreOf = (type, x, extra = 1) => Math.round(100 * clamp((LIKELY[type] || 0.3) * extra) * (0.35 + 0.65 * authOf(x)) * (type === 'reclaim' || type === 'lost' ? 1 : effortOf(x)));
return plans.map(p => {
  const get = (kind) => { const out = []; reqs.forEach((r, i) => { if (r.site_id === p.site_id && r.kind === kind) out.push({ ...result(resps, i), req: r }); }); return out; };
  const one = (kind) => get(kind)[0] || { ok: false, res: null, cost: 0, error: 'not requested' };
  const costOf = (rq, rs) => rq.reduce((s, r, i) => s + (r.site_id === p.site_id ? result(rs, i).cost : 0), 0);
  const cost = costOf(reqs, resps) + costOf(greqs, gresps) + costOf(gpreqs, gpresps) + costOf(areqs, aresps);   // R3-P2: + the gap pages (capped, quarterly)
  const m = merged.find(x => x.site_id === p.site_id) || { entries: [], mention_pages: [], list_pages: [], cc_gap: [], sources: {} };
  const now = p.checked_at; const today = now.slice(0, 10);
  // ---------------- DataForSEO view (as before) ----------------
  const S = one('summary'); const sm = S.res || {};
  const summary = { rank: Number(sm.rank) || 0, backlinks: Number(sm.backlinks) || 0, referring_domains: Number(sm.referring_domains) || 0, referring_domains_nofollow: Number(sm.referring_domains_nofollow) || 0, spam_score: Number(sm.backlinks_spam_score) || 0, broken_backlinks: Number(sm.broken_backlinks) || 0, broken_pages: Number(sm.broken_pages) || 0, available: S.ok, error: S.error };
  const spamOf = (x) => Number(x.backlink_spam_score) >= 50 || SPAM_WORDS.test(String(x.anchor || '') + ' ' + String(x.page_from_title || ''));
  const link = (x) => ({ from_domain: String(x.domain_from || '').replace(/^www\./, ''), from_url: x.url_from || '', to_url: x.url_to || '', anchor: String(x.anchor || '').slice(0, 120), dofollow: !!x.dofollow, domain_rank: Number(x.domain_from_rank) || 0, page_rank: Number(x.page_from_rank) || 0, spam: Number(x.backlink_spam_score) || 0, first_seen: String(x.first_seen || '').slice(0, 10), last_seen: String(x.last_seen || '').slice(0, 10), title: String(x.page_from_title || '').slice(0, 120) });
  const dfsLost = ((one('lost').res || {}).items || []).map(link);
  const news = ((one('new').res || {}).items || []).map(x => ({ ...link(x), spammy: spamOf(x) }));
  const spammy = news.filter(x => x.spammy);
  const home = SM.siteUrl({ canonical_host: p.canonical_host, domain: p.domain }, '/');   // D15: the host the site really serves
  const live = [...p.assets.map(a => a.url), home];
  const suggest = (u) => { const t = new Set(toks(pathOf(u))); let best = live[live.length - 1], score = 0; for (const c of live) { const s = toks(pathOf(c)).filter(x => t.has(x)).length; if (s > score) { score = s; best = c; } } return best; };
  const tsNew = ((one('timeseries').res || {}).items || []).map(x => ({ month: String(x.date || '').slice(0, 7), backlinks: Number(x.backlinks) || 0, referring_domains: Number(x.referring_domains) || 0, rank: Number(x.rank) || 0 }));
  const tsMap = new Map((p.stored_timeseries || []).filter(x => x && x.month).map(x => [x.month, x])); for (const x of tsNew) tsMap.set(x.month, x);
  const ts = [...tsMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-13);
  // ---------------- authority from this run (bulk ranks / spam, Ahrefs DR) and the Link Analyst's labels ----------------
  const rankOf = new Map(), spamOfD = new Map(), drOf = new Map();
  areqs.forEach((r, i) => { if (r.site_id !== p.site_id || r.skip) return; const res = result(aresps, i).res; for (const it of ((res || {}).items || [])) { const d = LK.refKey(LK.hostOf('//' + String(it.target || '').replace(/^https?:\/\//, ''))); if (!d) continue; if (r.kind === 'ranks') rankOf.set(d, Number(it.rank) || 0); if (r.kind === 'spam') spamOfD.set(d, Number(it.spam_score) || 0); } });
  let dr_error = '', dr_auth_failed = false; dreqs.forEach((r, i) => { if (r.site_id !== p.site_id || r.skip) return; const x = dresps[i] || {}; const j = (x.body && typeof x.body === 'object') ? x.body : (x.domain_rating ? x : parseJ(x.data));
    if (!j || !j.domain_rating) { dr_error = String((x.error && (x.error.message || x.error)) || (j && (j.error || j.message)) || 'no answer').slice(0, 160);
      if ([401, 403].includes(Number((x.error || {}).httpCode || x.statusCode || 0)) || /\b(401|403)\b|unauthori[sz]ed|forbidden|invalid (api )?key/i.test(dr_error)) dr_auth_failed = true; return; }   /* BL-C (P2-6): our Ahrefs access failed */ for (const t of (j.domain_rating.targets || [])) drOf.set(LK.refKey(String(t.target || '').toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '')), Number(t.domain_rating) || 0); });   // Ahrefs answers 'techand.ai/' (trailing slash, live 2026-10-08)
  const labels = new Map(); ljobs.forEach((j, k) => { if (j.site_id !== p.site_id) return; const o = louts[k] || {}; const parsed = o.error ? null : parseJ(o.output); for (const a of ((parsed || {}).links || [])) { const d = j.ids[Number(a.n) - 1]; if (d) labels.set(d, { link_type: String(a.type || 'other').toLowerCase(), relevance: Math.max(0, Math.min(3, Number(a.relevance) || 0)) / 3, note: String(a.note || '').slice(0, 140) }); } });
  // ---------------- the link check results ----------------
  const vLink = new Map(), vMention = [], vList = [], vTarget = [];
  // R2-E2 (URL-LESS ROWS): a page *Locate Requests* found for a row with no address is a candidate, not the row's page: when the link is not
  // on it, nothing is recorded (no miss, no "not on the page"); the row stays `unverified` and another page may be found on a later run
  const locNoLink = (v) => !!v.located && v.verify !== 'found' && !m.entries.some(e => e.ref_domain === v.ref_domain && (e.from_url || (e.prev || {}).from_url));
  const located = { asked: 0, found: 0 };
  for (const v of ver) { if (v.site_id !== p.site_id) continue; if (v.purpose === 'link' && v.located) { located.asked++; if (v.verify === 'found') located.found++; } if (v.purpose === 'link' && locNoLink(v)) continue; if (v.purpose === 'link') vLink.set(v.ref_domain, v); else if (v.purpose === 'mention') vMention.push(v); else if (v.purpose === 'list') vList.push(v); else if (v.purpose === 'target') vTarget.push(v); }
  // mention pages that link: they join the entries as a new referrer (source news / web)
  const entries = [...m.entries];
  for (const v of vMention) if (v.verify === 'found' && v.ref_domain && !entries.some(e => e.ref_domain === v.ref_domain)) { entries.push({ ref_domain: v.ref_domain, kind: 'web', sources: [v.source === 'news' ? 'news' : 'web'], from_url: v.url, to_url: v.to_url || '', anchor: v.anchor || '', first_seen: today, last_seen: today, authority: 0, visits: 0, visits_28d: 0, key_events: 0, pages: [{ url: v.url }], prev: null, ai_cited: false }); vLink.set(v.ref_domain, v); }
  // ---------------- the ledger ----------------
  const brands = (p.brand_names || []).filter(b => !String(b).includes('.'));
  // R3-P1 (round 3, spec item 2): our own page behind a link. A page of ours that answers 404 / 410 this run is a Lost-row reason (`target_gone`:
  // the link is still on their page, but it lands on nothing) and a redirect to add (reclaim). Only a clear 404 / 410 counts (a timeout is not
  // a gone page); a page not checked this run keeps the reason it had; a page that answers again ends it (the row is live again, no "restored"
  // win: nothing came back on their side).
  const tKey = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const tState = new Map(); for (const t of vTarget) { const st = Number(t.status) || 0; tState.set(tKey(t.url), st === 404 || st === 410 ? 'gone' : st > 0 && st < 400 ? 'ok' : (tState.get(tKey(t.url)) || '')); }
  const TGT = /^target_/;
  const ledger = [], lostNow = [], atRisk = [], relChanged = [], wins = [], dormant = [];
  // BL-C (backlinks upgrade 2026-12-10): the links watched every week for an alert: the ones we won and the best ones (SEO value 50+ at the last check)
  const wonSet = new Set((m.won_domains || []).map(String));   // from Link Merge (the won prospects, by ledger key)
  const watched = [];
  for (const e of entries) {
    const pv = e.prev || {}; const v = vLink.get(e.ref_domain); const lab = labels.get(e.ref_domain) || {};
    const prevStatus = pv.status === 'unverified' ? 'live' : (pv.status || ''); const freshEvidence = e.sources.some(s => ['dfs', 'bing', 'gsc', 'import', 'cc'].includes(s)) && !e.dfs_lost || (e.visits_28d || 0) > 0;
    let status = prevStatus || 'live', miss = Number(pv.miss_count) || 0, lost_reason = pv.lost_reason || '', lost_at = pv.lost_at || '', verify = pv.verify || 'unchecked', verified_at = pv.verified_at || '', checked_at = pv.checked_at || '';   // R2-5: checked_at = our last attempt (any reading), verified_at = our last reading that answered
    // BL-C (contract 4): what our own reading of the page found wins over the index's claim (one devaicon.com row read nofollow on the page and
    // kept the index's "follow"): the rel and placement of a row last found on its page are the page's, until our next reading
    const pageRead = pv.verify === 'found' && !!pv.rel;
    let from_url = e.from_url || pv.from_url || '', to_url = e.to_url || pv.to_url || '', anchor = e.anchor || pv.anchor || '', rel = pageRead ? pv.rel : (e.rel || pv.rel || ''), placement = pageRead && pv.placement ? pv.placement : (e.placement || pv.placement || '');
    let noindex = pv.noindex === true || pv.noindex === 'true', canon = pv.canonical_elsewhere === true || pv.canonical_elsewhere === 'true', outbound = Number(e.outbound || pv.outbound) || 0, title = pv.page_title || '', context = pv.context || '';
    if (v) {
      verify = v.verify; checked_at = now;
      if (v.verify === 'found') {
        if (prevStatus === 'lost' && !TGT.test(String(pv.lost_reason || ''))) wins.push({ ref_domain: e.ref_domain, url: v.url, why: 'restored' });   // R3-P1: our page coming back is not their link restored
        if (pv.verify === 'found' && (pv.rel || 'follow') === 'follow' && v.rel !== 'follow' && Number(pv.seo_value) >= 25) relChanged.push({ ref_domain: e.ref_domain, url: v.url, rel: v.rel, was: 'follow' });
        if (pv.verify === 'found' && !noindex && v.noindex && Number(pv.seo_value) >= 25) relChanged.push({ ref_domain: e.ref_domain, url: v.url, rel: 'noindex', was: 'indexed' });
        status = 'live'; miss = 0; lost_reason = ''; lost_at = ''; verified_at = now; from_url = v.url; to_url = v.to_url || to_url; anchor = v.anchor || anchor; rel = v.rel; placement = v.placement; noindex = !!v.noindex; canon = !!v.canonical_elsewhere; outbound = v.outbound_domains || outbound; title = v.title || title; context = String(v.context || '').slice(0, 400);
      } else if (v.verify === 'missing' || v.verify === 'gone' || v.verify === 'redirected_away') {
        // BL-C (contract 4): a page that redirects to another site is a miss like a missing link (the link is not on the page we were told about)
        miss += 1; verified_at = now;
        const confirmed = miss >= 2 || !!e.dfs_lost;
        const why = v.verify === 'gone' ? (/ENOTFOUND/i.test(v.error || '') ? 'domain_gone' : 'page_gone') : v.verify === 'redirected_away' ? 'redirected_away' : 'link_removed';
        if (confirmed && !(freshEvidence && v.verify !== 'gone' && e.pages.some(x => x.url !== v.url))) { if (prevStatus !== 'lost') { lost_at = now; lostNow.push({ e, v, reason: why === 'domain_gone' ? 'page_gone' : why }); } status = 'lost'; lost_reason = why; }
        else if (confirmed) { status = 'live'; miss = 0; const other = e.pages.find(x => x.url !== v.url); from_url = other ? other.url : from_url; }   // the link moved to another page of the same site: check that one next time
        else { status = 'at_risk'; atRisk.push({ e, v }); }
      }
    } else if (e.dfs_lost && prevStatus !== 'lost') { status = 'at_risk'; atRisk.push({ e, v: { url: e.dfs_lost.url, verify: 'unchecked' } }); }
    // B10-4 (2026-10-15, benchmark area 10): four months of silence from every INDEX was called a loss here - status "lost",
    // reason "not_seen", nobody told, and the site's referring-site count quietly smaller. That is this area's founding mistake in
    // a new place: DataForSEO reported peppol.org lost while the link was live and followed, which is why a loss needs our own
    // eyes. A crawler that simply stopped re-visiting a page proves nothing - Ahrefs states that a complete refresh of its own
    // index "takes about two months" (https://help.ahrefs.com/en/articles/78052-how-often-is-ahrefs-links-database-updated) and
    // that a dropped page's link "may still exist on the page"
    // (https://help.ahrefs.com/en/articles/920461-understanding-link-lost-reasons). So the silence is a loss only when OUR own
    // fetch has already failed on that page (that miss plus four months of silence is the second). Otherwise the row is
    // `at_risk`: it keeps its value and its place in the referring-site count, the report names it, and *Verify Requests* puts it
    // at the front of the next check - the read half of INVARIANTS rule 2, so the status written here is acted on.
    else if (!e.sources.length && prevStatus !== 'lost' && String(pv.last_seen || '') && (Date.now() - new Date(pv.last_seen).getTime()) / 864e5 > 120 && !(pv.verify === 'found' && (Date.now() - new Date(pv.verified_at || 0).getTime()) / 864e5 < 60)) {
      const silent = Math.round((Date.now() - new Date(pv.last_seen).getTime()) / 864e5);
      lost_reason = 'not_seen';
      // review D12: a farm or automatic report page that no index has seen for four months is gone: lost at once, never left at risk for ever
      // (they are never fetched again, so nothing would ever settle it), and never reported as a loss (nothing was earned)
      if (['spam', 'scraper'].includes(String(pv.link_type || ''))) { status = 'lost'; lost_at = lost_at || now; }
      else if (pv.verify === 'missing' || pv.verify === 'gone') { if (prevStatus !== 'lost') { lost_at = now; lostNow.push({ e, v: { url: pv.from_url || from_url, verify: pv.verify }, reason: 'not_seen' }); } status = 'lost'; }
      else { status = 'at_risk'; dormant.push({ ref_domain: e.ref_domain, url: from_url || (e.pages[0] || {}).url || '', last_seen: String(pv.last_seen).slice(0, 10), days: silent, checked: String(pv.verify || 'unchecked') }); }
    }
    else if (e.sources.length && prevStatus === 'lost' && !['link_removed', 'page_gone', 'domain_gone', 'redirected_away', 'target_gone'].includes(pv.lost_reason)) { status = 'live'; lost_reason = ''; lost_at = ''; }
    // R3-P1: our own page behind the link (see tState). Only a link that is there (live / not read yet) or already lost for this reason takes
    // it: a link missed on their page keeps the two-miss rule, and a loss on their side (taken out, page gone) keeps its own reason.
    { const ts = tState.get(tKey(to_url)) || ''; const was = TGT.test(String(pv.lost_reason || ''));
      if (ts === 'gone' && (['live', 'unverified'].includes(status) || (status === 'lost' && TGT.test(lost_reason)))) {
        if (!(prevStatus === 'lost' && was)) lost_at = now; else lost_at = pv.lost_at || lost_at || now;   // their link is still there: no "restore it" (reclaim says add the redirect), the ledger row carries the reason
        status = 'lost'; lost_reason = 'target_gone'; }
      else if (was && prevStatus === 'lost' && (status === 'lost' ? TGT.test(lost_reason) : status === 'live')) {
        if (ts === 'ok') { status = 'live'; lost_reason = ''; lost_at = ''; } else { status = 'lost'; lost_reason = pv.lost_reason; lost_at = pv.lost_at || lost_at; } } }
    // BL-C (contract 4): a row with no page address is never "live": nobody, us included, can open the page that would carry the link (773
    // devaicon.com rows are domain-level index rows). It stays in the ledger as `unverified` until a source gives the page and we read it.
    if (!from_url && status === 'live') status = 'unverified';
    const sources = [...new Set([...String(pv.sources || '').split(',').filter(Boolean), ...e.sources])];
    const authority = Math.max(Number(e.authority) || 0, rankOf.get(e.ref_domain) || 0, (rankOf.has(e.ref_domain) || e.authority > 0) ? 0 : Number(pv.authority) || 0);
    const dr = drOf.has(e.ref_domain) ? drOf.get(e.ref_domain) : Number(e.import_dr) || Number(pv.dr) || 0;   // launch gaps B1: the uploaded Ahrefs export's DR when the free check did not read the site
    const cc_rank = Number(e.cc_rank) || Number(pv.cc_rank) || 0;
    const spam = Math.max(Number(e.spam) || 0, spamOfD.get(e.ref_domain) || 0, e.spam ? 0 : Number(pv.spam_score) || 0);
    const link_type = lab.link_type || e.link_type || pv.link_type || ''; const relevance = lab.relevance != null ? lab.relevance : (pv.relevance !== '' && pv.relevance != null ? Number(pv.relevance) : null);
    const anchor_kind = LK.soldAnchor(anchor, p.domain) ? 'money' : LK.anchorKind(anchor, p.domain, brands);   // BL-C: a sold-link advert naming the site is a keyword anchor, not a web address
    const row = { site_id: p.site_id, domain: p.domain, ref_domain: e.ref_domain, kind: e.kind || 'web', from_url: String(from_url).slice(0, 500), to_url: String(to_url).slice(0, 500), anchor: String(anchor).slice(0, 160), anchor_kind,
      rel: rel || (sources.every(s => s === 'ga4' || s === 'cc' || s === 'gsc' || s === 'bing') ? '' : 'follow'), placement: placement || '', link_type, relevance: relevance == null ? '' : +Number(relevance).toFixed(2), note: lab.note || pv.note || '',
      sources: sources.join(','), source_count: e.sources.length, first_seen: [e.first_seen, String(pv.first_seen || '').slice(0, 10)].filter(Boolean).sort()[0] || today, last_seen: [e.last_seen, String(pv.last_seen || '').slice(0, 10), v && v.verify === 'found' ? today : ''].filter(Boolean).sort().pop() || today,
      status, lost_at, lost_reason, miss_count: miss, verify, verified_at, checked_at, noindex, canonical_elsewhere: canon, outbound, page_title: String(title).slice(0, 160), context: String(context).slice(0, 400),
      authority, dr, cc_rank, page_keywords: Number(e.page_keywords) || Number(pv.page_keywords) || 0, spam_score: spam, original: e.original === false ? false : (e.original === true ? true : (pv.original === false || pv.original === 'false' ? false : true)), sitewide: Number(e.sitewide) || Number(pv.sitewide) || 0, links: Number(e.links) || Number(pv.links) || 0,
      visits: Number(e.visits) || (e.sources.includes('ga4') ? 0 : Number(pv.visits) || 0), key_events: Number(e.key_events) || 0, ai_cited: !!e.ai_cited, updated_at: now };
    row.visits_28d = e.visits_28d || 0; row._prev_status = prevStatus; row._new = !e.prev; row._dfs_new = !!e.dfs_new; row._sources_now = e.sources; row._found_new = !!(v && v.verify === 'found' && !e.prev); row._url = v ? v.url : '';
    ledger.push(row);
    // BL-C: weekly live-link monitoring of the won and best links (the alert list is built after the labels, below)
    if (wonSet.has(e.ref_domain) || Number(pv.seo_value) >= 50) watched.push({ row, pv, v, won: wonSet.has(e.ref_domain) });
  }
  // ---------------- the footprint gate (D3): link-farm clusters over the whole ledger, before scoring ----------------
  const fp = LK.footprints(ledger, { domain: p.domain, brands, titles: (p.assets || []).map(a => a.title) });
  // G18-1 (2026-10-12, the accuracy set, ACCURACY_SET.md section 6): a search-results page of an unrelated site is worth nothing in search,
  // but nothing marked it, so robuta.com/?q=business+impact was reported as techand.ai's BEST link (SEO value 57) above OpenPeppol's real
  // members list (35). Such a page is labelled 'scraper' here — exactly as the whois / stats hosts already are (LK.isScraper) — and
  // LK.values' existing cap of 5 then applies, with brand value 0. Two bounds, so a real link is never written off: a host whose own name
  // or page title ties it to our topics keeps its label (a search page of an industry portal can still be a genuine listing), and a label
  // the Link Analyst or a source gave (editorial, listing, directory …) is never overwritten. The footprint gate above is untouched: a
  // search page is low value, not a link farm, so it stays out of the disavow list.
  const topicText = [...(p.topics || []), ...(p.assets || []).map(x => x && x.title).filter(Boolean)].join(' ');
  const topicStems = [...new Set(OK.words(topicText).map(OK.stem))].filter(w => w.length >= 3);
  const hostCarriesTopic = (d) => { const l = String(d || '').toLowerCase().replace(/^www\./, '').replace(/\.[a-z.]{2,}$/, '').replace(/[^a-z0-9]/g, ''); return !!l && topicStems.some(t => l.includes(t)); };
  const titleCarriesTopic = (t) => { const s = String(t || '').trim(); return s.length > 3 && OK.fit(topicText, s) >= OK.OFF_TOPIC; };
  const searchPage = (row) => LK.isSearchPage(row.from_url) && (!row.link_type || row.link_type === 'other')
    && !hostCarriesTopic(row.ref_domain) && !titleCarriesTopic(row.page_title);
  for (const row of ledger) {
    if (fp.has(row.ref_domain)) { row.link_type = 'spam'; row.note = ('link farm: ' + fp.get(row.ref_domain)).slice(0, 140); }
    else if (searchPage(row)) { row.link_type = 'scraper'; row.note = ('a search-results page on a site unrelated to your topics (' + String(row.from_url).slice(0, 80) + '): no SEO value, nothing to do').slice(0, 140); }
    // client reports 2026-11-11 (188): an automatic report page (site stats / traffic / SEO report networks, site checkers) is labelled as such:
    // SEO value capped at 5, never Best, never at risk or lost (nothing was earned); the app's "What your links are" uses the same rule
    // review D11: our own label is judged again every run (it is never carried blindly): a row the rule no longer calls automatic is unlabelled
    else if (row.link_type === 'scraper' && /^automatic report page/.test(String(row.note || '')) && !LK.isAutoReport(row.ref_domain, { ...row, link_type: '' })) { row.link_type = ''; row.note = ''; }
    else if ((!row.link_type || row.link_type === 'other') && LK.isAutoReport(row.ref_domain, { ...row, link_type: '' })) { row.link_type = 'scraper'; row.note = 'automatic report page (site statistics, traffic or SEO report network): Google ignores it, nothing to do'; }
    const val = LK.values({ ...row, spam: row.spam_score, relevance: row.relevance === '' ? null : row.relevance });
    row.seo_value = val.seo; row.referral_value = val.referral; row.brand_value = val.brand;
    if (row._found_new && row.link_type !== 'spam' && (val.seo >= 50 || ['editorial', 'press', 'listing', 'resource'].includes(row.link_type))) wins.push({ ref_domain: row.ref_domain, url: row._url, why: 'new', seo: val.seo, link_type: row.link_type });
  }
  const spamSet = new Set(ledger.filter(r => r.link_type === 'spam').map(r => r.ref_domain));
  const junkSet = new Set(ledger.filter(r => r.link_type === 'spam' || r.link_type === 'scraper').map(r => r.ref_domain));   // 188: farms and automatic report pages
  // ---- BL-C (contract 4, part 4 of the backlinks audit): the REAL linking domains next to the raw count ----
  // devaicon.com's ledger held 1,338 referring domains and 1,328 of them (99%) were automatic report pages or link farms that Google ignores.
  // A real linking domain is one that is live / at risk / not yet verified and is not a farm or spam page, not an automatic report page and
  // not the client's own or sister site (a credit link "by <brand>" on a site of their own, zynbox.cloud "by Devaicon"). Counted by the
  // kit's own labels (link_type, LK.isAutoReport) so the report, the snapshot, the callback and the app agree.
  const brandRx = (p.brand_res || []).map(x => { try { return new RegExp(x, 'i'); } catch (e) { return null; } }).filter(Boolean);
  const CREDIT = /^(?:(?:website|site|app|design(?:ed)?|develop(?:ed|ment)|built|made|created|crafted|powered|a product|a project)\s+)?by\s+(.{2,60})$/i;
  const isSister = (r) => { const m = CREDIT.exec(String(r.anchor || '').replace(/\s+/g, ' ').trim()); if (!m) return false; const who = m[1];
    return brandRx.some(re => re.test(who)) || ['brand', 'url'].includes(LK.anchorKind(who, p.domain, brands)); };
  const realOf = (r) => r.status !== 'lost' && r.kind === 'web' && !['spam', 'scraper'].includes(r.link_type) && !LK.isAutoReport(r.ref_domain, r) && !isSister(r);
  const real_domains = ledger.filter(realOf).length;
  const raw_domains = ledger.filter(r => r.status !== 'lost' && r.kind === 'web').length;
  const unverified_domains = ledger.filter(r => r.status === 'unverified' && r.kind === 'web').length;
  // R3-P3 (round 3, item 1): the pages other websites link to, by the same real rule, live and read on the page by our own check (BLI ranks them)
  const landing = ledger.filter(r => realOf(r) && r.status === 'live' && r.verify === 'found' && r.to_url).map(r => ({ to_url: r.to_url, ref_domain: r.ref_domain, rel: r.rel }));
  const farms = ledger.filter(r => spamSet.has(r.ref_domain)).map(r => ({ ref_domain: r.ref_domain, from_url: r.from_url, status: r.status, reason: fp.get(r.ref_domain) || 'labelled spam by the Link Analyst', authority: r.authority, spam: r.spam_score }));
  const liveRows = ledger.filter(r => r.status !== 'lost' && r.kind === 'web');
  const importantOf = (r) => Number(r.spam_score || r.spam) < 40 && !['spam', 'scraper'].includes(r.link_type) && (Number(r.seo_value) >= 35 || r.authority >= 150 || r.dr >= 40 || Number(r.visits) >= 5 || ['editorial', 'press'].includes(r.link_type));   // spam links are never "important", whatever their authority
  // P1-2 (2026-10-12, Phase 1 live check): a link-farm page is never "lost" — the 13 cluster pages filled "Links lost" with "Ask the editor to
  // restore it" and drove the "referring sites fell 17 -> 4" alert. The footprint gate (D3) has labelled them by now, so they are dropped here
  // from the lost list, from the reclaim advice and from the referring-sites drop, exactly as they already were from best / wins / at-risk.
  const lostRows = lostNow.filter(({ e }) => !junkSet.has(e.ref_domain)).map(({ e, v, reason }) => { const r = ledger.find(x => x.ref_domain === e.ref_domain) || {}; const pv = e.prev || {};
    return { from_domain: e.ref_domain, from_url: v.url || r.from_url, to_url: r.to_url, anchor: r.anchor, dofollow: (pv.rel || r.rel || 'follow') === 'follow', rel: pv.rel || r.rel || '', domain_rank: r.authority, dr: r.dr, spam: r.spam_score, last_seen: String(pv.last_seen || '').slice(0, 10) || (e.dfs_lost || {}).last_seen || '', reason: r.lost_reason || reason,
      seo_value: Number(pv.seo_value) || r.seo_value, visits: r.visits, title: pv.page_title || '', important: importantOf({ ...r, seo_value: Number(pv.seo_value) || r.seo_value }) }; });
  const important_lost = lostRows.filter(l => l.important);
  // the DataForSEO-reported losses still unconfirmed are listed as "reported lost — checking"
  const lost = [...lostRows, ...dfsLost.filter(l => !junkSet.has(LK.refKey(l.from_domain)) && !lostRows.some(x => x.from_domain === LK.refKey(l.from_domain))).map(l => ({ ...l, reason: 'reported_lost', pending: true }))];
  // ---------------- reclaim: links pointing to own pages that no longer load (DataForSEO + our own status check of the most-linked pages) ----------------
  const reclaimMap = new Map();
  for (const x of ((one('broken').res || {}).items || [])) { const b = { ...link(x), status: Number(x.url_to_status_code) || null }; if (junkSet.has(LK.refKey(b.from_domain))) continue; const r = reclaimMap.get(b.to_url) || { broken_url: b.to_url, status: b.status, links: 0, domains: new Set(), redirect_to: suggest(b.to_url) }; r.links++; r.domains.add(b.from_domain); reclaimMap.set(b.to_url, r); }   // a farm page linking to a dead page of ours is no reason to write to anyone (P1-2)
  for (const t of vTarget.filter(t => t.broken)) { const r = reclaimMap.get(t.url) || { broken_url: t.url, status: t.status || null, links: 0, domains: new Set(), redirect_to: suggest(t.url) }; r.links = Math.max(r.links, t.referring || 1); for (const l of ledger.filter(l => l.to_url === t.url && !spamSet.has(l.ref_domain))) r.domains.add(l.ref_domain); reclaimMap.set(t.url, r); }
  const reclaim = [...reclaimMap.values()].filter(r => r.links > 0).map(r => ({ ...r, domains: [...r.domains].slice(0, 8) })).sort((a, b) => b.links - a.links).slice(0, 20);
  // ---------------- mentions (checked on the page), list pages, competitor new links, the gap ----------------
  const linking = new Set(liveRows.map(r => r.ref_domain));
  const mentions = [];
  const brandNames = (p.brand_res || []).map(x => String(x).replace(/\\s\+/g, ' ').replace(/\\(.)/g, '$1'));   // TR28-G M31: the names the check searched for (an OCR scan's "deVaicon-" is not your name)
  for (const v of vMention) { if (!v.named || v.verify === 'found' || linking.has(v.ref_domain) || mentions.some(x => x.domain === v.ref_domain) || (v.who !== 'owner' && v.context && !OK.brandIn(v.context, brandNames, p.domain))) continue; mentions.push({ domain: v.ref_domain, url: v.url, title: String(v.title || '').slice(0, 140), source: v.source, date: v.date || '', context: String(v.context || '').slice(0, 300), verified: true, who: v.who === 'owner' ? 'owner' : 'brand', domain_rank: rankOf.get(v.ref_domain) || 0, dr: drOf.get(v.ref_domain) || 0 }); }
  const fetchedMention = new Set(vMention.map(v => v.url));
  for (const mp of (m.mention_pages || []).filter(x => x.source === 'dfs_mention' && !fetchedMention.has(x.url))) { if (linking.has(mp.domain) || mentions.some(x => x.domain === mp.domain)) continue; mentions.push({ domain: mp.domain, url: mp.url, title: mp.title, source: mp.source, verified: false, domain_rank: mp.authority || rankOf.get(mp.domain) || 0, dr: drOf.get(mp.domain) || 0 }); }
  mentions.sort((a, b) => (b.verified - a.verified) || ((b.dr || 0) - (a.dr || 0)) || ((b.domain_rank || 0) - (a.domain_rank || 0)));   // checked on the page first, then by authority
  // R3-P2 (item 3): job boards, spam and link farms leave the mention list itself (they were shown and only refused later, in the Link Builder)
  const mentions_removed = [];
  for (let i = mentions.length - 1; i >= 0; i--) { const why = LBP.mentionJunk(mentions[i], { junk: junkSet, farms: fp }); if (why) { mentions_removed.push({ domain: mentions[i].domain, url: mentions[i].url, why }); mentions.splice(i, 1); } }
  // ---- R2-E2 (round 2 contract 8, MENTIONS): brand mentions found in the last 30 days, with a link to you and without ----
  // Branded web mentions track AI visibility more closely than links do (Ahrefs, 75k brands: 0.66-0.71 against about 0.22, correlational),
  // and the monitor already reads them: news (GDELT, every run), web search, Wikipedia and Hacker News (full runs), and the pages an index
  // reports naming you (full runs), each news / web / index page checked on the page. A mention counts when a run of the last 30 days found
  // it: this run's finds plus the ones earlier snapshots kept (coverage_json.mentions_found, by page address; this run's reading wins). A
  // dated find (a news article, a Hacker News story) counts only when its own date is inside the 30 days. Leaves out a page that is the
  // site's own, an automatic report page, a farm, and an unlinked page whose text around the name is not the name (TR28-G M31). Omitted
  // (undefined) when no mention source ran this run, so "0 mentions" is never said for a week nobody looked.
  const MONTH_DAYS = 30; const nowT = Date.parse(now) || Date.now();
  const inMonth = (d) => { if (!d) return true; const t = Date.parse(String(d).slice(0, 10) + 'T00:00:00Z'); return !Number.isFinite(t) || (nowT - t) / 864e5 <= MONTH_DAYS; };
  const MSRC = { news: 'news', web: 'web', dfs_mention: 'index', wiki: 'wikipedia', hn: 'hacker_news' };
  const ranM = new Set();
  if (Number(((m.sources || {}).news || {}).answered) > 0) ranM.add('news');
  for (const r of sreqs) if (r.site_id === p.site_id) { if (r.kind === 'searx_mention') ranM.add('web'); if (r.kind === 'wiki') ranM.add('wikipedia'); if (r.kind === 'hn') ranM.add('hacker_news'); }
  if (one('mentions').ok) ranM.add('index');
  const junkM = (d) => !d || LK.sameSite(d, p.domain) || LK.isScraper(d) || LK.isAutoReport(d, {}) || junkSet.has(d);
  const foundNow = new Map();
  const putM = (x) => { if (!x.url || junkM(x.domain) || !inMonth(x.date)) return; const k = LK.cleanUrl(x.url); const was = foundNow.get(k); foundNow.set(k, { url: k, domain: x.domain, linked: !!(x.linked || (was && was.linked)), source: x.source, date: x.date || '', found_at: today }); };
  for (const v of vMention) { if (!v.named) continue; const linkedM = v.verify === 'found'; if (!linkedM && v.context && !OK.brandIn(v.context, brandNames, p.domain)) continue; putM({ url: v.url, domain: v.ref_domain, linked: linkedM, source: MSRC[v.source] || 'web', date: v.date || '' }); }
  for (const e of entries) for (const pg of (e.pages || [])) if (pg && (pg.src === 'wiki' || pg.src === 'hn')) putM({ url: pg.url, domain: e.ref_domain, linked: true, source: MSRC[pg.src], date: pg.date || '' });
  const keptM = new Map();
  for (const sn of snaps) { if (sn.site_id !== p.site_id || String(sn.checked_at || '') >= String(now)) continue; let cj = {}; try { cj = typeof sn.coverage_json === 'string' ? JSON.parse(sn.coverage_json || '{}') : (sn.coverage_json || {}); } catch (e) { cj = {}; }
    for (const x of (cj.mentions_found || [])) { if (!x || !x.url || !inMonth(x.found_at) || !inMonth(x.date) || junkM(x.domain)) continue; const was = keptM.get(x.url); if (!was || String(x.found_at) < String(was.found_at)) keptM.set(x.url, { ...x, found_at: was && String(was.found_at) < String(x.found_at) ? was.found_at : x.found_at }); } }
  const monthList = [...keptM.values()].filter(x => !foundNow.has(x.url)).concat([...foundNow.values()].map(x => keptM.has(x.url) ? { ...x, found_at: keptM.get(x.url).found_at } : x))
    .sort((a, b) => String(b.found_at).localeCompare(String(a.found_at))).slice(0, 200);
  const mentions_month = ranM.size ? (() => { const bySrc = {}; for (const k of ranM) bySrc[k] = 0; for (const x of monthList) bySrc[x.source] = (bySrc[x.source] || 0) + 1;
    const linkedN = monthList.filter(x => x.linked).length; return { linked: linkedN, unlinked: monthList.length - linkedN, total: monthList.length, sources: bySrc }; })() : undefined;
  const lists = vList.filter(v => v.verify !== 'gone' && v.verify !== 'error').map(v => ({ domain: v.ref_domain, url: v.url, title: v.title, topic: v.topic, competitors: v.competitors_named || [], named: !!v.named, linked: !!v.linked, domain_rank: rankOf.get(v.ref_domain) || 0, dr: drOf.get(v.ref_domain) || 0 }));
  // D23 (2026-10-11 system review): a competitor's sister domain is never a prospect. Comparing the first label missed clear.in next to
  // cleartax.com, so a shared brand stem of at least 5 characters counts too (clear ~ cleartax), and so does a page that canonicalises or
  // redirects to the competitor (the fetched page's own rel=canonical, which follows redirects). A short label still has to match exactly,
  // so zoho.com and zohoreviews.com stay apart.
  const labelOfD = (d) => String(d || '').toLowerCase().replace(/^www\./, '').split('.')[0].replace(/[^a-z0-9]/g, '');
  const compLabels = (p.competitors || []).map(c => labelOfD(c)).filter(l => l.length >= 4);
  const canonTo = new Map();
  for (const v of [...vLink.values(), ...vMention, ...vList]) { const h = LK.refKey(LK.hostOf(v.canonical || '')); if (h && v.ref_domain && h !== v.ref_domain) canonTo.set(v.ref_domain, h); }
  const sibling = (d) => { const l = labelOfD(d); if (!l) return false;
    if (compLabels.some(c => c === l || (Math.min(c.length, l.length) >= 5 && (c.startsWith(l) || l.startsWith(c))))) return true;
    const to = canonTo.get(LK.refKey(d));
    return !!to && (p.competitors || []).some(c => LK.sameSite(to, String(c).toLowerCase())); };
  const compNew = []; for (const c of get('comp_new')) for (const x of ((c.res || {}).items || [])) { const d = LK.refKey(x.domain_from); if (!d || linking.has(d) || BIG.test(d) || LK.isInfra(d) || LK.isWire(d) || sibling(d) || Number(x.backlink_spam_score) >= 30 || compNew.some(y => y.domain === d)) continue;
    compNew.push({ domain: d, competitor: c.req.competitor, url: x.url_from || '', first_seen: String(x.first_seen || '').slice(0, 10), domain_rank: Number(x.domain_from_rank) || 0, dr: drOf.get(d) || 0, anchor: String(x.anchor || '').slice(0, 100), title: String(x.page_from_title || '').slice(0, 120) }); }
  compNew.sort((a, b) => b.domain_rank - a.domain_rank);
  const ccTld = ({ GB: 'uk' })[p.country_iso] || String(p.country_iso || '').toLowerCase();
  const localOf = (d) => ccTld.length === 2 && ccTld !== 'us' && String(d || '').toLowerCase().endsWith('.' + ccTld) ? 1.25 : 1;   // .ae for a UAE site: a local site is a likelier, more relevant link
  // D23 (2026-10-11 system review): the topic gate on the cold link gap. The Link Builder refuses a prospect under a 25% topic match on
  // the page it fetches (OK.OFF_TOPIC, _outreach_kit.js); the monitor never fetches a gap domain, so the evidence here is the domain's own
  // name, a title we already know for it, and the market's domain ending. A domain passes when a topic word is inside its name
  // (einvoicingnews.com), when a known title matches our topics by 25% or more, or when it is on the market's own domain ending (a .ae
  // site that links to both UAE competitors is relevant to a UAE business even when its name says nothing). Everything else is listed in
  // the link gap with the reason and never stored as a prospect to pitch -- stripe.com, weforum.org and kirkland.com were waiting in the
  // app as prospects after the live run of 2026-10-11.
  const titleOfD = new Map();   // topicText / topicStems are built above, at the footprint gate (G18-1 uses them too)
  const putTitle = (d, t) => { const k = LK.refKey(d); if (k && t && !titleOfD.has(k)) titleOfD.set(k, String(t).slice(0, 200)); };
  for (const r of ledger) putTitle(r.ref_domain, r.page_title);
  for (const x of mentions) putTitle(x.domain, x.title);
  for (const x of lists) putTitle(x.domain, [x.title, x.topic].filter(Boolean).join(' '));
  for (const x of compNew) putTitle(x.domain, [x.title, x.anchor].filter(Boolean).join(' '));
  const onTopic = (d) => {
    if (hostCarriesTopic(d)) return { ok: true, why: 'its name carries your topic' };   // the same name rule G18-1 uses above
    const t = titleOfD.get(LK.refKey(d));
    if (t) { const f = OK.fit(topicText, t); if (f >= OK.OFF_TOPIC) return { ok: true, why: 'its page matches your topics (' + Math.round(100 * f) + '%)' }; }
    if (ccTld.length === 2 && ccTld !== 'us' && String(d || '').toLowerCase().endsWith('.' + ccTld)) return { ok: true, why: 'a site in your market (.' + ccTld + ')' };
    if (RV.marketMedia(d, p.country_iso)) return { ok: true, why: 'a news publisher in your market' };   // C-10: gulfnews.com is a UAE paper, whatever its domain ending
    return { ok: false, why: 'off topic for you: neither its name, its page nor its country ties it to ' + ((p.topics || [])[0] || 'your topics') };
  };
  const gi = greqs.findIndex(g => g.site_id === p.site_id && !g.skip); const G = gi >= 0 ? result(gresps, gi) : null; const competitors = gi >= 0 ? greqs[gi].competitors : p.competitors;
  const freshGap = ((G && G.res && G.res.items) || []).map(it => { const vals = Object.entries(it.domain_intersection || {}); const f = (vals[0] || [])[1] || {};
    return { domain: LK.refKey(String(f.target || '').replace(/^www\./, '')), rank: Number(f.rank) || 0, spam: Number(f.backlinks_spam_score) || 0, links_to: vals.map(([k]) => competitors[Number(k) - 1]).filter(Boolean), backlinks: vals.reduce((s, [, v]) => s + (Number(v.backlinks) || 0), 0), source: 'dfs' }; })
    .filter(g => g.domain && g.spam < 30 && !BIG.test(g.domain) && !LK.isInfra(g.domain) && !LK.isWire(g.domain) && !sibling(g.domain) && !linking.has(g.domain) && g.domain !== p.domain).sort((a, b) => (b.links_to.length - a.links_to.length) || (b.rank - a.rank)).slice(0, 30);
  const ccGap = (m.cc_gap || []).filter(g => !linking.has(g.domain) && !BIG.test(g.domain) && !LK.isInfra(g.domain) && !LK.isWire(g.domain) && !sibling(g.domain) && (spamOfD.get(g.domain) || 0) < 30).map(g => ({ domain: g.domain, rank: rankOf.get(g.domain) || 0, spam: spamOfD.get(g.domain) || 0, links_to: g.links_to, backlinks: 0, cc_rank: g.cc_rank, source: 'cc' }));
  const gapBase = gi >= 0 ? freshGap : (p.stored_gap || []).filter(g => !linking.has(g.domain) && !LK.isWire(g.domain)).map(g => ({ ...g, source: 'dfs' }));
  const gap = [...gapBase]; for (const g of ccGap) { const x = gap.find(y => y.domain === g.domain); if (x) { x.source = 'both'; x.cc_rank = g.cc_rank; x.links_to = [...new Set([...x.links_to, ...g.links_to])]; } else gap.push(g); }
  // R3-P2 (item 5): a gap site counts only when it links to 2+ of your competitors (and not to you); link farms and spam out
  const gap_single = gap.filter(g => !LBP.gapKeep(g)).length;
  for (let i = gap.length - 1; i >= 0; i--) if (!LBP.gapKeep(gap[i]) || junkSet.has(gap[i].domain) || fp.has(gap[i].domain)) gap.splice(i, 1);
  const gapPages = LBP.gapPagesOf(gpreqs.map((r, i) => ({ r, res: gpresps[i] })).filter(o => o.r.site_id === p.site_id).map(o => ({ req: o.r, res: o.res })));
  for (const g of gap) { const pg = gapPages.get(g.domain); if (pg) { g.page_url = pg.url; g.page_competitor = pg.competitor; g.page_title = pg.title; } }
  gap.sort((a, b) => (b.links_to.length - a.links_to.length) || ((b.source === 'both') - (a.source === 'both')) || (b.rank - a.rank) || ((a.cc_rank || 9e9) - (b.cc_rank || 9e9)));
  const weAreAccredited = OK.accredited(p.accreditation);
  for (const g of gap) { const v = onTopic(g.domain); g.off_topic = !v.ok; g.topic_reason = v.why;
    // P34-1 / P34-4 (live 2026-10-12): a government portal, a mailbox provider, a contact database, infrastructure, a statistics page
    // or an accredited-provider list is listed in the gap table and never pitched — a ministry's list is joined by applying or being
    // accredited, not by an e-mail (mof.gov.ae and uae-asp.ae came back as gap prospects carrying a drafted pitch).
    g.no_pitch = OK.noPitch(g.domain, { spam: g.spam, title: titleOfD.get(LK.refKey(g.domain)) || '', accredited: weAreAccredited }); }   // D23 / P34-4: shown in the gap table with the reason, never pitched
  const gap_off_topic = gap.filter(g => g.off_topic).length;
  // C-10 (re-rating 2026-10-17): "sites that just linked to a competitor" pass the same topic gate before they are stored as prospects -
  // marketguest.com ("Questions Before Buying Property in Malaysia") was saved with score 35 and refused by the Link Builder minutes later
  for (const c of compNew) { const v = onTopic(c.domain); c.off_topic = !v.ok; c.topic_reason = v.why; }
  // C-2 (re-rating 2026-10-17): the one rival set - a declared competitor, a business AI recommends instead of you, or a site whose own
  // title or address says it sells your category - is never stored as a prospect to pitch (pactsoft.ae, complyance.io, penieltech.com and
  // halsimplify.com lists and articles were); it is named in the report with the reason
  const RVS = RV.set({ own: p.domain, declared: p.competitors || [], ai: p.ai_rivals || [] });
  const rivalWhy = (d, title, url) => { const e = RVS.of(d); if (e && e.kind === 'business') return e.why || 'a competitor';
    const sells = RV.providerOf({ domain: d, title, url, topics: p.topics || [], services: p.services || [] }); return sells ? 'it sells what you sell: ' + sells : ''; };
  // C-10: each prospect is pointed at OUR page on its topic, or the homepage - never the one asset every prospect got (/dynamics-365-crm-uae for
  // four e-invoicing lists)
  const targetFor = (text) => { let best = null, bf = 0; for (const a of (p.assets || [])) { const f = OK.fit(String(text || ''), String((a && a.title) || '')); if (f > bf) { bf = f; best = a; } }
    return best && bf >= OK.OFF_TOPIC ? best.url : home; };
  // ---------------- coverage: who sees what ----------------
  const srcNow = (r) => r._sources_now || [];
  const per = {}, only = {}; for (const r of liveRows) { const s = srcNow(r); for (const x of s) per[x] = (per[x] || 0) + 1; if (s.length === 1) only[s[0]] = (only[s[0]] || 0) + 1; }
  const gscSet = new Set(liveRows.filter(r => srcNow(r).includes('gsc')).map(r => r.ref_domain));
  const dfsSet = new Set(liveRows.filter(r => srcNow(r).includes('dfs')).map(r => r.ref_domain));
  // ---- B10-1 (2026-10-15, benchmark area 10): how old this view of the web is, per source ----
  // Freshness is one of the three dimensions the rubric names for this area and no report of ours ever stated it. The leaders all
  // publish theirs: Ahrefs updates "every 15-30 minutes" but a COMPLETE refresh "takes about two months", within which "some pages
  // will be updated 60 times, others only once" (https://help.ahrefs.com/en/articles/78052-how-often-is-ahrefs-links-database-updated);
  // Majestic's Fresh Index "contains backlinks we've seen in the past 120 days" and prints its own date range
  // (https://majestic.com/support/glossary); Semrush "keeps its backlink database up-to-date by removing backlinks that haven't
  // been detected in six months" (https://www.semrush.com/blog/biggest-backlink-database-study); Linkody re-checks every monitored
  // link "every 24h" (https://www.linkody.com/en/plans). An index's "live" therefore means "live when it last crawled" - so the age
  // of its last sighting is said out loud, beside the one figure in this report that is a measurement: our own fetch.
  const ageOf = (d) => { const t = Date.parse(String(d || '').slice(0, 10) + 'T00:00:00Z'); return Number.isFinite(t) ? Math.max(0, Math.round((Date.now() - t) / 864e5)) : null; };
  const sorted = (a) => a.filter(x => x != null).sort((x, y) => x - y);
  const median = (a) => a.length ? a[Math.floor((a.length - 1) / 2)] : null;
  const liveSet = new Set(liveRows.map(r => r.ref_domain));
  const idxAges = sorted(entries.filter(e => e.dfs_last_seen && liveSet.has(e.ref_domain)).map(e => ageOf(e.dfs_last_seen)));
  const ownAges = sorted(liveRows.filter(r => r.verify === 'found' && r.verified_at).map(r => ageOf(r.verified_at)));
  const ROLL_WEEKS = 4;   // R2-E2: the same N as Verify Requests (build_monitors.py asserts both files say 4)
  // R2-5 (round 2 review): only the rows Verify Requests can read count (the same filters: not a Wikipedia / Hacker News row, whose own
  // source answers, not a document or media address, not junk); a row whose last attempt was refused (blocked / needs a browser) or failed
  // is said with its own cause, never as "more were due than one run reads"
  const RDOC = /\.(pdf|docx?|xlsx?|pptx?|odt|rtf|zip|rar|7z|gz|csv|mp4|mp3|mov|jpe?g|png|gif|webp|svg)(?:[?#]|$)/i;
  const runSrc = new Map(entries.map(e => [e.ref_domain, e.sources || []]));
  const ownSrc = (r) => { const s = runSrc.get(r.ref_domain) || []; return (s.length && s.every(x => x === 'wiki' || x === 'hn')) || ['en.wikipedia.org', 'news.ycombinator.com'].includes(r.ref_domain) || /wikipedia\.org$/.test(String(r.ref_domain || '')); };
  const rollRows = ledger.filter(r => realOf(r) && r.from_url && /^https?:\/\//i.test(r.from_url) && !RDOC.test(r.from_url) && !ownSrc(r));
  const stale = rollRows.filter(r => { const a = ageOf(r.verified_at); return a == null || a > ROLL_WEEKS * 7; });
  const triedLately = (r) => { const a = ageOf(r.checked_at); return a != null && a <= ROLL_WEEKS * 7; };
  const shutRows = stale.filter(r => r.verify === 'blocked' || r.verify === 'js');
  const failRows = stale.filter(r => r.verify === 'error' && triedLately(r));
  const freshness = {
    own: { checked_this_run: [...vLink.values()].length, median_days: median(ownAges), oldest_days: ownAges.length ? ownAges[ownAges.length - 1] : null, never_checked: liveRows.filter(r => !r.verified_at).length, rows: ownAges.length,
      // R2-E2 (ROLLING VERIFICATION): every real row with a page address is read at least every ROLL_WEEKS weeks (Verify Requests); `overdue`
      // counts the real rows with an address whose last reading is older than that after this run (more were due than one run could read)
      // R2-5: `unreadable` = the site refused automatic visits or needs a browser (tried again every backoff_weeks), `failed` = the page did not
      // answer at our last attempt (tried again within rolling_weeks), `overdue` = the rest, not tried for N weeks (more were due than one run reads)
      rolling_weeks: ROLL_WEEKS, backoff_weeks: 2 * ROLL_WEEKS, rolling_rows: rollRows.length, overdue: stale.length - shutRows.length - failRows.length, unreadable: shutRows.length, failed: failRows.length, located },
    index: { rows: idxAges.length, newest_days: idxAges.length ? idxAges[0] : null, median_days: median(idxAges), oldest_days: idxAges.length ? idxAges[idxAges.length - 1] : null },
    gsc_days: ageOf((((m.sources || {}).gsc) || {}).uploaded_at), cc_release: String((((m.sources || {}).cc) || {}).release || ''), cc_days: ageOf((((m.sources || {}).cc) || {}).checked_at) };
  // ---- B10-2: live precision, measured by us, with a refusal path ----
  // Criterion 4B.2 asks for ">= 90% of links reported live are live", checked by our own re-crawl. Nothing computed it: the report
  // printed "Checked on the page 1" beside "18 checked this run" (exec 529, 2026-10-13) - two different denominators and no rate at
  // all - while `coverage.blocked` was computed and shown to nobody. A page behind a bot wall, a JavaScript-only page or a fetch
  // error proves nothing either way and is counted on neither side, the same exclusion Linkody makes in its own study ("crawl
  // errors (13%) are excluded", https://blog.linkody.com/seo/link-building-statistics-2026-2). Under CHECK_MIN readable checks
  // there is NO rate: 100% measured on one link is not a measurement.
  const CHECK_MIN = 5;
  const READ_OK = ['found', 'missing', 'gone'];
  const readOf = (r) => { const v = vLink.get(r.ref_domain); return v && READ_OK.indexOf(v.verify) >= 0 ? v : null; };
  const unread_by = {}; for (const v of vLink.values()) if (READ_OK.indexOf(v.verify) < 0) unread_by[v.verify || 'unchecked'] = (unread_by[v.verify || 'unchecked'] || 0) + 1;
  const readRows = ledger.filter(r => r.kind === 'web' && readOf(r));
  const idxRows = readRows.filter(r => (r._sources_now || []).indexOf('dfs') >= 0);
  const rateOf = (rows) => rows.length >= CHECK_MIN ? Math.round(100 * rows.filter(r => readOf(r).verify === 'found').length / rows.length) : null;
  const linkCheck = { fetched: [...vLink.values()].length, read: readRows.length, unread: Object.keys(unread_by).reduce((s, k) => s + unread_by[k], 0), unread_by, min_sample: CHECK_MIN,
    found: readRows.filter(r => readOf(r).verify === 'found').length, precision: rateOf(readRows),
    index_read: idxRows.length, index_live: idxRows.filter(r => readOf(r).verify === 'found').length, index_precision: rateOf(idxRows) };
  const coverage = { union: liveRows.length, social: ledger.filter(r => r.status !== 'lost' && r.kind === 'social').length, per_source: per, only_in: only, dfs_share: liveRows.length ? Math.round(100 * dfsSet.size / liveRows.length) : 0,
    freshness, check: linkCheck,
    gsc_sample: gscSet.size, dfs_sees_google: gscSet.size ? Math.round(100 * [...gscSet].filter(d => dfsSet.has(d)).length / gscSet.size) : null, all_see_google: gscSet.size ? Math.round(100 * [...gscSet].filter(d => srcNow(liveRows.find(r => r.ref_domain === d)).length > 1).length / gscSet.size) : null,
    real_domains, raw_domains, unverified: unverified_domains, mentions_found: monthList, mentions_month,   // R2-E2: the 30-day list travels in the snapshot's coverage_json
    verified: liveRows.filter(r => r.verify === 'found').length, checked_now: [...vLink.values()].length, blocked: [...vLink.values()].filter(v => v.verify === 'blocked' || v.verify === 'js').length, status: m.sources || {}, dr_auth_failed: dreqs.some(r => r.site_id === p.site_id && !r.skip) ? dr_auth_failed : null };   // FX-E (R-10): null = Ahrefs not asked this run
  // ---------------- anchors, pages, values ----------------
  // B10-3 (2026-10-15, benchmark area 10): the two halves of the anchor block were computed on different sets - the percentages
  // over the ledger, the table straight out of the index - so a link farm's anchor ("High Quality Dofollow Backlinks DA 50 PA 40
  // Premium PBN Network Service", 17 referring domains, exec 564, 2026-10-14) was printed inside a table whose own percentages had
  // excluded it. One set for both now: the farms are out of the distribution and counted beside it, and every row of the table says
  // whether it is one. The ">30% keyword anchors" rule of thumb under it was an unsourced constant; it now carries the only measured
  // distribution we could open, so the customer compares against a real population instead of a number we invented.
  const ANCHOR_BASE = { source: 'Linkody, 865,000 monitored backlinks, June 2026', url: 'https://blog.linkody.com/seo/link-building-statistics-2026-2',
    money: 56, brand: 18, url: 15, image_or_empty: 10, generic: 1 };
  const normA = (a) => String(a || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const cleanAnchors = liveRows.filter(r => !spamSet.has(r.ref_domain));
  const farmAnchors = new Set(ledger.filter(r => spamSet.has(r.ref_domain)).map(r => normA(r.anchor)).filter(Boolean));
  const kinds = {}; for (const r of cleanAnchors) kinds[r.anchor_kind] = (kinds[r.anchor_kind] || 0) + 1;
  // R92 part 1 (2026-10-16, re-rating defect C-16): the table listed the farm anchors ("High Quality Dofollow Backlinks DA 50 PA 40
  // Premium PBN Network Service techand." 17 referring domains, exec 626) under a sentence saying the farms were "left out of both the
  // percentages and the table below". Two populations, one sentence: the percentages are our own check's live referring sites, the
  // table is the link index's anchor list. The table keeps the farm anchors MARKED (B10-3: shown for what they are), and what it marks
  // is counted in the table's own unit — anchors and the referring domains the index gives them — so the sentence can say so.
  const idxAnchors = ((one('anchors').res || {}).items || []).map(a => ({ anchor: String(a.anchor || '').slice(0, 80), referring_domains: Number(a.referring_domains) || 0, backlinks: Number(a.backlinks) || 0, kind: LK.anchorKind(a.anchor, p.domain, brands), farm: farmAnchors.has(normA(a.anchor)) }));
  // R3-P4 (item 10): the mix of the live links' text in five groups (brand, domain, page title, generic, exact keyword; plus other and image),
  // each exact keyword's share of the referring sites, and a plain note when the sample is small (BLA, v5/code/_bl_anchor.js). The limit is the
  // site's own setting, applied by the app (default 10%); the report uses the default.
  const blaCtx = { domain: p.domain, brands, titles: BLA.titleSet(all('Load Pages (BL)').filter(x => x && x.site_id === p.site_id), [p.business_name, ...brands, String(p.domain || '').split('.')[0]]),
    keywords: BLA.keywordMap(p.anchor_keywords || []) };
  const mix = BLA.mix(cleanAnchors.filter(r => r.kind === 'web' || !r.kind), blaCtx);
  const anchors = { kinds, mix, set_aside: liveRows.length - cleanAnchors.length, checked_sites: cleanAnchors.length, base: ANCHOR_BASE,
    top: idxAnchors.slice(0, 15),
    top_farm: { anchors: idxAnchors.slice(0, 10).filter(a => a.farm).length, referring_domains: idxAnchors.slice(0, 10).filter(a => a.farm).reduce((n, a) => n + a.referring_domains, 0) } };   // over the 10 rows the report prints
  const pages = ((one('pages').res || {}).items || []).slice(0, 15).map(x => ({ url: x.page, referring_domains: Number((x.page_summary || {}).referring_domains) || 0, backlinks: Number((x.page_summary || {}).backlinks) || 0, status: (vTarget.find(t => t.url === x.page) || {}).status || Number(x.status_code) || null }));
  // G18-1: a link a cap has written off (link farm, search-results page) is never one of the site's "best links" for SEO, whatever is left
  // of its score — a capped 5 above nothing is still nothing. Referral keeps every row: the visits it sends are measured, not judged.
  const CAPPED = ['spam', 'scraper'];
  const by = (k, seo) => [...liveRows].filter(r => !(seo && CAPPED.includes(r.link_type))).sort((a, b) => b[k] - a[k]).filter(r => r[k] > 0).slice(0, 10).map(r => ({ ref_domain: r.ref_domain, from_url: r.from_url, value: r[k], link_type: r.link_type, visits: r.visits }));
  const values = { best_seo: by('seo_value', true), best_referral: by('referral_value'), best_brand: by('brand_value', true) };
  const best_links = liveRows.filter(r => r.seo_value >= 50 && !['spam', 'scraper'].includes(r.link_type)).length;   // 188
  const referral = { visits: liveRows.reduce((s, r) => s + (Number(r.visits) || 0), 0), visits_28d: liveRows.reduce((s, r) => s + (Number(r.visits_28d) || 0), 0), key_events: liveRows.reduce((s, r) => s + (Number(r.key_events) || 0), 0) };
  // ---------------- alerts ----------------
  const prev = p.previous; const alerts = [];
  // ---- BL-C: weekly live-link monitoring. A link we won or one of the best links that is lost, turns nofollow / sponsored / ugc, gets
  // noindex or now redirects to another site raises its own alert, with the site, the page and the change (callback `link_alerts` and each
  // alert item carries { domain, url, change }) ----
  const link_alerts = [];
  for (const w of watched) { const r = w.row, pv = w.pv, v = w.v; if (['spam', 'scraper'].includes(r.link_type)) continue;
    const who = (w.won ? 'A link you won' : 'One of your best links') + ' (' + r.ref_domain + ')'; const url = (v && v.url) || r.from_url || '';
    const add = (change, level, text) => link_alerts.push({ domain: r.ref_domain, url, change, level, won: w.won, text });
    if (r.status === 'lost' && pv.status !== 'lost') add('lost', 'high', who + ' is lost (' + ({ link_removed: 'link removed', page_gone: 'page gone', domain_gone: 'site gone', redirected_away: 'the page now sends visitors to another site', not_seen: 'not seen by any index for 4 months and not on the page', target_gone: 'your page it pointed to answers 404: add a redirect' }[r.lost_reason] || 'checked twice and not found') + ').');
    else if (v && v.verify === 'redirected_away' && pv.verify !== 'redirected_away' && pv.status !== 'lost') add('redirected_away', 'high', who + ': the page now sends visitors to another site (' + LK.hostOf(v.redirect_to || '') + '), so the link is not there. We check it again next week.');   // FX-E (review R-2): only on the change (the last read was not a redirect away and the row is not already lost), never every week
    else if (v && v.verify === 'found' && pv.verify === 'found' && (pv.rel || 'follow') === 'follow' && ['nofollow', 'sponsored', 'ugc'].includes(v.rel)) add(v.rel, 'medium', who + ' is now marked ' + v.rel + ': it passes little in search.');
    else if (v && v.verify === 'found' && pv.verify === 'found' && !(pv.noindex === true || pv.noindex === 'true') && v.noindex) add('noindex', 'medium', who + ': the page is now hidden from search engines (noindex).'); }
  const alerted = new Set(link_alerts.map(a => a.domain));
  for (const a of link_alerts) alerts.push({ level: a.level, text: a.text, domain: a.domain, url: a.url, change: a.change });
  // ---- B-L5 (2026-10-15, INVARIANTS rule 1, lineage_lint.py "like_for_like"): two snapshots are compared only when they were
  // built the same way. R20's shape on a different figure: a free_only check reads the free sources and our own fetch of every
  // page and buys NOTHING from DataForSEO, so its link count, its spam score and its union of referring sites come from a
  // different set of sources than a paid run's. Subtracting one from the other measures the source set, not the link profile.
  // The second half is R19's: the spam score is the share of the INDEX's links judged spammy, so when the index's own link count
  // moves more than 20% between the two snapshots a 15-point move is the recrawl, not the site. Neither case is hidden: the
  // reason goes into `not_compared`, which the snapshot carries and the report prints where the change would have been.
  const SNAP_SOURCES = { free: 'the free sources only (no DataForSEO)', all: 'every source (DataForSEO and the free ones)' };
  // a snapshot whose mode nobody recorded is NOT assumed to be a paid one: the guard refuses it and says so, which is the whole
  // point — `mine.find(x => x.mode !== 'free')` in BL Plan reads an empty mode as paid, and that is how an unlike snapshot got in.
  const sourceSetOf = (m) => { const v = String(m || '').toLowerCase().trim(); return !v ? '' : (v === 'free' ? 'free' : 'all'); };
  const sameSources = prev ? RT.likeForLike(sourceSetOf(p.mode), sourceSetOf(prev.mode), { labels: SNAP_SOURCES, what: 'the two snapshots' }) : null;
  const sameIndex = prev ? RT.comparable(summary.backlinks, prev.backlinks, { unit: 'links in the index' }) : null;
  const sameUnion = prev ? RT.likeForLike(sourceSetOf(p.mode), sourceSetOf(prev.union_mode || prev.mode), { labels: SNAP_SOURCES, what: 'the two counts of referring sites' }) : null;
  const not_compared = [];
  const spamLike = !!(prev && summary.available && sameSources.comparable && sameIndex.comparable);
  if (prev && summary.available && prev.spam_score && !spamLike) not_compared.push('Link spam score (' + prev.spam_score + ' then, ' + summary.spam_score + ' now): ' + (sameSources.comparable ? sameIndex.why : sameSources.why) + '.');
  const REASON = { link_removed: 'link removed', page_gone: 'page gone', domain_gone: 'site gone', redirected_away: 'the page now sends visitors to another site', target_gone: 'your page it pointed to is gone: add a redirect', not_seen: 'no index has seen it for 4 months, and it was not on the page when we last read it' };
  const actionable = important_lost.filter(l => l.reason !== 'domain_gone' && !alerted.has(l.from_domain)), siteGone = important_lost.filter(l => l.reason === 'domain_gone');
  if (actionable.length) alerts.push({ level: 'high', text: actionable.length + ' important link(s) lost (checked twice): ' + actionable.slice(0, 3).map(l => l.from_domain + ' (' + (REASON[l.reason] || l.reason) + ')').join(', ') + '.' });
  if (siteGone.length) alerts.push({ level: 'low', text: siteGone.length + ' linking site(s) no longer exist (' + siteGone.slice(0, 3).map(l => l.from_domain).join(', ') + '): those links cannot be won back.' });
  const relOther = relChanged.filter(r => !alerted.has(r.ref_domain));
  if (relOther.length) alerts.push({ level: 'medium', text: relOther.length + ' valuable link(s) changed: ' + relOther.slice(0, 3).map(r => r.ref_domain + ' is now ' + r.rel).join(', ') + '.' });
  if (spammy.length >= 3) alerts.push({ level: 'medium', text: spammy.length + ' new spammy links (PBN / link-farm pages) since ' + p.since.slice(0, 10) + '. Google ignores most of them; nothing to do unless you get a manual action.' });
  const newMoney = ledger.filter(r => r._new && r.anchor_kind === 'money' && (r.spam_score >= 30 || (r.relevance !== '' && r.relevance < 0.34)));
  if (newMoney.length >= 10) alerts.push({ level: 'medium', text: newMoney.length + ' new off-topic links with keyword anchors at once — a possible negative-SEO pattern. Keep watching; disavow only if a manual action follows.' });
  if (spamLike && prev.spam_score && summary.spam_score - prev.spam_score >= 15) alerts.push({ level: 'medium', text: 'Link spam score rose from ' + prev.spam_score + ' to ' + summary.spam_score + ' (both checks read ' + SNAP_SOURCES[sourceSetOf(p.mode)] + ', over ' + prev.backlinks + ' and ' + summary.backlinks + ' links).' });
  // the drop alert counts real referring sites only: a link-farm cluster leaving is not a loss (P1-2). The stored union counted the farms, so
  // the farm pages that were live at the last check are taken off it too; the alert says so when any were.
  const farmLiveNow = ledger.filter(r => spamSet.has(r.ref_domain) && r.kind === 'web' && r.status !== 'lost').length;
  const farmLivePrev = ledger.filter(r => spamSet.has(r.ref_domain) && r.kind === 'web' && !r._new && r._prev_status !== 'lost').length;
  // R3P1: a link to our page that is gone still stands (the fix is the redirect), so it counts. R3-12 (review of round 3): farms are taken off
  // BEFORE it is added: the clean count is one filter over the live and target_gone rows, never a farm (the footprint gate's spam label)
  const farmOf = (r) => spamSet.has(r.ref_domain) || fp.has(r.ref_domain);
  const tgtGone = ledger.filter(r => r.status === 'lost' && r.lost_reason === 'target_gone' && r.kind === 'web' && !farmOf(r)).length;
  const cleanNow = liveRows.filter(r => !farmOf(r)).length + tgtGone, cleanPrev = Math.max(0, (prev ? Number(prev.union_domains) || 0 : 0) - farmLivePrev);
  if (prev && !sameUnion.comparable && cleanPrev >= 10) not_compared.push('Referring sites (' + cleanPrev + ' then, ' + cleanNow + ' now): ' + sameUnion.why + '.');
  if (prev && sameUnion.comparable && cleanPrev >= 10 && cleanNow < cleanPrev * 0.9) alerts.push({ level: 'medium', text: 'Referring sites (all sources) fell from ' + cleanPrev + ' to ' + cleanNow + '.' + (farmLivePrev || farmLiveNow ? ' (Link-farm pages are not counted.)' : '') });
  else if (prev && sameSources.comparable && !prev.union_domains && summary.available && prev.referring_domains >= 10 && summary.referring_domains < prev.referring_domains * 0.9) alerts.push({ level: 'medium', text: 'Referring domains fell from ' + prev.referring_domains + ' to ' + summary.referring_domains + '.' });
  const atRiskOut = atRisk.filter(({ e }) => !junkSet.has(e.ref_domain));   // a link-farm page is never "at risk": there is nothing to win back (D3)
  const riskImportant = atRiskOut.filter(({ e }) => { const r = ledger.find(x => x.ref_domain === e.ref_domain) || {}; return importantOf(e.prev ? { ...r, seo_value: Number(e.prev.seo_value) || r.seo_value } : r); });
  if (riskImportant.length) alerts.push({ level: 'low', text: riskImportant.length + ' valuable link(s) not found on their page this week (' + riskImportant.slice(0, 3).map(x => x.e.ref_domain).join(', ') + '); checked again next week before calling them lost.' });
  if (reclaim.length) alerts.push({ level: 'low', text: reclaim.reduce((s, r) => s + r.links, 0) + ' link(s) point to ' + reclaim.length + ' broken page(s): redirect them to keep the value.' });
  if (farms.length >= 3) alerts.push({ level: 'low', text: farms.length + ' link(s) from link farms / PBN pages set aside (no value, on the disavow candidates for review): ' + farms.slice(0, 3).map(f => f.ref_domain).join(', ') + (farms.length > 3 ? ' …' : '') + '. Google ignores them unless you get a manual action.' });
  const deliver = p.mode === 'full' || p.on_demand || alerts.some(a => a.level === 'high' || a.level === 'medium');
  // disavow candidates (review only: Google ignores most spam; disavow only for a manual action or a paid-link pattern you did not create)
  const disavow = [...new Set([...spammy.filter(x => x.spam >= 60 || SPAM_WORDS.test(x.anchor + ' ' + x.title)).map(x => LK.refKey(x.from_domain)), ...ledger.filter(r => r.link_type === 'spam').map(r => r.ref_domain)])];   // the whole cluster, live or gone (D3)
  disavow.splice(0, disavow.length, ...disavow.filter(d => d && /\./.test(d) && !LK.isSuffix(d)));   // RV-8 (2026-10-21): never `domain:us.com` (a stored ref_domain from before the suffix fix, or any other suffix on its own)
  const disavow_text = disavow.length ? '# Disavow candidates for ' + p.domain + ' (' + today + ')\n# Review before uploading at https://search.google.com/search-console/disavow-links — Google ignores most spam links on its own;\n# disavow only for a manual action or a clear paid-link pattern you did not create.\n' + disavow.map(d => 'domain:' + d).join('\n') + '\n' : '';
  // ---------------- prospects: value x likelihood ----------------
  // R3-P1 (round 3, spec item 2): a pitch to ask for a link back for EVERY real link that was taken out (their page answers, our link is no longer
  // on it), not only the "important" ones: devaicon.com's three were all below the bar, so nobody was ever asked. The important ones keep the
  // lost score; the others score low (at most 25), so they never push a better pitch out. Never a farm, an automatic page, a job listing, a
  // profile or a code host (LK.junkLink), never the client's own or sister site. The page we ask for is our page as before, or, when that page
  // is gone, the page the redirect to add sends it to (reclaim). Their page gone, their site down: no pitch here (the app's Lost row offers
  // "Ask where it moved" or "Dismiss" on demand).
  const redirOf = new Map(reclaim.map(r => [tKey(r.broken_url), r.redirect_to]));
  const lostAsks = ledger.filter(r => r.status === 'lost' && r.lost_reason === 'link_removed' && r.kind === 'web' && r.from_url && !junkSet.has(r.ref_domain) && !isSister(r) && !LK.junkLink(r, { farms: fp }))
    .map(r => { const imp = importantOf(r); const base = scoreOf('lost', { authority: r.authority, dr: r.dr }); const to = redirOf.get(tKey(r.to_url)) || r.to_url;
      return { prospect_domain: r.ref_domain, type: 'lost', origin: 'check', rank: r.authority, spam_score: r.spam_score, score: imp ? base : Math.min(25, Math.round(base * 0.4)), detail: 'link removed: linked to ' + pathOf(r.to_url) + ' from ' + r.from_url + (r.last_seen ? ' until ' + String(r.last_seen).slice(0, 10) : '') + (r.anchor ? ' ("' + String(r.anchor).slice(0, 60) + '")' : ''), source_url: r.from_url, target_url: to }; });
  const target0 = home;   // C-10: no prospect is pointed at the first asset by default any more (targetFor, above)
  const candidates = [
    ...lostAsks,
    ...reclaim.flatMap(r => r.domains.slice(0, 3).map(d => ({ prospect_domain: d, type: 'reclaim', origin: 'check', rank: 0, spam_score: 0, score: scoreOf('reclaim', ledger.find(x => x.ref_domain === d) || {}), detail: 'Links to ' + pathOf(r.broken_url) + ' (HTTP ' + (r.status || 'error') + '): 301-redirect it to ' + pathOf(r.redirect_to), source_url: '', target_url: r.redirect_to }))),
    ...mentions.slice(0, 12).map(x => ({ prospect_domain: x.domain, type: 'mention', origin: x.source, rank: x.domain_rank, spam_score: 0, score: scoreOf('mention', { authority: x.domain_rank, dr: x.dr }, x.verified ? 1 : 0.8), detail: 'Mentions you without a link' + (x.verified ? ' (checked on the page)' : '') + ': ' + x.title, source_url: x.url, target_url: home })),
    ...lists.filter(l => !l.named && l.competitors.length).slice(0, 8).map(l => ({ prospect_domain: l.domain, type: 'list', origin: 'web', rank: l.domain_rank, spam_score: 0, score: scoreOf('list', { authority: l.domain_rank, dr: l.dr }, (1 + 0.15 * (l.competitors.length - 1)) * localOf(l.domain)), detail: '"' + String(l.title).slice(0, 90) + '" lists ' + l.competitors.join(', ') + ', not you', source_url: l.url, target_url: targetFor([l.title, l.topic].filter(Boolean).join(' ')) })),
    ...lists.filter(l => l.named && !l.linked).slice(0, 4).map(l => ({ prospect_domain: l.domain, type: 'mention', origin: 'web', rank: l.domain_rank, spam_score: 0, score: scoreOf('mention', { authority: l.domain_rank, dr: l.dr }), detail: 'Lists you without a link: ' + String(l.title).slice(0, 100), source_url: l.url, target_url: home })),
    ...compNew.filter(c => !c.off_topic).slice(0, 10).map(c => ({ prospect_domain: c.domain, type: 'comp_new', origin: 'dfs', rank: c.domain_rank, spam_score: 0, score: scoreOf('comp_new', { authority: c.domain_rank, dr: c.dr }, localOf(c.domain)), detail: 'Linked to ' + c.competitor + ' on ' + c.first_seen + (c.title ? ': ' + c.title : ''), source_url: c.url, target_url: targetFor([c.title, c.anchor].filter(Boolean).join(' ')) })),
    ...gap.filter(g => !g.off_topic && !g.no_pitch && (g.source !== 'cc' ? gi >= 0 : true)).slice(0, 25).map(g => ({ prospect_domain: g.domain, type: 'gap', origin: g.source, rank: g.rank, spam_score: g.spam, score: scoreOf('gap', { authority: g.rank, dr: drOf.get(g.domain) || 0, cc_rank: g.cc_rank }, (1 + 0.6 * (g.links_to.length - 1)) * localOf(g.domain)),   /* links to several competitors: the strongest intent signal; on the market's own domain ending: more relevant */ detail: 'Links to ' + g.links_to.join(', ') + (g.backlinks ? ' (' + g.backlinks + ' links)' : '') + ', not to you' + (g.source === 'cc' ? ' (Common Crawl)' : ''), source_url: g.page_url || '', target_url: targetFor(titleOfD.get(LK.refKey(g.domain)) || '') }))];
  // C-2: the rival gate on everything we would pitch (a lost link and a reclaim are our own links: never refused here)
  const rival_refused = [];
  for (let i = candidates.length - 1; i >= 0; i--) { const c = candidates[i]; if (['lost', 'reclaim'].includes(c.type)) continue;
    const why = rivalWhy(c.prospect_domain, String(c.detail || ''), c.source_url); if (why) { rival_refused.push({ domain: c.prospect_domain, type: c.type, why: why.slice(0, 200) }); candidates.splice(i, 1); } }
  // R3-P2 (item 5): each gap row says why it will not be pitched, when it will not (off topic, nobody to pitch, a rival)
  for (const g of gap) { const rv = rival_refused.find(x => x.type === 'gap' && x.domain === g.domain); g.refused = g.off_topic ? String(g.topic_reason || 'off topic for you') : g.no_pitch ? String(g.no_pitch) : rv ? rv.why : ''; }
  const ledger_rows = ledger.map(({ visits_28d, _prev_status, _new, _dfs_new, _sources_now, _found_new, _url, ...r }) => r);
  const new_links = [...news.map(n => ({ ...n, verified: (vLink.get(LK.refKey(n.from_domain)) || {}).verify || '' })),
    ...ledger.filter(r => r._new && !r._dfs_new && r.kind === 'web' && r.status !== 'lost').map(r => ({ from_domain: r.ref_domain, from_url: r.from_url, to_url: r.to_url, anchor: r.anchor, dofollow: r.rel === 'follow', rel: r.rel || '', domain_rank: r.authority, dr: r.dr, page_rank: 0, spam: r.spam_score, first_seen: r.first_seen, last_seen: r.last_seen, title: r.page_title, spammy: r.link_type === 'spam', sources: r.sources, verified: r.verify }))]
    .filter((x, i, a) => a.findIndex(y => LK.refKey(y.from_domain) === LK.refKey(x.from_domain)) === i);
  return { json: { ...p, competitors, summary, lost, important_lost, new_links, spammy, reclaim, refdomains: [...linking].slice(0, 2000), timeseries: ts, mentions, gap, gap_off_topic, gap_stored: gi < 0 && gapBase.length > 0, gap_checked: gi < 0 ? ((p.stored_gap || [])[0] || {}).last_seen || '' : p.checked_at.slice(0, 10),
    lists, comp_new: compNew.slice(0, 20), mentions_removed: mentions_removed.slice(0, 30), gap_single, coverage, anchors, pages, values, best_links, referral, dormant: dormant.slice(0, 25), wins: wins.filter(w => !spamSet.has(w.ref_domain)), at_risk: atRiskOut.map(({ e, v }) => ({ ref_domain: e.ref_domain, url: v.url, verify: v.verify })), rel_changed: relChanged.filter(r => !spamSet.has(r.ref_domain)), farms, dr_enabled: drOf.size > 0, dr_error, dr_auth_failed,
    ledger_rows, landing, alerts, link_alerts, real_domains, raw_domains, unverified_domains, mentions_month, not_compared, deliver, disavow_text, candidates, rival_refused, gap_error: G && !G.ok ? G.error : null, cost_usd: +cost.toFixed(4) } };
});
