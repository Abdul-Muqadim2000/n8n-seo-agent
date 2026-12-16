/*__RANK_STATE__*/
/*__SERP_URL__*/
/*__RP_TRACKER__*/
// RP Carry Parse (2026-12-16): what the free task_get answered for each carried task. Ready: the reading, stored under its ORIGINAL key and
// posted date (the day it was paid for), src queue, so it is clean history like any other. Failed by the queue: a failed row (same key), and
// the normal gap rule applies from now. Still queued: nothing is written, it is carried again next run. Older than RPT.CONFIG.carry_days:
// `expired`, a failed row. Every row is exactly READINGS_COLS; nothing to write -> { skip: true }.
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}); } catch (e) { return []; } };
const now = new Date().toISOString();
const plan = all('RP Carry Plan');
const stored = all('Load RP Readings (Tracker)').filter(r => r && r.key && !r.error);
const byKey = new Map(stored.map(r => [String(r.key), r]));
const carried = plan.filter(p => p && p.carried && p.task_id);
const answers = all('RP Carry Get');
const cleanBefore = (q, at) => stored.filter(r => (r.clean === true || String(r.clean) === 'true') && String(r.checked_at) < String(at)
  && RST.stateKey(r.site_id, r.keyword, r.location_code) === RST.stateKey(q.site_id, q.keyword, q.location_code))
  .sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)))[0] || null;
const rows = [];
carried.forEach((p, i) => { const row = byKey.get(String(p.key)); if (!row) return;
  const r = RPT.collectRound([{ task_id: p.task_id }], [answers[i]]);
  const q = RPT.qOfRow(row);
  if (r.ready.length) { const at = String(row.checked_at);
    // F-TRK (review M3): an answer that cannot be read stays carried (nothing written: collected again next run, for free), never a failed run
    let x = null; try { x = RPT.reading(q, SU.fixAnswer(r.ready[0].answer), { fixItems: SU.fixItems, isRedirect: SU.isRedirect, now, at, lastClean: cleanBefore(q, at) }); } catch (e) { x = null; }
    if (x) rows.push({ ...x, key: String(row.key) }); return; }
  if (r.failed.length) rows.push({ ...RPT.failedRow(q, 'failed: ' + r.failed[0].why + ' (carried task ' + p.task_id + ')', String(row.checked_at)), key: String(row.key) }); });
for (const k of ((plan[0] || {}).expired || [])) { const row = byKey.get(String(k)); if (!row) continue;
  rows.push({ ...RPT.failedRow(RPT.qOfRow(row), 'expired: the queue had not returned task ' + RPT.taskIdOf(row.failed) + ' within ' + RPT.CONFIG.carry_days + ' days', String(row.checked_at)), key: String(row.key) }); }
return rows.length ? rows.map(j => ({ json: j })) : [{ json: { skip: true, reason: 'nothing carried came back yet' } }];
