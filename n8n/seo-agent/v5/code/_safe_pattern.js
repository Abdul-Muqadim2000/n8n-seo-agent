// AUDIT B-3 (2026-12-12): a customer's content-group pattern runs on JavaScript's backtracking engine over every page path of the site,
// inside the one Site Tracker run that serves every website. The old guard (a quantifier right after another) let through (\w+\s?)+$
// (36 s on a 29-character path), ([a-z]+-?)+\.html$ and (.*a){25}. SAFEPAT.risk(pattern) says why a pattern may not run, or '':
//   - a group that repeats (*, +, {n}, {n,}, {n,m} with n or m > 1) may hold no repetition and no alternation: (a+)+, (\w+\s?)+, (a|ab)*, (.*a){25};
//   - at most 2 open-ended repetitions (*, +, {n,}, {n,m}) and 4 in all (with ?) in the whole pattern (.*.*.*x took 1.5 s on a 300-character path);
//   - no back-reference and no lookaround;
//   - and SAFEPAT.MAX_PATH: only the first 300 characters of a path are ever tested.
// The app refuses the same patterns on save (app/shared/src/safe-pattern.ts, held equal by safe-pattern.parity.test.ts).
const SAFEPAT = (() => {
  const MAX_PATH = 300;
  const MAX_VARIABLE = 4;
  const MAX_UNBOUNDED = 2;
  const quantAt = (p, i) => {
    const c = p[i];
    if (c === '*' || c === '+') return { len: 1, unbounded: true, variable: true, repeats: true };
    if (c === '?') return { len: 1, unbounded: false, variable: true, repeats: false };
    if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(p.slice(i, i + 24));
      if (!m) return null;
      const lo = Number(m[1]), hi = m[2] === undefined ? lo : (m[3] === '' ? Infinity : Number(m[3]));
      return { len: m[0].length, unbounded: hi > 1 && hi !== lo, variable: hi !== lo, repeats: hi > 1 };
    }
    return null;
  };
  const risk = (pattern) => {
    const p = String(pattern == null ? '' : pattern);
    if (/\\[1-9]|\\k</.test(p)) return 'back-references are refused: they can hang the weekly run';
    if (/\(\?<?[=!]/.test(p)) return 'lookarounds are refused: they can hang the weekly run';
    const stack = [];
    let variable = 0, unbounded = 0, inClass = false, last = null;
    for (let i = 0; i < p.length;) {
      const c = p[i];
      if (inClass) { if (c === '\\') i += 2; else { if (c === ']') inClass = false; i++; } continue; }
      if (c === '\\') { last = { group: false }; i += 2; continue; }
      if (c === '[') { inClass = true; last = { group: false }; i++; continue; }
      if (c === '(') {
        stack.push({ quant: false, alt: false });
        i++;
        if (p[i] === '?') { const named = /^\?<[A-Za-z_$][\w$]*>/.exec(p.slice(i, i + 40)); i += named ? named[0].length : 2; }
        last = null;
        continue;
      }
      if (c === ')') {
        const g = stack.pop() || { quant: false, alt: false };
        if (stack.length) { const parent = stack[stack.length - 1]; parent.quant = parent.quant || g.quant; parent.alt = parent.alt || g.alt; }
        last = { group: true, quant: g.quant, alt: g.alt };
        i++;
        continue;
      }
      if (c === '|') { if (stack.length) stack[stack.length - 1].alt = true; last = null; i++; continue; }
      const q = quantAt(p, i);
      if (q && last) {
        if (q.repeats && last.group && (last.quant || last.alt)) return 'a repeated group that itself repeats or has alternatives (like (a+)+ or (a|b)*) is refused: it can hang the weekly run';
        if (q.variable) variable++;
        if (q.unbounded) unbounded++;
        if (unbounded > MAX_UNBOUNDED || variable > MAX_VARIABLE) return 'more than ' + MAX_UNBOUNDED + ' open-ended repetitions (*, +, {n,m}) or ' + MAX_VARIABLE + ' repetitions in all are refused in one pattern: it can hang the weekly run';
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
  };
  const testPath = (re, path) => re.test(String(path == null ? '' : path).slice(0, MAX_PATH));
  return { risk, testPath, MAX_PATH, MAX_VARIABLE };
})();
