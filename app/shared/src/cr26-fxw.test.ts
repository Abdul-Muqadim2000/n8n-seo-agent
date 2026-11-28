import { describe, expect, it } from 'vitest';
import {
  copyMergeStep,
  payloadKeepsPageSearch,
  pipelineNotices,
  publishAddressWarning,
  SP,
  UPDATE_STEP,
  UPDATE_STEP_OTHER_SEARCH,
  updateCardLines,
  updateStepOf,
  versionKeepsPageSearch,
  type PipelineData,
} from './index';

// CR26 web fix round (REVIEW_WEB M4, L8, M5 words; REVIEW_APP L1). devaicon.com, client report 2026-11-26: content log 73 ("ai app
// development", run of 20 Nov) improved /services/ai-app-development-companies but planned the slug "ai-app-development" with a title and
// heading for another search, and went live at the -2 copy. Since CR26 U1 (PLAN O3, C2) an improve run keeps its page's search and slug.

const D = 'https://devaicon.com';
const COMPANIES = `${D}/services/ai-app-development-companies`;
const COPY = `${COMPANIES}-2`;
const AI_TELLS = /[—–‘’“”…]|\.\.\./;

/** content log 73 as the app's Content item has it (server addressFields: planned_slug kept) */
const row73 = { improvesUrl: COMPANIES, existingPageUrl: COMPANIES, publishedUrl: COPY, plannedSlug: 'ai-app-development' };
/** a CR26 run (C2 `update` block): the content log keeps planned_slug = the page's own slug */
const cr26Run = { improvesUrl: COMPANIES, existingPageUrl: COMPANIES, publishedUrl: COPY, plannedSlug: 'ai-app-development-companies' };

describe('M4: one rule for "does this version keep its page\'s own search" (card, form, live card)', () => {
  it('a CR26 run keeps it: the card says to put this version on the page, then redirect the copy (today: "keep its own title, move only sections")', () => {
    expect(versionKeepsPageSearch(cr26Run)).toBe(true);
    const live = updateCardLines({ ...cr26Run, live: true })!;
    expect(live.step).toBe(
      'Put this version on /services/ai-app-development-companies (replace its text, keep its address), then redirect /services/ai-app-development-companies-2 to /services/ai-app-development-companies with a permanent (301) redirect.',
    );
    expect(live.step).not.toContain('only the sections');
    // the written card and the form say the same thing: replace the text, keep the address
    expect(updateCardLines({ ...cr26Run, publishedUrl: '', live: false })!.step).toBe(UPDATE_STEP);
    expect(updateStepOf(cr26Run)).toBe(UPDATE_STEP);
    const form = publishAddressWarning({ typed: COPY, improvesUrl: COMPANIES, plannedSlug: cr26Run.plannedSlug, keyword: 'ai app development companies' })!;
    expect(form.steps?.[0]).toBe('Open /services/ai-app-development-companies in your CMS, replace its text with this version and keep its address.');
  });

  it('content log 73 (before C2, written for another search): the cautious line on the card, the written card and the form alike', () => {
    expect(versionKeepsPageSearch(row73)).toBe(false);
    const live = updateCardLines({ ...row73, live: true })!;
    expect(live.step).toContain('Keep /services/ai-app-development-companies and its own title, move into it only the sections that fit its search');
    expect(live.step).toContain('redirect /services/ai-app-development-companies-2 to /services/ai-app-development-companies');
    expect(updateCardLines({ ...row73, publishedUrl: '', live: false })!.step).toBe(UPDATE_STEP_OTHER_SEARCH);
    const form = publishAddressWarning({ typed: COPY, improvesUrl: COMPANIES, plannedSlug: row73.plannedSlug, keyword: 'ai app development' })!;
    expect(form.steps?.[0]).toContain('Keep its own title and main heading, and move into it only the sections of this version that fit its search');
    expect(form.steps?.[0]).not.toContain('replace its text');
    for (const t of [live.step, UPDATE_STEP_OTHER_SEARCH, form.text, ...(form.steps ?? [])]) expect(t).not.toMatch(AI_TELLS);
  });

  it('the merge pair saying the copy holds text for another search wins; no planned slug known reads as keeping it', () => {
    expect(versionKeepsPageSearch({ ...cr26Run, otherText: 'ai app development' })).toBe(false);
    expect(versionKeepsPageSearch({ improvesUrl: COMPANIES })).toBe(true);
    expect(versionKeepsPageSearch({ improvesUrl: COMPANIES, plannedSlug: '/services/ai-app-development-companies/' })).toBe(true);
    expect(copyMergeStep({ path: '/x' }, '/x-2', true)).toContain('Put this version on /x');
  });

  it('a report reads it from the engine\'s update block, else from the slug it delivered (exec 16374)', () => {
    const old = { keyword: 'ai app development', existing_page: { url: COMPANIES }, meta: { slug: 'ai-app-development' } };
    expect(payloadKeepsPageSearch(old)).toBe(false);
    expect(payloadKeepsPageSearch({ ...old, update: { url: COMPANIES, owner_search: 'ai app development companies' } })).toBe(true);
    expect(payloadKeepsPageSearch({ ...old, meta: { slug: 'ai-app-development-companies' } })).toBe(true);
    expect(payloadKeepsPageSearch({ keyword: 'new page', meta: { slug: 'new-page' } })).toBe(true);
  });
});

describe('L8: the copy refusal names the page in its title and steps, not nine times in one block', () => {
  it('the path appears at most four times in the whole callout (it was nine)', () => {
    const w = publishAddressWarning({ typed: COPY, improvesUrl: COMPANIES, plannedSlug: cr26Run.plannedSlug, keyword: 'k' })!;
    const all = [w.title, w.text, ...(w.steps ?? [])].join(' ');
    const n = all.split('/services/ai-app-development-companies').length - 1;
    expect(n).toBeLessThanOrEqual(4);   // the title names both addresses (the copy contains the path too), the two steps name the page
    expect(w.text).not.toContain('/services/');
    expect(w.steps).toHaveLength(2);
    expect(w.text).toContain('A copy address cannot be marked published.');
  });
});

describe('M5: "Keep it as a separate page" asks once, saying what competes and what is recorded', () => {
  it('the confirm words travel with the choice', () => {
    const w = publishAddressWarning({ typed: `${D}/services/ai-apps`, improvesUrl: COMPANIES, keyword: 'ai app development' })!;
    expect(w.kind).toBe('improves');
    const c = w.choices!.separate.confirm;
    expect(c.title).toBe('Keep two pages for one search?');
    expect(c.body).toContain('compete in Google');
    // CR26 final round (REVIEW_VERIFY N3, owner decision L9): the choice is recorded and no merge step is asked (the old words promised one)
    expect(c.body).toContain('We record your choice on this check and in your company\'s audit log');
    expect(c.body).toContain('We will not ask you to redirect one of them');
    expect(c.yes).toBe('Yes, keep it as a separate page');
    for (const t of [c.title, c.body, c.yes]) expect(t).not.toMatch(AI_TELLS);
  });
});

describe('app review L1: a page holding a new version written and not live yet', () => {
  const PAGE = `${D}/services/ai-development-companies`;
  const now = Date.parse('2026-11-25T12:00:00Z');
  const st = SP.settle(PAGE, { logs: [{ keyword: 'ai development companies', status: 'written', existing_page_url: PAGE, started_at: '2026-11-20T08:00:00Z' }], ladders: [], now });
  it('SP.settle holds it as a written new version, with its end date (CR26 engine fix round H1: at most 56 days after it was written)', () => {
    expect(st).toMatchObject({ settling: true, changed_by: 'refresh_written', until: '2027-01-15' });
  });
  it('the write form says a new version is already written, never "until " with nothing after it', () => {
    const data = { written: [], activeRuns: [], automations: [], queue: { next: [], later: [], waiting: [] }, ladders: [], ownedPages: [], settlingPages: [{ url: PAGE, until: st.until, since: st.since, why: st.why, changedBy: st.changed_by }] } as unknown as PipelineData;
    const n = pipelineNotices('keyword', { keyword: 'ai development companies', existingPageUrl: PAGE }, data, { now: new Date(now) });
    const w = n.find((x) => x.id.startsWith('settle:'))!;
    expect(w.title).toBe('A new version of devaicon.com/services/ai-development-companies is already written');
    expect(w.title).not.toMatch(/until\s*$/);
    expect(w.body).toContain('Publish that version first');
    expect(w.confirm).toBe('Improve it anyway');
    expect(`${w.title} ${w.body}`).not.toMatch(AI_TELLS);
  });
});
