// CR23-R2 (client report 2026-11-23, PLAN D7, review REVIEW_APP M1 / M2): "Plan it again from your keyword research".
//
// The old ladder is left exactly as it is while the new plan is made: the run carries the ladder it replaces (`replacesLadder`, sent to the
// engine as `replaces_ladder`), the engine treats that ladder as archived for this plan only and archives it in the run that stores the new
// plan (build section 206); the app makes sure of it when the plan's callback arrives (runs.ts replanArchiveOf). A refused plan, a run that
// fails, is canceled, closed by the watcher or expires leaves the old ladder untouched, so nothing ever has to be restored.
//
// One re-plan at a time per ladder, charged once: a second "Plan it again" while one is still going answers with that run; two requests at
// the same moment share one Idempotency-Key (the app's own G4 mechanism, checked under the company lock before the credits), so the second is
// answered from the first's run. The key changes only after the earlier re-plan has finished, so a retry after a refused or failed plan starts
// a new run.

import { createHash } from 'node:crypto';
import { and, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import type { RunRow } from '../db/schema';

/** the run statuses of a run still going */
export const REPLAN_OPEN = ['submitting', 'accepted', 'running'] as const;

const prefixOf = (ladderId: string) => `app-replan:${ladderId}:`;

/** The Idempotency-Key of a re-plan: the ladder and how many of its re-plans have finished before (pure). The hash names the ladder only, so
 *  a double submit with different ticks is still the same request (never a 422). */
export function replanIdempotency(ladderId: string, finishedBefore: number): { key: string; hash: string } {
  return { key: `${prefixOf(ladderId)}${Math.max(0, Math.floor(finishedBefore))}`, hash: createHash('sha256').update(`replan:${ladderId}`).digest('hex') };
}

/** The re-plan of this ladder that is still going (its run carries `replacesLadder`), if any. */
export async function openReplanRun(orgId: string, siteId: string, ladderId: string): Promise<RunRow | null> {
  return (
    (await db.query.runs.findFirst({
      where: and(
        eq(schema.runs.orgId, orgId),
        eq(schema.runs.siteId, siteId),
        eq(schema.runs.mode, 'ladder'),
        inArray(schema.runs.status, [...REPLAN_OPEN]),
        sql`${schema.runs.input}->>'replacesLadder' = ${ladderId}`,
      ),
      orderBy: desc(schema.runs.createdAt),
    })) ?? null
  );
}

/** How many re-plans of this ladder have finished (any end: done, refused, failed, canceled), counted by their Idempotency-Key. */
export async function finishedReplans(orgId: string, ladderId: string): Promise<number> {
  const prefix = prefixOf(ladderId);
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.runs)
    .where(and(eq(schema.runs.orgId, orgId), sql`left(${schema.runs.idempotencyKey}, ${prefix.length}) = ${prefix}`, notInArray(schema.runs.status, [...REPLAN_OPEN])));
  return Number(row?.n ?? 0);
}
