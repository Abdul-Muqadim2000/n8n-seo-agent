// Publish detection, step 4: the title check on the pages read (a <title> or first <h1> holding >= 80% of the keyword's significant words), then
// one URL per candidate and one candidate per URL (slug matches first, then the best title match), and the rows to store — built by the same
// code as "I published a page" (Publish Check), so a detected page is stored exactly like a reported one. The live publish check itself is not
// run here; the Site Tracker inspects the page in Search Console (index status) in this same run and tracks its keyword from now on.
/*__LADDER_RULES__*/
/*__SITE_PAGES__*/
/*__PUBLISH_ROWS__*/
/*__OVERLAP__*/
const CONFIG = { title_share: 0.8, max_html_chars: 300000 };
const ms = $('Match Slugs (Detect)').all().map(i => i.json || {});
const sites0 = (() => { try { return $('Publish Candidates').all().map(i => i.json || {}); } catch (e) { return []; } })();   // LADDER PACKAGE: the owners per site
const state = (ms[0] && ms[0].sites) || [];
const fetchReq = ms.filter(x => x.fetch && x.url);
let fetchRes = []; if (fetchReq.length) { try { fetchRes = $('Fetch Pages (Detect)').all().map(i => i.json || {}); } catch (e) { fetchRes = []; } }
const bodyOf = (r) => { const b = r && (r.body != null ? r.body : r.data); return typeof b === 'string' ? b : (b ? JSON.stringify(b) : ''); };   // text responses come under `data`
const clean = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z0-9#]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const pick1 = (b, re) => { const x = b.match(re); return x ? clean(x[1]) : ''; };
const tokHit = (t, set) => set.some(x => x === t || (t.length >= 5 && x.length >= 5 && (x.startsWith(t) || t.startsWith(x))));
const shareOf = (kwT, other) => kwT.length ? kwT.filter(t => tokHit(t, other)).length / kwT.length : 0;
const titleOwn = (t) => String(t || '').split(/\s[|\u2013\u2014]\s|\s-\s/)[0];   // INV1 F4: the brand after "|" is not part of the page's title
const writtenMatch = (written, pg) => { let best = 0;
  for (const w of written) { const W = overlapTokens(titleOwn(w)); if (W.length < 2) continue;
    for (const live of [titleOwn(pg.title), pg.h1]) { const L = overlapTokens(live); if (!L.length) continue; best = Math.max(best, Math.min(shareOf(W, L), shareOf(L, W))); } }
  return best; };
const liveInWritten = (written, pg) => { const W = written.flatMap(w => overlapTokens(titleOwn(w))); let best = 0;
  for (const live of [titleOwn(pg.title), pg.h1]) { const L = overlapTokens(live); if (L.length < 3) continue; best = Math.max(best, shareOf(L, W)); }
  return best; };
const pages = new Map();
fetchReq.forEach((q, i) => { const r = fetchRes[i] || {}; const st = Number(r.statusCode) || (r.error ? 0 : (fetchRes[i] ? 200 : 0)); const b = st === 200 ? bodyOf(r).slice(0, CONFIG.max_html_chars) : '';
  pages.set(q.url, { ok: st === 200 && !r.error && !!b, status: st, title: pick1(b, /<title[^>]*>([\s\S]*?)<\/title>/i), h1: pick1(b, /<h1[^>]*>([\s\S]*?)<\/h1>/i) }); });
const now = new Date().toISOString();
// CR23 fix round (PLAN ADDENDUM 3): a detected page is stored by the one consolidation too (publishedRows with the site's rows: the page kept
// for its search, the pairs, a copy never the ladder's page), so a detected and a reported page leave the same rows
const rowsDP = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error); } catch (e) { return []; } };
const logsDP = rowsDP('Load Content Log'), ladsDP = rowsDP('Load Ladders'), pagesDP = rowsDP('Load Pages (Site)'), sitesDP = rowsDP('Load Sites');
const bareDP = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const siteOfDP = (st) => { const dm = bareDP(st.domain); const srow = sitesDP.find(r => r.site_id === st.site_id) || {};
  const lads = ladsDP.filter(r => bareDP(r.domain) === dm);
  const n = {}; for (const r of lads) { const c = String(r.country || '').trim(); if (c) n[c] = (n[c] || 0) + 1; }
  return { logs: logsDP.filter(r => bareDP(r.domain) === dm), ladders: lads, market: String(srow.country || '') || Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '',
    pages: [...pagesDP.filter(r => r.site_id === st.site_id), ...(st.inventory || []).filter(u => u && u.url && !pagesDP.some(r => r.site_id === st.site_id && LRU.urlKey(r.url) === LRU.urlKey(u.url))).map(u => ({ url: u.url, http_status: 0 }))] }; };
const out = state.map(st => {
  const siteDP = siteOfDP(st);
  const matched = new Map((st.slug_matches || []).map(p => [p.key, p])), claimed = new Set((st.slug_matches || []).map(p => p.ukey));
  const pairs = [];
  for (const ch of st.title_checks || []) {
    if (matched.has(ch.key)) continue;
    for (const o of ch.options || []) {
      const pg = pages.get(o.url); if (!pg || !pg.ok) continue;
      // client reports 2026-11-16 (INV1 F4): a row that kept the page as it was written is matched on THAT title / H1, both ways (the live
      // title holds 80% of the written one's words and the written one 80% of the live title's, the brand after "|" left out): a broad keyword
      // is carried whole by many titles of the site ("AI Automation Services in Pakistan | ISO 27001" holds all of "ai automation services")
      const kwShare = Math.max(shareOf(ch.tokens, overlapTokens(pg.title)), shareOf(ch.tokens, overlapTokens(pg.h1)));
      const wr = (ch.written || []).length ? writtenMatch(ch.written, pg) : 0;
      if ((ch.written || []).length && wr >= CONFIG.title_share) { pairs.push({ key: ch.key, url: o.url, ukey: o.ukey, score: 50 + 20 * wr + 10 * (Number(o.slug_share) || 0), matched_by: 'title', title_basis: 'written' }); continue; }
      // review 2026-11-16 (M3): a client who shortens the title and the H1 ("AI Automation Services in Dubai | Devaicon" for the written "Best AI
      // Automation Services in Dubai: A 2026 Buyer's Guide") still published the page. The keyword rule of before, or the live title / H1 held
      // whole in the written one, at the same strength (80%), ranks below a written-title match. The addresses it may claim are the same:
      // never a page the site already has, never one of those moved (Match Slugs leaves them out of the options).
      const fb = Math.max(kwShare, (ch.written || []).length ? liveInWritten(ch.written, pg) : 0);
      if (fb >= CONFIG.title_share) pairs.push({ key: ch.key, url: o.url, ukey: o.ukey, score: ((ch.written || []).length ? 40 : 50) + 20 * fb + 10 * (Number(o.slug_share) || 0), matched_by: 'title', ...((ch.written || []).length ? { title_basis: 'fallback' } : {}) });
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  for (const p of pairs) if (!matched.has(p.key) && !claimed.has(p.ukey)) { matched.set(p.key, p); claimed.add(p.ukey); }
  const detected = [], log_rows = [], ladder_rows = [], case_rows = [], conflicts = [], unmatchedC = [];
  for (const c of st.candidates || []) {
    const p = matched.get(c.key); if (!p) continue;
    const keyword = (c.log || c.ladder || {}).keyword || c.keyword;
    // the content-log row keeps its own site_id: the upsert (site_id + keyword) must hit the row the Content Cadence wrote
    // INVARIANTS rule 4: what proves this page is there — HTTP 200 for the pages this run fetched (a title match), and the site's own
    // sitemap for a slug match, which is the site declaring the page exists. Either way it is evidence from outside this run.
    const pgLive = pages.get(p.url);
    const live = pgLive ? !!pgLive.ok : true;
    const owners = ((sites0.find(x => x.site_id === st.site_id) || {}).owners) || [];   // LADDER PACKAGE (rule 1): other searches' addresses
    // CR23 (build section 203): the page it improves (Publish Candidates: SP.improvesOf), the live title / heading this run read (kept in the
    // content log as published_title / published_h1), and the site's addresses, so a copy address never becomes a ladder target (D12)
    const known = [...((st.inventory || []).map(u => u && u.url)), ...((sites0.find(x => x.site_id === st.site_id) || {}).known || [])].filter(Boolean);
    const { log_row, ladder_row, url_conflict } = publishedRows({ site_id: (c.log && c.log.site_id) || st.site_id, domain: st.domain, keyword, url: p.url, log: c.log, ladder: c.ladder, request_id: '', now, live, owners,
      improves: c.existing_url || '', title: pgLive ? pgLive.title : '', h1: pgLive ? pgLive.h1 : '', known, market: String((c.ladder || {}).country || '') || siteDP.market, site: siteDP });
    if (!live) continue;
    // review H2 (2026-11-10): the content log always records where a page went live (so no row waits as "written" for ever and trips the
    // pile-up guard); only the ladder row is left where it was when the address belongs to another search (a deliberate refresh comes back
    // as `merged` from publishedRows and is stored)
    if (url_conflict) conflicts.push({ keyword, url: p.url, note: url_conflict.text });
    // re-review N2: a TITLE-only match on another search's address is not this keyword's publish (techand.ai's guide carries the main page's
    // title): it stays unmatched with its note; a slug match of the keyword's own address, or a deliberate refresh (merged), is recorded
    if (url_conflict && !(ladder_row && ladder_row.status === 'merged') && p.matched_by !== 'slug') { unmatchedC.push({ keyword, note: url_conflict.text + ' (matched by its title only)' }); continue; }
    log_rows.push(log_row); if (ladder_row) ladder_rows.push(ladder_row);
    if (log_row.source === 'case_study' || /case stud/i.test(log_row.page_type)) case_rows.push({ site_id: log_row.site_id, keyword: log_row.keyword, page_url: p.url });
    detected.push({ keyword, url: p.url, ladder_id: log_row.ladder_id || (c.ladder ? c.ladder.ladder_id : ''), matched_by: p.matched_by, source: c.source });
  }
  const unmatched = [...(st.candidates || []).filter(c => !matched.has(c.key)).map(c => ({ keyword: c.keyword, note: (st.notes || {})[c.key] || (c.address_taken ? 'its old address ' + LRU.pathOf(c.address_taken.url) + ' is the page for "' + c.address_taken.keyword + '", so it is looked for at its own address only' : '') })),
    ...unmatchedC];
  const address_notes = conflicts.map(x => ({ keyword: x.keyword, url: x.url, note: x.note }));   // LADDER PACKAGE: carried in this node's output (the page went live there; its ladder row stays where it was)
  // D11: the sitemap URLs this run read, plus the title / H1 of the pages it fetched, feed the week's page inventory (seo_pages)
  const titles = (st.fetches || []).map(u => { const pg = pages.get(u); return (pg && pg.ok) ? { url: u, title: pg.title, h1: pg.h1 } : null; }).filter(Boolean);
  return { json: { site_idx: st.site_idx, site_id: st.site_id, domain: st.domain, candidates: (st.candidates || []).length, sitemap: st.sitemap, pages_fetched: (st.fetches || []).length, detected, log_rows, ladder_rows, case_rows, unmatched, address_notes, inventory: st.inventory || [], page_titles: titles } };
});
return out.length ? out : [{ json: { skip: true, reason: 'nothing to match' } }];   // the chain must reach the Search Console part in every case
