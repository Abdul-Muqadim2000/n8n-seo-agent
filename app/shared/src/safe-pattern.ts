// AUDIT B-3 (2026-12-12): which content-group patterns may run. The engine's rule (n8n/seo-agent/v5/code/_safe_pattern.js) in TypeScript;
// safe-pattern.parity.test.ts runs both on the same patterns. Read the kit's header for the rule.

interface Quant { len: number; unbounded: boolean; variable: boolean; repeats: boolean }
interface Group { quant: boolean; alt: boolean }
type Last = { group: false } | { group: true; quant: boolean; alt: boolean } | null;

export const SAFE_PATTERN_MAX_PATH = 300;
const MAX_VARIABLE = 4;
const MAX_UNBOUNDED = 2;

function quantAt(p: string, i: number): Quant | null {
  const c = p[i];
  if (c === '*' || c === '+') return { len: 1, unbounded: true, variable: true, repeats: true };
  if (c === '?') return { len: 1, unbounded: false, variable: true, repeats: false };
  if (c === '{') {
    const m = /^\{(\d+)(,(\d*))?\}/.exec(p.slice(i, i + 24));
    if (!m) return null;
    const lo = Number(m[1]);
    const hi = m[2] === undefined ? lo : m[3] === '' ? Infinity : Number(m[3]);
    return { len: m[0].length, unbounded: hi > 1 && hi !== lo, variable: hi !== lo, repeats: hi > 1 };
  }
  return null;
}

/** Why this pattern may not run over page paths, or '' when it may. */
export function safePatternRisk(pattern: string): string {
  const p = String(pattern ?? '');
  if (/\\[1-9]|\\k</.test(p)) return 'back-references are refused: they can hang the weekly run';
  if (/\(\?<?[=!]/.test(p)) return 'lookarounds are refused: they can hang the weekly run';
  const stack: Group[] = [];
  let variable = 0;
  let unbounded = 0;
  let inClass = false;
  let last: Last = null;
  for (let i = 0; i < p.length; ) {
    const c = p[i];
    if (inClass) {
      if (c === '\\') i += 2;
      else {
        if (c === ']') inClass = false;
        i++;
      }
      continue;
    }
    if (c === '\\') {
      last = { group: false };
      i += 2;
      continue;
    }
    if (c === '[') {
      inClass = true;
      last = { group: false };
      i++;
      continue;
    }
    if (c === '(') {
      stack.push({ quant: false, alt: false });
      i++;
      if (p[i] === '?') {
        const named = /^\?<[A-Za-z_$][\w$]*>/.exec(p.slice(i, i + 40));
        i += named ? named[0].length : 2;
      }
      last = null;
      continue;
    }
    if (c === ')') {
      const g = stack.pop() ?? { quant: false, alt: false };
      if (stack.length) {
        const parent = stack[stack.length - 1];
        parent.quant = parent.quant || g.quant;
        parent.alt = parent.alt || g.alt;
      }
      last = { group: true, quant: g.quant, alt: g.alt };
      i++;
      continue;
    }
    if (c === '|') {
      if (stack.length) stack[stack.length - 1].alt = true;
      last = null;
      i++;
      continue;
    }
    const q = quantAt(p, i);
    if (q && last) {
      if (q.repeats && last.group && (last.quant || last.alt)) return 'a repeated group that itself repeats or has alternatives (like (a+)+ or (a|b)*) is refused: it can hang the weekly run';
      if (q.variable) variable++;
      if (q.unbounded) unbounded++;
      if (unbounded > MAX_UNBOUNDED || variable > MAX_VARIABLE)
        return `more than ${MAX_UNBOUNDED} open-ended repetitions (*, +, {n,m}) or ${MAX_VARIABLE} repetitions in all are refused in one pattern: it can hang the weekly run`;
      if (q.variable) for (const g of stack) g.quant = true;
      i += q.len;
      if (p[i] === '?') i++;
      last = null;
      continue;
    }
    last = { group: false };
    i++;
  }
  return '';
}
