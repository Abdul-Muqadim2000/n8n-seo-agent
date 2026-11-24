import { describe, expect, it } from 'vitest';
import type { LadderRow, PipelineData } from './index';
import { activeLadders, buildN8nPayload, consistencyWarnings, ladderRungRow, parseRunInput, pipelineNotices, RUN_SCHEMAS } from './index';

// CR23-R2 (client report 2026-11-23, PLAN D7, review REVIEW_APP M1 / M3 / L4): "Plan it again" and archived ladders.
// techand.ai lad_mw0goinsniv1 "crm service provider" (UAE), public addresses only.

const SITE_ID = '7a1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8';
const OLD = 'lad_mw0goinsniv1';
const tell = /[—–‘’“”…]/;

const pipe = (ladders: PipelineData['ladders']): PipelineData =>
  ({
    queue: { pagesPerWeek: 1, next: [], later: [], waiting: [], engineUpcoming: [], engineUpcomingAt: null },
    automations: [],
    written: [],
    running: [],
    activeRuns: [],
    ladders,
  }) as unknown as PipelineData;
const crm = { id: OLD, head: 'crm service provider', pages: 5, published: 2, planned: [], keywords: ['crm service provider', 'crm for customers'] };

describe('CR23-R2 (M3): an archived ladder is no duplicate of a new ladder', () => {
  it('"You already have a ladder for X" names an active ladder, never an archived one', () => {
    expect(pipelineNotices('ladder', { keyword: 'crm service provider' }, pipe([crm])).map((n) => n.id)).toEqual(['ladder-exists:crm service provider']);
    const arch = pipelineNotices('ladder', { keyword: 'crm service provider' }, pipe([{ ...crm, archived: true }]));
    expect(arch.map((n) => n.id)).toEqual(['ladder-next']);
    // the overlap warning (almost the same search) leaves an archived ladder out too
    expect(pipelineNotices('ladder', { keyword: 'crm service providers uae' }, pipe([{ ...crm, archived: true }])).some((n) => /^ladder-overlap/.test(n.id))).toBe(false);
  });

  it('every start is checked the same way (the server runs the same notices): no warning to answer for an archived ladder\'s search', () => {
    const w = consistencyWarnings('run', { mode: 'ladder', keyword: 'crm service provider', country: 'United Arab Emirates' }, { pipeline: pipe([{ ...crm, archived: true }]) } as never);
    expect(w.filter((x) => x.code === 'pipeline.ladder-exists')).toEqual([]);
  });

  it('activeLadders: the archived ones out, the rest in order', () => {
    expect(activeLadders(pipe([{ ...crm, archived: true }, { ...crm, id: 'lad_erp', head: 'erp software uae' }])).map((l) => l.id)).toEqual(['lad_erp']);
  });

  it('a page typed elsewhere is never written as a planned page of an archived ladder (the server\'s page plan leaves it out too)', () => {
    const planned = { ...crm, planned: [{ keyword: 'dynamics crm partner in uae', rung: 3, pageNo: 6, pageType: 'Service Page' }] };
    const n = (l: PipelineData['ladders'][number]) => pipelineNotices('keyword', { keyword: 'dynamics crm partner in uae', receiveContent: true }, pipe([l])).map((x) => x.id);
    expect(n(planned)).toContain('ladder:dynamics crm partner in uae');
    expect(n({ ...planned, archived: true })).not.toContain('ladder:dynamics crm partner in uae');
  });
});

describe('CR23-R2 (M1): the ladder a re-plan replaces travels with the run', () => {
  it('sent to the engine as replaces_ladder, last, after the fuzzy-matched head; absent for every other ladder run', () => {
    const p = RUN_SCHEMAS.ladder.parse({ mode: 'ladder', siteId: SITE_ID, keyword: 'crm service provider', country: 'United Arab Emirates', replacesLadder: OLD });
    const body = buildN8nPayload(p, { domain: 'techand.ai', country: 'United Arab Emirates' } as never, { callbackUrl: 'https://app.example.com/h', email: '' });
    const keys = Object.keys(body);
    expect(body.replaces_ladder).toBe(OLD);
    expect(keys[keys.length - 1]).toBe('replaces_ladder');
    expect(keys.slice(0, 3)).toEqual(['mode', 'keyword', 'country']);
    const plain = buildN8nPayload(RUN_SCHEMAS.ladder.parse({ mode: 'ladder', siteId: SITE_ID, keyword: 'crm service provider', country: 'United Arab Emirates' }), { domain: 'techand.ai' } as never, { callbackUrl: 'x', email: '' });
    expect('replaces_ladder' in plain).toBe(false);
  });

  it('only a ladder id is accepted', () => {
    expect(parseRunInput({ mode: 'ladder', siteId: SITE_ID, keyword: 'crm service provider', country: 'United Arab Emirates', replacesLadder: 'drop table' }).success).toBe(false);
  });
});

describe('CR23-R2 (L4): the note of an added page says where it came from', () => {
  const T = 'https://www.techand.ai';
  const rows = [
    { ladder_id: OLD, domain: 'techand.ai', head_keyword: 'crm service provider', keyword: 'crm service provider', rung: 4, page_no: 5, status: 'published', target_url: `${T}/crm-service-provider-uae`, page_exists: true, page_type: 'Service Page', country: 'United Arab Emirates', start_date: '2026-11-03' },
  ] as unknown as LadderRow[];
  const add = (from?: 'ways_forward') =>
    ladderRungRow({ site: { domain: 'techand.ai', country: 'United Arab Emirates' }, ladders: rows, logs: [], pages: [], ladderId: OLD, keyword: 'dynamics crm implementation cost', market: 'AE', now: '2026-11-24T10:00:00Z', ...(from ? { from } : {}) });
  it('from the ladder\'s ways forward: says so; keyword-first "Add to my ladder": no note', () => {
    const wf = add('ways_forward');
    const kf = add();
    expect('row' in wf && wf.row.status_note).toBe('added by you from the ladder\'s ways forward');
    expect('row' in kf && kf.row.status_note).toBe('');
    expect('row' in wf && tell.test(String(wf.row.status_note))).toBe(false);
  });
});
