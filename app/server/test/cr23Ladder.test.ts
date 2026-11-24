import { describe, expect, it } from 'vitest';
import type { LadderRow, LadderSettingsRow } from '@seo/shared';
import { buildLadders, ladderNeedsYou, leftOutReason, type LadderSchedule, type LadderSources } from '../src/services/ladders';
import { keepArchived, ladderKeywordRow, ladderOrderWrites, ladderPrefsWrites, type SettingsWrite } from '../src/services/ladderSettings';
import { replanArchiveOf } from '../src/services/runs';
import { planCadence } from '../src/services/cadence';

// CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"). Production ladder lad_mw0goinsniv1 (rows 46-50, public addresses):
// 2 pages published, 1 stopped by our check (AVOID 22), 2 set aside by the 11-10 repair. The app said "climbing" and "Every page is written:
// next rank check" while 3 of 5 pages were never written; the set-aside rows showed "not a search to target", not their own reason.
const T = 'https://www.techand.ai';
const NOW = Date.parse('2026-11-23T10:00:00Z');
const row = (o: Partial<LadderRow>): LadderRow =>
  ({ ladder_id: 'lad_mw0goinsniv1', domain: 'techand.ai', head_keyword: 'crm service provider', supporting: '', page_type: 'Guide', months: '1-3', start_date: '2026-11-03T09:14:40.979Z', country: 'United Arab Emirates', chosen_by: 'client_typed', ...o }) as LadderRow;
const CRM: LadderRow[] = [
  row({ rung: 2, page_no: 1, keyword: 'crm for customers', target_url: `${T}/insights/crm-for-customers`, page_exists: true, status: 'published', status_note: 'published although our check advised against it (AVOID, score 30): consider removing it or redirecting it to /dynamics-365-crm-uae' }),
  row({ rung: 2, page_no: 2, keyword: 'what is a crm company', target_url: `${T}/what-is-a-crm-company`, page_exists: false, status: 'stopped', status_note: 'stopped: our check advised against this page (AVOID, score 22) (checked 2026-11-10). Nothing was written; choose "Write it anyway" to write it.' }),
  row({ rung: 2, page_no: 3, keyword: 'best crm software for customer service', target_url: `${T}/best-crm-software-for-customer-service`, page_exists: false, status: 'set_aside', status_note: 'a comparison of CRM software, not of CRM partners: not a search for this ladder; it is re-planned from keyword research' }),
  row({ rung: 2, page_no: 4, keyword: 'crm service module', page_type: 'Service Page', target_url: `${T}/crm-service-module`, page_exists: false, status: 'set_aside', status_note: 'a product feature search, not a step towards choosing a CRM partner: not a search for this ladder; it is re-planned from keyword research' }),
  row({ rung: 4, page_no: 5, keyword: 'crm service provider', page_type: 'Service Page', target_url: `${T}/crm-service-provider-uae`, page_exists: true, status: 'published', target_why: 'your page /dynamics-365-crm-uae already answers this search, so it is improved, not its copy -2' }),
];
const settings = (o: Partial<LadderSettingsRow>) => ({ ladder_id: 'lad_mw0goinsniv1', domain: 'techand.ai', mode: 'auto', priority: 1, status: 'active', plan_type: 'short', ...o }) as LadderSettingsRow;
const src = (o: Partial<LadderSources>): LadderSources => ({ ladders: CRM, history: [], logs: [], queries: [], settings: [settings({})], plans: [], pageReports: [], runs: [], ...o });
const sched: LadderSchedule = { dated: [], cadenceRuns: ['2026-11-30T09:00:00.000Z'], rankNextAt: '2026-11-30T08:00:00.000Z' };
const history = [0, 0, 0].map((position, i) => ({ ladder_id: 'lad_mw0goinsniv1', keyword: 'crm service provider', position, checked_at: new Date(NOW - (2 - i) * 7 * 864e5).toISOString() })) as never[];
const tell = /[—–‘’“”…]/;

describe('CR23-L: the CRM ladder has no pages left (fails on the code before CR23-L: "climbing" + "Every page is written")', () => {
  const b = buildLadders(src({ history }), sched, { now: NOW });
  const card = b.cards[0];
  const d = b.details.get('lad_mw0goinsniv1')!;

  it('status no_pages_left, its line names what was left out and why; never "Every page is written"', () => {
    expect(card.status).toBe('no_pages_left');
    expect(card.statusText).toMatch(/^2 of 5 pages live and nothing is left to write: 3 planned pages were left out \("what is a crm company": our check advised against it; "best crm software for customer service" and "crm service module": not the right searches for this ladder\)\. The main keyword is not in the top 50 yet\./);
    expect(card.next).toEqual({ kind: 'add_pages', text: 'Nothing left to write: choose a way forward on this ladder\'s page', at: null });
    expect(card.next.text).not.toMatch(/Every page is written/);
    expect(card.counts).toMatchObject({ total: 5, published: 2, planned: 0, leftOut: 3 });
    expect(card.statusText + card.next.text).not.toMatch(tell);
  });

  it('set-aside rows show their own reason, without the repair\'s empty promise', () => {
    const aside = d.pages.filter((p) => p.state === 'set_aside');
    expect(aside.map((p) => p.reason)).toEqual([
      'a comparison of CRM software, not of CRM partners: not a search for this ladder',
      'a product feature search, not a step towards choosing a CRM partner: not a search for this ladder',
    ]);
    expect(d.pages.find((p) => p.state === 'stopped')!.reason).toMatch(/^our check advised against this page \(AVOID, score 22\)/);
    expect(leftOutReason('x; it is re-planned from keyword research')).toBe('x');
  });

  it('Needs you: one "nothing left to write" item that opens the ladder; none for an archived ladder', () => {
    const items = ladderNeedsYou(b).filter((i) => i.kind === 'ladder_pages');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'ladder_pages:lad_mw0goinsniv1', title: 'Your ladder for "crm service provider" has nothing left to write', action: { label: 'See the ways forward', ladderId: 'lad_mw0goinsniv1' } });
    const archived = buildLadders(src({ history, settings: [settings({ status: 'archived' })] }), sched, { now: NOW });
    expect(archived.cards[0].status).toBe('paused');
    expect(ladderNeedsYou(archived).filter((i) => i.kind === 'ladder_pages')).toHaveLength(0);
  });

  it('control: every page live and none left out is "All pages are live: next rank check"', () => {
    const all = buildLadders(src({ ladders: CRM.map((r) => ({ ...r, status: 'published' })) }), sched, { now: NOW }).cards[0];
    expect([all.status, all.next.kind, all.next.text]).toEqual(['climbing', 'check', 'All pages are live: next rank check']);
  });

  it('the cadence mirror reports the ladder as exhausted (Coming up says so)', () => {
    const plan = planCadence(
      { domain: 'techand.ai', ladders: CRM, logs: [], settings: [settings({}), { ladder_id: '_site', domain: 'techand.ai', mode: 'auto', autopilot_level: 1 } as never], history: [], queries: [], trends: [], pagesPerWeek: 1 } as never,
      NOW,
      { kind: 'on_demand' },
    );
    expect(plan.exhausted).toEqual([
      expect.objectContaining({ ladderId: 'lad_mw0goinsniv1', head: 'crm service provider', live: 2, total: 5, leftOut: [expect.objectContaining({ kind: 'stopped' }), expect.objectContaining({ kind: 'set_aside' }), expect.objectContaining({ kind: 'set_aside' })] }),
    ]);
    expect(plan.picks.filter((p) => p.ladder?.id === 'lad_mw0goinsniv1')).toEqual([]);
  });
});

describe('CR23-L: "Add to this ladder" gives every new row an address, its stage\'s rung, and refuses the same search', () => {
  it('a hire search: rung 3, a provider page at its own address, with why', () => {
    const r = ladderKeywordRow({ site: { domain: 'techand.ai', country: 'United Arab Emirates' }, ladders: CRM, ladderId: 'lad_mw0goinsniv1', keyword: 'microsoft dynamics crm implementation partner', now: '2026-11-23T10:00:00Z' });
    expect(r).toMatchObject({ rung: 3, page_type: 'Service Page', stage: 'hire', page_no: 6, status: 'planned', page_exists: false, target_url: `${T}/microsoft-dynamics-crm-implementation-partner` });
    expect(String(r.target_url)).not.toBe('');
  });
  it('a set-aside search of this ladder is refused with its reason (409); another ladder\'s search too; an unknown ladder is a 404', () => {
    expect(() => ladderKeywordRow({ site: { domain: 'techand.ai', country: 'AE' }, ladders: CRM, ladderId: 'lad_mw0goinsniv1', keyword: 'crm service module', now: '' })).toThrow(expect.objectContaining({ statusCode: 409 }));
    expect(() => ladderKeywordRow({ site: { domain: 'techand.ai', country: 'AE' }, ladders: CRM, ladderId: 'lad_x', keyword: 'y z', now: '' })).toThrow(expect.objectContaining({ statusCode: 404 }));
  });
});

describe('CR23-L (D13): an archived ladder is never re-activated by a bulk settings write', () => {
  const ladders = [row({ ladder_id: 'lad_gcc', keyword: 'ai automation services pakistan', rung: 4, head_keyword: 'ai automation services pakistan' }), row({ ladder_id: 'lad_new', keyword: 'agentic ai development in uae', rung: 4, head_keyword: 'agentic ai development in uae' })];
  const st = [settings({ ladder_id: 'lad_gcc', status: 'archived', priority: 0 }), settings({ ladder_id: 'lad_new', status: 'active', priority: 0 })];
  it('a reorder (and a new ladder put first) writes priorities only; a status in any bulk write is dropped for an archived ladder', () => {
    const order = ladderOrderWrites({ site: { domain: 'devaicon.com' }, ladders, settings: st, ladderIds: ['lad_new', 'lad_gcc'], now: '2026-11-11T11:54:42.280Z' });
    expect(keepArchived(order, st).every((w) => !('status' in w.data))).toBe(true);
    const prefs = ladderPrefsWrites({ site: { domain: 'devaicon.com' }, ladders, settings: st, ladderId: 'lad_new', prefs: { first: true, mode: 'auto' }, now: '2026-11-11T11:54:42.280Z' });
    expect(keepArchived(prefs, st).find((w) => w.ladderId === 'lad_gcc')?.data.status).toBeUndefined();
    const bulk: SettingsWrite[] = [{ ladderId: 'lad_gcc', insert: false, data: { status: 'active', priority: 2, updated_at: 'x' } }, { ladderId: 'lad_gcc', insert: false, data: { status: 'active', updated_at: 'x' } }, { ladderId: 'lad_new', insert: false, data: { status: 'paused' } }];
    expect(keepArchived(bulk, st)).toEqual([{ ladderId: 'lad_gcc', insert: false, data: { priority: 2, updated_at: 'x' } }, { ladderId: 'lad_new', insert: false, data: { status: 'paused' } }]);
    // CR23-R2 (review M2): no write may un-archive any more (the re-plan's restore is gone: a re-plan never archives before its plan is saved);
    // archiving itself always passes
    expect(keepArchived([{ ladderId: 'lad_gcc', insert: false, data: { status: 'active' } }], st)).toEqual([]);
    expect(keepArchived([{ ladderId: 'lad_gcc', insert: false, data: { status: 'archived' } }], st)).toHaveLength(1);
  });
});

describe('CR23-R2: "Plan it again" archives the old ladder only when the new plan is saved', () => {
  const run = { mode: 'ladder', input: { replacesLadder: 'lad_mw0goinsniv1' } };
  it('a saved plan of a new ladder archives the old one; a refused plan, another stage, another run or the same id do nothing', () => {
    expect(replanArchiveOf('ladder_plan', { planned: true, ladder_id: 'lad_new' }, run)).toEqual({ oldId: 'lad_mw0goinsniv1', newId: 'lad_new' });
    expect(replanArchiveOf('ladder_plan', { planned: false, ladder_id: 'lad_new' }, run)).toBeNull();
    expect(replanArchiveOf('ladder_plan', { planned: 'false', ladder_id: 'lad_new' }, run)).toBeNull();
    expect(replanArchiveOf('ladder_plan', { planned: true, ladder_id: 'lad_mw0goinsniv1' }, run)).toBeNull();
    expect(replanArchiveOf('ladder_plan', { planned: true, ladder_id: 'lad_new' }, { mode: 'ladder', input: {} })).toBeNull();
    // the old design's record ({ id, status }) is not a ladder id: nothing is archived from it
    expect(replanArchiveOf('ladder_plan', { planned: true, ladder_id: 'lad_new' }, { mode: 'ladder', input: { replacesLadder: { id: 'lad_mw0goinsniv1', status: 'active' } } })).toBeNull();
    expect(replanArchiveOf('content', { planned: true, ladder_id: 'lad_new' }, run)).toBeNull();
  });
});
