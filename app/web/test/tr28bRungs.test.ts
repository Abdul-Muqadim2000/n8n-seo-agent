import { describe, expect, it } from 'vitest';
import { ladderStepName } from '@seo/shared';
import { rungView, rungViewOf } from '@/pages/site/_components/rungs';

// TR28-B (tester report 2026-11-28, H6 / M16 / L1): a ladder page on Rankings reads the Pipeline's state (the server's buildLadders), so a
// page that is part of another page, stopped by our check or whose writing stopped is never "Planned" with "Write page" there. Rows from
// production 2026-11-28 (techand.ai ladder rows 36 merged / 47 stopped, devaicon.com row 53 merged; statuses as stored).

describe('TR28-B: a ladder page on Rankings', () => {
  it('before: the row status alone offered "Write page" for a merged or a stopped page (a paid page for a search another page holds)', () => {
    expect(rungView('merged').action).toBe('write');
    expect(rungView('stopped').action).toBe('write');
  });

  it('after: the Pipeline\'s state decides; nothing is written from Rankings, a page to write opens its ladder', () => {
    // row 36: merged into the guide, whose page is live (the content log shows it published): the Pipeline counts it live
    expect(rungViewOf({ status: 'merged', state: 'published' })).toMatchObject({ state: 'live', action: 'view' });
    expect(rungViewOf({ status: 'merged', state: 'merged' })).toMatchObject({ state: 'live', label: 'Part of another page', action: 'view' });
    expect(rungViewOf({ status: 'stopped', state: 'stopped' })).toMatchObject({ state: 'closed', action: 'ladder' });
    expect(rungViewOf({ status: 'failed', state: 'failed' }).action).toBe('ladder');
    // the cadence is writing it: never "Written, not live" with "Report published URL"
    expect(rungViewOf({ status: 'writing', state: 'writing' })).toMatchObject({ state: 'writing', action: null });
    expect(rungViewOf({ status: 'not_ready', state: 'waiting', needsFix: true }).action).toBe('edit');
    // a planned page is written from its ladder (Write now there says what it moves in the weekly run), never from a second form
    expect(rungViewOf({ status: 'planned', state: 'planned' }).action).toBe('ladder');
    expect(rungViewOf({ status: 'planned', state: 'planned' }, false).action).toBe('profile');
    // the server could not read the states: the row's own word, as before
    expect(rungViewOf({ status: 'published' })).toEqual(rungView('published'));
  });

  it('a main page is "Main page", never "Rung 4", on every screen', () => {
    expect(ladderStepName(4)).toBe('Main page');
    expect(ladderStepName(2)).toBe('Rung 2');
  });
});
