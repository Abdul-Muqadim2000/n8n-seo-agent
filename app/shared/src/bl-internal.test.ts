import { describe, expect, it } from 'vitest';
import {
  BL_INTERNAL_MIN_FOUND,
  backlinkedCountText,
  backlinkedPagesOf,
  backlinkedPagesOfSnapshots,
  blInternalPath,
  blInternalRecId,
  blInternalTaskKey,
} from './bl-internal';
import { blInternalPairsOf, deriveSiteTasks, SITE_TASK_KINDS, siteTaskKindOfKey, siteTaskPayload, type SiteTaskInputs, type StoredSiteTask } from './site-tasks';
import { recRuleFor } from './recommendation-rules';
import { guideForRecommendation } from './guides';
import { ruleScoreFor } from './queue';

// R3-P3 (backlinks spec item 1): the pages other websites link to, the links to add from them to the pages that sell (the engine's
// v5/code/_bl_internal.js), the site task `bl_internal:<path>` and the card `bl:internal:<path>` (invented site: linkworks-demo.com).

const engineInternal = {
  at: '2026-12-08T07:30:00.000Z',
  pages: [
    {
      url: 'https://linkworks-demo.com/blog/erp-guide',
      path: '/blog/erp-guide',
      title: 'ERP guide | Linkworks',
      domains: 4,
      dofollow: 3,
      refs: 5,
      links: [
        { target: 'https://linkworks-demo.com/services/erp-implementation', target_title: 'ERP implementation | Linkworks', anchor: 'ERP implementation', sentence: 'If you need help with this, see our page on ERP implementation.' },
        { target: 'https://linkworks-demo.com/services/crm', target_title: 'CRM services', anchor: 'CRM services', sentence: 'Want this done for you? See CRM services.' },
        { target: 'https://linkworks-demo.com/pricing', target_title: 'Pricing', anchor: 'Pricing', sentence: 'To see how we can help, read about Pricing.' },
      ],
    },
    { url: 'https://linkworks-demo.com/', path: '/', title: 'Home', domains: 9, dofollow: 9, links: [{ target: 'https://linkworks-demo.com/services/crm', anchor: 'CRM', sentence: 'x' }] },
    { url: 'https://linkworks-demo.com/blog/no-links', path: '/blog/no-links', title: 'No links', domains: 2, dofollow: 0, links: [] },
  ],
};

const inputs = (blInternal: SiteTaskInputs['blInternal']): SiteTaskInputs => ({ domain: 'linkworks-demo.com', indexnow: null, access: null, reclaim: null, blInternal });
const row = (key: string, payload: Record<string, unknown>, o: Partial<StoredSiteTask> = {}): StoredSiteTask => ({ key, kind: 'bl_internal', payload, lastCheck: null, doneAt: null, skippedAt: null, skippedBy: null, createdAt: '2026-12-01T00:00:00.000Z', ...o });

describe('R3-P3 bl-internal: keys and the engine reading', () => {
  it('keys a page by its lower-case path without a trailing slash, query or fragment', () => {
    expect(blInternalPath('https://www.Linkworks-Demo.com/Blog/ERP-Guide/?utm=1#top')).toBe('/blog/erp-guide');
    expect(blInternalTaskKey('https://linkworks-demo.com/blog/erp-guide/')).toBe('bl_internal:/blog/erp-guide');
    expect(blInternalRecId('https://linkworks-demo.com/blog/erp-guide')).toBe('bl:internal:/blog/erp-guide');
    expect(BL_INTERNAL_MIN_FOUND).toBe(1);
  });
  it('reads the engine snake_case, leaves the home page and pages nobody links to out', () => {
    const r = backlinkedPagesOf(engineInternal)!;
    expect(r.at).toBe(engineInternal.at);
    expect(r.pages.map((p) => p.path)).toEqual(['/blog/erp-guide', '/blog/no-links']);
    expect(r.pages[0]!.links[0]).toEqual({ target: 'https://linkworks-demo.com/services/erp-implementation', targetTitle: 'ERP implementation | Linkworks', anchor: 'ERP implementation', sentence: 'If you need help with this, see our page on ERP implementation.' });
    expect(backlinkedPagesOf(null)).toBeNull();
  });
  it('takes the newest snapshot that carries suggestions (a run without them leaves the one before standing)', () => {
    const snaps = [{ values_json: JSON.stringify({ internal: engineInternal }) }, { values_json: JSON.stringify({ internal: null, wins: [] }) }, { values_json: 'not json' }];
    expect(backlinkedPagesOfSnapshots(snaps)?.pages[0]?.path).toBe('/blog/erp-guide');
    expect(backlinkedPagesOfSnapshots([{ values_json: '{}' }])).toBeNull();
  });
  it('says the count in plain words, dofollow named as dofollow', () => {
    expect(backlinkedCountText({ domains: 4, dofollow: 3 })).toBe('4 websites link here (3 dofollow)');
    expect(backlinkedCountText({ domains: 1, dofollow: 0 })).toBe('1 website links here');
  });
});

describe('R3-P3 site task bl_internal', () => {
  const reading = backlinkedPagesOf(engineInternal)!;
  it('is a known kind and a key no other kind makes', () => {
    expect(SITE_TASK_KINDS).toContain('bl_internal');
    expect(siteTaskKindOfKey('bl_internal:/blog/erp-guide')).toBe('bl_internal');
    expect(siteTaskKindOfKey('bl_internal:')).toBeNull();
  });
  it('one step per listed page with links, to do, with each link and its sentence to copy', () => {
    const tasks = deriveSiteTasks(inputs(reading), []);
    const t = tasks.filter((x) => x.kind === 'bl_internal');
    expect(t.map((x) => x.key)).toEqual(['bl_internal:/blog/erp-guide']);
    expect(t[0]!.state).toBe('todo');
    expect(t[0]!.title).toBe('Add links from /blog/erp-guide to the pages that sell');
    expect(t[0]!.detail).toContain('4 websites link here (3 dofollow)');
    expect(t[0]!.detail).toContain('at least one of them');
    expect(t[0]!.values).toContainEqual({ label: 'Link "ERP implementation" to', value: 'https://linkworks-demo.com/services/erp-implementation' });
    expect(t[0]!.values).toContainEqual({ label: 'A sentence to add', value: 'Want this done for you? See CRM services.' });
    expect(t[0]!.guide).toBe('index-add-internal-links');
    expect(`${t[0]!.title} ${t[0]!.detail} ${t[0]!.values.map((v) => v.label + v.value).join(' ')}`).not.toMatch(/[—–“”‘’…]|\.\.\./);
  });
  it('the payload holds the pairs the shared links check reads', () => {
    const p = siteTaskPayload(inputs(reading), [], 'bl_internal:/blog/erp-guide')!;
    expect(p.kind).toBe('bl_internal');
    expect(blInternalPairsOf(p.payload).map((x) => [x.source, x.target])).toEqual([
      ['https://linkworks-demo.com/blog/erp-guide', 'https://linkworks-demo.com/services/erp-implementation'],
      ['https://linkworks-demo.com/blog/erp-guide', 'https://linkworks-demo.com/services/crm'],
      ['https://linkworks-demo.com/blog/erp-guide', 'https://linkworks-demo.com/pricing'],
    ]);
  });
  it('keeps the links as first listed while the counts follow the newest reading', () => {
    const first = siteTaskPayload(inputs(reading), [], 'bl_internal:/blog/erp-guide')!.payload;
    const next = backlinkedPagesOf({ ...engineInternal, at: '2026-12-15T07:30:00.000Z', pages: [{ ...engineInternal.pages[0], domains: 6, links: [engineInternal.pages[0]!.links[2]] }] })!;
    const p = siteTaskPayload(inputs(next), [row('bl_internal:/blog/erp-guide', first)], 'bl_internal:/blog/erp-guide')!.payload;
    expect(blInternalPairsOf(p)).toHaveLength(3);
    expect(p.domains).toBe(6);
  });
  it('our own check decides: a found link makes it done', () => {
    const payload = siteTaskPayload(inputs(reading), [], 'bl_internal:/blog/erp-guide')!.payload;
    const at = '2026-12-09T00:00:00.000Z';
    const t = deriveSiteTasks(inputs(reading), [row('bl_internal:/blog/erp-guide', payload, { lastCheck: { at, ok: true, by: 'you', message: 'We found 1 of the 3 suggested links on /blog/erp-guide.' }, doneAt: at })]).find((x) => x.key === 'bl_internal:/blog/erp-guide')!;
    expect(t.state).toBe('done');
    expect(t.detail).toContain('links to the pages that sell');
  });
  it('a stored step the newest reading no longer lists closes as not needed (unless already done)', () => {
    const payload = siteTaskPayload(inputs(reading), [], 'bl_internal:/blog/erp-guide')!.payload;
    const t = deriveSiteTasks(inputs({ at: '2026-12-15T07:30:00.000Z', pages: [] }), [row('bl_internal:/blog/erp-guide', payload)]).find((x) => x.key === 'bl_internal:/blog/erp-guide')!;
    expect(t.state).toBe('done');
    expect(t.notNeeded).toBe(true);
    // not read: the stored step keeps its state
    expect(deriveSiteTasks(inputs(null), [row('bl_internal:/blog/erp-guide', payload)]).find((x) => x.key === 'bl_internal:/blog/erp-guide')!.state).toBe('todo');
  });
  it('the card rule: checked by the site task, with the internal links guide and a rule score', () => {
    expect(recRuleFor('bl:internal:/blog/erp-guide')?.check).toBeTruthy();
    expect(recRuleFor('bl:internal:/blog/erp-guide')?.source).toBe('the backlink check');
    expect(guideForRecommendation('bl:internal:/blog/erp-guide')).toBe('index-add-internal-links');
    expect(ruleScoreFor('bl:internal:/blog/erp-guide')?.impact).toBeGreaterThan(0);
  });
});
