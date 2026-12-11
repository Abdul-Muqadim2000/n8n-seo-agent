// ---- JOBT: a placeholder author job title is no job title (F-29, production review 2026-11-12; build section 189) ----
// An author job title of "User" was accepted and printed on every byline ("Name, User"), in the Person schema and in the author box. The
// web app now refuses such a title; profile rows stored before that still carry it, so every engine node that PRINTS a job title reads it
// through JOBT.real: a placeholder is '' (the line is left out), never printed. The placeholders are only these words, whole, case and
// spacing aside: "User", "N/A", "-", "none", "test", "job title", "title" ("Owner", "Administrator", "Tester" are real titles). The content
// readiness rule (_readiness.js, word for word app/shared/src/readiness.ts) is not changed. Inlined by build_v4.py / build_monitors.py
// (marker JOB_TITLE in a block comment). Pure.
const JOBT = (() => {
  const LIST = ['user', 'n/a', '-', 'none', 'test', 'job title', 'title'];
  const SET = new Set(LIST);
  const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
  /** true for a job title that is not one; an empty title is missing, not a placeholder */
  const isPlaceholder = (v) => SET.has(norm(v));
  /** the job title to print: '' for a placeholder, else the title with its spacing collapsed */
  const real = (v) => (isPlaceholder(v) ? '' : String(v == null ? '' : v).replace(/\s+/g, ' ').trim());
  return { isPlaceholder, real, LIST };
})();
// ---- LBV: what a pitch may say and who signs it (the Link Builder's voice; BL-B 2026-12-10, contract 1 "SENDER SLOT") ----
// One copy for LB Writer Input (the writer's facts and signature) and LB Rows (stored held drafts re-checked under today's rules), so the
// re-check uses exactly the facts and the signature a new draft would get. Inlined by build_monitors.py (marker LB_VOICE in a block comment).
// Needs JOBT (_job_title.js) inlined before it.
// The signature: a pitch is signed by a PERSON. When the business profile names no person (an author that is the business, the domain, a
// team or a placeholder), the engine signs with the literal slot {{sender}} ("{{sender}}, Devaicon"): the web app fills it from the chosen
// mailbox's own name before its send-time gate, and both draft gates treat {{sender}} as a slot, not a bracket. "[Your name]" (the old
// signature) held every pitch of four weeks in production (12 of 12): the sender is the mailbox, not the profile.
const LBV = (() => {
  const SENDER = '{{sender}}';
  const LEGACY = '[Your name]';
  const nrm = (x) => String(x || '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9&]+/g, ' ').trim();
  const business = (p) => (p && p.brand_known ? p.brand : '[Confirm: the business name]');
  // p: the LB Plan item of the site
  const facts = (p) => { const x = p || {}; const pr = x.profile || {}; const b = business(x);
    return ['Business: ' + b + ' (' + x.domain + ')' + (pr.business_type ? ', ' + pr.business_type : ''), (x.topics || []).length ? 'Topics: ' + x.topics.join(', ') : '',
      (x.services || []).length ? 'What it sells: ' + x.services.slice(0, 30).join(', ') : '',   // TR28-D H16: the first 8 left out devaicon's Open edX services
      pr.city || pr.country_code ? 'Based in: ' + [pr.city, pr.region, pr.country_code].filter(Boolean).join(', ') : '',
      x.accreditation ? 'Accreditation on file: ' + x.accreditation : '',   // nothing on file -> the word does not appear at all: the draft gate checks every claim against these facts
      x.brand_known ? '' : 'The business name is not on file: write [Confirm: the business name], never the website address',
      (x.competitors || []).length ? 'Competitors (never praise or attack them): ' + x.competitors.join(', ') : ''].filter(Boolean).join('\n'); };
  // CR17-E (section 195): a name that is the business, the domain or a team / department is not a person
  const person = (p) => { const x = p || {}; const pr = x.profile || {}; const a = String(pr.author_name || '').trim(); if (!a) return '';
    let rest = ' ' + nrm(a) + ' '; for (const b of [x.brand_known ? x.brand : '', x.domain, String(x.domain || '').split('.')[0]]) { const nb = nrm(b); if (nb) rest = rest.split(' ' + nb + ' ').join(' '); }
    rest = rest.replace(/\b(team|teams|technical|tech|support|sales|marketing|admin|administrator|staff|company|group|office|department|dept|editorial|content|the|and|of|ltd|llc|inc|fze|fzco|fz|llp|pvt|private|limited|co|corp|user|owner|info|contact)\b/g, ' ').trim();
    return rest && nrm(a) !== nrm(business(x)) ? a : ''; };
  const signer = (p) => { const x = p || {}; const pr = x.profile || {}; const who = person(x);
    return who ? who + (JOBT.real(pr.author_job_title) ? ', ' + JOBT.real(pr.author_job_title) : '') + ', ' + business(x) : SENDER + ', ' + business(x); };
  // a stored draft signed with the old "[Your name]" gets the slot (exact text only; nothing else in the draft changes)
  const migrate = (t) => String(t == null ? '' : t).split(LEGACY).join(SENDER);
  // the holds a stored needs_edit row carries ("held for your edit: needs you: [Your name]; needs you: [Owner: …]")
  const holdsOf = (fitReason) => String(fitReason || '').replace(/^held for your edit:\s*/i, '').split(/;\s+/).map(s => s.trim()).filter(Boolean);
  const senderHold = (h) => /^needs you:\s*\[\s*your name\s*\]$/i.test(String(h || '').trim());
  const bracketHold = (h) => /^needs you:\s*\[/i.test(String(h || '').trim());
  // the fingerprint of what a draft may say: when it changes (the profile or the facts were edited), a draft held only for brackets is
  // written again from the new facts
  const factsKey = (p) => { const s = facts(p) + '|' + signer(p); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  return { SENDER, LEGACY, business, facts, person, signer, migrate, holdsOf, senderHold, bracketHold, factsKey };
})();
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
