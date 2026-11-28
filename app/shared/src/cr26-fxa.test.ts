import { describe, expect, it } from 'vitest';
import type { LadderPage } from './index';
import { duplicatePairLine, publishAddressWarning, recSourceOf, twoPagesLines, waysForwardOf } from './index';

// CR26 fix round (REVIEW_APP H1 ladder half, L2, L7, and the copy refusal's words). Each case FAILS on the code before this round.
const D = 'https://devaicon.com';
const COMPANIES = `${D}/services/ai-app-development-companies`;
const COPY = `${COMPANIES}-2`;
const tell = /[—–‘’“”…]/;

describe('L2: what a copy holds decides the merge words, as the engine says them', () => {
  it('a copy with a newer version for the SAME search: put this version on the original, then redirect the copy', () => {
    const p = { from: COPY, to: COMPANIES, why: 'copy' as const, keyword: 'ai app development companies', improved: true };
    const line = duplicatePairLine(p);
    expect(line).toBe('/services/ai-app-development-companies-2 is a copy of /services/ai-app-development-companies with a newer version for the same search. Put this version on /services/ai-app-development-companies, then redirect /services/ai-app-development-companies-2 to /services/ai-app-development-companies.');
    expect(line).not.toContain('its own title');
    const [onPage] = twoPagesLines(COMPANIES, [p]);
    expect(onPage).toContain('Put this version on this page, then redirect /services/ai-app-development-companies-2 here');
    const [onCopy] = twoPagesLines(COPY, [p]);
    expect(onCopy).toContain('Put this version on /services/ai-app-development-companies, then redirect this page to it');
    for (const t of [line, onPage, onCopy]) expect(t).not.toMatch(tell);
  });

  it('a copy holding text written for ANOTHER search keeps the cautious words', () => {
    const p = { from: COPY, to: COMPANIES, why: 'copy' as const, keyword: 'ai app development', otherText: 'ai app development', keepSearch: 'ai app development companies' };
    expect(duplicatePairLine(p)).toContain('Keep /services/ai-app-development-companies and its own title for "ai app development companies"');
  });
});

describe('the copy refusal follows the same rule as the cards', () => {
  it('a run that keeps its page\'s search (planned at the page\'s own slug): put this version on the page', () => {
    const w = publishAddressWarning({ typed: COPY, improvesUrl: COMPANIES, plannedSlug: 'ai-app-development-companies', keyword: 'ai app development companies' })!;
    expect(w.kind).toBe('copy');
    // integration: the web round's wording (one rule with the cards, steps apart from the text, review L8) carries the same decision
    const all = [w.text, ...(w.steps ?? [])].join(' ');
    expect(all).toContain('This version replaces the text of that page');
    expect(all).toContain('Open /services/ai-app-development-companies in your CMS, replace its text with this version and keep its address');
    expect(all).not.toContain('its own title');
  });
  it('content log 73 (planned at "ai-app-development", written for another search): keep the page and its own title', () => {
    const w = publishAddressWarning({ typed: COPY, improvesUrl: COMPANIES, plannedSlug: 'ai-app-development', keyword: 'ai app development' })!;
    const all = [w.text, ...(w.steps ?? [])].join(' ');
    expect(all).toContain('Open /services/ai-app-development-companies in your CMS. Keep its own title and main heading');
    expect(all).toContain('A copy address cannot be marked published.');
    expect(all).not.toMatch(tell);
  });
});

describe('H1 (ladder ways): the main page settles on what the ladder rows say too', () => {
  it('a main page the ladder row published 10 days ago (no content-log row read) is not offered "Improve the main page"', () => {
    const T = 'https://www.techand.ai';
    const NOW = Date.parse('2026-11-28T10:00:00Z');
    const lp: LadderPage = { keyword: 'crm service provider', rung: 4, pageNo: 5, pageType: 'Service Page', state: 'published', targetUrl: `${T}/crm-service-provider-uae`, publishedUrl: `${T}/crm-service-provider-uae`, position: 0, previousPosition: 0, bestPosition: null, history: [], writtenAt: null, publishedAt: null, runId: null, reportId: null, volume: null, kd: null, supporting: [] } as unknown as LadderPage;
    const ladder = { status: 'no_pages_left', head: 'crm service provider', country: 'United Arab Emirates', pages: [lp] };
    const ladders = [{ keyword: 'crm service provider', status: 'published', target_url: `${T}/crm-service-provider-uae`, published_at: '2026-11-18T10:30:16Z' }];
    const w = waysForwardOf({ ladder, candidates: { candidates: [], note: '' }, mainChangedAt: '', now: NOW, settle: { logs: [], ladders, index_rows: [] } })!;
    expect(w.improveMain).toBeNull();
    expect(w.mainChangedAt).toBe('2026-11-18');
  });
});

describe('L7: client text never names an internal rule', () => {
  it('"Also reported by" of a wait card reads as our checks', () => {
    expect(recSourceOf('settle:devaicon.com/services/ai-development-companies')).toBe('our weekly checks');
  });
});
