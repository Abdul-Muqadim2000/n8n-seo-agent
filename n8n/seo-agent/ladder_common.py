"""Shared definitions for the keyword-ladder feature (used by build_v4.py and build_ladder_extras.py)."""
import json as _json
import os as _os
import uuid as _uuid

_V5 = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'v5')


def read_v5(path):
    """Read a file from v5/ (the one copy of a shared kit or node, used by every builder)."""
    return open(_os.path.join(_V5, path), encoding='utf-8').read()
LADDER_TABLE = 'seo_ladders'
HISTORY_TABLE = 'seo_rank_history'
LADDER_COLS = [('ladder_id', 'string'), ('domain', 'string'), ('head_keyword', 'string'), ('rung', 'number'), ('page_no', 'number'), ('keyword', 'string'),
               ('supporting', 'string'), ('page_type', 'string'), ('target_url', 'string'), ('page_exists', 'boolean'), ('status', 'string'), ('months', 'string'),
               ('start_date', 'string'), ('country', 'string'), ('location_code', 'number'), ('language_code', 'string'), ('email', 'string'), ('callback_url', 'string'), ('request_id', 'string'),
               ('target_words', 'number'),   # P2-7 (2026-10-12): the word target the verdict set for this page (0 = unknown); run sync_tables.py after deploying
               # R1 (2026-10-13, re-rating): why the row is in its current status when something moved it back -- a page run the daily budget
               # guard refused sets `writing` back to `planned` and says so here, so the ladder plan, the Rank Tracker and the Content
               # Cadence never report a page that was never written. Empty on a row nothing moved.
               ('status_note', 'string'),
               # F-KW (2026-10-20): who chose this ladder's keyword (client_typed | client_picked | system_announced), written by the ladder run on
               # every row BEFORE its seo_ladder_settings row, so the Content Cadence still knows when that second write fails; '' = a row from
               # before the column. Run sync_tables.py after deploying.
               ('chosen_by', 'string'),
               # LADDER PACKAGE (2026-11-09, docs/keyword-intel-2026-11-08/fixes/LADDER.md): the buyer's stage of the page (problem | solution |
               # compare | hire | info, v5/code/_ladder_rules.js LRU.stageOf) and why it sits at its address (a new page / the page it improves /
               # stopped), written by Ladder Rows; '' on rows from before. New statuses (no column): `stopped` (rule 4, an AVOID / clearly-low
               # verdict, status_note "stopped: ..."), `failed` (rule 5, a stuck rung closed by the app's watcher, "failed: ..."), `merged`
               # (a rung folded into another rung's page as a section, "merged: ..."). Run sync_tables.py after deploying.
               ('stage', 'string'), ('target_why', 'string'),
               # CR23 (2026-11-23, build section 202, D4): what a page run DID with the row's page. improves_url = the live page the rung improves
               # (set when a run improves it, never overwritten by a publish), moved_from = the address the row held before the run moved it (a
               # "-2" copy -> its original, a planned address -> our own page of the same search), consolidate_json = the steps that make one page
               # answer the search ([{ from, to, kind: 'copy' | 'improved_elsewhere' | 'same_search', raised_at, done_at }], E2 adds publish moves).
               # Run sync_tables.py after deploying.
               ('improves_url', 'string'), ('moved_from', 'string'), ('consolidate_json', 'string')]
HISTORY_COLS = [('ladder_id', 'string'), ('keyword', 'string'), ('checked_at', 'string'), ('position', 'number'), ('url', 'string'), ('serp_features', 'string'), ('domain', 'string'), ('rung', 'number')]
HISTORY_COLS = [('ladder_id', 'string'), ('keyword', 'string'), ('checked_at', 'string'), ('position', 'number'), ('url', 'string'), ('serp_features', 'string'), ('domain', 'string'), ('rung', 'number'),
                # v4.16 (G6, 2026-10-12 system review): the whole results page of the same SERP call, so a reading can be read back and
                # trended. `device` = 'desktop' (every check so far) or 'mobile' (the ladder's main keywords); an empty value in a row
                # written before G6 means desktop. The three JSON columns are written by _rank_serp.js (RS.pack keeps them small):
                # features_json = AI Overview (shown / cites us / sources loaded), snippet, People Also Ask, local pack, video, shopping;
                # competitors_json = the top-10 domains with positions, who is above us and the tracked competitors' positions;
                # snapshot_json = the top 10 with URLs and trimmed titles, kept as proof of the reading (criterion 2.2).
                # share_of_voice = our modelled share of the clicks page 1 offers (RS.METHOD), -1 when the check could not be read.
                ('device', 'string'), ('features_json', 'string'), ('competitors_json', 'string'), ('snapshot_json', 'string'), ('share_of_voice', 'number')]
# Rank protection C1.3 (2026-12-16): how the Rank Tracker read Google's results. DataForSEO turns resolve_poisoned_results on by default on
# 2026-12-21, which would print false climbs (techand "not found" -> #6-#28). The tracker sends it explicitly from now on and records it:
# read_method '' = read before (no resolve sent), 'pr1' = resolve_poisoned_results sent (_read_method.js RM.READ_METHOD). Two readings with
# different methods are never compared (no climb, no drop, no alert). The Rank Tracker (Ensure + Save History) and the Site Tracker's live
# checks (Save Site Rank History) write it; the main workflow only ensures the table (HISTORY_COLS, byte-identical); sync_tables.py adds the column.
HISTORY_RP_TABLE = HISTORY_TABLE
HISTORY_RP_COLS = HISTORY_COLS + [('read_method', 'string')]
DT_TYPE, DT_VERSION = 'n8n-nodes-base.dataTable', 1.1

def dt_schema(cols):
    return [{'id': c, 'displayName': c, 'required': False, 'defaultMatch': False, 'display': True, 'type': t, 'canBeUsedToMatch': True, 'removed': False} for c, t in cols]
def dt_create_params(table, cols):
    """Create the table if it does not exist (returns the existing one otherwise) — self-healing setup, no UI step."""
    return {'resource': 'table', 'operation': 'create', 'tableName': table, 'columns': {'column': [{'name': c, 'type': t} for c, t in cols]}, 'options': {'createIfNotExists': True}}
def dt_insert_params(table, cols):
    return {'resource': 'row', 'operation': 'insert', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table},
            'columns': {'mappingMode': 'autoMapInputData', 'value': None, 'matchingColumns': [], 'schema': dt_schema(cols), 'attemptToConvertTypes': True, 'convertFieldsToString': False}, 'options': {}}
def dt_get_all_params(table):
    return {'resource': 'row', 'operation': 'get', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'returnAll': True, 'options': {}}

# ---- site tracking (v4.3): Search Console + GA4 + Trends + SERP per registered site ----
SITES_TABLE = 'seo_sites'
METRICS_TABLE = 'seo_site_metrics'
QUERY_TABLE = 'seo_query_history'
SITES_COLS = [('site_id', 'string'), ('domain', 'string'), ('gsc_property', 'string'), ('ga4_property_id', 'string'), ('country', 'string'), ('location_code', 'number'),
              ('language_code', 'string'), ('email', 'string'), ('callback_url', 'string'), ('keywords', 'string'), ('status', 'string'), ('source', 'string'),
              ('created_at', 'string'), ('last_run_at', 'string'), ('last_status', 'string'), ('request_id', 'string'),
              # v4.15 (G19, SITE_MODEL_SPEC.md): the one site model every workflow reads -- resolved weekly by the Site Tracker, on demand by the
              # main workflow (v5/code/_site_model.js, SM.toRow). canonical_host = the host every emitted URL uses; nap_json / services_json /
              # nav_pages_json are JSON strings; brand_names / competitors are comma-separated.
              ('canonical_host', 'string'), ('business_name', 'string'), ('logo_url', 'string'), ('nap_json', 'string'), ('services_json', 'string'),
              ('nav_pages_json', 'string'), ('business_facts', 'string'), ('cta', 'string'), ('brand_names', 'string'), ('competitors', 'string'),
              ('accreditation', 'string'), ('model_updated_at', 'string'),
              # B7-5 (W3-D, 2026-10-17): content groups -- a JSON list [{name, pattern}] of regexes over page paths, set through Site Admin
              # (action content_groups); the Site Tracker reports each group's Search Console clicks with the same statistical bar
              ('content_groups_json', 'string'),
              # 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §5.2 / §14.1): the services the client declared ("What do you sell?" on Track my site), a JSON
              # list. Written by Track my site only; the site model (SM.from) merges it into its services and SM.toRow writes it back unchanged, so
              # the weekly Site Tracker never overwrites it. Read by the fit gate (protected words, topics) and the keyword research (seeds).
              ('declared_services', 'string'),
              # H3 (2026-10-28, page review): the answers the client gave to the questions on written pages, kept once per website and reused by
              # every later page: a JSON object fact_key -> { decision: yes|edit|answer|remove|general, text }. Written by Site Admin `facts`
              # (the app sends it with the business facts); the Content Cadence and the ladder page runs send it on as business_facts_kv (the facts a
              # page may state) and stored_fact_keys (every key decided: no page asks it again). SM.toRow never writes it.
              ('fact_answers_json', 'string')]
# v4.15 (G19): the site's page inventory -- one row per site and URL (sitemap, Search Console, AI Growth key pages, publish detection), filled
# by D11; `queries_json` holds the Search Console queries the page gets impressions for. SM.matchPage() reads it.
PAGES_TABLE = 'seo_pages'
PAGES_COLS = [('site_id', 'string'), ('url', 'string'), ('title', 'string'), ('h1', 'string'), ('source', 'string'), ('lastmod', 'string'),
              ('queries_json', 'string'), ('updated_at', 'string'),
              # B4-1 / B4-2 (2026-10-15, benchmark area 4, BENCH_AREA4_cadence.md): the page's own Search Console measurement and the
              # decay judgement made of it. Until now the decay verdict lived for the length of one Site Tracker run and died in an
              # e-mail; stored here, the Content Cadence reads it and WRITES the refresh. `decay_state` is one of
              # decaying / seasonal / watch / steady / too_small; `decay_basis` is the sentence that must travel with the number.
              ('clicks', 'number'), ('impressions', 'number'), ('position', 'number'), ('prev_clicks', 'number'), ('yoy_clicks', 'number'),
              ('decay_state', 'string'), ('decay_pct', 'number'), ('decay_lost', 'number'), ('decay_kind', 'string'),
              ('decay_basis', 'string'), ('measured_at', 'string'),
              # RV-1 (2026-10-21, pre-launch run on techand.ai): what the address answered when it was last read, redirects followed (0 = never
              # read) and when. A page known only from Search Console carried no status, so every report advised on old addresses that 404.
              # Written by the Site Tracker (Status Targets (Site) -> Fetch Page Status (Site)); read through SM.isGone / SM.gonePages.
              ('http_status', 'number'), ('status_at', 'string')]
METRICS_COLS = [('site_id', 'string'), ('domain', 'string'), ('period_start', 'string'), ('period_end', 'string'), ('checked_at', 'string'), ('gsc_connected', 'boolean'), ('ga4_connected', 'boolean'),
                ('clicks', 'number'), ('impressions', 'number'), ('ctr', 'number'), ('position', 'number'), ('prev_clicks', 'number'), ('prev_impressions', 'number'), ('prev_ctr', 'number'), ('prev_position', 'number'),
                ('yoy_clicks', 'number'), ('yoy_impressions', 'number'), ('sessions', 'number'), ('engaged_sessions', 'number'), ('key_events', 'number'), ('prev_sessions', 'number'), ('prev_engaged_sessions', 'number'),
                ('prev_key_events', 'number'), ('organic_share', 'number'), ('queries', 'number'), ('striking', 'number'), ('alerts', 'string')]
QUERY_COLS = [('site_id', 'string'), ('domain', 'string'), ('period_end', 'string'), ('checked_at', 'string'), ('query', 'string'), ('clicks', 'number'), ('impressions', 'number'), ('ctr', 'number'),
              ('position', 'number'), ('prev_clicks', 'number'), ('prev_impressions', 'number'), ('prev_position', 'number'), ('page', 'string'), ('tracked', 'boolean'), ('serp_position', 'number')]

def dt_upsert_params(table, cols, key):
    """Insert or update the row whose `key` column equals the input's `key` field (all other columns auto-mapped)."""
    return {'resource': 'row', 'operation': 'upsert', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'matchType': 'allConditions',
            'filters': {'conditions': [{'keyName': key, 'condition': 'eq', 'keyValue': '={{ $json.' + key + ' }}'}]},
            'columns': {'mappingMode': 'autoMapInputData', 'value': None, 'matchingColumns': [], 'schema': dt_schema(cols), 'attemptToConvertTypes': True, 'convertFieldsToString': False}, 'options': {}}
def dt_get_where_params(table, key, condition, value=None):
    """Get every row matching one condition (e.g. tracked isTrue)."""
    cond = {'keyName': key, 'condition': condition}
    if value is not None: cond['keyValue'] = value
    return {'resource': 'row', 'operation': 'get', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'returnAll': True, 'matchType': 'allConditions', 'filters': {'conditions': [cond]}, 'options': {}}

# ---- content cadence + published-page feedback (v4.3) ----
LOG_TABLE = 'seo_content_log'
TRENDS_TABLE = 'seo_trends'
CADENCE_TABLE = 'seo_cadence'
LOG_COLS = [('site_id', 'string'), ('domain', 'string'), ('keyword', 'string'), ('source', 'string'), ('page_type', 'string'), ('existing_page_url', 'string'), ('rung', 'number'), ('ladder_id', 'string'),
            ('request_id', 'string'), ('started_at', 'string'), ('status', 'string'), ('published_url', 'string'), ('published_at', 'string'), ('week', 'string'),
            # R111 (2026-10-16, re-rating 2026-10-15): a page whose FINAL quality round failed is stored `status: 'not_ready'` (a draft to fix
            # and run again, never "publish it") and carries the last round's reasons here, '; '-joined (Content_Log_Row.js)
            ('qa_reasons', 'string'),
            # 2026-10-27 (techand.ai on production): why a page was marked published although the live page did not match the draft (the
            # owner confirmed it after the warning of "I published it", Publish_Check.js / _publish_verify.js); '' on every verified row
            ('publish_note', 'string'),
            # client reports 2026-11-16 (INV1 F4): the page as it was WRITTEN (Blog Package meta: slug, <title>, H1), so publish detection finds the
            # page at its own address and compares a live title with the written one, never only with the keyword (devaicon.com's AI guide was
            # recorded live at its service page, whose title carries every word of the broad keyword). '' on rows written before.
            ('planned_slug', 'string'), ('planned_title', 'string'), ('planned_h1', 'string'),
            # CR23 (2026-11-23, build section 202, D4): who decided the page the run improved (existing_page_url): named (the caller), ladder (the
            # ladder's planned address is a live page), own_page (our own page of the same search, ADOPT), found (the verdict's inventory match), ''
            ('existing_page_source', 'string'),
            # CR23 (2026-11-23, PLAN D4 / D5, package E2): the live page's own <title> and main heading when it was recorded published (Publish Check,
            # publish detection), so every duplicate check reads OUR page by its title the day it goes live. '' on rows from before.
            ('published_title', 'string'), ('published_h1', 'string'),
            # CR26 final round (2026-11-27, REVIEW_VERIFY N3, owner decision L9): "Keep it as a separate page" on the publish check: the page this
            # one stands beside by the client's choice. SP.consolidation (engine + app) never pairs the two (no redirect step, now or later). ''
            # on every other row.
            ('kept_separate_from', 'string')]
TRENDS_COLS = [('site_id', 'string'), ('domain', 'string'), ('keyword', 'string'), ('checked_at', 'string'), ('period_end', 'string'), ('direction', 'string'), ('change_pct', 'number'), ('peak_date', 'string'),
               ('latest', 'number'), ('average', 'number'), ('rising', 'string'), ('top', 'string')]
CADENCE_COLS = [('site_id', 'string'), ('domain', 'string'), ('pages_per_week', 'number'), ('status', 'string'), ('updated_at', 'string'), ('request_id', 'string')]

def dt_upsert_params_keys(table, cols, keys):
    """Upsert matching on several columns (all must equal the input's fields)."""
    return {'resource': 'row', 'operation': 'upsert', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'matchType': 'allConditions',
            'filters': {'conditions': [{'keyName': k, 'condition': 'eq', 'keyValue': '={{ $json.' + k + ' }}'} for k in keys]},
            'columns': {'mappingMode': 'autoMapInputData', 'value': None, 'matchingColumns': [], 'schema': dt_schema(cols), 'attemptToConvertTypes': True, 'convertFieldsToString': False}, 'options': {}}
def dt_update_params(table, cols, conditions, values):
    """Update the columns in `values` (col -> expression) on every row matching all `conditions` ((col, expression) pairs)."""
    return {'resource': 'row', 'operation': 'update', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'matchType': 'allConditions',
            'filters': {'conditions': [{'keyName': k, 'condition': 'eq', 'keyValue': v} for k, v in conditions]},
            'columns': {'mappingMode': 'defineBelow', 'value': values, 'matchingColumns': [], 'schema': dt_schema(cols), 'attemptToConvertTypes': True, 'convertFieldsToString': False}, 'options': {}}

def dt_update_where_params(table, cols, conditions, values):
    """Update `values` (col -> expression) on every row matching ALL (column, condition, value) triples — like dt_update_params, but with
    an operator per condition (P34-5: status = reserved AND created_at < cutoff marks the stale reservations)."""
    return {'resource': 'row', 'operation': 'update', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'matchType': 'allConditions',
            'filters': {'conditions': [{'keyName': k, 'condition': c, 'keyValue': v} for k, c, v in conditions]},
            'columns': {'mappingMode': 'defineBelow', 'value': values, 'matchingColumns': [], 'schema': dt_schema(cols), 'attemptToConvertTypes': True, 'convertFieldsToString': False}, 'options': {}}

# ---- Search Console notices (mail watcher) and monthly check-ins (v4.3) ----
ALERTS_TABLE = 'seo_console_alerts'
CHECKIN_TABLE = 'seo_console_checkins'
ALERTS_COLS = [('site_id', 'string'), ('domain', 'string'), ('kind', 'string'), ('severity', 'string'), ('subject', 'string'), ('summary', 'string'), ('received_at', 'string'), ('message_id', 'string'), ('status', 'string'), ('source', 'string'),
               # client report 2026-11-17 (devaicon.com F5, build section 194): one open alert per condition, closed when the condition is gone.
               # condition_key = watch:<site_id>:<family>:<page hash> (Page Watch; '' on mail / check-in alerts), last_seen_at / count = the
               # condition seen again (never a new row a day), resolved_at / resolution = when and why it closed (status 'resolved'), ack_by /
               # ack_at = "Mark as seen" in the app (the alert stays listed, it leaves the open count). New columns reach the live table only
               # through sync_tables.py.
               ('condition_key', 'string'), ('last_seen_at', 'string'), ('count', 'number'), ('resolved_at', 'string'), ('resolution', 'string'),
               ('ack_by', 'string'), ('ack_at', 'string')]
CHECKIN_COLS = [('site_id', 'string'), ('domain', 'string'), ('month', 'string'), ('manual_action', 'boolean'), ('security_issue', 'boolean'), ('notes', 'string'), ('coverage_json', 'string'), ('not_indexed_total', 'number'), ('csv_kind', 'string'), ('submitted_at', 'string'), ('source', 'string'), ('request_id', 'string'),
                # D25c (2026-10-12, FIX_PLAN): a test check-in is stored like any other but never counts as the month's answer
                # (v5/code/_checkin_test.js: the form's "test" answer, the API's is_test, a test caller, or a note that marks it)
                ('is_test', 'boolean')]

# ---- E-E-A-T and page types (v4.4): one business profile per site (author, reviewer, address / NAP) and the case-study library ----
PROFILE_TABLE = 'seo_profiles'
CASE_TABLE = 'seo_case_studies'
PROFILE_COLS = [('site_id', 'string'), ('domain', 'string'), ('business_name', 'string'), ('business_type', 'string'), ('logo_url', 'string'), ('street_address', 'string'), ('city', 'string'),
                ('region', 'string'), ('postal_code', 'string'), ('country_code', 'string'), ('phone', 'string'), ('public_email', 'string'), ('opening_hours', 'string'), ('price_range', 'string'),
                ('service_areas', 'string'), ('map_url', 'string'), ('author_name', 'string'), ('author_job_title', 'string'), ('author_credentials', 'string'), ('author_bio', 'string'),
                ('author_url', 'string'), ('author_image_url', 'string'), ('author_same_as', 'string'), ('author_knows_about', 'string'), ('reviewer_name', 'string'), ('reviewer_job_title', 'string'),
                ('reviewer_url', 'string'),
                # G31 (2026-10-13, FIX_PLAN): the stored style guide — the brand's written form ("Tech&"), extra wrong forms to catch,
                # the spelling variant (empty = follow the market the page targets), the words to avoid, the tone and any further rule.
                # Read by Brief Context into every writing prompt (v5/code/_style_guide.js) and checked by Content QA.
                ('style_brand_form', 'string'), ('style_brand_wrong', 'string'), ('style_spelling', 'string'),
                ('style_avoid', 'string'), ('style_tone', 'string'), ('style_notes', 'string'),
                # H2 (2026-10-27): the registered legal name, kept apart from the brand's written form (used only in legal statements);
                # a style_brand_form stored as "X (legal name: Y)" is read as the two. Run sync_tables.py after deploying.
                ('style_legal_name', 'string'),
                ('updated_at', 'string'), ('request_id', 'string')]
# R3-P5 (backlinks round 3, item 11, 2026-12-11): the short texts a person copies into brand profiles (tagline <= 80, description <= 300),
# written by the web app straight into seo_profiles (never through the main workflow's profile run, whose Save Profile maps PROFILE_COLS).
# Kept OUT of PROFILE_COLS on purpose (main may not change); sync_tables.py merges every <NAME>_COLS of a table, so they reach the live table.
PROFILE_BRAND_TABLE = 'seo_profiles'
PROFILE_BRAND_COLS = [('site_id', 'string'), ('domain', 'string'), ('tagline', 'string'), ('description', 'string')]
CASE_COLS = [('case_id', 'string'), ('site_id', 'string'), ('domain', 'string'), ('keyword', 'string'), ('title', 'string'), ('client_name', 'string'), ('client_public', 'boolean'), ('industry', 'string'),
             ('location', 'string'), ('service', 'string'), ('challenge', 'string'), ('solution', 'string'), ('timeline', 'string'), ('results', 'string'), ('quote', 'string'), ('quote_by', 'string'),
             ('page_url', 'string'), ('status', 'string'), ('created_at', 'string'), ('request_id', 'string')]

# ---- growth monitors (v4.5): per-site monitor settings, AI visibility, backlink loop, audit history ----
MONITORS_TABLE = 'seo_monitors'
AI_PROMPTS_TABLE = 'seo_ai_prompts'
AI_ANSWERS_TABLE = 'seo_ai_answers'
AI_VIS_TABLE = 'seo_ai_visibility'
BL_SNAP_TABLE = 'seo_backlink_snapshots'
PROSPECT_TABLE = 'seo_link_prospects'
AUDITS_TABLE = 'seo_audits'
AUDIT_FINDINGS_TABLE = 'seo_audit_findings'
MONITORS_COLS = [('site_id', 'string'), ('domain', 'string'), ('ai_visibility', 'boolean'), ('ai_engines', 'string'), ('ai_prompts_max', 'number'), ('backlinks', 'boolean'), ('audit_monthly', 'boolean'),
                 ('audit_pages', 'number'), ('audit_js', 'boolean'), ('competitors', 'string'), ('brand_names', 'string'), ('updated_at', 'string'), ('request_id', 'string'),
                 ('ai_pulse', 'boolean'),   # v4.9: daily AI pulse (empty = on)
                 ('ai_growth', 'boolean'), ('ai_pages_month', 'number'),   # v4.12 (AI_GROWTH_SPEC.md): the weekly AI Growth loop (empty = on) and AI answer / refresh pages a month (empty = 2)
                 ('link_builder', 'boolean'),   # v4.13 (LINK_BUILDER_SPEC.md): the weekly Link Builder (empty = on); on, the Backlink Monitor no longer drafts e-mails
                 ('stuck_weeks', 'number'),   # G32 (2026-10-13): weeks without a position gain before a ladder is called stuck and gets a re-plan proposal (empty = 8, kept 2-26)
                 # G6 (2026-10-18, AI_VISIBILITY_SPEC.md §10): buyer roles and extra markets the panel covers, and how the daily pulse samples it
                 ('ai_personas', 'string'), ('ai_markets', 'string'), ('ai_pulse_mode', 'string'), ('ai_pulse_per_week', 'number'),
                 # W2-E2 (2026-10-23, docs/ai-visibility-2026-10-23/fixes/W2-E2.md): the owner's alert rules (JSON list, validated by Site Admin `monitors`)
                 # and the declared share-of-voice set (comma list of competitor ids; '' = the configured competitors)
                 ('ai_alert_rules_json', 'string'), ('ai_sov_set', 'string'),
                 # W2-E3 (2026-10-23, docs/ai-visibility-2026-10-23/WAVE2_CONTRACTS.md §4): Claude weekly (empty = monthly), the pulse's engines
                 # (comma list, empty = the default four), the persona test on the ChatGPT API (empty = off), the fan-out searches checked a week
                 # (empty / 0 = off), and the monthly market trend from the AI-answer database (empty = off; an addition to the contract)
                 ('ai_claude_weekly', 'boolean'), ('ai_pulse_engines', 'string'), ('ai_persona_context', 'boolean'), ('ai_fanout_check', 'number'), ('ai_demand_market', 'boolean'),
                 # AI-FOCUS (2026-10-27): what the daily pulse asks ('focus' = the questions of the ladders and pages the client works on + the pinned
                 # ones; 'all' or empty = the whole panel, the default of every site stored before the release) and whether the panel follows the
                 # client's focus ('off' = never added to or retired automatically; empty = on). Run sync_tables.py after deploying.
                 ('ai_pulse_scope', 'string'), ('ai_focus_mode', 'string'),
                 # Index coverage (2026-10-29, docs/indexing-2026-10-29/DESIGN.md §2.6): the daily index watch of the website (empty = on) and how many
                 # URL Inspections it may spend a day (empty = 300, kept 20-1,200 so the Site Tracker and the audits keep their share of Google's
                 # 2,000 a day per property). Written and validated by Site Admin `monitors`. Run sync_tables.py after deploying.
                 ('index_watch', 'boolean'), ('index_daily_cap', 'number'),
                 # Index coverage wave 2 (2026-10-30, docs/indexing-2026-10-29/DESIGN_WAVE2.md §2.5): the client's opt-in for sitemap submission
                 # (empty = OFF). Only with this on AND Google reporting full access (siteOwner / siteFullUser) does the engine submit the
                 # website's sitemap (sitemaps.submit, nothing else). Written and validated by Site Admin `monitors`. Run sync_tables.py.
                 ('index_sitemap_submit', 'boolean'),
                 # AIR (2026-11-06, docs/ai-ranking-2026-11-05/DESIGN.md §4.1 + CONTRACTS.md §2): the AI-ranking algorithm, per site and ALL OFF when
                 # empty: the mode ('off' | 'shadow' | 'on', empty = off), AI pages for AIR targets on top of keyword pages (empty = no), fan-out
                 # results-page reads a week (0-50, empty = 0), DataForSEO LLM Mentions monthly (empty = no), Brave Search as the Claude retrieval
                 # proxy (empty = no; also needs the key). SerpApi Copilot was NOT approved (owner 2026-11-06): no column. Written and validated by
                 # Site Admin `monitors` only; "Track my site" carries them as stored. Run sync_tables.py BEFORE importing the workflows.
                 ('ai_rank_mode', 'string'), ('ai_rank_reserve', 'boolean'), ('ai_rank_fanout_n', 'number'), ('ai_rank_mentions', 'boolean'), ('ai_rank_brave', 'boolean'),
                 # KI (2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md §1): keyword intelligence (Competitors + Keyword research), per site and
                 # OFF when empty: the mode ('' | 'off' = off, 'trial' = runs on demand, results for platform admins only, nothing else reads the KI
                 # tables, 'on' = runs + the existing paths read them), the monthly refresh in the cycle when On (empty = yes), and how many
                 # competitors the client may choose (1-5, empty = 5). Written and validated by Site Admin `monitors` only; "Track my site" carries
                 # them as stored. Run sync_tables.py BEFORE importing the workflows.
                 ('ki_mode', 'string'), ('ki_refresh', 'boolean'), ('ki_max_competitors', 'number')]
# CR1201-COV (client report 2026-12-01, build section 223): the owner's choice of the topics the AI questions measure, JSON
# { "pick": [topic ids], "skip": [topic ids] } (ids ladder:<id> | page:<label> | service:<label> | keyword:<label>; AIF.pickOf reads it).
# Written by Site Admin `monitors` only (the app's AI question coverage section); "Track my site" carries it as stored; empty = the
# automatic order. Run sync_tables.py BEFORE importing the workflows. (Its own line: the KI parity test reads the list's end above.)
FOCUS_MONITOR_COLS = ['ai_focus_pick']   # the harness contracts (AIRW0-4, KIW0-1) read it as the block after the KI settings
MONITORS_COLS = MONITORS_COLS + [(c, 'string') for c in FOCUS_MONITOR_COLS]
AI_PROMPTS_COLS = [('prompt_id', 'string'), ('site_id', 'string'), ('domain', 'string'), ('prompt', 'string'), ('kind', 'string'), ('topic', 'string'), ('keyword', 'string'), ('source', 'string'), ('status', 'string'), ('created_at', 'string'),
                   ('stage', 'string'), ('cluster', 'string'), ('volume', 'number'), ('origin', 'string'), ('updated_at', 'string'),
                   # G6 (2026-10-18): who asks it (buyer role), in which market (CC-lang), pinned by the owner (never retired by the writer),
                   # and the fit gate's sentence when status is 'refused' (stored, so the panel manager shows what was refused and why)
                   ('persona', 'string'), ('market', 'string'), ('pinned', 'boolean'), ('fit_note', 'string'),
                   # F2 (2026-10-23, ENGINE_AUDIT.md E9): where the search phrase (`keyword`) came from: owner | writer | template | derived. A derived
                   # phrase is built from the question's own words (AIP.keywordOf); AI Requests does not ask Google's AI Overview for it
                   ('keyword_source', 'string'),
                   # W2-E3 (2026-10-23, WAVE2_CONTRACTS.md §3): the question's asked state, written by the weekly run's last part: the run that
                   # last asked it and when, how many weekly runs + pulse mornings asked it in 28 days, and the run whose fit gate refused it
                   ('last_asked_run', 'string'), ('last_asked_at', 'string'), ('asked_n_28d', 'number'), ('refused_at_run', 'string'),
                   # AI-FOCUS (2026-10-27, docs/ai-panel-focus-2026-10-27 §5 step 8): the client's focus topic the question measures (a ladder head, a page,
                   # a declared service, a tracked keyword), where it came from (ladder:<id> | page | service | keyword | brand), its state (active | core |
                   # maintain | paused | watch | out), when it was last in focus, and for status `retired` (a topic the client left; history kept) when
                   # and why. Status may now also be `proposed` (written, not asked until the owner accepts it). Run sync_tables.py after deploying.
                   ('focus_topic', 'string'), ('focus_source', 'string'), ('focus_state', 'string'), ('focus_seen_at', 'string'), ('retired_at', 'string'), ('retire_reason', 'string'),
                   # AIR (2026-11-06, DESIGN.md §2.A A3, CONTRACTS.md §2): a core question is never retired by the focus rules while core_until (ISO
                   # date) is in the future. ONE writer: AIR's `Set Core Until` update (that column only, on sites in mode `on`); every other prompt
                   # writer leaves it out (table_cols.json AI_PROMPTS_AIR), so an upsert never touches it. Empty everywhere = today's behaviour.
                   ('core_until', 'string')]   # v4.9 (the row above): buyer stage, topic cluster, monthly search volume, where the question came from
AI_ANSWERS_COLS = [('site_id', 'string'), ('domain', 'string'), ('run_id', 'string'), ('checked_at', 'string'), ('prompt_id', 'string'), ('prompt', 'string'), ('kind', 'string'), ('topic', 'string'), ('engine', 'string'),
                   ('answered', 'boolean'), ('mentioned', 'boolean'), ('cited', 'boolean'), ('rank', 'number'), ('our_urls', 'string'), ('competitors', 'string'), ('sources', 'string'), ('excerpt', 'string'), ('cost', 'number'), ('error', 'string'),
                   ('run_kind', 'string'), ('sentiment', 'string'), ('brands', 'string'), ('issues', 'string'), ('fanout', 'string'),
                   ('cited_urls', 'string'),
                   ('named', 'boolean'), ('position', 'number'), ('entities_json', 'string'),
                   # W2-E1 (2026-10-23, docs/ai-visibility-2026-10-23/WAVE2_CONTRACTS.md §1, fixes/W2-E1.md): what every engine call already returned and
                   # was thrown away - the full answer (12,000 characters max), every source cited in order, the pages read but not cited, the searches
                   # run, product / ad / local-business cards, the model, and detail_json {answer_len, answer_cut, analysed} (v5/code/_ai_answer_data.js)
                   ('answer_text', 'string'), ('cited_json', 'string'), ('retrieved_json', 'string'), ('fanout_json', 'string'), ('products_json', 'string'),
                   ('ads_json', 'string'), ('local_json', 'string'), ('model', 'string'), ('detail_json', 'string')]   # F1a (2026-10-23): the brand NAMED in the text (mentioned = named or cited), its place among the businesses offered, every business with its role (JSON [{id, name, role, position, cited}]). v4.12: the exact third-party pages the answer cited (JSON [{u, t}], max 8) — the earned-media targets. v4.9: weekly / full / pulse / on_demand, how the answer speaks of you, brands in order, wrong claims, the searches the engine ran
AI_VIS_COLS = [('site_id', 'string'), ('domain', 'string'), ('run_id', 'string'), ('checked_at', 'string'), ('prompts', 'number'), ('answers', 'number'), ('mention_rate', 'number'), ('citation_rate', 'number'), ('share_of_voice', 'number'),
               ('avg_rank', 'number'), ('aio_presence', 'number'), ('aio_citation_rate', 'number'), ('engines_json', 'string'), ('competitors_json', 'string'), ('sources_json', 'string'), ('pages_json', 'string'), ('gaps_json', 'string'),
               ('market_json', 'string'), ('market_month', 'string'), ('cost_usd', 'number'), ('alerts', 'string'),
               ('run_kind', 'string'), ('samples', 'number'), ('visibility_score', 'number'), ('mention_lo', 'number'), ('mention_hi', 'number'), ('sentiment_score', 'number'), ('accuracy_issues', 'number'),
               ('ai_sessions', 'number'), ('ai_conversions', 'number'), ('ai_revenue', 'number'), ('index_sov', 'number'), ('ai_impressions', 'number'),
               ('perception_json', 'string'), ('traffic_json', 'string'), ('access_json', 'string'), ('index_json', 'string'), ('clusters_json', 'string'),   # v4.9 (AI_VISIBILITY_SPEC.md)
               ('rival_sources_json', 'string'),   # wave 3 (W3-F via W3-E): the rival businesses' own pages AI cites, read by Growth_Plan.js
               # G6 (2026-10-18): rates per engine x cluster x persona x market with ranges and BH-corrected changes; the panel this run asked
               # (question ids, engines, composition, the pulse's sample, achievable half-widths) so the next delta can be refused when it changed;
               # how many executions the run took
               ('segments_json', 'string'), ('panel_json', 'string'), ('chunks', 'number'),
               # F1b (2026-10-23, docs/ai-visibility-2026-10-23/fixes/F1b.md): the measurement rule the row was counted under (a row of another
               # rule is never compared), "named in" by its own name (mention_rate holds the same figure from this rule on), the place in the
               # answers (mean place when named, share named first, position-weighted visibility), the period counted (A8), the comparison every
               # reader shares (compare_json, A1) and the counts the next run is compared against (metrics_json)
               ('rule_version', 'string'), ('named_rate', 'number'), ('avg_position', 'number'), ('first_rate', 'number'), ('pos_visibility', 'number'),
               ('rate_period', 'string'), ('compare_json', 'string'), ('metrics_json', 'string'),
               # W2-E1 (2026-10-23, WAVE2_CONTRACTS.md §2): your pages AI read / cited and the page cited instead, product cards, ads and local cards.
               # sources_json (above) changes shape from this rule on: {v: 2, types, domains, n, list: <the old array>} (old rows hold the array)
               ('urls_json', 'string'), ('shopping_json', 'string'), ('ads_local_json', 'string'),
               # W2-E2 (2026-10-23, docs/ai-visibility-2026-10-23/fixes/W2-E2.md): ranges with the question as the sampling unit, share of voice over a declared
               # set + others (both denominators, mean normalised position), sentiment of every named answer, did an action work (difference in differences),
               # the owner's alert rules as evaluated, and this run's answers one by one (compact: the 28-day window and an action's before / after read them)
               ('ci_json', 'string'), ('sov_json', 'string'), ('sentiment_json', 'string'), ('impact_json', 'string'), ('alerts_rules_json', 'string'), ('units_json', 'string'),
               # W2-E3 (2026-10-23, WAVE2_CONTRACTS.md §2): the fan-out ranking gap, demand as a range (+ the monthly market trend), the owner's
               # uploaded AI reports for the period, the n8n execution ids of the run's parts, and the run's notes (lost / unanalysed answers,
               # questions asked outside their market, the persona effect on API answers)
               ('fanout_gap_json', 'string'), ('demand_json', 'string'), ('imports_json', 'string'), ('exec_ids', 'string'), ('notes_json', 'string'),
               # W2-E3 + W2-A contract addition (2026-10-23): the persona effect on API answers, [{role, with:{rate, n}, without:{rate, n}, delta, lo, hi,
               # significant}] (rates and the 95% interval of the difference in points 0-100; the 28-day pooled figures)
               ('persona_effect_json', 'string'),
    # CR17-F (2026-11-17, section 196): the software makers and platforms AI names (CMP.role software / your_platform), kept apart from the competitors
    ('software_json', 'string')]
# W2-E3 (2026-10-23, WAVE2_CONTRACTS.md §5): the owner's AI reports, uploaded in the app (W2-A writes, upsert by site_id + source + day + url +
# query): Bing Webmaster "AI Performance" (source bing_ai: citations per page and query across Copilot) and the Search Console performance
# export filtered to AI Mode / AI Overviews (source gsc_ai: impressions and clicks). The AI Visibility Tracker reads the period's rows.
AI_IMPORTS_TABLE = 'seo_ai_imports'
AI_IMPORTS_COLS = [('site_id', 'string'), ('domain', 'string'), ('source', 'string'), ('day', 'string'), ('url', 'string'), ('query', 'string'), ('impressions', 'number'),
                   ('citations', 'number'), ('clicks', 'number'), ('file_name', 'string'), ('imported_at', 'string'), ('import_id', 'string')]
# v4.9: one row per site per day from the AI Pulse (the panel on the fast engines; small aggregates, no answer text)
AI_DAILY_TABLE = 'seo_ai_daily'
AI_DAILY_COLS = [('site_id', 'string'), ('domain', 'string'), ('date', 'string'), ('checked_at', 'string'), ('run_id', 'string'), ('samples', 'number'), ('mentioned', 'number'), ('cited', 'number'),
                 ('mention_rate', 'number'), ('citation_rate', 'number'), ('share_of_voice', 'number'), ('visibility_score', 'number'), ('engines_json', 'string'), ('prompts_json', 'string'),
                 ('competitors_json', 'string'), ('sources_json', 'string'), ('alerts', 'string'), ('cost_usd', 'number'),
                 ('sample_json', 'string'),   # G6 (2026-10-18): the morning's rotating sample — mode, N a week, questions asked of the panel, strata covered
                 # F1b (2026-10-23): the rule the morning was counted under (mentioned = NAMED from it on), whether it asked the whole panel or a
                 # rotating sample, how many questions, which engines answered, a partial morning (an engine asked returned nothing), the mean
                 # place, the per-answer record the weekly run pools (named, cited, place, competitors named) and what could be read (A7)
                 ('rule_version', 'string'), ('sample_mode', 'string'), ('questions_asked', 'number'), ('engines_answered', 'string'), ('partial', 'boolean'),
                 ('avg_position', 'number'), ('detail_json', 'string'), ('readable_json', 'string')]
# v4.12 (AI_GROWTH_SPEC.md): the weekly AI Growth loop — what it does so the site gets named and cited, not only measured.
# seo_ai_pages: one row per site and key page: can an AI assistant read and quote it (raw HTML without JavaScript, answer in the first 200
# characters, a visible update date, question headings, sourced figures, size), and is it in Bing's index (Bing Webmaster GetUrlInfo) / submitted.
AI_PAGES_TABLE = 'seo_ai_pages'
AI_PAGES_COLS = [('site_id', 'string'), ('domain', 'string'), ('url', 'string'), ('kind', 'string'), ('checked_at', 'string'), ('status', 'number'), ('score', 'number'), ('checks_json', 'string'),
                 ('issues', 'string'), ('words_raw', 'number'), ('title', 'string'), ('updated_on', 'string'), ('bing_crawled_at', 'string'), ('bing_status', 'number'), ('submitted_at', 'string'),
                 ('submitted_via', 'string'), ('cited_by', 'string'), ('questions', 'string')]
# seo_ai_targets: the questions the site should win in AI answers and how — a new answer page (answer) or a refresh of the page it has (refresh);
# written by AI Growth, consumed by the Content Cadence (ai_pages_month), status queued -> writing -> written -> won (or skipped).
AI_TARGETS_TABLE = 'seo_ai_targets'
AI_TARGETS_COLS = [('target_id', 'string'), ('site_id', 'string'), ('domain', 'string'), ('prompt_id', 'string'), ('question', 'string'), ('keyword', 'string'), ('kind', 'string'), ('page_url', 'string'),
                   ('page_type', 'string'), ('fanout', 'string'), ('sources_json', 'string'), ('competitors', 'string'), ('engines', 'string'), ('stage', 'string'), ('value', 'number'), ('status', 'string'),
                   ('reason', 'string'), ('created_at', 'string'), ('updated_at', 'string'), ('request_id', 'string'), ('written_at', 'string'), ('won_at', 'string'),
                   # AIR (2026-11-06, DESIGN.md §2.F / §4.3, CONTRACTS.md §2): who owns the row ('ai_rank' = an AIR action on an `on` site; null = the
                   # AI Growth plan, whose exact-column writer sets all three null, which is how Growth reclaims a row when a site leaves `on`), the
                   # AIR action id, and when the page went live AND indexed (AIR's clock starts there, not at written_at)
                   # client reports 2026-11-16 (INV1 F11, CONTRACT_ISSUE1 item 3): what the state means, as a code the app turns into its own plain
                   # sentence (v5/code/_ai_question.js AQ.CODES / AQ.reason), and its arguments as JSON (page_url, keyword, date, market: never an id,
                   # a table name or money). `reason` stays for the admin view and the rows written before. Before the AIR block, which stays last.
                   ('reason_code', 'string'), ('reason_args', 'string'),
                   ('origin', 'string'), ('action_id', 'string'), ('live_at', 'string')]
# seo_ai_growth: one row per site and weekly run (what was done automatically, the plan, the earned-media list, the entity check)
AI_GROWTH_TABLE = 'seo_ai_growth'
AI_GROWTH_COLS = [('site_id', 'string'), ('domain', 'string'), ('run_id', 'string'), ('checked_at', 'string'), ('submitted', 'number'), ('submitted_json', 'string'), ('indexnow', 'string'),
                  ('pages_checked', 'number'), ('avg_score', 'number'), ('pages_json', 'string'), ('targets_json', 'string'), ('earned_json', 'string'), ('community_json', 'string'), ('entity_json', 'string'),
                  ('actions_json', 'string'), ('alerts', 'string'), ('cost_usd', 'number')]
# ---- AIR, the AI-ranking algorithm (2026-11-06, docs/ai-ranking-2026-11-05/DESIGN.md §6.9, frozen in CONTRACTS.md §2) ----
# Five tables, written ONLY by the AI Growth workflow's AIR chain (package P4) for sites in mode shadow / on; created by its "Ensure AI Rank …"
# nodes (createIfNotExists) and kept in step by sync_tables.py. Types: *_json, ids, dates and labels strings; core / names_client booleans;
# value, demand, feasibility, cites_28d, influence, placeability, alpha, beta, n_outcomes, prior_alpha, prior_beta numbers.
# seo_ai_rank_runs: one row per site and AIR run (insert): the panel, the diagnosis, the source graph, candidates, choice, the old logic's choice
# beside it, the memo, the cost, what was learned. At most 60 KB a row.
AI_RANK_RUNS_TABLE = 'seo_ai_rank_runs'
AI_RANK_RUNS_COLS = [('site_id', 'string'), ('domain', 'string'), ('run_id', 'string'), ('checked_at', 'string'), ('mode', 'string'), ('rule_version', 'string'),
                     ('panel_json', 'string'), ('diag_json', 'string'), ('sources_json', 'string'), ('candidates_json', 'string'), ('chosen_json', 'string'),
                     ('old_json', 'string'), ('compare_json', 'string'), ('memo_json', 'string'), ('cost_json', 'string'), ('learn_json', 'string'),
                     ('exec_id', 'string'), ('error', 'string'), ('stages_json', 'string')]   # FX-A RA-9 (additive): the compact stages, never trimmed
# seo_ai_rank_questions: one row per site and question (upsert site_id + prompt_id): intent, market, core window, arm, value, stage per engine, evidence
AI_RANK_QUESTIONS_TABLE = 'seo_ai_rank_questions'
AI_RANK_QUESTIONS_COLS = [('site_id', 'string'), ('domain', 'string'), ('prompt_id', 'string'), ('question', 'string'), ('intent', 'string'), ('market', 'string'),
                          ('core', 'boolean'), ('core_since', 'string'), ('core_until', 'string'), ('arm', 'string'), ('stratum', 'string'), ('value', 'number'),
                          ('demand', 'number'), ('demand_basis', 'string'), ('feasibility', 'number'), ('stage_json', 'string'), ('best_stage', 'string'),
                          ('parametric_json', 'string'), ('evidence_json', 'string'), ('first_named_at', 'string'), ('last_named_at', 'string'),
                          ('last_cited_at', 'string'), ('updated_at', 'string'), ('rule_version', 'string'), ('arm_since', 'string')]   # FX-A RA-2 (additive): when the question took its arm
# seo_ai_rank_actions: one row per AIR action (upsert action_id): lever, executor, scope, the pre-registration (never edited), verification, outcome.
# status: shadow | proposed | queued | in_progress | done | verified | not_happened | expired | refused (every one has an exit, state_lint.py)
AI_RANK_ACTIONS_TABLE = 'seo_ai_rank_actions'
AI_RANK_ACTIONS_COLS = [('action_id', 'string'), ('site_id', 'string'), ('domain', 'string'), ('lever', 'string'), ('executor', 'string'), ('scope', 'string'),
                        ('ref', 'string'), ('questions', 'string'), ('engines', 'string'), ('target_stage', 'string'), ('status', 'string'), ('sink', 'string'),
                        ('sink_ref', 'string'), ('expected_json', 'string'), ('prereg_json', 'string'), ('happened_at', 'string'), ('verify_json', 'string'),
                        ('outcome_json', 'string'), ('learned_at', 'string'), ('mode', 'string'), ('run_id', 'string'), ('created_at', 'string'), ('updated_at', 'string'),
                        ('client_url', 'string')]   # FX-A2 (additive): the address the client pasted on the step (written by the app, FX-C RC-3; kept on every upsert)
# seo_ai_rank_sources: one row per site and third-party page the answers cite (upsert site_id + url_key): type, author, placeability, influence
AI_RANK_SOURCES_TABLE = 'seo_ai_rank_sources'
AI_RANK_SOURCES_COLS = [('site_id', 'string'), ('domain', 'string'), ('url_key', 'string'), ('url', 'string'), ('host', 'string'), ('page_type', 'string'),
                        ('author_kind', 'string'), ('names_client', 'boolean'), ('rivals_named', 'string'), ('questions', 'string'), ('engines', 'string'),
                        ('cites_28d', 'number'), ('influence', 'number'), ('placeability', 'number'), ('placeability_why', 'string'), ('contact_email', 'string'),
                        ('contact_url', 'string'), ('source_from', 'string'), ('first_seen', 'string'), ('last_seen', 'string'), ('checked_at', 'string')]
# seo_ai_rank_priors: one row per lever x stage x engine group x scope (upsert prior_id): the Beta posterior and where it came from
AI_RANK_PRIORS_TABLE = 'seo_ai_rank_priors'
AI_RANK_PRIORS_COLS = [('prior_id', 'string'), ('lever', 'string'), ('stage', 'string'), ('engine_group', 'string'), ('scope', 'string'), ('alpha', 'number'),
                       ('beta', 'number'), ('n_outcomes', 'number'), ('prior_alpha', 'number'), ('prior_beta', 'number'), ('source', 'string'), ('updated_at', 'string'),
                       ('rule_version', 'string')]
# the new columns on existing tables that AIR alone writes (the harness excludes them from the other writers' exact-column checks)
AIR_ONLY_COLS = {'AI_PROMPTS': ['core_until'], 'AI_TARGETS': ['origin', 'action_id', 'live_at']}
AIR_MONITOR_COLS = ['ai_rank_mode', 'ai_rank_reserve', 'ai_rank_fanout_n', 'ai_rank_mentions', 'ai_rank_brave']
# KI (2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md §1): the three keyword-intelligence settings on seo_monitors (the last three columns)
KI_MONITOR_COLS = ['ki_mode', 'ki_refresh', 'ki_max_competitors']
# ---- KI: keyword intelligence (2026-11-08, docs/keyword-intel-2026-11-08/DESIGN.md + CONTRACTS.md §2), written ONLY by SEO Agent - Keyword
# Intelligence (build_ki.py, SEOagentKIntel1) and Site Admin's KI actions; one stored picture per site and market (`<ISO2>-<lang>`, e.g. AE-en).
# Every stored number has a sibling basis (measured | provider_estimate | modelled | inferred) + source + fetched_at; JSON columns are strings.
# Rule version `ki-1`. New tables are created by the workflow's own Ensure node (createIfNotExists); sync_tables.py adds later columns.
# Readers: KI_KW joins gate_lint (fitGate before insert, KI.readable(row) on read), KI_COMP the competitor pair (OK.sellsSame / class on read).
# seo_ki_runs: one row per KI run (insert): what ran, for which market and mode, which sections came back, counts, cost
KI_RUNS_TABLE = 'seo_ki_runs'
KI_RUNS_COLS = [('site_id', 'string'), ('domain', 'string'), ('run_id', 'string'), ('request_id', 'string'), ('kind', 'string'), ('market', 'string'),
                ('location_code', 'number'), ('language_code', 'string'), ('mode', 'string'), ('rule_version', 'string'), ('started_at', 'string'),
                ('finished_at', 'string'), ('status', 'string'), ('reason', 'string'), ('sections_json', 'string'), ('counts_json', 'string'),
                ('cost_dfs_usd', 'number'), ('cost_claude_usd', 'number'), ('config_json', 'string')]
# seo_ki_competitors: one row per site x market x comp_domain (upsert): class + basis, the score with its range, size tag, evidence, the
# client's choice (a `user` status is never changed by a run; a domain leaves only after misses >= 2) and the chosen competitor's profile
KI_COMP_TABLE = 'seo_ki_competitors'
KI_COMP_COLS = [('site_id', 'string'), ('domain', 'string'), ('market', 'string'), ('comp_domain', 'string'), ('class', 'string'), ('class_basis', 'string'),
                ('class_confidence', 'number'), ('scored', 'boolean'), ('score', 'number'), ('score_low', 'number'), ('score_high', 'number'),
                ('serp_share', 'number'), ('topic_sim', 'number'), ('geo_match', 'number'), ('ai_share', 'number'), ('size_tag', 'string'),
                ('seeds_seen', 'number'), ('seeds_total', 'number'), ('reasons_json', 'string'), ('evidence_json', 'string'), ('declared', 'boolean'),
                ('status', 'string'), ('status_by', 'string'), ('first_seen', 'string'), ('last_seen', 'string'), ('misses', 'number'),
                ('profile_json', 'string'), ('run_id', 'string'), ('updated_at', 'string')]
# seo_ki_keywords: one row per site x market x kw_key (upsert): every source that produced it, demand / GSC, intent + buyer stage, the gate,
# the gated multiplicative score with its range and the verdict (go | months | hard | gated), the cluster, the results page read, the page action
KI_KW_TABLE = 'seo_ki_keywords'
KI_KW_COLS = [('site_id', 'string'), ('domain', 'string'), ('market', 'string'), ('keyword', 'string'), ('kw_key', 'string'), ('sources_json', 'string'),
              ('source_count', 'number'), ('volume', 'number'), ('volume_basis', 'string'), ('volume_source', 'string'), ('cpc', 'number'), ('kd', 'number'),
              ('trend_json', 'string'), ('gsc_impressions', 'number'), ('gsc_clicks', 'number'), ('gsc_position', 'number'), ('gsc_page', 'string'),
              ('intent', 'string'), ('stage', 'string'), ('stage_evidence_json', 'string'), ('intent_confidence', 'number'), ('needs_review', 'boolean'),
              ('gate', 'string'), ('gate_reason', 'string'), ('gate_detail', 'string'), ('fit', 'number'), ('demand', 'number'), ('win', 'number'), ('value', 'number'), ('gap', 'number'),
              ('score', 'number'), ('score_low', 'number'), ('score_high', 'number'), ('low_confidence', 'boolean'), ('verdict', 'string'),
              ('cluster_id', 'string'), ('is_head', 'boolean'), ('cluster_size', 'number'), ('cluster_demand', 'number'), ('serp_read_at', 'string'),
              ('top10_json', 'string'), ('page_action', 'string'), ('page_url', 'string'), ('cannibal_json', 'string'), ('competitors_json', 'string'),
              ('striking', 'boolean'), ('run_id', 'string'), ('fetched_at', 'string'), ('updated_at', 'string'),
    # CR17-F (2026-11-17, section 196): the client service a kept search belongs to ('' = matches none: generic), for the per-service balance
    ('service', 'string')]
# seo_ki_gaps: one row per gap against the chosen competitor set (upsert gap_id): its type, the evidence, the action and its credits, its status
KI_GAPS_TABLE = 'seo_ki_gaps'
KI_GAPS_COLS = [('gap_id', 'string'), ('site_id', 'string'), ('domain', 'string'), ('market', 'string'), ('type', 'string'), ('keyword', 'string'),
                ('cluster_id', 'string'), ('competitor_domains_json', 'string'), ('client_position', 'number'), ('evidence_json', 'string'),
                ('sample_note', 'string'), ('action', 'string'), ('action_target', 'string'), ('credits', 'number'), ('status', 'string'), ('run_id', 'string'),
                ('created_at', 'string'), ('updated_at', 'string')]
BL_SNAP_COLS = [('site_id', 'string'), ('domain', 'string'), ('checked_at', 'string'), ('mode', 'string'), ('rank', 'number'), ('backlinks', 'number'), ('referring_domains', 'number'), ('referring_domains_nofollow', 'number'),
                ('spam_score', 'number'), ('broken_backlinks', 'number'), ('new_links', 'number'), ('lost_links', 'number'), ('important_lost', 'number'), ('spammy_new', 'number'), ('lost_json', 'string'), ('new_json', 'string'),
                ('competitors_json', 'string'), ('timeseries_json', 'string'), ('cost_usd', 'number'),
                ('union_domains', 'number'), ('best_links', 'number'), ('verified_live', 'number'), ('at_risk', 'number'), ('confirmed_lost', 'number'), ('referral_visits', 'number'),
                ('referral_key_events', 'number'), ('coverage_json', 'string'), ('anchors_json', 'string'), ('pages_json', 'string'), ('values_json', 'string'),   # v4.10 (BACKLINKS_SPEC.md): all sources merged + verified
                # BL-C (backlinks upgrade 2026-12-10, contract 4): the real linking domains (not farm / spam / automatic / own or sister) next to
                # union_domains (the raw count), and the won / best links that changed this week (sync_tables.py adds them to the live table)
                ('real_domains', 'number'), ('link_alerts_json', 'string')]
PROSPECT_COLS = [('site_id', 'string'), ('domain', 'string'), ('prospect_domain', 'string'), ('type', 'string'), ('rank', 'number'), ('spam_score', 'number'), ('detail', 'string'), ('source_url', 'string'), ('target_url', 'string'),
                 ('status', 'string'), ('first_seen', 'string'), ('last_seen', 'string'), ('won_at', 'string'), ('outreach_subject', 'string'), ('outreach_body', 'string'), ('note', 'string'),
                 ('score', 'number'), ('origin', 'string'), ('contact_email', 'string'), ('contact_url', 'string'), ('contacted_at', 'string'), ('followup_step', 'number'),
                 ('followup_subject', 'string'), ('followup_body', 'string'), ('verified_at', 'string'),   # v4.10: value x likelihood score, where it came from, a contact found on the site, follow-up drafts (1 + 2), won only after the link is verified
                 ('drafted_at', 'string'),   # P34-1 (2026-10-12): when the stored draft was written. Empty, or before the D12 / D13 gates = superseded: cleared, never counted, never offered (v5/code/_drafts.js, app/shared/src/outreach.ts)
    # CR17-F (2026-11-17, section 196): set when the AI question a prospect came from was retired (never pitched since); the row and its status stay
    ('retired_at', 'string')]
# v4.10: the link ledger — one row per site and referring domain, merged from every source (DataForSEO, Bing Webmaster Tools, the Search Console
# links export, GA4 referrals, Wikipedia / Hacker News / news / web mentions) and verified by fetching the linking page (BACKLINKS_SPEC.md).
LINKS_TABLE = 'seo_backlinks'
LINKS_COLS = [('site_id', 'string'), ('domain', 'string'), ('ref_domain', 'string'), ('kind', 'string'), ('from_url', 'string'), ('to_url', 'string'), ('anchor', 'string'), ('anchor_kind', 'string'),
              ('rel', 'string'), ('placement', 'string'), ('link_type', 'string'), ('relevance', 'number'), ('note', 'string'), ('sources', 'string'), ('source_count', 'number'),
              ('first_seen', 'string'), ('last_seen', 'string'), ('status', 'string'), ('lost_at', 'string'), ('lost_reason', 'string'), ('miss_count', 'number'),
              ('verify', 'string'), ('verified_at', 'string'), ('noindex', 'boolean'), ('canonical_elsewhere', 'boolean'), ('outbound', 'number'), ('page_title', 'string'), ('context', 'string'),
              ('authority', 'number'), ('dr', 'number'), ('cc_rank', 'number'), ('page_keywords', 'number'), ('spam_score', 'number'), ('original', 'boolean'), ('sitewide', 'number'), ('links', 'number'),
              ('visits', 'number'), ('key_events', 'number'), ('ai_cited', 'boolean'), ('seo_value', 'number'), ('referral_value', 'number'), ('brand_value', 'number'), ('updated_at', 'string'),
              # R2-5 (backlinks round 2 review): our last attempt on the linking page (any reading, a blocked one included); verified_at stays the
              # last reading that answered. Verify Requests counts `due` from it and backs off a page that refused us. sync_tables.py adds it on deploy.
              ('checked_at', 'string')]
# v4.10: links the person uploads in the web app (Search Console Links report exports: "Latest links", "More sample links", "Top linking sites";
# or any CSV of linking pages). Raw evidence; the Backlink Monitor merges the latest import per site and source into the ledger.
# v4.10: the Common Crawl web graph per site, written by the linkgraph job (n8n/seo-agent/linkgraph/, once per graph release): the site's
# referring domains (kind link), domains that link to a competitor and not to the site (gap, links_to = the competitors) and authority ranks
# for the site's other referrers (rank). hc_pos / pr_pos = harmonic-centrality / PageRank position among ~133M domains (1 = best).
# v4.13 Link Builder (LINK_BUILDER_SPEC.md): one row per site x prospect domain x type with the qualification, contacts, our page, the link
# text and the drafted sequence (the app sends it); the listings checklist; what each won link did for its page.
LINK_OUTREACH_TABLE = 'seo_link_outreach'
LINK_OUTREACH_COLS = [('site_id', 'string'), ('domain', 'string'), ('prospect_domain', 'string'), ('type', 'string'), ('status', 'string'), ('score', 'number'),
                      ('fit', 'number'), ('fit_reason', 'string'), ('checks_json', 'string'), ('page_url', 'string'), ('page_title', 'string'), ('evidence', 'string'),
                      ('contacts_json', 'string'), ('contact_email', 'string'), ('contact_form_url', 'string'), ('country', 'string'), ('language', 'string'),
                      ('target_url', 'string'), ('target_reason', 'string'), ('anchor_hint', 'string'), ('sequence_json', 'string'), ('deadline', 'string'),
                      ('drafted_at', 'string'), ('checked_at', 'string'), ('request_id', 'string'),
                      # CR17-E (client report 2026-11-17, C4; build section 195): the link text itself (the business name, our page's own
                      # title without the brand suffix, or the bare address; never a keyword) beside its kind `anchor_hint`, and a code for
                      # the verdict (`reason_code`: competitor | government | platform | job_board | sells_links | low_authority | off_topic |
                      # no_matching_page | ...; OK.reasonCode), so a website-level verdict reaches every row of that website and the app
                      # never parses a sentence. Package F (C5) proposes the same `reason_code` column: one column, both packages.
                      ('anchor_text', 'string'), ('reason_code', 'string')]
LISTINGS_TABLE = 'seo_listings'
LISTINGS_COLS = [('site_id', 'string'), ('domain', 'string'), ('listing_id', 'string'), ('name', 'string'), ('category', 'string'), ('status', 'string'),
                 ('profile_url', 'string'), ('rel', 'string'), ('competitors', 'string'), ('submit_url', 'string'), ('priority', 'number'), ('why', 'string'),
                 ('checked_at', 'string'), ('submitted_at', 'string'), ('note', 'string'),
                 # R3-P5 (backlinks round 3, item 11, 2026-12-11): brand links. When the person marked the profile listed (listed_at, set by the
                 # app's "I'm listed") and when our own reading first found its link (linked_at); the AI visibility "Named" share (a percent,
                 # seo_ai_visibility.mention_rate) at the reading on or before listed_at and at the first reading 4+ weeks after linked_at
                 ('listed_at', 'string'), ('linked_at', 'string'), ('named_before', 'number'), ('named_before_at', 'string'), ('named_after', 'number'), ('named_after_at', 'string')]
LINK_IMPACT_TABLE = 'seo_link_impact'
LINK_IMPACT_COLS = [('site_id', 'string'), ('domain', 'string'), ('ref_domain', 'string'), ('from_url', 'string'), ('target_url', 'string'), ('t0', 'string'),
                    ('weeks', 'number'), ('base_position', 'number'), ('base_clicks', 'number'), ('position', 'number'), ('clicks', 'number'),
                    ('page_change', 'number'), ('control_change', 'number'), ('control_spread', 'number'), ('effect', 'number'), ('verdict', 'string'),
                    ('note', 'string'), ('keyword', 'string'), ('updated_at', 'string'),
                    # G12 (2026-10-13, FIX_PLAN): the same control-group reading now also measures a PAGE CHANGE, so each row says
                    # which it is — kind `link` (a won link, ref_domain set) or `page_change` (a page that went live or was rewritten,
                    # ref_domain empty), and `change` names the change (published | rewritten).
                    ('kind', 'string'), ('change', 'string'),
                    # R3-P4 (backlinks round 3, item 9, 2026-12-11): the page's Search Console numbers for the 28 days before and the 28 days from the
                    # day the link was first seen (base_clicks / clicks / base_position / position hold the same windows when basis = search_console),
                    # the days per window read (28, or 0 before both are in), other links / page changes that reached the page in those weeks, the
                    # page's and the site's other pages' impression change in percent, and basis (search_console | positions). sync_tables.py adds them.
                    ('base_impressions', 'number'), ('impressions', 'number'), ('window_days', 'number'), ('other_changes', 'number'),
                    ('page_lift', 'number'), ('control_lift', 'number'), ('basis', 'string'),
                    ('rel', 'string')]   # R3-P4 (contract 11): the rel our check read on the new link ('' = not read), so the app labels it dofollow / nofollow
# R3-P4 (round-3 contract 12): one row per site and week, written by the Link Builder run (upsert by site_id + week): real referring sites, impressions
# of the pages real links point to (last 28 complete days, Search Console), links won (the funnel's won stage), the AI "Named" rate (percent).
BL_SCORECARD_TABLE = 'seo_backlink_scorecard'
BL_SCORECARD_COLS = [('site_id', 'string'), ('domain', 'string'), ('week', 'string'), ('real_domains', 'number'), ('linked_pages_impressions', 'number'),
                     ('links_won', 'number'), ('named_rate', 'number'), ('created_at', 'string')]
# B3 (launch gaps 2026-12-16, competitor link intelligence, kit v5/code/_comp_links.js): the sites that link to the website's chosen competitors
# (up to 5), as DataForSEO's index sees them (never Ahrefs: its free DR licence does not cover competitors' links). One row per site x competitor x
# linking site (upsert by site_id + competitor + ref_domain), written by the Backlink Monitor: the monthly full run reads each competitor's
# strongest linking sites (one link per site), the weekly watch the new ones since the last check. rank / page_rank / spam_score are DataForSEO's
# 0-1000 and 0-100 scales; method is the way the link was likely won (guest_post | resource | directory | editorial | forum | other, method_why
# says why); links_to_us / shared_n / competitors are this run's reading (the app counts again from every row it reads); source monthly | weekly;
# seen_at our first sighting, read_at our last, new_at when a run first saw it as new (the weekly alert). sync_tables.py creates the table.
COMP_LINKS_TABLE = 'seo_competitor_links'
COMP_LINKS_COLS = [('site_id', 'string'), ('domain', 'string'), ('competitor', 'string'), ('ref_domain', 'string'), ('source_url', 'string'),
                   ('source_title', 'string'), ('target_url', 'string'), ('anchor', 'string'), ('rank', 'number'), ('page_rank', 'number'),
                   ('spam_score', 'number'), ('dofollow', 'boolean'), ('rel', 'string'), ('first_seen', 'string'), ('method', 'string'),
                   ('method_why', 'string'), ('links_to_us', 'boolean'), ('shared_n', 'number'), ('competitors', 'string'), ('source', 'string'),
                   ('seen_at', 'string'), ('read_at', 'string'), ('new_at', 'string')]
# R3-P6 (backlinks round 3, 2026-12-11, items 6 and 8): the month's link assets per website, written by SEO Agent - Link Assets (SEOagentLinkAst1).
# One row per website x kind x month (key `<site_id>:<kind>:<YYYY-MM>`): kind `data_report` (datasets with samples and method, the figures the
# writer may use, the page draft and press summary with the real numbers filled in, pitch lines that each quote one number and the known sites
# they go to) or `tool_plan` (one search with tool intent, its monthly searches, the outline, a single-file calculator draft with [bracketed]
# assumptions, the ranking pages read and the sites likely to link). status: draft | needs_edit (the gate's reasons in reason_text / gate_json) |
# skipped (too little data: reason_code + reason_text) | failed | approved | published | dismissed | built. The engine writes every column but the
# last four; the app writes status (approved / published / dismissed / built), approved_at, approved_by, published_url and cms_json. Never
# published or sent by the engine.
DATA_REPORTS_TABLE = 'seo_data_reports'
DATA_REPORTS_COLS = [('key', 'string'), ('site_id', 'string'), ('domain', 'string'), ('kind', 'string'), ('month', 'string'), ('status', 'string'),
                     ('reason_code', 'string'), ('reason_text', 'string'), ('title', 'string'), ('datasets_json', 'string'), ('figures_json', 'string'),
                     ('method_text', 'string'), ('page_md', 'string'), ('press_summary', 'string'), ('pitches_json', 'string'), ('prospects_json', 'string'),
                     ('tool_json', 'string'), ('gate_json', 'string'), ('run_id', 'string'), ('created_at', 'string'), ('updated_at', 'string'),
                     ('approved_at', 'string'), ('approved_by', 'string'), ('published_url', 'string'), ('cms_json', 'string')]
LINK_GRAPH_TABLE = 'seo_link_graph'
LINK_GRAPH_COLS = [('site_id', 'string'), ('domain', 'string'), ('release', 'string'), ('kind', 'string'), ('ref_domain', 'string'), ('hc_pos', 'number'), ('pr_pos', 'number'),
                   ('n_hosts', 'number'), ('links_to', 'string'), ('checked_at', 'string')]
LINK_IMPORTS_TABLE = 'seo_link_imports'
LINK_IMPORTS_COLS = [('site_id', 'string'), ('domain', 'string'), ('import_id', 'string'), ('source', 'string'), ('ref_domain', 'string'), ('from_url', 'string'), ('to_url', 'string'),
                     ('anchor', 'string'), ('links', 'number'), ('last_crawled', 'string'), ('imported_at', 'string'),
                     # launch gaps B1 (2026-12-16): the export's Domain rating (Ahrefs) and link type; Link Merge uses them until our own check reads the page
                     ('dr', 'number'), ('rel', 'string')]
AUDITS_COLS = [('site_id', 'string'), ('domain', 'string'), ('audit_id', 'string'), ('audited_at', 'string'), ('report_type', 'string'), ('health_score', 'number'), ('grade', 'string'), ('pages_crawled', 'number'),
               ('findings', 'number'), ('critical', 'number'), ('high', 'number'), ('medium', 'number'), ('low', 'number'), ('scheduled', 'boolean'), ('request_id', 'string'),
               # B-5 + INVARIANTS rule 1 (F-B, 2026-10-17): whether the crawl ran JavaScript (a JavaScript crawl is never compared like for like
               # with a plain one), the version of the engine's checks the audit ran (a finding that left the list because a check changed is
               # not "fixed"), and the keys the engine did not count as fixed, as JSON text, so the app's lists follow (run sync_tables.py)
               ('crawl_js', 'boolean'), ('checks_version', 'string'), ('not_fixed_json', 'string')]
AUDIT_FINDINGS_COLS = [('site_id', 'string'), ('domain', 'string'), ('audit_id', 'string'), ('audited_at', 'string'), ('finding_key', 'string'), ('category', 'string'), ('severity', 'string'), ('title', 'string'), ('affected_count', 'number'),
                       # R19 (2026-10-14, FIX_PLAN §3.12): how many pages the count above was measured on. 31 of 45 URL inspections failed in
                       # execution 550, so a finding measured on 14 pages was compared with one measured on 25 and called an improvement.
                       # With the sample stored, the next audit prints "not compared: the sample moved" instead of a delta (run sync_tables.py).
                       ('checked', 'number'),
                       # G26 (2026-10-12, FIX_PLAN): the impact weight that ordered the fix list (severity x pages affected x their clicks and
                       # impressions x their place in the site) and the one sentence that explains it, so the app can order the same way
                       ('impact', 'number'), ('impact_basis', 'string'),
                       # G11 (2026-10-13, FIX_PLAN): "I fixed this" in the app sets recheck_state to `requested` (with recheck_requested_at);
                       # the next daily Page Watch answers it on the site's key pages and writes back `fixed` / `still_open` / `not_checked`
                       # with the rule it used and one sentence of evidence - days instead of waiting for the next monthly audit (1.10).
                       ('recheck_state', 'string'), ('recheck_requested_at', 'string'), ('recheck_at', 'string'), ('recheck_rule', 'string'), ('recheck_note', 'string'),
                       # B5-11 (W3-G, 2026-10-17): the finding's evidence line and up to 5 example addresses (JSON text), so the read API
                       # (`GET /api/v1/websites/:id/audits/:auditId`) can say WHY a finding is there; rows before this answer null (run sync_tables.py)
                       ('evidence', 'string'), ('sample_urls', 'string'),
                       # B-5 (F-B, 2026-10-17): the version of the check that raised the finding (Audit_Diff CHECK_CHANGES); '' on older rows
                       ('check_version', 'string')]

# ---- the daily key-page watch and Google's view of those pages (G11 + G25, 2026-10-13, FIX_PLAN) ----
# One row per site and key page: today's raw reading (status, a redirect that appeared, noindex, canonical, title, description, H1s, whether
# robots.txt blocks it) with the change history, plus what Search Console's URL Inspection said about the same page (index state, the
# canonical Google chose, its last crawl, mobile usability, rich results) - written by the weekly rotation, which spends at most
# PW.PER_RUN of Google's 2,000-a-day quota per property. The site-level fingerprint (robots.txt hash, when the watch last ran) lives in
# seo_cache under `watch:<site_id>`, beside the sitemap fingerprints.
PAGE_WATCH_TABLE = 'seo_page_watch'
PAGE_WATCH_COLS = [('site_id', 'string'), ('domain', 'string'), ('url', 'string'), ('kind', 'string'), ('weight', 'number'), ('checked_at', 'string'),
                   ('status', 'number'), ('location', 'string'), ('noindex', 'boolean'), ('noindex_source', 'string'), ('canonical', 'string'), ('canonical_ok', 'boolean'),
                   ('title', 'string'), ('title_hash', 'string'), ('titles', 'number'), ('description', 'string'), ('h1', 'string'), ('h1s', 'number'),
                   ('robots_blocked', 'boolean'), ('robots_hash', 'string'), ('state', 'string'), ('changes', 'string'), ('last_change_at', 'string'),
                   ('changed_count', 'number'), ('error', 'string'),
                   ('inspect_at', 'string'), ('index_state', 'string'), ('indexed', 'string'), ('coverage', 'string'), ('google_canonical', 'string'),
                   ('last_crawl', 'string'), ('mobile', 'string'), ('rich_results', 'string'), ('inspect_error', 'string'),
                   # build section 194 (client report 2026-11-17, F5 / F10): the address this page moved to, a permanent redirect to a working page
                   # of the same site seen on two reads (v5/code/_moves.js MV.confirm). The watch then reads the new address instead, and the
                   # ladder / content log / AI question / AI readiness rows follow it. '' = it did not move.
                   ('moved_to', 'string'),
                   # CR17-FX-INDEX (review R1 M1): the verdict on where this page's redirect landed at its last read (moved / temporary / gone / error /
                   # home / noindex / loop / offsite / canonical_elsewhere / locale / broken; '' = no redirect, or a row before this fix). A page that
                   # keeps redirecting is judged again every day; a verdict that changed (a target that broke after the move) raises an alert.
                   ('redirect_verdict', 'string')]

# ---- Index coverage (2026-10-29, docs/indexing-2026-10-29/DESIGN.md §2): which pages Google left out, why, and what to do. Written ONLY by
# SEO Agent - Index Coverage (build_index_coverage.py, SEOagentIndexCv1, daily), read by the web app's Indexing page. It reads the Site Tracker's
# seo_pages / seo_page_watch and the content log / ladders, and writes none of them. Run sync_tables.py after deploying (new tables are created by
# the workflow's own Ensure nodes; columns added later reach a live table only through sync_tables.py).
# seo_index_pages: one row per website and URL (upsert on site_id + url, changed rows only). `state` indexed | not_indexed | excluded | unknown
# (never checked) | error (the last check failed); `cause` a DESIGN §4 code ('' when simply indexed); `action` none | site_fix | links | quality |
# duplicate | wait | leave_out; the raw URL Inspection fields beside our own read of the page; `link_from` a JSON list (<= 5) of indexed pages
# that could link here; `note` the client's sentence.
INDEX_PAGES_TABLE = 'seo_index_pages'
INDEX_PAGES_COLS = [('site_id', 'string'), ('domain', 'string'), ('url', 'string'), ('lane', 'string'), ('sources', 'string'), ('in_sitemap', 'boolean'),
                    ('sitemap_lastmod', 'string'), ('first_seen_at', 'string'), ('published_at', 'string'), ('impressions_28d', 'number'), ('clicks_28d', 'number'),
                    ('last_impression_at', 'string'), ('state', 'string'), ('evidence', 'string'), ('cause', 'string'), ('action', 'string'),
                    ('verdict', 'string'), ('coverage', 'string'), ('indexing_state', 'string'), ('robots_state', 'string'), ('page_fetch_state', 'string'), ('crawled_as', 'string'),
                    ('google_canonical', 'string'), ('user_canonical', 'string'), ('last_crawl', 'string'), ('referring_count', 'number'), ('google_sitemaps', 'number'),
                    ('inspect_at', 'string'), ('fetch_at', 'string'), ('http_status', 'number'), ('final_url', 'string'), ('noindex', 'string'), ('page_canonical', 'string'),
                    ('words', 'number'), ('title', 'string'), ('indexed_since', 'string'), ('dropped_at', 'string'), ('checks', 'number'), ('next_check_at', 'string'),
                    ('needs_person', 'boolean'), ('link_from', 'string'), ('merge_into', 'string'), ('note', 'string'), ('updated_at', 'string'),
                    # fix wave 1 (docs/indexing-2026-10-29/FIX_CONTRACT.md): our own read saw the site fix while Google still shows the old reason
                    # (X7; ISO, '' = none), and "ask Google to read it" in Search Console (X8; at most 5 pages a site a week)
                    ('fix_seen_at', 'string'), ('ask_google', 'boolean'),
                    # fix wave 2 (ENGINE_BUILD.md "Fix wave 2"): Google read the page AFTER the fix we saw and still reported the same cause
                    # (N3; ISO of that crawl, '' = none; no new fix_seen_at until our read sees the problem again or Google's reason changes),
                    # and when the page was last marked "ask Google to read it" (N6; kept after the mark ends, so at most 5 NEW marks a
                    # site in any 7 days)
                    ('fix_failed_at', 'string'), ('ask_google_at', 'string'),
                    # wave 2 (DESIGN_WAVE2.md §2.1 / §2.3): which of the website's own pages link here today (JSON list of up to 3 source URLs
                    # read from the home page and the page's parent; '' = none found; 'unread' = the home page could not be read this run,
                    # nothing concluded); when the client said "I asked Google" (written by the APP only, ISO; the engine carries it) and
                    # when Google read the page after that ask (the inspection's last crawl, written by the engine, ISO)
                    ('linked_by', 'string'), ('asked_google_at', 'string'), ('google_read_after_ask_at', 'string'),
                    # client report 2026-11-05 (devaicon.com): when the client last published an improved version of this page at the same
                    # address (an "Improve this page" run, seo_content_log existing_page_url = published_url, its published_at; ISO, '' = never).
                    # A page Google read and left out is "improved, waiting for Google" until Google's last crawl is newer (IX.improveState)
                    ('improved_at', 'string'),
                    # 2026-11-05 (production evidence, devaicon.com): the improvement was confirmed published at ANOTHER address (the
                    # content log's published_url when it differs from existing_page_url); '' = at this address. While this page still
                    # opens, the two compete: the step is a permanent redirect to it (IX.improveState 'moved', app site task indexing:merge)
                    ('improved_to', 'string'),
                    # wave 3 (docs/indexing-2026-10-29/DESIGN_WAVE3.md §2.1): the order of the work (1..N for pages that should be in Google and
                    # are not, 0 = not ranked); 3 weeks with no visit from Google (escalated_at ISO, kept while it holds, '' as soon as it does not;
                    # escalate_why a comma list of not_asked / asked_no_visit / weak_links / short_page / not_in_sitemap / sitemap_no_dates); the
                    # client's own word on the page (type_override important | utility | '': written by the APP only, the engine reads it and
                    # writes back what it read, like asked_google_at); our robots.txt verdict for Googlebot (robots_ok yes | no | '' = not read);
                    # how deep the website links it (link_depth 1 = from the home page, 2 = from a page the home page links, 0 = unknown) and
                    # from how many pages read (linked_n); when IndexNow last accepted it (indexnow_at ISO, '' = never)
                    ('priority', 'number'), ('escalated_at', 'string'), ('escalate_why', 'string'), ('type_override', 'string'), ('robots_ok', 'string'),
                    ('link_depth', 'number'), ('linked_n', 'number'), ('indexnow_at', 'string')]
# seo_index_history: insert only, one row per state / cause change of a page
INDEX_HISTORY_TABLE = 'seo_index_history'
INDEX_HISTORY_COLS = [('site_id', 'string'), ('url', 'string'), ('at', 'string'), ('state', 'string'), ('cause', 'string'), ('evidence', 'string'), ('verdict', 'string'), ('coverage', 'string')]
# seo_index_runs: one row per website and run (the app's hero and history; the next run of the same day reads `inspected` to stay inside the day's cap)
INDEX_RUNS_TABLE = 'seo_index_runs'
INDEX_RUNS_COLS = [('site_id', 'string'), ('domain', 'string'), ('run_at', 'string'), ('request_id', 'string'), ('known', 'number'), ('indexed', 'number'),
                   ('not_indexed', 'number'), ('excluded', 'number'), ('unknown', 'number'), ('errors', 'number'), ('new_pages', 'number'), ('new_indexed', 'number'),
                   ('inspected', 'number'), ('reused', 'number'), ('fetched', 'number'), ('quota_cap', 'number'), ('backlog_left', 'number'),
                   ('by_cause_json', 'string'), ('by_action_json', 'string'), ('dropped_json', 'string'), ('freeze', 'boolean'), ('freeze_reason', 'string'), ('note', 'string'),
                   # an addition to DESIGN §2.3 (docs/indexing-2026-10-29/ENGINE_BUILD.md "Contract changes"): what the sitemap reading found, so the app can
                   # raise its "no sitemap submitted" / "sitemap errors" step (DESIGN §8) from a field, not from the note's words. JSON:
                   # { submitted: n | null (not read), submitted_errors, submitted_warnings, pending, read, fetched, urls, capped, robots_status, errors: [{url, error}] }
                   ('sitemaps_json', 'string'),
                   # wave 3 (DESIGN_WAVE3.md §2.1 / §2.8): pages escalated after 3 weeks with no visit, pages the client asked Google about that
                   # Google has not read yet, pages IndexNow accepted in this run (sitemaps_json also gains `dates` and `indexnow`)
                   ('escalated', 'number'), ('asked_waiting', 'number'), ('indexnow_sent', 'number')]
# seo_google_events: global (not per website), upsert on event_id - Google's Search Status Dashboard incidents (`gssd:<id>`) and the spam-policies
# page fingerprint (`spam_policies:<hash>`). kind core | spam | policy_doc | other; status rolling_out | complete | changed.
GOOGLE_EVENTS_TABLE = 'seo_google_events'
GOOGLE_EVENTS_COLS = [('event_id', 'string'), ('source', 'string'), ('kind', 'string'), ('title', 'string'), ('started_at', 'string'), ('ended_at', 'string'),
                      ('status', 'string'), ('url', 'string'), ('seen_at', 'string'), ('updated_at', 'string')]
# seo_update_impact: upsert on site_id + event_id - what a finished core / spam update did to the website's pages (before vs after, by page)
UPDATE_IMPACT_TABLE = 'seo_update_impact'
UPDATE_IMPACT_COLS = [('site_id', 'string'), ('domain', 'string'), ('event_id', 'string'), ('event_title', 'string'), ('compared_at', 'string'), ('before_from', 'string'),
                      ('before_to', 'string'), ('after_from', 'string'), ('after_to', 'string'), ('pages', 'number'), ('dropped', 'number'), ('stable', 'number'),
                      ('gained', 'number'), ('pages_json', 'string'), ('note', 'string')]

# ---- reuse instead of repeat (v4.6): one key/value cache for results that do not need to be fetched again ----
# keys: 'age:<domain>' (registration date, 365 days), 'desc:<domain>' (site description, 30 days), 'sitemap:<site_id>' (sitemap fingerprint)
# v4.9: 'ai_brands:<site_id>' (brand names AI uses for competitors -> their domain, learned by the Answer Analyst), 'ai_index:<site_id>' (the monthly AI-answer database view)
# v4.12: 'indexnow:<site_id>' (the site's IndexNow key; the owner hosts https://<domain>/<key>.txt)
# v4.16 (G11): 'watch:<site_id>' (the daily key-page watch: the robots.txt fingerprint and when it last ran)
CACHE_TABLE = 'seo_cache'
CACHE_COLS = [('key', 'string'), ('kind', 'string'), ('site_id', 'string'), ('value', 'string'), ('updated_at', 'string')]

# ---- pipeline (v4.8, PIPELINE_FEATURE_SPEC §9.1): per-ladder Auto / Manual, priority and status, written by the web app through the n8n public API ----
# One row per ladder (ladder_id = seo_ladders.ladder_id) plus one row per site with ladder_id '_site' holding the website defaults (mode for new ladders,
# opportunities, auto_start, max_active, max_waiting). A ladder without a row = the site's default mode (else auto), active, priority by start date.
LADDER_SETTINGS_TABLE = 'seo_ladder_settings'
LADDER_SETTINGS_COLS = [('ladder_id', 'string'), ('site_id', 'string'), ('domain', 'string'), ('head_keyword', 'string'), ('mode', 'string'), ('priority', 'number'), ('status', 'string'),
                        ('plan_type', 'string'), ('reach', 'number'), ('source', 'string'), ('opportunities', 'string'), ('auto_start', 'boolean'), ('max_active', 'number'), ('max_waiting', 'number'),
                        ('created_at', 'string'), ('updated_at', 'string'),
                        # 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §5.5 / §14): who chose a ladder's keyword (client_typed | client_picked |
                        # system_announced; '' = client_typed) and, on the '_site' row, the website's autopilot level (1 | 2 | 3; empty = 2)
                        ('chosen_by', 'string'), ('autopilot_level', 'number'),
                        # F-KW (2026-10-20, plan §5.6): when the app's fresh Keyword Check of a ladder planned 60+ days ago PASSED (ISO). The Content
                        # Cadence writes no page of such a ladder until it is set (a check that fell pauses the ladder instead). Written by the app.
                        ('rechecked_at', 'string')]

# ---- the per-website 7-day cycle (2026-10-19, SCHEDULING_KEYWORDS_PLAN.md §4 / §7 / §14; app mirror app/shared/src/cycles.ts) ----
# seo_cycles: one row per website (upsert by site_id), written by the Site Kickoff and the Cycle Dispatcher. Times are ISO UTC; tz is IANA;
# cycle_weekday 0-6 (Sunday 0) in tz; local_time 'HH:MM'; monthly_day 1-28; current_key 'cyc:<site_id>:<YYYY-MM-DD>' (the local due date).
CYCLES_TABLE = 'seo_cycles'
CYCLES_COLS = [('site_id', 'string'), ('domain', 'string'), ('anchor_at', 'string'), ('tz', 'string'), ('cycle_weekday', 'number'), ('local_time', 'string'),
               ('monthly_day', 'number'), ('next_due_at', 'string'), ('next_preview_at', 'string'), ('current_key', 'string'), ('status', 'string'),
               ('skip_jobs', 'string'), ('last_cycle_at', 'string'), ('last_monthly_key', 'string'), ('adopted', 'boolean'), ('updated_at', 'string')]
# seo_cycle_jobs: one row per website x cycle x job (upsert by key = '<cycle_key>:<job>'), written by the dispatcher BEFORE it starts the job
# (record-then-start). status: starting | running | done | skipped | refused | failed | gave_up; ledger_key 'cycle:<cycle_key>:<job>'.
CYCLE_JOBS_TABLE = 'seo_cycle_jobs'
CYCLE_JOBS_COLS = [('key', 'string'), ('site_id', 'string'), ('cycle_key', 'string'), ('job', 'string'), ('workflow_id', 'string'), ('status', 'string'),
                   ('attempts', 'number'), ('run_id', 'string'), ('ledger_key', 'string'), ('monthly', 'boolean'), ('reason', 'string'), ('due_at', 'string'),
                   ('started_at', 'string'), ('finished_at', 'string'), ('updated_at', 'string')]
# seo_skips: the client's decisions on the "Coming up" plan, written by the app; read by the Content Cadence. key '<site_id>:<cycle_key|always>:<item_key>',
# item_key = the normalised keyword (lower case, non-alphanumerics -> one space); decision skip | approve; scope cycle | always.
SKIPS_TABLE = 'seo_skips'
SKIPS_COLS = [('key', 'string'), ('site_id', 'string'), ('cycle_key', 'string'), ('item_key', 'string'), ('decision', 'string'), ('scope', 'string'),
              ('by', 'string'), ('created_at', 'string'),
              # F-KW (2026-10-20): the item an approval is for (the CyclePreviewItem's source and ladder_id), so it never approves another page
              # that shares the keyword; empty = an older keyword-only row (approved only when one item alone has that keyword)
              ('source', 'string'), ('ladder_id', 'string')]

# ---- rank protection (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md) ----
# New tables only: the main workflow reads none of them (ground rule G1). One writer per table (G3).
# seo_rank_protect: the per-site switch (key '<site_id>|_site': mode '' | off | shadow | on, read_cap) and the per-ladder "Look after this
# ladder" setting (key '<site_id>|<ladder_id>'). Written only by the Site Admin action `rank_protect` (the app calls it).
RANK_PROTECT_TABLE = 'seo_rank_protect'
RANK_PROTECT_COLS = [('key', 'string'), ('site_id', 'string'), ('domain', 'string'), ('ladder_id', 'string'), ('mode', 'string'), ('read_cap', 'number'),
                     ('look_after', 'boolean'), ('look_after_cap', 'number'), ('look_after_since', 'string'), ('look_after_by', 'string'),
                     ('updated_at', 'string'), ('updated_by', 'string')]
# seo_rank_readings: the clean weekly readings of protected searches (normal-priority queue, exact addresses), written only by the Rank Tracker's
# RP chain; upsert on key '<site_id>|<keyword>|<location_code>|<YYYY-MM-DD>'. seo_rank_history is never touched by rank protection.
READINGS_TABLE = 'seo_rank_readings'
READINGS_COLS = [('key', 'string'), ('site_id', 'string'), ('domain', 'string'), ('ladder_id', 'string'), ('keyword', 'string'), ('location_code', 'number'),
                 ('checked_at', 'string'), ('site_position', 'number'), ('site_url', 'string'), ('target_url', 'string'), ('target_position', 'number'),
                 ('own_json', 'string'), ('n', 'number'), ('clean', 'boolean'), ('top10_json', 'string'), ('src', 'string'), ('failed', 'string'),
                 # fix-kit2 (2026-12-16, REVIEW_VERIFY M-3 / H5): the top 20 of the reading (D7 tells a page new to the results from one that sat at
                 # #11-#20) and the AI Overview the answer carried ('cited' | 'present' | ''); added to the live table by sync_tables.py
                 ('top20_json', 'string'), ('aio', 'string')]
# seo_keyword_state: one row per site x keyword x market, written only by the Site Tracker's RP State node (upsert on key
# '<site_id>|<keyword>|<location_code>'). Shadow and on write the same row; off writes nothing.
KEYWORD_STATE_TABLE = 'seo_keyword_state'
KEYWORD_STATE_COLS = [('key', 'string'), ('site_id', 'string'), ('domain', 'string'), ('keyword', 'string'), ('location_code', 'number'), ('ladder_id', 'string'),
                      ('rung', 'number'), ('target_url', 'string'), ('holder_url', 'string'), ('site_url', 'string'), ('displaced', 'boolean'), ('earned', 'boolean'),
                      ('state', 'string'), ('state_since', 'string'), ('prev_state', 'string'), ('hold_reason', 'string'), ('episode', 'string'), ('episode_at', 'string'),
                      ('band', 'string'), ('baseline', 'number'), ('baseline_src', 'string'), ('site_position', 'number'), ('target_position', 'number'),
                      ('g_position', 'number'), ('g_impressions', 'number'), ('g_days', 'number'), ('g_prev_position', 'number'), ('g_prev_impressions', 'number'),
                      ('share', 'number'), ('share_prev', 'number'), ('diagnosis', 'string'), ('diagnosis_sure', 'string'), ('diagnosis_json', 'string'),
                      ('choices_json', 'string'), ('incident', 'string'), ('tier', 'number'), ('action', 'string'), ('action_at', 'string'), ('action_ref', 'string'),
                      ('outcome', 'string'), ('outcome_at', 'string'), ('attempts', 'number'), ('events_json', 'string'), ('basis_json', 'string'),
                      ('mode', 'string'), ('updated_at', 'string')]
# seo_rank_decisions: the client's choice on a fall (and Look after's own actions), written only by the app through the n8n public API;
# key '<state key>|<episode>'. choice leave | refresh | replan | stop | snooze | remind; by = user id or 'look_after'.
RANK_DECISIONS_TABLE = 'seo_rank_decisions'
RANK_DECISIONS_COLS = [('key', 'string'), ('site_id', 'string'), ('domain', 'string'), ('state_key', 'string'), ('episode', 'string'), ('choice', 'string'),
                       ('until', 'string'), ('by', 'string'), ('at', 'string'), ('request_id', 'string'), ('credits', 'number'), ('note', 'string')]

def dt_get_recent_params(table, key, condition, value, limit, order_col='createdAt', direction='DESC'):
    """Get at most `limit` rows matching one condition, newest first (bounded load for tables that only grow, e.g. the rank history)."""
    p = dt_get_where_params(table, key, condition, value)
    p.update({'returnAll': False, 'limit': limit, 'orderBy': True, 'orderByColumn': order_col, 'orderByDirection': direction})
    return p

def dt_get_any_params(table, conditions):
    """Get every row matching ANY of the (column, expression) equality conditions (e.g. a domain with and without www., or two cache keys)."""
    return {'resource': 'row', 'operation': 'get', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'returnAll': True, 'matchType': 'anyCondition',
            'filters': {'conditions': [{'keyName': k, 'condition': 'eq', 'keyValue': v} for k, v in conditions]}, 'options': {}}

# keys of seo_cache since v4.8: 'reach:<site_id>' (the keyword difficulty the site can already win, 30 days; v5/code/_reach.js)

def dt_get_all_where_params(table, conditions):
    """Get every row matching ALL (column, condition, value) triples (e.g. site + date range; string columns compare as text, so ISO dates order correctly)."""
    return {'resource': 'row', 'operation': 'get', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'returnAll': True, 'matchType': 'allConditions',
            'filters': {'conditions': [{'keyName': k, 'condition': c, 'keyValue': v} for k, c, v in conditions]}, 'options': {}}
def dt_delete_where_params(table, conditions):
    """Delete the rows matching ALL (column, condition, value) triples (retention of tables that only grow)."""
    return {'resource': 'row', 'operation': 'deleteRows', 'dataTableId': {'__rl': True, 'mode': 'name', 'value': table}, 'matchType': 'allConditions',
            'filters': {'conditions': [{'keyName': k, 'condition': c, 'keyValue': v} for k, c, v in conditions]}, 'options': {}}

# ---- run ledger (v4.14, 2026-10-11, FIX_PLAN D1): one row per execution of the main workflow and per Keyword Check request, inserted BEFORE the
# limits are checked, so parallel executions see each other (the static-data counters they used before overwrote one another: 8 runs counted as 5).
# status: reserved -> done (settled_usd written at the end) | refused (the limit refused the run; never counted). Rate Limit / Assess Limit count
# only rows with a lower id than their own, so row order decides ties. Keyword Check rows carry mode 'assess' and stay out of the main limits.
RUN_LEDGER_TABLE = 'seo_run_ledger'
RUN_LEDGER_COLS = [('run_id', 'string'), ('key', 'string'), ('mode', 'string'), ('est_usd', 'number'), ('created_at', 'string'), ('status', 'string'), ('settled_usd', 'number'),
                   # P34-5 (2026-10-12): which site a run is working on and whether it is a heavy crawl, so a second large audit of the
                   # same site is refused while one is running (two 200-page audits at once killed the n8n task runner and both were
                   # cancelled at the 90-minute timeout). status gains `stale`: reserved, never settled, older than the age limit.
                   ('domain', 'string'), ('heavy', 'boolean'),
                   # R9 (2026-10-13, re-rating): the ledger counted Claude money only, so the monitors spent DataForSEO money with no row at
                   # all and both audits carried est_usd 0 while each crawl cost $0.09. Every row now carries the run's DataForSEO estimate
                   # beside the AI one, and `dfs_usd` is the measured amount where the run knows it (the monitors' own cost_usd).
                   ('dfs_est_usd', 'number'), ('dfs_usd', 'number'),
                   # R28 (2026-10-14, system review FIX_PLAN §3.12): the DataForSEO account balance read for free from `appendix/user_data`
                   # at the moment this row was reserved. The engine's own figures did not reconcile with the money (+73% in one window),
                   # so the day's spend is checked against the only measurement that cannot be argued with — how far the balance actually
                   # fell between the day's first and last reading. 0 = not read (the Keyword Check and the schedules do not read it).
                   ('dfs_balance', 'number'),
                   # G23 (2026-10-13, FIX_PLAN): a settled row must say which part of its cost was MEASURED and which ESTIMATED. `settled_usd`
                   # stored the per-mode reservation while every reader took it for a measured cost, and Claude's spend could be stated no
                   # closer than "$1.6-3.0" because the three Opus nodes stream and a streaming call reports no token usage at all.
                   # `cost_mode` is the estimate key the run was priced on — the key of the self-correcting rolling figure in seo_cache
                   # (`cost:<kind>:<mode>`); `ai_usd` is the run's own Claude figure, priced by v5/code/_cost_cal.js from the characters the
                   # prompts really interpolated, the characters the models answered with and the thinking budget; and `cost_basis` says in
                   # words which half of measured_usd + estimated_usd is which.
                   ('cost_mode', 'string'), ('ai_usd', 'number'), ('measured_usd', 'number'), ('estimated_usd', 'number'), ('cost_basis', 'string'),
                   # B-A5 (2026-10-15, build section 62): only the DAY was reconciled against the account, never the run — and a run cannot
                   # say what it truly cost unless it happens to be the only one in flight. Every settle now takes a second free
                   # `appendix/user_data` reading (`dfs_balance_end`) and stamps the moment it settled (`settled_at`), so the move between
                   # a row's two readings can be attributed to that row when no other row was open across its window, and `dfs_source`
                   # says which figure the row carries: 'account' (measured against the balance) or 'tasks' (its own per-task sum).
                   ('settled_at', 'string'), ('dfs_balance_end', 'number'), ('dfs_source', 'string'),
                   # P1 (2026-11-12, prod review S1-01, plans/P1_page_concurrency.md): page runs take a writing slot. `page` marks the row of a
                   # run that writes a page (status `waiting` until it is admitted, then `reserved`), `request_id` / `keyword` say which page
                   # (the dispatcher frees that page's content-log row when the run dies), and `queued_at` is when the request joined the line:
                   # a run that hands its wait to a new execution (n8n measures the time limit from an execution's first start) keeps its
                   # place through it. status gains `waiting` and `handed_off` (settled $0, never counted as a run).
                   ('page', 'boolean'), ('request_id', 'string'), ('keyword', 'string'), ('queued_at', 'string')]

# ---- R9 (2026-10-13, re-rating): every scheduled run reserves and settles a seo_run_ledger row too. Before this the ledger held nothing for
# the AI Pulse, the Rank Tracker, the Content Cadence, the Link Builder, AI Growth or the Site Tracker, so the day's guard refused
# customer-facing runs over Claude estimates while the schedules spent DataForSEO money unseen. The estimates are per site and measured on
# techand.ai (the 2026-10-11 and 2026-10-13 runs plus each feature's spec): `ai` = Claude, `dfs` = DataForSEO, `dfs_full` = a full run where
# the workflow has a light and a full mode (the Backlink Monitor). They are estimates, exactly like Rate Limit's EST table; `dfs_usd` carries
# the measured figure once the run knows it.
LEDGER_EST = {
    'ai_visibility':   {'ai': 0.27, 'dfs': 0.60},    # ~$0.87 / site / week measured (AI_VISIBILITY_SPEC)
    'ai_pulse':        {'ai': 0.004, 'dfs': 0.08},   # $0.084 / site / day measured 2026-10-08 and again on 2026-10-13
    'ai_growth':       {'ai': 0.55, 'dfs': 0.05},    # AI pages + outreach drafts (AI_GROWTH_SPEC: ~$2.53 / site / month)
    'backlinks':       {'ai': 0.05, 'dfs': 0.12, 'dfs_full': 0.59},   # Monday light watch vs the monthly full report (~$0.50); B3 (2026-12-16): + the competitors' links (full: 5 x $0.0276, light: the watch 3 x $0.0244)
    # R28 (2026-10-14): the Audit Scheduler *spawns* audits into the main workflow and crawls nothing itself, so its own $0.09 was the
    # same crawl the spawned run reserves and settles for itself - counted twice. It reserves nothing now, exactly as the Content
    # Cadence does, and the guard still sees every audit through the row each spawned run makes before its own crawl.
    'audit_schedule':  {'ai': 0.0,  'dfs': 0.0},     # it plans and spawns; every spawned audit reserves its own row (the crawl is $0.09 there)
    'link_builder':    {'ai': 0.30, 'dfs': 0.05},    # $0.35 / site / month (LINK_BUILDER_SPEC)
    # R3-P6 (2026-12-11, items 6 and 8): at most two Claude Sonnet calls a website a month (the data report ~$0.08, the free tool plan ~$0.09) and
    # at most three DataForSEO Backlinks reads of 20 rows (~$0.0206 each, $0.062 cap); a week with nothing due spends nothing
    'link_assets':     {'ai': 0.17, 'dfs': 0.062},
    # B6-7 (2026-10-15, benchmark area 6): Monitor_Ledger_Row multiplies this by the number of PLAN ITEMS, and the Rank Tracker's
    # plan emits one item per keyword check - so $0.15 reserved $0.15 a CHECK and a ten-check week held $1.50 of the day's budget
    # for $0.15 of work. It is the measured per-check price now (depth 50, $0.015), so the reservation is what the run will spend,
    # and B6-7's own keyword checks move it by exactly what they cost. The settle takes the provider's measured figure (R28).
    'rank_tracker':    {'ai': 0.0,  'dfs': 0.015},   # ONE depth-50 SERP check, measured; the plan emits one item per check
    'site_tracker':    {'ai': 0.03, 'dfs': 0.01},    # the site brief; Search Console / GA4 / Trends are free
    'content_cadence': {'ai': 0.0,  'dfs': 0.0},     # it plans and spawns; every page run reserves its own row
    # R32's companion (2026-10-14, FIX_PLAN §3.13): the daily key-page watch spends nothing (25 plain GETs, no DataForSEO, no Claude) but
    # kept no row at all, so it was invisible to the guard and to the day's reconciliation. It reserves nothing and settles nothing.
    'page_watch':      {'ai': 0.0,  'dfs': 0.0},
    # Index coverage (2026-10-29, docs/indexing-2026-10-29/DESIGN.md): free - Google's Search Console APIs and plain GETs only, no DataForSEO, no
    # Claude. It keeps a $0 row so the run guard and the day's reconciliation see that it ran (the Page Watch's reason).
    'index_coverage':  {'ai': 0.0,  'dfs': 0.0},
    # W3-F (2026-10-17): the Reply Reader classifies ONE reply with Haiku (about 1k tokens in, 300 out); the web app calls it per reply and waits
    'reply_read':      {'ai': 0.003, 'dfs': 0.0},
    # H3 (2026-10-28): "Make the final version" of a written page - at most one Claude Sonnet call over the sections an answer touches
    # (about 6k characters in, 3k out); $0 when every answer is a sentence swap. The app quotes and charges it from the answer's own cost
    'page_finalize':   {'ai': 0.05, 'dfs': 0.0},
    # Clicks to win (2026-12-27, app/docs/CLICK_RATE.md E1): one Claude Sonnet call at $2 / $10 a million tokens. A full request is about 9,000
    # tokens in (prompt 1.5k, page text 12,000 characters = 3.3k, 60 titles 2k, results page 0.8k, facts 1.1k, answer format 0.4k) = $0.018, and about
    # 1,000 out with its thinking = $0.010; a page in Arabic or another wide script takes about twice the page tokens (+$0.007)
    'snippet_write':   {'ai': 0.04, 'dfs': 0.0},
    # W2-E2 (2026-10-23): the one-off AI repeat pilot - its plan prices itself (est_dfs_usd: 10 questions x 10 asks x its engines, at most $4)
    'ai_pilot':        {'ai': 0.0, 'dfs': 1.5},
    # KI (E2 2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md §7): the two keyword-intelligence runs (SEOagentKIntel1, build_ki.py). The worker
    # calls no model; its plan prices its own run (est_dfs_usd, held under these quotes = _cost_cal.js DFS_EST), so these are the ceilings only.
    'competitors':     {'ai': 0.0, 'dfs': 0.35},
    'keyword_research': {'ai': 0.45, 'dfs': 0.90},   # KI-JUDGE (2026-11-12): the keyword judge (Claude Opus 5.5)
}


def monitor_ledger_js(v5_dir, mode, plan_node, row_node, measured=''):
    """R9: the reserve and settle Code-node sources for one scheduled workflow, filled in from v5/code/Monitor_Ledger_*.js.
    `plan_node` knows how many sites this run covers, `row_node` is the reserve node's own name, and `measured` is the node that
    carries the run's real DataForSEO cost as `cost_usd` ('' when the workflow has none).
    R31 (2026-10-14, FIX_PLAN §3.13): the settle carries the shared cost kit and the list of this workflow's Claude nodes, so a run in
    which no model ran settles nothing instead of the figure it reserved. `__AI_NODES__` is filled in at WRITE time by
    ledger_mainline(), which is the first moment the whole workflow — model nodes and all — exists."""
    import json as _json, os as _os
    assert mode in LEDGER_EST, 'no ledger estimate for ' + mode
    rd = lambda f: open(_os.path.join(v5_dir, 'code', f), encoding='utf-8').read()
    cost_cal = rd('_cost_cal.js').rstrip('\n')
    tag = ledger_tag({'reserve': row_node})
    reserve = (rd('Monitor_Ledger_Row.js').replace('__PLAN__', plan_node).replace('__MODE__', mode)
               .replace('__BALANCE__', 'DFS Balance (' + tag + ')')
               .replace('__EST__', _json.dumps(LEDGER_EST[mode], sort_keys=True)))
    settle = (rd('Monitor_Ledger_Settle.js').replace('/*__COST_CAL__*/', cost_cal).replace('/*__COMPLETE__*/', rd('_complete.js').rstrip('\n'))   # LLM-LIMITS (2026-10-27)
              .replace('__ROW__', row_node).replace('__MEASURED__', measured))
    for ph in ('__PLAN__', '__MODE__', '__EST__', '__ROW__', '__MEASURED__', '__BALANCE__', '/*__COST_CAL__*/', '/*__COMPLETE__*/'):
        assert ph not in reserve and ph not in settle, ph + ' left in the ledger code for ' + mode
    assert '__AI_NODES__' in settle, 'R31: the settle has nowhere to learn this workflow\'s Claude nodes'
    # B-A5 (2026-10-15, section 62): the settle's two new inputs are named at WRITE time by ledger_mainline(), where the tag is known
    # and the nodes are built — exactly as __AI_NODES__ is.
    assert '__BAL_END__' in settle and '__LEDGER__' in settle, 'B-A5: the settle cannot reach the account or the ledger rows'
    return reserve, settle


# ---- R17 (2026-10-14, system review FIX_PLAN 3.12 / RESULTS 2.11): the reservation must sit on the MAIN path -------------------
# R9 hung the reserve chain BESIDE the plan node, because a Data Table node answers with the row it wrote rather than with its input. n8n's
# v1 execution order runs that side branch LAST, so every one of the nine scheduled workflows reserved its row after the whole paid pipeline
# had run: in exec 568 `Settle Run Ledger (Pulse)` ran at 16:22:15.507 and matched nothing, and `Reserve Run Ledger (Pulse)` inserted a fresh
# `reserved` row at 16:22:15.584 - so the guard never saw a monitor before it spent, the row counted against the day's cap until the stale
# release cleared it two hours later, and the measured figure the settle had just computed was thrown away ($1.394 of a $2.388 run).
# The chain now sits in the data path - plan -> Ensure -> Row -> Reserve -> After Run Ledger -> (what the plan used to feed) - and this one
# Code node hands the plan's own items back, so nothing downstream ever sees the Data Table rows.
LEDGER_RESUME_JS = """// R17 (2026-10-14, system review FIX_PLAN 3.12): the run ledger reserves its row on the MAIN path now, before the first paid call -
// it used to hang off the plan node as a side branch and n8n's v1 order ran it last, after all the spending. A Data Table node answers with
// the row it wrote rather than with its input, so this node hands __PLAN__'s own items back to the pipeline, unchanged and in order.
// B-A9 (2026-10-15, build section 64): and it is the gate. R17 put the reservation in front of the spending; nothing ever LOOKED at what was
// already running, so a scheduled monitor could not be refused for concurrency however much was in flight - the one guard every API run
// passes (*Rate Limit*) had no counterpart here. The rules are shared with it (v5/code/_run_guard.js): a run of the same monitor still in
// flight, a heavy crawl of the same site, too many analyses at once, or an account that cannot pay for this run. A refusal costs nothing -
// it happens after the row exists and before the first paid node, and the row is marked `refused` so it never holds a cent of the day.
/*__CATCHUP__*/
/*__RUN_GUARD__*/
const plan = $('__PLAN__').all();
let rows = []; try { rows = $('__LEDGER__').all().map(i => i.json).filter(r => r && r.run_id && !r.error); } catch (e) { rows = []; }
let mine = {}; try { mine = $('__RESERVE__').first().json || {}; } catch (e) { mine = {}; }
if (mine && mine.error) mine = {};
// R77 (2026-10-16, re-rating C-1): the run that started this one, by identity. The front door's own row has the same mode and is still
// `reserved` when an on-demand monitor reads the ledger, so the mode alone made the child refuse itself (exec 624). The child's row names
// its parent in its key (Monitor_Ledger_Row: `parent:<id>`), and the trigger item carries it too; a genuine twin is still refused.
// R116: and the refusal knows who is waiting for it — an on-demand run's trigger carries the caller's callback and request id.
let __trig = {};
for (const __n of ['Manual Run', 'Watch Run']) { try { const __t = $(__n).first(); if (__t && __t.json) { __trig = __t.json; break; } } catch (e) {} }
if (__trig.body && typeof __trig.body === 'object') __trig = { ...__trig, ...__trig.body };
let __row = {}; try { __row = $('__ROW__').first().json || {}; } catch (e) { __row = {}; }
const __S = (v) => String(v == null ? '' : v).trim();
const parent_run_id = RG.parentOf(mine) || RG.parentOf(__row) || __S(__trig.parent_run_id);
// R94 follow-up (2026-10-16, A14): a run started by its OWN Schedule Trigger whose latest due slot the catch-up already ran (seo_cache
// `catchup:<workflow id>:<due ISO>`, written before it starts) is the delayed timer of a week that is done - a sleeping Mac delivers a
// fire hours late, and the catch-up starts it after 6 h, so without this the week ran twice. A catch-up start enters through the Execute
// Workflow Trigger, so the Schedule Trigger node has no data in it and nothing is checked.
const __SCHED = __SCHED_JSON__;
let __caught = null;
if (__SCHED.trigger && __SCHED.cron) {
  let __fire = null; try { const __t = $(__SCHED.trigger).first(); __fire = __t && __t.json ? __t.json : null; } catch (e) { __fire = null; }
  if (__fire) {
    try {
      const __ft = Date.parse(String(__fire.timestamp || '')) || Date.now();
      const __due = CU.lastDue(__SCHED.cron, __SCHED.tz, __ft);
      let __recs = []; try { __recs = $('__CATCHREC__').all().map(i => i.json).filter(r => r && r.key && !r.error); } catch (e) { __recs = []; }
      __caught = RG.caughtUp({ records: __recs, workflow_id: __SCHED.wf, due: __due ? new Date(__due).toISOString() : '' });
    } catch (e) { __caught = null; }   // fail OPEN: a scheduled run is never refused for a lookup that did not work
  }
}
// 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §4.8): the twin rule is per website for a run that names one - a cycle job or an on-demand start
// (trigger `domain`, or `site_id` with the domain on this run's row). A run that names none (the daily batch pulse / page watch) keeps the
// mode-only rule. A cycle job's capacity refusal is retried by the Cycle Dispatcher, so its wording says so instead of "skipped".
const __site = __S(__trig.domain) || (__S(__trig.site_id) ? __S((mine && mine.domain) || (__row && __row.domain)) : '');   // RG.gate normalises the host
const __cycle = __S(__trig.trigger) === 'cycle';
const g = RG.gate({ rows, mine, mode: '__MODE__', where: '__WHERE__', run_id: String($execution.id), site: __site, cycle: __cycle, caught_up: __caught, parent_run_id });
if (g.allowed || __NO_GATE__) return plan;   // W3-F: a synchronous caller is waiting (the Reply Reader): it keeps its row but is never refused by what else is running
let __dom = __S(__trig.domain);
if (!__dom) { try { __dom = __S((plan[0] && plan[0].json || {}).domain); } catch (e) { __dom = ''; } }
return [{ json: { run_refused: true, run_id: String($execution.id), refused_at: new Date().toISOString(),
  // 2026-10-19: the reason code first, so the Cycle Dispatcher (which reads only the ledger row) tells a capacity refusal it retries
  // (`same_mode`, `heavy_busy`, `too_many_open`) from one it does not (`account_low`, `caught_up`)
  cost_basis: ('refused before any spending (' + g.reason + '): ' + g.refusal + ' [' + g.basis + ']').slice(0, 400),
  retry: !!g.retry, cycle_key: __cycle ? __S(__trig.cycle_key) : '', site: g.site || '',
  reason: g.reason, refusal: g.refusal, basis: g.basis, open_runs: g.open_runs, open: g.open, max_open: g.max_open,
  stale_ignored: g.stale_ignored, mode: g.mode, where: g.where, parent_run_id,
  // R116: who to tell. Only a run started by hand (a Manual Run with a callback) has someone waiting; a scheduled refusal has nobody.
  callback_url: __S(__trig.callback_url), request_id: __S(__trig.request_id), domain: __dom.toLowerCase(),
  monitor: __S(__trig.monitor) || g.mode, on_demand: !!__S(__trig.callback_url) } }];
"""

# ---- B-A7 / B-A9 (2026-10-15, build section 64): the kits the ledger chain inlines, read once from v5/ ----
OPS_ALERT_SRC = read_v5('code/_ops_alert.js').rstrip('\n')
ALERT_RETRY_SRC = read_v5('code/_alert_retry.js').rstrip('\n')
RUN_GUARD_SRC = read_v5('code/_run_guard.js').rstrip('\n')
CATCHUP_SRC = read_v5('code/_catchup.js').rstrip('\n')   # R94 follow-up: CU.lastDue, so a scheduled run can name its own due slot


def _schedule_of(wfobj):
    """R94 follow-up: the Schedule Trigger of a workflow as {trigger, cron, tz, wf} (the same five-field cron build_catchup.py plans with), or {}."""
    trig = [n for n in wfobj['nodes'] if n.get('type') == 'n8n-nodes-base.scheduleTrigger']
    if not trig:
        return {}
    assert len(trig) == 1, 'R94: more than one Schedule Trigger in ' + str(wfobj.get('name'))
    ivs = trig[0]['parameters']['rule']['interval']; assert len(ivs) == 1, 'R94: a Schedule Trigger with several rules in ' + str(wfobj.get('name'))
    iv = ivs[0]; f = iv.get('field')
    if f == 'cronExpression':
        cron = ' '.join(str(iv['expression']).split()[-5:])
    elif f == 'weeks':
        cron = '%d %d * * %s' % (int(iv['triggerAtMinute']), int(iv['triggerAtHour']), ','.join(str(d) for d in (iv.get('triggerAtDay') or [])) or '*')
    elif f == 'days':
        cron = '%d %d * * *' % (int(iv['triggerAtMinute']), int(iv['triggerAtHour']))
    else:
        raise AssertionError('R94: schedule field "' + str(f) + '" in ' + str(wfobj.get('name')) + ' is not taught to the run guard')
    from env_settings import ENV
    tz = (wfobj.get('settings') or {}).get('timezone') or (ENV.get('GENERIC_TIMEZONE') or '').strip() or 'America/New_York'
    return {'trigger': trig[0]['name'], 'cron': cron, 'tz': tz, 'wf': str(wfobj.get('id'))}


def engine_tz():
    """The engine's own time zone (n8n's GENERIC_TIMEZONE; America/New_York when unset, as n8n/compose.yml and the catch-up default it)."""
    from env_settings import ENV
    return (ENV.get('GENERIC_TIMEZONE') or '').strip() or 'America/New_York'


def site_time_src():
    """2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §4.8): the website-calendar kit (ST, v5/code/_site_time.js) with the engine zone written in.
    Every builder inlines it through the `/*__SITE_TIME__*/` marker (inside _monitor_sites.js for the monitors, directly elsewhere)."""
    s = read_v5('code/_site_time.js').rstrip('\n').replace('__ENGINE_TZ__', engine_tz())
    assert '__ENGINE_TZ__' not in s
    return s


def inline_kits(src):
    """Replace the kit markers with the one copy of each kit (the same markers every builder uses)."""
    return (src.replace('/*__OPS_ALERT__*/', OPS_ALERT_SRC)
               .replace('/*__ALERT_RETRY__*/', ALERT_RETRY_SRC)
               .replace('/*__RUN_GUARD__*/', RUN_GUARD_SRC)
               .replace('/*__CATCHUP__*/', CATCHUP_SRC))


def _if_params(nid, expr):
    """A boolean IF node's parameters (the same shape all three builders write)."""
    return {'conditions': {'options': {'caseSensitive': True, 'leftValue': '', 'typeValidation': 'loose', 'version': 3},
                           'conditions': [{'id': nid, 'leftValue': '=' + expr, 'rightValue': '',
                                           'operator': {'type': 'boolean', 'operation': 'true', 'singleValue': True}}], 'combinator': 'and'},
            'looseTypeValidation': True, 'options': {}}


def ledger_tag(wiring):
    """The tag of a ledger wiring entry ('Run Ledger Row (Pulse)' -> 'Pulse')."""
    r = str(wiring['reserve'])
    assert r.startswith('Run Ledger Row (') and r.endswith(')'), 'unexpected reserve node name: ' + r
    return r[len('Run Ledger Row ('):-1]


_LEDGER_NS = _uuid.UUID('7c1f2a44-0b3e-4e6a-9d21-5e8a1c0f4b77')


#  R31 / R32 (2026-10-14, FIX_PLAN §3.13): the free balance probe every scheduled run now takes, and the list of this workflow's own
#  Claude nodes that its settle checks before it settles a cent. Both are filled in at write time, when the whole workflow exists.
DFS_BALANCE_URL = 'https://api.dataforseo.com/v3/appendix/user_data'   # free, answers in milliseconds, no cost to the account


# B-C2 (2026-10-15, build section 84): the one FREE Anthropic endpoint. `/v1/messages/count_tokens` costs nothing and is called on the
# main path behind every agent to measure what that agent really sent and received. The URL is what identifies it, not the node's name,
# so a paid call cannot slip past by being called "Count …" — the same rule R32 used for `appendix/user_data`.
ANTHROPIC_COUNT_URL = 'https://api.anthropic.com/v1/messages/count_tokens'


def _ai_nodes_of(wfobj):
    """Every Claude node of this workflow that SPENDS, as the names that appear in the run data: an `lmChatAnthropic` model node never
    runs on the main path (it hangs off its agent on an `ai_languageModel` connection and has no items of its own), so the AGENT is what
    a settle can ask about; an HTTP node that carries the Anthropic credential is itself the call — unless it is the free token counter,
    which bills nothing and whose presence must never be read as "a model ran" (B-C2)."""
    conns, out = wfobj.get('connections') or {}, set()
    for n in wfobj['nodes']:
        t = str(n.get('type') or '')
        if 'lmChatAnthropic' in t:
            for lst in ((conns.get(n['name']) or {}).get('ai_languageModel') or []):
                for tgt in (lst or []): out.add(tgt['node'])
        elif 'lmChat' not in t and str((n.get('parameters') or {}).get('url') or '') != ANTHROPIC_COUNT_URL \
                and any(isinstance(c, dict) and c.get('id') == 'SEOcredAnthropic'
                        for c in (n.get('credentials') or {}).values()):
            out.add(n['name'])
    return sorted(out)


def _no_dfs_probe(spec):
    """W3-F: a workflow that never calls DataForSEO (the Reply Reader) has nothing to read the account balance for. Its two probe nodes keep their
    names and place on the chain (the reserve and the settle read them by name, and read nothing when they answer empty) but are a no-op Code
    node, so the workflow holds no DataForSEO call and the in-200 ratchet (harness/in200_baseline.json) does not grow."""
    for k in ('credentials', 'retryOnFail', 'maxTries', 'waitBetweenTries'): spec.pop(k, None)
    spec['type'], spec['typeVersion'] = 'n8n-nodes-base.code', 2
    spec['parameters'] = {'jsCode': 'return [{ json: {} }];   // no DataForSEO in this workflow: no account balance to read'}
    return spec


def ledger_mainline(wfobj, wiring):
    """R17: move everything the plan node used to feed to the far side of the reserve chain, so no paid node of the workflow can run
    before the ledger row exists. Called at WRITE time, when every connection of the workflow is already made, and it is the one place
    the three builders share. It also makes the two Data Table nodes of the chain `alwaysOutputData` + `continueRegularOutput`: they sit
    in the data path now, so neither may end the run by answering with nothing.
    R31 / R32 (2026-10-14): it also teaches the settle which Claude nodes this workflow has (so a run that called none settles none) and
    puts the free `appendix/user_data` balance reading on the chain, so a scheduled run's spend reaches the day's reconciliation too —
    until now only main-workflow runs took a reading, and the monitors are where most of the DataForSEO money goes."""
    tag = ledger_tag(wiring)
    conns, nodes = wfobj['connections'], {n['name']: n for n in wfobj['nodes']}
    plan, ensure = wiring['plan'], 'Ensure Run Ledger (' + tag + ')'
    reserve, resume = 'Reserve Run Ledger (' + tag + ')', 'After Run Ledger (' + tag + ')'
    for nm in (plan, ensure, reserve, wiring['settle']):
        assert nm in nodes, 'R17: ' + nm + ' is missing from ' + str(wfobj.get('name'))
    # ---- R31: the settle learns this workflow's Claude nodes ----
    settle_code = 'Ledger Settle (' + tag + ')'
    assert settle_code in nodes, 'R31: ' + settle_code + ' is missing from ' + str(wfobj.get('name'))
    ai_nodes = _ai_nodes_of(wfobj)
    src = nodes[settle_code]['parameters']['jsCode']
    assert '__AI_NODES__' in src, 'R31: ' + settle_code + ' does not read the workflow\'s Claude nodes'
    nodes[settle_code]['parameters']['jsCode'] = src.replace('__AI_NODES__', _json.dumps(ai_nodes), 1)
    wiring['ai_nodes'] = ai_nodes
    # ---- R32 / the day's reconciliation: the free balance reading, between Ensure and Row ----
    balance = 'DFS Balance (' + tag + ')'
    if balance not in nodes:
        bx, by = nodes[ensure]['position']
        wfobj['nodes'].append({'parameters': {'method': 'GET', 'url': DFS_BALANCE_URL, 'authentication': 'genericCredentialType',
                                              'genericAuthType': 'httpBasicAuth',
                                              'options': {'timeout': 15000, 'response': {'response': {'neverError': True}}}},
                               'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + balance)), 'name': balance,
                               'type': 'n8n-nodes-base.httpRequest', 'typeVersion': 4.5, 'position': [bx + 110, by - 150],
                               'credentials': {'httpBasicAuth': {'id': 'SEOcredDataForSE', 'name': 'DataForSEO'}},
                               'onError': 'continueRegularOutput', 'alwaysOutputData': True, 'executeOnce': True,
                               'retryOnFail': True, 'maxTries': 3, 'waitBetweenTries': 5000})
        if wiring.get('no_dfs'): _no_dfs_probe(wfobj['nodes'][-1])
        eo = conns.setdefault(ensure, {}).setdefault('main', [])
        while not eo: eo.append([])
        assert any(t['node'] == wiring['reserve'] for t in eo[0]), 'R32: ' + ensure + ' does not feed ' + wiring['reserve']
        eo[0] = [t for t in eo[0] if t['node'] != wiring['reserve']] + [{'node': balance, 'type': 'main', 'index': 0}]
        conns.setdefault(balance, {})['main'] = [[{'node': wiring['reserve'], 'type': 'main', 'index': 0}]]
        nodes[balance] = wfobj['nodes'][-1]
    wiring['balance'] = balance
    # ---- B-A9 (2026-10-15, build section 64): what else is running, read before this run reserves its own row ----
    # The same order *Rate Limit* uses on the API side: the ledger is read first, the row is inserted next, and the gate counts the rows
    # with a lower id than its own, so row order breaks ties and no run slips past while another is counting.
    openrun = 'Load Open Runs (' + tag + ')'
    if openrun not in nodes:
        ox, oy = nodes[balance]['position']
        wfobj['nodes'].append({'parameters': dt_get_all_where_params(RUN_LEDGER_TABLE, [
                                   ('created_at', 'gte', '={{ new Date(Date.now() - ' + str(LEDGER_WINDOW_MS) + ').toISOString() }}')]),
                               'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + openrun)), 'name': openrun,
                               'type': DT_TYPE, 'typeVersion': DT_VERSION, 'position': [ox + 110, oy + 150],
                               'onError': 'continueRegularOutput', 'alwaysOutputData': True, 'executeOnce': True})
        conns.setdefault(balance, {})['main'] = [[{'node': openrun, 'type': 'main', 'index': 0}]]
        conns.setdefault(openrun, {})['main'] = [[{'node': wiring['reserve'], 'type': 'main', 'index': 0}]]
        nodes[openrun] = wfobj['nodes'][-1]
    wiring['open_runs'] = openrun
    # ---- R94 follow-up: the catch-up's own records (kind `catchup` in seo_cache), read before the reservation, only for a workflow that has a
    # Schedule Trigger. The code keeps this workflow's `catchup:<id>:` keys.
    sched = _schedule_of(wfobj)
    catchrec = 'Load Catch-up Records (' + tag + ')'
    if sched and catchrec not in nodes:
        cx, cy = nodes[openrun]['position']
        wfobj['nodes'].append({'parameters': dt_get_all_where_params(CACHE_TABLE, [('kind', 'eq', 'catchup')]),
                               'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + catchrec)), 'name': catchrec,
                               'type': DT_TYPE, 'typeVersion': DT_VERSION, 'position': [cx + 110, cy + 150],
                               'onError': 'continueRegularOutput', 'alwaysOutputData': True, 'executeOnce': True})
        nodes[catchrec] = wfobj['nodes'][-1]
        conns.setdefault(openrun, {})['main'] = [[{'node': catchrec, 'type': 'main', 'index': 0}]]
        conns.setdefault(catchrec, {})['main'] = [[{'node': wiring['reserve'], 'type': 'main', 'index': 0}]]
    wiring['catchup_records'] = catchrec if sched else ''
    assert resume not in nodes, 'R17: ' + resume + ' already exists (ledger_mainline ran twice)'
    outs = conns.setdefault(plan, {}).setdefault('main', [])
    while not outs: outs.append([])
    downstream = [t for t in outs[0] if t['node'] != ensure]
    assert downstream, 'R17: ' + plan + ' feeds nothing but the ledger - there is no pipeline to put behind the reservation'
    assert any(t['node'] == ensure for t in outs[0]), 'R17: ' + plan + ' does not start the ledger chain'
    outs[0] = [{'node': ensure, 'type': 'main', 'index': 0}]
    x, y = nodes[reserve]['position']
    wfobj['nodes'].append({'parameters': {'jsCode': inline_kits(LEDGER_RESUME_JS)
                                          .replace('__PLAN__', plan).replace('__LEDGER__', openrun).replace('__RESERVE__', reserve)
                                          .replace('__ROW__', str(wiring['reserve']))
                                          .replace('__SCHED_JSON__', _json.dumps(sched)).replace('__CATCHREC__', catchrec)
                                          .replace('__MODE__', str(wiring['mode'])).replace('__WHERE__', str(wfobj.get('name') or tag))
                                          .replace('__NO_GATE__', 'true' if wiring.get('no_gate') else 'false')},
                           'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + resume)), 'name': resume,
                           'type': 'n8n-nodes-base.code', 'typeVersion': 2, 'position': [x + 220, y]})
    nodes[resume] = wfobj['nodes'][-1]
    router = conns.setdefault(reserve, {}).setdefault('main', [])
    while not router: router.append([])
    router[0] = [t for t in router[0] if t['node'] != resume] + [{'node': resume, 'type': 'main', 'index': 0}]
    # ---- B-A9: the gate's two ways out. The pipeline hangs off "yes"; "no" marks the row refused and the run ends there, having spent
    # nothing (a `refused` row is skipped by every count, so a skipped run never holds a cent of the day's budget either).
    allow, refuse = 'Run Allowed? (' + tag + ')', 'Refuse Run Ledger (' + tag + ')'
    assert allow not in nodes and refuse not in nodes, 'B-A9: the guard of ' + str(wfobj.get('name')) + ' is already built'
    wfobj['nodes'].append({'parameters': _if_params(str(_uuid.uuid5(_LEDGER_NS, allow + ':cond')), '{{ !$json.run_refused }}'),
                           'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + allow)), 'name': allow,
                           'type': 'n8n-nodes-base.if', 'typeVersion': 2.3, 'position': [x + 440, y]})
    wfobj['nodes'].append({'parameters': dt_update_params(RUN_LEDGER_TABLE, RUN_LEDGER_COLS,
                               [('run_id', '={{ $execution.id }}'), ('status', 'reserved')],
                               {'status': 'refused', 'settled_usd': 0, 'dfs_usd': 0, 'measured_usd': 0, 'estimated_usd': 0,
                                'settled_at': '={{ $json.refused_at }}', 'cost_basis': '={{ $json.cost_basis }}'}),
                           'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + refuse)), 'name': refuse,
                           'type': DT_TYPE, 'typeVersion': DT_VERSION, 'position': [x + 660, y + 200],
                           'onError': 'continueRegularOutput', 'alwaysOutputData': True, 'executeOnce': True})
    nodes[allow], nodes[refuse] = wfobj['nodes'][-2], wfobj['nodes'][-1]
    conns.setdefault(resume, {})['main'] = [[{'node': allow, 'type': 'main', 'index': 0}]]
    conns.setdefault(allow, {})['main'] = [downstream, [{'node': refuse, 'type': 'main', 'index': 0}]]
    for nm in (ensure, reserve):
        nodes[nm]['alwaysOutputData'] = True
        nodes[nm]['onError'] = 'continueRegularOutput'
    wiring['resume'] = resume
    wiring['guard'] = {'load': openrun, 'gate': resume, 'if': allow, 'refuse': refuse, 'kit': 'RG'}
    # ---- R96 / R116 (2026-10-16, re-rating C-20 / D-20, build section 96): what a refusal does after it marks its row ----
    # R96: the refusal used to fall into the settle chain like any other loose end — *DFS Balance End* (exec 624 waited 5 min 33 s on it
    # behind another run's DataForSEO calls), *Load Run Ledger*, *Ledger Settle* (which computed "$0.45 estimated, done" for a run that
    # spent nothing) and *Settle Run Ledger* (whose `status = reserved` filter then matched nothing, so the figure was dropped). The
    # refused row is already settled by the refusal itself — `refused`, $0, `settled_at`, the reason — so the run ends at its own notice.
    # R116: and the caller who is waiting for an on-demand run hears why it did not run: `{stage: rejected, status: rejected, error,
    # request_id}` to the trigger's callback (v5/code/Refusal_Notice.js); a scheduled refusal posts nothing.
    notice, tell, post = 'Refusal Notice (' + tag + ')', 'Tell Caller (' + tag + ')?', 'Post Refusal (' + tag + ')'
    assert not any(n in nodes for n in (notice, tell, post)), 'R116: the refusal notice of ' + str(wfobj.get('name')) + ' is already built'
    rx, ry = nodes[refuse]['position']
    wfobj['nodes'].append({'parameters': {'jsCode': read_v5('code/Refusal_Notice.js').replace('__RESUME__', resume)},
                           'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + notice)), 'name': notice,
                           'type': 'n8n-nodes-base.code', 'typeVersion': 2, 'position': [rx + 220, ry],
                           'onError': 'continueRegularOutput', 'executeOnce': True})
    wfobj['nodes'].append({'parameters': _if_params(str(_uuid.uuid5(_LEDGER_NS, tell + ':cond')), '{{ !$json.skip }}'),
                           'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + tell)), 'name': tell,
                           'type': 'n8n-nodes-base.if', 'typeVersion': 2.3, 'position': [rx + 440, ry]})
    wfobj['nodes'].append({'parameters': {'method': 'POST', 'url': '={{ $json.callback_url }}', 'sendBody': True, 'specifyBody': 'json',
                                          'jsonBody': '={{ JSON.stringify($json.body) }}', 'options': {'timeout': 30000}},
                           'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + post)), 'name': post,
                           'type': 'n8n-nodes-base.httpRequest', 'typeVersion': 4.5, 'position': [rx + 660, ry - 100],
                           'onError': 'continueRegularOutput', 'retryOnFail': True, 'maxTries': 3, 'waitBetweenTries': 5000})
    for nm in (notice, tell, post): nodes[nm] = next(n for n in wfobj['nodes'] if n['name'] == nm)
    conns.setdefault(refuse, {})['main'] = [[{'node': notice, 'type': 'main', 'index': 0}]]
    conns.setdefault(notice, {})['main'] = [[{'node': tell, 'type': 'main', 'index': 0}]]
    conns.setdefault(tell, {})['main'] = [[{'node': post, 'type': 'main', 'index': 0}], []]
    wiring['guard'].update({'notice': notice, 'tell': tell, 'post': post, 'post_max_tries': 3})
    # the refusal IS where a refused row is settled (it writes status, $0, settled_at and the reason), so it is one of the run's settle
    # ends — and the walk below must not wire its branch into the balance read and the settle code
    wiring['settle_from'] = sorted(set(wiring.get('settle_from') or []) | {refuse})
    # ---- R31 (2026-10-14, FIX_PLAN §3.13): every end of the run reaches the settle ----
    # The settle hung off the report node only, so a run that found nothing to do (the `Nothing To Do (…)` branch every monitor has)
    # reserved a row and then finished without ever settling it — the row sat `reserved` against the guard until *Release Stale Runs*
    # cleared it two hours later. A crashed run is what the stale release is for; a run that simply had nothing to do is not. Walk
    # forward from the resume node, refusing to pass anything that already feeds the settle: whatever still ends with no outgoing
    # connection is wired into the settle here, in the one place the three builders share.
    settle_code = 'Ledger Settle (' + tag + ')'
    outs_of = lambda nd: [t['node'] for lst in ((conns.get(nd) or {}).get('main') or []) for t in (lst or [])]
    blocked = set(wiring.get('settle_from') or []) | {settle_code, wiring['settle']}   # R96: settle_from holds the refusal, so its branch stays apart
    seen, stack = {resume}, [resume]
    while stack:
        cur = stack.pop()
        if cur in blocked: continue
        for t in outs_of(cur):
            if t not in seen: seen.add(t); stack.append(t)
    loose = sorted(n for n in seen if n not in blocked and n in nodes and not outs_of(n))
    for nm in loose:
        o = conns.setdefault(nm, {}).setdefault('main', [])
        while not o: o.append([])
        o[0] = o[0] + [{'node': settle_code, 'type': 'main', 'index': 0}]
    wiring['settle_from'] = sorted(set(wiring.get('settle_from') or []) | set(loose))
    wiring['settle_from_ends'] = loose   # the branches that used to finish without settling
    _ledger_settle_chain(wfobj, wiring, tag, settle_code, conns, nodes)
    _alert_retry_chain(wfobj, wiring, tag, conns, nodes)
    # R96: the proof, recorded for the harness (S115) — every node a refusal can reach. None of them may be a DataForSEO call, the balance
    # read or the settle chain.
    seen_r, stack_r = {refuse}, [refuse]
    while stack_r:
        for t in outs_of(stack_r.pop()):
            if t not in seen_r: seen_r.add(t); stack_r.append(t)
    wiring['guard']['refusal_path'] = sorted(seen_r)
    for n in seen_r:
        nd = nodes.get(n) or {}
        assert 'dataforseo.com' not in str((nd.get('parameters') or {}).get('url') or ''), 'R96: the refusal of ' + str(wfobj.get('name')) + ' reaches ' + n
        assert n not in (wiring.get('balance_end'), wiring.get('ledger_load'), settle_code, wiring['settle']), \
            'R96: the refusal of ' + str(wfobj.get('name')) + ' reaches the settle chain at ' + n
    return resume


#  B-A7 (2026-10-15, build section 64): the sweep that re-attempts an undelivered alert.
#  An alert got one attempt per channel. If that attempt failed - and SMTP failed on 2026-10-10 and again on 2026-10-12, which is why the
#  webhook channel exists at all - the row sat at `pending` or `failed` and nobody was ever told. Rule 3 of INVARIANTS.md ends on the clause
#  that matters: *a failure that reaches no human is not handled.*
#  A retry needs a clock. Rather than invent one, it borrows the ten that already exist: the LAST thing every scheduled run does, after its
#  row is settled and when there is nothing left to spend or delay, is ask whether an alert is still waiting and re-send up to five of them.
#  Page Watch runs daily at 05:45, the AI Pulse daily at 06:30, six more between 07:00 and 11:00 on Mondays, the Audit Scheduler monthly -
#  and the Error Handler carries the same chain, so a second failure also sweeps the first one's undelivered alert.
#  It sits behind the settle on purpose: it can never delay the run's own work, and it runs on the branches that found nothing to do too.
def _alert_retry_chain(wfobj, wiring, tag, conns, nodes):
    settle = wiring['settle']
    names = ['Ensure Ops Alerts (' + tag + ')', 'Load Open Alerts (' + tag + ')', 'Alert Retry Plan (' + tag + ')',
             'Any Alert Retry (' + tag + ')?', 'Post Alert Retry (' + tag + ')', 'Alert Retry Result (' + tag + ')',
             'Save Alert Retry (' + tag + ')']
    assert not any(n in nodes for n in names), 'B-A7: the alert sweep of ' + str(wfobj.get('name')) + ' is already built'
    ensure_t, load_t, plan_t, if_t, post_t, result_t, save_t = names
    sx, sy = nodes[settle]['position']
    nid = lambda n: str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + n))
    add = lambda spec: (wfobj['nodes'].append(spec), nodes.__setitem__(spec['name'], spec))
    add({'parameters': dt_create_params(OPS_ALERTS_TABLE, OPS_ALERTS_COLS), 'id': nid(ensure_t), 'name': ensure_t,
         'type': DT_TYPE, 'typeVersion': DT_VERSION, 'position': [sx + 220, sy], 'onError': 'continueRegularOutput', 'executeOnce': True})
    # only the rows a retry could still help: an alert nobody has had for a week is past AR.MAX_ATTEMPTS by a wide margin
    add({'parameters': dt_get_all_where_params(OPS_ALERTS_TABLE, [
             ('last_seen_at', 'gte', '={{ new Date(Date.now() - 7 * 864e5).toISOString() }}')]),
         'id': nid(load_t), 'name': load_t, 'type': DT_TYPE, 'typeVersion': DT_VERSION, 'position': [sx + 440, sy],
         'onError': 'continueRegularOutput', 'alwaysOutputData': True, 'executeOnce': True})
    add({'parameters': {'jsCode': inline_kits(read_v5('code/Alert_Retry_Plan.js')).replace('__LOAD__', load_t)
                        .replace('__ALERT_WEBHOOK_URL__', ALERT_WEBHOOK_PLACEHOLDER).replace('__WHERE__', str(wfobj.get('name') or tag))},
         'id': nid(plan_t), 'name': plan_t, 'type': 'n8n-nodes-base.code', 'typeVersion': 2, 'position': [sx + 660, sy],
         'onError': 'continueRegularOutput', 'executeOnce': True})
    add({'parameters': _if_params(str(_uuid.uuid5(_LEDGER_NS, if_t + ':cond')), '{{ !$json.skip }}'), 'id': nid(if_t), 'name': if_t,
         'type': 'n8n-nodes-base.if', 'typeVersion': 2.3, 'position': [sx + 880, sy]})
    # fullResponse + neverError: the status code is the evidence of delivery, and a 404 from a revoked hook never reads as success
    add({'parameters': {'method': 'POST', 'url': '={{ $json.webhook_url }}', 'sendBody': True, 'specifyBody': 'json',
                        'jsonBody': '={{ JSON.stringify($json.webhook_body) }}',
                        'options': {'batching': {'batch': {'batchSize': 1, 'batchInterval': 400}}, 'timeout': 15000,
                                    'response': {'response': {'fullResponse': True, 'neverError': True}}}},
         'id': nid(post_t), 'name': post_t, 'type': 'n8n-nodes-base.httpRequest', 'typeVersion': 4.5, 'position': [sx + 1100, sy],
         'onError': 'continueRegularOutput', 'alwaysOutputData': True, 'retryOnFail': True, 'maxTries': 3, 'waitBetweenTries': 5000})
    add({'parameters': {'jsCode': inline_kits(read_v5('code/Alert_Retry_Result.js')).replace('__PLAN__', plan_t)},
         'id': nid(result_t), 'name': result_t, 'type': 'n8n-nodes-base.code', 'typeVersion': 2, 'position': [sx + 1320, sy],
         'onError': 'continueRegularOutput'})
    add({'parameters': dt_update_params(OPS_ALERTS_TABLE, OPS_ALERTS_COLS, [('alert_key', '={{ $json.alert_key }}')],
             {'delivered': '={{ $json.delivered }}', 'channels': '={{ $json.channels }}', 'severity': '={{ $json.severity }}',
              'attempts': '={{ $json.attempts }}', 'last_attempt_at': '={{ $json.last_attempt_at }}',
              'next_attempt_at': '={{ $json.next_attempt_at }}', 'attempt_log': '={{ $json.attempt_log }}', 'notes': '={{ $json.notes }}'}),
         'id': nid(save_t), 'name': save_t, 'type': DT_TYPE, 'typeVersion': DT_VERSION, 'position': [sx + 1540, sy],
         'onError': 'continueRegularOutput', 'alwaysOutputData': True})
    for a, b in ((settle, ensure_t), (ensure_t, load_t), (load_t, plan_t), (plan_t, if_t), (post_t, result_t), (result_t, save_t)):
        o = conns.setdefault(a, {}).setdefault('main', [])
        while not o: o.append([])
        o[0] = [t for t in o[0] if t['node'] != b] + [{'node': b, 'type': 'main', 'index': 0}]
    g = conns.setdefault(if_t, {}).setdefault('main', [])
    while len(g) < 2: g.append([])
    g[0] = [{'node': post_t, 'type': 'main', 'index': 0}]
    wiring['alert_retry'] = {'from': settle, 'load': load_t, 'plan': plan_t, 'gate': if_t, 'post': post_t,
                             'result': result_t, 'save': save_t, 'table': OPS_ALERTS_TABLE}


#  B-A5 (2026-10-15, build section 62): a run cannot say what it truly cost unless it happens to be the only one in flight.
#  R28 put one free `appendix/user_data` reading on the RESERVE chain, which is enough to reconcile the DAY (CC.dfsDay) and says nothing
#  about any single run: a run can be out by 100% while the day still agrees. The settle chain now takes a SECOND free reading and loads
#  the ledger rows around this run's window, so CC.dfsRun can attribute the move between the two readings to this run when no other row
#  was open across it, and keep the run's per-task figure — saying why — when one was. Both nodes sit on the MAIN path in front of the
#  settle code, for the same reason R17 moved the reservation there: a side branch runs last, or not at all.
LEDGER_WINDOW_MS = 6 * 60 * 60 * 1000   # how far back the settle loads rows: longer than the longest run and than the stale-release limit


def _ledger_settle_chain(wfobj, wiring, tag, settle_code, conns, nodes):
    bal_end, load = 'DFS Balance End (' + tag + ')', 'Load Run Ledger (' + tag + ')'
    assert bal_end not in nodes and load not in nodes, 'B-A5: the settle chain of ' + str(wfobj.get('name')) + ' is already built'
    sx, sy = nodes[settle_code]['position']
    wfobj['nodes'].append({'parameters': {'method': 'GET', 'url': DFS_BALANCE_URL, 'authentication': 'genericCredentialType',
                                          'genericAuthType': 'httpBasicAuth',
                                          'options': {'timeout': 15000, 'response': {'response': {'neverError': True}}}},
                           'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + bal_end)), 'name': bal_end,
                           'type': 'n8n-nodes-base.httpRequest', 'typeVersion': 4.5, 'position': [sx - 440, sy],
                           'credentials': {'httpBasicAuth': {'id': 'SEOcredDataForSE', 'name': 'DataForSEO'}},
                           'onError': 'continueRegularOutput', 'alwaysOutputData': True, 'executeOnce': True,
                           'retryOnFail': True, 'maxTries': 3, 'waitBetweenTries': 5000})
    if wiring.get('no_dfs'): _no_dfs_probe(wfobj['nodes'][-1])
    wfobj['nodes'].append({'parameters': dt_get_all_where_params(RUN_LEDGER_TABLE, [
                               ('created_at', 'gte', '={{ new Date(Date.now() - ' + str(LEDGER_WINDOW_MS) + ').toISOString() }}')]),
                           'id': str(_uuid.uuid5(_LEDGER_NS, str(wfobj.get('id')) + ':' + load)), 'name': load,
                           'type': DT_TYPE, 'typeVersion': DT_VERSION, 'position': [sx - 220, sy],
                           'onError': 'continueRegularOutput', 'alwaysOutputData': True, 'executeOnce': True})
    nodes[bal_end], nodes[load] = wfobj['nodes'][-2], wfobj['nodes'][-1]
    # everything that fed the settle code now feeds the chain that ends in it
    fed = False
    for nm in list(conns.keys()):
        if nm in (bal_end, load): continue
        for lst in ((conns.get(nm) or {}).get('main') or []):
            for t in (lst or []):
                if t['node'] == settle_code: t['node'] = bal_end; fed = True
    assert fed, 'B-A5: nothing feeds ' + settle_code + ' in ' + str(wfobj.get('name'))
    conns.setdefault(bal_end, {})['main'] = [[{'node': load, 'type': 'main', 'index': 0}]]
    conns.setdefault(load, {})['main'] = [[{'node': settle_code, 'type': 'main', 'index': 0}]]
    src = nodes[settle_code]['parameters']['jsCode']
    assert '__BAL_END__' in src and '__LEDGER__' in src, 'B-A5: ' + settle_code + ' does not read the account or the ledger rows'
    nodes[settle_code]['parameters']['jsCode'] = src.replace('__BAL_END__', bal_end).replace('__LEDGER__', load)
    # the row keeps what the account said about this run, and when it settled
    upd = nodes[wiring['settle']]['parameters']['columns']['value']
    upd.update({'settled_at': '={{ $json.settled_at }}', 'dfs_balance_end': '={{ $json.dfs_balance_end }}',
                'dfs_source': '={{ $json.dfs_source }}'})
    wiring['balance_end'], wiring['ledger_load'] = bal_end, load


# ---- R29 (2026-10-14, system review FIX_PLAN 3.12, secret handling): SEO_ALERT_WEBHOOK_URL is a SECRET (a Slack incoming webhook is a
# bearer URL: anyone holding it can post into the channel), and it was baked into the generated node code the way SEO_MAIL_FROM is - so the
# live URL ended up in workflows/SEO_Agent_Error_Handler.json, workflows/SEO_Agent_Page_Watch.json and harness/code_v4/EH__Alert_*.js, all
# tracked in a PUBLIC repository. The build bakes this placeholder now and apply_env.py substitutes the real value into the JSON it hands to
# the import, after the build and before the import, so the repository never carries the secret and the deployed instance still works.
# A node that still holds the placeholder has no webhook configured: the ops-alert kit treats it as unset (OA.cfgUrl).
ALERT_WEBHOOK_PLACEHOLDER = '__SEO_ALERT_WEBHOOK_URL__'


# ---- ops alerts (D25b, 2026-10-12, FIX_PLAN): the Error Handler had one channel (e-mail), and on 2026-10-10 and 2026-10-12 it failed with a
# connection error, so nobody learned that a run had failed. Every alert is now written here first (one row per alert key, the repeats counted)
# and then sent to an independent webhook (SEO_ALERT_WEBHOOK_URL, Slack / Teams / anything that takes a POST) as well as the e-mail. The row is
# the record of last resort: it survives both channels being down, and the app's failure watcher reads the same failures from n8n.
OPS_ALERTS_TABLE = 'seo_ops_alerts'
OPS_ALERTS_COLS = [('alert_key', 'string'), ('workflow', 'string'), ('node', 'string'), ('message', 'string'), ('execution_id', 'string'), ('execution_url', 'string'),
                   ('mode', 'string'), ('severity', 'string'), ('first_seen_at', 'string'), ('last_seen_at', 'string'), ('count', 'number'),
                   ('channels', 'string'), ('delivered', 'string'), ('notes', 'string'),
                   # B-A7 (2026-10-15, build section 64): R6 recorded WHETHER an alert was delivered and nothing ever acted on it — one
                   # attempt per channel, no second try, no escalation, and no ops alert has ever reached a human. These four columns are
                   # what the retry sweep in every scheduled workflow reads and writes: how many times this alert has been SENT (not
                   # sighted — `count` is sightings), when the last attempt was, the earliest moment it may be tried again, and one line
                   # per attempt so the row carries the whole history rather than only its last line.
                   # New columns reach an existing table only through sync_tables.py (apply_env.py runs it).
                   ('attempts', 'number'), ('last_attempt_at', 'string'), ('next_attempt_at', 'string'), ('attempt_log', 'string')]


# =============================================================================
# B-F5 (2026-10-15, FIX_PLAN §3.15): one id rule, so that a rebuild of unchanged sources is byte-identical
# -----------------------------------------------------------------------------
# `build_api.py` minted a fresh uuid4 for every node on every build, so SEO_Agent_API.json and SEO_Agent_Admin_API.json came out
# dirty after any rebuild whether or not anything had changed. That is not cosmetic: today's containment for the missing-.env
# hazard is "always rebuild in the main worktree after a merge and read the diff", and a defaults-bake cannot be told apart from id
# churn by eye.
# The rule: a node's id is uuid5(NS, '<workflow name>:<node name>') -- the natural key, since n8n requires node names to be unique
# inside a workflow and wires `connections` by name, never by id. The ids inside a node's parameters that n8n also wants unique (an
# IF node's conditions, an Assignment node's values) are keyed on the same pair plus where they sit.
# `webhookId` is NOT touched: it is a separate field, it is the public URL path of a Webhook or Form node, and a script-created
# webhook node must keep the one it was given (CLAUDE.md), so changing it would move a live endpoint.
_ID_NS = _uuid.UUID('5e0a9e1e-2a1f-4c0b-9d8e-0000a9e0c0de')
_ID_FIELDS = ('conditions', 'assignments', 'values', 'fields')


def node_id(workflow_name, node_name):
    return str(_uuid.uuid5(_ID_NS, str(workflow_name) + ':' + str(node_name)))


def _freeze_inner(obj, stem, path=''):
    """Re-key every `id` inside a node's parameters on (workflow, node, where it sits), so it too is the same on every build."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in _ID_FIELDS and isinstance(v, list):
                for i, el in enumerate(v):
                    if isinstance(el, dict) and isinstance(el.get('id'), str):
                        el['id'] = str(_uuid.uuid5(_ID_NS, stem + '|' + path + '/' + k + '[' + str(i) + ']'))
                    _freeze_inner(el, stem, path + '/' + k + '[' + str(i) + ']')
            else:
                _freeze_inner(v, stem, path + '/' + str(k))
    elif isinstance(obj, list):
        for i, el in enumerate(obj):
            _freeze_inner(el, stem, path + '[' + str(i) + ']')


def freeze_ids(workflow):
    """Called by every builder immediately before it writes a workflow. Returns the workflow."""
    name = workflow.get('name') or workflow.get('id') or ''
    seen = set()
    for n in workflow.get('nodes') or []:
        nm = n.get('name')
        assert nm not in seen, 'two nodes called %r in %r: a node name is the id key, so it must be unique' % (nm, name)
        seen.add(nm)
        n['id'] = node_id(name, nm)
        _freeze_inner(n.get('parameters') or {}, str(name) + ':' + str(nm))
    return workflow


def ids_are_frozen(workflow):
    """-> the nodes whose id is not the one the rule gives. Build section 69 asserts this over every generated workflow."""
    name = workflow.get('name') or workflow.get('id') or ''
    return sorted(n.get('name') for n in (workflow.get('nodes') or []) if n.get('id') != node_id(name, n.get('name')))


# ---- KW-SERP (2026-10-21, RV-12): one results-page reading per search and day, shared by every path ----
# serp_cache_wrap puts the seo_cache lookup around a DataForSEO SERP call that is ALREADY inside its in-200 gate (dfs_gate.splice):
#   <parent> -> SERP Cache Keys (L) -> Load SERP Cache (L) -> SERP Cache Split (L) -> Any SERP To Buy? (L) --yes--> <X> -> ... -> <X> Answers
#                                                                                                      --no (all read today)--+
#   <X> Answers -> SERP With Cache (L) [every request again, in order: today's reading or the answer] -> SERP Cache Rows (L) ->
#   New SERP Readings? (L) -> Save SERP Cache (L) -> Restore SERP (L) -> <what read <X> Answers before>
# The gate's Retry Plan pairs what was SENT (the split's output) with the answers; the readers downstream see the full list unchanged.
# `body_js` is a JS function (item json -> the request body object), so the key, the lookup and the stored row all use the request
# the call really sends. A hit costs nothing and is not stored again; a failed read is never stored (v5/code/_serp_cache.js).
def serp_cache_wrap(wf, http, label, body_js, sc_src, rt_src, what, unit='search', dx=200, dy=-240):
    name = wf.get('name') or ''
    nodes = wf['nodes']; conns = wf.setdefault('connections', {})
    by = {n['name']: n for n in nodes}
    ans_node, plan_node = http + ' Answers', http + ' Retry Plan'
    assert http in by and ans_node in by and plan_node in by, 'KW-SERP: %r is not inside its in-200 gate in %r' % (http, name)
    parents = [(s, bi) for s, o in conns.items() for bi, l in enumerate((o or {}).get('main') or []) for t in (l or []) if t.get('node') == http]
    assert len(parents) == 1, 'KW-SERP: %r must have exactly one parent, found %s' % (http, parents)
    parent, branch = parents[0]
    dsts = [dict(t) for l in ((conns.get(ans_node) or {}).get('main') or []) for t in (l or [])]
    assert dsts, 'KW-SERP: %r feeds nothing' % ans_node
    x, y = by[http]['position']
    K, LD, SP, IF_, WC, RW, NR, SV, RS = ('SERP Cache Keys (%s)' % label, 'Load SERP Cache (%s)' % label, 'SERP Cache Split (%s)' % label,
        'Any SERP To Buy? (%s)' % label, 'SERP With Cache (%s)' % label, 'SERP Cache Rows (%s)' % label, 'New SERP Readings? (%s)' % label,
        'Save SERP Cache (%s)' % label, 'Restore SERP (%s)' % label)
    for nm in (K, LD, SP, IF_, WC, RW, NR, SV, RS):
        assert nm not in by, 'KW-SERP: %r exists already' % nm
    head = sc_src + '\nconst BODY = ' + body_js + ';\n'

    def _n(nm, ntype, ver, params, pos, **extra):
        n = {'parameters': params, 'id': node_id(name, nm), 'name': nm, 'type': ntype, 'typeVersion': ver, 'position': pos}
        n.update(extra); nodes.append(n); return n

    def _code(nm, src, pos, **extra): return _n(nm, 'n8n-nodes-base.code', 2, {'jsCode': src}, pos, **extra)

    def _if(nm, expr, pos):
        return _n(nm, 'n8n-nodes-base.if', 2.3, {'conditions': {'options': {'caseSensitive': True, 'leftValue': '', 'typeValidation': 'loose', 'version': 3},
            'conditions': [{'id': node_id(name, nm + ':c'), 'leftValue': '=' + expr, 'rightValue': '', 'operator': {'type': 'boolean', 'operation': 'true', 'singleValue': True}}],
            'combinator': 'and'}, 'looseTypeValidation': True, 'options': {}}, pos)

    def _link(a, b, out=0):
        outs = conns.setdefault(a, {}).setdefault('main', [])
        while len(outs) <= out: outs.append([])
        if not any(t['node'] == b for t in outs[out]): outs[out].append({'node': b, 'type': 'main', 'index': 0})

    _code(K, head + "// KW-SERP: every request carries the seo_cache key of the results page it asks for (keyword, location, language, device)\n"
          "return $input.all().map(i => { const j = i.json || {}; return { json: { ...j, serp_cache_key: SC.key(BODY(j)) } }; });", [x - 3 * dx, y + dy])
    _n(LD, DT_TYPE, DT_VERSION, dt_get_where_params(CACHE_TABLE, 'key', 'eq', "={{ $json.serp_cache_key || 'serp:none' }}"), [x - 2 * dx, y + dy],
       alwaysOutputData=True, onError='continueRegularOutput')
    _code(SP, head + "// KW-SERP: only the requests whose results page was NOT read today (deep enough, AI Overview when asked) go to DataForSEO;\n"
          "// when every one was, one item takes the other branch and nothing is bought.\n"
          "const all = $('" + K + "').all().map(i => i.json);\n"
          "const rows = $input.all().map(i => i.json).filter(r => r && r.key);\n"
          "const misses = all.filter(j => !SC.lookup(rows, BODY(j)).hit);\n"
          "if (!misses.length) return [{ json: { serp_cache_all_read: true, read_today: all.length } }];\n"
          "return misses.map(j => ({ json: j }));", [x - dx, y + dy])
    _if(IF_, '{{ $json.serp_cache_all_read !== true }}', [x, y + dy])
    _code(WC, rt_src + '\n' + head + "// KW-SERP: every request again, in its own order - today's reading (cost 0, task id cache:<paid id>) or the answer the gate\n"
          "// merged - so what reads this call downstream is unchanged. The evidence block counts only what was bought.\n"
          "const all = $('" + K + "').all().map(i => i.json);\n"
          "const rows = (() => { try { return $('" + LD + "').all().map(i => i.json).filter(r => r && r.key); } catch (e) { return []; } })();\n"
          "const ans = (() => { try { return $('" + ans_node + "').all().map(i => i.json); } catch (e) { return []; } })();\n"
          "let k = 0, hits = 0, at = '';\n"
          "const out = all.map(j => { const L = SC.lookup(rows, BODY(j)); if (L.hit) { hits++; at = at || L.text; return { ...L.response, __dfs_cost_usd: 0, serp_read_today: L.text }; } return ans[k++] || {}; });\n"
          "let ev = (ans[0] && ans[0].__dfs) || null;\n"
          "if (!ev) { ev = RT.evidence(" + _json.dumps(what) + ", RT.stats([], {}, [], []), { unit: " + _json.dumps(unit) + " }); ev.cost_usd = 0; ev.tasks = 0;\n"
          "  ev.cost_basis = 'nothing bought: every results page was ' + (at || 'read earlier today') + ' and used again at no cost.'; }\n"
          "ev = { ...ev, read_today: hits, read_today_note: hits ? hits + ' results page(s) were ' + at + ' and used again at no cost' : '' };\n"
          "return out.map(a => ({ json: { ...a, __dfs: ev } }));", [x + 6 * dx, y + dy])
    _code(RW, head + "// KW-SERP: every results page bought and read this run becomes today's reading for the other paths; a failed one is never stored\n"
          "const all = $('" + K + "').all().map(i => i.json);\n"
          "const got = $('" + WC + "').all().map(i => i.json);\n"
          "const byKey = new Map();\n"
          "all.forEach((j, i) => { const r = SC.rowFor(got[i], BODY(j), ''); if (r) byKey.set(r.key, r); });\n"
          "return byKey.size ? [...byKey.values()].map(r => ({ json: r })) : [{ json: { skip: true } }];", [x + 7 * dx, y + dy])
    _if(NR, '{{ !$json.skip }}', [x + 8 * dx, y + dy])
    _n(SV, DT_TYPE, DT_VERSION, dt_upsert_params(CACHE_TABLE, CACHE_COLS, 'key'), [x + 9 * dx, y + dy - 80], onError='continueRegularOutput', alwaysOutputData=True)
    _code(RS, "// The run continues with every answer in order (a Data Table upsert outputs the stored rows, not the run's items).\nreturn $('" + WC + "').all().map(i => ({ json: i.json }));", [x + 10 * dx, y + dy])
    # rewire: parent -> keys ... -> IF -> http ; answers -> with cache -> rows -> ... -> restore -> dsts
    pl = conns[parent]['main'][branch]
    pl[:] = [t for t in pl if t['node'] != http] + [{'node': K, 'type': 'main', 'index': 0}]
    for a, b in ((K, LD), (LD, SP), (SP, IF_), (WC, RW), (RW, NR), (SV, RS)):
        _link(a, b)
    _link(IF_, http, 0); _link(IF_, WC, 1); _link(NR, SV, 0); _link(NR, RS, 1)
    conns[ans_node]['main'] = [[{'node': WC, 'type': 'main', 'index': 0}]]
    conns[RS] = {'main': [[dict(t) for t in dsts]]}
    # the gate pairs what was SENT with what came back
    plan = by[plan_node]['parameters']
    old = "$('" + parent + "')" + ('.all()' if not branch else '.all(%d)' % branch)
    assert plan['jsCode'].count(old) == 1, 'KW-SERP: %s does not read its requests from %s' % (plan_node, parent)
    plan['jsCode'] = plan['jsCode'].replace(old, "(() => { try { return $('" + SP + "').all(); } catch (e) { return " + old + "; } })()")   # a run with no split (an older caller) pairs as before
    return {'keys': K, 'load': LD, 'split': SP, 'if': IF_, 'with_cache': WC, 'rows': RW, 'new': NR, 'save': SV, 'restore': RS, 'dsts': [t['node'] for t in dsts]}


# =============================================================================
# CR17-B (client report 2026-11-17, C1; build section 200): ONE list of the engine tables that hold a website's history, and how a row
# is known to be that website's. Read by the Site Admin `delete` chain (build_site_tracker.py), by the app's backstop (generated into
# app/shared/src/engine-purge.generated.ts by build_v4.py section 200; app/server/src/services/enginePurge.ts) and by the private
# backfill script (tools/repair_b_purge.py). Every table of this file is either purged with the website or kept with a reason
# (purge_registry_check() fails the build otherwise), so a new table cannot be forgotten.
# How a row is matched, always by EXACT equality (never a prefix or a substring: devaicon.com never touches mydevaicon.com):
#   'domain'  the column equals the website's domain or its www. form
#   'id'      the column equals the engine's site id ('site_' + domain with every non [a-z0-9] run as '-'); used only for tables without a
#             domain column. Two domains can share an id (foo.co.uk / foo-co.uk): the app refuses the second one when it is verified
#             (services/engineSite.ts), and its backstop skips the 'id' keys while another domain holds the id.
# =============================================================================
import re as _re
_PD = [('domain', 'domain')]
SITE_PURGE = [
    (LADDER_TABLE, _PD), (LADDER_SETTINGS_TABLE, _PD),
    (HISTORY_TABLE, [('domain', 'domain'), ('ladder_id', 'id')]),          # ladder checks carry the domain; the Site Tracker's live checks use the site id as ladder_id
    (SITES_TABLE, _PD), (METRICS_TABLE, _PD), (QUERY_TABLE, _PD), (PAGES_TABLE, [('site_id', 'id')]),
    (LOG_TABLE, _PD), (TRENDS_TABLE, _PD), (CADENCE_TABLE, _PD),
    (ALERTS_TABLE, _PD), (CHECKIN_TABLE, _PD), (PROFILE_TABLE, _PD), (CASE_TABLE, _PD),
    (MONITORS_TABLE, _PD), (AI_PROMPTS_TABLE, _PD), (AI_ANSWERS_TABLE, _PD), (AI_VIS_TABLE, _PD), (AI_DAILY_TABLE, _PD), (AI_IMPORTS_TABLE, _PD),
    (AI_PAGES_TABLE, _PD), (AI_TARGETS_TABLE, _PD), (AI_GROWTH_TABLE, _PD),
    (AI_RANK_RUNS_TABLE, _PD), (AI_RANK_QUESTIONS_TABLE, _PD), (AI_RANK_ACTIONS_TABLE, _PD), (AI_RANK_SOURCES_TABLE, _PD),
    (BL_SNAP_TABLE, _PD), (PROSPECT_TABLE, _PD), (LINKS_TABLE, _PD), (LINK_OUTREACH_TABLE, _PD), (LISTINGS_TABLE, _PD), (LINK_IMPACT_TABLE, _PD), (BL_SCORECARD_TABLE, _PD), (COMP_LINKS_TABLE, _PD),
    (LINK_GRAPH_TABLE, _PD), (LINK_IMPORTS_TABLE, _PD), (DATA_REPORTS_TABLE, _PD),
    (AUDITS_TABLE, _PD), (AUDIT_FINDINGS_TABLE, _PD), (PAGE_WATCH_TABLE, _PD),
    (INDEX_PAGES_TABLE, _PD), (INDEX_HISTORY_TABLE, [('site_id', 'id')]), (INDEX_RUNS_TABLE, _PD), (UPDATE_IMPACT_TABLE, _PD),
    (CACHE_TABLE, [('site_id', 'id'), ('site_id', 'domain')]),              # the website's own keys (site id) and its publish / keyword idempotency keys (domain)
    (CYCLES_TABLE, _PD), (CYCLE_JOBS_TABLE, [('site_id', 'id')]), (SKIPS_TABLE, [('site_id', 'id')]),
    (KI_RUNS_TABLE, _PD), (KI_COMP_TABLE, _PD), (KI_KW_TABLE, _PD), (KI_GAPS_TABLE, _PD),
    (RANK_PROTECT_TABLE, _PD), (READINGS_TABLE, _PD), (KEYWORD_STATE_TABLE, _PD), (RANK_DECISIONS_TABLE, _PD),
]
# kept on purpose (the retention facts say so): nothing in them is one website's history
SITE_KEEP = {
    RUN_LEDGER_TABLE: 'cost record of each run (date, kind of run, money); kept for accounting, like the app keeps its cost history after a company is deleted',
    OPS_ALERTS_TABLE: 'the platform\'s own operations alerts (failed workflow steps); no website column',
    GOOGLE_EVENTS_TABLE: 'Google\'s public update announcements, the same for every website',
    AI_RANK_PRIORS_TABLE: 'pooled learning across websites (lever x stage counts), names no website',
}


def purge_values(kind, domain):
    """-> the exact values a column must equal for a row to be this website's ('domain': bare and www.; 'id': the engine site id)."""
    d = str(domain or '').strip().lower()
    d = _re.sub(r'^https?://', '', d)
    d = _re.sub(r'^www\.', '', d)
    d = _re.sub(r'[/?#].*$', '', d)
    d = _re.sub(r':\d+$', '', d)
    if not d:
        return []
    if kind == 'domain':
        return [d, 'www.' + d]
    if kind == 'id':
        return ['site_' + _re.sub(r'[^a-z0-9]+', '-', d)]
    raise ValueError('unknown purge key kind %r' % kind)


def all_engine_tables():
    """-> every Data Table name this file defines (a module-level *_TABLE string starting seo_)."""
    return sorted({v for k, v in globals().items() if k.endswith('_TABLE') and isinstance(v, str) and v.startswith('seo_')})


def purge_registry_check():
    """Every table is purged or kept, never both, never twice; every key column is a column of its table."""
    purged = [t for t, _ in SITE_PURGE]
    assert len(purged) == len(set(purged)), 'CR17-B: a table is listed twice in SITE_PURGE: %s' % sorted({t for t in purged if purged.count(t) > 1})
    both = set(purged) & set(SITE_KEEP)
    assert not both, 'CR17-B: a table is both purged and kept: %s' % sorted(both)
    missing = sorted(set(all_engine_tables()) - set(purged) - set(SITE_KEEP))
    assert not missing, 'CR17-B: engine table(s) neither purged with a website nor kept with a reason (add to SITE_PURGE or SITE_KEEP): %s' % missing
    extra = sorted((set(purged) | set(SITE_KEEP)) - set(all_engine_tables()))
    assert not extra, 'CR17-B: SITE_PURGE / SITE_KEEP names unknown tables: %s' % extra
    cols_of = {v: [c for c, _ in globals()[k[:-6] + '_COLS']] for k, v in globals().items() if k.endswith('_TABLE') and isinstance(v, str) and (k[:-6] + '_COLS') in globals()}
    for t, keys in SITE_PURGE:
        assert keys, 'CR17-B: %s has no key' % t
        for col, kind in keys:
            assert kind in ('domain', 'id'), 'CR17-B: %s key kind %r' % (t, kind)
            assert col in cols_of.get(t, []), 'CR17-B: %s has no column %r to purge by' % (t, col)
            if kind == 'id':
                assert 'domain' not in cols_of[t] or t in (HISTORY_TABLE, CACHE_TABLE), 'CR17-B: %s has a domain column: purge it by domain, not by the shared site id' % t
    return {'purged': len(purged), 'kept': len(SITE_KEEP)}
