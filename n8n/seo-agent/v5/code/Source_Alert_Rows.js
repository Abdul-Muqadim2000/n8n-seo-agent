// BL-C (P2-6, backlinks audit 2026-12-10): a configured free link source whose access is refused tells us, once. Production's Bing key answered
// "InvalidApiKey" for weeks (0 Bing rows ever) and nobody was told. One seo_ops_alerts row per source and day (exact columns, upserted on
// alert_key): Bing Webmaster Tools (ErrorCode 3 / InvalidApiKey / 401 / 403) and the free Ahrefs Domain Rating (401 / 403). Recorded with
// `next_attempt_at` = now, so this execution's own alert sweep (behind the ledger settle) delivers it to the ops webhook, as W07-A does for the
// page reader. One row per source for all the sites of the run: the key belongs to us, not to a client. No `delivered` value is written: an
// empty one is "nobody has it yet" to the sweep (AR.carried), and only the sweep, reading a status code, may say a channel carried it.
const sites = (() => { try { return $('Parse Backlinks').all().map(i => i.json).filter(s => s && s.site_id); } catch (e) { return []; } })();
const WF = 'SEO Agent — Backlink Monitor'; const now = new Date().toISOString(); const day = now.slice(0, 10);
const bad = { bing: [], ahrefs: [] };
for (const s of sites) { const st = ((s.coverage || {}).status || {}).bing || {};
  if (st.auth_failed) bad.bing.push(s.domain + (st.error ? ' (' + String(st.error).slice(0, 120) + ')' : ''));
  if (s.dr_auth_failed) bad.ahrefs.push(s.domain + (s.dr_error ? ' (' + String(s.dr_error).slice(0, 120) + ')' : '')); }
const NAME = { bing: 'Bing Webmaster Tools', ahrefs: 'Ahrefs Domain Rating (free key)' }, NODE = { bing: 'Fetch Bing Sites', ahrefs: 'Fetch DR' };
const rows = Object.entries(bad).filter(([, v]) => v.length).map(([k, v]) => ({ alert_key: 'bl_source_auth | ' + k + ' | ' + day, workflow: WF, node: NODE[k],
  message: (NAME[k] + ': our access was refused (the key on this server is wrong or revoked), so this source added nothing for ' + v.join(', ') + '. Put the current key in the credential.').slice(0, 800),
  execution_id: String($execution.id), execution_url: '', mode: 'backlinks', severity: 'high', first_seen_at: now, last_seen_at: now, count: 1,
  channels: 'data_table', notes: ('free link source access failed: ' + k).slice(0, 500), attempts: 0, last_attempt_at: '', next_attempt_at: now, attempt_log: '' }));
return rows.length ? rows.map(r => ({ json: r })) : [{ json: { skip: true } }];
