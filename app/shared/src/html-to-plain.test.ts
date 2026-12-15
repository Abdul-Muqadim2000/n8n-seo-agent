import { describe, expect, it } from 'vitest';
import { aiRankPageNames, htmlToPlain } from './ai-rank';

// AUDIT B-1 (2026-12-12): the page text of a client-given address was built with two regexes that are quadratic on many unclosed
// openings. htmlToPlain must give exactly what they gave, in linear time.
const viaRegex = (h: string) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');

describe('htmlToPlain', () => {
  it('matches the old regexes on fixed and random pages', () => {
    const fixed = [
      '', 'plain', '<p>Hi <b>there</b></p>', '<>', 'a < b > c', '<script>x</script>y', '<SCRIPT src=1>x</Script>y',
      '<script>x', '<style>a{}</style>b<style>', '<a <script>x</script> b', '<scripty>t</scripty>', '<<a>>', 'x<', '<style', '<a href="x">techand</a>',
    ];
    const parts = ['<', '>', '<script', '</script>', '<style', '</STYLE>', '<a ', 'x', ' ', '</', 'S', 'cript', '<>'];
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const random = Array.from({ length: 3000 }, () => Array.from({ length: Math.floor(rnd() * 14) }, () => parts[Math.floor(rnd() * parts.length)]).join(''));
    for (const h of [...fixed, ...random]) expect(htmlToPlain(h)).toBe(viaRegex(h));
  });

  it('stays fast on a 1 MiB page of unclosed openings', () => {
    for (const unit of ['<a ', '<script ', '<style ']) {
      const page = unit.repeat(Math.ceil((1024 * 1024) / unit.length));
      const t = Date.now();
      htmlToPlain(page);
      aiRankPageNames(page, 'example.com', ['Example Co']);
      expect(Date.now() - t).toBeLessThan(1500);
    }
  });

  it('still finds the business in a page', () => {
    expect(aiRankPageNames('<script>var techand=1</script><p>Listed: <b>Techand</b> Solutions</p>', 'techand.ai', ['Techand'])).toBe(true);
    expect(aiRankPageNames('<script>techand</script><p>nothing</p>', 'techand.ai', ['Techand'])).toBe(false);
  });
});
