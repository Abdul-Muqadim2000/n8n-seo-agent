/*__SITE_MODEL__*/
/*__FIT_GATE__*/
/*__OWN_COVER__*/
/*__LADDER_RULES__*/
/*__SITE_PAGES__*/
// A-5 / A-23 (2026-10-17, re-rating execs 760 / 765): what the site already holds on this keyword's topic, read ONCE before the verdict.
// The keyword report "erp system dubai" told the owner to build a Dynamics 365 Business Central / Finance & Operations service page beside
// the two live pages for exactly that, and the verdict "e invoicing software uae" folded five planned pages of the site's own ladder into
// the page it said to improve - the keyword path had never loaded the site's ladders or drafts. This node does, after *Prepare Keyword
// Run*: the ladders (read back through the fit gate, archived ladders and set-aside rungs out, each with the ladder's own status), the
// content log's unpublished drafts and the inventory pages on the topic (SM.pageScore), and hands them on as `own_coverage` (Parse Verdict
// checks the advice against it) and `own_coverage_text` (the Verdict Agent reads it). It never stops the run: a load that failed is "not
// read" and the advice is then unchecked, which the verdict says.
const item = $('Prepare Keyword Run').first().json;
const rowsOf = (name) => { try { return $(name).all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error && Object.keys(r).length); } catch (e) { return null; } };
const ladRows = rowsOf('Load Ladders (Run)'), setRows = rowsOf('Load Ladder Settings (Run)'), logRows = rowsOf('Load Drafts (Run)');
const kw = String(item.keyword || '');
const fitCtx = { own_domain: item.domain || '', competitors: (Array.isArray(item.competitors) ? item.competitors : []).map(String), protect: [kw, String(item.ladder_head || '')] };
// INVARIANTS rule 2: a stored rung is read back through the gate it was written through (a competitor brand stays out of "your ladder")
const ladders = OWN.ladders((ladRows || []).filter(r => fitStored(r, { ...fitCtx, protect: [...fitCtx.protect, String(r.head_keyword || '')] }).ok), setRows || [], { domain: item.domain || '' });
const drafts = OWN.drafts(logRows || [], { domain: item.domain || '' });
// CR23 (build section 202): our own published pages are pages of the site from the minute we see them (SP.siteModel: the inventory + the
// content log's and the ladders' published pages), and the page this run writes is decided HERE, once, by the one rule (SP.pageAction):
// the page the caller named, else the ladder's planned address when it is a live page (techand.ai exec 14919: "Write now" sent no existing
// page and a new guide was written beside the live service page the ladder meant to improve), else our own live page of the same search
// (ADOPT), else a new page. A page run carries the decision on (existing_page_url / ladder_target_url), so every later node, the content log
// and the ladder row follow it whatever the caller sent; `page_choice: 'new'` (a person who chose a separate page) is the only way to a second page.
const model0 = item.site_model && typeof item.site_model === 'object' ? item.site_model : null;
const model = model0 ? SP.siteModel(model0, logRows || [], ladRows || [], { domain: item.domain || '' }) : null;
const S0 = (v) => String(v == null ? '' : v).trim();
const writesPA = item.include_content === true && !item.verdict_only && S0(item.mode || 'keyword') === 'keyword';
const homePA = SM.siteUrl(model || { domain: item.domain || '' }, '/').replace(/\/+$/, '');
const page_action = kw ? { ...SP.pageAction({ keyword: kw, market: S0(item.country), home: homePA, domain: item.domain || '', ladder_id: item.ladder_id, ladder_rung: item.ladder_rung,
  ladder_target_url: item.ladder_target_url, existing_page_url: item.existing_page_url, pages: model ? SM.pages(model) : [], logs: logRows || [], ladders: ladRows || [], settings: setRows || [], choice: item.page_choice,
  // CR23 fix round (REVIEW_ENGINE H2 / H3): an AI question run may improve the page of the search it asks about (SP.mayRefresh's question rule); any other run only its own search's page
  source: item.ai_target && typeof item.ai_target === 'object' ? 'ai' : '',
  // LR28 E review H2: only a fully automatic run may move to a page that is stronger for this search (a page a person named is kept)
  automatic: /^(cadence|ladder|tracker|casestudy|audit):/.test(S0(item.client_ip).toLowerCase()) }),
  read: { ladders: ladRows !== null, logs: logRows !== null, pages: !!model }, applied: false } : null;
const takePA = !!page_action && writesPA;
const pageFields = !takePA ? {} : (() => { const o = {}; page_action.applied = true;
  if (page_action.action === 'improve' && !S0(item.existing_page_url)) { o.existing_page_url = page_action.existing_url; o.existing_page_source = page_action.source; }
  // REVIEW_ENGINE H2 b: a named page another search owns is not rewritten: the run writes a page of its own and says why (the app warned)
  else if (page_action.owner_refused && S0(item.existing_page_url) && page_action.action === 'new') { o.existing_page_url = ''; o.existing_page_source = ''; o.existing_page_refused = page_action.owner_refused; }
  // LR28 E (section 212): the page the caller named is not the page for this search by the last check's rule, another live page is: that page
  // is improved at its own address (page_action.search_page says which and why), the named page stays as it is
  else if (page_action.action === 'improve' && S0(item.existing_page_url) && LRU.urlKey(page_action.existing_url) !== LRU.urlKey(S0(item.existing_page_url))) { o.existing_page_url = page_action.existing_url; o.existing_page_source = page_action.source === 'search_page' ? 'search_page' : 'named'; if (page_action.search_page) o.existing_page_planned = S0(item.existing_page_url); }   // a named copy / a page merged into another: the kept page is improved
  else o.existing_page_source = S0(item.existing_page_url) ? 'named' : '';
  if (S0(item.ladder_id) && page_action.url && LRU.urlKey(page_action.url) !== LRU.urlKey(item.ladder_target_url)) { o.ladder_target_url = page_action.url; o.ladder_target_url_planned = S0(item.ladder_target_url); }
  return o; })();
const pages = !model || !kw ? [] : SM.pages(model).filter(p => !SM.isListing(p.url)).map(p => ({ url: SM.canonUrl(model, p.url), title: String(p.title || p.h1 || '').replace(/\s*[|–—-]\s*[^|–—-]{1,24}$/, '').trim(), score: SM.pageScore(p, kw) }))
  .filter(p => p.score != null && p.score >= 0.5).sort((a, b) => b.score - a.score).slice(0, 8);
const own_coverage = { read: { ladders: ladRows !== null, drafts: logRows !== null, pages: !!model }, ladders, drafts, pages, own_pages: SP.ownPages(logRows || [], ladRows || [], { domain: item.domain || '' }).slice(0, 40).map(p => ({ url: p.url, keyword: p.keyword, kind: p.kind, title: p.title })),
  self: { ladder_id: String(item.ladder_id || ''), keyword: kw, target_url: String(item.ladder_target_url || '') } };
return [{ json: { ...item, ...(model ? { site_model: model } : {}), ...pageFields, page_action, own_coverage, own_coverage_text: OWN.text(own_coverage, kw) } }];
