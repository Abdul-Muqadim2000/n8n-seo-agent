// F-TRK (review M3): rank protection is isolated: a failure here is one explicit "not read this week" item, never a failed run
try {
// Keyword State Rows (rank protection, CONTRACTS.md C6.1): the rows RP State says CHANGED, with exactly the columns of seo_keyword_state (the upsert
// auto-maps every input field) and each value in its column's type: a number column never gets '' (an unchanged row the kit kept carries '' for
// an empty number) and a boolean column gets true / false. Shadow and on both write; off and killed sites have no rows.
const TYPES = [["key", "string"], ["site_id", "string"], ["domain", "string"], ["keyword", "string"], ["location_code", "number"], ["ladder_id", "string"], ["rung", "number"], ["target_url", "string"], ["holder_url", "string"], ["site_url", "string"], ["displaced", "boolean"], ["earned", "boolean"], ["state", "string"], ["state_since", "string"], ["prev_state", "string"], ["hold_reason", "string"], ["episode", "string"], ["episode_at", "string"], ["band", "string"], ["baseline", "number"], ["baseline_src", "string"], ["site_position", "number"], ["target_position", "number"], ["g_position", "number"], ["g_impressions", "number"], ["g_days", "number"], ["g_prev_position", "number"], ["g_prev_impressions", "number"], ["share", "number"], ["share_prev", "number"], ["diagnosis", "string"], ["diagnosis_sure", "string"], ["diagnosis_json", "string"], ["choices_json", "string"], ["incident", "string"], ["tier", "number"], ["action", "string"], ["action_at", "string"], ["action_ref", "string"], ["outcome", "string"], ["outcome_at", "string"], ["attempts", "number"], ["events_json", "string"], ["basis_json", "string"], ["mode", "string"], ["updated_at", "string"]];
const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const bool = (v) => v === true || /^(true|1|yes)$/i.test(String(v == null ? '' : v).trim());
const rows = [];
for (const s of $('RP State').all().map(i => i.json)) {
  if (!s || !s.rp || s.killed) continue;
  for (const r of (s.rows || [])) { if (!r || !r.key) continue; const o = {};
    for (const [c, t] of TYPES) { const v = r[c]; o[c] = t === 'number' ? num(v) : t === 'boolean' ? bool(v) : (v == null ? '' : String(v)); }
    rows.push({ json: o }); }
}
return rows.length ? rows : [{ json: { skip: true, reason: 'no rank protection state changed this run' } }];
} catch (__rpErr) {
  const __m = String((__rpErr && (__rpErr.message || __rpErr)) || 'unknown error').slice(0, 300);
  return [{ json: { skip: true, rp_error: __m, rp_node: "Keyword State Rows", reason: 'rank protection was not read this week: ' + "Keyword State Rows" + ' failed (' + __m + ')' } }];
}
