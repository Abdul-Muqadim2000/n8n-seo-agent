/*__OPS_ALERT__*/
// RP Ops Alert (rank protection, CONTRACTS.md C5.9 D0, package E3): our own clean reading disagrees with Search Console's figure for a protected
// search (hold_reason our_check_disagrees / diagnosis D0). That is our measurement, never the client's page, so it goes to the people who run the
// platform as an ops alert: ONE per website per week. The row is planned by OA.plan (the one alert row rule: stable key per website, counted,
// pending, booked for the retry sweep every scheduled workflow runs), and a website whose row was already seen since this week's Monday is not
// written again, so a second run of the week never re-arms it. RP on only, never while killed: shadow writes no alert row (G2).
const S = (v) => (v == null ? '' : String(v)).trim();
const now = new Date();
const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);
let prior = null; try { prior = $('Load Ops Alerts (RP)').all().map(i => i.json).filter(r => r && typeof r === 'object'); } catch (e) { prior = null; }
// an unreadable alert table: nothing is written (a second copy of the alert is worse than none; the state row already carries the reason)
if (prior == null || prior.some(r => r.error)) return [{ json: { skip: true, reason: 'the ops alert table could not be read' } }];
prior = prior.filter(r => r.alert_key);
const rows = [];
for (const s of $('RP State').all().map(i => i.json)) {
  if (!s || !s.rp || !s.visible || s.killed || !(s.d0 || []).length) continue;
  const list = s.d0.slice(0, 5).map(d => '"' + S(d.keyword) + '" (Search Console about ' + (d.g_position == null || d.g_position === '' ? '?' : d.g_position) + ', our check '
    + (Number(d.site_position) > 0 ? '#' + d.site_position : 'not found') + ')').join('; ');
  // the first 160 characters (OA.keyOf) name only the website, so the key is the same every week: one row per website, counted
  const alert = { workflow: 'SEO Agent — Site Tracker', node: 'RP State · ' + S(s.domain), mode: 'rank_protect', execution_id: S($execution.id), execution_url: '',
    message: 'Rank protection on ' + S(s.domain) + ': our own clean position reading disagrees with the figure Google reports for protected searches. This is our measurement to check, not the client\'s page. Searches: ' + list + (s.d0.length > 5 ? ' and ' + (s.d0.length - 5) + ' more' : '') + '.',
    subject: '[high] ' + S(s.domain) + ': rank protection reading disagrees with Search Console' };
  const key = OA.keyOf(alert);
  const seen = prior.find(r => S(r.alert_key) === key && S(r.last_seen_at).slice(0, 10) >= monday);
  if (seen || rows.some(r => r.alert_key === key)) continue;
  const p = OA.plan(alert, prior, { webhook_url: '', email_to: '' });
  rows.push({ ...p.row, severity: 'high', notes: (S(p.row.notes) + '; one per website per week (week of ' + monday + ')').slice(0, 500) });
}
return rows.length ? rows.map(r => ({ json: r })) : [{ json: { skip: true, reason: 'no protected search where our check disagrees with Search Console' } }];
