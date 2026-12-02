import { describe, expect, it } from 'vitest';
import { headReadingWords, markBeforePublish, noPositionReason } from './ladders';

// LT-TR-B1 (launch test 2026-12-01): why a keyword has no position, one rule (Rankings, the ladder page, the ladder status, the note).
const LIVE = '2026-11-13T09:30:35Z';
const h = (checkedAt: string, position: number) => ({ checkedAt, position });

describe('noPositionReason', () => {
  it('checks since the page went live that could not read Google decide, not the older check taken before it went live', () => {
    const marked = markBeforePublish([h('2026-11-06T01:13:00Z', -1), h('2026-11-08T19:38:00Z', 0), h('2026-11-13T01:13:00Z', 0), h('2026-11-20T01:14:00Z', -1), h('2026-11-27T01:14:00Z', -1)], LIVE);
    const why = noPositionReason(marked)!;
    expect(why.kind).toBe('unreadable');
    expect(why.words).toBe("not known yet: the last 2 checks could not read Google's results for it, and the next weekly check tries again");
    expect(headReadingWords(null, { position: -1 }, marked)).toBe(why.words);
  });
  it('only checks before the page went live (a failed one too): none counts yet', () => {
    const marked = markBeforePublish([h('2026-11-08T19:38:00Z', 0), h('2026-11-13T01:13:00Z', -1)], LIVE);
    expect(noPositionReason(marked)?.kind).toBe('before_live');
    expect(headReadingWords(null, null, marked)).toMatch(/only checked before its page went live/);
  });
  it('a counted position: no reason; never checked: "not checked yet"', () => {
    expect(noPositionReason(markBeforePublish([h('2026-11-20T01:14:00Z', 10)], LIVE))).toBeNull();
    expect(noPositionReason(markBeforePublish([h('2026-11-20T01:14:00Z', 0)], LIVE))).toBeNull();
    expect(noPositionReason([])?.words).toBe('not checked yet');
    expect(headReadingWords(7, null, [])).toBe('at #7');
  });
});
