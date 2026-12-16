// Site Admin "rank_protect" (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C2, package E5): the seo_rank_protect row, exactly its columns
// (ladder_common.RANK_PROTECT_COLS). Admin Action validated the request; here it is merged over the stored row of the same key: a field given is set,
// '' clears it (stored empty: the readers then use their defaults, read_cap 40, look_after_cap 1), a field not given keeps the stored value.
//   * `<site_id>|_site`: mode ('' | off | shadow | on), read_cap; the Look after columns stay empty.
//   * `<site_id>|<ladder_id>`: look_after, look_after_cap; look_after_since / look_after_by say since when and by whom it is on (kept while it stays
//     on, cleared when it is switched off); mode and read_cap stay empty (the switch is the website's).
const a = $('Admin Action').first().json; const rp = a.rp || {};
const S = (v) => (v == null ? '' : String(v)).trim();
let old = {}; try { old = $('Load Rank Protect (Admin)').all().map(i => i.json).find(x => x && !x.error && S(x.key) === rp.key) || {}; } catch (e) {}
const num = (k) => rp[k] !== undefined ? (rp[k] === '' ? null : Number(rp[k])) : (S(old[k]) === '' || !Number.isFinite(Number(old[k])) ? null : Number(old[k]));
const at = a.updated_at, by = S(rp.by);
const base = { key: rp.key, site_id: a.site_id, domain: a.domain || S(old.domain) };
let row;
if (!rp.ladder_id) row = { ...base, ladder_id: '', mode: rp.mode !== undefined ? rp.mode : S(old.mode).toLowerCase(), read_cap: num('read_cap'),
  look_after: null, look_after_cap: null, look_after_since: '', look_after_by: '', updated_at: at, updated_by: by };
else { const was = old.look_after === true || /^(true|1|yes|on)$/i.test(S(old.look_after)); const on = rp.look_after !== undefined ? rp.look_after === true : was;
  row = { ...base, ladder_id: rp.ladder_id, mode: '', read_cap: null, look_after: on, look_after_cap: num('look_after_cap'),
    look_after_since: on ? (was && S(old.look_after_since) ? S(old.look_after_since) : at) : '', look_after_by: on ? (was && S(old.look_after_by) ? S(old.look_after_by) : by) : '',
    updated_at: at, updated_by: by }; }
return [{ json: row }];
