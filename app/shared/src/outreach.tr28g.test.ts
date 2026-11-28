import { describe, expect, it } from 'vitest';
import { mailText, prospectDraft, RAW_ENTITY } from './outreach';

// TR28-G [H15] (tester report 2026-11-28, techand.ai): the stored link text of three pitches (rows 267, 269, 351) is the page's raw <title>
describe('TR28-G H15: outreach text is plain text', () => {
  const stored = 'Is Microsoft Dynamics 365 an ERP System? UAE Buyer&#x27;s Guide';
  it('decodes the stored link text of the production pitch', () => {
    expect(mailText(stored)).toBe("Is Microsoft Dynamics 365 an ERP System? UAE Buyer's Guide");
    expect(RAW_ENTITY.test(mailText(stored))).toBe(false);
  });
  it('named, decimal and hex entities, one pass, line breaks kept', () => {
    expect(mailText('Buyer&apos;s &amp; seller&#39;s\n\nGet 500 free credits &rarr; sign up')).toBe("Buyer's & seller's\n\nGet 500 free credits -> sign up");
    expect(mailText('&amp;#39;')).toBe('&#39;');   // never a double decode
    expect(mailText('R&D; stays')).toBe('R&D; stays');   // an unknown name is left alone
  });
  it('a prospect draft is offered decoded', () => {
    expect(prospectDraft({ outreach_subject: 'Your Buyer&#x27;s Guide', outreach_body: 'Hi,\n\nYour Buyer&#x27;s guide', drafted_at: '2026-11-27' })?.subject).toBe("Your Buyer's Guide");
  });
});
