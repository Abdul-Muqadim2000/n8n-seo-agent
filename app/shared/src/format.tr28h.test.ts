import { describe, expect, it } from 'vitest';
import { daysAgo, isInternalKey, keepAcronyms, keyLabel, plural, readableDate, timeAgo, titleCase, valueLabel } from './format';
import { minorFoldNote } from './findings';
import { AI_DEFAULT_ENGINES, AI_ENGINES, AUTOMATIONS, MODES, monthlyRunWords } from './constants';
import { recRuleFor } from './recommendation-rules';

// TR28-H (tester report 2026-11-28): the one pluralisation, casing, relative-time and key-label rule (format.ts), and the copy the
// testers read on production. Every case is the tester's own string; each failed on the code before TR28-H.

describe('TR28-H L2: plurals and casing', () => {
  it('a count of 1 is singular, never "1 days" or "page(s)"', () => {
    expect(plural(1, 'day')).toBe('1 day');
    expect(plural(2, 'page')).toBe('2 pages');
    expect(plural(1204, 'page')).toBe('1,204 pages');
    expect(plural(1, 'pitch', 'pitches')).toBe('1 pitch');
    expect(daysAgo(1)).toBe('yesterday');
    expect(daysAgo(1.7)).toBe('yesterday');
    expect(daysAgo(0)).toBe('today');
    expect(daysAgo(4)).toBe('4 days ago');
  });

  it('"ai_answer" reads "AI Answer", never "Ai Answer" (titleCase keeps acronyms)', () => {
    expect(titleCase('ai_answer')).toBe('AI Answer');
    expect(titleCase('seo_report')).toBe('SEO Report');
    expect(titleCase('high')).toBe('High');
    expect(keepAcronyms('contact us about our ai pages')).toBe('contact us about our AI pages');
  });

  it('the minor-items note never says "folded into one line: true"', () => {
    expect(minorFoldNote(2)).not.toMatch(/: true/);
    expect(minorFoldNote(2)).toMatch(/^2 minor items are folded into one line\. They are real findings/);
    expect(minorFoldNote(1)).toMatch(/^1 minor item is folded into one line\. It is a real finding/);
  });
});

describe('TR28-H M3: relative times never round up past the calendar', () => {
  const now = Date.parse('2026-11-28T13:00:00Z');
  it('36 hours ago, on the calendar day before, is "yesterday" (date-fns said "2 days ago" while the list grouped it under Yesterday)', () => {
    expect(timeAgo('2026-11-27T00:30:00Z', now)).toBe('yesterday');
  });
  it('minutes and hours are counted down', () => {
    expect(timeAgo('2026-11-28T12:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-11-28T12:01:00Z', now)).toBe('59 minutes ago');
    expect(timeAgo('2026-11-28T01:00:00Z', now)).toBe('12 hours ago');
    expect(timeAgo('2026-11-28T12:00:00Z', now)).toBe('1 hour ago');
  });
  it('calendar days, months, and the future', () => {
    expect(timeAgo('2026-11-25T23:00:00Z', now)).toBe('3 days ago');
    expect(timeAgo('2026-09-20T10:00:00Z', now)).toBe('2 months ago');
    expect(timeAgo('2026-12-01T10:00:00Z', now)).toBe('in 3 days');
    expect(timeAgo('2026-11-29T09:00:00Z', now)).toBe('tomorrow');
    expect(timeAgo('', now)).toBe('-');
  });
});

describe('TR28-H M1: a stored key or an ISO time never reaches a client', () => {
  it('the Coming up plan\'s figures in words (production report 65fdfeee summary: cycle, level, needsOk, automatic)', () => {
    expect(keyLabel('needsOk')).toBe('Waiting for your OK');
    expect(keyLabel('level')).toBe('Autopilot level');
    expect(keyLabel('automatic')).toBe('Written automatically');
    expect(keyLabel('waitingForKeyword')).toBe('Waiting for a keyword');
    expect(keyLabel('confirmMismatch')).toBe('Confirmed the address');
    expect(keyLabel('ai_target')).toBe('AI target');
    expect(keyLabel('readAfterAsk')).toBe('Read after ask');
  });
  it('ids, keys and provider costs are ours alone', () => {
    for (const k of ['contentRequestId', 'request_id', 'site_id', 'siteId', 'cycle_key', 'est_page_usd', 'run_ledger', 'lineage', 'retriedAs', 'reportId']) expect(isInternalKey(k), k).toBe(true);
    for (const k of ['needsOk', 'level', 'cycle', 'keyword', 'publishedUrl', 'confirmMismatch']) expect(isInternalKey(k), k).toBe(false);
  });
  it('an ISO time is a date, booleans are words', () => {
    expect(readableDate('2026-11-24T01:03:12.216Z')).toBe('24 Nov 2026');
    expect(readableDate('2026-11-27')).toBe('27 Nov 2026');
    expect(readableDate('crm service provider')).toBe('crm service provider');
    expect(valueLabel(true)).toBe('Yes');
    expect(valueLabel(null)).toBe('-');
    expect(valueLabel(1234)).toBe('1,234');
  });
});

describe('TR28-H L9: the engines named are the engines counted (agent E owns the count: aiEnginesSummary)', () => {
  it('the static texts name all six default engines, never "Google AI" for two of them', () => {
    const names = AI_DEFAULT_ENGINES.map((e) => AI_ENGINES.find((x) => x.value === e)!.label);
    expect(names).toHaveLength(6);
    for (const n of names) expect(MODES.ai_visibility.summary).toContain(n);
    expect(AUTOMATIONS.find((a) => a.id === 'ai_visibility')!.summary).not.toMatch(/ChatGPT, Gemini, Perplexity and Google AI/);
  });
});

describe('TR28-H L8: the monthly run is said one way', () => {
  it('the audit\'s schedule and "Your week" use one sentence', () => {
    const audit = AUTOMATIONS.find((a) => a.id === 'audit')!;
    expect(audit.cadence).toContain(monthlyRunWords());
    expect(audit.cadence).not.toMatch(/first cycle on or after/);
    expect(monthlyRunWords(14)).toBe('the first weekly run on or after day 14 of each month (the day tracking started)');
  });
});

describe('TR28-H L10: no generic Why / How on cards that have their own kind (production ids of 2026-11-28)', () => {
  const generic = /AI answers this buyer question without naming you|Use the button on the card/;
  const cases: [string, string][] = [
    ['engine:ai_visibility:accuracy:correct what ai says: devaicon offers open edx services', 'ai-wrong-claim'],   // CR1201-CLAIM: its own guide (website first)
    ['engine:ai_visibility:fanout:answer what ai searches for: "best crm software providers an', 'ai-answer-page'],
    ['engine:site_tracker:cannibalisation:dynamics crm partner in uae', 'two-pages-one-search'],
    ['engine:site_tracker:host_split:page:techand.ai', 'index-submit-sitemap'],
    ['engine:site_tracker:fix_draft:dynamics erp cost uae', 'page-not-ready'],
    ['engine:site_tracker:striking:finance & operations implementation uae', 'improve-ranking-page'],
    ['engine:rank_tracker:hold:nothing on your keyword list moved five places or more this', 'your-weekly-cycle'],
    ['engine:rank_tracker:refill:nothing is left to write in this ladder: # planned pages wer', 'ladder-ways-forward'],
  ];
  it.each(cases)('%s', (id, guide) => {
    const r = recRuleFor(id)!;
    expect(`${r.why} ${r.how.text}`).not.toMatch(generic);
    expect(r.how.guide).toBe(guide);
  });
});
