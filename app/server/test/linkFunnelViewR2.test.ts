import { describe, expect, it } from 'vitest';
import { todoItemsOf, funnelPart } from '../src/services/linkFunnelView';

// R2-APP (R-14, R-18): the to-do reads the engine's own details first; an unread ledger is "not checked", never 0 live.
const row = (extra: Record<string, unknown> = {}) => ({ prospect_domain: 'dir.example', type: 'gap', status: 'todo', reason_code: 'gap_listing', page_url: '', contact_form_url: '', page_title: 'Top CRM firms', evidence: 'A list.', target_url: 'https://www.techand.ai/', ...extra }) as never;

describe('todoItemsOf', () => {
  it('uses checks_json.todo (url, steps, competitors, why_directory) first', () => {
    const [x] = todoItemsOf([row({ checks_json: JSON.stringify({ todo: { url: 'https://dir.example/top-crm', page: 'https://dir.example/top-crm', steps: ['Open it.', 'Press suggest.'], competitors: ['rival.example'], why_directory: 'It lists many providers.' } }) })]);
    expect(x!.url).toBe('https://dir.example/top-crm');
    expect(x!.steps).toEqual(['Open it.', 'Press suggest.']);
    expect(x!.why).toContain('It lists many providers.');
    expect(x!.why).toContain('rival.example');
  });
  it('falls back to today\'s rule without details or with broken JSON', () => {
    for (const checks_json of ['', '{bad', '{}']) {
      const [x] = todoItemsOf([row({ checks_json })]);
      expect(x!.url).toBe('https://dir.example');
      expect(x!.steps.length).toBeGreaterThan(2);
      expect(x!.why).toBe('A list.');
    }
  });
});

describe('funnelPart', () => {
  it('says live is not checked when the ledger could not be read', () => {
    expect(funnelPart([], [], [], null, { ok: true, why: '' }).funnel.liveChecked).toBe(false);
    expect(funnelPart([], [], [], [], { ok: true, why: '' }).funnel.liveChecked).toBe(true);
  });
});
