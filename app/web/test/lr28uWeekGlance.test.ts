import { describe, expect, it } from 'vitest';
import type { AutomationStatus, ThisWeekItem } from '@seo/shared';
import { backgroundSummary } from '@/pages/site/_components/pipeline/background';
import { weekGlance } from '@/pages/site/_components/pipeline/common';
import { heroLine } from '@/pages/site/_components/pipeline/home';

// LR28-U (issue 3): the one reading of the week the Pipeline's summaries use. A running check is only ever "running", a past time is
// never "next", and "runs this week" counts the runs still to come.
const NOW = Date.parse('2026-11-27T01:20:00.000Z');
const row = (automation: ThisWeekItem['automation'], at: string, running = false, title = automation): ThisWeekItem => ({ at, automation, title, detail: '', running });

describe('weekGlance', () => {
  const week = [row('site_tracker', '2026-11-27T01:18:05.041Z', true, 'Weekly site report'), row('ai_visibility', '2026-12-04T01:00:00.000Z', false, 'AI visibility check'), row('backlinks', '2026-12-04T01:00:00.000Z')];
  it('splits running from upcoming; next is the first run still to come', () => {
    const g = weekGlance({ running: [{ automation: 'site_tracker', startedAt: '2026-11-27T01:18:05.041Z' }], week }, NOW);
    expect(g.running.map((r) => r.title)).toEqual(['Weekly site report']);
    expect(g.next?.automation).toBe('ai_visibility');
    expect(g.upcoming).toHaveLength(2);
  });
  it('a running check the server listed only in `running` (not in this week) is still running, once', () => {
    const g = weekGlance({ running: [{ automation: 'rank_tracker', startedAt: '2026-11-27T01:13:00.000Z' }, { automation: 'rank_tracker', startedAt: '2026-11-27T01:13:00.000Z' }], week: week.slice(1) }, NOW);
    expect(g.running.map((r) => r.title)).toEqual(['Rank tracker']);
  });
  it('a past time that is not running is never next (an older server listing a missed time)', () => {
    const g = weekGlance({ running: [], week: [row('audit', '2026-11-27T00:00:00.000Z'), ...week.slice(1)] }, NOW);
    expect(g.next?.automation).toBe('ai_visibility');
  });
  it('the hero line: running now, then the next run, then the runs still to come', () => {
    const g = weekGlance({ running: [], week }, NOW);
    expect(heroLine(g, 2, 'Asia/Karachi')).toMatch(/^Running now: Weekly site report · Next automatic run: AI visibility check, .+ · 2 runs still to come this week · 2 keyword ladders$/);
    expect(heroLine(weekGlance({ running: [], week: [] }, NOW), 0)).toBe('No automatic run in the next seven days');
  });
});

// LR28-U (issue 3): the closed "Background checks" line is the only one a client reads on the Pipeline. On a website whose tracking has not
// started it said "0 checks on, 8 off" (the checks are not off: they start with tracking), and on a paused website the same.
describe('the Background checks line names each state truly', () => {
  const ids = ['ai_visibility', 'ai_pulse', 'ai_growth', 'backlinks', 'link_builder', 'rank_tracker', 'site_tracker', 'audit', 'content_cadence'] as const;
  const all = (state: AutomationStatus['state']) => ids.map((id) => ({ id, state, reason: null, nextRunAt: null, lastRunAt: null, lastResult: null, lastReportId: null, monthlyCredits: 0, detail: null }) as AutomationStatus);
  it('tracking not started: the checks start with tracking, none is called off', () => {
    const line = backgroundSummary({ automations: all('needs_setup'), running: [], thisWeek: [] }, 'UTC', NOW).line;
    expect(line).toBe('8 checks start once weekly tracking starts');
    expect(line).not.toMatch(/off/);
  });
  it('paused: the checks are paused, not off', () => {
    expect(backgroundSummary({ automations: all('paused'), running: [], thisWeek: [] }, 'UTC', NOW).line).toBe('8 checks paused');
  });
  it('a mix keeps the CR26 wording for on and off', () => {
    const mix = all('on').map((a) => (a.id === 'ai_pulse' ? { ...a, state: 'off' as const } : a));
    expect(backgroundSummary({ automations: mix, running: [], thisWeek: [] }, 'UTC', NOW).line).toBe('7 checks on, 1 off (AI pulse)');
  });
});
