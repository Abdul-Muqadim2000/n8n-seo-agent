import { describe, expect, it } from 'vitest';
import { autopilotRows, firstCycleChecksUsd } from './autopilot';
import { measuredForecast, type UsageEntry } from './credit-forecast';
import { modeCostUsd } from './cost';
import {
  KI_REFRESH,
  kiRefreshApplies,
  kiRefreshDueAt,
  kiRefreshNextAt,
  kiRefreshStep,
  type KiRefreshInput,
  type KiRefreshRun,
} from './ki-refresh';

const NOW = Date.parse('2026-12-16T10:00:00Z');
const DAY = 864e5;
const iso = (t: number) => new Date(t).toISOString();
const run = (mode: string, status: string, daysAgo: number, o: Partial<KiRefreshRun> = {}): KiRefreshRun => ({ mode, status, createdAt: iso(NOW - daysAgo * DAY), completedAt: status === 'completed' || status === 'failed' ? iso(NOW - daysAgo * DAY + 3600_000) : null, ...o });
const input = (o: Partial<KiRefreshInput> = {}): KiRefreshInput => ({ enabled: true, kiMode: 'on', refresh: true, paused: false, runs: [], now: NOW, ...o });

describe('KI monthly refresh: the step', () => {
  it('the platform switch, Off / Trial, the website setting and a pause: nothing starts', () => {
    expect(kiRefreshStep(input({ enabled: false }))).toMatchObject({ action: 'none', why: expect.stringMatching(/KI_AUTO_REFRESH/) });
    expect(kiRefreshStep(input({ kiMode: '' })).action).toBe('none');
    expect(kiRefreshStep(input({ kiMode: 'trial' }))).toMatchObject({ action: 'none', why: expect.stringMatching(/Trial/) });
    expect(kiRefreshStep(input({ refresh: false })).why).toMatch(/switched off for the website/);
    expect(kiRefreshStep(input({ paused: true })).why).toMatch(/paused/);
  });

  it('never read: Competitors first, then Keyword research once Competitors finished', () => {
    expect(kiRefreshStep(input())).toMatchObject({ action: 'start', mode: 'competitors' });
    expect(kiRefreshStep(input({ runs: [run('competitors', 'completed', 0.1)] }))).toMatchObject({ action: 'start', mode: 'keyword_research' });
  });

  it('a month after each reading; younger readings wait', () => {
    const fresh = [run('competitors', 'completed', 10), run('keyword_research', 'completed', 9)];
    expect(kiRefreshStep(input({ runs: fresh }))).toMatchObject({ action: 'none', why: expect.stringMatching(/less than a month old/) });
    const old = [run('competitors', 'completed', 31), run('keyword_research', 'completed', 12)];
    expect(kiRefreshStep(input({ runs: old }))).toMatchObject({ action: 'start', mode: 'competitors' });
    const researchOld = [run('competitors', 'completed', 3), run('keyword_research', 'completed', 40)];
    expect(kiRefreshStep(input({ runs: researchOld }))).toMatchObject({ action: 'start', mode: 'keyword_research' });
  });

  it('never two at once: a KI run going waits', () => {
    for (const st of ['submitting', 'accepted', 'running']) expect(kiRefreshStep(input({ runs: [run('competitors', st, 0)] }))).toMatchObject({ action: 'wait', why: expect.stringMatching(/going/) });
  });

  it('a KI run that failed within a day waits; after a day it is tried again', () => {
    expect(kiRefreshStep(input({ runs: [run('competitors', 'failed', 0.5, { auto: true })] }))).toMatchObject({ action: 'wait', why: expect.stringMatching(/24 hours/) });
    expect(kiRefreshStep(input({ runs: [run('competitors', 'failed', 1.5, { auto: true })] }))).toMatchObject({ action: 'start', mode: 'competitors' });
  });

  it('at most two automatic tries of one kind a month; the other kind still goes', () => {
    const runs = [run('competitors', 'failed', 2, { auto: true }), run('competitors', 'failed', 5, { auto: true })];
    expect(kiRefreshStep(input({ runs }))).toMatchObject({ action: 'start', mode: 'keyword_research' });
    const both = [...runs, run('keyword_research', 'failed', 3, { auto: true }), run('keyword_research', 'failed', 4, { auto: true })];
    expect(kiRefreshStep(input({ runs: both }))).toMatchObject({ action: 'none', why: expect.stringMatching(/tried 2 times/) });
    // tries a person made do not count, and tries older than a month do not either
    const manual = [run('competitors', 'failed', 2), run('competitors', 'failed', 5), run('competitors', 'failed', 40, { auto: true })];
    expect(kiRefreshStep(input({ runs: manual }))).toMatchObject({ action: 'start', mode: 'competitors' });
  });

  it('other modes are not KI runs', () => {
    expect(kiRefreshStep(input({ runs: [run('discover', 'running', 0)] }))).toMatchObject({ action: 'start', mode: 'competitors' });
  });

  it('the next date: the earliest kind due, never before now', () => {
    const runs = [run('competitors', 'completed', 10), run('keyword_research', 'completed', 20)];
    expect(kiRefreshDueAt(runs, 'keyword_research', NOW)).toBe(NOW - 20 * DAY + 3600_000 + KI_REFRESH.everyDays * DAY);
    expect(kiRefreshNextAt(runs, NOW)).toBe(iso(NOW - 20 * DAY + 3600_000 + 30 * DAY));
    expect(kiRefreshNextAt([], NOW)).toBe(iso(NOW));
  });

  it('applies only with the platform switch, On and the website setting', () => {
    expect(kiRefreshApplies({ enabled: true, kiMode: ' ON ', refresh: true })).toBe(true);
    expect(kiRefreshApplies({ enabled: false, kiMode: 'on', refresh: true })).toBe(false);
    expect(kiRefreshApplies({ enabled: true, kiMode: 'trial', refresh: true })).toBe(false);
    expect(kiRefreshApplies({ enabled: true, kiMode: 'on', refresh: false })).toBe(false);
  });
});

describe('KI monthly refresh: the forecast row', () => {
  const m = { aiVisibility: false, aiEngines: [], aiPromptsMax: 8, aiPulse: false, aiPulseMode: '', aiPulsePerWeek: null, aiGrowth: false, aiPagesPerMonth: 0, backlinks: false, linkBuilder: false, auditMonthly: false, auditPages: 200 } as unknown as Parameters<typeof autopilotRows>[0];
  it('only while the refresh runs: one Competitors and one Keyword research run a month, never a first-cycle check', () => {
    expect(autopilotRows(m, 0).some((r) => r.id === 'ki_refresh')).toBe(false);
    const rows = autopilotRows(m, 0, { kiRefresh: true });
    const row = rows.find((r) => r.id === 'ki_refresh');
    expect(row).toMatchObject({ on: true, label: 'Monthly research refresh' });
    expect(row?.usd).toBeCloseTo(modeCostUsd('competitors') + modeCostUsd('keyword_research'), 3);
    expect(firstCycleChecksUsd(rows)).toBe(firstCycleChecksUsd(autopilotRows(m, 0)));
  });

  it('automatic KI charges are forecast in that row (measured once it has two months of history)', () => {
    const rows = autopilotRows(m, 0, { kiRefresh: true });
    const entry = (mode: string, daysAgo: number, credits: number, runId: string): UsageEntry => ({ at: iso(NOW - daysAgo * DAY), credits: -credits, origin: 'autopilot', mode, domain: 'x.com', runId });
    const entries = [entry('competitors', 55, 20, 'a'), entry('keyword_research', 54, 60, 'b'), entry('competitors', 25, 22, 'c'), entry('keyword_research', 24, 58, 'd')];
    const f = measuredForecast({ sites: [{ domain: 'x.com', rows, pagesPerWeek: 0, pagesLeft: 0, since: iso(NOW - 90 * DAY) }], entries, rate: 60, now: new Date(NOW) });
    const r = f.sites[0].rows.find((x) => x.id === 'ki_refresh');
    expect(r).toMatchObject({ basis: 'measured' });
    expect(r?.credits).toBeGreaterThan(70);
    expect(r?.credits).toBeLessThan(90);
    expect(f.sites[0].rows.some((x) => x.id === 'other')).toBe(false);
  });
});

