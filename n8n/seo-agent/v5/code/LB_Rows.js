// The checked sequences merged into the outreach rows (LB Draft QA decided: `drafted` when every check passed, `needs_edit` with the reasons
// when one did not — the owner edits it in the app and automatic mode skips it; wait_days in working days: follow-up 1 after 4, follow-up 2
// after 8 more, journalist requests one after 3), prospects the writer turned down marked not a fit (with its reason), and every table's rows
// passed on per site for the save nodes (exact columns there).
// L7 (2026-10-13): where the writer gave a second subject in the other style, the drafts of a batch take the two in turn (A, B, A, B …)
// and the first step keeps both plus its variant letter, so the app can send one and read the reply rate per style. Nothing is sent here.
/*__AB__*/
const sites = $('LB Assemble').all().map(i => i.json).filter(s => !s.skip);
let qas = []; try { qas = $('LB Draft QA').all().map(i => i.json).filter(q => !q.skip); } catch (e) {}
const clean = (t, n) => String(t || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
return sites.map(s => {
  const qa = qas.find(q => q.site_id === s.site_id) || null;
  const rows = s.outreach_rows.map(r => ({ ...r })); let drafted = 0, skipped = 0, held = 0;
  const rowFor = (j) => { let r = rows.find(x => x.prospect_domain === j.prospect_domain && x.type === j.type); if (!r) { const src = s.jobs.find(x => x.prospect_domain === j.prospect_domain && x.type === j.type); if (src) { r = { ...src }; rows.push(r); } } return r; };
  if (qa) {
    let nth = 0;
    for (const v of (qa.verdicts || [])) { const r = rowFor(v); if (!r || !(v.steps || []).length) continue;
      const steps = v.steps.map(x => ({ ...x }));
      if (v.subject_alt && steps[0] && !['press', 'digest'].includes(v.type)) { const variant = AB.variantFor(nth++); const first = steps[0].subject;
        steps[0] = { ...steps[0], subject: variant === 'B' ? v.subject_alt : first, subject_alt: variant === 'B' ? first : v.subject_alt, variant }; }
      r.sequence_json = JSON.stringify(steps); r.drafted_at = s.checked_at;
      { let ck = {}; try { ck = JSON.parse(r.checks_json || '{}') || {}; } catch (e) { ck = {}; } ck.facts_key = qa.facts_key || ''; r.checks_json = JSON.stringify(ck); }   // BL-B (P2-7): the facts this draft was written from, so a later change re-queues it
      if (v.ok) { r.status = 'drafted'; drafted++; }
      else { r.status = 'needs_edit'; r.fit_reason = 'held for your edit: ' + (v.held || []).join('; ').slice(0, 400); held++; } }
    for (const sk of (qa.writer_skip || [])) { const r = rowFor(sk); if (!r || ['drafted', 'needs_edit'].includes(r.status)) continue; r.status = 'not_fit'; r.fit_reason = 'writer: ' + clean(sk.reason, 200); r.reason_code = 'writer_skip'; skipped++; }   // CR17-E: the verdict code
  }
  // BL-B (2026-12-10): no silent stall. Each run that wrote pitches records how many came out approvable (in the site's seo_cache linkbld: row);
  // when three runs in a row wrote pitches and none was approvable, ONE ops alert is recorded (the week the streak reaches three) and the report
  // says so. Production: 12 sequences written in four weeks, 12 held, nobody told.
  const written = qa ? (qa.verdicts || []).length : 0; const regatedOk = (s.regated || []).filter(x => x.ok).length;
  let cv = {}; try { cv = JSON.parse((s.cache_row || {}).value || '{}') || {}; } catch (e) { cv = {}; }
  const weeks = Array.isArray(cv.lb_weeks) ? cv.lb_weeks.slice(-5) : [];
  if (!s.free_only && !s.only) weeks.push({ at: s.checked_at, written, ready: drafted + regatedOk });   // R3-P2: a pitch for one prospect is not a week of the stall streak
  let streak = 0; for (let k = weeks.length - 1; k >= 0 && Number(weeks[k].written) > 0 && Number(weeks[k].ready) === 0; k--) streak++;
  // R3-8 (review of round 3): the month's link assets are started once per site and ISO week, never from a pitch on demand (`only`) or a
  // free-only run; the week is kept in this site's seo_cache linkbld:<site> row (la_week), so a second run in the same week starts nothing
  const isoWeek = (at) => { const t = new Date(at || Date.now()); if (isNaN(t.getTime())) return ''; const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())); const dow = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - dow);
    const y = d.getUTCFullYear(); return y + '-W' + String(Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0'); };
  const week = isoWeek(s.checked_at);
  const la_start = !s.free_only && !s.only && !!week && String(cv.la_week || '') !== week;
  const cache_row = { ...(s.cache_row || {}), value: JSON.stringify({ ...cv, lb_weeks: weeks, ...(la_start ? { la_week: week } : {}) }) };
  const stall = streak >= 3 ? { weeks: streak, since: String(weeks[weeks.length - streak].at || '').slice(0, 10), written: weeks.slice(-streak).reduce((a, w) => a + (Number(w.written) || 0), 0) } : null;
  const alert_rows = stall && streak === 3 ? [{ alert_key: 'link_builder | ' + s.site_id + ' | no pitch ready since ' + stall.since, workflow: 'SEO Agent — Link Builder', node: 'LB Rows',
    message: ('Link Builder for ' + s.domain + ': ' + stall.written + ' pitches written in 3 runs since ' + stall.since + ', none passed the draft check. Held for: ' + [...new Set(rows.filter(o => o.status === 'needs_edit').flatMap(o => String(o.fit_reason || '').replace(/^held for your edit:\s*/i, '').split(/;\s+/)))].slice(0, 5).join('; ')).slice(0, 800),
    execution_id: String($execution.id), execution_url: '', mode: 'link_builder', severity: 'high', first_seen_at: s.checked_at, last_seen_at: s.checked_at, count: 1, channels: 'data_table', delivered: 'pending',
    notes: (s.domain + ': no approvable pitch for 3 runs').slice(0, 500), attempts: 0, last_attempt_at: '', next_attempt_at: s.checked_at, attempt_log: '' }] : [];
  return { json: { site_id: s.site_id, outreach_rows: rows, prospect_rows: s.prospect_rows, listing_rows: s.listing_rows, impact_rows: s.impact_rows, scorecard_rows: s.scorecard_rows || [], cache_rows: [cache_row], la_start, drafted, skipped, held, written, stall, alert_rows, writer_error: qa ? qa.writer_error : '' } };
});
