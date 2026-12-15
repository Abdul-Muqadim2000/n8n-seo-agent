// RP Ops Alert (rank protection, CONTRACTS.md C5.9 D0, package E3): our own clean reading disagrees with Search Console's figure for a protected
// search (hold_reason our_check_disagrees). That is our measurement, never the client's page, so it goes to the people who run the platform as an
// ops alert: ONE per website per week (stable key rank-d0|<site_id>|<Monday of the week>; a key already on record this week is not written again,
// so a second run of the week never re-arms it), recorded in seo_ops_alerts as pending and delivered by the same retry sweep every scheduled
// workflow runs (Alert Retry Plan (Site), after this run's ledger settle). RP on only, never while killed: shadow writes no alert row (G2).
const S = (v) => (v == null ? '' : String(v)).trim();
const now = new Date(); const iso = now.toISOString();
const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);
let prior = null; try { prior = $('Load Ops Alerts (RP)').all().map(i => i.json).filter(r => r && typeof r === 'object'); } catch (e) { prior = null; }
// an unreadable alert table: nothing is written (a second copy of the alert is worse than none; the state row already carries the reason)
if (prior == null || prior.some(r => r.error)) return [{ json: { skip: true, reason: 'the ops alert table could not be read' } }];
const have = new Set(prior.map(r => S(r.alert_key)));
const rows = [];
for (const s of $('RP State').all().map(i => i.json)) {
  if (!s || !s.rp || !s.visible || s.killed || !(s.d0 || []).length) continue;
  const key = 'rank-d0|' + S(s.site_id) + '|' + monday;
  if (have.has(key)) continue; have.add(key);
  const list = s.d0.slice(0, 5).map(d => '"' + S(d.keyword) + '" (Search Console about ' + (d.g_position == null ? '?' : d.g_position) + ', our check ' + (Number(d.site_position) > 0 ? '#' + d.site_position : 'not found') + ')').join('; ');
  rows.push({ json: { alert_key: key, workflow: 'SEO Agent — Site Tracker', node: 'RP State · ' + S(s.domain),
    message: 'Rank protection: our own clean reading disagrees with Search Console for ' + s.d0.length + ' protected search' + (s.d0.length === 1 ? '' : 'es') + ' on ' + S(s.domain) + ': ' + list + (s.d0.length > 5 ? ' and ' + (s.d0.length - 5) + ' more' : '') + '. The client sees the Search Console figure; check our reading (D0).',
    execution_id: S($execution.id), execution_url: '', mode: 'rank_protect', severity: 'high', first_seen_at: iso, last_seen_at: iso, count: 1,
    channels: 'data_table', delivered: 'pending', notes: 'one per website per week (week of ' + monday + ')', attempts: 0, last_attempt_at: '', next_attempt_at: iso, attempt_log: '' } });
}
return rows.length ? rows : [{ json: { skip: true, reason: 'no protected search where our check disagrees with Search Console' } }];
