// R3-P3 (backlinks round 3, 2026-12-11, owner spec item 1): the pages other websites link to, and the internal links to add on them.
// One seo_cache row per website (`bl_pages:<site_id>`, kind bl_pages): the ranked pages (the main workflow's "I published a page" check puts
// them first in "Add a link to the new page from") and the top pages with 3-5 links each to the pages that sell (BL Snapshot Rows carries them
// into the snapshot's values_json `internal`, read by the app's Recommendations card and Backlinks panel). Free: one GET of the client's own
// home page (*Fetch Home (BL)*), read for the links its main content already has; nothing paid.
/*__LADDER_RULES__*/
/*__LINK_KIT__*/
/*__BL_INTERNAL__*/
const rowsOf = (name) => { try { return $(name).all().map(i => i.json).filter(x => x && typeof x === 'object' && !x.error); } catch (e) { return []; } };
const pagesAll = rowsOf('Load Pages (BL)');
const now = new Date().toISOString();
// our own fetch of each site's home page, paired with its request by position (the IF skipped it: no home page read)
const homeOf = (() => { const m = new Map(); try { const req = $('Home Requests (BL)').all().map(i => i.json); const res = $('Fetch Home (BL)').all().map(i => i.json);
  req.forEach((q, i) => { const r = res[i] || {}; const body = r.body ?? r.data; if (q && q.site_id && Number(r.statusCode) === 200 && typeof body === 'string') m.set(q.site_id, body); }); } catch (e) {} return m; })();
const out = [];
for (const s of rowsOf('Parse Backlinks')) {
  if (!s.site_id || !s.domain) continue;
  const pages = pagesAll.filter(p => String(p.site_id || '') === s.site_id && p.url);
  const r = BLI.build({ landing: s.landing || [], pages, domain: s.domain, canonical_host: s.canonical_host || s.domain, brands: [s.business_name, s.label, ...(s.brand_names || [])].filter(Boolean),
    ladder_urls: (s.assets || []).map(a => a && a.url).filter(Boolean), now: s.checked_at || now, home_html: homeOf.get(s.site_id) || '' });
  out.push({ json: { key: 'bl_pages:' + s.site_id, kind: 'bl_pages', site_id: s.site_id, value: JSON.stringify(r), updated_at: now } });
}
return out.length ? out : [{ json: { skip: true } }];
