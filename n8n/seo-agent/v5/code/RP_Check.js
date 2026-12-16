/*__RANK_STATE__*/
/*__RP_TRACKER__*/
// RP Check (__ROUND__) (C3.1, copy of the KI queue rounds): what the free task_get answered this round. The ready pages are read by RP Read
// Parse from this round's Get node; the ones still queued go round again (RPT.CONFIG.round_wait_s later), up to __ROUNDS__ rounds; after the last round a
// task still queued is a failed row `not_ready` (no position, never a reading).
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}); } catch (e) { return []; } };
const R0 = __ROUND__;
const r = RPT.collectRound(all('RP Wait (' + R0 + ')'), all('RP Get (' + R0 + ')'));
const next = r.pending.map(q => ({ ...q, round: R0 + 1 }));
return next.length ? next.map(j => ({ json: j })) : [{ json: { skip: true, reason: 'every queued reading was collected (round ' + R0 + '): ' + r.ready.length + ' ready, ' + r.failed.length + ' failed' } }];
