import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  cmsPage,
  cmsPublicUrl,
  cmsReadiness,
  cmsUpdateNotFound,
  cmsWebhookBody,
  draftAddressesOf,
  isCopyAddress,
  ladderRowOf,
  pageNewInsteadId,
  pageUpdateOf,
  pageUpdateOfItem,
  publishAddressWarning,
  publishVerifyPrefill,
  publishVerifyState,
  RUNG_HELP,
  searchDuplicatesOf,
  twoPagesLines,
  duplicatePairLine,
  UPDATE_STEP,
  UPDATE_STEP_OTHER_SEARCH,
  updateCardLines,
  updatePlaceOf,
  type ContentLogRow,
  type LadderRow,
  type SitePageRow,
} from './index';
import { guideById } from './guides';

// CR26 (client report 2026-11-26, devaicon.com issue I1, PLAN O3 / O4 / C2). Production content log 73 ("ai app development", cadence run of
// 20 Nov, execution 16374) was planned as an update of /services/ai-app-development-companies (existing_page_url), but the package carried
// the slug "ai-app-development", a new title and H1, the report showed "URL slug ai-app-development" beside "Suggested URL ...companies", and
// the Content card named only the address it went live at: /services/ai-app-development-companies-2 (the client created a new CMS page). The
// publish check's override let that copy address be marked published with one tick. Rows: the engine harness's own production fixture
// (n8n/seo-agent/harness/fixtures/cr23_prod_rows.json, read READ ONLY), so the app and the engine are pinned on the same rows.

const here = dirname(fileURLToPath(import.meta.url));
type Fx = { ladders: (LadderRow & { id: number })[]; logs: (ContentLogRow & { id: number })[]; pages: SitePageRow[] };
const FX = JSON.parse(readFileSync(join(here, '../../../n8n/seo-agent/harness/fixtures/cr23_prod_rows.json'), 'utf8')) as Fx;
const D = 'https://devaicon.com';
const COMPANIES = `${D}/services/ai-app-development-companies`;
const COPY = `${COMPANIES}-2`;
const row73 = FX.logs.find((l) => l.id === 73)!;
const ladders = FX.ladders.filter((r) => r.domain === 'devaicon.com');
const AI_TELLS = /[—–‘’“”…]|\.\.\./;

/** the content callback of execution 16374 as stored in the app (report 276d4e54), the fields these rules read */
const report16374 = (extra: Record<string, unknown> = {}) => ({
  stage: 'content',
  keyword: 'ai app development',
  domain: 'devaicon.com',
  html: `<article><h1>AI App Development in the UAE: What It Involves, What Drives Cost and How to Start</h1>${'<p>Text of the page.</p>'.repeat(20)}</article>`,
  markdown: '# AI App Development in the UAE\n\nText of the page.',
  existing_page: { url: COMPANIES, match: 'ladder', source: 'ladder target' },
  qa_publishable: true,
  meta: {
    title: 'AI App Development UAE: Arabic & PDPL-Ready | Devaicon',
    h1: 'AI App Development in the UAE: What It Involves, What Drives Cost and How to Start',
    slug: 'ai-app-development',
    suggested_url: COMPANIES,
    meta_description: 'What AI app development in the UAE involves, what drives its cost and how to start with an Arabic and PDPL ready team.',
    publishable: true,
  },
  ...extra,
});

describe('a page run that improves a live page is a new version of it (content log 73)', () => {
  it('the Content card names the page it replaces, before and after it is live (today the card showed only the -2 address)', () => {
    const a = draftAddressesOf(row73, ladderRowOf(row73, ladders));
    expect(a.improvesUrl).toBe(COMPANIES);
    // CR26 fix round (review M4): the item carries the slug the run planned (server addressFields); row 73's is another search's, so its
    // steps are the cautious ones everywhere (a CR26 run keeps its page's slug and says "replace the text": cr26-fxw.test.ts)
    const item = { improvesUrl: a.improvesUrl, existingPageUrl: row73.existing_page_url, publishedUrl: '', plannedSlug: a.plannedSlug };
    expect(updateCardLines({ ...item, live: false })).toEqual({ headline: 'New version of /services/ai-app-development-companies', fact: '', step: UPDATE_STEP_OTHER_SEARCH, tone: 'info' });
    const live = updateCardLines({ ...item, publishedUrl: COPY, live: true })!;
    expect(live.headline).toBe('New version of /services/ai-app-development-companies');
    expect(live.fact).toBe('It went live at /services/ai-app-development-companies-2, a copy of /services/ai-app-development-companies, instead of on /services/ai-app-development-companies itself.');
    // K1's direction: the copy goes into its original, and the original keeps its own title (the copy's text was written for another search)
    expect(live.step).toContain('redirect /services/ai-app-development-companies-2 to /services/ai-app-development-companies');
    expect(live.step).toContain('Keep /services/ai-app-development-companies and its own title');
    expect(live.step).not.toMatch(/put (this|that|the) (improved )?text on/i);
    expect(live.tone).toBe('warning');
    for (const t of [live.headline, live.fact, live.step, UPDATE_STEP, UPDATE_STEP_OTHER_SEARCH]) expect(t).not.toMatch(AI_TELLS);
  });

  it('a page published at the page it replaces, a new page, and the home page published as a page of its own', () => {
    expect(updateCardLines({ improvesUrl: COMPANIES, publishedUrl: `${COMPANIES}/`, live: true })).toMatchObject({ fact: 'Live at /services/ai-app-development-companies, the page it replaces.', step: '' });
    expect(updateCardLines({ improvesUrl: '', existingPageUrl: '', publishedUrl: COPY, live: true })).toBeNull();
    expect(updateCardLines({ existingPageUrl: `${D}/`, publishedUrl: `${D}/services/ai-consulting`, live: true, ownPageFromHome: true })).toMatchObject({ step: '', tone: 'info' });
    expect(updatePlaceOf({ url: COMPANIES }, `${D}/services/ai-app-development`)).toBe('elsewhere');
    expect(updatePlaceOf({ url: COMPANIES }, COPY)).toBe('copy');
    expect(isCopyAddress(`${COMPANIES}-copy`, COMPANIES)).toBe(true);
    expect(isCopyAddress(`${D}/services/step-2`, COMPANIES)).toBe(false);
  });
});

describe('the report and its package (C2 update block, older runs from existing_page)', () => {
  it('exec 16374 (before C2): the update is the page it improved, its slug is that page\'s own (today: "ai-app-development")', () => {
    const u = pageUpdateOf(report16374())!;
    expect(u).toMatchObject({ url: COMPANIES, path: '/services/ai-app-development-companies', slug: 'ai-app-development-companies' });
    expect(pageUpdateOfItem({ existing_page_url: COMPANIES })?.slug).toBe('ai-app-development-companies');
  });

  it('the engine\'s update block wins (callback, then meta.json); `update: null` is a new page; a page looked at and left alone is none', () => {
    const c2 = { url: COMPANIES, path: '/services/ai-app-development-companies', previous_title: 'AI App Development Companies in the UAE', previous_h1: 'AI App Development Companies in the UAE', owner_search: 'ai app development companies' };
    expect(pageUpdateOf(report16374({ update: c2 }))).toMatchObject({ previousTitle: 'AI App Development Companies in the UAE', ownerSearch: 'ai app development companies' });
    expect(pageUpdateOf({ ...report16374(), existing_page: null, meta: { ...report16374().meta, update: { path: '/services/x' } } })).toMatchObject({ url: 'https://devaicon.com/services/x', slug: 'x' });
    expect(pageUpdateOf(report16374({ update: null }))).toBeNull();
    expect(pageUpdateOf({ ...report16374(), existing_page: null, existing_page_unconfirmed: { url: COMPANIES, title: 'Other' } })).toBeNull();
    expect(pageUpdateOf({ keyword: 'x', meta: { slug: 'x' } })).toBeNull();
  });

  it('CMS publishing updates the page it replaces: its slug and address, never a new item (today: slug ai-app-development, a new post)', () => {
    const pg = cmsPage(report16374());
    expect(pg.slug).toBe('ai-app-development-companies');
    expect(pg.update).toEqual({ url: COMPANIES, path: '/services/ai-app-development-companies' });
    expect(cmsPublicUrl(undefined, pg, 'devaicon.com')).toBe(COMPANIES);
    const body = cmsWebhookBody({ idempotencyKey: 'k', mode: 'draft', domain: 'devaicon.com', page: pg, images: [], publicUrl: COMPANIES, report: { id: 'r', url: 'u' }, sentAt: 't', sentBy: 'b' });
    expect((body.page as Record<string, unknown>).update).toEqual({ url: COMPANIES, path: '/services/ai-app-development-companies', action: 'replace_text_keep_address' });
    expect(cmsPage({ ...report16374(), existing_page: null }).update).toBeNull();
    expect(cmsUpdateNotFound('/services/ai-app-development-companies', 'WordPress')).not.toMatch(AI_TELLS);
  });

  it('a new version of the home page never goes to the CMS (it would become a new page beside the home page)', () => {
    const r = cmsReadiness({ stage: 'content', status: 'delivered', payload: report16374({ existing_page: { url: `${D}/` } }), siteDomain: 'devaicon.com' });
    expect(r.blockers.map((b) => b.code)).toContain('update_home');
  });
});

describe('"I published it" at another address (PLAN O4: one rule, the server enforces it)', () => {
  it('the -2 copy of the page it replaces is refused, with no override (today: a warning and one tick marked it published)', () => {
    const w = publishAddressWarning({ typed: COPY, improvesUrl: COMPANIES, keyword: 'ai app development' })!;
    expect(w).toMatchObject({ kind: 'copy', refuse: true, title: '/services/ai-app-development-companies-2 is a copy of /services/ai-app-development-companies' });
    expect(w.choices).toBeUndefined();
    // CR26 fix round (review L8): what to do is two numbered steps; the page is named there, not again and again in the text
    expect(w.steps?.[0]).toContain('Open /services/ai-app-development-companies in your CMS, replace its text with this version and keep its address');
    // never the old direction "redirect the original to the new address"
    expect(w.text).not.toMatch(/redirect \/services\/ai-app-development-companies to/);
    expect(w.text).not.toMatch(AI_TELLS);
  });

  it('any other address: two explicit choices, the second the audited page.new_instead', () => {
    const w = publishAddressWarning({ typed: `${D}/services/ai-app-development`, improvesUrl: COMPANIES, keyword: 'ai app development' })!;
    expect(w.kind).toBe('improves');
    expect(w.refuse).toBeUndefined();
    expect(w.choices).toMatchObject({
      putOn: { label: 'Put it on /services/ai-app-development-companies', url: COMPANIES },
      separate: { label: 'Keep it as a separate page', ackId: pageNewInsteadId('ai app development', COMPANIES) },
    });
    expect(w.text).not.toMatch(AI_TELLS);
    expect(publishAddressWarning({ typed: `${COMPANIES}/`, improvesUrl: COMPANIES })).toBeNull();
    // the home page's new version published at its own address is a page of its own (the home page is never redirected)
    expect(publishAddressWarning({ typed: `${D}/services/ai-consulting`, improvesUrl: `${D}/` })).toBeNull();
  });
});

describe('the publish check\'s report (checks 17658 / 17664 refused, 17668 confirmed with one tick)', () => {
  const check = (url: string) => ({
    keyword: 'ai app development',
    published_url: url,
    content_request_id: 'cad_20261120_devaicon-com_1',
    live: true,
    recorded: false,
    verify: 'refresh_other_address',
    verify_message: 'This draft was planned as an update of the page, but you sent another address.',
    verify_evidence: { title: 'AI App Development UAE: Arabic & PDPL-Ready | Devaicon', refresh_of: COMPANIES },
    confirmable: true,
  });
  it('at the -2 copy: no "mark it published", the right address is the page it replaces (today: a confirm button)', () => {
    const s = publishVerifyState(check(COPY))!;
    expect(s).toMatchObject({ confirmable: false, updateOf: COMPANIES, copyAddress: true });
    expect(publishVerifyPrefill(s, false)).toMatchObject({ publishedUrl: COMPANIES });
  });
  it('at another address: the separate-page choice stays, and the form then asks for it explicitly', () => {
    const s = publishVerifyState(check(`${D}/services/ai-app-development`))!;
    expect(s).toMatchObject({ confirmable: true, updateOf: COMPANIES, copyAddress: false });
    expect(publishVerifyPrefill(s, true)).toMatchObject({ publishedUrl: `${D}/services/ai-app-development`, confirmMismatch: true });
  });
});

describe('the merge step takes its direction from SP.consolidation and never moves another search\'s text onto the original', () => {
  it('devaicon.com\'s open pair: the copy into the original, which keeps its own title (today: "put that text on" it)', () => {
    const pairs = searchDuplicatesOf({ logs: FX.logs.filter((l) => l.domain === 'devaicon.com'), ladders, pages: FX.pages.filter((p) => (p as { site_id?: string }).site_id === 'site_devaicon-com'), market: 'AE' });
    const pair = pairs.find((p) => p.from === COPY)!;
    expect(pair).toMatchObject({ to: COMPANIES, why: 'copy' });
    const lines = [...twoPagesLines(COMPANIES, pairs), ...twoPagesLines(COPY, pairs), duplicatePairLine(pair)];
    expect(lines.length).toBe(3);
    for (const l of lines) {
      expect(l).not.toMatch(/put (this|that|the) (improved )?text on/i);
      expect(l).not.toMatch(AI_TELLS);
    }
    if (pair.improved) expect(lines[0]).toContain('Keep this page and its own title');
  });
});

describe('plain help', () => {
  it('a rung is a group of pages of similar difficulty; the publish guide says to edit the page for a new version, not create one', () => {
    expect(RUNG_HELP).toContain('group of pages of similar difficulty');
    expect(RUNG_HELP).not.toMatch(AI_TELLS);
    const g = guideById('publish-page')!;
    expect(g.steps.map((x) => x.title)).toContain('A new version of a page you have? Edit that page instead');
    expect(g.vars?.map((v) => v.key)).toContain('updateUrl');
    expect(JSON.stringify(g)).not.toMatch(AI_TELLS);
  });
});
