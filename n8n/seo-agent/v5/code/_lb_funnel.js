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
