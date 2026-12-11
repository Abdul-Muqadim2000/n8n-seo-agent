/*__MONITOR_SITES__*/
/*__FIT_GATE__*/
/*__KI__*/
/*__LINK_KIT__*/
/*__OUTREACH_KIT__*/
/*__LINK_ASSETS__*/
// R3-P6 (backlinks round 3, items 6 and 8): the month's link assets per website - the data report (from its own stored data) and the free
// tool plan (one search with tool intent). Started by the Link Builder after its run (one item per website it ran for) or by hand
// ({ domain | site_id, force? }). Nothing here spends: it decides what is due, computes the report's datasets and figures, picks the tool's
// search and the ranking pages whose links are read (capped), and says plainly why a month is skipped. Due = no row for this month yet
// (a row written today is final for the month: approved and published rows are never replaced; `force` redoes only a draft or a skip).
const CONFIG = { max_sites_per_run: 15, days: 30 };
const { list } = monitorSites('links');
const rows = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && Object.keys(r).length && !r.error); } catch (e) { return []; } };
const answers = rows('Load AI Answers (LA)'), prompts = rows('Load AI Prompts (LA)'), queries = rows('Load Query History (LA)'), kw = rows('Load KI Keywords (LA)');
const outreachAll = rows('Load Link Outreach (LA)'), prospectsAll = rows('Load Link Prospects (LA)'), stored = rows('Load Data Reports');
// INVARIANTS rule 2 (gate pairs): stored rows are read through the gates that refused them on the way in. Keyword research only through KI's
// own read gate (KI.readable: the kill switch, the website's mode exactly 'on', a row that passed the gate; fails closed), and a known site is
// offered for a pitch only when the competitor gate (OK.sellsSame) does not call it a competing site.
const kiKill = (() => { try { return $('Load KI Kill (LA)').all().map(i => i.json || {}); } catch (e) { return null; } })();
const kiKilled = kiKill === null ? true : kiKill.some(r => String(r.key || '') === 'ki:kill' && /^(1|true|on|yes)$/i.test(String(r.value || '').trim()));
const monRows = rows('Load Monitors');
// R3-7 (review of round 3): the rivals the data report must not name: the Competitors page's (chosen / watched, or a direct / adjacent
// competitor nobody dismissed) and the businesses the stored AI answers named as competitors (their domain and the name the answer used).
// Both are already read by this run (free); the declared list comes with each site (settings.competitors).
const kiCompRows = rows('Load KI Competitors (Mon)');
const rivalsOf = (s, mineAnswers) => { const by = new Map(); const put = (d, n) => { const k = String(d || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '');
    const key = k || ('name:' + String(n || '').toLowerCase().trim()); if (key === 'name:') return; const o = by.get(key) || { domain: k, names: [] }; if (n && !o.names.includes(String(n).trim())) o.names.push(String(n).trim()); by.set(key, o); };
  for (const r of kiCompRows) { if (String(r.site_id || '') !== s.site_id || !r.comp_domain) continue; const st = String(r.status || '').toLowerCase();
    if (['dismissed', 'not_competitor'].includes(st)) continue; if (['chosen', 'watch'].includes(st) || ['direct', 'adjacent'].includes(String(r.class || '').toLowerCase())) put(r.comp_domain, ''); }
  for (const a of mineAnswers) { let ents = []; try { ents = typeof a.entities_json === 'string' ? JSON.parse(a.entities_json || '[]') : (a.entities_json || []); } catch (e) { ents = []; }
    for (const x of Array.isArray(ents) ? ents : []) if (x && x.role === 'competitor') put(/\./.test(String(x.id || '')) ? x.id : (/\./.test(String(x.domain || '')) ? x.domain : ''), x.name); }
  return [...by.values()].slice(0, 80); };
const sitesOf = (sid) => list.find(x => x.site_id === sid) || {};
const notRival = (r) => { const s0 = sitesOf(String(r.site_id || '')); return !OK.sellsSame({ type: String(r.type || ''), domain: String(r.prospect_domain || '').toLowerCase().replace(/^www\./, ''), competitors: (s0.settings || {}).competitors || [],
  serp_rivals: [], ai_rivals: [], topics: [], title: String(r.page_title || ''), url: String(r.page_url || r.source_url || ''), terms: [] }); };
const outreach = outreachAll.filter(notRival), prospects = prospectsAll.filter(notRival);
const kiReadable = (r) => { const mon = monRows.find(x => String(x.site_id || '') === String(r.site_id || '')) || {}; return KI.readable(r, { killed: kiKilled, mode: String(mon.ki_mode || '').trim().toLowerCase(), own_domain: String(r.domain || '') }); };
const now = new Date(); const m = LA.month(now);
const force = /^(true|1|yes)$/i.test(String(trigger.force ?? ''));
const freeOnly = /^(true|1|yes)$/i.test(String(trigger.free_only ?? ''));
const out = [];
for (const s of list.slice(0, CONFIG.max_sites_per_run)) {
  const mine = (r) => String(r.site_id || '') === s.site_id;
  const have = stored.filter(mine);
  const row = (kind) => have.find(r => String(r.kind) === kind && String(r.month) === m) || null;
  const redo = (r) => !r || (force && /^(draft|needs_edit|skipped|failed)$/.test(String(r.status || '')));
  const site = { site_id: s.site_id, domain: s.domain, brand: s.business_name || s.domain, business_type: (s.profile || {}).business_type || '', country: s.country || '', month: m,
    competitors: (s.settings || {}).competitors || [] };
  const job = { site_id: s.site_id, domain: s.domain, month: m, brand: site.brand, request_id: s.request_id || '', report: null, tool: null, notes: [] };
  if (freeOnly) { job.notes.push('a free-only run writes no link assets'); out.push(job); continue; }
  // ---- item 6: the data report ----
  const rr = row('data_report');
  if (redo(rr)) {
    const D = LA.datasets({ answers: answers.filter(mine), prompts: prompts.filter(mine), queries: queries.filter(mine), now, days: CONFIG.days });
    job.report = { key: LA.rowKey(s.site_id, 'data_report', m), datasets: D.datasets, usable: D.usable, figures: D.figures, period: D.period, skip: D.skip,
      method: LA.methodText(D.datasets, D.period), prospects: D.skip ? [] : LA.pitchProspects(outreach.filter(mine), prospects.filter(mine), site),
      writer: D.skip ? null : LA.writerJob(site, D.datasets, D.figures, D.period), competitors: site.competitors, rivals: D.skip ? [] : rivalsOf(s, answers.filter(mine)), facts: [s.business_name, (s.profile || {}).business_type, (s.profile || {}).city, s.country].filter(Boolean).join(' ') };
  } else job.notes.push('the data report for ' + m + ' is already ' + rr.status);
  // ---- item 8: the free tool plan (one open plan per site, never a series of pages) ----
  const tr = row('tool_plan'); const open = LA.openTool(have);
  if (redo(tr) && !(open && open.month !== m)) {
    const K = LA.toolKeyword(kw.filter(r => mine(r) && kiReadable(r)), site, kw.filter(mine).length);
    const pages = K.pick ? LA.toolPages(K.pick, site) : [];
    job.tool = { key: LA.rowKey(s.site_id, 'tool_plan', m), pick: K.pick ? { keyword: K.pick.keyword, volume: K.pick.volume, fit: K.pick.fit, score: K.pick.score, service: K.pick.service, intent: K.pick.intent } : null,
      others: K.others || [], skip: K.skip, pages, requests: pages.map(p => LA.toolRequest(s.site_id, p)), cost_cap_usd: Math.round(pages.length * LA.DFS_PER_REQ * 10000) / 10000,
      known: outreach.filter(mine).concat(prospects.filter(mine)).filter(r => String(r.type || '') === 'resource'), competitors: site.competitors, country: site.country, brand: site.brand, business_type: site.business_type };
  } else job.notes.push(open && open.month !== m ? 'the free tool plan of ' + open.month + ' is still open, so no new one this month' : 'the free tool plan for ' + m + ' is already ' + (tr || {}).status);
  if (job.report || job.tool) out.push(job); else out.push({ ...job, idle: true });
}
const live = out.filter(j => !j.idle && (j.report || j.tool));
return live.length ? live.map(j => ({ json: j })) : [{ json: { nothing_to_do: true, why: out.map(j => j.domain + ': ' + j.notes.join('; ')).join(' | ') || 'no website with Link building on' } }];
