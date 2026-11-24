// Publish detection (v4.8, PIPELINE_FEATURE_SPEC §6.5), step 1: per tracked site, the pages written but not published yet — seo_content_log
// rows not yet published ("started" / "written", no publish link) from the last 120 days, plus seo_ladders rows "writing" (one candidate per keyword) — and the sitemap
// to read. A page that improves an EXISTING URL (striking-distance rewrite, ladder page
// that already existed) cannot be told apart by its URL, so it is matched only when the sitemap says that URL changed after the page was written.
/*__SITE_MODEL__*/
/*__LADDER_RULES__*/
/*__SITE_PAGES__*/
// 2026-10-12 (FIX_PLAN D11): the sitemap is now read for EVERY tracked site, not only for the ones with a page waiting — the same one plain GET
// also builds the week's page inventory (seo_pages), which is what stops the agent recommending a page the site already has. `detect` says
// whether this site has anything to match; a site without a waiting page still makes no page fetch (only the sitemap is read).
const CONFIG = { max_age_days: 120, max_candidates_per_site: 40 };
// D15: the sitemap is read on the site's canonical host (this run's models, *Site Model (Site)*); with no model the bare domain, as before.
const siteModels = (() => { try { return $('Site Model (Site)').all().map(i => i.json).filter(x => x && x.model); } catch (e) { return []; } })();
const modelFor = (site_id, dom) => (siteModels.find(x => x.site_id === site_id) || {}).model || { domain: dom };
const plan = $('Site Plan').all().map(i => i.json).filter(p => p && !p.nothing_to_do && p.domain);
const rowsOf = (name) => { try { return $(name).all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error); } catch (e) { return []; } };
const normD = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();   // the keyword key of Publish Check
const isTrue = (v) => v === true || v === 'true';
const logs = rowsOf('Load Content Log').filter(r => r.keyword && r.domain);
const ladders = rowsOf('Load Ladders').filter(r => r.ladder_id && r.domain && r.keyword);
const cutoff = Date.now() - CONFIG.max_age_days * 864e5;
const out = [];
plan.forEach((s, idx) => {
  const d = s.domain;
  const L = logs.filter(r => normD(r.domain) === d), LD = ladders.filter(r => normD(r.domain) === d);
  const published = new Set(L.filter(r => r.status === 'published' || String(r.published_url || '').trim()).map(r => norm(r.keyword)));
  const ladderOf = (kw) => LD.find(l => norm(l.keyword) === kw) || null;   // as Publish Check: the domain's ladder row for this keyword
  const cands = new Map();
  for (const r of L) {
    if (r.status === 'published' || String(r.published_url || '').trim()) continue;   // D5: 'started' (the run was spawned) and 'written' (the page exists) both wait
    if (r.status === 'failed') continue;   // W06-B (2026-10-30): a page run that failed wrote no page, so there is nothing to find live
    const t = Date.parse(r.started_at); if (!(t >= cutoff)) continue;
    const kw = norm(r.keyword); if (!kw || cands.has(kw) || published.has(kw)) continue;
    const ladder = ladderOf(kw); if (ladder && ladder.status === 'published') continue;   // already recorded through the ladder
    cands.set(kw, { key: kw, keyword: r.keyword, source: 'content_log', log: r, ladder, written_at: String(r.started_at || '') });
  }
  for (const l of LD) {
    if (!['writing', 'written', 'not_ready'].includes(l.status)) continue;   // A-20: a ladder row follows its content log (written / not_ready) once the page run ends
    const kw = norm(l.keyword); if (!kw || cands.has(kw) || published.has(kw)) continue;
    const log = L.filter(r => norm(r.keyword) === kw).sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0] || null;   // an older log row of the same page (kept in the rows)
    cands.set(kw, { key: kw, keyword: l.keyword, source: 'ladder', log, ladder: l, written_at: String((log && log.started_at) || l.start_date || '') });
  }
  // R111 (2026-10-16): a draft whose last quality round failed (`not_ready`) is still watched — an owner who publishes it anyway is
  // found — and carries the flag, so whatever records it can say the page went live without passing the quality check
  // LADDER PACKAGE (2026-11-09, rule 1 at publish time): the addresses other searches of this website hold (published / existing ladder pages,
  // published content-log pages). A waiting page whose "existing address" is ANOTHER search's page is not matched there: that is how three
  // rungs of techand.ai's ERP ladder were recorded live on one blog address (2026-10-29). It is looked for at its own planned address only.
  // review M2: never a row merged into the page; a content-log page only where it was FIRST published (not a one-off refresh)
  const owners = [...LD.filter(l => l.target_url && l.status !== 'merged' && (l.status === 'published' || isTrue(l.page_exists))).map(l => ({ url: l.target_url, keyword: l.keyword, supporting: l.supporting, ladder_id: l.ladder_id })),
    ...L.filter(r => String(r.published_url || '').trim() && !String(r.existing_page_url || '').trim()).map(r => ({ url: r.published_url, keyword: r.keyword, ladder_id: r.ladder_id || '' }))];
  const marketPC = String(s.country || '') || (() => { const n = {}; for (const l of LD) { const k = String(l.country || '').trim(); if (k) n[k] = (n[k] || 0) + 1; } return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ''; })();
  const list = [...cands.values()].map(c => {
    // CR23 (build section 203): one rule with "I published a page" (SP.improvesOf, v5/code/_site_pages.js)
    let existing = String(SP.improvesOf(c.log, c.ladder) || '').trim();
    // review H2: only a LADDER page is kept off another search's address (a cadence / AI refresh of a page is matched on that page, as before)
    // CR23 fix round (REVIEW_ENGINE H5): the same search in the row's own market (else the website's): our guide for the main page's own search
    // ("crm service provider in uae" on a UAE site) is never "another search's address"
    const takenBy = (existing && c.ladder) ? LRU.ownerOf(existing, c.keyword, owners, String((c.ladder || {}).supporting || '').split(',').map(x => x.trim()).filter(Boolean), String((c.ladder || {}).country || '') || marketPC) : null;
    if (takenBy) existing = '';
    const planned = c.ladder && !isTrue(c.ladder.page_exists) ? String(c.ladder.target_url || '').trim() : '';
    return { ...c, existing_url: /^https?:\/\//i.test(existing) ? existing : '', planned_url: /^https?:\/\//i.test(planned) ? planned : '', ladder_id: (c.log && c.log.ladder_id) || (c.ladder && c.ladder.ladder_id) || '',
      // client reports 2026-11-16 (INV1 F4): the page as it was written (slug, <title>, H1 of the delivered page), '' on older rows
      planned_slug: String((c.log && c.log.planned_slug) || '').trim(), planned_title: String((c.log && c.log.planned_title) || '').trim(), planned_h1: String((c.log && c.log.planned_h1) || '').trim(),
      ...(takenBy ? { address_taken: { url: String(takenBy.url || ''), keyword: String(takenBy.keyword || '') } } : {}),
      qa_failed: !!(c.log && String(c.log.status || '') === 'not_ready') };
  }).sort((a, b) => String(b.written_at).localeCompare(String(a.written_at))).slice(0, CONFIG.max_candidates_per_site);
  // URLs that already belong to other pages of the site (published pages, pages that existed before) are never claimed by a new page
  const known = [...new Set([...L.flatMap(r => [r.published_url, r.existing_page_url]), ...LD.filter(l => l.status === 'published' || isTrue(l.page_exists)).map(l => l.target_url)].map(u => String(u || '').trim()).filter(u => /^https?:\/\//i.test(u)))];
  out.push({ json: { site_idx: idx, site_id: s.site_id, domain: d, sitemap_url: SM.siteUrl(modelFor(s.site_id, d), '/sitemap.xml'), candidates: list, known, owners, detect: list.length > 0 } });
});
return out.length ? out : [{ json: { skip: true, reason: 'no tracked site to read a sitemap for', sites: plan.length } }];
