// ---- LBB: brand links, the business profile gate and expert requests (backlinks round 3, 2026-12-11, package P5: items 7 + 11) ----
// Link Builder-only kit (inlined by build_monitors.py at the LB_BRAND marker; never in the main workflow, contract 5 / round-3 rules).
//  - profileProblems(profile): the engine twin of the app's profileLocationProblems (app/shared/src/profile.ts, TR28-D H19): the city, the
//    region and the phone of the business profile must point to the address's country. devaicon.com held city Sharjah, country PK and a
//    +971 phone: while that lasts no bio is offered for copying and no pitch that signs with the profile is written. The city / region are
//    read with the fit gate's own gazetteer (fitPlaces, _fit_gate.js inlined before this kit), the phone by its calling code. Unknown places
//    and local numbers (no + / 00) are never judged, exactly as in the app.
//  - deadlineDate(text, posted, now): a journalist request's deadline as a date (YYYY-MM-DD), '' when it cannot be read; expired(date, now).
//  - pressTopics(saved, services, topics): the topic watch list for journalist requests (the site's saved list, else its services / topics).
//  - namedAt(rows, site_id, at, dir): the AI visibility "Named" share (seo_ai_visibility.mention_rate, a percent) at or before a date
//    (dir 'before') or the first reading on or after it ('after').
//  - recheck(row, reading): what our own reading of a profile the person marked listed / submitted says (linked with its rel, still listed,
//    or the platform blocks checks), for the Link Builder's every-run brand link check.
const LBB = (() => {
  const S = (v) => String(v == null ? '' : v);
  const DIAL = { US: '1', CA: '1', GB: '44', AU: '61', NZ: '64', IE: '353', PK: '92', IN: '91', AE: '971', SA: '966', SG: '65', ZA: '27', DE: '49', FR: '33',
    ES: '34', IT: '39', NL: '31', BR: '55', MX: '52', QA: '974', OM: '968', BH: '973', KW: '965', EG: '20', JO: '962', LB: '961' };
  const NAMES = { US: 'United States', CA: 'Canada', GB: 'United Kingdom', AU: 'Australia', NZ: 'New Zealand', IE: 'Ireland', PK: 'Pakistan', IN: 'India', AE: 'United Arab Emirates',
    SA: 'Saudi Arabia', SG: 'Singapore', ZA: 'South Africa', DE: 'Germany', FR: 'France', ES: 'Spain', IT: 'Italy', NL: 'Netherlands', BR: 'Brazil', MX: 'Mexico', QA: 'Qatar', OM: 'Oman',
    BH: 'Bahrain', KW: 'Kuwait', EG: 'Egypt', JO: 'Jordan', LB: 'Lebanon' };
  const nameOf = (iso) => { const i = S(iso).toUpperCase(); if (NAMES[i]) return NAMES[i];
    try { const e = Object.entries(typeof COUNTRIES === 'object' ? COUNTRIES : {}).find(([, c]) => S(c.iso).toUpperCase() === i); if (e) return e[0]; } catch (e) {} return i; };
  const isoOf = (v) => { const t = S(v).trim(); if (!t) return ''; if (/^[a-z]{2}$/i.test(t)) return t.toUpperCase();
    if (NAMES) { const hit = Object.entries(NAMES).find(([, n]) => n.toLowerCase() === t.toLowerCase()); if (hit) return hit[0]; }
    try { const c = (typeof COUNTRIES === 'object' ? COUNTRIES : {})[Object.keys(COUNTRIES).find(k => k.toLowerCase() === t.toLowerCase())]; if (c && c.iso) return S(c.iso).toUpperCase(); } catch (e) {} return ''; };
  const phoneCountries = (phone) => { const m = /^\s*(?:\+|00)\s*([\d\s().-]+)/.exec(S(phone)); if (!m) return [];
    const digits = m[1].replace(/\D/g, ''); for (let n = 3; n >= 1; n--) { const code = digits.slice(0, n); const isos = Object.keys(DIAL).filter(k => DIAL[k] === code); if (isos.length) return isos; } return []; };
  const placeCountries = (name) => { const t = S(name).trim(); if (!t || typeof fitPlaces !== 'function') return [];
    return [...new Set(fitPlaces(t).filter(p => !p.region).flatMap(p => p.iso))]; };
  const ONE = 'The business profile is one office: use the city, country and phone of the same place (a second office goes in the areas you serve).';
  // p: a seo_profiles row (city, region, country_code, phone) -> [{ field, message }] (the app's wording, one per mixed field)
  const profileProblems = (p) => { const x = p || {}; const out = [];
    const city = S(x.city).trim(), region = S(x.region).trim(); const cityIsos = placeCountries(city), regionIsos = placeCountries(region);
    const set = isoOf(x.country_code || x.country); const home = set || (cityIsos.length === 1 ? cityIsos[0] : '');
    if (set && cityIsos.length && !cityIsos.includes(set)) out.push({ field: 'city', message: city + ' is in ' + nameOf(cityIsos[0]) + ', not ' + nameOf(set) + '. ' + ONE });
    if (home && regionIsos.length && !regionIsos.includes(home)) out.push({ field: 'region', message: region + ' is in ' + nameOf(regionIsos[0]) + ', not ' + nameOf(home) + '. ' + ONE });
    const ph = phoneCountries(x.phone); if (home && ph.length && !ph.includes(home)) out.push({ field: 'phone', message: 'This is a ' + nameOf(ph[0]) + ' number, and the address is in ' + nameOf(home) + '. ' + ONE });
    return out; };
  const PROFILE_STEP = 'Fix your business profile first: the city, the country and the phone must be one office. Brand link texts, listings that show your address and pitches that quote it wait until it agrees with itself.';
  // R3-P5 (rules, narrowed 2026-12-12): the hold covers only what COPIES the profile. usesProfile(text, profile) names the part of the profile a
  // pitch text carries (the street, the city or the country, or the phone; '' = none): only such a pitch waits. Other pitches sign with the
  // mailbox sender (contract 1) and go on. needsProfile(listing): a listing that shows the business address or phone (a local listing).
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const usesProfile = (text, p) => { const t = S(text), x = p || {}; if (!t.trim()) return '';
    const digits = S(x.phone).replace(/\D/g, ''); if (digits.length >= 7 && t.replace(/\D/g, '').includes(digits.slice(-7))) return 'phone';
    const street = S(x.street_address || x.street).trim(); if (street.length >= 6 && t.toLowerCase().includes(street.toLowerCase())) return 'address';
    const word = (w) => { const v = S(w).trim(); return v.length >= 3 && new RegExp('(^|[^\\p{L}])' + esc(v) + '($|[^\\p{L}])', 'iu').test(t); };
    if (word(x.city)) return 'city'; const iso = isoOf(x.country_code || x.country); if (iso && word(nameOf(iso))) return 'country';
    return ''; };
  const needsProfile = (l) => { const x = l || {}; return S(x.cat || x.category) === 'local' || (Array.isArray(x.kinds) && x.kinds.includes('local')); };
  const PITCH_HELD = 'it shows your business address, city, country or phone, and your business profile disagrees with itself: fix your business profile first';

  // ---- deadlines ----
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  const DOW = { sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6 };
  const ymd = (d) => d.toISOString().slice(0, 10);
  const day0 = (iso) => { const t = Date.parse(S(iso)); const d = new Date(Number.isFinite(t) ? t : Date.now()); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); };
  const plus = (d, n) => new Date(d.getTime() + n * 864e5);
  const valid = (y, m, dd) => { const d = new Date(Date.UTC(y, m, dd)); return d.getUTCMonth() === m && d.getUTCDate() === dd ? d : null; };
  // the phrase after "deadline" (or "by" / "due" / "needed by"), then a date in it. A date with no year takes the posting year, or the next
  // year when that would put it more than 7 days before the post (a request posted on 28 December for "5 January").
  const WHEN = '(?:today|tonight|tomorrow|asap|eod|end of (?:the )?day|cob|noon|midday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\\b|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?[a-z]{3,9}|[a-z]{3,9}\\.?\\s+\\d{1,2}\\b|\\d{1,2}[\\/.]\\d{1,2}|20\\d\\d-\\d{1,2}-\\d{1,2})';
  const DATEISH = /\d|today|tonight|tomorrow|asap|eod|end of (?:the )?day|cob|noon|midday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b/i;
  const deadlineText = (t) => { const s = S(t);
    for (const m of s.matchAll(/(?:deadline|due(?: date| by| on)?|needed by|need(?:ed)? (?:it|this|these|responses?|answers?|comments?|quotes?) by|(?:responses?|replies|answers?|quotes?|comments?) by)\s*(?:is|:|-|\u2014)?\s*(?=([^\n]{2,60}))/gi))   // a look-ahead: a later 'Deadline 20 Oct' inside the read of an earlier 'deadline' is still seen
      { const c = m[1].replace(/[.;,]\s.*$/, '').trim(); if (DATEISH.test(c)) return c.slice(0, 60); }   // the sentence after the word, not the next one ('the Peppol deadline means ... Deadline 20 Oct.')
    const b = s.match(new RegExp('\\bby\\s+(' + WHEN + '[^\\n.;]{0,30})', 'i')); if (b) return b[1].trim().slice(0, 60);
    return ''; };
  const deadlineDate = (text, posted, now) => {
    const raw = deadlineText(text); if (!raw) return '';
    const base = day0(posted || now); const t = raw.toLowerCase();
    let m = t.match(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/); if (m) { const d = valid(+m[1], +m[2] - 1, +m[3]); return d ? ymd(d) : ''; }
    const withYear = (y0, mo, dd, hasYear) => { let d = valid(y0, mo, dd); if (!d) return '';
      if (!hasYear && d.getTime() < base.getTime() - 7 * 864e5) d = valid(y0 + 1, mo, dd) || d;   /* a request is not posted with a deadline long gone: a date with no year more than a week before the post is next year's */ return ymd(d); };
    const by = base.getUTCFullYear();
    // 15 Dec / 15th December 2026 / Dec 15 / December 15th, 2026
    m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?\s+([a-z]{3,9})\.?(?:,?\s+(20\d\d))?\b/);
    if (m && MON[m[2].slice(0, 3)] !== undefined) return withYear(m[3] ? +m[3] : by, MON[m[2].slice(0, 3)], +m[1], !!m[3]);
    m = t.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d\d))?\b/);
    if (m && MON[m[1].slice(0, 3)] !== undefined) return withYear(m[3] ? +m[3] : by, MON[m[1].slice(0, 3)], +m[2], !!m[3]);
    // 15/12, 15.12.2026, 12/15 (day first unless the first number cannot be a month day pair that way: #journorequest is mostly UK)
    m = t.match(/\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](20\d\d|\d\d))?\b/);
    if (m) { let a = +m[1], b = +m[2]; const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : by; let dd = a, mo = b; if (b > 12 && a <= 12) { dd = b; mo = a; }
      if (mo >= 1 && mo <= 12) return withYear(y, mo - 1, dd, !!m[3]); }
    if (/\b(today|tonight|eod|end of (?:the )?day|cob|noon|midday)\b/.test(t)) return ymd(base);
    if (/\btomorrow\b/.test(t)) return ymd(plus(base, 1));
    if (/\basap\b/.test(t)) return ymd(plus(base, 1));
    m = t.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\b/);
    if (m && DOW[m[1]] !== undefined) { const want = DOW[m[1]]; const n = (want - base.getUTCDay() + 7) % 7; return ymd(plus(base, n)); }
    return ''; };
  const expired = (date, now) => !!date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date < ymd(day0(now));
  const daysLeft = (date, now) => /^\d{4}-\d{2}-\d{2}$/.test(S(date)) ? Math.round((Date.parse(date + 'T00:00:00Z') - day0(now).getTime()) / 864e5) : null;

  // ---- the topic watch list for journalist requests ----
  // saved: what the person keeps in the website's link settings (a list or a JSON / comma text); else the site's services and topics, with
  // the market's country words kept as their own topic ("UAE" for a UAE business: requests often name the market, not the service)
  const STOPW = /^(services?|solutions?|company|companies|agency|the|and|for|best|top|in|of|to|a|an|near|me|consulting|development)$/i;
  const pressTopics = (saved, services, topics, country) => {
    let list = Array.isArray(saved) ? saved : (() => { const t = S(saved).trim(); if (!t) return []; try { const j = JSON.parse(t); if (Array.isArray(j)) return j; } catch (e) {} return t.split(/[,;\n]+/); })();
    list = list.map(x => S(x).trim().toLowerCase()).filter(Boolean);
    if (list.length) return [...new Set(list)].slice(0, 8);
    const out = [];
    for (const x of [...(services || []), ...(topics || [])]) { const w = S(x).toLowerCase().split(/\s+/).filter(t => t.length > 1 && !STOPW.test(t) && !/^(uae|dubai|pakistan|ksa|saudi|lahore|karachi|abu|dhabi|sharjah)$/.test(t));
      const k = w.slice(0, 2).join(' '); if (k && !out.includes(k)) out.push(k); if (out.length >= 5) break; }
    const c = S(country).trim(); const cw = /united arab emirates|^uae$/i.test(c) ? 'uae' : /saudi/i.test(c) ? 'saudi arabia' : c.toLowerCase();
    if (cw && !out.includes(cw)) out.push(cw);
    return out.slice(0, 6); };

  // ---- AI visibility "Named" share (percent) ----
  const namedAt = (rows, sid, at, dir) => { const t = S(at); if (!t) return null;
    const mine = (rows || []).filter(r => r && r.site_id === sid && r.checked_at && r.mention_rate !== '' && r.mention_rate != null && Number.isFinite(Number(r.mention_rate)) && S(r.run_kind) !== 'pulse')
      .sort((a, b) => S(a.checked_at).localeCompare(S(b.checked_at)));
    const hit = dir === 'after' ? mine.find(r => S(r.checked_at) >= t) : mine.filter(r => S(r.checked_at) <= t).pop();
    return hit ? { rate: Math.round(10 * Number(hit.mention_rate)) / 10, at: S(hit.checked_at) } : null; };
  const AFTER_DAYS = 28;

  // ---- our own reading of a profile the person marked listed / submitted ----
  // reading: { blocked, status, links_us, rel, gone }; old: the stored listing row. Returns { status, rel, evidence, linked_now }
  const recheck = (old, reading) => { const o = old || {}; const r = reading || {}; const was = S(o.status);
    if (r.blocked) return { status: was, rel: S(o.rel), evidence: 'the platform blocks automatic checks' + (r.status ? ' (HTTP ' + r.status + ')' : '') + ': open your profile to check the link yourself', linked_now: false };
    if (r.links_us) return { status: 'linked', rel: S(r.rel || 'follow'), evidence: 'your profile links to your website (checked by us)', linked_now: was !== 'linked' };
    if (r.gone) return { status: was === 'linked' ? 'listed' : was, rel: '', evidence: 'the profile address answered ' + (r.status || 'nothing') + ': check that it is right', linked_now: false };
    return { status: was === 'linked' ? 'listed' : was, rel: '', evidence: 'we read your profile and found no link to your website: add your website address to it', linked_now: false }; };
  // ---- R3-4 (review of round 3, 2026-12-12): the profile address a person typed is fetched by the engine, so it is refused BEFORE any
  // request unless it is a public web address: no IP literal (v4, v6, decimal / hex forms), no localhost / private / link-local / .internal /
  // .local / single-label host, no user name or password, no port other than 80 / 443. The app's safe-fetcher rules, parsed with a regex
  // (the n8n Code sandbox has no URL constructor). '' = fine; else the plain "why" the listing shows, and nothing is fetched.
  const urlWhy = (what) => 'we do not open this profile address: ' + what + '. Enter the public address of your profile on the platform, starting with https://';
  const profileUrlProblem = (u) => { const s = S(u).trim();
    const m = /^https?:\/\/([^\/?#]*)/i.exec(s); if (!m || /[\s\\]/.test(s)) return urlWhy('it is not a web address');
    const auth = m[1];
    if (auth.includes('@')) return urlWhy('it carries a user name or password');
    if (/^\[/.test(auth) || (auth.match(/:/g) || []).length > 1) return urlWhy('it is a numeric (IP) address, not a website name');
    const hp = /^([^:]*)(?::(\d*))?$/.exec(auth); if (!hp) return urlWhy('it is not a web address');
    const host = S(hp[1]).toLowerCase().replace(/\.$/, ''); const port = S(hp[2]);
    if (port && !['80', '443'].includes(String(Number(port)))) return urlWhy('it uses port ' + port + ', and only normal web addresses are read');
    if (!host || /%/.test(host)) return urlWhy('it is not a web address');
    const labels = host.split('.');
    if (labels.every(l => /^(0x[0-9a-f]*|\d+)$/i.test(l))) return urlWhy('it is a numeric (IP) address, not a website name');
    if (labels.length < 2 || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa|in-addr\.arpa|ip6\.arpa)$/.test(host)) return urlWhy('it points to a private or local address, not a public web page');
    if (!labels.every(l => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)) || !/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(labels[labels.length - 1])) return urlWhy('it is not a public web address');
    return ''; };
  // ---- R3-18 (review of round 3): a profile the person gave us is read once a month, not every run (also the fetch surface of R3-4). Due
  // when we never read it, when it was marked listed / submitted after our last reading (the next run reads it), or 30+ days after that
  // reading. `checked_at` is the row's last reading by us (the monthly checklist reads every marked profile too, and dates the row).
  const RECHECK_DAYS = 30;
  const recheckDue = (row, now) => { const o = row || {}; const t = (now instanceof Date ? now : new Date(now || Date.now())).getTime();
    const chk = Date.parse(S(o.checked_at)); if (!Number.isFinite(chk)) return true;
    if ([o.listed_at, o.submitted_at].map(x => Date.parse(S(x))).some(x => Number.isFinite(x) && x > chk)) return true;
    return (t - chk) / 864e5 >= RECHECK_DAYS - 0.5; };
  return { profileProblems, PROFILE_STEP, usesProfile, needsProfile, PITCH_HELD, deadlineText, deadlineDate, expired, daysLeft, pressTopics, namedAt, AFTER_DAYS, recheck, phoneCountries, placeCountries, profileUrlProblem, recheckDue, RECHECK_DAYS };
})();
