import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// CR1201-COV (client report 2026-12-01, issue 3): GET .../ai/coverage builds the AI visibility page's coverage section from the engine's rows
// (the same reads as the To-do: aiFocusCtx) and POST .../ai/coverage stores the owner's choice through Site Admin: the pick first, then the
// replaced questions retired. The rows are production's (n8n/seo-agent/harness/fixtures_cr1201_cov.json, anonymised).

const here = dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(readFileSync(join(here, '../../../n8n/seo-agent/harness/fixtures_cr1201_cov.json'), 'utf8'));
const st = vi.hoisted(() => ({ sent: [] as Record<string, unknown>[], fail: '' as string, monitors: [] as Record<string, unknown>[], prompts: [] as Record<string, unknown>[], vis: [] as Record<string, unknown>[] }));

vi.mock('../src/n8n/client', () => ({
  siteRows: vi.fn(async (table: string) => ({ aiPrompts: st.prompts, ladders: FX.ladders, ladderSettings: FX.settings, contentLog: FX.content_log, monitors: st.monitors, aiVisibility: st.vis } as Record<string, unknown[]>)[table] ?? []),
  siteAdmin: vi.fn(async (b: Record<string, unknown>) => { st.sent.push(b); return st.fail === b.action ? { ok: false, action: String(b.action), affected: 0, error: 'down' } : { ok: true, action: String(b.action), affected: 1, error: null }; }),
  invalidateSite: vi.fn(),
}));
vi.mock('../src/services/consistency', () => ({ engineSiteRow: vi.fn(async () => ({ language_code: 'en', keywords: '' })) }));
vi.mock('../src/services/cycles', async (orig) => ({ ...(await orig<typeof import('../src/services/cycles')>()), loadCycleRows: vi.fn(async () => ({ row: null, jobs: [] })) }));
vi.mock('../src/services/admin/settings', () => ({ settingsRow: vi.fn(async () => null) }));

const { aiCoverageView, applyAiCoverage, AiCoverageError } = await import('../src/services/aiCoverage');

const site = { id: 's1', orgId: 'o1', domain: 'example-co.com', country: 'United Arab Emirates', services: FX.services, verifiedAt: new Date('2026-10-01T00:00:00Z'), trackingStatus: 'active', timezone: 'Asia/Dubai', trackingStartedAt: new Date('2026-10-05T06:00:00Z'), cycleWeekday: 4 } as never;
const NOW = new Date(FX.now);
const OPENEDX = 'page:open edx customization services', ENG = 'page:engagement models';

beforeEach(() => { st.vis = Array.from({ length: 8 }, (_, i) => ({ site_id: 'site_example-co-com', run_kind: i ? 'weekly' : 'full', checked_at: new Date(Date.parse(FX.now) - (i + 1) * 7 * 864e5).toISOString() })); st.sent = []; st.fail = ''; st.prompts = FX.prompts; st.monitors = [{ site_id: 'site_example-co-com', ai_prompts_max: 10, ai_engines: 'chatgpt, perplexity, gemini, claude, ai_overview, ai_mode', ai_visibility: true }]; });

describe('GET .../ai/coverage (aiCoverageView)', () => {
  it('the production panel: 4 topics covered with their questions, 5 not covered each with its choices, the next weekly check', async () => {
    const v = await aiCoverageView(site, NOW);
    expect(v).toBeTruthy();
    expect(v!.panelSize).toBe(10);
    expect(v!.covered.map((t) => t.label).sort()).toEqual(['agentic ai development in uae', 'ai in industrial automation', 'custom ai solutions uae', 'engagement models']);
    expect(v!.gaps.map((g) => g.label)).toContain('open edx customization services');
    expect(v!.gaps.find((g) => g.id === OPENEDX)!.instead[0]).toMatchObject({ donorId: ENG, write: 2, covered: true });
    expect(v!.addQuestions?.to).toBe(26);
    expect(Date.parse(v!.nextCheck)).toBeGreaterThan(NOW.getTime());   // the weekly AI check's schedule, not the daily pulse's
    expect(v!.pick).toEqual({ pick: [], skip: [] });
  });
  it('a website with no AI questions yet, or not tracked: nothing to show', async () => {
    st.prompts = [];
    expect(await aiCoverageView(site, NOW)).toBeNull();
    st.prompts = FX.prompts;
    expect(await aiCoverageView({ ...(site as object), trackingStatus: 'not_started' } as never, NOW)).toBeNull();
  });
  it('the stored pick is read: the chosen topic is covered after its questions were retired', async () => {
    const retired = new Set(FX.prompts.filter((p: { status: string; focus_topic?: string }) => p.status === 'active' && p.focus_topic === 'engagement models').map((p: { prompt_id: string }) => p.prompt_id));
    st.prompts = FX.prompts.map((p: { prompt_id: string }) => (retired.has(p.prompt_id) ? { ...p, status: 'retired' } : p));
    st.monitors = [{ ...st.monitors[0], ai_focus_pick: JSON.stringify({ pick: [OPENEDX], skip: [ENG] }) }];
    const v = await aiCoverageView(site, NOW);
    expect(v!.covered.find((t) => t.id === OPENEDX)).toMatchObject({ chosen: true, newQuestions: 2 });
    expect(v!.leftOut.map((t) => t.id)).toEqual([ENG]);
  });
});

describe('review L4: the preview is the next weekly run\'s own plan', () => {
  it('aiFocusCtx reads the runs on file (weeks) and whether the next check is the month\'s full run', async () => {
    const { aiFocusCtx } = await import('../src/services/aiFocus');
    const c = await aiFocusCtx(site, FX.prompts, null);
    expect(c!.weeks).toBe(8);
    expect(typeof c!.full).toBe('boolean');
    st.vis = [];
    expect((await aiFocusCtx(site, FX.prompts, null))!.weeks).toBe(0);   // a new panel: no trend yet (the engine's provisional plan)
  });
  it('review 2 N-L7: a site with no cycle yet, previewed at 23:59 UTC on 30 Nov after a November full run: the next check (in December) is full', async () => {
    const { aiFocusCtx } = await import('../src/services/aiFocus');
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-11-30T23:59:00Z'));
      st.vis = [{ site_id: 'site_example-co-com', run_kind: 'full', checked_at: '2026-11-02T12:00:00Z' }, { site_id: 'site_example-co-com', run_kind: 'weekly', checked_at: '2026-11-23T12:00:00Z' }];
      const noCycle = { ...(site as object), trackingStartedAt: null } as never;
      expect((await aiFocusCtx(noCycle, FX.prompts, null))!.full).toBe(true);   // today's month would say false
      vi.setSystemTime(new Date('2026-11-16T12:00:00Z'));
      st.vis = [{ site_id: 'site_example-co-com', run_kind: 'full', checked_at: '2026-11-02T12:00:00Z' }];
      expect((await aiFocusCtx(noCycle, FX.prompts, null))!.full).toBe(false);   // the next Monday is still in November
    } finally { vi.useRealTimers(); }
  });
});

describe('POST .../ai/coverage (applyAiCoverage)', () => {
  it('"measure X instead of Y": the pick saved first, then exactly the questions the section showed retired', async () => {
    const shown = (await aiCoverageView(site, NOW))!.gaps.find((g) => g.id === OPENEDX)!.instead.find((s) => s.donorId === ENG)!.replace.map((q) => q.promptId);
    const r = await applyAiCoverage(site, { action: 'instead', topic: OPENEDX, donor: ENG }, NOW);
    expect(r).toEqual({ retired: 2, pick: { pick: [OPENEDX], skip: [ENG] } });
    expect(st.sent.map((b) => b.action)).toEqual(['monitors', 'ai_prompts']);
    expect(st.sent[0]).toMatchObject({ domain: 'example-co.com', site_id: 'site_example-co-com', monitors: { ai_focus_pick: JSON.stringify({ pick: [OPENEDX], skip: [ENG] }) } });
    expect(st.sent[1]).toMatchObject({ retire: shown, add: [] });
  });
  it('"do not measure this topic" stores the skip and retires nothing', async () => {
    await applyAiCoverage(site, { action: 'skip', topic: OPENEDX }, NOW);
    expect(st.sent).toHaveLength(1);
    expect(st.sent[0]).toMatchObject({ action: 'monitors', monitors: { ai_focus_pick: JSON.stringify({ pick: [], skip: [OPENEDX] }) } });
  });
  it('the last choice undone clears the stored value (the automatic order again)', async () => {
    st.monitors = [{ ...st.monitors[0], ai_focus_pick: JSON.stringify({ pick: [], skip: [OPENEDX] }) }];
    await applyAiCoverage(site, { action: 'unskip', topic: OPENEDX }, NOW);
    expect(st.sent[0]).toMatchObject({ action: 'monitors', monitors: { ai_focus_pick: '' } });
  });
  it('a choice the page no longer offers is refused (409), nothing is sent', async () => {
    await expect(applyAiCoverage(site, { action: 'instead', topic: OPENEDX, donor: 'page:not a topic' }, NOW)).rejects.toMatchObject({ status: 409, code: 'stale_choice' });
    await expect(applyAiCoverage(site, { action: 'skip', topic: ENG }, NOW)).rejects.toBeInstanceOf(AiCoverageError);
    expect(st.sent).toHaveLength(0);
  });
  it('the questions do not change by themselves (focus off): refused before anything is sent', async () => {
    st.monitors = [{ ...st.monitors[0], ai_focus_mode: 'off' }];
    await expect(applyAiCoverage(site, { action: 'skip', topic: OPENEDX }, NOW)).rejects.toMatchObject({ status: 409, code: 'focus_off' });
    expect(st.sent).toHaveLength(0);
  });
  it('the engine refuses the retire: the error says the choice is saved and the questions were not retired', async () => {
    st.fail = 'ai_prompts';
    await expect(applyAiCoverage(site, { action: 'instead', topic: OPENEDX, donor: ENG }, NOW)).rejects.toMatchObject({ status: 502, code: 'retire_failed' });
  });
});
