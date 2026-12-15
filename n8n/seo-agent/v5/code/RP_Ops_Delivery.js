/*__OPS_ALERT__*/
/*__ALERT_RETRY__*/
// RP Ops Delivery (rank protection, package E3): the POST's status code decides (fullResponse + neverError): a 2xx marks the row delivered by
// webhook, anything else is a failure with its reason and books the next attempt for the retry sweep (INVARIANTS rule 4).
const S = (v) => String(v == null ? '' : v).trim();
const ch = (() => { try { return $('RP Ops Channels').first().json || {}; } catch (e) { return {}; } })();
const rows = (() => { try { return $('RP Ops Alert').all().map(i => i.json).filter(r => r && !r.skip && S(r.alert_key)); } catch (e) { return []; } })();
const sent = ((ch.webhook_body || {}).alerts || []).map(a => S(a.key)).filter(Boolean);
if (!sent.length) return [{ json: { skip: true, reason: 'nothing was posted' } }];
const res = AR.posted($input.first());
const now = new Date().toISOString();
return sent.map(key => {
  const r = rows.find(x => S(x.alert_key) === key) || { alert_key: key };
  const attempt = AR.attemptsOf(r) + 1;
  const giveUp = !res.ok && attempt >= AR.MAX_ATTEMPTS;
  return { json: {
    alert_key: r.alert_key == null ? key : AR.storedKey(r),
    delivered: res.ok ? 'webhook' : giveUp ? 'abandoned' : 'failed',
    channels: AR.withChannel(r.channels, 'webhook'),
    severity: res.ok ? (S(r.severity) || 'high') : AR.severityFor(r, attempt),
    attempts: attempt,
    last_attempt_at: now,
    next_attempt_at: res.ok || giveUp ? '' : new Date(Date.now() + AR.RETRY_MINUTES * 60000).toISOString(),
    attempt_log: AR.addAttempt(r, attempt, now, 'webhook', res.ok, res.detail),
    notes: (res.ok ? 'delivered by webhook (' + res.detail + ')'
      : giveUp ? 'given up after ' + attempt + ' attempts: on record here only (' + res.detail + ')'
      : 'the alert did not arrive (' + res.detail + '); the next run of any workflow tries again after ' + AR.RETRY_MINUTES + ' minutes').slice(0, 500)
  } };
});
