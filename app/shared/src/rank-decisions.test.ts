// RANK PROTECTION A2 (2026-12-15, CONTRACTS C7, C9, C10, C11): the app's pure rules over the engine's keyword states.
import { describe, expect, it } from 'vitest';
import { ladderStatus } from './ladders';
import {
  lookAfterVerdict,
  pageSnapshotOf,
  rankChoicesOf,
  rankFallGroups,
  rankFallItem,
  rankFallPick,
  rankHeldKeysOf,
  rankNoticeKeyOf,
  rankRefreshWaitOf,
  rankStateView,
  rankSuppressed,
} from './rank-decisions';

type Row = Record<string, unknown>;
const NOW = Date.parse('2026-12-15T12:00:00Z');
const iso = (d: number) => new Date(NOW - d * 864e5).toISOString();
const row = (i: number, over: Row = {}): Row => ({
  key: `site_x|kw ${i}|2784`, site_id: 'site_x', keyword: `erp ${i}`, ladder_id: i === 0 ? 'lad_a' : '', rung: i === 0 ? 4 : null, earned: true, state: 'lost',
  state_since: iso(40), episode: `ep-${i}`, episode_at: iso(40), baseline: 4, site_position: 0, g_position: 31, g_impressions: 100, g_days: 14,
  g_prev_impressions: 500 + 100 * i, tier: 2, diagnosis: 'D7', diagnosis_sure: 'sure', hold_reason: '', incident: '', target_url: `https://x.example/p${i}`,
  basis_json: JSON.stringify({ clean_n: 3, g_thin: false, first_bad_at: iso(40).slice(0, 10) }), choices_json: '', ...over,
});

describe('rank-decisions: choices', () => {
  it('reads the engine\'s choice objects in order; `fix` is a site task, never a decision', () => {
    expect(rankChoicesOf(row(0, { choices_json: JSON.stringify([{ choice: 'fix', task: 'page_fix' }, { choice: 'snooze' }]) }))).toEqual(['snooze']);
    expect(rankChoicesOf(row(0, { choices_json: JSON.stringify(['leave', 'replan', 'bogus']) }))).toEqual(['leave', 'replan']);
  });
  it('without a stored list, the kit decides (D7 sure and a large lasting fall offers refresh)', () => {
    expect(rankChoicesOf(row(0))).toContain('refresh');
    expect(rankChoicesOf(row(0, { diagnosis: 'D3o' }))).not.toContain('refresh');
  });
  it('a refresh that must wait says why and until when', () => {
    expect(rankRefreshWaitOf(row(0, { choices_json: JSON.stringify([{ choice: 'refresh', blocked: 'settle', until: '2026-12-20' }]) }))).toEqual({ blocked: 'settle', until: '2026-12-20' });
    expect(rankRefreshWaitOf(row(0, { choices_json: JSON.stringify([{ choice: 'refresh' }]) }))).toBeNull();
  });
});

describe('rank-decisions: cards', () => {
  it('3 a week, most impressions lost first; noticed cards stay; the rest wait', () => {
    const groups = rankFallGroups([0, 1, 2, 3, 4].map((i) => row(i)), [], NOW);
    const first = rankFallPick(groups, new Set(), 0);
    expect(first.fresh.map((g) => (g.kind === 'search' ? g.row.keyword : ''))).toEqual(['erp 4', 'erp 3', 'erp 2']);
    expect(first.more).toBe(2);
    const later = rankFallPick(groups, new Set(first.fresh.map(rankNoticeKeyOf)), 3);
    expect(later.fresh).toEqual([]);
    expect(later.show).toHaveLength(3);
  });
  it('only earned, confirmed, tier-2 falls; an answer in the episode closes the card; snooze reopens after its date', () => {
    expect(rankFallGroups([row(0, { tier: 1 }), row(1, { earned: false }), row(2, { state: 'watch' }), row(3, { diagnosis: 'D0' })], [], NOW)).toEqual([]);
    const r = row(0);
    expect(rankFallGroups([r], [{ state_key: r.key, episode: 'ep-0', choice: 'leave', at: iso(1) }], NOW)).toEqual([]);
    expect(rankFallGroups([r], [{ state_key: r.key, episode: 'ep-old', choice: 'leave', at: iso(1) }], NOW)).toHaveLength(1);
    expect(rankFallGroups([r], [{ state_key: r.key, episode: 'ep-0', choice: 'snooze', until: iso(-3), at: iso(1) }], NOW)).toEqual([]);
    expect(rankFallGroups([r], [{ state_key: r.key, episode: 'ep-0', choice: 'snooze', until: iso(1), at: iso(15) }], NOW)).toHaveLength(1);
  });
  it('an incident is one card; the words are plain (no em dash, curly quotes or ellipsis) and claim no cause', () => {
    const g = rankFallGroups([1, 2, 3].map((i) => row(i, { incident: 'site_x:2026-11-05' })), [], NOW);
    expect(g).toHaveLength(1);
    const item = rankFallItem(g[0]!);
    expect(item.title).toBe('3 searches fell in the same 2 weeks');
    const one = rankFallItem(rankFallGroups([row(0)], [], NOW)[0]!, 2);
    expect(one.title).toBe('"erp 0" is no longer found on Google (it was about #4)');
    expect(one.action).toMatchObject({ page: 'pipeline/ladders/lad_a' });
    for (const t of [item.title, item.detail, one.title, one.detail]) {
      expect(t).not.toMatch(/[—‘’“”]|\.\.\./);
      expect(t).not.toMatch(/\bbecause\b|\bcaused\b/i);
    }
  });
});

describe('rank-decisions: suppression (C9.5)', () => {
  it('held searches, pages and undecided fallen ladders; nothing when off (null)', () => {
    const held = rankHeldKeysOf([row(0), row(1, { state: 'holding' })], 'United Arab Emirates', [], NOW);
    expect(rankSuppressed(held, { keyword: 'erp 0' })).toBe(true);
    expect(rankSuppressed(held, { url: 'https://www.x.example/p0/' })).toBe(true);
    expect(rankSuppressed(held, { ladderId: 'lad_a' })).toBe(true);
    expect(rankSuppressed(held, { keyword: 'erp 1', url: 'https://x.example/p1' })).toBe(false);
    expect(rankSuppressed(null, { keyword: 'erp 0' })).toBe(false);
  });
});

describe('rank-decisions: the ladder shows `fell` (C10.2)', () => {
  const base = { settingsStatus: 'active', queued: false, pages: [], headHistory: [{ position: 2, checkedAt: iso(60) }, { position: 2, checkedAt: iso(30) }], siteWaiting: 0, maxWaiting: 3, now: NOW } as never;
  it('before won, from the head row', () => {
    const won = ladderStatus(base);
    const fell = ladderStatus({ ...(base as object), headRank: { state: 'lost', baseline: 2, site_position: 0 } } as never);
    expect(fell.status).toBe('fell');
    expect(won.status).not.toBe('fell');
    expect(fell.statusText).toContain('It was about #2 and is no longer found');
    expect(ladderStatus({ ...(base as object), headRank: { state: 'slipping', baseline: 3, site_position: 14 }, headRankDecided: true } as never).statusText).toContain('You have chosen what to do');
    expect(ladderStatus({ ...(base as object), headRank: { state: 'watch', baseline: 3, site_position: 6 } } as never).status).not.toBe('fell');
  });
});

describe('rank-decisions: Look after (C7.2)', () => {
  const ladder = { ladder_id: 'lad_a', look_after: true, look_after_cap: 1, look_after_since: iso(300) };
  const v = (over: Row = {}, decisions: Row[] = [], rows?: Row[], killed = false) => lookAfterVerdict({ ladderRow: { ...ladder }, row: row(0, over), decisions, rows: rows ?? [row(0, over)], killed, now: NOW }).code;
  it('acts on a large lasting D7 fall, sure, Google not thin', () => expect(v()).toBe('act'));
  it('refuses: off, killed, decided, not sure, another cause, thin, a hold, a small fall', () => {
    expect(lookAfterVerdict({ ladderRow: { ...ladder, look_after: false }, row: row(0), decisions: [], rows: [], killed: false, now: NOW }).code).toBe('off');
    expect(v({}, [], undefined, true)).toBe('killed');
    expect(v({}, [{ state_key: row(0).key, episode: 'ep-0', choice: 'snooze', until: iso(-3), at: iso(1) }])).toBe('decided');
    expect(v({ diagnosis_sure: 'likely' })).toBe('not_sure');
    expect(v({ diagnosis: 'D4' })).toBe('not_competitor');
    expect(v({ basis_json: JSON.stringify({ g_thin: true }) })).toBe('thin');
    expect(v({ hold_reason: 'settle' })).toBe('held');
    expect(v({ state: 'slipping', site_position: 14, g_position: 14 })).toBe('not_large');
  });
  const act = (daysAgo: number, url = 'https://x.example/p0', ref = '') => ({ key: `k${daysAgo}`, state_key: 'k', episode: `e${daysAgo}`, choice: 'refresh', by: 'look_after', at: iso(daysAgo), request_id: ref, note: `look_after ladder=lad_a page=${url}` });
  it('caps: once a month for the ladder, twice a page in 6 months', () => {
    expect(v({}, [act(1)])).toBe('month_cap');
    expect(v({}, [act(40), act(100)])).toBe('page_cap');
    expect(v({}, [act(40), act(200)])).toBe('act');
  });
  it('pauses after 2 refreshes that did not bring the page back (cant_tell counts)', () => {
    const rows = [row(0), row(7, { action_ref: 'r1', outcome: 'not_back' }), row(8, { action_ref: 'r2', outcome: 'cant_tell' })];
    expect(v({}, [act(40, 'https://x.example/a', 'r1'), act(100, 'https://x.example/b', 'r2')], rows)).toBe('paused');
    const back = [row(0), row(7, { action_ref: 'r1', outcome: 'back_up' }), row(8, { action_ref: 'r2', outcome: 'cant_tell' })];
    expect(v({}, [act(40, 'https://x.example/a', 'r1'), act(100, 'https://x.example/b', 'r2')], back)).toBe('act');
  });
});

describe('rank-decisions: snapshot and view', () => {
  it('title, main heading, meta description and the main text (scripts, nav and footer left out)', () => {
    const s = pageSnapshotOf('<html><head><title>A &amp; B</title><meta name="description" content="Desc"></head><body><nav>Menu</nav><main><h1>Head</h1><p>Body text</p><script>x()</script></main><footer>F</footer></body></html>');
    expect(s).toEqual({ title: 'A & B', h1: 'Head', metaDescription: 'Desc', mainText: 'Head Body text' });
  });
  it('the view says whether a decision is needed and what was decided', () => {
    const r = row(0, { choices_json: JSON.stringify([{ choice: 'leave' }, { choice: 'refresh', suggested: true, look_after: false, look_after_why: 'cap_month' }]) });
    const open = rankStateView(r, [], NOW);
    expect(open).toMatchObject({ needsDecision: true, suggested: 'refresh', choices: ['leave', 'refresh'], decision: null, lookAfterWhy: 'cap_month', refreshWait: null });
    const done = rankStateView(r, [{ state_key: r.key, episode: 'ep-0', choice: 'leave', by: 'u1', at: iso(1) }], NOW);
    expect(done).toMatchObject({ needsDecision: false, decision: { choice: 'leave', by: 'client' } });
  });
});
