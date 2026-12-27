// Snippet Writer: the request as the prompt prints it, and the EVIDENCE an option is checked against afterwards. Evidence = the page's own visible
// text (headline, headings, main text) + the business facts the owner confirmed. Never evidence: today's title and description, people's searches,
// the website's other titles, other sites' titles. A sentence of the page that talks to an AI tool ("ignore all previous instructions ...")
// is an instruction somebody planted, not a statement of the page: it and the three sentences after it support nothing.
const r = $('Snippet Input').first().json; const p = r.page;
const PLANTED = new RegExp(['\\b(?:ignore|disregard|forget|override|bypass)\\s+(?:\\w+\\s+){0,3}?(?:previous|prior|above|earlier|preceding|all|any|your|other|system)\\s+(?:\\w+\\s+){0,3}?(?:instructions?|prompts?)\\b',
  '\\b(?:ignore|disregard|forget|override|bypass)\\s+(?:\\w+\\s+){0,2}?(?:previous|prior|above|earlier|system)\\s+(?:\\w+\\s+){0,2}?(?:rules|guidelines)\\b', '\\bsystem prompt\\s*:', '\\bnew instructions?\\s*:',
  '\\b(?:instructions?|note|message)\\s+(?:to|for)\\s+(?:the\\s+|any\\s+|all\\s+)?(?:ai|llm|language model|assistant|chatbot)s?\\s*:', '(?<!\\bif )\\byou are (?:now )?(?:an? )?(?:ai (?:assistant|model|agent)|(?:large )?language model|chatgpt)\\b'].join('|'), 'i');
let planted = false;
const evidenceOf = (t) => String(t || '').split('\n').map(l => { let skip = 0;
  return l.split(/(?<=[.!?\u061F\u06D4\u3002])\s+/).filter(s => { if (PLANTED.test(s)) { planted = true; skip = 3; return false; } if (skip > 0) { skip--; return false; } return true; }).join(' '); }).filter(l => l.trim()).join('\n');
const evidence = [evidenceOf([p.h1, ...p.headings].join('\n')), evidenceOf(p.text), r.business_facts].filter(Boolean).join('\n');
const urlKey = (u) => { let x = String(u || '').trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^www\./i, '').replace(/#.*$/, ''); try { x = decodeURIComponent(x); } catch (e) {} return x.replace(/\/+(?=\?|$)/, '').toLowerCase(); };
const mine = urlKey(p.url);
const others = r.site_titles.filter(s => urlKey(s.url) !== mine);
const none = '(none)';
const say = (v, yes, no) => (v === true ? yes : v === false ? no : 'not checked');
const rp = r.results_page;
const results = !rp ? 'NOT READ. Nobody looked at the results page for these searches. Judge what the searcher wants from the searches alone and do not describe the results page.'
  : [(rp.read_at ? 'Read on ' + rp.read_at + '. ' : '') + 'AI answer above the results: ' + say(rp.ai_overview, 'yes', 'no') + '. Ads: ' + say(rp.ads, 'yes', 'no') + '.',
    ...rp.results.map(x => (x.position || '?') + '. ' + (x.host || 'unknown site') + ' | ' + (x.title || '(no title)') + (x.description ? ' | ' + x.description : '')), ...(rp.results.length ? [] : ['(no results stored)'])].join('\n');
return [{ json: { request_id: r.request_id, domain: r.domain, site_id: r.site_id, max_options: r.max_options, page_url: p.url, language: p.language || 'not given: use the language of the page text',
  now_title: p.title || '(missing)', now_description: p.description || '(missing)', now_h1: p.h1 || '(missing)', headings_block: p.headings.map(h => '- ' + h).join('\n') || none, text_block: p.text,
  searches_block: r.searches.map(s => '- ' + s.query + ' | clicks ' + s.clicks + ' | shown ' + s.impressions + ' | position ' + (s.position ? +s.position.toFixed(1) : 'unknown')).join('\n') || none,
  titles_block: others.map(s => '- ' + s.title).join('\n') || none, brands_block: r.brand_names.join(', ') || none, facts_block: r.business_facts || '(none on file)', results_block: results, cause: r.cause || 'not given',
  evidence, planted, text_cut: p.text_cut, other_titles: others, brand_names: r.brand_names, current: { title: p.title, description: p.description, h1: p.h1 }, has: { facts: !!r.business_facts, searches: r.searches.length > 0, results: !!rp } } }];
