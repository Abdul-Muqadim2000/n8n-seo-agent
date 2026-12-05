// ---- CR1201-CLAIM (client report 2026-12-01, devaicon.com issues 2 and 4): ONE judge of a claim an AI answer makes about the client (AIC) ----
// The Answer Analyst (Claude) lists claims about the business that "contradict the facts". Production 2026-11-27 (execution 19149): it called
// "Devaicon offers Open edX services" wrong because "Services listed do not include Open edX" (a missing fact is unknown, never wrong: its own
// prompt says so), and nothing deterministic read its list. A claim stored once was never judged again against the facts the client keeps
// current, and "18+ years, 550+ projects" (read by the AI on the client's own website, since corrected) had no way to end. This kit is the one
// rule, pure (no network, no n8n globals; inlined by build_monitors.py into Analyst Jobs, Apply Analysis and AI Metrics, and written for the app
// as app/shared/src/ai-claims.generated.js):
//   factLines / sheet  ONE builder of the fact sheet (the analyst's text, the engine's judge, the app's judge);
//   judge      the one evidence rule (review round 2, owner decision): a claim is wrong only when the analyst's "correct" QUOTES a fact of the
//              current sheet and that fact disagrees, decided narrowly (numbers with their unit and phones on every claim; where the business
//              is against its own location lines; an offer only against a fact that denies it; a negated claim never);
//   markers    the distinctive words of a kept claim a website can carry ("18+ years", "550+ projects", a phone, "based in Dubai"), and `found`
//              reads a page's visible text for them (the app checks the client's own pages: is the old text still there?);
//   nextAsk    when the same engine is asked the same question again (weekly, or the monthly brand question / monthly engine).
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

  // ---- places (CR1201 review round 2: one evidence rule, narrow place reading) ----
  const PLACE_ALIAS = { 'united arab emirates': 'uae', emirates: 'uae', emirati: 'uae', ksa: 'saudi arabia', saudi: 'saudi arabia', 'kingdom of saudi arabia': 'saudi arabia',
    'united kingdom': 'uk', england: 'uk', britain: 'uk', british: 'uk', 'united states': 'usa', america: 'usa', american: 'usa', pakistani: 'pakistan', indian: 'india',
    qatari: 'qatar', egyptian: 'egypt', turkish: 'turkey', german: 'germany', french: 'france', bengaluru: 'bangalore', 'new delhi': 'delhi', omani: 'oman', bahraini: 'bahrain', kuwaiti: 'kuwait' };
  const CITY_OF = { dubai: 'uae', 'abu dhabi': 'uae', sharjah: 'uae', ajman: 'uae', 'ras al khaimah': 'uae', fujairah: 'uae', 'umm al quwain': 'uae', 'al ain': 'uae',
    riyadh: 'saudi arabia', jeddah: 'saudi arabia', dammam: 'saudi arabia', khobar: 'saudi arabia', doha: 'qatar', muscat: 'oman', manama: 'bahrain', 'kuwait city': 'kuwait', cairo: 'egypt',
    amman: 'jordan', beirut: 'lebanon', karachi: 'pakistan', lahore: 'pakistan', islamabad: 'pakistan', multan: 'pakistan', rawalpindi: 'pakistan', faisalabad: 'pakistan', peshawar: 'pakistan',
    mumbai: 'india', delhi: 'india', bangalore: 'india', hyderabad: 'india', chennai: 'india', pune: 'india', kolkata: 'india', london: 'uk', manchester: 'uk', birmingham: 'uk',
    'new york': 'usa', 'san francisco': 'usa', california: 'usa', texas: 'usa', toronto: 'canada', vancouver: 'canada', sydney: 'australia', melbourne: 'australia', berlin: 'germany',
    munich: 'germany', paris: 'france', amsterdam: 'netherlands', dublin: 'ireland', singapore: 'singapore', 'kuala lumpur': 'malaysia', istanbul: 'turkey', lagos: 'nigeria', nairobi: 'kenya' };
  // countries only: a region (GCC, Middle East, Europe) is where a business sells, never a place it is (review round 2, N-M2)
  const COUNTRIES = ['uae', 'saudi arabia', 'qatar', 'oman', 'bahrain', 'kuwait', 'egypt', 'jordan', 'lebanon', 'pakistan', 'india', 'uk', 'usa', 'canada', 'australia', 'germany', 'france',
    'netherlands', 'ireland', 'singapore', 'malaysia', 'turkey', 'nigeria', 'kenya', 'south africa', 'china', 'japan'];
  const PLACE_WORDS = [...new Set([...Object.keys(PLACE_ALIAS), ...Object.keys(CITY_OF), ...COUNTRIES])].sort((a, b) => b.length - a.length);
  const PW = '(' + PLACE_WORDS.map((w) => w.replace(/ /g, '\\s+')).join('|') + ')';
  const PLACE_RE = new RegExp('(?:^|[^a-z])' + PW + '(?![a-z])', 'g');
  const canonPlace = (w) => { const k = w.replace(/\s+/g, ' '); return PLACE_ALIAS[k] || k; };
  function placesIn(text) {
    const t = lower(text).replace(/[-_]/g, ' ');
    const out = [];
    let m;
    PLACE_RE.lastIndex = 0;
    while ((m = PLACE_RE.exec(t))) { const c = canonPlace(m[1]); if (!out.includes(c)) out.push(c); PLACE_RE.lastIndex = m.index + m[0].length; }
    return out;
  }
  // where the business IS: "headquartered in X" / "headquarters are in X" / "head office in X" (hq), "based / located / registered in X",
  // "operates out of X", "offices in X", "X-based", "a X (...) company", "a company / firm / studio / partner in X". "serving clients in X",
  // "for universities in X", "in the GCC" are not where it is.
  const ORG = '(?:company|firm|studio|agency|business|provider|startup|consultancy|partner|integrator|house|clinic|practice|store|shop|office|school|hospital)';   // review round 3: business nouns
  const LOC_PATTERNS = [
    [new RegExp('\\b(?:headquartered|headquarters(?:\\s+(?:are|is))?|head\\s*office|hq)\\s+(?:is\\s+|are\\s+)?(?:in|at)\\s+(?:the\\s+)?' + PW + '(?:\\s*,\\s*' + PW + ')?', 'g'), true],
    [new RegExp('\\b(?:based|located|registered|incorporated)\\s+(?:in|at)\\s+(?:the\\s+)?' + PW + '(?:\\s*,\\s*' + PW + ')?', 'g'), false],
    [new RegExp('\\boperat\\w*\\s+(?:out\\s+of|from)\\s+(?:the\\s+)?' + PW + '(?:\\s*,\\s*' + PW + ')?', 'g'), false],
    [new RegExp('\\boffices?\\s+in\\s+(?:the\\s+)?' + PW + '(?:\\s*(?:,|and)\\s*' + PW + ')?', 'g'), false],
    [new RegExp(PW + '[\\s-]based\\b', 'g'), false],
    [new RegExp(PW + '[\\s-]headquartered\\b', 'g'), true],   // review round 3 (N3-L1): "a Multan-headquartered company"
    [new RegExp('\\ban?\\s+' + PW + '(?:\\s+and\\s+' + PW + ')?\\s+(?:[a-z&]+\\s+){0,2}?' + ORG + '\\b', 'g'), false],
    [new RegExp('\\b' + ORG + '\\s+in\\s+(?:the\\s+)?' + PW, 'g'), false],
  ];
  /** The places a claim says the business IS in ({ places, hq }), or null. */
  function locationOf(claim) {
    const c = lower(claim).replace(/_/g, ' ');
    const places = [];
    let hq = false;
    for (const [re, isHq] of LOC_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(c))) { for (const g of m.slice(1)) if (g) { const p = canonPlace(g); if (!places.includes(p)) places.push(p); } if (isHq) hq = true; }
    }
    return places.length ? { places, hq } : null;
  }
  const placeMarker = (claim) => {
    const c = lower(claim);
    const m = c.match(/\b(based|headquartered|located|registered|incorporated|offices?|head\s*office)\s+in\s+([a-z][a-z .'-]{1,40}?)(?=[,.;(]|\s+(?:and|with|since|for|serving|offering)\b|$)/)
      || c.match(/\b([a-z]+)-based\b/);
    if (!m) return '';
    return m[2] ? m[1] + ' in ' + m[2].trim() : m[1] + '-based';
  };

  // ---- one builder of the fact sheet, for the Answer Analyst's text (Analyst Jobs), the engine's judge (Apply Analysis, AI Metrics) and the
  // app's judge (review M4): the same fields in the same words. `o`: business_name, domain, brand_names, business_type, profile ({ city,
  // region, country, street_address, phone, public_email, price_range, service_areas, opening_hours }), country (the website's MARKET:
  // context, never where the business is: review round 2, N-M6), services (read off the site), declared_services (what the client said it
  // sells), topics (context), accreditation, business_facts (one a line). ----
  function factLines(o) {
    const x = o || {};
    const P = x.profile || {};
    const j = (v) => (Array.isArray(v) ? v.map(S).filter(Boolean).join(', ') : S(v));
    return [['Business name', S(x.business_name), 'name'], ['Website', S(x.domain), 'context'], ['Type', S(x.business_type || P.business_type), 'fact'], ['City', S(P.city), 'city'], ['Region', S(P.region), 'city'],
      ['Country of the business', S(P.country), 'city'], ['Country', S(x.country), 'context'],   /* the market keeps its old label for the analyst (P34-3) and is never a location fact */ ['Address', S(P.street_address), 'city'], ['Phone', S(P.phone), 'fact'], ['E-mail', S(P.public_email), 'fact'], ['Price range', S(P.price_range), 'fact'],
      ['Areas served', j(P.service_areas), 'area'], ['Opening hours', S(P.opening_hours), 'fact'], ['Services on the site', j(x.services), 'services'],
      ['Services the business says it sells', j(x.declared_services), 'services'], ['Topics', j(x.topics), 'context'], ['Accreditation', j(x.accreditation), 'fact'],
      ['Other facts', S(x.business_facts).slice(0, 2000), 'facts'], ['Other names', (x.brand_names || []).map(S).filter((b) => b && !/\./.test(b)).join(', '), 'context']].filter(([, v]) => v);
  }

  // ---- numbers with their unit (review round 2: number words read as digits; a "combined / total" count is not the business's own) ----
  const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100 };
  const NUM_WORD_RE = new RegExp('\\b(' + Object.keys(NUM_WORDS).join('|') + ')\\b', 'g');
  const digitsFor = (t) => lower(t).replace(/(\d),(\d{3})/g, '$1$2').replace(NUM_WORD_RE, (w) => String(NUM_WORDS[w]));
  const UNIT = '(years?|yrs|projects?|clients?|customers?|employees?|engineers?|developers?|experts?|specialists?|offices?|people|staff|members?|partnerships?|certifications?|awards?|implementations?|deployments?|apps?|websites?|users?|students?|learners?|courses?|branches?|consultants?|clinics?|stores?|shops?|locations?)';
  const COUNT_RE = new RegExp('(\\d+(?:\\.\\d+)?)\\s*(\\+|plus)?\\s*((?:[a-z&-]+\\s+){0,2}?)' + UNIT + '\\b(\\s+(?:of\\s+)?(?:combined|collective|total|cumulative))?', 'g');
  const nounStem = (w) => stem(w.replace(/^yrs$/, 'years'));
  const countsOf = (text) => { const out = []; const t = digitsFor(text).replace(YEAR_RANGE, ' '); let m; COUNT_RE.lastIndex = 0;
    while ((m = COUNT_RE.exec(t))) { if (m[5] || /\b(?:combined|collective|total|cumulative)\b/.test(m[3])) continue; out.push({ n: Number(m[1]), raw: m[1], plus: !!m[2], noun: nounStem(m[4]), text: m[1] + (m[2] ? '+' : '') + ' ' + m[4] }); }
    return out; };
  const YEAR_RANGE = /\b(?:19|20)\d{2}\s*(?:-|–|to)\s*(?:19|20)\d{2}\b/g;
  // a phone is a run of 8 to 15 digits with separators (review round 2, N-L2: with or without "+" or a leading 0)
  const PHONE_RE = /\(?\+?\d[\d\s().-]{6,}\d/g;
  const phonesOf = (text) => (S(text).replace(YEAR_RANGE, ' ').match(PHONE_RE) || []).map((p) => ({ text: p.trim(), d: p.replace(/\D/g, '') })).filter((p) => p.d.length >= 8 && p.d.length <= 15);
  const FOUNDED_RE = /\b(?:founded|established|started|launched|since|est\.?)\s*(?:in\s+)?((?:19|20)\d{2})\b/;

  /** The fact sheet a claim is judged against: every fact line split into items (each service, each business fact line, each profile value);
   *  the website, topics, the market and other names are context, never facts (review M4, round 2 N-M6). */
  function sheet(o) {
    const x = o || {};
    const items = [];
    const splitList = (v) => S(v).split(/\s*,\s*(?![^()]*\))/).map((y) => y.trim()).filter(Boolean);
    for (const [label, v, kind] of factLines(x)) {
      if (kind === 'context' || kind === 'name') continue;
      if (kind === 'services') for (const y of splitList(v)) items.push({ t: y, kind: 'service' });
      else if (kind === 'facts') for (const y of S(v).split(/\n+|\.\s+(?=[A-Z])/).map((z) => z.trim()).filter(Boolean)) {
        const l = lower(y);
        items.push({ t: y, kind: /\b(?:headquarter\w*|head\s+office|hq|based|registered|incorporated)\b/.test(l) ? 'hq' : /\boffices?\b/.test(l) ? 'office' : 'fact' });
      } else items.push({ t: v, kind, label });
    }
    for (const y of (Array.isArray(x.titles) ? x.titles : [])) if (S(y)) items.push({ t: S(y), kind: 'title' });
    const brand = brandSet([x.business_name, ...(x.brand_names || []).filter((b) => !/\./.test(S(b))), S(x.domain).split('.')[0]].filter(Boolean));
    const bag = items.map((it) => ({ text: it.t.slice(0, 600), kind: it.kind, label: it.label || '', norm: normQ(it.t), words: new Set(content(it.t, brand)), nums: new Set(numsOf(it.t)), neg: NEG_OFFER.test(lower(it.t)) || /\b(?:not|never|no longer)\b|n't\b/.test(lower(it.t)) }));
    const own = [];
    for (const b of bag.filter((y) => y.kind === 'city' || y.kind === 'hq' || y.kind === 'office')) for (const pl of placesIn(b.text)) if (!own.includes(pl)) own.push(pl);
    return { items: bag, all: new Set(bag.flatMap((b) => [...b.words])), nums: new Set(bag.flatMap((b) => [...b.nums])), brand, text: lower(bag.map((b) => b.text).join(' \n ')), own };
  }
  const asSheet = (s) => (s && Array.isArray(s.items) && s.all && Array.isArray(s.own) ? s : sheet(s));
  /** The canonical input of an AI Plan item (the engine's fields). */
  const planInput = (p) => { const x = p || {}; return { business_name: x.business_name, domain: x.domain, brand_names: x.brand_names, business_type: x.business_type, profile: x.profile, country: x.country,
    services: x.services, declared_services: x.declared_services, topics: x.topics, accreditation: x.accreditation, business_facts: x.business_facts }; };
  const planSheet = (p) => sheet(planInput(p));

  // ---- the one evidence rule (review round 2, owner decision) ----
  // 1. a claim is wrong ONLY when the analyst's "correct" QUOTES a fact of the current sheet: the whole fact (normalised), or a run of at least
  //    four words with at least two that carry meaning. No quote, not wrong: an absence ("not listed"), "confused with another company", a
  //    list of other services, a fact since removed.
  // 2. and the quoted fact really disagrees, decided narrowly:
  //    a negated claim ("not based in Dubai")               -> not wrong (we do not invert language);
  //    a number with its unit, or a phone, in ANY claim       -> wrong when a quoted fact has the same unit and another value (a "+" on file
  //                                                            allows more); same value -> not wrong; a number nothing quoted can check
  //                                                            -> not wrong; a founding year only against a founding year quoted;
  //    where the business IS                                  -> wrong when a quoted fact is its own city / region / profile country /
  //                                                            address / an office or head office line and a claimed place is not in
  //                                                            it (a head office only against city, address, head office lines);
  //    an offer ("offers / provides / is a ... partner")       -> wrong only when a quoted fact denies it ("We do not offer X");
  //    anything else                                          -> NOT wrong (review round 3, owner: never tell a client a true or unknown
  //                                                            fact is wrong; a missed real error costs far less).
  const normQ = (s) => ' ' + lower(s).replace(/&/g, ' and ').replace(/(\d),(\d{3})/g, '$1$2').replace(/[^a-z0-9À-￿]+/g, ' ').trim() + ' ';
  function quoted(correct, sh) {
    const c = normQ(correct);
    const toks = c.trim().split(' ').filter(Boolean);
    const out = [];
    for (const it of sh.items) {
      if (it.norm.trim().length >= 3 && c.includes(it.norm)) { out.push(it); continue; }
      for (let i = 0; i + 4 <= toks.length; i++) {
        const w = toks.slice(i, i + 4);
        if (w.filter((t) => !STOP.has(t)).length >= 2 && it.norm.includes(' ' + w.join(' ') + ' ')) { out.push(it); break; }
      }
    }
    return out;
  }
  const OFFER = /\b(?:offers?|offering|provides?|providing|delivers?|delivering|specializ(?:es|ing)\s+in|specialis(?:es|ing)\s+in|focus(?:es|ing)?\s+on|works?\s+with|builds?|develops?|sells?|supports?|helps?\s+(?:with|businesses\s+with|organi[sz]ations\s+with)|has\s+expertise\s+in|is(?:\s+an?)?(?=\s[^.]*\b(?:partner|provider|company|agency|firm|consultanc\w*|specialist|expert|reseller|integrator|developer|studio|certified|accredited)\b)|has(?:\s+an?)?(?=\s+(?:iso|certification)))\s+(.+)$/;
  const negClaim = (c) => /\b(?:not|never|no longer)\b|n't\b/.test(lower(c));
  const partsOf = (obj) => obj.replace(/\s*\(.*?\)\s*/g, ' ').split(/\s*(?:,|;|\band\b|\bas well as\b|&|\/)\s*/).map((p) => p.trim()).filter(Boolean);
  function offerOf(claim) { const c = lower(claim); if (negClaim(c)) return null; const m = c.match(OFFER); return m ? m[1] : null; }
  /** An offer claim the sheet says (each part of what it offers is one positive item): used by callers that want to know, never to keep. */
  function supported(claim, sh) {
    const obj = offerOf(claim);
    if (!obj) return null;
    const hits = [];
    for (const part of partsOf(obj)) {
      const w = content(part, sh.brand);
      if (!w.length) continue;
      const item = sh.items.find((it) => !it.neg && it.kind !== 'area' && w.every((t) => it.words.has(t)));
      if (!item) return null;
      hits.push(item.text);
    }
    return hits.length ? hits : null;
  }
  // the numbers of a claim against the quoted facts: 'differs' | 'same' | 'unchecked' (numbers nothing quoted has) | '' (no number)
  function numbersVerdict(claim, q) {
    const cPhones = phonesOf(claim), qPhones = q.flatMap((it) => phonesOf(it.text));
    if (cPhones.length && qPhones.length) return cPhones.every((p) => qPhones.some((x) => x.d.slice(-7) === p.d.slice(-7))) ? 'same' : 'differs';
    const fy = lower(claim).match(FOUNDED_RE), qy = q.map((it) => lower(it.text).match(FOUNDED_RE)).find(Boolean);
    if (fy && qy) return fy[1] === qy[1] ? 'same' : 'differs';
    // review round 3 (N3-L4): a count of years is compared only with a line about the business's own years (a journey, experience, in
    // business, operating, founded), never with "an average client relationship of 2 years"
    const YEARS_LINE = /\b(?:journey|experience|experienced|in business|operating|founded|established|old)\b/;
    const cc = countsOf(claim), qc = q.flatMap((it) => countsOf(it.text).filter((f) => f.noun !== 'year' || YEARS_LINE.test(lower(it.text))));
    let compared = 0;
    for (const c of cc) {
      const same = qc.filter((f) => f.noun === c.noun);
      if (!same.length) continue;
      compared++;
      if (!same.some((f) => (f.plus ? c.n >= f.n : c.n === f.n))) return 'differs';
    }
    if (compared) return 'same';
    const cMail = lower(claim).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || [], qMail = q.flatMap((it) => lower(it.text).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || []);
    if (cMail.length && qMail.length) return cMail.every((m) => qMail.includes(m)) ? 'same' : 'differs';   // an e-mail address against the one quoted
    return '';
  }

  // ---- markers: what a website could still say ----
  function markers(claim, sh0) {
    const sh = sh0 ? asSheet(sh0) : null;
    const out = [];
    const seen = new Set();
    const add = (m) => { const k = m.kind + ':' + m.n + ':' + (m.noun || m.text); if (!seen.has(k)) { seen.add(k); out.push(m); } };
    for (const c of countsOf(claim)) {
      // a number the facts carry with the same noun is not what makes the claim wrong
      if (sh && sh.items.some((it) => it.nums.has(c.raw) && it.words.has(c.noun))) continue;
      add({ kind: 'number', n: c.raw, plus: c.plus, noun: c.noun, text: c.text });
    }
    const fy = lower(claim).match(FOUNDED_RE);
    if (fy && !(sh && sh.nums.has(fy[1]))) add({ kind: 'year', n: fy[1], text: fy[0] });
    for (const p of phonesOf(claim)) if (!(sh && sh.text.replace(/\D/g, '').includes(p.d.slice(-7)))) add({ kind: 'phone', n: p.d, text: p.text });
    for (const e of lower(claim).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || []) if (!(sh && sh.text.includes(e))) add({ kind: 'text', n: '', text: e });
    const pm = placeMarker(claim);
    if (pm && !(sh && sh.text.includes(pm))) add({ kind: 'text', n: '', text: pm });
    return out.slice(0, 6);
  }

  const R = (verdict, keep, reason, mk) => ({ verdict, keep, reason, markers: mk || [] });
  /** Judge one claim with the one evidence rule above. `item`: { claim, correct } (or the stored "claim → correct" text). Returns
   *  { verdict, keep, reason, markers }: unverified | unsure | supported | absence -> keep false; contradiction -> keep true. */
  function judge(item, sheet0) {
    const sh = asSheet(sheet0);
    const it = typeof item === 'string' ? split(item) : { claim: S(item && item.claim), correct: S(item && item.correct) };
    if (!it.claim.trim()) return R('unsure', false, 'no claim');
    const q = quoted(it.correct, sh);
    if (!q.length) return R('unverified', false, 'the correction quotes no fact on file');
    if (negClaim(it.claim)) return R('unsure', false, 'a negated claim is not judged');
    const keep = (why) => R('contradiction', true, why, markers(it.claim, sh));
    // review round 3 (owner): a claim is wrong ONLY through one of these narrow checks; anything else is not wrong (N3-H1)
    // 1. an offer a quoted fact denies ("We do not offer cosmetic surgery"), first: a number beside it ("7 days a week", "both of its two
    //    clinics") never hides it (N3-M1)
    const obj = offerOf(it.claim);
    if (obj) {
      const cw = new Set(content(obj, sh.brand));
      for (const part of partsOf(obj)) {
        const w = content(part, sh.brand);
        const d = q.find((x) => x.neg && x.words.size && ((w.length && w.every((t) => x.words.has(t))) || [...x.words].every((t) => cw.has(t))));
        if (d) return keep('your facts say it is not offered: ' + d.text.slice(0, 120));
      }
    }
    // 2. a number with its unit, a phone, an e-mail address, a founding year against the one quoted
    const nv = numbersVerdict(it.claim, q);
    if (nv === 'differs') return keep('a number on file differs');
    if (nv === 'same') return R('supported', false, 'the number on file is the same');
    // 3. where the business is, against its own location quoted
    const loc = locationOf(it.claim);
    if (loc) {
      const lq = q.filter((x) => (loc.hq ? x.kind === 'city' || x.kind === 'hq' : x.kind === 'city' || x.kind === 'hq' || x.kind === 'office'));
      if (!lq.length) return R('unsure', false, 'no location of the business quoted');
      const at = lq.flatMap((x) => placesIn(x.text));
      const countries = at.map((p) => CITY_OF[p] || p);
      const cityOnFile = at.some((p) => !!CITY_OF[p]) || lq.some((x) => x.label === 'Address' || x.kind === 'hq' || x.kind === 'office');
      let unsure = false;
      for (const p of loc.places) {
        if (at.includes(p) || (!CITY_OF[p] && countries.includes(p))) continue;
        // review round 3 (N3-M2): a city inside the business's own country, when only the country is on file, is unknown
        if (CITY_OF[p] && !cityOnFile && countries.includes(CITY_OF[p])) { unsure = true; continue; }
        return keep('a location on file differs');
      }
      return unsure ? R('unsure', false, 'only the country is on file') : R('supported', false, 'the location quoted says it');
    }
    if (obj) return R('absence', false, 'an offer is wrong only against a fact that denies it');
    return R('unsure', false, 'no narrow check says it differs');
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

  return { split, factLines, sheet, planInput, planSheet, judge, quoted: (correct, s) => quoted(correct, asSheet(s)).map((x) => x.text), supported: (claim, s) => supported(claim, asSheet(s)), placesIn, locationOf, markers, pageText, found, key, nextAsk };
})();
