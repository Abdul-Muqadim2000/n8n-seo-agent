import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { aiTargetView } from './ai-target-status';
import { planDropped, planReasonClause } from './plan-dropped';
import { DEAD_PAGE_HOURS, DEAD_PAGE_NOTE, deadPageRows } from './run-watch';

// CR23-F (client report 2026-11-23, techand.ai; INV_1 T4 T5 T7). Shapes as production holds them; values synthetic.

const here = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(here, '../../../n8n/seo-agent/v5/code');
const TELLS = /[—–“”‘’…]|\.\.\./;
const CRM = 'best crm service provider uae';
const item = { item_key: CRM, keyword: CRM, source: 'ai_refresh', auto: true, ai_target: { target_id: 'ait_techand-ai_q_0zl2f3a0yjtujp', question: 'Who are the best CRM service providers in the UAE?' } };
const report = { cycle_key: 'cyc:site_techand-ai:2026-11-19', pages: [{ keyword: 'evergreen erp cloud dynamics 365', source: 'striking' }, { keyword: 'dynamics 365 cloud migration services uae', source: 'ai_refresh' }], suggestions: [] };
const target16 = { target_id: 'ait_techand-ai_q_0zl2f3a0yjtujp', status: 'skipped', kind: 'refresh', keyword: CRM, page_url: 'https://www.techand.ai/insights/dynamics-365-crm-uae', reason_code: 'fresh_page', reason_args: '{"page_url":"https://www.techand.ai/insights/dynamics-365-crm-uae","date":"2026-11-12"}' };

describe('planDropped: a plan item the run did not write is never silently gone (T4)', () => {
  it('the 19 Nov case: the refresh promised in Coming up, dropped because its AI question was settled before the run, says so in plain words', () => {
    const out = planDropped({ items: [item], report, targets: [target16] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ keyword: CRM, reason: 'ai_question' });
    expect(out[0].message).toBe(`"${CRM}" was in the plan but the run did not write it: the AI question it was for changed before the run. Your page /insights/dynamics-365-crm-uae already answers it and is up to date.`);
    expect(out[0].message).not.toMatch(TELLS);
  });
  it('a page the run held (a suggestion now) names the run\'s own reason, addresses as paths and no ids', () => {
    const r = { ...report, suggestions: [{ keyword: CRM, source: 'ai_refresh', why: 'AI refresh; a page for "crm rollout checklist" already changed https://www.techand.ai/dynamics-365-crm-uae on 2026-11-15, and a page is changed only once a week, so it waits' }] };
    const out = planDropped({ items: [item], report: r, targets: [target16] });
    expect(out[0].reason).toBe('held');
    expect(out[0].message).toContain('already changed /dynamics-365-crm-uae on 2026-11-15');
    expect(out[0].message).toContain('It is offered as a suggestion instead');
  });
  it('a refused search, a written page, an approval (its own line), a skip and a paused run are handled apart', () => {
    expect(planDropped({ items: [item], report: { ...report, refused: [{ keyword: CRM, reason: 'other brand', detail: 'names another company' }] } })[0].reason).toBe('refused');
    expect(planDropped({ items: [item], report: { ...report, pages: [{ keyword: CRM }] } })).toEqual([]);
    expect(planDropped({ items: [item], report: { ...report, approved_not_written: [{ keyword: CRM, reason: 'budget' }] } })).toEqual([]);
    expect(planDropped({ items: [item], report, decided: new Set([CRM]) })).toEqual([]);
    expect(planDropped({ items: [item], report: { ...report, paused_reason: 'pileup' } })).toEqual([]);
    expect(planDropped({ items: [{ ...item, auto: false }], report })).toEqual([]);
    expect(planDropped({ items: [item], report: null })).toEqual([]);
  });
  it('an item with no other trace keeps a general line, never nothing', () => {
    const out = planDropped({ items: [{ keyword: 'erp audit checklist', source: 'striking', auto: true }], report });
    expect(out[0].reason).toBe('not_offered');
    expect(out[0].message).toMatch(/no longer among the pages to write/);
  });
  it('planReasonClause keeps the last clause only, without run ids', () => {
    expect(planReasonClause('x; another page of this week\'s plan ("a") already rewrites https://ex.example/p/, so it waits')).toBe('another page of this week\'s plan ("a") already rewrites /p/, so it waits');
    expect(planReasonClause('only one clause')).toBe('');
  });
});

describe('two questions of one search share one target (T5): the client reads it plainly', () => {
  it('shared_search reads as Covered with the other question named', () => {
    const v = aiTargetView({ status: 'skipped', kind: 'refresh', keyword: CRM, reasonCode: 'shared_search', reasonArgs: { question: 'Who are the best CRM service providers in Dubai?', page_url: 'https://www.techand.ai/crm-service-provider-uae' } });
    expect(v.state).toBe('covered');
    expect(v.sentence).toBe('It is the same search as your question "Who are the best CRM service providers in Dubai?", so one page answers both (/crm-service-provider-uae). No second page is written for it.');
    expect(v.code).toBe('shared_search');
  });
});

describe('dead page rows (T7): the app watcher and the engine close the same rows with the same words', () => {
  const NOW = Date.parse('2026-11-23T10:00:00.000Z');
  const row = (n: number, o: Record<string, unknown> = {}) => ({ keyword: `k${n}`, status: 'started', request_id: `cad_20261112_techand-ai_${n}`, started_at: '2026-11-12T01:28:25.455Z', published_url: '', ...o });
  it('rows started 11 days ago are dead; a 3-hour-old row, an open app run, a published or a written row are not', () => {
    const rows = [row(1), row(2), row(3, { started_at: '2026-11-23T07:00:00.000Z' }), row(4, { request_id: '17001' }), row(5, { published_url: 'https://x.example/p' }), row(6, { status: 'written' }), row(1)];
    expect(deadPageRows(rows, { now: NOW, openRequestIds: new Set(['17001']) }).map((r) => r.keyword)).toEqual(['k1', 'k2']);
  });
  it('the note and the hours are the engine\'s (CYC.DEAD_PAGE_NOTE / DEAD_PAGE_HOURS in _cycle.js)', () => {
    const kit = readFileSync(join(ENGINE, '_cycle.js'), 'utf8');
    expect(kit).toContain(`const DEAD_PAGE_NOTE = '${DEAD_PAGE_NOTE}';`);
    expect(kit).toContain(`const DEAD_PAGE_HOURS = ${DEAD_PAGE_HOURS};`);
    expect(DEAD_PAGE_NOTE).not.toMatch(TELLS);
  });
});
