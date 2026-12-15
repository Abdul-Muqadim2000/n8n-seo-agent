/*__OPS_ALERT__*/
// RP Ops Channels (rank protection, CONTRACTS.md C5.9 D0, package E3): what to send after the D0 alert rows are on record (D25b's rule: record
// first, then send). One POST for the run: `text` for Slack / Teams, `content` for Discord, `alerts` with the structured rows. An unset webhook is
// skipped (the rows stay pending in seo_ops_alerts for the retry sweep and the admin page); neither the record nor the channel can fail the run.
const S = (v) => String(v == null ? '' : v).trim();
const rows = (() => { try { return $('RP Ops Alert').all().map(i => i.json).filter(r => r && !r.skip && S(r.alert_key)); } catch (e) { return []; } })();
const pending = rows.filter(r => S(r.delivered) === 'pending');
const webhook_url = OA.cfgUrl('__ALERT_WEBHOOK_URL__');   // R29: the build bakes a placeholder; the real URL is substituted at import time
let recorded = true, record_error = '';
try { const sv = ($('Save RP Ops Alert').first() || {}).json || {}; if (sv.error) { recorded = false; record_error = String(sv.error.message || sv.error.description || sv.error).slice(0, 200); } }
catch (e) { recorded = false; record_error = 'the alert rows were not written: ' + String(e.message || e).slice(0, 160); }
const subject = 'SEO Agent rank protection: our reading disagrees with Search Console on ' + [...new Set(pending.map(r => S(r.node).replace(/^RP State · /, '')))].join(', ');
const plain = [subject, ...pending.map(r => '• ' + S(r.message))].join('\n');
return [{ json: {
  send_webhook: !!(webhook_url && pending.length && recorded), webhook_url, subject, plain, recorded, record_error, alerts: pending.length,
  webhook_body: { text: plain, content: plain, summary: subject,
    alerts: pending.map(r => ({ key: S(r.alert_key), site: S(r.node), message: S(r.message), severity: S(r.severity), seen_count: Number(r.count) || 1, at: S(r.last_seen_at), source: 'seo-agent-rank-protection' })) },
  note: pending.length ? (webhook_url ? 'posting the rank protection measurement alert to the alert webhook' : 'no alert webhook is configured (SEO_ALERT_WEBHOOK_URL): the alert is on record in seo_ops_alerts') : 'nothing to send',
} }];
