/*__JOB_TITLE__*/
/*__LB_VOICE__*/
/*__LINK_ASSETS__*/
// One writer job per site with this week's best ready prospects: what the e-mails may say (business profile facts, our page and its title,
// the link text to ask for) and what each one is about (their page, the evidence to quote, the angle, the contact, the deadline).
const sites = $('LB Assemble').all().map(i => i.json).filter(s => !s.skip);
const plans = $('LB Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const parse = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
// R3-P6 (contract 10, items 6 and 8): a pitch of type data_report / tool quotes the site's approved, published link asset (seo_data_reports):
// the report's one number for this prospect (LA.assetFor) or the free tool's name. The number joins the facts, so the draft gate passes it.
const assetRows = (() => { try { return $('Load Data Reports (LB)').all().map(i => i.json).filter(r => r && r.site_id); } catch (e) { return []; } })();
const out = [];
for (const s of sites) {
  if (!s.jobs.length) continue;
  const p = plans.find(x => x.site_id === s.site_id) || {}; const pr = p.profile || {};
  // R93 (2026-10-16): the page's own title, matched host-agnostically (the stored pitch rows mix www and the bare host). A page whose title
  // is not on record is offered with the brand as link text — never a keyword (LB Plan no longer puts a search query in `title`).
  const pk = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const titleOf = (u) => ((p.pages || []).find(x => pk(x.url) === pk(u)) || {}).title || '';
  // D13: the business name comes from the site model (LB Plan), never from the domain label; with no name on file the e-mails carry a bracket
  // the owner fills in, and the draft gate holds them until then. The facts and the signature come from LBV (_lb_voice.js), the one copy LB
  // Rows uses too when it re-checks a stored held draft. BL-B (contract 1, SENDER SLOT): with no person on the profile the pitch is signed
  // "{{sender}}, <business>"; the app fills {{sender}} from the chosen mailbox (CR17-E: never the company twice, never a team).
  const business = LBV.business(p);
  const assets = new Map(s.jobs.map(j => [j.prospect_domain + '|' + j.type, LA.assetFor({ ...j, site_id: s.site_id }, assetRows)]).filter(([, a]) => a));
  const facts = LBV.facts(p) + [...assets.values()].map(a => a.kind === 'tool' ? '\nOur free tool: ' + a.name + ' (' + a.url + ')' : '\nOur report "' + a.title + '" (' + a.url + '): ' + a.says + ': ' + a.figure).filter((x, i, A) => A.indexOf(x) === i).join('');
  const signer = LBV.signer(p);
  out.push({ json: { site_id: s.site_id, domain: s.domain, business, facts, signer, facts_key: LBV.factsKey(p), home: p.home,
    jobs: s.jobs.map((j, i) => { const ck = parse(j.checks_json, {}) || {}; const c = (parse(j.contacts_json, []) || [])[0] || {};
      const asset = assets.get(j.prospect_domain + '|' + j.type) || null;
      return { n: i + 1, prospect_domain: j.prospect_domain, type: j.type, ...(asset ? { asset } : {}), angle: ck.angle === 'broken' || j.type === 'broken' ? 'broken' : ck.angle === 'lost_moved' ? 'lost_moved' : j.type, page_url: j.page_url, page_title: j.page_title, evidence: j.evidence,
        heads: Array.isArray(ck.heads) ? ck.heads.slice(0, 12) : [], dead: ck.dead || null, competitors_named: ck.competitors_named || [], contact: ck.reply_by === 'bluesky' ? 'a reply to their post on Bluesky (copied by hand)' : c.kind ? c.kind + (c.own ? ' on their site' : '') : 'contact form', to: c.email || '', deadline: j.deadline || '', reply_by: ck.reply_by || '',   /* R3-P5 (item 7) */
        target_url: j.target_url, target_title: titleOf(j.target_url), anchor_hint: (j.anchor_hint === 'title' && !titleOf(j.target_url)) ? 'brand' : j.anchor_hint,
        // CR17-E (195): the link text itself (LB Assemble's OK.anchorText; a row stored before it had none: the business name, or the bare address)
        anchor_text: String(j.anchor_text || '') || (j.anchor_hint === 'as before' ? '' : (p.brand_known ? p.brand : String(j.target_url || p.home || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))) }; }) } });
}
return out.length ? out : [{ json: { skip: true } }];
