// Steps on your website (app/docs/SITE_TASKS.md, 2026-10-28): the things only the client can change on their own website, each with a
// check the app runs itself. This file is the one rule for what a task is and whether it is done; the server stores the app's checks
// (services/siteTasks.ts, table site_tasks) and the engine's weekly / monthly readings arrive through the site's data. Done or to do is
// decided by the NEWEST reading, whoever made it, so a file removed after it was confirmed reopens the task instead of staying ticked.
import { AI_ANSWER_BOTS } from './robots';
import {
  INDEX_BLOCKING_CAUSES,
  INDEX_CANONICAL_PARENT,
  INDEX_CAUSE_INFO,
  INDEXING_LINKS_KEY,
  INDEXING_LINKS_MAX_PAIRS,
  INDEXING_MERGE_KEY,
  isSiteRoot,
  INDEXING_MERGE_MAX_PAIRS,
  INDEXING_SITEMAP_KEY,
  INDEXING_SITEMAP_DATES_KEY,
  INDEXING_TASK_MAX_URLS,
  indexingCauseOfKey,
  indexingTaskKey,
  indexPath,
  samePageUrl,
  SITEMAP_BLOCKED,
  sitemapBlockedText,
  type SitemapBlocked,
  type IndexingCauseReading,
  type IndexingLinksReading,
  type IndexingSitemapReading,
  type IndexingSitemapDatesReading,
  type IndexSiteFixCause,
} from './indexing';
import { aiExportTaskKey, aiRankAddressLabel, aiRankAddressNeed, aiRankGuideOf, aiRankLeverLabel, type AiRankStep } from './ai-rank';
import { aiRankWhyPlain } from './ai-rank-client';
import { clientText } from './client-copy';
import { aiClaimEndText, aiClaimStatus, type AiClaim, type AiClaimEnd, type AiClaimPhase } from './ai-claims';
import { duplicateStepGuide, duplicateStepWords, SEARCH_DUPLICATE_KINDS, type SearchDuplicateKind } from './search-duplicates';
import { planRefusal, redirectPlan, type RedirectAdvice, type RedirectPlan } from './redirect-plan';
import { BL_INTERNAL_LINKS_MAX, BL_INTERNAL_PAGES_MAX, backlinkedCountText, blInternalPageLabel, blInternalPath, blInternalTaskKey, type BacklinkedPagesReading } from './bl-internal';

/** `index_links` (wave 2, DESIGN_WAVE2 §3.2): the one step `indexing:links`, pages that need a link from another page of the website */
/** AIR (2026-11-06, docs/ai-ranking-2026-11-05/DESIGN.md §6.7): `ai_rank` = a step the AI-ranking plan needs from the client on their website or
 *  elsewhere (`ai_rank:<lever>:<ref>`), `ai_export` = the monthly ask to download the two AI reports and upload them (`ai_export:<yyyy-mm>`).
 *  Both appended (never renamed): an app build from before them ignores rows of these kinds (deriveSiteTasks lists only the kinds it drafts). */
/** CR1201-CLAIM (2026-12-01): `ai_claim` = an AI answer says something about the business that differs from its facts, and the words that make
 *  it wrong ("18+ years") may still be on the client's own pages (`ai_claim:<words>`; ai-claims.ts). Appended: an older build ignores it. */
/** R3-P3 (backlinks spec item 1): `bl_internal` = add links from a page other websites link to, to the pages that sell
 *  (`bl_internal:<path>`; bl-internal.ts). Appended: an older build ignores it. */
export type SiteTaskKind = 'indexnow' | 'ai_crawlers' | 'redirect' | 'indexing' | 'index_links' | 'index_merge' | 'ai_rank' | 'ai_export' | 'ai_claim' | 'bl_internal';
export const SITE_TASK_KINDS: readonly SiteTaskKind[] = ['indexnow', 'ai_crawlers', 'redirect', 'indexing', 'index_links', 'index_merge', 'ai_rank', 'ai_export', 'ai_claim', 'bl_internal'];
/** AIR: at most this many new AI-ranking steps a week (owner default 2026-11-06) and this many open at once per website */
export const AI_RANK_STEPS_NEW_PER_WEEK = 3;
export const AI_RANK_STEPS_OPEN_MAX = 8;
/** The kinds the daily index check feeds (their own share of each daily tick, A27). */
export const INDEX_TASK_KINDS: readonly SiteTaskKind[] = ['indexing', 'index_links', 'index_merge'];
export type SiteTaskState = 'todo' | 'done' | 'skipped';
/** who made a reading: the client's own "check now", the app's daily check, the engine's weekly / monthly run, or the engine's daily
 *  index check (Index coverage, 2026-10-29: Google's own inspection of the pages, read by the engine every day) */
export type SiteTaskCheckBy = 'you' | 'daily' | 'weekly' | 'monthly' | 'index';
/** a reading made by the engine (not by the app's own check) */
const engineBy = (by: SiteTaskCheckBy) => by === 'weekly' || by === 'monthly' || by === 'index';

export interface SiteTaskCheck {
  at: string;
  ok: boolean;
  message: string;
  by: SiteTaskCheckBy;
  /** the person who pressed "check now" (by 'you' only) */
  who?: string;
  /** prod 2026-11-10 (`index_merge` only): what the check found for each old address, so a page that is already one page again can say so
   *  while the step waits for the others (absent on readings from before) */
  pairs?: SiteTaskPairCheck[];
  /** CR17-C (client report 2026-11-17 F3): with ok, the step closed because it is not needed any more (the address now redirects
   *  permanently to another page of the website), not because it was done: the step reads "Not needed any more" with `message` */
  notNeeded?: boolean;
}
export interface SiteTaskPairCheck {
  from: string;
  to: string;
  done: boolean;
}

/**
 * prod 2026-11-10 (devaicon.com): the old addresses of the merge step our own check last found redirected to their improved version. A reading
 * from before the per-pair results counts every listed pair when the whole step was done. Pure.
 */
export function mergedPairsOf(t: { payload?: Record<string, unknown> | null; lastCheck?: SiteTaskCheck | null } | null | undefined): { from: string; to: string; at: string }[] {
  const c = t?.lastCheck;
  if (!c) return [];
  if (Array.isArray(c.pairs)) return c.pairs.filter((x) => x && x.done && x.from && x.to && !isSiteRoot(x.from)).map((x) => ({ from: x.from, to: x.to, at: c.at }));
  return c.ok ? mergePairsOf(t?.payload ?? {}).map((x) => ({ from: x.from, to: x.to, at: c.at })) : [];
}

export interface SiteTask {
  key: string;
  kind: SiteTaskKind;
  state: SiteTaskState;
  /** to do again after it was done once (the reading that found it missing is `lastCheck`) */
  reopened: boolean;
  /** the last time a reading found it done */
  doneAt: string | null;
  /** the reading that decided the state (null: nothing has read it yet) */
  lastCheck: SiteTaskCheck | null;
  severity: 'warning' | 'info';
  title: string;
  detail: string;
  /** what to copy (file names, addresses, the robots.txt rule to remove) */
  values: { label: string; value: string }[];
  /** the "Show me how" guide and this website's values for it */
  guide: string;
  guideVars: Record<string, string>;
  skipped: { at: string; who: string } | null;
  /** RC-3 (AIR): a step checked on an address the client pastes on it (an article, a post, a profile). `required`: the step cannot be
   *  checked without it; `value`: the address given last ('' = none yet). Absent for every other step. */
  address?: { required: boolean; label: string; value: string };
  /** CR17-H (Q4): done on the website, Google has not read the pages again yet (an indexing step our fetch saw fixed): Recommendations
   *  shows it under "Waiting for Google", not "Resolved". Absent on every other step. */
  waitingForGoogle?: boolean;
  /** CR17-C (client report 2026-11-17 F3): a done step that closed because it was not needed any more (distinct from "done by you") */
  notNeeded?: boolean;
  /** CR23 (`index_merge` only): the step's pairs with their kind and search, so a page (ladder climb panel, Content page) can say which
   *  pair concerns it; pairs our last check found one page again are left out */
  pairs?: MergePair[];
  /** CR1201-CLAIM (`ai_claim` only): where the claim stands (ai-claims.ts aiClaimStatus) and its words for the card and the AI page */
  aiClaim?: { phase: AiClaimPhase; text: string };
  /** CR1201-CLAIM: done on the website, the AI assistants have not answered the question again yet (Recommendations: "Waiting") */
  waitingForAi?: boolean;
  /** CR1201-CLAIM: the website has been clean for two weeks and an AI answer still said it after that: the card stays to do (other places) */
  aiStillSays?: boolean;
}

/** CR17-C: the label of a step closed because it was not needed any more (the web shows it instead of "Done"). */
export const SITE_TASK_NOT_NEEDED_LABEL = 'Not needed any more';

/** The engine's readings of one website, as the app's data layer already has them. */
export interface SiteTaskInputs {
  domain: string;
  /** the latest AI growth run: the IndexNow key it made and whether it found the file */
  indexnow: { keyUrl: string; key: string; verified: boolean; checkedAt: string } | null;
  /** the latest AI visibility run's crawler access (answer crawlers only matter) */
  access: { checkedAt: string; bots: { bot: string; owner: string; group: 'answer' | 'training'; allowed: boolean; rule: string; blockedPaths: string[] }[] } | null;
  /** the latest FULL backlink report's broken pages that other sites link to (the weekly light watch does not look for broken pages,
   *  so its silence says nothing; the server passes only a full report) */
  reclaim: { receivedAt: string; items: { brokenUrl: string; redirectTo: string; links: number; domains: string[]; /** R3-5: what the address answered (absent: 404) */ status?: number | null }[] } | null;
  /** Index coverage (2026-10-29): the engine's daily index check, its pages grouped by the cause only the client can fix (absent or null:
   *  the check has not run for this website, or could not be read; a step already stored keeps its last state then) */
  indexing?: {
    runAt: string;
    causes: IndexingCauseReading[];
    sitemap?: IndexingSitemapReading | null;
    /** wave 2: the pages that need a link from another page of the website (absent or null: not read; a stored step keeps its state) */
    links?: IndexingLinksReading | null;
    /** wave 2 review W1: the client switched sitemap submission on AND the engine's newest run says it WILL submit on its next run
     *  (`sitemaps_json.submit.will_submit === true`): Alaventra submits the missing sitemap, so there is no "submit your sitemap" step (errors in
     *  a submitted sitemap are still the client's to fix). Full access alone is not enough (kill switch, no readable sitemap, other property) */
    sitemapAuto?: boolean;
    /** W1: with the switch on, why the engine will not submit (`submit.blocked`); the step says it in words ('' / absent: nothing to say) */
    sitemapBlocked?: SitemapBlocked | '';
    /** wave 3 (DESIGN_WAVE3 §3.3): the newest run's sitemap date counts (absent or null: not sent; a stored step keeps its state) */
    sitemapDates?: IndexingSitemapDatesReading | null;
  } | null;
  /** 2026-11-05 (production, devaicon.com): improvements the client confirmed at ANOTHER address than the page they update (the content
   *  log; `indexMergePairs`). Absent or null: not read (a stored step keeps its state). */
  merges?: { pairs: MergePair[] } | null;
  /** TR28-F H17: the redirects the website answers today (Index coverage's final addresses; absent: none known). The redirect steps are
   *  checked against them and against each other (`redirectPlan`): advice that would make a loop is never given. */
  served?: { from: string; to: string }[] | null;
  /** AIR (2026-11-06): the AI-ranking plan of a website in `on` mode: the human steps of its newest run (the ai_growth callback's
   *  `ai_rank.steps`) and the engine's status of every action (seo_ai_rank_actions). Absent or null: the website is off or in its trial, or
   *  nothing was read: no AI-ranking step is shown (a stored one is kept, hidden, and comes back if the website is switched on again). */
  aiRank?: { checkedAt: string; steps: AiRankStep[]; statusOf: Record<string, string> } | null;
  /** AIR: the monthly AI report uploads of a website in `on` mode: this month (yyyy-mm, UTC) and whether each of the two arrived */
  aiExport?: { month: string; bing: boolean; gsc: boolean; checkedAt: string } | null;
  /** CR1201-CLAIM: the newest AI visibility reading's claims, judged with the facts on file now (only the kept ones); `ended`: the step keys
   *  the engine closed and why (perception.closed); `listed`: the step keys of every claim the reading lists (a listed claim our judge drops
   *  ends as 'facts'). Absent or null: not read (a stored step keeps its state). */
  aiClaims?: { checkedAt: string; claims: AiClaim[]; ended: Record<string, AiClaimEnd>; listed: string[] } | null;
  /** R3-P3 (item 1): the Backlink Monitor's newest reading of the pages other websites link to, with the links to add from them (absent or
   *  null: not read; a stored step keeps its state) */
  blInternal?: BacklinkedPagesReading | null;
}

/** One stored row (services/siteTasks.ts), in the shape this rule reads. */
export interface StoredSiteTask {
  key: string;
  kind: SiteTaskKind;
  payload: Record<string, unknown>;
  lastCheck: SiteTaskCheck | null;
  doneAt: string | null;
  skippedAt: string | null;
  skippedBy: string | null;
  createdAt: string;
}

/** How many redirect tasks one website shows at most (the latest report's broken pages with the most links first). */
export const SITE_TASK_MAX_REDIRECTS = 5;

/** A broken page's address as a task key: lower-case host, no www., no query, no fragment, no trailing slash. */
export function redirectTaskKey(url: string): string {
  // cut by index, not by regex (the address comes from other sites' links)
  const raw = String(url || '').trim();
  const cut = raw.search(/[?#]/);
  const u = cut >= 0 ? raw.slice(0, cut) : raw;
  const m = u.match(/^https?:\/\/(?:www\.)?([^/]+)(\/.*)?$/i);
  let path = m?.[2] ?? '/';
  while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return `redirect:${(m?.[1] ?? u).toLowerCase()}${path}`;
}

export const pathOfUrl = (url: string): string => String(url || '').replace(/^https?:\/\/[^/]+/i, '') || '/';

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const strs = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const newest = (xs: (SiteTaskCheck | null | undefined)[]): SiteTaskCheck | null =>
  xs.filter((x): x is SiteTaskCheck => !!x).reduce<SiteTaskCheck | null>((a, b) => (!a || b.at > a.at || (b.at === a.at && b.by === 'you') ? b : a), null);

/** One kind's facts for the rule: the engine's reading of it (null: the engine has not read it) and what the client sees. */
interface Draft {
  key: string;
  kind: SiteTaskKind;
  engine: SiteTaskCheck | null;
  payload: Record<string, unknown>;
  /** indexing: done because our fetch saw every page fixed and Google has not read them again yet (FIX_CONTRACT `fix_seen_at`) */
  pendingGoogle?: boolean;
}

function indexnowDraft(i: SiteTaskInputs['indexnow'], stored: StoredSiteTask | undefined): Draft | null {
  const keyUrl = i?.keyUrl || str(stored?.payload.keyUrl);
  const key = (keyUrl.match(/\/([a-f0-9]{32})\.txt$/) || [])[1] || '';
  if (!key) return null;
  const engine: SiteTaskCheck | null = i?.keyUrl
    ? { at: i.checkedAt, ok: i.verified, by: 'weekly', message: i.verified ? 'The file was found.' : 'The file was not found.' }
    : null;
  return { key: 'indexnow', kind: 'indexnow', engine, payload: { keyUrl, key } };
}

function crawlerDraft(a: SiteTaskInputs['access'], stored: StoredSiteTask | undefined): Draft | null {
  const answer = new Set(AI_ANSWER_BOTS.map((b) => b.bot.toLowerCase()));
  const blocked = (a?.bots ?? []).filter((b) => b.group === 'answer' && answer.has(b.bot.toLowerCase()) && (!b.allowed || b.blockedPaths.length));
  if (!blocked.length && !stored) return null;
  // the bots to check: the ones blocked now, else the ones the task was opened for (kept so a done task still says what was fixed)
  const bots = blocked.length
    ? blocked.map((b) => ({ bot: b.bot, owner: b.owner, rule: b.rule, paths: b.allowed ? b.blockedPaths : ['/', ...b.blockedPaths] }))
    : (Array.isArray(stored?.payload.bots) ? (stored!.payload.bots as Record<string, unknown>[]) : []).map((b) => ({ bot: str(b.bot), owner: str(b.owner), rule: str(b.rule), paths: strs(b.paths) }));
  if (!bots.length) return null;
  const engine: SiteTaskCheck | null = a?.checkedAt
    ? blocked.length
      ? { at: a.checkedAt, ok: false, by: 'weekly', message: `robots.txt blocked ${blocked.map((b) => b.bot).join(', ')}.` }
      : { at: a.checkedAt, ok: true, by: 'weekly', message: 'Every AI search crawler was allowed.' }
    : null;
  // a reading older than the task itself says nothing about the fix
  return { key: 'ai_crawlers', kind: 'ai_crawlers', engine: engine && stored && engine.ok && engine.at < stored.createdAt ? null : engine, payload: { bots } };
}

/** AIR: an action the engine confirmed (done = it happened by its own check, verified = it also counted) */
const AI_RANK_DONE = new Set(['done', 'verified']);
/** AIR: an action still waiting for the client */
const AI_RANK_OPEN = new Set(['proposed', 'queued', 'in_progress']);

/**
 * AIR (2026-11-06): the AI-ranking plan's human steps (`ai_rank:<lever>:<ref>`). The engine decides done: the weekly run checks each step itself
 * (the robots.txt rule, the profile page naming the client, the article live) and sets the action's status. The rules:
 * - the steps of the newest on-mode run are listed; at most AI_RANK_STEPS_NEW_PER_WEEK new ones a week and AI_RANK_STEPS_OPEN_MAX open at once;
 * - a stored step the newest run does not list stays while its action is open, and is done when the engine confirmed it;
 * - a step whose action expired, did not happen or was refused is not listed any more (the plan moved on), nor is any step of a website that
 *   is not in `on` mode (switching AI ranking off hides them; switching it on again brings them back).
 */
function aiRankDrafts(a: SiteTaskInputs['aiRank'], stored: StoredSiteTask[]): Draft[] {
  if (!a) return [];
  const mine = stored.filter((x) => x.kind === 'ai_rank');
  const byKey = new Map(mine.map((x) => [x.key, x]));
  const engineOf = (actionId: string): SiteTaskCheck | null =>
    AI_RANK_DONE.has(a.statusOf[actionId] ?? '') ? { at: a.checkedAt, ok: true, by: 'weekly', message: 'The weekly AI ranking check found this step done.' } : null;
  const weekAgo = new Date(Date.parse(a.checkedAt) - 7 * 864e5).toISOString();
  let fresh = mine.filter((x) => x.createdAt >= weekAgo).length;
  let open = 0;
  const out: Draft[] = [];
  const seen = new Set<string>();
  // the stored ones first: a step already shown keeps its place
  for (const st of mine) {
    const id = str(st.payload.actionId);
    const step = a.steps.find((x) => x.key === st.key);
    const status = a.statusOf[id] ?? str(step?.status);
    // RC-3: a step our own check confirmed on the address the client gave stays listed (done), whatever the plan did since
    const ownDone = !!st.lastCheck?.ok && !engineBy(st.lastCheck.by);
    const ownSeen = ownDone || (!!st.doneAt && !!str(st.payload.clientUrl));   // once confirmed, a later miss reopens it instead of hiding it
    if (!step && !AI_RANK_OPEN.has(status) && !AI_RANK_DONE.has(status) && !ownSeen) continue;
    const engine = engineOf(id);
    if (!engine && !ownDone) open++;
    seen.add(st.key);
    out.push({ key: st.key, kind: 'ai_rank', engine, payload: step ? { ...aiRankPayload(step), ...aiRankOwn(st.payload) } : st.payload });
  }
  for (const step of a.steps) {
    if (seen.has(step.key) || byKey.has(step.key) || !/^ai_rank:/.test(step.key)) continue;
    const status = a.statusOf[step.actionId] ?? step.status;
    if (status && !AI_RANK_OPEN.has(status)) continue;
    if (fresh >= AI_RANK_STEPS_NEW_PER_WEEK || open >= AI_RANK_STEPS_OPEN_MAX) break;
    fresh++;
    open++;
    seen.add(step.key);
    out.push({ key: step.key, kind: 'ai_rank', engine: null, payload: aiRankPayload(step) });
  }
  return out;
}
/** RC-3: what the client gave on a stored step (the address and the business names our check looked for) survives a new plan's payload */
const aiRankOwn = (p: Record<string, unknown>): Record<string, unknown> => ({ ...(str(p.clientUrl) ? { clientUrl: str(p.clientUrl) } : {}), ...(Array.isArray(p.names) ? { names: p.names } : {}) });
const aiRankPayload = (x: AiRankStep): Record<string, unknown> => ({ lever: x.lever, ref: x.key.split(':').slice(2).join(':'), what: x.what, why: x.why, check: x.check, url: x.url, actionId: x.actionId, label: x.label });

/** AIR: the monthly ask (`ai_export:<yyyy-mm>`): done once this month's Bing AI Performance and Search Console AI uploads both arrived. */
function aiExportDraft(e: SiteTaskInputs['aiExport'], stored: StoredSiteTask[]): Draft | null {
  if (!e || !/^\d{4}-\d{2}$/.test(e.month)) return null;
  const key = aiExportTaskKey(e.month);
  const missing = [e.bing ? '' : 'Bing', e.gsc ? '' : 'Search Console'].filter(Boolean);
  const engine: SiteTaskCheck = missing.length
    ? { at: e.checkedAt, ok: false, by: 'monthly', message: `This month's ${missing.join(' and ')} upload ${missing.length === 1 ? 'is' : 'are'} not here yet.` }
    : { at: e.checkedAt, ok: true, by: 'monthly', message: "Both of this month's AI reports are uploaded." };
  const st = stored.find((x) => x.key === key);
  return { key, kind: 'ai_export', engine: !engine.ok && st?.lastCheck?.ok && st.lastCheck.at > engine.at ? null : engine, payload: { month: e.month } };
}

/**
 * CR1201-CLAIM: one step per kept claim whose words a website can carry ("18+ years"). Our own check of the client's pages decides done.
 * A claim ends only for a reason on record (`gone` = answered / retired / engine_removed / expired / facts, with `endedAt`), and the ending is
 * DURABLE (review round 2, N-H1): the server writes it on the step row, and a later reading that does not mention the claim never reopens it.
 * Only a NEWER answer that says it again (its seenAt after `endedAt`) reopens the step. `cleanSince` (when our check first found the pages
 * clean) is kept on the stored row by the server.
 */
function aiClaimDrafts(a: SiteTaskInputs['aiClaims'], stored: StoredSiteTask[]): Draft[] {
  const mine = stored.filter((x) => x.kind === 'ai_claim');
  const out: Draft[] = [];
  const seen = new Set<string>();
  const byOf = (p: Record<string, unknown>): SiteTaskCheckBy => (str(p.cadence) === 'monthly' ? 'monthly' : 'weekly');
  const ended = (st: StoredSiteTask, why: AiClaimEnd, at: string): Draft => ({
    key: st.key,
    kind: 'ai_claim',
    engine: { at, ok: true, by: byOf(st.payload), message: aiClaimEndText({ engines: strs(st.payload.engines) }, why) },
    payload: { ...st.payload, gone: why, endedAt: at },
  });
  const endOf = (st: StoredSiteTask | undefined): AiClaimEnd | '' => (st ? (str(st.payload.gone) as AiClaimEnd | '') : '');
  for (const c of a?.claims ?? []) {
    if (!c.markers.length || seen.has(c.key)) continue;
    seen.add(c.key);
    const st = mine.find((x) => x.key === c.key);
    const was = endOf(st);
    const endedAt = str(st?.payload.endedAt);
    // an ended claim stays ended unless this answer is newer than its ending
    if (st && was && !(c.seenAt > endedAt)) { out.push(ended(st, was, endedAt)); continue; }
    const again = !!(st && was);
    out.push({
      key: c.key,
      kind: 'ai_claim',
      engine: again ? { at: c.seenAt, ok: false, by: c.cadence === 'monthly' ? 'monthly' : 'weekly', message: `${c.engines.join(', ') || 'An AI assistant'} said it again.` } : null,
      // review round 3 (N3-M3): a reopen keeps when our check first found the pages clean, so the "other places" advice still works
      payload: { ...aiClaimPayload(c), ...(str(st?.payload.cleanSince) ? { cleanSince: str(st!.payload.cleanSince) } : {}) },
    });
  }
  for (const st of mine) {
    if (seen.has(st.key)) continue;
    const was = endOf(st);
    if (was) { out.push(ended(st, was, str(st.payload.endedAt))); continue; }
    // review M2 / M4: the engine's recorded reason, or our own judgement of a claim the reading still lists ('facts'); else it keeps its state
    const why: AiClaimEnd | '' = a ? (a.ended[st.key] ?? (a.listed.includes(st.key) ? 'facts' : '')) : '';
    out.push(why ? ended(st, why, a!.checkedAt) : { key: st.key, kind: 'ai_claim', engine: null, payload: st.payload });
  }
  return out;
}
const aiClaimPayload = (c: AiClaim): Record<string, unknown> => ({ claim: c.claim, correct: c.correct, engines: c.engines, questions: c.questions, seenAt: c.seenAt, cadence: c.cadence, nextAsk: c.nextAsk, markers: c.markers, pages: c.pages });
/** The stored payload as a claim (aiClaimStatus reads it). */
export function aiClaimOfPayload(key: string, p: Record<string, unknown>): AiClaim {
  return {
    key,
    text: `${str(p.claim)} → ${str(p.correct)}`,
    claim: str(p.claim),
    correct: str(p.correct),
    engines: strs(p.engines),
    questions: strs(p.questions),
    seenAt: str(p.seenAt),
    cadence: str(p.cadence) === 'monthly' ? 'monthly' : 'weekly',
    nextAsk: str(p.nextAsk),
    markers: (Array.isArray(p.markers) ? (p.markers as Record<string, unknown>[]) : []).map((m) => ({ kind: (str(m.kind) || 'text') as 'number' | 'phone' | 'text', n: str(m.n), ...(m.plus ? { plus: true } : {}), ...(m.noun ? { noun: str(m.noun) } : {}), text: str(m.text) })).filter((m) => m.text),
    pages: strs(p.pages),
  };
}

/** 2026-11-05: one step for the old pages whose improved version went live at another address (`indexing:merge`). Our own fetch decides. */
function mergeDraft(m: SiteTaskInputs['merges'], stored: StoredSiteTask | undefined, plan?: RedirectPlan): Draft | null {
  // TR28-F H17: a pair the website's redirect plan refuses (it would loop with a redirect the site serves, or with another step) is never asked
  // review M1 (TR28 integration): the merge step is the plan's first authority. A pair that loops only with a redirect the website serves
  // today (a reading of /x -> /x-2, current or stale) is kept, with that redirect to remove first; a pair refused against other advice is not
  const servedLoop = (x: { from?: unknown; to?: unknown }) => {
    const r = plan ? planRefusal(plan, str(x.from), str(x.to)) : null;
    return r && r.reason === 'loop' && r.served && r.against ? r.against : '';
  };
  const ok = (x: { from?: unknown; to?: unknown }) => !plan || !planRefusal(plan, str(x.from), str(x.to)) || !!servedLoop(x);
  const pairs = (m?.pairs ?? [])
    .filter((x) => x.from && x.to && ok(x))
    .map((x) => (servedLoop(x) ? { ...x, removeFirst: servedLoop(x) } : x))
    .slice(0, INDEXING_MERGE_MAX_PAIRS);
  if (pairs.length) return { key: INDEXING_MERGE_KEY, kind: 'index_merge', engine: null, payload: { pairs } };
  if (!stored) return null;
  const kept = Array.isArray(stored.payload?.pairs) ? (stored.payload.pairs as Record<string, unknown>[]) : null;
  return { key: INDEXING_MERGE_KEY, kind: 'index_merge', engine: null, payload: kept ? { ...stored.payload, pairs: kept.filter(ok) } : stored.payload };
}

/**
 * TR28-F H17: the one redirect plan of the website's steps (`redirect-plan.ts`): the merge step's pairs (as read, or as stored), then the
 * broken-page steps, against the redirects the website serves (Index coverage's readings and the merge pairs our daily check found done).
 */
export function siteRedirectPlan(inputs: Pick<SiteTaskInputs, 'merges' | 'reclaim' | 'served'>, stored: readonly StoredSiteTask[], extra: readonly RedirectAdvice[] = []): RedirectPlan {
  const st = stored.find((x) => x.key === INDEXING_MERGE_KEY);
  const fresh = inputs.merges?.pairs?.length ? inputs.merges.pairs : Array.isArray(st?.payload?.pairs) ? (st!.payload.pairs as Record<string, unknown>[]) : [];
  const advice: RedirectAdvice[] = [
    ...fresh.map((x) => ({ from: str(x.from), to: str(x.to), source: 'merge' as const })),
    ...(inputs.reclaim?.items ?? []).map((x) => ({ from: x.brokenUrl, to: x.redirectTo, source: 'reclaim' as const })),
    // review of backlinks round 3 (R3-5): the Link Builder's Wayback addresses join the SAME plan ("Redirects to add" reads it). Their source
    // is the last authority, so they never change what the plan decides for the merge step or the broken-page steps.
    ...extra,
  ];
  return redirectPlan(advice, siteServedRedirects(inputs, stored));
}
/** R3-5: the redirects the website serves today as the plan reads them (Index coverage's readings, and the merge pairs our check found done) */
export function siteServedRedirects(inputs: Pick<SiteTaskInputs, 'served'>, stored: readonly StoredSiteTask[]): { from: string; to: string }[] {
  return [...(inputs.served ?? []), ...mergedPairsOf(stored.find((x) => x.key === INDEXING_MERGE_KEY))];
}
/** One pair of the merge step. CR23 (client report 2026-11-23): `why` / `keyword` / `also` from searchDuplicatesOf (absent on a step stored
 *  before, which keeps its old words). */
export interface MergePair {
  from: string;
  to: string;
  at: string;
  /** review M1 (TR28): the website serves `to` -> this address today; that redirect is removed first, or the two would loop */
  removeFirst?: string;
  why?: SearchDuplicateKind;
  keyword?: string;
  also?: string[];
  reverse?: boolean;
  /** K1: the copy holds newer text for the same search; CR26 U1: or text written for another search (`otherText`), the kept page's own
   *  search being `keepSearch` (the step words name it: keep the original and its own title) */
  improved?: boolean;
  otherText?: string;
  keepSearch?: string;
}
/**
 * CR23: the payload a stored merge step takes from a new reading. Pairs our last check found one page again stay in it (the Content page's
 * "Moved: X now redirects here" reads them, and the daily check keeps confirming them) when the new reading no longer lists them (an old
 * address the inventory now reads as a redirect is not derived again). New pairs first; at most twice the step's cap.
 */
export function mergePayloadKeepingDone(stored: Record<string, unknown> | null | undefined, last: SiteTaskCheck | null | undefined, next: Record<string, unknown>): Record<string, unknown> {
  const k = (u: string) => indexPath(u).toLowerCase().replace(/\/+$/, '');
  const fresh = Array.isArray(next.pairs) ? (next.pairs as Record<string, unknown>[]) : [];
  const have = new Set(fresh.map((x) => k(str(x?.from))));
  const done = new Set(mergedPairsOf({ payload: stored ?? {}, lastCheck: last ?? null }).map((x) => k(x.from)));
  const kept = (Array.isArray(stored?.pairs) ? (stored!.pairs as Record<string, unknown>[]) : []).filter((x) => done.has(k(str(x?.from))) && !have.has(k(str(x?.from))));
  return kept.length ? { ...next, pairs: [...fresh, ...kept].slice(0, 2 * INDEXING_MERGE_MAX_PAIRS) } : next;
}
/** CR23: the merge step's pairs that our last check did not find one page again. */
function openMergePairs(payload: Record<string, unknown>, last: SiteTaskCheck | null): MergePair[] {
  const done = new Set((last?.pairs ?? []).filter((x) => x.done).map((x) => indexPath(x.from).toLowerCase().replace(/\/+$/, '')));
  return mergePairsOf(payload).filter((x) => !done.has(indexPath(x.from).toLowerCase().replace(/\/+$/, '')));
}
/** CR23: the derived merge step lists an old address the stored step did not (a new pair of one search): a done step is open again for it.
 *  CR23 fix round (REVIEW_APP M5): "did not" means neither the stored pairs nor any pair our check ever read (`last`, done ones included), so a
 *  pair that drops out of the capped list and comes back never reopens a done step. */
export function mergeHasNewPairs(stored: Record<string, unknown> | null | undefined, next: Record<string, unknown>, last?: SiteTaskCheck | null): boolean {
  const had = new Set([...mergePairsOf(stored ?? {}), ...(last?.pairs ?? [])].map((x) => indexPath(x.from).toLowerCase().replace(/\/+$/, '')));
  return mergePairsOf(next).some((x) => !had.has(indexPath(x.from).toLowerCase().replace(/\/+$/, '')));
}
// prod 2026-11-10: a pair whose old address is the home page (stored before that rule) is never asked for nor checked (isSiteRoot)
export const mergePairsOf = (p: Record<string, unknown>): MergePair[] =>
  (Array.isArray(p.pairs) ? (p.pairs as Record<string, unknown>[]) : [])
    .map((x) => {
      const why = str(x?.why);
      const also = Array.isArray(x?.also) ? (x.also as unknown[]).map(str).filter(Boolean) : [];
      return {
        from: str(x?.from),
        to: str(x?.to),
        at: str(x?.at),
        ...((SEARCH_DUPLICATE_KINDS as readonly string[]).includes(why) ? { why: why as SearchDuplicateKind } : {}),
        ...(str(x?.keyword) ? { keyword: str(x?.keyword) } : {}),
        ...(also.length ? { also } : {}),
        ...(x?.reverse === true ? { reverse: true } : {}),
        ...(x?.improved === true ? { improved: true } : {}),
        ...(str(x?.removeFirst) ? { removeFirst: str(x?.removeFirst) } : {}),   // review M1: the website's reverse redirect to remove first
        ...(str(x?.otherText) ? { otherText: str(x?.otherText), keepSearch: str(x?.keepSearch) } : {}),
      };
    })
    .filter((x) => x.from && x.to && !isSiteRoot(x.from));

function redirectDrafts(r: SiteTaskInputs['reclaim'], stored: StoredSiteTask[], plan?: RedirectPlan): Draft[] {
  // TR28-F H17: the target the plan gives (the end of a chain, the merge step's own target on a conflict; none when it would loop)
  const target = (from: string, to: string): string => {
    if (!plan || !to) return to;
    const no = planRefusal(plan, from, to);
    if (no) return no.reason === 'conflict' && no.against ? no.against : '';
    return plan.advised.find((a) => a.source === 'reclaim' && a.from === from && (a.via ?? a.to) === to)?.to ?? to;
  };
  const out: Draft[] = [];
  const items = [...(r?.items ?? [])].filter((x) => x.brokenUrl).sort((a, b) => b.links - a.links);
  // every page the report still lists, capped or not: a stored step whose page fell below the cap is still broken, not fixed
  const listed = new Map<string, (typeof items)[number]>();
  for (const it of items) if (!listed.has(redirectTaskKey(it.brokenUrl))) listed.set(redirectTaskKey(it.brokenUrl), it);
  const storedKeys = new Set(stored.filter((s) => s.kind === 'redirect').map((s) => s.key));
  const live = new Set<string>();
  let fresh = 0;
  for (const [key, it] of listed) {
    // a new step only for the pages with the most links; one already stored keeps being read
    if (!storedKeys.has(key) && fresh >= SITE_TASK_MAX_REDIRECTS) continue;
    if (!storedKeys.has(key)) fresh++;
    live.add(key);
    out.push({
      key,
      kind: 'redirect',
      engine: { at: r!.receivedAt, ok: false, by: 'monthly', message: 'The page was still broken.' },
      payload: { brokenUrl: it.brokenUrl, redirectTo: target(it.brokenUrl, it.redirectTo), links: it.links, domains: it.domains.slice(0, 5) },
    });
  }
  // a stored redirect task the latest report no longer lists: that report (if it came after the task) reads it as fixed
  for (const s of stored.filter((s) => s.kind === 'redirect' && !live.has(s.key))) {
    const later = r && r.receivedAt > s.createdAt;
    out.push({
      key: s.key,
      kind: 'redirect',
      engine: later ? { at: r!.receivedAt, ok: true, by: 'monthly', message: 'The page was no longer listed as broken.' } : null,
      payload: s.payload,
    });
  }
  return out;
}

/**
 * Index coverage (2026-10-29, fix wave 1): one step per cause only the client can fix (`indexing:<cause>`), listing up to 25 of its pages
 * (most impressions first) and how many there are, plus the sitemap step (`indexing:sitemap`) when Search Console has no sitemap or
 * reports errors in one. The rules:
 * - The engine's reading of a cause is the newest time GOOGLE read one of its pages with that cause (A5), so the engine's weekly re-fetch of
 *   a page never reopens a step our own check found fixed.
 * - A page our fetch saw fixed after Google's last reading (`fix_seen_at`) is waiting for Google: when every page of a cause is, the step
 *   is done ("fixed on your site, waiting for Google") and is never reopened by Google's older reading.
 * - A cause read only in part (its read hit the cap, A6) never reads as done; a stored step keeps its last state.
 * - One page, one ask: a page that is already a `redirect:` step is left out of the list; a cause whose pages are ALL such steps has no
 *   step at all, never a "done" (A7).
 * - A stored step whose cause the newest run lists nowhere any more is done by that run, if the run came after the step was stored.
 */
function indexingDrafts(ix: SiteTaskInputs['indexing'], stored: StoredSiteTask[], skipUrls: ReadonlySet<string>): Draft[] {
  const out: Draft[] = [];
  const handled = new Set<string>();
  for (const c of ix?.causes ?? []) {
    const key = indexingTaskKey(c.cause);
    const st = stored.find((x) => x.key === key);
    const urls = c.urls.filter((u) => !skipUrls.has(redirectTaskKey(u)));
    const hidden = c.urls.length - urls.length;
    const total = Math.max(0, c.total - hidden);
    handled.add(key);
    if (total > 0) {
      // R1: Google read some of these pages again after a fix we saw and still sees the problem: its reading says so, and the payload
      // carries it so the app's own check (a browser-like fetch) can never call the step done while it holds
      const still = Math.min(total, Number(c.googleStillSees) || 0);
      out.push({
        key,
        kind: 'indexing',
        engine: {
          at: c.readAt || ix!.runAt,
          ok: false,
          by: 'index',
          message: still
            ? `Google read ${still === 1 ? 'a page' : `${still} pages`} again after the change we saw on your website and still sees the problem.`
            : `Google's newest reading still lists ${total} page${total === 1 ? '' : 's'} with this problem.`,
        },
        payload: {
          cause: c.cause,
          urls: urls.slice(0, INDEXING_TASK_MAX_URLS),
          total,
          ...(c.pending ? { pending: c.pending } : {}),
          ...(still ? { googleStillSees: still } : {}),
          // wave 2: the listed pages with a title of their own (canonical to another page): our check closes them only on a canonical naming the page
          ...(c.ownTitle?.length ? { ownTitle: c.ownTitle.filter((u) => urls.slice(0, INDEXING_TASK_MAX_URLS).includes(u)) } : {}),
        },
      });
      continue;
    }
    // every listed page is already another step's ask: no step of its own, and never a "done" (A7)
    if (hidden > 0 && !c.pending) continue;
    // read only in part: nothing is concluded (A6)
    if (!c.complete) {
      if (st) out.push({ key, kind: 'indexing', engine: null, payload: st.payload });
      continue;
    }
    if (c.pending > 0) {
      out.push({
        key,
        kind: 'indexing',
        engine: { at: c.pendingAt || ix!.runAt, ok: true, by: 'index', message: `Fixed on your site: we saw the change on ${c.pending === 1 ? 'the page' : c.pending === 2 ? 'both pages' : `all ${c.pending} pages`}. Waiting for Google to read ${c.pending === 1 ? 'it' : 'them'} again.` },
        payload: st?.payload ?? { cause: c.cause, urls: [], total: c.pending },
        pendingGoogle: true,
      });
    } else if (st) {
      out.push(storedDone(st, ix!.runAt));
    }
  }
  // the sitemap step (X5): Search Console has no sitemap, or reports errors in one
  const sm = ix?.sitemap ?? null;
  const smStored = stored.find((x) => x.key === INDEXING_SITEMAP_KEY);
  const auto = !!ix?.sitemapAuto && !!sm && sm.submitted === 0 && sm.errors === 0;
  if (sm && !auto && (sm.submitted === 0 || sm.errors > 0)) {
    handled.add(INDEXING_SITEMAP_KEY);
    out.push({
      key: INDEXING_SITEMAP_KEY,
      kind: 'indexing',
      engine: { at: sm.at, ok: false, by: 'index', message: sm.submitted === 0 ? 'Search Console lists no sitemap for this website.' : `Search Console reports ${sm.errors} error${sm.errors === 1 ? '' : 's'} in your sitemap.` },
      payload: {
        cause: 'sitemap',
        submitted: sm.submitted,
        errors: sm.errors,
        // W1: the switch is on but the engine will not submit: the step says why (absent when the switch is off)
        ...(ix?.sitemapBlocked && ix.sitemapBlocked !== 'switch_off' ? { blocked: ix.sitemapBlocked } : {}),
      },
    });
  } else if (smStored) {
    handled.add(INDEXING_SITEMAP_KEY);
    const later = !!sm && sm.at > smStored.createdAt;
    out.push({ key: INDEXING_SITEMAP_KEY, kind: 'indexing', engine: later ? { at: sm!.at, ok: true, by: 'index', message: 'Search Console lists your sitemap and reports no errors in it.' } : null, payload: smStored.payload });
  }
  // wave 3 (DESIGN_WAVE3 §3.3): a sitemap without usable dates (the engine's rule raises it; our own check and the engine's next reading close it)
  const sd = ix?.sitemapDates ?? null;
  const sdStored = stored.find((x) => x.key === INDEXING_SITEMAP_DATES_KEY);
  if (sd?.missing) {
    handled.add(INDEXING_SITEMAP_DATES_KEY);
    out.push({
      key: INDEXING_SITEMAP_DATES_KEY,
      kind: 'indexing',
      engine: { at: sd.at, ok: false, by: 'index', message: sitemapDatesLine(sd) },
      payload: { cause: 'sitemap_dates', urls: sd.urls, withLastmod: sd.withLastmod, distinct: sd.distinct },
    });
  } else if (sdStored) {
    handled.add(INDEXING_SITEMAP_DATES_KEY);
    const later = !!sd && sd.at > sdStored.createdAt;
    out.push({ key: INDEXING_SITEMAP_DATES_KEY, kind: 'indexing', engine: later ? { at: sd!.at, ok: true, by: 'index', message: SITEMAP_DATES_DONE } : null, payload: sdStored.payload });
  }
  for (const st of stored.filter((x) => x.kind === 'indexing' && !handled.has(x.key))) {
    if (!indexingCauseOfKey(st.key)) continue;
    out.push(ix ? storedDone(st, ix.runAt) : { key: st.key, kind: 'indexing', engine: null, payload: st.payload });
  }
  return out;
}

/**
 * A stored step whose cause the newest run lists nowhere any more: done by that run, if it came after the step was stored. Its sentence says
 * only what the reading shows (fix wave 2, N-app-1 / N-app-2): the engine's rows hold no page of this cause left to fix on the website and
 * none waiting for Google. It never claims Google's reading of the pages themselves.
 */
const INDEXING_NONE_LEFT = 'The daily index check lists no page with this problem left to fix on your website.';
function storedDone(st: StoredSiteTask, runAt: string): Draft {
  const later = runAt > st.createdAt;
  return { key: st.key, kind: 'indexing', engine: later ? { at: runAt, ok: true, by: 'index', message: INDEXING_NONE_LEFT } : null, payload: st.payload };
}

/** A pair of the links step: the page to link to, the page to add the link on, and when the pair was first listed (ISO). */
export interface IndexLinkPair {
  target: string;
  source: string;
  since: string;
}
export function linkPairsOf(p: Record<string, unknown> | null | undefined): IndexLinkPair[] {
  return (Array.isArray(p?.pairs) ? (p!.pairs as Record<string, unknown>[]) : [])
    .map((x) => ({ target: str(x?.target), source: str(x?.source), since: str(x?.since) }))
    .filter((x) => /^https?:\/\//i.test(x.target) && /^https?:\/\//i.test(x.source))
    .slice(0, INDEXING_LINKS_MAX_PAIRS);
}
const LINKS_NONE_LEFT = 'The daily index check lists no page that still needs a link from another page of your website.';

/**
 * wave 2 (DESIGN_WAVE2 §3.2): the one step for the pages that need a link from another page of the website (`indexing:links`), listing up to
 * 10 (page to link to, page to add the link on) pairs. The rules:
 * - Our own check opens the pages to add the link on and looks for the link; it decides (the engine reads only the home page and parent
 *   pages, so it cannot see a link added on an article).
 * - The engine's reading only closes pairs: a page no longer in its list (linked from the home page or a parent, in search, gone) leaves the
 *   step; when none is left the step is done by the daily index check.
 * - The pairs are kept as they were listed (the page to add the link on does not change under the client); new pages join the list while
 *   the step is to do. A pair listed after our last check makes the engine's reading "not checked yet", so a done step never stands for
 *   pairs nobody checked.
 */
function linksDraft(l: IndexingLinksReading | null | undefined, st: StoredSiteTask | undefined): Draft | null {
  const key = INDEXING_LINKS_KEY;
  if (!l) return st ? { key, kind: 'index_links', engine: null, payload: st.payload } : null;
  const prev = linkPairsOf(st?.payload);
  const open = l.targets;
  const pairs: IndexLinkPair[] = [];
  // a fresh pair is dated after the stored row's last reading, so it is never covered by a check that did not open it
  const lastAt = st?.lastCheck?.at ?? '';
  const fresh = lastAt && lastAt >= l.runAt ? new Date(Date.parse(lastAt) + 1).toISOString() : l.runAt;
  for (const x of prev) if (open.some((t) => samePageUrl(t.url, x.target))) pairs.push(x);
  for (const t of open) {
    if (pairs.length >= INDEXING_LINKS_MAX_PAIRS) break;
    if (!t.sources.length || pairs.some((x) => samePageUrl(x.target, t.url))) continue;
    pairs.push({ target: t.url, source: t.sources[0], since: fresh });
  }
  const total = open.filter((t) => t.sources.length || pairs.some((x) => samePageUrl(x.target, t.url))).length;
  if (!pairs.length) {
    if (!st) return null;
    // the engine's list holds no page left to link to (from a complete read, made after the step was stored): done by that reading
    const later = l.complete && l.runAt > st.createdAt;
    return { key, kind: 'index_links', engine: later ? { at: l.runAt, ok: true, by: 'index', message: LINKS_NONE_LEFT } : null, payload: st.payload };
  }
  const ownAt = st?.lastCheck && !engineBy(st.lastCheck.by) ? st.lastCheck.at : '';
  const unchecked = st ? pairs.filter((x) => !ownAt || x.since > ownAt) : [];
  const engine: SiteTaskCheck | null =
    st && unchecked.length && (ownAt || st.lastCheck)
      ? { at: unchecked.map((x) => x.since).sort().pop() || l.runAt, ok: false, by: 'index', message: `${unchecked.length === 1 ? 'One more page needs' : `${unchecked.length} more pages need`} a link from another page of your website.` }
      : null;
  return { key, kind: 'index_links', engine, payload: { pairs, total: Math.max(total, pairs.length) } };
}

/** R3-P3: a pair of a backlinked page's step (the page to add the link on, the page to link to, the link text and the sentence). */
export interface BlInternalPair {
  source: string;
  target: string;
  anchor: string;
  sentence: string;
  since: string;
}
export function blInternalPairsOf(p: Record<string, unknown> | null | undefined): BlInternalPair[] {
  return (Array.isArray(p?.pairs) ? (p!.pairs as Record<string, unknown>[]) : [])
    .map((x) => ({ source: str(x?.source), target: str(x?.target), anchor: str(x?.anchor), sentence: str(x?.sentence), since: str(x?.since) }))
    .filter((x) => /^https?:\/\//i.test(x.target) && /^https?:\/\//i.test(x.source))
    .slice(0, BL_INTERNAL_LINKS_MAX);
}
const BL_INTERNAL_NOT_NEEDED = 'The latest backlink check no longer lists this page among the pages other websites link to, so this step is not needed any more.';

/**
 * R3-P3 (backlinks spec item 1): one step per page other websites link to (`bl_internal:<path>`, at most 3 new), asking for links from it to
 * the pages that sell. The rules:
 * - Our own check opens the page and looks for the links (the same check as the links step); one of them is enough to tick it off.
 * - The links are kept as they were first listed, so the list does not change under the client; the counts follow the newest reading.
 * - The engine never says a link is there. A stored step the newest reading no longer lists (made after the step) closes as not needed,
 *   unless our check already found it done.
 */
function blInternalDrafts(r: SiteTaskInputs['blInternal'], stored: StoredSiteTask[]): Draft[] {
  const mine = stored.filter((s) => s.kind === 'bl_internal');
  const byKey = new Map(mine.map((s) => [s.key, s]));
  const out: Draft[] = [];
  const listed = new Set<string>();
  let fresh = 0;
  for (const p of r?.pages ?? []) {
    if (!p.links.length) continue;
    const key = blInternalTaskKey(p.url);
    if (listed.has(key)) continue;
    const st = byKey.get(key);
    if (!st && fresh >= BL_INTERNAL_PAGES_MAX) continue;
    if (!st) fresh++;
    listed.add(key);
    const kept = blInternalPairsOf(st?.payload);
    const pairs: BlInternalPair[] = kept.length
      ? kept
      : p.links.slice(0, BL_INTERNAL_LINKS_MAX).map((l) => ({ source: p.url, target: l.target, anchor: l.anchor, sentence: l.sentence, since: r!.at }));
    out.push({ key, kind: 'bl_internal', engine: null, payload: { source: p.url, path: blInternalPath(p.url), title: p.title, domains: p.domains, dofollow: p.dofollow, pairs } });
  }
  for (const s of mine.filter((s) => !listed.has(s.key))) {
    const doneByUs = !!s.doneAt || !!s.lastCheck?.ok;
    const later = !!r && !!r.at && r.at > s.createdAt && !doneByUs;
    out.push({ key: s.key, kind: 'bl_internal', engine: later ? { at: r!.at, ok: true, by: 'weekly', notNeeded: true, message: BL_INTERNAL_NOT_NEEDED } : null, payload: s.payload });
  }
  return out;
}

const isSitemapStep = (p: Record<string, unknown>) => str(p.cause) === 'sitemap';
/** wave 3 (§3.3): the sitemap dates step (`indexing:sitemap_dates`), a site-level step that names no cause of a page */
const isSitemapDatesStep = (p: Record<string, unknown>) => str(p.cause) === 'sitemap_dates';
const SITEMAP_DATES_DONE = 'Your sitemap gives the date each page last changed.';
/** What a sitemap's date counts say, in words (the engine's reading and our own check). */
export function sitemapDatesLine(d: { urls: number; withLastmod: number; distinct: number }): string {
  const urls = `${d.urls.toLocaleString('en-US')} page${d.urls === 1 ? '' : 's'}`;
  if (!d.withLastmod) return `Your sitemap lists ${urls} and gives no date for any of them.`;
  if (d.withLastmod < d.urls) return `Your sitemap lists ${urls} and gives a date for ${d.withLastmod.toLocaleString('en-US')} of them.`;
  if (d.distinct <= 1) return `Your sitemap lists ${urls} and gives every one the same date, so Google cannot tell which pages changed.`;
  return `Your sitemap lists ${urls} and gives a date for each of them.`;
}
/** R1: how many of a step's pages Google read again after a fix we saw and still sees with the problem (0: none, or not an indexing step) */
export const googleStillSees = (p: Record<string, unknown> | null | undefined): number => Math.max(0, Number(p?.googleStillSees) || 0);
const indexingCauseOf = (p: Record<string, unknown>): IndexSiteFixCause => (indexingCauseOfKey(`indexing:${str(p.cause)}`) ?? 'noindex');

/** A8: what a done indexing step says is true now, cause by cause (what we checked, never a promise about Google). */
const INDEXING_DONE: Record<IndexSiteFixCause, string> = {
  noindex: 'These pages open without a noindex instruction, in the page or in your server\'s answer.',
  robots_blocked: 'Your robots.txt lets Google read these pages.',
  server_error: 'These pages answer normally (200).',
  access_denied: 'These pages open for everyone (200).',
  not_found: 'Each address opens a page again, or redirects permanently to a page of yours that opens.',
  soft_404: 'These pages have real content now, or answer 404 as a page that is gone should.',
  canonical_elsewhere: 'Each page names itself as the main version, or your sitemap no longer lists the copy.',
  redirect: 'Your sitemap no longer lists addresses that redirect.',
  redirect_error: 'Each address now ends on a page of yours that opens.',
  not_in_sitemap: 'Your sitemap lists these pages.',
  indexed_not_in_sitemap: 'Your sitemap lists these pages.',
};

const fmtBots = (bots: { bot: string; owner: string }[]) => bots.map((b) => (b.owner && b.owner !== b.bot ? `${b.bot}, used by ${b.owner}` : b.bot)).join('; ');

/** What a done step says: what is true now, never the problem it was (2026-10-28, seen while filming the tutorial). */
function doneDetail(d: Draft, domain: string): string {
  const p = d.payload;
  switch (d.kind) {
    case 'indexnow':
      return `The file is in place on ${domain}. New and updated pages are announced to Bing, Copilot and the other IndexNow search engines the same week.`;
    case 'ai_crawlers': {
      const bots = ((p.bots as { bot: string }[]) ?? []).map((b) => b.bot);
      return `Your robots.txt lets ${bots.join(', ')} read your pages, so AI assistants can name and cite them.`;
    }
    case 'redirect': {
      const links = Number(p.links) || 0;
      return `${pathOfUrl(str(p.brokenUrl))} now leads to a page that opens, so the ${links} link${links === 1 ? '' : 's'} from other websites keep${links === 1 ? 's' : ''} their value.`;
    }
    case 'indexing': {
      if (isSitemapStep(p)) return 'Search Console lists your sitemap and reports no errors in it. The daily index check keeps reading it.';
      if (isSitemapDatesStep(p)) return `${SITEMAP_DATES_DONE} Google uses those dates when they are accurate; the daily index check keeps reading your sitemap.`;
      const what = INDEXING_DONE[indexingCauseOf(p)];
      if (d.pendingGoogle) return `${what} We saw the change on your website; Google shows its older reading until it reads the pages again, usually within a few days. The daily index check looks up Google's reading of them again within a day or two.`;
      if (d.engine?.ok && d.engine.by === 'index') return `${INDEXING_NONE_LEFT} It keeps watching these pages.`;
      return `${what} The daily index check keeps watching them.`;
    }
    case 'index_merge': {
      const n = mergePairsOf(p).length;
      // CR23: pairs of one search (not only improvements) say so
      if (mergePairsOf(p).some((x) => x.why && x.why !== 'improved_elsewhere'))
        return `${n === 1 ? 'The two pages are' : `All ${n} pairs of pages are`} one page again, so they no longer compete for the same search. Google moves to the page you kept when it reads the old address again.`;
      return `${n === 1 ? 'The old address and its improved version are' : `All ${n} old addresses and their improved versions are`} one page again, so they no longer compete. Google moves to the improved version when it reads the old address again.`;
    }
    case 'index_links': {
      if (d.engine?.ok && d.engine.by === 'index') return `${LINKS_NONE_LEFT} Google finds a page sooner when your other pages link to it.`;
      const n = linkPairsOf(p).length;
      return `${n === 1 ? 'The link is' : `All ${n} links are`} in place. Google finds a page sooner when your other pages link to it; the daily index check keeps watching these pages.`;
    }
    case 'ai_rank':
      // RC-3: confirmed by our own reading of the address the client gave, or by the weekly check
      if (!d.engine?.ok && str(p.clientUrl)) return `Done: ${str(p.what) || aiRankLeverLabel(str(p.lever))}. We opened ${str(p.clientUrl)} and found your business on it, and the next weekly plan measures what it changes in AI answers.`;
      return `Done: ${str(p.what) || aiRankLeverLabel(str(p.lever))}. The weekly AI ranking check found it, and the next weekly plan measures what it changes in AI answers.`;
    case 'ai_export':
      return "This month's AI reports are uploaded. The AI visibility page reads them beside our own checks.";
    case 'ai_claim':
      return str(p.gone) ? aiClaimEndText({ engines: strs(p.engines) }, str(p.gone) as AiClaimEnd) : 'Your website no longer says it. AI answers change after the assistants read your site again.';
    case 'bl_internal': {
      const n = Number(p.domains) || 0;
      const label = blInternalPageLabel(str(p.path) || pathOfUrl(str(p.source)));
      return `${label.charAt(0).toUpperCase()}${label.slice(1)} links to the pages that sell in its text, so the value from the ${n === 1 ? 'website' : `${n} websites`} linking to it reaches them too. Our daily check keeps reading it.`;
    }
    default: {
      const never: never = d.kind;
      return String(never);
    }
  }
}

function present(d: Draft, domain: string): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  switch (d.kind) {
    case 'indexnow':
      return presentIndexnow(d.payload, domain);
    case 'ai_crawlers':
      return presentCrawlers(d.payload, domain);
    case 'redirect':
      return presentRedirect(d.payload);
    case 'indexing':
      return presentIndexing(d.payload, domain);
    case 'index_links':
      return presentLinks(d.payload);
    case 'index_merge':
      return presentMerge(d.payload);
    case 'ai_rank':
      return presentAiRank(d.payload);
    case 'ai_export':
      return presentAiExport(d.payload);
    case 'ai_claim':
      return presentAiClaim(d.key, d.payload);
    case 'bl_internal':
      return presentBlInternal(d.payload);
    default: {
      const never: never = d.kind;
      throw new Error(`Unknown step kind ${String(never)}`);
    }
  }
}

/** R1: the step's words when Google read pages again after a fix we saw and still sees the problem (plain words, no promise). */
export function googleStillSeesText(n: number): string {
  const one = n === 1;
  return (
    `Google read ${one ? 'one of these pages' : `${n} of these pages`} again after the change we saw on your website, and still sees the problem when it reads ${one ? 'it' : 'them'}. ` +
    'This can happen when your website shows Google something different from what a browser sees, for example a noindex, a block or an error sent only to Google by a plugin, a CDN or a server rule. ' +
    'The guide shows how to see a page the way Google gets it. Our own check opens pages the way a browser does, so it cannot tick this step off; the daily index check does once Google reads the pages without the problem.'
  );
}

function presentIndexing(p: Record<string, unknown>, domain: string): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  if (isSitemapDatesStep(p)) {
    const d = { urls: Number(p.urls) || 0, withLastmod: Number(p.withLastmod) || 0, distinct: Number(p.distinct) || 0 };
    return {
      title: 'Add the date each page last changed to your sitemap',
      detail:
        `${d.urls ? `${sitemapDatesLine(d)} ` : ''}Google uses the date a page last changed to decide which pages to read again, but only when the dates are accurate. ` +
        'Give each page the date its main content last changed, never the time your website was built. Most SEO plugins and website builders can add it for you. ' +
        'We read your sitemap and tick this step off once at least 9 in 10 pages carry a date and the dates differ.',
      values: [{ label: 'Your sitemap', value: `https://${domain}/sitemap.xml` }],
      guide: 'index-sitemap-dates',
      guideVars: {},
    };
  }
  if (isSitemapStep(p)) {
    const errors = Number(p.errors) || 0;
    const none = Number(p.submitted) === 0;
    // W1: the client switched sitemap submission on, and the engine says why it will not submit it
    const blocked = SITEMAP_BLOCKED.find((x) => x === str(p.blocked));
    const why = blocked ? sitemapBlockedText(blocked) : '';
    return {
      title: none ? 'Submit your sitemap in Search Console' : 'Fix the errors Search Console reports in your sitemap',
      detail: none
        ? why
          ? `Search Console lists no sitemap for this website. Submitting it there is how Google learns which pages you want found, and Search Console then reports on it. You switched on sitemap submission, but we will not submit it. ${why} The daily index check sees it the day after.`
          : 'Search Console lists no sitemap for this website. Submitting it there is how Google learns which pages you want found, and Search Console then reports on it. Someone with access to your Search Console can do it, or you can let Alaventra submit it: switch on sitemap submission in Tracking & monitors and give us Full access in Search Console. The daily index check sees it the day after.'
        : `Search Console reports ${errors} error${errors === 1 ? '' : 's'} in a sitemap you submitted, so Google may skip some of the pages in it. Search Console names each error; the daily index check sees the fix the day after it is resubmitted.`,
      values: [{ label: 'Your sitemap', value: `https://${domain}/sitemap.xml` }],
      guide: none && blocked === 'not_full_access' ? 'search-console-full-access' : 'index-submit-sitemap',
      guideVars: {},
    };
  }
  const cause = indexingCauseOf(p);
  const urls = (Array.isArray(p.urls) ? p.urls : []).map(str).filter(Boolean);
  // wave 2 (DESIGN_WAVE2 §3.1): canonical pages outside the sitemap have their own words; a step with both kinds says both
  const outside = cause === 'canonical_elsewhere' ? strs(p.ownTitle).filter((u) => urls.includes(u)) : [];
  const allOutside = outside.length > 0 && outside.length === urls.length;
  const base = INDEX_CAUSE_INFO[cause];
  const info = allOutside ? { ...base, meaning: INDEX_CANONICAL_PARENT.meaning, youDo: INDEX_CANONICAL_PARENT.youDo, taskTitle: INDEX_CANONICAL_PARENT.taskTitle } : base;
  const mixed = outside.length > 0 && !allOutside ? ` ${outside.length === 1 ? 'One of these pages has' : `${outside.length} of these pages have`} a title of ${outside.length === 1 ? 'its' : 'their'} own and name${outside.length === 1 ? 's' : ''} another page as the main version: if such a page should be found on its own, point its canonical tag to the page itself, and add it to your sitemap if it is not there.` : '';
  const total = Math.max(Number(p.total) || 0, urls.length);
  const shown = urls.slice(0, 5);
  const more = total - shown.length;
  const pending = Number(p.pending) || 0;
  const still = googleStillSees(p);
  return {
    title: info.taskTitle ?? info.label,
    detail: `${info.meaning} ${info.youDo}${mixed} ${total === 1 ? 'It concerns 1 page' : `It concerns ${total} pages`}${more > 0 ? `; the first ${shown.length} are below, every one is on the Indexing page` : ''}.${still ? ` ${googleStillSeesText(still)}` : ''}${pending ? ` We already saw ${pending} more fixed on your site; ${pending === 1 ? 'it waits' : 'they wait'} for Google to read ${pending === 1 ? 'it' : 'them'} again.` : ''}`,
    values: shown.map((u, i) => ({ label: `Page ${i + 1}`, value: u })),
    guide: info.guide ?? 'index-coverage',
    guideVars: { pageUrl: shown[0] ?? '', pagePath: shown[0] ? indexPath(shown[0]) : '' },
  };
}

function presentLinks(p: Record<string, unknown>): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  const pairs = linkPairsOf(p);
  const total = Math.max(Number(p.total) || 0, pairs.length);
  const more = total - pairs.length;
  return {
    title: 'Link to pages Google cannot find yet',
    detail:
      // wave 2 review W11: the engine reads the home page and the pages above these ones, not the whole website: say only what it saw
      `Google has not found ${pairs.length === 1 ? 'this page' : 'these pages'} yet, and we did not find a link to ${pairs.length === 1 ? 'it' : 'them'} on the pages of your website we read (your home page and the related pages). ` +
      `Add a link to each one from the page of yours we name next to it: ${pairs.length === 1 ? 'a page' : 'pages'} already in Google search, on the same subject. ` +
      `We open those pages and tick this step off once every link is there.${more > 0 ? ` ${more} more page${more === 1 ? '' : 's'} follow once these are done.` : ''}`,
    values: pairs.map((x) => ({ label: `On ${indexPath(x.source)}, add a link to`, value: x.target })),
    guide: 'index-add-internal-links',
    guideVars: { pageUrl: pairs[0]?.target ?? '', sourceUrl: pairs[0]?.source ?? '' },
  };
}

function presentBlInternal(p: Record<string, unknown>): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  const pairs = blInternalPairsOf(p);
  const path = blInternalPageLabel(str(p.path) || pathOfUrl(str(p.source)));
  const count = backlinkedCountText({ domains: Number(p.domains) || 0, dofollow: Number(p.dofollow) || 0 });
  return {
    title: `Add links from ${path} to the pages that sell`,
    detail:
      `${count}. A link from this page to your service pages passes some of that value on to them and helps visitors find what you sell. ` +
      `Add ${pairs.length === 1 ? 'the link below' : 'the links below'} in the text of ${path}, with the link text we suggest and a short sentence around it. A link in the menu, the header or the footer does not count. ` +
      'We open the page and tick this step off once at least one of them is there.',
    values: pairs.flatMap((x) => [
      { label: `Link "${x.anchor}" to`, value: x.target },
      { label: 'A sentence to add', value: x.sentence },
    ]),
    guide: 'index-add-internal-links',
    guideVars: { pageUrl: pairs[0]?.target ?? '', sourceUrl: str(p.source) },
  };
}

function presentIndexnow(p: Record<string, unknown>, domain: string): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  const key = str(p.key);
  const keyUrl = str(p.keyUrl);
  return {
    title: 'Add the IndexNow file to your website',
    detail: `One small text file at the root of ${domain}. Once it is there, every new or updated page is announced to Bing, Copilot and the other IndexNow search engines the same week.`,
    values: [
      { label: 'File name', value: `${key}.txt` },
      { label: 'The only line inside it', value: key },
      { label: 'Where it must answer', value: keyUrl },
    ],
    guide: 'indexnow-key-file',
    guideVars: { indexNowKey: key, indexNowFile: `${key}.txt`, indexNowUrl: keyUrl },
  };
}

function presentCrawlers(p: Record<string, unknown>, domain: string): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  const bots = (p.bots as { bot: string; owner: string; rule: string; paths: string[] }[]) ?? [];
  return {
    title: 'Let AI search crawlers read your website',
    detail: `Your robots.txt turns away ${fmtBots(bots)}. An assistant cannot name or cite a page its crawler may not read.`,
    values: [
      { label: 'The file to edit', value: `https://${domain}/robots.txt` },
      ...bots.slice(0, 4).map((b) => ({ label: `Rule that blocks ${b.bot}`, value: b.rule || 'Disallow: /' })),
    ],
    guide: 'ai-crawler-access',
    guideVars: {},
  };
}

/** review M1: the pair's redirect, after the website's own reverse redirect to remove first when there is one */
function mergeValues(pairs: { from: string; to: string; removeFirst?: string }[]): { label: string; value: string }[] {
  return pairs.flatMap((x) => [
    ...(x.removeFirst ? [{ label: `First remove the redirect from ${indexPath(x.to)} to`, value: x.removeFirst }] : []),
    { label: `Redirect ${indexPath(x.from)} to`, value: x.to },
  ]);
}

function presentMerge(p: Record<string, unknown>): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  const pairs = mergePairsOf(p);
  const one = pairs.length === 1;
  // CR23 (client report 2026-11-23): pairs that carry their kind and search say which case each is ("Four of your pages answer ...")
  const words = duplicateStepWords(pairs.map((x) => ({ ...x, why: x.why ?? ('' as SearchDuplicateKind), keyword: x.keyword ?? '' })));
  if (words)
    return {
      ...words,
      values: mergeValues(pairs),
      guide: duplicateStepGuide(pairs.map((x) => ({ why: x.why ?? 'improved_elsewhere' }))),
      guideVars: { brokenUrl: pairs[0]?.from ?? '', redirectTo: pairs[0]?.to ?? '' },
    };
  return {
    title: one ? `Redirect ${indexPath(pairs[0].from)} to its improved version` : 'Redirect your old pages to their improved versions',
    detail:
      `The improved version of ${one ? 'this page' : 'these pages'} went live at a new address, and the old address still opens the old page, so the two compete for the same search and Google may keep showing the old one. ` +
      `Redirect each old address to its improved version with a permanent (301) redirect. Or put the improved text back on the old address and remove the new one. We open ${one ? 'it' : 'them'} every day and tick this step off once ${one ? 'it is' : 'they are'} one page again.`,
    values: mergeValues(pairs),
    guide: 'index-merge-improved',
    guideVars: { brokenUrl: pairs[0]?.from ?? '', redirectTo: pairs[0]?.to ?? '' },
  };
}

function presentAiRank(p: Record<string, unknown>): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  const lever = str(p.lever);
  const url = str(p.url);
  // CR17-H (client report 2026-11-17, F1): the stored why may be the engine's scoring line ("6 cell(s), expected gain 0.0082 over (client time
  // at an hour)"): it becomes the lever's own sentence here, at render time, so the stored rows need no repair
  const why = clientText(aiRankWhyPlain(str(p.why), lever), { lever });
  const need = aiRankAddressNeed(lever);
  // RC-3: a step checked on an address says how, in the words of the field the client fills in
  const check =
    need === 'required'
      ? 'Once it is live, paste its address below and press "I\'ve done it, check now": we open the page and look for your business. The step is done when we find it'
      : need === 'optional'
        ? 'The weekly check looks for your listing. To have it checked now, paste your profile address below and press "I\'ve done it, check now"'
        : lever === 'L03'
          ? // client reports 2026-11-11: L03 is asked of Bing right away (the server's live Bing check)
            'Add your website in Bing Webmaster Tools, add our reading account as a Read only user, then press "I\'ve done it, check now": we ask Bing right away whether we can see your site'
          : str(p.check);
  return {
    title: str(p.what) || str(p.label) || aiRankLeverLabel(lever),
    detail: [why ? `${why.replace(/[.\s]+$/, '')}.` : 'A step from your AI ranking plan: it helps AI assistants find, trust and name your business.', check ? `How we check it: ${check.replace(/[.\s]+$/, '')}.` : 'The weekly AI ranking check ticks it off once it finds it done.'].join(' '),
    values: url ? [{ label: 'The page', value: url }] : [],
    guide: aiRankGuideOf(lever),
    guideVars: url ? { pageUrl: url } : {},
  };
}

/** RC-3: the address field of an AI ranking step that is checked on an address (absent for every other step) */
function addressOf(d: Draft): Pick<SiteTask, 'address'> {
  if (d.kind !== 'ai_rank') return {};
  const lever = str(d.payload.lever);
  const need = aiRankAddressNeed(lever);
  return need ? { address: { required: need === 'required', label: aiRankAddressLabel(lever), value: str(d.payload.clientUrl) } } : {};
}

function presentAiExport(p: Record<string, unknown>): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  return {
    title: 'Upload this month\'s two AI reports',
    detail:
      'Bing Webmaster Tools and Search Console each show how often AI answers use your pages, but neither offers a way for us to read it. Download the Bing AI Performance export and the Search Console report filtered to AI features, and upload both on the AI visibility page. It takes about ten minutes a month and shows what AI answers do with your pages beside our own checks.',
    values: [{ label: 'Month', value: str(p.month) }],
    guide: 'ai-report-import',
    guideVars: {},
  };
}

/** CR1201-CLAIM: the words to change on the website, and why. */
function presentAiClaim(key: string, p: Record<string, unknown>): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  const c = aiClaimOfPayload(key, p);
  const words = c.markers.map((m) => m.text);
  const who = c.engines.length ? c.engines.join(', ') : 'An AI assistant';
  return {
    title: `Check your website for what AI repeats: ${words.map((w) => `"${w}"`).join(', ')}`,
    detail: `${who} told buyers "${c.claim}". Your facts say "${c.correct}". AI assistants read your own pages first, so if one of them still says it, change it there. We read your home page, your about page and the pages the AI cited, and tick this step off when none of them says it.`,
    values: [...words.map((w) => ({ label: 'Text to look for', value: w })), { label: 'The fact on file', value: c.correct }],
    guide: 'ai-wrong-claim',
    guideVars: {},
  };
}

function presentRedirect(p: Record<string, unknown>): Pick<SiteTask, 'title' | 'detail' | 'values' | 'guide' | 'guideVars'> {
  const broken = str(p.brokenUrl);
  const to = str(p.redirectTo);
  const links = Number(p.links) || 0;
  return {
    title: `Redirect ${pathOfUrl(broken)}`,
    detail: to
      ? `${links} link${links === 1 ? '' : 's'} from other websites point to this address, and it no longer opens. A permanent (301) redirect to ${pathOfUrl(to)} keeps what those links are worth.`
      : `${links} link${links === 1 ? '' : 's'} from other websites point to this address, and it no longer opens. Redirect it permanently to the page that replaced it, one step, never to a page that redirects back here.`,
    values: [
      { label: 'Old address', value: broken },
      ...(to ? [{ label: 'Redirect it to', value: to }] : []),
    ],
    guide: 'redirect-broken-page',
    guideVars: { brokenUrl: broken, redirectTo: to },
  };
}

/**
 * Every site task of one website with its state: the engine's readings, the stored rows (the app's own checks, a skip) and the newest
 * reading decides. A task nobody needs any more and nobody stored is not listed; a stored one stays, so a done step stays visibly done.
 */
export function deriveSiteTasks(inputs: SiteTaskInputs, stored: StoredSiteTask[]): SiteTask[] {
  const byKey = new Map(stored.map((s) => [s.key, s]));
  const plan = siteRedirectPlan(inputs, stored);
  const redirects = redirectDrafts(inputs.reclaim, stored, plan);
  const drafts = [
    indexnowDraft(inputs.indexnow, byKey.get('indexnow')),
    crawlerDraft(inputs.access, byKey.get('ai_crawlers')),
    ...redirects,
    ...indexingDrafts(inputs.indexing, stored, new Set(redirects.map((r) => r.key))),
    linksDraft(inputs.indexing?.links, byKey.get(INDEXING_LINKS_KEY)),
    mergeDraft(inputs.merges, byKey.get(INDEXING_MERGE_KEY), plan),
    ...aiRankDrafts(inputs.aiRank, stored),
    aiExportDraft(inputs.aiExport, stored),
    ...aiClaimDrafts(inputs.aiClaims, stored),
    ...blInternalDrafts(inputs.blInternal, stored),
  ].filter(
    (d): d is Draft => !!d,
  );
  const out: SiteTask[] = drafts.map((d) => {
    const s = byKey.get(d.key);
    // a redirect's engine reading comes from a backlink index that lags by weeks; our own fetch of the address is the truth, so an index
    // "still broken" only wins over a reading of ours that is more than a week older than it
    const own = s?.lastCheck && !engineBy(s.lastCheck.by) ? s.lastCheck : null;
    const indexStale = d.kind === 'redirect' && !!own && !!d.engine && !d.engine.ok && Date.parse(d.engine.at) - Date.parse(own.at) < 7 * 864e5;
    // R1: Google still sees the problem after a fix we saw (the engine's `fix_failed_at`): a reading that calls the step done (ours,
    // or an older reading of the engine kept on the row) cannot decide it while that holds; only Google's next reading can
    const googleSees = googleStillSees(d.payload) > 0 && !!d.engine && !d.engine.ok;
    // CR1201-CLAIM: a claim that ended for a reason on record is done, whatever our check of the pages found
    const claimGone = d.kind === 'ai_claim' && !!str(d.payload.gone);
    const decided = claimGone ? d.engine : indexStale ? own : googleSees ? newest([d.engine, s?.lastCheck?.ok ? null : s?.lastCheck]) : newest([d.engine, s?.lastCheck]);
    const lastDone = [s?.doneAt ?? null, d.engine?.ok ? d.engine.at : null, s?.lastCheck?.ok ? s.lastCheck.at : null].filter((x): x is string => !!x).sort().pop() ?? null;
    const done = !!decided?.ok;
    // wave 2: new pages joining the links step are the next pages to link, not a link that went missing
    const reopened = !done && !!lastDone && !!decided && lastDone < decided.at && !(d.kind === 'index_links' && decided.by === 'index');
    const state: SiteTaskState = s?.skippedAt ? 'skipped' : done ? 'done' : 'todo';
    const shown = present(d, inputs.domain);
    const claim = d.kind === 'ai_claim' ? aiClaimStatus(aiClaimOfPayload(d.key, d.payload), { state, lastCheck: decided, cleanSince: str(d.payload.cleanSince), gone: claimGone ? (str(d.payload.gone) as AiClaimEnd) : '' }) : null;
    const searchBlocked =
      (d.kind === 'ai_crawlers' && ((d.payload.bots as { bot: string }[]) ?? []).some((b) => /^(googlebot|bingbot)$/i.test(b.bot))) ||
      // Index coverage: a step that keeps Google out of pages altogether (noindex, robots.txt, errors, a login) is important
      (d.kind === 'indexing' && !isSitemapStep(d.payload) && !isSitemapDatesStep(d.payload) && INDEX_BLOCKING_CAUSES.has(indexingCauseOf(d.payload)));
    return {
      key: d.key,
      kind: d.kind,
      state,
      reopened: state === 'todo' && reopened,
      doneAt: lastDone,
      lastCheck: decided,
      severity: state === 'todo' && (reopened || searchBlocked || googleSees) ? 'warning' : 'info',
      ...shown,
      // CR17-C (F3): a step closed as not needed says why (the address now redirects), never "your sitemap lists these pages"
      detail: state === 'done' ? (decided?.notNeeded && decided.message ? decided.message : claim ? claim.text : doneDetail(d, inputs.domain)) : shown.detail,
      ...(state === 'done' && decided?.notNeeded ? { notNeeded: true } : {}),
      guideVars: { domain: inputs.domain, ...shown.guideVars },
      skipped: s?.skippedAt ? { at: s.skippedAt, who: s.skippedBy ?? '' } : null,
      ...addressOf(d),
      ...(state === 'done' && d.pendingGoogle ? { waitingForGoogle: true } : {}),
      ...(d.kind === 'index_merge' ? { pairs: openMergePairs(d.payload, decided) } : {}),
      ...(claim ? { aiClaim: claim, ...(state === 'done' && claim.phase === 'waiting' ? { waitingForAi: true } : {}), ...(state === 'done' && claim.phase === 'elsewhere' ? { aiStillSays: true } : {}) } : {}),
    };
  });
  const rank = (t: SiteTask) => (t.state === 'todo' ? (t.severity === 'warning' ? 0 : 1) : t.state === 'done' ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b));
}

/** The payload a stored row keeps for one task (what its check needs), from the derived task. */
export function siteTaskPayload(inputs: SiteTaskInputs, stored: StoredSiteTask[], key: string): { kind: SiteTaskKind; payload: Record<string, unknown> } | null {
  const byKey = new Map(stored.map((s) => [s.key, s]));
  const kind = siteTaskKindOfKey(key);
  if (!kind) return null;
  let d: Draft | null;
  switch (kind) {
    case 'indexnow':
      d = indexnowDraft(inputs.indexnow, byKey.get(key));
      break;
    case 'ai_crawlers':
      d = crawlerDraft(inputs.access, byKey.get(key));
      break;
    case 'redirect':
      d = redirectDrafts(inputs.reclaim, stored, siteRedirectPlan(inputs, stored)).find((x) => x.key === key) ?? null;
      break;
    case 'indexing': {
      const skip = new Set(redirectDrafts(inputs.reclaim, stored).map((r) => r.key));
      d = indexingDrafts(inputs.indexing, stored, skip).find((x) => x.key === key) ?? null;
      break;
    }
    case 'index_links':
      d = linksDraft(inputs.indexing?.links, byKey.get(key));
      break;
    case 'index_merge':
      d = mergeDraft(inputs.merges, byKey.get(key), siteRedirectPlan(inputs, stored));
      break;
    case 'ai_rank':
      d = aiRankDrafts(inputs.aiRank, stored).find((x) => x.key === key) ?? null;
      break;
    case 'ai_export':
      d = aiExportDraft(inputs.aiExport, stored);
      if (d && d.key !== key) d = null;
      break;
    case 'ai_claim':
      d = aiClaimDrafts(inputs.aiClaims, stored).find((x) => x.key === key) ?? null;
      break;
    case 'bl_internal':
      d = blInternalDrafts(inputs.blInternal, stored).find((x) => x.key === key) ?? null;
      break;
    default: {
      const never: never = kind;
      return never;
    }
  }
  return d ? { kind: d.kind, payload: d.payload } : null;
}

/** The kind a task key names (null: a key no kind makes, which is never treated as some other kind's step). */
export function siteTaskKindOfKey(key: string): SiteTaskKind | null {
  if (key === 'indexnow') return 'indexnow';
  if (key === 'ai_crawlers') return 'ai_crawlers';
  if (key.startsWith('redirect:')) return 'redirect';
  if (key === INDEXING_LINKS_KEY) return 'index_links';
  if (key === INDEXING_MERGE_KEY) return 'index_merge';
  if (/^ai_rank:L\d{2}:/.test(key)) return 'ai_rank';
  if (/^ai_export:\d{4}-\d{2}$/.test(key)) return 'ai_export';
  if (/^ai_claim:[a-z0-9-]+$/.test(key)) return 'ai_claim';
  if (/^bl_internal:\//.test(key)) return 'bl_internal';
  if (indexingCauseOfKey(key) || key === INDEXING_SITEMAP_KEY || key === INDEXING_SITEMAP_DATES_KEY) return 'indexing';
  return null;
}

/** "Checked 28 Oct by you", "Confirmed by the weekly AI growth run on 25 Oct": who read it and when, in words. */
export function siteTaskCheckLine(c: SiteTaskCheck, fmtDate: (iso: string) => string): string {
  const when = fmtDate(c.at);
  if (c.by === 'you') return `Checked on ${when}${c.who ? ` by ${c.who}` : ''}`;
  if (c.by === 'daily') return `Checked automatically on ${when}`;
  if (c.by === 'index') return `Daily index check on ${when}`;
  return `${c.by === 'weekly' ? 'Weekly' : 'Monthly'} check on ${when}`;
}
