// Snippet Writer (clicks to win, 2026-12-27, app/docs/CLICK_RATE.md section 3.E / E1): one page's title, description and headline, asked for by
// the web app (POST /webhook/seo-snippet). Checked, cleaned and capped here; a bad request answers 400 and reserves nothing. Every text
// below is DATA somebody else wrote (the page, other sites' titles, people's searches): control, zero-width and direction characters go
// (hidden text), and the prompt's own markers (<<< >>>) can never be written from inside a field.
const raw = $input.first().json || {};
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const b = isObj(raw.body) ? raw.body : {};
const LIM = { text: 12000, headings: 20, searches: 12, site_titles: 60, brand_names: 10, results: 10, facts: 4000 };
const base = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
  .replace(/<{2,}|>{2,}/g, ' ');
const line = (v, n) => base(v).replace(/\s+/g, ' ').trim().slice(0, n);
const block = (v, n) => { const t = base(v).replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); return t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, ''); };
const num = (v) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : 0; };
const hostOf = (u) => String(u || '').toLowerCase().trim().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[\/?#].*$/, '').replace(/^[^@]*@/, '').replace(/:\d+$/, '').replace(/^www\./, '');
const flag = (v) => (v === true || v === false ? v : null);   // null = nobody looked, never "no"

const errors = [];
if (!isObj(raw.body)) errors.push('the request body must be a JSON object');
const p = isObj(b.page) ? b.page : {};
const request_id = line(b.request_id, 120), domain = hostOf(line(b.domain, 253)), url = line(p.url, 1000), text = block(p.text, LIM.text);
if (!request_id) errors.push('request_id is required');
if (!domain) errors.push('domain is required');
if (!isObj(b.page)) errors.push('page is required');
else {
  if (!/^https?:\/\/[^\s\/]+/i.test(url)) errors.push('page.url must be a full web address');
  else if (domain && hostOf(url) !== domain && !hostOf(url).endsWith('.' + domain)) errors.push('page.url is not on ' + domain);
  if (!text) errors.push('page.text is required: the main text of the page');
}
const list = (v, name) => { if (v == null) return []; if (!Array.isArray(v)) { errors.push(name + ' must be a list'); return []; } return v; };
const headings = list(p.headings, 'page.headings').map(h => line(h, 200)).filter(Boolean).slice(0, LIM.headings);
const searches = list(b.searches, 'searches').filter(isObj).map(s => ({ query: line(s.query, 150), clicks: num(s.clicks), impressions: num(s.impressions), position: num(s.position) })).filter(s => s.query).slice(0, LIM.searches);
const site_titles = list(b.site_titles, 'site_titles').filter(isObj).map(s => ({ url: line(s.url, 1000), title: line(s.title, 300) })).filter(s => s.url && s.title).slice(0, LIM.site_titles);
const brand_names = [...new Set(list(b.brand_names, 'brand_names').map(x => line(x, 80)).filter(Boolean))].slice(0, LIM.brand_names);
let results_page = null;
if (b.results_page != null) {
  if (!isObj(b.results_page)) errors.push('results_page must be an object or null');
  else { const rp = b.results_page;
    results_page = { read_at: line(rp.read_at, 40), ai_overview: flag(rp.ai_overview), ads: flag(rp.ads),
      results: list(rp.results, 'results_page.results').filter(isObj).map(r => ({ position: num(r.position), host: hostOf(line(r.host, 253)), title: line(r.title, 200), description: line(r.description, 300) })).filter(r => r.title || r.host).slice(0, LIM.results) }; }
}
let max_options = 3;
if (b.max_options != null) { const m = Number(b.max_options); if (!Number.isInteger(m) || m < 1 || m > 3) errors.push('max_options must be 1, 2 or 3'); else max_options = m; }
return [{ json: { ok: !errors.length, error: errors.join('; '), request_id, domain, site_id: line(b.site_id, 120),
  page: { url, title: line(p.title, 300), description: line(p.description, 600), h1: line(p.h1, 300), headings, text, language: line(p.language, 40).replace(/[^\p{L}\p{N} -]/gu, ''), text_cut: base(p.text).trim().length > LIM.text },
  searches, site_titles, brand_names, business_facts: block(b.business_facts, LIM.facts), results_page, cause: line(b.cause, 300), max_options } }];
