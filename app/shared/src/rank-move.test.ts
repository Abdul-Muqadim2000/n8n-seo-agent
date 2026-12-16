import { describe, expect, it } from 'vitest';
import { OVERLAP_CASES } from './__fixtures__/rank-move-overlap';
import {
  callbackDropsOf,
  confirmedDropOf,
  fallLineOf,
  inDropList,
  ONE_READING_NOT_FOUND,
  overlapAnnotations,
  poisonedSnapshot,
  readingsOf,
  serpOverlap,
  serpTopOf,
  type RankReading,
} from './rank-move';
import { confirmedMoveOf, rankBoardOf } from './tracked-keywords';
import { ladderStatus, WON_SLIPPED_NOTE } from './ladders';

// RANK PROTECTION C1.3 / C1.4 (2026-12-15): a drop counts only when two readings on different days are both past the fall line of the
// position held before them, unread / poisoned readings ignored, and never when the whole results page changed.
// RP fix-kit H1 (2026-12-16): "held before them" is the position held in at least 2 of the up to 3 readings before the pair, never one
// reading (the production "ms 365 erp" series used to end in a false "not in the top 50 (was #5)"); Search Console can contradict a drop.

/** one reading a week from 2026-10-19, in order */
const weekly = (positions: number[], start = '2026-10-19'): RankReading[] =>
  positions.map((position, i) => ({ checkedAt: new Date(Date.parse(`${start}T08:00:00Z`) + i * 7 * 864e5).toISOString(), position }));

describe('the fall line by baseline position (contract C5.5)', () => {
  it('top 3, page one, page two, and never beyond #20', () => {
    expect([1, 2, 3].map(fallLineOf)).toEqual([6, 6, 6]);
    expect([4, 6, 10].map(fallLineOf)).toEqual([11, 11, 15]);
    expect([11, 13, 20].map(fallLineOf)).toEqual([21, 21, 28]);
    expect([21, 35, 0, -1, null].map(fallLineOf)).toEqual([null, null, null, null, null]);
  });
});

describe('techand.ai "ms 365 erp" (2026-12-14): one raw reading is never a drop', () => {
  // the stored weekly readings: 30, 39, unread, not found, 32, not found, 5, not found, not found
  const series = weekly([30, 39, -1, 0, 32, 0, 5, 0, 0]);
  const at = (n: number) => confirmedDropOf(series.slice(0, n));

  it('no prefix is a confirmed drop, the last included: the #5 is one reading among 32 and not found (REVIEW_SEO H1; this test used to assert the false alarm)', () => {
    const drops = series.map((_, i) => at(i + 1).drop);
    expect(drops).toEqual([false, false, false, false, false, false, false, false, false]);
    expect(at(9)).toMatchObject({ drop: false, reason: 'deep', baseline: 32, line: null, latest: 0, previous: 0, label: '' });
  });

  it('one reading of 0 after #5 is the one-reading label, not a drop', () => {
    expect(at(8)).toMatchObject({ drop: false, reason: 'one_reading', label: ONE_READING_NOT_FOUND, latest: 0, previous: 5 });
    expect(ONE_READING_NOT_FOUND).toBe("Not found in this week's check (one reading)");
  });

  it('a baseline beyond #20 (or not found) never makes a drop: 39 -> not found, 30 -> 39 -> not found', () => {
    expect(at(4)).toMatchObject({ drop: false, reason: 'one_reading' });
    expect(confirmedDropOf(weekly([25, 0, 0]))).toMatchObject({ drop: false, reason: 'deep', label: '' });
  });

  it('the unread reading (-1) is skipped, not counted as a reading', () => {
    expect(readingsOf(series.slice(0, 4)).map((r) => r.position)).toEqual([30, 39, 0]);
  });

  it('the readings move label: "left the top 50" after #5 is one reading, muted', () => {
    const m = confirmedMoveOf(5, 0, series.slice(0, 8));
    expect(m).toEqual({ kind: 'unconfirmed', places: 46, label: ONE_READING_NOT_FOUND });
    // the second not-found reading confirms it: rankMoveOf's own move (0 -> 0 is "no change", the drop is the card's / timeline's)
    expect(confirmedMoveOf(0, 0, series).kind).toBe('same');
  });
});

describe('the two readings', () => {
  it('two reads of one day are one reading (the newest): #46 then #12 minutes apart reads #12', () => {
    const r = readingsOf([...weekly([5, 6]), { checkedAt: '2026-11-02T08:00:00Z', position: 46 }, { checkedAt: '2026-11-02T08:05:00Z', position: 12 }]);
    expect(r.map((x) => x.position)).toEqual([5, 6, 12]);
    expect(confirmedDropOf([...weekly([5, 6]), { checkedAt: '2026-11-02T08:00:00Z', position: 46 }, { checkedAt: '2026-11-02T08:05:00Z', position: 12 }])).toMatchObject({ drop: false, reason: 'one_reading', label: "#12 in this week's check (one reading)" });
  });

  it('page one: 5, 6, 5, 14, 15 is a drop; 5, 6, 5, 14, 9 is not (the second reading came back)', () => {
    expect(confirmedDropOf(weekly([5, 6, 5, 14, 15]))).toMatchObject({ drop: true, baseline: 5, baselineSrc: 'readings', line: 11, label: 'Down from about #5 to #15, seen in two checks in a row' });
    expect(confirmedDropOf(weekly([5, 6, 5, 14, 9])).drop).toBe(false);
  });

  it('one reading before the pair is no baseline: 5, 14, 15 is "not confirmed yet"', () => {
    expect(confirmedDropOf(weekly([5, 14, 15]))).toMatchObject({ drop: false, reason: 'few_before', line: 11 });
    expect(confirmedMoveOf(14, 15, weekly([5, 14, 15]))).toEqual({ kind: 'unconfirmed', places: 1, label: 'down 1 place (not confirmed yet)' });
  });

  it('a lucky high reading is never the baseline: 14, 13, 8 then 14, 14 stays within the line of 13 (REVIEW_SEO H1)', () => {
    expect(confirmedDropOf(weekly([14, 13, 8, 14, 14]))).toMatchObject({ drop: false, reason: 'within_line', baseline: 13, line: 21 });
  });

  it('Search Console with a usable, steady figure inside the line contradicts a drop', () => {
    const g = { position: 6.2, impressions: 20, prevPosition: 5.5, prevImpressions: 25, periodEnd: '2026-11-16' };
    expect(confirmedDropOf(weekly([5, 6, 5, 14, 15]), { google: g })).toMatchObject({ drop: false, reason: 'google_disagrees', label: 'Search Console shows it at about #6: not counted as a drop' });
    expect(confirmedMoveOf(14, 15, weekly([5, 6, 5, 14, 15]))).toMatchObject({ kind: 'down' });
    expect(confirmedDropOf(weekly([5, 6, 5, 14, 15]), { google: { ...g, position: 9, prevPosition: 5 } }).drop).toBe(true);
    expect(confirmedDropOf(weekly([5, 6, 5, 14, 15]), { google: { ...g, impressions: 2 } }).drop).toBe(true);
  });

  it('within the line is normal movement: 5, 9, 10 is no drop', () => {
    expect(confirmedDropOf(weekly([5, 9, 10]))).toMatchObject({ drop: false, reason: 'within_line' });
    expect(confirmedMoveOf(9, 10, weekly([5, 9, 10]))).toEqual({ kind: 'unconfirmed', places: 1, label: 'down 1 place (within normal movement)' });
  });

  it('poisoned readings (Google redirect links) and readings before the page went live are not readings', () => {
    const h = [...weekly([5, 6, 5]), ...weekly([0, 0], '2026-11-09').map((r) => ({ ...r, poisoned: true }))];
    expect(confirmedDropOf(h).drop).toBe(false);
    const pre = weekly([3, 0, 0]).map((r, i) => (i < 2 ? { ...r, beforePublish: true } : r));
    expect(confirmedDropOf(pre)).toMatchObject({ drop: false, reason: 'one_reading' });
  });

  it('the whole results page changed between the two readings: never a drop', () => {
    const h = weekly([5, 6, 5, 15, 16]);
    const changed = [h[0], h[1], h[2], h[3], { ...h[4], overlapPrev: 0.4, overlapPrevAt: h[3].checkedAt }];
    expect(confirmedDropOf(changed)).toMatchObject({ drop: false, reason: 'page_changed', overlap: 0.4 });
    expect(confirmedMoveOf(15, 16, changed).label).toBe('down 1 place (the whole results page changed)');
    // half the page kept is not "changed" (the rule is under 50%)
    expect(confirmedDropOf([h[0], h[1], h[2], h[3], { ...h[4], overlapPrev: 0.5, overlapPrevAt: h[3].checkedAt }]).drop).toBe(true);
    // an overlap measured against a reading that is neither the other fallen one nor a baseline reading does not count
    expect(confirmedDropOf([h[0], h[1], h[2], h[3], { ...h[4], overlapPrev: 0.1, overlapPrevAt: '2026-09-01T08:00:00.000Z' }]).drop).toBe(true);
    // the pages themselves, when the caller has them
    const six = OVERLAP_CASES.find((c) => c.name.startsWith('six new pages'))!;
    expect(confirmedDropOf([h[0], h[1], h[2], { ...h[3], top: serpTopOf(six.older) }, { ...h[4], top: serpTopOf(six.newer) }])).toMatchObject({ drop: false, reason: 'page_changed' });
  });

  it('REVIEW_SEO H1: two fallen pages that resemble each other but share under half with the baseline page are "the whole results page changed"', () => {
    const h = weekly([5, 6, 5, 15, 16]);
    const six = OVERLAP_CASES.find((c) => c.name.startsWith('six new pages'))!;
    const A = serpTopOf(six.older), B = serpTopOf(six.newer);
    expect(confirmedDropOf([{ ...h[0], top: A }, { ...h[1], top: A }, { ...h[2], top: A }, { ...h[3], top: B }, { ...h[4], top: B }])).toMatchObject({ drop: false, reason: 'page_changed', overlap: 0.4 });
    // the server's annotation against an earlier reading carries the same comparison
    const ann = [h[0], h[1], h[2], h[3], { ...h[4], overlapPrev: 1, overlapPrevAt: h[3].checkedAt, overlapEarlier: [{ at: h[2].checkedAt, overlap: 0.4 }] }];
    expect(confirmedDropOf(ann)).toMatchObject({ drop: false, reason: 'page_changed', overlap: 0.4 });
  });

  it('the server annotation: each reading that counts carries its overlap with the one before it', () => {
    const same = OVERLAP_CASES[0], six = OVERLAP_CASES.find((c) => c.name.startsWith('six new pages'))!;
    const rows = [
      { checkedAt: '2026-11-01T08:00:00Z', position: 5, snapshot: same.older },
      { checkedAt: '2026-11-08T08:00:00Z', position: -1, snapshot: null },
      { checkedAt: '2026-11-15T08:00:00Z', position: 14, snapshot: six.older },
      { checkedAt: '2026-11-22T08:00:00Z', position: 15, snapshot: six.newer },
    ];
    expect(overlapAnnotations(rows)).toEqual([{}, {}, { overlapPrev: 1, overlapPrevAt: '2026-11-01T08:00:00Z' },
      { overlapPrev: 0.4, overlapPrevAt: '2026-11-15T08:00:00Z', overlapEarlier: [{ at: '2026-11-01T08:00:00Z', overlap: 0.4 }] }]);
    const longer = [{ checkedAt: '2026-10-18T08:00:00Z', position: 6, snapshot: same.older }, { checkedAt: '2026-10-25T08:00:00Z', position: 5, snapshot: same.older }, ...rows];
    const ann = overlapAnnotations(longer);
    expect(confirmedDropOf(longer.map((r, i) => ({ checkedAt: r.checkedAt, position: r.position, ...ann[i] })))).toMatchObject({ drop: false, reason: 'page_changed' });
  });
});

describe('the results page overlap (same measurement as RS.churn)', () => {
  for (const c of OVERLAP_CASES)
    it(c.name, () => {
      expect(serpOverlap(serpTopOf(c.older), serpTopOf(c.newer))).toBe(c.overlap);
    });
  it('a poisoned snapshot is told', () => {
    expect(poisonedSnapshot(OVERLAP_CASES.find((c) => c.name.startsWith('a poisoned'))!.newer)).toBe(true);
    expect(poisonedSnapshot(OVERLAP_CASES[0].newer)).toBe(false);
    expect(poisonedSnapshot('not json')).toBe(false);
  });
});

describe('the board: a fall in one reading is no mover and no "down"', () => {
  it('"ms 365 erp" at #5 then not found once: unconfirmed, not a mover; a second not-found reading is no move either (0 -> 0)', () => {
    const one = rankBoardOf({ own: ['ms 365 erp'], sources: [{ keyword: 'ms 365 erp', source: 'own', history: weekly([30, 39, -1, 0, 32, 0, 5, 0]) }] });
    expect(one.rows[0]!.move).toEqual({ kind: 'unconfirmed', places: 46, label: ONE_READING_NOT_FOUND });
    expect([one.movers.length, one.down, one.up]).toEqual([0, 0, 0]);
  });
  it('a confirmed drop stays a mover and counts as down; gains are unchanged', () => {
    const b = rankBoardOf({
      own: ['erp uae', 'crm uae'],
      sources: [
        { keyword: 'erp uae', source: 'own', history: weekly([5, 6, 5, 14, 15]) },
        { keyword: 'crm uae', source: 'own', history: weekly([40, 35, 30, 20, 8]) },
      ],
    });
    expect(b.movers.map((r) => `${r.keyword}: ${r.move.kind} ${r.move.label}`)).toEqual(['crm uae: up up 12 places', 'erp uae: down down 1 place']);
    expect([b.up, b.down]).toEqual([1, 1]);
  });
});

describe('the engine callback lists (rank.changed, summaries)', () => {
  it('confirmed_drops first, else own_drops, else drops', () => {
    expect(callbackDropsOf({ confirmed_drops: [], own_drops: ['a (5 -> 0)'], drops: ['a (5 -> 0)', 'b (3 -> 9)'] })).toEqual({ list: [], source: 'confirmed' });
    expect(callbackDropsOf({ own_drops: ['a (5 -> 0)'], drops: ['a', 'b'] })?.source).toBe('own');
    expect(callbackDropsOf({ drops: ['a', 'b'] })?.list.length).toBe(2);
    expect(callbackDropsOf({})).toBeNull();
  });
  it('a keyword is in a list as the engine\'s line or as an object', () => {
    expect(inDropList(['ms 365 erp (5 → not in top 50; the results page moving)'], 'MS 365 ERP')).toBe(true);
    expect(inDropList(['ms 365 erp system (5 → 12)'], 'ms 365 erp')).toBe(false);
    expect(inDropList([{ keyword: 'crm uae', previous: 4, current: 15 }], 'crm uae')).toBe(true);
    expect(inDropList([], 'crm uae')).toBe(false);
  });
});

describe('won ladders (C1.4)', () => {
  const page = { keyword: 'erp uae', rung: 4, state: 'published' as const, publishedAt: '2026-08-01T00:00:00Z', writtenAt: '2026-07-25T00:00:00Z', history: [] };
  const base = { pages: [page], siteWaiting: 0, maxWaiting: 3, now: Date.parse('2026-12-15T00:00:00Z') };
  it('says "checked every 4 weeks" (the engine checks a won ladder every 28 days)', () => {
    const s = ladderStatus({ ...base, headHistory: weekly([2, 1, 2, 3]) });
    expect(s.status).toBe('won');
    expect(s.statusText).toBe('Won: the main keyword has been in the top 3 for 4 checks in a row. No more pages; positions are checked every 4 weeks.');
  });
  it('a won ladder out of the top 3 in its last two readings says so; the status stays won; one reading out is not enough', () => {
    const slipped = ladderStatus({ ...base, settingsStatus: 'won', headHistory: weekly([2, 1, 2, 3, 5, 0]) });
    expect(slipped.status).toBe('won');
    expect(slipped.statusText.endsWith(` ${WON_SLIPPED_NOTE}.`)).toBe(true);
    expect(WON_SLIPPED_NOTE).toBe('Not in the top 3 in the last two checks');
    expect(ladderStatus({ ...base, settingsStatus: 'won', headHistory: weekly([2, 1, 2, 3, 2, 5]) }).statusText).not.toContain(WON_SLIPPED_NOTE);
  });
});
