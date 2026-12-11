// R3-P3 (backlinks round 3, 2026-12-11, item 1, home page as a source): one free GET of each checked site's own home page, so BL Internal
// Links knows which pages that sell its main content already links to (navigation, header and footer links do not count). Only sites whose
// real links land on the home page; nothing paid, the client's own page only.
// R3-9 (review of round 3): the other top source pages are read too (the pages BLI ranks first, at most BLI.CFG.pages_max + 2 a site), so
// every source page skips the links its main content already has. Free GETs of the client's own pages only.
/*__LADDER_RULES__*/
/*__LINK_KIT__*/
/*__BL_INTERNAL__*/
const items = $('Parse Backlinks').all().map(i => i.json).filter(s => s && s.site_id && s.domain);
const pagesAll = (() => { try { return $('Load Pages (BL)').all().map(i => i.json).filter(x => x && typeof x === 'object' && !x.error); } catch (e) { return []; } })();
const host = (s) => String(s.canonical_host || s.domain).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '');
const out = [];
for (const s of items) {
  const ranked = BLI.rank(s.landing || [], { domain: s.domain, canonical_host: s.canonical_host || s.domain, pages: pagesAll.filter(p => String(p.site_id || '') === s.site_id && p.url) });
  for (const p of ranked.slice(0, BLI.CFG.pages_max + 2)) out.push({ json: p.home ? { site_id: s.site_id, url: 'https://' + host(s) + '/', path: '/' } : { site_id: s.site_id, url: p.url, path: p.path } });
}
return out.length ? out : [{ json: { skip: true } }];
