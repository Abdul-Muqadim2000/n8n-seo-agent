// Content cadence: picks this week's pages per site (pages per week from seo_cadence, max 3), in this order: the keyword ladders' next
// planned pages (with each ladder's internal links), REFRESHES of pages the Site Tracker proved are losing traffic (v4.16 / B4-3, ranked by
// the clicks actually lost), striking-distance queries from Search Console (positions 4-20 with impressions:
// strengthen the page that already ranks), rising related searches from Google Trends. Skips keywords written in the last 90 days, pages already
// written or published, brand queries, and paused sites. Each pick becomes a content run (mode keyword, force_content) that delivers the blog package.
// v4.8 (Pipeline phase 2, PIPELINE_FEATURE_SPEC §6-7) — per ladder from seo_ladder_settings (no row = the site's default mode, else auto; active;
// priority by start date), per site from its '_site' row (defaults: max_active 2, max_waiting 3):
//   * only Auto ladders with status active / queued are written; the max_active highest-priority ones that still have planned pages are active,
//     the others wait (queued_ladders). Ladder 1's eligible pages come before ladder 2's; inside a ladder by rung, then page_no; plan_type
//     'direct' writes the main page (rung 4) first.
//   * main-page gate (not direct): the main page waits until half of the ladder's supporting pages are published (ladder row 'published' or a
//     content-log row with a published_url), or the main keyword's latest rank check is 1-30 (waiting_for_support lists ladders where that
//     main page is all that is left to write).
//   * won: the main keyword in the top 3 in each of the last 4 rank checks (failed checks skipped) -> no more pages (won_ladders).
//   * pile-up guard (v4.14, FIX_PLAN D5): max_waiting or more distinct keywords written but not published -> nothing is written for the
//     site (paused_reason 'pileup'; waiting_keywords names them); an on-demand run may bypass it only with force: true. A keyword waits
//     when a content-log row of the last 120 days says `written` (R1: `started` is a run that never finished), or a ladder row is still 'writing',
//     its keyword has a `written` content-log row and no
//     published page (ladder pages reach the content log only from v4.14 on).
//   * Manual ladders are never written: each one's next eligible page is listed in awaiting_approval.
// ---- KEYWORD-FIRST AUTOPILOT (2026-10-19, SCHEDULING_KEYWORDS_PLAN.md §5.1 / §5.5 / §14; the contract is app/shared/src/cycles.ts) ----
// On 2026-10-19 this node wrote "dynamics 365 finance operations partner uae" (an AI refresh) for a CRM-only client who had chosen no keyword:
// the AI quota defaulted to 2 a month, a site with 0 posts a week still ran for AI pages, `opportunities` defaulted to auto and the AI target
// passed no topic gate. The rules now, per website (`autopilot_level` on its `_site` row of seo_ladder_settings; empty or invalid = 2):
//   * R-K1: ladder pages are written only for ladders the client chose (`chosen_by` client_typed / client_picked / empty = legacy or API);
//     a `system_announced` ladder is written at level 3 only; anything else is never written on its own (listed for approval instead).
//   * R-K2: at levels 1 and 2 NOTHING is written until the site has at least one client-chosen ladder (any status except archived): the
//     site gets a report-only status "Waiting for your first keyword" (`waiting_for_keyword: true`). Level 3 needs no ladder.
//   * R-K3: what runs on its own depends on the level (AUTO_SOURCES, the same table as cycles.ts): 1 = ladder pages only; 2 = also refreshes
//     of the client's EXISTING pages (decay, striking distance with a page, AI refresh), each only when the keyword is IN TOPIC (positive
//     evidence: its own words match the site's ladder heads, rungs and services); 3 = also new topics (rising trends, AI answer pages, striking
//     distance without a page). Everything else is a SUGGESTION (max 5) with its price — never written. The old `opportunities` setting no
//     longer decides anything (a stored `auto` is read as "suggest").
//   * R-K4: the fit gate (own brand, other brands, government, portal, off topic, too broad — the site's own domain, its competitors, the brand
//     names AI uses for other companies, the ladder heads and services protected, as the rung gate does) runs on EVERY non-ladder candidate
//     and every suggestion at every level. A refusal is listed with its reason (`set_aside`, `refused`) and is never suggested.
//   * `pages_per_week` bounds everything automatic, and 0 means nothing at any level (the old "skip only when there are no pages AND no AI quota" let a site set
//     to 0 posts get AI pages). At level 3 the AI page still comes on top, by `ai_pages_month`. At levels 1 and 2 an AI ANSWER page (a new
//     page) is only ever a suggestion; an AI refresh of an existing page in topic is a level-2 refresh like the others and takes a slot of
//     `pages_per_week` (cycles.ts AUTO_SOURCES[2] lists ai_refresh).
//   * R-K7, one cycle one budget: pages a ladder start wrote in this cycle, and pages an earlier run of this cycle's cadence started, count
//     against `pages_per_week`. The cycle starts at the cycle run's `scheduled_for`; a run outside a cycle counts the last 6 days.
//   * skips (seo_skips, written by the app): `skip` (scope `always`, or `cycle` for this cycle's key) -> not written, not suggested;
//     `approve` for this cycle -> a needs-OK item is written in this cycle, within `pages_per_week`, BEFORE the ladder pages and the other
//     automatic items (owner 2026-11-16: the client's explicit decision outranks the autopilot's; earliest approval first). item_key = cycleNorm(keyword), the same normalisation as cycles.ts. An approval is the CLIENT's choice, so it is
//     written even while the site waits for its first keyword at levels 1-2 (2026-10-19, agent E4): R-K2 stops what the system would choose,
//     not what the client asked for. Skips still beat approvals, the budget still applies, and the pile-up guard still holds everything.
//   * `trigger: 'cycle'` (the Cycle Dispatcher, plan §14.2): one site, scheduled semantics (pauses and an `off` cadence honoured, no `pages`
//     override, no `force`), request ids dated by the cycle. `preview: true` (the dispatcher's `preview` job, 48 h before a cycle) plans exactly
//     what that cycle would write and WRITES NOTHING: one item per site (`preview: true`, `dry_run: true`) that the Cadence Preview node turns
//     into the `cycle_preview` callback (shape CyclePreview in cycles.ts).
// ---- F-KW (2026-10-20, production-safety review of keyword-first; replays in harness/scenarios_keyword_first.js KF11-KF20) ----
// The review proved the default level still wrote the Techand page once ANY keyword was chosen: "in topic" read the services the site crawl
// inferred (Techand IS a Dynamics 365 partner), so the D365 refresh was "in topic" for a client who chose CRM. The owner's rule: levels 1-2
// never write a topic the client did not choose. Now:
//   * IN TOPIC = what the CLIENT chose: the heads and kept rungs of the client's own ladders and the services they declared (`chosenTopics`).
//     The crawl's services still PROTECT words in the gate (no refusal of the site's own services), but never make a page "in topic" at
//     levels 1-2. Level 3 (full autopilot, the client's choice) adds the crawl's services, and needs that evidence for EVERY automatic item,
//     new topics included; no evidence = a suggestion (fitEvidence, v5/code/_fit_gate.js: a site listing two services no longer passes all).
//   * the website's root and its main menu pages (`nav_pages_json`) are never rewritten on their own, at any level: a suggestion at most.
//   * a preview (any `preview: true`) plans the cycle AS OF its due time (`scheduled_for`): the month of the AI allowance, "an AI page this
//     week", the 90-day recent rule, the decay and refresh windows, the pile-up window and in-flight runs are all read at that time.
//   * a ladder planned more than 60 days ago (cycles.ts QUEUED_RECHECK_DAYS) that has never had a page written waits for the app's fresh
//     Keyword Check (`rechecked_at` on its seo_ladder_settings row, written by the app) before its first page: listed for the client
//     ("checking this keyword again before writing", `recheck: true`) and in `recheck_ladders`, never written on a plan that old.
//   * R-K7 for ladder starts at ANY point of the cycle: a page a ladder start wrote counts against the first cadence run after it, so a
//     Saturday start counts against the next Wednesday (the previous cadence run's time comes from seo_cycle_jobs, else the previous due time).
//   * who chose a ladder: its seo_ladder_settings row, else its own seo_ladders rows (the ladder run writes `chosen_by` on both, rows first),
//     so a failed settings save can no longer make an announced keyword read as the client's; '' on both = a ladder from before the column.
//   * an approval matches the item's source and ladder when the app recorded them; a keyword-only approval that fits two items writes none.
//   * every keyword and item key is normalised in every script (Unicode letters, marks and digits), identically in app/shared/src/cycles.ts.
// ---- P1 (2026-10-20, rehearsal §4 item 1, owner decision): no page before the author profile and the business facts ----
// A new client's first page was written with neither on file and Content QA refused it (11 bracketed author fields, claims nothing on file
// supports), after the client paid about 62 credits. Now every page this run would write (ladder pages, approved items, the level's own
// items, the AI page) is HELD while the website's author profile (seo_profiles: name, job title, bio) or business facts (seo_sites
// .business_facts, at least READY.FACTS_MIN characters) are missing: `held_for_profile` lists them with the reason, a preview shows them
// as items with `held: 'profile'`, an approval waits too (approved_not_written reason `profile`), nothing is started or charged, and the
// next cycle after both are filled in writes them, within its budget. The site is not "waiting for a keyword" for this: it is
// `waiting_for_profile`. One rule with the ladder start and the app: v5/code/_readiness.js (app/shared/src/readiness.ts).
// Every page run also carries the website's stored business facts and call to action (`business_facts`, `cta`), so the brief uses them.
// Sites without a pick but with something to say (paused, waiting for a keyword, awaiting approval, suggestions, a main page waiting for
// support, refusals) get one report_only item (nothing_to_do: true) for the Cadence Status note; dry_run only plans.
// ---- the one site model (G19, 2026-10-12; see SITE_MODEL_SPEC.md; the builders inline this file where a node asks for the SITE_MODEL kit) ----
// Every workflow reads the same facts about a site through SM: the canonical host, the business name / logo / NAP (seo_profiles ->
// the homepage Organization / LocalBusiness schema -> Google Business Profile -> the fields the web app sent), the services and nav
// pages, the page inventory (seo_pages), the business facts, the call to action, the brand names, the competitors and the
// accreditation status. SM.from() builds the model, SM.toRow() writes it back to the seo_sites columns.
const SM = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const normHost = (v) => S(v).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '');
  const bare = (v) => normHost(v).replace(/^www\./, '');
  const hostOf = (u) => normHost((S(u).match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '');   // the n8n Code sandbox has no URL constructor
  const siteIdFor = (d) => 'site_' + bare(d).replace(/[^a-z0-9]+/g, '-');
  const listOf = (v) => (Array.isArray(v) ? v : S(v).split(/[\n,;|]+/)).map(x => S(x)).filter(Boolean);
  const uniq = (a) => [...new Set(a)];
  const jparse = (v, dflt) => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(S(v) || 'null'); return o == null ? dflt : o; } catch (e) { return dflt; } };
  const STOP = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'vs', 'with', 'your', 'our', 'my']);
  const tokensOf = (s) => S(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  // one-letter parts ("e" of "e invoicing") and stop words never decide a page match: with them "e invoicing uae penalties" would
  // score 3 of 4 against /uae-e-invoicing-fta-rules/ and claim the FTA page (the S26 false-match pair).
  const termsOf = (s) => uniq(tokensOf(s).filter(t => t.length > 1 && !STOP.has(t)));
  const pathOf = (u) => { const p = S(u).replace(/^https?:\/\/[^\/]*/i, ''); return p || '/'; };
  const strip = (s) => S(s).replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ').replace(/\s+/g, ' ').trim();

  // ---- the homepage HTML: canonical host, Organization / LocalBusiness schema, nav pages ----
  const ldNodes = (html) => {
    const out = []; const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi; let m;
    const push = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(push); return; } out.push(o); if (Array.isArray(o['@graph'])) o['@graph'].forEach(push); };
    while ((m = re.exec(S(html)))) push(jparse(m[1], null));
    return out;
  };
  const ORG_TYPE = /(organization|corporation|localbusiness|professionalservice|store|ngo|educationalorganization|governmentorganization|onlinebusiness|softwarecompany|company|consultant|accountingservice)/i;
  const typesOf = (o) => [].concat((o && o['@type']) || []).map(t => S(t).toLowerCase());
  const orgFromHtml = (html) => {
    const nodes = ldNodes(html).filter(o => typesOf(o).some(t => ORG_TYPE.test(t)));
    const node = nodes.find(o => typesOf(o).some(t => /localbusiness|professionalservice|store/.test(t))) || nodes[0];
    if (!node) return null;
    const logo = typeof node.logo === 'string' ? node.logo : ((node.logo || {}).url || '');
    return { name: S(node.name), type: typesOf(node).join('/'), telephone: S(node.telephone), email: S(node.email), logo: S(logo),
      sameAs: listOf(node.sameAs), address: (node.address && typeof node.address === 'object') ? node.address : null };
  };
  const navFromHtml = (html, host) => {
    const h = S(html); const zones = [];
    for (const re of [/<nav\b[\s\S]*?<\/nav>/gi, /<header\b[\s\S]*?<\/header>/gi]) { const f = h.match(re); if (f) zones.push(...f); }
    const out = []; const seen = new Set();
    for (const zone of zones) {
      for (const a of (zone.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [])) {
        const href = S((a.match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1]);
        if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) continue;
        const abs = /^https?:\/\//i.test(href) ? href : (href.charAt(0) === '/' ? 'https://' + host + href : '');
        if (!abs || bare(hostOf(abs)) !== bare(host)) continue;
        const p = pathOf(abs); if (p === '/' || seen.has(p)) continue;
        seen.add(p); out.push({ url: abs, title: strip(a).slice(0, 80), path: p });
        if (out.length >= 12) return out;
      }
    }
    return out;
  };

  // ---- precedence: seo_profiles -> homepage schema -> Google Business Profile -> what the app sent ----
  const pick = (sources, read) => { for (const s of sources) { const v = S(read(s.value) || ''); if (v) return { value: v, source: s.name }; } return { value: '', source: '' }; };

  const from = (siteRow, extras) => {
    const row = (siteRow && typeof siteRow === 'object') ? siteRow : {};
    const x = (extras && typeof extras === 'object') ? extras : {};
    const req = x.request || {};
    const prof = x.profile || {};
    const gbp = x.gbp || {};
    const html = S(x.html || (x.home || {}).html);
    const domain = bare(row.domain || x.domain || req.domain || (x.home || {}).url || '');
    const site_id = S(row.site_id) || S(x.site_id) || (domain ? siteIdFor(domain) : '');
    const org = x.homepage_org || (html ? orgFromHtml(html) : null) || null;

    // canonical host: this run's probe, else the homepage's own canonical tag, else where the homepage request landed, else the stored
    // value, else the bare domain. A canonical tag on another domain is ignored.
    const canonTag = (S(html).match(/<link\b[^>]*>/gi) || []).find(t => /\brel\s*=\s*["']?canonical\b/i.test(t)) || '';
    const canonHost = hostOf((canonTag.match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1] || '');
    const landed = hostOf(x.final_url || (x.home || {}).url || '');
    const fromProbe = normHost(x.canonical_host || (x.probe || {}).canonical_host || '');
    // the site's own live URLs (ladder pages, published pages, sitemap) are evidence too: the host most of them use
    const voted = (() => { const c = {}; for (const u of (x.seen_hosts || [])) { const h = normHost(u.indexOf('/') >= 0 ? hostOf(u) || u : u); if (h && bare(h) === domain) c[h] = (c[h] || 0) + 1; }
      return Object.keys(c).sort((a, b) => c[b] - c[a] || a.length - b.length)[0] || ''; })();
    const candidates = [[fromProbe, 'probe'], [bare(canonHost) === domain ? canonHost : '', 'canonical tag'], [bare(landed) === domain ? landed : '', 'redirect'], [voted, 'live urls'], [normHost(row.canonical_host), 'stored'], [domain, 'domain']];
    const hit = candidates.find(c => c[0]) || [domain, 'domain'];
    const canonical_host = hit[0], host_source = hit[1];

    const SRC = [{ name: 'profile', value: prof }, { name: 'homepage_schema', value: org || {} }, { name: 'gbp', value: gbp }, { name: 'app', value: req }, { name: 'stored', value: { business_name: row.business_name, logo_url: row.logo_url } }];
    const nameHit = pick(SRC, (s) => s.business_name || s.name || s.title);
    const logoHit = pick(SRC, (s) => s.logo_url || s.logo || s.photo_url);
    const addr = (org && org.address && typeof org.address === 'object') ? org.address : {};
    const NAP_SRC = [{ name: 'profile', value: prof }, { name: 'homepage_schema', value: { street_address: addr.streetAddress, city: addr.addressLocality, region: addr.addressRegion, postal_code: addr.postalCode, country_code: addr.addressCountry, phone: (org || {}).telephone, public_email: (org || {}).email } },
      { name: 'gbp', value: { street_address: gbp.address, city: gbp.city, phone: gbp.phone } }, { name: 'app', value: req }];
    const street = pick(NAP_SRC, (s) => s.street_address), phone = pick(NAP_SRC, (s) => s.phone);
    const nap = { business_name: nameHit.value, street_address: street.value, city: pick(NAP_SRC, (s) => s.city).value, region: pick(NAP_SRC, (s) => s.region).value,
      postal_code: pick(NAP_SRC, (s) => s.postal_code).value, country_code: pick(NAP_SRC, (s) => s.country_code || s.country).value,
      phone: phone.value, public_email: pick(NAP_SRC, (s) => s.public_email || s.email).value, price_range: S(prof.price_range), source: street.source || phone.source || '' };
    const stored = jparse(row.nap_json, null);
    if (stored && !nap.street_address && !nap.phone) { Object.assign(nap, stored); nap.source = S(stored.source) || 'stored'; }

    // P2-2 (2026-10-12): the Site Describer answers with `products_or_services` — reading only `services` left services_json empty on every
    // site, so the brief's facts said `services: []` although the describer had found nine.
    const desc0 = x.description || {};
    // keyword-first (2026-10-19, SCHEDULING_KEYWORDS_PLAN.md §5.2 / §14.1): what the client SAID they sell ("What do you sell?" on Track my site,
    // seo_sites.declared_services) comes first and is never dropped by what a crawl read; it is kept apart as well, so SM.toRow writes it back
    // unchanged and the weekly Site Tracker can never overwrite it
    const declListOf = (v) => { if (Array.isArray(v)) return v; const j = jparse(v, null); return Array.isArray(j) ? j : listOf(v); };
    const declared_services = uniq([...declListOf(x.declared_services), ...declListOf(row.declared_services)].map(s => S(s).slice(0, 120))).filter(Boolean).slice(0, 30);
    const services = uniq([...declared_services, ...listOf(x.services), ...listOf(desc0.products_or_services), ...listOf(desc0.services), ...listOf(desc0.main_services), ...(jparse(row.services_json, []) || [])].map(s => S(s).slice(0, 120))).filter(Boolean).slice(0, 30);
    const navStored = jparse(row.nav_pages_json, []) || [];
    const navFresh = x.nav_pages || (html && canonical_host ? navFromHtml(html, canonical_host) : []);
    const nav_pages = (navFresh.length ? navFresh : navStored).map(p => ({ url: S(p.url), title: S(p.title), path: S(p.path) || pathOf(p.url) })).filter(p => p.url).slice(0, 12);

    const pages = (Array.isArray(x.pages) ? x.pages : []).map(p => ({ url: S(p.url), title: S(p.title), h1: S(p.h1), source: S(p.source) || 'sitemap', lastmod: S(p.lastmod),
      queries: Array.isArray(p.queries) ? p.queries : (jparse(p.queries_json, []) || []), http_status: Number(p.http_status) || 0, status_at: S(p.status_at) })).filter(p => p.url);

    const business_facts = S(req.business_facts || x.business_facts || row.business_facts).slice(0, 2000);
    const cta = S(req.cta || x.cta || row.cta).slice(0, 200);
    const mon = x.monitors || {};
    const brand_names = uniq([...listOf(mon.brand_names), ...listOf(x.brand_names), ...listOf(row.brand_names), nameHit.value].filter(Boolean));
    const competitors = uniq([...listOf(mon.competitors), ...listOf(x.competitors), ...listOf(row.competitors)].map(bare).filter(d => d && d !== domain)).slice(0, 8);
    const accreditation = S(x.accreditation || row.accreditation);
    const updated_at = S(x.updated_at) || S(row.model_updated_at) || new Date().toISOString();

    return { site_id, domain, canonical_host, host_source, home_url: 'https://' + canonical_host + '/',
      business_name: nameHit.value, name_source: nameHit.source, logo_url: logoHit.value, logo_source: logoHit.source,
      nap, services, declared_services, nav_pages, pages, business_facts, cta, brand_names, competitors, accreditation,
      model_updated_at: updated_at, sources: { profile: !!prof.site_id || !!prof.business_name, homepage_schema: !!org, gbp: !!(gbp.name || gbp.phone), app: !!(req.business_facts || req.cta || req.business_name), html: !!html } };
  };

  // every URL the agent emits for a site goes through here: https, the canonical host, no double slash
  const siteUrl = (model, path) => {
    const p = S(path);
    if (/^https?:\/\//i.test(p)) return p;
    const host = normHost((model || {}).canonical_host || (model || {}).domain || '');
    const tail = p ? ('/' + p).replace(/\/{2,}/g, '/') : '/';
    return 'https://' + host + tail;
  };
  const apiTarget = (model) => bare((model || {}).domain || (model || {}).canonical_host || '');   // DataForSEO and the other APIs keep the bare domain
  const name = (model) => S((model || {}).business_name) || bare((model || {}).domain || '');
  const nap = (model) => ((model || {}).nap && typeof model.nap === 'object') ? model.nap : { business_name: '', street_address: '', city: '', region: '', postal_code: '', country_code: '', phone: '', public_email: '', price_range: '', source: '' };
  const services = (model) => Array.isArray((model || {}).services) ? model.services : [];
  const pages = (model) => Array.isArray((model || {}).pages) ? model.pages : [];
  const facts = (model) => {
    const t = S((model || {}).business_facts) + ' ' + S(((model || {}).nap || {}).price_range);
    return { business_facts: S((model || {}).business_facts), cta: S((model || {}).cta), accreditation: S((model || {}).accreditation),
      pricing: /(aed|usd|\$|€|£|price|pricing|cost|fee|per month|per user|from \d)/i.test(t),
      timeline: /(\d+\s*(day|week|month|year)|timeline|go.?live|turnaround|within \d)/i.test(t) };
  };
  // a page of the inventory answers a keyword when it already gets impressions for it, or when at least 75% of the keyword's
  // meaningful words are in its slug or title (D11; keep it even while the inventory is empty).
  const MATCH_MIN = 0.75;
  // R35 (2026-10-16, re-rating 2026-10-15): the words were compared literally, so "d365 finance dubai" did not match a page titled
  // "Dynamics 365 Finance & Operations UAE" and the report told the owner that page "does not target" the search. Three rules, applied
  // to BOTH sides before anything is compared: the product's own short names are written out (d365 = dynamics 365, f&o = finance and
  // operations), a word is compared on a light stem (invoice / invoices / invoicing), and an emirate in the SEARCH is covered by a page
  // about the UAE ("emirate ⊂ uae" — never the other way round: a Dubai page does not answer every UAE search).
  const SYN = [[/\bd\s?365\b/g, 'dynamics 365'], [/\bdynamics365\b/g, 'dynamics 365'], [/\bf\s?&\s?o\b|\bfno\b/g, 'finance operations'], [/\bunited arab emirates\b/g, 'uae'],
    [/\babu dhabi\b/g, 'abudhabi'], [/\bras al khaimah\b/g, 'rasalkhaimah'], [/\bumm al quwain\b/g, 'ummalquwain'], [/\bal ain\b/g, 'alain']];
  const EMIRATES = new Set(['dubai', 'abudhabi', 'sharjah', 'ajman', 'fujairah', 'rasalkhaimah', 'rak', 'ummalquwain', 'alain']);
  const norm = (s) => { let t = S(s).toLowerCase().replace(/&amp;/g, '&'); for (const [re, to] of SYN) t = t.replace(re, to); return t; };
  const stem = (t) => t.length >= 5 ? t.replace(/(ings?|ed|es|(?<!s)s)$/, '').replace(/e$/, '') : t;   // business = businesses, invoice = invoicing
  const matchTerms = (s) => uniq(termsOf(norm(s)).map(stem));
  // a keyword term is covered by a page's terms: the same stem, or an emirate in the search against a page about the UAE
  const covers = (set, t) => set.includes(t) || (EMIRATES.has(t) && (set.includes('uae') || set.includes('emirat')));
  const shareIn = (want, set) => want.length ? want.filter(t => covers(set, t)).length / want.length : 0;
  // R56: a listing page (the blog / insights index, a category, a tag) gets impressions for every article it lists; when a dedicated
  // page matches the same search by its own slug or title, the dedicated page is the one that answers it
  const LISTING = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:insights|blog|blogs|news|articles|resources|posts|updates|knowledge|learn|library|stories|press|media|case-studies)\/?$|\/(?:category|categories|tag|tags|page|author|topics?)\/[^/]+\/?$/i;
  const isListing = (u) => { const p = pathOf(u).replace(/[?#].*$/, ''); return LISTING.test(p); };
  const untitled = (model) => pages(model).filter(p => !S(p.title) && !S(p.h1));
  // RV-1 (2026-10-21): a page whose address answered 404 / 410 when it was last read (redirects followed: the bare host 308s to www, which
  // 404s) is GONE. It is still in the inventory (Google keeps showing it), but no advice may point at it: matchPage never returns it as
  // "the page that answers this search", and the readers list it as a redirect to make (v5/code/_gone.js). Unknown (0) is not gone.
  const isGone = (p) => { const n = Number((p || {}).http_status) || 0; return n === 404 || n === 410; };
  // section 189 (production review 2026-11-12): an address that answers a redirect (3xx to another path, read by the daily page watch) is not a
  // page: no search is matched to it and no rule names it as the page for a search
  const isMoved = (p) => { const n = Number((p || {}).http_status) || 0; return n >= 300 && n < 400; };
  const gonePages = (model) => pages(model).filter(isGone);
  // ---- K8 (2026-10-21, KW-MATCH): the page that is ABOUT the search, not only the page that repeats its words ----
  // The 75% word rule missed techand.ai's live "AI & Automation | What We Do | Tech&" (/whatwedo/ai-automation) for "ai consulting dubai"
  // (1 of 3 words) and the ladder planned a new top page beside it; it also let "it consulting services dubai" claim an AI consulting page
  // on "consulting services dubai" alone. Now: brand, place and generic service words ("consulting", "services", "company", "dubai") never
  // decide a match; what is left (the search's core words) must be on the page, weighted by how rare each word is on this site (IDF: a word
  // on every page proves nothing); the page's title / H1, address and Search Console searches are the evidence, in that order; a page whose
  // own words belong to another service of the client is never the answer; an article is not the answer to a buying search; a gone page
  // answers nothing. Every hit carries `confidence` (0-1), `confidence_label` and `evidence` in plain words; a weaker one is `may_overlap`
  // (pageMatch), which callers report as "may overlap" and never as the page.
  const GENERIC = new Set(['consulting', 'consultant', 'consultants', 'consultancy', 'consultancies', 'service', 'services', 'company', 'companies', 'agency', 'agencies',
    'firm', 'firms', 'provider', 'providers', 'solution', 'solutions', 'expert', 'experts', 'specialist', 'specialists', 'partner', 'partners', 'professional', 'professionals',
    'team', 'teams', 'best', 'top', 'near', 'me', 'leading', 'trusted', 'certified', 'official', 'online', 'local', 'affordable', 'cheap', 'home', 'page', 'website', 'site']);
  const COMMERCIAL = new Set(['consulting', 'consultant', 'consultants', 'consultancy', 'service', 'services', 'company', 'companies', 'agency', 'agencies', 'firm', 'firms',
    'provider', 'providers', 'solution', 'solutions', 'expert', 'experts', 'specialist', 'specialists', 'partner', 'partners', 'hire', 'price', 'pricing', 'cost', 'quote']);
  const PLACES = new Set(['uae', 'gcc', 'mena', 'emirates', 'emirate', 'middle', 'east', 'saudi', 'arabia', 'ksa', 'riyadh', 'jeddah', 'dammam', 'qatar', 'doha', 'oman', 'muscat',
    'bahrain', 'manama', 'kuwait', 'egypt', 'cairo', 'uk', 'london', 'usa', 'india', 'pakistan', 'karachi', 'lahore', 'singapore', 'europe', 'gulf', 'dxb', 'difc', 'dafza']);
  // the kind of service a search or a page is about: "crm consulting" is not answered by a "CRM implementation" page (the words left are the same)
  const KIND = { consulting: 'consulting', consultant: 'consulting', consultants: 'consulting', consultancy: 'consulting', advisory: 'consulting', implementation: 'implementation', implement: 'implementation',
    migration: 'migration', integration: 'integration', support: 'support', training: 'training', course: 'training', courses: 'training', pricing: 'pricing', price: 'pricing', cost: 'pricing',
    audit: 'audit', development: 'development', licensing: 'licensing', license: 'licensing', licence: 'licensing', jobs: 'jobs', careers: 'jobs', career: 'jobs', hosting: 'hosting', outsourcing: 'outsourcing' };
  const kindsOf = (s) => uniq(tokensOf(norm(s)).map(t => KIND[t]).filter(Boolean));
  const ARTICLE = /\/(?:insights|blog|blogs|news|articles|resources|posts|updates|knowledge|learn|library|stories|press|media|guides?)\/[^/]+/i;
  const svcList = (model) => (model && Array.isArray(model.declared_services) && model.declared_services.length) ? model.declared_services : services(model);
  // the client's own name ("Tech&", "techand"): never a topic word, unless the word also names one of its services ("ERP Partners" sells ERP)
  const brandWords = (model) => { const m = model || {}; const label = bare(m.domain || m.canonical_host || '').split('.')[0].replace(/[^a-z0-9]/g, '');
    const svc = new Set(svcList(m).flatMap(sv => tokensOf(norm(sv))));
    return new Set([...(m.brand_names || []), m.business_name].flatMap(b => tokensOf(norm(b))).concat(label ? [label] : []).filter(t => t.length > 2 && !svc.has(t))); };
  // the words that say WHAT a text is about: no stop / filler / generic / place / brand word, light stem, synonyms written out
  const coreTerms = (s, brands) => uniq(tokensOf(norm(s)).filter(t => t.length > 1 && !STOP.has(t) && !FILLER.has(t) && !GENERIC.has(t) && !PLACES.has(t) && !EMIRATES.has(t) && !(brands && brands.has(t))).map(stem));
  const slugText = (u) => pathOf(u).replace(/[?#].*$/, '').replace(/\.[a-z]{2,5}$/i, '').replace(/[\/_-]+/g, ' ');
  const fieldsOf = (p, brands) => ({ title: coreTerms(S(p.title) + ' ' + S(p.h1), brands), own: coreTerms(S(p.title) + ' ' + S(p.h1) + ' ' + slugText(p.url), brands),
    slug: coreTerms(slugText(p.url), brands), desc: coreTerms(S(p.description), brands),
    queries: (p.queries || []).filter(q => (Number((q || {}).impressions) || 0) > 0).map(q => coreTerms(S((q || {}).query || (q || {}).keyword), brands)) });
  // the client's services a set of core words belongs to (declared first): a service is hit when at least half its own core words are there
  const serviceHits = (model, terms, brands) => { const set = new Set(terms); const out = [];
    for (const sv of svcList(model)) { const st = coreTerms(sv, brands); if (!st.length) continue; const have = st.filter(t => set.has(t)).length; if (have >= Math.max(1, Math.ceil(st.length / 2))) out.push(S(sv)); }
    return out; };
  const MATCH_CONF = { page: 0.75, overlap: 0.4, article_cap: 0.6, high: 0.85 };
  const confLabel = (c) => c >= MATCH_CONF.high ? 'high' : c >= MATCH_CONF.page ? 'medium' : 'low';
  const topicMatch = (model, keyword, inv, opts) => {
    const o = opts || {}; const brands = brandWords(model); const core = coreTerms(keyword, brands); if (!core.length) return { best: null, overlap: null, core };
    const commercial = tokensOf(norm(keyword)).some(t => COMMERCIAL.has(t)); const kKinds = kindsOf(keyword);
    const docs = inv.map(p => ({ p, f: fieldsOf(p, brands) }));
    const N = docs.length || 1; const df = (t) => docs.filter(d => covers(d.f.own, t)).length;
    const w = new Map(core.map(t => [t, Math.log((N + 1) / (df(t) + 1)) + 1]));   // IDF: a word on every page of the site weighs least
    const W = core.reduce((a, t) => a + w.get(t), 0);
    const kSvc = serviceHits(model, core, brands);
    const kSvcTerms = new Set(kSvc.flatMap(sv => coreTerms(sv, brands)));
    const ignored = uniq(tokensOf(norm(keyword)).filter(t => GENERIC.has(t) || PLACES.has(t) || EMIRATES.has(t) || brands.has(t)));
    let best = null, overlap = null;
    const better = (a, b) => !b || a.confidence > b.confidence + 1e-9 || (Math.abs(a.confidence - b.confidence) < 1e-9 && (a.search_queries_about > b.search_queries_about || (o.isPref && o.isPref(a.url) && !o.isPref(b.url))));
    for (const { p, f } of docs) {
      if (o.skip && o.skip(p)) continue;
      const qAbout = f.queries.filter(q => core.every(t => covers(q, t)));   // its Search Console searches that carry every core word of this one
      const field = (t) => covers(f.title, t) ? 1 : covers(f.slug, t) ? 0.9 : qAbout.length >= 2 ? 1 : f.queries.filter(q => covers(q, t)).length >= 2 ? 0.85 : qAbout.length === 1 ? 0.7 : covers(f.desc, t) ? 0.6 : 0;
      const cov = core.reduce((a, t) => a + w.get(t) * field(t), 0) / W;
      if (cov <= 0) continue;
      const pSvc = serviceHits(model, f.own, brands);
      if (kSvc.length && pSvc.length && !pSvc.some(sv => kSvc.includes(sv))) continue;   // another service of the client: never the answer, not even "may overlap"
      // focus: how much of the page's own title is this search (or the client service it belongs to); a page about five things is a weaker answer
      const own = f.title.length ? f.title : f.slug;
      const focus = own.length ? own.filter(t => core.includes(t) || kSvcTerms.has(t)).length / own.length : 0;
      let conf = cov * (0.8 + 0.2 * focus);
      const article = ARTICLE.test(pathOf(p.url)) || isListing(p.url);
      if (commercial && article) conf = Math.min(conf, MATCH_CONF.article_cap);   // an article about the subject is not the page that sells it
      const pKinds = kindsOf(S(p.title) + ' ' + S(p.h1) + ' ' + slugText(p.url)); const kindClash = kKinds.length && pKinds.length && !pKinds.some(k => kKinds.includes(k));
      if (kindClash) conf = Math.min(conf, MATCH_CONF.article_cap);   // "crm consulting" vs a "CRM implementation" page: another kind of service
      const untitled = !S(p.title) && !S(p.h1);
      if (untitled && qAbout.length < 2) conf = Math.min(conf, MATCH_CONF.article_cap);   // an address alone is not enough to call it the page (R34: titles not read yet)
      conf = Math.round(conf * 100) / 100;
      const inTitle = core.filter(t => covers(f.title, t)), inSlug = core.filter(t => !covers(f.title, t) && covers(f.slug, t));
      const ev = [];
      if (inTitle.length) ev.push('its title' + (S(p.title) ? ' "' + S(p.title).replace(/&amp;/g, '&') + '"' : '') + ' is about ' + inTitle.map(t => '"' + t + '"').join(' and '));
      if (inSlug.length) ev.push('its address ' + pathOf(p.url) + ' carries ' + inSlug.map(t => '"' + t + '"').join(' and '));
      if (qAbout.length) ev.push(qAbout.length + ' of its Search Console searches ' + (qAbout.length === 1 ? 'is' : 'are') + ' about it');
      const shared = pSvc.find(sv => kSvc.includes(sv));
      if (shared) ev.push('both are about your service "' + shared + '"');
      if (commercial && article) ev.push('it is an article, not the page that sells this service');
      if (kindClash) ev.push('it is about ' + pKinds.join(' / ') + ', the search asks for ' + kKinds.join(' / '));
      if (untitled && qAbout.length < 2) ev.push('its title was not read yet');
      if (!ev.length) ev.push('some of its words are about this search');
      const hit = { url: p.url, title: p.title, source: p.source, matched_by: inTitle.length ? 'title' : inSlug.length ? 'slug' : qAbout.length ? 'query' : 'topic', score: conf, impressions: 0,
        confidence: conf, confidence_label: confLabel(conf), search_queries_about: qAbout.length, article, pass: 'topic',
        evidence: ev.join(', ') + (ignored.length ? ' (' + ignored.map(t => '"' + t + '"').join(', ') + ' left out as too general)' : '') };
      if (conf + 1e-9 >= MATCH_CONF.page) { if (better(hit, best)) best = hit; }
      else if (conf + 1e-9 >= MATCH_CONF.overlap && better(hit, overlap)) overlap = hit;
    }
    return { best, overlap, core };
  };
  // { match, may_overlap }: `match` is the page that answers the search (or null), `may_overlap` a weaker candidate to mention, never to act on
  const pageMatch = (model, keyword, prefer) => {   // `prefer`: a URL that wins a tie (the page Search Console itself credits for the search)
    const prefKey = prefer ? bare(hostOf(prefer)) + pathOf(prefer).replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase() : "";
    const isPref = (u) => !!prefKey && (bare(hostOf(u)) + pathOf(u).replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase()) === prefKey;
    const want = matchTerms(keyword); if (!want.length) return { match: null, may_overlap: null };
    const key = tokensOf(keyword).join(' ');
    const inv = pages(model).filter(p => !isGone(p) && !isMoved(p));   // RV-1: a gone page answers nothing; section 189: nor does an address that redirects
    const brands = brandWords(model); const core = coreTerms(keyword, brands);
    const kSvc = core.length ? serviceHits(model, core, brands) : [];
    const otherService = (p) => { if (!kSvc.length) return false; const ps = serviceHits(model, fieldsOf(p, brands).own, brands); return ps.length > 0 && !ps.some(sv => kSvc.includes(sv)); };
    const byQuery = [];
    for (const p of inv) {
      const q = (p.queries || []).find(x => tokensOf(x.query || x.keyword || x).join(' ') === key && (Number((x || {}).impressions) || 0) > 0);
      if (q) byQuery.push({ url: p.url, title: p.title, source: p.source, matched_by: 'query', score: 1, impressions: Number(q.impressions) || 0,
        confidence: 1, confidence_label: 'high', pass: 'query', evidence: 'Google already shows it for this exact search (' + (Number(q.impressions) || 0) + ' impressions in Search Console)' });
    }
    byQuery.sort((a, b) => Number(isListing(a.url)) - Number(isListing(b.url)) || b.impressions - a.impressions);
    const qHit = byQuery[0] || null;
    const listingOf = (lst, best) => ({ url: lst.url, impressions: lst.impressions,
      note: 'Google currently shows ' + pathOf(lst.url) + ' (a listing page) for this search; the page that is about it is ' + pathOf(best.url) });
    if (qHit && !isListing(qHit.url)) { const lst = byQuery.find(x => isListing(x.url)); return { match: lst ? { ...qHit, listing: listingOf(lst, qHit) } : qHit, may_overlap: null }; }
    let best = null;
    for (const p of inv) {
      if (qHit && isListing(p.url)) continue;   // R56: looking for the dedicated page behind a listing's impressions
      const slug = matchTerms(pathOf(p.url).replace(/\.[a-z]{2,5}$/i, ''));
      const title = matchTerms(S(p.title) + ' ' + S(p.h1));
      const inSlug = shareIn(want, slug);
      const inTitle = shareIn(want, title);
      const score = Math.max(inSlug, inTitle);
      if (score + 1e-9 < MATCH_MIN) continue;
      // K8: the 75% may be made of generic and place words only when the search's core words are on the page too ("it consulting services
      // dubai" is not an AI consulting page), and never on a page of another service of the client
      if (core.length && !core.every(t => covers(slug, t) || covers(title, t))) continue;
      if (otherService(p)) continue;
      if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && isPref(p.url) && !isPref(best.url))) { const sc = Math.round(score * 100) / 100;
        best = { url: p.url, title: p.title, source: p.source, matched_by: inSlug >= inTitle ? 'slug' : 'title', score: sc, impressions: 0, confidence: sc, confidence_label: confLabel(sc), pass: 'words',
          evidence: (inSlug >= inTitle ? 'its address ' + pathOf(p.url) : 'its title "' + S(p.title).replace(/&amp;/g, '&') + '"') + ' carries ' + Math.round(score * 100) + '% of the words of the search' }; }
    }
    let overlap = null;
    if (!best) { const t = topicMatch(model, keyword, inv, { skip: (p) => !!qHit && isListing(p.url), isPref }); best = t.best; overlap = t.overlap; }
    if (qHit && best) return { match: { ...best, listing: listingOf(qHit, best) }, may_overlap: null };
    const match = qHit || best;
    return { match, may_overlap: match || !overlap ? null : { ...overlap, note: 'may overlap: ' + pathOf(overlap.url) + ' touches this search (' + overlap.evidence + '), but not closely enough to call it the page for it' } };
  };
  const matchPage = (model, keyword, prefer) => pageMatch(model, keyword, prefer).match;
  // A-22 (2026-10-17): how well ONE page of the inventory targets a search by its own words (slug or title / H1, the matchPage rule), so a
  // caller that already knows the page Google ranks can ask whether another page targets the search more closely - never to replace it
  const pageScore = (page, keyword) => { const p = page || {}; const want = matchTerms(keyword); if (!want.length || !S(p.url)) return null;
    return Math.round(Math.max(shareIn(want, matchTerms(pathOf(p.url).replace(/\.[a-z]{2,5}$/i, ''))), shareIn(want, matchTerms(S(p.title) + ' ' + S(p.h1)))) * 100) / 100; };
  // R35: how much of a search a page's OWN title / H1 holds (null when the page's title was never read) - the only evidence that may call
  // a page "about something else"
  // the words of a spoken / long-tail search that say nothing about the subject ("which ... can help ... in the uae")
  const FILLER = new Set(['which', 'what', 'how', 'why', 'when', 'where', 'who', 'can', 'could', 'help', 'helps', 'best', 'top', 'near', 'me', 'is', 'are', 'do', 'does', 'should', 'will', 'would', 'get', 'need', 'i', 'we', 'you']);
  const titleShare = (page, keyword) => { const p = page || {}; if (!S(p.title) && !S(p.h1)) return null;
    const want = uniq(termsOf(norm(keyword)).filter(t => !FILLER.has(t)).map(stem)); if (!want.length) return null; const set = matchTerms(S(p.title) + ' ' + S(p.h1));
    return { share: Math.round(shareIn(want, set) * 100) / 100, have: want.filter(t => covers(set, t)).length, of: want.length, missing: want.filter(t => !covers(set, t)) }; };
  // ---- W05-B (2026-10-30, page-quality BEFORE_AFTER K4): is this page really THE page for the search, before a run rewrites its address? ----
  // The content run took /dynamics-365-project-operations-uae (title not on file, matched by its address only: "dynamics", "365", "uae") as the
  // page to improve for "dynamics 365 partner dubai", wrote the partner page onto that address, and the hold waved it through as a refresh.
  // An address is not evidence of what a page is about. A page is confirmed only by its OWN words: its title or main heading (from the
  // inventory or read in this run, `more.texts`), or a Search Console search it earns impressions for, where that text (1) carries every core
  // word of the search, (2) carries 75% of all its words, and (3) is ABOUT the search: its rarest word on this site is one of the search's own,
  // or the words it adds (not the brand, a place, the kind of service or the form of the page) weigh under a third of the whole. "Dynamics 365
  // Project Operations Implementation UAE" adds "project" and "operations" (rare) to "dynamics 365" (on every page): about something else.
  // Returns { ok, by, text, evidence, why }; never throws; with nothing to read, ok is false (the caller writes a new page and says so).
  const confirmPage = (model, page, keyword, more) => {
    const p = page || {}; const o = more || {};
    const m = model || {}; const brands = brandWords(m);
    const core = coreTerms(keyword, brands);
    const want = uniq(termsOf(norm(keyword)).filter(t => !FILLER.has(t)).map(stem));
    const shortUrl = pathOf(p.url);
    if (!core.length || !want.length) return { ok: false, by: '', text: '', evidence: '', why: 'the search has no word that says what it is about, so no page can be confirmed as its page' };
    // the kind of service ("implementation", "support") and the form of the page ("guide", "checklist", a year) say how a page answers, not what about
    const FORM = ['guide', 'guides', 'buyer', 'buyers', 'complete', 'ultimate', 'definitive', 'explained', 'explain', 'overview', 'introduction', 'intro', 'checklist', 'faq', 'faqs',
      'tip', 'tips', 'everything', 'know', 'need', 'basic', 'basics', 'beginner', 'beginners', 'step', 'steps', 'updated', 'latest'];
    const kindStems = new Set([...Object.keys(KIND), ...FORM].map(stem));
    const inv = pages(m); const N = inv.length || 1;
    const docs = inv.map(x => fieldsOf(x, brands).own);
    const wOf = (t) => { const df = docs.filter(d => covers(d, t)).length; return Math.log((N + 1) / (df + 1)) + 1; };
    const cands = [];
    const add = (text, by) => { const t = S(text).replace(/&amp;/g, '&'); if (t) cands.push({ text: t, by }); };
    add(p.title, 'its title'); add(p.h1, 'its main heading');
    for (const t of (Array.isArray(o.texts) ? o.texts : [])) if (t && S(t.text)) add(t.text, S(t.by) || 'its title as read now');
    for (const q of (Array.isArray(p.queries) ? p.queries : queriesOf(p))) if ((Number((q || {}).impressions) || 0) > 0) add((q || {}).query || (q || {}).keyword, 'a search it earns impressions for in Search Console');
    if (!cands.length) return { ok: false, by: '', text: '', evidence: '', why: shortUrl + ' has no title, main heading or Search Console search on file, and an address alone does not say what a page is about' };
    let best = null;
    for (const c of cands) {
      const tt = coreTerms(c.text, brands); if (!tt.length) continue;
      const allCore = core.every(t => covers(tt, t));
      const share = shareIn(want, matchTerms(c.text));
      const extra = uniq(tt.filter(t => !core.includes(t) && !kindStems.has(t) && !/^(?:19|20)\d\d$/.test(t)));
      const own = core.filter(t => covers(tt, t)).reduce((a, t) => a + wOf(t), 0);
      const add2 = extra.reduce((a, t) => a + wOf(t), 0);
      const focus = own + add2 > 0 ? own / (own + add2) : 0;
      // about the search: its rarest word is one of the search's own (an article title that only describes more, "the cost of non-compliance:
      // UAE e-invoicing penalties and mitigation costs", keeps it), or what it adds weighs under a third ("d365 operations uae", 0.58 on
      // client A's site, adds the rarer "operations" to "dynamics 365": not the page for "dynamics 365 partner dubai")
      const ws = tt.filter(t => !kindStems.has(t) && !/^(?:19|20)\d\d$/.test(t)).map(t => [t, wOf(t)]);
      const maxW = ws.reduce((mx, x) => Math.max(mx, x[1]), 0);
      const rarestOwn = ws.some(([t, w]) => core.includes(t) && w + 1e-9 >= maxW);
      const ok = allCore && share + 1e-9 >= MATCH_MIN && (rarestOwn || focus > 0.67 + 1e-9);
      const said = uniq(tokensOf(norm(c.text)).filter(w => extra.includes(stem(w))));   // the page's own words, not their stems, for the reason
      const r = { ok, by: c.by, text: c.text, focus: Math.round(focus * 100) / 100, share: Math.round(share * 100) / 100, extra: said.length ? said : extra };
      if (!best || (r.ok && !best.ok)) best = r;   // the first text read (the title before the searches) explains a refusal
      if (ok) break;
    }
    if (!best) return { ok: false, by: '', text: '', evidence: '', why: 'the title and searches of ' + shortUrl + ' say nothing about this search' };
    if (best.ok) return { ok: true, by: best.by, text: best.text, evidence: best.by + ' "' + best.text + '" is about this search', why: '' };
    return { ok: false, by: best.by, text: best.text, evidence: '',
      why: best.by + ' "' + best.text + '" is about ' + (best.extra.length ? best.extra.map(t => '"' + t + '"').join(' and ') : 'something else') + ', not this search, so ' + shortUrl + ' is not the page for it' };
  };
  // R34: the pages whose title was never read, so a caller can say what it judged on the address alone instead of reading nothing silently
  const titleGap = (model) => { const all = pages(model); const u = untitled(model);
    return { pages: all.length, untitled: u.length, urls: u.slice(0, 12).map(p => p.url),
      note: u.length ? u.length + ' of the ' + all.length + ' pages of the site have no title on file yet (the weekly site check reads them a batch at a time), so they were judged by their address only' : '' }; };
  // R55: a URL of the site as the site serves it (canonical host); another site's URL is returned as it is
  const canonUrl = (model, u) => { const h = hostOf(u); if (!h || bare(h) !== bare((model || {}).domain || (model || {}).canonical_host || '')) return S(u); return siteUrl(model, pathOf(u)); };
  // D11: a stored seo_pages row carries its queries as the JSON string `queries_json`, so both shapes are accepted here
  const queriesOf = (p) => Array.isArray(p.queries) ? p.queries : (jparse(p.queries_json, []) || []);
  const withPages = (model, more) => ({ ...model, pages: (() => { const seen = new Set(); const out = [];
    for (const p of [...pages(model), ...(Array.isArray(more) ? more : [])]) { const u = S(p.url); if (!u) continue; const k = pathOf(u).replace(/\/$/, '').toLowerCase();
      if (seen.has(k)) { const old = out.find(o => pathOf(o.url).replace(/\/$/, '').toLowerCase() === k); if (old) { old.title = old.title || S(p.title); old.h1 = old.h1 || S(p.h1); old.lastmod = old.lastmod || S(p.lastmod); const q = queriesOf(p); if (q.length) old.queries = q;
        // RV-1: the newest reading of the address wins (a page that came back after a redirect was added is live again)
        if ((Number(p.http_status) || 0) && S(p.status_at) >= S(old.status_at)) { old.http_status = Number(p.http_status) || 0; old.status_at = S(p.status_at); } } continue; }
      seen.add(k); out.push({ url: u, title: S(p.title), h1: S(p.h1), source: S(p.source) || 'sitemap', lastmod: S(p.lastmod), queries: queriesOf(p), http_status: Number(p.http_status) || 0, status_at: S(p.status_at) }); }
    return out; })() });
  // the model exactly as it was stored (seo_sites row or a seo_cache value), with its own timestamp -- never "now", so isFresh() is honest
  const stored = (row) => { const r = (row && typeof row === 'object') ? row : {}; return (S(r.canonical_host) || S(r.model_updated_at)) ? from(r, {}) : null; };
  const FRESH_DAYS = 7;
  const ageDays = (model) => { const t = Date.parse(S((model || {}).model_updated_at)); return Number.isFinite(t) ? (Date.now() - t) / 864e5 : Infinity; };
  const isFresh = (model, days) => !!(model && S(model.canonical_host) && ageDays(model) < (Number(days) > 0 ? Number(days) : FRESH_DAYS));
  // exactly the seo_sites columns the model owns (plus the two keys), ready to merge into a site row or a cache value
  const COLUMNS = ['site_id', 'domain', 'canonical_host', 'business_name', 'logo_url', 'nap_json', 'services_json', 'nav_pages_json', 'business_facts', 'cta', 'brand_names', 'competitors', 'accreditation', 'model_updated_at', 'declared_services'];
  const toRow = (model) => { const m = model || {};
    return { site_id: S(m.site_id), domain: S(m.domain), canonical_host: S(m.canonical_host), business_name: S(m.business_name), logo_url: S(m.logo_url),
      nap_json: JSON.stringify(nap(m)), services_json: JSON.stringify(services(m)), nav_pages_json: JSON.stringify((m.nav_pages || []).map(p => ({ url: p.url, title: p.title }))),
      business_facts: S(m.business_facts).slice(0, 2000), cta: S(m.cta).slice(0, 200), brand_names: (m.brand_names || []).join(', ').slice(0, 500),
      competitors: (m.competitors || []).join(', ').slice(0, 500), accreditation: S(m.accreditation).slice(0, 200), model_updated_at: S(m.model_updated_at),
      declared_services: JSON.stringify(Array.isArray(m.declared_services) ? m.declared_services : []) };
  };
  // B4-1 / B4-2 (2026-10-15, benchmark area 4): the measurement columns belong to the row, so the kit emits them — a Data Table
  // node auto-maps every field it is given, and a row that is short of a column is as wrong as one that carries a stray field.
  // The model itself measures nothing: these are the defaults the Site Tracker's own judgement is written over
  // (v5/code/Page_Inventory_Site.js), and `''` for decay_state means "never measured", never "steady".
  const num0 = (v) => (Number(v) || 0);
  const pageRows = (model) => pages(model).map(p => ({ site_id: S((model || {}).site_id), url: S(p.url), title: S(p.title).slice(0, 300), h1: S(p.h1).slice(0, 300),
    source: S(p.source) || 'sitemap', lastmod: S(p.lastmod), queries_json: JSON.stringify(p.queries || []), updated_at: S((model || {}).model_updated_at) || new Date().toISOString(),
    clicks: num0(p.clicks), impressions: num0(p.impressions), position: num0(p.position), prev_clicks: num0(p.prev_clicks), yoy_clicks: num0(p.yoy_clicks),
    decay_state: S(p.decay_state), decay_pct: num0(p.decay_pct), decay_lost: num0(p.decay_lost), decay_kind: S(p.decay_kind),
    decay_basis: S(p.decay_basis).slice(0, 900), measured_at: S(p.measured_at),
    http_status: num0(p.http_status), status_at: S(p.status_at) }));   // RV-1: what the address answered when it was last read (0 = not read)
  // ---- C-7 (re-rating 2026-10-17): ONE page state per keyword, read by the Rank Tracker AND the Site Tracker (and so by the cadence) ----
  // In one morning the Rank Tracker said of "ai consulting" "…/ai-copilot-advisory-uae already answers this search - refresh that page"
  // while the Site Tracker said "fix the four drafts that failed the quality check and run them again", and of "it consulting dubai"
  // "write the main page" while the Site Tracker and the cadence said "written today, failed QA, fix it". The order of evidence is one:
  // a LIVE page of the site that answers the search wins (refresh it; a draft written for the search is retired, never a second page);
  // then a written draft (publish it); then a draft that failed its quality check (fix it and run it again); then a run that wrote nothing.
  // in: { keyword, covered_url, written, not_ready, reasons (array or '; ' text), started } -> { state, text } (text: the parenthesis a list uses)
  const pageStep = (o) => {
    const c = o || {}, kw = S(c.keyword), why = (Array.isArray(c.reasons) ? c.reasons : S(c.reasons).split(/;\s+/)).map(S).filter(Boolean).slice(0, 2).join('; ').slice(0, 220);
    if (S(c.covered_url)) return { state: 'covered', text: S(c.covered_url) + ' already answers this search — refresh that page, do not publish a second one'
      + (c.not_ready || c.written ? '; the draft written for "' + kw + '" is not needed (use its text to refresh that page)' : '') };
    if (c.written) return { state: 'written', text: 'already written — publish it' };
    if (c.not_ready) return { state: 'not_ready', text: 'written, but the draft did not pass the quality check' + (why ? ' (' + why + ')' : '') + ' — fix it and run it again; do not publish it as it is' };
    if (c.started) return { state: 'started', text: 'a page run was started for it but no page was written — it is written again' };
    return { state: 'planned', text: '' };
  };
  return { from, stored, siteUrl, apiTarget, name, nap, services, pages, facts, matchPage, pageMatch, MATCH_CONF, withPages, toRow, pageRows, COLUMNS, isFresh, ageDays, FRESH_DAYS, MATCH_MIN,
    titleShare, titleGap, canonUrl, isListing, pageScore, pageStep, isGone, isMoved, gonePages, confirmPage,
    helpers: { bare, normHost, hostOf, siteIdFor, termsOf, pathOf, orgFromHtml, navFromHtml, matchTerms, coreTerms } };
})();
// ---- the pages written and not yet published, and the ladders being written: ONE rule for the Content Cadence and the ladder mode ----
// F-A1 / A-12 (2026-10-17, re-rating exec 770): the ladder mode counted the site's waiting pages its own way (published keywords left
// out, ladder rows ignored) and then wrote a sixth waiting page and started a seventh active ladder while the Content Cadence - the
// owner of both limits (`_site.max_waiting`, `_site.max_active` in seo_ladder_settings) - would have written nothing. Both now ask this
// kit, inlined by the build into *Cadence Plan* (Content Cadence) and *Ladder Plan* (main workflow); the web app mirrors the same rule in
// app/server/src/services/cadence.ts (pile-up) and ladders.ts (focus).
//   waiting(): the Content Cadence's pile-up count, unchanged in meaning (FIX_PLAN D5, R1, R111): a keyword waits when a content-log row
//   of the last `days` says `written` or `not_ready`, or when a ladder row says its page was written (A-20: `writing`, `written` or
//   `not_ready`) and the content log proves it with such a row and no published page. Each keyword counts once; a failed draft
//   (`not_ready`) is labelled `needs_fix`.
//   focus(): which Auto ladders the cadence writes now. The `max_active` highest-priority Auto ladders (status active / queued, main
//   keyword not set aside) that still have a planned page to write are active; the rest wait as Queued. `won` is not judged here (no
//   rank history is read by the ladder mode) - a won ladder with a planned page left is counted, and the result says so in `basis`.
const WAITING = (() => {
  const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();   // F-KW (2026-10-20): every script, as cycleNorm
  const lc = (v) => String(v == null ? '' : v).toLowerCase().trim();
  const WAITS = new Set(['written', 'not_ready']);
  const LADDER_WRITTEN = new Set(['writing', 'written', 'not_ready']);   // A-20: a ladder row whose page run has started or finished
  const STATUSES = ['active', 'queued', 'paused', 'won', 'stuck', 'archived'];
  const posInt = (v, d, max) => { const n = Number(v); return (v !== '' && v != null && Number.isFinite(n) && n >= 1) ? Math.min(max, Math.floor(n)) : d; };
  const waiting = (o) => {
    const x = o || {}; const now = Number(x.now) || Date.now(); const days = Number(x.days) || 120;
    const log = (x.log || []).filter(r => r && typeof r === 'object'); const ladders = (x.ladders || []).filter(r => r && typeof r === 'object');
    const fresh = (t) => { const v = Date.parse(String(t || '')); return Number.isFinite(v) && (now - v) < days * 864e5; };
    const publishedKw = new Set(log.filter(l => String(l.published_url || '').trim()).map(l => norm(l.keyword)));
    const writtenOf = (k) => log.filter(r => norm(r.keyword) === k && (WAITS.has(r.status) || r.status === 'published' || String(r.published_url || '').trim()))
      .sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0] || null;
    const fixOf = (l) => l && l.status === 'not_ready' ? { needs_fix: true, reasons: String(l.qa_reasons || '').split(/;\s+/).filter(Boolean).slice(0, 3) } : {};
    const map = new Map();
    for (const l of log) { if (!WAITS.has(l.status) || !fresh(l.started_at)) continue; const k = norm(l.keyword); if (!k || map.has(k)) continue;
      map.set(k, { keyword: l.keyword, written_at: String(l.started_at || ''), source: String(l.source || ''), ...fixOf(l) }); }
    for (const l of ladders) { if (!LADDER_WRITTEN.has(l.status)) continue; const k = norm(l.keyword); if (!k || map.has(k) || publishedKw.has(k)) continue;
      const lg = writtenOf(k); if (!lg) continue;   // R1: no written log row = the page was never written
      const at = String(lg.started_at || l.start_date || ''); if (!fresh(at)) continue;
      map.set(k, { keyword: l.keyword, written_at: at, source: 'ladder', ...fixOf(lg) }); }
    const list = [...map.values()].sort((a, b) => String(a.written_at).localeCompare(String(b.written_at)));
    return { list, keys: new Set(map.keys()), count: list.length, needs_fix: list.filter(w => w.needs_fix).length };
  };
  // o: { ladders (seo_ladders rows of the site), settings (seo_ladder_settings rows of the site, '_site' included), log, exclude (ladder id),
  //      recent_days } -> { max_active, active: [...], queued: [...], order: [...] } ; each entry { ladder_id, head, priority, mode, open }
  const focus = (o) => {
    const x = o || {}; const now = Number(x.now) || Date.now();
    const settings = (x.settings || []).filter(r => r && r.ladder_id);
    const siteRow = settings.find(r => String(r.ladder_id) === '_site') || {};
    const siteMode = lc(siteRow.mode) === 'manual' ? 'manual' : 'auto';
    const max_active = posInt(siteRow.max_active, 2, 20);
    const settingOf = new Map(settings.filter(r => String(r.ladder_id) !== '_site').map(r => [String(r.ladder_id), r]));
    const recentDays = Number(x.recent_days) || 90;
    const recent = new Set((x.log || []).filter(l => l && (l.status === 'published' || (now - Date.parse(String(l.started_at || 0))) < recentDays * 864e5)).map(l => norm(l.keyword)));
    for (const l of (x.ladders || [])) if (l && (LADDER_WRITTEN.has(l.status) || l.status === 'published')) recent.add(norm(l.keyword));
    const groups = new Map();
    for (const r of (x.ladders || [])) { if (!r || !r.ladder_id || String(r.ladder_id) === String(x.exclude || '')) continue; const id = String(r.ladder_id); if (!groups.has(id)) groups.set(id, []); groups.get(id).push(r); }
    const all = [...groups.entries()].map(([id, rows]) => {
      const st = settingOf.get(id) || null; const top = rows.find(r => Number(r.rung) === 4) || null;
      const mode = st && ['auto', 'manual'].includes(lc(st.mode)) ? lc(st.mode) : siteMode;
      const status = st && STATUSES.includes(lc(st.status)) ? lc(st.status) : 'active';
      const priority = st && Number(st.priority) >= 1 ? Number(st.priority) : Infinity;
      const start = rows.map(r => String(r.start_date || '')).filter(Boolean).sort()[0] || String((st && st.created_at) || '');
      const head_aside = !!top && String(top.status || '') === 'set_aside';
      const open = head_aside ? 0 : rows.filter(r => String(r.status || 'planned') === 'planned' && !recent.has(norm(r.keyword))).length;
      return { ladder_id: id, head: String((top && top.keyword) || rows[0].head_keyword || ''), mode, status, priority, start, open, head_aside };
    }).sort((a, b) => a.priority - b.priority || String(a.start).localeCompare(String(b.start)) || a.ladder_id.localeCompare(b.ladder_id));
    const auto = all.filter(l => l.mode === 'auto' && ['active', 'queued'].includes(l.status) && l.open > 0);
    return { max_active, site_mode: siteMode, order: auto, active: auto.slice(0, max_active), queued: auto.slice(max_active), all,
      basis: 'the Content Cadence\'s rule: Auto ladders with status active or queued that still have a planned page, in priority order; a ladder that has already won its main keyword is not told apart here (no rank history is read on this run)' };
  };
  return { waiting, focus, norm, LADDER_WRITTEN, WAITS };
})();
// ---- is the website ready for its first written page? ONE rule for the ladder start, the Content Cadence and the app (P1, 2026-10-20) ----
// Rehearsal 2026-10-20 (docs/REHEARSAL_2026-10-20.md §4 item 1): a new client launched a ladder with no author profile and no business facts;
// the first page was written at once (Claude about $1.02, about 62 credits) and Content QA rightly refused it: "11 bracketed field(s) in the
// byline, the author box and the Person schema still need your details" and claims "nothing on file supports". The owner's decision: the
// first page waits until the author profile and the business facts are filled in. Inlined by the build (its marker is READINESS in a block comment) into
// *Ladder Plan* (main workflow) and *Cadence Plan* (Content Cadence); mirrored word for word in app/shared/src/readiness.ts.
//   * author profile ready = what Content QA needs to put NO bracket in the byline, the author box or the Person schema (Content_QA.js
//     PROFILE_PH, Blog_Package.js): the author's name (without it 11 fields are brackets) and a bio (without it the author box keeps one),
//     plus the author's job title, the role the byline and the Person schema name (the owner's minimum: a name and a role).
//   * business facts ready = facts on file of a reasonable length (FACTS_MIN characters, whitespace collapsed): what the page may claim
//     about the business, so its own terms, scope and credentials are not marked [Confirm: ...].
//   of({ profile, facts }) -> { ready, profile_ready, facts_ready, missing: [{ key, label }], missing_text, reason, basis }
const READY = (() => {
  const S = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const FACTS_MIN = 30;
  const PROFILE_FIELDS = [
    { key: 'author_name', label: "your author's name" },
    { key: 'author_job_title', label: "your author's job title" },
    { key: 'author_bio', label: 'a short author bio' },
  ];
  const FACTS = { key: 'business_facts', label: 'your business facts' };
  const REASON = 'waiting for your author profile and business facts';
  const listText = (a) => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const of = (o) => {
    const x = o || {}; const p = (x.profile && typeof x.profile === 'object') ? x.profile : {};
    const missingProfile = PROFILE_FIELDS.filter(f => !S(p[f.key]));
    const facts = S(x.facts);
    const facts_ready = facts.length >= FACTS_MIN;
    const missing = [...missingProfile.map(f => ({ key: f.key, label: f.label })), ...(facts_ready ? [] : [{ key: FACTS.key, label: FACTS.label }])];
    const missing_text = listText(missing.map(m => m.label));
    return { ready: !missing.length, profile_ready: !missingProfile.length, facts_ready, facts_chars: facts.length, facts_min: FACTS_MIN, missing, missing_text,
      reason: missing.length ? REASON + ' (add ' + missing_text + ')' : '',
      basis: 'the author profile needs a name, a job title and a bio (the fields the byline, the author box and the Person schema print); the business facts need at least ' + FACTS_MIN + ' characters' };
  };
  return { of, FACTS_MIN, PROFILE_FIELDS, REASON };
})();
// R16 (2026-10-13, FIX_PLAN §3.11): the fit gate also reads the rows that were STORED before it existed, so a competitor's brand or a
// government portal planned as a rung is set aside here instead of being written (`set_aside`, with the reason; the Ladder Marks node
// writes `status: set_aside` back on the row, so the app and the next run see the same thing).
// ---- fit gate (2026-10-11, FIX_PLAN D4 / D8): ONE rule for keywords that no page of this website should target. Inlined by the build
// (the FIT_GATE placeholder) into Analyze Keywords (full report: keyword gap, easy wins, opportunities), Rank Keywords (discovery), Ladder Pool /
// Ladder Plan (ladder rungs and the main keyword), Relevance Chunks (the brands the AI screen is told about) and Brief Context (the hub
// page's cluster list); a copy goes to harness/code_v4/_fit_gate.js as a shim (S34). fitGate(keyword, ctx) -> { ok: true } or
// { ok: false, reason, detail } with reason one of:
//   'own brand'    — the keyword names the website itself (its domain label, 4+ letters);
//   'navigational' — DataForSEO Labs says the intent is navigational (ctx.intent);
//   'government'   — the keyword is a public body or an identity document and nothing else (FTA, EmaraTax, MoHRE, GDRFA, ICP, RTA, DEWA,
//                    ZATCA, GOSI, "ministry …", "… authority", Emirates ID, UAE Pass, visa / labour card status …), or a body with a portal /
//                    status word ("fta portal", "emirates id status"), or, with its results page in hand (ctx.serp), 3+ of the top 5 results
//                    are on government hosts (.gov / .gov.xx / .gouv.xx / u.ae …);
//   'portal'       — a login / portal / password / status check / renewal / verification / application task: people want the owner's own site;
//   'off topic'    — with topics on file (ctx.topics, R13): under a quarter of the keyword's own words have anything to do with what the
//                    site sells ("character ai", "mofa attestation dubai", "mh enterprises uae");
//   'too broad'    — with topics on file: nothing but generic or place words is left of it ("ai", "google ai", "microsoft ai");
//   'other brand'  — one of its words is the label of a declared competitor (cleartax.com ↔ "cleartax"), of a domain on the results page
//                    (facts.ae ↔ "facts"), or a brand name AI uses for another company (seo_cache ai_brands: name -> domain); with the
//                    keyword's own results page in hand also when one domain whose label is in the keyword holds 3+ of the top 5.
// Bounds, so that legitimate keywords survive:
//   * a public body with a topic word is a topic, not a destination: "zatca e invoicing", "fta vat registration", "mohre wps" are kept — only
//     the body alone (plus country words) or with a portal / status word is refused;
//   * a portal word with a content / buying word is kept ("best erp software with mobile login", "emaratax registration guide"); a plain
//     category noun is not enough ("erp software login" is still a login);
//   * a results-page or AI-named brand with a partner-type word ("sap implementation dubai", "microsoft dynamics 365 partner uae") or a
//     comparison word ("facts erp vs odoo") is kept; a declared competitor is kept only when compared ("cleartax vs zoho"); a results-page
//     label (often a dictionary word) counts only where a product name sits — first, or right before a category word ("facts erp", not
//     "erp facts and figures guide");
//   * a domain label shorter than 4 letters, a word of the keyword being researched (ctx.protect: head term / seeds / services) or a generic
//     word (erp, software, tax …) never counts as a brand; "www", "m", "app" prefixes are dropped before the label is taken.
// Relevance to the website's services is NOT judged here. ctx.relevance (FIX_PLAN G19) is the hook: a function (keyword) -> { ok, reason,
// detail } called last, so the first version of G19 plugs in without touching the callers.
const FIT_CFG = { min_label: 4, serp_top: 5, serp_hold: 3 };
const FIT_STOP = new Set(['the', 'a', 'an', 'and', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'my', 'your', 'our', 'is', 'are', 'what', 'how', 'me']);
const FIT_GEO = new Set(['uae', 'u.a.e', 'dubai', 'abu', 'dhabi', 'sharjah', 'ajman', 'fujairah', 'ras', 'al', 'khaimah', 'umm', 'quwain', 'emirates', 'gcc', 'saudi', 'arabia', 'ksa', 'riyadh', 'jeddah', 'qatar', 'doha', 'oman', 'muscat', 'bahrain', 'kuwait', 'egypt', 'india', 'pakistan', 'uk', 'usa', 'us', 'online', 'portal',
  // KW-GATE (2026-10-21): regions and the markets e-invoicing and ERP searches name ("e invoicing europe", "belgium", "bpo company in middle east")
  'middle', 'east', 'mena', 'emea', 'apac', 'europe', 'european', 'eu', 'africa', 'asia', 'belgium', 'germany', 'france', 'netherlands', 'italy', 'spain', 'portugal', 'poland', 'austria',
  'switzerland', 'ireland', 'luxembourg', 'denmark', 'sweden', 'norway', 'finland', 'greece', 'singapore', 'malaysia', 'australia', 'zealand', 'canada', 'japan', 'china', 'turkey', 'jordan', 'lebanon',
  'morocco', 'nigeria', 'kenya', 'london', 'england', 'britain', 'america', 'states', 'united', 'world', 'worldwide', 'global']);
// R13 (2026-10-13): 'ai' joined this list — it is a category word, not a topic. With it in, "ai" (165,000/mo) and "google ai" are left with
// nothing of their own ("too broad") while "character ai", "humanize ai", "meta ai" and "blackbox ai" are judged on the word that is really
// theirs; a keyword that names a service of the site ("ai automation uae") still matches on that service's own words.
const FIT_GENERIC = new Set(['ai', 'software', 'softwares', 'services', 'service', 'erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'tax', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll', 'finance', 'financial', 'cloud', 'digital', 'online', 'web', 'data', 'tech', 'technology', 'technologies', 'solutions', 'solution', 'systems', 'system', 'business', 'company', 'group', 'global', 'international', 'gulf', 'arab', 'arabia', 'emirates', 'national', 'consulting', 'consultants', 'consultancy', 'partners', 'partner', 'network', 'news', 'blog', 'guide', 'guides', 'info', 'best', 'top', 'free', 'app', 'apps', 'shop', 'store', 'market', 'media', 'academy', 'institute', 'university', 'school', 'bank', 'pay', 'pro', 'plus', 'hub', 'one', 'first', 'smart', 'easy', 'get', 'go', 'ae', 'com', 'net', 'org', 'home', 'house', 'world', 'city', 'daily', 'times', 'post', 'review', 'reviews', 'compare', 'comparison', 'list', 'directory', 'jobs', 'careers', 'businesses', 'companies', 'firms', 'wiki', 'wikipedia', 'youtube', 'linkedin', 'facebook', 'instagram', 'twitter', 'reddit', 'quora', 'medium', 'google', 'microsoft', 'amazon', 'apple']);
const FIT_GOV_WORDS = /\b(ministry|ministries|authority|authorities|federal|government|govt|municipality|municipal|embassy|consulate|police|courts?|customs|immigration|department of|public prosecution|parliament|chamber of commerce|free zone authority)\b/;
// KW-GATE (2026-10-21): other countries' tax and identity bodies too ("hmrc vat login" was a plain portal refusal, not a government one)
const FIT_GOV_NAMES = /\b(hmrc|irs|cra|ato|finanzamt|elster|agenzia entrate|belastingdienst|skatteverket|spf finances|dgfip|impots\.gouv|fta|emaratax|emara ?tax|tax authority|mohre|mohap|mofa|moec|gdrfa|icp|ica|rta|dewa|sewa|fewa|addc|aadc|dha|doh|ded|tdra|adjd|ejari|dubai land department|dld|dubai economy|dubai courts|zatca|gazt|gosi|qiwa|absher|muqeem|mudad|hrsd|misa|nafath|tawtheeq|uae pass|smart pass|amer cent(er|re)|tasheel|tawjeeh|emirates id|emirates identity|national id|i ?d card|identity card|labou?r card|work permit status|visa status|visa check|passport status|establishment card|golden visa status|trn verification|trn check|trn lookup|tax registration number check)\b/;
const FIT_PORTAL = /\b(log ?in|logins|sign ?in|sign ?up|password|passwords|portal|portals|e ?services?|customer care|customer service number|helpline|toll ?free|contact number|phone number|status|status check|check status|status enquiry|application status|track(ing)? (status|application|order)|renewal|renew|verification|verify|apply online|online application|download (the )?app|app download|complaint|complaints|fine check|traffic fines?|balance check|otp)\b/;
// content / buying words that turn a portal or government query into a topic ("best erp software with mobile login", "emaratax registration guide");
// plain category nouns (software, system, services …) do not — "erp software login" is still a login
const FIT_CONTENT = /\b(best|top|vs|versus|compar(e|ison)|review|reviews|alternatives?|how to|guide|guides|checklist|requirements?|pricing|price|prices|cost|costs|quote|quotes|hire|consultan(t|ts|cy|cies)|consulting|partner|partners|provider|providers|vendor|vendors|agency|agencies|accredited|approved|certified|compliant|compliance|implementation|integration|integrations|training|course|courses|template|templates|examples?|explained|meaning|benefits|registration|register|filing|return|returns|refund|refunds|deadline|deadlines|penalt(y|ies)|rules?|regulations?|free trial|demo|tutorial|steps|process|procedure)\b/;
const FIT_PARTNER = /\b(partner|partners|partnership|reseller|resellers|implementation|implement|implementer|implementers|consultan(t|ts|cy|cies)|consulting|integration|integrations|integrate|migration|migrate|support|training|developer|developers|development|customi[sz]ation|customi[sz]e|add-?ons?|plugins?|specialist|specialists|expert|experts|agency|agencies|services?)\b/;
// R60: the words of a public body's own service to a person (with FIT_GOV_NAMES only): nothing a business sells is left once they are taken out
const FIT_GOV_SERVICE = /^(attestation|attestations|attest|attested|legali[sz]ation|legali[sz]e|apostille|notari[sz]ation|passport|passports|visa|visas|residency|iqama|renewal|renew|renewing|fines?|penalty|appointment|appointments|booking|stamp|stamping|medical|fitness|typing|cancellation|cancel|replacement|lost|reprint|fees?|charges?|timings?|working|hours|office|offices|centre|center|centres|centers|near|location|locations|track|tracking|apply|application|form|forms|download|print|copy|expiry|expired|validity|valid|enquiry|inquiry|document|documents|certificate|certificates|degree|degrees|diploma|marriage|birth|educational|personal)$/;
// B-3 (2026-10-17, re-rating 2026-10-17, exec 767): the same refusal WITHOUT a body's name. "mofa attestation dubai" was refused but "uae document
// attestation" and "mofa document attestation" were offered as keyword-gap targets under a High finding: attesting, legalising or notarising a
// person's document is a public service whatever words surround it. A keyword whose own words are such a service word plus document / service
// words is refused as 'government'; "attestation software" or "document attestation management system" keep a product word and stay.
const FIT_DOC_SERVICE = /^(attestation|attestations|attest|attested|attesting|apostille|legali[sz]ation|legali[sz]e|notari[sz]ation|notari[sz]e|notary)$/;
// B-3: a person looking for work is not a buyer ("finance jobs in uae", "finance manager jobs in uae" were offered as easy wins). A job word with no
// product word ("recruitment software", "hr jobs portal system") is refused as 'job search'.
const FIT_JOBS = /\b(jobs?|careers?|vacanc(y|ies)|salary|salaries|internships?|walk ?in interviews?|job openings?|cv|resume)\b/;
const FIT_COURSE_ONLY = /\b(courses?|bootcamps?|diploma|degree|syllabus|exam|exams|dumps|study material)\b/;
const FIT_PRODUCT = /\b(software|system|systems|platform|platforms|tool|tools|app|apps|module|modules|solution|solutions|crm|erp|hrms|hcm|ats|portal software)\b/;
// B-3: words common enough in English that, lifted out of a longer service NAME, they say nothing about the topic: "intelligent" out of
// "Intelligent Document Processing" let "intelligent software solutions" (another company's name) through; "management" out of "Supply Chain
// Management" let "top facilities management companies uae" through; "commerce" out of "Dynamics 365 Commerce" let "commercial companies law
// uae" through. Such a word counts as on topic only when the keyword carries the whole name, or at least two of its words (fitTopic).
const FIT_COMMON = new Set(['management', 'manager', 'document', 'documents', 'processing', 'process', 'processes', 'intelligent', 'intelligence', 'central', 'operations', 'operation', 'operational',
  'project', 'projects', 'field', 'customer', 'customers', 'client', 'clients', 'sales', 'human', 'resources', 'resource', 'commerce', 'commercial', 'supply', 'chain', 'identity', 'model', 'models',
  'predictive', 'virtual', 'desktop', 'studio', 'builder', 'factory', 'pipeline', 'pipelines', 'modernization', 'modernisation', 'enterprise', 'enterprises', 'advanced', 'modern', 'integrated',
  'unified', 'professional', 'premium', 'standard', 'basic', 'core', 'general', 'public', 'private', 'social', 'mobile', 'facility', 'facilities', 'experience', 'insights', 'transformation',
  'innovation', 'value', 'impact', 'productivity', 'efficiency', 'assets', 'asset', 'people', 'team', 'teams', 'growth', 'performance']);
const FIT_COMPARE = /\b(vs|versus|compare|comparison|alternatives?|instead of|better than|difference between|against)\b/;
// F-KW (2026-10-20, finding 8): letters and digits of EVERY script, not a-z only. An Arabic keyword ("برنامج محاسبة في الإمارات") was
// no tokens at all, so a ladder the client chose in Arabic was set aside as `empty` and every Arabic item key was ''. NFKC folds
// full-width and compatibility forms, toLowerCase (never the locale form) folds case; marks (\p{M}) stay inside their word.
const FIT_SPLIT = /[^\p{L}\p{M}\p{N}.]+/u, FIT_SPLIT_WORDS = /[^\p{L}\p{M}\p{N}]+/u;
const fitLow = (s) => String(s || '').normalize('NFKC').toLowerCase();
// KWL-RES D2 (2026-10-21 live keyword test, exec 111): "artificial intelligence consultancy" (170/mo, KD 5) was judged "not one of the services
// you listed" while "AI consulting" was the first service declared: the topic words never read "artificial intelligence" as "ai". fitSyn writes
// one spelling for the same thing, and the topic paths run it on BOTH sides (the keyword and the client's services / topics), so it can only
// make two spellings of one subject agree. An acronym the rules already treat as a category ("ai", "erp", "crm") is the canonical form; "ml"
// and "bi" are written out (a two-letter word is never a topic word on its own); advisory and advisor read as "consultant"; every spelling
// of e-invoicing reads as "e invoicing" (so "invoicing" stays a word of it).
const FIT_SYNONYMS = [[/\bartificial[\s-]+intelligence\b/g, 'ai'], [/\bcustomer[\s-]+relationship[\s-]+management\b/g, 'crm'], [/\benterprise[\s-]+resource[\s-]+planning\b/g, 'erp'],
  [/\bml\b/g, 'machine learning'], [/\bbi\b/g, 'business intelligence'],
  [/\b(?:advisory|advisors?|advisers?)\b/g, 'consultant'],   // consultancy, consulting and consultant already agree (one stem, "consult"); a consultant word stays a word of its own ("hire ai consultant dubai")
  [/\b(?:e[\s-]?|electronic[\s-]+)(invoic\w*)/g, 'e $1'],
  // N1 (KW recheck 2026-10-21, exec 149): "d365 cloud migration uae" was out for a Dynamics 365 partner: d365 is how buyers write Dynamics 365
  [/\b(?:d365|dynamics365|ms ?d365)\b/g, 'dynamics 365']];
const fitSyn = (s) => FIT_SYNONYMS.reduce((t, [re, to]) => t.replace(re, to), String(s || '').normalize('NFKC').toLowerCase());
const fitTokens = (s) => fitLow(s).replace(/[’']/g, '').split(FIT_SPLIT).map(t => t.replace(/^\.+|\.+$/g, '')).filter(t => t.length > 1 && !FIT_STOP.has(t));
const fitHost = (d) => String(d || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/^(www|m|app|en|ar)\./, '');
// CR26-R (2026-11-27, build section 209): the regulators whose address does not end in .gov (a central bank's rulebook is a government
// source); the same list as CMP.REGULATORS in _competitors.js (section 209 holds the two equal). Matched as whole labels before a public ending.
// CR26 fix round (L6): the regulators by their own registrable domains, matched exactly (CMP.REGULATORS holds the same list, build section 209)
const FIT_REGULATORS = ['centralbank.ae', 'centralbank.ie', 'cbuae.gov.ae', 'rbi.org.in', 'sbp.org.pk', 'fca.org.uk', 'ico.org.uk', 'cma.org.sa', 'dfsa.ae', 'vara.ae', 'qfcra.com', 'bankofengland.co.uk', 'ofcom.org.uk', 'cnil.fr', 'bafin.de', 'finma.ch', 'dataprotection.ie', 'uaelegislation.gov.ae'];
const fitRegulator = (h) => FIT_REGULATORS.some(d => h === d || h.endsWith('.' + d));
const fitGovHost = (d) => { const h = fitHost(d); return /(^|\.)gov(\.[a-z]{2,3})?$/.test(h) || /(^|\.)(gouv|gob|go|gv)\.[a-z]{2}$/.test(h) || /(^|\.)mil(\.[a-z]{2})?$/.test(h) || /(^|\.)(u\.ae|government\.ae|dubai\.ae|abudhabi\.ae|sharjah\.ae|ajman\.ae|rak\.ae|tax\.gov\.ae|europa\.eu)$/.test(h) || fitRegulator(h); };
// the brand label(s) of a domain: "facts.ae" -> ["facts"], "northwind-erp.com" -> ["northwind"] (generic / short parts dropped), "e-invoicing.ae" -> []
const fitLabels = (domain, protect) => { const h = fitHost(domain); if (!h) return []; const first = h.split('.')[0]; const parts = [...new Set([first, ...first.split(/[-_]/)])];
  return parts.map(p => p.replace(/[^a-z0-9]/g, '')).filter(p => p.length >= FIT_CFG.min_label && !FIT_GENERIC.has(p) && !FIT_GEO.has(p) && !(protect || []).includes(p)); };
// F-KW (2026-10-20, finding 5): a label is the website's own BRAND only when it is distinctive. A label that splits entirely into category,
// generic or place words, or into the words of the keyword or of what the client protected (its ladder heads, its services), describes what
// the site sells ("erp-software.ae", "crmexperts.ae", "accountingsoftware.ae", "interiordesign-dubai.com"); it is not a name, and a keyword
// built from those words is the client's own subject. "techand" does not split ("tech" + the stop word "and" is not allowed), so "techand crm"
// stays the site's own brand. The label itself is never part of its own vocabulary, so "crmexperts reviews" (one word) is still the brand.
const FIT_CATEGORY = new Set(['expert', 'experts', 'specialist', 'specialists', 'consultant', 'advisor', 'advisors', 'advisory', 'agency', 'agencies', 'design', 'designs', 'designer', 'designers',
  'interior', 'interiors', 'outsourcing', 'marketing', 'seo', 'legal', 'law', 'lawyer', 'lawyers', 'clinic', 'clinics', 'dental', 'medical', 'health', 'care', 'realty', 'property', 'properties', 'homes',
  'travel', 'tours', 'logistics', 'cargo', 'shipping', 'trading', 'auto', 'autos', 'cars', 'motors', 'insurance', 'printing', 'events', 'cleaning', 'maintenance', 'security', 'training', 'courses',
  'implementation', 'integration', 'migration', 'support', 'hosting', 'it', 'hr', 'audit', 'auditing', 'bookkeeping', 'consult', 'advice', 'pros', 'works', 'labs', 'studio', 'studios',
  'center', 'centre', 'source', 'point', 'zone', 'link', 'links', 'line', 'now', 'hq', 'co', 'inc', 'llc', 'ltd', 'fz', 'fzco', 'fze', 'dmcc']);
const fitWordBreak = (label, vocab) => { const n = label.length; const ok = new Array(n + 1).fill(false); ok[0] = true;
  for (let i = 1; i <= n; i++) for (let j = Math.max(0, i - 30); j < i; j++) if (ok[j] && vocab.has(label.slice(j, i))) { ok[i] = true; break; }
  return ok[n]; };
const fitOwnLabels = (domain, toks, protect) => fitLabels(domain, []).filter(l => {
  const words = [...FIT_GENERIC, ...FIT_GEO, ...FIT_CATEGORY, ...(toks || []), ...(protect || [])].map(w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(w => w.length >= 2 && w !== l && !FIT_STOP.has(w));
  const vocab = new Set(); for (const w of words) { vocab.add(w); vocab.add(w + 's'); if (w.length > 3 && w.endsWith('s')) vocab.add(w.slice(0, -1)); }
  vocab.delete(l);
  return !fitWordBreak(l, vocab); });
// the learned "name -> domain" map from seo_cache rows (key ai_brands:<site_id>), any shape of row list
const fitLearnedBrands = (rows) => { const out = {}; for (const r of (rows || [])) { const j = r && r.json ? r.json : r; if (!j || typeof j !== 'object' || !/^ai_brands:/.test(String(j.key || ''))) continue; let v = j.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } if (v && typeof v === 'object') for (const [name, d] of Object.entries(v)) if (name && d) out[String(name)] = String(d); } return out; };
// the organic domains of a DataForSEO SERP answer, in rank order (for ctx.serp)
// ---- KW-GATE (2026-10-21, keyword accuracy set: in recall 54%): Arabic keywords are READ, not guessed ----
// Every Arabic keyword was "0% of its own words match" (the topics are English), so "استشارات الذكاء الاصطناعي في دبي" (AI consulting in Dubai)
// was refused as off topic and "وظائف الذكاء الاصطناعي في دبي" (AI jobs in Dubai) was refused for the wrong reason. The keyword is normalised
// (alef forms, ta marbuta, alef maqsura, hamza seats, diacritics, tatweel, Arabic digits), split, its article / prefixes taken off, and the
// common search words are mapped to the English words the rules below already judge, through a small glossary (phrases first). No
// machine translation call. A word the glossary does not know stays as it is (fitTopic treats it as unread, not as evidence either way).
const FIT_AR = /[؀-ۿ]/;
const FIT_AR_PHRASES_SRC = [['ذكاء اصطناعي', 'ai'], ['فاتوره الكترونيه', 'e invoicing'], ['فواتير الكترونيه', 'e invoicing'], ['فوتره الكترونيه', 'e invoicing'],
  ['فوتره', 'invoicing'], ['ضريبه قيمه مضافه', 'vat'], ['قيمه مضافه', 'vat'], ['تخطيط موارد موسسات', 'erp'], ['تخطيط موارد', 'erp'], ['موارد بشريه', 'hr'],
  ['اداره علاقات عملاء', 'crm'], ['علاقات عملاء', 'crm'], ['هويه اماراتيه', 'emirates id'], ['بطاقه هويه', 'id card'], ['وزاره خارجيه', 'ministry of foreign affairs'],
  ['هيئه اتحاديه للضرائب', 'fta'], ['هيئه اتحاديه ضرائب', 'fta'], ['تعلم اله', 'machine learning'], ['ابو ظبي', 'abu dhabi'], ['راس خيمه', 'ras al khaimah'],
  ['خدمه عملاء', 'customer service'], ['تسجيل دخول', 'login'], ['سيره ذاتيه', 'cv'], ['عن بعد', 'remote']];
const FIT_AR_WORDS_SRC = { 'استشارات': 'consulting', 'استشاره': 'consulting', 'استشاري': 'consulting', 'استشاريه': 'consulting', 'مستشار': 'consultant', 'مستشارين': 'consultants', 'مستشارون': 'consultants',
  'شركه': 'company', 'شركات': 'companies', 'مكتب': 'firm', 'برنامج': 'software', 'برامج': 'software', 'نظام': 'system', 'انظمه': 'systems', 'حلول': 'solutions', 'خدمات': 'services',
  'خدمه': 'service', 'تطبيق': 'app', 'تطبيقات': 'apps', 'منصه': 'platform', 'اتمته': 'automation', 'ذكاء': 'intelligence', 'اصطناعي': 'artificial', 'فاتوره': 'invoice', 'فواتير': 'invoices',
  'الكترونيه': 'electronic', 'الكتروني': 'electronic', 'ضريبه': 'tax', 'ضرائب': 'tax', 'ضريبي': 'tax', 'محاسبه': 'accounting', 'محاسبي': 'accounting', 'محاسب': 'accountant', 'محاسبين': 'accountants',
  'راتب': 'salary', 'رواتب': 'salary', 'وظائف': 'jobs', 'وظيفه': 'job', 'توظيف': 'recruitment', 'دوره': 'course', 'دورات': 'courses', 'تدريب': 'training', 'شهاده': 'certificate', 'شهادات': 'certificates',
  'تصديق': 'attestation', 'توثيق': 'attestation', 'تجديد': 'renewal', 'هويه': 'id', 'تاشيره': 'visa', 'اقامه': 'residency', 'جواز': 'passport', 'حكومه': 'government', 'حكومي': 'government',
  'حكوميه': 'government', 'وزاره': 'ministry', 'هيئه': 'authority', 'بوابه': 'portal', 'تسجيل': 'registration', 'دخول': 'login', 'سعر': 'price', 'اسعار': 'prices', 'تكلفه': 'cost', 'افضل': 'best',
  'اكبر': 'top', 'مايكروسوفت': 'microsoft', 'دايناميكس': 'dynamics', 'داينامكس': 'dynamics', 'ديناميكس': 'dynamics', 'كوبايلوت': 'copilot', 'سيلزفورس': 'salesforce', 'ساب': 'sap',
  'اوراكل': 'oracle', 'نتسويت': 'netsuite', 'اودو': 'odoo', 'دبي': 'dubai', 'امارات': 'uae', 'اماراتي': 'uae', 'اماراتيه': 'uae', 'ابوظبي': 'abu dhabi', 'شارقه': 'sharjah', 'عجمان': 'ajman',
  'سعوديه': 'saudi', 'رياض': 'riyadh', 'جده': 'jeddah', 'قطر': 'qatar', 'دوحه': 'doha', 'مصر': 'egypt', 'كويت': 'kuwait', 'بحرين': 'bahrain', 'عمان': 'oman', 'خليج': 'gcc',
  'كيف': 'how to', 'ماهي': 'what is', 'ماهو': 'what is', 'ما': 'what', 'هو': '', 'هي': '', 'في': '', 'من': '', 'على': '', 'الى': '', 'عن': '', 'مع': 'with', 'او': '', 'و': '',
  'مبيعات': 'sales', 'بيع': 'sales', 'ماليه': 'finance', 'مالي': 'finance', 'اعمال': 'business', 'سحابه': 'cloud', 'سحابي': 'cloud', 'بيانات': 'data', 'امن': 'security', 'سيبراني': 'cyber',
  'تسويق': 'marketing', 'موقع': 'website', 'عقارات': 'real estate', 'تصنيع': 'manufacturing', 'مخزون': 'inventory', 'تنفيذ': 'implementation', 'شريك': 'partner', 'شركاء': 'partners',
  'مرخص': 'certified', 'معتمد': 'certified', 'معتمده': 'certified', 'متطلبات': 'requirements', 'دليل': 'guide', 'مقارنه': 'comparison', 'مجاني': 'free', 'تحميل': 'download' };
const fitArNorm = (s) => String(s || '').normalize('NFKC').replace(/[ً-ٰٟۖ-ۭ]/g, '').replace(/ـ/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
// the glossary in the same normal form as the keyword (so "وظائف" and "وظايف", "شركة" and "شركه" are one word)
const FIT_AR_WORDS = Object.fromEntries(Object.entries(FIT_AR_WORDS_SRC).map(([k, v]) => [fitArNorm(k), v]));
const FIT_AR_PHRASES = FIT_AR_PHRASES_SRC.map(([k, v]) => [fitArNorm(k), v]);
// the article and the one-letter prefixes glued to it ("الامارات", "بالامارات", "للشركات"); a word of 3 letters or less is never cut
const fitArStem = (w) => { if (FIT_AR_WORDS[w] !== undefined) return w; const m = w.match(/^(?:وال|بال|كال|فال|لل|ال)(.{2,})$/); if (m && m[1].length >= 2) return m[1];
  const v = w.match(/^و(.{3,})$/); return v && FIT_AR_WORDS[v[1]] !== undefined ? v[1] : w; };
// "استشارات الذكاء الاصطناعي في دبي" -> { text: "consulting ai dubai", read: true, unread: [] }; an English keyword comes back unchanged
const fitArabic = (s) => {
  const raw = String(s || '');
  if (!FIT_AR.test(raw)) return { text: raw, read: false, unread: [] };
  const toks = fitArNorm(raw).split(/[^\p{L}\p{M}\p{N}.&]+/u).filter(Boolean).map(t => FIT_AR.test(t) ? fitArStem(t) : t.toLowerCase());
  const out = [], unread = [];
  for (let i = 0; i < toks.length;) {
    let hit = null;
    for (const [p, en] of FIT_AR_PHRASES) { const pw = p.split(' '); if (pw.length > 1 && pw.every((w, j) => toks[i + j] === w)) { hit = [pw.length, en]; break; } }
    if (hit) { out.push(hit[1]); i += hit[0]; continue; }
    const t = toks[i++];
    if (!FIT_AR.test(t)) { out.push(t); continue; }
    const one = FIT_AR_PHRASES.find(([p]) => p === t);
    if (one) { out.push(one[1]); continue; }
    if (FIT_AR_WORDS[t] !== undefined) { if (FIT_AR_WORDS[t]) out.push(FIT_AR_WORDS[t]); continue; }
    out.push(t); unread.push(t);
  }
  return { text: out.join(' ').replace(/\s+/g, ' ').trim(), read: true, unread };
};
// ---- MKT (2026-10-27, docs/mismatch-audit-2026-10-27/AUDIT.md §2.4, M4 / M5 / M7): WHERE a keyword or a text points ----
// FIT_GEO above says only "this word is a place", so "ai automation solutions gcc" for a Pakistan website passed as "in your market". The
// gazetteer attaches countries (ISO-2) to the place words: a country, its people, its capital and largest cities; a region is the set of its
// countries. One table for the engine (fitGate's `ctx.market`) and the app (shared/src/markets.ts imports it through fit-gate.generated.js).
// Never the bare word "us"; demonyms that are also languages (german, french, spanish, italian, dutch, english) are not places
// ("spanish translation services" is not about Spain); "online", "near me", "global", "worldwide" are not places.
const FIT_PLACES_SRC = [
  ['AE', 'uae|united arab emirates|emirates|emirati|dubai|abu dhabi|sharjah|ajman|fujairah|ras al khaimah|umm al quwain|al ain'],
  ['SA', 'saudi|saudi arabia|ksa|riyadh|jeddah|dammam|khobar|al khobar|mecca|makkah|medina|madinah'],
  ['PK', 'pakistan|pakistani|lahore|karachi|islamabad|rawalpindi|faisalabad|multan|peshawar|quetta|sialkot|gujranwala'],
  ['IN', 'india|indian|delhi|new delhi|mumbai|bangalore|bengaluru|chennai|pune|kolkata|ahmedabad|noida|gurgaon|gurugram'],
  ['IN PK', 'hyderabad'],
  ['GB', 'uk|united kingdom|britain|great britain|british|england|scotland|wales|london|manchester|birmingham|leeds|glasgow|edinburgh'],
  ['US', 'usa|united states|united states of america|new york|nyc|california|texas|florida|chicago|los angeles|san francisco|houston|seattle|boston'],
  ['CA', 'canada|canadian|ottawa|toronto|montreal|vancouver|calgary'],
  ['AU', 'australia|australian|canberra|sydney|melbourne|brisbane'],
  ['NZ', 'new zealand|wellington|auckland|christchurch'],
  ['IE', 'ireland|irish|dublin|galway|limerick'],
  ['SG', 'singapore|singaporean'],
  ['ZA', 'south africa|south african|pretoria|johannesburg|cape town|durban'],
  ['DE', 'germany|deutschland|berlin|hamburg|munich|cologne|frankfurt'],
  ['FR', 'france|paris|marseille|lyon'],
  ['ES', 'spain|madrid|barcelona|valencia|seville'],
  ['IT', 'italy|rome|milan|naples|turin'],
  ['NL', 'netherlands|holland|amsterdam|rotterdam|the hague|utrecht'],
  ['BR', 'brazil|brazilian|brasilia|sao paulo|rio de janeiro'],
  ['MX', 'mexico|mexican|mexico city|guadalajara|monterrey'],
  // markets the product cannot measure (not in the COUNTRIES table): a keyword about them is flagged, and their rankings cannot be tracked
  ['QA', 'qatar|qatari|doha'], ['OM', 'oman|omani|muscat'], ['BH', 'bahrain|bahraini|manama'], ['KW', 'kuwait|kuwaiti'],
  ['EG', 'egypt|egyptian|cairo|alexandria'], ['JO', 'jordan|amman'], ['LB', 'lebanon|beirut'], ['TR', 'turkiye|istanbul|ankara'],
  ['CN', 'china|beijing|shanghai|shenzhen'], ['JP', 'japan|tokyo|osaka'], ['MY', 'malaysia|kuala lumpur'], ['ID', 'indonesia|jakarta'],
  ['PH', 'philippines|manila'], ['NG', 'nigeria|lagos|abuja'], ['KE', 'kenya|nairobi'], ['BD', 'bangladesh|dhaka'], ['LK', 'sri lanka|colombo'],
  ['NP', 'nepal|kathmandu'], ['AF', 'afghanistan|kabul'],
  // regions: the set of their countries ("gcc" is fine for a UAE website, not for a Pakistan one)
  ['AE SA QA OM BH KW', 'gcc|gcc countries|gulf|gulf countries|gulf region|arabian gulf|persian gulf|khaleej'],
  ['AE SA QA OM BH KW EG JO LB', 'middle east|mena|arab world|arab countries'],
  ['DE FR ES IT NL IE GB', 'europe|european|eu|european union'],
  ['US CA', 'north america'], ['BR MX', 'latin america|latam'], ['IN PK BD LK NP', 'south asia']];
const FIT_PLACES = FIT_PLACES_SRC.flatMap(([iso, ws]) => ws.split('|').map(w => ({ word: w, iso: iso.split(' '), region: iso.split(' ').length > 2 || iso === 'US CA' || iso === 'BR MX' })))
  .sort((a, b) => b.word.split(' ').length - a.word.split(' ').length || b.word.length - a.word.length);
// a one-word place is neutral for the topic rules, like the places FIT_GEO already held ("ai automation lahore" is about automation)
for (const p of FIT_PLACES) if (p.word.indexOf(' ') < 0) FIT_GEO.add(p.word);
// the comparable form of a text: Arabic read through the glossary, NFKC, lower case, dots dropped (u.a.e -> uae), every other mark a space
const fitPlaceText = (s) => { const raw = String(s || ''); const AR = fitArabic(raw);
  return ' ' + fitLow((AR.read ? AR.text + ' ' : '') + raw).replace(/\./g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '; };
// every place a text names, longest phrase first (each word read once): [{ word, iso: [..], region }], in the order found
const fitPlaces = (s) => { let t = fitPlaceText(s); const out = [];
  for (const p of FIT_PLACES) { const k = ' ' + p.word + ' '; let i = t.indexOf(k);
    while (i >= 0) { out.push({ word: p.word, iso: p.iso.slice(), region: p.region, at: i }); t = t.slice(0, i) + ' | ' + t.slice(i + k.length - 1); i = t.indexOf(k); } }
  return out.sort((a, b) => a.at - b.at).map(({ word, iso, region }) => ({ word, iso, region })); };
// the keyword without the given place words (and the "in" / "for" left dangling): "ai automation solutions gcc" -> "ai automation solutions"
const FIT_PLACE_GLUE = /^(in|for|across|at|of|the|and|near|from|within|around|throughout|to)$/;
const fitDropPlaces = (keyword, words) => { if (FIT_AR.test(String(keyword || ''))) return '';
  let t = fitPlaceText(keyword); for (const w of (words || [])) t = t.split(' ' + w + ' ').join(' | ');
  const parts = t.split('|').map(x => x.trim().split(' ').filter(Boolean));
  for (const p of parts) { while (p.length && FIT_PLACE_GLUE.test(p[p.length - 1])) p.pop(); while (p.length && FIT_PLACE_GLUE.test(p[0])) p.shift(); }
  return parts.map(p => p.join(' ')).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(); };
// does a text point to the market `iso`? ok = it names no place, or at least one place that includes the market
//   { ok, iso, places, inside: [words], outside: [words], without: the text with the outside words dropped ('' when it cannot be said) }
const fitMarket = (s, iso) => { const m = String(iso || '').toUpperCase(); const places = fitPlaces(s);
  const inside = places.filter(p => p.iso.includes(m)).map(p => p.word), outside = places.filter(p => !p.iso.includes(m)).map(p => p.word);
  const ok = !m || !places.length || inside.length > 0;
  return { ok, iso: m, places, inside, outside, without: ok ? String(s || '').trim() : fitDropPlaces(s, outside) }; };
// ---- KW-GATE: what the client DECLARED it sells, widened by a small category tree, and the products of OTHER vendors ----
// A category search of what the client sells is in topic ("erp software uae" for a Business Central partner, "peppol uae" for an e-invoicing
// firm, "vat registration uae" next to e-invoicing compliance, "it company dubai" for an IT firm). A family is declared only by the client's
// own words (ctx.services / ctx.protect: services, business line, chosen keywords), never by a crawl or the research pool. `anchors` are product
// categories that count as matched words of the keyword; `words` join the topic words; `wide` are two-letter categories ("ai", "it") that
// count only with a word naming a seller ("best ai companies uae", "ai firm dubai"), so "ai online", "ai uae" and "best ai apps" stay too broad.
const FIT_FAMILIES = [
  // N1: `cat` = a product family; a service the client declared in it (Business Central, Dynamics 365 Finance, F&O; Dynamics 365 Sales; any
  // e-invoicing service) makes the family's category word one of the client's own (fitServiceAnchors), so "erp consultants" and "finance erp
  // system" are the work of a Business Central partner. `subj` = the names of the standard itself (not a vendor): a keyword about PINT-AE is
  // an e-invoicing firm's subject whatever else it asks ("pint-ae xml format mandatory fields").
  { re: /\b(erp|erps|enterprise resource planning|business central|dynamics 365 (finance|f ?& ?o|supply chain)|finance and operations|netsuite|sap|odoo|acumatica|epicor|sage (x3|intacct|200)|oracle (fusion|cloud erp|epm|erp))\b/, anchors: ['erp', 'erps'], words: ['erp'], cat: true },
  { re: /\b(e ?-?invoic\w*|einvoic\w*|electronic invoic\w*|peppol|fatoora)\b/, anchors: ['invoicing', 'invoice', 'invoices', 'einvoicing'], words: ['peppol', 'pint', 'fatoora', 'invoicing', 'einvoicing'], svc: ['vat'], cat: true, subj: ['peppol', 'pint', 'fatoora'] },
  { re: /\b(crm|dynamics 365 (sales|customer service|marketing)|customer engagement|salesforce|hubspot)\b/, anchors: ['crm'], words: ['crm'], cat: true },
  { re: /\b(vat|value added tax|tax (registration|consultan\w*|advis\w*|filing|compliance))\b/, anchors: ['vat'], words: [] },
  { re: /\b(ai|artificial intelligence|machine learning|copilot|genai|generative ai)\b/, anchors: [], words: [], wide: ['ai'] },   // no extra topic words: "generative ai" and "ai agent" stay as wide as "ai" (R13)
  { re: /\b(it (services|support|solutions|consulting|company|outsourcing|infrastructure)|managed it|information technology)\b/, anchors: [], words: [], wide: ['it'] }];
const FIT_TAX_SERVICE = /\b(registration|register|registering|deregistration|filing|returns?|compliance|compliant|consultants?|consultancy|consulting|advisors?|advisory|agents?|services?|refunds?|audit|auditing)\b/;
const FIT_SELLER = /\b(company|companies|firm|firms|agency|agencies|provider|providers|consultants?|consultancy|consultancies|consulting|services|service|partners?|vendors?|specialists?|experts?|solutions|integrators?)\b/;
const FIT_REAL_GEO = (t) => FIT_GEO.has(t) && t !== 'online' && t !== 'portal';
// the declared side, once per context: { text, toks: Set, anchors: Set, words: Set (stemmed), wide: Set }
const fitDeclared = (ctx) => {
  const o = ctx || {};
  const src = [...(Array.isArray(o.services) ? o.services : [o.services]), ...(o.protect || []), ...(o.brand_names || [])].filter(Boolean).map(x => fitLow(x)).join(' | ');
  const d = { text: src, toks: new Set(src.split(FIT_SPLIT_WORDS).filter(Boolean)), anchors: new Set(), words: new Set(), wide: new Set() };
  d.svc = new Set();
  for (const f of FIT_FAMILIES) if (f.re.test(src)) { f.anchors.forEach(a => d.anchors.add(a)); f.words.forEach(w => d.words.add(fitStem(w))); (f.wide || []).forEach(w => d.wide.add(w)); (f.svc || []).forEach(w => d.svc.add(w)); }
  // a product category the client named in a service ("CRM implementation", "Payroll outsourcing") is an anchor too (F-REH's rule, for every caller)
  for (const t of d.toks) if (FIT_SERVICE_CATS_K.has(t)) d.anchors.add(t);
  // what makes a vendor the client's own: everything the client told us, the topics included (some callers pass services only as topics)
  const topicsTxt = (Array.isArray(o.topics) ? o.topics : [o.topics]).filter(Boolean).map(x => fitLow(x)).join(' | ');
  d.vtext = src + ' | ' + topicsTxt; d.vtoks = new Set(d.vtext.split(FIT_SPLIT_WORDS).filter(Boolean));
  return d;
};
const FIT_SERVICE_CATS_K = new Set(['erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll']);
// Another company's PRODUCT or firm. Refused as 'other brand' unless the client declared it (its services, business line, chosen keywords or
// domain name it), or the keyword compares it ("dynamics 365 vs sap business one"). A partner word does not make SAP the client's: "sap
// implementation dubai" is a page for SAP's partners, not for a Dynamics 365 partner.
const FIT_VENDORS = [['SAP', ['sap', 's4hana']], ['Oracle NetSuite', ['netsuite'], ['oracle']], ['Oracle', ['oracle'], ['netsuite']], ['Odoo', ['odoo']], ['Sage', ['sage']], ['Acumatica', ['acumatica']],
  ['Epicor', ['epicor']], ['Infor', ['infor']], ['Syspro', ['syspro']], ['QuickBooks', ['quickbooks']], ['Xero', ['xero']], ['Tally', ['tally']], ['Zoho', ['zoho']], ['FreshBooks', ['freshbooks']],
  ['Microsoft Dynamics 365', ['dynamics', 'navision', 'axapta'], ['microsoft', 'business central']], ['Business Central', ['business central'], ['dynamics', 'microsoft']], ['Microsoft Copilot', ['copilot'], ['microsoft']],
  ['Salesforce', ['salesforce']], ['HubSpot', ['hubspot']], ['Pipedrive', ['pipedrive']], ['Freshworks', ['freshworks', 'freshsales']], ['Zendesk', ['zendesk']], ['ServiceNow', ['servicenow']], ['Workday', ['workday']],
  ['Storecove', ['storecove']], ['Pagero', ['pagero']], ['Avalara', ['avalara']], ['Sovos', ['sovos']], ['ClearTax', ['cleartax']], ['Edicom', ['edicom']], ['Tungsten', ['tungsten']], ['Basware', ['basware']],
  ['Comarch', ['comarch']], ['Banqup', ['banqup']], ['Unifiedpost', ['unifiedpost']], ['Tradeshift', ['tradeshift']], ['Coupa', ['coupa']],
  ['Capgemini', ['capgemini']], ['Deloitte', ['deloitte']], ['Accenture', ['accenture']], ['KPMG', ['kpmg']], ['PwC', ['pwc']], ['McKinsey', ['mckinsey']], ['IBM', ['ibm']], ['Infosys', ['infosys']],
  ['TCS', ['tcs']], ['Wipro', ['wipro']], ['Cognizant', ['cognizant']],
  ['OpenAI', ['openai', 'chatgpt']], ['Google Gemini', ['gemini']], ['Perplexity', ['perplexity']], ['Meta', ['meta']], ['Anthropic', ['anthropic', 'claude']], ['DeepSeek', ['deepseek']], ['Mistral', ['mistral']],
  ['Midjourney', ['midjourney']], ['Jasper', ['jasper']]];
// the first vendor the keyword names that the client did not declare: { name, word } or null
const fitVendor = (toks, decl, ownLabels) => {
  const line = ' ' + toks.join(' ') + ' ';
  const said = (w) => w.indexOf(' ') > 0 ? line.includes(' ' + w + ' ') : toks.includes(w);
  const declared = (w) => w.indexOf(' ') > 0 ? (' ' + String(decl.vtext || decl.text).replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ').includes(' ' + w + ' ') : ((decl.vtoks || decl.toks).has(w) || (ownLabels || []).includes(w));
  for (const [name, words, also] of FIT_VENDORS) {
    const w = words.find(said); if (!w) continue;
    if ([...words, ...(also || [])].some(declared)) continue;
    return { name, word: w };
  }
  return null;
};
const fitSerpDomains = (res) => { try { return ((((res || {}).tasks || [])[0] || {}).result || [])[0].items.filter(x => x && x.type === 'organic').sort((a, b) => (a.rank_group || 99) - (b.rank_group || 99)).map(x => fitHost(x.domain || String(x.url || '').replace(/^https?:\/\//, '').split('/')[0])).filter(Boolean); } catch (e) { return []; } };
// ---- R13 (2026-10-13, re-rating §3.11): TOPIC DISTANCE, the same 25% bar the outreach gate uses (OK.OFF_TOPIC in _outreach_kit.js) ----
// The full report's §4a offered "ai" (165,000/mo), "character ai" (110,000), "google ai", "humanize ai", "meta ai", "blackbox ai",
// "mh enterprises uae" and "microsoft ai", and the gap kept "mofa attestation dubai" and "how to check emirates id status with passport
// number", under a High finding telling the owner to build pages for them: the gate only ever refused classes somebody had listed
// (navigational, a declared competitor, a results-page label), so a brand or a subject nobody listed walked straight through. fitTopic()
// measures what share of a keyword's OWN distinctive words the site's topics carry. Place names and generic category words are neutral —
// they count for neither side, so "best erp software dubai" is judged on "erp" — and a keyword left with nothing but generic or place
// words ("ai", "google ai", "microsoft ai") is too broad for any page of this site to win.
const FIT_TOPIC_BAR = 0.25;
// B-3: category words too wide to stand for what a site sells on their own: "dubai business tax" and "uae businesses" were judged "a category you
// sell (business) in your market" because the site's services name "Dynamics 365 Business Central". They never count for a head term.
const FIT_WIDE = new Set(['business', 'businesses', 'company', 'companies', 'firms', 'finance', 'financial', 'tax', 'data', 'digital', 'online', 'web', 'technology', 'technologies', 'tech',
  'solutions', 'solution', 'services', 'service', 'systems', 'system', 'global', 'group', 'national', 'international', 'best', 'top', 'free', 'news', 'jobs', 'careers', 'smart', 'consulting',
  'consultants', 'consultancy', 'partners', 'partner', 'network', 'info', 'guide', 'guides', 'blog', 'list', 'directory', 'review', 'reviews', 'compare', 'comparison', 'pro', 'plus', 'one', 'first',
  'get', 'go', 'easy', 'home', 'world', 'city', 'market', 'media', 'shop', 'store', 'gulf', 'arab', 'arabia', 'emirates', 'google', 'microsoft', 'amazon', 'apple']);
const fitStem = (w) => w.length > 5 ? w.replace(/(ingly|ings|ing|ments|ment|ations|ation|ions|ion|ies|ers|er|ed|es|s|e)$/, '') : w;   // the outreach kit's stem: invoice / invoices / invoicing -> invoic
// E-GATE (2026-10-21, pre-launch run D4): the topic words drop every word of two letters (below), so "ai" is never one of them, and a client
// whose first declared service is "AI consulting" was told "ai consulting services uae", "ai consulting dubai" and "best ai consulting firms
// dubai" were "too broad" (only category or place words, none of them the site's). Making "ai" a topic word on its own is not the fix: it is a
// category word (R13), and with it every "ai" + category or place search of an AI-selling site passed ("ai online", "ai in cloud", "best ai
// apps", harness S103). The short word counts through the client's own phrase instead (fitCarriedName below): a keyword made only of category
// and place words that carries the WHOLE of a short topic phrase (a service the client named, a keyword they chose: "AI consulting", "Power
// BI", "HR software") names that service. Two-letter words count there because fitTokens keeps them.
const fitTopicWords = (topics) => new Set(fitSyn(Array.isArray(topics) ? topics.filter(Boolean).join(' ') : String(topics || ''))
  .split(FIT_SPLIT_WORDS).filter(t => t.length > 2 && !FIT_STOP.has(t) && !FIT_GEO.has(t)).map(fitStem));
// E-GATE (D4): words a buyer adds to any service search ("ai consulting cost uae", "best ai consulting firm dubai"). They say how the person
// buys, not what they buy, so they are neutral like a place: "ai consulting cost uae" was refused as off topic on the word "cost" alone.
const FIT_BUYER = new Set(['cost', 'costs', 'price', 'prices', 'pricing', 'fee', 'fees', 'quote', 'quotes', 'cheap', 'cheapest', 'affordable', 'firm', 'near', 'nearby']);
const fitAnd = (a) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// the short topic phrase (2 to 6 words, never prose) whose every word the keyword carries ("consultants" carries "consulting": the same stem rule as fitTopic)
const fitCarriedName = (toks, topics) => { const ks = toks.filter(t => !FIT_GEO.has(t)).map(fitStem);
  const hit = (x) => { const s = fitStem(x); return ks.some(k => k === s || (k.length >= 5 && s.length >= 5 && (k.indexOf(s) === 0 || s.indexOf(k) === 0))); };
  for (const t of (Array.isArray(topics) ? topics : [topics])) { const raw0 = String(t || '').replace(/\s+/g, ' ').trim(); if (!raw0) continue; const raw = fitSyn(raw0);
    const w = fitTokens(raw).filter(x => !FIT_GEO.has(x) && !/^\d+$/.test(x));
    if (w.length < 2 || w.length > 6) continue;
    if (w.every(hit)) return raw0; }
  return ''; };
// B-3: the topics as PHRASES (one service name, one configured keyword, one description), so a common word can be judged against the name
// it came from. `dist` = the phrase's own distinctive words (stemmed); prose (more than 6 of them) never vouches for a common word.
const fitTopicPhrases = (topics) => (Array.isArray(topics) ? topics.filter(Boolean).map(String) : [String(topics || '')])
  .map(t => { const w = fitSyn(t).split(FIT_SPLIT_WORDS).filter(x => x.length > 2 && !FIT_STOP.has(x) && !FIT_GEO.has(x) && !/^\d+$/.test(x));
    return { dist: [...new Set(w.filter(x => !FIT_GENERIC.has(x)).map(fitStem))], words: [...new Set(w.map(fitStem))] }; })
  .filter(p => p.dist.length).map(p => ({ ...p, prose: p.dist.length > 6 }));
function fitTopic(keyword, topics, ctx) {
  const o = ctx || {};
  const bar = typeof o.topic_bar === 'number' ? o.topic_bar : FIT_TOPIC_BAR;
  const label = String(o.topic_label || 'what this website sells');
  const T = fitTopicWords(topics);
  const PH = fitTopicPhrases(topics);
  // With little on file the measure would refuse good keywords, so under topic_min_words (12) distinctive words it judges nothing: a site
  // whose services and description are a single line gets no topic refusals at all ("no evidence, no refusal").
  if (T.size < (typeof o.topic_min_words === 'number' ? o.topic_min_words : 12)) return { ok: true, reason: '', detail: T.size ? 'too few topic words on file (' + T.size + ') to judge topic distance' : 'no topics on file, so topic distance was not judged', share: null };
  // KW-GATE (2026-10-21): an Arabic keyword is judged on its English reading; a "number 1" claim says nothing about the subject
  const AR = fitArabic(keyword);
  const toks = fitTokens(fitSyn(AR.text).replace(/(^|\s)(no\.? ?1|number (one|1)|#1)(?=\s|$)/gi, ' '));
  const decl = o._decl || fitDeclared(o);
  for (const w of decl.words) T.add(w);
  const unread = new Set(AR.unread);
  let own = toks.filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !FIT_BUYER.has(t) && !/^[\d.]+$/.test(t));   // F-KW: a year or a number ("2026", "3.0") is neutral, like a place; E-GATE: so is a buyer's word (cost, firm)
  // KW-GATE: a product category the client declared (erp for a Business Central partner, vat and invoicing next to e-invoicing) is a matched word of the keyword
  // a neighbouring tax word ("vat" next to e-invoicing compliance) counts only when the keyword asks for a service done for the buyer:
  // "vat registration uae" is the client's work, "uae vat", "vat tax uae" and "online vat calculator" are not
  const svcAsk = FIT_TAX_SERVICE.test(' ' + toks.join(' ') + ' ');
  const anchors = [...new Set(toks.filter(t => decl.anchors.has(t) || (svcAsk && (decl.svc || new Set()).has(t))))];
  const known = [...T];
  const stemHit = (s, x) => x === s || (x.length >= 5 && s.length >= 5 && (s.indexOf(x) === 0 || x.indexOf(s) === 0));
  const matches = (t) => { const s = fitStem(t); return T.has(s) || known.some(x => stemHit(s, x)); };
  // B-3: a common word (FIT_COMMON) is on topic only through a service NAME the keyword carries whole, or two words of (prose never vouches)
  // ("business central partner uae" carries two words of "Dynamics 365 Business Central"; "intelligent software solutions" one of "Intelligent Document Processing")
  const ownStems = toks.filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !FIT_BUYER.has(t) && !/^\d+$/.test(t)).map(fitStem);
  const allStems = toks.filter(t => t.length > 2 && !FIT_GEO.has(t)).map(fitStem);
  const viaName = (t) => { const s = fitStem(t); return PH.some(ph => !ph.prose && ph.dist.some(x => stemHit(s, x))
    && (ph.dist.every(x => ownStems.some(k => stemHit(k, x))) || ph.words.filter(x => allStems.some(k => stemHit(k, x))).length >= 2)); };
  const matchOwn = (t) => FIT_COMMON.has(t) ? viaName(t) : matches(t);
  // a keyword made only of category and place words is a head term: it is on topic when at least two of those categories are the site's own
  // ("erp software uae", "best erp software dubai"), and too broad when only one is and there is no market in it either ("ai", "google ai")
  // an Arabic word the glossary cannot read is neither evidence nor a refusal once another word of the keyword matched
  if (unread.size && own.some(t => !unread.has(t) && matchOwn(t))) own = own.filter(t => !unread.has(t));
  if (!own.length) {
    const cats = [...new Set(toks.filter(t => (FIT_GENERIC.has(t) && !FIT_WIDE.has(t) && matches(t)) || decl.anchors.has(t)))];   // B-3: a wide word never stands for a category
    // MKT (2026-10-27): with the website's market given, only a place IN that market is "your market" ("erp software gcc" for a Pakistan site is not)
    const hasPlace = o.market ? fitMarket(keyword, o.market).inside.length > 0 : toks.some(FIT_REAL_GEO);
    if (cats.length >= 2 || (cats.length >= 1 && hasPlace)) return { ok: true, reason: '', detail: 'a category you sell (' + cats.join(', ') + ')' + (hasPlace ? ' in your market' : ''), share: 1 };
    // KW-GATE (review 13): "it company dubai" for an IT firm, "best ai companies uae" for an AI consultancy: a two-letter category the client
    // declared, with a word naming a seller. "ai", "ai uae", "ai online", "best ai apps" carry no seller and stay too broad.
    const wide = toks.filter(t => decl.wide.has(t));
    if (wide.length && FIT_SELLER.test(' ' + toks.join(' ') + ' ')) return { ok: true, reason: '', detail: 'a search for a provider of ' + wide[0].toUpperCase() + ', a category you sell', share: 1 };
    const carried = fitCarriedName(toks, topics);
    if (carried) return { ok: true, reason: '', detail: 'it names "' + carried + '", part of ' + label, share: 1 };
    // E-GATE (D4): the sentence names the words, not the keyword again (it read "... and the keywords you chose ("<the keyword itself>")")
    return { ok: false, reason: 'too broad', detail: (toks.length === 1 ? 'its one word, "' + toks[0] + '", is a category or a place' : 'it has only category or place words, ' + fitAnd(toks.map(t => '"' + t + '"'))) + ', so nothing in it points to ' + label, share: cats.length ? 0.5 : 0 };
  }
  const hits = own.filter(matchOwn);
  const share = Math.round(100 * (hits.length + anchors.length) / (own.length + anchors.length)) / 100;
  const readAs = AR.read ? ' (read as "' + AR.text + '")' : '';
  if (share < bar) return { ok: false, reason: 'off topic', detail: Math.round(share * 100) + '% of its own words match ' + label + ' (' + Math.round(bar * 100) + '% is the bar): '
    + own.filter(t => hits.indexOf(t) < 0).slice(0, 4).join(', ') + readAs + '. Add it to your services if you do sell it.', share };
  return { ok: true, reason: '', detail: Math.round(share * 100) + '% of its own words match ' + label + (anchors.length ? ' ("' + anchors.join('", "') + '" is a category you listed)' : ''), share };
}
// ---- F-KW (2026-10-20, findings 1 and 2): POSITIVE topic evidence, for the decisions that write on their own ----
// fitTopic answers "may we refuse it?" and, with fewer than 12 topic words on file, refuses nothing ("no evidence, no refusal"). That is the
// right rule for a refusal and the wrong one for writing a page on our own: a site that lists two services passed every keyword. fitEvidence
// answers "is there evidence it is the client's subject?": `in` = at least the topic bar of the keyword's own words is in the topics given (any
// number of topic words); `out` = with 12+ topic words on file the keyword misses the bar (a refusal); `unknown` = too little on file to say,
// which a caller must treat as NOT in topic (a suggestion at most) and say so in plain words.
// F-REH (2026-10-20, real-credit rehearsal): a DECLARED service's product-category word is positive evidence. "crm service provider uae" for a
// client who listed "CRM implementation" came back "not enough information": `crm` is a category word (FIT_GENERIC), which the share rule
// treats as neutral, so the keyword was judged on "provider" alone. When the client named the category in a service (ctx.services = the
// services they DECLARED, never the crawl's guesses), that word counts as one of the keyword's own words AND as a hit, at any number of topic
// words on file. Only product categories qualify: `ai`, `software`, `cloud` and the wide words never do ("character ai" stays off topic for an
// "AI consulting" site); a FIT_COMMON word ("sales", "central") still needs the whole service name, as in fitTopic.
const FIT_SERVICE_CATS = new Set(['erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll']);
// the declared product families (FIT_FAMILIES `cat`) of these services, read on the services alone (never the crawl)
const fitServiceFamilies = (services) => { const txt = (Array.isArray(services) ? services : [services]).filter(Boolean).map(x => fitSyn(x)).join(' | ');
  return txt ? FIT_FAMILIES.filter(f => f.cat && f.re.test(txt)) : []; };
const fitServiceAnchors = (keyword, services) => {
  const svc = new Set((Array.isArray(services) ? services : [services]).filter(Boolean).flatMap(x => fitTokens(fitSyn(x))).filter(t => FIT_SERVICE_CATS.has(t)).map(fitStem));
  for (const f of fitServiceFamilies(services)) f.anchors.forEach(a => svc.add(fitStem(a)));   // N1: Business Central / D365 Finance -> erp, D365 Sales -> crm
  if (!svc.size) return [];
  return [...new Set(fitTokens(fitSyn(keyword)).filter(t => FIT_SERVICE_CATS.has(t) && svc.has(fitStem(t))))];
};
function fitEvidence(keyword, topics, ctx) {
  const o = ctx || {};
  const T = fitTopicWords(topics);
  const anchors = fitServiceAnchors(keyword, o.services || []);
  // KW-GATE: judged on the topics alone here (no declared-category anchors), so a keyword that passes only through a declared category says so (basis below)
  const t = T.size ? fitTopic(keyword, topics, { ...o, topic_min_words: 1, _decl: { ...fitDeclared(o), anchors: new Set(), svc: new Set() } }) : { ok: false, share: null, detail: '' };
  if (t.ok && t.share != null) return { verdict: 'in', share: t.share, words: T.size, detail: t.detail, basis: 'topics' };
  // N1: the name of a standard the client works in (PINT-AE, Peppol, FATOORA for an e-invoicing service) makes the search the client's subject
  const subjToks = fitTokens(fitSyn(keyword));
  for (const f of fitServiceFamilies(o.services || [])) { const w = (f.subj || []).find(x => subjToks.includes(x));
    if (w) return { verdict: 'in', share: t.share == null ? null : t.share, words: T.size, basis: 'declared service', anchors: [w],
      detail: '"' + w + '" is part of a service you listed (' + (o.services || []).find(s => f.re.test(fitSyn(s))) + ')' }; }
  if (anchors.length) {
    // the share again, with the declared category word counted as the keyword's own and as matched
    const toks = fitTokens(fitSyn(keyword));
    const own = toks.filter(x => x.length > 2 && !FIT_GEO.has(x) && !FIT_GENERIC.has(x) && !FIT_BUYER.has(x) && !/^\d+$/.test(x));
    const PH = fitTopicPhrases(topics), known = [...T];
    const stemHit = (s, x) => x === s || (x.length >= 5 && s.length >= 5 && (s.indexOf(x) === 0 || x.indexOf(s) === 0));
    const ownStems = own.map(fitStem), allStems = toks.filter(x => x.length > 2 && !FIT_GEO.has(x)).map(fitStem);
    const viaName = (w) => { const s = fitStem(w); return PH.some(ph => !ph.prose && ph.dist.some(x => stemHit(s, x)) && (ph.dist.every(x => ownStems.some(k => stemHit(k, x))) || ph.words.filter(x => allStems.some(k => stemHit(k, x))).length >= 2)); };
    const hit = (w) => FIT_COMMON.has(w) ? viaName(w) : (T.has(fitStem(w)) || known.some(x => stemHit(fitStem(w), x)));
    const hits = own.filter(hit).length + anchors.length, all = own.length + anchors.length;
    const share = Math.round(100 * hits / all) / 100;
    const bar = typeof o.topic_bar === 'number' ? o.topic_bar : FIT_TOPIC_BAR;
    // N1: a category reached through a product the client listed is named with that product ("erp" for Dynamics 365 Business Central)
    const said = new Set((o.services || []).flatMap(x => fitTokens(fitSyn(x))).map(fitStem));
    const via = anchors.every(a => said.has(fitStem(a))) ? '' : ((o.services || []).find(s => fitServiceFamilies([s]).some(f => f.anchors.some(a => anchors.includes(a)))) || '');
    if (share >= bar) return { verdict: 'in', share, words: T.size, basis: 'declared service', anchors,
      detail: '"' + anchors.join('", "') + '" ' + (via ? 'is the category of ' + via + ', one of the services you listed' : 'is one of the services you listed') + (own.length ? ' (' + Math.round(share * 100) + '% of its own words match)' : '') };
  }
  if (!T.size) return { verdict: 'unknown', share: null, words: 0, detail: 'nothing is on file yet about what this website sells or which keywords you chose' };
  if (T.size >= 12) return { verdict: 'out', share: t.share == null ? null : t.share, words: T.size, detail: t.detail };
  return { verdict: 'unknown', share: t.share == null ? null : t.share, words: T.size, detail: 'too little is on file about what this website sells to tell whether this keyword is part of it' };
}
// ---- E-GATE (2026-10-21, pre-launch run RV-11): a search made by people looking for WORK or TRAINING, read from its results page ----
// The job-search rule (4b) reads the keyword's own words only, so it refused "ai consultant jobs" and "ai consultant salary" and let "ai
// consultant" through: research labelled it commercial, "buyers comparing providers", Easy, and it became the client's ladder head, while its
// results page was ae.indeed.com, usaii.org (a certification course) and upwork, and the questions people also ask were "What is AI
// consulting's salary?" and "How do I become an AI consultant?". fitCareer reads three kinds of evidence a caller may have:
//   pages   - the top results ({ domain, url, title } or domains): job boards, salary sites and course / certification sites, or a page whose
//             address or title is a job listing or a course;
//   paa     - the "people also ask" questions: pay, jobs, careers, becoming one, courses, certification;
//   related - the research pool: of the searches that contain all of this keyword's own words, the share that are about jobs, pay or courses.
// Points: 3+ such pages 1.5, 2 pages 1, 1 page 0.5; 2+ questions 1, one 0.5; related 40%+ of 4+ variants 1. A career search needs 1.5, so
// one kind of evidence alone is never enough unless the results page itself is mostly job and course pages. A keyword with a product or
// buyer word ("ai consulting services uae", "hire an ai consultant", "recruitment software") is never one. A site whose own short topics
// (a service name, a chosen keyword; never prose) are recruitment keeps its job searches, one that sells training keeps its course searches.
const FIT_JOB_HOSTS = /(^|\.)(naukrigulf|naukri|indeed|glassdoor|bayt|monster|monstergulf|foundit|gulftalent|ziprecruiter|jooble|careerjet|simplyhired|wellfound|laimoon|drjobpro|jobsdb|jobstreet|seek|reed|totaljobs|careerbuilder|dice|payscale|salary|salaryexplorer|ambitionbox|talent|adzuna|jobrapido|levels)\.[a-z.]+$/;
const FIT_COURSE_HOSTS = /(^|\.)(coursera|udemy|edx|simplilearn|udacity|usaii|iabac|greatlearning|mygreatlearning|upgrad|datacamp|skillshare|futurelearn|pluralsight|classcentral|emeritus|edureka|intellipaat|knowledgehut|careerfoundry|springboard|codecademy|alison)\.[a-z.]+$/;
const FIT_JOB_PATH = /\/(jobs?|careers?|vacanc[a-z]*|salar[a-z]*)(\/|$|-|\?)/i, FIT_COURSE_PATH = /\/(courses?|certifications?|learning)(\/|$|-|\?)/i;
const FIT_JOB_TITLE = /\b(jobs?|vacanc(y|ies)|hiring now|salar(y|ies))\b/i, FIT_COURSE_TITLE = /\b(courses?|certification|certificate program(me)?|program fee|bootcamp|diploma|degree)\b/i;
const FIT_JOB_Q = /\b(salary|salaries|earn|earns|earning|become|becoming|jobs?|careers?|qualifications?)\b/i, FIT_COURSE_Q = /\b(courses?|certifications?|degree|study)\b/i;
const FIT_JOB_KW = /\b(jobs?|careers?|vacanc(y|ies)|salary|salaries|internships?|cv|resume|become|becoming)\b/, FIT_COURSE_KW = /\b(courses?|certifications?|degree|diploma)\b/;
const FIT_BUYER_KW = /\b(services?|company|companies|firms?|agency|agencies|provider|providers|vendor|vendors|partners?|hire|cost|costs|price|prices|pricing|quote|quotes|outsourc\w*)\b/;
// KW-GATE (review 8): what a recruitment or a training business calls what it sells. Read from the client's own short topics (service names,
// chosen keywords; never prose), so "Manpower supply", "Executive search", "Employment agency" keep job searches and "Power BI workshops",
// "Corporate learning programs", "Excel bootcamps" keep course searches. One definition for rule 4b and for fitCareer.
const FIT_SELLS_JOBS = /\b(recruit\w*|staffing|staff augmentation|hiring|headhunt\w*|talent (acquisition|search|solutions)|manpower|employment (agenc\w*|services?)|placements?|executive search|job (board|portal)s?|careers? (services?|coaching))\b/;
const FIT_SELLS_COURSES = /\b(train\w*|courses?|educat\w*|academ\w*|tutor\w*|learning|e-?learning|workshops?|bootcamps?|class(es)?|institutes?|institution|certification (training|courses?|programs?|preparation))\b/;
const fitSells = (topics) => { const short = (Array.isArray(topics) ? topics : [topics]).filter(t => t && fitTokens(t).length <= 6).map(fitLow).join(' | ');
  return { jobs: FIT_SELLS_JOBS.test(short), courses: FIT_SELLS_COURSES.test(short) }; };
// KW-GATE (review 6): a word the keyword itself carries is not evidence about the results page ("certification" in "iso 27001 certification
// dubai" is in every buyer's title too). The title / question is read without the keyword's own words.
const fitWithout = (text, toks) => { let t = ' ' + fitLow(text) + ' '; for (const w of toks) t = t.split(new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g')).join(' '); return t; };
function fitCareer(keyword, o) {
  o = o || {};
  const kw = fitLow(fitArabic(keyword).text).replace(/\s+/g, ' ').trim();
  const none = (why) => ({ career: false, points: 0, signals: [], detail: '', why });
  if (!kw) return none('no keyword');
  if (FIT_PRODUCT.test(' ' + kw + ' ') || FIT_BUYER_KW.test(' ' + kw + ' ')) return none('it carries a product or buyer word');
  const S = fitSells(o.topics);
  const sellsJobs = S.jobs, sellsCourses = S.courses;
  if (sellsJobs && sellsCourses) return none('this website sells recruitment and training');
  const kwToks = fitTokens(kw);
  const isJob = (p) => !sellsJobs && (FIT_JOB_HOSTS.test(p.domain) || FIT_JOB_PATH.test(p.path) || FIT_JOB_TITLE.test(fitWithout(p.title, kwToks)));
  const isCourse = (p) => !sellsCourses && (FIT_COURSE_HOSTS.test(p.domain) || FIT_COURSE_PATH.test(p.path) || FIT_COURSE_TITLE.test(fitWithout(p.title, kwToks)));
  const pages = (o.pages || []).map(p => typeof p === 'string' ? { domain: p, url: '', title: '' } : (p || {}))
    .map(p => ({ domain: fitHost(p.domain || p.url || ''), path: String(p.url || '').replace(/^https?:\/\/[^/]+/i, ''), title: String(p.title || '') })).filter(p => p.domain).slice(0, 10);
  const careerDom = [...new Set(pages.filter(p => isJob(p) || isCourse(p)).map(p => p.domain))];
  const qs = [...new Set((o.paa || []).map(q => String(q || '').trim()).filter(q => q && ((!sellsJobs && FIT_JOB_Q.test(fitWithout(q, kwToks))) || (!sellsCourses && FIT_COURSE_Q.test(fitWithout(q, kwToks))))))];
  const own = fitTokens(kw).filter(t => !FIT_GEO.has(t));
  const variants = [...new Set((o.related || []).map(r => fitLow(typeof r === 'string' ? r : (r || {}).keyword).replace(/\s+/g, ' ').trim()))]
    .filter(r => r && r !== kw && own.length && own.every(t => fitTokens(r).includes(t)));
  const careerVar = variants.filter(r => (!sellsJobs && FIT_JOB_KW.test(' ' + r + ' ')) || (!sellsCourses && FIT_COURSE_KW.test(' ' + r + ' ')));
  const pp = careerDom.length >= 3 ? 1.5 : careerDom.length === 2 ? 1 : careerDom.length === 1 ? 0.5 : 0;
  const qp = qs.length >= 2 ? 1 : qs.length === 1 ? 0.5 : 0;
  const rp = variants.length >= 4 && careerVar.length / variants.length >= 0.4 ? 1 : 0;
  const points = pp + qp + rp;
  const signals = [];
  if (careerDom.length) signals.push('job, salary or course pages rank for it (' + careerDom.slice(0, 4).join(', ') + ')');
  if (qs.length) signals.push('the questions people also ask are about pay, jobs or training ("' + qs[0].replace(/["\u201c\u201d]/g, '') + '")');
  if (rp) signals.push(careerVar.length + ' of the ' + variants.length + ' related searches are about jobs, pay or courses');
  if (points < 1.5) return { career: false, points, signals, detail: '', why: 'not enough evidence' };
  // KW-GATE (review 5): questions and related searches alone never make a career search: at least one job, salary or course page must rank for it
  if (!careerDom.length) return { career: false, points, signals, detail: '', why: 'no job, salary or course page ranks for it' };
  return { career: true, points, signals, why: '',
    detail: 'people searching it are mostly looking for work or training, not for a provider: ' + signals.join('; ') };
}
// ctx: { intent, own_domain, competitors: [domains, declared], serp_domains: [domains on the results page / auto-detected rivals], brands: { name: domain } (learned),
//       serp: [this keyword's own top domains, in rank order] (optional), protect: [words of the head term / seeds / services], relevance: fn (G19 hook) }
// F-10 (production review 2026-11-12, section 189): a search for one website by its ADDRESS ("zylo com", "zylo.com", "www zylo", "zylo co uk")
// is navigational whatever the search data says: people want that site, not a page of yours (the Recommendations told a client to move
// "otherbrand com" into the top 3). The same rule as the web app's addressSearchLabel (app/shared/src/search-advice.ts). "net" is left out
// ("asp net" is a subject), and so are "node.js" / "asp.net" (js and net are not a top-level domain people type here).
// Kept identical in effect to the app's addressSearchLabel after its review (2026-11-12): the whole search is a host ("zylo.com"); a name
// followed by com / net / org (org only after one word) or by "co" and a country ("zylo com pk", "zylo co uk"); "www" and one name. "info",
// "io" and "ai" as a separate word never ("vat info", "generative ai"); the label must be a distinctive name (4+ letters, the gate's own
// label rule), so "erp com", "company info", "non profit org" and "socket.io developers" are subjects, not addresses.
const FIT_CC = 'uk|ae|in|za|nz|au|pk|sa|qa|om|kw|bh|eg|jp|sg|my';
const FIT_HOST_ONLY = new RegExp('^(?:https?://)?(?:www\\.)?([a-z0-9-]+)\\.(?:com|net|org|io|ai|co|ae|sa|pk|qa|om|kw|bh|eg|in|uk|us|de|fr)(?:\\.(?:' + FIT_CC + '))?(?:/\\S*)?$');
const FIT_NAME_TAIL = new RegExp('^(\\S+(?:\\s\\S+)?)\\s(com|net|org|co)(?:\\s(' + FIT_CC + '))?$');
/** a search for one website by its address: the label typed ("zylo"), or '' (own = the site's own label, always an address of it) */
const fitAddressLabel = (query, own) => {
  let q = String(query == null ? '' : query).replace(/\s+/g, ' ').trim().toLowerCase();
  if (!q) return '';
  const www = /^www(\s|\.)/.test(q) && !/^www\.[a-z0-9-]+\.[a-z]/.test(q) ? (q = q.replace(/^www[\s.]+/, ''), true) : false;
  let label = '';
  const host = q.match(FIT_HOST_ONLY);
  if (host) label = host[1];
  else {
    const t = q.match(FIT_NAME_TAIL);
    if (t) { const words = t[1].split(' '); const tld = t[2]; if ((tld === 'co' && t[3]) || (tld !== 'co' && (tld !== 'org' || words.length === 1))) label = words.join(''); }
    else if (www && /^[a-z0-9-]+$/.test(q)) label = q;
  }
  if (!label) return '';
  if (own && own.length >= 4 && label.startsWith(own)) return label;
  return label.replace(/-/g, '').length >= 4 && fitOwnLabels(label + '.example', [], []).length ? label : '';
};
function fitGate(keyword, ctx) {
  ctx = ctx || {};
  // KW-GATE (2026-10-21): an Arabic keyword is judged on its English reading (fitArabic); the sentence says how it was read
  const AR = fitArabic(String(keyword || ''));
  const kw = AR.text.toLowerCase().replace(/\s+/g, ' ').trim();
  const res = (r) => (AR.read && r && r.ok === false && r.detail && !/read as "/.test(r.detail)) ? { ...r, detail: r.detail + ' (read as "' + AR.text + '")' } : r;
  const toks = fitTokens(kw); const squashed = toks.join('');
  if (!toks.length) return { ok: false, reason: 'empty', detail: 'no keyword' };
  const protect = [...new Set((ctx.protect || []).flatMap(p => fitTokens(p)))];
  const decl = fitDeclared(ctx);
  const has = (re) => re.test(' ' + kw + ' ');
  const contentWord = has(FIT_CONTENT), partnerWord = has(FIT_PARTNER), compareWord = has(FIT_COMPARE), portalWord = has(FIT_PORTAL);
  const topicsOn = !!(ctx.topics && (Array.isArray(ctx.topics) ? ctx.topics.length : String(ctx.topics).trim()));
  const sellsWhat = fitSells(ctx.topics || []);
  // 1. the website itself
  // F-KW (2026-10-20, finding 5): only a DISTINCTIVE label is a brand. On an exact-match domain the label is made of the very words the client
  //    sells ("erp-software.ae" -> "erpsoftware"), and "erp software uae" was refused as the site's own brand (fitOwnLabels above).
  // KW-GATE (2026-10-21): a label that is also a word of what the client declared is its TOPIC as well as its name: "peppol" for peppol.org
  //    (services "Peppol network", "Peppol access point certification") made "what is peppol", "peppol access point" and "peppol uae"
  //    navigational. Such a label is judged like any other topic word; a login, a job or a course search for it is still refused below.
  const ownLabels = fitOwnLabels(ctx.own_domain, toks, protect);
  // TR28-K L14: also across stop words
  for (const l of ownLabels) if ((toks.includes(l) || (squashed + ' ' + kw.replace(/[^\p{L}\p{N}]/gu, '')).includes(l)) && !decl.toks.has(l)) {
    if (has(FIT_JOBS) && !sellsWhat.jobs) return { ok: false, reason: 'job search', detail: 'people looking for work at this company (' + l + '), not buyers of what it sells' };
    return { ok: false, reason: 'own brand', detail: 'names the website itself (' + l + ')' };
  }
  // 1b. F-10 (section 189): a search for a website by its address (the website's own, or another one)
  { const own = fitHost(ctx.own_domain).split('.')[0]; const al = fitAddressLabel(kw, own); if (al) {
    return (own && (al === own || (own.length >= 4 && al.includes(own))))
      ? { ok: false, reason: 'own brand', detail: 'people looking for your own website by its address (' + kw + ')' }
      : { ok: false, reason: 'navigational', detail: 'people looking for one website by its address (' + kw + '), not for what you sell' }; } }
  // 2. the search data says navigational
  if (String(ctx.intent || '').toLowerCase() === 'navigational') return { ok: false, reason: 'navigational', detail: 'the search data classifies it as navigational (people look for one particular website)' };
  // 2b. MKT (2026-10-27, AUDIT M4): with the website's market given (ctx.market, ISO-2), a keyword that names only places outside it is a
  //     search of another market ("ai automation solutions gcc" for a Pakistan website). The keyword the client chose itself (ctx.protect,
  //     the whole keyword) is never refused here: the app asked them first, and they decided.
  if (ctx.market) {
    const mk = fitMarket(String(keyword || ''), ctx.market);
    const chosen = (ctx.protect || []).some(p => fitLow(p).replace(/\s+/g, ' ').trim() === fitLow(keyword).replace(/\s+/g, ' ').trim());
    if (!mk.ok && !chosen) return res({ ok: false, reason: 'other market', detail: 'a search about ' + fitAnd(mk.outside.map(w => '"' + w + '"')) + ', outside the market this website is measured in (' + mk.iso + ')' });
  }
  // 3. a public body or an identity document: "ministry of finance", "federal tax authority" (no content / buying word), "fta", "emaratax uae",
  //    "emirates id status" (the body alone, or with a portal / status word); "zatca e invoicing" and "fta vat registration" are topics and stay
  const govWord = (' ' + kw + ' ').match(FIT_GOV_WORDS);
  if (govWord && !contentWord) return { ok: false, reason: 'government', detail: 'a public body, not a topic (' + String(govWord[1] || govWord[0]).trim() + ')' };
  const govName = (' ' + kw + ' ').match(FIT_GOV_NAMES);
  if (govName) {
    const body = String(govName[1] || govName[0]).trim();
    const rest = toks.filter(t => !fitTokens(body).includes(t) && !FIT_GEO.has(t) && !/^(check|checking|card|number|no|online|status)$/.test(t));
    if (!rest.length || (portalWord && !contentWord)) return { ok: false, reason: 'government', detail: 'a public body or an identity document, not a topic (' + body + ')' };
    // R60 (2026-10-16, re-rating 2026-10-15): "mofa attestation dubai" and "how to check emirates id status with passport number" walked
    // through because one more word ("attestation", "passport") or a content word ("how to") made them look like a topic. A word that only
    // names what the public body does FOR A PERSON (attest a document, issue a passport or visa, renew a card, collect a fine, book an
    // appointment) adds no topic: the searcher still wants the body's own service, whatever "how to" is in front of it. "fta vat registration"
    // and "zatca e invoicing" keep a business topic word of their own, so they stay.
    if (rest.every(t => FIT_GOV_SERVICE.test(t))) return { ok: false, reason: 'government', detail: 'a service a public body provides to a person, not a topic for this website (' + body + ': ' + rest.join(' ') + ')' };
  }
  const serp = (ctx.serp || []).map(fitHost).filter(Boolean).slice(0, FIT_CFG.serp_top);
  // KW-GATE (review 2): a results page full of government sites says the searcher may want the public body, unless the keyword carries what
  //    the client declared it sells: "vat registration uae" for a VAT consultancy (tax.gov.ae, u.ae, mof.gov.ae, ey, pwc) is its own service
  const declaredHere = () => topicsOn && (toks.some(t => decl.anchors.has(t)) || fitTopic(AR.read ? keyword : kw, ctx.topics, { ...ctx, topic_min_words: 1, _decl: decl }).ok);
  if (serp.length >= FIT_CFG.serp_hold && serp.filter(fitGovHost).length >= FIT_CFG.serp_hold && !partnerWord && !declaredHere()) return { ok: false, reason: 'government', detail: 'the results page belongs to government sites (' + [...new Set(serp.filter(fitGovHost))].slice(0, 3).join(', ') + ')' };
  // B-3 (2026-10-17): what the site's own topics say it sells (empty when none are on file), for the two rules below
  const topicT = topicsOn ? fitTopicWords(ctx.topics) : null;
  const sells = (re) => !!topicT && [...topicT].some(w => re.test(w));
  // 3b. a document service a public body provides to a person, without the body's name ("uae document attestation"): refused unless the
  //     site's own topics say it sells that service (an attestation agency keeps it)
  const docSvc = toks.filter(t => FIT_DOC_SERVICE.test(t));
  if (docSvc.length && !sells(/^(attest|apostill|legali|notar)/)) {
    const restD = toks.filter(t => !FIT_GEO.has(t) && !FIT_DOC_SERVICE.test(t) && !FIT_GOV_SERVICE.test(t) && !FIT_GOV_NAMES.test(' ' + t + ' ')
      && !/^(online|services?|centre|center|centres|centers|near|price|prices|cost|costs|company|companies|agency|agencies|best|top|cheap|fast|same|day|requirements?|procedure|process|steps)$/.test(t));
    if (!restD.length) return { ok: false, reason: 'government', detail: 'a document service public bodies (a ministry, an embassy, a notary) provide to a person (' + docSvc.join(' ') + '), not a topic for this website' };
  }
  // 4. a login / portal / status task
  if (portalWord && !contentWord) return { ok: false, reason: 'portal', detail: 'a login, portal, status or application task: people want the owner\'s own site' };
  // 4b. a person looking for work (B-3): no product word in it, and the site's topics are not recruitment
  //     (KW-GATE review 8: manpower, employment agencies, executive search and placements are recruitment too)
  if (has(FIT_JOBS) && !has(FIT_PRODUCT) && !sellsWhat.jobs && !sells(/^(recruit|staff|hiring|job|career|headhunt|talent)/)) return res({ ok: false, reason: 'job search', detail: 'people looking for work, not buyers of what this website sells' });
  //     KW-GATE: a person looking for a course for themselves ("netsuite certification course"), unless the client sells training
  if (has(FIT_COURSE_ONLY) && !has(FIT_PRODUCT) && !has(FIT_BUYER_KW) && !sellsWhat.courses) return res({ ok: false, reason: 'job search', detail: 'people looking for a course or a certificate for themselves, not buyers of what this website sells' });
  // 4c. the same, read from the keyword's results page when the caller has it (E-GATE RV-11: ctx.career = { pages, paa, related })
  if (ctx.career && typeof ctx.career === 'object') { const c = fitCareer(kw, { ...ctx.career, topics: ctx.career.topics || ctx.topics || [] }); if (c.career) return { ok: false, reason: 'job search', detail: c.detail, career: c }; }
  // 5. another company's brand. A declared competitor's label counts anywhere in the keyword; a results-page label (often a dictionary word:
  //    facts.ae) only where a product name sits — first, or right before a category word ("facts erp", "best facts erp"; not "erp facts and figures")
  const rescue = partnerWord || compareWord;
  const leads = (l) => { const i = toks.indexOf(l); return i === 0 || (i > 0 && i + 1 < toks.length && (FIT_GENERIC.has(toks[i + 1]) || protect.includes(toks[i + 1]))); };
  for (const d of (ctx.competitors || [])) for (const l of fitLabels(d, protect)) if ((toks.includes(l) || squashed.includes(l)) && !compareWord) return { ok: false, reason: 'other brand', detail: 'names a competitor: ' + l + ' (' + fitHost(d) + ')' };
  for (const d of (ctx.serp_domains || [])) for (const l of fitLabels(d, protect)) if (toks.includes(l) && leads(l) && !rescue) return { ok: false, reason: 'other brand', detail: 'names another company on the results page: ' + l + ' (' + fitHost(d) + ')' };
  // E-GATE (2026-10-21, pre-launch run RV-7): a learned name counts only through its DISTINCTIVE words. "Microsoft UAE" (seo_cache ai_brands:)
  // lost "microsoft" as a generic word and kept "uae", so every "... uae" keyword without a partner word ("ai for finance operations uae", "erp
  // software uae") was refused as "a brand of Microsoft UAE" in research, ladders, AI Growth and the pulse. Place, generic, category and common
  // words and numbers are never a brand's own part; a name with nothing else left is ignored here, so a stored bad name is harmless on read.
  for (const [name, d] of Object.entries(ctx.brands || {})) {
    const nt = fitTokens(name).filter(t => !FIT_GENERIC.has(t) && !FIT_GEO.has(t) && !FIT_WIDE.has(t) && !FIT_CATEGORY.has(t) && !FIT_COMMON.has(t) && !FIT_BUYER.has(t)
      && !/^\d+$/.test(t) && !protect.includes(t));
    if (!nt.length || !nt.some(t => t.length >= 3) || rescue) continue;
    const phrase = nt.join(' ');
    if ((' ' + toks.join(' ') + ' ').includes(' ' + phrase + ' ') || fitLabels(d, protect).some(l => toks.includes(l))) return { ok: false, reason: 'other brand', detail: 'a brand AI names for another company: ' + name + ' (' + fitHost(d) + ')' };
  }
  if (serp.length >= FIT_CFG.serp_hold) {
    const count = {}; for (const h of serp) count[h] = (count[h] || 0) + 1;
    for (const [h, n] of Object.entries(count)) if (n >= FIT_CFG.serp_hold && fitLabels(h, protect).some(l => toks.includes(l))) return { ok: false, reason: 'other brand', detail: h + ' holds ' + n + ' of the top ' + serp.length + ' results: a brand query' };
  }
  // 5c. KW-GATE (review 3, 4, 14; moved here from the full report so every path decides the same): a company's own name in front of a colon
  //     ("ingoude: erp solutions dubai") or of a "number 1" claim ("ibt no 1 bpo company in middle east"). The name must be a word that is no
  //     category, place or topic word: "dynamics 365: business central pricing" and "no 1 erp company in uae" are searches for what the client sells.
  const nameWords = (s) => fitTokens(s).filter(t => !FIT_GENERIC.has(t) && !FIT_GEO.has(t) && !FIT_WIDE.has(t) && !FIT_BUYER.has(t) && !/^[\d.]+$/.test(t)
    && !decl.toks.has(t) && !protect.includes(t) && !(topicT && topicT.has(fitStem(t))));
  // only a short name (one or two words) of a keyword, never a question ("Odoo or Business Central: which ERP ...?" is a comparison)
  const colon = String(keyword || '').includes('?') ? null : kw.match(/^([\p{L}\p{N}&.' -]{2,24}):\s+\S/u);
  if (colon && fitTokens(colon[1]).length <= 2 && !compareWord && !/\bor\b/.test(colon[1]) && nameWords(colon[1]).length) return res({ ok: false, reason: 'other brand', detail: 'starts with a company\'s own name (' + nameWords(colon[1]).join(' ') + '), not a topic' });
  const claim = kw.match(/^(.*?)(?:^|\s)(no\.? ?1|number (?:one|1)|#1)(?=\s|$)/);
  if (claim && nameWords(claim[1]).length) return res({ ok: false, reason: 'other brand', detail: 'a company\'s own "number 1" claim (' + nameWords(claim[1]).join(' ') + '), not a topic' });
  // 5d. a list of companies in ANOTHER industry ("top facilities management companies uae"), judged even when few topic words are on file;
  //     category words are neutral ("best erp companies in dubai" is judged by the topic rule below)
  const list = kw.match(/^(?:top|best|leading|biggest|largest)\s+(?:\d+\s+)?(.+?)\s+(?:companies|firms|providers|agencies|suppliers|contractors)\b/);
  if (list && topicT && topicT.size) {
    const T2 = new Set([...topicT, ...decl.words]);
    const w = fitTokens(list[1]).filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !decl.anchors.has(t) && !/^[\d.]+$/.test(t));
    const hit = (t) => { const st = fitStem(t); return T2.has(st) || [...T2].some(x => x.length >= 5 && st.length >= 5 && (st.indexOf(x) === 0 || x.indexOf(st) === 0)); };
    if (w.length && !w.some(hit)) return res({ ok: false, reason: 'off topic', detail: 'a list of companies in another industry (' + w.join(' ') + '), nothing this website sells' });
  }
  // 6. relevance to the website's services: the caller's own hook (G19) first, else the topic bar when the caller gave topics (R13)
  if (typeof ctx.relevance === 'function') { const r = ctx.relevance(kw); if (r && r.ok === false) return res({ ok: false, reason: r.reason || 'off topic', detail: r.detail || '' }); }
  else if (topicsOn) {
    const t = fitTopic(AR.read ? keyword : kw, ctx.topics, { ...ctx, _decl: decl });
    if (!t.ok) {
      // KW-GATE: off topic only BECAUSE every word of its own is another vendor's product ("netsuite pricing", "meta ai", "cleartax vs zoho"):
      // the client reads the real reason, another company's brand
      const ownW = toks.filter(x => x.length > 2 && !FIT_GEO.has(x) && !FIT_GENERIC.has(x) && !FIT_BUYER.has(x) && !/^[\d.]+$/.test(x));
      const vs = ownW.length && t.reason === 'off topic' ? ownW.map(x => fitVendor([x], decl, ownLabels)) : [];
      if (vs.length && vs.every(Boolean)) return res({ ok: false, reason: 'other brand', detail: 'names ' + [...new Set(vs.map(v => v.name))].join(' and ') + ', another company\'s product or firm, which is not among what you sell' });
      return res({ ok: false, reason: t.reason, detail: t.detail });
    }
  }
  // 7. KW-GATE (2026-10-21): a product or a firm of ANOTHER vendor the client did not declare ("netsuite pricing" and "sap implementation dubai"
  //     for a Dynamics 365 partner, "storecove pricing" for peppol.org, "tech consultant deloitte"). A comparison is a topic of its own and stays
  //     ("dynamics 365 vs sap business one"); the client's own products never count (its services, business line, chosen keywords, domain).
  //     No evidence, no refusal: only with the client's services, or 12+ topic words, on file. It runs after the topic rule, so a keyword that is off topic anyway keeps that reason (the app's port of this gate, app/shared/src/fit-gate.ts, and the shared cadence fixture agree on it).
  if (!compareWord && ((topicT && topicT.size >= 12) || (Array.isArray(ctx.services) && ctx.services.filter(Boolean).length))) { const v = fitVendor(toks, decl, ownLabels.length ? ownLabels : fitLabels(ctx.own_domain, [])); if (v) return res({ ok: false, reason: 'other brand', detail: 'names ' + v.name + ', another company\'s product or firm, which is not among what you sell' }); }
  return { ok: true };
}
// one line for reports and prompts: "facts (facts.ae), cleartax (cleartax.com), Zoho Books (zoho.com)"
const fitBrandList = (ctx, protect) => { const out = []; const seen = new Set(); const add = (s) => { if (s && !seen.has(s)) { seen.add(s); out.push(s); } };
  for (const d of (ctx.competitors || [])) for (const l of fitLabels(d, protect)) add(l + ' (' + fitHost(d) + ')');
  for (const d of (ctx.serp_domains || [])) for (const l of fitLabels(d, protect)) add(l + ' (' + fitHost(d) + ')');
  for (const [n, d] of Object.entries(ctx.brands || {})) add(n + ' (' + fitHost(d) + ')');
  return out.slice(0, 40).join(', '); };
// ---- R16 (2026-10-13, system review FIX_PLAN §3.11): the same gate, run over a row somebody stored BEFORE the gate existed ----
// The gate stops a new keyword, but nothing ever revisited the rows already in `seo_ladders`: rung 2 of lad_mv40b6s9h5a8 still held
// "facts erp" (facts.ae, a competing UAE ERP vendor) as a planned page, so the Rank Tracker's report of 2026-10-12 listed it and the
// Content Cadence would have written it. `fitStored` is `fitGate` plus the one rule a stored row needs: a rung whose page is already
// written or published is never dropped — that page is live work, it keeps being tracked, and it is flagged instead of hidden.
// Returns { ok, live, flagged, reason, detail, note }: ok false = leave it out of what is written and reported; `note` is the sentence
// a report or the repair script prints, so the reason always travels with the decision.
const fitStoredLive = (row) => { const r = row || {}; const st = String(r.status || '').toLowerCase();
  return st === 'writing' || st === 'written' || st === 'not_ready' || st === 'published' || r.page_exists === true || r.page_exists === 'true' || !!String(r.published_url || '').trim(); };
const fitStored = (row, ctx) => {
  const r = row || {}; const kw = String(r.keyword || '').trim();
  const live = fitStoredLive(r) || (ctx || {}).written === true;
  if (!kw) return { ok: false, live, flagged: false, reason: 'empty', detail: 'the row has no keyword', note: 'a stored row with no keyword' };
  const g = fitGate(kw, ctx || {});
  if (g.ok) return { ok: true, live, flagged: false, reason: '', detail: '', note: '' };
  const why = '"' + kw + '" is not a search this website should target: ' + g.detail + ' (' + g.reason + ')';
  // F-KW (2026-10-20, finding 10): plain sentences, and no claim about WHEN the row was planned: a row written after the gate existed (its
  // results page changed, a competitor was declared later) is set aside by the same rule, and "planned before this rule existed" was false for it
  if (live) return { ok: true, live: true, flagged: true, reason: g.reason, detail: g.detail,
    note: why + '. Its page is already written, so it stays tracked; decide whether to keep it.' };
  return { ok: false, live: false, flagged: true, reason: g.reason, detail: g.detail,
    note: why + '. It is set aside, so no page is written for it.' };
};
// ---- B-G1 / B-G2 / B-G3 (2026-10-15, FIX_PLAN §3.16; INVARIANTS rule 2): the READ path, written once ----
// R16 put `fitStored` on two read paths — the Rank Tracker and the Content Cadence — and wrote the loop around it twice. Three more
// readers of the same stored rungs were written afterwards without it, and every one of them ACTS on what it reads: *AI Plan* (the AI
// Visibility Tracker and the AI Pulse) turns a stored rung into a question asked of ChatGPT and then scores the site against the answer;
// *Growth Plan* turns it into a "question to win" and then into a page the Content Cadence writes; *Site Plan* buys it a live rank check
// every week and prints it in the weekly report. Three copies of one loop are three chances to drift, and the drift IS this defect — so
// the loop lives here, once, and every reader calls it. FITR.rungs() never throws a refusal away: `set_aside` carries the row, the reason
// and the sentence to print, because a list that is shorter because a gate ran has to say so (INVARIANTS rule 1).
const FITR = {
  // The context a stored row is judged in. Deliberately the shape R16's two callers build by hand: the site's own domain, the
  // competitors it declared, the brand names AI uses for other companies, and — PROTECTED, so the ladder's own subject can never look
  // like somebody's brand — the ladder head terms, the site's services and its own tracked keywords. Topics are optional: with none on
  // file the topic bar judges nothing (fitTopic's own "no evidence, no refusal" rule).
  ctx(o) {
    o = o || {};
    const own = fitHost(o.own_domain || o.domain || '');
    const protect = [...new Set([...(o.heads || []), ...(o.services || []), ...(o.keywords || []), ...(o.protect || [])]
      .map(x => String(x || '').trim()).filter(Boolean))];
    return { own_domain: own, brands: o.brands || {}, intent: o.intent || '',
      competitors: [...new Set((o.competitors || []).map(fitHost).filter(d => d && d !== own))],
      serp_domains: (o.serp_domains || []).map(fitHost).filter(Boolean), protect,
      topics: o.topics && (Array.isArray(o.topics) ? o.topics.length : String(o.topics).trim()) ? o.topics : null,
      topic_label: o.topic_label || 'what this website sells' };
  },
  // Every stored row, gated once. Returns { keep, set_aside, dropped, flagged, refused_keywords }:
  //   keep      — what the caller may act on (a row whose page is already written stays: that page is live work);
  //   set_aside — one record per refusal, with `reason`, `detail`, `note` (the sentence to print), `written` and `dropped`.
  // opts: { keyword: row -> the keyword (default row.keyword), live: row -> true when the row must be kept and only flagged,
  //         serpFor: (keyword, row) -> [domains in rank order] for the results-page rules, where: a label naming this read path }.
  rungs(rows, ctx, opts) {
    const o = opts || {}; const C = ctx || {};
    const kwOf = typeof o.keyword === 'function' ? o.keyword : ((r) => (r || {}).keyword);
    const liveOf = typeof o.live === 'function' ? o.live : null;
    const serpFor = typeof o.serpFor === 'function' ? o.serpFor : null;
    const keep = []; const set_aside = [];
    for (const r0 of (rows || [])) {
      const r = (r0 && typeof r0 === 'object') ? r0 : {};
      const kw = String(kwOf(r0) || '').trim();
      if (!kw) { keep.push(r0); continue; }   // a row with no keyword is not this gate's business (the caller's own emptiness rules apply)
      const serp = serpFor ? (serpFor(kw, r0) || []).map(fitHost).filter(Boolean) : [];
      let c = C;
      if (serp.length) c = { ...c, serp, serp_domains: [...new Set([...(C.serp_domains || []), ...serp])] };
      if (liveOf && liveOf(r0)) c = { ...c, written: true };
      const g = fitStored({ ...r, keyword: kw }, c);
      if (g.ok) keep.push(r0);
      if (!g.flagged) continue;
      set_aside.push({ keyword: kw, reason: g.reason, detail: g.detail, note: g.note, written: !!g.live, dropped: !g.ok,
        where: String(o.where || ''), ladder_id: r.ladder_id || '', head_keyword: r.head_keyword || '', rung: Number(r.rung) || 0,
        page_no: Number(r.page_no) || 0, status: r.status || '', target_url: r.target_url || '', prompt_id: r.prompt_id || '' });
    }
    return { keep, set_aside, dropped: set_aside.filter(x => x.dropped), flagged: set_aside.filter(x => !x.dropped),
      refused_keywords: set_aside.filter(x => x.dropped).map(x => x.keyword) };
  },
  // The sentence a human reads. INVARIANTS rule 1: a list that is shorter because a gate ran says so, with the reason, every time.
  // `what` finishes "so they are not …" ("asked of the AI engines", "tracked", "written as a page").
  line(set_aside, what) {
    const a = (set_aside || []).filter(x => x && x.dropped);
    if (!a.length) return '';
    return a.length + ' stored keyword' + (a.length === 1 ? ' was' : 's were') + ' set aside, so ' + (a.length === 1 ? 'it is' : 'they are')
      + ' not ' + String(what || 'used') + ': ' + a.slice(0, 6).map(x => '"' + x.keyword + '" (' + (x.detail || x.reason) + ')').join('; ')
      + (a.length > 6 ? ' (and ' + (a.length - 6) + ' more)' : '')
      + '. A page that is already written is kept and only flagged.';
  }
};
// ---- LADDER PACKAGE (2026-11-09, docs/keyword-intel-2026-11-08/fixes/LADDER.md): the five ladder rules, ONE copy ----
// Production (2026-10-22 .. 11-08, R3_PROD_OUTPUTS.md F1 F6 F7 F9): three rungs of techand.ai's ERP ladder, the main page included, were written onto
// ONE blog address (/insights/is-microsoft-dynamics-365-an-erp-system); the CRM ladder's main page pointed at "/dynamics-365-crm-uae-2", a copy
// of the live CRM page; a rung the verdict called AVOID was written and published because ladder page runs carry force_content; a rung sat
// in "writing" for days after its run died; devaicon.com's "ai automation solutions gcc" was measured in Pakistan. The rules:
//   1. one search, one address: two rungs never share a target, a rung whose address already answers its search improves that page, and the
//      main page is never a blog / insights address or a "-2" / "-copy" variant of a live page (addresses compared without scheme / www);
//   2. the rungs step towards the main keyword (stage: problem, solution, compare, hire); a plan with no compare / hire rung before the main
//      page is re-planned from its own pool, and a pure definition ("what is a crm company") is a rung only when its results page is
//      informational (guides) and it links to the main page;
//   3. the market is the website's market, or the market the keyword names ("gcc", "uae", "dubai" -> AE); never another country;
//   4. an AVOID verdict, or a score clearly under the line (40), stops the rung: no page is written until the client says "Write it anyway";
//   5. a rung "writing" for longer than three times its expected time (at least 60 minutes) with nothing of its run still alive is closed as
//      failed with its reason, so the next rung can go.
// Inlined into Ladder Plan, Ladder Duplicate (Words), Parse Verdict's ladder stop (Ladder Row Written), Cadence Plan, Publish Candidates and
// Publish Check (through _publish_rows.js); the app runs the same source (app/shared/src/ladder-rules.generated.js, ladder_rules_app.py) for
// its warnings, its rung reasons and its stuck-rung watcher. Pure: no clock (pass `now`), no table, no network. Needs fitPlaces
// (_fit_gate.js) only for the market rule; everything else stands alone.
const LRU = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const CFG = {
    stuck_min_minutes: 60, stuck_eta_factor: 3, page_eta_minutes: 20,   // page runs take 15-19 minutes on production (2026-11-08)
    clear_score: 40,                                                    // Parse Verdict's "clearly low" line (HOLD CFG.clear)
    rank_keep_position: 30, rank_keep_impressions: 10,                  // review H5: a page that ranks for the main keyword keeps it
    blog_dirs: ['blog', 'blogs', 'insights', 'insight', 'articles', 'article', 'news', 'resources', 'resource', 'posts', 'post', 'learn', 'guides', 'guide', 'knowledge', 'academy', 'stories', 'magazine'],
    // the measurable markets (Normalize Input COUNTRIES): ISO-2 -> the country name the engine and the app use
    countries: { US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia', NZ: 'New Zealand', IE: 'Ireland', PK: 'Pakistan', IN: 'India',
      AE: 'United Arab Emirates', SA: 'Saudi Arabia', SG: 'Singapore', ZA: 'South Africa', DE: 'Germany', FR: 'France', ES: 'Spain', IT: 'Italy',
      NL: 'Netherlands', BR: 'Brazil', MX: 'Mexico' },
  };
  const STAGES = ['problem', 'solution', 'compare', 'hire', 'info'];
  const COMMERCIAL = ['compare', 'hire'];

  // ---- addresses (rule 1) ----
  /** the comparable form of an address: no scheme, no www., no query / fragment, no trailing slash, lower case ('' for nothing) */
  const urlKey = (u) => low(u).replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const pathOf = (u) => { const k = urlKey(u); const i = k.indexOf('/'); return i < 0 ? '' : k.slice(i); };
  const segs = (u) => pathOf(u).split('/').filter(Boolean);
  // a language prefix (/en/, /ar-ae/) is not the first folder that says what the page is
  const LOCALE = /^[a-z]{2}(?:-[a-z]{2})?$/;
  /** a blog / insights / news ... address: its first folder (after a language prefix) is one of CFG.blog_dirs */
  const isBlog = (u) => { let s = segs(u); if (s.length > 2 && LOCALE.test(s[0])) s = s.slice(1); return s.length > 1 && CFG.blog_dirs.includes(s[0]); };
  // review L1 (2026-11-10): only suffixes that mean "another copy of the same page"; -new, -v9, a bare word like /windows-11 are not copies
  const COPY_RE = /^(.+?)-(copy(?:-\d+)?|\d|old|draft|backup|bak)$/;
  // a page title's own words: the brand after "|" / " - " dropped, joining words out, plurals folded (re-review N3: production's "-2" copy of
  // "Dynamics 365 CRM in Dubai & UAE: Sales and Service | Tech&" is titled "Dynamics 365 CRM Services UAE | Tech")
  const titleWords = (t) => { const x = low(t).split(/\s[|\u2013\u2014]\s|\s-\s/)[0] || ''; return wordsKey(x).split(' ').filter(Boolean); };
  const sameTitle = (a, b) => { const A = titleWords(a), Bw = new Set(titleWords(b)); if (!A.length || !Bw.size) return true;
    const short = A.length <= Bw.size ? A : [...Bw]; const long = A.length <= Bw.size ? Bw : new Set(A); return short.filter(w => long.has(w)).length >= Math.ceil(0.6 * short.length); };
  /** a "-2" / "-copy" / "-old" variant of another address of the site: -> the original's address, or ''. `known`: the site's pages, as
   *  addresses or { url, title }. A one-digit suffix counts only when the address without it is a page the site has AND, when both titles
   *  are known, they are the same page title (so /step-2 beside a different /step is not a copy); "-copy" always counts. */
  const copyOf = (u, known) => {
    const s = segs(u); if (!s.length) return '';
    const m = s[s.length - 1].match(COPY_RE); if (!m) return '';
    const base = urlKey(u).replace(/[^/]+$/, m[1]);
    const list = (Array.isArray(known) ? known : []).map(x => x && typeof x === 'object' ? { k: urlKey(x.url), url: S(x.url), title: S(x.title) } : { k: urlKey(x), url: S(x), title: '' }).filter(x => x.k);
    const orig = list.find(x => x.k === base), self = list.find(x => x.k === urlKey(u));
    // a one-digit suffix is a copy unless both titles are known and share under 60% of the shorter title's words (a different page)
    if (orig) { if (/^\d$/.test(m[2]) && orig.title && self && self.title && !sameTitle(orig.title, self.title)) return ''; return orig.url || base; }
    return /^copy/.test(m[2]) ? base : '';
  };
  // the same search in other words: every word kept, joining words dropped, a plural folded (the H2 target_guard rule of Ladder_Plan.js)
  const JOIN = new Set(['in', 'the', 'a', 'an', 'of', 'for', 'to', 'on', 'at', 'and', 'with', 'by', 'from']);
  const wordsKey = (kw) => [...new Set(low(kw).split(/[^a-z0-9؀-ۿ]+/).filter(t => t && !JOIN.has(t)).map(t => t.length > 3 ? t.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : t))].sort().join(' ');
  // CR23 (D2, 2026-11-23, techand.ai: "crm service provider" and "crm service provider in uae" were two searches, so two guides and the service
  // page they were meant to improve went live for one search): with a `market` (ISO-2 or country name), the words naming that market's OWN
  // country ("uae", "the emirates", "united arab emirates" for AE; never a bare "emirates") are dropped from both sides first. A city stays a word ("crm dubai" is not "crm")
  // and another country is another search ("crm service provider saudi arabia"). No market: every word kept, as before.
  const exactSame = (a, b, market) => { const x = low(a), y = low(b); if (!x || !y) return false; if (x === y) return true;
    if (S(market)) { const ka = marketKey(x, market); return !!ka && ka === marketKey(y, market); }
    const wa = wordsKey(x); return !!wa && wa === wordsKey(y); };
  // ---- CR26 U1 (client report 2026-11-26, devaicon.com I1; PLAN O2): ONE same-search decision, the three old rules are its parts ----
  // Three rules disagreed on "ai app development" vs "ai app development companies" (devaicon ladder lad_mw28vc20jc4w rungs 52 / 53): the words
  // rule of other ladders (LDUP.sameWords, 75% of the folded words: same), the exact rule (LRU.sameSearch: different) and the stored results
  // pages (SP.serpSame: unknown, the readings were Google's redirect links). The plan kept two rungs, the client got two pages for one search.
  // searchSame() is the one call; the old names are wrappers that keep their own answers exactly:
  //   exact   the same words (joining words out, plurals folded), with a market the words naming its own country ignored (LRU.sameSearch);
  //   results both searches read with 3+ results and 3 or more of their top 7 shared (SP.serpSame, the ladder's 40% cluster rule);
  //   words   (o.near only: a near form inside ONE plan, PLAN O2) 75% of the folded words shared (LDUP.sameWords) UNLESS both results pages
  //           were read with 5 or more real results each and share fewer than 2 of their top 7 (then Google answers them with other pages),
  //           or the words that differ name another kind of page (CFG.near_kind_words: calculator, template, jobs, course ...) or a number.
  // o: { market, near, exact (false: skip the words-equal test), serps ({ wordsKey: [top url keys] }, SP.serpIndex), urls_of ({ keyword:
  //      [urls] }, today's readings of Ladder Clusters), top (7) } -> { same, by: 'exact' | 'results' | 'words' | '', shared, of, known: [a, b], differ }
  // CR26 fix round (REVIEW_ENGINE M1, owner decision): near words alone join only when no stored results pages contradict them: two readings of
  // 5+ real results each that do not share 3 of their top 7 (the `results` rule's own bar) keep the searches apart (2 shared was "same by words")
  CFG.near_words = 0.75; CFG.serp_same_shared = 3; CFG.serp_split_shared = 3; CFG.serp_known_min = 5;
  CFG.word_families = [[/^consult/, 'consult'], [/^compan/, 'company'], [/^agenc/, 'agency'], [/^servic/, 'service'], [/^provid/, 'provider'], [/^firm/, 'firm'],
    [/^solution/, 'solution'], [/^develop/, 'develop'], [/^automat/, 'automat'], [/^implement/, 'implement'], [/^integrat/, 'integrat'], [/^special/, 'special']];
  // the words of _reach.js overlapTokens (one-letter and stop words out, a light stem), then the word families folded (LDUP.fam): the same tokens
  const NEAR_STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'near', 'me', 'vs', 'is', 'are', 'what', 'how', 'best', 'top', 'your', 'my']);
  const nearTokens = (s) => { const out = []; for (const t of String(s || '').toLowerCase().split(/[^a-z0-9]+/)) { if (t.length <= 1 || NEAR_STOP.has(t)) continue;
    const w = t.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/[^a-z0-9]/g, ''); if (w && !out.includes(w)) out.push(w); } return out; };
  const famOf = (s) => [...new Set(nearTokens(s).map(t => { for (const [re, f] of CFG.word_families) if (re.test(t)) return f; return t; }))];
  const jaccard = (a, b) => { if (!a.length || !b.length) return 0; const sb = new Set(b); const c = a.filter(t => sb.has(t)).length; return c / (a.length + b.length - c); };
  /** LDUP.sameWords, the same answer: the same keyword, or 75% of the folded words shared */
  const wordsNear = (a, b) => { const ka = low(a), kb = low(b); if (!ka || !kb) return false; return ka === kb || jaccard(famOf(ka), famOf(kb)) >= CFG.near_words; };
  /** the top results two readings share: lists of address keys (or urls) -> { shared, of, known: [na, nb] } (Google's own links never count) */
  const serpShared = (A, B, top) => { const n = Math.min(7, Number(top) || 7);
    const clean = (l) => [...new Set((Array.isArray(l) ? l : []).map(u => urlKey(u)).filter(k => k && !/(^|\.)google\./.test(k.split('/')[0])))].slice(0, n);
    const a = clean(A), b = clean(B); const sb = new Set(b); return { shared: a.filter(k => sb.has(k)).length, of: n, known: [a.length, b.length] }; };
  // a near form whose extra words name ANOTHER KIND of page (a calculator, a template, jobs, a course ...) is another search: the words rule
  // joins "ai app development" with "ai app development companies", never "uae e invoicing penalties" with "e invoicing penalty calculator uae"
  CFG.near_kind_words = ['calculator', 'calculators', 'template', 'templates', 'checklist', 'checklists', 'generator', 'tool', 'tools', 'example', 'examples',
    'sample', 'samples', 'pdf', 'download', 'free', 'course', 'courses', 'training', 'certification', 'certificate', 'jobs', 'job', 'salary', 'salaries', 'career',
    'careers', 'vs', 'versus', 'alternative', 'alternatives', 'login', 'definition', 'meaning', 'news',
    // CR26 fix round (M1): words that change the intent ("erp software price uae" is not "erp software uae")
    'price', 'prices', 'pricing', 'cost', 'costs', 'fee', 'fees', 'quote', 'quotes', 'rate', 'rates', 'cheap', 'cheapest'];
  // a phrase that changes the intent ("near me": both words are stop words of the near rule)
  CFG.near_kind_phrases = [/\bnear me\b/];
  const kindApart = (a, b) => { const A = new Set(low(a).split(/[^a-z0-9]+/).filter(Boolean)), B = new Set(low(b).split(/[^a-z0-9]+/).filter(Boolean));
    const extra = [...A].filter(w => !B.has(w)).concat([...B].filter(w => !A.has(w)));
    // a number that differs is another search too ("e invoicing phase 1 uae" / "phase 2 e invoicing in uae"): the words rule drops one-letter tokens
    if (CFG.near_kind_phrases.some(re => re.test(low(a)) !== re.test(low(b)))) return true;
    return extra.some(w => CFG.near_kind_words.includes(w) || /\d/.test(w)); };
  const listOf = (kw, x) => { const s = (x.serps || {})[wordsKey(kw)]; if (Array.isArray(s)) return s; const u = (x.urls_of || {})[low(kw)]; return Array.isArray(u) ? u : null; };
  const searchSame = (a, b, o) => {
    const x = o || {}; const none = { same: false, by: '', shared: null, of: null, known: null, differ: false };
    if (!low(a) || !low(b)) return none;
    if (x.exact !== false && exactSame(a, b, x.market)) return { ...none, same: true, by: 'exact' };
    const A = listOf(a, x), B = listOf(b, x); const sh = A && B ? serpShared(A, B, x.top) : null;
    if (sh && sh.known[0] >= 3 && sh.known[1] >= 3 && sh.shared >= CFG.serp_same_shared) return { ...none, same: true, by: 'results', shared: sh.shared, of: sh.of, known: sh.known };
    if (x.near && wordsNear(a, b) && !kindApart(a, b)) {
      const differ = !!sh && sh.known[0] >= CFG.serp_known_min && sh.known[1] >= CFG.serp_known_min && sh.shared < CFG.serp_split_shared;
      return differ ? { ...none, differ: true, shared: sh.shared, of: sh.of, known: sh.known } : { ...none, same: true, by: 'words', shared: sh ? sh.shared : null, of: sh ? sh.of : null, known: sh ? sh.known : null };
    }
    return sh ? { ...none, shared: sh.shared, of: sh.of, known: sh.known } : none; };
  /** the exact rule (CR23 D2, market-aware): a wrapper of searchSame, the same answer as before */
  const sameSearch = (a, b, market) => searchSame(a, b, { market }).by === 'exact';
  /** why two keywords are one page, in plain words (the plan's notes) */
  const sameText = (m, a, b) => !m || !m.same ? '' : m.by === 'exact' ? '"' + a + '" is the same search as "' + b + '"'
    : m.by === 'results' ? 'Google shows ' + m.shared + ' of the same top ' + m.of + ' pages for "' + a + '" and "' + b + '"'
    : '"' + a + '" and "' + b + '" are the same search in other words' + (!m.known || Math.min(m.known[0], m.known[1]) < CFG.serp_known_min ? ' (their results pages could not tell them apart)' : '');
  /** who already holds an address: owners [{ url, keyword, supporting?: [..], ladder_id?, by? }] -> the owner of `url` whose search is NOT
   *  `keyword` (nor one of its supporting keywords), or null. The same search may always improve its own page. */
  const ownerOf = (url, keyword, owners, mine, market) => {   // CR23 (D2): `market` makes the same search market-aware
    const k = urlKey(url); if (!k) return null;
    const kws = [keyword, ...(Array.isArray(mine) ? mine : [])].map(low).filter(Boolean);
    for (const o of (Array.isArray(owners) ? owners : [])) {
      if (!o || urlKey(o.url) !== k || !S(o.keyword)) continue;
      const theirs = [o.keyword, ...(Array.isArray(o.supporting) ? o.supporting : String(o.supporting || '').split(','))].map(low).filter(Boolean);
      if (kws.some(a => theirs.some(b => sameSearch(a, b, market)))) continue;   // the same search: its own page (another owner may still hold it)
      return o;
    }
    return null;
  };
  /** the address a new page gets on the site: home + folder + slug(keyword), with the site's trailing-slash form. `folder` (client report
   *  2026-11-17 F4): the site's folder for this kind of page (folderFor(...).folder, e.g. '/services/'); none or '/' = the root, as before */
  const plannedUrl = (home, keyword, slash, folder) => { const h = S(home).replace(/\/+$/, ''); const sl = low(keyword).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const f = S(folder && typeof folder === 'object' ? folder.folder : folder).replace(/^\/*/, '/').replace(/\/+$/, '');
    return h && sl ? h + (f && f !== '/' ? f : '') + '/' + sl + (slash ? '/' : '') : ''; };

  // ---- client report 2026-11-17 (F4, devaicon.com): the address of a new page follows the site ----
  // Every address our ladders planned for devaicon.com was at the root (/ai-app-development) while its service pages live under /services/ and
  // its articles under /insights/: the client published five of six elsewhere and moved its own pages into /services/ with 301s. A new page
  // now goes where the site puts that kind of page. Two kinds: `service` (service, product, landing, local, category and pillar pages, the
  // main page of a ladder) and `article` (guides, blog posts, comparisons, case studies, FAQ and AI answer pages). Evidence, newest habit first:
  //   1. where the client published the pages WE wrote of that kind (the content log's live address, after a permanent redirect the client
  //      made) and where it moved its own pages (its 301s, the target's folder): the client's own choice;
  //   2. else the live inventory (sitemap / seo_pages, pages answering): articles = the blog folder holding most of them, services = the
  //      folder (or the root) holding most pages that are neither articles nor company pages (about, contact, careers, legal ...).
  // A folder is used only with at least 3 pages behind it and 60% of them; else the root, as before (no change for a site we cannot read).
  // A service page is never planned in a blog folder (rule 1). Pure: callers pass what they have read.
  CFG.folder_min = 3; CFG.folder_share = 0.6;
  CFG.company_segs = ['about', 'about-us', 'company', 'contact', 'contact-us', 'careers', 'career', 'jobs', 'team', 'people', 'privacy', 'privacy-policy', 'cookies',
    'cookie-policy', 'terms', 'terms-of-service', 'terms-and-conditions', 'legal', 'policies', 'imprint', 'impressum', 'disclaimer', 'accessibility', 'sitemap',
    'login', 'signin', 'sign-in', 'register', 'signup', 'account', 'cart', 'checkout', 'search', 'thank-you', 'thanks', 'security', 'author', 'authors', 'tag', 'tags', 'category'];
  // CR17 review R5 (M2): only a folder whose name says it holds what the business sells is a folder of SERVICE pages. Every other folder
  // (case studies, portfolio, work, projects, clients, industries, docs, help, locations, events, press, careers ...) is neither kind, so it
  // never decides where a new service page goes (9 /case-studies/ pages beside 3 /services/ pages planned "/case-studies/ai-app-development").
  // The root still counts for service pages (techand.ai keeps them there). Evidence of 17 Nov 2026: devaicon.com /services/ (its service
  // pages), /capabilities/ (its service groups), /industries/ (industry pages, not services); techand.ai /whatwedo/ and /capabilities/.
  CFG.service_dirs = ['services', 'service', 'our-services', 'solutions', 'solution', 'products', 'product', 'capabilities', 'capability', 'offerings', 'offering',
    'what-we-do', 'whatwedo', 'expertise', 'practice-areas'];
  const ARTICLE_TYPE = /guide|blog|post|article|compar|case stud|faq|answer|news|how.?to|review/;
  /** the kind of a page type: 'article' (guides, posts, comparisons, case studies, FAQ, AI answers) or 'service' (everything else) */
  const classOf = (pageType) => (ARTICLE_TYPE.test(low(pageType)) ? 'article' : 'service');
  /** the folder of an address: '/services/' for /services/x, '/' for /x ('' for no address or the home page) */
  const folderOf = (u) => { const s = segs(u); if (!s.length) return ''; return '/' + s.slice(0, -1).map(x => x + '/').join(''); };
  const blogFolder = (f) => { let s = S(f).split('/').filter(Boolean); if (s.length > 1 && LOCALE.test(s[0])) s = s.slice(1); return s.length > 0 && CFG.blog_dirs.includes(s[0]); };
  const companyPage = (u) => { const s = segs(u); if (!s.length) return true; let a = s; if (a.length > 1 && LOCALE.test(a[0])) a = a.slice(1);
    return CFG.company_segs.includes(a[0]) || /^(?:about|contact)-/.test(a[0]); };
  const gone = (st) => Number(st) >= 300;   // 0 / empty = never read (a sitemap page): it counts as live
  /** the kind of page a folder holds: 'article' (a blog folder), 'service' (the root, or a folder of CFG.service_dirs), '' (neither: case
   *  studies, industries, docs ... never decide where a new page goes). A language prefix is skipped. */
  // a language root (/en/x beside /ar/x) is the root of that language: service pages there count as at the root (a two-letter folder that is
  // not a common language, such as /ai/ or /hr/, is a folder like any other)
  const LANG_ROOT = /^(?:en|ar|fr|de|es|it|nl|pt|ur|hi|zh|ja|ko|ru|tr)(?:-[a-z]{2})?$/;
  const folderKind = (f) => { let s = S(f).split('/').filter(Boolean); if (!s.length || (s.length === 1 && LANG_ROOT.test(s[0]))) return 'service'; if (s.length > 1 && LOCALE.test(s[0])) s = s.slice(1);
    return CFG.blog_dirs.includes(s[0]) ? 'article' : CFG.service_dirs.includes(s[0]) ? 'service' : ''; };
  // review R5 (L5): a dated or category blog path (/blog/2024/05/x, /blog/news/x) votes for the blog folder itself, so the site's habit is
  // not split by month or category; a language prefix stays (/en/blog/)
  const voteFolder = (f) => { const s = S(f).split('/').filter(Boolean); if (!blogFolder(f)) return f; const n = s.length > 1 && LOCALE.test(s[0]) ? 2 : 1; return '/' + s.slice(0, n).join('/') + '/'; };
  /** pageType: the new page's type; ev: { published: [{ url, page_type }] (our pages the client published: content log / published ladder rows),
   *  moves: [{ from, to }] (the client's permanent redirects), pages: [{ url, http_status? } | url] (the live inventory) }
   *  -> { folder ('/' = the root), kind ('service' | 'article'), basis ('published' | 'inventory' | 'default'), votes, of, why ('' at the root) } */
  const folderFor = (pageType, ev) => {
    const x = ev || {}; const kind = classOf(pageType);
    const pages = (Array.isArray(x.pages) ? x.pages : []).map(p => p && typeof p === 'object' ? { url: S(p.url), st: p.http_status } : { url: S(p), st: null }).filter(p => p.url);
    const bad = new Set(pages.filter(p => gone(p.st)).map(p => urlKey(p.url)));
    const moveTo = new Map();
    // review R5 (L4): only the site's own permanent moves (301 / 308 on the same host; a move with no status given is taken as read): a
    // redirect to another website or a temporary one says nothing about where this site keeps its pages
    const hostK = (k) => k.split('/')[0];
    for (const m of (Array.isArray(x.moves) ? x.moves : [])) { const a = urlKey(m && m.from), b = urlKey(m && m.to); const st = m && m.status != null && S(m.status) !== '' ? Number(m.status) : 0;
      if (a && b && hostK(a) === hostK(b) && pathOf(a) !== pathOf(b) && pathOf(b) && (!st || st === 301 || st === 308)) moveTo.set(a, S(m.to)); }
    const fits = (f) => kind === 'article' || !blogFolder(f);
    const pick = (votes, basis) => {   // votes: Map(url key -> folder)
      const by = new Map(); for (const f of votes.values()) by.set(f, (by.get(f) || 0) + 1);
      const of = votes.size; const top = [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      if (!top || of < CFG.folder_min || top[1] < CFG.folder_share * of) return null;
      const what = kind === 'article' ? 'guides and articles' : 'service pages';
      const where = top[0] === '/' ? 'at the top level of the site' : 'under ' + top[0];
      return { folder: top[0], kind, basis, votes: top[1], of,
        why: top[0] === '/' ? '' : 'your ' + what + ' live ' + where + ' (' + top[1] + ' of the ' + of + (basis === 'published' ? ' you published or moved' : ' on your website') + ')' };
    };
    // 1. the client's own choices: our pages it published (at the address they answer now) and its own moves
    const direct = new Map();
    for (const p of (Array.isArray(x.published) ? x.published : [])) {
      if (!p || classOf(p.page_type) !== kind) continue;
      const k0 = urlKey(p.url); if (!k0) continue;
      const u = moveTo.get(k0) || S(p.url); const k = urlKey(u);
      if (!pathOf(u) || (bad.has(k) && !moveTo.has(k0))) continue;   // a page that no longer answers (and was not moved) says nothing
      const f = folderOf(u); if (f && fits(f)) direct.set(k, voteFolder(f));
    }
    for (const [from, to] of moveTo) { const f = folderOf(to); if (!f || companyPage(to) || folderOf(from) === f) continue;
      if (folderKind(f) !== kind) continue; direct.set(urlKey(to), voteFolder(f)); }
    const d = pick(direct, 'published'); if (d) return d;
    // 2. the live inventory: a folder index page (/insights beside /insights/x) and company pages are not pages of either kind
    const live = pages.filter(p => !gone(p.st) && pathOf(p.url));
    const dirs = new Set(live.map(p => folderOf(p.url)).filter(f => f && f !== '/'));
    const inv = new Map();
    for (const p of live) { const k = urlKey(p.url); if (inv.has(k) || companyPage(p.url) || dirs.has(pathOf(p.url) + '/')) continue;
      const f = folderOf(p.url); if (!f || folderKind(f) !== kind) continue; inv.set(k, voteFolder(f)); }
    const i = pick(inv, 'inventory'); if (i) return i;
    return { folder: '/', kind, basis: 'default', votes: 0, of: direct.size || inv.size, why: '' };
  };
  /** review R5 (M1): the evidence folderFor reads, built ONE way by every caller (Cadence Plan, the app's cadence mirror and its Write now):
   *  logs: the website's content-log rows, ladders: its ladder rows, pages: its page inventory (seo_pages rows). Ladder Plan adds the moves. */
  const folderEvidence = (logs, ladders, pages) => ({
    published: [...(Array.isArray(logs) ? logs : []).filter(l => l && S(l.status) === 'published' && S(l.published_url)).map(l => ({ url: S(l.published_url), page_type: S(l.page_type) })),
      ...(Array.isArray(ladders) ? ladders : []).filter(r => r && S(r.status) === 'published' && S(r.target_url)).map(r => ({ url: S(r.target_url), page_type: S(r.page_type) }))],
    pages: (Array.isArray(pages) ? pages : []).filter(p => p && S(p.url)).map(p => ({ url: S(p.url), http_status: p.http_status })) });
  /** the page type a ladder row is placed by: its main page (rung 4) is the page people choose a provider on, a service page */
  const rowType = (r) => (Number((r || {}).rung) === 4 ? 'Service Page' : S((r || {}).page_type) || 'Service Page');
  /** review R5 (M1): a rung planned at the ROOT (its address is the root address of its keyword) before the folder rule, not written, not
   *  published, not merged, on a site that keeps that kind of page in a folder: -> its folder address (`fo`: folderFor for its kind), or ''
   *  when it keeps its address. The one rule for the weekly pages, their hub and sibling links, "Write now" and "Coming up". */
  const folderAddress = (row, fo) => { const r = row || {}; const was = S(r.target_url); const exists = r.page_exists === true || r.page_exists === 'true';
    const f = S(fo && typeof fo === 'object' ? fo.folder : fo);
    if (!was || exists || !f || f === '/' || ['published', 'merged'].includes(S(r.status))) return '';
    const home = (was.match(/^https?:\/\/[^\/?#]+/i) || [''])[0]; const slash = /\/$/.test(was);
    if (!home || urlKey(was) !== urlKey(plannedUrl(home, r.keyword, slash))) return '';
    const nu = plannedUrl(home, r.keyword, slash, f); return nu && urlKey(nu) !== urlKey(was) ? nu : ''; };
  /** review H5: does this address already rank for the main keyword? o: { rank: { position, url } (the rank check or the ranked pull),
   *  pages: [{ url, queries: [{ query, impressions, position }] }] (Search Console per page) } -> true when the rank reading puts this
   *  address at position <= 30, or Search Console shows it for a search holding every word of the keyword at position <= 30 or with
   *  10+ impressions. A page that ranks is improved, never left for a competing new page. */
  const ranksFor = (url, keyword, o) => {
    const x = o || {}; const k = urlKey(url); if (!k) return false;
    const r = x.rank || null; const rp = r ? Number(r.position) : NaN;
    if (r && Number.isFinite(rp) && rp >= 1 && rp <= CFG.rank_keep_position && (!S(r.url) || urlKey(r.url) === k)) return true;
    const want = wordsKey(keyword).split(' ').filter(Boolean); if (!want.length) return false;
    for (const p of (Array.isArray(x.pages) ? x.pages : [])) {
      if (!p || urlKey(p.url) !== k) continue;
      for (const q of (Array.isArray(p.queries) ? p.queries : [])) {
        const have = new Set(wordsKey((q || {}).query || (q || {}).keyword).split(' '));
        if (!want.every(w => have.has(w))) continue;
        const pos = Number((q || {}).position), imp = Number((q || {}).impressions) || 0;
        if ((Number.isFinite(pos) && pos >= 1 && pos <= CFG.rank_keep_position) || imp >= CFG.rank_keep_impressions) return true;
      }
    }
    return false;
  };
  /** rule 1 for the MAIN page: a blog address, or a copy of a live page, is never its target. -> null (fine) or { reason, was, to, exists }:
   *  a copy points back to the original page (improve it); a blog address gets the commercial page the site has (`commercial`, a URL
   *  found by the caller among non-blog pages), else a new page at `planned`. */
  const headTarget = (url, o) => {
    const opt = o || {}; const u = S(url); if (!u) return null;
    // production review 2026-11-12 (F-05): the home page is never a ladder's main page (it would be rewritten): a new page at `planned`
    if (/^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(pathOf(u))) return { reason: 'home', was: u, to: S(opt.planned), exists: false, text: 'the home page is never rewritten as the main page of a ladder: it gets its own page at ' + S(opt.planned).replace(/^https?:\/\/[^\/]+/i, '') };
    const orig = copyOf(u, opt.known || []);
    if (orig) return { reason: 'copy', was: u, to: S(orig).startsWith('http') ? S(orig) : (S(opt.home).replace(/\/+$/, '') + pathOf(orig)), exists: true,
      text: u.replace(/^https?:\/\/[^\/]+/i, '') + ' is a copy of ' + pathOf(orig) + ', a page your website already has: the main page improves that page instead of a second copy' };
    if (isBlog(u)) { const c = S(opt.commercial);
      return c ? { reason: 'blog', was: u, to: c, exists: true, text: 'the main page is a page people choose a provider on, not a blog post: ' + c.replace(/^https?:\/\/[^\/]+/i, '') + ' improves instead of ' + u.replace(/^https?:\/\/[^\/]+/i, '') }
        : { reason: 'blog', was: u, to: S(opt.planned), exists: false, text: 'the main page is a page people choose a provider on, not a blog post (' + u.replace(/^https?:\/\/[^\/]+/i, '') + '): it gets its own page at ' + S(opt.planned).replace(/^https?:\/\/[^\/]+/i, '') }; }
    return null;
  };
  /** rule 1 inside one plan: pages [{ keyword, target_url, exists, rung, supporting }] in plan order (the main page first) -> { pages, moved }.
   *  Two pages on one address: the first keeps it; a later page of the SAME search joins it as a supporting keyword, any other gets its own
   *  new address (`planned(keyword)`). */
  const oneUrl = (pages, planned, market, same) => {   // CR23 (D2): `market` makes the same search market-aware
    // CR26 U1 (PLAN O2): `same` (a, b) -> searchSame's answer, when the plan joins near forms of one search (the caller's own rule, one decision)
    const isSame = (a, b) => { if (typeof same !== 'function') return { same: sameSearch(a, b, market), by: 'exact' }; const m = same(a, b); return m && typeof m === 'object' ? m : { same: !!m, by: 'exact' }; };
    const seen = new Map(); const out = []; const moved = [];
    for (const p of (Array.isArray(pages) ? pages : [])) {
      const k = urlKey(p && p.target_url); if (!p || !k) { out.push(p); continue; }
      const o = seen.get(k);
      if (!o) { seen.set(k, p); out.push(p); continue; }
      const sm = isSame(o.keyword, p.keyword);
      if (sm.same) { o.supporting = [...new Set([...(o.supporting || []), p.keyword, ...(p.supporting || [])])]; moved.push({ keyword: p.keyword, to: o.keyword, url: o.target_url, how: 'joined', by: sm.by || 'exact',
        text: (sm.by && sm.by !== 'exact' ? sameText(sm, p.keyword, o.keyword) : '"' + p.keyword + '" is the same search as "' + o.keyword + '"') + ', so it is a supporting keyword of that page' }); continue; }
      const nu = typeof planned === 'function' ? S(planned(p.keyword)) : '';
      if (!nu || seen.has(urlKey(nu))) { moved.push({ keyword: p.keyword, to: o.keyword, url: o.target_url, how: 'dropped', text: '"' + p.keyword + '" had the same address as "' + o.keyword + '" and no address of its own could be made, so it waits' }); continue; }
      moved.push({ keyword: p.keyword, from: p.target_url, url: nu, how: 'own address', text: '"' + p.keyword + '" had the same address as "' + o.keyword + '" (' + pathOf(p.target_url) + '): one search, one page, so it gets its own page at ' + pathOf(nu) });
      Object.assign(p, { target_url: nu, exists: false, status: 'new', existing_source: null, existing_confidence: null, existing_evidence: '' });
      seen.set(urlKey(nu), p); out.push(p);
    }
    return { pages: out, moved };
  };

  // ---- the buyer's stage (rule 2) ----
  const Q_START = /^(?:what|who|why|when|where|which|is|are|does|do|can|should|will|how)\b/;
  const W_COMPARE = /\b(?:best|top|vs|versus|alternatives?|compare|comparison|comparing|pricing|prices?|costs?|fees?|quotes?|reviews?|rated|cheapest|affordable|rankings?|list of)\b/;
  const W_HIRE = /\b(?:compan(?:y|ies)|agenc(?:y|ies)|firms?|providers?|partners?|consultants?|consultanc(?:y|ies)|contractors?|developers?|vendors?|integrators?|resellers?|specialists?|experts?|freelancers?|hire|hiring|near me|services|consulting)\b|\b(?:consulting|implementation|development|support|migration|integration|outsourcing) services?\b/;
  const W_PROBLEM = /\b(?:deadlines?|penalt(?:y|ies)|fines?|mandate|mandatory|requirements?|compliance|compliant|regulations?|law|laws|problems?|issues?|errors?|not working|fix|risks?|challenges?|obligations?)\b/;
  const W_SOLUTION = /\b(?:software|system|systems|platform|platforms|tools?|solutions?|apps?|applications?|modules?|features?|implementation|migration|integration|upgrade|automation|development|hosting|cloud|erp|crm|hrms|lms|setup|service)\b/;
  const W_DEFINE = /^(?:what (?:is|are|does)|what's|whats|define|definition of|meaning of)\b/;
  const W_SELLER_NOUN = /\b(?:compan(?:y|ies)|agenc(?:y|ies)|firms?|providers?|partners?|consultants?|consultanc(?:y|ies)|vendors?|integrators?|specialists?)\b/;
  /** the stage of a search: a stored KI stage when there is one, else the words, else the intent the research gave -> one of STAGES */
  const stageOf = (keyword, intent, stored) => {
    const st = low(stored); if (STAGES.includes(st)) return st;
    const k = low(keyword).replace(/[^a-z0-9؀-ۿ&]+/g, ' ').trim();
    if (!k) return 'info';
    if (W_COMPARE.test(k)) return 'compare';
    if (Q_START.test(k)) return W_PROBLEM.test(k) ? 'problem' : 'info';
    if (W_HIRE.test(k)) return 'hire';
    if (W_PROBLEM.test(k)) return 'problem';
    if (W_SOLUTION.test(k)) return 'solution';
    const i = low(intent);
    return i === 'commercial' || i === 'transactional' ? 'solution' : 'info';
  };
  const isCommercial = (stage) => COMMERCIAL.includes(low(stage));
  /** a pure definition of a seller ("what is a crm company", "meaning of erp partner"): a page for people learning a word, not buyers */
  const isDefinitional = (keyword) => { const k = low(keyword); return W_DEFINE.test(k) && W_SELLER_NOUN.test(k); };
  /** rule 2: may a definitional rung stay? only when its results page was read and is informational (guides lead) and it links to the main page */
  const definitionalOk = (o) => { const x = o || {}; return !!x.serp_informational && !!x.links_up; };
  const STAGE_WORDS = { problem: 'people with a problem to solve', solution: 'people looking for a solution', compare: 'people comparing providers or options', hire: 'people ready to choose a provider', info: 'people learning about the topic' };
  const stageText = (stage) => STAGE_WORDS[low(stage)] || STAGE_WORDS.info;

  // ---- the market (rule 3) ----
  // review 2026-11-16 (L2): a node that inlines the duplicate rule (DUP) but not the fit gate (Parse Verdict) reads places through DUP's copy of
  // the same gazetteer, so the market rules of an AI question hold there too
  const placesOf = (s) => { try { return typeof fitPlaces === 'function' ? fitPlaces(s) : (typeof DUP === 'object' && DUP && typeof DUP.placesIn === 'function') ? DUP.placesIn(s) : []; } catch (e) { return []; } };
  const countryName = (iso) => CFG.countries[S(iso).toUpperCase()] || '';
  /** -> { iso, country, source: 'keyword' | 'site' | 'request', named: [place words], keyword_iso, ok (the request market is the lock), changed,
   *  measurable, note }. o: { keyword, site_iso (the website's market), request_iso (what the run was sent with) }.
   *  A keyword that names places stands for those places: the website's market when it is among them ("gcc" for a UAE website), else the
   *  first measurable country it names (a region: its first country, "gcc" -> AE); a keyword that names no place is the website's market.
   *  Never a third country: the request's market is used only when there is neither a place in the keyword nor a website market. */
  const market = (o) => {
    const x = o || {}; const site = S(x.site_iso).toUpperCase(), req = S(x.request_iso).toUpperCase();
    const places = placesOf(x.keyword); const named = places.map(p => p.word);
    let iso = '', source = '', keyword_iso = '';
    if (places.length) {
      const isos = [...new Set(places.flatMap(p => p.iso || []))];
      keyword_iso = site && isos.includes(site) ? site : (isos.find(i => CFG.countries[i]) || isos[0] || '');
      iso = keyword_iso; source = site && iso === site ? 'site' : 'keyword';
    } else if (site) { iso = site; source = 'site'; }
    else { iso = req; source = 'request'; }
    const unmeasured = !CFG.countries[iso] && !!site;
    if (unmeasured) { iso = site; source = 'site'; }   // a named market we cannot measure (Qatar): the website's own, said so
    // review M1: a request for a measurable country INSIDE the places the keyword names is that market ("erp software gcc" sent with Saudi Arabia)
    const namedIsos = [...new Set(places.flatMap(p => p.iso || []))];
    if (req && req !== iso && namedIsos.includes(req) && CFG.countries[req]) { iso = req; source = 'keyword'; }
    const ok = !req || req === iso;
    const nm = (i) => countryName(i) || i;
    const note = !iso ? '' : source === 'keyword'
      ? 'The keyword names ' + named.join(', ') + ', so this ladder is measured in ' + nm(iso) + (site ? ', not in your website\'s market (' + nm(site) + ')' : '') + '.'
      : places.length && keyword_iso && keyword_iso !== iso ? 'The keyword names ' + named.join(', ') + ', which we cannot measure, so this ladder is measured in your website\'s market (' + nm(iso) + ').'
      : places.length ? 'The keyword names ' + named.join(', ') + ', which includes your website\'s market (' + nm(iso) + '), so it is measured there.'
      : source === 'site' ? 'Measured in your website\'s market (' + nm(iso) + ').' : '';
    return { iso, country: nm(iso), source, named, keyword_iso, request_iso: req, ok, changed: !!req && req !== iso, measurable: !!CFG.countries[iso], note };
  };
  /** the sentence a refused run carries when its market contradicts the lock (Ladder Duplicate (Words), before anything is paid) */
  const marketRefusal = (m, keyword) => !m || m.ok ? '' : 'This ladder was sent to be measured in ' + (countryName(m.request_iso) || m.request_iso) + ', but "' + S(keyword) + '" '
    + (m.source === 'keyword' ? 'names ' + m.named.join(', ') + ' (' + m.country + ')' : 'names no place and your website\'s market is ' + m.country)
    + '. A ladder is measured in one market, so nothing was planned and nothing was charged: start it again in ' + m.country
    + (m.source === 'site' && !m.named.length ? ', or confirm that you want it measured in ' + (countryName(m.request_iso) || m.request_iso) + ' on purpose.' : '.');

  // ---- an AI question beside a page planned for another keyword (client reports 2026-11-16, devaicon.com, INV1 F7) ----
  // The cadence folded "agentic ai development companies uae" into the rung "ai app development companies": it stripped every word of every
  // ladder head and then called one shared word ("companies") the same search, in either direction. Now a question is folded into a page only
  // when it IS that page's search: the same words once the question's own scaffolding ("best", "top", "which") and joining words are out,
  // plurals folded and places read as their market ("dubai" and "uae" are both the UAE). `coversHead`: the question carries every word of a
  // ladder's main keyword (two words or more), so the main page is the page that answers it ("agentic ai development companies uae" and the
  // main keyword "agentic ai development in uae"). Nothing is stripped because a ladder head holds it.
  const Q_MOD = new Set(['best', 'top', 'leading', 'trusted', 'recommended', 'recommend', 'recommendation', 'recommendations', 'which', 'who', 'what', 'how', 'list', 'guide', 'is', 'are']);
  const qWords = (kw) => {
    let t = ' ' + low(kw).replace(/\./g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim() + ' '; const tags = [];
    for (const p of placesOf(kw)) { const w = ' ' + low(p.word) + ' '; if (t.indexOf(w) >= 0) { t = t.split(w).join(' '); tags.push('in:' + [...(p.iso || [])].sort().join('+')); } }
    const ws = t.split(' ').filter(x => x && !JOIN.has(x) && !Q_MOD.has(x)).map(x => x.length > 3 ? x.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : x);
    return [...new Set([...ws, ...tags])].sort();
  };
  /** the same search for a question and a page keyword: the same words (scaffolding out, plurals folded, places as their market) */
  const sameQuestion = (a, b) => { const A = qWords(a), B = qWords(b); return A.length > 0 && A.join(' ') === B.join(' '); };
  // review 2026-11-16 (L2 / L3): a place tag is not a topic word ("crm dubai" is ONE topic word, so it covers nothing), and a main keyword with no
  // place covers a question only in the website's own market ("crm service provider" does not take "best crm service provider saudi arabia" for
  // a UAE website). `market`: ISO-2 or a country name; with none given a question that names a place is not covered by a head that names none.
  const isoOfM = (m) => { const x = S(m).trim(); if (/^[A-Za-z]{2}$/.test(x)) return x.toUpperCase(); const k = Object.keys(CFG.countries).find(c => low(CFG.countries[c]) === low(x)); return k || ''; };
  // CR23 (D2): the words that name a market's own country (the usual short forms too); "us" alone is not one (contact us)
  // CR23 integration (owner decision 2026-11-24): no bare "emirates" (an airline's brand: "emirates airline crm" is not "airline crm"); the
  // phrases "united arab emirates" / "the emirates" are removed as a whole
  CFG.market_words = { AE: ['united arab emirates', 'the emirates', 'uae'], SA: ['kingdom of saudi arabia', 'saudi arabia', 'saudi', 'ksa'],
    US: ['united states of america', 'united states', 'usa', 'america'], GB: ['united kingdom', 'great britain', 'britain', 'uk'], CA: ['canada'], AU: ['australia'],
    NZ: ['new zealand', 'nz'], IE: ['ireland'], PK: ['pakistan'], IN: ['india'], SG: ['singapore'], ZA: ['south africa'], DE: ['germany', 'deutschland'], FR: ['france'],
    ES: ['spain'], IT: ['italy'], NL: ['netherlands', 'holland'], BR: ['brazil'], MX: ['mexico'] };
  /** the search without the words naming the market's own country (then wordsKey): the one form LRU.sameSearch compares with a market */
  // CR23 fix round (REVIEW_ENGINE L1): a country word right after "of" is part of a name ("bank of america", "university of pakistan"): kept
  const marketKey = (kw, market) => { const words = CFG.market_words[isoOfM(market)] || [];
    const toks = low(kw).replace(/\./g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim().split(' ').filter(Boolean);
    for (const w of words) { const ph = w.split(' ');
      for (let i = 0; i + ph.length <= toks.length;) { if (ph.every((x, j) => toks[i + j] === x) && toks[i - 1] !== 'of') toks.splice(i, ph.length); else i++; } }
    return wordsKey(toks.join(' ')); };
  const inMarket = (tags, market) => { const iso = isoOfM(market); return !!iso && tags.every(t => t.slice(3).split('+').includes(iso)); };
  /** the question carries every word of the ladder's main keyword: at least two topic words (place tags do not count), and the question's
   *  places are the head's own, or the website's market when the head names none */
  const coversHead = (q, head, market) => { const H = qWords(head), Q = qWords(q), QS = new Set(Q);
    if (H.filter(w => !/^in:/.test(w)).length < 2 || !H.every(w => QS.has(w))) return false;
    const qTags = Q.filter(w => /^in:/.test(w)), hTags = H.filter(w => /^in:/.test(w));
    return !qTags.length || qTags.every(t => hTags.includes(t)) || (!hTags.length && inMarket(qTags, market)); };
  /** review 2026-11-16 (L5): ONE rule for "this ladder page is the question's page", shared by Cadence Plan, AI Growth, AI Target Settle,
   *  Parse Verdict and the app's cadence.ts: the page's keyword IS the question's search, or the page is its ladder's MAIN page (rung 4, or
   *  its keyword is the main keyword, or part 'head') and the question carries all of it (coversHead, in the market). row: { keyword,
   *  head_keyword?, rung?, part? } (a ladder row, an own-coverage entry or a content-log row of a ladder page). */
  const isHeadRow = (r) => { const x = r || {}; return S(x.part) === 'head' || Number(x.rung) === 4 || (!!S(x.head_keyword) && wordsKey(x.keyword) === wordsKey(x.head_keyword)); };
  const questionPage = (q, row, market) => { const x = row || {}; return !!S(x.keyword) && (sameQuestion(q, x.keyword) || (isHeadRow(x) && coversHead(q, x.keyword, market))); };

  // ---- verdicts (rule 4) ----
  /** o: { verdict: 'GO' | 'GO_WITH_CHANGES' | 'AVOID' | ..., score: 0-100 | null, ack: the client said "Write it anyway" } -> { stop, reason, band } */
  const verdictStop = (o) => {
    const x = o || {}; const v = S(x.verdict).toUpperCase(); const sc = x.score === '' || x.score == null || !Number.isFinite(Number(x.score)) ? null : Math.round(Number(x.score));
    const band = v === 'AVOID' ? 'avoid' : sc != null && sc < CFG.clear_score ? 'clearly_low' : '';
    if (!band) return { stop: false, reason: '', band: '' };
    if (x.ack) return { stop: false, reason: 'you chose to write it anyway', band, overridden: true };
    return { stop: true, band, score: sc,
      reason: band === 'avoid' ? 'our check advised against this page (AVOID' + (sc != null ? ', score ' + sc : '') + ')' : 'our check scored it ' + sc + ' out of 100, clearly under the ' + CFG.clear_score + ' we write without asking' };
  };

  // ---- stuck rungs (rule 5) ----
  /** o: { status, since (ISO: when it went to writing / was started), eta_minutes, live: true | false | null (null = could not be asked), now (ISO or ms) }
   *  -> { stuck, minutes, limit, reason } */
  const stuck = (o) => {
    const x = o || {}; const st = low(x.status);
    const eta = Number.isFinite(Number(x.eta_minutes)) && Number(x.eta_minutes) > 0 ? Number(x.eta_minutes) : CFG.page_eta_minutes;
    const limit = Math.max(CFG.stuck_min_minutes, CFG.stuck_eta_factor * eta);
    const t = Date.parse(S(x.since)); const now = typeof x.now === 'number' ? x.now : Date.parse(S(x.now));
    if (!['writing', 'started'].includes(st) || !Number.isFinite(t) || !Number.isFinite(now)) return { stuck: false, minutes: null, limit, reason: '' };
    const minutes = Math.max(0, Math.round((now - t) / 60000));
    if (minutes < limit) return { stuck: false, minutes, limit, reason: '' };
    if (x.live !== false) return { stuck: false, minutes, limit, reason: x.live === true ? 'still running' : 'the engine could not be asked whether it is still running' };
    return { stuck: true, minutes, limit, reason: 'the page run stopped without a result: it was being written for ' + minutes + ' minutes (more than ' + limit + ') and nothing of it is still running' };
  };

  // ---- what a rung row tells the client (the app's ladder page) ----
  /** row: a seo_ladders row; o: { next: the keyword the ladder writes next, now } -> { state, label, why, url } */
  const rungState = (row, o) => {
    const r = row || {}; const st = low(r.status || 'planned'); const url = S(r.target_url); const note = S(r.status_note);
    const exists = r.page_exists === true || r.page_exists === 'true';
    const path = url.replace(/^https?:\/\/[^\/]+/i, '') || '/';
    const tw = S(r.target_why);
    if (st === 'stopped') return { state: 'stopped', label: 'Stopped', why: note.replace(/^stopped:\s*/i, '') || 'our check advised against this page', url };
    if (st === 'failed') return { state: 'failed', label: 'Stopped without a result', why: note.replace(/^failed:\s*/i, '') || 'the page run stopped without a result', url };
    if (st === 'merged') return { state: 'merged', label: 'Part of another page', why: note.replace(/^merged:\s*/i, '') || 'it is a section of another page of this ladder', url };
    if (st === 'set_aside') return { state: 'set_aside', label: 'Set aside', why: note || 'it is not a search for this website', url };
    if (st === 'published') return { state: 'published', label: 'Live', why: 'published at ' + path, url };
    if (st === 'written' || st === 'not_ready') return { state: st, label: st === 'written' ? 'Written, waiting to be published' : 'Written, needs a fix', why: note || (exists ? 'improves ' + path : 'a new page at ' + path), url };
    if (st === 'writing') return { state: 'writing', label: 'Being written', why: exists ? 'improves ' + path : 'a new page at ' + path, url };
    const nxt = (o || {}).next ? sameSearch((o || {}).next, r.keyword) : false;
    return { state: exists ? 'improve' : 'new', label: exists ? 'Improves an existing page' : 'New page', why: (tw || (exists ? 'your page ' + path + ' already answers this search, so it is improved, not written twice' : 'a page you do not have yet, at ' + path))
      + (nxt ? '' : note ? ' (' + note + ')' : ''), url, waiting: !nxt };
  };

  // ---- rule 6: keyword intelligence as the ladder's pool ----
  /** o: { mode (seo_monitors.ki_mode), killed (true | false | null = unread: counts as killed), rows (seo_ki_keywords of the site), runs
   *  (seo_ki_runs of the site), market ('AE-en'), min (default 3) } -> { used, reason, run_id, rows (one head per cluster, gate pass, not
   *  gated), avoid (keywords the client's checks advised against), note }. Read only when the site's mode is exactly 'on' and the kill
   *  switch reads off (fails closed, KI.readable's rule); only the rows of the latest finished keyword-research run of this market
   *  (CONTRACTS KI_ROW_CURRENT). Fewer than `min` usable heads: not used, and the ladder keeps its own research, said so. */
  const kiPool = (o) => {
    const x = o || {}; const mode = low(x.mode); const mk = S(x.market);
    const off = (reason, note) => ({ used: false, reason, run_id: '', rows: [], avoid: [], note: note || '' });
    if (mode !== 'on') return off(mode ? 'ki_' + mode : 'ki_off');
    if (x.killed !== false) return off('killed', 'Keyword intelligence is paused for every website, so this ladder used its own keyword research.');
    const runs = (Array.isArray(x.runs) ? x.runs : []).filter(r => r && low(r.kind) === 'keyword_research' && ['ok', 'partial'].includes(low(r.status)) && (!mk || S(r.market) === mk))
      .sort((a, b) => S(b.finished_at || b.started_at).localeCompare(S(a.finished_at || a.started_at)));
    const cur = runs[0] ? S(runs[0].run_id) : '';
    if (!cur) return off('no_run', 'Keyword intelligence is on, but no finished keyword research is on file for ' + (mk || 'this market') + ', so this ladder used its own keyword research.');
    const all = (Array.isArray(x.rows) ? x.rows : []).filter(r => r && S(r.keyword) && S(r.run_id) === cur && (!mk || S(r.market) === mk));
    const yes = (v) => v === true || v === 'true';
    const pass = all.filter(r => low(r.gate) === 'pass' && low(r.verdict) !== 'gated');
    const anyHead = pass.some(r => yes(r.is_head));
    // TR28 H20: a search the research answers with "get onto the lists that rank" (page_action list) is never a page to write
    const hd = pass.filter(r => !anyHead || yes(r.is_head)); const heads = hd.filter(r => low(r.page_action) !== 'list');
    const listed = hd.filter(r => low(r.page_action) === 'list').map(r => S(r.keyword));   // also kept out of the ladder's own research
    const nl = listed.length; const lt = nl ? ' ' + nl + ' search' + (nl === 1 ? ' is' : 'es are') + ' answered by getting listed, so they went to Link building.' : '';
    const avoid = all.filter(r => low(r.gate_reason) === 'avoid').map(r => S(r.keyword));
    const min = Number(x.min) > 0 ? Number(x.min) : 3;
    if (heads.length < min) return { ...off('too_few', 'Keyword intelligence holds only ' + heads.length + ' usable search' + (heads.length === 1 ? '' : 'es') + ' for ' + (mk || 'this market') + ' (at least ' + min + ' are needed), so this ladder used its own keyword research.' + lt), run_id: cur, avoid, listed };
    return { used: true, reason: '', run_id: cur, rows: heads, avoid, listed,
      note: 'The supporting pages come from keyword intelligence: ' + heads.length + ' search groups of its last keyword research (' + cur + '), one search per group, with its verdict, page action and Search Console position.' + lt };
  };

  return { CFG, STAGES, COMMERCIAL, kiPool, ranksFor, urlKey, pathOf, isBlog, copyOf, wordsKey, marketKey, sameSearch, searchSame, wordsNear, serpShared, sameText, ownerOf, plannedUrl, classOf, folderOf, folderFor, folderKind, folderEvidence, rowType, folderAddress, headTarget, oneUrl,
    stageOf, isCommercial, isDefinitional, definitionalOk, stageText, countryName, market, marketRefusal, verdictStop, stuck, rungState, qWords, sameQuestion, coversHead, isHeadRow, questionPage };
})();
// ---- CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"): what is left of a ladder, ONE rule ----
// The CRM ladder had 2 pages live, 1 stopped by our check (AVOID) and 2 set aside by a repair; nothing was planned, and the app said "climbing"
// and "Every page is written: next rank check" while 3 of its 5 pages were never written. A ladder with nothing open (planned / gated) and
// nothing on its way (writing / written / not ready), with at least one page left out (stopped, set aside, failed), is EXHAUSTED: the Content
// Cadence reports it (ladders_exhausted), the Rank Tracker says so instead of "improve the main page", and the app shows "No pages left" with
// its ways forward. rows: the ladder's seo_ladders rows (the app passes its pages with their states as statuses); o: { won }
// -> { total, open, waiting, live (keywords), closed: { stopped, set_aside, failed } ([{ keyword, rung, reason }]), left_out, exhausted, main }
LRU.ladderState = (rows, o) => {
  const S = (v) => String(v == null ? '' : v).trim(); const low = (v) => S(v).toLowerCase();
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && S(r.keyword));
  const out = { total: list.length, open: [], waiting: [], live: [], closed: { stopped: [], set_aside: [], failed: [] }, left_out: 0, exhausted: false, main: '' };
  const why = (r, st) => S(r.status_note || r.reason).replace(/^(?:stopped|failed|set aside):\s*/i, '').replace(/[;,.]?\s*it is re-planned from keyword research\.?$/i, '')
    || (st === 'stopped' ? 'our check advised against this page' : st === 'failed' ? 'its writing stopped without a result' : 'not a search for this ladder');
  for (const r of list) {
    const st = low(r.status || 'planned'); const rung = Number(r.rung) || 0; let at;
    if (st === 'stopped' || st === 'set_aside' || st === 'failed') { out.closed[st].push({ keyword: S(r.keyword), rung, reason: why(r, st) }); at = 'closed'; }
    else if (st === 'published' || st === 'merged' || /^live\b/.test(st)) { out.live.push(S(r.keyword)); at = 'live'; }
    else if (['writing', 'written', 'not_ready', 'waiting'].includes(st)) { out.waiting.push(S(r.keyword)); at = 'waiting'; }
    else { out.open.push(S(r.keyword)); at = 'open'; }   // planned, gated and anything unknown are still to write
    if (rung === 4) out.main = at;
  }
  out.left_out = out.closed.stopped.length + out.closed.set_aside.length + out.closed.failed.length;
  out.exhausted = !(o || {}).won && !out.open.length && !out.waiting.length && out.left_out > 0;
  return out;
};
// ---- CR26 U1 (client report 2026-11-26, PLAN O3): does a title / main heading keep a search? The search's words (joining words out, plurals folded, the words naming the market's own country
// left out) as a phrase in one part of the text (parts split at ? ! : | and spaced dashes), or all of them inside one short part: the rule the
// publish check reads the live page with (_publish_verify.js carriedOf), here before delivery. -> true | false ('' search: true)
LRU.keepsSearch = (text, search, market) => {
  const STOP = new Set(['a', 'an', 'the', 'in', 'of', 'for', 'to', 'and', 'on', 'at', 'by', 'with', 'is', 'are', 'vs', 'versus', 'or', 'from', 'into', 'about', 'your', 'our', 'its']);
  const stem = (t) => (t.length > 4 && /ies$/.test(t)) ? t.slice(0, -3) + 'y' : (t.length > 4 && /(sses|shes|ches|xes|zes)$/.test(t)) ? t.slice(0, -2) : (t.length > 3 && /s$/.test(t) && !/(ss|us|is)$/.test(t)) ? t.slice(0, -1) : t;
  const toks = (s) => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/'s\b/g, '').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').split(' ').filter(t => t && !STOP.has(t)).map(stem);
  const iso = (() => { const m = String(market || '').trim(); if (/^[A-Za-z]{2}$/.test(m)) return m.toUpperCase(); return Object.keys(LRU.CFG.countries).find(c => LRU.CFG.countries[c].toLowerCase() === m.toLowerCase()) || ''; })();
  let q = ' ' + String(search || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ') + ' ';
  for (const w of ((LRU.CFG.market_words || {})[iso] || [])) q = q.split(' ' + w + ' ').join(' ');
  const want = toks(q); if (!want.length) return true;
  const parts = String(text || '').split(/[?!|:;\u00b7\u2022\u2013\u2014]|\.(?=\s|$)|\s-\s/).map(toks).filter(p => p.length);
  const phraseIn = (p) => { for (let i = 0; i + want.length <= p.length; i++) { let ok = true; for (let j = 0; j < want.length; j++) if (p[i + j] !== want[j]) { ok = false; break; } if (ok) return true; } return false; };
  return parts.some(p => phraseIn(p) || (p.length <= want.length + 6 && want.every(t => p.includes(t))));
};
// ---- CR23 (2026-11-23, techand.ai "the CRM ladder is stuck"): ONE page action for every path, and our own pages are pages of the site ----
// Production: the ladder's "Write now" for the main page "crm service provider" (run 14918 / exec 14919) wrote a NEW guide although the ladder
// row said the live service page /dynamics-365-crm-uae "already answers this search, so it is improved": the caller sent no existing page,
// the engine took the ladder's planned address to mean "a new page" and read its "-2" copy as a related page; four days earlier an AI-answer
// run for "crm service provider in uae" had produced a guide of ours for the same search, which the duplicate check could not see because our
// own published pages reach the page inventory (seo_pages) only with the weekly sitemap read. Three pages for one search went live.
// The rule, ONE copy for the engine and the app (app/shared/src/site-pages.generated.js, site_pages_app.py; parity test in app/shared):
//   1. the caller named the page to improve: improve it (a "-2" / "-copy" copy is never improved: its original is);
//   2. a ladder page whose planned address is a live page of the site (or the row says the page exists and nothing says it is gone): improve
//      that page; a copy of a live page improves the original; a fresh permanent move improves its destination;
//   3. ADOPT: our own published page of the same search (market words of the site's own country ignored, LRU.sameSearch) and nothing else to
//      improve: improve that page (the ladder's target first, else the most recent); the others become consolidation steps;
//   4. else a new page (at the ladder's planned address, which is not live); the run's own inventory match then still applies.
// Only `choice: 'new'` (a person who chose a separate page on purpose) gives a second page, and the advice to consolidate is kept.
// ADDENDUM 1 (D9 / D10 / D11, INV_1 T2 + D1): a page a ladder row holds (or that we published for a search) belongs to that search. techand.ai's
// ERP main page was rewritten on 2026-11-19 by a striking-distance refresh for "evergreen erp cloud dynamics 365"; devaicon.com's rung "ai app
// development" was written onto rung 52's page "ai app development companies". ownerOf() names the search a page belongs to, mayRefresh() says
// whether a run for another keyword may rewrite it: only for the same search (words first, the market's own country words ignored, then a
// stored results-page reading: 3 or more of the top 7 shared, never a paid call), a keyword the ladder row lists as supporting or merged into
// the page, or an AI question on the main page's own search. "ai app development" is not "ai app development companies" (devaicon rung 53).
// Our pages count from the minute we see them published: ownPages() turns the content log and the ladder rows into pages (address, title,
// heading, the search they were written for), sitePages() merges them with the inventory by path. Pure: no clock, no table, no network, no
// URL constructor. Needs LRU (_ladder_rules.js) inlined before it; siteModel() also uses SM (_site_model.js) when it is there.
const SP = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  const yes = (v) => v === true || v === 'true';
  const key = (u) => LRU.urlKey(u);
  const pk = (u) => S(u).replace(/^https?:\/\/[^\/?#]*/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();   // the path, as SM.withPages merges
  const hostOf = (u) => (S(u).match(/^https?:\/\/[^\/?#]+/i) || [''])[0];
  const bare = (d) => low(d).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '');
  const pathText = (u) => LRU.pathOf(u) || '/';
  const isHome = (u) => /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(LRU.pathOf(u));
  const status = (p) => Number((p || {}).http_status) || 0;
  const goneSt = (n) => n >= 300;   // 3xx (moved), 404 / 410 (gone): what SM.isMoved / SM.isGone call not a page
  const abs = (u, like) => (/^https?:\/\//i.test(S(u)) ? S(u) : (hostOf(like) ? hostOf(like) + LRU.pathOf(u) : S(u)));
  const homeOf = (o, rows) => { const h = S((o || {}).home).replace(/\/+$/, ''); if (h) return h;
    const d = bare((o || {}).domain); const u = rows.map(r => S(r.published_url || r.target_url)).find(x => x && (!d || bare(hostOf(x)) === d));
    return u ? hostOf(u) : ''; };   // no address of the site at hand: no home is made up (the canonical host is the site model's)
  const onSite = (u, d) => !d || !hostOf(u) || bare(hostOf(u)) === d;
  // the market of a row (REVIEW_A1 M1 / coordinator 2026-11-23): a ladder row's own country; two known markets that differ are two searches
  const isoM = (m) => { const x = S(m); if (/^[A-Za-z]{2}$/.test(x)) return x.toUpperCase(); const k = Object.keys(LRU.CFG.countries).find(c => low(LRU.CFG.countries[c]) === low(x)); return k || ''; };
  const otherMarket = (a, b) => !!isoM(a) && !!isoM(b) && isoM(a) !== isoM(b);
  /** D4 / D12 (REVIEW_A1 M3): the page a ladder row improves: its improves_url, else (a row written before the column) the page its target_why
   *  names ("your page /x already answers this search"), on the row's own host; '' when it improves nothing */
  const improvesRow = (r) => { const x = r || {}; const iu = S(x.improves_url); if (iu) return iu; if (!yes(x.page_exists)) return '';
    const m = S(x.target_why).match(/your page (\/[^\s,;:"]*) already answers this search/i); const h = hostOf(x.target_url);
    return m && h ? h + m[1] : ''; };
  /** the ladder ids the client archived (seo_ladder_settings status archived): their rows own no page */
  const archivedOf = (settings) => new Set(arr(settings).filter(r => low(r.status) === 'archived').map(r => S(r.ladder_id)).filter(Boolean));

  /** an own publish of an address: a content-log row published there that was not an in-place refresh of it (its existing_page_url is empty,
   *  the home page (K0: an "improvement" of the home page published elsewhere is a page of its own) or another address) */
  const ownPublish = (l) => { const ex = S((l || {}).existing_page_url); return !ex || isHome(ex) || key(ex) !== key((l || {}).published_url); };
  const BAD_ROW = ['merged', 'set_aside', 'stopped', 'failed', 'refused', 'deleted', 'archived'];
  /** our own pages: content-log rows published (url = published_url, title = published_title || planned_title, status 200 at published_at,
   *  the reading our publish check made) and ladder rows published at their target; `written`: pages written and not published yet (a
   *  reserved address = home + planned_slug), never inventory, only a list. -> [{ url, title, h1, source: 'ours', keyword, kind, ladder_id,
   *  rung, ai, http_status, status_at, improves }] newest first, one per address (a published row wins over a written one).
   *  CR23 fix round (REVIEW_ENGINE H2 a): a published page's `keyword` is the search it belongs to: its ladder row's (the main page first), else
   *  the search it was FIRST published for (an own publish, never a later refresh's keyword); a page we only refreshed in place has none. */
  const ownPages = (logs, ladders, o) => {
    const d = bare((o || {}).domain); const L = arr(logs), R = arr(ladders); const home = homeOf(o, [...L, ...R]);
    const out = new Map();
    const put = (p) => { const k = key(p.url); if (!k || !onSite(p.url, d)) return; const was = out.get(k);
      if (!was || (was.kind !== 'published' && p.kind === 'published') || (was.kind === p.kind && S(p.status_at) > S(was.status_at))) out.set(k, { ...p, title: p.title || (was && was.title) || '', h1: p.h1 || (was && was.h1) || '' });
      else if (was && !was.title && p.title) was.title = p.title; };
    for (const l of L) {
      const st = low(l.status); const kw = S(l.keyword); if (!kw) continue;
      const ai = /^ai_/.test(low(l.source));
      if (st === 'published' && S(l.published_url)) put({ url: S(l.published_url), title: S(l.published_title) || S(l.planned_title), h1: S(l.published_h1) || S(l.planned_h1), source: 'ours', keyword: kw,
        kind: 'published', ladder_id: S(l.ladder_id), rung: Number(l.rung) || 0, ai, http_status: 200, status_at: S(l.published_at), improves: S(l.existing_page_url) });
      // CR26 U1 (INV_B #14): a new version of a page is written for that page's own address, never "home + slug" (which had no folder)
      else if (['written', 'not_ready', 'started', 'writing'].includes(st) && (S(l.planned_slug) || /^https?:\/\//i.test(S(l.existing_page_url))) && (home || /^https?:\/\//i.test(S(l.existing_page_url)))) put({ url: /^https?:\/\//i.test(S(l.existing_page_url)) && !isHome(l.existing_page_url) ? S(l.existing_page_url) : home + '/' + S(l.planned_slug).replace(/^\/+/, ''), title: S(l.planned_title), h1: S(l.planned_h1),
        source: 'ours', keyword: kw, kind: 'written', ladder_id: S(l.ladder_id), rung: Number(l.rung) || 0, ai, http_status: 0, status_at: S(l.started_at), improves: S(l.existing_page_url) });
    }
    for (const r of R) if (low(r.status) === 'published' && S(r.target_url) && S(r.keyword))
      put({ url: S(r.target_url), title: '', h1: '', source: 'ours', keyword: S(r.keyword), kind: 'published', ladder_id: S(r.ladder_id), rung: Number(r.rung) || 0, ai: false,
        http_status: 0, status_at: '', improves: improvesRow(r), market: S(r.country) });
    // the search each published address belongs to (H2 a): the ladder row that holds it (rung 4 first), else its first own publish
    for (const p of out.values()) { if (p.kind !== 'published') continue; const k = key(p.url);
      const hold = R.filter(r => S(r.keyword) && key(r.target_url) === k && !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists)))
        .sort((a, b) => (Number(b.rung) === 4) - (Number(a.rung) === 4) || (Number(a.page_no) || 99) - (Number(b.page_no) || 99))[0];
      if (hold) { p.keyword = S(hold.keyword); p.ladder_id = S(hold.ladder_id); p.rung = Number(hold.rung) || 0; if (S(hold.country)) p.market = S(hold.country); continue; }
      const first = L.filter(l => low(l.status) === 'published' && key(l.published_url) === k && S(l.keyword) && ownPublish(l)).sort((a, b) => S(a.published_at).localeCompare(S(b.published_at)))[0];
      p.keyword = first ? S(first.keyword) : ''; p.refresh_only = !first; }
    return [...out.values()].sort((a, b) => S(b.status_at).localeCompare(S(a.status_at)));
  };

  /** the site's pages: the inventory (seo_pages rows, any extra fields kept) merged by path with our published pages (title / heading filled
   *  where the inventory has none, the newest status reading wins, as SM.withPages). Works on a plain array (the app); the engine wraps a
   *  model with siteModel(). */
  const sitePages = (pages, logs, ladders, o) => {
    const own = ownPages(logs, ladders, o).filter(p => p.kind === 'published');
    const out = []; const at = new Map();
    for (const p of arr(pages)) { const k = pk(p.url); if (!S(p.url) || at.has(k)) continue; at.set(k, out.length); out.push({ ...p }); }
    for (const p of own) { const k = pk(p.url); const i = at.get(k);
      if (i == null) { at.set(k, out.length); out.push({ url: p.url, title: p.title, h1: p.h1, source: 'ours', http_status: p.http_status, status_at: p.status_at, ours: true, keyword: p.keyword, ladder_id: p.ladder_id, ai: !!p.ai }); continue; }
      // an inventory page that is ours carries the search we wrote it for (Publish Check's same-search advice reads it, CR23E2-4)
      const x = out[i]; x.ours = true; if (!S(x.title) && p.title) x.title = p.title; if (!S(x.h1) && p.h1) x.h1 = p.h1;
      if (!S(x.keyword) && p.keyword) x.keyword = p.keyword; if (!S(x.ladder_id) && p.ladder_id) x.ladder_id = p.ladder_id; if (x.ai == null) x.ai = !!p.ai;   // REVIEW_ENGINE M6
      if (p.http_status && S(p.status_at) > S(x.status_at)) { x.http_status = p.http_status; x.status_at = p.status_at; } }
    return out;
  };
  /** the engine's form: the site model with our published pages in it (SM.withPages); marked so a second call adds nothing new */
  const siteModel = (model, logs, ladders, o) => {
    if (!model || typeof model !== 'object') return model;
    const own = ownPages(logs, ladders, { domain: model.domain, ...(o || {}) }).filter(p => p.kind === 'published');
    const more = own.map(p => ({ url: p.url, title: p.title, h1: p.h1, source: 'ours', http_status: p.http_status, status_at: p.status_at }));
    const merged = (typeof SM === 'object' && SM && typeof SM.withPages === 'function') ? SM.withPages(model, more) : { ...model, pages: sitePages(model.pages, logs, ladders, o) };
    return { ...merged, site_pages: 'inventory+ours', own_pages_n: Math.max(Number(model.own_pages_n) || 0, own.length) };
  };

  /** is this address a live page of the site? ctx: { pages, logs, ladders } -> { live: true | false | null, ok, by, http_status, status_at }.
   *  true: the inventory read it 2xx, or our publish is newer than any other reading; false: its last reading is a redirect or gone (404 /
   *  410) and nothing of ours is newer; null: never read (a sitemap page: ok, it counts as live), or nothing knows it (ok false). */
  const liveOf = (url, ctx) => {
    const c = ctx || {}; const k = key(url); const none = { live: null, ok: false, by: '', http_status: 0, status_at: '' };
    if (!k) return none;
    const inv = arr(c.pages).find(p => key(p.url) === k) || null;
    let oursAt = '', oursBy = '';
    for (const l of arr(c.logs)) if (low(l.status) === 'published' && key(l.published_url) === k && S(l.published_at) >= oursAt) { oursAt = S(l.published_at); oursBy = 'content_log'; }
    if (!oursBy) for (const r of arr(c.ladders)) if (low(r.status) === 'published' && key(r.target_url) === k) { oursBy = 'ladder'; break; }
    const st = inv ? status(inv) : 0; const sa = inv ? S(inv.status_at) : '';
    if (inv && goneSt(st)) return oursBy && oursAt && oursAt > sa ? { live: true, ok: true, by: oursBy, http_status: 200, status_at: oursAt } : { live: false, ok: false, by: 'inventory', http_status: st, status_at: sa };
    if (inv && st >= 200 && st < 300) return { live: true, ok: true, by: oursBy && !(sa > oursAt) ? oursBy : 'inventory', http_status: st, status_at: sa };
    if (oursBy) return { live: true, ok: true, by: oursBy, http_status: 200, status_at: oursAt };
    if (inv) return { live: null, ok: true, by: S(inv.source) || 'sitemap', http_status: 0, status_at: sa };
    return none;
  };
  /** a "-2" / "-copy" / "-old" copy of another LIVE page of the site -> the original's full address, or '' */
  const copyOf = (url, pages) => { const known = (Array.isArray(pages) ? pages : []).map(p => (typeof p === 'string' ? { url: p } : p)).filter(p => p && typeof p === 'object' && !goneSt(status(p))).map(p => ({ url: S(p.url), title: S(p.title || p.h1) }));
    const c = LRU.copyOf(url, known); return c ? abs(c, url) : ''; };
  /** the page an improvement was meant for (the publish side, E2): the content log's existing page, the ladder row's improves_url (or, on a row
   *  from before the column, the page its target_why names), else the address of a ladder row that says the page exists. A merged row improves
   *  nothing; the two ladder answers apply only when the run did not plan the page at ANOTHER address (its planned_slug, kept since 11-16,
   *  is not the address's last segment): a page the person deliberately wrote as a separate page (PLAN D1 choice 'new') is never "an update
   *  of" the ladder page (CR23 integration: E1's improvesRow + E2's guards, HANDOFF_E2 "SP merge") */
  const isUrl = (u) => /^https?:\/\/[^\s]+$/i.test(S(u));
  const lastSeg = (u) => { const p = S(u).replace(/^https?:\/\/[^\/]+/i, '').replace(/[?#].*$/, '').split('/').filter(Boolean); return p.length ? low(p[p.length - 1]) : ''; };
  const plannedElsewhere = (log, url) => { const ps = lastSeg('/' + S((log || {}).planned_slug)); return !!ps && !!lastSeg(url) && ps !== lastSeg(url); };
  const improvesOf = (log, ladder) => {
    const l = log || {}, r = ladder || {};
    const named = S(l.existing_page_url); if (isUrl(named)) return named;
    if (!ladder || low(r.status) === 'merged') return '';
    const imp = improvesRow(r); if (isUrl(imp) && !plannedElsewhere(log, imp)) return imp;
    const tgt = S(r.target_url); if (yes(r.page_exists) && isUrl(tgt) && !plannedElsewhere(log, tgt)) return tgt;
    return '';
  };
  /** the ladder row of a run: ladder id + keyword (the same search in the row's own market, else the website's: REVIEW_ENGINE H5), else ladder
   *  id + rung 4 for a main-page run */
  const rowFor = (ladders, ladder_id, keyword, rung, market) => { const id = S(ladder_id); if (!id) return null; const rows = arr(ladders).filter(r => S(r.ladder_id) === id);
    return rows.find(r => low(r.keyword) === low(keyword)) || rows.find(r => LRU.sameSearch(r.keyword, keyword, S(r.country) || S(market))) || (Number(rung) === 4 ? rows.find(r => Number(r.rung) === 4) : null) || null; };
  /** our own live published pages of the same search (newest first), the addresses in `skip` left out */
  const sameSearchOwn = (keyword, o) => { const x = o || {}; const skip = new Set((Array.isArray(x.skip) ? x.skip : []).map(key).filter(Boolean)); const ctx = { pages: x.pages, logs: x.logs, ladders: x.ladders };
    return ownPages(x.logs, x.ladders, x).filter(p => p.kind === 'published' && !skip.has(key(p.url)) && !isHome(p.url) && !otherMarket(p.market, x.market)
      && same(keyword, p.keyword, { ...x, market: p.market || x.market }) && liveOf(p.url, ctx).live !== false && !copyOf(p.url, x.pages)); };
  /** a new page's own address when the ladder's planned one is a live page (a person chose a separate page) */
  const newAddress = (home, keyword, near, pages) => { const h = S(home) || hostOf(near); const slash = /\/$/.test(S(near)); const f = LRU.folderOf(near) || '';
    const taken = new Set(arr(pages).map(p => key(p.url))); for (const k of [keyword, keyword + ' guide', keyword + ' overview']) { const u = LRU.plannedUrl(h, k, slash, f); if (u && !taken.has(key(u))) return u; } return ''; };

  // ---- D11: the same search, second signal (stored results pages only) ----
  /** rows: stored readings { keyword, checked_at, top: [url | { p, u }] } (the caller reads the Rank Tracker's stored top 10 through its own
   *  kit, which refuses a reading stored with Google's redirect links); o.since: ISO, older readings are ignored (the caller passes 30
   *  days back) -> { '<words key>': [top 7 address keys] }, the newest reading of each search */
  const serpIndex = (rows, o) => { const since = S((o || {}).since); const best = {};
    for (const r of arr(rows)) { const k = LRU.wordsKey(r.keyword); if (!k || !Array.isArray(r.top) || (since && S(r.checked_at) && S(r.checked_at) < since)) continue;
      const urls = r.top.map((t, i) => (t && typeof t === 'object') ? { p: Number(t.p) || i + 1, k: key(t.u) } : { p: i + 1, k: key(t) })
        .filter(t => t.k && !/(^|\.)google\./.test(t.k.split('/')[0])).sort((a, b) => a.p - b.p).slice(0, 7).map(t => t.k);
      if (urls.length < 3) continue;
      if (!best[k] || S(r.checked_at) > best[k].at) best[k] = { at: S(r.checked_at), urls }; }
    const out = {}; for (const k of Object.keys(best)) out[k] = best[k].urls; return out; };
  /** both searches were read and share 3 or more of their top 7 results (the ladder's own 40% cluster rule) */
  // CR26 U1 (PLAN O2): the results part of the one same-search decision (LRU.searchSame), the same answer as before
  const serpSame = (a, b, idx) => LRU.searchSame(a, b, { serps: idx || {}, exact: false }).by === 'results';
  /** one search: the words (market words of the site's own country ignored), else the stored results pages. o: { market, serps } */
  const same = (a, b, o) => LRU.sameSearch(a, b, (o || {}).market) || serpSame(a, b, (o || {}).serps);
  const splitList = (v) => (Array.isArray(v) ? v : S(v).split(',')).map(S).filter(Boolean);
  /** D9: the search a page belongs to. o: { ladders, logs, market } -> { search, also: [keywords that may refresh it too], ladder_id, rung, source:
   *  'ladder' | 'content_log', url } | null. A ladder row holds its target (published, or the page exists) unless merged away; the main page
   *  (rung 4) first; the rows merged into it and the supporting keywords count as its searches. Else the content-log page FIRST published
   *  there for a search of its own (a later refresh does not make the page that keyword's). */
  const ownerOf = (url, o) => { const x = o || {}; const k = key(url); if (!k || isHome(url)) return null; const arch = archivedOf(x.settings);   // REVIEW_ENGINE L2: the home page belongs to no one search
    // a row holds its address, and the page it improves while that improvement is still to be written (CR23 fix round, ADDENDUM 3 K3: once
    // the row's page is live at its own address, the page it was meant to improve is either merged into it or kept as a page of its own by
    // SP.consolidation, never still "the ladder's page"); an archived ladder holds nothing
    const rows = arr(x.ladders).filter(r => S(r.keyword) && !arch.has(S(r.ladder_id)) && (key(r.target_url) === k || (low(r.status) !== 'published' && key(improvesRow(r)) === k)));
    const holders = rows.filter(r => !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists)))
      .sort((a, b) => (Number(b.rung) === 4) - (Number(a.rung) === 4) || (Number(a.page_no) || 99) - (Number(b.page_no) || 99));
    if (holders.length) { const h = holders[0];
      const also = [...new Set([...rows.filter(r => r !== h && !['set_aside', 'stopped', 'failed', 'refused', 'deleted'].includes(low(r.status))).map(r => S(r.keyword)), ...rows.flatMap(r => splitList(r.supporting))])].filter(w => low(w) !== low(h.keyword));
      return { url: S(url), search: S(h.keyword), also, supporting: splitList(h.supporting), ladder_id: S(h.ladder_id), rung: Number(h.rung) || 0, source: 'ladder', market: S(h.country) }; }
    const first = arr(x.logs).filter(l => low(l.status) === 'published' && key(l.published_url) === k && ownPublish(l) && S(l.keyword)).sort((a, b) => S(a.published_at).localeCompare(S(b.published_at)))[0];
    return first ? { url: S(first.published_url), search: S(first.keyword), also: [], supporting: [], ladder_id: S(first.ladder_id), rung: Number(first.rung) || 0, source: 'content_log', market: '' } : null; };
  /** the sources whose keyword is a question asked ABOUT a page's subject (AI answers, AI refreshes, AI ranking): only they may use the
   *  question rule below (REVIEW_ENGINE H3: a striking / decay / trend query that merely contains the head words is another search) */
  const isAiSource = (src) => /^(ai|ai_answer|ai_refresh|air|ai_rank|question)$/.test(low(src));
  /** D9 (CR23 fix round R2: the ONE ownership check, called by every writer): may a run for `keyword` rewrite `url`? o: { ladders, logs,
   *  market, serps, settings, source ('ai' / 'ai_answer' / 'ai_refresh' / 'air' for an AI question; anything else is a search) }
   *  -> { ok, owner, why, how } */
  const mayRefresh = (url, keyword, o) => { const x = { ...(o || {}) }; const ow = ownerOf(url, x);
    if (!ow) return { ok: true, owner: null, why: '', how: 'no_owner' };
    if (otherMarket(ow.market, x.market)) return { ok: false, owner: ow, how: 'other_market',
      why: 'it would rewrite your page ' + pathText(url) + ' for "' + ow.search + '" in ' + (LRU.countryName(isoM(ow.market)) || S(ow.market)) + ', another market, so "' + S(keyword) + '" gets a page of its own instead' };
    if (ow.market) x.market = ow.market;   // the row's own market decides its search words
    if (same(keyword, ow.search, x)) return { ok: true, owner: ow, why: '', how: 'same_search' };
    if (ow.also.some(w => same(keyword, w, x))) return { ok: true, owner: ow, why: '', how: 'supporting' };
    // a search (an AI question) that carries every word of the owner's search (two topic words or more), in the owner's market: it is asked
    // ABOUT the page's own subject ("ai project engagement models" on the page for "engagement models"); "evergreen erp cloud dynamics 365"
    // lacks "system" of "dynamics 365 erp system", so it is another search
    if (isAiSource(x.source) && (LRU.questionPage(keyword, { keyword: ow.search, rung: ow.rung }, x.market) || LRU.coversHead(keyword, ow.search, x.market))) return { ok: true, owner: ow, why: '', how: 'question' };
    return { ok: false, owner: ow, how: 'other_search',
      why: 'it would rewrite your page ' + pathText(url) + ' for "' + ow.search + '"' + (ow.source === 'ladder' ? ' (' + (ow.rung === 4 ? 'the main page' : 'a page') + ' of your keyword ladder)' : '') + ', so "' + S(keyword) + '" gets a page of its own instead' }; };

  // ---- CR23 fix round (PLAN ADDENDUM 3, K0-K4): ONE kept-page rule and ONE consolidation, for the engine and the app ----
  // Production 2026-11-24: the engine kept the page an improvement was MEANT for (E1) while the publish check kept the address it landed on
  // (E2) and the app turned every improvement round because the new page had no impressions yet (A2): three directions for one pair of
  // pages, a step that flipped every cycle, and once a redirect loop. Now every reader asks this function, and it decides over the WHOLE group
  // of a search's pages at once (never pair by pair, never appended to an earlier answer), so the same rows give the same answer every cycle:
  //   K0 the home page is never redirected and never receives another page's text; an "improvement of the home page" published at another
  //      address is a page of its own (no pair);
  //   K1 a copy (-2 / -copy / -old of a live page) always goes into its original (which takes the improved text when the copy holds it);
  //   K2 our pages and the client's pages that answer ONE search (D2 words, D11 stored results pages) keep ONE: the page Google shows most
  //      (impressions in 28 days), then an indexed page over one that is not, then the ladder's planned / improved page, then the older page;
  //      every other page of the group goes into it. Pages of different searches are never paired. A page answers a search when a ladder row
  //      holds it for that search (published, or the page exists) or we published it for that search; the page an improvement was MEANT for
  //      is not thereby in the improvement's group (that is K3);
  //   K3 an improvement published at another address (X meant, Y live) follows the client's move X -> Y unless Y is itself a page merged into a
  //      stronger page of its search (then the K2 answer wins and X -> Y is dropped: never into a page that is itself being redirected, never a
  //      chain), Y is a copy (K1), or X is the page kept for a search of its own;
  //   K4 a pair already done (our check found the 301, a row's done_at, a redirect a publish check read) stays done: its old address is no page
  //      any more, so stale inventory data never reverses or reopens it.
  const jsonArr = (v) => { if (Array.isArray(v)) return v; try { const a = JSON.parse(S(v) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  /** the measures of each address: impressions in 28 days (null: not measured) and indexed (true / false / null), from the inventory rows
   *  (impressions; indexed when a row says), index rows (impressions_28d, state) and o.metrics [{ url, impressions, indexed }] */
  const measuresOf = (o) => { const m = new Map();
    const put = (u, imp, idx) => { const k = key(u); if (!k) return; const was = m.get(k) || { imp: null, indexed: null };
      const n = (imp === '' || imp == null || !Number.isFinite(Number(imp))) ? null : Number(imp);
      m.set(k, { imp: n == null ? was.imp : Math.max(was.imp == null ? 0 : was.imp, n), indexed: idx == null ? was.indexed : (was.indexed === true || idx === true) }); };
    // a site-model page carries its Search Console queries, not the page's total: their impressions add up to it
    const qImp = (p) => { const q = Array.isArray(p.queries) ? p.queries : jsonArr(p.queries_json); return q.length ? q.reduce((n, z) => n + (Number((z || {}).impressions) || 0), 0) : null; };
    for (const p of arr(o.pages)) put(p.url, p.impressions != null && p.impressions !== '' ? p.impressions : qImp(p), p.indexed == null || p.indexed === '' ? null : yes(p.indexed));
    for (const r of arr(o.index)) put(r.url, r.impressions_28d, S(r.state) ? S(r.state) === 'indexed' : null);
    for (const r of arr(o.metrics)) put(r.url, r.impressions, r.indexed == null || r.indexed === '' ? null : yes(r.indexed));
    return m; };
  /** "your page /x already answers this search" (Ladder_Plan.js target_why) on a row from before improves_url */
  const ANSWERS_RE = /your page (\/[^\s,;:"]*) already answers this search/i;
  /** o: { pages (the inventory: url, title, http_status, impressions), logs (content log), ladders (ladder rows), settings (archived ladders own
   *  nothing), market, serps, index (seo_index_pages rows), metrics, done ([{ from, to }] pairs our own check found done), involve (addresses
   *  whose copies count too), domain, home }
   *  -> { pairs: [{ from, to, kind: 'copy' | 'same_search' | 'improved_elsewhere' | 'moved', keyword, at, why, also?, improved? }] (open, newest first),
   *       done: [{ from, to, kind, keyword, at, done: true }], kept: [addresses kept for a search of several pages], final(url) (where an
   *       address ends up: itself when it is kept or paired with nothing) } */
  const consolidation = (o) => {
    const x = o || {}; const mk = S(x.market); const dom = bare(x.domain); const arch = archivedOf(x.settings);
    const lads = arr(x.ladders).filter(r => !arch.has(S(r.ladder_id))); const logs = arr(x.logs);
    const pages = sitePages(arr(x.pages), logs, lads, x); const ctx = { pages, logs, ladders: lads };
    const M = measuresOf({ pages: arr(x.pages), index: x.index, metrics: x.metrics });
    // K4: done pairs (the step's own check, a ladder row's done_at)
    const done = []; const doneFrom = new Set();
    const addDone = (d, kw) => { const f = S(d.from), t = S(d.to); if (!f || !t || key(f) === key(t) || doneFrom.has(key(f))) return; doneFrom.add(key(f)); done.push({ from: f, to: t, kind: S(d.kind) || 'improved_elsewhere', keyword: S(d.keyword) || S(kw), at: S(d.at || d.done_at), done: true }); };
    for (const d of arr(x.done)) addDone(d, '');
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && typeof c === 'object' && S(c.done_at)) addDone(c, r.keyword);
    const live = (u) => { const k = key(u); return !!k && !doneFrom.has(k) && !isHome(u) && onSite(u, dom) && liveOf(u, ctx).live !== false; };
    const known = pages.filter(p => !goneSt(status(p))).map(p => ({ url: S(p.url), title: S(p.title || p.h1) }));
    const origOf = (u) => { const c = LRU.copyOf(u, known); const a = c ? abs(c, u) : ''; return a && key(a) !== key(u) && live(a) ? a : ''; };
    // the searches each address answers by our records
    const F = new Map();
    const fact = (u) => { const k = key(u); let f = F.get(k); if (!f) { f = { url: S(u), k, searches: [], ours: false, at: '' }; F.set(k, f); } return f; };
    const addSearch = (f, kw, market, byLadder) => { if (!S(kw)) return; const was = f.searches.find(z => low(z.kw) === low(kw) && z.market === S(market));
      if (was) { was.ladder = was.ladder || !!byLadder; return; } f.searches.push({ kw: S(kw), market: S(market), ladder: !!byLadder }); };
    // a content-log page's market: its ladder's own country (a Pakistan ladder's page is a Pakistan search), else the website's
    const ladMarket = new Map(); for (const r of lads) if (S(r.ladder_id) && S(r.country) && !ladMarket.has(S(r.ladder_id))) ladMarket.set(S(r.ladder_id), S(r.country));
    for (const l of logs) if (low(l.status) === 'published' && S(l.published_url) && S(l.keyword)) { const f = fact(l.published_url); f.ours = true; addSearch(f, l.keyword, ladMarket.get(S(l.ladder_id)) || mk, false);
      const t = S(l.published_at); if (t && (!f.at || t < f.at)) f.at = t; }
    for (const r of lads) if (S(r.target_url) && S(r.keyword) && !BAD_ROW.includes(low(r.status)) && (low(r.status) === 'published' || yes(r.page_exists))) {
      const f = fact(r.target_url); if (low(r.status) === 'published') f.ours = true; addSearch(f, r.keyword, S(r.country) || mk, true); }
    // a pair a ladder row stored as "the same search" (a page a publish check found by its title, say) keeps both pages in the row's search, so
    // every reader that has the rows sees the same group; o.also: [{ url, keyword }] pages a caller found answer a search (the same use)
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && S(c.kind) === 'same_search' && !S(c.done_at) && S(r.keyword)) for (const u of [c.from, c.to]) if (isUrl(u)) addSearch(fact(u), r.keyword, S(r.country) || mk, true);
    for (const a0 of arr(x.also)) if (isUrl(a0.url) && S(a0.keyword)) addSearch(fact(a0.url), a0.keyword, S(a0.market) || mk, false);
    // CR26 final round (REVIEW_VERIFY N3, owner decision L9): a pair the client chose to keep as two pages ("Keep it as a separate page" on the
    // publish check: the content-log row of the new page records kept_separate_from = the page it stands beside) is never paired by this rule,
    // now or later: no same-search step and no "improved elsewhere" move between the two (a copy address can never be kept: it is refused)
    const sepPair = new Set(); for (const l of logs) { const a = S(l.published_url), b = S(l.kept_separate_from); if (isUrl(a) && isUrl(b) && key(a) !== key(b)) { sepPair.add(key(a) + '|' + key(b)); sepPair.add(key(b) + '|' + key(a)); } }
    const keptApart = (u, v) => sepPair.has(key(u) + '|' + key(v));
    const sameS = (a, b) => !otherMarket(a.market, b.market) && same(a.kw, b.kw, { market: S(a.market) || S(b.market) || mk, serps: x.serps });
    const shares = (f, g) => f.searches.some(a => g.searches.some(b => sameS(a, b)));
    // the ladder's planned / improved pages (K2's third criterion) and every address the decision touches (K1's copies)
    const planned = new Set(); for (const r of lads) if (!BAD_ROW.includes(low(r.status))) { if (S(r.target_url)) planned.add(key(r.target_url)); const iu = improvesRow(r); if (iu) planned.add(key(iu)); }
    const impOf = (u) => { const v = (M.get(key(u)) || {}).imp; return v == null ? 0 : v; };
    const idxOf = (u) => ((M.get(key(u)) || {}).indexed === true ? 1 : 0);
    const ageOf = (u) => { const f = F.get(key(u)); return f && f.ours ? (f.at || '9') : ''; };   // a page that is not ours was there before ours
    /** why `keep` is kept over `other`, in plain words (the first criterion of K2 that tells them apart) */
    const reasonOf = (keep, other) => impOf(keep.url) !== impOf(other.url) ? 'Google shows it more (' + impOf(keep.url) + ' impressions in 28 days, ' + impOf(other.url) + ' for ' + pathText(other.url) + ')'
      : idxOf(keep.url) !== idxOf(other.url) ? 'Google has it in search and not ' + pathText(other.url)
      : planned.has(key(keep.url)) !== planned.has(key(other.url)) ? 'it is the page your keyword ladder plans for this search' : 'it is the older page';
    const order = (a, b) => (impOf(b.url) - impOf(a.url)) || (idxOf(b.url) - idxOf(a.url)) || ((planned.has(key(b.url)) ? 1 : 0) - (planned.has(key(a.url)) ? 1 : 0)) || cmp(ageOf(a.url), ageOf(b.url)) || cmp(key(a.url), key(b.url));
    // K3's facts: improvements published at another address than the page they were meant for
    const events = [];
    const ev = (from, to, kw, at, kind) => { const f = abs(from, to); if (!S(f) || !S(to) || key(f) === key(to) || isHome(f) || isHome(to)) return; events.push({ from: f, to: S(to), kw: S(kw), at: S(at), kind: kind || 'improved_elsewhere' }); };
    for (const l of logs) if (low(l.status) === 'published' && S(l.published_url)) { const pub = S(l.published_url); const ex = S(l.existing_page_url);
      if (isUrl(ex)) { if (key(ex) !== key(pub)) ev(ex, pub, l.keyword, l.published_at); continue; }
      const slug = low(l.planned_slug).replace(/^\/+|\/+$/g, ''); if (!slug || slug.indexOf('/') >= 0 || lastSeg(pub) === slug) continue;
      const host = hostOf(pub); const fo = (LRU.pathOf(pub) || '').replace(/\/+$/, '').replace(/\/[^\/]*$/, '');
      const opts = [...new Set([fo ? host + fo + '/' + slug : '', host + '/' + slug].filter(Boolean))];
      const xa = opts.find(u => arr(x.pages).some(p => key(p.url) === key(u)) && live(u)); if (xa) ev(xa, pub, l.keyword, l.published_at); }
    for (const r of lads) if (low(r.status) === 'published' && !S(r.improves_url) && yes(r.page_exists) && isUrl(r.target_url)) { const m = S(r.target_why).match(ANSWERS_RE); if (m) ev(hostOf(r.target_url) + m[1], S(r.target_url), r.keyword, ''); }
    // the structured form a publish writes when it followed the client's move: improves_url = moved_from = the page meant, target = where it went live
    for (const r of lads) if (low(r.status) === 'published' && isUrl(r.improves_url) && key(r.improves_url) === key(r.moved_from) && isUrl(r.target_url)) ev(S(r.improves_url), S(r.target_url), r.keyword, S(r.updatedAt));
    for (const r of lads) for (const c of jsonArr(r.consolidate_json)) if (c && S(c.kind) === 'improved_elsewhere' && !S(c.done_at)) ev(S(c.from), S(c.to), r.keyword, S(c.raised_at));
    // a ladder's main page that moved off an address (Ladder_Rows.js "moved from <old>:", a blog address or a copy): the old address still opening is a move to make
    for (const r of lads) if (low(r.status) === 'published' && isUrl(r.target_url)) { const m = S(r.target_why).match(/^moved from (https?:\/\/[^\s:]+(?::\d+)?[^\s:]*):/i); if (m) ev(m[1], S(r.target_url), r.keyword, S(r.updatedAt), 'moved'); }
    events.sort((a, b) => cmp(b.at, a.at) || cmp(key(a.from), key(b.from)));
    const pairs = []; const pairOf = new Map(); const kept = new Set();
    const add = (p) => { if (pairOf.has(key(p.from))) return false; pairOf.set(key(p.from), p); pairs.push(p); return true; };
    // K2: the groups of one search (connected through shared searches), one kept page each; the rest of a group that shares no search with
    // the kept page is grouped again on its own
    const members = [...F.values()].filter(f => f.searches.length && live(f.url) && !origOf(f.url)).sort((a, b) => cmp(a.k, b.k));
    const comps = (list) => { const out = []; const seen = new Set();
      for (const f of list) { if (seen.has(f.k)) continue; const c = [f]; seen.add(f.k);
        for (let i = 0; i < c.length; i++) for (const g of list) if (!seen.has(g.k) && shares(c[i], g)) { seen.add(g.k); c.push(g); } out.push(c); }
      return out; };
    const work = comps(members);
    while (work.length) { const c = work.shift(); if (c.length < 2) continue;
      const keep = c.slice().sort(order)[0]; kept.add(keep.k);
      const into = c.filter(g => g !== keep && shares(g, keep) && !keptApart(g.url, keep.url));
      for (const g of into) { const sh = [...keep.searches.filter(a => g.searches.some(b => sameS(a, b))), ...g.searches.filter(a => keep.searches.some(b => sameS(a, b)))];
        const kw = (sh.find(z => z.ladder) || sh[0] || keep.searches[0]).kw;   // the ladder's words name the search
        add({ from: g.url, to: keep.url, kind: 'same_search', keyword: kw, at: [g.at, keep.at].sort().pop() || '', why: pathText(keep.url) + ' is kept: ' + reasonOf(keep, g) }); }
      const rest = c.filter(g => g !== keep && into.indexOf(g) < 0); if (rest.length > 1) work.push(...comps(rest)); }
    // K1: copies of the addresses this decision touches go into their originals
    const involved = new Set([...F.keys(), ...events.flatMap(e => [key(e.from), key(e.to)]), ...[...planned], ...arr(x.involve).map(u => key(typeof u === 'string' ? u : (u || {}).url))].filter(Boolean));
    for (const p of pages.slice().sort((a, b) => cmp(key(a.url), key(b.url)))) { const u = S(p.url); if (!live(u)) continue; const og = origOf(u); if (!og) continue;
      if (!involved.has(key(og)) && !involved.has(key(u))) continue;
      const fo = F.get(key(og)), fc = F.get(key(u)); const evK = events.find(e => [key(e.from), key(e.to)].some(k => k === key(og) || k === key(u)));
      const kw = ((fo && fo.searches[0]) || (fc && fc.searches[0]) || {}).kw || (evK ? evK.kw : '');
      const holds = !!(fc && fc.ours) || events.some(e => key(e.to) === key(u));
      // CR26 U1 (INV_B #6, devaicon.com 2026-11-26): the copy's text goes onto the original only when it was written for the original's OWN
      // search (SP.mayRefresh's same-search answer). devaicon's "-2" holds text written for "ai app development" (a new title and heading)
      // while /services/ai-app-development-companies is the page for "ai app development companies": putting that text there rewrites the
      // page for another search. Then the copy is only redirected, the original keeps its own title and heading, and only the sections that
      // fit its search move (other_text: the copy's search, keep_search: the original's).
      const copyKw = (() => { const ls = logs.filter(l => low(l.status) === 'published' && key(l.published_url) === key(u) && S(l.keyword)).sort((a, b) => S(b.published_at).localeCompare(S(a.published_at)));
        if (ls.length) return S(ls[0].keyword); const r0 = lads.find(r => key(r.target_url) === key(u) && S(r.keyword)); return r0 ? S(r0.keyword) : ''; })();
      const ow = holds && copyKw ? ownerOf(og, { ladders: lads, logs, market: mk, serps: x.serps, settings: x.settings }) : null;
      const forOrig = !ow || same(copyKw, ow.search, { market: S(ow.market) || mk, serps: x.serps });
      add({ from: u, to: og, kind: 'copy', keyword: kw, at: (fc && fc.at) || '', why: pathText(u) + ' is a copy of ' + pathText(og),
        ...(holds && forOrig ? { improved: true } : {}), ...(holds && !forOrig ? { other_text: copyKw, keep_search: ow.search } : {}) }); }
    // K3: an improvement published elsewhere follows the client's move, unless the K2 / K1 answer says otherwise
    for (const e of events) {
      if (pairOf.has(key(e.from)) || !live(e.from) || !live(e.to) || origOf(e.to) || kept.has(key(e.from)) || pairOf.has(key(e.to)) || keptApart(e.from, e.to)) continue;
      const fx = F.get(key(e.from)), fy = F.get(key(e.to));
      // the page meant answers a search of its own (another ladder row's page, our page for another search): never redirected for this one
      if (fx && fx.searches.length && !(fy && shares(fx, fy)) && !fx.searches.some(z => sameS(z, { kw: e.kw, market: '' }))) continue;
      add({ from: e.from, to: e.to, kind: e.kind, keyword: e.kw, at: e.at, why: e.kind === 'moved' ? 'the page moved from ' + pathText(e.from) + ' to ' + pathText(e.to) : 'the improved version of ' + pathText(e.from) + ' went live at ' + pathText(e.to) }); }
    // every old address points at the page finally kept (a copy whose original is itself merged goes straight to the kept page)
    const final = (u) => { let k = key(u), out = S(u); for (let i = 0; i < 10 && pairOf.has(k); i++) { const p = pairOf.get(k); out = p.to; k = key(p.to); } return out; };
    const open = pairs.map(p => { const to = final(p.to); return key(to) !== key(p.to) ? { ...p, to, also: [p.to] } : p; }).filter(p => key(p.from) !== key(p.to))
      .sort((a, b) => cmp(b.at, a.at) || cmp(key(a.from), key(b.from)));
    return { pairs: open, done, kept: [...kept].map(k => F.get(k).url), final };
  };
  /** K1 + K2 over addresses a caller already knows answer one search -> { keep, redirect: [{ from, why }], why } */
  const keptPage = (urls, o) => { const x = o || {}; const list = [...new Set(arr((urls || []).map(u => ({ url: S(typeof u === 'string' ? u : (u || {}).url) }))).map(u => u.url).filter(Boolean))];
    if (!list.length) return { keep: '', redirect: [], why: '' };
    const kw = S(x.keyword) || '__one_search__';
    const c = consolidation({ ...x, ladders: arr(x.ladders), logs: [...arr(x.logs), ...list.map(u => ({ keyword: kw, status: 'published', published_url: u, published_at: '' }))], involve: list });
    const fin = list.map(u => c.final(u)); const keep = fin.find((u, i) => key(u) === key(list[i])) || fin[0];
    const redirect = list.filter(u => key(u) !== key(keep)).map(u => { const p = c.pairs.find(q => key(q.from) === key(u)); return { from: u, why: p && p.kind === 'copy' ? 'a copy of ' + pathText(p.to) : 'the same search as ' + pathText(keep) }; });
    return { keep, redirect, why: list.length > 1 ? pathText(keep) + ' is kept: ' + (impKept(keep, x) ? 'Google shows it most' : 'the page this search keeps by our rule') : '' }; };
  const impKept = (u, o) => { const v = (measuresOf(o || {}).get(key(u)) || {}).imp; return v != null && v > 0; };

  /** THE page action. o: { keyword, market, home, domain, ladder_id, ladder_rung, ladder_target_url, existing_page_url, ladder_row, pages
   *  (the inventory, or SP.sitePages / SM.pages of siteModel), logs (content log), ladders (ladder rows), choice ('new' = a separate page
   *  chosen on purpose), moves ([{ from, to }], the site's permanent redirects), source ('ai' for an AI question run), settings, serps, index,
   *  metrics, done, automatic (true: a run no person started; only then may the page move to one stronger for this search, LR28 E) }
   *  -> { action: 'improve' | 'new', url (where the page is written), existing_url ('' for new), source ('named' | 'ladder' | 'own_page' | ''),
   *       live (liveOf of the address decided on), copies [{ url, of }], moved { from, to, why } | null, adopted { url, keyword, why } | null,
   *       consolidate [{ from, to, kind: 'copy' | 'same_search' | 'improved_elsewhere' }] (SP.consolidation's pairs that concern this page),
   *       owner_refused { url, search, why } | null, ladder_row (found or given), why (plain words) }
   *  CR23 fix round: the page decided on is the one SP.consolidation keeps for the search (ADDENDUM 3), and every candidate (named, the
   *  ladder's, adopted) goes through SP.mayRefresh (REVIEW_ENGINE H2): a page another search owns is never rewritten, the run writes a page of
   *  its own and says why. */
  const pageAction = (o) => {
    const x = o || {}; const kw = S(x.keyword); const mk = S(x.market);
    const logs = arr(x.logs), lads = arr(x.ladders);
    const pages = sitePages(arr(x.pages), logs, lads, x);
    const ctx = { pages, logs, ladders: lads };
    const row = (x.ladder_row && typeof x.ladder_row === 'object') ? x.ladder_row : rowFor(lads, x.ladder_id, kw, x.ladder_rung, mk);
    const T = S(x.ladder_target_url) || S(row && row.target_url);
    const named = S(x.existing_page_url); const choiceNew = low(x.choice) === 'new';
    const X0 = !named && row ? improvesRow(row) : '';
    const cons = consolidation({ ...x, pages: arr(x.pages), logs, ladders: lads, involve: [named, T, X0].filter(Boolean) });
    const ownO = { ladders: lads, logs, market: mk, serps: x.serps, settings: x.settings, source: S(x.source) };
    const origOf = (u) => { const c = copyOf(u, pages); return c && liveOf(c, ctx).live !== false ? c : ''; };
    let improve = '', source = '', moved = null, why = '';
    if (named) {
      const orig = origOf(named); improve = orig || named; source = 'named';
      if (orig) moved = { from: named, to: orig, why: pathText(named) + ' is a copy of ' + pathText(orig) + ': the original page is improved and the copy should point to it' };
      why = moved ? moved.why : 'the page you named, ' + pathText(named) + ', is improved';
    } else if (T && !isHome(T)) {
      // the ladder's page: its own address when it is a live page (or the row says it exists); a copy improves its original; a page that moved
      // permanently improves its destination; else (its address is not live) the page the row was planned to improve, when that is live
      const lv = liveOf(T, ctx); const exists = !!row && yes(row.page_exists) && key(row.target_url) === key(T);
      const orig = origOf(T);
      const mv = lv.live === false ? arr(x.moves).find(m => key(m.from) === key(T) && hostOf(m.to) && bare(hostOf(m.to)) === bare(hostOf(T)) && liveOf(m.to, ctx).live !== false) : null;
      if (orig) { improve = orig; source = 'ladder'; moved = { from: T, to: orig, why: pathText(T) + ' is a copy of ' + pathText(orig) + ', a page your website already has: the original is improved, never the copy' }; why = moved.why; }
      else if (lv.live === true || (lv.live === null && (lv.ok || exists))) { improve = T; source = 'ladder'; why = 'your page ' + pathText(T) + ' already answers this search, so it is improved, not written again'; }
      else if (mv) { improve = S(mv.to); source = 'ladder'; moved = { from: T, to: improve, why: pathText(T) + ' now redirects to ' + pathText(improve) + ': that page is improved' }; why = moved.why; }
      else if (X0 && !isHome(X0) && key(X0) !== key(T) && liveOf(X0, ctx).live !== false) { const o2 = origOf(X0); improve = o2 || X0; source = 'ladder'; why = 'your page ' + pathText(improve) + ' already answers this search, so it is improved, not written again'; }
    } else if (X0 && !isHome(X0) && liveOf(X0, ctx).live !== false) { const o2 = origOf(X0); improve = o2 || X0; source = 'ladder'; why = 'your page ' + pathText(improve) + ' already answers this search, so it is improved, not written again'; }
    // rule 3 (ADOPT): our own published pages of the same search (the search each page belongs to, never a refresh's keyword: H2 a)
    const own = sameSearchOwn(kw, { ...x, pages, logs, ladders: lads, skip: [improve, T, X0] });
    let adopted = null;
    if (!improve && own.length) { const best = own.map(p => p.url).map(u => cons.final(u)).find(u => liveOf(u, ctx).live !== false) || own[0].url; const p = own.find(q => key(q.url) === key(best)) || own[0];
      adopted = { url: best, keyword: p.keyword, why: 'your page ' + pathText(best) + ' (written for "' + p.keyword + '") already answers this search, so it is improved rather than a second page written' }; }
    if (adopted && !choiceNew) { improve = adopted.url; source = 'own_page'; why = adopted.why; }
    // ADDENDUM 3: a page the consolidation merges into another page of its search improves that page (the kept one), never itself
    if (improve) { const f = cons.final(improve); if (key(f) !== key(improve) && liveOf(f, ctx).live !== false) { const pr = cons.pairs.find(p => key(p.from) === key(improve)) || {};
      moved = { from: improve, to: f, why: pr.kind === 'copy' ? pathText(improve) + ' is a copy of ' + pathText(f) + ': the original is improved, never the copy'
        : pathText(improve) + ' and ' + pathText(f) + ' answer the same search and ' + S(pr.why || (pathText(f) + ' is kept')) + ', so ' + pathText(f) + ' is improved' };
      why = moved.why; improve = f; } }
    // LR28 E (section 212, devaicon content logs 76 / 78 / 79): the page improved is the page that HOLDS the search by the one rule the last
    // check also asks (SP.searchHolder: the pages the title rule finds and this page; the page Google shows most first, then indexed, then the
    // ladder's planned page, the title words only as a tie-break; a page another search owns is never one). The cadence sent the folder page
    // /capabilities/open-edx-services (indexed, 22 impressions) and the last check held it against its child page (not indexed, 0
    // impressions) by title words: now both keep the folder page and the child is advice. When another page holds the search (a named
    // address that now redirects, an AI refresh of the home page, a page Google shows more), that page is improved at its own address.
    // Same rows, same answer, so the last check cannot contradict the plan. Without the DUP kit in scope (the app's copy) nothing changes.
    let search_page = null, search_holder = null;
    if (improve && !choiceNew && typeof DUP === 'object' && DUP && typeof DUP.targets === 'function') {
      const dt = DUP.targets(kw, arr(x.pages), { self: [T].filter(Boolean), self_aware: true, market: mk, max: 10 });
      search_holder = SP.searchHolder({ keyword: kw, improving: improve, targets: dt.targets, self: [T].filter(Boolean), pages: arr(x.pages), logs, ladders: lads, settings: x.settings, market: mk, serps: x.serps,
        index: x.index, metrics: x.metrics, source: S(x.source), domain: x.domain });
      const h = search_holder.keep;
      // REVIEW H2 (2026-11-28): the decision never changes under the client. A page a person named (Write now, the app, the form) and the
      // ladder's own page are kept, unless that page cannot be used (gone, redirected, a copy, the home page, another search's page: not a
      // candidate). Only a fully automatic run (cadence, tracker, AI ranking: o.automatic) moves to another page, and only when that page is
      // strictly stronger FOR THIS SEARCH (search_holder.above). The last check holds on the same rule, so the two still agree.
      const unusable = !search_holder.improving_candidate;
      const ladderOwn = !!T && key(T) === key(improve);
      const mayMove = unusable || (x.automatic === true && !ladderOwn && search_holder.above.some(c => key(c.url) === key(h)));
      if (h && mayMove && key(h) !== key(improve) && key(cons.final(h)) === key(h) && liveOf(h, ctx).live !== false) {
        search_page = { from: improve, to: S(h), why: pathText(h) + ' is your page for this search (' + (search_holder.keep_why || 'its title and address carry it') + '), so it is improved at its own address and ' + pathText(improve) + ' stays as it is' };
        why = search_page.why; improve = S(h); source = 'search_page'; } }
    // R2 / H2 b: the page decided on must belong to this search (or to no other)
    let owner_refused = null;
    if (improve && !choiceNew) { const mr = mayRefresh(improve, kw, ownO); if (!mr.ok) { owner_refused = { url: improve, search: mr.owner ? mr.owner.search : '', why: mr.why }; improve = ''; source = ''; moved = null; } }
    let url = improve || (T && !isHome(T) && liveOf(T, ctx).live !== true && !owner_refused ? T : '');
    let action = improve ? 'improve' : 'new';
    if (choiceNew && improve) { action = 'new'; const keep = improve; url = newAddress(x.home, kw, T || keep, pages);
      why = 'you chose a separate page' + (url ? ' at ' + pathText(url) : '') + '; ' + pathText(keep) + ' stays as it is (two pages for one search compete, so consider pointing one to the other later)'; improve = ''; source = ''; }
    else if (owner_refused) { const near = T || owner_refused.url; const planned0 = T && !isHome(T) && liveOf(T, ctx).live !== true && key(T) !== key(owner_refused.url) ? T : '';
      url = planned0 || newAddress(x.home, kw, near, pages); why = owner_refused.why.replace(/^it would/, 'improving that page would') + (url ? ' (' + pathText(url) + ')' : ''); }
    else if (!improve) why = url ? 'a new page at ' + pathText(url) : 'a new page';
    const target = improve || url;
    // the consolidation steps that concern this page: the pages merged into it (copies first), and the page itself when it is a copy
    const consolidate = []; const seen = new Set();
    const push = (p) => { const k = key(p.from) + '>' + key(p.to); if (seen.has(k)) return; seen.add(k); consolidate.push({ from: S(p.from), to: S(p.to), kind: p.kind, ...(p.improved ? { improved: true } : {}), ...(p.other_text ? { other_text: p.other_text, keep_search: p.keep_search } : {}) }); };
    const keptT = target ? cons.final(target) : '';
    // the addresses this run is about: its own page, the ladder's address, the page it was meant for, and every page we published for this
    // search (a copy of one of them stays this row's step every cycle: devaicon row 53's "-2")
    const mineAll = ownPages(logs, lads, x).filter(p => p.kind === 'published' && same(kw, p.keyword, { market: p.market || mk, serps: x.serps })).map(p => p.url);
    const about = new Set([target, T, X0, named, moved && moved.from, ...mineAll].filter(Boolean).map(key));
    for (const p of cons.pairs.filter(p => p.kind === 'copy')) if ((target && key(p.to) === key(keptT)) || about.has(key(p.from))) push(p);
    for (const p of cons.pairs.filter(p => p.kind !== 'copy')) if ((target && key(p.to) === key(keptT)) || about.has(key(p.from))) push(p);
    // a separate page chosen on purpose keeps the advice about the page it stands beside
    if (choiceNew) for (const p of own) if (target && key(p.url) !== key(target)) push({ from: target, to: cons.final(p.url), kind: 'same_search' });
    const copies = consolidate.filter(c => c.kind === 'copy').map(c => ({ url: c.from, of: c.to }));
    return { action, url, existing_url: improve, source, live: target ? liveOf(target, ctx) : { live: null, ok: false, by: '', http_status: 0, status_at: '' }, copies, moved,
      adopted, consolidate, owner_refused, ladder_row: row ? { ladder_id: S(row.ladder_id), keyword: S(row.keyword), rung: Number(row.rung) || 0, target_url: S(row.target_url), page_exists: yes(row.page_exists), status: S(row.status) } : null,
      choice: choiceNew ? 'new' : '', search_page, search_holder: search_holder ? { keep: search_holder.keep, keep_why: search_holder.keep_why, below: search_holder.below.map(c => c.url), other_search: search_holder.other_search } : null, why };
  };
  /** one plain line per consolidation step, for a report */
  // CR26 U1 (INV_B #6): a copy holding text written for another search is only redirected; the original keeps its own title and heading
  const consolidateText = (c) => arr(c).map(s => s.kind === 'copy' ? (s.other_text
      ? pathText(s.from) + ' is a copy of ' + pathText(s.to) + ': redirect ' + pathText(s.from) + ' to ' + pathText(s.to) + ' (301). Keep the title and main heading of ' + pathText(s.to) + ' (its search is "' + S(s.keep_search) + '") and move only the sections that fit that search'
      : pathText(s.from) + ' is a copy of ' + pathText(s.to) + ': ' + (s.improved ? 'put its new text on ' + pathText(s.to) + ', then ' : '') + 'redirect it there (301) so one page answers the search')
    : s.kind === 'improved_elsewhere' ? 'the improved version of ' + pathText(s.from) + ' is live at ' + pathText(s.to) + ': redirect ' + pathText(s.from) + ' there (301) so one page answers the search'
    : pathText(s.from) + ' answers the same search as ' + pathText(s.to) + ': merge what it adds into ' + pathText(s.to) + ' and redirect it there (301)');
  // the app's names for the one same-search rule (LRU.sameSearch / LRU.marketKey, never a second copy) and the freshness the kit reads
  const FRESH_DAYS = 14;
  return { FRESH_DAYS, MARKET_WORDS: LRU.CFG.market_words, sameSearch: (a, b, market) => LRU.sameSearch(a, b, market), marketKey: (k, market) => LRU.marketKey(k, market), ownPages, sitePages, siteModel, liveOf, copyOf, improvesOf, rowFor, sameSearchOwn, pageAction, consolidateText, serpIndex, serpSame, same, ownerOf, mayRefresh, consolidation, keptPage, measuresOf, isAiSource };
})();

// ---- CR26 (2026-11-26, devaicon.com "the tool writes the page and after some time says we should improve it"; build section 207, contract C1) ----
// ONE settle rule for every path that advises or starts an improve / rewrite / refresh of a page. Production: the Rank Tracker told devaicon to
// "improve" /services/ai-development-companies 13 days after we published it (grade 100), and techand's ERP guide was offered for a paid refresh
// 7 days after our own striking refresh rewrote it. Four windows existed (28 / 60 / 90 days), keyed by keyword or by URL, and the rung step and
// the app's cards had none. The rule (owner decision O1):
//   a page changed by us or published (ANY keyword: the content log by address, a copy "-2" / "-copy" counted as its original, the address after
//   SP.consolidation when the caller passes it; an improvement the client published, seo_index_pages.improved_at) is SETTLING for at least
//   SETTLE.min_days (28) AND until Google crawled it after the change (seo_index_pages.last_crawl), at most SETTLE.max_days (56). With no index row
//   (Search Console not connected, a page the daily check has not read yet) the 28 days alone apply. A new version of the page that is written and
//   waiting to be published also holds it, until it is published or SETTLE.max_days after it was written (a run writing it right now: 12 hours).
//   A draft that failed its quality check (not_ready) never holds it: fixing that draft is the advice (O1 exception, CR26 fix round H1).
// While settling, no path advises or starts an improvement of that address; the card says until when, with the facts (days, indexed, last crawl,
// impressions, position, internal links in). The O1 exceptions: a broken / noindex / blocked page (the index row) and a draft that failed its
// quality check are answered here (never settling); a wrong market stays the caller's. Pure: the clock is ctx.now, no table, no network, no URL constructor.
// ctx: { logs (content log rows), ladders (ladder rows), index_rows (seo_index_pages rows), now (ISO or ms), consolidation (SP.consolidation's
// answer: its final() maps an address to the page kept), position (the page's position for its search, 0 = not in the top 50, optional) }
// -> { settling, until 'YYYY-MM-DD' | '' (only when not settling), since 'YYYY-MM-DD' | '', changed_by 'publish' | 'improve' | 'refresh_written' | '',
//      facts { days, indexed, last_crawl, impressions, position, links_in }, why, needs_fix 'broken' | 'noindex' | 'blocked' | '' (a page Google
//      cannot use as our last read after the change saw it: never settling), waiting { keyword, status, started_at, url } | null }
SP.SETTLE = { min_days: 28, max_days: 56, writing_hours: 12 };
SP.settle = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  const key = (u) => LRU.urlKey(u);
  const DAY = 864e5;
  const ts = (v) => { if (typeof v === 'number') return v; const t = Date.parse(S(v)); return Number.isFinite(t) ? t : NaN; };
  const iso = (t) => (Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : '');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const human = (t) => { const d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const finalOf = (u, c) => { const f = c && typeof c.final === 'function' ? S(c.final(S(u))) : ''; return f || S(u); };
  const settle = (url, ctx) => {
    const x = ctx || {}; const c = x.consolidation; const cfg = SP.SETTLE;
    const now = Number.isFinite(ts(x.now)) ? ts(x.now) : Date.now();
    const target = finalOf(url, c); const k = key(target);
    const facts = { days: null, indexed: null, last_crawl: '', impressions: null, position: num(x.position), links_in: null };
    const out = { settling: false, until: '', since: '', changed_by: '', facts, why: '', needs_fix: '', waiting: null };
    if (!k) return out;
    // CR26 fix round (REVIEW_ENGINE L3): a page's title, so "/x/phase-2" beside a different "/x/phase" is not a copy of it (LRU.copyOf's title test):
    // Index coverage's read of the page, else our own live / written title from the content log
    const titleOf = (u) => { const ku = key(u); if (!ku) return '';
      const r = arr(x.index_rows).find(r => key(r.url) === ku && S(r.title)); if (r) return S(r.title);
      const l = arr(x.logs).find(l => key(l.published_url) === ku && S(l.published_title || l.planned_title)); return l ? S(l.published_title || l.planned_title) : ''; };
    const selfOf = (u) => { const s = S(u); return !!s && (key(s) === k || key(finalOf(s, c)) === k); };
    const copyOfT = (u) => { const s = S(u); if (!s) return false; const og = LRU.copyOf(s, [{ url: target, title: titleOf(target) }, { url: s, title: titleOf(s) }]); return !!og && key(og) === k; };
    // the page itself: its own address, the address it ends up at, or a copy of it ("-2" of this page counts as this page, PLAN O1)
    const isPage = (u) => selfOf(u) || copyOfT(u);
    let at = NaN, by = '', atUrl = '';
    const take = (t, b, u) => { if (Number.isFinite(t) && t <= now + DAY && (!Number.isFinite(at) || t > at)) { at = t; by = b; atUrl = S(u); } };
    // CR26 fix round (REVIEW_ENGINE H1 / REVIEW_APP M1, owner decision): a new version waiting holds the page only while it can still go live:
    //   written   until it is published or SETTLE.max_days after it was written, whichever first (an abandoned draft never holds a page for ever);
    //   started / writing   the 12 hours a run takes;
    //   not_ready (the quality check failed) NEVER holds the page: it is an O1 exception, every path keeps its "fix the draft" advice.
    let wait = null;
    for (const l of arr(x.logs)) { const st = low(l.status);
      if (st === 'published' && isPage(l.published_url)) take(ts(l.published_at) || ts(l.started_at), S(l.existing_page_url) && isPage(l.existing_page_url) ? 'improve' : 'publish', l.published_url);
      else if (S(l.existing_page_url) && isPage(l.existing_page_url) && !S(l.published_url)) { const t = ts(l.started_at); if (!Number.isFinite(t) || t > now + DAY) continue;
        const end = st === 'written' ? t + cfg.max_days * DAY : ['started', 'writing'].includes(st) ? t + cfg.writing_hours * 36e5 : NaN;
        if (Number.isFinite(end) && now < end && (!wait || t > wait.t)) wait = { t, end, status: st, keyword: S(l.keyword), url: S(l.existing_page_url) }; } }
    for (const r of arr(x.ladders)) if (low(r.status) === 'published' && isPage(r.target_url)) take(ts(r.published_at), 'publish', r.target_url);
    // CR26 fix round (REVIEW_ENGINE M5): the facts are the page's OWN index row, never a copy's (a "-2" row would lend its state and its crawl)
    const idx = arr(x.index_rows).find(r => key(r.url) === k) || null;
    // the client's improvement (Index coverage improved_at) counts when it went live at this address or at a copy of it; one published at another
    // address (improved_to) is about that address (a home page update sent elsewhere is a page of its own)
    if (idx) { const to = S(idx.improved_to); if (!to || key(to) === k || (!!LRU.pathOf(target) && copyOfT(to))) take(ts(idx.improved_at), 'improve', to || target); }
    const crawl = idx ? ts(idx.last_crawl) : NaN;
    if (idx) { const st = low(idx.state); facts.indexed = st ? st === 'indexed' : null; facts.last_crawl = iso(crawl); facts.impressions = num(idx.impressions_28d);
      facts.links_in = low(idx.linked_by) === 'unread' ? null : num(idx.linked_n); }
    const hasIdx = !!idx && (!!S(idx.state) || Number.isFinite(crawl));
    // the words of the facts, one sentence each
    const google = () => { if (!idx) return '';
      const more = [Number.isFinite(crawl) ? 'last read on ' + human(crawl) : '', facts.impressions != null ? facts.impressions + ' impressions in 28 days' : ''].filter(Boolean).join(', ');
      const base = facts.indexed === true ? 'Google has it in search' : facts.indexed === false ? 'Google has not put it in search yet' : more ? 'Google knows it' : '';
      return base ? base + (more ? ' (' + more + ')' : '') + '.' : ''; };
    const posLine = () => (facts.position == null ? '' : facts.position === 0 ? 'It is not in the top 50 for its search yet.' : facts.position > 0 ? 'It is at position ' + facts.position + ' for its search.' : '');
    // CR26 fix round (REVIEW_ENGINE L1): Index coverage reads links from the home page and the page's parent only: say what was read
    const parentOf = () => { const p = LRU.pathOf(target); const i = p.lastIndexOf('/'); return i > 0 ? p.slice(0, i) : ''; };
    const linkLine = () => (facts.links_in !== 0 ? '' : (parentOf() ? 'Neither your home page nor ' + parentOf() + ' links to it yet' : 'Your home page does not link to it yet')
      + ': a link from your related pages is the step that helps now.');
    if (Number.isFinite(at)) facts.days = Math.max(0, Math.floor((now - at) / DAY));
    // CR26 fix round (REVIEW_ENGINE L2, O1 exception): a page Google cannot use as it is needs a fix, never "give Google time"
    // (only a read made after the last change counts: a page we published at an address that answered 404 the week before is not broken; a page
    // the client keeps out of Google on purpose, Index coverage's leave_out, is no fix to make)
    const readAt = idx ? ts(idx.fetch_at) : NaN;
    if (idx && low(idx.action) !== 'leave_out' && (!Number.isFinite(at) || (Number.isFinite(readAt) && readAt >= at))) { const hs = Number(idx.http_status) || 0;
      out.needs_fix = hs >= 400 ? 'broken' : S(idx.noindex) ? 'noindex' : low(idx.robots_ok) === 'no' ? 'blocked' : '';
      if (out.needs_fix) { out.since = Number.isFinite(at) ? iso(at) : ''; out.changed_by = Number.isFinite(at) ? by : '';
        out.why = (out.needs_fix === 'broken' ? 'This page answered ' + hs + ' when we last read it'
          : out.needs_fix === 'noindex' ? 'This page tells Google not to put it in search (noindex)' : 'Your robots.txt stops Google from reading this page')
          + ': fix that first. Waiting does not help a page Google cannot use.';
        return out; } }
    // a new version waiting to be published (newer than the last change) holds the page until it is live, or until its date
    if (wait && !(Number.isFinite(at) && at >= wait.t)) {
      const writing = wait.status !== 'written';
      out.settling = true; out.changed_by = 'refresh_written'; out.since = iso(wait.t); out.until = iso(wait.end);
      out.waiting = { keyword: wait.keyword, status: wait.status, started_at: iso(wait.t), url: wait.url };
      out.why = [(writing ? 'A new version of this page is being written now (started ' + human(wait.t) + ')' : 'A new version of this page was written on ' + human(wait.t) + ' and waits to be published at ' + (wait.url || target))
        + ', so nothing else changes the page before that version is live' + (writing ? '.' : ' (at most until ' + human(wait.end) + ').'), google(), posLine()].filter(Boolean).join(' ');
      return out; }
    if (!Number.isFinite(at)) { out.why = [google(), posLine()].filter(Boolean).join(' '); return out; }
    out.since = iso(at); out.changed_by = by;
    const minU = at + cfg.min_days * DAY, maxU = at + cfg.max_days * DAY;
    const crawledAfter = Number.isFinite(crawl) && crawl >= at;
    const untilT = (!hasIdx || crawledAfter) ? minU : (now < minU ? minU : maxU);
    out.settling = now < minU || (hasIdx && !crawledAfter && now < maxU);
    const ago = ' (' + facts.days + ' day' + (facts.days === 1 ? '' : 's') + ' ago).';
    // CR26 fix round (REVIEW_ENGINE M5): a version that went live at a copy address is said as such, never "this page was improved"
    const head = atUrl && !selfOf(atUrl) ? 'A new version of this page went live at ' + (LRU.pathOf(atUrl) || atUrl) + ' on ' + human(at) + ago
      : (by === 'publish' ? 'This page was published on ' : 'This page was improved on ') + human(at) + ago;
    const notRead = hasIdx && !crawledAfter ? 'Google has not read it since that change.' : '';
    if (out.settling) { out.until = iso(untilT);
      out.why = [head, google(), notRead, posLine(), linkLine(), 'Give Google time until ' + human(untilT) + ' before changing it' + (hasIdx && !crawledAfter && untilT === minU ? ' (longer if Google has not read it again by then, at most until ' + human(maxU) + ')' : '') + '.'].filter(Boolean).join(' '); }
    else out.why = [head, google(), posLine(), linkLine()].filter(Boolean).join(' ');
    return out; };
  return settle;
})();

// ---- CR26 U1 (client report 2026-11-26, devaicon.com I1; PLAN O3, contract C2): an improve run is delivered as a new version of ITS page ----
// Production (exec 16374, content log 73): the run decided "improve /services/ai-app-development-companies" (existing_page_url) but delivered
// the slug "ai-app-development", a new title and H1 written for "ai app development", files named ai-app-development.*, and a checklist that
// said "Keep the slug" and "Publish it at ...". Nothing said "replace that page's text". The client created a new page, the CMS made it
// ".../ai-app-development-companies-2", and the site had two pages for one search. The rule, one place for the engine and the app:
//   * an improve run keeps the page's address: its slug is the last segment of the improved page's path, never the keyword's;
//   * the title and H1 may be improved but keep the search the page belongs to (SP.ownerOf; the run's keyword when no search owns it);
//   * every delivered artifact says "This is a new version of <url>. Replace that page's text; do not create a new page."
// updateTarget(keyword, ctx) -> { url, path, slug, previous_title, previous_h1, owner_search } | null (null: a new page).
// ctx: { url (the page this run improves, as the run decided it), read: { title, h1 } (what this run read on the page), pages (the inventory),
//        logs (content log), ladders (ladder rows), settings, market, domain }
SP.UPDATE_LINE = (url) => 'This is a new version of ' + String(url || '').trim() + '. Replace that page\'s text; do not create a new page.';
SP.updateTarget = (keyword, ctx) => {
  const x = ctx || {}; const S = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const url = S(x.url); if (!/^https?:\/\/[^\s\/]+/i.test(url)) return null;
  const path = (url.replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '')) || '/';
  const segs = path.split('/').filter(Boolean); const slug = segs.length ? segs[segs.length - 1] : '';
  const k = LRU.urlKey(url); const rows = (v) => (Array.isArray(v) ? v : []).filter(r => r && typeof r === 'object');
  // the page as it is: what this run read on it first, else the inventory (with our own published pages in it: their live title / heading)
  const inv = SP.sitePages(rows(x.pages), rows(x.logs), rows(x.ladders), { domain: x.domain }).find(p => LRU.urlKey(p.url) === k) || {};
  const read = x.read && typeof x.read === 'object' ? x.read : {};
  const ow = SP.ownerOf(url, { ladders: rows(x.ladders), logs: rows(x.logs), settings: rows(x.settings), market: S(x.market) });
  return { url, path, slug, previous_title: S(read.title || inv.title).slice(0, 300), previous_h1: S(read.h1 || inv.h1).slice(0, 300), owner_search: S((ow && ow.search) || keyword) };
};
// does a title / main heading keep a search? (LRU.keepsSearch: one rule, also in Content QA, which carries the ladder rules kit)
SP.keepsSearch = (text, search, market) => LRU.keepsSearch(text, search, market);
// ---- LR28 E (2026-11-28, build section 212; devaicon.com Issues-4 #4, content logs 76 / 78 / 79): ONE answer to "which page holds this search" ----
// The plan (SP.pageAction) and the last check (Originality Check) asked two rules: the plan trusted the page it was sent to, the last check
// held any page whose title carried the search's words. Content log 79 improved the folder page /capabilities/open-edx-services (indexed,
// 22 impressions) and was held against its child page (not indexed, 0 impressions); 76 improved a page with 838 impressions and was held
// against one with 559; 78 was held against our guide written for ANOTHER search ("crm service provider in uae"). Now both ask this:
//   candidates: the pages the title rule finds (DUP.targets, handed in as `targets`) and the page being improved (`improving`); a page that
//               is gone, a copy, the home page, or a page another search owns (SP.mayRefresh: other_search / other_market) is not one;
//   order:      Google's evidence FOR THIS SEARCH (review H2): the impressions, then the clicks, then the best position of the page's own
//               Search Console queries that are this search; on a tie the page being improved wins (review H1), then the ladder's planned
//               page; the title words only break what is left, then the address.
// -> { keep, keep_why, candidates: [{ url, title, impressions, clicks, position, planned, plain, weighted, improving }], above: [pages
//      strictly stronger than `improving` for this search: the only ones that may hold it], below: [the rest: advice, never a hold],
//      other_search: [{ url, search }], improving_candidate (false: the page improved is home / gone / a copy / another search's page, and
//      the caller keeps its old rule: review M1) }. Pure; no DUP inside (the caller runs it).
// o: { keyword, improving, targets (DUP.targets(...).targets), self ([urls], the ladder's own page), pages, logs, ladders, settings, market,
//      serps, index, metrics, source, domain }
SP.searchHolder = (o) => {
  const x = o || {}; const S = (v) => String(v == null ? '' : v).trim();
  const arr = (v) => (Array.isArray(v) ? v : []).filter(r => r && typeof r === 'object');
  const key = (u) => LRU.urlKey(u); const kw = S(x.keyword); const mk = S(x.market);
  const isHome = (u) => /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?$/.test(LRU.pathOf(u));
  const pages = SP.sitePages(arr(x.pages), arr(x.logs), arr(x.ladders), { domain: x.domain });
  const ctx = { pages, logs: arr(x.logs), ladders: arr(x.ladders) };
  const own = { ladders: arr(x.ladders), logs: arr(x.logs), settings: arr(x.settings), market: mk, serps: x.serps, source: S(x.source) };
  const planned = new Set(); for (const r of arr(x.ladders)) { if (S(r.target_url)) planned.add(key(r.target_url)); if (S(r.improves_url)) planned.add(key(r.improves_url)); }
  for (const u of (Array.isArray(x.self) ? x.self : [])) if (S(u)) planned.add(key(u));
  // REVIEW H2 (2026-11-28): Google's evidence FOR THIS SEARCH, never the page's total: the Search Console queries of the page that are this
  // search (LRU.sameSearch, the market's own country words ignored) or carry every word of it of 3 letters or more (a plural counts)
  const toks = (t) => S(t).toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').split(' ').filter(w => w.length > 2);
  const mWords = new Set(((LRU.CFG.market_words || {})[S(mk).length === 2 ? S(mk).toUpperCase() : ''] || []).flatMap(w => toks(w)));
  const kwT = toks(kw).filter(w => !mWords.has(w));
  const hasW = (set, w) => set.has(w) || set.has(w + 's') || (w.endsWith('s') && set.has(w.slice(0, -1)));
  // re-review N1: the word cover needs two words or more left after the country words; with one word left ("crm" of "crm uae") only the
  // search itself counts (a query that is that word, the country words aside), never every query that contains it ("what is crm software")
  const isThis = (q) => { const t = S(q); if (!t) return false; if (LRU.sameSearch(t, kw, mk)) return true; const qt = toks(t).filter(w => !mWords.has(w));
    if (kwT.length >= 2) { const qs = new Set(qt); return kwT.every(w => hasW(qs, w)); }
    return kwT.length === 1 && qt.length === 1 && hasW(new Set(qt), kwT[0]); };
  const qOf = (p) => { if (Array.isArray(p.queries)) return p.queries; try { const a = JSON.parse(S(p.queries_json) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const stats = new Map();
  for (const p of arr(x.pages)) { const k = key(p.url); if (!k) continue; let imp = 0, clicks = 0, pos = 0;
    for (const q of qOf(p)) { if (!q || !isThis(q.query || q.keyword)) continue; imp += Number(q.impressions) || 0; clicks += Number(q.clicks) || 0; const ps = Number(q.position) || 0; if (ps > 0 && (!pos || ps < pos)) pos = ps; }
    const was = stats.get(k); if (!was || imp > was.imp || (imp === was.imp && clicks > was.clicks)) stats.set(k, { imp, clicks, pos }); }
  const st = (u) => stats.get(key(u)) || { imp: 0, clicks: 0, pos: 0 };
  const out = { keep: '', keep_why: '', candidates: [], above: [], below: [], other_search: [], improving_candidate: false };
  const seen = new Set(); const imK = key(x.improving);
  const add = (url, title, plain, weighted) => { const k = key(url); if (!k || seen.has(k)) return; seen.add(k);
    if (isHome(url) || SP.liveOf(url, ctx).live === false || SP.copyOf(url, pages)) return;
    // a page another search owns is not a page of this search, the page this run was sent to included (the plan then refuses it anyway: techand log 71)
    { const mr = SP.mayRefresh(url, kw, { ...own, market: mk }); if (!mr.ok && ['other_search', 'other_market'].includes(mr.how)) { out.other_search.push({ url: S(url), search: mr.owner ? S(mr.owner.search) : '' }); return; } }
    const g = st(url);
    out.candidates.push({ url: S(url), title: S(title), impressions: g.imp, clicks: g.clicks, position: g.pos, planned: planned.has(k), plain: Number(plain) || 0, weighted: Number(weighted) || 0, improving: k === imK }); };
  // REVIEW H1: the title rule's own entry for the page being improved is kept (targets first), the page alone only when the rule did not list it
  for (const t of arr(x.targets)) add(t.url, t.title, t.keyword_words_shared_pct, t.weighted_pct);
  if (S(x.improving)) add(x.improving, '', 0, 0);
  // order: impressions for this search, clicks for it, its best position (only when both have one); on a tie the page being improved wins
  // (REVIEW H1), then the ladder's planned page, then the title words, then the address
  const posK = (a, b) => (a.position > 0 && b.position > 0 ? a.position - b.position : 0);
  const order = (a, b) => (b.impressions - a.impressions) || (b.clicks - a.clicks) || posK(a, b) || ((b.improving ? 1 : 0) - (a.improving ? 1 : 0)) || ((b.planned ? 1 : 0) - (a.planned ? 1 : 0)) || (b.plain - a.plain) || (b.weighted - a.weighted) || (key(a.url) < key(b.url) ? -1 : key(a.url) > key(b.url) ? 1 : 0);
  out.candidates.sort(order);
  const k0 = out.candidates[0]; if (!k0) return out;
  out.keep = k0.url;
  const path = (u) => LRU.pathOf(u) || '/';
  const second = out.candidates[1];
  out.keep_why = !second ? '' : k0.impressions !== second.impressions ? 'Google shows it for this search: ' + k0.impressions + ' impressions in 28 days, ' + second.impressions + ' for ' + path(second.url)
    : k0.clicks !== second.clicks ? 'it gets the clicks for this search: ' + k0.clicks + ', ' + second.clicks + ' for ' + path(second.url)
    : posK(k0, second) ? 'it ranks higher for this search: position ' + Math.round(k0.position) + ', ' + Math.round(second.position) + ' for ' + path(second.url)
    : k0.improving ? 'it is the page this run improves, and no other page of yours does better for this search'
    : k0.planned !== second.planned ? 'it is the page your keyword ladder plans for this search' : 'its title and address carry the search';
  const at = out.candidates.findIndex(c => c.improving);
  out.improving_candidate = at >= 0;
  if (at >= 0) { out.above = out.candidates.slice(0, at); out.below = out.candidates.slice(at + 1); }
  return out;
};
// ---- results-page observations (2026-10-11, FIX_PLAN D26): an AI Overview (and every other SERP feature) is what ONE Google query showed at
// ONE moment — live, the ladder plan said "no AI Overview" and the page run minutes later "cites 11 domains". Inlined by the build
// (the SERP_OBS placeholder) into Analyze Competitor Pages (the digest the verdict reads), Build Keyword Strategy (stored vs live checks) and Build
// Ladder Report; the keyword report's row is patched by build_v4.py. Every text says WHEN it was seen ("seen in the check at 15:58 UTC on
// 2026-10-11") or "seen in N of M checks", and that AI Overviews vary between searches — never "there is no AI Overview".
// the time of a DataForSEO SERP answer (result datetime "2026-10-11 15:58:12 +00:00", else the task time, else now) as ISO
const serpSeenAt = (res) => {
  try {
    const t0 = ((res || {}).tasks || [])[0] || {}; const r0 = (t0.result || [])[0] || {};
    const raw = String(r0.datetime || t0.time || r0.check_url_time || '');
    const m = raw.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(?:Z|([+-]\d{2}):?(\d{2}))?/);
    if (m) { const d = new Date(m[1] + 'T' + m[2] + ':' + (m[3] || '00') + (m[4] ? m[4] + ':' + m[5] : 'Z')); if (!isNaN(d.getTime())) return d.toISOString(); }
  } catch (e) {}
  return new Date().toISOString();
};
// "15:58 UTC on 2026-10-11"
const obsClock = (iso) => { const d = iso ? new Date(iso) : null; if (!d || isNaN(d.getTime())) return 'an unknown time'; const z = d.toISOString(); return z.slice(11, 16) + ' UTC on ' + z.slice(0, 10); };
// obs: [{ seen: true | false | null, at: iso, source }] -> { count, seen, text }; null = that check could not read the results page (not counted)
const aioObserved = (obs) => {
  const known = (obs || []).filter(o => o && o.seen != null);
  if (!known.length) return { count: 0, seen: 0, text: 'unknown — the results page could not be read' };
  const seen = known.filter(o => o.seen);
  const one = (o) => (o.seen ? 'seen' : 'not seen') + ' in the check at ' + obsClock(o.at) + (o.source ? ' (' + o.source + ')' : '');
  if (known.length === 1) return { count: 1, seen: seen.length, text: one(known[0]) + ' — AI Overviews vary between searches, so this is one observation, not a fixed feature of the query' };
  return { count: known.length, seen: seen.length, text: 'seen in ' + seen.length + ' of ' + known.length + ' checks (' + known.map(one).join('; ') + ') — AI Overviews vary between searches' };
};
// ---- SERP-GOTO (2026-11-08, R5 L-1): the real site behind a Google results-page redirect (SU) ----
// Since about 2026-11-05 DataForSEO's LIVE Google organic SERP answers every organic and local-pack item with `domain: "google.com"`,
// `url: "https://google.com/goto?url=CAES..."` (an opaque token nobody can decode), `main_domain` / `relative_url` null and `links[].url`
// wrapped the same way. Google started serving /goto links in August; on 2026-11-02 DataForSEO wrote that Google now throttles how many
// of them can be resolved per results page, so "High priority and Live requests resolve about half" (live probes of 2026-11-08 resolved
// none of 50). Standard-priority tasks (task_post + task_get, about 80 s) still come back with every real URL.
//   Read as it comes, every reader took google.com for the site: the Rank Tracker never found the client (13 of 14 rows of 2026-11-05
// held goto URLs), competitors became google.com, and no two keywords ever shared a result (each token is unique).
//   What survives is `breadcrumb` ("https://www.sage.com › en-ae › erp") and sometimes `website_name` (a host, a brand, or
// "Facebook · <page name>"). The rule, applied as early as possible (every DataForSEO answer node, the SERP cache, the rank kit):
//   * an item is a REDIRECT when its url is a Google redirect (google.<tld>/goto, /url, /search/url, /aclk; or Bing /ck/a) - a normal
//     google.com result (support.google.com/..., about.google/...) is NOT one and passes untouched;
//   * its host comes from the breadcrumb (the text before the first " › "), else from website_name when that is a host, else from a
//     known social network named before " · " ("Facebook · X" -> facebook.com); otherwise the item stays UNRESOLVED: domain null,
//     url null, never google.com;
//   * a recovered url is `https://<host>/<breadcrumb segments joined by "/">` - APPROXIMATE: Google's breadcrumb segments are often the
//     path ("› en-ae › erp") but sometimes page labels ("› Home › Blog"), and a long one is cut ("› best-erp-sof..."). Only a complete
//     breadcrumb of slug segments is a path (`url_path: 'path'`); a cut one, labels or the host alone say `url_partial: true` and the url
//     is then the host's home page (review 2026-11-08, M2);
//   * every rewritten item carries `url_exact: false`, `url_recovered` ('breadcrumb' | 'website_name' | 'social' | null) and the original
//     redirect in `redirect_url`; an item that was not a redirect is returned as the SAME object (old fixtures stay byte-identical).
// What a reader may do with an approximate url (the rule every reader follows):
//   * the SITE (host) is reliable: own-site rank detection matches by host, competitors are counted by host;
//   * the PAGE is not: own-page identification says "page not identified" (url ''), never a guessed page; a cited source needs an exact
//     url; clustering compares `SU.key()` - host + the complete slug path - which is the same for the same result on two pages read
//     the same way, marked `~` so it never equals an exact url key; a partial result has NO key (review H1: two posts of one blog must
//     not look like one page);
//   * own-site rank: -1 only when a result with no site could be ours (`couldBe`: our domain label in its name / title / breadcrumb).
// Regex only: the n8n Code sandbox has no URL constructor. `var` + the guard lets two kits that both inline SU share one copy.
var SU = (typeof SU === 'object' && SU && SU.v === 1) ? SU : (() => {
  const S = (x) => (x == null ? '' : String(x));
  const REDIR = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:goto|url|search\/url|aclk)(?=[?\/#]|$)|bing\.com\/ck\/a(?=[?\/#]|$))/i;
  const isRedirect = (u) => REDIR.test(S(u).trim());
  // R-H2 (review 2026-11-08): a host may be Unicode (Google shows IDNs as "müller.de") or punycode, its TLD too ("xn--mgbaam7a8h", the UAE)
  const HOST = /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+(?:\p{L}{2,24}|xn--[a-z0-9-]{1,59})$/iu;
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);   // R-L1: "constructor" is not a social network
  const SOCIAL = { facebook: 'facebook.com', linkedin: 'linkedin.com', youtube: 'youtube.com', instagram: 'instagram.com', x: 'x.com',
    twitter: 'x.com', reddit: 'reddit.com', quora: 'quora.com', tiktok: 'tiktok.com', medium: 'medium.com', pinterest: 'pinterest.com' };
  const bare = (h) => S(h).toLowerCase().replace(/^www\./, '');
  // R-H2: the scheme is optional ("en.wikipedia.org › wiki › ERP"); a first word with no dot ("3 reactions · 1 month ago") is not a host
  const crumbHost = (b) => { const m = S(b).trim().match(/^(?:https?:\/\/)?([^\/\s›]+)/i); const h = m && !/@/.test(m[1]) ? m[1].toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '') : ''; return HOST.test(h) ? h : ''; };
  // the breadcrumb's path segments, up to (not including) the first cut one; `cut` says whether one was cut
  // R-M2: a segment is a PATH segment only when it looks like a slug (lower case, no spaces); "› Home › Blog" are page labels, not a path
  const SLUG = /^[a-z0-9%._~-]+$/;
  const crumbPath = (b) => {
    const parts = S(b).split(/\s*›\s*/).slice(1).map(x => x.trim()).filter(Boolean); const segs = []; let cut = false, labels = false;
    for (const p of parts) { if (/^(?:\.\.\.|…)$/.test(p) || /(?:\.\.\.|…)$/.test(p)) { cut = true; break; } if (!SLUG.test(p)) labels = true; segs.push(p.replace(/\s+/g, '-').replace(/[?#]/g, '')); }
    return { segs, cut, labels };
  };
  // a redirect that CARRIES its target (google.com/url?q=https://..., ?url=https%3A...) is read as that target, exactly (FU-SV kept this
  // rule for the facts search); the /goto token is opaque, so this finds nothing there
  // R-L2: one host rule for a carried target; userinfo ("https://u:p@host") or no host at all is not a target, and nothing here can throw
  const hostOfUrl = (u) => { const m = S(u).match(/^https?:\/\/([^\/?#\s]+)/i); if (!m || /@/.test(m[1])) return ''; const h = m[1].toLowerCase().replace(/:\d+$/, ''); return HOST.test(h) ? h : ''; };
  const dec = (v) => { let x = S(v); for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(x); i++) { try { x = decodeURIComponent(x); } catch (e) { break; } } return x; };
  const carried = (u) => { const s = S(u).trim(); const q = s.indexOf('?'); if (q < 0) return '';
    for (const n of ['url', 'q', 'u']) for (const p of s.slice(q + 1).replace(/#.*$/, '').split('&')) { const e = p.indexOf('=');
      if (e > 0 && p.slice(0, e).toLowerCase() === n) { const t = dec(p.slice(e + 1)).trim(); if (/^https?:\/\/[^\s\/?#]+\.[^\s<>"]*$/i.test(t) && !isRedirect(t) && hostOfUrl(t)) return t; } }
    return ''; };
  const nameHost = (n) => { const s = S(n).trim().toLowerCase(); if (HOST.test(s)) return s;
    const brand = s.split(/\s*·\s*/)[0].trim(); return has(SOCIAL, brand) ? SOCIAL[brand] : ''; };
  // one item -> the same object when it is not a redirect, else a copy with the real host (or none)
  const fixItem = (it) => {
    if (!it || typeof it !== 'object' || !isRedirect(it.url)) return fixLinks(it);
    const tgt = carried(it.url); const th = tgt ? hostOfUrl(tgt) : '';
    if (tgt && th) { const h = th;
      return fixLinks({ ...it, domain: h, url: tgt, main_domain: bare(h), relative_url: (tgt.match(/^https?:\/\/[^\/?#]+(\/[^?#]*)?/i) || [])[1] || '/', url_recovered: 'redirect', redirect_url: S(it.url) }, true); }   // exact: no url_exact flag
    const ch = crumbHost(it.breadcrumb); const nh = ch ? '' : nameHost(it.website_name);
    const host = ch || nh;
    const how = ch ? 'breadcrumb' : (nh ? (HOST.test(S(it.website_name).trim()) ? 'website_name' : 'social') : null);
    // url_path: 'path' (slug segments, complete), 'labels' (page labels, not a path), 'cut' (Google cut it), 'none' (the host only)
    // url_partial: the PAGE is not known from the breadcrumb (anything but 'path'); its url is then the host's home page
    let url = null, rel = null, partial = true, pathKind = 'none';
    if (host) {
      const p = ch ? crumbPath(it.breadcrumb) : { segs: [], cut: false, labels: false };
      pathKind = p.cut ? 'cut' : p.labels ? 'labels' : p.segs.length ? 'path' : 'none';
      partial = pathKind !== 'path'; const segs = partial ? [] : p.segs;
      rel = '/' + segs.join('/'); url = 'https://' + host + (segs.length ? rel : '/');
    }
    const out = { ...it, domain: host || null, url, main_domain: host ? bare(host) : null, relative_url: rel, url_exact: false,
      url_recovered: how, url_partial: partial, url_path: host ? pathKind : null, redirect_url: S(it.url) };
    return fixLinks(out, true);
  };
  // links / nested items (AI Overview elements, sitelinks): a redirect url there is dropped (null), never kept as google.com
  const fixLinks = (it, copied) => {
    if (!it || typeof it !== 'object') return it;
    let o = it;
    for (const f of ['links', 'items', 'references']) {
      const arr = it[f]; if (!Array.isArray(arr)) continue;
      let changed = false;
      const next = arr.map(x => { if (!x || typeof x !== 'object') return x;
        if (f === 'items' && x.type && (x.type === 'organic' || x.breadcrumb != null)) { const y = fixItem(x); if (y !== x) changed = true; return y; }
        if (isRedirect(x.url)) { changed = true; return { ...x, url: null, domain: (x.domain && !/^(?:www\.)?google\./i.test(S(x.domain))) ? x.domain : null, url_exact: false, redirect_url: S(x.url) }; }
        const y = fixLinks(x); if (y !== x) changed = true; return y; });
      if (changed) { if (o === it && !copied) o = { ...it }; o[f] = next; }   // `copied`: `it` is already this kit's own copy
    }
    return o;
  };
  // a whole DataForSEO answer -> the same object when nothing was a redirect, else a copy (result[].items rewritten, counts on the result)
  const fixAnswer = (res) => {
    if (!res || typeof res !== 'object' || !Array.isArray(res.tasks)) return res;
    let changedAny = false;
    const tasks = res.tasks.map(t => {
      if (!t || !Array.isArray(t.result)) return t;
      let ch = false;
      const result = t.result.map(r => {
        if (!r || !Array.isArray(r.items)) return r;
        let n = 0, rec = 0, unres = 0;
        const items = r.items.map(x => { const y = fixItem(x); if (y !== x) { if (y && y.redirect_url && y.type) { n++; if (y.domain) rec++; else unres++; } } return y; });
        if (!items.some((y, i) => y !== r.items[i])) return r;
        ch = true; return { ...r, items, serp_url: { redirects: n, recovered: rec, unresolved: unres, rule: 'SU (v5/code/_serp_url.js): host from the breadcrumb, url approximate' } };
      });
      if (!ch) return t; changedAny = true; return { ...t, result };
    });
    return changedAny ? { ...res, tasks } : res;
  };
  const fixItems = (items) => (Array.isArray(items) ? items.map(fixItem) : items);
  const exact = (it) => !!it && it.url_exact !== false;
  const unresolved = (it) => !!it && it.url_exact === false && !it.domain;
  // a stored compact reading written before this fix: an item still holding a redirect url with no recovery on it
  const poisoned = (v) => !!v && Array.isArray(v.items) && v.items.some(x => x && (x.type === 'organic' || x.type === 'local_pack') && isRedirect(x.url) && x.url_exact !== false);
  // the clustering key of one result: an exact url as it is (no scheme, no www, no query, no trailing slash); an approximate one as
  // "~host/segments" in lower case (the same result read on two pages gives the same key; it is never equal to an exact key)
  const urlKey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  // R-H1 (review 2026-11-08): only a COMPLETE slug path is a key. A cut, label or host-only breadcrumb has NO key ('') - two different
  // posts of one blog would otherwise share "~host/…" and merge two searches that share no page; with no key such a result neither
  // matches nor counts towards the minimum a results page needs to be compared (Ladder Clusters: "too few to compare")
  const key = (it) => { if (!it) return ''; if (exact(it)) return urlKey(it.url || it.domain);
    if (!it.domain || it.url_partial || !it.relative_url || it.relative_url === '/') return ''; return '~' + urlKey(S(it.domain) + it.relative_url); };
  // R-H2: could this unresolved result be the site's own? Its visible name, title or breadcrumb carries the site's own label
  // ("techand" for techand.ai, "gear up" for gear-up.ae), in any case and spacing
  const flat = (v) => S(v).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const labelOf = (d) => flat(bare(S(d)).replace(/^https?:\/\//, '').split('/')[0].split('.')[0]);
  const couldBe = (it, domain) => { const l = labelOf(domain); if (!it || l.length < 4) return false;
    return [it.website_name, it.title, it.breadcrumb].some(v => flat(v).includes(l)); };
  // ---- SERP-GOTO (re-review N1): unread readings of seo_rank_history, shared by the Rank Tracker and the Site Tracker ----
  // UNREAD = position -1 because a result Google hid may be ours (snapshot `mo`), or settled after that (`st`). A -1 without `mo` is a
  // failed read, which is not an unread reading and ends a streak. A row stored with bare redirects (before this fix) is no reading.
  const snapOf = (v) => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(S(v) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const poisonedRow = (h) => !!h && ((Array.isArray(snapOf(h.snapshot_json).top) && snapOf(h.snapshot_json).top.some(e => e && isRedirect(e.u))) || isRedirect(h.url));
  const unreadRow = (h) => { if (!h || Number(h.position) !== -1) return false; const x = snapOf(h.snapshot_json); return Number(x.mo) > 0 || Number(x.st) > 0; };
  const weekOf = (t) => { const d = new Date(S(t)); if (isNaN(d.getTime())) return ''; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7))).toISOString().slice(0, 10); };
  // how many earlier CALENDAR WEEKS (Monday-based, UTC) in a row ended unread, newest first: a catch-up or an app re-check in the same
  // week is one week, and this run's own week does not count. rows: one keyword's desktop rows of one tracker (any order)
  const unreadWeeks = (rows, o) => { const now = weekOf((o || {}).now || new Date().toISOString()); const weeks = new Set();
    for (const h of (rows || []).filter(r => r && !poisonedRow(r) && S(r.checked_at)).sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)))) {
      if (!unreadRow(h)) break; const w = weekOf(h.checked_at); if (w && w !== now) weeks.add(w); }
    return weeks.size; };
  // the words a report uses for an unread reading (null for any other)
  const unreadNote = (snap) => { const x = snapOf(snap); return Number(x.st) > 0 ? 'not found among the results we could read' : Number(x.mo) > 0 ? 'could not be told: a result Google hid may be yours' : null; };
  return { v: 1, REDIR, HOST, unreadRow, weekOf, unreadWeeks, unreadNote, poisonedRowSU: poisonedRow, isRedirect, carried, hostOfUrl, couldBe, labelOf, fixItem, fixItems, fixAnswer, exact, unresolved, poisoned, key, urlKey, crumbHost, crumbPath, nameHost };
})();
// ---- what one rank check's results page showed (G6, 2026-10-12, system review FIX_PLAN) ----
// Every rank check already pays for one SERP call. Until now we kept three things from it: our position, our ranking URL and a
// comma-joined list of item types. The leaders (Semrush Position Tracking, Ahrefs Rank Tracker, AccuRanker, SE Ranking) keep the
// whole page: the AI Overview (shown, and whether it cites us), the featured snippet, People Also Ask, the local pack, video and
// shopping blocks, the other domains on page 1 with their positions, a share of voice, and a stored snapshot as proof of the reading
// (criteria 2.2, 2.5, 2.6, 2.13 of CRITERIA_technical_tracking_reporting_ai_links.md). This kit reads all of it from the answer we
// already have, so the depth-50 check costs exactly what it cost before.
// Rules it keeps:
//   * a call that failed is never turned into a fact: `unavailable` is set and every flag is null — "check again", like position -1,
//     never "no AI Overview" / "does not rank" (the live lesson of 2026-10-09 and D26);
//   * an AI Overview Google loads asynchronously comes back without its sources unless we pay extra for them, so "cites us" is then
//     null (unknown), never false;
//   * the share of voice is a MODEL built on a published CTR curve, not measured clicks, and says so in `method`.
// Needs serpSeenAt / aioObserved from _serp_obs.js, which the build inlines above it.
const RS = (() => {
  // the same CTR-by-position curve the Search Console report uses (v5/code/Parse_GSC.js EXPECTED_CTR): industry averages, a model
  const CTR = [0.28, 0.15, 0.11, 0.08, 0.07, 0.05, 0.04, 0.035, 0.03, 0.025];
  const SUM_CTR = CTR.reduce((s, x) => s + x, 0);
  // B6-1 (2026-10-15, benchmark area 6 — docs/system-review-2026-10-14/BENCH_AREA6_rank_tracking.md): the AI Overview factor here
  // was 0.65, a flat 35% loss, taken from Ahrefs' MARCH 2025 study. The current study — same publisher, 300,000 keywords, December
  // 2025 data, published 2026-02-04 (https://ahrefs.com/blog/ai-overviews-reduce-clicks-update/) — measures the loss POSITION BY
  // POSITION, and it is both larger and very uneven: 58.0% of the clicks gone at #1, 50.8% at #2, 46.4% at #3 … 19.4% at #10. A
  // flat factor is wrong twice over: it understated the loss by about half, and because it hit every position equally it almost
  // cancelled out of a share, so an AI Overview cost the top of page 1 nothing in our numbers. The same correction was made to the
  // keyword research's click-loss model on 2026-10-15 (B1-3, `_kw_inputs.js`) and this is the other place the old figure lived.
  // AIO_KEEP[p - 1] = the share of its clicks position p KEEPS when an AI Overview is on the page (1 - the measured loss).
  const AIO_KEEP = [0.420, 0.492, 0.536, 0.612, 0.674, 0.695, 0.703, 0.712, 0.703, 0.806];
  const AIO_SOURCE = 'Ahrefs, 300,000 keywords, December 2025 data (published 2026-02-04)';
  const keepAt = (p, aio) => { if (!aio) return 1; const i = Math.max(1, Number(p) || 1) - 1; return AIO_KEEP[i] == null ? AIO_KEEP[AIO_KEEP.length - 1] : AIO_KEEP[i]; };
  const SNIPPET_BONUS = 0.10;
  const METHOD = 'modelled: clicks by position from a published CTR curve (28/15/11/8/7/5/4/3.5/3/2.5%); when an AI Overview is shown each position keeps only what was measured for it (58.0% of the clicks gone at #1, 50.8% at #2, 46.4% at #3, 19.4% at #10 — ' + AIO_SOURCE + ', https://ahrefs.com/blog/ai-overviews-reduce-clicks-update/) and what the overview takes is shared between the pages it cites; +0.10 for the featured snippet, which is a stated rule with no measurement behind it. Not measured clicks.';
  const S = (v) => String(v == null ? '' : v).trim();
  const bare = (v) => S(v).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/^www\./, '');
  const hostOf = (u) => bare((S(u).match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '');   // the n8n Code sandbox has no URL constructor
  const isOurs = (d, our) => !!d && !!our && (d === our || d.endsWith('.' + our));
  const listOf = (v) => [...new Set((Array.isArray(v) ? v : S(v).split(/[\n,;|]+/)).map(x => bare(x)).filter(Boolean))];
  const weight = (p) => (p >= 1 && p <= CTR.length) ? CTR[p - 1] : 0;
  const r1 = (x) => Math.round(x * 10) / 10;

  // one SERP answer -> { ok, error, seen_at, items, results_count }. A DataForSEO task error inside an HTTP 200 counts as failed.
  const read = (res) => {
    const r = res || {}; const t0 = (Array.isArray(r.tasks) ? r.tasks[0] : null) || {};
    let error = '';
    if (r.error || Number(r.status_code) >= 40000 || !Array.isArray(r.tasks) || Number(t0.status_code) >= 40000)
      error = S((r.error && (r.error.message || r.error)) || t0.status_message || r.status_message || 'no answer').slice(0, 120);
    const result = (t0.result || [])[0] || {};
    // SERP-GOTO (2026-11-08): every item with the real host behind a Google redirect (SU, v5/code/_serp_url.js, inlined above this kit)
    return { ok: !error, error, seen_at: serpSeenAt(r), items: Array.isArray(result.items) ? SU.fixItems(result.items) : [],
      results_count: result.se_results_count == null ? null : Number(result.se_results_count) };
  };

  const unknownFeatures = (a) => ({ unavailable: true, error: (a && a.error) || 'no answer', checked_at: null, types: [], results_count: null,
    ai_overview: { shown: null, cites_us: null, content_loaded: false, cited_domains: [], seen_at: null },
    featured_snippet: { shown: null, ours: null, domain: '' }, people_also_ask: { shown: null, count: 0, questions: [] },
    local_pack: { shown: null, ours: null }, video: { shown: null }, shopping: { shown: null } });

  // the features the page showed, from the same answer
  const features = (a, ourDomain) => {
    if (!a || !a.ok) return unknownFeatures(a);
    const our = bare(ourDomain);
    const types = [...new Set(a.items.map(x => S(x && x.type)))].filter(Boolean);
    const has = (...t) => t.some(x => types.includes(x));
    const aioItem = a.items.find(x => x && x.type === 'ai_overview') || null;
    let refs = []; let texts = 0;
    if (aioItem) {
      ((aioItem.references) || []).forEach(r => refs.push(bare(r && r.domain) || hostOf(r && r.url)));
      ((aioItem.items) || []).forEach(x => {
        if (x && (x.text || x.title || x.markdown)) texts++;
        (((x || {}).references) || []).forEach(r => refs.push(bare(r && r.domain) || hostOf(r && r.url)));
        (((x || {}).links) || []).forEach(l => refs.push(hostOf(l && l.url)));
      });
      refs = [...new Set(refs.filter(Boolean))];
    }
    // Google loads some AI Overviews asynchronously: the item is there, its sources are not (loading them costs extra, so we do not).
    const sourcesUnknown = !!aioItem && (aioItem.asynchronous_ai_overview === true || (!refs.length && !texts));
    const fs = a.items.find(x => x && x.type === 'featured_snippet') || null;
    const fsDom = fs ? (bare(fs.domain) || hostOf(fs.url)) : '';
    const fsUnknown = !!fs && SU.unresolved(fs);   // R-L3: a snippet whose site Google hid is "unknown", not "not ours"
    const paaItem = a.items.find(x => x && x.type === 'people_also_ask') || null;
    const paa = paaItem ? ((paaItem.items) || []).map(q => S(q && (q.title || q.question))).filter(Boolean) : [];
    const lp = a.items.find(x => x && (x.type === 'local_pack' || x.type === 'map')) || null;
    const lpAll = lp ? a.items.filter(x => x && (x.type === 'local_pack' || x.type === 'map')).flatMap(x => [x, ...((x.items) || [])]) : [];
    const lpFound = lpAll.some(x => isOurs(bare(x && x.domain) || hostOf(x && x.url), our));
    const lpOurs = lp ? (lpFound ? true : (lpAll.some(x => SU.unresolved(x)) ? null : false)) : null;   // R-L3: listings with no site = unknown
    return { unavailable: false, error: '', checked_at: a.seen_at, types, results_count: a.results_count,
      ai_overview: { shown: !!aioItem, content_loaded: !!aioItem && !sourcesUnknown,
        cites_us: !aioItem ? false : (sourcesUnknown ? null : refs.some(d => isOurs(d, our))),
        cited_domains: refs.slice(0, 12), seen_at: a.seen_at },
      featured_snippet: { shown: !!fs, ours: fs ? (fsUnknown ? null : isOurs(fsDom, our)) : false, domain: fsDom },
      people_also_ask: { shown: !!paaItem, count: paa.length, questions: paa.slice(0, 6) },
      local_pack: { shown: !!lp, ours: lpOurs }, video: { shown: has('video', 'short_videos') },
      shopping: { shown: has('shopping', 'popular_products') } };
  };

  // the comma list the serp_features column has always held (kept so nothing that reads it changes)
  const typeList = (a) => (!a || !a.ok) ? '' : [...new Set(a.items.map(x => S(x && x.type)))].filter(t => t && t !== 'organic').join(',');

  // SERP-GOTO: the organic results Google hid behind a redirect with no site recoverable, and how many of them could be ours
  const hidden = (a, our) => { if (!a || !a.ok) return { unresolved: 0, maybe_ours: 0 };
    const un = a.items.filter(x => x && x.type === 'organic' && SU.unresolved(x));
    return { unresolved: un.length, maybe_ours: un.filter(x => SU.couldBe(x, our)).length }; };
  // our position over the whole depth that was bought (0 = not in it, so the caller can tell it from "the check failed")
  const ourRank = (a, ourDomain) => {
    if (!a || !a.ok) return { position: -1, url: '' };
    const our = bare(ourDomain);
    const org = a.items.filter(x => x && x.type === 'organic');
    const mine = org.find(o => isOurs(bare(o.domain) || hostOf(o.url), our));
    // SERP-GOTO (2026-11-08): our site is found by its HOST, which the breadcrumb gives reliably; the PAGE behind a Google redirect is not
    // known (the breadcrumb path is approximate), so the url is '' and `page_identified` false - "page not identified", never a guessed
    // page. Not found while some result could not be traced to any site: the reading cannot say "not in the top 50" - it is -1 (check
    // again), so no drop and no "lost" alert can come from it.
    if (mine) return SU.exact(mine) ? { position: Number(mine.rank_group) || 0, url: S(mine.url) }
      : { position: Number(mine.rank_group) || 0, url: '', page_identified: false, host: bare(mine.domain), why: 'Google showed this result behind a redirect link: the site is known, the page is not' };
    // R-H2 (review 2026-11-08): -1 only when a result with no site behind it COULD be ours (its name, title or breadcrumb carries our
    // label); a hidden result that names someone else is not ours, so "not in the top 50" stands (0) and says how many were hidden
    const hid = hidden(a, our);
    if (hid.maybe_ours) return { position: -1, url: '', unresolved: hid.unresolved, maybe_ours: hid.maybe_ours, why: hid.maybe_ours + ' result(s) on the page could not be traced to a site and may be yours (Google redirect links), so "not in the top 50" cannot be told' };
    return hid.unresolved ? { position: 0, url: '', unresolved: hid.unresolved, why: hid.unresolved + ' result(s) could not be traced to a site; none of them names you' } : { position: 0, url: '' };
  };

  // page 1: one row per domain (the best position it holds), plus every tracked competitor's best position over the whole answer
  const landscape = (a, ourDomain, competitorList, ourPosition) => {
    const our = bare(ourDomain);
    const comps = listOf(competitorList).filter(d => d && !isOurs(d, our));
    if (!a || !a.ok) return { unavailable: true, top: [], above: [], own: [], competitors: comps.map(domain => ({ domain, position: null, tracked: true })), tracked: comps };
    const organic = a.items.filter(x => x && x.type === 'organic').map((o, i) => ({
      position: Number(o.rank_group) || i + 1, domain: bare(o.domain) || hostOf(o.url), url: S(o.url), title: S(o.title).slice(0, 110), exact: SU.exact(o) }))
      .filter(o => o.domain);
    const best = new Map();
    for (const o of organic) { const prev = best.get(o.domain); if (!prev || o.position < prev.position) best.set(o.domain, o); }
    const top = [...best.values()].filter(o => o.position >= 1 && o.position <= 10).sort((x, y) => x.position - y.position)
      .map(o => ({ ...o, ours: isOurs(o.domain, our) }));
    const mine = Number(ourPosition) > 0 ? Number(ourPosition) : null;
    const above = top.filter(t => !t.ours && (mine == null || t.position < mine)).map(t => ({ domain: t.domain, position: t.position, url: t.url, tracked: comps.includes(t.domain) }));
    const competitors = comps.map(domain => { const hit = best.get(domain) || [...best.entries()].filter(([d]) => d.endsWith('.' + domain)).map(([, v]) => v)[0];
      return { domain, position: hit ? hit.position : null, url: hit ? hit.url : '', tracked: true }; });
    // domains on page 1 that nobody named as a competitor but outrank us every week are worth naming too
    for (const t of top) if (!t.ours && !comps.includes(t.domain) && competitors.length < 20) competitors.push({ domain: t.domain, position: t.position, url: t.url, tracked: false });
    // B6-6 (2026-10-16, benchmark area 6): EVERY result of ours over the whole depth bought, not only the best one. `top` keeps one row
    // per domain (the best position it holds), so a second page of the site on the same results page was thrown away before it was
    // stored, and cannibalisation (two of our own URLs answering one search) could never be seen in the snapshot we keep.
    // SERP-GOTO: only results whose page is known (exact url) are pages of ours; one behind a redirect is the site, not a page
    // R-M3: when one of our results is behind a redirect, whether two of our pages compete cannot be told (own_hidden), never "none"
    const own_hidden = organic.some(o => isOurs(o.domain, our) && !o.exact) || hidden(a, our).maybe_ours > 0;
    const own = organic.filter(o => isOurs(o.domain, our) && o.exact).sort((x, y) => x.position - y.position).map(o => ({ position: o.position, url: o.url }))
      .filter((o, i, arr) => arr.findIndex(x => urlKey(x.url) === urlKey(o.url)) === i);
    return { unavailable: false, top, above, own, own_hidden, hidden: hidden(a, our), competitors, tracked: comps };
  };

  // CTR- and feature-weighted share of voice over page 1 (a model: see METHOD)
  const voice = (land, feats, ourDomain, ourPosition) => {
    const our = bare(ourDomain);
    if (!land || land.unavailable || !feats || feats.unavailable) return { ours: null, shares: [], method: METHOD, unavailable: true, aio_sources_unknown: false };
    const aio = feats.ai_overview.shown === true;
    const sourcesUnknown = aio && !feats.ai_overview.content_loaded;
    const cited = aio && !sourcesUnknown ? (feats.ai_overview.cited_domains || []) : [];
    const snipDom = feats.featured_snippet.shown ? feats.featured_snippet.domain : '';
    const w = new Map();
    const add = (d, v) => { if (!d || !(v > 0)) return; w.set(d, (w.get(d) || 0) + v); };
    // B6-1: every position keeps what was measured FOR THAT POSITION, and what it loses is what the overview took
    for (const t of land.top) add(t.domain, weight(t.position) * keepAt(t.position, aio));
    let aioPool = 0;
    if (aio) for (let p = 1; p <= CTR.length; p++) aioPool += CTR[p - 1] * (1 - keepAt(p, true));
    if (snipDom) { const k = keepAt(1, aio); add(snipDom, SNIPPET_BONUS * k); aioPool += SNIPPET_BONUS * (1 - k); }
    if (cited.length) { const each = aioPool / cited.length; for (const d of cited) add(d, each); }
    // the clicks the AI Overview keeps when we do not know which pages it cites belong to nobody on the page: they stay in the
    // denominator, so everyone's share drops (without this the loss would cancel out and an AI Overview would cost nothing)
    const unattributed = (aio && !cited.length) ? aioPool : 0;
    const total = [...w.values()].reduce((s, x) => s + x, 0) + unattributed;
    if (!(total > 0)) return { ours: 0, shares: [], method: METHOD, unavailable: false, aio_sources_unknown: sourcesUnknown };
    const shares = [...w.entries()].map(([domain, v]) => ({ domain, pct: r1(v / total * 100), ours: isOurs(domain, our) })).sort((x, y) => y.pct - x.pct);
    const mineRow = shares.find(x => x.ours);
    return { ours: mineRow ? mineRow.pct : 0, shares: shares.slice(0, 12), method: METHOD, unavailable: false,
      aio_sources_unknown: sourcesUnknown, our_position: Number(ourPosition) > 0 ? Number(ourPosition) : null };
  };

  // the proof we keep of the reading: the top 10 with their URLs and trimmed titles, the features seen, and when
  const snapshot = (a, land, feats, device) => ({ at: (a && a.seen_at) || null, device: device || 'desktop',
    results: (a && a.results_count) || null, unavailable: !a || !a.ok, error: a && a.ok ? '' : ((a && a.error) || 'no answer'),
    features: feats && !feats.unavailable ? (feats.types || []).filter(t => t !== 'organic').slice(0, 12) : [],
    top: ((land && land.top) || []).map(t => ({ p: t.position, u: S(t.url).slice(0, 180), t: S(t.title).slice(0, 80), ...(t.exact === false ? { x: 1 } : {}) })),   // x: the url is approximate (SERP-GOTO)
    // B6-6: how many of OUR pages the answer held (any depth), and, only when there are two or more, which ones. `own_n` missing = a
    // reading stored before this was kept, which can say nothing about a second page either way.
    ...(land && !land.unavailable && Array.isArray(land.own) && !land.own_hidden ? { own_n: land.own.length } : {}),
    ...(land && land.own_hidden ? { own_hidden: true } : {}),
    // SERP-GOTO: results with no site behind their redirect (ur) and how many could be ours (mo): the Rank Tracker's next plan reads them
    ...(land && land.hidden && land.hidden.unresolved ? { ur: land.hidden.unresolved } : {}), ...(land && land.hidden && land.hidden.maybe_ours ? { mo: land.hidden.maybe_ours } : {}),
    ...(land && !land.unavailable && Array.isArray(land.own) && land.own.length >= 2 ? { own: land.own.slice(0, 3).map(o => ({ p: o.position, u: S(o.url).slice(0, 140) })) } : {}) });

  // a JSON string that stays small: titles go first, then the tail of the list (a snapshot is proof, not an archive)
  const pack = (obj, max) => {
    const limit = Number(max) || 1800;
    let s = JSON.stringify(obj || null);
    if (s.length <= limit) return s;
    const o = JSON.parse(s);
    if (Array.isArray(o.top)) { o.top = o.top.map(t => ({ p: t.p, u: t.u })); o.trimmed = 'titles'; }
    s = JSON.stringify(o);
    if (s.length > limit && Array.isArray(o.own) && o.own.length > 2) { o.own = o.own.slice(0, 2); o.trimmed = (o.trimmed ? o.trimmed + '+' : '') + 'own'; s = JSON.stringify(o); }   // B6-6: two pages are enough to show cannibalisation
    while (s.length > limit && Array.isArray(o.top) && o.top.length > 1) { o.top.pop(); o.trimmed = 'titles+tail'; s = JSON.stringify(o); }
    // B6-7 (2026-10-15, benchmark area 6): found while giving the customer's own keywords the same depth a rung gets. A column with
    // no `top` to trim was cut mid-string — `competitors_json` on any results page with a full top ten and a long method sentence —
    // and a sliced JSON string is not JSON, so RS.unpack handed back the default and the WHOLE reading vanished: the "Above you"
    // column was empty, and nothing anywhere said a thing had been dropped (INVARIANTS rule 1). Nothing is sliced now. The method
    // sentence goes first (it is a constant every reader already falls back to), then the tails of the lists, longest first, and the
    // last resort is a small VALID object that says the reading was too long to store.
    const cut = new Set(String(o.trimmed || '').split('+').filter(Boolean));
    if (s.length > limit && typeof o.method === 'string') { delete o.method; cut.add('method'); o.trimmed = [...cut].join('+'); s = JSON.stringify(o); }
    const lists = Object.keys(o).filter(k => k !== 'top' && Array.isArray(o[k]));
    while (s.length > limit && lists.some(k => o[k].length)) {
      const k = lists.filter(x => o[x].length).sort((a, b) => o[b].length - o[a].length)[0];
      o[k].pop(); cut.add('lists'); o.trimmed = [...cut].join('+'); s = JSON.stringify(o);
    }
    // SERP-GOTO (re-review N4): the last resort keeps the small markers the next plan reads (hidden results, settled, own pages hidden)
    const keep = {}; for (const k of ['at', 'device', 'unavailable', 'ur', 'mo', 'st', 'own_hidden']) if (o[k] !== undefined) keep[k] = o[k];
    return s.length <= limit ? s : JSON.stringify({ trimmed: 'overflow', note: 'this reading was too long to store in one column', ...keep });
  };
  const unpack = (v, dflt) => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(S(v) || 'null'); return o == null ? dflt : o; } catch (e) { return dflt; } };
  // SERP-GOTO (2026-11-08): a reading stored while Google's redirect links were read as the site (from about 2026-10-30 to this fix): its
  // top list holds google.com/goto urls, so its position (usually 0, "not in the top 50") and its competitors (google.com) are not a
  // reading of the page. Such a row is never a baseline, never compared, never the source of a drop or an alert.
  const poisonedSnap = (x0) => { const x = unpack(x0, null); return !!x && Array.isArray(x.top) && x.top.some(e => e && SU.isRedirect(e.u)); };
  const poisonedRow = (h) => !!h && (poisonedSnap(h.snapshot_json) || SU.isRedirect(h.url));
  // SERP-GOTO (re-review N1): the unread-reading rules live in SU (v5/code/_serp_url.js), so the Site Tracker's plan uses the same ones
  const unreadRow = SU.unreadRow, weekOf = SU.weekOf, unreadWeeks = SU.unreadWeeks, unreadNote = SU.unreadNote;

  // one line a person can read, in the observation form D26 asks for (an AI Overview is what one search showed at one moment)
  const featureLine = (feats, obs) => {
    if (!feats || feats.unavailable) return 'Results page: could not be read in this check (' + ((feats && feats.error) || 'no answer') + ') — nothing about the page is claimed.';
    const parts = ['AI Overview ' + aioObserved(obs && obs.length ? obs : [{ seen: feats.ai_overview.shown, at: feats.ai_overview.seen_at, source: 'rank check' }]).text];
    if (feats.ai_overview.shown) parts.push(feats.ai_overview.cites_us === null ? 'whether it cites you was not loaded (loading an AI Overview\'s sources costs extra, so we do not buy it)'
      : feats.ai_overview.cites_us ? 'it cited your site in that check' : 'it did not cite your site in that check'
        + (feats.ai_overview.cited_domains.length ? ' (it cited ' + feats.ai_overview.cited_domains.slice(0, 5).join(', ') + ')' : ''));
    if (feats.featured_snippet.shown) parts.push(feats.featured_snippet.ours ? 'you hold the featured snippet' : 'featured snippet held by ' + (feats.featured_snippet.domain || 'another site'));
    if (feats.people_also_ask.shown) parts.push('People Also Ask with ' + feats.people_also_ask.count + ' question' + (feats.people_also_ask.count === 1 ? '' : 's'));
    if (feats.local_pack.shown) parts.push(feats.local_pack.ours ? 'local pack, your listing in it' : 'local pack');
    if (feats.video.shown) parts.push('video results');
    if (feats.shopping.shown) parts.push('shopping results');
    return parts.join('; ') + '.';
  };
  // the short labels the e-mail and the app show
  const featureChips = (feats) => {
    if (!feats || feats.unavailable) return ['not read'];
    const c = [];
    if (feats.ai_overview.shown) c.push('AI Overview' + (feats.ai_overview.cites_us === true ? ' (cites you)' : feats.ai_overview.cites_us === null ? ' (sources not loaded)' : ''));
    if (feats.featured_snippet.shown) c.push('Snippet' + (feats.featured_snippet.ours ? ' (yours)' : ''));
    if (feats.people_also_ask.shown) c.push('PAA');
    if (feats.local_pack.shown) c.push('Local pack' + (feats.local_pack.ours ? ' (yours)' : ''));
    if (feats.video.shown) c.push('Video');
    if (feats.shopping.shown) c.push('Shopping');
    return c;
  };

  // ---- B6-2 (2026-10-15, benchmark area 6): HOW MUCH THE RESULTS PAGE ITSELF MOVED, AND WHAT A DROP THEREFORE MEANS ----
  // The question the rank trackers are judged on is what they do on a volatile day. The leaders answer it with a MARKET-WIDE index
  // computed on somebody else's keywords — Semrush's Sensor is "SERP volatility on a scale of 0-10" over a fixed keyword set
  // (https://www.semrush.com/kb/652-sensor), AccuRanker's Google Grump "calculates the average number of rank changes across the top
  // 30 results for ~1,000,000 high-volume keywords" (https://accuranker.com/grump). Neither tells the owner whether THEIR results
  // page moved, and ours said nothing at all: a fall of seven places read exactly the same whether our page had slipped or the whole
  // page had been rewritten under it.
  // We already store the proof we need: `snapshot_json` keeps the top 10 with their URLs for every reading (criterion 2.2). Comparing
  // this reading with the previous one for the SAME keyword and the SAME device is a measurement of the page's own movement, free,
  // and specific to the keyword instead of to a market. What is measured: how many places changed occupant, how many URLs left and
  // entered, and how far the URLs present in both readings moved. What is NOT measured is the three labels (still / some / high):
  // nobody publishes a per-keyword threshold, so they are a STATED RULE and say so.
  // Rules it keeps: a missing or unreadable snapshot gives `available: false` with the reason — never a quiet 0, which would read as
  // "the page did not move"; two readings on different devices are not comparable; `RS.pack` can trim a long snapshot's tail, so the
  // comparison only runs over the depth BOTH readings kept and reports that depth.
  const urlKey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const CHURN = { still_pct: 20, high_pct: 50, min_depth: 5, stale_days: 10,
    labels_basis: 'the still / some / high labels are a stated rule, not a measurement: no tool publishes a per-keyword threshold' };
  const churnNone = (reason) => ({ available: false, reason: S(reason) || 'not available', basis: 'not available', measured: false,
    depth: 0, changed: null, changed_pct: null, entered: null, gone: null, moved: null, mean_move: null, mean_move_others: null, depth_others: 0, changed_others: null, changed_others_pct: null, band_others: null, band: null,
    from: null, to: null, device: '', labels_basis: CHURN.labels_basis });
  const snapOf = (v) => { const x = (v && typeof v === 'object' && !Array.isArray(v)) ? v : unpack(v, null);
    if (!x || x.unavailable || poisonedSnap(x)) return null;
    const top = (Array.isArray(x.top) ? x.top : []).map(e => ({ p: Number(e && e.p) || 0, k: urlKey(e && e.u), h: hostOf(e && e.u), x: !!(e && e.x) })).filter(e => e.p > 0 && e.k);
    return top.length ? { top, at: x.at || null, device: S(x.device) || 'desktop', trimmed: S(x.trimmed), approx: top.some(e => e.x) } : null; };
  // prev / cur: a stored snapshot (the packed string or the object). o: { min_depth }
  const churn = (prev, cur, o) => {
    const c = { ...CHURN, ...(o || {}) };
    const A = snapOf(prev), B = snapOf(cur);
    if (!B) return churnNone('this check could not read the results page, so nothing can be compared');
    if (!A) return churnNone('no earlier reading of this results page is stored, so how much it moved cannot be told yet');
    if (A.device !== B.device) return churnNone('the two readings are of different devices (' + A.device + ' and ' + B.device + ')');
    // SERP-GOTO: when either reading names only the site of a result (an approximate url), both are compared by site, and it says so
    if (A.approx || B.approx) { A.top = A.top.map(e => ({ ...e, k: e.h || e.k })); B.top = B.top.map(e => ({ ...e, k: e.h || e.k })); }
    const depth = Math.min(A.top.length, B.top.length, CTR.length);
    if (depth < c.min_depth) return churnNone('only ' + depth + ' result' + (depth === 1 ? '' : 's') + ' were kept in both readings, too few to compare');
    const a = A.top.filter(e => e.p <= depth), b = B.top.filter(e => e.p <= depth);
    const aAt = new Map(a.map(e => [e.p, e.k])), bAt = new Map(b.map(e => [e.p, e.k]));
    const aPos = new Map(a.map(e => [e.k, e.p]));
    let changed = 0;
    for (let p = 1; p <= depth; p++) if ((aAt.get(p) || '') !== (bAt.get(p) || '')) changed++;
    const gone = a.filter(e => !b.some(x => x.k === e.k)).length;
    const entered = b.filter(e => !aPos.has(e.k)).length;
    const moves = b.filter(e => aPos.has(e.k)).map(e => Math.abs(e.p - aPos.get(e.k)));
    // B6-8: the page WITHOUT us. Our own fall of five places inside the top ten shifts five other results by one place each, so `changed`
    // above counts our move as the page's churn (six of ten places, "high", every time). With `o.own` the other results are re-ranked
    // among themselves in both readings and compared: how many of their places changed, and how far they moved relative to each other.
    const ownD = bare(c.own || '');
    const notOurs = (e) => !(ownD && isOurs(bare(e.k.split('/')[0]), ownD));
    const aO = a.filter(notOurs).map((e, i) => ({ k: e.k, p: i + 1 })), bO = b.filter(notOurs).map((e, i) => ({ k: e.k, p: i + 1 }));
    const depthO = Math.min(aO.length, bO.length);
    const aOPos = new Map(aO.map(e => [e.k, e.p]));
    let changedO = 0; for (let p = 1; p <= depthO; p++) if (aO[p - 1].k !== bO[p - 1].k) changedO++;
    const movesO = bO.filter(e => aOPos.has(e.k)).map(e => Math.abs(e.p - aOPos.get(e.k)));
    const changedOPct = depthO ? Math.round(changedO / depthO * 100) : null;
    const changed_pct = Math.round(changed / depth * 100);
    return { available: true, reason: '', basis: 'measured', measured: true, depth,
      changed, changed_pct, entered, gone, moved: moves.filter(m => m > 0).length,
      mean_move: moves.length ? r1(moves.reduce((s, x) => s + x, 0) / moves.length) : 0,
      mean_move_others: movesO.length ? r1(movesO.reduce((s, x) => s + x, 0) / movesO.length) : 0,
      depth_others: depthO, changed_others: changedO, changed_others_pct: changedOPct,
      band_others: changedOPct == null ? null : changedOPct >= c.high_pct ? 'high' : changedOPct >= c.still_pct ? 'some' : 'still',
      band: changed_pct >= c.high_pct ? 'high' : changed_pct >= c.still_pct ? 'some' : 'still',
      from: A.at, to: B.at, device: B.device, trimmed: !!(A.trimmed || B.trimmed), labels_basis: c.labels_basis };
  };
  // "7 of 10 places on the results page changed since 2026-10-07" — the measured sentence, with its basis
  const churnText = (ch) => {
    if (!ch || !ch.available) return 'How much the results page itself moved: not available — ' + ((ch && ch.reason) || 'no comparison was possible') + '.';
    const when = ch.from ? ' since the reading of ' + String(ch.from).slice(0, 10) : ' since the previous reading';
    const band = ch.band === 'noise' ? 'the results page changed no more than two readings of the same moment do' : ch.band === 'high' ? 'the whole results page moved' : ch.band === 'some' ? 'part of the results page moved' : 'the results page barely moved';
    return band + ': ' + ch.changed + ' of the top ' + ch.depth + ' places changed' + when
      + (ch.entered ? ', ' + ch.entered + ' new page' + (ch.entered === 1 ? '' : 's') + ' came in' : '')
      + (ch.mean_move ? ', and the pages present in both readings moved ' + ch.mean_move + ' place' + (ch.mean_move === 1 ? '' : 's') + ' on average' : '')
      + ' (measured by comparing the two stored readings; ' + ch.labels_basis + (ch.noise ? '; ' + ch.noise.text : '') + ')' + (ch.outlier ? '; ' + ch.outlier.text : '') + '.';   // C-4
  };
  // the clause that goes beside a gain or a drop, so a move is never reported without the context that decides what it means
  const moveNote = (delta, ch) => {
    if (delta == null) return '';
    if (!ch || !ch.available) return 'whether the results page itself moved cannot be told — ' + ((ch && ch.reason) || 'no earlier reading stored');
    if (ch.band === 'noise') return 'the results page changed no more than two readings of the same moment do (' + ch.changed + ' of the top ' + ch.depth + ' places; ' + ((ch.noise || {}).text || '') + '), so this is one reading against one reading, not movement';
    if (ch.band === 'high') return 'the whole results page moved that week (' + ch.changed + ' of the top ' + ch.depth + ' places changed), so this is not necessarily about your page';
    if (ch.band === 'some') return 'part of the results page moved too (' + ch.changed + ' of the top ' + ch.depth + ' places changed)';
    return 'the rest of the results page barely moved (' + ch.changed + ' of the top ' + ch.depth + ' places changed), so this move is your page';
  };
  // ---- R87 / R90 / R88 (2026-10-16, re-rating 2026-10-15): one reading of a stored results page, read the same way everywhere ----
  // serpHosts: the hosts of ONE stored reading in rank order, one entry per position — the snapshot's own top ten (a domain holding
  // three positions appears three times, which the fit gate's "holds 3 of the top 5" rule needs), else the `above` list. Never the
  // `above` list AND the competitor list of the same answer together: the Rank Tracker report did that, so tax.gov.ae (#1) and
  // mof.gov.ae (#2) were each counted twice and "e invoicing in uae" — two government sites in its top five, the rule asks for three —
  // was set aside as a government query (exec 632).
  const serpHosts = (row, depth) => {
    const r = row || {}; const n = depth || 10;
    const snap = unpack(r.snapshot_json, null);
    const top = (snap && !snap.unavailable && Array.isArray(snap.top) ? snap.top : []).map(e => ({ p: Number(e && e.p) || 0, h: bare(hostOf(S(e && e.u))) }))
      .filter(e => e.p > 0 && e.h).sort((a, b) => a.p - b.p);
    if (top.length) return top.filter(e => e.p <= n).map(e => e.h);
    const c = unpack(r.competitors_json, null);
    return ((c && Array.isArray(c.above)) ? c.above : []).map(x => ({ p: Number(x && x.p) || 0, h: bare(S(x && x.d)) })).filter(e => e.p > 0 && e.p <= n && e.h)
      .sort((a, b) => a.p - b.p).map(e => e.h);
  };
  const isDesk = (h) => S((h || {}).device || 'desktop') !== 'mobile';
  const kwKey = (k) => S(k).toLowerCase().replace(/\s+/g, ' ').trim();
  // the newest stored DESKTOP reading of one keyword for one site, taken before `before` — whichever workflow bought it (a ladder, the
  // weekly site check, the tracker's own list). R88: the ladder report used its own ladder's rows only and the tracked-keyword report
  // any reading of the site, so one keyword in one run got "3 of top 8 changed" and "5 of top 8 changed". o: { keyword, domain, before,
  // valid (default: a real position, 0 = not in the top 50; -1 = a failed check is never a baseline), withSnapshot (a stored page: snapshot or competitor list) }
  const prevReading = (rows, o) => {
    const q = o || {}; const kw = kwKey(q.keyword), dom = bare(q.domain); const before = S(q.before || '9999');
    return (rows || []).filter(h => h && isDesk(h) && kwKey(h.keyword) === kw && (!dom || bare(h.domain) === dom) && S(h.checked_at) && S(h.checked_at) < before
      && h.position !== '' && h.position != null && Number(h.position) >= 0 && !poisonedRow(h) && (!q.withSnapshot || !!unpack(h.snapshot_json, null) || !!unpack(h.competitors_json, null)))
      .sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)))[0] || null;
  };
  // how much two readings of the SAME results page differ when nothing can have changed: stored desktop readings of the keyword for the
  // site taken within `minutes` of each other (the Rank Tracker and the weekly site check often read the same page minutes apart). Exec
  // 632 / 634 read "erp implementation dubai" 32 seconds apart and led with different pages. The largest such difference is the noise a
  // single reading against a single reading carries; a change no larger than it is not called movement. null when no such pair exists.
  const noise = (rows, o) => {
    const q = o || {}; const kw = kwKey(q.keyword), dom = bare(q.domain); const win = (Number(q.minutes) || 15) * 60e3;
    const rs = (rows || []).filter(h => h && isDesk(h) && kwKey(h.keyword) === kw && (!dom || bare(h.domain) === dom) && unpack(h.snapshot_json, null))
      .sort((a, b) => S(a.checked_at).localeCompare(S(b.checked_at)));
    let best = null;
    for (let i = 1; i < rs.length; i++) {
      const gap = Date.parse(S(rs[i].checked_at)) - Date.parse(S(rs[i - 1].checked_at));
      if (!(gap >= 0 && gap <= win)) continue;
      const ch = churn(rs[i - 1].snapshot_json, rs[i].snapshot_json, {});
      if (!ch.available) continue;
      if (!best || ch.changed > best.changed) best = { changed: ch.changed, depth: ch.depth, minutes: Math.round(gap / 6e4 * 10) / 10, at: S(rs[i].checked_at) };
    }
    if (!best) return null;
    return { ...best, text: 'two readings of this results page taken ' + best.minutes + ' minutes apart (' + best.at.slice(0, 10) + ') already differed in ' + best.changed + ' of the top ' + best.depth + ' places' };
  };
  // ---- C-4 (re-rating 2026-10-17): ONE OUTLIER READING IS NOT THE BASELINE ----
  // "e invoicing in uae: the whole results page moved: 9 of the top 9 places changed since the reading of 2026-10-16, 9 new pages came in"
  // - today's top ten was IDENTICAL to the readings of 2026-10-15 19:48 and 2026-10-16 00:33; the one compared against (2026-10-16 19:58,
  // the same request) was a different page. The baseline is still the newest earlier reading, unless that reading is a one-off: it differs
  // from this reading by half the page or more, while an older reading (up to 3 back, within 21 days) matches this one (under a fifth of
  // the places changed) and differed from the newest by half or more. Then the older, agreeing reading is the baseline and the one-off is
  // named with its figures. A change is never computed against a reading the readings around it contradict.
  const stableReading = (rows, o) => {
    const q = o || {}; const kw = kwKey(q.keyword), dom = bare(q.domain); const before = S(q.before || '9999');
    const since = new Date(Date.parse(before.slice(0, 4) === '9999' ? new Date().toISOString() : before) - (Number(q.days) || 21) * 864e5).toISOString();
    const fallback = prevReading(rows, q);
    const cands = (rows || []).filter(h => h && isDesk(h) && kwKey(h.keyword) === kw && (!dom || bare(h.domain) === dom) && S(h.checked_at) && S(h.checked_at) < before
      && S(h.checked_at) >= since && h.position !== '' && h.position != null && Number(h.position) >= 0 && !poisonedRow(h) && snapOf(h.snapshot_json))
      .sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at))).slice(0, Number(q.max) || 3);
    const latest = fallback && cands.length && S(cands[0].checked_at) === S(fallback.checked_at) ? cands[0] : null;
    if (!latest || cands.length < 2 || !snapOf(q.cur)) return { row: fallback, outlier: null };
    const c0 = churn(latest.snapshot_json, q.cur, {});
    if (!c0.available || c0.changed_pct < CHURN.high_pct) return { row: latest, outlier: null };
    for (const older of cands.slice(1)) {
      const co = churn(older.snapshot_json, q.cur, {}), cl = churn(older.snapshot_json, latest.snapshot_json, {});
      if (co.available && cl.available && co.changed_pct < CHURN.still_pct && cl.changed_pct >= CHURN.high_pct) {
        const at = (x) => S(x).slice(0, 16).replace('T', ' ');
        return { row: older, outlier: { at: S(latest.checked_at), changed: c0.changed, depth: c0.depth, vs_older: cl.changed, older_at: S(older.checked_at), older_changed: co.changed,
          text: 'the reading of ' + at(latest.checked_at) + ' UTC was a one-off: it differed from this reading in ' + c0.changed + ' of the top ' + c0.depth + ' places and from the reading before it in ' + cl.changed
            + ', while this reading matches the reading of ' + at(older.checked_at) + ' UTC (' + co.changed + ' changed) - so movement is measured against that one' } };
      }
    }
    return { row: latest, outlier: null };
  };
  // the label beside a "N of top M changed" figure, in words, each one defined in the report's footer (BAND_TERMS)
  const BAND_WORD = { high: 'most of the page moved', some: 'part of the page moved', still: 'barely moved', noise: 'within noise' };
  const BAND_TERMS = 'Labels: "most of the page moved" = half the places or more changed occupant; "part of the page moved" = a fifth or more; "barely moved" = less; '
    + '"within noise" = no more places changed than in two readings of the same page taken minutes apart, so it is not called movement at all';
  const bandWord = (b) => BAND_WORD[S(b)] || S(b);
  // a measured change, judged against that noise: no larger than it = 'noise', and every severity word is withheld
  const withNoise = (ch, nz) => {
    if (!ch || !ch.available || !nz) return ch;
    const out = { ...ch, noise: nz };
    if (ch.changed <= nz.changed) { out.band = 'noise'; out.within_noise = true; }
    return out;
  };
  // ---- B6-8 (2026-10-16, benchmark area 6): A MOVE IS THE SITE'S OWN ONLY WHEN IT BEATS THE PAGE'S OWN CHURN ----
  // Since v4.2 a move of five places was "a drop" whatever the results page around it did; B6-2 put the measurement beside it, and the
  // label stayed the same. Now the label follows the measurement: the page's own move when the page around it held (fewer than half of
  // the top places changed occupant) AND the move is more than twice what the other pages present in both readings moved on average
  // (and more than two places); "the results page moving" when it did not; "one reading against one reading" when the page's change is
  // no larger than two readings of one moment show (R88); and "not compared", no verdict at all, when the earlier reading cannot be
  // compared. The size of a listed move stays five places. These are stated rules: no tool publishes a per-keyword threshold.
  const MOVE = { min_places: 5, others_factor: 2, others_floor: 2,
    rule: 'a move is called your page\'s own only when the other results on the page held (fewer than half of them changed place among themselves) and the move is more than twice the average move of the other pages present in both readings, and more than 2 places; a stated rule, not a measurement' };
  const moveKind = (delta, ch) => {
    if (delta == null || !Number(delta)) return null;
    const size = Math.abs(Number(delta)) >= 100 ? null : Math.abs(Number(delta));   // +-100 = came into / fell out of the depth checked
    const sizeText = size == null ? (Number(delta) > 0 ? 'came into the top 50' : 'fell out of the top 50') : 'moved ' + size + ' place' + (size === 1 ? '' : 's');
    if (!ch || !ch.available) return { kind: 'not_compared', own: false, text: 'not compared: ' + ((ch && ch.reason) || 'no earlier reading of the results page is stored') + ', so whether this is your page or the page around it is not said' };
    if (ch.band === 'noise') return { kind: 'within_noise', own: false, text: 'the results page changed no more than two readings of the same moment do (' + ch.changed + ' of the top ' + ch.depth + ' places), so this is one reading against one reading, not a move' };
    // the page without us decides (band_others, from churn's `own` option); a reading compared without it falls back to the whole page
    const band = ch.band_others || ch.band;
    const chg = ch.band_others ? ch.changed_others + ' of the other ' + ch.depth_others + ' results changed place' : ch.changed + ' of the top ' + ch.depth + ' places changed occupant';
    if (band === 'high') return { kind: 'with_page', own: false, text: 'the results page moving: ' + chg + ', so this is not necessarily about your page' };
    const others = ch.mean_move_others != null ? Number(ch.mean_move_others) : (Number(ch.mean_move) || 0);
    const ref = Math.max(MOVE.others_floor, MOVE.others_factor * others);
    if (size != null && size <= ref) return { kind: 'with_page', own: false, ref, text: 'the results page moving: your page ' + sizeText + ' and the other pages present in both readings moved ' + others + ' on average, so this move is no larger than the page\'s own churn' };
    return { kind: 'own', own: true, ref, text: 'your page\'s own move: it ' + sizeText + ' while ' + chg + ' and the other pages moved ' + others + ' place' + (others === 1 ? '' : 's') + ' on average' };
  };

  // ---- B6-6 (2026-10-16, benchmark area 6, criterion 2.10): TWO OF THE SITE'S OWN PAGES ON ONE RESULTS PAGE ----
  // Semrush has a cannibalisation tab. We had nothing, and the stored snapshot could not have shown it: it kept one URL per site. The
  // snapshot now keeps how many of our pages the answer held and which. Silent when there is one; "not checked" (never "none") for a
  // reading stored before the count was kept. "Preferred" = the page Google placed higher in THIS reading; if the previous reading ranked
  // a different page of ours, that is said too.
  const cannibal = (cur, o) => {
    const q = o || {}; const x = unpack(cur, null);
    if (!x || x.unavailable) return { checked: false, found: false, count: null, pages: [], reason: 'this check could not read the results page' };
    if (x.own_hidden) return { checked: false, found: false, count: null, pages: [], reason: 'Google showed your results behind redirect links on this page, so whether two of your pages compete could not be told' };
    if (x.own_n == null) return { checked: false, found: false, count: null, pages: [], reason: 'this reading was stored before a second page of the site was kept' };
    const n = Number(x.own_n) || 0;
    const pages = (Array.isArray(x.own) ? x.own : []).map(e => ({ position: Number(e && e.p) || 0, url: S(e && e.u) })).filter(e => e.position > 0 && e.url).sort((a, b) => a.position - b.position);
    if (n < 2 || pages.length < 2) return { checked: true, found: false, count: n, pages: [] };
    const preferred = pages[0];
    const prevUrl = S(q.previous_url);
    const switched = !!prevUrl && urlKey(prevUrl) !== urlKey(preferred.url);
    const kw = S(q.keyword);
    const text = (n === 2 ? 'Two' : String(n)) + ' of your pages appear on the results page' + (kw ? ' for "' + kw + '"' : '') + ' (top ' + (Number(q.depth) || 50) + ' of this check): '
      + pages.map(p => p.url + ' at #' + p.position).join(' and ') + (n > pages.length ? ' (and ' + (n - pages.length) + ' more)' : '')
      + '. Google prefers ' + preferred.url + ' today: it is the higher of them in this reading.'
      + (switched ? ' In the previous reading' + (q.previous_at ? ' (' + S(q.previous_at).slice(0, 10) + ')' : '') + ' it ranked ' + prevUrl + ' instead, so Google is changing which of your pages it shows.' : '')
      + ' Pages that compete for one search split its signals: choose one page for it and make the other point to it (merge it, redirect it, or link to it with this search\'s words).';
    return { checked: true, found: true, count: n, pages, preferred, previous_url: prevUrl || null, switched, text, basis: 'observed: the URLs of this site in the stored reading of this check' };
  };

  // ---- B6-10 (2026-10-16, benchmark area 6, Ahrefs parity): WHO TOOK THE PLACE ----
  // Ahrefs warns when a target URL is outranked. Our report said the number fell; the two stored snapshots name everybody above us in both
  // readings, so the domains above the target now that were not above it then are named, with where they were. Refuses (with the
  // reason) when either reading cannot be read, when we were not ranking before, or when we were below the depth the previous reading kept.
  const outranked = (prev, cur, o) => {
    const q = o || {}; const our = bare(q.domain);
    const none = (reason) => ({ available: false, reason, domains: [], text: '' });
    const P = unpack(prev, null), C = unpack(cur, null);
    if (!C || C.unavailable || !Array.isArray(C.top) || !C.top.length) return none('this check could not read the results page');
    if (!P || P.unavailable || !Array.isArray(P.top) || !P.top.length) return none('no earlier stored reading of this results page to compare with');
    if (poisonedSnap(C) || poisonedSnap(P)) return none('a reading holds Google redirect links with no site behind them, so who moved above you cannot be told');
    if (S(P.device || 'desktop') !== S(C.device || 'desktop')) return none('the two readings are of different devices');
    const pp = Number(q.previous_position), cp = Number(q.position);
    if (!(pp > 0)) return none(pp === 0 ? 'your page was not in the top 50 in the previous reading, so nobody moved above it' : 'the previous position could not be read');
    if (!Number.isFinite(cp) || cp < 0) return none('this check could not read your position');
    const rows = (s) => s.top.map(e => ({ p: Number(e && e.p) || 0, h: hostOf(S(e && e.u)) })).filter(e => e.p > 0 && e.h);
    const pDepth = Math.max(0, ...P.top.map(e => Number(e && e.p) || 0));
    if (pp > pDepth) return none('your page was at #' + pp + ' in the previous reading and that reading kept the top ' + pDepth + ' only, so who was above it then is not fully known');
    const bestP = new Map(); for (const e of rows(P)) if (!isOurs(e.h, our) && (!bestP.has(e.h) || e.p < bestP.get(e.h))) bestP.set(e.h, e.p);
    const domains = [];
    for (const e of rows(C).sort((a, b) => a.p - b.p)) {
      if (isOurs(e.h, our) || (cp > 0 && e.p >= cp) || domains.some(d => d.domain === e.h)) continue;
      const b = bestP.has(e.h) ? bestP.get(e.h) : null;
      if (b != null && b < pp) continue;   // it was above us then too
      domains.push({ domain: e.h, position: e.p, previous: b });
    }
    const target = S(q.target_url) || 'your page';
    const text = domains.length ? 'Outranked since the reading of ' + (S(q.previous_at).slice(0, 10) || 'the previous check') + ': '
      + domains.slice(0, 4).map(d => d.domain + ' (now #' + d.position + ', ' + (d.previous == null ? 'not in the top ' + pDepth + ' then' : 'was #' + d.previous + ', below your page then') + ')').join(', ')
      + (domains.length > 4 ? ' and ' + (domains.length - 4) + ' more' : '') + ' moved above ' + target + ' (#' + pp + ' then, ' + (cp > 0 ? '#' + cp : 'not in the top 50') + ' now).' : '';
    return { available: true, reason: '', domains, text, previous_position: pp, position: cp, target_url: S(q.target_url) || null, basis: 'measured: the two stored top-ten readings' };
  };

  // ---- B6-14 (2026-10-16, benchmark area 6, gap G6-6): ONE SHARE OF VOICE OVER MANY KEYWORDS, WEIGHTED BY WHAT THEY ARE WORTH TO THE SITE ----
  // The summary averaged the per-keyword shares unweighted, so 40% of a search nobody makes counted as much as 4% of the head term (Ahrefs
  // and AccuRanker weight by volume). The weight here is the site's OWN Search Console impressions per query (seo_query_history, the
  // newest stored 28-day period only: the table only grows), first-party and free. Impressions count only searches in which Google showed
  // the site, so a keyword it does not appear for yet would weigh nothing; the weight is therefore used only when every keyword read has
  // impressions (AUDIT F-4), and otherwise the figure is the unweighted mean, labelled so.
  const WEIGHT = { min_keywords: 2,
    basis: 'weighted by your own Search Console impressions for each keyword (the newest stored 28-day period), only when every keyword has impressions; otherwise the plain average, because a keyword you are not shown for would weigh nothing' };
  const weightedVoice = (items, rows, o) => {
    const q = o || {}; const dom = bare(q.domain);
    const its = (items || []).filter(x => x && x.share_of_voice != null && Number.isFinite(Number(x.share_of_voice)));
    const unweighted = its.length ? r1(its.reduce((s, x) => s + Number(x.share_of_voice), 0) / its.length) : null;
    if (!its.length) return { value: null, unweighted: null, weight: 'none', keywords: 0, weighted_keywords: 0, period_end: null, note: 'no results page was read, so no share of voice can be modelled' };
    const mine = (rows || []).filter(r => r && !r.error && S(r.query) && (!dom || bare(r.domain) === dom));
    const period = mine.reduce((m, r) => S(r.period_end) > m ? S(r.period_end) : m, '');
    const imp = new Map();
    for (const r of mine.filter(r => S(r.period_end) === period).sort((a, b) => S(a.checked_at).localeCompare(S(b.checked_at)))) imp.set(kwKey(r.query), Math.max(0, Number(r.impressions) || 0));
    const w = its.map(x => ({ keyword: S(x.keyword), share_of_voice: Number(x.share_of_voice), impressions: imp.has(kwKey(x.keyword)) ? imp.get(kwKey(x.keyword)) : null }));
    const withW = w.filter(x => x.impressions > 0);
    const total = withW.reduce((s, x) => s + x.impressions, 0);
    const base = { unweighted, keywords: its.length, weighted_keywords: withW.length, period_end: period || null, per_keyword: w.slice(0, 30) };
    if (!mine.length) return { ...base, value: unweighted, weight: 'none', note: 'unweighted: no Search Console data is stored for this site, so every keyword counts the same' };
    if (withW.length < WEIGHT.min_keywords) return { ...base, value: unweighted, weight: 'none', note: 'unweighted: ' + (withW.length ? 'only one' : 'none') + ' of these ' + its.length + ' keywords had Search Console impressions in the 28 days to ' + period + ', too few to weight by, so every keyword counts the same' };
    // AUDIT F-4 (2026-12-12): a keyword with no impressions is almost always one where the site is not shown, i.e. a 0% share. Weighting
    // by impressions dropped exactly those keywords, so the more of its ladder the site was absent from, the HIGHER the headline (25%/20%
    // over 2 of 5 keywords printed 22.9% against 9% unweighted). The weight is used only when every keyword read has impressions.
    const left = its.length - withW.length;
    if (left > 0) return { ...base, value: unweighted, weight: 'none', impressions: total,
      note: 'unweighted: ' + left + ' of these ' + its.length + ' keywords had no Search Console impressions in the 28 days to ' + period
        + ', and weighting by impressions would let the keywords where you are not shown weigh nothing' };
    const value = r1(withW.reduce((s, x) => s + x.share_of_voice * x.impressions, 0) / total);
    return { ...base, value, weight: 'impressions', impressions: total,
      note: 'weighted by your Search Console impressions: ' + total + ' impressions over all ' + its.length + ' keywords, 28 days to ' + period + '; the unweighted average is ' + unweighted + '%' };
  };
  return { hidden, unreadRow, weekOf, unreadWeeks, unreadNote, poisonedSnap, poisonedRow, MOVE, moveKind, cannibal, outranked, WEIGHT, weightedVoice, CTR, SUM_CTR, METHOD, AIO_KEEP, AIO_SOURCE, keepAt, CHURN, read, features, typeList, ourRank, landscape, voice, snapshot, pack, unpack,
    featureLine, featureChips, churn, churnNone, churnText, moveNote, bare, hostOf, isOurs, listOf, weight, urlKey, serpHosts, prevReading, stableReading, bandWord, BAND_TERMS, noise, withNoise };
})();
// Shared cost kit (G23 + the estimate recalibration, 2026-10-13; FIX_PLAN G23, RESULTS §0b / §2.10).
//
// Two things were wrong with the money this engine reports.
//
// 1. **Claude's cost was a range, not a number.** Three Opus nodes stream (`streaming: true`, required above ~21k tokens because the
//    Anthropic SDK's 10-minute rule: `calculateNonstreamingTimeout` throws above 128000 * 10/60 = 21,333), and n8n records only
//    `tokenUsageEstimate` for them — which a Code node cannot read either, nor can it read the real `tokenUsage` of the non-streaming
//    nodes, because usage rides the `ai_languageModel` connection and the data proxy only ever reads `main`. The re-rating could put
//    Claude's spend no closer than "$1.6-3.0", and `seo_run_ledger.settled_usd` stored the per-mode *reservation* while every reader took
//    it for a measured cost. CC.callCost / CC.runCost price every Claude call from what the run really knows — the characters the prompt
//    actually interpolates, the characters the node answered with, and the thinking budget of its effort level — and every figure they
//    return carries `estimated: true` and a one-line basis. Nothing measured is ever folded into an estimate without saying so.
//
// 2. **The per-mode estimates were far from the money**, which is why the guard refused five customer runs that would have cost a
//    fraction of what it reserved (RESULTS §0b: `ai_visibility` reserved $0.06 and cost $0.79; backlinks $0.04 for $0.37; the full report
//    $0.25 for $0.41; the written page reserved $1.23 and cost about $0.46). CC.pick resolves one request to its estimate, and CC.readCal
//    / CC.calRow make that estimate **self-correcting**: when a run settles, the mode's rolling figure in `seo_cache` (`cost:<kind>:<mode>`)
//    moves toward what that run cost, and the estimate the guard then uses is `max(rolling x CC.HEADROOM, the recent maximum)` — so an
//    estimate can fall as a mode gets cheaper but can **never** sit below what the mode has actually cost recently. The shipped tables
//    stay the fallback for a mode with no history, and CC.CAP stops one freak run from locking the guard.
//
// 3. **The monthly reconciliation.** The character-based figure is an estimate, so it needs a reality check the engine cannot do by
//    itself: once a month the owner downloads the Anthropic Console usage export and `reconcile_claude_cost.py` compares it with the
//    month's ledger rows per model, then writes one correction factor per model family into `seo_cache` (`cost:factor:claude`).
//    CC.readCal picks those factors up and CC.callCost applies them, so the next month's estimates are already corrected.
//
// 4. **B-A8 / B-A5 (2026-10-15, build section 62).** Two of those figures stopped being estimates. The free Anthropic token counter now
//    counts the exact prompt and the exact answer of the three streaming Opus nodes on the main path, where a Code node can read them
//    (CC.countUsage, section 0b below), so only the thinking those calls did is still modelled; and every settle takes a second free
//    `appendix/user_data` reading so a run that was ALONE in flight is costed from the account itself (CC.dfsRun, section 5c).
//
// Used by: Rate Limit and Run Ledger Row (the guard), the five report builders' run ledger, Run Ledger Settle, Cost Calibration Row,
// the monitors' ledger settle, reconcile_claude_cost.py and harness scenarios S60 and S72.
const CC = (() => {
  // Anthropic list prices per MILLION tokens (the baseline the re-rating priced its token counts at). A model we do not know is priced
  // at the dearest one we use: an unknown model must never make a run look cheaper than it is.
  const PRICES = {
    'claude-opus-5-5': { in: 4, out: 20 }, 'claude-opus-5': { in: 4, out: 20 },
    'claude-sonnet-5-5': { in: 2, out: 10 }, 'claude-sonnet-5': { in: 2, out: 10 },
    'claude-haiku-4-5-20251001': { in: 1, out: 5 }, 'claude-haiku-4-5': { in: 1, out: 5 },
  };
  const UNKNOWN = { in: 4, out: 20 };
  // English prose and the JSON the prompts interpolate both sit near 3.7 characters a token for Claude's tokeniser; a lower figure would
  // flatter the estimate, so this is the conservative end of what the live runs showed.
  const CHARS_PER_TOKEN = 3.7;
  // adaptive thinking spends part of maxTokensToSample before the answer, and it counts as OUTPUT tokens (CLAUDE.md: thinking tokens count
  // against maxTokensToSample). Share of the budget by effort, from the three Opus nodes of exec 521 (27,365 in / 16,426 out reported as
  // `tokenUsageEstimate` against ~11k tokens of real answer).
  const THINK_SHARE = { low: 0.05, medium: 0.1, high: 0.2 };
  // B-8 / A-27 (re-rating 2026-10-17): that budget share is right for nothing we can check. On the NON-streaming adaptive-thinking
  // nodes n8n records the real `tokenUsage`, whose output count INCLUDES the thinking (Anthropic bills thinking as output), and on
  // execs 760 / 764 / 765 / 767 / 770 it exceeded the counted answer by about 50 tokens a call (Content Reviewer 2,258 vs 2,208;
  // 3,959 vs 3,909; 1,535 vs 1,484) — while the budget share added 1,638-3,277 per node and put the ledger 19-31% above n8n. Adaptive
  // thinking at low / medium effort mostly does not think on these tasks. So a non-streaming call is modelled at the thinking it was
  // SEEN to do, a little above the measured gap; only a streaming call (where n8n reports no usage, so nothing can check it) keeps the
  // budget share, and its basis says so.
  const THINK_SEEN = 64;
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const r4 = (v) => +n0(v).toFixed(4);
  const family = (model) => {
    const m = String(model || '').toLowerCase();
    return /opus/.test(m) ? 'opus' : /sonnet/.test(m) ? 'sonnet' : /haiku/.test(m) ? 'haiku' : 'other';
  };
  const priceOf = (model) => PRICES[String(model || '')] || PRICES[String(model || '').replace(/-\d{8}$/, '')] || UNKNOWN;
  const tokensOf = (chars) => Math.ceil(n0(chars) / CHARS_PER_TOKEN);

  // ---- 0b. B-A8 (2026-10-15): the tokens Anthropic itself counted -------------------------------------------------------------
  // Everything below used to be an estimate, because nothing a Code node can reach reports token usage. That was checked against the
  // running instance on 2026-10-15 rather than assumed, and the three places it dies are:
  //   * `@langchain/anthropic` 1.5.6 `_generate`: for a STREAMING call it returns `{ generations: [{ text, message }] }` with **no
  //     `llmOutput`** at all — the usage Anthropic sends on `message_delta` survives only on `message.usage_metadata`;
  //   * n8n's `LmChatAnthropic` reads `result?.llmOutput?.usage`, finds nothing and falls back to `{input_tokens: 0, output_tokens: 0}`,
  //     so `N8nLlmTracing` records `tokenUsageEstimate` (a tiktoken guess) instead of `tokenUsage`;
  //   * and even for the NON-streaming nodes, where n8n does record real `tokenUsage`, it lands on the model node's `ai_languageModel`
  //     connection — and `WorkflowDataProxy` only ever reads `taskData.data.main`, so `$('Claude - Critic')` throws "No data found from
  //     `main` input". No Code node in any workflow can read a single reported token.
  // So the measurement has to arrive on the main path, and it does: *Count Prompt (…)* / *Count Answer (…)* ask Anthropic's **free**
  // `/v1/messages/count_tokens` endpoint to count the exact prompt the run rendered and that prompt plus the exact answer it got back.
  // `counted` carries the two answers; the difference is the answer's own tokens, counted by the same tokeniser that bills them.
  // What a counter cannot see is the THINKING the model did before answering: those tokens are billed as output and are never returned.
  // They stay modelled from the node's effort budget and are the only part of such a call that is still an estimate — Rule 1: a figure
  // is measured and says what measured it, modelled and says from what, or not available and says why.
  const COUNTER = 'Anthropic /v1/messages/count_tokens';
  const countUsage = (c) => {
    const o = (c || {}).counted;
    if (!o || typeof o !== 'object') return null;
    const p = Math.round(n0(o.prompt_tokens)), t = Math.round(n0(o.total_tokens));
    if (!(p > 0) || !(t > p)) return null;          // one of the two probes did not answer: nothing usable, fall back and say so
    return { in_tokens: p, out_tokens: t - p, source: String(o.source || COUNTER) };
  };

  // ---- 1. one Claude call ----------------------------------------------------------------------------------------------------
  // `call`: { node, model, prompt_chars, output_chars, max_tokens, effort, streaming, calls, usage, counted }
  // Three ways to price it, best first, and the answer always says which one it used:
  //   `usage`    — reported token usage (promptTokens / completionTokens). Whole call MEASURED, characters ignored. n8n never hands
  //                this to a Code node today (see above), but a call that ever does report it must never be replaced by an estimate.
  //   `counted`  — B-A8 / B-F1: { prompt_tokens, total_tokens, rounds } from the free token counter — the TOTAL it answered with and
  //                how many of this node's calls that total covers. Input and answer are MEASURED; only the thinking budget stays
  //                modelled, and only that part lands in `estimated_usd`.
  //   characters — the fallback, everything estimated, exactly as before.
  const callCost = (call, factors) => {
    const c = call || {}, f = factors || {};
    const model = String(c.model || ''), fam = family(model), price = priceOf(model);
    const factor = n0(f[fam]) > 0 ? Number(f[fam]) : 1;
    const calls = Math.max(1, Math.round(n0(c.calls) || 1));
    const u = c.usage && (n0(c.usage.promptTokens) || n0(c.usage.completionTokens)) ? c.usage : null;
    let cnt = u ? null : countUsage(c);
    // R47 / R69 / R80 (2026-10-16, re-rating 2026-10-15): the counter was sent `String(output)`, so every STRUCTURED answer reached it as
    // the 15 characters "[object Object]" and came back as 4-6 answer tokens labelled "measured" — 16 agents, 15-67% low. The builders
    // now send the answer as the model wrote it (JSON for a parsed object); this is the net under that fix. A count that saw far fewer
    // answer tokens than the answer's own characters can hold (under a quarter of the characters-a-token figure, on an answer of more
    // than 200 characters a call) did not see the answer, so it is not a measurement: the call falls back to characters and says why.
    let unseen = '';
    if (cnt) {
      const cov = Math.max(1, Math.round(n0((c.counted || {}).rounds) || 1));
      const perChars = n0(c.output_chars) / cov, perCounted = cnt.out_tokens / cov;
      if (perChars > 200 && perCounted < (perChars / CHARS_PER_TOKEN) * 0.25) {
        unseen = 'the token counter answered for ' + cnt.out_tokens + ' answer token(s) where the answer holds ' + Math.round(n0(c.output_chars))
          + ' characters, so it did not see the answer and is not used';
        cnt = null;
      }
    }
    // R57 (2026-10-16): an agent that n8n re-ran after a failed answer (a parser that refused the format; `retryOnFail`) called its model
    // twice and kept one answer. `retries` is how many extra model runs the model node itself recorded; they are in `calls` and priced
    // as repeats of the call the run can see.
    const retries = Math.max(0, Math.round(n0(c.retries)));
    // how many of this node's `calls` the two counts actually cover, and what ONE of those calls cost in tokens.
    // B-F1 (2026-10-15, build section 76): `counted` carries the TOTAL the counter answered with and `rounds` says how many calls
    // that total covers, because a node may answer once per item — the keyword screen runs once per chunk of 80 candidates, so its
    // counter chain fires once per chunk and the chunks are summed. With one call the two readings are the same number, which is
    // why every figure section 62 measured is unchanged. The Editor still runs once per QA round with only the LAST round on the
    // main path, so the rest are REPEATED from it and stay modelled, not measured.
    const covers = cnt ? Math.max(1, Math.round(n0((c.counted || {}).rounds) || 1)) : 0;
    const rounds = cnt ? Math.min(calls, covers) : 0;
    const perIn = cnt ? cnt.in_tokens / covers : 0, perOut = cnt ? cnt.out_tokens / covers : 0;
    // LLM-LIMITS (2026-10-27, llm_limits.py): every Claude node now has a ceiling far above what it writes (thinking + the whole output
    // must always fit), so the ceiling is room, not spend. The call table carries `think_model`, the thinking one call is priced at:
    // 'seen' = the measured THINK_SEEN figure, a number = the effort budget the node was priced at before the ceiling was raised.
    // A call without it (an older table, a hand-built spec) keeps the rule it always had.
    const tm = c.think_model;
    const seenThink = !!c.effort && (tm === 'seen' || ((tm === undefined || tm === null || tm === '') && !c.streaming));   // B-8 / A-27: a non-streaming call is modelled at the thinking it was seen to do
    const declaredThink = !seenThink && tm !== undefined && tm !== null && tm !== '' && Number.isFinite(Number(tm)) ? Math.max(0, Math.round(Number(tm))) : null;
    const budget = !c.effort ? 0 : seenThink ? THINK_SEEN * calls
      : (declaredThink !== null ? declaredThink : Math.round(n0(c.max_tokens) * (THINK_SHARE[String(c.effort)] || 0))) * calls;
    const think = u ? 0 : budget;
    const inTok = u ? n0(u.promptTokens) : cnt ? Math.round(perIn * calls) : tokensOf(c.prompt_chars) * calls;
    const outTok = u ? n0(u.completionTokens) : (cnt ? Math.round(perOut * calls) : tokensOf(c.output_chars) * calls) + think;
    const price1 = (i, o) => r4((n0(i) / 1e6) * price.in * factor + (n0(o) / 1e6) * price.out * factor);
    const usd = price1(inTok, outTok);
    // which half of THIS call is a measurement. A reported usage measures everything; a counted call measures the rounds the counter
    // saw, minus the thinking it cannot see; a character-priced call measures nothing.
    const measured_usd = u ? usd : cnt ? price1(Math.round(perIn * rounds), Math.round(perOut * rounds)) : 0;
    const estimated_usd = r4(usd - measured_usd);
    const retried = retries > 0 ? '; ' + retries + ' of the ' + calls + ' model call(s) were a retry after a failed answer (n8n asked again), priced as a repeat' : '';
    return { node: String(c.node || ''), model, family: fam, calls, retries, in_tokens: inTok, out_tokens: outTok, think_tokens: think,
      usd, measured_usd, estimated_usd, measured: !!(u || cnt) && estimated_usd <= 0,
      counted: !!cnt, counted_rounds: rounds, counter: cnt ? cnt.source : '', streaming: !!c.streaming, factor, count_unseen: !!unseen,
      basis: u ? 'measured: the token usage this call reported' + retried
        : cnt ? 'measured: ' + cnt.source + ' counted ' + cnt.in_tokens + ' prompt and ' + cnt.out_tokens + ' answer token(s)'
            + (covers > 1 ? ' across ' + covers + ' call(s)' : '')
            + (calls > rounds ? ', repeated for the ' + (calls - rounds) + ' round(s) the counter did not see' : '')
            + (think > 0 ? '; the ' + think + ' thinking token(s) it cannot see are modelled ' + (seenThink
              ? 'at the ' + THINK_SEEN + ' a call n8n\'s reported output was seen to exceed the counted answer by (2026-10-17)'
              : 'from the ' + String(c.effort) + ' effort budget') : '')
            + retried
            + (estimated_usd > 0 ? ' ($' + estimated_usd.toFixed(4) + ' of $' + usd.toFixed(4) + ' is modelled)' : '')
        : 'estimated: prompt and answer characters at ' + CHARS_PER_TOKEN + ' characters a token'
            + (think > 0 ? ' plus the thinking budget' : '') + retried + (unseen ? '; ' + unseen : '') };
  };

  // ---- 2. one run's Claude cost ---------------------------------------------------------------------------------------------
  // Measured and estimated money are kept apart and both are reported; `estimated` is true as soon as one cent of it is an estimate.
  // B-A8 (2026-10-15): the split is now taken PER CALL, not per call-bucket. A node whose tokens Anthropic counted contributes its
  // prompt and answer to `measured_usd` and only its modelled thinking budget to `estimated_usd` — before this, one estimated cent
  // anywhere in a call threw the whole call's money into the estimated half.
  const runCost = (calls, factors) => {
    const out = { usd: 0, measured_usd: 0, estimated_usd: 0, estimated: false, calls: 0, in_tokens: 0, out_tokens: 0,
      by_node: {}, models: {}, streaming_nodes: [], counted_nodes: [], think_usd: 0, basis: '' };
    const charNodes = [];
    for (const c of (calls || [])) {
      const r = callCost(c, factors);
      if (!r.usd && !r.calls) continue;
      out.usd = r4(out.usd + r.usd);
      out.measured_usd = r4(out.measured_usd + r.measured_usd);
      out.estimated_usd = r4(out.estimated_usd + r.estimated_usd);
      out.calls += r.calls; out.in_tokens += r.in_tokens; out.out_tokens += r.out_tokens;
      if (r.node) out.by_node[r.node] = { usd: r.usd, model: r.model, in_tokens: r.in_tokens, out_tokens: r.out_tokens,
        measured_usd: r.measured_usd, estimated_usd: r.estimated_usd, estimated: !r.measured, counted: r.counted, basis: r.basis };
      out.models[r.family] = r4((out.models[r.family] || 0) + r.usd);
      if (r.counted) { if (r.node) out.counted_nodes.push(r.node); out.think_usd = r4(out.think_usd + r.estimated_usd); }
      else if (r.measured_usd <= 0 && r.node) charNodes.push(r.node);
      // "reports no token usage" is only true of a streaming node nothing measured; a counted one reports its tokens through the counter
      if (r.streaming && !r.counted && !r.measured && r.node) out.streaming_nodes.push(r.node);
    }
    out.estimated = out.estimated_usd > 0;
    out.measured_share = out.usd > 0 ? +((out.measured_usd / out.usd) * 100).toFixed(1) : null;
    const counted = out.counted_nodes.length
      ? '; $' + out.measured_usd.toFixed(4) + ' of it is measured — ' + COUNTER + ' counted the prompt and the answer of '
        + out.counted_nodes.length + ' node(s) (' + out.counted_nodes.join(', ') + ')'
        + (out.think_usd > 0 ? ' and only their $' + out.think_usd.toFixed(4) + ' of thinking is modelled from the effort budget' : '')
      : '';
    out.basis = out.estimated
      ? (charNodes.length || !out.counted_nodes.length
          ? 'estimated: prompt and answer characters at ' + CHARS_PER_TOKEN + ' characters a token plus the thinking budget, at the Anthropic list prices'
            + (out.streaming_nodes.length ? ' (' + out.streaming_nodes.length + ' streaming node(s) report no token usage: ' + out.streaming_nodes.join(', ') + ')' : '')
            + (counted ? counted : (out.measured_usd > 0 ? '; $' + out.measured_usd.toFixed(4) + ' of it is measured token usage' : ''))
          : 'measured: ' + COUNTER + ' counted the prompt and the answer of every call (' + out.counted_nodes.join(', ')
            + '); the $' + out.think_usd.toFixed(4) + ' of thinking no counter can see is modelled from the effort budget')
      : out.usd > 0 ? 'measured: reported token usage at the Anthropic list prices' : 'no Claude call ran';
    return out;
  };

  // ---- 3. the per-mode estimates the guard reserves -------------------------------------------------------------------------
  // Shipped defaults, recalibrated on 2026-10-13 from the measured runs of docs/system-review-2026-10-13/RESULTS.md (both passes).
  // `ai` = Claude money, `dfs` = DataForSEO money. Every value is ABOVE the measured figure beside it and never below it.
  const EST = {               // measured Claude cost of that run →
    content: 0.8,             // 0.587 (exec 521; $0.438 of it the three Opus streaming nodes) — was 1.20
    report: 0.16,             // 0.105 (exec 519, the follow-up keyword report) — was 0.30
    verdict: 0.16,            // 0.108 (exec 486) — was 0.20
    discover: 0.24,           // 0.165 (exec 518) — was 0.35
    ladder: 0.18,             // 0.115 (exec 495) — was 0.55
    full: 0.08,               // 0.049 (exec 523) — was 0.25
    site_audit: 0,            // 0     (execs 497 / 513: an audit calls no model)
    describe: 0.03,           // 0.012 (exec 485)
    ai_visibility: 0.14,      // 0.095 (exec 526) — was 0.06, the worst of the five refusals
    backlinks: 0.06,          // 0     this run; the Link Analyst does run on a full check — was 0.04
    track: 0, published: 0, checkin: 0, profile: 0, case_study: 0,   // these spawn the work that costs; each spawn reserves its own row
    // KI (2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md §7, R5 prices): no run yet, so these are the design's ceilings, not measured
    competitors: 0,           // FX-L: the worker calls no model (fixes/E2.md 7.1); the tie-break of DESIGN.md §2.5 is not built
    keyword_research: 0.45,   // KI-JUDGE (2026-11-12): Claude Opus 5.5 judges up to 300 searches with their top results; $1.03 for 996 offline (fixes/JUDGE.md)
  };
  const DFS_EST = {           // measured DataForSEO cost of that run →
    crawl: 0.09,              // 0.09   (execs 497 and 513, both exactly)
    full: 0.55,               // 0.4094 (exec 523) — was 1.00, set before D7 stopped the report paying for WHOIS
    content: 0.04,            // 0.0221 (exec 521) — was 0.08
    verdict: 0.04,            // 0.0221 (exec 486) — was 0.06
    report: 0.04,             // 0.0221 (exec 519)
    discover: 0.40,           // 0.2552 (exec 518) + 16 live checks now 30 deep with the AI Overview (+$0.004 each, KW-SERP 2026-10-21) = 0.3192 — was 0.34
    ladder: 0.31,             // 0.1162 (exec 495) + 24 results-page calls at $0.006 (30 deep + AI Overview, KW-SERP 2026-10-21) = 0.2602 — was 0.21
    ai_visibility: 0.95,      // 0.7946 (exec 526) — was 0.60, below the money
    backlinks: 0.5,           // 0.3727 (execs 528 / 529)
    competitors: 0.35,        // KI (2026-11-08, CONTRACTS.md §7): up to 20 results pages + domain overlap + the chosen set's profiles (R5 prices); no run yet
    keyword_research: 0.90,   // KI: Labs ideas / suggestions / keyword data, autocomplete, up to 60 results pages, the gap (R5 prices); no run yet
    assess: 0.04,             // 0.0254 per check (execs 487-489) + its results page 30 deep with the AI Overview ($0.006, KW-SERP 2026-10-21) = 0.0314 — was 0.034
  };
  const ALPHA = 0.3;          // how fast the rolling figure follows the last settle
  const HEADROOM = 1.25;      // the guard reserves a quarter more than the rolling figure
  const KEEP = 8;             // the recent window whose maximum the estimate may never fall below
  const CAP = 5;              // and never more than five times the shipped default: one freak run may not lock the guard
  const PANEL_QUOTE_MAX = 150;   // W2-FIX: an on-demand AI panel quote is taken up to AIP's max_run_usd (v5/code/_ai_panel.js LIMITS), never above
  const calKey = (kind, mode) => 'cost:' + kind + ':' + mode;
  const FACTOR_KEY = 'cost:factor:claude';
  const MODEL_PREFIX = 'cost:model:';   // one row per model family: what this engine thinks it spent on it THIS month

  // which estimate keys a request uses. One source for Rate Limit, Run Ledger Row, Run Ledger Settle and the reconciliation.
  const keysFor = (kind, d) => {
    const r = d || {}, m = String(r.mode || '');
    if (kind === 'ai') {
      const k = m === 'site_description' ? ['describe']
        : m === 'audit' ? [r.include_full_report ? 'full' : 'site_audit']
        : m === 'discover' ? ['discover']
        : m === 'keyword' ? [r.verdict_only ? 'verdict' : (r.include_content ? 'content' : 'report')]
        : m === 'backlinks' ? (r.free_only ? [] : ['backlinks'])
        : (m && EST[m] !== undefined) ? [m] : [];
      // R101 (2026-10-16, re-rating D-5): a describe run keeps `need_site_description` on (Use Cached Description leaves it set for
      // `site_description`), so its estimate was describe + describe ($0.06 for a $0.03 mode). The extra key is for OTHER modes only.
      if (r.need_site_description && !k.includes('describe')) k.push('describe');
      return k;
    }
    return m === 'audit' ? (r.include_full_report ? ['full'] : ['crawl'])
      : m === 'discover' ? (r.include_full_report ? ['discover', 'full'] : ['discover'])
      : m === 'keyword' ? [r.verdict_only ? 'verdict' : (r.include_content ? 'content' : 'report')]
      : m === 'backlinks' ? (r.free_only ? [] : ['backlinks'])
      : (m && DFS_EST[m] !== undefined) ? [m] : [];
  };

  // the stored rows of seo_cache (kind 'cost') as one object: a stat per mode per kind, plus the reconciliation's model factors
  const readCal = (rows) => {
    const cal = { ai: {}, dfs: {}, models: {}, factors: {}, factor_note: '', rows: 0 };
    for (const row of (rows || [])) {
      const key = String((row || {}).key || '');
      let v = {}; try { v = JSON.parse(String(row.value || '{}')) || {}; } catch (e) { v = {}; }
      if (key.indexOf(MODEL_PREFIX) === 0) {
        cal.models[key.slice(MODEL_PREFIX.length)] = { month: String(v.month || ''), usd: n0(v.usd), runs: n0(v.runs), updated_at: String(v.updated_at || '') };
        cal.rows++;
        continue;
      }
      if (key === FACTOR_KEY) {
        for (const f of ['opus', 'sonnet', 'haiku', 'other']) if (n0(v[f]) > 0) cal.factors[f] = Number(v[f]);
        cal.factor_note = String(v.note || v.month || '');
        cal.rows++;
        continue;
      }
      const m = key.match(/^cost:(ai|dfs):(.+)$/);
      if (!m) continue;
      cal[m[1]][m[2]] = { mean: n0(v.mean), max: n0(v.max), last: n0(v.last), n: n0(v.n),
        recent: (Array.isArray(v.recent) ? v.recent : []).map(n0), measured: !!v.measured, updated_at: String(v.updated_at || row.updated_at || '') };
      cal.rows++;
    }
    return cal;
  };

  // the estimate for ONE key: the shipped default until the mode has history, then the rolling figure with headroom, and never below
  // what the mode cost in its last CC.KEEP settles.
  const estOf = (kind, key, cal) => {
    const def = n0((kind === 'ai' ? EST : DFS_EST)[key]);
    const st = ((cal || {})[kind] || {})[key];
    if (!st || !st.n) return { usd: def, source: 'default', floor: 0, def };
    // the floor is what the mode has actually cost in its last CC.KEEP settles and is absolute: an estimate may never sit below it.
    // CC.CAP bounds only the rolling part, so a runaway average cannot lock the guard while a genuinely dearer mode still reserves
    // what it costs.
    const recentMax = Math.max(n0(st.max), ...(st.recent || []).map(n0));
    const rolling = +(n0(st.mean) * HEADROOM).toFixed(4);
    const capped = def > 0 ? Math.min(rolling, def * CAP) : rolling;
    return { usd: r4(Math.max(capped, recentMax)), source: 'calibrated', floor: r4(recentMax), def, n: st.n };
  };

  // B-9: how many 200-page plain crawls an audit's crawl is. DataForSEO on-page charges per crawled page, and a page rendered with
  // JavaScript costs 4x (exec 739: $0.36 quoted for 200 pages against $0.09). Pages default to 200, as Normalize Input does.
  const CRAWL_BASE_PAGES = 200, CRAWL_JS_MULT = 4;
  const crawlFactor = (d) => { const r = d || {}; const pages = n0(r.crawl_max_pages) > 0 ? n0(r.crawl_max_pages) : CRAWL_BASE_PAGES;
    const js = r.crawl_js === true || /^(true|yes|1)$/i.test(String(r.crawl_js || ''));
    return +((pages / CRAWL_BASE_PAGES) * (js ? CRAWL_JS_MULT : 1)).toFixed(4); };

  // one request -> what it reserves. `room` is the extra the case-study intake holds back for the page run it spawns.
  const pick = (kind, d, cal) => {
    const keys = keysFor(kind, d);
    let usd = 0, source = 'default', floor = 0;
    // B-9 (re-rating 2026-10-17): the crawl figure is one 200-page plain crawl, whatever the request asked for. Exec 739 asked for a
    // JavaScript crawl ($0.36 quoted for 200 pages, 4x the plain one) and was told $0.11. An audit's crawl is now scaled by the pages it
    // may crawl and by JavaScript (CC.crawlFactor) — the same formula as the app's app/shared/src/cost.ts `crawlFactor`.
    const cf = (kind === 'dfs' && String((d || {}).mode) === 'audit') ? crawlFactor(d) : 1;
    for (const k of keys) { const e = estOf(kind, k, cal); usd += e.usd; floor += e.floor; if (e.source === 'calibrated') source = 'calibrated';
      if (cf !== 1 && k === 'crawl') usd += e.usd * (cf - 1);
      if (cf !== 1 && k === 'full') usd += n0(DFS_EST.crawl) * (cf - 1); }
    const room = (kind === 'ai' && String((d || {}).mode) === 'case_study') ? estOf('ai', 'content', cal).usd : 0;
    // W2-FIX (2026-10-23, docs/ai-visibility-2026-10-23/fixes/W2-FIX.md item 4): an on-demand AI visibility check asks the website's WHOLE panel
    // (its size, engines and options), not the 8-question run the table above was measured on. The web app quotes that panel with the engine's
    // own formula (aiOnDemandRunCost = AIP.cost's full run) and sends it as panel_quote_dfs_usd / panel_quote_ai_usd; the reservation takes the
    // quote when it is LARGER (a caller can only make the guard stricter), never more than PANEL_QUOTE_MAX (AIP's max_run_usd).
    let quoted = 0;
    if (String((d || {}).mode) === 'ai_visibility') {
      const q = n0(kind === 'dfs' ? (d || {}).panel_quote_dfs_usd : (d || {}).panel_quote_ai_usd);
      if (q > usd) { quoted = Math.min(q, PANEL_QUOTE_MAX); usd = Math.max(usd, quoted); }
    }
    // `key` is the PRIMARY estimate key and the one the rolling figure is stored under, so what a settle teaches is read back by the next
    // run of the same shape; `label` names every key the request used (a run that also needs a site description adds `describe`, which
    // only makes that mode's figure a shade conservative — the safe direction).
    return { usd: r4(usd), keys, key: keys[0] || '', label: keys.join('+'), source, floor: r4(floor), room: r4(room),
      crawl_factor: cf,
      basis: (keys.length ? (source === 'calibrated' ? 'calibrated from this mode\'s last settled runs (never below $' + r4(floor).toFixed(4) + ', what it recently cost)' : 'the shipped estimate for ' + keys.join(' + ') + ' (no settled run of this mode yet)') : 'this mode spends nothing here')
        + (cf !== 1 ? '; the crawl scaled x' + cf + ' (up to ' + (n0((d || {}).crawl_max_pages) || CRAWL_BASE_PAGES) + ' pages'
          + (crawlFactor({ crawl_max_pages: CRAWL_BASE_PAGES, crawl_js: (d || {}).crawl_js }) > 1 ? ', rendered with JavaScript at 4x a page' : '') + ')' : '')
        + (quoted ? '; the website\'s whole panel as quoted ($' + r4(quoted).toFixed(4) + (n0((d || {}).panel_quote_panel) ? ', ' + n0((d || {}).panel_quote_panel) + ' questions' : '') + ', its engines and options)' : ''),
      panel_quoted: r4(quoted) };
  };

  // what a settle writes back: the rolling figure moves toward this run's amount, the recent window keeps the floor honest.
  const calStat = (prev, amount, measured) => {
    const a = r4(amount), p = prev && n0(prev.n) ? prev : null;
    const recent = [...((p && p.recent) || []), a].slice(-KEEP);
    return { n: (p ? n0(p.n) : 0) + 1, last: a, mean: r4(p ? n0(p.mean) + ALPHA * (a - n0(p.mean)) : a),
      max: r4(Math.max(p ? n0(p.max) : 0, a)), recent, measured: !!measured, updated_at: new Date().toISOString() };
  };
  // the exact seo_cache row (columns key / kind / site_id / value / updated_at)
  const calRow = (kind, mode, amount, cal, measured) => {
    const stat = calStat(((cal || {})[kind] || {})[mode], amount, measured);
    return { key: calKey(kind, mode), kind: 'cost', site_id: '', value: JSON.stringify(stat), updated_at: stat.updated_at };
  };

  // what the engine thinks it spent on one model family this month, so reconcile_claude_cost.py has something to compare the owner's
  // Anthropic Console export WITH. The figure resets when the month turns; nothing but this engine's own estimates goes into it.
  const monthRow = (family, usd, prev, month) => {
    const same = prev && String(prev.month || '') === String(month);
    const v = { month: String(month), usd: r4((same ? n0(prev.usd) : 0) + n0(usd)), runs: (same ? n0(prev.runs) : 0) + 1,
      estimated: true, updated_at: new Date().toISOString() };
    return { key: MODEL_PREFIX + family, kind: 'cost', site_id: '', value: JSON.stringify(v), updated_at: v.updated_at };
  };

  // ---- 4. the honest split a settled row carries ---------------------------------------------------------------------------
  // Each side is { usd, measured, basis } and may carry its own `measured_usd` when part of it IS reported usage (a content run
  // measures its Sonnet calls and can only estimate its three streaming Opus ones). Nothing is ever rounded into the wrong half.
  const part = (x) => {
    const o = x || {}, usd = r4(o.usd);
    const m = r4(Math.min(usd, o.measured_usd != null ? n0(o.measured_usd) : (o.measured ? usd : 0)));
    return { usd, measured_usd: m, estimated_usd: r4(usd - m) };
  };
  // R31 (2026-10-14): "nothing spent" carries its reason when there is one — a free run has to say WHY it settles nothing, or the row
  // reads exactly like a run whose figure was never computed.
  const word = (p, basis) => p.usd <= 0 ? 'nothing spent' + (basis ? ' (' + basis + ')' : '')
    : p.estimated_usd <= 0 ? 'measured'
    : p.measured_usd <= 0 ? 'ESTIMATED (' + (basis || 'per-mode estimate') + ')'
    : 'PARTLY ESTIMATED: $' + p.measured_usd.toFixed(4) + ' measured, $' + p.estimated_usd.toFixed(4) + ' estimated (' + (basis || 'per-mode estimate') + ')';
  // the one line a settled ledger row carries, so nobody reads an estimate as a measured cost
  const costBasis = (ai, dfs) => {
    const a = part(ai), d = part(dfs);
    return ('Claude $' + a.usd.toFixed(4) + ' ' + word(a, (ai || {}).basis)
      + '; DataForSEO $' + d.usd.toFixed(4) + ' ' + word(d, (dfs || {}).basis)).slice(0, 500);
  };
  const split = (ai, dfs) => {
    const a = part(ai), d = part(dfs);
    return { measured_usd: r4(a.measured_usd + d.measured_usd), estimated_usd: r4(a.estimated_usd + d.estimated_usd),
      cost_basis: costBasis(ai, dfs) };
  };

  // ---- 5. the DataForSEO money: each task once, and the day checked against the account ------------------------------------
  // R28 (2026-10-14, FIX_PLAN §3.12; RESULTS §0): the engine's own "measured" DataForSEO figures did not reconcile with the balance —
  // window C moved $0.0520 while the runs in it reported $0.0900 (+73%), window A $0.5506 against $0.6145 (+11.6%). Two causes, both here.
  //
  // (a) **A task was counted on every answer about it.** DataForSEO bills a crawl when the task is CREATED and then repeats the same
  //     `tasks[].cost` in every later answer about that task, so a polled on_page task was charged again on every poll. `dfsAdd` counts a
  //     task on its first sighting, by its own id, and keeps the repeats visible rather than silently dropping them.
  const dfsLedger = () => {
    const seen = new Set();
    const st = { usd: 0, tasks: 0, repeated: 0, no_id: 0 };
    // one DataForSEO answer: adds what has not been counted yet and returns that amount
    const add = (j) => {
      let c = 0;
      const ts = j && Array.isArray(j.tasks) ? j.tasks : null;
      if (ts) {
        for (const t of ts) {
          const cost = n0(t && t.cost); if (!cost) continue;
          const id = String((t && t.id) || '');
          if (!id) { st.no_id++; c += cost; continue; }   // nothing identifies it: counted, and said so
          if (seen.has(id)) { st.repeated++; continue; }
          seen.add(id); st.tasks++; c += cost;
        }
      } else if (j && n0(j.cost)) { c += n0(j.cost); }
      st.usd = r4(st.usd + c);
      return r4(c);
    };
    return { add, state: st, seen };
  };

  // (a2) R32 (2026-10-14, FIX_PLAN §3.13): **a crawl was settled at the price it was QUOTED, labelled "measured".** Audit 588 settled
  //      `dfs_usd 0.09 measured` — what DataForSEO quotes when an on_page task is created for the **200 pages it was asked for** — while
  //      47 were crawled and the account fell $0.031950 (+181%). DataForSEO bills a crawl for the work it does and never reports that
  //      final amount per task (every later answer repeats the creation quote), so the run cannot measure it. What the run does know is
  //      the quote, the pages it asked for and the pages the crawl reported: the figure is priced pro rata from those and is labelled an
  //      ESTIMATE with all three numbers in its basis. Nothing here is ever called measured.
  const crawlCost = (c) => {
    const o = c || {};
    const quoted = r4(o.quoted), req = Math.round(n0(o.pages_requested)), got = Math.round(n0(o.pages_crawled));
    const out = { applies: false, usd: quoted, quoted, pages_requested: req, pages_crawled: got, per_page: 0, estimated: false, basis: '' };
    if (quoted <= 0) { out.usd = 0; out.basis = 'no crawl was billed in this run'; return out; }
    out.applies = true; out.estimated = true;
    if (!(req > 0) || o.pages_crawled == null || !Number.isFinite(Number(o.pages_crawled))) {
      out.pages_crawled = null;
      out.basis = 'the crawl was quoted $' + quoted.toFixed(4) + ' when the task was created and never reported how many pages it crawled, '
        + 'so the quote stands and is an ESTIMATE (DataForSEO bills a crawl for the pages it does, not for the pages it was asked for)';
      return out;
    }
    const capped = Math.max(0, Math.min(got, req));
    out.pages_crawled = capped;
    out.per_page = +(quoted / req).toFixed(6);
    out.usd = r4(quoted * (capped / req));
    out.basis = 'the crawl was quoted $' + quoted.toFixed(4) + ' for the ' + req + ' pages it asked for and crawled ' + capped
      + ', so it is priced at $' + out.usd.toFixed(4) + ' ($' + out.per_page + ' a page) — ESTIMATED: DataForSEO bills a crawl for the pages '
      + 'it does and reports only the quote (audit 588 settled the $0.0900 quote as measured while the account fell $0.0320)';
    return out;
  };

  // ---- 5b. the Claude money a run settles: what it priced, nothing at all, or the reservation (and it says which) -------------------
  // R31 / R33 (2026-10-14, FIX_PLAN §3.13): a settle used to take the per-mode RESERVATION whenever the branch carried no priced figure —
  // so a `free_only` backlink run that called no model at all settled $0.05 while telling the caller $0, and `describe` settled the $0.06
  // it reserved where its own Haiku node reported 4,874 / 1,306 tokens ($0.0114). A reservation is a guard; a settlement is a measurement.
  // `ran` is the model nodes of THIS execution that produced items, `checked` how many the workflow has: when a workflow has model nodes
  // and none of them ran, the run spent nothing on Claude and settles nothing.
  const aiRun = (o) => {
    const x = o || {}, fig = x.figure || null, reserved = r4(x.reserved);
    const ran = (x.ran || []).map(String).filter(Boolean);
    const checked = Math.max(Math.round(n0(x.checked)), ran.length);
    // a priced figure wins: calls it counted are calls that happened, whatever the node-by-node sweep could see
    if (fig && n0(fig.calls) > 0) return { usd: r4(fig.usd), measured: fig.estimated === false, measured_usd: r4(fig.measured_usd),
      source: 'priced', ran, checked, basis: String(fig.basis || '') };
    // R82 (2026-10-16, re-rating C-6): a workflow that HAS no Claude node (the AI Pulse, the Rank Tracker) settled its per-mode Claude
    // reservation ($0.004 a day for the pulse) because the rule below only fired when the workflow had model nodes. `checked: 0`, said
    // explicitly by a caller that looked, is a measurement too: nothing can have been spent on Claude.
    if (x.checked != null && Math.round(n0(x.checked)) === 0 && !ran.length) return { usd: 0, measured: true, measured_usd: 0, source: 'none',
      ran, checked: 0, basis: 'this workflow has no Claude node, so no model call can have run'
        + (reserved > 0 ? ' and nothing is settled against the $' + reserved.toFixed(4) + ' it reserved' : '') };
    if (checked > 0 && !ran.length) return { usd: 0, measured: true, measured_usd: 0, source: 'none', ran, checked,
      basis: 'no model call ran in this run (all ' + checked + ' Claude node(s) of this workflow were checked)'
        + (reserved > 0 ? ', so nothing is settled against the $' + reserved.toFixed(4) + ' it reserved' : '') };
    return { usd: reserved, measured: false, measured_usd: 0, source: 'reserved', ran, checked,
      basis: 'the per-mode reservation: ' + (ran.length
        ? ran.length + ' model node(s) ran (' + ran.slice(0, 4).join(', ') + ') and this branch prices no call of its own'
        : 'this branch priced no model call of its own') };
  };

  // (b) **Nothing checked the sum against the money.** Every reservation now records the free `appendix/user_data` balance reading
  //     (seo_run_ledger.dfs_balance), so the day's reported spend can be held against the only measurement that cannot be argued with:
  //     how far the account actually fell between the day's first reading and the latest one. `rows` are the day's ledger rows,
  //     `mine` is this run's own reserved row (its reading is the latest). Nothing is corrected automatically — the engine says so.
  const RECONCILE_TOLERANCE = 0.1;    // 10% of the move, or 2 cents, whichever is larger: DataForSEO rounds to 4 decimals per task
  const RECONCILE_FLOOR = 0.02;
  const dfsDay = (rows, mine) => {
    const me = mine || {};
    const day = String(me.created_at || '').slice(0, 10);
    const read = (rows || []).filter(r => r && String(r.created_at || '').slice(0, 10) === day && n0(r.dfs_balance) > 0)
      .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
    const mineBalance = n0(me.dfs_balance);
    const from = read[0] || null;
    const to = mineBalance > 0 ? { created_at: String(me.created_at || ''), dfs_balance: mineBalance } : (read.length > 1 ? read[read.length - 1] : null);
    const out = { comparable: false, day, readings: read.length + (mineBalance > 0 && (!read.length || read[read.length - 1].created_at !== me.created_at) ? 1 : 0),
      from: from ? String(from.created_at) : '', to: to ? String(to.created_at) : '',
      balance_usd: 0, engine_usd: 0, diff_usd: 0, diff_pct: null, within: true, basis: '' };
    if (!from || !to || String(from.created_at) >= String(to.created_at)) {
      out.basis = read.length ? 'the day has only one balance reading so far, so nothing can be compared yet'
        : 'no balance reading for the day (appendix/user_data was not answered), so the figures are the engine\'s own sums only';
      return out;
    }
    // what the engine says the runs between the two readings cost, settled rows only (a reserved row has spent nothing yet)
    const between = (rows || []).filter(r => r && String(r.status || '') === 'done'
      && String(r.created_at || '') >= String(from.created_at) && String(r.created_at || '') < String(to.created_at));
    out.engine_usd = r4(between.reduce((s, r) => s + n0(r.dfs_usd), 0));
    out.balance_usd = r4(Math.max(0, n0(from.dfs_balance) - n0(to.dfs_balance)));
    out.diff_usd = r4(out.engine_usd - out.balance_usd);
    out.diff_pct = out.balance_usd > 0 ? +((out.diff_usd / out.balance_usd) * 100).toFixed(1) : null;
    out.within = Math.abs(out.diff_usd) <= Math.max(RECONCILE_FLOOR, out.balance_usd * RECONCILE_TOLERANCE);
    out.comparable = true;
    out.settled_rows = between.length;
    out.basis = 'the account fell $' + out.balance_usd.toFixed(4) + ' between ' + out.from.slice(11, 19) + ' and ' + out.to.slice(11, 19)
      + ' while ' + between.length + ' settled run(s) report $' + out.engine_usd.toFixed(4)
      + (out.within ? ' — they agree' : ' — they do NOT agree ($' + out.diff_usd.toFixed(4) + (out.diff_pct == null ? '' : ', ' + out.diff_pct + '%') + '); the account is the figure to believe');
    return out;
  };

  // (c) B-A5 (2026-10-15): **only the DAY was reconciled, never the run.** `dfsDay` holds the day's settled rows against how far the
  //     account fell, which is the right check for the day and says nothing about any single run: a run could be out by 100% and the
  //     day still agree. A run CAN be measured against the account, but only when it was alone — so every settle takes a second free
  //     `appendix/user_data` reading and this decides whether the move between the two readings belongs to this run.
  //     A row was OPEN during this run's window when it was reserved before this run settled and had not already settled before this
  //     run reserved. If any was, the account's move is shared and this run keeps the cost its own tasks reported — and says so.
  //     Nothing here ever invents a figure: when the account cannot settle the question (a reading missing, the account not moved, or
  //     moved far more than every task reported, which means something outside this engine spends on the same account) it says which.
  const RUN_OVERSPEND = 10;       // the account moved more than ten times what every task reported: not this run's money
  const dfsRun = (o) => {
    const x = o || {}, mine = x.mine || {};
    const start = n0(mine.dfs_balance), end = n0(x.end_balance);
    const from = String(mine.created_at || ''), to = String(x.settled_at || '');
    const engine = r4(x.engine_usd);
    const out = { attributed: false, alone: false, comparable: false, usd: 0, engine_usd: engine, account_usd: 0,
      diff_usd: 0, diff_pct: null, within: true, overlapped: [], overlapped_n: 0, from, to,
      start_balance: +start.toFixed(6), end_balance: +end.toFixed(6), source: 'tasks', basis: '' };
    const mineId = String(mine.run_id || '');
    // R81 parts 2-3 (2026-10-16, re-rating C-5): the request that STARTED this run is not another run. A monitor started by the main
    // workflow's front door names that run in its own key (`parent:<id>`, Monitor_Ledger_Row / R77); the parent spends nothing itself and
    // settles $0 as a hand-off (`dfs_source: handoff`, R81 part 1), so neither its row nor any hand-off row can share this run's money.
    const mineKey = String(mine.key || '');
    const parentId = mineKey.indexOf('parent:') === 0 ? mineKey.slice(7).trim() : String(x.parent_run_id || '').trim();
    // when a row CLOSED. A settled row stamps `settled_at`; a refused or released row was closed when it was marked (its `settled_at`
    // when the refusal stamped one); and a `done` row with no stamp (the Keyword Check settled without one until 2026-10-16, and old
    // rows never had the column) closed when the table last wrote it (`updatedAt`) — or, failing that, when it was reserved. A row
    // with no end at all was "open for ever", which named finished runs as "in flight" all day (598, 599, 600, 624).
    const closedAt = (r) => String(r.settled_at || r.updatedAt || r.updated_at || r.created_at || '');
    // every other row that was open while this run was in flight
    const open = (x.rows || []).filter((r) => {
      if (!r || !r.run_id || r.error || String(r.run_id) === mineId) return false;
      if (String(r.dfs_source || '') === 'handoff' || (parentId && String(r.run_id) === parentId)) return false;
      const c = String(r.created_at || '');
      if (!c || (to && c >= to)) return false;                       // reserved after this run had already settled
      const st = String(r.status || '');
      if (st === 'waiting' || st === 'handed_off') return false;     // P1: a page run waiting for a writing slot spends nothing
      if (st === 'reserved' || st === '') return true;               // still reserved: it was open the whole time
      const s = closedAt(r);
      return !from || s > from;                                      // closed, but only after this run reserved: it overlapped
    });
    out.overlapped = open.map((r) => String(r.run_id)).slice(0, 20);
    out.overlapped_n = open.length;
    if (!(start > 0) || !(end > 0) || !from || !to || from >= to) {
      out.basis = 'the account was not read at both ends of this run' + (start > 0 ? ' (no reading when it settled)' : ' (no reading when it reserved)')
        + ', so its DataForSEO figure is the cost its own tasks reported';
      return out;
    }
    out.comparable = true;
    out.account_usd = r4(Math.max(0, start - end));
    if (open.length) {
      out.basis = open.length + ' other run(s) were in flight at the same time (' + out.overlapped.slice(0, 4).join(', ')
        + '), so the $' + out.account_usd.toFixed(4) + ' the account moved is shared and cannot be attributed to this run; '
        + 'its figure stays the $' + engine.toFixed(4) + ' its own tasks reported';
      return out;
    }
    out.alone = true;
    // a run that sent no paid task cannot have moved the account, however alone it was: whatever moved it came from somewhere else
    // (the owner's own probe, another tool on the same account). Attributing it here would invent a cost out of thin air.
    if (x.calls != null && Math.round(n0(x.calls)) <= 0) {
      out.basis = 'this run sent no paid DataForSEO task, so the $' + out.account_usd.toFixed(4) + ' the account moved while it ran is '
        + 'not its money — nothing is attributed to it';
      return out;
    }
    if (out.account_usd <= 0) {
      out.basis = 'this run was the only one in flight but the account had not moved when it settled (DataForSEO posts a charge a '
        + 'moment later), so its figure stays the $' + engine.toFixed(4) + ' its own tasks reported';
      return out;
    }
    if (engine > 0 && out.account_usd > Math.max(0.5, engine * RUN_OVERSPEND)) {
      out.basis = 'this run was the only one of ours in flight, but the account fell $' + out.account_usd.toFixed(4)
        + ' against the $' + engine.toFixed(4) + ' its tasks reported — something outside this engine is spending on the same account, '
        + 'so nothing is attributed to this run and the gap is reported instead';
      return out;
    }
    out.attributed = true;
    out.source = 'account';
    out.usd = out.account_usd;
    out.diff_usd = r4(engine - out.account_usd);
    out.diff_pct = out.account_usd > 0 ? +((out.diff_usd / out.account_usd) * 100).toFixed(1) : null;
    out.within = Math.abs(out.diff_usd) <= Math.max(RECONCILE_FLOOR, out.account_usd * RECONCILE_TOLERANCE);
    out.basis = 'measured against the account: this run was the only one in flight between ' + from.slice(11, 19) + ' and '
      + to.slice(11, 19) + ', and the balance fell $' + out.account_usd.toFixed(4) + ' — its own tasks report $' + engine.toFixed(4)
      + (out.within ? ', which agrees' : ' ($' + out.diff_usd.toFixed(4) + (out.diff_pct == null ? '' : ', ' + out.diff_pct + '%')
        + ' out); the account is the figure to believe');
    return out;
  };

  return { PRICES, UNKNOWN, CHARS_PER_TOKEN, THINK_SHARE, THINK_SEEN, crawlFactor, CRAWL_BASE_PAGES, CRAWL_JS_MULT, EST, DFS_EST, ALPHA, HEADROOM, KEEP, CAP, FACTOR_KEY, MODEL_PREFIX,
    RECONCILE_TOLERANCE, RECONCILE_FLOOR, RUN_OVERSPEND, COUNTER, countUsage, dfsLedger, dfsDay, dfsRun, crawlCost, aiRun,
    family, priceOf, tokensOf, callCost, runCost, keysFor, readCal, estOf, pick, calKey, calStat, calRow, monthRow, part, costBasis, split };
})();
// ---- FA: the client's answers to the questions on written pages, kept once per website (H3, 2026-10-28; inlined through the FACT_ANSWERS marker) ----
// The page pipeline (H1, v5/code/_page_fix.js PF.questions) asks the client about every statement nothing on file supports, keyed by a
// business-fact key (`fact_key`, e.g. "credential.microsoft_partner"). The app stores each answer ONCE on the website (app: sites.fact_answers;
// engine: seo_sites.fact_answers_json, written by Site Admin `facts`) and every later page run carries:
//   business_facts_kv   fact_key -> the text the client confirmed or wrote (decisions yes / edit / answer): the claim check reads it as on file
//   stored_fact_keys    every key the client decided, including remove and general: PF.questions never asks it again
// The same rule as the app's factsForEngine (app/shared/src/page-review.ts): the two must change together.
// Pure: no clock, no network, no URL constructor, no Object.defineProperty, no structuredClone (n8n sandbox rules).
const FA = (() => {
  const KEY = /^[\p{L}\p{N}_.&-]{1,80}$/u;
  const DECISIONS = ['yes', 'edit', 'answer', 'remove', 'general'];
  const TEXT_MAX = 600, KV_MAX = 200, KEYS_MAX = 400;
  const S = (v) => String(v == null ? '' : v);
  const clean = (t) => S(t).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  const asObj = (raw) => { let o = raw; if (typeof o === 'string') { try { o = JSON.parse(o || '{}'); } catch (e) { o = null; } }
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null; };
  // { key: { decision, text } } from the stored JSON (or an object); entries with a bad key or decision are dropped and counted
  const parse = (raw) => { const o = asObj(raw); const answers = {}; let dropped = 0; if (!o) return { answers, dropped };
    for (const [k, v] of Object.entries(o).slice(0, KEYS_MAX)) {
      const decision = v && typeof v === 'object' ? S(v.decision).toLowerCase() : 'yes';
      const text = clean(v && typeof v === 'object' ? v.text : v).slice(0, TEXT_MAX);
      if (!KEY.test(k) || !DECISIONS.includes(decision) || ((decision === 'yes' || decision === 'edit' || decision === 'answer') && !text)) { dropped++; continue; }
      answers[k] = { decision, text: decision === 'remove' || decision === 'general' ? '' : text }; }
    return { answers, dropped }; };
  // the facts a page may state, and every decided key
  const kv = (answers) => { const out = {}; for (const [k, v] of Object.entries(answers || {})) if (v && v.text && (v.decision === 'yes' || v.decision === 'edit' || v.decision === 'answer')) out[k] = v.text; return out; };
  const keys = (answers) => Object.keys(answers || {}).filter(k => KEY.test(k)).sort().slice(0, KEYS_MAX);
  // what a request carries (Normalize Input): validated and capped; a malformed value is an empty one, never an error for the whole run
  const kvIn = (raw) => { const o = asObj(raw); const out = {}; if (!o) return out; let n = 0;
    for (const [k, v] of Object.entries(o)) { if (n >= KV_MAX) break; const t = clean(v).slice(0, TEXT_MAX); if (!KEY.test(k) || !t || typeof v === 'object') continue; out[k] = t; n++; }
    return out; };
  const keysIn = (raw) => { const a = Array.isArray(raw) ? raw : typeof raw === 'string' && raw.trim() ? raw.split(/[,\n]/) : [];
    return [...new Set(a.map(x => clean(x)).filter(k => KEY.test(k)))].slice(0, KEYS_MAX); };
  // the two fields a page run spawned from a stored website row carries
  const forRun = (siteRow) => { const a = parse(siteRow && siteRow.fact_answers_json).answers; return { business_facts_kv: kv(a), stored_fact_keys: keys(a) }; };
  // the stored facts as text, one per line, for the claim corpus
  const text = (kvObj) => Object.values(kvObj || {}).map(clean).filter(Boolean).join('\n');
  return { KEY, DECISIONS, TEXT_MAX, parse, kv, keys, kvIn, keysIn, forRun, text, clean };
})();
// ---- AIRF: the AI-ranking algorithm's settings, kill switch, ids and shared vocabulary (inlined by build_monitors.py through its marker) ----
// AIR (2026-11-06, docs/ai-ranking-2026-11-05/DESIGN.md §4.1, frozen in CONTRACTS.md §2-§3). Written by W0 and FROZEN: the packages read it,
// none changes it (a change is a contract change: CONTRACTS.md first, then this file, then every caller). Pure: no node access, no clock, no
// network; n8n sandbox rules (no URL constructor, no Object.defineProperty / setPrototypeOf, no structuredClone).
// Every setting is OFF when empty: a site without the columns, or with them empty, runs exactly as before AIR.
const AIRF = (() => {
  const VERSION = 'air-flags-1';
  // air-2 (FX-B, 2026-11-06, for FX-A's counting changes: a t test across questions, control handling, one trial per action): rows of another rule are
  // never compared or learned from (ai_rank_wiring.py loads priors and runs of this rule only, and hides actions pre-registered under another one)
  const RULE_VERSION = 'air-2';   // the rule AIR's rows are written under (seo_ai_rank_* .rule_version); bump it when a counting rule changes
  const MODES = ['off', 'shadow', 'on'];
  const S = (v) => (v == null ? '' : String(v)).trim();
  const flag = (v) => v === true || /^(true|1|yes|on)$/i.test(S(v));
  const modeOf = (v) => { const m = S(v).toLowerCase(); return MODES.includes(m) ? m : 'off'; };
  const fanoutOf = (v) => { const n = Number(v); return S(v) === '' || !Number.isFinite(n) ? 0 : Math.min(50, Math.max(0, Math.round(n))); };
  // seo_monitors row -> s.settings.rank (package P4 puts it on every monitor site in _monitor_sites.js; P3 and P6 read it there)
  const settingsOf = (m) => { const r = m || {};
    return { mode: modeOf(r.ai_rank_mode), reserve: flag(r.ai_rank_reserve), fanout_n: fanoutOf(r.ai_rank_fanout_n), mentions: flag(r.ai_rank_mentions), brave: flag(r.ai_rank_brave) }; };
  // Site Admin `monitors` (package P4 calls it from Admin_Action.js / Monitor_Row_Admin.js): only the fields GIVEN are returned, normalised;
  // '' clears a field to null (= off); a bad value is an error message, never a silent default
  const COLS = ['ai_rank_mode', 'ai_rank_reserve', 'ai_rank_fanout_n', 'ai_rank_mentions', 'ai_rank_brave'];
  const validate = (given) => { const g = given || {}; const values = {}; const errors = [];
    for (const k of COLS) {
      if (!(k in g) || g[k] === undefined || g[k] === null) continue;
      const v = g[k];
      if (S(v) === '') { values[k] = null; continue; }
      if (k === 'ai_rank_mode') { const m = S(v).toLowerCase(); if (MODES.includes(m)) values[k] = m; else errors.push('ai_rank_mode must be off, shadow or on'); continue; }
      if (k === 'ai_rank_fanout_n') { const n = Number(v); if (Number.isFinite(n) && n >= 0 && n <= 50 && Math.round(n) === n) values[k] = n; else errors.push('ai_rank_fanout_n must be a whole number from 0 to 50'); continue; }
      if (v === true || v === false) { values[k] = v; continue; }
      if (/^(true|1|yes|on)$/i.test(S(v))) values[k] = true; else if (/^(false|0|no|off)$/i.test(S(v))) values[k] = false; else errors.push(k + ' must be true or false');
    }
    return { values, errors }; };
  // the global kill switch: seo_cache row key `air:kill`, value '1' (or true / on / yes) -> AIR skips every site, without a deploy
  const CACHE_KIND = 'air';
  const KILL_KEY = 'air:kill';
  const protectKey = (site_id) => 'air:protect:' + S(site_id);
  const mentionsKey = (site_id, ym) => 'air:mentions:' + S(site_id) + ':' + S(ym);
  const killed = (cacheRows) => (Array.isArray(cacheRows) ? cacheRows : []).some(r => r && S(r.key) === KILL_KEY && /^(1|true|on|yes)$/i.test(S(r.value)));
  // what a site in a mode may do (CONTRACTS.md §5): shadow computes and writes only the five AIR tables, pays nothing; on writes the sinks
  const runs = (rank, kill) => !kill && !!rank && (rank.mode === 'shadow' || rank.mode === 'on');
  const writesSinks = (rank, kill) => !kill && !!rank && rank.mode === 'on';
  const mayPay = (rank, kill) => writesSinks(rank, kill);
  // shared vocabulary (CONTRACTS.md §3.1)
  const ENGINES = ['chatgpt', 'gemini', 'ai_mode', 'ai_overview', 'perplexity', 'claude', 'copilot', 'chatgpt_api'];
  const EXCLUDED_ENGINES = ['gemini_api'];   // owner decision 9: never diagnosed or learned from until DataForSEO answers in writing
  const GROUP_OF = { ai_overview: 'google', ai_mode: 'google', gemini: 'google', chatgpt: 'chatgpt', chatgpt_api: 'chatgpt', perplexity: 'perplexity', copilot: 'copilot', claude: 'claude' };
  const GROUPS = ['google', 'chatgpt', 'perplexity', 'copilot', 'claude'];
  const STAGES = ['S0', 'S1', 'S2', 'S3', 'S4', 'S5'];
  const STAGE_LABELS = ['unmeasured', ...STAGES];
  const ACTION_STATUSES = ['shadow', 'proposed', 'queued', 'in_progress', 'done', 'verified', 'not_happened', 'expired', 'refused'];
  const ARMS = ['treated', 'control'];
  const usable = (engine) => ENGINES.includes(S(engine).toLowerCase());
  // ids (one rule for every writer and reader)
  const hash = (s) => { let h = 2166136261 >>> 0; const t = String(s); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };   // FNV-1a, as AVX.hash
  const hex8 = (s) => ('0000000' + hash(s).toString(16)).slice(-8);
  // url_key: no scheme, no www., host lower-cased, no query, no fragment, no trailing slash, at most 300 characters ('' when it is not an http(s) URL)
  const urlKey = (url) => { const m = S(url).match(/^https?:\/\/([^\/?#]+)([^?#]*)/i); if (!m) return '';
    const host = m[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, ''); const path = m[2].replace(/\/+$/, '');
    return (host + path).slice(0, 300); };
  const refKey = (ref) => { const r = ref || {}; return r.prompt_id ? 'p:' + S(r.prompt_id) : r.url ? 'u:' + urlKey(r.url) : r.listing_id ? 'l:' + S(r.listing_id) : 's:site'; };
  const actionId = (site_id, lever, ref) => 'air_' + S(site_id) + '_' + S(lever) + '_' + hex8(refKey(ref));
  const day = (now) => { const d = new Date(typeof now === 'number' ? now : Date.parse(S(now))); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10).replace(/-/g, '') : ''; };
  const runId = (site_id, now) => 'air_' + day(now) + '_' + S(site_id);
  const priorId = (lever, stage, group, scope) => [S(lever), S(stage), S(group), S(scope) || 'global'].join(':');
  const targetId = (site_id, prompt_id) => 'ait_' + S(site_id).replace(/^site_/, '') + '_' + S(prompt_id);   // the AI Growth format, unchanged
  return { VERSION, RULE_VERSION, MODES, COLS, settingsOf, validate, CACHE_KIND, KILL_KEY, protectKey, mentionsKey, killed, runs, writesSinks, mayPay,
    ENGINES, EXCLUDED_ENGINES, GROUP_OF, GROUPS, STAGES, STAGE_LABELS, ACTION_STATUSES, ARMS, usable, hash, urlKey, refKey, actionId, runId, priorId, targetId };
})();
// ---- RST: rank protection's one rule (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C2 / C5) ----
// Inlined ONLY in the Rank Tracker, the Site Tracker and the Content Cadence through the block-comment marker __RANK_STATE__ (never in the main
// workflow: ground rule G1). The app's copy (app/shared/src/rank-state.generated.js) is written from this file by rank_state_app.py.
// Pure: no node access, no clock (callers pass `now` as an ISO string or ms), no network; n8n sandbox rules (no URL constructor, no
// Object.defineProperty / setPrototypeOf, no structuredClone).
// SKELETON by the orchestrator (switch, kill, keys, markets); package E1 adds CONFIG-driven readings, Google figures, states, diagnosis,
// choices, verdict and the tests. Packages E2 / E4 rely only on the functions marked [stable] below: never change their meaning.
// RS (_rank_serp.js) stays outside (V2 M5): the engine node passes per-reading flags (unread, poisoned, src, move_kind) computed with RS, and
// SP.settle's answer for the page (RST.settle wraps it, it never defines a second settle rule).
const RST = (() => {
  const VERSION = 'rst-1';
  const S = (v) => (v == null ? '' : String(v)).trim();
  // ---- the switch [stable] ----
  const MODES = ['off', 'shadow', 'on'];
  const modeOf = (v) => { const m = S(v).toLowerCase(); return m === 'shadow' || m === 'on' ? m : 'off'; };
  const siteKey = (site_id) => S(site_id) + '|_site';
  const ladderKey = (site_id, ladder_id) => S(site_id) + '|' + S(ladder_id);
  // rows: seo_rank_protect rows (any sites); null = the table could not be read -> off (nothing new happens on an unread switch)
  const mode = (rows, site_id) => { if (!Array.isArray(rows)) return 'off';
    const r = rows.find(x => x && !x.error && S(x.key) === siteKey(site_id)); return r ? modeOf(r.mode) : 'off'; };
  const readCap = (rows, site_id) => { const r = (Array.isArray(rows) ? rows : []).find(x => x && S(x.key) === siteKey(site_id)) || {};
    const n = Number(r.read_cap); return S(r.read_cap) !== '' && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 40; };
  const lookAfter = (rows, site_id, ladder_id) => { const r = (Array.isArray(rows) ? rows : []).find(x => x && S(x.key) === ladderKey(site_id, ladder_id)) || {};
    const on = r.look_after === true || /^(true|1|yes|on)$/i.test(S(r.look_after)); const cap = Number(r.look_after_cap);
    return { on, cap: S(r.look_after_cap) !== '' && Number.isFinite(cap) ? Math.max(0, Math.min(4, Math.round(cap))) : 1, since: S(r.look_after_since) }; };
  // ---- the kill switch [stable]: seo_cache key `rp:kill`; null (unread) or any error row = killed (fails closed, as KI_Gate.js) ----
  const KILL_KEY = 'rp:kill';
  const killed = (cacheRows) => cacheRows == null || !Array.isArray(cacheRows) || cacheRows.some(r => r && r.error)
    || cacheRows.some(r => r && S(r.key) === KILL_KEY && /^(1|true|on|yes)$/i.test(S(r.value)));
  // shadow pays on purpose (unlike AIR): the clean readings are what the shadow weeks are for
  const mayPay = (m, kill) => !kill && (m === 'shadow' || m === 'on');
  const writes = (m) => m === 'shadow' || m === 'on';          // the RP tables only
  const clientVisible = (m) => m === 'on';                     // cards, holds, suppression, callback field
  const holds = (m) => m === 'on';                             // the cadence hold; a killed site keeps its holds (G5)
  // ---- keys [stable] ----
  const norm = (kw) => S(kw).toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
  const stateKey = (site_id, kw, loc) => S(site_id) + '|' + norm(kw) + '|' + (Number(loc) || 0);
  const readingKey = (site_id, kw, loc, day) => stateKey(site_id, kw, loc) + '|' + S(day).slice(0, 10);
  const decisionKey = (state_key, episode) => S(state_key) + '|' + S(episode);
  // url_key: no scheme, no www., host lower-cased, no query / fragment / trailing slash (host-agnostic comparison, as AIRF.urlKey)
  const urlKey = (url) => { const m = S(url).match(/^https?:\/\/([^\/?#]+)([^?#]*)/i); if (!m) return '';
    const host = m[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, ''); const path = m[2].replace(/\/+$/, '');
    return (host + path).slice(0, 300); };
  const sameUrl = (a, b) => { const x = urlKey(a); return !!x && x === urlKey(b); };
  // ---- states and their groups [stable] ----
  const STATES = ['new', 'climbing', 'holding', 'won', 'watch', 'slipping', 'lost', 'volatile', 'recovering', 'parked'];
  const HELD = ['watch', 'slipping', 'lost', 'recovering', 'parked'];   // nothing rewrites the page by itself; parallel advice suppressed
  const FELL = ['slipping', 'lost'];                                     // a confirmed fall (ladder hold, card)
  const isHeld = (state) => HELD.includes(S(state));
  const fell = (state) => FELL.includes(S(state));
  // ---- markets [stable]: DataForSEO location_code (2000 + ISO numeric) -> Search Console country (ISO alpha-3, lower case) ----
  const ALPHA3 = { 2784: 'are', 2586: 'pak', 2682: 'sau', 2634: 'qat', 2414: 'kwt', 2512: 'omn', 2048: 'bhr', 2818: 'egy', 2400: 'jor',
    2840: 'usa', 2826: 'gbr', 2356: 'ind', 2124: 'can', 2036: 'aus', 2554: 'nzl', 2372: 'irl', 2276: 'deu', 2250: 'fra', 2724: 'esp',
    2380: 'ita', 2528: 'nld', 2056: 'bel', 2756: 'che', 2040: 'aut', 2752: 'swe', 2578: 'nor', 2208: 'dnk', 2246: 'fin', 2616: 'pol',
    2620: 'prt', 2792: 'tur', 2710: 'zaf', 2566: 'nga', 2404: 'ken', 2702: 'sgp', 2458: 'mys', 2360: 'idn', 2608: 'phl', 2764: 'tha',
    2704: 'vnm', 2392: 'jpn', 2410: 'kor', 2344: 'hkg', 2050: 'bgd', 2144: 'lka', 2076: 'bra', 2484: 'mex', 2032: 'arg', 2152: 'chl',
    2170: 'col', 2604: 'per' };
  const alpha3 = (loc) => ALPHA3[Number(loc)] || '';

  // ================================================================================================================================
  // E1 (2026-12-15): readings, Google figures, states, diagnosis, choices. Every number is in this ONE block (C5.1); the reasons are in
  // docs/rank-protect-2026-12-15/CONTRACTS.md C5 (private evidence: V1_SEO_REVIEW F1-F11, F17, F20, F21).
  // ================================================================================================================================
  const CONFIG = {
    // bands are for chips and display; the fall line (fallLine) decides a fall (V1 F3)
    bands: [['top3', 3], ['p1', 10], ['p2', 20], ['p3', 30], ['deep', 50]],
    noise: { top3: 3, p1: 5, p2: 8, p3: 8, deep: 8, beyond: 8 },
    honeymoon_days: 56,                 // V1 F4: the first 8 weeks after a page's first publish count toward neither earned nor baseline
    // R5 (2026-12-15, prod data: 21 tracked searches, 3 strong, 5 thin, 11 never shown): thin = under 4 impressions in the cur 14 days or under
    // 3 days with impressions in the last 28; strong = 10+ in 14 days (a 3-place move counts); moderate = 4-9 (needs 2 more places past the line)
    thin: { cur_min_impr: 4, days28_min: 3, strong_impr: 10, moderate_margin: 2, base_min_impr: 8 },
    agree_places: 12,                   // R5: our clean reading and Google's figure agree within 12 places (our check is one moment, Google a 14-day mean)
    windows: { cur: 14, base: 28, baseline_n: 4, baseline_len: 14, last: 7, week: 7, lag_days: 3, range_days: 73 },
    alpha: 0.05, binom_min_n: 20, share_fall: 0.5,
    lost: { lambda_k: 4.6, min_days: 14, min_lambda: 1 / 7, clean_n: 3, span_days: 14 },
    sitewide: { n: 3, share: 0.3, days: 14, min_n: 2 },
    top3_grace_days: 28, read_gap_days: 6, history_days: 120, recent_days: 35, clean_apart_days: 7,
    earned: { window: 28, min_days: 5, max_pos: 20, clean_n: 3, step_days: 7, expire_days: 180 },   // fix-kit L2: earned lapses after 180 days without evidence
    won: { of: 4, need: 3, top: 3, g_max: 3, g_days: 5 },
    climb_places: 3,
    volatile: { week_min_impr: 5, week_min_days: 3, clean_bands: 2 },
    clean: { min_n: 20, max_social: 2, min_overlap: 0.4,
      social: ['facebook.com', 'linkedin.com', 'medium.com', 'reddit.com', 'quora.com', 'x.com', 'twitter.com', 'instagram.com', 'youtube.com',
        'pinterest.com', 'tiktok.com', 'rfp.wiki', 'threads.net', 'tumblr.com', 'slideshare.net', 'scribd.com', 'issuu.com', 'wordpress.com',
        'blogspot.com', 'substack.com', 'github.com', 'stackexchange.com', 'stackoverflow.com'] },
    // fix-kit2 L5 (REVIEW_SEO): verdict cards are held while an update rolls out and for its settle days after the end (actions_after), then
    // they open: no longer a week longer than the actions themselves (a fall a client is told about weeks after it was clear)
    freeze: { kinds: ['core', 'spam'], max_days: 30, actions_after: 7, verdicts_after: 7, due_days: 7 },
    title_settle_days: 14,
    d3o: { min_days: 3, max_days: 28 },
    d7_depth: 20,                       // fix-kit H3 / fix-kit2 M-3: a page counts as new only when it was not in the top d7_depth of the clean readings before the fall (top20_json)
    anchor_days: 120,                   // fix-kit M1: the best sustained baseline is the anchor for 120 days (a slow slide is measured against it)
    d5_clicks_fall: 0.2,
    console_days: 90,
    large_fall: { from: 10, to: 20, days: 28 },
    outcome_days: 56,                   // a refresh is judged 8 weeks after it went live (DESIGN 4.9: 6-8 weeks)
    refresh_wait_days: 28,              // fix-kit: a refresh with no published content-log row 28 days after the decision never went live (undecided again)
    leave_remind_days: 56,              // "Leave it for now": one reminder line 8 weeks later if still fallen (V1 F23)
    look_after: { per_page_6m: 2, misses_pause: 2 },
    events_max: 20,
  };
  const DAY = 864e5;
  const num = (v) => (v === '' || v == null || v === true || v === false || !Number.isFinite(Number(v)) ? null : Number(v));
  const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
  const arr = (v) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  const bool = (v) => v === true || /^(true|1|yes)$/i.test(S(v));
  const tsOf = (v) => { if (typeof v === 'number') return v; const t = Date.parse(S(v)); return Number.isFinite(t) ? t : NaN; };
  const isoOf = (v) => { const t = tsOf(v); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
  const dayOf = (v) => { const s = S(v); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); const i = isoOf(v); return i ? i.slice(0, 10) : ''; };
  const dts = (d) => Date.parse(S(d).slice(0, 10) + 'T00:00:00Z');
  const addDays = (d, n) => { const t = dts(d); return Number.isFinite(t) ? new Date(t + n * DAY).toISOString().slice(0, 10) : ''; };
  const daysBetween = (a, b) => { const x = dts(a), y = dts(b); return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / DAY) : null; };
  const median = (xs) => { const a = xs.filter(v => v != null && Number.isFinite(v)).slice().sort((p, q) => p - q); if (!a.length) return null;
    const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const pj = (v, d) => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(S(v) || 'null'); return o == null ? d : o; } catch (e) { return d; } };

  // ---- bands and the fall line ----
  const BAND_IDS = ['top3', 'p1', 'p2', 'p3', 'deep', 'beyond'];
  /** band of a position: 0 = not found = 'beyond'; -1 / null (unread) = '' */
  const band = (pos) => { const p = num(pos); if (p == null || p < 0) return ''; if (p === 0) return 'beyond';
    for (const [id, hi] of CONFIG.bands) if (p <= hi) return id; return 'beyond'; };
  const bandIdx = (b) => BAND_IDS.indexOf(S(b));
  /** V1 F3: the line a position must pass before anything is a fall, by baseline position B. B > 20: never slipping (a line only). */
  const fallLine = (B) => { const b = num(B);
    if (b == null || b <= 0) return { B: null, line: null, can_slip: false, band: '', grace: false };
    const line = b <= 3 ? Math.max(b + 3, 6) : b <= 10 ? Math.max(b + 5, 11) : b <= 20 ? Math.max(b + 8, 21) : null;
    return { B: r1(b), line: r1(line), can_slip: line != null, band: band(b), grace: b <= 3 }; };
  /** a position past the line: a found position worse than it, or not found among n results when n reaches the line (n unknown: past) */
  const pastLine = (pos, line, n) => { const p = num(pos); if (line == null || p == null || p < 0) return false;
    if (p === 0) { const k = num(n); return k == null || k >= line; } return p > line; };

  // ---- clean readings (C5.4) ----
  const hostOf = (u) => { const m = S(u).toLowerCase().match(/^(?:[a-z][a-z0-9+.-]*:\/\/)?([^\/?#:\s]+)/); return m ? m[1].replace(/^www\./, '').replace(/\.$/, '') : ''; };
  // fix-kit2 M-3: a depth past 10 reads the reading's top 20 (top20_json, stored since 2026-12-16) when it has one, else its top 10
  const top20Raw = (r) => { const t = pj(r && (r.top20 != null ? r.top20 : r.top20_json), null); return Array.isArray(t) && t.length ? t : null; };
  const topOf = (r, depth) => { const t = ((depth || 10) > 10 && top20Raw(r)) || pj(r && (r.top10 != null ? r.top10 : r.top10_json), []);
    return (Array.isArray(t) ? t : []).slice(0, depth || 10).map((x, i) => (typeof x === 'string' ? { domain: hostOf(x), kind: '', p: i + 1 }
      : { domain: hostOf(x && (x.domain || x.d || x.url || x.u || x.host)), kind: S(x && (x.kind || x.k)), p: num(x && x.p) > 0 ? num(x.p) : i + 1 })).filter(x => x.domain); };
  const top10Of = (r) => topOf(r, 10);
  const isSocial = (d, kind) => /^(social|forum|ugc|video)$/i.test(S(kind)) || CONFIG.clean.social.some(s => d === s || d.endsWith('.' + s));
  /** top-10 overlap of two readings by site (domain), 0..1; null when either has no top 10 */
  const overlap = (a, b) => { const A = new Set(top10Of(a).map(x => x.domain)), B = new Set(top10Of(b).map(x => x.domain));
    if (!A.size || !B.size) return null; let k = 0; for (const d of A) if (B.has(d)) k++; return Math.round(k / Math.max(A.size, B.size) * 100) / 100; };
  const posOf = (r) => num(r && (r.site_position != null && r.site_position !== '' ? r.site_position : r.position));
  /** C5.4: a reading counts only when it is a queue reading of the full page (n >= 20), with at most 2 social / forum hosts in its top 10, and
   *  our site found or the same results page as the last clean reading (top-10 overlap >= 40%). Live weekly readings never count; a reading the
   *  engine flagged unread / poisoned (RS) or failed never counts. */
  const clean = (reading, lastClean) => { const r = reading || {}; const c = CONFIG.clean;
    const no = (why) => ({ clean: false, why, overlap: null, social: null });
    if (S(r.failed)) return no('failed');
    if (bool(r.unread)) return no('unread');
    if (bool(r.poisoned)) return no('poisoned');
    if (S(r.src).toLowerCase() !== 'queue') return no('not_queue');
    if (r.clean === false || S(r.clean) === 'false') return no('stored_not_clean');
    const p = posOf(r); if (p == null || p < 0) return no('unread');
    const n = num(r.n); if (n == null || n < c.min_n) return no('few_results');
    const top = top10Of(r); const social = top.filter(x => isSocial(x.domain, x.kind)).length;
    const ov = lastClean ? overlap(r, lastClean) : null;
    // fix-kit M4: a reading that FOUND our page is the poison check passed (resolve_poisoned_results is on): the social / forum cap only
    // judges a not-found reading (a page of social results may be a substitute page that hides ours)
    if (p > 0) return { clean: true, why: '', overlap: ov, social };
    if (social > c.max_social) return { clean: false, why: 'social', overlap: null, social };
    if (ov == null) return { clean: false, why: 'no_anchor', overlap: null, social };
    return ov >= c.min_overlap ? { clean: true, why: '', overlap: ov, social } : { clean: false, why: 'moved', overlap: ov, social };
  };
  /** readings (seo_rank_readings rows and, shown only, the weekly live rows) -> sorted oldest first, each with its clean verdict */
  const readingsOf = (list, now) => { const today = dayOf(now);
    const rows = arr(list).map(r => ({ ...r, day: dayOf(r.checked_at || r.day) })).filter(r => r.day && (!today || (r.day <= today && daysBetween(r.day, today) <= CONFIG.history_days)))
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : S(a.checked_at) < S(b.checked_at) ? -1 : S(a.checked_at) > S(b.checked_at) ? 1 : 0));
    let last = null;
    return rows.map(r => { const v = clean(r, last); const o = { ...r, site_position: posOf(r), clean: v.clean, clean_why: v.why }; if (v.clean) last = o; return o; }); };
  /** one read per search per read_gap_days (C3.2) */
  const readDue = (readings, now) => { const today = dayOf(now);
    const qs = arr(readings).filter(r => S(r.src).toLowerCase() === 'queue' && !S(r.failed)).map(r => dayOf(r.checked_at)).filter(Boolean).sort();
    const last = qs[qs.length - 1]; return !last || daysBetween(last, today) >= CONFIG.read_gap_days; };

  // ---- Google's own figure (C4 / C5.3) ----
  /** the Search Console range the rp_* requests read: range_days ending lag_days before `now` (final data only) */
  const gscRange = (now) => { const end = addDays(dayOf(now), -CONFIG.windows.lag_days); return { start: addDays(end, -(CONFIG.windows.range_days - 1)), end }; };
  const rowOf = (r) => { const k = Array.isArray(r.keys) ? r.keys : [];
    return { date: dayOf(r.date != null ? r.date : k[0]), page: S(r.page != null ? r.page : k[1]), impressions: num(r.impressions != null ? r.impressions : r.imp) || 0,
      clicks: num(r.clicks) || 0, position: num(r.position != null ? r.position : r.pos) }; };
  const byDay = (rows) => { const m = new Map(); for (const r of arr(rows).map(rowOf)) { if (!r.date) continue; if (!m.has(r.date)) m.set(r.date, []); m.get(r.date).push(r); } return m; };
  const eachDay = (from, to, f) => { for (let d = from, i = 0; d && d <= to && i < 400; d = addDays(d, 1), i++) f(d); };
  // query level (rp_q, dimensions date + page): per day the site's best page; the window's position = impression-weighted daily best
  const qWin = (m, from, to, target) => { let imp = 0, clicks = 0, days = 0, w = 0, wi = 0, ti = 0, tw = 0; const pages = new Map(); const best = [];
    eachDay(from, to, (d) => { const rs = (m.get(d) || []).filter(r => r.impressions > 0 && r.position != null && r.position > 0); if (!rs.length) return; days++;
      for (const r of rs) { imp += r.impressions; clicks += r.clicks; const k = urlKey(r.page) || r.page; const p = pages.get(k) || { url: r.page, imp: 0, w: 0 };
        p.imp += r.impressions; p.w += r.position * r.impressions; pages.set(k, p); if (target && sameUrl(r.page, target)) { ti += r.impressions; tw += r.position * r.impressions; } }
      const b = rs.reduce((a, x) => (x.position < a.position ? x : a)); w += b.position * b.impressions; wi += b.impressions; best.push(b.position); });
    const top = [...pages.values()].sort((a, b) => b.imp - a.imp || a.w / a.imp - b.w / b.imp)[0] || null;
    return { from, to, position: wi ? r1(w / wi) : null, impressions: imp, clicks, days, top_page: top ? top.url : '', median: r1(median(best)),
      target_position: ti ? r1(tw / ti) : null, target_impressions: ti }; };
  // page level (rp_p) and site level (rp_site), dimensions date only
  const dWin = (m, from, to) => { let imp = 0, clicks = 0, days = 0, w = 0, last = '';
    eachDay(from, to, (d) => { const rs = (m.get(d) || []); const i = rs.reduce((s, r) => s + r.impressions, 0); if (!i) return; days++; imp += i;
      clicks += rs.reduce((s, r) => s + r.clicks, 0); w += rs.reduce((s, r) => s + (r.position || 0) * r.impressions, 0); last = d; });
    return { from, to, impressions: imp, clicks, days, position: imp && w ? r1(w / imp) : null, last }; };
  /** one-sided binomial P(X <= k | n, p) */
  const binomCdf = (k, n, p) => { if (n <= 0 || p <= 0) return 1; if (p >= 1) return k >= n ? 1 : 0; if (k >= n) return 1;
    let lp = n * Math.log(1 - p); let s = Math.exp(lp); const ratio = Math.log(p / (1 - p));
    for (let i = 1; i <= k; i++) { lp += Math.log((n - i + 1) / i) + ratio; s += Math.exp(lp); } return Math.min(1, s); };
  /** V1 F1 / F8 / F24: did the page's share of the site's market impressions fall? The expected part of the page's impressions in the cur window
   *  follows the site's own impressions (1/3 for 14 vs 28 days when there is no site figure), so fewer searches overall are not a fall. */
  const shareTest = (pageCur, pageBase, siteCur, siteBase) => { const W = CONFIG.windows;
    const n = pageCur + pageBase, k = pageCur; const p0 = siteCur + siteBase > 0 ? siteCur / (siteCur + siteBase) : W.cur / (W.cur + W.base);
    const share = siteCur > 0 ? pageCur / siteCur : null, share_prev = siteBase > 0 ? pageBase / siteBase : null;
    const p = n ? binomCdf(k, n, p0) : 1;
    const drop = share != null && share_prev != null ? share < CONFIG.share_fall * share_prev : pageCur / W.cur < CONFIG.share_fall * (pageBase / W.base);
    return { n, k, p0: Math.round(p0 * 1000) / 1000, p: Math.round(p * 10000) / 10000, falls: n >= CONFIG.binom_min_n && p < CONFIG.alpha && drop,
      share: share == null ? null : Math.round(share * 10000) / 10000, share_prev: share_prev == null ? null : Math.round(share_prev * 10000) / 10000 }; };
  /** C5.3: Google's figure for one search in one market from the daily rp_q / rp_p / rp_site rows ({date, page, impressions, clicks, position}
   *  or the API's {keys, ...}). end = the last final day the request read ('YYYY-MM-DD', RST.gscRange(now).end). q_rows not an array = Search
   *  Console could not be read: { read: false } (never "no impressions"). */
  const google = (o) => { const x = o || {}; if (!Array.isArray(x.q_rows)) return { read: false };
    const W = CONFIG.windows; const E = dayOf(x.end); if (!E) return { read: false };
    let target = S(x.target_url); const dom = hostOf(x.domain);
    const pageOfRow = (r) => S(r.page != null ? r.page : (Array.isArray(r.keys) ? r.keys[1] : ''));
    const ours = (u) => !dom || !u || hostOf(u) === dom || hostOf(u).endsWith('.' + dom);
    const q = byDay(arr(x.q_rows).filter(r => ours(pageOfRow(r))));
    const pm = Array.isArray(x.p_rows) ? byDay(x.p_rows) : null; const sm = Array.isArray(x.site_rows) ? byDay(x.site_rows) : null;
    const w = (back, len) => ({ from: addDays(E, -(back + len - 1)), to: addDays(E, -back) });
    const cw = w(0, W.cur), bw = w(W.cur, W.base), lw = w(0, W.last), pw = w(W.week, W.cur);
    // fix-kit L1: a watched search with no target page (no ladder) is followed on Google's own top page of ours for it (base window first)
    let target_from = target ? 'input' : '';
    if (!target) { const t0 = qWin(q, bw.from, bw.to, '').top_page || qWin(q, cw.from, cw.to, '').top_page; if (t0) { target = t0; target_from = 'gsc'; } }
    const bl = []; for (let i = 0; i < W.baseline_n; i++) bl.push(w(W.cur + i * W.baseline_len, W.baseline_len));
    const cur = qWin(q, cw.from, cw.to, target), base = qWin(q, bw.from, bw.to, target), last7 = qWin(q, lw.from, lw.to, target), prev = qWin(q, pw.from, pw.to, target);
    const baseline = bl.map(b => qWin(q, b.from, b.to, target));
    const weeks = []; for (let i = 3; i >= 0; i--) { const ww = w(i * W.week, W.week); weeks.push(qWin(q, ww.from, ww.to, target)); }
    const m28w = qWin(q, w(0, CONFIG.earned.window).from, E, target);
    const thin = cur.impressions < CONFIG.thin.cur_min_impr || m28w.days < CONFIG.thin.days28_min;
    const thin_why = !thin ? '' : cur.impressions < CONFIG.thin.cur_min_impr ? 'few_impressions' : 'few_days';
    // fix-kit H2: thinness is judged on the period BEFORE the fall too. A search that had a usable figure in the base window and lost most of
    // its impressions while the site's market impressions did not (the share test on the QUERY's impressions) collapsed: that is Google's own
    // evidence of a fall, never "Google shows this search too rarely"
    const base_thin = base.impressions < CONFIG.thin.base_min_impr || base.days < CONFIG.thin.days28_min;
    const strength = thin ? 'thin' : cur.impressions >= CONFIG.thin.strong_impr ? 'strong' : 'moderate';
    // the page (the target address, no query filter: keeps anonymised searches); without rp_p rows, the target's rows of the search
    const pageWin = (from, to) => { if (pm) return dWin(pm, from, to); const v = qWin(q, from, to, target); return { from, to, impressions: v.target_impressions, clicks: null, days: null, position: v.target_position, last: '' }; };
    const pc = pageWin(cw.from, cw.to), pb = pageWin(bw.from, bw.to);
    const blFrom = bl[bl.length - 1].from, blTo = bl[0].to; const pbl = pageWin(blFrom, blTo);
    const lambda = Math.round(pbl.impressions / (daysBetween(blFrom, blTo) + 1) * 1000) / 1000;
    let lastImp = ''; const rangeFrom = addDays(E, -(W.range_days - 1));
    if (pm) eachDay(rangeFrom, E, (d) => { if ((pm.get(d) || []).some(r => r.impressions > 0)) lastImp = d; });
    else eachDay(rangeFrom, E, (d) => { if ((q.get(d) || []).some(r => r.impressions > 0 && (!target || sameUrl(r.page, target)))) lastImp = d; });
    const zero_days = lastImp ? daysBetween(lastImp, E) : W.range_days;
    const sc = sm ? dWin(sm, cw.from, cw.to) : null, sb = sm ? dWin(sm, bw.from, bw.to) : null;
    const st = shareTest(pc.impressions, pb.impressions, sc ? sc.impressions : 0, sb ? sb.impressions : 0);
    const qst = shareTest(cur.impressions, base.impressions, sc ? sc.impressions : 0, sb ? sb.impressions : 0);
    const collapse = !base_thin && qst.falls;
    // fix-kit M3: the last 7 final days lost most of the search's impressions (pro rata of the base window): Google's 14-day figure lags a fall
    const fading = !base_thin && last7.impressions / W.last < CONFIG.share_fall * (base.impressions / W.base);
    const qbl = baseline.reduce((t, b) => t + b.impressions, 0); const q_lambda = Math.round(qbl / (W.baseline_n * W.baseline_len) * 1000) / 1000;
    let lastQ = ''; eachDay(rangeFrom, E, (d) => { if ((q.get(d) || []).some(r => r.impressions > 0)) lastQ = d; });
    const q_zero_days = lastQ ? daysBetween(lastQ, E) : W.range_days;
    const clicks_fall = sc && sb && sb.clicks > 0 ? Math.round((1 - (sc.clicks / W.cur) / (sb.clicks / W.base)) * 1000) / 1000 : null;
    const demand_fell = !thin && base.impressions >= CONFIG.thin.base_min_impr && cur.impressions / W.cur < CONFIG.share_fall * (base.impressions / W.base);
    const m28 = m28w;
    const daily = []; eachDay(rangeFrom, E, (d) => { const rs = (q.get(d) || []).filter(r => r.impressions > 0 && r.position != null && r.position > 0); if (!rs.length) return;
      const b = rs.reduce((a, v) => (v.position < a.position ? v : a)); daily.push({ date: d, position: b.position, impressions: rs.reduce((s, v) => s + v.impressions, 0), page: b.page }); });
    return { read: true, end: E, thin, thin_why, strength, base_thin, collapse, fading, q_share_test: qst, q_lambda, q_zero_days, target_url: target, target_from,
      windows: { cur, base, last7, prev, baseline, weeks }, median28: { position: m28.median, days: m28.days },
      page: { read: !!pm, cur: pc, base: pb, lambda, last_impression: lastImp, zero_days },
      site: sc ? { cur: sc, base: sb, clicks_fall } : null, share: st.share, share_prev: st.share_prev, share_test: st, demand_fell, daily }; };

  // ---- honeymoon, earned, baseline (C5.6 / C5.7) ----
  const honeymoonEnd = (first) => { const d = dayOf(first); return d ? addDays(d, CONFIG.honeymoon_days) : ''; };
  const cleanSince = (readings, now, hm) => { const today = dayOf(now);
    return readingsOf(readings, now).filter(r => r.clean && (!hm || r.day >= hm) && (!today || daysBetween(r.day, today) <= CONFIG.history_days)); };
  /** C5.6 (V1 F4, F20): the search really ranked, outside the first honeymoon_days after the page's first publish: Google's figure on >= 5 days
   *  of a 28-day window with a median position <= 20, or 3 clean readings <= 20 within 120 days. Sticky once earned (prev row). */
  // fix-kit L2: sticky while its evidence is recent: a search earned once and never seen again within expire_days (180) is no longer earned
  // (seen = the last day Google's figure or the clean readings showed it earned, kept in basis_json.earned_seen)
  const earned = (o) => { const x = o || {}; const p = x.prev || null; const today = dayOf(x.now);
    const hm = honeymoonEnd(x.first_published); const E = CONFIG.earned;
    const g = x.google && x.google.read ? x.google : null;
    if (g) { const daily = g.daily.filter(d => !hm || d.date >= hm);
      for (let e = g.end, i = 0; i < 12; e = addDays(e, -E.step_days), i++) { if (hm && e < hm) break; const from = addDays(e, -(E.window - 1));
        const ds = daily.filter(d => d.date >= from && d.date <= e); if (ds.length >= E.min_days && median(ds.map(d => d.position)) <= E.max_pos) return { earned: true, by: 'google', seen: today }; } }
    if (cleanSince(x.readings, x.now, hm).filter(r => r.site_position > 0 && r.site_position <= E.max_pos).length >= E.clean_n) return { earned: true, by: 'clean', seen: today };
    if (p && bool(p.earned)) { const seen = S((pj(p.basis_json, {}) || {}).earned_seen) || dayOf(p.updated_at);
      if (!seen || !today || daysBetween(seen, today) <= E.expire_days) return { earned: true, by: 'before', seen }; }
    return { earned: false, by: '', seen: '' }; };
  /** C5.7: the baseline position: Google (median of the 4 x 14-day windows before cur) when they hold enough data, else the best position held
   *  in 2 of 3 consecutive clean readings within 120 days; the honeymoon never counts. */
  const heldBest = (cl) => { let best = null; for (let i = 0; i + 2 < cl.length; i++) { const t = cl.slice(i, i + 3).map(r => (r.site_position > 0 ? r.site_position : Infinity)).sort((a, b) => a - b);
    if (Number.isFinite(t[1]) && (best == null || t[1] < best)) best = t[1]; } return best; };
  const baseline = (o) => { const x = o || {}; const hm = honeymoonEnd(x.first_published);
    const g = x.google && x.google.read ? x.google : null; const cl = cleanSince(x.readings, x.now, hm);
    if (g) { const ws = g.windows.baseline.filter(w => w.days > 0 && w.position != null && (!hm || w.from >= hm));
      const imp = ws.reduce((s, w) => s + w.impressions, 0), days = ws.reduce((s, w) => s + w.days, 0);
      if (ws.length >= 2 && imp >= CONFIG.thin.base_min_impr && days >= CONFIG.thin.days28_min) { const gb = r1(median(ws.map(w => w.position)));
        // fix-kit H5: Search Console counts an AI Overview citation at the block's place; when our clean ORGANIC readings of the same weeks (before
        // Google's cur window, at least 3) already held a place past the line of Google's figure, the organic place is the baseline
        const org = heldBest(cl.filter(r => r.day < g.windows.cur.from)); const Lg = fallLine(gb);
        if (org != null && Lg.line != null && org > Lg.line && cl.filter(r => r.day < g.windows.cur.from).length >= 3) return { baseline: org, baseline_src: 'tracker' };
        return { baseline: gb, baseline_src: 'gsc' }; } }
    const best = heldBest(cl);
    return best == null ? { baseline: null, baseline_src: '' } : { baseline: best, baseline_src: 'tracker' }; };

  // ---- settle and freeze (C5.8) ----
  /** RST.settle takes SP.settle's answer for the page (never a second settle rule) and adds only the title-only change (14 days). It blocks
   *  actions, never detection. An unread answer (null) blocks actions too (fails safe). o: { now, title_changed_at } */
  const settle = (sp, o) => { const x = o || {}; const today = dayOf(x.now);
    if (!sp || typeof sp !== 'object') return { settling: true, until: '', since: '', by: 'unread', why: 'We could not read when this page last changed, so nothing changes it this week.', needs_fix: '' };
    const out = { settling: !!sp.settling, until: S(sp.until), since: S(sp.since), by: sp.settling ? 'sp' : '', why: S(sp.why), needs_fix: S(sp.needs_fix) };
    const tc = dayOf(x.title_changed_at);
    if (!out.settling && !out.needs_fix && tc && today) { const until = addDays(tc, CONFIG.title_settle_days);
      if (today < until) return { ...out, settling: true, since: tc, until, by: 'title', why: 'The page title changed on ' + tc + '. Give Google until ' + until + ' before changing the page again.' }; }
    return out; };
  /** Google updates as windows: seo_google_events rows ({kind, status, started_at, ended_at, title}) or seo_events.json marks ({name, start, end}) */
  const updateWindows = (events) => arr(events).map(e => { const name = S(e.title || e.name);
    const kind = S(e.kind).toLowerCase() || (/core update/i.test(name) ? 'core' : /spam update/i.test(name) ? 'spam' : 'other');
    const start = dayOf(e.started_at || e.start), end = dayOf(e.ended_at || e.end); const status = S(e.status).toLowerCase() || (end ? 'complete' : '');
    return { kind, title: name, start, end, status, event_id: S(e.event_id) }; })
    .filter(w => CONFIG.freeze.kinds.includes(w.kind) && w.start)
    .filter((w, i, all) => all.findIndex(v => v.kind === w.kind && v.start === w.start) === i);
  /** C5.8 (as IX.freeze, _index_kit.js): actions held from an update's start to its end + 7 days, verdict cards to its end + 14; a rollout still
   *  open after freeze.max_days does not hold; an announced update starting within 7 days holds refreshes (due). */
  const freeze = (events, now) => { const today = dayOf(now); const F = CONFIG.freeze;
    const out = { frozen: false, verdicts_held: false, due: false, until_actions: '', until_verdicts: '', event: null, reason: '' };
    if (!today) return out;
    // every window is read: an update still rolling out holds with no end date (it wins), else the finished window that holds the longest
    let rolling = null, done = null, due = null;
    for (const w of updateWindows(events)) {
      if (w.start > today) { if (/announc|schedul|due|upcoming/.test(w.status) && daysBetween(today, w.start) <= F.due_days && (!due || w.start < due.start)) due = w; continue; }
      if (!w.end || w.status === 'rolling_out') { if (daysBetween(w.start, today) <= F.max_days && (!rolling || w.start > rolling.start)) rolling = w; continue; }
      const uv = addDays(w.end, F.verdicts_after); if (today <= uv && (!done || uv > addDays(done.end, F.verdicts_after))) done = w; }
    if (done) { const ua = addDays(done.end, F.actions_after), uv = addDays(done.end, F.verdicts_after);
      out.verdicts_held = true; out.until_verdicts = uv; out.event = done; if (today <= ua) { out.frozen = true; out.until_actions = ua; }
      out.reason = 'Google\'s ' + (done.title || 'update') + ' ran from ' + done.start + ' to ' + done.end + '. We look again on ' + (today <= ua ? ua : uv) + '.'; }
    if (rolling) { out.frozen = true; out.verdicts_held = true; out.until_actions = ''; out.until_verdicts = ''; out.event = rolling;
      out.reason = 'Google\'s ' + (rolling.title || 'update') + ' is rolling out (since ' + rolling.start + '): changes wait until it finishes.'; }
    if (due) { out.due = true; if (!out.event) { out.event = due; out.reason = 'Google has announced ' + (due.title || 'an update') + ' for ' + due.start + '. We suggest waiting until it ends.'; } }
    return out; };

  // ---- displaced (C5.10) ----
  /** Google's top page for the search in the market is another of ours in both windows, or 2 of the last 3 clean readings show another of ours.
   *  One window or one reading is a flicker, never displaced. */
  const displaced = (o) => { const x = o || {}; const target = S(x.target_url); if (!urlKey(target)) return { displaced: false, holder_url: '', src: '' };
    const g = x.google && x.google.read ? x.google : null;
    if (g) { const c = g.windows.cur.top_page, b = g.windows.base.top_page;
      if (c && b && !sameUrl(c, target) && !sameUrl(b, target)) return { displaced: true, holder_url: c, src: 'google' }; }
    const cl = readingsOf(x.readings, x.now).filter(r => r.clean && r.site_position > 0 && S(r.site_url)).slice(-3);
    const other = cl.filter(r => !sameUrl(r.site_url, target));
    if (cl.length >= 2 && other.length >= 2) { const cnt = new Map(); for (const r of other) { const k = urlKey(r.site_url); if (!cnt.has(k)) cnt.set(k, { url: r.site_url, n: 0 }); cnt.get(k).n++; }
      const h = [...cnt.values()].sort((a, b) => b.n - a.n)[0]; return { displaced: true, holder_url: h.url, src: 'clean' }; }
    return { displaced: false, holder_url: '', src: '' }; };

  // ---- basis (C5.14): every figure says what it stands on ----
  const basis = (o) => { const x = o || {}; const g = x.google && x.google.read ? x.google : null; const rs = arr(x.readings);
    return { clean_n: rs.filter(r => r.clean === true).length, google_days: g ? g.windows.cur.days : null, google_impr: g ? g.windows.cur.impressions : null,
      checked_of: rs.filter(r => S(r.src).toLowerCase() === 'queue').length, window_days: CONFIG.windows.cur, g_thin: g ? g.thin : null, g_end: g ? g.end : '',
      g_base_thin: g ? !!g.base_thin : null, g_collapse: g ? !!g.collapse : null }; };

  // ---- states (C5.9, C6.3) ----
  const OPEN = ['watch', 'slipping', 'lost', 'recovering'];   // an episode is open while the row is in one of these
  const episodeOpen = (row) => OPEN.includes(S(row && row.state));
  const evList = (row) => { const e = pj(row && row.events_json, []); return Array.isArray(e) ? e.filter(v => v && typeof v === 'object') : []; };
  /** 0 chip only, 1 weekly report line, 2 decision card (a confirmed fall of an earned search), 3 same-day alert (the ranked page is broken) */
  const tier = (row, ctx) => { const r = row || {}; const c = ctx || {}; const st = S(r.state);
    if ((S(r.diagnosis) === 'D1' || S(r.diagnosis) === 'D1b') && S(r.diagnosis_sure) === 'sure') return bool(r.earned) ? 3 : 1;
    if (FELL.includes(st) && bool(r.earned)) {
      if (S(r.diagnosis) === 'D0') return 1;
      if (S(r.diagnosis) === 'D5' && S(r.diagnosis_sure) === 'sure') return 1;
      if (['update', 'top3_grace', 'decided', 'refresh_waiting'].includes(S(r.hold_reason))) return 1;
      return 2; }
    return c.changed || ['demand_down', 'displaced', 'line_only', 'settled_lower', 'thin', 'lost_unsure', 'leave_reminder', 'organic_held', 'ai_answer', 'drifting'].includes(S(r.hold_reason)) ? 1 : 0; };
  const COLS = ['key', 'site_id', 'domain', 'keyword', 'location_code', 'ladder_id', 'rung', 'target_url', 'holder_url', 'site_url', 'displaced', 'earned',
    'state', 'state_since', 'prev_state', 'hold_reason', 'episode', 'episode_at', 'band', 'baseline', 'baseline_src', 'site_position', 'target_position',
    'g_position', 'g_impressions', 'g_days', 'g_prev_position', 'g_prev_impressions', 'share', 'share_prev', 'diagnosis', 'diagnosis_sure', 'diagnosis_json',
    'choices_json', 'incident', 'tier', 'action', 'action_at', 'action_ref', 'outcome', 'outcome_at', 'attempts', 'events_json', 'basis_json', 'mode', 'updated_at'];
  /** the state of one search after this run (C5.9). prev = the stored seo_keyword_state row (or null); input = { now, site_id, domain, keyword,
   *  location_code, ladder_id, rung, target_url, first_published (first publish of the page), readings (queue rows + live rows of 120 days),
   *  google (RST.google answer), freeze (RST.freeze answer), decision (the latest seo_rank_decisions row of this key, published_at = the
   *  content-log publish of its request_id), mode }. A -1 / failed / not-clean reading never moves a state; an unread Google with no new clean
   *  reading changes nothing. Returns exactly the KEYWORD_STATE_COLS; RST.step adds diagnosis, choices and the final tier. */
  const next = (prev, input) => { const x = input || {}; const p = prev && typeof prev === 'object' ? prev : null;
    const now = isoOf(x.now); const today = now.slice(0, 10); const C = CONFIG;
    const g = x.google && x.google.read ? x.google : null;
    const readings = readingsOf(x.readings, now); const cl = readings.filter(r => r.clean);
    const fresh = !p || !!g || cl.some(r => !S(p.updated_at) || r.day > dayOf(p.updated_at) || S(r.checked_at) > S(p.updated_at));
    const key = S(x.key) || stateKey(x.site_id || (p && p.site_id), x.keyword || (p && p.keyword), x.location_code != null ? x.location_code : p && p.location_code);
    const base = { key, site_id: S(x.site_id || (p && p.site_id)), domain: S(x.domain || (p && p.domain)), keyword: S(x.keyword || (p && p.keyword)),
      location_code: num(x.location_code != null ? x.location_code : p && p.location_code), ladder_id: S(x.ladder_id != null ? x.ladder_id : p && p.ladder_id),
      rung: num(x.rung != null ? x.rung : p && p.rung), target_url: S(x.target_url || (p && p.target_url)) };
    if (p && !fresh) { const keep = {}; for (const c of COLS) keep[c] = p[c] == null ? '' : p[c]; return { ...keep, ...base, mode: modeOf(x.mode || p.mode) }; }
    const hm = honeymoonEnd(x.first_published); const inHoney = !!hm && today < hm;
    const ea = earned({ google: g, readings: x.readings, first_published: x.first_published, now, prev: p });
    const prevState = p ? S(p.state) : ''; const wasOpen = OPEN.includes(prevState);
    // an open episode keeps the baseline it opened with (a fall must not become the new normal while it is being decided)
    const bl0 = wasOpen && num(p.baseline) != null ? { baseline: num(p.baseline), baseline_src: S(p.baseline_src) } : baseline({ google: g, readings: x.readings, first_published: x.first_published, now });
    // fix-kit M1: a slow slide moves the 56-day baseline down with the page, so it never crosses a line. The best sustained baseline of the last
    // anchor_days is kept (basis_json.anchor / anchor_at, refreshed while the page holds within a place of it) and the line is drawn from it
    const pbj = (p && pj(p.basis_json, {})) || {};
    let anchor = num(pbj.anchor), anchor_at = S(pbj.anchor_at), anchored = false;
    if (anchor != null && (!anchor_at || daysBetween(anchor_at, today) > C.anchor_days)) { anchor = null; anchor_at = ''; }
    let bl = bl0;
    if (!wasOpen && bl0.baseline != null) {
      if (anchor == null || bl0.baseline <= anchor + 1) { if (anchor == null || bl0.baseline < anchor) anchor = bl0.baseline; anchor_at = today; }
      else if (fallLine(anchor).can_slip) { bl = { baseline: anchor, baseline_src: bl0.baseline_src }; anchored = true; }
    }
    const L = fallLine(bl.baseline); const line = L.line;
    const thin = !g || g.thin;
    const collapse = !!g && !!g.collapse, fading = !!g && !!g.fading;
    const thinHold = thin && !collapse;   // fix-kit H2: a collapsed search is never "too rare to tell"
    const gCur = g && !g.thin ? g.windows.cur.position : null, gPrevW = g && !g.thin ? g.windows.prev.position : null, g7 = g ? g.windows.last7.position : null;
    const latest = cl[cl.length - 1] || null;
    const pos = gCur != null ? gCur : latest ? latest.site_position : null;
    const recent = cl.filter(r => daysBetween(r.day, today) <= C.recent_days);
    const past = (r) => pastLine(r.site_position, line, r.n);
    const epFrom = wasOpen ? dayOf(p.episode_at) : '';
    // signals past the line
    const gPast = L.can_slip && gCur != null && gCur > line;
    // R5: a moderate figure (4-9 impressions in 14 days) must be 2 more places past the line than a strong one
    const gMargin = g && g.strength === 'moderate' ? C.thin.moderate_margin : 0;
    const gConf = gPast && gCur > line + gMargin && g7 != null && g7 > line;
    const gGone = L.can_slip && !!g && g.windows.base.days >= C.thin.days28_min && g.windows.cur.impressions === 0;
    const cPastLatest = L.can_slip && !!latest && daysBetween(latest.day, today) <= C.recent_days && past(latest);
    const pastList = recent.filter(past);
    const cPast2 = cPastLatest && pastList.length >= 2 && daysBetween(pastList[0].day, pastList[pastList.length - 1].day) >= C.clean_apart_days;
    // signals back (hysteresis), counted from the episode's start
    const after = cl.filter(r => !epFrom || r.day >= epFrom);
    const cBack = L.can_slip && after.length >= 1 && !past(after[after.length - 1]);
    const cBack2 = L.can_slip && after.length >= 2 && !past(after[after.length - 1]) && !past(after[after.length - 2]);
    const gBack = L.can_slip && gCur != null && gCur <= line;
    const gBack2 = gBack && gPrevW != null && gPrevW <= line;
    // lost (V1 F1): not found in 3 clean readings over >= 14 days AND no page impressions for >= max(14, 4.6 / lambda) days; never when lambda < 1/7
    const last3 = cl.slice(-C.lost.clean_n);
    const nf3 = last3.length === C.lost.clean_n && last3.every(r => r.site_position === 0) && daysBetween(last3[0].day, last3[last3.length - 1].day) >= C.lost.span_days;
    const lambda = g ? g.page.lambda : null;
    const lostP = nf3 && !!g && lambda != null && lambda >= C.lost.min_lambda && g.page.zero_days >= Math.max(C.lost.min_days, C.lost.lambda_k / lambda);
    // fix-kit H2: a page that also earns other searches never loses all its impressions: the SEARCH's own impressions (query lambda) decide
    const qLam = g ? num(g.q_lambda) : null;
    const lostQ = nf3 && collapse && qLam != null && qLam >= C.lost.min_lambda && num(g.q_zero_days) >= Math.max(C.lost.min_days, C.lost.lambda_k / qLam);
    const lostOk = lostP || lostQ;
    const lostUnsure = nf3 && !lostOk;
    const shareFalls = !!g && g.share_test.falls;
    // slipping (earned only): Google not thin: the cur window AND the last 7 final days past the line; Google thin: 2 clean readings >= 7 days apart
    // past the line AND the page's share of the market falls (binomial); otherwise watch with hold_reason thin
    // fix-kit H2: or the search's impressions collapsed (Google's own evidence) and 2 clean readings >= 7 days apart are past the line
    const slipG = L.can_slip && !thin && gConf;
    const slipC = L.can_slip && cPast2 && ((thin && shareFalls) || collapse);
    // fix-kit H5: a fall in Google's figure only, while 2+ clean ORGANIC readings in Google's cur window stayed found within the line (an AI
    // Overview citation lost, a results-page feature): no fall of the page's organic place. A line (tier 1), never a card. The readings name
    // an AI Overview only when they carry one (aio: present / cited); the step-1 read does not ask for it, so the hold is 'organic_held'
    const orgNow = g ? cl.filter(r => r.day >= g.windows.cur.from) : [];
    const organicHeld = slipG && !slipC && orgNow.length >= 2 && orgNow.every(r => r.site_position > 0 && !past(r));
    const aioSeen = orgNow.some(r => /^(present|cited)$/i.test(S(r.aio)));
    const slip = (slipG && !organicHeld) || slipC;
    let hold = '';
    const nonFall = () => {
      if (inHoney && !ea.earned) return 'new';
      // RP phase 8 L3 (2026-12-16): a search we never ranked for (not earned, no clean reading found us, no Google figure) is `new`, whether it is a
      // ladder rung or a watched search; it was `holding` for a watched search (no publish date, so no honeymoon), which a "Holding" chip misreads
      const gEver = !!g && [g.windows && g.windows.cur, g.windows && g.windows.base, g.windows && g.windows.prev, g.median28].some(w => w && w.position != null);
      if (!ea.earned && !gEver && !(x.readings || []).some(r => r && Number(r.site_position) > 0) && !(Number(pos) > 0)) return 'new';
      const bands = cl.slice(-3).map(r => bandIdx(band(r.site_position))).filter(i => i >= 0);
      const cleanSplit = thin && bands.length >= 2 && Math.max(...bands) - Math.min(...bands) >= C.volatile.clean_bands;
      let swing = false;
      if (g && !g.thin) { const ws = g.windows.weeks.filter(w => w.position != null && w.impressions >= C.volatile.week_min_impr && w.days >= C.volatile.week_min_days);
        const nz = C.noise[band(bl.baseline != null ? bl.baseline : gCur)] || 8; let up = false, down = false;
        for (let i = 1; i < ws.length; i++) { const d = ws[i].position - ws[i - 1].position; if (d >= nz) down = true; if (d <= -nz) up = true; } swing = up && down; }
      if (cleanSplit || swing) return 'volatile';
      const top4 = cl.slice(-C.won.of);
      const wonC = top4.length >= C.won.need && top4.filter(r => r.site_position > 0 && r.site_position <= C.won.top).length >= C.won.need;
      const wonG = !!g && g.median28.days >= C.won.g_days && g.median28.position != null && g.median28.position <= C.won.g_max;
      if (wonC || wonG) return 'won';
      const gBase = g && !g.thin ? g.windows.base.position : null;
      if (gCur != null && gBase != null && gBase - gCur >= C.climb_places) return 'climbing';
      const ref = bl.baseline != null ? bandIdx(band(bl.baseline)) : cl.length >= 3 ? bandIdx(band(cl[0].site_position)) : -1;
      const two = cl.slice(-2); if (ref > 0 && two.length === 2 && two.every(r => r.site_position > 0 && bandIdx(band(r.site_position)) < ref)) return 'climbing';
      return 'holding'; };
    let raw;
    if (!ea.earned || !L.can_slip) { raw = nonFall();
      if (ea.earned && !L.can_slip && bl.baseline != null && pos != null && pos > 0 && pos - bl.baseline >= C.noise.deep) hold = 'line_only'; }
    else if (lostOk) raw = 'lost';
    else if (slip) raw = 'slipping';
    else if (organicHeld) { raw = 'watch'; hold = aioSeen ? 'ai_answer' : 'organic_held'; }
    else if (gPast || gGone || (thin && cPastLatest) || ((collapse || fading) && cPastLatest) || lostUnsure) { raw = 'watch'; hold = lostUnsure ? 'lost_unsure' : thinHold ? 'thin' : ''; }
    else { raw = nonFall();
      // fix-kit M3: Google's 14-day figure lags a fall by about 10 days. Our check "disagrees" only when the last 7 days do not agree with it
      // either, are not moving towards it, and the search's impressions are not fading
      const lp = latest ? latest.site_position : null;
      const toward = g7 != null && gCur != null && lp != null && (g7 - gCur) * (lp - gCur) > 0 && Math.abs(g7 - gCur) >= C.climb_places;
      // fix-kit2 (H5 residue): a gap that was already there in the 3 clean readings before Google's cur window (our organic place far below
      // Google's base figure, as an AI Overview citation counted at the block's place makes it) is not a new disagreement: no weekly D0 alert
      const prevCl = g ? cl.filter(r => r.day < g.windows.cur.from).slice(-3) : []; const gRef = g ? g.windows.base.position : null;
      const stableGap = prevCl.length >= 3 && gRef != null && lp > gCur && prevCl.every(r => (r.site_position > 0 ? r.site_position : 100) - gRef > C.agree_places);
      if (!thin && cPastLatest && gCur != null && lp > 0 && Math.abs(lp - gCur) > C.agree_places && !fading && !(g7 != null && Math.abs(lp - g7) <= C.agree_places) && !toward && !stableGap) hold = 'our_check_disagrees'; }
    // the client's decision for this episode (C9): stop -> parked; a refresh that went live -> recovering until outcome_at
    const dec0 = x.decision && typeof x.decision === 'object' && S(x.decision.choice) && (!p || !S(x.decision.episode) || S(x.decision.episode) === S(p.episode)) ? x.decision : null;
    // fix-kit (app fixer note 3): a refresh is live only through a published content-log row of its request (published_at). A refresh whose run
    // never published within refresh_wait_days of the decision is no decision at all (the choices open again); a missing decision row (the app
    // deletes the row of a failed run) is undecided, and a 'refresh' action carried from the previous row is dropped unless it went live
    const deadRefresh = !!dec0 && S(dec0.choice) === 'refresh' && !dayOf(dec0.published_at) && !!dayOf(dec0.at) && daysBetween(dayOf(dec0.at), today) > C.refresh_wait_days;
    const dec = deadRefresh ? null : dec0;
    const carryAction = !!p && !(S(p.action) === 'refresh' && !dec && prevState !== 'recovering' && !S(p.outcome));
    const choice = dec ? S(dec.choice) : '';
    let outcome = p ? S(p.outcome) : '', outcome_at = p ? S(p.outcome_at) : '';
    const fz = x.freeze || null;
    const events = evList(p);
    const push = (e) => { events.unshift({ at: today, ...e }); };
    let state = raw;
    if (choice === 'stop') state = 'parked';
    else if (choice === 'refresh' && dayOf(dec.published_at)) {
      const due = addDays(dayOf(dec.published_at), C.outcome_days);
      if (!outcome_at || prevState === 'recovering') outcome_at = due;
      if (today < due || (fz && fz.verdicts_held)) state = 'recovering';
      else if (prevState === 'recovering' || !outcome) { outcome = FELL.includes(raw) ? 'not_back' : ['holding', 'climbing', 'won'].includes(raw) ? 'back_up' : 'cant_tell'; push({ kind: 'outcome', outcome }); }
    }
    // hysteresis (C5.9): leaving watch needs one clean reading or a Google window back at or better than the line; leaving slipping / lost needs 2
    if (state === raw && p) {
      if (prevState === 'watch' && !FELL.includes(raw) && raw !== 'watch' && !(cBack || gBack)) { state = 'watch'; if (!hold) hold = S(p.hold_reason); }
      if (FELL.includes(prevState) && !FELL.includes(raw)) { const votes = (cBack2 ? 2 : cBack ? 1 : 0) + (gBack2 ? 2 : gBack ? 1 : 0); if (votes < 2) state = prevState; }
      if (prevState === 'lost' && raw === 'slipping') { const found = cl.filter(r => !epFrom || r.day >= epFrom).filter(r => r.site_position > 0).length
        + (g && g.windows.cur.impressions > 0 ? 1 : 0) + (g && g.windows.prev.impressions > 0 && g.windows.cur.impressions > 0 ? 1 : 0); if (found < 2) state = 'lost'; }
    }
    // episodes (C6.3): opened when a row enters watch / slipping / lost from a calm state; closed when it returns or is parked. A judged refresh that
    // left the search fallen, or a "leave" overtaken by a further fall past the next line, opens a new one (one decision per episode)
    let episode = p ? S(p.episode) : '', episode_at = p ? S(p.episode_at) : '';
    const openNew = (why) => { const id = 'ep' + today.replace(/-/g, ''); episode = id === S(p && p.episode) ? id + 'b' : id; episode_at = today; push({ kind: 'episode_open', episode, why }); };
    const nowOpen = OPEN.includes(state);
    if (nowOpen && !wasOpen && prevState !== 'parked') openNew(state);
    else if (!nowOpen && wasOpen) push({ kind: 'episode_close', episode, to: state });
    else if (nowOpen && prevState === 'recovering' && state !== 'recovering' && outcome === 'not_back') openNew('not_back');
    let attempts = num(p && p.attempts) || 0;
    const decEp = dec ? S(dec.episode) || episode : '';
    if (choice && !events.some(e => e.kind === 'decision' && e.episode === decEp && e.choice === choice)) { push({ kind: 'decision', episode: decEp, choice, by: S(dec.by), pos }); if (choice === 'refresh') attempts++; }
    let reminder = false;
    if (choice === 'leave' && FELL.includes(state) && decEp === episode) { const d = events.find(e => e.kind === 'decision' && e.choice === 'leave' && e.episode === episode);
      // the next line below the position the client left it at (past 20 there is none: "no longer found in the top 50" is the next one)
      const dp = d ? num(d.pos) : null; const nl = dp != null && dp > 0 ? (fallLine(dp).line || 50) : null;
      if (nl != null && pos != null && pastLine(pos, nl, null) && !events.some(e => e.kind === 'reopened' && e.episode === episode)) { push({ kind: 'reopened', episode }); openNew('further_fall'); }
      else if (d && daysBetween(d.at, today) >= C.leave_remind_days && !events.some(e => e.kind === 'leave_reminder' && e.episode === episode)) { push({ kind: 'leave_reminder', episode }); reminder = true; } }
    const disp = displaced({ google: g, readings: x.readings, target_url: base.target_url, now });
    // hold reasons: why a fall has no card this week (C5.9, C9.3)
    const decidedNow = !!dec && decEp === episode && ['leave', 'snooze', 'remind'].includes(choice) && (!S(dec.until) || today < dayOf(dec.until));
    if (FELL.includes(state)) {
      if (choice === 'refresh' && !dayOf(dec.published_at) && decEp === episode) hold = 'refresh_waiting';
      else if (reminder) hold = 'leave_reminder';
      else if (decidedNow) hold = 'decided';
      else if (fz && fz.verdicts_held) hold = 'update';
      else if (L.grace && daysBetween(episode_at || today, today) < C.top3_grace_days && !(pos != null && (pos === 0 || pos > 10))) hold = 'top3_grace';
      // fix-kit2 M-2 (REVIEW_VERIFY): a confirmed fall never carries a reason that says the fall is not confirmed ('thin', 'lost_unsure', a
      // reason carried by the hysteresis from the raw watch branch): the fall stands on the evidence that confirmed it
      else hold = '';
    }
    if (!FELL.includes(state) && !hold && disp.displaced && !(p && bool(p.displaced))) hold = 'displaced';
    // fix-kit M2: "fewer people searched, its position held" only when the last 7 days and the clean readings hold too and the search's share
    // of the site's impressions did not collapse (the week after a real fall the 14-day figure still reads the old place)
    if (!isHeld(state) && !hold && g && g.demand_fell && !g.share_test.falls && !collapse && !gPast && !(L.can_slip && g7 != null && g7 > line) && !cPastLatest) hold = 'demand_down';
    // fix-kit M1: below its anchor by 3+ places but not past the anchor's line: a tier 1 "drifting lower" line
    if (!isHeld(state) && !hold && anchored && pos != null && pos > 0 && pos - anchor >= C.climb_places) hold = 'drifting';
    if (!hold && prevState === 'new' && state !== 'new' && !ea.earned && cl.some(r => r.site_position > 0 && r.site_position <= 20 && hm && r.day < hm) && pos != null && (pos === 0 || pos > 20)) hold = 'settled_lower';
    const changedState = !p || prevState !== state;
    if (changedState && p) push({ kind: 'state', from: prevState, to: state, pos });
    const row = { ...base, holder_url: disp.holder_url, site_url: latest ? S(latest.site_url) : g ? S(g.windows.cur.top_page) : '', displaced: disp.displaced, earned: ea.earned,
      state, state_since: changedState ? today : S(p.state_since) || today, prev_state: changedState ? prevState : S(p.prev_state), hold_reason: hold, episode, episode_at,
      band: band(pos), baseline: bl.baseline, baseline_src: bl.baseline_src, site_position: latest ? latest.site_position : null, target_position: latest ? num(latest.target_position) : null,
      g_position: g ? g.windows.cur.position : null, g_impressions: g ? g.windows.cur.impressions : null, g_days: g ? g.windows.cur.days : null,
      g_prev_position: g ? g.windows.base.position : null, g_prev_impressions: g ? g.windows.base.impressions : null,
      share: g ? g.share : null, share_prev: g ? g.share_prev : null,
      diagnosis: p ? S(p.diagnosis) : '', diagnosis_sure: p ? S(p.diagnosis_sure) : '', diagnosis_json: p ? S(p.diagnosis_json) : '', choices_json: p ? S(p.choices_json) : '',
      incident: p && FELL.includes(state) ? S(p.incident) : '', tier: 0,
      action: dec ? choice : carryAction ? S(p.action) : '', action_at: dec ? S(dec.at) : carryAction ? S(p.action_at) : '', action_ref: dec ? S(dec.request_id) : carryAction ? S(p.action_ref) : '',
      outcome, outcome_at, attempts, events_json: JSON.stringify(events.slice(0, C.events_max)),
      basis_json: JSON.stringify({ ...basis({ google: g, readings }), line, first_bad_at: '', anchor, anchor_at, earned_seen: ea.seen || '',
        // fix-kit2 M8: could Look after ever act on this search (the app says it per ladder); the rule itself (lookAfterMay) is unchanged
        ...(() => { const la = lookAfterReach({ earned: ea.earned, baseline: bl.baseline, state }, g); return { look_after_can: la.can, look_after_why: la.why }; })() }),
      mode: modeOf(x.mode || (p && p.mode)), updated_at: now };
    if (!isHeld(state) || state === 'parked') { row.diagnosis = ''; row.diagnosis_sure = ''; row.diagnosis_json = ''; row.choices_json = ''; }
    row.tier = tier(row, { changed: changedState && !!p });
    return row; };
  /** did anything the client or the app reads change (upsert changed rows only, C6.1)? */
  const changed = (prev, row) => !prev || COLS.some(c => c !== 'updated_at' && S(prev[c]) !== S(row && row[c]));
  /** RP phase 8 L2 (2026-12-16): did anything the CLIENT sees change? (the callback's rank_protect.changed). A rewritten row whose only change is
   *  the mode (shadow -> on), a position or a basis is written (changed above) but is not news to the client. A new row counts. */
  const VISIBLE = ['state', 'hold_reason', 'displaced', 'holder_url', 'earned', 'episode', 'baseline', 'diagnosis', 'diagnosis_sure', 'choices_json', 'incident', 'tier', 'action', 'outcome'];
  const visibleChanged = (prev, row) => !prev || VISIBLE.some(c => S(prev[c]) !== S(row && row[c]));

  // ---- the first bad day (for D3o / D5 / large falls): the start of the trailing run past the line in Google's days and the clean readings ----
  const firstBad = (row, o) => { const x = o || {}; const L = fallLine(row && row.baseline); const g = x.google && x.google.read ? x.google : null;
    let at = '';
    if (L.can_slip && g) { const d = g.daily; let i = d.length - 1, first = ''; while (i >= 0 && d[i].position > L.line) { first = d[i].date; i--; } if (first) at = first; }
    if (L.can_slip) { const cl = readingsOf(x.readings, x.now).filter(r => r.clean); let j = cl.length - 1, first = '';
      while (j >= 0 && pastLine(cl[j].site_position, L.line, cl[j].n)) { first = cl[j].day; j--; } if (first && (!at || first < at)) at = first; }
    return at || dayOf(x.known) || dayOf(row && row.episode_at) || dayOf(x.now); };   // known: the first bad day this open episode already recorded (an unread week never moves it)

  // ---- diagnosis (C5.11, step 1 codes D0 D1 D1b D2 D4 D3o D5 D7 D9; D-AIO D3c D6 D8 come in step 2 and are never returned here) ----
  /** one cause, the first certain, cheapest and most certain first (V1 F9). input: { row (RST.next answer), now, google, readings, page_watch
   *  (seo_page_watch rows), alerts (seo_console_alerts rows), index_rows (seo_index_pages rows), logs (content log rows), events (Google updates),
   *  sitewide (bool: the site-wide rule holds for this row), domain }. -> { code, sure: sure|likely|unsure, reason_args, evidence[] } or null when
   *  the row needs no cause (not watch / slipping / lost and our check agrees with Google). */
  const diagnose = (input) => { const x = input || {}; const row = x.row || {}; const st = S(row.state); const today = dayOf(x.now);
    if (!(['watch', 'slipping', 'lost'].includes(st) || S(row.hold_reason) === 'our_check_disagrees')) return null;
    const urls = [S(row.target_url), S(row.site_url), S(row.holder_url)].filter(u => urlKey(u));
    const mine = (u) => urls.some(v => sameUrl(u, v));
    const out = (code, sure, reason_args, evidence) => ({ code, sure, reason_args: reason_args || {}, evidence: evidence || [] });
    const g = x.google && x.google.read ? x.google : null;
    // D0: our own check disagrees with Google's figure: ours, never the client's
    if (S(row.hold_reason) === 'our_check_disagrees') return out('D0', 'sure', { g_position: row.g_position, site_position: row.site_position },
      ['Search Console shows the page at about ' + row.g_position + ' in this market; our own check this week did not agree.']);
    // D1: the page is broken (Page Watch, Index coverage); bypasses freeze and settle
    for (const w of arr(x.page_watch).filter(w => mine(w.url))) { const hs = num(w.status) || 0;
      const why = hs >= 400 ? 'http_' + hs : bool(w.noindex) ? 'noindex' : bool(w.robots_blocked) ? 'blocked' : S(w.moved_to) ? 'redirect'
        : (w.canonical_ok === false || S(w.canonical_ok) === 'false') && S(w.canonical) ? 'canonical' : '';
      if (why) return out('D1', 'sure', { url: S(w.url), why, status: hs, to: S(w.moved_to || (why === 'canonical' ? w.canonical : '')) }, ['Page Watch read ' + S(w.url) + ' on ' + dayOf(w.checked_at) + ': ' + why + '.']); }
    for (const r of arr(x.index_rows).filter(r => mine(r.url) && S(r.action).toLowerCase() !== 'leave_out')) { const hs = num(r.http_status) || 0;
      if (hs >= 400 || S(r.noindex)) return out('D1', 'sure', { url: S(r.url), why: hs >= 400 ? 'http_' + hs : 'noindex', status: hs }, ['Index coverage read ' + S(r.url) + ': ' + (hs >= 400 ? 'it answered ' + hs : 'noindex') + '.']); }
    // D1b: a manual action or a security issue on the site (Console Alerts mail or the monthly check-in), still open
    const ca = arr(x.alerts).filter(a => ['manual_action', 'security'].includes(S(a.kind)) && S(a.status).toLowerCase() !== 'resolved' && !S(a.resolved_at)
      && (!today || !dayOf(a.received_at) || daysBetween(dayOf(a.received_at), today) <= CONFIG.console_days));
    if (ca.length) return out('D1b', 'sure', { kind: S(ca[0].kind), received_at: dayOf(ca[0].received_at) }, [S(ca[0].subject)]);
    // D2: Google has not got the page in search
    const ix = arr(x.index_rows).find(r => (sameUrl(r.url, row.target_url) || sameUrl(r.url, row.site_url)) && ['not_indexed', 'excluded'].includes(S(r.state).toLowerCase()) && S(r.action).toLowerCase() !== 'leave_out');
    if (ix) return out('D2', 'sure', { url: S(ix.url), cause: S(ix.cause), state: S(ix.state) }, ['Index coverage: ' + S(ix.url) + ' is not in Google' + (S(ix.cause) ? ' (' + S(ix.cause) + ')' : '') + '.']);
    // D4: another page of ours holds the search
    if (bool(row.displaced) && S(row.holder_url)) return out('D4', 'sure', { holder_url: S(row.holder_url), target_url: S(row.target_url) }, ['Google shows ' + S(row.holder_url) + ' for this search, not ' + S(row.target_url) + '.']);
    const fb = firstBad(row, x);
    // D3o: our own publish 3-28 days before the first bad signal
    const pub = arr(x.logs).filter(l => S(l.status).toLowerCase() === 'published' && (mine(l.published_url) || mine(l.existing_page_url)) && dayOf(l.published_at))
      .map(l => ({ at: dayOf(l.published_at), url: S(l.published_url) })).filter(l => { const d = daysBetween(l.at, fb); return d != null && d >= CONFIG.d3o.min_days && d <= CONFIG.d3o.max_days; })
      .sort((a, b) => (a.at < b.at ? 1 : -1));
    if (pub.length) return out('D3o', 'sure', { published_at: pub[0].at, url: pub[0].url, first_bad_at: fb }, ['We published a new version of ' + pub[0].url + ' on ' + pub[0].at + '; the fall started on ' + fb + '.']);
    // D5: a Google update; sure only with a control (the site-wide rule, or the site's market clicks down >= 20%); else likely, and go on
    let likely = null;
    const w5 = updateWindows(x.events).find(w => w.start <= fb && fb <= addDays(w.end || addDays(w.start, CONFIG.freeze.max_days), CONFIG.freeze.actions_after));
    if (w5) { const cf = g && g.site ? g.site.clicks_fall : null; const control = !!x.sitewide || (cf != null && cf >= CONFIG.d5_clicks_fall);
      // fix-kit M7: the update's state on this day (rolling = no end yet; ended = its end is past), so no screen says "is rolling out" after it ended
      const rolling = !w5.end, ended = !!w5.end && !!today && w5.end < today;
      const d5 = out('D5', control ? 'sure' : 'likely', { title: w5.title, start: w5.start, end: w5.end, first_bad_at: fb, sitewide: !!x.sitewide, clicks_fall: cf, rolling, ended },
        ['The fall started on ' + fb + ', during ' + (w5.title || 'a Google update') + ' (' + w5.start + (w5.end ? ' to ' + w5.end : ', still rolling out') + ').']);
      if (control) return d5; likely = d5; }
    // D7 (fix-kit H3, fix-kit2 M-3): a page NEW to the results that now holds our OLD place or better, in >= 2 clean readings since the fall
    // (social / forum hosts and our own site excluded). NEW = not in the top d7_depth (20) of any clean reading before the fall: a page that sat at
    // #11-#20 and moved up into the slot we left is not a competitor gain (and an entrant at #20 itself could be a one-slot move from #21, so
    // it must be above #20). `sure` only when every reading before the fall kept its top 20 (top20_json, stored since 2026-12-16); with only a
    // top 10 kept the same finding is `likely` and its sentence says "the top 10", so nothing suggests a refresh or lets Look after act on it
    const cl = readingsOf(x.readings, x.now).filter(r => r.clean); const dom = hostOf(x.domain || row.domain);
    const before = cl.filter(r => r.day < fb), since = cl.filter(r => r.day >= fb);
    const oldFound = before.map(r => r.site_position).filter(v => v > 0);
    const oldPos = num(row.baseline) > 0 ? num(row.baseline) : oldFound.length ? Math.min(...oldFound) : null;
    let d7likely = null;
    if (before.length && since.length >= 2 && oldPos != null) { const D = CONFIG.d7_depth; const deep = before.every(r => !!top20Raw(r)); const depth = deep ? D : 10;
      const was = new Set(before.flatMap(r => topOf(r, depth).map(t => t.domain))); const lim = Math.min(Math.ceil(oldPos), D - 1);
      const above = (r) => topOf(r, D).filter(v => v.p <= lim && (!(r.site_position > 0) || v.p < r.site_position)).map(v => v.domain)
        .filter(d => !was.has(d) && !isSocial(d, '') && !(dom && (d === dom || d.endsWith('.' + dom))));
      const cnt = new Map(); for (const r of since) for (const d of new Set(above(r))) cnt.set(d, (cnt.get(d) || 0) + 1);
      const entrants = [...cnt.entries()].filter(([, n]) => n >= 2).map(([d]) => d).sort();
      if (entrants.length) { const d7 = out('D7', deep ? 'sure' : 'likely', { entrants: entrants.slice(0, 5), first_bad_at: fb, old_position: oldPos, depth },
        ['Pages from ' + entrants.slice(0, 3).join(', ') + ' that were not in the top ' + depth + ' of our checks before the fall now rank at #' + Math.ceil(oldPos)
          + ' or higher, where yours was, in ' + since.length + ' of our checks' + (deep ? '.' : ' (before the fall we kept only the top 10, so they may have been just below it).')]);
        if (deep) return d7; d7likely = d7; } }
    if (likely) return likely;
    if (d7likely) return d7likely;
    return out('D9', 'unsure', { first_bad_at: fb }, []); };

  // ---- choices (C5.13) and Look after (C7.2) ----
  /** from the top 10 to worse than 20 for >= 28 days, or lost */
  const largeLastingFall = (row, o) => { const x = o || {}; const r = row || {}; if (S(r.state) === 'lost') return true; const B = num(r.baseline);
    if (B == null || B > CONFIG.large_fall.from) return false; const bj = pj(r.basis_json, {}) || {};
    const pos = num(r.g_position) != null && bj.g_thin === false ? num(r.g_position) : num(r.site_position);
    if (pos == null || !(pos === 0 || pos > CONFIG.large_fall.to)) return false;
    const fb = S(x.first_bad_at) || S(bj.first_bad_at) || S((pj(r.diagnosis_json, {}).reason_args || {}).first_bad_at) || S(r.episode_at);
    return !!fb && daysBetween(fb, dayOf(x.now)) >= CONFIG.large_fall.days; };
  /** fix-kit2 M8 (REVIEW_SEO): could "Look after this ladder" EVER refresh this search's page by itself? It acts only on a large lasting fall
   *  from the top 10 of an earned search, and only when Google's own figure for the search is not thin (lookAfterMay: never on thin evidence).
   *  Thinness is judged on the search's usual window: the current one while it holds, the one before the fall while an episode is open.
   *  -> { can: true | false | null (Google not read), why: '' | 'not_earned' | 'not_top10' | 'google_unread' | 'google_thin' }. The app says
   *  per ladder "this search has too few searches in your market for us to act by ourselves" on google_thin. */
  const lookAfterReach = (row, google) => { const r = row || {}; const g = google && google.read ? google : null;
    if (!bool(r.earned)) return { can: false, why: 'not_earned' };
    const B = num(r.baseline); if (B == null || B <= 0 || B > CONFIG.large_fall.from) return { can: false, why: 'not_top10' };
    if (!g) return { can: null, why: 'google_unread' };
    if (OPEN.includes(S(r.state)) ? !!g.base_thin : !!g.thin) return { can: false, why: 'google_thin' };
    return { can: true, why: '' }; };
  /** C7.2: may "Look after this ladder" refresh this page now? lookAfter: { on, cap, used_month, used_page_6m, misses } (the app counts them) */
  const lookAfterMay = (row, lookAfterIn, ctx) => { const r = row || {}; const la = lookAfterIn || {}; const c = ctx || {};
    const no = (why) => ({ ok: false, why });
    if (!la.on) return no('off');
    if ((num(la.misses) || 0) >= CONFIG.look_after.misses_pause) return no('paused');
    if (!FELL.includes(S(r.state))) return no('not_fallen');
    if ((pj(r.basis_json, {}) || {}).look_after_why === 'google_thin') return no('google_thin'); // fix-kit2 M8: the search itself is too rarely shown to act on, whatever the cause
    if (!(S(r.diagnosis) === 'D7' && S(r.diagnosis_sure) === 'sure')) return no('cause_not_sure');
    if ((pj(r.basis_json, {}) || {}).g_thin !== false) return no('google_thin');
    if (!largeLastingFall(r, c)) return no('not_large');
    if (c.freeze && (c.freeze.frozen || c.freeze.due)) return no('update');
    if (c.settle && c.settle.settling) return no('settle');
    if (S(r.incident)) return no('incident');
    if ((num(la.used_month) || 0) >= (num(la.cap) == null ? 1 : num(la.cap))) return no('cap_month');
    if ((num(la.used_page_6m) || 0) >= CONFIG.look_after.per_page_6m) return no('cap_page');
    return { ok: true, why: '' }; };
  /** C5.13: the ordered choices for a fallen row (or a watch row whose page is broken); `suggested` only when the diagnosis is sure. A refresh
   *  that must wait (settle / update) carries blocked + until. ctx: { now, settle, freeze, first_bad_at } */
  const choices = (row, lookAfterIn, ctx) => { const r = row || {}; const c = ctx || {}; const code = S(r.diagnosis); const sure = S(r.diagnosis_sure) === 'sure';
    const fix = ['D1', 'D1b', 'D2'].includes(code);
    if (!FELL.includes(S(r.state)) && !(fix && S(r.state) === 'watch')) return [];
    if (code === 'D0') return [];
    const ch = (choice, extra) => ({ choice, suggested: false, ...(extra || {}) });
    const wait = (o) => ({ ...o, ...(c.settle && c.settle.settling ? { blocked: 'settle', until: S(c.settle.until) }
      : c.freeze && (c.freeze.frozen || c.freeze.due) ? { blocked: 'update', until: S(c.freeze.until_actions) } : {}) });
    let out;
    if (fix) out = [ch('fix', { task: code === 'D1' ? 'page_fix' : code === 'D1b' ? 'console' : 'index', suggested: sure }), ch('snooze')];
    else if (code === 'D4') { const ra = (pj(r.diagnosis_json, {}) || {}).reason_args || {};
      out = [ch('replan', { variant: 'holder', holder_url: S(r.holder_url || ra.holder_url), suggested: sure }), ch('replan', { variant: 'keep_target', target_url: S(r.target_url) }), ch('leave')]; }
    else if (code === 'D5') out = [ch('remind', { suggested: sure, until: S((c.freeze && (c.freeze.until_verdicts || c.freeze.until_actions)) || '') }), ch('leave'), ch('snooze')];
    else if (code === 'D3o') out = [ch('leave', { suggested: sure }), ch('snooze'), ch('replan'), ch('stop')];
    else { const big = largeLastingFall(r, c);
      out = [ch('leave', { suggested: sure && !big }), ch('refresh', wait({ suggested: sure && code === 'D7' && big })), ch('replan'), ch('stop'), ch('snooze')]; }
    const la = lookAfterMay(r, lookAfterIn, c);
    return out.map(o => (o.choice === 'refresh' ? { ...o, look_after: la.ok, look_after_why: la.why } : o)); };

  // ---- site-wide incident (C5.12, V1 F17) ----
  /** >= 3 of a site's earned searches (or >= 2 that are >= 30% of them; one fall is never an incident) confirm a fall within 14 days: one incident
   *  id `<site_id>:<first day>`, reused while its rows stay fallen. rows: the site's state rows after RST.next. */
  const incident = (rows, now) => { const all = arr(rows); const today = dayOf(now); const W = CONFIG.sitewide;
    const earnedN = all.filter(r => bool(r.earned)).length;
    const falls = all.filter(r => bool(r.earned) && FELL.includes(S(r.state)) && dayOf(r.episode_at)).sort((a, b) => (dayOf(a.episode_at) < dayOf(b.episode_at) ? -1 : 1));
    let best = [];
    for (let i = 0; i < falls.length; i++) { const grp = falls.filter(r => { const d = daysBetween(dayOf(falls[i].episode_at), dayOf(r.episode_at)); return d != null && d >= 0 && d <= W.days; });
      if (grp.length > best.length) best = grp; }
    const known = best.map(r => S(r.incident)).find(Boolean);
    const ok = best.length >= W.min_n && (best.length >= W.n || (earnedN > 0 && best.length / earnedN >= W.share))
      && (!!known || !today || daysBetween(dayOf(best[best.length - 1].episode_at), today) <= W.days * 2);
    if (!ok) return { incident: '', keys: [] };
    return { incident: known || S(best[0].site_id) + ':' + dayOf(best[0].episode_at), keys: best.map(r => S(r.key)) }; };

  // ---- one row, one site ----
  /** next + diagnosis + choices + tier for one search (without the site-wide pass). ctx: { page_watch, alerts, index_rows, logs, events, sitewide,
   *  lookAfter }; input as RST.next plus settle (RST.settle answer) */
  const step = (prev, input, ctx) => { const x = input || {}; const c = ctx || {}; const row = next(prev, x);
    const needs = (['watch', 'slipping', 'lost'].includes(row.state)) || row.hold_reason === 'our_check_disagrees';
    const known = prev && S(prev.episode) && S(prev.episode) === S(row.episode) ? S(pj(prev.basis_json, {}).first_bad_at) : '';
    const d = needs ? diagnose({ ...c, row, now: x.now, google: x.google, readings: x.readings, domain: x.domain, known }) : null;
    if (d) { const fb = d.reason_args.first_bad_at || firstBad(row, { google: x.google, readings: x.readings, now: x.now, known });
      row.diagnosis = d.code; row.diagnosis_sure = d.sure; row.diagnosis_json = JSON.stringify(d);
      const bj = pj(row.basis_json, {}); bj.first_bad_at = fb; row.basis_json = JSON.stringify(bj);
      if (d.code === 'D5' && d.sure === 'sure' && FELL.includes(row.state) && !row.hold_reason) row.hold_reason = 'update';
      row.choices_json = JSON.stringify(choices(row, c.lookAfter, { now: x.now, settle: x.settle, freeze: x.freeze, first_bad_at: fb })); }
    else if (!isHeld(row.state)) { row.diagnosis = ''; row.diagnosis_sure = ''; row.diagnosis_json = ''; row.choices_json = ''; }
    row.tier = tier(row, { changed: !!prev && S(prev.state) !== row.state });
    return row; };
  /** every protected search of one site: o = { now, items: [{ prev, input, ctx }], ctx (shared: page_watch, alerts, index_rows, logs, events) }.
   *  Runs next for every row, the site-wide incident, then the diagnosis with that incident as D5's control. */
  const site = (o) => { const x = o || {}; const items = arr(x.items); const shared = x.ctx || {};
    const first = items.map(it => next(it.prev || null, it.input || {}));
    const inc = incident(first, x.now);
    const rows = items.map((it, i) => { const r = step(it.prev || null, it.input || {}, { ...shared, ...(it.ctx || {}), sitewide: inc.keys.includes(first[i].key) });
      r.incident = inc.keys.includes(r.key) ? inc.incident : FELL.includes(r.state) ? S(r.incident) : '';
      return r; });
    return { rows, incident: inc.incident, incident_keys: inc.keys, changed: rows.filter((r, i) => changed(items[i].prev || null, r)).length }; };

  return { VISIBLE, visibleChanged, VERSION, MODES, modeOf, siteKey, ladderKey, mode, readCap, lookAfter, KILL_KEY, killed, mayPay, writes, clientVisible, holds,
    norm, stateKey, readingKey, decisionKey, urlKey, sameUrl, STATES, HELD, FELL, isHeld, fell, ALPHA3, alpha3,
    CONFIG, COLS, band, fallLine, pastLine, overlap, clean, readingsOf, readDue, gscRange, binomCdf, shareTest, google, honeymoonEnd, earned, baseline,
    settle, updateWindows, freeze, displaced, basis, episodeOpen, tier, next, changed, firstBad, diagnose, largeLastingFall, lookAfterReach, lookAfterMay, choices,
    incident, step, site };
})();
const CONFIG = { default_pages_per_week: 1, max_pages_per_week: 3, skip_recent_days: 90, striking_min_impressions: 30, striking_min_position: 4, striking_max_position: 20, publish_reminder_days: 7, upcoming: 4,
  max_active: 2, max_waiting: 3, waiting_days: 120, gate_head_position: 30, won_checks: 4, won_position: 3, suggestions: 5,
  // B4-3 (2026-10-15, benchmark area 4): at most this many refreshes of decaying pages offered in one week, and the days a page
  // is left alone after any refresh before it can be queued again (Semrush's own content-audit guide says to wait at least two
  // months before judging a refresh: https://www.semrush.com/blog/content-audit/)
  decay_per_week: 2,   // CR26 (section 207): decay_refresh_days (60) is gone: a page refreshed or published recently settles by SP.settle
  // R-K7: a run outside a cycle (on demand, the old weekly schedule) counts the pages started in the last 6 days as this week's
  // P1 (2026-11-12): a page run may wait up to 6 h for a writing slot and then write for up to 2 h, so a `started` row is in flight for 8 h
  // (app/server/src/services/cadence.ts CADENCE.inFlightHours, shared PAGE_IN_FLIGHT_HOURS)
  cycle_window_days: 6, in_flight_hours: 8,
  // F-KW: a ladder planned longer ago than this is checked again before its first page (cycles.ts QUEUED_RECHECK_DAYS); a cycle is 7 days
  recheck_days: 60, cycle_days: 7 };
// ---- the contract (app/shared/src/cycles.ts): levels, the sources each level writes on its own, the item key ----
const LEVELS = [1, 2, 3], DEFAULT_LEVEL = 2;
const AUTO_SOURCES = { 1: ['ladder'], 2: ['ladder', 'decay', 'striking', 'ai_refresh'], 3: ['ladder', 'decay', 'striking', 'ai_refresh', 'trend', 'ai_answer'] };
const CLIENT_CHOSEN = new Set(['', 'client_typed', 'client_picked']);   // '' = neither the settings row nor the ladder's own rows name a chooser: a ladder from before chosen_by existed (chooserOf)
const cycleNorm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();   // cycles.ts cycleNorm / itemKey, character for character
let trigger = {}; try { const t = $('Manual Run').first(); trigger = (t && t.json) || {}; } catch (e) {}
if (trigger.body && typeof trigger.body === 'object') trigger = { ...trigger, ...trigger.body };
const rowsOf = (name) => { try { return $(name).all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error); } catch (e) { return []; } };
const normD = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const norm = cycleNorm;
const lc = (v) => String(v == null ? '' : v).toLowerCase().trim();
const sites = rowsOf('Load Sites').filter(r => r.site_id && r.domain), cad = rowsOf('Load Cadence').filter(r => r.site_id), ladders = rowsOf('Load Ladders').filter(r => r.ladder_id && r.keyword), qh = rowsOf('Load Query History'), trends = rowsOf('Load Trends'), logs = rowsOf('Load Content Log').filter(r => r.keyword);
const settings = rowsOf('Load Ladder Settings').filter(r => r.ladder_id);
// P1: the websites' business profiles (seo_profiles, written by "Set up my business profile"): the author fields the readiness rule reads
const profileRows = rowsOf('Load Profiles (Cadence)').filter(r => r.site_id || r.domain);
// R16 (2026-10-13): the node loads the ranks of EVERY rung now (it was rung 4 only). The won / gate rules still read the main keyword's
// own rows (headRanks); every rung's rows carry the results page the Rank Tracker stored for that keyword, which the fit gate reads.
const allRanks = rowsOf('Load Main Keyword Ranks').filter(r => r.ladder_id && r.keyword);
const headRanks = allRanks.filter(r => Number(r.rung) === 4 || r.rung === '' || r.rung == null);
// 2026-10-12 (FIX_PLAN D11): the site's page inventory (seo_pages, filled weekly by the Site Tracker). A candidate whose search a live page
// already answers is not written as a new post: a ladder page becomes a refresh of that page, an opportunity post is dropped and named.
const pageRows = rowsOf('Load Pages (Cadence)').filter(r => r.site_id && r.url);
// CR26 (section 207, contract C1): Google's state of each page (seo_index_pages: indexed, last crawl, the client's own improvement) for the settle
// rule; no row = the 28-day floor alone. Mirror: app/server/src/services/cadence.ts (CadenceInput.indexRows)
const indexRowsC = rowsOf('Load Index Pages (Cadence)').filter(r => r.url);
// v4.12 (AI_GROWTH_SPEC.md): the AI targets the AI Growth loop queued (questions AI answers without the business) and each site's AI pages a month
const aiTargets = rowsOf('Load AI Targets (Cadence)').filter(r => r.target_id && r.status === 'queued'), monitors = rowsOf('Load Monitors (Cadence)');
// FX-C RC-11: the AI targets being written (an AIR page started this cycle is on top of pages_per_week; read only for a website that is on)
const aiTargetsWriting = rowsOf('Load AI Targets Writing (Cadence)').filter(r => r.target_id && r.status === 'writing');
// R90 (2026-10-16): the names AI uses for other companies (seo_cache ai_brands:<site>), for the fit gate of the stored rungs
const aiBrandRows = rowsOf('Load AI Brands (Cadence)').filter(r => r.key);
// ---- AIR (2026-11-06, docs/ai-ranking-2026-11-05 DESIGN 2.F / 6.7, package P6): the AI-ranking rows of seo_cache (kind 'air': the kill switch
// `air:kill` and each website's protect list `air:protect:<site>`). They change NOTHING unless the website's seo_monitors.ai_rank_mode is `on`
// and the kill switch is off (AIRF.writesSinks): off and shadow run exactly today's path. On a website that is on:
//   * RESERVE (`ai_rank_reserve`): the top queued AI target AIR chose (seo_ai_targets.origin 'ai_rank') is written at levels 2 and 3, ON TOP of
//     pages_per_week, at most one a week and inside ai_pages_month (it takes the AI page of the week; the other AI target is suggested). The
//     page is an ordinary `ai_answer` / `ai_refresh` run. Level 1, the pile-up guard, waiting for the first keyword, the author profile: it waits.
//   * HONOUR (P3's note on F-37, owner D13; narrowed by FX-C RC-6, 2026-11-06): AIR keeps a question of the client's own tracked AI panel that
//     the cadence's topic gate may call "too broad". The reserved slot honours ONLY that verdict, and only when the keyword shares a meaningful
//     word with what the site sells (its services, AIR_SVC_STOP words left out): a broad question about the client's own service is written.
//     "off topic" (a page about something the business does not sell) and every safety refusal (own brand, another brand, government, portal,
//     job search, navigational, other market) refuse it, listed in `refused` with its target_id so AIR stops proposing it. The global gate is
//     not changed; nothing outside the reserved slot is honoured.
//   * ONE PAGE, ONE REWRITE (FX-C RC-2): on a website that is on, no page address is written twice in one run (nor one another keyword's run
//     started in the last 7 days), and the reserved page is skipped (the slot passes to the next AIR target) when a page of this run already
//     targets the same search or the same page, or a live page already answers it (air.held lists each with its reason).
//   * PROTECT: a page AI answers cite (the protect list AIR stores, each entry until a date) is never rewritten by the cadence for ANOTHER
//     keyword: a ladder rung, a striking-distance or decay refresh, or another AI refresh aimed at it becomes a suggestion with the reason. An
//     item the client approved, and AIR's own refresh of that page, are not held.
const airCacheRows = rowsOf('Load AIR Cache (Cadence)').filter(r => r.key);
const airKill = AIRF.killed(airCacheRows);
// ---- RANK PROTECTION (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C8; mirror app/server/src/services/cadence.ts + rankHold.ts, shared
// cases harness/rank_hold_cases.json). Owner rule: nothing that ranked is rewritten without the client's yes. Per website (seo_rank_protect, the
// `_site` row, RST.mode; no row or an unread switch = off):
//   * on: a pick is HELD (a suggestion with the reason) when its page (existing_page_url, or a ladder page's target_url; host-agnostic) is the
//     target, the holder or the site's ranking page of a search the website EARNED (seo_keyword_state earned, any state), or its keyword is
//     such a search (LRU.sameSearch in the website's market); and every pick of a ladder whose main keyword fell (slipping / lost) with no
//     decision of the client in that fall's episode (seo_rank_decisions; snooze / remind is no decision) waits, new rungs included. One choke
//     point: pageHeld (picks, the level-3 AI page) and the reserved AI ranking slot. Exempt: an item the client approved for this cycle (a
//     held item may be approved). The keyword states could not be read: no existing page is rewritten on its own that week.
//   * shadow: the same rule marks `rp_would_block` on the item (C8.4: that mark only, no rank_protect block), and holds nothing.
//   * off: exactly today's plan. The kill switch (seo_cache `rp:kill`, unread = killed) never lifts a hold (G5): it only says so.
const rawRowsOf = (name) => { try { return $(name).all().map(i => (i && i.json) || {}); } catch (e) { return null; } };
const rpSwitchRows = rawRowsOf('Load Rank Protect (Cadence)');
const rpKilled = RST.killed(rawRowsOf('Load RP Kill (Cadence)'));
const rpStateRaw = rawRowsOf('Load Keyword State (Cadence)');
const rpStateUnread = rpStateRaw === null || rpStateRaw.some(r => r && r.error);
const rpEarned = (rpStateRaw || []).filter(r => r && !r.error && r.key && (r.earned === true || /^(true|1|yes)$/i.test(String(r.earned == null ? '' : r.earned))));
const rpDecisions = rowsOf('Load Rank Decisions (Cadence)').filter(r => r.state_key);
const RP_UNDECIDED = new Set(['snooze', 'remind']);   // "ask me later" is not a decision: the ladder keeps waiting
const AIR_TOPIC_REASONS = new Set(['too broad']);   // FX-C RC-6: the only gate verdict the reserved slot honours, and only on a service word (never off topic, never a safety refusal)
// the words that never make a keyword "about a service" of the site (stop, seller and place words); mirrored word for word in app/server/src/services/cadence.ts
const AIR_SVC_STOP = new Set(['the', 'and', 'for', 'with', 'what', 'how', 'which', 'are', 'can', 'does', 'your', 'you', 'that', 'this', 'from', 'into', 'best', 'top', 'list', 'guide', 'who', 'near', 'online', 'free', 'cost', 'price', 'prices',
  'company', 'companies', 'service', 'services', 'solution', 'solutions', 'provider', 'providers', 'firm', 'firms', 'agency', 'agencies', 'partner', 'partners', 'consultant', 'consultants', 'consulting', 'consultancy',
  'expert', 'experts', 'specialist', 'specialists', 'software', 'business', 'businesses', 'uae', 'dubai', 'abu', 'dhabi', 'sharjah', 'saudi', 'ksa', 'riyadh', 'jeddah', 'qatar', 'doha', 'oman', 'bahrain', 'kuwait', 'pakistan', 'karachi', 'lahore', 'islamabad', 'india', 'usa', 'london']);
const isAirTarget = (t) => String((t && t.origin) || '') === 'ai_rank';
// keyword-first: the client's decisions on the "Coming up" plan (seo_skips, written by the app) and the engine's own cost calibration
const skipRows = rowsOf('Load Skips (Cadence)').filter(r => r.site_id && r.item_key != null && String(r.item_key) !== '' && r.decision);
// F-KW (R-K7): the content-cadence jobs of earlier cycles (seo_cycle_jobs, written by the dispatcher): when the previous cadence really ran
const cycleJobRows = rowsOf('Load Cycle Jobs (Cadence)').filter(r => r.site_id && String(r.job || '') === 'content_cadence');
const cal = CC.readCal(rowsOf('Load Cost (Cadence)').filter(r => r.key));
const CONTENT_REQ = { mode: 'keyword', include_content: true };   // what every pick is: a content run (Rate Limit prices it the same way)
const estAi = CC.pick('ai', CONTENT_REQ, cal), estDfs = CC.pick('dfs', CONTENT_REQ, cal);
const EST_PAGE_USD = +(estAi.usd + estDfs.usd).toFixed(4);
const est_basis = 'a content run: Claude ' + estAi.basis + '; DataForSEO ' + estDfs.basis;
const aiQuotaOf = (siteId) => { const m = monitors.find(x => x.site_id === siteId) || {}; const on = (v) => !(v === false || /^(false|0|no|off)$/i.test(String(v == null ? '' : v))); if (!on(m.ai_visibility) || !on(m.ai_growth)) return 0; return m.ai_pages_month === '' || m.ai_pages_month == null || !Number.isFinite(Number(m.ai_pages_month)) ? 2 : Math.min(8, Math.max(0, Math.round(Number(m.ai_pages_month)))); };
const cadOf = new Map(cad.map(c => [c.site_id, c]));
// ---- who is asking: the Cycle Dispatcher (trigger 'cycle', one site, scheduled semantics), an on-demand caller (one site), or the batch ----
const isCycle = lc(trigger.trigger) === 'cycle';
// F-KW (finding 9): ANY `preview: true` is a preview and writes nothing, with or without `trigger: 'cycle'` (it used to run for real without it)
const preview = trigger.preview === true || lc(trigger.preview) === 'true' || (isCycle && lc(trigger.job) === 'preview');
const want = normD(trigger.domain) || String(trigger.site_id || '').trim(); const scoped = !!want; const on_demand = scoped && !isCycle;
const dry_run = !!trigger.dry_run || preview;   // a preview writes nothing: every writer downstream drops a dry-run item as well
const force = on_demand && !preview && (trigger.force === true || lc(trigger.force) === 'true');
const cycle_key = isCycle ? String(trigger.cycle_key || '').trim() : '';
const cycle_date = (cycle_key.match(/(\d{4}-\d{2}-\d{2})$/) || [])[1] || '';
const scheduled_for = isCycle ? String(trigger.scheduled_for || '') : '';
// the cycle run's own request id (plan §14.2: cyc_<site>_<YYYYMMDD>_<job>, from the dispatcher): the id of this run's note / status / preview
// callback, so the app files it under the cycle. The pages it starts keep their own cad_ ids (each is a run of its own; R-K7 counts them by it).
// The fields read from the Manual Run input for a cycle: trigger, domain | site_id, cycle_key, scheduled_for, preview | job, request_id.
const cycle_request_id = isCycle ? String(trigger.request_id || '').trim().slice(0, 120) : '';
const now = new Date(); const nowIso = now.toISOString(); const week = cycle_date || nowIso.slice(0, 10);
const schedT = Date.parse(scheduled_for);
// F-KW (finding 3a): the clock the plan is judged at. A preview runs 48 h before the cycle and must show what the cycle will write THEN: every
// time window below (the month of the AI allowance, an AI page this week, recent keywords, the decay / refresh windows, the pile-up window,
// in-flight runs) is read at the cycle's due time. A real run reads the wall clock.
const at = preview && Number.isFinite(schedT) ? new Date(schedT) : now; const atIso = at.toISOString();
// R-K7: where this cycle's budget starts — the cycle run's own due time, or (outside a cycle) the last six days
const windowStart = isCycle && Number.isFinite(schedT) ? schedT : Number(now) - CONFIG.cycle_window_days * 864e5;
const trigger_kind = isCycle ? 'cycle' : on_demand ? 'on_demand' : 'schedule';
const byDomain = new Map(); for (const s of sites) { const d = normD(s.domain); if (d && !byDomain.has(d)) byDomain.set(d, { ...s, domain: d }); }
for (const s of byDomain.values()) { if (s.email && s.callback_url) continue; const l = ladders.find(l => normD(l.domain) === s.domain && (l.email || l.callback_url)); if (l) { s.email = s.email || l.email || ''; s.callback_url = s.callback_url || l.callback_url || ''; } }
let list = [...byDomain.values()];
if (scoped) list = list.filter(s => s.domain === want || s.site_id === want);
// a paused site: the batch leaves it out; a cycle run of it is refused with the reason (its preview still tells the app why); on demand it runs
const pausedSites = isCycle ? list.filter(s => String(s.status || 'active') === 'paused') : [];
if (!on_demand) list = list.filter(s => String(s.status || 'active') !== 'paused');
const byRung = (a, b) => (Number(a.rung) || 0) - (Number(b.rung) || 0) || (Number(a.page_no) || 0) - (Number(b.page_no) || 0);
const isTop = (l) => Number(l.rung) === 4;
const posInt = (v, d, max) => { const n = Number(v); return (v !== '' && v != null && Number.isFinite(n) && n >= 1) ? Math.min(max, Math.floor(n)) : d; };
const levelOf = (row) => { const n = Number((row || {}).autopilot_level); return LEVELS.includes(n) ? n : DEFAULT_LEVEL; };
const settingOf = new Map(settings.filter(r => String(r.ladder_id) !== '_site').map(r => [String(r.ladder_id), r]));
const STATUSES = ['active', 'queued', 'paused', 'won', 'stuck', 'archived'];
const out = [];
// the one shape a "Coming up" item and a suggestion take (CyclePreviewItem in cycles.ts)
const itemOf = (p, auto) => ({ item_key: cycleNorm(p.keyword), keyword: p.keyword, source: p.source, page_type: p.page_type || '', existing_page_url: p.existing_page_url || '',
  ladder_id: p.ladder_id || '', rung: Number(p.rung) || 0, why: p.why || '', auto: !!auto, est_usd: EST_PAGE_USD, ai_target: p.ai_target || null,
  ...(p.target_id ? { target_id: p.target_id } : {}), ...(p.approved ? { approved: true } : {}), ...(p.on_top ? { on_top: true } : {}), ...(p.chosen_by != null && p.source === 'ladder' ? { chosen_by: p.chosen_by } : {}) });
for (const s of pausedSites) {
  if (preview) out.push({ json: { preview: true, dry_run: true, site_id: s.site_id, domain: s.domain, email: s.email || '', callback_url: s.callback_url || '', country: s.country || '',
    request_id: cycle_request_id || 'prev_' + (cycle_date || week).replace(/-/g, '') + '_' + s.site_id.replace(/^site_/, ''), cycle_key, cycle_date, scheduled_for, trigger: trigger_kind,
    level: levelOf(settings.find(r => String(r.ladder_id) === '_site' && (r.site_id === s.site_id || normD(r.domain) === s.domain))), pages_per_week: 0, waiting_for_keyword: false,
    paused_reason: 'site_paused', reason: 'the website is paused, so its next cycle writes nothing', items: [], suggestions: [], est_ai_usd: 0, est_dfs_usd: 0, est_page_usd: EST_PAGE_USD, est_basis, week } });
  else out.push({ json: { nothing_to_do: true, site_id: s.site_id, domain: s.domain, reason: 'the website ' + s.domain + ' is paused: its cycle writes nothing (resume it through Site Admin)', paused_reason: 'site_paused', cycle_key, dry_run } });
}
for (const s of list) {
  const c = cadOf.get(s.site_id);
  // pages a week: the cadence row (0-3; `off` = 0); an on-demand caller may name its own number; a cycle run never overrides the client's
  let pages = (on_demand && trigger.pages != null && trigger.pages !== '') ? Number(trigger.pages) : (c ? (String(c.status || 'active') === 'off' ? 0 : Number(c.pages_per_week)) : (on_demand ? CONFIG.default_pages_per_week : 0));
  pages = Math.min(CONFIG.max_pages_per_week, Math.max(0, pages || 0));
  const aiQuota = aiQuotaOf(s.site_id);   // AI answer / refresh pages a month: on top of the pages a week at level 3, at most one a week
  // pages_per_week bounds everything automatic: a site set to 0 gets nothing written at any level. The batch leaves it out (as before, minus
  // the AI pages it used to get); a run for this one site still reports its status, because that is what the caller asked for.
  if (!pages && !scoped) continue;
  // website defaults ('_site' row)
  const siteRow = settings.find(r => String(r.ladder_id) === '_site' && (r.site_id === s.site_id || normD(r.domain) === s.domain)) || {};
  const level = levelOf(siteRow);
  // P1: is the website ready for a written page (author profile + business facts)? Decided once per site, applied to everything written below
  const readiness = READY.of({ profile: profileRows.find(r => r.site_id === s.site_id) || profileRows.find(r => normD(r.domain) === s.domain) || {}, facts: s.business_facts });
  // `opportunities` is read only to report what was stored: it decides nothing any more (a stored `auto` means "suggest", plan §5.1 R-K3)
  const cfg = { mode: lc(siteRow.mode) === 'manual' ? 'manual' : 'auto', opportunities: lc(siteRow.opportunities) === 'manual' ? 'manual' : 'auto', max_active: posInt(siteRow.max_active, CONFIG.max_active, 20), max_waiting: posInt(siteRow.max_waiting, CONFIG.max_waiting, 100) };
  const slog = logs.filter(l => normD(l.domain) === s.domain);
  const recent = new Set(slog.filter(l => l.status === 'published' || (at - new Date(l.started_at || 0)) < CONFIG.skip_recent_days * 864e5).map(l => norm(l.keyword)));
  // W0-D (page-quality 2026-10-29, REVIEW_CODE M3, owner D1): a keyword a page run HELD for the client's OK (verdict under 50, or a page the
  // website already has for the search) is not picked again for HELD_RECHECK_DAYS: the cadence takes its next candidate instead, and never
  // writes it on its own (only the client's "Write it anyway", a run with hold_ack, does). A held row writes nothing, so it spends no page.
  const HELD_RECHECK_DAYS = 90;   // mirrored in app/server/src/services/cadence.ts (CADENCE.heldRecheckDays)
  for (const l of slog) if (String(l.status || '') === 'held' && (at - new Date(l.started_at || 0)) < HELD_RECHECK_DAYS * 864e5) recent.add(norm(l.keyword));
  const publishedKw = new Set(slog.filter(l => l.published_url).map(l => norm(l.keyword)));
  const lrows = ladders.filter(l => normD(l.domain) === s.domain).sort(byRung);
  const ladderKw = new Set(lrows.map(l => norm(l.keyword)));
  // CR23 (section 202, D9 / D11, techand.ai 2026-11-19: a striking-distance refresh for "evergreen erp cloud dynamics 365" rewrote the ERP
  // ladder's main page /insights/is-microsoft-dynamics-365-an-erp-system): a page a ladder row holds, or that we published for a search,
  // belongs to that search (SP.ownerOf). A decay / striking / AI refresh for ANOTHER search never rewrites it: it waits as a suggestion for a
  // page of its own, with the reason. The same search: words first (the market's own country words ignored), then the results pages the Rank
  // Tracker stored in the last 30 days (3 of the top 7 shared, SP.serpIndex; never a paid call). Mirror: app/server/src/services/cadence.ts.
  const marketC = String(s.country || '');
  const serpsC = SP.serpIndex(allRanks.filter(r => (!r.domain || normD(r.domain) === s.domain) && !RS.poisonedRow(r)).map(r => ({ keyword: r.keyword, checked_at: r.checked_at, top: ((RS.unpack(r.snapshot_json, null) || {}).top) || [] })), { since: new Date(Number(at) - 30 * 864e5).toISOString() });
  const ownC = { ladders: lrows, logs: slog, market: marketC, serps: serpsC, domain: s.domain, settings };   // settings: an archived ladder owns no page
  const ownerHeld = [];
  // CR23 fix round (REVIEW_ENGINE H3 / M1): the ownership check knows the item's source (only an AI question may use the question rule), and a
  // held item is marked: it is a suggestion for a page of its own, never "covered" by the very page it was held off
  const ownerHold = (o, mr) => ownerHeld.push({ ...o, existing_page_url: '', owner_held: true, owner_url: o.existing_page_url, owner_search: mr.owner ? mr.owner.search : '', why: o.why + '; ' + mr.why });
  // CR26 (section 207, contract C1, client report 2026-11-26 I2): ONE settle rule. A page we published or improved (any keyword, by address; a
  // "-2" copy counts as its original; the client's own improvement; a new version written and waiting) is never refreshed on its own for 28
  // days and until Google crawled it after the change (at most 56): every refresh source (decay, striking, AI, AI ranking, a ladder page on an
  // existing page) asks SP.settle, and what it holds is listed in `settling` with the date and the facts. The local windows (60 days by
  // started_at for decay, 60 days for AI refreshes) are gone. APPROVALS FIRST keeps every hold for an approved item too (settleHold below).
  const settleC = new Map(); const settling = [];
  const idxSite = indexRowsC.filter(r => r.site_id === s.site_id || normD(r.domain) === s.domain);
  // CR26 final round (REVIEW_VERIFY N6): SP.consolidation (consC below, the page each search keeps) goes with every settle reading, as in the Rank
  // Tracker; every settle call runs after it is built (a reading asked before would have none: never the case, the refresh sources come later)
  let consSettle = null;
  const settleOf = (u) => { const k = String(u || '').toLowerCase(); if (!settleC.has(k)) settleC.set(k, SP.settle(u, { logs: slog, ladders: lrows, index_rows: idxSite, now: atIso, consolidation: consSettle })); return settleC.get(k); };
  // a new version waiting: SP.settle names the content-log row that holds the page (its keyword and day go in the reason). CR26 fix round (H1):
  // a draft that failed its quality check never holds a page, and a written one holds it at most SETTLE.max_days, so the rule decides, not a scan here
  const settleWhy = (u, st) => { const w = st.changed_by === 'refresh_written' ? st.waiting : null; if (!w) return st.why;
    return 'a new version of ' + u + ' for "' + w.keyword + '" ' + (w.status === 'written' ? 'was written on ' + w.started_at + ' and waits to be published' : 'is being written (started ' + w.started_at + ')')
      + ', so nothing else changes the page before that version is live' + (w.status === 'written' && st.until ? ' (at most until ' + st.until + ')' : ''); };
  /** true (and listed) when the item's page is settling. APPROVALS FIRST keeps every hold for an approval too (the owner's rule): an approved
   *  refresh of a settling page is reported (approved_not_written, no_longer_offered, with the date) and offered again once it has settled */
  // CR26 final round (REVIEW_VERIFY N4, O1 exception): a page Google cannot use as it is (SP.settle needs_fix: 4xx / 5xx, noindex, robots.txt, as
  // our read after the last change saw) is never refreshed (a paid rewrite of a broken page does not help): the item is held and listed in
  // `page_fixes` with the fix, and comes back once the page is fixed
  const page_fixes = [];
  const settleHold = (o) => { if (!o.existing_page_url) return false; const st = settleOf(o.existing_page_url);
    if (st.needs_fix) { const had = page_fixes.find(x => LRU.urlKey(x.url) === LRU.urlKey(o.existing_page_url)); if (!had) page_fixes.push({ keyword: o.keyword, source: o.source, url: o.existing_page_url, needs_fix: st.needs_fix, why: st.why }); else if (!had.keyword && o.keyword) Object.assign(had, { keyword: o.keyword, source: o.source }); return true; }
    if (!st.settling) return false;
    if (!settling.some(x => norm(x.keyword) === norm(o.keyword) && x.url === o.existing_page_url)) settling.push({ keyword: o.keyword, source: o.source, url: o.existing_page_url, until: st.until, since: st.since, changed_by: st.changed_by, why: settleWhy(o.existing_page_url, st) });
    return true; };
  // the ownership check first: an item held off another search's page becomes a page of its own (it rewrites nothing, so it does not wait)
  const pushOwned = (list, o) => { const mr = o.existing_page_url ? SP.mayRefresh(o.existing_page_url, o.keyword, { ...ownC, market: marketC, source: o.source }) : { ok: true }; if (!mr.ok) { ownerHold(o, mr); return; } if (!settleHold(o)) list.push(o); };
  for (const l of lrows) if (WAITING.LADDER_WRITTEN.has(l.status) || l.status === 'published') recent.add(norm(l.keyword));   // A-20: writing, written, not_ready
  // R16: every stored rung goes through the fit gate before it can be written. Context: the website's own domain, the competitors it
  // declared (seo_monitors / the site model) and, PROTECTED so that the ladder's own topic can never look like a brand, the ladder head
  // terms and the site's services. A rung whose page is already written or published is kept (fitStored) and only flagged.
  const monRow = monitors.find(m => m.site_id === s.site_id || normD(m.domain) === s.domain) || {};
  // AIR: on (and not killed) or not; the reserved slot only with ai_rank_reserve; the protect list only while on (entries past their date dropped)
  const airRank = AIRF.settingsOf(monRow); const airOn = AIRF.writesSinks(airRank, airKill); const airReserve = airOn && airRank.reserve;
  const airProtect = new Map();
  if (airOn) for (const r of airCacheRows.filter(r => String(r.key) === AIRF.protectKey(s.site_id))) { let v = null; try { v = JSON.parse(r.value || '{}'); } catch (e) { v = null; }
    for (const u of ((v && Array.isArray(v.urls)) ? v.urls : [])) { const k = String((u && u.url) || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
      const until = Date.parse(String((u && u.until) || '')); if (!k || (Number.isFinite(until) && until <= Number(at))) continue; airProtect.set(k, { url: String(u.url), until: String(u.until || ''), why: String(u.why || '').slice(0, 200) }); } }
  const fitModel = (() => { try { return SM.from(s, { monitors: monRow }); } catch (e) { return null; } })();
  const services = fitModel ? fitModel.services : [];   // the site model's services: what the Site Tracker read AND what the client declared (declared_services)
  // F-KW (finding 1): what the CLIENT said they sell, kept apart from what a crawl inferred: only these make a keyword "in topic" at levels 1-2
  const declared = fitModel && Array.isArray(fitModel.declared_services) ? fitModel.declared_services : [];
  const fitCtx = { own_domain: s.domain, brands: fitLearnedBrands(aiBrandRows.filter(r => String(r.key || '') === 'ai_brands:' + s.site_id)),
    competitors: fitModel ? fitModel.competitors : String(monRow.competitors || '').split(',').map(x => normD(x)).filter(Boolean),
    protect: [...new Set([...lrows.map(l => String(l.head_keyword || '')), ...services].filter(Boolean))] };
  // the results page the Rank Tracker stored for this very keyword (G6 `competitors_json` / `snapshot_json`, written two hours earlier on
  // the same Monday): the domains that really rank for it, in rank order — the evidence that makes "facts erp" a brand query
  // R87 / R90 (2026-10-16, re-rating 2026-10-15): ONE stored reading — the newest desktop reading of the keyword for this site within 60
  // days, whichever workflow bought it — read one entry per position (RS.serpHosts, the same rule as the Rank Tracker). The old reader merged
  // every reading the keyword ever had into one list of best positions: an October page and a September page judged as one.
  const serpFor = (kw) => { const h = RS.prevReading(allRanks, { keyword: kw, domain: s.domain, before: atIso, withSnapshot: true });
    return (h && (at - new Date(h.checked_at)) <= 60 * 864e5) ? RS.serpHosts(h, 10) : []; };
  // R90: every stored rung of a ladder is also judged against the domains of its LADDER's stored results pages (the head's above all):
  // "facts erp" has no reading of its own, but facts.ae stands on its head's page ("erp software uae", #6 on 2026-10-14)
  const ladderDoms = new Map();
  for (const l of lrows) { const d0 = ladderDoms.get(l.ladder_id) || new Set(); for (const h of serpFor(l.keyword)) d0.add(h); ladderDoms.set(l.ladder_id, d0); }
  const fitOf = new Map(); const set_aside = [];
  for (const l of lrows) {
    const serp = serpFor(l.keyword);
    const g = fitStored(l, { ...fitCtx, serp, serp_domains: [...new Set([...serp, ...(ladderDoms.get(l.ladder_id) || [])])].filter(h => normD(h) !== s.domain) }); fitOf.set(l, g);
    if (!g.flagged) continue;
    set_aside.push({ ladder_id: l.ladder_id, keyword: l.keyword, rung: Number(l.rung) || 0, page_no: Number(l.page_no) || 0, head: l.head_keyword || '',
      reason: g.reason, detail: g.detail, note: g.note, written: !!g.live, dropped: !g.ok,
      target_url: String(l.target_url || ''), page_exists: l.page_exists === true || l.page_exists === 'true' });   // review R5 (M1): Ladder Marks writes the row's own address back unchanged
  }
  const fitOk = (l) => (fitOf.get(l) || { ok: true }).ok;
  // ---- F-KW (finding 9): who chose each ladder. The seo_ladder_settings row says it (the app and the ladder run write it); when it is empty
  // (a settings save that failed, or a row the ladder run back-filled), the ladder's OWN rows say it: the ladder run writes `chosen_by` on
  // every seo_ladders row before the settings row, so an announced keyword can no longer read as the client's when the second write fails.
  // Empty on both = a ladder started before the column existed (all of them were started by the client or its API), read as client_typed. ----
  const chooserOf = (id) => { const st0 = settingOf.get(String(id)); const sv = lc(st0 && st0.chosen_by); if (sv) return sv;
    return lrows.filter(l => String(l.ladder_id) === String(id)).map(l => lc(l.chosen_by)).find(Boolean) || ''; };
  const statusOfL = (id) => { const st0 = settingOf.get(String(id)); return st0 && STATUSES.includes(lc(st0.status)) ? lc(st0.status) : 'active'; };
  const ladderIds = [...new Set(lrows.map(l => String(l.ladder_id)))];
  const clientIds = new Set(ladderIds.filter(id => CLIENT_CHOSEN.has(chooserOf(id)) && statusOfL(id) !== 'archived'));
  const okIds = new Set(ladderIds.filter(id => { const c = chooserOf(id); return CLIENT_CHOSEN.has(c) || (c === 'system_announced' && level === 3); }));
  // the ladders whose subject may make a page "in topic": chosen, and not paused or archived (a paused ladder is the client saying "not now";
  // R-K2 still counts it as a choice, so the site does not fall back to "waiting for your first keyword")
  const liveTopic = (id) => !['paused', 'archived'].includes(statusOfL(id));
  const ladderTopics = (ids) => lrows.filter(l => ids.has(String(l.ladder_id)) && liveTopic(String(l.ladder_id))).flatMap(l => [String(l.head_keyword || ''), ...(isTop(l) || fitOk(l) ? [String(l.keyword || '')] : [])]);
  const cleanT = (a) => [...new Set(a.map(x => String(x || '').trim()).filter(Boolean))];
  // finding 1: levels 1-2 judge "in topic" against what the client chose; level 3 (full autopilot) also against what the site sells
  const chosenTopics = cleanT([...ladderTopics(clientIds), ...declared]);
  const fullTopics = cleanT([...chosenTopics, ...ladderTopics(okIds), ...services]);
  const evidenceTopics = level === 3 ? fullTopics : chosenTopics;
  // ---- R-K4: the gate every candidate that is NOT a ladder page passes, at every level. Topics = what the client's ladders are about (heads
  // and the rungs the gate kept) and what the site sells (the model's services, declared ones included), so "off topic" / "too broad" are
  // judged against the client's own subject. The serp is the keyword's own stored results page when the Rank Tracker read one. ----
  const topics = [...new Set([...lrows.map(l => String(l.head_keyword || '')), ...lrows.filter(fitOk).map(l => String(l.keyword || '')), ...services].map(x => String(x || '').trim()).filter(Boolean))];
  const gateCtx = { ...fitCtx, topics: topics.length ? topics : null, topic_label: 'what this website sells and the keywords you chose' };
  const refused = [];
  const gateOf = (o) => { const serp = serpFor(o.keyword);
    return fitGate(o.keyword, { ...gateCtx, serp, serp_domains: serp.filter(h => normD(h) !== s.domain) }); };
  const refuse = (o, g) => { const note = '"' + o.keyword + '" (' + o.source + ') is not a search this website should target: ' + g.detail + ' (' + g.reason + '), so it is not written and not suggested';
    const x = { ladder_id: '', keyword: o.keyword, source: o.source, reason: g.reason, detail: g.detail, note, written: false, dropped: true, ...(o.target_id ? { target_id: o.target_id } : {}) };
    set_aside.push(x); refused.push({ keyword: o.keyword, source: o.source, reason: g.reason, detail: g.detail, note, ...(o.target_id ? { target_id: o.target_id } : {}) }); };
  // "in topic": POSITIVE evidence that the keyword is about the client's own subject. F-KW (findings 1 and 2): levels 1-2 read only what the
  // client chose (their ladders and their declared services, never the crawl's services); level 3 also the crawl's services. With too few
  // topic words on file the gate above judges nothing (its "no evidence, no refusal" rule); here no evidence means no automatic page: it stays
  // a suggestion, at every level.
  // F-REH (2026-10-20): deliberately WITHOUT `services`. fitEvidence's declared-category rule ("crm" in a keyword, "CRM implementation" declared)
  // is evidence enough to rank a research suggestion or to answer the Keyword Check, where a person decides; it is not enough to WRITE a page
  // on our own ("hubspot crm free" for a CRM implementation partner, fixture level3_sparse_topics_new_topics_suggested). Automatic writing keeps
  // the topic-share evidence, exactly as the app's mirror (server/src/services/cadence.ts inTopic) judges it.
  const evidenceOf = (kw) => fitEvidence(kw, evidenceTopics, { topic_label: level === 3 ? 'what this website sells and the keywords you chose' : 'the keywords and services you chose' });
  const inTopic = (kw) => evidenceOf(kw).verdict === 'in';
  // finding 4: the website's root and its main menu pages are never rewritten on their own, at any level (a suggestion at most)
  const navKeys = new Set(((fitModel && fitModel.nav_pages) || []).map(p => String(p.url || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '')).filter(Boolean));
  const mainPage = (u) => { const k = String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, ''); if (!k) return false;
    return !/\//.test(k) || navKeys.has(k); };
  const MAIN_WHY = '; it is your homepage or a main menu page, so it is only suggested and never rewritten on its own';
  // ---- RANK PROTECTION (C8, see the top): this website's switch, its earned searches by page address, the ladders whose main keyword fell ----
  const rpMode = RST.mode(rpSwitchRows, s.site_id);
  const rpOn = rpMode === 'on';
  const rpMine = rpMode === 'off' ? [] : rpEarned.filter(r => String(r.site_id || '') === s.site_id || normD(r.domain) === s.domain);
  const rpByUrl = new Map();
  for (const r of rpMine) for (const u of [r.target_url, r.holder_url, r.site_url]) { const k = RST.urlKey(u); if (k && !rpByUrl.has(k)) rpByUrl.set(k, r); }
  const rpDecided = (r) => rpDecisions.some(d => String(d.state_key) === String(r.key) && String(d.episode || '') === String(r.episode || '') && !RP_UNDECIDED.has(lc(d.choice)));
  const rpHead = (r) => Number(r.rung) === 4 || lrows.some(l => String(l.ladder_id) === String(r.ladder_id) && isTop(l) && norm(l.keyword) === norm(r.keyword));
  const rpFell = new Map();
  for (const r of rpMine) { const lid = String(r.ladder_id || ''); if (lid && !rpFell.has(lid) && RST.fell(r.state) && rpHead(r) && !rpDecided(r)) rpFell.set(lid, r); }
  // -> { code: rank_fell | rank_page | rank_search | rank_unread, search, state, url } or null
  const rpRule = (p) => { if (rpMode === 'off' || !p || p.approved) return null;
    const lid = String(p.ladder_id || '');
    if (lid && rpFell.has(lid)) { const r = rpFell.get(lid); return { code: 'rank_fell', search: String(r.keyword || ''), state: String(r.state || ''), url: '' }; }
    for (const u of [p.existing_page_url, p.source === 'ladder' ? p.target_url : '']) { const k = RST.urlKey(u); const r = k ? rpByUrl.get(k) : null;
      if (r) return { code: 'rank_page', search: String(r.keyword || ''), state: String(r.state || ''), url: String(u) }; }
    const r = rpMine.find(x => LRU.sameSearch(p.keyword, x.keyword, marketC));
    if (r) return { code: 'rank_search', search: String(r.keyword || ''), state: String(r.state || ''), url: String(p.existing_page_url || '') };
    if (rpStateUnread && String(p.existing_page_url || '').trim()) return { code: 'rank_unread', search: '', state: '', url: String(p.existing_page_url) };
    return null; };
  const rankWhy = (h) => h.code === 'rank_fell' ? '; the main keyword "' + h.search + '" of this ladder dropped in Google, so the ladder\'s pages wait until you choose what to do about it on the ladder\'s page'
    : h.code === 'rank_page' ? '; ' + h.url + ' ranks in Google for "' + h.search + '", so it is not rewritten on its own: it is only suggested'
    : h.code === 'rank_search' ? '; your website already ranks in Google for "' + h.search + '", so a page for it is not written on its own: it is only suggested'
    : '; we could not read which of your pages rank in Google this week, so ' + h.url + ' is not rewritten on its own: it is only suggested';
  const rank_held = [], rp_would = [];
  // on: the holder for pageHeld (listed in rank_protect.held); shadow: the mark on the item, nothing held
  const rankHeld = (p) => { const h = rpRule(p); if (!h) return null;
    if (!rpOn) { if (!p.rp_would_block) { p.rp_would_block = h.code; rp_would.push({ keyword: p.keyword, source: p.source, reason: h.code, search: h.search, url: h.url }); } return null; }
    if (!rank_held.some(x => norm(x.keyword) === norm(p.keyword) && x.source === p.source)) rank_held.push({ keyword: p.keyword, source: p.source, reason: h.code, search: h.search, state: h.state, url: h.url });
    return { kind: 'rank', ...h }; };
  // ---- skips and approvals (seo_skips): the client's word on the "Coming up" plan ----
  const mySkips = skipRows.filter(r => r.site_id === s.site_id);
  const skipAlways = new Set(mySkips.filter(r => lc(r.decision) === 'skip' && lc(r.scope) === 'always').map(r => cycleNorm(r.item_key)));
  const skipCycle = new Set(cycle_key ? mySkips.filter(r => lc(r.decision) === 'skip' && lc(r.scope) !== 'always' && String(r.cycle_key || '') === cycle_key).map(r => cycleNorm(r.item_key)) : []);
  const approveRows = cycle_key ? mySkips.filter(r => lc(r.decision) === 'approve' && String(r.cycle_key || '') === cycle_key) : [];
  const approvedKeys = new Set(approveRows.map(r => cycleNorm(r.item_key)));
  // F-KW (finding 9): an approval is for ONE item. When the app recorded the item's source (and ladder), only that item matches; an older
  // keyword-only row matches only when one item alone has that keyword (approvalFor below), never two different pages that share it.
  const rowFits = (r, o) => cycleNorm(r.item_key) === cycleNorm(o.keyword) && (!String(r.source || '').trim() || lc(r.source) === lc(o.source))
    && (!String(r.ladder_id || '').trim() || String(r.ladder_id) === String(o.ladder_id || ''));
  const skipped = [];
  const isSkipped = (kw) => skipAlways.has(cycleNorm(kw)) || skipCycle.has(cycleNorm(kw));
  const noteSkip = (o) => { const k = cycleNorm(o.keyword); if (skipped.some(x => x.item_key === k)) return; skipped.push({ item_key: k, keyword: o.keyword, source: o.source, scope: skipAlways.has(k) ? 'always' : 'cycle' }); };
  const open = (l) => String(l.status || 'planned') === 'planned' && !recent.has(norm(l.keyword)) && fitOk(l);
  // one entry per ladder: settings, main-keyword ranks, gate, won, eligible pages in writing order
  const groups = new Map(); for (const l of lrows) { if (!groups.has(l.ladder_id)) groups.set(l.ladder_id, []); groups.get(l.ladder_id).push(l); }
  const info = [...groups.entries()].map(([id, rows]) => {
    const st = settingOf.get(String(id)) || null;
    const top = rows.find(isTop) || null;
    const head = (top && top.keyword) || rows[0].head_keyword || '';
    const mode = st && ['auto', 'manual'].includes(lc(st.mode)) ? lc(st.mode) : cfg.mode;
    const status = st && STATUSES.includes(lc(st.status)) ? lc(st.status) : 'active';
    const plan_type = st && ['direct', 'short', 'full'].includes(lc(st.plan_type)) ? lc(st.plan_type) : '';
    const priority = st && Number(st.priority) >= 1 ? Number(st.priority) : Infinity;
    const start = rows.map(r => String(r.start_date || '')).filter(Boolean).sort()[0] || String((st && st.created_at) || '');
    const chosen_by = chooserOf(id);   // R-K1 / F-KW: the settings row, else the ladder's own rows; '' = a ladder from before the column
    const chosen_ok = okIds.has(String(id));
    const hist = headRanks.filter(h => String(h.ladder_id) === String(id) && norm(h.keyword) === norm(head) && String(h.position) !== '' && h.position != null && Number.isFinite(Number(h.position)) && Number(h.position) >= 0)
      .sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)));   // failed checks (-1) are "check again", not a position
    const head_position = hist.length ? Number(hist[0].position) : null;
    const head_url = hist.length ? String(hist[0].url || '') : '';   // LADDER PACKAGE (re-review Low): where the head ranks
    const lastN = hist.slice(0, CONFIG.won_checks);
    const won = lastN.length >= CONFIG.won_checks && lastN.every(h => Number(h.position) >= 1 && Number(h.position) <= CONFIG.won_position);
    // review M4 (LADDER PACKAGE): a stopped / failed / set-aside rung is no support the client can publish, and a rung merged into another
    // page is live as that page
    const support = rows.filter(r => !isTop(r) && !['stopped', 'failed', 'set_aside'].includes(String(r.status || '')));
    const published = support.filter(r => r.status === 'published' || r.status === 'merged' || publishedKw.has(norm(r.keyword))).length;
    const gate_open = plan_type === 'direct' || !support.length || published * 2 >= support.length || (head_position != null && head_position >= 1 && head_position <= CONFIG.gate_head_position);
    const ordered = plan_type === 'direct' ? [...rows.filter(isTop), ...rows.filter(r => !isTop(r))] : rows;
    const remaining = ordered.filter(open);
    const eligible = remaining.filter(r => !isTop(r) || gate_open);
    // F-KW (finding 3b, plan §5.6): a ladder planned more than 60 days ago that has never had a page written is not written on that old plan:
    // it waits until the app's fresh Keyword Check passed (`rechecked_at` on its settings row, no older than the plan it checks and itself
    // within 60 days). A check that fell pauses the ladder (the app writes `status: paused`), so it is never written at all.
    const planned_at = Date.parse(start);
    const everWritten = rows.some(r => WAITING.LADDER_WRITTEN.has(String(r.status || '')) || (String(r.status || '') === 'published' && !(r.page_exists === true || r.page_exists === 'true')))
      || slog.some(l => String(l.ladder_id || '') === String(id) || rows.some(r => norm(r.keyword) === norm(l.keyword)));
    const recheckedT = Date.parse(String((st && st.rechecked_at) || ''));
    const recheck_due = Number.isFinite(planned_at) && (at - planned_at) > CONFIG.recheck_days * 864e5 && !everWritten
      && !(Number.isFinite(recheckedT) && recheckedT >= planned_at && (at - recheckedT) <= CONFIG.recheck_days * 864e5);
    const main_waiting = !gate_open && remaining.some(isTop) && !eligible.length;   // blocked on publishing: the gated main page is all that is left
    // R87 (2026-10-16): a ladder whose MAIN keyword is set aside — its row says `set_aside` (the Rank Tracker and *Ladder Marks* write it
    // back with the reason), or the gate refuses it now on its stored results page — is paused. Its rungs exist to climb towards that
    // keyword, so none of them is written or queued (exec 638 queued four rungs of a ladder whose head the Rank Tracker had just set aside).
    const hf = top ? fitOf.get(top) : null;
    const head_aside = top && (String(top.status || '') === 'set_aside' || (hf && hf.flagged && !hf.ok))
      ? { keyword: top.keyword, reason: String(top.status || '') === 'set_aside' ? String(top.status_note || 'its main keyword was set aside') : (hf.detail + ' (' + hf.reason + ')') } : null;
    if (head_aside) return { id, rows, top, head, mode, status, plan_type, priority, start, chosen_by, chosen_ok, head_position, head_url, won, won_checks: lastN.length, support: support.length, published, gate_open, main_waiting: false, remaining: [], eligible: [], head_aside, recheck_due: false };
    return { id, rows, top, head, mode, status, plan_type, priority, start, chosen_by, chosen_ok, head_position, head_url, won, won_checks: lastN.length, support: support.length, published, gate_open, main_waiting, remaining, eligible, recheck_due };
  }).sort((a, b) => a.priority - b.priority || String(a.start).localeCompare(String(b.start)) || String(a.id).localeCompare(String(b.id)));
  // R-K2: the ladders the client chose (any status except archived: a won ladder still tells us their topics)
  // CR23-L (client report 2026-11-23, techand.ai): a ladder with nothing planned and nothing on its way, whose other pages were left out (stopped by
  // our check, set aside, failed), gave no candidate and no word: the client read "Every page is written". It is reported (LRU.ladderState) with
  // what was left out, so the app says "No pages left" and offers its ways forward. Mirror: app/server/src/services/cadence.ts (exhausted).
  const ladders_exhausted = info.filter(x => ['active', 'queued', 'stuck'].includes(x.status) && !x.won && !x.head_aside).map(x => ({ x, st: LRU.ladderState(x.rows, { won: x.won }) }))
    .filter(o => o.st.exhausted).map(({ x, st }) => ({ ladder_id: x.id, head: x.head, live: st.live.length, total: st.total,
      left_out: ['stopped', 'set_aside', 'failed'].flatMap(k => st.closed[k].map(c => ({ keyword: c.keyword, rung: c.rung, kind: k, reason: c.reason }))) }));
  const exhaustedText = ladders_exhausted.length ? 'the keyword ladder "' + ladders_exhausted[0].head + '" has no pages left to write (' + ladders_exhausted[0].left_out.length + ' planned page' + (ladders_exhausted[0].left_out.length === 1 ? ' was' : 's were') + ' left out): choose a way forward on its page in the app'
    + (ladders_exhausted.length > 1 ? ', and ' + (ladders_exhausted.length - 1) + ' more ladder' + (ladders_exhausted.length === 2 ? '' : 's') + ' too' : '') : '';
  const clientLadders = info.filter(x => clientIds.has(String(x.id)));
  const waiting_for_keyword = level < 3 && !clientLadders.length;
  const writable = info.filter(x => ['active', 'queued'].includes(x.status) && !x.won);
  const autoL = writable.filter(x => x.mode === 'auto' && x.remaining.length && x.chosen_ok);
  const active = autoL.slice(0, cfg.max_active), queued = autoL.slice(cfg.max_active);
  const manualL = writable.filter(x => x.mode === 'manual');
  // R-K1: an Auto ladder whose keyword the client did not choose (system_announced below level 3, or an unknown chooser) is never written on
  // its own: its next page waits for the client's OK like a Manual ladder's, and the list says why
  const unchosenL = writable.filter(x => x.mode === 'auto' && !x.chosen_ok);
  // ---- LADDER PACKAGE (2026-11-09, rule 1 at write time, v5/code/_ladder_rules.js): one search, one address ----
  // Production 2026-10-29 (techand.ai, ladder "dynamics 365 erp system"): the rung "microsoft dynamics erp" and the main page were both written
  // as refreshes of /insights/is-microsoft-dynamics-365-an-erp-system, the live page of the rung "is microsoft dynamics 365 an erp system",
  // because their rows had come to carry that address. A ladder page is never written onto an address another search of this website already
  // holds (a published or existing ladder page, a published content-log page): it is written as its own new page instead. The main page is
  // never written onto a blog address (it gets its own page), and a "-2" / "-copy" copy of a live page improves the original instead.
  // review M2: an address is held by a ladder page that is published / exists there (never a row merged into it as a section), or by the
  // content-log page FIRST published there (a one-off refresh of a page does not make the page that keyword's)
  const ownersC = [...lrows.filter(r => r.target_url && String(r.status || '') !== 'merged' && (String(r.status || '') === 'published' || r.page_exists === true || r.page_exists === 'true'))
      .map(r => ({ url: r.target_url, keyword: r.keyword, supporting: r.supporting, ladder_id: r.ladder_id })),
    ...slog.filter(l => String(l.published_url || '').trim() && !String(l.existing_page_url || '').trim()).map(l => ({ url: l.published_url, keyword: l.keyword }))];
  // re-review N3: the page titles travel with the addresses, so the copy rule reads the pages exactly as Ladder Plan does
  const sitePagesC = SP.sitePages(pageRows.filter(r => r.site_id === s.site_id), slog, lrows, { domain: s.domain });   // CR23: the inventory + our published pages
  // CR23 fix round (ADDENDUM 3): the one consolidation of the site's pages (which page each search keeps), as the page run decides it
  const consC = SP.consolidation({ pages: pageRows.filter(r => r.site_id === s.site_id), logs: slog, ladders: lrows, settings, market: marketC, serps: serpsC, domain: s.domain });
  consSettle = consC;   // N6
  const knownC = (() => { const m = new Map(); for (const r of sitePagesC) if (r.url && !m.has(LRU.urlKey(r.url))) m.set(LRU.urlKey(r.url), { url: String(r.url), title: String(r.title || r.h1 || '') });
    for (const o of ownersC) if (o.url && !m.has(LRU.urlKey(o.url))) m.set(LRU.urlKey(o.url), { url: String(o.url), title: '' }); return [...m.values()]; })();
  const pagesQ = pageRows.filter(r => r.site_id === s.site_id).map(r => ({ url: r.url, queries: (() => { try { const q = JSON.parse(r.queries_json || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; } })() }));
  // client report 2026-11-17 (F4, section 197): a page that gets its own address gets it in the site's folder for its kind (LRU.folderFor: where the
  // client published our pages, else its live inventory; the root when nothing says so). A rung planned before that rule at the root of a
  // site that keeps that kind of page in a folder (devaicon.com: /ai-app-development, its service pages live under /services/) is written at
  // the folder address; the Rank Tracker and publish detection follow the row as before. Mirror: app/server/src/services/cadence.ts.
  // review R5 (M1): the evidence and the folder move are the kit's (LRU.folderEvidence / LRU.folderAddress), one rule with the app's mirror and its Write now
  const folderEvC = LRU.folderEvidence(slog, lrows, pageRows.filter(r => r.site_id === s.site_id));
  const folderMemoC = new Map();
  const folderC = (type) => { const k = LRU.classOf(type); if (!folderMemoC.has(k)) folderMemoC.set(k, LRU.folderFor(type, folderEvC)); return folderMemoC.get(k); };
  const addressOf = (l, x) => { const was = String(l.target_url || ''); const exists = l.page_exists === true || l.page_exists === 'true';
    const home = (was.match(/^https?:\/\/[^\/?#]+/i) || [''])[0] || ''; const slash = /\/$/.test(was);
    const fo = folderC(LRU.rowType(l));
    const own = (u) => LRU.plannedUrl(home, l.keyword, slash, fo.folder) || u;
    const moved = LRU.folderAddress(l, fo);
    if (moved) return { existing: '', target: moved, note: 'a new page at ' + LRU.pathOf(moved) + ', not ' + LRU.pathOf(was) + ': ' + fo.why };
    if (isTop(l)) { const orig = exists ? LRU.copyOf(was, knownC) : '';
      if (orig) return { existing: orig, target: orig, note: LRU.pathOf(was) + ' is a copy of ' + LRU.pathOf(orig) + ': the main page improves the original' };
      // review H5: a blog address that ranks for the main keyword (the Rank Tracker's last readable position, or Search Console) keeps it
      const ranks = LRU.ranksFor(was, l.keyword, { rank: x && x.head_position != null ? { position: x.head_position, url: String(x.head_url || '') } : null, pages: pagesQ });   // re-review Low: the head's own address, as Ladder Plan
      if (LRU.isBlog(was) && !ranks && ['solution', 'compare', 'hire'].includes(LRU.stageOf(l.keyword, '', String(l.stage || '')))) { const nu = own(was); if (LRU.urlKey(nu) !== LRU.urlKey(was)) return { existing: '', target: nu, note: 'the main page gets its own page (' + LRU.pathOf(nu) + '), not the blog address ' + LRU.pathOf(was) }; } }
    if (exists && was) { const o = LRU.ownerOf(was, l.keyword, ownersC, String(l.supporting || '').split(',').map(x => x.trim()).filter(Boolean), marketC);
      if (o) { const nu = own(was); if (LRU.urlKey(nu) !== LRU.urlKey(was)) return { existing: '', target: nu, note: LRU.pathOf(was) + ' is already the page for "' + o.keyword + '": "' + l.keyword + '" gets its own page at ' + LRU.pathOf(nu) }; } }
    // CR23 (section 202, ADOPT): a rung whose own address is not a page yet, while our own live page of the same search is (an AI guide, a page
    // the client published elsewhere), improves that page instead of writing a second one (SP.pageAction rule 3)
    // CR23 fix round (ADDENDUM 3, REVIEW_ENGINE H2): the page adopted is the one the consolidation keeps for the search, and it must belong to it
    if (!exists && !['published', 'merged'].includes(String(l.status || ''))) { const ad0 = SP.sameSearchOwn(l.keyword, { ...ownC, market: marketC, pages: sitePagesC, skip: [was] })[0];
      const adU = ad0 ? consC.final(ad0.url) : ''; const ad = ad0 && SP.mayRefresh(adU, l.keyword, { ...ownC, market: marketC, source: 'ladder' }).ok ? { ...ad0, url: adU } : null;
      if (ad) return { existing: ad.url, target: ad.url, note: 'your page ' + LRU.pathOf(ad.url) + ' (written for "' + ad.keyword + '") already answers this search, so it is improved rather than a second page written' }; }
    return { existing: exists ? was : '', target: was, note: '' }; };
  const ladderCand = (x, l) => {
    const rows = x.rows, top = x.top; const links = [];
    const addr = addressOf(l, x);
    // review R5 (M1): every link goes to the address that page is (or will be) written at (addressOf), never the root address a rung was
    // planned at before the folder rule, so a hub written in /services/ never links to /x while /x is itself written at /services/x
    const addrOfR = (r) => (r === l ? addr.target : ['published', 'merged'].includes(String(r.status || '')) ? '' : addressOf(r, x).target) || r.target_url;   // a live page links where it is
    if (isTop(l)) { for (const r of rows.filter(r => !isTop(r) && r.target_url).slice(0, 12)) links.push({ url: addrOfR(r), role: 'down', keyword: r.keyword }); }   // the top page is the hub: it lists the whole cluster (12, was 6; v4.4)
    else { if (top && top.target_url && top.keyword !== l.keyword) links.push({ url: addrOfR(top), role: 'top', keyword: top.keyword }); const sib = rows.find(r => Number(r.rung) === Number(l.rung) && r.keyword !== l.keyword && r.target_url); if (sib) links.push({ url: addrOfR(sib), role: 'sibling', keyword: sib.keyword }); }
    // R15 (2026-10-13): `target_url` is the URL this ladder planned for the page — the run keeps it as the page's slug, so the ladder's
    // link map, the other rung pages' links and the rank tracking never point at a URL that will not exist
    return { keyword: l.keyword, page_type: l.page_type || 'Service Page', existing_page_url: addr.existing, target_url: addr.target, ...(addr.note ? { address_note: addr.note } : {}), source: 'ladder', ladder_id: l.ladder_id, rung: Number(l.rung) || 0, page_no: Number(l.page_no) || 0, head: l.head_keyword || '', links, chosen_by: x.chosen_by, why: 'keyword ladder, rung ' + (isTop(l) ? 'top' : l.rung) + ' towards "' + (l.head_keyword || '') + '"' };
  };
  const cands = [];
  // F-KW (finding 3b): an active ladder waiting for its fresh check keeps its place (the next ladder does not jump the queue) and writes nothing
  const recheckL = active.filter(x => x.recheck_due);
  for (const x of active) { if (x.recheck_due) continue; for (const l of x.eligible) { if (isSkipped(l.keyword)) { noteSkip({ keyword: l.keyword, source: 'ladder' }); continue; } cands.push(ladderCand(x, l)); } }
  const opps = [];
  // ---- B4-3 (2026-10-15, benchmark area 4): A PAGE THAT IS LOSING TRAFFIC IS WORK, NOT A LINE IN AN E-MAIL ----
  // Until today the decay verdict lived for the length of one Site Tracker run and died in a weekly e-mail as a priority-3
  // "Refresh this page"; nothing in the system ever wrote that refresh. The leaders all close this loop — Clearscope generates a
  // Draft straight from its Content Decay view (https://www.clearscope.io/support/content-decay), Siteimprove.ai Content Strategy
  // sells "a prioritized plan of what to create, refresh, or optimize" (https://www.siteimprove.com/marketmuse/).
  // The Site Tracker now stores its judgement on the seo_pages row (B4-1 / B4-2), so the cadence reads it and queues the refresh
  // AHEAD of striking distance and rising trends: recovering clicks a page already earned beats guessing at new ones, and a
  // decaying page is measured fact where a rising trend is a forecast. Ladder rungs still come first — they are the plan the
  // owner chose. Only `decaying` qualifies: `seasonal`, `watch` and `too_small` are never written, so nothing is rewritten
  // because of a quiet month. A page published or improved recently is left to settle before being touched again (CR26: SP.settle).
  // Keyword-first (2026-10-19): written on its own from level 2 when in topic, else a suggestion.
  const decayRows = pageRows.filter(r => r.site_id === s.site_id && String(r.decay_state || '') === 'decaying' && r.url);
  const ukeyD = (u) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const topQueryRow = (r) => { let best = null; try { const qs = JSON.parse(r.queries_json || '[]');
      for (const q of (Array.isArray(qs) ? qs : [])) { const k = String(q.query || '').trim(); if (!k) continue;
        if (!best || (Number(q.impressions) || 0) > (Number(best.impressions) || 0)) best = q; } } catch (e) {}
    return best; };
  const decayCands = decayRows.map(r => ({ row: r, q: topQueryRow(r), lost: Number(r.decay_lost) || 0 }))
    // a refresh needs a search to be refreshed FOR; a page Search Console names no query for is reported, never written blind
    .filter(x => x.q && !recent.has(norm(x.q.query)) && !ladderKw.has(norm(x.q.query)) && !settleHold({ keyword: x.q.query, source: 'decay', existing_page_url: x.row.url }))   // CR26: SP.settle, not a 60-day window
    .sort((a, b) => b.lost - a.lost).slice(0, CONFIG.decay_per_week);
  const decay_skipped = decayRows.length - decayCands.length;
  for (const x of decayCands) pushOwned(opps, { keyword: x.q.query, page_type: 'Guide', existing_page_url: x.row.url, source: 'decay', decay_lost: x.lost,
    why: 'this page is losing traffic: ' + x.lost + ' clicks lost in 28 days (from ' + (Number(x.row.prev_clicks) || 0) + ' to ' + (Number(x.row.clicks) || 0) + ')'
      + (String(x.row.decay_kind || '') === 'clickthrough' ? ', and it is still shown as often, so the title and description come first' : '')
      + '. It is refreshed, not written again. ' + String(x.row.decay_basis || '').replace(/\s*(->|\u2192)\s*/g, ' to ') });
  const sq = qh.filter(q => normD(q.domain) === s.domain && q.query); const latest = sq.reduce((m, q) => String(q.period_end) > m ? String(q.period_end) : m, '');
  // F-KW (finding 5): a brand query names the site's DISTINCTIVE label (fitOwnLabels): on an exact-match domain ("erp-software.ae") the client's
  // own subject ("erp software uae") is not a brand query
  const protectT = [...new Set((fitCtx.protect || []).flatMap(x => fitTokens(x)))];
  const brandQuery = (q) => { const t = fitTokens(q); const sq0 = t.join(''); return fitOwnLabels(s.domain, t, protectT).some(l => t.includes(l) || sq0.includes(l)); };
  const strikes = sq.filter(q => String(q.period_end) === latest && Number(q.position) >= CONFIG.striking_min_position && Number(q.position) <= CONFIG.striking_max_position && Number(q.impressions) >= CONFIG.striking_min_impressions && !brandQuery(q.query) && !recent.has(norm(q.query)) && !ladderKw.has(norm(q.query))).sort((a, b) => Number(b.impressions) - Number(a.impressions));
  // B4-3: a page already queued as a refresh is not queued a second time for one of its other queries — one page, one piece of work
  const decayUrls = new Set(decayCands.map(x => ukeyD(x.row.url)));
  for (const q of strikes) { if (q.page && decayUrls.has(ukeyD(q.page))) continue;
    // CR23 (D9): the striking refresh of 2026-11-19 (this line was Cadence_Plan.js:487) never rewrites another search's page
    pushOwned(opps, { keyword: q.query, page_type: (q.page && !/\/(blog|news|insights|articles)\//i.test(q.page)) ? 'Service Page' : 'Guide', existing_page_url: q.page || '', source: 'striking', why: 'ranks #' + Math.round(Number(q.position)) + ' with ' + q.impressions + ' impressions in 28 days (Search Console): one push from the top 3' }); }
  const st = trends.filter(t => normD(t.domain) === s.domain && t.direction === 'rising' && t.rising); const latestT = st.reduce((m, t) => String(t.checked_at) > m ? String(t.checked_at) : m, '');
  for (const t of st.filter(t => String(t.checked_at) === latestT)) for (const rq of String(t.rising).split(',').map(x => x.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()).filter(Boolean)) {
    if (recent.has(norm(rq)) || ladderKw.has(norm(rq)) || cands.some(x => norm(x.keyword) === norm(rq)) || opps.some(x => norm(x.keyword) === norm(rq))) continue;
    opps.push({ keyword: rq, page_type: 'Guide', existing_page_url: '', source: 'trend', why: 'rising related search for "' + t.keyword + '" (Google Trends, ' + (t.change_pct > 0 ? '+' : '') + t.change_pct + '% vs the 12-month average)' }); }
  // R-K3: which of these runs on its own at this level. Level 2 needs an existing page AND positive topic evidence; level 3 takes every source
  // the gate let through; level 1 none.
  // F-KW (findings 1, 2, 4): every automatic item needs positive topic evidence (against what the client chose; at level 3 also what the site
  // sells), level 2 also an existing page, and never the homepage or a main menu page
  const autoFor = (o) => AUTO_SOURCES[level].includes(o.source) && o.in_topic === true && !o.main_page && (level === 3 || !!o.existing_page_url);
  const markTopic = (o) => { const ev = evidenceOf(o.keyword); o.in_topic = ev.verdict === 'in'; o.topic_evidence = ev.verdict;
    o.main_page = !!o.existing_page_url && mainPage(o.existing_page_url); if (o.main_page) o.why += MAIN_WHY; return o; };
  const okOpps = [];
  for (const o of opps) { const g = gateOf(o); if (!g.ok) { refuse(o, g); continue; } if (isSkipped(o.keyword)) { noteSkip(o); continue; } okOpps.push(markTopic(o)); }
  // ---- the AI page (v4.12): the most valuable queued AI target the gate lets through, within the month's allowance, one a week ----
  const isAi = (l) => l.source === 'ai_answer' || l.source === 'ai_refresh';
  // review 2026-11-16 (L1): the month's automatic AI pages are the cadence's own runs (request ids cad_...). Since the 2026-11-16 fix an AI page
  // the client starts in the app is logged ai_answer / ai_refresh too; it is a page the client asked for ON TOP (as "Write it" is below), so it
  // never uses up the automatic allowance nor cancels the week's automatic AI page. This is the rule from before that fix, kept on purpose.
  const isAutoAi = (l) => isAi(l) && (!String(l.request_id || '') || /^cad_/.test(String(l.request_id)));   // a row with no run id is an older cadence row
  const aiUsed = slog.filter(l => isAutoAi(l) && String(l.started_at || '').slice(0, 7) === atIso.slice(0, 7)).length;
  const aiThisWeek = slog.some(l => isAutoAi(l) && (at - new Date(l.started_at || 0)) < 6 * 864e5);
  const keyOfU = (u) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  // F-38 (AIR P3) / CR26 (section 207): a page refreshed or PUBLISHED recently is settling (SP.settle by address, any keyword): an AI refresh of it waits
  const refreshedRecently = { has: (u) => settleHold({ keyword: '', source: 'ai_refresh', existing_page_url: u }) };
  for (const t of aiTargets) if (t.site_id === s.site_id && t.kind === 'refresh' && t.page_url && (settleOf(t.page_url).settling || settleOf(t.page_url).needs_fix)) settleHold({ keyword: t.keyword || t.question || '', source: 'ai_refresh', existing_page_url: t.page_url });
  // one search, one page: an AI question that a keyword-ladder page already targets is written AS that ladder page (with the AI target), never twice.
  // client reports 2026-11-16 (devaicon.com, INV1 F7): the old rule stripped every word of every ladder head and then called one shared word the
  // same search in either direction, so "agentic ai development companies uae" was written as the rung "ai app development companies". Now a
  // question is that page's search only when it IS the same search (LRU.sameQuestion: scaffolding out, plurals folded, places as their market),
  // or the ladder's main page when the question carries every word of its main keyword (LRU.coversHead). The app's cadence.ts runs the same rule.
  // review 2026-11-16 (L2 / L3 / L5): the one rule LRU.questionPage, in the website's market (shared with AI Growth, AI Target Settle, Parse Verdict)
  const qMarket = s.country || '';
  const sameSearch = (a, b) => LRU.sameQuestion(a, b);
  const ladderFor = (t) => lrows.find(l => LRU.sameQuestion(t.keyword, l.keyword)) || lrows.find(l => LRU.questionPage(t.keyword, l, qMarket)) || null;
  const aiTargetOf = (t) => { const parseS = (v) => { try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; } }; return { question: t.question, kind: t.kind, target_id: t.target_id, fanout: String(t.fanout || '').split(' | ').filter(Boolean), sources: parseS(t.sources_json), competitors: String(t.competitors || '').split(', ').filter(Boolean) }; };
  // INV1 F13: a refresh of a guide (/insights/, /blog/ ...) stays a Guide; "Comparison Page" is written as a Guide (the form has no such type)
  const refreshType = (u) => LRU.isBlog(u) ? 'Guide' : 'Service Page';
  const aiCandOf = (t) => ({ keyword: t.keyword, page_type: t.kind === 'refresh' ? refreshType(t.page_url) : (String(t.page_type || '') === 'Comparison Page' ? 'Guide' : (t.page_type || 'Guide')), existing_page_url: t.kind === 'refresh' ? t.page_url : '', source: t.kind === 'refresh' ? 'ai_refresh' : 'ai_answer', target_id: t.target_id,
    why: 'AI answers "' + t.question + '" without you' + (t.competitors ? ' (it names ' + String(t.competitors).split(', ').slice(0, 3).join(', ') + ')' : '') + (t.kind === 'refresh' ? ': refresh ' + t.page_url : ': a new answer page'),
    ai_target: aiTargetOf(t) });
  const aiQueue = [];
  const aiEligible = (t) => t.site_id === s.site_id && t.keyword && !(t.kind !== 'refresh' && ladderFor(t)) && (t.kind === 'refresh' ? !!t.page_url && !refreshedRecently.has(t.page_url) : !recent.has(norm(t.keyword)) && !ladderKw.has(norm(t.keyword)));
  for (const t of aiTargets.filter(t => !(airReserve && isAirTarget(t)) && t.site_id === s.site_id && t.keyword && !(t.kind !== 'refresh' && ladderFor(t)) && (t.kind === 'refresh' ? !!t.page_url && !refreshedRecently.has(t.page_url) : !recent.has(norm(t.keyword)) && !ladderKw.has(norm(t.keyword))))
    .sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))) {
    const o = aiCandOf(t); const g = gateOf(o);   // R-K4: the AI target's keyword passes the same gate (the Techand D365 refresh did not)
    if (!g.ok) { refuse(o, g); continue; }
    const mrA = o.existing_page_url ? SP.mayRefresh(o.existing_page_url, o.keyword, { ...ownC, market: marketC, source: o.source }) : { ok: true };   // CR23 (D9): an AI refresh never rewrites another search's page
    if (!mrA.ok) { ownerHold(o, mrA); continue; }
    if (isSkipped(o.keyword)) { noteSkip(o); continue; }
    aiQueue.push(markTopic(o));
  }
  // F-KW: the client's own subject first (stable: by value inside each group), so the AI page of the week, or the one AI suggestion, is on it
  aiQueue.sort((a, b) => (b.in_topic === true ? 1 : 0) - (a.in_topic === true ? 1 : 0));
  const aiDue = aiQuota > aiUsed && !aiThisWeek;
  // AIR RESERVE + HONOUR (on, ai_rank_reserve): AIR's queued targets, by value; a safety refusal refuses, a topic verdict is honoured (see the top)
  const airQueue = [], air_honoured = [];
  const airSvcWords = new Set(services.flatMap(x => norm(x).split(' ')).filter(w => w.length > 2 && !AIR_SVC_STOP.has(w)));
  const airSvcMatch = (kw) => norm(kw).split(' ').some(w => w.length > 2 && !AIR_SVC_STOP.has(w) && airSvcWords.has(w));
  // LIVE1 (2026-11-07): an AIR target the reserved slot cannot write is never dropped silently: it is listed in `refused` with a plain reason
  // (beside the gate's refusals), and the slot passes to the next eligible AIR target
  const airWhyNot = (t) => !t.keyword ? 'it has no keyword' : t.kind !== 'refresh' && ladderFor(t) ? 'a keyword ladder already covers this search ("' + ladderFor(t).keyword + '")'
    : t.kind === 'refresh' ? (!t.page_url ? 'it asks to refresh a page but names no page address' : settleOf(t.page_url).needs_fix ? 'its page needs a fix first: ' + settleOf(t.page_url).why : 'its page was published or improved recently, so Google gets time to read it' + (settleOf(t.page_url).until ? ' (until ' + settleOf(t.page_url).until + ')' : ''))
    : recent.has(norm(t.keyword)) ? 'a page for this search was written or published recently' : 'a keyword ladder already targets this keyword';
  if (airReserve) for (const t of aiTargets.filter(t => isAirTarget(t) && t.site_id === s.site_id && !aiEligible(t))) { const detail = airWhyNot(t); const kw = String(t.keyword || t.question || '');
    refused.push({ keyword: kw, source: t.kind === 'refresh' ? 'ai_refresh' : 'ai_answer', reason: 'cannot be written now', detail, note: 'the AI ranking page "' + kw + '" is not written this week: ' + detail, target_id: t.target_id }); }
  if (airReserve) for (const t of aiTargets.filter(t => isAirTarget(t) && aiEligible(t)).sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))) {
    const o = aiCandOf(t); const g = gateOf(o);
    if (!g.ok && !(AIR_TOPIC_REASONS.has(String(g.reason || '')) && airSvcMatch(o.keyword))) { refuse(o, g); continue; }
    if (isSkipped(o.keyword)) { noteSkip(o); continue; }
    // CR23 fix round (REVIEW_ENGINE H4): an AI-ranking refresh (L06: the page that best matches the question) is checked like every other
    // refresh: a page another search owns is never rewritten; the question waits as a suggestion for a page of its own
    if (o.existing_page_url) { const mrR = SP.mayRefresh(o.existing_page_url, o.keyword, { ...ownC, market: marketC, source: 'air' }); if (!mrR.ok) { ownerHold({ ...o, air: true }, mrR); continue; } }
    markTopic(o); o.air = true; o.why += '; chosen by AI ranking';   // FX-C RC-1: never an internal id in a reason
    if (!g.ok) { o.air_honoured = String(g.reason); air_honoured.push({ keyword: o.keyword, target_id: t.target_id, reason: g.reason, detail: g.detail || '' });
      o.why += '; the keyword rule reads it as ' + g.reason + ', and it is kept because it is one of the AI questions you track'; }
    airQueue.push(o);
  }
  // the reserved slot takes the AI page of the week when a written AIR page is possible at this level (2 and 3); the homepage / a main menu page never
  const airCand0 = airQueue.find(o => !o.main_page) || null;
  const airClaims = !!airCand0 && aiDue && level >= 2;
  // ---- what is written: what the client approved for this cycle (first, see APPROVALS FIRST below), the ladder pages, then the level's own automatic items ----
  const aiCand0 = aiQueue[0] || null;
  // level 2: an AI refresh of an existing page in topic is one of the level's refreshes (a slot of pages_per_week); level 3: the AI page on top
  const aiAuto2 = level === 2 && aiCand0 && aiDue && aiCand0.source === 'ai_refresh' && !!aiCand0.existing_page_url && aiCand0.in_topic === true && !aiCand0.main_page && !airClaims ? aiCand0 : null;
  const autoOpps = [...okOpps.filter(autoFor), ...(aiAuto2 ? [aiAuto2] : [])];
  // the needs-OK candidates the client may approve: the other opportunities, the AI targets, and the next pages of Manual / not-chosen ladders
  const aiTop3 = level === 3 && aiCand0 && aiCand0.in_topic === true && !aiCand0.main_page && !airClaims && !(airOn && airProtect.size && airProtect.has(keyOfU(aiCand0.existing_page_url))) ? aiCand0 : null;   // F-KW: the level-3 AI page needs evidence too
  // CR23 (D9): a refresh held because its page belongs to another search is offered as a page of its OWN (needs your OK, existing page '')
  const needOk = [...okOpps.filter(o => !autoFor(o)), ...aiQueue.filter(o => o !== aiAuto2 && o !== aiTop3), ...ownerHeld];
  // while the site waits for its first keyword the level's automatic items are shown as suggestions (sugPool below), so the client may
  // approve them too: they are approvable then (E4, 2026-10-19)
  // FX-C RC-5 (on only): an item the level writes on its own (an automatic refresh, an active ladder's rung) that AIR's protect list holds is
  // shown as a suggestion, so the client may approve it too, and the approval is honoured (protOf skips approved items)
  const protUrlOf = (x) => { const u = x.existing_page_url || (x.source === 'ladder' ? x.target_url : '') || ''; return !!u && airProtect.has(keyOfU(u)); };
  const protApprovable = (airOn && airProtect.size) ? [...autoOpps, ...cands].filter(protUrlOf) : [];
  // RANK PROTECTION (on only): an automatic item or an active ladder's page the rank hold would stop is offered for the client's OK (like RC-5)
  const rankApprovable = rpOn ? [...autoOpps, ...cands].filter(x => !protApprovable.includes(x) && !!rpRule(x)) : [];
  const approvable = [...needOk, ...(waiting_for_keyword ? autoOpps : []), ...[...manualL, ...unchosenL].flatMap(x => x.eligible.filter(l => !isSkipped(l.keyword)).map(l => ladderCand(x, l))), ...protApprovable, ...rankApprovable];
  const approvedSeen = new Set(); const approval_ambiguous = [];
  // F-KW (finding 9): the approval row that names this item (source / ladder), or a keyword-only row when no other item shares the keyword
  const approvalFor = (o) => { const k = cycleNorm(o.keyword); const rows0 = approveRows.filter(r => cycleNorm(r.item_key) === k); if (!rows0.length) return false;
    if (rows0.some(r => String(r.source || '').trim() && rowFits(r, o))) return true;
    if (!rows0.some(r => !String(r.source || '').trim() && rowFits(r, o))) return false;
    const same = approvable.filter(x => cycleNorm(x.keyword) === k); const kinds = new Set(same.map(x => lc(x.source) + '|' + String(x.ladder_id || '') + '|' + String(x.existing_page_url || '')));
    if (kinds.size > 1) { if (!approval_ambiguous.some(a => a.item_key === k)) approval_ambiguous.push({ item_key: k, keyword: o.keyword, sources: same.map(x => x.source) }); return false; }
    return true; };
  const approved = approvable.filter(o => { const k = cycleNorm(o.keyword); if (approvedSeen.has(k) || !approvalFor(o)) return false; approvedSeen.add(k); return true; })
    .map(o => ({ ...o, approved: true, why: o.why + '; approved by you for this cycle' }));
  // RC-5: an active ladder's protected rung the client approved is already in cands: that item itself is marked approved (uniq keeps the first)
  if (protApprovable.length) for (const c of cands) if (approvedSeen.has(cycleNorm(c.keyword)) && protUrlOf(c) && !c.approved) { c.approved = true; c.why += '; approved by you for this cycle'; }
  if (rankApprovable.length) for (const c of cands) if (approvedSeen.has(cycleNorm(c.keyword)) && rankApprovable.includes(c) && !c.approved) { c.approved = true; c.why += '; approved by you for this cycle'; }
  cands.push(...approved, ...autoOpps.filter(o => !approvedSeen.has(cycleNorm(o.keyword))));
  // D11: one search, one page — a candidate a live page of the site already answers is written as a refresh of that page (ladder) or left out
  const invRows = pageRows.filter(r => r.site_id === s.site_id);
  const invModel0 = SM.from({ site_id: s.site_id, domain: s.domain }, { pages: invRows });
  const invModel1 = SP.siteModel(invModel0, slog, lrows, { domain: s.domain });   // CR23 (RC3): our own published pages answer searches too
  const invModel = SM.pages(invModel1).length ? invModel1 : null;
  const ukeyP = (u) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const covered = [];
  // CR23 fix round (REVIEW_ENGINE M1): a page "answers" a candidate only when the candidate may be written on it (SP.mayRefresh): a striking
  // query held off the ERP ladder's main page matches that page by its Search Console queries, and was then dropped as "covered" while the
  // plan said it waits as a suggestion; an approval of it was dropped the same way
  const coverOf = (x) => { if (!invModel || x.existing_page_url) return null; const m = SM.matchPage(invModel, x.keyword); if (!m || ukeyP(m.url) === ukeyP(x.existing_page_url)) return null;
    return SP.mayRefresh(m.url, x.keyword, { ...ownC, market: marketC, source: x.source }).ok ? m : null; };
  const seen = new Set(); const uniq = cands.filter(x => { const k = norm(x.keyword); if (!k || seen.has(k)) return false; seen.add(k);
    const c = coverOf(x); if (!c) return true;
    // CR23 (D10, devaicon.com rung 53 written onto rung 52's page): a rung is never mapped onto a page another search owns (another rung of
    // this or another ladder, our page for another search) unless it is the same search: it is written at its own address as planned
    if (x.source === 'ladder' && !SP.mayRefresh(c.url, x.keyword, { ...ownC, market: marketC, source: 'ladder' }).ok) return true;
    covered.push({ keyword: x.keyword, source: x.source, url: c.url, matched_by: c.matched_by });
    if (x.source !== 'ladder') return false;   // an opportunity post would be a second page for the same search
    x.existing_page_url = c.url; x.covered_by = c.url; x.why += '; ' + c.url + ' already answers this search, so it is refreshed, not written again';
    return true; });
  // pile-up guard (v4.14, FIX_PLAN D5): every page written and not published counts, each keyword once — the content log rows that say
  // `written` (in the last 120 days) AND the ladder rows still 'writing' whose keyword has such a row and no published page.
  // R1 / R111 / A-20: the rule itself lives in v5/code/_waiting.js (WAITING.waiting), so the ladder mode counts the same pages
  const WAITS = WAITING.WAITS;   // R111: const WAITS = new Set(['written', 'not_ready']); - a failed draft still waits, labelled "needs a fix"
  const W = WAITING.waiting({ log: slog, ladders: lrows, now: Number(at), days: CONFIG.waiting_days });
  const waiting = W.list;
  const waitingKw = W.keys;
  const pileup = waitingKw.size >= cfg.max_waiting;
  const paused_reason = pileup && !force ? 'pileup' : '';
  // ---- R-K7: one cycle, one budget. A ladder start writes its first page(s) at once (Spawn Page Runs); those, and the pages an earlier run
  // of this cycle's cadence started (a retry after a crash), count against pages_per_week. Evidence, not a guess (R1's rule): a page counts
  // when the content log says it exists (written / not ready / published) in the window, or while its run is IN FLIGHT - a content-log row
  // that says `started`, or a ladder row the start marked `writing` with no log row yet, younger than `in_flight_hours` (a page run takes
  // 10-15 minutes). An older `started` row is a run that never finished: it wrote nothing, so it spends nothing.
  const inWin = (t) => { const v = Date.parse(String(t || '')); return Number.isFinite(v) && v >= windowStart; };
  const inFlight = (t) => { const v = Date.parse(String(t || '')); return Number.isFinite(v) && (Number(at) - v) < CONFIG.in_flight_hours * 36e5; };
  // F-KW (finding 6): a page a LADDER START wrote counts against the first cadence run after it, wherever in the cycle it happened. Inside a
  // cycle that is every start since the previous cycle's cadence ran (seo_cycle_jobs started_at of the newest earlier content_cadence job,
  // else that cycle's due time, else this cycle's due time minus 7 days): a start before that run was counted by it, one after it (a mid-cycle
  // start by the client, or a level-3 announcement) is this cycle's. Outside a cycle: the last six days, as before.
  const prevJob = isCycle && Number.isFinite(schedT) ? cycleJobRows.filter(r => r.site_id === s.site_id && String(r.cycle_key || '') !== cycle_key
    && Number.isFinite(Date.parse(String(r.due_at || r.started_at || ''))) && Date.parse(String(r.due_at || r.started_at || '')) < schedT)
    .sort((a, b) => String(b.due_at || b.started_at || '').localeCompare(String(a.due_at || a.started_at || '')))[0] || null : null;
  const prevRan = prevJob ? (Date.parse(String(prevJob.started_at || '')) || Date.parse(String(prevJob.due_at || ''))) : NaN;
  const startWindow = isCycle && Number.isFinite(schedT) ? Math.min(schedT, Number.isFinite(prevRan) ? prevRan : schedT - CONFIG.cycle_days * 864e5) : windowStart;
  const inStartWin = (t) => { const v = Date.parse(String(t || '')); return Number.isFinite(v) && v >= startWindow && v <= Number(at); };
  const EXISTS = new Set(['written', 'not_ready', 'published']);
  const spentKeys = new Map();
  const spend = (kw, how) => { const k = norm(kw); if (k && !spentKeys.has(k)) spentKeys.set(k, how); };
  // FX-C RC-11 (on only): a page written ON TOP of pages_per_week (the reserved AI ranking page, any AI page at level 3) spends nothing, so a retry
  // inside the same cycle does not lose an ordinary page to it
  const airKw = airOn ? new Set([...aiTargets, ...aiTargetsWriting].filter(t => t.site_id === s.site_id && isAirTarget(t)).map(t => norm(t.keyword)).filter(Boolean)) : new Set();
  for (const l of slog) { const rid = String(l.request_id || ''); const own = /^cad_/.test(rid);
    if (own ? !inWin(l.started_at) : !inStartWin(l.started_at)) continue;
    if (own && isAi(l) && (level === 3 || airKw.has(norm(l.keyword)))) continue;   // FX-C (owner 2026-11-06, every website): the level-3 AI page is on top, so a retry never loses an ordinary page to it   // F-KW: this cycle's cadence runs from its due time; ladder starts since the last cadence run
    if (!own && String(l.source || '') !== 'ladder') continue;   // the app's "Write it" is a page the client asked for on top: not the autopilot's budget
    const st = String(l.status || '');
    if (EXISTS.has(st) || String(l.published_url || '').trim() || (st === 'started' && inFlight(l.started_at))) spend(l.keyword, own ? 'this cycle\'s cadence' : 'ladder start'); }
  for (const l of lrows) if (WAITING.LADDER_WRITTEN.has(l.status) && inStartWin(l.start_date) && inFlight(l.start_date) && !/^cad_/.test(String(l.request_id || ''))
    && !slog.some(g => norm(g.keyword) === norm(l.keyword) && inStartWin(g.started_at))) spend(l.keyword, 'ladder start (being written)');
  const spent = spentKeys.size;
  const room = Math.max(0, pages - spent);
  const budget = { pages_per_week: pages, spent, room, window_start: new Date(windowStart).toISOString(), ladder_start_window: new Date(startWindow).toISOString(),
    window: isCycle && Number.isFinite(schedT) ? 'this cycle (from its due time; ladder starts since the previous cadence run)' : 'the last ' + CONFIG.cycle_window_days + ' days',
    spent_keywords: [...spentKeys.entries()].slice(0, 10).map(([k, how]) => ({ keyword: k, how })) };
  const blocked = !!paused_reason || waiting_for_keyword;   // R-K2: at levels 1 and 2 nothing the SYSTEM chooses is written before the first chosen keyword
  // ... but an item the client approved for this cycle is the client's own choice: it is written while the site waits for its first keyword,
  // within the budget (pages_per_week), skips first (an approved item that is also skipped never reached `approved`). The pile-up guard holds it.
  // AIR PROTECT (on only): what the system would rewrite on a page AI answers cite is held as a suggestion, with the reason
  const air_protected = []; const protectedItems = [];
  const protOf = (x) => { if (!airOn || !airProtect.size || x.approved || x.air) return null; const u = x.existing_page_url || (x.source === 'ladder' ? x.target_url : '') || '';
    return u ? (airProtect.get(keyOfU(u)) || null) : null; };
  const protWhy = (pr) => '; AI answers cite this page' + (pr.why ? ' (' + pr.why + ')' : '') + ': a rewrite for another keyword could lose it, so it is only suggested';
  // CR26 (section 207): a ladder page (or any item) that would rewrite a page settling waits (listed in `settling`; an approval is reported)
  const uniqS = uniq.filter(x => !settleHold(x));
  const uniqP = (airOn && airProtect.size) ? uniqS.filter(x => { const pr = protOf(x); if (!pr) return true;
    air_protected.push({ keyword: x.keyword, source: x.source, url: pr.url, until: pr.until, why: pr.why }); protectedItems.push({ ...x, why: x.why + protWhy(pr) }); return false; }) : uniqS;
  if (airOn && airProtect.size && aiCand0 && !aiCand0.air && airProtect.has(keyOfU(aiCand0.existing_page_url)) && !/AI answers cite this page/.test(aiCand0.why)) aiCand0.why += protWhy(airProtect.get(keyOfU(aiCand0.existing_page_url)));
  // client report 2026-11-16 (devaicon.com, "custom ai solutions uae"): a slot freed by the one-page-one-rewrite hold below passes to the next item
  // instead of being lost (the 13 Nov run held one of its two picks, wrote one ordinary page and left the client's approval, next in line, out).
  // APPROVALS FIRST (owner 2026-11-16, the enterprise rule: the customer's explicit decision outranks the autopilot's own choice): the items the
  // client approved for this cycle take the pages a week first, the earliest approval first, then the ladder pages, then the level's other
  // automatic items. An approval never raises pages_per_week, and every hold below still applies to it (pile-up, profile, one page one rewrite).
  // The app shows the client what an approval moves to the next week before the run (comingUp.ts planSlots) and carries an approval the budget
  // could not fit to the next plan (carryApprovals).
  const approvedAt = (x) => { const t = approveRows.filter(r => rowFits(r, x)).map(r => String(r.created_at || '')).filter(Boolean).sort()[0]; return t || '~'; };
  const byApproval = (a, b) => { const ta = approvedAt(a), tb = approvedAt(b); return ta < tb ? -1 : ta > tb ? 1 : 0; };
  const ordered = [...uniqP.filter(x => x.approved).sort(byApproval), ...uniqP.filter(x => !x.approved)];
  const pickable = paused_reason ? [] : waiting_for_keyword ? ordered.filter(x => x.approved) : ordered;
  // FX-C RC-2: one page, one rewrite. A pick whose page another pick of this run already rewrites, or that another keyword's run started in the
  // last 7 days (AI ranking `on`), waits as a suggestion with the reason (never two concurrent rewrites of one page)
  const pageOfPick = (x) => keyOfU(x.existing_page_url || '');
  const urlHeld = [];
  // CR23-F (techand.ai 2026-11-19, devaicon.com 2026-11-13; INV_1 T7 / D2): the hold names its REAL holder. A run of the last 7 days that stopped
  // before it wrote the page (failed, or still `started` past in_flight_hours: canceled at its time limit, crashed in a restart) changed nothing on
  // the page, so it holds nothing (the 19 Nov plan held "microsoft dynamics ax abu dhabi" with "another page of this week's plan already rewrites"
  // when the holder was a page run of 12 Nov that n8n had canceled). Kept: a page of this run's plan, a run still writing, a run that wrote.
  const stoppedRun = (l) => { const st = String(l.status || ''); return !String(l.published_url || '').trim() && (st === 'failed' || (st === 'started' && !inFlight(l.started_at))); };
  const weekU = new Map(); if (airOn) for (const l of slog) if ((at - new Date(l.started_at || 0)) < 7 * 864e5 && !stoppedRun(l)) for (const u of [l.existing_page_url, l.published_url]) { const k = keyOfU(u); if (k && !weekU.has(k)) weekU.set(k, l); }
  const seenU = new Map();
  // -> the holder ({ kind: 'plan' | 'running' | 'held' | 'earlier', keyword, at }) or null (the pick takes its page)
  const pageHeld = (p) => { const rk = rankHeld(p); if (rk) return rk; const u = pageOfPick(p); if (!u) return null; if (seenU.has(u)) return { kind: 'plan', keyword: seenU.get(u).keyword };
    const l = weekU.get(u); if (l && norm(l.keyword) !== norm(p.keyword)) { const st = String(l.status || ''); return { kind: st === 'started' ? 'running' : st === 'held' ? 'held' : 'earlier', keyword: String(l.keyword || ''), at: String(l.started_at || '').slice(0, 10) }; }
    seenU.set(u, p); return null; };
  const holdWhy = (url, h) => h && h.kind === 'rank' ? rankWhy(h) : h && h.kind === 'running' ? '; an earlier page run for "' + h.keyword + '" is still writing ' + url + ' (started ' + h.at + '), so it waits'
    : h && h.kind === 'held' ? '; an earlier page run for "' + h.keyword + '" on ' + url + ' waits for your OK (' + h.at + '), and a page is changed only once a week, so it waits'
    : h && h.kind === 'earlier' ? '; a page for "' + h.keyword + '" already changed ' + url + ' on ' + h.at + ', and a page is changed only once a week, so it waits'
    : '; another page of this week\'s plan' + (h && h.keyword ? ' ("' + h.keyword + '")' : '') + ' already rewrites ' + url + ', so it waits';
  const holdPage = (p, h) => urlHeld.push({ ...p, held_by: h ? h.kind : 'plan', why: p.why + holdWhy(p.existing_page_url, h) });
  const picks = [];
  for (const p of pickable) { if (picks.length >= room) break; const h = pageHeld(p); if (h) { holdPage(p, h); continue; } picks.push(p); }
  // v4.12: the AI page of the week ON TOP of the pages a week — level 3 only, within the month's allowance, one a week, never while the
  // pile-up guard holds, and never for a site set to 0 pages a week
  for (const p of picks) if (p.source === 'ladder' && !p.ai_target) { const t = aiTargets.find(x => x.site_id === s.site_id && x.status === 'queued' && x.kind !== 'refresh' && LRU.questionPage(x.keyword, { keyword: p.keyword, rung: p.rung, head_keyword: p.head }, qMarket)); if (t) { p.ai_target = aiTargetOf(t); p.target_id = t.target_id; p.why += '; written to answer "' + t.question + '" in AI answers'; } }
  const aiCand = aiCand0 && !picks.some(x => norm(x.keyword) === norm(aiCand0.keyword)) ? aiCand0 : null;
  const aiPick = level === 3 && pages > 0 && aiCand && aiCand === aiTop3 && aiDue && !blocked ? aiCand : null;
  // FX-C (owner 2026-11-06): the in-run rule holds for EVERY website (a decay refresh and the level-3 AI page rewrote one page twice); the 7-day
  // rule across runs stays for websites in AI ranking `on`. The level-3 AI page (on top) obeys it too.
  if (aiPick) { const h = pageHeld(aiPick); if (h) holdPage(aiPick, h); else picks.push(aiPick); aiPick.on_top = true; }   // on_top: the app's plan view does not count it against the pages a week
  // AIR RESERVE: the reserved AI ranking page of the week, on top of pages_per_week (never for 0 pages a week, never while blocked). RC-2: an AIR
  // target that a page of this run already covers (the same search or the same page) or that a live page already answers is held, and the slot
  // passes to the next one
  const air_held = []; const airHeldSug = [];
  let airCand = null;
  if (airClaims && pages > 0 && !blocked) for (const o of airQueue) { if (o.main_page) continue;
    const rk = rankHeld(o); if (rk) { air_held.push({ keyword: o.keyword, target_id: o.target_id || '', reason: 'rank' }); airHeldSug.push({ ...o, why: o.why + rankWhy(rk) }); continue; }   // RANK PROTECTION (C8.1)
    const ss = picks.find(x => norm(x.keyword) === norm(o.keyword) || sameSearch(x.keyword, o.keyword));
    const sp = !ss && pageOfPick(o) ? picks.find(x => pageOfPick(x) === pageOfPick(o)) : null;
    const cv = !ss && !sp && o.source === 'ai_answer' ? coverOf(o) : null;
    if (!ss && !sp && !cv) { airCand = o; break; }
    const reason = ss ? 'same search' : sp ? 'same page' : 'covered';
    air_held.push({ keyword: o.keyword, target_id: o.target_id || '', reason });
    if (cv) { if (!covered.some(c => norm(c.keyword) === norm(o.keyword))) covered.push({ keyword: o.keyword, source: o.source, url: cv.url, matched_by: cv.matched_by }); continue; }
    airHeldSug.push({ ...o, why: o.why + (ss ? '; a page of this week\'s plan already targets the same search ("' + ss.keyword + '"), so it waits' : holdWhy(o.existing_page_url, { kind: 'plan', keyword: sp.keyword })) }); }
  const airPick = airCand ? { ...airCand, on_top: true, why: airCand.why + '; the reserved AI ranking page of the week (on top of your pages a week)' } : null;
  if (airPick) picks.push(airPick);
  // ---- suggestions: every needs-OK candidate the gate let through, not skipped, not written this run — with its price (max 5, AI first) ----
  const pickedK = new Set(picks.map(p => norm(p.keyword)));
  const sugSeen = new Set();
  const sugPool = [...airHeldSug, ...urlHeld, ...(airReserve && airQueue[0] && aiDue && !airPick && !air_held.length ? [airQueue[0]] : []), ...(aiCand && aiDue && aiCand !== aiPick && aiCand !== aiAuto2 ? [aiCand] : []), ...protectedItems, ...ownerHeld.filter(isAi), ...needOk.filter(o => !isAi(o)), ...autoOpps.filter(o => !pickedK.has(norm(o.keyword)) && blocked)];
  const suggestions = sugPool.filter(o => { const k = norm(o.keyword); if (!k || sugSeen.has(k) || pickedK.has(k) || approvedSeen.has(k)) return false; sugSeen.add(k);   // an approved item is upcoming, not a suggestion
      if (coverOf(o)) { if (!covered.some(c => norm(c.keyword) === k)) { const c = coverOf(o); covered.push({ keyword: o.keyword, source: o.source, url: c.url, matched_by: c.matched_by }); } return false; }   // D11: never suggest a second page for a search a live page answers
      return true; })
    .slice(0, CONFIG.suggestions).map(o => { const pr = protOf(o); const it = itemOf(pr && !/AI answers cite this page/.test(o.why) ? { ...o, why: o.why + protWhy(pr) } : o, false);
      // review 2026-11-16 (approvals first): a suggestion an approval would not reach (it is not in `approvable`: an automatic item held this week, the
      // reserved AI ranking page held) says so, so the app never offers Approve for it nor counts such an approval against the week
      return approvable.some(a => cycleNorm(a.keyword) === cycleNorm(o.keyword) && lc(a.source) === lc(o.source) && String(a.ladder_id || '') === String(o.ladder_id || '')) ? it : { ...it, not_approvable: true }; });   // AIR P6: a suggestion that rewrites a protected page says so
  // P1: nothing is written before the author profile and the business facts are on file: what this run would write is HELD (listed, priced,
  // never started, never charged) and the first cycle after both exist writes it. Suggestions are computed above from the same picks, so a
  // held page is never offered a second time as a suggestion.
  const heldForProfile = !readiness.ready ? picks.splice(0, picks.length) : [];
  const heldK = new Set(heldForProfile.map(p => norm(p.keyword)));
  const HELD_WHY = '; ' + READY.REASON + ': it is written once you add ' + readiness.missing_text;
  const pickedU = new Set([...picks, ...heldForProfile].map(p => norm(p.keyword)));   // the AI page (v4.12) is not one of uniq; a held page is not "later" either
  // RP phase 8 M2 (2026-12-16): a candidate rank protection holds (on) is never listed as coming: it is not written without the client's yes
  // (it waits as a suggestion / in rank_protect.held). Shadow changes nothing here. Mirror: app cadence.ts `candidates`.
  const upcoming = uniqP.filter(x => !pickedU.has(norm(x.keyword)) && !(rpOn && rpRule(x))).slice(0, CONFIG.upcoming).map(x => ({ keyword: x.keyword, source: x.source, why: x.why }));
  const pending = waiting.filter(w => !w.needs_fix).map(w => ({ keyword: w.keyword, started_at: w.written_at, days: Math.round((at - new Date(w.written_at || atIso)) / 864e5) })).filter(p => p.days >= CONFIG.publish_reminder_days);   // D5: ladder pages are in `waiting` too; R111: a failed draft is never a publish reminder
  const needs_fix = waiting.filter(w => w.needs_fix).map(w => ({ keyword: w.keyword, written_at: w.written_at, reasons: w.reasons || [] }));   // R111
  const awaitOf = (x, why) => { const l = x.eligible.find(r => !isSkipped(r.keyword) && !approvedSeen.has(cycleNorm(r.keyword))); if (!l) return null;
    return { ladder_id: x.id, head: x.head, keyword: l.keyword, rung: Number(l.rung) || 0, page_no: Number(l.page_no) || 0, page_type: l.page_type || 'Service Page', existing_page_url: l.page_exists ? (l.target_url || '') : '',
      item_key: cycleNorm(l.keyword), est_usd: EST_PAGE_USD, chosen_by: x.chosen_by, ...(why ? { why } : {}) }; };
  const RECHECK_WHY = 'checking this keyword again before writing: it was planned more than ' + CONFIG.recheck_days + ' days ago';
  const awaiting_approval = [...manualL.map(x => awaitOf(x, '')), ...unchosenL.map(x => awaitOf(x, x.chosen_by === 'system_announced'
      ? 'a keyword we announced: its pages are written on their own only at full autopilot (level 3)' : 'a ladder whose keyword you did not choose (' + (x.chosen_by || 'unknown') + '): its pages wait for your OK')),
    ...recheckL.map(x => { const a = awaitOf(x, RECHECK_WHY); return a ? { ...a, recheck: true } : null; })].filter(Boolean);
  // F-KW (finding 3b): the ladders that wait for the app's fresh Keyword Check (the app checks the head keyword and writes rechecked_at, or pauses it)
  const recheck_ladders = recheckL.map(x => ({ ladder_id: x.id, head: x.head, planned_at: x.start, reason: RECHECK_WHY }));
  // an approval that is not written this cycle, with the reason: the pile-up guard, the budget, or a live page already answering its search
  const approved_not_written = approved.filter(o => !picks.some(p => norm(p.keyword) === norm(o.keyword))).map(o => ({ keyword: o.keyword, source: o.source,
    reason: paused_reason || (heldK.has(norm(o.keyword)) ? 'profile' : urlHeld.some(u => norm(u.keyword) === norm(o.keyword)) ? 'same_page'   // client report 2026-11-16 b: held because its page already has a change this week
      : covered.some(c => norm(c.keyword) === norm(o.keyword)) ? 'covered_by_live_page' : 'budget'),
    ...(urlHeld.some(u => norm(u.keyword) === norm(o.keyword)) && o.existing_page_url ? { detail: o.existing_page_url } : {}) }))
    .concat(approval_ambiguous.map(a => ({ keyword: a.keyword, source: '', reason: 'ambiguous', detail: 'your approval names only the keyword, and ' + a.sources.length + ' different pages share it (' + a.sources.join(', ') + '): approve the one you want again' })))
    // client reports 2026-11-10 (devaicon.com, section 184D): an approval whose item was no longer offered when the run planned (an AI question
    // taken off the list of questions to win, a ladder page written or set aside meanwhile) vanished without a word: the client saw "Approved"
    // and a tick, and nothing was written. It is reported with the reason it is known by; an item still offered keeps its own reason above.
    // (2026-11-16) "offered" is the approval's OWN item (rowFits: keyword + source + ladder), not any item sharing its keyword: an approved decay
    // refresh left out (its page was refreshed recently) while a striking item of the same keyword was suggested vanished without a word
    .concat((() => { const offeredL = [...cands, ...approvable, ...suggestions, ...awaiting_approval.map(a => ({ ...a, source: 'ladder' }))].filter(o => cycleNorm(o.keyword)); const offered = { has: (k, r) => offeredL.some(o => cycleNorm(o.keyword) === k && rowFits(r, { ...o, ladder_id: o.ladder_id || '' })) }; const seen0 = new Set();
      return approveRows.filter(r => { const k = cycleNorm(r.item_key); if (!k || seen0.has(k) || approvedSeen.has(k) || offered.has(k, r) || skipAlways.has(k) || skipCycle.has(k) || approval_ambiguous.some(a => a.item_key === k) || picks.some(p => cycleNorm(p.keyword) === k)) return false; seen0.add(k); return true; })
        .map(r => { const k = cycleNorm(r.item_key); const src = lc(r.source); const rung = lrows.find(l => cycleNorm(l.keyword) === k && (!String(r.ladder_id || '').trim() || String(l.ladder_id) === String(r.ladder_id)));
          const st = rung ? lc(rung.status) : '';
          const sw = settling.find(x => cycleNorm(x.keyword) === k);   // CR26 (section 207): held while its page settles
          const detail = sw ? 'its page ' + sw.url + ' changed recently, so Google gets time to read it' + (sw.until ? ' (until ' + sw.until + ')' : ' (a new version of it waits to be published)') + ': it is offered again after that'
            : rung && ['published', 'merged'].includes(st) ? 'this ladder page is already ' + (st === 'merged' ? 'part of another page' : 'published')
            : rung && st ? 'this ladder page is no longer planned (' + st.replace(/_/g, ' ') + ')'
            : /^ai/.test(src) ? 'the AI answer question it was for was taken off your questions to win before the run (it is no longer one we track for your market, or the AI answers changed)'
            : 'it was no longer among the pages to write when the run planned';
          return { keyword: String(r.keyword || r.item_key || ''), source: String(r.source || ''), reason: 'no_longer_offered', detail }; }); })());
  // CR23 (D9): owner_held = the refreshes held because their page belongs to another search (they wait as suggestions)
  const facts = { set_aside, refused, covered_by_live_pages: covered.slice(0, 10),
    owner_held: ownerHeld.slice(0, 10).map(o => ({ keyword: o.keyword, source: o.source, url: o.owner_url, owner_search: o.owner_search })), paused_reason, waiting_publish: waitingKw.size,
    settling: settling.filter(x => x.keyword).slice(0, 10),
    page_fixes: page_fixes.slice(0, 10),   // CR26 final round (N4): refreshes held because their page needs a fix first (SP.settle needs_fix): keyword, source, url, needs_fix, why   // CR26 (section 207): refreshes held while their page settles (SP.settle): keyword, source, url, until, since, changed_by, why
    needs_fix, needs_fix_keywords: needs_fix.map(w => w.keyword),   // R111: of the waiting pages, the drafts that failed their quality check
    paused_ladders: info.filter(x => x.head_aside).map(x => ({ ladder_id: x.id, head: x.head, reason: x.head_aside.reason })),   // R87
    // B4-3: what the week knows about pages losing traffic, whether or not one was picked — `decaying` is how many the Site
    // Tracker's test confirmed, `skipped` how many of those were left alone (refreshed recently, or no search to refresh for)
    decay: { decaying: decayRows.length, queued: decayCands.length, skipped: decay_skipped,
      pages: decayCands.map(x => ({ url: x.row.url, keyword: x.q.query, lost: x.lost, kind: String(x.row.decay_kind || ''), basis: String(x.row.decay_basis || '') })) }, waiting_keywords: waiting.map(w => w.keyword).slice(0, 20), max_waiting: cfg.max_waiting, pileup_forced: pileup && force, opportunities: cfg.opportunities, awaiting_approval, suggestions,
    // keyword-first (2026-10-19): the level, whether the site still waits for its first keyword, the cycle, the budget, the client's decisions
    // P1: the readiness for a written page, and what was held for it (keyword, source, why, price; the preview carries them as items)
    readiness, waiting_for_profile: !readiness.ready, held_for_profile: heldForProfile.map(p => ({ ...itemOf(p, true), held: 'profile', why: p.why + HELD_WHY })),
    cycle_request_id, level, auto_sources: AUTO_SOURCES[level], waiting_for_keyword, client_ladders: clientLadders.length, cycle_key, cycle_date, scheduled_for, trigger: trigger_kind, budget,
    skipped, approved_items: approved.map(o => ({ keyword: o.keyword, source: o.source, item_key: cycleNorm(o.keyword) })), approved_not_written, est_page_usd: EST_PAGE_USD, est_basis,
    not_chosen_ladders: unchosenL.map(x => ({ ladder_id: x.id, head: x.head, chosen_by: x.chosen_by })), recheck_ladders,
    ai_pages: { per_month: aiQuota, used_this_month: aiUsed, this_week: !!aiPick && picks.includes(aiPick), next: aiCand ? { keyword: aiCand.keyword, source: aiCand.source, target_id: aiCand.target_id, why: aiCand.why } : null, queued: aiQueue.length, on_top: level === 3 },
    queued_ladders: queued.map(x => ({ ladder_id: x.id, head: x.head, priority: Number.isFinite(x.priority) ? x.priority : null, reason: 'max_active' })),
    won_ladders: info.filter(x => x.won || x.status === 'won').map(x => ({ ladder_id: x.id, head: x.head, position: x.head_position, checks: x.won_checks })),
    ladders_exhausted,   // CR23-L
    waiting_for_support: info.filter(x => x.main_waiting && ['active', 'queued'].includes(x.status) && !x.won).map(x => ({ ladder_id: x.id, head: x.head, published: x.published, supporting: x.support, needed: Math.ceil(x.support / 2), head_position: x.head_position })),
    // AIR (on only; an off or shadow website's output carries no such key): the reserved slot, the honoured topic verdicts, the protected pages
    ...(airOn ? { air: { mode: 'on', reserve: airReserve, reserved: airPick ? { keyword: airPick.keyword, source: airPick.source, target_id: airPick.target_id || '' } : null,
      next: airQueue[0] ? { keyword: airQueue[0].keyword, source: airQueue[0].source, target_id: airQueue[0].target_id || '', why: airQueue[0].why } : null, queued: airQueue.length,
      honoured: air_honoured, protected: air_protected, held: air_held, protect_urls: airProtect.size } } : {}),
    // RANK PROTECTION (on only; an off or shadow website's output carries no such key): what the hold stopped
    ...(rpOn ? { rank_protect: { mode: 'on', killed: rpKilled, unread: rpStateUnread, held: rank_held.slice(0, 20),
      ladders_held: [...rpFell.values()].map(r => ({ ladder_id: String(r.ladder_id), keyword: String(r.keyword || ''), state: String(r.state || ''), episode: String(r.episode || '') })) } }
      : {}) };   // F-TRK (2026-12-16, review L2, C8.4): shadow adds only the rp_would_block mark on its items, no rank_protect block
  const ridOf = (i) => 'cad_' + week.replace(/-/g, '') + '_' + s.site_id.replace(/^site_/, '') + '_' + i;
  // ---- preview: ONE item per site, what the cycle would write — nothing is started, logged or marked ----
  if (preview) {
    const items = [...picks.map(p => itemOf(p, true)), ...facts.held_for_profile.map(h => ({ ...h, auto: true })),
      ...awaiting_approval.map(a => ({ ...itemOf({ ...a, source: 'ladder', why: (a.why || 'the next page of your ladder "' + a.head + '": it waits for your OK') + (readiness.ready ? '' : HELD_WHY) }, false), ...(readiness.ready ? {} : { held: 'profile' }) }))];
    const profileP = heldForProfile.length ? READY.REASON + ': ' + heldForProfile.length + ' page' + (heldForProfile.length === 1 ? '' : 's') + ' ' + (heldForProfile.length === 1 ? 'is' : 'are') + ' written once you add ' + readiness.missing_text : '';
    const reasonP = waiting_for_keyword ? 'waiting for your first keyword: choose the keyword you want to be found for' + (picks.length ? '; until then only what you approved is written' : profileP ? '; and ' + profileP : ', nothing is written until then')
      : paused_reason ? waitingKw.size + ' written pages are waiting to be published (limit ' + cfg.max_waiting + '): nothing new is written until they are'
      : profileP ? profileP
      : !pages ? 'no pages a week are set for this website' : !picks.length ? 'nothing to write automatically in this cycle' + (exhaustedText ? '; ' + exhaustedText : '') : '';
    out.push({ json: { preview: true, dry_run: true, site_id: s.site_id, domain: s.domain, email: s.email || '', callback_url: s.callback_url || '', country: s.country || '',
      request_id: cycle_request_id || 'prev_' + week.replace(/-/g, '') + '_' + s.site_id.replace(/^site_/, ''), pages_per_week: pages, items, reason: reasonP, upcoming, pending_publish: pending, candidates: uniq.length, week,
      est_ai_usd: 0, est_dfs_usd: 0, ...facts } });   // a preview spends nothing: the run ledger reserves 0 for it
    continue;
  }
  // H1 open item (2026-10-28): a page is ours when a content-log row of this website carries it as its published address (host-agnostic; no URL constructor)
  const ownKey = (u) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const ownUrls = new Set(slog.filter(l => String(l.published_url || '').trim()).map(l => ownKey(l.published_url)));
  const ownPage = (u) => !!String(u || '').trim() && ownUrls.has(ownKey(u));
  picks.forEach((p, i) => { const request_id = ridOf(spent + i + 1);
    out.push({ json: { site_id: s.site_id, domain: s.domain, email: s.email || '', callback_url: s.callback_url || '', country: s.country || '', source: p.source, keyword: p.keyword, page_type: p.page_type, existing_page_url: p.existing_page_url || '', ladder_id: p.ladder_id || '', rung: p.rung || 0, page_no: p.page_no || 0, target_id: p.target_id || '', why: p.why, request_id, pages_per_week: pages, upcoming, pending_publish: pending, candidates: uniq.length, dry_run, week, item_key: cycleNorm(p.keyword), auto: !p.approved, approved: !!p.approved, est_usd: EST_PAGE_USD, ...(p.rp_would_block ? { rp_would_block: p.rp_would_block } : {}), ...facts,
      body: { mode: 'keyword', keyword: p.keyword, page_type: p.page_type, country: s.country || '', domain: s.domain, receive: ['Keyword Report', 'Page Content'], existing_page_url: p.existing_page_url || '', email: s.email || '', callback_url: s.callback_url || '', business: '', customers: '', request_id, client_ip: 'cadence:' + s.site_id, force_content: true,
        business_facts: String(s.business_facts || '').trim().slice(0, 2000), cta: String(s.cta || '').trim().slice(0, 200),   // P1: the stored facts reach every page run (Normalize Input matches `business` first, so it is sent, empty, before them)
        ...FA.forRun(s),   // H3 (2026-10-28): the client's stored answers (business_facts_kv, stored_fact_keys): confirmed facts are on file, no page asks a decided one again
        existing_page_ours: ownPage(p.existing_page_url),   // H1 open item (2026-10-28): the page refreshed is one this system wrote (a content-log row of this site with its live address), so its text never vouches for a claim
        ...(p.ai_target ? { ai_target: p.ai_target } : {}),
        ...(p.source === 'ladder' ? { ladder_id: p.ladder_id, ladder_rung: p.rung, ladder_head: p.head, ladder_page_no: p.page_no, ladder_target_url: p.target_url || '', ladder_links: (p.links || []).map(l => ({ url: l.url, path: String(l.url).replace(/^https?:\/\/[^\/]+/i, '') || '/', role: l.role, keyword: l.keyword, planned: true })) } : {}) } } }); });
  const dropped = set_aside.filter(x => x.dropped);   // R16: a rung nobody should write is a reason to report, not to go quiet
  if (!picks.length && (isCycle || paused_reason || waiting_for_keyword || heldForProfile.length || awaiting_approval.length || suggestions.length || facts.waiting_for_support.length || dropped.length || facts.paused_ladders.length || ladders_exhausted.length)) {
    const fixK = new Set(needs_fix.map(w => norm(w.keyword)));
    const profileR = heldForProfile.length ? READY.REASON + ': ' + heldForProfile.length + ' page' + (heldForProfile.length === 1 ? '' : 's') + ' ' + (heldForProfile.length === 1 ? 'is' : 'are') + ' ready to write once you add ' + readiness.missing_text + ' (Website settings); nothing is written or charged until then' : '';
    const reason = waiting_for_keyword ? 'waiting for your first keyword: choose the keyword you want to be found for, nothing is written until you do'
        + (suggestions.length ? ' (' + suggestions.length + ' suggestion' + (suggestions.length === 1 ? '' : 's') + ' wait for your OK)' : '') + (profileR ? '; and ' + profileR : '')
      : paused_reason ? waitingKw.size + ' written pages waiting for publication (pile-up guard, limit ' + cfg.max_waiting + '): ' + facts.waiting_keywords.slice(0, 6).map(k => '"' + k + '"' + (fixK.has(norm(k)) ? (() => { const cv = coverOf({ keyword: k }); return cv ? ' (not needed: ' + SM.pageStep({ keyword: k, covered_url: cv.url, not_ready: true }).text + ')' : ' (needs a fix: it did not pass the quality check)'; })() : '')).join(', ')
        + (needs_fix.length ? '. Publish the ones that passed, and fix the ' + needs_fix.length + ' that need a fix and run them again, to continue' : '. Publish them to continue')
      : !pages ? 'no pages a week are set for this website, so nothing is written at any autopilot level'
      : profileR ? profileR
      : (pages && !room && spent) ? 'this cycle\'s ' + pages + ' page' + (pages === 1 ? '' : 's') + ' a week ' + (spent === 1 ? 'is' : 'are') + ' already used: ' + budget.spent_keywords.map(x => '"' + x.keyword + '" (' + x.how + ')').join(', ')
      : (dropped.length || exhaustedText) ? 'nothing to write automatically this week' + (exhaustedText ? '; ' + exhaustedText : '')   // CR23-L: a ladder with no pages left is said first
        + (dropped.length ? '; ' + dropped.length + ' planned page(s) set aside: ' + dropped.slice(0, 3).map(x => x.note).join(' | ') : '')
      : 'nothing to write automatically this week';
    out.push({ json: { nothing_to_do: true, report_only: true, reason, site_id: s.site_id, domain: s.domain, email: s.email || '', callback_url: s.callback_url || '', country: s.country || '', request_id: cycle_request_id || ridOf(0),
      pages_per_week: pages, upcoming, pending_publish: pending, candidates: uniq.length, dry_run, week, ...facts } });
  }
}
if (!out.length) return [{ json: { nothing_to_do: true, reason: scoped ? 'nothing to write for "' + want + '" (not a tracked website, or no cadence set, nothing planned, or everything written recently)' : 'no site has a content cadence this week', sites: list.length, dry_run, ...(preview ? { cycle_key } : {}) } }];
return out;
