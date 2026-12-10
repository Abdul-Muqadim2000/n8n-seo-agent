// BLB1-BLB6 (backlinks upgrade 2026-12-10, agent BL-B: the Link Builder). The cases are production's of 2026-12-10 (seo_link_outreach /
// seo_link_prospects / seo_listings of techand.ai and devaicon.com, BACKLINK_AUDIT/parts/1_inventory, 2_pipeline_health, 2C_competitors):
// public page addresses, titles and our own drafted text only; contact addresses are replaced by editor@<their domain>.
//   BLB1  contract 1 SENDER SLOT: a profile with no person signs "{{sender}}, <business>", the prompt keeps the slot, the gate passes it
//   BLB2  P2-7 / P2-10: a stored draft held only for "[Your name]" gets the slot and is gated again (-> drafted); a draft held for brackets
//         whose facts changed (or that predates the fingerprint) is re-queued and drafted this run; to_draft counts the real jobs
//   BLB3  contract 2: directories / "top companies" lists / profile sites linking to 2+ competitors become client to-dos (todo, listing_todo /
//         gap_listing) with the address and plain steps; never a paid placement, never an AI-named rival; listings "unknown" is a to-do
//   BLB4  P2-12 + research 2D: a resource page links out to several sites (no news item, no product page); a farm in our own link data is
//         never a prospect; a page AI already cites goes first
//   BLB5  contract 3: the funnel per tactic in the report and the callback, and "why nothing went out"
//   BLB7  a list that charges companies to be on it is a paid link: refused as selling links before any draft
//   BLB6  no silent stall: three runs that wrote pitches and none came out approvable record ONE ops alert and the report says so
const fs = require('fs');
const path = require('path');
module.exports = async (ctx) => {
  const { H, run, mock, reset, begin, guard } = ctx;
  const mkCheck = (SN) => (label, ok, detail) => { H.results.push({ scenario: SN, node: 'assert ' + label, ok: !!ok, ms: 0, error: ok ? '' : String(detail || 'assertion failed').slice(0, 900), items: [] });
    console.log('   ' + (ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + String(detail || '').slice(0, 700))); };
  const J = (x) => JSON.stringify(x);
  const items = (a) => (a && a.length ? a.map(j => ({ json: j })) : [{ json: {} }]);
  const CODE = process.env.CODE_DIR || path.join(__dirname, 'code_v4');
  const V5 = path.join(__dirname, '..', 'v5');
  const rdc = (f) => fs.readFileSync(path.join(CODE, f), 'utf8');
  // the kits exactly as the build inlines them into LB Assemble (JOBT, LBV, LK, CMP, RV, OK, CL, DQ)
  const kits = () => { const src = rdc('LB_Assemble.js'); const cut = src.indexOf('const CT = (() => {'); return new Function(src.slice(0, cut) + '; return { LK, OK, DQ, LBV, CL };')(); };
  const pj = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };

  // ---- techand.ai (production 2026-12-10) ----
  const TSID = 'site_techand-ai', TDOM = 'techand.ai', TH = 'https://www.techand.ai';
  const tPages = [{ url: TH + '/', title: 'Tech& | Microsoft Dynamics 365 partner in Dubai', keyword: 'Tech&', kind: 'home' },
    { url: TH + '/dynamics-365-crm-uae-2', title: 'Dynamics 365 CRM in the UAE | Tech&', keyword: 'dynamics 365 crm uae', kind: 'money' }];
  const tPlan = (o = {}) => ({ site_id: TSID, domain: TDOM, canonical_host: 'www.techand.ai', email: '', callback_url: '', request_id: 'blb', on_demand: false, free_only: false, competitors: [], serp_rivals: [], ai_rivals: [],
    topics: ['dynamics 365 crm uae', 'dynamics 365 erp'], services: ['Microsoft Dynamics 365 partner', 'Dynamics 365 CRM implementation', 'Dynamics 365 Sales and Customer Service', 'migrations from NAV, GP and AX', 'post-go-live and managed support', 'CRM implementation'],
    pages: tPages, home: TH + '/', profile: { business_type: 'Microsoft Dynamics 365 partner', author_name: 'Tech& Technical Team', author_job_title: '', city: 'Dubai', country_code: 'AE' },
    brand: 'Tech&', brand_known: true, brand_names: ['Tech&'], country: 'United Arab Emirates', country_iso: 'AE', language_code: 'en', accreditation: '', budget: 10, due: { listings: false }, state: {}, ...o });
  const ORow = (sid, dom, o) => ({ site_id: sid, domain: dom, score: 40, fit: 0.5, fit_reason: '', reason_code: '', checks_json: '{}', page_url: '', page_title: '', evidence: '', contacts_json: '[]', contact_email: '', contact_form_url: '', country: '', language: 'en',
    target_url: '', target_reason: '', anchor_hint: '', anchor_text: '', sequence_json: '', deadline: '', drafted_at: '', checked_at: '2026-12-10T01:34:00.000Z', request_id: '', ...o });
  const PRow = (sid, dom, o) => ({ site_id: sid, domain: dom, rank: 200, spam_score: 0, detail: '', source_url: '', target_url: '', status: 'new', first_seen: '2026-11-20T00:00:00.000Z', last_seen: '2026-12-10T00:00:00.000Z', won_at: '', outreach_subject: '', outreach_body: '', note: '',
    score: 40, origin: 'web', contact_email: '', contact_url: '', contacted_at: '', followup_step: 0, followup_subject: '', followup_body: '', verified_at: '', drafted_at: '', retired_at: '', ...o });
  const contact = (d) => JSON.stringify([{ email: 'editor@' + d, kind: 'editorial', own: true, source_url: 'https://' + d + '/contact' }]);
  // production seo_link_outreach, techand.ai, needs_edit "held for your edit: needs you: [Your name]" (written 2026-12-10, exec 24354)
  const PIXXI_SEQ = [{ step: 0, wait_days: 0, subject: 'Add a Dynamics 365 CRM option to your guide?', body: 'Hello,\n\nYour guide to the best real estate CRM in the UAE says that "brokerages should understand how the system works with the portals they use." Some brokerages are larger or have needs beyond property listings, such as finance and operations alongside CRM.\n\nTech& is a Dubai-based Microsoft Dynamics 365 partner. We implement Dynamics 365 CRM for UAE companies, and our page explains what that covers: https://www.techand.ai/dynamics-365-crm-uae-2\n\nWould it be a useful addition for those readers?\n\n[Your name], Tech&', subject_alt: 'Portal integration point in your UAE CRM guide', variant: 'B' },
    { step: 1, wait_days: 4, subject: '', body: 'Hello, one more detail: our page covers Dynamics 365 Sales and Customer Service in the UAE. If your guide has a section for brokerages that outgrow a single-purpose CRM, I can write a two-line summary for it. Would that help?\n\n[Your name], Tech&' },
    { step: 2, wait_days: 8, subject: '', body: 'Hello, is someone else responsible for the guide? If so, who would be the right person? If not, no problem. I will not write again.\n\n[Your name], Tech&' }];
  const DT10_SEQ = [{ step: 0, wait_days: 0, subject: 'Your Top 10 CRM Implementation Companies list', body: 'Hello,\n\nI read your page "Top 10 CRM Implementation Companies in Dubai" and noticed it covers Dynamics-style CRM providers but not Tech&.\n\nTech& is a Dubai-based Microsoft Dynamics 365 partner. We do Dynamics 365 Sales & CRM consulting and implementation for companies in the UAE and GCC. We also do migrations from NAV, GP and AX, plus post-go-live and managed support. I think we would be relevant for readers comparing CRM implementation partners in Dubai.\n\nI can send a logo or a 50-word description if that helps. Our homepage is https://www.techand.ai/\n\nWould you consider adding Tech& to the list?\n\n[Your name], Tech&', subject_alt: 'Add Tech& to your Dubai CRM top 10?', variant: 'A' },
    { step: 1, wait_days: 4, subject: '', body: 'Hello again,\n\nTo make this easy, here is a short description you could use: "Tech& is a Dubai-based Microsoft Dynamics 365 partner offering CRM implementation, migration and managed support across the UAE and GCC." I can also send a logo, or adjust the wording to your list\'s format.\n\n[Your name], Tech&' },
    { step: 2, wait_days: 8, subject: '', body: 'Hello,\n\nIs someone else responsible for the Top 10 CRM page? If so, who would be the right person to ask? If you would rather not add Tech&, no problem. I will not write again.\n\n[Your name], Tech&' }];
  const pixxi = ORow(TSID, TDOM, { prospect_domain: 'pixxicrm.com', type: 'ai_source', status: 'needs_edit', page_url: 'https://pixxicrm.com/blog/best-real-estate-crm-in-uae-2026-guide-for-brokerages', page_title: 'Real Estate CRM UAE | Trusted by 400+ Dubai Agencies – Pixxi',
    evidence: '"When evaluating CRM software, brokerages should understand how the system works with the portals they use."', target_url: TH + '/dynamics-365-crm-uae-2', anchor_hint: 'title', anchor_text: 'Dynamics 365 CRM in the UAE',
    fit_reason: 'held for your edit: needs you: [Your name]', sequence_json: JSON.stringify(PIXXI_SEQ), drafted_at: '2026-12-10T01:34:00.000Z', contacts_json: contact('pixxicrm.com'), contact_email: 'editor@pixxicrm.com' });
  const dt10 = ORow(TSID, TDOM, { prospect_domain: 'dubaitop10.ae', type: 'ai_source', status: 'needs_edit', page_url: 'https://dubaitop10.ae/top-10-crm-implementation-companies-in-dubai/', page_title: 'Top 10 CRM Implementation Companies in Dubai | Dubai Top 10',
    evidence: 'cited for 1 question(s) on 3 engine(s)', target_url: TH + '/', anchor_hint: 'brand', anchor_text: 'Tech&',
    fit_reason: 'held for your edit: needs you: [Your name]', sequence_json: JSON.stringify(DT10_SEQ), drafted_at: '2026-12-10T01:34:00.000Z', contacts_json: contact('dubaitop10.ae'), contact_email: 'editor@dubaitop10.ae' });

  const assemble = async ({ plan, stored = [], prospects = [], ledger = [], reqs = [], pages = [] }) => {
    mock('LB Plan', [{ json: plan }]);
    mock('Load Link Prospects', items(prospects)); mock('Load Link Outreach', items(stored)); mock('Load AIR Kill (LB)', items([])); mock('Load Monitors', items([{ site_id: plan.site_id, domain: plan.domain }]));
    mock('Load Backlinks', items(ledger));
    for (const n of ['Load Listings', 'Load Link Impact', 'Load Query History', 'Load Content Log', 'LB Source Requests', 'Fetch LB Sources', 'LB Second Requests', 'Fetch LB Second', 'LB DFS Requests', 'Run LB DFS']) mock(n, items([]));
    mock('LB Page Requests', items(reqs)); mock('Fetch LB Pages', pages.length ? pages : [{}]);
    const A = (await run('LB Assemble', [{ json: {} }]))[0].json;
    const rows = A.outreach_rows || [];
    return { A, rows, by: (d, t) => rows.find(o => o.prospect_domain === d && (!t || o.type === t)) || {} };
  };

  await guard('BLB1 sender slot', async () => {
    reset(); const SN = 'BLB1 (contract 1, P2-1) a profile that names a team signs "{{sender}}, Tech&"; the writer keeps the slot; the draft gate passes it'; begin(SN); const check = mkCheck(SN);
    const { DQ, LBV } = kits();
    check('LBV.signer: "Tech& Technical Team" is a team -> "{{sender}}, Tech&" (production: "[Your name], Tech&" held 12 of 12 drafts)', LBV.signer(tPlan()) === '{{sender}}, Tech&', LBV.signer(tPlan()));
    check('a real person still signs with the job title', LBV.signer(tPlan({ profile: { ...tPlan().profile, author_name: 'Sara Khan', author_job_title: 'Head of Finance Systems' } })) === 'Sara Khan, Head of Finance Systems, Tech&', '');
    mock('LB Plan', [{ json: tPlan() }]); mock('LB Assemble', [{ json: { site_id: TSID, domain: TDOM, jobs: [{ prospect_domain: 'pixxicrm.com', type: 'ai_source', checks_json: '{}', contacts_json: contact('pixxicrm.com'), target_url: TH + '/dynamics-365-crm-uae-2', anchor_hint: 'title', anchor_text: 'Dynamics 365 CRM in the UAE' }] } }]);
    const W = (await run('LB Writer Input', [{ json: {} }]))[0].json;
    check('LB Writer Input signs every e-mail "{{sender}}, Tech&" and carries the facts fingerprint', W.signer === '{{sender}}, Tech&' && !!W.facts_key && /Microsoft Dynamics 365 partner/.test(W.facts), J([W.signer, W.facts_key]));
    const prompt = fs.readFileSync(path.join(V5, 'prompts', 'link_outreach.txt'), 'utf8');
    check('the writer is told to keep the part in double curly braces word for word, never [brackets]', /double curly braces/.test(prompt) && /never put it in \[brackets\]/.test(prompt), 'prompt');
    const steps = PIXXI_SEQ.map((x, k) => ({ step: k, subject: k === 0 ? x.subject : '', body: LBV.migrate(x.body) }));
    const v = DQ.check({ type: 'ai_source', steps, to: 'editor@pixxicrm.com', prospect_domain: 'pixxicrm.com', page_url: pixxi.page_url, page_title: pixxi.page_title, evidence: pixxi.evidence },
      { facts: LBV.facts(tPlan()), signer: LBV.signer(tPlan()), brand: 'Tech&', brand_known: true, domain: TDOM, canonical_host: 'www.techand.ai', target_url: pixxi.target_url, competitors: [], serp_rivals: [], ai_rivals: [], topics: tPlan().topics, accredited: false });
    check('the production pixxicrm.com draft signed with the slot passes the gate (it was held only for "[Your name]")', v.ok && v.steps.every(x => /\{\{sender\}\}, Tech&/.test(x.body)), J(v.held));
    check('the legacy text is migrated exactly, nothing else changes', LBV.migrate('Thanks,\n[Your name], Tech&') === 'Thanks,\n{{sender}}, Tech&' && LBV.migrate('[Owner: confirm - x]') === '[Owner: confirm - x]', '');
  });

  await guard('BLB2 held drafts healed', async () => {
    reset(); const SN = 'BLB2 (P2-7 / P2-10) stored held drafts: sender-only holds gated again with the slot, bracket holds re-queued when the facts changed, to_draft = real jobs'; begin(SN); const check = mkCheck(SN);
    const { LBV } = kits();
    const owner = ORow(TSID, TDOM, { prospect_domain: 'ziwo-example.io', type: 'ai_source', status: 'needs_edit', page_url: 'https://ziwo-example.io/blog/crm-contact-centre-uae', page_title: 'CRM and contact centre in the UAE', target_url: TH + '/dynamics-365-crm-uae-2',
      fit_reason: 'held for your edit: needs you: [Your name]; needs you: [Owner: confirm quote]', sequence_json: JSON.stringify(PIXXI_SEQ), contacts_json: contact('ziwo-example.io') });
    const sameFacts = ORow(TSID, TDOM, { ...owner, prospect_domain: 'digital-example.ae', checks_json: JSON.stringify({ facts_key: LBV.factsKey(tPlan()) }), contacts_json: contact('digital-example.ae') });
    const aiTell = ORow(TSID, TDOM, { ...owner, prospect_domain: 'aitell-example.com', fit_reason: 'held for your edit: uses how we found them (AI answers)', contacts_json: contact('aitell-example.com') });
    const stored = [pixxi, dt10, owner, sameFacts, aiTell];
    const prospects = stored.map(o => PRow(TSID, TDOM, { prospect_domain: o.prospect_domain, type: o.type, origin: 'ai_visibility' }));
    const { A, by } = await assemble({ plan: tPlan(), stored, prospects });
    const seqOf = (o) => pj(o.sequence_json, []);
    console.log('   BLB2 ->', J(A.outreach_rows.map(o => [o.prospect_domain, o.status, String(o.fit_reason).slice(0, 80)])));
    check('pixxicrm.com and dubaitop10.ae (held only for "[Your name]"): drafted, every step signed "{{sender}}, Tech&", no "[Your name]" left', ['pixxicrm.com', 'dubaitop10.ae'].every(d => by(d).status === 'drafted' && seqOf(by(d)).length === 3 && seqOf(by(d)).every(x => /\{\{sender\}\}, Tech&/.test(x.body) && !/\[Your name\]/.test(x.body))), J(['pixxicrm.com', 'dubaitop10.ae'].map(d => [by(d).status, by(d).fit_reason])));
    check('the healed draft keeps its two subjects and waits', seqOf(by('pixxicrm.com'))[0].subject_alt === 'Portal integration point in your UAE CRM guide' && seqOf(by('pixxicrm.com')).map(x => x.wait_days).join() === '0,4,8', J(seqOf(by('pixxicrm.com'))[0]));
    check('FX-E R-8: a draft held for [Your name] + [Owner: confirm] written before the facts fingerprint is "facts unknown": kept as it was (a person may have edited it), never wiped', by('ziwo-example.io').status === 'needs_edit' && by('ziwo-example.io').sequence_json === owner.sequence_json && !A.jobs.some(j => j.prospect_domain === 'ziwo-example.io'), J([by('ziwo-example.io').status, A.jobs.map(j => j.prospect_domain)]));
    const kept = (d, o) => by(d).status === 'needs_edit' && by(d).fit_reason === o.fit_reason && by(d).sequence_json === o.sequence_json && !A.jobs.some(j => j.prospect_domain === d);
    check('the same bracket holds written from today\'s facts: left for the client as they were (no re-draft loop)', kept('digital-example.ae', sameFacts), J(by('digital-example.ae')));
    check('a draft held for a wording rule: left as it was', kept('aitell-example.com', aiTell), J(by('aitell-example.com')));
    check('P2-10: to_draft is the number of jobs the writer gets, summary counts the healed and re-queued', A.summary.to_draft === A.jobs.length && A.summary.regated === 2 && A.summary.regated_drafted === 2 && A.summary.requeued === 0, J(A.summary));
    // a stored draft (sequence kept) is never a job, and does not take a place in the budget (P2-10: "to_draft 5" while the writer got 2)
    const drafted = ORow(TSID, TDOM, { prospect_domain: 'kept-example.ae', type: 'resource', status: 'ready', target_url: TH + '/', sequence_json: JSON.stringify(PIXXI_SEQ), contacts_json: contact('kept-example.ae'), score: 90, fit: 1 });
    const fresh = ORow(TSID, TDOM, { prospect_domain: 'fresh-example.ae', type: 'resource', status: 'ready', target_url: TH + '/', contacts_json: contact('fresh-example.ae'), score: 30, fit: 0.5 });
    const r2 = await assemble({ plan: tPlan({ budget: 1 }), stored: [drafted, fresh], prospects: [drafted, fresh].map(o => PRow(TSID, TDOM, { prospect_domain: o.prospect_domain, type: o.type })) });
    check('budget 1: the row with a kept draft does not use the only place; the fresh one is written', r2.A.jobs.length === 1 && r2.A.jobs[0].prospect_domain === 'fresh-example.ae' && r2.A.summary.to_draft === 1, J(r2.A.jobs.map(j => j.prospect_domain)));
    // the writer's rows remember the facts they were written from
    mock('LB Assemble', [{ json: { ...A } }]);
    mock('LB Draft QA', [{ json: { site_id: TSID, domain: TDOM, facts_key: 'k-now', verdicts: [{ n: 1, prospect_domain: 'ziwo-example.io', type: 'ai_source', ok: false, held: ['needs you: [Owner: confirm quote]'], notes: [], subject_alt: '', steps: [{ step: 0, wait_days: 0, subject: 'S', body: 'B' }] }], writer_skip: [], checked: 1, held: 1, writer_error: '' } }]);
    const R = (await run('LB Rows', [{ json: {} }]))[0].json; const z = R.outreach_rows.find(o => o.prospect_domain === 'ziwo-example.io') || {};
    check('LB Rows stores the facts fingerprint on a new draft (checks_json.facts_key)', z.status === 'needs_edit' && pj(z.checks_json, {}).facts_key === 'k-now', J([z.status, z.checks_json]));
  });

  // ---- devaicon.com (production 2026-12-10) ----
  const DSID = 'site_devaicon-com', DDOM = 'devaicon.com', DH = 'https://devaicon.com';
  const dPlan = (o = {}) => ({ site_id: DSID, domain: DDOM, email: '', callback_url: '', request_id: 'blb', on_demand: false, free_only: false, competitors: ['competenza.ae', 'carmatec.com', 'drcsystems.com'], serp_rivals: [], ai_rivals: ['revenuebase.ai'],
    topics: ['custom ai solutions uae', 'open edx services'], services: ['Open edX Services', 'AI automation services', 'Custom AI solutions', 'software development'], pages: [{ url: DH + '/', title: 'Devaicon', keyword: 'Devaicon', kind: 'home' }, { url: DH + '/capabilities/open-edx-services', title: 'Open edX Services | Devaicon', keyword: '', kind: 'money' }],
    home: DH + '/', profile: { business_type: 'AI and software development company', author_name: 'Devaicon', author_job_title: '' }, brand: 'Devaicon', brand_known: true, brand_names: ['Devaicon'], country: 'Pakistan', country_iso: 'PK', language_code: 'en',
    accreditation: '', budget: 10, due: { listings: false }, state: {}, ...o });
  const gapRow = (d, title, url, why, code) => ORow(DSID, DDOM, { prospect_domain: d, type: 'gap', status: 'not_fit', page_url: url, page_title: title, fit_reason: why, reason_code: code });
  const HOME_WHY = 'only their homepage was found: a front page has no section a link could be added to (find the page on your topic first)';
  const LIST_WHY = 'a directory or list where companies are listed: add yourself to it instead (see Listings)';
  const dStored = [
    gapRow('topsoftwarecompanies.co', 'Top Software Development Companies & Software Developers - November 2026', 'https://topsoftwarecompanies.co/', HOME_WHY + '; a competing provider: their own site (topsoftwarecompanies.co/contact) offers 3 of your services', 'homepage_only'),
    gapRow('appdevelopmentcompanies.co', 'Top App Development Companies & Mobile App Developers - November 2026', 'https://appdevelopmentcompanies.co/', HOME_WHY + '; a competing provider: their page sells what you sell (55% of your service words)', 'homepage_only'),
    gapRow('techreviewer.co', 'Links to competenza.ae, drcsystems.com, carmatec.com (95 links), not to you', '', LIST_WHY, 'listing'),
    gapRow('topdevelopers.co', 'Links to competenza.ae, carmatec.com (94 links), not to you', '', LIST_WHY, 'listing'),
    gapRow('hiredeveloper.ae', 'Hire Top Remote Talent in Dubai & Abu Dhabi | HireDeveloper.ae', 'https://hiredeveloper.ae/', HOME_WHY, 'homepage_only'),
    gapRow('revenuebase.ai', 'Links to competenza.ae, drcsystems.com, carmatec.com (32 links), not to you', '', 'a competing site of yours (revenuebase.ai): a business AI recommends instead of you, and a competitor does not link to your page', 'competitor'),
    gapRow('viesearch.com', 'Viesearch - Community Powered Search', 'https://viesearch.com/', HOME_WHY, 'homepage_only'),
    ORow(DSID, DDOM, { prospect_domain: 'clutch.co', type: 'ai_source', status: 'not_fit', page_url: 'https://clutch.co/pk/developers/artificial-intelligence', page_title: 'AI cites this review 14x (ai_overview, gemini, ai_mode) for "Which software companies in Pakistan"', fit_reason: LIST_WHY, reason_code: 'listing' }),
    ORow(DSID, DDOM, { prospect_domain: 'paid-dir-example.com', type: 'ai_source', status: 'not_fit', page_url: 'https://paid-dir-example.com/agencies/ai', page_title: 'AI agencies', fit_reason: LIST_WHY + '; sells posts or links', reason_code: 'listing' }),
  ];
  const dDetail = { 'topsoftwarecompanies.co': 'Links to competenza.ae, drcsystems.com, carmatec.com (310 links), not to you', 'appdevelopmentcompanies.co': 'Links to competenza.ae, drcsystems.com, carmatec.com (29 links), not to you',
    'techreviewer.co': 'Links to competenza.ae, drcsystems.com, carmatec.com (95 links), not to you', 'topdevelopers.co': 'Links to competenza.ae, carmatec.com (94 links), not to you', 'hiredeveloper.ae': 'Links to competenza.ae, carmatec.com (8 links), not to you',
    'revenuebase.ai': 'Links to competenza.ae, drcsystems.com, carmatec.com (32 links), not to you', 'viesearch.com': 'Links to drcsystems.com, carmatec.com (313 links), not to you' };
  const dProspects = dStored.map(o => PRow(DSID, DDOM, { prospect_domain: o.prospect_domain, type: o.type, detail: dDetail[o.prospect_domain] || o.page_title, origin: o.type === 'gap' ? 'dfs' : 'ai_visibility', rank: 0 }));

  await guard('BLB3 directories are to-dos', async () => {
    reset(); const SN = 'BLB3 (contract 2, P2-9) directories / lists / profile sites linking to 2+ competitors are the client\'s own to-dos; a paid slot and an AI-named rival stay refused; an unknown listing is a check-and-claim to-do'; begin(SN); const check = mkCheck(SN);
    const paidPage = { statusCode: 200, headers: { 'content-type': 'text/html' }, data: '<html lang="en"><head><title>Top AI agencies in Dubai</title></head><body><main><h1>Top AI agencies in Dubai</h1><p>Get a featured listing from $299 per month and appear first.</p><a href="https://a.example/">A</a><a href="https://b.example/">B</a></main></body></html>' };
    const reqs = [{ site_id: DSID, kind: 'prospect', prospect_domain: 'bestaiagencies-example.ae', type: 'ai_source', url: 'https://bestaiagencies-example.ae/top-ai-agencies-dubai', title: 'Top AI agencies in Dubai' }];
    const { A, by } = await assemble({ plan: dPlan(), stored: dStored, prospects: [...dProspects, PRow(DSID, DDOM, { prospect_domain: 'bestaiagencies-example.ae', type: 'ai_source', origin: 'ai_visibility' })], reqs, pages: [paidPage] });
    console.log('   BLB3 ->', J(A.outreach_rows.map(o => [o.prospect_domain, o.type, o.status, o.reason_code])));
    const todo = (d) => by(d).status === 'todo';
    check('the link-gap directories / lists of 2C (techreviewer.co, topdevelopers.co, hiredeveloper.ae) are to-dos', ['techreviewer.co', 'topdevelopers.co', 'hiredeveloper.ae'].every(todo), J(['techreviewer.co', 'topdevelopers.co', 'hiredeveloper.ae'].map(d => [d, by(d).status, by(d).reason_code])));
    check('FX-E R-3: a gap row refused as "a competing provider" (topsoftwarecompanies.co, appdevelopmentcompanies.co) is never a "claim your profile" to-do', !todo('topsoftwarecompanies.co') && !todo('appdevelopmentcompanies.co'), J(['topsoftwarecompanies.co', 'appdevelopmentcompanies.co'].map(d => [d, by(d).status, by(d).reason_code])));
    check('a gap to-do is reason gap_listing; a row refused as a directory is listing_todo', by('hiredeveloper.ae').reason_code === 'gap_listing' && by('techreviewer.co').reason_code === 'listing_todo' && by('clutch.co').reason_code === 'listing_todo', J([by('hiredeveloper.ae').reason_code, by('techreviewer.co').reason_code, by('clutch.co').reason_code]));
    const ck = pj(by('hiredeveloper.ae').checks_json, {}).todo || {};
    check('every to-do carries the address and plain steps (claim or submit the free profile, free only), never "not a fit"', /^https:\/\/hiredeveloper\.ae\//.test(ck.url) && ck.steps.length >= 3 && /Claim or submit your free profile/.test(by('hiredeveloper.ae').fit_reason) && /free/i.test(ck.steps.join(' ')) && /competenza\.ae/.test(by('hiredeveloper.ae').fit_reason), J([ck, by('hiredeveloper.ae').fit_reason]));
    check('clutch.co (AI cites its Pakistan AI list 14x): a to-do to claim the free profile, naming the list AI cites', todo('clutch.co') && (pj(by('clutch.co').checks_json, {}).todo || {}).page === 'https://clutch.co/pk/developers/artificial-intelligence' && /AI answers cite their page https:\/\/clutch\.co\/pk\/developers\/artificial-intelligence/.test(by('clutch.co').fit_reason), J([by('clutch.co').page_url, by('clutch.co').checks_json]));
    check('revenuebase.ai (a business AI names instead of you) and viesearch.com (a search page) stay refused', !todo('revenuebase.ai') && !todo('viesearch.com'), J([by('revenuebase.ai').status, by('viesearch.com').status]));
    check('a paid placement is never a to-do: a stored "sells links" refusal, and a page offering a featured listing for money (refused as selling links)', !todo('paid-dir-example.com') && by('bestaiagencies-example.ae').status === 'not_fit' && by('bestaiagencies-example.ae').reason_code === 'sells_links', J([by('paid-dir-example.com').status, by('bestaiagencies-example.ae').status, by('bestaiagencies-example.ae').fit_reason]));
    check('the four to-dos are counted and none is a writer job', A.summary.todo === 4 && !A.jobs.some(j => j.status === 'todo'), J(A.summary));
    // P2-9: the listings checklist (production: 33 of 36 unknown with an empty note, listings_missing 0)
    const L = await assemble({ plan: dPlan({ due: { listings: true } }), stored: [], prospects: [] });
    const unk = (L.A.listing_rows || []).filter(l => l.status === 'unknown');
    check('listings: every unknown one has the address to check and the plain step in why (FX-E R-9: the person\'s own note is never written), and listings_missing counts it', unk.length > 0 && unk.every(l => String(l.note) === '' && /(Check and claim: open |To check: open )/.test(l.why) && /^https?:\/\//.test(l.profile_url) && /^to check/.test(l.why)) && L.A.summary.listings_missing === unk.length && L.A.summary.listings_to_check === unk.length, J([unk.length, L.A.summary.listings_missing, unk[0]]));
  });

  await guard('BLB4 prospect quality', async () => {
    reset(); const SN = 'BLB4 (P2-12, research 2D) a resource page lists several sites (no news, no product page); a farm in our link data is never a prospect; a page AI already cites goes first'; begin(SN); const check = mkCheck(SN);
    const { OK } = kits();
    check('timesofdubai.ae "Electra Announces Key Leadership Appointments" (exec 24354, 12 outbound sites) is not a resource page', !OK.isResourcePage('Electra Announces Key Leadership Appointments to Drive Operational Excellence and Transformation', 'https://timesofdubai.ae/electra-announces-key-leadership-appointments/', 'Electra announced', 12, false), '');
    check('a vendor product page (BarTender label software, exec 24354) is not one', !OK.isResourcePage('BarTender Label Design Software | Seagull Scientific', 'https://www.seagullscientific.com/software/', 'Request a demo. Free trial.', 9, false), '');
    check('a resources page that links to 4 other sites is one; the same page linking to 1 is not', OK.isResourcePage('Useful links for Open edX operators', 'https://x.example/resources', '', 4, false) && !OK.isResourcePage('Useful links for Open edX operators', 'https://x.example/resources', '', 1, false), '');
    const ledger = [{ site_id: DSID, domain: DDOM, ref_domain: 'seo-boost-links.xyz', link_type: 'spam', status: 'live', from_url: 'https://seo-boost-links.xyz/p/1', to_url: DH + '/', anchor: 'best ai company', kind: 'web' },
      { site_id: DSID, domain: DDOM, ref_domain: 'site-stats-example.top', link_type: 'scraper', status: 'live', from_url: 'https://site-stats-example.top/devaicon.com', to_url: DH + '/', kind: 'web' }];
    const farm = ORow(DSID, DDOM, { prospect_domain: 'seo-boost-links.xyz', type: 'gap', status: 'ready', target_url: DH + '/', contacts_json: contact('seo-boost-links.xyz'), score: 90, fit: 1 });
    const aiCited = ORow(DSID, DDOM, { prospect_domain: 'ai-cited-example.com', type: 'resource', status: 'ready', target_url: DH + '/', contacts_json: contact('ai-cited-example.com'), score: 40, fit: 0.5 });
    const plain = ORow(DSID, DDOM, { prospect_domain: 'plain-example.com', type: 'resource', status: 'ready', target_url: DH + '/', contacts_json: contact('plain-example.com'), score: 40, fit: 0.5 });
    const prospects = [PRow(DSID, DDOM, { prospect_domain: 'seo-boost-links.xyz', type: 'gap', origin: 'dfs' }), PRow(DSID, DDOM, { prospect_domain: 'ai-cited-example.com', type: 'resource', origin: 'ai_visibility', detail: 'AI cites this article 8x (chatgpt, gemini) for "open edx hosting"' }),
      PRow(DSID, DDOM, { prospect_domain: 'plain-example.com', type: 'resource', origin: 'web', detail: 'Resource page on "open edx"' }), PRow(DSID, DDOM, { prospect_domain: 'site-stats-example.top', type: 'mention', origin: 'web' })];
    const { A, by } = await assemble({ plan: dPlan({ budget: 1 }), stored: [plain, farm, aiCited], prospects, ledger });
    check('a stored ready row on a spam site of our own ledger leaves the queue as a link farm (sells_links); a scraper prospect is refused unread', by('seo-boost-links.xyz').status === 'not_fit' && by('seo-boost-links.xyz').reason_code === 'sells_links' && by('site-stats-example.top').status === 'not_fit', J([by('seo-boost-links.xyz'), by('site-stats-example.top').fit_reason]));
    check('the page AI already cites 8x goes first (budget 1), same score as a page nobody cites', A.jobs.length === 1 && A.jobs[0].prospect_domain === 'ai-cited-example.com', J(A.jobs.map(j => j.prospect_domain)));
    check('the citation boost reads the stored detail, at most 1.5x, only for AI origins', OK.aiBoost('ai_visibility', 'AI cites this review 14x') === 1.5 && OK.aiBoost('ai_growth', 'Cited 3x in AI answers') > 1.29 && OK.aiBoost('web', 'Cited 3x in AI answers') === 1, '');
  });

  const baseSummary = { press: 0, digests: 0, podcasts: 0, podcasts_read: 0, asset_ideas: 0, asset_pages: 0, qualified: 0, not_fit: 0, needs_contact: 0, ready: 0, to_draft: 1, redirects: 0, listings_missing: 0, listings_to_check: 0, listings_linked: 0,
    impact_reads: 0, page_changes: 0, change_reads: 0, won_checked: 0, won_live: 0, won_at_risk: 0, won_lost: 0, won_unchecked: 0, won_new: 0, won_corrected: 0, no_page: 0, todo: 1, todo_new: 0, regated: 0, regated_drafted: 0, requeued: 0, farms_refused: 0 };
  const NOW = '2026-12-10T01:34:00.000Z';
  const heldRow = ORow(TSID, TDOM, { prospect_domain: 'pixxicrm.com', type: 'ai_source', status: 'needs_edit', fit_reason: 'held for your edit: needs you: [Owner: confirm quote]', sequence_json: JSON.stringify(PIXXI_SEQ), drafted_at: NOW });
  const asm = (weeks) => ({ site_id: TSID, domain: TDOM, email: '', callback_url: 'http://server:4000/api/hooks/n8n/x', request_id: 'blb', on_demand: false, free_only: false, checked_at: NOW,
    outreach_rows: [heldRow], prospect_rows: [], listing_rows: [], impact_rows: [], fixes: [], asset_ideas: [], won_checks: [], regated: [], jobs: [heldRow],
    cache_row: { key: 'linkbld:' + TSID, kind: 'linkbld', site_id: TSID, value: JSON.stringify({ last_run: '2026-12-03', lb_weeks: weeks }), updated_at: NOW }, summary: baseSummary,
    funnel_base: { rows: [ORow(TSID, TDOM, { prospect_domain: 'competitor-example.ae', type: 'ai_source', status: 'not_fit', reason_code: 'competitor' }), ORow(TSID, TDOM, { prospect_domain: 'partnerbase.com', type: 'gap', status: 'todo', reason_code: 'gap_listing' }),
      ORow(TSID, TDOM, { prospect_domain: 'won-example.ae', type: 'resource', status: 'drafted', checks_json: JSON.stringify({ won: { state: 'live', won_at: '2026-11-30', rel: 'follow' } }) })],
      prospects: [PRow(TSID, TDOM, { prospect_domain: 'won-example.ae', type: 'resource', status: 'won', contacted_at: '2026-11-20' })], live: [] } });
  const qaHeld = [{ json: { site_id: TSID, domain: TDOM, facts_key: 'k', verdicts: [{ n: 1, prospect_domain: 'pixxicrm.com', type: 'ai_source', ok: false, held: ['needs you: [Owner: confirm quote]'], notes: [], subject_alt: '', steps: PIXXI_SEQ }], writer_skip: [], checked: 1, held: 1, writer_error: '' } }];

  await guard('BLB5 funnel', async () => {
    reset(); const SN = 'BLB5 (contract 3) the funnel per tactic in the report and the callback, and one plain line on why nothing went out'; begin(SN); const check = mkCheck(SN);
    mock('LB Assemble', [{ json: asm([]) }]); mock('LB Draft QA', qaHeld);
    await run('LB Rows', [{ json: {} }]);
    const R = (await run('LB Report', [{ json: {} }]))[0].json;
    const f = R.funnel || {};
    check('funnel by tactic with the seven stages; a won and live resource counts in every stage; a to-do is pitch_ready; a held pitch is pitch_ready too (it sits in the review queue, as in the app)',
      f.resource && f.resource.found === 1 && f.resource.live === 1 && f.resource.won === 1 && f.resource.contacted === 1 && f.gap && f.gap.pitch_ready === 1 && f.ai_source && f.ai_source.found === 2 && f.ai_source.qualified === 1 && f.ai_source.pitch_ready === 1 && f.ai_source.contacted === 0, J(f));
    check('the stages never grow from left to right', Object.values(f).every(c => ['found', 'qualified', 'pitch_ready', 'contacted', 'replied', 'won', 'live'].every((k, i, a) => i === 0 || c[k] <= c[a[i - 1]])), J(f));
    check('why nothing went out: every pitch waits for your edit, with the most common hold', /^Every pitch written waits for your edit \(1 held; most often: fill in \[Owner: confirm quote\]\)/.test(R.why_nothing) && /Why nothing went out/.test(R.html) && /Your link funnel/.test(R.html), R.why_nothing);
    check('the report shows the do-it-yourself step', /Do it yourself: free profiles and lists/.test(R.html), 'todo section');
    const C = (await run('Build LB Callback', [{ json: { ...R, html: '' } }]))[0].json;
    check('the callback carries funnel, funnel_total, why_nothing and the to-dos', C.funnel && C.funnel_total && C.funnel_total.found === 4 && C.why_nothing === R.why_nothing && Array.isArray(C.todos), J(Object.keys(C)));
  });

  await guard('BLB6 stall alert', async () => {
    reset(); const SN = 'BLB6 no silent stall: three runs wrote pitches and none came out approvable -> ONE ops alert (the week the streak reaches three) and the report says so'; begin(SN); const check = mkCheck(SN);
    const w = (d, written, ready) => ({ at: d, written, ready });
    mock('LB Assemble', [{ json: asm([w('2026-11-26T01:34:00.000Z', 2, 0), w('2026-12-03T01:34:00.000Z', 2, 0)]) }]); mock('LB Draft QA', qaHeld);
    const R = (await run('LB Rows', [{ json: {} }]))[0].json;
    check('third run in a row with pitches written and none approvable: stall of 3 weeks since 2026-11-26', R.stall && R.stall.weeks === 3 && R.stall.since === '2026-11-26' && R.stall.written === 5, J(R.stall));
    check('one ops alert row with the seo_ops_alerts columns, pending for this run\'s alert sweep', R.alert_rows.length === 1 && /no pitch ready since 2026-11-26/.test(R.alert_rows[0].alert_key) && R.alert_rows[0].delivered === 'pending' && /none passed the draft check/.test(R.alert_rows[0].message), J(R.alert_rows));
    const AR = (await run('LB Alert Rows', [{ json: {} }])).map(i => i.json);
    const TC = require('./table_cols.json');
    check('LB Alert Rows: exact table columns', AR.length === 1 && !AR[0].skip && Object.keys(AR[0]).length === TC.OPS_ALERTS.length && TC.OPS_ALERTS.every(k => k in AR[0]), J(Object.keys(AR[0] || {})));
    check('the history is kept in the site\'s cache row (last 6 runs)', (pj((R.cache_rows[0] || {}).value, {}).lb_weeks || []).length === 3, J(R.cache_rows));
    const RP = (await run('LB Report', [{ json: {} }]))[0].json;
    check('the report says no pitch has been ready for 3 runs', /No pitch has been ready for 3 runs in a row/.test(RP.html) && RP.summary.stall_weeks === 3, RP.summary.stall_weeks);
    mock('LB Assemble', [{ json: asm([w('2026-11-19T01:34:00.000Z', 1, 0), w('2026-11-26T01:34:00.000Z', 2, 0), w('2026-12-03T01:34:00.000Z', 2, 0)]) }]);
    const R4 = (await run('LB Rows', [{ json: {} }]))[0].json;
    check('the fourth week of the same stall: still reported, no second alert', R4.stall && R4.stall.weeks === 4 && R4.alert_rows.length === 0, J([R4.stall, R4.alert_rows.length]));
    mock('LB Assemble', [{ json: asm([w('2026-11-26T01:34:00.000Z', 2, 0), w('2026-12-03T01:34:00.000Z', 2, 1)]) }]);
    const R1 = (await run('LB Rows', [{ json: {} }]))[0].json;
    check('a week with an approvable pitch breaks the streak', !R1.stall && R1.alert_rows.length === 0, J(R1.stall));
  });

  await guard('BLB7 pay to list', async () => {
    reset(); const SN = 'BLB7 (orchestrator, Google link-spam policy) a "top 10" list that charges companies to be on it is refused as selling links before any draft (production: dubaitop10.ae passed every draft check)'; begin(SN); const check = mkCheck(SN);
    const { OK } = kits();
    // anonymised from the production row techand.ai -> dubaitop10.ae (ai_source, "Top 10 CRM Implementation Companies in Dubai"); the live page was
    // not fetched (no fetches from this agent): the fixture carries the signals research found on such sites (a priced "get listed" offer, an advertise page)
    const shell = (title, body, foot) => '<html lang="en"><head><title>' + title + '</title></head><body><main><h1>' + title + '</h1>' + body
      + '<ol><li><a href="https://crm-one.example/">CRM One</a></li><li><a href="https://crm-two.example/">CRM Two</a></li><li><a href="https://crm-three.example/">CRM Three</a></li></ol></main><footer>' + (foot || '') + '</footer></body></html>';
    const T10 = 'Top 10 CRM Implementation Companies in Dubai | City Top 10';
    const priced = shell(T10, '<p>Want to see your business here? Get your company listed on this page from AED 1,500 per year.</p>', '<a href="/contact/">Contact</a>');
    const advert = shell(T10, '<p>Our editors review every company before it is added.</p>', '<a href="/advertise-with-us/">Advertise</a> <a href="/contact/">Contact</a>');
    const linkOnly = shell(T10, '<p>Our editors review every company.</p>', '<a href="https://citytop10-example.ae/listing-packages/">See listing packages</a>');
    const newsTop = shell('Top 10 tips to pick a CRM partner in Dubai | Daily News', '<p>Ten tips from local buyers.</p>', '<a href="/advertise-with-us/">Advertise with us</a>');
    const freeDir = shell('Top AI Companies in Pakistan - Reviews 2026', '<p>Verified client reviews.</p>', '<a href="/get-listed">Get Listed</a> <a href="/sponsorship">Sponsorship</a>');
    const blog = '<html><head><title>How we chose our CRM</title></head><body><p>We paid for a featured listing from $299 per month once.</p></body></html>';
    const on = (h, d, path) => OK.paysToList(h, { domain: d, url: 'https://' + d + (path || '/top-10-crm/') });
    check('a priced "get your company listed" offer on the list: refused', /^sells posts or links/.test(on(priced, 'citytop10-example.ae')), on(priced, 'citytop10-example.ae'));
    check('an "Advertise" page linked from a list site (its name says top 10): refused', /^sells posts or links/.test(on(advert, 'citytop10-example.ae')), '');
    check('a link to the list\'s listing packages: refused, whatever the site\'s name', /^sells posts or links/.test(on(linkOnly, 'crm-guide-example.ae')), '');
    check('a news site\'s "top 10 tips" with "Advertise with us" in the footer: not refused (every news site has one)', on(newsTop, 'dailynews-example.ae') === '', on(newsTop, 'dailynews-example.ae'));
    check('a review directory with a free "Get Listed" link (and a sponsorship page, not a list-named site): not refused', on(freeDir, 'reviews-example.co') === '', on(freeDir, 'reviews-example.co'));
    check('a blog post that is not a list: not judged', on(blog, 'someblog-example.com', '/how-we-chose-our-crm/') === '', '');
    check('the reason maps to the sells_links code (a website verdict)', OK.reasonCode(on(priced, 'citytop10-example.ae')) === 'sells_links' && OK.DOMAIN_CODES.has('sells_links'), OK.reasonCode(on(priced, 'citytop10-example.ae')));
    // the whole run: the page is read, the prospect never reaches the writer
    const reqs = [{ site_id: TSID, kind: 'prospect', prospect_domain: 'citytop10-example.ae', type: 'ai_source', url: 'https://citytop10-example.ae/top-10-crm-implementation-companies-in-dubai/', title: T10 }];
    const page = { statusCode: 200, headers: { 'content-type': 'text/html' }, data: priced };
    const { A, by } = await assemble({ plan: tPlan(), prospects: [PRow(TSID, TDOM, { prospect_domain: 'citytop10-example.ae', type: 'ai_source', origin: 'ai_visibility', detail: 'cited for 1 question(s) on 3 engine(s)' })], reqs, pages: [page] });
    const row = by('citytop10-example.ae');
    check('the run refuses it (not_fit, sells_links) and writes no pitch for it', row.status === 'not_fit' && row.reason_code === 'sells_links' && !A.jobs.some(j => j.prospect_domain === 'citytop10-example.ae'), J([row.status, row.reason_code, row.fit_reason]));
  });

  await guard('BLB8 FX-E review fixes', async () => {
    reset(); const SN = 'BLB8 (FX-E, review R-3 R-4 R-7 R-8 R-9 R-16) to-dos skip competitors and farms, template tokens held, edited drafts kept, the person\'s note kept, AI ranking order unchanged'; begin(SN); const check = mkCheck(SN);
    const { DQ, LBV, OK } = kits();
    // R-7: any template token other than exactly {{sender}} is held
    const ctx = { facts: LBV.facts(tPlan()), signer: LBV.signer(tPlan()), brand: 'Tech&', brand_known: true, domain: TDOM, canonical_host: 'www.techand.ai', target_url: TH + '/dynamics-365-crm-uae-2', competitors: [], serp_rivals: [], ai_rivals: [], topics: tPlan().topics, accredited: false };
    const base = PIXXI_SEQ.map((x, k) => ({ step: k, subject: k === 0 ? x.subject : '', body: LBV.migrate(x.body) }));
    const d0 = { type: 'ai_source', to: 'editor@pixxicrm.com', prospect_domain: 'pixxicrm.com', page_url: pixxi.page_url, page_title: pixxi.page_title, evidence: pixxi.evidence };
    const ok0 = DQ.check({ ...d0, steps: base }, ctx);
    const tok = DQ.check({ ...d0, steps: base.map((x, k) => k === 0 ? { ...x, body: x.body.replace(/^Hello,/, 'Hi {{first_name}},') } : x) }, ctx);
    const tok2 = DQ.check({ ...d0, steps: base.map((x, k) => k === 1 ? { ...x, body: x.body + '\n\nP.S. {{company}} readers may like it.' } : x) }, ctx);
    check('R-7: the slot draft passes; "Hi {{first_name}}," and "{{company}}" are held for the person, {{sender}} is not', ok0.ok && !tok.ok && tok.held.some(h => /\{\{first_name\}\}/.test(h)) && !tok2.ok && tok2.held.some(h => /\{\{company\}\}/.test(h)) && !tok.held.some(h => /\{\{sender\}\}/.test(h)), J([ok0.held, tok.held, tok2.held]));
    const prompt = fs.readFileSync(path.join(V5, 'prompts', 'link_outreach.txt'), 'utf8');
    check('R-7: the prompt says no other template field in double curly braces (and writes no literal braces an expression would read)', /never use any other template field in double curly braces/.test(prompt) && !/\{\{\s*(first|company|name)/i.test(prompt), 'prompt');
    // R-8: a bracket-held draft with no stored fingerprint, and one the person edited, are kept; a stored, different key still re-queues
    const held = (d, ck, why) => ORow(TSID, TDOM, { prospect_domain: d, type: 'ai_source', status: 'needs_edit', page_url: 'https://' + d + '/blog/crm-uae', page_title: 'CRM in the UAE', target_url: TH + '/dynamics-365-crm-uae-2',
      fit_reason: why || 'held for your edit: needs you: [Owner: confirm quote]', sequence_json: JSON.stringify(PIXXI_SEQ), contacts_json: contact(d), checks_json: JSON.stringify(ck) });
    const noKey = held('nokey-example.ae', {}), edited = held('edited-example.ae', { facts_key: 'old-key', edited_at: '2026-12-09T10:00:00.000Z' }), changed = held('changed-example.ae', { facts_key: 'old-key' });
    const r8 = await assemble({ plan: tPlan(), stored: [noKey, edited, changed], prospects: [noKey, edited, changed].map(o => PRow(TSID, TDOM, { prospect_domain: o.prospect_domain, type: o.type, origin: 'ai_visibility' })) });
    const keptAs = (d, o) => r8.by(d).status === 'needs_edit' && r8.by(d).sequence_json === o.sequence_json;
    check('R-8: empty facts key = unknown: kept; a draft the person edited: kept; a stored key that differs: re-queued', keptAs('nokey-example.ae', noKey) && keptAs('edited-example.ae', edited) && r8.by('changed-example.ae').status === 'ready' && !r8.by('changed-example.ae').sequence_json, J(r8.A.outreach_rows.map(o => [o.prospect_domain, o.status])));
    // R-3 + R-4: competitor / platform / off-topic refusals and a farm in our own ledger are never to-dos
    const gap = (d, title, why, code) => ORow(DSID, DDOM, { prospect_domain: d, type: 'gap', status: 'not_fit', page_url: '', page_title: title, fit_reason: why, reason_code: code });
    const LISTW = 'a directory or list where companies are listed: add yourself to it instead (see Listings)';
    const stored = [gap('hiredevelopersuae.com', 'Links to competenza.ae, carmatec.com (9 links), not to you', 'a competing provider: their own site (hiredevelopersuae.com/services) offers 3 of your services', 'competitor'),
      gap('bestaiagencies.ae', 'Links to competenza.ae, carmatec.com (9 links), not to you', 'a competing site of yours (bestaiagencies.ae): its own list ranks itself', 'competitor_list'),
      gap('softwarevendors.com', 'Links to competenza.ae, carmatec.com (9 links), not to you', 'off your topics (12% of your topic words)', 'off_topic'),
      gap('saasreviews.io', 'Links to competenza.ae, carmatec.com (9 links), not to you', 'a platform page: a profile on a platform', 'platform'),
      gap('linkfarmdirectory.xyz', 'Links to competenza.ae, carmatec.com (9 links), not to you', LISTW, 'listing'),
      gap('b2bfirms.co', 'Links to competenza.ae, carmatec.com (9 links), not to you', LISTW, 'listing')];
    const ledger = [{ site_id: DSID, domain: DDOM, ref_domain: 'linkfarmdirectory.xyz', link_type: 'spam', status: 'live', from_url: 'https://farm-directory-example.xyz/p/1', to_url: DH + '/', anchor: 'best ai company', kind: 'web' }];
    const r34 = await assemble({ plan: dPlan(), stored, prospects: stored.map(o => PRow(DSID, DDOM, { prospect_domain: o.prospect_domain, type: 'gap', detail: o.page_title, origin: 'dfs', rank: 0, status: 'not_fit' })), ledger });   // judged on an earlier run: not re-read
    const st = (d) => r34.by(d).status;
    check('R-3: competitor, competitor_list, off_topic and platform refusals stay refused (never "claim your free profile")', ['hiredevelopersuae.com', 'bestaiagencies.ae', 'softwarevendors.com', 'saasreviews.io'].every(d => st(d) !== 'todo'), J(r34.A.outreach_rows.map(o => [o.prospect_domain, o.status, o.reason_code])));
    check('R-4: a directory our own ledger labels spam is never a to-do; a clean directory still is', st('linkfarmdirectory.xyz') !== 'todo' && st('b2bfirms.co') === 'todo', J([st('linkfarmdirectory.xyz'), st('b2bfirms.co')]));
    // R-9: the person's own note on a listing is kept as written; an accreditation list is "check / apply", never "create a free profile"
    const L = await assemble({ plan: dPlan({ due: { listings: true } }), stored: [], prospects: [] });
    const unk = (L.A.listing_rows || []).filter(l => l.status === 'unknown');
    const acc = unk.filter(l => ['government', 'industry', 'chamber'].includes(l.category));
    check('R-9: no auto text in note; the step is in why; accreditation / industry / chamber lists say apply, not "create a free profile"', unk.length > 0 && unk.every(l => l.note === '') && acc.every(l => !/create a free profile/i.test(l.why) && /apply/i.test(l.why)) && unk.filter(l => !acc.includes(l)).every(l => /Check and claim: open /.test(l.why)), J([unk.length, acc.map(l => [l.listing_id, l.why])]));
    // R-16: AI ranking's own placements (origin ai_rank) keep their order: no AI-cited boost
    check('R-16 kit: the boost exists for AI origins (so the exclusion matters)', OK.aiBoost('ai_rank', 'AI cites this review 14x') > 1, '');
    const air = (d, score, detail) => ({ row: ORow(TSID, TDOM, { prospect_domain: d, type: 'resource', status: 'ready', target_url: TH + '/', contacts_json: contact(d), score, fit: 0.5 }), pr: PRow(TSID, TDOM, { prospect_domain: d, type: 'resource', origin: 'ai_rank', detail }) });
    const a1 = air('air-high-example.ae', 50, 'AI ranking placement for "crm uae"'), a2 = air('air-cited-example.ae', 40, 'AI cites this review 14x');
    const r16 = await assemble({ plan: tPlan({ budget: 1 }), stored: [a1.row, a2.row], prospects: [a1.pr, a2.pr] });
    check('R-16: the higher-scored AI ranking placement goes first, the citation count does not reorder them', r16.A.jobs.length === 1 && r16.A.jobs[0].prospect_domain === 'air-high-example.ae', J(r16.A.jobs.map(j => j.prospect_domain)));
    // orchestrator (with the app's to-do buttons): a to-do the client did stays done; a declined one never comes back as a to-do
    const LISTW2 = 'a directory or list where companies are listed: add yourself to it instead (see Listings)';
    const doneRow = ORow(DSID, DDOM, { prospect_domain: 'b2bvendors.co', type: 'gap', status: 'done', reason_code: 'gap_listing', page_title: 'Links to competenza.ae, carmatec.com (9 links), not to you', fit_reason: 'Claim or submit your free profile.' });
    const declRow = ORow(DSID, DDOM, { prospect_domain: 'itfirms.co', type: 'gap', status: 'not_fit', reason_code: 'client_declined', page_title: 'Links to competenza.ae, carmatec.com (9 links), not to you', fit_reason: 'not a fit (marked in the app)' });
    const lstRow = ORow(DSID, DDOM, { prospect_domain: 'saasfirms.co', type: 'ai_source', status: 'not_fit', reason_code: 'client_declined', fit_reason: LISTW2 });
    const rd = await assemble({ plan: dPlan(), stored: [doneRow, declRow, lstRow], prospects: [doneRow, declRow, lstRow].map(o => PRow(DSID, DDOM, { prospect_domain: o.prospect_domain, type: o.type, detail: o.page_title, origin: 'dfs', rank: 0 })) });
    const fin = (d) => { const n = rd.A.outreach_rows.find(o => o.prospect_domain === d); return n ? n.status : 'kept'; };
    check('done stays done: a later run never re-qualifies it or turns it back into a to-do', ['kept', 'done'].includes(fin('b2bvendors.co')), J(rd.A.outreach_rows.filter(o => o.prospect_domain === 'b2bvendors.co')));
    check('"Not for us" (client_declined) is never re-created as a to-do or re-opened', ['kept', 'not_fit'].includes(fin('itfirms.co')) && ['kept', 'not_fit'].includes(fin('saasfirms.co')) && !rd.A.outreach_rows.some(o => ['itfirms.co', 'saasfirms.co'].includes(o.prospect_domain) && o.reason_code !== 'client_declined'), J(rd.A.outreach_rows.filter(o => ['itfirms.co', 'saasfirms.co'].includes(o.prospect_domain))));
    const LBF = new Function(fs.readFileSync(path.join(V5, 'code', '_lb_funnel.js'), 'utf8') + '\nreturn LBF;')();
    const fz = LBF.count([{ prospect_domain: 'b2bvendors.co', type: 'gap', status: 'done', checks_json: '{}' }], [], []);
    check('the funnel counts a done to-do as pitch_ready and contacted (the step was taken)', fz.total.pitch_ready === 1 && fz.total.contacted === 1 && fz.total.replied === 0, J(fz.total));
  });
};
