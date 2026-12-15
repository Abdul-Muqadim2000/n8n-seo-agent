/*__RANK_STATE__*/
/*__RP_TRACKER__*/
// RP Read Collect (C3.1): one free task_get item per task the queue accepted (task id + the plan item), in request order. A task the post
// could not create is kept for RP Read Parse, which writes it as a failed row (`not_sent: ...`). Nothing accepted -> { skip: true }.
const all = (n) => { try { return $(n).all().map(i => (i && i.json) || {}); } catch (e) { return []; } };
const reqs = all('RP Read Plan').filter(r => r && !r.skip && r.rp);
const ans = all('RP Read Tasks Answers');
const items = [];
reqs.forEach((q, i) => { const t = RPT.task0(ans[i]); const code = Number(t.status_code);
  if (t.id && (code === 20100 || code === 20000)) items.push({ task_id: String(t.id), req: i, keyword: q.keyword, site_id: q.site_id, round: 1 }); });
return items.length ? items.map(j => ({ json: j })) : [{ json: { skip: true, reason: 'no clean reading was accepted by the queue' } }];
