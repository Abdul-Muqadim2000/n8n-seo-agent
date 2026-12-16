// Compact facts for the AI brief (one item per site): totals, movers, opportunities, tracked keywords, pages, traffic, trends, alerts, actions.
/*__SITE_MODEL__*/
/*__SITE_STATS__*/
/*__GONE__*/
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
// rank protection (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C9.5, package E3): for a site whose rank protection is `on` (RP State's
// `visible`), the searches it holds this week (watch / slipping / lost / recovering / parked) and one line in the prompt: never advise rewriting their
// pages (the client decides on the rank protection card). Off, shadow, killed with nothing held: no fact and no line, so the prompt is as before.
const rpOf = (() => { let rows = []; try { rows = $('RP State').all().map(x => x.json).filter(r => r && r.rp && r.visible && Array.isArray(r.held) && r.held.length); } catch (e) { rows = []; }
  return (sid) => rows.find(r => String(r.site_id) === String(sid)) || null; })();
return $('Site Metrics').all().map(i => { const m0 = i.json;
  // RV-1 (2026-10-21): the pages that no longer answer never reach the brief as pages to work on (the brief made "make this 404 page the
  // single page for the search" its priority 1); they reach it once, as the redirects to make
  const goneSet = new Set((m0.gone_pages || []).map(r => GONE.keyOf(r.from_url)));
  const live = (list, pick) => GONE.drop(list, goneSet, pick).kept;
  const m = goneSet.size ? { ...m0, gsc: { ...m0.gsc, top_pages: live(m0.gsc.top_pages || [], x => x.page), striking: live(m0.gsc.striking || [], x => x.page), ctr_gaps: live(m0.gsc.ctr_gaps || [], x => x.page),
      decaying_pages: live(m0.gsc.decaying_pages || [], x => x.page), not_decay: live(m0.gsc.not_decay || [], x => x.page), rising_pages: live(m0.gsc.rising_pages || [], x => x.page) } } : m0;
  const G = m.gsc, A = m.ga4;
  const W = m.site || {};
  const facts = { website: { canonical_host: W.canonical_host || m.domain, home_url: W.home_url || SM.siteUrl({ canonical_host: W.canonical_host, domain: m.domain }, '/'), business_name: W.business_name || m.domain, services: W.services || [], city: (W.nap || {}).city || '', pages_known: W.pages_known || 0, note: 'Call the business by this name and write every URL on the canonical host. pages_known is how many pages of this site the agent knows: never tell the owner to publish a new page for a search a page in the list already answers \u2014 say to refresh that page.' },
    // RV-1 / RV-15: the redirects to make come first, and the brief never asks for a redirect the server already makes
    ...(goneSet.size ? { pages_that_no_longer_answer: (m.gone_pages || []).slice(0, 15).map(r => r.from_url + ' (HTTP ' + (r.status || 404) + ', ' + r.impressions + ' impressions in 28 days) -> redirect to ' + r.to_url + ' (' + r.match + ')'),
      pages_that_no_longer_answer_note: 'These addresses answer 404 and Google still shows them. The only action for them is the permanent (301) redirect listed: never tell the owner to improve, link to, consolidate on, watch or refresh any of them.' } : {}),
    host_note: 'The site uses ' + (W.canonical_host || m.domain) + ' as its address. Search Console rows under both host forms do not mean a redirect is missing: never tell the owner to add a redirect between the two host forms unless computed_actions holds a host_split action.',
    domain: m.domain, period: m.period.current, previous_period: m.period.previous, weeks_tracked: m.weeks_tracked,
    search_console: G.connected ? { totals: G.totals, deltas: G.deltas, queries_with_impressions: G.query_count, pages_with_impressions: G.page_count ?? null,
      // G9 (2026-10-12): every query row was read, not a sample; the queries Google withholds, and brand vs non-brand
      queries_google_does_not_name: G.anonymised ? { clicks: G.anonymised.current.clicks, impressions: G.anonymised.current.impressions, share_of_impressions_pct: G.anonymised.current.impressions_pct, note: G.anonymised.current.note } : null,
      brand_vs_non_brand: G.brand_split ? { brand_names: G.brand_split.names, brand: { queries: G.brand_split.brand.queries, clicks: G.brand_split.brand.clicks, impressions: G.brand_split.brand.impressions }, non_brand: { queries: G.brand_split.non_brand.queries, clicks: G.brand_split.non_brand.clicks, impressions: G.brand_split.non_brand.impressions }, previous_non_brand_clicks: G.brand_split.previous.non_brand.clicks, note: G.brand_split.note } : null,
      tool_and_scraper_queries: G.scraper_queries || null, rows_read: G.rows_read ?? null, ...(((G.truncated || []).length) ? { rows_truncated: G.truncated } : {}), winners: G.winners.slice(0, 5), losers: G.losers.slice(0, 5), new_queries: G.new_queries.slice(0, 5), lost_queries: G.lost_queries.slice(0, 5),
      striking_distance: G.striking.slice(0, 8).map(q => ({ query: q.query, position: r1(q.position), impressions: q.impressions, clicks: q.clicks, page: q.page })), ctr_gaps: G.ctr_gaps.slice(0, 5).map(q => ({ query: q.query, position: r1(q.position), impressions: q.impressions, ctr: r1(q.ctr * 1000) / 10, expected_ctr: Math.round(q.expected_ctr * 100), page: q.page })),
      // B4-1: the brief gets the decay judgement with its basis, and the pages the evidence refused to call decay, so the
      // writer cannot turn a seasonal dip into "your traffic is falling".
      top_pages: G.top_pages.slice(0, 8), decaying_pages: G.decaying_pages.slice(0, 5), decay_not_claimed: (G.not_decay || []).slice(0, 3), decay_check: G.decay_summary || null, rising_pages: G.rising_pages.slice(0, 5) } : { connected: false, error: G.error },
    analytics: A.connected ? { organic: A.organic, all_channels: A.total, organic_share_pct: A.organic_share, channels: A.channels.slice(0, 6), organic_landing_pages: A.landing.slice(0, 8) } : { connected: false, error: A.error },
    tracked_keywords: m.tracked.map(t => ({ keyword: t.keyword, source: t.source + (t.rung ? ' rung ' + t.rung : ''), search_console_position: G.connected ? (t.gsc_position ? r1(t.gsc_position) : 'no impressions in the period') : 'Search Console not connected', previous_position: G.connected && t.gsc_prev_position ? r1(t.gsc_prev_position) : null, impressions: G.connected ? t.impressions : null, clicks: G.connected ? t.clicks : null,
      live_google_position: t.serp_position == null ? 'not checked' : t.serp_position > 0 ? t.serp_position : t.serp_position === 0 ? 'not in the top 50' : 'check failed', live_check_date: t.serp_checked_at ? String(t.serp_checked_at).slice(0, 10) : null, page: t.page || t.serp_url || null })),
    ladder_pages: m.ladder_pages.map(p => ({ url: p.url, keyword: p.keyword, rung: p.rung, status: p.status, live: !!(p.page_exists || p.status === 'published'), indexed: (p.page_exists || p.status === 'published') ? p.indexed : 'not live yet', coverage: p.coverage || p.inspect_error || '' })),
    // D21 (2026-10-12): a sparse series gets NO percentage in the facts — the AI quoted "up 1,200%" from a series that is zero most weeks
    trends: m.trends.map(t => { const thin = t.direction === 'sparse' || t.change_pct == null;
      return { keyword: t.keyword, direction: t.direction, ...(thin ? { change: 'too little search data for a percentage' } : { change_pct: t.change_pct }), peak: t.peak_date, rising_searches: (t.rising || []).slice(0, 5).map(r => r.query) }; }),
    pages_waiting_for_publish_link: (m.pending_publish || []).map(p => p.keyword + ' (' + p.days + ' days)'),
    // R111 (2026-10-16): the drafts whose last quality round failed — never to be called pages to publish (exec 634's brief told the owner
    // to "publish the three written pages", two of them refused by their own quality check). The reasons travel with them.
    ...((m.needs_fix || []).length ? { drafts_to_fix_not_publish: m.needs_fix.map(p => p.keyword + ' (did not pass the quality check: ' + ((p.reasons || []).slice(0, 2).join('; ') || 'see the page report').slice(0, 240) + ')'),
      drafts_note: 'These pages were written but did NOT pass the quality check. Never tell the owner to publish them: tell them to fix the listed points and run the page again.' } : {}),
    // C-7 (re-rating 2026-10-17): drafts a live page of the site makes unnecessary - the Rank Tracker tells the owner to refresh that page
    ...((m.drafts_retired || []).length ? { drafts_not_needed: m.drafts_retired.map(d => d.keyword + ' -> refresh ' + d.live_url + ' instead'),
      drafts_not_needed_note: 'A live page of the site already answers each of these searches. Never tell the owner to fix or publish these drafts: tell them to refresh the live page named.' } : {}),
    ...((m.detected_published || []).length ? { pages_found_live_this_week: m.detected_published.map(f => f.keyword + ' -> ' + f.url + ' (tracking started)') } : {}),   // v4.8 publish detection
    search_console_notices: ((m.console || {}).notices || []).map(x => x.severity + ': ' + x.kind + ' — ' + x.subject + ' (' + String(x.received_at).slice(0, 10) + ')'),
    monthly_checkin: (m.console || {}).last_checkin ? { month: m.console.last_checkin.month, manual_action: m.console.last_checkin.manual_action, security_issue: m.console.last_checkin.security_issue, pages_not_indexed_sitewide: m.console.last_checkin.not_indexed_total >= 0 ? m.console.last_checkin.not_indexed_total : null, top_reasons: ((m.console.last_checkin.coverage || {}).reasons || []).slice(0, 3) } : (m.console && m.console.checkin_due ? 'due (not submitted this month)' : null),
    growth_monitors: (() => { const L = (nm) => { try { return $(nm).all().map(x => x.json).filter(r => r && r.site_id === m.site_id && !r.error).sort((x, y) => String(y.checked_at || y.audited_at).localeCompare(String(x.checked_at || x.audited_at)))[0] || null; } catch (e) { return null; } }; const av = L('Load AI Visibility (Site)'), bl = L('Load Backlink Snapshots (Site)'), au = L('Load Audits (Site)');
      return { ai_answers: av ? { mention_rate_pct: Number(av.mention_rate), citation_rate_pct: Number(av.citation_rate), share_of_voice_pct: av.share_of_voice === '' || av.share_of_voice == null ? 'not measurable (no business named in the answers)' : Number(av.share_of_voice),   /* R-E12 */ alerts: av.alerts || '' } : 'not measured yet', backlinks: bl ? { referring_domains: Number(bl.referring_domains), new: Number(bl.new_links), lost: Number(bl.lost_links), important_lost: Number(bl.important_lost), spam_score: Number(bl.spam_score) } : 'not measured yet', technical: au ? { health: Number(au.health_score), critical: Number(au.critical), high: Number(au.high), audited: String(au.audited_at).slice(0, 10) } : 'not audited yet' }; })(),
    // G28: the significance of each traffic change — an alert worded "Watch:" is inside sampling noise and must never be called a fall
    traffic_significance: m.significance ? Object.entries(m.significance).filter(([, v]) => v).map(([k, v]) => ({ metric: k, current: v.cur, previous: v.prev, change_pct: v.pct, confidence_range_pct: v.ci, statistically_real: !!v.real, only_watch: !!v.watch })) : [],
    google_updates_in_period: ST.updatesIn(m.period.current).map(u => u.name + ' (' + u.start + ' to ' + u.end + ')'),
    alerts: m.alerts.map(a => a.level + ': ' + a.text), computed_actions: m.actions.map(a => ({ priority: a.priority, type: a.type || "", action: a.action, why: a.why })) };
  const rp = rpOf(m.site_id);
  if (!rp) return { json: { site_id: m.site_id, domain: m.domain, facts: JSON.stringify(facts) } };
  facts.rank_protected_searches = rp.held.slice(0, 20).map(h => ({ search: h.keyword, state: h.state, page: h.page, since: String(h.since || '').slice(0, 10) }));
  return { json: { site_id: m.site_id, domain: m.domain, facts: JSON.stringify(facts),
    rp_rule: '\n- rank_protected_searches lists searches whose fall the owner is deciding on: never advise rewriting, replacing, merging or redirecting those pages, and do not name them as actions; you may mention them once under "watch".' } }; });
