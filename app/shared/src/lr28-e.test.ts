import { describe, expect, it } from 'vitest';
import {
  contentLogAfterDecision,
  DUPLICATE_UPDATE,
  duplicateChoicePages,
  duplicateDecisionFromAnswer,
  duplicateOwnPageOf,
  duplicatePagesOf,
  duplicateUpdateProblem,
  finalizeBody,
} from './page-review';

// LR28 E (launch readiness 2026-11-28, devaicon.com "Issues-4.docx" #4, content log 79; anonymised): an AI refresh of the folder page
// /capabilities/open-edx-services for "open edx customization services" was held "Not ready: this website already has a page for the same
// search: .../open-edx-development" and the report offered only "Answer 5 questions". The client asked for "an option to make it an improved
// version". The review now has that choice: use THIS text as the new version of the page the check found (no new run), kept on the review
// row and sent to the engine as { choice: 'update', url }.
const HUB = 'https://lmsco.example/capabilities/open-edx-services';
const DEV = HUB + '/open-edx-development';
const DUP_TEXT = `This website already has a page for the same search: ${DEV}. Publish this text as an update of that page, or tell us how the new page differs`;
const CL79 = {
  stage: 'content',
  request_id: 'cad_20261127_lmsco_1',
  keyword: 'open edx customization services',
  domain: 'lmsco.example',
  country: 'United Arab Emirates',
  markdown: '# Open edX Customization Services for UAE Organisations\n\nWe build themes and plugins.\n',
  qa_delivery_status: 'not_ready',
  qa_not_ready: true,
  qa_publishable: false,
  qa_blocking: [{ code: 'duplicate_page', text: DUP_TEXT, urls: [DEV] }],
  qa_client_questions: [],
  update: { url: HUB, path: '/capabilities/open-edx-services', slug: 'open-edx-services', previous_title: 'Open edX Services | Lmsco', previous_h1: 'Lmsco Capabilities', owner_search: 'open edx customization services' },
  meta: {
    title: 'Open edX Customization Services in the UAE | Lmsco',
    slug: 'open-edx-services',
    page_type: 'Service Page',
    originality: { passed: true, duplicate_targets: [{ url: DEV, title: 'Open edX Development Customization Services | Lmsco', keyword_words_shared_pct: 100 }] },
  },
};

describe('LR28 E: "use this text as the new version of" the page the check found', () => {
  it('the page the check found is offered (content log 79)', () => {
    expect(duplicatePagesOf(CL79)).toEqual([{ url: DEV, title: 'Open edX Development Customization Services | Lmsco' }]);
  });

  it('only a page the check found can be chosen (scheme, www and a trailing slash aside)', () => {
    const pages = duplicatePagesOf(CL79);
    expect(duplicateUpdateProblem(DEV, pages)).toBe('');
    expect(duplicateUpdateProblem(DEV.replace('https://', 'http://www.') + '/', pages)).toBe('');
    expect(duplicateUpdateProblem(HUB, pages)).toMatch(/one of the pages we found/);
    expect(duplicateUpdateProblem('', pages)).toMatch(/Choose the page/);
    expect(duplicateUpdateProblem('/capabilities/open-edx-services/open-edx-development', pages)).toMatch(/Choose the page/);
  });

  it('the stored choice is sent to the engine as an update of that page; a reason stays a reason', () => {
    expect(duplicateDecisionFromAnswer({ factKey: DUPLICATE_UPDATE, text: DEV })).toEqual({ choice: 'update', url: DEV });
    expect(duplicateDecisionFromAnswer({ factKey: '', text: 'It is for schools, the other page is for companies.' })).toEqual({ choice: 'differs', reason: 'It is for schools, the other page is for companies.' });
    expect(duplicateDecisionFromAnswer(null)).toBeNull();
    expect(duplicateDecisionFromAnswer({ factKey: DUPLICATE_UPDATE, text: '  ' })).toBeNull();
  });

  it('the final version request carries the choice, so the engine resolves the hold and publishes it at that page', () => {
    const body = finalizeBody({ requestId: 'r1', domain: 'lmsco.example', siteId: 'site_lmsco', payload: CL79, markdown: CL79.markdown, clientEdited: false, questions: [], answers: {},
      businessFacts: '', facts: {}, original: CL79, duplicateDecision: duplicateDecisionFromAnswer({ factKey: DUPLICATE_UPDATE, text: DEV }) });
    expect(body.duplicate_decision).toEqual({ choice: 'update', url: DEV });
  });
});

describe('LR28 E: the content log follows the choice (the publish check reads the page this text now updates)', () => {
  it('an update of the page the check found records that page and its own slug', () => {
    expect(contentLogAfterDecision(CL79, { choice: 'update', url: DEV }, null)).toEqual({ request_id: 'cad_20261127_lmsco_1', existing_page_url: DEV, existing_page_source: 'client_update', planned_slug: 'open-edx-development' });
  });
  it('taking the update back restores the page the run was sent to improve', () => {
    expect(contentLogAfterDecision(CL79, null, { choice: 'update', url: DEV })).toEqual({ request_id: 'cad_20261127_lmsco_1', existing_page_url: HUB, existing_page_source: 'named', planned_slug: 'open-edx-services' });
  });
  it('a reason changes nothing in the content log; a report with no request id writes nothing', () => {
    expect(contentLogAfterDecision(CL79, { choice: 'differs', reason: 'It is for schools, not companies.' }, null)).toBeNull();
    expect(contentLogAfterDecision({ ...CL79, request_id: '' }, { choice: 'update', url: DEV }, null)).toBeNull();
  });
});

describe('LR28 E: the page this text was written for is offered first ("make it an improved version", the client\'s words)', () => {
  it('an improve run offers its own page first, then the page the check found', () => {
    expect(duplicateOwnPageOf(CL79)).toEqual({ url: HUB, title: 'Open edX Services | Lmsco' });
    expect(duplicateChoicePages(CL79).map((p) => p.url)).toEqual([HUB, DEV]);
    expect(duplicateUpdateProblem(HUB, duplicateChoicePages(CL79))).toBe('');
  });
  it('a new page offers only the pages the check found; no hold, nothing to choose', () => {
    const { update: _u, ...newPage } = CL79;
    expect(duplicateOwnPageOf(newPage)).toBeNull();
    expect(duplicateChoicePages(newPage).map((p) => p.url)).toEqual([DEV]);
    expect(duplicateChoicePages({ ...CL79, qa_blocking: [], meta: { ...CL79.meta, originality: { passed: true, duplicate_targets: [] } } })).toEqual([]);
  });
});
