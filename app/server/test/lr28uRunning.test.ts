import { describe, expect, it } from 'vitest';
import { AUTOMATIONS, nextScheduledRun, skipsCycleDay, type AutomationStatus } from '@seo/shared';
import { runningForSite } from '../src/services/pipeline';

// LR28-U (client report 2026-11-28, issue 3: "like all the features are running in the pipeline"). One scheduled AI pulse execution covers
// every website, and the pulse skips a website on its own cycle day (Pulse_Plan.js). devaicon's cycle day is Friday (Asia/Karachi): the
// pulse of Friday 27 Nov 06:30 New York (11:30 UTC, 16:30 Karachi) ran for the other website only, yet devaicon's Pipeline listed it as
// "running now". What runs now for a website follows the schedule's own rule.
const devaicon = { anchorAt: '2026-10-24T01:00:00.000Z', tz: 'Asia/Karachi', weekday: 5, localTime: '06:00' };
const on = (id: AutomationStatus['id'], state: AutomationStatus['state'] = 'on') => ({ id, state });
const automations = [on('ai_pulse'), on('site_tracker'), on('link_builder', 'off')];

describe('runningForSite', () => {
  it('the pulse running on the website\'s cycle day is not running for it', () => {
    expect(runningForSite([{ automation: 'ai_pulse', startedAt: '2026-11-27T11:30:02.000Z' }], automations, devaicon)).toEqual([]);
  });
  it('the pulse on any other day is', () => {
    const r = [{ automation: 'ai_pulse' as const, startedAt: '2026-11-28T11:30:02.000Z' }];
    expect(runningForSite(r, automations, devaicon)).toEqual(r);
  });
  it('a job of the website\'s own weekly run is running on its cycle day; a check switched off here never is', () => {
    const r = [{ automation: 'site_tracker' as const, startedAt: '2026-11-27T01:18:05.041Z' }, { automation: 'link_builder' as const, startedAt: '2026-11-27T01:33:28.154Z' }];
    expect(runningForSite(r, automations, devaicon)).toEqual([r[0]]);
  });
  it('one rule with the schedule: the pulse\'s next run after Thursday skips Friday', () => {
    const pulse = AUTOMATIONS.find((a) => a.id === 'ai_pulse')!.schedule;
    expect(skipsCycleDay(pulse, Date.parse('2026-11-27T11:30:00.000Z'), devaicon)).toBe(true);
    const next = nextScheduledRun(pulse, 'America/New_York', new Date('2026-11-26T12:00:00.000Z'), devaicon);
    expect(next?.toISOString()).toBe('2026-11-28T11:30:00.000Z');
  });
});
