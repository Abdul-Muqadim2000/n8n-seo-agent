// RANK PROTECTION A2 (2026-12-15, CONTRACTS C7, C9, C10, C11): the app's pure rules over the engine's keyword states.
import { describe, expect, it } from 'vitest';
import { ladderStatus } from './ladders';
import {
  lookAfterPageGate,
  lookAfterVerdict,
  rankDecidable,
  rankHoldDecidedOf,
  rankOpenCardKeys,
  rankWaitOf,
  rankWithoutFailed,
  pageSnapshotOf,
  rankChoicesOf,
  rankFallGroups,
  rankFallItem,
  rankFallPick,
  rankGoogleThin,
  rankHowWeKnow,
  rankHeldKeysOf,
  rankNoticeKeyOf,
  rankRefreshWaitOf,
  rankStateView,
  rankSuppressed,
} from './rank-decisions';

type Row = Record<string, unknown>;
const NOW = Date.parse('2026-12-15T12:00:00Z');
const OFFERED = JSON.stringify([{ choice: 'leave' }, { choice: 'refresh', suggested: true }, { choice: 'replan' }, { choice: 'snooze' }]);
const iso = (d: number) => new Date(NOW - d * 864e5).toISOString();
const row = (i: number, over: Row = {}): Row => ({
  key: `site_x|kw ${i}|2784`, site_id: 'site_x', keyword: `erp ${i}`, ladder_id: i === 0 ? 'lad_a' : '', rung: i === 0 ? 4 : null, earned: true, state: 'lost',
  state_since: iso(40), episode: `ep-${i}`, episode_at: iso(40), baseline: 4, site_position: 0, g_position: 31, g_impressions: 100, g_days: 14,
  g_prev_impressions: 500 + 100 * i, tier: 2, diagnosis: 'D7', diagnosis_sure: 'sure', hold_reason: '', incident: '', target_url: `https://x.example/p${i}`,
  basis_json: JSON.stringify({ clean_n: 3, g_thin: false, first_bad_at: iso(40).slice(0, 10) }), choices_json: OFFERED, ...over,
});

describe('rank-decisions: choices', () => {
  it('reads the engine\'s choice objects in order; `fix` is a site task, never a decision', () => {
    expect(rankChoicesOf(row(0, { choices_json: JSON.stringify([{ choice: 'fix', task: 'page_fix' }, { choice: 'snooze' }]) }))).toEqual(['snooze']);
    expect(rankChoicesOf(row(0, { choices_json: JSON.stringify(['leave', 'replan', 'bogus']) }))).toEqual(['leave', 'replan']);
  });
  it('without the column at all (a row older than it), the kit decides (D7 sure and a large lasting fall offers refresh)', () => {
    const { choices_json: _c, ...old } = row(0);
    expect(rankChoicesOf(old)).toContain('refresh');
    expect(rankChoicesOf({ ...old, diagnosis: 'D3o' })).not.toContain('refresh');
  });
  it('M5: a stored empty list means the engine offered nothing (no fallback that adds refresh to an unconfirmed fall)', () => {
    expect(rankChoicesOf(row(0, { choices_json: '' }))).toEqual([]);
    expect(rankChoicesOf(row(0, { choices_json: '[]' }))).toEqual([]);
    expect(rankChoicesOf(row(0, { choices_json: null }))).toEqual([]);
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

describe('rank-decisions: fix round (REVIEW_APP 2026-12-15)', () => {
  const snooze = (r: Row, until = iso(-5)) => ({ state_key: r.key, episode: r.episode, choice: 'snooze', until, at: iso(1) });

  it('M1: "ask me later" is no answer for the hold: the ladder stays held and says until when', () => {
    const r = row(0);
    expect(rankHoldDecidedOf(r, [snooze(r)])).toBe(false);
    expect(rankHoldDecidedOf(r, [{ ...snooze(r), choice: 'remind' }])).toBe(false);
    expect(rankHoldDecidedOf(r, [{ state_key: r.key, episode: 'ep-0', choice: 'leave', at: iso(1) }])).toBe(true);
    expect(rankHoldDecidedOf(r, [{ state_key: r.key, episode: 'ep-old', choice: 'leave', at: iso(1) }])).toBe(false);
    expect(rankHeldKeysOf([r], 'United Arab Emirates', [snooze(r)], NOW).ladders.has('lad_a')).toBe(true);
    expect(rankHeldKeysOf([r], 'United Arab Emirates', [{ state_key: r.key, episode: 'ep-0', choice: 'leave', at: iso(1) }], NOW).ladders.has('lad_a')).toBe(false);
    expect(rankWaitOf(r, [snooze(r)], NOW)).toEqual({ choice: 'snooze', until: iso(-5) });
    expect(rankWaitOf(r, [snooze(r, iso(2))], NOW)).toBeNull();
    const base = { settingsStatus: 'active', queued: false, pages: [], headHistory: [], siteWaiting: 0, maxWaiting: 3, now: NOW, headRank: { state: 'lost', baseline: 2, site_position: 0 } };
    const text = ladderStatus({ ...base, headRankWaitUntil: '2026-12-20T09:00:00.000Z' } as never).statusText;
    expect(text).toContain('You asked us to ask again on');
    expect(text).toContain('no page of this ladder is written');
    expect(text).not.toContain('You have chosen what to do');
    expect(text).not.toMatch(/[—‘’“”]|\.\.\./);
  });

  it('M5: only an earned confirmed fall (or a watch row with a page problem) can be decided; D0 never', () => {
    expect(rankDecidable(row(0))).toBe(true);
    expect(rankDecidable(row(0, { diagnosis: 'D0' }))).toBe(false);
    expect(rankDecidable(row(0, { earned: false }))).toBe(false);
    expect(rankDecidable(row(0, { state: 'holding' }))).toBe(false);
    expect(rankDecidable(row(0, { state: 'watch', diagnosis: 'D1' }))).toBe(true);
    expect(rankDecidable(row(0, { state: 'watch', diagnosis: 'D7' }))).toBe(false);
  });

  it('M2: a refresh whose run failed is no answer: the card opens again and the view says it did not finish', () => {
    const r = row(0);
    const ref = { state_key: r.key, episode: 'ep-0', choice: 'refresh', request_id: 'req-1', at: iso(2) };
    expect(rankWithoutFailed([ref], new Set(['req-1']))).toEqual([]);
    expect(rankWithoutFailed([ref], new Set(['other']))).toEqual([ref]);
    const v = rankStateView(r, [], NOW, { failed: new Map([[`${r.key}|ep-0`, { at: iso(1), requestId: 'req-1' }]]) });
    expect(v.refreshFailed).toEqual({ at: iso(1), requestId: 'req-1' });
    expect(v.needsDecision).toBe(true);
  });

  it('M3: one card gate: only cards the job opened, at most 3, an incident as one card, none while the kill switch is on', () => {
    const rows = [0, 1, 2, 3].map((i) => row(i));
    const groups = rankFallGroups(rows, [], NOW);
    const noticed = new Set(groups.slice(0, 2).map(rankNoticeKeyOf));
    const open = rankOpenCardKeys(rows, [], noticed, { killed: false, now: NOW });
    expect([...open].sort()).toEqual(groups.slice(0, 2).map((g) => (g.kind === 'search' ? String(g.row.key) : '')).sort());
    expect(rankOpenCardKeys(rows, [], noticed, { killed: true, now: NOW }).size).toBe(0);
    const inc = [1, 2, 3].map((i) => row(i, { incident: 'site_x:2026-11-05' }));
    const incOpen = rankOpenCardKeys(inc, [], new Set(rankFallGroups(inc, [], NOW).map(rankNoticeKeyOf)), { killed: false, now: NOW });
    expect(incOpen.size).toBe(3);
    const r = row(5);
    expect(rankStateView(r, [], NOW, { open: new Set() }).needsDecision).toBe(false);
    expect(rankStateView(r, [], NOW, { open: new Set([String(r.key)]) }).needsDecision).toBe(true);
    expect(rankStateView(r, [], NOW, { open: new Set([String(r.key)]), planned: new Map([[`${r.key}|ep-5`, { id: 'p1', dueAt: iso(-2) }]]) })).toMatchObject({ needsDecision: false, planned: { id: 'p1' } });
  });

  it('L8: an ordinary reader gets no engine-only fields (tier, raw basis, raw events, the incident site id)', () => {
    const r = row(0, { incident: 'site_x:2026-11-05', events_json: JSON.stringify([{ at: iso(3), kind: 'state', from: 'holding', to: 'lost', by: 'user-123', secret: 'x' }]) });
    const client = rankStateView(r, [], NOW, { internal: false });
    expect(client).toMatchObject({ tier: null, basis: {}, incident: '2026-11-05', events: [{ at: iso(3), kind: 'state', from: 'holding', to: 'lost', by: 'client' }] });
    const admin = rankStateView(r, [], NOW, { internal: true });
    expect(admin).toMatchObject({ tier: 2, incident: 'site_x:2026-11-05' });
  });

  it('C11: the stored copy shows only for a refresh whose run kept one', () => {
    const r = row(0);
    const d = { state_key: r.key, episode: 'ep-0', choice: 'refresh', request_id: 'req-9', by: 'u1', at: iso(1) };
    expect(rankStateView(r, [d], NOW, { snapshots: new Map([['req-9', { id: 'v1', at: iso(1) }]]) }).snapshot).toEqual({ id: 'v1', at: iso(1) });
    expect(rankStateView(r, [d], NOW, { snapshots: new Map() }).snapshot).toBeNull();
  });

  describe('Look after: the engine\'s waits, the page gate and an unreadable decisions table', () => {
    const ladder = { ladder_id: 'lad_a', look_after: true, look_after_cap: 1, look_after_since: iso(300) };
    const verdict = (over: Row = {}, o: Partial<Parameters<typeof lookAfterVerdict>[0]> = {}) =>
      lookAfterVerdict({ ladderRow: { ...ladder }, row: row(0, over), decisions: [], rows: [row(0, over)], killed: false, now: NOW, ...o }).code;
    it('M6: fails closed when the decisions could not be read', () => expect(verdict({}, { decisionsUnread: true })).toBe('unread'));
    it('M7 / H4: the refresh the engine holds back (settling page, Google update) is not started', () => {
      expect(verdict({ choices_json: JSON.stringify([{ choice: 'refresh', blocked: 'update', until: '2026-12-20' }]) })).toBe('update');
      expect(verdict({ choices_json: JSON.stringify([{ choice: 'refresh', blocked: 'settle', until: '2026-12-20' }]) })).toBe('settle');
      expect(verdict({ choices_json: JSON.stringify([{ choice: 'refresh', look_after: false, look_after_why: 'incident' }]) })).toBe('incident');
      expect(verdict({ choices_json: JSON.stringify([{ choice: 'leave' }]) })).toBe('not_competitor');
    });
    it('the page gate: our own recent publish settles, the client\'s own later edit opens a card instead, unread fails closed', () => {
      const url = 'https://x.example/p0';
      expect(lookAfterPageGate(url, { logs: null, watch: [], now: NOW })).toBe('unread');
      expect(lookAfterPageGate(url, { logs: [], watch: [], now: NOW })).toBe('');
      expect(lookAfterPageGate(url, { logs: [{ published_url: 'https://www.x.example/p0/', published_at: iso(20) }], watch: [], now: NOW })).toBe('settle');
      expect(lookAfterPageGate(url, { logs: [{ published_url: url, published_at: iso(120) }], watch: [{ url, last_change_at: iso(90) }], now: NOW })).toBe('client_edit');
      expect(lookAfterPageGate(url, { logs: [{ published_url: url, published_at: iso(120) }], watch: [{ url, last_change_at: iso(120) }], now: NOW })).toBe('');
      expect(lookAfterPageGate(url, { logs: [], watch: [{ url, last_change_at: iso(10) }], now: NOW })).toBe('client_edit');
      expect(verdict({}, { logs: [], watch: [{ url, last_change_at: iso(10) }] })).toBe('client_edit');
      expect(verdict({}, { logs: null, watch: [] })).toBe('unread');
      expect(verdict({}, { logs: [], watch: [] })).toBe('act');
    });
  });
});

describe('rank-decisions: Look-after ladders say what Look after may do (SEO review M9)', () => {
  it('the Needs-you card and the ladder status', () => {
    const g = rankFallGroups([row(0)], [], NOW)[0]!;
    expect(rankFallItem(g, 0).detail).toContain('Nothing on your page is rewritten until you choose');
    const la = rankFallItem(g, 0, new Set(['lad_a'])).detail;
    expect(la).toContain('Look after is on for this ladder');
    expect(la).not.toContain('Nothing on your page is rewritten');
    const base = { settingsStatus: 'active', queued: false, pages: [], headHistory: [], siteWaiting: 0, maxWaiting: 3, now: NOW, headRank: { state: 'lost', baseline: 2, site_position: 0 } };
    expect(ladderStatus({ ...base, headLookAfter: true } as never).statusText).toContain('Look after is on: it may plan a refresh of the main page');
    expect(ladderStatus(base as never).statusText).toContain('Nothing is rewritten until you choose');
  });
});

// RP fix-app3 (2026-12-16, REVIEW_VERIFY M-2, REVIEW_SEO M8)
describe('rank-decisions fix-app3: a confirmed fall never reads as unconfirmed; Look after says when Google shows a search too rarely', () => {
  it('"How we know" on a slipping / lost search with Google too thin says our checks confirmed it', () => {
    const thinFall = row(0, { hold_reason: 'thin', g_days: 2, g_position: null });
    expect(rankHowWeKnow(thinFall)).toBe("Confirmed by 3 of our checks; Google shows this search too rarely for its own figures to add to that.");
    expect(rankHowWeKnow({ ...thinFall, state: 'slipping' })).toContain('Confirmed by 3 of our checks');
    expect(rankHowWeKnow({ ...thinFall, state: 'watch' })).toBe('Seen in 3 of our checks; Google has too few searches for this to confirm.');
  });
  it('rankGoogleThin: the engine\'s google_thin first, then basis g_thin, then the figure itself', () => {
    expect(rankGoogleThin(row(0))).toBe(false);
    expect(rankGoogleThin(row(0, { basis_json: JSON.stringify({ g_thin: true }) }))).toBe(true);
    expect(rankGoogleThin(row(0, { choices_json: JSON.stringify([{ choice: 'refresh', look_after: false, look_after_why: 'google_thin' }]) }))).toBe(true);
    expect(rankGoogleThin(row(0, { basis_json: JSON.stringify({ look_after_why: 'google_thin', g_thin: false }) }))).toBe(true);
    expect(rankGoogleThin(row(0, { basis_json: '{}', g_impressions: 2 }))).toBe(true);
    expect(rankGoogleThin(row(0, { basis_json: '{}', g_impressions: 40, g_days: 10 }))).toBe(false);
    expect(rankStateView(row(0, { basis_json: JSON.stringify({ g_thin: true }) }), [], NOW).googleThin).toBe(true);
  });
  it('the Needs-you card of a Look-after ladder whose search Google shows too rarely does not say Look after may refresh', () => {
    const g = rankFallGroups([row(0, { basis_json: JSON.stringify({ clean_n: 3, g_thin: true }) })], [], NOW)[0]!;
    const d = rankFallItem(g, 0, new Set(['lad_a'])).detail;
    expect(d).toContain('Google shows this search too rarely for it to refresh the page by itself');
    expect(d).toContain('nothing on your page is rewritten until you choose');
    expect(d).not.toContain('it may plan a refresh');
  });
});
