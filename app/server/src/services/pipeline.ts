import {
  AUTOMATIONS,
  SP,
  formatPercent,
  HOLD_THRESHOLD,
  holdTitle,
  normKeyword,
  ownedPagesOf,
  ATTACHABLE_RUNG,
  rungReason,
  AI_PROMPTS_DEFAULT,
  aiPulseQuestions,
  estimateAiPanelCost,
  nextScheduledRun,
  skipsCycleDay,
  // G12 / G29 (2026-10-13, FIX_PLAN): the ladder's chart marks, its page-change readings and the lineage of its numbers
  buildAnnotations,
  pageChangeTests,
  CHANGE_TEST_METHOD,
  lineage,
  lineagePeriod,
  lineageSample,
  lineageUnknown,
  n8nSiteId,
  cycleKey,
  estimateRunCost,
  upcomingCycles,
  type CycleJobRow,
  type CycleOccurrence,
  type CycleRow,
  type PipelineAutopilot,
  type SkipRow,
  type AuditPoint,
  type Lineage,
  type PagePeriodPoint,
  type AutomationId,
  type AutopilotRowId,
  type MonitorsRow,
  type AutomationStatus,
  type CycleIntent,
  type AiTargetRow,
  type PageWatchRow,
  type ContentLogRow,
  type DetectedPage,
  type LadderCard,
  type LadderDetail,
  type LadderRow,
  type LadderSettingsRow,
  type ModeId,
  type NeedsYouItem,
  type PipelineData,
  type PipelineStage,
  type QueryRow,
  type QueueItem,
  type RankHistoryRow,
  type Report,
  type SitePageRow,
  type ThisWeekItem,
  type TrendRow,
  contentReadiness,
  READINESS_REASON,
  healthLabelFor,
  technicalGrade,
  closeToPageOneCount,
} from '@seo/shared';
import { aiEnginesSummary, aiPanelQuestions } from '@seo/shared';   // TR28-E (M27 / L9): the one engine count
import { config } from '../config';
import { db } from '../db';
import { creditUsage, monthStartUtc, siteAutopilotRows, siteCreditForecast } from './billing';
import { creditsOfUsd, settingsRow, wholeCreditsOfUsd } from './admin/settings';
import type { OrgRow, SiteRow } from '../db/schema';
import { customerError } from '../lib/customerError';
import { notFound } from '../lib/errors';
import { executions, rows as n8nRows, siteRows, type ExecutionSummary } from '../n8n/client';
import { aiQuotaOf, chosenLadderWriting, competitorsOf, declaredServicesOf, levelOf, navPagesOf, servicesOf, type CadenceSiteRow } from './cadence';
import { skipsOf } from './comingUp';
import { contentCycleNote, cycleIntentOf, loadCycleRows, siteCycleView } from './cycles';
import { nextAiCheckOf, trackingStateOf } from './aiSchedule';
import { engineCostTable } from './engineCost';
import { autopilotNeedsYou, nudgeDue } from './autopilot';
import { schema } from '../db';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { scheduleState } from './delivery';
import { annotatePublishNeeds } from './cms/service';
import { CADENCE, simulateCadence, type CadenceWeek } from './cadence';
import { rankHoldRowsFor } from './rankHold';
import { ladderRankStates, lookAfterLadders, rankFallNeedsYou, rankProtectState } from './rankProtect';
import { clickNeedsYou } from './clickCards';
import { profileNeedsYou } from './readiness';
import { aiPanelNeedsYou } from '@seo/shared';
import { backlinkFigures, openProspectCount } from '@seo/shared';   // TR28-G M29
import { buildLadders, draftQa, failedPageRow, failedPageRequests, noPageRow, ladderAppSources, ladderNeedsYou, ladderReports, sortNeedsYou, type LadderBuild, type LadderSchedule, type SiteRun, type WaitingPage } from './ladders';
import { loadBundle, overviewRankingsOf, recommendQueue, type SiteBundle } from './recommendations';
import { todoRecommendations } from './recommendationStates';
import { siteTasksOf } from './siteTasks';
import { kiForRecs, kiNeedsYou } from './kiData';   // KI (2026-11-08, A1): its Needs-you items, On websites only
import type { SiteTask } from '@seo/shared';
import { aiDecisionInputs, ga4Now, gscNow, targetStat } from './data';
import { latestReport, monthSpend, reportsList } from './runs';

// The pipeline of one website: every automation the engine runs for it (in the website's own weekly cycle since 2026-10-19, the daily
// AI pulse and page watch on the engine's clock), whether it is on, when it runs next, what it did last, and the pages the Content
// Cadence will write next, computed with the cadence's own rules by the mirror in cadence.ts (v5/code/Cadence_Plan.js, keyword-first):
// the keyword ladders the client chose in priority order (Auto, active, at most N at a time, the main page after its support), then what
// the website's autopilot level writes on its own; suggestions with their price for everything else; nothing before the first keyword
// at levels 1 and 2; nothing while too many pages wait to be published; nothing written in the last 90 days, no brand queries.

const norm = normKeyword;

/** A waiting page as the Pipeline returns it; R111 adds whether its draft failed the quality check (and why). */
export type WaitingEntry = PipelineData['queue']['waiting'][number];

/** the content-log statuses of a page written and not published (the engine's WAITS) */
const WAITING_STATUSES = new Set(['written', 'not_ready']);

// W06-B / 2026-11-05: the no-page rule lives in ladders.ts (noPageRow), one rule for every path; re-exported for older callers
export { failedPageRow, failedPageRequests } from './ladders';

/**
 * Pages written and not published (the content log; every age), oldest first.
 * R111 (2026-10-16): a row the engine marked `not_ready` (its last quality round failed) still waits, the pile-up guard counts
 * it, but carries `needsFix` and the QA reasons, so nothing downstream offers to publish it.
 */
export function waitingPages(logs: ContentLogRow[], now = Date.now(), failedRequests?: ReadonlySet<string>): WaitingEntry[] {
  // W05-B (2026-10-30, BEFORE_AFTER "Holds"): a keyword held for the client's OK wrote nothing, so it never waits to be published, and a
  // keyword counts once (its held row and the row of the page "Write it anyway" then wrote were listed twice: "5 pages are already waiting")
  // W06-B: nor does a page run that failed
  // S1-05 (prod review 2026-11-12): only a page that was written waits (`written`, or `not_ready`: written, its last quality round failed),
  // as the engine counts it (v5/code/_waiting.js WAITS, cadence.ts waitingOf). A `started` row is a page being written, or (after
  // PAGE_IN_FLIGHT_HOURS) one that never finished: three cancelled cadence runs read as "3 pages to publish" and fed the pile-up warning.
  const live = logs.filter((l) => WAITING_STATUSES.has(l.status) && !l.published_url && !noPageRow(l, failedRequests, now));
  const newest = new Map<string, ContentLogRow>();
  for (const [i, l] of live.entries()) {
    const k = norm(l.keyword || '') || `#${i}`;
    const cur = newest.get(k);
    if (!cur || String(l.started_at || '') > String(cur.started_at || '')) newest.set(k, l);
  }
  return [...newest.values()]
    .map((l) => {
      const qa = draftQa([l]);
      return {
        keyword: l.keyword,
        startedAt: l.started_at,
        days: Math.max(0, Math.round((now - Date.parse(l.started_at || new Date(now).toISOString())) / 864e5)),
        ...(qa.needsFix ? { needsFix: true, reasons: qa.reasons } : {}),
      };
    })
    .sort((a, b) => b.days - a.days);
}

/** R111: the Publish step of the growth loop, drafts that failed their quality check are "needs a fix", never "to publish". */
export function publishStage(waiting: WaitingEntry[], publishedCount: number): PipelineStage {
  const ready = waiting.filter((w) => !w.needsFix);
  const fix = waiting.filter((w) => w.needsFix);
  const headline = [ready.length ? `${plural(ready.length, 'page')} to publish` : '', fix.length ? `${fix.length} need${fix.length === 1 ? 's' : ''} a fix` : ''].filter(Boolean).join(' · ');
  return {
    id: 'publish',
    title: 'Publish',
    state: fix.length || ready.some((w) => w.days >= 7) ? 'attention' : ready.length ? 'active' : publishedCount ? 'done' : 'waiting',
    headline: headline || `${publishedCount} published`,
    detail: !waiting.length
      ? 'Every written page is live'
      : [
          ready.length ? 'Publish them on your site, then report each URL so tracking starts' : '',
          fix.length ? `${fix.map((w) => `"${w.keyword}"`).slice(0, 3).join(', ')} did not pass the quality check: finish ${fix.length === 1 ? 'it' : 'them'} by hand (each bracket ${fix.length === 1 ? 'its' : 'their'} report lists), then publish ${fix.length === 1 ? 'it' : 'them'}` : '',
        ]
          .filter(Boolean)
          .join('. '),
    action: ready.length
      ? { label: 'Report a published URL', mode: 'published' }
      : fix.length
        ? { label: 'See what to edit', page: 'content' }
        : { label: 'Content', page: 'content' },
  };
}

/** The ladders' schedule from the cadence mirror: the pages its coming runs write and what the first run decides. */
export function cadenceSchedule(weeks: CadenceWeek[], on: boolean): Pick<LadderSchedule, 'dated' | 'plan'> {
  const w = weeks[0];
  const nextOf = new Map<string, QueueItem>();
  for (const l of w.ladders) if (l.eligible[0]) nextOf.set(l.id, l.eligible[0]);
  return {
    dated: on ? weeks.flatMap((x) => x.picks.map((item) => ({ item, at: x.at }))) : [],
    plan: { queued: w.queued, awaitingApproval: w.awaitingApproval, nextOf, pileup: on && w.pausedReason === 'pileup', waitingPublish: w.waitingPublish, maxWaiting: w.config.maxWaiting },
  };
}

// ---------- what the schedule is executing right now ----------
// n8n's executions API: schedule-started executions have mode "trigger" (on-demand runs are "integrated" / "webhook" and belong
// to whoever started them). One scheduled execution covers every website. Cached 30 s; n8n not answering means "nothing running".
let runningCache: { at: number; value: PipelineData['running'] } | null = null;

async function scheduledRunning(): Promise<PipelineData['running']> {
  if (runningCache && Date.now() - runningCache.at < 30_000) return runningCache.value;
  const since = Date.now() - 12 * 3600_000;
  const lists = await Promise.all(
    AUTOMATIONS.filter((a) => a.schedule.kind !== 'cycle').map(async (a) => {
      const list = await executions(a.workflow, 'running', 5).catch(() => []);
      const e = list.filter((x) => x.mode === 'trigger' && Date.parse(x.startedAt) >= since).sort((x, y) => y.startedAt.localeCompare(x.startedAt))[0];
      return e ? [{ automation: a.id, startedAt: e.startedAt }] : [];
    }),
  );
  runningCache = { at: Date.now(), value: lists.flat() };
  return runningCache.value;
}

const ACTIVE_RUN = ['submitting', 'accepted', 'running'];

// R104: each schedule's own recent executions (n8n mode "trigger" only is used, in scheduleState), for "last run" and "missed on".
// One scheduled execution covers every website. Cached 5 minutes; a workflow n8n does not answer for is left out (nothing is claimed).
let historyCache: { at: number; value: Record<string, ExecutionSummary[]> } | null = null;

async function scheduledHistory(): Promise<Record<string, ExecutionSummary[]>> {
  if (historyCache && Date.now() - historyCache.at < 5 * 60_000) return historyCache.value;
  const out: Record<string, ExecutionSummary[]> = {};
  await Promise.all(
    [...new Set(AUTOMATIONS.filter((a) => a.schedule.kind !== 'cycle').map((a) => a.workflow))].map(async (wf) => {
      try {
        const [ok, bad] = await Promise.all([executions(wf, 'success', 40), executions(wf, 'error', 20)]);
        out[wf] = [...ok, ...bad];
      } catch {
        /* not known: the automation keeps what the app's own rows say */
      }
    }),
  );
  historyCache = { at: Date.now(), value: out };
  return out;
}

/**
 * R104: the Pipeline's "last run" is the schedule's own last fire, with its real time; a result that came from an on-demand or test run
 * is named as one, and a due time with no fire is "missed on <date>", instead of the newest row of any origin under a "next run
 * Monday" as if the schedule worked. Without the engine's history the automation is left as the app's own rows describe it.
 */
export function withScheduleTruth(list: AutomationStatus[], history: Record<string, ExecutionSummary[]>, tz: string, now = new Date(), siteSince?: string | null): AutomationStatus[] {
  return list.map((a) => {
    const info = AUTOMATIONS.find((x) => x.id === a.id);
    if (!info) return a;
    // Pre-launch run 2026-10-21 (Low): a website added at 14:08 read "scheduled run missed on 2026-10-21" for a 10:30 pulse it did not
    // exist for. A due time before the website was tracked is not one it missed.
    const st = scheduleState(info, history[info.workflow], tz, now, a.lastRunAt, siteSince ? { [info.workflow]: siteSince } : undefined);
    if (!st.known) return a;
    const on = a.state === 'on';
    const note = on ? st.note : st.onDemandAt ? `last run on demand ${st.onDemandAt.slice(0, 16).replace('T', ' ')} UTC` : '';
    return { ...a, lastRunAt: on ? st.lastScheduledAt : st.onDemandAt ? null : a.lastRunAt, lastResult: [note, a.lastResult].filter(Boolean).join(' · ') || null };
  });
}

/**
 * 2026-10-19: a job of the website's own cycle. Its last run is the last time the job finished in one of the website's cycles
 * (seo_cycle_jobs, `done`), and a job that gave up after its attempts is named; without job rows the app's own rows say what they say.
 */
export function withCycleTruth(list: AutomationStatus[], jobs: CycleJobRow[]): AutomationStatus[] {
  return list.map((a) => {
    const info = AUTOMATIONS.find((x) => x.id === a.id);
    if (!info || info.schedule.kind !== 'cycle' || !jobs.length) return a;
    const job = info.schedule.job;
    const mine = jobs.filter((j) => String(j.job) === job).sort((x, y) => String(y.due_at || y.updated_at).localeCompare(String(x.due_at || x.updated_at)));
    const done = mine.find((j) => j.status === 'done' && j.finished_at);
    const latest = mine[0];
    const note = latest && latest.status === 'gave_up' ? `did not run in the cycle of ${String(latest.due_at || latest.updated_at).slice(0, 10)} after 3 attempts` : '';
    return { ...a, lastRunAt: done?.finished_at || a.lastRunAt, lastResult: [note, a.lastResult].filter(Boolean).join(' · ') || null };
  });
}

/** The jobs of the website's cycle the dispatcher is running right now (starting or running), as the Pipeline's "running" list. */
export function cycleRunning(jobs: CycleJobRow[], currentKey: string): PipelineData['running'] {
  return jobs
    .filter((j) => String(j.cycle_key) === currentKey && (j.status === 'starting' || j.status === 'running') && AUTOMATIONS.some((a) => a.schedule.kind === 'cycle' && a.schedule.job === j.job))
    .map((j) => ({ automation: AUTOMATIONS.find((a) => a.schedule.kind === 'cycle' && a.schedule.job === j.job)!.id, startedAt: String(j.started_at || j.updated_at) }));
}

/**
 * LR28-U (client report 2026-11-28, issue 3: "like all the features are running"): what runs now FOR THIS WEBSITE. A check counts only
 * while it is on here, and one scheduled execution covers every website, so the daily AI pulse running on this website's own cycle day
 * (when it skips this website, Pulse_Plan.js) is not "running now" here. One rule with the schedule (`skipsCycleDay`).
 */
export function runningForSite(running: PipelineData['running'], automations: Pick<AutomationStatus, 'id' | 'state'>[], intent: CycleIntent | null | undefined): PipelineData['running'] {
  return running.filter((r) => {
    if (!automations.some((a) => a.id === r.automation && a.state === 'on')) return false;
    const info = AUTOMATIONS.find((a) => a.id === r.automation);
    const at = Date.parse(r.startedAt);
    return !(info && Number.isFinite(at) && skipsCycleDay(info.schedule, at, intent));
  });
}

/** R104: the pulse's last run is its row's own `checked_at`, never a time made up from the date (it read 06:30 for an 11:11 fire). */
export function pulseLastRun(daily: { date: string; checkedAt?: string }[]): string | null {
  const d = daily[daily.length - 1];
  if (!d) return null;
  return d.checkedAt && !Number.isNaN(Date.parse(d.checkedAt)) ? d.checkedAt : d.date || null;
}

/** This website's runs started in the app and not finished (the last 12 hours; older ones expire). */
export function activeRuns(runs: SiteRun[], now = Date.now()): PipelineData['activeRuns'] {
  return runs
    .filter((r) => ACTIVE_RUN.includes(r.status) && now - Date.parse(r.createdAt) < 12 * 3600_000)
    .slice(0, 20)
    .map((r) => ({ id: r.id, mode: r.mode as ModeId, keyword: r.keyword, createdAt: r.createdAt }));
}

// ---------- Needs you: connections and failed runs (the ladders' part is in ladders.ts) ----------

const plural = (k: number, one: string, many = one + 's') => `${k} ${k === 1 ? one : many}`;

function connectionNeeds(site: SiteRow, x: SiteBundle, status: PipelineData['tracking']['status']): NeedsYouItem[] {
  const out: NeedsYouItem[] = [];
  const page = 'settings/tracking';
  if (status === 'not_started' && site.verifiedAt)
    out.push({
      id: 'connection:tracking',
      kind: 'connection',
      severity: 'warning',
      title: 'Start weekly tracking',
      detail: 'Nothing in the pipeline runs for this website until weekly tracking is on: no rank checks, no weekly pages, no monitors.',
      action: { label: 'Set up tracking', page },
    });
  if (status !== 'active') return out;
  if (x.reportsElsewhere)
    out.push({
      id: 'connection:delivery',
      kind: 'connection',
      severity: 'warning',
      title: 'Send the weekly reports to this app',
      detail: 'The SEO engine tracks this website, but its weekly reports still go to an address set up before this app. Save the tracking settings once and every weekly report lands here.',
      action: { label: 'Open tracking settings', page },
    });
  const snap = x.search.snapshot;
  // the newer of the latest weekly report and the live check on Verification & Google (as Recommendations)
  if (!gscNow(snap, x.settings.tracking).connected)
    out.push({
      id: 'connection:gsc',
      kind: 'connection',
      severity: 'warning',
      title: 'Connect Google Search Console',
      detail: 'Without it the pipeline cannot see clicks, impressions or which of your pages Google shows, and the weekly pages cannot pick searches close to page one.',
      action: { label: 'Connect', page },
    });
  return out;
}

/** Site tasks still to do, as Needs-you items: the button opens the step in "Steps on your website", where it is checked. */
export function siteTaskNeedsYou(tasks: readonly SiteTask[]): NeedsYouItem[] {
  return tasks
    .filter((t) => t.state === 'todo')
    .map((t) => ({
      id: `task:${t.key}`,
      kind: 'site_task' as const,
      severity: t.severity,
      title: t.reopened ? `${t.title} (needed again)` : t.title,
      detail: t.reopened && t.lastCheck ? `${t.detail} It was done before, but the latest check says: ${t.lastCheck.message}` : t.detail,
      action: { label: 'Open the step', page: 'pipeline' },
      guideVars: t.guideVars,
    }));
}

/**
 * Ladder plans of the last 7 days that planned nothing (`planned: false`: the main keyword is another ladder's, or not realistic for
 * the website): the "New keyword ladder" flow ends on the Pipeline, where such a ladder would otherwise just never appear. Not when
 * a later plan for the same keyword was planned.
 */
export function refusedPlans(reports: Pick<Report, 'id' | 'runId' | 'stage' | 'summary' | 'receivedAt'>[], now = Date.now()): NeedsYouItem[] {
  const out: NeedsYouItem[] = [];
  const seen = new Set<string>();
  for (const r of [...reports].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))) {
    if (r.stage !== 'ladder_plan' || now - Date.parse(r.receivedAt) > 7 * 864e5) continue;
    const head = typeof r.summary.head === 'string' ? r.summary.head : '';
    const key = normKeyword(head);
    if (seen.has(key)) continue;
    seen.add(key);
    const why = r.summary.refused;
    if (!why) continue;
    out.push({
      id: `refused:${r.id}`,
      kind: 'failed',
      severity: 'info',
      title: `"${head}" was not planned`,
      detail:
        why === 'duplicate'
          ? 'You already have a keyword ladder for this search: one search needs one page, so no second ladder was made. Continue the existing one.'
          : 'It is not realistic for your website (people searching it look for one particular company or website). The plan lists easier keywords to check instead.',
      action: { label: 'See why', runId: r.runId ?? undefined },
    });
  }
  return out.filter((x) => x.action?.runId).slice(0, 3);
}

/**
 * W0-D (page-quality 2026-10-29): the pages the engine held for the client's OK in the last 30 days (a content report whose summary says
 * `held`), newest first, one per keyword, and only while no later page run was started for the same keyword ("Write it anyway", another
 * target, an improvement of the existing page all start one). The three choices are on the report itself.
 */
export function heldPages(reports: Pick<Report, 'id' | 'runId' | 'stage' | 'summary' | 'receivedAt'>[], runs: Pick<SiteRun, 'mode' | 'keyword' | 'createdAt' | 'status'>[], now = Date.now()): NeedsYouItem[] {
  const out: NeedsYouItem[] = [];
  const seen = new Set<string>();
  for (const r of [...reports].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))) {
    if (r.stage !== 'content' || r.summary.held !== true || now - Date.parse(r.receivedAt) > 30 * 864e5) continue;
    const kw = typeof r.summary.keyword === 'string' ? r.summary.keyword : '';
    const key = normKeyword(kw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const later = runs.some((x) => x.mode === 'keyword' && normKeyword(x.keyword) === key && x.status !== 'failed' && Date.parse(x.createdAt) > Date.parse(r.receivedAt));
    if (later) continue;
    const score = typeof r.summary.holdScore === 'number' ? r.summary.holdScore : null;
    out.push({
      id: `hold:${r.id}`,
      kind: 'hold',
      severity: 'warning',
      // LADDER PACKAGE (review H4): a ladder page stopped for an AVOID verdict says so; nothing is charged for a page that was not written
      title: r.summary.holdLadderStop === true
        ? `Stopped: our check advised against "${kw}", a page of your keyword ladder`
        : holdTitle(kw, { score, kinds: [...(score != null && score < HOLD_THRESHOLD ? (['score'] as const) : []), ...(r.summary.holdDuplicate === true ? (['duplicate'] as const) : [])] }),
      detail: r.summary.holdLadderStop === true
        ? 'Nothing was written for this page, and nothing is charged for a page that was not written (only the check). Open the report to see why, and choose Write it anyway if you want the page all the same.'
        : 'Nothing was written and only the check was used. Open the report to write it anyway, use the recommended target, or improve the page your website already has.',
      action: { label: 'Choose what to do', reportId: r.id },
    });
  }
  return out.slice(0, 5);
}

/** The website's runs that failed in the last 7 days and were not started again since (newest first). */
export function failedRuns(runs: SiteRun[], now = Date.now()): NeedsYouItem[] {
  const seen = new Set<string>();
  const out: NeedsYouItem[] = [];
  for (const r of runs) {
    const key = `${r.mode}|${normKeyword(r.keyword)}`;
    if (r.status === 'failed' && now - Date.parse(r.createdAt) < 7 * 864e5 && !seen.has(key))
      out.push({
        id: `failed:${r.id}`,
        kind: 'failed',
        severity: 'warning',
        title: `${r.title}: did not finish`,
        // S2-08: the client's words, never the engine's raw error
        detail: r.error ? (customerError(r.error) ?? '').slice(0, 240) : 'The SEO engine stopped before the result arrived.',
        action: { label: 'Open the run', runId: r.id },
      });
    seen.add(key);
  }
  return out.slice(0, 5);
}

// ---------- this week: the coming runs in order, with what each touches ----------

function thisWeekItems(
  p: { automations: AutomationStatus[]; calendar: PipelineData['calendar']; running: PipelineData['running']; queue: { next: QueueItem[] }; plan: CadenceWeek; x: SiteBundle; build: LadderBuild; tz: string; cycles: CycleOccurrence[] },
  now = Date.now(),
): ThisWeekItem[] {
  // the monthly extras run in the website's monthly cycle (AI visibility: Claude, new questions, the market-wide index; backlinks: the full report)
  const firstRun = (iso: string) => p.cycles.some((c) => c.monthly && Math.abs(Date.parse(c.at) - Date.parse(iso)) < 36e5);
  const nextCadence = p.calendar.find((c) => c.automation === 'content_cadence')?.at;
  const pages = p.build.cards.reduce((t, c) => t + c.counts.total, 0);
  const tr = p.x.settings.tracking;
  // LT-A2: the one tracked-keyword count (ladder searches + your list, each once: the board the Overview and Rankings count), not your list alone
  const trackedN = overviewRankingsOf(p.x.rankings).keywords;
  const detail = (id: AutomationId, at: string, running: boolean): string => {
    const a = p.automations.find((x) => x.id === id);
    switch (id) {
      case 'ai_visibility':
        return `${a?.detail ?? 'Your buyer questions'}${firstRun(at) ? ' · Claude, new questions and the market-wide index (the monthly cycle)' : ''}`;
      case 'ai_pulse':
        return a?.detail ?? 'Your buyer questions on ChatGPT, Gemini and Google AI Mode';
      case 'ai_growth':
        return a?.detail ?? 'Bing / IndexNow submission, AI-readiness checks, earned-media drafts and the questions to win';
      case 'backlinks':
        return firstRun(at) ? 'Full monthly report: lost links, unlinked mentions and outreach drafts' : 'Watches for lost and spammy links';
      case 'link_builder':
        return a?.detail ?? 'New opportunities, contacts, your page and the link text, drafted sequences for your approval';
      case 'rank_tracker':
        return `${plural(p.build.cards.length, 'ladder')}, ${plural(pages, 'page')}`;
      case 'site_tracker':
        return [gscNow(p.x.search.snapshot, tr).connected ? 'Search Console' : null, ga4Now(p.x.search.snapshot, tr).connected ? 'GA4' : null, 'Google Trends', trackedN ? `live checks of ${plural(trackedN, 'tracked keyword')}` : null]
          .filter(Boolean)
          .join(' · ');
      case 'content_cadence':
        if (running) return 'Writing this week\'s pages';
        if (at !== nextCadence) return 'The next pages in the queue';
        return cadenceDetail(p.queue.next, p.plan, p.build);
      case 'audit':
        return `Technical audit, ${a?.detail ?? 'up to 200 pages'}: skipped when nothing changed on the site`;
    }
  };
  const title = (id: AutomationId) => AUTOMATIONS.find((a) => a.id === id)!.title;
  return [
    ...p.running.map((r) => ({ at: r.startedAt, automation: r.automation, title: title(r.automation), detail: detail(r.automation, r.startedAt, true), running: true })),
    ...p.calendar
      .filter((c) => Date.parse(c.at) <= now + 7 * 864e5)
      .map((c) => ({ at: c.at, automation: c.automation, title: title(c.automation), detail: detail(c.automation, c.at, false), running: false })),
  ].sort((a, b) => a.at.localeCompare(b.at));
}

/** What the coming Content Cadence run does: its posts, or why it writes nothing (as n8n decides it, cadence.ts). */
/**
 * The weekly site report's line on the Pipeline. LT-A2 (launch test 2026-12-01): the one tracked-keyword count (the Overview's and Rankings'
 * board: ladder searches + your list, each once); before, your own list alone ("0 tracked keywords" beside the Overview's 9).
 */
export function siteTrackerDetail(x: Pick<SiteBundle, 'rankings' | 'search' | 'settings'>): string {
  return `${plural(overviewRankingsOf(x.rankings).keywords, 'tracked keyword')}${gscNow(x.search.snapshot, x.settings.tracking).connected ? ' · Search Console' : ''}${ga4Now(x.search.snapshot, x.settings.tracking).connected ? ' · GA4' : ''}`;
}

export function cadenceDetail(next: QueueItem[], plan: CadenceWeek, build: Pick<LadderBuild, 'cards'> & { waiting?: WaitingPage[] }): string {
  const headOf = (id: string) => build.cards.find((c) => c.id === id)?.head ?? '';
  if (plan.pausedReason === 'pileup') {
    // R111: a draft that failed its quality check is counted (it waits) but labelled, and it is never told to be published
    const fix = new Set((build.waiting ?? []).filter((w) => w.needsFix).map((w) => normKeyword(w.keyword)));
    const label = (k: string) => (fix.has(normKeyword(k)) ? `"${k}" (needs a fix)` : `"${k}"`);
    const anyFix = plan.waitingKeywords.some((k) => fix.has(normKeyword(k)));
    return (
      `Writes nothing: ${plural(plan.waitingPublish, 'written page')} waiting for publication (pile-up guard, limit ${plan.config.maxWaiting})` +
      (plan.waitingKeywords.length ? `: ${plan.waitingKeywords.slice(0, 4).map(label).join(', ')}${plan.waitingKeywords.length > 4 ? ' ...' : ''}` : '') +
      (anyFix ? '. Publish the ready ones, and finish the others by hand and publish them, to continue' : '. Publish them to continue')
    );
  }
  if (next.length)
    return next
      .map((q) => (q.ladder ? `"${q.keyword}" for ladder "${q.ladder.head}"` : `"${q.keyword}" (${q.source === 'striking' ? 'close to page one' : q.source === 'decay' ? 'refresh of a page losing visitors' : q.source === 'trend' ? 'rising search' : 'AI answer page'})`))
      .join(' · ');
  if (plan.waitingForKeyword) return `Writes nothing: waiting for your first keyword. Choose the keyword you want to be found for${plan.suggestions.length ? ` (${plan.suggestions.length} suggestion${plan.suggestions.length === 1 ? '' : 's'} wait for your OK)` : ''}`;
  if (plan.budget.pagesPerWeek > 0 && plan.budget.room === 0 && plan.budget.spent > 0)
    return `Writes nothing more this week: this cycle's ${plan.budget.pagesPerWeek} page${plan.budget.pagesPerWeek === 1 ? '' : 's'} a week ${plan.budget.spent === 1 ? 'is' : 'are'} already used (${plan.budget.spentKeywords.map((x) => `"${x.keyword}"`).join(', ')})`;
  const why: string[] = [];
  if (plan.awaitingApproval.length)
    why.push(
      plan.awaitingApproval.length === 1
        ? `the next page of the Manual ladder "${plan.awaitingApproval[0].ladder?.head || headOf(plan.awaitingApproval[0].ladder?.id ?? '')}" waits for your OK`
        : `${plan.awaitingApproval.length} pages of Manual ladders wait for your OK`,
    );
  if (plan.waitingForSupport.length) why.push(`the main page of "${headOf(plan.waitingForSupport[0])}" waits until half of its supporting pages are live`);
  // CR23-L: a ladder with nothing left to write while pages were left out is said, never only "nothing in the queue"
  if (plan.exhausted?.length) why.push(`the keyword ladder "${plan.exhausted[0].head}" has no pages left to write: choose a way forward on its page`);
  if (plan.suggestions.length) why.push(`${plan.suggestions.length} suggestion${plan.suggestions.length === 1 ? ' waits' : 's wait'} for your OK`);
  return why.length ? `Nothing to write automatically: ${why.join('; ')}` : 'Nothing in the queue to write';
}

/** Pages already written for the website: published ones at any age, the others for 180 days (newest first, one per keyword). */
export function writtenPages(
  logs: ContentLogRow[],
  ladders: LadderRow[],
  now = Date.now(),
  failedRequests?: ReadonlySet<string>,
  /** client report 2026-11-16 (issue 1): the app's page runs that carried an AI question, so a page written for that question is known as its page */
  aiRuns?: readonly { requestId?: string | null; aiTargetId?: string; aiQuestion?: string }[],
): PipelineData['written'] {
  const aiOf = new Map((aiRuns ?? []).filter((r) => r.requestId && r.aiQuestion).map((r) => [String(r.requestId), { aiTargetId: r.aiTargetId ?? '', aiQuestion: r.aiQuestion ?? '' }]));
  // W06-B (WAVE05 3.2, K4): a page run that failed wrote no page. On "Start it again" the app said "A page for ... was already written ...
  // waiting to be published" about the run that had just failed. Its row is left out, and so is a ladder row the app moved to `writing` for
  // that run while no other row of the keyword says a page exists or is on its way.
  const failedKw = new Set(logs.filter((l) => l.keyword && failedPageRow(l, failedRequests)).map((l) => norm(l.keyword)));
  const liveKw = new Set(logs.filter((l) => l.keyword && !noPageRow(l, failedRequests, now)).map((l) => norm(l.keyword)));
  const all: PipelineData['written'] = [
    ...logs
      // W05-B: a held keyword wrote nothing (only the check ran), so it is never "a page already written" ("Write it anyway" warned falsely)
      .filter((l) => l.keyword && !noPageRow(l, failedRequests, now) && (l.status === 'published' || now - Date.parse(l.started_at || '1970-01-01') < 180 * 864e5))
      .map((l) => ({
        keyword: l.keyword,
        status: (l.status === 'published' ? 'published' : 'started') as 'published' | 'started',
        startedAt: l.started_at || '',
        publishedUrl: l.published_url || '',
        // an AI page keeps its kind (ai_answer / ai_refresh) even when the weekly pages wrote it: the form's notice reads it
        source: /^ai_/.test(String(l.source || '')) ? String(l.source) : String(l.request_id || '').startsWith('cad_') ? 'cadence' : l.source || 'app',
        ...(aiOf.get(String(l.request_id || '')) ?? {}),
      })),
    ...ladders
      // A-20 (F-A1): `written` / `not_ready` are a ladder row whose page run finished; here they are a page that exists and is not live
      .filter((l) => l.keyword && (l.status === 'writing' || l.status === 'written' || l.status === 'not_ready' || l.status === 'published'))
      .filter((l) => !(l.status === 'writing' && failedKw.has(norm(l.keyword)) && !liveKw.has(norm(l.keyword))))
      .map((l) => ({ keyword: l.keyword, status: (l.status === 'published' ? 'published' : 'writing') as 'writing' | 'published', startedAt: '', publishedUrl: l.status === 'published' ? l.target_url || '' : '', source: 'ladder' })),
  ];
  // one entry per keyword: a published page (with its address) wins, then the newest; the content log knows dates the ladder lacks
  const rank = (w: PipelineData['written'][number]) => (w.status === 'published' ? (w.publishedUrl ? 2 : 1) : 0);
  const best = new Map<string, PipelineData['written'][number]>();
  for (const w of all) {
    const cur = best.get(norm(w.keyword));
    if (!cur || rank(w) > rank(cur) || (rank(w) === rank(cur) && w.startedAt > cur.startedAt)) best.set(norm(w.keyword), w);
  }
  return [...best.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 300);
}

/** Keyword ladders with the pages still to write. CR23-R2 (review M3): an archived or deleted ladder (`inactive`) is marked `archived`: it
 *  writes nothing and claims no search (the engine's duplicate checks and the page plan leave it out too), so "You already have a ladder for X"
 *  and the overlap warnings never name it (shared `activeLadders`). */
export function ladderSummaries(ladders: LadderRow[], existingPages?: ReadonlyMap<string, string>, inactive: ReadonlySet<string> = new Set()): PipelineData['ladders'] {
  const by = new Map<string, LadderRow[]>();
  for (const l of ladders) if (l.ladder_id) by.set(l.ladder_id, [...(by.get(l.ladder_id) ?? []), l]);
  return [...by.entries()].map(([id, rows]) => ({
    id,
    ...(inactive.has(id) ? { archived: true as const } : {}),
    head: rows[0].head_keyword || '',
    pages: rows.length,
    published: rows.filter((r) => r.status === 'published').length,
    // CR23 review M2: planned and gated rungs, the ones a typed keyword is written as (page-plan.ts ATTACHABLE_RUNG)
    planned: rows
      .filter((r) => ATTACHABLE_RUNG.has(String(r.status || 'planned')) && r.keyword)
      .sort((a, b) => (Number(a.rung) || 0) - (Number(b.rung) || 0) || (Number(a.page_no) || 0) - (Number(b.page_no) || 0))
      // CR23: the page the rung improves (its page plan, buildLadders), so the form says it before the run starts
      .map((r) => ({ keyword: r.keyword, rung: Number(r.rung) || 0, pageNo: Number(r.page_no) || 0, pageType: r.page_type || 'Service Page', ...(existingPages?.get(`${id}|${norm(r.keyword)}`) ? { existingPageUrl: existingPages.get(`${id}|${norm(r.keyword)}`)! } : {}) })),
    keywords: rows.map((r) => r.keyword).filter(Boolean),
    stopped: rows
      .filter((r) => (r.status === 'stopped' || r.status === 'failed') && r.keyword)
      .map((r) => ({ keyword: r.keyword, rung: Number(r.rung) || 0, pageNo: Number(r.page_no) || 0, status: r.status as 'stopped' | 'failed', reason: rungReason(r as unknown as Record<string, unknown>).why })),
  }));
}

/** Pages the weekly site report found live (Phase 4), newest first, one per address, with their ladder's main keyword. */
export function detectedFeed(detected: DetectedPage[], cards: Pick<LadderCard, 'id' | 'head'>[]): DetectedPage[] {
  const seen = new Set<string>();
  return [...detected]
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter((d) => {
      const k = d.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((d) => ({ ...d, head: d.head || cards.find((c) => c.id === d.ladderId)?.head || '' }))
    .slice(0, 20);
}

/**
 * One item of the Pipeline's queue (Coming up's next / later / suggestions) as a client receives it: its credits instead of the dollar
 * estimate, and none of the cadence mirror's working marks. RANK PROTECTION shadow (G2): `rpWouldBlock` (what the trial would have held)
 * is the engine's and the platform team's, never the client's (pinned by rankProtectFixApp2.test.ts).
 */
export function clientQueueItem<T extends QueueItem & { estUsd?: number; itemKey?: string; auto?: boolean }>(q: T): QueueItem {
  const { estUsd, ...rest } = q as T & { estUsd?: number; inTopic?: unknown; chosenBy?: unknown; approved?: unknown };
  delete (rest as Record<string, unknown>).inTopic;
  delete (rest as Record<string, unknown>).chosenBy;
  delete (rest as Record<string, unknown>).approved;
  delete (rest as Record<string, unknown>).rpWouldBlock;
  return { ...rest, credits: wholeCreditsOfUsd(estUsd ?? 0) };
}

export async function pipelineData(org: OrgRow, site: SiteRow): Promise<PipelineData> {
  const data = (await pipelineState(org, site)).data;
  // G2: a page waiting to be published says what the CMS already holds, and offers to send it from its report
  await annotatePublishNeeds(org.id, site.id, data.needsYou).catch(() => undefined);
  // H3 (2026-10-28): written pages with questions only the client can answer (the page is publishable without them)
  const questions = await import('./pageReview').then((m) => m.questionNeedsYou(org.id, site)).catch(() => [] as NeedsYouItem[]);
  if (questions.length) data.needsYou = sortNeedsYou([...data.needsYou, ...questions]);
  return data;
}

/** The website's keyword-ladder cards, in priority order (after a change from the ladder controls). */
export async function ladderCards(org: OrgRow, site: SiteRow): Promise<LadderCard[]> {
  return (await pipelineState(org, site)).data.ladderCards;
}

/** One keyword ladder of the website (404 when it is not one of this domain's ladders). */
export async function ladderDetailData(org: OrgRow, site: SiteRow, ladderId: string): Promise<LadderDetail> {
  const { ladders, rows } = await pipelineState(org, site);
  const d = ladders.details.get(ladderId);
  if (!d) throw notFound('Keyword ladder not found');
  const pageReports = d.pages.map((p) => p.reportId).filter((id): id is string => !!id);
  // ---- G12 / G29 (2026-10-13, FIX_PLAN): what to mark on this ladder's charts, what its page changes did, and where its numbers come from ----
  const mine = rows.logs.filter((r) => String(r.ladder_id ?? '') === ladderId || d.pages.some((p) => p.keyword && p.keyword === String(r.keyword ?? '')));
  const published = mine
    .filter((r) => String(r.published_at ?? ''))
    .map((r) => ({ publishedAt: String(r.published_at), keyword: String(r.keyword ?? ''), url: String(r.published_url ?? ''), source: String(r.source ?? '') }));
  const checks = d.pages.flatMap((p) => (p.history ?? []).map((h) => String(h.checkedAt).slice(0, 10))).filter(Boolean).sort();
  const from = (d.startDate || checks[0] || '').slice(0, 10);
  const to = new Date().toISOString().slice(0, 10);
  const annotations = buildAnnotations({
    from,
    to,
    published,
    // R66: the marks compare each audit with the one before it, so one report type only (a full report scores on other weights)
    audits: rows.audits.filter((a) => a.reportType !== 'full').map((a) => ({ auditedAt: a.auditedAt, healthScore: a.healthScore, findings: a.findings })),
  });
  const points: PagePeriodPoint[] = rows.queries
    .filter((q) => String(q.page ?? '') && Number(q.position) > 0)
    .map((q) => ({ periodEnd: String(q.period_end ?? ''), page: String(q.page), query: String(q.query ?? ''), position: Number(q.position), impressions: Number(q.impressions) || 0, clicks: Number(q.clicks) || 0 }));
  const changeTests = pageChangeTests({
    points,
    changes: published.map((p) => ({ url: p.url, t0: p.publishedAt.slice(0, 10), change: 'published', keyword: p.keyword })),
  });
  const lineageList: Lineage[] = [
    checks.length
      ? lineage('Position on Google over time', 'serp', { period: lineagePeriod(checks[0], checks[checks.length - 1]), sample: lineageSample(checks.length, 'weekly checks, one results page each'), basis: 'one_sample', note: 'one country and one device at one moment' })
      : lineageUnknown('Position on Google over time', 'this ladder has not been checked on Google yet'),
    d.traffic.points.length
      ? lineage('Clicks and impressions of this ladder\'s pages', 'gsc', { period: lineagePeriod(d.traffic.points[0]!.periodEnd, d.traffic.points[d.traffic.points.length - 1]!.periodEnd), sample: lineageSample(d.traffic.points.length, 'stored 28-day periods'), basis: 'measured' })
      : lineageUnknown('Clicks and impressions of this ladder\'s pages', 'Search Console has not reported traffic for these pages yet'),
    lineage('Expected visits in the top 3', 'model', { period: 'per month, once the pages rank', sample: lineageSample(d.counts.total, 'planned pages'), basis: 'modelled', note: 'searches after results-page click loss × a top-3 click share (modelled, never measured clicks)' }),
    changeTests.length
      ? lineage('Did publishing this page help?', 'gsc_history', { period: lineagePeriod(from, to), sample: lineageSample(changeTests.length, 'page changes read'), basis: 'measured', note: CHANGE_TEST_METHOD })
      : lineageUnknown('Did publishing this page help?', 'no page of this ladder has a recorded publish date yet'),
  ];
  // CR23-L (client report 2026-11-23, PLAN D7): a ladder with no pages left (or stuck) shows its ways forward; any other ladder reads nothing more
  const wf = d.status === 'no_pages_left' || d.status === 'stuck'
    ? await import('./ladderWays').then(async (m) => m.ladderWaysForward(org, site, d, (await ladderAppSources(org, site).catch(() => null))?.plans ?? [])).catch(() => null)
    : null;
  // RANK PROTECTION A2 (C10.1): the keyword states of this ladder's searches, only on a website where rank protection is on
  const rp = site.verifiedAt ? await rankProtectState(site).catch(() => null) : null;
  const rankStates = rp ? await ladderRankStates(site, rp, ladderId).catch(() => []) : [];
  return { ...d, reports: await ladderReports(org, site, ladderId, pageReports), annotations, changeTests, lineage: lineageList, ...(wf ? { waysForward: wf } : {}), ...(rankStates.length ? { rank_states: rankStates } : {}) };
}

/**
 * The website's page inventory (n8n Data Table `seo_pages`, written by the Site Tracker). That table is keyed by `site_id` (the engine's
 * `site_` + domain id, `n8nSiteId`) and has NO `domain` column. The 2026-10-17 re-rating found this read filtered by `domain` (through
 * `siteRows`), which n8n refuses, and a silent `.catch(() => [])` turned the refusal into "no pages", so the pipeline's cadence mirror never
 * saw a live page. Read by `site_id`; an unreadable inventory still degrades to [] (the cadence runs with the defaults) but is logged.
 */
export async function sitePageInventory(
  domain: string,
  warn: (o: object, msg: string) => void = (o, msg) => console.warn(JSON.stringify({ level: 'warn', msg, ...o })),
): Promise<SitePageRow[]> {
  try {
    return await n8nRows<SitePageRow>('pages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(domain) }], max: 3000 });
  } catch (e) {
    warn({ site: domain, table: 'seo_pages', err: String((e as Error)?.message ?? e).slice(0, 200) }, 'page inventory not read: the pipeline runs without it');
    return [];
  }
}

/** A kind-'air' seo_cache row as the cadence mirror reads it. */
export type AirCacheRow = { key?: string; kind?: string; site_id?: string; value?: unknown };
/**
 * FX-C RC-10 (review C, 2026-11-06): the AI-ranking cache rows the cadence mirror needs for a website whose AI ranking is `on`: its protect list
 * (`air:protect:<engine site id>`) and the kill switch (`air:kill`), each read by its key. The old read took the first 50 rows of kind 'air' of
 * every website, and that kind grows by a week row per on website each week: a newly-on website's protect row fell past the first 50. Any other
 * website reads nothing (and plans exactly as before). A failed read is no row.
 */
export async function airCacheRowsFor(mode: unknown, siteId: string, read: (key: string) => Promise<AirCacheRow[]>): Promise<AirCacheRow[]> {
  if (String(mode ?? '').trim().toLowerCase() !== 'on') return [];
  const [protect, kill] = await Promise.all([read(`air:protect:${siteId}`).catch(() => [] as AirCacheRow[]), read('air:kill').catch(() => [] as AirCacheRow[])]);
  return [...protect, ...kill].filter((r) => r && typeof r === 'object');
}

/** CR26 (client report 2026-11-26, I2): every address we published or improved (content log), with the engine's settle rule's answer
 *  (SP.settle: 28 days and Google's crawl after the change, at most 56, by address and any keyword), kept only while it settles. The write
 *  form warns with it before a manual run changes such a page again; one entry per address. */
export function settlingPagesOf(logs: readonly object[], ladders: readonly object[], indexRows: readonly object[], now: number = Date.now(), consolidation: Parameters<typeof SP.settle>[1]['consolidation'] = null): { url: string; until: string; since: string; why: string; changedBy: string }[] {
  const key = (u: string) => u.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const urls = new Map<string, string>();
  for (const l of logs as Record<string, unknown>[]) {
    for (const u of [l.published_url, l.existing_page_url]) {
      const s = String(u ?? '').trim();
      if (/^https?:\/\//i.test(s) && !urls.has(key(s))) urls.set(key(s), s);
    }
  }
  const out: { url: string; until: string; since: string; why: string; changedBy: string }[] = [];
  for (const url of urls.values()) {
    const st = SP.settle(url, { logs, ladders, index_rows: indexRows, now, consolidation });   // CR26 final round (N6): the bundle's consolidation
    if (st.settling) out.push({ url, until: st.until, since: st.since, why: st.why, changedBy: st.changed_by });
  }
  return out;
}

async function pipelineState(org: OrgRow, site: SiteRow): Promise<{ data: PipelineData; ladders: LadderBuild; rows: { logs: ContentLogRow[]; queries: QueryRow[]; audits: AuditPoint[] } }> {
  const d = site.domain;
  const sid = n8nSiteId(d);
  const [x, ladders, queries, trends, logs, history, settingsRows, app, , cadenceReport, recentReports, running, aiTargets, sitePages, cyc, engineSite, skips, aiBrands, costTable, monRows, proposals, rechecks, published, watchRows] = await Promise.all([
    loadBundle(org, site),
    siteRows<LadderRow>('ladders', d, { max: 1000 }),
    siteRows<QueryRow>('queryHistory', d, { sortBy: 'period_end:desc', max: 4000 }),
    siteRows<TrendRow>('trends', d, { sortBy: 'checked_at:desc', max: 300 }),
    siteRows<ContentLogRow>('contentLog', d, { sortBy: 'started_at:desc', max: 1000 }),
    // same reads as the rankings dashboard (shared while in flight, then cached)
    // AUDIT D-6 (2026-12-12): the NEWEST 5,000 rows, oldest first (ascending with a cap froze a large site's positions at row 5,000; the
    // cached array is shared, so it is copied before it is reversed)
    siteRows<RankHistoryRow>('rankHistory', d, { sortBy: 'checked_at:desc', max: 5000 }).then((r) => [...r].reverse()),
    // created by n8n in Phase 2: missing (or unreadable) means every ladder runs with the defaults
    siteRows<LadderSettingsRow>('ladderSettings', d, { max: 500 }).catch(() => [] as LadderSettingsRow[]),
    ladderAppSources(org, site),
    settingsRow(), // credits: refreshes the cached credit rate the builders below price in (services/admin/settings.ts)
    latestReport(org.id, site.id, ['content_cadence']),
    reportsList(org.id, { siteId: site.id, limit: 60 }),
    scheduledRunning(),
    // v4.12: the AI growth loop's questions to win (the queued ones are the cadence's AI page of the week)
    siteRows<AiTargetRow>('aiTargets', d, { max: 100 }).catch(() => [] as AiTargetRow[]),
    sitePageInventory(d),   // D11: the website's page inventory (the cadence never writes a second page for a search a live page answers)
    // keyword-first (2026-10-19): the website's cycle, its seo_sites row (services), the client's decisions, the AI brand names, the price of a page
    loadCycleRows(site).catch(() => ({ row: null as CycleRow | null, jobs: [] as CycleJobRow[] })),
    siteRows<CadenceSiteRow>('sites', d, { max: 3 }).then((r) => r[0] ?? null).catch(() => null),
    // seo_skips has no domain column: read only when the engine's site id is this website's (engineSite.ts)
    skipsOf(site).catch(() => [] as SkipRow[]),
    n8nRows<Record<string, unknown>>('cache', { filters: [{ columnName: 'key', condition: 'eq', value: `ai_brands:${sid}` }], max: 3 }).catch(() => [] as Record<string, unknown>[]),
    engineCostTable().catch(() => null),
    siteRows<Record<string, unknown>>('monitors', d, { max: 3 }).catch(() => [] as Record<string, unknown>[]),
    db.select().from(schema.keywordProposals).where(and(eq(schema.keywordProposals.siteId, site.id), inArray(schema.keywordProposals.status, ['pending', 'starting']))).orderBy(desc(schema.keywordProposals.createdAt)).catch(() => []),
    db.select().from(schema.ladderRechecks).where(and(eq(schema.ladderRechecks.siteId, site.id), eq(schema.ladderRechecks.paused, true))).catch(() => []),
    siteRows<ContentLogRow>('contentLog', d, { extra: [{ columnName: 'status', condition: 'eq', value: 'published' }], max: 200 }).catch(() => [] as ContentLogRow[]),
    // CR17 (Q3): the client's own permanent redirects, for the AI-question page list (the same list as the AI visibility page's)
    siteRows<PageWatchRow>('pageWatch', d, { max: 200 }).catch(() => [] as PageWatchRow[]),
  ]);
  // CR26 fix round (REVIEW_APP M5): the settle rule's Google facts, from the bundle's one bounded read (shared with the recommendations);
  // late = none for this load (the 28-day floor)
  const settleIndexRows: readonly object[] = x.settleSrc?.indexRows ?? x.indexing?.settle ?? [];
  // AIR (2026-11-06, P6): a website whose AI ranking is `on` has the kind-'air' cache rows (kill switch, protect list) read for the cadence mirror;
  // any other website reads nothing more and plans exactly as before
  // FX-C RC-10: read by key (this website's protect list and the kill switch), never the first 50 kind-'air' rows of every website
  const airCache = await airCacheRowsFor(monRows[0]?.ai_rank_mode, sid, (key) => n8nRows<AirCacheRow>('cache', { filters: [{ columnName: 'key', condition: 'eq', value: key }], max: 3 }));
  // RANK PROTECTION (2026-12-15, C8): the website's switch row; only a website that is `on` reads its keyword states and the client's decisions
  // (rankHold.ts), so the Pipeline's plan holds what the engine's will. Off and shadow plan exactly as before.
  const rankProtect = await rankHoldRowsFor(sid, {
    switchRows: () => n8nRows<Record<string, unknown>>('rankProtect', { filters: [{ columnName: 'key', condition: 'eq', value: `${sid}|_site` }], max: 3 }),
    states: () => siteRows<Record<string, unknown>>('keywordState', d, { max: 2000 }),
    decisions: () => siteRows<Record<string, unknown>>('rankDecisions', d, { max: 2000 }),
    kill: () => n8nRows<Record<string, unknown>>('cache', { filters: [{ columnName: 'key', condition: 'eq', value: 'rp:kill' }], max: 3 }),
  });
  // CR17-I (F7): the month's credits used from the one usage computation (services/billing.ts creditUsage), the figure the Credits page shows
  const used = await creditUsage(db, org.id, { from: monthStartUtc() }).catch(() => null);
  const creditsUsed = used ? used.total : 0;
  // TR28-C (M11): the month figures (the header, each automation, the ladder cards) are the Credits page's measured forecast of this website
  const measured = site.verifiedAt ? await siteCreditForecast(org, site.domain).catch(() => null) : null;
  const ownRuns = activeRuns(app.runs);
  const failedReq = failedPageRequests(app.runs); // W06-B: a page run that failed wrote no page (its opening content-log row is not one)
  const verified = !!site.verifiedAt;
  // site tasks (app/docs/SITE_TASKS.md): the steps on the website itself, done or to do (a failure to read them never fails the Pipeline)
  // undefined (not []) when they cannot be read: recommend() then keeps its own rules instead of reading "nothing left to do"
  const siteTasks: SiteTask[] | undefined = verified ? await siteTasksOf(org, site).catch(() => undefined) : undefined;
  const status: PipelineData['tracking']['status'] = trackingStateOf(site, x.settings.tracking);   // one rule with the AI page's schedule (aiSchedule.ts)
  const active = status === 'active';
  const m = x.settings.monitors;
  const pagesPerWeek = x.content.cadence && x.content.cadence.status !== 'off' ? x.content.cadence.pagesPerWeek : 0;
  const now = Date.now();
  const tz = config.n8nTimezone;
  // the website's own cycle: the engine's row, else the app's anchor and zone
  const intent = cycleIntentOf(site, cyc.row);
  const cycles = intent ? upcomingCycles(intent, now, 6) : [];
  // keyword-first (plan §5.4): pages are written on their own only while a keyword the client chose has pages left (level 3: always)
  const level = levelOf(settingsRows.find((r) => String(r.ladder_id) === '_site'));
  const writingNow = level === 3 || chosenLadderWriting(ladders, settingsRows, level);
  // P1 (2026-10-20, rehearsal §4 item 1): no page is written before the author profile and the business facts are on file (the engine's
  // rule, shared/src/readiness.ts): the profile the engine holds, the facts the client keeps here (sent to the engine on every change)
  const readiness = contentReadiness({ profile: x.content.profile, businessFacts: site.businessFacts });

  const reportOf = (stages: string[]) => recentReports.find((r) => stages.includes(r.stage)) ?? null;
  const lastIso = (...v: (string | null | undefined)[]) => v.filter((s): s is string => !!s).sort().pop() ?? null;

  const aiRuns = x.ai.runs;
  const lastAi = aiRuns[aiRuns.length - 1];
  const snaps = x.backlinks.snapshots;
  const lastBl = snaps[snaps.length - 1];
  const audits = x.technical.audits;
  const lastAudit = audits[audits.length - 1];
  const rungChecks = x.rankings.ladders.flatMap((l) => l.rungs.map((r) => r.lastChecked)).filter(Boolean) as string[];
  // pages the Content Cadence started (its request ids are cad_<week>_<site>_<n>; their source is ladder / striking / trend)
  const cadenceLogs = logs.filter((l) => String(l.request_id || '').startsWith('cad_'));
  const snap = x.search.snapshot;

  const base = (id: AutomationId, on: boolean, reason: string | null, { monthlyUsd, ...extra }: Partial<AutomationStatus> & { monthlyUsd?: number }): AutomationStatus => {
    const info = AUTOMATIONS.find((a) => a.id === id)!;
    const state: AutomationStatus['state'] = !verified || status === 'not_started' ? 'needs_setup' : status === 'paused' ? 'paused' : on ? 'on' : 'off';
    return {
      id,
      state,
      reason: state === 'needs_setup' ? (verified ? 'Start weekly tracking to switch it on' : 'Verify the website first') : state === 'paused' ? 'Tracking is paused' : on ? null : reason,
      nextRunAt: state === 'on' ? (nextScheduledRun(info.schedule, tz, new Date(now), intent)?.toISOString() ?? null) : null,
      lastRunAt: null,
      lastResult: null,
      lastReportId: null,
      detail: null,
      ...extra,
      // TR28-C (M11): the measured forecast's row when there is one (rowCredits), else the month's provider cost at the credit rate
      monthlyCredits: extra.monthlyCredits ?? creditsOfUsd(monthlyUsd ?? 0),
    };
  };

  // B4 (pre-launch run 2026-10-21): every month figure on this page comes from the Credits page's own rows (billing.siteAutopilotRows),
  // per automation and in total, so "about N credits a month" here is the company forecast's figure for this website
  const forecastRows = siteAutopilotRows(site, (monRows[0] ?? null) as unknown as MonitorsRow | null, ladders, settingsRows);
  const rowUsd = (id: AutopilotRowId) => forecastRows.find((r) => r.id === id)?.usd ?? 0;
  const rowCredits = (id: AutopilotRowId) => measured?.rows.get(id) ?? creditsOfUsd(rowUsd(id));
  const aiReport = reportOf(['ai_visibility']);
  // the pulse asks the stored panel without the brand question (asked monthly); before the first run: the setting minus that question
  const panelMax = m?.aiPromptsMax ?? AI_PROMPTS_DEFAULT;
  // LT-E2 (M27): the one count (shared aiPanelQuestions): retired / proposed / refused questions are not asked, and the size includes the brand question
  const storedPanel = aiPanelQuestions(x.ai.prompts);
  const pulseQuestions = storedPanel ? aiPanelQuestions(x.ai.prompts, panelMax) : aiPulseQuestions(panelMax);
  // review (LT): the morning pulse leaves the brand question out BEFORE it cuts at the panel size (Pulse_Plan.js), so it can ask one more
  const pulseN = storedPanel ? Math.min(storedPanel, panelMax) : pulseQuestions;
  // A7 (2026-10-23): above 50 questions each morning asks a rotating sample of the panel (each question N mornings a week), not all of it
  const pulsePlan = estimateAiPanelCost({ panel: panelMax, engines: m?.aiEngines, pulse: true, pulseMode: m?.aiPulseMode === 'auto' ? '' : m?.aiPulseMode, pulsePerWeek: m?.aiPulsePerWeek || null });
  const pulseSampled = pulsePlan.perWeek > 0 && pulsePlan.perWeek < 6;
  const pulseWords = pulseSampled
    ? `about ${Math.min(pulseN, pulsePlan.pulseQuestionsDay)} of your ${pulseN} questions each morning (a rotating sample: each question ${pulsePlan.perWeek} morning${pulsePlan.perWeek === 1 ? '' : 's'} a week)`
    : `${pulseN} questions each morning`;
  const blReport = reportOf(['backlinks']);
  const rtReport = reportOf(['rank_tracker']);
  const stReport = reportOf(['site_tracker']);
  const auReport = reportOf(['site_audit', 'full_report']);
  const automationsRaw: AutomationStatus[] = [
    base('ai_visibility', m?.aiVisibility ?? true, 'Switched off in the monitor settings', {
      lastRunAt: lastIso(lastAi?.checkedAt, aiReport?.receivedAt),
      lastResult: lastAi ? `Named in ${formatPercent(lastAi.mentionRate, 0)} of ${lastAi.answers} answers · share of voice ${formatPercent(lastAi.shareOfVoice, 0)}` : null,
      lastReportId: aiReport?.id ?? null,
      monthlyCredits: rowCredits('ai_visibility'),
      detail: `${pulseQuestions} buyer questions · ${aiEnginesSummary(m?.aiEngines).text}`,   // TR28-E (M27 / L9): the panel asked and the one engine count
    }),
    base('ai_pulse', (m?.aiVisibility ?? true) && (m?.aiPulse ?? true), m?.aiVisibility === false ? 'AI visibility is switched off' : 'The daily pulse is switched off in the monitor settings', {
      lastRunAt: pulseLastRun(x.ai.daily as { date: string; checkedAt?: string }[]),
      lastResult: x.ai.daily.length ? (() => { const dd = x.ai.daily[x.ai.daily.length - 1]; return `One morning: named in ${formatPercent(dd.mentionRate, 0)} of ${dd.samples} answers${lastAi?.mentionRate != null ? ` (the weekly figure, over every morning: ${formatPercent(lastAi.mentionRate, 1)})` : ''}${dd.alerts.length ? ` · ${plural(dd.alerts.length, 'alert')}` : ''}`; })() : null,   // TR28-E (H10): one morning is not the weekly rate
      lastReportId: reportOf(['ai_pulse'])?.id ?? null,
      monthlyCredits: rowCredits('ai_pulse'),
      // the panel's brand question is asked once a month ("8 questions" on AI visibility, 7 a day here): said, not left to look like a mismatch
      detail: `ChatGPT, Gemini and Google AI Mode · ${pulseWords}${x.ai.prompts.some((p) => p.kind === 'brand' && p.status !== 'off') ? ' (your panel without the brand question, which is asked once a month)' : ''}`,
    }),
    base('ai_growth', (m?.aiVisibility ?? true) && (m?.aiGrowth ?? true), m?.aiVisibility === false ? 'AI visibility is switched off' : 'The AI growth loop is switched off in the monitor settings', {
      lastRunAt: lastIso(x.ai.growth?.checkedAt, reportOf(['ai_growth'])?.receivedAt),
      lastResult: x.ai.growth ? `${plural(x.ai.growth.submitted.bing.submitted + x.ai.growth.submitted.indexnow.submitted, 'page')} sent to Bing / IndexNow · ${x.ai.growth.pagesChecked} checked${x.ai.growth.avgScore != null ? ` (avg ${x.ai.growth.avgScore}/100)` : ''} · ${x.ai.growth.earned.length} pages AI cites without you` : null,
      lastReportId: reportOf(['ai_growth'])?.id ?? null,
      // rehearsal 2026-10-20: AI answer pages are written on their own at level 3 only (plan §5.4, as the credits forecast in
      // shared/src/autopilot.ts); at levels 1-2 they are suggestions and cost nothing unless approved, so they are not in this figure
      monthlyCredits: rowCredits('ai_growth'),
      detail: level === 3
        ? `${plural(m?.aiPagesPerMonth ?? 2, 'AI answer page')} a month · Bing / IndexNow · earned-media drafts`
        : 'AI answer pages are suggested for your OK · Bing / IndexNow · earned-media drafts',
    }),
    base('link_builder', m?.linkBuilder ?? true, 'The Link Builder is switched off in the monitor settings', {
      lastRunAt: reportOf(['link_builder'])?.receivedAt ?? null,
      // CR17-E (F9): "written this run" from the run's report, "waiting for you" from the one link status (shared link-status.ts), the same
      // number the Links page and the recommendations show; a draft nobody has sent is never called progress
      lastResult: (() => { const r = reportOf(['link_builder']); const sm = (r?.summary ?? {}) as Record<string, unknown>; const lc = x.backlinks.linkCounts; return r ? `This run: ${plural(Number(sm.drafted) || 0, 'pitch', 'pitches')} written · ${lc ? `${lc.waitingForYou} waiting for you · ${lc.won} won (link checked)` : `${plural(Number(sm.press) || 0, 'journalist request')}`} · ${plural(Number(sm.listingsMissing) || 0, 'listing')} missing` : null; })(),
      lastReportId: reportOf(['link_builder'])?.id ?? null,
      monthlyCredits: rowCredits('link_builder'),
      detail: 'Up to 10 drafted sequences a week · sent from your mailbox after approval',
    }),
    base('backlinks', m?.backlinks ?? true, 'Switched off in the monitor settings', {
      lastRunAt: lastIso(lastBl?.checkedAt, blReport?.receivedAt),
      // R112: the merged count (every source) where the snapshot has one, never DataForSEO's index count shown as "the" count
      // TR28-G M29: the Backlinks page's own figures (shared backlinkFigures): sites that count, lost and new over the same rule
      lastResult: lastBl ? (() => { if (!x.backlinks.refs.length) return `${lastBl.unionDomains ?? lastBl.referringDomains} ${lastBl.unionDomains != null ? 'linking sites (all sources)' : 'referring domains (DataForSEO)'} · ${lastBl.lostLinks} lost · ${lastBl.newLinks} new`;
        const f = backlinkFigures(x.backlinks.refs, (x.backlinks.latest?.new ?? []).map((l) => l.fromDomain)); return `${f.sites} referring ${f.sites === 1 ? 'site' : 'sites'} that count · ${f.lost} lost · ${f.newSites} new`; })() : null,
      lastReportId: blReport?.id ?? null,
      monthlyCredits: rowCredits('backlinks'),
      detail: x.backlinks.prospects.length ? `${x.backlinks.linkCounts ? openProspectCount(x.backlinks.linkCounts) : x.backlinks.prospects.filter((p) => p.status === 'new').length} open link prospects` : null,   // CR17-E (F9): the one link status
    }),
    base('rank_tracker', x.rankings.ladders.length > 0, 'No keyword ladder yet: plan one with "Rank my site for a keyword"', {
      lastRunAt: lastIso(...rungChecks, rtReport?.receivedAt),
      lastResult: x.rankings.ladders.length
        ? `${x.rankings.ladders.reduce((t, l) => t + l.rungs.filter((r) => r.latestPosition != null && r.latestPosition > 0 && r.latestPosition <= 10).length, 0)} ladder pages in the top 10`
        : null,
      lastReportId: rtReport?.id ?? null,
      monthlyCredits: rowCredits('rank_tracker'),
      detail: x.rankings.ladders.length ? `${plural(x.rankings.ladders.length, 'ladder')} · ${plural(x.rankings.ladders.reduce((t, l) => t + l.pages, 0), 'page')}` : null,
    }),
    base('site_tracker', true, null, {
      lastRunAt: lastIso(x.settings.tracking.lastRunAt, stReport?.receivedAt),
      // 2026-10-28: never the engine's raw status code ("gsc:ok ga4:off" reached clients); plain words by the same rules as every other screen
      lastResult: snap?.gsc.current
        ? `${snap.gsc.current.clicks} clicks · ${snap.gsc.current.impressions} impressions (28 days)`
        : x.settings.tracking.lastRunAt
          ? `Search Console ${gscNow(snap, x.settings.tracking).connected ? 'connected' : 'not connected'} · GA4 ${ga4Now(snap, x.settings.tracking).connected ? 'connected' : 'not connected'}`
          : null,
      lastReportId: stReport?.id ?? null,
      monthlyCredits: rowCredits('site_report'),
      detail: siteTrackerDetail(x),
    }),
    base('content_cadence', pagesPerWeek > 0, 'Pages a week is 0', {
      lastRunAt: lastIso(cadenceLogs[0]?.started_at, cadenceReport?.report.receivedAt),
      lastResult: cadenceLogs.length ? `${plural(cadenceLogs.length, 'page')} written in your cycles · ${cadenceLogs.filter((l) => l.status === 'published').length} published` : null,
      lastReportId: cadenceReport?.report.id ?? null,
      // keyword-first (plan §5.4): pages are counted only while a keyword the client chose has pages to write (level 3: always)
      monthlyCredits: rowCredits('blog_posts'),
      detail: pagesPerWeek ? `${plural(pagesPerWeek, 'page')} a week${writingNow ? '' : ', once you have chosen a keyword'}` : null,
    }),
    base('audit', m?.auditMonthly ?? true, 'Switched off in the monitor settings', {
      lastRunAt: lastIso(lastAudit?.auditedAt, auReport?.receivedAt),
      // CR17-C (client report 2026-11-17 C3): the audit score is Technical health, its grade always "(technical)"
      lastResult: lastAudit ? `${healthLabelFor(lastAudit.reportType)} ${lastAudit.healthScore}/100 (${technicalGrade(lastAudit.healthScore)?.label ?? lastAudit.grade}) · ${lastAudit.findings} findings` : null,
      lastReportId: auReport?.id ?? null,
      monthlyCredits: rowCredits('audit'),
      detail: m ? `up to ${m.auditPages} pages${m.auditJs ? ' · JavaScript' : ''}` : 'up to 200 pages',
    }),
  ];
  // R104: "last run" is the schedule's own last fire; on-demand results and missed due times are named as such
  const siteSince = (site.trackingStartedAt ?? site.createdAt)?.toISOString() ?? null;
  const automations = withCycleTruth(withScheduleTruth(automationsRaw, await scheduledHistory().catch(() => ({}) as Record<string, ExecutionSummary[]>), tz, new Date(now), siteSince), cyc.jobs);

  // ---------- calendar: the next 4 weeks ----------
  const calendar: PipelineData['calendar'] = [];
  const horizon = now + 28 * 864e5;
  for (const a of automations.filter((x) => x.state === 'on' && x.id !== 'ai_pulse')) {   // the daily pulse would fill the calendar: it is listed with the automations
    const info = AUTOMATIONS.find((i) => i.id === a.id)!;
    const s = info.schedule;
    if (s.kind === 'cycle') {
      // the website's own cycles: every one, or the monthly ones for a monthly job
      for (const c of cycles) if (Date.parse(c.at) <= horizon && (!s.monthlyOnly || c.monthly)) calendar.push({ at: c.at, automation: a.id });
      continue;
    }
    let at = nextScheduledRun(s, tz, new Date(now), intent);
    for (let i = 0; i < 6 && at && at.getTime() <= horizon; i++) {
      calendar.push({ at: at.toISOString(), automation: a.id });
      at = nextScheduledRun(s, tz, new Date(at.getTime() + 60_000), intent);
    }
  }
  calendar.sort((a, b) => a.at.localeCompare(b.at));

  // ---------- the content queue: the cadence mirror, run by run (cadence.ts) ----------
  const on = (id: AutomationId) => automations.find((a) => a.id === id && a.state === 'on');
  const cadenceOn = !!on('content_cadence');
  // the cycles the content cadence runs in (the coming 4 weeks): each one is planned with the engine's own rules, one after the other
  const cadenceCycles = cadenceOn ? cycles.filter((c) => Date.parse(c.at) <= horizon) : [];
  const weeks = simulateCadence(
    {
      domain: d,
      siteId: sid,
      siteStatus: status === 'paused' ? 'paused' : 'active',
      pagesPerWeek: cadenceOn ? pagesPerWeek : 0,
      ladders,
      queries,
      trends,
      logs,
      settings: settingsRows,
      history,
      aiTargets,
      aiPagesPerMonth: aiQuotaOf((monRows[0] ?? null) as Parameters<typeof aiQuotaOf>[0]),
      pages: sitePages,
      indexRows: settleIndexRows as unknown as Record<string, unknown>[],   // CR26 fix round (M5): the bundle's one bounded read
      services: servicesOf(engineSite, site.services),
      // F-KW: what the client said they sell (the app's "What do you sell?" and the engine row's declared_services), the menu pages, the
      // earlier cadence runs (R-K7 counts ladder starts from the previous one)
      declaredServices: declaredServicesOf(engineSite, site.services),
      navPages: navPagesOf(engineSite),
      cycleJobs: cyc.jobs,
      competitors: competitorsOf(engineSite, (monRows[0] ?? null) as Parameters<typeof competitorsOf>[1], site.competitors),
      aiBrands,
      skips,
      aiRankMode: monRows[0]?.ai_rank_mode,
      aiRankReserve: monRows[0]?.ai_rank_reserve,
      aiRankCache: airCache,
      ...(rankProtect ? { rankProtect } : {}),
      estPageUsd: estimateRunCost('keyword', { receiveContent: true, receiveReport: true }, costTable?.calibration ?? null),
      readiness,
    },
    cadenceCycles.map((c) => c.at),
    now,
    cadenceCycles.map((c) => cycleKey(sid, c.date)),
  );
  const week0 = weeks[0];
  const priced = clientQueueItem;
  const nextPicks = cadenceOn ? week0.picks.map(priced) : [];
  const queue = {
    next: nextPicks,
    later: week0.candidates.filter((c) => !nextPicks.some((p) => p.keyword === c.keyword)).slice(0, CADENCE.later).map(priced),
    waiting: waitingPages(logs, now, failedReq),
    suggestions: week0.suggestions.map(priced),
    paused: week0.pausedReason === 'pileup' ? { reason: 'pileup' as const, waiting: week0.waitingPublish, max: week0.config.maxWaiting } : null,
  };
  const cp = cadenceReport?.payload as { upcoming?: { keyword: string; source: string; why: string }[]; paused_reason?: string; waiting_publish?: number; max_waiting?: number } | undefined;

  // ---------- the growth loop ----------
  // CR17-H (Q4): the Improve stage counts the To do tab (what is waiting for Google, resolved or dismissed is not to do)
  const recs = await todoRecommendations(org, site, x, siteTasks, recommendQueue(site, x, siteTasks));
  const high = recs.filter((r) => r.priority === 'high').length;
  const ladderPages = x.rankings.ladders.reduce((t, l) => t + l.pages, 0);
  const ladderPublished = x.rankings.ladders.reduce((t, l) => t + l.published, 0);
  const strategy = recentReports.find((r) => r.stage === 'keyword_strategy');
  // TR28-A (H4): the one board of positions (the Overview's and the Rankings page's): each tracked search once, its freshest reading
  const board = overviewRankingsOf(x.rankings);
  const stages: PipelineStage[] = [
    {
      id: 'research',
      title: 'Research',
      state: ladders.length || strategy ? 'done' : 'waiting',
      headline: ladders.length ? `${plural(new Set(x.rankings.ladders.map((l) => l.headKeyword)).size, 'target keyword')}` : strategy ? 'Keyword strategy ready' : 'No target keyword yet',
      detail: ladders.length ? [...new Set(x.rankings.ladders.map((l) => l.headKeyword))].slice(0, 3).join(', ') : 'Find the keywords worth winning for your business',
      action: ladders.length ? { label: 'More keywords', mode: 'discover' } : { label: 'Find keywords', mode: 'discover' },
    },
    {
      id: 'plan',
      title: 'Plan',
      state: ladderPages ? 'done' : 'waiting',
      headline: ladderPages ? `${ladderPages} pages planned` : 'No ladder yet',
      detail: ladderPages ? `${ladderPublished} published · from long-tail pages up to the head term` : 'A keyword ladder turns one target into a page plan',
      action: { label: ladderPages ? 'Plan another ladder' : 'Plan a ladder', mode: 'ladder' },
    },
    {
      id: 'write',
      title: 'Write',
      state: pagesPerWeek ? 'active' : 'waiting',
      headline: pagesPerWeek ? `${plural(pagesPerWeek, 'page')} a week` : 'Weekly pages off',
      detail: queue.next.length
        ? `Next: ${queue.next.map((q) => q.keyword).join(', ')}`
        : week0.waitingForKeyword
          ? 'Waiting for your first keyword: nothing is written until you choose one'
          : queue.later.length
            ? `${queue.later.length} topics ready`
            : 'No topics yet: choose a keyword to be found for',
      action: week0.waitingForKeyword ? { label: 'Choose a keyword', page: 'pipeline/new' } : { label: 'Pages a week', page: 'settings/tracking' },
    },
    publishStage(queue.waiting, x.content.items.filter((c) => c.status === 'published').length),
    {
      id: 'track',
      title: 'Track',
      state: active ? 'active' : 'waiting',
      headline: board.top50 || board.out ? `${board.top10} keywords in the top 10` : active ? 'Tracking every week' : 'Not tracked yet',
      detail: `${board.keywords} keywords checked · Search Console ${gscNow(x.search.snapshot, x.settings.tracking).connected ? 'connected' : 'not connected'}`,
      action: { label: 'Rankings', page: 'rankings' },
    },
    {
      id: 'monitor',
      title: 'Monitor',
      state: active ? 'active' : 'waiting',
      headline: lastAudit ? `${healthLabelFor(lastAudit.reportType)} ${lastAudit.healthScore}/100` : 'No audit yet',
      detail: [lastAi ? `AI named ${formatPercent(lastAi.mentionRate, 0)}` : null, lastBl ? `${lastBl.unionDomains ?? lastBl.referringDomains} linking sites` : null].filter(Boolean).join(' · ') || 'AI answers, backlinks and technical health',
      action: { label: 'Technical health', page: 'technical' },
    },
    {
      id: 'improve',
      title: 'Improve',
      state: high ? 'attention' : recs.length ? 'active' : 'done',
      headline: `${plural(recs.length, 'recommendation')}`,
      detail: high ? `${high} high priority` : 'Nothing urgent',
      action: { label: 'Recommendations', page: 'recommendations' },
    },
  ];

  // ---------- keyword ladders: cards, Needs you, this week ----------
  const runningHere = runningForSite([...running, ...cycleRunning(cyc.jobs, String(cyc.row?.current_key ?? ''))], automations, intent);
  // the last Monday run said the pile-up guard held, and nothing was published since
  const lastAt = cadenceReport?.report.receivedAt ?? '';
  const lastRunPileup =
    cadenceOn && cp?.paused_reason === 'pileup' && lastAt && now - Date.parse(lastAt) < 8 * 864e5 && !logs.some((l) => String(l.published_at || '') > lastAt)
      ? { at: lastAt, waiting: Number(cp.waiting_publish) || 0, max: Number(cp.max_waiting) || week0.config.maxWaiting }
      : null;
  const build = buildLadders(
    { ladders, history, logs, queries, settings: settingsRows, ...app, siteCountry: String(site.country ?? ''), inventory: sitePages, rankStates: rankProtect?.states ?? null, rankDecisions: rankProtect?.decisions ?? null, rankLookAfter: rankProtect ? lookAfterLadders(rankProtect) : null },   // RANK PROTECTION A2: `fell` (on only); LADDER PACKAGE: the market line; CR23: the page plan reads the inventory
    { ...cadenceSchedule(weeks, cadenceOn), cadenceRuns: cadenceCycles.map((c) => c.at), rankNextAt: on('rank_tracker')?.nextRunAt ?? null, lastRunPileup, held: readiness.ready ? null : READINESS_REASON },
    { pageCredits: measured?.pageCredits ?? null, timeZone: String(site.timezone ?? '') },   // TR28-C (M11); LT TR-H2: draft ages in the website's calendar days
  );
  // keyword-first: the autopilot's own Needs-you items (the keyword to choose, a proposal, a paused ladder, the level)
  // every ladder is won or has no page left to write: the client chooses the next keyword (a paused ladder is the client's own pause)
  // CR23-L: a ladder with no pages left has its own item (its ways forward), so it is not "done" here
  const laddersDone = build.cards.length && !build.cards.some((c) => (c.counts.planned > 0 && c.status !== 'won') || c.status === 'no_pages_left')
    ? { head: (build.cards.find((c) => c.status === 'won') ?? build.cards[0]).head, won: build.cards.some((c) => c.status === 'won') }
    : null;
  const approvedCount = skips.filter((r) => String(r.decision) === 'approve').length;
  const dropped = site.autopilotDroppedAt ? { at: site.autopilotDroppedAt, from: site.autopilotDroppedFrom ?? 2 } : null;
  const autopilotItems = autopilotNeedsYou({
    level: week0.level,
    waitingForKeyword: week0.waitingForKeyword && verified,
    laddersDone,
    proposals,
    rechecks,
    dropped,
    nudge: nudgeDue({ level: week0.level, published: published.length, approved: approvedCount, dropped: !!dropped }),
    researching: ownRuns.some((r) => r.mode === 'discover'),
  });
  // P1: the profile and the facts the first page waits for, or (once both are on file) a first page that can be written at once
  const profileItems = profileNeedsYou({ readiness, plan: week0, anyWritten: logs.length > 0, priced: (q) => priced(q) });
  // AI-FOCUS (2026-10-27): the AI question panel's own decisions for the owner (most questions off the keywords they work on; a ladder the panel
  // has no room for, with the price of a bigger panel) - the same warnings as the website's banner, where Accept and "Keep these questions" are
  const aiPanelItems = await import('./consistency').then((m) => m.standingWarnings(org, site)).then((r) => aiPanelNeedsYou(r.warnings)).catch(() => [] as NeedsYouItem[]);
  const needsYou = sortNeedsYou([...connectionNeeds(site, x, status), ...profileItems, ...autopilotItems, ...failedRuns(app.runs), ...refusedPlans(recentReports), ...heldPages(recentReports, app.runs), ...ladderNeedsYou(build, await settingsRow()), ...aiPanelItems, ...siteTaskNeedsYou(siteTasks ?? []), ...(verified ? kiNeedsYou(await kiForRecs(site).catch(() => null), closeToPageOneCount(x.search)) : []), ...(verified && rankProtect ? await rankFallNeedsYou(site).catch(() => [] as NeedsYouItem[]) : []), ...clickNeedsYou(x.clicks)]);
  const thisWeek = thisWeekItems({ automations, calendar, running: runningHere, queue, plan: week0, x, build, tz, cycles });
  const autopilot: PipelineAutopilot = {
    level: week0.level,
    waitingForKeyword: week0.waitingForKeyword,
    reason: week0.reason,
    suggestions: queue.suggestions,
    refused: week0.refused.map((r) => ({ keyword: r.keyword, source: r.source, reason: r.reason, detail: r.detail })),
    dropped: dropped ? { at: dropped.at.toISOString(), from: dropped.from } : null,
    notChosen: week0.ladders.filter((l) => l.role === 'not_chosen').map((l) => l.id),
  };
  const month = new Date().toISOString().slice(0, 7);
  // TR28-A (H4): the hero's "Keywords in the top 10" is the Overview's count (the one board), not a second sum over the ladder cards
  const top10 = overviewRankingsOf(x.rankings).top10;

  // CR23 D9 / CR23-R2 M3: archived and deleted ladders write nothing and claim no search
  const inactiveLadders = new Set(settingsRows.filter((r) => ['archived', 'deleted'].includes(String(r.status ?? '').toLowerCase())).map((r) => String(r.ladder_id)));
  const data: PipelineData = {
    timezone: tz,
    tracking: { status, verified, reportsToThisApp: x.settings.tracking.reportsToThisApp, engineEmails: config.engineEmails },
    stages,
    automations,
    queue: {
      pagesPerWeek,
      next: queue.next,
      later: queue.later,
      waiting: queue.waiting,
      suggestions: queue.suggestions,
      paused: cadenceOn ? queue.paused : null,
      engineUpcoming: cp?.upcoming ?? [],
      engineUpcomingAt: cadenceReport?.report.receivedAt ?? null,
    },
    calendar,
    activity: recentReports.filter((r) => r.scheduled).slice(0, 15),
    // B4: the website's line of the Credits page's forecast (its rows, research refresh included), 0 while a person has paused it
    monthlyCredits: automations.some((a) => a.state === 'on') ? (measured?.monthly ?? creditsOfUsd(forecastRows.reduce((t, r) => t + r.usd, 0))) : 0,
    // a schedule run covers this website only while its automation is on for it
    running: runningHere,
    activeRuns: ownRuns,
    written: writtenPages(logs, ladders, Date.now(), failedReq, app.runs),
    // CR17 (Q3, client report 2026-11-17): the write form's AI notice decides on the AI visibility page's own pages and stored questions
    ...(() => {
      // CR17 review R5 L7: the one next AI check (aiSchedule.ts), the date the AI visibility page shows too
      const aiNext = nextAiCheckOf(automations);
      const aiQ = new Map(app.runs.filter((r) => r.requestId && r.aiQuestion).map((r) => [String(r.requestId), { targetId: r.aiTargetId ?? '', question: r.aiQuestion ?? '' }]));
      const dec = aiDecisionInputs({ logs, ladders, aiRuns: { questions: aiQ, failed: failedReq }, moves: watchRows, market: site.country ?? '', nextAiCheck: aiNext });
      return { aiPages: dec.written, aiTargets: aiTargets.map((t) => targetStat(t, logs, false, dec)), ...(aiNext ? { nextAiCheck: aiNext } : {}) };
    })(),
    ladders: ladderSummaries(ladders, build.existingPages, inactiveLadders),
    ownedPages: ownedPagesOf(ladders, logs, inactiveLadders, site.country ?? ''),   // CR23 D9 + R3: the pages that belong to a search (the form's "your page for S" warning), in the website's market
    settlingPages: settlingPagesOf(logs, ladders, settleIndexRows, Date.now(), x.settleCons ?? null),   // CR26 (I2): the write form's "give Google time" warning
    ladderCards: build.cards,
    needsYou,
    thisWeek,
    summary: {
      publishedThisMonth: logs.filter((l) => String(l.published_at || '').startsWith(month)).length,
      top10,
      clicks28d: build.clicks28d,
      creditsUsedThisMonth: creditsUsed,
    },
    automation: build.automation,
    detected: detectedFeed(app.detected ?? [], build.cards),
    autoStartEnabled: config.autoStartLadders,
    // D9: the content job says what it wrote, or why it wrote nothing, from its cycle's content report
    cycle: siteCycleView(site, cyc.row, cyc.jobs, now, 'viewer', contentCycleNote(cadenceReport?.payload as Record<string, unknown> | undefined)),
    autopilot,
    // P1: is the website ready for a written page (the author profile and the business facts), and what is missing
    readiness,
    siteTasks: siteTasks ?? [],
    // RP fix-app3 (REVIEW_VERIFY L-4): Coming up reads the rank states only for a website that is on (rankHoldRowsFor answers only then)
    rankProtectOn: !!rankProtect,
  };
  // G12 / G29: the rows the ladder detail marks its charts and states its lineage from (already read for the pipeline)
  return { data, ladders: build, rows: { logs, queries, audits: x.technical.audits } };
}
