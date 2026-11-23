// ---- the rows a published page leaves (v4.8, PIPELINE_FEATURE_SPEC §6.5). ONE copy, inlined by the build into Publish Check ("I published a
// page", main workflow) and Detect Published (Site Tracker, publish detection), so a reported page and a detected page are stored identically.
//   log_row    seo_content_log, upsert by site_id + keyword, exactly the table columns: the written page's row (source, page type, rung, ladder,
//              request id and start date kept) with status published, the live URL and now; without a written row, a new one (source ladder / manual)
//   ladder_row seo_ladders, update by ladder_id + keyword: status published, target_url = the live URL, page_exists true (null when no ladder row)
// INVARIANTS rule 4 (2026-10-15, state_lint.py): `o.live` is what PROVED the page is there, and the builder refuses to advance the state
// without it. *Detect Published* only ever called this for a page that had answered 200 (or that the site's own sitemap declares), but
// *Publish Check* called it unconditionally: an owner clicking "I published a page" for a URL that answered 404 still got
// `status: 'published'`, a `published_url` and `page_exists: true` written into seo_content_log and seo_ladders -- while the very same run
// told them, in words, that the page could not be fetched. Every reader of those two tables (the ladder plan, the Rank Tracker, the Content
// Cadence's pile-up guard, the Site Tracker, the app) then treated a page nobody could reach as live. A record says a thing exists only
// when the thing exists.
// Without the proof the row keeps the state it already had, records no URL and no date -- there is nothing to claim -- and the ladder row is
// left alone entirely rather than being moved backwards. The run still answers the owner (the page could not be fetched; the Site Tracker
// looks again on Monday), and Monday's publish detection, which does prove it, is what closes the row.
// o: { site_id, domain, keyword, url, live (what proved the page is there), log (content-log row or null), ladder (ladder row or null), request_id, now (ISO),
//      owners (optional: [{ url, keyword, supporting?, ladder_id? }], the addresses other searches of the site hold; needs LRU inlined),
//      improves (CR23: the page this one improves, SP.improvesOf(log, ladder); '' = a new page), moved_here (CR23: that page answers with a
//      permanent redirect to `url`), title / h1 (CR23: the live page's own <title> and main heading, read by whoever proved it live),
//      consolidate (CR23: [{ from, to, kind: 'copy' | 'same_search' }] other pages of the site for this search, found at publish time),
//      known (CR23 D12: the site's pages, addresses or { url, title }, to tell a "-2" / "-copy" / "-old" copy address; needs LRU) }
// CR23 D12 (production 2026-11-23, devaicon.com ladder row 53, publish check 17668): a copy address of another page of the site never becomes a
// ladder row's target. The row keeps its target, status and page_exists; it gets the consolidate step copy -> original; the content log still
// records where the page went live (that is what happened).
// CR23 (build section 203, production 2026-11-18 exec 15695, techand.ai ladder row 50): a publish never silently overwrites what the row knew
// about the page it improves. The row's `improves_url` is kept (set at plan / run time; filled here only when it was empty and the page
// improves one); when the improvement went live at ANOTHER address (accepted: the owner confirmed it, or the old address redirects there),
// target_url follows the live page, `moved_from` names the old one and `consolidate_json` carries the step ({ from, to, kind
// 'improved_elsewhere', raised_at, done_at: when we saw the permanent redirect }), and the content-log row records the page it improved
// (existing_page_url), so Index coverage and the app's "Steps on your website" pair the two addresses from structured fields, not prose.
// The content-log row also keeps the live page's own title and heading (published_title / published_h1): every later duplicate check can
// then compare a search with OUR page the day it went live, not a week later when the sitemap read gives it a title.
function publishedRows(o) {
  const log = o.log || null, ladder = o.ladder || null, now = o.now;
  const live = o.live === true;
  const s0 = (v) => String(v == null ? '' : v).trim();
  const ukey = (u) => s0(u).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const improves = /^https?:\/\//i.test(s0(o.improves)) ? s0(o.improves) : '';
  const elsewhere = !!improves && ukey(improves) !== ukey(o.url);
  // our own rung page reported again at its own address is not an improvement of an older page (no record of one: Index coverage would read
  // it as "improved" and move our new page out of its lane); the same page published at ANOTHER address still is a move
  const ownAgain = !elsewhere && !!ladder && s0(ladder.status).toLowerCase() === 'published' && !s0((log || {}).existing_page_url) && !s0(ladder.improves_url) && ukey(ladder.target_url) === ukey(improves);
  const recImp = ownAgain ? '' : improves;
  const log_row = { site_id: o.site_id, domain: o.domain, keyword: o.keyword, source: (log || {}).source || (ladder ? 'ladder' : 'manual'), page_type: (log || {}).page_type || (ladder ? (ladder.page_type || '') : ''), existing_page_url: (log || {}).existing_page_url || recImp || '', rung: Number((log || ladder || {}).rung) || 0,
    ladder_id: (log || ladder || {}).ladder_id || '', request_id: (log || {}).request_id || o.request_id || '', started_at: (log || {}).started_at || now,
    status: live ? 'published' : ((log || {}).status || 'reported'),
    published_url: live ? o.url : ((log || {}).published_url || ''),
    published_at: live ? now : ((log || {}).published_at || ''),
    week: live ? now.slice(0, 10) : ((log || {}).week || now.slice(0, 10)),
    published_title: live ? (s0(o.title).slice(0, 300) || s0((log || {}).published_title)) : s0((log || {}).published_title),
    published_h1: live ? (s0(o.h1).slice(0, 300) || s0((log || {}).published_h1)) : s0((log || {}).published_h1) };
  // the ladder row's structured knowledge, always written whole (the update node sets every column it names: a field left out would be blanked)
  const consolidateOf = () => {
    let list = []; try { const j = JSON.parse(s0((ladder || {}).consolidate_json) || '[]'); if (Array.isArray(j)) list = j.filter(x => x && typeof x === 'object' && s0(x.from) && s0(x.to)); } catch (e) { list = []; }
    const add = (from, to, kind, done) => { if (!s0(from) || !s0(to) || ukey(from) === ukey(to)) return; const was = list.find(x => ukey(x.from) === ukey(from) && ukey(x.to) === ukey(to));
      if (was) { if (done && !s0(was.done_at)) was.done_at = now; return; }
      list.push({ from: s0(from), to: s0(to), kind, raised_at: now, done_at: done ? now : '' }); };
    if (live && copyOrig) add(o.url, copyOrig, 'copy', false);
    else if (live && elsewhere) add(improves, o.url, 'improved_elsewhere', o.moved_here === true);
    if (live) for (const c of (Array.isArray(o.consolidate) ? o.consolidate : [])) if (c && ['copy', 'same_search'].includes(s0(c.kind))) add(c.from, c.to, s0(c.kind), false);
    return JSON.stringify(list.slice(-12));
  };
  const copyOrig = (live && ladder && typeof LRU !== 'undefined')
    ? LRU.copyOf(o.url, [...(Array.isArray(o.known) ? o.known : []), ...(Array.isArray(o.owners) ? o.owners : []).map(x => x && x.url), (ladder || {}).target_url, improves].filter(Boolean)) : '';
  const known = () => ({ improves_url: s0((ladder || {}).improves_url) || recImp,
    moved_from: (live && elsewhere && !copyOrig) ? improves : s0((ladder || {}).moved_from), consolidate_json: consolidateOf() });
  // LADDER PACKAGE (2026-11-09, rule 1 at publish time, v5/code/_ladder_rules.js): a rung row is never moved onto an address that another search
  // of this website already holds (o.owners: the published / existing ladder pages and the published content-log pages). Production
  // 2026-10-29: three rungs of techand.ai's ERP ladder came to point at one blog address; every later write and check then treated three
  // searches as one page. The content-log row still records where the page went live (that is what happened); the ladder row keeps its own
  // address and the conflict is said (`url_conflict`), so the ladder and the Rank Tracker never call two searches one page.
  const conflict = (ladder && live && Array.isArray(o.owners) && typeof LRU !== 'undefined')
    ? LRU.ownerOf(o.url, ladder.keyword, o.owners, String(ladder.supporting || '').split(',').map(x => x.trim()).filter(Boolean)) : null;
  const url_conflict = conflict ? { url: o.url, keyword: String(conflict.keyword || ''), ladder_id: String(conflict.ladder_id || ''),
    text: o.url.replace(/^https?:\/\/[^\/]+/i, '') + ' is already the page for "' + String(conflict.keyword || '') + '": one search, one page, so the ladder page for "' + String(ladder.keyword || '') + '" ' + ((log && typeof LRU !== 'undefined' && LRU.urlKey(log.existing_page_url) === LRU.urlKey(o.url)) ? 'is recorded as part of that page (merged), not as a second page' : 'was not moved to it') } : null;
  // a page run that DELIBERATELY refreshed that page (its content-log row names it as the page it improves: the client's "Improve the existing
  // page") joins it: the rung is `merged` into that page, never a second rung published on it; anything else leaves the rung where it was
  const deliberate = !!conflict && !!log && typeof LRU !== 'undefined' && LRU.urlKey(log.existing_page_url) !== '' && LRU.urlKey(log.existing_page_url) === LRU.urlKey(o.url);
  const ladder_row = (ladder && live && copyOrig) ? { ladder_id: ladder.ladder_id, keyword: ladder.keyword, status: s0(ladder.status) || 'planned', target_url: s0(ladder.target_url),
      page_exists: ladder.page_exists === true || ladder.page_exists === 'true', ...known() }
    : ((ladder && live) && !conflict) ? { ladder_id: ladder.ladder_id, keyword: ladder.keyword, status: 'published', target_url: o.url, page_exists: true, ...known() }
    : (ladder && live && deliberate) ? { ladder_id: ladder.ladder_id, keyword: ladder.keyword, status: 'merged', target_url: o.url, page_exists: true, ...known() } : null;
  return { log_row, ladder_row, live, url_conflict, copy_of: copyOrig || '', not_live_reason: live ? '' : 'nothing confirmed the page is there, so no row says it is' };
}
