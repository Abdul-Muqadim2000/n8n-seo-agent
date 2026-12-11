// ---- BLA: the anchor mix of the live links (R3-P4, backlinks round 3, item 10, 2026-12-11) ----
// Inlined into Parse Backlinks only (marker BL_ANCHOR in a block comment, build_monitors.py), after LK. Never in the main workflow (round-3 rules:
// _link_kit.js stays as it is; LK.anchorKind keeps sorting the ledger rows). The mix groups the link text of every live referring site our own
// data holds (not only the index's top 15 anchors, link farms left out) into: brand, domain (the web address), page title (one of our own pages'
// titles or H1s, the brand suffix removed), generic ("click here"), exact keyword (the whole text is a tracked keyword or a ladder's head
// search), other text, and image / empty. Each exact keyword gets its share of the referring sites; a share above the limit (default 10%, a site
// setting the app applies) is a warning, with no minimum sample: a small sample is said plainly instead.
const BLA = (() => {
  const LIMIT = 10, SMALL = 10;
  const GROUPS = ['brand', 'domain', 'title', 'generic', 'exact', 'other', 'image_or_empty'];
  const norm = (t) => String(t || '').toLowerCase().replace(/&amp;/g, '&').replace(/&/g, ' and ').replace(/[^a-z0-9À-ɏ؀-ۿ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const listOf = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\n,;]+/)).map(x => String(x).trim()).filter(Boolean);
  /** our pages' titles and H1s, whole and without the brand part ("AI automation | Devaicon" -> "ai automation") */
  function titleSet(pages, brandWords) {
    const set = new Set(); const brandN = (brandWords || []).map(norm).filter(Boolean);
    for (const pg of pages || []) for (const t of [pg && pg.title, pg && pg.h1]) {
      const raw = String(t || '').trim(); if (!raw) continue;
      const whole = norm(raw); if (whole.length >= 3) set.add(whole);
      for (const part of raw.split(/\s+[|\-–—:·]+\s+/)) { const x = norm(part); if (x.length >= 3 && !brandN.some(b => x === b)) set.add(x); }
    }
    return set;
  }
  /** the searches an exact anchor is judged against (BL Plan's anchor_keywords: tracked keywords + ladder heads), normalised -> as written */
  function keywordMap(list) {
    const m = new Map();
    for (const k of listOf(list)) { const x = norm(k); if (x && !m.has(x)) m.set(x, k.toLowerCase()); }
    return m;
  }
  /** ctx: { domain, brands, titles (Set), keywords (Map) } -> one of GROUPS (+ the keyword for exact) */
  function classify(anchor, ctx) {
    const c = ctx || {}; const k = LK.anchorKind(anchor, c.domain, c.brands || []);
    if (k === 'image_or_empty') return { group: 'image_or_empty' };
    if (k === 'url') return { group: 'domain' };
    if (k === 'brand') return { group: 'brand' };
    if (k === 'generic') return { group: 'generic' };
    const a = norm(anchor);
    if (c.keywords && c.keywords.has(a)) return { group: 'exact', keyword: c.keywords.get(a) };
    if (c.titles && c.titles.has(a)) return { group: 'title' };
    return { group: 'other' };
  }
  /** rows: the live, clean ledger rows (one per referring site). Shares are of those sites, in percent with one decimal. */
  function mix(rows, ctx, limit) {
    const lim = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Number(limit) : LIMIT;
    const groups = Object.fromEntries(GROUPS.map(g => [g, 0])); const kw = new Map(); let sites = 0;
    for (const r of rows || []) { if (!r) continue; sites++; const c = classify(r.anchor, ctx); groups[c.group]++; if (c.keyword) kw.set(c.keyword, (kw.get(c.keyword) || 0) + 1); }
    const pct = (n) => sites ? Math.round(1000 * n / sites) / 10 : 0;
    const by_keyword = [...kw].map(([keyword, n]) => ({ keyword, sites: n, share: pct(n) })).sort((a, b) => b.sites - a.sites || a.keyword.localeCompare(b.keyword));
    const over = by_keyword.filter(x => x.share > lim);
    return { groups, shares: Object.fromEntries(GROUPS.map(g => [g, pct(groups[g])])), sites, by_keyword, keywords_checked: ctx && ctx.keywords ? ctx.keywords.size : 0,
      limit_default: LIMIT, small_sample: sites < SMALL, over,
      note: !sites ? 'No live link with its text read yet.' : sites < SMALL ? 'Only ' + sites + ' linking site' + (sites === 1 ? '' : 's') + ' so far: one new link moves these shares a lot.' : '' };
  }
  return { mix, classify, titleSet, keywordMap, norm, GROUPS, LIMIT, SMALL };
})();
