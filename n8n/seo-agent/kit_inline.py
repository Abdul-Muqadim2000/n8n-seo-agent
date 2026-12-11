"""kit_inline.py: the one rule for inlining a shared kit WITHOUT its whole-line comments (CR17 deploy, 2026-11-18).

Why: the Keyword Intelligence workflow inlines seven kits into ~38 Code nodes each. With the CR17 competitor roles it reached 17.5 MB
and production's n8n refused the update (HTTP 413 Payload Too Large, limit 16 MiB). Whole-line `//` comments carry no code, so
build_ki.py inlines the kits without them (the kit files keep every comment).

R2-E2 (2026-12-11, contract 5): the main workflow inlines `_link_kit.js` into 17 nodes and `_outreach_kit.js` into one; it stood at
15,491,676 bytes against the 15,500,000 build guard, so build_v4.py (and reader_fallback.wrap(lean_kits=True) for the main workflow only)
inlines those two kits in this form too. The scanner now also knows block comments (a line inside `/* ... */` is kept as written, and a
backtick or quote in one never moves the template state) and regular-expression literals (a quote or backtick inside `/['"`]/` is not a
string or template start). R2-11: a slash after `)` / `]` / `}` / `++` / `--` may be either, so a line where such a slash is followed by
a backtick, `${`, `/*` or `*/` is refused (None) instead of guessed: the build fails closed, not the harness only. The harness (scenarios_r2e2.js R2M-1) parses the original and the inlined copy with acorn and requires the same
syntax tree, so a line dropped from inside a template literal would fail it.

The lints that cut an inlined kit out of a node before judging the node's own code (gate_lint, state_lint, site_pages_lint) must recognise
this form too, or they would read kit code as the node's own (the hole gate_lint had on 2026-10-15). They call `forms(src)`.
"""

# a `/` after one of these (or at the start of a line) starts a regular expression, after anything else it divides
_REGEX_AFTER = set('(,=:[!&|?{};+-*%<>~^')
_REGEX_WORDS = ('return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await')


def _prev_token(line, i):
    """The significant text just before line[i]: the previous non-space character, or `++` / `--`."""
    j = i - 1
    while j >= 0 and line[j] in ' \t':
        j -= 1
    if j < 0:
        return ''
    if j >= 1 and line[j - 1:j + 1] in ('++', '--'):
        return line[j - 1:j + 1]
    return line[j]


# R2-11 (round 2 review): after these a `/` can be either a regular expression or a division (`if (ok) /`/.test(s)` vs `(a + b) / 2`).
# The scanner still guesses, but when it guessed on a line that also holds a backtick, `${`, `/*` or `*/` after that slash, a wrong guess
# could move the template / block-comment state that decides which later lines are comments. code_lines then refuses (None): the build
# asserts on None for the main workflow (loud failure) and build_ki.py keeps the kit as written. It fails closed at build time.
_AMBIGUOUS_BEFORE = (')', ']', '}', '++', '--')
_STATE_MARKS = ('`', '${', '/*', '*/')


def _regex_starts(line, i):
    """Is the `/` at line[i] (outside strings, templates and comments) the start of a regular-expression literal?"""
    j = i - 1
    while j >= 0 and line[j] in ' \t':
        j -= 1
    if j < 0:
        return True
    c = line[j]
    if c in _REGEX_AFTER:
        return True
    if c.isalnum() or c in '_$':
        k = j
        while k >= 0 and (line[k].isalnum() or line[k] in '_$'):
            k -= 1
        return line[k + 1:j + 1] in _REGEX_WORDS
    return False


def code_lines(js):
    """The kit without whole-line // comments and blank lines, or None when a template literal or a block comment does not close
    (then the caller keeps the kit as it is). A line is a comment only outside every string, template literal and block comment;
    a line that starts inside a template literal (nested `${ `...` }` included) or a block comment is kept untouched."""
    out, in_block = [], False
    stack = [0]   # frames: an int = code (its open-brace count), 'T' = inside a template literal
    for line in js.split('\n'):
        stripped = line.strip()
        if stack[-1] != 'T' and not in_block and (stripped.startswith('//') or not stripped):
            continue
        out.append(line)
        i, q, n = 0, None, len(line)   # ' " state is per line (a string never spans lines here); templates and /* */ carry over
        while i < n:
            c = line[i]
            if in_block:
                if line.startswith('*/', i):
                    in_block = False
                    i += 2
                    continue
            elif stack[-1] == 'T':
                if c == '\\':
                    i += 2
                    continue
                if c == '`':
                    stack.pop()
                elif line.startswith('${', i):
                    stack.append(0)
                    i += 2
                    continue
            elif q:
                if c == '\\':
                    i += 2
                    continue
                if c == q:
                    q = None
            elif c in '\'"':
                q = c
            elif c == '`':
                stack.append('T')
            elif c == '{':
                stack[-1] += 1
            elif c == '}':
                if stack[-1] == 0 and len(stack) > 1:
                    stack.pop()        # the end of a ${ ... } inside a template literal
                else:
                    stack[-1] = max(0, stack[-1] - 1)
            elif line.startswith('//', i):
                break
            elif line.startswith('/*', i):
                in_block = True
                i += 2
                continue
            elif c == '/' and _prev_token(line, i) in _AMBIGUOUS_BEFORE and any(m in line[i + 1:] for m in _STATE_MARKS):
                return None    # R2-11: an ambiguous slash before a template / comment mark on the same line: refuse, never guess
            elif c == '/' and _regex_starts(line, i):
                i += 1
                cls = False
                while i < n:   # to the closing / outside a [...] class; an unclosed one ends with the line
                    d = line[i]
                    if d == '\\':
                        i += 2
                        continue
                    if cls:
                        if d == ']':
                            cls = False
                    elif d == '[':
                        cls = True
                    elif d == '/':
                        break
                    i += 1
            i += 1
    return None if (len(stack) > 1 or in_block) else '\n'.join(out)


def forms(src):
    """Every form a kit's text can take inside a generated node: as written, rstripped, and without its comment lines."""
    out = [src, src.rstrip('\n')]
    c = code_lines(src.rstrip('\n'))
    if c:
        out.append(c)
    return out
