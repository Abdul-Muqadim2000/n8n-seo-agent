import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { AiCompare } from '@seo/shared';

// LT-E2 (M27) and LT UX-9 (launch test 2026-12-01): the AI screens' question counts and the method behind a "No real change" chip.

const seen: { method?: unknown; test?: unknown }[] = [];
vi.mock('@/components/insight/verdict', () => ({
  ChangeVerdict: (p: { method?: unknown; test?: unknown }) => {
    seen.push({ method: p.method, test: p.test });
    return null;
  },
}));

const { AiDelta, aiNamedHint, aiRateMethod } = await import('@/pages/site/_components/ai-compare');

const compare = (significant: boolean | null): AiCompare => ({
  source: 'engine', ruleVersion: '1', comparable: true, reason: null, previousRunId: 'ai_prev', previousAt: '2026-11-20T01:03:09Z', panelOverlap: 1, enginesSame: true,
  window: { from: '2026-11-20', to: '2026-11-27', days: 7 },
  metrics: { named_rate: { now: 4.4, prev: 5.1, delta: -0.7, nNow: 205, nPrev: 168, significant, p: 0.6 } },
});

describe('LT UX-9: the change tip gives the 95% range and the answers counted', () => {
  const method = aiRateMethod([2.1, 8.9], 205, '2026-11-20 to 2026-11-27 (7 days)');
  it('the method in the page\'s own words', () => {
    expect(method).toBe('95% range 2% to 9% · 205 answers, 2026-11-20 to 2026-11-27 (7 days)');
    expect(aiRateMethod(null, 205, 'this run')).toBe('205 answers, this run');
    expect(aiRateMethod(null, 0, 'this run')).toBeNull();
  });
  it('a change within the noise carries the range and the answers into its tip', () => {
    seen.length = 0;
    renderToString(<AiDelta compare={compare(false)} metric="named_rate" method={method} />);
    expect(seen[0].test).toBe('noise');
    expect(String(seen[0].method)).toContain('95% range 2% to 9%');
    expect(String(seen[0].method)).toContain('205 answers');
  });
  it('a real change keeps the test\'s words and adds the same method', () => {
    seen.length = 0;
    renderToString(<AiDelta compare={compare(true)} metric="named_rate" method={method} />);
    expect(String(seen[0].method)).toMatch(/^A test called this change real at 95%.*95% range 2% to 9% · 205 answers/);
  });
  it('without a method the chip is as before', () => {
    seen.length = 0;
    renderToString(<AiDelta compare={compare(false)} metric="named_rate" />);
    expect(seen[0].method).toBeUndefined();
  });
});

describe('LT-E2: the Named-in hint counts the run\'s questions as the run line does', () => {
  it('client D\'s full run: 205 answers to 9 buyer questions and the brand question (was "to 10 questions")', () => {
    const h = aiNamedHint({ ciNamed: [2.1, 8.9], mentionLo: null, mentionHi: null, samples: 205, answers: 205, prompts: 10, runKind: 'full' }, 'this run', 9);
    expect(h.hint).toBe('of 205 answers to 9 buyer questions and the brand question');
    expect(h.method).toBe('95% range 2% to 9% · 205 answers, this run');
  });
  it('a weekly run: the buyer questions only', () => {
    expect(aiNamedHint({ ciNamed: null, mentionLo: null, mentionHi: null, samples: 168, answers: 168, prompts: 9, runKind: 'weekly' }, 'this run', 9).hint).toBe('of 168 answers to 9 buyer questions');
  });
});
