import { and, eq, isNull, sql } from 'drizzle-orm';
import { COST_TABLE, costKeys, creditsFor, estOf, isKiRunMode, ledgerBreakdown, n8nSiteId, PULSE_BILLING, type CostCertainty, type CostKey, type ModeId, type PulseBilling } from '@seo/shared';
import { db, schema } from '../../db';
import { rows as n8nRows } from '../../n8n/client';
import { cachedCalibration } from '../engineCost';
import { KI_STAGE_LIST } from '../ki';
import { callbackCostCountsForRun, SCHEDULED_STAGES } from '../runs';
import { addCreditEntry } from './credits';
import { settingsRow } from './settings';
import { execRows, tsv } from './sqlRows';

// ---------------------------------------------------------------------------------------------------------------------------------
// What every operation cost us, one row per settled cost unit (`cost_events`), and the credits it used.
//
// Sources, in the order they are trusted:
//   1. engine, a settled row of the engine's own run ledger (n8n Data Table `seo_run_ledger`, status `done`): Claude (`ai_usd`) and
//                 DataForSEO (`dfs_usd`) as the run settled them, with how much of it was estimated. One event per execution id.
//   2. app, an app run the ledger does not cover (the ledger could not be read, or no row of it can be tied to the run an hour
//                 after it finished): the run's settled `actual_cost_usd`, split as below.
//   3. keyword_check, the app's keyword checks (the engine reported their cost on the answer; its `assess` rows keyed `app:<company>`
//                 are left out of 1., so each check is counted once).
//
// Which app run an engine row belongs to. `runs.request_id` is the id of the engine's API front door (SEOagentAPIentry,
// n8n/seo-agent/build_api.py `request_id = $execution.id`), NOT the execution that does the work and writes the ledger row (the main
// workflow, a monitor, a spawned ladder page, each its own execution id). What ties them is the callbacks: every callback names the
// execution that built it (`execution_id`; monitors also `run_ledger.run_id`, v5/code/_ledger_cb.js) and carries the run's
// `request_id`, so a report stored on a run maps that execution id to the run. Only callbacks whose spend counts for the run
// (`callbackCostCountsForRun`: never a schedule's report that reuses an old run's request id) are used. `runs.request_id` itself is
// kept as a second key for an engine that writes its ledger row under the front door's id.
//
// Attribution of an engine row, in order: its execution id maps to an app run (above) -> that run's company, website and person (origin
// app); its key is `parent:<execution id>` (an on-demand monitor started by a run) -> whatever the parent resolves to; its key is
// `app:<company id>` -> that company, when the company existed by then; else its `domain` (or the `site_...` id in an internal key such as
// `cadence:site_x`) is a website verified BEFORE the row settled, of a company created before it -> that company (origin schedule);
// else unattributed (org null). A cost made unattributed by its company's deletion (`detached_from`) is never attributed again.
//
// Platform spend, never a company's (prod review 2026-11-12, S2-01): a keyword-intelligence run (mode competitors / keyword_research) that is
// not tied to an app run is billed to nobody when its callbacks say it was our team's Trial (`mode: trial`, stored as `summary.trial`), or
// when no callback of it ever reached the app (nothing was delivered). Its ledger key is still `app:<company>` (the front door's caller key),
// which is why the key alone may not decide it. A client's own KI run always has an app run (quoted; a Trial app run is quoted 0).
//
// A final version (S2-02): the engine's Page Finalize row (mode page_finalize, key `schedule:page_finalize`, only a domain) is reached only
// through its webhook, which the app calls for a "Final version" run, a live page grade, or our team calls by hand. It is tied to the app
// finalize run of the same website whose call it was (its row started between 2 minutes before the run and 5 minutes after the run ended,
// the nearest one), so the run is charged once, from the engine's figure, within its quote (a free re-make: 0). A row tied to no finalize
// run (a live grade, a test of ours) is platform spend: never the website's through its domain, never autopilot.
//
// No double count: an engine event and an app event never stand for the same run. Rows stored before their run could be tied are
// linked on every sync (back-fill). Before an app run is counted from its own figure, an unlinked engine event keyed `app:<company>`
// that started within the run's window (2 minutes before it to 5 minutes after it finished) is linked to it instead, the engine's
// figure is preferred. When an engine row is tied to a run that already has an app event, the app event is deleted and the credits it
// used are given back (`reprice:` entry, dated at the original event) before the engine event debits its own. A row the engine settles
// again with a different figure (new `settled_at`) updates its event, and the credit difference is written as its own entry
// (`cost:<key>:<settled_at>`).
//
// Splitting an app run's settled cost: by the run_ledger of the callbacks that counted for it (the same callbacks `actual_cost_usd` was
// summed from) when they add up to it; else, when the run reported search data only (`actual_cost_partial`), all of it is DataForSEO and
// the Claude part is 'not reported'; else it is split by the engine's cost table for that mode (the share of Claude in what the mode
// reserves) and marked 'estimated', never presented as measured.
// ---------------------------------------------------------------------------------------------------------------------------------

export interface LedgerRow {
  run_id?: unknown;
  key?: unknown;
  mode?: unknown;
  status?: unknown;
  settled_usd?: unknown;
  ai_usd?: unknown;
  dfs_usd?: unknown;
  measured_usd?: unknown;
  estimated_usd?: unknown;
  domain?: unknown;
  created_at?: unknown;
  settled_at?: unknown;
  dfs_balance?: unknown;
  dfs_balance_end?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown) => (v == null ? '' : String(v).trim());
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
const date = (...vs: unknown[]): Date | null => {
  for (const v of vs) {
    if (!v) continue;
    const d = v instanceof Date ? v : new Date(String(v));
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Attribution {
  orgId: string | null;
  siteId: string | null;
  userId: string | null;
  runId: string | null;
  origin: 'app' | 'schedule';
}

export interface RunRef {
  id: string;
  orgId: string;
  siteId: string | null;
  userId: string | null;
  /** keyword-first: a run the system started on the owner's behalf (a level-3 ladder, a research refresh: `input.autoStart`) is
   *  autopilot spend, like a schedule's, not on-demand */
  auto?: boolean;
  /** the run's mode (D3: a `track` run's Site Tracker child is the website's first weekly site report, autopilot spend) */
  mode?: string;
}

export interface Lookups {
  /** app runs by an engine execution id (from their callbacks) or by their own request id */
  runsByExec: Map<string, RunRef>;
  /** verified websites by domain and by the engine's site id (`site_...`), with when they were verified */
  sitesByDomain: Map<string, { id: string; orgId: string; verifiedAt: Date }>;
  sitesByEngineId: Map<string, { id: string; orgId: string; verifiedAt: Date }>;
  /** every company, with when it was created */
  orgs: Map<string, Date>;
  /** attribution of engine rows already stored (for `parent:` rows whose parent is not in this read) */
  stored: Map<string, Attribution>;
  /** S2-01: KI executions whose callbacks say Trial (our team's check): never billed to a company */
  kiTrialExecs?: Set<string>;
  /** S2-01: KI executions that sent the app at least one callback; when given, a KI row not in it was never delivered: not billed */
  kiReportedExecs?: Set<string>;
  /** S2-02: page_finalize executions tied to the app finalize run that called them (not yet stored rows only) */
  finalizeRuns?: Map<string, RunRef>;
}

const NONE: Attribution = { orgId: null, siteId: null, userId: null, runId: null, origin: 'schedule' };
const fromRun = (r: RunRef): Attribution => ({ orgId: r.orgId, siteId: r.siteId, userId: r.userId, runId: r.id, origin: r.auto ? 'schedule' : 'app' });

/** keyword-first: a run the system started on the owner's behalf (a level-3 ladder, a keyword research refresh) */
export const autoRun = (input: Record<string, unknown> | null | undefined): boolean => input?.autoStart === true;

/** when the row's money was spent (its settle), for the "existed / verified by then" rules */
export const occurredOf = (row: LedgerRow): Date => date(row.settled_at, row.updatedAt, row.created_at, row.createdAt) ?? new Date();

/** Who caused one engine ledger row (see the header). `batch` = the other rows of this read, by execution id. */
export function attributeLedgerRow(row: LedgerRow, lk: Lookups, batch: Map<string, LedgerRow> = new Map(), seen: Set<string> = new Set()): Attribution {
  const runId = str(row.run_id);
  const key = str(row.key);
  const at = occurredOf(row);
  const run = runId ? lk.runsByExec.get(runId) : undefined;
  if (run) return fromRun(run);
  // S2-01: a KI run with no app run is a client's charge only when it reported to the app and was not our team's Trial
  if (isKiRunMode(str(row.mode)) && (lk.kiTrialExecs?.has(runId) || (lk.kiReportedExecs && !lk.kiReportedExecs.has(runId)))) return NONE;
  // S2-02: a final version (and a set of title options) is charged through its app run only
  if (CALLED_MODES[str(row.mode)]) {
    const fin = runId ? lk.finalizeRuns?.get(runId) : undefined;
    return fin ? fromRun(fin) : NONE;
  }
  const parent = key.startsWith('parent:') ? key.slice(7) : '';
  // A20 (2026-10-23, AI visibility app audit): a split run (500 questions x 9 engines = 7 executions, each `parent:` of the one before)
  // is followed to its first execution however long the chain; a cycle stops at a visited id, never at a fixed depth (it was 5, so the
  // 7th part of such a run fell through to the domain and was billed as schedule spend outside the run's quote)
  if (parent && !seen.has(parent) && seen.size < 1000) {
    if (runId) seen.add(runId);
    seen.add(parent);
    const pr = lk.runsByExec.get(parent);
    // D3 (paid pre-launch run 2026-10-21): "Track my site" starts the Site Tracker as its child (`parent:<track exec>`, ce144671); that run
    // is the website's first weekly site report, autopilot spend like every weekly report (app/docs/CREDITS.md), never an on-demand
    // charge under the Track run's quote of 0
    if (pr && pr.mode === 'track') return { orgId: pr.orgId, siteId: pr.siteId, userId: null, runId: null, origin: 'schedule' };
    if (pr) return fromRun(pr);
    const inBatch = batch.get(parent);
    if (inBatch) {
      const a = attributeLedgerRow(inBatch, lk, batch, seen);
      if (a.orgId) return a;
    }
    const st = lk.stored.get(parent);
    if (st?.orgId) return st;
  }
  const existed = (orgId: string) => {
    const c = lk.orgs.get(orgId);
    return !!c && at.getTime() >= c.getTime();
  };
  const app = key.match(/^app:([0-9a-f-]{36})$/i);
  if (app && UUID.test(app[1]) && existed(app[1].toLowerCase())) return { ...NONE, orgId: app[1].toLowerCase(), origin: 'app' };
  const domain = str(row.domain).toLowerCase().replace(/^www\./, '');
  const sid = key.match(/(site_[a-z0-9-]+)/i)?.[1]?.toLowerCase();
  const site = (domain && lk.sitesByDomain.get(domain)) || (sid ? lk.sitesByEngineId.get(sid) : undefined);
  // a website verified after the money was spent did not cause it (its domain may have had another owner then)
  if (site && at.getTime() >= site.verifiedAt.getTime() && existed(site.orgId)) return { orgId: site.orgId, siteId: site.id, userId: null, runId: null, origin: 'schedule' };
  return NONE;
}

/** the engine's ledger mode of a Page Finalize call (build_monitors.py `FN.run_ledger('page_finalize', ...)`) */
export const FINALIZE_MODE = 'page_finalize';
/** engine calls the app waits for, whose ledger row carries only a domain: engine mode -> the mode of the app run that called it
 *  (`snippet_write`: CLICKS TO WIN 2026-12-27, build_monitors.py `SN.run_ledger('snippet_write', ...)`) */
const CALLED_MODES: Record<string, string> = { [FINALIZE_MODE]: 'finalize', snippet_write: 'snippet_options' };

/** an app finalize run as the matching reads it */
export interface FinalizeRunRef extends RunRef {
  domain: string;
  createdAt: Date;
  completedAt: Date | null;
}
const bareHost = (d: unknown) => str(d).toLowerCase().replace(/^www\./, '');
/** the window of an app finalize run in which its engine row starts (the call is made right after the run is created; it times out at 5 min) */
const FIN_BEFORE_MS = 2 * 60_000;
const FIN_AFTER_MS = 5 * 60_000;
const FIN_OPEN_MS = 15 * 60_000;

/**
 * S2-02: which app finalize run each page_finalize engine row belongs to. Each run takes at most one row: the one of its website whose start
 * is nearest the run's start, within the run's window. Pure.
 */
export function matchFinalizeRows(rows: LedgerRow[], runs: FinalizeRunRef[]): Map<string, RunRef> {
  const out = new Map<string, RunRef>();
  const pairs: { exec: string; run: FinalizeRunRef; gap: number }[] = [];
  for (const row of rows) {
    const mode = CALLED_MODES[str(row.mode)];
    if (!mode) continue;
    const exec = str(row.run_id);
    const start = date(row.created_at, row.createdAt);
    const host = bareHost(row.domain);
    if (!exec || !start || !host) continue;
    // review N1 (2026-11-12): a live page grade costs $0 and runs every 10 minutes; it never takes a final version's place (the engine row
    // cannot tell the two apart until it carries the app's request id)
    const c = engineCost(row);
    if (c.claudeUsd + c.dataforseoUsd <= 0) continue;
    for (const run of runs) {
      if (bareHost(run.domain) !== host || (run.mode ?? 'finalize') !== mode) continue;
      const from = run.createdAt.getTime() - FIN_BEFORE_MS;
      const to = (run.completedAt?.getTime() ?? run.createdAt.getTime() + FIN_OPEN_MS) + FIN_AFTER_MS;
      const t = start.getTime();
      if (t >= from && t <= to) pairs.push({ exec, run, gap: Math.abs(t - run.createdAt.getTime()) });
    }
  }
  pairs.sort((a, b) => a.gap - b.gap);
  const taken = new Set<string>();
  for (const p of pairs) {
    if (out.has(p.exec) || taken.has(p.run.id)) continue;
    out.set(p.exec, { id: p.run.id, orgId: p.run.orgId, siteId: p.run.siteId, userId: p.run.userId, auto: p.run.auto, mode: p.run.mode });
    taken.add(p.run.id);
  }
  return out;
}

/** the money of one engine row: Claude, the part of it that is an estimate, DataForSEO, and how sure the total is */
export function engineCost(row: LedgerRow): { claudeUsd: number; claudeEstimatedUsd: number; dataforseoUsd: number; certainty: CostCertainty } {
  const aiReported = num(row.ai_usd);
  const claude = Math.max(0, aiReported ?? num(row.settled_usd) ?? 0);
  const dfs = Math.max(0, num(row.dfs_usd) ?? 0);
  const total = claude + dfs;
  const est = num(row.estimated_usd);
  const measured = num(row.measured_usd);
  // a row settled before the engine split its money (2026-10-13, G23: no ai_usd, measured_usd or estimated_usd) carries the per-mode
  // reservation in settled_usd: every cent of it is an estimate
  if (aiReported == null && est == null && measured == null)
    return { claudeUsd: r6(claude), claudeEstimatedUsd: r6(claude), dataforseoUsd: r6(dfs), certainty: total > 0 ? 'estimated' : 'measured' };
  const e = Math.max(0, est ?? 0);
  const m = Math.max(0, measured ?? 0);
  // `estimated_usd` covers both providers; the engine estimates Claude far more often than DataForSEO (only a crawl's quote), so the
  // estimated part is laid on Claude first, never beyond it
  const claudeEst = Math.min(claude, e);
  const certainty: CostCertainty = total <= 0 ? 'measured' : e <= 1e-9 ? 'measured' : m <= 1e-9 ? 'estimated' : 'partly estimated';
  return { claudeUsd: r6(claude), claudeEstimatedUsd: r6(claudeEst), dataforseoUsd: r6(dfs), certainty };
}

/** the engine's own rows of the app's keyword checks (counted from keyword_checks instead) */
export const isAppKeywordCheckRow = (row: LedgerRow) => str(row.mode) === 'assess' && /^app:/i.test(str(row.key));

// ---------------------------------------------------------------------------------------------------------------------------------
// CR17-I (client report 2026-11-17, M2): the daily AI pulse asks every website's panel in ONE execution, whose ledger row (key
// `schedule:ai_pulse`) carries no domain, so its cost was tied to nobody: the websites' cost and forecast missed it on every day the pulse
// covered two websites (it was tied only on days it covered one). The pulse writes one `seo_ai_daily` row per website with that website's
// own cost (`cost_usd`, run_id `pulse_<date>_<host>`, checked_at = the execution's start), so the execution's cost is split by those rows:
// one cost event per website (`engine:<execution>#<host>`), each tied to its website like a single-site pulse. Whether a share is CHARGED in
// credits stays the owner's decision (shared/src/billing.ts PULSE_BILLING; default: as before, a shared run is not charged).
// ---------------------------------------------------------------------------------------------------------------------------------

/** a `seo_ai_daily` row as the split reads it */
export interface PulseDayRow {
  domain?: unknown;
  run_id?: unknown;
  checked_at?: unknown;
  cost_usd?: unknown;
  createdAt?: unknown;
}

/** a scheduled pulse execution that covered several websites (no domain on its ledger row) */
export const isSharedPulseRow = (row: LedgerRow) => str(row.mode) === 'ai_pulse' && !str(row.domain) && !/^(parent|app):/i.test(str(row.key));

/** the separator of a share's id: `<execution id>#<host>` (an execution id never carries one) */
export const SHARE_SEP = '#';

const PULSE_WINDOW_MS = 10 * 60_000;

/**
 * Each website's share of one shared pulse execution, from the pulse's own per-website rows of that run (their checked_at within ten
 * minutes of the execution, run_id `pulse_...`): its cost over the rows' total, or an equal share when no row carries a cost. [] when no row
 * matches (the execution then stays as it was: unattributed). Pure.
 */
export function pulseShares(row: LedgerRow, days: readonly PulseDayRow[]): { domain: string; share: number }[] {
  const start = date(row.created_at, row.createdAt);
  const end = date(row.settled_at, row.updatedAt) ?? start;
  if (!start || !end) return [];
  const by = new Map<string, number>();
  for (const d of days) {
    const host = bareHost(d.domain);
    const at = date(d.checked_at, d.createdAt);
    if (!host || !at || !/^pulse_/i.test(str(d.run_id))) continue;
    if (at.getTime() < start.getTime() - PULSE_WINDOW_MS || at.getTime() > end.getTime() + PULSE_WINDOW_MS) continue;
    by.set(host, (by.get(host) ?? 0) + Math.max(0, num(d.cost_usd) ?? 0));
  }
  const total = [...by.values()].reduce((t, v) => t + v, 0);
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([domain, c]) => ({ domain, share: total > 0 ? c / total : 1 / by.size }));
}

/** whether a pulse cost event is charged in credits (PULSE_BILLING): `share` = it is a website's share of a shared execution */
export function pulseCharged(share: boolean, billing: PulseBilling = PULSE_BILLING): boolean {
  return billing === 'all' || (billing === 'single_site' && !share);
}

async function readPulseDays(sinceIso: string): Promise<PulseDayRow[]> {
  return n8nRows<PulseDayRow>('aiDaily', { filters: [{ columnName: 'checked_at', condition: 'gte', value: sinceIso }], max: 20_000, fresh: true });
}


/** The Claude / DataForSEO split of an app run's settled cost (see the header for the rule). */
export function splitAppRun(
  run: { mode: string; input: Record<string, unknown>; actualCostUsd: number; actualCostPartial: boolean; actualCostEstimated: boolean },
  reports: { stage: string; payload: Record<string, unknown> }[],
): { claudeUsd: number; claudeEstimatedUsd: number; dataforseoUsd: number; certainty: CostCertainty } {
  const total = Math.max(0, run.actualCostUsd);
  let claude = 0;
  let claudeEst = 0;
  let dfs = 0;
  let any = false;
  const states = new Set<string>();
  for (const r of reports) {
    if (!callbackCostCountsForRun(r.stage, r.payload)) continue;
    const p = r.payload ?? {};
    const direct = num(p.cost_usd);
    const b = ledgerBreakdown(p.run_ledger, direct);
    if (b.total == null) continue;
    any = true;
    dfs += b.data.usd ?? 0;
    claude += b.model.usd ?? 0;
    const l = (p.run_ledger ?? {}) as Record<string, unknown>;
    const aiCost = (l.ai_cost ?? {}) as Record<string, unknown>;
    if (b.model.state === 'estimated') claudeEst += b.model.usd ?? 0;
    else if (b.model.state === 'partly estimated') claudeEst += num(aiCost.estimated_usd) ?? 0;
    states.add(b.model.state);
    states.add(b.data.state);
  }
  if (any && Math.abs(claude + dfs - total) <= Math.max(0.0005, total * 0.001)) {
    const certainty: CostCertainty = states.has('not reported')
      ? 'not reported'
      : states.has('partly estimated') || (states.has('estimated') && states.has('measured'))
        ? 'partly estimated'
        : states.has('estimated')
          ? 'estimated'
          : 'measured';
    return { claudeUsd: r6(claude), claudeEstimatedUsd: r6(Math.min(claude, claudeEst)), dataforseoUsd: r6(dfs), certainty };
  }
  if (run.actualCostPartial) return { claudeUsd: 0, claudeEstimatedUsd: 0, dataforseoUsd: r6(total), certainty: 'not reported' };
  // no usable split: the share of Claude in what this mode reserves (the engine's own figures when read, else the shipped table)
  let ai = 0;
  let data = 0;
  try {
    const cal = cachedCalibration();
    for (const k of costKeys(run.mode as ModeId, run.input ?? {})) {
      if (!(k in COST_TABLE)) continue;
      ai += estOf('ai', k as CostKey, cal).usd;
      data += estOf('dfs', k as CostKey, cal).usd;
    }
  } catch {
    /* an unknown mode: no ratio */
  }
  const share = ai + data > 0 ? ai / (ai + data) : 0;
  const c = r6(total * share);
  return { claudeUsd: c, claudeEstimatedUsd: c, dataforseoUsd: r6(total - c), certainty: 'estimated' };
}

/** A keyword check's cost: the engine's answer is DataForSEO plus one Haiku call at list price (Assess_Response.js), so the Claude
 *  part is that call (an estimate, as the engine itself labels it) and the rest DataForSEO. A check whose answer carried no cost is
 *  held at the app's estimate: wholly estimated. */
export const KEYWORD_CHECK_CLAUDE_USD = 0.0033;
export function splitKeywordCheck(costUsd: number, reported: boolean): { claudeUsd: number; claudeEstimatedUsd: number; dataforseoUsd: number; certainty: CostCertainty } {
  const total = Math.max(0, costUsd);
  const c = Math.min(total, KEYWORD_CHECK_CLAUDE_USD);
  return { claudeUsd: r6(c), claudeEstimatedUsd: r6(c), dataforseoUsd: r6(total - c), certainty: reported ? (total - c > 0 ? 'partly estimated' : 'estimated') : 'estimated' };
}

// ---------------------------------------------------------------------------------------------------------------------------------

export interface SyncResult {
  ok: boolean;
  ledgerReadable: boolean;
  ledgerRows: number;
  engineEvents: number;
  appEvents: number;
  keywordEvents: number;
  superseded: number;
  debits: number;
  note: string;
}

export interface SyncOptions {
  /** replaces the n8n read (tests); `since` = the settled_at the read starts at (null = everything); throw to simulate an unreachable engine */
  readLedger?: (since: string | null) => Promise<LedgerRow[]>;
  /** re-read the whole ledger, not only what settled since the last read (manual "sync now" with ?full=1; also once a day) */
  full?: boolean;
  /** an app run is written from its own figure once it finished this long ago and no engine row can be tied to it (ledger readable) */
  appGraceMinutes?: number;
  /** CR17-I: replaces the read of the pulse's per-website rows (`seo_ai_daily`, tests) */
  readPulseDays?: (sinceIso: string) => Promise<PulseDayRow[]>;
}

const INCREMENTAL_MAX = 50_000;
const FULL_MAX = 200_000;
const READ_TIMEOUT_MS = 120_000;
const DAY_MS = 86_400_000;

/** the engine's settled rows; `since` reads only what settled from then on (sorted by settled_at), null reads them all */
async function readEngineLedger(since: string | null): Promise<LedgerRow[]> {
  const filters: { columnName: string; condition: 'eq' | 'gte'; value: string }[] = [{ columnName: 'status', condition: 'eq', value: 'done' }];
  if (since) filters.push({ columnName: 'settled_at', condition: 'gte', value: since });
  return Promise.race([
    n8nRows<LedgerRow>('runLedger', { filters, sortBy: since ? 'settled_at:asc' : 'created_at:asc', max: since ? INCREMENTAL_MAX : FULL_MAX, fresh: true }),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timed out')), READ_TIMEOUT_MS).unref?.()),
  ]);
}

let running: Promise<SyncResult> | null = null;

/** One sync; a second call while one is going waits for it (and the advisory lock makes concurrent servers safe too). */
/** AUDIT D-5: how far back the sync keeps trying to tie a stored event to an app run. Callbacks arrive within hours; scheduled
 *  executions never get an app run, so without a limit every one of them was looked up again on every pass, for ever (the id list
 *  and the reports scan grew with the platform's whole history). An event still untied after two weeks will not be tied. */
export const BACKFILL_WINDOW_MS = 14 * 86_400_000;

export function syncCosts(opts: SyncOptions = {}): Promise<SyncResult> {
  if (running) return running;
  running = doSync(opts).finally(() => {
    running = null;
  });
  return running;
}

/** the callbacks whose spend counts for their run (never a schedule's report that reuses an old run's request id), as SQL */
const countsForRun = sql`r.run_id is not null and r.stage not in (${sql.join(SCHEDULED_STAGES.map((s) => sql`${s}`), sql`, `)}) and coalesce(r.payload->>'on_demand', '') <> 'false'`;

async function doSync(opts: SyncOptions): Promise<SyncResult> {
  const grace = opts.appGraceMinutes ?? 60;
  const st0 = await settingsRow();
  const full = !!opts.full || !st0.ledgerFullAt || Date.now() - st0.ledgerFullAt.getTime() > DAY_MS || !st0.ledgerWatermark;
  const since = full ? null : new Date(new Date(st0.ledgerWatermark!).getTime() - DAY_MS).toISOString();
  let ledger: LedgerRow[] = [];
  let readable = true;
  let note = '';
  try {
    ledger = (await (opts.readLedger ?? readEngineLedger)(since)).filter((r) => str(r.run_id) && str(r.status) === 'done');
    note = `Read ${ledger.length} settled rows of the engine's run ledger (${full ? 'full read' : `settled since ${since}`}).`;
  } catch (err) {
    readable = false;
    note = `The engine's run ledger could not be read (${String((err as Error)?.message ?? err).slice(0, 120)}), so costs come from the app's own runs and keyword checks only; schedule costs are missing until it can be read.`;
  }

  // CR17-I: the per-website rows of the shared pulse executions in this read (a failed read leaves them as they were: unattributed)
  const shared = ledger.filter(isSharedPulseRow);
  let pulseDays: PulseDayRow[] = [];
  if (shared.length) {
    const first = Math.min(...shared.map((r) => date(r.created_at, r.createdAt)?.getTime() ?? Date.now()));
    pulseDays = await (opts.readPulseDays ?? readPulseDays)(new Date(first - 2 * PULSE_WINDOW_MS).toISOString()).catch(() => [] as PulseDayRow[]);
  }

  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('alaventra.admin_cost_sync'))`);
    const res = { engineEvents: 0, appEvents: 0, keywordEvents: 0, superseded: 0, debits: 0 };
    const s = await settingsRow(tx);

    // ---- lookups ----
    const sites = await tx.select({ id: schema.sites.id, orgId: schema.sites.orgId, domain: schema.sites.domain, verifiedAt: schema.sites.verifiedAt }).from(schema.sites);
    const verified = sites.filter((x) => x.verifiedAt);
    const sitesByDomain = new Map(verified.map((x) => [x.domain.toLowerCase().replace(/^www\./, ''), { id: x.id, orgId: x.orgId, verifiedAt: x.verifiedAt! }]));
    const sitesByEngineId = new Map(verified.map((x) => [n8nSiteId(x.domain), { id: x.id, orgId: x.orgId, verifiedAt: x.verifiedAt! }]));
    const orgs = new Map((await tx.select({ id: schema.organizations.id, createdAt: schema.organizations.createdAt }).from(schema.organizations)).map((o) => [o.id, o.createdAt]));

    type Stored = Attribution & { eventKey: string; settledAt: string; total: number; detached: boolean; occurredAt: Date };
    const storedRows = await execRows<{ engine_run_id: string; event_key: string; org_id: string | null; site_id: string | null; user_id: string | null; run_id: string | null; origin: string; engine_settled_at: string; total: number; detached_from: string | null; occurred_at: string }>(
      tx,
      sql`select engine_run_id, event_key, org_id, site_id, user_id, run_id, origin, engine_settled_at, (claude_usd + dataforseo_usd)::float as total, detached_from, occurred_at
          from ${schema.costEvents} where engine_run_id is not null`,
    );
    const stored = new Map<string, Stored>(
      storedRows.map((r) => [
        r.engine_run_id,
        { orgId: r.org_id, siteId: r.site_id, userId: r.user_id, runId: r.run_id, origin: r.origin === 'app' ? 'app' : 'schedule', eventKey: r.event_key, settledAt: r.engine_settled_at, total: Number(r.total), detached: r.detached_from != null, occurredAt: new Date(r.occurred_at) },
      ]),
    );

    // CR17-I: shared pulse executions already split into per-website shares (`<execution>#<host>`)
    const splitDone = new Set(storedRows.filter((r) => r.engine_run_id.includes(SHARE_SEP)).map((r) => r.engine_run_id.split(SHARE_SEP)[0]));

    // engine execution ids -> app runs: what the callbacks name (execution_id, run_ledger.run_id), then the runs' own request ids. Asked
    // for the ids of this read AND of the stored events not yet tied to a run (the back-fill).
    const ids = [
      ...new Set(
        [
          ...ledger.flatMap((r) => [str(r.run_id), str(r.key).startsWith('parent:') ? str(r.key).slice(7) : '']),
          ...storedRows.filter((r) => !r.run_id && r.detached_from == null && Date.now() - new Date(r.occurred_at).getTime() < BACKFILL_WINDOW_MS).map((r) => r.engine_run_id),
        ].filter(Boolean),
      ),
    ];
    const runsByExec = new Map<string, RunRef>();
    const kiTrialExecs = new Set<string>();
    const kiReportedExecs = new Set<string>();
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = sql.join(ids.slice(i, i + 500).map((c) => sql`${c}`), sql`, `);
      const viaCallbacks = await execRows<{ exec: string; id: string; org_id: string; site_id: string | null; user_id: string | null; auto: boolean | null; mode: string | null }>(
        tx,
        sql`select distinct x.exec, ru.id, ru.org_id, ru.site_id, ru.user_id, (ru.input->>'autoStart') = 'true' as auto, ru.mode from (
              select r.run_id, r.payload->>'execution_id' as exec from ${schema.reports} r where ${countsForRun} and r.payload->>'execution_id' in (${chunk})
              union select r.run_id, r.payload->'run_ledger'->>'run_id' as exec from ${schema.reports} r where ${countsForRun} and r.payload->'run_ledger'->>'run_id' in (${chunk})
            ) x join ${schema.runs} ru on ru.id = x.run_id`,
      );
      // S2-01: a KI callback names its execution as `run_id` (its started notice arrives long before the row settles, so the app run is
      // known before the money is read); and which KI executions were our team's Trial, or reported at all
      const viaKi = await execRows<{ exec: string; id: string | null; org_id: string | null; site_id: string | null; user_id: string | null; auto: boolean | null; mode: string | null; trial: boolean }>(
        tx,
        sql`select r.payload->>'run_id' as exec, ru.id, ru.org_id, ru.site_id, ru.user_id, (ru.input->>'autoStart') = 'true' as auto, ru.mode,
              (coalesce(r.summary->>'trial', '') = 'true' or lower(coalesce(r.payload->>'mode', '')) = 'trial' or coalesce(ru.input->>'kiTrial', '') = 'true') as trial
            from ${schema.reports} r left join ${schema.runs} ru on ru.id = r.run_id
            where r.stage in (${sql.join(KI_STAGE_LIST.map((x) => sql`${x}`), sql`, `)}) and r.payload->>'run_id' in (${chunk})`,
      );
      for (const r of viaKi) {
        kiReportedExecs.add(r.exec);
        if (r.trial) kiTrialExecs.add(r.exec);
        if (r.id && r.org_id && !runsByExec.has(r.exec)) runsByExec.set(r.exec, { id: r.id, orgId: r.org_id, siteId: r.site_id, userId: r.user_id, auto: r.auto === true, mode: r.mode ?? undefined });
      }
      for (const r of viaCallbacks) if (!runsByExec.has(r.exec)) runsByExec.set(r.exec, { id: r.id, orgId: r.org_id, siteId: r.site_id, userId: r.user_id, auto: r.auto === true, mode: r.mode ?? undefined });
      const viaRequest = await execRows<{ id: string; org_id: string; site_id: string | null; user_id: string | null; request_id: string; auto: boolean | null; mode: string | null }>(
        tx,
        sql`select id, org_id, site_id, user_id, request_id, (input->>'autoStart') = 'true' as auto, mode from ${schema.runs} where request_id in (${chunk}) order by created_at asc`,
      );
      for (const r of viaRequest) if (!runsByExec.has(r.request_id)) runsByExec.set(r.request_id, { id: r.id, orgId: r.org_id, siteId: r.site_id, userId: r.user_id, auto: r.auto === true, mode: r.mode ?? undefined });
    }
    // S2-02: the app finalize runs the new page_finalize rows of this read belong to (a row stored before keeps what it had: its credits
    // were already written, and the owner corrects those by hand)
    const finRows = ledger.filter((r) => CALLED_MODES[str(r.mode)] && !stored.has(str(r.run_id)) && !runsByExec.has(str(r.run_id)));
    let finalizeRuns = new Map<string, RunRef>();
    if (finRows.length) {
      const starts = finRows.map((r) => date(r.created_at, r.createdAt)?.getTime()).filter((t): t is number => t != null);
      const lo = new Date(Math.min(...starts) - FIN_OPEN_MS - FIN_AFTER_MS - DAY_MS);
      const hi = new Date(Math.max(...starts) + FIN_BEFORE_MS);
      const fr = await execRows<{ id: string; org_id: string; site_id: string | null; user_id: string | null; auto: boolean | null; created_at: string; completed_at: string | null; domain: string; mode: string }>(
        tx,
        sql`select r.id, r.org_id, r.site_id, r.user_id, r.mode, (r.input->>'autoStart') = 'true' as auto, r.created_at, r.completed_at, s.domain
            from ${schema.runs} r join ${schema.sites} s on s.id = r.site_id
            where r.mode in (${sql.join(Object.values(CALLED_MODES).map((m) => sql`${m}`), sql`, `)}) and r.created_at >= ${tsv(lo)} and r.created_at <= ${tsv(hi)}
              and not exists (select 1 from ${schema.costEvents} e where e.run_id = r.id and e.source = 'engine')`,
      );
      finalizeRuns = matchFinalizeRows(
        finRows,
        fr.map((r) => ({ id: r.id, orgId: r.org_id, siteId: r.site_id, userId: r.user_id, auto: r.auto === true, mode: r.mode, domain: r.domain, createdAt: new Date(r.created_at), completedAt: r.completed_at ? new Date(r.completed_at) : null })),
      );
    }
    const lk: Lookups = { runsByExec, sitesByDomain, sitesByEngineId, orgs, stored, kiTrialExecs, kiReportedExecs, finalizeRuns };
    const batch = new Map(ledger.map((r) => [str(r.run_id), r]));

    const debitedSoFar = async (eventKey: string) => {
      const [d] = await execRows<{ c: number; n: number }>(
        tx,
        sql`select coalesce(-sum(credits), 0)::float as c, count(*)::int as n from ${schema.creditLedger} where ref_key = ${'cost:' + eventKey} or ref_key like ${'cost:' + eventKey + ':%'}`,
      );
      return { credits: Number(d?.c ?? 0), entries: Number(d?.n ?? 0) };
    };
    // credits (app/docs/CREDITS.md): what one cost event may be charged, nothing for a run that failed, and an on-demand run never
    // beyond the quote it was started at (its other events' charges counted); a schedule's event at its full price
    const runCharge = async (eventKey: string, runId: string | null, raw: number): Promise<{ credits: number; failed: boolean }> => {
      if (!runId) return { credits: raw, failed: false };
      const [run] = await execRows<{ status: string; quoted: number | null; other: number }>(
        tx,
        sql`select ru.status, ru.quoted_credits as quoted,
              coalesce((select -sum(c.credits) from ${schema.creditLedger} c where c.kind = 'usage' and c.ref->>'runId' = ${runId}
                and c.ref_key is distinct from ${'cost:' + eventKey} and c.ref_key not like ${'cost:' + eventKey + ':%'}), 0)::float as other
            from ${schema.runs} ru where ru.id = ${runId}::uuid`,
      );
      if (!run) return { credits: raw, failed: false };
      if (run.status === 'failed' || run.status === 'joined') return { credits: 0, failed: true };
      if (run.quoted == null) return { credits: raw, failed: false };
      return { credits: Math.round(Math.min(raw, Math.max(0, Number(run.quoted) - Number(run.other))) * 100) / 100, failed: false };
    };
    const originOf = (o: string | null | undefined) => (o === 'app' ? 'on_demand' : 'autopilot');
    const relink = async (engineRunId: string, prev: Stored, a: Attribution) => {
      await tx
        .update(schema.costEvents)
        .set({ orgId: a.orgId, siteId: a.siteId, userId: a.userId, runId: a.runId, origin: a.origin, syncedAt: new Date() })
        .where(eq(schema.costEvents.engineRunId, engineRunId));
      // the credits it already used follow it (who started it decides autopilot / on-demand)
      await tx.execute(sql`update ${schema.creditLedger} set ref = coalesce(ref, '{}'::jsonb) || ${JSON.stringify({ origin: originOf(a.origin), runId: a.runId })}::jsonb
        where kind = 'usage' and (ref_key = ${'cost:' + prev.eventKey} or ref_key like ${'cost:' + prev.eventKey + ':%'})`);
      stored.set(engineRunId, { ...prev, ...a });
    };

    // ---- 1. engine rows: new ones stored, stored ones linked to their run or re-priced when settled again ----
    for (const row of ledger) {
      if (isAppKeywordCheckRow(row)) continue;
      const engineRunId = str(row.run_id);
      // CR17-I: a shared pulse execution becomes one cost event per website (its share), once
      if (isSharedPulseRow(row)) {
        const shares = pulseShares(row, pulseDays);
        if (shares.length && !splitDone.has(engineRunId)) {
          const parent = stored.get(engineRunId);
          if (parent && (parent.detached || parent.orgId)) continue; // tied by hand or detached: left as it is
          if (parent) {
            // the unattributed whole is replaced by its shares (it was never charged: no company)
            await tx.delete(schema.costEvents).where(and(eq(schema.costEvents.engineRunId, engineRunId), isNull(schema.costEvents.orgId)));
            stored.delete(engineRunId);
          }
          const c = engineCost(row);
          for (const sh of shares) {
            const shareId = `${engineRunId}${SHARE_SEP}${sh.domain}`;
            const sa = attributeLedgerRow({ ...row, domain: sh.domain, run_id: shareId }, lk, batch);
            const ins = await tx
              .insert(schema.costEvents)
              .values({
                eventKey: `engine:${shareId}`,
                source: 'engine',
                engineRunId: shareId,
                runId: null,
                orgId: sa.orgId,
                siteId: sa.siteId,
                userId: null,
                domain: sh.domain,
                mode: 'ai_pulse',
                origin: 'schedule',
                engineKey: str(row.key).slice(0, 200),
                claudeUsd: r6(c.claudeUsd * sh.share),
                claudeEstimatedUsd: r6(c.claudeEstimatedUsd * sh.share),
                dataforseoUsd: r6(c.dataforseoUsd * sh.share),
                certainty: c.certainty,
                balanceBefore: 0,
                balanceAfter: 0,
                startedAt: date(row.created_at, row.createdAt),
                occurredAt: occurredOf(row),
                engineSettledAt: str(row.settled_at),
              })
              .onConflictDoNothing()
              .returning({ id: schema.costEvents.id });
            if (ins.length) res.engineEvents++;
          }
          splitDone.add(engineRunId);
          continue;
        }
        if (splitDone.has(engineRunId)) continue;
      }
      const a = attributeLedgerRow(row, lk, batch);
      const c = engineCost(row);
      const settledAt = str(row.settled_at);
      const prev = stored.get(engineRunId);
      if (prev) {
        if (prev.detached) continue; // its company was deleted: it stays unattributed
        // tied to a run now (its callback arrived after the first read), or to a company for the first time
        if ((!prev.runId && a.runId && (!prev.orgId || prev.orgId === a.orgId)) || (!prev.orgId && a.orgId)) await relink(engineRunId, prev, a);
        const total = r6(c.claudeUsd + c.dataforseoUsd);
        if (settledAt && settledAt > prev.settledAt && Math.abs(total - prev.total) > 1e-6) {
          // settled again with a different figure: the event follows it, and the credits already used are corrected by the difference
          await tx.update(schema.costEvents).set({ ...c, engineSettledAt: settledAt, occurredAt: occurredOf(row), syncedAt: new Date() }).where(eq(schema.costEvents.engineRunId, engineRunId));
          const now = stored.get(engineRunId)!;
          stored.set(engineRunId, { ...now, settledAt, total });
          const done = await debitedSoFar(prev.eventKey);
          const target = await runCharge(prev.eventKey, now.runId, creditsFor(total, s));
          if (now.orgId && done.entries > 0 && !target.failed) {
            const delta = Math.round((target.credits - done.credits) * 100) / 100;
            if (delta !== 0)
              await addCreditEntry(tx, {
                orgId: now.orgId,
                kind: 'usage',
                credits: -delta,
                note: `Re-priced: the engine settled this ${str(row.mode).replace(/_/g, ' ') || 'run'} again`,
                ref: { runId: now.runId, engineRunId, mode: str(row.mode) || null, domain: str(row.domain) || null, creditValueUsd: s.creditValueUsd, origin: originOf(now.origin) },
                refKey: `cost:${prev.eventKey}:${settledAt}`,
                at: occurredOf(row),
              });
          }
        }
        continue;
      }
      const ins = await tx
        .insert(schema.costEvents)
        .values({
          eventKey: `engine:${engineRunId}`,
          source: 'engine',
          engineRunId,
          runId: a.runId,
          orgId: a.orgId,
          siteId: a.siteId,
          userId: a.userId,
          domain: str(row.domain).toLowerCase(),
          mode: str(row.mode),
          origin: a.origin,
          engineKey: str(row.key).slice(0, 200),
          ...c,
          balanceBefore: Math.max(0, num(row.dfs_balance) ?? 0),
          balanceAfter: Math.max(0, num(row.dfs_balance_end) ?? 0),
          startedAt: date(row.created_at, row.createdAt),
          occurredAt: occurredOf(row),
          engineSettledAt: settledAt,
        })
        .onConflictDoNothing()
        .returning({ id: schema.costEvents.id });
      if (ins.length) {
        res.engineEvents++;
        stored.set(engineRunId, { ...a, eventKey: `engine:${engineRunId}`, settledAt, total: r6(c.claudeUsd + c.dataforseoUsd), detached: false, occurredAt: occurredOf(row) });
      }
    }

    // ---- 1b. back-fill: stored events not in this read whose run is known now ----
    for (const [engineRunId, prev] of stored) {
      if (prev.runId || prev.detached) continue;
      const run = runsByExec.get(engineRunId);
      if (run && (!prev.orgId || prev.orgId === run.orgId)) await relink(engineRunId, prev, fromRun(run));
    }

    // ---- 2. app runs the ledger does not cover ----
    const candidates = await execRows<{
      id: string; org_id: string; site_id: string | null; user_id: string | null; mode: string; input: Record<string, unknown>;
      actual_cost_usd: number; actual_cost_partial: boolean; actual_cost_estimated: boolean; completed_at: string | null; created_at: string; domain: string | null;
    }>(
      tx,
      sql`select r.id, r.org_id, r.site_id, r.user_id, r.mode, r.input, r.actual_cost_usd, r.actual_cost_partial, r.actual_cost_estimated,
            r.completed_at, r.created_at, s.domain
          from ${schema.runs} r left join ${schema.sites} s on s.id = r.site_id
          where r.actual_cost_usd is not null and r.status in ('completed', 'failed')
            and not exists (select 1 from ${schema.costEvents} e where e.run_id = r.id)
            ${readable ? sql`and coalesce(r.completed_at, r.created_at) < ${tsv(new Date(Date.now() - grace * 60_000))}` : sql``}
          order by r.created_at asc
          limit 2000`,
    );
    for (const r of candidates) {
      // the engine's figure is preferred: an engine row of this company that no callback tied to any run, started in this run's window
      const runStart = date(r.created_at)!;
      const runEnd = date(r.completed_at, r.created_at)!;
      const [orphan] = await execRows<{ engine_run_id: string }>(
        tx,
        sql`select engine_run_id from ${schema.costEvents}
            where source = 'engine' and run_id is null and detached_from is null and engine_key = ${'app:' + r.org_id} and org_id = ${r.org_id}
              and coalesce(started_at, occurred_at) >= ${tsv(new Date(runStart.getTime() - 2 * 60_000))}
              and coalesce(started_at, occurred_at) <= ${tsv(new Date(runEnd.getTime() + 5 * 60_000))}
            order by coalesce(started_at, occurred_at) asc limit 1`,
      );
      if (orphan) {
        const prev = stored.get(orphan.engine_run_id);
        if (prev) await relink(orphan.engine_run_id, prev, { orgId: r.org_id, siteId: r.site_id, userId: r.user_id, runId: r.id, origin: autoRun(r.input) ? 'schedule' : 'app' });
        continue;
      }
      const reports = await tx.select({ stage: schema.reports.stage, payload: schema.reports.payload }).from(schema.reports).where(eq(schema.reports.runId, r.id));
      const c = splitAppRun(
        { mode: r.mode, input: r.input ?? {}, actualCostUsd: Number(r.actual_cost_usd), actualCostPartial: !!r.actual_cost_partial, actualCostEstimated: !!r.actual_cost_estimated },
        reports,
      );
      const ins = await tx
        .insert(schema.costEvents)
        .values({
          eventKey: `run:${r.id}`,
          source: 'app',
          runId: r.id,
          orgId: r.org_id,
          siteId: r.site_id,
          userId: r.user_id,
          domain: r.domain ?? '',
          mode: r.mode,
          // keyword-first: a run the system started on the owner's behalf is autopilot spend
          origin: autoRun(r.input) ? 'schedule' : 'app',
          ...c,
          startedAt: runStart,
          occurredAt: runEnd,
        })
        .onConflictDoNothing()
        .returning({ id: schema.costEvents.id });
      if (ins.length) res.appEvents++;
    }

    // ---- 3. an engine figure replaces an app one for the same run (never both) ----
    const replaced = await execRows<{ id: string; event_key: string; org_id: string | null; run_id: string; occurred_at: string }>(
      tx,
      sql`select a.id, a.event_key, a.org_id, a.run_id, a.occurred_at from ${schema.costEvents} a
          where a.source = 'app' and a.run_id is not null
            and exists (select 1 from ${schema.costEvents} e where e.source = 'engine' and e.run_id = a.run_id)`,
    );
    for (const r of replaced) {
      const done = await debitedSoFar(r.event_key);
      if (r.org_id && done.credits !== 0)
        await addCreditEntry(tx, {
          orgId: r.org_id,
          kind: 'usage',
          credits: done.credits,
          note: "Re-priced: the engine's own figure replaced the app's for this run",
          // review S5 (2026-11-12): the run's own id, so the run's other usage (runCharge) and its failed-run refund net it with the debit it
          // gives back (with runId null the replaced debit still counted against the quote and a late-tied run was charged about 0)
          ref: { runId: r.run_id, engineRunId: null, mode: null, domain: null, origin: 'on_demand' },
          refKey: `reprice:${r.event_key}`,
          at: date(r.occurred_at) ?? undefined,
        });
      await tx.delete(schema.costEvents).where(eq(schema.costEvents.id, r.id));
      res.superseded++;
    }

    // ---- 4. keyword checks ----
    const checks = await execRows<{ id: string; org_id: string; site_id: string | null; user_id: string | null; cost_usd: number; created_at: string; reported: boolean; domain: string | null; automatic: boolean }>(
      tx,
      sql`select k.id, k.org_id, k.site_id, k.user_id, k.cost_usd, k.created_at, (k.result ? 'cost_usd') as reported, s.domain, k.automatic
          from ${schema.keywordChecks} k left join ${schema.sites} s on s.id = k.site_id
          where k.status = 'done' and not exists (select 1 from ${schema.costEvents} e where e.event_key = 'kc:' || k.id::text)
          limit 5000`,
    );
    for (const k of checks) {
      const c = splitKeywordCheck(Number(k.cost_usd), !!k.reported);
      const ins = await tx
        .insert(schema.costEvents)
        .values({
          eventKey: `kc:${k.id}`,
          source: 'keyword_check',
          orgId: k.org_id,
          siteId: k.site_id,
          userId: k.user_id,
          domain: k.domain ?? '',
          mode: 'keyword_check',
          // a check the system started (the queued-ladder re-check) is the website's autopilot spend, not the person's on-demand spend
          origin: k.automatic === true ? 'schedule' : 'app',
          ...c,
          startedAt: date(k.created_at),
          occurredAt: date(k.created_at) ?? new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: schema.costEvents.id });
      if (ins.length) res.keywordEvents++;
    }

    // ---- 5. credits: one usage debit per event of a company, once; from the deploy of credits on, never for money spent before the
    //      company existed; an event too small to round to 0.01 credit is not looked at again and again ----
    const minCost = (0.005 * s.creditValueUsd) / s.markup;
    const toDebit = await execRows<{ event_key: string; org_id: string; run_id: string | null; engine_run_id: string | null; mode: string; domain: string; total: number; occurred_at: string; origin: string }>(
      tx,
      sql`select e.event_key, e.org_id, e.run_id, e.engine_run_id, e.mode, e.domain, (e.claude_usd + e.dataforseo_usd)::float as total, e.occurred_at, e.origin
          from ${schema.costEvents} e join ${schema.organizations} o on o.id = e.org_id
          where (e.claude_usd + e.dataforseo_usd) >= ${minCost} and e.occurred_at >= ${tsv(s.creditsSince)} and e.occurred_at >= o.created_at
            and not exists (select 1 from ${schema.creditLedger} c where c.ref_key = 'cost:' || e.event_key)`,
    );
    for (const e of toDebit) {
      const raw = creditsFor(Number(e.total), s);
      if (raw <= 0) continue;
      // CR17-I: the pulse's charge follows the owner's PULSE_BILLING (default: a shared execution's shares are recorded, not charged)
      if (e.mode === 'ai_pulse' && !pulseCharged(e.event_key.includes(SHARE_SEP))) {
        const row = await addCreditEntry(tx, {
          orgId: e.org_id,
          kind: 'usage',
          credits: 0,
          note: `Not charged: the daily AI pulse${e.domain ? ` · ${e.domain}` : ''} is included`,
          ref: { runId: null, engineRunId: e.engine_run_id, mode: 'ai_pulse', domain: e.domain || null, creditValueUsd: s.creditValueUsd, origin: 'autopilot', included: raw },
          refKey: `cost:${e.event_key}`,
          at: date(e.occurred_at) ?? undefined,
        });
        if (row) res.debits++;
        continue;
      }
      const c = await runCharge(e.event_key, e.run_id, raw);
      const absorbed = Math.round((raw - c.credits) * 100) / 100;
      const what = e.mode ? `${e.mode.replace(/_/g, ' ')}${e.domain ? ` · ${e.domain}` : ''}` : '';
      const row = await addCreditEntry(tx, {
        orgId: e.org_id,
        kind: 'usage',
        // a failed run's event is recorded at 0 (written once, so it is not looked at again); a quote's ceiling keeps the rest
        credits: -c.credits,
        note: c.failed ? `Not charged: the run failed${what ? ` (${what})` : ''}` : what ? `Used by ${what}${absorbed > 0 ? ' (capped at its quote)' : ''}` : 'Used',
        ref: { runId: e.run_id, engineRunId: e.engine_run_id, mode: e.mode || null, domain: e.domain || null, creditValueUsd: s.creditValueUsd, origin: originOf(e.origin), ...(absorbed > 0 ? { absorbed } : {}) },
        refKey: `cost:${e.event_key}`,
        at: date(e.occurred_at) ?? undefined,
      });
      if (row) res.debits++;
    }

    // ---- 6. a run that failed after its credits were taken: they are returned, once ----
    const failedRuns = await execRows<{ run_id: string; org_id: string; used: number; mode: string; at: string }>(
      tx,
      sql`select c.ref->>'runId' as run_id, c.org_id, (-sum(c.credits))::float as used, max(ru.mode) as mode, max(ru.completed_at)::text as at
          from ${schema.creditLedger} c join ${schema.runs} ru on ru.id::text = c.ref->>'runId'
          where c.kind = 'usage' and ru.status in ('failed', 'joined') and c.org_id is not null
            and not exists (select 1 from ${schema.creditLedger} f where f.ref_key = 'failed:' || (c.ref->>'runId'))
          group by c.ref->>'runId', c.org_id having sum(c.credits) < 0`,
    );
    for (const f of failedRuns)
      await addCreditEntry(tx, {
        orgId: f.org_id,
        kind: 'usage',
        credits: Math.round(Number(f.used) * 100) / 100,
        note: 'Returned: the run failed',
        ref: { runId: f.run_id, mode: f.mode || null, origin: 'on_demand', creditValueUsd: s.creditValueUsd },
        refKey: `failed:${f.run_id}`,
        lot: { source: 'refund', expiresAt: null },
      });

    // ---- sync state: the newest settled_at read becomes the next read's watermark ----
    let watermark = s.ledgerWatermark ?? '';
    for (const r of ledger) {
      const v = str(r.settled_at);
      if (v && !Number.isNaN(Date.parse(v)) && v > watermark) watermark = v;
    }
    const total = await execRows<{ n: number }>(tx, sql`select count(*)::int as n from ${schema.costEvents} where source = 'engine'`);
    await tx
      .update(schema.platformSettings)
      .set({
        ledgerSyncedAt: new Date(),
        ledgerSyncOk: readable,
        ledgerSyncNote: note.slice(0, 500),
        ledgerRows: Number(total[0]?.n ?? 0),
        ...(readable && watermark ? { ledgerWatermark: watermark } : {}),
        ...(readable && full ? { ledgerFullAt: new Date() } : {}),
      })
      .where(eq(schema.platformSettings.id, 1));
    return res;
  });
  return { ok: true, ledgerReadable: readable, ledgerRows: ledger.length, note, ...result };
}


/** The cost sync timer (every 10 minutes, first a minute after start). ADMIN_COST_SYNC=false stops it. */
export function startCostSync(log: { warn: (o: object, m: string) => void; info: (o: object, m: string) => void }): () => void {
  const tick = () =>
    syncCosts()
      .then((r) => (r.engineEvents || r.appEvents || r.keywordEvents) && log.info({ ...r, note: undefined }, 'admin cost sync'))
      .catch((err) => log.warn({ err: String(err) }, 'admin cost sync failed'));
  const first = setTimeout(() => void tick(), 60_000);
  const every = setInterval(() => void tick(), 10 * 60_000);
  first.unref?.();
  every.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}
