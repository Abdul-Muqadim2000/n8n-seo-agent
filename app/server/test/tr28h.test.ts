import { describe, expect, it } from 'vitest';
import type { LadderRow, LadderSettingsRow } from '@seo/shared';
import { buildLadders, type LadderSchedule, type LadderSources } from '../src/services/ladders';

// TR28-H (tester report 2026-11-28, L9, devaicon): the archived "pakistan" ladder (archived by the 2026-11-10 repair) said "Archived: ...
// it cannot be resumed here" in its status line and "Paused: no new pages until you resume it" as its next step, side by side. The next
// step of an archived ladder now says what its status line says. Anonymised rows (example.com).
const NOW = Date.parse('2026-11-28T10:00:00Z');
const row = (o: Partial<LadderRow>): LadderRow =>
  ({ ladder_id: 'lad_archived', domain: 'example.com', head_keyword: 'ai automation services pakistan', supporting: '', page_type: 'Guide', months: '1-3', start_date: '2026-10-28T09:00:00.000Z', country: 'Pakistan', chosen_by: 'client_typed', ...o }) as LadderRow;
const rows: LadderRow[] = [
  row({ rung: 2, page_no: 1, keyword: 'ai automation company pakistan', target_url: 'https://example.com/ai-automation-company-pakistan', page_exists: false, status: 'planned' }),
  row({ rung: 4, page_no: 2, keyword: 'ai automation services pakistan', page_type: 'Service Page', target_url: 'https://example.com/ai-automation-services', page_exists: true, status: 'published' }),
];
const settings = (status: string) => ({ ladder_id: 'lad_archived', domain: 'example.com', mode: 'auto', priority: 1, status, plan_type: 'short' }) as LadderSettingsRow;
const src = (status: string): LadderSources => ({ ladders: rows, history: [], logs: [], queries: [], settings: [settings(status)], plans: [], pageReports: [], runs: [] });
const sched: LadderSchedule = { dated: [], cadenceRuns: ['2026-12-04T01:00:00.000Z'], rankNextAt: '2026-12-04T01:00:00.000Z' };

describe('TR28-H L9: an archived ladder never says "until you resume it"', () => {
  it('archived: status line and next step agree (it cannot be resumed)', () => {
    const card = buildLadders(src('archived'), sched, { now: NOW }).cards[0];
    expect(card.archived).toBe(true);
    expect(card.statusText).toMatch(/cannot be resumed/);
    expect(card.next.text).not.toMatch(/resume/i);
    expect(card.next.text).toMatch(/^Archived: no new pages are written/);
  });
  it('paused (not archived) keeps "until you resume it"', () => {
    const card = buildLadders(src('paused'), sched, { now: NOW }).cards[0];
    expect(card.next.text).toBe('Paused: no new pages until you resume it');
  });
});
