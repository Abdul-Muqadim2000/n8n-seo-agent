import { linkSummary } from './linkBuilder';
import {
  formatPercent,
  freshExportText,
  staleImports,
  wilsonRange,
  AI_MIN_RATE_SAMPLES,
  DRAFT_BY_HAND,
  NO_RERUN_NEEDED,
  MODE_IDS,
  PAGE_TYPE_VALUES,
  type AiData,
  type AlertsData,
  type BacklinksData,
  type ContentData,
  type ContentItem,
  type EngineAction,
  type Ladder,
  type LadderPageState,
  type ModeId,
  type OverviewData,
  type Priority,
  type RankingsData,
  type Recommendation,
  type RecommendationAction,
  type RecommendationCategory,
  type SearchData,
  type SiteSettingsData,
  type TechnicalData,
  urlOnHost,
  RECOMMENDATIONS_MAX_AGE_DAYS,
  fitTopic,
  normKeyword,
  impactFromAuditWeight,
  impactFromClicks,
  impactFromPoints,
  queueOrder,
  ruleScoreFor,
  scoreOf,
  type ScoreInput,
  autopilotRuns,
  redirectTaskKey,
  BL_INTERNAL_PAGES_MAX,
  backlinkedCountText,
  blInternalPageLabel,
  blInternalPath,
  blInternalRecId,
  blInternalTaskKey,
  type SiteTask,
  findingAsksSameFix,
  INDEX_CAUSE_INFO,
  INDEXING_SITEMAP_KEY,
  INDEXING_SITEMAP_DATES_KEY,
  indexingCauseOfKey,
  indexPath,
  improveKeywordOf,
  type IndexingForRecs,
  searchAdviceGate,
  LRU,
  ladderStepName,
  ladderLeft,
  SP,
  type Settle,
  aiFormPageType,
  aiQuestionAction,
  aiTargetInput,
  type AiQuestionInputs,
  clientText,
  foldByIssue,
  isIndexFinding,
  pageKey,
  recSourceOf,
  splitTitle,
  withRule,
  openAlertCount,
  indexingSupersedesAudit,
  healthLabelFor,
  aiQuestionInputsOf,
  AI_PLACE_TYPES,
  aiSourceItemGate,
  type AiSourceGateContext,
  junkLinkSite,
  type LinkStatusCounts,
  type LadderSettingsRow,
  daysAgo,
  plural,
  rankBoardOf,
  confirmedDropOf,
  dropBaselineWords,
  googleFigureOf,
  rankSourcesOf,
  closeToPageOne,
  aiAccuracyCard,
  aiClaimSheetOf,
  closeToPageOneCount,
} from '@seo/shared';
import type { OrgRow, SiteRow } from '../db/schema';
import { aiData, alertsData, backlinksData, contentData, ga4Now, gscNow, previousOfType, rankingsData, searchData, settingsData, technicalData } from './data';
import { latestRankReports, latestReport, reportsList } from './runs';
import { indexingForRecs } from './indexing';
// CR1201-IX: the one page rule of the "not in Google yet" card (its own import line, so the shared list above stays as it is)
import { indexPageVerdicts, indexPagesLink, indexStillOut, type IndexPageRow } from '@seo/shared';
import { settleConsolidation, settleInputsFor, settlePages } from './settleInputs';
import { siteRows } from '../n8n/client';
import { kiForRecs, kiRecommendations, type KiForRecs } from './kiData';
import { rankHeldFor } from './rankProtect';
import { clickRateModeOf, clickWork, type ClickWork } from './clickRate';
import { clickRecommendations } from './clickCards';
import { rankSuppressed, type RankHeldKeys } from '@seo/shared';

// Next steps for a website, from everything stored about it: setup gaps, Search Console opportunities, open audit issues, AI
// answers lost to competitors, links to reclaim, pages to publish, ladder rungs to write, plus the actions the SEO engine itself
// recommended in its latest weekly reports. Every item says why (evidence) and carries the one action that does it.

export interface SiteBundle {
  search: SearchData;
  rankings: RankingsData;
  content: ContentData;
  technical: TechnicalData;
  ai: AiData;
  backlinks: BacklinksData;
  alerts: AlertsData;
  settings: SiteSettingsData;
  rankNext: EngineAction | null;
  /** CR26 (INV_A A1): the newest rank report's next step of EVERY ladder (one card per ladder); absent: only `rankNext` */
  rankNexts?: EngineAction[];
  /** the engine tracks the site but its weekly reports go to another address (an older setup): they never reach this app */
  reportsElsewhere: boolean;
  /** v4.13 Link Builder: pitches waiting, a mailbox, replies waiting, listings competitors have */
  links?: { drafted: number; mailbox: boolean; repliesWaiting: number; listingsMissing: { name: string; competitors: string[] }[]; counts: LinkStatusCounts | null; todo?: number;
    /** CR26-R: the Link Builder's verdicts (site -> reason code of its not_fit rows) and the sites it wrote a pitch for */
    refused?: Record<string, string>; pitched?: string[] };
  /** keyword-first: when the website's latest keyword research arrived (null: none yet) */
  researchAt?: string | null;
  /** Index coverage (2026-10-29): the daily index check's newest counts (null: not run yet, or it could not be read) */
  indexing?: IndexingForRecs | null;
  /** KI (2026-11-08, A1): keyword intelligence's asks; null unless the website is On (Trial and Off add nothing) */
  ki?: KiForRecs | null;
  /** CR26 fix round (REVIEW_APP L3): every content-log row and ladder row of the website, the settle rule's own inputs (as the engine reads
   *  them); absent or `logs` null (not read in time): the content items stand in for the log */
  settleSrc?: { logs: readonly object[] | null; ladders: readonly object[]; indexRows?: readonly object[] | null } | null;
  /** CR26 final round (REVIEW_VERIFY N6): SP.consolidation of the website's pages (where a merged or copied address ends up), passed to every
   *  settle reading as the engine's paths do; absent / null = each address as itself */
  settleCons?: ReturnType<typeof SP.consolidation> | null;
  /** RANK PROTECTION A2 (C9.5): the searches, pages and ladders whose parallel advice is held (a decision card speaks for them); null unless
   *  the website is on, so off and shadow recommend exactly as before */
  rankHeld?: RankHeldKeys | null;
  /** CLICKS TO WIN (S9): the pages of the "Clicks to win" tab and what they ask for; null unless the website is on, or when it could not be read */
  clicks?: ClickWork | null;
}

export async function loadBundle(org: OrgRow, site: SiteRow): Promise<SiteBundle> {
  // CR26 fix round (REVIEW_APP H1 / M5 / L3): the settle rule's inputs, read once (bounded, never throws) and shared by the index read below,
  // the recommendations and the Pipeline that loads this bundle
  const settleP = settleInputsFor(site.domain);
  const [search, rankings, content, technical, ai, backlinks, alerts, settings, rank, links, research, indexing, ki, settleIn, ladderSettings, sitePages] = await Promise.all([
    searchData(org, site),
    rankingsData(site, org),
    contentData(org, site),
    technicalData(org, site),
    aiData(org, site, { answers: false }),   // A11 (2026-10-23): the answers are the AI page's alone
    backlinksData(org, site),
    alertsData(site),
    settingsData(org, site),
    latestRankReports(org.id, site.id),
    linkSummary(org, site),
    latestReport(org.id, site.id, ['keyword_strategy']).catch(() => null),
    // Index coverage: its own reads, and a failure is "no index items", never a broken Recommendations or Overview page
    site.verifiedAt ? indexingForRecs(site, settleP).catch(() => null) : Promise.resolve(null),
    // KI: its own reads, null unless the website is On; a failure is "no KI items", never a broken page
    site.verifiedAt ? kiForRecs(site).catch(() => null) : Promise.resolve(null),
    settleP,
    // CR26 final round (REVIEW_VERIFY N9): which ladders are paused, archived or deleted (their rank cards are not shown); unreadable = none
    siteRows<LadderSettingsRow>('ladderSettings', site.domain, { max: 500 }).catch(() => [] as LadderSettingsRow[]),
    // CR26 final round (N6): the page inventory (the rankings' own read, shared in flight), for the one consolidation the settle rule reads
    settlePages(site.domain),
  ]);
  // RANK PROTECTION A2: its own reads; null unless on, and a failure is "nothing held", never a broken page
  const rankHeld = site.verifiedAt ? await rankHeldFor(site).catch(() => null) : null;
  const clicks = await clickWork(site).catch(() => null);
  const reportsElsewhere = settings.tracking.tracked && settings.tracking.status === 'active' && !settings.tracking.reportsToThisApp;
  const rankNexts = rankNextsOf(rank, stoppedLaddersOf(ladderSettings, rankings.ladders.map((l) => l.ladderId)));
  // CR26 final round (REVIEW_VERIFY N6): the consolidation the engine's paths pass to SP.settle (Rank Tracker, Site Tracker, Content Cadence)
  const settleCons = settleConsolidation({ domain: site.domain, market: String(site.country ?? ''), pages: sitePages, logs: settleIn.logs, ladders: settleIn.ladders, settings: ladderSettings, indexRows: settleIn.indexRows ?? indexing?.settle ?? [] });
  return { search, rankings, content, technical, ai, backlinks, alerts, settings, rankNext: rankNexts[0] ?? null, rankNexts, reportsElsewhere, links, researchAt: research?.report.receivedAt ?? null, indexing, ki, settleSrc: settleIn, settleCons, rankHeld, clicks };
}

/**
 * CR26 final round (REVIEW_VERIFY N9): the ladders whose rank cards are not shown: paused, archived or deleted in the ladder settings, and a
 * ladder with no rows left (deleted). A report keeps a ladder's newest card for 15 days, so without this a stopped ladder's "write the next
 * rung" stayed up to two weeks. `known`: the ladder ids that still have rows (null = not known, nothing is dropped for that reason). Pure.
 */
export function stoppedLaddersOf(settings: readonly { ladder_id?: unknown; status?: unknown }[], known: readonly string[] | null): (ladderId: string) => boolean {
  const stopped = new Set(settings.filter((r) => ['paused', 'archived', 'deleted'].includes(String(r.status ?? '').trim().toLowerCase())).map((r) => String(r.ladder_id ?? '').trim()));
  const have = known ? new Set(known.map((k) => String(k).trim())) : null;
  return (id: string) => !!id && (stopped.has(id) || (!!have && !have.has(id)));
}

/**
 * CR26 (INV_A A1): one engine action per ladder from the newest rank reports (latestRankReports). A step that names no page to run (wait_rung,
 * wait_top, refill) carries the page it is about, so two ladders' steps never share a card id. `stopped` (N9): a paused / archived / deleted
 * ladder gives no card.
 */
export function rankNextsOf(reports: readonly { report: { receivedAt: string }; payload: Record<string, unknown> }[], stopped?: (ladderId: string) => boolean): EngineAction[] {
  const out: EngineAction[] = [];
  for (const rank of reports) {
    if (stopped?.(String(rank.payload.ladder_id ?? '').trim())) continue;
    const ns = rank.payload.next_step as Record<string, unknown> | undefined;
    if (!ns || !(ns.text || ns.action)) continue;
    const body = (rank.payload.api_body as Record<string, unknown> | undefined) ?? null;
    const waiting = Array.isArray(ns.waiting) ? (ns.waiting as Record<string, unknown>[]) : [];
    const fixes = Array.isArray(ns.fix) ? (ns.fix as Record<string, unknown>[]) : [];   // CR26 final round (N4): a fix_rung / fix_top_page step names its page
    out.push({
      source: 'rank_tracker',
      priority: 1,
      type: String(ns.action ?? 'next_rung'),
      action: String(ns.text ?? ns.action),
      why: `Ladder "${String(rank.payload.head_keyword ?? '')}": the tracker's recommended next step.`,
      keyword: body?.keyword ? String(body.keyword) : null,
      url: !body?.keyword && (waiting[0]?.url || fixes[0]?.url) ? String(waiting[0]?.url || fixes[0]?.url) : null,
      receivedAt: rank.report.receivedAt,
      apiBody: body,
      ladderId: String(rank.payload.ladder_id ?? '').trim(),
    });
  }
  return out;
}

/**
 * TR28-B (tester report 2026-11-28, M12): does the ladder have a page to write or one on its way NOW (the Pipeline's own rule, ladderLeft over
 * the pages as Rankings reads them)? techand.ai: the Monday rank report said "Nothing is left to write in this ladder" at 01:13; the client
 * added a page that afternoon (written, waiting for edits) and the card stayed up beside the ladder showing that page. Unknown ladder: false.
 */
export function ladderNowOpen(ladders: readonly Pick<Ladder, 'ladderId' | 'rungs'>[], ladderId: string | undefined): boolean {
  const l = ladders.find((x) => x.ladderId === ladderId);
  if (!l) return false;
  const asState = (st: string): LadderPageState =>
    st === 'published' || /^live\b/.test(st) ? 'published' : st === 'merged' ? 'merged' : st === 'writing' || st === 'started' ? 'writing' : st === 'written' || st === 'not_ready' ? 'waiting' : st === 'stopped' || st === 'set_aside' || st === 'failed' ? st : 'planned';
  const left = ladderLeft(l.rungs.map((r) => ({ state: r.state ?? asState(String(r.status ?? '').toLowerCase()), keyword: r.keyword, rung: r.rung })));
  return !left.exhausted && (left.open.length > 0 || left.waiting.length > 0);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'YYYY-MM-DD' -> '3 Dec 2026' (client text) */
const dayText = (d: string) => {
  const m = String(d ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : String(d ?? '');
};
/** CR26: the facts behind a settle state, as one short evidence line */
export function settleEvidence(st: Settle): string {
  const f = st.facts;
  return [
    st.since ? `${st.changed_by === 'publish' ? 'published' : 'improved'} ${dayText(st.since)}` : '',
    f.indexed === true ? 'in Google' : f.indexed === false ? 'not in Google yet' : '',
    f.last_crawl ? `Google last read it ${dayText(f.last_crawl)}` : '',
    f.impressions != null ? `${f.impressions} impressions in 28 days` : '',
    f.position === 0 ? 'not in the top 50 yet' : f.position != null && f.position > 0 ? `position ${f.position}` : '',
    f.links_in === 0 ? 'not linked from the pages we read yet' : f.links_in != null ? `linked from ${f.links_in} of the pages we read` : '',   // CR26 integration: the index check reads the home page and the parent page, not every page (engine fix round L1)
  ].filter(Boolean).join(' · ');
}

const PAGE_TYPES = new Set<string>(PAGE_TYPE_VALUES);

/** An n8n API body (snake_case) -> the app's tool link (mode + camelCase prefill). */
export function actionFromApiBody(body: Record<string, unknown> | null, label: string): RecommendationAction | undefined {
  if (!body) return undefined;
  let mode = String(body.mode ?? 'keyword') as ModeId;
  if (mode === ('check' as ModeId)) mode = 'verdict';
  if (!MODE_IDS.includes(mode)) return undefined;
  const prefill: Record<string, unknown> = {};
  if (body.keyword) prefill.keyword = String(body.keyword);
  if (body.country) prefill.country = String(body.country);
  // client report 2026-11-16 (issue 1, F1 / F13): the AI target travels with the run (it was dropped, so "Write the answer page" started a plain
  // page), and an AI page's type is one the form accepts ("Comparison Page" was silently replaced by "Service Page")
  const aiTarget = mode === 'keyword' ? aiTargetInput(body.ai_target ?? body.aiTarget) : null;
  if (body.page_type || aiTarget) {
    const pt = String(body.page_type ?? '');
    prefill.pageType = aiTarget
      ? aiFormPageType(pt, { kind: body.existing_page_url ? 'refresh' : aiTarget.kind, pageUrl: String(body.existing_page_url ?? '') })
      : PAGE_TYPES.has(pt) ? pt : /pillar|hub/i.test(pt) ? 'Pillar Page' : /local/i.test(pt) ? 'Local Page' : /blog/i.test(pt) ? 'Blog Post' : /guide|compar/i.test(pt) ? 'Guide' : 'Service Page';
  }
  if (aiTarget) prefill.aiTarget = body.existing_page_url ? { ...aiTarget, kind: 'refresh' } : aiTarget;
  if (body.existing_page_url) prefill.existingPageUrl = String(body.existing_page_url);
  // a ladder page keeps its ladder (links to the top page and a sibling; the ladder marks it written)
  if (body.ladder_id && body.ladder_rung != null) prefill.ladder = { id: String(body.ladder_id), rung: Number(body.ladder_rung) || 0, head: String(body.ladder_head ?? ''), pageNo: Number(body.ladder_page_no) || 0 };
  if (body.published_url) prefill.publishedUrl = String(body.published_url);
  if (Array.isArray(body.receive)) {
    prefill.receiveReport = body.receive.some((r) => /report/i.test(String(r)));
    prefill.receiveContent = body.receive.some((r) => /content/i.test(String(r)));
  }
  return { label, mode, prefill };
}

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const CAT_RANK: Record<RecommendationCategory, number> = { setup: 0, technical: 1, search: 2, content: 3, rankings: 4, ai: 5, backlinks: 6 };
const fmtPos = (p: number) => (Number.isInteger(p) ? String(p) : p.toFixed(1));

/** REP 3.3 (benchmark pass 2026-10-14): what the Search Console CTR benchmarks say a query could earn at a better position.
 * These are the public click-through benchmarks, not this site's own numbers, so everything derived from them is `modelled`. */
const CTR_AT = { top3: 0.27, page1: 0.1, healthy: 0.05 };
/** 28 Search Console days scaled to a month, so every impact in the queue is "clicks a month". */
const TO_MONTH = 30 / 28;

/**
 * `tasks`: the website's steps on its own site (services/siteTasks.ts). Given, a step that is done or skipped is not recommended again,
 * the open ones carry their key (the "I've done it, check now" button) and a blocked AI search crawler is recommended too.
 */
export function recommend(site: SiteRow, x: SiteBundle, tasks?: readonly SiteTask[]): Recommendation[] {
  return foldByIssue(recommendQueue(site, x, tasks)).slice(0, 60);
}

/**
 * FX-SERVER (review R3 L2): the queue BEFORE one card per issue: every item in queue order with its rule and issue. The states are decided
 * per item on this list (recommendationStates.ts), and only then are the items still to do folded into one card per issue: a member folded
 * under another card is never "gone from its source", and a resolved or dismissed card never hides an open sibling nothing checked.
 */
export function recommendQueue(site: SiteRow, x: SiteBundle, tasks?: readonly SiteTask[]): Recommendation[] {
  const taskOpen = (key: string) => !tasks || tasks.some((t) => t.key === key && t.state === 'todo');
  const out: Recommendation[] = [];
  // REP 3.3: every item carries what it is worth. Where the caller measured a quantity it passes one; where it did not, the visible
  // rule table in `queue.ts` answers for the whole family; where neither can, the item says "not ranked" with the reason and drops
  // to the bottom band instead of being given a number nobody can defend.
  const add = (r: Recommendation, score?: ScoreInput) => {
    if (out.some((o) => o.id === r.id)) return;
    const input = score ?? ruleScoreFor(r.id) ?? { impact: null, confidence: 'rule' as const, effort: 'session' as const, basis: '', reason: 'nothing measured for it yet' };
    out.push({ ...r, score: scoreOf(input) });
  };
  const tracked = site.trackingStatus === 'active' || x.settings.tracking.tracked;
  // keyword-first (§5.3): a search on the topic of one of the website's ladders can join that ladder ("Add to my ladder") instead of
  // being a page of its own: the ladder whose head and pages carry at least half of the keyword's own words, and none of its pages already is it
  const ladderFor = (kw: string): RecommendationAction | undefined => {
    let best: { l: (typeof x.rankings.ladders)[number]; share: number } | null = null;
    for (const l of x.rankings.ladders) {
      if (l.rungs.some((r) => normKeyword(r.keyword) === normKeyword(kw)) || normKeyword(l.headKeyword) === normKeyword(kw)) return undefined;
      const t = fitTopic(kw, [l.headKeyword, ...l.rungs.map((r) => r.keyword)], { topic_min_words: 1 });
      if (t.ok && t.share != null && t.share >= 0.5 && (!best || t.share > best.share)) best = { l, share: t.share };
    }
    return best ? { label: 'Add to my ladder', addToLadder: { ladderId: best.l.ladderId, head: best.l.headKeyword, keyword: kw } } : undefined;
  };
  // F-06 (prod review 2026-11-12): a page the website already has for a search (one search one page: the ladder rule LRU.sameSearch, so
  // "erp software uae" and "erp softwares uae" are one search). Live first, then a draft to finish, then a written page to publish, then
  // one being written right now (started in the last day). Recommendations never offer a second, paid page for that search.
  const ownPageFor = (kw: string | null | undefined): ContentItem | undefined => {
    const k = String(kw ?? '').trim();
    if (!k) return undefined;
    const same = x.content.items.filter((c) => c.keyword && LRU.sameSearch(c.keyword, k, site.country ?? ''));   // CR23 fix round (R3): in the website's market
    const writingNow = (c: ContentItem) => c.status === 'started' && !!c.startedAt && Date.now() - Date.parse(c.startedAt) < 864e5;
    return same.find((c) => c.status === 'published' || !!c.publishedUrl) ?? same.find((c) => c.status === 'not_ready') ?? same.find((c) => c.status === 'written') ?? same.find(writingNow);
  };
  const isLive = (c: ContentItem) => c.status === 'published' || !!c.publishedUrl;
  /** "Improve the existing page" for a search whose page is live (the Write-a-page form with that page's address) */
  const improveOwn = (c: ContentItem, kw: string): RecommendationAction => ({
    label: 'Improve the existing page',
    mode: 'keyword',
    prefill: { keyword: kw, ...(c.publishedUrl && urlOnHost(c.publishedUrl, site.domain) ? { existingPageUrl: c.publishedUrl } : {}), receiveReport: true, receiveContent: true },
  });
  const OWN_PAGE_NOTE = 'You already have a page for this search, so we improve it instead of writing a second one that would compete with it.';
  // ---------- CR26 (client report 2026-11-26 I2, build section 207, contract C1): ONE settle rule ----------
  // devaicon.com was told "Improve your page for "ai development companies"" (a paid re-write) 13 days after we published it with grade 100.
  // Every card that would improve, rewrite or refresh a page asks SP.settle (the engine's rule, by address, any keyword: 28 days and Google's
  // crawl after the change, at most 56). A settling page gets ONE card per page that says why (the facts) and until when, never a paid run;
  // a page whose new version is already written waits for it (the Content items ask to publish or finish it), so it gets no card at all.
  // The O1 exceptions never ask this rule: a draft to fix, a page to publish, index fixes, a redirect, anything the client must fix.
  // REVIEW_APP L3: every content-log row of the page (not only the newest per keyword) and the ladder rows, as the engine reads them
  const settleLogs = x.settleSrc?.logs ?? x.content.items.map((c) => ({ keyword: c.keyword, source: c.source, status: c.status, published_url: c.publishedUrl, published_at: c.publishedAt, existing_page_url: c.existingPageUrl, started_at: c.startedAt }));
  const settleLadders = x.settleSrc?.ladders ?? [];
  const settleOf = (url: string, position?: number | null): Settle => SP.settle(url, { logs: settleLogs, ladders: settleLadders, index_rows: x.indexing?.settle ?? x.settleSrc?.indexRows ?? [], now: Date.now(), position: position ?? null, consolidation: x.settleCons ?? null });
  /** -> 'go' (advice as before), 'skip' (a new version is written and waits), or the wait card added (the advice it replaces in `was`).
   *  CR26 final round (REVIEW_VERIFY N4, O1 exception): a page Google cannot use as it is (SP.settle needs_fix: it answered 4xx / 5xx, says noindex
   *  or robots.txt blocks it, as our read after the last change saw) gets ONE fix card instead, never an improve card or a paid run of it */
  const settleGate = (url: string | null | undefined, was: string, position?: number | null): 'go' | 'skip' | 'held' => {
    const u = String(url ?? '').trim();
    if (!u || !urlOnHost(u, site.domain)) return 'go';
    const st = settleOf(u, position);
    if (st.needs_fix) {
      add({
        id: `pagefix:${pageKey(u)}`,
        category: 'technical',
        priority: 'high',
        title: `Fix ${indexPath(u)} before changing its text`,
        detail: `${st.why} Until it is fixed this is on hold: ${was.replace(/[.\s]+$/, '')}.`,
        evidence: settleEvidence(st) || undefined,
        action: { label: 'See the pages', page: 'indexing' },
      }, { impact: null, confidence: 'rule', effort: 'hour', basis: '', reason: 'Google cannot use the page as it is, so a new text would not help yet' });
      return 'held';
    }
    if (!st.settling) return 'go';
    if (st.changed_by === 'refresh_written') return 'skip';
    add({
      id: `settle:${pageKey(u)}`,
      category: 'rankings',
      priority: 'low',
      title: `Give Google time with ${indexPath(u)}${st.until ? ` until ${dayText(st.until)}` : ''}`,
      detail: `${st.why} Until then this is on hold: ${was.replace(/[.\s]+$/, '')}.`,
      evidence: settleEvidence(st),
      action: { label: 'Open rankings', page: 'rankings' },
    }, { impact: null, confidence: 'rule', effort: 'hour', basis: '', reason: `nothing to change before ${st.until ? dayText(st.until) : 'its new version is live'}: Google is reading the last change` });
    return 'held';
  };

  // ---------- setup ----------
  if (!tracked)
    add({ id: 'setup:tracking', category: 'setup', priority: 'high', title: 'Start weekly tracking', detail: 'Weekly Search Console, GA4, Google Trends and live rank checks with actions, plus AI-visibility and backlink monitors. Everything on this dashboard fills from it.', action: { label: 'Set up tracking', page: 'settings/tracking' } });
  if (x.reportsElsewhere)
    add({ id: 'setup:delivery', category: 'setup', priority: 'high', title: 'Send the weekly reports to this dashboard', detail: 'The SEO engine already tracks this site, but its weekly reports still go to an address set up before this app. Save the tracking settings once and every weekly report, alert and page lands here.', action: { label: 'Open tracking settings', page: 'settings/tracking' } });
  const snap = x.search.snapshot;
  // the newer of the latest weekly report and the live check on Verification & Google: a site connected after its first report is not asked again
  if (tracked && !gscNow(snap, x.settings.tracking).connected)
    add({ id: 'setup:gsc', category: 'setup', priority: 'high', title: 'Connect Google Search Console', detail: 'Without Search Console the tracker cannot see clicks, impressions, queries or index status. Add the service account as a user of your property.', evidence: snap?.gsc.error ?? undefined, action: { label: 'Connect', page: 'settings/verification' } });
  // 2026-10-28: the newer of the weekly report and the app's own check (shared ga4ConnectionState), as Search Console above: a property chosen
  // on Verification & Google is connected before the next report reads it (devaicon.com was told to connect GA4 it had connected)
  if (tracked && (snap || x.settings.tracking.ga4LiveCheck) && !ga4Now(snap, x.settings.tracking).connected)
    add({ id: 'setup:ga4', category: 'setup', priority: 'medium', title: 'Connect Google Analytics 4', detail: 'GA4 adds organic sessions, engagement and key events (leads, sales) to the weekly report.', action: { label: 'Connect GA4', page: 'settings/verification' } });
  if (x.settings.readiness.score < 70)
    add({ id: 'setup:profile', category: 'setup', priority: x.settings.readiness.score < 40 ? 'high' : 'medium', title: 'Complete the E-E-A-T profile', detail: `Every page gets a byline, an author box, Person / LocalBusiness schema and an expert reviewer from it. These are strong trust signals for Google and AI answers.${x.ai.growth ? ' The AI outreach drafts and AI answer pages use it too: until it is complete they carry [brackets] for you to fill in.' : ''}`, evidence: `${x.settings.readiness.score}% complete · missing: ${x.settings.readiness.missing.slice(0, 4).join(', ')}`, action: { label: 'Complete the profile', page: 'settings/profile' } });
  // 2026-10-28: what the weekly cycle runs on its own is never offered as a manual first step (shared autopilotRuns, the Pipeline's rule):
  // a client ran the first audit by hand three hours before the autopilot's own, because this list said "Run the first technical audit"
  const auto = autopilotRuns({ verified: !!site.verifiedAt, trackingStatus: site.trackingStatus }, x.settings.monitors);
  // ...it is listed as scheduled instead, at the bottom: where to see when it runs, and "Run it now" for anyone who needs it sooner (or if the
  // cycle does not deliver: the item stays until the first result lands)
  const scheduled = (id: string, category: RecommendationCategory, what: string, mode: ModeId, where: string) =>
    add(
      { id, category, priority: 'low', title: `Your first ${what} is scheduled`, detail: `Your autopilot runs it on its own in your weekly cycle and the result appears under ${where}. Run it now only if you need it sooner.`, action: { label: 'See when it runs', page: 'pipeline' }, secondary: { label: 'Run it now', mode } },
      { impact: null, confidence: 'rule', effort: 'minutes', basis: '', reason: 'your autopilot runs it on its own' },
    );
  if (!x.technical.audits.length && auto.audit) scheduled('auto:audit', 'technical', 'technical audit', 'audit', 'Technical health');
  if (!x.ai.runs.length && auto.aiVisibility) scheduled('auto:ai', 'ai', 'AI visibility check', 'ai_visibility', 'AI visibility');
  if (!x.backlinks.snapshots.length && auto.backlinks) scheduled('auto:backlinks', 'backlinks', 'backlink check', 'backlinks', 'Backlinks');
  if (!x.technical.audits.length && !auto.audit)
    add({ id: 'setup:audit', category: 'technical', priority: 'high', title: 'Run the first technical audit', detail: 'Crawl, probes and scoring with a fix pack (robots.txt, llms.txt, redirects, schema, internal links). Later audits show what changed.', action: { label: 'Run audit', mode: 'audit', prefill: { reportType: 'site_audit' } } });
  if (!x.ai.runs.length && !auto.aiVisibility)
    add({ id: 'setup:ai', category: 'ai', priority: 'medium', title: 'Take an AI-visibility baseline', detail: 'See whether ChatGPT, Perplexity, Gemini, Claude and Google AI name your company for the questions your buyers ask.', action: { label: 'Check AI visibility', mode: 'ai_visibility' } });
  // v4.12 (AI_GROWTH_SPEC.md): the AI growth loop's two owner steps, the IndexNow key file, and the outreach drafts to send
  const g = x.ai.growth;
  if (g && !g.submitted.indexnow.verified && g.submitted.indexnow.key && taskOpen('indexnow'))
    add({ id: 'ai:indexnow', taskKey: 'indexnow', category: 'ai', priority: 'medium', title: 'Add one small file so new pages reach Bing the same week', detail: `Put ${g.submitted.indexnow.key}.txt (it contains only that key) at the root of ${site.domain}. From then on the weekly AI growth run sends every new or updated page to Bing (and Copilot), Yandex, Naver and the other IndexNow engines.`, evidence: g.submitted.indexnow.keyUrl, action: { label: 'Get the file', page: 'ai' }, guideVars: { indexNowKey: g.submitted.indexnow.key, indexNowFile: `${g.submitted.indexnow.key}.txt`, indexNowUrl: g.submitted.indexnow.keyUrl } });
  // site tasks: an AI search crawler robots.txt turns away (the engine's weekly reading, or a check of ours since)
  const crawlers = tasks?.find((t) => t.key === 'ai_crawlers' && t.state === 'todo');
  if (crawlers)
    add({ id: 'ai:crawlers', taskKey: 'ai_crawlers', category: 'ai', priority: crawlers.severity === 'warning' ? 'high' : 'medium', title: crawlers.title, detail: crawlers.detail, evidence: crawlers.values.slice(1).map((v) => `${v.label.replace(/^Rule that blocks /, '')}: ${v.value}`).join(' · '), action: { label: 'See crawler access', page: 'ai' } });
  const ready = g ? g.earned.filter((e) => e.drafted && e.kind !== 'competitor' && e.mentionsUs !== true && (!e.status || e.status === 'new')) : [];
  const readyHosts = [...new Set(ready.map((e) => e.host))];
  if (readyHosts.length)
    add({ id: 'ai:outreach', category: 'ai', priority: 'high', title: `${readyHosts.length} outreach draft${readyHosts.length === 1 ? '' : 's'} ready for pages AI cites`, detail: 'AI answers rely on these articles, lists and threads, and they do not name you yet. Being named there is the strongest way into the answers. Each draft asks to be included (or answers the thread as you). Send it from your own mailbox, then mark it as sent.', evidence: readyHosts.slice(0, 4).join(', '), action: { label: 'Review the drafts', page: 'ai' } });
  // v4.13 Link Builder: pitches to approve, the mailbox they need, replies to answer, listings competitors have
  const L = x.links;
  if (L && L.repliesWaiting)
    add({ id: 'links:replies', category: 'backlinks', priority: 'high', title: `${L.repliesWaiting} link-building repl${L.repliesWaiting === 1 ? 'y' : 'ies'} waiting for your answer`, detail: 'Someone answered your pitch. A suggested answer is ready: edit it and send it in the same thread. A quick answer is what turns a reply into a link.', action: { label: 'Answer', page: 'links' } });
  // CR17-E (F9, wired by the integrator): the pitches waiting for the client come from the one link status model (shared link-status.ts);
  // with no mailbox they can still be sent by hand ("I sent it myself"), so this is a medium step, not a blocker
  const waitingPitches = L?.counts ? L.counts.waitingForYou : L?.drafted ?? 0;
  if (L && waitingPitches && !L.mailbox)
    add({ id: 'links:mailbox', category: 'backlinks', priority: 'medium', title: 'Connect a mailbox, or send the link pitches yourself',
      detail: `${waitingPitches} pitch${waitingPitches === 1 ? ' is' : 'es are'} written and waiting for you. Connect your mailbox (company settings > Mailboxes) and approve them, or copy each one, send it from your own e-mail and press "I sent it myself". Nothing is sent for you.`,
      action: { label: 'See the pitches', page: 'links' } });
  else if (L && L.drafted)
    add({ id: 'links:approve', category: 'backlinks', priority: 'high', title: `${L.drafted} link-building pitch${L.drafted === 1 ? '' : 'es'} ready for your approval`, detail: 'Each one is written for one site (a dead link to replace, a list that leaves you out, a mention without a link) with the right page of yours and the right person. Read, edit and approve: they go out from your mailbox, a few a day.', action: { label: 'Review the pitches', page: 'links' } });
  // BL-D: pitches held for the client's edit (no pitch is ready to approve, so the rule above is silent) and steps on other sites (no e-mail)
  if (L && !L.drafted && L.mailbox && L.counts && L.counts.needsEdit)
    add({ id: 'links:edit', category: 'backlinks', priority: 'high', title: `${L.counts.needsEdit} link-building pitch${L.counts.needsEdit === 1 ? ' needs' : 'es need'} your edit`, detail: 'The pitch is written but one check stopped it, for example a name or a claim we could not prove. Open it, fix the marked part and approve it.', action: { label: 'Edit the pitches', page: 'links' } });
  if (L && L.todo)
    add({ id: 'links:todo', category: 'backlinks', priority: 'medium', title: `${L.todo} link${L.todo === 1 ? '' : 's'} you can add yourself`, detail: 'These sites take a profile or a suggestion through a form, not an e-mail. The Link building page lists each one with its address and the steps. Mark each one Done or Not for us there.', action: { label: 'Open the list', page: 'links' } });
  for (const l of (L?.listingsMissing ?? []).slice(0, 2))
    add({ id: `links:listing:${l.name}`, category: 'backlinks', priority: 'medium', title: `Get listed on ${l.name}`, detail: `${l.competitors.join(' and ')} ${l.competitors.length === 1 ? 'is' : 'are'} there and you are not. You add this listing yourself. The submission page and a ready description are on the Link building page.`, action: { label: 'Open the checklist', page: 'links' } });
  if (!x.backlinks.snapshots.length && !auto.backlinks)
    add({ id: 'setup:backlinks', category: 'backlinks', priority: 'low', title: 'Check your backlinks', detail: 'Lost and spammy links, a link gap against competitors and outreach drafts for the best prospects.', action: { label: 'Check backlinks', mode: 'backlinks' } });
  if (x.alerts.checkinDue)
    add({ id: 'setup:checkin', category: 'setup', priority: 'medium', title: 'Monthly Search Console check-in', detail: 'Two questions (manual action? security issue?) and the Pages report, the parts of Search Console the API cannot see.', action: { label: 'Do the check-in', mode: 'checkin' } });

  // ---------- search opportunities (latest Search Console period) ----------
  // F-10 (prod review 2026-11-12): every keyword this page advises on passes the shared fit gate (the engine's kit, as the cadence, the
  // ladder and the research use it) plus address searches and the client's own brand names (shared search-advice.ts). Before it, a client
  // was told to "Move 'otherbrand com' into the top 3" (another company's address) and to push its own brand name up.
  const fits = searchAdviceGate({
    domain: site.domain,
    brandNames: site.brandNames ?? [],
    competitors: [...(site.competitors ?? []), ...(x.settings.monitors?.competitors ?? [])],
    services: site.services ?? [],
    chosen: x.rankings.ladders.flatMap((l) => [l.headKeyword, ...l.rungs.map((r) => r.keyword)]),
  }).ok;
  const period = x.search.periods[0];
  const queries = x.search.queries.filter((q) => q.periodEnd === period && fits(q.query));
  // TR28-A (M2): the one "close to page one" rule (shared closeToPageOne: average position 4-20, 30+ impressions), the Overview's count
  const striking = queries.filter((q) => closeToPageOne(q)).sort((a, b) => b.impressions - a.impressions).slice(0, 6);
  for (const q of striking) {
    const onPage1 = q.position <= 10;
    // F-06: with no ranking page reported, a page of ours for this search decides: live -> improve it; a draft, a written page or one being
    // written -> nothing new here (the Content items below ask to finish or publish it)
    const own = q.page ? undefined : ownPageFor(q.query);
    if (own && !isLive(own)) continue;
    const onPage1s = q.position <= 10;
    if (settleGate(q.page || own?.publishedUrl, onPage1s ? `move "${q.query}" into the top 3` : `push "${q.query}" onto page one`, Math.round(q.position)) !== 'go') continue;
    add({
      id: `search:striking:${q.query}`,
      category: 'search',
      priority: onPage1 && q.impressions >= 100 ? 'high' : 'medium',
      title: onPage1 ? `Move "${q.query}" into the top 3` : `Push "${q.query}" onto page one`,
      detail: q.page ? `It already ranks with ${q.page.replace(/^https?:\/\/(www\.)?/, '')}. Improving that page (depth, intent match, internal links) is the fastest win.` : own && isLive(own) ? `It already earns impressions. ${OWN_PAGE_NOTE}` : 'It already earns impressions; a focused page can win clicks.',
      evidence: `position ${fmtPos(q.position)} · ${q.impressions} impressions · ${q.clicks} clicks in the last period`,
      action: q.page
        ? { label: 'Improve the page', mode: 'keyword', prefill: { keyword: q.query, ...(urlOnHost(q.page, site.domain) ? { existingPageUrl: q.page } : {}), receiveReport: true, receiveContent: true } }
        : own && isLive(own)
          ? improveOwn(own, q.query)
          : { label: 'Write the page', mode: 'keyword', prefill: { keyword: q.query, receiveReport: true, receiveContent: true } },
      ...(q.page || own ? {} : (() => { const a = ladderFor(q.query); return a ? { secondary: a } : {}; })()),
    }, {
      // the impressions and the CTR are this site's own; the CTR it could reach is a published benchmark, so the whole figure is modelled
      impact: impactFromClicks(Math.max(0, (onPage1 ? CTR_AT.top3 : CTR_AT.page1) - q.ctr) * q.impressions * TO_MONTH),
      confidence: 'modelled',
      effort: 'session',
      basis: `${q.impressions} impressions at ${formatPercent(q.ctr, 1, true)} from position ${fmtPos(q.position)} (Search Console, last period), against the ${onPage1 ? 'top-3' : 'page-one'} click-through benchmark`,
    });
  }
  // CLICKS TO WIN (S9): a website that is on has one card per page, from the tab's own list; the two older click-rate cards ("below 2%") are
  // left out there, also when that list could not be read
  const clicksOn = clickRateModeOf(site) === 'on';
  for (const { rec, score } of clicksOn ? clickRecommendations(x.clicks) : []) add(rec, score);
  const lowCtr = clicksOn ? [] : queries.filter((q) => q.position > 0 && q.position <= 5 && q.impressions >= 100 && q.ctr < 0.02).slice(0, 3);
  // REVIEW_APP M4: a title and description rewrite is a change of the page too: a page settling waits (the engine's ctr action does the same)
  for (const q of lowCtr.filter((q) => settleGate(q.page, `rewrite the title and description for "${q.query}"`, Math.round(q.position)) === 'go'))
    add({
      id: `search:ctr:${q.query}`,
      category: 'search',
      priority: 'medium',
      title: `Rewrite the title and description for "${q.query}"`,
      detail: 'It ranks near the top but few searchers click. A sharper title and meta description that match the intent usually lift CTR.',
      evidence: `position ${fmtPos(q.position)} · CTR ${formatPercent(q.ctr, 1, true)} · ${q.impressions} impressions`,
      action: q.page ? { label: 'Open the page', href: q.page } : undefined,
    }, {
      impact: impactFromClicks(Math.max(0, CTR_AT.healthy - q.ctr) * q.impressions * TO_MONTH),
      confidence: 'modelled',
      effort: 'hour',
      basis: `${q.impressions} impressions at ${formatPercent(q.ctr, 1, true)} from position ${fmtPos(q.position)} (Search Console, last period), against a healthy ${formatPercent(CTR_AT.healthy, 0, true)}`,
    });
  const falling = queries.filter((q) => q.prevClicks >= 5 && q.clicks <= q.prevClicks * 0.5).sort((a, b) => b.prevClicks - b.clicks - (a.prevClicks - a.clicks)).slice(0, 3);
  for (const q of falling.filter((q) => settleGate(q.page, `recover the clicks lost on "${q.query}"`, Math.round(q.position)) === 'go'))
    add({
      id: `search:drop:${q.query}`,
      category: 'search',
      priority: 'high',
      title: `Recover the clicks lost on "${q.query}"`,
      detail: 'Clicks fell by half or more against the previous period. Check the ranking page for changes, competitors and SERP features.',
      evidence: `${q.prevClicks} to ${q.clicks} clicks, position ${fmtPos(q.prevPosition)} to ${fmtPos(q.position)}`,
      action: { label: 'Refresh the page', mode: 'keyword', prefill: { keyword: q.query, ...(q.page && urlOnHost(q.page, site.domain) ? { existingPageUrl: q.page } : {}) } },
    }, {
      // nothing modelled here: the clicks were earned and then were not
      impact: impactFromClicks(Math.max(0, q.prevClicks - q.clicks) * TO_MONTH),
      confidence: 'measured',
      effort: 'session',
      basis: `${q.prevClicks - q.clicks} clicks a period already lost (Search Console, this period against the last)`,
    });

  // E-QA (2026-10-21): a not-ready draft's button is its report (each bracket to edit), else the Content page
  const draftReport = (kw: string | null | undefined) =>
    [...x.content.generated].filter((r) => typeof r.summary.keyword === 'string' && r.summary.keyword.toLowerCase() === String(kw ?? '').toLowerCase()).sort((p, q) => q.receivedAt.localeCompare(p.receivedAt))[0];
  const draftAction = (kw: string | null | undefined): RecommendationAction => {
    const r = draftReport(kw);
    return r ? { label: 'See what to edit', report: r.id } : { label: 'See what to edit', page: 'content' };
  };

  // ---------- engine actions (weekly reports) ----------
  // TR28-B (M12): a "nothing is left to write" step from a report written before the ladder got a page to write is dropped (ladderNowOpen)
  const rankSteps = (x.rankNexts ?? (x.rankNext ? [x.rankNext] : []))
    .filter((a) => !(a.type === 'refill' && ladderNowOpen(x.rankings.ladders, a.ladderId)))
    .filter((a) => !rankSuppressed(x.rankHeld, { keyword: a.keyword, url: a.url, ladderId: a.ladderId }));   // RANK PROTECTION A2 (C9.5)
  const engine = [...(snap?.actions ?? []), ...(x.ai.report?.actions ?? []), ...rankSteps].filter((a) => !(clicksOn && a.source === 'site_tracker' && a.type === 'ctr'));
  // client report 2026-11-16 (issue 1): an AI question's page goes through the shared resolver, as on the AI visibility page (the question's
  // own search, never the panel topic; the AI target; "Improve <page>" when a page owns the search; nothing when its page exists)
  // CR17-G (Q3, wired by the integrator): the same inputs the AI visibility page decides with (the server's page list with moves followed,
  // the targets with the answered override, the next AI check); the ladder heads fall back to the rankings' ladders
  const aiInputs: AiQuestionInputs = {
    ...aiQuestionInputsOf(x.ai, site.country ?? ''),
    ladderHeads: x.ai.ladderHeads?.length ? x.ai.ladderHeads : x.rankings.ladders.map((l) => l.headKeyword).filter(Boolean),
  };
  // CR26-R (client report 2026-11-26, I4): an AI visibility item that sends the client to another website (get featured, quoted, listed)
  // passes the one host rule first (shared ai-source-items.ts = the engine's CMP.pitchTarget): never a competitor, its own list, the platform
  // you build on, a regulator's page or a site the Link Builder left out; with the Link Builder on it alone handles those sites (owner O5)
  const aiPlaceCtx: AiSourceGateContext = {
    domain: site.domain,
    services: site.services ?? [],
    topics: x.rankings.ladders.map((l) => l.headKeyword).filter(Boolean),
    competitors: x.settings.monitors?.competitors ?? [],
    notCompetitors: x.settings.monitors?.notCompetitors ?? [],
    named: (x.ai.latest?.competitors ?? []).map((c) => c.domain).filter((d) => d.includes('.')),
    linkBuilderOn: x.settings.monitors?.linkBuilder !== false,
    refused: x.links?.refused ?? {},
    pitched: x.links?.pitched ?? [],
    sources: x.ai.latest?.sources ?? [],
  };
  // CR1201-CLAIM (client report 2026-12-01, issues 2 and 4): a claim AI makes about the business is judged again with the facts on file NOW
  // (unknown or true: no card, without waiting for a run) and follows its step on the website (ai_claim:<words>: still on your page / waiting
  // for the AI / other places); one card per claim, the "I've done it, check now" button when the claim has words a page can carry
  let claimSheet: ReturnType<typeof aiClaimSheetOf> | null = null;
  const sheetNow = () => (claimSheet ??= aiClaimSheetOf(site, x.content.profile as Record<string, unknown> | null, x.ai.latest?.perception?.sheetUsed ?? null));
  for (const a of engine) {
    if (a.source === 'ai_visibility' && a.type === 'accuracy') {
      const card = aiAccuracyCard(a, sheetNow(), tasks, { domain: site.domain, businessName: site.brandNames.find((b) => !b.includes('.')) ?? '' });
      if (card)
        add({
          id: engineRecId(a),
          ...(card.taskKey ? { taskKey: card.taskKey } : {}),
          category: 'ai',
          priority: a.priority <= 1 ? 'high' : a.priority === 2 ? 'medium' : 'low',
          title: card.title,
          detail: card.detail,
          evidence: 'from the ai visibility report',
          action: { label: 'Open AI visibility', page: 'ai' },
        }, { impact: a.priority <= 1 ? 5 : a.priority === 2 ? 3.5 : 2, confidence: 'rule', effort: 'session', basis: 'the ai visibility report put this first in its own list' });
      continue;
    }
    if (a.source === 'ai_visibility' && AI_PLACE_TYPES.has(a.type)) {
      const g = aiSourceItemGate(a, aiPlaceCtx);
      if (g.keep)
        add({
          id: engineRecId(a),
          category: 'ai',
          priority: a.priority <= 1 ? 'high' : a.priority === 2 ? 'medium' : 'low',
          title: g.title ?? splitTitle(a.action).title,
          detail: [g.title ? '' : splitTitle(a.action).rest, a.why].filter(Boolean).join(' '),
          evidence: 'from the ai visibility report',
          action: g.action ?? { label: 'Open AI visibility', page: 'ai' },
        }, {
          impact: a.priority <= 1 ? 5 : a.priority === 2 ? 3.5 : 2,
          confidence: 'rule',
          effort: 'session',
          basis: `the ai visibility report put this ${a.priority <= 1 ? 'first' : `${a.priority}${a.priority === 2 ? 'nd' : a.priority === 3 ? 'rd' : 'th'}`} in its own list`,
        });
      continue;
    }
    const ai = a.source === 'ai_visibility' && aiQuestionBody(a.apiBody) ? aiQuestionAction({ apiBody: a.apiBody }, aiInputs) : null;
    if (ai) {
      // written, being written, live or won: the Content items ask for what is left (publish, fix), never a second paid page
      if (ai.step !== 'write' && ai.step !== 'improve') continue;
      if (!ai.run || !fits(ai.keyword)) continue;
      const existing = ai.existingPageUrl && urlOnHost(ai.existingPageUrl, site.domain) ? ai.existingPageUrl : '';
      // review 2026-11-16 L3: a page to improve that is not on this website (the form refuses it) makes the item a new answer page, its
      // label, page type and AI target all saying so
      const improve = ai.step === 'improve' && !!existing;
      if (improve && settleGate(existing, splitTitle(a.action).title) !== 'go') continue;   // CR26: the page that answers it settles
      const prefill: Record<string, unknown> = { ...ai.run.prefill };
      if (!improve) {
        delete prefill.existingPageUrl;
        if (ai.step === 'improve') {
          prefill.pageType = aiFormPageType('', { kind: 'answer' });
          if (ai.aiTarget) prefill.aiTarget = { ...ai.aiTarget, kind: 'answer' };
        }
      }
      add({
        // the id the item always had (the action's own keyword), so a ticket made from it is not made twice
        id: engineRecId(a),
        category: 'ai',
        priority: a.priority <= 1 ? 'high' : a.priority === 2 ? 'medium' : 'low',
        // CR17-H (F1): a title never ends mid-sentence; what does not fit opens the detail
        title: splitTitle(a.action).title,
        detail: [splitTitle(a.action).rest, a.why, improve || ai.step !== 'improve' ? ai.note : ''].filter(Boolean).join(' '),
        evidence: `from the ai visibility report`,
        action: { label: improve ? 'Improve the page for this question' : 'Write the answer page', mode: 'keyword', prefill },
      }, {
        impact: a.priority <= 1 ? 5 : a.priority === 2 ? 3.5 : 2,
        confidence: 'rule',
        effort: 'session',
        basis: `the ai visibility report put this ${a.priority <= 1 ? 'first' : `${a.priority}${a.priority === 2 ? 'nd' : a.priority === 3 ? 'rd' : 'th'}`} in its own list`,
      });
      continue;
    }
    const fixDraft = a.type === 'fix_draft';   // R111: the engine's action for a page whose last quality round failed
    // TR28-B (H13 / M13): a weekly report's "fix the draft" / "publish the page" is about a page the content log knows NOW: live, it is done
    // (techand.ai: "Fix the draft and run it again. Do not publish it as it is" stayed on a page published that afternoon); not live, the
    // Content items below ask for exactly what is left ("Finish the draft by hand", "Publish the page"). One card, never a conflicting second
    if ((fixDraft || a.type === 'publish') && a.keyword && ownPageFor(a.keyword)) continue;
    const cat: RecommendationCategory = a.source === 'ai_visibility' ? 'ai' : a.source === 'rank_tracker' ? 'rankings' : a.type === 'publish' || fixDraft ? 'content' : 'search';
    // never "Report the published URL" for a draft that failed its quality check, and never a fresh (paid) run of it either (E-QA,
    // 2026-10-21): the draft is finished by hand, so the button opens its report, where each bracket and what to do with it is listed
    let action: RecommendationAction | undefined = fixDraft ? draftAction(a.keyword) : actionFromApiBody(a.apiBody, a.source === 'ai_visibility' ? 'Write the answer page' : 'Run it');
    if (!action && a.type === 'publish' && a.keyword) action = { label: 'Report the published URL', mode: 'published', prefill: { keyword: a.keyword, ...(a.url ? { publishedUrl: a.url } : {}) } };
    // F-10: a run that writes or improves a page for a search the gate refuses is never advised. Only those: a written page (publish, fix),
    // the client's own ladder (the rank tracker's next rung) and every action that writes nothing (ask Google to index a page, two pages
    // competing, a redirect) pass untouched (review S3)
    if (a.keyword && !fixDraft && a.type !== 'publish' && a.source !== 'rank_tracker' && (action?.mode === 'keyword' || action?.mode === 'ladder') && !fits(a.keyword)) continue;
    // the engine may point at a subdomain page: the page form accepts only the site itself
    if (action?.prefill?.existingPageUrl && !urlOnHost(String(action.prefill.existingPageUrl), site.domain)) delete action.prefill.existingPageUrl;
    // F-06: a NEW page for a search this website already has a page for is never offered (it would be paid for twice and compete with the
    // first). Live -> "Improve the existing page"; a draft to finish, a written page to publish or one being written -> left to the Content
    // items, which ask exactly that
    let ownNote = '';
    let ownTitle = '';
    if (!fixDraft && a.type !== 'publish' && action?.mode === 'keyword' && !action.prefill?.existingPageUrl && a.keyword) {
      const own = ownPageFor(a.keyword);
      if (own && !isLive(own)) continue;
      if (own) {
        action = improveOwn(own, String(action.prefill?.keyword ?? a.keyword));
        ownNote = ` ${OWN_PAGE_NOTE}`;
        ownTitle = `Improve your page for "${a.keyword}"`;
      }
    }
    // CR26: a run that would improve a page settling is held (one wait card per page, with the facts and the date), never a paid run
    // REVIEW_APP M3: except "do not publish the duplicate" (refresh_existing): a one-search-one-page safeguard the client must act on keeps its
    // own words; while its page settles it offers no paid refresh, and says until when
    let settleNote = '';
    if (a.type === 'refresh_existing' && action?.mode === 'keyword' && action.prefill?.existingPageUrl) {
      const u = String(action.prefill.existingPageUrl);
      const st = urlOnHost(u, site.domain) ? settleOf(u) : null;
      if (st?.settling) {
        action = { label: 'Open content', page: 'content' };
        settleNote = ` ${indexPath(u)} changed recently${st.until ? `: refresh it with the new text after ${dayText(st.until)}, when Google has had time with it` : ', and a new version of it already waits to be published'}.`;
      }
    } else if (!fixDraft && a.type !== 'publish' && action?.mode === 'keyword' && action.prefill?.existingPageUrl && settleGate(String(action.prefill.existingPageUrl), ownTitle || splitTitle(a.action).title) !== 'go') continue;
    if (!action && a.url) action = { label: 'Open', href: a.url };
    if (!action) action = a.source === 'ai_visibility' ? { label: 'Open AI visibility', page: 'ai' } : a.source === 'rank_tracker' ? { label: 'Open rankings', page: 'rankings' } : { label: 'Open search & traffic', page: 'search' };
    add({
      id: engineRecId(a),
      category: cat,
      priority: a.priority <= 1 ? 'high' : a.priority === 2 ? 'medium' : 'low',
      title: ownTitle || splitTitle(a.action).title,
      // CR26 (INV_A A2): a card the app retitles keeps the engine's own reason ("none of its pages is in the top 10 yet")
      detail: [ownTitle ? a.action : splitTitle(a.action).rest, a.why + ownNote + settleNote].filter(Boolean).join(' '),
      evidence: `from the ${a.source.replace('_', ' ')} report`,
      action,
    }, {
      // the weekly report ranked its own actions; the queue keeps that order inside the family instead of re-deriving it
      impact: a.priority <= 1 ? 5 : a.priority === 2 ? 3.5 : 2,
      confidence: 'rule',
      effort: 'session',
      basis: `the ${a.source.replace('_', ' ')} report put this ${a.priority <= 1 ? 'first' : `${a.priority}${a.priority === 2 ? 'nd' : a.priority === 3 ? 'rd' : 'th'}`} in its own list`,
    });
  }

  // ---------- technical ----------
  const t = x.technical;
  const latestAudit = t.audits[t.audits.length - 1];
  // R66: a score drop only within one report type, a full report after a technical audit is a different scale, not a fall
  const prevAudit = previousOfType(t.audits, t.audits.length - 1);
  if (latestAudit && prevAudit && latestAudit.healthScore < prevAudit.healthScore - 2)
    add({ id: 'tech:score-drop', category: 'technical', priority: 'high', title: `${healthLabelFor(latestAudit.reportType)} fell from ${prevAudit.healthScore} to ${latestAudit.healthScore}`, detail: 'New issues appeared since the previous audit. Start with the new critical and high findings.', action: { label: 'See what changed', page: 'technical' } });
  // G26 (2026-10-12, FIX_PLAN): the findings arrive in the audit's own impact order (services/data.ts), so these are the six that matter most,
  // and each one carries the line the audit used to rank it. Where the audit weighted them, its three highest-impact findings are the "high"
  // ones here too, otherwise a Critical on a page nobody visits would be pushed above the index blocker on the pages that earn the traffic,
  // and the app would disagree with its own report.
  const techOpen = t.findings.filter((f) => f.status !== 'fixed' && /^(critical|high)$/i.test(f.severity));
  const techWeighted = techOpen.filter((f) => f.impact != null);
  const techTop = new Set(techWeighted.slice(0, 3).map((f) => f.key));
  for (const f of techOpen.slice(0, 6))
    add({
      id: `tech:${f.key}`,
      category: 'technical',
      // B9 (pre-launch run 2026-10-21): the badge said "Medium" beside the audit's own "High severity" on the same row. The priority now
      // follows the audit's severity (every row here is Critical or High); the order among them stays the audit's impact order (the score).
      priority: /^(critical|high)$/i.test(f.severity) ? 'high' : 'medium',
      title: `Fix: ${f.title}`,
      detail: `${f.category} · ${f.severity}${f.status === 'new' ? ' · new since the last audit' : ''}. The audit report explains the fix; the fix pack has ready files where one applies.`,
      evidence: f.impactBasis || (f.affectedCount ? `${plural(f.affectedCount, 'page')} affected` : undefined),
      action: { label: 'Open technical health', page: 'technical' },
    }, f.impact != null
      ? { impact: impactFromAuditWeight(Number(f.impact)), confidence: f.impactBasis ? 'measured' : 'modelled', effort: 'session', basis: f.impactBasis || `the audit weighted this finding at ${f.impact}` }
      // G26 weighted nothing for this row (an audit written before it, or no Search Console): the severity alone is not a quantity
      : { impact: null, confidence: 'rule', effort: 'session', basis: '', reason: `the audit could not weigh it: ${f.severity} severity on ${f.affectedCount ? plural(f.affectedCount, 'page') : 'some pages'}, with no traffic figure behind it` });
  // with the monthly audit on, the scheduler itself re-audits within 60 days (sooner when the sitemap changes): only past that is it a step
  // the audit runs in the monthly cycle and re-audits an unchanged site after 60 days, so the next one can land near day 90
  const staleDays = auto.audit ? 95 : 45;
  if (latestAudit && Date.now() - Date.parse(latestAudit.auditedAt) > staleDays * 864e5)
    add({ id: 'tech:stale', category: 'technical', priority: 'low', title: 'Re-audit the site', detail: auto.audit ? `The last audit is more than ${staleDays} days old although the monthly audit is on; run one now and check the Pipeline for why it did not run.` : 'The last audit is more than 45 days old and the monthly audit is switched off.', action: { label: 'Run audit', mode: 'audit' } });

  // ---------- index coverage (2026-10-29, DESIGN.md §6.3) ----------
  indexingRecommendations(x.indexing, tasks, out, add, (u, was) => settleGate(u, was));

  // ---------- AI visibility ----------
  // engine fix round (2026-10-23): a named rate the engine could not measure is stored null; no recommendation is made from it (never 0%)
  const lastAi0 = x.ai.runs[x.ai.runs.length - 1];
  const lastAi = lastAi0 && lastAi0.mentionRate != null ? { ...lastAi0, mentionRate: lastAi0.mentionRate } : undefined;
  // A16 (2026-10-23): a rate on fewer answers than the engine's floor is a straw poll, not a finding: no recommendation from it
  const aiRange = lastAi ? (lastAi.mentionLo != null && lastAi.mentionHi != null ? [lastAi.mentionLo, lastAi.mentionHi] : wilsonRange(Math.round((lastAi.mentionRate * lastAi.samples) / 100), lastAi.samples)) : null;
  if (lastAi && lastAi.mentionRate < 20 && lastAi.samples >= AI_MIN_RATE_SAMPLES)
    add({ id: 'ai:low', category: 'ai', priority: 'high', title: `AI assistants name you in ${formatPercent(lastAi.mentionRate, 0)} of buyer answers`, detail: 'Competitors are recommended instead. Pages that answer these questions directly, with proof and clear entity signals, are what AI engines cite.', evidence: `${lastAi.samples} answers counted · share of voice ${formatPercent(lastAi.shareOfVoice, 0)}`, action: { label: 'See the questions', page: 'ai' } }, {
      // the mention rate is measured; what winning those answers is worth in visits is not, so the effort band carries the doubt
      impact: impactFromPoints(Math.min(40, 100 - lastAi.mentionRate)),
      confidence: 'modelled',
      effort: 'days',
      basis: `named in ${formatPercent(lastAi.mentionRate, 0)} of ${lastAi.samples} answers we asked for ourselves${aiRange ? ` (95% range ${formatPercent(aiRange[0], 0)} to ${formatPercent(aiRange[1], 0)})` : ''}`,
    });
  // the AI report's own actions already cover its lost questions; without a delivered report, the stored gaps stand in
  for (const g of x.ai.report ? [] : (x.ai.latest?.gaps ?? []).slice(0, 3))
    add({
      id: `ai:gap:${g.prompt.slice(0, 80)}`,
      category: 'ai',
      priority: 'medium',
      title: `Win the AI answer: "${cutTitle(g.prompt, 110)}"`,
      detail: g.competitors.length ? `AI names ${g.competitors.slice(0, 3).join(', ')} here and not you.` : 'AI answers this without naming you.',
      evidence: g.sources.length ? `sources AI relies on: ${g.sources.slice(0, 3).join(', ')}` : undefined,
      action: { label: 'See the answers', page: 'ai' },
    });

  // ---------- backlinks (v4.10: losses are confirmed by two checks on the page; reasons, reclaims, lists, follow-ups, Google's sample) ----------
  const bl = x.backlinks;
  const lastBl = bl.snapshots[bl.snapshots.length - 1];
  const REASON: Record<string, string> = { link_removed: 'the link was removed from the page', page_gone: 'the linking page is gone', domain_gone: 'the linking site no longer exists', not_seen: 'no source has seen it for 4 months' };
  const confirmed = (bl.latest?.lost ?? []).filter((l) => !l.pending && l.reason !== 'domain_gone' && (l.domainRank >= 100 || l.reason));
  // CR17-E (C4, wired by the integrator): a link from a junk page (a job listing, a profile, a code host, a link farm) is not worth winning back
  const junkLost = (l: (typeof confirmed)[number]) => { const ref = bl.refs.find((r) => r.refDomain === l.fromDomain); return !!junkLinkSite({ domain: l.fromDomain, url: l.fromUrl || ref?.fromUrl, title: l.title || ref?.pageTitle, linkType: ref?.linkType, spam: Math.max(l.spam ?? 0, ref?.spamScore ?? 0) }); };
  for (const l of confirmed.filter((l) => !junkLost(l) && (l.domainRank >= 100 || bl.refs.find((r) => r.refDomain === l.fromDomain && r.seoValue >= 35))).slice(0, 3))
    add({ id: `bl:lost:${l.fromDomain}`, category: 'backlinks', priority: 'high', title: `Win back the link from ${l.fromDomain}`, detail: `Checked twice on the page: ${REASON[l.reason ?? ''] ?? 'the link is gone'}. The outreach pipeline has a draft asking to restore it.`, evidence: `authority ${l.domainRank}${l.lastSeen ? ` · last seen ${l.lastSeen}` : ''}`, action: { label: 'Open backlinks', page: 'backlinks' } }, {
      impact: impactFromPoints(Math.min(20, l.domainRank / 30)),
      confidence: 'modelled',
      effort: 'hour',
      basis: `authority ${l.domainRank} in the backlink index, and our own two checks of the page agree it is gone`,
    });
  for (const r of (bl.report?.reclaim ?? []).filter((r) => taskOpen(redirectTaskKey(r.brokenUrl))).slice(0, 2))
    add({ id: `bl:reclaim:${r.brokenUrl}`, taskKey: redirectTaskKey(r.brokenUrl), guideVars: { brokenUrl: r.brokenUrl, redirectTo: r.redirectTo }, category: 'backlinks', priority: 'medium', title: `Redirect ${r.brokenUrl.replace(/^https?:\/\/[^/]+/, '') || '/'}: ${plural(r.links, 'link')} ${r.links === 1 ? 'points' : 'point'} to a broken page`, detail: `A 301 redirect to ${r.redirectTo.replace(/^https?:\/\/[^/]+/, '') || '/'} keeps the value of those links.`, evidence: r.domains.slice(0, 3).join(', '), action: { label: 'Open backlinks', page: 'backlinks' } });
  // R3-P3 (backlinks spec item 1): links from the pages other websites link to, to the pages that sell (step bl_internal, done when our
  // own check finds one of the suggested links on the page)
  for (const p of (bl.latest?.internal?.pages ?? []).filter((p) => p.links.length && taskOpen(blInternalTaskKey(p.url))).slice(0, BL_INTERNAL_PAGES_MAX)) {
    const path = blInternalPageLabel(p.url);
    add({
      id: blInternalRecId(p.url),
      taskKey: blInternalTaskKey(p.url),
      guideVars: { pageUrl: p.links[0]!.target, sourceUrl: p.url },
      category: 'backlinks',
      priority: 'medium',
      title: `Add links from ${path} to the pages that sell`,
      detail: `${backlinkedCountText(p)}. Add ${p.links.length === 1 ? 'a link' : `up to ${p.links.length} links`} from it to ${p.links.slice(0, 3).map((l) => blInternalPath(l.target)).join(', ')}, with the suggested text, in the text of the page (a menu or footer link does not count). We tick this off once one of them is there.${p.fewerWhy ? ` ${p.fewerWhy}` : ''}`,
      evidence: p.links.slice(0, 2).map((l) => `"${l.anchor}"`).join(', '),
      action: { label: 'Open backlinks', page: 'backlinks' },
    });
  }
  if (lastBl && lastBl.spammyNew > 2)
    add({ id: 'bl:spam', category: 'backlinks', priority: 'low', title: `${plural(lastBl.spammyNew, 'new spammy link')}: nothing to do unless they keep coming`, detail: 'Google ignores most link spam on its own; disavow only after a manual action or for a paid-link pattern you did not create.', action: { label: 'Review links', page: 'backlinks' } });
  const missingLists = (bl.latest?.lists ?? []).filter((l) => !l.named && l.competitors.length);
  if (missingLists.length)
    add({ id: 'bl:lists', category: 'backlinks', priority: 'medium', title: `Get onto ${plural(missingLists.length, '"best of" list')} that name your competitors`, detail: 'Lists and comparisons are what AI answers and searchers read first. Each has an outreach draft with the facts the editor needs.', evidence: missingLists.slice(0, 2).map((l) => `${l.domain}: ${l.competitors.join(', ')}`).join(' · '), action: { label: 'Open the pipeline', page: 'backlinks' } });
  const fresh = bl.prospects.filter((p) => p.status === 'new' && p.outreachBody).sort((a, c) => c.score - a.score);
  if (fresh.length)
    add({ id: 'bl:outreach', category: 'backlinks', priority: 'medium', title: `Send outreach to ${plural(fresh.length, 'link prospect')}`, detail: 'Each has a ready subject and message (and a contact when one was found on their site). Start with the highest score; mark them contacted to get the follow-ups.', evidence: fresh.slice(0, 3).map((p) => p.prospectDomain).join(', '), action: { label: 'Open the pipeline', page: 'backlinks' } });
  const followups = bl.prospects.filter((p) => p.status === 'contacted' && p.followupBody);
  if (followups.length)
    add({ id: 'bl:followup', category: 'backlinks', priority: 'medium', title: `${plural(followups.length, 'follow-up e-mail')} ${followups.length === 1 ? 'is' : 'are'} due`, detail: 'No reply and no link yet. One short follow-up roughly doubles the replies; the second is the last.', evidence: followups.slice(0, 3).map((p) => p.prospectDomain).join(', '), action: { label: 'Open the pipeline', page: 'backlinks' } });
  if (lastBl && lastBl.unionDomains != null && !bl.imports.some((i) => i.source.startsWith('gsc')))
    add({ id: 'bl:gsc-import', category: 'backlinks', priority: 'low', title: "Add Google's own list of your links", detail: 'Search Console shows a sample of the links Google knows; its API cannot read them. Export "Latest links" (Links, then Export external links) and upload the CSV: the monitor checks every page and shows how much of Google\'s view each source covers.', action: { label: 'Open backlinks', page: 'backlinks' } });
  // launch gaps B1 (2026-12-16): a company that uploaded before is reminded when its newest upload of a tool is over IMPORT_FRESH_DAYS old
  // (the tools keep finding links, the file does not); nothing for a site that never uploaded
  const freshExport = freshExportText(staleImports(bl.imports));
  if (freshExport)
    add({ id: 'bl:fresh-export', category: 'backlinks', priority: 'low', title: freshExport.title, detail: freshExport.detail, action: { label: 'Open backlinks', page: 'backlinks' } });

  // ---------- content ----------
  const now = Date.now();
  // R111: a draft whose last quality round failed is not a page to publish; it is a page to fix and run again (with the reasons)
  for (const c of x.content.items.filter((c) => c.status === 'not_ready').slice(0, 4)) {
    const reasons = String((c as typeof c & { qaReasons?: string }).qaReasons ?? '').split(';').map((r) => r.trim()).filter(Boolean);
    add({ id: `content:fix:${c.keyword}`, category: 'content', priority: 'high', title: `Finish the draft for "${c.keyword}" by hand`, detail: `It did not pass the quality check${reasons.length ? `: ${reasons.slice(0, 3).join('; ')}` : ''}. ${DRAFT_BY_HAND}. ${NO_RERUN_NEEDED}`, evidence: c.startedAt ? `written ${daysAgo((now - Date.parse(c.startedAt)) / 864e5)}` : undefined, action: draftAction(c.keyword) });
  }
  // W0-D (2026-10-29): a `held` row is a page that was never written (it waits for the client's OK), so it is never offered as "publish it"
  // S1-05 (prod review 2026-11-12): nor is a `started` row (a page run that is still writing, or that never finished) or a `failed` one:
  // only a page the engine wrote (`written`) is offered for publishing
  for (const c of x.content.items.filter((c) => c.status === 'written' && !c.publishedUrl && c.startedAt && now - Date.parse(c.startedAt) > 3 * 864e5).slice(0, 4))
    add({ id: `content:publish:${c.keyword}`, category: 'content', priority: 'high', title: `Publish the page for "${c.keyword}"`, detail: 'It is written but not live; nothing can rank before it is published. Then report the URL so tracking and link suggestions start.', evidence: `written ${daysAgo((now - Date.parse(c.startedAt)) / 864e5)}`, action: { label: 'I published it', mode: 'published', prefill: { keyword: c.keyword } } });
  // keyword-first (SCHEDULING_KEYWORDS_PLAN.md §5.3): nothing is written without a keyword the client chose, so the first step is the keyword
  const ladderCount = x.rankings.ladders.length;
  const researchAge = x.researchAt ? (now - Date.parse(x.researchAt)) / 864e5 : null;
  if (!ladderCount && (researchAge == null || researchAge > RECOMMENDATIONS_MAX_AGE_DAYS))
    add({ id: 'keyword:research', category: 'content', priority: 'high', title: 'Start keyword research', detail: researchAge == null ? 'We look at your website, your services and your market and suggest the keywords you have a real chance with. You then choose the one you want to be found for; nothing is written before you do.' : `Your last keyword research is more than ${RECOMMENDATIONS_MAX_AGE_DAYS} days old. Fresh research shows what people search for now before you choose a keyword.`, action: { label: 'Find keywords', page: 'pipeline/new' } });
  else if (!ladderCount)
    add({ id: 'keyword:first', category: 'content', priority: 'high', title: 'Choose your first keyword', detail: 'Your keyword research is ready. Pick the keyword you want to be found for (or type your own): its pages are then written every week. Nothing is written before you choose.', action: { label: 'Choose a keyword', page: 'pipeline/new' } });
  if (tracked && ladderCount && (x.content.cadence?.pagesPerWeek ?? 0) === 0)
    add({ id: 'content:cadence', category: 'content', priority: 'low', title: 'Turn on weekly pages for your keywords', detail: 'Your keyword ladders have pages to write, but pages a week is 0, so they wait. Set how many pages a week we write for your keywords.', action: { label: 'Set pages a week', page: 'settings/tracking' } });
  // F-06: a rising search the website already has a page for: improve that page (live), or nothing new (a draft or a page not yet live)
  for (const tr of x.search.trends.filter((t) => /ris|up/i.test(t.direction) && (t.changePct ?? 0) >= 50 && fits(t.keyword) && !(ownPageFor(t.keyword) && !isLive(ownPageFor(t.keyword)!))).slice(0, 2)) {
    const own = ownPageFor(tr.keyword);
    if (own && settleGate(own.publishedUrl, `improve your page for the rising search "${tr.keyword}"`) !== 'go') continue;   // CR26
    const rising = tr.rising.length ? `Rising related searches: ${tr.rising.slice(0, 3).join(', ')}.` : 'Demand is growing; a timely page can capture it.';
    add({ id: `content:trend:${tr.keyword}`, category: 'content', priority: 'medium', title: `Rising search: "${tr.keyword}" (+${Math.round(tr.changePct ?? 0)}%)`, detail: own ? `${rising} ${OWN_PAGE_NOTE}` : rising, action: own ? improveOwn(own, tr.keyword) : { label: 'Write a page', mode: 'keyword', prefill: { keyword: tr.keyword } }, ...(own ? {} : (() => { const a = ladderFor(tr.keyword); return a ? { secondary: a } : {}; })()) });
  }

  // ---------- rankings ----------
  // CR26 (INV_B #17): a rung our content log shows published (its ladder row not updated yet, or published at a copy address) is not the next rung
  const publishedRung = (ladderId: string, kw: string) => x.content.items.some((c) => isLive(c) && (!c.ladderId || c.ladderId === ladderId) && LRU.sameSearch(c.keyword, kw, site.country ?? ''));
  for (const l of x.rankings.ladders) {
    // TR28-B (H6 / L1): the page's state as the Pipeline reads it (the row's own status when it could not be read); a main page is "Main page"
    const stOf = (r: (typeof l.rungs)[number]) => r.state ?? r.status;
    const next = l.rungs.find((r) => stOf(r) === 'planned' && !publishedRung(l.ladderId, r.keyword));
    const lastDone = [...l.rungs].reverse().find((r) => stOf(r) !== 'planned');
    if (next && lastDone)
      add({ id: `rank:next:${l.ladderId}`, category: 'rankings', priority: 'medium', title: `Next ${next.rung >= 4 ? 'page' : 'rung'} of "${l.headKeyword}": ${next.keyword}`, detail: `${ladderStepName(next.rung)} of the ladder (${next.pageType || 'page'}). Each published page adds internal links and topical authority for the head term. The pipeline writes it with the ladder's links and marks it, so the weekly pages move on.`, evidence: `${l.live ?? l.published} of ${l.pages} pages published`, action: { label: 'Open the ladder', page: `pipeline/ladders/${l.ladderId}` } });
  }
  // RANK PROTECTION C1.3 (2026-12-15): a drop is a card only when it is CONFIRMED (two readings in a row past the line of the reading before
  // them, the whole results page not rewritten in between: rank-move.ts confirmedDropOf). Before, one reading of 0 or 5+ places down was a
  // "dropped" card with "Refresh the page" (techand.ai "ms 365 erp", a measurement artefact, 2026-12-14).
  // RP fix-app2 (REVIEW_SEO H1): with Search Console's own figure for the search, as the engine's tracker passes it (the rankings' own, else
  // the website's Search Console rows): when Google holds the page inside the line, it is no drop here either
  const googleOfKw = (k: (typeof x.rankings.keywords)[number]) => (k.google !== undefined ? k.google : googleFigureOf(x.search.queries, k.keyword));
  const dropsConfirmed = x.rankings.keywords.map((k) => ({ k, c: confirmedDropOf(k.history, { google: googleOfKw(k) }) })).filter(({ c }) => c.drop);
  for (const { k, c } of dropsConfirmed.slice(0, 3)) {
    if (settleGate(k.url, `refresh the page for "${k.keyword}"`, k.latestPosition) !== 'go') continue;   // CR26: a fall right after a change waits
    const seen = c.latest === 0 ? 'not in the top 50 in the last two checks' : `#${c.previous} and #${c.latest} in the last two checks`;
    add({ id: `rank:drop:${k.keyword}`, category: 'rankings', priority: 'medium', title: `"${k.keyword}" dropped`, detail: `Two checks in a row found it lower than where it held: ${dropBaselineWords(c)}. Check the ranking page and what moved above it.`, evidence: `#${c.baseline} before, then ${seen}`, action: { label: 'Refresh the page', mode: 'keyword', prefill: { keyword: k.keyword, ...(k.url && urlOnHost(k.url, site.domain) ? { existingPageUrl: k.url } : {}) } } });
  }

  // ---------- keyword intelligence (On websites only: kiForRecs is null for Off and Trial) ----------
  // LT-A4: its quick-wins card states the Overview's "close to page one" count (shared closeToPageOneCount), not the research table's
  for (const { rec, score } of kiRecommendations(x.ki, closeToPageOneCount(x.search))) add(rec, score);

  // RANK PROTECTION A2 (C9.5): a held search or page gets no parallel advice (its decision card on the Pipeline is the one place to act);
  // off and shadow: rankHeld is null and nothing is removed
  const HELD_PREFIX = ['rank:drop:', 'search:drop:', 'search:striking:'];
  const shown = x.rankHeld
    ? out.filter((r) => {
        // L10: the ladder's "Next page" waits while its main keyword's fall is undecided (the cadence holds every pick of that ladder, C8.3)
        if (r.id.startsWith('rank:next:')) return !x.rankHeld!.ladders.has(r.id.slice('rank:next:'.length));
        const p = HELD_PREFIX.find((h) => r.id.startsWith(h));
        if (!p) return true;
        const pre = r.action?.prefill;
        return !rankSuppressed(x.rankHeld, { keyword: r.id.slice(p.length), url: pre?.existingPageUrl });
      })
    : out;
  // One queue: blocking setup first, then by impact x confidence / effort, then the items nothing measured yet (`queue.ts`).
  return rankQueue(shown, x);
}

/**
 * CR17-H (client report 2026-11-17, Q4 + F1): the last pass every list goes through, so the Recommendations page, the Overview, the Pipeline
 * and the issue trackers read one list.
 * 1. Pages Google has not put in search are ONE card when Index coverage runs (it owns indexing): the weekly report's "Request indexing for
 *    <page>", the audit's "A large share of important pages is not indexed" and "Ask Google to read these pages again" were three asks in
 *    three wordings for the same pages (`foldNotIndexed`).
 * 2. Each item gets its family rule (why, how with its guide, how we check it) and its badge from the queue score, capped by how sure we are;
 *    a measure that is not a task (AI names you in N%, spammy links) leaves the list for its page's KPI (`withRule`).
 * 3. Every client-facing string goes through the one client-copy guard (`clientText`).
 * 4. One card per issue (a page, an AI question, a link, a search): the others become "Also reported by" (`foldByIssue`).
 */
export function finishQueue(out: readonly Recommendation[], x: Pick<SiteBundle, 'indexing' | 'technical'>): Recommendation[] {
  return foldByIssue(rankQueue(out, x)).slice(0, 60);
}

/** Steps 1 to 3 of finishQueue: the queue in order with rules and issues, not folded yet (bounded: at most 150 items). */
export function rankQueue(out: readonly Recommendation[], x: Pick<SiteBundle, 'indexing' | 'technical'>): Recommendation[] {
  const folded = foldNotIndexed(out, x);
  const ruled = folded.map(withRule).filter((r): r is Recommendation => !!r).map(cleanCopy);
  return queueOrder(ruled).slice(0, 150);
}

/**
 * FX-SERVER (review R3 L3): the id of an item from a weekly report, stable across weeks. With its search: the search (as always, so tickets
 * and states made from it keep their key). Without one: the page it is about, else its wording with the numbers taken out ("3 pages" next
 * week is "4 pages"), so a new wording of the same item does not start a new row, and a dismissal sticks.
 */
export function engineRecId(a: { source: string; type: string; keyword?: string | null; url?: string | null; action: string }): string {
  if (a.keyword) return `engine:${a.source}:${a.type}:${a.keyword}`;
  const page = a.url ? pageKey(a.url) : '';
  if (page) return `engine:${a.source}:${a.type}:page:${page}`;
  return `engine:${a.source}:${a.type}:${a.action.toLowerCase().replace(/\d+([.,]\d+)?/g, '#').replace(/\s+/g, ' ').trim().slice(0, 60)}`;
}

/** Every string a client reads on a card, through the client-copy guard (shared/src/client-copy.ts). */
function cleanCopy(r: Recommendation): Recommendation {
  return {
    ...r,
    title: clientText(r.title) || r.title,
    detail: clientText(r.detail),
    ...(r.evidence ? { evidence: clientText(r.evidence) } : {}),
  };
}

/** The members of the one "not in Google yet" card: the weekly report's index action per page, the audit's indexing finding, ask-Google. */
const isNotIndexedAsk = (r: Recommendation, findings: SiteBundle['technical']['findings']): boolean =>
  /^engine:[a-z_]+:index:/.test(r.id) || r.id === 'ix:ask_google' || (r.id.startsWith('tech:') && isIndexFinding(findings.find((f) => `tech:${f.key}` === r.id) ?? { key: r.id.slice(5) }));

/**
 * CR17-H (Q1 + Q4): with Index coverage running for the website, every "this page is not in Google" ask becomes one card that opens the
 * Indexing page, where each page has Google's own reason and the one next step. Nothing is folded while Index coverage is off or has not
 * run (the weekly report's and the audit's items then stay, as before). The card lists the pages it covers (`subjects`), which is what
 * its check reads: it is resolved when the daily index check finds them in Google.
 * Adapter (package C, Index coverage): `notIndexedCard` may be replaced by `setNotIndexedCard` with Index coverage's own summary.
 */
export function foldNotIndexed(out: readonly Recommendation[], x: Pick<SiteBundle, 'indexing' | 'technical'>): Recommendation[] {
  const ix = x.indexing;
  if (!ix || !indexingSupersedesAudit(ix)) return [...out];   // CR17-C: Index coverage owns indexing asks once it has a reading
  const members = out.filter((r) => isNotIndexedAsk(r, x.technical.findings));
  if (!members.length) return [...out];
  const card = notIndexedCard(members, ix);
  const first = out.findIndex((r) => members.includes(r));
  const rest = out.filter((r) => !members.includes(r));
  return card ? [...rest.slice(0, first), card, ...rest.slice(first)] : rest;
}

/** The pages a member is about (its button's page, the address in its text, the ask-Google list). */
function memberPages(r: Recommendation, ix: IndexingForRecs): string[] {
  if (r.id === 'ix:ask_google') return ix.askGoogle.map((p) => p.url);
  const own = r.action?.href ?? (r.action?.prefill?.existingPageUrl as string | undefined) ?? '';
  const inText = [r.title, r.detail, r.evidence ?? ''].join(' ').match(/https?:\/\/[^\s)]+/g) ?? [];
  return [own, ...inText].map((u) => u.replace(/[.,;:]+$/, '')).filter(Boolean);
}

export type NotIndexedCard = (members: readonly Recommendation[], ix: IndexingForRecs) => Recommendation | null;
let notIndexedCardImpl: NotIndexedCard = defaultNotIndexedCard;
/** Index coverage (package C) may hand its own summary card here; the default below builds it from the members. */
export function setNotIndexedCard(fn: NotIndexedCard | null): void {
  notIndexedCardImpl = fn ?? defaultNotIndexedCard;
}
const notIndexedCard: NotIndexedCard = (members, ix) => notIndexedCardImpl(members, ix);

function defaultNotIndexedCard(members: readonly Recommendation[], ix: IndexingForRecs): Recommendation | null {
  const seen = new Map<string, string>();
  for (const m of members) for (const u of memberPages(m, ix)) if (pageKey(u) && !seen.has(pageKey(u))) seen.set(pageKey(u), u);
  // CR1201-IX (client report 2026-12-01, devaicon.com): the pages the members name, through the ONE page rule on Index coverage's newest reading
  // (indexPageVerdicts): a page that is in Google now, an old address that redirects, a page left out on purpose or one the check does not know
  // is never listed; each listed page carries Google's reason. Without the reading (a failed read), only what the other reads show done is
  // dropped and the pages keep their plain line.
  const read = !!ix.pages;
  const complete = read && !!ix.pagesComplete;
  const known: Partial<IndexPageRow>[] = ix.pages ?? (ix.settle ?? []).map((r) => ({ url: r.url, state: r.state, action: r.action ?? '', improved_to: r.improved_to ?? '' }) as Partial<IndexPageRow>);
  const verdicts = indexPageVerdicts(known, [...seen.values()], { complete });
  // review L6: a page with no reading of ours stays (not checked by the daily check yet); only a reading in Google, redirecting or left out on
  // purpose takes a page off
  const out = verdicts.filter((v) => (read ? indexStillOut(v) : v.status !== 'in_google' && v.status !== 'left_out' && v.status !== 'moved'));
  if (!out.length) return null;
  const pages = out.map((v) => v.url);
  const askSet = new Set(pages.map(pageKey));
  const ask = ix.askGoogle.filter((p) => askSet.has(pageKey(p.url))).length;
  const sources = [...new Set(members.map((m) => recSourceOf(m.id)))];
  const line = (v: (typeof out)[number]) => (read ? v.line : v.path);
  const n = pages.length;
  return {
    id: 'ix:not_indexed',
    category: 'technical',
    priority: 'medium',
    title: n === 1 ? 'A page of yours is not in Google yet' : `${n} of your pages are not in Google yet`,
    detail: [
      'The daily index check reads Google\'s own view of each page and the Indexing page gives each one its next step.',
      'A new page Google has not visited needs a link from a page that is already in Google, and time: rewriting it does not help a page Google has not read.',
      'A page Google read and left out is improved at its own address.',
      ask ? `For ${ask === 1 ? 'one page' : `${ask} pages`}, asking Google to read ${ask === 1 ? 'it' : 'them'} again in Search Console is the right next step.` : '',
    ].filter(Boolean).join(' '),
    evidence: out.slice(0, 5).map(line).join(' · ') + (n > 5 ? ` and ${n - 5} more` : ''),
    action: { label: 'See the pages', page: indexPagesLink(pages) },
    ...(ask ? { guideVars: { pageUrl: ix.askGoogle.find((p) => askSet.has(pageKey(p.url)))!.url } } : {}),
    subjects: pages,
    alsoFrom: sources.filter((s) => s !== 'Index coverage'),
    score: scoreOf(ruleScoreFor('ix:not_indexed')!),
  };
}

/**
 * Index coverage (2026-10-29): one recommendation per cause (`ix:<action>:<cause>`), each opening the Indexing page.
 * - A cause only the client can fix is its step on the website (`taskKey`): listed while the step is to do, and NOT listed when an audit
 *   finding already asks for the same fix (its `tech:*` item stays the one ask; matched on the finding's key, never on any word of a
 *   title, A24). The sitemap step (Search Console has no sitemap, or reports errors) is one too.
 * - Pages where a manual "Request indexing" in Search Console is the right next step (the engine marks at most 5): one recommendation
 *   with the guide, never automated (FIX_CONTRACT, X8).
 * - Pages Google read and left out get "Improve this page" (the Write-a-page form with the page's address: the click is the approval,
 *   normal credits); none while a Google core or spam update is rolling out.
 * - Nothing when the check is switched off or has not run.
 */
export function indexingRecommendations(
  ix: IndexingForRecs | null | undefined,
  tasks: readonly SiteTask[] | undefined,
  out: readonly Recommendation[],
  add: (r: Recommendation, score?: ScoreInput) => void,
  /** CR26 fix round (REVIEW_APP M4): the settle rule of the queue ('go' = the page may be improved now); absent = every page may */
  settleGate: (url: string, was: string) => 'go' | 'skip' | 'held' = () => 'go',
): void {
  if (!ix || !ix.on || !ix.runAt) return;
  const findingKeys = out.filter((r) => r.id.startsWith('tech:')).map((r) => r.id.slice('tech:'.length));
  for (const t of (tasks ?? []).filter((t) => t.kind === 'indexing' && t.state === 'todo')) {
    if (t.key === INDEXING_SITEMAP_KEY) {
      add({ id: 'ix:site_fix:sitemap', taskKey: t.key, category: 'technical', priority: 'medium', title: t.title, detail: t.detail, action: { label: 'See the step', page: 'pipeline' }, guideVars: t.guideVars });
      continue;
    }
    // wave 3 (DESIGN_WAVE3 §3.3): the sitemap without usable dates is one step too
    if (t.key === INDEXING_SITEMAP_DATES_KEY) {
      add({ id: 'ix:site_fix:sitemap_dates', taskKey: t.key, category: 'technical', priority: 'low', title: t.title, detail: t.detail, action: { label: 'See the step', page: 'pipeline' }, guideVars: t.guideVars });
      continue;
    }
    const cause = indexingCauseOfKey(t.key);
    if (!cause) continue;
    if (findingKeys.some((k) => findingAsksSameFix(cause, k))) continue;
    add({
      id: `ix:site_fix:${cause}`,
      taskKey: t.key,
      category: 'technical',
      priority: t.severity === 'warning' ? 'high' : 'medium',
      title: t.title,
      detail: INDEX_CAUSE_INFO[cause].meaning,
      evidence: t.values.map((v) => indexPath(v.value)).slice(0, 3).join(' · ') || undefined,
      action: { label: 'See the pages', page: 'indexing' },
      guideVars: t.guideVars,
    });
  }
  // wave 2 (DESIGN_WAVE2 §3.2): pages that need a link from another page of the website are one step with its own check
  for (const t of (tasks ?? []).filter((t) => t.kind === 'index_links' && t.state === 'todo'))
    add({
      id: 'ix:links',
      taskKey: t.key,
      category: 'technical',
      priority: 'medium',
      title: t.title,
      detail: t.detail,
      evidence: t.values.map((v) => indexPath(v.value)).slice(0, 3).join(' · ') || undefined,
      action: { label: 'See the step', page: 'pipeline' },
      guideVars: t.guideVars,
    });
  // 2026-11-05: an improved version that went live at another address while the old one still opens: one step (a permanent redirect)
  for (const t of (tasks ?? []).filter((t) => t.kind === 'index_merge' && t.state === 'todo'))
    add({
      id: 'ix:merge',
      taskKey: t.key,
      category: 'technical',
      priority: 'high',
      title: t.title,
      detail: t.detail,
      evidence: t.values.map((v) => indexPath(v.value)).slice(0, 3).join(' · ') || undefined,
      action: { label: 'See the step', page: 'pipeline' },
      guideVars: t.guideVars,
    });
  if (ix.askGoogle.length) {
    const n = ix.askGoogle.length;
    add({
      id: 'ix:ask_google',
      category: 'technical',
      priority: 'low',
      title: `Ask Google to read ${n === 1 ? 'this page' : `these ${n} pages`} again`,
      detail: 'Search Console lets you ask Google to read a page again, a few pages a day. For these pages it is the right next step: new pages of yours that are not in search yet, pages you fixed, and important pages Google has not read. You do it in Search Console; we never do it for you, and Google still decides.',
      evidence: ix.askGoogle.map((p) => indexPath(p.url)).slice(0, 5).join(' · '),
      action: { label: 'See the pages', page: 'indexing' },
      guideVars: { pageUrl: ix.askGoogle[0].url },
    });
  }
  for (const o of ix.other) {
    const info = INDEX_CAUSE_INFO[o.cause];
    const pages = `${o.total} page${o.total === 1 ? '' : 's'}`;
    if (o.action === 'quality') {
      // a Google update is rolling out: nothing is rewritten until it is over (Google's own advice; RESEARCH.md §F)
      if (ix.freeze.on) continue;
      // REVIEW_APP M4: "Improve this page" (a paid run) is offered for the first page that is not settling; a page we published or improved
      // lately that Google has read and left out (common in its first weeks) gets the wait card instead
      const top = ix.quality.find((p) => settleGate(p.url, `improve ${indexPath(p.url)} so Google puts it in search`) === 'go');
      add({
        id: `ix:quality:${o.cause}`,
        category: 'content',
        priority: 'medium',
        title: `Google read ${pages} and left ${o.total === 1 ? 'it' : 'them'} out of search`,
        detail: `${info.meaning} Improve one page at a time: we rewrite the page you choose, and nothing changes on your website until you publish it.`,
        evidence: top ? `Start with ${indexPath(top.url)}${top.impressions28d ? ` (${top.impressions28d} impressions in 28 days)` : ''}` : undefined,
        action: top
          ? { label: 'Improve this page', mode: 'keyword', prefill: { keyword: improveKeywordOf(top.title, top.url), existingPageUrl: top.url } }
          : { label: 'See the pages', page: 'indexing' },
        ...(top ? { secondary: { label: 'See all pages', page: 'indexing' } } : {}),
      });
      continue;
    }
    add({
      id: `ix:${o.action}:${o.cause}`,
      category: 'technical',
      priority: o.action === 'duplicate' ? 'medium' : 'low',
      title: `${info.label}: ${pages}`,
      detail: `${info.meaning} ${info.youDo}`,
      action: { label: 'See the pages', page: 'indexing' },
    });
  }
}

// ---------------- overview ----------------

/**
 * B2 (pre-launch run 2026-10-21): the Overview's content counts, read the way the Content page reads them. Live = reported published or
 * found live (a `published_url`); a draft that failed its quality check (`not_ready`, R111) needs a fix and is never "waiting to publish".
 * Every written page is in exactly one of the three.
 */
export function overviewContentCounts(items: readonly Pick<ContentItem, 'status' | 'publishedUrl'>[], extra: { pagesPerWeek: number; caseStudies: number }): OverviewData['content'] {
  const live = (c: Pick<ContentItem, 'status' | 'publishedUrl'>) => c.status === 'published' || !!c.publishedUrl;
  const fix = items.filter((c) => !live(c) && c.status === 'not_ready').length;
  const published = items.filter(live).length;
  return { started: items.length, published, pendingPublish: items.length - published - fix, needsFix: fix, ...extra };
}

/** The Overview's "Latest reports": results only (no "Coming up" plan), the six newest. */
export const overviewReports = <R extends { stage: string }>(reports: readonly R[], limit = 6): R[] => reports.filter((r) => r.stage !== 'cycle_preview').slice(0, limit);

export async function overviewData(org: OrgRow, site: SiteRow): Promise<OverviewData> {
  const [x, recent, tasks] = await Promise.all([
    loadBundle(org, site),
    reportsList(org.id, { siteId: site.id, limit: 12 }),
    // site tasks: the Overview's top recommendations agree with the Recommendations page (undefined when they cannot be read)
    site.verifiedAt ? import('./siteTasks').then((m) => m.siteTasksOf(org, site)).catch(() => undefined) : Promise.resolve(undefined),
  ]);
  // B13 (pre-launch run 2026-10-21): the "Coming up" plan is the Pipeline's preview of the next run, not a result: it filled the top of
  // "Latest reports" twice a week. It stays under Reports and on the Pipeline.
  const reports = overviewReports(recent);
  const snap = x.search.snapshot;
  const m = x.search.metrics;
  const lastMetrics = m[m.length - 1] ?? null;
  const audits = x.technical.audits;
  const aiRuns = x.ai.runs;
  const bl = x.backlinks.snapshots;

  // the weekly metrics table may be empty while weekly reports exist: fall back to the report's daily series
  const series = m.length
    ? m.map((p) => ({ periodEnd: p.periodEnd, clicks: p.clicks, impressions: p.impressions, position: p.position, sessions: p.sessions }))
    : (snap?.gsc.daily ?? []).map((d) => ({ periodEnd: d.date, clicks: d.clicks, impressions: d.impressions, position: d.position, sessions: 0 }));

  const latest =
    lastMetrics ??
    (snap?.gsc.current
      ? {
          periodStart: snap.period?.current.start ?? '',
          periodEnd: snap.period?.current.end ?? '',
          checkedAt: snap.receivedAt,
          gscConnected: snap.gsc.connected,
          ga4Connected: snap.ga4.connected,
          clicks: snap.gsc.current.clicks,
          impressions: snap.gsc.current.impressions,
          ctr: snap.gsc.current.ctr,
          position: snap.gsc.current.position,
          prevClicks: snap.gsc.previous?.clicks ?? 0,
          prevImpressions: snap.gsc.previous?.impressions ?? 0,
          prevCtr: snap.gsc.previous?.ctr ?? 0,
          prevPosition: snap.gsc.previous?.position ?? 0,
          yoyClicks: 0,
          yoyImpressions: 0,
          sessions: snap.ga4.organic?.sessions ?? 0,
          engagedSessions: snap.ga4.organic?.engaged ?? 0,
          keyEvents: snap.ga4.organic?.keyEvents ?? 0,
          prevSessions: snap.ga4.organicPrev?.sessions ?? 0,
          prevEngagedSessions: snap.ga4.organicPrev?.engaged ?? 0,
          prevKeyEvents: snap.ga4.organicPrev?.keyEvents ?? 0,
          organicShare: snap.ga4.organicShare ?? 0,
          queries: x.search.queries.filter((q) => q.periodEnd === x.search.periods[0]).length,
          striking: closeToPageOneCount(x.search),   // TR28-A (M2), LT-A4: the one count the Recommendations card states too
          alerts: [],
        }
      : null);

  // a free-sources-only check (v4.10, mode 'free') has no DataForSEO figures: the overview shows the latest check that used DataForSEO
  const lastBl = [...bl].reverse().find((b) => b.mode !== 'free') ?? bl[bl.length - 1] ?? null;
  const ga4 = ga4Now(snap, x.settings.tracking);
  // CR17-H (Q4): the Overview's top recommendations are the To do tab's (a dismissed, resolved or waiting item leaves both at once)
  const todo = await import('./recommendationStates').then((m) => m.todoRecommendations(org, site, x, tasks, recommendQueue(site, x, tasks)));
  return {
    site: { domain: site.domain, trackingStatus: site.trackingStatus, verified: !!site.verifiedAt },
    // 2026-10-28: what the weekly cycle runs on its own (the checklist offers it as scheduled, not as a manual run) and GA4 by the shared rule
    autopilot: autopilotRuns({ verified: !!site.verifiedAt, trackingStatus: site.trackingStatus }, x.settings.monitors),
    ga4: { connected: ga4.connected, awaitingReport: ga4.awaitingReport },
    // G12 / G29: the overview chart carries the same event marks and the same lineage as the search page (computed once, in searchData)
    search: { latest, series, seriesKind: m.length ? 'weekly' : 'daily', annotations: x.search.annotations, lineage: x.search.lineage },
    // R66: one score scale per line, the series holds the latest audit's own report type only (a full report weighs other findings)
    health: { latest: audits[audits.length - 1] ?? null, series: audits.filter((a) => a.reportType === audits[audits.length - 1]?.reportType).map((a) => ({ auditedAt: a.auditedAt, healthScore: a.healthScore })) },
    ai: { latest: aiRuns[aiRuns.length - 1] ?? null, series: aiRuns.map((r) => ({ checkedAt: r.checkedAt, mentionRate: r.mentionRate, citationRate: r.citationRate, shareOfVoice: r.shareOfVoice })) },
    backlinks: {
      latest: lastBl,
      series: x.backlinks.latest?.timeseries.length
        ? x.backlinks.latest.timeseries.map((t) => ({ month: t.month, referringDomains: t.referringDomains, backlinks: t.backlinks }))
        : bl.map((b) => ({ month: b.checkedAt.slice(0, 7), referringDomains: b.referringDomains, backlinks: b.backlinks })),
    },
    rankings: overviewRankingsOf(x.rankings),   // TR28-A (H4 / H14 / L5): the one board of positions
    content: overviewContentCounts(x.content.items, {
      pagesPerWeek: x.content.cadence?.pagesPerWeek ?? 0,
      caseStudies: x.content.caseStudies.length,
    }),
    alerts: { open: openAlertCount(x.alerts.alerts), checkinDue: x.alerts.checkinDue },   // CR17-D: not resolved, not seen, not an Info notice
    recommendations: todo.slice(0, 6),
    // TR28-A (H3): the Overview said "6+ recommendations" (it only knew its top 6) while Recommendations listed 27: it says the count now
    recommendationsTotal: todo.length,
    recommendationsHigh: todo.filter((r) => r.priority === 'high').length,
    reports,
  };
}

/** An engine action whose run writes a page for an AI question (a keyword run that carries the question's AI target). */
function aiQuestionBody(body: Record<string, unknown> | null): boolean {
  if (!body || String(body.mode ?? '') !== 'keyword') return false;
  const t = (body.ai_target ?? body.aiTarget) as { question?: unknown } | undefined;
  return !!(t && typeof t === 'object' && String(t.question ?? '').trim());
}

/** A recommendation title of at most `max` characters, cut at a word and never with an ellipsis (copy rule). */
export function cutTitle(t: string, max = 140): string {
  const v = String(t ?? '').trim();
  if (v.length <= max) return v;
  const cut = v.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[\s,;:.-]+$/, '');
  // a quoted question cut inside its quotes keeps its closing quote
  return (cut.match(/"/g) ?? []).length % 2 ? `${cut}"` : cut;
}

/**
 * TR28-A (tester report 2026-11-28, H4 / H14 / L5): the Overview's rankings card from the one board of positions (shared rankBoardOf, built
 * in rankingsData): the count is the tracked keywords, the bands count each search once with its freshest reading, and the movers are the
 * moves of the latest weekly check only. Before, the card counted every rung and own keyword (stopped, merged and duplicates too) and listed
 * a keyword whose last check was a month old as this week's mover.
 */
export function overviewRankingsOf(r: Pick<RankingsData, 'ladders' | 'keywords' | 'tracked' | 'board'>): OverviewData['rankings'] {
  const b = r.board ?? rankBoardOf({ own: r.keywords.map((k) => k.keyword), sources: rankSourcesOf(r) });
  return {
    ladders: r.ladders.length,
    keywords: b.total,
    top3: b.top3,
    top10: b.top10,
    top50: b.top50,
    out: b.buckets.out,
    unknown: b.buckets.unknown,
    movers: b.movers.slice(0, 6).map((m) => ({ keyword: m.keyword, from: m.previous, to: m.latest, label: m.move.label })),
  };
}
