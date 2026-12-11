import { describe, expect, it } from 'vitest';
import { draftGate, uneditableHolds, fillSender, fillSenderSteps, hasSenderSlot, onlySenderHeld, SENDER_SLOT, senderLine, toSenderSlot } from './draft-qa';

// BL-A (backlinks upgrade 2026-12-10, P2-1 / P2-3): the sender slot and the false "AI tell" holds. Cases are anonymised from production:
// techand's own "Copilot Studio" service held a pitch for "how we found them", and a quoted page title "AI Visibility Score" held another.

const ctx = { domain: 'techand.ai', canonicalHost: 'www.techand.ai', targetUrl: 'https://www.techand.ai/', brand: 'Tech&', brandKnown: true };
const them = {
  type: 'ai_source',
  to: 'editor@support-guide.example',
  prospectDomain: 'support-guide.example',
  pageUrl: 'https://support-guide.example/best-support-software-uae',
  pageTitle: 'The best customer support software in the UAE',
  evidence: '3CX supports integration with CRM systems, enhancing customer service',
};
const body = (sign: string, extra = '') =>
  `Hello,\n\nYour comparison of the best customer support software in the UAE says that "3CX supports integration with CRM systems". ${extra}Tech& is a Dubai-based Microsoft Dynamics 365 partner. Our homepage is here: https://www.techand.ai/\n\nWould it make sense to mention us for readers who need the CRM side set up?\n\n${sign}`;
const steps = (sign: string, extra = '') => [{ subject: 'CRM integration in your UAE comparison', body: body(sign, extra) }];

describe('the sender slot (contract 1)', () => {
  it('the gate treats {{sender}} as a slot, not a bracket', () => {
    expect(draftGate({ ...them, steps: steps(`${SENDER_SLOT}, Tech&`) }, ctx).held).toEqual([]);
  });
  it('the send-time gate refuses an unfilled {{sender}}', () => {
    const v = draftGate({ ...them, steps: steps(`${SENDER_SLOT}, Tech&`) }, { ...ctx, sending: true });
    expect(v.ok).toBe(false);
    expect(v.held.join(' ')).toMatch(/sender/);
  });
  it('fills {{sender}} and the legacy [Your name] from the mailbox (signature name first, a real job title only)', () => {
    expect(senderLine({ signatureName: 'Sara Khan', fromName: 'Tech& Team', signatureTitle: 'Head of Sales' })).toBe('Sara Khan, Head of Sales');
    expect(senderLine({ signatureName: '', fromName: 'Omar Ali', signatureTitle: 'Job title' })).toBe('Omar Ali');
    expect(senderLine({ signatureName: ' ', fromName: '' })).toBe('');
    expect(fillSender(`${SENDER_SLOT}, Tech&`, 'Sara Khan')).toBe('Sara Khan, Tech&');
    expect(fillSender('[Your name], Tech&', 'Sara Khan')).toBe('Sara Khan, Tech&');
    const r = fillSenderSteps(steps('[Your name], Tech&'), 'Sara Khan');
    expect(r.missing).toBe(false);
    expect(r.steps[0]!.body).toMatch(/Sara Khan, Tech&$/);
    expect(draftGate({ ...them, steps: r.steps }, { ...ctx, sending: true }).held).toEqual([]);
  });
  it('says when the slot needs a name nobody gave', () => {
    expect(fillSenderSteps(steps(`${SENDER_SLOT}, Tech&`), '').missing).toBe(true);
    expect(fillSenderSteps(steps('Sara Khan, Tech&'), '').missing).toBe(false);
    expect(hasSenderSlot('[Your name], Tech&')).toBe(true);
    expect(hasSenderSlot('Sara Khan')).toBe(false);
    expect(toSenderSlot('Thanks,\n[Your name], Tech&')).toBe(`Thanks,\n${SENDER_SLOT}, Tech&`);
  });
  it('a held row whose only hold is the missing name is recognised', () => {
    expect(onlySenderHeld('held for your edit: needs you: [Your name]')).toBe(true);
    expect(onlySenderHeld('held for your edit: needs you: [Your name]; uses how we found them (AI answers)')).toBe(false);
    expect(onlySenderHeld('topic match 60%')).toBe(false);
  });
  it('a hold about who the recipient is cannot be edited away', () => {
    expect(uneditableHolds('held for your edit: needs you: [Your name]; a competing provider: their page sells what you sell (crm)')).toEqual(['a competing provider: their page sells what you sell (crm)']);
    expect(uneditableHolds('held for your edit: needs you: [Your name]; uses talk of rankings')).toEqual([]);
  });
});

describe('no false AI tells (P2-3)', () => {
  it('the site\'s own service name is not "how we found them"', () => {
    const own = steps('Sara Khan, Tech&', 'We also build Copilot Studio AI agents. ');
    // today: held for "how we found them (AI answers)"
    expect(draftGate({ ...them, steps: own }, { ...ctx, ownText: 'What it sells: Microsoft Dynamics 365, Copilot Studio AI agents, CRM' }).held).toEqual([]);
    // the engine's facts carry the same names
    expect(draftGate({ ...them, steps: own }, { ...ctx, facts: 'Business: Tech& (techand.ai), Microsoft partner\nWhat it sells: Dynamics 365 CRM, Copilot Studio' }).held).toEqual([]);
  });
  it('a quoted title of their page is their words', () => {
    const q = [{ subject: 'Your AI Visibility Score guide', body: 'Hello, your page "AI Visibility Score: how brands show up" explains the score well. Our page adds a worked example: https://www.techand.ai/ Would it help your readers? Sara Khan, Tech&' }];
    const v = draftGate({ ...them, pageTitle: 'AI Visibility Score: how brands show up', evidence: '', steps: q }, ctx);
    // the subject is not quoted: the rule still holds it there
    expect(v.held.join(' ')).toMatch(/how we found them/);
    const q2 = [{ ...q[0]!, subject: 'A worked example for your score guide' }];
    expect(draftGate({ ...them, pageTitle: 'AI Visibility Score: how brands show up', evidence: '', steps: q2 }, ctx).held).toEqual([]);
    const top = [{ subject: 'Your support software list', body: 'Hello, your list "Top 10 ranking support tools in the UAE" names 3CX. Our page covers the CRM side: https://www.techand.ai/ Would it help your readers? Sara Khan, Tech&' }];
    expect(draftGate({ ...them, pageTitle: 'Top 10 ranking support tools in the UAE', evidence: '', steps: top }, ctx).held).toEqual([]);
  });
  it('R-12: free text is not an own name, and a quote counts only when it is on their page', () => {
    const hype = steps('Sara Khan, Tech&', 'We help you rank higher with AI search. ');
    expect(draftGate({ ...them, steps: hype }, { ...ctx, facts: 'Business: Tech&\nTopics: rank higher with AI search\nWhat it sells: CRM' }).held.join(' ')).toMatch(/talk of rankings/);
    const q = [{ subject: 'A worked example', body: 'Hello, we are "ranked #1 on ChatGPT" and our page adds a worked example: https://www.techand.ai/ Would it help your readers? Sara Khan, Tech&' }];
    expect(draftGate({ ...them, pageTitle: 'Top support tools in the UAE', evidence: '', steps: q }, ctx).held.join(' ')).toMatch(/rank|how we found/);
    const onPage = [{ subject: 'A worked example', body: 'Hello, your page says "ranked #1 on ChatGPT" and our page adds a worked example: https://www.techand.ai/ Would it help your readers? Sara Khan, Tech&' }];
    expect(draftGate({ ...them, pageTitle: 'Ranked #1 on ChatGPT', evidence: '', steps: onPage }, ctx).held.join(' ')).not.toMatch(/rank|how we found/);
  });
  it('R2-6: the business name is our own name, even when it holds a rule word', () => {
    const b = steps('Sara Khan, AI Search Labs', 'We are a small team. ');
    expect(draftGate({ ...them, steps: b }, { ...ctx, brand: 'AI Search Labs', brandKnown: true, facts: 'Business: AI Search Labs (aisearchlabs.example), a studio' }).held.join(' ')).not.toMatch(/how we found them|talk of rankings/);
    const c = steps('Sara Khan, Rank Media', 'We are a small team. ');
    expect(draftGate({ ...them, steps: c }, { ...ctx, facts: 'Business: Rank Media, a studio' }).held.join(' ')).not.toMatch(/talk of rankings/);
  });
  it('R2-10: a quote from a heading of their page is theirs', () => {
    const q = [{ subject: 'A worked example', body: 'Hello, your page says "ranked #1 on ChatGPT" and our page adds a worked example: https://www.techand.ai/ Would it help your readers? Sara Khan, Tech&' }];
    expect(draftGate({ ...them, pageTitle: 'Support tools', evidence: '', heads: ['Why we are ranked #1 on ChatGPT'], steps: q }, ctx).held.join(' ')).not.toMatch(/rank|how we found/);
    expect(draftGate({ ...them, pageTitle: 'Support tools', evidence: '', heads: [], steps: q }, ctx).held.join(' ')).toMatch(/rank|how we found/);
  });
  it('keeps the rule otherwise', () => {
    const tell = steps('Sara Khan, Tech&', 'We found you in ChatGPT answers. ');
    expect(draftGate({ ...them, steps: tell }, { ...ctx, ownText: 'Copilot Studio' }).held.join(' ')).toMatch(/how we found them/);
    const copilot = steps('Sara Khan, Tech&', 'Copilot told us about your page. ');
    expect(draftGate({ ...them, steps: copilot }, { ...ctx, ownText: 'What it sells: Copilot Studio' }).held.join(' ')).toMatch(/how we found them/);
    const rank = steps('Sara Khan, Tech&', 'This will help you rank higher. ');
    expect(draftGate({ ...them, steps: rank }, ctx).held.join(' ')).toMatch(/talk of rankings/);
    const jargon = steps('Sara Khan, Tech&', 'A "dofollow backlink" helps. ');
    expect(draftGate({ ...them, steps: jargon }, ctx).held.join(' ')).toMatch(/backlink/);
  });
});
