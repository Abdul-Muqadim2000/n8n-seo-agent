import { describe, expect, it } from 'vitest';
import { foldRecFamilies, recFamilyKey, recFamilyNames, recRowsCount } from './index';

// CR26-W (client report 2026-11-26, I3): devaicon's To do list on 26 Nov held seven "Get featured on <site>" items at full size, one after
// the other. One family is one row: the first in full, the rest folded under it.

const r = (id: string, priority: 'high' | 'medium' | 'low' = 'low') => ({ id, priority });

describe('recFamilyKey', () => {
  it('a weekly report action groups by source and type, whatever its instance part (today: the title, after CR26-R: the host)', () => {
    expect(recFamilyKey('engine:ai_visibility:pr:get featured on rixdigi.com')).toBe('engine:ai_visibility:pr');
    expect(recFamilyKey('engine:ai_visibility:pr:lumay.ai')).toBe('engine:ai_visibility:pr');
    expect(recFamilyKey('engine:site_tracker:index:page:https://devaicon.com/x')).toBe('engine:site_tracker:index');
    expect(recFamilyKey('engine:rank_tracker:write_rung_2:ai development companies')).toBe('engine:rank_tracker:write_rung_2');
  });
  it('an area item with an instance groups by area and type', () => {
    expect(recFamilyKey('search:striking:erp dubai')).toBe('search:striking');
    expect(recFamilyKey('content:publish:ai app development')).toBe('content:publish');
    expect(recFamilyKey('bl:reclaim:https://x.com/old')).toBe('bl:reclaim');
    expect(recFamilyKey('rank:next:lad_mw28vc20jc4w')).toBe('rank:next');
  });
  it('setup steps, single items and audit findings are rows of their own', () => {
    for (const id of ['setup:gsc', 'links:mailbox', 'ai:indexnow', 'ix:merge', 'tech:missing-h1', 'tech:page:https://x.com/a', 'engine:ai_visibility', 'keyword:first', ''])
      expect(recFamilyKey(id), id).toBe('');
  });
});

describe('foldRecFamilies', () => {
  const todo = [
    r('links:mailbox', 'medium'),
    r('engine:rank_tracker:write_rung_2:ai development companies', 'medium'),
    ...['brainboxautomations.com', 'lumay.ai', 'rixdigi.com', 'rulebook.centralbank.ae'].map((h) => r(`engine:ai_visibility:pr:get featured on ${h}`)),
    r('tech:missing-h1', 'high'),
    r('engine:ai_visibility:pr:get featured on example.org'),
  ];
  it('devaicon: the four (then five) "Get featured" items become one row in the place of the first', () => {
    const rows = foldRecFamilies(todo);
    expect(rows.map((x) => x.lead.id)).toEqual(['links:mailbox', 'engine:rank_tracker:write_rung_2:ai development companies', 'engine:ai_visibility:pr:get featured on brainboxautomations.com', 'tech:missing-h1']);
    expect(rows[2].key).toBe('engine:ai_visibility:pr');
    expect(rows[2].more.map((x) => x.id.split(' on ')[1])).toEqual(['lumay.ai', 'rixdigi.com', 'rulebook.centralbank.ae', 'example.org']);
    expect(recRowsCount(rows)).toBe(todo.length);
  });
  it('a High item is never folded, even in a family', () => {
    const rows = foldRecFamilies([r('content:publish:a', 'high'), r('content:publish:b', 'high'), r('content:publish:c'), r('content:publish:d')]);
    expect(rows.map((x) => [x.lead.id, x.more.length])).toEqual([
      ['content:publish:a', 0],
      ['content:publish:b', 0],
      ['content:publish:c', 1],
    ]);
  });
  it('keeps the order and nothing is lost or repeated', () => {
    const rows = foldRecFamilies(todo);
    const ids = rows.flatMap((x) => [x.lead.id, ...x.more.map((m) => m.id)]);
    expect(new Set(ids).size).toBe(todo.length);
    expect(foldRecFamilies([])).toEqual([]);
  });
});

describe('recFamilyNames', () => {
  it('keeps only the words that tell the items apart', () => {
    expect(recFamilyNames(['Get featured on brainboxautomations.com', 'Get featured on lumay.ai', 'get featured on rixdigi.com'])).toEqual(['brainboxautomations.com', 'lumay.ai', 'rixdigi.com']);
    expect(recFamilyNames(['Improve your page for "a b"', 'Improve your page for "c"'])).toEqual(['"a b"', '"c"']);
  });
  it('titles with nothing in common, or one that would be left empty, stay whole', () => {
    expect(recFamilyNames(['Publish a', 'Fix b'])).toEqual(['Publish a', 'Fix b']);
    expect(recFamilyNames(['Get featured', 'Get featured on x.com'])).toEqual(['featured', 'featured on x.com']);
    expect(recFamilyNames(['One title'])).toEqual(['One title']);
  });
});
