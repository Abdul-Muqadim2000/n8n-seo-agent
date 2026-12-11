// R3-P6: the month's link asset rows (seo_data_reports, upsert by key), exact columns; the app's own columns (approved_at, approved_by,
// published_url, cms_json) are never written here, so a re-run of a draft never touches a person's decision.
const COLS = ["key", "site_id", "domain", "kind", "month", "status", "reason_code", "reason_text", "title", "datasets_json", "figures_json", "method_text", "page_md", "press_summary", "pitches_json", "prospects_json", "tool_json", "gate_json", "run_id", "created_at", "updated_at"];
const rows = $('Assets Rows').all().flatMap(i => i.json.report_rows || []).filter(r => String(r.key ?? '').trim() !== '' && String(r.site_id ?? '').trim() !== '').map(r => Object.fromEntries(COLS.map(c => [c, r[c] === undefined ? null : r[c]])));
return rows.length ? rows.map(j => ({ json: j })) : [{ json: { skip: true } }];
