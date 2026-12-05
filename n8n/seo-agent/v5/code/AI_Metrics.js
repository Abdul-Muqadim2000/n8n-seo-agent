// Per site (v4.9): how often AI answers name / cite the business over the past 7 days (this run's answers + the daily AI Pulse samples) with a 95%
// interval, the position-weighted visibility score (questions weighted by their monthly AI search volume), share of voice against the competitors
// (brands named without a website count too), the per-engine picture, per buyer stage and topic cluster, the sources AI trusts (PR and listing
// targets), your pages it cites, the questions where competitors win (with the demand they carry), what AI searched to write its answers (fan-out),
// how AI speaks of the business and what it gets wrong, the visits / key events / revenue AI assistants send (GA4), whether AI crawlers may read the
// site, the market-wide index (the AI-answer database: your share against the competitors across every answer, not only the panel), the monthly
// market view, changes that are statistically real, alerts and value-ranked actions. Also the seo_ai_visibility row, 'ai_source' link prospects
// and the learned brand names (seo_cache).
/*__AI_STATS__*/
/*__AI_MEASURE__*/
/*__AI_SENTIMENT__*/
// F-08 (AIR P3, 2026-11-06): the headline now counts only the pulse answers to the run's own questions. A week counted that way says so in its
// metrics_json (`headline_rule`); a week that left answers out is not compared with an earlier week counted the old way (once: the next week's
// earlier row carries the marker). Where nothing was left out the two rules count the same answers, so the comparison stands. The stored
// rule_version (AVM.RULE_VERSION) does not change: the answers themselves are read as before.
const HEAD_RULE = 'f08';
// FX-B RB-1 (2026-11-06, REVIEW_B_SAFETY.md): F-53 changed who counts as a competitor (headings, prices, places and regulators no longer do), which
// re-normalises share of voice, the competitor table and the place among the businesses named. The week records the entity rule it was counted
// under (metrics_json.entity_rule) and is never compared with a week counted under another one: "this week starts a new baseline", no delta, no
// alert rule. A pulse morning stored under another entity rule still counts for "named in" and "cited", but its competitors are left out (the
// share of voice counts only answers whose businesses were recorded under this rule). Read after the AI_ENTITIES kit is inlined (AIE.RULE).
const entRuleOf = () => (typeof AIE === 'object' && AIE && AIE.RULE) || 'f53';
// FX-LINKS (review R2 L6, 2026-11-18): the "new baseline" sentence says what changed between the earlier week's rule and this one, rule by rule
// (F-53, then CR17-F's c17f); a rule this file does not know yet keeps the latest sentence
const ENT_RULES = [['f53', 'a competitor is now a business an answer names, not a heading, a price, a place or a regulator'], ['c17f', 'software makers and the platform you build on are no longer counted as competitors']];
const entRuleWhy = (prevRule) => { const ids = ENT_RULES.map(r => r[0]); const now = ids.indexOf(entRuleOf()); const was = ids.indexOf(String(prevRule || ''));
  const upto = now < 0 ? ENT_RULES.length - 1 : now; const from = was < 0 || was > upto ? 0 : was + 1;
  const said = ENT_RULES.slice(from, upto + 1).map(r => r[1]); return (said.length ? said : [ENT_RULES[upto][1]]).join('; '); };
const w2read = (n) => { try { return $(n).all().map(i => i.json).filter(Boolean); } catch (e) { return []; } };   // W2-E2: the loads and the Sentiment Reader, read defensively
/*__AI_ENTITIES__*/
/*__AI_QUESTION__*/
/*__LADDER_RULES__*/
/*__AI_PANEL__*/
/*__AI_FOCUS__*/
/*__DRAFTS__*/
/*__DFS_RETRY__*/
/*__RIVALS__*/
/*__AI_ANSWER_DATA__*/
/*__AI_CLAIMS__*/
// RV-1 (2026-10-21, pre-launch run on techand.ai): the brief said "build on your existing D365 F&O pages" and the report listed them as "your
// cited pages" while they answer 404. The page inventory says what each address answered (seo_pages.http_status, the Site Tracker): a cited
// page that no longer answers is flagged, kept out of the brief's pages to build on, and turned into the one redirect action (_gone.js).
/*__GONE__*/
const tgtAll = w2read('Load AI Targets (AI)').filter(t => t && t.site_id), logAll = w2read('Load Content Log (AI)').filter(l => l && l.domain);   // INV1 F5: what is already decided about each question
const pageInv = (() => { try { return $('Load Pages (AI)').all().map(i => i.json).filter(r => r && r.site_id && r.url && !r.error); } catch (e) { return []; } })();
// G6 (2026-10-18, AI_VISIBILITY_SPEC.md §10): a weekly run split across executions is measured ONCE, in its last execution, over every answer
// of the run — this execution's and the ones earlier executions stored (seo_ai_answers, same run_id). A site whose run continues in another
// execution is not measured here (AI Chunk Handoff states its money); with no site finishing here the node says so and the report path ends.
const allPlans = $('AI Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const plans = allPlans.filter(p => !p.chunk || p.chunk.final_expected);
if (!plans.length) return [{ json: { skip: true, nothing_final: true, reason: 'every site of this execution continues its run in another execution; the week is measured in the last one' } }];
let rows = []; try { rows = $('Apply Analysis').all().map(i => i.json).filter(r => !r.skip && r.engine); } catch (e) {}
if (!rows.length) { try { rows = $('Parse AI Answers').all().map(i => i.json).filter(r => !r.skip && r.engine); } catch (e) {} }
{ const seen = new Set(rows.map(r => r.site_id + '|' + r.run_id + '|' + r.prompt_id + '|' + r.engine)); const tb = (v) => v === true || String(v) === 'true';
  let stored = []; try { stored = $('Load AI Run Answers').all().map(i => i.json).filter(r => r && r.run_id && r.engine && r.prompt_id); } catch (e) {}
  for (const r of stored) { const p0 = plans.find(p => p.site_id === r.site_id && p.run_id === r.run_id && p.chunk && p.chunk.going); if (!p0) continue;
    const k = r.site_id + '|' + r.run_id + '|' + r.prompt_id + '|' + r.engine; if (seen.has(k)) continue; seen.add(k);
    rows.push({ ...r, answered: tb(r.answered), mentioned: tb(r.mentioned), cited: tb(r.cited), rank: Number(r.rank) || 0, cost: Number(r.cost) || 0, _stored: true }); } }
let reqs = [], resps = []; try { reqs = $('AI Requests').all().map(i => i.json); resps = $('Run AI Requests').all().map(i => i.json || {}); } catch (e) {}
try { const mg = $('Merge AI Answers').all().map(i => i.json || {}); if (mg.length === resps.length) resps = mg; } catch (e) {}   // D19: with the retry gate the merged answers replace the first, failed ones (same order)
let prospects = []; try { prospects = $('Load Link Prospects').all().map(i => i.json).filter(x => x && x.prospect_domain); } catch (e) {}
let treq = [], tres = []; try { treq = $('Traffic Requests').all().map(i => i.json).filter(q => !q.skip); tres = $('GA4 AI Report').all().map(i => i.json || {}); } catch (e) {}
let access = []; try { access = $('AI Access').all().map(i => i.json).filter(a => a && a.site_id); } catch (e) {}
let ajobs = [], aouts = []; try { ajobs = $('Analyst Jobs').all().map(i => i.json).filter(j => !j.skip); aouts = $('Answer Analyst').all().map(i => i.json || {}); } catch (e) {}
let dreq = [], dres = []; try { dreq = $('Discovery Requests').all().map(i => i.json); dres = $('Run Discovery').all().map(i => i.json || {}); } catch (e) {}
let freshP = []; try { freshP = $('Prompt Rows').all().map(i => i.json).filter(r => !r.skip && r.prompt_id); } catch (e) {}   // questions written or updated this run (stage, cluster, volume)
const GENERIC_SOCIAL = /(^|\.)(youtube\.com|linkedin\.com|facebook\.com|instagram\.com|x\.com|twitter\.com|tiktok\.com|reddit\.com|quora\.com|wikipedia\.org|medium\.com)$/i;
const MEDIA = /(^|\.)(gulfnews|khaleejtimes|thenationalnews|zawya|arabianbusiness|gulfbusiness|reuters|bloomberg|forbes|cnbc|bbc|ft|wsj|techcrunch|entrepreneur|economist|businessinsider|thenational|arabnews|timesofindia|dawn)\.[a-z.]+$/i;
const DIRECTORY = /(^|\.)(g2|capterra|clutch|trustpilot|goodfirms|getapp|softwareadvice|crunchbase|yelp|sortlist|designrush|themanifest|[a-z-]*yellowpages[a-z-]*|[a-z-]*directory[a-z-]*)\.[a-z.]+$/i;
const AUTHORITY = /(^|\.)(deloitte|pwc|kpmg|ey|gartner|forrester|mckinsey|accenture|statista|bcg|bain|idc)\.[a-z.]+$/i;
const GOV = /\.gov(\.[a-z]{2})?$|(^|\.)u\.ae$|\.int$|\.edu(\.[a-z]{2})?$|(^|\.)(difc|adgm|dmcc|dafz|jafza|rakez|dso|dubaichamber|abudhabichamber)\.(com|ae|org)$/i;   // RV-14: the UAE free-zone authorities are official bodies, not rivals
// RV-14 (2026-10-21): a search engine is where AI looked, never a place to "get featured on" (the report said "Get featured on google.com")
const ENGINE = /(^|\.)(google|bing|yahoo|duckduckgo|yandex|baidu|ecosia|ask)\.[a-z.]+$/i;
// CR26-R (section 209): a regulator whose address does not end in .gov (rulebook.centralbank.ae) is official too, by the one list (CMP.regulator)
const kindOf = (d) => ENGINE.test(d) ? 'engine' : (GOV.test(d) || (typeof CMP === 'object' && !!CMP && CMP.regulator(d))) ? 'official' : GENERIC_SOCIAL.test(d) ? 'platform' : MEDIA.test(d) ? 'media' : DIRECTORY.test(d) ? 'directory' : AUTHORITY.test(d) ? 'authority' : 'site';
const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : 0;
// CR26-R (section 209): the kind a source is shown as, from what the one rule lets the client do there (CMP.pitchTarget)
const TARGET_KIND = { featured: 'site', comment: 'media', listed: 'directory', register: 'official', publish: 'platform' };
const REFUSED_KIND = { authority: 'official', your_platform: 'maker', software: 'maker', search_engine: 'engine', analyst: 'authority', also_ranks: 'reference' };
const ENG = { chatgpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude', ai_overview: 'Google AI Overview', ai_mode: 'Google AI Mode', copilot: 'Copilot', chatgpt_api: 'ChatGPT API', gemini_api: 'Gemini API' };   // G6: + the model APIs (opt-in)
const FORM_URL = '__FORM_URL__', API_URL = '__API_URL__';
const parseJ = (raw) => { if (raw && typeof raw === 'object') return raw; const s = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, ''); try { return JSON.parse(s); } catch (e) { const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e2) { return null; } } };
const normD = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const list = (s) => String(s || '').split(/,\s*/).filter(Boolean);
const task0 = (r) => ((r || {}).tasks || [])[0] || {};
// B-A10 (2026-10-15, INVARIANTS rule 3 + R28): a discovery answer's own money across BOTH attempts. The in-200 gate puts it on
// the item, because the merged item is the retry's and a first attempt that was billed and then replaced would vanish from the bill.
const dCost = (r) => { const v = Number((r || {}).__dfs_cost_usd); return Number.isFinite(v) ? v : (Number(task0(r).cost) || 0); };
const gErr = (r) => { if (!r) return 'no response'; const e = r.error; if (!e) return null; if (typeof e === 'string') return e.slice(0, 200); const ctx = (e.context && e.context.data) || {}; const inner = (ctx.error && typeof ctx.error === 'object') ? ctx.error : null; return String((inner && inner.message) || e.message || e.status || JSON.stringify(e)).slice(0, 200); };
const assistantOf = (src) => { const s = String(src || '').toLowerCase(); return /chatgpt|openai/.test(s) ? 'ChatGPT' : /perplexity/.test(s) ? 'Perplexity' : /gemini|bard/.test(s) ? 'Gemini' : /copilot|edgeservices\.bing/.test(s) ? 'Copilot' : /claude|anthropic/.test(s) ? 'Claude' : /deepseek/.test(s) ? 'DeepSeek' : /grok/.test(s) ? 'Grok' : /meta\.ai/.test(s) ? 'Meta AI' : /mistral/.test(s) ? 'Mistral' : (s || 'Other AI'); };
const weekOf = (d) => { const t = new Date(d + 'T00:00:00Z'); const wd = (t.getUTCDay() + 6) % 7; return new Date(t.getTime() - wd * 864e5).toISOString().slice(0, 10); };
return plans.map(p => {
  const Rall = rows.filter(r => r.site_id === p.site_id);
  // the brand question ("what is <brand>?") only measures recognition: rates, share of voice and competitors use the buyer questions
  const RB = Rall.filter(r => r.kind === 'brand'), R = Rall.filter(r => r.kind !== 'brand');
  // headline figures use the weekly engines (Claude, monthly, appears per engine) plus the AI Pulse samples of the past days on the fast engines
  const MONTHLY = p.monthly_engines || [];
  const RC = R.filter(r => !MONTHLY.includes(r.engine));
  const ans = RC.filter(r => r.answered); const ansAll = Rall.filter(r => r.answered);
  // D19 (2026-10-11): every rate below counts answered requests only — 7 of 42 requests of exec 362 / 363 failed (DataForSEO
  // "Internal SE Server Error" inside an HTTP 200 x5, ChatGPT "no response" x2) and the report said nothing about them. The
  // failures are now named per engine with their message (the retry gate has already re-sent each of them once).
  const errorRows = Rall.filter(r => r.error);
  const errors = errorRows.length;
  const errMap = new Map();
  // 2026-11-05: `message` is what a customer reads (FAIL.why); the engine's own words stay in `raw` for us
  for (const r of errorRows) { const k = r.engine + '|' + String(r.error).slice(0, 80); const x = errMap.get(k) || { engine: ENG[r.engine] || r.engine, message: FAIL.why(r.error), raw: String(r.error).slice(0, 160), transient: FAIL.transient(r.error), count: 0 }; x.count++; errMap.set(k, x); }
  const error_list = [...errMap.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  const retry = (() => { try { const m = $('Merge AI Answers').first().json || {}; return { asked: Number(m.retry_asked) || 0, answered: Number(m.retry_answered) || 0 }; } catch (e) { return { asked: 0, answered: 0 }; } })();
  const error_rate = pct(errors, Rall.length);
  // F1b (2026-10-23, E6 / E7 / E14): a pulse morning joins the week only when it was counted under THIS rule and carries its per-answer
  // record (detail_json: named, cited, place, the competitors named). Every figure below - the headline, each engine, each segment, each
  // competitor - is then computed from ONE list of answers (`U`), so the headline share of voice is exactly what its segments add up to.
  // A morning counted under an earlier rule is left out and named (pulse_basis); AI Plan has already bounded the mornings to this run's window.
  const PRall = p.pulse_rows || [];
  const PRrule = PRall.filter(d => String(d.rule_version || '') === AVM.RULE_VERSION && d.detail && Array.isArray(d.detail.a));
  const pulseOld = PRall.filter(d => !PRrule.includes(d));
  // F-08 (AIR P3, 2026-11-06, prod review 2026-10-31): a pulse morning's answers to questions that are NOT on this run's panel (retired since,
  // or written for another market) were pooled into the headline: one site read "named in 1.4%" while it was named in 0 of the answers to its
  // current questions, and its rival table was led by businesses from the old panel. Only answers to the run's own question ids are counted;
  // the rest are named (pulse_basis.off_panel). A run with no panel ids on hand (nothing to compare against) keeps every answer, as before.
  const panelIds = new Set((p.prompts || []).map(q => String((q && q.prompt_id) || '')).filter(Boolean));
  const onPanel = (id) => !panelIds.size || panelIds.has(String(id));
  const offPanel = { answers: 0, readings: 0, ids: new Set() };
  const PR = PRrule.map(d => { const keep = d.detail.a.filter(a => !Array.isArray(a) || onPanel(a[0])); const off = d.detail.a.length - keep.length; if (!off) return d;
    offPanel.answers += off; offPanel.readings++; for (const a of d.detail.a) if (Array.isArray(a) && !onPanel(a[0])) offPanel.ids.add(String(a[0]));
    // FX-B RB-7 (2026-11-06, REVIEW_B_SAFETY.md): a morning keeps one `sources` count for ALL its answers (no per-answer sources in detail), so a
    // morning with answers left out would still add the old panel's cited hosts to "Sources AI trusts" and the rival-as-source counts: its sources
    // are dropped (and said so); a morning with nothing left out keeps them as before
    return { ...d, samples: keep.filter(Array.isArray).length, sources: {}, sources_dropped: true, detail: { ...d.detail, a: keep } }; }).filter(d => d.detail.a.length);
  const srcDropped = PR.filter(d => d.sources_dropped).length;
  const pulse_off_panel = offPanel.answers ? { answers: offPanel.answers, readings: offPanel.readings, questions: offPanel.ids.size, ids: [...offPanel.ids].sort().slice(0, 50), sources_dropped: srcDropped,
    note: offPanel.answers + ' daily pulse answer(s) to ' + offPanel.ids.size + ' question(s) no longer on this week\'s panel were left out of this week\'s figures'
      + (srcDropped ? ', and the cited sources of those ' + srcDropped + ' morning(s) are left out of the sources table (a morning records its sources for all its answers together)' : '') + '.' } : null;
  const pulseN = PR.reduce((s, d) => s + d.detail.a.length, 0);
  // ---- B8-3 (2026-10-15, benchmark area 8, INVARIANTS rule 1): the week's headline pools the daily pulse answers straight into
  // `samples` and `mentioned`, and a pulse morning on which one engine returned nothing contributes a DIFFERENT mix of engines.
  // The engines do not agree with each other — exec 526 (2026-10-13) measured ChatGPT and Google AI Mode at different citation
  // rates on the same panel — so a broken morning quietly reweights the week, and nothing said how many of the counted answers
  // came from one. The days are still pooled (throwing them away loses real answers); what changes is that the report can say so.
  const pulseSets = PR.map(d => ({ date: d.date, samples: Number(d.samples) || 0,
    engines: Object.entries(d.engines || {}).filter(([, v]) => (Number((v || {}).answered) || 0) > 0).map(([e]) => e).sort(),
    missing: Object.entries(d.engines || {}).filter(([, v]) => (Number((v || {}).asked) || 0) > 0 && !(Number((v || {}).answered) || 0)).map(([e]) => ENG[e] || e) }));
  const fullSet = pulseSets.reduce((best, d) => d.engines.length > best.length ? d.engines : best, []);
  const partialDays = pulseSets.filter(d => d.engines.join('+') !== fullSet.join('+'));
  const partialAnswers = partialDays.reduce((s, d) => s + d.samples, 0);
  // A5 / R95 (2026-10-16): `seo_ai_daily` holds a scheduled AND an on-demand reading for one date, so PR counts READINGS. The days
  // are the distinct dates; the note says both when they differ.
  const pulseDates = [...new Set(PR.map(d => String(d.date || '').slice(0, 10)).filter(Boolean))];
  const pulseDays = pulseDates.length || PR.length;
  const pulse_left_out = pulseOld.length ? { readings: pulseOld.length, answers: pulseOld.reduce((s, d) => s + (Number(d.samples) || 0), 0), dates: [...new Set(pulseOld.map(d => String(d.date || '').slice(0, 10)))].sort(),
    note: pulseOld.length + ' daily pulse reading(s) were counted under an earlier measurement rule (or without their per-answer record) and are left out of this week\'s figures.' } : null;
  const pulse_basis = PR.length ? { days: pulseDays, readings: PR.length, answers: pulseN, engines: fullSet.map(e => ENG[e] || e), basis: 'measured', left_out: pulse_left_out,
    partial_days: partialDays.map(d => ({ date: d.date, answers: d.samples, engines: d.engines.map(e => ENG[e] || e), missing: d.missing })), partial_answers: partialAnswers,
    note: (PR.length === pulseDays ? pulseDays + ' daily pulse day(s) are' : PR.length + ' daily pulse readings on ' + pulseDays + ' day(s) are') + ' counted in the figures below (' + pulseN + ' of the ' + (ans.length + pulseN) + ' answers)'
      + (partialDays.length ? ', and ' + partialDays.length + ' of them did not reach every engine (' + partialAnswers + ' answer(s) from '
        + partialDays.map(d => d.date + (d.missing.length ? ': no answer from ' + d.missing.join(', ') : ': ' + (d.engines.length || 'no') + ' engine(s) only')).join('; ') + ')' : '') + '.' + (pulse_left_out ? ' ' + pulse_left_out.note : '') + (pulse_off_panel ? ' ' + pulse_off_panel.note : ''),
    ...(pulse_off_panel ? { off_panel: pulse_off_panel } : {}) }
    : (pulse_left_out || pulse_off_panel) ? { days: 0, readings: 0, answers: 0, engines: [], basis: 'not_available', left_out: pulse_left_out, partial_days: [], partial_answers: 0, ...(pulse_off_panel ? { off_panel: pulse_off_panel } : {}),
      note: [pulse_left_out ? pulse_left_out.note : '', pulse_off_panel ? pulse_off_panel.note : ''].filter(Boolean).join(' ') } : null;
  // B8-5: *AI Requests* stops adding requests at 900 / $15 ($4 on the pulse) and records what it dropped in `skipped_by_cap` — which
  // nothing has ever read. A capped run asks fewer engines of fewer questions, every rate below is measured on what was left, and the
  // panel simply looked shorter. Named here, printed in the report (INVARIANTS rule 1).
  const capped = (() => { const s0 = ((reqs[0] || {}).skipped_by_cap || (reqs[0] || {}).skipped || []).filter(x => String(x).indexOf(p.domain + ':') === 0);
    if (!s0.length) return null; const byE = new Map(); for (const x of s0) { const e = String(x).split(':')[1] || ''; byE.set(e, (byE.get(e) || 0) + 1); }
    return { requests: s0.length, engines: [...byE.entries()].map(([e, k]) => ({ engine: ENG[e] || e, requests: k })), basis: 'not_available',
      note: s0.length + ' request(s) were not sent: this run reached its request or cost limit, so '
        + [...byE.entries()].map(([e, k]) => k + ' × ' + (ENG[e] || e)).join(', ') + ' were left unasked. Every rate below is measured on the answers that were asked for.' }; })();
  const meta = new Map([...p.prompts, ...freshP.filter(r => r.site_id === p.site_id)].map(q => [q.prompt_id, q]));
  const volOf = new Map([...meta.values()].map(q => [q.prompt_id, Number(q.volume) || 0]));
  // RV-14 (2026-10-21): a site whose cited pages are ranking lists ("Best AI Consultants for Small Businesses in Dubai (2026)", abcmoney.co.uk)
  // publishes lists of providers, it is not one: it is never counted as a business AI recommends instead of you
  const LIST_TITLE = /^\s*(the\s+)?(\d+\s+)?(best|top)\b|\btop\s+\d+\b|\b\d+\s+best\b|\branking/i;
  const listSites = (() => { const by = new Map(); const hostU = (u) => { const m = String(u || '').match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };
    for (const r of ansAll) { let cu = []; try { cu = JSON.parse(r.cited_urls || '[]'); } catch (e) {} for (const c of (Array.isArray(cu) ? cu : [])) { const h = hostU(c && c.u); if (!h || !c.t) continue;
      const x = by.get(h) || { list: 0, other: 0 }; if (LIST_TITLE.test(String(c.t))) x.list++; else x.other++; by.set(h, x); } }
    return new Set([...by.entries()].filter(([, x]) => x.list > 0 && x.other === 0).map(([h]) => h)); })();
  const notList = (d) => !listSites.has(String(d || '').toLowerCase().replace(/^www\./, '')) || (p.configured_competitors || []).includes(d);
  // CR17-F (2026-11-17, client report C5, section 196): only a COMPETITOR by the one classifier (CMP.role) is counted as a business AI recommends
  // instead of you, kept as a rival source or fed back as next week's competitor; a software maker or the platform you build on goes to its own
  // list ("Software and platforms AI names"), a directory / authority / publisher stays a source. A name with no known site keeps the entity rule.
  const roleCtx = { own_domain: p.domain, services: p.services || [], topics: p.topics || [], declared: p.configured_competitors || [], not_competitors: p.not_competitors || [] };
  const roleOk = (d) => { const x = String(d || '').toLowerCase(); return !/\./.test(x) || (p.configured_competitors || []).includes(x) || CMP.role(x, roleCtx).role === 'competitor'; };
  // ---- F1b (2026-10-23): the week's answers, ONE unit each: this run's answers (every engine; the headline leaves the monthly ones out) and
  // the pooled pulse answers, each with the business's reading (named / cited / place) and the competitors it named, one key per business
  // ("ClearTax" and cleartax.com are one). The headline, every engine, every segment and every competitor are measured from these units.
  const ENT_RULE = entRuleOf(); const entOld = { answers: 0, readings: 0 };
  const pulseRaw = []; for (const d of PR) { const D = d.detail; const ents = Array.isArray(D.ents) ? D.ents : []; const entSame = String(D.entity_rule || '') === ENT_RULE;   // FX-B RB-1
    if (!entSame) { entOld.readings++; entOld.answers += D.a.filter(Array.isArray).length; }
    for (const a of D.a) { if (!Array.isArray(a)) continue; const q0 = meta.get(String(a[0])); if (q0 && q0.kind === 'brand') continue;
      pulseRaw.push({ prompt_id: String(a[0]), engine: String(a[1]), date: d.date, run_id: d.run_id || '', pulse: true, answered: true, named: !!a[2], cited: !!a[3], position: Number(a[4]) > 0 ? Number(a[4]) : null,
        rivals: !entSame ? null : Array.isArray(a[5]) ? a[5].map(x => ({ id: String(ents[(x || [])[0]] || ''), position: Number((x || [])[1]) > 0 ? Number(x[1]) : null, cited: !!(x || [])[2] })).filter(x => x.id && notList(x.id)) : null }); } }
  if (entOld.readings && pulse_basis) { pulse_basis.entity_old = { readings: entOld.readings, answers: entOld.answers };
    pulse_basis.note += ' ' + entOld.answers + ' of those pulse answers (' + entOld.readings + ' reading(s)) recorded their competitors under the earlier rule: they count for "named in" and "cited", not for share of voice.'; }
  const weekRaw = R.filter(r => AVM.tb(r.answered)).map(r => ({ prompt_id: r.prompt_id, engine: r.engine, topic: r.topic, pulse: false, answered: true, named: AVM.named(r), cited: AVM.tb(r.cited), position: AVM.position(r), rivals: AVM.rivals(r, { keep: (d) => notList(d) && roleOk(d) }) }));
  const rivDoms = [...new Set([...(p.configured_competitors || []), ...[...weekRaw, ...pulseRaw].flatMap(u => (u.rivals || []).map(x => x.id))].filter(k => /\./.test(String(k))).map(k => String(k).toLowerCase()))];
  // F1b + F1a (2026-10-23): two ids met in separate answers that are one business (cleartax.com / cleartax.in, a subdomain) are counted
  // as one; the configured competitors are the keys they fold into first
  const reps = [...new Set((p.configured_competitors || []).map(x => String(x).toLowerCase()))]; const repOf = new Map();
  const oneKey = (k) => { if (repOf.has(k)) return repOf.get(k); const r = reps.find(x => x === k || AIE.sameEntity(x, k)) || k; if (r === k && !reps.includes(k)) reps.push(k); repOf.set(k, r); return r; };
  const canon = (u) => { if (!u.rivals) return u; const m0 = new Map();
    for (const x of u.rivals) { const k0 = brandKey(x.id, rivDoms, p.aliases); const k = k0 ? oneKey(k0) : k0; if (!k) continue; const y = m0.get(k); if (!y) m0.set(k, { id: k, position: x.position, cited: x.cited }); else { if (x.position && (!y.position || x.position < y.position)) y.position = x.position; y.cited = y.cited || x.cited; } }
    return { ...u, rivals: [...m0.values()] }; };
  const unitsAll = [...weekRaw, ...pulseRaw].map(canon);
  const U = unitsAll.filter(u => u.pulse || !MONTHLY.includes(u.engine));   // the headline's answers: buyer questions on the weekly engines + the pulse
  const H = AVM.agg(U);
  const mentioned = H.named, cited = H.cited, samples = H.n;
  // competitors: configured ones always; plus businesses AI names in at least 2 answers (domains, or brand names without a known website)
  const counts = new Map(); for (const u of U) for (const x of (u.rivals || [])) counts.set(x.id, (counts.get(x.id) || 0) + 1);
  const comp = [...new Set([...p.configured_competitors, ...[...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([d]) => d)])].slice(0, 8)
    .filter(d => roleOk(d))   // CR17-F: a software maker never fills a competitor row
    .map(d => ({ domain: d, mentions: counts.get(d) || 0, auto: !p.configured_competitors.includes(d), named_only: !/\./.test(d) }));
  // ---- R83 (2026-10-16, re-rating defect C-7): the businesses AI recommends INSTEAD of you are never a place to "get featured".
  // `comp` above is the 8-row display table ("Who AI recommends instead"); exec 623 kept cleartax … sap there, and wafeq.com — named
  // as an alternative in 10 answers, outside the cut — came out as "Get featured on wafeq.com" and as an `ai_source` link prospect,
  // with edicomgroup.com, aiverix.ae, comarch.com, pagero.com, flick.network and velmontcrest.ae. The EXCLUSION set is not the display
  // set: every configured competitor, every business named in two or more answers (this run and the pulse), and every business the
  // Answer Analyst has learned a website for (the `ai_brands:` aliases, this run's included) — compared by registrable domain, so
  // europe.thomsonreuters.com is Thomson Reuters. Only a plain business site can be a rival: an official body, a platform, a news
  // site, a directory or a research firm keeps its own kind (mof.gov.ae stays "official").
  const regD = (h) => { const x = normD(h); const parts = x.split('.').filter(Boolean); if (parts.length <= 2) return x;
    const sl = parts.slice(-2).join('.'); return /^(co|com|org|net|gov|ac|edu|ltd|plc|sch|nic|mil)\.[a-z]{2}$/.test(sl) ? parts.slice(-3).join('.') : sl; };
  const learned = {}; ajobs.forEach((j, i) => { if (j.site_id !== p.site_id) return; const o = aouts[i] && !aouts[i].error ? parseJ(aouts[i].output) : null; for (const a of ((o && o.answers) || [])) for (const b of ((a && a.brands) || [])) { if (/^(platform|source)$/i.test(String((b && b.role) || '').trim())) continue; const nm = String((b && b.name) || '').trim(), d = normD(b && b.domain); if (nm.length >= 3 && nm.length <= 60 && brandish(nm) && /\./.test(d) && d !== p.domain && !d.endsWith('.' + p.domain) && !p.brand_names.some(x => String(x).toLowerCase() === nm.toLowerCase())) learned[nm] = d; } });   // D19: only a name that reads like a business name is learned
  const ownReg = regD(p.domain); const rivalSet = new Set();
  const addRival = (d) => { const x = regD(d); if (x && /\./.test(x) && x !== ownReg && kindOf(x) === 'site' && roleOk(x)) rivalSet.add(x); };   // CR17-F: the one role
  for (const d of (p.configured_competitors || [])) addRival(d);
  // CR26-R (section 209): ONE answer naming a business is enough to keep it out of "get featured" (rixdigi.com was named by ChatGPT once and
  // advised as a PR target the same week); the competitor TABLE still needs two answers (`comp` above)
  for (const [d, n] of counts.entries()) if (n >= 2 || (n >= 1 && /\./.test(String(d)) && CMP.role(d, roleCtx).class === 'business')) addRival(d);
  for (const d of [...Object.values(p.aliases || {}), ...Object.values(learned)]) addRival(d);
  const isRival = (h) => rivalSet.has(regD(h));
  // E6 / E19 (F1b): ONE share of voice - your mentions out of yours plus EVERY competitor named, over the answers whose competitors were
  // recorded - for the headline, each engine, each segment and each competitor; its range is taken over answers, not mentions
  const compTotal = H.sov_mentions - H.sov_self;
  const share_of_voice = H.sov == null ? 0 : H.sov;
  // 2026-10-25 (production): n8n 2.41's Code sandbox replaces Object.defineProperty with a no-op and freezes Object, so a hidden `_st`
  // property was never attached there and every run with a competitor failed at the stats ("reading 'named'"); the harness runs plain
  // Node, where it worked. The per-competitor stats are kept in a Map instead (no property on the row, so nothing extra is stored).
  const COMP_ST = new Map(); const stOf = (c) => COMP_ST.get(c) || {};
  comp.forEach(c => { const s0 = AVM.rivalAgg(U, c.domain); c.share = s0.sov == null ? 0 : s0.sov; c.named_rate = s0.named_rate; c.cited_rate = s0.cited_rate; c.avg_position = s0.avg_position; c.position_answers = s0.position_n;
    c.sov = s0.sov; c.sov_answers = s0.sov_n; c.answers = s0.n; COMP_ST.set(c, s0); });
  // W2-E2 (2026-10-23, fixes/W2-E2.md): the headline's 95% ranges with the QUESTION as the sampling unit (design effect + Korn-Graubard), ci_json
  const W2CI = AVX.ci(U, { rivalIds: comp.map(c => c.domain) });
  // per engine (this run + pulse samples)
  const engines = {};
  const carriedE = (p.carried && p.carried.engines) || {};
  for (const e of p.engines) { const er = R.filter(r => r.engine === e), ea = er.filter(r => AVM.tb(r.answered)); const eb = RB.filter(r => r.engine === e && AVM.tb(r.answered));
    const eu = unitsAll.filter(u => u.engine === e); const pn = eu.filter(u => u.pulse).length;
    if (!er.length && !pn && carriedE[e] && Number(carriedE[e].asked) > 0) { engines[e] = { ...carriedE[e], name: ENG[e] || e, carried: true, checked_at: carriedE[e].checked_at || p.carried.checked_at }; continue; }   // not asked this week: last full run
    const g = AVM.agg(eu); const n = g.n, m = g.named, c = g.cited;   // F1b: `mentioned` counts NAMED answers (rule_version)
    engines[e] = { name: ENG[e] || e, asked: er.length, answered: ea.length, samples: n, mentioned: m, cited: c, mention_rate: pct(m, n), citation_rate: pct(c, n), ci: wilson(m, n), errors: Rall.filter(r => r.engine === e && r.error).length,
      knows_brand: eb.length ? eb.some(r => AVM.named(r)) : null, pulse_samples: pn, sentiment: (() => { const s = ea.filter(r => r.sentiment); return s.length ? Math.round(100 * (s.filter(r => r.sentiment === 'positive').length - s.filter(r => r.sentiment === 'negative').length) / s.length) : null; })(),
      // F1b: the place in the answers on this engine, with its sample ("too few answers" under the floor: no figure)
      named_rate: g.named_rate, avg_position: g.position_enough ? g.avg_position : null, position_answers: g.position_n, first_rate: g.enough ? g.first_rate : null, pos_visibility: g.enough ? g.pos_visibility : null,
      sov: g.sov, sov_answers: g.sov_n, enough: g.enough }; }
  // F1b: the competitor table per engine - the same figures over that engine's answers
  for (const c of comp) { c.engines = {}; for (const e of Object.keys(engines)) { if (engines[e].carried) continue; const eu = unitsAll.filter(u => u.engine === e); if (!eu.length) continue; const s0 = AVM.rivalAgg(eu, c.domain);
    c.engines[e] = { answers: s0.n, named_rate: s0.named_rate, cited_rate: s0.cited_rate, avg_position: s0.avg_position, position_answers: s0.position_n, sov: s0.sov, sov_answers: s0.sov_n }; } }
  const aio = R.filter(r => r.engine === 'ai_overview');
  // R84 (2026-10-16): a request that FAILED did not show whether Google shows an AI Overview, so it is not in the presence denominator
  // (exec 623: 5 shown, 1 with none, 1 failed = 5 of 6, 83.3%, not 5 of 7). The failure is still named in the failure line.
  const aioRead = aio.filter(r => !r.error);
  const aio_basis = { requests: aio.length, read: aioRead.length, shown: aio.filter(r => r.answered).length, failed: aio.length - aioRead.length };
  const aio_presence = pct(aio_basis.shown, aioRead.length), aio_citation_rate = pct(aio.filter(r => r.cited).length, aio.filter(r => r.answered).length);
  // sources AI cites (not you, not a competitor): where to get listed / featured
  const src = new Map();
  const citedOf = (r) => { try { const v = JSON.parse(r.cited_urls || '[]'); return Array.isArray(v) ? v.filter(x => x && x.u) : []; } catch (e) { return []; } };   // v4.12: the exact pages cited
  const hostOfU = (u) => { const m = String(u || '').match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };
  const rivalSrc = new Map(); const asRival = (h, n) => { const k = regD(h); rivalSrc.set(k, (rivalSrc.get(k) || 0) + n); };   // R83: cited, but a business AI names instead of you
  for (const r of ansAll) for (const h of list(r.sources)) { if (h === p.domain || h.endsWith('.' + p.domain)) continue; if (comp.some(c => c.domain === h) || isRival(h)) { asRival(h, 1); continue; } const s = src.get(h) || { domain: h, citations: 0, engines: new Set(), topics: new Set(), urls: new Map() }; s.citations++; s.engines.add(ENG[r.engine] || r.engine); if (r.topic) s.topics.add(r.topic);
    for (const c of citedOf(r)) if (hostOfU(c.u) === h) { const x = s.urls.get(c.u) || { u: c.u, t: c.t || '', n: 0 }; x.n++; if (!x.t && c.t) x.t = c.t; s.urls.set(c.u, x); } src.set(h, s); }
  for (const d of PR) for (const [h, n] of Object.entries(d.sources || {})) { if (h === p.domain || h.endsWith('.' + p.domain)) continue; if (comp.some(c => c.domain === h) || isRival(h)) { asRival(h, Number(n) || 0); continue; } const s = src.get(h) || { domain: h, citations: 0, engines: new Set(), topics: new Set(), urls: new Map() }; s.citations += Number(n) || 0; s.engines.add('daily'); src.set(h, s); }
  // C-2 (re-rating 2026-10-17): a cited site that SELLS your category is a rival too, whatever AI said about it - erp-dubai.ae ("ERPNext
  // Implementation Partner in UAE & Dubai") and penieltech.com (/blog/odoo-implementation-umm-al-quwain) were labelled "site (PR target)" and
  // written as ai_source prospects. Judged by the one rule the Link Builder and AI Growth use (RV.providerOf): its cited page's title or address.
  // CR26-R (section 209): the Link Builder's own verdict on each site (it read their pages: seo_link_outreach.reason_code of its not_fit rows)
  // CR26 fix round (REVIEW_ENGINE M6): a verdict about one page (page_gone) is that page's only, never the site's; verdicts older than 180 days
  // are not read here (the Link Builder judges the site again) - CMP.lbVerdicts, the one reader
  const lbRefused = CMP.lbVerdicts(w2read('Load Link Outreach (AI)').filter(r => r && String(r.site_id || '') === String(p.site_id)), Date.now());
  const namedHosts = [...rivalSet];   // every business an answer named (one answer is enough), the aliases and the analyst's learned sites
  const ptCtx = { own_domain: p.domain, services: p.services || [], topics: p.topics || [], declared: p.configured_competitors || [], not_competitors: p.not_competitors || [] };
  const targetOf = (s) => { const us = [...((s.urls && s.urls.values) ? s.urls.values() : (s.urls || []))]; const rs = (us.length ? us : [{ u: '', t: '' }]).map(x => CMP.pitchTarget({ host: s.domain, url: x.u, title: x.t, ctx: ptCtx, named: namedHosts, refused: lbRefused }));
    return rs.find(r => r.code === 'competitor' || r.code === 'competitor_list' || CMP.LB_REFUSED.has(r.code)) || rs.find(r => r.as === 'register' || r.as === 'listed') || rs.find(r => r.ok) || rs[0]; };
  const vendorWhy = new Map();
  for (const s of [...src.values()]) { if (kindOf(s.domain) !== 'site') continue; let why = '';
    for (const x of s.urls.values()) { why = RV.providerOf({ domain: s.domain, title: x.t, url: x.u, topics: p.topics || [], services: p.services || [] }); if (why) break; }
    if (why) { vendorWhy.set(regD(s.domain), why); asRival(s.domain, s.citations); src.delete(s.domain); continue; }
    // CR26-R (section 209): a business whose own page AI cites is its own list of companies in your category (lumay.ai, brainboxautomations.com),
    // or that the Link Builder read and left out as a competitor, is a rival too: kept with the rivals (and in rival_sources_json for the next
    // runs of AI Growth and the Link Builder), never a source to get featured on
    const t = targetOf(s); if (t.code === 'competitor' || t.code === 'competitor_list') { asRival(s.domain, s.citations); rivalSet.add(regD(s.domain)); src.delete(s.domain); } }
  const rival_sources = [...rivalSrc.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([domain, citations]) => vendorWhy.has(domain) ? { domain, citations, kind: 'vendor', why: vendorWhy.get(domain) } : { domain, citations, kind: 'rival' });
  // what is STORED is the whole set (rival_sources_json): the cited rivals above, every other vendor, and every business AI named (aliases, two or
  // more answers, configured), so AI Growth, the Backlink Monitor and the Link Builder read the same rivals this run saw - not its top ten
  const rival_store = [...rival_sources, ...[...vendorWhy.entries()].filter(([d]) => !rival_sources.some(r => r.domain === d)).map(([domain, why]) => ({ domain, citations: rivalSrc.get(domain) || 0, kind: 'vendor', why })),
    ...[...rivalSet].filter(d => !rival_sources.some(r => r.domain === d) && !vendorWhy.has(d)).map(domain => ({ domain, citations: 0, kind: 'named' }))].slice(0, 120);
  const sources = [...src.values()].sort((a, b) => b.citations - a.citations).slice(0, 15).map(s => ({ domain: s.domain, citations: s.citations, engines: [...s.engines].filter(x => x !== 'daily'), topics: [...s.topics].slice(0, 3), kind: kindOf(s.domain), urls: [...s.urls.values()].sort((a, b) => b.n - a.n).slice(0, 3) }))
    // CR26-R (section 209): each source's place by the one rule (CMP.pitchTarget): what the client may do there, or why nothing (target); the kind
    // shown follows it, so a regulator is official and the maker of the platform you build on is a maker, never a "site (PR target)"
    .map(x => { const t = targetOf(x); const kind = TARGET_KIND[t.as] || REFUSED_KIND[t.code] || x.kind; return { ...x, kind, target: { as: t.as, code: t.code, ok: t.ok, why: t.why } }; });
  const pages = new Map(); for (const r of ansAll) for (const u of String(r.our_urls || '').split(/\s+/).filter(Boolean)) { const x = pages.get(u) || { url: u, citations: 0, engines: new Set() }; x.citations++; x.engines.add(r.engine); pages.set(u, x); }
  const invMine = GONE.latest(pageInv.filter(r => r.site_id === p.site_id));   // LR28-A (section 214): one reading per address, the newest
  const goneKeys = new Set(invMine.filter(r => GONE.isGone(r.http_status)).map(r => GONE.keyOf(r.url)));
  const statusOf = new Map(invMine.filter(r => Number(r.http_status) > 0).map(r => [GONE.keyOf(r.url), Number(r.http_status)]));
  const our_pages = [...pages.values()].sort((a, b) => b.citations - a.citations).slice(0, 10).map(x => ({ url: x.url, citations: x.citations, engines: [...x.engines],
    ...(goneKeys.has(GONE.keyOf(x.url)) ? { gone: true, http_status: statusOf.get(GONE.keyOf(x.url)) || 404 } : {}) }));
  // RV-1: the cited addresses that no longer answer, and the page each should redirect to (the live pages of the inventory are the candidates)
  const goneCited = [...pages.values()].filter(x => goneKeys.has(GONE.keyOf(x.url)));
  const gone_cited = GONE.plan(goneCited.map(x => ({ url: x.url, status: statusOf.get(GONE.keyOf(x.url)) || 404, impressions: Number((invMine.find(r => GONE.keyOf(r.url) === GONE.keyOf(x.url)) || {}).impressions) || 0 })),
    invMine.filter(r => !GONE.isGone(r.http_status) && (r.source === 'sitemap' || (Number(r.http_status) >= 200 && Number(r.http_status) < 300))), (invMine.find(r => GONE.pathOf(r.url) === '/') || {}).url || '')
    .map(r => ({ ...r, citations: (goneCited.find(x => GONE.keyOf(x.url) === GONE.keyOf(r.from_url)) || {}).citations || 0 }));
  // per question: who wins this run, and how often the business was named over the week's samples (win rate)
  const byQ = new Map();
  for (const r of Rall) { const q = byQ.get(r.prompt_id) || { prompt: r.prompt, kind: r.kind, topic: r.topic, engines: {}, competitors: new Set(), sources: new Set(), fanout: new Set(), urls: new Map(), n: 0, m: 0 }; const nm = AVM.named(r); q.engines[r.engine] = !AVM.tb(r.answered) ? (r.error ? 'error' : 'none') : AVM.tb(r.cited) ? 'cited' : nm ? 'mentioned' : 'absent';
    if (AVM.tb(r.answered)) { q.n++; if (nm) { q.m++; q.named_run = true; } list(r.competitors).filter(notList).forEach(d => q.competitors.add(d)); list(r.sources).forEach(d => q.sources.add(d)); String(r.fanout || '').split(' | ').filter(Boolean).forEach(f => q.fanout.add(f));
      for (const c of citedOf(r)) { const x = q.urls.get(c.u) || { u: c.u, t: c.t || '', n: 0, engines: new Set() }; x.n++; x.engines.add(r.engine); if (!x.t && c.t) x.t = c.t; q.urls.set(c.u, x); } } byQ.set(r.prompt_id, q); }
  for (const u of unitsAll) { if (!u.pulse) continue; const q = byQ.get(u.prompt_id); if (!q) continue; q.n++; if (u.named) q.m++; }   // F1b: the pulse answers by their own reading (named, not "named or cited")
  for (const e of p.engines) if (MONTHLY.includes(e) && !Rall.some(r => r.engine === e)) for (const q0 of byQ.values()) if (!(e in q0.engines)) q0.engines[e] = 'monthly';   // asked on the month's full run
  // client reports 2026-11-16 (INV1 F1): every question carries its OWN search (the prompt row's keyword: "best ai automation services dubai"),
  // beside the panel topic it was built around ("ai automation services", usually the search of a page the client already has)
  const questions = [...byQ.entries()].map(([id, q]) => { const m0 = meta.get(id) || {}; return { prompt_id: id, prompt: q.prompt, kind: q.kind, topic: q.topic, keyword: AQ.keywordOf({ keyword: m0.keyword, topic: q.topic, prompt: q.prompt }), stage: m0.stage || '', cluster: m0.cluster || q.topic || '', volume: m0.volume == null ? null : Number(m0.volume), engines: q.engines,
    won: !!q.named_run, win_rate: q.n ? pct(q.m, q.n) : 0, samples: q.n, competitors: [...q.competitors].slice(0, 6), sources: [...q.sources].filter(h => h !== p.domain).slice(0, 5), fanout: [...q.fanout].slice(0, 6),
    // B8-4 (2026-10-15, benchmark area 8, INVARIANTS rule 1): a per-question rate off one or two answers is not a rate. With an
    // 8-question panel on the weekly engines a question can carry a single answer, and "0%" read exactly like a question the
    // business reliably loses — which is what then picked the top actions and the ready-to-send API bodies below.
    win: rateOf(q.m, q.n, { min: MIN_Q_SAMPLES }), decided: q.n >= MIN_Q_SAMPLES,
    cited_urls: [...q.urls.values()].sort((a, b) => b.n - a.n).slice(0, 6).map(x => ({ u: x.u, t: x.t, n: x.n, engines: [...x.engines] })) }; });
  // B8-4: a gap is a question we have enough answers to say we lose. The rest are named as undecided, with what they would need.
  const lostQ = questions.filter(q => !q.won && q.kind !== 'brand' && q.competitors.length).sort((a, b) => (Number(b.volume) || 0) - (Number(a.volume) || 0));
  const gaps = lostQ.filter(q => q.decided).slice(0, 8);
  const undecided = lostQ.filter(q => !q.decided).slice(0, 8).map(q => ({ prompt_id: q.prompt_id, prompt: q.prompt, samples: q.samples, volume: q.volume, competitors: q.competitors, why: q.win.why }));
  // buyer stages and topic clusters: where the business is visible and where it is not
  const group = (key) => { const g = new Map(); for (const q of questions.filter(x => x.kind !== 'brand')) { const k = String(q[key] || 'other').toLowerCase(); const x = g.get(k) || { key: k, questions: 0, volume: 0, n: 0, m: 0, rivals: new Map() }; x.questions++; x.volume += Number(q.volume) || 0; x.n += q.samples; x.m += Math.round(q.win_rate * q.samples / 100); q.competitors.forEach(c => x.rivals.set(c, (x.rivals.get(c) || 0) + 1)); g.set(k, x); }
    return [...g.values()].map(x => ({ key: x.key, questions: x.questions, volume: x.volume, samples: x.n, mention_rate: pct(x.m, x.n), leader: [...x.rivals.entries()].sort((a, b) => b[1] - a[1]).map(([d]) => d)[0] || '' })).sort((a, b) => b.volume - a.volume || b.questions - a.questions); };
  const clusters = { stages: group('stage'), clusters: group('cluster').slice(0, 12) };
  // ---- G6 (2026-10-18, AI_VISIBILITY_SPEC.md §10): rates per engine x topic cluster x buyer role x market x funnel stage ------------
  // Every segment counts this run's answers on the weekly engines (the headline's base: no brand question, no monthly engine) plus the
  // daily pulse's answers of its questions, with its 95% Wilson range, and says "too few answers" under MIN_RATE_SAMPLES. Share of voice
  // per segment is yours out of yours plus the businesses AI named instead, in the same answers (the weekly answers: the pulse stores
  // site-level competitor counts only). A segment's change is tested only against a comparable earlier panel, and the whole family of
  // segment tests is corrected together with Benjamini-Hochberg (_ai_stats.js bh: why not Holm is written there).
  const SEG_DIMS = { engine: (q, e) => e, cluster: (q) => String(q.cluster || q.topic || 'other').toLowerCase(), persona: (q) => String(q.persona || '').trim() || 'any buyer',
    market: (q) => q.market || p.own_market || '', stage: (q) => q.stage || 'other' };
  const SEG_CROSS = [['cluster', 'persona'], ['engine', 'cluster'], ['market', 'cluster']];
  // E6 (F1b, 2026-10-23): a segment is measured from the SAME units as the headline (this run's answers on the weekly engines and the pooled
  // pulse answers, each with its own competitors), so every segment's share of voice uses the headline's definition and, for any one
  // dimension, the segments add back to the headline exactly (sov_self and sov_mentions are stored so a reader can check it). The pulse used
  // to add its mentions to a segment's numerator and nothing to its denominator: 76.5% per segment against 44.8% headline on the same data.
  const segAcc = new Map();
  const segBump = (dim, key, u) => { const id = dim + '|' + key; const s = segAcc.get(id) || { dim, key, units: [], q: new Set() }; s.units.push(u); s.q.add(u.prompt_id); segAcc.set(id, s); };
  const segKeys = (q, e) => { const v = {}; for (const [d, f] of Object.entries(SEG_DIMS)) v[d] = f(q, e);
    return [...Object.keys(SEG_DIMS).map(d => [d, v[d]]), ...SEG_CROSS.map(([a, b]) => [a + ' x ' + b, v[a] + ' · ' + v[b]])]; };
  for (const u of U) { const m0 = meta.get(u.prompt_id) || {}; const q = { ...m0, topic: u.topic || m0.topic || '' };
    for (const [d, key] of segKeys(q, u.engine)) segBump(d, key, u); }
  const SOV_BASIS = 'your mentions out of yours plus every competitor named, in the same answers as the headline (this run on the weekly engines + the pooled pulse answers)';
  const segRows = [...segAcc.values()].map(s => { const g = AVM.agg(s.units); const r0 = rateOf(g.named, g.n);
    const lc = new Map(); for (const u of s.units) for (const x of (u.rivals || [])) lc.set(x.id, (lc.get(x.id) || 0) + 1);
    const leader = [...lc.entries()].sort((a, b) => b[1] - a[1])[0];
    return { dim: s.dim, key: s.key, questions: s.q.size, n: g.n, k: g.named, cited: g.cited, pulse_n: s.units.filter(u => u.pulse).length, rate: r0.rate, ci: r0.ci, enough: r0.enough, why: r0.why,
      sov: g.sov, sov_answers: g.sov_n, sov_self: g.sov_self, sov_mentions: g.sov_mentions, sov_basis: SOV_BASIS, leader: leader ? leader[0] : '',
      // the place in the answers, with "too few answers" (null) under the floor: the mean place needs 12 placed answers, the rates 12 answers
      avg_position: g.position_enough ? g.avg_position : null, position_answers: g.position_n, first_rate: g.enough ? g.first_rate : null, pos_visibility: g.enough ? g.pos_visibility : null }; });
  // demand: AI searches a month behind the panel, and the estimated share of them that name the business (volume x win rate; an estimate)
  const demand = questions.filter(q => q.kind !== 'brand' && q.volume != null);
  const demand_total = demand.reduce((s, q) => s + (Number(q.volume) || 0), 0), ai_impressions = Math.round(demand.reduce((s, q) => s + (Number(q.volume) || 0) * q.win_rate / 100, 0));
  const lost_demand = gaps.reduce((s, g) => s + (Number(g.volume) || 0), 0);
  // what AI searched to write its answers (fan-out queries): pages that answer these get read and cited
  const fan = new Map(); for (const r of ansAll) for (const f of String(r.fanout || '').split(' | ').filter(Boolean)) { const k = f.toLowerCase().trim(); const x = fan.get(k) || { query: f.trim(), count: 0, engines: new Set(), questions: new Set() }; x.count++; x.engines.add(ENG[r.engine] || r.engine); x.questions.add(r.prompt); fan.set(k, x); }
  const fanout = [...fan.values()].sort((a, b) => b.count - a.count).slice(0, 15).map(x => ({ query: x.query, count: x.count, engines: [...x.engines], questions: [...x.questions].slice(0, 2) }));
  // brand recognition (the brand question, monthly)
  const bAns = RB.filter(r => r.answered); let brand = { asked: RB.length, answered: bAns.length, known: bAns.filter(r => AVM.named(r)).length, engines: bAns.filter(r => AVM.named(r)).map(r => ENG[r.engine] || r.engine) };
  if (!RB.length && p.carried) { const kb = Object.entries(carriedE).filter(([, v]) => v && v.knows_brand != null); brand = { asked: 0, answered: kb.length, known: kb.filter(([, v]) => v.knows_brand).length, engines: kb.filter(([, v]) => v.knows_brand).map(([k]) => ENG[k] || k), carried: true, checked_at: p.carried.checked_at };
    for (const [k, v] of kb) if (engines[k] && !engines[k].carried) engines[k].knows_brand = v.knows_brand; }
  // ---- B8-10 (2026-10-17, wave 3, benchmark area 8): recognition was a 2-of-5 MAJORITY RULE over at most six engines, one answer each,
  // with no interval - and it raised "Only N of M AI assistants recognise ..." as a medium alert. It is now what it is: a count with
  // its denominator and the same 95% Wilson range every other rate carries, and no verdict. `brand_known` stays in the payload as
  // null (no verdict drawn), so nothing downstream reads a majority it was never entitled to.
  brand.ci = brand.answered ? wilson(brand.known, brand.answered) : null;
  brand.basis = brand.answered ? (brand.carried ? 'carried' : 'measured') : 'not_available';
  brand.note = !brand.answered ? 'The brand question was not answered this month, so recognition was not measured.'
    : brand.known + ' of ' + brand.answered + ' AI assistant' + (brand.answered === 1 ? '' : 's') + ' asked directly about ' + (p.business_name || p.domain) + ' named it (95% range ' + brand.ci[0] + '–' + brand.ci[1] + '%'
      + (brand.carried ? ', from the month\'s full run of ' + String(brand.checked_at || '').slice(0, 10) : '') + ').'
      + (brand.answered < MIN_RATE_SAMPLES ? ' One answer per assistant is too few to call this a rate, so no verdict is drawn from it.' : '');
  const brand_known = null;   // B8-10: no verdict (it was a majority of the assistants asked)
  // perception: sentiment of the answers that name the business, the words AI uses for it, wrong claims (Answer Analyst)
  const sRows = ansAll.filter(r => AVM.named(r) && r.sentiment);   // F1b: the answers that NAME you
  const pos = sRows.filter(r => r.sentiment === 'positive').length, neg = sRows.filter(r => r.sentiment === 'negative').length;
  const sentiment_score = sRows.length ? Math.round(100 * (pos - neg) / sRows.length) : null;
  const descriptors = new Map(); ajobs.forEach((j, i) => { if (j.site_id !== p.site_id) return; const o = aouts[i] && !aouts[i].error ? parseJ(aouts[i].output) : null; for (const d of ((o && o.descriptors) || [])) { const k = String(d || '').trim().toLowerCase(); if (k && k.length <= 60) descriptors.set(k, (descriptors.get(k) || 0) + 1); } });
  // CR1201-CLAIM (client report 2026-12-01, devaicon.com issues 2 and 4): what AI gets wrong is built from the NEWEST answer of each question
  // and engine, every claim judged again against the facts on file NOW (AIC.judge: unknown or true is never "wrong"), and a claim made by an
  // answer this run did not ask again (the monthly brand question, a monthly engine) is carried until that engine answers that question
  // again: it ends when a newer answer no longer says it, never because a weekly run did not ask. Each claim says when it was said, how
  // often its question is asked (cadence) and when next (next_ask), the distinctive words a website could still carry (markers) and the
  // client's own pages the answer cited (pages), so the app can check the client's website for the old text.
  const sheetNow = AIC.planSheet(p);
  const claimKey = (t) => AIC.split(t).claim.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);
  const cadenceOf = (r) => (r.kind === 'brand' || MONTHLY.includes(r.engine)) ? 'monthly' : 'weekly';
  const newestAns = new Map(); for (const r of ansAll) { const k = r.prompt_id + '|' + r.engine; const o = newestAns.get(k); if (!o || String(r.checked_at || '') > String(o.checked_at || '')) newestAns.set(k, r); }
  const ownPages = (r) => { let c = []; try { c = JSON.parse(r.cited_json || '[]'); } catch (e) {} const u = (Array.isArray(c) ? c : []).filter(x => x && x.role === 'self' && x.url).map(x => String(x.url));
    return [...new Set(u.length ? u : String(r.our_urls || '').split(/\s+/).filter(Boolean))].slice(0, 6); };
  const issueMap = new Map(); let claimsDropped = 0; const droppedNow = new Set();   // review round 2 (N-M3): what the AI said again but our judge drops
  for (const r of [...newestAns.values()].filter(r => r.issues)) for (const it of String(r.issues).split(' | ').filter(Boolean)) {
    const sp = AIC.split(it); const j = AIC.judge(sp, sheetNow); if (!j.keep) { claimsDropped++; droppedNow.add(claimKey(it)); continue; }
    const k = claimKey(it); const cad = cadenceOf(r); const at = String(r.checked_at || p.checked_at || '');
    const x = issueMap.get(k) || { text: it, claim: sp.claim, correct: sp.correct, engines: new Set(), engine_keys: new Set(), questions: new Set(), prompt_ids: new Set(), pairs: new Set(), pages: new Set(), seen_at: '', cadence: 'weekly', markers: j.markers.map(m => m.text) };
    x.engines.add(ENG[r.engine] || r.engine); x.engine_keys.add(r.engine); x.questions.add(r.prompt); x.prompt_ids.add(r.prompt_id); x.pairs.add(r.prompt_id + '|' + r.engine); for (const u of ownPages(r)) x.pages.add(u);
    if (at > x.seen_at) x.seen_at = at; if (cad === 'monthly') x.cadence = 'monthly'; issueMap.set(k, x); }
  const fact_check0 = (() => { const mj = ajobs.filter(j => j.site_id === p.site_id); const an = ajobs.some((j, k) => j.site_id === p.site_id && aouts[k] && !aouts[k].error); return !mj.length || !an ? 'not_checked' : mj.every(j => j.facts_ok === false) ? 'no_facts' : 'checked'; })();
  const prevPer = ((p.previous || {}).perception || {});
  const prevIssues = new Set((prevPer.issues || []).map(x => claimKey(String(x.text || ''))));
  // CR1201 review M6: which (question, engine) this run asked AND the analyst read, by the question's stable id (the text for older claims)
  const askedRows = [...newestAns.values()].filter(r => !r.error && (AAD.analysed(r) || r._analysed));
  const askedBy = new Map(); for (const r of askedRows) { askedBy.set(String(r.prompt_id) + '|' + r.engine, r); askedBy.set('t:' + String(r.prompt) + '|' + (ENG[r.engine] || r.engine), r); }
  const issuesNow = [...issueMap.entries()].map(([k, x]) => ({ text: x.text, claim: x.claim, correct: x.correct, engines: [...x.engines], engine_keys: [...x.engine_keys], questions: [...x.questions].slice(0, 2), prompt_ids: [...x.prompt_ids].slice(0, 4),
    pairs: [...x.pairs].slice(0, 8), seen_at: x.seen_at, cadence: x.cadence, next_ask: AIC.nextAsk(x.seen_at, x.cadence), markers: x.markers, pages: [...x.pages].slice(0, 6), new: !prevIssues.has(k), carried: false }));
  // carried (review M2 / M6, round 2): last run's claims are carried whatever that run's fact check said, until one of these, each recorded
  // in perception.closed (no cap) so the app can end the step with the right words:
  //   'facts'          the AI said it again in a newest answer this run, and our judge drops it with the facts now;
  //   'answered'       every (question, engine) pair that SAID it and the panel still asks was answered again, read by the analyst, and none
  //                    of those answers carries the claim's words (an answer that still carries them keeps it carried, seen again);
  //   'retired'        none of the questions that said it is on the panel any more; 'engine_removed': none of the engines is configured;
  //   'expired'        no newer answer could be read for 62 days.
  const claimPanelIds = new Set((p.prompts || []).map(q => String(q.prompt_id || ''))), claimPanelText = new Set((p.prompts || []).map(q => String(q.prompt || '')));
  const claimEng = new Set(p.engines || []); const claimEngName = new Set([...claimEng].map(e => ENG[e] || e));
  const closed = []; const nowT = Date.parse(String(p.checked_at || '')) || Date.now();
  const closeAs = (x, reason) => { closed.push({ text: String(x.text), reason, at: String(p.checked_at || '') }); };
  const carriedIssues = (prevPer.issues || []).filter(x => x && x.text && !issueMap.has(claimKey(String(x.text)))).map(x => {
    if (droppedNow.has(claimKey(String(x.text)))) { claimsDropped++; closeAs(x, 'facts'); return null; }
    const ids = (x.prompt_ids || []).map(String), eks = (x.engine_keys || []).map(String), qs = (x.questions || []).map(String), es = (x.engines || []).map(String);
    // the pairs that said it (stored since round 2); a claim from before: its questions x engines by text
    const pairs = (x.pairs || []).length ? (x.pairs || []).map(v => { const i = String(v).lastIndexOf('|'); return { q: String(v).slice(0, i), e: String(v).slice(i + 1), id: String(v) }; })
      : ids.length && eks.length ? ids.flatMap(q => eks.map(e => ({ q, e, id: q + '|' + e })))   // a claim stored in the first review round: its ids
      : qs.flatMap(q => es.map(e => ({ q, e, id: 't:' + q + '|' + e, text: true })));
    const qLive = (pr) => (pr.text ? claimPanelText.has(pr.q) : claimPanelIds.has(pr.q)), eLive = (pr) => (pr.text ? claimEngName.has(pr.e) : claimEng.has(pr.e));
    if (!pairs.some(qLive)) { closeAs(x, 'retired'); return null; }
    // review round 2 (N-M4): only the pairs the panel really asks: the brand question is never asked on AI Overview / Copilot
    const brandQ = new Set((p.prompts || []).filter(q => q.kind === 'brand').flatMap(q => [String(q.prompt_id), String(q.prompt)]));
    const askable = (pr) => !(brandQ.has(pr.q) && ['ai_overview', 'copilot', 'Google AI Overview', 'Copilot'].includes(pr.e));
    const live = pairs.filter(pr => qLive(pr) && eLive(pr) && askable(pr));
    if (!live.length) { closeAs(x, 'engine_removed'); return null; }
    let seen = String(x.seen_at || (p.previous || {}).checked_at || '');
    const sp = AIC.split(String(x.text)); const j = AIC.judge(sp, sheetNow); if (!j.keep) { claimsDropped++; closeAs(x, 'facts'); return null; }
    if (fact_check0 === 'checked' && live.every(pr => askedBy.has(pr.id))) {
      const still = live.map(pr => askedBy.get(pr.id)).filter(r => j.markers.length && AIC.found(j.markers, AIC.pageText(String(r.answer_text || r._text || ''))).length);
      if (!still.length) { closeAs(x, 'answered'); return null; }
      seen = still.map(r => String(r.checked_at || '')).sort().pop() || seen;   // the answer still carries its words: seen again, still carried
    }
    if (Date.parse(seen) && nowT - Date.parse(seen) > 62 * 864e5) { closeAs(x, 'expired'); return null; }
    const cad = x.cadence === 'monthly' || x.cadence === 'weekly' ? x.cadence : 'monthly';
    return { text: String(x.text), claim: sp.claim, correct: sp.correct, engines: es, engine_keys: eks, questions: qs.slice(0, 2), prompt_ids: ids.slice(0, 4), pairs: (x.pairs || []).map(String).slice(0, 8),
      seen_at: seen, cadence: cad, next_ask: AIC.nextAsk(seen, cad), markers: j.markers.map(m => m.text), pages: (x.pages || []).map(String).slice(0, 6), new: false, carried: true }; }).filter(Boolean);
  // review L3: the carried claims are never cut by the cap (a cut one would end without an answer)
  const issues = [...issuesNow.slice(0, Math.max(5, 10 - carriedIssues.length)), ...carriedIssues.slice(0, 10)];
  // G10 (2026-10-11): what AI gets wrong is only ever "none" when there was a fact sheet to check against. With fewer than two
  // checkable facts on file (Analyst Jobs sets fact_check off) the result is "not checked" — the owner has to fill the business
  // profile first — and the same when no answer reached the analyst at all.
  const myJobs = ajobs.filter(j => j.site_id === p.site_id);
  const analysed = ajobs.some((j, k) => j.site_id === p.site_id && aouts[k] && !aouts[k].error);
  const fact_check = !myJobs.length || !analysed ? 'not_checked' : myJobs.every(j => j.facts_ok === false) ? 'no_facts' : 'checked';
  const perception = { analysed: sRows.length, positive: pos, neutral: sRows.length - pos - neg, negative: neg, score: sentiment_score, descriptors: [...descriptors.entries()].sort((a, b) => b[1] - a[1]).map(([d]) => d).slice(0, 10),
    negatives: sRows.filter(r => r.sentiment === 'negative').slice(0, 4).map(r => ({ engine: ENG[r.engine] || r.engine, prompt: r.prompt, excerpt: r.excerpt })), issues, claims_dropped: claimsDropped, closed, sheet_used: { services: (p.services || []).slice(0, 30), accreditation: p.accreditation || '' },   /* CR1201-CLAIM: how many analyst claims the judge left out (for us), the claims that ended and why, and the parts of the fact sheet the app does not hold (review M4) */
    fact_check, fact_check_note: fact_check === 'checked' ? '' : fact_check === 'no_facts' ? 'What AI says about you was not checked: nothing on file can judge what the answers claim — fill the business profile (city, address, phone, price range) and the next run checks every answer against it. Your country and the services read off your website are context, not facts to check a claim against.' : 'What AI says about you was not checked this run (no answer reached the analyst).' };
  // AI referral traffic (GA4): what the answers are worth
  let traffic = null; const tq = treq.map((q, i) => ({ q, r: tres[i] || {} })).filter(x => x.q.site_id === p.site_id);
  if (tq.length) { const errs = []; const R_ = {};
    for (const { q, r } of tq) { const e = gErr(r); if (e) { errs.push(q.kind + ': ' + e); continue; } const dims = (r.dimensionHeaders || []).map(h => h.name), mets = (r.metricHeaders || []).map(h => h.name);
      R_[q.kind] = (r.rows || []).map(row => { const o = {}; dims.forEach((d, j) => o[d] = ((row.dimensionValues || [])[j] || {}).value); mets.forEach((m, j) => o[m] = Number(((row.metricValues || [])[j] || {}).value) || 0); return o; }); }
    const sum = (rs) => rs.reduce((t, x) => ({ sessions: t.sessions + (x.sessions || 0), engaged: t.engaged + (x.engagedSessions || 0), key_events: t.key_events + (x.keyEvents || 0), revenue: t.revenue + (x.totalRevenue || 0), users: t.users + (x.totalUsers || 0) }), { sessions: 0, engaged: 0, key_events: 0, revenue: 0, users: 0 });
    const src0 = R_.ai_sources || [], ch = R_.channels || [];
    const curS = src0.filter(x => x.dateRange !== 'previous'), prevS = src0.filter(x => x.dateRange === 'previous');
    const byA = new Map(); for (const x of curS) { const a = assistantOf(x.sessionSource); const t = byA.get(a) || []; t.push(x); byA.set(a, t); }
    const prevByA = new Map(); for (const x of prevS) { const a = assistantOf(x.sessionSource); prevByA.set(a, (prevByA.get(a) || 0) + (x.sessions || 0)); }
    const cur = sum(curS), prev = sum(prevS);
    const chCur = ch.filter(x => x.dateRange !== 'previous'), all = sum(chCur), org = sum(chCur.filter(x => x.sessionDefaultChannelGroup === 'Organic Search'));
    const weekly = new Map(); for (const x of (R_.ai_daily || [])) { const d = String(x.date || '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue; const w = weekOf(d); const t = weekly.get(w) || { week: w, sessions: 0, key_events: 0, revenue: 0 }; t.sessions += x.sessions || 0; t.key_events += x.keyEvents || 0; t.revenue += x.totalRevenue || 0; weekly.set(w, t); }
    const cpaths = new Set(our_pages.map(x => String(x.url).replace(/^https?:\/\/[^\/]+/i, '').replace(/\/$/, '') || '/'));
    traffic = { period: tq[0].q.period, connected: !errs.length || !!src0.length || !!ch.length, error: errs.join('; ') || null, ...cur, prev_sessions: prev.sessions, prev_key_events: prev.key_events, prev_revenue: prev.revenue,
      change_pct: prev.sessions ? Math.round(100 * (cur.sessions - prev.sessions) / prev.sessions) : null, share_of_sessions: all.sessions ? Math.round(1000 * cur.sessions / all.sessions) / 10 : 0,
      conv_rate: cur.sessions ? Math.round(1000 * cur.key_events / cur.sessions) / 10 : 0, organic_conv_rate: org.sessions ? Math.round(1000 * org.key_events / org.sessions) / 10 : 0, organic_sessions: org.sessions, total_sessions: all.sessions,
      assistants: [...byA.entries()].map(([name, rs]) => ({ name, ...sum(rs), prev_sessions: prevByA.get(name) || 0 })).sort((a, b) => b.sessions - a.sessions),
      landing: (R_.ai_landing || []).map(x => ({ page: x.landingPage || '/', sessions: x.sessions || 0, key_events: x.keyEvents || 0, revenue: x.totalRevenue || 0, cited_by_ai: cpaths.has(String(x.landingPage || '/').replace(/\?.*$/, '').replace(/\/$/, '') || '/') })).slice(0, 15),
      weekly: [...weekly.values()].sort((a, b) => a.week.localeCompare(b.week)).slice(-12) }; }
  else if (!p.ga4_property_id) traffic = { connected: false, error: 'GA4 is not connected for this site (connect it through "Track my site"; the Site Tracker detects the property)' };
  // AI crawler access
  const acc = access.find(a => a.site_id === p.site_id) || null;
  // the AI-answer database: market view (who AI cites for the main topic), market-wide index (your share against the competitors), questions citing you
  const mine = reqs.map((q, i) => ({ q, r: resps[i] })).filter(x => x.q.site_id === p.site_id);
  let market = null; const mk = mine.find(x => x.q.engine === 'market');
  if (mk) { const t = task0(mk.r); const res = (t.result || [])[0] || null;
    const items = (res && res.items) || []; const tot = res && res.total ? (Array.isArray(res.total.platform) ? (res.total.platform[0] || {}) : res.total) : ((res && res.aggregated_metrics && res.aggregated_metrics.total) || {});
    const val = (x, k) => ((x.location || [])[0] || {})[k] || (x.total || {})[k] || x[k] || 0;
    const ls = items.map(x => ({ domain: normD(x.domain || x.key), mentions: val(x, 'mentions'), ai_search_volume: val(x, 'ai_search_volume') })).filter(x => x.domain);
    market = { keyword: p.market_keyword, checked_at: p.checked_at.slice(0, 10), total_mentions: tot.mentions || null, ai_search_volume: tot.ai_search_volume || null, top: ls.slice(0, 12), you: ls.findIndex(x => x.domain === p.domain || x.domain.endsWith('.' + p.domain)) + 1 || null, error: t.status_code && t.status_code !== 20000 ? t.status_message : null }; }
  else if (p.previous && p.previous.market) market = { ...p.previous.market, carried: true };
  let index = null;
  const ix = mine.filter(x => /^index_/.test(x.q.engine));
  if (ix.length) { index = { checked_at: p.checked_at.slice(0, 10), platforms: [], brands: [], questions: [], answers_citing_you: 0, errors: [] }; const brandMap = new Map();
    for (const { q, r } of ix) { const t = task0(r); if (t.status_code !== 20000) { index.errors.push(q.engine + ' ' + q.topic + ': ' + (t.status_message || 'no response')); continue; } const res = (t.result || [])[0] || {};
      // R14 (2026-10-13): `you` comes from a DOMAIN match only — a name-only row ("name:Tech&") is never this website, whatever the index matched it against
      if (q.engine === 'index_sov') { index.platforms.push(q.topic); for (const it of (res.items || [])) { const key = String(it.key || ''); const tot = it.total || ((it.platform || [])[0]) || {}; const b = brandMap.get(key) || { key, domain: key.startsWith('name:') ? '' : key, name: key.startsWith('name:') ? key.slice(5) : '', you: !key.startsWith('name:') && (key === p.domain || normD(key) === p.domain || normD(key).endsWith('.' + p.domain)), mentions: 0, ai_search_volume: 0 };
        b.mentions += Number(tot.mentions) || 0; b.ai_search_volume += Number(tot.ai_search_volume) || 0; brandMap.set(key, b); } }
      else { index.answers_citing_you += Number(res.total_count) || 0; for (const it of (res.items || []).slice(0, 20)) index.questions.push({ question: String(it.question || '').slice(0, 200), volume: Number(it.ai_search_volume) || 0, platform: it.platform || q.topic, model: it.model_name || '', sources: (it.sources || []).map(s => normD(s.domain)).filter(Boolean).slice(0, 5) }); } }
    const doms = [...brandMap.values()].filter(b => b.domain); const totM = doms.reduce((s, b) => s + b.mentions, 0), totV = doms.reduce((s, b) => s + b.ai_search_volume, 0);
    // R14: a row the index matched by name alone is judged before it is shown — a name shorter than the brand-token bar, or one claiming
    // orders of magnitude more answers than this run measured and than any website in the same table, is dropped with its reason; a
    // distinctive one is kept, labelled "not matched to your website" and left out of the share arithmetic (it never had a share).
    const peerMax = doms.reduce((m, b) => Math.max(m, b.mentions), 0);
    const nameDropped = [];
    const kept = [...brandMap.values()].filter(b => {
      if (b.domain) return true;
      const v = indexNameRow(b.name, b.mentions, { peer_max: peerMax, measured_mentions: mentioned });
      if (!v.ok) { nameDropped.push({ name: b.name, mentions: b.mentions, ai_search_volume: b.ai_search_volume, why: v.why }); return false; }
      b.name_only = true; b.name_note = v.why; return true;
    });
    index.brands = kept.map(b => ({ ...b, share: b.domain ? pct(b.mentions, totM) : null, volume_share: b.domain ? pct(b.ai_search_volume, totV) : null })).sort((a, b) => b.mentions - a.mentions);
    index.name_rows_dropped = nameDropped.sort((a, b) => b.mentions - a.mentions).slice(0, 5);
    const youI = index.brands.find(b => b.you) || null; index.sov = youI ? youI.share : null; index.impressions = youI ? youI.ai_search_volume : 0;
    index.name_mentions = (index.brands.find(b => b.name_only && normD(b.name) === normD(p.business_name)) || {}).mentions || 0;
    index.questions = index.questions.sort((a, b) => b.volume - a.volume).slice(0, 15); }
  else if (p.previous && p.previous.index) index = { ...p.previous.index, carried: true };
  // questions people ask AI about the topics that the panel does not track yet (discovery), and the searches AI ran (fan-out)
  const tracked = new Set(p.prompts.map(q => String(q.prompt).toLowerCase()));
  const suggestions = []; dreq.forEach((q, i) => { if (q.site_id !== p.site_id || q.kind !== 'discover') return; const t = task0(dres[i]); if (t.status_code !== 20000) return; for (const it of (((t.result || [])[0] || {}).items || [])) { const qq = String(it.question || '').trim(); if (qq.split(/\s+/).length < 3 || tracked.has(qq.toLowerCase())) continue; suggestions.push({ question: qq, volume: Number(it.ai_search_volume) || 0, platform: q.platform, you_cited: (it.sources || []).some(s => normD(s.domain) === p.domain || normD(s.domain).endsWith('.' + p.domain)) }); } });
  const sugg = [...new Map(suggestions.sort((a, b) => b.volume - a.volume).map(s => [s.question.toLowerCase(), s])).values()].slice(0, 12);
  // changes vs last week that are statistically real, alerts
  const prev = p.previous; const mention_rate = pct(mentioned, samples), citation_rate = pct(cited, samples);
  const [mention_lo, mention_hi] = W2CI.headline.named_rate.lo != null ? [W2CI.headline.named_rate.lo, W2CI.headline.named_rate.hi] : wilson(mentioned, samples);   // W2-E2: clustered when measured
  // F1b: the score over the same units as every rate (the pulse answers scored one by one, by their own place), E7's weights
  const visibility_score = samples ? visibilityScore(U, (a) => volOf.get(a.prompt_id) || 0) : 0;
  // ---- B-L4 (2026-10-15, INVARIANTS rule 1, lineage_lint.py "like_for_like"): a delta compares like with like, or it is not a
  // delta. R19's shape on a different figure: the question panel is settable from 3 to 50, so a site that went from 8 questions
  // to 20 read as a collapse in share of voice and visibility when nothing about its visibility had moved; and a weekly check
  // asks fewer engines than the monthly full one, so the engine mix moves the same figures. Both are checked through the one
  // shared guard (RT, v5/code/_dfs_retry.js): the KIND of run first, because it explains more, then the panel the figures were
  // measured on, at R19's 20% drift. When they do not match there is no delta at all and `delta_not_compared` says why — the
  // report prints the reason where the arrows would have been, and every alert that reads a delta stays silent.
  // The KIND here is the set of engines the headline rates were counted over. It is NOT the run kind: a monthly full run asks
  // more engines than a weekly one, but `RC` above already leaves the monthly engines out of every rate for exactly that reason,
  // so weekly and full ARE comparable. What is not comparable is a changed engine list — switch Perplexity off and the rates move
  // on their own. A stored row says which engines it asked: the ones it did not are marked `carried`.
  // C-9 (re-rating 2026-10-17, exec 776): an engine that was ASKED but answered nothing counted in the set all the same — run 722's
  // Gemini had answered 0 of 7 (8 errors), so "compared with 2026-10-16 (… Gemini …)" set 54 answers on five engines against 28 on
  // four. An engine is in the set only when it was READ: it answered (samples, else answered, > 0), or some of its requests came back
  // without an error — the Google AI Overview "answers" only when Google shows one, and a week with none shown is a reading, not a
  // failure. An engine whose every request failed is out. A stored row of an older shape that records none of these fields keeps the
  // engine (unknown is not "none").
  const answeredOn = (v) => { const x = v || {}; if (x.samples == null && x.answered == null) return true;
    if ((Number(x.samples != null ? x.samples : x.answered) || 0) > 0) return true;
    const asked = Number(x.asked) || 0; return asked > 0 && (Number(x.errors) || 0) < asked; };
  const engSet = (obj) => Object.keys(obj || {}).filter(e => !MONTHLY.includes(e) && !(obj[e] || {}).carried && answeredOn(obj[e])).sort();
  const engNow = engSet(engines), engBefore = engSet(prev && prev.engines);
  const engText = (l) => l.map(e => ENG[e] || e).join(', ') || 'no engine';
  const panel = byQ.size, panel_before = prev ? Number(prev.prompts) || 0 : 0;
  const same_kind = prev ? RT.likeForLike(engNow.join('+'), engBefore.join('+'),
    { labels: { [engNow.join('+')]: engText(engNow), [engBefore.join('+')]: engText(engBefore) }, what: 'this week\'s figures and the stored ones' }) : null;
  const same_panel = prev ? RT.comparable(panel, panel_before, { unit: 'questions' }) : null;
  // G6 (2026-10-18): the same NUMBER of questions is not the same panel. With 500 questions the owner imports, edits and re-words them, and
  // the writer tops the panel up: a week whose questions are mostly new is a different measurement, whatever its size. The stored row now
  // keeps the ids it asked (panel_json); under 80% of them in common there is no delta at all, and the report says why.
  const nowIds = AIP.panelIds([...byQ.entries()].filter(([, q]) => q.kind !== 'brand').map(([id]) => id));
  const prevIds = prev && prev.panel && Array.isArray(prev.panel.ids) ? prev.panel.ids : null;
  const same_ids = prevIds ? AIP.overlap(nowIds, prevIds) : null;
  // F1b (2026-10-23): a row counted under another measurement rule is never compared - the deploy of a new rule is not a change in
  // visibility. It is checked first: it explains more than an engine or a panel change.
  const same_rule = prev ? (String(prev.rule_version || '') === AVM.RULE_VERSION ? (pulse_off_panel && !(prev.stats && prev.stats.headline_rule === HEAD_RULE)
      ? { comparable: false, why: 'measurement rule changed: this week starts a new baseline (the headline now counts the daily pulse answers to this week\'s questions only; ' + pulse_off_panel.answers + ' answer(s) to questions no longer on the panel were left out, and the earlier week counted such answers)' }
      : !(prev.stats && prev.stats.entity_rule === entRuleOf())   // FX-B RB-1: F-53's entity rule
        ? { comparable: false, why: 'measurement rule changed: this week starts a new baseline (' + entRuleWhy(prev.stats && prev.stats.entity_rule) + ', so share of voice, your place among the businesses named and the competitor table are counted afresh)' }
      : { comparable: true, why: '' })
    : { comparable: false, why: 'measurement rule changed: this week starts a new baseline (from ' + AVM.RULE_VERSION.replace(/^aivis-/, '') + ' "named in" counts the answers that name you, not the ones that only cite a page, and share of voice counts every competitor named)' }) : null;
  // R-E6 (2026-10-23, docs/ai-visibility-2026-10-23/REVIEW_ENGINE.md): the daily pulse's answers join the headline, so the engines the pulse asks
  // and whether it asks every question or a rotating sample are part of what the week measures. The week records them (panel_json.pulse); when
  // both weeks had pulse mornings and either changed, the two weeks are not compared (adding Perplexity to the pulse moved it from ~1 to ~7
  // samples a question inside the headline, which read as a change in visibility).
  const pulseComp = (rows) => ({ mornings: rows.length, engines: [...new Set(rows.flatMap(d => Object.entries(d.engines || {}).filter(([, v]) => (Number((v || {}).answered != null ? v.answered : (v || {}).samples) || 0) > 0).map(([e]) => e)))].sort(),
    modes: [...new Set(rows.map(d => String(d.sample_mode || 'full')))].sort() });
  const pulse_now = pulseComp(PR); const pulse_before = prev && prev.panel && prev.panel.pulse && typeof prev.panel.pulse === 'object' ? prev.panel.pulse : null;
  const same_pulse = (pulse_before && pulse_now.mornings > 0 && Number(pulse_before.mornings) > 0) ? (() => {
    const eb = (pulse_before.engines || []).slice().sort().join('+'), en = pulse_now.engines.join('+'); const mb = (pulse_before.modes || []).slice().sort().join('+'), mn = pulse_now.modes.join('+');
    if (eb !== en) return { comparable: false, why: 'the daily pulse asks different engines now (' + ((pulse_before.engines || []).map(e => ENG[e] || e).join(', ') || 'none') + ' then, ' + (pulse_now.engines.map(e => ENG[e] || e).join(', ') || 'none') + ' now), so the week mixes its answers differently' };
    if (mb !== mn) return { comparable: false, why: 'the daily pulse changed how it asks (' + (mb || 'none') + ' then, ' + (mn || 'none') + ' now: every question each morning or a rotating sample), so the week mixes its answers differently' };
    return { comparable: true, why: '' }; })() : null;
  const like = prev ? (!same_rule.comparable ? same_rule : !same_kind.comparable ? same_kind : (same_pulse && !same_pulse.comparable) ? same_pulse
    : (same_ids && same_ids.same === false) ? { comparable: false, why: 'only ' + Math.round(100 * same_ids.share) + '% of the questions asked now were asked then (' + same_ids.common + ' in common): a different panel, not a different result' }
    : same_panel) : null;
  // AI-FOCUS (2026-10-27, docs/ai-panel-focus-2026-10-27 §4.6): a panel that follows the client's focus moves, and the whole-panel rule above then
  // refuses every delta. The change is ALSO computed on the questions asked in both weeks (the earlier week's answers one by one, units_json), with
  // its own counts, and printed when the headline is not compared; a topic whose own questions did not move keeps its segment trend (below).
  const matched = prev ? (() => { let pr = null; try { pr = $('Load AI Visibility').all().map(i => i.json).find(v => v && v.site_id === p.site_id && String(v.run_id) === String(prev.run_id)) || null; } catch (e) { pr = null; }
    const x = pr ? AVX.unpackUnits(pr.units_json) : null;
    if (!x || x.rule_version !== AVM.RULE_VERSION) return { available: false, questions: 0, label: 'the earlier week did not keep its answers one by one under this measurement rule' };
    return same_kind.comparable ? AIF.matched(U.filter(u => !u.pulse && !MONTHLY.includes(u.engine)), x.units.filter(u => !MONTHLY.includes(u.engine))) : { available: false, questions: 0, label: 'the engines changed' }; })() : null;
  const delta_not_compared = prev && !like.comparable
    ? 'Not compared with ' + String(prev.checked_at || '').slice(0, 10) + ': ' + like.why + '.'
      + (matched && matched.available ? ' On the ' + matched.questions + ' questions asked both weeks you were named in ' + matched.rate + '% of answers, against ' + matched.rate_before + '% then (' + (matched.significant ? 'a real change' : 'within the normal ups and downs') + ').' : '') : '';
  // G6: the segment changes and the panel record need `like` (same engines, same questions) — they are computed here, after it
  // changes, per segment: only against a comparable panel (same engines, same questions), only with enough answers on both sides
  const prevSeg = new Map(((prev && prev.segments && prev.segments.rows) || []).map(s => [s.dim + '|' + s.key, s]));
  const segTests = []; const segChange = {};
  // AI-FOCUS: when only the panel moved (same rule, engines and pulse), a topic cluster whose OWN questions overlap 80% with the earlier week's
  // is still tested: adding a new ladder's questions does not erase the trend of the topics that did not change
  const panelOnly = !!(prev && !like.comparable && same_rule.comparable && same_kind.comparable && !(same_pulse && !same_pulse.comparable));
  const prevClusterIds = (prev && prev.panel && prev.panel.cluster_ids && typeof prev.panel.cluster_ids === 'object') ? prev.panel.cluster_ids : null;
  const ownSame = (s) => panelOnly && prevClusterIds && s.dim === 'cluster' && Array.isArray(prevClusterIds[s.key]) && !!AIF.topicOverlap([...((segAcc.get(s.dim + '|' + s.key) || {}).q || [])], prevClusterIds[s.key]).same;
  if (prev) for (const s of segRows) { if (!like.comparable && !ownSame(s)) continue; const b = prevSeg.get(s.dim + '|' + s.key); if (!b || !(Number(b.n) > 0)) continue;
    const qb = Number(b.questions) || 0; if (qb && Math.abs(s.questions - qb) / Math.max(s.questions, qb) > 0.2) { segChange[s.dim + '|' + s.key] = { tested: false, why: 'its questions changed (' + qb + ' then, ' + s.questions + ' now)' }; continue; }
    if (s.n < MIN_RATE_SAMPLES || Number(b.n) < MIN_RATE_SAMPLES) { segChange[s.dim + '|' + s.key] = { tested: false, why: 'too few answers to test a change (' + s.n + ' now, ' + b.n + ' before; ' + MIN_RATE_SAMPLES + ' needed on each side)' }; continue; }
    const t = changeOf(s.k, s.n, Number(b.k) || 0, Number(b.n)); segChange[s.dim + '|' + s.key] = { tested: true, delta: t.delta, z: t.z, n_before: Number(b.n), k_before: Number(b.k) || 0 };
    segTests.push({ id: s.dim + '|' + s.key, label: s.dim + ' ' + s.key, z: t.z }); }
  const seg_family = bh(segTests, 0.1);
  for (const s of segRows) { const c = segChange[s.dim + '|' + s.key]; if (!c) continue; const f = seg_family.by[s.dim + '|' + s.key];
    s.change = c.tested ? { delta: c.delta, z: c.z, n_before: c.n_before, p: f ? f.p : null, significant: !!(f && f.discovery), why: f ? f.why : '' } : { delta: null, significant: null, why: c.why }; }
  const segOrder = ['engine', 'cluster', 'persona', 'market', 'stage', 'cluster x persona', 'engine x cluster', 'market x cluster'];
  const segments = { rows: segOrder.flatMap(d => segRows.filter(s => s.dim === d).sort((a, b) => b.n - a.n).slice(0, d.indexOf(' x ') > 0 ? 60 : 40)),
    family: { method: seg_family.method, q: seg_family.q, tests: seg_family.tests, rejected: seg_family.rejected, note: seg_family.note },
    moves: segRows.filter(s => s.change && s.change.significant).sort((a, b) => Math.abs(b.change.delta) - Math.abs(a.change.delta)).slice(0, 12).map(s => ({ dim: s.dim, key: s.key, rate: s.rate, delta: s.change.delta, n: s.n, why: s.change.why })),
    too_few: segRows.filter(s => !s.enough && segOrder.slice(0, 5).includes(s.dim)).length,
    min_answers: MIN_RATE_SAMPLES, basis: 'measured', counted: 'the headline\'s answers: this run on the weekly engines + the pooled daily pulse answers (no brand question, no monthly engine); share of voice ' + SOV_BASIS.replace(/^your/, 'is your') };
  // the precision this panel buys, measured on this run and modelled for the panel as it is set
  const medCl = (() => { const xs = segRows.filter(s => s.dim === 'cluster').map(s => s.n).sort((a, b) => a - b); return xs.length ? xs[Math.floor(xs.length / 2)] : 0; })();
  const panel_cost = AIP.cost({ panel: Number(p.prompts_max) || nowIds.length + 1, engines: p.engines, pulse: p.pulse !== false, pulse_mode: p.pulse_mode, pulse_per_week: p.pulse_per_week });
  const panel_info = { ids: nowIds, size: nowIds.length, setting: Number(p.prompts_max) || null, engines: [...new Set(Rall.map(r => r.engine))].sort(), hash: AIP.panelHash(nowIds, [...new Set(Rall.map(r => r.engine))]),
    pulse: pulse_now,   // R-E6: the daily pulse's engines and sample mode this week, compared by the next week
    // AI-FOCUS: each topic cluster's own question ids (the next week compares a topic on its own questions) and the panel's changes this run
    cluster_ids: Object.fromEntries([...segAcc.values()].filter(x => x.dim === 'cluster').map(x => [x.key, [...x.q].slice(0, 500)])),
    events: ((p.focus || {}).events || []).slice(0, 6), focus_summary: String((p.focus || {}).summary || ''), matched,
    composition: Object.fromEntries(['cluster', 'persona', 'market', 'stage'].map(d => [d, Object.fromEntries(segRows.filter(s => s.dim === d).map(s => [s.key, s.questions]))])),
    overlap_with_previous: same_ids, half_width: { measured: { headline: samples ? Math.round(10 * (wilson(mentioned, samples)[1] - wilson(mentioned, samples)[0]) / 2) / 10 : null, headline_answers: samples, median_cluster: medCl ? AIP.halfWidth(medCl) : null, median_cluster_answers: medCl },
      achievable: { headline: panel_cost.half_width.headline, cluster: panel_cost.half_width.cluster, per_week: panel_cost.per_week, note: 'at the widest (a rate near 50%), with the panel and the daily pulse as they are set' } },
    pulse_per_week: panel_cost.per_week, executions: panel_cost.executions };
  // ---- B8-1 (2026-10-15, benchmark area 8, INVARIANTS rule 1): FOUR headline tiles printed an arrow and only ONE of them had been
  // tested. "Named in" carried its 95% range and a two-proportion z-test from v4.9; "Your pages cited", "Share of voice" and the
  // visibility score were subtractions printed in the same type, in the same row, from the same 33-54 answers — and the subject line
  // put the untested points in front of every reader before they opened the mail. Each one now goes through the same test and carries
  // its own verdict, in its own words. The share of voice is a proportion of a DIFFERENT denominator (yours out of yours plus the
  // competitors'), so it is tested on that denominator and not on the answer count, and the earlier run's competitor counts come from
  // the stored row itself rather than from reconstructing them out of a rounded percentage.
  const compTotalBefore = ((prev && prev.competitors) || []).reduce((s, c) => s + (Number(c.mentions) || 0), 0);
  const citedBefore = prev ? Math.round((Number(prev.citation_rate) || 0) * (prev.samples || 0) / 100) : 0;
  const score_band = scoreBand(U, (a) => volOf.get(a.prompt_id) || 0);
  // F1b (E19): the stored counts of the previous run (metrics_json) when it has them; share of voice, the score and the place are tested
  // on their standard errors over ANSWERS - one answer naming four rivals is one observation, not four
  const PS = (prev && prev.stats && prev.stats.rule_version === AVM.RULE_VERSION) ? prev.stats : null;
  const kPrev = PS && PS.named ? Number(PS.named.k) || 0 : (prev ? prev.mentioned_k : 0), nPrev = PS && PS.named ? Number(PS.named.n) || 0 : (prev ? prev.samples : 0);
  const cPrev = PS && PS.cited ? Number(PS.cited.k) || 0 : citedBefore;
  const halfSe = (h) => h == null ? null : Number(h) / 1.96;
  const tests = (prev && like.comparable) ? {
    mention_rate: changeOf(mentioned, samples, kPrev, nPrev),
    citation_rate: changeOf(cited, samples, cPrev, nPrev),
    share_of_voice: PS && PS.sov ? { ...AVM.seChange(H.sov, H.sov_se, H.sov_n, PS.sov.rate, PS.sov.se, PS.sov.n), basis: 'measured', samples: H.sov_n, samples_before: Number(PS.sov.n) || 0 }
      : { delta: null, z: null, p: null, significant: null, basis: 'not_available', why: 'the earlier run did not record its share of voice per answer' },
    visibility_score: PS && PS.score && PS.score.half != null && score_band.half != null ? (() => { const t = AVM.seChange(visibility_score, halfSe(score_band.half), score_band.n, PS.score.score, halfSe(PS.score.half), Number(PS.score.n) || 0, { min: 0 });
      return { ...t, basis: 'modelled', half: score_band.half, half_before: PS.score.half, why: t.why + '; judged against both runs\' own 95% bands (+/-' + score_band.half + ' points now, +/-' + PS.score.half + ' before)' }; })()
      : scoreChange(visibility_score, prev.visibility_score, score_band),
    avg_position: PS && PS.position ? { ...AVM.seChange(H.avg_position, H.position_n ? (Number(H.position_sd) || 0) / Math.sqrt(H.position_n) : null, H.position_n, PS.position.mean, PS.position.n ? (Number(PS.position.sd) || 0) / Math.sqrt(PS.position.n) : null, Number(PS.position.n) || 0, { min: 0 }), basis: 'measured' }
      : { delta: null, z: null, p: null, significant: null, basis: 'not_available', why: 'the earlier run did not record the place in its answers' } } : null;
  // W2-E2: the two rate tests treat answers to one question as one cluster: the pooled variance times each run's design effect (the earlier run's
  // from its metrics_json; this run's when it stored none), so a week of correlated answers does not read as a real change
  if (tests) for (const [k, key, kN, kB] of [['mention_rate', 'named_rate', mentioned, kPrev], ['citation_rate', 'cited_rate', cited, cPrev]]) { const t = tests[k]; if (!t || t.z == null || !samples || !nPrev) continue;
    const d1 = Number((W2CI.headline[key] || {}).deff) || 1, d0 = Number(((PS && PS.deff) || {})[key]) || d1; const p1 = kN / samples, p2 = kB / nPrev, pp = (kN + kB) / (samples + nPrev);
    const se = Math.sqrt(pp * (1 - pp) * (d1 / samples + d0 / nPrev)); if (!se) continue; const z = Math.round(100 * (p1 - p2) / se) / 100; const sig = Math.abs(z) >= 1.96 && Math.abs(t.delta) >= (t.min_points || 5);
    tests[k] = { ...t, z, significant: sig, z_unclustered: t.z, deff: Math.round(100 * (d1 + d0) / 2) / 100, why: (sig ? 'beyond sampling noise' : 'within sampling noise') + ' (z ' + z + ' with answers to one question counted as one cluster, design effect ' + d1 + (d0 !== d1 ? ' now and ' + d0 + ' before' : '') + '; ' + samples + ' answers now, ' + nPrev + ' before)' }; }
  const delta = (prev && like.comparable) ? { mention_rate: +(mention_rate - prev.mention_rate).toFixed(1), citation_rate: +(citation_rate - prev.citation_rate).toFixed(1), share_of_voice: H.sov == null || prev.share_of_voice == null ? null : +(share_of_voice - prev.share_of_voice).toFixed(1),   /* R-E12: no delta from an unmeasured share */
    visibility_score: prev.visibility_score == null ? null : +(visibility_score - prev.visibility_score).toFixed(1),
    // kept as the headline verdict the alerts and the subject read; `tests` holds the same answer for every other figure
    significant: tests && tests.mention_rate && tests.mention_rate.z != null ? tests.mention_rate.significant : (prev.samples ? significant(mentioned, samples, prev.mentioned_k, prev.samples) : null), tests } : null;   // W2-E2: the clustered test
  // ---- R84 (2026-10-16, re-rating defect C-8): say exactly what the headline counts. Exec 623 printed "8 buyer questions × 6 AI
  // engines · 74 answers" while the 74 were 7 buyer questions on the 5 weekly engines (33 this run + 41 from the pulse) — the 8th
  // question is the brand question (recognition only) and Claude, asked monthly, is shown per engine and kept out of the headline on
  // purpose (the week-on-week comparison depends on the weekly engine set). The words change, not the denominator.
  const buyerQ = new Set([...R.map(r => r.prompt_id), ...U.filter(u => u.pulse).map(u => u.prompt_id)].map(String)).size, brandQ = new Set(RB.map(r => r.prompt_id)).size;
  // FX-B RB-7: the pulse engines of the headline are the engines of the pulse answers it COUNTS (a morning's engine whose answers were all to
  // questions no longer on the panel is not in the headline); for a morning with nothing left out this is its engines that answered, as before
  const headEng = [...new Set([...RC.map(r => r.engine), ...PR.flatMap(d => d.sources_dropped ? d.detail.a.filter(Array.isArray).map(a => String(a[1])).filter(Boolean)
    : Object.entries(d.engines || {}).filter(([, v]) => (Number((v || {}).answered) || 0) > 0).map(([e]) => e))])];
  const monthlyOut = MONTHLY.filter(e => R.some(r => r.engine === e)).map(e => ({ engine: ENG[e] || e, answers: R.filter(r => r.engine === e && r.answered).length }));
  const came_back = Rall.filter(r => !r.error).length;
  const headline = { buyer_questions: buyerQ, brand_questions: brandQ, engines: headEng.map(e => ENG[e] || e), engine_count: headEng.length, run_answers: ans.length, pulse_answers: pulseN, samples,
    monthly_left_out: monthlyOut, brand_answers: RB.filter(r => r.answered).length, requests: Rall.length, came_back,
    text: samples + ' answers to the ' + buyerQ + ' buyer question' + (buyerQ === 1 ? '' : 's') + ' on the ' + headEng.length + ' weekly engine' + (headEng.length === 1 ? '' : 's')
      + (pulseN ? ' (' + ans.length + ' this run + ' + pulseN + ' from the daily pulse)' : '')
      + (monthlyOut.some(x => x.answers) ? '; ' + monthlyOut.filter(x => x.answers).map(x => x.engine + '\'s ' + x.answers + ' answer' + (x.answers === 1 ? '' : 's')).join(' and ') + ' (asked monthly) are shown per engine and not in the headline' : '')
      + (brandQ ? '; the brand question measures recognition only' : '') };
  // ---- R85 (2026-10-16, re-rating defect C-9): the AI search-volume lookup failed twice in exec 623 (HTTP 500 around task 50000
  // "Internal Error.", 50 s each) and the report said "0 questions with a volume" as if it had been read. A lookup that failed is
  // "not read", and the stored volumes (0 here, read on an earlier run) are named as stored, not as this month's.
  const innerMsg = (r) => { const t = task0(r); if (t.status_message && t.status_code !== 20000) return String(t.status_message); const er = (r || {}).error; const e = er ? String(typeof er === 'string' ? er : (er.message || JSON.stringify(er))) : (gErr(r) || '');
    const msgs = [...String(e).matchAll(/status_message[\\"]*:\s*[\\"]*([^\\"]+)/g)].map(m => m[1]).filter(x => !/^ok\.?$/i.test(x)); return msgs.length ? msgs[msgs.length - 1] : (e ? e.slice(0, 120) : 'no answer'); };
  const volQ = dreq.map((q, i) => ({ q, r: dres[i] })).filter(x => x.q.site_id === p.site_id && x.q.kind === 'volume');
  const volBad = volQ.filter(x => task0(x.r).status_code !== 20000);
  const volRetried = volBad.some(x => Number(((x.r || {}).__dfs || {}).retried) > 0);
  const volStored = [...meta.values()].filter(q => q.kind !== 'brand');
  const volume_lookup = { asked: volQ.length > 0, read: volQ.length ? !volBad.length : null, keywords: volQ.reduce((n, x) => n + (((x.q.body || [])[0] || {}).keywords || []).length, 0),
    error: volBad.length ? innerMsg(volBad[0].r) : '', retried: volRetried, stored_measured: volStored.filter(q => q.volume != null && q.volume !== '').length,
    stored_positive: volStored.filter(q => Number(q.volume) > 0).length, questions: volStored.length,
    note: volBad.length ? 'AI search volume could not be read this run (DataForSEO failed' + (volRetried ? ' twice' : '') + ': ' + innerMsg(volBad[0].r) + ')'
      + ', so the volumes shown are the ones stored from an earlier run, not this month\'s.' : '' };
  // ---- B8-8 (2026-10-17, wave 3, benchmark area 8): "X no longer cites any of your pages" fired on `cited > 0` then `cited === 0`
  // whatever that engine's own sample was - 2 citations in 6 Gemini answers, then none in 10, is not evidence Gemini stopped citing
  // anyone. Every engine that cited the site last time is now judged by the same `changeOf` on ITS OWN answers (this run + the pulse
  // mornings), and under MIN_ENGINE_SAMPLES on either side it is "too few answers from this engine to tell", in those words.
  // A changed question panel moves every engine's rate on its own (B-L4), so the per-engine comparison needs the same panel.
  const engine_changes = {};
  if (prev && prev.engines) for (const [e, v] of Object.entries(prev.engines)) { const x = engines[e];
    if (!x || x.carried || !v || v.carried || !((Number(v.cited) || 0) > 0)) continue;
    const nB = Number(v.samples != null ? v.samples : v.answered) || 0, nN = Number(x.samples != null ? x.samples : x.answered) || 0;
    const fell = nN ? (x.cited || 0) / nN < (Number(v.cited) || 0) / (nB || 1) : true;
    // E13 (F1b): the same QUESTIONS and engines under the same rule (`like`), not only a panel of the same size
    if (!(like && like.comparable)) { engine_changes[e] = { name: ENG[e] || e, tested: false, fell, samples: nN, samples_before: nB, k: x.cited || 0, k_before: Number(v.cited) || 0, why: 'not compared: ' + (like ? like.why : 'no earlier run') }; continue; }
    engine_changes[e] = { name: ENG[e] || e, fell, ...engineChange(x.cited || 0, nN, Number(v.cited) || 0, nB) }; }
  // ---- B8-9 (2026-10-17, wave 3, benchmark area 8): the alerts below that rest on a test share ONE sample, so they are one family and
  // are corrected together (Holm, 5% family-wise). A test joins the family when its alert could fire on it - the change points the way
  // the alert reads - and each alert that fires states the adjusted threshold it cleared.
  const prevComp = new Map((((prev && like.comparable) ? prev.competitors : null) || []).map(c => [c.domain, c]));   // B-L4: a competitor's share moves with the panel too
  const family = [];
  // R-E13 (2026-10-23, docs/ai-visibility-2026-10-23/REVIEW_ENGINE.md): the headline's two tests count answers to one question as one cluster
  // (W2-E2), so the engine and competitor tests that share their Holm family are clustered the same way: z divided by the square root of the
  // design effect the run measured (the cited rate's for an engine's citations, the named rate's for a competitor's share; the earlier run's when
  // larger). Unclustered, they fired more easily than the headline they sit beside.
  const deffOf = (k) => Math.max(1, Number((W2CI.headline[k] || {}).deff) || 1, Number(((PS && PS.deff) || {})[k]) || 1);
  const clusterZ = (t, k, minZ) => { if (!t || t.z == null) return t; const d = deffOf(k); if (d <= 1) return { ...t, deff: 1 }; const z = Math.round(100 * t.z / Math.sqrt(d)) / 100;
    return { ...t, z, z_unclustered: t.z, deff: Math.round(100 * d) / 100, significant: t.significant === true && Math.abs(z) >= (minZ || 1.96), why: (t.why ? t.why + '; ' : '') + 'clustered by question (design effect ' + Math.round(100 * d) / 100 + ', z ' + t.z + ' -> ' + z + ')' }; };
  for (const [e, c] of Object.entries(engine_changes)) if (c.tested && c.z != null) engine_changes[e] = clusterZ(c, 'cited_rate');
  if (tests && tests.mention_rate && tests.mention_rate.z != null && tests.mention_rate.delta < 0) family.push({ id: 'mention_rate', label: 'AI mentions', z: tests.mention_rate.z });
  for (const [e, c] of Object.entries(engine_changes)) if (c.tested && c.z != null && c.delta < 0) family.push({ id: 'engine:' + e, label: c.name + ' citations', z: c.z });
  // B8-1: "gained 10+ points" was a fixed rule over two noisy samples, raised beside a mention-rate change that had been z-tested.
  // The same test, on the same denominator as the share it is about.
  const compTests = [];
  // E19 (F1b): a competitor's share of voice is tested on its standard error over answers, against the stored figure of the previous run
  for (const c of comp) { const b0 = prevComp.get(c.domain); const sb = PS && PS.competitors ? PS.competitors[c.domain] : null; if (!b0 || !sb) continue;
    const t = clusterZ(AVM.seChange(c.sov, stOf(c).sov_se, stOf(c).sov_n, sb.sov, sb.sov_se, Number(sb.sov_n) || 0, { min: 10 }), 'named_rate');   // R-E13
    if (t.z != null && t.delta > 0 && c.mentions >= 5) { compTests.push({ c, t }); family.push({ id: 'comp:' + c.domain, label: c.domain + ' share of voice', z: t.z }); } }
  const multiple_tests = holm(family, 0.05);
  const passes = (id) => !!(multiple_tests.by[id] && multiple_tests.by[id].reject);
  const alerts = [];
  if (delta) { const mT = tests.mention_rate;
    if (mT && mT.z != null ? (passes('mention_rate') && mT.delta < 0 && Math.abs(mT.delta) >= (mT.min_points || 5)) : delta.mention_rate <= -15)
      alerts.push({ level: 'high', text: 'AI mentions dropped ' + Math.abs(delta.mention_rate) + ' points to ' + mention_rate + '% of answers'
        + (mT && mT.z != null ? ' (a real change, not sampling noise: ' + samples + ' answers this week vs ' + prev.samples + '; ' + holmWords(multiple_tests, 'mention_rate') + ')' : ' (not tested: the earlier run recorded no sample size)') + '.' }); }
  for (const [e, c] of Object.entries(engine_changes)) if (c.tested && passes('engine:' + e) && c.delta < 0 && Math.abs(c.delta) >= (c.min_points || 5))
    alerts.push({ level: 'medium', text: c.name + (c.k === 0 ? ' no longer cites any of your pages: ' : ' cites your pages less: ') + c.k + ' of ' + c.samples + ' answers this week vs ' + c.k_before + ' of ' + c.samples_before + ' before (a real drop on this engine\'s own answers; ' + holmWords(multiple_tests, 'engine:' + e) + ').' });
  // D19: the failures are reported with their reason, and above 10% they are an alert of their own (every rate counts answered requests only)
  // 2026-11-05 (client report): in plain words, and under 10% of transient misses a note (`info`), not an alert (FAIL in _ai_stats.js)
  const failure_note = FAIL.note({ errors, requests: Rall.length, retried: retry.asked, list: [...errMap.values()], counted: headline.text });
  if (failure_note) alerts.push({ level: failure_note.level, text: failure_note.text });
  if (volume_lookup.note) alerts.push({ level: 'low', text: volume_lookup.note });
  for (const { c, t } of compTests) if (passes('comp:' + c.domain) && t.significant === true)
    alerts.push({ level: 'medium', text: c.domain + ' gained ' + Math.round(t.delta) + ' points of AI share of voice (now ' + c.share + '%) — ' + t.why + '; ' + holmWords(multiple_tests, 'comp:' + c.domain) + '.' });
  for (const it of issues.filter(x => x.new && !x.carried).slice(0, 3)) alerts.push({ level: 'high', text: 'AI states something wrong about you (' + it.engines.join(', ') + '): ' + it.text });
  if (neg && (!prev || !like.comparable || prev.sentiment_score == null || sentiment_score < prev.sentiment_score - 20)) alerts.push({ level: 'medium', text: neg + ' AI answer(s) speak negatively about you (sentiment ' + sentiment_score + ').' });
  if (acc) for (const it of acc.issues.filter(x => x.level === 'critical' || x.level === 'high')) alerts.push({ level: 'high', text: it.text });
  if (traffic && traffic.connected && traffic.prev_sessions >= 30 && traffic.change_pct != null && traffic.change_pct <= -30) alerts.push({ level: 'medium', text: 'Visits from AI assistants fell ' + Math.abs(traffic.change_pct) + '% (' + traffic.sessions + ' in the last 28 days vs ' + traffic.prev_sessions + ').' });
  // actions, most valuable first (value = the demand behind a question, or how much a fix unblocks)
  const actions = [];
  if (acc) for (const it of acc.issues.filter(x => x.level === 'critical' || x.level === 'high').slice(0, 2)) actions.push({ priority: 1, type: 'access', action: it.fix, why: it.text });
  { const ga = GONE.action(gone_cited); if (ga) actions.push({ ...ga, why: 'AI answers cite ' + gone_cited.length + ' of your old addresses that now answer ' + [...new Set(gone_cited.map(r => r.status || 404))].join(' / ') + ' (' + gone_cited.reduce((t, r) => t + (r.citations || 0), 0) + ' citations), so every reader who follows them lands on an error page. Do not build on these pages: they no longer exist.' }); }
  // CR1201-CLAIM: the action carries the claim's facts (the app re-judges it against the facts on file and checks the client's website for its
  // markers) and says when that engine is asked that question again: a monthly question is not asked by the weekly check
  const dayW = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toUTCString().slice(5, 16).replace(/^0/, '') : ''; };
  for (const it of issues.slice(0, 2)) { const who = it.engines.join(', ') || 'An AI assistant'; const q = it.questions[0] || '';
    const ahead = it.next_ask && String(it.next_ask) >= String(p.checked_at || new Date().toISOString()).slice(0, 10);   // review L7: never a date in the past
    const again = it.cadence === 'monthly' ? (it.engines.length === 1 ? it.engines[0] + ' is' : 'They are') + ' asked this question once a month' + (ahead ? ', next on ' + dayW(it.next_ask) : '') + '.' : 'The weekly AI visibility check asks this question again' + (ahead ? ' on ' + dayW(it.next_ask) : '') + '.';
    actions.push({ priority: 1, type: 'accuracy', action: 'Correct what AI says: ' + it.claim.slice(0, 120),
      why: (who + ' said this' + (it.seen_at ? ' on ' + dayW(it.seen_at) : '') + (q ? ' when asked "' + q.slice(0, 120) + '"' : '') + '; the fact on file is "' + (it.correct || 'different').slice(0, 120) + '". If your website still says it, change it there first: AI assistants read your own pages. Then state the right fact plainly on the About and service pages and on the profiles AI reads (Google Business Profile, LinkedIn, directories). ' + again).slice(0, 600),
      claim: it.claim, correct: it.correct, engines: it.engines, question: q, seen_at: it.seen_at, cadence: it.cadence, next_ask: it.next_ask, markers: it.markers, pages: it.pages, carried: !!it.carried }); }
  // client reports 2026-11-16 (INV1 F1 / F5 / F13): the action for a lost question is the RIGHT kind, decided with what the system already knows
  // about it (AI Growth's stored target and the pages written): its page is being written or written (publish it, or nothing), AI Growth plans
  // to improve a page of the site for it (improve that page, for the question), it was set aside or kept out (no page), else a new answer page
  // on the question's OWN search with a page type the form accepts. devaicon.com was offered a new "Service Page" on the panel topic every
  // week, for a question a page had already been written for.
  const tidOf = (pid) => 'ait_' + String(p.site_id || '').replace(/^site_/, '') + '_' + pid;
  const myTargets = new Map(tgtAll.filter(t => t.site_id === p.site_id && t.target_id).map(t => [String(t.target_id), t]));
  const kwKey = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const myLogs = logAll.filter(l => (l.site_id === p.site_id || normD(l.domain) === p.domain) && l.keyword && !['failed', 'held'].includes(String(l.status || '')));
  const LOG_RANK = { started: 1, not_ready: 2, written: 3, published: 4 };
  const pageTypeOfUrl = (u) => LRU.isBlog(String(u || '')) ? 'Guide' : 'Service Page';   // review 2026-11-16 (L6): the one blog-address rule (the cadence and the app use it)
  for (const g of gaps) { const t = myTargets.get(tidOf(g.prompt_id)) || null;
    const logs0 = myLogs.filter(l => (t && t.request_id && String(l.request_id) === String(t.request_id)) || kwKey(l.keyword) === kwKey(g.keyword)).sort((a, b) => (LOG_RANK[b.status] || 0) - (LOG_RANK[a.status] || 0));
    g.target_status = t ? String(t.status || '') : ''; g.target_kind = t ? String(t.kind || '') : ''; g.page_url = t && String(t.kind) === 'refresh' ? String(t.page_url || '') : '';
    g.page_log = logs0[0] ? { status: String(logs0[0].status || ''), url: String(logs0[0].published_url || ''), at: String(logs0[0].published_at || logs0[0].started_at || '').slice(0, 10) } : null; }
  const why0 = (g) => 'AI recommends ' + g.competitors.slice(0, 3).join(', ') + ' here and not you' + (g.volume ? ' (' + g.volume.toLocaleString('en-GB') + ' AI searches a month)' : '') + (g.sources.length ? '; it relies on ' + g.sources.slice(0, 3).join(', ') : '') + (g.fanout.length ? '; to answer it searched "' + g.fanout[0] + '"' : '') + '.';
  const aiT = (g, kind) => ({ question: g.prompt, kind, target_id: tidOf(g.prompt_id), fanout: g.fanout || [], sources: (g.cited_urls || []).slice(0, 6).map(c => ({ u: c.u, t: c.t || '' })), competitors: (g.competitors || []).slice(0, 8) });
  let contentN = 0;
  for (const g of gaps) { if (contentN >= 3) break;
    const t = myTargets.get(tidOf(g.prompt_id)) || null; const st = String((t || {}).status || ''); const lg = g.page_log;
    const keptOut = st === 'set_aside' || (st === 'skipped' && /kept by you/i.test(String((t || {}).reason || '')) ) || String((t || {}).reason_code || '') === 'kept_by_you';
    if (keptOut || st === 'won') continue;   // set aside (not a search for this website) or kept out by the client: no page; won: nothing to do
    if (lg && lg.status === 'published') continue;   // its page is live: AI answers take weeks to change, and the AI growth loop follows it
    if (AQ.done(st) || lg) {   // a page run started or a page written: publish it, never a second page
      if (lg && (lg.status === 'written' || lg.status === 'not_ready')) { contentN++; actions.push({ priority: 1, type: 'publish', action: (lg.status === 'not_ready' ? 'Finish and publish your page for "' : 'Publish your page for "') + g.prompt + '"',
        why: (lg.status === 'not_ready' ? 'A page was written for this question but did not pass the quality check: fix the draft and publish it.' : 'A page was written for this question' + (lg.at ? ' on ' + lg.at : '') + ' and is waiting to be published.') + ' AI can only cite a page it can read.', keyword: g.keyword }); }
      continue; }
    contentN++;
    const refreshUrl = t && String(t.kind) === 'refresh' && /^https?:\/\//i.test(String(t.page_url || '')) ? String(t.page_url) : '';
    if (refreshUrl) { actions.push({ priority: 1, type: 'content', action: 'Improve ' + AQ.pathOf(refreshUrl) + ' to win the answer to "' + g.prompt + '"', why: why0(g) + ' Your page ' + AQ.pathOf(refreshUrl) + ' is the page for this search, so it is improved for the question rather than a second page written.', keyword: g.keyword,
      api_body: { mode: 'keyword', keyword: String((t && t.keyword) || g.keyword).toLowerCase().slice(0, 80), country: p.country, domain: p.domain, page_type: pageTypeOfUrl(refreshUrl), existing_page_url: refreshUrl, receive: ['Keyword Report', 'Page Content'], ai_target: aiT(g, 'refresh') } });
      continue; }
    actions.push({ priority: 1, type: 'content', action: 'Win the answer to "' + g.prompt + '"', why: why0(g), keyword: g.keyword,
      api_body: { mode: 'keyword', keyword: String(g.keyword || g.prompt).toLowerCase().slice(0, 80), country: p.country, domain: p.domain, page_type: AQ.pageType(g.kind === 'compare' ? 'Comparison Page' : 'Guide'), receive: ['Keyword Report', 'Page Content'],
        ai_target: aiT(g, 'answer') } });   // v4.12: the page is written to be the one AI cites
  }
  // CR26-R (section 209, owner decisions O5 / O6): a place to get featured, quoted or listed comes from the one rule (CMP.pitchTarget): never a
  // competitor (one answer naming it is enough), a competitor's own list of your category, the platform you build on, a software maker, a
  // regulator's page that is no registry, or a site the Link Builder read and left out. With the Link Builder on it is the one writer: these
  // sites reach it as prospects (prospect_rows below), it qualifies each, and the client acts on its pitch card, so no item is written here.
  const tgt = (s) => s.target || {};
  const VERB = { featured: 'Get featured on ', comment: 'Pitch an expert comment to ', listed: 'Get listed (with reviews) on ' };
  const TYPE = { featured: 'pr', comment: 'media', listed: 'directory' };
  const pitchable = sources.filter(s => VERB[tgt(s).as] && s.citations >= 2);
  const lbOn = p.link_builder !== undefined ? !!p.link_builder : (() => { const m = w2read('Load Monitors').find(r => r && r.site_id === p.site_id) || {}; const v = m.link_builder;
    return (v === undefined || v === null || v === '') ? true : !(v === false || /^(false|0|no|off)$/i.test(String(v))); })();   // the monitor row's switch, default on (_monitor_sites.js flag)
  const to_link_builder = lbOn ? pitchable.map(s => s.domain) : [];
  if (!lbOn) for (const s of pitchable.slice(0, 4)) { const as = tgt(s).as; actions.push({ priority: 2, type: TYPE[as], host: s.domain,
    action: (tgt(s).code === 'partner_directory' ? 'Get listed in the partner directory on ' : VERB[as]) + s.domain,
    why: 'AI answers cite it ' + s.citations + ' times (' + (s.engines.join(', ') || 'daily checks') + ')' + (s.topics.length ? ' for ' + s.topics.join(', ') : '') + (as === 'featured' ? '. A guest article, a comparison mention or a quote there feeds the answers directly.' : as === 'comment' ? '. Assistants quote news coverage: offer data, a deadline explainer or a client story.' : '. Assistants lean on these lists when they recommend providers.') }); }
  const plat = sources.filter(s => tgt(s).as === 'publish').slice(0, 2);
  if (plat.length) actions.push({ priority: 3, type: 'platform', action: 'Publish where AI looks: ' + plat.map(s => s.domain).join(', '), why: 'AI answers cite these platforms ' + plat.reduce((n, s) => n + s.citations, 0) + ' times for your topics (e.g. a short explainer video, a LinkedIn article, an answer in a relevant thread).' });
  // CR26-R: "Be listed on" only for an official LIST of approved or registered providers; a rulebook, a law or a strategy page is a source to cite
  const off = sources.filter(s => tgt(s).as === 'register').slice(0, 2);
  if (off.length) actions.push({ priority: 3, type: 'official', host: off[0].domain, action: 'Be listed on ' + off.map(s => s.domain).join(', '), why: 'AI answers cite these official lists of approved providers; you get on them by applying with what they ask for.' });
  if (brand.answered && brand.known < brand.answered) actions.push({ priority: 2, type: 'entity', action: 'Make the brand recognisable to AI', why: (brand.answered - brand.known) + ' of ' + brand.answered + ' AI assistants asked directly did not name you' + (brand.carried ? ' (the month\'s full run)' : '') + '. Complete the business profile, add Organization schema with sameAs (LinkedIn, Google Business Profile), keep name / address / phone identical everywhere, publish an About page and get listed on the sources above.' });
  if (cited === 0 && samples >= MIN_RATE_SAMPLES) actions.push({ priority: 2, type: 'citable', action: 'Give AI something to cite', why: 'No answer cited your pages across ' + samples + ' answers. Pages with a direct 40-60 word answer, a dated fact table and clear headings (every page the agent writes has them) are the ones assistants quote.' });
  if (fanout.length && gaps.length) actions.push({ priority: 3, type: 'fanout', action: 'Answer what AI searches for: "' + fanout.slice(0, 3).map(f => f.query).join('", "') + '"', why: 'Before answering your buyers\' questions the assistants ran these searches; a page that ranks for them is the page they read and cite.' });
  // seo_ai_visibility row (exact columns), ai_source prospects (status kept), learned brand names (seo_cache)
  const J = (o) => JSON.stringify(o);
  // G6: what THIS execution spent on DataForSEO (the ledger settles each execution's own money) — the earlier executions of a split run
  // settled theirs; the row and the report carry the whole run
  const exec_cost = +(Rall.filter(r => !r._stored).reduce((s, r) => s + (Number(r.cost) || 0), 0) + mine.filter(x => /^(market|index_)/.test(x.q.engine)).reduce((s, x) => s + (Number(task0(x.r).cost) || 0), 0) + dreq.reduce((s, q, i) => s + (q.site_id === p.site_id ? dCost(dres[i]) : 0), 0)).toFixed(4);
  const run_split = p.chunk ? { executions: (p.chunk.executions || []).length + 1, chunk: p.chunk.no, requests: Rall.length, stored_before: Rall.filter(r => r._stored).length, resumed: !!p.chunk.resumed,
    note: (p.chunk.executions || []).length ? 'This run was asked over ' + ((p.chunk.executions || []).length + 1) + ' executions (' + Rall.filter(r => r._stored).length + ' of its ' + Rall.length + ' answers were stored by the earlier ones' + (p.chunk.resumed ? '; it was resumed after a pause' : '') + '); every figure below counts all of them once.' : '' } : null;
  // ---- F1b (2026-10-23): the window the week was counted over (E14: (the previous row's checked_at, this run's start]; A8: stated in the row),
  // the competitor table's changes, the stored counts the next run compares against (metrics_json) and the comparison every reader shares
  // (compare_json, APP_AUDIT A1: the app draws no arrow of its own). Rates are percentages 0-100 as everywhere in this row.
  const rwin = (() => { const pw = p.pulse_window || null; const from = pw && pw.from ? String(pw.from) : (prev && prev.checked_at ? String(prev.checked_at) : String(([...pulseDates].sort()[0] || p.checked_at)));
    const to = pw && pw.to ? String(pw.to) : String(p.checked_at); const d = (Date.parse(to) - Date.parse(from)) / 864e5; return { from, to, days: Number.isFinite(d) ? Math.round(10 * Math.max(0, d)) / 10 : null }; })();
  const rate_period = (() => { const to = String(p.checked_at || '').slice(0, 10); const from = prev && rwin.from ? String(rwin.from).slice(0, 10) : ([...pulseDates].sort()[0] || '');
    if (!PR.length) return 'this run on ' + to + ' (no daily pulse reading' + (from ? ' since ' + from : '') + ')';
    return 'this run on ' + to + ' + ' + pulseDays + ' daily pulse day' + (pulseDays === 1 ? '' : 's') + (from ? ' since ' + from : ''); })();
  const cmpOk = !!(prev && like && like.comparable);
  const numOr = (v) => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  for (const c of comp) { const b0 = prevComp.get(c.domain); if (!cmpOk || !b0) { c.delta = null; continue; } const sb = PS && PS.competitors ? PS.competitors[c.domain] : null;
    const dd = (a, b) => numOr(a) == null || numOr(b) == null ? null : Math.round(10 * (Number(a) - Number(b))) / 10;
    const t = sb ? AVM.seChange(c.sov, stOf(c).sov_se, stOf(c).sov_n, sb.sov, sb.sov_se, Number(sb.sov_n) || 0) : null;
    c.delta = { named_rate: dd(c.named_rate, b0.named_rate), sov: dd(c.sov, b0.sov != null ? b0.sov : b0.share), avg_position: dd(c.avg_position, b0.avg_position), cited_rate: dd(c.cited_rate, b0.cited_rate),
      sov_significant: t ? t.significant : null, sov_p: t ? t.p : null, why: t ? t.why : 'the earlier run did not record this competitor per answer' };
    for (const [e, x] of Object.entries(c.engines || {})) { const y = ((b0.engines || {})[e]) || null; x.delta = y ? { named_rate: dd(x.named_rate, y.named_rate), sov: dd(x.sov, y.sov), avg_position: dd(x.avg_position, y.avg_position), cited_rate: dd(x.cited_rate, y.cited_rate) } : null; } }
  const stats = { v: 1, rule_version: AVM.RULE_VERSION, headline_rule: HEAD_RULE, entity_rule: entRuleOf(), named: { k: H.named, n: H.n }, cited: { k: H.cited, n: H.n },
    sov: { rate: H.sov, se: H.sov_se, n: H.sov_n, self: H.sov_self, mentions: H.sov_mentions },
    position: { mean: H.avg_position, sd: H.position_sd, n: H.position_n, first: H.first, first_rate: H.first_rate, pos_visibility: H.pos_visibility, pos_visibility_se: H.pos_visibility_se },
    score: { score: visibility_score, half: score_band.half, n: score_band.n, n_eff: score_band.n_eff },
    competitors: Object.fromEntries(comp.map(c => [c.domain, { named: stOf(c).named, n: stOf(c).n, sov: stOf(c).sov, sov_se: stOf(c).sov_se, sov_n: stOf(c).sov_n, avg_position: stOf(c).avg_position, position_n: stOf(c).position_n, position_sd: stOf(c).position_sd, cited_rate: stOf(c).cited_rate }])),
    window: rwin, pulse_runs: [...new Set(PR.map(d => d.run_id).filter(Boolean))], pulse_left_out: pulseOld.length };
  const cmpM = (now, before, nNow, nBefore, t) => { const enough = nNow >= AVM.MIN && nBefore >= AVM.MIN; const n0 = numOr(now), b0 = numOr(before);
    return { now: n0, prev: b0, delta: cmpOk && n0 != null && b0 != null ? Math.round(10 * (n0 - b0)) / 10 : null, n_now: Math.round(nNow || 0), n_prev: Math.round(nBefore || 0),
      significant: cmpOk && t && enough && t.significant != null ? !!t.significant : null, p: cmpOk && t && enough ? (t.p != null ? t.p : (t.z != null ? Math.round(1e6 * pTwo(t.z)) / 1e6 : null)) : null }; };
  const T0 = tests || {};
  const compare = { rule_version: AVM.RULE_VERSION, comparable: cmpOk, reason: !prev ? 'first run: this week is the baseline' : cmpOk ? null : String(like.why || 'not comparable'),
    previous_run_id: prev ? (prev.run_id || null) : null, previous_at: prev ? (prev.checked_at || null) : null,
    panel_overlap: same_ids && same_ids.share != null ? same_ids.share : null, engines_same: prev ? !!same_kind.comparable : null, window: rwin,
    metrics: {
      named_rate: cmpM(H.named_rate, PS && PS.named && PS.named.n ? Math.round(1000 * PS.named.k / PS.named.n) / 10 : (prev ? (prev.named_rate != null ? prev.named_rate : prev.mention_rate) : null), H.n, prev ? nPrev : 0, T0.mention_rate),
      cited_rate: cmpM(H.cited_rate, prev ? prev.citation_rate : null, H.n, prev ? nPrev : 0, T0.citation_rate),
      share_of_voice: cmpM(H.sov, PS && PS.sov ? PS.sov.rate : (prev ? prev.share_of_voice : null), H.sov_n, PS && PS.sov ? Number(PS.sov.n) || 0 : 0, T0.share_of_voice),
      visibility_score: cmpM(samples ? visibility_score : null, prev ? prev.visibility_score : null, score_band.n || 0, PS && PS.score ? Number(PS.score.n) || 0 : (prev ? prev.samples || 0 : 0), T0.visibility_score),
      avg_position: cmpM(H.avg_position, PS && PS.position ? PS.position.mean : (prev ? prev.avg_position : null), H.position_n, PS && PS.position ? Number(PS.position.n) || 0 : 0, T0.avg_position) } };
  // ---- W2-E2 (2026-10-23, fixes/W2-E2.md): share of voice over the declared set, the 28-day segment window, did an action work, the owner's
  // alert rules (fired ones join the alerts), sentiment of every answer naming you (the Sentiment Reader), and the engines' clustered ranges
  const W2 = AVX.run({ p, rule: AVM.RULE_VERSION, entity_rule: entRuleOf(), U, CI: W2CI, segRows, segKeys, meta, compare: compare.metrics, comparable: cmpOk, why: like ? like.why : 'no earlier run', comps: comp, read: w2read,
    canon: (x) => { const d = normD(x); const k0 = brandKey(/\./.test(d) ? d : String(x).trim(), rivDoms, p.aliases); return k0 ? oneKey(/\./.test(k0) ? String(k0).toLowerCase() : k0) : k0; } });
  for (const r of W2.alert_rules.filter(x => x.fired)) alerts.push({ level: 'medium', text: 'Your alert rule "' + r.rule_id + '" (' + r.metric.replace(/_/g, ' ') + (Object.keys(r.scope || {}).length ? ', ' + Object.entries(r.scope).map(([a, b]) => a + ' ' + b).join(', ') : '') + '): ' + r.reason + '.' });
  const W2S = (() => { const allJobs = (() => { try { return $('Sentiment Jobs').all().map(i => i.json || {}); } catch (e) { return []; } })(); const outs = (() => { try { return $('Sentiment Reader').all().map(i => i.json || {}); } catch (e) { return []; } })();
    const sJobs = allJobs.filter(j => j.site_id === p.site_id && j.items);
    const M = new Map(); allJobs.forEach((j, ix) => { if (j.site_id !== p.site_id || !j.items) return; const o = outs[ix]; if (!o || o.error) return; const got = SENT.parseModel(o.output, { items: j.items }); for (const [k, v] of got) M.set(k, v); });   // the agent answers its jobs in order
    const rows0 = [...w2read('Parse AI Answers').filter(r => !r.skip && r.engine && r.site_id === p.site_id && (!r.run_id || r.run_id === p.run_id)), ...w2read('Load AI Run Answers').filter(r => r.site_id === p.site_id && r.run_id === p.run_id)];
    const named = SENT.namedAnswers(rows0, { business: p.business_name || p.domain, named: AVM.named }); const notSent = sJobs.length ? Number(sJobs[0].not_sent) || 0 : 0;
    // R-E8 / R-E5 (2026-10-23): a sample spread over the week when more answers name you than the reader may read (the cap, or the time left)
    const mark = ((allJobs[0] || {}).markers || []).find(m => m && m.site_id === p.site_id) || null; const sample = sJobs.length ? sJobs[0].sample || null : (mark ? mark.sample : null);
    return SENT.aggregate(named, M, { business: p.business_name || p.domain, sample, calls_max: 40,
      unread_why: mark && mark.no_time ? 'this execution had no time left for the Sentiment Reader before the week had to be stored' : !sJobs.length && named.length ? 'the Sentiment Reader did not run' : notSent ? notSent + ' were past the calls a run can make' : 'the model gave no label for them' }); })();
  for (const [e, v] of Object.entries((W2CI.by_engine) || {})) if (engines[e] && !engines[e].carried && v.named_rate && v.named_rate.lo != null) { engines[e].ci_unclustered = engines[e].ci; engines[e].ci = [v.named_rate.lo, v.named_rate.hi]; engines[e].deff = v.named_rate.deff; }
  stats.deff = { named_rate: W2CI.headline.named_rate.deff, cited_rate: W2CI.headline.cited_rate.deff };   // the next run's clustered change test reads them
  // R-E12 (2026-10-23, REVIEW_ENGINE.md): a figure that could not be measured is stored as null, never 0 (share of voice when no business was named
  // in any answer, the named rate when no answer came back): the contract says an absent figure must not read as 0, and 0 would be compared next week
  // CR17-F: the software makers and platforms AI names in this run's answers (CMP.role software / your_platform, or the entity rule's platform),
  // with the answers naming each: shown apart from the competitors, never in the share of voice
  const software_named = (() => { const by = new Map();
    for (const r of R.filter(x => AVM.tb(x.answered))) { const seen = new Set();
      for (const e of AIE.entitiesOf(r)) { if (!e || !e.id || seen.has(String(e.id).toLowerCase())) continue; const id = String(e.id).toLowerCase();
        const cr = /\./.test(id) ? CMP.role(id, roleCtx) : null; const soft = cr ? ['software', 'your_platform'].includes(cr.role) : e.role === 'platform';
        if (!soft || (cr && cr.role === 'competitor')) continue; seen.add(id);
        const x = by.get(id) || { domain: id, name: String(e.name || id).slice(0, 60), answers: 0, role: cr ? cr.role : 'software' }; x.answers++; by.set(id, x); } }
    return [...by.values()].sort((a, b) => b.answers - a.answers || a.domain.localeCompare(b.domain)).slice(0, 12); })();
  const vis_row = { site_id: p.site_id, domain: p.domain, run_id: p.run_id, checked_at: p.checked_at, prompts: byQ.size, answers: samples, mention_rate, citation_rate, share_of_voice: H.sov == null ? null : share_of_voice, avg_rank: H.avg_position || 0,
    aio_presence, aio_citation_rate, engines_json: J(engines), competitors_json: J(comp), sources_json: J(sources), pages_json: J(our_pages), gaps_json: J(gaps.map(g => ({ prompt_id: g.prompt_id, prompt: g.prompt, kind: g.kind, topic: g.topic, keyword: g.keyword, target_status: g.target_status || '', page_url: g.page_url || '', competitors: g.competitors, sources: g.sources, volume: g.volume, stage: g.stage, cluster: g.cluster, fanout: g.fanout, cited_urls: g.cited_urls, engines: g.engines }))), market_json: market ? J(market) : '',
    market_month: market && !market.carried && !market.error ? p.checked_at.slice(0, 7) : ((prev && prev.market_month) || ''), cost_usd: +(exec_cost + ((p.chunk && p.chunk.going && p.spent_before) ? Number(p.spent_before.dfs) || 0 : 0)).toFixed(4),   // G6: the whole run, every execution of it
    alerts: alerts.map(a => a.level + ': ' + a.text).join(' | '),
    run_kind: p.run_kind || 'weekly', samples, visibility_score, mention_lo, mention_hi, sentiment_score, accuracy_issues: fact_check === 'checked' ? issues.length : null, ai_sessions: traffic && traffic.connected ? traffic.sessions || 0 : null, ai_conversions: traffic && traffic.connected ? traffic.key_events || 0 : null, ai_revenue: traffic && traffic.connected ? Math.round(100 * (traffic.revenue || 0)) / 100 : null,
    index_sov: index && index.sov != null ? index.sov : null, ai_impressions: ai_impressions || null, perception_json: J(perception), traffic_json: traffic ? J(traffic) : '', access_json: acc ? J({ checked_at: acc.checked_at, robots: acc.robots, llms_txt: acc.llms_txt, bots: acc.bots.map(b => ({ bot: b.bot, owner: b.owner, group: b.group, allowed: b.allowed_root, rule: b.rule, blocked_paths: b.blocked_paths })), fetch: acc.fetch, issues: acc.issues, ok: acc.ok }) : '',
    index_json: index ? J({ ...index, suggestions: sugg, fanout, demand: { total: demand_total, named: ai_impressions, lost: lost_demand } }) : J({ suggestions: sugg, fanout, demand: { total: demand_total, named: ai_impressions, lost: lost_demand } }), clusters_json: J(clusters),
    rival_sources_json: J(rival_store),   // wave 3 (W3-F): AI Growth reads the rival businesses AI cites from the latest row
    software_json: J(software_named),   // CR17-F (section 196): the software makers and platforms AI names, apart from the competitors
    // G6: the segments and the panel (filled in below) and how many executions the run took
    // compact, so a year of weekly rows stays small: one array per segment (the columns are named once); the report and the callback carry the full rows
    segments_json: J({ v: 1, rule_version: AVM.RULE_VERSION, cols: ['dim', 'key', 'questions', 'n', 'k', 'cited', 'sov', 'leader', 'pulse_n', 'delta', 'significant', 'sov_answers', 'sov_self', 'sov_mentions', 'avg_position', 'position_answers', 'first_rate', 'pos_visibility', 'rate_28d', 'lo_28d', 'hi_28d', 'n_28d', 'k_28d', 'q_28d', 'deff_28d'],   // W2-E2: + the 28-day window
      rows: segments.rows.map(s => [s.dim, s.key, s.questions, s.n, s.k, s.cited, s.sov, s.leader, s.pulse_n, s.change ? s.change.delta : null, s.change ? s.change.significant : null, s.sov_answers, s.sov_self, s.sov_mentions, s.avg_position, s.position_answers, s.first_rate, s.pos_visibility, ...(s.w28 ? [s.w28.rate, s.w28.lo, s.w28.hi, s.w28.n, s.w28.k, s.w28.questions, s.w28.deff] : [null, null, null, null, null, null, null])]),
      family: segments.family, moves: segments.moves, min_answers: segments.min_answers, window_28d: W2.window28 }),
    panel_json: J(panel_info), chunks: run_split ? run_split.executions : 1,
    // F1b (2026-10-23): the rule these figures were counted under, "named in" by its own name, the place in the answers, the window and
    // the comparison every reader shares (compare_json), and the counts the next run is compared against (metrics_json)
    rule_version: AVM.RULE_VERSION, named_rate: H.named_rate == null ? null : H.named_rate, avg_position: H.avg_position, first_rate: H.first_rate, pos_visibility: H.pos_visibility,
    rate_period, compare_json: J(compare), metrics_json: J(stats),
    // W2-E2 (2026-10-23): the clustered ranges, share of voice over the declared set, sentiment, did an action work, the owner's rules, and this run's
    // answers one by one (compact) so the next runs can count the 28-day window and the before / after of an action
    ci_json: J(W2CI), sov_json: J(W2.sov), sentiment_json: J(W2S), impact_json: J(W2.impact), alerts_rules_json: J(W2.alert_rules), units_json: W2.units_json };   // wave 3 (W3-F): AI Growth reads the rival businesses AI cites from the latest row
  // ---- W2-E1 (2026-10-23, WAVE2_CONTRACTS.md §2): the answer-level data of the run's answers (this part's and the earlier parts' stored ones):
  // your pages AI read and cited (and the page cited instead), where AI gets its answers by kind of source with first / last seen and half-life
  // from the stored runs, product cards, ads and local cards (_ai_answer_data.js). sources_json keeps the old list under `list`.
  const visHist = (() => { try { return $('Load AI Visibility').all().map(i => i.json).filter(v => v && v.site_id === p.site_id && v.run_id !== p.run_id); } catch (e) { return []; } })();
  const answer_data = AAD.aggregate({ rows: R, domain: p.domain, isRival, rivalIds: new Set([...rivalSet, ...comp.map(c => String(c.domain).toLowerCase())]), history: visHist, checked_at: p.checked_at, ENG });
  Object.assign(vis_row, { urls_json: J(answer_data.urls), sources_json: J({ ...answer_data.sources, list: sources }), shopping_json: J(answer_data.shopping), ads_local_json: J(answer_data.ads_local) });
  { const top = (answer_data.urls.retrieved_not_cited || [])[0];   // W2-E1: the page AI reads most often without citing it
    if (top && top.read_not_cited_n >= 2) actions.push({ priority: 2, type: 'cite', action: 'Make AI cite ' + top.url + ' where it already reads it', why: 'ChatGPT read this page in ' + top.retrieved_n + ' answer(s) and cited it in ' + top.cited_n
      + ((top.top_competing || [])[0] ? '; it cited ' + top.top_competing[0].url + ' instead ' + top.top_competing[0].n + ' time(s)' : '') + '. Answer the question in the first lines, with a dated fact and a clear heading, as the cited page does.' }); }
  const now = p.checked_at;
  // CR26-R (section 209): only a place the one rule allows (featured, quoted, listed, an official list) goes to the Link Builder; a competitor, a
  // regulator's rulebook, a platform maker or a site it already left out never becomes a prospect again
  const prospect_rows = sources.filter(s => !['platform', 'authority', 'engine'].includes(s.kind) && tgt(s).ok && tgt(s).as !== 'publish' && s.citations >= 1).slice(0, 10).map(s => { const old = prospects.find(x => x.site_id === p.site_id && x.prospect_domain === s.domain && x.type === 'ai_source') || {};
    const top = (s.urls || [])[0] || null;   // v4.12: the exact page AI cites on that site (the one to be named on)
    const kept = DRAFTS.carry(old);   // P34-1: a draft written before the D12 / D13 gates is withdrawn, not carried into the refreshed row
    return { site_id: p.site_id, domain: p.domain, prospect_domain: s.domain, type: 'ai_source', rank: Number(old.rank) || 0, spam_score: Number(old.spam_score) || 0,
      detail: 'Cited ' + s.citations + 'x in AI answers (' + (s.engines.join(', ') || 'daily checks') + ')' + (s.topics.length ? ' about ' + s.topics.join(', ') : '') + (top && top.t ? ' — most cited page: "' + top.t + '"' : ''), source_url: top ? top.u : (old.source_url || ''), target_url: old.target_url || '',
      status: old.status || 'new', first_seen: old.first_seen || now, last_seen: now, won_at: old.won_at || '', outreach_subject: kept.outreach_subject, outreach_body: kept.outreach_body, drafted_at: kept.drafted_at, note: (kept.superseded ? DRAFTS.reason : '') || old.note || ({ official: 'official source: ask to be listed', media: 'news site: pitch a story or expert comment', directory: 'directory / review site: get listed' }[s.kind] || ''),
      // v4.10 columns kept as stored (the Backlink Monitor scores, finds contacts and writes follow-ups for these rows)
      score: old.score === '' || old.score == null ? null : Number(old.score), origin: old.origin || 'ai_visibility', contact_email: old.contact_email || '', contact_url: old.contact_url || '', contacted_at: old.contacted_at || '',
      followup_step: Number(old.followup_step) || 0, followup_subject: old.followup_subject || '', followup_body: old.followup_body || '', verified_at: old.verified_at || '', retired_at: '' }; });   // CR17-F: cited again, so not retired
  // CR17-F (2026-11-17, client report C5, section 196): a prospect that came from an AI question the panel has since RETIRED, and was never pitched,
  // is retired with it (retired_at set; the row and its status stay, nothing is deleted): devaicon's 25 Open edX prospects outlived their 12
  // retired questions by three weeks. RV.retiredSource decides; the Link Builder and the app read retired_at.
  { const PCOLS = ["site_id", "domain", "prospect_domain", "type", "rank", "spam_score", "detail", "source_url", "target_url", "status", "first_seen", "last_seen", "won_at", "outreach_subject", "outreach_body", "note", "score", "origin", "contact_email", "contact_url", "contacted_at", "followup_step", "followup_subject", "followup_body", "verified_at", "drafted_at", "retired_at"];
    const promptsAll = (() => { try { return $('Load AI Prompts').all().map(i => i.json).filter(r => r && r.prompt); } catch (e) { return []; } })();
    for (const old of prospects.filter(x => x.site_id === p.site_id && x.type === 'ai_source' && !prospect_rows.some(y => y.prospect_domain === x.prospect_domain))) {
      if (!RV.retiredSource(old, promptsAll)) continue;
      prospect_rows.push({ ...Object.fromEntries(PCOLS.map(c => [c, old[c] === undefined ? null : old[c]])), retired_at: now }); } }
  // brand names AI uses for businesses, with their website (Answer Analyst): the parser finds them next time even without a link
  // C-9: the period the headline rates were counted over, as counted — this run plus the pulse readings *AI Plan* took since the last
  // stored run (`since = previous.checked_at`), not a fixed "7 days" (exec 776 counted ONE pulse day and printed "the 7 days to …").
  const aliases = { ...(p.aliases || {}), ...learned };   // R83: the same names the rival set above was built from (D19: only a name that reads like a business name is learned)
  const aliasKeys = Object.keys(aliases).slice(-200); const aliasesTrim = Object.fromEntries(aliasKeys.map(k => [k, aliases[k]]));
  const cache_rows = Object.keys(aliasesTrim).length !== Object.keys(p.aliases || {}).length || JSON.stringify(aliasesTrim) !== JSON.stringify(p.aliases || {}) ? [{ key: 'ai_brands:' + p.site_id, kind: 'ai', site_id: p.site_id, value: J(aliasesTrim), updated_at: now }] : [];
  // G6: the run is measured — its state row says so, so no later start resumes it
  // R-E1 (2026-10-23, REVIEW_ENGINE.md): the `done` state carries the run's identity (its cycle key, request, caller) and when it finished, so a
  // retry of the same cycle job, a catch-up or an on-demand start that comes after it is answered with this stored week (AI Plan) instead of
  // paying for every question again; and the options' keys an earlier attempt of this run recorded (W2-E3 extras) are kept
  if (p.chunk) { const sb = p.spent_before || {}; const st0 = p.state_before || {}; const fin = new Date().toISOString();
    cache_rows.push(AIP.stateRow(p.site_id, { ...AIP.baseState(p), run_id: p.run_id, run_kind: p.run_kind, site_id: p.site_id, domain: p.domain, started_at: p.checked_at, updated_at: fin, finished_at: fin,
    chunk: p.chunk.no, status: 'done', asked: Rall.length, total: Rall.length, spent_dfs_usd: vis_row.cost_usd, spent_ai_usd: Number(sb.ai) || 0, executions: [...(p.chunk.executions || []), String($execution.id)].slice(-60),
    ...(st0.extras && st0.extras.run_id === p.run_id ? { extras: st0.extras } : {}) }, fin)); }
  return { json: { ...p, metrics: { asked: RC.length, asked_all: R.length, requests: Rall.length, answered: ans.length, samples, pulse_samples: pulseN, pulse_days: pulseDays, pulse_readings: PR.length, came_back, headline, aio_basis, volume_lookup, errors, error_rate, errors_list: error_list, failure_note, retried: retry.asked, retry_answered: retry.answered, mentioned, cited, mention_rate, mention_ci: [mention_lo, mention_hi], citation_rate, share_of_voice, visibility_score, avg_rank: vis_row.avg_rank, aio_presence, aio_citation_rate, brand_known, brand, delta,
    // B-L4: when the two runs are not like for like the customer is TOLD, in the place the change would have been
    delta_not_compared, panel, panel_before, delta_basis: prev ? (like.comparable ? 'compared with ' + String(prev.checked_at || '').slice(0, 10) + ' (' + panel_before + ' questions on ' + engText(engBefore) + ')' : like.why) : 'first run (baseline)',
    // B8-1: the other three headline tiles now carry what "Named in" always had — their own 95% range and their own verdict on the
    // change. B8-3 / B8-5: what the week's sample is actually made of, and what was never asked.
    // E19 (F1b): the share-of-voice range is taken over ANSWERS (its standard error), not as if every mention were an independent trial
    citation_ci: W2CI.headline.cited_rate.lo != null ? [W2CI.headline.cited_rate.lo, W2CI.headline.cited_rate.hi] : wilson(cited, samples), sov_ci: W2CI.headline.share_of_voice.lo != null ? [W2CI.headline.share_of_voice.lo, W2CI.headline.share_of_voice.hi] : H.sov == null ? [0, 0] : [Math.max(0, Math.round(10 * (H.sov - 1.96 * (H.sov_se || 0))) / 10), Math.min(100, Math.round(10 * (H.sov + 1.96 * (H.sov_se || 0))) / 10)], sov_denominator: mentioned + compTotal, sov_answers: H.sov_n,
    // F1b: "named in" by its own name, the place in the answers (with "too few answers" as null under the floor), the rule and the comparison
    rule_version: AVM.RULE_VERSION, named_rate: H.named_rate, named_ci: H.named_ci, first_rate: H.enough ? H.first_rate : null, avg_position: H.position_enough ? H.avg_position : null, position_answers: H.position_n,
    pos_visibility: H.enough ? H.pos_visibility : null, position_enough: H.position_enough, compare, rate_window: rwin,
    score_band, tests: delta ? delta.tests : null, enough_samples: samples >= MIN_RATE_SAMPLES, min_samples: MIN_RATE_SAMPLES,
    sample_note: samples >= MIN_RATE_SAMPLES ? '' : rateOf(mentioned, samples).why, pulse_basis, rate_period, capped, undecided_questions: undecided.length,
    // B8-8 / B8-9: each engine's own change test (or why it was not tested), and the one correction the tested alerts were judged by
    engine_changes, min_engine_samples: MIN_ENGINE_SAMPLES, multiple_tests: { method: multiple_tests.method, alpha: multiple_tests.alpha, tests: multiple_tests.tests, threshold_p: multiple_tests.threshold_p, threshold_z: multiple_tests.threshold_z, rejected: multiple_tests.rejected, results: multiple_tests.results, note: multiple_tests.note },
      sentiment_score, accuracy_issues: fact_check === 'checked' ? issues.length : null, fact_check, index_sov: vis_row.index_sov, ai_impressions, demand_total, lost_demand },
    ci: W2CI, sov: W2.sov, sentiment: W2S, impact: W2.impact, alert_rules: W2.alert_rules, window_28d: W2.window28, measure_ms: W2CI.ms + W2.ms,   // W2-E2
    engines, competitors: comp, software_named, sources, rival_sources, our_pages, gone_cited, questions, gaps, undecided, clusters, fanout, perception, traffic, access: acc, index, suggestions: sugg, market, alerts, actions: actions.slice(0, 10), to_link_builder, vis_row, answer_data, prospect_rows, cache_rows, cost_usd: exec_cost, run_cost_usd: vis_row.cost_usd, run_split, segments, panel: { ...panel_info, ids: undefined }, form_url: FORM_URL, api_url: API_URL } };
});
