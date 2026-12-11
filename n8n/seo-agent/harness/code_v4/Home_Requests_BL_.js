// R3-P3 (backlinks round 3, 2026-12-11, item 1, home page as a source): one free GET of each checked site's own home page, so BL Internal
// Links knows which pages that sell its main content already links to (navigation, header and footer links do not count). Only sites whose
// real links land on the home page; nothing paid, the client's own page only.
const items = $('Parse Backlinks').all().map(i => i.json).filter(s => s && s.site_id && s.domain);
const host = (s) => String(s.canonical_host || s.domain).toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '');
const out = items.filter(s => (s.landing || []).some(l => /^https?:\/\/[^\/?#]+\/?(?:[?#].*)?$/i.test(String(l && l.to_url || ''))))
  .map(s => ({ json: { site_id: s.site_id, url: 'https://' + host(s) + '/' } }));
return out.length ? out : [{ json: { skip: true } }];
