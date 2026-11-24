// F-A1 / A-20 (2026-10-17, re-rating exec 771): one state machine for a ladder page. The page run of "it consulting dubai" wrote its
// seo_content_log row as `not_ready` (the last quality round failed) while the seo_ladders row the ladder had set to `writing` stayed
// `writing` - two tables, two answers for one page. INVARIANTS rule 4: planned -> writing -> written / not_ready -> published, each step on
// evidence. The evidence here is the content-log row this run has just SAVED (*Save Content Log (Run)* answered with a row, not an error):
// the ladder row takes the same state, with the quality reasons in `status_note` when it failed. Only a row that is `writing` moves (the
// update matches status 'writing'), so a published page that is being refreshed is never set back, and a row nobody started is not touched.
const d = $('Normalize Input').first().json || {};
let row = {}; try { row = ($('Content Log Row').first() || {}).json || {}; } catch (e) { row = {}; }
const m = String(d.client_ip || '').match(/^ladder:\s*(.+)$/i);
const ladder_id = String(d.ladder_id || (m ? m[1] : '') || '').trim();
const keyword = String(d.keyword || '').trim();
if (!ladder_id || !keyword) return [{ json: { skip: true, reason: 'not a ladder page run: no ladder row to follow' } }];
// LADDER PACKAGE (2026-11-09, rule 4): a ladder page run Parse Verdict HELD (an AVOID or clearly-low verdict stops a ladder page, automatic or
// not; a person-started run also waits on a duplicate) wrote no page. Its row used to stay `writing` for ever (techand.ai "what is a crm
// company", 11-05): it goes to `stopped` with the reason, on the evidence of the saved `held` content-log row, and only "Write it anyway"
// (a run with hold_ack) writes it.
let PVL = {}; try { PVL = ($('Parse Verdict').first() || {}).json || {}; } catch (e) { PVL = {}; }
// review M3 (2026-11-10): a ladder stop is its own evidence that nothing was written (the hold IS the decision), so the row moves even when
// the content log kept an older row for the keyword (Content Log Row skips a held run when the keyword already had a page); any other hold
// still needs its saved `held` content-log row
const ladderStopL = PVL.verdict_hold === true && !!(PVL.hold && PVL.hold.ladder_stop);
// CR23 (section 202, D4): the row records what the run decided about its page (Own Coverage (Run), SP.pageAction): the page it improves
// (improves_url, page_exists), the address it moved from (a copy -> its original, a planned address -> our own page of the same search) and
// the consolidation steps (consolidate_json, merged with what the row already holds). A row the run did not touch keeps its values.
let PAL = null; try { PAL = (($('Own Coverage (Run)').first() || {}).json || {}).page_action || null; } catch (e) { PAL = null; }
const rowsL = (() => { try { return $('Load Ladders (Run)').all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error); } catch (e) { return []; } })();
const normL = (x) => String(x || '').toLowerCase().trim();
const priorL = rowsL.find(r => String(r.ladder_id || '') === ladder_id && normL(r.keyword) === normL(keyword)) || {};
const jarr = (v) => { if (Array.isArray(v)) return v; try { const a = JSON.parse(String(v || '[]')); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const keyL = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
// CR23 fix round (ADDENDUM 2 R1 / ADDENDUM 3, REVIEW_ENGINE H1 / M2): consolidate_json is the one consolidation's answer for this row's page,
// RECOMPUTED (SP.consolidation through SP.pageAction), never appended to an older answer, so a pair can never be stored in both directions;
// a pair our check or the client already closed (done_at) stays done. target_url follows the page kept for the search; improves_url is
// never overwritten (set once, at plan or run time); a page the person chose to write separately (page_choice 'new') does not exist yet.
const keepOf = (wrote) => {
  const pa = wrote && PAL && PAL.applied ? PAL : null;   // a stopped run wrote nothing: the row keeps its page, only the steps are refreshed
  const at = new Date().toISOString();
  const prior = jarr(priorL.consolidate_json).filter(x => x && typeof x === 'object');
  const doneP = prior.filter(x => String(x.done_at || '').trim());
  const doneK = new Set(doneP.map(x => keyL(x.from)));
  const cons = [...doneP];
  for (const c of ((PAL && PAL.applied && PAL.consolidate) || [])) if (c && c.from && c.to && !doneK.has(keyL(c.from)) && !cons.some(x => keyL(x.from) === keyL(c.from))) {
    const was = prior.find(x => keyL(x.from) === keyL(c.from) && keyL(x.to) === keyL(c.to));   // the same pair keeps the day it was first raised
    cons.push({ from: c.from, to: c.to, kind: c.kind, raised_at: (was && was.raised_at) || at, done_at: '' }); }
  const imp = pa && pa.action === 'improve' ? String(pa.existing_url || '') : '';
  const was = String(priorL.target_url || d.ladder_target_url_planned || d.ladder_target_url || '');
  const target = pa && pa.url ? String(pa.url) : was;
  const isNew = !!pa && pa.action === 'new';
  if (!priorL.ladder_id) return {};   // the row was not read: nothing about its page is written (never a blank over what it holds)
  return { page: { target_url: target, page_exists: imp ? true : isNew ? false : (priorL.page_exists === true || priorL.page_exists === 'true'), improves_url: String(priorL.improves_url || '') || imp,
    moved_from: was && target && keyL(was) !== keyL(target) ? was : String(priorL.moved_from || ''), consolidate_json: JSON.stringify(cons.slice(0, 20)) } }; };
if ((!row.skip && String(row.status || '') === 'held' && PVL.verdict_hold === true && PVL.hold) || ladderStopL) {
  let savedH = false; try { savedH = $('Save Content Log (Run)').all().some(i => i.json && !i.json.error && Object.keys(i.json).length > 0); } catch (e) { savedH = false; }
  if (!savedH && !ladderStopL) return [{ json: { skip: true, reason: 'the held content-log row was not saved: the ladder row keeps its state' } }];
  const why = ((PVL.hold.ladder_stop && PVL.hold.ladder_stop.reason) || (PVL.hold.reasons || [])[0] || 'our check held this page for your OK').replace(/\s+/g, ' ');
  return [{ json: { ...keepOf(false), ladder_id, keyword, from_status: 'writing', status: 'stopped',
    status_note: ('stopped: ' + why + ' (checked ' + new Date().toISOString().slice(0, 10) + '). Nothing was written; choose "Write it anyway" to write it.').slice(0, 480) } }];
}
if (row.skip || !['written', 'not_ready'].includes(String(row.status || ''))) return [{ json: { skip: true, reason: 'no page was written in this run, so the ladder row keeps its state' } }];
let saved = false; try { saved = $('Save Content Log (Run)').all().some(i => i.json && !i.json.error && Object.keys(i.json).length > 0); } catch (e) { saved = false; }
if (!saved) return [{ json: { skip: true, reason: 'the content-log row was not saved, so nothing proves the page exists: the ladder row keeps its state' } }];
const notReady = row.status === 'not_ready';
const doneL = { ...keepOf(true), ladder_id, keyword, status: notReady ? 'not_ready' : 'written',
  status_note: notReady ? ('written ' + new Date().toISOString().slice(0, 10) + ', did not pass the quality check: ' + String(row.qa_reasons || 'see the page report')).slice(0, 480) : '' };
// review H1 (2026-11-10): a page run the app's stuck-rung watcher closed (`failed`) that finished after all moves its row on too: one item
// per state it can be in (the update matches the row's status, so only the one that is there moves)
return [{ json: { ...doneL, from_status: 'writing' } }, { json: { ...doneL, page: undefined, from_status: 'failed' } }];
