// TEMPORARY (CR23 package A1, 2026-11-23): a stand-in for the file build_v4.py writes from n8n/seo-agent/v5/code/_site_pages.js (package E1).
// It follows PLAN.md D1 / D2 exactly (names and shapes) so app/shared/src/page-plan.ts can be built and tested before E1's kit lands. The
// integrator replaces this file with E1's generated one and re-runs the A1 tests (page-plan.test.ts, pipeline-notices, ai-question, server
// ladderWriteNow / pagePlan tests). Pure: no clock (pass `now`), no table, no network.
import { LRU } from './ladder-rules.generated.js';

const SP = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const FRESH_DAYS = 14;
  // D2: the words that name a market's OWN country (cities stay their own searches)
  const MARKET_WORDS = {
    AE: ['united arab emirates', 'u.a.e', 'uae'],   // not a bare "emirates" (Emirates is also a brand: review L6) SA: ['kingdom of saudi arabia', 'saudi arabia', 'ksa', 'saudi'],
    GB: ['united kingdom', 'great britain', 'britain', 'uk'], US: ['united states of america', 'united states', 'usa', 'in the us', 'in us'],   // not a bare "us" ("contact us": review L6)
    PK: ['pakistan'], IN: ['india'], CA: ['canada'], AU: ['australia'], NZ: ['new zealand'], IE: ['ireland'], SG: ['singapore'],
    ZA: ['south africa'], DE: ['germany'], FR: ['france'], ES: ['spain'], IT: ['italy'], NL: ['netherlands'], BR: ['brazil'], MX: ['mexico'],
  };
  const isoOf = (m) => { const x = S(m); if (/^[A-Za-z]{2}$/.test(x)) return x.toUpperCase();
    const k = Object.keys(LRU.CFG.countries).find((c) => low(LRU.CFG.countries[c]) === low(x)); return k || ''; };
  const marketKey = (kw, market) => {
    let t = ' ' + low(kw).replace(/[^a-z0-9.؀-ۿ]+/g, ' ').trim() + ' ';
    for (const w of MARKET_WORDS[isoOf(market)] || []) t = t.split(' ' + w + ' ').join(' ');
    return LRU.wordsKey(t.replace(/\./g, ' '));
  };
  // LRU.sameSearch(a, b, market) once E1's kit is in (detected by behaviour), else this stand-in
  const kitMarketAware = (() => { try { return LRU.sameSearch('crm uae', 'crm', 'AE') === true; } catch (e) { return false; } })();
  const sameSearch = (a, b, market) => {
    if (kitMarketAware) return LRU.sameSearch(a, b, market);
    if (LRU.sameSearch(a, b)) return true;
    const ka = marketKey(a, market); return !!ka && !!isoOf(market) && ka === marketKey(b, market);
  };
  const pathOf = (u) => LRU.pathOf(u) || '/';
  const yes = (v) => v === true || v === 'true';
  const ms = (v) => { const t = Date.parse(S(v)); return Number.isFinite(t) ? t : NaN; };

  /** our own pages: content-log rows and ladder rows we wrote. kind 'published' (live address) or 'written' (no address yet) */
  const ownPages = (logs, ladders, o) => {
    const out = []; const seen = new Set();
    const add = (p) => { const k = LRU.urlKey(p.url) + '|' + LRU.wordsKey(p.keyword); if (seen.has(k)) return; seen.add(k); out.push(p); };
    for (const l of Array.isArray(logs) ? logs : []) {
      if (!l || !S(l.keyword)) continue;
      const st = low(l.status);
      if (st === 'published' && S(l.published_url))
        add({ url: S(l.published_url), title: S(l.published_title || l.planned_title), h1: S(l.published_h1 || l.planned_h1), source: 'ours', keyword: S(l.keyword), kind: 'published',
          ladder_id: S(l.ladder_id), ai: /^ai_/.test(S(l.source)), http_status: 200, status_at: S(l.published_at) });
      else if (['written', 'not_ready', 'started', 'writing'].includes(st))
        add({ url: '', title: S(l.planned_title), h1: S(l.planned_h1), source: 'ours', keyword: S(l.keyword), kind: 'written', ladder_id: S(l.ladder_id), ai: /^ai_/.test(S(l.source)), http_status: 0, status_at: S(l.started_at) });
    }
    for (const r of Array.isArray(ladders) ? ladders : []) {
      if (!r || !S(r.keyword) || low(r.status) !== 'published' || !S(r.target_url)) continue;
      add({ url: S(r.target_url), title: '', h1: '', source: 'ours', keyword: S(r.keyword), kind: 'published', ladder_id: S(r.ladder_id), ai: false, http_status: 200, status_at: S(r.start_date) });
    }
    return out;
  };

  /** the site's pages: the inventory merged with our own published pages by address (a missing title filled from the other source) */
  const sitePages = (pages, logs, ladders, o) => {
    const m = new Map();
    for (const p of Array.isArray(pages) ? pages : []) { const u = p && typeof p === 'object' ? S(p.url) : S(p); const k = LRU.urlKey(u); if (!k || m.has(k)) continue;
      m.set(k, p && typeof p === 'object' ? { ...p, url: u } : { url: u, title: '', h1: '' }); }
    for (const p of ownPages(logs, ladders, o).filter((x) => x.kind === 'published')) {
      const k = LRU.urlKey(p.url); const had = m.get(k);
      if (!had) m.set(k, { url: p.url, title: p.title, h1: p.h1, source: 'ours', http_status: p.http_status, status_at: p.status_at });
      else m.set(k, { ...had, title: S(had.title) || p.title, h1: S(had.h1) || p.h1 });
    }
    return [...m.values()];
  };

  /** is the address a live page? true / false (a fresh reading says it is gone) / null (never read: live when we know the page from a source) */
  const liveOf = (url, o) => {
    const x = o || {}; const k = LRU.urlKey(url); const none = { live: null, by: '', http_status: 0, status_at: '' };
    if (!k) return none;
    const now = typeof x.now === 'number' ? x.now : Date.now();
    const inv = (Array.isArray(x.pages) ? x.pages : []).find((p) => p && LRU.urlKey(p.url) === k);
    if (inv) {
      const st = Number(inv.http_status) || 0; const at = S(inv.status_at);
      if (st >= 200 && st < 300) return { live: true, by: 'inventory', http_status: st, status_at: at };
      const fresh = Number.isFinite(ms(at)) && now - ms(at) <= FRESH_DAYS * 864e5;
      if (st >= 300 && fresh) return { live: false, by: 'inventory', http_status: st, status_at: at };
    }
    const log = (Array.isArray(x.logs) ? x.logs : []).find((l) => l && low(l.status) === 'published' && LRU.urlKey(l.published_url) === k);
    if (log) return { live: true, by: 'content_log', http_status: 0, status_at: S(log.published_at) };
    const lad = (Array.isArray(x.ladders) ? x.ladders : []).find((r) => r && LRU.urlKey(r.target_url) === k && (low(r.status) === 'published' || yes(r.page_exists)));
    if (lad) return { live: true, by: 'ladder', http_status: 0, status_at: '' };
    if (inv) return { live: null, by: 'inventory', http_status: Number(inv.http_status) || 0, status_at: S(inv.status_at) };
    return none;
  };
  const counts = (l) => l.live === true || (l.live === null && !!l.by);

  /** a "-2" / "-copy" / "-old" variant of another page of the site -> the original's address, or '' */
  const copyOf = (url, pages) => LRU.copyOf(url, (Array.isArray(pages) ? pages : []).map((p) => (p && typeof p === 'object' ? { url: S(p.url), title: S(p.title) || S(p.h1) } : S(p))));

  /** the page a published content-log row improved (its existing_page_url), or the ladder row's improved page ('' when it was a new page) */
  const improvesOf = (log, ladder) => S((log || {}).existing_page_url) || S((ladder || {}).improves_url) || '';

  /**
   * ONE answer to "which page, improve or new" for a page run (D1).
   * o: { keyword, market, home, ladder_id, ladder_target_url, existing_page_url, ladder_row, pages, logs, ladders, choice, now }
   * -> { action: 'improve' | 'new', url, existing_url, source, live, copies, moved, adopted, consolidate, why }
   */
  const pageAction = (o) => {
    const x = o || {}; const kw = S(x.keyword); const market = S(x.market);
    const logs = Array.isArray(x.logs) ? x.logs : []; const ladders = Array.isArray(x.ladders) ? x.ladders : [];
    const pages = sitePages(x.pages, logs, ladders, x);
    const lctx = { pages, logs, ladders, now: x.now };
    const row = x.ladder_row || null;
    const isLadder = !!(S(x.ladder_id) || row);
    const home = (S((row || {}).target_url || x.ladder_target_url).match(/^https?:\/\/[^\/?#]+/i) || [''])[0] || S(x.home).replace(/\/+$/, '');
    // our own live pages of this search (D1 ADOPT): newest first
    const own = ownPages(logs, ladders, x).filter((p) => p.kind === 'published' && p.url && sameSearch(p.keyword, kw, market) && counts(liveOf(p.url, lctx)) && !copyOf(p.url, pages))
      .sort((a, b) => S(b.status_at).localeCompare(S(a.status_at)));
    const ownUrl = () => { const ev = LRU.folderEvidence(logs, ladders, pages); const type = row ? LRU.rowType(row) : 'Service Page';
      const fo = LRU.folderFor(type, ev); return LRU.plannedUrl(home, kw, false, fo.folder); };
    const copiesOf = (u) => (u ? pages.filter((p) => LRU.urlKey(copyOf(p.url, pages)) === LRU.urlKey(u)).map((p) => ({ url: S(p.url), of: u })) : []);
    const done = (action, url, existing, source, extra) => {
      const e = extra || {}; const copies = copiesOf(action === 'improve' ? existing : '');
      const consolidate = [
        ...own.filter((p) => LRU.urlKey(p.url) !== LRU.urlKey(url) && LRU.urlKey(p.url) !== LRU.urlKey(existing)).map((p) => ({ from: p.url, to: url, kind: 'same_search' })),
        ...copies.map((c) => ({ from: c.url, to: existing, kind: 'copy' })),
        ...(e.moved && e.moved.why === 'copy' ? [{ from: e.moved.from, to: e.moved.to, kind: 'copy' }] : []),
      ];
      return { action, url: S(url), existing_url: action === 'improve' ? S(existing) : '', source, live: existing ? liveOf(existing, lctx) : { live: null, by: '', http_status: 0, status_at: '' },
        copies, moved: e.moved || null, adopted: e.adopted || null, consolidate, why: e.why || '' };
    };
    // what the run would improve, the person's choice aside
    const auto = (() => {
      const named = S(x.existing_page_url);
      if (named) { const orig = copyOf(named, pages);
        if (orig) return { improve: orig, source: 'named', moved: { from: named, to: orig, why: 'copy' }, why: pathOf(named) + ' is a copy of ' + pathOf(orig) + ', so this run improves ' + pathOf(orig) };
        return { improve: named, source: 'named', why: 'you chose to improve ' + pathOf(named) }; }
      if (isLadder) {
        const r = row || {}; const st = low(r.status);
        const target = S(x.ladder_target_url) || S(r.target_url);
        if (st === 'published') {
          // D4 / D12 (review M3): the page this rung was planned to improve stays the kept page while it is live and not a copy, even when the
          // improvement was published at another address (techand row 50: improves_url /dynamics-365-crm-uae, published at /crm-service-provider-uae)
          const planned = S(r.improves_url) || S((logs.find((l) => l && low(l.status) === 'published' && S(l.existing_page_url) && LRU.sameSearch(l.keyword, r.keyword)) || {}).existing_page_url);
          if (planned && !copyOf(planned, pages) && liveOf(planned, lctx).live !== false && counts(liveOf(planned, lctx)))
            return { improve: planned, source: 'ladder', why: 'your page ' + pathOf(planned) + ' is the page this step improves, so this run improves it' };
        }
        if (st === 'published') { const pub = logs.find((l) => l && low(l.status) === 'published' && S(l.published_url) && LRU.sameSearch(l.keyword, r.keyword) && (!S(l.ladder_id) || S(l.ladder_id) === S(r.ladder_id)));
          const u = S(pub && pub.published_url) || target; if (u) return { improve: u, source: 'ladder', why: 'this page is live at ' + pathOf(u) + ', so this run improves it' }; }
        if (target) {
          const orig = copyOf(target, pages);
          if (orig) return { improve: orig, source: 'ladder', moved: { from: target, to: orig, why: 'copy' }, why: pathOf(target) + ' is a copy of ' + pathOf(orig) + ', a page your website already has, so this run improves ' + pathOf(orig) };
          const lv = liveOf(target, lctx);
          if (lv.live !== false && (yes(r.page_exists) || counts(lv))) {
            const owners = [...ladders.filter((l) => l && S(l.target_url) && low(l.status) !== 'merged' && (low(l.status) === 'published' || yes(l.page_exists))).map((l) => ({ url: S(l.target_url), keyword: S(l.keyword), supporting: l.supporting })),
              ...logs.filter((l) => l && S(l.published_url) && !S(l.existing_page_url)).map((l) => ({ url: S(l.published_url), keyword: S(l.keyword) }))];
            const mine = S(r.supporting).split(',').map((s) => s.trim()).filter(Boolean);
            if (!LRU.ownerOf(target, kw, owners, mine)) return { improve: target, source: 'ladder', why: 'your page ' + pathOf(target) + ' already answers this search, so this run improves it instead of writing a second page' };
            return { improve: '', newAt: ownUrl(), source: 'ladder', why: pathOf(target) + ' is the page of another search of your website, so this page gets its own address' };
          }
        }
        if (own.length) return { improve: own[0].url, source: 'own_page', adopted: { url: own[0].url, why: 'our page ' + pathOf(own[0].url) + ' for "' + own[0].keyword + '" is live and answers this search' },
          why: 'your page ' + pathOf(own[0].url) + ' (written by us, live) already answers this search, so this run improves it instead of writing a second page' };
        return { improve: '', newAt: target, source: 'ladder', why: target ? 'a page you do not have yet, at ' + pathOf(target) : 'a page you do not have yet' };
      }
      if (own.length) return { improve: own[0].url, source: 'own_page', adopted: { url: own[0].url, why: 'our page ' + pathOf(own[0].url) + ' for "' + own[0].keyword + '" is live and answers this search' },
        why: 'your page ' + pathOf(own[0].url) + ' (written by us, live) already answers this search, so this run improves it instead of writing a second page' };
      return { improve: '', newAt: '', source: '', why: '' };
    })();
    if (low(x.choice) === 'new') {
      const nu = isLadder || auto.improve ? ownUrl() : S(auto.newAt);
      const at = auto.improve && LRU.urlKey(nu) === LRU.urlKey(auto.improve) ? '' : nu;
      const res = done('new', at, '', 'choice', { why: auto.improve ? 'you chose a separate page: ' + pathOf(auto.improve) + ' stays live, and the two pages compete for this search' : auto.why });
      res.adopted = auto.improve ? { url: auto.improve, why: auto.why } : null;
      if (auto.improve) res.consolidate = [{ from: auto.improve, to: at, kind: 'same_search' }, ...res.consolidate.filter((c) => LRU.urlKey(c.from) !== LRU.urlKey(auto.improve))];
      return res;
    }
    if (auto.improve) return done('improve', auto.improve, auto.improve, auto.source, { moved: auto.moved, adopted: auto.adopted, why: auto.why });
    return done('new', S(auto.newAt), '', auto.source, { why: auto.why });
  };

  /** D9 (ADDENDUM 1): the search a page of the site belongs to: the ladder row that holds it (published or page_exists, not merged or set
   *  aside), else the first page we published there for a search (not a refresh of it) -> { search, ladder_id, rung, source, supporting } | null */
  const ownerOf = (url, o) => {
    const x = o || {}; const k = LRU.urlKey(url); if (!k) return null;
    const row = (Array.isArray(x.ladders) ? x.ladders : []).find((r) => r && S(r.keyword) && LRU.urlKey(r.target_url) === k && !['merged', 'set_aside'].includes(low(r.status))
      && (low(r.status) === 'published' || yes(r.page_exists)));
    if (row) return { search: S(row.keyword), ladder_id: S(row.ladder_id), rung: Number(row.rung) || 0, source: 'ladder', supporting: S(row.supporting).split(',').map((w) => w.trim()).filter(Boolean) };
    const log = (Array.isArray(x.logs) ? x.logs : []).filter((l) => l && S(l.keyword) && low(l.status) === 'published' && LRU.urlKey(l.published_url) === k && !S(l.existing_page_url))
      .sort((a, b) => S(a.published_at).localeCompare(S(b.published_at)))[0];
    if (log) return { search: S(log.keyword), ladder_id: S(log.ladder_id), rung: Number(log.rung) || 0, source: 'content_log', supporting: [] };
    return null;
  };
  /** D9: may this page be refreshed / improved for `keyword`? Only for its owner's search (D2) or a search its ladder row lists as supporting */
  const mayRefresh = (url, keyword, o) => {
    const x = o || {}; const owner = ownerOf(url, x);
    if (!owner) return { ok: true, owner: null, why: '' };
    const m = S(x.market);
    if ([owner.search, ...owner.supporting].some((w) => sameSearch(w, keyword, m))) return { ok: true, owner, why: '' };
    return { ok: false, owner, why: 'this page is your page for "' + owner.search + '"; rewriting it for "' + S(keyword) + '" would take it off "' + owner.search + '"' };
  };

  return { FRESH_DAYS, MARKET_WORDS, marketKey, sameSearch, liveOf, ownPages, sitePages, copyOf, improvesOf, pageAction, ownerOf, mayRefresh };
})();

export { SP };
