import { describe, expect, it } from 'vitest';
import { TR28E_AI } from './__fixtures__/tr28e-ai-prod';
import { aiSovBars, parseAiSov } from './ai-detail';

// TR28-E (tester report 2026-11-28): the AI visibility and competitor figures on the production rows of both clients.

describe('TR28-E H10: share of voice counts the client once and never adds up past 100%', () => {
  for (const [site, sovJson, domain, own] of [
    ['client D', TR28E_AI.sovD, 'client-d.example', 0.9],
    ['client T', TR28E_AI.sovT, 'client-t.example', 1],
  ] as const) {
    it(`${site}: one row for the client, the bars sum to 100%`, () => {
      const bars = aiSovBars(parseAiSov(sovJson)!, domain, own);
      expect(bars.filter((b) => b.you)).toHaveLength(1);
      expect(bars.find((b) => b.you)!.label).toBe(domain);
      const total = bars.reduce((t, b) => t + b.value, 0);
      expect(total).toBeGreaterThan(99.4);
      expect(total).toBeLessThanOrEqual(100.5);
    });
  }
});

import { aiAnswerNamesYou } from './ai-visibility';
import { aiScopeSummary } from './ai-trends';
import { aiSovRivals, aiSovOf } from './ai-detail';
import type { AiData } from './data';

type Row = (typeof TR28E_AI.answersD)[number];
/** a stored answer as the server hands it to the page (toAiAnswer: `mentioned` is the one names-you rule) */
const asAnswer = (r: Row) => ({ promptId: r.prompt_id, engine: r.engine, kind: r.kind, answered: r.answered, mentioned: aiAnswerNamesYou(r), cited: !!r.cited, competitors: [], sources: [] }) as unknown as AiData['answers'][number];

describe('TR28-E H10: "names you" means the same on every AI screen', () => {
  it('client D: an answer that only links to a page is cited, not named (5 Perplexity answers)', () => {
    const linkOnly = TR28E_AI.answersD.filter((r) => r.kind !== 'brand' && r.cited && !r.named);
    expect(linkOnly.length).toBeGreaterThanOrEqual(5);
    for (const r of linkOnly) expect(aiAnswerNamesYou(r)).toBe(false);
  });
  for (const [site, rows, engines] of [
    ['client D', TR28E_AI.answersD, TR28E_AI.enginesD],
    ['client T', TR28E_AI.answersT, TR28E_AI.enginesT],
  ] as const) {
    it(`${site}: the run's answers name and cite you only on engines the engine table counts (the brand question left out)`, () => {
      const s = aiScopeSummary((rows as readonly Row[]).map(asAnswer));
      const eng = engines as Record<string, { mentioned: number; cited: number }>;
      const buyer = (rows as readonly Row[]).filter((r) => r.kind !== 'brand' && r.answered);
      expect(s.answered).toBe(buyer.length);
      expect(s.named).toBe(buyer.filter((r) => r.named).length);
      for (const r of buyer) {
        if (aiAnswerNamesYou(r)) expect(eng[r.engine].mentioned).toBeGreaterThan(0);
        if (r.cited) expect(eng[r.engine].cited).toBeGreaterThan(0);
      }
      // the rate of this run's own answers is never above the share of answers that name you at all
      expect(s.namedRate ?? 0).toBeLessThanOrEqual(s.citedRate ?? 100);
    });
  }
  it('a row stored before the engine wrote `named` falls back to `mentioned`', () => {
    expect(aiAnswerNamesYou({ mentioned: true, named: '' })).toBe(true);
    expect(aiAnswerNamesYou({ mentioned: true })).toBe(true);
    expect(aiAnswerNamesYou({ mentioned: true, named: false })).toBe(false);
    expect(aiAnswerNamesYou({ mentioned: false, named: 'ClientD' })).toBe(true);
  });
});

describe('TR28-E H10: the share-of-voice trend and the alert rules never list the client as its own rival', () => {
  it('client T: "ClientT" (the engine\'s name for the client) is not a rival of client-t.example', () => {
    const run = aiSovOf(TR28E_AI.sovT, '[]');
    expect(run.brands.some((b) => b.name === 'ClientT')).toBe(true);
    const rivals = aiSovRivals(run.brands, 'client-t.example').map((b) => b.name);
    expect(rivals).not.toContain('ClientT');
    expect(rivals).toEqual(['intwo.cloud', 'visionet.com', 'cleartax.com']);
  });
});

import { aiEnginesSummary, aiPanelQuestions, aiPulseCadenceText } from './ai-visibility';
import { aiLocalCardsText, aiLocalName, parseAiAdsLocal } from './ai-detail';

describe('TR28-E M27 / L9: one engine count and one panel size on every screen', () => {
  it('the six default engines: the count matches the names listed (five weekly, Claude monthly)', () => {
    const e = aiEnginesSummary(Object.keys(TR28E_AI.enginesD));
    expect(e.count).toBe(6);
    expect(e.weekly).toHaveLength(5);
    expect(e.monthly).toEqual(['Claude']);
    expect(e.text).toBe('6 engines: ChatGPT, Perplexity, Gemini, Google AI Overviews and Google AI Mode every week, Claude once a month');
    expect(aiEnginesSummary(null).count).toBe(6);
  });
  it('a 9-question panel is asked in full each morning, never "a rotating sample above 50 questions"', () => {
    const prompts = [...Array.from({ length: 9 }, () => ({ status: 'active', kind: 'recommend' })), { status: 'active', kind: 'brand' }, { status: 'off', kind: 'choose' }];
    expect(aiPanelQuestions(prompts)).toBe(9);
    expect(aiPulseCadenceText(9)).toBe('all 9 of your questions most mornings');
    expect(aiPulseCadenceText(120)).toMatch(/rotating sample of your 120 questions/);
  });
});

describe('TR28-E L20: local cards are counted as answers and named by their business', () => {
  it('client T: "3 of 11 answers", never "3 cards" beside ten businesses; a cut title reads as its name', () => {
    const l = parseAiAdsLocal(TR28E_AI.adsLocalT)!.local!;
    expect(l.rivals.length).toBeGreaterThan(l.seenN);
    expect(aiLocalCardsText(l)).toBe('Local business cards in 3 of 11 answers; you were on none of them. The businesses on those cards:');
    expect(aiLocalName(l.rivals[0].name)).toBe('Business Experts MEA LLC');
    expect(aiLocalName('Zopreneurs')).toBe('Zopreneurs');
    expect(aiLocalName('REM Real Estate Matchmaker')).toBe('REM Real Estate Matchmaker');
  });
});
