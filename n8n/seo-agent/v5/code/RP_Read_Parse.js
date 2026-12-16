/*__RANK_STATE__*/
/*__SERP_URL__*/
/*__RP_TRACKER__*/
// RP Read Parse (C3.4): one seo_rank_readings row per task, exactly READINGS_COLS. A ready answer: the exact own addresses (SU.fixItems: an
// address rebuilt from a breadcrumb is not exact), the site position (best of ours, 0 = not found in the `n` results read), the target's own
// position, the top 10 with each result's kind (social / forum / directory / other / own), clean (C5.4). A task the post could not create:
// `not_sent: <why>`; a task the queue failed: `failed: <why>`; a task not ready after the last round: `not_ready` (no position, never a
// reading). Never through the results-page cache (_serp_cache.js), never into seo_rank_history.
// F-TRK (2026-12-16, review M4): what the post answered decides the failed row. DataForSEO REFUSED the task before creating it (a 4xxxx status):
// `not_sent: <why>` (no task, no charge, read again when due). Anything else that is not a created task (no answer, a transport error, a
// 5xxxx, a shape we cannot read) may be a task DataForSEO created and billed: `post_unknown: <why>`, never posted again in this run (the
// gate's retry re-sends a 4xxxx refusal only) and it blocks a re-buy for read_gap_days (RPT.plan). Review M3: one answer that cannot be read
// is that search's row (`not_ready` with its task id when the task exists, so the next run collects it for free), never a failed run.
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}); } catch (e) { return []; } };
const ROUNDS = __ROUNDS__;
const now = new Date().toISOString();
const reqs = all('RP Read Plan').filter(r => r && !r.skip && r.rp);
if (!reqs.length) return [{ json: { skip: true, reason: 'no clean reading was planned' } }];
const ans = all('RP Read Tasks Answers');
const ready = new Map(), failed = new Map();
for (let n = 1; n <= ROUNDS; n++) { const r = RPT.collectRound(all('RP Wait (' + n + ')'), all('RP Get (' + n + ')'));
  for (const x of r.ready) if (!ready.has(x.task_id)) ready.set(x.task_id, x.answer);
  for (const x of r.failed) if (!failed.has(x.task_id)) failed.set(x.task_id, x.why); }
// the last clean reading of each search (C5.4: a reading without our site is clean only if its top 10 overlaps the last clean one)
const stored = [...all('Load RP Readings (Tracker)'), ...all('RP Carry Parse')].filter(r => r && r.key && !r.error && !r.skip && (r.clean === true || String(r.clean) === 'true'))
  .sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)));
const lastCleanOf = (q) => stored.find(r => RST.stateKey(r.site_id, r.keyword, r.location_code) === RST.stateKey(q.site_id, q.keyword, q.location_code)) || null;
const rows = reqs.map((q, i) => {
  const po = RPT.postOutcome(ans[i]);
  if (po.kind === 'refused') return RPT.failedRow(q, 'not_sent: ' + po.why, now);
  if (po.kind !== 'created') return RPT.failedRow(q, 'post_unknown: ' + po.why + ' (the task may exist and be billed, so it is not posted again)', now);
  const id = po.id;
  try {
    if (ready.has(id)) return RPT.reading(q, SU.fixAnswer(ready.get(id)), { fixItems: SU.fixItems, isRedirect: SU.isRedirect, now, lastClean: lastCleanOf(q) });
  } catch (e) { return RPT.failedRow(q, 'not_ready: the queue answer of task ' + id + ' could not be read (' + String((e && e.message) || e).slice(0, 80) + ')', now); }
  if (failed.has(id)) return RPT.failedRow(q, 'failed: ' + failed.get(id), now);
  return RPT.failedRow(q, 'not_ready: the queue had not returned task ' + id + ' after ' + ROUNDS + ' rounds', now);
});
return rows.map(j => ({ json: j }));
