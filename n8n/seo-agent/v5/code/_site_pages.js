// ---- SP: the site's pages, ours included, and which page a page run improves (CR23, 2026-11-23, techand.ai "the CRM ladder is stuck") ----
// One kit, pure, n8n-sandbox safe (no URL constructor, no defineProperty / setPrototypeOf / structuredClone). PLAN D1 names the API; this
// copy was written by package E2 (the publish path) with ONLY the functions the publish path needs: improvesOf, ownPages, sitePages. Package
// E1 owns the full kit (liveOf, pageAction, copyOf); the integrator keeps one copy with these three functions in it, unchanged in contract.
//   SP.improvesOf(log, ladder) -> the address the written page improves ('' = a new page). Production 2026-11-18 (exec 15695): the ladder's
//       main page "crm service provider" was planned as an improvement of /dynamics-365-crm-uae (ladder row 50: page_exists true, target_why
//       "already answers this search, so it is improved"), the run's content-log row said nothing (existing_page_url ''), and the publish
//       check accepted the page at /crm-service-provider-uae as a NEW page while the old one still answered 200, then overwrote the row's
//       target. Order: the content log's existing_page_url (what the run decided, or the page the person named); the ladder row's
//       improves_url (set when the plan found a live page, never overwritten by a publish); a ladder row that says page_exists at its
//       target. The two ladder answers apply only when the run did not plan the page at ANOTHER address (its planned_slug, when kept, is
//       the target's own last segment): a page the person deliberately wrote as a separate page is never "an update of" the ladder page.
//   SP.ownPages(logs, ladders, { domain, home }) -> our own pages: [{ url, title, h1, source: 'ours', keyword, kind: 'published' | 'written',
//       ladder_id, ai, http_status, status_at }]. A published page is a page of the site from the minute we know it is live, not a week
//       later when the Site Tracker reads the sitemap (production: /insights/dynamics-365-crm-uae, live 2026-11-12, entered seo_pages
//       2026-11-19, so every duplicate check in between was blind to it). `written` rows are reserved addresses (never inventory).
//   SP.sitePages(pages, logs, ladders, o) -> the inventory (seo_pages rows, or any { url, title, h1, http_status, status_at } list) merged
//       with our published pages by path (host and trailing slash ignored): a title / heading missing on one side is filled from the other,
//       the newest status reading wins, our rows carry `keyword` and `ours: true`.
const SP = (() => {
  const S = (v) => String(v == null ? '' : v).trim();
  const low = (v) => S(v).toLowerCase();
  const truthy = (v) => v === true || v === 'true';
  const isUrl = (u) => /^https?:\/\/[^\s]+$/i.test(S(u));
  const urlKey = (u) => low(u).replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const pathKey = (u) => { const k = urlKey(u); const i = k.indexOf('/'); return i < 0 ? '' : k.slice(i); };
  const lastSeg = (u) => { const p = S(u).replace(/^https?:\/\/[^\/]+/i, '').replace(/[?#].*$/, '').split('/').filter(Boolean); return p.length ? low(p[p.length - 1]) : ''; };
  const FRESH_DAYS = 14;
  const ageDays = (at) => { const t = Date.parse(S(at)); return Number.isFinite(t) ? (Date.now() - t) / 864e5 : Infinity; };
  // the ladder row's knowledge applies unless the run planned the page at another address (planned_slug kept since 2026-11-16)
  const plannedElsewhere = (log, url) => { const ps = lastSeg('/' + S((log || {}).planned_slug)); return !!ps && !!lastSeg(url) && ps !== lastSeg(url); };
  const improvesOf = (log, ladder) => {
    const l = log || {}, r = ladder || {};
    const named = S(l.existing_page_url); if (isUrl(named)) return named;
    if (!ladder || low(r.status) === 'merged') return '';
    const imp = S(r.improves_url); if (isUrl(imp) && !plannedElsewhere(log, imp)) return imp;
    const tgt = S(r.target_url); if (truthy(r.page_exists) && isUrl(tgt) && !plannedElsewhere(log, tgt)) return tgt;
    return '';
  };
  const onSite = (row, o) => { const d = low((o || {}).domain).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, ''); return !d || low(row.domain).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '') === d; };
  const AI_SRC = /^ai_/;   // the cadence's ai_answer / ai_refresh (Content_Log_Row.js keeps them)
  const ownPages = (logs, ladders, o) => {
    const opt = o || {}; const home = S(opt.home).replace(/\/+$/, '');
    const out = new Map(); const add = (p) => { const k = urlKey(p.url); if (!k) return; const was = out.get(k);
      if (!was) { out.set(k, p); return; }
      if (was.kind === 'written' && p.kind === 'published') { out.set(k, { ...p, title: p.title || was.title, h1: p.h1 || was.h1 }); return; }
      if (!was.title && p.title) was.title = p.title; if (!was.h1 && p.h1) was.h1 = p.h1; if (!was.keyword && p.keyword) was.keyword = p.keyword; };
    const L = (Array.isArray(logs) ? logs : []).filter(r => r && typeof r === 'object' && onSite(r, opt));
    const LD = (Array.isArray(ladders) ? ladders : []).filter(r => r && typeof r === 'object' && onSite(r, opt));
    for (const r of L) {
      const st = low(r.status);
      if (st === 'published' && isUrl(r.published_url)) {
        const at = S(r.published_at);
        add({ url: S(r.published_url), title: S(r.published_title) || S(r.planned_title), h1: S(r.published_h1) || S(r.planned_h1), source: 'ours', keyword: S(r.keyword), kind: 'published',
          ladder_id: S(r.ladder_id), ai: AI_SRC.test(low(r.source)), http_status: at && ageDays(at) <= FRESH_DAYS ? 200 : 0, status_at: at && ageDays(at) <= FRESH_DAYS ? at : '' });
      } else if (['written', 'not_ready', 'started'].includes(st) && home && S(r.planned_slug)) {
        add({ url: home + '/' + S(r.planned_slug).replace(/^\/+/, ''), title: S(r.planned_title), h1: S(r.planned_h1), source: 'ours', keyword: S(r.keyword), kind: 'written',
          ladder_id: S(r.ladder_id), ai: AI_SRC.test(low(r.source)), http_status: 0, status_at: '' });
      }
    }
    for (const r of LD) {
      if (low(r.status) === 'merged' || !isUrl(r.target_url) || !(low(r.status) === 'published' || truthy(r.page_exists))) continue;
      const lg = L.find(x => low(x.status) === 'published' && urlKey(x.published_url) === urlKey(r.target_url)) || null;
      add({ url: S(r.target_url), title: lg ? (S(lg.published_title) || S(lg.planned_title)) : '', h1: lg ? (S(lg.published_h1) || S(lg.planned_h1)) : '', source: 'ours', keyword: S(r.keyword), kind: 'published',
        ladder_id: S(r.ladder_id), ai: false, http_status: 0, status_at: '' });
    }
    return [...out.values()];
  };
  const sitePages = (pages, logs, ladders, o) => {
    const out = []; const at = new Map();
    // one website's pages: the path is the page (host form and a trailing slash ignored)
    const put = (p, ours) => { const u = S(p && p.url); if (!u) return; const key = pathKey(u) || '/'; const i = at.get(key);
      const row = { url: u, title: S(p.title), h1: S(p.h1), source: S(p.source) || (ours ? 'ours' : 'sitemap'), http_status: Number(p.http_status) || 0, status_at: S(p.status_at), lastmod: S(p.lastmod) };
      if (ours) { row.keyword = S(p.keyword); row.ours = true; row.ladder_id = S(p.ladder_id); row.ai = !!p.ai; }
      if (i === undefined) { at.set(key, out.length); out.push(row); return; }
      const was = out[i];
      if (!was.title && row.title) was.title = row.title; if (!was.h1 && row.h1) was.h1 = row.h1;
      if (row.http_status && S(row.status_at) >= S(was.status_at)) { was.http_status = row.http_status; was.status_at = row.status_at; }
      if (ours) { was.keyword = was.keyword || row.keyword; was.ours = true; was.ladder_id = was.ladder_id || row.ladder_id; was.ai = was.ai || row.ai; } };
    for (const p of (Array.isArray(pages) ? pages : [])) if (p && typeof p === 'object') put(p, false);
    for (const p of ownPages(logs, ladders, o)) if (p.kind === 'published') put(p, true);
    return out;
  };
  return { improvesOf, ownPages, sitePages, urlKey, FRESH_DAYS };
})();
