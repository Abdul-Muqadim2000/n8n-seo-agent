// Joins everything per site: Search Console, GA4, index status, trends and the live SERP checks -> KPIs, alerts, ranked actions (with
// ready-to-send API bodies), and the exact rows for the Data Tables seo_site_metrics / seo_query_history / seo_sites.
// v4.8: pages the publish detection found live this week (`detected_published`, `publish_detection`) count as published pages here.
// G19 (2026-10-12, SITE_MODEL_SPEC.md): the site model resolved earlier in this run - the canonical host every URL uses, the business
// name / NAP / logo, the services and the nav pages. SM.toRow(model) goes back into the seo_sites row, so the next run and every other
// workflow read the same facts; the brief is given the host and the name (never the bare domain).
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
// ---- site-tracking statistics (2026-10-12, FIX_PLAN G28): an alert must mean "this really changed", not "a number moved by 30%".
// Clicks, impressions and sessions are counts over two periods of the same length, so the honest test is the two-sample Poisson test
// (normal approximation, the same idea as the z-tests the AI Pulse uses in v5/code/_ai_stats.js):
//     z = (cur - prev) / sqrt(cur + prev),  |z| >= 1.96  =  outside 95% sampling noise.
// 28 clicks against 20 is a 40% "fall" that any week could produce by chance (z = -1.18); 1,400 against 1,600 is a 13% fall that is real
// (z = -3.65). A change therefore needs three things: enough volume to measure, statistical significance, and a size worth telling the owner.
// Anything large but not significant is reported as "watch", never as a fall — and Google's update dates are named when one ran in the period.
// 2026-10-13 (G28 follow-up): `tested()` puts the source, the period, the test and the confidence into every alert's own words, and
// `position()` replaces the last fixed threshold in the site tracking — "5 places" on a keyword with 12 impressions is not a drop.
const ST = (() => {
  const num = (v) => Number(v) || 0;
  const z = (cur, prev) => { const s = num(cur) + num(prev); return s > 0 ? (num(cur) - num(prev)) / Math.sqrt(s) : 0; };
  // 95% interval for the relative change (log-ratio, Poisson counts); null when either side is zero
  const band = (cur, prev) => { const c = num(cur), p = num(prev); if (c <= 0 || p <= 0) return null;
    const se = Math.sqrt(1 / c + 1 / p), lo = Math.log(c / p) - 1.96 * se, hi = Math.log(c / p) + 1.96 * se;
    return [Math.round((Math.exp(lo) - 1) * 100), Math.round((Math.exp(hi) - 1) * 100)]; };
  // cur vs prev over equal periods. opts: { min_events, min_pct } — the events both periods must carry together before anything is claimed,
  // and the size of change worth telling the owner about
  const change = (cur, prev, opts) => {
    const o = opts || {}; const c = num(cur), p = num(prev);
    const minEvents = o.min_events == null ? 0 : o.min_events, minPct = o.min_pct == null ? 0 : o.min_pct;
    const pct = p > 0 ? Math.round((c - p) / p * 100) : (c > 0 ? null : 0);
    const zz = Math.round(z(c, p) * 100) / 100;
    const measurable = (c + p) >= minEvents;                     // both periods together carry enough events to say anything
    const significant = measurable && Math.abs(zz) >= 1.96;
    const big = pct != null && Math.abs(pct) >= minPct;
    return { cur: c, prev: p, pct, z: zz, ci: band(c, p), measurable, significant, big,
      real: significant && big, watch: !significant && big && p > 0,   // large but inside sampling noise: something to watch, not a fall
      direction: pct == null ? 'new' : pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat',
      text: (pct == null ? 'new' : (pct > 0 ? 'up ' : 'down ') + Math.abs(pct) + '%') + ' (' + p + ' → ' + c + (band(c, p) ? ', 95% range ' + band(c, p)[0] + '% to ' + band(c, p)[1] + '%' : '') + ')' };
  };
  // Google's confirmed ranking updates: context for a real fall, never a cause ("correlation, not proof").
  // G12 (2026-10-13): the list is no longer written here. It is inlined from `v5/data/seo_events.json` — the one dated place to add
  // an update, shared with the chart annotations (`_annotations.js`) and with the app (`app/shared/src/seo-events.generated.ts`).
  const UPDATES = [].concat([{"name": "March 2025 core update", "start": "2025-03-13", "end": "2025-03-26"}, {"name": "June 2025 core update", "start": "2025-06-30", "end": "2025-07-16"}, {"name": "August 2025 spam update", "start": "2025-08-26", "end": "2025-09-21"}, {"name": "December 2025 core update", "start": "2025-12-11", "end": "2025-12-29"}, {"name": "February 2026 Discover update", "start": "2026-02-05", "end": "2026-02-26"}, {"name": "March 2026 spam update", "start": "2026-03-24", "end": "2026-03-24"}, {"name": "March 2026 core update", "start": "2026-03-27", "end": "2026-04-08"}, {"name": "May 2026 core update", "start": "2026-05-21", "end": "2026-06-01"}, {"name": "June 2026 spam update", "start": "2026-06-24", "end": "2026-06-26"}, {"name": "August 2026 spam update", "start": "2026-08-18", "end": "2026-08-20"}, {"name": "September 2026 spam update", "start": "2026-09-24", "end": "2026-10-07"}]);
  const updatesIn = (range) => { const r = range || {}; const a = String(r.start || ''), b = String(r.end || '');
    if (!a || !b) return []; return UPDATES.filter(u => u.start <= b && u.end >= a); };
  const updateNote = (range) => { const hits = updatesIn(range); return hits.length ? ' A Google ' + hits.map(u => u.name + ' (' + u.start + ' to ' + u.end + ')').join(' and ') + ' ran inside this period — it may be part of the cause, which cannot be proven from these numbers.' : ''; };
  // ---- G28 follow-up (2026-10-13): an alert must say WHAT was tested, over WHAT period, and HOW SURE it is ----
  // One sentence, from the test itself, so no caller can print a number without its basis. `o`: { source, period, test }.
  // `stats: false` leaves the z value and the range out of this sentence, for a text that already prints them.
  const tested = (ch, o) => { const x = o || {}; const c = ch || {};
    const src = String(x.source || 'Search Console'), per = String(x.period || 'the last 28 days against the 28 days before'),
      test = String(x.test || 'two-sample Poisson z-test (counts over two equal periods)');
    const zz = x.stats === false ? '' : ' (z ' + c.z + ')';
    const sure = c.significant === true ? 'outside 95% sampling noise' + zz
      : c.measurable === false ? 'not enough events to test (' + ((Number(c.cur) || 0) + (Number(c.prev) || 0)) + ' over both periods together)'
      : 'inside 95% sampling noise' + zz + ', so it may be chance';
    return ' Tested: ' + src + ', ' + per + ', ' + test + '; ' + sure + (x.stats === false || !c.ci ? '' : '; 95% range ' + c.ci[0] + '% to ' + c.ci[1] + '%') + '.'; };
  // ---- a MOVE IN AVERAGE POSITION, which is not a count and must not be tested like one ----
  // Search Console's position is the impression-weighted average of the best position per impression over 28 days. With a handful of
  // impressions one search moves it several places, so the old rule ("5 places and the keyword was in the top 10") fired on noise for a
  // small site. There is no published variance for that average, so nothing is claimed about significance: the move is reported only when
  // BOTH periods carry min_impressions, and the clicks of the same two periods are tested (Poisson) so the alert can say how sure it is.
  // o: { impressions, prev_impressions, clicks, prev_clicks, min_impressions, min_places, min_click_events }
  const position = (cur, prev, o) => {
    const x = o || {}; const c = num(cur), p = num(prev);
    const minImp = x.min_impressions == null ? 50 : num(x.min_impressions), minPlaces = x.min_places == null ? 5 : num(x.min_places);
    const imp = num(x.impressions), impPrev = num(x.prev_impressions);
    const places = Math.round((c - p) * 10) / 10;                       // positive = slipped down the page
    const clicks = change(x.clicks, x.prev_clicks, { min_events: x.min_click_events == null ? 20 : num(x.min_click_events), min_pct: 0 });
    const measurable = c > 0 && p > 0 && imp >= minImp && impPrev >= minImp;
    const big = c > 0 && p > 0 && Math.abs(places) >= minPlaces;
    return { cur: c, prev: p, places, impressions: imp, prev_impressions: impPrev, clicks, measurable, big,
      real: measurable && big, watch: big && !measurable,               // a big move on too few impressions: worth a look, never a fact
      direction: places > 0 ? 'down' : places < 0 ? 'up' : 'flat',
      basis: 'Search Console average position, the last 28 days against the 28 days before, on ' + impPrev + ' then ' + imp + ' impressions'
        + (measurable ? '' : ' (under ' + minImp + ' impressions in a period one search can move the average several places)') };
  };
  // ---- B4-1 (2026-10-15, benchmark area 4 — docs/system-review-2026-10-14/BENCH_AREA4_cadence.md): IS THIS PAGE REALLY LOSING
  // TRAFFIC, OR ARE THESE WEEKS QUIET EVERY YEAR? Clearscope's Content Decay view compares a page's clicks over 90 days against
  // THE SAME 90 DAYS A YEAR EARLIER and names the two figures "seasonal difference" and "seasonal growth"
  // (https://www.clearscope.io/support/content-decay); Ahrefs tells you to flag pages down more than 20% YEAR OVER YEAR
  // (https://ahrefs.com/blog/content-decay/). Ours compared 28 days with the 28 before and called any 25% fall on 10 earlier
  // clicks a "decaying page" — the one window that cannot tell a decay from a seasonal dip, at a volume this file's own test
  // rejects (10 -> 7 clicks is z = -0.73, well inside chance). decay() tests the fall first and then, when the year-ago figure
  // was read, refuses to call a fall "decay" that the same page also had a year ago.
  // Two falls are NOT the same thing and need different work, so they are told apart here and nowhere else: clicks down while
  // impressions held is a click-through loss (title and snippet), clicks down WITH impressions is lost visibility (the page).
  // o: { clicks, prev_clicks, yoy_clicks, impressions, prev_impressions, min_events, min_pct, period, yoy_period }
  const decay = (o) => {
    const x = o || {}; const cur = num(x.clicks), prev = num(x.prev_clicks);
    const yoy = (x.yoy_clicks === '' || x.yoy_clicks == null) ? null : num(x.yoy_clicks);
    const minEvents = x.min_events == null ? 40 : num(x.min_events), minPct = x.min_pct == null ? 20 : num(x.min_pct);
    const per = String(x.period || 'the last 28 days against the 28 days before');
    const yper = String(x.yoy_period || 'the same 28 days a year earlier');
    const ch = change(cur, prev, { min_events: minEvents, min_pct: minPct });
    const imps = change(num(x.impressions), num(x.prev_impressions), { min_events: minEvents * 10, min_pct: minPct });
    const yc = yoy == null ? null : change(cur, yoy, { min_events: minEvents, min_pct: minPct });
    const lost = Math.max(0, prev - cur);
    // AUDIT F-5 (2026-12-12): the kind is read from what the impressions DID. Before, an impressions fall under the 400-impression volume
    // bar could not be "significant", so 200 -> 120 (z -4.5, range excluding 0) was printed "Impressions held" and the advice was the
    // title. Now: a fall outside 95% noise and at least min_pct is lost visibility (the volume bar is for claiming a page fell at all,
    // which the CLICKS test already did); flat, up or within min_pct is held; a large fall inside the noise is said to be unclear.
    const impZ = Math.abs(imps.z) >= 1.96;
    const impHeld = imps.direction !== 'down' || imps.pct == null || Math.abs(imps.pct) < minPct;
    const kind = ch.direction !== 'down' ? null : impHeld ? 'clickthrough' : impZ ? 'visibility' : 'unclear';
    const kindNote = kind === 'visibility' ? ' Impressions fell with the clicks (' + imps.text + '), so the page is being shown less often: this is lost visibility, not a snippet problem.'
      : kind === 'clickthrough' ? ' Impressions held (' + imps.text + '), so the page is still being shown and fewer people click it: look at the title and the description before rewriting the page.'
      : kind === 'unclear' ? ' Impressions also fell (' + imps.text + '), but by less than sampling noise can rule out, so it cannot yet be told whether the page is shown less or clicked less.' : '';
    const base = (state, note) => ({ state, lost, pct: ch.pct, kind: (state === 'decaying' || state === 'watch') ? kind : null,
      clicks: cur, prev_clicks: prev, yoy_clicks: yoy, change: ch, yoy_change: yc, impressions: imps,
      basis: 'Search Console clicks for this page, ' + per + ' (' + prev + ' → ' + cur + ')'
        + (yoy == null ? '; ' + yper + ' was not read, so a seasonal dip cannot be ruled out' : '; ' + yper + ': ' + yoy + ' clicks')
        + '.' + note });
    if (!ch.measurable) return base('too_small', ' Not enough clicks to test: ' + (cur + prev) + ' over both periods together, against the ' + minEvents + ' this test needs. No fall is claimed.');
    if (ch.direction !== 'down') return base('steady', ' No fall to explain (' + ch.text + ').');
    if (ch.real) {
      // AUDIT F-1 (2026-12-12): a page with NO clicks in the same weeks a year earlier (direction 'new': most pages we wrote this year)
      // has no seasonal pattern to compare with, so its fall is a fall. Before, 'new' passed `!== 'down'` and every real fall of a
      // young page was called seasonal, which also kept the Content Cadence from ever refreshing it.
      if (yc && yc.direction === 'new')
        return base('decaying', kindNote + tested(ch, { source: 'Search Console', period: per })
          + ' The page had no clicks in ' + yper + ', so there is no seasonal pattern to compare this fall with.');
      if (yc && yc.measurable && yc.direction !== 'down')
        return base('seasonal', ' But against ' + yper + ' the page is ' + yc.text + ', so these weeks are simply quieter than the ones before them every year. Not decay.'
          + tested(yc, { source: 'Search Console', period: 'the last 28 days against ' + yper }));
      return base('decaying', kindNote + tested(ch, { source: 'Search Console', period: per })
        + (yc ? ' Against ' + yper + ' it is ' + yc.text + '.' : ''));
    }
    if (ch.watch) return base('watch', ' Large but inside 95% sampling noise (z ' + ch.z + '), so it is something to watch, not a fall.' + kindNote);
    return base('steady', ' The fall is smaller than the ' + minPct + '% worth acting on (' + ch.text + ').');
  };
  // ---- B7-1 (2026-10-15, benchmark area 7 — docs/system-review-2026-10-14/BENCH_AREA7_site_tracking.md): DID THE CHANGE WORK,
  // OR DID THE WHOLE SITE MOVE? "We published the page and its clicks are up 40%" is not a result on a site that is up 45%.
  // SEOTesting's split test is exactly this comparison — a test group against a control group of similar pages, so that
  // "algorithm updates or seasonal shifts" hit both sides (https://seotesting.com/features/); its group builder balances the two
  // groups on 90 days of Search Console clicks and throws out pages more than 2 standard deviations from the mean and pages with
  // no clicks on more than half the days (https://support.seotesting.com/en/article/split-test-group-configuration-tool-1reabjb/).
  // The arithmetic here is CausalImpact's idea in plain form (P1, Brodersen et al. 2015, https://arxiv.org/abs/1506.00356): what
  // the page WOULD have done had it followed the rest of the site, against what it did.
  //     expected = prev_clicks x (control_clicks / control_prev_clicks)        <- MODELLED, never measured
  //     d = ln(cur/prev) - ln(control_cur/control_prev),  SE = sqrt(1/cur + 1/prev + 1/cc + 1/cp)
  //     lift = exp(d) - 1,  95% range = exp(d +- 1.96 SE) - 1,  z = d / SE
  // The rate-ratio form carries the CONTROL group's own sampling error into the range; a ratio of two percentages does not, and
  // that is how a quiet control group turns into a confident claim. A Google update inside the window is NOT a reason to refuse:
  // it moves the control group too, which is the whole point of having one. Nothing here ever says a change CAUSED anything —
  // a control group narrows the alternatives (the shared wording is CT, v5/code/_change_test.js).
  // Five refusals, because a lift computed on nothing reads as "no effect": no clicks before, no clicks after, too few events over
  // both periods together, fewer control pages than min_control_pages, and a control group with too little traffic to be a baseline.
  const LIFT_LABEL = { helped: 'Likely helped', hurt: 'Likely hurt', watch: 'Possibly moved', no_difference: 'No measurable difference',
    too_small: 'Can\'t tell yet', no_before: 'Can\'t tell', no_after: 'Can\'t tell', no_control: 'Can\'t tell' };
  const liftMethod = 'Every change is dated and read against a control group: the page\'s own clicks before and after, divided by what '
    + 'the site\'s OTHER pages did over the same two periods. The expected figure is modelled from that control group, not measured, and '
    + 'the 95% range carries the control group\'s own sampling error. A Google update inside the window moves the control group too — '
    + 'that is what the control group is for. A control group narrows the alternatives; it never proves a cause.';
  const lift = (o) => {
    const x = o || {};
    const cur = num(x.clicks), prev = num(x.prev_clicks), cc = num(x.control_clicks), cp = num(x.control_prev_clicks);
    const pagesN = Math.max(0, Math.round(num(x.control_pages)));
    const minEvents = x.min_events == null ? 20 : num(x.min_events);
    const minControl = x.min_control_events == null ? 40 : num(x.min_control_events);
    const minPages = x.min_control_pages == null ? 3 : num(x.min_control_pages);
    const minPct = x.min_pct == null ? 20 : num(x.min_pct);
    const per = String(x.period || 'the last 28 days against the 28 days before');
    const what = String(x.label || 'clicks');
    const ch = change(cur, prev, { min_events: minEvents, min_pct: 0 });
    const ctrl = change(cc, cp, { min_events: minControl, min_pct: 0 });
    const out = (state, note, extra) => Object.assign({ state, verdict: LIFT_LABEL[state] || state,
      clicks: cur, prev_clicks: prev, control_clicks: cc, control_prev_clicks: cp, control_pages: pagesN,
      expected: null, lift: null, lift_pct: null, ci: null, z: null, significant: false, change: ch, control_change: ctrl,
      basis: 'Search Console ' + what + ' for this page, ' + per + ' (' + prev + ' → ' + cur + '), against the site\'s other '
        + pagesN + ' page' + (pagesN === 1 ? '' : 's') + ' over the same two periods (' + cp + ' → ' + cc + '). ' + note }, extra || {});
    if (pagesN < minPages) return out('no_control', 'Fewer than ' + minPages + ' other pages of this site carried Search Console clicks, so there is no control group and no lift is claimed.');
    if (cp < minControl) return out('no_control', 'The rest of the site carried ' + cp + ' clicks in the earlier period, under the ' + minControl + ' this comparison needs for a baseline, so no lift is claimed.');
    if (prev <= 0) return out('no_before', 'The page had no clicks in the earlier period, so there is nothing to compare it with: this is a page new to Search Console, not an improved one.');
    if (cur <= 0) return out('no_after', 'The page has no clicks in the current period (it had ' + prev + '), so the ratio cannot be computed. That fall is reported on its own, never as a lift.');
    if ((cur + prev) < minEvents) return out('too_small', 'Only ' + (cur + prev) + ' clicks over both periods together, against the ' + minEvents + ' this comparison needs. No lift is claimed.');
    const ratio = cc / cp;
    const expected = Math.round(prev * ratio * 10) / 10;
    const d = Math.log(cur / prev) - Math.log(ratio);
    const se = Math.sqrt(1 / cur + 1 / prev + 1 / cc + 1 / cp);
    const zz = Math.round((d / se) * 100) / 100;
    const pctOf = (v) => Math.round((Math.exp(v) - 1) * 100);
    const liftPct = pctOf(d), ci = [pctOf(d - 1.96 * se), pctOf(d + 1.96 * se)];
    const sig = Math.abs(zz) >= 1.96;
    const state = sig ? (d > 0 ? 'helped' : 'hurt') : (Math.abs(liftPct) >= minPct ? 'watch' : 'no_difference');
    const rest = 'The rest of the site went ' + ctrl.text + ', so a page that had simply followed it would have about ' + expected
      + ' clicks; this page has ' + cur + '.';
    const size = (liftPct >= 0 ? 'up ' : 'down ') + Math.abs(liftPct) + '% against that expectation (95% range ' + ci[0] + '% to ' + ci[1] + '%, z ' + zz + ')';
    const note = rest + ' That is ' + size + '. '
      + (sig ? 'Outside 95% sampling noise.' : Math.abs(liftPct) >= minPct ? 'Inside 95% sampling noise, so it is something to watch and not yet a result.' : 'Inside 95% sampling noise and smaller than the ' + minPct + '% worth acting on.')
      + ' The expected figure is modelled from the control group, not measured.';
    return out(state, note, { expected, lift: Math.round((cur - expected) * 10) / 10, lift_pct: liftPct, ci, z: zz, significant: sig });
  };
  return { z, band, change, position, decay, tested, updatesIn, updateNote, UPDATES, lift, LIFT_LABEL, liftMethod };
})();
// ---- the daily key-page watch and Google's view of those pages (G11 + G25, 2026-10-13; system review FIX_PLAN.md) ----
// G11: a monthly audit cannot see a page that went noindex on the 3rd. Every day the key pages are fetched raw and cheaply (one plain GET
// each, no JavaScript, no paid API) and compared with what we stored: HTTP status, a redirect that appeared, `noindex`, the canonical, the
// title - plus a hash of robots.txt per site. A change that matters raises an alert the same day; an unchanged page raises none.
// G11's second half: when somebody presses "I fixed this" in the app on an audit finding, that one finding is re-checked on these pages
// within a day instead of waiting for the next monthly audit (PW.recheck).
// G25: Search Console's URL Inspection API says what *Google* thinks of a page - indexed or not, which canonical it chose, when it last
// crawled it, mobile usability and rich results. Its quota is 2,000 queries a day and 600 a minute per property, so the pages rotate
// (never inspected first, then the oldest inspection) and whatever the budget does not reach is reported as "not checked", never as fine.
const PW = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  // the n8n Code sandbox has no URL constructor (live finding 2026-10-02), so hosts and paths are read with regexes
  const hostOf = (u) => { const m = S(u).match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase() : ''; };
  const bare = (h) => S(h).toLowerCase().replace(/^www\./, '');
  const pathOf = (u) => { const p = S(u).replace(/^https?:\/\/[^\/]*/i, '').replace(/#.*$/, ''); return p || '/'; };
  // host-agnostic identity of a URL: crawls, sitemaps and canonicals disagree about www and the trailing slash
  const ukey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/$/, '') || S(u).toLowerCase();
  const same = (a, b) => !!a && !!b && ukey(a) === ukey(b);
  // >>> LOCALE RULE (CR17-FX-INDEX, review R1 M4): ONE text in _index_kit.js, _page_watch.js and _moves.js (build_v4.py section 194 checks they are the
  // same). A same-site redirect that only adds a language / country prefix (/x -> /ae/x, / -> /en/), or sends a deep page to a bare locale root,
  // answers where OUR server sits (Doha), not what Google's crawler sees: never a move, never a cause.
  const localeRedirect = (from, to) => {
    const LOC = /^\/[a-z]{2}(?:[-_][a-z]{2,4})?(?=\/|$)/i;
    const pa = (u) => String(u == null ? '' : u).trim().replace(/^https?:\/\/[^\/?#]*/i, '').replace(/[?#].*$/, '') || '/';
    const f = pa(from), t = pa(to);
    if (!LOC.test(t) || LOC.test(f)) return false;
    if ((t.replace(LOC, '') || '/').replace(/\/+$/, '').toLowerCase() === f.replace(/\/+$/, '').toLowerCase()) return true;
    return /^\/[a-z]{2}(?:[-_][a-z]{2,4})?\/?$/i.test(t) && f !== '/';
  };
  // <<< LOCALE RULE
  // the shared entity decoder, inlined (v5/code/_entities.js; build section 122 asserts the two stay identical): named, decimal and hex, one pass
  const entDecode = /*__ENT_BEGIN__*/(() => {
  const N = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·', laquo: '«', raquo: '»', euro: '€', pound: '£', deg: '°' };
  return (s) => String(s == null ? '' : s).replace(/&(?:#[xX]([0-9a-fA-F]+)|#(\d+)|([a-zA-Z][a-zA-Z0-9]*));/g, (m, h, d, n) => {
    if (h !== undefined || d !== undefined) { const cp = h !== undefined ? parseInt(h, 16) : Number(d); if (cp === 160) return ' '; try { return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m; } catch (e) { return m; } }
    const k = n.toLowerCase(); return Object.prototype.hasOwnProperty.call(N, k) ? N[k] : m;
  });
})()/*__ENT_END__*/;
  const strip = (s) => entDecode(S(s).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

  // ---- a small, stable fingerprint (FNV-1a, 32 bit): no crypto module is available in the sandbox ----
  const hash = (text) => {
    const t = S(text); let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  };

  // ---- what one raw fetch tells us about a page ----
  // `res` is an n8n HTTP Request answer with fullResponse + responseFormat text (so the body is under `data`, not `body`) and redirects NOT
  // followed: a key page that starts redirecting is itself a change worth knowing about.
  const signals = (res) => {
    const r = res || {};
    const status = n0(r.statusCode ?? r.status);
    const headers = r.headers || {};
    const hdr = (name) => { const k = Object.keys(headers).find(x => x.toLowerCase() === name); return k ? S(Array.isArray(headers[k]) ? headers[k].join(', ') : headers[k]) : ''; };
    const body = S(r.body ?? r.data);
    const failed = !status && (r.error || !body);
    if (failed) return { ok: false, error: S((r.error && (r.error.message || r.error.description)) || r.error || 'no answer').slice(0, 200), status: 0 };
    const xrobots = hdr('x-robots-tag');
    const head = body.slice(0, 200000);
    const metas = head.match(/<meta\b[^>]*>/gi) || [];
    const metaOf = (name) => {
      for (const m of metas) {
        if (!new RegExp('\\b(?:name|property)\\s*=\\s*["\']?' + name + '["\']?', 'i').test(m)) continue;
        const c = m.match(/\bcontent\s*=\s*"([^"]*)"/i) || m.match(/\bcontent\s*=\s*'([^']*)'/i) || m.match(/\bcontent\s*=\s*([^\s>]+)/i);
        if (c) return S(c[1]);
      }
      return '';
    };
    const robotsMeta = metaOf('robots') || metaOf('googlebot');
    const noindex = /\bnone\b|\bnoindex\b/i.test(robotsMeta) || /\bnone\b|\bnoindex\b/i.test(xrobots);
    const titles = (head.match(/<title[^>]*>[\s\S]*?<\/title>/gi) || []).map(t => strip(t.replace(/<\/?title[^>]*>/gi, '')));
    const canonRe = /<link\b[^>]*\brel\s*=\s*["']?canonical["']?[^>]*>/gi;
    const canons = (head.match(canonRe) || []).map(l => { const h = l.match(/\bhref\s*=\s*"([^"]*)"/i) || l.match(/\bhref\s*=\s*'([^']*)'/i); return h ? S(h[1]) : ''; }).filter(Boolean);
    const h1s = (body.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi) || []).map(x => strip(x).slice(0, 200)).filter(Boolean);
    return {
      ok: true, status,
      location: status >= 300 && status < 400 ? S(hdr('location')).slice(0, 500) : '',
      noindex, noindex_source: noindex ? (/\bnone\b|\bnoindex\b/i.test(robotsMeta) ? 'meta robots' : 'X-Robots-Tag header') : '',
      robots_meta: robotsMeta.slice(0, 120), canonical: (canons[0] || '').slice(0, 500), canonicals: canons.length,
      title: (titles[0] || '').slice(0, 300), titles: titles.length, description: metaOf('description').slice(0, 400),
      h1: (h1s[0] || ''), h1s: h1s.length, bytes: body.length, error: '',
    };
  };

  // ---- robots.txt: a state machine that follows what Google does (client report 2026-11-17, devaicon.com F5; build section 194) ----
  // Google's robots.txt rules (developers.google.com/search/docs/crawling-indexing/robots/robots_txt): 2xx is read as served; 3xx is followed
  // up to five hops and an unresolved chain counts as a 404; 4xx (except 429) means "no robots.txt": Google crawls everything; 5xx and 429
  // mean Google stops crawling for 12 hours, then uses its last copy for up to 30 days; an HTML page served as robots.txt is parsed for rules
  // and the rest ignored. The watch used to hash whatever came back: devaicon's 404 page (20 KB of Next.js HTML) became "2,085 characters of
  // rules" and a High alert, and every new deploy id in that page raised it again. Now: a state (ok / missing / unreachable / html), the
  // PARSED rules (groups, allow / disallow lines, sitemap lines) compared as rules, and a severity that says what Google will do.
  const ROBOTS_V = 2;   // the fingerprint below is of the parsed rules; a stored fingerprint of another version is a baseline, never a change
  const robotsParse = (text) => {
    const groups = []; const sitemaps = []; let cur = null; let lastUA = false;
    for (const raw of S(text).replace(/\r/g, '').split('\n')) {
      const line = raw.replace(/#.*$/, '').trim(); if (!line) continue;
      const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) { lastUA = false; continue; }
      const field = m[1].toLowerCase(), value = S(m[2]);
      if (field === 'user-agent') { if (!cur || !lastUA) { cur = { agents: [], lines: [] }; groups.push(cur); } cur.agents.push(value.toLowerCase()); lastUA = true; continue; }
      lastUA = false;
      if (field === 'sitemap') { if (value) sitemaps.push(value); continue; }
      if (field !== 'disallow' && field !== 'allow') continue;
      if (!cur) { cur = { agents: ['*'], lines: [] }; groups.push(cur); }
      cur.lines.push({ allow: field === 'allow', path: value });
    }
    // which groups apply to Googlebot: its own group wins over `*`, and groups naming the same agent are merged (as Google's parser does)
    const forGoogle = groups.filter(g => g.agents.includes('googlebot'));
    const applies = (forGoogle.length ? forGoogle : groups.filter(g => g.agents.includes('*'))).flatMap(g => g.lines);
    const text2 = groups.map(g => 'user-agent: ' + g.agents.join(', ') + (g.lines.length ? '\n' + g.lines.map(l => (l.allow ? 'allow: ' : 'disallow: ') + l.path).join('\n') : '')).join('\n')
      + (sitemaps.length ? (groups.length ? '\n' : '') + sitemaps.map(x => 'sitemap: ' + x).join('\n') : '');
    // one line per rule, with the agents it is for: what a diff compares (a reordered file or a comment changes nothing)
    const facts = [...new Set(groups.flatMap(g => g.lines.map(l => (l.allow ? 'Allow: ' : 'Disallow: ') + (l.path || '(empty)') + ' for ' + g.agents.map(a => a === '*' ? 'every crawler' : a === 'googlebot' ? 'Googlebot' : a).join(', ')))
      .concat(sitemaps.map(x => 'Sitemap: ' + x)))];
    return { groups, sitemaps, applies, text: text2, facts, google_group: forGoogle.length ? 'googlebot' : '*' };
  };
  const isHtml = (ctype, text) => /text\/html|application\/xhtml/i.test(S(ctype)) || /^\s*(?:<!doctype html|<html[\s>]|<head[\s>])/i.test(S(text).slice(0, 400));
  const robotsRead = (res) => {
    const r = res || {}; const status = n0(r.statusCode ?? r.status); const text = S(r.body ?? r.data);
    const headers = r.headers || {};
    const ctype = S((Object.keys(headers).find(k => k.toLowerCase() === 'content-type') && headers[Object.keys(headers).find(k => k.toLowerCase() === 'content-type')]) || '');
    const errText = S((r.error && (r.error.message || r.error.description)) || r.error || '');
    const none = { groups: [], sitemaps: [], applies: [], text: '', facts: [] };
    const out = (state, p, extra) => ({ ok: true, state, status, hash: state === 'ok' || state === 'html' ? hash(p.text) : '', v: ROBOTS_V, length: p.text.length,
      rules: p.applies, groups: p.groups.slice(0, 30), sitemaps: p.sitemaps.slice(0, 20), text: p.text.slice(0, 1500), facts: p.facts.slice(0, 60), content_type: ctype.slice(0, 80),
      blocks: (url) => {
        if ((state !== 'ok' && state !== 'html') || !p.applies.length) return null;   // no file, or nothing that applies: nothing is blocked by it
        const path = pathOf(url);
        let best = null;
        for (const l of p.applies) {
          if (!l.path) continue;                                              // `Disallow:` with no path allows everything
          const pat = l.path.replace(/\*+/g, '*');
          const rx = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
          if (!rx.test(path)) continue;
          if (!best || l.path.length > best.path.length || (l.path.length === best.path.length && l.allow)) best = l;   // longest rule wins, Allow wins a tie
        }
        return best ? !best.allow : false;
      }, error: '', ...(extra || {}) });
    if (!status) {
      // a chain longer than Google's five hops is treated as a 404 by Google: "missing", not "could not be read"
      if (/redirect/i.test(errText)) return out('missing', none, { reason: 'redirect_chain', status: 0 });
      return { ok: false, state: 'not_read', status: 0, error: (errText || 'no answer').slice(0, 200), hash: '', rules: [], groups: [], sitemaps: [], text: '', facts: [], v: ROBOTS_V };
    }
    if (status >= 300 && status < 400) return { ...out('unresolved', none), ok: false, location: S((Object.keys(headers).find(k => k.toLowerCase() === 'location') && headers[Object.keys(headers).find(k => k.toLowerCase() === 'location')]) || ''), error: 'robots.txt redirects (' + status + ')' };
    if (status === 429 || status >= 500) return out('unreachable', none);
    if (status >= 400) return out('missing', none);
    if (isHtml(ctype, text)) return out('html', robotsParse(text));
    return out('ok', robotsParse(text));
  };
  const BAD_ROBOTS = ['missing', 'unreachable', 'html'];
  const prevRobots = (prev) => {
    if (typeof prev === 'string') return prev ? { v: ROBOTS_V, hash: prev, state: 'ok', text: '', facts: null } : {};
    const p = prev || {};
    const st = S(p.state) || (n0(p.status) >= 200 && n0(p.status) < 300 ? 'ok' : n0(p.status) === 429 || n0(p.status) >= 500 ? 'unreachable' : n0(p.status) >= 400 ? 'missing' : '');
    return { v: n0(p.v), hash: S(p.hash), state: st, text: S(p.text), facts: Array.isArray(p.facts) ? p.facts : null, last_good_hash: S(p.last_good_hash), last_good_at: S(p.last_good_at),
      last_good_text: S(p.last_good_text), bad_runs: n0(p.bad_runs) };
  };
  const disallowsOf = (text) => [...new Set(S(text).split('\n').filter(l => /^disallow: \S/.test(l)).map(l => l.slice(10).trim()))];
  // the whole site closed to Google, or to every crawler (`*` covers Bing and the AI search fetchers too)
  const rootBlock = (robots) => (robots.groups || []).some(g => (g.agents || []).some(a => a === '*' || a === 'googlebot') && (g.lines || []).some(l => !l.allow && l.path === '/'))
    || (robots.rules || []).some(l => !l.allow && l.path === '/');
  /**
   * The site's robots.txt as a change of its own. prev: the stored reading (seo_cache `watch:<site>`: v, hash, state, text, facts, last good
   * copy, bad_runs) or, in the older form, only a fingerprint string; robots: robotsRead() of today; o.newly_blocked: key pages the new rules
   * block that were crawlable before. -> null (nothing to say) or { code, severity, label, text, from, to, state }
   */
  const robotsChange = (prev, robots, o) => {
    const opts = o || {};
    if (!robots || robots.ok === false) return null;                       // not read, or a redirect we could not follow: no claim at all
    const P = prevRobots(prev); const now = S(robots.state) || 'ok';
    const mk = (code, severity, text) => ({ code, severity, label: CODES[code].label, text, from: P.hash || P.state, to: S(robots.hash) || now, state: now });
    if (!P.state && !P.hash) return null;                                   // the first reading is a baseline
    const legacy = P.v !== ROBOTS_V;                                          // a fingerprint of the old kind: the state compares, the rules do not
    const rulesLine = (txt) => { const d = disallowsOf(txt); return d.length ? ' (' + d.slice(0, 4).map(x => 'Disallow ' + x).join(', ') + (d.length > 4 ? ', and ' + (d.length - 4) + ' more' : '') + ')' : ''; };
    const prevText = P.text || P.last_good_text;
    if (now === 'missing') {
      if (P.state === 'missing') return null;
      const blockedNothing = !legacy && P.state === 'ok' && !disallowsOf(prevText).length;
      return mk('robots_missing', blockedNothing ? 'low' : 'medium', 'robots.txt is missing' + (robots.reason === 'redirect_chain' ? ' (it redirects more than five times, which Google treats as missing)' : ' (it answers ' + robots.status + ')')
        + '. Google then crawls everything: nothing is blocked, but your rules' + rulesLine(prevText) + ' and the Sitemap line no longer apply. Put the file back if this was not on purpose.');
    }
    if (now === 'unreachable') {
      if (P.state === 'unreachable') return P.bad_runs === 1
        ? mk('robots_unreachable', 'critical', 'robots.txt still answers ' + robots.status + ' (second check in a row). Google has paused crawling your site and uses its last copy of the file; fix the server so robots.txt answers again.')
        : null;
      return mk('robots_unreachable', 'high', 'robots.txt answers ' + robots.status + ' (a server error). While this lasts Google stops crawling your site for up to 12 hours, then uses its last copy of the file for up to 30 days. Check the server or the CDN in front of it.');
    }
    if (now === 'html') {
      if (P.state === 'html') return null;
      return mk('robots_html', 'medium', 'robots.txt answers a web page instead of a rules file. Google tries to read rules from it and ignores the rest, so your rules' + rulesLine(prevText) + ' may no longer apply. Serve the plain text file at /robots.txt.');
    }
    // now === 'ok'
    if (BAD_ROBOTS.includes(P.state)) {
      const same = P.last_good_hash && P.last_good_hash === S(robots.hash);
      if (!same && P.last_good_hash && rootBlock(robots)) return mk('robots_changed', 'high', 'robots.txt is back, but it now closes the whole site to crawlers (Disallow: /). Remove that line unless you mean to leave search.');
      return mk('robots_back', 'info', 'robots.txt is back' + (same ? ' with the same rules as on ' + (S(P.last_good_at).slice(0, 10) || 'the last good check') + '.' : P.last_good_hash ? ' with rules that differ from the last good copy: read it once.' : '.'));
    }
    if (legacy || !P.hash || P.hash === S(robots.hash)) return null;
    // a real change of the rules: say which rules, and how much it matters for Google
    const was = P.facts ? new Set(P.facts) : null; const isNow = new Set(robots.facts || []);
    const added = was ? [...isNow].filter(x => !was.has(x)) : []; const removed = was ? [...was].filter(x => !isNow.has(x)) : [];
    const blocked = (opts.newly_blocked || []).filter(Boolean);
    const severity = (blocked.length || rootBlock(robots)) ? 'high' : 'medium';
    const diff = (added.length ? ' Added: ' + added.slice(0, 5).join('; ') + (added.length > 5 ? '; and ' + (added.length - 5) + ' more' : '') + '.' : '')
      + (removed.length ? ' Removed: ' + removed.slice(0, 5).join('; ') + (removed.length > 5 ? '; and ' + (removed.length - 5) + ' more' : '') + '.' : '');
    return mk('robots_changed', severity, 'robots.txt changed.' + (diff || ' Its rules are different from the last check.')
      + (blocked.length ? ' It now stops Google crawling ' + blocked.length + ' of your key pages: ' + blocked.slice(0, 3).map(pathOf).join(', ') + (blocked.length > 3 ? ', and more' : '') + '.' : '')
      + (rootBlock(robots) && !blocked.length ? ' It closes the whole site to crawlers (Disallow: /), so Google and the AI search tools stop reading it.' : ''));
  };

  // ---- a page that started redirecting: where does it land? (build section 194) ----
  // Google: a 301 / 308 tells the indexing pipeline the target should be canonical (the old address's place moves to the new one); a 302 / 307
  // does not, and keeps the old address in search (developers.google.com/search/docs/crawling-indexing/301-redirects). So a permanent move to
  // a working page of the same site is good news (Info), a temporary one is Medium, and a redirect to a broken, unindexable or foreign page,
  // or a deep page sent to the home page (a soft 404 for Google), is High or Critical. `hop` is the target read with the redirect followed.
  const absUrl = (location, base) => {
    const l = S(location); if (!l) return '';
    if (/^https?:\/\//i.test(l)) return l;
    const origin = (S(base).match(/^(https?:\/\/[^\/?#]+)/i) || [])[1] || ''; if (!origin) return '';
    if (/^\/\//.test(l)) return (S(base).match(/^(https?:)/i) || ['', 'https:'])[1] + l;
    if (l.charAt(0) === '/') return origin + l;
    return origin + (pathOf(base).replace(/[^\/]*$/, '') || '/') + l;
  };
  const redirectVerdict = (x) => {
    const o = x || {}; const status = n0(o.status); const from = S(o.url); const to = absUrl(o.location, from);
    const hop = o.hop || null; const permanent = status === 301 || status === 308;
    const where = to ? pathOf(to) : '';
    const v = (verdict, code, severity, text) => ({ verdict, code, severity, label: CODES[code].label, text, to });
    if (!to) return v('broken', 'page_redirect_bad', 'high', 'The page now redirects (' + status + ') but does not say where to, so visitors and Google land nowhere.');
    if (bare(hostOf(to)) !== bare(hostOf(from))) return v('offsite', 'page_redirect_bad', 'high', 'The page now sends visitors to another website (' + to + '). Google drops it from your site\'s results; if this is not on purpose, remove the redirect.');
    // CR17-FX-INDEX (M4): a language / country redirect for our server's location is not a move and not a problem we can judge
    if (localeRedirect(from, to)) return v('locale', 'page_locale', 'info', 'The page sends our reader to ' + where + ', a language or country version for where our server is. Google crawls from elsewhere and may not get this redirect, so the page is not treated as moved.');
    if (pathOf(from).replace(/\/+$/, '') !== '' && where.replace(/\/+$/, '') === '') return v('home', 'page_redirect_bad', 'high', 'The page now sends visitors to your home page. Google treats a page sent to the home page like a page that is gone, so its place in search is lost. Redirect it to the page that replaced it, or keep it.');
    const hostOnly = ukey(to) === ukey(from);
    if (!hop || hop.ok === false) {
      if (hop && /redirect/i.test(S(hop.error))) return v('loop', 'page_redirect_bad', 'high', 'The page now redirects (' + status + ' to ' + where + ') and the redirects never end in a page (more than five hops or a loop).');
      return v('unread', 'page_redirects', 'medium', 'The page now redirects (' + status + ' to ' + where + '). The new address could not be read today; we check it again with the next watch.');
    }
    const hs = n0(hop.status);
    if (hs >= 400 && hs < 500) return v('gone', 'page_redirect_bad', 'critical', 'The page now redirects to ' + where + ', which is gone (' + hs + '): visitors and Google land on an error page.');
    if (hs >= 500) return v('error', 'page_redirect_bad', 'high', 'The page now redirects to ' + where + ', which answers a server error (' + hs + ').');
    if (hs >= 300) return v('loop', 'page_redirect_bad', 'high', 'The page now redirects to ' + where + ', which redirects again too many times.');
    if (hop.noindex) return v('noindex', 'page_redirect_bad', 'high', 'The page now redirects to ' + where + ', which asks search engines not to index it, so neither address can be found in Google.');
    const canonOk = !S(hop.canonical) || ukey(hop.canonical) === ukey(to);
    if (!permanent) return v('temporary', 'page_redirects', 'medium', 'The page now redirects temporarily (' + status + ') to ' + where + '. Google keeps the old address in search while a redirect is temporary; use a permanent (301) redirect if the move is final.');
    if (!canonOk) return v('canonical_elsewhere', 'page_redirects', 'medium', 'The page moved permanently to ' + where + ', but that page names ' + S(hop.canonical) + ' as its main version, so Google may show neither. Point the redirect at the main version.');
    if (hostOnly) return v('moved', 'page_moved', 'info', 'The page now opens at ' + to + ', the same page on your main address. Nothing to do.');
    return v('moved', 'page_moved', 'info', 'The page moved permanently to ' + where + ', which works' + (o.expected ? '. This is the redirect your Steps on your website asked for' : '')
      + '. Google moves the old address\'s place in search to the new one. We watch the new address from now on.');
  };

  /**
   * CR17-FX-INDEX (review R1 L3): a moved address read again (once a week) no longer redirects permanently to the page it moved to. The move is
   * cleared (the address is watched again); our rows stay on the new address, said here so a person decides. -> one change (Low).
   */
  const moveUndone = (url, movedTo, status, redirectTo) => {
    const st = n0(status); const now = (st === 301 || st === 308) && S(redirectTo) ? 'it now redirects to ' + pathOf(redirectTo)
      : st >= 300 && st < 400 ? 'it now redirects temporarily (' + st + ')' + (S(redirectTo) ? ' to ' + pathOf(redirectTo) : '') : 'it answers ' + st;
    return { code: 'move_undone', severity: 'low', label: CODES.move_undone.label, from: S(movedTo), to: st + (S(redirectTo) ? ' ' + S(redirectTo) : ''),
      text: 'This address no longer redirects permanently to ' + pathOf(movedTo) + ': ' + now + '. We watch it again from the next check. Your keyword ladder, published pages and AI questions still use ' + pathOf(movedTo) + '.' };
  };

  // ---- what changed since the stored reading, and how loudly to say it ----
  // `prev` is the stored seo_page_watch row (or null for a page nobody has watched yet), `now` the signals of this run.
  // Build section 194: the severity is what Google does with the change, not the fact that something changed - a permanent move to a working
  // page and a canonical that now names the page itself are fixes (Info), a changed title is Low (Info when it is a page we just published).
  const CODES = {
    page_gone: { severity: 'critical', label: 'page gone' },
    page_error: { severity: 'critical', label: 'server error' },
    noindex_added: { severity: 'critical', label: 'noindex added' },
    robots_blocked: { severity: 'critical', label: 'blocked by robots.txt' },
    page_redirects: { severity: 'medium', label: 'page now redirects' },
    page_redirect_bad: { severity: 'high', label: 'redirects to a page that does not work' },
    page_moved: { severity: 'info', label: 'page moved' },
    page_locale: { severity: 'info', label: 'language or country redirect' },
    move_undone: { severity: 'low', label: 'redirect removed' },
    canonical_moved: { severity: 'high', label: 'canonical moved' },
    canonical_removed: { severity: 'low', label: 'canonical removed' },
    canonical_fixed: { severity: 'info', label: 'canonical points at the page itself' },
    robots_changed: { severity: 'medium', label: 'robots.txt changed' },
    robots_missing: { severity: 'medium', label: 'robots.txt missing' },
    robots_unreachable: { severity: 'high', label: 'robots.txt unreachable' },
    robots_html: { severity: 'medium', label: 'robots.txt is a web page' },
    robots_back: { severity: 'info', label: 'robots.txt is back' },
    title_changed: { severity: 'low', label: 'title changed' },
    page_back: { severity: 'info', label: 'page answers again' },
    noindex_removed: { severity: 'info', label: 'noindex gone' },
  };
  const compare = (prev, now, o) => {
    const opts = o || {}; const out = [];
    const add = (code, text, from, to, sev) => out.push({ code, severity: sev || CODES[code].severity, label: CODES[code].label, text, from: S(from), to: S(to) });
    if (!now || now.ok === false) return out;                                 // a failed fetch is "not checked", never a change
    const first = !prev || !S(prev.checked_at);
    const was = prev || {};
    const wasStatus = n0(was.status), nowStatus = n0(now.status);
    const url = S(opts.url);
    if (!first) {
      if (wasStatus >= 200 && wasStatus < 400 && nowStatus >= 500) add('page_error', 'The page answers ' + nowStatus + ' (it answered ' + wasStatus + ' before)', wasStatus, nowStatus);
      else if (wasStatus >= 200 && wasStatus < 400 && nowStatus >= 400) add('page_gone', 'The page is gone: it answers ' + nowStatus + ' (it answered ' + wasStatus + ' before)', wasStatus, nowStatus);
      else if (wasStatus >= 400 && nowStatus >= 200 && nowStatus < 300) add('page_back', 'The page answers ' + nowStatus + ' again (it answered ' + wasStatus + ' before)', wasStatus, nowStatus);
      if (nowStatus >= 300 && nowStatus < 400 && !(wasStatus >= 300 && wasStatus < 400)) {
        const rv = opts.redirect || null;   // the verdict on where it lands (Watch Compare reads the target); without it: Medium, said as such
        if (rv) add(rv.code, rv.text, wasStatus, nowStatus + ' ' + S(now.location), rv.severity);
        else add('page_redirects', 'The page now redirects (' + nowStatus + ' to ' + (S(now.location) || 'an address it does not name') + '). Where it lands was not checked in this run.', wasStatus, nowStatus + ' ' + S(now.location));
      } else if (nowStatus >= 300 && nowStatus < 400 && opts.redirect) {
        // CR17-FX-INDEX (review R1 M1): a page that keeps redirecting is judged again every day by where it lands. When today's verdict differs
        // from the stored one (seo_page_watch.redirect_verdict; '' on rows before this fix = a baseline, nothing said), the change is raised:
        // a target that broke after a move (moved -> gone) is Critical the same day, a temporary redirect whose target is gone gets louder.
        // An unread target ('unread') says nothing; a target that works again closes the open alert in the lifecycle (present() is false).
        const rv = opts.redirect; const pv = S(was.redirect_verdict);
        if (pv && rv.verdict !== 'unread' && rv.verdict !== pv && rv.verdict !== 'moved' && rv.verdict !== 'locale') add(rv.code, rv.text, wasStatus + ' ' + pv, nowStatus + ' ' + S(now.location), rv.severity);
      }
      if (now.noindex && !was.noindex) add('noindex_added', 'The page tells search engines not to index it (' + S(now.noindex_source) + ': "' + S(now.robots_meta || 'noindex') + '")', '', S(now.noindex_source));
      if (!now.noindex && was.noindex) add('noindex_removed', 'The page no longer tells search engines to leave it out', S(was.noindex_source), '');
      // the title and the canonical are only compared between two readings of a page that was answering: the title of yesterday's 404
      // ("Not found") is not a baseline, so a page that comes back is "answers again", never "the title changed".
      const wasOk = wasStatus >= 200 && wasStatus < 300;
      if (wasOk && nowStatus >= 200 && nowStatus < 300) {
        const selfNow = S(now.canonical) && same(now.canonical, url || now.url || '');
        const selfWas = S(was.canonical) && same(was.canonical, url || was.url || '');
        if (S(was.canonical) && !S(now.canonical)) {
          if (selfWas) add('canonical_removed', 'The canonical tag is gone (it pointed at the page itself). Google usually still treats the page as its own main version; put the tag back to be sure.', S(was.canonical), '');
          else add('canonical_fixed', 'The canonical tag that pointed at ' + S(was.canonical) + ' is gone, so Google can index this page under its own address again.', S(was.canonical), '');
        } else if (S(now.canonical) && S(was.canonical) && !same(now.canonical, was.canonical)) {
          if (selfNow) add('canonical_fixed', 'The canonical now points at the page itself (it pointed at ' + S(was.canonical) + '). That is right: Google can index this page under its own address.', S(was.canonical), S(now.canonical));
          else add('canonical_moved', 'The canonical now points at ' + S(now.canonical) + ' (it pointed at ' + S(was.canonical) + '), so Google is asked to show that page instead of this one.', S(was.canonical), S(now.canonical));
        }
        if (S(was.title) && S(now.title) && S(was.title) !== S(now.title)) {
          if (opts.own_title) add('title_changed', 'Your new title is live: "' + S(now.title) + '" (it was "' + S(was.title) + '").', S(was.title), S(now.title), 'info');
          else add('title_changed', 'The title changed to "' + S(now.title) + '" (it was "' + S(was.title) + '").', S(was.title), S(now.title));
        }
      }
    }
    // a page we are seeing for the first time is a baseline, never a change — that includes one robots.txt already blocked before we looked
    if (!first && opts.robots_blocked === true && opts.robots_blocked_before !== true) add('robots_blocked', 'robots.txt now stops Google crawling ' + (url || 'this page'), '', 'disallowed');
    return out;
  };
  const state = (changes, now) => (!now || now.ok === false) ? 'not_checked' : ((changes || []).some(c => c.severity !== 'info') ? 'changed' : 'ok');
  const worst = (changes) => { const order = ['critical', 'high', 'medium', 'low', 'info']; return (changes || []).map(c => c.severity).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] || ''; };

  // ---- the alert lifecycle (build section 194; Conductor's model: one incident per condition, closed when the condition is gone) ----
  // Every alert names its condition: the site, the page (or robots.txt) and the family of the change. While the condition lasts there is ONE
  // open alert (last_seen_at, count), never a new row a day; when the watch reads the page and the condition is gone the alert is resolved
  // with the sentence that says why (resolved_at, resolution). A change that is good news (a page moved to a working address, a canonical
  // that now names the page) is recorded resolved at once: nothing is left for the client to do. Rows written before section 194 carry no
  // condition key; it is read back from their message id (watch:<site>:<code>:<page hash>:<day>).
  const FAMILY = { page_gone: 'status', page_error: 'status', page_back: 'status', noindex_added: 'noindex', noindex_removed: 'noindex', robots_blocked: 'robots_blocked',
    page_redirects: 'redirect', page_redirect_bad: 'redirect', page_moved: 'redirect', page_locale: 'redirect', canonical_moved: 'canonical', canonical_removed: 'canonical_tag', canonical_fixed: 'canonical',
    title_changed: 'title', move_undone: 'move', robots_missing: 'robots_state', robots_unreachable: 'robots_state', robots_html: 'robots_state', robots_back: 'robots_state', robots_changed: 'robots_rules' };
  // the codes that close their family's open alert instead of opening one
  const CLOSES = { page_back: true, noindex_removed: true, page_moved: true, canonical_fixed: true, robots_back: true };
  const conditionKey = (site_id, code, page) => 'watch:' + S(site_id) + ':' + (FAMILY[code] || code) + ':' + hash(ukey(page));
  /** The condition of a stored alert row: its own key, or read back from a message id written before section 194. */
  const conditionOf = (row) => {
    const r = row || {};
    if (S(r.condition_key)) {
      const m = S(r.condition_key).match(/^watch:(.+):([a-z_]+):([0-9a-f]{8})$/); if (!m) return null;
      // CR17-FX-INDEX (L1): a "canonical removed" row stored under the shared canonical family (its message id names the code) is its own condition
      if (m[2] === 'canonical' && /^watch:.+:canonical_removed:[0-9a-f]{8}:/.test(S(r.message_id))) return { key: 'watch:' + m[1] + ':canonical_tag:' + m[3], site_id: m[1], family: 'canonical_tag', page_hash: m[3] };
      return { key: S(r.condition_key), site_id: m[1], family: m[2], page_hash: m[3] };
    }
    const m = S(r.message_id).match(/^watch:(.+):([a-z_]+):([0-9a-f]{8}):\d{4}-\d\d-\d\d$/);
    if (!m || m[2] === 'recheck') return null;
    const family = FAMILY[m[2]] || m[2];
    return { key: 'watch:' + m[1] + ':' + family + ':' + m[3], site_id: m[1], family, page_hash: m[3], legacy: true, code: m[2] };
  };
  const isOpenRow = (r) => S((r || {}).status || 'new') !== 'resolved' && !S((r || {}).resolved_at);
  /** Is the condition of `family` still true of a page read today? null = this family cannot be judged from one reading (an event). */
  const present = (family, p, ctx) => {
    if (!p || p.ok === false) return null;
    const st = n0(p.status);
    if (family === 'status') return st >= 400;
    if (family === 'noindex') return !!p.noindex;
    // CR17-FX-INDEX (review R1 M2): robots.txt not read today or unreachable (Google keeps its last copy) cannot judge a block: unknown, kept open
    if (family === 'robots_blocked') return p.robots_blocked === true ? true : p.robots_blocked === false ? false : null;
    if (family === 'redirect') return st >= 300 && st < 400 && S((ctx || {}).verdict) !== 'moved' && S((ctx || {}).verdict) !== 'locale';
    if (family === 'canonical') return st >= 200 && st < 300 && !!S(p.canonical) && !same(p.canonical, p.url);
    // CR17-FX-INDEX (review R1 L1): "canonical removed" lasts while the page has no canonical tag
    if (family === 'canonical_tag') return st >= 200 && st < 300 ? !S(p.canonical) : null;
    // CR17-FX-INDEX (L3): a removed redirect is a notice until the address redirects permanently again
    if (family === 'move') return (st === 301 || st === 308) ? false : null;
    return null;   // title / robots rules: events, open until somebody marks them seen
  };
  const RESOLVED_TEXT = {
    status: (p) => n0(p.status) >= 300 && n0(p.status) < 400 ? 'The address no longer answers with an error: it now redirects (' + n0(p.status) + ').' : 'The page answers ' + n0(p.status) + ' again.',
    noindex: () => 'The page no longer asks search engines to leave it out.',
    robots_blocked: () => 'robots.txt no longer blocks this page.',
    redirect: (p, ctx) => n0(p.status) >= 200 && n0(p.status) < 300 ? 'The page answers at its own address again.'
      : S((ctx || {}).verdict) === 'locale' ? 'The redirect is a language or country version for where our server is, not a move.'
      : 'The page now moves permanently to ' + pathOf((ctx || {}).to || p.location) + ', which works.',
    canonical: () => 'The canonical now points at the page itself.',
    move: () => 'The address redirects permanently again.',
    canonical_tag: (p) => 'The canonical tag is back' + (same(p.canonical, p.url) ? ', pointing at the page itself.' : ', and it names ' + S(p.canonical) + ' as the main version.'),
  };
  /**
   * One run's alert rows for one site. o: { site_id, domain, now, changes, pages (Watch Compare page states with `verdict` / `moved_to`),
   * robots (today's robots state), open (stored alert rows of this site), moved ([{ from, to }] addresses the watch stopped reading because
   * they moved), ran_late (sentence or '') }. -> { rows (exact seo_console_alerts columns), resolved, updated, opened }
   */
  const lifecycle = (o) => {
    const x = o || {}; const nowIso = S(x.now) || new Date().toISOString(); const day = nowIso.slice(0, 10);
    const site_id = S(x.site_id), domain = S(x.domain);
    const openRows = (x.open || []).filter(r => r && isOpenRow(r) && S(r.source || 'page_watch') === 'page_watch');
    const byKey = new Map();
    // TR28-F L23 (techand.ai, alert of 2026-11-03): rows written before section 194 can hold one condition twice; closing it closes them all
    for (const r of openRows) { const c = conditionOf(r); if (!c || c.site_id !== site_id) continue; if (!byKey.has(c.key)) byKey.set(c.key, { row: r, c, more: [] }); else byKey.get(c.key).more.push(r); }
    const pageByHash = new Map((x.pages || []).filter(p => p && p.ok !== false && S(p.url)).map(p => [hash(ukey(p.url)), p]));
    const movedByHash = new Map((x.moved || []).filter(m => m && S(m.from)).map(m => [hash(ukey(m.from)), m]));
    const rows = []; const out = { rows, resolved: 0, updated: 0, opened: 0 };
    const late = S(x.ran_late) ? ' Ran late: ' + S(x.ran_late) : '';
    const base = (r) => ({ site_id, domain, kind: 'page_watch', source: 'page_watch', severity: S(r.severity), subject: S(r.subject).slice(0, 200), summary: S(r.summary).slice(0, 1000),
      received_at: S(r.received_at) || nowIso, message_id: S(r.message_id).slice(0, 200), status: S(r.status) || 'new', condition_key: S(r.condition_key), last_seen_at: S(r.last_seen_at) || S(r.received_at) || nowIso,
      count: n0(r.count) || 1, resolved_at: S(r.resolved_at), resolution: S(r.resolution).slice(0, 500) });
    // CR17-FX-INDEX (review R1 L6): "Mark as seen" (ack_by / ack_at) is written by the app only. A row this run creates starts with both empty; a
    // row it updates or resolves carries neither field, so the upsert (auto-mapped, partial on update) never overwrites a mark saved while the
    // watch ran. FRESH = the columns of a new row.
    const FRESH = { ack_by: '', ack_at: '' };
    const done = new Set();
    const resolve = (k, sentence) => { const e = byKey.get(k); if (!e || done.has(k)) return; done.add(k);
      for (const r of [e.row, ...(e.more || [])]) rows.push({ ...base(r), condition_key: k, status: 'resolved', resolved_at: nowIso, resolution: S(sentence).slice(0, 500), last_seen_at: S(r.last_seen_at) || S(r.received_at) || nowIso });
      out.resolved += 1; };
    const subjectOf = (c, page) => (S(c.label).charAt(0).toUpperCase() + S(c.label).slice(1) + ': ' + (S(page).replace(/^https?:\/\//, '') || domain)).slice(0, 200);
    const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    // 1. today's changes: open, update or resolve
    for (const c of (x.changes || [])) {
      const page = S(c.url); const k = conditionKey(site_id, c.code, page);
      if (done.has(k)) continue;   // one condition, one row per run
      const text = (S(c.text) + (/^robots_/.test(c.code) ? '' : ' Checked ' + nowIso.slice(0, 16).replace('T', ' ') + ' UTC by the daily key-page watch.') + late).slice(0, 1000);
      if (CLOSES[c.code] || c.severity === 'info') {
        if (byKey.has(k)) { resolve(k, S(c.text)); continue; }
        // good news with nothing open: recorded as a resolved notice, so the history shows it and nobody has to act on it
        rows.push({ ...base({}), ...FRESH, severity: 'info', subject: subjectOf(c, page), summary: text, received_at: nowIso, message_id: ('watch:' + site_id + ':' + S(c.code) + ':' + hash(ukey(page)) + ':' + day).slice(0, 200),
          status: 'resolved', condition_key: k, last_seen_at: nowIso, count: 1, resolved_at: nowIso, resolution: 'Nothing to do.' });
        out.opened += 1; continue;
      }
      if (byKey.has(k) && !done.has(k)) {
        const e = byKey.get(k); done.add(k);
        // a condition only grows louder in place; robots.txt's state is replaced by its new state (missing after unreachable is Medium again), and so
        // is where a redirect lands (CR17-FX-INDEX M1: a gone target fixed back to a temporary redirect is Medium again, never a stale Critical)
        const sev = FAMILY[c.code] === 'robots_state' || FAMILY[c.code] === 'redirect' || (order[c.severity] ?? 5) < (order[S(e.row.severity)] ?? 5) ? c.severity : S(e.row.severity);
        rows.push({ ...base(e.row), condition_key: k, severity: sev, subject: subjectOf(c, page), summary: text, last_seen_at: nowIso, count: (n0(e.row.count) || 1) + 1, status: 'new' });
        out.updated += 1; continue;
      }
      rows.push({ ...base({}), ...FRESH, severity: S(c.severity), subject: subjectOf(c, page), summary: text, received_at: nowIso,
        message_id: ('watch:' + site_id + ':' + S(c.code) + ':' + hash(ukey(page)) + ':' + day).slice(0, 200), status: 'new', condition_key: k, last_seen_at: nowIso, count: 1 });
      done.add(k); byKey.set(k, { row: rows[rows.length - 1], c: { key: k } }); out.opened += 1;
    }
    // 2. the open alerts nobody touched today: still true (seen again) or gone (resolved)
    for (const [k, e] of byKey) {
      if (done.has(k)) continue;
      const fam = e.c.family;
      if (fam === 'robots_state') {
        const rs = x.robots || null; if (!rs || rs.ok === false) continue;
        if (S(rs.state) === 'ok') { resolve(k, 'robots.txt answers again.'); continue; }
        done.add(k); rows.push({ ...base(e.row), condition_key: k, last_seen_at: nowIso, count: (n0(e.row.count) || 1) + 1, status: 'new' }); out.updated += 1; continue;
      }
      const p = pageByHash.get(e.c.page_hash);
      if (!p) {
        const mv = movedByHash.get(e.c.page_hash);
        if (mv && ['status', 'redirect', 'canonical', 'canonical_tag', 'noindex', 'robots_blocked', 'title'].includes(fam)) resolve(k, 'This address now moves permanently to ' + pathOf(mv.to) + ', which works. We watch the new address.');
        continue;   // not read today: nothing is claimed
      }
      const st3 = n0(p.status) >= 300 && n0(p.status) < 400;
      if (st3 && S(p.verdict) === 'moved' && fam !== 'redirect') { resolve(k, 'This address now moves permanently to ' + pathOf(p.moved_to || p.redirect_to) + ', which works. We watch the new address.'); continue; }
      const isNow = present(fam, p, { verdict: p.verdict, to: p.moved_to || p.redirect_to });   // null: cannot be judged today (kept open, nothing claimed)
      if (isNow === null) {
        // an event (title, robots rules) that started before section 194: it stays open until marked seen, but a title alert on a page that
        // moved away is closed with the move
        if (fam === 'title' && n0(p.status) >= 300 && n0(p.status) < 400 && S(p.verdict) === 'moved') resolve(k, 'This address now moves permanently to ' + pathOf(p.moved_to || p.redirect_to) + ', which works.');
        continue;
      }
      if (!isNow) resolve(k, (RESOLVED_TEXT[fam] || (() => 'The condition is gone.'))(p, { to: p.moved_to || p.redirect_to, verdict: p.verdict }));
      else { done.add(k); rows.push({ ...base(e.row), condition_key: k, last_seen_at: nowIso, count: (n0(e.row.count) || 1) + 1, status: 'new' }); out.updated += 1; }
    }
    return out;
  };

  // ---- "I fixed this": one audit finding, re-checked on the key pages we just fetched ----
  // Only what a raw fetch of the key pages can honestly answer is answered. Anything else (a crawl of the whole site, Search Console,
  // speed data) says so and waits for the audit - it never comes back "fixed" on a guess.
  const RULES = [
    { rule: 'broken_pages', re: /broken pages|do not return 200|not return 200|4xx|5xx/i, label: 'a key page that does not answer 200',
      test: (p) => n0(p.status) >= 400 },
    { rule: 'redirecting_pages', re: /internal urls that redirect|meta refresh/i, label: 'a key page that redirects',
      test: (p) => n0(p.status) >= 300 && n0(p.status) < 400 },
    { rule: 'noindex', re: /noindex|not indexable/i, label: 'a key page that asks not to be indexed', test: (p) => !!p.noindex },
    { rule: 'robots_blocked', re: /blocked by robots\.txt/i, label: 'a key page robots.txt blocks', test: (p) => p.robots_blocked === true },
    { rule: 'missing_title', re: /missing title tag/i, label: 'a key page with no title', test: (p) => n0(p.status) < 300 && !S(p.title) },
    { rule: 'multiple_titles', re: /more than one title tag/i, label: 'a key page with more than one title tag', test: (p) => n0(p.titles) > 1 },
    { rule: 'title_short', re: /title shorter than/i, label: 'a key page title under 30 characters', test: (p) => n0(p.status) < 300 && S(p.title) && S(p.title).length < 30 },
    { rule: 'title_long', re: /title longer than/i, label: 'a key page title over 60 characters', test: (p) => S(p.title).length > 60 },
    { rule: 'missing_description', re: /missing meta description/i, label: 'a key page with no meta description', test: (p) => n0(p.status) < 300 && !S(p.description) },
    { rule: 'description_short', re: /meta description shorter than/i, label: 'a key page description under 70 characters', test: (p) => n0(p.status) < 300 && S(p.description) && S(p.description).length < 70 },
    { rule: 'description_long', re: /meta description longer than/i, label: 'a key page description over 160 characters', test: (p) => S(p.description).length > 160 },
    { rule: 'missing_h1', re: /missing h1/i, label: 'a key page with no H1', test: (p) => n0(p.status) < 300 && !S(p.h1) },
    { rule: 'multiple_h1', re: /more than one h1/i, label: 'a key page with more than one H1', test: (p) => n0(p.h1s) > 1 },
    { rule: 'missing_canonical', re: /missing canonical tag/i, label: 'a key page with no canonical tag', test: (p) => n0(p.status) < 300 && !S(p.canonical) },
    { rule: 'canonical_other', re: /canonical points to a different page/i, label: 'a key page whose canonical points elsewhere',
      test: (p) => n0(p.status) < 300 && S(p.canonical) && !same(p.canonical, p.url) },
    { rule: 'http_pages', re: /served over http\b|link to http urls/i, label: 'a key page on http', test: (p) => /^http:\/\//i.test(S(p.url)) },
  ];
  const recheckRule = (finding) => {
    const text = S((finding || {}).title) || S((finding || {}).finding_key).split('|').slice(1).join('|');
    if (!text) return null;
    return RULES.find(r => r.re.test(text)) || null;
  };
  /** finding + the pages this run read -> { state: 'fixed' | 'still_open' | 'not_checked', note, checked, hits } */
  const recheck = (finding, pages) => {
    const list = (pages || []).filter(p => p && p.ok !== false && S(p.url) && S(p.kind) !== 'robots');
    const r = recheckRule(finding);
    const title = S((finding || {}).title) || S((finding || {}).finding_key);
    if (!r) return { state: 'not_checked', rule: '', checked: list.length, hits: [],
      note: 'The daily key-page watch cannot judge "' + title + '" on its own (it needs the full crawl, Search Console or speed data). The next audit decides it.' };
    if (!list.length) return { state: 'not_checked', rule: r.rule, checked: 0, hits: [],
      note: 'No key page could be read in this check, so nothing was judged. It is tried again with the next daily watch.' };
    const hits = list.filter(p => { try { return !!r.test(p); } catch (e) { return false; } }).map(p => S(p.url));
    return hits.length
      ? { state: 'still_open', rule: r.rule, checked: list.length, hits: hits.slice(0, 10),
          note: 'Still open on ' + hits.length + ' of the ' + list.length + ' key pages checked (' + r.label + '): ' + hits.slice(0, 3).join(', ') + (hits.length > 3 ? ' …' : '') + '.' }
      : { state: 'fixed', rule: r.rule, checked: list.length, hits: [],
          note: 'Fixed on the ' + list.length + ' key pages checked (no ' + r.label + ' left). The next full audit checks the rest of the site.' };
  };

  // ---- B5-8 (2026-10-15, benchmark area 5): what we already know changed, and what that orders ----
  // Ahrefs' Always-On Audit picks the next URL to re-crawl partly from IndexNow pings (ahrefs.com/blog/always-on-audit). We OPERATE
  // IndexNow for the customer (v4.12) and we write their pages ourselves, so we hold the same signal and used it for nothing: the
  // queues were ordered "oldest reading first", which puts the page we changed on Monday behind a page nobody has touched in a year.
  // Three free signals, all already stored:
  //   * seo_ai_pages.submitted_at / submitted_via  - the IndexNow and Bing submissions AI Growth makes every week
  //   * seo_content_log.published_at / started_at  - the published-page log (what the Content Cadence wrote, and when it went live)
  //   * seo_ai_targets.written_at                  - the AI answer / refresh pages
  // INVARIANTS rule 1 lives in the return value: a table that could NOT be read is `not_read` with its reason, which is not the same
  // answer as "nothing changed this week", and every consumer prints whichever of the two it got.
  const FRESH_DAYS = 7;
  const CHANGE_LABEL = { indexnow: 'submitted to IndexNow', bing: 'submitted to Bing', published: 'published', written: 'written' };
  const changedPages = (sources, o) => {
    const opts = o || {};
    const days = Math.max(1, n0(opts.days) || FRESH_DAYS);
    const nowMs = Date.parse(S(opts.now)) || Date.now();
    const cutoff = nowMs - days * 864e5;
    const map = new Map(); const sources_read = []; const not_read = [];
    for (const src of (sources || [])) {
      const name = S(src && src.name) || 'a stored table';
      if (!src || src.read === false) { not_read.push({ source: name, reason: S(src && src.reason) || 'the table could not be read in this run' }); continue; }
      let used = 0;
      for (const r of (src.rows || [])) {
        const url = S(src.url ? src.url(r) : r.url);
        const ts = Date.parse(S(src.at ? src.at(r) : r.updated_at));
        if (!/^https?:\/\//i.test(url) || !Number.isFinite(ts) || ts < cutoff || ts > nowMs + 864e5) continue;
        const kind = S(src.kind ? src.kind(r) : src.default_kind) || 'written';
        const k = ukey(url); const prev = map.get(k);
        if (!prev || ts > prev.ts) map.set(k, { url, ts, at: new Date(ts).toISOString().slice(0, 10), kind, label: CHANGE_LABEL[kind] || kind, source: name });
        used += 1;
      }
      sources_read.push({ source: name, rows: (src.rows || []).length, within_window: used });
    }
    const read = sources_read.length > 0;
    const count = map.size;
    const basis = !read
      ? 'not available: none of the recent-change signals could be read in this run (' + (not_read.map(x => x.source + ' - ' + x.reason).join('; ') || 'no source was offered') + ')'
      : count
        ? 'measured: ' + count + ' page(s) we submitted or wrote in the last ' + days + ' days, from ' + sources_read.map(x => x.source).join(' + ')
          + (not_read.length ? ' (' + not_read.map(x => x.source + ' could not be read: ' + x.reason).join('; ') + ')' : '')
        : 'measured: no page was submitted or written in the last ' + days + ' days by the signals we hold (' + sources_read.map(x => x.source).join(' + ') + ')'
          + (not_read.length ? '; ' + not_read.map(x => x.source + ' could not be read: ' + x.reason).join('; ') : '');
    return { map, read, count, window_days: days, as_of: new Date(nowMs).toISOString().slice(0, 10), sources_read, not_read, basis,
      pages: [...map.values()].sort((a, b) => b.ts - a.ts).slice(0, 25).map(p => ({ url: p.url, at: p.at, kind: p.kind, label: p.label, source: p.source })) };
  };
  /** The freshness of one URL against a changedPages() result, or null when nothing is known about it. */
  const changeOf = (changed, url) => (changed && changed.map && changed.map.get(ukey(url))) || null;
  /**
   * B5-8: puts the pages we know changed at the front of a queue and leaves the rest in the order they arrived.
   * `then` is the queue's own comparator, so the existing order survives underneath. Returns the sentence a report prints:
   * a signal that could not be read NEVER reads as "nothing changed".
   */
  const freshFirst = (list, changed, o) => {
    const opts = o || {};
    const then = typeof opts.then === 'function' ? opts.then : () => 0;
    const ts = (p) => { const c = changeOf(changed, p && p.url); return c ? c.ts : 0; };
    const ordered = (list || []).slice().sort((a, b) => (ts(b) - ts(a)) || then(a, b));
    const first = ordered.filter(p => ts(p) > 0);
    const days = (changed && changed.window_days) || FRESH_DAYS;
    const order = S(opts.order) || 'oldest reading first';
    const note = !changed ? ''
      : !changed.read ? 'The pages we know changed could not be read in this run, so the order is the usual one: ' + order + '.'
        : first.length ? first.length + ' page(s) we submitted or wrote in the last ' + days + ' days are checked first ('
            + first.slice(0, 3).map(p => { const c = changeOf(changed, p.url); return pathOf(p.url) + ' ' + c.label + ' ' + c.at; }).join(', ')
            + (first.length > 3 ? ', ...' : '') + '), because a page that has just changed is the page most likely to have changed again.'
          : 'No page was submitted or written in the last ' + days + ' days, so the order is the usual one: ' + order + '.';
    return { ordered, first, note, changed_known: !!(changed && changed.read), changed_count: first.length };
  };
  // ---- G25: URL Inspection within the quota ----
  const QUOTA_PER_DAY = 2000;        // Search Console URL Inspection API, per property (developers.google.com/webmaster-tools/limits)
  const QUOTA_PER_MINUTE = 600;      // the same page, per property
  const PER_RUN = 150;               // what one weekly Site Tracker run spends per property: 7.5% of the day's quota
  const PER_AUDIT = 100;             // what one audit spends (it also runs on demand, several times a day on a bad day)
  /**
   * Chooses which pages to inspect now: never inspected first, then the oldest inspection, importance breaking ties. Everything the
   * budget does not reach comes back under `skipped` so the report can say "not checked" instead of implying the page is fine.
   * pages: [{ url, weight, inspect_at }]; cap: how many this run may spend.
   */
  const inspectBudget = (pages, cap, o) => {
    const opts = o || {};
    const limit = Math.max(0, Math.min(n0(cap) || PER_RUN, QUOTA_PER_DAY - n0(opts.used)));
    const seen = new Set(); const list = [];
    for (const p of (pages || [])) { const k = ukey(p.url); if (!S(p.url) || seen.has(k)) continue; seen.add(k); list.push(p); }
    const ts = (p) => { const t = Date.parse(S(p.inspect_at)); return Number.isFinite(t) ? t : 0; };   // 0 = never inspected, so it goes first
    // B5-8 (2026-10-15): a page we submitted to IndexNow or wrote this week goes in front of the rotation - it is the one most likely
    // to have changed since Google last looked. Without that signal (or when it could not be read) the order is exactly what it was.
    const fresh = freshFirst(list, opts.changed || null,
      { then: (a, b) => ts(a) - ts(b) || n0(b.weight) - n0(a.weight) || S(a.url).localeCompare(S(b.url)), order: 'oldest inspection first' });
    const ordered = fresh.ordered;
    const take = ordered.slice(0, limit), skipped = ordered.slice(limit);
    return { take, skipped, limit, quota: QUOTA_PER_DAY, changed_first: fresh.changed_count, changed_known: fresh.changed_known, order_note: fresh.note,
      note: 'URL Inspection is capped at ' + QUOTA_PER_DAY + ' pages a day per Search Console property (Google\'s quota); this run asked about '
        + take.length + ' of ' + ordered.length + ' key pages, oldest inspection first'
        + (skipped.length ? ', so ' + skipped.length + ' are reported as "not checked" until the next run.' : '.')
        + (fresh.note ? ' ' + fresh.note : '') };
  };
  /** One URL Inspection answer -> what Google thinks. A permission or quota error is an error, never "not indexed". */
  const inspection = (res) => {
    const r = res || {};
    const ir = (r.inspectionResult || {});
    const idx = ir.indexStatusResult || null;
    const mob = ir.mobileUsabilityResult || null;
    const rich = ir.richResultsResult || null;
    const gErr = () => { const e = r.error; if (!e) return ''; if (typeof e === 'string') return e.slice(0, 200); const ctx = (e.context && e.context.data) || {}; const inner = (ctx.error && typeof ctx.error === 'object') ? ctx.error : null; return S((inner && inner.message) || e.message || e.description || e.status || JSON.stringify(e)).slice(0, 200); };
    const err = r.error ? gErr() : (idx ? '' : 'no inspection result');
    const quota = /quota|rate limit|RESOURCE_EXHAUSTED|429/i.test(err);
    const denied = /permission|forbidden|403|unauthor|invalid_grant/i.test(err);
    if (err) return { ok: false, error: err, error_kind: quota ? 'quota' : denied ? 'access' : 'error', indexed: null, verdict: '', coverage: '',
      robots: '', last_crawl: '', google_canonical: '', user_canonical: '', canonical_ok: null, canonical_host_only: false, mobile_usable: null, mobile_issues: [], mobile_verdict: '', mobile_note: '', rich_results: [], rich_verdict: '',
      not_checked: quota ? 'Google\'s daily URL Inspection quota for this property is used up: not checked today.' : denied ? 'Search Console access is missing for this property: not checked.' : 'The inspection failed: not checked (' + err + ').' };
    // R10 (2026-10-13, re-rating §3.11): Google retired the Mobile Usability report and the API now answers `VERDICT_UNSPECIFIED` with no
    // issue list for every page (45 of 45 live on 2026-10-13). That is NOT CHECKED. The live run read it as "not mobile-friendly" and raised
    // a High finding on 45 of 47 pages with empty evidence, ranked second of 60. Only a FAIL that names at least one issue is a real problem;
    // every other answer (unspecified, neutral, missing, a FAIL with nothing behind it) is unknown, with the reason said out loud.
    const mobVerdict = S(mob && mob.verdict).toUpperCase();
    const mobIssues = mob && Array.isArray(mob.issues) ? mob.issues.map(i => S(i.message) || S(i.issueType)).filter(Boolean).slice(0, 5) : [];
    const mobUsable = mobVerdict === 'PASS' ? true : (mobVerdict === 'FAIL' && mobIssues.length) ? false : null;
    const mobNote = mobUsable !== null ? ''
      : (mobVerdict === 'FAIL' ? 'Search Console reports a mobile problem without naming an issue, so mobile usability was not checked.'
        : mobVerdict === 'NEUTRAL' ? 'Search Console gave no mobile verdict for this page, so mobile usability was not checked.'
          : 'Search Console no longer answers mobile usability (Google retired the Mobile Usability report), so it was not checked.');
    return {
      ok: true, error: '', error_kind: '', verdict: S(idx.verdict), indexed: S(idx.verdict) === 'PASS', coverage: S(idx.coverageState),
      indexing_state: S(idx.indexingState), robots: S(idx.robotsTxtState), last_crawl: S(idx.lastCrawlTime),
      google_canonical: S(idx.googleCanonical), user_canonical: S(idx.userCanonical),
      // R59 (2026-10-16): Google choosing the SAME page on the OTHER host (https://techand.ai/x for our https://www.techand.ai/x) is a
      // canonical Google did not take — `same` is host-agnostic on purpose (crawls and sitemaps disagree about www), so it called this "same
      // as ours" and the daily watch could never see the split. The host is compared here, and a host-only difference is named.
      canonical_ok: (!S(idx.googleCanonical) || !S(idx.userCanonical)) ? null : (same(idx.googleCanonical, idx.userCanonical) && hostOf(idx.googleCanonical) === hostOf(idx.userCanonical)),
      canonical_host_only: !!S(idx.googleCanonical) && !!S(idx.userCanonical) && same(idx.googleCanonical, idx.userCanonical) && hostOf(idx.googleCanonical) !== hostOf(idx.userCanonical),
      mobile_usable: mobUsable, mobile_issues: mobIssues, mobile_verdict: mobVerdict, mobile_note: mobNote,
      rich_verdict: rich ? S(rich.verdict) : '',
      rich_results: rich && rich.detectedItems ? rich.detectedItems.map(d => S(d.richResultType)).filter(Boolean) : [],
      not_checked: '',
    };
  };
  /** The index picture over a set of inspections, with what was not checked said out loud (G25). */
  const coverage = (inspections, o) => {
    const opts = o || {};
    const list = (inspections || []).filter(Boolean);
    const ok = list.filter(i => i.ok !== false && !i.error);
    const by = {}; for (const i of ok) { const k = S(i.coverage) || S(i.verdict) || 'unknown'; by[k] = (by[k] || 0) + 1; }
    const failed = list.filter(i => i.ok === false || i.error);
    const indexed = ok.filter(i => i.indexed === true).length;
    const notIndexed = ok.filter(i => i.indexed === false);
    const canonMismatch = ok.filter(i => i.canonical_ok === false);
    const mobileBad = ok.filter(i => i.mobile_usable === false);
    const richTypes = [...new Set(ok.flatMap(i => i.rich_results || []))];
    const notChecked = n0(opts.not_checked) + failed.length;
    // R10: mobile usability is reported on its own terms — how many pages Google really answered about, and the reason when it answered about none
    const mobileChecked = ok.filter(i => i.mobile_usable !== null).length;
    const mobileNote = (ok.length && !mobileChecked)
      ? (S((ok.find(i => S(i.mobile_note)) || {}).mobile_note) || 'Search Console no longer answers mobile usability (Google retired the Mobile Usability report), so it was not checked.')
      : '';
    return { checked: ok.length, indexed, not_indexed: notIndexed.length, by_state: by, failed: failed.length, not_checked: notChecked,
      not_checked_reason: notChecked ? (S(opts.not_checked_reason) || (failed[0] && failed[0].not_checked) || 'not checked in this run') : '',
      canonical_mismatch: canonMismatch.length, mobile_bad: mobileBad.length, mobile_checked: mobileChecked,
      mobile_not_checked: ok.length - mobileChecked, mobile_note: mobileNote,
      rich_results: richTypes, quota: QUOTA_PER_DAY, quota_note: S(opts.quota_note),
      // never "fine": a page nobody inspected is counted apart from the ones Google answered about
      text: ok.length
        ? indexed + ' of ' + ok.length + ' key pages are indexed' + (notIndexed.length ? ', ' + notIndexed.length + ' are not' : '')
          + (notChecked ? ', ' + notChecked + ' were not checked' : '') + ' (Search Console URL Inspection; quota ' + QUOTA_PER_DAY + ' pages a day per property)'
        : 'No page could be inspected in Search Console' + (notChecked ? ' (' + notChecked + ' not checked: ' + (S(opts.not_checked_reason) || (failed[0] && failed[0].not_checked) || 'no access') + ')' : '') };
  };

  return { signals, robotsRead, robotsParse, compare, robotsChange, redirectVerdict, moveUndone, state, worst, recheck, recheckRule, inspectBudget, inspection, coverage, hash,
    changedPages, changeOf, freshFirst, conditionKey, conditionOf, lifecycle, present,
    CODES, FAMILY, RULES, QUOTA_PER_DAY, QUOTA_PER_MINUTE, PER_RUN, PER_AUDIT, FRESH_DAYS, ROBOTS_V,
    helpers: { hostOf, bare, pathOf, ukey, same, strip, S, n0, absUrl, localeRedirect } };
})();
// rank protection (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C9.5, package E3): RST, for the held searches of a site whose rank protection is `on`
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
// G12 / G29 (2026-10-13, FIX_PLAN): the events of the period are marked for every chart (pages published, audit fixes, Google
// updates, data breaks — AN, from v5/data/seo_events.json and the stored rows), and every figure group carries its source, period
// and sample (LN). A figure whose source nobody recorded says "source not recorded" instead of borrowing one.
// ---- chart annotations (G12, 2026-10-13, system review FIX_PLAN.md; CRITERIA_technical_tracking_reporting_ai_links.md 3.5 / 2.12) ----
// A line that falls in mid-September 2025 is not a ranking problem: that is the week Google stopped serving 100 results on one page.
// A line that climbs two weeks after a page went live is the page. Rank Ranger and Search Console both mark such events on their
// charts; we marked nothing, so every chart had to be read without its context. These marks are computed from data already stored -
// published pages (`seo_content_log.published_at`), the technical audits (`seo_audits`), and the dated registry in
// `v5/data/seo_events.json` (Google updates and data breaks) - and never from a guess. A date with no event produces no mark.
// The registry is THE one place to add a new Google update: the build inlines the same file here, into _site_stats.js and into the
// app (app/shared/src/seo-events.generated.ts), so the engine and the dashboards mark the same dates.
const AN = (() => {
  const EVENTS = Object.assign({ updated: '', google_updates: [], data_breaks: [] }, {"updated": "2026-10-15", "google_updates": [{"name": "March 2025 core update", "start": "2025-03-13", "end": "2025-03-26"}, {"name": "June 2025 core update", "start": "2025-06-30", "end": "2025-07-16"}, {"name": "August 2025 spam update", "start": "2025-08-26", "end": "2025-09-21"}, {"name": "December 2025 core update", "start": "2025-12-11", "end": "2025-12-29"}, {"name": "February 2026 Discover update", "start": "2026-02-05", "end": "2026-02-26"}, {"name": "March 2026 spam update", "start": "2026-03-24", "end": "2026-03-24"}, {"name": "March 2026 core update", "start": "2026-03-27", "end": "2026-04-08"}, {"name": "May 2026 core update", "start": "2026-05-21", "end": "2026-06-01"}, {"name": "June 2026 spam update", "start": "2026-06-24", "end": "2026-06-26"}, {"name": "August 2026 spam update", "start": "2026-08-18", "end": "2026-08-20"}, {"name": "September 2026 spam update", "start": "2026-09-24", "end": "2026-10-07"}], "data_breaks": [{"name": "num=100 stopped working", "start": "2025-09-10", "end": "2025-09-19", "affects": ["impressions", "position"], "detail": "Google stopped serving 100 results on one page in mid-September 2025, so the SEO tools that read 100 results at a time disappeared from the counts. Impressions fell and average position improved on most sites without anything changing on the site: figures from before and after this break are not comparable."}]});
  const KINDS = {
    publish: { label: 'Page published', tone: 'good' },
    fix: { label: 'Audit fixes', tone: 'good' },
    google_update: { label: 'Google update', tone: 'warning' },
    data_break: { label: 'Data break', tone: 'warning' },
    link: { label: 'Link won', tone: 'good' },
    note: { label: 'Your note', tone: 'neutral' },
  };
  const S = (v) => String(v == null ? '' : v);
  const day = (v) => S(v).slice(0, 10);
  const esc1 = (s) => S(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // a point event is in the window when its day is inside it; a dated range is in when it overlaps it. An open end means "no limit".
  const inRange = (from, to, start, end) => { const a = day(from), b = day(to), s0 = day(start), e0 = day(end) || day(start);
    if (!s0) return false;
    if (a && e0 < a) return false;
    if (b && s0 > b) return false;
    return true; };
  const mark = (kind, date, label, o) => { const x = o || {};
    return { kind, date: day(date), date_end: day(x.date_end) || day(date), label: S(label), detail: S(x.detail), url: S(x.url), source: S(x.source),
      tone: (KINDS[kind] || {}).tone || 'neutral', kind_label: (KINDS[kind] || {}).label || kind,
      ...(x.report_type ? { report_type: S(x.report_type) } : {}) }; };   // R20: which kind of audit a `fix` mark came from
  // every event inside [from, to]. `published`: seo_content_log rows; `audits`: seo_audits rows (oldest first or any order);
  // `links`: won links with their first sighting. Everything optional - what is missing simply produces no marks.
  const marks = (o) => {
    const x = o || {}; const from = day(x.from), to = day(x.to); const out = [];
    for (const p of (x.published || [])) {
      const d = day(p.published_at || p.publishedAt || p.date);
      if (!d || !inRange(from, to, d, d)) continue;
      const kw = S(p.keyword).trim();
      out.push(mark('publish', d, kw ? 'Published: "' + kw + '"' : 'Page published', { url: S(p.published_url || p.publishedUrl || p.url), source: 'seo_content_log',
        detail: S(p.source) === 'ladder' ? 'a keyword-ladder page' : S(p.source) === 'cadence' ? 'a page of the weekly cadence' : S(p.source) ? 'source: ' + S(p.source) : '' }));
    }
    // R20 (2026-10-14, the second re-rating): the feed chained every audit to the one before it, whatever kind of report it was. With a
    // full SEO report (health 68) sitting between two technical audits (health 80) the same day, the owner read "Technical audit health
    // 80 → 68 · 24 more findings", "Audit fixes: 24 findings gone — health 68 → 80" and "Technical audit health 80 → 80" as three events
    // — three invented moves. The two reports check different things and score differently (D2 / R2 fixed exactly this inside the audit's
    // own diff). A delta is now computed only against the previous report OF THE SAME KIND, and a change of kind is said, never scored.
    const kindOfAudit = (a) => { const t = S(a.report_type || a.reportType || a.type).toLowerCase().trim();
      return /^(full|full_report|full_seo|seo_report)$/.test(t) ? 'full' : /^(site_audit|audit|technical|tech_audit|site)$/.test(t) ? 'site_audit' : (t || 'site_audit'); };
    const AUDIT_LABEL = { site_audit: 'Technical audit', full: 'Full SEO report' };
    const auditName = (k) => (AUDIT_LABEL[k] || 'Audit (' + k + ')');
    const audits = (x.audits || []).filter(a => day(a.audited_at || a.auditedAt)).slice()
      .sort((a, b) => day(a.audited_at || a.auditedAt).localeCompare(day(b.audited_at || b.auditedAt)));
    const lastOf = new Map(); let lastAny = null;
    for (let i = 0; i < audits.length; i++) {
      const a = audits[i]; const kind = kindOfAudit(a);
      const prev = lastOf.get(kind) || null; const prevAny = lastAny;
      lastOf.set(kind, a); lastAny = a;
      const d = day(a.audited_at || a.auditedAt);
      if (!inRange(from, to, d, d)) continue;
      const nFind = Number(a.findings == null ? a.findingsCount : a.findings), pFind = prev ? Number(prev.findings == null ? prev.findingsCount : prev.findings) : NaN;
      const hs = Number(a.health_score == null ? a.healthScore : a.health_score), ps = prev ? Number(prev.health_score == null ? prev.healthScore : prev.health_score) : NaN;
      const fixed = (Number.isFinite(nFind) && Number.isFinite(pFind)) ? pFind - nFind : null;
      const name = auditName(kind); const lower = name.toLowerCase();
      const switched = !prev && prevAny && kindOfAudit(prevAny) !== kind
        ? 'the report before it was a ' + auditName(kindOfAudit(prevAny)).toLowerCase() + (Number.isFinite(Number(prevAny.health_score)) ? ' (' + Number(prevAny.health_score) + '/100)' : '')
          + ': different checks, so the two scores are not comparable' : '';
      const detail = [Number.isFinite(hs) ? (Number.isFinite(ps) ? 'health ' + ps + ' → ' + hs : 'health ' + hs + '/100') : '',
        fixed == null ? '' : fixed > 0 ? fixed + ' fewer finding' + (fixed === 1 ? '' : 's') + ' than the audit before'
          : fixed < 0 ? Math.abs(fixed) + ' more finding' + (fixed === -1 ? '' : 's') + ' than the audit before' : 'the same findings as the audit before',
        switched || (!prev ? 'the first ' + lower + ' on record: nothing to compare it with' : '')].filter(Boolean).join(' · ');
      out.push(mark('fix', d, fixed != null && fixed > 0 ? 'Audit fixes: ' + fixed + ' finding' + (fixed === 1 ? '' : 's') + ' gone' + (kind === 'site_audit' ? '' : ' (' + lower + ')') : name,
        { detail, source: 'seo_audits', report_type: kind }));
    }
    // B7-7 (W3-D): the owner's own dated notes (monthly check-in notes) are marks too; the text is theirs, shown as written
    for (const nt of (x.notes || [])) {
      const d = day(nt.date);
      if (!d || !inRange(from, to, d, d) || !S(nt.text).trim()) continue;
      out.push(mark('note', d, 'Your note', { detail: S(nt.text).trim().slice(0, 300), source: S(nt.source) || 'seo_console_checkins' }));
    }
    for (const l of (x.links || [])) {
      const d = day(l.t0 || l.first_seen || l.date);
      if (!d || !inRange(from, to, d, d)) continue;
      out.push(mark('link', d, 'Link won: ' + S(l.ref_domain || l.refDomain), { url: S(l.target_url || l.targetUrl), source: 'seo_backlinks' }));
    }
    for (const u of (EVENTS.google_updates || [])) {
      if (!inRange(from, to, u.start, u.end)) continue;
      out.push(mark('google_update', u.start, 'Google: ' + S(u.name), { date_end: u.end, source: 'v5/data/seo_events.json',
        detail: 'Google changed its ranking systems between ' + day(u.start) + ' and ' + day(u.end) + '. A move in this window may be part of the cause, which cannot be proven from these numbers.' }));
    }
    for (const b of (EVENTS.data_breaks || [])) {
      if (!inRange(from, to, b.start, b.end)) continue;
      out.push(mark('data_break', b.start, 'Data break: ' + S(b.name), { date_end: b.end, source: 'v5/data/seo_events.json', detail: S(b.detail) }));
    }
    out.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label));
    return out;
  };
  // does a before / after comparison straddle a data break? Then the two sides are not comparable and the report says so.
  const breakBetween = (from, to) => (EVENTS.data_breaks || []).filter(b => inRange(from, to, b.start, b.end))
    .map(b => ({ name: S(b.name), start: day(b.start), end: day(b.end), detail: S(b.detail), affects: (b.affects || []).map(S) }));
  const html = (list, o) => { const rows = (list || []); const x = o || {};
    if (!rows.length) return x.empty === false ? '' : '<p style="color:#64748b;font-size:13px">Nothing happened in this period that would explain a move in the charts.</p>';
    const td = 'style="padding:4px 8px;border:1px solid #cbd5e1;font-size:12px;vertical-align:top"';
    const th = 'style="padding:4px 8px;border:1px solid #cbd5e1;background:#f1f5f9;text-align:left;font-size:11px"';
    return '<table style="border-collapse:collapse;margin:6px 0;max-width:100%"><tr><th ' + th + '>Date</th><th ' + th + '>Event</th><th ' + th + '>What it was</th></tr>'
      + rows.map(m => '<tr><td ' + td + '>' + esc1(m.date + (m.date_end && m.date_end !== m.date ? ' to ' + m.date_end : '')) + '</td><td ' + td + '>'
        + esc1(m.label) + '</td><td ' + td + '>' + esc1(m.detail || m.kind_label) + '</td></tr>').join('') + '</table>';
  };
  // B7-7: said once in the report. Search Console's own annotations live only in Search Console (the API has no annotations resource).
  const OWN_NOTES_LINE = "Search Console's own chart annotations stay in Search Console: Google offers no API that returns them. The marks above are your published pages, your audits, your dated notes and the Google updates we track.";
  return { OWN_NOTES_LINE, marks, html, inRange, breakBetween, EVENTS, KINDS, UPDATES: EVENTS.google_updates || [], BREAKS: EVENTS.data_breaks || [] };
})();
// ---- lineage (G29, 2026-10-13, system review FIX_PLAN.md; CRITERIA_technical_tracking_reporting_ai_links.md 3.11) ----
// Every number a customer reads has to say where it came from, over what period, and how big the sample was. Before this, the AI
// visibility report said it (sample sizes, Wilson ranges) and the others did not: the weekly report printed "1,240 impressions" and
// "#8" side by side without saying that one is a 28-day Search Console count and the other one live sample of one results page.
// LN.of() carries that as structured fields next to the value (`source`, `period`, `sample`, `basis`), LN.note() turns them into one
// short line for a tooltip or a footnote, and LN.block() prints the whole list under a report as "Where these numbers come from".
// Rules: the vocabulary is the one the rest of the system already uses (G6 "modelled, not measured clicks", G8 `calibrated` /
// `modelled` / `unknown`, G28 statistical ranges, G26 `impact_basis`) - this kit makes it universal, it does not invent a second
// scheme. A modelled or uncalibrated number must say so. Where lineage is genuinely unknown the note reads "source not recorded":
// never a guessed source.
const LN = (() => {
  const MISSING = 'source not recorded';
  // where numbers come from. `label` is what a customer reads, `how` the one sentence about what that source can and cannot see.
  const SOURCES = {
    gsc: { label: 'Google Search Console', how: 'Google\'s own count of the impressions and clicks it served; the last 3 days are not final, and figures are averages across devices and locations' },
    gsc_history: { label: 'your stored Search Console history', how: 'the weekly Search Console readings we have kept for this site' },
    inspection: { label: 'Search Console URL Inspection', how: 'Google\'s own answer about one URL at the moment it was asked' },
    gsc_links: { label: 'your Search Console link export', how: 'the sample of links Google shows you; it is a sample, not the whole list' },
    ga4: { label: 'Google Analytics 4', how: 'visits measured on your site by your own GA4 property' },
    serp: { label: 'a live Google results page', how: 'one results page read through DataForSEO at that moment, from one country and one device' },
    kwdata: { label: 'Google Ads keyword data (through DataForSEO)', how: 'the provider\'s monthly search volume and cost per click; a provider estimate for a single keyword, not a measurement of your site' },
    backlink_index: { label: 'the DataForSEO backlink index', how: 'one crawler\'s index of the web: it finds much of the web, never all of it' },
    bing: { label: 'Bing Webmaster Tools', how: 'Bing\'s own figures for the site it has verified' },
    link_graph: { label: 'the Common Crawl web graph', how: 'a public crawl of the web, released every few months' },
    ahrefs: { label: 'the Ahrefs Domain Rating API', how: 'Ahrefs\' own 0-100 rating of a domain' },
    trends: { label: 'Google Trends', how: 'a relative index of search interest (100 = the peak of the period), not a count of searches' },
    ai_engines: { label: 'the AI assistants themselves', how: 'the answers ChatGPT, Gemini, Google AI Mode and the others gave to the questions in your panel' },
    ai_db: { label: 'the DataForSEO AI-answer database', how: 'a database of AI answers and the brands they name' },
    own_check: { label: 'our own fetch of the page', how: 'we requested the page ourselves and read what came back' },
    draft: { label: 'the finished draft itself', how: 'counted in the text this run wrote, before anybody published it' },
    crawl: { label: 'our crawl of your website', how: 'the pages we could reach and read on your site' },
    crux: { label: 'the Chrome User Experience Report', how: 'speed as real Chrome visitors experienced it over 28 days' },
    pagespeed: { label: 'Google PageSpeed Insights (Lighthouse)', how: 'one simulated mobile load in a lab, not what your visitors felt' },
    rdap: { label: 'the domain registry (RDAP, else WHOIS)', how: 'the registry\'s own record of when a domain was registered' },
    gbp: { label: 'Google Business Profile', how: 'the public listing Google holds for the business' },
    wikidata: { label: 'Wikidata', how: 'the public knowledge base search engines read' },
    web: { label: 'public web pages we read', how: 'pages we fetched and quoted; nothing behind a login' },
    you: { label: 'what you told us', how: 'the business profile, the monthly check-in or the forms you filled in' },
    model: { label: 'a model on top of measured data', how: 'computed from measured numbers with a published formula, not measured itself' },
    none: { label: MISSING, how: 'this figure reached the report without its source: treat it as unverified' },
  };
  // how the figure was arrived at. The words are the ones G6 / G8 / G28 already use.
  const BASIS = {
    measured: 'measured',
    calibrated: 'calibrated against your own measured data',
    modelled: 'modelled, not measured',
    one_sample: 'one sample, not an average',
    estimated: 'estimated',
    reported: 'reported by the source',
    unknown: MISSING,
  };
  const S = (v) => String(v == null ? '' : v);
  const fmt = (v) => (Number(v) || 0).toLocaleString('en-GB');
  const esc1 = (s) => S(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const src = (k) => SOURCES[k] || SOURCES.none;
  // "2026-09-15 to 2026-10-12 (28 days)" - the period a figure covers, never an empty string
  const range = (r, label) => { const o = r || {}; const a = S(o.start), b = S(o.end);
    if (!a && !b) return label ? S(label) : 'period not recorded';
    if (a && b) { const d = Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 864e5) + 1;
      return a + ' to ' + b + (Number.isFinite(d) && d > 0 ? ' (' + d + ' day' + (d === 1 ? '' : 's') + ')' : ''); }
    return 'to ' + (b || a); };
  const asOf = (at) => { const d = S(at).slice(0, 10); return d ? 'as of ' + d : 'date not recorded'; };
  const days = (n, end) => (Number(n) || 0) + ' days' + (S(end).slice(0, 10) ? ' to ' + S(end).slice(0, 10) : '');
  const sample = (n, unit) => (n == null || n === '' || !Number.isFinite(Number(n))) ? 'sample not recorded' : fmt(n) + (unit ? ' ' + S(unit) : '');
  // one figure's lineage, as structured fields beside the value
  const of = (figure, source, o) => { const x = o || {}; const key = SOURCES[source] ? source : 'none';
    const basis = BASIS[x.basis] ? x.basis : (key === 'none' ? 'unknown' : 'measured');
    return { figure: S(figure), source: key, source_label: src(key).label, source_how: src(key).how,
      period: S(x.period) || 'period not recorded', sample: x.sample == null ? 'sample not recorded' : S(x.sample),
      basis, basis_label: BASIS[basis], note: S(x.note) };
  };
  // a figure whose source nobody recorded: say exactly that instead of inventing one
  const unknown = (figure, why) => ({ figure: S(figure), source: 'none', source_label: MISSING, source_how: src('none').how,
    period: '', sample: '', basis: 'unknown', basis_label: MISSING, note: S(why) });
  // "Google Search Console · 2026-09-15 to 2026-10-12 (28 days) · 1,240 impressions · measured"
  const note = (l) => { const x = l || {}; const lbl = x.source_label || MISSING;
    return [lbl, x.period, x.sample, x.basis_label === lbl ? '' : x.basis_label, x.note].filter(Boolean).join(' · '); };
  const isHonest = (l) => !!l && (l.basis !== 'unknown' || note(l).indexOf(MISSING) >= 0);
  // ---- the evidence half of the same rule (R10, promoted to the class by lineage_lint.py, 2026-10-15) ----
  // A finding is a figure like any other: it may not be shown without the thing that shows it. R10 was exactly this - Google
  // retired the Mobile Usability report, the API answered VERDICT_UNSPECIFIED for every page, and the audit raised a HIGH finding
  // on 45 of 47 pages whose evidence string was "/:  | /whatwedo/ai-automation: " - punctuation and nothing else. So the test is
  // not `evidence !== ''`: a string that is only separators, brackets or a bare "0" carries no evidence either.
  const hasEvidence = (f) => {
    const ev = S((f || {}).evidence).replace(/<[^>]*>/g, ' ');     // markup is not evidence
    return /[A-Za-z]|[1-9]/.test(ev.replace(/[\s;|,.:·\-–—()\[\]\/]+/g, ' '));
  };
  // the findings that may be shown, and the titles of the ones held back. `allow` names a title that is evidence in itself
  // (a count in the title, a note about data that could not be collected); everything else has to carry its own.
  const unevidenced = (list, o) => { const x = o || {}; const allow = (x.allow || []).map(S);
    return (list || []).filter(f => f && !hasEvidence(f) && allow.indexOf(S(f.title)) < 0).map(f => S(f.title || f.id || 'untitled')); };
  const evidenced = (list, o) => { const x = o || {}; const allow = (x.allow || []).map(S);
    const keep = (list || []).filter(f => f && (hasEvidence(f) || allow.indexOf(S(f.title)) >= 0));
    if (typeof x.onDrop === 'function') { const d = unevidenced(list, o); if (d.length) x.onDrop(d); }
    return keep; };
  const evidenceNote = (dropped) => (dropped || []).length
    ? (dropped.length + ' finding(s) were left out because nothing was measured to show them: ' + dropped.slice(0, 5).join(', ')) : '';
  const html = (l) => '<span style="color:#64748b;font-size:11px">' + esc1(note(l)) + '</span>';
  const line = (l) => '<div style="color:#64748b;font-size:11px;margin-top:2px">' + esc1(note(l)) + '</div>';
  // the block under a report: one row per figure, so no number is left without a source, a period and a sample
  const block = (list, o) => { const rows = (list || []).filter(Boolean); const x = o || {};
    const td = 'style="padding:3px 8px;border:1px solid #cbd5e1;font-size:11px;vertical-align:top;color:#334155"';
    const th = 'style="padding:3px 8px;border:1px solid #cbd5e1;background:#f1f5f9;text-align:left;font-size:11px"';
    if (!rows.length) return '';
    return '<h3 style="margin:18px 0 4px;font-size:13px;color:#0f172a">' + esc1(x.title || 'Where these numbers come from') + '</h3>'
      + '<table style="border-collapse:collapse;margin:4px 0;max-width:100%">'
      + '<tr><th ' + th + '>Figure</th><th ' + th + '>Source</th><th ' + th + '>Period</th><th ' + th + '>Sample</th><th ' + th + '>How it was arrived at</th></tr>'
      + rows.map(l => '<tr><td ' + td + '>' + esc1(l.figure) + '</td><td ' + td + '>' + esc1(l.source_label) + '</td><td ' + td + '>' + esc1(l.period || '-')
        + '</td><td ' + td + '>' + esc1(l.sample || '-') + '</td><td ' + td + '>' + esc1([l.basis_label, l.note].filter(Boolean).join(': ')) + '</td></tr>').join('')
      + '</table><p style="color:#64748b;font-size:11px;margin:4px 0">' + esc1(x.footer || 'A figure marked "' + BASIS.modelled + '" is computed, not counted; "' + MISSING + '" means the figure reached this report without its source and should be treated as unverified.') + '</p>';
  };
  return { of, unknown, note, html, line, block, range, asOf, days, sample, isHonest, hasEvidence, evidenced, unevidenced,
    evidenceNote, SOURCES, BASIS, MISSING };
})();
// ---- change test (G12, 2026-10-13, system review FIX_PLAN.md; CRITERIA_technical_tracking_reporting_ai_links.md 3.4) ----
// "We changed the page and clicks went up" is not a result: seasonality and Google's own updates move every page on a site at once
// (P1: CausalImpact, Brodersen et al. 2015 - measuring a change needs a control or a counterfactual; P2: even the most reliable test
// type SearchPilot publishes wins only about 2 times in 3). The Link Builder already measured a won link against a control group of
// the site's OTHER pages over the same weeks; this kit is that same comparison, lifted out so a PAGE CHANGE can be read the same way.
// The verdicts are graded and deliberately weak: "likely helped" / "possibly helped" / "no clear effect yet" / "too early to tell" /
// "can't tell". Nothing here ever says a change CAUSED anything - a control group narrows the alternatives, it does not prove a cause.
const CT = (() => {
  const LABELS = { likely_helped: 'Likely helped', possibly_helped: 'Possibly helped', no_effect_yet: 'No clear effect yet', too_early: 'Too early to tell', cant_tell: 'Can\'t tell' };
  const MIN_WEEKS = 6;          // a change read before 6 weeks says "too early": Google needs weeks to settle (P2: ~10 weeks per position for a link)
  const MIN_OTHERS = 3;         // fewer than 3 other pages to compare with = no usable control group, so the verdict can only be "possibly"
  const r1 = (n) => Math.round(10 * n) / 10;
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
  const S = (v) => String(v == null ? '' : v);
  const NOTES = {
    link: { early: 'read at 6, 10 and 16 weeks after the link went live', no_data: 'the page had no search impressions before or after the link' },
    page: { early: 'read at 6, 10 and 16 weeks after the change', no_data: 'the page had no search impressions before or after the change' },
  };
  const label = (v) => LABELS[v] || S(v);
  /**
   * One change, against the control group of the site's other pages over the same window. Positions: lower is better, so a positive
   * `page_change` means the page moved UP. `others` are the control pages' own moves (before - after), unrounded.
   * o: { weeks, base, now, others, joint, kind, min_weeks, min_others, no_data, early }
   */
  const compare = (o) => {
    const x = o || {}; const kind = NOTES[x.kind] ? x.kind : 'page';
    const minWeeks = x.min_weeks == null ? MIN_WEEKS : x.min_weeks, minOthers = x.min_others == null ? MIN_OTHERS : x.min_others;
    const weeks = Math.max(0, Math.floor(Number(x.weeks) || 0));
    const out = { weeks, base_position: 0, position: 0, page_change: 0, control_change: 0, control_spread: 0, control_pages: 0, effect: 0, verdict: '', verdict_label: '', note: '' };
    if (weeks < minWeeks) { out.verdict = 'too_early'; out.note = S(x.early) || NOTES[kind].early; out.verdict_label = label(out.verdict); return out; }
    const base = x.base == null || x.base === '' ? null : Number(x.base), now = x.now == null || x.now === '' ? null : Number(x.now);
    if (!Number.isFinite(base) || !Number.isFinite(now) || base <= 0 || now <= 0) {
      out.verdict = 'cant_tell'; out.note = S(x.no_data) || NOTES[kind].no_data; out.verdict_label = label(out.verdict); return out; }
    const others = (x.others || []).map(Number).filter(Number.isFinite);
    out.base_position = r1(base); out.position = r1(now); out.page_change = r1(out.base_position - out.position);
    const mid = median(others);
    out.control_change = r1(mid); out.control_spread = r1(median(others.map(d => Math.abs(d - mid)))); out.control_pages = others.length;
    out.effect = r1(out.page_change - out.control_change);
    const joint = Number(x.joint) || 0;
    out.verdict = others.length < minOthers ? (out.effect > 1 ? 'possibly_helped' : 'no_effect_yet')
      : out.effect > Math.max(1, 2 * out.control_spread) && !joint ? 'likely_helped'
      : out.effect > Math.max(0.5, out.control_spread) ? 'possibly_helped' : 'no_effect_yet';
    out.verdict_label = label(out.verdict);
    out.note = (joint ? (kind === 'link' ? 'another link to this page within 4 weeks (credit shared); ' : 'another change to this page within 4 weeks (credit shared); ') : '')
      + (others.length < minOthers ? 'few other pages to compare with; ' : '')
      + 'position ' + out.base_position + ' → ' + out.position + ' vs the site\'s other pages ' + (out.control_change >= 0 ? '+' : '') + out.control_change;
    return out;
  };
  const method = 'Each change is dated and read against a control group: the same page\'s average Google position before and after, minus what the site\'s OTHER pages did over the same weeks. That removes the part of the move that was the season, the market or a Google update. "Likely helped" means the page beat its control group by more than twice the spread of the control group itself and nothing else changed on that page in the same four weeks; "possibly helped" means it beat the control group by less than that; "no clear effect yet" means it did not. A control group narrows the alternatives: it is never proof of cause.';
  const summary = (rows) => { const list = (rows || []); const by = (v) => list.filter(r => r.verdict === v).length;
    return { total: list.length, likely_helped: by('likely_helped'), possibly_helped: by('possibly_helped'), no_effect_yet: by('no_effect_yet'), too_early: by('too_early'), cant_tell: by('cant_tell'),
      read: list.filter(r => !['too_early', 'cant_tell'].includes(r.verdict)).length }; };
  return { compare, label, summary, method, LABELS, NOTES, MIN_WEEKS, MIN_OTHERS, r1, median };
})();
// RV-1 (2026-10-21, pre-launch run on techand.ai): the pages that no longer answer. The report told the owner to make a 404 page "the single
// page" for a search, to link to it from another 404 page and to watch a third; the first thing to say was "redirect the old addresses".
// The inventory now carries what each address answered (Status Targets / Fetch Page Status, SM.isGone): the gone ones are ONE priority-1
// action with the page each should redirect to (_gone.js), and no other action, list or brief fact may point at them.
// ---- RV-1 (2026-10-21, pre-launch run on techand.ai): PAGES THAT ARE GONE, ONE MESSAGE EVERYWHERE (inlined where a node asks for the GONE kit marker) ----
// The site was rebuilt: Search Console still showed ~34 old addresses (2-3k of 5.7k impressions) that answer 404 (the bare host 308s to
// www, which 404s) and nothing redirects them. The audit filed some as "redirect somewhere else" (Low), the weekly site report told the
// owner to make one of them "the single page" for a search, the AI visibility brief said "build on your existing D365 pages" and AI
// Growth sent them to Bing. The first thing the owner has to hear is one sentence: these addresses are gone, redirect each to this page.
// This kit holds that sentence, the suggested target of each redirect and the redirect files, so every report says the same thing:
//   GONE.isGone(status)            404 / 410 after following redirects (a bot wall, a timeout or a 5xx is NOT gone: not known)
//   GONE.plan(dead, live, home)    [{ from_url, from, to, to_url, status, impressions, clicks, match }] most impressions first
//   GONE.finding(plan, o)          the audit finding (one title, one fix) with the full list in `redirects`
//   GONE.action(plan)              the weekly / AI report action (priority 1)
//   GONE.files(plan, today)        { csv, nginx, htaccess } for the fix pack
//   GONE.keyOf(u) / GONE.drop(list, set, pick)   host-agnostic address key, and "leave the gone addresses out of this list"
// Customer text: plain words, no dashes used as punctuation, no ellipsis.
const GONE = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const isGone = (st) => { const n = n0(st); return n === 404 || n === 410; };
  const keyOf = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const pathOf = (u) => S(u).replace(/^https?:\/\/[^\/]+/i, '').replace(/[?#].*$/, '').replace(/(.)\/+$/, '$1') || '/';
  const fmt = (v) => n0(v).toLocaleString('en-GB');
  // words that say nothing about which page an old address was about (places, filler, the generic page words of every site)
  const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'your', 'our', 'what', 'how', 'why', 'who', 'are', 'you', 'its', 'into', 'about', 'uae', 'dubai', 'abu', 'dhabi',
    'sharjah', 'emirates', 'united', 'arab', 'html', 'htm', 'php', 'aspx', 'page', 'pages', 'index', 'www', 'com', 'new', 'best', 'top', 'guide', 'complete', 'every', 'must']);
  const stem = (t) => t.length >= 5 ? t.replace(/(ations?|ings?|ants?|ers?)$/, '').replace(/s$/, '').replace(/e$/, '') : t;   // services = service, operations = operation
  const words = (s) => [...new Set(S(s).toLowerCase().replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(t => t.length > 2 && !STOP.has(t)).map(stem))];
  // the closest live page: the one sharing the most specific words with the old address (a word most live pages carry counts for little);
  // without one, the section page the old address sat under when that page is live, else the home page, and the match says which it was
  const plan = (dead, live, home) => {
    const deadKeys = new Set((Array.isArray(dead) ? dead : []).map(d => keyOf(d.url || d.from_url)));
    const L = (Array.isArray(live) ? live : []).map(p => ({ url: S(p.url), path: pathOf(p.url), title: S(p.title || p.h1), status: p.status != null ? p.status : p.http_status }))
      .filter(p => p.url && !isGone(p.status) && !deadKeys.has(keyOf(p.url)));
    const homeUrl = S(home) || (L.find(p => p.path === '/') || {}).url || '/';
    const docs = L.filter(p => p.path !== '/').map(p => ({ p, w: new Set([...words(p.path.replace(/[\/_-]+/g, ' ')), ...words(p.title)]) }));
    const df = new Map(); for (const d of docs) for (const w of d.w) df.set(w, (df.get(w) || 0) + 1);
    const idf = (w) => Math.log(1 + (docs.length + 1) / (1 + (df.get(w) || 0)));
    const seen = new Set(); const out = [];
    for (const d0 of (Array.isArray(dead) ? dead : [])) {
      const url = S(d0.url || d0.from_url); const k = keyOf(url); if (!url || seen.has(k)) continue; seen.add(k);
      const path = pathOf(url); const want = words(path.replace(/[\/_-]+/g, ' '));
      let best = null;
      for (const d of docs) { const shared = want.filter(w => d.w.has(w)); if (!shared.length) continue;
        const score = shared.reduce((s, w) => s + idf(w), 0);
        if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && d.p.path.length < best.p.path.length)) best = { p: d.p, score, shared }; }
      const strong = best && (best.shared.length >= 2 || best.score >= 1.2);
      const parent = path.split('/').filter(Boolean).slice(0, -1).join('/');
      const section = parent ? L.find(p => p.path === '/' + parent) : null;
      const to = strong ? best.p : section || null;
      out.push({ from_url: url, from: path, to_url: to ? to.url : homeUrl, to: to ? to.path : '/', status: n0(d0.status || d0.http_status), impressions: n0(d0.impressions), clicks: n0(d0.clicks),
        match: strong ? 'same topic (shares "' + best.shared.slice(0, 3).join('", "') + '")' : section ? 'its section page' : 'home page (no live page matches it by name: use a better page if you have one)' });
    }
    return out.sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks || a.from.localeCompare(b.from));
  };
  const totals = (pl) => (pl || []).reduce((t, r) => ({ impressions: t.impressions + n0(r.impressions), clicks: t.clicks + n0(r.clicks) }), { impressions: 0, clicks: 0 });
  const line = (r) => r.from + (r.impressions ? ' (' + fmt(r.impressions) + ' impressions)' : '') + ' to ' + r.to;
  const TITLE = 'Pages Google still shows no longer answer: redirect them';
  const TITLE_UNSEEN = 'Known URLs outside the crawl no longer answer';
  const FIX = 'Add a permanent (301) redirect from each old address to the page suggested for it (redirects.csv in the fix pack lists every one, with nginx and Apache versions; use a better page where you have one), then take the old addresses out of the sitemap and the internal links.';
  // the audit finding: one title and one fix wherever a gone page is found; `o.note` is the sample the reading came from
  const finding = (pl, o) => {
    const x = o || {}; const t = totals(pl); const seen = (pl || []).filter(r => r.impressions > 0 || r.clicks > 0);
    const codes = [...new Set((pl || []).map(r => r.status).filter(Boolean))].map(c => 'HTTP ' + c).join(' / ') || 'HTTP 404';
    return { category: 'Crawlability & Indexing', severity: seen.length ? 'High' : 'Medium', title: seen.length ? TITLE : TITLE_UNSEEN,
      evidence: (pl || []).length + ' address(es) answer ' + codes + (x.via_redirect ? ' (' + x.via_redirect + ' of them only after a redirect to the main host)' : '') + ': '
        + (pl || []).slice(0, 5).map(r => r.from + ': HTTP ' + (r.status || 404) + (r.impressions ? ', ' + fmt(r.impressions) + ' impressions' : '')).join('; ')
        + ((pl || []).length > 5 ? '; and ' + ((pl || []).length - 5) + ' more' : '') + (x.note ? '. ' + x.note : '')
        + (seen.length ? '; ' + seen.length + ' of them still earn impressions in Search Console (' + fmt(t.impressions) + ' impressions and ' + fmt(t.clicks) + ' clicks in the last 28 days)' : ''),
      why: seen.length ? 'Google still shows these addresses in search, and every visitor who clicks them, and every link that points at them, lands on an error page. Until they redirect, the visibility they earned is lost, and Google drops them one by one.'
        : 'These addresses are in your sitemap or were known before, but they return an error. Visitors and crawlers that follow them hit a dead end, and the link value pointing at them is lost.',
      fix: FIX, sample_urls: (pl || []).slice(0, 5).map(r => r.from_url), affected_urls: (pl || []).slice(0, 200).map(r => r.from_url), affected_count: (pl || []).length || null,
      scope: 'page', scoring: true, source: x.source || 'gone', figure: '', redirects: (pl || []).slice(0, 200) };
  };
  const action = (pl) => { const t = totals(pl); if (!(pl || []).length) return null;
    return { priority: 1, type: 'redirect_gone', keyword: '', url: (pl[0] || {}).from_url || '',
      action: 'Redirect the ' + pl.length + ' old address(es) that now answer 404 (301 to the closest live page): ' + pl.slice(0, 4).map(line).join('; ') + (pl.length > 4 ? '; and ' + (pl.length - 4) + ' more' : '') + '.',
      why: 'Google still shows them (' + fmt(t.impressions) + ' impressions and ' + fmt(t.clicks) + ' clicks in the last 28 days), and every visit and every link to them ends on an error page. Do not work on these pages: they no longer exist.',
      redirects: pl.slice(0, 60) }; };
  const q = (v) => '"' + S(v).replace(/"/g, '""') + '"';
  const files = (pl, today) => { const L = (pl || []).filter(r => r.from && r.to && r.from !== r.to); if (!L.length) return null; const d = S(today) || new Date().toISOString().slice(0, 10);
    return { count: L.length,
      csv: 'from,to,http_status_now,impressions_28d,match\n' + L.map(r => [r.from, r.to, r.status || 404, r.impressions, r.match].map(q).join(',')).join('\n') + '\n',
      nginx: '# 301 redirects for addresses that no longer answer, found by the SEO audit on ' + d + '\n' + L.map(r => 'location = ' + r.from + ' { return 301 ' + r.to + '; }').join('\n') + '\n',
      htaccess: '# 301 redirects for addresses that no longer answer, found by the SEO audit on ' + d + '\n' + L.map(r => 'Redirect 301 ' + r.from + ' ' + r.to).join('\n') + '\n' }; };
  // leave the gone addresses out of a list (pick reads the address from an entry); returns { kept, dropped }
  const drop = (list, set, pick) => { const kept = [], dropped = []; const get = pick || ((x) => (x && typeof x === 'object') ? (x.url || x.page || x.u) : x);
    for (const x of (Array.isArray(list) ? list : [])) (set && set.has(keyOf(get(x))) ? dropped : kept).push(x); return { kept, dropped }; };
  // LR28-A (build section 214; production 2026-11-27, techand.ai): the page inventory held one address twice (a bare-host row of 2026-10-22 that
  // said 404 and was never read again, and the www row the weekly read keeps current, 200). A reader that takes "any row says 404" called a live
  // page gone. latest(rows) keeps ONE row per address (keyOf): the newest reading (status_at) with a status wins, a row with no status never
  // overrides one that has one. Every reader of raw seo_pages rows that asks "is it gone" reads through it.
  const latest = (rows) => { const m = new Map();
    for (const r of (Array.isArray(rows) ? rows : [])) { if (!r || !S(r.url)) continue; const k = keyOf(r.url); const o = m.get(k);
      const st = n0(r.http_status), ost = o ? n0(o.http_status) : 0;
      if (!o || (st && !ost) || (st && ost && S(r.status_at) > S(o.status_at))) m.set(k, r); }
    return [...m.values()]; };
  return { isGone, keyOf, pathOf, plan, finding, action, files, drop, totals, latest, TITLE, TITLE_UNSEEN, FIX };
})();
// G28 (2026-10-12, FIX_PLAN): a traffic alert fires on a STATISTICAL change, not on a fixed 30%. ST.change (two-sample Poisson z, 95% range)
// decides; a large move that is still inside sampling noise is reported as "watch". Google's own update dates are added as context.
const FORM_URL = 'http://localhost:5678/form/54f85234-172e-43e6-a84d-b5ecaa140e7d', API_URL = 'http://localhost:5678/webhook/seo-keyword-check';
const sites = $('Resolve Properties').all().map(i => i.json);
const siteModels = (() => { try { return $('Site Model (Site)').all().map(i => i.json).filter(m => m && m.site_id); } catch (e) { return []; } })();
const grab = (name) => { try { return $(name).all().map(i => i.json).filter(j => j && !j.skip && !j.error); } catch (e) { return []; } };
const gscAll = grab('Parse GSC'), ga4All = grab('Parse GA4'), inspAll = grab('Parse Inspection'), trendAll = grab('Parse Trends'), serpAll = grab('Parse Site SERP');
let ga4Reason = ''; try { const r = ($('GA4 Requests').first() || {}).json; if (r && r.skip) ga4Reason = r.reason || ''; } catch (e) {}
const gErr = (r) => { if (!r) return 'no response'; const e = r.error; if (!e) return null; if (typeof e === 'string') return e.slice(0, 200); const ctx = (e.context && e.context.data) || {}; const inner = (ctx.error && typeof ctx.error === 'object') ? ctx.error : null; return String((inner && inner.message) || (ctx.error_description ? String(ctx.error || 'error') + ': ' + ctx.error_description : '') || e.message || e.description || e.status || JSON.stringify(e)).slice(0, 200); };   // Google errors: the useful text sits in context.data (invalid_grant: account not found) or in error.message (PERMISSION_DENIED)
let acctErr = ''; try { const a = ($('GA4 Accounts').first() || {}).json || {}; if (a.error) acctErr = gErr(a); } catch (e) {}
const metricsHist = (() => { try { return $('Load Site Metrics').all().map(i => i.json).filter(r => r && r.site_id && !r.error); } catch (e) { return []; } })();
// G11 / G25 (2026-10-13): the daily key-page watch's rows and its site fingerprint, so the weekly report and the app's technical page show
// the same picture (the watch runs in its own workflow, SEO Agent — Page Watch, every morning)
const watchRows = grab('Load Page Watch (Site)').filter(r => r.site_id && r.url);
const watchCacheRows = grab('Load Watch Cache (Site)').filter(r => String(r.key || '').indexOf('watch:') === 0);
// G12: the stored rows the chart marks are computed from — pages that went live (seo_content_log) and the technical audits (seo_audits)
const logRowsAll = (() => { try { return $('Load Content Log').all().map(i => i.json).filter(r => r && r.site_id && !r.error); } catch (e) { return []; } })();
// CR26 fix round (M4): the ladder rows and Index coverage's rows for SP.settle (one read each per run; a failed read is an empty list)
const ladRowsSettle = (() => { try { return $('Load Ladders').all().map(i => i.json).filter(r => r && r.domain && !r.error); } catch (e) { return []; } })();
const idxRowsSettle = (() => { try { return $('Load Index Pages (Site)').all().map(i => i.json).filter(r => r && r.url && !r.error); } catch (e) { return []; } })();
const auditRowsAll = (() => { try { return $('Load Audits (Site)').all().map(i => i.json).filter(r => r && r.site_id && !r.error); } catch (e) { return []; } })();
const queryHist = (() => { try { return $('Load Query History').all().map(i => i.json).filter(r => r && r.site_id && r.tracked && !r.error); } catch (e) { return []; } })();
const now = new Date().toISOString();
const pct = (cur, prev) => prev > 0 ? Math.round((cur - prev) / prev * 100) : (cur > 0 ? null : 0);
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
const normD = (x) => String(x || '').toLowerCase().replace(/^www\./, '');
// v4.8 publish detection (Detect Published): pages found live this week, and whether storing them worked (onError nodes: read their output)
const detAll = (() => { try { return $('Detect Published').all().map(i => i.json).filter(x => x && x.site_id && Array.isArray(x.detected)); } catch (e) { return []; } })();
// D11 (2026-10-12): the week's page inventory (Page Inventory (Site)) rides in the site model, so the advice knows what the site already has
const invAll = (() => { try { return $('Page Inventory (Site)').all().map(i => i.json).filter(x => x && x.site_id && Array.isArray(x.pages)); } catch (e) { return []; } })();
const detErrors = (() => { const out = []; for (const nm of ['Save Detected (Log)', 'Mark Case Study Published (Detect)', 'Mark Ladder Published (Detect)']) { try { for (const i of $(nm).all()) if (i.json && i.json.error) out.push(nm + ': ' + gErr(i.json)); } catch (e) {} } return out; })();
const detFail = (() => { for (const nm of ['Publish Candidates', 'Sitemap Children (Detect)', 'Match Slugs (Detect)', 'Detect Published']) { try { const e = $(nm).all().find(i => i.json && i.json.error); if (e) return nm + ': ' + gErr(e.json); } catch (x) {} } return ''; })();   // a failed detection step never stops the report
const ukey = (u) => String(u || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/$/, '');   // host-agnostic
const kwKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// C9.5: a site whose rank protection is `on` (RST.clientVisible) gets no position alert for a search its stored state holds (watch / slipping / lost /
// recovering / parked: the rank protection card speaks for it). The states are those of the previous run (this run's are computed after this node);
// off, shadow, an unread switch: the alerts are exactly as before.
const rpProtect = (() => { try { return $('Load Rank Protect (Site)').all().map(i => i.json).filter(r => r && r.key && !r.error); } catch (e) { return null; } })();
const rpStates = (() => { try { return $('Load Keyword State (Site)').all().map(i => i.json).filter(r => r && r.key && r.site_id && !r.error); } catch (e) { return []; } })();
const rpHeldOf = (sid) => { if (!RST.clientVisible(RST.mode(rpProtect, sid))) return null;
  const h = new Set(rpStates.filter(r => String(r.site_id) === String(sid) && RST.isHeld(r.state)).map(r => RST.norm(r.keyword))); return h.size ? h : null; };
return sites.map((s, idx) => {
  const cfg = s.config || {}; const R = s.ranges;
  const baseModel = (siteModels.find(m => m.site_id === s.site_id) || {}).model || SM.from({ site_id: s.site_id, domain: s.domain }, {});
  const inv = invAll.find(x => x.site_id === s.site_id) || null;
  const model = inv ? SM.withPages(baseModel, inv.pages) : baseModel;
  // a live page that already answers this keyword: never "publish a new page", always "refresh that page" (D11)
  const covered = (kw, notUrl) => { const m = SM.matchPage(model, kw); return (m && ukey(m.url) !== ukey(notUrl)) ? m : null; };
  // P2-3 (2026-10-12, Phase 2 live check; D15): a ladder row stores the target URL with the host it was written with — 17 of techand.ai's 18
  // rows are bare-host — so the report and the brief told the owner to publish at a URL that 308-redirects. Every URL we PROMISE (a page that
  // is not live yet) goes onto the canonical host; a URL we OBSERVED (a published or already existing page, Search Console, the sitemap) keeps
  // the host it really has. The stored rows themselves are rewritten once by fix_ladder_hosts.py.
  const onHost = (u) => { const raw = String(u || '').trim(); if (!raw) return raw; const h = SM.helpers.hostOf(raw);
    return (h && SM.helpers.bare(h) === SM.helpers.bare(s.domain)) ? SM.siteUrl(model, SM.helpers.pathOf(raw)) : raw; };
  const promised = (p) => (p && !(p.page_exists || p.status === 'published')) ? { ...p, url: onHost(p.url) } : p;
  const gsc = gscAll.find(g => g.site_idx === idx) || null;
  const ga4 = ga4All.find(g => g.site_idx === idx) || null;
  const insp = inspAll.filter(x => x.site_idx === idx);
  const trends = trendAll.filter(x => x.site_idx === idx);
  const serpRows = serpAll.filter(x => normD(x.domain) === s.domain);
  const serpNow = { ...(s.serp_positions || {}) }; for (const r of serpRows) serpNow[r.keyword] = { position: Number(r.position), url: r.url, checked_at: r.checked_at, note: SU.unreadNote(r.snapshot_json) };   // SERP-GOTO (re-review N1)
  const gscKw = new Map(((gsc && gsc.tracked) || []).map(t => [t.keyword, t]));
  const tracked = (s.tracked || []).map(t => { const g = gscKw.get(t.keyword); const sp = serpNow[t.keyword];
    const hist = queryHist.filter(h => h.site_id === s.site_id && h.query === t.keyword).sort((a, b) => String(a.period_end).localeCompare(String(b.period_end))).map(h => r1(h.position)).slice(-12);
    return { ...t, gsc_position: g ? g.position : null, gsc_prev_position: g ? g.prev_position : null, clicks: g ? g.clicks : 0, impressions: g ? g.impressions : 0, prev_clicks: g ? g.prev_clicks : 0, prev_impressions: g ? g.prev_impressions : 0, page: g ? g.page : '',
      serp_position: sp ? sp.position : null, serp_url: sp ? sp.url : '', serp_checked_at: sp ? sp.checked_at : '', serp_note: sp && sp.position === -1 ? (sp.note || null) : null, history: hist }; });
  // pages found live this week replace their planned entry (live URL, published) or are added; they were inspected in this run
  const det = detAll.find(x => x.site_id === s.site_id) || null; const found = det ? det.detected : [];
  // R92 part 4 (2026-10-16, re-rating 2026-10-15): ONE rule with the Rank Tracker (Tracker_Report.js `coveredBy`): a ladder target that
  // a live page of the site already answers (SM.matchPage over this week's inventory) is reported AS that page. Before, this table read
  // only the ladder row ("/peppol-uae/ | writing | no page was written yet") while the Rank Tracker of the same morning said "the main
  // page is live: improve …/top-peppol-e-invoicing-software-features…". The planned URL and the ladder row's own state travel with it, so
  // a page written for that target is still told "do not publish it as a second URL" (D11) below.
  const coverLive = (p) => { if (!p || p.page_exists || p.status === 'published') return p; const c = covered(p.keyword, p.url); if (!c) return promised(p);
    return { ...p, url: c.url, planned_url: onHost(p.url), ladder_status: p.status, status: 'live (existing page)', page_exists: true, covered_by: c.url, covered_match: c.matched_by || '' }; };
  const basePages = (s.ladder_pages || []).map(p => { const f = found.find(f => kwKey(f.keyword) === kwKey(p.keyword) && (!f.ladder_id || !p.ladder_id || f.ladder_id === p.ladder_id)); return f ? { ...p, url: f.url, status: 'published', page_exists: true, detected: true } : coverLive(p); });
  for (const f of found) if (!basePages.some(p => ukey(p.url) === ukey(f.url))) basePages.push({ url: f.url, keyword: f.keyword, rung: 0, status: 'published', ladder_id: f.ladder_id || '', page_exists: true, detected: true });
  // G25 (2026-10-13): an inspection the quota did not reach, or one that failed, is "not checked" — never "not indexed" (`skipped` / `not_checked`)
  const pages = basePages.map(p => { const i = insp.find(x => ukey(x.url) === ukey(p.url) && !x.skipped && !x.inspect_error) || insp.find(x => ukey(x.url) === ukey(p.url)); /* C-15: host-agnostic (a promised www URL, an inspected bare-host one) */ const asked = !!i && !i.skipped && !i.inspect_error;
    return { ...p, inspected: asked, indexed: asked ? !!i.indexed : null, verdict: asked ? i.verdict : '', coverage: asked ? i.coverage : '', last_crawl: asked ? i.last_crawl : '', canonical_ok: asked ? i.canonical_ok : null,
      google_canonical: asked ? i.google_canonical : '', mobile_usable: asked ? i.mobile_usable : null, rich_results: asked ? i.rich_results : [],
      inspect_error: asked ? null : (i ? (i.not_checked || i.inspect_error) : (s.gsc_connected ? 'not inspected' : 'Search Console not connected')) }; });
  // C-15 (re-rating 2026-10-17): ONE row per page. Several ladder rows answered by one existing page, a planned URL on the bare host and the
  // same page on www, or a page found live beside its ladder row all became the same URL after the rewrites above, so exec 787 listed two
  // pages twice in the index table and raised each "Page not indexed" alert twice. Rows are merged by host-agnostic URL (the live / inspected
  // one kept, the other keywords carried as `also_keywords`), before any alert or action is made from them.
  { const byU = new Map(), rank = (x) => ((x.page_exists || x.status === 'published') ? 2 : 0) + (x.inspected ? 1 : 0);
    for (const p of pages) { const k = ukey(p.url); const o = byU.get(k);
      if (!o) { byU.set(k, p); continue; }
      const [keep, drop] = rank(p) > rank(o) ? [p, o] : [o, p];
      keep.also_keywords = [...new Set([...(keep.also_keywords || []), ...(drop.also_keywords || []), drop.keyword].filter(x => x && x !== keep.keyword))]; byU.set(k, keep); }
    pages.splice(0, pages.length, ...byU.values()); }
  // C-15: a planned page Google itself reports "Submitted and indexed" IS live (/dynamics-365-crm-uae was shown "planned" beside that
  // verdict): the inspection is the evidence, the ladder row's word is not
  for (const p of pages) if (!(p.page_exists || p.status === 'published') && p.inspected && p.indexed === true) { p.ladder_status = p.ladder_status || p.status; p.status = 'live (indexed by Google)'; p.page_exists = true; }
  // pages not live yet are reported as such, never as 'not indexed'
  // R1 (2026-10-13): "written, not published yet" only when seo_content_log says the page was written (Site Plan's `written`); a ladder row
  // that merely says `writing` is a promise — a refused page run leaves exactly that, and the note says what happened.
  // R111 (2026-10-16): a draft whose last quality round failed is neither "written, not published yet" nor "no page was written yet"
  for (const p of pages) if (!(p.page_exists || p.status === 'published')) { p.inspect_error = (['writing', 'written', 'not_ready'].includes(p.status) && p.written) ? 'written, not published yet' : (['writing', 'written', 'not_ready'].includes(p.status) && p.not_ready) ? ('written, but the draft did not pass the quality check — fix it and run it again' + ((p.qa_reasons || []).length ? ': ' + String(p.qa_reasons[0]).slice(0, 160) : '')) : p.status === 'writing' ? ('no page was written yet' + (p.status_note ? ': ' + String(p.status_note).slice(0, 160) : '')) : 'planned, not written yet'; p.indexed = null; }
  for (const p of pages) if (p.covered_by && !p.inspected) p.inspect_error = 'not inspected this week; this existing page answers the search the ladder planned ' + (p.planned_url || 'a new page') + ' for';
  // ---- alerts ----
  // G28: `drop` is no longer the test, it is the line between a medium and a high alert. The test is ST.change: enough events in the two
  // periods together (min_events), a change beyond 95% sampling noise (|z| >= 1.96) and a size worth reporting (min_pct).
  // G28 follow-up (2026-10-12, FIX_PLAN section 3.8): a big move that is not significant is a **medium** alert worded as "Watch", with the
  // counts of both periods named as "small numbers" — a site with 20 clicks a month still hears that it halved (and the line reaches
  // seo_site_metrics.alerts and the app, which keep medium and high), while never being told as a fact that its traffic fell. It can never
  // reach the high band, however large the percentage: only a statistically real fall does.
  const alerts = []; const drop = cfg.alert_drop_pct || 30; const minPct = cfg.alert_min_pct || 10;
  const upd = ST.updateNote(R.current);
  const stat = { clicks: null, impressions: null, sessions: null };
  const countAlert = (key, label, cur, prev, minEvents, level) => {
    const ch = ST.change(cur, prev, { min_events: minEvents, min_pct: minPct }); stat[key] = ch;
    if (ch.direction !== 'down' || !ch.big) return ch;
    // G28 follow-up (2026-10-13): the figures were already there; the alert now also says WHAT was tested and with WHICH test (ST.tested,
    // without repeating the z and the range the sentence already prints)
    const basis = ST.tested(ch, { stats: false, source: key === 'sessions' ? 'Google Analytics 4 organic sessions' : 'Search Console ' + label.toLowerCase() });
    if (ch.real) alerts.push({ level: Math.abs(ch.pct) >= drop ? 'high' : level, text: label + ' fell ' + Math.abs(ch.pct) + '% (' + prev + ' → ' + cur + ' in 28 days' + (ch.ci ? '; 95% range ' + ch.ci[0] + '% to ' + ch.ci[1] + '%' : '') + ', z ' + ch.z + ')' + basis + upd, stat: key, tested: basis });   // no range when one period is zero (the log-ratio is undefined)
    else if (ch.watch) alerts.push({ level: 'medium', text: 'Watch: ' + label.toLowerCase() + ' are ' + Math.abs(ch.pct) + '% lower (' + prev + ' → ' + cur + ' in 28 days). Small numbers: ' + (prev + cur) + ' ' + label.toLowerCase() + ' over both periods together, so a swing this size happens by chance (z ' + ch.z + ') — worth a look, not a confirmed fall' + basis + upd, stat: key, small_numbers: true, tested: basis });
    return ch;
  };
  if (!s.gsc_connected) alerts.push({ level: 'setup', text: 'Search Console is not connected: ' + (s.gsc_error || 'no property found') });
  if (gsc && gsc.errors.length) alerts.push({ level: 'medium', text: 'Some Search Console requests failed: ' + gsc.errors.slice(0, 3).join('; ') });
  if (gsc) countAlert('clicks', 'Search clicks', gsc.totals.cur.clicks, gsc.totals.prev.clicks, cfg.alert_min_click_events || 40, 'medium');
  if (gsc) countAlert('impressions', 'Impressions', gsc.totals.cur.impressions, gsc.totals.prev.impressions, cfg.alert_min_impression_events || 400, 'medium');
  if (ga4) countAlert('sessions', 'Organic sessions', ga4.organic.cur.sessions, ga4.organic.prev.sessions, cfg.alert_min_session_events || 40, 'medium');
  if (ga4 && ga4.errors.length) alerts.push({ level: 'medium', text: 'Some GA4 requests failed: ' + ga4.errors.slice(0, 3).join('; ') });
  for (const p of pages) if (p.inspected && p.indexed === false && (p.page_exists || p.status === 'published')) alerts.push({ level: p.detected ? 'info' : 'high', text: 'Page not indexed: ' + p.url + ' (' + (p.coverage || p.verdict || 'not indexed') + ')' + (p.detected ? ' — found live this week; request indexing to speed it up' : '') });   // a page that just went live is not alarming yet
  for (const p of pages) if (p.inspected && p.indexed && p.canonical_ok === false) alerts.push({ level: 'medium', text: 'Google picked another canonical for ' + p.url });
  // R59 (2026-10-16, re-rating 2026-10-15; the Site Tracker's path of the audit's defect): the canonical alert above looks only at INDEXED
  // pages, and the inspection's `canonical_ok` is host-AGNOSTIC (_page_watch.js) — so a page Google keeps under the bare host while the
  // site redirects to and names www (exec 634: three pages "Duplicate, Google chose different canonical than user", Google's canonical
  // https://techand.ai/…) could never raise anything here. Every inspected page of this run is read, not only the ladder pages, and the
  // split is named for what it is: Google chose the other host, so the fix is the sitemap and the internal links, not "request indexing".
  const hostSplit = (() => { const own = SM.helpers.bare(model.canonical_host || s.domain); const want = String(model.canonical_host || '').toLowerCase();
    const rows = insp.filter(x => x && x.url && x.google_canonical && !x.skipped && !x.inspect_error).filter(x => {
      const hu = String(SM.helpers.hostOf(x.url) || '').toLowerCase(), hg = String(SM.helpers.hostOf(x.google_canonical) || '').toLowerCase();
      // TR28-F H12 (techand.ai 2026-11-26): an inspected address on the OTHER host whose Google canonical is the site's own host is a working
      // redirect, not a split ("Make Google use www.x in place of www.x"): only a Google canonical on a host the site does not name counts
      return hu && hg && hu !== hg && (!want || hg !== want) && SM.helpers.bare(hu) === own && SM.helpers.bare(hg) === own && ukey(x.url) === ukey(x.google_canonical); });
    const hosts = [...new Set(rows.map(x => String(SM.helpers.hostOf(x.google_canonical)).toLowerCase()))];
    const origin = (u) => (String(u || '').match(/^https?:\/\/[^\/?#]+/i) || [''])[0];   // an observed URL's own scheme and host, never rebuilt by hand (D15)
    return rows.length ? { pages: rows.map(x => ({ url: x.url, google_canonical: x.google_canonical, indexed: !!x.indexed, coverage: x.coverage || '' })), google_host: hosts[0], site_host: want || String(SM.helpers.hostOf(rows[0].url)).toLowerCase(),
      google_home: origin(rows[0].google_canonical), site_home: SM.siteUrl(model, '/').replace(/\/$/, ''), checked: insp.filter(x => !x.skipped && !x.inspect_error).length } : null; })();
  if (hostSplit) alerts.push({ level: 'medium', stat: 'host_split', text: 'Google keeps ' + hostSplit.pages.length + ' of the ' + hostSplit.checked + ' pages it was asked about under ' + hostSplit.google_home + ' — the other host — although your site serves and names ' + hostSplit.site_home + ' as canonical (Google chose a different canonical than yours): '
    + hostSplit.pages.slice(0, 3).map(x => x.google_canonical).join(', ') + (hostSplit.pages.length > 3 ? ' and ' + (hostSplit.pages.length - 3) + ' more' : '') + '. Those pages are shown under the other host, not missing from Google.' });
  // G28 follow-up (2026-10-13): the last fixed threshold in the site tracking. Search Console's position is an impression-weighted 28-day
  // average, so "5 places" on 12 impressions is one search, not a drop. ST.position needs min_impressions in BOTH periods before it calls a
  // move real, tests the same keyword's clicks over the same two periods, and the alert says what was tested and how sure it is.
  const rpHeld = rpHeldOf(s.site_id);
  for (const t of tracked) {
    if (!(t.gsc_position > 0 && t.gsc_prev_position > 0 && t.gsc_prev_position <= 20)) continue;
    if (rpHeld && rpHeld.has(RST.norm(t.keyword))) continue;
    const pc = ST.position(t.gsc_position, t.gsc_prev_position, { impressions: t.impressions, prev_impressions: t.prev_impressions, clicks: t.clicks, prev_clicks: t.prev_clicks,
      min_impressions: cfg.alert_min_position_impressions || 50, min_places: cfg.alert_min_places || 5 });
    if (pc.direction !== 'down' || !pc.big) continue;
    const moved = '"' + t.keyword + '" slipped from #' + r1(pc.prev) + ' to #' + r1(pc.cur) + ' (' + pc.places + ' places)';
    if (pc.real) alerts.push({ level: t.gsc_prev_position <= 10 ? 'medium' : 'info', text: moved + '. ' + pc.basis + '.' + ST.tested(pc.clicks, { source: 'Search Console clicks for this search' }) + upd, stat: 'position', keyword: t.keyword, tested: pc.basis });
    else alerts.push({ level: 'info', text: 'Watch: ' + moved + ', measured on too little data to call it a drop. ' + pc.basis + '.' + upd, stat: 'position', keyword: t.keyword, small_numbers: true, tested: pc.basis });
  }
  for (const t of tracked) if (!(rpHeld && rpHeld.has(RST.norm(t.keyword))) && t.serp_position > 0 && t.gsc_position && Math.abs(t.serp_position - t.gsc_position) >= 10) alerts.push({ level: 'info', text: '"' + t.keyword + '": live check #' + t.serp_position + ' vs Search Console average #' + r1(t.gsc_position) + ' — positions vary by location and device' });
  if (!ga4) alerts.push({ level: 'setup', text: 'Google Analytics 4 is not connected: ' + (acctErr || ga4Reason || 'no property id given or detected') });
  const notices = s.console_alerts || []; const ck = s.last_checkin || null;
  for (const n of notices) alerts.push({ level: n.severity === 'critical' ? 'high' : n.severity === 'high' ? 'high' : 'medium', text: 'Search Console notice (' + String(n.received_at).slice(0, 10) + '): ' + n.subject });
  if (ck && ck.manual_action && !notices.some(n => n.kind === 'manual_action')) alerts.push({ level: 'high', text: 'Manual action reported in the ' + ck.month + ' check-in' });
  if (ck && ck.security_issue && !notices.some(n => n.kind === 'security')) alerts.push({ level: 'high', text: 'Security issue reported in the ' + ck.month + ' check-in' });
  if (found.length && detErrors.length) alerts.push({ level: 'medium', text: 'Pages found live on the site could not be recorded (' + detErrors[0] + '); report them with "I published a page"' });
  // B7-2 (2026-10-15, benchmark area 7): a device or a country falling on its own disappears inside a site-wide total. The split is
  // free and first-party (Search Analytics `device` / `country`), the same statistical bar as every other alert applies (ST.change),
  // and a split Google did not answer says so instead of showing an empty table that would read as "no phone traffic".
  const DEVICE_LABEL = { DESKTOP: 'desktop', MOBILE: 'phones', TABLET: 'tablets' };
  for (const d of (((gsc && gsc.devices) || {}).rows || []).filter(d => d.change && d.change.real && d.change.direction === 'down').slice(0, 2))
    alerts.push({ level: d.share >= 25 ? 'medium' : 'info', stat: 'device', key: d.key,
      text: 'Search clicks from ' + (DEVICE_LABEL[d.key] || String(d.key).toLowerCase()) + ' fell ' + Math.abs(d.change.pct) + '% (' + d.prev_clicks + ' \u2192 ' + d.clicks
        + ' in 28 days; ' + d.share + '% of your clicks).' + ST.tested(d.change, { source: 'Search Console clicks on ' + (DEVICE_LABEL[d.key] || String(d.key).toLowerCase()) }),
      tested: ST.tested(d.change, { source: 'Search Console clicks on ' + (DEVICE_LABEL[d.key] || String(d.key).toLowerCase())}) });
  for (const c of (((gsc && gsc.countries) || {}).rows || []).filter(c => c.change && c.change.real && c.change.direction === 'down' && c.share >= 10).slice(0, 1))
    alerts.push({ level: 'info', stat: 'country', key: c.key,
      text: 'Search clicks from ' + String(c.key).toUpperCase() + ' fell ' + Math.abs(c.change.pct) + '% (' + c.prev_clicks + ' \u2192 ' + c.clicks + ' in 28 days; ' + c.share + '% of your clicks).'
        + ST.tested(c.change, { source: 'Search Console clicks from ' + String(c.key).toUpperCase() }) });
  if (detFail) alerts.push({ level: 'info', text: 'Publish detection failed this week (' + detFail.slice(0, 160) + '); report published pages with "I published a page"' });
  if (det && det.candidates && !(det.sitemap || {}).ok) alerts.push({ level: 'info', text: 'Publish detection could not read the sitemap (' + ((det.sitemap || {}).error || 'no sitemap') + '); report published pages with "I published a page"' });
  // ---- actions (deterministic; the AI brief words them for the owner) ----
  const actions = []; const apiBase = { country: s.country || '', domain: s.domain, email: s.email || '' };
  // ---- RV-1: the gone pages, with their Search Console traffic, and the one action that names them ----
  const cannibalLive = (() => { const keysG = new Set(SM.gonePages(model).map(p => GONE.keyOf(p.url)));
    return ((gsc && gsc.cannibal) || []).map(c => ({ ...c, pages: (c.pages || []).filter(p => !keysG.has(GONE.keyOf(p.page))) })).filter(c => c.pages.length >= 2); })();
  const goneRows = SM.gonePages(model); const goneKeys = new Set(goneRows.map(p => GONE.keyOf(p.url)));
  const isGoneUrl = (u) => !!u && goneKeys.has(GONE.keyOf(u));
  const trafficBy = new Map(); for (const p0 of ((gsc && gsc.pages) || [])) { const k = GONE.keyOf(p0.page); const t = trafficBy.get(k) || { impressions: 0, clicks: 0 }; t.impressions += Number(p0.impressions) || 0; t.clicks += Number(p0.clicks) || 0; trafficBy.set(k, t); }
  const liveForRedirect = SM.pages(model).filter(p => !SM.isGone(p) && !SM.isMoved(p) && (p.source === 'sitemap' || (Number(p.http_status) >= 200 && Number(p.http_status) < 300)));
  // production review 2026-11-12 (F-03, section 189): the 301 advice names only the pages two reads found gone, the newer this week (Page
  // Inventory `gone_confirmed`); a stored 404 nobody read again is not advised on (11 of them answered 200 on 2026-11-12)
  const confirmedG = inv && Array.isArray(inv.gone_confirmed) ? new Set(inv.gone_confirmed.map(u => GONE.keyOf(u))) : null;
  const goneAdvise = confirmedG ? goneRows.filter(p => confirmedG.has(GONE.keyOf(p.url))) : goneRows;
  const gone_pages = GONE.plan(goneAdvise.map(p => ({ url: p.url, status: p.http_status, ...(trafficBy.get(GONE.keyOf(p.url)) || {}) })), liveForRedirect, SM.siteUrl(model, '/'));
  { const ga = GONE.action(gone_pages); if (ga) actions.push(ga); }
  const pageBody = (keyword, url, page_type) => ({ mode: 'keyword', keyword, page_type: page_type || 'Service Page', ...apiBase, existing_page_url: url || '', receive: ['Keyword Report', 'Page Content'] });
  // B4-3: the search a page is really refreshed FOR — the query that brings it the most impressions, from this run's own
  // Search Console rows. A refresh with no search behind it is a rewrite nobody asked for.
  const ukeyQ = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/$/, '');
  const topQueryOf = (url) => ((gsc && gsc.queries) || []).filter(q => q.page && ukeyQ(q.page) === ukeyQ(url) && q.query)
    .sort((a, b) => (Number(b.impressions) || 0) - (Number(a.impressions) || 0))[0] || null;
  const sa = cfg.service_account_email || '(the service-account e-mail: ask your administrator)';
  for (const n of notices.filter(n => n.kind === 'manual_action' || n.kind === 'security').slice(0, 2)) actions.push({ priority: 1, type: n.kind, action: (n.kind === 'manual_action' ? 'Resolve the manual action: open Search Console → Security & Manual Actions → Manual actions, fix every page it names, then request a review.' : 'Resolve the security issue: clean the site, update CMS and plugins, change passwords, then request a review under Search Console → Security issues.'), why: n.subject + ' (' + String(n.received_at).slice(0, 10) + ').', keyword: '', url: '' });
  for (const n of notices.filter(n => n.kind === 'coverage' || n.kind === 'cwv' || n.kind === 'rich_results' || n.kind === 'sitemap' || n.kind === 'crawl').slice(0, 2)) actions.push({ priority: 2, type: 'console_' + n.kind, action: 'Open the Search Console report named in "' + n.subject + '" and fix the listed pages, then click Validate fix.', why: 'Google sent this notice on ' + String(n.received_at).slice(0, 10) + '.', keyword: '', url: '' });
  if (ck && ck.csv_kind === 'reasons' && (ck.coverage.reasons || []).length) actions.push({ priority: 2, type: 'coverage_report', action: 'Work through the Pages report from your ' + ck.month + ' check-in: ' + ck.coverage.reasons.slice(0, 3).map(r => r.reason + ' (' + r.pages + ' pages)').join(', ') + '.', why: ck.not_indexed_total + ' pages are not indexed site-wide according to Search Console.', keyword: '', url: '' });
  if (s.checkin_due) actions.push({ priority: 3, type: 'checkin', action: 'Monthly Search Console check-in: open the form, answer two questions (manual action? security issue?) and upload the Pages report export.', why: 'Google offers no API for manual actions, security issues and the site-wide Pages report; the check-in covers them' + (cfg.console_mail_watcher ? ' alongside the notification watcher' : '') + '.', keyword: '', url: '' });
  if (!s.gsc_connected) actions.push({ priority: 1, type: 'connect_gsc', action: 'Add ' + sa + ' as a user (Full) of ' + s.domain + ' in Search Console → Settings → Users and permissions.', why: 'Without it the report has no real query, click or index data.', keyword: '', url: '' });
  for (const p of pages.filter(p => p.inspected && p.indexed === false && (p.page_exists || p.status === 'published')).slice(0, 3)) actions.push({ priority: 1, type: 'index', action: 'Link to ' + p.url + ' from 2 or 3 of your pages that are already in Google. Ask Google to read it again (Search Console, URL inspection, then Request indexing) only after a real change to it.',   /* CR17-H (F1): the first sentence is the title (no arrow, never cut mid-sentence); a link first, as Index coverage advises */ why: (p.rung ? (Number(p.rung) >= 4 ? 'The main page of the ladder' : 'Ladder rung ' + p.rung) + ' for "' + p.keyword + '"' :   /* TR28-B (L1): a main page is never "rung 4" */ 'The page for "' + p.keyword + '"') + ' cannot rank until Google indexes it (' + (p.coverage || p.verdict || 'not indexed') + ').', keyword: p.keyword, url: p.url });
  // D11: a page written for a keyword a LIVE page already answers must not go up as a second page — it is folded into the page that exists
  // R111 (2026-10-16): a draft whose last quality round failed gets `fix_draft` — the reasons, and the body that writes it again —
  // never `publish` (exec 634 put "P1 Publish the written page for \"ai consulting\"" on top with an "I published it" button)
  const fixed = new Set();
  const fixDraft = (keyword, url, reasons, page_type) => { const k = kwKey(keyword); if (!k || fixed.has(k)) return; fixed.add(k);
    actions.push({ priority: 1, type: 'fix_draft', keyword, url: url || '', reasons: (reasons || []).slice(0, 6),
      action: 'Fix the draft for "' + keyword + '" and run it again — it did not pass the quality check' + ((reasons || []).length ? ' (' + reasons.slice(0, 2).join('; ').slice(0, 300) + ')' : '') + '. Do not publish it as it is.',
      why: 'The last quality round found what is listed; a page that fails it is a draft to finish, not a page to put live.', api_body: pageBody(keyword, '', page_type || 'Service Page') }); };
  for (const p of pages.filter(p => ['writing', 'written', 'not_ready'].includes(p.ladder_status || p.status) && p.not_ready && !p.written && !p.covered_by).slice(0, 3)) fixDraft(p.keyword, p.url, p.qa_reasons, '');
  // C-7 (re-rating 2026-10-17): the same page state the Rank Tracker reads (SM.pageStep) - a failed draft for a search a LIVE page of the
  // site already answers is not "fix it and run it again" (exec 787 said so of "ai consulting" while the Rank Tracker said "…/ai-copilot-
  // advisory-uae already answers this search - refresh that page"): the draft is retired and the live page refreshed
  for (const f of (s.needs_fix || []).filter(f => !found.some(x => kwKey(x.keyword) === kwKey(f.keyword))).slice(0, 3)) {
    const c = covered(f.keyword, ''); const st = SM.pageStep({ keyword: f.keyword, covered_url: c ? c.url : '', not_ready: true, reasons: f.reasons });
    if (st.state === 'covered') { if (fixed.has(kwKey(f.keyword))) continue; fixed.add(kwKey(f.keyword));
      actions.push({ priority: 1, type: 'refresh_existing', keyword: f.keyword, url: c.url, action: 'Do not fix or publish the draft for "' + f.keyword + '": ' + st.text + '.',
        why: 'Two pages for one search split the signals and neither ranks; the live page was found by ' + (c.matched_by === 'query' ? 'Search Console' : 'its address and title') + '.', api_body: pageBody(f.keyword, c.url, 'Guide') }); }
    else fixDraft(f.keyword, '', f.reasons, f.page_type); }
  for (const p of pages.filter(p => ['writing', 'written', 'not_ready'].includes(p.ladder_status || p.status) && p.written && (p.covered_by || !p.page_exists)).slice(0, 3)) { const c = p.covered_by ? { url: p.covered_by, matched_by: p.covered_match || 'slug' } : covered(p.keyword, p.url);   // R1: only a page the content log says was written
    if (c) actions.push({ priority: 1, type: 'refresh_existing', action: 'Do not publish the new page for "' + p.keyword + '" as a second URL: ' + c.url + ' already answers this search. Use the new text to refresh that page instead.', why: 'Two pages for one search split the signals and neither ranks (the live page was found ' + (c.matched_by === 'query' ? 'in Search Console with ' + c.impressions + ' impressions for this query' : 'in the site\'s page list') + ').', keyword: p.keyword, url: c.url });
    else actions.push({ priority: 1, type: 'publish', action: 'Publish the written page for "' + p.keyword + '" (planned URL ' + p.url + ') and report the link with "I published a page".', why: 'It is written but not live yet; nothing can be indexed or ranked before it is published.', keyword: p.keyword, url: p.url }); }
  // R59: the host split, as one piece of work — the sitemap Google reads and the internal links, never "request indexing" page by page
  if (hostSplit) actions.push({ priority: 2, type: 'host_split', keyword: '', url: SM.siteUrl(model, '/'),
    action: 'Make Google use ' + hostSplit.site_home + ': submit the sitemap on ' + hostSplit.site_home + ' in Search Console (in place of one on ' + hostSplit.google_home + '), change the internal links that still point at ' + hostSplit.google_home + ', keep the redirects, and watch these pages move over.',
    why: hostSplit.pages.length + ' inspected page(s) are shown by Google under ' + hostSplit.google_home + ' (its chosen canonical), e.g. ' + hostSplit.pages[0].google_canonical + '.' });
  // CR26 (section 207, contract C1, client report 2026-11-26 I2): a page we published or improved recently (any keyword, by address; a copy counts
  // as its original; a new version written and waiting) settles (SP.settle: 28 days and Google's crawl, at most 56). No striking / title / decay
  // rewrite of it is advised meanwhile: one `settling` line per page says until when and why. CR26 fix round (REVIEW_ENGINE M4): the SAME inputs
  // as the Rank Tracker and the Content Cadence (content log, ladder rows, Index coverage's rows: 'Load Index Pages (Site)'), so the hold runs
  // to Google's crawl here too and the three paths never disagree between day 29 and day 56.
  const logsSettle = logRowsAll.filter(r => r.site_id === s.site_id || normD(r.domain) === s.domain);
  const ladSettle = ladRowsSettle.filter(r => normD(r.domain) === s.domain);
  const idxSettle = idxRowsSettle.filter(r => r.site_id === s.site_id || (!r.site_id && normD(r.domain) === s.domain));
  // CR26 final round (REVIEW_VERIFY N6): the one consolidation (which page each search keeps) as the Rank Tracker passes it, so an address merged
  // into another settles with the page it ends up at, on every path: this week's inventory (Page Inventory), else the stored one (Load Pages)
  const consPagesS = ((invAll.find(x => x.site_id === s.site_id) || {}).pages || []).length ? (invAll.find(x => x.site_id === s.site_id) || {}).pages : grab('Load Pages (Site)').filter(r => r.site_id === s.site_id);
  let consS = null; try { consS = SP.consolidation({ pages: consPagesS, logs: logsSettle, ladders: ladSettle, market: s.country || '', index: idxSettle, domain: s.domain }); } catch (e) { consS = null; }
  const settleS = new Map(); const settleOfS = (u) => { const k = ukeyQ(u); if (!settleS.has(k)) settleS.set(k, SP.settle(u, { logs: logsSettle, ladders: ladSettle, index_rows: idxSettle, now: new Date().toISOString(), consolidation: consS })); return settleS.get(k); };
  const settledNote = new Set();
  // CR26 final round (REVIEW_VERIFY N4, O1 exception): a page Google cannot use as it is (SP.settle needs_fix: 4xx / 5xx, noindex, robots.txt) gets
  // ONE fix line, never a striking / title / decay rewrite of it
  const settlingPage = (u) => { if (!u) return false; const st = settleOfS(u);
    if (st.needs_fix) { if (!settledNote.has(ukeyQ(u))) { settledNote.add(ukeyQ(u)); actions.push({ priority: 1, type: 'fix_page', keyword: '', url: u,
      action: 'Fix ' + u + ' before changing its text: Google cannot use it as it is.', why: st.why }); } return true; }
    if (!st.settling) return false;
    if (!settledNote.has(ukeyQ(u))) { settledNote.add(ukeyQ(u)); actions.push({ priority: 4, type: 'settling', keyword: '', url: u,
      action: 'Give Google time with ' + u + (st.until ? ' until ' + st.until : '') + ': it changed recently, so it is not rewritten again yet.', why: st.why }); }
    return true; };
  for (const q of ((gsc && gsc.striking) || []).filter(q => !isGoneUrl(q.page) && !settlingPage(q.page)).slice(0, 3)) actions.push({ priority: 2, type: 'striking', action: 'Push "' + q.query + '" from #' + r1(q.position) + ' into the top 3: expand ' + (q.page || 'the ranking page') + ' with the missing sub-topics, add an FAQ and 2-3 internal links to it.', why: q.impressions + ' impressions in 28 days at position ' + r1(q.position) + ' (' + q.clicks + ' clicks); a top-3 spot typically triples the clicks.', keyword: q.query, url: q.page || '', api_body: pageBody(q.query, q.page, 'Service Page') });
  for (const q of ((gsc && gsc.ctr_gaps) || []).filter(q => !isGoneUrl(q.page) && !settlingPage(q.page)).slice(0, 2)) actions.push({ priority: 2, type: 'ctr', action: 'Rewrite the title and meta description of ' + (q.page || 'the ranking page') + ' for "' + q.query + '" (lead with the outcome and a number).', why: 'Position ' + r1(q.position) + ' with ' + q.impressions + ' impressions but CTR ' + (q.ctr * 100).toFixed(1) + '% vs about ' + Math.round(q.expected_ctr * 100) + '% expected.', keyword: q.query, url: q.page || '' });
  // B4-1 / B4-3 (2026-10-15, benchmark area 4): a decaying page is a TESTED, SEASONALLY CHECKED judgement, it is ranked by the
  // clicks actually lost, it says which KIND of fall it is (the work differs), and — unlike before — it ships the body that
  // writes the refresh, so the owner can act on it the way they can act on a striking-distance query.
  for (const p of ((gsc && gsc.decaying_pages) || []).filter(p => !isGoneUrl(p.page) && !settlingPage(p.page)).slice(0, 2)) { const q = topQueryOf(p.page);
    actions.push({ priority: 2, type: 'decay',
      action: p.kind === 'clickthrough'
        ? 'Rewrite the title and description of ' + p.page + ' first: it is still shown as often, and fewer people click it. Refresh the page itself only if that does not bring the clicks back.'
        : 'Refresh ' + p.page + ': update the facts and the date, add what the top results cover now, and re-promote it.',
      why: p.lost + ' clicks lost in 28 days (' + p.prev_clicks + ' → ' + p.clicks + ', ' + p.pct + '%). ' + p.basis,
      keyword: q ? q.query : '', url: p.page, ...(q ? { api_body: pageBody(q.query, p.page, 'Guide') } : {}) }); }
  // what the old 25% rule would have called decay, and the evidence says is not: reported, never acted on
  for (const p of ((gsc && gsc.not_decay) || []).filter(p => !isGoneUrl(p.page)).slice(0, 2)) actions.push({ priority: 4, type: 'decay_watch',
    action: p.state === 'seasonal' ? 'Leave ' + p.page + ' alone for now: it is down on the last 28 days but not on the same weeks a year ago.' : 'Watch ' + p.page + ': the fall is large but could still be chance at this traffic.',
    why: p.basis, keyword: '', url: p.page });
  for (const t of trends.filter(t => t.direction === 'rising' && (t.rising || []).length).slice(0, 1)) actions.push({ priority: 3, type: 'trend', action: 'Interest in "' + t.keyword + '" is rising (' + (t.change_pct > 0 ? '+' : '') + t.change_pct + '% vs the 12-month average); cover the rising searches: ' + t.rising.slice(0, 3).map(r => r.query).join(', ') + '.', why: 'Google Trends, past 12 months.', keyword: t.rising[0].query, url: '', api_body: { mode: 'verdict', keyword: t.rising[0].query, ...apiBase } });
  for (const t of trends.filter(t => t.direction === 'falling').slice(0, 1)) actions.push({ priority: 4, type: 'trend', action: 'Interest in "' + t.keyword + '" is falling (' + t.change_pct + '% vs the 12-month average)' + (t.peak_date ? '; it peaked around ' + String(t.peak_date).slice(0, 7) : '') + '. Keep the page current but do not over-invest; watch the related rising searches.', why: 'Google Trends, past 12 months.', keyword: t.keyword, url: '' });
  if (!ga4) actions.push({ priority: 4, type: 'connect_ga4', action: 'Add the same service account as a Viewer of the GA4 property (Admin → Property access management), or register the site with its GA4 property ID.', why: 'Connects search visibility to visits and key events (conversions).', keyword: '', url: '' });
  // B7-3 (2026-10-15, benchmark area 7): two of the site's own pages shown for one search, measured by Google. Never "publish
  // another page" — the opposite of D11, and the same rule: one search, one page.
  // RV-1 / RV-15 (2026-10-21): a gone page competes for nothing (it is in the redirect action), and the count says how many pages it is
  for (const c of cannibalLive.slice(0, 2)) { const n = c.pages.length;
    actions.push({ priority: 2, type: 'cannibalisation',
      action: (n === 2 ? 'Two of your pages compete for "' : n + ' of your pages compete for "') + c.query + '": ' + c.pages.map(p => p.page).slice(0, 4).join(', ')
        + '. Decide which one answers this search, point ' + (n === 2 ? 'the other one' : 'the others') + ' at it with a link (or merge them into it and redirect), and give ' + (n === 2 ? 'the second page' : 'each of the others') + ' its own search.',
      why: c.basis + (c.split && !isGoneUrl(c.preferred) && !isGoneUrl((c.best || {}).page) ? ' Google shows ' + c.preferred + ' most often, but ' + c.best.page + ' ranks better when it is shown, so the two are splitting the signals for this search.' : ''),
      keyword: c.query, url: isGoneUrl(c.preferred) ? c.pages[0].page : c.preferred }); }
  actions.sort((a, b) => a.priority - b.priority); const acts = actions.slice(0, 12);   // the brief picks the top 5-6; the full list stays in the callback
  // ---- rows for the Data Tables ----
  const T = gsc ? gsc.totals : null; const G = ga4;
  const prevRuns = metricsHist.filter(m => m.site_id === s.site_id).sort((a, b) => String(a.period_end).localeCompare(String(b.period_end))).slice(-12).map(m => ({ period_end: m.period_end, clicks: Number(m.clicks) || 0, impressions: Number(m.impressions) || 0, position: r1(m.position), sessions: Number(m.sessions) || 0 }));
  // ---- G12 (2026-10-13): the events of the two periods this report compares, marked on every chart ----
  const myLogs = logRowsAll.filter(r => r.site_id === s.site_id || normD(r.domain) === s.domain);
  const publishedLogs = myLogs.filter(r => String(r.published_at || '').slice(0, 10));
  const loggedKw = new Set(publishedLogs.map(r => kwKey(r.keyword)));
  const annotations = AN.marks({ from: R.previous.start, to: R.current.end,
    published: [...publishedLogs.map(r => ({ published_at: r.published_at, keyword: r.keyword, published_url: r.published_url, source: r.source })),
      ...found.filter(f => !loggedKw.has(kwKey(f.keyword))).map(f => ({ published_at: (det && det.checked_at) || now, keyword: f.keyword, published_url: f.url, source: f.ladder_id ? 'ladder' : 'detected' }))],
    notes: s.owner_notes || [],   // B7-7: the owner's dated notes
    // R20 (2026-10-14): the report type travels with every audit row, so a full SEO report between two technical audits is marked as a
    // report of another kind instead of chaining its health score to theirs (three invented moves in one day, live on 2026-10-11)
    audits: auditRowsAll.filter(r => r.site_id === s.site_id || normD(r.domain) === s.domain)
      .map(r => ({ audited_at: r.audited_at, report_type: r.report_type || 'site_audit', health_score: r.health_score, findings: r.findings })) });
  const data_breaks = AN.breakBetween(R.previous.start, R.current.end);
  // ---- B7-6 (W3-D, 2026-10-17): BRAND IN ONE PLACE. Branded Search Console clicks, GA4 direct sessions and AI-assistant referral sessions as
  // one series set, each line with its own source and basis (SEOTesting's Brand Signals draws the same three on one chart). The lines
  // are NOT added together: they count different things (searches for the name, visits typed or untracked, visits from AI answers).
  const brand_series = (() => {
    const opts = { min_events: Number(cfg.alert_min_click_events) || 40, min_pct: Number(cfg.alert_min_pct) || 10 };
    const line = (key, label, source, cur, prev, basis, unit) => ({ key, label, source, unit, read: true, cur, prev, change: ST.change(cur, prev, opts), basis });
    const miss = (key, label, source, reason) => ({ key, label, source, read: false, reason });
    const L = [];
    const bs = gsc && gsc.brand_split;
    L.push(bs && bs.names && bs.names.length ? line('gsc_brand', 'Branded Search Console clicks', 'Search Console', bs.brand.clicks, bs.previous.brand.clicks, 'clicks on searches containing ' + bs.names.slice(0, 4).join(' / ') + '; searches Google withholds are not counted', 'clicks')
      : miss('gsc_brand', 'Branded Search Console clicks', 'Search Console', gsc ? 'no brand name is known for this site, so branded searches cannot be told apart' : 'Search Console is not connected'));
    L.push(ga4 && ga4.direct ? line('ga4_direct', 'GA4 direct sessions', 'Google Analytics 4', ga4.direct.cur.sessions, ga4.direct.prev.sessions, "sessions in GA4's Direct channel: people who typed the address or came from a source GA4 could not name, so it is an upper bound on brand demand", 'sessions')
      : miss('ga4_direct', 'GA4 direct sessions', 'Google Analytics 4', 'Google Analytics is not connected'));
    L.push(ga4 && ga4.ai_referrals ? line('ga4_ai', 'AI-assistant referral sessions', 'Google Analytics 4', ga4.ai_referrals.cur.sessions, ga4.ai_referrals.prev.sessions, 'sessions whose source is an AI assistant (ChatGPT, Perplexity, Gemini, Copilot, Claude and others) or GA4 medium ai-assistant', 'sessions')
      : miss('ga4_ai', 'AI-assistant referral sessions', 'Google Analytics 4', ga4 ? 'Google Analytics did not answer the AI-referral request' : 'Google Analytics is not connected'));
    return { period: 'the last 28 days against the 28 days before', lines: L, note: 'Three measurements of how much people look for the brand, each from its own source. They are shown side by side and never added together.' };
  })();
  // ---- B7-1 (2026-10-15, benchmark area 7 — docs/system-review-2026-10-14/BENCH_AREA7_site_tracking.md): DID THE CHANGE WORK? ----
  // Since G12 this node has inlined the change-test kit (CT) and shipped its METHOD SENTENCE in every weekly callback
  // (`change_method`) while running no test at all: CT.compare was called by the Link Builder and by nobody else. A published
  // method with no measurement behind it is INVARIANTS rule 4 in the one place the rubric scores impact measurement (criterion 3.4,
  // "control group or counterfactual", capped at 3 for links only). This runs it. Each change has its own two windows, bought by
  // GSC Requests: the clicks are read with ST.lift (rate ratio, 95% range, the control group's own noise inside it) and the
  // position with CT.compare (the Link Builder's comparison, "too early" under 6 weeks). Either can refuse without silencing the
  // other, and a change too new to read keeps its row with the date it can first be read — never a quiet absence.
  const change_tests = (() => {
    const method = ST.liftMethod + ' ' + CT.method;
    const planned = (s.changes || []);
    const rows = ((gsc && gsc.change_tests) || []).map(t => {
      const upd = t.window_before && t.window_after ? ST.updatesIn({ start: t.window_before.start, end: t.window_after.end }) : [];
      const brk = t.window_before && t.window_after ? AN.breakBetween(t.window_before.start, t.window_after.end) : [];
      const common = { url: t.url, date: t.date, what: t.what, keyword: t.keyword, joint: !!t.joint,
        window: t.window_before && t.window_after ? (t.window_before.start + ' to ' + t.window_before.end + ' vs ' + t.window_after.start + ' to ' + t.window_after.end) : '',
        google_updates: upd.map(u => u.name + ' (' + u.start + ' to ' + u.end + ')'), data_breaks: brk.map(b => b.name) };
      if (!t.read || !t.page || !t.control) return { ...common, read: false, state: 'unavailable', verdict: 'Not measured', basis: t.reason || 'this change was not measured this week' };
      const lift = ST.lift({ clicks: t.page.clicks, prev_clicks: t.page.prev_clicks, control_clicks: t.control.clicks,
        control_prev_clicks: t.control.prev_clicks, control_pages: t.control.pages,
        period: 'the 28 days after the change against the 28 days before it' });
      const weeks = Math.floor(Math.max(0, Math.round((Date.parse(R.current.end + 'T00:00:00Z') - Date.parse(t.date + 'T00:00:00Z')) / 864e5)) / 7);
      const pos = CT.compare({ kind: 'page', weeks, joint: t.joint ? 1 : 0,
        base: t.page.prev_impressions ? t.page.prev_position : null, now: t.page.impressions ? t.page.position : null, others: t.control.moves || [] });
      return { ...common, read: true, state: lift.state, verdict: lift.verdict, clicks: t.page.clicks, prev_clicks: t.page.prev_clicks,
        expected: lift.expected, lift_pct: lift.lift_pct, ci: lift.ci, z: lift.z, control_pages: t.control.pages,
        position: pos.position, prev_position: pos.base_position, position_verdict: pos.verdict_label, position_effect: pos.effect, position_note: pos.note,
        basis: lift.basis + (upd.length ? ' A Google ' + upd.map(u => u.name).join(' and ') + ' ran inside these windows; it moved the control group too, which is what the control group is for.' : '')
          + (t.joint ? ' Another change to this page within 8 weeks, so the credit is shared.' : '') };
    });
    const pending = planned.filter(c => !c.readable).map(c => ({ url: c.url, date: c.date, what: c.what, keyword: c.keyword, read: false,
      state: 'too_early', verdict: 'Too early to tell', basis: 'Not measured yet: ' + c.not_yet + '.' }));
    const tested = rows.filter(r => r.read);
    return { method, tests: rows.concat(pending).slice(0, 12), measured: tested.length, planned: planned.length,
      helped: tested.filter(r => r.state === 'helped').length, hurt: tested.filter(r => r.state === 'hurt').length,
      no_difference: tested.filter(r => r.state === 'no_difference').length,
      refused: rows.filter(r => !r.read).length + pending.length,
      read: !!(gsc && s.gsc_connected),
      reason: !s.gsc_connected ? 'Search Console is not connected for this site, so no change can be measured.'
        : !planned.length ? 'No page of this site has a published date on record yet, so there is no dated change to measure. Report a page with "I published a page" and the next run reads it.'
        : !rows.length ? 'Every dated change is still too new to read: a change needs 28 complete days of final Search Console data after it.' : '' };
  })();
  // ---- G29 (2026-10-13): where every figure in this report came from, over what period, from how big a sample ----
  const lineage = [];
  const curRange = LN.range(R.current), prevRange = LN.range(R.previous);
  if (gsc) {
    lineage.push(LN.of('Clicks, impressions, CTR and average position', 'gsc', { period: curRange, basis: 'measured',
      sample: LN.sample(gsc.totals.cur.impressions, 'impressions across ' + (gsc.query_count || 0) + ' named queries'), note: 'compared with ' + prevRange }));
    if (gsc.totals.yoy) lineage.push(LN.of('Year-on-year clicks', 'gsc', { period: LN.range(R.yoy), sample: LN.sample(gsc.totals.yoy.impressions, 'impressions'), basis: 'measured' }));
    lineage.push(LN.of('Queries, quick wins, click-through gaps and page lists', 'gsc', { period: curRange, basis: 'measured',
      sample: LN.sample(gsc.rows_read, 'rows read') + ((gsc.truncated || []).length ? ' — Search Console held more rows than this run read (' + gsc.truncated.join(', ') + ')' : ''),
      note: 'the queries Google withholds are reported apart, never spread over the named ones' }));
    lineage.push(LN.of('Expected click-through rate for a position', 'model', { period: 'industry averages, not dated', sample: 'positions 1-10', basis: 'modelled',
      note: 'a published industry curve, not your own measured click-through rate' }));
    // B7-2: the device and country splits say what they are, and say when they are not there at all
    // B7-2: a split Google ANSWERED with nothing is a measured zero; only a request it did not answer has no source at all
    const splitLineage = (blk, figure, unit) => { if (!blk) return;
      lineage.push(blk.failed ? LN.unknown(figure, blk.reason || 'the ' + unit + ' split was not read this week')
        : LN.of(figure, 'gsc', { period: curRange, basis: 'measured',
          sample: LN.sample(blk.total || 0, 'clicks across ' + (blk.rows || []).length + ' ' + ((blk.rows || []).length === 1 ? unit : (unit === 'country' ? 'countries' : unit + 's'))),   // R92 part 3: never "countrys"
          ...(blk.read ? {} : { note: blk.reason }) })); };
    splitLineage(gsc.devices, 'Clicks by device', 'device');
    splitLineage(gsc.countries, 'Clicks by country', 'country');
    // B7-3: observed by Google, not inferred from a ranking check
    if ((gsc.cannibal || []).length) lineage.push(LN.of('Searches two of your pages compete for', 'gsc', { period: curRange, basis: 'measured',
      sample: LN.sample((gsc.cannibal_summary || {}).queries_checked || 0, 'non-brand searches checked'),
      note: 'both pages really were shown for that search; brand searches are left out' }));
    // B7-4 / B7-5 / B7-8 (W3-D)
    const stp = gsc.search_types || {};
    for (const [k, lab] of [['discover', 'Discover clicks'], ['google_news', 'Google News clicks']]) if (stp[k] && stp[k].has_data) lineage.push(LN.of(lab, 'gsc', { period: curRange, basis: 'measured', sample: LN.sample(stp[k].cur.clicks, 'clicks'), note: 'search type ' + (k === 'discover' ? 'discover' : 'googleNews') + ', separate from web search' }));
    const cgp = gsc.content_groups || {};
    if (cgp.configured) lineage.push(LN.of('Clicks by content group', 'gsc', { period: curRange, basis: 'measured', sample: LN.sample((cgp.groups || []).filter(g => g.valid).length, 'content groups'), note: 'a regular expression over page paths; a page can sit in more than one group' }));
    if (gsc.recent && gsc.recent.read) lineage.push(LN.of('Search clicks since the report window', 'gsc', { period: LN.asOf(now), basis: 'reported', sample: LN.sample(gsc.recent.days, 'days'), note: 'preliminary data (dataState all): still being collected and might change; not part of any tested figure' }));
  } else lineage.push(LN.unknown('Search clicks, impressions and positions', 'Search Console is not connected for this site, so this report carries no measured search data'));
  lineage.push(LN.of('Brand series (branded clicks, direct sessions, AI referral sessions)', 'ga4', { period: curRange, basis: 'measured', sample: LN.sample(brand_series.lines.filter(l => l.read).length, 'of 3 lines read'), note: 'three sources side by side, never added together' }));
  if (ga4) lineage.push(LN.of('Organic sessions, engaged sessions and key events', 'ga4', { period: curRange, basis: 'measured',
    sample: LN.sample(ga4.organic.cur.sessions, 'organic sessions of ' + (ga4.total && ga4.total.cur ? ga4.total.cur.sessions : 0) + ' from all channels'), note: 'property ' + ga4.ga4_property_id }));
  else lineage.push(LN.unknown('Visits, engagement and key events', 'Google Analytics is not connected for this site'));
  if (tracked.some(t => t.serp_position != null)) lineage.push(LN.of('Live Google check per tracked keyword', 'serp', { basis: 'one_sample',
    period: LN.asOf((tracked.find(t => t.serp_checked_at) || {}).serp_checked_at), sample: LN.sample(tracked.filter(t => t.serp_position != null).length, 'keywords, one results page each'),
    note: 'one country and one device, so it will differ from the Search Console average' }));
  if (pages.some(p => p.inspected)) lineage.push(LN.of('Index status of your pages', 'inspection', { basis: 'measured',
    period: LN.asOf(now), sample: LN.sample(pages.filter(p => p.inspected).length, 'pages inspected') }));
  if (trends.length) lineage.push(LN.of('Search interest', 'trends', { period: 'the last 12 months', basis: 'reported',
    sample: LN.sample(trends.length, 'keywords'), note: 'a relative index (100 = the peak of the period), not a count of searches' }));
  if (notices.length) lineage.push(LN.of('Search Console notices', 'gsc', { period: 'the last 35 days', sample: LN.sample(notices.length, 'notification e-mails'), basis: 'reported' }));
  if (ck) lineage.push(LN.of('Manual actions, security issues and site-wide index coverage', 'you', { period: 'check-in of ' + String(ck.month || ''), sample: 'one check-in', basis: 'reported',
    note: 'Google offers no API for these, so they come from your monthly check-in' }));
  // B7-1: the counts are measured, the expectation is modelled from the control group, and a change nobody could read says so
  if (change_tests.measured) lineage.push(LN.of('Whether a change helped, against the rest of the site', 'gsc', { basis: 'modelled',
    period: 'each change\'s own 28 days after against the 28 days before', sample: LN.sample(change_tests.measured, 'dated changes measured'),
    note: 'the clicks of both windows are measured; what the page "would have done" is modelled from the site\'s other pages' }));
  else if (change_tests.reason) lineage.push(LN.unknown('Whether a change helped, against the rest of the site', change_tests.reason));
  const metrics_row = { site_id: s.site_id, domain: s.domain, period_start: R.current.start, period_end: R.current.end, checked_at: now, gsc_connected: !!gsc, ga4_connected: !!ga4,
    clicks: T ? T.cur.clicks : 0, impressions: T ? T.cur.impressions : 0, ctr: T ? T.cur.ctr : 0, position: T ? T.cur.position : 0, prev_clicks: T ? T.prev.clicks : 0, prev_impressions: T ? T.prev.impressions : 0, prev_ctr: T ? T.prev.ctr : 0, prev_position: T ? T.prev.position : 0,
    yoy_clicks: T && T.yoy ? T.yoy.clicks : 0, yoy_impressions: T && T.yoy ? T.yoy.impressions : 0, sessions: G ? G.organic.cur.sessions : 0, engaged_sessions: G ? G.organic.cur.engaged : 0, key_events: G ? G.organic.cur.key_events : 0,
    prev_sessions: G ? G.organic.prev.sessions : 0, prev_engaged_sessions: G ? G.organic.prev.engaged : 0, prev_key_events: G ? G.organic.prev.key_events : 0, organic_share: G ? G.organic_share : 0, queries: gsc ? gsc.query_count : 0, striking: gsc ? gsc.striking.length : 0,
    alerts: alerts.filter(a => a.level === 'high' || a.level === 'medium').map(a => a.text).join(' | ').slice(0, 500) };
  const qrow = (q, trackedFlag, serpPos) => ({ site_id: s.site_id, domain: s.domain, period_end: R.current.end, checked_at: now, query: q.query, clicks: q.clicks || 0, impressions: q.impressions || 0, ctr: r1((q.ctr || 0) * 1000) / 1000, position: r1(q.position), prev_clicks: q.prev_clicks || 0, prev_impressions: q.prev_impressions || 0, prev_position: r1(q.prev_position), page: q.page || '', tracked: trackedFlag, serp_position: (serpPos == null) ? -1 : Number(serpPos) });
  const trackedSet = new Set(tracked.map(t => t.keyword));
  const query_rows = [...tracked.map(t => qrow({ query: t.keyword, clicks: t.clicks, impressions: t.impressions, ctr: t.impressions ? t.clicks / t.impressions : 0, position: t.gsc_position || 0, prev_clicks: t.prev_clicks, prev_impressions: t.prev_impressions, prev_position: t.gsc_prev_position || 0, page: t.page }, true, t.serp_position)),
    ...((gsc && gsc.queries) || []).filter(q => !trackedSet.has(q.query)).slice(0, 100).map(q => qrow(q, false, null))];
  const site_row = { ...SM.toRow(model), content_groups_json: s.content_groups_json || '', fact_answers_json: s.fact_answers_json || '', site_id: s.site_id, domain: s.domain, gsc_property: s.gsc_property || s.gsc_property_hint || '', ga4_property_id: ga4 ? String(ga4.ga4_property_id) : (s.ga4_property_id || ''), country: s.country || '', location_code: Number(s.location_code) || 0, language_code: s.language_code || 'en', email: s.email || '', callback_url: s.callback_url || '',
    keywords: (s.keywords || []).join(', '), status: s.status || 'active', source: s.source || 'form', created_at: s.created_at || now, last_run_at: now, last_status: (gsc ? 'gsc:ok' : 'gsc:off') + ' ' + (ga4 ? 'ga4:ok' : 'ga4:off') + (alerts.some(a => a.level === 'high') ? ' alerts' : ''), request_id: s.request_id || '' };
  // ---- G25: what Google thinks of the key pages, with what was not checked said out loud ----
  const mine = insp.filter(x => x.site_id === s.site_id || x.site_idx === idx);
  const askedIns = mine.filter(x => !x.skipped);
  const budget = (mine.find(x => x.budget) || {}).budget || null;
  const index_coverage = s.gsc_connected
    ? { ...PW.coverage(askedIns.map(x => ({ ok: !x.inspect_error, error: x.inspect_error || '', indexed: x.indexed, verdict: x.verdict, coverage: x.coverage, canonical_ok: x.canonical_ok, mobile_usable: x.mobile_usable, rich_results: x.rich_results, not_checked: x.not_checked || '' })),
        { not_checked: mine.filter(x => x.skipped).length, not_checked_reason: mine.filter(x => x.skipped).length ? 'the run\'s share of Google\'s daily quota was used up; they are inspected in the next run, oldest first' : '', quota_note: budget ? budget.note : '' }),
        connected: true, candidates: budget ? budget.candidates : askedIns.length, cap: budget ? budget.cap : null,
        pages: askedIns.filter(x => !x.inspect_error).slice(0, 50).map(x => ({ url: x.url, indexed: x.indexed, verdict: x.verdict, coverage: x.coverage, last_crawl: x.last_crawl, canonical_ok: x.canonical_ok, google_canonical: x.google_canonical, mobile_usable: x.mobile_usable, rich_results: x.rich_results, kind: x.kind })),
        not_checked_pages: mine.filter(x => x.skipped || x.inspect_error).slice(0, 25).map(x => ({ url: x.url, reason: x.not_checked || x.inspect_error || 'not checked' })) }
    : { connected: false, checked: 0, indexed: 0, not_indexed: 0, not_checked: 0, pages: [], not_checked_pages: [], text: 'Search Console is not connected, so Google\'s index view could not be read (not checked).' };
  // ---- G11: the daily key-page watch, as the weekly report sees it ----
  const wmine = watchRows.filter(r => r.site_id === s.site_id);
  const wcache = (() => { try { return JSON.parse(String((watchCacheRows.find(c => String(c.key) === 'watch:' + s.site_id) || {}).value || '') || 'null') || null; } catch (e) { return null; } })();
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const watch = wmine.length || wcache
    ? { running: !!wcache, last_checked_at: wcache ? String(wcache.checked_at || '') : wmine.map(r => String(r.checked_at || '')).sort().slice(-1)[0] || '',
        pages_watched: wcache ? Number(wcache.pages_watched) || wmine.length : wmine.length, pages_not_checked: wcache ? Number(wcache.pages_not_checked) || 0 : 0,
        robots_hash: wcache ? String(wcache.robots_hash || '') : '', changed_this_week: wmine.filter(r => String(r.last_change_at || '') >= weekAgo).length,
        changes: wmine.filter(r => String(r.last_change_at || '') >= weekAgo).slice(0, 10).map(r => ({ url: r.url, changes: String(r.changes || ''), at: String(r.last_change_at || '') })),
        noindex: wmine.filter(r => r.noindex === true).map(r => r.url).slice(0, 10), broken: wmine.filter(r => Number(r.status) >= 400).map(r => r.url).slice(0, 10),
        cost_usd: 0 }
    : { running: false, pages_watched: 0, last_checked_at: '', changed_this_week: 0, changes: [], noindex: [], broken: [], pages_not_checked: 0, cost_usd: 0 };
  return { json: { site_id: s.site_id, domain: s.domain, email: s.email || '', callback_url: s.callback_url || '', request_id: s.request_id || '', period: R, checked_at: now, first_run: !!s.first_run, on_demand: !!s.on_demand, source: s.source, country: s.country || '',
    site: { canonical_host: model.canonical_host, home_url: SM.siteUrl(model, '/'), business_name: SM.name(model), name_source: model.name_source || '', services: SM.services(model).slice(0, 12), nav_pages: (model.nav_pages || []).slice(0, 8), nap: SM.nap(model), pages_known: SM.pages(model).length, model_updated_at: model.model_updated_at || '' },
    page_inventory: inv ? { pages: inv.total, with_queries: inv.with_queries, changed: inv.changed, by_source: inv.by_source, sitemap_read: inv.sitemap_read } : null,
    gsc: { connected: !!gsc, property: s.gsc_property || '', permission: s.gsc_permission || '', error: s.gsc_error || null, ...(gsc ? { totals: gsc.totals, deltas: gsc.deltas, daily: gsc.daily, query_count: gsc.query_count, page_count: gsc.page_count ?? null, anonymised: gsc.anonymised || null, brand_split: gsc.brand_split || null, scraper_queries: gsc.scraper_queries || null, other_site_queries: gsc.other_site_queries || null, rows_read: gsc.rows_read ?? null, paging: gsc.paging || [], truncated: gsc.truncated || [], winners: gsc.winners, losers: gsc.losers, new_queries: gsc.new_queries, lost_queries: gsc.lost_queries, striking: gsc.striking, ctr_gaps: gsc.ctr_gaps, top_pages: gsc.pages.slice(0, 10), decaying_pages: gsc.decaying_pages, not_decay: gsc.not_decay || [], decay_summary: gsc.decay_summary || null, rising_pages: gsc.rising_pages, errors: gsc.errors, cannibal: gsc.cannibal || [], cannibal_summary: gsc.cannibal_summary || null, devices: gsc.devices || null, countries: gsc.countries || null, search_types: gsc.search_types || null, recent: gsc.recent || null, content_groups: gsc.content_groups || null } : {}) },
    ga4: ga4 ? { connected: true, property_id: ga4.ga4_property_id, detected: ga4.ga4_detected, property_name: ga4.ga4_property_name, organic: ga4.organic, total: ga4.total, organic_share: ga4.organic_share, channels: ga4.channels, landing: ga4.landing, daily: ga4.daily, errors: ga4.errors } : { connected: false, error: acctErr || ga4Reason || 'no property id given or detected' },
    console: { notices, last_checkin: ck, checkin_due: !!s.checkin_due },
    significance: stat,   // G28: the Poisson z-test behind every traffic alert (clicks / impressions / sessions)
    index_coverage,       // G25: Google's own view of every key page (URL Inspection within the 2,000-a-day quota, oldest first)
    page_watch: watch,    // G11: the daily key-page watch — what it checks, what changed this week, what it could not read
    annotations, annotation_note: AN.OWN_NOTES_LINE, brand_series, data_breaks, lineage,   // G12 / G29: the events of the period for every chart, and where each figure came from
    // B7-1 (2026-10-15, benchmark area 7): the method sentence used to travel alone — the Site Tracker shipped it and ran no test.
    change_method: change_tests.method, change_tests,
    cannibal: cannibalLive, cannibal_summary: (gsc && gsc.cannibal_summary) || null,   // B7-3; RV-1: without the pages that no longer answer
    gone_pages, page_status: inv ? (inv.status_check || null) : null,   // RV-1: the old addresses that answer 404 / 410 and the page each should redirect to
    devices: (gsc && gsc.devices) || { read: false, rows: [], reason: 'Search Console is not connected for this site' },   // B7-2
    countries: (gsc && gsc.countries) || { read: false, rows: [], reason: 'Search Console is not connected for this site' },
    // B-G3 (2026-10-15): the rungs the read-path fit gate set aside, with the reason, so the report can say why the list is shorter
    set_aside: s.set_aside || [], set_aside_note: s.set_aside_note || '',
    tracked, ladder_pages: pages, pending_publish: (s.pending_publish || []).filter(p => !found.some(f => kwKey(f.keyword) === kwKey(p.keyword))),
    needs_fix: (s.needs_fix || []).filter(p => !found.some(f => kwKey(f.keyword) === kwKey(p.keyword)) && !covered(p.keyword, '')),   // C-7: a draft a live page makes unnecessary is retired, not fixed
    drafts_retired: (s.needs_fix || []).filter(p => !found.some(f => kwKey(f.keyword) === kwKey(p.keyword)) && covered(p.keyword, '')).map(p => ({ keyword: p.keyword, live_url: covered(p.keyword, '').url })),   // R111 drafts that failed their last quality round; R59 host_split below: pages Google keeps under the other host
    host_split: hostSplit, ladder_heads: s.ladder_heads || [], trends, alerts, actions: acts, prev_runs: prevRuns, weeks_tracked: prevRuns.length + 1, service_account_email: cfg.service_account_email || '', form_url: FORM_URL, api_url: API_URL,
    detected_published: found.map(f => ({ keyword: f.keyword, url: f.url, ladder_id: f.ladder_id || '', matched_by: f.matched_by, source: f.source })),
    publish_detection: det ? { checked: true, candidates: det.candidates, sitemap_ok: !!(det.sitemap || {}).ok, sitemap_urls: (det.sitemap || {}).urls || 0, sitemap_error: (det.sitemap || {}).error || '', pages_fetched: det.pages_fetched || 0, found: found.length,
      still_waiting: (det.unmatched || []).length, recorded: found.length ? !detErrors.length : null, error: found.length && detErrors.length ? detErrors.slice(0, 3).join('; ').slice(0, 300) : '' } : { checked: false, candidates: 0, found: 0, reason: detFail ? 'detection failed: ' + detFail.slice(0, 200) : 'no written page waiting for publication' },
    metrics_row, query_rows, site_row } };
});
