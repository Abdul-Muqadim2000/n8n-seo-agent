// Launch gaps 2026-12-16 (A1, item 5): a new website's first cycle, expected reports vs received.
import { describe, expect, it } from 'vitest';
import { expectedFirstCycleStages, firstCycleCheck, firstCycleLine, indexRunBetween } from './first-cycle';

const all = { aiVisibility: true, backlinks: true, auditMonthly: true, indexWatch: true, indexMonday: true, hasLadder: false, monthly: true };

describe('expectedFirstCycleStages', () => {
  it('the site report always; the monitors that are on; the audit only in a monthly cycle; the rank report with a ladder', () => {
    expect(expectedFirstCycleStages(all)).toEqual(['ai_visibility', 'backlinks', 'site_tracker', 'site_audit', 'index_coverage']);
    expect(expectedFirstCycleStages({ ...all, hasLadder: true })).toContain('rank_tracker');
    expect(expectedFirstCycleStages({ ...all, monthly: false })).not.toContain('site_audit');
    expect(expectedFirstCycleStages({ aiVisibility: false, backlinks: false, auditMonthly: false, indexWatch: false, hasLadder: false, monthly: true })).toEqual(['site_tracker']);
  });
});

// REVIEW_APP M2 (2026-12-16): the daily index check reports on Mondays only (05:15, the engine's clock), so a website set up Tuesday to
// Saturday got a false "Index coverage did not arrive" a day later
describe('Index coverage is owed only after a Monday run', () => {
  const H = 3_600_000;
  it('not owed without a Monday run in the window, even with the index watch on', () => {
    expect(expectedFirstCycleStages({ ...all, indexMonday: false })).not.toContain('index_coverage');
    expect(expectedFirstCycleStages({ ...all, indexMonday: undefined })).not.toContain('index_coverage');
  });
  it('a website set up on a Tuesday: no Monday run in its first 24 hours', () => {
    const from = Date.parse('2026-12-15T15:00:00Z'); // Tuesday
    expect(indexRunBetween(from, from + 24 * H)).toBe(false);
  });
  it('set up on a Sunday: the Monday 05:15 New York run (10:15 UTC) falls inside, once its report had two hours', () => {
    const from = Date.parse('2026-12-13T15:00:00Z'); // Sunday
    expect(indexRunBetween(from, Date.parse('2026-12-14T15:00:00Z'))).toBe(true);
    expect(indexRunBetween(from, Date.parse('2026-12-14T11:00:00Z'))).toBe(false); // the run has only just started
  });
  it('set up on a Monday after the run: the next Monday is outside the day', () => {
    const from = Date.parse('2026-12-14T14:00:00Z');
    expect(indexRunBetween(from, from + 24 * H)).toBe(false);
  });
  it('nonsense windows are not owed', () => {
    expect(indexRunBetween(NaN, 5)).toBe(false);
    expect(indexRunBetween(10, 5)).toBe(false);
  });
});

describe('firstCycleCheck', () => {
  const cycleAt = '2026-12-14T02:00:00.000Z';
  const base = { domain: 'example.com', cycleAt, checkedAt: '2026-12-15T03:00:00.000Z', expected: expectedFirstCycleStages(all) };
  it('every report arrived: ok', () => {
    const c = firstCycleCheck({
      ...base,
      reports: [
        { stage: 'ai_visibility', status: 'progress', receivedAt: '2026-12-14T02:20:00Z' },
        { stage: 'backlinks', status: 'completed', receivedAt: '2026-12-14T02:30:00Z' },
        { stage: 'site_tracker_setup', status: 'completed', receivedAt: '2026-12-14T01:45:00Z' },
        { stage: 'site_audit', status: 'completed', receivedAt: '2026-12-14T04:00:00Z' },
        { stage: 'index_coverage', status: 'complete', receivedAt: '2026-12-14T10:15:00Z' },
      ],
    });
    expect(c.ok).toBe(true);
    expect(c.missing).toEqual([]);
    expect(firstCycleLine(c)).toBe('example.com: all 5 reports of the first cycle arrived');
  });
  it('a missing report, a failed one, and one from before the cycle do not count', () => {
    const c = firstCycleCheck({
      ...base,
      reports: [
        { stage: 'ai_visibility', status: 'failed', receivedAt: '2026-12-14T02:20:00Z' },
        { stage: 'site_tracker', status: 'progress', receivedAt: '2026-12-14T03:00:00Z' },
        { stage: 'site_audit', status: 'completed', receivedAt: '2026-12-01T04:00:00Z' },
        { stage: 'index_coverage', status: 'complete', receivedAt: '2026-12-14T10:15:00Z' },
      ],
    });
    expect(c.ok).toBe(false);
    expect(c.received).toEqual(['site_tracker', 'index_coverage']);
    expect(c.missing).toEqual(['ai_visibility', 'backlinks', 'site_audit']);
    expect(c.failed).toEqual(['ai_visibility']);
    expect(firstCycleLine(c)).toBe('example.com: Backlinks, Technical audit did not arrive; AI visibility arrived as failed');
  });
});
