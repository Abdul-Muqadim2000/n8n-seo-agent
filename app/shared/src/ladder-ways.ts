// CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"; PLAN D7): the ways forward of a keyword ladder that has no pages
// left to write. The CRM ladder had 2 pages live, 1 stopped by our check and 2 set aside by a repair whose note promised "it is re-planned
// from keyword research" (no code did). The ladder page now offers four ways forward, all decided here (pure, unit tested):
//   1. add supporting pages: searches from the website's keyword research (KI, current run), else the ladder's own plan, in the ladder's topic,
//      never a search another page of the website already has (one search, one page), never one the keyword rule refuses; each with its address
//      (a new page in the site's folder for its kind, or the page the research says to improve) and the rung its buyer's stage puts it on;
//   2. improve the main page now (not when it was published or improved in the last 4 weeks: Google needs time to read it again);
//   3. plan it again from the keyword research (a ladder run; the old ladder is archived when the new plan arrives);
//   4. stop here (archive: the live pages keep their weekly rank check).
// The address of a new rung: `newRungAddress` below, decided by the one shared page-action rule (SP.pageAction, PLAN D1, package E1; the
// folder of a new page by the ladder kit, LRU.folderFor).

import type { LadderCandidate, LadderLeftOutPage, LadderPage, LadderWaysForward } from './data';
import { fitGate, type FitContext } from './fit-gate';
import { keywordTokens } from './ladders';
import { LRU } from './ladder-rules';
import { SP } from './site-pages';
import { sameSearchIn } from './page-plan';
import type { ContentLogRow, LadderRow, SitePageRow } from './tables';

const S = (v: unknown) => (v == null ? '' : String(v).trim());
const urlKey = (u: unknown) => LRU.urlKey(S(u));
const pathOf = (u: string) => S(u).replace(/^https?:\/\/[^/]+/i, '') || '/';

/** One search in the website's market (PLAN D2): page-plan.ts' sameSearchIn, the kit's LRU.sameSearch(a, b, market); re-exported, one binding. */
export { sameSearchIn };

/** The rung a supporting page of this buyer's stage sits on: comparing / hiring 3 (closest to the main page), a solution 2, learning 1. */
export function rungForStage(stage: string): number {
  return stage === 'compare' || stage === 'hire' ? 3 : stage === 'solution' ? 2 : 1;
}
/** The page type of a supporting page of this stage: a provider page for people ready to hire, a guide otherwise. */
export const pageTypeForStage = (stage: string): string => (stage === 'hire' ? 'Service Page' : 'Guide');

export interface RungAddressInput {
  domain: string;
  keyword: string;
  pageType: string;
  /** the website's ladder rows (every ladder), content log and page inventory */
  ladders: readonly LadderRow[];
  logs: readonly ContentLogRow[];
  pages: readonly SitePageRow[];
  /** what the keyword research says about the search's page (refresh + its own page = improve that page) */
  ki?: { pageAction?: string | null; pageUrl?: string | null } | null;
  /** the website's market (ISO-2), for the same-search rule (PLAN D2) */
  market?: string;
}

/**
 * The address of a new supporting page: SP.pageAction (PLAN D1, the engine's own rule) with the ladder's planned address for this kind of page
 * (LRU.folderFor) and, as the named page, the research's own page when it says to improve it, the page answers (not 404 / 410 in the inventory)
 * and no other search holds it (SP.mayRefresh, D9); a "-2" copy improves its original, and our own live page of the same search is adopted
 * (one search, one page). -> { url, exists, why } in plain words. Pure.
 */
export function newRungAddress(i: RungAddressInput): { url: string; exists: boolean; why: string } {
  const host = S(i.domain).toLowerCase().replace(/^www\./, '');
  const homes = i.ladders.map((r) => (S(r.target_url).match(/^https?:\/\/[^/?#]+/i) || [''])[0]).filter(Boolean);
  const home = homes[0] || `https://${host}`;
  const gone = new Set(i.pages.filter((p) => [404, 410].includes(Number(p.http_status))).map((p) => urlKey(p.url)));
  let refresh = S(i.ki?.pageAction) === 'refresh' ? S(i.ki?.pageUrl) : '';
  if (refresh && urlKey(refresh).split('/')[0] !== host) refresh = '';
  if (refresh && (gone.has(urlKey(refresh)) || !SP.mayRefresh(refresh, i.keyword, { ladders: i.ladders, logs: i.logs, market: i.market }).ok)) refresh = '';
  const ev = LRU.folderEvidence(i.logs, i.ladders, i.pages);
  const fo = LRU.folderFor(i.pageType, ev);
  const planned = LRU.plannedUrl(home, i.keyword, false, fo);
  const pa = SP.pageAction({ keyword: i.keyword, market: i.market, home, domain: i.domain, ladder_target_url: planned, existing_page_url: refresh, pages: i.pages, logs: i.logs, ladders: i.ladders });
  if (pa.action === 'improve' && pa.existing_url) {
    const why = pa.source === 'named' && !pa.moved ? `your page ${pathOf(pa.existing_url)} already answers this search, so it is improved, not written twice` : pa.why;
    return { url: pa.existing_url, exists: true, why };
  }
  const url = pa.url || planned;
  return { url, exists: false, why: `a page you do not have yet, at ${pathOf(url)}${fo.why && url === planned ? ` (${fo.why})` : ''}` };
}

// words that say nothing about a ladder's topic (who sells it, where, how good): "crm service provider" is about crm
const GENERIC = new Set(['service', 'servic', 'provider', 'company', 'partner', 'solution', 'software', 'agency', 'consult', 'consultant', 'consultancy', 'firm', 'expert', 'specialist', 'vendor', 'guide', 'cost', 'price', 'pric', 'online', 'onlin', 'free', 'near',
  'uae', 'dubai', 'abu', 'dhabi', 'sharjah', 'ajman', 'gcc', 'emirat', 'emirate', 'saudi', 'ksa', 'riyadh', 'qatar', 'pakistan', 'karachi', 'lahore', 'india', 'usa', 'uk', 'london', 'implementation', 'development', 'busines', 'business']);
/** The words that make a ladder's topic ("crm service provider" -> ["crm"]); when every word is generic, all of them. */
export function topicWords(head: string): string[] {
  const all = keywordTokens(head);
  const t = all.filter((w) => !GENERIC.has(w));
  return t.length ? t : all;
}

export interface CandidateKi {
  keyword: string;
  gate: string;
  verdict: string;
  stage: string | null;
  isHead: boolean;
  volume: number | null;
  kd: number | null;
  pageAction?: string | null;
  pageUrl?: string | null;
  market?: string;
}

export interface CandidatesInput {
  head: string;
  /** the website's market (ISO-2), for the same-search rule */
  market?: string;
  /** every search the website already has a page or a plan for: every ladder row (any status, any ladder), content-log pages, AI questions */
  taken: readonly string[];
  /** the current keyword research rows (KI, gate pass), [] when keyword intelligence is off */
  ki: readonly CandidateKi[];
  /** the ladder's own plan keywords (searches its plan knew), used when the research has none */
  plan: readonly { keyword: string; volume: number | null; kd: number | null }[];
  fit: FitContext;
  address: (keyword: string, pageType: string, ki: CandidateKi | null) => { url: string; exists: boolean; why: string };
  max?: number;
}

const STAGE_ORDER: Record<string, number> = { compare: 0, hire: 1, solution: 2, problem: 3, info: 4 };

/** Up to `max` (5) searches that could become supporting pages of the ladder, the research's first, with their address. Pure. */
export function ladderCandidates(i: CandidatesInput): { candidates: LadderCandidate[]; note: string } {
  const max = i.max ?? 5;
  const topic = topicWords(i.head);
  const onTopic = (k: string) => keywordTokens(k).some((w) => topic.includes(w));
  const taken = [...i.taken.filter(Boolean), i.head];
  const out: LadderCandidate[] = [];
  const fresh = (k: string) => !!S(k) && !taken.some((t) => sameSearchIn(t, k, i.market)) && !out.some((c) => sameSearchIn(c.keyword, k, i.market));
  const fits = (k: string) => fitGate(k, i.fit).ok;
  const ki = i.ki
    .filter((r) => S(r.gate) === 'pass' && !['gated'].includes(S(r.verdict)) && ['compare', 'hire', 'solution'].includes(S(r.stage)) && onTopic(r.keyword))
    .sort((a, b) => Number(b.isHead) - Number(a.isHead) || (STAGE_ORDER[S(a.stage)] ?? 9) - (STAGE_ORDER[S(b.stage)] ?? 9) || (b.volume ?? -1) - (a.volume ?? -1));
  for (const r of ki) {
    if (out.length >= max) break;
    if (!fresh(r.keyword) || !fits(r.keyword)) continue;
    const stage = S(r.stage);
    const a = i.address(r.keyword, pageTypeForStage(stage), r);
    out.push({ keyword: r.keyword, source: 'research', volume: r.volume, kd: r.kd, stage, action: a.exists ? 'improve' : 'new', url: a.url, why: a.why });
  }
  if (!out.length)
    for (const p of i.plan) {
      if (out.length >= max) break;
      if (!fresh(p.keyword) || !onTopic(p.keyword) || !fits(p.keyword)) continue;
      const stage = LRU.stageOf(p.keyword);
      if (stage === 'info' || stage === 'problem') continue;
      const a = i.address(p.keyword, pageTypeForStage(stage), null);
      out.push({ keyword: p.keyword, source: 'plan', volume: p.volume, kd: p.kd, stage, action: a.exists ? 'improve' : 'new', url: a.url, why: a.why });
    }
  const note = out.length
    ? out[0].source === 'research'
      ? 'From your keyword research: searches on this ladder\'s topic that no page of your website covers yet, people comparing or choosing first.'
      : 'From this ladder\'s own plan: searches it knew that no page of your website covers yet.'
    : i.ki.length
      ? 'Your keyword research holds no search on this topic that your website does not cover yet. Type your own search, or plan the ladder again.'
      : 'No keyword research is on file for this website, so there is nothing to suggest yet. Type your own search, or plan the ladder again.';
  return { candidates: out, note };
}

/** The pages of a ladder left out, from its pages (stopped / set aside / failed), with their reasons. Pure. */
export function leftOutOf(pages: readonly Pick<LadderPage, 'keyword' | 'state' | 'reason'>[]): LadderLeftOutPage[] {
  const kinds = ['stopped', 'set_aside', 'failed'] as const;
  return kinds.flatMap((kind) => pages.filter((p) => p.state === kind).map((p) => ({ keyword: p.keyword, kind, reason: S(p.reason) || (kind === 'stopped' ? 'our check advised against this page' : kind === 'failed' ? 'its writing stopped without a result' : 'not a search for this ladder') })));
}

/**
 * The ways forward of one ladder (PLAN D7), shown for a ladder with no pages left and for a stuck one; null otherwise. `mainChangedAt` is the
 * last time the main page was published or improved (content log); `proposal` the weekly rank check's own proposal (G32). Pure.
 */
export function waysForwardOf(o: {
  ladder: { status: string; head: string; country: string; pages: readonly LadderPage[] };
  candidates: { candidates: LadderCandidate[]; note: string };
  mainChangedAt?: string | null;
  proposal?: LadderWaysForward['proposal'];
  now?: number;
  /** CR23 fix round (REVIEW_APP M4): the one consolidation of the website's pages (SP.consolidation): the main page's address is the page
   *  its search keeps, and "Improve the main page" is not offered for an address a merge step asks to redirect */
  consolidation?: { final(url: string): string; pairs: readonly { from: string }[] } | null;
  /** CR26 (section 207, contract C1): the website's content log (and Index coverage rows) for the ONE settle rule (SP.settle, by address, any
   *  keyword): "Improve the main page" waits while the main page settles. Absent: the main page's own change (`mainChangedAt`) alone */
  settle?: { logs?: readonly object[]; ladders?: readonly object[]; index_rows?: readonly object[] } | null;
}): LadderWaysForward | null {
  const l = o.ladder;
  if (l.status !== 'no_pages_left' && l.status !== 'stuck') return null;
  const now = o.now ?? Date.now();
  const main = l.pages.find((p) => p.rung >= 4);
  const changed = S(o.mainChangedAt);
  const liveMain = main && main.state === 'published' && (main.publishedUrl || main.targetUrl) ? main : null;
  const mainUrl0 = liveMain ? liveMain.publishedUrl || liveMain.targetUrl : '';
  const mainUrl = mainUrl0 && o.consolidation ? o.consolidation.final(mainUrl0) || mainUrl0 : mainUrl0;
  // CR26 (section 207): the main page settles by the one rule (28 days and Google's crawl, at most 56), keyed by its ADDRESS, so a change made
  // under another keyword counts (techand.ai's ERP guide, rewritten 2026-11-19 by a striking refresh); the old 28-day window read the main
  // keyword's own publishes only
  const settleUrl = mainUrl || mainUrl0 || (main ? S(main.publishedUrl || main.targetUrl) : '');
  const ownChange = changed && settleUrl ? [{ keyword: main?.keyword ?? '', status: 'published', published_url: settleUrl, published_at: changed }] : [];
  const st = settleUrl ? SP.settle(settleUrl, { logs: [...((o.settle?.logs ?? []) as object[]), ...ownChange], ladders: (o.settle?.ladders ?? []) as object[], index_rows: (o.settle?.index_rows ?? []) as object[], now, consolidation: o.consolidation ?? null }) : null;
  const recent = st && st.settling ? (changed && st.since === changed.slice(0, 10) ? changed : st.since) : '';
  const redirected = !!mainUrl && !!o.consolidation?.pairs.some((p) => urlKey(p.from) === urlKey(mainUrl));
  const improveMain = liveMain && !recent && !redirected && !(liveMain.position != null && liveMain.position > 0 && liveMain.position <= 3)
    ? { keyword: liveMain.keyword, url: mainUrl, position: liveMain.position, pageType: liveMain.pageType || 'Service Page' }
    : null;
  return {
    leftOut: leftOutOf(l.pages),
    candidates: o.candidates.candidates,
    candidatesNote: o.candidates.note,
    improveMain,
    mainChangedAt: recent,
    replan: l.head ? { keyword: l.head, country: l.country } : null,
    proposal: o.proposal && o.proposal.options?.length ? o.proposal : null,
  };
}

/**
 * The row "Add to this ladder" stores (the add route's builder; it used to write rung 1, a Guide, no address, no stage): the rung and page type
 * of its buyer's stage, its address and why, refused when any page of the website is already this search (one search, one page; market-aware
 * once the kit is). Throws `{ conflict: text }` through the caller's error. Pure.
 */
export function ladderRungRow(o: {
  site: { domain: string; country?: string | null };
  ladders: readonly LadderRow[];
  logs: readonly ContentLogRow[];
  pages: readonly SitePageRow[];
  ladderId: string;
  keyword: string;
  market?: string;
  ki?: CandidateKi | null;
  now: string;
  /** CR23-R2 (review L4): where the page was added from: the ladder's "Ways forward" panel (its row says so), else keyword-first "Add to my
   *  ladder" (no note) */
  from?: 'ways_forward';
}): { row: Record<string, unknown> } | { refused: string; code: 'not_found' | 'duplicate_keyword' } {
  const mine = o.ladders.filter((r) => r.ladder_id === o.ladderId);
  if (!mine.length) return { refused: 'Keyword ladder not found', code: 'not_found' };
  const kw = S(o.keyword).slice(0, 100);
  const dup = o.ladders.find((r) => sameSearchIn(S(r.keyword), kw, o.market) || sameSearchIn(S(r.head_keyword), kw, o.market));
  if (dup) {
    const left = dup.ladder_id === o.ladderId && ['stopped', 'set_aside', 'failed'].includes(S(dup.status));
    return {
      code: 'duplicate_keyword',
      refused: left
        ? `"${dup.keyword}" was left out of this ladder (${S(dup.status) === 'stopped' ? 'our check advised against it' : S(dup.status) === 'failed' ? 'its writing stopped without a result' : 'not the right search for this ladder'}): choose another search.`
        : `"${dup.keyword || kw}" is already a page of your ladder "${dup.head_keyword}": one search needs one page.`,
    };
  }
  const page = o.logs.find((l) => S(l.published_url) && sameSearchIn(S(l.keyword), kw, o.market));
  if (page) return { code: 'duplicate_keyword', refused: `Your page ${pathOf(S(page.published_url))} already answers "${kw}": one search needs one page. Improve that page instead.` };
  const stage = LRU.stageOf(kw, '', S(o.ki?.stage));
  const pageType = pageTypeForStage(stage);
  const a = newRungAddress({ domain: o.site.domain, keyword: kw, pageType, ladders: o.ladders, logs: o.logs, pages: o.pages, ki: o.ki ?? null, market: o.market });
  const head = mine.find((r) => Number(r.rung) === 4)?.keyword || mine[0].head_keyword || '';
  return {
    row: {
      ladder_id: o.ladderId,
      domain: o.site.domain,
      head_keyword: head,
      rung: rungForStage(stage),
      page_no: Math.max(0, ...mine.map((r) => Number(r.page_no) || 0)) + 1,
      keyword: kw,
      supporting: '',
      page_type: pageType,
      target_url: a.url,
      page_exists: a.exists,
      status: 'planned',
      months: '',
      start_date: mine.map((r) => S(r.start_date)).filter(Boolean).sort()[0] || o.now,
      country: mine[0].country || S(o.site.country),
      stage,
      target_why: a.why,
      chosen_by: S(mine[0].chosen_by) || 'client_typed',
      status_note: o.from === 'ways_forward' ? 'added by you from the ladder\'s ways forward' : '',
    },
  };
}
