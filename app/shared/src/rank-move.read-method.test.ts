import { describe, expect, it } from 'vitest';
import { confirmedDropOf, READ_METHOD_LABEL, READ_METHOD_NOTE, readMethodChanged, sameMethodReadings, type RankReading } from './rank-move';
import { confirmedMoveOf, rankBoardOf } from './tracked-keywords';

// RP C1.3 read method (2026-12-16): the engine sends resolve_poisoned_results explicitly and stamps each reading ('' before, 'pr1' after).
// A reading is compared only with earlier readings of the same method; across the switch there is no climb, no drop, no alert.

const R = (checkedAt: string, position: number, readMethod?: string): RankReading => ({ checkedAt, position, ...(readMethod != null ? { readMethod } : {}) });

describe('RP C1.3 read method', () => {
  it('the note is the engine\'s words and follows the copy rules', () => {
    expect(READ_METHOD_NOTE).toBe("We improved how we read Google's results this week, so this week's position is not compared with earlier ones.");
    for (const t of [READ_METHOD_NOTE, READ_METHOD_LABEL]) expect(t).not.toMatch(/[—“”‘’…]|because|caused|due to/i);
  });

  it('week N "" not found, week N+1 pr1 #8: not compared (no climb, no drop, the note)', () => {
    const h = [R('2026-12-07', 6), R('2026-12-14', 0), R('2026-12-21', 8, 'pr1')];
    expect(readMethodChanged(h)).toBe(true);
    const c = confirmedDropOf(h);
    expect(c).toMatchObject({ drop: false, reason: 'method_changed', label: READ_METHOD_NOTE });
    const m = confirmedMoveOf(0, 8, h);
    expect(m).toEqual({ kind: 'unconfirmed', places: 0, label: READ_METHOD_LABEL });
  });

  it('a fall across the switch is not a drop either', () => {
    const h = [R('2026-12-07', 3, ''), R('2026-12-14', 4, ''), R('2026-12-21', 40, 'pr1')];
    expect(confirmedDropOf(h).drop).toBe(false);
    expect(confirmedMoveOf(4, 40, h).kind).toBe('unconfirmed');
  });

  it('week N+2 pr1 #12 after pr1 #8: a normal comparison', () => {
    const h = [R('2026-12-14', 0), R('2026-12-21', 8, 'pr1'), R('2026-12-28', 12, 'pr1')];
    expect(readMethodChanged(h)).toBe(false);
    expect(sameMethodReadings(h).readings.map((x) => x.position)).toEqual([8, 12]);
    expect(confirmedDropOf(h)).toMatchObject({ drop: false, reason: 'within_line' });   // #8 -> #12 compared as usual (inside the line of #8)
    expect(confirmedMoveOf(8, 12, h).label).not.toBe(READ_METHOD_LABEL);
    const up = [R('2026-12-14', 0), R('2026-12-21', 12, 'pr1'), R('2026-12-28', 8, 'pr1')];
    expect(confirmedMoveOf(12, 8, up)).toMatchObject({ kind: 'up', places: 4 });
  });

  it('a drop is confirmed only by readings of one method (the "" baseline is not a step of a pr1 sequence)', () => {
    // RP fix-kit H1: the baseline is the position held in several readings before the pair (5, 6, 5), never one reading
    const mixed = [R('2026-11-16', 5), R('2026-11-23', 6), R('2026-11-30', 5), R('2026-12-07', 20, 'pr1'), R('2026-12-14', 22, 'pr1')];
    expect(confirmedDropOf(mixed).drop).toBe(false);
    const same = [R('2026-11-16', 5, 'pr1'), R('2026-11-23', 6, 'pr1'), R('2026-11-30', 5, 'pr1'), R('2026-12-07', 20, 'pr1'), R('2026-12-14', 22, 'pr1')];
    expect(confirmedDropOf(same)).toMatchObject({ drop: true, reason: 'confirmed' });
  });

  it('one method throughout: the same result as before (absent = "")', () => {
    const plain = [R('2026-11-30', 5), R('2026-12-07', 20), R('2026-12-14', 22)];
    const blank = plain.map((x) => ({ ...x, readMethod: '' }));
    expect(confirmedDropOf(blank)).toEqual(confirmedDropOf(plain));
    expect(confirmedMoveOf(20, 22, blank)).toEqual(confirmedMoveOf(20, 22, plain));
    expect(readMethodChanged(plain)).toBe(false);
  });

  it('the board: a row read another way is not a mover, the next week moves again', () => {
    const src = (h: RankReading[]) => [{ keyword: 'peppol uae', source: 'own' as const, history: h }];
    const b1 = rankBoardOf({ own: ['peppol uae'], sources: src([R('2026-12-14', 0), R('2026-12-21', 8, 'pr1')]) });
    expect(b1.rows[0].move).toEqual({ kind: 'unconfirmed', places: 0, label: READ_METHOD_LABEL });
    expect(b1.movers).toEqual([]);
    expect(b1.up + b1.down).toBe(0);
    const b2 = rankBoardOf({ own: ['peppol uae'], sources: src([R('2026-12-14', 0), R('2026-12-21', 12, 'pr1'), R('2026-12-28', 8, 'pr1')]) });
    expect(b2.rows[0].move.kind).toBe('up');
    expect(b2.up).toBe(1);
  });
});
