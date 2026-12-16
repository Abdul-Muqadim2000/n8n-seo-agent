// F-TRK (review M3): rank protection is isolated: a failure here is one explicit "not read this week" item, never a failed run
try {
// RP Outcome (Tracker) (rank protection fix F-TRK, 2026-12-16, engine review M3): the end of the Rank Tracker's rank protection chain, which
// runs AFTER the weekly report, the callback and the ledger settle (G2: nothing of the chain can hold them up or fail them). Every RP Code node
// is isolated (rp_guard.py): a failure there is one explicit item { skip, rp_error, rp_node } and the chain goes on to here as "not read this
// week". Never silent: each failure of this run becomes ONE ops alert row (seo_ops_alerts, the platform's own people, never the client), key
// rank-protect-failed|rank-tracker|<week's Monday>, counted when it happens again that week and booked for the retry sweep every scheduled run
// makes. Columns are seo_ops_alerts' except `delivered` (only a sender writes it, INVARIANTS rule 4). No failure -> { skip: true }.
// An unreadable alert table does not silence a failure: the row is written as a first sighting.
const S = (v) => (v == null ? '' : String(v)).trim();
const NODES = ["RP Carry Plan", "RP Carry Parse", "RP Read Plan", "RP Read Tasks Retry Plan", "RP Read Tasks Answers", "RP Read Collect", "RP Read Parse", "RP Check (1)", "RP Check (2)", "RP Check (3)", "RP Check (4)", "RP Check (5)", "RP Check (6)", "RP Check (7)", "RP Check (8)", "RP Check (9)", "RP Check (10)", "RP Check (11)", "RP Check (12)", "RP Check (13)", "RP Check (14)", "RP Check (15)", "RP Check (16)", "RP Check (17)", "RP Check (18)", "RP Check (19)", "RP Check (20)"];
const fails = [];
for (const n of NODES) {
  let items = null; try { items = $(n).all().map(i => (i && i.json) || {}); } catch (e) { items = null; }   // a node that did not run
  if (!items) continue;
  for (const j of items) {
    // the isolation item; or the second net's { error } (a failure the try could not catch: n8n's own error item has no other field)
    const why = S(j.rp_error) || (j.error && Object.keys(j).length === 1 ? S((j.error && (j.error.message || j.error)) || 'unknown error') : '');
    if (why && !fails.some(f => f.node === n)) fails.push({ node: n, why: why.slice(0, 300) });
  }
}
if (!fails.length) return [{ json: { skip: true, reason: 'rank protection ran without a failure' } }];
const now = new Date();
const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);
const key = 'rank-protect-failed|rank-tracker|' + monday;
let prior = null; try { prior = $('Load RP Alerts (Tracker)').all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error); } catch (e) { prior = null; }
const seen = (prior || []).find(r => S(r.alert_key) === key) || null;
const at = now.toISOString();
const msg = ('Rank Tracker: rank protection was not read this week (the weekly report, the callback and the cost settle went out without it). '
  + fails.map(f => f.node + ': ' + f.why).join('; ')).slice(0, 1500);
return [{ json: { alert_key: key, workflow: 'SEO Agent — Rank Tracker', node: fails[0].node, message: msg, execution_id: S($execution && $execution.id), execution_url: '',
  mode: 'rank_protect', severity: 'high', first_seen_at: seen ? S(seen.first_seen_at) || at : at, last_seen_at: at, count: seen ? (Number(seen.count) || 0) + 1 : 1,
  channels: 'data_table', notes: ('F-TRK M3: rank protection failure, one row per week (week of ' + monday + ')').slice(0, 500), attempts: seen ? (Number(seen.attempts) || 0) : 0,
  last_attempt_at: seen ? S(seen.last_attempt_at) : '', next_attempt_at: at, attempt_log: seen ? S(seen.attempt_log) : '' } }];
} catch (__rpErr) {
  const __m = String((__rpErr && (__rpErr.message || __rpErr)) || 'unknown error').slice(0, 300);
  try {
    const __now = new Date(); const __at = __now.toISOString();
    const __mon = new Date(Date.UTC(__now.getUTCFullYear(), __now.getUTCMonth(), __now.getUTCDate() - ((__now.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);
    let __ex = ''; try { __ex = String($execution.id); } catch (e) {}
    return [{ json: { alert_key: 'rank-protect-failed|rank-tracker|' + __mon, workflow: "SEO Agent — Rank Tracker", node: "RP Outcome (Tracker)",
      message: ("SEO Agent — Rank Tracker: rank protection may have failed this week and its alert could not be prepared (RP Outcome (Tracker) failed: " + __m + ').').slice(0, 1500),
      execution_id: __ex, execution_url: '', mode: 'rank_protect', severity: 'high', first_seen_at: __at, last_seen_at: __at, count: 1, channels: 'data_table',
      notes: 'fix-kit2 L-5: the alert node itself failed; this row says so', attempts: 0, last_attempt_at: '', next_attempt_at: __at, attempt_log: '' } }];
  } catch (__e3) {}
  return [{ json: { skip: true, rp_error: __m, rp_node: "RP Outcome (Tracker)", reason: 'rank protection was not read this week: ' + "RP Outcome (Tracker)" + ' failed (' + __m + ')' } }];
}
