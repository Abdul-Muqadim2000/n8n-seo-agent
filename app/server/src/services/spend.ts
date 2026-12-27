import { and, eq, gte, ne, notInArray, sql } from 'drizzle-orm';
import { config } from '../config';
import { db, schema } from '../db';
import type { OrgRow } from '../db/schema';
import { HttpError } from '../lib/errors';
import { NOT_KI_TRIAL_RUN } from './ki';

// A company's spend: its runs plus its keyword checks (failed ones free). Used by the budget checks (runs, keyword checks), the
// usage endpoint, the platform admin list and the Pipeline's summary. The checks run inside a transaction that holds the company's
// advisory lock, so parallel requests cannot all pass the same check.
//
// B-R3 (benchmark area 13 §3.1): **what a run cost beats what we guessed it would cost.** A finished run used to keep counting at
// its reservation for the rest of the month, so a month of runs was held against the budget at the app's old table, which measured
// 1.3x to 2.5x above the money and refused two real runs at "$5.74 of $6". A run now counts at, in order: what it reported
// spending, then the engine's own calibrated estimate, then ours, the same order the customer sees on the run itself. The keyword
// check has worked this way since v4.8; this brings runs into line with it.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Q = typeof db | Tx;

/**
 * What one run counts for. `coalesce` takes the first figure that exists, in the order the app trusts them: the settled cost, the
 * engine's calibrated reservation, then the app's own pre-flight estimate.
 */
// R102: an actual with no model-call part (search data only) is not the run's cost: it counts for no less than the best whole-run
// estimate (`countedRunCost` in shared/src/cost.ts is the same rule for the usage page).
const runCost = sql`case when ${schema.runs.actualCostUsd} is not null and ${schema.runs.actualCostPartial}
  then greatest(${schema.runs.actualCostUsd}, coalesce(${schema.runs.engineCostEstimateUsd}, ${schema.runs.estimatedCostUsd}))
  else coalesce(${schema.runs.actualCostUsd}, ${schema.runs.engineCostEstimateUsd}, ${schema.runs.estimatedCostUsd}) end`;

export function monthStart(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export function dayStart(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** The company's runs and keyword checks since `since` (default: this month). */
export async function orgSpendSince(q: Q, orgId: string, since = monthStart()): Promise<{ runs: number; checks: number; total: number }> {
  const [r] = await q
    .select({ total: sql<number>`coalesce(sum(${runCost}), 0)` })
    .from(schema.runs)
    .where(and(eq(schema.runs.orgId, orgId), gte(schema.runs.createdAt, since), notInArray(schema.runs.status, ['failed', 'joined']), NOT_KI_TRIAL_RUN));   // FX-A: our team's Trial check is not the company's spend (the platform total below still counts it)
  const [c] = await q
    .select({ total: sql<number>`coalesce(sum(${schema.keywordChecks.costUsd}), 0)` })
    .from(schema.keywordChecks)
    .where(and(eq(schema.keywordChecks.orgId, orgId), gte(schema.keywordChecks.createdAt, since), ne(schema.keywordChecks.status, 'failed')));
  const runs = Number(r?.total ?? 0);
  const checks = Number(c?.total ?? 0);
  return { runs, checks, total: runs + checks };
}

/** Every company together since `since` (the platform's daily ceiling). */
export async function platformSpendSince(q: Q, since: Date): Promise<number> {
  const [r] = await q
    .select({ total: sql<number>`coalesce(sum(${runCost}), 0)` })
    .from(schema.runs)
    .where(and(gte(schema.runs.createdAt, since), notInArray(schema.runs.status, ['failed', 'joined'])));
  const [c] = await q
    .select({ total: sql<number>`coalesce(sum(${schema.keywordChecks.costUsd}), 0)` })
    .from(schema.keywordChecks)
    .where(and(gte(schema.keywordChecks.createdAt, since), ne(schema.keywordChecks.status, 'failed')));
  // title options that gave no safe option are free for the company, and were paid for by us
  const [f] = await q
    .select({ total: sql<number>`coalesce(sum(${schema.runs.actualCostUsd}), 0)` })
    .from(schema.runs)
    .where(and(gte(schema.runs.createdAt, since), eq(schema.runs.status, 'failed'), eq(schema.runs.mode, 'snippet_options')));
  return Number(r?.total ?? 0) + Number(c?.total ?? 0) + Number(f?.total ?? 0);
}

/** This month's estimated spend of the company (runs + keyword checks). */
export async function monthSpend(orgId: string): Promise<number> {
  return (await orgSpendSince(db, orgId)).total;
}

/**
 * Whether something that costs about `estimated` may start: over the company's monthly budget -> 402, over the platform's daily
 * ceiling -> 429, else null. `what` names it in the message ("This run", "This keyword check").
 */
export function budgetRefusal(o: { what: string; estimated: number; spent: number; budget: number; platformToday: number; platformDaily: number }): HttpError | null {
  if (o.estimated <= 0) return null;
  if (o.spent + o.estimated > o.budget)
    return new HttpError(
      402,
      // credits (app/docs/CREDITS.md): the dollar budget is the platform's own guard and its figures are provider cost, never shown
      `${o.what} would go over your company's monthly usage limit. Contact support to raise it, or see Settings > Credits.`,
      'budget',
    );
  if (o.platformToday + o.estimated > o.platformDaily)
    return new HttpError(429, "The platform has reached today's analysis capacity. Please try again tomorrow, or ask the platform administrator.", 'platform_capacity');
  return null;
}

/** Takes the company's advisory lock for the rest of the transaction (budget checks and their insert happen under it). */
export async function lockCompany(tx: Tx, orgId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${orgId}))`);
}

/** The budget check inside a transaction that holds the company's lock: throws 402 / 429. */
export async function assertBudget(tx: Tx, org: OrgRow, estimated: number, what: string): Promise<void> {
  if (estimated <= 0) return;
  const spent = (await orgSpendSince(tx, org.id)).total;
  const platformToday = await platformSpendSince(tx, dayStart());
  const refusal = budgetRefusal({ what, estimated, spent, budget: org.monthlyBudgetUsd, platformToday, platformDaily: config.platformDailySpendUsd });
  if (refusal) throw refusal;
}

/** The platform's daily ceiling alone (a company held by its credits instead of a dollar budget): throws 429. */
export async function assertPlatformCapacity(tx: Tx, estimated: number): Promise<void> {
  if (estimated <= 0) return;
  const platformToday = await platformSpendSince(tx, dayStart());
  if (platformToday + estimated > config.platformDailySpendUsd)
    throw new HttpError(429, "The platform has reached today's analysis capacity. Please try again tomorrow, or contact support.", 'platform_capacity');
}
