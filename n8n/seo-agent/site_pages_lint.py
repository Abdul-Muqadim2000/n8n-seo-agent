#!/usr/bin/env python3
"""site_pages_lint.py (CR23, 2026-11-23, build section 202, PLAN D6): every page-path node reads the site's pages WITH our own pages in them.

Why: techand.ai's duplicate check of exec 14919 read 49 inventory pages and not the guide we had published four days earlier, because our
own pages reach seo_pages only with the weekly sitemap read. The fix is one kit (v5/code/_site_pages.js, SP): SP.siteModel() merges the
content log's and the ladders' published pages into a site model, SP.ownPages() / SP.sitePages() do it for a plain list. This lint fails the
build when a page-path node asks the site model for its pages (SM.pages( / SM.matchPage( / SM.pageMatch() on a model that did not go
through SP.siteModel, or when a node on the list lost the kit.

How it reads a node (first question: what does it NOT look at): the inlined kits are cut out first (in every form they take, kit_inline.forms),
so the kits' own SM calls never count; then every SM page call's first argument must be a name assigned from SP.siteModel(, from a call of a
local function whose body calls SP.siteModel(, or from an expression over such names (`MODEL = SM.pages(M1).length ? M1 : null`). It does
not follow values through object fields or function parameters: such a call fails the lint and must be written with a merged name.
Usage: python3 site_pages_lint.py [--workflows DIR]   (exit 1 with the reasons on a failure)
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit_inline  # noqa: E402

# workflow file -> page-path nodes; 'model' = it reads the site model (SM page calls must be merged), 'own' = it builds its own page list
# (it must call SP.ownPages / SP.sitePages / SP.siteModel)
NODES = {
    'SEO_Agent_v4.json': {'Own Coverage (Run)': 'model', 'Client Page Requests': 'model', 'Collect Client Pages': 'model', 'Parse Verdict': 'model', 'Originality Check': 'model'},
    'SEO_Agent_Publish_Check.json': {'Originality Check': 'model'},
    'SEO_Agent_Page_Finalize.json': {'Originality Check': 'model'},
    'SEO_Agent_Content_Cadence.json': {'Cadence Plan': 'model'},
    'SEO_Agent_Rank_Tracker.json': {'Tracker Report': 'model'},
    'SEO_Agent_AI_Growth.json': {'Growth Plan': 'own'},
}
CALL = re.compile(r'\bSM\.(pages|matchPage|pageMatch)\(\s*([A-Za-z_$][\w$]*)?')
ASSIGN = re.compile(r'(?:\b(?:const|let|var)\s+)?\b([A-Za-z_$][\w$]*)\s*=(?!=|>)\s*')
FN = re.compile(r'\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*\([^)]*\)\s*=>')


def kits():
    out = []
    for p in sorted(glob.glob(os.path.join(HERE, 'v5', 'code', '_*.js'))):
        src = open(p, encoding='utf-8').read()
        out.extend(f for f in kit_inline.forms(src) if f and len(f) > 200)
    return sorted(set(out), key=len, reverse=True)


def own_code(code, kit_forms):
    for f in kit_forms:
        if f in code:
            code = code.replace(f, '\n')
    return code


def rhs(code, at):
    """the right-hand side of an assignment: up to the end of its statement (first ';' or newline at depth 0), at most 600 characters"""
    depth, i, n = 0, at, min(len(code), at + 600)
    while i < n:
        c = code[i]
        if c in '([{':
            depth += 1
        elif c in ')]}':
            depth -= 1
            if depth < 0:
                break
        elif depth == 0 and c in ';\n':
            break
        i += 1
    return code[at:i]


def merged_names(code):
    """the names every assignment of which is merged: SP.siteModel( itself, a call of a local function whose body calls it, or an expression over
    merged names only. A name assigned once from a merged model and once from anything else (two scopes of one node) is NOT merged: the lint is
    by name, so it must not let one merged `model` cover another `model` that is not (the hole its first deliberate break found)."""
    fns = {m.group(1) for m in FN.finditer(code) if 'SP.siteModel(' in code[m.end():m.end() + 900]}
    by = {}
    for m in ASSIGN.finditer(code):
        by.setdefault(m.group(1), []).append(rhs(code, m.end()))
    direct = lambda r: 'SP.siteModel(' in r or any(re.match(r'\s*' + re.escape(f) + r'\(', r) for f in fns)
    names = {n for n, rs in by.items() if all(direct(r) for r in rs)}
    for _ in range(5):   # derived names: every assignment is merged or an expression over merged names only (no other SM model)
        more = {n for n, rs in by.items() if n not in names and all(direct(r) or (any(re.search(r'\b' + re.escape(x) + r'\b', r) for x in names) and 'SM.from(' not in r and 'site_model' not in r) for r in rs)}
        if not more:
            break
        names |= more
    return names


def lint_node(code, kind, kit_forms):
    errs = []
    if code.count('const SP = (() => {') != 1:
        errs.append('the site-pages kit (SP) must be inlined exactly once')
    if code.count('const LRU = (() => {') != 1:
        errs.append('the ladder rules kit (LRU, read by SP) must be inlined exactly once')
    mine = own_code(code, kit_forms)
    if kind == 'own':
        if not re.search(r'\bSP\.(ownPages|sitePages|siteModel)\(', mine):
            errs.append('it builds its own list of the site\'s pages without SP.ownPages / SP.sitePages / SP.siteModel (our own pages would be missing)')
        return errs
    names = merged_names(mine)
    for m in CALL.finditer(mine):
        arg = m.group(2) or ''
        if arg not in names:
            line = mine.count('\n', 0, m.start()) + 1
            errs.append('SM.%s(%s ...) at line %d of its own code reads a model that did not go through SP.siteModel' % (m.group(1), arg or '<expression>', line))
    return errs


def self_test(wdir, kit_forms):
    """The lint is broken on purpose three ways on the real generated Parse Verdict and must catch each (a lint that cannot fail proves nothing)."""
    d = json.load(open(os.path.join(wdir, 'SEO_Agent_v4.json'), encoding='utf-8'))
    wf = d[0] if isinstance(d, list) else d
    code = {n['name']: n for n in wf['nodes']}['Parse Verdict']['parameters']['jsCode']
    assert not lint_node(code, 'model', kit_forms), 'self-test: the real Parse Verdict must pass'
    raw = code.replace('const MODEL = MODEL0 ? SP.siteModel(', 'const MODEL = MODEL0 ? ((a) => a)(')
    assert raw != code and lint_node(raw, 'model', kit_forms), 'self-test: a model that skips SP.siteModel was not caught'
    nokit = code.replace('const SP = (() => {', 'const SPX = (() => {')
    assert lint_node(nokit, 'model', kit_forms), 'self-test: a node without the SP kit was not caught'
    other = code.replace('SM.pages(MODEL)', 'SM.pages(MODEL0)', 1)
    assert other != code and lint_node(other, 'model', kit_forms), 'self-test: a call on the unmerged model was not caught'
    twice = code.replace('const PAV = (prev.page_action', 'let MODEL = prev.site_model; const PAV = (prev.page_action', 1)
    assert twice != code and lint_node(twice, 'model', kit_forms), 'self-test: a second, unmerged assignment of a merged name was not caught'
    return 4


def main(argv):
    wdir = os.path.join(HERE, 'workflows')
    if '--workflows' in argv:
        wdir = argv[argv.index('--workflows') + 1]
    kit_forms = kits()
    caught = self_test(wdir, kit_forms)
    bad, seen = [], 0
    for f, nodes in NODES.items():
        d = json.load(open(os.path.join(wdir, f), encoding='utf-8'))
        wf = d[0] if isinstance(d, list) else d
        by = {n['name']: n for n in wf['nodes']}
        for name, kind in nodes.items():
            n = by.get(name)
            if not n:
                bad.append('%s: the page-path node %s is missing' % (f, name))
                continue
            seen += 1
            for e in lint_node(n['parameters'].get('jsCode', ''), kind, kit_forms):
                bad.append('%s / %s: %s' % (f, name, e))
    if bad:
        print('site_pages_lint (CR23 D6): FAILED\n  ' + '\n  '.join(bad))
        return 1
    print('site_pages_lint (CR23 D6): %d page-path nodes read the site\'s pages with our own pages in them (SP.siteModel / SP.ownPages); self-test: %d deliberate breaks caught' % (seen, caught))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
