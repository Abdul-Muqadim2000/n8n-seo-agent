import { describe, expect, it } from 'vitest';
import { noPositionReason, type ContentLogRow, type LadderRow, type RankHistoryRow } from '@seo/shared';
import { buildLadders, ladderPageViews, type LadderSources } from '../src/services/ladders';

// LT-TR-B1 (launch test 2026-12-01): devaicon.com's ladder "agentic ai development in uae", production rows read 2026-12-01 (anonymised: the
// domain is replaced; keywords, dates, statuses and positions kept). Main page live 13 Nov 09:30; the main keyword was checked 6 Nov
// (unreadable), 8 Nov and 13 Nov 01:13 (before the page went live), 20 and 27 Nov (Google's results could not be read: provider error).
// The ladder's status said the last check could not read Google's results, the note under the main keyword said its last check came before
// the page went live and the next one would be the first to count, and Rankings showed a bare "-". One reason now, on every screen.

const src = (o: Partial<LadderSources>): LadderSources => ({ ladders: [], history: [], logs: [], queries: [], settings: [], plans: [], pageReports: [], runs: [], ...o });
const NOW = Date.parse('2026-12-01T09:00:00Z');
const D = 'https://ai-studio.example';
const row = (o: Partial<LadderRow>) =>
  ({ ladder_id: 'lad_ag', domain: 'ai-studio.example', head_keyword: 'agentic ai development in uae', page_type: 'Service Page', page_exists: true, months: '1-3', start_date: '2026-11-04T15:00:00.000Z', country: 'United Arab Emirates', supporting: '', status: 'published', ...o }) as LadderRow;
const rows = [
  row({ rung: 2, page_no: 1, keyword: 'ai development companies', target_url: `${D}/services/ai-development-companies` }),
  row({ rung: 2, page_no: 2, keyword: 'ai app development companies', target_url: `${D}/services/ai-app-development-companies` }),
  row({ rung: 4, page_no: 4, keyword: 'agentic ai development in uae', target_url: `${D}/services/agentic-ai-development-in-uae` }),
];
const logs = [
  { domain: 'ai-studio.example', source: 'ladder', ladder_id: 'lad_ag', request_id: '', existing_page_url: '', keyword: 'agentic ai development in uae', status: 'published', started_at: '2026-11-13T01:28:16.132Z', published_url: `${D}/services/agentic-ai-development-in-uae`, published_at: '2026-11-13T09:30:35.792Z' },
] as ContentLogRow[];
const check = (checked_at: string, position: number, keyword = 'agentic ai development in uae') => ({ ladder_id: 'lad_ag', keyword, checked_at, position, device: 'desktop' }) as RankHistoryRow;
const history = [check('2026-11-06T01:13:55Z', -1), check('2026-11-08T19:38:00Z', 0), check('2026-11-13T01:13:00Z', 0), check('2026-11-20T01:14:07Z', -1), check('2026-11-27T01:14:02Z', -1)];

describe('LT-TR-B1: one reason for a main keyword with no position', () => {
  const b = buildLadders(src({ ladders: rows, logs, history }), { dated: [], cadenceRuns: [], rankNextAt: null }, { now: NOW });
  const card = b.cards.find((c) => c.id === 'lad_ag')!;
  const views = ladderPageViews(src({ ladders: rows, logs, history }), NOW);
  const main = views.get('lad_ag|agentic ai development in uae')!;

  it('the status and the note under the main keyword give the same reason: the two checks since the page went live could not read Google', () => {
    expect(card.statusText).toMatch(/the main keyword is not known yet: the last 2 checks could not read Google's results for it/);
    // before: "Our last check, on 13 Nov 2026, was taken before the page went live ... the next weekly check ... is the first one that does"
    expect(card.headNote).not.toMatch(/before the page went live/);
    expect(card.headNote).toBe(
      "Our checks since the page went live (20 Nov 2026, 27 Nov 2026) could not read Google's results for this search, so there is no position yet; the next weekly check on Google United Arab Emirates (google.ae), desktop, not signed in, tries again.",
    );
  });

  it('Rankings and the ladder page read the same reason from the page they both get (no position, never "-" alone)', () => {
    expect(main.position).toBeNull();
    const why = noPositionReason(main.history);
    expect(why?.kind).toBe('unreadable');
    expect(why?.unread.map((h) => h.checkedAt)).toEqual(['2026-11-20T01:14:07Z', '2026-11-27T01:14:02Z']);
    expect(card.statusText).toContain(why!.words);
  });

  it('copy rules: no em dash, curly quotes or ellipsis character', () => {
    for (const t of [card.statusText, card.headNote ?? '', noPositionReason(main.history)!.words]) expect(t).not.toMatch(/[—–‘’“”…]/);
  });
});
