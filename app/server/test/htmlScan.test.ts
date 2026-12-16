import { describe, expect, it } from 'vitest';
import { linksOf, metaContent } from '../src/lib/htmlScan';

// AUDIT B-1 (2026-12-12): the verification meta tag and the about-links are read from a page the customer controls; the old regexes took
// seconds on a few KB of unclosed tag openings. These readers must stay linear and read the same tags.
describe('htmlScan', () => {
  it('reads the meta tag in either attribute order and any quote style', () => {
    expect(metaContent('<head><meta name="seo-agent-verification" content="abc"></head>', 'seo-agent-verification')).toBe('abc');
    expect(metaContent("<META content='abc' NAME='SEO-Agent-Verification' />", 'seo-agent-verification')).toBe('abc');
    expect(metaContent('<meta name="description" content="x"><meta name="seo-agent-verification" content="">', 'seo-agent-verification')).toBeNull();
    expect(metaContent('<metadata name="seo-agent-verification" content="abc">', 'seo-agent-verification')).toBeNull();
  });

  it('lists links with their text and drops fragments', () => {
    const links = [...linksOf('<a href="/about#team">About <b>us</b></a> <a name="x">no href</a> <a href=\'/contact\'>Contact</a> <a href="#top">top</a>')];
    expect(links).toEqual([{ href: '/about', text: 'About <b>us</b>' }, { href: '/contact', text: 'Contact' }]);
  });

  it('stays fast on 512 KB of unclosed openings', () => {
    for (const unit of ['<a href="x" ', '<meta name="seo-agent-verification" content="y" ', '<a href="x">', '<meta ']) {
      const page = unit.repeat(Math.ceil((512 * 1024) / unit.length));
      const t = Date.now();
      metaContent(page, 'seo-agent-verification');
      [...linksOf(page)];
      expect(Date.now() - t).toBeLessThan(1500);
    }
  });
});
