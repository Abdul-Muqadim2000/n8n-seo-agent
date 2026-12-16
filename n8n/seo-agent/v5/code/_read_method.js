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
  return { READ_METHOD, RESOLVE, SWITCH_DATE, stamp, of, same, NOTE, noteFor, cacheOk, markCache };
})();
