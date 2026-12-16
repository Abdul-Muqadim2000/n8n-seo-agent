// Backlink requests per site (DataForSEO Backlinks API, $0.024 per request + $0.000036 per row, measured 2026-10-02). Every run: summary,
// links lost since the last check, new links since the last check. Full runs add: links pointing to broken pages (reclaim), the referring
// domains (to see which prospects linked), 12 months of history, unlinked brand mentions (Content Analysis) and, once, the competitors.
// v4.10: full runs also read one link per referring domain with its details (placement on the page, inserted later or there from the start,
// the linking page's own rankings = indexed and visited), the anchor texts, the site's most-linked pages, and each competitor's new links
// since the last full run (a site that just linked to a competitor is the warmest prospect).
// B3 (launch gaps 2026-12-16, competitor link intelligence): the competitors' linking sites, one call per competitor: full runs up to 5
// (`comp_links`, the strongest 100), light runs the first 3 (`comp_watch`, the ones first seen since the last check). Their cost is in the
// run's DataForSEO figure (Parse Backlinks counts every BL request) and in the run ledger; the answers are read by Comp Links.
// ---- CPL: competitor link intelligence (launch gaps 2026-12-16, package B3; backlinks spec feature 5) ----
// Inlined (marker COMP_LINKS in a block comment, build_monitors.py) into the Backlink Monitor's BL Requests (the request bodies only) and
// Comp Links (after LK and OK, which it calls at run time). Never in the main workflow.
// What it is: the sites that link to the website's chosen competitors (up to 5), as DataForSEO's index sees them. It is NOT an Ahrefs-style
// index: DataForSEO's index is smaller, and the free Ahrefs DR endpoint we use for the site's own links may not be used for competitors' links
// (its licence covers the site's own referrers and prospects only), so a competitor row carries DataForSEO's rank (0-1000), never DR.
// - monthly full run: one `backlinks/backlinks/live` call per competitor (up to MONTHLY_MAX), one link per linking site (`one_per_domain`),
//   the strongest first, spam score under SPAM_MAX, at most MONTHLY_LIMIT rows;
// - weekly light watch: the first WATCH_MAX competitors, the linking sites DataForSEO first saw since the last check (`first_seen` filter),
//   at most WATCH_LIMIT rows each; a new one becomes an alert line ("carmatec.com got a new link from X (directory)");
// - each row says how the link was likely won (method: guest post / resource page / directory or list / editorial / forum / other) from the
//   shared classifiers (LK.profilePage, OK.isDirectorySite, OK.isRoundup, OK.isResourcePage, OK.isNewsItem) and DataForSEO's page facts;
//   sites linking to 2+ competitors and not to us are counted (the quarterly link gap's links_to is merged in, so one gap call is reused).
// Both request fields are documented and listed by DataForSEO's `backlinks/available_filters` (read on the sandbox 2026-12-16): first_seen
// (time) and backlink_spam_score (num). The answer is still filtered here (spam, junk, our own and the competitors' own sites), so a live API
// that ignored a filter would cost rows, never a wrong row.
const CPL = (() => {
  const MONTHLY_MAX = 5, WATCH_MAX = 3, MONTHLY_LIMIT = 100, WATCH_LIMIT = 10, SPAM_MAX = 30, ALERT_MAX = 5, CURRENT_DAYS = 40;
  // DataForSEO Backlinks: $0.024 a request + $0.000036 a row returned (measured 2026-10-02, BL_Requests.js). The ceiling of a month: every row
  // limit filled; the light weeks of a month are 3.33 (BL_Plan: the monthly cycle is the full run, the other weeks are light).
  const PRICE = { request: 0.024, row: 0.000036 }, LIGHT_WEEKS = 3.33;
  const low = (x) => String(x || '').toLowerCase().trim();
  const normD = (x) => low(x).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/\.$/, '');
  const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
  const r4 = (x) => Math.round(x * 10000) / 10000;
  // ---- requests ----
  const monthlyBody = (c) => ({ target: c, mode: 'one_per_domain', backlinks_status_type: 'live', include_subdomains: true,
    filters: [['backlink_spam_score', '<', SPAM_MAX]], order_by: ['domain_from_rank,desc'], limit: MONTHLY_LIMIT });
  const watchBody = (c, since) => ({ target: c, mode: 'one_per_domain', backlinks_status_type: 'live', include_subdomains: true,
    filters: [['first_seen', '>', since], 'and', ['backlink_spam_score', '<', SPAM_MAX]], order_by: ['domain_from_rank,desc'], limit: WATCH_LIMIT });
  const competitorsOf = (p) => [...new Set(((p && (p.gap_competitors && p.gap_competitors.length ? p.gap_competitors : p.competitors)) || []).map(normD).filter(c => DOMAIN.test(c) && c !== normD(p.domain)))];
  // p: the BL Plan item -> [{ kind: comp_links | comp_watch, competitor, body }] (none on a free-sources-only check or without competitors)
  function requests(p) {
    if (!p || p.nothing_to_do || p.free_only) return [];
    const comps = competitorsOf(p);
    // LG-FX M2 (review 2026-12-16): the full run sends the weekly watch too. The monthly list is the strongest 100 of all time, so a new
    // rank-180 site from the days before the full run was never read (and the next light week starts at the full run): one week in four had
    // no watch. Rows read by both calls are kept once (build), so only the watch requests are added (at most WATCH_MAX x $0.024 + rows).
    const watch = p.since ? comps.slice(0, WATCH_MAX).map(c => ({ kind: 'comp_watch', competitor: c, body: watchBody(c, p.since) })) : [];
    if (p.mode === 'full') return [...comps.slice(0, MONTHLY_MAX).map(c => ({ kind: 'comp_links', competitor: c, body: monthlyBody(c) })), ...watch];
    return watch;
  }
  // the most a month can cost for n competitors (every row limit filled): the full run, one light week, the month
  function monthCost(n) {
    const k = Math.max(0, Number(n) || 0);
    const full = Math.min(k, MONTHLY_MAX) * (PRICE.request + MONTHLY_LIMIT * PRICE.row);
    const week = Math.min(k, WATCH_MAX) * (PRICE.request + WATCH_LIMIT * PRICE.row);
    return { full: r4(full + week), light_week: r4(week), month: r4(full + week + LIGHT_WEEKS * week) };   // LG-FX M2: the full run's own watch included
  }
  // ---- dates: DataForSEO writes "2026-11-18 10:56:46 +00:00" ----
  const ms = (t) => { const s = String(t || '').trim(); if (!s) return NaN; const iso = s.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(?::\d{2})?)\s*\+00:?00$/, '$1T$2Z'); return Date.parse(iso); };
  const after = (t, since) => { const a = ms(t), b = ms(since); return Number.isFinite(a) && Number.isFinite(b) && a > b; };
  // ---- how the link was likely won ----
  const LABEL = { guest_post: 'Guest post', resource: 'Resource page', directory: 'Directory or list', editorial: 'Editorial or news', forum: 'Forum or community', other: 'Other' };
  const METHODS = Object.keys(LABEL);
  const FORUM_HOST = /(^|\.)(reddit\.com|quora\.com|stackexchange\.com|stackoverflow\.com|superuser\.com|serverfault\.com|news\.ycombinator\.com|discord\.com|tripadvisor\.[a-z.]+)$|^(forums?|community|communities|discuss|discussions?|discourse|answers|boards?)\./;
  const FORUM_PATH = /\/(forums?|community|communities|threads?|discussions?|questions|viewtopic\.php|showthread\.php|t)\/|[?&](topic|thread|t)=\d/i;
  const GUEST_URL = /\b(guest[ -]?posts?|guest[ -]?(?:articles?|authors?|bloggers?|contributors?)|write[ -]for[ -]us|sponsored[ -]posts?|contributors?|contributed)\b/i;
  const GUEST_NEAR = /\b(about the author|author bio|guest (?:post|author|article|contributor)|is a (?:guest )?(?:writer|contributor) (?:at|for)|written by)\b/i;
  const DIR_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:firms?|profiles?|company-profiles?|agency-profiles?|vendors?|providers?|suppliers?|listings?|directory|directories|members?|partners?|partner-finder|find-a-partner)\/[a-z0-9][a-z0-9-]{1,80}/i;
  const pathOf = (u) => String(u || '').replace(/^https?:\/\/[^\/?#]+/i, '') || '/';
  const words = (u) => pathOf(u).replace(/[\/_?.&=#-]+/g, ' ');
  // x: a DataForSEO backlinks item -> { method, why }
  function method(x) {
    const it = x || {}; const url = String(it.url_from || ''); const title = String(it.page_from_title || ''); const d = normD(it.domain_from || LK.hostOf(url));
    const types = (Array.isArray(it.domain_from_platform_type) ? it.domain_from_platform_type : []).map(low);
    const near = String(it.text_pre || '') + ' ' + String(it.text_post || '');
    if (types.includes('message-boards') || FORUM_HOST.test(d) || FORUM_PATH.test(pathOf(url))) return { method: 'forum', why: types.includes('message-boards') ? 'the linking site is a message board' : 'the linking page is a forum or community thread' };
    if (GUEST_URL.test(words(url) + ' ' + title) || GUEST_NEAR.test(near)) return { method: 'guest_post', why: GUEST_NEAR.test(near) ? 'the link sits in an author box' : 'the page is marked as a guest or contributed post' };
    const prof = LK.profilePage(url); if (prof) return { method: 'directory', why: prof };
    const dir = OK.isDirectorySite(d, title, url); if (dir) return { method: 'directory', why: dir === 'list' ? 'a list of companies' : 'a directory of companies' };
    if (DIR_PATH.test(pathOf(url))) return { method: 'directory', why: 'a company profile or listing page' };
    if (OK.isRoundup({ title, url })) return { method: 'directory', why: 'a "best of" or comparison list' };
    if (OK.isResourcePage(title, url, '', Number(it.page_from_external_links) || 0, false)) return { method: 'resource', why: 'a resource page that links out to ' + (Number(it.page_from_external_links) || 0) + ' sites' };
    if (OK.isNewsItem(title, url) || types.includes('news')) return { method: 'editorial', why: 'a news article' };
    if (types.includes('blogs') || String(it.semantic_location || '') === 'article') return { method: 'editorial', why: 'a link inside an article' };
    return { method: 'other', why: 'the page details do not show how it was won' };
  }
  const relOf = (x) => { const a = (Array.isArray(x.attributes) ? x.attributes : []).map(low); return a.includes('sponsored') ? 'sponsored' : a.includes('ugc') ? 'ugc' : x.dofollow === false ? 'nofollow' : 'follow'; };
  // LG-FX (live 2026-12-16: cleartax.com's watch returned cleartax.in and clear.in): the competitor's own brand on another address. The same name
  // before the ending (cleartax.in / cleartax.com) is the same brand; a shorter or longer form of the name (clear / cleartax, 5+ letters)
  // only when the link sits in that site's header, footer or navigation (a site-wide link between sister sites), never by the name alone
  const nameOf = (d) => { const r = LK.regDomain(normD(d)); return r.split('.')[0] || ''; };
  const sameBrand = (d, c, x) => { const a = nameOf(d), b = nameOf(c); if (!a || !b || a.length < 4 || b.length < 4) return false;
    const nav = ['header', 'footer', 'nav', 'navigation'].includes(low(x && x.semantic_location));
    if (a === b) return a.length >= 6 || nav;   // a short common word (clear.ae / clear.com) is another company unless the link is site-wide
    const [sh, lo] = a.length < b.length ? [a, b] : [b, a];
    return sh.length >= 5 && lo.startsWith(sh) && nav; };
  // a linking site that is no prospect and no lesson (ours, the competitor's own, infrastructure, automatic reports, gambling, wires, spam)
  function junk(x, ctx) {
    const d = LK.refKey(normD(x.domain_from || LK.hostOf(x.url_from)));
    if (!d || !DOMAIN.test(d)) return 'no linking site';
    if (LK.sameSite(d, ctx.domain)) return 'your own site';
    if ((ctx.competitors || []).some(c => LK.sameSite(d, c))) return 'a competitor\'s own site';
    if ((ctx.competitors || []).some(c => sameBrand(d, c, x))) return 'a competitor\'s own site (the same brand on another address)';   // LG-FX: cleartax.in / clear.in for cleartax.com
    if (['search', 'ai', 'mail', 'tool'].includes(LK.domainKind(d))) return 'not a website page';
    if (LK.isInfra(d)) return 'a hosting or link-shortener page';
    if (LK.isScraper(d) || LK.isAutoReport(d, { sources: ['dfs'] })) return 'an automatic report page';
    if (LK.isGambling(d)) return 'a gambling site';
    if (LK.isWire(d)) return 'a press-release wire';
    const dump = LK.linkDump(d, x.url_from, String(x.anchor || '') + ' ' + String(x.page_from_title || '')); if (dump) return dump;   // LG-FX M1: the link kit's one link-dump rule (spam 0-25 passed the cap live)
    if (LK.isSearchPage(x.url_from)) return 'a search-results page';   // askai.glarity.app/search/..., an image search
    if (LK.jobPage(x.url_from || d, x.page_from_title)) return 'a job listing (not a site to pitch)';   // bossjob.my, jobspipe.dev/hiring, prupro.com/internships
    if (Number(x.backlink_spam_score) >= SPAM_MAX) return 'spam score ' + Number(x.backlink_spam_score);
    if (LK.SPAM_RE.test(String(x.anchor || '') + ' ' + String(x.page_from_title || ''))) return 'link-selling words';
    if (ctx.junk && ctx.junk.has(d)) return 'a link farm or scraper in your own link data';
    return '';
  }
  const ymd = (t) => { const a = ms(t); return Number.isFinite(a) ? new Date(a).toISOString().slice(0, 10) : ''; };
  const http = (u) => /^https?:\/\/[^\s"<>]+$/i.test(String(u || '').trim()) ? String(u).trim().slice(0, 500) : '';
  const keyOf = (c, d) => normD(c) + '|' + normD(d);
  // o: { p (BL Plan item), reads: [{ kind, competitor, ok, error, items }], stored: this site's stored rows, linking: Set of the sites that link
  //      to us (refKey), gap: [{ domain, links_to }] (this run's or the stored link gap), junk: Set, now: ISO }
  // -> { rows (exact table columns), alerts, summary }
  function build(o) {
    const p = o.p || {}; const now = String(o.now || new Date().toISOString()); const nowMs = Date.parse(now) || Date.now();
    const comps = competitorsOf(p);
    const stored = (o.stored || []).filter(r => r && r.ref_domain && r.competitor);
    const known = new Map(stored.map(r => [keyOf(r.competitor, r.ref_domain), r]));
    const ctx = { domain: p.domain, competitors: comps, junk: o.junk || new Set() };
    const linking = o.linking || new Set();
    const usOf = (d) => linking.has(d) || linking.has(LK.regDomain(d) || d);
    const rows = []; const read = []; const dropped = {}; const isFresh = new Set();
    // LG-FX M2: a full run reads a competitor twice (the monthly list and the watch): the monthly list first, one row per competitor x site
    const seen = new Map(); const mineOf = (c) => { if (!seen.has(c)) seen.set(c, new Set()); return seen.get(c); };
    const ordered = [...(o.reads || [])].sort((a, b) => (a.kind === 'comp_links' ? 0 : 1) - (b.kind === 'comp_links' ? 0 : 1));
    for (const g of ordered) {
      const c = normD(g.competitor); const mine = mineOf(c); let kept = 0;
      for (const x of (g.ok ? g.items || [] : [])) {
        const why = junk(x, ctx); if (why) { dropped[why] = (dropped[why] || 0) + 1; continue; }
        const d = LK.refKey(normD(x.domain_from || LK.hostOf(x.url_from))); if (mine.has(d)) continue; mine.add(d);
        const prev = known.get(keyOf(c, d)); const m = method(x); const rel = relOf(x);
        const isNew = !prev && after(x.first_seen, p.since);
        rows.push({ site_id: p.site_id, domain: p.domain, competitor: c, ref_domain: d, source_url: http(x.url_from), source_title: String(x.page_from_title || '').replace(/\s+/g, ' ').trim().slice(0, 200),
          target_url: http(x.url_to), anchor: String(x.anchor || '').replace(/\s+/g, ' ').trim().slice(0, 160), rank: Number(x.domain_from_rank) || 0, page_rank: Number(x.page_from_rank) || 0,
          spam_score: Number(x.backlink_spam_score) || 0, dofollow: rel === 'follow', rel, first_seen: ymd(x.first_seen), method: m.method, method_why: m.why.slice(0, 160),
          links_to_us: usOf(d), shared_n: 1, competitors: c, source: g.kind === 'comp_links' || (prev && prev.source === 'monthly') ? 'monthly' : 'weekly',
          seen_at: String((prev && prev.seen_at) || now), read_at: now, new_at: isNew ? now : String((prev && prev.new_at) || '') });
        if (isNew) isFresh.add(rows[rows.length - 1]);
        kept++;
      }
      read.push({ competitor: c, kind: g.kind, ok: !!g.ok, error: g.ok ? '' : String(g.error || 'no answer').slice(0, 160), rows: kept });
    }
    // which competitors each linking site links to: this run's rows, the stored rows still current (read in the last CURRENT_DAYS days, for a
    // competitor still tracked) and the link gap (one domain_intersection call compares them all, beyond each competitor's top rows)
    const by = new Map(); const addC = (d, c) => { if (!d || !c) return; if (!by.has(d)) by.set(d, new Set()); by.get(d).add(c); };
    const live = stored.filter(r => comps.includes(normD(r.competitor)) && (nowMs - (Date.parse(String(r.read_at || '')) || 0)) / 864e5 <= CURRENT_DAYS);
    for (const r of [...live, ...rows]) addC(LK.refKey(normD(r.ref_domain)), normD(r.competitor));
    for (const gp of o.gap || []) for (const c of gp.links_to || []) if (comps.includes(normD(c))) addC(LK.refKey(normD(gp.domain)), normD(c));
    for (const r of rows) { const set = by.get(r.ref_domain) || new Set([r.competitor]); r.shared_n = set.size; r.competitors = [...set].sort().join(', '); }
    // the alert: a linking site new to a competitor since the last check, not already linking to us, the strongest first
    const fresh = rows.filter(r => isFresh.has(r) && !r.links_to_us).sort((a, b) => b.rank - a.rank);
    const alerts = fresh.slice(0, ALERT_MAX).map(r => ({ competitor: r.competitor, ref_domain: r.ref_domain, source_url: r.source_url, method: r.method, method_label: LABEL[r.method] || 'Other', rank: r.rank, rel: r.rel, first_seen: r.first_seen, shared_n: r.shared_n,
      text: r.competitor + ' got a new link from ' + r.ref_domain + ' (' + (LABEL[r.method] || 'Other').toLowerCase() + (r.rel === 'follow' ? '' : ', ' + r.rel) + ')' }));
    // the picture (this run's rows and the current stored ones, one per competitor x site)
    const cur = new Map(); for (const r of [...live, ...rows]) cur.set(keyOf(r.competitor, r.ref_domain), r);
    const sites = new Map(); for (const r of cur.values()) { const d = LK.refKey(normD(r.ref_domain)); if (!sites.has(d)) sites.set(d, r); else if ((Number(r.rank) || 0) > (Number(sites.get(d).rank) || 0)) sites.set(d, r); }
    const by_method = Object.fromEntries(METHODS.map(k => [k, 0])); for (const r of sites.values()) by_method[METHODS.includes(r.method) ? r.method : 'other']++;
    const shared = [...sites.entries()].filter(([d]) => (by.get(d) || new Set()).size >= 2 && !usOf(d)).map(([d, r]) => ({ ref_domain: d, competitors: [...(by.get(d) || [])].sort(), rank: Number(r.rank) || 0, method: r.method, method_label: LABEL[r.method] || 'Other', source_url: r.source_url }))
      .sort((a, b) => b.competitors.length - a.competitors.length || b.rank - a.rank);
    const summary = { competitors: comps, read, sites: sites.size, not_us: [...sites.keys()].filter(d => !usOf(d)).length, shared: shared.length, top_shared: shared.slice(0, 10), by_method, new_count: fresh.length,
      dropped, mode: p.mode || '', source: 'DataForSEO backlinks index (not Ahrefs)', cost_ceiling: monthCost(comps.length) };
    return { rows, alerts, summary };
  }
  return { MONTHLY_MAX, WATCH_MAX, MONTHLY_LIMIT, WATCH_LIMIT, SPAM_MAX, ALERT_MAX, CURRENT_DAYS, PRICE, LIGHT_WEEKS, LABEL, METHODS, monthlyBody, watchBody, competitorsOf, requests, monthCost, after, method, relOf, junk, build };
})();
const API = 'https://api.dataforseo.com/v3/';
const plans = $('BL Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const out = [];
const add = (p, kind, endpoint, body, extra = {}) => out.push({ json: { site_id: p.site_id, domain: p.domain, kind, endpoint: API + endpoint, body: [body], ...extra } });
const ymd = (d) => d.toISOString().slice(0, 10);
for (const p of plans) {
  if (p.free_only) continue;   // v4.10: free sources only
  const t = p.domain;
  add(p, 'summary', 'backlinks/summary/live', { target: t, include_subdomains: true, internal_list_limit: 10, backlinks_status_type: 'live' });
  add(p, 'lost', 'backlinks/backlinks/live', { target: t, mode: 'as_is', backlinks_status_type: 'lost', filters: ['last_seen', '>', p.since], order_by: ['domain_from_rank,desc'], limit: 100 });
  add(p, 'new', 'backlinks/backlinks/live', { target: t, mode: 'one_per_domain', backlinks_status_type: 'live', filters: ['first_seen', '>', p.since], order_by: ['domain_from_rank,desc'], limit: 100 });
  for (const q of CPL.requests(p)) add(p, q.kind, 'backlinks/backlinks/live', q.body, { competitor: q.competitor });   // B3: before the full-only part (the weekly watch runs on light weeks)
  if (p.mode !== 'full') continue;
  add(p, 'broken', 'backlinks/backlinks/live', { target: t, mode: 'as_is', filters: ['is_broken', '=', true], order_by: ['domain_from_rank,desc'], limit: 50 });
  add(p, 'refdomains', 'backlinks/referring_domains/live', { target: t, backlinks_status_type: 'live', order_by: ['rank,desc'], limit: 1000 });
  add(p, 'links', 'backlinks/backlinks/live', { target: t, mode: 'one_per_domain', backlinks_status_type: 'live', order_by: ['domain_from_rank,desc'], limit: 500 });
  add(p, 'anchors', 'backlinks/anchors/live', { target: t, backlinks_status_type: 'live', order_by: ['referring_domains,desc'], limit: 50 });
  add(p, 'pages', 'backlinks/domain_pages/live', { target: t, backlinks_status_type: 'live', order_by: ['page_summary.referring_domains,desc'], limit: 50 });
  const haveHistory = (p.stored_timeseries || []).length >= 6;   // stored months are kept; only the last 2 months are fetched again (v4.6)
  add(p, 'timeseries', 'backlinks/timeseries_summary/live', { target: t, date_from: ymd(new Date(Date.now() - (haveHistory ? 62 : 365) * 864e5)), date_to: ymd(new Date()), group_range: 'month' });
  for (const b of p.brand_names) add(p, 'mentions', 'content_analysis/search/live', { keyword: b, search_mode: 'as_is', limit: 50 });
  if (p.need_competitors) add(p, 'competitors', 'dataforseo_labs/google/competitors_domain/live', { target: t, location_code: p.location_code, language_code: p.language_code, limit: 10, exclude_top_domains: true });
  for (const c of p.competitors) add(p, 'comp_new', 'backlinks/backlinks/live', { target: c, mode: 'one_per_domain', backlinks_status_type: 'live', filters: [['first_seen', '>', p.since_full], 'and', ['dofollow', '=', true]], order_by: ['domain_from_rank,desc'], limit: 30 }, { competitor: c });
}
return out.length ? out : [{ json: { skip: true } }];
