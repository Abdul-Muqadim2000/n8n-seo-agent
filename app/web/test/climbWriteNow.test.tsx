import { describe, expect, it } from 'vitest';
import { pageNewInsteadId, type LadderPage } from '@seo/shared';
import { climbWriteItem } from '@/pages/site/_components/pipeline/climb';
import { writeNowRequest } from '@/pages/site/_components/pipeline/WriteNowDialog';

// CR23 (techand.ai, 2026-11-23): the CRM ladder's main page said "Improves an existing page" (/dynamics-365-crm-uae) while its "Write now"
// sent existingPageUrl '' (climb.tsx:166), so the engine wrote a second page for the search. All three buttons (Write now, Write it anyway,
// Write it again) now send the page the panel names; "Write a separate page instead" says why two pages compete and is acknowledged.

const T = 'https://www.techand.ai';
const site = { id: 'site-1', domain: 'techand.ai', country: 'United Arab Emirates', tone: 'Professional and direct', goal: 'leads' } as Parameters<typeof writeNowRequest>[1];
const ladder = { id: 'lad_mw0goinsniv1', head: 'crm service provider' };
const main = (o: Partial<LadderPage> = {}): LadderPage =>
  ({
    keyword: 'crm service provider', rung: 4, pageNo: 5, pageType: 'Service Page', state: 'planned', targetUrl: `${T}/dynamics-365-crm-uae`, publishedUrl: '',
    position: null, previousPosition: null, bestPosition: null, history: [], writtenAt: null, publishedAt: null, runId: null, reportId: null, volume: null, kd: null,
    supporting: [], action: 'improve', existingPageUrl: `${T}/dynamics-365-crm-uae`, why: 'your page /dynamics-365-crm-uae already answers this search', ...o,
  }) as LadderPage;

describe('the ladder page panel\'s buttons send the page they name', () => {
  it.each([['planned', 'Write now'], ['stopped', 'Write it anyway'], ['failed', 'Write it again']] as const)('%s (%s) improves /dynamics-365-crm-uae', (state) => {
    const body = writeNowRequest(climbWriteItem(main({ state }), ladder), site);
    expect(body.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
    expect(body.ladder).toEqual({ id: 'lad_mw0goinsniv1', rung: 4, head: 'crm service provider', pageNo: 5 });
    expect('pageChoice' in body).toBe(false);
  });

  it('a new page sends none', () => {
    const body = writeNowRequest(climbWriteItem(main({ action: 'new', existingPageUrl: '' }), ladder), site);
    expect(body.existingPageUrl).toBe('');
  });

  it('"Write a separate page instead": no page to improve, the choice and its acknowledgement', () => {
    const body = writeNowRequest(climbWriteItem(main(), ladder, 'new'), site) as Record<string, unknown>;
    expect(body.existingPageUrl).toBe('');
    expect(body.pageChoice).toBe('new');
    expect(body.acknowledge).toEqual([pageNewInsteadId('crm service provider', `${T}/dynamics-365-crm-uae`)]);
  });
});
