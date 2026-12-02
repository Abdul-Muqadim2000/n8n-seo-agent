// ---- CR1201-CLAIM (client report 2026-12-01, devaicon.com issues 2 and 4): ONE judge of a claim an AI answer makes about the client (AIC) ----
// The Answer Analyst (Claude) lists claims about the business that "contradict the facts". Production 2026-11-27 (execution 19149): it called
// "Devaicon offers Open edX services" wrong because "Services listed do not include Open edX" (a missing fact is unknown, never wrong: its own
// prompt says so), and nothing deterministic read its list. A claim stored once was never judged again against the facts the client keeps
// current, and "18+ years, 550+ projects" (read by the AI on the client's own website, since corrected) had no way to end. This kit is the one
// rule, pure (no network, no n8n globals; inlined by build_monitors.py into Apply Analysis and AI Metrics, and written for the app as
// app/shared/src/ai-claims.generated.js):
//   sheet     the fact sheet a claim is judged against: services (declared first), topics, the business facts line by line, the profile, page titles;
//   judge     absence (the "correct" text only says the facts do not list it: NOT wrong), supported (the claim says the business offers / is X and
//             X's words are one item of the sheet: NOT wrong), contradiction (a concrete fact on file differs: wrong, kept), unsure (no concrete
//             differing fact quoted: not shown). Conservative: a claim is kept only when its "correct" quotes a fact that differs;
//   markers   the distinctive words of a kept claim a website can carry ("18+ years", "550+ projects", a phone, "based in Dubai"), and `found`
//             reads a page's visible text for them (the app checks the client's own pages: is the old text still there?);
//   nextAsk   when the same engine is asked the same question again (weekly, or the monthly brand question / monthly engine).
// Accuracy set: harness/accuracy/ai_claims.json (labelled real and realistic claims; the build and the app's parity test run it).
const AIC = (() => {
  const S = (v) => (v == null ? '' : String(v));
  const ARROW = /\s*(?:→|->|=>)\s*/;
  const lower = (s) => S(s).toLowerCase().replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&lsquo;|[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, ' ');
  const STOP = new Set(('a an the and or of in on at to for with by from as is are was were be been it its this that these those our your their his her we you they '
    + 'has have had do does did can will would should may might also than then into over about across including include includes such via per more most very '
    + 'which who whom what when where while there here all any both each few other some only own same so too just not no nor').split(' '));
  // words that say nothing about WHAT is offered: "Open edX services" is about "open edx"
  const GENERIC = new Set(('service services solution solutions company companies provider providers business businesses offer offers offering offerings provide provides '
    + 'providing deliver delivers delivering platform platforms firm agency partner partners organisation organization organisations organizations client clients customer '
    + 'customers team teams expertise expert experts specialist specialists range full comprehensive end wide various leading trusted global industry industries based '
    + 'professional professionals consulting consultancy support work works working help helps building build builds develop develops development offered including').split(' '));
  const stem = (w) => (w.length > 4 && /ies$/.test(w) ? w.slice(0, -3) + 'y' : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  const tokens = (s) => lower(s).replace(/(\d),(\d{3})/g, '$1$2').match(/[a-z0-9]+(?:\.[0-9]+)?/g) || [];
  const brandSet = (names) => new Set((names || []).flatMap((n) => tokens(n)).filter((t) => t.length > 2));
  const content = (s, brand) => [...new Set(tokens(s).filter((t) => (t.length > 1 || /\d/.test(t)) && !STOP.has(t) && !GENERIC.has(t) && !(brand && brand.has(t))).map(stem))];
  const NEG_OFFER = /\b(?:do(?:es)?\s*n[o']?t|never|no\s+longer)\s+(?:offer|provide|sell|serve|deliver|work|operate|support)\b/;
  const numsOf = (s) => (lower(s).replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []);

  /** "claim → correct" as the analyst row stores it (the arrow is the separator Apply Analysis writes). */
  function split(text) {
    const t = S(text);
    const m = t.match(ARROW);
    if (!m) return { claim: t.trim(), correct: '' };
    return { claim: t.slice(0, m.index).trim(), correct: t.slice(m.index + m[0].length).trim() };
  }

  // ---- places: a claim about where the business IS is judged against its own location (city, region, country, address, the facts that say
  // where its offices are), never against the areas it serves (CR1201 review M3) ----
  const PLACE_ALIAS = { 'united arab emirates': 'uae', emirates: 'uae', emirati: 'uae', ksa: 'saudi arabia', saudi: 'saudi arabia', 'kingdom of saudi arabia': 'saudi arabia',
    'united kingdom': 'uk', england: 'uk', britain: 'uk', british: 'uk', 'united states': 'usa', america: 'usa', american: 'usa', pakistani: 'pakistan', indian: 'india',
    qatari: 'qatar', egyptian: 'egypt', turkish: 'turkey', german: 'germany', french: 'france', bengaluru: 'bangalore', 'new delhi': 'delhi', omani: 'oman', bahraini: 'bahrain', kuwaiti: 'kuwait' };
  const CITY_OF = { dubai: 'uae', 'abu dhabi': 'uae', sharjah: 'uae', ajman: 'uae', 'ras al khaimah': 'uae', fujairah: 'uae', 'umm al quwain': 'uae', 'al ain': 'uae',
    riyadh: 'saudi arabia', jeddah: 'saudi arabia', dammam: 'saudi arabia', khobar: 'saudi arabia', doha: 'qatar', muscat: 'oman', manama: 'bahrain', 'kuwait city': 'kuwait', cairo: 'egypt',
    amman: 'jordan', beirut: 'lebanon', karachi: 'pakistan', lahore: 'pakistan', islamabad: 'pakistan', multan: 'pakistan', rawalpindi: 'pakistan', faisalabad: 'pakistan', peshawar: 'pakistan',
    mumbai: 'india', delhi: 'india', bangalore: 'india', hyderabad: 'india', chennai: 'india', pune: 'india', kolkata: 'india', london: 'uk', manchester: 'uk', birmingham: 'uk',
    'new york': 'usa', 'san francisco': 'usa', california: 'usa', texas: 'usa', toronto: 'canada', vancouver: 'canada', sydney: 'australia', melbourne: 'australia', berlin: 'germany',
    munich: 'germany', paris: 'france', amsterdam: 'netherlands', dublin: 'ireland', singapore: 'singapore', 'kuala lumpur': 'malaysia', istanbul: 'turkey', lagos: 'nigeria', nairobi: 'kenya' };
  const COUNTRIES = ['uae', 'saudi arabia', 'qatar', 'oman', 'bahrain', 'kuwait', 'egypt', 'jordan', 'lebanon', 'pakistan', 'india', 'uk', 'usa', 'canada', 'australia', 'germany', 'france',
    'netherlands', 'ireland', 'singapore', 'malaysia', 'turkey', 'nigeria', 'kenya', 'south africa', 'china', 'japan', 'europe', 'asia', 'africa', 'middle east', 'gcc'];
  const PLACE_WORDS = [...new Set([...Object.keys(PLACE_ALIAS), ...Object.keys(CITY_OF), ...COUNTRIES])].sort((a, b) => b.length - a.length);
  const PLACE_RE = new RegExp('(?:^|[^a-z])(' + PLACE_WORDS.map((w) => w.replace(/ /g, '\\s+')).join('|') + ')(?![a-z])', 'g');
  const canonPlace = (w) => { const k = w.replace(/\s+/g, ' '); return PLACE_ALIAS[k] || k; };
  function placesIn(text) {
    const t = lower(text).replace(/[-_]/g, ' ');
    const out = [];
    let m;
    PLACE_RE.lastIndex = 0;
    while ((m = PLACE_RE.exec(t))) { const c = canonPlace(m[1]); if (!out.includes(c)) out.push(c); PLACE_RE.lastIndex = m.index + m[0].length; }
    return out;
  }
  const LOC_LINE = /\b(?:office|offices|based|headquarter\w*|hq|located|registered|incorporated|head\s+office)\b/;
  const PLACE_VERB = /\b(?:based|headquartered|located|registered|incorporated|founded|operat(?:es|ing)\s+from|offices?|head\s*office)\s+(?:in|at|out\s+of)\b/;
  const PLACE_NOUN = /\b(?:company|firm|studio|agency|business|provider|startup|consultancy|partner|integrator|developer|house|team)\b/;
  const OFFER_VERB = /\b(?:offers?|offering|provides?|providing|delivers?|delivering|sells?|builds?|develops?|supports?|serves?|serving|works?\s+with|helps?)\b/;
  /** A claim about where the business is ("based in X", "X-based", "a X company", "a company in X", "offices in X"): its places, else null. */
  function placeClaim(claim) {
    const c = lower(claim);
    const places = placesIn(c);
    if (!places.length) return null;
    const verbAt = c.search(OFFER_VERB);
    const noun = c.match(PLACE_NOUN);
    const isPlace = PLACE_VERB.test(c) || /[a-z]-based\b/.test(c) || (noun && (verbAt < 0 || verbAt > (noun.index || 0)));
    return isPlace ? places : null;
  }
  const placeMarker = (claim) => {
    const c = lower(claim);
    const m = c.match(/\b(based|headquartered|located|registered|incorporated|offices?|head\s*office)\s+in\s+([a-z][a-z .'-]{1,40}?)(?=[,.;(]|\s+(?:and|with|since|for|serving|offering)\b|$)/)
      || c.match(/\b([a-z]+)-based\b/);
    if (!m) return '';
    return m[2] ? m[1] + ' in ' + m[2].trim() : m[1] + '-based';
  };

  // ---- one builder of the fact sheet, for the Answer Analyst's text (Analyst Jobs), the engine's judge (Apply Analysis, AI Metrics) and the
  // app's judge (CR1201 review M4): the same fields in the same words. `o`: business_name, domain, brand_names, business_type, profile ({ city,
  // region, country, street_address, phone, public_email, price_range, service_areas, opening_hours }), country (the website's market),
  // services (read off the site), declared_services (what the client said it sells), topics (CONTEXT for the analyst, never a fact),
  // accreditation, business_facts (one a line). ----
  function factLines(o) {
    const x = o || {};
    const P = x.profile || {};
    const j = (v) => (Array.isArray(v) ? v.map(S).filter(Boolean).join(', ') : S(v));
    return [['Business name', S(x.business_name), 'name'], ['Website', S(x.domain), 'context'], ['Type', S(x.business_type || P.business_type), 'fact'], ['City', S(P.city), 'loc'], ['Region', S(P.region), 'loc'],
      ['Country', S(x.country || P.country), 'loc'], ['Address', S(P.street_address), 'loc'], ['Phone', S(P.phone), 'fact'], ['E-mail', S(P.public_email), 'fact'], ['Price range', S(P.price_range), 'fact'],
      ['Areas served', j(P.service_areas), 'area'], ['Opening hours', S(P.opening_hours), 'fact'], ['Services on the site', j(x.services), 'services'],
      ['Services the business says it sells', j(x.declared_services), 'services'], ['Topics', j(x.topics), 'context'], ['Accreditation', j(x.accreditation), 'fact'],
      ['Other facts', S(x.business_facts).slice(0, 2000), 'facts'], ['Other names', (x.brand_names || []).map(S).filter((b) => b && !/\./.test(b)).join(', '), 'context']].filter(([, v]) => v);
  }

  const COUNT_RE = new RegExp('(\\d[\\d,]*(?:\\.\\d+)?)\\s*(\\+|plus)?\\s*((?:[a-z&-]+\\s+){0,2}?)' + '(years?|yrs|projects?|clients?|customers?|employees?|engineers?|developers?|experts?|specialists?|countries|cities|offices?|people|staff|members?|partners?|partnerships?|certifications?|awards?|implementations?|deployments?|apps?|applications?|products?|websites?|users?|students?|learners?|courses?|brands?|companies|businesses|industries|languages|locations?|branches?|consultants?|clinics?|stores?|shops?)' + '\\b', 'g');
  const nounStem = (w) => stem(w.replace(/^yrs$/, 'years'));
  const countsOf = (text) => { const out = []; const t = lower(text).replace(/(\d),(\d{3})/g, '$1$2'); let m; COUNT_RE.lastIndex = 0;
    while ((m = COUNT_RE.exec(t))) out.push({ n: Number(m[1]), raw: m[1], plus: !!m[2], noun: nounStem(m[4]), text: m[1] + (m[2] ? '+' : '') + ' ' + m[4] }); return out; };
  const YEAR_RANGE = /\b(?:19|20)\d{2}\s*(?:-|–|to)\s*(?:19|20)\d{2}\b/g;
  const PHONE_RE = /(?:\+\d[\d\s().-]{6,}\d|\b0\d[\d\s().-]{6,}\d)/g;
  const phonesOf = (text) => (S(text).replace(YEAR_RANGE, ' ').match(PHONE_RE) || []).map((p) => ({ text: p.trim(), d: p.replace(/\D/g, '') })).filter((p) => p.d.length >= 8 && p.d.length <= 15);
  const FOUNDED_RE = /\b(?:founded|established|started|launched|since|est\.?)\s*(?:in\s+)?((?:19|20)\d{2})\b/;
  const MONEY_RE = /\b(aed|usd|sar|qar|pkr|inr|eur|gbp|rs\.?|\$|€|£)\s*([\d,]+(?:\.\d+)?)/g;
  const moneyOf = (text) => { const out = []; let m; const t = lower(text); MONEY_RE.lastIndex = 0; while ((m = MONEY_RE.exec(t))) out.push({ cur: m[1].replace(/\.$/, '').replace('$', 'usd').replace('€', 'eur').replace('£', 'gbp').replace(/^rs$/, 'pkr'), n: Number(m[2].replace(/,/g, '')) }); return out; };

  /** The fact sheet a claim is judged against: every fact line split into items (each service, each business fact line, each profile value);
   *  topics, the website and other names are context, never facts (review M4). */
  function sheet(o) {
    const x = o || {};
    const lines = factLines(x);
    const items = [];
    const splitList = (v) => S(v).split(/\s*,\s*(?![^()]*\))/).map((y) => y.trim()).filter(Boolean);
    for (const [label, v, kind] of lines) {
      if (kind === 'context') continue;
      if (kind === 'services') for (const y of splitList(v)) items.push({ t: y, kind: 'service' });
      else if (kind === 'facts') for (const y of S(v).split(/\n+|\.\s+(?=[A-Z])/).map((z) => z.trim()).filter(Boolean)) items.push({ t: y, kind: LOC_LINE.test(lower(y)) ? 'loc' : 'fact' });
      else items.push({ t: v, kind, label });
    }
    for (const y of (Array.isArray(x.titles) ? x.titles : [])) if (S(y)) items.push({ t: S(y), kind: 'title' });
    const brand = brandSet([x.business_name, ...(x.brand_names || []).filter((b) => !/\./.test(S(b))), S(x.domain).split('.')[0]].filter(Boolean));
    const bag = items.map((it) => ({ text: it.t.slice(0, 600), kind: it.kind, words: new Set(content(it.t, brand)), nums: new Set(numsOf(it.t)), neg: NEG_OFFER.test(lower(it.t)) || /\b(?:not|never|no longer)\b|n't\b/.test(lower(it.t)) }));
    const all = new Set(bag.flatMap((b) => [...b.words]));
    const allNums = new Set(bag.flatMap((b) => [...b.nums]));
    const text = lower(bag.map((b) => b.text).join(' \n '));
    const own = [];
    for (const b of bag.filter((y) => y.kind === 'loc')) for (const pl of placesIn(b.text)) if (!own.includes(pl)) own.push(pl);
    return { items: bag, all, nums: allNums, brand, text, own, counts: bag.flatMap((b) => countsOf(b.text)), phones: bag.flatMap((b) => phonesOf(b.text)), money: bag.flatMap((b) => moneyOf(b.text)) };
  }
  const asSheet = (s) => (s && Array.isArray(s.items) && s.all && Array.isArray(s.own) ? s : sheet(s));
  /** The canonical input of an AI Plan item (the engine's fields). */
  const planInput = (p) => { const x = p || {}; return { business_name: x.business_name, domain: x.domain, brand_names: x.brand_names, business_type: x.business_type, profile: x.profile, country: x.country,
    services: x.services, declared_services: x.declared_services, topics: x.topics, accreditation: x.accreditation, business_facts: x.business_facts }; };
  const planSheet = (p) => sheet(planInput(p));

  // the "correct" text says only that the facts do not carry it (unknown is never wrong)
  const ABSENCE = [
    /\b(?:do(?:es)?\s*n[o']?t|did\s*n[o']?t|is\s*n[o']?t|are\s*n[o']?t|was\s*n[o']?t|were\s*n[o']?t|not)\s+(?:explicitly\s+|specifically\s+|directly\s+|currently\s+|yet\s+)?(?:list(?:ed|s)?|include[sd]?|included|mention(?:ed|s)?|specif(?:y|ies|ied)|state[sd]?|cover(?:ed|s)?|contain(?:ed|s)?|name[sd]?|show(?:n|s)?|record(?:ed|s)?|confirm(?:ed|s)?|say|says|said|provided|given|available|known|documented|verified|referenced|reflected|part\s+of|among|on\s+file|in\s+(?:the\s+)?(?:fact|profile|list|service|record)\w*)\b/,
    /\bno\s+(?:mention|record|information|info|data|evidence|indication|reference|confirmation)\b/,
    /\b(?:unknown|unverified|unspecified|unconfirmed|not\s+verifiable|cannot\s+be\s+(?:verified|confirmed)|n\/a|none\s+(?:listed|on\s+file|given|stated))\b/,
    /\b(?:absent|missing)\s+(?:from|in)\s+(?:the\s+)?(?:facts?|profile|list|fact\s+sheet|services?)\b/,
    /^\s*(?:not\s+(?:in|on)\s+(?:the\s+)?(?:facts?|profile|fact\s+sheet|list))\s*\.?\s*$/,
  ];
  const isAbsence = (correct) => { const c = lower(correct); return !!c.trim() && ABSENCE.some((re) => re.test(c)); };
  const OTHER_COMPANY = /\b(?:different|another|other)\s+(?:company|business|firm|brand)\b|\bconfus\w*\b|\bnot\s+the\s+same\b|\bunrelated\b|\bbelongs?\s+to\b/;

  // the claim says the business offers / is X: X is what we look for in the sheet
  const OFFER = /\b(?:offers?|offering|provides?|providing|delivers?|delivering|specializ(?:es|ing)\s+in|specialis(?:es|ing)\s+in|focus(?:es|ing)?\s+on|works?\s+with|builds?|develops?|sells?|supports?|helps?\s+(?:with|businesses\s+with|organi[sz]ations\s+with)|has\s+expertise\s+in|is(?:\s+an?)?(?=\s[^.]*\b(?:partner|provider|company|agency|firm|consultanc\w*|specialist|expert|reseller|integrator|developer|studio|certified|accredited)\b)|has(?:\s+an?)?(?=\s+(?:iso|certification)))\s+(.+)$/;
  const negClaim = (c) => /\b(?:not|never|no longer)\b|n't\b/.test(lower(c));
  const partsOf = (obj) => obj.replace(/\s*\(.*?\)\s*/g, ' ').split(/\s*(?:,|;|\band\b|\bas well as\b|&|\/)\s*/).map((p) => p.trim()).filter(Boolean);
  function offerOf(claim) { const c = lower(claim); if (negClaim(c)) return null; const m = c.match(OFFER); return m ? m[1] : null; }
  function supported(claim, sh) {
    const obj = offerOf(claim);
    if (!obj || placeClaim(claim)) return null;
    const hits = [];
    for (const part of partsOf(obj)) {
      const w = content(part, sh.brand);
      if (!w.length) continue;
      const n = numsOf(part);
      const item = sh.items.find((it) => !it.neg && it.kind !== 'area' && w.every((t) => it.words.has(t)) && n.every((d) => it.nums.has(d)));   // "we do not offer X" never supports "offers X"
      if (!item) return null;
      hits.push(item.text);
    }
    return hits.length ? hits : null;
  }
  // a fact on file says the business does NOT offer it ("We do not offer cosmetic surgery")
  function deniedOnFile(obj, sh) {
    for (const part of partsOf(obj)) {
      const w = content(part, sh.brand);
      if (!w.length) continue;
      const it = sh.items.find((x) => x.neg && w.every((t) => x.words.has(t)));
      if (it) return it.text;
    }
    return '';
  }
  // a number the claim gives against a count of the same thing on file ("18+ years" vs "a journey of 5 years"); "100+" on file allows up to 3x
  function countConflict(claim, sh) {
    const out = [];
    for (const c of countsOf(claim)) {
      const same = sh.counts.filter((f) => f.noun === c.noun);
      if (!same.length) continue;
      const fits = same.some((f) => (f.plus ? c.n >= f.n && c.n <= 3 * f.n : c.n === f.n));
      if (!fits) out.push(c);
    }
    return out;
  }
  function yearConflict(claim, sh) {
    const m = lower(claim).match(FOUNDED_RE);
    if (!m) return '';
    const y = Number(m[1]);
    const f = sh.text.match(FOUNDED_RE);
    if (f) return Number(f[1]) !== y ? m[1] : '';
    const yrs = sh.counts.filter((c) => c.noun === 'year' && /journey|experience|in business|established|old|since|founded|for/.test(sh.text));
    const now = new Date().getUTCFullYear();
    if (yrs.length && !yrs.some((c) => (c.plus ? now - y >= c.n - 1 : Math.abs(now - y - c.n) <= 1))) return m[1];
    return '';
  }
  function moneyConflict(claim, sh) {
    for (const a of moneyOf(claim)) {
      const same = sh.money.filter((f) => f.cur === a.cur).map((f) => f.n);
      if (same.length >= 2 && (a.n < Math.min(...same) || a.n > Math.max(...same))) return a;
    }
    return null;
  }
  function phoneConflict(claim, sh) {
    const own = sh.phones.map((p) => p.d.slice(-7));
    if (!own.length) return [];
    return phonesOf(claim).filter((p) => !own.includes(p.d.slice(-7)));
  }

  // the "correct" text quotes a concrete fact of the sheet (half its words in one item)
  function quotesFact(correct, sh) {
    const w = content(correct, sh.brand);
    return !!w.length && sh.items.some((it) => w.filter((t) => it.words.has(t)).length >= Math.max(1, Math.ceil(w.length / 2)));
  }

  // ---- markers: what a website could still say ----
  function markers(claim, sh0) {
    const sh = sh0 ? asSheet(sh0) : null;
    const out = [];
    const seen = new Set();
    const add = (m) => { const k = m.kind + ':' + m.n + ':' + (m.noun || m.text); if (!seen.has(k)) { seen.add(k); out.push(m); } };
    for (const c of countsOf(S(claim).replace(YEAR_RANGE, ' '))) {
      // a number the facts carry with the same noun is not what makes the claim wrong
      if (sh && sh.items.some((it) => it.nums.has(c.raw) && it.words.has(c.noun))) continue;
      add({ kind: 'number', n: c.raw, plus: c.plus, noun: c.noun, text: c.text });
    }
    const fy = lower(claim).match(FOUNDED_RE);
    if (fy && !(sh && sh.nums.has(fy[1]))) add({ kind: 'year', n: fy[1], text: fy[0] });
    for (const p of phonesOf(claim)) if (!(sh && sh.phones.some((x) => x.d.slice(-7) === p.d.slice(-7)))) add({ kind: 'phone', n: p.d, text: p.text });
    for (const e of lower(claim).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || []) if (!(sh && sh.text.includes(e))) add({ kind: 'text', n: '', text: e });
    const pm = placeMarker(claim);
    if (pm && !(sh && sh.text.includes(pm))) add({ kind: 'text', n: '', text: pm });
    return out.slice(0, 6);
  }

  const R = (verdict, keep, reason, mk) => ({ verdict, keep, reason, markers: mk || [] });
  /**
   * Judge one claim. `item`: { claim, correct } (or the stored "claim → correct" text). Returns { verdict, keep, reason, markers }:
   *   absence | supported | unsure -> keep false; contradiction -> keep true (with the markers a website could still carry).
   * Order (CR1201 review H1 / M1 / M3): what the sheet itself says decides first (a "we do not offer X" fact, a count, a founding year, a
   * price range, a phone, the business's own location), then the words of the analyst's "correct". An "offers X" claim is wrong only
   * against a fact that denies X or says X is another company's; a list of the OTHER services is not a contradiction (unknown).
   */
  function judge(item, sheet0) {
    const sh = asSheet(sheet0);
    const it = typeof item === 'string' ? split(item) : { claim: S(item && item.claim), correct: S(item && item.correct) };
    if (!it.claim.trim()) return R('unsure', false, 'no claim');
    const keep = (why) => R('contradiction', true, why, markers(it.claim, sh));
    const places = placeClaim(it.claim);
    const obj = places ? null : offerOf(it.claim);
    if (obj) {
      const denied = deniedOnFile(obj, sh);
      if (denied) return keep('your facts say it is not offered: ' + denied.slice(0, 120));
      if (moneyConflict(it.claim, sh)) return keep('the price differs from the prices on file');
      if (OTHER_COMPANY.test(lower(it.correct))) return keep('your facts say it is another company');
      const sup = supported(it.claim, sh);
      if (sup) return R('supported', false, 'your facts say it: ' + sup.join('; ').slice(0, 160));
      return R('absence', false, 'a service your facts do not list is unknown, not wrong');
    }
    if (places) {
      if (!sh.own.length) return R('unsure', false, 'no location of the business on file');
      const ownCountries = sh.own.map((p) => CITY_OF[p] || p);
      const covered = places.every((p) => sh.own.includes(p) || (!CITY_OF[p] && ownCountries.includes(p)));
      return covered ? R('supported', false, 'your location on file says it') : keep('a location on file differs');
    }
    if (phoneConflict(it.claim, sh).length) return keep('the phone number on file differs');
    if (countConflict(it.claim, sh).length) return keep('a number on file differs');
    if (yearConflict(it.claim, sh)) return keep('the founding year on file differs');
    if (moneyConflict(it.claim, sh)) return keep('the price differs from the prices on file');
    // a number nothing on file can check (a 4.9 rating, 500 clients): unknown
    if (numsOf(S(it.claim).replace(YEAR_RANGE, ' ')).length && !/@/.test(it.claim)) return R('unsure', false, 'a number nothing on file can check');
    if (isAbsence(it.correct)) return R('absence', false, 'the facts only do not mention it: unknown, not wrong');
    if (!S(it.correct).trim() || !quotesFact(it.correct, sh)) return R('unsure', false, 'no fact on file that differs is quoted');
    return keep('a fact on file differs');
  }

  /** The visible text of a page (scripts, styles and tags out, the usual entities decoded), lower-case, one space. */
  function pageText(html) {
    return lower(S(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#43;|&plus;/g, '+').replace(/&#(\d+);/g, (a, d) => String.fromCharCode(Number(d)))).replace(/\s+/g, ' ').trim();
  }
  const esc = (s) => S(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** The markers a page's visible text still carries ("18+ Years of Expertise" carries "18+ years"). */
  function found(mk, text) {
    const t = lower(text).replace(/(\d),(\d{3})/g, '$1$2');
    return (mk || []).filter((m) => {
      if (m.kind === 'number') {
        const noun = esc(m.noun).replace(/y$/, '(?:y|ies)');
        return new RegExp('(?:^|[^\\d.])' + esc(m.n) + '\\s*(?:\\+|plus)?\\s*(?:[a-z&-]+\\s+){0,3}?' + noun + 's?\\b').test(t);
      }
      // review L1: a phone is one run of its own digits with separators between them, never digits joined across the page
      if (m.kind === 'phone') { const d = S(m.n).slice(-9); return d.length >= 7 && new RegExp(d.split('').join('[\\s().-]{0,2}') + '(?:[^\\d]|$)').test(t); }
      if (m.kind === 'year') return new RegExp('\\b(?:founded|established|started|launched|since|est\\.?)\\s*(?:in\\s+)?' + esc(m.n) + '\\b').test(t);
      return t.includes(lower(m.text));
    });
  }

  /** The step key of a claim (a site task): its words (negations kept, review L5) and a short hash of the whole claim, so two opposite or
   *  long claims never share a step and a claim with no Latin letters still has a valid key. Stable across case and punctuation. */
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
  const key = (claim) => { const c = lower(split(claim).claim).replace(/n't\b/g, ' not').replace(/\s+/g, ' ').trim();
    const slug = tokens(c).filter((t) => !STOP.has(t) || t === 'not' || t === 'no' || t === 'never').join('-').slice(0, 60).replace(/-+$/, '');
    return 'ai_claim:' + (slug ? slug + '-' : '') + hash(c.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()); };

  /** When the same engine is asked the same question again: a week after, or (monthly: the brand question, a monthly engine) the first run of
   *  the next month, on the weekday of the run that asked it. ISO date (YYYY-MM-DD); '' without a date. */
  function nextAsk(seenAt, cadence) {
    const t = Date.parse(S(seenAt));
    if (!Number.isFinite(t)) return '';
    const d = new Date(t);
    if (cadence !== 'monthly') return new Date(t + 7 * 864e5).toISOString().slice(0, 10);
    const first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    const wd = new Date(first).getUTCDay();
    const add = (d.getUTCDay() - wd + 7) % 7;
    return new Date(first + add * 864e5).toISOString().slice(0, 10);
  }

  return { split, factLines, sheet, planInput, planSheet, judge, isAbsence, supported: (claim, s) => supported(claim, asSheet(s)), placesIn, placeClaim, markers, pageText, found, key, nextAsk };
})();
