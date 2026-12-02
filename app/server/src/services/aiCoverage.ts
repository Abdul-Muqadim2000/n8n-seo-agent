import { AUTOMATIONS, aiCoverageNextPick, aiQuestionCoverage, n8nSiteId, nextScheduledRun, type AiCoverage, type AiPromptRow, type MonitorsRow } from '@seo/shared';
import { config } from '../config';
import type { SiteRow } from '../db/schema';
import { invalidateSite, siteAdmin, siteRows } from '../n8n/client';
import { aiFocusCtx } from './aiFocus';
import { engineSiteRow } from './consistency';
import { cycleIntentOf, loadCycleRows } from './cycles';


/**
 * CR1201-COV (client report 2026-12-01, issue 3, devaicon.com): "the To-do says most topics are not covered, and the page it opens says
 * nothing about which question to update and which to rewrite". The AI visibility page's coverage section (id `question-coverage`, opened by
 * the To-do) reads this view model: the website's topics with their questions, each topic not covered with its concrete choices, and the
 * date of the weekly AI check that applies a change. The rule is the engine's kit (@seo/shared aiQuestionCoverage over AIF), so the page
 * shows what the next weekly check will do. An action sets the owner's choice (seo_monitors.ai_focus_pick through Site Admin `monitors`)
 * and, for "measure X instead of Y", retires Y's questions (Site Admin `ai_prompts`, as the panel manager's Retire does: history kept).
 */

export interface AiCoverageView extends AiCoverage {
  /** the next weekly AI check (ISO), which writes the new questions; '' when the weekly check is not running */
  nextCheck: string;
}

export type AiCoverageAction = { action: 'instead'; topic: string; donor: string } | { action: 'skip' | 'unskip' | 'unpick'; topic: string };

const tracked = (s: SiteRow) => !!s.verifiedAt && ['active', 'paused'].includes(s.trackingStatus);

/** The weekly AI visibility check's next run (the pulse never writes questions, so it is not the date here). */
export function nextWeeklyAiCheck(site: SiteRow, mon: MonitorsRow | undefined, cycleRow: Parameters<typeof cycleIntentOf>[1], now = new Date()): string {
  if (!tracked(site) || site.trackingStatus === 'paused') return '';
  if (mon && (mon.ai_visibility === false || String(mon.ai_visibility) === 'false')) return '';
  const info = AUTOMATIONS.find((a) => a.id === 'ai_visibility');
  return info ? (nextScheduledRun(info.schedule, config.n8nTimezone, now, cycleIntentOf(site, cycleRow))?.toISOString() ?? '') : '';
}

/** The section's view model; null when the website has no AI questions yet (or is not tracked). */
export async function aiCoverageView(site: SiteRow, now = new Date()): Promise<AiCoverageView | null> {
  if (!tracked(site)) return null;
  const [prompts, engine, mons, cycle] = await Promise.all([
    siteRows<AiPromptRow>('aiPrompts', site.domain, { max: 600 }),
    engineSiteRow(site.domain).catch(() => null),
    siteRows<MonitorsRow>('monitors', site.domain, { max: 5 }).catch(() => [] as MonitorsRow[]),
    loadCycleRows(site).catch(() => ({ row: null, jobs: [] })),
  ]);
  const ctx = await aiFocusCtx(site, prompts, engine);
  if (!ctx) return null;
  return { ...aiQuestionCoverage(ctx, now.toISOString()), nextCheck: nextWeeklyAiCheck(site, mons[0], cycle.row, now) };
}

export class AiCoverageError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); }
}

/** Apply one choice: the new pick first (so the next weekly check reads it), then the replaced questions retired (history kept). */
export async function applyAiCoverage(site: SiteRow, a: AiCoverageAction, now = new Date()): Promise<{ retired: number; pick: AiCoverage['pick'] }> {
  const cov = await aiCoverageView(site, now);
  if (!cov) throw new AiCoverageError('This website has no AI questions yet: the first weekly AI check writes them.', 409, 'no_panel');
  if (cov.focusOff) throw new AiCoverageError('Your AI questions are set not to change by themselves. Switch that back on in the tracking settings first.', 409, 'focus_off');
  const next = aiCoverageNextPick(cov, a);
  if (!next) throw new AiCoverageError('That choice is no longer open: the page was out of date. Reload it and choose again.', 409, 'stale_choice');
  const base = { domain: site.domain, site_id: n8nSiteId(site.domain) };
  const empty = !next.pick.pick.length && !next.pick.skip.length;
  const r1 = await siteAdmin({ ...base, request_id: `app-ai_coverage-${Date.now().toString(36)}`, action: 'monitors', monitors: { ai_focus_pick: empty ? '' : JSON.stringify(next.pick) } });
  if (!r1.ok) throw new AiCoverageError(r1.error || 'The SEO engine could not save your choice.', 502, 'admin_failed');
  if (next.retire.length) {
    const r2 = await siteAdmin({ ...base, request_id: `app-ai_coverage_retire-${Date.now().toString(36)}`, action: 'ai_prompts', add: [], remove: [], enable: [], pin: [], unpin: [], edit: [], accept: [], retire: next.retire });
    if (!r2.ok) throw new AiCoverageError(`Your choice is saved, but the questions it replaces were not retired (${r2.error || 'the SEO engine did not answer'}). Try again in a minute.`, 502, 'retire_failed');
  }
  invalidateSite(site.domain);
  return { retired: next.retire.length, pick: next.pick };
}
