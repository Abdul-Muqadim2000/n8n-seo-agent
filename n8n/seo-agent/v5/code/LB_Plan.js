// Link Builder plan (v4.13, LINK_BUILDER_SPEC.md; weekly in each website's own cycle, after the Backlink Monitor and AI Growth, or on demand): per site with the Link
// Builder on, what to look for this week — journalist requests (weekly), resource pages, the listings checklist, our old URLs in the Wayback
// Machine, podcast shows that take guests on the site's topics (L5) and competitors' broken backlinks and most-linked pages (L6)
// (monthly: every ~25 days, kept in seo_cache linkbld:<site>), the prospects to qualify — and what
// the pitches need: topics, competitors, the business profile (signature), our pages with their position and links (which page to point to).
// On demand with free_only: no DataForSEO, no Claude ($0).
// 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §4.4 / §4.8): a cycle run (`trigger: 'cycle'`) is a scheduled run for one site; the monthly sources keep
// their rolling 25 days (per site already), and "pitches per page this month" counts the website's own month (its time zone, seo_cycles.tz).
/*__MONITOR_SITES__*/
/*__COUNTRIES__*/
/*__LINK_KIT__*/
/*__SITE_MODEL__*/
/*__RIVALS__*/
/*__FIT_GATE__*/
/*__LB_BRAND__*/
/*__LB_PITCH__*/
const CONFIG = { max_sites_per_run: 15, sequences_per_week: 10, monthly_days: 25, qualify_per_week: 25 };
const { list, on_demand, want, total, cycle, cycle_why } = monitorSites('links');   // `trigger` comes from the shared snippet
if (!list.length) return [{ json: { nothing_to_do: true, cycle, reason: cycle ? (cycle_why || 'nothing to run for this cycle') : on_demand ? 'no site matches "' + want + '"' : (total ? 'the Link Builder is switched off for every site' : 'no sites yet') } }];
const cycleRows = rowsOf('Load Cycles');   // 2026-10-19: each website's time zone
const prospects = rowsOf('Load Link Prospects'), outreach = rowsOf('Load Link Outreach'), ladders = rowsOf('Load Ladders'), logs = rowsOf('Load Content Log'), snaps = rowsOf('Load Backlink Snapshots');
const profiles = rowsOf('Load Profiles'), cache = rowsOf('Load Cache (Links)'), targets = rowsOf('Load AI Targets'), ledger = rowsOf('Load Backlinks'), queries = rowsOf('Load Query History'), ranks = rowsOf('Load Rank History');
// R93 (2026-10-16, re-rating 2026-10-15): the site's page inventory (seo_pages: each page's real <title> / H1). A target page used to be named
// by the first Search Console query of the page — 13 of 16 targets in exec 628 had a query as their "title", so the writer's anchor hint
// "title" meant an exact-match keyword link, against the product's own "brand / title / URL, never a keyword" rule.
const invRows = rowsOf('Load Pages (LB)').filter(r => r.url);
// CR17-E (client report 2026-11-17, C4d; build section 195): Index coverage's own read of each address (the final address after redirects,
// noindex), so a pitch is never aimed at a redirect, a 404 or a noindex page, and the whole inventory can be a target
const idxRows = rowsOf('Load Index Pages (LB)').filter(r => r.url);
const now = new Date(); const iso = now.toISOString();
const parse = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
const countryOf = (code) => { const e = Object.entries(typeof COUNTRIES === 'object' ? COUNTRIES : {}).find(([, c]) => Number(c.code) === Number(code)); return e ? { name: e[0], iso: String(e[1].iso || '').toUpperCase() } : { name: '', iso: '' }; };
const STOP = /^(the|and|for|with|from|your|our|best|top|how|what|why|guide|services?|company|solutions?|in|of|to|a|an|uae|dubai|near|me)$/i;
const days = (d) => d ? (now.getTime() - new Date(d).getTime()) / 864e5 : 1e9;
const pathKey = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
return list.slice(0, CONFIG.max_sites_per_run).map(s => {
  // R3-P2 (contract 9, PITCH ON DEMAND): a person pressed "Make a pitch" for ONE prospect: read, qualify and draft only that one, nothing else
  // is searched (no journalist requests, listings, Wayback, podcasts or DataForSEO), one writer job at most, and nothing is ever sent
  const only = on_demand ? LBP.onlyOf(trigger) : null;
  const free_only = !only && on_demand && /^(true|1|yes|on)$/i.test(String(trigger.free_only ?? ''));
  const st = parse((cache.find(c => c.key === 'linkbld:' + s.site_id) || {}).value, {}) || {};
  const due = (k) => on_demand || days(st[k]) >= CONFIG.monthly_days;
  const lastFull = snaps.filter(x => x.site_id === s.site_id && x.mode === 'full').sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)))[0];
  const kept = lastFull ? (parse(lastFull.competitors_json, []) || []).map(c => c.domain).filter(Boolean) : [];
  const competitors = (s.settings.competitors.length ? s.settings.competitors : kept).slice(0, 3);
  // R4 (2026-10-13): who the site actually competes with in the results, read from the rank checks of the last 90 days
  // (seo_rank_history.competitors_json, written by _rank_serp.js: `above` = the domains ahead of us, `competitors` = the top 10). Only the
  // qualification gate uses this list; the pitches still name the up-to-3 declared competitors.
  // R21 (2026-10-14): the host the results page showed is kept, but the list is keyed on the REGISTRABLE domain - ae.invoiceq.com ranked
  // above us for "peppol uae" and invoiceq.com was pitched anyway. And a row whose competitors_json was cut to the column limit mid-JSON
  // (RS.pack truncates an over-long snapshot) is still read: the hosts and their positions are picked out of the text that is there.
  const rivalHosts = (raw) => {
    const c = parse(raw, null);
    if (c && typeof c === 'object') return [...(c.above || []), ...(c.competitors || [])]
      .map(x => ({ host: String((x && (x.d || x.domain)) || ''), position: Number(x && (x.p || x.position)) || 0 }));
    return [...String(raw || '').matchAll(/"(?:d|domain)"\s*:\s*"([^"]+)"(?:\s*,\s*"(?:p|position)"\s*:\s*(\d+))?/g)]
      .map(m => ({ host: m[1], position: Number(m[2]) || 0 }));
  };
  // CR17-F (2026-11-17, client report C5, section 196): a site that outranks the client is a rival only when its ONE role (CMP.role, with the
  // client's own services and choices) is `competitor`: clutch.co, edx.org, github.com, linkedin.com and the platform the client builds on rank
  // for its searches and compete for none of its customers. The rows keep their role, so the reason a prospect is left out names it.
  const roleCtx = { own_domain: s.domain, services: SM.services(SM.stored(s) || { domain: s.domain, canonical_host: s.domain }), not_competitors: s.settings.not_competitors || [], declared: s.settings.competitors || [] };
  const serp_rivals = (() => {
    const cut = new Date(Date.now() - 90 * 864e5).toISOString(); const byDom = new Map();
    for (const h of ranks.filter(r => normD(r.domain) === s.domain && String(r.checked_at || '') >= cut)) {
      for (const x of rivalHosts(h.competitors_json)) {
        const host = String(x.host || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
        const dom = LK.regDomain(host); const pos = Number(x.position) || 0;
        if (!host || !dom || dom === LK.regDomain(s.domain) || !/\./.test(dom)) continue;
        if (CMP.role(host, roleCtx).role !== 'competitor') continue;   // CR17-F: never a directory, a platform, a software maker or the platform you build on
        const was = byDom.get(dom);
        if (!was || (pos > 0 && (!was.position || pos < was.position))) byDom.set(dom, { domain: dom, host, position: pos || (was && was.position) || 0, keyword: String(h.keyword || '') });
      }
    }
    return [...byDom.values()].sort((a, b) => (a.position || 99) - (b.position || 99)).slice(0, 40);
  })();
  // C-2 / C-8 (re-rating 2026-10-17): the businesses AI recommends instead of the site (the AI Visibility Tracker's stored rivals and the
  // Answer Analyst's learned names) are rivals here too - pactsoft.ae ("PACT REVENU") and the vendors AI cited were qualified as prospects
  const ai_rivals = (() => { let vis = [], cacheAi = []; try { vis = $('Load AI Visibility (LB)').all().map(i => i.json).filter(r => r && r.site_id); } catch (e) {}
    try { cacheAi = $('Load Cache (LB Rivals)').all().map(i => i.json).filter(r => r && r.key); } catch (e) {}
    return RV.aiRivals({ site_id: s.site_id, own: s.domain, vis_rows: vis, cache_rows: cacheAi, services: roleCtx.services, not_competitors: roleCtx.not_competitors }); })();   // CR17-F: the one role
  const pr = profiles.find(x => x.site_id === s.site_id) || {};
  // R3-P5 (item 7 / rules): the topic watch list for journalist requests (the website's link settings, stored by the app as seo_cache
  // lbtopics:<site>, else its services / topics with the market) and the business profile gate (LBB.profileProblems, the app's one-office rule)
  const savedTopics = parse((cache.find(x => x.key === 'lbtopics:' + s.site_id) || {}).value, '');
  const profile_problems = LBB.profileProblems(pr);
  const lad = ladders.filter(l => normD(l.domain) === s.domain);
  const topics = [...new Set([...lad.map(l => l.head_keyword || l.keyword), ...(s.keywords || []), pr.business_type].map(x => String(x || '').trim().toLowerCase()).filter(x => x && x.split(/\s+/).some(w => !STOP.test(w))))].slice(0, 4);
  const c = countryOf(s.location_code);
  const press_topics = LBB.pressTopics(savedTopics, SM.services(SM.stored(s) || { domain: s.domain, canonical_host: s.domain }), topics, s.country || c.name);
  // our pages: published ladder pages, AI answer pages, written pages, the top Search Console pages, the homepage
  const site_model = SM.stored(s) || { domain: s.domain, canonical_host: s.domain };   // D15: our page links are on the canonical host
  const home = SM.siteUrl(site_model, '/');
  // D13: the business name comes from the one site model (profile -> the homepage's og:site_name / Organization name -> what the app sent),
  // never from the domain label — pitches signed "techand" went out for Tech& (live 2026-10-11). With no name on file the pitches carry a
  // bracket for the owner instead of a guess.
  const bn = String(pr.business_name || '').trim();
  const modelName = SM.name(site_model);
  const named = (bn && bn.toLowerCase() !== 'home') ? bn : (modelName && SM.helpers.bare(modelName) !== site_model.domain ? modelName : '');
  const brand = named || s.domain; const brand_known = !!named;
  const services = SM.services(site_model); const accreditation = SM.facts(site_model).accreditation;
  // every URL of ours is served on the canonical host (D15): Search Console and the ladder rows mix www and the bare host
  const ourUrl = (u) => { const h = String((String(u || '').match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '').toLowerCase().replace(/^www\./, '');
    return h && h === s.domain ? SM.siteUrl(site_model, String(u).replace(/^https?:\/\/[^\/?#]*/i, '')) : u; };
  const myQ = queries.filter(q => q.site_id === s.site_id && q.page);
  const lastPeriod = myQ.map(q => String(q.period_end || '')).sort().pop() || '';
  const posOf = new Map(); const imp = new Map();
  for (const q of myQ.filter(q => String(q.period_end) === lastPeriod)) { const k = pathKey(q.page); const i = Number(q.impressions) || 0; const p = Number(q.position) || 0; if (!p) continue;
    imp.set(k, (imp.get(k) || 0) + i); posOf.set(k, (posOf.get(k) || 0) + p * Math.max(1, i)); }
  const posFor = (u, kw) => { const k = pathKey(u); if (imp.has(k)) return Math.round(10 * posOf.get(k) / Math.max(1, imp.get(k))) / 10;
    const r = ranks.filter(h => h.keyword === kw && Number(h.position) > 0).sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)))[0]; return r ? Number(r.position) : 0; };
  const myLedger0 = ledger.filter(l => l.site_id === s.site_id && l.status !== 'lost' && l.kind !== 'social');
  const farms = LK.footprints(myLedger0, { domain: s.domain, brands: [brand, ...(s.settings.brand_names || [])].filter(Boolean) });   // link-farm pages count as no link (D3), whatever an older ledger row says
  const myLedger = myLedger0.filter(l => l.link_type !== 'spam' && !farms.has(l.ref_domain));
  const rdsTo = (u) => { const k = pathKey(u); const set = new Set(); for (const l of myLedger) if (pathKey(l.to_url) === k) set.add(l.ref_domain + (l.rel === 'follow' ? '' : '~')); let n = 0; for (const x of set) n += x.endsWith('~') ? 0.5 : 1; return n; };
  const kwShare = (u) => { const k = pathKey(u); const mine = myLedger.filter(l => pathKey(l.to_url) === k && l.anchor_kind); return mine.length ? mine.filter(l => l.anchor_kind === 'money').length / mine.length : 0; };
  // 2026-10-19: "this month" is the website's own month (its time zone), not the UTC one - a pitch drafted on the 31st at 21:00 in New York
  // belongs to that month, not the next
  const tz = ST.tzOf(cycleRows, s); const month = ST.monthKey(now, tz);
  const pitched = (u) => outreach.filter(o => o.site_id === s.site_id && pathKey(o.target_url) === pathKey(u) && o.drafted_at && ST.monthKey(o.drafted_at, tz) === month).length;
  const pages = [];
  // R93: a page's title is its own title — the inventory's <title> / H1, else the menu text the site model read — never a search query.
  // A page whose title is not on record gets none (the writer then offers the brand as link text); the query stays its `keyword`.
  const invTitle = new Map(invRows.filter(r => r.site_id === s.site_id || normD(r.url) === s.domain).map(r => [pathKey(r.url), LK.text(r.title || r.h1 || '')]));   // TR28-G H15: decoded (a stored <title> carries Buyer&#x27;s)
  for (const n of (site_model.nav_pages || [])) { const k = pathKey(SM.siteUrl(site_model, n.path || '/')); if (n.title && !invTitle.get(k)) invTitle.set(k, LK.text(n.title)); }
  const realTitle = (u) => invTitle.get(pathKey(ourUrl(u))) || '';
  // CR17-E (195): what each address of ours answers (the Site Tracker's status, then Index coverage's read: its final address after
  // redirects and noindex). A redirect is followed to the page it lands on (or, when only "it redirects" is known, to the page of ours with
  // the same last path segment that answers 200); a 4xx / 5xx / noindex page is never a target. Live, two pitches asked for links to
  // addresses that 301 (/ai-automation-services-pakistan, /industries/bfsi).
  const invMine = invRows.filter(r => r.site_id === s.site_id || normD(r.url) === s.domain);
  const idxMine = idxRows.filter(r => r.site_id === s.site_id || normD(r.url) === s.domain);
  const answer = new Map();
  for (const r of invMine) answer.set(pathKey(r.url), { status: Number(r.http_status) || 0, final: '', noindex: false });
  for (const r of idxMine) { const k = pathKey(r.url); const was = answer.get(k) || { status: 0, final: '', noindex: false }; const fin = String(r.final_url || '').trim();
    answer.set(k, { status: Number(r.http_status) || was.status, final: fin && pathKey(fin) !== k ? fin : was.final, noindex: was.noindex || /^(true|yes|1|noindex)/i.test(String(r.noindex || '')) }); }
  const resolve = (u, depth) => { const k = pathKey(u); const a = answer.get(k); if (!a) return { url: u, known: false };
    if (a.final) return (depth || 0) < 3 ? resolve(ourUrl(a.final), (depth || 0) + 1) : { url: '' };
    if (a.status >= 300 && a.status < 400) { const slug = k.split('/').pop(); const hit = [...answer.entries()].find(([k2, v]) => k2 !== k && k2.split('/').length > 1 && k2.split('/').pop() === slug && v.status === 200 && !v.final && !v.noindex);
      return hit ? { url: ourUrl('https://' + hit[0]), known: true } : { url: '' }; }
    if (a.status >= 400 || a.noindex) return { url: '' };
    return { url: u, known: a.status === 200 };
  };
  const addPage = (url0, title, keyword, kind, page_type, needKnown) => { let url = ourUrl(url0); if (!url) return;
    if (kind !== 'home') { const r = resolve(url); if (!r.url || (needKnown && !r.known)) return; url = r.url; }
    if (pages.some(p => pathKey(p.url) === pathKey(url))) return; pages.push({ url, title: String(realTitle(url) || (kind === 'home' ? title : '') || '').slice(0, 140), keyword: String(keyword || '').slice(0, 100), kind, page_type: page_type || '',
    position: posFor(url, keyword), rds: rdsTo(url), kw_share: Math.round(100 * kwShare(url)) / 100, pitched: pitched(url) }); };
  addPage(home, brand, brand, 'home');
  for (const l of lad.filter(l => l.target_url && (l.status === 'published' || l.page_exists === true || l.page_exists === 'true')).sort((a, b) => (Number(b.rung) || 0) - (Number(a.rung) || 0)))
    addPage(l.target_url, l.keyword, l.keyword, Number(l.rung) === 4 ? 'hub' : /service|product|landing|pricing/i.test(l.page_type || '') ? 'money' : 'guide', l.page_type);
  for (const t of targets.filter(t => t.site_id === s.site_id && t.page_url && ['won', 'writing', 'written', 'done'].includes(String(t.status || '')))) addPage(t.page_url, t.question, t.keyword || t.question, 'answer');
  for (const l of logs.filter(l => normD(l.domain) === s.domain && l.published_url)) addPage(l.published_url, l.keyword, l.keyword, /service|product|landing/i.test(l.page_type || '') ? 'money' : 'article', l.page_type);
  // R93: a Search Console page is named by its real title (or none); its strongest TOPICAL query is its keyword — a navigational query
  // ("techandkey com": a domain typed as a search) says nothing about the page's topic and is skipped when another query exists
  const navQ = (q) => /\b(com|net|org|www|ae|io|ai)\b/.test(String(q || '').toLowerCase()) && String(q || '').trim().split(/\s+/).length <= 3;
  for (const [k, n] of [...imp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) { const qs = myQ.filter(x => pathKey(x.page) === k && String(x.period_end) === lastPeriod).sort((a, b) => (Number(b.impressions) || 0) - (Number(a.impressions) || 0));
    const q = qs.find(x => !navQ(x.query)) || qs[0]; addPage(q.page, '', q.query, 'page'); }
  // CR17-E (195): the whole page inventory (seo_pages) and the site model's menu pages are targets too, not only the top 15 Search Console
  // pages: devaicon's /capabilities/open-edx-services was never offered, so an "Open edX vs Moodle" article was pitched the homepage. Only a
  // page that answered 200 itself, never a utility page (careers, legal, contact, about) or a bare listing index; service pages are `money`.
  const UTILITY = /\/(careers?|jobs?|privacy|privacy-policy|cookies?|cookie-policy|terms|terms-of-service|legal|security|security-policy|contact|contact-us|about|about-us|thank-you|thanks|login|sign-?in|sign-?up|register|cart|checkout|search|tag|tags|category|author|sitemap)(\/|$)/i;
  const LISTING_INDEX = /^[^\/]+\/(blog|news|insights|resources|articles)$/i;
  const SERVICE_PATH = /\/(services?|capabilities|solutions?|products?|industries|offerings?)\//i;
  const topQ = (r) => { const q = (parse(r.queries_json, []) || [])[0]; return q ? String(q.query || q.q || q || '').slice(0, 100) : ''; };
  for (const r of invMine.slice(0, 200)) { const k = pathKey(r.url); if (k.split('/').length < 2 || UTILITY.test('/' + k.split('/').slice(1).join('/')) || LISTING_INDEX.test(k)) continue;
    addPage(r.url, '', topQ(r), SERVICE_PATH.test('/' + k.split('/').slice(1).join('/') + '/') ? 'money' : 'article', '', true); }
  for (const n of (site_model.nav_pages || [])) { const u = SM.siteUrl(site_model, n.path || '/'); const k = pathKey(u); if (k.split('/').length < 2 || UTILITY.test('/' + k.split('/').slice(1).join('/'))) continue;
    addPage(u, '', '', SERVICE_PATH.test('/' + k.split('/').slice(1).join('/') + '/') ? 'money' : 'page', '', true); }
  const mineP = prospects.filter(p => p.site_id === s.site_id);
  const mineO = outreach.filter(o => o.site_id === s.site_id);
  return { json: { site_id: s.site_id, domain: s.domain, country: s.country || c.name || '', country_iso: c.iso, markets_iso: [...new Set((s.settings.markets || []).map(m => { const raw = String(m).trim(); const cl = raw.match(/^([a-z]{2})[-_][a-z]{2,3}$/i); const k = (cl ? cl[1] : raw).toLowerCase();   /* B45 review (B-4): markets are stored as SA-en (country-language): the country part */ const e = Object.entries(typeof COUNTRIES === 'object' ? COUNTRIES : {}).find(([n, v]) => n.toLowerCase() === k || String(v.iso || '').toLowerCase() === k); return e ? String(e[1].iso || '').toUpperCase() : ''; }).filter(Boolean))], location_code: Number(s.location_code) || 2840, language_code: s.language_code || 'en',
    email: s.email || '', callback_url: s.callback_url || '', request_id: s.request_id || '', on_demand, free_only, competitors, serp_rivals, ai_rivals, topics, brand, brand_known, services, accreditation,
    brand_names: [...new Set([brand, named, ...s.settings.brand_names, s.domain.split('.')[0].length >= 5 ? s.domain.split('.')[0] : ''].filter(Boolean))],
    profile: { business_name: bn, business_type: pr.business_type || '', author_name: pr.author_name || '', author_job_title: pr.author_job_title || '', street_address: pr.street_address || '', city: pr.city || '', region: pr.region || '',
      postal_code: pr.postal_code || '', country_code: pr.country_code || c.iso || '', phone: pr.phone || '', public_email: pr.public_email || '', logo_url: pr.logo_url || '' },
    profile_problems, press_topics,
    pages, home, canonical_host: site_model.canonical_host || s.domain, budget: only ? 1 : CONFIG.sequences_per_week, qualify_max: only ? 1 : CONFIG.qualify_per_week,
    due: only ? { listings: false, resources: false, wayback: false, broken: false, press: false, podcasts: false, assets: false }
      : { listings: due('listings_at'), resources: due('resources_at'), wayback: due('wayback_at'), broken: due('broken_at') && !free_only, press: true,
      podcasts: due('podcasts_at'), assets: due('assets_at') && !free_only },
    only, owner_name: LBP.ownerName(pr.author_name, bn),   // R3-P2: contract 9's one prospect (null on every other run); item 3: the owner's own name, when it is a person's   // L5: podcast shows (free, monthly). L6: the asset ideas read from the competitors' most-linked pages (DataForSEO domain_pages, monthly, ~$0.02 a competitor)
    state: st, prospects_open: mineP.filter(p => (p.status || 'new') === 'new' && !String(p.retired_at || '').trim()).length, outreach_rows: mineO.length, checked_at: iso, cycle, tz, month } };
});
