import { describe, expect, it } from 'vitest';
import { queueBands, queueOrder, scoreOf } from './queue';

// TR28-A (tester report 2026-11-28, H3): "the Overview's most urgent leaves out both High items" (the AI services website). The open To do
// items of production on 2026-11-28 (ids shortened, badge and score as stored): two High items with nothing measured to rank them (a draft
// to finish, old pages to redirect) sat in the unranked tail under every ranked Medium and Low, so the Overview's top 6 had no High.
const ranked = (value: number) => scoreOf({ impact: value * 2, confidence: 'measured', effort: 'hour', basis: 'x' });
const unranked = () => scoreOf({ impact: null, confidence: 'rule', effort: 'session', basis: '', reason: 'nothing measured for it yet' });
const D_TODO = [
  { id: 'rank:next:t8o8', priority: 'low', score: ranked(0.3) },
  { id: 'links:mailbox', priority: 'medium', score: ranked(0.8) },
  { id: 'tech:orphan pages', priority: 'medium', score: ranked(0.8) },
  { id: 'aiq:correct what ai says 1', priority: 'medium', score: ranked(0.4) },
  { id: 'aiq:correct what ai says 2', priority: 'medium', score: ranked(0.4) },
  { id: 'content:fix:open edx customization services', priority: 'high', score: unranked() },
  { id: 'settle:ai-app-development-companies', priority: 'low', score: unranked() },
  { id: 'settle:ai-development-companies', priority: 'low', score: unranked() },
  { id: 'settle:engagement-models', priority: 'low', score: unranked() },
  { id: 'ix:not_indexed', priority: 'medium', score: ranked(0.5) },
  { id: 'ix:merge', priority: 'high', score: unranked() },
];

describe('TR28A4 no High below a Medium or a Low', () => {
  it('the Overview\'s top 6 holds both High items, first', () => {
    const top6 = queueOrder(D_TODO).slice(0, 6);
    expect(top6.slice(0, 2).map((r) => r.id).sort()).toEqual(['content:fix:open edx customization services', 'ix:merge']);
    const order = queueOrder(D_TODO).map((r) => r.priority);
    expect(order.lastIndexOf('high')).toBeLessThan(order.indexOf('medium'));
  });

  it('the Recommendations page\'s bands keep every item once and put the High ones in the ranked band', () => {
    const bands = queueBands(D_TODO);
    expect(bands.flatMap((b) => b.items).length).toBe(D_TODO.length);
    expect(bands.find((b) => b.band === 'ranked')!.items.slice(0, 2).every((r) => r.priority === 'high')).toBe(true);
    expect(bands.find((b) => b.band === 'unranked')!.items.every((r) => r.priority !== 'high')).toBe(true);
  });
});
