// ---- RM: how the Rank Tracker reads Google's results (rank protection C1.3, 2026-12-16) ----
// DataForSEO turns resolve_poisoned_results ON by default on 2026-12-21. The tracker sends it explicitly from now on, and every
// seo_rank_history row it writes says how it was read: read_method '' = before (no resolve sent), 'pr1' = resolve_poisoned_results sent.
// Two readings with different methods are never compared: no climb, no drop, no confirmed drop, no alert, and the report says so plainly.
// One constant for every read in the Rank Tracker (the weekly live checks, the tracked keywords, the clean readings). n8n sandbox rules.
// RP fix-kit H6 (2026-12-16): a row with no stamp checked ON OR AFTER SWITCH_DATE was resolved by DataForSEO's new default whatever the old
// build sent, so it counts as 'pr1'; before it ''. The app's rank-move.ts read-method helpers apply the same date.
const RM = (() => {
  const READ_METHOD = 'pr1';
  const RESOLVE = true;
  // RP phase 8 M1 (2026-12-16): the weekly LIVE reads also send resolve_goto_urls. Since 2026-10-30 every live organic result came back as a
  // google.com/goto link (480 of 480 in phase 8 run a), so the stored url was '' and our page was never identified (the site only, from the
  // breadcrumb). The queue resolves goto links by default; live does not. R5 option (d) (live + both flags): 100% exact addresses. It is NOT a
  // new read method: the position (rank_group) and the results read are the same, only the address of each result is filled in (the overlap
  // rule already compares approximate rows by host), so readings either side of it stay comparable. Price: R5 measured no extra page for it
  // (live is billed per page returned); it makes a live task slower (R5: 78-163 s with both flags vs 4-27 s), so the live SERP nodes wait up
  // to GOTO_TIMEOUT_MS and send GOTO_BATCH requests at once (build_ladder_extras.py / build_site_tracker.py read both from here).
  const GOTO = true;
  const GOTO_TIMEOUT_MS = 240000;
  const GOTO_BATCH = 4;
  const SWITCH_DATE = '2026-12-21';
  const stamp = (r) => String((r && r.read_method) == null ? '' : r.read_method).trim();
  const dayOfRow = (r) => String((r && (r.checked_at != null && r.checked_at !== '' ? r.checked_at : r.at != null && r.at !== '' ? r.at : r.day)) || '').trim().slice(0, 10);
  const of = (r) => { const s = stamp(r); if (s) return s; const d = dayOfRow(r); return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= SWITCH_DATE ? READ_METHOD : ''; };
  const same = (a, b) => of(a) === of(b);
  const NOTE = "We improved how we read Google's results this week, so this week's position is not compared with earlier ones.";
  const noteFor = (kws) => { const k = (kws || []).filter(Boolean); if (!k.length) return '';
    return k.length === 1 ? 'We improved how we read Google\'s results this week, so this week\'s position for "' + k[0] + '" is not compared with earlier ones.'
      : 'We improved how we read Google\'s results this week, so this week\'s positions for ' + k.map(x => '"' + x + '"').join(', ') + ' are not compared with earlier ones.'; };
  // the results-page cache (seo_cache serp:): a reading the tracker stores carries its method; the tracker uses only readings read its way
  // (the cache keeps the strict stamp: only a value the tracker itself marked is used)
  const parse = (row) => { let v = row && row.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } } return v && typeof v === 'object' ? v : null; };
  const cacheOk = (row) => { const v = parse(row); return !!v && stamp(v) === READ_METHOD; };
  const markCache = (row) => { const v = parse(row); if (!v) return row; return { ...row, value: JSON.stringify({ ...v, read_method: READ_METHOD }) }; };
  return { READ_METHOD, RESOLVE, GOTO, GOTO_TIMEOUT_MS, GOTO_BATCH, SWITCH_DATE, stamp, of, same, NOTE, noteFor, cacheOk, markCache };
})();
// Live Google check (DataForSEO SERP, top 50, ~$0.015 each) for the site's own tracked keywords. Ladder keywords are checked by the
// Rank Tracker workflow and only read here; keywords without a market (location) are skipped. Max 20 per site.
// v4.6: a keyword Search Console already reports (position with impressions this period) is not bought again every week; it gets one live
// cross-check a month (SERP features, live vs average). Keywords without Search Console data are checked every week as before.
// G6 (2026-10-12): each check carries the site's competitor list (the one site model: seo_monitors + the seo_sites model column), so
// Parse Site SERP can record the competitors' positions and the share of voice from the same answer. No model = no competitor list.
const gscAll = (() => { try { return $('Parse GSC').all().map(i => i.json).filter(g => g && !g.skip); } catch (e) { return []; } })();
const models = (() => { try { return $('Site Model (Site)').all().map(i => i.json).filter(m => m && m.site_id); } catch (e) { return []; } })();
const competitorsFor = (s) => { const m = models.find(x => x.site_id === s.site_id) || null; return ((m && m.model && m.model.competitors) || []); };
const daysSince = (iso) => iso ? (Date.now() - new Date(iso).getTime()) / 864e5 : 1e9;
const sites = $('Resolve Properties').all().map(i => i.json);
const out = [];
sites.forEach((s, idx) => {
  if (!(Number(s.location_code) > 0)) return;
  const g = gscAll.find(x => x.site_idx === idx || x.site_id === s.site_id); const gscPos = new Map(((g && g.tracked) || []).filter(k => Number(k.position) > 0).map(k => [k.keyword, k.position]));
  const competitors = competitorsFor(s);
  (s.tracked || []).filter(t => t.source === 'site').filter(t => !gscPos.has(t.keyword) || daysSince(((s.serp_positions || {})[t.keyword] || {}).checked_at) >= 28).slice(0, (s.config || {}).max_serp_checks || 20).forEach(t => out.push({ json: { site_idx: idx, site_id: s.site_id, domain: s.domain, keyword: t.keyword, competitors, prev_unread: Number((((s.serp_positions || {})[t.keyword] || {}).unread_weeks) || 0),
    endpoint: 'https://api.dataforseo.com/v3/serp/google/organic/live/advanced', body: [{ keyword: t.keyword, location_code: Number(s.location_code), language_code: s.language_code || 'en', depth: 50, device: 'desktop', os: 'windows', resolve_poisoned_results: RM.RESOLVE, resolve_goto_urls: RM.GOTO }] } }));   // RP C1.3: the same read method as the Rank Tracker
});
return out.length ? out : [{ json: { skip: true, reason: 'no site keywords to check live' } }];
