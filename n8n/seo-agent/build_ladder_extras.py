#!/usr/bin/env python3
"""Builds the ladder extras: SEO Agent — Rank Tracker (weekly), SEO Agent — Publish to WordPress (optional, inactive),
SEO Agent — Test Runner (local testing only). Code nodes are also written to harness/code_v4 for the offline harness."""
import json, os, re, uuid, sys
import url_lint   # D15 (2026-10-11 system review): the canonical-host lint
import env_settings as _env   # B-F5 (2026-10-15): a build with no n8n/.env must refuse, not bake its fallbacks
_env.require_settings('build_ladder_extras.py')
import retry_lint   # G1 (2026-10-11 system review): one retry rule for every external HTTP node
import monitor_cost   # R115 (2026-10-16): callbacks behind the settle, carrying run_ledger
import dfs_gate     # B-A10 (2026-10-15): INVARIANTS rule 3 — the in-200 retry gate, one shape for every DataForSEO call
from ladder_common import (LADDER_TABLE, HISTORY_TABLE, LADDER_COLS, HISTORY_COLS, LOG_TABLE, PAGES_TABLE, PAGES_COLS, SITES_TABLE, SITES_COLS,
                           MONITORS_TABLE, MONITORS_COLS, DT_TYPE, DT_VERSION, dt_create_params, dt_insert_params, dt_get_all_params, dt_get_where_params,
                           RUN_LEDGER_TABLE, RUN_LEDGER_COLS, dt_update_params, monitor_ledger_js, LEDGER_EST,   # R9 (2026-10-13)
                           ledger_mainline,   # R17 (2026-10-14): the reserve chain sits on the MAIN path, before the first paid call
                           CACHE_TABLE,       # R90 (2026-10-16): the names AI uses for other companies (seo_cache ai_brands:<site>)
                           QUERY_TABLE, QUERY_COLS,   # B6-14 (2026-10-16): the site's Search Console impressions per query weigh the share of voice
                           LADDER_SETTINGS_TABLE, LADDER_SETTINGS_COLS,   # section 189 (S2-07): a ladder paused / archived on the Pipeline page gets no write advice
                           site_time_src)   # 2026-10-19: the cycle run (ST.cycleOf, v5/code/_site_time.js) behind the Rank Tracker's one-site input
HERE = os.path.dirname(os.path.abspath(__file__))
V5 = os.path.join(HERE, 'v5'); OUT = os.path.join(HERE, 'workflows'); CODE = os.path.join(HERE, 'harness', 'code_v4')
_rd0 = lambda p: open(os.path.join(V5, p), encoding='utf-8').read()
# shared kits, one copy each, inlined where a node asks for them (2026-10-11, FIX_PLAN D9: the anchor words a link to our own page uses;
# G6: _serp_obs.js carries the observation rules a results-page reading must be worded with, _rank_serp.js reads the page itself)
from ladder_common import PAGE_WATCH_TABLE   # build section 194 (F10): the watch's moves, read by the Rank Tracker report
from ladder_common import INDEX_PAGES_TABLE   # CR26 (section 207): Google's state of each page, read by the settle rule (SP.settle)
from ladder_common import HISTORY_RP_COLS   # RP C1.3 (2026-12-16): the tracker's history rows carry read_method
from ladder_common import (RANK_PROTECT_TABLE, READINGS_TABLE, READINGS_COLS, KEYWORD_STATE_TABLE, OPS_ALERTS_TABLE, OPS_ALERTS_COLS,   # rank protection (E2)
                           dt_get_all_where_params, dt_upsert_params)
import seo_events   # 2026-10-13 (G12 / G29): the dated event registry and the lineage / annotation / change-test kits
rd = lambda p: (seo_events.inline(_rd0(p)).replace('/*__ANCHOR__*/', _rd0('code/_anchor.js').rstrip('\n'))
                .replace('/*__SITE_MODEL__*/', _rd0('code/_site_model.js').rstrip('\n'))
                .replace('/*__SERP_OBS__*/', _rd0('code/_serp_obs.js').rstrip('\n'))
                .replace('/*__FIT_GATE__*/', _rd0('code/_fit_gate.js').rstrip('\n'))   # R16 (build_v4.py section 53): the gate also reads the rungs stored before it existed
                .replace('/*__RANK_SERP__*/', _rd0('code/_serp_url.js').rstrip('\n') + '\n' + _rd0('code/_rank_serp.js').rstrip('\n'))   # SERP-GOTO (2026-11-08): RS reads hosts through SU
                .replace('/*__REPLAN__*/', _rd0('code/_replan.js').rstrip('\n'))   # G32: the re-plan proposal for a stuck ladder
                .replace('/*__MOVES__*/', _rd0('code/_moves.js').rstrip('\n'))   # build section 194 (client report 2026-11-17, F10): an address and its permanent move are one page
                .replace('/*__LADDER_RULES__*/', _rd0('code/_ladder_rules.js').rstrip('\n')).replace('/*__SITE_PAGES__*/', _rd0('code/_site_pages.js').rstrip('\n'))   # CR23 (section 202): SP after LRU
                  # section 189 (S2-07): a "-2" copy is never the page to refresh (LRU.copyOf)
                .replace('/*__SITE_TIME__*/', site_time_src())   # 2026-10-19: the cycle run (ST.cycleOf) for the Rank Tracker's one-site input
                # rank protection (package E2, 2026-12-15): RST (never edited here) and the Rank Tracker's own RP kit after it; SU alone for RP Read Parse
                .replace('/*__RANK_STATE__*/', _rd0('code/_rank_state.js').rstrip('\n').replace('/*__RANK_STATE__*/', 'the RANK_STATE marker'))
                .replace('/*__RP_TRACKER__*/', _rd0('code/_read_method.js').rstrip('\n') + '\n' + _rd0('code/_rp_cand.js').rstrip('\n') + '\n' + _rd0('code/_rp_tracker.js').rstrip('\n'))   # F-TRK (2026-12-16): RPC, one list of protected searches with the Site Tracker   # RM (C1.3) travels with RPT
                .replace('/*__READ_METHOD__*/', _rd0('code/_read_method.js').rstrip('\n'))   # RP C1.3 (2026-12-16): one read-method constant for the tracker's reads
                .replace('/*__SERP_URL__*/', _rd0('code/_serp_url.js').rstrip('\n')))
NS = uuid.UUID('5e0a9e1e-2a1f-4c0b-9d8e-0000a9e0c0de')
nid = lambda name: str(uuid.uuid5(NS, 'extras:' + name))
MAIN_WF = json.load(open(os.path.join(OUT, 'SEO_Agent_v4.json')))[0]
FORM_PATH = next(n for n in MAIN_WF['nodes'] if n['name'] == 'Start Form')['webhookId']
BASE_URL = os.environ.get('N8N_PUBLIC_URL', 'http://localhost:5678').rstrip('/')
FORM_URL, API_URL = BASE_URL + '/form/' + FORM_PATH, BASE_URL + '/webhook/seo-keyword-check'
SMTP = {'smtp': {'id': 'SEOcredSmtpGmail', 'name': 'Gmail SMTP (SEO Agent)'}}
DFS = {'httpBasicAuth': {'id': 'SEOcredDataForSE', 'name': 'DataForSEO'}}
from env_settings import SENDER, BRAND, OPS_EMAIL, SA_EMAIL   # from n8n/.env at build time (run apply_env.py after editing .env)

def wf(wid, name, nodes, conns, settings=None):
    return {'id': wid, 'name': name, 'active': False, 'settings': {'executionOrder': 'v1', 'errorWorkflow': 'SEOagentErrHandl', 'executionTimeout': 1800, 'saveDataErrorExecution': 'all', 'saveDataSuccessExecution': 'all', **(settings or {})}, 'tags': [], 'nodes': nodes, 'connections': conns}
def node(name, ntype, ver, params, pos, **extra):
    n = {'parameters': params, 'id': nid(name), 'name': name, 'type': ntype, 'typeVersion': ver, 'position': pos}; n.update(extra); return n
def code(name, src, pos, **extra): return node(name, 'n8n-nodes-base.code', 2, {'jsCode': src}, pos, **extra)
def iff(name, expr, pos):
    return node(name, 'n8n-nodes-base.if', 2.3, {'conditions': {'options': {'caseSensitive': True, 'leftValue': '', 'typeValidation': 'loose', 'version': 3}, 'conditions': [{'id': nid(name + ':c'), 'leftValue': '=' + expr, 'rightValue': '', 'operator': {'type': 'boolean', 'operation': 'true', 'singleValue': True}}], 'combinator': 'and'}, 'looseTypeValidation': True, 'options': {}}, pos)
def sticky(name, content, pos, w, h, color=5): return node(name, 'n8n-nodes-base.stickyNote', 1, {'content': content, 'height': h, 'width': w, 'color': color}, pos)
def link(conns, a, b, out=0):
    outs = conns.setdefault(a, {}).setdefault('main', [])
    while len(outs) <= out: outs.append([])
    outs[out].append({'node': b, 'type': 'main', 'index': 0})
LEDGER_WIRING = {}   # R9: filled in when the Rank Tracker's ledger nodes are added, below

def _unread_alert(wfobj):
    """SERP-GOTO (review H2): Ensure Ops Alerts (Tracker) -> Unread Alert Row (Tracker) -> Unread Alert? (Tracker) -true-> Save Unread Alert
    (Tracker) -> Load Open Alerts (Tracker); -false-> Load Open Alerts (Tracker). The sweep after it (B-A7) sends a row that is due, so the
    alert written here goes out in the same run through the one existing ops alert path (webhook + e-mail), and nothing new sends anything."""
    import ladder_common as _lc
    import uuid as _u
    nodes = {n['name']: n for n in wfobj['nodes']}; conns = wfobj['connections']
    ens, load = 'Ensure Ops Alerts (Tracker)', 'Load Open Alerts (Tracker)'
    assert [t['node'] for l in conns[ens]['main'] for t in l] == [load], 'SERP-GOTO: the Rank Tracker alert sweep is not wired as expected'
    row, iff, save = 'Unread Alert Row (Tracker)', 'Unread Alert? (Tracker)', 'Save Unread Alert (Tracker)'
    nid = lambda n: str(_u.uuid5(_lc._LEDGER_NS, str(wfobj.get('id')) + ':' + n))
    x, y = nodes[ens]['position']
    wfobj['nodes'].append({'parameters': {'jsCode': _rd0('code/Unread_Alert_Row.js')}, 'id': nid(row), 'name': row, 'type': 'n8n-nodes-base.code',
                           'typeVersion': 2, 'position': [x + 60, y + 200], 'onError': 'continueRegularOutput', 'executeOnce': True})
    wfobj['nodes'].append({'parameters': _lc._if_params(str(_u.uuid5(_lc._LEDGER_NS, iff + ':cond')), '{{ !$json.skip }}'), 'id': nid(iff), 'name': iff,
                           'type': 'n8n-nodes-base.if', 'typeVersion': 2.3, 'position': [x + 140, y + 200]})
    wfobj['nodes'].append({'parameters': _lc.dt_upsert_params(_lc.OPS_ALERTS_TABLE, _lc.OPS_ALERTS_COLS, 'alert_key'), 'id': nid(save), 'name': save,
                           'type': _lc.DT_TYPE, 'typeVersion': _lc.DT_VERSION, 'position': [x + 220, y + 200], 'onError': 'continueRegularOutput', 'alwaysOutputData': True})
    conns[ens] = {'main': [[{'node': row, 'type': 'main', 'index': 0}]]}
    conns[row] = {'main': [[{'node': iff, 'type': 'main', 'index': 0}]]}
    conns[iff] = {'main': [[{'node': save, 'type': 'main', 'index': 0}], [{'node': load, 'type': 'main', 'index': 0}]]}
    conns[save] = {'main': [[{'node': load, 'type': 'main', 'index': 0}]]}


def _rp_after_settle(wfobj):
    """F-TRK (2026-12-16, engine review M3, CONTRACTS G2): the rank protection chain (up to ~21 minutes of queue rounds) used to sit between
    Tracker Report and the ledger settle, so the weekly report's callback waited for it and an RP throw lost the callback and the settle.
    Now: Ledger Settle (Tracker) -> [Ledger Join -> Callback first (it sits higher), Settle Run Ledger -> alert sweep, then the RP chain head].
    The chain ends in RP Outcome (an ops alert row per failure) and, when it POSTED a clean reading, its own settle of the SAME ledger row:
    RP Balance End -> Load RP Run Ledger -> RP Ledger Settle (the run's settle code, reading these two) -> Settle RP Run Ledger (by run_id: the
    row is already `done`), so the row holds the whole run's money, the clean readings included (measured list: RP Read Tasks Answers).
    Built at write time, after ledger_mainline and callback_after_settle, so the ledger proof (build_v4.py sections 55 / 59) walks the
    run exactly as before and never into the chain."""
    import ladder_common as _lc
    import uuid as _u
    nodes = {n['name']: n for n in wfobj['nodes']}; conns = wfobj['connections']
    head, settle, settle_code = 'Ensure RP Readings Table (Tracker)', 'Settle Run Ledger (Tracker)', 'Ledger Settle (Tracker)'
    bal0, led0, spent = 'DFS Balance End (Tracker)', 'Load Run Ledger (Tracker)', 'RP Spent? (Tracker)'
    bal, led, code_, upd = 'RP Balance End (Tracker)', 'Load RP Run Ledger (Tracker)', 'RP Ledger Settle (Tracker)', 'Settle RP Run Ledger (Tracker)'
    for nm in (head, settle, settle_code, bal0, led0, spent, 'Ledger Join (Tracker)'):
        assert nm in nodes, 'M3: ' + nm + ' is missing from the Rank Tracker'
    assert not any(t['node'] == head for o in conns.values() for l in (o.get('main') or []) for t in (l or [])), 'M3: the RP chain head is already fed'
    # the callback branch runs before the settle branch (n8n v1: the higher node of one output first), so the chain can never hold it up
    assert nodes['Ledger Join (Tracker)']['position'][1] < nodes[settle]['position'][1], 'M3: the callback no longer runs before the settle branch'
    assert [t['node'] for t in conns[settle_code]['main'][0]] == [settle, 'Ledger Join (Tracker)'] or set(t['node'] for t in conns[settle_code]['main'][0]) == {settle, 'Ledger Join (Tracker)'}, 'M3: the settle feeds something new'
    sx, sy = nodes[spent]['position']
    nid_ = lambda n: str(_u.uuid5(_lc._LEDGER_NS, str(wfobj.get('id')) + ':' + n))
    cp = lambda src, name, pos, **kw: {**{k: v for k, v in json.loads(json.dumps(nodes[src])).items()}, 'id': nid_(name), 'name': name, 'position': pos, **kw}
    js = nodes[settle_code]['parameters']['jsCode']
    for a, b in (("const BAL_END = '" + bal0 + "';", "const BAL_END = '" + bal + "';"), ("const LEDGER = '" + led0 + "';", "const LEDGER = '" + led + "';")):
        assert js.count(a) == 1, 'M3: the settle code does not name ' + a
        js = js.replace(a, b, 1)
    js = ('// F-TRK (2026-12-16, review M3): the run\'s settle code, run again after rank protection posted clean readings, with its own balance\n'
          '// reading and ledger rows, so the row holds the whole run\'s money (Tracker Report + RP Read Tasks Answers, each task once by id).\n' + js)
    upd_n = cp(settle, upd, [sx + 880, sy])
    f = upd_n['parameters']['filters']['conditions']
    assert [c['keyName'] for c in f] == ['run_id', 'status'], 'M3: Settle Run Ledger no longer filters on run_id + status'
    upd_n['parameters']['filters']['conditions'] = [c for c in f if c['keyName'] == 'run_id']   # the row is `done` since the first settle
    new = [cp(bal0, bal, [sx + 220, sy]), cp(led0, led, [sx + 440, sy]),
           {'parameters': {'jsCode': js}, 'id': nid_(code_), 'name': code_, 'type': 'n8n-nodes-base.code', 'typeVersion': 2, 'position': [sx + 660, sy],
            'executeOnce': True, 'onError': 'continueRegularOutput'}, upd_n]
    for n in new: wfobj['nodes'].append(n)
    conns[settle]['main'][0] = conns[settle]['main'][0] + [{'node': head, 'type': 'main', 'index': 0}]
    o = conns.setdefault(spent, {}).setdefault('main', [])
    while len(o) < 2: o.append([])
    o[0] = [{'node': bal, 'type': 'main', 'index': 0}]
    for a, b in ((bal, led), (led, code_), (code_, upd)): conns[a] = {'main': [[{'node': b, 'type': 'main', 'index': 0}]]}


def write(wfobj, fname):
    # R17 (2026-10-14, FIX_PLAN §3.12): the reserve chain goes on the MAIN path, now that every connection of this workflow is made
    if wfobj.get('name') in LEDGER_WIRING:
        _w = LEDGER_WIRING[wfobj['name']]
        _declared = list(_w['settle_from'])   # R115: the report ends this workflow declared, before ledger_mainline adds the loose ends
        ledger_mainline(wfobj, _w)
        if 'Has Callback (Tracker)?' in {n['name'] for n in wfobj['nodes']}:   # R115 (2026-10-16): the Rank Tracker's callback waits for its settle and carries it
            monitor_cost.callback_after_settle(wfobj, _w, 'Has Callback (Tracker)?', 'POST Progress', V5, _declared)
        if 'Ensure Ops Alerts (Tracker)' in {n['name'] for n in wfobj['nodes']}:
            _unread_alert(wfobj)   # SERP-GOTO (2026-11-08, review H2): one ops alert when a position could not be told twice in a row
        if 'Ensure RP Readings Table (Tracker)' in {n['name'] for n in wfobj['nodes']}:
            _rp_after_settle(wfobj)   # F-TRK (2026-12-16, review M3): rank protection runs after the report, the callback and the settle
    url_lint.check(wfobj, wfobj.get('name') or fname)   # D15: no node builds a site URL by hand (url_lint.py)
    retry_lint.check(wfobj, wfobj.get('name') or fname)   # G1: every external HTTP node carries the retry rule (retry_lint.py)
    for _n in wfobj['nodes']:   # e-mails retry a transient SMTP / DNS failure (live finding 2026-10-02: EAI_AGAIN smtp.gmail.com)
        if _n['type'] == 'n8n-nodes-base.emailSend': _n.update({'retryOnFail': True, 'maxTries': 3, 'waitBetweenTries': 5000})
    names = {n['name'] for n in wfobj['nodes']}
    for src, outs in wfobj['connections'].items():
        assert src in names, src
        for lst in outs['main']:
            for t in lst: assert t['node'] in names, t['node']
    json.dump([wfobj], open(os.path.join(OUT, fname), 'w'), indent=2, ensure_ascii=False)
    os.makedirs(CODE, exist_ok=True)
    for n in wfobj['nodes']:
        if n['type'] == 'n8n-nodes-base.code': open(os.path.join(CODE, re.sub(r'[^A-Za-z0-9_.-]+', '_', n['name']) + '.js'), 'w').write(n['parameters']['jsCode'])
    print('wrote', fname + ':', len(wfobj['nodes']), 'nodes')

# =============================================================================
# 1. SEO Agent — Rank Tracker (weekly; recommend-only)
# =============================================================================
DFS_HTTP = {'method': 'POST', 'url': '={{ $json.endpoint }}', 'authentication': 'genericCredentialType', 'genericAuthType': 'httpBasicAuth', 'sendBody': True, 'specifyBody': 'json', 'jsonBody': '={{ JSON.stringify($json.body) }}', 'options': {'batching': {'batch': {'batchSize': 1, 'batchInterval': 300}}, 'timeout': 90000}}
tracker_report = rd('code/Tracker_Report.js').replace('__FORM_URL__', FORM_URL).replace('__API_URL__', API_URL)
N = []; C = {}
# 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §4.8): no Monday cron - each website's own cycle runs the Rank Tracker (job 3) for that website only,
# through *Manual Run* with the cycle payload; an on-demand Manual Run with { domain | site_id } checks that website only too (Tracker Plan).
N.append(node('Manual Run', 'n8n-nodes-base.executeWorkflowTrigger', 1.2, {'inputSource': 'passthrough'}, [0, 220]))
N.append(node('Ensure Ladder Table', DT_TYPE, DT_VERSION, dt_create_params(LADDER_TABLE, LADDER_COLS), [240, 100], onError='continueRegularOutput'))
N.append(node('Ensure History Table', DT_TYPE, DT_VERSION, dt_create_params(HISTORY_TABLE, HISTORY_RP_COLS), [460, 100], onError='continueRegularOutput'))   # RP C1.3: + read_method
N.append(node('Load Ladders', DT_TYPE, DT_VERSION, dt_get_all_params(LADDER_TABLE), [680, 100], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
N.append(node('Load History', DT_TYPE, DT_VERSION, dt_get_all_params(HISTORY_TABLE), [900, 100], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# v4.8: publish dates for the Stuck flag. R1 (2026-10-13): every row, not only the published ones — the report must be able to tell a page that
# was really written (`written`) from a ladder row that only says `writing` (live: it told the owner to publish a page nobody had written).
N.append(node('Load Content Log (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_params(LOG_TABLE), [1010, 260], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# D11 (2026-10-12, FIX_PLAN): the site's page inventory, so the next step never says "publish it" for a search a live page already answers
N.append(node('Ensure Pages Table (Tracker)', DT_TYPE, DT_VERSION, dt_create_params(PAGES_TABLE, PAGES_COLS), [1010, 400], onError='continueRegularOutput'))
N.append(node('Load Pages (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_params(PAGES_TABLE), [1120, 400], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# G6 (2026-10-12, FIX_PLAN): the site's competitors, so each check records the competitors' positions and the share of voice from the
# same SERP answer. The one site model merges seo_monitors.competitors with the seo_sites model column (SITE_MODEL_SPEC.md).
N.append(node('Ensure Sites Table (Tracker)', DT_TYPE, DT_VERSION, dt_create_params(SITES_TABLE, SITES_COLS), [1010, 540], onError='continueRegularOutput'))
N.append(node('Load Sites (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_params(SITES_TABLE), [1120, 540], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
N.append(node('Ensure Monitors Table (Tracker)', DT_TYPE, DT_VERSION, dt_create_params(MONITORS_TABLE, MONITORS_COLS), [1010, 680], executeOnce=True, onError='continueRegularOutput'))   # B6-14: it now follows the query rows, so once
N.append(node('Load Monitors (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_params(MONITORS_TABLE), [1120, 680], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# B6-14 (2026-10-16, benchmark area 6): the site's own Search Console impressions per query (seo_query_history, written weekly by the Site
# Tracker) weigh the share of voice across a ladder's keywords. The table only grows (one row per site, query and week), so the newest
# rows are enough: Tracker Report keeps the newest 28-day period per domain and says when a site has none.
# RP fix-kit2 (2026-12-16, REVIEW_VERIFY M-1): per WEBSITE, as the app reads it (its domain, the newest RPT.DROP.g_rows_per_site rows, newest period
# first): Query Scope (Tracker) gives one item per website of the run and the load runs once per item, so the drop rule's Search Console figure
# comes from the same rows on both sides (the platform-wide newest 5000 left a site's rows out once the platform grew).
_q_rows_site = int(re.search(r'g_rows_per_site: (\d+)', rd('code/_rp_tracker.js')).group(1))
assert _q_rows_site == 4000, 'M-1: the Rank Tracker reads a different number of query rows per website than the app (4000)'
_q_load_t = dt_get_where_params(QUERY_TABLE, 'domain', 'eq', '={{ $json.domain }}')
_q_load_t.update({'returnAll': False, 'limit': _q_rows_site, 'orderBy': True, 'orderByColumn': 'period_end', 'orderByDirection': 'DESC'})
N.append(node('Ensure Query Table (Tracker)', DT_TYPE, DT_VERSION, dt_create_params(QUERY_TABLE, QUERY_COLS), [900, 540], executeOnce=True, onError='continueRegularOutput'))
N.append(code('Query Scope (Tracker)', rd('code/Query_Scope_Tracker.js'), [790, 610], executeOnce=True, onError='continueRegularOutput'))
N.append(node('Load Query History (Tracker)', DT_TYPE, DT_VERSION, _q_load_t, [900, 680], alwaysOutputData=True, onError='continueRegularOutput'))
# R90 (2026-10-16, re-rating 2026-10-15): the fit gate of the stored rungs is given the names AI uses for other companies, as Ladder Pool
# and Rank Keywords already are (seo_cache rows of kind 'ai', key ai_brands:<site_id>, written by the AI Visibility Tracker)
N.append(node('Load AI Brands (Tracker)', DT_TYPE, DT_VERSION, dt_get_where_params(CACHE_TABLE, 'kind', 'eq', 'ai'), [1120, 820], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# section 189 (production review 2026-11-12, S2-07): the ladder's own state on the Pipeline page (seo_ladder_settings: paused / archived), so the
# report of a ladder the owner paused gives no "write this" advice
N.append(node('Ensure Ladder Settings Table (Tracker)', DT_TYPE, DT_VERSION, dt_create_params(LADDER_SETTINGS_TABLE, LADDER_SETTINGS_COLS), [1010, 960], executeOnce=True, onError='continueRegularOutput'))
N.append(node('Load Ladder Settings (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_params(LADDER_SETTINGS_TABLE), [1120, 960], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# build section 194 (client report 2026-11-17, F10): the daily watch's redirects and confirmed moves, so the report treats an address and the
# address it moved to permanently as one page (no false "Google ranks a different page of yours")
N.append(node('Load Page Watch (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_params(PAGE_WATCH_TABLE), [1120, 1100], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# CR26 (client report 2026-11-26, build section 207): Google's state of each page (seo_index_pages, written daily by Index coverage: indexed, last
# crawl, impressions, internal links in, improved_at), so the report gives a page we published or improved recently time to settle (SP.settle)
# and says why; no row (a website without Index coverage) = the 28-day floor alone. The table is Index coverage's: no Ensure node here.
N.append(node('Load Index Pages (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_params(INDEX_PAGES_TABLE), [1120, 1240], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# rank protection (package E2, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C2 / C1.2): the switch (seo_rank_protect, every row: a few per
# site), the kill switch (seo_cache rp:kill; unread = killed) and the RP state of each search of the site the start names (seo_keyword_state,
# written by the Site Tracker). Read only; the tables are other packages' (G3), so no Ensure here: an unread table is off / killed / no hold.
RP_SITE_SCOPE = ("={{ ((t) => String(t.site_id || '').trim() || (String(t.domain || '').trim() ? 'site_' + String(t.domain).toLowerCase().trim()"
                 ".replace(/^https?:\\/\\//, '').replace(/^www\\./, '').replace(/[\\/?#].*$/, '').replace(/[^a-z0-9]+/g, '-') : '%'))"
                 "(Object.assign({}, $('Manual Run').first().json || {}, ($('Manual Run').first().json || {}).body || {})) }}")
RP_SITE_EQ = ('site_id', "={{ (" + RP_SITE_SCOPE[4:-3] + ") === '%' ? 'like' : 'eq' }}", RP_SITE_SCOPE)   # n8n's `like` is CONTAINS: one named site is `eq`
N.append(node('Load Rank Protect (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_params(RANK_PROTECT_TABLE), [1230, 1100], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
N.append(node('Load RP Kill (Tracker)', DT_TYPE, DT_VERSION, dt_get_where_params(CACHE_TABLE, 'key', 'eq', 'rp:kill'), [1340, 1100], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
N.append(node('Load Keyword State (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_where_params(KEYWORD_STATE_TABLE, [RP_SITE_EQ]), [1450, 1100], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
N.append(code('Tracker Plan', rd('code/Tracker_Plan.js'), [1120, 100]))
N.append(iff('Any Checks?', '{{ !$json.nothing_to_do }}', [1340, 100]))
N.append(node('SERP Check', 'n8n-nodes-base.httpRequest', 4.5, DFS_HTTP, [1560, 0], credentials=DFS, onError='continueRegularOutput', **retry_lint.RETRY))
N.append(code('Parse Positions', rd('code/Parse_Positions.js'), [1780, 0]))
N.append(node('Save History', DT_TYPE, DT_VERSION, dt_insert_params(HISTORY_TABLE, HISTORY_RP_COLS), [2000, 0], onError='continueRegularOutput'))   # RP C1.3: + read_method
N.append(code('Tracker Report', tracker_report, [2220, 0], executeOnce=True))
# R87 (2026-10-16): what the report set aside is written back on its seo_ladders row (status set_aside + the reason), so the Content
# Cadence and the app stop treating a paused ladder's rungs as pages to write (exec 632 set the head aside, exec 638 queued four rungs)
N.append(code('Tracker Ladder Marks', rd('code/Tracker_Ladder_Marks.js'), [2440, 300]))
N.append(iff('Any Tracker Marks?', '{{ !$json.skip }}', [2660, 300]))
N.append(node('Mark Set Aside (Tracker)', DT_TYPE, DT_VERSION, dt_update_params(LADDER_TABLE, LADDER_COLS, [('ladder_id', '={{ $json.ladder_id }}'), ('keyword', '={{ $json.keyword }}')],
    {'status': '={{ $json.status }}', 'status_note': '={{ $json.status_note }}'}), [2880, 300], alwaysOutputData=True, onError='continueRegularOutput'))
N.append(iff('Has Report?', '{{ !$json.nothing_to_do }}', [2440, 0]))
N.append(iff('Has Email (Tracker)?', '{{ !!$json.email }}', [2660, -100]))
N.append(node('Send Progress Email', 'n8n-nodes-base.emailSend', 2.1, {'fromEmail': SENDER, 'toEmail': '={{ $json.email }}', 'subject': '={{ $json.subject }}', 'emailFormat': 'html', 'html': '={{ $json.html }}', 'options': {'appendAttribution': False}}, [2880, -100], credentials=SMTP, onError='continueRegularOutput'))
N.append(iff('Has Callback (Tracker)?', '{{ !!$json.callback_url }}', [2660, 120]))
N.append(node('POST Progress', 'n8n-nodes-base.httpRequest', 4.5, {'method': 'POST', 'url': '={{ $json.callback_url }}', 'sendBody': True, 'specifyBody': 'json', 'jsonBody': "={{ JSON.stringify({ status: 'progress', stage: 'rank_tracker', request_id: $json.request_id || null, ladder_id: $json.ladder_id, domain: $json.domain, watchlist: !!$json.watchlist, site_id: $json.site_id || null, not_checked: $json.not_checked || [], set_aside: $json.set_aside || [], head_keyword: $json.head_keyword, checked_at: $json.checked_at, positions: $json.positions, rungs: $json.rungs, gains: $json.gains, drops: $json.drops, confirmed_drops: $json.confirmed_drops || [], ...($json.read_method_note ? { read_method_note: $json.read_method_note, not_compared_reads: $json.not_compared_reads || [] } : {}), serp_summary: $json.serp_summary, moves: $json.moves || [], move_summary: $json.move_summary || null, own_gains: $json.own_gains || [], own_drops: $json.own_drops || [], moved_with_page: $json.moved_with_page || [], not_compared_moves: $json.not_compared_moves || [], next_step: $json.next_step, links_to_add: $json.links_to_add || [], api_body: $json.api_body, done: $json.done, won: !!$json.won, stuck: !!$json.stuck, run_ledger: $json.run_ledger || null, ...($json.trigger === 'cycle' ? { trigger: 'cycle', cycle_key: $json.cycle_key || null, cycle_date: $json.cycle_date || null, cycle_week: $json.cycle_week || null } : {}) }) }}", 'options': {'timeout': 20000}}, [2880, 120], onError='continueRegularOutput'))
N.append(node('Nothing To Track', 'n8n-nodes-base.noOp', 1, {}, [1560, 260]))
N.append(sticky('Note', f"""## SEO Agent — Rank Tracker
Runs **once a week in each website's own cycle** (job 3; *Manual Run* `{{ trigger: 'cycle', domain, site_id, cycle_key, job, monthly, scheduled_for, request_id }}`: that website's ladders and keywords only, a paused website honoured) and on demand through *Manual Run* (`{{ domain | site_id }}`: that website only; with neither, every ladder). Reads every ladder from the Data Table `{LADDER_TABLE}` (written by the ladder mode of SEO Agent v4; both tables are created on first use), checks the Google top 50 for each page's primary keyword and the head term (DataForSEO SERP live, about $0.015 per keyword; a 9-page ladder costs about $0.60 per month), appends `{HISTORY_TABLE}`, and sends one progress e-mail / callback per ladder: positions vs the previous check, rungs in the top 10 / top 3, drops of 5+ positions, and the **recommended next rung** with a form link and a ready-to-send API body (recommend-only mode).
Guardrails: at most 15 keywords per ladder and 120 checks per run; once its top page has held the top 3 for 4 consecutive checks (failed checks skipped) a ladder is **won** and checked **monthly** (main keyword + published pages, v4.8) so a drop is noticed; a drop below the top 3 brings it back to weekly checks.
v4.8: the callback carries display-only flags per ladder for the web app (the e-mail is unchanged): `won` (main keyword in the top 3 in each of the last 4 checks, this one included) and `stuck` (pages published, the first 8+ weeks ago — dates from `{LOG_TABLE}` — and none improved its position over the last 8 weeks).
**v4.16 (G6, 2026-10-12 system review): the whole results page, from the same call.** Every check now stores what the page showed — AI Overview (shown, and whether it cites us), featured snippet, People Also Ask, local pack, video, shopping —, the **top-10 domains with their positions**, the **tracked competitors' positions** (`{MONITORS_TABLE}` + the `{SITES_TABLE}` model column, merged by the one site model), a **share of voice** modelled on a published CTR curve, and a compact **snapshot of the top 10** (URLs + trimmed titles) as proof of the reading (`v5/code/_rank_serp.js`; columns `device` / `features_json` / `competitors_json` / `snapshot_json` / `share_of_voice`). All of it is free: it comes out of the SERP answer the check already pays for.
The only new spend is the **mobile check** of the ladder's main keywords (top rung + main page, at most 2 a ladder, once a week; a run started by hand inside 6 days reuses the last one): one more depth-50 call each, the measured **$0.015**, so about **$0.13 a month** for a ladder next to the ~$0.60 it costs today. Only 13% of sites hold the same position on both devices (Semrush, 50k keywords), so a desktop-only position is one most visitors never see. A **won** ladder's mobile check follows its monthly rhythm.
Wording rules: a call that failed stores `unavailable` and leaves every flag null — "check again", exactly as position -1, never "no AI Overview"; an AI Overview Google loads asynchronously comes back without its sources (loading them costs extra, which we do not buy), so "cites you" is then **unknown**, never "no"; the share of voice always travels with the sentence that says it is modelled, not measured clicks.
**v4.17 (B6-7, 2026-10-15): the keywords YOU named are watched too.** `{SITES_TABLE}.keywords` - the list from the tracking form or "Track my site" - is a second source beside the ladders, reported as its own weekly mail ("[Tracked keywords] ...") with the same depth: position, the reading's date, share of voice, how much the results page itself moved, who is above you. **Read first, buy second:** a results page the weekly site check already read less than 10 days ago is read, not bought again, and a keyword that is also a ladder rung is checked once, with the ladder. What is bought is capped at **10 a website and 30 a run**, oldest reading first (the measured $0.015 each, so at most ~$0.15 a website a week), and every keyword the cap did not reach is named with the cap and its last reading. The same keyword rule that guards the stored rungs runs over the list, so a competitor's brand typed into a form is set aside with its reason instead of being tracked. Its readings are stored under `watch_<site_id>`.
**B6-6 / B6-8 / B6-10 / B6-14 (2026-10-16):** the stored reading keeps how many of the site's own pages the answer held (`own_n`, and `own` when two or more), so **two of your pages on one results page** are named with the one Google prefers today; a move of 5+ places is called **your page's own** only when the other results held among themselves and the move beats their average move (else "moved with the results page", or "not compared" with no verdict); **who took the place** names the domains above the target URL now that were not above it in the previous reading; the share of voice across keywords is **weighted by the site's own Search Console impressions** (`{QUERY_TABLE}`, newest period) and says so, or is the unweighted mean, labelled.
Form: {FORM_URL} · API: {API_URL}""", [-40, -560], 1000, 600))
for a, b in [('Manual Run', 'Ensure Ladder Table'), ('Ensure Ladder Table', 'Ensure History Table'), ('Ensure History Table', 'Load Ladders'), ('Load Ladders', 'Load History'), ('Load History', 'Load Content Log (Tracker)'), ('Load Content Log (Tracker)', 'Ensure Pages Table (Tracker)'), ('Ensure Pages Table (Tracker)', 'Load Pages (Tracker)'),
                 ('Load Pages (Tracker)', 'Ensure Sites Table (Tracker)'), ('Ensure Sites Table (Tracker)', 'Load Sites (Tracker)'),
                 ('Load Sites (Tracker)', 'Ensure Query Table (Tracker)'), ('Ensure Query Table (Tracker)', 'Query Scope (Tracker)'), ('Query Scope (Tracker)', 'Load Query History (Tracker)'),   # B6-14, fix-kit2 M-1
                 ('Load Query History (Tracker)', 'Ensure Monitors Table (Tracker)'), ('Ensure Monitors Table (Tracker)', 'Load Monitors (Tracker)'),
                 ('Load Monitors (Tracker)', 'Load AI Brands (Tracker)'), ('Load AI Brands (Tracker)', 'Ensure Ladder Settings Table (Tracker)'), ('Ensure Ladder Settings Table (Tracker)', 'Load Rank Protect (Tracker)'), ('Load Rank Protect (Tracker)', 'Load RP Kill (Tracker)'), ('Load RP Kill (Tracker)', 'Load Keyword State (Tracker)'), ('Load Keyword State (Tracker)', 'Load Page Watch (Tracker)'), ('Load Page Watch (Tracker)', 'Load Index Pages (Tracker)'), ('Load Index Pages (Tracker)', 'Load Ladder Settings (Tracker)'), ('Load Ladder Settings (Tracker)', 'Tracker Plan'), ('Tracker Plan', 'Any Checks?'),
                 ('Tracker Report', 'Tracker Ladder Marks'), ('Tracker Ladder Marks', 'Any Tracker Marks?'), ('SERP Check', 'Parse Positions'), ('Parse Positions', 'Save History'), ('Save History', 'Tracker Report'), ('Tracker Report', 'Has Report?')]:
    link(C, a, b)
link(C, 'Any Checks?', 'SERP Check', 0); link(C, 'Any Checks?', 'Nothing To Track', 1)
link(C, 'Any Tracker Marks?', 'Mark Set Aside (Tracker)', 0)
link(C, 'Has Report?', 'Has Email (Tracker)?', 0); link(C, 'Has Report?', 'Has Callback (Tracker)?', 0)
link(C, 'Has Email (Tracker)?', 'Send Progress Email', 0); link(C, 'Has Callback (Tracker)?', 'POST Progress', 0)
# G6 (2026-10-12, FIX_PLAN): the two kits the tracker path needs must really be inlined (a left-over placeholder would ship a broken node),
# and the row Save History receives must be exactly the table's columns (the Data Table node auto-maps every input field).
_tracker_nodes = {n['name']: n['parameters'].get('jsCode', '') for n in N if n['type'] == 'n8n-nodes-base.code'}
for _n in ('Parse Positions', 'Tracker Report'):
    assert 'const RS = (() => {' in _tracker_nodes[_n], _n + ': the results-page kit (_rank_serp.js) is not inlined'
    assert 'const aioObserved' in _tracker_nodes[_n], _n + ': the observation rules (_serp_obs.js) are not inlined'
assert 'const SM = (() => {' in _tracker_nodes['Tracker Plan'], 'Tracker Plan: the site model kit is not inlined (needed for the competitor list)'
assert _tracker_nodes['Tracker Report'].count('const MV = (() => {') == 1 and 'MV.samePage(ru' in _tracker_nodes['Tracker Report'], 'section 194: the Rank Tracker report does not treat a page and its permanent move as one page'
assert not any(m in src for src in _tracker_nodes.values() for m in ('/*__MOVES__*/', '/*__RANK_SERP__*/', '/*__SERP_OBS__*/', '/*__SITE_MODEL__*/', '/*__ANCHOR__*/', '/*__REPLAN__*/', '/*__FIT_GATE__*/', '/*__RANK_STATE__*/', '/*__RP_TRACKER__*/', '/*__READ_METHOD__*/', '/*__SERP_URL__*/')), 'kit placeholder left in the Rank Tracker'
# G32 (2026-10-13, FIX_PLAN): the stuck ladder's re-plan proposal, and the proof that it only proposes
assert 'const RP = (() => {' in _tracker_nodes['Tracker Report'], 'Tracker Report: the re-plan kit (_replan.js) is not inlined'
assert 'RP.propose(' in _tracker_nodes['Tracker Report'] and 'RP.block(replan)' in _tracker_nodes['Tracker Report'], 'Tracker Report: the re-plan proposal is not built or not shown'
assert 'applied: false' in _tracker_nodes['Tracker Report'], 'G32: a re-plan must say that nothing was applied'
# R16 (2026-10-13, FIX_PLAN §3.11, build_v4.py section 53): a stored rung that names another company is set aside, not checked and not reported as a page to write
assert 'const fitStored = ' in _tracker_nodes['Tracker Plan'] and 'fitStored(p, { ...fitCtx, serp: RS.serpHosts(' in _tracker_nodes['Tracker Plan'], 'R16 / R90: the Rank Tracker does not run the fit gate over the stored rungs with their stored results page'
# R90 / R87 (2026-10-16): the gate of the stored rungs sees the ladder's stored results pages, the learned AI brands and a paused head
assert 'const RS = (() => {' in _tracker_nodes['Tracker Plan'] and 'serp_domains' in _tracker_nodes['Tracker Plan'] and "$('Load AI Brands (Tracker)')" not in _tracker_nodes['Tracker Plan'] and "rowsOf('Load AI Brands (Tracker)')" in _tracker_nodes['Tracker Plan'], 'R90: the plan does not give the gate the ladder\'s stored results pages and the AI brand names'
assert 'pausedLadders.push(headAside)' in _tracker_nodes['Tracker Plan'] and 'paused_ladders: pausedLadders' in _tracker_nodes['Tracker Plan'], 'R87: a ladder whose head is set aside still buys checks for its rungs'
assert "RS.serpHosts(r.result, 10)" in _tracker_nodes['Tracker Report'] and '[...(s.above || []), ...(s.competitors || [])]' not in _tracker_nodes['Tracker Report'], 'R87: the report counts every domain of the results page twice again'
assert "action: 'paused'" in _tracker_nodes['Tracker Report'] and 'ladder_marks' in _tracker_nodes['Tracker Report'] and 'Set aside by this week' in _tracker_nodes['Tracker Report'], 'R87: a set-aside head does not pause its ladder, or the report does not tell a checked keyword from an unchecked one'
assert "'top page not yet in the top ' + depthAsked" in _tracker_nodes['Tracker Report'] and 'not yet in the top 100' not in _tracker_nodes['Tracker Report'], 'R91: the subject names a depth nobody asked for'
assert 'RS.stableReading(hm, { keyword: it.keyword, domain: ladDomain' in _tracker_nodes['Tracker Report'] and 'RS.stableReading(hmW, { keyword: kw, domain: dom' in _tracker_nodes['Tracker Report']   # RP C1.3: over the same-read-method history (deskHistM), 'R88 / C-4: the two reports compare one keyword against different baselines again (both use RS.stableReading)'
assert "not_ready: !!nr, reasons: nr ? nr.qa_reasons : ''" in _tracker_nodes['Tracker Report'] and 'const pageStep = ' in _tracker_nodes['Tracker Report'], \
    'R111 / C-7: a failed draft is told "publish it" again (the rung text reads the one page state, SM.pageStep)'
assert 'const fitStored = ' in _tracker_nodes['Tracker Report'] and 'serp_domains: doms' in _tracker_nodes['Tracker Report'], 'R16: the Rank Tracker report does not judge the rungs against the results page it just read'
assert 'set_aside_pages' in _tracker_nodes['Tracker Plan'] and 'set_aside_pages' in _tracker_nodes['Tracker Report'] and 'Set aside' in _tracker_nodes['Tracker Report'], 'R16: the set-aside rungs do not reach the report'
for _c, _t in HISTORY_RP_COLS:
    assert _c + ':' in _tracker_nodes['Parse Positions'], 'Parse Positions does not write the seo_rank_history column ' + _c
# ---- R9 (2026-10-13, re-rating): the Rank Tracker reserves and settles a seo_run_ledger row too (exec 505 had none, although the week's SERP
# checks are paid DataForSEO calls). Hung BESIDE *Tracker Plan*: a Data Table node answers with the row it wrote, not with its input. ----
# B6-7 (2026-10-15): the settle takes the figure the in-200 gate MEASURED for exactly these calls instead of the reservation it made.
# *Tracker Report* carries it on its first item as `cost_usd` (Monitor_Ledger_Settle's costOf reads that key); a run whose evidence
# block could not be read carries none, so `measured` stays null and the settle says so rather than inventing a figure.
_lrr, _lrs = monitor_ledger_js(V5, 'rank_tracker', 'Tracker Plan', 'Run Ledger Row (Tracker)', 'Tracker Report')
# the reservation counts CHECKS, not sites, so its own sentence has to say so (INVARIANTS rule 1: a figure carries its basis)
_lrr = _lrr.replace("' site(s) x the per-site figure), DataForSEO $'", "' keyword check(s) x the measured per-check price), DataForSEO $'")
assert 'keyword check(s) x the measured per-check price' in _lrr, 'B6-7: the Rank Tracker ledger row still calls its checks sites'
# rank protection (package E2, C3.1): the reservation adds read_cap x the price of one clean reading for every site in the run's scope that may pay
# (shadow / on, not killed: RPT.reserve), and says so; a run with no such site reserves exactly what it did before
_rp_dfs = "const dfs = +paid.reduce((s, r) => s + (own(r, 'est_dfs_usd') ? n0(r.est_dfs_usd) : (full(r) ? n0(EST.dfs_full) : n0(EST.dfs))), 0).toFixed(4);"
assert _lrr.count(_rp_dfs) == 1, 'E2: the Rank Tracker reservation no longer computes its DataForSEO figure where it did'
_lrr = _lrr.replace(_rp_dfs, _rp_dfs.replace('const dfs = ', 'const dfs0 = ') + "\n"
    + _rd0('code/_rank_state.js').rstrip('\n').replace('/*__RANK_STATE__*/', 'the RANK_STATE marker') + "\n" + _rd0('code/_read_method.js').rstrip('\n') + "\n" + _rd0('code/_rp_cand.js').rstrip('\n') + "\n" + _rd0('code/_rp_tracker.js').rstrip('\n') + "\n"
    "// rank protection (C3.1): the clean readings this run may buy. F-TRK (2026-12-16, review M1 / M2 / L4): the SAME plan RP Read Plan makes,\n"
    "// with nothing read yet (an upper bound): a paused website, a paused / archived / stopped ladder, a search the fit gate refuses and a rung\n"
    "// with no market reserve nothing, and the per-run cap (RPT.CONFIG.max_reads_per_run) caps the money too. A failure here reserves nothing for\n"
    "// rank protection and never fails the run (G2).\n"
    "const __rp = (() => { try { const __a = (n) => { try { return $(n).all().map(i => i.json || {}); } catch (e) { return null; } };\n"
    + _rd0('code/_fit_gate.js').rstrip('\n') + "\n"
    "  const __protect = __a('Load Rank Protect (Tracker)'), __scope = ((__a(PLAN) || [])[0] || {}).scope || {};\n"
    "  const __cands = RPT.candsOf({ protect: __protect, scope: __scope, sites: __a('Load Sites (Tracker)') || [], ladders: __a('Load Ladders') || [], settings: __a('Load Ladder Settings (Tracker)'),\n"
    "    monitors: __a('Load Monitors (Tracker)') || [], gate: { ctx: (c) => FITR.ctx(c), rungs: (rows, ctx, opt) => FITR.rungs(rows, ctx, opt) }, where: 'rank protection (clean readings, reservation)' });\n"
    "  return RPT.reserve({ protect: __protect, kill: __a('Load RP Kill (Tracker)'), cands: __cands, scope: __scope, now: new Date().toISOString() });\n"
    "} catch (e) { return { sites: 0, reads: 0, usd: 0, error: String((e && e.message) || e).slice(0, 200) }; } })();\n"
    "const dfs = +(dfs0 + __rp.usd).toFixed(4);", 1)
_rp_basis = "    ) + (freeRows ? '; ' + freeRows + ' free-only site(s) reserve nothing (no paid API, no model call)' : ''),"
assert _lrr.count(_rp_basis) == 1, 'E2: the Rank Tracker reservation no longer ends its basis where it did'
_lrr = _lrr.replace(_rp_basis, _rp_basis[:-1] + " + (__rp.usd > 0 ? '; includes $' + __rp.usd.toFixed(4) + ' for up to ' + __rp.reads + ' clean readings (rank protection: ' + __rp.sites + ' site(s), read cap x $' + RPT.CONFIG.price_per_read + ' each; paid answers: RP Read Tasks Answers)' : ''),", 1)
# the settle reads the clean readings' measured cost too (RP Read Tasks Answers: the gate's __dfs, each task once by its id). MEASURED itself stays
# 'Tracker Report' (build_v4.py B6-7 pins it); the list of measured nodes gains the paid answers.
_rp_mn = "const MEASURED_NODES = MEASURED.replace(/^!/, '').split('|').map(s => s.trim()).filter(Boolean);"
assert _lrs.count(_rp_mn) == 1, 'E2: the Rank Tracker settle no longer lists its measured nodes where it did'
_lrs = _lrs.replace(_rp_mn, _rp_mn[:-1] + ".concat(['RP Read Tasks Answers']);   // rank protection (E2, C3.1): the clean readings' paid answers", 1)
# RP phase 8 L1 (2026-12-16): the account check said "which agrees" at a 50% gap (the 2-cent floor covers small runs). In the Rank Tracker's
# two settles a gap over RECONCILE_TOLERANCE (10%) of the account's move is never called agreement; it is reported with its size. (The kit
# _cost_cal.js is shared with the main workflow, which this change must not touch, so it is applied to this workflow's copy only.)
_l1_old = "out.within = Math.abs(out.diff_usd) <= Math.max(RECONCILE_FLOOR, out.account_usd * RECONCILE_TOLERANCE);"
assert _lrs.count(_l1_old) == 1, 'L1: the settle no longer judges the account gap where it did'
_lrs = _lrs.replace(_l1_old, _l1_old[:-1] + " && !(out.diff_pct != null && Math.abs(out.diff_pct) > RECONCILE_TOLERANCE * 100);   // RP phase 8 L1: never \"agrees\" past 10%", 1)
N.append(node('Ensure Run Ledger (Tracker)', DT_TYPE, DT_VERSION, dt_create_params(RUN_LEDGER_TABLE, RUN_LEDGER_COLS), [1230, 480], onError='continueRegularOutput', executeOnce=True))
N.append(node('Run Ledger Row (Tracker)', 'n8n-nodes-base.code', 2, {'jsCode': _lrr}, [1450, 480], executeOnce=True))
N.append(node('Reserve Run Ledger (Tracker)', DT_TYPE, DT_VERSION, dt_insert_params(RUN_LEDGER_TABLE, RUN_LEDGER_COLS), [1670, 480], onError='continueRegularOutput', alwaysOutputData=True, executeOnce=True))
N.append(node('Ledger Settle (Tracker)', 'n8n-nodes-base.code', 2, {'jsCode': _lrs}, [1450, 640], executeOnce=True))
N.append(node('Settle Run Ledger (Tracker)', DT_TYPE, DT_VERSION, dt_update_params(RUN_LEDGER_TABLE, RUN_LEDGER_COLS,
    [('run_id', '={{ $execution.id }}'), ('status', 'reserved')],
    # R31 (2026-10-14, FIX_PLAN §3.13): the honest split the settle computes (G23) never reached the row here — only the status and two
    # figures were written back. The same columns build_monitors.py writes are written now.
    {'status': 'done', 'settled_usd': '={{ $json.settled_usd }}', 'dfs_usd': '={{ $json.dfs_usd }}', 'ai_usd': '={{ $json.ai_usd }}',
     'cost_mode': '={{ $json.cost_mode }}', 'measured_usd': '={{ $json.measured_usd }}', 'estimated_usd': '={{ $json.estimated_usd }}',
     'cost_basis': '={{ $json.cost_basis }}'}),
    [1670, 640], onError='continueRegularOutput', alwaysOutputData=True, executeOnce=True))
for a, b in [('Tracker Plan', 'Ensure Run Ledger (Tracker)'), ('Ensure Run Ledger (Tracker)', 'Run Ledger Row (Tracker)'), ('Run Ledger Row (Tracker)', 'Reserve Run Ledger (Tracker)'),
             ('Ledger Settle (Tracker)', 'Settle Run Ledger (Tracker)')]:   # E2: Tracker Report reaches the settle through the RP chain (below)
    link(C, a, b)
LEDGER_WIRING['SEO Agent — Rank Tracker'] = {'mode': 'rank_tracker', 'plan': 'Tracker Plan', 'reserve': 'Run Ledger Row (Tracker)',
                                             'settle': 'Settle Run Ledger (Tracker)', 'settle_from': ['Tracker Report'], 'measured': 'Tracker Report', 'est': LEDGER_EST['rank_tracker'],
                                             'resume': 'After Run Ledger (Tracker)',   # R17 (2026-10-14): hands Tracker Plan's items back
                                             'measured_extra': ['RP Read Tasks Answers']}   # E2 (C3.1): the clean readings' paid answers, read by the settle too
# ---- B-A10 (2026-10-15, INVARIANTS rule 3): the week's rank checks go through the in-200 retry gate ----
# The reading side was already honest (RS.read counts a task error inside a 200 as failed, position -1 is "check again" and never
# "does not rank") — what was missing was the second attempt. A week's position, the trend it feeds and the "won" rule all rest on
# this one call, so a provider-side failure that nobody re-sends is a week of a ladder's history lost for $0.015.
_wf_tracker = wf('SEOagentTracker1', 'SEO Agent — Rank Tracker', N, C, {'executionTimeout': 3600})   # RP E2 (2026-12-16): the weekly work + about 21 minutes of queue rounds
_gt = dfs_gate.splice(_wf_tracker, 'SERP Check', V5, what='the live Google results for the week\'s tracked keywords',
                      unit='keyword check', code_dir=CODE)
retry_lint.record_gate('SEO Agent — Rank Tracker', _gt['chain'])
# and it is SAID: the progress note names what could not be read, so a smaller week is not read as a fall (R19's rule)
_tr9 = next(n for n in _wf_tracker['nodes'] if n['name'] == 'Tracker Report')
_js9 = _tr9['parameters']['jsCode']
_anchor9 = "const plan = $('Tracker Plan').all().map(i => i.json).filter(p => p && !p.nothing_to_do);"
assert _js9.count(_anchor9) == 1, 'B-A10: the Rank Tracker report does not start from the plan any more'
_js9 = _js9.replace(_anchor9, _anchor9 + "\n"
    "// B-A10 (2026-10-15, INVARIANTS rule 3): what the week's checks really did — asked, answered, failed, sent again — read from\n"
    "// the gate's own evidence block. A week measured on fewer keywords than the last one is not a fall, and now it says so.\n"
    "const checkEvidence = (() => { try { return $('SERP Check Answers').first().json.__dfs || null; } catch (e) { return null; } })();", 1)
_sum9 = "head_line: headSerp ? headSerp.line : '', mobile_checked: rowsK.filter(r => (mobiles.get(r.keyword) || {}).fresh).length };"
assert _js9.count(_sum9) == 1, 'B-A10: the Rank Tracker summary does not end where it used to'
_js9 = _js9.replace(_sum9, "head_line: headSerp ? headSerp.line : '', mobile_checked: rowsK.filter(r => (mobiles.get(r.keyword) || {}).fresh).length,\n"
    "    checks: checkEvidence ? { asked: checkEvidence.asked, read: checkEvidence.checked, failed: checkEvidence.failed,\n"
    "      sent_again: checkEvidence.retried, answered_on_retry: checkEvidence.retry_answered, unavailable: checkEvidence.unavailable,\n"
    "      note: checkEvidence.note || '', cost_usd: checkEvidence.cost_usd ?? null, cost_basis: checkEvidence.cost_basis || '' } : null };", 1)
_tr9['parameters']['jsCode'] = _js9
assert "$('SERP Check Answers')" in _js9 and 'checks: checkEvidence' in _js9, 'B-A10: the Rank Tracker report cannot see what the checks did'
# ---- B6-1 / B6-2 / B6-3 / B6-5 (2026-10-15, benchmark area 6 - docs/system-review-2026-10-14/BENCH_AREA6_rank_tracking.md) ----
# A position is one reading of one results page at one moment; the leaders answer "what happened on a volatile day" with a
# market-wide index (Semrush Sensor 0-10, AccuRanker's Google Grump over ~1,000,000 keywords). Ours now answers it for THIS
# keyword, measured from the snapshots the check already stores, and every move is printed with it.
_rs6 = _rd0('code/_rank_serp.js')
assert 'const AIO_KEEP = [0.420, 0.492, 0.536,' in _rs6 and 'ORGANIC_LEFT_WITH_AIO' not in _rs6, \
    'B6-1: the share of voice still cuts every position by the flat April 2025 AI Overview factor'
assert 'https://ahrefs.com/blog/ai-overviews-reduce-clicks-update/' in _rs6 and 'December 2025 data (published 2026-02-04)' in _rs6, \
    'B6-1: a measured click loss must carry the study and the date it was measured on'
assert 'const churn = (prev, cur, o) =>' in _rs6 and 'const churnNone = (reason) =>' in _rs6, 'B6-2: the page-movement kit is missing'
assert "churnNone('no earlier reading of this results page is stored" in _rs6, 'B6-2: a missing earlier reading must not come back as no movement'
assert "stated rule, not a measurement" in _rs6, 'B6-2: the still / some / high labels must say they are a rule and not a measurement'
_tr6 = _tracker_nodes['Tracker Report']
for _a6, _m6 in (("const changes = new Map(rowsK.map(r => [r.keyword,", 'B6-2: the report does not measure how much each results page moved'),
                 ('const drops = rowsK.filter(r => r.delta != null && r.delta <= -5).map(withMove);', 'B6-2: a drop is still printed with nothing beside it'),
                 ('const gains = rowsK.filter(r => r.delta != null && r.delta >= 5).map(withMove);', 'B6-2: a gain is still printed with nothing beside it'),
                 ('RS.churnNone(\'no check was bought for this keyword this week', 'B6-2: a keyword nobody checked this week must say so, not report no movement'),
                 ('const updateLine = sinceMarks.length ?', 'B6-3: a Google update inside the compared window is not named'),
                 ('const staleRead = (r) =>', 'B6-2: the "Before" column never says how old it is'),
                 ('const costHtml = (() => {', 'B6-5: the week\'s checks are costed for nobody (criterion 2.14)'),
                 ('serp_change: changes.get(r.keyword) || null', 'B6-2: the movement never reaches the app through the callback'),
                 ("LN.unknown('How much the results page itself moved'", 'B6-2: the new figure has no lineage row for the case where it could not be measured')):
    assert _a6 in _tr6, _m6
assert "page_movement: { compared:" in _tr6 and "labels_basis: RS.CHURN.labels_basis" in _tr6, 'B6-2: the ladder summary carries no movement figure with its basis'
assert 'The provider reported no cost for these calls' in _tr6, 'B6-5: a cost the provider did not report must not be invented'
# ---- B6-7 (2026-10-15, benchmark area 6 - BENCH_AREA6_rank_tracking.md gap G6-8 / section 7, register row B6-7) ----
# A rank tracker tracks whatever keyword list you give it. Ours tracked `seo_ladders` and nothing else, so the thirty searches a
# business names when it sets tracking up were not watched by the tracker bought for exactly that. `seo_sites.keywords` is now a
# second source with its own cap, its own cost line and the same read-path gate; the ladder series is untouched.
_tp7 = next(n for n in _wf_tracker['nodes'] if n['name'] == 'Tracker Plan')['parameters']['jsCode']
_tr7 = next(n for n in _wf_tracker['nodes'] if n['name'] == 'Tracker Report')['parameters']['jsCode']
for _a7, _m7 in (("const kwList = (v) =>", 'B6-7: the plan does not read the keywords the customer named'),
                 ("FITR.rungs(kws.map(k =>", 'B6-7 (INVARIANTS rule 2): a stored keyword reaches a paid check without the fit gate'),
                 ("const wid = 'watch_' + sid;", 'B6-7: a reading of ours cannot be told from the weekly site check\'s'),
                 ("LIMITS.watch_site_days", 'B6-7: the plan would buy a results page the weekly site check already bought'),
                 ("already.has(d + '|' + k)", 'B6-7: a keyword that is both a rung and on the list would be bought twice'),
                 ("max_watch_per_site", 'B6-7: the customer\'s list is unbounded'),
                 ("watchHeld.push(", 'B6-7: a keyword the cap did not reach is dropped without a reason'),
                 ("max_watch_per_run", 'B6-7: one run\'s spend on the customer lists is unbounded')):
    assert _a7 in _tp7, _m7
assert 'protect' not in _tp7.split('FITR.ctx({ own_domain: d')[1].split('})')[0], \
    'B6-7: the customer\'s own keywords are protected from the gate, so the gate can never judge them'
for _a7, _m7 in (("const watchMeta = ((plan[0] || {}).watch) || null;", 'B6-7: the report never sees the customer\'s keyword list'),
                 ("watchlist: true", 'B6-7: the watched keywords are not reported'),
                 ("RS.churnNone('no live reading of this results page is stored", 'B6-7: a keyword nobody read must not come back as no movement'),
                 ("Not checked this week", 'B6-7: the keywords the cap did not reach are not named'),
                 ("Set aside by the keyword rule", 'B6-7: a set-aside keyword is not shown with its reason'),
                 ("No check was bought for your keyword list this week", 'B6-7: a week that bought nothing must say so, not invent a cost'),
                 ("The provider reported no cost for these calls, so none is shown.", 'B6-7: a cost nobody reported must not be invented'),
                 ("out[0].json.cost_usd = Number(ev.cost_usd)", 'B6-7 / R28: the run settles its reservation instead of what it measured')):
    assert _a7 in _tr7, _m7
assert "'check again', not \"not ranking\"" in _tr7 or 'that is "check again", not "not ranking"' in _tr7, \
    'B6-7 (INVARIANTS rule 1 / R18): a keyword whose results page could not be read must not read as "not ranking"'
# ---- KW-SERP (2026-10-21, RV-12): the week's checks share ONE results-page reading per search and day with every other path ----
# The tracker asks 50 deep with the AI Overview (Tracker_Plan.js serpBody), so its desktop reading refreshes seo_cache and serves the
# research, the Keyword Check and the ladder (30 deep) for the rest of the day; a check already read 50 deep today is not bought again.
import ladder_common as _lc_sc
_sc_src = _rd0('code/_serp_url.js').rstrip('\n') + '\n' + open(os.path.join(V5, 'code', '_serp_cache.js'), encoding='utf-8').read().rstrip('\n')   # SERP-GOTO: SU travels with SC
_rt_src = open(os.path.join(V5, 'code', '_dfs_retry.js'), encoding='utf-8').read().rstrip('\n')
_wsc = _lc_sc.serp_cache_wrap(_wf_tracker, 'SERP Check', 'Tracker', "(j) => ((Array.isArray(j.body) ? j.body[0] : j.body) || {})",
                              _sc_src, _rt_src, "the live Google results for the week's tracked keywords", 'keyword check')
assert _wsc['dsts'] == ['Parse Positions'], _wsc

# RP phase 8 M1 (2026-12-16): the live SERP reads now resolve goto links (RM.GOTO, _read_method.js), which makes a live task slower (R5:
# 78-163 s). The live SERP nodes wait up to RM.GOTO_TIMEOUT_MS (a client timeout on a task DataForSEO still bills would be money for nothing)
# and send RM.GOTO_BATCH requests at once so the run's length stays about what it was. Values read from the kit, one source.
def _rm_goto_http(wfobj, names, src):
    import re as _re
    _to = int(_re.search(r'const GOTO_TIMEOUT_MS = (\d+);', src).group(1)); _bs = int(_re.search(r'const GOTO_BATCH = (\d+);', src).group(1))
    assert 'const GOTO = true;' in src, 'M1: RM.GOTO is off: the live reads would not identify our page'
    for _n in wfobj['nodes']:
        if _n['name'] in names:
            _o = _n['parameters'].setdefault('options', {})
            assert _o.get('timeout') == 90000 and _o['batching']['batch']['batchSize'] == 1, 'M1: ' + _n['name'] + ' options changed'
            _o['timeout'] = _to; _o['batching']['batch']['batchSize'] = _bs
    assert sum(1 for _n in wfobj['nodes'] if _n['name'] in names) == len(names), 'M1: a live SERP node is missing: ' + str(names)
_rm_goto_http(_wf_tracker, ('SERP Check', 'SERP Check (Retry)'), _rd0('code/_read_method.js'))
assert 'resolve_goto_urls: RM.GOTO' in next(n for n in _wf_tracker['nodes'] if n['name'] == 'Tracker Plan')['parameters']['jsCode'], 'M1: the tracker live body does not resolve goto links'
_tr_sc = next(n for n in _wf_tracker['nodes'] if n['name'] == 'Tracker Report')
_old_sc = "const checkEvidence = (() => { try { return $('SERP Check Answers').first().json.__dfs || null; } catch (e) { return null; } })();"
assert _tr_sc['parameters']['jsCode'].count(_old_sc) == 1, 'KW-SERP: the Rank Tracker report no longer reads the gate evidence where it did'
_tr_sc['parameters']['jsCode'] = _tr_sc['parameters']['jsCode'].replace(_old_sc,
    "const checkEvidence = (() => { try { return $('SERP With Cache (Tracker)').first().json.__dfs || null; } catch (e) { try { return $('SERP Check Answers').first().json.__dfs || null; } catch (e2) { return null; } } })();   // KW-SERP: the checks read earlier today count as read, at no cost")
assert "load_async_ai_overview: true" in next(n for n in _wf_tracker['nodes'] if n['name'] == 'Tracker Plan')['parameters']['jsCode'], 'KW-SERP: the tracker does not ask the shared request shape'
# RP C1.3 (2026-12-16): the tracker reads with resolve_poisoned_results (RM). A results page another path stored today was read without it, so
# the tracker uses only today's readings stored its own way (RM.cacheOk) and marks what it stores (RM.markCache: read_method in the value);
# the other paths ignore the extra field. Only the tracker's own three cache nodes change (the shared kit and the main workflow do not).
_rm_src = _rd0('code/_read_method.js').rstrip('\n') + '\n'
_scn = {n['name']: n for n in _wf_tracker['nodes']}
for _nm, _old, _new in [
        ('SERP Cache Split (Tracker)', "const rows = $input.all().map(i => i.json).filter(r => r && r.key);",
         "const rows = $input.all().map(i => i.json).filter(r => r && r.key).filter(RM.cacheOk);   // RP C1.3: only readings of the tracker's own read method"),
        ('SERP With Cache (Tracker)', "const rows = (() => { try { return $('Load SERP Cache (Tracker)').all().map(i => i.json).filter(r => r && r.key); } catch (e) { return []; } })();",
         "const rows = (() => { try { return $('Load SERP Cache (Tracker)').all().map(i => i.json).filter(r => r && r.key).filter(RM.cacheOk); } catch (e) { return []; } })();   // RP C1.3"),
        ('SERP Cache Rows (Tracker)', "if (r) byKey.set(r.key, r);", "if (r) byKey.set(r.key, RM.markCache(r)); /* RP C1.3: stored with its read method */")]:
    _js = _scn[_nm]['parameters']['jsCode']
    assert _js.count(_old) == 1, 'RP C1.3: ' + _nm + ' no longer reads the cache where it did'
    _scn[_nm]['parameters']['jsCode'] = _rm_src + _js.replace(_old, _new)
# ---- rank protection (package E2, 2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C1.1 / C3): after the existing chain ----
# The weekly live reading and its report are unchanged. Both ends of the run (Tracker Report, Nothing To Track) go through:
#   (C1.1, every site) Load No Market Alerts -> No Market Alert Rows -> No Market Alert? -> Save No Market Alert (one ops alert per ladder whose
#   rungs have no market, read before it is saved so a sent alert is never re-armed);
#   (C3, RP shadow / on only) Ensure RP Readings Table -> Load RP Readings -> RP Read Plan -> Any RP Reads? -> RP Read Tasks (task_post, normal
#   priority, one task per item; in-200 gate, retry_empty off, no node retry) -> RP Read Collect -> Any RP Tasks? -> RP Wait / Get / Check /
#   Pending? (n) for n = 1..20 (the free task_get: first look after 120 s, then every 60 s; ~20 minutes) -> RP Read Parse -> Any RP Rows? -> Save RP Readings
#   -> the settle. Never through _serp_cache.js; nothing is written to seo_rank_history.
import ladder_common as _lc_rp
RP_ROUNDS, RP_FIRST_WAIT, RP_WAIT = 20, 120, 60   # = RPT.CONFIG.rounds / first_wait_s / round_wait_s (asserted below): about 21 minutes of rounds
# (the R5 probe's queue answered in 446-1194 s); the first look waits 120 s, which n8n parks in the database and resumes (a wait over 65 s)
_rpn = {n['name']: n for n in _wf_tracker['nodes']}
_rpC = _wf_tracker['connections']
assert not [t for l in (_rpC.get('Tracker Report') or {}).get('main', []) for t in l if t['node'] == 'Ledger Settle (Tracker)'], 'E2: Tracker Report still feeds the settle directly'
assert not (_rpC.get('Nothing To Track') or {}).get('main'), 'E2: Nothing To Track already leads somewhere'
def _rpadd(n): _wf_tracker['nodes'].append(n); _rpn[n['name']] = n
_rpx, _rpy = 2440, 1500
_rpadd(node('Load No Market Alerts (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_where_params(OPS_ALERTS_TABLE, [('alert_key', 'like', 'rank-nomarket|')]), [_rpx, _rpy], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
_rpadd(code('No Market Alert Rows (Tracker)', _rd0('code/No_Market_Alert_Rows.js'), [_rpx + 220, _rpy], executeOnce=True, onError='continueRegularOutput'))
_rpadd(iff('No Market Alert? (Tracker)', '{{ !$json.skip }}', [_rpx + 440, _rpy]))
_rpadd(node('Save No Market Alert (Tracker)', DT_TYPE, DT_VERSION, dt_upsert_params(OPS_ALERTS_TABLE, OPS_ALERTS_COLS, 'alert_key'), [_rpx + 660, _rpy - 120], alwaysOutputData=True, onError='continueRegularOutput'))
_rpadd(node('Ensure RP Readings Table (Tracker)', DT_TYPE, DT_VERSION, dt_create_params(READINGS_TABLE, READINGS_COLS), [_rpx + 880, _rpy], executeOnce=True, onError='continueRegularOutput', alwaysOutputData=True))
_rpadd(node('Load RP Readings (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_where_params(READINGS_TABLE, [RP_SITE_EQ,
    ('checked_at', 'gte', '={{ new Date(Date.now() - 120 * 864e5).toISOString() }}')]), [_rpx + 1100, _rpy], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
# the carry-over (2026-12-16): the tasks an earlier run paid for that the queue had not returned, collected for free BEFORE anything is bought
_rpadd(code('RP Carry Plan', rd('code/RP_Carry_Plan.js'), [_rpx + 1100, _rpy + 300], executeOnce=True))
_rpadd(iff('Any RP Carry?', '{{ !$json.skip }}', [_rpx + 1320, _rpy + 300]))
_rpadd(node('RP Carry Get', 'n8n-nodes-base.httpRequest', 4.5, {'method': 'GET', 'url': '=https://api.dataforseo.com/v3/serp/google/organic/task_get/advanced/{{ encodeURIComponent($json.task_id) }}',
    'authentication': 'genericCredentialType', 'genericAuthType': 'httpBasicAuth', 'options': {'batching': {'batch': {'batchSize': 20, 'batchInterval': 100}}, 'timeout': 60000}},
    [_rpx + 1540, _rpy + 240], credentials=DFS, onError='continueRegularOutput', **retry_lint.RETRY))
_rpadd(code('RP Carry Parse', rd('code/RP_Carry_Parse.js'), [_rpx + 1760, _rpy + 300], executeOnce=True))
_rpadd(iff('Any RP Carry Rows?', '{{ !$json.skip }}', [_rpx + 1980, _rpy + 300]))
_rpadd(node('Save RP Carry Readings', DT_TYPE, DT_VERSION, dt_upsert_params(READINGS_TABLE, READINGS_COLS, 'key'), [_rpx + 2200, _rpy + 240], alwaysOutputData=True, onError='continueRegularOutput'))
_rpadd(code('RP Read Plan', rd('code/RP_Read_Plan.js'), [_rpx + 1320, _rpy], executeOnce=True))
_rpadd(iff('Any RP Reads?', '{{ !$json.skip }}', [_rpx + 1540, _rpy]))
_rpadd(node('RP Read Tasks', 'n8n-nodes-base.httpRequest', 4.5, {'method': 'POST', 'url': 'https://api.dataforseo.com/v3/serp/google/organic/task_post', 'authentication': 'genericCredentialType',
    'genericAuthType': 'httpBasicAuth', 'sendBody': True, 'specifyBody': 'json', 'jsonBody': '={{ JSON.stringify($json.body) }}',
    'options': {'batching': {'batch': {'batchSize': 1, 'batchInterval': 300}}, 'timeout': 90000}}, [_rpx + 1760, _rpy - 120], credentials=DFS, onError='continueRegularOutput'))
_rpadd(code('RP Read Collect', rd('code/RP_Read_Collect.js'), [_rpx + 2200, _rpy - 120], executeOnce=True))
_rpadd(iff('Any RP Tasks?', '{{ !$json.skip }}', [_rpx + 2420, _rpy - 120]))
_rp_parse_src = rd('code/RP_Read_Parse.js').replace('__ROUNDS__', str(RP_ROUNDS))
_rpadd(code('RP Read Parse', _rp_parse_src, [_rpx + 2640 + 880 * RP_ROUNDS, _rpy], executeOnce=True))
_rpadd(iff('Any RP Rows?', '{{ !$json.skip }}', [_rpx + 2860 + 880 * RP_ROUNDS, _rpy]))
_rpadd(node('Save RP Readings', DT_TYPE, DT_VERSION, dt_upsert_params(READINGS_TABLE, READINGS_COLS, 'key'), [_rpx + 3080 + 880 * RP_ROUNDS, _rpy - 120], alwaysOutputData=True, onError='continueRegularOutput'))
for _a, _b in [('Tracker Report', 'Load No Market Alerts (Tracker)'), ('Nothing To Track', 'Load No Market Alerts (Tracker)'),
               ('Load No Market Alerts (Tracker)', 'No Market Alert Rows (Tracker)'), ('No Market Alert Rows (Tracker)', 'No Market Alert? (Tracker)'),
               ('Save No Market Alert (Tracker)', 'Ledger Settle (Tracker)'), ('Ensure RP Readings Table (Tracker)', 'Load RP Readings (Tracker)'),
               ('Load RP Readings (Tracker)', 'RP Carry Plan'), ('RP Carry Plan', 'Any RP Carry?'), ('RP Carry Get', 'RP Carry Parse'),
               ('RP Carry Parse', 'Any RP Carry Rows?'), ('Save RP Carry Readings', 'RP Read Plan'), ('RP Read Plan', 'Any RP Reads?'), ('RP Read Tasks', 'RP Read Collect'),
               ('RP Read Collect', 'Any RP Tasks?'), ('RP Read Parse', 'Any RP Rows?'), ('Save RP Readings', 'Load RP Alerts (Tracker)')]:
    link(_rpC, _a, _b)
link(_rpC, 'No Market Alert? (Tracker)', 'Save No Market Alert (Tracker)', 0); link(_rpC, 'No Market Alert? (Tracker)', 'Ledger Settle (Tracker)', 1)
link(_rpC, 'Any RP Reads?', 'RP Read Tasks', 0); link(_rpC, 'Any RP Reads?', 'Load RP Alerts (Tracker)', 1)
link(_rpC, 'Any RP Carry?', 'RP Carry Get', 0); link(_rpC, 'Any RP Carry?', 'RP Carry Parse', 1)
link(_rpC, 'Any RP Carry Rows?', 'Save RP Carry Readings', 0); link(_rpC, 'Any RP Carry Rows?', 'RP Read Plan', 1)
link(_rpC, 'Any RP Tasks?', 'RP Read Parse', 1)
link(_rpC, 'Any RP Rows?', 'Save RP Readings', 0); link(_rpC, 'Any RP Rows?', 'Load RP Alerts (Tracker)', 1)
# F-TRK (2026-12-16, review M3): the chain ends in its own outcome (an ops alert row per failure) and its own settle, AFTER the run's report,
# callback and first settle; the head 'Ensure RP Readings Table (Tracker)' is hung behind 'Settle Run Ledger (Tracker)' at write time
# (_rp_after_settle), once ledger_mainline has built the settle chain, so the build's ledger proof never walks into it.
_rpadd(node('Load RP Alerts (Tracker)', DT_TYPE, DT_VERSION, dt_get_all_where_params(OPS_ALERTS_TABLE, [('alert_key', 'like', 'rank-protect-failed|rank-tracker|')]),
    [_rpx + 3300 + 880 * RP_ROUNDS, _rpy], alwaysOutputData=True, executeOnce=True, onError='continueRegularOutput'))
_rpadd(code('RP Outcome (Tracker)', _rd0('code/RP_Outcome.js').replace('__LOAD__', 'Load RP Alerts (Tracker)'), [_rpx + 3520 + 880 * RP_ROUNDS, _rpy], executeOnce=True, onError='continueRegularOutput'))
_rpadd(iff('RP Alert? (Tracker)', '{{ !$json.skip && !$json.error }}', [_rpx + 3740 + 880 * RP_ROUNDS, _rpy]))
_rpadd(node('Save RP Alert (Tracker)', DT_TYPE, DT_VERSION, dt_upsert_params(OPS_ALERTS_TABLE, OPS_ALERTS_COLS, 'alert_key'), [_rpx + 3960 + 880 * RP_ROUNDS, _rpy - 120], alwaysOutputData=True, onError='continueRegularOutput'))
# money: only a run that POSTED a clean reading spent anything after the first settle (the carry-over task_get is free), so only it settles again
_rpadd(iff('RP Spent? (Tracker)', "{{ $('RP Read Tasks').isExecuted }}", [_rpx + 4180 + 880 * RP_ROUNDS, _rpy]))
link(_rpC, 'Load RP Alerts (Tracker)', 'RP Outcome (Tracker)'); link(_rpC, 'RP Outcome (Tracker)', 'RP Alert? (Tracker)')
link(_rpC, 'RP Alert? (Tracker)', 'Save RP Alert (Tracker)', 0); link(_rpC, 'RP Alert? (Tracker)', 'RP Spent? (Tracker)', 1); link(_rpC, 'Save RP Alert (Tracker)', 'RP Spent? (Tracker)')
_rp_prev = ('Any RP Tasks?', 0)
for _r in range(1, RP_ROUNDS + 1):
    _cx = _rpx + 2640 + 880 * (_r - 1)
    _w, _g, _k, _i = 'RP Wait (%d)' % _r, 'RP Get (%d)' % _r, 'RP Check (%d)' % _r, 'RP Pending? (%d)' % _r
    _rpadd(node(_w, 'n8n-nodes-base.wait', 1.1, {'amount': RP_FIRST_WAIT if _r == 1 else RP_WAIT, 'unit': 'seconds'}, [_cx, _rpy - 240], webhookId=nid(_w + ':hook')))
    # the free task_get (a task already paid for at task_post): node-level retry allowed, a fixed /task_get/ address so retry_lint sees it is free;
    # the round loop is its in-200 retry (in200_baseline.json names each round with that reason)
    _rpadd(node(_g, 'n8n-nodes-base.httpRequest', 4.5, {'method': 'GET', 'url': '=https://api.dataforseo.com/v3/serp/google/organic/task_get/advanced/{{ encodeURIComponent($json.task_id) }}',
        'authentication': 'genericCredentialType', 'genericAuthType': 'httpBasicAuth', 'options': {'batching': {'batch': {'batchSize': 20, 'batchInterval': 100}}, 'timeout': 60000}},
        [_cx + 220, _rpy - 240], credentials=DFS, onError='continueRegularOutput', **retry_lint.RETRY))
    _rpadd(code(_k, rd('code/RP_Check.js').replace('__ROUND__', str(_r)).replace('__ROUNDS__', str(RP_ROUNDS)), [_cx + 440, _rpy - 240], executeOnce=True))
    link(_rpC, _rp_prev[0], _w, _rp_prev[1]); link(_rpC, _w, _g); link(_rpC, _g, _k)
    if _r < RP_ROUNDS:
        _rpadd(iff(_i, '{{ !$json.skip }}', [_cx + 660, _rpy - 240])); link(_rpC, _k, _i); link(_rpC, _i, 'RP Read Parse', 1); _rp_prev = (_i, 0)
    else:
        link(_rpC, _k, 'RP Read Parse')
assert retry_lint.is_free_dfs(_rpn['RP Carry Get']), 'E2: the carry-over task_get is not recognised as free'
assert retry_lint.is_free_dfs(_rpn['RP Get (1)']) and not retry_lint.is_free_dfs(_rpn['RP Read Tasks']), 'E2: the free task_get / the paid task_post are not told apart'
_gt_rp = dfs_gate.splice(_wf_tracker, 'RP Read Tasks', V5, what='the clean readings of the protected searches (normal-priority queue)', unit='clean reading',
                         code_dir=CODE, retry_empty=False)
retry_lint.record_gate('SEO Agent — Rank Tracker', _gt_rp['chain'])
# F-TRK (2026-12-16, review M4): task_post CREATES a paid task. The gate's default re-sends any failure with no code or with a code >= 40000,
# so a socket reset / timeout / unreadable answer (code 0) or a 5xxxx after DataForSEO had created (and billed) the task was posted twice.
# Only a definite refusal BEFORE a task exists (a 4xxxx status) is re-sent; everything else is recorded `post_unknown` by RP Read Parse
# (RPT.postOutcome) and blocks a re-buy for read_gap_days (RPT.plan).
_rpn = {n['name']: n for n in _wf_tracker['nodes']}
_rtp = _rpn['RP Read Tasks Retry Plan']['parameters']['jsCode']
_m4_old = "only: (q, f) => !f.code || f.code >= 40000"
assert _rtp.count(_m4_old) == 1, 'M4: the RP Read Tasks retry rule is not where it was'
_m4_at = 'const p = RT.plan(live, answers, { max: 24,'
assert _rtp.count(_m4_at) == 1, 'M4: the RP Read Tasks retry plan call is not where it was'
# no inline `//` comment inside the call: it would swallow the `});` that closes it (CLAUDE.md, one-line edits)
_rtp = _rtp.replace(_m4_at, '// F-TRK M4: only a refusal before the task exists (a 4xxxx) is re-sent, never an unknown answer (code 0, a 5xxxx)\n' + _m4_at, 1)
_rpn['RP Read Tasks Retry Plan']['parameters']['jsCode'] = _rtp.replace(_m4_old, "only: (q, f) => f.code >= 40000 && f.code < 50000", 1)
# F-TRK (2026-12-16, review M3): every RP Code node is isolated (one explicit "not read this week" item, onError as the second net) and every
# RP IF sends such an item down its "nothing to do" branch, so no RP failure can fail the run (G2). The report, the callback and the first
# settle no longer wait for the chain at all: it hangs behind 'Settle Run Ledger (Tracker)' (_rp_after_settle, at write time).
import rp_guard
RP_CODE_T = ['RP Carry Plan', 'RP Carry Parse', 'RP Read Plan', 'RP Read Tasks Retry Plan', 'RP Read Tasks Answers', 'RP Read Collect', 'RP Read Parse'] + ['RP Check (%d)' % _r for _r in range(1, RP_ROUNDS + 1)]
RP_IF_T = ['Any RP Carry?', 'Any RP Carry Rows?', 'Any RP Reads?', 'Any RP Tasks?', 'Any RP Rows?'] + ['RP Pending? (%d)' % _r for _r in range(1, RP_ROUNDS)]
# fix-kit2 L-5 (REVIEW_VERIFY): a crash of the paid answers' node never drops the posts' money from the settle: its isolation item carries the posts
# it could not read, priced at the estimate (extra_est_usd, added to estimated_usd by the cost kit). RP Outcome, the node that turns failures into
# an ops alert row, is isolated too and, when it fails itself, writes that alert row anyway (never silent)
_rp_price = float(re.search(r'price_per_read: ([0-9.]+)', rd('code/_rp_tracker.js')).group(1))
for _nm in RP_CODE_T: rp_guard.isolate(_rpn[_nm], extra_js=rp_guard.paid_estimate_js(['RP Read Tasks', 'RP Read Tasks (Retry)'], _rp_price, 'clean readings') if _nm == 'RP Read Tasks Answers' else None)
for _nm in RP_IF_T: rp_guard.if_expr(_rpn[_nm])
assert 'RP Read Tasks (Retry)' in _rpn and _rpn['RP Read Tasks (Retry)']['type'] == 'n8n-nodes-base.httpRequest', 'L-5: the paid retry node is not where the estimate counts it'
_rpn['RP Outcome (Tracker)']['parameters']['jsCode'] = _rpn['RP Outcome (Tracker)']['parameters']['jsCode'].replace('__RP_NODES__', json.dumps(RP_CODE_T), 1)
rp_guard.isolate(_rpn['RP Outcome (Tracker)'], fail_js=rp_guard.alert_row_js('SEO Agent — Rank Tracker', 'rank-tracker', 'RP Outcome (Tracker)'))
assert '__RP_NODES__' not in _rpn['RP Outcome (Tracker)']['parameters']['jsCode'] and '__LOAD__' not in _rpn['RP Outcome (Tracker)']['parameters']['jsCode']
# the proofs (CONTRACTS C3, C12): the kits are inlined, the rounds match the kit, nothing in the chain reads or writes the results-page cache, the
# paid node carries no node retry (the harness, RPT-7 / RPT-8, proves Save RP Readings is fed exactly READINGS_COLS)
_rp_codes = {n['name']: n['parameters'].get('jsCode', '') for n in _wf_tracker['nodes'] if n['type'] == 'n8n-nodes-base.code'}
for _nm in ('RP Read Plan', 'RP Read Collect', 'RP Read Parse', 'Tracker Report', 'Run Ledger Row (Tracker)', 'RP Check (1)', 'RP Carry Plan', 'RP Carry Parse'):
    assert _rp_codes[_nm].count('const RST = (() => {') == 1 and _rp_codes[_nm].count('const RPT = (() => {') == 1, 'E2: ' + _nm + ' does not inline RST then RPT once'
assert 'rounds: %d, first_wait_s: %d, round_wait_s: %d,' % (RP_ROUNDS, RP_FIRST_WAIT, RP_WAIT) in _rd0('code/_rp_tracker.js'), 'E2: the build rounds differ from RPT.CONFIG'
assert 'var SU = (typeof SU' in _rp_codes['RP Carry Parse'] and all(_rp_codes[_nm].count('const RM = (() => {') == 1 for _nm in ('Tracker Plan', 'Parse Positions', 'Tracker Report', 'RP Read Plan', 'Run Ledger Row (Tracker)')), 'RP C1.3: RM is not inlined once where it is used'
assert 'resolve_poisoned_results: RM.RESOLVE' in _rp_codes['Tracker Plan'] and 'read_method: RM.READ_METHOD' in _rp_codes['Parse Positions'], 'RP C1.3: the live reads do not send or record the read method'
assert 'FITR.rungs(' in _rp_codes['RP Read Plan'] and 'var SU = (typeof SU' in _rp_codes['RP Read Parse'], 'E2: RP Read Plan reads the ladders ungated, or RP Read Parse has no SU'
for _nm in [n['name'] for n in _wf_tracker['nodes']]:
    if _nm.startswith('RP ') or _nm in ('Any RP Reads?', 'Any RP Tasks?', 'Any RP Rows?', 'Save RP Readings'):
        _p = _rpn.get(_nm, {}).get('parameters', {})
        assert 'const SC = (() => {' not in _rp_codes.get(_nm, '') and "prefix: 'serp:'" not in _rp_codes.get(_nm, '') \
            and ((_p.get('dataTableId') or {}).get('value') != CACHE_TABLE), 'E2: ' + _nm + ' touches the results-page cache'
_rp_paid = next(n for n in _wf_tracker['nodes'] if n['name'] == 'RP Read Tasks')
assert not _rp_paid.get('retryOnFail') and not _rp_paid.get('executeOnce'), 'E2: the paid task_post carries a node retry (or one item only)'
retry_lint.check_in200(_wf_tracker)
write(_wf_tracker, 'SEO_Agent_Rank_Tracker.json')
# R31 (2026-10-14): written AFTER the workflow, because ledger_mainline() fills `ai_nodes` (the Claude nodes the settle checks) and
# `balance` (the free account reading) into the wiring entry at write time.
_lw9 = os.path.join(HERE, 'harness', 'ledger_wiring.json')
_lwj = json.load(open(_lw9)) if os.path.exists(_lw9) else {}
_lwj.setdefault('monitors', {}).update(LEDGER_WIRING)
json.dump(_lwj, open(_lw9, 'w'), indent=1, sort_keys=True)
# harness shim (S47): the results-page kit as a runnable script, one call per item
os.makedirs(CODE, exist_ok=True)
open(os.path.join(CODE, '_rank_serp.js'), 'w').write(
    "// harness shim (written by build_ladder_extras.py, G6): the results-page kit — { serp, domain, competitors, device, max } -> what RS reads from one answer\n"
    + _rd0('code/_serp_obs.js').rstrip('\n') + '\n' + _rd0('code/_serp_url.js').rstrip('\n') + '\n' + _rd0('code/_rank_serp.js').rstrip('\n') + "\n"
    "return $input.all().map(i => { const j = i.json || {}; const a = RS.read(j.serp); const mine = RS.ourRank(a, j.domain);\n"
    "  const features = RS.features(a, j.domain); const landscape = RS.landscape(a, j.domain, j.competitors || [], mine.position);\n"
    "  const voice = RS.voice(landscape, features, j.domain, mine.position); const snapshot = RS.snapshot(a, landscape, features, j.device || 'desktop');\n"
    "  return { json: { read: { ok: a.ok, error: a.error, seen_at: a.seen_at, results_count: a.results_count }, rank: mine, types: RS.typeList(a),\n"
    "    features, landscape, voice, snapshot, packed: RS.pack(snapshot, j.max || 1800), chips: RS.featureChips(features),\n"
    "    line: RS.featureLine(features, j.obs || []), method: RS.METHOD, ctr: RS.CTR, aio_keep: RS.AIO_KEEP,\n"
    # B6-2 (2026-10-15, benchmark area 6): how much the results page itself moved, from the two stored snapshots (S88)
    "    change: RS.churn(j.prev_snapshot === undefined ? null : j.prev_snapshot, j.cur_snapshot === undefined ? RS.pack(snapshot, j.max || 1800) : j.cur_snapshot, j.churn_opts || {}),\n"
    "    change_text: RS.churnText(RS.churn(j.prev_snapshot === undefined ? null : j.prev_snapshot, j.cur_snapshot === undefined ? RS.pack(snapshot, j.max || 1800) : j.cur_snapshot, j.churn_opts || {})),\n"
    "    move_note: RS.moveNote(j.delta === undefined ? null : j.delta, RS.churn(j.prev_snapshot === undefined ? null : j.prev_snapshot, j.cur_snapshot === undefined ? RS.pack(snapshot, j.max || 1800) : j.cur_snapshot, j.churn_opts || {})),\n"
    # B6-6 / B6-8 (2026-10-16, agent W3-C): cannibalisation read from a stored reading, and what a move is called (S155 / S156)
    "    cannibal: RS.cannibal(j.cur_snapshot === undefined ? RS.pack(snapshot, j.max || 1800) : j.cur_snapshot, j.cannibal_opts || {}),\n"
    # SERP-GOTO (2026-11-08, harness scenarios_serp_goto.js SG3): the baseline a history gives, whether a stored row holds redirects, "outranked since"
    "    ...(j.history ? { prev: RS.prevReading(j.history, { keyword: j.keyword, domain: j.domain, before: j.before }), poisoned_row: j.history.some(RS.poisonedRow) } : {}),\n"
    "    ...(j.prev_for_outranked ? { outranked: RS.outranked(j.prev_for_outranked, RS.pack(snapshot, j.max || 1800), j.outranked_opts || {}) } : {}),\n"
    "    move_kind: RS.moveKind(j.delta === undefined ? null : j.delta, RS.churn(j.prev_snapshot === undefined ? null : j.prev_snapshot, j.cur_snapshot === undefined ? RS.pack(snapshot, j.max || 1800) : j.cur_snapshot, j.churn_opts || {})) } }; });\n")

# =============================================================================
# 2. SEO Agent — Publish to WordPress (optional; stays inactive, called through Execute Workflow)
# =============================================================================
N = []; C = {}
N.append(node('From Content Run', 'n8n-nodes-base.executeWorkflowTrigger', 1.2, {'inputSource': 'passthrough'}, [0, 0]))
N.append(code('Build WP Draft', rd('code/Build_WP_Draft.js'), [240, 0]))
N.append(node('Create WP Draft', 'n8n-nodes-base.httpRequest', 4.5, {'method': 'POST', 'url': "={{ $json.wordpress_url + '/wp-json/wp/v2/posts' }}", 'authentication': 'predefinedCredentialType', 'nodeCredentialType': 'wordpressApi', 'sendBody': True, 'specifyBody': 'json', 'jsonBody': '={{ JSON.stringify($json.wp_payload) }}', 'options': {'timeout': 60000, 'response': {'response': {'neverError': True}}}}, [480, 0], credentials={'wordpressApi': {'id': 'SEOcredWordPress', 'name': 'WordPress (SEO Agent)'}}, onError='continueRegularOutput'))
N.append(code('WP Result', """// Normalised result of the draft creation (inspect it in the execution; nothing else depends on it).
const r = $input.first().json || {};
const src = $('Build WP Draft').first().json;
const ok = !!r.id && !r.error && !r.code;
return [{ json: { ok, post_id: r.id || null, link: r.link || null, status: r.status || null, slug: r.slug || null, edit_link: ok ? src.wordpress_url + '/wp-admin/post.php?post=' + r.id + '&action=edit' : null,
  error: ok ? null : String((r.error && (r.error.message || r.error)) || r.message || r.code || 'no post id returned').slice(0, 300), keyword: src.keyword, ladder_id: src.ladder_id, request_id: src.request_id } }];""", [720, 0]))
N.append(sticky('Note', """## SEO Agent — Publish to WordPress (optional)
Called by SEO Agent v4 after a page is finished when `CONFIG.wordpress_publish` is true **and** the request carries `wordpress_url` (API field; add a form field if needed). Creates a **draft** post through the WordPress REST API: title, slug, excerpt (meta description), HTML content with internal links, JSON-LD blocks, and Yoast / RankMath meta keys (`_yoast_wpseo_title`, `_yoast_wpseo_metadesc`, `rank_math_title`, `rank_math_description`; the plugin must expose them to the REST API, otherwise WordPress ignores the `meta` object silently).
Credential: **WordPress (SEO Agent)** (id SEOcredWordPress): site URL, username and an Application Password. The sub-workflow must be **published** (n8n 2.x refuses to execute unpublished sub-workflows).""", [-40, -300], 820, 240, 7))
for a, b in [('From Content Run', 'Build WP Draft'), ('Build WP Draft', 'Create WP Draft'), ('Create WP Draft', 'WP Result')]: link(C, a, b)
write(wf('SEOagentWordPres', 'SEO Agent — Publish to WordPress', N, C), 'SEO_Agent_Publish_WordPress.json')

# =============================================================================
# 3. SEO Agent — Test Runner (local testing: starts any SEO Agent workflow with a JSON body; own test key; delete when done)
# =============================================================================
N = []; C = {}
N.append(node('Test Webhook', 'n8n-nodes-base.webhook', 2, {'httpMethod': 'POST', 'path': 'seo-test-run', 'authentication': 'headerAuth', 'responseMode': 'responseNode', 'options': {}}, [0, 0], webhookId='3f1c8e2a-5b7d-5c4e-9a1f-7e2d4b6c8a01', credentials={'httpHeaderAuth': {'id': 'SEOcredApiTest01', 'name': 'SEO API Key (test)'}}))
N.append(code('Route Test', """// body.workflow picks the target (default: SEO Agent v4); the rest of the body is forwarded like the API does.
const raw = $input.first().json || {}; const b = (raw.body && typeof raw.body === 'object') ? raw.body : {};
const target = String(b.workflow || 'SEOagentV4Full01');
const request_id = String(b.request_id || $execution.id);
return [{ json: { target, request_id, forward: { headers: raw.headers || {}, body: { ...b, workflow: undefined, request_id, client_ip: 'test-runner' } } } }];""", [240, 0]))
N.append(node('Respond Started', 'n8n-nodes-base.respondToWebhook', 1.1, {'respondWith': 'json', 'responseBody': "={{ JSON.stringify({ status: 'started', target: $json.target, request_id: $json.request_id }) }}", 'options': {'responseCode': 202}}, [480, 0]))
N.append(code('Prepare Forward', 'return [{ json: $input.first().json.forward }];', [720, 0]))
N.append(node('Run Target', 'n8n-nodes-base.executeWorkflow', 1.2, {'source': 'database', 'workflowId': {'__rl': True, 'mode': 'id', 'value': "={{ $('Route Test').first().json.target }}"}, 'mode': 'once', 'options': {'waitForSubWorkflow': False}}, [960, 0]))
N.append(sticky('Note', """## SEO Agent — Test Runner (testing only)
`POST /webhook/seo-test-run` with header `X-API-Key` = credential **SEO API Key (test)**. Body: the normal API body plus optional `workflow` (default SEOagentV4Full01; `SEOagentTracker1` runs the rank tracker now). Answers 202 and starts the target in the background. It bypasses the API front door's Quick Validate on purpose. **Deactivate or delete after testing.**""", [-40, -260], 760, 200, 3))
for a, b in [('Test Webhook', 'Route Test'), ('Route Test', 'Respond Started'), ('Respond Started', 'Prepare Forward'), ('Prepare Forward', 'Run Target')]: link(C, a, b)
write(wf('SEOagentTestRun1', 'SEO Agent — Test Runner', N, C, {'errorWorkflow': 'SEOagentErrHandl'}), 'SEO_Agent_Test_Runner.json')
