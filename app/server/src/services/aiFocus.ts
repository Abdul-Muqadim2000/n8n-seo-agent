import {
  AI_PROMPTS_STORED_DEFAULT,
  countryOf,
  creditsFor,
  upcomingCycles,
  aiNextCheckFull,
  nextScheduledRun,
  estimateAiPanelCost,
  type AiFocusContext,
  type AiPromptRow,
  type AiVisibilityRow,
  type ContentLogRow,
  type LadderRow,
  type LadderSettingsRow,
  type MonitorsRow,
  type SiteRow as EngineSiteRow,
} from '@seo/shared';
import type { SiteRow } from '../db/schema';
import { siteRows } from '../n8n/client';
import { settingsRow } from './admin/settings';
import { cycleIntentOf, loadCycleRows } from './cycles';
import { config } from '../config';

/**
 * AI-FOCUS (2026-10-27, n8n/seo-agent/docs/ai-panel-focus-2026-10-27/RESEARCH_AND_DESIGN.md §4.9): what the two AI panel warnings of the
 * one registry read about a website (ai.panel_off_focus, ai.ladder_not_measured; @seo/shared ai-focus.ts): its ladders with their status,
 * the pages written, the services it declared, the keywords it tracks, the stored questions with their focus fields, and the panel size with
 * the price a month of a bigger one in credits. Each part is read on its own; a part that cannot be read is simply empty (not judged).
 */
const list = (v: unknown): string[] => String(v ?? '').split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);

export async function aiFocusCtx(site: SiteRow, prompts: readonly AiPromptRow[], engine: EngineSiteRow | null): Promise<AiFocusContext | null> {
  const iso = countryOf(site.country)?.iso ?? '';
  if (!iso || !prompts.length) return null;
  const [ladders, settings, log, mons, cs, vis, cycle] = await Promise.all([
    siteRows<LadderRow>('ladders', site.domain, { max: 2000 }).catch(() => [] as LadderRow[]),
    siteRows<LadderSettingsRow>('ladderSettings', site.domain, { max: 500 }).catch(() => [] as LadderSettingsRow[]),
    siteRows<ContentLogRow>('contentLog', site.domain, { max: 1000 }).catch(() => [] as ContentLogRow[]),
    siteRows<MonitorsRow>('monitors', site.domain, { max: 5 }).catch(() => [] as MonitorsRow[]),
    settingsRow().catch(() => null),
    // CR1201-COV (review L4): the next weekly check's own plan: the runs on file (the engine's `weeks`) and whether it is the month's full run
    siteRows<AiVisibilityRow>('aiVisibility', site.domain, { sortBy: 'checked_at:desc', max: 40 }).catch(() => null),
    loadCycleRows(site).catch(() => null),
  ]);
  const nowMs = Date.now();
  const next = cycle ? (() => { const intent = cycleIntentOf(site, cycle.row); return intent ? upcomingCycles(intent, nowMs, 2)[0] ?? null : null; })() : null;
  // the engine's full_due (one rule, @seo/shared aiNextCheckFull): a cycle run takes the cycle's monthly flag; outside a cycle, no full run
  // yet in the UTC month of the NEXT run (review 2 N-L7: never today's month; the weekly trigger's next fire, Monday 07:00 on n8n's clock)
  const legacyNext = next ? null : nextScheduledRun({ kind: 'weekly', weekday: 1, hour: 7, minute: 0 }, config.n8nTimezone, new Date(nowMs));
  const full = next ? !!next.monthly : vis ? aiNextCheckFull({ nextAt: legacyNext?.toISOString() ?? null, now: new Date(nowMs).toISOString(), runs: vis }) : undefined;
  const setOf = new Map(settings.map((r) => [r.ladder_id, r]));
  const by = new Map<string, { id: string; head: string; status?: string; chosenBy?: string; createdAt?: string; rungs: string[]; priority?: number }>();
  for (const r of ladders) {
    if (!r.ladder_id || !r.head_keyword) continue;
    const s = setOf.get(r.ladder_id);
    // CR1201-COV: the ladder's priority as the engine reads it (without it the app ranked a ladder last and named it "not covered" while it held 2 questions)
    const l = by.get(r.ladder_id) ?? { id: r.ladder_id, head: r.head_keyword, status: s?.status || 'active', chosenBy: s?.chosen_by || '', createdAt: s?.created_at || r.start_date || '', rungs: [], ...(Number(s?.priority) > 0 ? { priority: Number(s?.priority) } : {}) };
    if (Number(r.rung) !== 4 && r.keyword) l.rungs.push(r.keyword);
    by.set(r.ladder_id, l);
  }
  const m = mons[0];
  const panelSize = m && Number(m.ai_prompts_max) > 0 ? Math.min(500, Math.max(3, Math.round(Number(m.ai_prompts_max)))) : m ? AI_PROMPTS_STORED_DEFAULT : 50;
  const engines = list(m?.ai_engines);
  const now = estimateAiPanelCost({ panel: panelSize, engines: engines.length ? engines : undefined }).month.total;
  return {
    panelSize,
    iso,
    ownMarket: `${iso}-${(engine?.language_code || 'en').toLowerCase()}`,
    markets: list(m?.ai_markets),
    ladders: [...by.values()],
    pages: log.filter((r) => ['written', 'published'].includes(String(r.status))).map((r) => ({ keyword: r.keyword, status: r.status, at: r.published_at || r.started_at })),
    services: site.services ?? [],
    keywords: list(engine?.keywords),
    questions: prompts.map((p) => ({ ...p, pinned: p.pinned === true || String(p.pinned) === 'true' })),
    focusMode: String((m as unknown as Record<string, unknown> | undefined)?.ai_focus_mode ?? '') === 'off' ? 'off' : 'auto',
    pick: String(m?.ai_focus_pick ?? ''),   // CR1201-COV: the owner's choice of topics
    ...(full !== undefined ? { full } : {}),
    ...(vis ? { weeks: vis.length } : {}),
    raisePrice: (to: number) => {
      if (!cs) return '';
      const more = estimateAiPanelCost({ panel: to, engines: engines.length ? engines : undefined }).month.total - now;
      return more > 0 ? `about ${Math.max(1, Math.round(creditsFor(more, cs)))} more credits a month` : '';
    },
  };
}
