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

  /**
   * The fact sheet. `o`: business_name, brand_names, services (the site's), declared_services (what the client said it sells), topics,
   * business_facts (free text, one fact a line), profile ({ city, region, country, street_address, phone, public_email, service_areas,
   * business_type, price_range, opening_hours }), accreditation, titles (page titles / navigation labels), type.
   */
  function sheet(o) {
    const x = o || {};
    const P = x.profile || {};
    const list = (v) => (Array.isArray(v) ? v : S(v).split(/\n|;|\|/)).map((y) => S(y).trim()).filter(Boolean);
    const facts = S(x.business_facts).split(/\n+|\.\s+(?=[A-Z])/).map((y) => y.trim()).filter(Boolean);
    const prof = ['city', 'region', 'country', 'street_address', 'phone', 'public_email', 'service_areas', 'business_type', 'price_range', 'opening_hours']
      .map((k) => S(P[k]).trim()).filter(Boolean);
    const items = [...list(x.declared_services), ...list(x.services), ...list(x.topics), ...facts, ...prof, ...list(x.accreditation), ...list(x.titles), S(x.type), S(x.country), S(x.business_name)]
      .map((y) => y.slice(0, 600)).filter(Boolean);
    const brand = brandSet([x.business_name, ...(x.brand_names || []).filter((b) => !/\./.test(S(b))), S(x.domain).split('.')[0]].filter(Boolean));
    const bag = items.map((it) => ({ text: it, words: new Set(content(it, brand)), nums: new Set(numsOf(it)), neg: NEG_OFFER.test(lower(it)) || /\b(?:not|never|no longer)\b|n't\b/.test(lower(it)) }));
    const all = new Set(bag.flatMap((b) => [...b.words]));
    const allNums = new Set(bag.flatMap((b) => [...b.nums]));
    return { items: bag, all, nums: allNums, brand, text: lower(items.join(' \n ')) };
  }
  const asSheet = (s) => (s && Array.isArray(s.items) && s.all ? s : sheet(s));

  // the "correct" text says only that the facts do not carry it (unknown is never wrong)
  const ABSENCE = [
    /\b(?:do(?:es)?\s*n[o']?t|did\s*n[o']?t|is\s*n[o']?t|are\s*n[o']?t|was\s*n[o']?t|were\s*n[o']?t|not)\s+(?:explicitly\s+|specifically\s+|directly\s+|currently\s+|yet\s+)?(?:list(?:ed|s)?|include[sd]?|included|mention(?:ed|s)?|specif(?:y|ies|ied)|state[sd]?|cover(?:ed|s)?|contain(?:ed|s)?|name[sd]?|show(?:n|s)?|record(?:ed|s)?|confirm(?:ed|s)?|say|says|said|provided|given|available|known|documented|verified|referenced|reflected|part\s+of|among|on\s+file|in\s+(?:the\s+)?(?:fact|profile|list|service|record)\w*)\b/,
    /\bno\s+(?:mention|record|information|info|data|evidence|indication|reference|confirmation)\b/,
    /\b(?:unknown|unverified|unspecified|unconfirmed|not\s+verifiable|cannot\s+be\s+(?:verified|confirmed)|n\/a|none\s+(?:listed|on\s+file|given|stated))\b/,
    /\b(?:absent|missing)\s+(?:from|in)\s+(?:the\s+)?(?:facts?|profile|list|fact\s+sheet|services?)\b/,
    /^\s*(?:not\s+(?:in|on)\s+(?:the\s+)?(?:facts?|profile|fact\s+sheet|list))\s*\.?\s*$/,
  ];
  const isAbsence = (correct) => { const c = lower(correct); return !!c.trim() && ABSENCE.some((re) => re.test(c)); };
  // a negated offer ("does not offer X") on file is a fact, not an absence

  // the claim says the business offers / is X: X is what we look for in the sheet
  const OFFER = /\b(?:offers?|offering|provides?|providing|delivers?|delivering|specializ(?:es|ing)\s+in|specialis(?:es|ing)\s+in|focus(?:es|ing)?\s+on|works?\s+with|builds?|develops?|sells?|supports?|helps?\s+(?:with|businesses\s+with|organi[sz]ations\s+with)|has\s+expertise\s+in|is(?:\s+an?)?(?=\s[^.]*\b(?:partner|provider|company|agency|firm|consultanc\w*|specialist|expert|reseller|integrator|developer|studio|certified|accredited)\b)|has(?:\s+an?)?(?=\s+(?:iso|certification)))\s+(.+)$/;
  const PLACE_VERB = /\b(?:based|headquartered|located|registered|incorporated|founded|operat(?:es|ing)\s+from|offices?)\s+(?:in|at|out\s+of)\b/;
  function supported(claim, sh) {
    const c = lower(claim);
    if (/\b(?:not|never|no longer)\b|n't\b/.test(c) || PLACE_VERB.test(c)) return null;
    const m = c.match(OFFER);
    if (!m) return null;
    const obj = m[1].replace(/\s*\(.*?\)\s*/g, ' ');
    const parts = obj.split(/\s*(?:,|;|\band\b|\bas well as\b|&|\/)\s*/).map((p) => p.trim()).filter(Boolean);
    const hits = [];
    for (const part of parts) {
      const w = content(part, sh.brand);
      if (!w.length) continue;
      const n = numsOf(part);
      const item = sh.items.find((it) => !it.neg && w.every((t) => it.words.has(t)) && n.every((d) => it.nums.has(d)));   // "we do not offer X" never supports "offers X"
      if (!item) return null;
      hits.push(item.text);
    }
    return hits.length ? hits : null;
  }

  // the "correct" text quotes a concrete fact of the sheet that differs from the claim
  function quotesFact(correct, claim, sh) {
    const c = S(correct);
    if (!c.trim()) return null;
    const w = content(c, sh.brand);
    // a number the claim gives that nothing on file carries, against a "correct" with no number at all: unknown (a 4.9 rating vs "Clutch Champion")
    if (!numsOf(c).length && numsOf(claim).some((d) => !sh.nums.has(d))) return null;
    const n = numsOf(c).filter((d) => sh.nums.has(d) && !numsOf(claim).includes(d));
    if (n.length) return 'number';
    if (w.length && sh.items.some((it) => w.filter((t) => it.words.has(t)).length >= Math.max(1, Math.ceil(w.length / 2)))) return 'fact';
    return null;
  }

  // ---- markers: what a website could still say ----
  const NOUN = '(?:years?|yrs|projects?|clients?|customers?|employees?|engineers?|developers?|experts?|specialists?|countries|cities|offices?|people|staff|members?|partners?|partnerships?|certifications?|awards?|implementations?|deployments?|apps?|applications?|products?|solutions?|websites?|users?|students?|learners?|courses?|brands?|companies|businesses|industries|languages|locations?|branches?|consultants?)';
  const NUM_NOUN = new RegExp('(\\d[\\d,]*(?:\\.\\d+)?)\\s*(\\+|plus)?\\s*((?:[a-z&-]+\\s+){0,2}?)' + NOUN + '\\b', 'g');
  const nounStem = (w) => stem(w.replace(/^yrs$/, 'years'));
  function markers(claim, sh0) {
    const sh = sh0 ? asSheet(sh0) : null;
    const c = lower(claim).replace(/(\d),(\d{3})/g, '$1$2');
    const out = [];
    const seen = new Set();
    const add = (m) => { const k = m.kind + ':' + m.n + ':' + (m.noun || m.text); if (!seen.has(k)) { seen.add(k); out.push(m); } };
    let m;
    NUM_NOUN.lastIndex = 0;
    while ((m = NUM_NOUN.exec(c))) {
      const n = m[1].replace(/,/g, '');
      const nounWord = (m[0].match(new RegExp(NOUN + '$')) || [''])[0];
      const noun = nounStem(nounWord);
      // a number the facts carry with the same noun is not what makes the claim wrong
      if (sh && sh.items.some((it) => it.nums.has(n) && it.words.has(noun))) continue;
      add({ kind: 'number', n, plus: !!m[2], noun, text: n + (m[2] ? '+' : '') + ' ' + nounWord });
    }
    for (const p of c.match(/\+?\d[\d\s().-]{7,}\d/g) || []) {
      const d = p.replace(/\D/g, '');
      if (d.length < 8) continue;
      if (sh && sh.text.replace(/\D/g, '').includes(d)) continue;
      add({ kind: 'phone', n: d, text: p.trim() });
    }
    for (const e of c.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || []) if (!(sh && sh.text.includes(e))) add({ kind: 'text', n: '', text: e });
    const pv = c.match(/\b(based|headquartered|located|registered|incorporated)\s+in\s+([a-z][a-z .'-]{1,40}?)(?=[,.;]|\s+(?:and|with|since|for|serving|offering)\b|$)/);
    if (pv && !(sh && sh.text.includes(pv[2].trim()) && sh.items.some((it) => it.text.toLowerCase().includes(pv[1]) && it.text.toLowerCase().includes(pv[2].trim())))) add({ kind: 'text', n: '', text: pv[1] + ' in ' + pv[2].trim() });
    return out.slice(0, 6);
  }

  /**
   * Judge one claim. `item`: { claim, correct } (or the stored "claim → correct" text). Returns { verdict, keep, reason, markers }:
   *   absence | supported | unsure -> keep false; contradiction -> keep true (with the markers a website could still carry).
   */
  function judge(item, sheet0) {
    const sh = asSheet(sheet0);
    const it = typeof item === 'string' ? split(item) : { claim: S(item && item.claim), correct: S(item && item.correct) };
    if (!it.claim.trim()) return { verdict: 'unsure', keep: false, reason: 'no claim', markers: [] };
    if (isAbsence(it.correct) && !NEG_OFFER.test(lower(it.correct))) return { verdict: 'absence', keep: false, reason: 'the facts only do not mention it: unknown, not wrong', markers: [] };
    const sup = supported(it.claim, sh);
    if (sup) return { verdict: 'supported', keep: false, reason: 'your facts say it: ' + sup.join('; ').slice(0, 160), markers: [] };
    const q = quotesFact(it.correct, it.claim, sh);
    if (!q && !NEG_OFFER.test(lower(it.correct))) return { verdict: 'unsure', keep: false, reason: 'no fact on file that differs is quoted', markers: [] };
    return { verdict: 'contradiction', keep: true, reason: 'a fact on file differs', markers: markers(it.claim, sh) };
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
    const digits = t.replace(/\D/g, '');
    return (mk || []).filter((m) => {
      if (m.kind === 'number') {
        const noun = esc(m.noun).replace(/y$/, '(?:y|ies)');
        return new RegExp('(?:^|[^\\d.])' + esc(m.n) + '\\s*(?:\\+|plus)?\\s*(?:[a-z&-]+\\s+){0,3}?' + noun + 's?\\b').test(t);
      }
      if (m.kind === 'phone') return digits.includes(m.n);
      return t.includes(lower(m.text));
    });
  }

  /** The step key of a claim (a site task): its words, stable across wordings that only differ in case and punctuation. */
  const key = (claim) => 'ai_claim:' + tokens(split(claim).claim).filter((t) => !STOP.has(t)).join('-').slice(0, 80);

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

  /** The sheet of an AI Plan item (the engine's own fields: the site model's services, the client's declared services, the business facts,
   *  the profile, the accreditation). */
  const planSheet = (p) => { const x = p || {}; return sheet({ business_name: x.business_name, domain: x.domain, brand_names: x.brand_names, services: x.services, declared_services: x.declared_services,
    topics: x.topics, business_facts: x.business_facts, profile: x.profile, accreditation: x.accreditation, type: x.business_type, country: x.country }); };

  return { split, sheet, planSheet, judge, isAbsence, supported: (claim, s) => supported(claim, asSheet(s)), markers, pageText, found, key, nextAsk };
})();
