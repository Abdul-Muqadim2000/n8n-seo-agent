// RP C1.1 (rank protection, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C1.1; every site): ONE ops alert per ladder whose rungs have no
// usable location_code (Tracker Plan `no_market_pages`), key `rank-nomarket|<ladder_id>`. The open alerts are read first (Load No Market Alerts):
// an alert already stored is never written again, so its delivery is not re-armed every week; when the alerts could not be read nothing is
// written (an unread table must not re-arm a delivered alert either). Columns are seo_ops_alerts' (OPS_ALERTS_COLS) except `delivered`, which only a sender writes (INVARIANTS rule 4); with nothing to
// write the item is { skip: true } and the IF passes it by.
const S = (v) => String(v == null ? '' : v).trim();
let plan = [];
try { plan = $('Tracker Plan').all().map(i => i.json || {}); } catch (e) { plan = []; }
const pages = ((plan[0] || {}).no_market_pages) || [];
if (!pages.length) return [{ json: { skip: true, reason: 'every ladder page has a market' } }];
let alerts = null;
try { alerts = $('Load No Market Alerts (Tracker)').all().map(i => i.json || {}); } catch (e) { alerts = null; }
if (!alerts || alerts.some(a => a && a.error)) return [{ json: { skip: true, reason: 'the open alerts could not be read, so no alert is written (it would re-arm one already sent)' } }];
const have = new Set(alerts.map(a => S(a.alert_key)).filter(Boolean));
const byLadder = new Map();
for (const p of pages) { const id = S(p.ladder_id); if (!id) continue; if (!byLadder.has(id)) byLadder.set(id, []); byLadder.get(id).push(p); }
const now = new Date().toISOString();
const rows = [];
for (const [id, ps] of byLadder) {
  const key = ('rank-nomarket|' + id).slice(0, 200);
  if (have.has(key)) continue;
  rows.push({ alert_key: key, workflow: 'SEO Agent — Rank Tracker', node: 'Tracker Plan',
    message: ('Rank Tracker: ' + ps.length + ' page' + (ps.length === 1 ? '' : 's') + ' of the ladder "' + S(ps[0].head_keyword) + '" (' + S(ps[0].domain) + ', ' + id + ') '
      + (ps.length === 1 ? 'has' : 'have') + ' no market (location_code) stored, so no position is bought for ' + (ps.length === 1 ? 'it' : 'them') + ': '
      + ps.slice(0, 8).map(p => '"' + S(p.keyword) + '"').join(', ') + (ps.length > 8 ? ' and ' + (ps.length - 8) + ' more' : '')
      + '. Re-plan the ladder with its country, or set location_code on its seo_ladders rows.').slice(0, 1500),
    execution_id: S($execution && $execution.id), execution_url: '', mode: S(($execution && $execution.mode) || 'trigger'), severity: 'high', first_seen_at: now, last_seen_at: now, count: 1,
    channels: 'data_table', notes: 'RP C1.1 no market', attempts: 0, last_attempt_at: '', next_attempt_at: now, attempt_log: '' });
}
return rows.length ? rows.map(j => ({ json: j })) : [{ json: { skip: true, reason: 'every ladder with no market already has its alert' } }];
