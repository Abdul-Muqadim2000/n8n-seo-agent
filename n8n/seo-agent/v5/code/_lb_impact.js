// ---- LBI: what a new link did for its page, in Search Console's own numbers, and the weekly scorecard (R3-P4, 2026-12-11) ----
// Inlined into the Link Builder only (marker LB_IMPACT in a block comment, build_monitors.py): LB Impact Requests asks Search Console, LB Assemble
// reads the answers. Never in the main workflow (round-3 rules). Needs LK (the link kit) for the link-farm gate.
//  Item 9: for each new link (won or first seen after tracking began), the linked page's impressions, clicks and position for the 28 days before
//  the link was first seen and the 28 days from that day (Search Console by page, free: two requests per new link date, the pattern of
//  IX_Impact_Requests.js). "Likely helped" only when the page's impressions rose beyond normal week to week change (2 x the square root of the
//  count before, at least 3), no other link or page change reached that page inside the 56 days, and the site's other pages did not rise as
//  much (their summed impressions, the pages changed in the window left out). Otherwise the existing graded verdicts. Nothing here ever says a
//  link caused a move. With no Search Console reading the old position reading stays, and it can never say "likely helped".
//  Contract 12: one scorecard row per site and week (referring sites that are real, impressions of the pages real links point to over the last
//  28 complete days, links won, the AI "Named" rate).
const LBI = (() => {
  const WINDOW = 28, LAG = 3, DAY = 864e5, MAX_LINKS = 12, MAX_REQ = 40;   // GSC data is final about 3 days later; a link date asks 2 requests, a site 1 more
  const API = 'https://www.googleapis.com/webmasters/v3/sites/';
  const S = (v) => String(v == null ? '' : v);
  const ymd = (t) => new Date(t).toISOString().slice(0, 10);
  const dayOf = (v) => Date.parse(S(v).slice(0, 10) + 'T00:00:00Z');
  const pathKey = (u) => S(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v))) ? null : Number(v);
  const r1 = (n) => Math.round(10 * n) / 10;
  const lift = (b, a) => b > 0 ? Math.round(100 * (a - b) / b) : (a > 0 ? 100 : 0);
  /** the two windows of a link first seen on t0, and whether Search Console has every day of the second yet */
  const windows = (t0, now) => { const t = dayOf(t0); const last = ymd((now instanceof Date ? now.getTime() : Number(now)) - LAG * DAY);
    const w = { before_from: ymd(t - WINDOW * DAY), before_to: ymd(t - DAY), after_from: ymd(t), after_to: ymd(t + (WINDOW - 1) * DAY) };
    return { ...w, after_ready: w.after_to <= last }; };
  /** the last 28 complete days (the scorecard's impressions of linked pages) */
  const current = (now) => { const t = (now instanceof Date ? now.getTime() : Number(now)) - LAG * DAY; return { from: ymd(t - (WINDOW - 1) * DAY), to: ymd(t) }; };
  /** the new links of a site: the Link Builder's own rule (section 5 of LB Assemble, moved here so both nodes read the same links) */
  const won = (ledger, o) => { const L = (ledger || []).filter(l => l && l.site_id); const now = o.now instanceof Date ? o.now : new Date(o.now);
    const farms = o.farms || new Set();
    const trackStart = L.map(l => S(l.first_seen)).filter(Boolean).sort()[0] || '';
    return L.filter(l => l.status !== 'lost' && l.kind === 'web' && l.link_type !== 'spam' && !farms.has(l.ref_domain) && l.to_url && l.first_seen && trackStart
      && new Date(l.first_seen).getTime() - new Date(trackStart).getTime() >= 7 * DAY && (now.getTime() - new Date(l.first_seen).getTime()) / DAY <= 200
      && (l.verify === 'found' || Number(l.seo_value) >= 20)); };
  /** a stored reading that already has both full windows: never asked again (Search Console's final data does not change) */
  const isFinal = (row) => !!row && S(row.basis) === 'search_console' && Number(row.window_days) === WINDOW && !['too_early', ''].includes(S(row.verdict));
  const storedOf = (stored, sid, l) => (stored || []).find(r => r.site_id === sid && S(r.kind || 'link') === 'link' && S(r.ref_domain) === S(l.ref_domain) && pathKey(r.target_url) === pathKey(l.to_url));
  const req = (s, side, from, to) => ({ site_id: s.site_id, side, from, to, url: API + encodeURIComponent(s.gsc_property) + '/searchAnalytics/query',
    body: { startDate: from, endDate: to, dimensions: ['page'], type: 'web', dataState: 'final', rowLimit: 25000 } });
  /** the Search Console requests of this run: per site, the current window, then the two windows of each new link date not read in full yet */
  function requests(sites, now) {
    const out = [];
    for (const s of sites || []) {
      if (!s || !s.site_id || !S(s.gsc_property)) continue;
      const c = current(now); const seen = new Set([c.from + '|' + c.to]); out.push(req(s, 'current', c.from, c.to));
      const links = won(s.ledger, { now, farms: s.farms }).slice(0, 30).filter(l => !isFinal(storedOf(s.stored, s.site_id, l))).slice(0, MAX_LINKS);
      for (const l of links) { const w = windows(l.first_seen, now);
        for (const [side, f, t, ok] of [['before', w.before_from, w.before_to, true], ['after', w.after_from, w.after_to, w.after_ready]]) {
          if (!ok || seen.has(f + '|' + t)) continue; seen.add(f + '|' + t); out.push(req(s, side, f, t)); } }
    }
    return out.slice(0, MAX_REQ);
  }
  /** the answers by site and window: { ok, pages: Map(path -> { clicks, impressions, position }) } */
  function tables(pairs) {
    const m = new Map();
    for (const { r, x } of pairs || []) {
      if (!r || r.skip || !r.site_id) continue;
      const a = x && typeof x === 'object' ? x : {};
      const ok = !a.error && (Array.isArray(a.rows) || 'responseAggregationType' in a);
      const pages = new Map();
      if (ok) for (const row of a.rows || []) { const k = pathKey((row.keys || [])[0]); if (!k) continue; const e = pages.get(k) || { clicks: 0, impressions: 0, position: 0, w: 0 };
        const imp = Number(row.impressions) || 0; e.clicks += Number(row.clicks) || 0; e.impressions += imp; e.w += Math.max(1, imp); e.position += (Number(row.position) || 0) * Math.max(1, imp); pages.set(k, e); }
      for (const e of pages.values()) { e.position = e.w ? r1(e.position / e.w) : 0; delete e.w; }   // http / https / www twins of one page summed, position weighted by impressions
      m.set(r.site_id + '|' + r.from + '|' + r.to, { ok, pages, error: ok ? '' : S((a.error && (a.error.message || a.error.status)) || a.error || 'no answer').slice(0, 160) });
    }
    return m;
  }
  const tableOf = (T, sid, f, t) => (T && T.get(sid + '|' + f + '|' + t)) || null;
  /** other links and page changes that reached the same page inside the 56 days (each one shares the credit) */
  const otherChanges = (o) => { const w = windows(o.t0, o.now); const k = pathKey(o.target_url);
    const links = (o.won || []).filter(l => l !== o.self && S(l.ref_domain) !== S(o.ref_domain) && pathKey(l.to_url) === k && S(l.first_seen).slice(0, 10) >= w.before_from && S(l.first_seen).slice(0, 10) <= w.after_to).length;
    const pages = (o.changes || []).filter(c => pathKey(c.url) === k && c.t0 >= w.before_from && c.t0 <= w.after_to).length;
    return links + pages; };
  /** pages that changed inside the window (a new link or a page change): out of the control group */
  const changedPages = (o) => { const w = windows(o.t0, o.now); const set = new Set();
    for (const l of o.won || []) { const d = S(l.first_seen).slice(0, 10); if (d >= w.before_from && d <= w.after_to) set.add(pathKey(l.to_url)); }
    for (const c of o.changes || []) if (c.t0 >= w.before_from && c.t0 <= w.after_to) set.add(pathKey(c.url));
    return set; };
  const NOTE = { early: 'read 28 days after the link was first seen, once Search Console has those days', none: 'no Search Console impressions for these weeks: read by position only',
    zero: 'the page had no search impressions in the 28 days before or after the link' };
  /**
   * One new link read on the two windows. o: { site_id, t0, target_url, now, T (tables), other_changes, exclude (Set of paths) }.
   * Returns { read, why, ...columns } where read = both full windows answered.
   */
  function read(o) {
    const w = windows(o.t0, o.now); const k = pathKey(o.target_url);
    const B = tableOf(o.T, o.site_id, w.before_from, w.before_to), A = w.after_ready ? tableOf(o.T, o.site_id, w.after_from, w.after_to) : null;
    const out = { read: false, why: '', basis: 'positions', window_days: 0, other_changes: Number(o.other_changes) || 0, base_impressions: null, impressions: null, base_clicks: null, clicks: null, base_position: null, position: null, page_lift: null, control_lift: null, verdict: '', note: '' };
    if (!B || !B.ok) return { ...out, why: B ? 'failed' : 'none' };
    const pb = B.pages.get(k) || { clicks: 0, impressions: 0, position: 0 };
    Object.assign(out, { base_impressions: pb.impressions, base_clicks: pb.clicks, base_position: pb.position || null });
    if (!w.after_ready) return { ...out, why: 'early', basis: 'search_console', verdict: 'too_early', note: NOTE.early };
    if (!A || !A.ok) return { ...out, why: A ? 'failed' : 'none' };
    const pa = A.pages.get(k) || { clicks: 0, impressions: 0, position: 0 };
    const ex = o.exclude || new Set(); let ob = 0, oa = 0;
    for (const [p, e] of B.pages) if (p !== k && !ex.has(p)) ob += e.impressions;
    for (const [p, e] of A.pages) if (p !== k && !ex.has(p)) oa += e.impressions;
    const b = pb.impressions, a = pa.impressions;
    Object.assign(out, { read: true, basis: 'search_console', window_days: WINDOW, impressions: a, clicks: pa.clicks, position: pa.position || null, page_lift: lift(b, a), control_lift: lift(ob, oa) });
    const rose = a > b && (a - b) >= Math.max(3, 2 * Math.sqrt(Math.max(b, 1)));
    const nums = 'impressions ' + b + ' → ' + a + ', clicks ' + pb.clicks + ' → ' + pa.clicks + ' in the 28 days before and after; the site\'s other pages ' + (out.control_lift >= 0 ? '+' : '') + out.control_lift + '%';
    if (!a && !b) { out.verdict = 'cant_tell'; out.note = NOTE.zero; }
    else if (rose && out.other_changes) { out.verdict = 'possibly_helped'; out.note = 'another link or a page change reached this page in the same weeks (credit shared); ' + nums; }
    else if (rose && out.page_lift > out.control_lift) { out.verdict = 'likely_helped'; out.note = nums; }
    else if (rose) { out.verdict = 'no_effect_yet'; out.note = 'the site\'s other pages rose as much; ' + nums; }
    else { out.verdict = 'no_effect_yet'; out.note = 'impressions did not rise beyond normal week to week change; ' + nums; }
    return out;
  }
  /** the stored row when it is final, else the position reading with the Search Console reading on top */
  function merge(pos, imp, stored) {
    if (isFinal(stored)) return { ...pos, ...pick(stored), updated_at: pos.updated_at };
    const base = { ...pos, base_impressions: imp.base_impressions, impressions: imp.impressions, window_days: imp.window_days, other_changes: imp.other_changes, page_lift: imp.page_lift, control_lift: imp.control_lift, basis: imp.basis };
    if (imp.read) return { ...base, base_clicks: imp.base_clicks, clicks: imp.clicks, base_position: imp.base_position || 0, position: imp.position || 0,
      page_change: imp.base_position && imp.position ? r1(imp.base_position - imp.position) : 0, control_change: 0, control_spread: 0, effect: 0, verdict: imp.verdict, note: imp.note };
    if (imp.why === 'early') return { ...base, base_clicks: imp.base_clicks, base_position: imp.base_position || 0, verdict: 'too_early', note: imp.note };
    // no Search Console reading: the position reading stays, and it may never say "likely helped" (the owner's rule needs impressions)
    return { ...base, basis: 'positions', verdict: pos.verdict === 'likely_helped' ? 'possibly_helped' : pos.verdict,
      note: (['too_early', 'cant_tell'].includes(pos.verdict) ? '' : NOTE.none + '; ') + S(pos.note) };
  }
  const PICK = ['weeks', 'base_position', 'base_clicks', 'position', 'clicks', 'page_change', 'control_change', 'control_spread', 'effect', 'verdict', 'note', 'keyword', 'base_impressions', 'impressions', 'window_days', 'other_changes', 'page_lift', 'control_lift', 'basis'];
  const pick = (r) => { const o = {}; for (const c of PICK) if (r[c] !== undefined) o[c] = ['verdict', 'note', 'keyword', 'basis'].includes(c) ? S(r[c]) : num(r[c]); o.weeks = Math.max(Number(o.weeks) || 0, 0); return o; };
  /** ISO week of a date: 2026-W50 */
  const isoWeek = (now) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); const dow = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - dow);
    const y = d.getUTCFullYear(); const wk = Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / DAY + 1) / 7); return y + '-W' + String(wk).padStart(2, '0'); };
  /**
   * Contract 12: the site's weekly scorecard row. o: { site_id, domain, now, snapshots, vis, links_won, linked (Set of paths real links point to), T }
   * Every figure is null when its source has nothing yet (never a 0 that reads as a measurement).
   */
  function scorecard(o) {
    const now = o.now instanceof Date ? o.now : new Date(o.now);
    const snap = (o.snapshots || []).filter(x => x && x.site_id === o.site_id && num(x.real_domains) != null).sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)))[0];
    const vis = (o.vis || []).filter(x => x && x.site_id === o.site_id && num(x.mention_rate) != null).sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)))[0];
    const c = current(now); const T = tableOf(o.T, o.site_id, c.from, c.to);
    let imp = null; if (T && T.ok) { imp = 0; for (const [p, e] of T.pages) if ((o.linked || new Set()).has(p)) imp += e.impressions; }
    return { site_id: o.site_id, domain: o.domain, week: isoWeek(now), real_domains: snap ? num(snap.real_domains) : null, linked_pages_impressions: imp,
      links_won: num(o.links_won), named_rate: vis ? num(vis.mention_rate) : null, created_at: now.toISOString() };
  }
  return { WINDOW, LAG, windows, current, won, isFinal, storedOf, requests, tables, read, merge, otherChanges, changedPages, scorecard, isoWeek, pathKey, NOTE };
})();
