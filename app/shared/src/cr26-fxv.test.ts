import { describe, expect, it } from 'vitest';
import { publishAddressWarning, publishAddressWarningFor, searchDuplicatesOf, SEPARATE_PAGE_WORDS } from './search-duplicates';

// CR26 final round (REVIEW_VERIFY N2, N3; owner decision L9). Each case FAILS on de5110d5.
//   N3 "Keep it as a separate page" is respected everywhere: the pair is never a redirect step (SP.consolidation, engine and app), and the
//      dialog and the warning say so (the old words promised a merge step the engine no longer asks for)
//   N2 one address rule for the form and the server: a Re-check at the recorded address, or at the address the page moved to, has no warning

const AI_TELLS = /[—–‘’“”…]|\.\.\./;
const D = 'https://devaicon.com';
const COMPANIES = `${D}/services/ai-app-development-companies`;
const APPS = `${D}/services/ai-apps`;
const pages = [
  { url: COMPANIES, title: 'AI App Development Companies in UAE', http_status: 200 },
  { url: APPS, title: 'AI App Development in UAE', http_status: 200 },
];
const logs = (kept: boolean) => [
  { keyword: 'ai app development companies', status: 'published', published_url: COMPANIES, published_at: '2026-11-06T09:22:28.110Z' },
  { keyword: 'ai app development companies', status: 'published', published_url: APPS, published_at: '2026-11-25T09:00:00.000Z', existing_page_url: '', ...(kept ? { kept_separate_from: COMPANIES } : {}) },
];

describe('N3: a pair the client chose to keep as two pages is never a redirect step', () => {
  it('control: the two pages of one search are a merge pair when nothing was chosen', () => {
    const p = searchDuplicatesOf({ pages, logs: logs(false), ladders: [], market: 'United Arab Emirates' });
    expect(p.some((x) => [x.from, x.to].includes(APPS) && [x.from, x.to].includes(COMPANIES))).toBe(true);
  });
  it('with kept_separate_from recorded by the publish check: no pair, now or on any later reading', () => {
    const p = searchDuplicatesOf({ pages, logs: logs(true), ladders: [], market: 'United Arab Emirates' });
    expect(p.some((x) => [x.from, x.to].includes(APPS) && [x.from, x.to].includes(COMPANIES))).toBe(false);
  });
  it('the warning and the confirmation say both pages stay and no redirect is asked', () => {
    const w = publishAddressWarning({ typed: APPS, improvesUrl: COMPANIES, keyword: 'ai app development' })!;
    expect(SEPARATE_PAGE_WORDS).toBe('Both pages stay. They answer the same search, so they may compete in Google. We will not ask you to redirect one of them; you can change this later.');
    expect(w.text).toContain(SEPARATE_PAGE_WORDS);
    expect(w.choices!.separate.confirm.body).toContain(SEPARATE_PAGE_WORDS);
    for (const t of [w.text, w.choices!.separate.confirm.body]) {
      expect(t).not.toMatch(/Pipeline lists|makes the two pages one|checks it every day|until one redirects/);
      expect(t).not.toMatch(AI_TELLS);
    }
  });
});

describe('N2: one address rule for the form and the server', () => {
  it('a Re-check at the recorded address has no warning (and no copy refusal), as the server', () => {
    expect(publishAddressWarningFor({ typed: `${D}/services/ai-consulting`, improvesUrl: `${D}/ai-consulting`, recordedUrl: `${D}/services/ai-consulting/` })).toBeNull();
    expect(publishAddressWarningFor({ typed: `${COMPANIES}-2`, improvesUrl: COMPANIES, recordedUrl: `${COMPANIES}-2` })).toBeNull();
  });
  it('an address the page moved to with a 301 has no two-choice warning; a copy is still refused', () => {
    expect(publishAddressWarningFor({ typed: `${D}/services/ai-consulting`, improvesUrl: `${D}/ai-consulting`, moved: true })).toBeNull();
    expect(publishAddressWarningFor({ typed: `${COMPANIES}-2`, improvesUrl: COMPANIES, moved: true })?.kind).toBe('copy');
  });
  it('control: any other address keeps the two choices', () => {
    expect(publishAddressWarningFor({ typed: APPS, improvesUrl: COMPANIES })?.kind).toBe('improves');
  });
});
