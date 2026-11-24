// CR23 (techand.ai "the CRM ladder is stuck", 2026-11-23, PLAN.md D1 / D2 / D3): ONE answer to "which page does this run write, and does it
// improve a page or write a new one", for every path of the app that starts or shows a page run (the ladder's Write now / Write it anyway /
// Write it again, Coming up, Needs you, a typed keyword, an AI question, the API and MCP).
//
// What went wrong: the ladder page's panel said "Improves an existing page" (/dynamics-365-crm-uae) while its button sent
// `existingPageUrl: ''`; the server added the ladder's address as `ladder_target_url` and nothing else, so the engine wrote a NEW page at the
// address of a live page; the client published it elsewhere, beside a guide we had written four days earlier for "crm service provider in
// uae", which no rule called the same search. Four "improve which page" rules, three answers.
//
// Here: the engine's own rule (SP.pageAction, n8n/seo-agent/v5/code/_site_pages.js, generated into site-pages.generated.js) applied to the
// app's data, plus what the app does around it:
//   * sameSearchIn()   D2: the same search once the words naming the website's own country are out ("crm service provider" = "crm service
//                      provider in uae" for a UAE website; another country, or a city, is another search);
//   * rungFor()        the ladder row a page run is for (the caller's ladder, else any ladder row of the same search);
//   * pagePlanOf()     the plan for one run: improve <page> or a new page at <address>, and why, in plain words;
//   * applyPagePlan()  the run input and the engine body with the plan applied (the server's guarantee, services/runs.ts);
//   * assertPagePlan() the invariant, checked on the final body before anything is charged;
//   * pagePlanWarnings() a separate page chosen on purpose ("page.new_instead"), or another page than the ladder's ("page.other_page").
// Pure. The engine decides again whatever the app sends (its answer wins); the app's job is to send what the person was shown.

import { cycleNorm } from './cycles';
import { LRU } from './ladder-rules';
import { countryOf, countryOfCode, isoOfCountry } from './markets';
import { urlOnHost } from './domain';
import { PAGE_TYPE_VALUES } from './constants';
import { SP } from './site-pages.generated.js';
import type { Warning } from './consistency';
import type { ContentLogRow, LadderRow, SitePageRow } from './tables';

/** One consolidation step of a plan (the SP kit's own shape, restated here so the module builds on E1's generated types and on the
 *  stand-in alike: E1 names it ConsolidateStep, the stand-in SpConsolidate) */
export interface PlanConsolidate {
  from: string;
  to: string;
  kind: 'copy' | 'same_search' | 'improved_elsewhere' | 'moved';
}
export { SP };

const S = (v: unknown) => (v == null ? '' : String(v).trim());
const low = (v: unknown) => S(v).toLowerCase();
const path = (u: string) => LRU.pathOf(u) || '/';

/** the ISO-2 code of a market given as a code or a country name ('' when unknown) */
export const marketIso = (market: string | null | undefined): string => {
  const m = S(market);
  return /^[A-Za-z]{2}$/.test(m) ? m.toUpperCase() : isoOfCountry(m);
};

/**
 * D2: the same search for one website: every word kept, joining words out, plurals folded, and the words that name the website's OWN country
 * ignored ("uae", "the emirates", "united arab emirates" for the UAE; never a bare "emirates"). A city stays a word ("crm dubai" is not "crm"), another country makes it
 * another search. The kit's LRU.sameSearch(a, b, market) (E1), through the SP kit.
 */
export function sameSearchIn(a: string, b: string, market: string | null | undefined): boolean {
  if (!S(a) || !S(b)) return false;
  return SP.sameSearch(low(a), low(b), marketIso(market));
}

/** The ladder fields of a page run (the keyword form's `ladder`). */
export interface PageLadder {
  id: string;
  rung: number;
  head: string;
  pageNo: number;
}

/** What the page plan reads from a run's input. */
export interface PagePlanInput {
  keyword: string;
  existingPageUrl?: string;
  ladder?: Partial<PageLadder> | null;
  /** 'new': the person chose a separate page on purpose (the Write now dialog's second button, the form tick); anything else = the plan */
  pageChoice?: string | null;
  /** the run's page type (a run attached to a ladder rung takes the rung's: review L3) */
  pageType?: string;
  /** an AI page keeps its own page type (aiFormPageType) */
  aiTarget?: unknown;
}

/** The website's rows the plan reads (the engine's tables): ladder rows of every status, the content log, the page inventory. */
export interface PagePlanSources {
  ladders: readonly LadderRow[];
  logs: readonly ContentLogRow[];
  pages: readonly SitePageRow[];
  /** ladder ids that no longer claim their searches (archived or deleted ladders) */
  inactive?: ReadonlySet<string>;
  /** the website's domain: only its own host's pages are read, adopted or improved (review M6: a subdomain page is refused by the engine) */
  domain?: string;
}

/** the statuses whose page a person can start from the ladder page itself (Write now / Write it anyway / Write it again) */
export const WRITABLE_RUNG = new Set(['planned', 'gated', 'stopped', 'failed', '']);
/** review M2: the statuses a typed keyword (the form, an AI question, a recommendation, Coming up, the API) is written as the rung's page.
 *  A stopped or failed rung is started only from its own button (Write it anyway / Write it again), never by a keyword typed elsewhere. */
export const ATTACHABLE_RUNG = new Set(['planned', 'gated', '']);
const IGNORED_RUNG = new Set(['merged', 'set_aside', 'archived', 'deleted']);

/** review M1: the market a ladder row is measured in (ISO-2 from its country or location code, '' when the row says none) */
export const rowMarketIso = (r: Pick<LadderRow, 'country' | 'location_code'>): string => countryOf(S(r.country))?.iso ?? countryOfCode(r.location_code)?.iso ?? '';
/** a row of the run's market (or one that names none) */
const inMarket = (r: LadderRow, iso: string) => { const m = rowMarketIso(r); return !m || !iso || m === iso; };

/**
 * The ladder row a page run is for: the caller's ladder (its row of the same search), else any ladder row of the same search (D2) on the
 * website in the run's market (review M1: a ladder measured in another country is another search), a writable one first, then a live one.
 * Rows set aside or merged into another page, and rows of archived ladders, own no search: a caller naming such a row gets no rung (review
 * L1: its ladder is dropped rather than written onto a set-aside row). Null when no ladder plans this search.
 */
export function rungFor(input: Pick<PagePlanInput, 'keyword' | 'ladder'>, rows: readonly LadderRow[], market: string | null | undefined, inactive?: ReadonlySet<string>): LadderRow | null {
  const kw = S(input.keyword);
  if (!kw) return null;
  const iso = marketIso(market);
  const ofMarket = rows.filter((r) => r && S(r.ladder_id) && S(r.keyword) && inMarket(r, iso));
  const ignored = (r: LadderRow) => IGNORED_RUNG.has(low(r.status)) || !!inactive?.has(S(r.ladder_id));
  const id = S(input.ladder?.id);
  if (id) {
    const mine = ofMarket.filter((r) => S(r.ladder_id) === id);
    const hit = mine.find((r) => cycleNorm(r.keyword) === cycleNorm(kw)) ?? mine.find((r) => sameSearchIn(r.keyword, kw, market));
    if (hit) return ignored(hit) ? null : hit;
  }
  const same = ofMarket.filter((r) => !ignored(r) && sameSearchIn(r.keyword, kw, market));
  const rank = (r: LadderRow) => (WRITABLE_RUNG.has(low(r.status)) ? 0 : low(r.status) === 'published' ? 1 : 2);
  return same.sort((a, b) => rank(a) - rank(b) || Number(b.rung) - Number(a.rung))[0] ?? null;
}

/** The rows the SP kit may read for this run: active ladders of the run's market, pages and content-log pages of the website's own host. */
export function planRows(src: PagePlanSources, market: string): { ladders: LadderRow[]; logs: ContentLogRow[]; pages: SitePageRow[] } {
  const iso = marketIso(market);
  const onHost = (u: string) => !S(u) || !src.domain || urlOnHost(S(u), src.domain);
  const ladders = src.ladders.filter((r) => r && !src.inactive?.has(S(r.ladder_id)) && inMarket(r, iso) && onHost(S(r.target_url)));
  const away = new Set(src.ladders.filter((r) => r && (!!src.inactive?.has(S(r.ladder_id)) || !inMarket(r, iso))).map((r) => S(r.ladder_id)));
  const logs = src.logs.filter((l) => l && onHost(S(l.published_url)) && !(S(l.ladder_id) && away.has(S(l.ladder_id))));
  const pages = src.pages.filter((p) => p && onHost(S(p.url)));
  return { ladders, logs, pages };
}

/** The address a ladder row's page is written at: its folder address (the cadence's LRU.folderAddress), else its own (CR17 review R5 M1). */
export function ladderAddress(logs: readonly ContentLogRow[], ladders: readonly LadderRow[], pages: readonly SitePageRow[]): (r: LadderRow) => string {
  const ev = LRU.folderEvidence(logs, ladders, pages);
  const memo = new Map<string, ReturnType<typeof LRU.folderFor>>();
  const fo = (r: LadderRow) => {
    const type = LRU.rowType(r);
    const k = LRU.classOf(type);
    if (!memo.has(k)) memo.set(k, LRU.folderFor(type, ev));
    return memo.get(k)!;
  };
  return (r) => LRU.folderAddress(r, fo(r)) || S(r.target_url);
}

/** The plan of one page run. */
export interface PagePlan {
  action: 'improve' | 'new';
  /** the page the run improves ('' for a new page) */
  existingPageUrl: string;
  /** where the page is written: the improved page's own address, or the new page's planned address ('' when the engine picks it) */
  targetUrl: string;
  /** what decided it: 'named' (the caller chose the page), 'ladder' (the ladder's row), 'own_page' (our own live page of the search),
   *  'choice' (a separate page chosen on purpose), '' (nothing on file: a new page) */
  source: string;
  /** one plain sentence for the person */
  why: string;
  /** the ladder the run is a page of (from the row, complete), null when no ladder plans this search */
  ladder: PageLadder | null;
  /** the ladder row's keyword (a typed keyword of the same search is written as that row), status and page type */
  ladderKeyword: string;
  rowStatus: string;
  rowPageType: string;
  /** the page the plan would improve when the person chose a separate page ('' otherwise) */
  insteadOf: string;
  /** pages of the same search to bring together after this run (a copy into its original, a second page of the search) */
  consolidate: PlanConsolidate[];
  choice: '' | 'new';
  /** CR23 fix round (REVIEW_ENGINE H2): the page the rule would have improved belongs to another search (SP.mayRefresh): the engine writes a
   *  page of its own instead, and the person is warned (page.owned) */
  ownerRefused?: { url: string; search: string } | null;
}

/** The plan for one page run on a website: the engine's rule (SP.pageAction) on the app's rows. `row`: rungFor's answer. */
export function pagePlanOf(input: PagePlanInput, row: LadderRow | null, src: PagePlanSources & { market: string; home?: string; now?: number }): PagePlan {
  const choice = low(input.pageChoice) === 'new' ? 'new' : '';
  const rows = planRows(src, src.market);
  const addressOf = ladderAddress(rows.logs, rows.ladders, rows.pages);
  const keyword = row ? S(row.keyword) : S(input.keyword);
  const call = (ch: '' | 'new', named: string) =>
    SP.pageAction({
      keyword,
      market: marketIso(src.market),
      home: src.home,
      ladder_id: row ? S(row.ladder_id) : '',
      ladder_target_url: row ? addressOf(row) : '',
      existing_page_url: named,
      ladder_row: (row as unknown as Record<string, unknown>) ?? null,
      pages: rows.pages as unknown as Record<string, unknown>[],
      logs: rows.logs as unknown as Record<string, unknown>[],
      ladders: rows.ladders as unknown as Record<string, unknown>[],
      choice: ch,
      domain: src.domain,
      // the engine's Own Coverage (Run) passes 'ai' for an AI question run: the same question rule here (SP.mayRefresh, REVIEW_ENGINE H3)
      source: input.aiTarget ? 'ai' : '',
    });
  const a0 = call(choice, choice ? '' : S(input.existingPageUrl));
  // review M6: a page off the website's own host is never improved (the engine refuses it after the run is quoted): a new page instead
  const offHost = a0.action === 'improve' && !!src.domain && !!S(a0.existing_url) && !urlOnHost(S(a0.existing_url), src.domain);
  const a = offHost ? { ...a0, action: 'new' as const, existing_url: '', url: '', source: '', why: `${path(a0.existing_url)} is not on your website's own address, so this run writes a new page` } : a0;
  const ladder = row
    ? { id: S(row.ladder_id), rung: Number(row.rung) || 0, head: S(row.head_keyword) || S(input.ladder?.head), pageNo: Number(row.page_no) || Number(input.ladder?.pageNo) || 0 }
    : null;
  return {
    action: a.action,
    existingPageUrl: a.action === 'improve' ? S(a.existing_url) : '',
    targetUrl: S(a.url),
    source: a.source,
    why: a.why,
    ladder,
    ladderKeyword: row ? S(row.keyword) : '',
    rowStatus: row ? low(row.status) || 'planned' : '',
    rowPageType: row ? LRU.rowType(row) : '',
    // the page the person chose a separate page INSTEAD of: what the plan improves without that choice (asked again, so it does not depend
    // on how a kit reports the choice: E1's leaves `adopted` empty for a ladder page)
    insteadOf: choice ? ((b) => (b.action === 'improve' ? S(b.existing_url) : ''))(call('', '')) : '',
    consolidate: a.consolidate,
    choice,
    ownerRefused: a.owner_refused ? { url: S(a.owner_refused.url), search: S(a.owner_refused.search) } : null,
  };
}

/** The engine body fields the plan decides (appended after the form's keys: services/runs.ts). */
export interface PagePlanBody {
  existing_page_url: string;
  ladder_target_url?: string;
  page_choice?: 'new';
}

/**
 * The run input with the plan applied (D3), and the body fields the engine gets. A ladder rung that the person can start (planned, gated,
 * stopped, failed) is written as that ladder page (its ladder fields completed from the row, the row's own keyword, as "Write now" does);
 * a rung being written or live only lends its page. Improve: `existingPageUrl` and `ladder_target_url` are the improved page (one page, its
 * own address). New: no existing page, `ladder_target_url` the planned address. A separate page chosen on purpose: `page_choice: 'new'` and
 * the new page's own address, never the existing page's.
 */
export function applyPagePlan<T extends PagePlanInput>(input: T, plan: PagePlan | null): { input: T; body: PagePlanBody; changed: string[] } {
  if (!plan) return { input, body: { existing_page_url: S(input.existingPageUrl) }, changed: [] };
  const changed: string[] = [];
  let out: T = input;
  // review M2: a typed keyword becomes a planned or gated rung's page; a stopped or failed rung only from its own button (the caller names that
  // ladder: Write it anyway / Write it again). Review L1: a caller's ladder that owns no row of this search here is dropped, never written onto.
  const own = !!plan.ladder && S(input.ladder?.id) === plan.ladder.id;
  const attach = !!plan.ladder && (ATTACHABLE_RUNG.has(plan.rowStatus) || (own && WRITABLE_RUNG.has(plan.rowStatus)));
  if (attach && plan.ladder) {
    const was = input.ladder;
    if (!was || S(was.id) !== plan.ladder.id || Number(was.rung) !== plan.ladder.rung || Number(was.pageNo ?? 0) !== plan.ladder.pageNo || S(was.head) !== plan.ladder.head) changed.push('ladder');
    if (plan.ladderKeyword && plan.ladderKeyword !== input.keyword) changed.push('keyword');
    out = { ...out, ladder: { ...plan.ladder }, keyword: plan.ladderKeyword || input.keyword };
    // review L3: the rung's own page type (the main page is a service page), unless it is an AI page (its type follows the question)
    if (!input.aiTarget && plan.rowPageType && (PAGE_TYPE_VALUES as readonly string[]).includes(plan.rowPageType) && plan.rowPageType !== input.pageType) {
      changed.push('pageType');
      out = { ...out, pageType: plan.rowPageType };
    }
  } else if (input.ladder) {
    changed.push('ladder');
    out = { ...out, ladder: undefined };
  }
  const existing = plan.action === 'improve' ? plan.existingPageUrl : '';
  if (S(input.existingPageUrl) !== existing) changed.push('existingPageUrl');
  out = { ...out, existingPageUrl: existing };
  const body: PagePlanBody = { existing_page_url: existing };
  if (out.ladder && S(out.ladder.id)) {
    const at = plan.action === 'improve' ? existing : plan.targetUrl;
    if (/^https?:\/\/\S+$/i.test(at)) body.ladder_target_url = at.slice(0, 300);
  }
  if (plan.choice === 'new') body.page_choice = 'new';
  return { input: out, body, changed };
}

export class PagePlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PagePlanError';
  }
}

/**
 * The invariant on the final engine body (D3), before anything is charged: a body that asks for a NEW page at the address of a page the plan
 * says is live (`ladder_target_url` = a page to improve, `existing_page_url` empty) without the person's own choice of a separate page, or
 * that improves another page than its own address, is a bug, never sent. Throws PagePlanError.
 */
export function assertPagePlan(body: Record<string, unknown>, plan: PagePlan | null): void {
  if (!plan) return;
  const target = S(body.ladder_target_url);
  const existing = S(body.existing_page_url);
  const chose = S(body.page_choice) === 'new';
  if (plan.action === 'improve' && !chose) {
    if (!existing) throw new PagePlanError(`the plan improves ${plan.existingPageUrl} but the body asks for a new page`);
    if (LRU.urlKey(existing) !== LRU.urlKey(plan.existingPageUrl)) throw new PagePlanError(`the plan improves ${plan.existingPageUrl} but the body improves ${existing}`);
    if (target && LRU.urlKey(target) !== LRU.urlKey(existing)) throw new PagePlanError(`an improvement of ${existing} must keep its own address, not ${target}`);
  }
  if (!existing && target && !chose && plan.existingPageUrl && LRU.urlKey(target) === LRU.urlKey(plan.existingPageUrl))
    throw new PagePlanError(`a new page at ${target}, the address of a live page`);
  if (chose && plan.insteadOf && target && LRU.urlKey(target) === LRU.urlKey(plan.insteadOf)) throw new PagePlanError(`a separate page cannot be written at ${target}, the page it is separate from`);
}

/** the id of the "a separate page instead" warning (the Write now dialog acknowledges it with the person's click) */
export const pageNewInsteadId = (keyword: string, existing: string): string => `page.new_instead:${cycleNorm(keyword)}:${LRU.urlKey(existing).slice(0, 120)}`;

/** The plain sentence a "separate page" choice is shown before it starts (the dialog and the server's warning say the same). */
export function separatePageWarning(keyword: string, existing: string): { title: string; body: string } {
  return {
    title: `This writes a second page for "${S(keyword)}"`,
    body: `Your page ${path(existing)} already answers this search. A separate page means two pages for one search: they compete with each other in Google, and usually neither ranks well. Improving ${path(existing)} keeps one strong page.`,
  };
}

/**
 * The warnings of a page plan (the MKT mechanism: Accept or Continue anyway, recorded on the run and in the audit log):
 *  - page.new_instead: the person chose a separate page while the plan improves a live page of the same search;
 *  - page.other_page: a ladder page sent with another page to improve than the ladder's own (a stale screen); Accept uses the ladder's page.
 * `auto`: the plan without the person's choice (what the run would do otherwise).
 */
export function pagePlanWarnings(input: PagePlanInput, plan: PagePlan | null, auto: PagePlan | null): Warning[] {
  const out: Warning[] = [];
  const kw = S(input.keyword);
  if (plan?.choice === 'new' && auto?.action === 'improve' && auto.existingPageUrl) {
    const w = separatePageWarning(kw, auto.existingPageUrl);
    out.push({
      id: pageNewInsteadId(kw, auto.existingPageUrl),
      code: 'page.new_instead',
      severity: 'money',
      tone: 'warning',
      title: w.title,
      body: w.body,
      message: `${w.title}. ${w.body}`,
      short: 'A second page for one search',
      confirm: 'Write a separate page anyway',
      accept: { label: `Improve ${path(auto.existingPageUrl)} instead`, change: { kind: 'fields', set: { pageChoice: 'auto', existingPageUrl: auto.existingPageUrl } } },
    });
  }
  const named = S(input.existingPageUrl);
  // the named page as the plan reads it (a "-2" copy named is its original): another page than the ladder's own improvement
  const namedPlan = plan?.source === 'named' && plan.existingPageUrl ? plan.existingPageUrl : named;
  if (plan?.choice !== 'new' && named && auto && auto.ladder && auto.action === 'improve' && auto.existingPageUrl && LRU.urlKey(auto.existingPageUrl) !== LRU.urlKey(namedPlan)) {
    const title = `Your ladder improves ${path(auto.existingPageUrl)} for "${kw}", not ${path(named)}`;
    const body = `The keyword ladder "${auto.ladder.head}" plans this page as an improvement of ${path(auto.existingPageUrl)}. Improving ${path(named)} for the same search leaves two pages answering it, and they compete in Google.`;
    out.push({
      id: `page.other_page:${cycleNorm(kw)}:${LRU.urlKey(named).slice(0, 120)}`,
      code: 'page.other_page',
      severity: 'money',
      tone: 'warning',
      title,
      body,
      message: `${title}. ${body}`,
      short: 'Another page than the ladder\'s',
      confirm: `Improve ${path(named)} anyway`,
      accept: { label: `Improve ${path(auto.existingPageUrl)}`, change: { kind: 'fields', set: { existingPageUrl: auto.existingPageUrl } } },
    });
  }
  return out;
}

/** D9 (PLAN ADDENDUM 1): a page of the website that belongs to a search (a ladder row's page, or our published page for it). */
export interface OwnedPage {
  url: string;
  search: string;
  supporting?: string[];
}

/** D9: the website's pages that belong to a search, from its ladder rows and content log (SP.ownerOf's sources), one per address. */
export function ownedPagesOf(allLadders: readonly LadderRow[], logs: readonly ContentLogRow[], inactive?: ReadonlySet<string>, market?: string | null): OwnedPage[] {
  // review L7: an archived ladder's rows own nothing
  const ladders = allLadders.filter((r) => r && !inactive?.has(S(r.ladder_id)));
  const seen = new Map<string, OwnedPage>();
  const urls = [...ladders.map((r) => S(r.target_url)), ...logs.filter((l) => low(l.status) === 'published').map((l) => S(l.published_url))].filter(Boolean);
  for (const u of urls) {
    const k = LRU.urlKey(u);
    if (seen.has(k)) continue;
    const o = SP.ownerOf(u, { ladders: ladders as unknown as Record<string, unknown>[], logs: logs as unknown as Record<string, unknown>[], market: marketIso(market) });   // CR23 fix round (R3)
    if (o) seen.set(k, { url: u, search: o.search, ...(o.supporting?.length ? { supporting: o.supporting } : {}) });
  }
  return [...seen.values()];
}

/** D9: may `url` be rewritten for `keyword`? Read from an OwnedPage list (the form's data) -> the owner's search when it may not, else ''. */
export function ownedByOtherSearch(url: string, keyword: string, owned: readonly OwnedPage[], market: string | null | undefined): string {
  if (!S(url) || !S(keyword)) return '';
  const rows = owned.map((o) => ({ keyword: o.search, target_url: o.url, status: 'published', supporting: (o.supporting ?? []).join(', ') }));
  const r = SP.mayRefresh(url, keyword, { ladders: rows, logs: [], market: marketIso(market) });
  return r.ok || !r.owner ? '' : r.owner.search;
}

/** the id of the "this page belongs to another search" warning (the form's notice and the server's warning share it) */
export const pageOwnedId = (keyword: string, url: string): string => `page.owned:${cycleNorm(keyword)}:${LRU.urlKey(url).slice(0, 120)}`;

/**
 * D9: improving a page that is the website's page for ANOTHER search takes it off that search. The person is told, offered a new page for
 * this search instead (Accept), and goes on only with an explicit "Continue anyway".
 */
export function pageOwnedWarning(keyword: string, url: string, ownerSearch: string): Warning {
  const title = `${path(url)} is your page for "${ownerSearch}"`;
  const body = `Rewriting it for "${S(keyword)}" would take it off "${ownerSearch}", the search it was written and ranks for. Write a new page for "${S(keyword)}" instead, and keep ${path(url)} for "${ownerSearch}".`;
  return {
    id: pageOwnedId(keyword, url),
    code: 'page.owned',
    severity: 'money',
    tone: 'warning',
    title,
    body,
    message: `${title}. ${body}`,
    short: `Your page for "${ownerSearch}"`,
    confirm: `Rewrite it for "${S(keyword)}" anyway`,
    accept: { label: `Write a new page for "${S(keyword)}"`, change: { kind: 'fields', set: { existingPageUrl: '', pageChoice: 'auto' } } },
  };
}

/** Everything the server's guarantee needs for one run (pure; services/pagePlan.ts reads the rows). */
export interface ResolvedPagePlan<T extends PagePlanInput> {
  input: T;
  plan: PagePlan;
  /** the plan without the person's choice of a separate page or named page (what the run does by default) */
  auto: PagePlan;
  body: PagePlanBody;
  warnings: Warning[];
  changed: string[];
}

/** rungFor + pagePlanOf + applyPagePlan + the warnings, for one keyword page run. */
export function resolvePagePlan<T extends PagePlanInput>(input: T, src: PagePlanSources & { market: string; home?: string; now?: number }): ResolvedPagePlan<T> {
  const row = rungFor(input, src.ladders, src.market, src.inactive);
  const plan = pagePlanOf(input, row, src);
  const auto = pagePlanOf({ ...input, existingPageUrl: '', pageChoice: '' }, row, src);
  const named = S(input.existingPageUrl);
  // the plan the warnings compare with: a named page only counts as "other" against the ladder's own improvement
  const applied = applyPagePlan(input, plan);
  const warnings = pagePlanWarnings(input, plan, named || plan.choice ? auto : null);
  // D9: a page improved for another search than the one it belongs to (a named page, or our own page the plan adopted)
  if (plan.action === 'improve' && plan.existingPageUrl) {
    const kw = S(applied.input.keyword);
    const rows = planRows(src, src.market);
    const r = SP.mayRefresh(plan.existingPageUrl, kw, { ladders: rows.ladders as unknown as Record<string, unknown>[], logs: rows.logs as unknown as Record<string, unknown>[], market: marketIso(src.market), source: input.aiTarget ? 'ai' : '' });
    if (!r.ok && r.owner) warnings.push(pageOwnedWarning(kw, plan.existingPageUrl, r.owner.search));
  }
  // the engine's own rule refused the page (it belongs to another search): the person is told before the run, the engine writes a page of its own
  if (plan.ownerRefused && plan.ownerRefused.url && !warnings.some((w) => w.code === 'page.owned')) warnings.push(pageOwnedWarning(S(applied.input.keyword), plan.ownerRefused.url, plan.ownerRefused.search));
  return { input: applied.input, plan, auto, body: applied.body, warnings, changed: applied.changed };
}

/** A ladder rung's page plan for screens (the climb, Rankings, Needs you): what the rung's Write now does. */
export function rungPagePlan(row: LadderRow, src: PagePlanSources & { market: string; home?: string; now?: number }): PagePlan {
  return pagePlanOf({ keyword: S(row.keyword), ladder: { id: S(row.ladder_id), rung: Number(row.rung) || 0 } }, row, src);
}
