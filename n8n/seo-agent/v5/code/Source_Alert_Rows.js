// BL-C (P2-6, backlinks audit 2026-12-10): a configured free link source whose access is refused tells us, once per failure. Production's Bing
// key answered "InvalidApiKey" for weeks (0 Bing rows ever) and nobody was told. FX-E (review R-10): "once" is real now. A row is written only
// when a refusal STARTS: a site fails this run and the last snapshot that asked that source said it worked (or there is none). While it stays
// refused no new row is written, so the sweep does not repeat it every run day; once it works again, the next refusal is a new alert. The key
// holds the day the refusal started (exact columns, upserted on alert_key): Bing Webmaster Tools (ErrorCode 3 / InvalidApiKey / 401 / 403)
// and the free Ahrefs Domain Rating (401 / 403). Recorded with `next_attempt_at` = now, so this execution's own alert sweep (behind the ledger
// settle) delivers it to the ops webhook, as W07-A does for the page reader. One row per source for all the sites of the run: the key belongs
// to us, not to a client. No `delivered` value is written: an empty one is "nobody has it yet" to the sweep (AR.carried), and only the sweep,
// reading a status code, may say a channel carried it.
const sites = (() => { try { return $('Parse Backlinks').all().map(i => i.json).filter(s => s && s.site_id); } catch (e) { return []; } })();
const WF = 'SEO Agent — Backlink Monitor'; const now = new Date().toISOString(); const day = now.slice(0, 10);
const snaps = (() => { try { return $('Load Backlink Snapshots').all().map(i => i.json).filter(r => r && r.site_id && !r.error); } catch (e) { return []; } })();
const covOf = (r) => { try { return JSON.parse(r.coverage_json || '{}') || {}; } catch (e) { return {}; } };
// what the last snapshot that asked this source said: true = refused, false = it worked, null = never asked
const lastSaid = (sid, k) => { for (const r of snaps.filter(x => x.site_id === sid).sort((a, b) => String(b.checked_at || '').localeCompare(String(a.checked_at || '')))) {
  const c = covOf(r); if (k === 'bing') { const st = (c.status || {}).bing; if (st && typeof st === 'object' && st.enabled !== false && st.auth_failed != null) return !!st.auth_failed; }
  else if (c.dr_auth_failed === true || c.dr_auth_failed === false) return c.dr_auth_failed; }
  return null; };
const bad = { bing: [], ahrefs: [] }, started = { bing: false, ahrefs: false };
for (const s of sites) { const st = ((s.coverage || {}).status || {}).bing || {};
  if (st.auth_failed) { bad.bing.push(s.domain + (st.error ? ' (' + String(st.error).slice(0, 120) + ')' : '')); if (lastSaid(s.site_id, 'bing') !== true) started.bing = true; }
  if (s.dr_auth_failed) { bad.ahrefs.push(s.domain + (s.dr_error ? ' (' + String(s.dr_error).slice(0, 120) + ')' : '')); if (lastSaid(s.site_id, 'ahrefs') !== true) started.ahrefs = true; } }
const NAME = { bing: 'Bing Webmaster Tools', ahrefs: 'Ahrefs Domain Rating (free key)' }, NODE = { bing: 'Fetch Bing Sites', ahrefs: 'Fetch DR' };
const rows = Object.entries(bad).filter(([k, v]) => v.length && started[k]).map(([k, v]) => ({ alert_key: 'bl_source_auth | ' + k + ' | ' + day, workflow: WF, node: NODE[k],
  message: (NAME[k] + ': our access was refused (the key on this server is wrong or revoked), so this source added nothing for ' + v.join(', ') + '. Put the current key in the credential.').slice(0, 800),
  execution_id: String($execution.id), execution_url: '', mode: 'backlinks', severity: 'high', first_seen_at: now, last_seen_at: now, count: 1,
  channels: 'data_table', notes: ('free link source access failed: ' + k).slice(0, 500), attempts: 0, last_attempt_at: '', next_attempt_at: now, attempt_log: '' }));
return rows.length ? rows.map(r => ({ json: r })) : [{ json: { skip: true } }];
