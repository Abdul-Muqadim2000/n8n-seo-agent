// RP GSC Requests (rank protection, CONTRACTS.md C4.1, package E3): RP Plan's Search Console requests by market (rp_q / rp_p / rp_site), one item
// each, for RP GSC Query (free, the same credential and retry rule as GSC Query). RP State pairs the answers with these items by index, as Parse
// GSC does with GSC Requests. None (off, killed, no Search Console, nothing to protect) -> { skip: true }, and RP State reads no Google figure.
const reqs = [];
for (const p of $('RP Plan').all().map(i => i.json)) {
  if (!p || !p.rp || p.killed) continue;
  for (const q of (p.requests || [])) if (q && q.rp && q.req_key && q.url && q.body) reqs.push({ json: q });
}
return reqs.length ? reqs : [{ json: { skip: true, reason: 'no rank protection Search Console request this run' } }];
