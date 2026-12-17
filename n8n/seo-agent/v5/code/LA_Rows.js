/*__CLAIMS__*/
/*__LINK_KIT__*/
/*__LINK_ASSETS__*/
// R3-P6 (items 6 and 8): the month's rows of seo_data_reports, one per website and kind (data_report | tool_plan), keyed site:kind:month.
// The data report's text comes back from the writer with [[F3]] tokens; LA.reportGate fills the real numbers in and holds the draft for a
// person (needs_edit, with plain reasons) on any number that is not from the site's data, a named competitor, a claim about the business
// with no fact on file, or no pitch line quoting one number. The tool plan is held on a rate typed into the code or a price in the plan.
// Every row is a DRAFT: nothing is published or sent from here; the app shows it for review and approval.
const plans = $('Assets Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const pairOut = (inp, agent) => { let I = [], O = []; try { I = $(inp).all().map(i => i.json); } catch (e) {} try { O = $(agent).all().map(i => i.json); } catch (e) {}
  const parse = (o) => { let v = o && o.output; if (typeof v === 'string') { try { v = JSON.parse(v.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch (e) { v = null; } } return v && typeof v === 'object' ? v : null; };
  const m = new Map(); I.forEach((x, i) => { if (!x.skip && x.site_id) m.set(x.site_id, parse(O[i])); }); return m; };
const reportOut = pairOut('Report Writer Input', 'Data Report Writer'), toolOut = pairOut('Tool Writer Input', 'Tool Plan Writer');
let R = [], S = []; try { R = $('Tool Link Requests').all().map(i => i.json); } catch (e) {} try { S = $('Run Tool Links DFS Answers').all().map(i => i.json || {}); } catch (e) {}
const dfs = R.map((r, i) => ({ r, x: S[i] || {} })).filter(o => !o.r.skip);
const iso = new Date().toISOString(); const runId = String($execution.id || '');
const J = (v) => JSON.stringify(v == null ? null : v);
const FARM = /(seo|backlink|link-?building|guest-?post|directory-?submission|casino|betting|loan|essay)/i;
const reportRows = [], summary = [];
for (const p of plans) {
  const base = { site_id: p.site_id, domain: p.domain, month: p.month, run_id: runId, created_at: iso, updated_at: iso };
  if (p.report) {
    const r = p.report; const row = { key: r.key, kind: 'data_report', ...base, datasets_json: J(r.datasets), figures_json: J(r.figures), method_text: r.method, prospects_json: J(r.prospects) };
    if (r.skip) Object.assign(row, { status: 'skipped', reason_code: r.skip.code, reason_text: r.skip.text, title: '', page_md: '', press_summary: '', pitches_json: '[]', gate_json: '{}' });
    else {
      const o = reportOut.get(p.site_id);
      if (!o) Object.assign(row, { status: 'failed', reason_code: 'writer_failed', reason_text: 'The draft could not be written this time. It is tried again next month, or when you ask for it.', title: '', page_md: '', press_summary: '', pitches_json: '[]', gate_json: '{}' });
      else {
        const g = LA.reportGate(o, r.figures, { CL: typeof CL === 'undefined' ? null : CL, facts: r.facts, brand: p.brand, own_domain: p.domain, competitors: r.competitors, rivals: r.rivals || [], datasets: r.datasets || [], period: r.period });   // R3-7 + LAG-1 (period dates): every shipped text vs every rival
        // each pitch line goes to some of the known sites (round robin), so a site gets one number, never the same mail as its neighbour
        const pitches = g.pitches.map((x, i) => ({ ...x, for: r.prospects.filter((_, j) => j % g.pitches.length === i).map(q => q.domain) }));
        Object.assign(row, { status: g.status, reason_code: g.reasons.length ? g.reasons[0].code : '', reason_text: g.reasons.map(x => x.text).join(' '), title: g.title, page_md: g.page_md, press_summary: g.press_summary,
          pitches_json: J(pitches), gate_json: J({ reasons: g.reasons, used: g.used }) });
      }
    }
    reportRows.push(row); summary.push(p.domain + ' data report ' + row.status + (row.reason_code ? ' (' + row.reason_code + ')' : ''));
  }
  if (p.tool) {
    const t = p.tool; const row = { key: t.key, kind: 'tool_plan', ...base, datasets_json: '[]', figures_json: '[]', method_text: '', prospects_json: '[]', pitches_json: '[]', page_md: '', press_summary: '' };
    if (t.skip || !t.pick) Object.assign(row, { status: 'skipped', reason_code: (t.skip || {}).code || 'no_tool_keyword', reason_text: (t.skip || {}).text || '', title: '', tool_json: J({ others: t.others || [] }), gate_json: '{}' });
    else {
      const mineDfs = dfs.filter(o => o.r.site_id === p.site_id);
      const answers = mineDfs.map(o => ({ page: o.r.page, ans: o.x }));
      const unavailable = mineDfs.filter(o => { const t = ((o.x || {}).tasks || [])[0] || {}; return Number(t.status_code) !== 20000; }).length;
      const spent = Math.round(mineDfs.reduce((s, o) => s + (Number((o.x || {}).__dfs_cost_usd) || 0), 0) * 10000) / 10000;
      const linkers = LA.toolLinkers(answers, t.known || [], { domain: p.domain, competitors: t.competitors }, (it) => FARM.test(String(it.domain_from || '')));
      const o = toolOut.get(p.site_id) || null;
      const tool = { keyword: t.pick.keyword, volume: t.pick.volume, fit: t.pick.fit, service: t.pick.service, intent: t.pick.intent, others: t.others || [], pages: t.pages, linkers,
        cost: { dfs_requests: mineDfs.length, dfs_usd_cap: t.cost_cap_usd, dfs_usd: spent }, links_note: !t.pages.length ? 'No ranking page could be read for this search, so only the resource pages we already know are listed.' : unavailable ? 'The links of ' + unavailable + ' ranking page(s) could not be read this time.' : '',
        ...(o ? { tool_name: String(o.tool_name || '').slice(0, 120), h1: String(o.h1 || '').slice(0, 160), intro: String(o.intro || '').slice(0, 1200), outline: Array.isArray(o.outline) ? o.outline.slice(0, 12) : [],
          inputs: Array.isArray(o.inputs) ? o.inputs.slice(0, 12) : [], assumptions: Array.isArray(o.assumptions) ? o.assumptions.slice(0, 12) : [], code_html: String(o.code_html || '').slice(0, 60000) } : {}) };
      if (!o) Object.assign(row, { status: 'failed', reason_code: 'writer_failed', reason_text: 'The plan could not be written this time. It is tried again next month, or when you ask for it.', title: t.pick.keyword, tool_json: J(tool), gate_json: '{}' });
      else { const g = LA.toolGate(tool); Object.assign(row, { status: g.status, reason_code: g.reasons.length ? g.reasons[0].code : '', reason_text: g.reasons.map(x => x.text).join(' '), title: tool.tool_name || t.pick.keyword, tool_json: J(tool), gate_json: J({ reasons: g.reasons }) }); }
    }
    reportRows.push(row); summary.push(p.domain + ' tool plan ' + row.status + (row.reason_code ? ' (' + row.reason_code + ')' : ''));
  }
}
return [{ json: { report_rows: reportRows, summary } }];
