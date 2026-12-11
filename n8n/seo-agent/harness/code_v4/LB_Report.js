// Link Builder report per site (e-mail / callback stage link_builder; v4.13): pitches drafted and waiting for approval in the app, journalist
// requests on your topics, links you can add yourself (the listings checklist), redirects to add, and what won links did for their pages.
// G12 / G29 (2026-10-13, FIX_PLAN): "What your page changes did" reads a published or rewritten page against the same control group
// as a won link (one implementation, CT), and every figure carries its source, period and sample (LN).
// ---- shared report helpers (inlined by the build): the same look as the Site Tracker report ----
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const n = (v) => (Number(v) || 0).toLocaleString('en-GB');
const td = 'style="padding:4px 8px;border:1px solid #cbd5e1;font-size:13px;vertical-align:top"', th = 'style="padding:4px 8px;border:1px solid #cbd5e1;background:#f1f5f9;text-align:left;font-size:12px"';
const table = (headers, rows, empty) => rows.length ? '<table style="border-collapse:collapse;margin:6px 0;max-width:100%">' + '<tr>' + headers.map(h => '<th ' + th + '>' + esc(h) + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map(c => '<td ' + td + '>' + c + '</td>').join('') + '</tr>').join('') + '</table>' : '<p style="color:#64748b;font-size:13px">' + esc(empty || 'nothing to show') + '</p>';
const tile = (label, value, delta, color) => '<td style="padding:8px 12px;border:1px solid #e2e8f0;min-width:110px;vertical-align:top"><div style="font-size:11px;color:#64748b;text-transform:uppercase">' + esc(label) + '</div><div style="font-size:20px;font-weight:700">' + value + '</div><div style="font-size:12px;color:' + (color || '#475569') + '">' + delta + '</div></td>';
const h3 = (t) => '<h3 style="margin:18px 0 4px;font-size:15px;color:#0f172a">' + esc(t) + '</h3>';
const p_ = (t, muted) => '<p style="margin:4px 0;font-size:13px' + (muted ? ';color:#64748b' : '') + '">' + t + '</p>';
const pathOf = (u) => { const p = String(u || '').replace(/^https?:\/\/[^\/]+/i, ''); return p || '/'; };
const link = (u, label) => u ? '<a href="' + esc(u) + '" style="color:#1d4ed8">' + esc(label || pathOf(u)) + '</a>' : '—';
const dpts = (v) => v == null ? '' : (v > 0 ? '<span style="color:#15803d">▲ ' + v + ' pts</span>' : v < 0 ? '<span style="color:#b91c1c">▼ ' + Math.abs(v) + ' pts</span>' : 'no change');
const briefBox = (b) => b ? '<div style="background:#f8fafc;border-left:4px solid #1d4ed8;padding:10px 12px;margin:8px 0"><div style="font-weight:700;font-size:15px">' + esc(b.headline) + '</div><p style="margin:6px 0 0;font-size:13px">' + esc(b.summary) + '</p></div>' : '';
const alertBox = (alerts) => (alerts || []).length ? '<div style="background:#fef2f2;border-left:4px solid #b91c1c;padding:8px 12px;margin:8px 0">' + alerts.map(a => '<div style="font-size:13px">⚠ ' + esc(a.text || a) + '</div>').join('') + '</div>' : '';
const wrapDoc = (title, body) => '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title></head><body style="margin:24px">' + body + '</body></html>';
const b64 = (s) => Buffer.from(String(s), 'utf8').toString('base64');

// ---- lineage (G29, 2026-10-13, system review FIX_PLAN.md; CRITERIA_technical_tracking_reporting_ai_links.md 3.11) ----
// Every number a customer reads has to say where it came from, over what period, and how big the sample was. Before this, the AI
// visibility report said it (sample sizes, Wilson ranges) and the others did not: the weekly report printed "1,240 impressions" and
// "#8" side by side without saying that one is a 28-day Search Console count and the other one live sample of one results page.
// LN.of() carries that as structured fields next to the value (`source`, `period`, `sample`, `basis`), LN.note() turns them into one
// short line for a tooltip or a footnote, and LN.block() prints the whole list under a report as "Where these numbers come from".
// Rules: the vocabulary is the one the rest of the system already uses (G6 "modelled, not measured clicks", G8 `calibrated` /
// `modelled` / `unknown`, G28 statistical ranges, G26 `impact_basis`) - this kit makes it universal, it does not invent a second
// scheme. A modelled or uncalibrated number must say so. Where lineage is genuinely unknown the note reads "source not recorded":
// never a guessed source.
const LN = (() => {
  const MISSING = 'source not recorded';
  // where numbers come from. `label` is what a customer reads, `how` the one sentence about what that source can and cannot see.
  const SOURCES = {
    gsc: { label: 'Google Search Console', how: 'Google\'s own count of the impressions and clicks it served; the last 3 days are not final, and figures are averages across devices and locations' },
    gsc_history: { label: 'your stored Search Console history', how: 'the weekly Search Console readings we have kept for this site' },
    inspection: { label: 'Search Console URL Inspection', how: 'Google\'s own answer about one URL at the moment it was asked' },
    gsc_links: { label: 'your Search Console link export', how: 'the sample of links Google shows you; it is a sample, not the whole list' },
    ga4: { label: 'Google Analytics 4', how: 'visits measured on your site by your own GA4 property' },
    serp: { label: 'a live Google results page', how: 'one results page read through DataForSEO at that moment, from one country and one device' },
    kwdata: { label: 'Google Ads keyword data (through DataForSEO)', how: 'the provider\'s monthly search volume and cost per click; a provider estimate for a single keyword, not a measurement of your site' },
    backlink_index: { label: 'the DataForSEO backlink index', how: 'one crawler\'s index of the web: it finds much of the web, never all of it' },
    bing: { label: 'Bing Webmaster Tools', how: 'Bing\'s own figures for the site it has verified' },
    link_graph: { label: 'the Common Crawl web graph', how: 'a public crawl of the web, released every few months' },
    ahrefs: { label: 'the Ahrefs Domain Rating API', how: 'Ahrefs\' own 0-100 rating of a domain' },
    trends: { label: 'Google Trends', how: 'a relative index of search interest (100 = the peak of the period), not a count of searches' },
    ai_engines: { label: 'the AI assistants themselves', how: 'the answers ChatGPT, Gemini, Google AI Mode and the others gave to the questions in your panel' },
    ai_db: { label: 'the DataForSEO AI-answer database', how: 'a database of AI answers and the brands they name' },
    own_check: { label: 'our own fetch of the page', how: 'we requested the page ourselves and read what came back' },
    draft: { label: 'the finished draft itself', how: 'counted in the text this run wrote, before anybody published it' },
    crawl: { label: 'our crawl of your website', how: 'the pages we could reach and read on your site' },
    crux: { label: 'the Chrome User Experience Report', how: 'speed as real Chrome visitors experienced it over 28 days' },
    pagespeed: { label: 'Google PageSpeed Insights (Lighthouse)', how: 'one simulated mobile load in a lab, not what your visitors felt' },
    rdap: { label: 'the domain registry (RDAP, else WHOIS)', how: 'the registry\'s own record of when a domain was registered' },
    gbp: { label: 'Google Business Profile', how: 'the public listing Google holds for the business' },
    wikidata: { label: 'Wikidata', how: 'the public knowledge base search engines read' },
    web: { label: 'public web pages we read', how: 'pages we fetched and quoted; nothing behind a login' },
    you: { label: 'what you told us', how: 'the business profile, the monthly check-in or the forms you filled in' },
    model: { label: 'a model on top of measured data', how: 'computed from measured numbers with a published formula, not measured itself' },
    none: { label: MISSING, how: 'this figure reached the report without its source: treat it as unverified' },
  };
  // how the figure was arrived at. The words are the ones G6 / G8 / G28 already use.
  const BASIS = {
    measured: 'measured',
    calibrated: 'calibrated against your own measured data',
    modelled: 'modelled, not measured',
    one_sample: 'one sample, not an average',
    estimated: 'estimated',
    reported: 'reported by the source',
    unknown: MISSING,
  };
  const S = (v) => String(v == null ? '' : v);
  const fmt = (v) => (Number(v) || 0).toLocaleString('en-GB');
  const esc1 = (s) => S(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const src = (k) => SOURCES[k] || SOURCES.none;
  // "2026-09-15 to 2026-10-12 (28 days)" - the period a figure covers, never an empty string
  const range = (r, label) => { const o = r || {}; const a = S(o.start), b = S(o.end);
    if (!a && !b) return label ? S(label) : 'period not recorded';
    if (a && b) { const d = Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 864e5) + 1;
      return a + ' to ' + b + (Number.isFinite(d) && d > 0 ? ' (' + d + ' day' + (d === 1 ? '' : 's') + ')' : ''); }
    return 'to ' + (b || a); };
  const asOf = (at) => { const d = S(at).slice(0, 10); return d ? 'as of ' + d : 'date not recorded'; };
  const days = (n, end) => (Number(n) || 0) + ' days' + (S(end).slice(0, 10) ? ' to ' + S(end).slice(0, 10) : '');
  const sample = (n, unit) => (n == null || n === '' || !Number.isFinite(Number(n))) ? 'sample not recorded' : fmt(n) + (unit ? ' ' + S(unit) : '');
  // one figure's lineage, as structured fields beside the value
  const of = (figure, source, o) => { const x = o || {}; const key = SOURCES[source] ? source : 'none';
    const basis = BASIS[x.basis] ? x.basis : (key === 'none' ? 'unknown' : 'measured');
    return { figure: S(figure), source: key, source_label: src(key).label, source_how: src(key).how,
      period: S(x.period) || 'period not recorded', sample: x.sample == null ? 'sample not recorded' : S(x.sample),
      basis, basis_label: BASIS[basis], note: S(x.note) };
  };
  // a figure whose source nobody recorded: say exactly that instead of inventing one
  const unknown = (figure, why) => ({ figure: S(figure), source: 'none', source_label: MISSING, source_how: src('none').how,
    period: '', sample: '', basis: 'unknown', basis_label: MISSING, note: S(why) });
  // "Google Search Console · 2026-09-15 to 2026-10-12 (28 days) · 1,240 impressions · measured"
  const note = (l) => { const x = l || {}; const lbl = x.source_label || MISSING;
    return [lbl, x.period, x.sample, x.basis_label === lbl ? '' : x.basis_label, x.note].filter(Boolean).join(' · '); };
  const isHonest = (l) => !!l && (l.basis !== 'unknown' || note(l).indexOf(MISSING) >= 0);
  // ---- the evidence half of the same rule (R10, promoted to the class by lineage_lint.py, 2026-10-15) ----
  // A finding is a figure like any other: it may not be shown without the thing that shows it. R10 was exactly this - Google
  // retired the Mobile Usability report, the API answered VERDICT_UNSPECIFIED for every page, and the audit raised a HIGH finding
  // on 45 of 47 pages whose evidence string was "/:  | /whatwedo/ai-automation: " - punctuation and nothing else. So the test is
  // not `evidence !== ''`: a string that is only separators, brackets or a bare "0" carries no evidence either.
  const hasEvidence = (f) => {
    const ev = S((f || {}).evidence).replace(/<[^>]*>/g, ' ');     // markup is not evidence
    return /[A-Za-z]|[1-9]/.test(ev.replace(/[\s;|,.:·\-–—()\[\]\/]+/g, ' '));
  };
  // the findings that may be shown, and the titles of the ones held back. `allow` names a title that is evidence in itself
  // (a count in the title, a note about data that could not be collected); everything else has to carry its own.
  const unevidenced = (list, o) => { const x = o || {}; const allow = (x.allow || []).map(S);
    return (list || []).filter(f => f && !hasEvidence(f) && allow.indexOf(S(f.title)) < 0).map(f => S(f.title || f.id || 'untitled')); };
  const evidenced = (list, o) => { const x = o || {}; const allow = (x.allow || []).map(S);
    const keep = (list || []).filter(f => f && (hasEvidence(f) || allow.indexOf(S(f.title)) >= 0));
    if (typeof x.onDrop === 'function') { const d = unevidenced(list, o); if (d.length) x.onDrop(d); }
    return keep; };
  const evidenceNote = (dropped) => (dropped || []).length
    ? (dropped.length + ' finding(s) were left out because nothing was measured to show them: ' + dropped.slice(0, 5).join(', ')) : '';
  const html = (l) => '<span style="color:#64748b;font-size:11px">' + esc1(note(l)) + '</span>';
  const line = (l) => '<div style="color:#64748b;font-size:11px;margin-top:2px">' + esc1(note(l)) + '</div>';
  // the block under a report: one row per figure, so no number is left without a source, a period and a sample
  const block = (list, o) => { const rows = (list || []).filter(Boolean); const x = o || {};
    const td = 'style="padding:3px 8px;border:1px solid #cbd5e1;font-size:11px;vertical-align:top;color:#334155"';
    const th = 'style="padding:3px 8px;border:1px solid #cbd5e1;background:#f1f5f9;text-align:left;font-size:11px"';
    if (!rows.length) return '';
    return '<h3 style="margin:18px 0 4px;font-size:13px;color:#0f172a">' + esc1(x.title || 'Where these numbers come from') + '</h3>'
      + '<table style="border-collapse:collapse;margin:4px 0;max-width:100%">'
      + '<tr><th ' + th + '>Figure</th><th ' + th + '>Source</th><th ' + th + '>Period</th><th ' + th + '>Sample</th><th ' + th + '>How it was arrived at</th></tr>'
      + rows.map(l => '<tr><td ' + td + '>' + esc1(l.figure) + '</td><td ' + td + '>' + esc1(l.source_label) + '</td><td ' + td + '>' + esc1(l.period || '-')
        + '</td><td ' + td + '>' + esc1(l.sample || '-') + '</td><td ' + td + '>' + esc1([l.basis_label, l.note].filter(Boolean).join(': ')) + '</td></tr>').join('')
      + '</table><p style="color:#64748b;font-size:11px;margin:4px 0">' + esc1(x.footer || 'A figure marked "' + BASIS.modelled + '" is computed, not counted; "' + MISSING + '" means the figure reached this report without its source and should be treated as unverified.') + '</p>';
  };
  return { of, unknown, note, html, line, block, range, asOf, days, sample, isHonest, hasEvidence, evidenced, unevidenced,
    evidenceNote, SOURCES, BASIS, MISSING };
})();
// ---- change test (G12, 2026-10-13, system review FIX_PLAN.md; CRITERIA_technical_tracking_reporting_ai_links.md 3.4) ----
// "We changed the page and clicks went up" is not a result: seasonality and Google's own updates move every page on a site at once
// (P1: CausalImpact, Brodersen et al. 2015 - measuring a change needs a control or a counterfactual; P2: even the most reliable test
// type SearchPilot publishes wins only about 2 times in 3). The Link Builder already measured a won link against a control group of
// the site's OTHER pages over the same weeks; this kit is that same comparison, lifted out so a PAGE CHANGE can be read the same way.
// The verdicts are graded and deliberately weak: "likely helped" / "possibly helped" / "no clear effect yet" / "too early to tell" /
// "can't tell". Nothing here ever says a change CAUSED anything - a control group narrows the alternatives, it does not prove a cause.
const CT = (() => {
  const LABELS = { likely_helped: 'Likely helped', possibly_helped: 'Possibly helped', no_effect_yet: 'No clear effect yet', too_early: 'Too early to tell', cant_tell: 'Can\'t tell' };
  const MIN_WEEKS = 6;          // a change read before 6 weeks says "too early": Google needs weeks to settle (P2: ~10 weeks per position for a link)
  const MIN_OTHERS = 3;         // fewer than 3 other pages to compare with = no usable control group, so the verdict can only be "possibly"
  const r1 = (n) => Math.round(10 * n) / 10;
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
  const S = (v) => String(v == null ? '' : v);
  const NOTES = {
    link: { early: 'read at 6, 10 and 16 weeks after the link went live', no_data: 'the page had no search impressions before or after the link' },
    page: { early: 'read at 6, 10 and 16 weeks after the change', no_data: 'the page had no search impressions before or after the change' },
  };
  const label = (v) => LABELS[v] || S(v);
  /**
   * One change, against the control group of the site's other pages over the same window. Positions: lower is better, so a positive
   * `page_change` means the page moved UP. `others` are the control pages' own moves (before - after), unrounded.
   * o: { weeks, base, now, others, joint, kind, min_weeks, min_others, no_data, early }
   */
  const compare = (o) => {
    const x = o || {}; const kind = NOTES[x.kind] ? x.kind : 'page';
    const minWeeks = x.min_weeks == null ? MIN_WEEKS : x.min_weeks, minOthers = x.min_others == null ? MIN_OTHERS : x.min_others;
    const weeks = Math.max(0, Math.floor(Number(x.weeks) || 0));
    const out = { weeks, base_position: 0, position: 0, page_change: 0, control_change: 0, control_spread: 0, control_pages: 0, effect: 0, verdict: '', verdict_label: '', note: '' };
    if (weeks < minWeeks) { out.verdict = 'too_early'; out.note = S(x.early) || NOTES[kind].early; out.verdict_label = label(out.verdict); return out; }
    const base = x.base == null || x.base === '' ? null : Number(x.base), now = x.now == null || x.now === '' ? null : Number(x.now);
    if (!Number.isFinite(base) || !Number.isFinite(now) || base <= 0 || now <= 0) {
      out.verdict = 'cant_tell'; out.note = S(x.no_data) || NOTES[kind].no_data; out.verdict_label = label(out.verdict); return out; }
    const others = (x.others || []).map(Number).filter(Number.isFinite);
    out.base_position = r1(base); out.position = r1(now); out.page_change = r1(out.base_position - out.position);
    const mid = median(others);
    out.control_change = r1(mid); out.control_spread = r1(median(others.map(d => Math.abs(d - mid)))); out.control_pages = others.length;
    out.effect = r1(out.page_change - out.control_change);
    const joint = Number(x.joint) || 0;
    out.verdict = others.length < minOthers ? (out.effect > 1 ? 'possibly_helped' : 'no_effect_yet')
      : out.effect > Math.max(1, 2 * out.control_spread) && !joint ? 'likely_helped'
      : out.effect > Math.max(0.5, out.control_spread) ? 'possibly_helped' : 'no_effect_yet';
    out.verdict_label = label(out.verdict);
    out.note = (joint ? (kind === 'link' ? 'another link to this page within 4 weeks (credit shared); ' : 'another change to this page within 4 weeks (credit shared); ') : '')
      + (others.length < minOthers ? 'few other pages to compare with; ' : '')
      + 'position ' + out.base_position + ' → ' + out.position + ' vs the site\'s other pages ' + (out.control_change >= 0 ? '+' : '') + out.control_change;
    return out;
  };
  const method = 'Each change is dated and read against a control group: the same page\'s average Google position before and after, minus what the site\'s OTHER pages did over the same weeks. That removes the part of the move that was the season, the market or a Google update. "Likely helped" means the page beat its control group by more than twice the spread of the control group itself and nothing else changed on that page in the same four weeks; "possibly helped" means it beat the control group by less than that; "no clear effect yet" means it did not. A control group narrows the alternatives: it is never proof of cause.';
  const summary = (rows) => { const list = (rows || []); const by = (v) => list.filter(r => r.verdict === v).length;
    return { total: list.length, likely_helped: by('likely_helped'), possibly_helped: by('possibly_helped'), no_effect_yet: by('no_effect_yet'), too_early: by('too_early'), cant_tell: by('cant_tell'),
      read: list.filter(r => !['too_early', 'cant_tell'].includes(r.verdict)).length }; };
  return { compare, label, summary, method, LABELS, NOTES, MIN_WEEKS, MIN_OTHERS, r1, median };
})();
// ---- LBF: the link-building funnel per tactic (BL-B 2026-12-10, contract 3) ----
// The engine's report and callback count the same stages, with the same names, as the app's linkFunnel() (app/shared/src/link-funnel.ts):
// found -> qualified (not left out) -> pitch_ready (in the client's review queue: drafted, held for the client's edit, or a "do it yourself" to-do) -> contacted (prospect contacted
// or later) -> replied -> won -> live (our own check found the link on the page, rel follow, no noindex). A later stage counts toward every
// earlier one, so the numbers never grow from left to right. Tactic = the outreach row's type (redirect rows are fixes on our own site, not
// a tactic). As in the app, a pitch held for the client's edit IS pitch_ready (the app lets the client edit, save and approve it); the
// held count is reported apart ("why nothing went out"), and the stall alert counts approvable drafts, not this stage. Inlined by build_monitors.py (marker LB_FUNNEL in a block comment). Pure.
const LBF = (() => {
  const STAGES = ['found', 'qualified', 'pitch_ready', 'contacted', 'replied', 'won', 'live'];
  const S = (v) => String(v == null ? '' : v);
  const zero = () => ({ found: 0, qualified: 0, pitch_ready: 0, contacted: 0, replied: 0, won: 0, live: 0 });
  const jp = (t) => { try { return JSON.parse(t || '{}') || {}; } catch (e) { return {}; } };
  const key = (d, t) => S(d).toLowerCase() + '|' + S(t);
  const follow = (rel) => !/\b(nofollow|ugc|sponsored)\b/i.test(S(rel));
  /** rows: the site's outreach rows (stored merged with this run's); prospects: its prospect rows; ledger: its seo_backlinks rows */
  function count(rows, prospects, ledger) {
    const P = new Map((prospects || []).map(p => [key(p.prospect_domain, p.type), p]));
    const live = new Set((ledger || []).filter(l => S(l.verify) === 'found' && follow(l.rel) && !(l.noindex === true || /^(true|1)$/i.test(S(l.noindex))) && !/^(lost|gone)$/i.test(S(l.status))).map(l => S(l.ref_domain).toLowerCase().replace(/^www\./, '')));
    const by = {}; const total = zero(); const held = {}; const left = {}; let open = 0;
    for (const o of rows || []) {
      const type = S(o.type); if (!type || type === 'redirect') continue;
      const st = S(o.status); const pr = P.get(key(o.prospect_domain, type)) || {}; const ps = S(pr.status);
      const ck = jp(o.checks_json); const w = ck.won || {};
      const won = ps === 'won' || (w.state === 'live' && !!w.won_at);
      const replied = won || ps === 'replied';
      const contacted = replied || ps === 'contacted' || !!S(pr.contacted_at) || ['contacted', 'replied', 'won', 'lost', 'done'].includes(st);   // FX-E: a to-do the client did (done) is a step taken, as in the app's linkFunnel
      const ready = contacted || st === 'drafted' || st === 'needs_edit' || st === 'todo';
      const qualified = ready || st !== 'not_fit';
      const isLive = won && ((w.state === 'live' && follow(w.rel) && !w.noindex) || live.has(S(o.prospect_domain).toLowerCase().replace(/^www\./, '')));
      if (st === 'drafted' && !contacted) open++;   // a draft not sent yet (a won row may still read drafted)
      const c = by[type] || (by[type] = zero());
      for (const [k, on] of [['found', true], ['qualified', qualified], ['pitch_ready', ready], ['contacted', contacted], ['replied', replied], ['won', won], ['live', isLive]]) if (on) { c[k]++; total[k]++; }
      if (st === 'needs_edit') for (const h of S(o.fit_reason).replace(/^held for your edit:\s*/i, '').split(/;\s+/).filter(Boolean)) held[h] = (held[h] || 0) + 1;
      if (st === 'not_fit') { const rc = S(o.reason_code) || 'other'; left[rc] = (left[rc] || 0) + 1; }
    }
    const statusN = (x) => (rows || []).filter(o => S(o.status) === x && S(o.type) !== 'redirect').length;
    return { by, total, held, left, needs_edit: statusN('needs_edit'), needs_contact: statusN('needs_contact'), drafted: open, todo: statusN('todo') };
  }
  const top = (m) => Object.entries(m || {}).sort((a, b) => b[1] - a[1])[0] || null;
  const LEFT_WORDS = { competitor: 'a competitor of yours', competitor_list: "a competitor's own list", government: 'a government site', platform: 'a platform page', off_topic: 'off your topics',
    sells_links: 'it sells links or is a link farm', page_gone: 'the page is gone', homepage_only: 'only a homepage', job_board: 'a job listing', low_authority: 'too little authority', writer_skip: 'the writer saw no fit' };
  /** one plain line: why no pitch can go out this week ('' when one can) */
  function whyNothing(f, o) {
    const x = f || {}; const opt = o || {};
    if (opt.free_only) return 'This was a free check: pitches are only written in the weekly run.';
    if ((x.drafted || 0) > 0) return '';
    if ((x.needs_edit || 0) > 0) { const h = top(x.held); return 'Every pitch written waits for your edit (' + x.needs_edit + ' held' + (h ? '; most often: ' + String(h[0]).replace(/^needs you:\s*/i, 'fill in ') : '') + '). Open Link building to fix and approve them.'; }
    if ((x.needs_contact || 0) > 0) return 'The sites worth a pitch have no e-mail address on their own site (' + x.needs_contact + '): use their contact forms in Link building.';
    if ((x.total || {}).found && !(x.total || {}).qualified) { const l = top(x.left); return 'Every site found was left out' + (l ? ' (most often: ' + (LEFT_WORDS[l[0]] || l[0].replace(/_/g, ' ')) + ')' : '') + '.'; }
    if ((x.todo || 0) > 0) return 'No e-mail pitch this week. ' + x.todo + ' listing step(s) wait for you to do yourself.';
    return 'No site worth a pitch was found this week.';
  }
  return { STAGES, count, whyNothing };
})();
// reads LB Assemble and LB Rows explicitly: the node before this one saves Data Table rows and outputs those rows
const A = $('LB Assemble').all().map(i => i.json).filter(s => !s.skip); const R = $('LB Rows').all().map(i => i.json);
const parse = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
const ANGLE = { broken: 'Dead link on their page', lost: 'Link to restore', mention: 'Mention without a link', list: 'List that leaves you out', ai_source: 'Page AI cites', resource: 'Resource page', gap: 'Links to competitors', comp_new: 'Just linked to a competitor', press: 'Journalist request', digest: 'Journalist request (digest)', podcast: 'Podcast that takes guests' };
const ASSET_KIND = { data: 'Data study', tool: 'Free tool', template: 'Template', guide: 'Definitive guide' };   // L6
const VERDICT = CT.LABELS;   // G12: one set of graded verdicts for links and page changes
const CHANGE = { published: 'Published', rewritten: 'Rewritten' };
const WON_STATE = { live: 'Still live', at_risk: 'Not found this week', lost: 'Gone', not_checked: 'Could not be read', not_won: 'Not counted as won' };   // B11-2; CR17-E (195): a "won" that was a junk page or that nobody was written to
const STATUS = { linked: 'Linked', listed: 'Listed (no link seen)', missing: 'Not listed', submitted: 'Submitted', unknown: 'To check and claim (we could not check it)', ignored: 'Not relevant' };
return A.map(s => {
  const r = R.find(x => x.site_id === s.site_id) || { outreach_rows: s.outreach_rows, drafted: 0, skipped: 0 };
  const rows = r.outreach_rows || [];
  const drafted = rows.filter(o => o.status === 'drafted' && String(o.drafted_at) === s.checked_at);
  const heldRows = rows.filter(o => o.status === 'needs_edit' && String(o.drafted_at) === s.checked_at);   // L2: written, but a check failed — the app shows the reasons
  const press = rows.filter(o => ['press', 'digest'].includes(o.type));   // L5: the Bluesky requests and the ones read from a journalist digest in your mailbox
  const podcasts = rows.filter(o => o.type === 'podcast' && o.status !== 'not_fit');
  const podcastsOut = rows.filter(o => o.type === 'podcast' && o.status === 'not_fit');
  const ideas = s.asset_ideas || [];
  // R2-E1 (contract 6): an idea no competitor page proves yet (proven:false) says so in its own row, and the heading text follows
  const provenIdeas = ideas.filter(i => i.proven !== false), unprovenIdeas = ideas.filter(i => i.proven === false);
  const UNPROVEN = 'Not yet proven in your market';
  const fixes = rows.filter(o => o.type === 'redirect');
  const listings = (s.listing_rows || []).slice().sort((a, b) => (a.status === 'linked') - (b.status === 'linked') || a.priority - b.priority);
  const wonChecks = (s.won_checks || []).slice().sort((a, b) => ['lost', 'at_risk', 'not_checked', 'live'].indexOf(a.state) - ['lost', 'at_risk', 'not_checked', 'live'].indexOf(b.state));   // B11-2: what needs the owner first
  const reads = (s.impact_rows || []).filter(x => x.kind !== 'page_change');
  const changeReads = (s.impact_rows || []).filter(x => x.kind === 'page_change');
  const sm = s.summary;
  // BL-B (contract 3): the funnel per tactic, from the stored rows with this run's on top, and one plain line when nothing can go out
  const fb = s.funnel_base || { rows: [], prospects: [], live: [] };
  const kk = (o) => String(o.prospect_domain || '').toLowerCase() + '|' + String(o.type || '');
  const mergeBy = (a, b) => { const m = new Map(); for (const o of a) m.set(kk(o), o); for (const o of b) m.set(kk(o), o); return [...m.values()]; };
  const allRows = mergeBy(fb.rows || [], rows); const allProspects = fb.prospects || [];
  const F = LBF.count(allRows, allProspects, fb.live || []);
  const why_nothing = LBF.whyNothing(F, { free_only: s.free_only });
  const stall = r.stall || null;
  const todos = allRows.filter(o => o.status === 'todo').map(o => { const ck = parse(o.checks_json, {}) || {}; const t = ck.todo || {};
    return { prospect_domain: o.prospect_domain, type: o.type, reason_code: o.reason_code, url: t.url || o.page_url || '', steps: t.steps || [], competitors: t.competitors || [], why: o.fit_reason }; });
  let html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:860px;color:#0f172a">';
  html += '<h2 style="margin:0 0 4px">Link building — ' + esc(s.domain) + '</h2>' + p_(esc(s.checked_at.slice(0, 10)) + ' · new link opportunities, pitches ready for your approval, and what your links did', true);
  if (s.free_only) html += p_('<b>Free check</b>: opportunities, contacts, listings and redirects only — no e-mails drafted and no DataForSEO.', true);
  html += '<table style="border-collapse:collapse;margin:8px 0"><tr>' + tile('Pitches ready', n(r.drafted || 0), (r.held ? r.held + ' more need your edit' : 'approve them in the app')) + tile('Journalist requests', n(sm.press), 'on your topics') + tile('Not listed yet', n(sm.listings_missing), 'places to add yourself') + tile('Redirects to add', n(sm.redirects), 'old URLs that 404')
    + (podcasts.length ? tile('Podcast shows', n(podcasts.length), 'that take guests') : '') + (ideas.length ? tile('Asset ideas', n(ideas.length), provenIdeas.length ? 'from your market' : 'not yet proven in your market') : '') + '</tr></table>';
  if (why_nothing) html += p_('<b>Why nothing went out:</b> ' + esc(why_nothing), true);
  if ((s.profile_problems || []).length) html += p_('<b>' + esc(s.profile_step || 'Fix your business profile first.') + '</b> ' + esc(s.profile_problems.join(' ')) + (sm.profile_hold ? ' ' + n(sm.profile_hold) + (sm.profile_hold === 1 ? ' listing that shows your address waits' : ' listings that show your address wait') + ' for it.' : '') + ' Other pitches go on as usual.', true);   // R3-P5 (rules)
  if (stall) html += p_('<b>No pitch has been ready for ' + n(stall.weeks) + ' runs in a row</b> (since ' + esc(stall.since) + ', ' + n(stall.written) + ' written). We have been told and are looking at it; the held pitches below say what each one needs.', true);
  html += h3('Your link funnel') + table(['Kind', 'Found', 'Worth a pitch', 'Ready for you', 'Sent', 'Replied', 'Won', 'Live and counted'],
    Object.entries(F.by).sort((a, b) => b[1].found - a[1].found).map(([t, c]) => [esc(ANGLE[t] || t), n(c.found), n(c.qualified), n(c.pitch_ready), n(c.contacted), n(c.replied), n(c.won), n(c.live)]), 'nothing found yet');
  if (todos.length) html += h3('Do it yourself: free profiles and lists') + table(['Where', 'What to do'], todos.slice(0, 20).map(t => [link(t.url, t.prospect_domain), esc((t.steps || []).join(' ')) + (t.competitors.length ? '<div style="font-size:12px;color:#64748b">Already lists ' + esc(t.competitors.join(', ')) + '</div>' : '')]), '')
    + p_('These are places where companies are listed. Claim or add your free profile yourself; we never pay for a listing or a link.', true);
  html += h3('Pitches drafted this week') + table(['Site', 'Why them', 'Your page', 'First subject'], drafted.map(o => { const seq = parse(o.sequence_json, []) || []; return [link(o.page_url || ('https://' + o.prospect_domain + '/'), o.prospect_domain), esc(ANGLE[o.type] || o.type) + (o.evidence ? '<div style="font-size:12px;color:#64748b">' + esc(o.evidence.slice(0, 160)) + '</div>' : ''), link(o.target_url), esc((seq[0] || {}).subject || '')]; }),
    s.free_only ? 'free check: no drafts' : 'no new pitches this week');
  if (heldRows.length) html += h3('Pitches that need your edit before they go out') + table(['Site', 'Why it is held', 'First subject'], heldRows.map(o => { const seq = parse(o.sequence_json, []) || [];
    return [link(o.page_url || '', o.prospect_domain), esc(String(o.fit_reason || '').replace(/^held for your edit: /, '')), esc((seq[0] || {}).subject || '')]; }), '')
    + p_('Every pitch is checked before it is offered: nothing is claimed about your business that your profile does not carry, the address is on their own domain, something from their page is quoted, there is one link to your page, and the e-mail is short with one ask.', true);
  if (rows.some(o => o.status === 'needs_contact')) html += p_(n(rows.filter(o => o.status === 'needs_contact').length) + ' good prospect(s) have no e-mail address on their site: the app lists their contact forms.', true);
  if (press.length) html += h3('Journalist requests on your topics') + table(['Request', 'Deadline', 'How to answer'], press.map(o => [link(o.page_url, o.page_title || 'request') + '<div style="font-size:12px;color:#64748b">' + esc(String(o.evidence).slice(0, 220)) + '</div>', esc(o.deadline || '—'), o.contact_email ? 'e-mail ' + esc(o.contact_email) : 'reply on Bluesky']), '');
  if (podcasts.length) html += h3('Podcast shows that take guests') + table(['Show', 'Why it fits', 'Who to ask'], podcasts.map(o => { const ck = parse(o.checks_json, {}) || {};
    return [link(o.page_url, o.page_title || o.prospect_domain) + (ck.platform ? ' <span style="font-size:12px;color:#64748b">· ' + link(ck.platform, 'listing') + '</span>' : ''),
      esc(o.fit_reason) + (o.evidence ? '<div style="font-size:12px;color:#64748b">' + esc(o.evidence.slice(0, 200)) + '</div>' : ''),
      o.contact_email ? esc(o.contact_email) : o.contact_form_url ? link(o.contact_form_url, 'their contact form') : 'no contact on their own domain']; }), '')
    + p_('A guest appearance is agreed by you, never by us: the pitch offers you as a guest and waits for your approval.' + (podcastsOut.length ? ' ' + n(podcastsOut.length) + ' show(s) were set aside (off your topics, finished, no contact on their own domain) — the app lists the reason.' : ''), true);
  if (provenIdeas.length) html += h3('Assets that earn links in your market') + table(['Idea', 'What it takes', 'What this is based on'], provenIdeas.map(i => [esc(ASSET_KIND[i.kind] || i.kind) + ': ' + esc(i.idea),
    esc(i.how), esc(i.basis) + '<div style="font-size:12px;color:#64748b">' + (i.examples || []).map(x => link(x.url, (x.title || x.url).slice(0, 70)) + ' (' + n(x.rds) + ')').join('<br>') + '</div>']), '')
    + p_('These are the kinds of page that have earned links for your competitors, with the pages that prove it and the number of websites linking to each. Making one is work, and no asset is a promise of links — it is the best-evidenced bet in your market.', true);
  if (unprovenIdeas.length) html += h3('Ideas for a page that could earn links (' + UNPROVEN.toLowerCase() + ')') + table(['Idea', 'What it takes', 'What this is based on'], unprovenIdeas.map(i => [esc(ASSET_KIND[i.kind] || i.kind) + ': ' + esc(i.idea)
    + '<div style="font-size:12px;color:#b45309;font-weight:bold">' + UNPROVEN + '</div>', esc(i.how), esc(i.basis)]), '')
    + p_('Your competitors\' pages do not show which kind of page earns links here yet, so these ideas come from what you sell. They are not proven in your market. If you make one, start small, and we will tell you if it earns links. We never write or publish these pages for you.', true);
  const brandRows = listings.filter(l => l.category === 'brand');   // R3-P5 (item 11): brand links help trust and AI answers, not rankings
  if (brandRows.length) html += p_('<b>Brand links</b>: ' + n(brandRows.filter(l => l.status === 'linked').length) + ' of ' + n(brandRows.length) + ' profiles link to your website. They help people and AI answers trust you, not your rankings.', true);
  if (listings.length) html += h3('Links you can add yourself') + table(['Where', 'Status', 'Competitors there', 'Why'], listings.slice(0, 20).map(l => [l.submit_url && l.status !== 'linked' ? link(l.submit_url, l.name) : esc(l.name), esc(STATUS[l.status] || l.status) + (l.profile_url ? ' · ' + link(l.profile_url, 'profile') : ''), esc(l.competitors || '—'), esc(String(l.why).slice(0, 200))]), '');
  if (fixes.length) html += h3('Redirects to add (old URLs that now answer 404)') + table(['Old URL', 'Redirect to', ''], fixes.slice(0, 20).map(f => [esc(f.page_url), link(f.target_url), esc(f.target_reason)]), '');
  // B11-2: the links you already have, read again on their own page this week. A link is "live" because we fetched the page and
  // found it, not because a row once said so; a page we could not read says so and counts as neither live nor lost.
  if (wonChecks.length) {
    html += h3('Links you won — are they still there?')
      + '<table style="border-collapse:collapse;margin:8px 0"><tr>' + tile('Still live', n(sm.won_live), 'found on their page ' + esc(s.checked_at.slice(0, 10)))
      + (sm.won_at_risk ? tile('Gone once', n(sm.won_at_risk), 'checked again next week') : '') + (sm.won_lost ? tile('Gone', n(sm.won_lost), 'missing twice running') : '')
      + (sm.won_unchecked ? tile('Not checked', n(sm.won_unchecked), 'their site blocks checks') : '') + '</tr></table>'
      + table(['Linking page', 'What we found', 'Link text'], wonChecks.map(w => [link(w.url, w.prospect_domain), esc(WON_STATE[w.state] || w.state) + '<div style="font-size:12px;color:#64748b">' + esc(w.why) + '</div>',
        w.state === 'live' ? esc(w.anchor || '—') + (w.rel && w.rel !== 'follow' ? ' <span style="font-size:12px;color:#64748b">(' + esc(w.rel) + ')</span>' : '') : '—']), '')
      + p_('One reading is never a loss: a link we cannot find is checked again the following week and only called gone when it is missing twice running — and a page behind a bot wall or one that needs JavaScript is reported as "not checked", never as gone. Links a backlink index already reports are re-read by the backlink monitor instead, so no page is fetched twice.', true)
      + (sm.won_lost ? p_('Losing one is normal and not a reflection on the work: of 865,000 links tracked by Linkody (June 2026), about 63% were still live a year on and a third had gone. What is worth doing is asking: a link removed in an edit often goes back when you ask the person who put it there.', true) : '');
  }
  const ba = (b, a) => (b == null || b === '') ? '-' : esc(b + ' → ' + (a == null || a === '' ? 'not yet' : a));   // R3-P4 (item 9): the 28 days before → the 28 days after
  if (reads.length) html += h3('What your links did') + table(['Link from', 'Your page', 'Weeks', 'Impressions', 'Clicks', 'Position', 'Verdict'], reads.slice(0, 15).map(x => [esc(x.ref_domain), link(x.target_url), n(x.weeks), ba(x.base_impressions, x.impressions), ba(x.base_clicks, x.basis === 'search_console' ? x.clicks : ''), x.base_position ? x.base_position + ' → ' + (x.position || 'not yet') : '-', esc(VERDICT[x.verdict] || x.verdict) + (x.note ? '<div style="font-size:12px;color:#64748b">' + esc(x.note) + '</div>' : '')]), '');
  if (changeReads.length) html += h3('What your page changes did') + table(['Page', 'Change', 'Since', 'Weeks', 'Position', 'Verdict'], changeReads.slice(0, 15).map(x => [link(x.target_url), esc(CHANGE[x.change] || x.change || 'changed'), esc(x.t0), n(x.weeks),
    x.base_position ? x.base_position + ' → ' + x.position : '—', esc(VERDICT[x.verdict] || x.verdict) + (x.note ? '<div style="font-size:12px;color:#64748b">' + esc(x.note) + '</div>' : '')]), '')
    + p_(esc(CT.method), true);
  html += p_('Nothing is sent for you: every pitch waits for your approval in the app and goes out from your own mailbox. Listings are never submitted automatically.', true);
  // G29: where the figures in this report come from
  const lineage = [
    LN.of('Position before and after, for links and page changes', 'gsc_history', { basis: 'measured', period: 'the stored 28-day periods, the last one ending ' + esc(s.checked_at.slice(0, 10)),
      sample: LN.sample(reads.length + changeReads.length, 'readings (' + reads.length + ' links, ' + changeReads.length + ' page changes)'), note: 'impression-weighted average position per page; the control group is the site\'s other pages over the same weeks' }),
    LN.of('New opportunities, journalist requests and listings', 'web', { basis: 'measured', period: LN.asOf(s.checked_at), sample: LN.sample(rows.length, 'prospects read this run'), note: 'pages we fetched ourselves; a page behind a bot wall is reported as "not checked", never as "missing"' }),
    ...(unprovenIdeas.length ? [LN.of('Ideas for a page that could earn links', 'crawl', { basis: 'modelled', period: LN.asOf(s.checked_at), sample: LN.sample(unprovenIdeas.length, 'ideas from what you sell'),
      note: 'not yet proven in your market: no competitor page of this kind had enough linking sites, so each idea is matched to the services on your site' })] : []),
    ...(provenIdeas.length ? [LN.of('Which kind of page earns links here', 'backlink_index', { basis: 'reported', period: 'read monthly, last ' + LN.asOf(s.checked_at),
      sample: LN.sample(sm.asset_pages || 0, 'competitor pages with 3 or more linking sites'), note: 'one crawler\'s index of the web; the idea is what worked for them, never a forecast for you' })] : []),
    ...(wonChecks.length ? [LN.of('Whether the links you won are still on the page', 'web', { basis: 'measured', period: LN.asOf(s.checked_at),
      sample: LN.sample(wonChecks.length, 'linking pages we fetched ourselves this run'), note: 'our own fetch of the linking page, not an index\'s memory of it; a page we could not read counts as neither live nor lost, and a link is called gone only after two readings in a row missed it' })] : []),
    ...(podcasts.length || podcastsOut.length ? [LN.of('Podcast shows that take guests', 'web', { basis: 'measured', period: LN.asOf(s.checked_at),
      sample: LN.sample(sm.podcasts_read || 0, 'shows whose own website we read'), note: 'a free podcast directory, each show\'s own RSS feed and its own website; a show is only pitched when it says it takes guests and has a contact on its own domain' })] : []),
    s.free_only ? LN.unknown('Competitors\' broken backlinks', 'this was a free check: the DataForSEO backlink index was not asked')
      : LN.of('Competitors\' broken backlinks', 'backlink_index', { basis: 'reported', period: 'read monthly, last ' + LN.asOf(s.checked_at), sample: LN.sample(rows.filter(o => o.type === 'broken').length, 'broken links found'), note: 'one crawler\'s index of the web' }),
  ];
  html += LN.block(lineage) + '</div>';
  const subject = '[Link building] ' + s.domain + ' — ' + (r.drafted ? r.drafted + ' pitch(es) ready' : 'weekly opportunities') + (sm.press ? ' · ' + sm.press + ' journalist request(s)' : '');
  const file_name = 'link-building-' + s.domain.replace(/[^a-z0-9]+/gi, '-') + '-' + s.checked_at.slice(0, 10) + '.html';
  return { json: { site_id: s.site_id, domain: s.domain, email: s.email, callback_url: s.callback_url, request_id: s.request_id, checked_at: s.checked_at, free_only: s.free_only, funnel: F.by, funnel_total: F.total, why_nothing, stall, todos, summary: { ...sm, pitch_ready: F.total.pitch_ready, why_nothing, stall_weeks: stall ? stall.weeks : 0, drafted: r.drafted || 0, held: r.held || 0, writer_skipped: r.skipped || 0, writer_error: r.writer_error || '' },
    drafted: drafted.map(o => ({ prospect_domain: o.prospect_domain, type: o.type, target_url: o.target_url })), listings: listings.map(l => ({ listing_id: l.listing_id, name: l.name, status: l.status })), redirects: fixes.map(f => ({ from: f.page_url, to: f.target_url })),
    impact: reads.map(x => ({ ref_domain: x.ref_domain, target_url: x.target_url, weeks: x.weeks, verdict: x.verdict, basis: x.basis || '', base_impressions: x.base_impressions ?? null, impressions: x.impressions ?? null, base_clicks: x.base_clicks ?? null, clicks: x.clicks ?? null, base_position: x.base_position ?? null, position: x.position ?? null, other_changes: x.other_changes ?? 0 })),   // R3-P4 (item 9)
    won_checks: wonChecks.map(w => ({ prospect_domain: w.prospect_domain, type: w.type, url: w.url, state: w.state, why: w.why, rel: w.rel, anchor: w.anchor, checked_at: w.at, won_at: w.won_at })),
    podcasts: podcasts.map(o => ({ prospect_domain: o.prospect_domain, show: o.page_title, page_url: o.page_url, status: o.status })), asset_ideas: ideas,
    page_changes: changeReads.map(x => ({ target_url: x.target_url, change: x.change, t0: x.t0, weeks: x.weeks, effect: x.effect, verdict: x.verdict, verdict_label: CT.label(x.verdict), note: x.note })),
    expert_requests_new: s.expert_new || [], profile_problems: s.profile_problems || [], profile_step: s.profile_step || '',   // R3-P5 (item 7: an alert in the app for each new request; rules: the profile gate)
    change_method: CT.method, lineage, subject, html, file_name, status: 'progress', stage: 'link_builder' },
    binary: { data: { data: b64(wrapDoc(subject, html)), mimeType: 'text/html', fileName: file_name, fileExtension: 'html' } } };
});
