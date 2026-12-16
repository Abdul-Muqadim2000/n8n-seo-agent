import { describe, expect, it } from 'vitest';
import { scrubJsonStrings } from '../src/services/runs';

// AUDIT D-4: the walk gives what the old text round trip gave on callback-shaped bodies.
const RE = / \(it can see: [^)]*\)/g;
const old = (v: unknown) => JSON.parse(JSON.stringify(v).replace(RE, ''));

describe('scrubJsonStrings', () => {
  it('matches the JSON round trip on nested bodies', () => {
    const bodies = [
      { error: 'No access to sc-domain:a.com (it can see: sc-domain:b.com, sc-domain:c.com)', nested: [{ m: 'x (it can see: y)' }, 3, null, true], n: 1.5 },
      { list: ['a', 'b (it can see: z)', { deep: { deeper: ['(it can see: no space before)', ' (it can see: q) and (it can see: r)'] } }] },
      { 'key (it can see: k)': 'v', quotes: 'say "hi" (it can see: "x")', unicode: 'é ✓ (it can see: ü)' },
      [],
      'plain string (it can see: s)',
    ];
    for (const b of bodies) expect(scrubJsonStrings(b, RE)).toEqual(old(b));
  });
  it('does not change the input', () => {
    const b = { e: 'x (it can see: y)' };
    scrubJsonStrings(b, RE);
    expect(b.e).toBe('x (it can see: y)');
  });
});
