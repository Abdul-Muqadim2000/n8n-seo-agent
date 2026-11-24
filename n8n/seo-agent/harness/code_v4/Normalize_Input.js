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
// ---- the page type, as one of the options the form offers (D10, 2026-10-12; the builders inline this file where a node asks for the PAGE_TYPE kit) ----
// The verdict and the keyword screen answer in free text: the live page of execution 365 was planned as "Service Page (ERP implementation
// UAE) with built-in vendor-neutral comparison, cost and compliance sections". That sentence then travelled as the page type into the brief
// (which read it as a guide and set 3,100 words), into the schema and into meta.json. PT.of() maps any such text to one of the fixed options
// and PT.notes() keeps the sentence itself, so nothing the verdict said is lost — it reaches the brief as page_notes instead.
const PT = (() => {
  const TYPES = ['Service Page', 'Product Page', 'Blog Post', 'Landing Page', 'Guide', 'Pillar Page', 'Local Page', 'Case Study'];
  // first match wins by POSITION in the text, not by rule order: "Service Page (…) with built-in vendor-neutral comparison" is a service
  // page that also compares, not a comparison guide.
  const RULES = [[/case stud/i, 'Case Study'], [/\bpillar\b|\bhub\b|topic cluster/i, 'Pillar Page'], [/\blocal\b|city page|area page/i, 'Local Page'],
    [/\bproducts?\b|e-?commerce|\bshop\b|\bstore\b|catalou?g/i, 'Product Page'], [/landing|lead capture|campaign page|squeeze/i, 'Landing Page'],
    [/\bblogs?\b|\bnews\b|\barticles?\b|\bposts?\b/i, 'Blog Post'],
    [/\bguides?\b|how.?to|tutorial|comparison|compare|versus|\bvs\b|\bfaqs?\b|resource|checklist|listicle|round.?up|explainer|glossary/i, 'Guide'],
    [/\bservices?\b|solution|category|collection|offering/i, 'Service Page']];
  const of = (v, dflt) => {
    const t = String(v == null ? '' : v).trim();
    const fallback = TYPES.find(x => x.toLowerCase() === String(dflt || '').trim().toLowerCase()) || 'Service Page';
    if (!t) return fallback;
    const exact = TYPES.find(x => x.toLowerCase() === t.toLowerCase());
    if (exact) return exact;
    let best = null;
    for (const r of RULES) { const i = t.search(r[0]); if (i >= 0 && (!best || i < best.i)) best = { i: i, type: r[1] }; }
    return best ? best.type : fallback;
  };
  // the free text, kept for the brief; empty when it says nothing beyond the type itself (the form's own wording included)
  const SAME = ['pillar / hub page', 'pillar/hub page', 'hub page', 'local page (city or area)', 'case study page'];
  const notes = (v, type) => {
    const t = String(v == null ? '' : v).trim().replace(/\s+/g, ' ');
    if (!t) return '';
    const bare = t.replace(/[.\s]+$/, '').toLowerCase();
    if (bare === String(type || '').toLowerCase() || TYPES.some(x => x.toLowerCase() === bare) || SAME.indexOf(bare) >= 0) return '';
    return t.slice(0, 300);
  };
  return { of: of, notes: notes, TYPES: TYPES };
})();
// 2026-10-13 (re-rating §3.2 "Also seen"): a ladder row written before D10 carries free text as its page type
// ("Service Page (ERP implementation UAE) with built-in vendor-neutral comparison…"), and the cadence / "Write now" body passed it
// straight on. PT.of maps anything to one of the form's options, PT.notes keeps the sentence for the brief.
// v4: validation errors no longer crash the run. They are returned as { validation_error } and shown to the
// user (form completion page) or returned as HTTP 400 (API). See "Input OK?" right after Rate Limit.
let __via_webhook = false;
try { $('Start Form').first(); } catch (e) { __via_webhook = true; }
const __main = () => {
// ===================== CONFIG (edit here only) =====================
const CONFIG = {
  brand: "Alaventra",   // from n8n/.env (SEO_BRAND) at build time; shown on reports and e-mails
  crawl_max_pages: 200,             // DataForSEO on-page crawl size (also used when reading crawled pages)
  crawl_js: false,                  // true = render JavaScript during the crawl (slower, costs more)
  qa_max_rounds: 5,   // H1 (2026-10-27): the Copywriter's draft + up to 3 section-targeted edits + the final check (Page Candidates keeps the best draft; a full-page second pass inflated length, a section edit cannot)                 // how many times the Editor may revise content that fails QA
  default_country: 'United States',
  ai_budget_usd: 15,                // estimated Claude spend allowed per budget period (see Rate Limit); 3 → 10 on 2026-10-01 for the system test, 6 from 2026-10-02, 15 since 2026-10-15 at the owner's request (cost is not the constraint, the result is) — the Anthropic Console workspace limit is the hard cap
  ai_budget_period: 'day',          // 'day' | 'month' — daily window while testing; the Anthropic Console workspace limit is the hard cap
  // (2026-10-15, benchmark area 13): the same guard for the DataForSEO money, over the same period. It was unguarded until now, and it is
  // where most of the spend is ($2.3876 of the $3.63 the 2026-10-14 re-rating cost). `dfs_balance_floor_usd` is what the account must keep
  // after a run: below it the run is refused rather than started, because a run that exhausts the account mid-flight delivers half a report
  // and charges for all of it. A balance reading that did not answer is 0 and refuses nothing — a guard that cannot measure must not block.
  dfs_budget_usd: 15,
  dfs_balance_floor_usd: 0.5,
  // P34-5 (2026-10-12): how long a run may hold its budget reservation before it is released as `stale` (two audits killed by the
  // task runner held $0.77 of the day's estimate for ever), and the crawl size from which only one audit of a site may run at a time.
  // G5 (2026-10-13): how much of a draft may be word for word the same as ONE page it was written from (the 10-15% convention of
  // the similarity checkers). Over this, *Originality Check* fails the quality check and the editor rewrites those passages.
  originality_max_overlap_pct: 15,
  run_stale_hours: 2,
  // P1 (2026-11-12): page runs written at the same time (seo_cache `slots:page` {"limit": n} overrides it), how often a waiting run looks
  // again, how long it may wait, and how long one execution may wait before it hands its place in line to a new one (v5/code/_run_guard.js)
  page_slots: 2,
  page_slot_poll_seconds: 120,
  page_slot_max_wait_hours: 6,
  page_slot_handoff_minutes: 40,
  heavy_audit_pages: 100,
  // G8 / K4 (2026-10-13): how many keywords discovery checks live on Google for intent, page type and who ranks. One check is a
  // DataForSEO live-advanced SERP at depth 10 (about $0.002), so 16 costs ~$0.032 a run; KWI.liveChecks caps it at 25.
  live_serp_checks: 16,
  // G14 (2026-10-13): how many key pages of an audit are read twice — the raw first response and the rendered page — so the
  // report can say what only exists after JavaScript. Both fetches are free (a plain GET and one render); 5 covers the homepage
  // plus the four pages Search Console says earn the most.
  render_diff_pages: 5,
  // B5-5 (2026-10-15): how many of the known URLs the crawl never reached are read with a free plain GET, so "not crawled"
  // becomes a statement instead of a count. 0 switches the check off for a site; 50 is the ceiling.
  not_crawled_checks: 25,
  ladder_pages_default: 1,          // ladder mode: pages written immediately (1-3; each page is its own content run)
  ladder_tracker_cadence: 'weekly', // the Rank Tracker workflow runs weekly; 'monthly' is documentation only until its schedule is changed
  ladder_auto_next_rung: false,     // false = the tracker recommends the next rung (one-click form link + API body); true is not wired
  wordpress_publish: false          // true + wordpress_url in the request = every generated page is also created as a WordPress DRAFT
};

// DataForSEO location codes are 2000 + ISO-3166 numeric code
const COUNTRIES = {
  'United States':        { code: 2840, iso: 'US', lang: 'en', language: 'English', spelling: 'American English',   currency: 'USD' },
  'United Kingdom':       { code: 2826, iso: 'GB', lang: 'en', language: 'English', spelling: 'British English',    currency: 'GBP' },
  'Canada':               { code: 2124, iso: 'CA', lang: 'en', language: 'English', spelling: 'Canadian English',   currency: 'CAD' },
  'Australia':            { code: 2036, iso: 'AU', lang: 'en', language: 'English', spelling: 'Australian English', currency: 'AUD' },
  'New Zealand':          { code: 2554, iso: 'NZ', lang: 'en', language: 'English', spelling: 'British English',    currency: 'NZD' },
  'Ireland':              { code: 2372, iso: 'IE', lang: 'en', language: 'English', spelling: 'British English',    currency: 'EUR' },
  'Pakistan':             { code: 2586, iso: 'PK', lang: 'en', language: 'English', spelling: 'British English',    currency: 'PKR' },
  'India':                { code: 2356, iso: 'IN', lang: 'en', language: 'English', spelling: 'British English',    currency: 'INR' },
  'United Arab Emirates': { code: 2784, iso: 'AE', lang: 'en', language: 'English', spelling: 'British English',    currency: 'AED' },
  'Saudi Arabia':         { code: 2682, iso: 'SA', lang: 'en', language: 'English', spelling: 'British English',    currency: 'SAR' },
  'Singapore':            { code: 2702, iso: 'SG', lang: 'en', language: 'English', spelling: 'British English',    currency: 'SGD' },
  'South Africa':         { code: 2710, iso: 'ZA', lang: 'en', language: 'English', spelling: 'British English',    currency: 'ZAR' },
  'Germany':              { code: 2276, iso: 'DE', lang: 'de', language: 'German',  spelling: 'German',             currency: 'EUR' },
  'France':               { code: 2250, iso: 'FR', lang: 'fr', language: 'French',  spelling: 'French',             currency: 'EUR' },
  'Spain':                { code: 2724, iso: 'ES', lang: 'es', language: 'Spanish', spelling: 'European Spanish',   currency: 'EUR' },
  'Italy':                { code: 2380, iso: 'IT', lang: 'it', language: 'Italian', spelling: 'Italian',            currency: 'EUR' },
  'Netherlands':          { code: 2528, iso: 'NL', lang: 'nl', language: 'Dutch',   spelling: 'Dutch',              currency: 'EUR' },
  'Brazil':               { code: 2076, iso: 'BR', lang: 'pt', language: 'Portuguese', spelling: 'Brazilian Portuguese', currency: 'BRL' },
  'Mexico':               { code: 2484, iso: 'MX', lang: 'es', language: 'Spanish', spelling: 'Mexican Spanish',    currency: 'MXN' }
};
// ===================================================================

let p1, raw, via_webhook;
try {
  p1 = $('Start Form').first().json;
  raw = $input.first().json;
  via_webhook = false;
} catch (e) {
  // No Start Form in this execution -> triggered by the Webhook
  p1 = { 'What do you want?': 'I know my keyword' };
  raw = $input.first().json || {};
  via_webhook = true;
}
// n8n's Webhook node wraps the payload as { headers, params, query, body }
const p2 = (raw && raw.body && typeof raw.body === 'object' && !Array.isArray(raw.body)) ? raw.body : (raw || {});

function pick(obj, ...words) {
  const key = Object.keys(obj || {}).find(k =>
    words.every(w => k.toLowerCase().replace(/[\s_-]+/g, ' ').includes(w))
  );
  return key ? obj[key] : '';
}
function asArray(v) {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v) return v.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
  return [];
}
function cleanDomain(v) {
  return String(v || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '');
}
// Public hostnames only: no IP literals, no localhost/internal names (SSRF guard)
const domainOk = (d) => {
  if (!d || d.length > 253) return false;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(d)) return false;
  if (/^\[?[0-9a-f:]+\]?$/.test(d) && d.includes(':')) return false;
  if (/(^|\.)(localhost|local|internal|localdomain|home|lan|corp|intranet|test|example|invalid)$/.test(d)) return false;
  return /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(xn--[a-z0-9-]+|[a-z]{2,24})$/.test(d);
};

// ---------- Mode ----------
const choice = String(pick(p1, 'what', 'want') || '').toLowerCase();
let mode = 'discover';
let verdict_only = false;
if (choice.includes('check') && choice.includes('keyword')) { mode = 'keyword'; verdict_only = true; }
else if (choice.includes('know')) mode = 'keyword';
else if (choice.includes('describe')) mode = 'site_description';
else if (choice.includes('audit')) mode = 'audit';
else if (choice.includes('rank my site') || choice.includes('ladder')) mode = 'ladder';
else if (choice.includes('track')) mode = 'track';
else if (choice.includes('published')) mode = 'published';
else if (choice.includes('check-in') || choice.includes('checkin')) mode = 'checkin';
else if (choice.includes('case study')) mode = 'case_study';
else if (choice.includes('business profile')) mode = 'profile';
else if (choice.includes('ai visibility')) mode = 'ai_visibility';
else if (choice.includes('backlink')) mode = 'backlinks';
if (via_webhook) {
  const m = String(p2.mode || '').toLowerCase();
  if (m === 'verdict' || m === 'check') { mode = 'keyword'; verdict_only = true; }
  else if (m === 'audit') mode = 'audit';
  else if (m === 'discover') mode = 'discover';
  else if (m === 'describe') mode = 'site_description';
  else if (m === 'ladder') mode = 'ladder';
  else if (m === 'track') mode = 'track';
  else if (m === 'published') mode = 'published';
  else if (m === 'checkin' || m === 'check-in') mode = 'checkin';
  else if (m === 'case_study' || m === 'case-study' || m === 'casestudy') mode = 'case_study';
  else if (m === 'profile') mode = 'profile';
  else if (m === 'ai_visibility' || m === 'ai-visibility' || m === 'ai') mode = 'ai_visibility';
  else if (m === 'backlinks' || m === 'links') mode = 'backlinks';
}

// ---------- Country (name or ISO-2 code) ----------
const countryRaw = String(pick(p2, 'country') || '').trim();
let countryName = Object.keys(COUNTRIES).find(n => n.toLowerCase() === countryRaw.toLowerCase())
  || Object.keys(COUNTRIES).find(n => COUNTRIES[n].iso === countryRaw.toUpperCase())
  || (mode === 'site_description' ? CONFIG.default_country : '');
const c = COUNTRIES[countryName] || null;
if (!['site_description', 'published', 'checkin', 'profile'].includes(mode) && !c) throw new Error('Please select a Target Country.');   // published-page reports and check-ins need no market

// ---------- Domain / email ----------
const domain = cleanDomain(pick(p2, 'domain') || pick(p2, 'website'));
if (domain && !domainOk(domain)) throw new Error('Please enter a public website address like example.com');

const email = String(pick(p2, 'email') || '').trim().toLowerCase();
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Please enter a valid email address.');

const callback_url = String(pick(p2, 'callback') || '').trim();
if (callback_url && !/^(https:\/\/[^\s]+|http:\/\/(localhost|127\.0\.0\.1|host\.docker\.internal|n8n)(:\d+)?\/[^\s]*)$/.test(callback_url)) throw new Error('callback_url must be an https URL (plain http is allowed only for localhost while testing).');

const competitors = asArray(pick(p2, 'competitor')).map(cleanDomain).filter(domainOk).filter(d => d !== domain).slice(0, 3);

// ---------- Other fields ----------
const features = asArray(pick(p2, 'feature')).map(f => String(f).toLowerCase());
const wants = asArray(pick(p2, 'receive')).map(w => String(w).toLowerCase());
const reportType = String(pick(p2, 'report type') || pick(p2, 'report_type') || '').toLowerCase();
let keyword  = (mode === 'track' || mode === 'profile' ? '' : String(pick(p2, 'keyword') || '')).trim().toLowerCase().replace(/\s+/g, ' ');
const business = String(pick(p2, 'business') || '').trim();
const audience = String(pick(p2, 'customer') || pick(p2, 'audience') || '').trim();
const pageType0 = String(pick(p2, 'page', 'type') || '').trim();
const pageType = mode === 'case_study' ? 'Case Study' : PT.of(pageType0, 'Service Page');
const page_notes = PT.notes(pageType0, pageType);   // the sentence itself, for the brief (strategy_brief.txt prints it)
const page_type_note = (pageType0 && !PT.TYPES.includes(pageType0)) ? 'The page type "' + pageType0.slice(0, 120) + '" is not one of the page types we write, so it was read as "' + pageType + '"' + (page_notes ? ' and the rest kept as a note for the brief' : '') + '.' : '';
const business_facts = String((() => { const v = pick(p2, 'facts'); return typeof v === 'string' ? v : ''; })() || (typeof p2.business_facts === 'string' ? p2.business_facts : '') || '').trim().slice(0, 2000);   // H3: never the business_facts_kv object
// H3 (2026-10-28, build section 152): the client's stored answers (exact keys; FA validates and caps them; a malformed value is an empty one)
const business_facts_kv = FA.kvIn(p2.business_facts_kv);
const stored_fact_keys = FA.keysIn(p2.stored_fact_keys);
const existing_page_ours = p2.existing_page_ours === true || String(p2.existing_page_ours == null ? '' : p2.existing_page_ours).toLowerCase() === 'true';
const cta = String(pick(p2, 'call', 'action') || p2.cta || '').trim().slice(0, 200);
const tone = String(pick(p2, 'tone') || '').trim();
const goalRaw = String(pick(p2, 'goal') || '').toLowerCase();
const goal = /sell|sales/.test(goalRaw) ? 'sales' : /traffic|educat|rank/.test(goalRaw) ? 'traffic' : /brand/.test(goalRaw) ? 'brand' : 'leads';
const track_keywords = asArray(pick(p2, 'terms to track') || p2.keywords || p2.track_keywords).flatMap(k => String(k).split(/[\n,;]+/)).map(k => k.trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean).filter((k, i, a) => a.indexOf(k) === i).slice(0, 20);
const ga4_property_id = String(pick(p2, 'ga4') || '').replace(/^properties\//, '').replace(/[^0-9]/g, '').slice(0, 16);
const published_url = String(pick(p2, 'published', 'url') || p2.published_url || p2.url || '').trim();
const content_request_id = String(p2.content_request_id || '').trim();
const confirm_mismatch = p2.confirm_mismatch === true || String(p2.confirm_mismatch || '').toLowerCase() === 'true';
const draft_title = String(p2.draft_title || '').replace(/\s+/g, ' ').trim().slice(0, 300);
const draft_h1 = String(p2.draft_h1 || '').replace(/\s+/g, ' ').trim().slice(0, 300);
const delivered_images = (Array.isArray(p2.delivered_images) ? p2.delivered_images : []).map(x => String(x || '').trim().replace(/^.*\//, '').slice(0, 200)).filter(Boolean).slice(0, 10);   // section 191: the file names of the images delivered with the page (the publish check looks for them)
const blogs_per_week = Math.min(3, Math.max(0, parseInt(String(pick(p2, 'posts per week') || p2.blogs_per_week || '0'), 10) || 0));
const yes = (v) => /^(y|true|1)/i.test(String(v == null ? '' : v).trim());
const checkin_manual_action = yes(pick(p2, 'manual action') || p2.manual_action);
const checkin_security_issue = yes(pick(p2, 'security issue') || p2.security_issue);
const checkin_notes = String(pick(p2, 'notes') || p2.notes || '').trim().slice(0, 1000);
const checkin_is_test = yes(pick(p2, 'test submission') || p2.checkin_is_test || p2.is_test);   // D25c: a test check-in is recorded but never counts as the month's answer
const checkin_csv_text = String(p2.pages_csv_text || p2.pages_csv || '').slice(0, 400000);
// ---- v4.4: business profile (author, reviewer, address), case-study intake, local pages, video ----
const lab = (label) => { const v = p2[label]; return v == null ? '' : String(v).trim(); };   // exact form labels: several new labels share words with older ones
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
const s0 = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 400);
const urlOk = (u) => /^https?:\/\/\S+$/i.test(String(u || ''));
const A = obj(p2.author), R = obj(p2.reviewer), AD = obj(p2.address), CS = obj(p2.case_study), VI = obj(p2.video), STY = obj(p2.style);   // G31: the stored style guide
const authorLinks = (Array.isArray(A.same_as) ? A.same_as : String(A.same_as || A.links || lab('Author profile links (one per line)')).split(/[\s,]+/)).map(x => String(x).trim()).filter(urlOk).slice(0, 8);
const authorUrl = s0(A.url, 400) || authorLinks.find(u => cleanDomain(u) === domain) || '';   // the author page on the site; LinkedIn & co. go to sameAs (an update without a page link keeps the stored one)
const revText = lab('Expert reviewer (optional)'); const revUrl = (revText.match(/https?:\/\/\S+/) || [''])[0]; const revParts = revText.replace(/https?:\/\/\S+/, '').split(',').map(x => x.trim()).filter(Boolean);
const profile_input = {
  business_name: s0(p2.business_name || lab('Company name'), 160), business_type: s0(p2.business_type || lab('Category (for local search)'), 80), logo_url: s0(p2.logo_url || lab('Logo URL (optional)'), 400),
  street_address: s0(AD.street || AD.street_address || p2.street_address || lab('Street address'), 200), city: s0(AD.city || (mode === 'profile' ? p2.city : '') || lab('City'), 100),
  region: s0(AD.region || p2.region || lab('Region / state / emirate'), 100), postal_code: s0(AD.postal_code || p2.postal_code || lab('Postal code'), 30),
  country_code: mode === 'profile' ? (c ? c.iso : s0(AD.country, 2).toUpperCase()) : '', phone: s0(p2.phone || lab('Phone'), 40), public_email: s0(p2.public_email || lab('Public e-mail on the website'), 120),
  opening_hours: s0(p2.opening_hours || lab('Opening hours'), 200), price_range: s0(p2.price_range, 20),
  service_areas: asArray(p2.service_areas || lab('Areas you serve')).map(x => s0(x, 80)).filter(Boolean).slice(0, 20).join(', '), map_url: s0(p2.map_url || lab('Google Maps link (optional)'), 400),
  author_name: s0(A.name || p2.author_name || lab('Author name'), 120), author_job_title: s0(A.job_title || A.title || lab('Author job title'), 160), author_credentials: s0(A.credentials || lab('Author credentials and experience'), 600),
  author_bio: s0(A.bio || lab('Author bio'), 1200), author_url: authorUrl, author_image_url: s0(A.image_url || A.image || lab('Author photo URL (optional)'), 400),
  author_same_as: authorLinks.filter(u => u !== authorUrl).join(' '), author_knows_about: asArray(A.knows_about || lab('Topics the author knows best')).map(x => s0(x, 80)).filter(Boolean).slice(0, 12).join(', '),
  reviewer_name: s0(R.name || revParts[0], 120), reviewer_job_title: s0(R.job_title || R.title || revParts.slice(1).join(', '), 160), reviewer_url: s0(R.url || revUrl, 400),
  // G31 (2026-10-13): how this customer writes. The spelling variant is empty unless they chose one, and then it beats the market default.
  // H2 (2026-10-27): "Nova& (legal name: Novaand systems LLC)" is two values: the brand customers see, and the legal name for legal statements
  style_brand_form: s0(String(STY.brand_form || STY.brandForm || p2.style_brand_form || lab('How your brand name is written') || '').replace(/\s*[(\[,;]\s*(?:legal(?:ly)?(?: name)?|registered(?: name| as)?|company name|trading as)\s*[:=-]?\s*[^)\]]*[)\]]?\s*$/i, ''), 160),
  style_legal_name: s0(STY.legal_name || STY.legalName || p2.style_legal_name || lab('Legal name (optional)') || ((String(STY.brand_form || STY.brandForm || p2.style_brand_form || lab('How your brand name is written') || '').match(/[(\[,;]\s*(?:legal(?:ly)?(?: name)?|registered(?: name| as)?|company name|trading as)\s*[:=-]?\s*([^)\]]+?)\s*[)\]]?\s*$/i) || [])[1] || ''), 160),
  style_brand_wrong: asArray(STY.brand_wrong || STY.brandWrong || p2.style_brand_wrong).map(x => s0(x, 80)).filter(Boolean).slice(0, 12).join(', '),
  style_spelling: s0(STY.spelling || p2.style_spelling || lab('Spelling'), 40),
  style_avoid: asArray(STY.avoid || STY.avoid_words || STY.avoidWords || p2.style_avoid || lab('Words to avoid')).map(x => s0(x, 60)).filter(Boolean).slice(0, 40).join(', '),
  style_tone: s0(STY.tone || p2.style_tone || lab('How you want to sound'), 300),
  style_notes: s0(STY.notes || p2.style_notes || lab('Other style rules'), 600)
};
for (const k of ['logo_url', 'author_url', 'author_image_url', 'reviewer_url', 'map_url']) if (profile_input[k] && profile_input[k] !== '-' && !urlOk(profile_input[k])) throw new Error('Please enter full links (https://...) for the logo, author page, photo, reviewer and map.');
const csIn = mode === 'case_study' || Object.keys(CS).length > 0;
const pubRaw = CS.client_public != null ? String(CS.client_public) : lab('May we name the client?');
const case_study = csIn ? { client_name: s0(CS.client_name || CS.client || lab('Client name or description'), 160), client_public: !/^(no|false|0|anonymous)/i.test(pubRaw.trim() || 'yes'),
  industry: s0(CS.industry || lab('Client industry'), 100), location: s0(CS.location || lab('Client location'), 100), service: s0(CS.service || lab('Service you delivered'), 160),
  challenge: s0(CS.challenge || lab('The challenge'), 2000), solution: s0(CS.solution || CS.what_we_did || lab('What you did'), 3000), timeline: s0(CS.timeline || lab('Timeline'), 200),
  results: s0(CS.results || lab('Results (with numbers)'), 2000), quote: s0(CS.quote || lab('Client quote (optional)'), 600), quote_by: s0(CS.quote_by || lab('Quote by (name, role)'), 160) } : null;
if (mode === 'case_study' && !keyword && case_study && case_study.service) keyword = (case_study.service + ' case study').toLowerCase().replace(/\s+/g, ' ').trim();
const case_id = String(p2.case_id || (mode === 'case_study' ? 'cs_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : ''));
let local_area = s0(p2.local_area || lab('City or area (local pages only)'), 80);
if (pageType === 'Local Page' && !local_area) { const g = keyword.match(/\b(?:in|near|around)\s+([a-z][a-z .'-]{2,40})$/i); if (g) local_area = g[1].trim().replace(/\b\w/g, ch => ch.toUpperCase()); }
const video_url = s0(VI.url || p2.video_url || lab('Video URL for this page (optional)'), 400);
if (video_url && !urlOk(video_url)) throw new Error('The video URL must be a full link (https://...).');
const ytm = video_url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i); const vim = video_url.match(/vimeo\.com\/(?:video\/)?(\d{6,12})/i);
const video = video_url ? { url: video_url, provider: ytm ? 'youtube' : vim ? 'vimeo' : 'file', id: ytm ? ytm[1] : vim ? vim[1] : '',
  embed_url: ytm ? 'https://www.youtube.com/embed/' + ytm[1] : vim ? 'https://player.vimeo.com/video/' + vim[1] : '',
  fetch_url: ytm ? 'https://www.youtube.com/watch?v=' + ytm[1] : vim ? 'https://vimeo.com/api/oembed.json?url=' + encodeURIComponent('https://vimeo.com/' + vim[1]) : '',
  thumbnail_url: s0(VI.thumbnail_url, 400) || (ytm ? 'https://i.ytimg.com/vi/' + ytm[1] + '/hqdefault.jpg' : ''), title: s0(VI.title || p2.video_title, 200), description: s0(VI.description || p2.video_description, 2000),
  transcript: String(VI.transcript || p2.video_transcript || lab('Video transcript (optional)') || '').trim().slice(0, 60000), upload_date: s0(VI.upload_date || p2.video_upload_date, 40), duration: s0(VI.duration || p2.video_duration, 20), placement: s0(VI.placement, 160) } : null;
// ---- v4.5: monitor settings (Track my site / API `monitors`), audit crawl options, scheduled audits ----
const MI = obj(p2.monitors);
const monitor_input = {}; for (const k of ['ai_visibility', 'ai_pulse', 'ai_growth', 'link_builder', 'backlinks', 'audit_monthly', 'audit_js']) if (MI[k] !== undefined) monitor_input[k] = !!MI[k] && !/^(false|0|no|off)$/i.test(String(MI[k]));
if (MI.ai_engines !== undefined) monitor_input.ai_engines = asArray(MI.ai_engines).map(e => String(e).toLowerCase().trim()).filter(e => ['chatgpt', 'perplexity', 'gemini', 'claude', 'ai_overview', 'ai_mode', 'copilot', 'chatgpt_api', 'gemini_api'].includes(e)).join(', ');   // G6: + the two model APIs
if (MI.ai_prompts_max !== undefined) monitor_input.ai_prompts_max = Math.min(500, Math.max(3, parseInt(MI.ai_prompts_max, 10) || 20));   // v4.9: up to 50 questions; G6 (2026-10-18): up to 500
// G6: buyer roles, extra markets (CC-lang) and how the daily pulse samples the panel
if (MI.ai_personas !== undefined) monitor_input.ai_personas = asArray(MI.ai_personas).map(x => String(x).replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean).slice(0, 6).join(', ');
if (MI.ai_markets !== undefined) monitor_input.ai_markets = asArray(MI.ai_markets).map(x => String(x).trim()).filter(x => /^[A-Za-z]{2}([-_ ][A-Za-z]{2,3})?$/.test(x)).slice(0, 5).join(', ');
if (MI.ai_pulse_mode !== undefined) monitor_input.ai_pulse_mode = ['sample', 'full'].includes(String(MI.ai_pulse_mode).toLowerCase()) ? String(MI.ai_pulse_mode).toLowerCase() : '';
if (MI.ai_pulse_per_week !== undefined) monitor_input.ai_pulse_per_week = parseInt(MI.ai_pulse_per_week, 10) >= 1 ? Math.min(6, parseInt(MI.ai_pulse_per_week, 10)) : '';
if (MI.ai_pages_month !== undefined) monitor_input.ai_pages_month = Math.min(8, Math.max(0, parseInt(MI.ai_pages_month, 10) || 0));   // v4.12: AI answer / refresh pages a month
if (MI.ai_pulse_scope !== undefined) monitor_input.ai_pulse_scope = ['focus', 'all'].includes(String(MI.ai_pulse_scope).toLowerCase()) ? String(MI.ai_pulse_scope).toLowerCase() : '';   // AI-FOCUS (2026-10-27): what the daily pulse asks
if (MI.ai_focus_mode !== undefined) monitor_input.ai_focus_mode = String(MI.ai_focus_mode).toLowerCase() === 'off' ? 'off' : '';   // AI-FOCUS: 'off' = the panel never moves by itself
if (MI.audit_pages !== undefined) monitor_input.audit_pages = Math.min(1000, Math.max(50, parseInt(MI.audit_pages, 10) || 200));
if (MI.brand_names !== undefined) monitor_input.brand_names = asArray(MI.brand_names).join(', ');
// W2-FIX (2026-10-23, section 149): the owner's W2-E3 AI options reach "Track my site" too (only Site Admin `monitors` could set them before)
for (const k of ['ai_claude_weekly', 'ai_persona_context', 'ai_demand_market']) if (MI[k] !== undefined && MI[k] !== null && MI[k] !== '') monitor_input[k] = MI[k] === true || /^(true|1|yes|on)$/i.test(String(MI[k]));
if (MI.ai_pulse_engines !== undefined && MI.ai_pulse_engines !== null) monitor_input.ai_pulse_engines = asArray(MI.ai_pulse_engines).map(e => String(e).toLowerCase().trim().replace(/[\s-]+/g, '_')).filter(e => ['chatgpt', 'gemini', 'ai_mode', 'copilot', 'perplexity', 'ai_overview'].includes(e)).join(', ');
if (MI.ai_fanout_check !== undefined && MI.ai_fanout_check !== null && MI.ai_fanout_check !== '') monitor_input.ai_fanout_check = Math.min(200, Math.max(0, parseInt(MI.ai_fanout_check, 10) || 0));
// W2-FIX (section 149): the web app's quote of the website's whole AI panel (an on-demand AI visibility check), so the front door reserves it
const __PQ = (p2.panel_quote && typeof p2.panel_quote === 'object') ? p2.panel_quote : {};
const __pq = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(150, +n.toFixed(4)) : 0; };
const panel_quote_dfs_usd = mode === 'ai_visibility' ? __pq(__PQ.dfs_usd) : 0, panel_quote_ai_usd = mode === 'ai_visibility' ? __pq(__PQ.ai_usd) : 0;
const panel_quote_panel = mode === 'ai_visibility' && Number(__PQ.panel) > 0 ? Math.min(500, Math.round(Number(__PQ.panel))) : 0;
const topics = asArray(p2.topics || lab('Main services or products (optional)')).map(x => String(x).trim().toLowerCase()).filter(x => x.length >= 3).slice(0, 6);
const crawlRaw = String(p2.crawl_pages || pick(p2, 'pages to crawl') || '').match(/\d+/);
const crawl_pages = crawlRaw ? Math.min(1000, Math.max(50, parseInt(crawlRaw[0], 10))) : CONFIG.crawl_max_pages;
const crawl_js_req = p2.crawl_js !== undefined ? (!!p2.crawl_js && !/^(false|0|no)$/i.test(String(p2.crawl_js))) : /^yes/i.test(String(pick(p2, 'javascript') || ''));
if (crawl_js_req && crawl_pages > 500) throw new Error('JavaScript rendering is limited to 500 pages per audit (it is about 10x slower); choose 500 or fewer pages.');
const pagesRaw = parseInt(String(pick(p2, 'pages to write') || p2.pages_now || CONFIG.ladder_pages_default), 10);
const pages_now = Math.min(3, Math.max(1, isNaN(pagesRaw) ? CONFIG.ladder_pages_default : pagesRaw));
// keyword-first (2026-10-19, SCHEDULING_KEYWORDS_PLAN.md §14.5): exact keys only (see build_v4.py)
const KF_CHOSEN = ['client_typed', 'client_picked', 'system_announced'].includes(String(p2.chosen_by || '').trim().toLowerCase()) ? String(p2.chosen_by).trim().toLowerCase() : '';
const KF_LADDER_MODE = ['auto', 'manual'].includes(String(p2.ladder_mode || '').trim().toLowerCase()) ? String(p2.ladder_mode).trim().toLowerCase() : '';
const KF_SERVICES_GIVEN = Array.isArray(p2.services) || typeof p2.services === 'string';
const KF_SERVICES = (Array.isArray(p2.services) ? p2.services : String(p2.services || '').split(/[\n,;]+/)).map(x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, 120)).filter(x => x.length >= 2).filter((x, i, a) => a.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 30);
const KF_TRACK_START = (() => { const v = String(p2.tracking_started_at == null ? '' : p2.tracking_started_at).trim(); if (!v || v.length > 40) return ''; const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : ''; })();   // E4: the app's trackingStartedAt (the cycle's anchor; its window is checked by the cycle kit)
const KF_TZ = (() => { const t = String(p2.timezone || '').trim(); if (!t || t.length > 64 || !/^[A-Za-z][A-Za-z0-9_+\-]*(\/[A-Za-z0-9_+\-]+)*$/.test(t)) return ''; try { new Intl.DateTimeFormat('en-US', { timeZone: t }); return t; } catch (e) { return ''; } })();
const ladder_links = Array.isArray(p2.ladder_links) ? p2.ladder_links.filter(l => l && l.url).slice(0, 20) : [];
const wordpress_url = String(p2.wordpress_url || '').trim();
const AT = (p2.ai_target && typeof p2.ai_target === 'object' && !Array.isArray(p2.ai_target)) ? p2.ai_target : null;
const atList = (v) => (Array.isArray(v) ? v : String(v || '').split(/\s*\|\s*|\n/)).map(x => String(x == null ? '' : x).trim()).filter(Boolean);
const ai_target = AT && String(AT.question || '').trim().length >= 8 ? { question: String(AT.question).trim().slice(0, 300), kind: AT.kind === 'refresh' ? 'refresh' : 'answer', target_id: String(AT.target_id || '').slice(0, 120),
  fanout: atList(AT.fanout).slice(0, 8).map(x => x.slice(0, 200)), competitors: atList(AT.competitors).slice(0, 8).map(x => x.slice(0, 80)),
  sources: (Array.isArray(AT.sources) ? AT.sources : []).filter(x => x && (x.u || x.url)).slice(0, 6).map(x => ({ url: String(x.u || x.url).slice(0, 300), title: String(x.t || x.title || '').slice(0, 140) })) } : null;
let existing_page_url = String((() => { const k = Object.keys(p2 || {}).find(k => k !== 'existing_page_ours' && k.toLowerCase().replace(/[\s_-]+/g, ' ').includes('existing')); const v = k ? p2[k] : ''; return typeof v === 'string' ? v : ''; })()).trim();   // H3: never the existing_page_ours flag
if (existing_page_url && !/^https?:\/\//i.test(existing_page_url)) existing_page_url = 'https://' + existing_page_url.replace(/^\/+/, '');
if (existing_page_url && domain && cleanDomain(existing_page_url) !== domain) throw new Error('The existing page URL must be on ' + domain);

// ---------- What to produce ----------
let include_seo_report = false, include_content = false, include_audit = false, include_full_report = false;

if (mode === 'audit') {
  if (reportType.includes('full')) include_full_report = true; else include_audit = true;
} else if (mode === 'ladder') {
  include_seo_report = true; include_content = true;   // used by the page runs the ladder spawns (mode keyword)
} else if (mode === 'keyword' || mode === 'discover') {
  include_seo_report  = wants.some(w => w.includes('keyword report') || w.includes('seo report') || w === 'report');
  include_content     = wants.some(w => w.includes('content'));
  include_audit       = features.some(f => f.includes('site audit')) || wants.some(w => w.includes('site audit'));
  include_full_report = features.some(f => f.includes('full seo')) || wants.some(w => w.includes('full seo'));
  if (mode === 'keyword' && !verdict_only && !wants.length) {
    // Nothing ticked under "What do you want to receive?" -> default to both deliverables
    include_content = true;
    include_seo_report = true;
  }
}
if (include_full_report) include_audit = true;
if (verdict_only) { include_seo_report = false; include_content = false; include_audit = false; include_full_report = false; }

// ---------- Validation ----------
if (mode === 'keyword' && !keyword) throw new Error('Please enter a Target Keyword.');
if (mode === 'discover' && !business && !domain) throw new Error('Please describe your business OR enter your website domain.');
if ((mode === 'site_description' || mode === 'audit') && !domain) throw new Error('Website Domain is required.');
if (include_audit && !domain) throw new Error('Site Audit and Full SEO Report need your website domain.');
const deliverable = !!email || (via_webhook && !!callback_url);   // a callback is a valid delivery channel for API callers
if (mode === 'audit' && !deliverable) throw new Error('Email is required — the audit report is sent by email.');
if (mode === 'ladder' && !keyword) throw new Error('Please enter the keyword you want to rank for.');
if (mode === 'ladder' && !domain) throw new Error('Website Domain is required: the ladder is planned for your site.');
if (mode === 'ladder' && !deliverable) throw new Error('Please add your email — the ladder plan and the pages are sent by email.');
if (mode === 'track' && !domain) throw new Error('Website Domain is required: tracking is set up for your site.');
if (mode === 'track' && !deliverable) throw new Error('Please add your email — the weekly tracking report is sent by email.');
if (mode === 'checkin' && !domain) throw new Error('Website Domain is required.');
if (mode === 'profile' && !domain) throw new Error('Website Domain is required: the profile belongs to your site.');
if (mode === 'profile' && !['author_name', 'business_name', 'street_address', 'phone', 'reviewer_name', 'style_brand_form', 'style_spelling', 'style_avoid', 'style_tone'].some(k => profile_input[k])) throw new Error('Please fill in at least the author name, the business details or your style guide.');
if (mode === 'case_study' && !domain) throw new Error('Website Domain is required: the case study is written for your site.');
if ((mode === 'ai_visibility' || mode === 'backlinks') && !domain) throw new Error('Website Domain is required.');
if ((mode === 'ai_visibility' || mode === 'backlinks') && !deliverable) throw new Error('Please add your email — the report is sent by email.');
if (mode === 'case_study' && !keyword) throw new Error('Please enter the service you delivered (or a keyword for the page).');
if (mode === 'case_study' && !(case_study.challenge && case_study.solution && case_study.results)) throw new Error('Please describe the challenge, what you did and the results: the case study states only these facts.');
if (mode === 'case_study' && !deliverable) throw new Error('Please add your email — the case study is sent by email.');
if (mode === 'keyword' && !verdict_only && pageType === 'Local Page' && !local_area) throw new Error('Please enter the city or area for a local page (or put it in the keyword, e.g. "accountant in dubai marina").');
if (mode === 'published' && !domain) throw new Error('Website Domain is required.');
if (mode === 'published' && !/^https?:\/\/\S+$/i.test(published_url)) throw new Error('Please enter the full URL of the published page (https://...).');
if (mode === 'published') { const __m = published_url.match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); const __h = __m ? __m[1].toLowerCase().replace(/^www\./, '') : ''; if (!(__h === domain || __h.endsWith('.' + domain))) throw new Error('The published URL must be on ' + domain + '.'); }
if (mode === 'published' && !keyword && !content_request_id) throw new Error('Please enter the keyword of the page (as in the e-mail) or the content request id.');
if (mode === 'discover' && (include_content || include_seo_report || include_audit) && !deliverable) {
  throw new Error('Please add your email — the extra reports you selected are sent by email.');
}

if (via_webhook && !callback_url && !email) throw new Error('API requests need a callback_url (https) or an email address so the result can be delivered.');

const need_site_description =
  mode === 'site_description' ||
  (mode === 'discover' && !business) ||
  (mode === 'keyword' && !!domain && !business) ||
  (mode === 'ladder' && !business);

return [{
  json: {
    mode,
    keyword,
    business,
    audience,
    domain,
    email,
    competitors,
    page_type: pageType,
    page_notes,
    page_type_note,
    business_facts: (mode === 'track' || !Object.keys(business_facts_kv).length) ? business_facts : (business_facts + '\n' + FA.text(Object.fromEntries(Object.entries(business_facts_kv).filter(([, v]) => !business_facts.includes(v))))).trim().slice(0, 5000),   // H3: a page run may state what the client confirmed
    business_facts_kv,
    stored_fact_keys,
    cta,
    tone,
    goal,
    existing_page_url,
    existing_page_ours: existing_page_ours && !!existing_page_url,
    country: c ? countryName : null,
    country_iso: c ? c.iso : null,
    location_code: c ? c.code : null,
    language_code: c ? c.lang : 'en',
    language_name: c ? c.language : 'English',
    spelling: c ? c.spelling : 'American English',
    currency: c ? c.currency : null,
    include_seo_report,
    include_content,
    include_audit,
    include_full_report,
    verdict_only,
    audit_level: include_full_report ? 'full' : (include_audit ? 'site_audit' : null),
    need_site_description,
    via_webhook,
    callback_url,
    request_id: String(p2.request_id || ''),
    // P1: a page run that continues another execution's wait for a writing slot (Page Handoff); only a well-formed one is kept, and Rate
    // Limit trusts it only when the ledger says that execution handed it off for this request
    slot_handoff: (() => { const h = p2.slot_handoff; if (!h || typeof h !== 'object' || Array.isArray(h)) return null;
      const from = String(h.from_run_id || '').trim(), q = Date.parse(String(h.queued_at || ''));
      if (!/^\d+$/.test(from) || !Number.isFinite(q)) return null;
      return { from_run_id: from, queued_at: new Date(q).toISOString(), hops: Math.max(0, Math.min(99, Math.floor(Number(h.hops) || 0))) }; })(),
    client_ip: String(p2.client_ip || ''),
    run_page_check: domain !== '' && (features.some(f => f.includes('page exists')) || !!existing_page_url || mode === 'ladder'),
    pages_now,
    track_keywords,
    ga4_property_id,
    blogs_per_week,
    published_url,
    content_request_id,
    checkin_manual_action,
    checkin_security_issue,
    checkin_notes,
    checkin_is_test,
    checkin_csv_text,
    profile_input: (mode === 'profile' || profile_input.author_name || profile_input.reviewer_name || profile_input.style_brand_form) ? profile_input : null,
    case_study,
    case_id,
    local_area,
    video,
    confirm_mismatch,
    draft_title,
    draft_h1,
    delivered_images,
    pipeline_source: String(p2.pipeline_source || ''),
    chosen_by: KF_CHOSEN,
    ladder_mode: KF_LADDER_MODE,
    services: KF_SERVICES,
    services_given: KF_SERVICES_GIVEN,
    facts_given: Object.prototype.hasOwnProperty.call(p2 || {}, 'business_facts'),   // P1 (2026-10-20): Track my site stores the facts only when the key is sent
    timezone: KF_TZ,
    tracking_started_at: KF_TRACK_START,
    chosen_keyword_reason: String(p2.chosen_keyword_reason || '').slice(0, 300),
    ladder_id: String(p2.ladder_id || (mode === 'ladder' ? 'lad_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : '')),
    ladder_rung: (p2.ladder_rung != null && p2.ladder_rung !== '') ? Number(p2.ladder_rung) : null,
    ladder_head: String(p2.ladder_head || ''),
    ladder_links,
    ladder_words: Math.max(0, Math.round(Number(p2.ladder_words) || 0)),   // P2-7: the word count the ladder verdict set for this page
    ladder_target_url: /^https?:\/\/\S+$/i.test(String(p2.ladder_target_url || '').trim()) ? String(p2.ladder_target_url).trim().slice(0, 300) : '',   // R15: the URL the ladder planned for this page
    ladder_measure: (p2.ladder_measure && typeof p2.ladder_measure === 'object' && !Array.isArray(p2.ladder_measure)) ? { keyword: String(p2.ladder_measure.keyword || '').toLowerCase().trim().slice(0, 200),
      score: (p2.ladder_measure.score === null || p2.ladder_measure.score === '' || !Number.isFinite(Number(p2.ladder_measure.score))) ? null : Number(p2.ladder_measure.score),
      checked_at: String(p2.ladder_measure.checked_at || '').slice(0, 40), ai_overview: p2.ladder_measure.ai_overview === true, ai_overview_read: p2.ladder_measure.ai_overview_read !== false,
      features: Array.isArray(p2.ladder_measure.features) ? p2.ladder_measure.features.slice(0, 12).map(x => String(x).slice(0, 40)) : [] } : null,   // A-21: what the ladder run measured for this keyword
    ai_target,
    hold_ack: (p2.hold_ack && typeof p2.hold_ack === 'object' && !Array.isArray(p2.hold_ack)) ? { score: Number.isFinite(Number(p2.hold_ack.score)) && p2.hold_ack.score !== '' && p2.hold_ack.score != null ? Math.round(Number(p2.hold_ack.score)) : null } : (p2.hold_ack === true ? { score: null } : null),   // W0-D (section 153): the client chose "Write it anyway"
    page_choice: String(p2.page_choice || '').trim().toLowerCase() === 'new' ? 'new' : '',   // CR23 (section 202): the person chose a separate page on purpose (the only way to a second page for one search)
    replaces_ladder: /^lad_[A-Za-z0-9_-]{1,76}$/.test(String(p2.replaces_ladder || '').trim()) ? String(p2.replaces_ladder).trim() : '',   // CR23-R2 (section 206): the ladder a re-plan replaces (archived when the new plan is saved)
    market_ack: p2.market_ack === true,   // LADDER PACKAGE (section 183): the client chose another market than the website's on purpose
    force_content: !!p2.force_content,
    publish_wordpress: !!CONFIG.wordpress_publish && !!wordpress_url,
    wordpress_url,
    tracker_cadence: CONFIG.ladder_tracker_cadence,
    auto_next_rung: !!CONFIG.ladder_auto_next_rung,
    run_site_audit: include_audit,
    brand: CONFIG.brand,
    crawl_max_pages: crawl_pages,
    crawl_js: crawl_js_req || CONFIG.crawl_js,
    scheduled: !!p2.scheduled,
    // F-L (2026-10-18): the Audit Scheduler's ran-late notice, kept for a scheduled request only (a caller cannot label its own run late)
    ran_late: (!!p2.scheduled && p2.ran_late && typeof p2.ran_late === 'object' && p2.ran_late.late === true) ? { late: true, via: String(p2.ran_late.via || ''), due: String(p2.ran_late.due || ''), started_at: String(p2.ran_late.started_at || ''), late_min: Number(p2.ran_late.late_min) || 0, kind: String(p2.ran_late.kind || ''), why: String(p2.ran_late.why || '').slice(0, 300), text: String(p2.ran_late.text || '').slice(0, 600) } : null,
    monitor_input,
    // FX-SERVER (section 201): the lists the caller explicitly emptied (Track my site); anything else in the key is ignored
    clear_lists: asArray(p2.clear_lists).map(x => String(x).trim().toLowerCase()).filter(x => x === 'competitors' || x === 'brand_names').filter((x, i, a) => a.indexOf(x) === i),
    panel_quote_dfs_usd, panel_quote_ai_usd, panel_quote_panel,
    topics,
    free_only: mode === 'backlinks' && /^(true|1|yes|on)$/i.test(String(p2.free_only ?? '')),
    qa_max_rounds: CONFIG.qa_max_rounds,
    ai_budget_usd: CONFIG.ai_budget_usd,
    ai_budget_period: CONFIG.ai_budget_period,
    dfs_budget_usd: CONFIG.dfs_budget_usd,
    dfs_balance_floor_usd: CONFIG.dfs_balance_floor_usd,
    originality_max_overlap_pct: CONFIG.originality_max_overlap_pct,
    run_stale_hours: CONFIG.run_stale_hours,
    page_slots: CONFIG.page_slots,
    page_slot_poll_seconds: CONFIG.page_slot_poll_seconds,
    page_slot_max_wait_hours: CONFIG.page_slot_max_wait_hours,
    page_slot_handoff_minutes: CONFIG.page_slot_handoff_minutes,
    live_serp_checks: CONFIG.live_serp_checks,
    heavy_audit_pages: CONFIG.heavy_audit_pages,
    render_diff_pages: CONFIG.render_diff_pages,
    not_crawled_checks: CONFIG.not_crawled_checks,
    started_at: new Date().toISOString(),
    validation_error: ''
  }
}];

};
try { return __main(); }
catch (e) {
  // keep the delivery fields so the rejection can still be reported to the caller
  let __raw = {}; try { const r = $input.first().json || {}; __raw = (r.body && typeof r.body === 'object' && !Array.isArray(r.body)) ? r.body : r; } catch (e2) {}
  const __cb = String(__raw.callback_url || '').trim();
  const __cbOk = /^(https:\/\/[^\s]+|http:\/\/(localhost|127\.0\.0\.1|host\.docker\.internal|n8n)(:\d+)?\/[^\s]*)$/.test(__cb) ? __cb : '';
  return [{ json: { validation_error: String(e && e.message || e).replace(/^Error:\s*/, ''), via_webhook: __via_webhook, mode: null, brand: 'Dev SEO', callback_url: __cbOk, request_id: String(__raw.request_id || ''), email: String(__raw.email || '').trim().toLowerCase() } }];
}
