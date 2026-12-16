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


def wrap_js(name, src, extra_js=None, fail_js=None):
    """extra_js: a JS expression (an object) spread into the isolation item (fix-kit2 L-5: the paid answers' estimate); fail_js: JS statements
    that RETURN the node's own items instead of the isolation item (fix-kit2 L-5: an alert node whose failure must itself be an alert row).
    Both run inside their own try, so they can never throw out of the catch; `__m` holds the error message."""
    assert WRAP_HEAD not in src, 'M3: ' + name + ' is wrapped twice'
    nm = repr(name).replace("'", '"')
    extra = (', ...(() => { try { return (' + extra_js + ') || {}; } catch (__e2) { return {}; } })()') if extra_js else ''
    own = ('  try {\n' + fail_js.rstrip('\n') + '\n  } catch (__e3) {}\n') if fail_js else ''
    tail = ('\n} catch (__rpErr) {\n'
            "  const __m = String((__rpErr && (__rpErr.message || __rpErr)) || 'unknown error').slice(0, 300);\n" + own +
            "  return [{ json: { skip: true, rp_error: __m, rp_node: " + nm + ", reason: 'rank protection was not read this week: '"
            " + " + nm + " + ' failed (' + __m + ')'" + extra + " } }];\n}\n")
    return WRAP_HEAD + src.rstrip('\n') + tail


def isolate(node, extra_js=None, fail_js=None):
    """node: an n8n Code node dict. Wraps its jsCode and sets the error net. Returns the node."""
    assert node.get('type') == 'n8n-nodes-base.code', 'M3: ' + str(node.get('name')) + ' is not a Code node'
    node['parameters']['jsCode'] = wrap_js(node['name'], node['parameters']['jsCode'], extra_js, fail_js)
    node['onError'] = 'continueRegularOutput'
    return node


def paid_estimate_js(posted_nodes, price, what):
    """fix-kit2 L-5 (REVIEW_VERIFY): the isolation item of a paid answers node carries what the posts it could not read may have cost, as
    extra_est_usd (the cost kit adds it to estimated_usd and the basis): a crash never drops money that was spent from the settle."""
    return ("(() => { const __n = " + repr(list(posted_nodes)).replace("'", '"') + ".reduce((t, n) => { try { return t + $(n).all().length; } catch (e) { return t; } }, 0);"
            " return __n ? { extra_est_usd: +(__n * " + repr(float(price)) + ").toFixed(4), extra_est_basis: __n + ' " + what + " posted whose answers could not be read (priced at the"
            " estimate $" + repr(float(price)) + " each, counted as spent)' } : {}; })()")


def alert_row_js(workflow, key_tag, node_name, delivered=None):
    """fix-kit2 L-5 (REVIEW_VERIFY): the statements an alert node runs when it fails itself: ONE seo_ops_alerts row that says so (a failure of
    the node that turns failures into alerts is never silent). Key rank-protect-failed|<key_tag>|<week's Monday>, as RP Outcome's. delivered: the
    value the node's own rows carry (the Site Tracker's RP Ops Alert writes 'pending'; the Rank Tracker's RP Outcome writes none)."""
    return ("    const __now = new Date(); const __at = __now.toISOString();\n"
            "    const __mon = new Date(Date.UTC(__now.getUTCFullYear(), __now.getUTCMonth(), __now.getUTCDate() - ((__now.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);\n"
            "    let __ex = ''; try { __ex = String($execution.id); } catch (e) {}\n"
            "    return [{ json: { alert_key: 'rank-protect-failed|" + key_tag + "|' + __mon, workflow: " + repr(workflow).replace("'", '"') + ", node: " + repr(node_name).replace("'", '"') + ",\n"
            "      message: (" + repr(workflow + ': rank protection may have failed this week and its alert could not be prepared (' + node_name + ' failed: ').replace("'", '"') + " + __m + ').').slice(0, 1500),\n"
            "      execution_id: __ex, execution_url: '', mode: 'rank_protect', severity: 'high', first_seen_at: __at, last_seen_at: __at, count: 1, channels: 'data_table',\n"
            "      notes: 'fix-kit2 L-5: the alert node itself failed; this row says so', " + ("delivered: " + repr(delivered) + ", " if delivered is not None else "") + "attempts: 0, last_attempt_at: '', next_attempt_at: __at, attempt_log: '' } }];")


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
