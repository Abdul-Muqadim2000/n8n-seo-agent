import { describe, expect, it } from 'vitest';
import { linksOf, metaContent, readPage } from '../src/lib/htmlScan';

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

describe('readPage: ordinary HTML that is not tidy', () => {
  const read = (h: string) => readPage(h, (s) => s);
  it('a comment is not the page, a "<!--" in a script is code', () => {
    const p = read('<head><!-- <title>Old</title><meta name="robots" content="noindex"> --><script>var a = "<!--";</script><title>Now</title></head><body><h1>Hi</h1></body>');
    expect([p.title, p.noindex, p.h1]).toEqual(['Now', false, 'Hi']);
  });
  it('values without quotes, as minifiers write them', () => {
    const p = read('<html lang=en><head><title>T</title><meta name=description content=Racking><meta name=robots content=noindex></head>');
    expect([p.description, p.noindex, p.language]).toEqual(['Racking', true, 'en']);
  });
  it('Turkish capital letters move nothing', () => {
    const p = read(`<head><meta name="keywords" content="${'\u0130'.repeat(200)}"><title>Fiyat</title><meta name="description" content="Plan"></head><body><p>${'\u0130'.repeat(80)}</p><h1>Fiyatlar</h1></body>`);
    expect([p.title, p.description, p.h1]).toEqual(['Fiyat', 'Plan', 'Fiyatlar']);
  });
  it('a hostile page costs no more than its length', () => {
    for (const x of ['<!--', '<script', '<!-- <script>', '<meta name=', '<title><!--']) {
      const t = Date.now();
      read(x.repeat(Math.floor(1_000_000 / x.length)));
      expect(Date.now() - t, x).toBeLessThan(3000);
    }
  });
});
