// B3 (launch gaps 2026-12-16): the competitors' linking sites as seo_competitor_links rows, exactly the table's columns (a Data Table upsert
// maps every input field), one item per row; nothing to save -> one skip item.
const COLS = ["site_id", "domain", "competitor", "ref_domain", "source_url", "source_title", "target_url", "anchor", "rank", "page_rank", "spam_score", "dofollow", "rel", "first_seen", "method", "method_why", "links_to_us", "shared_n", "competitors", "source", "seen_at", "read_at", "new_at"];
const out = [];
for (const s of $('Comp Links').all().map(i => i.json)) for (const r of s.rows || []) out.push({ json: Object.fromEntries(COLS.map(c => [c, r[c] === undefined ? '' : r[c]])) });
return out.length ? out : [{ json: { skip: true } }];
