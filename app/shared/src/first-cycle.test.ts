// Launch gaps 2026-12-16 (A1, item 5): a new website's first cycle, expected reports vs received.
import { describe, expect, it } from 'vitest';
import { expectedFirstCycleStages, firstCycleCheck, firstCycleLine } from './first-cycle';

const all = { aiVisibility: true, backlinks: true, auditMonthly: true, indexWatch: true, hasLadder: false, monthly: true };

describe('expectedFirstCycleStages', () => {
  it('the site report always; the monitors that are on; the audit only in a monthly cycle; the rank report with a ladder', () => {
    expect(expectedFirstCycleStages(all)).toEqual(['ai_visibility', 'backlinks', 'site_tracker', 'site_audit', 'index_coverage']);
    expect(expectedFirstCycleStages({ ...all, hasLadder: true })).toContain('rank_tracker');
    expect(expectedFirstCycleStages({ ...all, monthly: false })).not.toContain('site_audit');
    expect(expectedFirstCycleStages({ aiVisibility: false, backlinks: false, auditMonthly: false, indexWatch: false, hasLadder: false, monthly: true })).toEqual(['site_tracker']);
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
