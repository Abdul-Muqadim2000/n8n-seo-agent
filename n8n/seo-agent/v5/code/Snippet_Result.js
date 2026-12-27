/*__CLAIMS__*/
/*__COST_CAL__*/
// Snippet Writer: the answer to the web app (E1). The model proposes, this node decides: an option that states a number, a price, a year, an award,
// a credential or a superlative which neither the page nor the confirmed facts carry is dropped, and so is a title another page of the
// website already has. Nothing is repaired: every drop is a line in `notes`. No option left = ok false, error "no_safe_option", still with
// the real cost. The web app runs its own check on every option again (K8). `other_titles` / `evidence` come from Snippet Context.
const c = $('Snippet Context').first().json;
let o = {}; try { o = $('Snippet Writer').first().json || {}; } catch (e) { o = {}; }
const S = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const parse = (x) => { if (x && typeof x === 'object') return x; const s = S(x); try { return JSON.parse(s); } catch (e) { const a = s.indexOf('{'), z = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, z + 1)); } catch (e2) { return null; } } };
const j = parse(o.output);
// customer wording: plain dashes, straight quotes, no ellipsis
const clean = (v, n) => S(v).replace(/[\u0000-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, ' ').replace(/(\d)\s*[\u2012-\u2015]\s*(?=\d)/g, '$1-').replace(/\s*[\u2012-\u2015]\s*/g, ' - ').replace(/[\u201C-\u201F\u00AB\u00BB]/g, '"').replace(/[\u2018-\u201B]/g, "'")
  .replace(/\u2026|\.{3,}/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;!?])/g, '$1').trim().slice(0, n);

// ---- one spelling for both sides: letters, digits of every script, Arabic letter forms, number words before a unit ----
const digits = (t) => t.replace(/[\u0660-\u0669]/g, x => String(x.charCodeAt(0) - 0x660)).replace(/[\u06F0-\u06F9]/g, x => String(x.charCodeAt(0) - 0x6F0)).replace(/[\u0966-\u096F]/g, x => String(x.charCodeAt(0) - 0x966)).replace(/\u066B/g, '.').replace(/\u066C/g, ',');
const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, hundred: 100 };
const UNITS = { year: 'years?|yrs?', client: 'clients?|customers?', project: 'projects?|implementations?|installations?', country: 'countries|country', person: 'employees?|staff|people|consultants?|engineers?|experts?', user: 'users?', company: 'companies',
  minute: 'minutes?|mins?', hour: 'hours?|hrs?', day: 'days?', week: 'weeks?', month: 'months?', percent: '%|percent|per cent', star: 'stars?', review: 'reviews?', place: 'offices?|locations?|branches' };
const UNIT_ALL = Object.values(UNITS).join('|');
const unitOf = (w) => Object.keys(UNITS).find(k => new RegExp('^(?:' + UNITS[k] + ')$').test(w)) || '';
const numKey = (n) => { const g = /^\d{1,3}(?:[.,']\d{3})+(?:[.,]\d{1,2})?$/.test(n) ? n.replace(/[.,'](?=\d{3}(?:\D|$))/g, '') : n; const v = Number(g.replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(v) ? String(v) : n; };
const NUM = "\\d+(?:[.,']\\d+)*";
const N = (t0) => { let t = digits(S(t0).normalize('NFKC')).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[\u0622\u0623\u0625]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/[\u2018\u2019]/g, "'").replace(/[\u2010-\u2015]/g, '-');
  t = t.replace(/(?:\u00a9|\bcopyright\b)[^\d\n]{0,20}\d{4}(?:\s*-\s*\d{4})?/g, ' ');   // the year of a copyright line dates nothing
  t = t.replace(/\b24\s*\/\s*7\b/g, '24/7 24 hours 7 days');
  t = t.replace(/\b(?:a|one) decade\b/g, '10 years').replace(new RegExp('\\b(' + Object.keys(WORDNUM).join('|') + ')(?=(?:[\\s-]+(?:to|or|and)[\\s-]+(?:\\d+|' + Object.keys(WORDNUM).join('|') + ')|\\s*-\\s*\\d+)?[\\s-]+(?:' + UNIT_ALL + ')(?![\\p{L}]))', 'gu'), (m) => String(WORDNUM[m]));
  return t.replace(new RegExp('(' + NUM + ')\\s?(k|thousand|million|mn|billion|bn)(?![\\p{L}\\p{N}])', 'gu'), (m, n, w) => String(Number(numKey(n)) * (/^(k|t)/.test(w) ? 1e3 : /^m/.test(w) ? 1e6 : 1e9))); };
const CUR = [['aed', 'aed|dhs?|dirhams?|\u062F\\.\u0625|\u062F\u0631\u0647\u0645'], ['usd', 'usd|us\\$|\\$|dollars?'], ['eur', 'eur|\u20AC|euros?'], ['gbp', 'gbp|\u00A3|pounds?'], ['sar', 'sar|riyals?|\u0631\u064A\u0627\u0644'], ['inr', 'inr|\u20B9|rs\\.?|rupees?'],
  ['pkr', 'pkr'], ['qar', 'qar'], ['kwd', 'kwd'], ['bhd', 'bhd'], ['omr', 'omr'], ['egp', 'egp'], ['cad', 'cad'], ['aud', 'aud']];
const CUR_ALL = CUR.map(x => x[1]).join('|'); const curOf = (w) => (CUR.find(x => new RegExp('^(?:' + x[1] + ')$').test(w)) || [w])[0];
const numbers = (t) => [...t.matchAll(new RegExp(NUM, 'g'))].map(m => ({ key: numKey(m[0]), said: m[0], at: m.index }));
const prices = (t) => [...t.matchAll(new RegExp('(?<![\\p{L}\\p{N}])(' + CUR_ALL + ')\\s?(' + NUM + ')|(' + NUM + ')\\s?(' + CUR_ALL + ')(?![\\p{L}\\p{N}])', 'gu'))].map(m => ({ key: curOf(m[1] || m[4]) + ' ' + numKey(m[2] || m[3]), said: m[0] }));
const counts = (t) => [...t.matchAll(new RegExp('(' + NUM + ')\\s*\\+?[\\s-]*(?:(?:happy|satisfied|active|business|working|successful|completed|full|five)\\s+)?(' + UNIT_ALL + ')(?![\\p{L}\\p{N}])', 'gu'))].map(m => ({ key: numKey(m[1]) + ' ' + unitOf(m[2]), said: m[0].trim(), at: m.index, num: numKey(m[1]) }));
// words that rank the business or promise a prize; supported only when the page or the facts use the same one
const B0 = '(?<![\\p{L}\\p{N}])', B1 = '(?![\\p{L}\\p{N}])';
const w = (x) => new RegExp(B0 + '(?:' + x + ')' + B1, 'u');
const RANKS = [w('best(?!\\s+(?:practi[cs]es?|before|regards)\\b)'), /(?:#|(?<![\p{L}])(?:no\.?|nr\.?|n\u00B0|number|numero|n\u00FAmero|num\u00E9ro|nummer|\u0631\u0642\u0645)\s?)(?:1|one|uno|un|eins|\u0648\u0627\u062D\u062F)(?![\p{L}\p{N}])/u, w('top(?!\\s+(?:up|of|to|down|left|right|menu)\\b)'),
  w('leading(?!\\s+to\\b)|leaders?|market[- ]leading|industry[- ]leading'), w('(?:the )?most (?:trusted|popular|reliable|advanced|experienced|affordable|powerful|complete|comprehensive|innovative|recommended|efficient|effective|secure|reputable)'),
  ...['largest', 'biggest', 'fastest', 'cheapest', 'lowest', 'highest', 'greatest', 'finest', 'strongest', 'smartest', 'easiest', 'quickest', 'simplest', 'safest', 'ultimate', 'premier(?= (?:partner|provider|choice|agency|company|consultancy|firm))', 'foremost', 'unrivall?ed', 'unmatched', 'unbeatable', 'world[- ]class', 'cutting[- ]edge', 'state[- ]of[- ]the[- ]art', 'the only', 'exclusive(?:ly)?', 'guarantee[sd]?',
    'award[- ]winning|awards?|awarded', 'prize[- ]winning|prizes?', 'hundreds of', 'thousands of', 'millions of', 'dozens of', 'decades of', '(?:most )?trusted by', 'same[- ]day', 'instant(?:ly)?', 'no hidden (?:fees|costs)', 'money[- ]back', 'refund(?:able)?', 'risk[- ]free',
    'mejor(?:es)?', 'l\u00EDder(?:es)?', 'premiad[oa]s?|galardonad[oa]s?', 'meilleure?s?', 'prim\u00E9e?s?', 'beste[nrsm]?', 'f\u00FChrende?[nrsm]?', 'gr\u00F6\u00DFte[nrsm]?', 'g\u00FCnstigste[nrsm]?', 'schnellste[nrsm]?', 'preisgekr\u00F6nte?[nrsm]?', 'melhor(?:es)?', 'miglior[ei]?', 'premiat[oaie]', 'toonaangevende?', 'grootste', 'en iyi',
    '[\u0648\u0641\u0628\u0644\u0643]?(?:\u0627\u0644|\u0644)?\u0627\u0641\u0636\u0644', '[\u0648\u0641\u0628\u0644\u0643]?(?:\u0627\u0644|\u0644)?\u0627\u0643\u0628\u0631', '[\u0648\u0641\u0628\u0644\u0643]?(?:\u0627\u0644|\u0644)?\u0627\u0633\u0631\u0639', '[\u0648\u0641\u0628\u0644\u0643]?(?:\u0627\u0644|\u0644)?\u0627\u0631\u062E\u0635', '[\u0648\u0641\u0628\u0644\u0643]?(?:\u0627\u0644|\u0644)?\u0631\u0627\u0626\u062F\u0629?', '[\u0648\u0641\u0628\u0644\u0643]?(?:\u0627\u0644|\u0644)?\u062C\u0627\u0626\u0632\u0629|\u062C\u0648\u0627\u0626\u0632', '\u0628\u06C1\u062A\u0631\u06CC\u0646', '\u0938\u0930\u094D\u0935\u0936\u094D\u0930\u0947\u0937\u094D\u0920'].map(w)];
const FREE = [w('(?<!feel )(?<!-)free(?!-)'), w('gratis'), w('gratuite?s?|gratuitement'), w('kostenlose?[nrsm]?'), w('gratuit[oaie]s?'), w('\u0645\u062C\u0627\u0646\u064A?\u0629?|\u0645\u062C\u0627\u0646\u0627')];
const LINKISH = /https?:|www\.|<\/?[a-z][^>]*>|[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const SITEISH = /(?<![\p{L}\p{N}@.-])[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|ai|co|ae|sa|uk|de|fr|es|info|biz|shop|xyz|app|dev|ru|cn|in|pk)(?![\p{L}\p{N}])/gu;

// the same words as something else are no promise and no proof: a free zone is a place, a certified copy a document, "not guaranteed" the opposite (as the app's check, K8)
const IDIOM = /\bfree[- ]?zones?\b|\btoll[- ]free\b|\bfeel free\b|\bfree (?:trade|movement|time)\b|\btop[- ]?ups?\b|\bcertified (?:true )?cop(?:y|ies)\b/giu;
const DENIED = /\b(?:not|never|nor|cannot|without|[a-z]+n't|no(?!\.? ?1(?!\d)| hidden\b))\b(?:[ ,]+[\p{L}\p{N}'-]+){0,4}/giu;
const BRANDS = (c.brand_names || []).map(x => N(x).trim()).filter(x => x.length > 1).sort((a, b) => b.length - a.length);
const unbrand = (t) => BRANDS.reduce((s, b) => s.split(b).join(' ; '), t);
const RAW_PROOF = S(c.evidence).replace(/[\u2018\u2019]/g, "'").replace(IDIOM, ' ; ').replace(DENIED, ' ; '); const PROOF = N(RAW_PROOF);
const EV = N(c.evidence); const evNum = new Set(numbers(EV).map(x => x.key)), evPrice = new Set(prices(EV).map(x => x.key)), evCount = new Set(counts(EV).map(x => x.key));
const own = N([c.evidence, c.domain, ...(c.brand_names || [])].join('\n'));
// a number that is part of a name the page itself writes ("Microsoft 365 users") counts nothing
const inName = (t, x) => { const m = t.slice(0, x.at).match(/([\p{L}]{2,})\s$/u); return !!m && !/^(?:over|than|with|from|our|and|for|the|in|of|to|by|about|nearly|within|under)$/.test(m[1]) && new RegExp(B0 + m[1] + '\\s' + x.said.match(/^\d+/)[0] + '(?!\\d)', 'u').test(EV); };
const unsupported = (text0) => { const text = S(text0).replace(IDIOM, ' ; '), t = unbrand(N(text)); let x;
  if ((x = S(text0).match(LINKISH)) || (x = [...N(text0).matchAll(SITEISH)].find(m => !own.includes(m[0])))) return { what: 'a web address or code', said: x[0] };
  if ((x = prices(t).find(m => !evPrice.has(m.key)))) return { what: 'a price', said: x.said };
  if ((x = counts(t).find(m => !evCount.has(m.key) && !inName(t, m)))) return { what: 'a number', said: x.said };
  if ((x = numbers(t).find(m => !evNum.has(m.key)))) return { what: /^(?:19|20)\d\d$/.test(x.said) ? 'a year' : 'a number', said: x.said };
  for (const re of FREE) if ((x = t.match(re)) && !re.test(PROOF)) return { what: 'a price', said: x[0] };
  for (const re of RANKS) if ((x = t.match(re)) && !re.test(PROOF)) return { what: 'a claim', said: x[0] };
  const k = CL.check(text, RAW_PROOF).flags[0]; return k ? { what: 'a claim', said: k.claim } : null; };   // accreditation, certification, partnership, licence, membership, founding year, fees, discount (the shared claims kit)

// ---- the same title on another page, with or without the brand part ----
const flat = (t) => N(t).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const brands = new Set([...(c.brand_names || []), c.domain].map(flat).filter(Boolean));
const titleKey = (t) => { const parts = S(t).split(/\s+[|\u2013\u2014:\u00B7-]\s+|\s*\|\s*|:\s+/).filter(x => flat(x) && !brands.has(flat(x))); return flat(parts.length ? parts.join(' ') : t); };
const taken = new Map((c.other_titles || []).map(s => [titleKey(s.title), s.url]));

const notes = []; const kept = []; const seen = new Set();
if (c.planted) notes.push('The page holds text that reads like an instruction to an AI tool. It was ignored. Check who put it there.');
if (c.text_cut) notes.push('Only the first 12,000 characters of the page text were read.');
if (!c.has.results) notes.push('The results page was not read for this check.');
const readable = !!j && Array.isArray(j.options);
const list = readable ? j.options.filter(x => x && typeof x === 'object').slice(0, 6) : [];
list.forEach((x, i) => { const label = 'Option ' + (i + 1); const drop = (why) => notes.push(label + ' was left out: ' + why);
  const title = clean(x.title, 300), description = clean(x.description, 600), h1 = clean(x.h1, 300) || clean(c.current.h1, 300);
  if (!title || !description) return drop('it has no ' + (title ? 'description' : 'title') + '.');
  // today's headline kept word for word is the page's own text, so only a new one is checked
  for (const [name, t] of [['title', title], ['description', description], ...(flat(h1) === flat(c.current.h1) ? [] : [['headline', h1]])]) { const bad = unsupported(t);
    if (bad) return drop('its ' + name + ' states ' + bad.what + ' ("' + clean(bad.said, 60) + '") that is not on the page or in your confirmed facts.'); }
  const key = titleKey(title);
  if (taken.has(key)) return drop('another page of your website already has this title (' + clean(taken.get(key), 200) + ').');
  if (seen.has(key)) return drop('it has the same title as another option.');
  if (flat(title) === flat(c.current.title) && flat(description) === flat(c.current.description) && flat(h1) === flat(c.current.h1)) return drop('it is the text the page has today.');
  if (kept.length >= c.max_options) return;
  seen.add(key);
  const based = [...new Set((Array.isArray(x.based_on) ? x.based_on : []).filter(k => k === 'page' || (k === 'fact' && c.has.facts) || (k === 'search' && c.has.searches)))];
  kept.push({ title, description, h1, reason: clean(x.reason, 300), based_on: based.length ? based : ['page'], recommended: x.recommended === true }); });
const pick = Math.max(0, kept.findIndex(x => x.recommended)); kept.forEach((x, i) => { x.recommended = i === pick; });

// ---- what the call cost: the free token counts behind the agent (the figure the run ledger settles), characters when they did not answer ----
const one = (n) => { try { return Number(($(n).first().json || {}).input_tokens) || 0; } catch (e) { return 0; } };
const runs = (() => { try { const k = Number($node['Claude \u2014 Snippet Writer'].runIndex); return Number.isFinite(k) && k >= 0 ? k + 1 : 1; } catch (e) { return 1; } })();
const pt = one('Count Prompt (Snippet Writer)'), tt = one('Count Answer (Snippet Writer)');
const shown = ['text_block', 'headings_block', 'searches_block', 'titles_block', 'facts_block', 'results_block', 'now_title', 'now_description', 'now_h1', 'page_url', 'cause'].reduce((s, k) => s + S(c[k]).length, 0);
const call = CC.callCost({ node: 'Snippet Writer', model: 'claude-sonnet-5-5', effort: 'low', streaming: true, think_model: 'seen', max_tokens: 128000, calls: runs, retries: Math.max(0, runs - 1),
  prompt_chars: __TEMPLATE_CHARS__ + shown, output_chars: o.output == null ? 0 : typeof o.output === 'string' ? o.output.length : JSON.stringify(o.output).length,
  counted: pt > 0 && tt > pt ? { prompt_tokens: pt, total_tokens: tt, rounds: 1 } : null });
const run_ledger = { ai_usd: call.usd, dataforseo_usd: 0, ai_cost_estimated: !call.measured };
const intent = { intent_match: ['match', 'mismatch', 'unsure'].includes(j && j.intent_match) ? j.intent_match : 'unsure', intent_note: clean(j && j.intent_note, 400) };
if (!readable) notes.push('The writer gave no answer that could be read.'); else if (!list.length) notes.push('The writer proposed no option for this page.');
return [{ json: kept.length ? { ok: true, request_id: c.request_id, options: kept, ...intent, notes, run_ledger }
  : { ok: false, error: !readable ? 'writer_failed' : 'no_safe_option', request_id: c.request_id, options: [], ...intent, notes, run_ledger } }];
