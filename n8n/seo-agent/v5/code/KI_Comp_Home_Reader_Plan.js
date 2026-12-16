// Comp Home Reader Plan (LG-E1 2026-12-16, docs/launch-gaps-2026-12-16/PLAN.md E1): a homepage the plain GET could not read (a bot check, a
// 403, a page built by JavaScript, no answer: KIW.homeRead, the rule Comp Result uses) is read once more in the same run through the page
// reader the engine uses for every other page (Jina Reader, credential SEOcredJinaReade), at most KIW.CAPS.reader_reads a run, in the order
// Comp Candidates ranked them (the most visible first). Only an address this run already asked is sent (a public host seen on a results
// page, checked again here); what the reader answers is DATA, only its words are counted. A homepage the reader cannot read either keeps the
// "could not be read" note. The reads are an ESTIMATED cost on the run ledger (extra_est_usd on the first item: the reader bills by its own
// tokens and reports no price per call), never part of the measured search-data figure.
/*__KI_KITS__*/
const all = (n) => { try { return $(n).all(0).map(i => (i && i.json) || {}); } catch (e) { return []; } };
const reqs = all('Any Comp Homes?').filter(r => r && !r.skip && r.url);
const first = all('Comp Home Text');
const hopReqs = all('Any Comp Home Hops?').filter(r => r && !r.skip && r.url); const hopAns = all('Comp Home Hop Text');
const hop = {}; hopReqs.forEach((q, i) => { hop[q.first_index] = hopAns[i] || {}; });
const unread = [];
reqs.forEach((q, i) => { const r = KIW.homeRead(hop[i] || first[i] || {}); if (!r.ok && KIW.publicHost(q.domain) && KIW.host(q.url) === KIW.host(q.domain)) unread.push({ domain: q.domain, url: q.url, first_index: i, plain_why: r.why }); });
const cap = Math.max(0, KIW.N(KIW.CAPS.reader_reads) || 0);
const take = unread.slice(0, cap);
const each = KIW.N(KIW.CAPS.reader_est_usd) || 0;
if (take.length) take[0] = { ...take[0], extra_est_usd: KIW.r6(take.length * each),
  extra_est_basis: take.length + ' competitor homepage(s) read through the page reader (Jina Reader bills its own tokens; modelled at $' + each + ' a page)' };
return take.length ? take.map(j => ({ json: j })) : [{ json: { skip: true, left: unread.length, reason: !reqs.length ? 'no homepage was asked' : (unread.length ? 'the page reader is capped at ' + cap + ' a run' : 'every homepage asked was read by the plain request') } }];
