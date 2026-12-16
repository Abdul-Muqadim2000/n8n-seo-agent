import { callbackDropsOf, changePct, indexingReportFailed, indexReportFigures, monthlySummaryFigures, readMonthlySummary, STAGE_LABELS } from '@seo/shared';

// Headline values per callback stage for lists and run cards (field names from the live callbacks of 2026-10-01/02).

type P = Record<string, unknown>;
type Summary = Record<string, string | number | boolean | null>;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v.slice(0, 200) : null);
const obj = (v: unknown): P => (v && typeof v === 'object' && !Array.isArray(v) ? (v as P) : {});
const len = (v: unknown): number | null => (Array.isArray(v) ? v.length : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The stage of a callback; very early callbacks (verdict before v4.2) had none. */
export function stageOf(p: P): string {
  if (p.status === 'rejected') return 'rejected';
  if (typeof p.stage === 'string' && p.stage) return p.stage;
  if ('verdict' in p) return 'content';
  return 'unknown';
}

export function summarize(stage: string, p: P): Summary {
  const s: Summary = {};
  const put = (k: string, v: string | number | boolean | null | undefined) => {
    if (v !== null && v !== undefined && v !== '') s[k] = v;
  };
  switch (stage) {
    case 'content': {
      put('keyword', str(p.keyword));
      put('verdict', str(p.verdict));
      put('score', num(p.score));
      put('page', str(p.recommended_page));
      put('ladderRung', num(p.ladder_rung));
      put('qa', str(p.qa_summary));
      // R11 (re-rating, 2026-10-13): a page the quality gate failed twice is a draft, the run list says so, not only the report
      if (p.qa_not_ready === true) put('notReadyToPublish', true);
      // W0-D (2026-10-29): a page held for the client's OK before writing (Needs you: "Needs your OK"); the score it was held at
      if (obj(p.hold).held === true || (Object.keys(obj(p.hold)).length > 0 && obj(p.hold).mode === 'enforce')) {
        put('held', true);
        put('holdScore', num(obj(p.hold).score));
        put('holdDuplicate', Array.isArray(obj(p.hold).kinds) && (obj(p.hold).kinds as unknown[]).includes('duplicate'));
        // LADDER PACKAGE (2026-11-09, review H4): a page of a keyword ladder our check advised against (AVOID): stopped, "Write it anyway" on the report
        put('holdLadderStop', Array.isArray(obj(p.hold).kinds) && (obj(p.hold).kinds as unknown[]).includes('ladder_stop'));
      }
      put('volume', num(obj(p.keyword_data).search_volume));
      put('difficulty', num(obj(p.keyword_data).keyword_difficulty));
      put('hasPage', typeof p.html === 'string' && p.html.length > 50);
      break;
    }
    case 'keyword_strategy': {
      const sw = obj(p.start_with);
      put('startWith', str(sw.keyword));
      put('priority', len(p.priority));
      put('quickWins', len(p.quick_wins));
      put('researched', num(obj(p.summary).keywords_researched));
      break;
    }
    case 'site_audit':
    case 'full_report': {
      put('healthScore', num(p.health_score));
      put('grade', str(p.grade));
      // B-17 (F-B, 2026-10-17): count what the stored list holds (the scored findings); issue_counts also counts the unscored
      // content-review findings, so the summary said High 17 / Medium 18 beside a list of 15 / 15. Older payloads keep issue_counts.
      const stored = obj(p.issue_counts_stored);
      const ic = Object.keys(stored).length ? stored : obj(p.issue_counts);
      put('critical', num(ic.Critical));
      put('high', num(ic.High));
      put('medium', num(ic.Medium));
      if (Object.keys(stored).length) put('unscored', num(stored.unscored));
      put('scoreDelta', num(obj(p.audit_diff).score_delta));
      break;
    }
    case 'ladder_plan': {
      put('head', str(p.keyword) ?? str(obj(p.head).keyword));
      put('feasibility', str(obj(p.feasibility).verdict) ?? str(obj(p.feasibility).status));
      put('pages', num(obj(p.stats).pages_total));
      put('writeNow', len(p.write_now));
      // v4.8: the plan for this website, or why nothing was planned
      put('plan', str(p.label));
      put('refused', p.planned === false ? (str(obj(p.refusal).reason) ?? 'refused') : null);
      break;
    }
    case 'rank_tracker': {
      put('head', str(p.head_keyword));
      put('positions', len(p.positions));
      put('gains', len(p.gains));
      // RANK PROTECTION C1.3: the engine's confirmed drops (two readings) when it sends them, else its own drops (larger than the results
      // page's churn), else every five-place fall
      put('drops', len(callbackDropsOf(p)?.list));
      put('next', str(obj(p.next_step).text));
      // G6: the results pages read in the same check
      put('shareOfVoice', num(obj(p.serp_summary).share_of_voice));
      put('aiOverviews', num(obj(obj(p.serp_summary).features).ai_overview) || null);
      break;
    }
    case 'site_tracker': {
      const g = obj(p.gsc);
      const t = obj(obj(g.totals).cur);
      put('clicks', num(t.clicks));
      put('impressions', num(t.impressions));
      // R113: a clicks change the report's own significance test calls not real is not a figure to print beside the count
      const ct = obj(obj(p.significance).clicks);
      if (ct.real === false) put('clicksChange', 'within normal variation');
      // TR28-A (L6): the one percent change (from the two totals, one decimal), the pages' figure, not the engine's whole number
      else put('clicksPct', changePct(num(t.clicks), num(obj(obj(g.totals).prev).clicks)) ?? num(obj(g.deltas).clicks_pct));
      put('sessions', num(obj(obj(obj(p.ga4).organic).cur).sessions));
      put('actions', len(p.actions));
      put('subject', str(p.subject));
      put('foundLive', len(p.detected_published) || null);
      break;
    }
    case 'site_tracker_setup':
      put('keywords', len(p.keywords));
      put('next', str(p.next));
      break;
    case 'ai_visibility': {
      const m = obj(p.metrics);
      put('mentionRate', num(m.mention_rate));
      put('citationRate', num(m.citation_rate));
      put('shareOfVoice', num(m.share_of_voice));
      put('questions', len(p.questions));
      put('subject', str(p.subject));
      put('visibilityScore', num(m.visibility_score));
      put('aiSessions', num(obj(p.traffic).connected === true ? obj(p.traffic).sessions : null));
      put('wrongClaims', num(m.accuracy_issues) || null);
      break;
    }
    case 'ai_pulse':
      put('mentionRate', num(p.mention_rate));
      put('samples', num(p.samples));
      put('alerts', len(p.alerts));
      put('subject', str(p.subject));
      break;
    case 'link_builder': {
      // v4.13: the weekly Link Builder
      const m = obj(p.summary);
      put('drafted', num(m.drafted));
      put('press', num(m.press));
      put('listingsMissing', num(m.listings_missing));
      put('redirects', num(m.redirects));
      put('impactReads', num(m.impact_reads));
      put('subject', str(p.subject));
      break;
    }
    case 'ai_growth': {
      // v4.12: the weekly AI growth loop
      if (p.dry_run === true) put('dryRun', true);   // D-4: a test run submitted nothing
      const sub = obj(p.submitted);
      put('submitted', (num(obj(sub.bing).submitted) ?? 0) + (num(obj(sub.indexnow).submitted) ?? 0));
      put('pagesChecked', Array.isArray(p.pages) ? p.pages.length : null);
      put('avgScore', num(p.avg_score));
      put('earned', len(p.earned));
      put('targets', Array.isArray(p.targets) ? p.targets.filter((t) => obj(t).status === 'queued').length : null);
      put('subject', str(p.subject));
      break;
    }
    case 'backlinks': {
      const m = obj(p.summary);
      put('referringDomains', num(obj(p.coverage).union) ?? num(m.referring_domains));   // v4.10: all sources merged
      put('backlinks', num(m.backlinks));
      put('lost', arr(p.lost).filter((l) => !obj(l).pending).length);   // confirmed losses; "reported lost, checking" is not yet lost
      put('importantLost', len(p.important_lost));
      put('spammy', len(p.spammy));
      put('prospects', len(p.prospects));
      break;
    }
    case 'published':
      put('url', str(p.published_url));
      put('live', typeof p.live === 'boolean' ? p.live : null);
      // 2026-10-27: false when the live page did not match the draft and nothing was marked (older reports: null)
      put('recorded', typeof p.recorded === 'boolean' ? p.recorded : null);
      put('verify', str(p.verify) || null);
      put('passed', num(p.passed));
      put('failed', len(p.failed) ?? num(p.failed));
      put('summary', str(p.summary));
      break;
    case 'profile':
      put('eeatScore', num(p.eeat_score));
      put('localScore', num(p.local_score));
      put('summary', str(p.summary));
      break;
    case 'console_checkin':
      put('month', str(p.month));
      put('manualAction', typeof p.manual_action === 'boolean' ? p.manual_action : null);
      put('securityIssue', typeof p.security_issue === 'boolean' ? p.security_issue : null);
      break;
    case 'content_cadence':
      put('week', str(p.week));
      put('pages', len(p.pages));
      put('upcoming', len(p.upcoming));
      // keyword-first (2026-10-19): the level, the first keyword still missing, what waits for an OK, the cycle
      put('level', num(p.level));
      put('waitingForKeyword', p.waiting_for_keyword === true ? true : null);
      put('suggestions', len(p.suggestions));
      put('cycle', str(p.cycle_date));
      break;
    case 'cycle_preview': {
      const items = Array.isArray(p.items) ? (p.items as Record<string, unknown>[]) : [];
      put('cycle', str(p.cycle_date) ?? str(p.cycle_key));
      put('level', num(p.level));
      put('automatic', items.filter((i) => i && i.auto === true).length);
      put('needsOk', items.filter((i) => i && i.auto !== true).length + (len(p.suggestions) ?? 0));
      put('waitingForKeyword', p.waiting_for_keyword === true ? true : null);
      break;
    }
    case 'site_description':
      put('name', str(obj(p.site_description).business_name) ?? str(obj(p.description).business_name));
      put('summary', str(obj(p.site_description).one_line_summary) ?? str(obj(p.description).one_line_summary));
      put('readFailed', p.site_read_failed === true ? true : null);
      break;
    case 'case_study_started':
    case 'ai_visibility_started':
    case 'backlinks_started':
      put('summary', str(p.summary) ?? str(p.title));
      put('eta', num(p.estimated_minutes));
      break;
    case 'rejected':
      put('error', str(p.error));
      break;
    case 'index_coverage': {
      // Index coverage (2026-10-29, DESIGN.md §5): the daily index check's report (free)
      const m = obj(p.summary);
      const by = obj(m.by_action);
      // N-app-6 / N12: a run that could not check the website says so; its figures are the last check's, never today's
      if (indexingReportFailed(m)) put('failed', true);
      put('known', num(m.known));
      put('indexed', num(m.indexed));
      // TR28-F H5: the one "pages in Google" figure (indexReportFigures: the Indexing page's population), the line every screen shows
      if (num(m.known) != null) {
        const f = indexReportFigures(m);
        put('inGoogle', f.indexed);
        put('shouldBe', f.shouldBe);
      }
      put('notIndexed', num(m.not_indexed));
      put('backlogLeft', num(m.backlog_left));
      put('newPages', num(m.new_pages));
      put('newIndexed', num(m.new_indexed));
      put('siteFixes', num(by.site_fix));
      put('dropped', len(m.dropped));
      // wave 3 (DESIGN_WAVE3 §2.8): absent on older reports (put skips null)
      put('waiting', num(m.waiting));
      put('escalated', num(m.escalated));
      put('askedWaiting', num(m.asked_waiting));
      put('readAfterAsk', num(m.read_after_ask_7d));
      put('indexnowSent', num(m.indexnow_sent));
      if (m.freeze === true) put('freeze', true);
      const ev = arr(m.events).map(obj).find((e) => e.status === 'rolling_out');
      put('updateRollingOut', ev ? str(ev.title) : null);
      break;
    }
    case 'monthly_summary': {
      // R1 (launch gaps 2026-12-16): the app's own monthly summary; its figures come from the one composer (monthly-summary.ts)
      const m = readMonthlySummary(p);
      if (m) for (const [k, v] of Object.entries(monthlySummaryFigures(m))) put(k, v);
      break;
    }
    case 'ki_competitors':
    case 'ki_research': {
      // KI (2026-11-08, A1; CONTRACTS.md §4): the run's status said as it is: a partial run names the sections it could not read; a Trial run
      // is marked (its report is for platform admins only, never delivered)
      const st = str(p.status);
      put('status', st);
      if (st === 'partial') {
        put('partial', true);
        const missing = arr(p.sections).map(obj).filter((x) => x.state === 'missing' || x.state === 'partial').map((x) => str(x.key)).filter(Boolean);
        put('missing', missing.join(', ') || null);
      }
      if (st === 'refused' || st === 'failed') put('reason', str(p.reason));
      if (str(p.mode) === 'trial') put('trial', true);
      put('market', str(p.market));
      const sm = obj(p.summary);
      if (stage === 'ki_competitors') {
        put('competitors', len(p.competitors));
        put('chosen', arr(p.competitors).map(obj).filter((c) => c.status === 'chosen').length || num(sm.chosen));
        put('listings', len(p.listings));
        put('platforms', len(p.platforms));
      } else {
        put('clusters', len(p.clusters));
        put('striking', len(p.striking));
        put('questions', len(p.questions));
        put('gaps', Object.values(obj(p.gaps_summary)).reduce<number>((a, v) => a + (num(v) ?? 0), 0));
        put('plan', len(p.plan));
        put('keywords', num(sm.keywords));
      }
      break;
    }
    case 'ki_competitors_started':
    case 'ki_research_started':
      put('market', str(p.market));
      if (str(p.mode) === 'trial') put('trial', true);
      break;
    case 'console_alert':
      put('kind', str(p.kind));
      put('severity', str(p.severity));
      put('subject', str(p.subject));
      break;
  }
  return s;
}

export function titleFor(stage: string, p: P): string {
  const base = STAGE_LABELS[stage] ?? stage;
  const kw = str(p.keyword) ?? str(p.head_keyword);
  const dom = str(p.domain);
  if (stage === 'content' && kw) return `${p.html ? 'Page' : 'Keyword report'}: ${kw}`;
  if ((stage === 'ladder_plan' || stage === 'rank_tracker') && kw) return `${base}: ${kw}`;
  if (stage === 'published' && kw) return `Publish check: ${kw}`;
  // D-13 / C-14 (re-rating 2026-10-17): a pulse with no alert is not titled "AI pulse alert"; the word follows the alerts it carries
  const named = stage === 'ai_pulse' && len(p.alerts) ? 'AI pulse alert' : base;
  // D-4 / C-11: a dry run submitted nothing and is a test; C-1: a scheduled run that ran late says so in its title too (the engine's `ran_late`)
  // a "Coming up" plan is a dry run by design (it plans, writes nothing): it is not a test
  const tags = [stage !== 'cycle_preview' && (p.dry_run === true || p.dry_run === 'true') ? 'test run, nothing submitted' : '', obj(p.ran_late).late === true ? 'ran late' : ''].filter(Boolean);
  const t = dom ? `${named} · ${dom}` : named;
  return tags.length ? `${t} (${tags.join(', ')})` : t;
}

/**
 * What the run reported spending, **all** of it.
 *
 * B-R3: this used to read `run_ledger.dataforseo_usd` only, and the comment beside it said Claude could not be reported. That is no
 * longer true: since the engine's cost kit (`v5/code/_cost_cal.js`, 2026-10-13) every run prices its own model calls and puts them
 * on the ledger as `ai_usd`, with `ai_cost.measured_usd` and `ai_cost.estimated_usd` kept apart and `ai_cost_estimated` saying
 * whether any of it is an estimate. Leaving Claude out undercounted a written page by roughly the larger half of its cost.
 *
 * `estimated` is carried through rather than smoothed away: the model calls that stream report no token usage, so the engine prices
 * them from the text, and the app must not present that as a measurement. A crawl's price is a provider quote in the same way
 * (`dataforseo_estimated_usd`).
 */
export function ledgerCost(p: P): { usd: number; estimated: boolean; partial: boolean } | null {
  const l = obj(p.run_ledger);
  const dfs = num(l.dataforseo_usd);
  const ai = num(l.ai_usd) ?? num(obj(l.ai_cost).usd);
  const direct = num(p.cost_usd);
  if (dfs == null && ai == null && direct == null) return null;
  const estimated = l.ai_cost_estimated === true || obj(l.ai_cost).estimated === true || (num(l.dataforseo_estimated_usd) ?? 0) > 0;
  // R102 / R115: a ledger with no model-call figure at all ("ai_usd" absent or null) did not report its model calls, so what it
  // carries is the search data only, partial, never the run's whole cost. `ai_usd: 0` is a real $0 (an audit calls no model) and is
  // not flagged. A bare `cost_usd` (the old monitor callbacks) is DataForSEO money only, so it is partial too; and it is a fallback,
  // not an addend: when the ledger has its own search-data figure, `cost_usd` is the same money and must not be counted twice.
  const partial = ai == null;
  return { usd: (dfs ?? direct ?? 0) + (ai ?? 0), estimated, partial };
}

/**
 * B-R3: the engine's own calibrated figure for a run, published on the callback as `run_cost_estimate_usd` with
 * `run_cost_estimate_basis` behind it (engine build section 61, 2026-10-15). It is the number the engine's guard reserves against,
 * so showing anything else would mean telling the customer one figure while holding back another.
 *
 * Read defensively: it is set in the engine's *Rate Limit* node, which runs after the API front door has already answered 202, so
 * it can only reach the app on a callback, and the engine's callback builders name their fields one by one. Where a stage does not
 * carry it yet, the app simply keeps its own pre-flight estimate and says so; nothing here breaks when the field is missing.
 */
export function engineCostEstimate(p: P): { usd: number; basis: string } | null {
  const usd = num(p.run_cost_estimate_usd) ?? num(obj(p.run_ledger).run_cost_estimate_usd);
  if (usd == null || usd < 0) return null;
  return { usd, basis: str(p.run_cost_estimate_basis) ?? str(obj(p.run_ledger).cost_basis) ?? '' };
}
