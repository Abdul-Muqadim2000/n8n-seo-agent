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
  const CFG = { max: 40, shared_cap: 2, status_days: 14 };   // status_days: DUP's freshness rule, for redirects (a 3xx reading older than 14 days is not trusted; a 404 / 410 is)
  const S = (v) => String(v == null ? '' : v).trim();
  const pathOf = (u) => { let p = S(u); if (/^https?:\/\//i.test(p)) p = p.replace(/^https?:\/\/[^\/?#]+/i, ''); p = p.split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase(); return p || '/'; };
  const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'your', 'our', 'is', 'are', 'how', 'what', 'why', 'vs', 'best', 'top', 'page', 'html', 'php', 'index', 'home', 'www', 'com']);
  const stem = (t) => t.length > 4 && /ies$/.test(t) ? t.slice(0, -3) + 'y' : t.length > 3 && /[^s]s$/.test(t) ? t.slice(0, -1) : t;
  const toks = (s) => [...new Set(S(s).toLowerCase().replace(/\.(html?|php|aspx?)$/g, '').split(/[^a-z0-9]+/).filter(t => t.length > 1 && !STOP.has(t)).map(stem))];
  const slugify = (t) => S(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const lastSeg = (p) => p.split('/').filter(Boolean).pop() || '';
  // pages with no topic of their own: never a contextual link (the contact page is the call to action, kept once)
  // review L2 (LR28): only the exact legal / account pages (a security or law firm's /security/... or /legal/... service pages stay), the
  // careers / jobs folder (job posts) and the blog's tag / author / category lists; and never a page whose word is in this page's own search
  // ("security" for a page about security)
  const UTILITY = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:(?:privacy(?:-policy)?|terms(?:-[a-z-]+)?|cookies?(?:-policy)?|legal|security|login|log-in|signin|sign-in|signup|register|cart|checkout|account|search|feed|sitemap|imprint|disclaimer|accessibility|thank-you)$|(?:careers?|jobs)(?:\/|$))|\/(?:tag|tags|author|category)\/|\/wp-/i;
  const JOBS = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:careers?|jobs|vacancies)(?:\/|$)/i;
  const CTA = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:contact(?:-us)?|get-in-touch|book(?:-a-call|-a-demo)?|request-a-quote|quote)$/i;
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  // LR28-L follow-up: a 3xx is a MOVE only when it goes to another page. An address on the site's twin host (bare vs www) that redirects is
  // the same page (techand.ai/x 308 -> www.techand.ai/x): kept, linked at the canonical address. A redirect from the canonical host itself
  // goes elsewhere (live 2026-11-28: www.techand.ai/dynamics-365-business-central-uae 308 -> /business-central-implementation-uae; devaicon
  // /engagement-models 301 -> /services/engagement-models, /industries/bfsi -> /services/industries-bfsi): the page it moved to is offered
  // instead. seo_pages stores only the status, so the target is the stored location / final_url when a caller has one, else the live page
  // of the site that carries most of the old page's address and title words (at least 60%); none found: not offered.
  const rawPath = (u) => S(u).replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
  /**
   * pick({ keyword, own: [url], siblings: [keyword], pages: [{ url, title?, h1?, http_status? }], home, max?, shared_cap? })
   *  -> { candidates: [{ url, path, page_title?, relevance, shared_with? , role? }], excluded: [{ url, path, why }] }
   * own = this page's addresses (the page it improves, the ladder's planned address, where it was published); the keyword's own slug and
   * any "-N" copy of an own address count as own too. why: self | copy | moved (with moved_to) | gone | no_topic | closer_to_sibling.
   * canonical_host (the site model's) gives the address a page that only redirects to its own twin host is linked at.
   */
  const pick = (o) => {
    const x = o || {}; const kw = S(x.keyword); const max = Number(x.max) || CFG.max; const cap = x.shared_cap == null ? CFG.shared_cap : Number(x.shared_cap);
    const ownP = new Set((x.own || []).map(pathOf).filter(p => p && p !== '/'));
    // review M2 (LR28): ONE row per address before anything is judged (the inventory holds techand's bare-host 404 rows of 10-22 beside the
    // live www rows): the newest reading with a status wins (GONE.latest's rule), a title / H1 is kept from any row; a 3xx / 404 reading
    // older than CFG.status_days (or undated) is not trusted (DUP's freshness rule) and reads as unknown
    const nowT = Number.isFinite(Date.parse(S(x.now))) ? Date.parse(S(x.now)) : Date.now();
    const freshAt = (at) => { const t = Date.parse(S(at)); return Number.isFinite(t) && (nowT - t) / 864e5 <= CFG.status_days; };
    const byPath = new Map();
    for (const p of x.pages || []) { const u = S(p && p.url); if (!/^https?:\/\//i.test(u)) continue; const k = pathOf(u); const o = byPath.get(k);
      const st = Number(p.http_status) || 0, ost = o ? Number(o.http_status) || 0 : 0;
      const n = !o ? { ...p } : (st && (!ost || S(p.status_at) > S(o.status_at))) ? { ...o, ...p } : { ...o };
      if (o) { if (!S(n.title)) n.title = S(p.title) || S(o.title); if (!S(n.h1)) n.h1 = S(p.h1) || S(o.h1); }
      byPath.set(k, n); }
    // re-review N2: the 14-day rule applies to redirects only (the page watch re-reads them); a 404 / 410 stays gone at any age (the inventory
    // does not re-read it) unless the sitemap dates the page AFTER that reading (republished)
    const after = (a, b) => { const x = Date.parse(S(a)), y = Date.parse(S(b)); return Number.isFinite(x) && Number.isFinite(y) && x > y; };
    const rows = [...byPath.values()].map(p => { const n = Number(p.http_status) || 0;
      if (n >= 300 && n < 400 && !freshAt(p.status_at)) return { ...p, http_status: 0, status_note: 'stale' };
      if ((n === 404 || n === 410) && after(p.lastmod, p.status_at)) return { ...p, http_status: 0, status_note: 'republished' };
      return p; });
    // review L1 (LR28): the shared copy rule (LRU.copyOf: "-2" / "-copy" / "-old" ... of a page the site has, titles checked), inlined beside LP
    const known = rows.map(p => ({ url: S(p.url), title: S(p.title) }));
    const copyOf = (u) => (typeof LRU !== 'undefined' && LRU.copyOf) ? LRU.copyOf(u, known) : '';
    const ownBase = new Set([...ownP].map(lastSeg).filter(Boolean)); const kwSlug = slugify(kw); if (kwSlug) ownBase.add(kwSlug);
    for (const o of (x.own || [])) { const orig = copyOf(o); if (orig) ownBase.add(lastSeg(pathOf(orig))); }   // this page is itself a copy: the original is "self" too
    const kwTok = toks(kw);
    const sibs = [...new Set((x.siblings || []).map(S).filter(s => s && s.toLowerCase() !== kw.toLowerCase()))];
    const homeP = '/';
    const seen = new Set(); const docs = []; const excluded = [];
    const allP = new Set(rows.map(p => pathOf(p.url)));
    const hostOfU = (u) => ((S(u).match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '').toLowerCase();
    const canon = S(x.canonical_host).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '') || (() => {   // else the host most pages use
      const c = new Map(); for (const p of rows) { const h = hostOfU(p && p.url); if (h) c.set(h, (c.get(h) || 0) + 1); } return [...c].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(e => e[0])[0] || ''; })();
    const isLive = (p) => { const n = Number((p || {}).http_status) || 0; return !(n >= 300 && n < 500); };
    const brandless = (t) => S(t).split(/\s+[|\u2013\u2014-]\s+/)[0];
    const liveT = rows.filter(p => p && /^https?:\/\//i.test(S(p.url)) && isLive(p) && pathOf(p.url) !== '/').map(p => ({ url: S(p.url), path: pathOf(p.url), t: new Set([...toks(pathOf(p.url)), ...toks(brandless(p.title)), ...toks(p.h1)]) }));
    const dfL = new Map(); for (const c of liveT) for (const t of c.t) dfL.set(t, (dfL.get(t) || 0) + 1);
    const wL = (t) => Math.log((liveT.length + 1) / ((dfL.get(t) || 0) + 1)) + 1;   // a word most pages carry ("dynamics", "uae") decides little
    // the old page's title words count most (70%), its address words the rest; words weighted by rarity across the live pages
    const shareW = (want, set) => { const all = want.reduce((a, t) => a + wL(t), 0); return all ? want.filter(t => set.has(t)).reduce((a, t) => a + wL(t), 0) / all : 0; };
    const movedTarget = (p, path) => { const tT = toks(brandless(p.title)), pT = toks(path); if (!tT.length && !pT.length) return '';
      let best = null; for (const c of liveT) { if (c.path === path) continue; const sc = tT.length ? 0.7 * shareW(tT, c.t) + 0.3 * shareW(pT, c.t) : shareW(pT, c.t);
        if (!best || sc > best.sc + 1e-9 || (Math.abs(sc - best.sc) <= 1e-9 && c.path.length < best.path.length)) best = { ...c, sc }; }
      return best && best.sc >= 0.6 ? best.url : ''; };
    const queue = [...rows];
    for (let qi = 0; qi < queue.length; qi++) { const p = queue[qi];
      let url = S(p && p.url); if (!/^https?:\/\//i.test(url)) continue; const path = pathOf(url);
      if (seen.has(path) || path === homeP) continue; seen.add(path);
      const out = (why) => excluded.push({ url, path, why });
      if (ownP.has(path)) { out('self'); continue; }
      const origC = copyOf(url);
      if (origC && (ownP.has(pathOf(origC)) || ownBase.has(lastSeg(pathOf(origC))))) { out('copy'); continue; }   // a copy of this page
      if (ownBase.has(lastSeg(path))) { out('self'); continue; }   // the keyword's own slug, or an own address in another folder
      if (origC) { out('copy'); continue; }   // a copy of another page of the site
      const n = Number(p.http_status) || 0;
      if (n === 404 || n === 410) { out('gone'); continue; }
      if (n >= 300 && n < 400) {
        const loc = S(p.location || p.final_url || p.moved_to); const locAbs = loc ? (/^https?:\/\//i.test(loc) ? loc : 'https://' + hostOfU(url) + (loc.startsWith('/') ? '' : '/') + loc) : '';
        const twin = locAbs ? pathOf(locAbs) === path : !!canon && hostOfU(url) !== canon && hostOfU(url).replace(/^www\./, '') === canon.replace(/^www\./, '');
        if (!twin) { const to = locAbs || movedTarget(p, path);
          excluded.push({ url, path, why: 'moved', ...(to ? { moved_to: to } : {}) });
          if (to && !allP.has(pathOf(to))) { allP.add(pathOf(to)); queue.push({ url: to, title: p.title, h1: p.h1, http_status: 200 }); }
          continue; }
        url = canon ? 'https://' + canon + rawPath(url) : url;   // the same page on its twin host: kept, at the canonical address
      }
      if (JOBS.test(path) || (UTILITY.test(path) && !toks(path).some(t => kwTok.includes(t)))) { out('no_topic'); continue; }   // re-review N3: a job post is never a link target, whatever its words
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
      const owner = sibSlug.has(lastSeg(d.path)) ? kw : ownerOf(d);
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
    const x = o || {}; const mv = new Map((x.excluded || []).filter(e => e && e.why === 'moved' && e.moved_to).map(e => [pathOf(e.url || e.path), S(e.moved_to)]));
    const ex = new Map((x.excluded || []).filter(e => e && !(e.why === 'moved' && e.moved_to)).map(e => [pathOf(e.url || e.path), e.why]));
    const ownP = new Set((x.own || []).map(pathOf).filter(p => p && p !== '/'));
    const sharedP = new Set((x.candidates || []).filter(c => c && c.shared_with).map(c => pathOf(c.url)));
    const cap = x.shared_cap == null ? CFG.shared_cap : Number(x.shared_cap);
    const out = [], dropped = [], seenP = new Set(), seenA = new Set(); let nShared = 0;
    for (let l of Array.isArray(links) ? links : []) {
      if (!l || !S(l.url)) continue; if (mv.has(pathOf(l.url))) l = { ...l, url: mv.get(pathOf(l.url)) };   // a moved page: link the page it moved to
      const p = pathOf(l.url); const a = S(l.anchor).toLowerCase();
      const why = ownP.has(p) ? 'self' : ex.get(p) || (seenP.has(p) ? 'same_target_twice' : a && seenA.has(a) ? 'same_anchor_twice' : sharedP.has(p) && nShared >= cap ? 'closer_to_sibling' : '');
      if (why) { dropped.push({ url: S(l.url), why }); continue; }
      if (sharedP.has(p)) nShared++;
      seenP.add(p); if (a) seenA.add(a); out.push(l);
    }
    if (x.max && out.length > x.max) for (const l of out.splice(x.max)) dropped.push({ url: S(l.url), why: 'too_many' });
    return { links: out, dropped };
  };
  // the addresses a link may never point at in this page's text (Content QA): the page itself, its copies, redirects and gone pages
  const blocked = (excluded) => (excluded || []).filter(e => e && /^(self|copy|moved|redirects|gone)$/.test(e.why)).map(e => e.path || pathOf(e.url));
  // the moved addresses and where they went (Content QA re-points a link to the old address)
  const moves = (excluded) => (excluded || []).filter(e => e && e.why === 'moved' && e.moved_to).map(e => ({ path: e.path || pathOf(e.url), to: S(e.moved_to) }));
  return { CFG, pick, filter, blocked, moves, pathOf, toks };
})();
