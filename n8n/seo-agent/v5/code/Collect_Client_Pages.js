/*__SITE_MODEL__*/
/*__LADDER_RULES__*/
/*__SITE_PAGES__*/
// Cleans the client's pages and extracts cheap trust signals (phone, email, years, certifications, counts).
// R38 (2026-10-16): the verdict told a customer their page "has no mandate dates, no tables, no author or date" about a page that has all
// three — three cuts (9,000 characters here, 3,500 in the analyzer's prompt, 5,000 in the copywriter's) and a reader (Jina, with the header /
// aside selectors removed) that flattens tables into plain lines and drops the byline. So this node now (1) keeps the whole existing page
// (CONFIG.existing_chars), (2) measures the page's FACTS on the whole of it — dates in the body text, headings, and, from the page's own HTML
// (the node *Read Client Page HTML* in front of this one), tables, byline, publication date, schema types, call to action — and (3) hands
// every later node that digest, so an absence is asserted only for what was actually read (and the verdict's post-check, `_page_claims.js`,
// refuses any claim the digest contradicts).
const CONFIG = { existing_chars: 24000, other_chars: 6000, headings: 30, dates: 8, table_rows: 6, tables_shown: 3, min_html_words: 120 };
const ctx = $('Collect Site URLs').first().json;
const reqs = $('Client Page Requests').all().map(i => i.json);
// the Jina answers: read from their own node when the HTML read sits between (as wired); a direct feed keeps working (harness, older wiring)
// FU-R1 (2026-10-29): the render chain (Client Render Plan -> Render Client Pages -> Client Render More -> Render More Client Pages) sits
// between Read Client Page HTML and this node; when it ran, the HTML answers are read from their own node, not from this node's input
let RPLAN = null; try { RPLAN = $('Client Render Plan').all().map(i => i.json || {}); } catch (e) { RPLAN = null; }
let jina = null, htmlRes = [];
try { jina = $('Read Client Pages').all().map(i => i.json);
  htmlRes = RPLAN ? (() => { try { return $('Read Client Page HTML').all().map(i => i.json); } catch (e) { return []; } })() : $input.all().map(i => i.json); } catch (e) { jina = null; }
const res = jina || $input.all().map(i => i.json);
// FU-R1: what the renderer read. A client-rendered site (a JavaScript app) answers the text reader with an empty page and the plain GET with a
// script shell: those pages are read again after their scripts ran (Jina Reader, browser engine, the HTML Render Key Pages reads in the audit),
// plus up to two pages the rendered homepage links to. Each rendered page is labelled `read_via: 'rendered'`, and `client_render` says what
// was rendered, what was not and why. With no render (every server-rendered site) nothing here changes the output.
const RENDER = (() => {
  const out = { byIndex: {}, more: [], tried: [], home: null, more_plan: null };
  if (!RPLAN || typeof CRK === 'undefined') return out;
  const planned = RPLAN.filter(p => p && !p.skip && p.stage === 1);
  if (!planned.length) return out;
  let r1 = []; try { r1 = $('Render Client Pages').all().map(i => i.json || {}); } catch (e) { r1 = []; }
  planned.forEach((p, k) => { const v = CRK.rendered(r1[k]); out.byIndex[p.index] = v;
    out.tried.push({ url: p.url, kind: p.kind, stage: 1, rendered: !!v.ok, why: v.ok ? p.why : v.why });
    if (v.ok && p.kind === 'home' && !out.home) out.home = { url: p.url, html: v.html }; });
  let mp = []; try { mp = $('Client Render More').all().map(i => i.json || {}); } catch (e) { mp = []; }
  let r2 = []; try { r2 = $('Render More Client Pages').all().map(i => i.json || {}); } catch (e) { r2 = []; }
  const mpl = mp.filter(m => m && !m.skip);
  if (!mpl.length && mp[0] && mp[0].more_plan) out.more_plan = mp[0].more_plan;
  mpl.forEach((m, k) => { const v = CRK.rendered(r2[k]);
    out.tried.push({ url: m.url, kind: m.kind, stage: 2, rendered: !!v.ok, why: v.ok ? m.why : v.why, ...(m.topic_match != null ? { topic_match: m.topic_match } : {}) });
    if (v.ok) out.more.push({ url: m.url, kind: m.kind || 'related', raw: v.raw }); });
  return out;
})();
const strip = (s) => String(s || '')
  .replace(/^(Title|URL Source|Markdown Content|Published Time):.*$/gm, '')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/[*_`>]+/g, '').replace(/^#+\s*/gm, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

// ---- the page's facts, measured on the WHOLE page (R38) ----
const MONTHS = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const DATE_RES = [
  new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+' + MONTHS + '\\.?,?\\s+(?:19|20)\\d{2}\\b', 'g'),
  new RegExp('\\b' + MONTHS + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+(?:19|20)\\d{2}\\b', 'g'),
  new RegExp('\\b' + MONTHS + '\\.?\\s+(?:19|20)\\d{2}\\b', 'g'),
  /\b20\d{2}-\d{2}-\d{2}\b/g
];
const datesIn = (text) => {
  const out = [];
  for (const re of DATE_RES) for (const m of String(text || '').match(re) || []) { const d = m.replace(/\s+/g, ' ').trim(); if (!out.some(x => x.toLowerCase().indexOf(d.toLowerCase()) >= 0)) out.push(d); }
  return out.slice(0, CONFIG.dates);
};
const textOfHtml = (h) => String(h || '').replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&#0?39;|&apos;|&rsquo;/gi, "'").replace(/&quot;/gi, '"').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const jsonLd = (html) => {
  const out = [];
  for (const m of String(html || '').matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const j = JSON.parse(m[1].trim()); const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { out.push(x); if (x['@graph']) walk(x['@graph']); } }; walk(j); } catch (e) {}
  }
  return out;
};
const nameOf = (a) => Array.isArray(a) ? nameOf(a[0]) : (a && typeof a === 'object' ? String(a.name || '') : String(a || ''));
const tableRows = (t) => {
  const rows = [];
  for (const r of String(t).match(/<tr[\s>][\s\S]*?<\/tr>/gi) || []) {
    const cells = (r.match(/<t[hd][\s>][\s\S]*?<\/t[hd]>/gi) || []).map(c => textOfHtml(c)).filter(Boolean);
    if (cells.length) rows.push(cells.join(' | '));
  }
  return rows;
};
// what the page's own HTML says; `reliable` = the server sent the page's real text (a JavaScript shell says nothing about its tables or byline)
const htmlFacts = (html) => {
  const h = String(html || '');
  if (h.length < 1500 || /just a moment|access denied|captcha|attention required/i.test(h.slice(0, 1500).replace(/<[^>]+>/g, ' '))) return { read: false, reliable: false };
  const words = textOfHtml(h).split(/\s+/).filter(Boolean).length;
  const ld = jsonLd(h);
  const ldTypes = [...new Set(ld.map(x => [].concat(x['@type'] || [])).reduce((a, b) => a.concat(b), []).map(String))].slice(0, 8);
  const article = ld.find(x => [].concat(x['@type'] || []).some(t => /article|blogposting|newsarticle/i.test(String(t)))) || {};
  const tables = h.match(/<table[\s>][\s\S]*?<\/table>/gi) || [];
  const meta = (re) => ((h.match(re) || [])[1] || '').trim();
  let author = nameOf(article.author) || meta(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i) || meta(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']author["']/i);
  if (!author) { const m = h.match(/<(?:a|span|p|div|address|strong|li)[^>]*(?:class|rel)=["'][^"']*(?:author|byline|by-line)[^"']*["'][^>]*>([\s\S]{1,300}?)<\/(?:a|span|p|div|address|strong|li)>/i); if (m) author = textOfHtml(m[1]); }
  author = textOfHtml(author).replace(/^\s*(?:by|written by|author)[:\s]+/i, '').trim();   // entities decoded (a byline read "Tech&amp;" live, 2026-10-16)
  if (author.length > 80 || /^(?:admin|administrator)$/i.test(author)) author = '';   // a platform's default login is not a byline
  const published = String(article.datePublished || meta(/<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)["']/i) || meta(/<time[^>]+datetime=["']([^"']+)["']/i) || '').slice(0, 10);
  const modified = String(article.dateModified || meta(/<meta[^>]+property=["']article:modified_time["'][^>]+content=["']([^"']+)["']/i) || '').slice(0, 10);
  // a call to action in the page's own content: not the site header / navigation / footer (those say "Contact" on every page)
  const body = h.replace(/<(header|nav|footer|aside)\b[\s\S]*?<\/\1>/gi, ' ');
  const cta = /href=["'](?:mailto:|tel:)/i.test(body) || [...body.matchAll(/<(?:a|button)\b[^>]*>([\s\S]*?)<\/(?:a|button)>/gi)].some(m => /\b(contact|get in touch|book a|book your|schedule a|request a|talk to|speak (?:to|with)|get a quote|free consultation|get started|enquir|inquir|demo)\b/i.test(textOfHtml(m[1])));
  return { read: true, reliable: words >= CONFIG.min_html_words, words, title: meta(/<title[^>]*>([\s\S]*?)<\/title>/i).replace(/\s+/g, ' ').slice(0, 160),
    tables: tables.length, tables_text: tables.slice(0, CONFIG.tables_shown).map(t => tableRows(t).slice(0, CONFIG.table_rows)),
    author, published, modified, cta, schema_types: ldTypes };
};
const headingsOf = (raw) => [...new Set(String(raw || '').split('\n').filter(l => /^#{1,4}\s/.test(l.trim())).map(l => l.replace(/^#+\s*/, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim()).filter(h => h.length >= 3))].slice(0, CONFIG.headings);

const digestOf = (req, raw, text, html, given) => {
  const hf = htmlFacts(html);
  const dates = datesIn(text);
  const structure = hf.read && hf.reliable;
  const d = { url: req.url, words: text.split(/\s+/).filter(Boolean).length, chars_total: text.length, chars_given: given, cut: given < text.length,
    headings: headingsOf(raw), dates, html_read: !!hf.read, structure_reliable: structure,
    html_title: hf.title || '', tables: structure ? hf.tables : null, tables_text: structure ? hf.tables_text : [],
    author: structure ? hf.author : '', published: structure ? hf.published : '', modified: structure ? hf.modified : '',
    cta: structure ? !!hf.cta : (/\b(contact us|get in touch|book a|request a|talk to|get a quote|free consultation)\b/i.test(text) ? true : null), schema_types: structure ? hf.schema_types : [] };
  // the same facts in words, for the prompts (the analyzer and the verdict read this block; an absence is only claimed from what it says)
  const L = [];
  L.push('PAGE FACTS, measured on the WHOLE page (' + d.words + ' words; the text shown to you carries ' + Math.min(given, d.chars_total) + ' of ' + d.chars_total + ' characters' + (d.cut ? ' - it is CUT: say nothing is missing from the part you cannot see' : '') + '):');
  L.push('- Dates written in the body text: ' + (dates.length ? dates.join('; ') : 'none found'));
  if (structure) {
    L.push('- Tables on the page: ' + d.tables + (d.tables ? ' (their rows follow in the text below)' : ''));
    L.push('- Author / byline: ' + (d.author || 'none found in the page\'s HTML'));
    L.push('- Publication / update date: ' + ([d.published && 'published ' + d.published, d.modified && 'updated ' + d.modified].filter(Boolean).join(', ') || 'none found in the page\'s HTML'));
    L.push('- Call to action in the page content: ' + (d.cta ? 'yes' : 'none found'));
    if (d.schema_types.length) L.push('- Structured data: ' + d.schema_types.join(', '));
  } else {
    L.push('- Tables, author, publication date, call to action: NOT CHECKED (the page\'s HTML could not be read in full, and the text reader drops tables and bylines). Never say the page lacks them.');
  }
  if (d.headings.length) L.push('- Headings: ' + d.headings.slice(0, 20).join(' | '));
  d.facts_text = L.join('\n');
  d.tables_block = (structure && d.tables_text.length) ? 'TABLES ON THE PAGE (from its HTML; the text reader flattened them):\n' + d.tables_text.map((t, i) => 'Table ' + (i + 1) + ':\n' + t.join('\n')).join('\n') : '';
  return d;
};

// CR23 (section 202): the site's pages with ours in them (SP.siteModel), one way for every check of this node
const siteModelCC = () => { let m0 = (ctx.site_model && typeof ctx.site_model === 'object') ? ctx.site_model : null;
  if (!m0) { try { m0 = ($('Site Model').first().json || {}).site_model || null; } catch (e) { m0 = null; } }
  if (!m0) return null;
  const rowsCC = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error); } catch (e) { return []; } };
  const merged = SP.siteModel(m0, rowsCC('Load Drafts (Run)'), rowsCC('Load Ladders (Run)'), { domain: ctx.domain || '' });
  return merged; };
let existingDigest = null;
let existingReaderTitle = null;
const pages = reqs.map((r, i) => {
  const j = res[i] || {};
  let rawText = String(j.page_text || j.data || '');
  let text = strip(rawText);
  // FU-R1: the reader could not read it and the renderer could: the rendered page stands in (its text, and its HTML for the page's facts)
  const rr = RENDER.byIndex[i]; const viaRender = !!(rr && rr.ok && (j.error || text.length < 200));
  if (viaRender) { rawText = rr.raw; text = strip(rawText); }
  if (!viaRender && (j.error || text.length < 200 || /just a moment|access denied|captcha/i.test(text.slice(0, 400)))) return null;
  const cap = r.kind === 'existing' ? CONFIG.existing_chars : CONFIG.other_chars;
  const h = htmlRes[i] || {};
  if (r.kind === 'existing' && !existingReaderTitle) existingReaderTitle = { url: r.url, title: ((String(j.page_text || j.data || '').match(/^Title:[ \t]*(.+)$/m) || [])[1] || '').trim() };   // W05-B: the reader's own title line
  if (r.kind === 'existing' && !existingDigest) existingDigest = digestOf(r, rawText, text, viaRender ? rr.html : (h.error ? '' : (h.page_html != null ? h.page_html : (h.data != null ? h.data : h.body))), Math.min(cap, text.length));
  return { url: r.url, kind: r.kind, words: text.split(/\s+/).length, text: text.slice(0, cap), ...(viaRender ? { read_via: 'rendered' } : {}) };
}).filter(Boolean);
// FU-R1: the pages the rendered homepage links to (the services page, the page closest to the search), read rendered too
for (const m of RENDER.more) { const text = strip(m.raw); if (text.length < 200) continue;
  pages.push({ url: m.url, kind: m.kind, words: text.split(/\s+/).length, text: text.slice(0, CONFIG.other_chars), read_via: 'rendered' }); }
// FU-R1: a client-rendered site has no sitemap the run could read, so its own pages were unknown as link targets; the rendered homepage's
// menu is that list (only when the sitemap gave nothing, so a site with a sitemap keeps exactly the candidates it had)
const renderedLinks = (RENDER.home && !(ctx.site_urls || []).length) ? CRK.links(RENDER.home.html, RENDER.home.url, ctx.domain).slice(0, CRK.CONFIG.links_kept) : [];
const linkCands = (() => { if (!renderedLinks.length) return null; const base = ctx.internal_link_candidates || [];
  const have = new Set(base.map(c => String((c && c.url) || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')));
  return base.concat(renderedLinks.filter(l => !have.has(l.url.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')))
    .map(l => ({ url: l.url, path: l.path, ...(l.title ? { title: l.title } : {}), source: 'rendered homepage' }))); })();
const clientRender = RENDER.tried.length ? { rendered: RENDER.tried.filter(t => t.rendered).length, tried: RENDER.tried.length, cap: CRK.CONFIG.max_pages,
  pages: RENDER.tried, links_found: renderedLinks.length, ...(RENDER.more_plan ? { more: RENDER.more_plan } : {}),
  method: 'read after the page\'s scripts ran (the reader\'s browser engine), because the plain reading of the page was an empty script shell' } : null;
const existing = pages.find(p => p.kind === 'existing');
// P2-5 (2026-10-12, Phase 2 live check §3): a page of the inventory that already answers this keyword (Client Page Requests -> SM.matchPage)
// becomes this run's existing page, whether or not the fetch of it succeeded. The verdict, the brief, the schema and the report then improve
// THAT URL — run 444 recommended a second page for "uae e invoicing penalties" although the site's own page had been live since August.
const matchedReq = reqs.find(r => r && r.kind === 'existing' && r.existing_page && r.existing_page.url) || null;
const inventoryPage = (!(ctx.existing_page && ctx.existing_page.url) && matchedReq) ? matchedReq.existing_page : null;
// H2 (2026-10-27, exec 2575): the ladder planned a new page, so a page the sitemap matched is not this run's page to rewrite
const ignoredReq = reqs.find(r => r && r.ignored_existing && r.ignored_existing.url) || null;
// W07-B (2026-10-31, docs/page-quality-2026-10-29/WAVE06.md section 10, K1): after "Write it anyway" the new page reused the kept page's
// title tag word for word, because nothing knew what that title was. The kept page's own title tag and main heading, from its HTML read in
// this very run (else the reader's first heading for the H1), else from the page inventory; empty when neither has them, and the later
// checks then say "not checked". Only for a page the client chose to keep (a ladder's planned page keeps its own rule).
const ignoredIdentity = (() => {
  const ig = ignoredReq && ignoredReq.ignored_existing; if (!ig || ig.planned_url) return null;
  const key = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const i = reqs.findIndex(r => r && key(r.url) === key(ig.url));
  let title = '', h1 = '', from = '';
  if (i >= 0) {
    const rr = RENDER.byIndex[i]; const h = htmlRes[i] || {}; const j = res[i] || {};
    const html = String((rr && rr.ok) ? rr.html : (h.error ? '' : (h.page_html != null ? h.page_html : (h.data != null ? h.data : (h.body || '')))));
    const tidyT = (t) => textOfHtml(t).replace(/\s+([:;,.!?])/g, '$1').slice(0, 200);   // inline tags flattened: "<span>Businesses</span>:" reads "Businesses:"
    if (html.length >= 200) { title = tidyT((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
      h1 = tidyT((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || ''); }
    if (!h1 && !j.error) h1 = String(headingsOf(String(j.page_text || j.data || ''))[0] || '').slice(0, 200);
    if (title || h1) from = 'read in this run';
  }
  if (!title && !h1 && typeof SM !== 'undefined') {
    const model = siteModelCC();
    const inv = model ? SM.pages(model).find(p => key(p.url) === key(ig.url)) : null;
    if (inv) { title = String(inv.title || '').slice(0, 200); h1 = String(inv.h1 || '').slice(0, 200); if (title || h1) from = 'the page inventory'; }
  }
  return { title_tag: title, h1, identity_from: from };
})();
const ignoredOut = ignoredReq ? { ...ignoredReq.ignored_existing, ...(ignoredIdentity || {}) } : null;
const all =pages.map(p => p.text).join('\n');
const uniq = (a) => [...new Set((a || []).map(s => s.trim()))];
const client_signals = {
  phone_shown: /\+?\d[\d\s().-]{7,}\d/.test(all),
  email_shown: /[\w.+-]+@[\w-]+\.[\w.]+/.test(all),
  years_claims: uniq(all.match(/\b\d{1,2}\+?\s*years?\b[^.\n]{0,40}/gi)).slice(0, 3),
  credentials: uniq(all.match(/\b(ISO\s?\d{4,5}|certified|accredited|licensed|award(?:ed|-winning)?|official partner|gold partner|silver partner)\b[^.\n]{0,60}/gi)).slice(0, 5),
  numbers: uniq(all.match(/\b\d[\d,.]*\+?\s?(clients?|customers?|projects?|users?|countries|offices|employees|staff|locations|installations?|reviews?)\b/gi)).slice(0, 6),
  locations: uniq(all.match(/\b(Dubai|Abu Dhabi|Sharjah|Riyadh|Jeddah|London|Manchester|New York|Toronto|Sydney|Singapore|Karachi|Lahore|Islamabad|Mumbai|Delhi|Bangalore|Berlin|Paris|Madrid|Amsterdam)\b/g)).slice(0, 5)
};
// ---- W05-B (2026-10-30, page-quality BEFORE_AFTER K4): the page this run would rewrite is confirmed by its OWN words first ----
// K4 ("dynamics 365 partner dubai") took /dynamics-365-project-operations-uae as the page to improve: matched by its address alone (its title
// not on file), so the partner page was written onto the Project Operations page's address and called Ready. A page the inventory or the
// sitemap matched (never one the client or the pipeline named) must be confirmed by its title or main heading (on file, or read in this very
// run) or a Search Console search it earns impressions for (SM.confirmPage). When it is not, this run writes a NEW page at its own address,
// reads the other page as a related page only, and says so (`existing_page_unconfirmed`, shown in the report and the brief).
const EXCONF = (() => {
  const cand = inventoryPage || ((ctx.existing_page && ctx.existing_page.url) ? ctx.existing_page : null);
  if (!cand || ignoredReq || String(cand.source || '') === 'provided' || String(ctx.existing_page_url || '').trim()) return null;
  // CR23 (section 202): the page the run's page action decided on (the ladder's live address, our own page of the same search) needs no
  // confirmation: it was decided by the address the ladder planned or the search we wrote it for, not by a word match
  const paCC = ctx.page_action && typeof ctx.page_action === 'object' ? ctx.page_action : null;
  if (paCC && paCC.action === 'improve' && ['ladder', 'own_page', 'named'].includes(String(paCC.source || '')) && LRU.urlKey(paCC.existing_url) === LRU.urlKey(cand.url)) return null;
  if (typeof SM === 'undefined') return null;
  const key = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  if (String(ctx.ladder_target_url || '').trim() && key(ctx.ladder_target_url) === key(cand.url)) return null;   // the keyword ladder planned this very address for the keyword
  const model = siteModelCC();
  const inv = model ? SM.pages(model).find(p => key(p.url) === key(cand.url)) : null;
  const page = { url: cand.url, title: (inv && inv.title) || cand.title || '', h1: (inv && inv.h1) || '', queries: (inv && inv.queries) || [] };
  const readNow = existingDigest && key(existingDigest.url) === key(cand.url) ? existingDigest : null;
  const rdTitle = existingReaderTitle && key(existingReaderTitle.url) === key(cand.url) ? existingReaderTitle.title : '';
  const htmlTitle = readNow ? String(readNow.html_title || '').replace(/&amp;/g, '&') : '';
  const texts = [{ text: htmlTitle || rdTitle, by: 'its title' }, { text: readNow ? (readNow.headings || [])[0] || '' : '', by: 'its main heading' }].filter(t => t.text);
  const c = SM.confirmPage(model || { pages: [] }, page, ctx.keyword, { texts });
  const title = page.title || (htmlTitle || rdTitle).replace(/\s*[|]\s*[^|]{1,40}$/, '').trim();
  // W07-A (2026-10-31, WAVE06 section 9, the 402 run): what is on file did not confirm the page AND the page reader refused to read it (its
  // fallback failed too). "Has no title, main heading or Search Console search on file" is then not a finding about the page: nobody read
  // it. The check says the page could not be read, and the run decides nothing on it (Parse Verdict's `pages_unread`).
  const unreadMark = !c.ok ? reqs.map((r0, k) => ({ r0, j: res[k] || {} })).find(x => x.r0 && key(x.r0.url) === key(cand.url) && x.j.reader_fallback && x.j.reader_fallback.via === 'none') : null;
  if (unreadMark) return { ok: false, unread: true, cand, title, why: 'it could not be read: ' + (typeof RD !== 'undefined' ? RD.clientReason(unreadMark.j.reader_fallback.refused) : 'the service we use to read web pages did not answer') };
  return { ok: c.ok, cand, title, by: c.by, evidence: c.evidence, why: c.why };
})();
const unreadExisting = EXCONF && EXCONF.unread ? { url: EXCONF.cand.url, title: EXCONF.title, source: EXCONF.cand.source || '', why: EXCONF.why,
  note: 'The page your website already has for this search (' + EXCONF.cand.url + ') could not be read, so nothing was decided about it.' } : null;
const unconfirmed = EXCONF && !EXCONF.ok && !EXCONF.unread ? { url: EXCONF.cand.url, title: EXCONF.title, matched_by: EXCONF.cand.matched_by || (EXCONF.cand.source === 'sitemap' ? 'address' : ''), source: EXCONF.cand.source || '',
  why: EXCONF.why, note: 'Written as a new page at its own address: ' + EXCONF.why + '.' } : null;
if (unconfirmed) for (const p of pages) if (p.kind === 'existing') p.kind = 'related';
const confirmedPage = EXCONF && EXCONF.ok ? { ...EXCONF.cand, ...(EXCONF.title && !EXCONF.cand.title ? { title: EXCONF.title } : {}), confirmed_by: EXCONF.evidence } : null;
return [{ json: { ...ctx, ...(inventoryPage ? { existing_page: inventoryPage, existing_page_url: ctx.existing_page_url || inventoryPage.url } : {}),
  ...(ignoredReq ? { existing_page: null, existing_page_ignored: ignoredOut } : {}),
  ...(confirmedPage ? { existing_page: confirmedPage } : {}),
  ...(unconfirmed ? { existing_page: null, existing_page_url: String(ctx.existing_page_url || ''), existing_page_unconfirmed: unconfirmed } : {}),
  ...(unreadExisting ? { existing_page: null, existing_page_url: String(ctx.existing_page_url || ''), existing_page_unread: unreadExisting } : {}),   // W07-A
  client_pages: pages, client_pages_read: pages.length, existing_page_text: (existing && !unconfirmed) ? existing.text : '', existing_page_tables: (existingDigest && !unconfirmed) ? existingDigest.tables_block : '', existing_page_digest: unconfirmed ? null : existingDigest,
  existing_page_facts_text: (existingDigest && !unconfirmed) ? existingDigest.facts_text : '', client_signals,
  ...(linkCands ? { internal_link_candidates: linkCands } : {}), ...(clientRender ? { client_render: clientRender } : {}) } }];
