import { describe, expect, it } from 'vitest';
import { aiPanelQuestions, aiPulseCadenceText, aiRunQuestions } from './ai-visibility';
import { aiAskedSet } from './ai-panel';

// LT-E2 (launch test 2026-12-01, tester report M27): one count of AI questions on every screen. Production shapes (anonymised) of
// 2026-12-01: client D's stored panel holds 28 rows (1 brand question, 9 buyer questions asked, 18 retired by the focus rule), its panel
// size is 10 and its runs asked 9 questions a week and 10 on the month's full run (panel_json.size 9). Client T: 19 rows (1 brand, 11
// asked, 7 retired), size 12, runs 11 / 12 (panel_json.size 11). The page said "all 27" / "all 18", the Pipeline 10 / 12.

type Row = { promptId: string; status: string; kind: string; source: string; pinned: boolean };
const panel = (asked: number, retired: number): Row[] => [
  // the retired rows first: the stored order the engine keeps, so a cut that counted them would push asked questions out
  ...Array.from({ length: retired }, (_, i) => ({ promptId: `r${i}`, status: 'retired', kind: 'recommend', source: 'auto', pinned: false })),
  { promptId: 'brand', status: 'active', kind: 'brand', source: 'auto', pinned: false },
  ...Array.from({ length: asked }, (_, i) => ({ promptId: `q${i}`, status: 'active', kind: i % 2 ? 'compare' : 'choose', source: 'auto', pinned: false })),
];
const D = panel(9, 18);
const T = panel(11, 7);

describe('LT-E2: the buyer questions a panel asks every week', () => {
  it('client D: 9, never the 27 stored rows (retired questions are not asked)', () => {
    expect(D).toHaveLength(28);
    expect(aiPanelQuestions(D)).toBe(9);
    expect(aiPanelQuestions(D, 10)).toBe(9);
    expect(aiPulseCadenceText(aiPanelQuestions(D, 10))).toBe('all 9 of your questions most mornings');
  });
  it('client T: 11, never 18 (header) or 12 (Pipeline)', () => {
    expect(aiPanelQuestions(T)).toBe(11);
    expect(aiPanelQuestions(T, 12)).toBe(11);
  });
  it('the panel size counts the brand question and cuts the buyer questions as the engine does', () => {
    expect(aiPanelQuestions(panel(20, 0), 10)).toBe(9);
    expect(aiPanelQuestions(panel(20, 0))).toBe(20);
    expect(aiPanelQuestions([{ status: 'off', kind: 'choose' }, { status: 'refused', kind: 'choose' }, { status: 'proposed', kind: 'choose' }, { status: 'active', kind: 'choose' }])).toBe(1);
  });
  it('a retired question takes no place in the next run (aiAskedSet = AI_Plan.js: off, refused, retired, proposed never asked)', () => {
    const cut = aiAskedSet(D, 10);
    expect(cut.asked.size).toBe(10);
    expect([...cut.asked].some((id) => id.startsWith('r'))).toBe(false);
    expect(cut.over.size).toBe(0);
  });
});

describe('LT-E2: the questions one run asked, in one wording', () => {
  it('a weekly run: the buyer questions', () => {
    expect(aiRunQuestions({ prompts: 9, runKind: 'weekly' }, 9).text).toBe('9 buyer questions');
    expect(aiRunQuestions({ prompts: 11, runKind: 'weekly' }).text).toBe('11 buyer questions');
  });
  it('the full run: the same buyer count, the brand question said apart (never "10 questions" beside "9 buyer questions")', () => {
    expect(aiRunQuestions({ prompts: 10, runKind: 'full' }, 9)).toEqual({ buyer: 9, brand: true, text: '9 buyer questions and the brand question' });
    expect(aiRunQuestions({ prompts: 12, runKind: 'full' }).text).toBe('11 buyer questions and the brand question');
    expect(aiRunQuestions({ prompts: 10, runKind: 'on_demand' }).buyer).toBe(9);
    expect(aiRunQuestions({ prompts: 1, runKind: 'weekly' }).text).toBe('1 buyer question');
  });
});
