// F-TRK (review M3): rank protection is isolated: a failure here is one explicit "not read this week" item, never a failed run
try {
// ---- the ops alert and its channels (D25b, 2026-10-12, system review FIX_PLAN.md) ----
// The Error Handler had a single channel: *Email Ops*. On 2026-10-10 and again on 2026-10-12 it failed with a connection error (the Console
// Alerts watcher triggers the handler), so a failed run told nobody. Now every alert is **recorded first** in the Data Table
// seo_ops_alerts - the record of last resort, which survives both channels being down - and then sent to two independent channels: a webhook
// (SEO_ALERT_WEBHOOK_URL: Slack, Teams or anything that takes a POST; no SMTP involved) and the e-mail. Repeats of the same failure within
// OA.DEDUPE_MINUTES are recorded (count + 1) but not re-sent, so one broken credential cannot flood either channel. An unset channel is
// simply skipped, and neither channel can fail the run.
const OA = (() => {
  const DEDUPE_MINUTES = 30;
  // B-A7 (2026-10-15): the moment a first attempt may be re-tried if nothing records a delivery. It must equal AR.RETRY_MINUTES — the
  // sweep (v5/code/_alert_retry.js) is what acts on it — and build section 64 fails if the two ever drift apart.
  const RETRY_MINUTES = 30;
  const S = (v) => String(v == null ? '' : v).trim();
  const n0 = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  // the identity of a failure: the workflow, the node and the message with numbers, ids and quoted values removed, so "timeout after 30012ms"
  // and "timeout after 31004ms" at the same node are one alert
  // R79 (2026-10-16, re-rating C-3): the slice used to keep a trailing space when the 160th character was one, so row 4 was stored under a
  // 207-character key ending in a space while every reader trimmed it to 206 — the retry's update matched no row and the alert was re-sent to
  // Slack on every run of every monitor (14 posts on 2026-10-15). The key is trimmed after the slice: ONE normal form, built here only.
  const keyOf = (a) => [S(a.workflow) || 'unknown workflow', S(a.node) || 'unknown node',
    S(a.message).toLowerCase().replace(/\d[\d.,:]*/g, '#').replace(/["'`][^"'`]*["'`]/g, '"x"').replace(/\s+/g, ' ').slice(0, 160).trim()].join(' | ');
  // R79: a stored row is matched on the normal form (trimmed), but it is WRITTEN BACK under the key it is stored with, byte for byte — rows
  // written before the trim (row 4) keep their trailing space, and a Data Table update / upsert filters on exact equality. Normalise on
  // read, write back the identity: no migration of the stored keys is needed, and no second row is ever created beside an old one.
  const storedKey = (r) => String(r == null || r.alert_key == null ? '' : r.alert_key);
  const severityOf = (a) => /credential|unauthor|forbidden|payment|credit|quota|balance/i.test(S(a.message)) ? 'critical' : 'high';
  // B-A7: a row is "carried" when `delivered` NAMES the channel that took it ('webhook', 'email', 'webhook,email'). Everything else -
  // pending, failed, not_sent, deduped - means the same thing to a human: nobody has it. The same rule as AR.carried.
  const carried = (r) => S(r && r.delivered).toLowerCase().split(',').map(x => x.trim()).some(x => x === 'webhook' || x === 'email');
  // R29 (2026-10-14, FIX_PLAN §3.12, secret handling): SEO_ALERT_WEBHOOK_URL is a bearer URL, so the build bakes a PLACEHOLDER and
  // apply_env.py substitutes the real value into the JSON it imports — the public repository never carries the secret. A node still
  // holding the placeholder (an un-applied build, and every harness run) has no webhook configured: it is not a URL, and posting to it
  // would be a request to nowhere. Anything that still looks like __A_PLACEHOLDER__ therefore reads as unset.
  const cfgUrl = (v) => { const s = S(v); return !s || /^__[A-Z0-9_]+__$/.test(s) ? '' : s; };

  const plan = (alert, rows, cfg) => {
    const a = alert || {}, c = cfg || {};
    const now = new Date();
    const nowIso = now.toISOString();
    const fresh = keyOf(a);
    const prior = (rows || []).filter(r => r && S(r.alert_key) === fresh)
      .sort((x, y) => S(y.last_seen_at).localeCompare(S(x.last_seen_at)))[0] || null;
    const alert_key = prior ? storedKey(prior) : fresh;   // R79: the row that exists, under the key it is stored with
    const sinceMin = prior && S(prior.last_seen_at) ? (now - new Date(S(prior.last_seen_at))) / 60000 : Infinity;
    const repeat = !!prior && Number.isFinite(sinceMin) && sinceMin < DEDUPE_MINUTES;
    const count = prior ? n0(prior.count) + 1 : 1;
    const webhook_url = cfgUrl(c.webhook_url);   // R29: an un-substituted placeholder is not a channel
    const email_to = S(c.email_to);
    const channels = [webhook_url ? 'webhook' : '', email_to ? 'email' : '', 'data_table'].filter(Boolean);
    const notify = !repeat;
    const plain = [S(a.workflow) + ' failed at "' + S(a.node) + '"', 'Execution ' + (S(a.execution_id) || '?') + (S(a.mode) ? ' (' + S(a.mode) + ')' : ''),
      S(a.execution_url), S(a.message)].filter(Boolean).join('\n');
    const row = {
      alert_key, workflow: S(a.workflow).slice(0, 200), node: S(a.node).slice(0, 200), message: S(a.message).slice(0, 800),
      execution_id: S(a.execution_id), execution_url: S(a.execution_url), mode: S(a.mode), severity: severityOf(a),
      first_seen_at: prior && S(prior.first_seen_at) ? S(prior.first_seen_at) : nowIso, last_seen_at: nowIso, count,
      channels: channels.join(','),
      // B-A7 (2026-10-15): a repeat used to write `deduped` over whatever the row said, including over the channels that had CARRIED the
      // alert — so a delivered alert looked undelivered and an undelivered one looked handled. A repeat of an alert something carried
      // keeps that state; only an alert nobody has is marked deduped.
      delivered: notify ? 'pending' : (prior && carried(prior) ? S(prior.delivered) : 'deduped'),
      notes: (repeat ? 'repeat within ' + DEDUPE_MINUTES + ' minutes (' + Math.round(sinceMin) + ' min after the last one), recorded but not re-sent' : count > 1 ? 'seen ' + count + ' times, last alert more than ' + DEDUPE_MINUTES + ' minutes ago' : 'first time').slice(0, 500),
      // B-A7: the retry state. `attempts` is 0 here on purpose — this row is written BEFORE anything is sent, and an attempt exists when it
      // is made, not when it is planned (INVARIANTS rule 4). *Alert Delivery* writes the real count and the log a moment later; if the
      // execution dies before it does, `next_attempt_at` has already booked the row for the next sweep, so the failure is not stranded.
      attempts: n0(prior && prior.attempts),
      last_attempt_at: S(prior && prior.last_attempt_at),
      next_attempt_at: notify ? new Date(now.getTime() + RETRY_MINUTES * 60000).toISOString() : S(prior && prior.next_attempt_at),
      attempt_log: S(prior && prior.attempt_log)
    };
    // the webhook payload: `text` works for Slack and Teams, `content` for Discord, and `alert` carries the structured fields for anything else
    const body = {
      text: S(a.subject) + '\n' + plain, content: S(a.subject) + '\n' + plain, summary: S(a.subject),
      alert: { key: alert_key, workflow: row.workflow, node: row.node, message: row.message, execution_id: row.execution_id,
        execution_url: row.execution_url, mode: row.mode, severity: row.severity, seen_count: count, at: nowIso, source: 'seo-agent-error-handler' }
    };
    return { row, notify, repeat, channels, webhook_url, email_to, webhook_body: body, plain, alert_key, severity: row.severity, DEDUPE_MINUTES };
  };

  return { plan, keyOf, storedKey, severityOf, cfgUrl, carried, DEDUPE_MINUTES, RETRY_MINUTES };
})();
// RP Ops Alert (rank protection, CONTRACTS.md C5.9 D0, package E3): our own clean reading disagrees with Search Console's figure for a protected
// search (hold_reason our_check_disagrees / diagnosis D0). That is our measurement, never the client's page, so it goes to the people who run the
// platform as an ops alert: ONE per website per week. The row is planned by OA.plan (the one alert row rule: stable key per website, counted,
// pending, booked for the retry sweep every scheduled workflow runs), and a website whose row was already seen since this week's Monday is not
// written again, so a second run of the week never re-arms it. RP on only, never while killed: shadow writes no alert row (G2).
const S = (v) => (v == null ? '' : String(v)).trim();
const now = new Date();
const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);
let prior = null; try { prior = $('Load Ops Alerts (RP)').all().map(i => i.json).filter(r => r && typeof r === 'object'); } catch (e) { prior = null; }
const priorOk = !(prior == null || prior.some(r => r.error));
const rows = [];
// F-TRK (2026-12-16, review M3): a rank protection failure in this run (an isolated RP node's { rp_error } item, or the second net's lone
// { error }) never fails the site report and is never silent: ONE ops alert row per run (any mode: it is our engine, not the client's site,
// and before the isolation the same failure reached the Error Handler's ops alert). Written even when the alert table could not be read.
{ const fails = [];
  for (const n of ['RP Plan', 'RP GSC Requests', 'RP State', 'Keyword State Rows']) {
    let items = null; try { items = $(n).all().map(i => (i && i.json) || {}); } catch (e) { items = null; }
    for (const j of (items || [])) { const why = S(j.rp_error) || (j.error && Object.keys(j).length === 1 ? S(j.error.message || j.error) : '');
      if (why) fails.push(n + (j.domain ? ' (' + S(j.domain) + ')' : '') + ': ' + why.slice(0, 200)); } }
  if (fails.length) {
    const alert = { workflow: 'SEO Agent — Site Tracker', node: 'rank protection', mode: 'rank_protect', execution_id: S($execution.id), execution_url: '',
      message: 'Rank protection was not read this week in the Site Tracker (the site report went out without it). ' + fails.slice(0, 5).join('; ') + (fails.length > 5 ? '; and ' + (fails.length - 5) + ' more' : ''),
      subject: '[high] rank protection failed in the Site Tracker' };
    const p = OA.plan({ ...alert, message: 'Rank protection was not read this week in the Site Tracker. ' }, priorOk ? prior.filter(r => r.alert_key) : [], { webhook_url: '', email_to: '' });
    rows.push({ ...p.row, message: S(alert.message).slice(0, 800), severity: 'high', notes: (S(p.row.notes) + '; F-TRK M3 rank protection failure').slice(0, 500) });
  } }
// an unreadable alert table: no D0 alert is written (a second copy of the alert is worse than none; the state row already carries the reason)
if (!priorOk) return rows.length ? rows.map(r => ({ json: r })) : [{ json: { skip: true, reason: 'the ops alert table could not be read' } }];
prior = prior.filter(r => r.alert_key);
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
} catch (__rpErr) {
  const __m = String((__rpErr && (__rpErr.message || __rpErr)) || 'unknown error').slice(0, 300);
  try {
    const __now = new Date(); const __at = __now.toISOString();
    const __mon = new Date(Date.UTC(__now.getUTCFullYear(), __now.getUTCMonth(), __now.getUTCDate() - ((__now.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);
    let __ex = ''; try { __ex = String($execution.id); } catch (e) {}
    return [{ json: { alert_key: 'rank-protect-failed|site-tracker|' + __mon, workflow: "SEO Agent — Site Tracker", node: "RP Ops Alert",
      message: ("SEO Agent — Site Tracker: rank protection may have failed this week and its alert could not be prepared (RP Ops Alert failed: " + __m + ').').slice(0, 1500),
      execution_id: __ex, execution_url: '', mode: 'rank_protect', severity: 'high', first_seen_at: __at, last_seen_at: __at, count: 1, channels: 'data_table',
      notes: 'fix-kit2 L-5: the alert node itself failed; this row says so', delivered: 'pending', attempts: 0, last_attempt_at: '', next_attempt_at: __at, attempt_log: '' } }];
  } catch (__e3) {}
  return [{ json: { skip: true, rp_error: __m, rp_node: "RP Ops Alert", reason: 'rank protection was not read this week: ' + "RP Ops Alert" + ' failed (' + __m + ')' } }];
}
