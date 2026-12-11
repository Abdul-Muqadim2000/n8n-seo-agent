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
import { pageLinksTo } from './indexing';
import { isMainPlacement, linkPlacements, blInternalPageLabel } from './bl-internal';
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
  it('reads the engine snake_case, keeps the home page (a source since 2026-12-11)', () => {
    const r = backlinkedPagesOf(engineInternal)!;
    expect(r.at).toBe(engineInternal.at);
    expect(r.pages.map((p) => p.path)).toEqual(['/blog/erp-guide', '/', '/blog/no-links']);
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
    expect(t.map((x) => x.key)).toEqual(['bl_internal:/blog/erp-guide', 'bl_internal:/']);
    expect(t[0]!.state).toBe('todo');
    expect(t[0]!.title).toBe('Add links from /blog/erp-guide to the pages that sell');
    expect(t[0]!.detail).toContain('4 websites link here (3 dofollow)');
    expect(t[0]!.detail).toContain('at least one of them');
    expect(t[0]!.detail).toContain('A link in the menu, the header or the footer does not count.');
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

// R3-P3 home page as a source (orchestrator 2026-12-11): the home page is a source (never a target), and its step is done only by a link in the
// text of the page: a link in the menu, the header or the footer does not count (it would close the step on day one)
describe('R3-P3 home page as a source', () => {
  const HOME = {
    at: '2026-12-11T06:00:00.000Z',
    pages: [{ url: 'https://linkworks-demo.com/', path: '/', title: 'Linkworks | AI and software', domains: 4, dofollow: 3, links: [
      { target: 'https://linkworks-demo.com/services/ai-development', target_title: 'AI Development Services', anchor: 'AI Development Services', sentence: 'Want this done for you? See AI Development Services.' },
      { target: 'https://linkworks-demo.com/services/chatbot-development', target_title: 'Chatbot Development', anchor: 'Chatbot Development', sentence: 'If you need help with this, see our page on Chatbot Development.' },
      { target: 'https://linkworks-demo.com/services/cloud-migration', target_title: 'Cloud Migration Services', anchor: 'Cloud Migration Services', sentence: 'To see how we can help, read about Cloud Migration Services.' },
    ] }],
  };
  it('a home page with 4 linking sites is a step, keyed bl_internal:/, in words "your home page"', () => {
    const r = backlinkedPagesOf(HOME)!;
    expect(r.pages.map((p) => p.path)).toEqual(['/']);
    expect(siteTaskKindOfKey('bl_internal:/')).toBe('bl_internal');
    expect(blInternalPageLabel('https://linkworks-demo.com/')).toBe('your home page');
    const t = deriveSiteTasks(inputs(r), []).find((x) => x.key === 'bl_internal:/')!;
    expect(t.state).toBe('todo');
    expect(t.title).toBe('Add links from your home page to the pages that sell');
    expect(t.detail).toContain('4 websites link here (3 dofollow)');
    expect(t.detail).toContain('in the text of your home page');
    expect(blInternalPairsOf(siteTaskPayload(inputs(r), [], 'bl_internal:/')!.payload).map((x) => x.source)).toEqual(Array(3).fill('https://linkworks-demo.com/'));
  });
  const page = (nav: string, main: string, foot = '') =>
    `<html><body><header class="site-header"><nav class="main-menu">${nav}</nav></header><main><section class="hero"><p>We build AI products.</p>${main}</section></main><footer class="site-footer">${foot}</footer></body></html>`;
  const T = 'https://linkworks-demo.com/services/ai-development';
  it('placement: the engine rule (nav / header / footer / sidebar / comment are not the main content)', () => {
    const h = page('<a href="/a">A</a>', '<a href="/b">B</a>', '<a href="/c">C</a>') + '<aside><a href="/d">D</a></aside><div class="comments"><a href="/e">E</a></div><div><a href="/f">F</a></div>';
    const at = (s: string) => linkPlacements(h).get(h.indexOf(`<a href="${s}"`));
    expect([at('/a'), at('/b'), at('/c'), at('/d'), at('/e'), at('/f')]).toEqual(['nav', 'content', 'footer', 'sidebar', 'comment', 'body']);
    expect([isMainPlacement('content'), isMainPlacement('body'), isMainPlacement('nav'), isMainPlacement('footer')]).toEqual([true, true, false, false]);
  });
  it('a nav-only or footer-only link does not count in the main-content check; a link in the text does', () => {
    const navOnly = page('<a href="/services/ai-development">AI</a>', '<p>No link.</p>', '<a href="/services/ai-development">AI</a>');
    expect(pageLinksTo(navOnly, 'https://linkworks-demo.com/', T)).toBe(true);
    expect(pageLinksTo(navOnly, 'https://linkworks-demo.com/', T, { mainOnly: true })).toBe(false);
    const inText = page('<a href="/services/ai-development">AI</a>', '<p>See <a href="https://www.linkworks-demo.com/services/ai-development/">AI Development Services</a>.</p>');
    expect(pageLinksTo(inText, 'https://linkworks-demo.com/', T, { mainOnly: true })).toBe(true);
    // a script string or a comment never counts, as before
    expect(pageLinksTo(page('', '<!-- <a href="/services/ai-development">x</a> --><script>var a = \'<a href="/services/ai-development">\';</script>'), 'https://linkworks-demo.com/', T, { mainOnly: true })).toBe(false);
  });
});

describe('R3-9: the reason fewer than 3 links are suggested reaches the app', () => {
  it('reads fewer_why from the engine and leaves it empty when the engine sent none', () => {
    const why = 'This page already links to 2 of your pages that sell in its main text, so only 1 more link is suggested.';
    const r = backlinkedPagesOf({ at: '2026-12-11', pages: [
      { url: 'https://linkworks-demo.com/blog/a', title: 'A', domains: 2, dofollow: 1, fewer_why: why, links: [{ target: 'https://linkworks-demo.com/services/x', anchor: 'X', sentence: 'See X.' }] },
      { url: 'https://linkworks-demo.com/blog/b', title: 'B', domains: 1, dofollow: 0, links: [{ target: 'https://linkworks-demo.com/services/y', anchor: 'Y', sentence: 'See Y.' }] },
    ] })!;
    expect(r.pages[0]!.fewerWhy).toBe(why);
    expect(r.pages[1]!.fewerWhy).toBe('');
  });
});
