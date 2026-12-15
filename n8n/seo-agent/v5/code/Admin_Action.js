// Site admin: delete | pause | resume | cadence (pages_per_week 0-3) | unpublish (keyword) | monitors (AI visibility / backlinks / monthly audit settings)
// | facts (business_facts, the client's own facts about the business, stored on seo_sites; P1 2026-10-20; H3 2026-10-28: + fact_answers)
// | market (country: name or ISO-2 of the main workflow's COUNTRIES; MKT 2026-10-27, AUDIT M2): the market every weekly job measures the website
//   in (seo_sites country / location_code / language_code). Rank history and past rows stay as they are: the next checks start a new baseline.
// | ki_competitor (market, comp_domain, status chosen / watch / dismissed: the client's own choice, status_by user, never changed by a run; at most
//   ki_max_competitors chosen) | ki_gap (gap_id, status open / started / dismissed / done) - KI E2 2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md §5
// | rank_protect (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C2): the website's switch (mode off / shadow / on, read_cap 0-100) or, with a
//   ladder_id, its "Look after this ladder" row (look_after yes / no, look_after_cap 0-4 refreshes a month); `by` = who changed it
// | prospect (prospect_domain + status contacted / replied / won / rejected / ignored / new, note, contact_email; replied: v4.13) | ai_prompts (add custom questions, switch some off) — by site_id or domain.
// The table-ensure nodes before this one output table objects, so the request is read from the trigger (live finding 2026-10-02).
/*__AI_MEASURE__*/
/*__FACT_ANSWERS__*/
/*__COUNTRIES__*/
/*__AI_RANK_FLAGS__*/
let t = {}; try { t = (($('Admin Run').first() || {}).json) || {}; } catch (e) { t = ($input.first() || {}).json || {}; }
if (t.body && typeof t.body === 'object') t = { ...t, ...t.body };
const action = String(t.action || '').toLowerCase();
const normD = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const domain = normD(t.domain) || String(t.site_id || '').replace(/^site_/, '').replace(/-/g, '.');
const site_id = String(t.site_id || '').trim() || (normD(t.domain) ? 'site_' + normD(t.domain).replace(/[^a-z0-9]+/g, '-') : '');
if (!['delete', 'pause', 'resume', 'cadence', 'unpublish', 'monitors', 'prospect', 'ai_prompts', 'content_groups', 'facts', 'market', 'ki_competitor', 'ki_gap', 'rank_protect'].includes(action)) throw new Error('action must be delete, pause, resume, cadence, unpublish, monitors, prospect, ai_prompts, content_groups, facts, market, ki_competitor, ki_gap or rank_protect');
// MKT (2026-10-27): the website's market, read from the same COUNTRIES table Normalize Input uses (never a code the caller sends)
const countryRaw = String(t.country == null ? '' : t.country).trim();
const marketName = countryRaw ? (Object.keys(COUNTRIES).find(n => n.toLowerCase() === countryRaw.toLowerCase()) || Object.keys(COUNTRIES).find(n => String(COUNTRIES[n].iso).toUpperCase() === countryRaw.toUpperCase()) || '') : '';
if (action === 'market' && !marketName) throw new Error('country (one of ' + Object.keys(COUNTRIES).join(', ') + ', or its ISO-2 code) is required for action market');
const market = marketName ? { country: marketName, location_code: Number(COUNTRIES[marketName].code), language_code: String(COUNTRIES[marketName].lang || 'en'), country_iso: String(COUNTRIES[marketName].iso) } : { country: '', location_code: 0, language_code: '', country_iso: '' };
// P1 (2026-10-20): the business facts the client saved in the app, so the Content Cadence and the readiness rule (v5/code/_readiness.js) read them
if (action === 'facts' && t.business_facts == null) throw new Error('business_facts (text; an empty text clears them) is required for action facts');
const business_facts = String(t.business_facts == null ? '' : t.business_facts).trim().slice(0, 2000);
// H3 (2026-10-28, page review): with the facts the app may send the client's answers to the questions on written pages (fact_key -> { decision,
// text }), kept once per website (seo_sites.fact_answers_json) and carried by every later page run (FA.forRun). Only a request that sends the key
// writes the column: a facts save without it never clears the answers. An empty object clears them.
const fact_answers_sent = action === 'facts' && t.fact_answers !== undefined && t.fact_answers !== null;
if (fact_answers_sent && (Array.isArray(t.fact_answers) || (typeof t.fact_answers !== 'object' && !/^\s*\{/.test(String(t.fact_answers))))) throw new Error('fact_answers must be an object fact_key -> { decision, text }');
const FAP = fact_answers_sent ? FA.parse(t.fact_answers) : { answers: {}, dropped: 0 };
const fact_answers_json = fact_answers_sent ? JSON.stringify(FAP.answers) : '';
if (!site_id) throw new Error('site_id or domain is required');
// CR17-B (2026-11-17, build section 200): `delete` purges the website's engine history (ladder_common.SITE_PURGE) only for a domain the caller
// NAMED whose engine id is this site id. Never a domain read back from the id: site_my-site-com could be my-site.com or my.site.com.
const purge_domain = (action === 'delete' && normD(t.domain) && ('site_' + normD(t.domain).replace(/[^a-z0-9]+/g, '-')) === site_id) ? normD(t.domain) : '';
// FX-SERVER (review R5 M5): whether the rows keyed ONLY by the engine site id are this website's. The app reads it before the delete (another
// domain may hold the same id: site_my-site-com is my-site.com and my.site.com) and sends purge_ids: false when they are not; then every
// id-keyed delete of this action matches a value no row holds (purge_id), and only the rows that name this domain go. Absent = true (as before).
const purge_ids = !(t.purge_ids === false || /^(false|0|no|off)$/i.test(String(t.purge_ids == null ? '' : t.purge_ids).trim()));
const purge_id = purge_ids ? site_id : '(kept: another website uses this engine id)';
const pages = Math.min(3, Math.max(0, Number(t.pages_per_week == null ? t.blogs_per_week : t.pages_per_week) || 0));
if (action === 'cadence' && t.pages_per_week == null && t.blogs_per_week == null) throw new Error('pages_per_week (0-3) is required for action cadence');
const keyword = String(t.keyword || '').trim().toLowerCase().replace(/\s+/g, ' ');
if (action === 'unpublish' && !keyword) throw new Error('keyword is required for action unpublish');
const prospect_domain = normD(t.prospect_domain);
const pstatus = String(t.status || '').toLowerCase();
if (action === 'prospect' && !prospect_domain) throw new Error('prospect_domain is required for action prospect');
if (action === 'prospect' && pstatus && !['new', 'contacted', 'replied', 'won', 'rejected', 'ignored'].includes(pstatus)) throw new Error('status must be new, contacted, replied, won, rejected or ignored');
// G6 (2026-10-18): the owner manages the whole panel — add (text, or { prompt, persona, cluster, stage, market, pinned }: up to 500 at once, a
// CSV import from the app), edit (persona / cluster / stage / market of a stored question; NEW WORDING is a new question and the old one is
// switched off, so a trend never compares two different questions), remove (switch off), enable (switch back on), pin / unpin
const S6 = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const asQ = (x) => (x && typeof x === 'object') ? { prompt: S6(x.prompt, 300), persona: S6(x.persona, 40), cluster: S6(x.cluster, 60).toLowerCase(), stage: S6(x.stage, 20).toLowerCase(), market: S6(x.market, 8), pinned: x.pinned === true || String(x.pinned) === 'true', keyword: S6(x.keyword, 120) } : { prompt: S6(x, 300), persona: '', cluster: '', stage: '', market: '', pinned: false, keyword: '' };   // F2 (E9): the owner's own search phrase, when given
const add_prompts = (Array.isArray(t.add) ? t.add : (Array.isArray(t.prompts) ? t.prompts : [])).map(asQ).filter(x => x.prompt.length >= 10).slice(0, 500);
const off_prompts = (Array.isArray(t.remove) ? t.remove : []).map(x => String(x).trim()).filter(Boolean).slice(0, 500);
const on_prompts = (Array.isArray(t.enable) ? t.enable : []).map(x => String(x).trim()).filter(Boolean).slice(0, 500);
const pin_prompts = (Array.isArray(t.pin) ? t.pin : []).map(x => String(x).trim()).filter(Boolean).slice(0, 500);
const unpin_prompts = (Array.isArray(t.unpin) ? t.unpin : []).map(x => String(x).trim()).filter(Boolean).slice(0, 500);
// AI-FOCUS (2026-10-27): accept (a question the engine proposed starts being asked) and retire (the owner retires a question: kept with its history, never asked)
const accept_prompts = (Array.isArray(t.accept) ? t.accept : []).map(x => String(x).trim()).filter(Boolean).slice(0, 500);
const retire_prompts = (Array.isArray(t.retire) ? t.retire : []).map(x => String(x).trim()).filter(Boolean).slice(0, 500);
const edit_prompts = (Array.isArray(t.edit) ? t.edit : []).filter(x => x && typeof x === 'object' && String(x.prompt_id || '').trim()).map(x => ({ prompt_id: String(x.prompt_id).trim(), ...asQ(x), prompt: S6(x.prompt, 300), pinned: x.pinned === undefined ? undefined : (x.pinned === true || String(x.pinned) === 'true') })).slice(0, 500);
if (action === 'ai_prompts' && !add_prompts.length && !off_prompts.length && !on_prompts.length && !pin_prompts.length && !unpin_prompts.length && !edit_prompts.length && !accept_prompts.length && !retire_prompts.length) throw new Error('add (questions to track), edit, remove, enable, pin, unpin, accept or retire (prompt ids or texts) is required for action ai_prompts');
// B7-5 (W3-D): content_groups = [{ name, pattern }] -- a regular expression per group over the page path (case-insensitive); [] clears them
const rawGroups = Array.isArray(t.content_groups) ? t.content_groups : (Array.isArray(t.groups) ? t.groups : null);
if (action === 'content_groups' && !rawGroups) throw new Error('content_groups (a list of { name, pattern }; an empty list clears the groups) is required for action content_groups');
const content_groups = (rawGroups || []).map(g => ({ name: String(g && g.name || '').trim().slice(0, 60), pattern: String(g && g.pattern || '').trim().slice(0, 200) })).filter(g => g.name && g.pattern).slice(0, 12);
if (action === 'content_groups') for (const g of content_groups) { if (/(\+|\*|\})\)?[+*{]/.test(g.pattern)) throw new Error('content group "' + g.name + '": nested repetition in the pattern is refused'); try { new RegExp(g.pattern, 'i'); } catch (e) { throw new Error('content group "' + g.name + '": not a valid regular expression'); } }
const content_groups_json = JSON.stringify(content_groups);
const monitors = (t.monitors && typeof t.monitors === 'object') ? t.monitors : (action === 'monitors' ? t : {});
// W2-E2 (2026-10-23, docs/ai-visibility-2026-10-23/fixes/W2-E2.md): the owner's AI alert rules - [{ id, metric, scope, direction, threshold_points, enabled }] -
// checked by the engine's own rule (a bad rule is refused with its reason, nothing is stored); [] or '' clears them. The share-of-voice set: competitor ids.
{ const raw = monitors.ai_alert_rules_json !== undefined ? monitors.ai_alert_rules_json : monitors.ai_alert_rules;
  if (raw !== undefined && raw !== null) { delete monitors.ai_alert_rules; monitors.ai_alert_rules_json = (raw === '' || (Array.isArray(raw) && !raw.length)) ? '' : JSON.stringify(AVX.validateRules(typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch (e) { throw new Error('ai_alert_rules_json is not valid JSON'); } })() : raw)); }
  if (monitors.ai_sov_set !== undefined && monitors.ai_sov_set !== null) monitors.ai_sov_set = (Array.isArray(monitors.ai_sov_set) ? monitors.ai_sov_set : String(monitors.ai_sov_set).split(/[\n,;]+/)).map(x => String(x).trim()).filter(Boolean)
    .map(x => /\./.test(x) ? normD(x) : x.slice(0, 60)).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 20).join(', '); }
// Index coverage (2026-10-29, docs/indexing-2026-10-29/DESIGN.md §2.6): the daily index watch (a yes / no; '' or null keeps the stored value, empty = on)
// and its daily URL Inspection cap (a whole number, kept 20-1,200 so the Site Tracker and the audits keep their share of Google's 2,000 a day; '' clears
// it to the default 300). Anything else is refused with its reason and nothing is stored.
{ const w = monitors.index_watch;
  if (w !== undefined && w !== null && w !== '') {
    if (typeof w === 'boolean') { /* kept */ }
    else if (/^(true|1|yes|on)$/i.test(String(w).trim())) monitors.index_watch = true;
    else if (/^(false|0|no|off)$/i.test(String(w).trim())) monitors.index_watch = false;
    else throw new Error('index_watch must be true or false');
  }
  const c = monitors.index_daily_cap;
  if (c !== undefined && c !== null && c !== '') {
    const n = Number(String(c).trim());
    if (!Number.isFinite(n) || Math.floor(n) !== n) throw new Error('index_daily_cap must be a whole number of URL inspections a day (20-1,200)');
    monitors.index_daily_cap = Math.min(1200, Math.max(20, n));
  }
  // Index coverage wave 2 (2026-10-30, DESIGN_WAVE2.md §2.5): the client's opt-in for sitemap submission (a yes / no like index_watch; '' or
  // null keeps the stored value, empty = OFF). Anything else is refused with its reason and nothing is stored.
  const ss = monitors.index_sitemap_submit;
  if (ss !== undefined && ss !== null && ss !== '') {
    if (typeof ss === 'boolean') { /* kept */ }
    else if (/^(true|1|yes|on)$/i.test(String(ss).trim())) monitors.index_sitemap_submit = true;
    else if (/^(false|0|no|off)$/i.test(String(ss).trim())) monitors.index_sitemap_submit = false;
    else throw new Error('index_sitemap_submit must be true or false');
  } }
// CR1201-COV (build section 223): the owner's choice of topics for the AI questions, { pick: [ids], skip: [ids] } (or its JSON); ids ladder:<id> /
// page:<label> / service:<label> / keyword:<label>, at most 20 picked and 40 left out. Stored as compact JSON; '' clears it; anything else is refused.
{ const fp = monitors.ai_focus_pick;
  if (fp !== undefined && fp !== null) {
    if (fp === '' || (Array.isArray(fp) && !fp.length)) monitors.ai_focus_pick = '';
    else { let v = fp; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { throw new Error('ai_focus_pick must be { "pick": [topic ids], "skip": [topic ids] }'); } }
      if (Array.isArray(v)) v = { pick: v };
      const ok = (a) => a === undefined || (Array.isArray(a) && a.every(x => typeof x === 'string' && /^(ladder|page|service|keyword):\S/.test(x.trim()) && x.trim().length <= 200));
      if (!v || typeof v !== 'object' || !ok(v.pick) || !ok(v.skip) || (v.pick || []).length > 20 || (v.skip || []).length > 40) throw new Error('ai_focus_pick must be { "pick": [up to 20 topic ids], "skip": [up to 40 topic ids] }, each id ladder:, page:, service: or keyword:');
      const uniq = (a) => [...new Set((a || []).map(x => x.trim()))];
      const pick = uniq(v.pick); const skip = uniq(v.skip).filter(x => !pick.includes(x));
      monitors.ai_focus_pick = pick.length || skip.length ? JSON.stringify({ pick, skip }) : ''; } } }
// AIR (2026-11-06, docs/ai-ranking-2026-11-05/CONTRACTS.md §2 / §5, package P4): the AI-ranking mode (off / shadow / on) and its four flags, checked
// by the one rule AIR reads them with (AIRF.validate): a bad value is refused with its reason and nothing is stored; '' clears a field (= off);
// a field not given keeps the stored value (Monitor Row (Admin)). The normalised value is handed on, so the row stores 'shadow', not ' Shadow '.
{ const AV = AIRF.validate(monitors);
  if (AV.errors.length) throw new Error(AV.errors.join('; '));
  for (const k of Object.keys(AV.values)) if (AV.values[k] !== null) monitors[k] = AV.values[k]; }
// KI (2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md §1): keyword intelligence per site - the mode ('' / off, trial, on), the monthly
// refresh when On (a yes / no, empty = yes) and how many competitors the client may choose (a whole number 1-5, empty = 5). A bad value is
// refused with its reason and nothing is stored; '' clears a field (Monitor Row (Admin) stores it empty); a field not given keeps the stored value.
{ const km = monitors.ki_mode;
  if (km !== undefined && km !== null && String(km).trim() !== '') {
    const v = String(km).trim().toLowerCase();
    if (!['off', 'trial', 'on'].includes(v)) throw new Error('ki_mode must be off, trial or on');
    monitors.ki_mode = v;
  }
  const kr = monitors.ki_refresh;
  if (kr !== undefined && kr !== null && kr !== '') {
    if (typeof kr === 'boolean') { /* kept */ }
    else if (/^(true|1|yes|on)$/i.test(String(kr).trim())) monitors.ki_refresh = true;
    else if (/^(false|0|no|off)$/i.test(String(kr).trim())) monitors.ki_refresh = false;
    else throw new Error('ki_refresh must be true or false');
  }
  const kc = monitors.ki_max_competitors;
  if (kc !== undefined && kc !== null && String(kc).trim() !== '') {
    const n = Number(String(kc).trim());
    if (!Number.isFinite(n) || Math.floor(n) !== n || n < 1 || n > 5) throw new Error('ki_max_competitors must be a whole number from 1 to 5');
    monitors.ki_max_competitors = n;
  } }
// KI E2 (2026-11-08, CONTRACTS.md §5): the client's choice on a competitor of the KI set, and the state of a gap
const kiMarket = String(t.market == null ? '' : t.market).trim();
const kiComp = normD(t.comp_domain);
const kiStatus = String(t.status == null ? '' : t.status).trim().toLowerCase();
const kiGap = String(t.gap_id == null ? '' : t.gap_id).trim();
if (action === 'ki_competitor') {
  if (kiMarket && !/^[A-Z]{2}-[a-z]{2,3}$/.test(kiMarket)) throw new Error('market (the KI market key, e.g. AE-en) must look like AE-en for action ki_competitor');   // CR17-F: optional, a domain outside the KI set has no market
  if (!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(kiComp)) throw new Error('comp_domain (a competitor host, e.g. example.com) is required for action ki_competitor');
  if (!['chosen', 'watch', 'dismissed', 'not_competitor'].includes(kiStatus)) throw new Error('status must be chosen, watch, dismissed or not_competitor');   // CR17-F (section 196): not_competitor works for any domain, KI on or off
}
if (action === 'ki_gap') {
  if (!/^g_[a-z0-9]{6,40}$/.test(kiGap)) throw new Error('gap_id is required for action ki_gap');
  if (!['open', 'started', 'dismissed', 'done'].includes(kiStatus)) throw new Error('status must be open, started, dismissed or done');
}
// rank protection (2026-12-15, CONTRACTS.md C2, package E5): the website's switch or one ladder's Look after setting. A bad value is refused with its
// reason and nothing is stored; '' clears a field (the row builder stores it empty); a field not given keeps the stored value. The literal rule
// (RST.modeOf reads '' / off as off) is checked here, as the KI block above does: the kit is not inlined into Site Admin.
let rp = null;
if (action === 'rank_protect') {
  const given = (k) => t[k] !== undefined && t[k] !== null;
  const lid = String(t.ladder_id == null ? '' : t.ladder_id).trim();
  if (!site_id) throw new Error('site_id or domain is required for action rank_protect');
  if (lid && (lid === '_site' || !/^[A-Za-z0-9_.:-]{1,80}$/.test(lid))) throw new Error('ladder_id must be a ladder id (letters, digits, _ . : -)');
  const whole = (k, max) => { const v = String(t[k]).trim(); if (v === '') return ''; const n = Number(v);
    if (!Number.isFinite(n) || Math.floor(n) !== n || n < 0 || n > max) throw new Error(k + ' must be a whole number from 0 to ' + max); return n; };
  rp = { key: site_id + '|' + (lid || '_site'), ladder_id: lid, by: String(t.by == null ? '' : t.by).trim().slice(0, 120) };
  if (!lid) {
    if (given('look_after') || given('look_after_cap')) throw new Error('look_after and look_after_cap are set on a ladder: send its ladder_id');
    if (!given('mode') && !given('read_cap')) throw new Error('mode (off, shadow or on) or read_cap is required for action rank_protect');
    if (given('mode')) { const m = String(t.mode).trim().toLowerCase(); if (m !== '' && !['off', 'shadow', 'on'].includes(m)) throw new Error('mode must be off, shadow or on'); rp.mode = m; }
    if (given('read_cap')) rp.read_cap = whole('read_cap', 100);
  } else {
    if (given('mode') || given('read_cap')) throw new Error('mode and read_cap are set on the website: leave ladder_id out');
    if (!given('look_after') && !given('look_after_cap')) throw new Error('look_after (true or false) or look_after_cap is required for a ladder');
    if (given('look_after')) { const v = t.look_after;
      if (typeof v === 'boolean') rp.look_after = v; else if (/^(true|1|yes|on)$/i.test(String(v).trim())) rp.look_after = true;
      else if (/^(false|0|no|off)$/i.test(String(v).trim())) rp.look_after = false; else throw new Error('look_after must be true or false'); }
    if (given('look_after_cap')) rp.look_after_cap = whole('look_after_cap', 4);
  }
}
return [{ json: { ...(rp ? { rp } : {}), ...(action === 'ki_competitor' || action === 'ki_gap' ? { ki_market: kiMarket, ki_comp_domain: kiComp, ki_status: kiStatus, ki_gap_id: kiGap } : {}), fact_answers_sent, fact_answers_json, fact_answers_count: Object.keys(FAP.answers).length, fact_answers_dropped: FAP.dropped, action, site_id, domain: normD(t.domain) || '', purge_domain, purge_ids, purge_id, status: action === 'pause' ? 'paused' : 'active', pages_per_week: pages, cadence_status: pages > 0 ? 'active' : 'off', keyword, prospect_domain, prospect_type: String(t.type || '').toLowerCase(), prospect_status: pstatus, contact_email: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(t.contact_email || '').trim()) ? String(t.contact_email).trim().toLowerCase() : '', note: t.note == null ? null : String(t.note).slice(0, 500), ...(String(t.note_mode || '') === 'system' ? { note_mode: 'system' } : {}), add_prompts, off_prompts, on_prompts, pin_prompts, unpin_prompts, edit_prompts, accept_prompts, retire_prompts, monitors, content_groups_json, business_facts, market_country: market.country, market_location_code: market.location_code, market_language_code: market.language_code, market_iso: market.country_iso, updated_at: new Date().toISOString(), request_id: String(t.request_id || '') } }];
