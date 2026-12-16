"""Rank protection fix F-TRK (2026-12-16, engine review M3): an RP failure must never cost a website its weekly report, its callback or its
ledger settle (docs/rank-protect-2026-12-15/CONTRACTS.md G2).

isolate(node) wraps ONE RP Code node at build time:
  * its body runs inside `try { ... } catch (__rpErr) { ... }`; a throw becomes ONE explicit item
    { skip: true, rp_error: <message>, rp_node: <node>, reason: 'rank protection was not read this week: ...' }
    which every RP IF sends down its "nothing to do" branch (`!$json.skip`), and which RP Outcome (Rank Tracker) / RP Ops Alert (Site Tracker)
    turn into an ops alert row: the failure is recorded, never silent;
  * `onError: continueRegularOutput` as the second net (a failure the try cannot catch, such as a syntax error, comes out as { error });
  * the RP IFs read `!$json.skip && !$json.error`, so that second-net item takes the same branch.
Shared by build_ladder_extras.py (Rank Tracker) and build_site_tracker.py (Site Tracker); never used on the main workflow (G1)."""

WRAP_HEAD = '// F-TRK (review M3): rank protection is isolated: a failure here is one explicit "not read this week" item, never a failed run\ntry {\n'


def wrap_js(name, src):
    assert WRAP_HEAD not in src, 'M3: ' + name + ' is wrapped twice'
    tail = ('\n} catch (__rpErr) {\n'
            "  const __m = String((__rpErr && (__rpErr.message || __rpErr)) || 'unknown error').slice(0, 300);\n"
            "  return [{ json: { skip: true, rp_error: __m, rp_node: " + repr(name).replace("'", '"') + ", reason: 'rank protection was not read this week: '"
            " + " + repr(name).replace("'", '"') + " + ' failed (' + __m + ')' } }];\n}\n")
    return WRAP_HEAD + src.rstrip('\n') + tail


def isolate(node):
    """node: an n8n Code node dict. Wraps its jsCode and sets the error net. Returns the node."""
    assert node.get('type') == 'n8n-nodes-base.code', 'M3: ' + str(node.get('name')) + ' is not a Code node'
    node['parameters']['jsCode'] = wrap_js(node['name'], node['parameters']['jsCode'])
    node['onError'] = 'continueRegularOutput'
    return node


RP_IF = '{{ !$json.skip && !$json.error }}'


def if_expr(node):
    """Point an IF node built with `{{ !$json.skip }}` at the isolated form. Returns the node."""
    conds = node['parameters']['conditions']['conditions']
    assert len(conds) == 1 and conds[0]['leftValue'] == '={{ !$json.skip }}', 'M3: ' + node['name'] + ' does not read !$json.skip'
    conds[0]['leftValue'] = '=' + RP_IF
    return node


def isolated(node):
    js = (node.get('parameters') or {}).get('jsCode') or ''
    return js.startswith(WRAP_HEAD) and 'catch (__rpErr)' in js and node.get('onError') == 'continueRegularOutput'
