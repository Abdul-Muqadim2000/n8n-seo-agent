// ---- source kit (G4, 2026-10-11; inlined through the __SOURCES__ marker): what a citation is worth, what a figure says, and clean links.
// The 2026-10-11 review found a page that cited one vendor blog (trangotech.com) three times and kept Google's `?srsltid=` on a Statista
// link, with no check that the numbers in the copy are the numbers the source actually carries (RESULTS.md §2.4, exec 365).
//   SRC.clean(url)      strips the tracking parameters (utm_*, srsltid, gclid, fbclid …) from any link, in the copy and in the schema.
//   SRC.tier(url)       primary (government, standards, official statistics) > research > press > vendor documentation > weak.
//                       A vendor's blog or "resources" post is weak, like any unknown site; at most one citation per weak domain.
//   SRC.figures(text)   every figure with its position: percentages, currency amounts, magnitudes (k / m / bn), years, counts >= 1,000.
//                       Small bare numbers ("3 steps", "8 phases") are not claims and are never checked.
//   SRC.hasFigure(f, t) the same figure in the source text, in any format: separators, "m" / "million", "AED 50m" / "AED 50 million".
// Regex only: the n8n Code sandbox has no URL constructor.
const SRC = (() => {
  const TRACK = /^(?:utm_[a-z0-9_]*|srsltid|gclid|gbraid|wbraid|dclid|fbclid|msclkid|yclid|twclid|ttclid|igshid|mc_cid|mc_eid|_hsenc|_hsmi|hsa_[a-z0-9_]*|s_kwcid|vero_id|oly_enc_id|cmpid|mkt_tok|spm|scid|ref_src|pk_campaign|pk_kwd|piwik_campaign|at_medium|at_campaign)$/i;
  const host = (u) => { const m = String(u == null ? '' : u).trim().match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };
  // ---- FU-SV (2026-10-29, page-quality BEFORE run K7): a search-engine redirect is never a source ----
  // One run's facts search answered 16 of its 19 results as Google redirects (https://google.com/goto?url=CAES..., an opaque token, domain
  // "google.com", rated a high-authority source because it is Google), and all five citations of the delivered page pointed there.
  // `isRedirect` knows the redirect forms (Google /url, /goto, /aclk, /imgres, the Vertex AI grounding redirect, Google News article
  // tokens, Bing /ck/a); `unwrap` returns the real target when the redirect carries it (?q=https://..., ?url=https%3A..., Bing's
  // u=a1<base64>), else ''. `clean` unwraps a redirect that carries its target, so every caller that cleans a link gets the real page; an
  // opaque redirect is returned as it is, and the caller drops the link and keeps its words (`unredirect`). `tier` rates an opaque one weak.
  const REDIR = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:url|goto|aclk|search\/url|imgres)(?=[?\/#]|$)|vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/|news\.google\.com\/(?:rss\/)?(?:articles|read)\/|bing\.com\/ck\/a(?=[?\/#]|$))/i;
  const isRedirect = (u) => REDIR.test(String(u == null ? '' : u).trim());
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const b64 = (t) => { let bits = 0, val = 0, out = ''; for (const ch of String(t).replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')) {
    const i = B64.indexOf(ch); if (i < 0) return ''; val = ((val << 6) | i) & 0xffffff; bits += 6; if (bits >= 8) { bits -= 8; out += String.fromCharCode((val >> bits) & 255); } } return out; };
  const dec = (v) => { let x = String(v || ''); for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(x); i++) { try { x = decodeURIComponent(x); } catch (e) { break; } } return x; };
  const param = (s, names) => { const q = s.indexOf('?'); if (q < 0) return ''; const qs = s.slice(q + 1).replace(/#.*$/, '');
    for (const n of names) for (const p of qs.split('&')) { const e = p.indexOf('='); if (e > 0 && p.slice(0, e).toLowerCase() === n) return p.slice(e + 1); } return ''; };
  const unwrap = (u, depth) => {
    const s = String(u == null ? '' : u).trim(); if (!isRedirect(s)) return s;
    let t = '';
    if (/bing\.com\/ck\/a/i.test(s)) { const v = dec(param(s, ['u'])); t = /^a1/.test(v) ? b64(v.slice(2)) : v; }
    else if (!/vertexaisearch|news\.google|\/aclk/i.test(s)) t = dec(param(s, /\/imgres/i.test(s) ? ['imgrefurl'] : ['url', 'q', 'u']));
    t = String(t || '').trim();
    if (!/^https?:\/\/[^\s\/?#]+\.[^\s]*$/i.test(t) || /[\s<>"]/.test(t)) return '';
    return isRedirect(t) ? ((depth || 0) < 2 ? unwrap(t, (depth || 0) + 1) : '') : t;
  };
  const clean = (u) => {
    let s = String(u == null ? '' : u).trim();
    if (isRedirect(s)) { const t = unwrap(s); if (!t) return s; s = t; }
    if (!s || s.indexOf('?') < 0) return s;
    const h = s.indexOf('#'); const frag = h >= 0 ? s.slice(h) : ''; const noFrag = h >= 0 ? s.slice(0, h) : s;
    const q = noFrag.indexOf('?'); if (q < 0) return noFrag + frag;
    const kept = noFrag.slice(q + 1).split('&').filter(p => p && !TRACK.test(p.split('=')[0]));
    return noFrag.slice(0, q) + (kept.length ? '?' + kept.join('&') : '') + frag;
  };
  const key = (u) => clean(String(u == null ? '' : u)).toLowerCase().replace(/[#?].*$/, '').replace(/\/+$/, '');
  const PRIMARY = /(^|\.)(gov|edu|mil|int)$|(^|\.)(gov|edu|ac|mil)\.[a-z]{2,3}$|(^|\.)(europa\.eu|who\.int|oecd\.org|worldbank\.org|imf\.org|un\.org|unctad\.org|ilo\.org|wto\.org|iso\.org|w3\.org|ietf\.org|oasis-open\.org|gs1\.org|peppol\.eu|peppol\.org|openpeppol\.org|etsi\.org|cen\.eu|bis\.org|eurostat\.eu|u\.ae)$/i;
  const RESEARCH = /(^|\.)(statista\.com|gartner\.com|forrester\.com|idc\.com|mckinsey\.com|deloitte\.com|pwc\.com|kpmg\.com|ey\.com|accenture\.com|bcg\.com|bain\.com|hbr\.org|ibisworld\.com|grandviewresearch\.com|marketsandmarkets\.com|mordorintelligence\.com|nielsen\.com|pewresearch\.org|cbinsights\.com|statcounter\.com|similarweb\.com)$/i;
  const PRESS = /(^|\.)(reuters\.com|bloomberg\.com|bbc\.com|bbc\.co\.uk|nytimes\.com|wsj\.com|ft\.com|economist\.com|apnews\.com|cnbc\.com|theguardian\.com|forbes\.com|techcrunch\.com|zdnet\.com|arstechnica\.com|theregister\.com|gulfnews\.com|khaleejtimes\.com|thenationalnews\.com|arabianbusiness\.com|zawya\.com|bizjournals\.com)$/i;
  const VENDOR = /(^|\.)(microsoft\.com|oracle\.com|sap\.com|odoo\.com|zoho\.com|salesforce\.com|netsuite\.com|sage\.com|xero\.com|intuit\.com|quickbooks\.intuit\.com|google\.com|adobe\.com|aws\.amazon\.com|amazon\.com|ibm\.com|stripe\.com|shopify\.com|hubspot\.com|atlassian\.com|cloudflare\.com|mozilla\.org|developer\.mozilla\.org)$/i;
  const BLOGGY = /\/(?:blog|blogs|insights|resources|articles|news|post|posts|guides?)(?:\/|$)/i;
  const tier = (u0) => {
    const u = isRedirect(u0) ? unwrap(u0) : u0;   // FU-SV: a redirect is rated as its target; an opaque one has no host we can rate
    const h = host(u); if (!h) return 'weak';
    if (PRIMARY.test(h)) return 'primary';
    if (RESEARCH.test(h)) return 'research';
    if (PRESS.test(h)) return 'press';
    if (VENDOR.test(h)) return BLOGGY.test(String(u || '')) ? 'weak' : 'vendor';   // a vendor's own documentation is usable; its blog is not
    return 'weak';
  };
  const TIERS = { primary: 'official or standards body', research: 'research house', press: 'major press', vendor: 'vendor documentation', weak: 'no independent authority (vendor or agency blog, listicle, unknown site)' };
  const strong = (u) => tier(u) !== 'weak';
  // ---- figures ----
  const MAG = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, bn: 1e9, b: 1e9, billion: 1e9, tn: 1e12, trillion: 1e12 };
  const CUR = '(?:AED|USD|SAR|QAR|KWD|BHD|OMR|EGP|PKR|INR|EUR|GBP|ZAR|Dhs?|SR|Rs\\.?|\\$|€|£|₹)';
  const NUM = '\\d[\\d,]*(?:\\.\\d+)?';
  const UNITS = '(?:thousand|trillion|million|billion|mn|bn|tn|k|m|b)';   // longest first: "1,802 million" must not match as "1,802 m"
  const UNIT = '(?:\\s?' + UNITS + '\\b)?';
  const FIG_RE = new RegExp('(' + [
    CUR + '\\s?' + NUM + UNIT,                                     // AED 50m, $1.2 billion
    NUM + '\\s?' + UNITS + '\\b\\s?' + CUR,                        // 50 million AED
    NUM + '\\s?(?:%|percent\\b|per cent\\b|percentage points?\\b)',  // 23%, 1.74 percent
    NUM + '\\s?' + UNITS + '\\b',                                  // 2.4 million
    '(?:19|20)\\d{2}(?![\\d-])',                                    // a year, not part of a longer number or a date range code
    '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?',                             // 1,234 / 12,345.6
    '\\d{4,}(?:\\.\\d+)?'                                           // 25000
  ].join('|') + ')', 'gi');
  const valueOf = (raw) => {
    const s = String(raw == null ? '' : raw).trim().replace(/[.,;:]+$/, '');
    if (!s) return null;
    const low = s.toLowerCase();
    const digits = (low.match(new RegExp(NUM)) || [''])[0];
    const n = Number(digits.replace(/,/g, ''));
    if (!digits || !Number.isFinite(n)) return null;
    const mm = low.match(/\d\s*(k|mn|m|bn|b|tn)\b/) || low.match(/\b(thousand|million|billion|trillion)s?\b/);
    const mag = mm ? MAG[mm[1]] : 0;
    const pct = /%|percent|per cent/.test(low);
    return { raw: s, n, v: mag ? n * mag : n, pct, year: !mag && !pct && /^(?:19|20)\d{2}$/.test(digits) };
  };
  // every figure with where it sits, so the caller can bracket it in place
  // `raw` is the figure without its trailing punctuation, and `length` matches it, so a caller can replace it in place without eating the full stop
  const figures = (text) => { const out = []; for (const m of String(text == null ? '' : text).matchAll(FIG_RE)) { const f = valueOf(m[0]); if (f) out.push({ ...f, index: m.index, length: f.raw.length }); } return out; };
  // ---- R37 (2026-10-16, re-rating 2026-10-15): the SOURCE side reads numbers written in words, and a snippet cut before its unit ----
  // Live (exec 616) McKinsey's snippet read "Forty percent of respondents … report scaling AI agents, up from 27 ... Read more". The draft
  // quoted it exactly ("40% … up from 27%") and both figures were masked as "not carried": the matcher knew only digits, and the snippet
  // was cut before "percent". `spelled()` rewrites number words into digits ("Forty percent" -> "40 percent", "fifty million dirhams" ->
  // "50 million dirhams", "a third" -> "33.3 percent") on the text a figure is LOOKED UP in — never on the draft, whose figure positions the
  // caller brackets in place. `cutPct()` accepts a bare number that sits right where the snippet was cut ("27 ..." / "27…" / the end of
  // the text) only for a percentage, and only when the same excerpt states a percentage within the 240 characters before it: the number
  // itself must be there, and the unit it lost is the one the sentence was using. Nothing else is loosened: a number the excerpt does not
  // carry is still not carried, and a bare number in a COMPLETE sentence ("up from 27 respondents.") still vouches for nothing.
  const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const NW = '(?:' + Object.keys(TENS).concat(Object.keys(ONES).sort((a, b) => b.length - a.length)).join('|') + '|hundred)';
  const NW_RUN = new RegExp('\\b' + NW + '(?:(?:[\\s-]+|\\s+and\\s+)' + NW + ')*\\b', 'gi');
  const FRACTIONS = [[/\b(?:a|one)[\s-]+half\b|\bhalf\s+of\b/gi, '50 percent'], [/\btwo[\s-]+thirds\b/gi, '66.7 percent'], [/\b(?:a|one)[\s-]+third\b/gi, '33.3 percent'],
    [/\bthree[\s-]+quarters\b/gi, '75 percent'], [/\b(?:a|one)[\s-]+quarter\b/gi, '25 percent']];
  const spelled = (text) => {
    let t = String(text == null ? '' : text);
    for (const fr of FRACTIONS) t = t.replace(fr[0], fr[1]);
    return t.replace(NW_RUN, (run) => {
      let cur = 0, any = false;
      for (const w of run.toLowerCase().split(/[\s-]+/)) {
        if (w === 'and') continue;
        if (w === 'hundred') { cur = (cur || 1) * 100; any = true; continue; }
        const v = ONES[w] != null ? ONES[w] : TENS[w]; if (v == null) return run; cur += v; any = true;
      }
      return any ? String(cur) : run;
    });
  };
  // a fraction is stated to one decimal ("a third" = 33.3%) and quoted rounded ("33%"): both are the source's figure
  const ROUNDED = { 33.3: 33, 66.7: 67 };
  const valueSetOf = (t) => { const s = new Set(); for (const f of figures(t)) { s.add(f.v); if (f.pct && ROUNDED[f.v] != null) s.add(ROUNDED[f.v]); } return s; };
  const PCT_NEAR = /%|\bper\s?cent\b|\bpercent(?:age)?\b/i;
  const cutPct = (f, t) => {
    if (!f || !f.pct || f.year) return false;
    const n = String(f.n).replace(/[.]/g, '\\.');
    const re = new RegExp('(^|[^\\d.,$€£₹])' + n + '\\s*(?:\\.{3}|…|$)', 'g');
    for (const m of t.matchAll(re)) { const at = m.index + m[1].length; if (PCT_NEAR.test(t.slice(Math.max(0, at - 240), at))) return true; }
    return false;
  };
  // the magnitude is part of the figure: "AED 50 million" in the source does not vouch for "AED 50bn" in the draft
  const valueSet = (text) => valueSetOf(spelled(text));
  const hasFigure = (f, text) => { if (!f) return false; const t = spelled(text); return valueSetOf(t).has(f.v) || cutPct(f, t); };
  // an excerpt the run read was cut short (a search snippet: "…", "...", "Read more"): a figure missing from it is "not in the excerpt
  // the run read", never "the source does not carry it" — the page itself was never read in full.
  const cutShort = (text) => /\.{3}|…|\bread more\b/i.test(String(text == null ? '' : text));
  // FU-SV: every link of a text (Markdown links and images, HTML anchors, autolinks, bare URLs) that is a search-engine redirect becomes
  // its real target when the redirect carries it; an opaque one loses its link and keeps its words, so the attribution stays readable.
  const unredirect = (text) => {
    const resolved = [], dropped = [];
    const fix = (u) => { const t = unwrap(u); if (t) { const c = clean(t); resolved.push({ from: u, to: c }); return c; } dropped.push(u); return ''; };
    let t = String(text == null ? '' : text);
    if (!/google\.|vertexaisearch|bing\.com/i.test(t)) return { text: t, resolved, dropped };
    t = t.replace(/(!?)\[([^\[\]]*)\]\((https?:\/\/[^)\s]+)((?:\s+"[^"]*")?)\)/g, (m, bang, a, u, ttl) => { if (!isRedirect(u)) return m; const r = fix(u); return r ? bang + '[' + a + '](' + r + ttl + ')' : (bang ? '' : a); });
    t = t.replace(/<a\b([^>]*?)\bhref=(["'])(https?:\/\/[^"']+)\2([^>]*)>([\s\S]*?)<\/a>/gi, (m, pre, q, u0, post, inner) => { const u = u0.replace(/&amp;/g, '&'); if (!isRedirect(u)) return m; const r = fix(u); return r ? '<a' + pre + 'href=' + q + r.replace(/&/g, '&amp;') + q + post + '>' + inner + '</a>' : inner; });
    t = t.replace(/<(https?:\/\/[^>\s]+)>/g, (m, u) => { if (!isRedirect(u)) return m; const r = fix(u); return r ? '<' + r + '>' : ''; });
    t = t.replace(/(^|[\s(])(https?:\/\/[^\s)<>\]"']+)/g, (m, pre, u) => { if (!isRedirect(u)) return m; return pre + fix(u); });
    if (dropped.length) t = t.replace(/[ \t]*\([ \t]*\)/g, '');
    return { text: t, resolved, dropped };
  };
  return { TRACK, clean, key, host, tier, TIERS, strong, figures, valueOf, valueSet, hasFigure, spelled, cutShort, FIG_RE, isRedirect, unwrap, unredirect };
})();
// ---- anchor kit (D9, 2026-10-11; inlined through the __ANCHOR__ marker): the words a link to one of our own pages is written with.
// Live, "Guides in this series" linked to "Facts erp" and "Erp software dubai" — a raw keyword string with one capital letter (exec 365).
// anchorText() uses the page's own title when we have one, else title-cases the keyword and keeps acronyms: a token that is already
// all-caps and at most 4 letters is left alone, a known acronym (erp, uae, vat, crm, …) is upper-cased, mixed-case names keep their shape,
// and the small joining words stay lower-case unless they start the anchor. Regex only (no URL constructor in the n8n Code sandbox).
const ACRONYMS = new Set(['erp', 'uae', 'vat', 'crm', 'seo', 'sem', 'ppc', 'api', 'ai', 'bi', 'hr', 'it', 'ui', 'ux', 'qa', 'b2b', 'b2c', 'd2c', 'ksa', 'gcc', 'eu', 'uk', 'us', 'usa', 'uae', 'pos', 'edi', 'gst', 'trn', 'asp', 'sme', 'smb', 'cms', 'roi', 'kpi', 'sla', 'ocr', 'cfo', 'ceo', 'cto', 'coo', 'cio', 'rfp', 'rfq', 'kyc', 'aml', 'iso', 'xml', 'json', 'csv', 'pdf', 'url', 'sap', 'wps', 'fta', 'llm', 'rpa', 'mrp', 'scm', 'plm', 'eam', 'etl', 'pim', 'epm', 'ocr', 'vpn', 'sso', 'mfa', 'cpa', 'cfa', 'ifrs', 'gaap', 'nda', 'tco', 'sku', 'erp']);
const ANCHOR_MIXED = { saas: 'SaaS', paas: 'PaaS', iaas: 'IaaS', ecommerce: 'eCommerce', zatca: 'ZATCA', peppol: 'Peppol', emaratax: 'EmaraTax', iphone: 'iPhone', ipad: 'iPad', javascript: 'JavaScript', wordpress: 'WordPress', youtube: 'YouTube', linkedin: 'LinkedIn', chatgpt: 'ChatGPT', openai: 'OpenAI', netsuite: 'NetSuite', quickbooks: 'QuickBooks', powerbi: 'PowerBI' };
const ANCHOR_SMALL = new Set(['a', 'an', 'and', 'the', 'of', 'for', 'in', 'on', 'to', 'at', 'by', 'or', 'vs', 'via', 'with', 'from', 'into', 'per']);
function titleCaseKeyword(s) {
  const words = String(s == null ? '' : s).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  return words.map((w, i) => {
    const bare = w.replace(/[^A-Za-z0-9&]/g, '');
    if (!bare) return w;
    if (bare === bare.toUpperCase() && bare.length <= 4 && /[A-Z]/.test(bare)) return w;   // already an acronym, e.g. "ERP"
    const low = bare.toLowerCase();
    const sub = (rep) => w.replace(bare, rep);
    if (ACRONYMS.has(low)) return sub(low.toUpperCase());
    if (ANCHOR_MIXED[low]) return sub(ANCHOR_MIXED[low]);
    if (i > 0 && ANCHOR_SMALL.has(low)) return sub(low);
    if (bare !== low && /[A-Z]/.test(bare.slice(1))) return w;   // a name the caller already cased ("McKinsey", "eInvoicing")
    return sub(low.charAt(0).toUpperCase() + low.slice(1));
  }).join(' ');
}
// a page = { title?, keyword?, url } -> the words to link it with (never an empty string, never a bare URL path in lower case)
function anchorText(p) {
  const o = p && typeof p === 'object' ? p : { keyword: p };
  const t = String(o.title || '').trim();
  if (t) return t.replace(/\s*\|\s*[^|]{1,40}$/, '').trim() || t;   // "ERP Software UAE | Tech&" -> "ERP Software UAE"
  const kw = String(o.keyword || '').trim();
  if (kw) return titleCaseKeyword(kw);
  const path = String(o.url || '').replace(/^https?:\/\/[^\/]+/i, '').replace(/[?#].*$/, '').replace(/^\/+|\/+$/g, '').split('/').pop().replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_]+/g, ' ').trim();
  return titleCaseKeyword(path) || String(o.url || '');
}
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
// ---- JOBT: a placeholder author job title is no job title (F-29, production review 2026-11-12; build section 189) ----
// An author job title of "User" was accepted and printed on every byline ("Name, User"), in the Person schema and in the author box. The
// web app now refuses such a title; profile rows stored before that still carry it, so every engine node that PRINTS a job title reads it
// through JOBT.real: a placeholder is '' (the line is left out), never printed. The placeholders are only these words, whole, case and
// spacing aside: "User", "N/A", "-", "none", "test", "job title", "title" ("Owner", "Administrator", "Tester" are real titles). The content
// readiness rule (_readiness.js, word for word app/shared/src/readiness.ts) is not changed. Inlined by build_v4.py / build_monitors.py
// (marker JOB_TITLE in a block comment). Pure.
const JOBT = (() => {
  const LIST = ['user', 'n/a', '-', 'none', 'test', 'job title', 'title'];
  const SET = new Set(LIST);
  const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
  /** true for a job title that is not one; an empty title is missing, not a placeholder */
  const isPlaceholder = (v) => SET.has(norm(v));
  /** the job title to print: '' for a placeholder, else the title with its spacing collapsed */
  const real = (v) => (isPlaceholder(v) ? '' : String(v == null ? '' : v).replace(/\s+/g, ' ').trim());
  return { isPlaceholder, real, LIST };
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
// Framework-agnostic blog package for every content run: the article as clean HTML (with the JSON-LD blocks), as Markdown, and a meta.json
// (title, slug, meta description, H1, keywords, headings, links, schema, word count, content score, suggested URL, publish checklist).
// Attached to the e-mail and returned in the API callback next to the PDF / Word report. Runs without content pass through untouched.
// v4.4: byline + author box (E-E-A-T), linked table of contents (H2 ids), hub "Guides in this series" block, case-study snapshot box,
// local NAP block, video embed with transcript; the copywriter's [Image: ...] marker lines are dropped (the image plan places the figures).
const item = $input.first(); const d = item.json || {};
const md0 = String(d.page_markdown || '');
if (!md0.trim()) return [item];
// W0-A (2026-10-29, page-quality PLAN Fix 1): `:\s*(.+)$` ran over the line end, so an empty "Meta Description:" took the next line
// ("Slug: ms-365-erp-uae") as the description and the Slug line was lost (production run 3299). Each field is read on its own line.
const metaRe = /^(Title|Meta Description|Slug|Primary Keyword|Secondary Keywords):[ \t]*(.*)$/gim;
const metaLines = {}; let mm; while ((mm = metaRe.exec(md0)) !== null) metaLines[mm[1].toLowerCase()] = mm[2].trim();
let md = md0.replace(metaRe, '').replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi, '').replace(/^\s*(Production Brief|Note|Editor's note):.*$/gim, '').replace(/[ \t]*\[(?:Image|Video)\s*:(?:[^\[\]\n]|\[[^\[\]\n]*\])*\][ \t]*/gi, '').replace(/\n{3,}/g, '\n\n').trim();
const __redir = SRC.unredirect(md); md = __redir.text;   // FU-SV (2026-10-29): a search-engine redirect never reaches the package: its target, or its words without the link
md = md.replace(/\]\((https?:\/\/[^)\s]+)\)/g, (m, u) => '](' + SRC.clean(u) + ')');   // FIX_PLAN G4: utm_*, srsltid, gclid, fbclid never reach the published page
const h1 = (md.match(/^#\s+(.+)$/m) || [])[1] || '';
md = md.replace(/^#\s+.+$\n?/m, '').trim();
// FU-SV (2026-10-29, page-quality BEFORE run, 3 of 8 pages): one byline. The package prints the structured byline under the H1 (author,
// "Updated" date, reviewer) on every article and, with a profile on file, on every other page; the writer also wrote its own ("Written by
// the ... Team and reviewed by ...", "This page was written by ... and reviewed by ...", "*By ... · Updated ...*"), so the page named its
// author twice. A paragraph that is only such a line (up to 70 words, opening with it, naming the author, the reviewer, the business or
// its team) is taken out when the structured byline will be printed; one naming a reviewer is taken out only when the byline names one.
const byline_duplicates_removed = [];
{
  const AU0 = d.author || null, RV0 = d.reviewer || null;
  const al0 = d.article_like != null ? !!d.article_like : /blog|guide|article|pillar|hub|case stud/.test(String(d.recommended_page || d.page_type || '').toLowerCase());
  if (al0 || AU0) {
    const OPEN = /^(?:(?:this|the|our)\s+(?:page|guide|article|post|piece|checklist|comparison|overview|explainer|content)\s+(?:was|is|has been)\s+)?(?:written|authored|prepared|produced|created|compiled)(?:\s+and\s+(?:reviewed|checked|fact[- ]checked|edited))?\s+by\b|^(?:(?:it|this (?:page|guide|article))\s+(?:was|has been)\s+)?(?:reviewed|fact[- ]checked|checked)\s+by\b|^by\s+[^.·]{2,120}·\s*(?:updated|published|last updated)\b/i;
    const who = [AU0 && AU0.name, RV0 && RV0.name, (d.site_profile || {}).business_name].map(x => String(x || '').toLowerCase().trim()).filter(x => x.length >= 3);
    md = md.split('\n').filter(line => {
      const t = line.trim(); if (!t || /^(?:#|[-+]\s|\d+[.)]\s|\||>|!\[)/.test(t)) return true;
      const p = t.replace(/\[([^\[\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim();
      if (!OPEN.test(p) || p.split(' ').length > 70) return true;
      const low = p.toLowerCase();
      if (!(who.some(w => low.includes(w)) || /\b(?:our|team|consultants?|editors?|experts?)\b/.test(low))) return true;
      if (/\b(?:reviewed|fact[- ]checked|checked)\s+by\b/.test(low) && !RV0) return true;   // the structured byline names no reviewer: keep the only mention
      byline_duplicates_removed.push(p.slice(0, 200)); return false;
    }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
}
const esc =(s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => { let t = esc(s); t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'); t = t.replace(/\[([^\[\]]+)\]\(([^)]+)\)/g, (m, a, u) => '<a href="' + SRC.clean(u) + '">' + a + '</a>'); return t; };   // FIX_PLAN G4: no tracking parameters leave the package
const anchorIds = new Map();   // H2 ids for the table of contents (unique, stable)
const anchorOf = (h) => { if (anchorIds.has(h)) return anchorIds.get(h); let a = String(h).toLowerCase().replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section'; let k = a, i = 2; while ([...anchorIds.values()].includes(k)) k = a + '-' + (i++); anchorIds.set(h, k); return k; };
function mdToHtml(text) {
  const out = []; let list = null, table = null;
  const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
  const closeTable = () => { if (table) { out.push('</tbody></table>'); table = null; } };
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (l.startsWith('|')) { closeList(); if (/^\|[\s:|-]+\|$/.test(l)) continue; const cells = l.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      if (!table) { out.push('<table><thead><tr>' + cells.map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>'); table = 'open'; } else out.push('<tr>' + cells.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>'); continue; }
    closeTable();
    if (!l) { closeList(); continue; }
    let x;
    if ((x = l.match(/^(#{2,4})\s+(.+)$/))) { closeList(); const h = x[1].length; out.push('<h' + h + (h === 2 ? ' id="' + anchorOf(x[2]) + '"' : '') + '>' + inline(x[2]) + '</h' + h + '>'); continue; }
    if ((x = l.match(/^>\s*(.+)$/))) { closeList(); out.push('<blockquote><p>' + inline(x[1]) + '</p></blockquote>'); continue; }
    if ((x = l.match(/^Q\d+:\s*(.+)$/))) { closeList(); out.push('<h3>' + inline(x[1]) + '</h3>'); continue; }
    if ((x = l.match(/^A\d+:\s*(.+)$/))) { closeList(); out.push('<p>' + inline(x[1]) + '</p>'); continue; }
    if ((x = l.match(/^[-*]\s+(.+)$/))) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(x[1]) + '</li>'); continue; }
    if ((x = l.match(/^\d+\.\s+(.+)$/))) { if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(x[1]) + '</li>'); continue; }
    closeList(); out.push('<p>' + inline(l) + '</p>');
  }
  closeList(); closeTable(); return out.join('\n');
}
const opaqueRedirect = (v) => typeof v === 'string' && SRC.isRedirect(v) && !SRC.unwrap(v);   // FU-SV: no schema citation through a redirect
const cleanUrls = (x) => Array.isArray(x) ? x.filter(v => !opaqueRedirect(v)).map(cleanUrls) : opaqueRedirect(x) ? '' : (x && typeof x === 'object') ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, cleanUrls(v)])) : (typeof x === 'string' && /^https?:\/\//i.test(x) ? SRC.clean(x) : x);
const schema = (Array.isArray(d.schema_blocks) ? d.schema_blocks : []).map(b => (b && b.json) ? { ...b, json: cleanUrls(b.json) } : cleanUrls(b));
const title = metaLines.title || h1 || d.keyword || 'New page';
const slugOf = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
// F-05 (production review 2026-11-12): a title with no Latin letters left the slug "page" (every such page at /page); the keyword's own slug comes first
// CR26 U1 (client report 2026-11-26, devaicon.com exec 16374; PLAN O3, contract C2): an improve run is a NEW VERSION of the page it improves.
// The run decided "improve /services/ai-app-development-companies" and delivered the slug "ai-app-development" (the brief's own), files named
// ai-app-development.*, and a checklist for a new page; the client created a new page and the CMS made "-2". The page's own address decides
// now: SP.updateTarget (v5/code/_site_pages.js, computed by Parse Verdict, carried by Build Word File) gives its url, path, slug (the path's
// last segment), its previous title / H1 and the search it belongs to. A new page (update_target null) keeps the rule below unchanged.
const UPD = (d.update_target && typeof d.update_target === 'object' && /^https?:\/\//i.test(String(d.update_target.url || ''))) ? d.update_target : null;
const updateLine = UPD ? 'This is a new version of ' + String(UPD.url).trim() + '. Replace that page\'s text; do not create a new page.' : '';   // the words of SP.UPDATE_LINE (harness CR26U1-3 holds them together)
const slug = UPD ? (slugOf(UPD.slug) || 'home') : (slugOf(d.content_brief_slug || metaLines.slug || title) || slugOf(d.keyword) || 'page');
const description = /^(?:Title|Meta Description|Meta Title|Slug|Primary Keyword|Secondary Keywords|URL|Page Type)\s*:/i.test(metaLines['meta description'] || '') ? '' : (metaLines['meta description'] || '');   // W0-A: a field label is never a description
const headings = [...md.matchAll(/^(#{2,3})\s+(.+)$/gm)].map(x => ({ level: x[1].length, text: x[2].trim() }));
// client report 2026-11-17 (Q2, section 197): the questions this page was written to answer, said in the package and the app's content report,
// so a client sees that a service or ladder page carrying an AI question's section was meant to: the AI question the run carried (its own
// ai_target, also when the weekly pages attached it to a ladder page) and the questions the page itself answers under its own headings.
const aiQPB = (() => { let a = d.ai_target && typeof d.ai_target === 'object' ? d.ai_target : null;
  if (!a || !String(a.question || '').trim()) { try { const pb = ($('Parse Brief').first().json || {}).ai_target; a = pb && typeof pb === 'object' ? pb : null; } catch (e) { a = null; } }
  return a && String(a.question || '').trim() ? { question: String(a.question).replace(/\s+/g, ' ').trim().slice(0, 300), kind: a.kind === 'refresh' ? 'refresh' : 'answer', ...(a.target_id || a.targetId ? { target_id: String(a.target_id || a.targetId) } : {}) } : null; })();
const plainQ = (t) => String(t || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim();
const questions_answered = { ai: aiQPB ? [aiQPB] : [],
  headings: [...new Set(headings.filter(h => h.level === 2 && /\?\s*$/.test(plainQ(h.text))).map(h => plainQ(h.text)))].filter(q => !aiQPB || q.toLowerCase() !== aiQPB.question.toLowerCase()).slice(0, 12) };
const links = [...md.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)].map(x => ({ text: x[1], url: x[2] }));
const dom = String(d.domain || '').toLowerCase();
// P2-3 (2026-10-12, Phase 2 live check; D15): every URL this package hands the owner is on the site's canonical host — the delivered
// meta.json said "publish at https://techand.ai/erp-software-uae/" while every link and schema URL of the same page was on www (the bare
// host 308-redirects). `ownUrl` moves a URL of this site onto the canonical host; a URL on another domain is returned unchanged.
let SITE_MODEL = null; try { SITE_MODEL = $('Site Model').first().json.site_model || null; } catch (e) {}
if (!SITE_MODEL && d.site_model && typeof d.site_model === 'object') SITE_MODEL = d.site_model;
const modelFor = (domain) => (SITE_MODEL && SITE_MODEL.domain && SITE_MODEL.domain === SM.helpers.bare(domain)) ? SITE_MODEL : { domain };
const siteUrlOf = (domain, path) => SM.siteUrl(modelFor(domain), path);
const ownUrl = (u) => { const raw = String(u || '').trim(); if (!raw) return raw;
  const host = SM.helpers.hostOf(raw); if (!host || !dom || SM.helpers.bare(host) !== dom) return raw;
  return siteUrlOf(dom, raw.replace(/^https?:\/\/[^\/?#]*/i, '') || '/'); };
const hostOf = (u) => { const m = String(u || '').trim().match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };   // no URL constructor in the n8n Code sandbox (live finding 2026-10-02)
const isInternal = (u) => { const h = hostOf(u); return !!dom && !!h && (h === dom || h.endsWith('.' + dom)); };
const words = md.replace(/\|/g, ' ').replace(/[#>*_`]/g, '').split(/\s+/).filter(Boolean).length;
// ---- image plan: hero + in-body figures as placeholders (the owner drops the files in place; alt text and file names are SEO-ready) ----
const normT = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slugify = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const h2List = headings.filter(x => x.level === 2).map(x => x.text);
let plan = (Array.isArray(d.content_images) ? d.content_images : []).filter(i => i && (i.alt_text || i.subject)).slice(0, 4);
if (!plan.length) plan = [{ placement: 'hero', purpose: 'hero', subject: 'Visual for ' + (h1 || title), alt_text: (h1 || title).slice(0, 120), filename: slug + '-hero.webp' }, ...h2List.filter((_, i) => i === 0 || i === Math.floor(h2List.length / 2)).slice(0, 2).map(h => ({ placement: h, purpose: 'diagram', subject: 'Visual that explains: ' + h, alt_text: (h + ' - ' + (d.keyword || title)).slice(0, 120), filename: slug + '-' + slugify(h).split('-').slice(0, 4).join('-') + '.webp' }))];
if (!plan.some(i => /hero/i.test(i.purpose || '') || /hero/i.test(i.placement || ''))) plan.unshift({ placement: 'hero', purpose: 'hero', subject: 'Visual for ' + (h1 || title), alt_text: (h1 || title).slice(0, 120), filename: slug + '-hero.webp' });
const images = plan.slice(0, 4).map((im, i) => { const hero = /hero/i.test(im.purpose || '') || /hero/i.test(im.placement || ''); const alt = String(im.alt_text || im.subject || title).replace(/^(an? |the )?(image|photo|picture) of /i, '').slice(0, 125);
  const base = slugify(String(im.filename || '').replace(/\.[a-z0-9]+$/i, '')) || (slug + '-' + (hero ? 'hero' : slugify(im.subject || alt).split('-').slice(0, 4).join('-')));
  return { slot: i + 1, purpose: hero ? 'hero' : String(im.purpose || 'photo').toLowerCase(), placement: hero ? 'hero' : String(im.placement || ''), subject: String(im.subject || '').replace(/\s*(?:→|->)\s*/g, ' to ').replace(/\s+[—–]\s+/g, ', ').replace(/…/g, '...'), alt_text: alt, caption: String(im.caption || ''), filename: base + '.webp', path: 'images/' + base + '.webp', width: hero ? 1200 : 1000, height: hero ? 675 : 600, max_kb: hero ? 200 : 150 }; });
const figure = (im, eager) => '<figure><img src="' + esc(im.path) + '" alt="' + esc(im.alt_text) + '" width="' + im.width + '" height="' + im.height + '" loading="' + (eager ? 'eager' : 'lazy') + '">' + (im.caption ? '<figcaption>' + esc(im.caption) + '</figcaption>' : '') + '</figure>';
const mdImg = (im) => '![' + im.alt_text.replace(/[\[\]]/g, '') + '](' + im.path + (im.caption ? ' "' + im.caption.replace(/"/g, "'") + '"' : '') + ')';
const findH2 = (placement) => { const p = normT(placement).replace(/^(after|before|under|in|the|h2|section)\s+/g, ''); if (!p) return -1; let idx = h2List.findIndex(h => normT(h) === p); if (idx < 0) idx = h2List.findIndex(h => normT(h).includes(p) || p.includes(normT(h))); return idx; };
const bodyImgs = images.filter(im => im.purpose !== 'hero'); const heroImg = images.find(im => im.purpose === 'hero');
const slots = bodyImgs.map((im, i) => { let idx = findH2(im.placement); if (idx < 0) idx = Math.min(h2List.length - 1, i === 0 ? 0 : Math.floor(h2List.length / 2)); return { im, idx }; });
let bodyHtml = mdToHtml(md); let mdOut = md;
{ const lines = bodyHtml.split('\n'); let seen = 0; const out = [];
  for (const line of lines) { out.push(line); if (/^<h2[ >]/.test(line)) { for (const sl of slots) if (sl.idx === seen) out.push(figure(sl.im, false)); seen++; } }
  bodyHtml = out.join('\n');
  const mlines = mdOut.split('\n'); let seenMd = 0; const mout = [];
  for (const line of mlines) { mout.push(line); if (/^##\s+/.test(line)) { for (const sl of slots) if (sl.idx === seenMd) mout.push('', mdImg(sl.im)); seenMd++; } }
  mdOut = mout.join('\n'); }
// ---- v4.4 blocks: E-E-A-T byline and author box, table of contents, hub cluster block, case snapshot, local NAP, video ----
const role = d.page_role || 'standard'; const pt = String(d.recommended_page || d.page_type || '').toLowerCase();
const articleLike = d.article_like != null ? !!d.article_like : /blog|guide|article|pillar|hub|case stud/.test(pt);
const AU = d.author ? { ...d.author, job_title: JOBT.real(d.author.job_title) } : null, RV = d.reviewer ? { ...d.reviewer, job_title: JOBT.real(d.reviewer.job_title) } : null,   // F-29: no "User" in a byline
  P = d.site_profile || null, V = d.video && d.video.url ? d.video : null, CS = d.case_study || null;
// W05-A (wave 0.5, 2026-10-30): the visible "Updated" date is the website's market day (Regulatory Plan's as_of, in the market's time
// zone: Asia/Dubai for the UAE), the day the second read and the regulatory status take as today. A run at 22:31 UTC on 29 October dated
// a UAE page 29 October while the read and the deadlines said 30 October. UTC only when no market day is known.
const today = (() => { const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  try { const r0 = ($('Parse Brief').first().json.regulatory || {}).as_of; if (ok(r0)) return String(r0); } catch (e) {}
  try { const r1 = $('Collect Regulatory Facts').first().json.regulatory.as_of; if (ok(r1)) return String(r1); } catch (e) {}
  return new Date().toISOString().slice(0, 10); })();
const dateText = new Date(today + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const a = (href, text, rel) => href ? '<a href="' + esc(href) + '"' + (rel ? ' rel="' + rel + '"' : '') + '>' + esc(text) + '</a>' : esc(text);
const authorName = AU ? AU.name : '[Author Name]', authorUrl = AU ? (AU.url || '') : '[Author Page URL]';
// RV-10 (2026-10-21, pre-launch run exec 42): a page that is not article-like (a service page, a ladder's top page) printed no author at all,
// although the first page had been held for the author profile. With a profile on file it carries a compact expert line: the author's
// name and job title, a visible "Updated" date and the reviewer, with the author's Person schema (Content QA). No author box, and with
// no profile nothing at all (no bracket is added to a service page).
const compactAuthor = !articleLike && !!AU;
const compactHtml = compactAuthor ? '<p class="byline expert-line">Written by ' + a(authorUrl, authorName, 'author') + (AU.job_title ? ', ' + esc(AU.job_title) : '') + ' · <time datetime="' + today + '">Updated ' + esc(dateText) + '</time>' + (RV ? ' · Reviewed by ' + a(RV.url, RV.name) + (RV.job_title ? ', ' + esc(RV.job_title) : '') : '') + '</p>' : '';
const compactMd = compactAuthor ? '*Written by ' + (authorUrl ? '[' + authorName + '](' + authorUrl + ')' : authorName) + (AU.job_title ? ', ' + AU.job_title : '') + ' · Updated ' + dateText + (RV ? ' · Reviewed by ' + (RV.url ? '[' + RV.name + '](' + RV.url + ')' : RV.name) + (RV.job_title ? ', ' + RV.job_title : '') : '') + '*' : '';
const bylineHtml = !articleLike ? compactHtml : '<p class="byline">By ' + a(authorUrl, authorName, 'author') + (AU ? (AU.job_title ? ', ' + esc(AU.job_title) : '') : ', [Job title]') + ' · <time datetime="' + today + '">Updated ' + esc(dateText) + '</time>' + (RV ? ' · Reviewed by ' + a(RV.url, RV.name) + (RV.job_title ? ', ' + esc(RV.job_title) : '') : '') + '</p>';
const bylineMd = !articleLike ? compactMd : '*By ' + (AU && authorUrl ? '[' + authorName + '](' + authorUrl + ')' : authorName) + (AU ? (AU.job_title ? ', ' + AU.job_title : '') : ', [Job title]') + ' · Updated ' + dateText + (RV ? ' · Reviewed by ' + (RV.url ? '[' + RV.name + '](' + RV.url + ')' : RV.name) + (RV.job_title ? ', ' + RV.job_title : '') : '') + '*';
const authorImg = AU && AU.image_url ? AU.image_url : (AU ? '' : 'images/author-[name].webp');
const authorBoxHtml = articleLike ? '<aside class="author-box">' + (authorImg ? '<img src="' + esc(authorImg) + '" alt="' + esc(authorName) + '" width="96" height="96" loading="lazy">' : '') + '<div><p class="author-name">' + a(authorUrl, authorName, 'author') + (AU ? (AU.job_title ? ', ' + esc(AU.job_title) : '') : ', [Job title]') + '</p>' +
  '<p>' + esc(AU ? (AU.bio || '[Two-sentence bio: what the author does and for whom]') : '[Two-sentence bio: what the author does and for whom]') + '</p>' + (AU ? (AU.credentials ? '<p class="credentials">' + esc(AU.credentials) + '</p>' : '') : '<p class="credentials">[Credentials and years of experience]</p>') +
  ((AU && (AU.same_as || []).length) ? '<p class="author-links">' + AU.same_as.slice(0, 4).map(u => '<a href="' + esc(u) + '" rel="me noopener">' + esc(/linkedin/i.test(u) ? 'LinkedIn' : /x\.com|twitter/i.test(u) ? 'X' : /github/i.test(u) ? 'GitHub' : String(u).replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) + '</a>').join(' · ') + '</p>' : (AU ? '' : '<p class="author-links">[LinkedIn profile]</p>')) + '</div></aside>' : '';
const authorBoxMd = articleLike ? '---\n\n**About the author: ' + (AU && authorUrl ? '[' + authorName + '](' + authorUrl + ')' : authorName) + '**' + (AU ? (AU.job_title ? ', ' + AU.job_title : '') : ', [Job title]') + '\n\n' + (AU ? (AU.bio || '[Two-sentence bio]') : '[Two-sentence bio: what the author does and for whom]') + (AU ? (AU.credentials ? '\n\n' + AU.credentials : '') : '\n\n[Credentials and years of experience]') + ((AU && (AU.same_as || []).length) ? '\n\n' + AU.same_as.slice(0, 4).map(u => '[' + (/linkedin/i.test(u) ? 'LinkedIn' : String(u).replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) + '](' + u + ')').join(' · ') : '') : '';
// table of contents: hub pages always, long articles (5+ sections, 1,500+ words) too; FAQ and the closing CTA are left out
const faqAt = h2List.findIndex(h => /frequently asked|^faqs?$/i.test(h));
const tocH2 = faqAt >= 0 ? h2List.slice(0, faqAt) : h2List;   // the CTA always follows the FAQ
const wantToc = role === 'hub' || (articleLike && h2List.length >= 5 && words >= 1500);
const tocHtml = wantToc && tocH2.length >= 3 ? '<nav class="toc" aria-label="Table of contents"><p class="toc-title">' + (role === 'hub' ? 'In this guide' : 'Contents') + '</p><ol>' + tocH2.map(h => '<li><a href="#' + anchorOf(h) + '">' + inline(h) + '</a></li>').join('') + '</ol></nav>' : '';
const tocMd = tocHtml ? '**' + (role === 'hub' ? 'In this guide' : 'Contents') + '**\n\n' + tocH2.map((h, i) => (i + 1) + '. [' + h.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') + '](#' + anchorOf(h) + ')').join('\n') : '';
// hub: "Guides in this series" (the cluster pages the hub links down to). 2026-10-11 (FIX_PLAN D9): only pages that are live are listed and
// linked — the live run linked twice each to three pages that did not exist — and the anchor is the page's title or its title-cased keyword
// with the acronyms kept ("Facts erp" became "Facts ERP"). The planned pages travel in meta.json as links_to_add_when_published.
const HPall = role === 'hub' ? (d.hub_pages || []).filter(p => p && p.url) : [];
const HP = HPall.filter(p => !p.planned);
// P2-3: a page that is not published yet has no URL of its own yet either — the one we promise the owner is on the canonical host
const HPplanned = HPall.filter(p => p.planned).map(p => ({ ...p, url: ownUrl(p.url) }));
const clusterHtml = HP.length ? '<nav class="cluster" aria-label="Guides in this series"><h2 id="guides-in-this-series">Guides in this series</h2><ul>' + HP.map(p => '<li><a href="' + esc(SRC.clean(p.url)) + '">' + esc(anchorText(p)) + '</a></li>').join('') + '</ul></nav>' : '';
const clusterMd = HP.length ? '## Guides in this series\n\n' + HP.map(p => '- [' + anchorText(p) + '](' + SRC.clean(p.url) + ')').join('\n') : '';
// case study: snapshot box from the intake (only the facts given)
const csRows = CS ? [['Client', CS.client_public === false ? ('A ' + (CS.industry ? CS.industry + ' business' : 'client') + (CS.location ? ' in ' + CS.location : '')) : CS.client_name], ['Industry', CS.industry], ['Location', CS.location], ['Service', CS.service], ['Timeline', CS.timeline], ['Results', CS.results]].filter(r => String(r[1] || '').trim()) : [];
const snapshotHtml = csRows.length ? '<aside class="case-snapshot"><p class="snapshot-title">At a glance</p><dl>' + csRows.map(r => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(String(r[1]).slice(0, 300)) + '</dd>').join('') + '</dl></aside>' : '';
const snapshotMd = csRows.length ? '| At a glance | |\n|---|---|\n' + csRows.map(r => '| ' + r[0] + ' | ' + String(r[1]).replace(/\|/g, '/').replace(/\n+/g, ' ').slice(0, 300) + ' |').join('\n') : '';
// local: verified name / address / phone / hours (placeholders when the profile has none)
const PA = (P && P.address) || {};
const area = String(d.local_area || '').trim();
const addr = [PA.street, PA.city, PA.region, PA.postal_code].filter(Boolean).join(', ');
const telHref = P && P.phone ? 'tel:' + String(P.phone).replace(/[^\d+]/g, '') : '';
const napHtml = role === 'local' ? '<section class="nap" aria-label="Contact details"><p class="nap-title">' + esc((P && P.business_name) || '[Your Business Name]') + (area ? ', serving ' + esc(area) : '') + '</p><address>' + esc(addr || '[Street address, City]') + '<br>' + (telHref ? '<a href="' + esc(telHref) + '">' + esc(P.phone) + '</a>' : '[Phone]') + (P && P.public_email ? '<br><a href="mailto:' + esc(P.public_email) + '">' + esc(P.public_email) + '</a>' : '') + '</address>' + (P && P.opening_hours ? '<p class="hours">Opening hours: ' + esc(P.opening_hours) + '</p>' : '<p class="hours">Opening hours: [Opening hours]</p>') + (P && P.map_url ? '<p><a href="' + esc(P.map_url) + '">Open in Google Maps</a></p>' : '<p>[Google Maps link or embedded map]</p>') + '</section>' : '';
const napMd = role === 'local' ? '**' + ((P && P.business_name) || '[Your Business Name]') + (area ? ', serving ' + area : '') + '**  \n' + (addr || '[Street address, City]') + '  \n' + ((P && P.phone) || '[Phone]') + ((P && P.public_email) ? '  \n' + P.public_email : '') + '  \nOpening hours: ' + ((P && P.opening_hours) || '[Opening hours]') + ((P && P.map_url) ? '  \n[Open in Google Maps](' + P.map_url + ')' : '') : '';
// video: lazy embed (privacy-friendly YouTube host) + transcript in <details>
const vidTitle = V ? (V.title || h1 || title) : '';
const iframeSrc = V ? (V.provider === 'youtube' && V.id ? 'https://www.youtube-nocookie.com/embed/' + V.id : (V.embed_url || '')) : '';
const transcriptHtml = V ? '<details class="transcript"><summary>Video transcript</summary>' + (V.transcript ? V.transcript.split(/\n{2,}|\n/).filter(x => x.trim()).map(p => '<p>' + esc(p.trim()) + '</p>').join('') : '<p>[Paste the video transcript here: in YouTube Studio open Subtitles, pick the language and download the .txt, or use your own script.]</p>') + '</details>' : '';
const videoHtml = V ? '<figure class="video">' + (iframeSrc ? '<iframe src="' + esc(iframeSrc) + '" title="' + esc(vidTitle) + '" width="1280" height="720" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>' : '<video controls preload="metadata" width="1280" height="720"' + (V.thumbnail_url ? ' poster="' + esc(V.thumbnail_url) + '"' : '') + '><source src="' + esc(V.url) + '"></video>') + '<figcaption>' + esc(vidTitle) + (V.minutes ? ' (' + V.minutes + ' min)' : '') + '</figcaption></figure>\n' + transcriptHtml : '';
const videoMd = V ? '[Watch: ' + vidTitle + (V.minutes ? ' (' + V.minutes + ' min)' : '') + '](' + V.url + ')\n\n<details>\n<summary>Video transcript</summary>\n\n' + (V.transcript || '[Paste the video transcript here.]') + '\n\n</details>' : '';
// placement: video after the quick answer (or under the H2 the brief named), TOC before the first H2, snapshot after the hero,
// NAP after the H2 about reaching the business (else before the FAQ), cluster block before the FAQ, author box at the end
const vidPlace = String((V && V.placement) || ((d.content_brief_video_placement || '') !== 'top' ? d.content_brief_video_placement || '' : '') || '').trim();
const vidIdx = V && vidPlace ? findH2(vidPlace) : -1;
const napIdx = role === 'local' ? h2List.findIndex(h => /reach|visit|contact|find us|office|locat|address|where/i.test(h)) : -1;
const faqIdx = h2List.findIndex(h => /frequently asked|^faqs?$/i.test(h));
function weave(lines, isH2, isQuick) {
  const out = []; let seen = 0, quickDone = false, firstH2Done = false;
  const pendingNext = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isH2(line)) {
      if (!firstH2Done) { firstH2Done = true; if (V && vidIdx < 0 && !quickDone) out.push(...videoParts()); if (toc()) out.push(toc()); }
      if (seen === faqIdx || (faqIdx < 0 && seen === h2List.length - 1)) { if (role === 'local' && napIdx < 0 && nap()) out.push(nap()); if (cluster()) out.push(cluster()); }
      if (pendingNext.length) { out.push(...pendingNext.splice(0)); }
      out.push(line);
      if (seen === vidIdx && V) pendingNext.push('@@VIDEO@@');
      if (seen === napIdx && nap()) pendingNext.push('@@NAP@@');
      seen++; continue;
    }
    out.push(line);
    if (pendingNext.length && line.trim() && !isH2(line) && !/^<figure|^!\[/.test(line.trim())) {   // after the first paragraph under that H2
      for (const p of pendingNext.splice(0)) out.push(...(p === '@@VIDEO@@' ? videoParts() : [nap()]));
    }
    if (!quickDone && isQuick(line)) { quickDone = true; if (V && vidIdx < 0) out.push(...videoParts()); }
  }
  if (pendingNext.length) for (const p of pendingNext.splice(0)) out.push(...(p === '@@VIDEO@@' ? videoParts() : [nap()]));
  return out;
}
let fmt = 'html';
const videoParts = () => fmt === 'html' ? [videoHtml] : ['', videoMd, ''];
const toc = () => fmt === 'html' ? tocHtml : (tocMd ? '\n' + tocMd + '\n' : '');
const nap = () => fmt === 'html' ? napHtml : (napMd ? '\n' + napMd + '\n' : '');
const cluster = () => fmt === 'html' ? clusterHtml : (clusterMd ? '\n' + clusterMd + '\n' : '');
fmt = 'html'; bodyHtml = weave(bodyHtml.split('\n'), (l) => /^<h2[ >]/.test(l), (l) => /^<p><strong>Quick answer:?<\/strong>/i.test(l)).filter(x => x !== '').join('\n');
fmt = 'md'; mdOut = weave(mdOut.split('\n'), (l) => /^##\s+/.test(l), (l) => /^\*\*Quick answer:?\*\*/i.test(l.trim())).join('\n').replace(/\n{3,}/g, '\n\n');
const html = '<article>\n<h1>' + inline(h1 || title) + '</h1>\n' + (bylineHtml ? bylineHtml + '\n' : '') + (heroImg ? figure(heroImg, true) + '\n' : '') + (snapshotHtml ? snapshotHtml + '\n' : '') + bodyHtml + (authorBoxHtml ? '\n' + authorBoxHtml : '') + (schema.length ? '\n' + schema.map(b => '<script type="application/ld+json">' + JSON.stringify(b.json || b) + '</script>').join('\n') : '') + '\n</article>';
// ---- B-L1 (2026-10-15, INVARIANTS rule 1, lineage_lint.py "lineage" + "withheld"): the package printed the quality figures —
// the content score, the QA counts, topic coverage and originality — as bare numbers, with no source line, and printed them
// whether or not the check that produced them had anything to work with. A coverage of "0%" measured against an empty term list
// and an originality of "no overlap found" measured against no page at all read exactly like good news. Each figure now says
// where it came from, over what sample, and how it was arrived at (LN, v5/code/_lineage.js); and a figure whose check did not
// run is WITHHELD — null, with the reason — instead of being shown. This travels in meta.json and in the callback; it is
// deliberately NOT written into the article, which is the customer's published page and carries no figures of ours.
const CVR = d.content_coverage || null, ORG = d.content_originality || null;
const qa_checked = d.qa_publishable != null || d.qa_passed != null || d.content_score != null;
const coverage_measured = !!(CVR && Number(CVR.terms_total) > 0);
const originality_measured = !!(ORG && Number(ORG.pages_compared) > 0);
const content_score = qa_checked && d.content_score != null ? d.content_score : null;
const content_score_withheld = content_score == null
  ? (qa_checked ? 'the quality check ran but produced no score for this page' : 'the quality check did not run for this page, so there is no score to show')
  : '';
const lineage = [
  content_score == null
    ? LN.unknown('Content score (0-100)', content_score_withheld)
    : LN.of('Content score (0-100)', 'model', { basis: 'modelled', period: LN.asOf(today), sample: LN.sample(words, 'words of the finished draft'),
        note: 'our own score, not a Google figure: structure 25, topic coverage 25, readability 15, specificity 10, clean language 10, length 15'
          + (d.qa_round ? ' (quality round ' + d.qa_round + ' of ' + d.qa_max_rounds + ')' : '') }),
  coverage_measured
    ? LN.of('Topic coverage against the top-ranking pages', 'web', { basis: 'measured', period: LN.asOf(today),
        sample: LN.sample(CVR.terms_total, 'shared terms' + (CVR.pages_compared ? ', from ' + CVR.pages_compared + ' competitor pages read' : '')), note: String(CVR.basis || '') })
    : LN.unknown('Topic coverage against the top-ranking pages', String((CVR && CVR.basis) || 'no competitor page could be read in this run, so coverage was not measured')),
  originality_measured
    ? LN.of('Originality (overlap with the pages this run read)', 'web', { basis: 'measured', period: LN.asOf(today),
        sample: LN.sample(ORG.pages_compared, 'pages compared, ' + (ORG.draft_windows || 0) + ' word windows'), note: String(ORG.basis || '') })
    : LN.unknown('Originality (overlap with the pages this run read)', String((ORG && ORG.basis) || 'no page text was available in this run, so nothing could be compared')),
  LN.of('Word count, headings, links and images', 'draft', { basis: 'measured', period: LN.asOf(today), sample: LN.sample(words, 'words'),
    note: 'counted in the finished draft itself' }),
  d.qa_summary
    ? LN.of('The quality check summary and what it asks you to review', 'draft', { basis: 'measured', period: LN.asOf(today),
        sample: d.qa_round ? 'round ' + d.qa_round + ' of ' + d.qa_max_rounds : LN.sample(null), note: 'the LAST round\'s counts, not the first' })
    : LN.unknown('The quality check summary and what it asks you to review', 'the quality check did not run for this page'),
];
// R15 (2026-10-13, re-rating §3.11): a ladder page is published at the URL its ladder row planned — the row's link map, the siblings'
// up-links and the Rank Tracker all use it, so a different suggested URL leaves every stored link pointing nowhere.
// RV-17 (2026-10-21): the URL in its site's own form (Content QA's page_url follows the sitemap: techand.ai drops the trailing slash)
const plannedPageUrl = (d.ladder_id && String(d.ladder_target_url || '').trim()) ? ownUrl(String(d.qa_page_url || d.ladder_target_url).trim()) : '';
// R15: the links to add once a planned page is live — the ladder's planned pages as well as a hub's cluster pages (Content QA built the list)
const plannedLinks = (Array.isArray(d.content_links_to_add) && d.content_links_to_add.length)
  ? d.content_links_to_add.filter(p => p && p.url).map(p => ({ keyword: p.keyword || '', planned_url: SRC.clean(ownUrl(p.url)), anchor: p.anchor || anchorText(p), role: p.role || '', note: 'Not published yet: add this link from this page once the page is live.' }))
  : HPplanned.map(p => ({ keyword: p.keyword || '', planned_url: SRC.clean(p.url), anchor: anchorText(p), role: p.role || p.ladder || '', note: 'Not published yet: add this link from this page once the page is live.' }));
const meta = { title, h1: h1 || title, slug, suggested_url: plannedPageUrl || (d.qa_page_url ? ownUrl(d.qa_page_url) : '') || (dom ? siteUrlOf(dom, '/' + slug + '/') : '/' + slug + '/'), meta_description: description, meta_description_length: description.length, title_length: title.length,
  primary_keyword: d.keyword || metaLines['primary keyword'] || '', secondary_keywords: String(metaLines['secondary keywords'] || '').split(/,\s*/).map(x => x.trim()).filter(Boolean).length ? String(metaLines['secondary keywords']).split(/,\s*/).map(x => x.trim()).filter(Boolean) : ((Array.isArray(d.secondary_keywords) && d.secondary_keywords.length) ? d.secondary_keywords : []),
  page_type: d.recommended_page || '', language: d.language_name || 'English', country: d.country || '', domain: dom, word_count: words, content_score, content_score_withheld, quality_checked: qa_checked, qa_summary: d.qa_summary || '',
  // R11 (2026-10-13): the package says whether this page may be published as it is, with the last quality round's counts and reasons
  publishable: d.qa_publishable == null ? null : !!d.qa_publishable, quality: d.qa_quality || null,
  delivery_status: d.qa_delivery_status || null, client_questions: d.qa_client_questions || [], grade: d.qa_grade || null,   // H1 (2026-10-27)
  lineage, quality_notes: lineage.map(l => l.figure + ': ' + LN.note(l)),
  headings, internal_links: links.filter(l => isInternal(l.url)), external_links: links.filter(l => !isInternal(l.url)), schema_blocks: schema.map(b => ({ type: b.type || ((b.json || {})['@type']) || '', json: b.json || b })),
  images, featured_image: heroImg || images[0] || null, open_graph: { 'og:title': title, 'og:description': description, 'og:image': (heroImg || images[0] || {}).path || '', 'og:image:width': (heroImg || images[0] || {}).width || 1200, 'og:image:height': (heroImg || images[0] || {}).height || 675, 'twitter:card': 'summary_large_image' },
  ladder: d.ladder_id ? { ladder_id: d.ladder_id, rung: d.ladder_rung == null ? null : d.ladder_rung, head_keyword: d.ladder_head || '' } : null, request_id: d.request_id || null, generated_at: new Date().toISOString(),
  page_role: role, article_like: articleLike, questions_answered,
  // FIX_PLAN G5 / G33 (2026-10-13): what the quality check measured, with its basis, so the customer sees it next to the page it judges
  // B-L1: a measurement nothing was measured on is not a number — the percentage is withheld and the reason kept beside it
  originality: ORG ? { ...ORG, measured: originality_measured, highest_pct: originality_measured ? ORG.highest_pct : null, not_measured: originality_measured ? '' : String(ORG.basis || 'nothing could be compared') } : null,
  coverage: CVR ? { ...CVR, measured: coverage_measured, pct: coverage_measured ? CVR.pct : null, not_measured: coverage_measured ? '' : String(CVR.basis || 'no competitor page could be read') } : null,
  author: (articleLike || compactAuthor) ? (AU ? { compact: compactAuthor, name: AU.name, job_title: AU.job_title || '', bio: AU.bio || '', credentials: AU.credentials || '', url: AU.url || '', image_url: AU.image_url || '', same_as: AU.same_as || [], knows_about: AU.knows_about || [], placeholder: false } : { name: '[Author Name]', placeholder: true }) : null,
  reviewer: RV || null, updated: today, table_of_contents: tocHtml ? tocH2.map(h => ({ text: h.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'), anchor: '#' + anchorOf(h) })) : [],
  hub: role === 'hub' ? { cluster_pages: HP, planned_pages: HPplanned, planned: HPplanned.length } : null,
  links_to_add_when_published: plannedLinks,
  case_study: CS ? { case_id: d.case_id || '', client_public: CS.client_public !== false, snapshot: Object.fromEntries(csRows) } : null,
  local: role === 'local' ? { area, business_name: (P && P.business_name) || '', address: addr, phone: (P && P.phone) || '', opening_hours: (P && P.opening_hours) || '', map_url: (P && P.map_url) || '', complete: !!(P && P.phone && PA.street) } : null,
  video: V ? { url: V.url, provider: V.provider || '', embed_url: V.embed_url || '', title: vidTitle, upload_date: V.upload_date || '', duration: V.duration_iso || '', thumbnail_url: V.thumbnail_url || '', chapters: V.chapters || [], transcript_included: !!V.transcript, missing: V.missing || [] } : null,
  eeat_notes: Array.isArray(d.eeat_notes) ? d.eeat_notes : [],
  style_notes: Array.isArray(d.style_notes) ? d.style_notes : [],   // G31: the style advice travels with the package (meta.json)
  publish_checklist: ['Use "title" as the page <title> and "h1" as the main heading', 'Paste "meta_description" into the page or SEO settings', 'Keep the slug (URL) unless your CMS needs another', 'Keep the internal links in the article and add 2-3 links to this page from existing pages', 'Add the JSON-LD blocks to the page head or body', 'Create the three images in "images" (or pick stock photos matching "subject"), save them as WebP under the given file names and sizes, keep the alt text and captions', 'Use the hero as the featured and Open Graph image and set the og:image / twitter:card tags from "open_graph" (its width and height are the hero\'s own)', 'Then report the published URL ("I published a page" in the form, or API mode "published") so indexing and positions are tracked'] };
// v4.4 checklist items for the page's role (inserted before the final "report the URL" step)
const extra = [];
if (d.qa_not_ready) extra.push('This page did not pass the quality check, so it is not ready to publish: ' + ((d.qa_reasons || []).slice(0, 3).join('; ') || 'see the report') + '. ' + (d.qa_next_step || 'Finish those points in the draft before you publish it.'));
// L2 (2026-10-21): "the other pages of the ladder already link to it" was said with no other page written; it is said only of pages that are live
const liveLadderLinks = (d.ladder_links || []).filter(l => l && l.url && l.planned === false && String(ownUrl(l.url)).replace(/\/+$/, '') !== String(plannedPageUrl).replace(/\/+$/, '')).length + HP.length;
if (!plannedPageUrl && d.qa_page_url && d.qa_page_url_why) extra.push('Publish it at ' + ownUrl(d.qa_page_url) + ': ' + d.qa_page_url_why);   // F4 (section 197)
if (plannedPageUrl) extra.push('Publish it at ' + plannedPageUrl + ': that is the URL this keyword ladder planned' + (liveLadderLinks ? ', and ' + liveLadderLinks + ' published page(s) of the ladder already link to it' : '. The other pages of the ladder are not published yet; each one links to this URL when it is written'));
if (compactAuthor) extra.push('Keep the expert line (author, updated date' + (RV ? ', reviewer' : '') + ') under the H1 and the Person schema; update the date whenever you change the page');
if (articleLike) extra.push(AU ? 'Keep the byline (author, updated date' + (RV ? ', reviewer' : '') + ') under the H1 and the author box at the end; link the author name to the author page' : 'Fill in the [Author] byline and author box (name, job title, bio, credentials, LinkedIn), or set up the business profile once ("Set up my business profile") so every page carries them');
if (/\[Author insight:/i.test(md)) extra.push('Complete each [Author insight: ...] line with a real first-hand example: this is the experience Google looks for');
if (HP.length) extra.push('Keep the table of contents and the "Guides in this series" block (it lists only the pages that are live today)');
if (plannedLinks.length) extra.push('"links_to_add_when_published" lists ' + plannedLinks.length + ' page(s) this page does NOT link to yet because they are not published: add the link with the anchor given once each one is live (the weekly ladder e-mail reminds you)');
if (CS) extra.push('Get the client\'s approval of the text' + (CS.client_public === false ? ' (the client is anonymised)' : ' and the quote') + ' before publishing; link this case study from the matching service page');
if (role === 'local') extra.push('Name, address and phone must match the Google Business Profile exactly; ' + ((P && P.phone && PA.street) ? 'add the map embed' : 'fill in the [bracketed] NAP details (or complete the business profile)') + '; keep the LocalBusiness schema');
if (V) extra.push('Keep the video embed and the transcript under it; ' + ((V.missing || []).filter(m => m !== 'transcript').length ? 'fill in the VideoObject ' + V.missing.filter(m => m !== 'transcript').join(', ') : 'the VideoObject details were read from the video page') + (V.transcript ? '' : '; paste the transcript (in YouTube Studio, under Subtitles)'));
meta.publish_checklist.splice(meta.publish_checklist.length - 1, 0, ...extra);
// CR26 U1: a new version of a page says so first, keeps the page's address, and never "publish it at" / "keep the slug" as for a new page
if (UPD) {
  const updPath = String(UPD.path || '/');
  const keepsQ = String(UPD.owner_search || '').trim();
  meta.slug = String(UPD.slug || '');
  meta.suggested_url = ownUrl(String(UPD.url).trim());
  meta.update = { url: String(UPD.url).trim(), path: updPath, previous_title: String(UPD.previous_title || ''), previous_h1: String(UPD.previous_h1 || ''), owner_search: keepsQ };
  meta.publish_checklist = meta.publish_checklist.filter(x => !/^Publish it at /.test(String(x)) && x !== 'Keep the slug (URL) unless your CMS needs another')
    .map(x => x === 'Use "title" as the page <title> and "h1" as the main heading'
      ? 'In your CMS, open the page at ' + updPath + ' and replace its title tag with "title" and its main heading with "h1"' + (keepsQ ? ' (both keep "' + keepsQ + '", the search this page ranks for)' : '') + (UPD.previous_title ? '. Its title today: "' + String(UPD.previous_title) + '"' : '')
      : x === 'Then report the published URL ("I published a page" in the form, or API mode "published") so indexing and positions are tracked'
        ? 'Then report ' + String(UPD.url).trim() + ' ("I published a page" in the form, or API mode "published") so the new version is checked and its positions are tracked'
        : x);
  meta.publish_checklist.unshift(updateLine, 'Keep the address ' + updPath + ': replace the text of that page with this version. A new page would get another address (such as ' + updPath.replace(/\/+$/, '') + '-2) and compete with this one for the same search.');
}
// C12 (2026-10-22): the live pages of the site that should link to this one (Inbound Links: each answered 200 today and does not link
// here yet), with the section, the anchor and a sentence; the generic "add 2-3 links from existing pages" becomes that list.
const INL = d.inbound_links && typeof d.inbound_links === 'object' ? d.inbound_links : null;
if (INL) {
  const from = String(INL.target_url || ''), to = meta.suggested_url || from;
  const picks = (INL.picks || []).map(p => ({ ...p, sentence_md: from && to ? String(p.sentence_md || '').split('](' + from + ')').join('](' + to + ')') : p.sentence_md }));
  meta.inbound_links = { target_url: to, picks, left_out: INL.left_out || [], checked: INL.checked || 0, enough: !!INL.enough, basis: INL.basis || '', checked_on: INL.checked_on || '' };
  if (picks.length) {
    const gi = meta.publish_checklist.indexOf('Keep the internal links in the article and add 2-3 links to this page from existing pages');
    if (gi >= 0) meta.publish_checklist[gi] = 'Keep the internal links in the article';
    meta.publish_checklist.splice(meta.publish_checklist.length - 1, 0, UPD ? String(INL.checklist_line || '').split(' to the new page').join(' to ' + String(UPD.path || 'this page')) : String(INL.checklist_line || ''));   // CR26 U1: an update is not a new page
  }
}
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const doc = '<!DOCTYPE html>\n<html lang="' + esc(d.language_code || 'en') + '">\n<head>\n<meta charset="utf-8">\n<title>' + esc(title) + '</title>\n' + (description ? '<meta name="description" content="' + esc(description) + '">\n' : '') + (AU ? '<meta name="author" content="' + esc(AU.name) + '">\n' : '') + '</head>\n<body>\n' + html + '\n</body>\n</html>\n';
// 2026-10-09: the clean article Markdown also travels as text (article_markdown): the API callback's `markdown` used to be the raw
// draft with its "Title: / Meta Description:" lines and [Image: …] markers, saved by the web app as <slug>.md
const articleMd = '# ' + (h1 || title) + '\n\n' + (bylineMd ? bylineMd + '\n\n' : '') + (heroImg ? mdImg(heroImg) + '\n\n' : '') + (snapshotMd ? snapshotMd + '\n\n' : '') + mdOut + (authorBoxMd ? '\n\n' + authorBoxMd : '') + '\n';
return [{ json: { ...d, article_html: html, article_meta: meta, article_slug: slug, article_title: title, article_markdown: articleMd },
  binary: { ...(item.binary || {}),
    // CR26 U1: the downloaded files of a new version say so on their first line (an HTML comment: it never shows on the page)
    article_html: { data: b64(UPD ? doc.replace('<body>\n', '<body>\n<!-- ' + updateLine + ' -->\n') : doc), mimeType: 'text/html', fileName: slug + '.html', fileExtension: 'html' },
    article_md: { data: b64(UPD ? '<!-- ' + updateLine + ' -->\n\n' + articleMd : articleMd), mimeType: 'text/markdown', fileName: slug + '.md', fileExtension: 'md' },
    meta_json: { data: b64(JSON.stringify(meta, null, 2)), mimeType: 'application/json', fileName: slug + '.meta.json', fileExtension: 'json' } } }];
