import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { creditCost, forecastCost, quoteCost } from '../src/lib/credit-format';

// UX-9: every secondary-text token reaches WCAG AA (4.5:1) on every surface it is used on, in both themes.
const css = readFileSync(resolve(__dirname, '../src/index.css'), 'utf8');

function tokens(start: string): Record<string, string> {
  const i = css.indexOf(start);
  const body = css.slice(i, css.indexOf('\n}', i));
  return Object.fromEntries([...body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}
const light = tokens(':root {');
const dark = { ...light, ...tokens(":root[data-theme='dark']") };

type RGBA = [number, number, number, number];
function parse(v: string): RGBA {
  if (v.startsWith('#')) {
    const h = v.slice(1);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1) as RGBA;
  }
  const m = v.match(/[\d.]+/g)!.map(Number);
  return [m[0]!, m[1]!, m[2]!, m[3] ?? 1];
}
const lum = (c: RGBA) => {
  const f = (x: number) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
const over = (fg: RGBA, bg: RGBA): RGBA => [0, 1, 2].map((i) => fg[i]! * fg[3] + bg[i]! * (1 - fg[3])).concat(1) as RGBA;
function ratio(T: Record<string, string>, fg: string, bg: string): number {
  const b = parse(T[bg]!);
  const a = lum(over(parse(T[fg]!), b)), c = lum(b);
  return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
}

const PAIRS: [string, string][] = [];
for (const t of ['ink', 'ink-2', 'ink-3', 'accent-text']) for (const s of ['page', 'surface', 'surface-2', 'surface-3', 'accent-soft']) PAIRS.push([t, s]);
for (const k of ['good', 'warning', 'serious', 'critical']) for (const s of ['page', 'surface', 'surface-2', `${k}-soft`]) PAIRS.push([`${k}-text`, s]);
PAIRS.push(['on-ink', 'ink-surface'], ['on-ink-2', 'ink-surface'], ['accent-on-ink', 'ink-surface'], ['accent-ink', 'accent'], ['accent-ink', 'accent-hover']);

describe('UX-9 text contrast tokens', () => {
  for (const [name, T] of [['light', light], ['dark', dark]] as const) {
    it(`${name}: every text/surface pair reaches 4.5:1`, () => {
      const failing = PAIRS.map(([f, b]) => `${f} on ${b}: ${ratio(T, f, b).toFixed(2)}`).filter((_, i) => ratio(T, PAIRS[i]![0], PAIRS[i]![1]) < 4.5);
      expect(failing).toEqual([]);
    });
  }
});

describe('UX-10 credit format', () => {
  it('words an amount the same way everywhere', () => {
    expect(creditCost(114, { approx: true })).toBe('about 114 credits');
    expect(creditCost(1)).toBe('1 credit');
    expect(creditCost(470, { approx: true, per: 'month' })).toBe('about 470 credits a month');
    expect(creditCost(21, { unit: false })).toBe('21');
  });
  it('keeps the rounding of the existing helpers', () => {
    expect(quoteCost(0)).toBe('0 credits');
    expect(forecastCost(0.5, { approx: true, per: 'morning' })).toMatch(/^about .* credits a morning$/);
  });
});
