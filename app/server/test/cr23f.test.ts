import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ContentLogRow } from '@seo/shared';
import type { CyclePreviewRow } from '../src/db/schema';
import { cadenceHoldWhy, cadenceInputFromTables, planCadence, triggerOf, type CadenceTables } from '../src/services/cadence';
import { comingUpView, droppedOf, type PlanRun } from '../src/services/comingUp';
import { checkDeadPageRows, type DeadPageDeps } from '../src/services/engineFailures';

// CR23-F (client report 2026-11-23, techand.ai / devaicon.com; INV_1 T4 T7 D2). Shapes as production holds them; values synthetic.
//   T7  the Content Cadence's page runs of 12 Nov (executions 13063-13065) were canceled; they had no app run, so their content-log rows 61-63 said
//       `started` for 11 days and AI question 23 said `writing` all that time. The app's run watcher now closes such rows too.
//   D2  the cadence (and its app mirror) held a pick with "another page of this week's plan already rewrites ..." when the holder was a run of a past
//       week, canceled even: the hold names its real holder, and a run that stopped before it wrote holds nothing.
//   T4  the 17 Nov plan said the 19 Nov run would improve /dynamics-365-crm-uae for "best crm service provider uae"; the run wrote other pages and the
//       item vanished without a word. Coming up and the run's report keep a line with the reason.

const here = dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(readFileSync(resolve(here, '../../../n8n/seo-agent/harness/fixtures/cadence_levels.json'), 'utf8')) as { cases: { name: string; now: string; trigger: Record<string, unknown>; tables: CadenceTables & Record<string, unknown> }[] };
const caseOf = (n: string) => JSON.parse(JSON.stringify(FX.cases.find((c) => c.name === n))) as (typeof FX.cases)[number];

describe('CR23-F T7: the page rows of engine runs that stopped before they wrote', () => {
  const NOW = Date.parse('2026-11-23T10:00:00.000Z');
  const row = (n: number, keyword: string, o: Partial<ContentLogRow> = {}): ContentLogRow =>
    ({ id: 60 + n, site_id: 'site_techand-ai', domain: 'techand.ai', keyword, source: 'striking', status: 'started', request_id: `cad_20261112_techand-ai_${n}`, started_at: '2026-11-12T01:28:25.455Z', published_url: '', ...o }) as ContentLogRow;
  const ROWS = [row(1, 'dynamics ax dubai'), row(2, 'business central implementation uae'), row(3, 'erp project management uae', { source: 'ai_answer' }), row(4, 'a page of this morning', { started_at: '2026-11-23T08:00:00.000Z' }), row(5, 'an app run still followed', { request_id: '17001' })];
  const fake = () => {
    const calls: { table: string; filters: { columnName: string; value: string }[]; data: Record<string, unknown> }[] = [];
    const deps: DeadPageDeps = {
      sites: async () => [{ id: 's1', domain: 'techand.ai' }],
      started: async () => ROWS,
      openRequestIds: async () => new Set(['17001']),
      update: (async (table: string, filters: { columnName: string; value: string }[], data: Record<string, unknown>) => {
        calls.push({ table, filters, data });
        return true;
      }) as unknown as DeadPageDeps['update'],
    };
    return { deps, calls };
  };

  it('rows 61-63 (started 11 days ago, no app run) become failed with the plain note; a row of this morning and an open app run are left alone', async () => {
    const { deps, calls } = fake();
    const closed = await checkDeadPageRows(deps, NOW);
    expect(closed.map((c) => c.keyword)).toEqual(['dynamics ax dubai', 'business central implementation uae', 'erp project management uae']);
    const logs = calls.filter((c) => c.table === 'contentLog');
    expect(logs).toHaveLength(3);
    for (const c of logs) {
      expect(c.data.status).toBe('failed');
      expect(c.data.publish_note).toBe('the run was stopped before it wrote the page');
      expect(c.filters.find((f) => f.columnName === 'status')?.value).toBe('started');
      expect(c.filters.find((f) => f.columnName === 'site_id')?.value).toBe('site_techand-ai');
    }
  });

  it('the AI question the run was writing (question 23) goes back to queued, with the code the app words itself', async () => {
    const { deps, calls } = fake();
    await checkDeadPageRows(deps, NOW);
    const t = calls.filter((c) => c.table === 'aiTargets');
    expect(t.map((c) => c.filters.find((f) => f.columnName === 'request_id')?.value)).toEqual(['cad_20261112_techand-ai_1', 'cad_20261112_techand-ai_2', 'cad_20261112_techand-ai_3']);
    for (const c of t) {
      expect(c.filters.find((f) => f.columnName === 'status')?.value).toBe('writing');
      expect(c.data).toMatchObject({ status: 'queued', request_id: '', reason_code: 'run_failed' });
      expect(String(c.data.reason)).not.toMatch(/cad_|seo_|[—–…]/);
    }
  });

  it('a content-log update that fails leaves the question alone (nothing is re-queued for a row still open)', async () => {
    const { deps, calls } = fake();
    deps.update = (async (table: string, filters: { columnName: string; value: string }[], data: Record<string, unknown>) => {
      calls.push({ table, filters, data });
      return table !== 'contentLog';
    }) as unknown as DeadPageDeps['update'];
    expect(await checkDeadPageRows(deps, NOW)).toEqual([]);
    expect(calls.filter((c) => c.table === 'aiTargets')).toHaveLength(0);
  });
});

describe('CR23-F D2: the hold names its real holder (the app mirror of Cadence_Plan.js)', () => {
  const Y = 'https://techand.ai/crm-partner/';
  const SK = 'crm implementation partner uae';
  const base = () => {
    const c = caseOf('approval_by_source');
    c.tables.monitors = ((c.tables.monitors as Record<string, unknown>[] | undefined) ?? [{ site_id: 'site_techand-ai', domain: 'techand.ai' }]).map((m) => ({ ...m, ai_rank_mode: 'on' })) as CadenceTables['monitors'];
    c.tables.skips = [];
    c.tables.pages = [];
    (c.tables.ladder_settings as unknown as Record<string, unknown>[])[0].autopilot_level = 3;
    return c;
  };
  const earlier = (kw: string, status: string, o: Record<string, unknown> = {}) => ({ site_id: 'site_techand-ai', domain: 'techand.ai', keyword: kw, source: 'striking', status, request_id: 'cad_20261015_techand-ai_1', started_at: '2026-10-15T01:28:25.455Z', existing_page_url: Y, published_url: '', ...o });
  const plan = (c: ReturnType<typeof base>) => planCadence(cadenceInputFromTables(c.tables, { estPageUsd: 0.84 }), Date.parse(c.now), triggerOf(c.trigger));
  const heldWhy = (p: ReturnType<typeof plan>) => p.suggestions.find((x) => x.keyword === SK)?.why ?? '';

  it('a run of last week that stopped before it wrote (still started, or failed) holds nothing: the refresh of that page is written', () => {
    for (const st of ['started', 'failed']) {
      const c = base();
      c.tables.content_log = [earlier('dynamics ax dubai', st)] as unknown as CadenceTables['content_log'];
      const p = plan(c);
      expect(p.picks.some((x) => x.keyword === SK && x.source === 'striking')).toBe(true);
    }
  });
  it('a page written 6 days ago for another search holds it, and the reason names that page and its day', () => {
    const c = base();
    c.tables.content_log = [earlier('crm rollout checklist', 'written')] as unknown as CadenceTables['content_log'];
    // CR26 (section 207): a new version written and waiting holds its page by the ONE settle rule (SP.settle) before the one-page-one-rewrite
    // hold; the item is listed in `settling` and the reason still names the version that holds it and its day
    const p = plan(c);
    const why = (p.settling ?? []).find((x) => x.keyword === SK)?.why ?? '';
    // CR26 engine fix round (H1): a written version holds its page until it is published or 56 days after it was written, and says until when
    expect(why).toContain(`a new version of ${Y} for "crm rollout checklist" was written on 2026-10-15 and waits to be published`);
    expect(why).toContain('at most until 2026-12-10');
    expect(why).not.toMatch(/another page of this week's plan/);
    expect(p.picks.some((x) => x.keyword === SK)).toBe(false);
  });
  it('a run of this morning still writing the page holds it, and says so', () => {
    const c = base();
    c.tables.content_log = [earlier('crm rollout checklist', 'started', { started_at: '2026-10-21T08:30:00.000Z', request_id: '14918' })] as unknown as CadenceTables['content_log'];
    expect((plan(c).settling ?? []).find((x) => x.keyword === SK)?.why ?? '').toContain(`a new version of ${Y} for "crm rollout checklist" is being written (started 2026-10-21)`);   // CR26: the settle rule
  });
  it('the sentences are word for word the engine\'s (Cadence_Plan.js holdWhy)', () => {
    const cp = readFileSync(resolve(here, '../../../n8n/seo-agent/v5/code/Cadence_Plan.js'), 'utf8');
    for (const phrase of ['is still writing', 'waits for your OK (', 'already changed', 'and a page is changed only once a week, so it waits'])
      expect(cp.includes(phrase) && [cadenceHoldWhy('u', { kind: 'running', keyword: 'k', at: 'd' }), cadenceHoldWhy('u', { kind: 'held', keyword: 'k', at: 'd' }), cadenceHoldWhy('u', { kind: 'earlier', keyword: 'k', at: 'd' })].some((x) => x.includes(phrase))).toBe(true);
    expect(cadenceHoldWhy('https://x.example/p', { kind: 'plan', keyword: 'a b', at: '' })).toBe(`; another page of this week's plan ("a b") already rewrites https://x.example/p, so it waits`);
  });
});

describe('CR23-F T4: a plan page the run did not write keeps a line with its reason', () => {
  const CYCLE = 'cyc:site_techand-ai:2026-11-19';
  const DUE = Date.parse('2026-11-19T01:28:00.000Z');
  const NOW = Date.parse('2026-11-20T09:00:00.000Z');
  const D = 'https://www.techand.ai';
  const CRM = 'best crm service provider uae';
  const body = {
    stage: 'cycle_preview', site_id: 'site_techand-ai', domain: 'techand.ai', cycle_key: CYCLE, scheduled_for: '2026-11-19T01:28:00.000Z', level: 2, pages_per_week: 2,
    waiting_for_keyword: false, paused_reason: '', reason: '', approved_not_written: [],
    items: [{ keyword: CRM, source: 'ai_refresh', auto: true, est_usd: 1.3, item_key: CRM, existing_page_url: `${D}/dynamics-365-crm-uae`, ai_target: { target_id: 'ait_techand-ai_q_0zl2f3a0yjtujp', kind: 'refresh', question: 'Who are the best CRM service providers in the UAE?' } }],
    suggestions: [],
  };
  const preview = { id: 'cp', siteId: 's', orgId: 'o', cycleKey: CYCLE, scheduledFor: new Date(DUE), body, reportId: null, receivedAt: new Date('2026-11-17T01:30:00.000Z'), emailedAt: null } as CyclePreviewRow;
  // the 19 Nov run wrote two other pages; the AI settle an hour earlier had marked question 16 "already answered" on the 12 Nov guide
  const report = {
    cycle_key: CYCLE,
    pages: [
      { keyword: 'evergreen erp cloud dynamics 365', source: 'striking', request_id: 'cad_20261119_techand-ai_2' },
      { keyword: 'dynamics 365 cloud migration services uae', source: 'ai_refresh', request_id: 'cad_20261119_techand-ai_3' },
    ],
    suggestions: [],
    plan_dropped: [
      {
        keyword: CRM, itemKey: CRM, source: 'ai_refresh', reason: 'ai_question',
        message: `"${CRM}" was in the plan but the run did not write it: the AI question it was for changed before the run. Your page /insights/dynamics-365-crm-uae already answers it and is up to date.`,
      },
    ],
  };
  const run: PlanRun = { job: { status: 'done', finished_at: '2026-11-19T01:40:00.000Z' }, currentKey: CYCLE, report: { payload: report, receivedAt: new Date('2026-11-19T01:29:00.000Z') }, pageReports: [], nextPreviewAt: null, nextDueAt: null };
  const view = () => comingUpView({ site: { id: 's', domain: 'techand.ai' }, preview, skips: [], role: 'owner', now: NOW, credits: (u) => Math.round(u * 20), run, pages: null });

  it('Coming up of the finished plan says the promised refresh was not written, and why (the line kept with the run\'s report)', () => {
    const v = view();
    expect(v.dropped?.map((x) => x.keyword)).toEqual([CRM]);
    expect(v.dropped?.[0].message).toMatch(/already answers it and is up to date/);
  });
  it('a report stored before this rule is read from the run\'s own lists: the item is still named, never silently gone', () => {
    const { plan_dropped: _k, ...old } = report;
    const lines = droppedOf(old, [{ ...body.items[0], page_type: '', ladder_id: '', rung: 0, why: '' } as never], new Set());
    expect(lines.map((x) => x.keyword)).toEqual([CRM]);
    expect(lines[0].message).toMatch(/was in the plan but the run did not write it/);
  });
  it('an item the client skipped has its own line, not this one', () => {
    const { plan_dropped: _k, ...old } = report;
    expect(droppedOf(old, [{ ...body.items[0], page_type: '', ladder_id: '', rung: 0, why: '' } as never], new Set([CRM]))).toEqual([]);
  });
});
