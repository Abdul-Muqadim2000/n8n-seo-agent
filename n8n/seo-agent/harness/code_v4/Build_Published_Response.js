// API answer for mode "published" (POSTed to callback_url): the publish check, the link suggestions and the stored state.
const p = $input.first().json;
return [{ json: { status: 'completed', stage: 'published', request_id: p.request_id || null, domain: p.domain, keyword: p.keyword, published_url: p.published_url, live: p.live,
  // 2026-10-27: whether the page was recorded as published, and if not why (the live page did not match the draft, the update was not
  // live, the address belongs to another keyword); `confirmable` = the owner may re-send with confirm_mismatch: true
  recorded: p.recorded_live === true, verified: p.verified === true, verify: p.verify || null, verify_message: p.verify_message || '', verify_missing: p.verify_missing || [], verify_note: p.verify_note || '', verify_evidence: p.verify_evidence || null, confirmable: p.confirmable === true, confirmed: p.confirmed === true, content_request_id: p.content_request_id || '',
  http_status: p.http_status, fetch_error: p.fetch_error || null, checks: p.checks, images: p.images || null, page_signals: p.page_signals || null, passed: p.passed, failed: p.failed, link_from: p.link_from,
  // CR23 (build section 203, PLAN D4 / D5 / D9 / D12): the page this draft improves, other pages of the site for the same search (with the kept
  // page), the structured consolidation steps, a copy address, a page that no longer targets its own search, what the duplicate check read,
  // and the ladder row's structured knowledge as stored (the app's Steps on your website read these, never prose)
  improves_url: p.improves_url || '', same_search: Array.isArray(p.same_search) ? p.same_search : [], consolidate: Array.isArray(p.consolidate) ? p.consolidate : [], copy_of: p.copy_of || '',
  owner_lost: p.owner_lost || null, duplicate_check: p.duplicate_check || null,
  ladder: p.ladder_row ? { ladder_id: p.ladder_row.ladder_id, keyword: p.ladder_row.keyword, status: p.ladder_row.status, target_url: p.ladder_row.target_url, improves_url: p.ladder_row.improves_url || '', moved_from: p.ladder_row.moved_from || '', consolidate_json: p.ladder_row.consolidate_json || '[]' } : null,
  page: { title: p.page_title, h1: p.page_h1, meta_description: p.page_meta_description, canonical: p.canonical, jsonld_blocks: p.jsonld_blocks, words: p.words }, ladder_found: p.ladder_found, log_found: p.log_found, stored: p.stored, store_error: p.store_error, summary: p.summary, callback_url: p.callback_url } }];
