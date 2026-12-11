// What the link check fetches this run (v4.10; free: a plain GET of each page, $0). Our own crawler, because an index only knows a link as of
// its last visit (DataForSEO's full cycle is up to 90 days) and a lost link reported by an index may still be there (Ahrefs documents false
// "lost" reports). Per site, in this order:
// 1. links to re-check: missed once (a loss is confirmed only after two misses in a row), reported lost by DataForSEO, won prospects, new
//    referrers, then the valuable ones (SEO value 40+ or visits), then the rest by oldest check — 60 on light runs, 220 on full runs;
//    BL-C (backlinks upgrade 2026-12-10): 80% of the ledger had never been read by us (1,109 of 1,392 rows `unchecked`). The free page checks
//    are now spent by priority on EVERY run (light runs too): won links and links we pitched (contacted) first, then the best links, the ones
//    missed once / reported lost / silent, new referrers, the valuable ones, then the real (non-spam) rows never read by us, oldest first, then
//    the rest by oldest check (full runs only); a labelled farm / automatic page is never fetched, an unlabelled footprint page last and on full
//    runs only (D3). 120 pages on light runs, 260 on full runs, at
//    the same polite pace (*Fetch Linking Pages*: 8 at a time, 250 ms apart, 20 s each);
//    R2-E2 (round 2, 2026-12-11, ROLLING VERIFICATION): a page read once was then left to the monthly full run, where it ranked below every
//    other kind, so most real rows were read once and never again (about 20% of the real ledger was read in any month). Now every real row
//    with a page address is read at least every ROLL_WEEKS weeks: when its last reading is older than ROLL_DUE_DAYS it is `due` on the next
//    run, light runs too, oldest reading first, after the weekly tier (won / pitched / best / missed once / reported lost / dormant / new /
//    valuable) and after the rows never read. N = 4: a light run reads up to 120 pages a week, so after the weekly tier (rarely more than 20
//    rows) about 100 due rows fit each week, 400 per site in 4 weeks; the most real rows any site holds today is 10. When more are due than
//    fit, the oldest go first and the rest are counted as overdue in the report (coverage.freshness.own.overdue). Lost still needs two misses.
//    A row with no page address that *Locate Requests* found a page for this run (`located`) is read the same run, after the weekly tier.
//    R2-5: `due` counts from our last attempt (`checked_at`); a page that refused us (blocked / needs a browser) is due again after
//    2 x ROLL_WEEKS weeks and after every readable due row (`due_blocked`), so blocked sites never take the oldest due slots.
// 2. pages that name the brand (news, web search, Content Analysis): with a link they join the ledger, without one they are the warmest
//    outreach (15 / 40);
// 3. "best X" list pages from web search (full runs, 8): which competitors they name and whether they name you;
// 4. the site's own most-linked pages (full runs, 30): a linked page that now answers 404 loses its links (reclaim with a 301).
// Social networks, Wikipedia and Hacker News are not fetched (their APIs already say whether the link is there; social pages block bots).
const merged = $('Link Merge').all().map(i => i.json).filter(m => !m.skip);
let lreqs = [], lresps = []; try { lreqs = $('Locate Requests').all().map(i => i.json); lresps = $('Fetch Locate').all().map(i => i.json || {}); } catch (e) {}
let prospects = []; try { prospects = $('Load Link Prospects').all().map(i => i.json).filter(x => x && x.prospect_domain); } catch (e) {}
let dreqs = [], dresps = []; try { dreqs = $('BL Requests').all().map(i => i.json); dresps = $('Run BL Requests Answers').all().map(i => i.json || {}); } catch (e) {}
const host = (u) => { const m = String(u || '').match(/^(?:https?:)?\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };
const same = (h, d) => !!h && (h === d || h.endsWith('.' + d));
const parse = (r) => { if (!r) return {}; if (r.body && typeof r.body === 'object') return r.body; if (r.results) return r; try { return JSON.parse(String(r.body ?? r.data ?? '')); } catch (e) { return {}; } };
const days = (d) => d ? (Date.now() - new Date(d).getTime()) / 864e5 : 1e4;
const DOC = /\.(pdf|docx?|xlsx?|pptx?|odt|rtf|zip|rar|7z|gz|csv|mp4|mp3|mov|jpe?g|png|gif|webp|svg)(?:[?#]|$)/i;   // documents and media are not fetched (a 16 MB PDF stalled the live run)
const ROLL_WEEKS = 4, ROLL_DUE_DAYS = ROLL_WEEKS * 7 - 7.5;   // R2-E2: due when the next weekly run would pass N weeks (half a day of slack for the run's own clock)
const BACKOFF_DUE_DAYS = 2 * ROLL_WEEKS * 7 - 7.5;   // R2-5: a page that refused us (blocked / needs a browser) is tried again after twice that
// R3-P1 (round 3, spec item 2, LOST LINKS): a lost link whose page answered without it (link taken out) or whose page is gone is read again on
// EVERY run (light runs too), at most LOST_MAX a run, the most valuable and the most recently lost first: a link a site puts back after "Ask for
// it back" is seen within a week. Before this, a confirmed loss kept its miss count and took the "missed once" slot of every run without a cap,
// a site that is down or a page that now sends visitors elsewhere included. Those other lost rows now follow the rolling rule (every N weeks).
// The pages of ours that lost / best / won links point to are status-checked on every run too (TARGET_WATCH_MAX): a page of ours that answers
// 404 behind a link is a Lost-row reason (target_gone) and a redirect to add, not a monthly discovery.
const LOST_RECHECK = new Set(['link_removed', 'page_gone']), LOST_MAX = 20, TARGET_WATCH_MAX = 15;
const out = [];
for (const m of merged) {
  const full = m.mode === 'full'; const add = (x) => out.push({ json: { site_id: m.site_id, domain: m.domain, ...x } });
  const located = new Map(); lreqs.forEach((r, i) => { if (r.site_id !== m.site_id || r.skip) return; const hit = (parse(lresps[i]).results || []).find(x => same(host(x.url), r.ref_domain)); if (hit) located.set(r.ref_domain, hit.url); });
  const won = new Set(prospects.filter(x => x.site_id === m.site_id && x.status === 'won').map(x => x.prospect_domain));
  // BL-C: the sites we pitched (contacted, by our sender or "I sent it myself"): their page is read every run, so a link they add is seen at once
  const pitched = new Set(prospects.filter(x => x.site_id === m.site_id && x.status !== 'won' && (x.status === 'contacted' || String(x.contacted_at || '').trim())).map(x => x.prospect_domain));
  // R3-P1: the lost rows read again this run (real ones only: never a farm, an automatic page or a labelled spam row)
  const lostPick = new Set(m.entries.filter(e => { const pv = e.prev || {}; return pv.status === 'lost' && LOST_RECHECK.has(String(pv.lost_reason || '')) && !e.footprint && !['spam', 'scraper'].includes(String(pv.link_type || '')); })
    .sort((a, b) => (Number((b.prev || {}).seo_value) || 0) - (Number((a.prev || {}).seo_value) || 0) || String((b.prev || {}).lost_at || '').localeCompare(String((a.prev || {}).lost_at || ''))).slice(0, LOST_MAX).map(e => e.ref_domain));
  const urlOf = (e) => (e.dfs_lost && e.dfs_lost.url) || (e.prev && e.prev.verify === 'found' && e.prev.from_url) || located.get(e.ref_domain) || e.from_url || (e.pages[0] || {}).url || '';
  // B10-4 (2026-10-15, benchmark area 10): `[].every()` is TRUE, so a carried row that NO source reported this run was dropped
  // from the check queue entirely - and that is precisely the population the 120-day rule went on to call lost. The Wikipedia /
  // Hacker News exclusion is about rows whose own source already answers the question; a row with no source at all is the one
  // row that most needs our own eyes.
  const links = m.entries.filter(e => e.kind === 'web' && !(e.sources.length && e.sources.every(s => s === 'wiki' || s === 'hn')) && !['en.wikipedia.org', 'news.ycombinator.com'].includes(e.ref_domain) && !/wikipedia\.org$/.test(e.ref_domain)).map(e => {
    const pv = e.prev || {}; const miss = Number(pv.miss_count) || 0; const val = Number(pv.seo_value) || 0;
    // B10-4 (2026-10-15, benchmark area 10): a row the ledger put at risk because NO index has seen it for four months and nobody
    // has ever read its page. Parse Backlinks refuses to call that a loss on an index's silence alone, so something has to go and
    // look: these are checked before the valuable ones and on light runs too. The read half of INVARIANTS rule 2 - the status that
    // branch writes is acted on here, or it would sit at risk for ever.
    const dormant = pv.status === 'at_risk' && pv.lost_reason === 'not_seen';
    // client reports 2026-11-11 (188): a farm or automatic report page is never fetched again (nothing to win back; a farm page missed once used to
    // take the first slot of every run): only a row with no label yet is read, so the footprint gate still sees new farms
    if (['spam', 'scraper'].includes(String(pv.link_type || ''))) return { e, url: '', prio: -9, why: 'junk' };
    if (e.footprint) return { e, url: urlOf(e), prio: -1, why: 'footprint' };   // link-farm pages (D3): last, full runs only
    const wonOrPitched = won.has(e.ref_domain) || pitched.has(e.ref_domain);
    const best = Number(pv.seo_value) >= 50;
    // R2-5 (round 2 review): `due` follows our last ATTEMPT (checked_at, written on every reading), not our last answered reading: a blocked
    // row has no verified_at, so it ranked oldest (days('') = 1e4) and took the top due slots every week. A refused row (blocked / js) is
    // due after the back-off and ranks below every readable due row.
    const lastTry = pv.checked_at || pv.verified_at || '';
    const shut = pv.verify === 'blocked' || pv.verify === 'js';
    const neverRead = !pv.verified_at && !pv.checked_at && (!pv.verify || pv.verify === 'unchecked');
    const due = !neverRead && days(lastTry) >= (shut ? BACKOFF_DUE_DAYS : ROLL_DUE_DAYS);   // R2-E2: read again before its last reading is N weeks old
    const loc = !e.from_url && !pv.from_url && located.has(e.ref_domain);   // R2-E2: a page found this run for a row that had none
    const lostRe = lostPick.has(e.ref_domain);   // R3-P1: a real lost row, read again this run
    const wasLost = pv.status === 'lost';   // R3-P1: a confirmed loss keeps its miss count; it is no "missed once" row (that tier is for the second reading)
    const prio = wonOrPitched ? (won.has(e.ref_domain) ? 1250 : 1200) : lostRe ? 780 + Math.min(19, val / 5) : miss > 0 && !wasLost ? 1000 : e.dfs_lost ? 900 : dormant ? 850 : best ? 800 + val : loc ? 750 : !e.prev ? 700 + Math.min(99, (e.authority || 0) / 10) : (val >= 40 || e.visits > 0) ? 500 + val
      : neverRead ? 400 + Math.min(99, days(pv.first_seen || e.first_seen) / 10) : due && !shut ? 300 + Math.min(99, days(lastTry) / 10) : due ? 250 + Math.min(49, days(lastTry) / 100) : Math.min(249, days(lastTry));
    return { e, url: urlOf(e), prio, why: wonOrPitched ? (won.has(e.ref_domain) ? 'won' : 'pitched') : lostRe ? 'lost_recheck' : miss > 0 && !wasLost ? 'missed_once' : e.dfs_lost ? 'reported_lost' : dormant ? 'dormant' : best ? 'best' : loc ? 'located' : !e.prev ? 'new' : (val >= 40 || e.visits > 0) ? 'valuable' : neverRead ? 'never_read' : due ? (shut ? 'due_blocked' : 'due') : 'rotation' };
  }).filter(x => /^https?:\/\//i.test(x.url) && !DOC.test(x.url) && (full || (x.why !== 'footprint' && x.why !== 'rotation'))).sort((a, b) => b.prio - a.prio).slice(0, full ? 260 : 120);
  for (const x of links) add({ purpose: 'link', ref_domain: x.e.ref_domain, url: x.url, why: x.why, located: located.get(x.e.ref_domain) === x.url, authority: x.e.authority || 0, spam: x.e.spam || 0 });
  const fetched = new Set(links.map(x => x.url));
  for (const mp of (m.mention_pages || []).filter(x => !fetched.has(x.url)).sort((a, b) => ((b.source === 'news') - (a.source === 'news')) || ((b.authority || 0) - (a.authority || 0))).slice(0, full ? 40 : 15)) { add({ purpose: 'mention', ref_domain: mp.domain, url: mp.url, source: mp.source, title: mp.title, date: mp.date || '' }); fetched.add(mp.url); }
  if (full) for (const lp of (m.list_pages || []).filter(x => !fetched.has(x.url)).slice(0, 8)) { add({ purpose: 'list', ref_domain: lp.domain, url: lp.url, title: lp.title, topic: lp.topic }); fetched.add(lp.url); }
  // own pages with links: DataForSEO's most-linked pages + the targets the sources named (full runs); R3-P1: on every run, the pages our lost,
  // best and won links point to and the ones a lost row already says are gone (to see the fix)
  const targets = new Map();
  if (full) {
    dreqs.forEach((r, i) => { if (r.site_id !== m.site_id || r.kind !== 'pages') return; const t = (((dresps[i] || {}).tasks || [])[0] || {}); for (const it of (((t.result || [])[0] || {}).items || [])) if (it.page) targets.set(it.page, Math.max(targets.get(it.page) || 0, Number((it.page_summary || {}).referring_domains) || 0)); });
    for (const e of m.entries) if (e.to_url && same(host(e.to_url), m.domain)) targets.set(e.to_url, (targets.get(e.to_url) || 0) + 1);
    for (const [u, n] of [...targets].sort((a, b) => b[1] - a[1]).slice(0, 30)) if (/^https?:\/\//.test(u)) add({ purpose: 'target', ref_domain: m.domain, url: u, referring: n });
  }
  const tk = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const askedT = new Set(); for (const o of out) if (o.json.site_id === m.site_id && o.json.purpose === 'target') askedT.add(tk(o.json.url));
  const watchT = new Map();
  for (const e of m.entries) { const pv = e.prev || {}; const tu = String(pv.to_url || e.to_url || ''); if (!/^https?:\/\//i.test(tu) || !same(host(tu), m.domain) || e.footprint || ['spam', 'scraper'].includes(String(pv.link_type || ''))) continue;
    const w = /^target_/.test(String(pv.lost_reason || '')) ? 4 : won.has(e.ref_domain) ? 3 : pv.status === 'lost' ? 2 : Number(pv.seo_value) >= 50 ? 1 : 0;
    if (w && !askedT.has(tk(tu))) watchT.set(tk(tu), { url: tu, w: Math.max(w, (watchT.get(tk(tu)) || {}).w || 0), n: ((watchT.get(tk(tu)) || {}).n || 0) + 1 }); }
  for (const t of [...watchT.values()].sort((a, b) => b.w - a.w || b.n - a.n).slice(0, TARGET_WATCH_MAX)) add({ purpose: 'target', ref_domain: m.domain, url: t.url, referring: t.n, why: 'watch' });
}
return out.length ? out : [{ json: { skip: true } }];
