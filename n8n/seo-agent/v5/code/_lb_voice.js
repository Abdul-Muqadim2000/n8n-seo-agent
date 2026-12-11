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
