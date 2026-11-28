// TR28-K H7 / M19 (tester report 2026-11-28, both sites). Anonymised production shape of keyword research run 13297 (techand.ai, 12 Nov):
// 400 current rows = 166 topic heads (130 hard, 36 months) + 26 grouped searches + 108 searches stopped after their results page was read
// (grouped alone, never a head) + 100 searches stopped before it was read (no group). The page said "266 topics" and listed 166.
import { describe, expect, it } from 'vitest';
import { kiBrandTokens, kiIsTopic, kiKeywordMatches, kiKeywordView, kiPlanForClient, kiPlanRunId, kiRunView, kiSummaryOf } from './ki-api';
import type { KiKeywordRow, KiRunRow } from './ki';

const row = (i: number, o: Partial<KiKeywordRow>): KiKeywordRow =>
  ({
    site_id: 'site_x', domain: 'example-client.test', market: 'AE-en', keyword: `search ${i}`, kw_key: `search ${i}`, sources_json: '[]', source_count: 1, volume: 10,
    volume_basis: 'provider_estimate', volume_source: 'DataForSEO keyword data', gate: 'pass', gate_reason: null, verdict: 'hard', score: 20, cluster_id: `c${i}`,
    is_head: false, cluster_size: 1, cluster_demand: 1, page_action: 'new', page_url: null, striking: false, run_id: '13297', fetched_at: '2026-11-12T13:50:00Z', ...o,
  }) as KiKeywordRow;

const rows: KiKeywordRow[] = [];
let n = 0;
for (let i = 0; i < 130; i++) rows.push(row(n++, { is_head: true, verdict: 'hard' }));
for (let i = 0; i < 36; i++) rows.push(row(n++, { is_head: true, verdict: 'months' }));
for (let i = 0; i < 26; i++) rows.push(row(n++, { is_head: false, cluster_id: 'c0' }));
for (let i = 0; i < 108; i++) rows.push(row(n++, { gate: 'fail', gate_reason: 'off_topic', verdict: 'gated', is_head: false }));
for (let i = 0; i < 100; i++) rows.push(row(n++, { gate: 'fail', gate_reason: 'other_market', verdict: 'gated', is_head: false, cluster_id: null, cluster_size: null }));
const views = rows.map((r) => kiKeywordView(r, []));

describe('TR28-K H7: one topic count', () => {
  it('the summary counts 166 topics (the list the page shows), not 266', () => {
    const hv = kiSummaryOf('AE-en', [], views, []).keywords.headsByVerdict;
    expect(Object.values(hv).reduce((a, b) => a + b, 0)).toBe(166);
    expect(hv).toMatchObject({ hard: 130, months: 36, gated: 0 });
  });
  it('the Topics list (heads=1) lists the same 166', () => {
    expect(views.filter((v) => kiKeywordMatches(v, { heads: true })).length).toBe(166);
  });
  it('a search that fits and could not be grouped is a topic; one that is not for you never is', () => {
    expect(kiIsTopic({ isHead: false, clusterId: null, gate: 'pass' })).toBe(true);
    expect(kiIsTopic({ isHead: false, clusterId: null, gate: 'fail' })).toBe(false);
    expect(kiIsTopic({ isHead: false, clusterId: 'c1', gate: 'pass' })).toBe(false);
  });
});

describe('TR28-K M19: the 12 Nov run and its plan', () => {
  const sections = [
    { key: 'search_console', state: 'ok', reason: '', rows: 100 },
    { key: 'competitor_keywords', state: 'skipped', reason: 'no competitor is chosen yet: run Competitors and pick up to 5', rows: 0 },
    { key: 'results_pages', state: 'ok', reason: '', rows: 300 },
    { key: 'results_pages_exact', state: 'partial', reason: '1 of 300 results pages were read without exact page addresses (searches on them are scored but not grouped)', rows: 299 },
    { key: 'judge', state: 'ok', reason: '', rows: 300 },
  ];
  const run = { run_id: '13297', kind: 'keyword_research', market: 'AE-en', mode: 'trial', status: 'partial', reason: '', started_at: '2026-11-12T13:29:34Z', finished_at: '2026-11-12T13:50:25Z', sections_json: JSON.stringify(sections), counts_json: '{"plan":10}' } as unknown as KiRunRow;
  it('299 of 300 exact addresses is a full reading, as the engine has judged since 2026-11-13: no partial note for ever', () => {
    const v = kiRunView(run);
    expect(v.status).toBe('ok');
    expect(v.missingSections).toEqual([]);
  });
  it('under 90% stays partial, and a run with a reason keeps its status', () => {
    const low = kiRunView({ ...run, sections_json: JSON.stringify(sections.map((s) => (s.key === 'results_pages_exact' ? { ...s, rows: 250 } : s))) } as KiRunRow);
    expect(low.status).toBe('partial');
    expect(low.missingSections).toEqual(['results_pages_exact']);
    expect(kiRunView({ ...run, reason: 'budget' } as KiRunRow).status).toBe('partial');
  });
  it('the plan belongs to the run whose searches are shown', () => {
    const runs = [kiRunView(run), kiRunView({ ...run, run_id: '12607', started_at: '2026-11-10T23:13:00Z' } as KiRunRow)];
    expect(kiPlanRunId(rows, runs, 'AE-en')).toBe('13297');
    expect(kiPlanRunId([...rows, row(999, { run_id: '12607' })], runs, 'AE-en')).toBe('13297');
    expect(kiPlanRunId([], runs, 'AE-en')).toBe('');
    expect(kiPlanRunId(rows, runs, 'SA-en')).toBe('');
  });
});

// TR28-K L14: techand.ai's research of 12 Nov kept "tech and ai" (the client's name with spaces) as a "Ready to hire" topic and its plan's
// step 8 was "Improve your page for" it. Anonymised: novaand.example, "nova and ai".
describe('TR28-K L14: a search for your own name', () => {
  const tokens = kiBrandTokens('novaand.example', []);
  const own = kiKeywordView(row(1, { keyword: 'nova and ai', stage: 'hire', is_head: true, verdict: 'months', page_action: 'refresh', page_url: 'https://www.novaand.example/' }), tokens);
  it('is marked as your name and has no buyer stage (never "Ready to hire")', () => {
    expect(own.brand).toBe(true);
    expect(own.stage).toBeNull();
    expect(own.stageLabel).toBeNull();
    expect(kiKeywordView(row(2, { keyword: 'erp partner dubai', stage: 'hire' }), tokens).stageLabel).toBe('Ready to hire');
  });
  it('is never a step of the plan; every other step is kept in order', () => {
    const plan = [
      { action_id: 'a1', kind: 'refresh', title: 'Improve your page for "dynamics ax dubai"', target: '' },
      { action_id: 'a8', kind: 'refresh', title: 'Improve your page for "nova and ai"', target: 'https://www.novaand.example/' },
      { action_id: 'a9', kind: 'refresh', title: 'Improve your page for "d365 operations uae"', cluster_id: 'c9' },
      { action_id: 'a10', kind: 'refresh', title: 'Step', cluster_id: 'c1' },
    ];
    const heads = [{ clusterId: 'c1', keyword: 'nova and ai' }, { clusterId: 'c9', keyword: 'd365 operations uae' }];
    expect(kiPlanForClient(plan, heads, tokens).map((p) => p.action_id)).toEqual(['a1', 'a9']);
    expect(kiPlanForClient(plan, heads, [])).toHaveLength(4);
  });
});
