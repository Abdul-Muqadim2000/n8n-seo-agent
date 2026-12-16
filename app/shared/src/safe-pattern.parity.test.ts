import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contentGroupSchema } from './schemas';
import { SAFE_PATTERN_MAX_PATH, safePatternRisk } from './safe-pattern';

// AUDIT B-3 (2026-12-12): the app and the engine refuse the same content-group patterns, and none they accept can stall the run.
const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '../../../n8n/seo-agent');
const KIT = new Function(readFileSync(join(ENGINE, 'v5/code/_safe_pattern.js'), 'utf8') + '\nreturn SAFEPAT;')() as { risk: (p: string) => string; MAX_PATH: number };

const REFUSED = ['.*.*.*x', '[a-z]+-[a-z]+-[a-z]+$', '(\\w+\\s?)+$', '([a-z]+-?)+\\.html$', '(.*a){25}', '(a+)+', '(a|ab)*', '((ab)+)+c', '(?:a|b)+x', '(a*)*', '(\\d+){2,}', '.*.*.*.*x', '(a)\\1', '(?=a)b', '(?<!a)b', '(?<n>a+)+'];
const ALLOWED = ['^/blog/', '^/(en|ar)/services/', '^/(en|ar)?/blog/.*', '\\.html$', '^/blog/\\d{4}/\\d{2}/', '^/products/[a-z0-9-]+$', 'pricing|plans', '^/[a-z]{2}(-[a-z]{2})?/', '^/docs/(guides|api)/', '(ab){3}', '[(+*)]+x', '\\(a+\\)+'];

describe('safe content-group patterns', () => {
  it('the app and the engine give the same answer', () => {
    expect(KIT.MAX_PATH).toBe(SAFE_PATTERN_MAX_PATH);
    for (const p of [...REFUSED, ...ALLOWED, '', 'a{', '{2}', '(', ')', '[a', '\\']) expect(safePatternRisk(p)).toBe(KIT.risk(p));
  });

  it('refuses the patterns that hang a backtracking engine', () => {
    for (const p of REFUSED) expect(safePatternRisk(p), p).not.toBe('');
  });

  it('accepts the patterns customers write', () => {
    for (const p of ALLOWED) expect(safePatternRisk(p), p).toBe('');
  });

  it('every accepted pattern runs fast on hostile paths of the tested length', () => {
    const paths = ['/' + 'a'.repeat(SAFE_PATTERN_MAX_PATH) + '!', '/' + 'a-'.repeat(SAFE_PATTERN_MAX_PATH / 2) + '!', '/' + '1'.repeat(SAFE_PATTERN_MAX_PATH) + 'x', '/' + 'ab'.repeat(150) + '!'];
    const hostile = [...ALLOWED, '.*.*x', '[a-z]+-[a-z]+$', 'a?a?a?aaa$', '(a|b)?(a|b)?(a|b)?$', '(.*)(.*)x', '.{0,300}.{0,300}x', '\\w*\\d*$'];
    for (const p of hostile) {
      if (safePatternRisk(p)) continue;
      const re = new RegExp(p, 'i');
      const t = Date.now();
      for (const path of paths) re.test(path.slice(0, SAFE_PATTERN_MAX_PATH));
      expect(Date.now() - t, p).toBeLessThan(250);
    }
  });

  it('the form refuses what the engine refuses', () => {
    expect(contentGroupSchema.safeParse({ name: 'Blog', pattern: '(\\w+\\s?)+$' }).success).toBe(false);
    expect(contentGroupSchema.safeParse({ name: 'Blog', pattern: '^/blog/' }).success).toBe(true);
  });
});
