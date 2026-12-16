/*__RANK_STATE__*/
/*__RP_TRACKER__*/
// RP Carry Plan (rank protection E2 follow-up, 2026-12-16): before any clean reading is bought, the tasks an earlier run paid for that the
// queue had not returned (seo_rank_readings rows `not_ready: ... task <id> ...`) are collected for free. One item per task posted within
// RPT.CONFIG.carry_days (a free task_get, RP Carry Get); older ones are expired by RP Carry Parse (a failed row, then the normal gap rule).
// Only sites whose rank protection writes (shadow / on); a killed switch or an unread kill row collects nothing (fails closed).
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}); } catch (e) { return null; } };
const c = RPT.carryPlan((all('Load RP Readings (Tracker)') || []).filter(r => r && r.key && !r.error),
  { protect: all('Load Rank Protect (Tracker)'), kill: all('Load RP Kill (Tracker)'), now: new Date().toISOString() });
const expired = c.expired.map(r => r.key);
if (!c.live.length) return [{ json: { skip: true, reason: c.killed ? 'rank protection is stopped (kill switch, or it could not be read): nothing carried is collected'
  : 'no clean reading is waiting in the queue from an earlier run', expired } }];
return c.live.map(x => ({ json: { task_id: x.task_id, key: x.row.key, carried: true, expired } }));
