// R3-P4 (contract 12): this week's scorecard row (seo_backlink_scorecard, upsert by site + week) (exact columns)
const COLS = ["site_id", "domain", "week", "real_domains", "linked_pages_impressions", "links_won", "named_rate", "created_at"];
const rows = $('LB Rows').all().flatMap(i => i.json.scorecard_rows || []).map(r => Object.fromEntries(COLS.map(c => [c, r[c] === undefined ? null : r[c]]))).filter(r => String(r.site_id ?? '').trim() !== '' && String(r.week ?? '').trim() !== '');
return rows.length ? rows.map(r => ({ json: r })) : [{ json: { skip: true } }];