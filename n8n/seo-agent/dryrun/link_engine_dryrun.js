// Backlinks upgrade, Phase 5 engine dry run (2026-12-10): the merged link kits applied OFFLINE to read-only production exports.
// Nothing is fetched, sent or written. node link_engine_dryrun.js <exports dir>   (outreach.json, prospects.json, ledger.json, listings.json)
const fs = require('fs'), path = require('path');
const dir = process.argv[2] || '/data'; const code = path.join(__dirname, '..', 'v5', 'code');
const load = (n) => JSON.parse(fs.readFileSync(path.join(dir, n + '.json'), 'utf8'));
const src = ['_link_kit.js', '_competitors.js', '_outreach_kit.js', '_lb_funnel.js'].filter(f => fs.existsSync(path.join(code, f))).map(f => fs.readFileSync(path.join(code, f), 'utf8')).join('\n;\n');
const { LK, OK, LBF } = new Function(src + '\n;return { LK: typeof LK === "object" ? LK : null, OK: typeof OK === "object" ? OK : null, LBF: typeof LBF === "object" ? LBF : null };')();
const outreach = load('outreach'), prospects = load('prospects'), ledger = load('ledger');
const out = {};
for (const domain of ['techand.ai', 'devaicon.com']) {
  const O = outreach.filter(o => o.domain === domain), P = prospects.filter(p => p.domain === domain), L = ledger.filter(l => l.domain === domain);
  // 1. directories / gap lists that the upgraded Link Builder turns into "do it yourself" to-dos instead of "not a fit"
  const todo = [];
  const NO_TODO = new Set(['government', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'client_declined', 'page_gone', 'language', 'accreditation',
    'competitor', 'competitor_list', 'platform', 'your_platform', 'software', 'off_topic']);
  const junk = new Set(L.filter(r => ['spam', 'scraper'].includes(r.link_type)).map(r => LK.regDomain(String(r.ref_domain || '').replace(/^www\./, ''))));
  for (const o of O) {
    if (o.status !== 'not_fit') continue; const why = o.fit_reason || ''; const code = o.reason_code || OK.reasonCode(why);
    // mirrors LB_Assemble 6d after the review fixes (R-3 / R-4): refused codes never become to-dos, nor a site our ledger labels junk
    if (OK.SELLS_WHY_RE.test(why) || NO_TODO.has(code) || NO_TODO.has(OK.reasonCode(why)) || junk.has(LK.regDomain(String(o.prospect_domain || '').replace(/^www\./, '')))) continue;
    if (code === 'listing') todo.push({ prospect: o.prospect_domain, kind: 'listing_todo', dir: OK.isDirectorySite(o.prospect_domain, o.page_title, o.page_url) || 'directory' });
    else if (o.type === 'gap') { const pr = P.find(p => p.prospect_domain === o.prospect_domain) || {}; const linked = OK.gapCompetitors(pr.detail || o.page_title || o.evidence);
      const d = OK.isDirectorySite(o.prospect_domain, /^Links to /i.test(o.page_title || '') ? '' : o.page_title, o.page_url); if (linked.length >= 2 && d) todo.push({ prospect: o.prospect_domain, kind: 'gap_listing', dir: d, competitors: linked }); }
  }
  // 2. ledger truth: rows with no source page are "unverified", never live; real linking sites by the kit's own labels
  const live = L.filter(r => r.status !== 'lost');
  const unverified = live.filter(r => !String(r.from_url || '').trim()).length;
  const real = live.filter(r => (r.kind || 'web') === 'web' && !['spam', 'scraper'].includes(r.link_type) && !LK.isAutoReport(r.ref_domain, r));
  // 3. funnel before (stored rows) and after (to-dos routed; the drafts held only for the sender become approvable)
  const before = LBF.count(O, P, [], L);
  const todoKeys = new Set(todo.map(t => t.prospect));
  const O2 = O.map(o => todoKeys.has(o.prospect_domain) && o.status === 'not_fit' ? { ...o, status: 'todo' } : o);
  const after = LBF.count(O2, P, [], L);
  out[domain] = { outreach_rows: O.length, todo_added: todo.length, todo, ledger_rows_not_lost: live.length, unverified_no_source_page: unverified,
    real_linking_sites: real.length, real_sample: real.slice(0, 12).map(r => r.ref_domain), funnel_before: before.total, funnel_after: after.total, why_nothing_after: LBF.whyNothing(after, {}) };
}
console.log(JSON.stringify(out, null, 1));
