/*__SHINGLE__*/
/*__SITE_MODEL__*/
/*__LADDER_RULES__*/
/*__SITE_PAGES__*/
/*__DUP_TARGETS__*/
// Originality check (FIX_PLAN G5, 2026-10-13). Runs between *Content QA* and *Needs Revision?*, so a draft that repeats someone else's
// words -- or our own page's -- never reaches the customer: the quality check fails, the editor is sent in with the passage named, and the
// report says against which page and by how much.
// It compares the finished draft with the texts this run already fetched, so it costs nothing and calls nothing:
//   * the competitor pages the brief was written from (*Analyze Competitor Pages*, up to 9,000 characters each);
//   * the site's own pages this run read (*Collect Client Pages*: the existing page on the topic, the homepage, one related page -- the
//     inventory page that matches the keyword is read as the "existing" page, P2-5);
//   * the rest of the page inventory (D11 / SM.pages) by title and slug only -- no text of them is in hand, and fetching a whole site to
//     check one draft would cost more than it is worth. A near-identical target is reported as a duplicate target, not as overlap.
// Measure: the share of the draft's 8-word windows that a single page also carries (SHG). The page being improved is the exception: a
// rewrite is supposed to keep that page's text, so its overlap is reported and never counted as a failure.
const item = $input.first();
const d = item.json || {};
const qa = { ...(d.content_qa || {}) };
const warnings = Array.isArray(qa.warnings) ? [...qa.warnings] : [];

const S = (v) => String(v == null ? '' : v);
const bare = (u) => { const m = S(u).trim().match(/^https?:\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };
const keyOf = (u) => S(u).toLowerCase().replace(/[#?].*$/, '').replace(/\/+$/, '');
const THRESHOLD = (() => { const n = Number(d.originality_max_overlap_pct); return n > 0 && n <= 100 ? n : 15; })();

// ---- the draft, without the meta lines and the generated schema ----
const draftMd = S(d.output || d.page_markdown)
  .replace(/^(Title|Meta Description|Slug|Primary Keyword|Secondary Keywords|Production Brief):.*$/gim, '')
  .replace(/<script[\s\S]*?<\/script>/gi, '');
const draftShingles = SHG.shingles(draftMd);
const draftWords = SHG.words(draftMd).length;

// ---- the sources this run already has ----
const sources = [];
let competitors = [];
try { competitors = ($('Analyze Competitor Pages').first().json || {}).competitors || []; } catch (e) { competitors = []; }
if (!competitors.length && Array.isArray(d.competitors)) competitors = d.competitors;
const MIN_WORDS = 40;   // below this a page has no passage worth comparing; the 8-word window needs real sentences
for (const c of competitors) {
  const text = S(c && (c.content_full || c.content));
  if (text.split(/\s+/).filter(Boolean).length < MIN_WORDS) continue;
  sources.push({ kind: 'competitor', label: S(c.domain) || bare(c.url), url: S(c.url), rank: Number(c.rank) || null, text });
}
let clientPages = [];
try { clientPages = ($('Collect Client Pages').first().json || {}).client_pages || []; } catch (e) { clientPages = []; }
if (!clientPages.length && Array.isArray(d.client_pages)) clientPages = d.client_pages;
const improving = keyOf((d.existing_page && d.existing_page.url) || d.existing_page_url || '');
for (const p of clientPages) {
  const text = S(p && p.text);
  if (text.split(/\s+/).filter(Boolean).length < MIN_WORDS) continue;
  const isImproved = S(p.kind) === 'existing' || (!!improving && keyOf(p.url) === improving);
  sources.push({ kind: isImproved ? 'improved' : 'own', label: S(p.url) || S(p.kind), url: S(p.url), rank: null, text });
}

// ---- overlap per source ----
const sets = sources.map(s => SHG.setOf(s.text));
const commonSet = SHG.common(sets, 3);   // phrasing most of the pages use: reported, never counted as copying from one page
const measured = sources.map((s, i) => {
  const r = SHG.compare(draftShingles, null, { sourceSet: sets[i], passages: 2 });
  const commonHits = draftShingles.filter(sh => sets[i].has(sh) && commonSet.has(sh)).length;
  return { source: s.label, url: s.url, kind: s.kind, rank: s.rank, overlap_pct: r.overlap_pct, matched_windows: r.matched,
    common_windows: commonHits, longest_passage_words: r.longest_words, passages: r.passages };
}).sort((a, b) => b.overlap_pct - a.overlap_pct);

// ---- the rest of the inventory: a page aimed at the same search, checked by title and slug (no text of it in hand) ----
// CR23 (section 202, D6): the model the run carries first (Own Coverage (Run) merged our own published pages into it), then the Site Model
// node's; both through SP.siteModel, so a page of ours the inventory has not read yet is seen here too. The separate Publish Check and
// Page Finalize workflows have neither: the check then says "not checked" instead of a silent 0 (inventory_checked false).
let MODEL0 = (d.site_model && typeof d.site_model === 'object') ? d.site_model : null;
if (!MODEL0) { try { MODEL0 = $('Site Model').first().json.site_model || null; } catch (e) {} }
const rowsOC = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error); } catch (e) { return []; } };
const MODEL = MODEL0 ? SP.siteModel(MODEL0, rowsOC('Load Drafts (Run)'), rowsOC('Load Ladders (Run)'), { domain: S(d.domain) }) : null;
// W0-D (page-quality 2026-10-29): the rule is the kit DUP (v5/code/_dup_targets.js), the one *Parse Verdict* now applies BEFORE the
// brief; this late check stays as the safety net. Two refinements, both only ever removing a match: a page that shares only the site's
// common words is not a duplicate (the weighted share), and the ladder's planned address for this very page is never its own duplicate.
const readKeys = new Set(sources.map(s => keyOf(s.url)).filter(Boolean));
// client reports 2026-11-10 (section 184B): the run's market travels to the rule (a page aimed at another country's search is not a duplicate),
// and a page written for an AI answer is judged as *Parse Verdict* judges it before the brief: a page of the site that shares its keyword
// words is ADVICE (link the two), never a blocker. The AI growth plan chose "a new answer page" for that question after matching the
// question against the site's pages; the late check holding it as "Not ready, same search" contradicted it (devaicon.com, run 12467).
let marketOC = S(d.country); if (!marketOC) { try { marketOC = S(($('Normalize Input').first().json || {}).country); } catch (e) { marketOC = ''; } }
let aiOC = d.ai_target && typeof d.ai_target === 'object' && S(d.ai_target.question) ? d.ai_target : null;
if (!aiOC) { try { const at0 = ($('Parse Brief').first().json || {}).ai_target; aiOC = at0 && typeof at0 === 'object' && S(at0.question) ? at0 : null; } catch (e) { aiOC = null; } }
const DT = MODEL ? DUP.targets(d.keyword, SM.pages(MODEL), { skip: [...readKeys, improving], self: [d.ladder_target_url || ''], self_aware: true, market: marketOC }) : { targets: [], other_market: [] };
// client reports 2026-11-16 (INV1 F2 / F3): the blanket exemption of AI pages (184B) is gone. An AI page is checked on its own question's
// search (the run's keyword) like any page, so a page of the same market that owns that search is a duplicate (techand.ai's AI guide beside
// the ladder's page for "crm service provider in uae"); a page of another market stays advice (devaicon's UAE question beside its Pakistan page).
// LR28 E (section 212, devaicon content logs 76 / 78 / 79): an improve run is held only by a page that holds the search MORE than the page it
// improves, by the one rule the plan used (SP.searchHolder: the page Google shows most first, then indexed, then the ladder's page, the title
// words only as a tie-break; a page another search owns is never "the same search"). A weaker page of the same search is advice (link it,
// merge it later), a page of another search is not mentioned. A new page keeps the rule as it was.
const HOLD_OC = (MODEL && improving) ? SP.searchHolder({ keyword: S(d.keyword), improving: (d.existing_page && d.existing_page.url) || d.existing_page_url || '', targets: DT.targets, self: [S(d.ladder_target_url)].filter(Boolean),
  pages: SM.pages(MODEL), logs: rowsOC('Load Drafts (Run)'), ladders: rowsOC('Load Ladders (Run)'), settings: rowsOC('Load Ladder Settings (Run)'), market: marketOC, source: aiOC ? 'ai' : '' }) : null;   // review L4: the plan's own source value
// review M1: when the page improved is not a candidate (home, a redirected or gone address, a copy, another search's page) the old rule holds
const aboveOC = HOLD_OC && HOLD_OC.improving_candidate ? new Set(HOLD_OC.above.map(c => keyOf(c.url))) : null;
const duplicate_targets = aboveOC ? DT.targets.filter(t => aboveOC.has(keyOf(t.url))) : DT.targets;
// CR23 (build section 203, PLAN D6): the Publish Check and Page Finalize workflows have no Site Model, so this rule saw no page and said
// "0 pages for the same search" as if it had looked. Without a page list it now says it did not check, and why (never a silent 0).
const sameSearchChecked = !!MODEL;
const duplicate_advice = (DT.other_market || []).map(x => ({ ...x, why: 'other_market' }));
// LR28 E: the weaker pages of the same search beside the page this run improves (never a hold)
const weakerOC = HOLD_OC && HOLD_OC.improving_candidate ? DT.targets.filter(t => HOLD_OC.below.some(c => keyOf(c.url) === keyOf(t.url))).map(t => { const c = HOLD_OC.below.find(z => keyOf(z.url) === keyOf(t.url)) || {}; return { ...t, why: 'weaker_same_search', impressions: c.impressions || 0, indexed: !!c.indexed }; }) : [];
duplicate_advice.push(...weakerOC);

const worst = measured.filter(m => m.kind !== 'improved')[0] || null;
const failing = worst && worst.overlap_pct > THRESHOLD ? worst : null;
const improved = measured.find(m => m.kind === 'improved') || null;
const originality = {
  threshold_pct: THRESHOLD,
  window_words: SHG.N,
  draft_words: draftWords,
  draft_windows: draftShingles.length,
  pages_compared: measured.length,
  competitor_pages: sources.filter(s => s.kind === 'competitor').length,
  own_pages: sources.filter(s => s.kind !== 'competitor').length,
  inventory_pages_by_title: sameSearchChecked ? duplicate_targets.length : null,
  same_search_check: sameSearchChecked ? { checked: true } : { checked: false, reason: 'no list of the website\'s pages was available here, so other pages aimed at this search were not checked' },
  top_overlaps: measured.slice(0, 5),
  highest_pct: worst ? worst.overlap_pct : null,
  highest_source: worst ? worst.source : null,
  improved_page: improved ? { source: improved.source, overlap_pct: improved.overlap_pct } : null,
  duplicate_targets,
  duplicate_advice,
  inventory_checked: !!MODEL,   // CR23 (D6): false = the site's pages were not available to this check (never read as "no duplicate")
  ...(MODEL ? {} : { inventory_note: 'not checked: the list of your website\'s pages was not available to this check, so another page aimed at the same search could not be looked for' }),
  passed: !failing,
  basis: measured.length
    ? 'the share of the draft\'s ' + SHG.N + '-word windows found on one page, measured against ' + measured.length + ' page(s) this run read ('
      + sources.filter(s => s.kind === 'competitor').length + ' competitor, ' + sources.filter(s => s.kind !== 'competitor').length + ' of this site)'
    : 'no page text was available in this run, so nothing could be compared'
};
if (!measured.length) originality.passed = null;   // unknown is not a pass: the report says it could not be checked

// ---- what the editor and the customer are told ----
if (failing) {
  const p = failing.passages[0];
  const who = failing.kind === 'competitor' ? 'the competitor page ' + failing.source : 'this site\'s own page ' + failing.source;
  warnings.push('Originality: ' + failing.overlap_pct + '% of this draft is word for word the same as ' + who
    + ' (limit ' + THRESHOLD + '%; longest identical run ' + failing.longest_passage_words + ' words'
    + (p ? ': "' + p.text + '"' : '') + '). Rewrite those passages in our own words and from our own angle'
    + (failing.kind === 'competitor' ? '; never reuse a competitor\'s sentences, lists or table rows.'
      : '; two pages of the same site with the same text compete with each other: either make this page clearly different or improve that page instead.'));
}
for (const m of measured.filter(x => x.kind !== 'improved' && x !== failing && x.overlap_pct > THRESHOLD * 0.67).slice(0, 2)) {
  warnings.push('Originality: ' + m.overlap_pct + '% of this draft also appears on ' + m.source + ' (under the ' + THRESHOLD + '% limit, worth a read before publishing)');
}
if (duplicate_targets.length) {
  warnings.push(aiOC ? 'Your page ' + duplicate_targets[0].url + ' is already the page for "' + S(d.keyword) + '". To win this AI answer, publish this text as an improvement of that page for the question rather than as a second page for the same search'
    : 'This site already has a page aimed at the same search: ' + duplicate_targets.map(x => x.url).join(', ')
    + '. Improve that page instead of publishing a second one, or make clear in the brief how this page is different (its text could not be compared: it was not read in this run)');
}

for (const x of weakerOC.slice(0, 2)) warnings.push('Your website also has ' + x.url + ' for this search. It does no better in Google for this search than the page this text improves, so that page stays the one for this search: link ' + x.url + ' from it, or merge it into it later if it adds nothing');
for (const x of duplicate_advice.filter(z => z.why === 'other_market').slice(0, 2)) warnings.push('Your website also has ' + x.url + ', aimed at searches in ' + (x.places || []).join(', ') + '. This page is for another market, so it is not the same search: link the two pages to each other');
qa.originality = originality;
qa.warnings = warnings;
// CT-FIX (review item 14): the next step said "Then publish it." beside the warning that the site already has a page for this search.
if (duplicate_targets.length && qa.quality && typeof qa.quality === 'object' && /Then publish it\./.test(String(qa.quality.next_step || ''))) {
  qa.quality = { ...qa.quality, next_step: String(qa.quality.next_step).replace('Then publish it.', 'Then, rather than publishing a second page for the same search, use it to improve ' + duplicate_targets[0].url + ' (or say in the brief how this page differs).') };
}
if (failing) {
  qa.passed = false;
  qa.passed_copy = false;
  qa.editor_needed = true;
  // B3-3 (2026-10-15, benchmark area 3): *Content QA* finalises the delivery gate -- `quality`, `not_ready`, `quality_label`,
  // `publishable`, the reasons -- and this node runs AFTER it, so flipping `passed` alone left every one of them saying the opposite.
  // Proven on the node code: a draft 100% identical to a competitor page, failing on the last round, came out of here with
  // `publishable: true`, `not_ready: false` and `quality.label: "passed the quality check"`. Those fields are what the Word file's
  // status line, the `-DRAFT` file name, the package's "DID NOT PASS" banner, meta.json, the callback and the app all read, so a
  // plagiarised page was delivered labelled as having passed. A gate that fails has to refuse; it must never only be a label.
  const roundsLeft = Math.max(0, Number(qa.rounds_left) || 0);
  const whose = failing.kind === 'competitor' ? 'the competitor page ' : 'this site\'s own page ';
  const reason = 'it repeats ' + failing.overlap_pct + '% of ' + whose + failing.source + ' word for word (the limit is ' + THRESHOLD + '%)';
  qa.publishable = false;
  qa.not_ready = !roundsLeft;
  qa.quality_label = roundsLeft ? 'needs another editing round before it can be published'
    : 'did not pass the quality check, so it is not ready to publish';
  qa.not_ready_reasons = !roundsLeft
    ? [reason, ...(Array.isArray(qa.not_ready_reasons) ? qa.not_ready_reasons : [])].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 6)
    : (Array.isArray(qa.not_ready_reasons) ? qa.not_ready_reasons : []);
  qa.quality = { ...(qa.quality && typeof qa.quality === 'object' ? qa.quality : {}),
    passed: false, publishable: false, not_ready: qa.not_ready, label: qa.quality_label, reasons: qa.not_ready_reasons,
    // 2026-10-21: what to do is an edit by hand, never a paid re-run (Content QA's next_step, with the repeated passages first)
    next_step: roundsLeft ? '' : 'Finish this draft by hand: rewrite the passages it repeats from ' + failing.source + ' in your own words' + ((qa.quality || {}).next_step ? ', and ' + String(qa.quality.next_step).replace(/^Finish this draft by hand:\s*/, '') : '. Then publish it. You do not need a new run for these edits: a new run writes a whole new page and is charged again.'),
    fix_by: roundsLeft ? '' : 'edit',
    note: roundsLeft ? '' : 'The editor had ' + (Number(qa.max_rounds) || 1) + ' round(s) and the page still repeats another page word for word: it is delivered as a draft to finish by hand, not as a page to publish as it is.' };
}
return [{ json: { ...d, content_qa: qa } }];
