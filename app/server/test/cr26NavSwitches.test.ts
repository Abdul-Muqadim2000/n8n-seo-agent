import { describe, expect, it } from 'vitest';
import type { MonitorsRow } from '@seo/shared';
import { monitorsFromRow } from '../src/services/data';
import { navSwitchesOf } from '../src/services/navSwitches';

// CR26 web fix round (REVIEW_WEB M6): the sidebar's "Off" marks read one small answer (GET .../data/switches) instead of the whole Website
// settings (five engine reads, ladder callbacks, the competitor list) on every page. The switches follow the settings page's own rule.
const row = (o: Record<string, unknown>) => ({ domain: 'devaicon.com', ...o }) as unknown as MonitorsRow;

describe('navSwitchesOf: the four switches, by the settings page\'s rule', () => {
  it('a website with no monitors row: nothing is off', () => {
    expect(navSwitchesOf(undefined)).toBeNull();
  });
  it('empty columns are on (the engine\'s defaults); an explicit false is off; index watch only when stored', () => {
    expect(navSwitchesOf(row({}))).toEqual({ aiVisibility: true, backlinks: true, linkBuilder: true });
    const off = row({ ai_visibility: false, backlinks: 'false', link_builder: false, index_watch: 'off' });
    const s = navSwitchesOf(off)!;
    const m = monitorsFromRow(off)!;
    expect(s).toEqual({ aiVisibility: m.aiVisibility, backlinks: m.backlinks, linkBuilder: m.linkBuilder, indexWatch: m.indexWatch });
    expect(s.linkBuilder).toBe(false);
    expect(s.aiVisibility).toBe(false);
  });
});
