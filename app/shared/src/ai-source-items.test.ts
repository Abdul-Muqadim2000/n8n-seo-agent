import { describe, expect, it } from 'vitest';
import { aiItemHosts, aiPlaceTarget, aiSourceItemGate, type AiSourceGateContext } from './ai-source-items';
import { issueKeyOf, recHostOf, recRuleFor } from './recommendation-rules';
import type { Recommendation } from './data';

// CR26-R (client report 2026-11-26, devaicon.com "Issues-3", I4 from the screenshots): "Get featured on brainboxautomations.com / lumay.ai /
// rixdigi.com / rulebook.centralbank.ae" (devaicon) and "Get featured on azdan.com / microsoft.com / learn.microsoft.com" (techand) were open
// recommendations on 2026-11-26 (d/open_recs.txt). The items stored before the fix must not reach a card either: these are those items, with
// the pages AI cited (the AI visibility rows of 20 Nov and 26 Nov).

const DEV_SOURCES = [
  { domain: 'rulebook.centralbank.ae', urls: [{ u: 'https://rulebook.centralbank.ae/en/entiresection/6963', t: 'Entire Section' }] },
  { domain: 'brainboxautomations.com', urls: [{ u: 'https://brainboxautomations.com/blogs/top-ai-automation-companies-uae', t: 'Top AI Automation Companies in the UAE (2026) | BrainBox' }] },
  { domain: 'lumay.ai', urls: [{ u: 'https://lumay.ai/blogs/best-ai-agent-development-companies-uae', t: '10 Best AI Agent Development Companies in the UAE (2026) | LuMay' }] },
  { domain: 'rixdigi.com', urls: [{ u: 'https://rixdigi.com/blog-post/top-ai-agent-development-companies-uae', t: 'AI Development Companies in Dubai & UAE (2026) - RixDigi' }] },
  { domain: 'u.ae', urls: [{ u: 'https://u.ae/en/about-the-uae/digital-uae/data/data-protection-laws', t: 'Data protection laws | The Official Platform of the UAE Government' }] },
  { domain: 'ai.gov.ae', urls: [{ u: 'https://ai.gov.ae/strategy/', t: 'Strategy' }] },
  { domain: 'buyer-notes.example', urls: [{ u: 'https://buyer-notes.example/how-to-choose-an-ai-automation-partner', t: 'How to choose an AI automation partner: a buyer checklist' }] },
];
const DEV: AiSourceGateContext = {
  domain: 'devaicon.com',
  services: ['Open edX Services', 'Custom AI Solutions', 'AI Automation', 'Custom Software Development', 'Artificial Intelligence & Machine Learning'],
  topics: ['agentic ai development in uae', 'ai automation services dubai'],
  linkBuilderOn: false,
  sources: DEV_SOURCES,
};
const TECH: AiSourceGateContext = {
  domain: 'techand.ai',
  services: ['Dynamics 365 Business Central', 'Dynamics 365 Finance & Operations', 'Dynamics 365 Sales & CRM', 'UAE e-invoicing (Peppol)'],
  topics: ['dynamics 365 partner uae', 'ms 365 erp'],
  linkBuilderOn: false,
  sources: [
    { domain: 'microsoft.com', urls: [{ u: 'https://microsoft.com/en-us/dynamics-365/products/business-central', t: 'Official website' }] },
    { domain: 'learn.microsoft.com', urls: [{ u: 'https://learn.microsoft.com/en-us/dynamics365/business-central/m365-integration-overview', t: 'Microsoft 365 integration documentation' }] },
    { domain: 'azdan.com', urls: [{ u: 'https://azdan.com/blog/20-microsoft-dynamics-partners-gcc', t: '20 Microsoft Dynamics Partners in the GCC - Azdan' }] },
    { domain: 'coralme.com', urls: [{ u: 'https://coralme.com/cloud-erp-vs-on-premise-erp-in-uae/', t: 'Cloud ERP Vs On Premise ERP | The Ultimate UAE 2026 Guide' }] },
    { domain: 'tax.gov.ae', urls: [{ u: 'https://tax.gov.ae/en/taxes/Vat/uae.einvoicing.aspx', t: 'Federal Tax Authority' }] },
    { domain: 'mof.gov.ae', urls: [{ u: 'https://mof.gov.ae/en/einvoicing/accredited-service-providers/', t: 'List of accredited e-invoicing service providers' }] },
  ],
};
const pr = (host: string) => ({ type: 'pr', action: `Get featured on ${host}` });

describe('the stored items of 26 Nov never reach a card', () => {
  it.each(['brainboxautomations.com', 'lumay.ai', 'rixdigi.com', 'rulebook.centralbank.ae'])('devaicon: Get featured on %s', (h) => {
    expect(aiSourceItemGate(pr(h), DEV).keep).toBe(false);
  });
  it.each(['azdan.com', 'microsoft.com', 'learn.microsoft.com'])('techand: Get featured on %s', (h) => {
    expect(aiSourceItemGate(pr(h), TECH).keep).toBe(false);
  });
  it('"Be listed on u.ae, ai.gov.ae" (policy pages) is dropped; "Be listed on tax.gov.ae, mof.gov.ae" keeps the official list only', () => {
    expect(aiSourceItemGate({ type: 'official', action: 'Be listed on u.ae, ai.gov.ae' }, DEV).keep).toBe(false);
    const t = aiSourceItemGate({ type: 'official', action: 'Be listed on tax.gov.ae, mof.gov.ae' }, TECH);
    expect(t).toMatchObject({ keep: true, title: 'Be listed on mof.gov.ae' });
  });
  it('with the Link Builder on (both sites), no featured / comment / listing item at all: the Link Builder alone pitches', () => {
    expect(aiSourceItemGate(pr('buyer-notes.example'), { ...DEV, linkBuilderOn: true }).keep).toBe(false);
    expect(aiSourceItemGate({ type: 'media', action: 'Pitch an expert comment to gulfnews.com' }, { ...DEV, linkBuilderOn: true }).keep).toBe(false);
  });
  it('a site the Link Builder read and left out is never a card (protechnology.ae, a competitor)', () => {
    expect(aiSourceItemGate(pr('protechnology.ae'), { ...DEV, refused: { 'protechnology.ae': 'competitor' } }).keep).toBe(false);
  });
  it('a business AI names (one answer is enough) is never a card', () => {
    expect(aiSourceItemGate(pr('buyer-notes.example'), { ...DEV, named: ['buyer-notes.example'] }).keep).toBe(false);
  });
});

describe('the real places stay, with the right button', () => {
  it('an editorial page on a site that sells nothing of yours stays; the button opens the pitch when the Link Builder wrote one', () => {
    expect(aiSourceItemGate(pr('buyer-notes.example'), DEV)).toMatchObject({ keep: true, action: { page: 'ai' } });
    expect(aiSourceItemGate(pr('buyer-notes.example'), { ...DEV, pitched: ['buyer-notes.example'] })).toMatchObject({ keep: true, action: { label: 'See the pitch', page: 'links' } });
    expect(aiSourceItemGate(pr('coralme.com'), TECH).keep).toBe(true);
  });
  it('other AI items (content, publish, platform, fanout) pass untouched', () => {
    for (const type of ['content', 'publish', 'platform', 'fanout', 'citable', 'entity']) expect(aiSourceItemGate({ type, action: 'x' }, DEV).keep).toBe(true);
  });
  it('the place rule is the engine kit: a regulator page is an authority, a directory is a listing', () => {
    expect(aiPlaceTarget('rulebook.centralbank.ae', DEV).code).toBe('authority');
    expect(aiPlaceTarget('clutch.co', DEV).as).toBe('listed');
  });
  it('hosts are read from the action text', () => {
    expect(aiItemHosts('Get featured on rixdigi.com')).toEqual(['rixdigi.com']);
    expect(aiItemHosts('Be listed on u.ae, ai.gov.ae')).toEqual(['u.ae', 'ai.gov.ae']);
    expect(aiItemHosts('Pitch an expert comment to www.gulfnews.com')).toEqual(['gulfnews.com']);
  });
});

describe('one rule per kind of AI item', () => {
  const rec = (id: string): Recommendation => ({ id, category: 'ai', priority: 'medium', title: 't', detail: 'd' });
  it('a pitch item reads as a pitch, checked by the pitches; a content item keeps the answer-page rule', () => {
    expect(recRuleFor('engine:ai_visibility:pr:get featured on rixdigi.com')).toMatchObject({ how: { guide: 'link-pitches' }, check: { kind: 'pitches' } });
    expect(recRuleFor('engine:ai_visibility:directory:get listed (with reviews) on clutch.co')?.how.guide).toBe('ai-rank-directory-profile');
    expect(recRuleFor('engine:ai_visibility:official:be listed on mof.gov.ae')?.why).toMatch(/official list/);
    expect(recRuleFor('engine:ai_visibility:platform:publish where ai looks: reddit.com')?.kpi).toBe(true);
    expect(recRuleFor('engine:ai_visibility:content:erp')?.how.guide).toBe('ai-answer-page');
    expect(recRuleFor('engine:ai_visibility:pr:x')?.why).not.toMatch(/question/);
  });
  it('a pitch card is keyed by its site (one card with a lost link from it), never as an AI question', () => {
    expect(issueKeyOf(rec('engine:ai_visibility:pr:get featured on rixdigi.com'))).toBe('link:rixdigi.com');
    expect(issueKeyOf(rec('bl:lost:rixdigi.com'))).toBe('link:rixdigi.com');
    expect(recHostOf('engine:ai_visibility:media:pitch an expert comment to www.gulfnews.com')).toBe('gulfnews.com');
  });
});
