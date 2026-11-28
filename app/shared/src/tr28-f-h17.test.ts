import { describe, expect, it } from 'vitest';
import { improveStateOf, indexPageOf } from './indexing';
import { deriveSiteTasks, type SiteTaskInputs } from './site-tasks';
import type { IndexPageRow } from './tables';
import { COPY, mergePairD, ORIG, row112, row126 } from './__fixtures__/tr28-f-redirects';

// TR28-F H17 (tester report 2026-11-28, client D): "Pipeline and Indexing give opposite redirect instructions for the same two pages;
// following both creates a redirect loop." Production 2026-11-28 (anonymised, domain renamed): the Pipeline's merge step (`indexing:merge`)
// asks to redirect /services/ai-app-development-companies-2 to /services/ai-app-development-companies, while Index coverage's row of the
// original (engine row 112, improved_to stored on 2026-11-23 before CR23 D12) says "Redirect this address to /services/ai-app-development-companies-2".
// Both readings are shown today. This file uses only what existed before the fix, so it fails on origin/main 2758eb0c and passes after.

const D = 'client-d.example';
const base: SiteTaskInputs = { domain: D, indexnow: null, access: null, reclaim: null };

/** Every "redirect A to B" the client is told, from the Pipeline's steps and from Index coverage's page notes. */
function adviceShown(rows: Partial<IndexPageRow>[]): { from: string; to: string; where: string }[] {
  const out: { from: string; to: string; where: string }[] = [];
  const merge = deriveSiteTasks({ ...base, merges: { pairs: [mergePairD] } }, []).find((t) => t.kind === 'index_merge');
  for (const p of merge?.pairs ?? []) out.push({ from: p.from, to: p.to, where: 'pipeline' });
  for (const r of rows) {
    const page = indexPageOf(r);
    const m = page.note.match(/Redirect this address to (\S+) with a permanent/);
    if (m) out.push({ from: page.url, to: `https://${D}${m[1]}`, where: 'indexing' });
  }
  return out;
}
const key = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');

describe('TR28-F H17: one redirect instruction per pair (client D, production rows of 2026-11-28)', () => {
  it('the Pipeline and Indexing never tell the client to redirect two pages into each other', () => {
    const shown = adviceShown([row112, row126]);
    expect(shown.some((a) => a.where === 'pipeline' && key(a.from) === key(COPY) && key(a.to) === key(ORIG))).toBe(true);
    const loops = shown.filter((a) => shown.some((b) => key(b.from) === key(a.to) && key(b.to) === key(a.from)));
    expect(loops).toEqual([]);
  });
  it('an improvement stored as live at a -2 copy of the page is never "moved" (redirect the page into its copy)', () => {
    expect(improveStateOf(row112)).toBe('');
    const page = indexPageOf(row112);
    expect(page.action).not.toBe('site_fix');
    expect(page.note).not.toMatch(/Redirect this address to \/services\/ai-app-development-companies-2/);
  });
});
