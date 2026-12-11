// R3FE-1..R3FE-8 (backlinks upgrade round 3, independent review of 2026-12-12, engine fixes; BACKLINK_AUDIT/parts/9_review_round3.md).
//   R3FE-1  R3-4 + R3-18: a listing's profile address is refused before any request when it is not a public web address (IP literal v4 / v6 /
//           decimal / hex, localhost, private / .internal / .local / single-label host, credentials, a port other than 80 / 443), with a plain
//           why on the listing; a profile is read once a month (never read, newly marked after our last reading, or 30+ days since it)
//   R3FE-2  R3-6: a pitch for a published data report keeps the person's target address when it is this site's seo_data_reports
//           published_url (host-agnostic www), or answered 200 in this run; an address on another host or unknown falls back
//   R3FE-3  R3-7: the data report gate checks every shipped text (title, page, press, pitch lines, figure wording, dataset titles and theme
//           labels) against declared + Competitors page + AI-named rivals, by registrable domain label and brand name, as whole words
//   R3FE-4  R3-14 / R3-15 / R3-17: tool linkers and report pitch prospects compare by registrable domain; LK.footprints takes farms out of
//           the tool linkers; a site read off topic (fit under 25%) is not pitched the report, and LB Assemble holds a data_report / tool
//           pitch under the 25% floor
//   R3FE-5  R3-8: Link Assets is started once per site and ISO week (seo_cache linkbld: la_week), never from a pitch on demand or free run
//   R3FE-6  R3-9: every source page we read skips the pages that sell its main content already links to; a page asked for and not read
//           suggests nothing; under 3 links the page says why; Home Requests (BL) reads the top ranked pages too
//   R3FE-7  R3-10: the gap page lookup's filter covers the www. form and the linking host the gap read reported (blog.example.com)
//   R3FE-8  R3-12 / R3-16: target_gone links are counted clean only when no farm; the outreach prompt has no em dash / ellipsis
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, store, guard, reset, begin } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const pj = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  const CODE = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const ROOT = path.join(__dirname, '..');
  const src = (f) => { try { return fs.readFileSync(path.join(CODE, f), 'utf8'); } catch (e) { return ''; } };
  const NOW = new Date(); const daysAgo = (n) => new Date(NOW.getTime() - n * 864e5).toISOString();
  // LBB as the build inlines it into LB Assemble; LA (+ LK + CL) as the build inlines them into Assets Rows
  const LBBkit = () => { const s = src('LB_Assemble.js'); const cut = s.indexOf('const plans = $(');
    try { return new Function(s.slice(0, cut) + '; return typeof LBB === "undefined" ? null : LBB;')(); } catch (e) { return null; } };
  const LAkit = () => { const s = src('Assets_Rows.js'); const b = s.indexOf('// R3-P6 (items 6 and 8): the month');
    try { return new Function(s.slice(0, b) + '; return { LA, LK: typeof LK === "undefined" ? null : LK };')(); } catch (e) { return { LA: null, LK: null, err: String(e) }; } };

  // ================= R3FE-1 =================
  await guard('R3FE-1 profile address safety + monthly recheck', async () => {
    reset(); const SN = 'R3FE-1 (R3-4, R3-18) a listing\'s profile address: refused before any request unless public; read once a month'; begin(SN); const check = mkCheck(SN);
    const LBB = LBBkit(); check('LBB carries profileUrlProblem and recheckDue', !!LBB && typeof LBB.profileUrlProblem === 'function' && typeof LBB.recheckDue === 'function', 'no LBB helpers'); if (!LBB || !LBB.profileUrlProblem) return;
    const bad = ['http://10.128.0.2:5678/healthz', 'http://169.254.169.254/latest/meta-data/', 'https://127.0.0.1/', 'http://2130706433/', 'http://0x7f.0x0.0x0.0x1/', 'http://[::1]/', 'https://[fd00::1]:443/x',
      'http://localhost/', 'http://n8n:5678/', 'http://app/x', 'http://metadata.google.internal/computeMetadata/v1/', 'https://printer.local/', 'https://user:pw@github.com/x', 'https://github.com:8443/x', 'ftp://github.com/x', 'https://exa mple.com/'];
    const good = ['https://github.com/devaicon/open-edx-tools', 'https://www.crunchbase.com/organization/devaicon', 'http://medium.com:80/@devaicon', 'https://github.com:443/devaicon', 'https://xn--bcher-kva.example/'];
    const badOut = bad.map(u => [u, LBB.profileUrlProblem(u)]);
    check('every private / numeric / local / credentialed / odd-port address is refused with a plain why', badOut.every(([, w]) => /^we do not open this profile address: /.test(w) && /Enter the public address/.test(w)), J(badOut.filter(([, w]) => !w)));
    check('public profile addresses (ports 80 / 443 allowed) are fine', good.every(u => LBB.profileUrlProblem(u) === ''), J(good.map(u => [u, LBB.profileUrlProblem(u)])));
    check('the why says which: IP address, private or local, port, user name or password', /numeric \(IP\)/.test(LBB.profileUrlProblem('http://10.0.0.1/')) && /private or local/.test(LBB.profileUrlProblem('http://n8n/')) && /port 8443/.test(LBB.profileUrlProblem('https://github.com:8443/x'))
      && /user name or password/.test(LBB.profileUrlProblem('https://a:b@github.com/')) && !/[—“”]|\.\.\./.test(LBB.profileUrlProblem('http://10.0.0.1/')), '');
    // recheckDue
    check('recheckDue: never read, newly marked after our reading, 30+ days since it = due; read 3 days ago and marked before = not due',
      LBB.recheckDue({ checked_at: '' }, NOW) && LBB.recheckDue({ checked_at: daysAgo(3), listed_at: daysAgo(1) }, NOW) && LBB.recheckDue({ checked_at: daysAgo(3), submitted_at: daysAgo(1) }, NOW)
      && LBB.recheckDue({ checked_at: daysAgo(31), listed_at: daysAgo(40) }, NOW) && !LBB.recheckDue({ checked_at: daysAgo(3), listed_at: daysAgo(36) }, NOW), '');
    // LB Page Requests
    const SID = 'site_devaicon-com', DOM = 'devaicon.com', D = 'https://devaicon.com';
    const plan = (o = {}) => ({ site_id: SID, domain: DOM, competitors: [], serp_rivals: [], ai_rivals: [], topics: ['ai'], services: [], pages: [{ url: D + '/', title: 'Devaicon', kind: 'home' }], home: D + '/', profile: { business_type: 'software' },
      brand: 'Devaicon', brand_names: ['Devaicon'], country_iso: 'AE', qualify_max: 10, due: { listings: false }, state: {}, ...o });
    const L = (id, o) => ({ site_id: SID, domain: DOM, listing_id: id, name: id, category: 'brand', status: 'listed', rel: 'nofollow', why: 'x', checked_at: daysAgo(3), ...o });
    const rowsL = [L('github', { profile_url: 'https://github.com/devaicon/tools', listed_at: daysAgo(36) }),            // read 3 days ago: not due
      L('medium', { profile_url: 'https://medium.com/@devaicon', listed_at: daysAgo(1) }),                               // newly marked: due
      L('substack', { profile_url: 'https://devaicon.substack.com/', checked_at: daysAgo(33), listed_at: daysAgo(60) }), // a month old: due
      L('linktree', { profile_url: '', checked_at: '' }),                                                                 // no address: nothing
      L('crunchbase', { profile_url: 'http://169.254.169.254/latest/meta-data/', checked_at: '', listed_at: daysAgo(1) }), // metadata service: never requested
      L('g2', { status: 'submitted', profile_url: 'http://10.128.0.2:5678/healthz', submitted_at: daysAgo(1), checked_at: daysAgo(5) })];
    const pageReqs = async (p) => { reset(); mock('LB Plan', [{ json: p }]); mock('Load Listings', items(rowsL));
      for (const n of ['Load Link Prospects', 'Load Link Outreach', 'Load Backlinks', 'LB Source Requests', 'Fetch LB Sources', 'LB DFS Requests', 'Run LB DFS']) mock(n, items([]));
      return (await run('LB Page Requests', [{ json: {} }])).map(i => i.json).filter(r => r.kind === 'listing_recheck'); };
    const R = await pageReqs(plan());
    const ids = R.map(r => r.listing_id);
    console.log('   R3FE-1 weekly rechecks ->', J(R.map(r => [r.listing_id, r.url])));
    check('a weekly run reads the newly marked profile first, then the month-old one; not the one read 3 days ago', J(ids) === J(['medium', 'substack']), J(ids));
    check('no request ever goes to a private, numeric or odd-port address', !R.some(r => /169\.254|10\.128|:5678/.test(r.url)), J(R));
    const M = await pageReqs(plan({ due: { listings: true } }));
    check('the monthly checklist run reads every marked profile with a public address (still none of the unsafe ones)', J(M.map(r => r.listing_id).sort()) === J(['github', 'medium', 'substack']), J(M.map(r => r.listing_id)));
    // LB Assemble: the unsafe rows get the plain why, status kept; written once
    reset(); mock('LB Plan', [{ json: plan() }]); mock('Load Listings', items(rowsL)); mock('Load Monitors', items([{ site_id: SID, domain: DOM }]));
    for (const n of ['Load Link Prospects', 'Load Link Outreach', 'Load AIR Kill (LB)', 'Load AI Visibility (LB)', 'Load Backlinks', 'Load Link Impact', 'Load Query History', 'Load Content Log', 'LB Second Requests', 'Fetch LB Second', 'LB DFS Requests', 'LB Source Requests', 'Load Data Reports (LB)']) mock(n, items([]));
    mock('Run LB DFS', [{}]); mock('Fetch LB Sources', [{}]); mock('LB Page Requests', items([])); mock('Fetch LB Pages', [{}]);
    const A = (await run('LB Assemble', [{ json: {} }]))[0].json;
    const lr = (id) => (A.listing_rows || []).find(r => r.listing_id === id) || null;
    console.log('   R3FE-1 assemble ->', J((A.listing_rows || []).map(r => [r.listing_id, r.status, String(r.why).slice(0, 80)])));
    check('the unsafe listed / submitted rows say why in plain words; status and our last reading kept', lr('crunchbase') && lr('crunchbase').status === 'listed' && /^we do not open this profile address: it is a numeric \(IP\) address/.test(lr('crunchbase').why) && lr('crunchbase').checked_at === ''
      && lr('g2') && lr('g2').status === 'submitted' && /^we do not open this profile address/.test(lr('g2').why) && lr('g2').checked_at === daysAgo(5), J([lr('crunchbase'), lr('g2')]));
    check('a row not due this run is not touched (no reading, no rewrite)', !lr('github') && !lr('medium'), J((A.listing_rows || []).map(r => r.listing_id)));
    reset(); mock('LB Plan', [{ json: plan() }]); mock('Load Listings', items(rowsL.map(r => r.listing_id === 'crunchbase' ? { ...r, why: lr('crunchbase').why } : r))); mock('Load Monitors', items([{ site_id: SID, domain: DOM }]));
    for (const n of ['Load Link Prospects', 'Load Link Outreach', 'Load AIR Kill (LB)', 'Load AI Visibility (LB)', 'Load Backlinks', 'Load Link Impact', 'Load Query History', 'Load Content Log', 'LB Second Requests', 'Fetch LB Second', 'LB DFS Requests', 'LB Source Requests', 'Load Data Reports (LB)']) mock(n, items([]));
    mock('Run LB DFS', [{}]); mock('Fetch LB Sources', [{}]); mock('LB Page Requests', items([])); mock('Fetch LB Pages', [{}]);
    const A2 = (await run('LB Assemble', [{ json: {} }]))[0].json;
    check('the why is written once (a row that already says it is not rewritten every run)', !(A2.listing_rows || []).some(r => r.listing_id === 'crunchbase'), J((A2.listing_rows || []).map(r => r.listing_id)));
  });

  // ================= R3FE-2 =================
  await guard('R3FE-2 published asset target', async () => {
    reset(); const SN = 'R3FE-2 (R3-6) a pitch for a published data report keeps its address before the sitemap read; other addresses fall back'; begin(SN); const check = mkCheck(SN);
    const F = require('./fixtures_lb413');
    const MENTION = 'https://erpdaily.ae/2026/09/uae-e-invoicing-partners';
    const REPORT = 'https://www.techand.ai/reports/ai-answers-2026-11';
    const loadLB = () => { mock('Load Sites', F.sites()); mock('Load Ladders', F.ladders()); mock('Load Monitors', F.monitors()); mock('Load Profiles', F.profiles());
      mock('Load Link Prospects', F.prospects().map(j => ({ json: j }))); mock('Load Link Outreach', F.outreachPrev().map(j => ({ json: j }))); mock('Load Listings', F.listingsPrev().map(j => ({ json: j }))); mock('Load Link Impact', [{ json: {} }]);
      mock('Load Backlinks', F.ledger().map(j => ({ json: j }))); mock('Load Backlink Snapshots', F.snaps().map(j => ({ json: j }))); mock('Load Content Log', [{ json: {} }]); mock('Load AI Targets', F.targets().map(j => ({ json: j })));
      mock('Load Query History', F.queries().map(j => ({ json: j }))); mock('Load Rank History', F.ranks().map(j => ({ json: j }))); mock('Load Cache (Links)', F.cache().map(j => ({ json: j })));
      mock('Load Data Reports (LB)', [{ json: { key: F.SITE + ':data_report:2026-11', site_id: F.SITE, kind: 'data_report', month: '2026-11', status: 'published', title: 'How AI assistants answer e-invoicing questions', published_url: REPORT } }]); };
    const pitch = async (target, read200) => { reset(); loadLB(); mock('Manual Run', { body: { domain: 'techand.ai', only: { prospect_domain: 'erpdaily.ae', type: 'data_report', page_url: MENTION, target_url: target } } });
      const P = (await run('LB Plan', store['Load Cache (Links)']))[0].json;
      const SR = (await run('LB Source Requests', [{ json: P }])).map(r => r.json); mock('Fetch LB Sources', SR.map(() => ({ statusCode: 200, data: '{"results":[]}' })));
      const DR = (await run('LB DFS Requests', [{ json: P }])).map(r => r.json); mock('Run LB DFS', DR.map(() => F.dfsBroken()));
      const PR = (await run('LB Page Requests', [{ json: {} }])).map(r => r.json);
      const reqs = read200 ? [...PR, { site_id: F.SITE, kind: 'self', url: target }] : PR;
      mock('LB Page Requests', reqs.map(j => ({ json: j }))); mock('Fetch LB Pages', reqs.map(r => r.kind === 'self' ? { statusCode: 200, headers: { 'content-type': 'text/html' }, data: '<html><body>report</body></html>' } : F.fetchPage(r.url)));
      const S2 = (await run('LB Second Requests', [{ json: {} }])).map(r => r.json); mock('Fetch LB Second', S2.map(r => F.fetchPage(r.url)));
      const AS = (await run('LB Assemble', [{ json: {} }]))[0].json; return (AS.outreach_rows || []).find(o => o.prospect_domain === 'erpdaily.ae' && o.type === 'data_report') || {}; };
    const a = await pitch('https://techand.ai/reports/ai-answers-2026-11/');   // the bare host and a trailing slash: the same published address
    console.log('   R3FE-2 report ->', J([a.status, a.target_url, a.target_reason, a.fit_reason]));
    check('the published report (its seo_data_reports published_url, host-agnostic) is the page asked for, before any sitemap read', a.target_url === REPORT && a.target_reason === 'the page you chose', J([a.target_url, a.target_reason]));
    const b = await pitch('https://www.techand.ai/tools/cost-estimator', true);
    check('an own address that answered 200 in this run is kept too', b.target_url === 'https://www.techand.ai/tools/cost-estimator' && b.target_reason === 'the page you chose', J([b.target_url, b.target_reason]));
    const c = await pitch('https://www.techand.ai/never-heard-of');
    check('an own address that is no published asset and was not read falls back to the page picked for them', c.target_url && c.target_url !== 'https://www.techand.ai/never-heard-of' && c.target_reason !== 'the page you chose', J([c.target_url, c.target_reason]));
    const d = await pitch('https://evil.example/reports/ai-answers-2026-11');
    check('an address on another host is never kept', d.target_url !== 'https://evil.example/reports/ai-answers-2026-11', J([d.target_url, d.target_reason]));
  });

  // ================= R3FE-3 =================
  await guard('R3FE-3 data report names no rival', async () => {
    reset(); const SN = 'R3FE-3 (R3-7) the data report gate checks every shipped text against every rival (declared, Competitors page, AI-named)'; begin(SN); const check = mkCheck(SN);
    const { LA } = LAkit(); check('LA kit with rivalTerms', !!LA && typeof LA.rivalTerms === 'function', 'no LA.rivalTerms'); if (!LA || !LA.rivalTerms) return;
    const F = [{ id: 'F1', value: '23%', says: 'share of all 60 answers that named you', n: 60, dataset: 'named_by_engine' }, { id: 'F2', value: '60', says: 'answers to buyer questions read', n: 60, dataset: 'named_by_engine' },
      { id: 'F3', value: '40%', says: 'share of answers about "erp migration" that named a provider (10 answers)', n: 10, dataset: 'themes' }];
    const PAGE = '## What buyers hear\n\nWe read [[F2]] answers to buyer questions about business software in the region, and [[F1]] of them named our business. ' + 'The other assistants named us less often. '.repeat(10) + '\n\n## What this means\n\nBuyers get a short list.\n';
    const W = (o = {}) => ({ title: 'How AI assistants answer business software questions', page_markdown: PAGE, press_summary: 'A new reading of AI answers found that [[F1]] of answers named the business.', pitch_angles: [{ figure: 'F1', hook: 'Only [[F1]] of AI answers named a local partner.' }], ...o });
    const ctx = { brand: 'Tech&', own_domain: 'techand.ai', competitors: ['rival-one.ae', 'clear.ae'], rivals: [{ domain: 'cleartax.in', names: ['ClearTax'] }, { domain: 'app.zohobooks.com', names: ['Zoho Books'] }, { domain: '', names: ['Techand'] }, { domain: 'odoo.com', names: ['Odoo'] }],
      datasets: [{ id: 'themes', title: 'Which buyer questions get a named provider', rows: [{ label: 'erp migration' }, { label: 'e invoicing' }] }] };
    const ok = LA.reportGate(W(), F, ctx);
    check('a clean draft passes with every rival list given (own brand "Techand" never counts; "clear" in "clearly" is no rival)', ok.status === 'draft', J(ok.reasons));
    const ok2 = LA.reportGate(W({ press_summary: 'A new reading found clearly that [[F1]] of answers named the business.' }), F, ctx);
    check('a whole-word match only: "clearly" does not name clear.ae', ok2.status === 'draft', J(ok2.reasons));
    const t = LA.reportGate(W({ title: 'Why ClearTax leads AI answers' }), F, ctx);
    check('an AI-named rival in the title holds it, the field named', t.status === 'needs_edit' && t.reasons.some(r => r.code === 'competitor_named' && /cleartax\.in/.test(r.text) && /title/.test(r.text)), J(t.reasons));
    const h = LA.reportGate(W({ pitch_angles: [{ figure: 'F1', hook: 'Only [[F1]] named a partner, Zoho Books aside.' }] }), F, ctx);
    check('a rival in a pitch line holds it', h.status === 'needs_edit' && h.reasons.some(r => /zohobooks\.com/.test(r.text) && /pitch line 1/.test(r.text)), J(h.reasons));
    const th = LA.reportGate(W(), F, { ...ctx, datasets: [{ id: 'themes', title: 'Which buyer questions get a named provider', rows: [{ label: 'odoo vs others' }] }] });
    check('a theme label carrying a rival brand (from the question panel) holds it', th.status === 'needs_edit' && th.reasons.some(r => /odoo\.com/.test(r.text) && /dataset/.test(r.text)), J(th.reasons));
    const fs2 = LA.reportGate(W(), [...F, { id: 'F4', value: '12%', says: 'share of answers about "rival one pricing" that named a provider', n: 9, dataset: 'themes' }], ctx);
    check('a figure wording that names a declared competitor by its domain label ("rival one") holds it', fs2.status === 'needs_edit' && fs2.reasons.some(r => /rival-one\.ae/.test(r.text) && /figure F4/.test(r.text)), J(fs2.reasons));
    const sub = LA.reportGate(W({ press_summary: 'Rivalone was named most. [[F1]] named us.' }), F, ctx);
    check('a domain label written as one word ("Rivalone") is caught too', sub.status === 'needs_edit', J(sub.reasons));
    // Assets Plan: the rivals list comes from the KI competitor rows and the AI answers' named competitors (no paid call)
    const SID = 'site_techand-ai', DOM = 'techand.ai'; const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
    const prompts = ['dynamics 365 crm', 'erp migration', 'e invoicing', 'managed support'].flatMap((th2, i) => [0, 1].map(k => ({ site_id: SID, domain: DOM, prompt_id: 'pq_' + i + '_' + k, cluster: th2, kind: 'buyer', status: 'active' })));
    const answers = Array.from({ length: 60 }, (_, i) => ({ site_id: SID, domain: DOM, engine: ['chatgpt', 'perplexity', 'gemini'][i % 3], prompt_id: prompts[i % prompts.length].prompt_id, kind: 'buyer', checked_at: ago(2 + (i % 20)), named: i % 4 === 0, answered: true, error: '',
      entities_json: J([{ id: 'rival-one.ae', name: 'Rival One', role: 'competitor', named: true }, { id: 'name:acme erp', name: 'Acme ERP', role: 'competitor', named: true }, { id: DOM, name: 'Tech&', role: 'self', named: i % 4 === 0 }]) }));
    const queries = []; for (let w = 0; w < 6; w++) { const pe = ago(7 * (5 - w)).slice(0, 10); ['dynamics 365 cost uae', 'how to migrate nav', 'best dynamics partner dubai', 'crm uae', 'erp uae', 'e invoicing uae', 'what is business central', 'dynamics 365 pricing', 'top erp vendors', 'tech and', 'peppol uae', 'erp cost'].forEach((q, k) => queries.push({ site_id: SID, domain: DOM, query: q, period_end: pe, impressions: 20 + k * 3 + w * 4, clicks: k % 3 })); }
    reset();
    mock('Manual Run', [{ json: { domain: DOM } }]); mock('Load Sites', [{ json: { site_id: SID, domain: DOM, country: 'United Arab Emirates', status: 'active', business_name: 'Tech&' } }]); mock('Load Ladders', items([]));
    mock('Load Monitors', [{ json: { site_id: SID, domain: DOM, ki_mode: 'on', competitors: ['rival-two.com'], link_builder: true } }]); mock('Load Profiles', [{ json: { site_id: SID, domain: DOM, business_name: 'Tech&' } }]);
    mock('Load KI Competitors (Mon)', items([{ site_id: SID, domain: DOM, comp_domain: 'kichosen.ae', status: 'chosen', status_by: 'user', class: 'direct' }, { site_id: SID, domain: DOM, comp_domain: 'kidirect.com', status: '', class: 'adjacent' },
      { site_id: SID, domain: DOM, comp_domain: 'gulfnews.com', status: '', class: 'media' }, { site_id: SID, domain: DOM, comp_domain: 'kigone.ae', status: 'dismissed', status_by: 'user', class: 'direct' }]));
    mock('Load KI Kill (LA)', items([])); mock('Load AI Answers (LA)', items(answers)); mock('Load AI Prompts (LA)', items(prompts)); mock('Load Query History (LA)', items(queries)); mock('Load KI Keywords (LA)', items([]));
    mock('Load Link Outreach (LA)', items([])); mock('Load Link Prospects (LA)', items([])); mock('Load Data Reports', items([]));
    const P = (await run('Assets Plan', [{ json: {} }]))[0].json; const rv = ((P.report || {}).rivals || []);
    const doms = rv.map(r => r.domain); const names = rv.flatMap(r => r.names);
    console.log('   R3FE-3 rivals ->', J(rv));
    check('Assets Plan: the rivals are the Competitors page\'s (chosen, direct / adjacent) and the AI-named competitors with their names; never a media row or a dismissed one',
      doms.includes('kichosen.ae') && doms.includes('kidirect.com') && doms.includes('rival-one.ae') && names.includes('Rival One') && names.includes('Acme ERP') && !doms.includes('gulfnews.com') && !doms.includes('kigone.ae'), J(rv));
    // Assets Rows: an AI-named rival (not declared anywhere) in the page holds the draft
    mock('Report Writer Input', [{ json: { site_id: SID } }]); mock('Tool Writer Input', [{ json: { skip: true } }]); mock('Tool Link Requests', [{ json: { skip: true } }]); mock('Run Tool Links DFS Answers', [{ json: {} }]);
    mock('Assets Plan', [{ json: { ...P, tool: null } }]);
    mock('Data Report Writer', [{ json: { output: J(W({ page_markdown: PAGE + '\nAcme ERP was named in most answers.\n' })) } }]);
    const AR = (await run('Assets Rows', [{ json: {} }]))[0].json; const rep = (AR.report_rows || []).find(r => r.kind === 'data_report') || {};
    check('Assets Rows: the page naming an AI-named rival ("Acme ERP") is held for a person (competitor_named)', rep.status === 'needs_edit' && /Acme ERP/.test(rep.reason_text), J([rep.status, rep.reason_text]));
  });

  // ================= R3FE-4 =================
  await guard('R3FE-4 registrable domains, footprints, topic floor', async () => {
    reset(); const SN = 'R3FE-4 (R3-14, R3-15, R3-17) competitors by registrable domain, LK.footprints in the tool linkers, the 25% floor for report pitches'; begin(SN); const check = mkCheck(SN);
    const { LA, LK } = LAkit(); check('LA kit and LK inlined into Assets Rows', !!LA && !!LK, 'kit missing'); if (!LA) return;
    const site = { domain: 'techand.ai', competitors: ['rival.com'] };
    const outreach = [{ prospect_domain: 'www.rival.com', type: 'resource', status: 'ready', score: 99, fit: 0.9 }, { prospect_domain: 'blog.rival.com', type: 'press', status: 'ready', score: 98, fit: 0.9 },
      { prospect_domain: 'blog.techand.ai', type: 'resource', status: 'ready', score: 97, fit: 0.9 }, { prospect_domain: 'offtopic.com', type: 'resource', status: 'ready', score: 90, fit: 0.1 },
      { prospect_domain: 'ontopic.com', type: 'resource', status: 'ready', score: 80, fit: 0.5 }, { prospect_domain: 'www.ontopic.com', type: 'press', status: 'ready', score: 79, fit: 0.5 }];
    const prospects = [{ prospect_domain: 'newsite.ae', type: 'mention', status: 'new', score: 50 }];
    const pd = LA.pitchProspects(outreach, prospects, site).map(x => x.domain);
    check('report pitch prospects: a rival\'s www. and subdomain and our own subdomain out, an off-topic site (fit 10%) out, one row per registrable domain, an unread prospect kept', J(pd) === J(['ontopic.com', 'newsite.ae']), J(pd));
    const dfs = (its) => ({ tasks: [{ status_code: 20000, result: [{ items: its }] }] });
    const it = (d, u, o = {}) => ({ domain_from: d, url_from: u, page_from_title: 'Useful page', domain_from_rank: 300, backlink_spam_score: 0, anchor: 'useful tool', ...o });
    const answers = [{ page: 'https://a.example/calc', ans: dfs([it('app.rival.com', 'https://app.rival.com/tools'), it('blog.techand.ai', 'https://blog.techand.ai/x'), it('smeadvisor.ae', 'https://smeadvisor.ae/tools', { domain_from_rank: 400 }),
      it('farm-a.xyz', 'https://farm-a.xyz/seo-links/page-1.html'), it('farm-b.top', 'https://farm-b.top/seo-links/page-1.html'), it('farm-c.icu', 'https://farm-c.icu/seo-links/page-1.html'), it('www.smeadvisor.ae', 'https://www.smeadvisor.ae/tools2')])}];
    const ld = LA.toolLinkers(answers, [{ prospect_domain: 'www.rival.com', type: 'resource', status: 'ready' }, { prospect_domain: 'guide.ae', type: 'resource', status: 'ready', score: 10 }], site, () => false).map(l => l.domain);
    console.log('   R3FE-4 linkers ->', J(ld));
    check('tool linkers: a rival\'s subdomain and our own subdomain out, the same page path on 3 sites (LK.footprints) out, one row per registrable domain, a known resource page kept', J(ld) === J(['smeadvisor.ae', 'guide.ae']), J(ld));
    const tp = LA.toolPages({ top10: [{ url: 'https://blog.techand.ai/calculator', pos: 1 }, { url: 'https://other.example/cost-calculator', pos: 2 }] }, site).map(x => x.url);
    check('tool pages: our own subdomain is never read', J(tp) === J(['https://other.example/cost-calculator']), J(tp));
    // LB Assemble: a data_report pitch on an off-topic page is refused (25% floor); the same page is fine for a mention (no floor)
    const A = fs.readFileSync(path.join(CODE, 'LB_Assemble.js'), 'utf8');
    check('LB Assemble: data_report and tool pitches carry the off-topic floor (OK.OFF_TOPIC, 25%)', /\['data_report', 'tool'\]\.includes\(r\.type\) \? OK\.OFF_TOPIC/.test(A), 'floor missing');
  });

  // ================= R3FE-5 =================
  await guard('R3FE-5 link assets once a week', async () => {
    reset(); const SN = 'R3FE-5 (R3-8) Link Assets starts once per site and ISO week, never from a pitch on demand or a free-only run'; begin(SN); const check = mkCheck(SN);
    const at = '2026-12-10T11:00:00.000Z';   // ISO week 2026-W50
    const S = (sid, o = {}) => ({ site_id: sid, domain: sid.replace('site_', '') + '.com', outreach_rows: [], jobs: [], prospect_rows: [], listing_rows: [], impact_rows: [], scorecard_rows: [], regated: [], checked_at: at, free_only: false, only: null,
      cache_row: { key: 'linkbld:' + sid, kind: 'linkbld', site_id: sid, value: J(o.cv || {}), updated_at: at }, ...o.s });
    mock('LB Assemble', [S('site_a'), S('site_b', { cv: { la_week: '2026-W50' } }), S('site_c', { s: { only: { prospect_domain: 'x.com', type: 'resource' } } }), S('site_d', { s: { free_only: true } }), S('site_e', { cv: { la_week: '2026-W49', lb_weeks: [{ at: '2026-12-03', written: 1, ready: 1 }] } })]);
    mock('LB Draft QA', [{ json: { skip: true } }]);
    const RW = (await run('LB Rows', [{ json: {} }])).map(i => i.json); const r = (sid) => RW.find(x => x.site_id === sid) || {};
    const cvOf = (sid) => pj(((r(sid).cache_rows || [])[0] || {}).value, {});
    console.log('   R3FE-5 ->', J(RW.map(x => [x.site_id, x.la_start, cvOf(x.site_id).la_week])));
    check('first run of the week: start, and the week is kept in the site\'s seo_cache linkbld row', r('site_a').la_start === true && cvOf('site_a').la_week === '2026-W50', J(r('site_a')));
    check('a second run in the same week: no start (the stored week holds)', r('site_b').la_start === false && cvOf('site_b').la_week === '2026-W50', J(cvOf('site_b')));
    check('a pitch on demand and a free-only run never start it and never move the week', r('site_c').la_start === false && !cvOf('site_c').la_week && r('site_d').la_start === false && !cvOf('site_d').la_week, J([cvOf('site_c'), cvOf('site_d')]));
    check('last week\'s mark: a new week starts again, the rest of the cache value kept', r('site_e').la_start === true && cvOf('site_e').la_week === '2026-W50' && (cvOf('site_e').lb_weeks || []).length >= 1, J(cvOf('site_e')));
    mock('LB Plan', ['site_a', 'site_b', 'site_c', 'site_d', 'site_e'].map(sid => ({ json: { site_id: sid, domain: sid + '.com', ...(sid === 'site_c' ? { only: { prospect_domain: 'x.com', type: 'resource' } } : {}), ...(sid === 'site_d' ? { free_only: true } : {}) } })));
    const ST = (await run('Link Assets Starts', [{ json: {} }])).map(i => i.json);
    check('Link Assets Starts: exactly the sites LB Rows marked to start (a, e)', J(ST.map(s => s.site_id)) === J(['site_a', 'site_e']) && ST.every(s => s.trigger === 'link_builder'), J(ST));
  });

  // ================= R3FE-6 =================
  await guard('R3FE-6 every source page skips its own links', async () => {
    reset(); const SN = 'R3FE-6 (R3-9) every source page read skips the pages that sell its main content already links to; fewer than 3 says why'; begin(SN); const check = mkCheck(SN);
    const DOM = 'linkdemo-fe.com', W = 'https://' + DOM, SID = 'site_linkdemo-fe-com'; const FRESH = new Date(Date.now() - 864e5).toISOString();
    const P = (p, title) => ({ site_id: SID, url: W + p, title, h1: '', source: 'sitemap', http_status: 200, status_at: FRESH });
    const INV = [P('/', 'Linkdemo'), P('/blog/chatbot-cost', 'How much does a chatbot cost | Linkdemo'), P('/blog/ai-guide', 'AI guide for managers'), P('/services/chatbot-development', 'Chatbot Development'), P('/services/ai-development', 'AI Development Services'),
      P('/services/ai-app-development', 'AI App Development'), P('/services/machine-learning', 'Machine Learning Consulting'), P('/pricing', 'Pricing'), P('/contact-us', 'Contact us')];
    const LAND = [{ to_url: W + '/blog/chatbot-cost', ref_domain: 'a.example', rel: 'follow' }, { to_url: W + '/blog/chatbot-cost', ref_domain: 'b.example', rel: 'follow' }, { to_url: W + '/blog/chatbot-cost', ref_domain: 'c.example', rel: 'follow' },
      { to_url: W + '/blog/ai-guide', ref_domain: 'd.example', rel: 'follow' }];
    const PB = { site_id: SID, domain: DOM, canonical_host: DOM, business_name: 'Linkdemo', label: 'linkdemo', brand_names: ['Linkdemo'], checked_at: '2026-12-11T06:00:00.000Z', assets: [], landing: LAND };
    const body = (links) => '<!doctype html><html><head><title>t</title></head><body><header><nav class="main-menu"><a href="/services/chatbot-development">Chatbots</a><a href="/services/ai-development">AI</a></nav></header><main><article><h1>Chatbot cost</h1><p>'
      + Array.from({ length: 60 }, () => 'A chatbot costs what its scope costs.').join(' ') + '</p><p>' + links.map(p => '<a href="' + p + '">x</a>').join(' ') + '</p></article></main><footer><a href="/pricing">Pricing</a></footer></body></html>';
    // Home Requests (BL): the top ranked pages are read too (no real link to the home page here: no home request)
    reset(); mock('Parse Backlinks', [{ json: PB }]); mock('Load Pages (BL)', INV.map(json => ({ json })));
    const HR = (await run('Home Requests (BL)', [{ json: {} }])).map(i => i.json);
    check('Home Requests (BL): the backlinked inner pages are read, each with its path; no home request when no real link lands on it', HR.length === 2 && HR[0].path === '/blog/chatbot-cost' && HR[0].url === W + '/blog/chatbot-cost' && HR.every(r => r.path !== '/'), J(HR));
    const runBI = async (resp) => { reset(); mock('Parse Backlinks', [{ json: PB }]); mock('Load Pages (BL)', INV.map(json => ({ json })));
      mock('Home Requests (BL)', HR.map(json => ({ json }))); mock('Fetch Home (BL)', HR.map(r => resp[r.path] || { statusCode: 503, body: 'down' }));
      const rows = (await run('BL Internal Links', [{ json: {} }])).map(x => x.json); return pj((rows[0] || {}).value, {}); };
    const v = await runBI({ '/blog/chatbot-cost': { statusCode: 200, body: body(['/services/ai-app-development', W + '/services/machine-learning/']) }, '/blog/ai-guide': { statusCode: 200, body: body([]) } });
    const top = (v.suggestions || []).find(s => s.path === '/blog/chatbot-cost') || {}; const paths = (top.links || []).map(l => l.target.replace(/^https?:\/\/[^\/]+/, ''));
    console.log('   R3FE-6 chatbot-cost ->', J({ paths, fewer: top.fewer_why }));
    check('an inner source page skips the pages its main content already links to (relative and absolute with www / slash)', paths.length >= 1 && !paths.includes('/services/ai-app-development') && !paths.includes('/services/machine-learning'), J(paths));
    check('a link in its navigation or footer does not count as linked (still suggested)', paths.includes('/services/chatbot-development'), J(paths));
    check('3+ links, or a plain reason why fewer (no em dash, no curly quote)', paths.length >= 3 ? !top.fewer_why : (/already links to 2 of your pages that sell/.test(top.fewer_why || '') && !/[—“”]/.test(top.fewer_why)), J([paths.length, top.fewer_why]));
    const all = await runBI({ '/blog/chatbot-cost': { statusCode: 200, body: body(['/services/ai-app-development', '/services/machine-learning', '/services/ai-development', '/pricing']) }, '/blog/ai-guide': { statusCode: 200, body: body([]) } });
    const t2 = (all.suggestions || []).find(s => s.path === '/blog/chatbot-cost') || {};
    check('a page that already links to most pages that sell gets fewer links with the reason ("already links to 4")', (t2.links || []).length < 3 && /already links to 4 of your pages that sell in its main text, so only \d more/.test(t2.fewer_why || ''), J([(t2.links || []).length, t2.fewer_why]));
    const un = await runBI({ '/blog/ai-guide': { statusCode: 200, body: body([]) } });
    check('a source page we asked for and could not read (503) suggests nothing', !(un.suggestions || []).some(s => s.path === '/blog/chatbot-cost') && (un.pages || []).some(p => p.path === '/blog/chatbot-cost'), J((un.suggestions || []).map(s => s.path)));
  });

  // ================= R3FE-7 =================
  await guard('R3FE-7 gap page lookup covers subdomains', async () => {
    reset(); const SN = 'R3FE-7 (R3-10) the gap page lookup finds a link from blog.example.com or www.example.com, same row cap'; begin(SN); const check = mkCheck(SN);
    const s = src('Gap_Page_Requests.js'); const cut = s.indexOf("const API = '");
    let LBP = null; try { LBP = new Function(s.slice(0, cut) + '; return LBP;')(); } catch (e) {}
    check('LBP kit inlined into Gap Page Requests', !!LBP && typeof LBP.gapPageBody === 'function', 'no LBP'); if (!LBP) return;
    const gap = [{ domain: 'example.com', hosts: ['blog.example.com'], links_to: ['rival-a.com', 'rival-b.com'] }, { domain: 'other.ae', hosts: ['other.ae'], links_to: ['rival-a.com', 'rival-b.com'] }];
    const plan = LBP.gapPagePlan(gap);
    check('the plan carries the linking hosts the gap read reported', plan.length === 1 && J(plan[0].domains) === J(['example.com', 'other.ae']) && plan[0].hosts.includes('blog.example.com'), J(plan));
    const body = LBP.gapPageBody(plan[0].competitor, plan[0].domains, plan[0].hosts)[0]; const list = body.filters[0][2];
    check('the filter covers the bare, the www. and the reported host of each site', body.filters[0][0] === 'domain_from' && body.filters[0][1] === 'in' && ['example.com', 'www.example.com', 'blog.example.com', 'other.ae', 'www.other.ae'].every(h => list.includes(h)), J(list));
    check('same row cap as before (cost cap): limit min(100, max(10, sites x 2))', body.limit === 10 && body.mode === 'one_per_domain', J(body.limit));
    const m = LBP.gapPagesOf([{ req: { competitor: 'rival-a.com' }, res: { tasks: [{ result: [{ items: [{ domain_from: 'blog.example.com', url_from: 'https://blog.example.com/top-tools', anchor: 'Rival A' }] }] }] } }]);
    check('the answer from blog.example.com is matched back to the gap site example.com', m.has('example.com') && m.get('example.com').url === 'https://blog.example.com/top-tools', J([...m.entries()]));
  });

  // ================= R3FE-8 =================
  await guard('R3FE-8 clean count and prompt', async () => {
    reset(); const SN = 'R3FE-8 (R3-12, R3-16) farms are off the clean count before target_gone links are added; the outreach prompt has no AI tells'; begin(SN); const check = mkCheck(SN);
    const pb = src('Parse_Backlinks.js');
    check('Parse Backlinks: one farm rule (spam label or the footprint gate) applied to live rows and to target_gone rows before they are added',
      /const farmOf = \(r\) => spamSet\.has\(r\.ref_domain\) \|\| fp\.has\(r\.ref_domain\);/.test(pb) && /lost_reason === 'target_gone' && r\.kind === 'web' && !farmOf\(r\)/.test(pb) && /const cleanNow = liveRows\.filter\(r => !farmOf\(r\)\)\.length \+ tgtGone,/.test(pb), 'rule missing');
    const pr = fs.readFileSync(path.join(ROOT, 'v5', 'prompts', 'link_outreach.txt'), 'utf8');
    check('the outreach prompt: no em dash, en dash or ellipsis in any line', !/[—–…]/.test(pr), J(pr.split('\n').filter(l => /[—–…]/.test(l)).map(l => l.slice(0, 80))));
  });
};
