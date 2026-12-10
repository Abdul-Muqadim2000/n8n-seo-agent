// BL-C (backlinks upgrade 2026-12-10, contract 4): *Fetch Linking Pages* follows no redirect, so a linking page that answers 301 / 302 says
// where it goes. A redirect to ANOTHER site is the answer itself (`redirected_away`: our link is not on the page we were told about; 46 of
// techand.ai's 50 linking pages sent visitors to one link-farm doorway on cvgorilla.com). A redirect that stays on the SAME site (http to
// https, bare host to www, a trailing slash) is read once more here, following redirects (one item per such page: { index, url, of_url });
// none -> one { skip: true } item and nothing more is fetched. A redirect to the client's own site is a redirect link (LK.verify).
/*__LINK_KIT__*/
const reqs = $('Verify Requests').all().map(i => i.json); let resps = []; try { resps = $('Fetch Linking Pages').all().map(i => i.json || {}); } catch (e) {}
const out = [];
reqs.forEach((r, i) => {
  if (r.skip || !r.url || r.purpose === 'target') return;
  const h = LK.hopOf(resps[i] || {}, r.url, r.domain);
  if (h.kind === 'same' && h.to && h.to !== r.url) out.push({ json: { index: i, site_id: r.site_id, url: h.to, of_url: r.url } });
});
return out.length ? out : [{ json: { skip: true } }];
