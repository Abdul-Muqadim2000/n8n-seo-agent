import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { eventsFor, type CallbackFacts } from './integrations';
import { deliveryDecision } from './report-delivery';
import { rankStateView, rankUpdateHoldWords, rankUpdateOf, rankUpdateOver, rankUpdateWaitWords } from './rank-decisions';
import { googleAsOf, googleFigureOf } from './rank-move';
import { RANK_READINGS_COLUMNS, rankReadingTops } from './rank-protect';

// RP fix-app4 (2026-12-16): the items the engine fixer F-KIT2 left to the app.
const here = dirname(fileURLToPath(import.meta.url));
const BANNED = /—|–|[‘’“”]|\.\.\.|…/;

// ---------- 1. Search Console rows reach googleFigureOf with the time they were written ----------
describe('googleFigureOf reads when a served (camel case) row was written, as the engine reads checked_at', () => {
  // the Site Tracker (Monday 09:00) writes the week's rows an hour after the Rank Tracker's reading (Monday 08:00)
  const READING = '2026-11-16T08:00:00Z';
  const snake = { query: 'erp uae', domain: 'techand.ai', period_end: '2026-11-14', checked_at: '2026-11-16T09:00:00Z', position: 6, impressions: 30, prev_position: 5, prev_impressions: 28 };
  const camel = { query: 'erp uae', periodEnd: '2026-11-14', checkedAt: '2026-11-16T09:00:00Z', position: 6, impressions: 30, prevPosition: 5, prevImpressions: 28 };
  it('a row written after the reading is not known to it, stored or served shape alike', () => {
    expect(googleAsOf(googleFigureOf([snake], 'erp uae', 'techand.ai'), READING)).toBeNull();
    expect(googleAsOf(googleFigureOf([camel], 'erp uae'), READING)).toBeNull();
  });
  it('a row written before the reading is the figure, in both shapes', () => {
    const early = { ...camel, checkedAt: '2026-11-15T09:00:00Z' };
    expect(googleAsOf(googleFigureOf([early], 'erp uae'), READING)).toMatchObject({ position: 6, impressions: 30, periodEnd: '2026-11-14' });
    expect(googleAsOf(googleFigureOf([{ ...snake, checked_at: '2026-11-15T09:00:00Z' }], 'erp uae'), READING)).toMatchObject({ position: 6, periodEnd: '2026-11-14' });
  });
  it('without the time (an older server) the period end stands in, as the engine does for a row with no checked_at', () => {
    const { checkedAt: _drop, ...old } = camel;
    expect(googleAsOf(googleFigureOf([old], 'erp uae'), READING)).toMatchObject({ position: 6 });
  });
});

// ---------- 3. D7: the depth the engine judged on reaches the view ----------
describe('a D7 cause carries its depth (sure at 20, likely at 10)', () => {
  const row = (sure: string, ra: Record<string, unknown>) => ({ key: 'k', episode: 'ep1', state: 'slipping', earned: true, diagnosis: 'D7', diagnosis_sure: sure, diagnosis_json: JSON.stringify({ code: 'D7', sure, reason_args: ra }) });
  it('depth 20 sure, depth 10 likely, none on an older row', () => {
    expect(rankStateView(row('sure', { entrants: ['a.com'], depth: 20 }), []).cause.depth).toBe(20);
    const likely = rankStateView(row('likely', { entrants: ['a.com'], depth: 10 }), []);
    expect([likely.cause.depth, likely.diagnosisSure]).toEqual([10, 'likely']);
    expect(rankStateView(row('sure', { entrants: ['a.com'] }), []).cause.depth).toBeNull();
    expect(rankStateView(row('sure', { depth: 'x' }), []).cause.depth).toBeNull();
  });
});

// ---------- 4. seo_rank_readings: top20_json and aio, read safely ----------
describe('seo_rank_readings rows: the new columns', () => {
  const LC = join(here, '../../../n8n/seo-agent/ladder_common.py');
  it.skipIf(!existsSync(LC))('RANK_READINGS_COLUMNS equal ladder_common.py READINGS_COLS, in order', () => {
    const m = readFileSync(LC, 'utf8').match(/READINGS_COLS\s*=\s*\[([\s\S]*?)\]\n/);
    expect(m).toBeTruthy();
    expect([...m![1]!.matchAll(/\('([a-z_0-9]+)',/g)].map((x) => x[1])).toEqual([...RANK_READINGS_COLUMNS]);
  });
  it('an old row (no top20_json, no aio): its top 10, no top 20, no AI Overview', () => {
    const r = rankReadingTops({ top10_json: JSON.stringify([{ domain: 'www.a.com', kind: 'organic' }, 'https://b.com/x']) });
    expect(r).toEqual({ top10: [{ domain: 'a.com', kind: 'organic', p: 1 }, { domain: 'b.com', kind: '', p: 2 }], top20: null, aio: '' });
  });
  it('empty, broken or unknown values never throw and read as absent', () => {
    expect(rankReadingTops({ top10_json: '', top20_json: '', aio: '' })).toEqual({ top10: [], top20: null, aio: '' });
    expect(rankReadingTops({ top10_json: '{bad', top20_json: '[', aio: 'maybe' })).toEqual({ top10: [], top20: null, aio: '' });
    expect(rankReadingTops({ top20_json: '[]' }).top20).toBeNull();
    expect(rankReadingTops(null)).toEqual({ top10: [], top20: null, aio: '' });
  });
  it('a new row: its top 20 with places, and the AI Overview', () => {
    const top20 = Array.from({ length: 22 }, (_, i) => ({ d: `s${i + 1}.com`, p: i + 1 }));
    const r = rankReadingTops({ top10_json: JSON.stringify(top20.slice(0, 10)), top20_json: JSON.stringify(top20), aio: 'Cited' });
    expect(r.top20?.length).toBe(20);
    expect(r.top20?.[19]).toEqual({ domain: 's20.com', kind: '', p: 20 });
    expect(r.aio).toBe('cited');
  });
});

// ---------- 5. an update hold never says "rolling out" after the update ended ----------
describe('the update a hold is about, and its words', () => {
  const NOW = Date.parse('2026-12-16T10:00:00Z');
  const ev = (o: Record<string, unknown>) => ({ kind: 'core', title: 'December 2026 core update', status: 'complete', ...o });
  it('rankUpdateOf: rolling, ended (still settling), announced, none', () => {
    expect(rankUpdateOf([ev({ started_at: '2026-12-10', ended_at: '', status: 'rolling_out' })], NOW)).toMatchObject({ status: 'rolling', start: '2026-12-10', untilActions: '' });
    expect(rankUpdateOf([ev({ started_at: '2026-11-20', ended_at: '2026-12-10' })], NOW)).toMatchObject({ status: 'ended', end: '2026-12-10', untilActions: '2026-12-17', untilVerdicts: '2026-12-17' });
    expect(rankUpdateOf([ev({ started_at: '2026-12-20', ended_at: '', status: 'announced' })], NOW)).toMatchObject({ status: 'announced', start: '2026-12-20' });
    expect(rankUpdateOf([ev({ started_at: '2026-10-01', ended_at: '2026-10-20' })], NOW)).toBeNull();
    expect(rankUpdateOf([], NOW)).toBeNull();
  });
  it('rankUpdateOver: the fresh read first, then the engine\'s stored dates', () => {
    expect(rankUpdateOver({ update: null }, NOW)).toBe(true);
    expect(rankUpdateOver({ update: rankUpdateOf([ev({ started_at: '2026-12-10', status: 'rolling_out' })], NOW) }, NOW)).toBe(false);
    expect(rankUpdateOver({ cause: { updateEnd: '2026-12-10' } }, NOW)).toBe(true);
    expect(rankUpdateOver({ cause: { updateEnded: true } }, NOW)).toBe(true);
    expect(rankUpdateOver({ refreshWait: { blocked: 'update', until: '2026-12-17' } }, NOW)).toBe(true);   // the engine dates a wait only after the end
    expect(rankUpdateOver({ refreshWait: { blocked: 'update', until: '' } }, NOW)).toBe(false);
  });
  const ended = rankUpdateOf([ev({ started_at: '2026-11-20', ended_at: '2026-12-10' })], NOW);
  const rolling = rankUpdateOf([ev({ started_at: '2026-12-10', ended_at: '', status: 'rolling_out' })], NOW);
  const announced = rankUpdateOf([ev({ started_at: '2026-12-20', ended_at: '', status: 'announced' })], NOW);
  it('hold words: ended says ended and when we look again, never "rolling out"', () => {
    const t = rankUpdateHoldWords({ update: ended }, true, undefined, NOW);
    expect(t).toBe("Google's update ended on 2026-12-10. Rankings settle for a week or two after an update, so we wait before anything is done to the page and look again on 2026-12-17.");
    expect(rankUpdateHoldWords({ update: ended }, false, undefined, NOW)).toContain('before we call it a fall');
    // the stored row still says update, the read says none holds any more
    expect(rankUpdateHoldWords({ update: null, cause: { updateEnd: '2026-11-30' } }, true, undefined, NOW)).toMatch(/^Google's update ended on 2026-11-30\./);
    // no fresh read: the D5 dates the engine stored decide
    expect(rankUpdateHoldWords({ cause: { updateEnd: '2026-12-01' } }, true, undefined, NOW)).not.toMatch(/rolling out/);
    expect(rankUpdateHoldWords({ update: rolling }, true, undefined, NOW)).toMatch(/rolling out/);
    expect(rankUpdateHoldWords({}, false, undefined, NOW)).toMatch(/rolling out/);
    expect(rankUpdateHoldWords({ update: announced }, true, undefined, NOW)).toBe('Google has announced an update for 2026-12-20. We wait until it has ended before anything is done to the page.');
  });
  it('refresh wait words: the decision card and the route say the same', () => {
    expect(rankUpdateWaitWords({ until: '' }, ended, undefined, NOW)).toBe("Google's update ended on 2026-12-10, and rankings are still settling after it, so a refresh now could not be judged. You can choose it after 2026-12-17.");
    expect(rankUpdateWaitWords({ until: '2026-12-17' }, undefined, undefined, NOW)).toMatch(/^Google's update ended, .* after 2026-12-17\.$/);
    expect(rankUpdateWaitWords({ until: '' }, rolling, undefined, NOW)).toBe('Google is rolling out an update, so a refresh now could not be judged. You can choose it once the update ends.');
    expect(rankUpdateWaitWords({ until: '' }, null, undefined, NOW)).toMatch(/after our next weekly check\.$/);
    expect(rankUpdateWaitWords({ until: '' }, announced, undefined, NOW)).toMatch(/^Google has announced an update for 2026-12-20/);
  });
  it('every sentence follows the copy rules', () => {
    for (const t of [
      rankUpdateHoldWords({ update: ended }, true, undefined, NOW), rankUpdateHoldWords({ update: rolling }, false, undefined, NOW), rankUpdateHoldWords({ update: announced }, true, undefined, NOW),
      rankUpdateWaitWords({ until: '' }, ended, undefined, NOW), rankUpdateWaitWords({ until: '' }, rolling, undefined, NOW), rankUpdateWaitWords({ until: '' }, null, undefined, NOW),
    ])
      expect(t).not.toMatch(BANNED);
  });
  it('the view carries the update only when it was read', () => {
    const row = { key: 'k', episode: 'ep1', state: 'slipping', earned: true, hold_reason: 'update' };
    expect('update' in rankStateView(row, [], NOW)).toBe(false);
    expect(rankStateView(row, [], NOW, { update: ended }).update).toEqual(ended);
    expect(rankStateView(row, [], NOW, { update: null }).update).toBeNull();
  });
});

// ---------- 6. the Site Tracker's rank_protect.changed changes nothing the app sends ----------
describe('the callback\'s rank_protect field (client-visible changes only) is read by nothing that leaves the app', () => {
  const base = { domain: 'techand.ai', alerts: [{ level: 'high', text: 'Clicks fell 40%' }], summary: {}, period: { current: { start: '2026-11-17', end: '2026-12-14' } } };
  const facts = (payload: Record<string, unknown>): CallbackFacts => ({
    stage: 'site_tracker', status: 'success', payload,
    report: { id: 'r1', title: 'Weekly site report', stage: 'site_tracker', status: 'success', receivedAt: '2026-12-14T09:00:00Z', scheduled: true, runId: null, websiteId: 's1', url: 'https://app/r1' },
    runBefore: null, runAfter: null,
  });
  it('events and the delivery rule are the same with the field (on, changes) and without it (off / shadow)', () => {
    const on = { ...base, rank_protect: { changed: 3, open_decisions: 2, incident: 'site_techand-ai:2026-12-14' } };
    expect(eventsFor(facts(on))).toEqual(eventsFor(facts(base)));
    expect(deliveryDecision({ stage: 'site_tracker', status: 'success', payload: on })).toEqual(deliveryDecision({ stage: 'site_tracker', status: 'success', payload: base }));
  });
});
