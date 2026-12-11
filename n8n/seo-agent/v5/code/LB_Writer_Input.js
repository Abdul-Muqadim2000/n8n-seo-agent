/*__JOB_TITLE__*/
/*__LB_VOICE__*/
// One writer job per site with this week's best ready prospects: what the e-mails may say (business profile facts, our page and its title,
// the link text to ask for) and what each one is about (their page, the evidence to quote, the angle, the contact, the deadline).
const sites = $('LB Assemble').all().map(i => i.json).filter(s => !s.skip);
const plans = $('LB Plan').all().map(i => i.json).filter(p => !p.nothing_to_do);
const parse = (t, d) => { try { return JSON.parse(t || ''); } catch (e) { return d; } };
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
  const facts = LBV.facts(p);
  const signer = LBV.signer(p);
  out.push({ json: { site_id: s.site_id, domain: s.domain, business, facts, signer, facts_key: LBV.factsKey(p), home: p.home,
    jobs: s.jobs.map((j, i) => { const ck = parse(j.checks_json, {}) || {}; const c = (parse(j.contacts_json, []) || [])[0] || {};
      return { n: i + 1, prospect_domain: j.prospect_domain, type: j.type, angle: ck.angle === 'broken' || j.type === 'broken' ? 'broken' : ck.angle === 'lost_moved' ? 'lost_moved' : j.type, page_url: j.page_url, page_title: j.page_title, evidence: j.evidence,
        heads: Array.isArray(ck.heads) ? ck.heads.slice(0, 12) : [], dead: ck.dead || null, competitors_named: ck.competitors_named || [], contact: ck.reply_by === 'bluesky' ? 'a reply to their post on Bluesky (copied by hand)' : c.kind ? c.kind + (c.own ? ' on their site' : '') : 'contact form', to: c.email || '', deadline: j.deadline || '', reply_by: ck.reply_by || '',   /* R3-P5 (item 7) */
        target_url: j.target_url, target_title: titleOf(j.target_url), anchor_hint: (j.anchor_hint === 'title' && !titleOf(j.target_url)) ? 'brand' : j.anchor_hint,
        // CR17-E (195): the link text itself (LB Assemble's OK.anchorText; a row stored before it had none: the business name, or the bare address)
        anchor_text: String(j.anchor_text || '') || (j.anchor_hint === 'as before' ? '' : (p.brand_known ? p.brand : String(j.target_url || p.home || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))) }; }) } });
}
return out.length ? out : [{ json: { skip: true } }];
