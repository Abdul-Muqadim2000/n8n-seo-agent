import { describe, expect, it } from 'vitest';
import { draftGate, editedByPerson, EDITED_BY_YOU, refillSender, SENDER_SLOT, templateTokens } from './draft-qa';

// FX-A (independent review 2026-12-10, R-7 / R-11 / R-6): template tokens nobody fills, the Approve dialog's mailbox switch, the edited mark.

const ctx = { domain: 'queue.test', targetUrl: 'https://queue.test/crm-services' };
const them = { type: 'resource', to: 'editor@list.example', prospectDomain: 'list.example', pageUrl: 'https://list.example/crm-tools', pageTitle: 'CRM tools for support teams' };
const mail = (hello: string, sign = 'Sara Khan') => [{ subject: 'Your CRM tools list', body: `${hello}, I read "CRM tools for support teams" on your site. Our page https://queue.test/crm-services covers the CRM side. Would you consider adding it?\n\n${sign}, Queue Co` }];

describe('a template token other than the sender slot is held (R-7)', () => {
  it('"{{first_name}}" and "{{ company }}" are held, in a draft and at send time', () => {
    for (const sending of [false, true]) {
      const v = draftGate({ ...them, steps: mail('Hi {{first_name}}') }, { ...ctx, sending });
      expect(v.ok).toBe(false);
      expect(v.held.join(' ')).toMatch(/\{\{first_name\}\}/);
    }
    expect(draftGate({ ...them, steps: mail('Hello', '{{ company }}') }, ctx).held.join(' ')).toMatch(/company/);
  });
  it('the sender slot alone is not a token: allowed in a draft, held only at send time for its own reason', () => {
    expect(templateTokens(`Hi, ${SENDER_SLOT} and {{ sender }} here`)).toEqual([]);
    expect(draftGate({ ...them, steps: mail('Hello', SENDER_SLOT) }, ctx).ok).toBe(true);
    expect(draftGate({ ...them, steps: mail('Hello', SENDER_SLOT) }, { ...ctx, sending: true }).held.join(' ')).toMatch(/sender name is not filled/);
    expect(draftGate({ ...them, steps: mail('Hello') }, { ...ctx, sending: true }).ok).toBe(true);
  });
});

describe('switching mailbox re-signs the pitch (R-11)', () => {
  it('the first mailbox\'s name is replaced by the second\'s', () => {
    expect(refillSender('Thanks,\nSara Khan, Queue Co', 'Sara Khan', 'Omar Ali')).toBe('Thanks,\nOmar Ali, Queue Co');
  });
  it('a mailbox with no name leaves the slot (the send-time gate then refuses it); the slot is signed when a name comes back', () => {
    const slotted = refillSender('Sara Khan, Queue Co', 'Sara Khan', '');
    expect(slotted).toBe(`${SENDER_SLOT}, Queue Co`);
    expect(refillSender(slotted, '', 'Omar Ali')).toBe('Omar Ali, Queue Co');
  });
});

describe('a pitch a person edited is marked (R-6)', () => {
  it('the saved mark reads as edited; the engine\'s own reasons do not', () => {
    expect(editedByPerson(EDITED_BY_YOU)).toBe(true);
    expect(editedByPerson('edited by you: every check passes')).toBe(true);
    expect(editedByPerson('a resource page on CRM tools')).toBe(false);
    expect(editedByPerson('')).toBe(false);
  });
});
