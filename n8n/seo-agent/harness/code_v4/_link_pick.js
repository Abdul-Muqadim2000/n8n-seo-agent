// harness shim (written by build_v4.py section 213): the LP kit, { fn, args } -> { r }
// ---- LR28-L (2026-11-28, build section 213): the internal links a page suggests are its own (LP) ----
// devaicon.com's two rung-2 pages of one ladder ("ai development companies", "ai app development companies") went out with 5 of 6 link
// targets the same; two unrelated service pages had the very same six; /security sat on 18 of 20 pages; 7 pages linked an address that
// 301s; one page linked itself (an improve run), one its "-2" copy. The list the brief chose from was ranked by URL words only. One rule:
// LP.pick ranks the site's pages for THIS page (words of the address and the page title, weighted so a word every page carries counts
// little), leaves out the page itself, its copies, pages that redirect or are gone and pages with no topic (legal, security, careers),
// hands a page that is closer to a sibling page's search to that sibling (at most CFG.shared_cap kept), keeps one contact page as the
// call to action, and orders the rest by a per-page key so two pages with nothing closer never get the same list. LP.filter applies the
// same rule to the brief's own picks (no excluded target, no target or anchor twice, the shared cap). Pure, deterministic.
const LP = (() => {
  const CFG = { max: 40, shared_cap: 2 };
  const S = (v) => String(v == null ? '' : v).trim();
  const pathOf = (u) => { let p = S(u); if (/^https?:\/\//i.test(p)) p = p.replace(/^https?:\/\/[^\/?#]+/i, ''); p = p.split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase(); return p || '/'; };
  const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'your', 'our', 'is', 'are', 'how', 'what', 'why', 'vs', 'best', 'top', 'page', 'html', 'php', 'index', 'home', 'www', 'com']);
  const stem = (t) => t.length > 4 && /ies$/.test(t) ? t.slice(0, -3) + 'y' : t.length > 3 && /[^s]s$/.test(t) ? t.slice(0, -1) : t;
  const toks = (s) => [...new Set(S(s).toLowerCase().replace(/\.(html?|php|aspx?)$/g, '').split(/[^a-z0-9]+/).filter(t => t.length > 1 && !STOP.has(t)).map(stem))];
  const slugify = (t) => S(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const lastSeg = (p) => p.split('/').filter(Boolean).pop() || '';
  const baseSeg = (p) => lastSeg(p).replace(/-\d+$/, '');
  // pages with no topic of their own: never a contextual link (the contact page is the call to action, kept once)
  const UTILITY = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:privacy(?:-policy)?|terms(?:-[a-z-]+)?|cookies?(?:-policy)?|legal|security|careers?|jobs|login|log-in|signin|sign-in|signup|register|cart|checkout|account|search|feed|sitemap|imprint|disclaimer|accessibility|thank-you)(?:\/|$)|\/(?:tag|tags|author|category)\/|\/wp-/i;
  const CTA = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:contact(?:-us)?|get-in-touch|book(?:-a-call|-a-demo)?|request-a-quote|quote)$/i;
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  const statusWhy = (n) => { n = Number(n) || 0; return n === 404 || n === 410 ? 'gone' : n >= 300 && n < 400 ? 'redirects' : ''; };
  /**
   * pick({ keyword, own: [url], siblings: [keyword], pages: [{ url, title?, h1?, http_status? }], home, max?, shared_cap? })
   *  -> { candidates: [{ url, path, page_title?, relevance, shared_with? , role? }], excluded: [{ url, path, why }] }
   * own = this page's addresses (the page it improves, the ladder's planned address, where it was published); the keyword's own slug and
   * any "-N" copy of an own address count as own too. why: self | copy | redirects | gone | no_topic | closer_to_sibling.
   */
  const pick = (o) => {
    const x = o || {}; const kw = S(x.keyword); const max = Number(x.max) || CFG.max; const cap = x.shared_cap == null ? CFG.shared_cap : Number(x.shared_cap);
    const ownP = new Set((x.own || []).map(pathOf).filter(p => p && p !== '/'));
    const ownBase = new Set([...ownP].map(baseSeg).filter(Boolean)); const kwSlug = slugify(kw); if (kwSlug) ownBase.add(kwSlug);
    const sibs = [...new Set((x.siblings || []).map(S).filter(s => s && s.toLowerCase() !== kw.toLowerCase()))];
    const homeP = '/';
    const seen = new Set(); const docs = []; const excluded = [];
    const allP = new Set((x.pages || []).map(p => pathOf(p && p.url)));
    for (const p of x.pages || []) {
      const url = S(p && p.url); if (!/^https?:\/\//i.test(url)) continue; const path = pathOf(url);
      if (seen.has(path) || path === homeP) continue; seen.add(path);
      const out = (why) => excluded.push({ url, path, why });
      if (ownP.has(path)) { out('self'); continue; }
      if (ownBase.has(baseSeg(path))) { out(/-\d+$/.test(lastSeg(path)) ? 'copy' : 'self'); continue; }   // the keyword's own slug, or an own address in another folder / with a -2
      if (/-\d+$/.test(path) && allP.has(path.replace(/-\d+$/, ''))) { out('copy'); continue; }   // a "-2" copy of another page of the site
      const st = statusWhy(p.http_status); if (st) { out(st); continue; }
      if (UTILITY.test(path)) { out('no_topic'); continue; }
      const title = S(p.title || p.h1).split(/\s+[|\u2013\u2014-]\s+/)[0];
      docs.push({ url, path, title, t: new Set([...toks(path), ...toks(title)]), cta: CTA.test(path) });
    }
    const df = new Map(); for (const d of docs) for (const t of d.t) df.set(t, (df.get(t) || 0) + 1);
    const N = docs.length || 1; const idf = (t) => Math.log((N + 1) / ((df.get(t) || 0) + 1)) + 1;
    const rel = (d, q) => { const qt = toks(q); const all = qt.reduce((s, t) => s + idf(t), 0); return all ? qt.filter(t => d.t.has(t)).reduce((s, t) => s + idf(t), 0) / all : 0; };
    // One share-out for the whole group (this page and its siblings), the same on every page of it: a page of the site goes to the search
    // whose words it carries most (raw weight, so a short search does not win every page by being short), a tie to a per-page draw. A
    // sibling's own page (its slug is the sibling's search) stays linkable from every page of the group.
    const group = [kw, ...sibs]; const raw = (d, q) => toks(q).filter(t => d.t.has(t)).reduce((s, t) => s + idf(t), 0);
    const sibSlug = new Set(sibs.map(slugify));
    const ownerOf = (d) => { let best = null; for (const q of group) { const r = raw(d, q); if (r <= 0) continue; const h = hash(q + '|' + d.path);
      if (!best || r > best.r + 1e-9 || (Math.abs(r - best.r) <= 1e-9 && h < best.h)) best = { q, r, h }; } return best ? best.q : ''; };
    const own = [], shared = [], rest = []; let cta = null;
    for (const d of docs) {
      if (d.cta) { if (!cta || d.path.length < cta.path.length) cta = d; continue; }
      d.r = +rel(d, kw).toFixed(3);
      const owner = sibSlug.has(baseSeg(d.path)) ? kw : ownerOf(d);
      if (owner && owner !== kw) { d.shared_with = owner; shared.push(d); } else if (d.r > 0) own.push(d); else rest.push(d);
    }
    const byRel = (a, b) => b.r - a.r || hash(kw + '|' + a.path) - hash(kw + '|' + b.path) || (a.path < b.path ? -1 : 1);   // equal weight: a per-page draw
    own.sort(byRel); shared.sort(byRel);
    rest.sort((a, b) => hash(kw + '|' + a.path) - hash(kw + '|' + b.path) || (a.path < b.path ? -1 : 1));   // nothing closer: a per-page order, never one list for every page
    for (const d of shared.slice(cap)) excluded.push({ url: d.url, path: d.path, why: 'closer_to_sibling', sibling: d.shared_with });
    const view = (d, extra) => ({ url: d.url, path: d.path, ...(d.title ? { page_title: d.title } : {}), relevance: d.r || 0, ...(d.shared_with ? { shared_with: d.shared_with } : {}), ...(extra || {}) });
    const candidates = [...own.map(d => view(d)), ...shared.slice(0, cap).map(d => view(d)), ...(cta ? [view(cta, { role: 'call_to_action' })] : []), ...rest.map(d => view(d))].slice(0, max);
    return { candidates, excluded };
  };
  /**
   * filter(links, { excluded, candidates, own, max? }) -> { links, dropped: [{ url, why }] }: the brief's picks under the same rule. A target
   * the rule left out is dropped (the ladder's own pages and the page the client kept are never in `excluded`), a target or an anchor used
   * twice is dropped, and at most CFG.shared_cap picks may be pages closer to a sibling page's search.
   */
  const filter = (links, o) => {
    const x = o || {}; const ex = new Map((x.excluded || []).map(e => [pathOf(e.url || e.path), e.why]));
    const ownP = new Set((x.own || []).map(pathOf).filter(p => p && p !== '/'));
    const sharedP = new Set((x.candidates || []).filter(c => c && c.shared_with).map(c => pathOf(c.url)));
    const cap = x.shared_cap == null ? CFG.shared_cap : Number(x.shared_cap);
    const out = [], dropped = [], seenP = new Set(), seenA = new Set(); let nShared = 0;
    for (const l of Array.isArray(links) ? links : []) {
      if (!l || !S(l.url)) continue; const p = pathOf(l.url); const a = S(l.anchor).toLowerCase();
      const why = ownP.has(p) ? 'self' : ex.get(p) || (seenP.has(p) ? 'same_target_twice' : a && seenA.has(a) ? 'same_anchor_twice' : sharedP.has(p) && nShared >= cap ? 'closer_to_sibling' : '');
      if (why) { dropped.push({ url: S(l.url), why }); continue; }
      if (sharedP.has(p)) nShared++;
      seenP.add(p); if (a) seenA.add(a); out.push(l);
    }
    if (x.max && out.length > x.max) for (const l of out.splice(x.max)) dropped.push({ url: S(l.url), why: 'too_many' });
    return { links: out, dropped };
  };
  // the addresses a link may never point at in this page's text (Content QA): the page itself, its copies, redirects and gone pages
  const blocked = (excluded) => (excluded || []).filter(e => e && /^(self|copy|redirects|gone)$/.test(e.why)).map(e => e.path || pathOf(e.url));
  return { CFG, pick, filter, blocked, pathOf, toks };
})();
return $input.all().map(i => { const j = i.json || {}; return { json: { r: LP[j.fn].apply(null, j.args || []) } }; });
