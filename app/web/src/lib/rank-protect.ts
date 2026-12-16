import type { Tone as BadgeTone } from '@/components/ui/badge';
import { RANK_LIMITS, rankUpdateHoldWords, rankUpdateWaitWords, type RankChoice, type RankProtectMode, type RankStateView, type RankUpdateInfo } from '@seo/shared';
import { ApiRequestError, CONFIRM_CANCELLED_TEXT, isConfirmCancelled } from './api';

// RANK PROTECTION A3 (2026-12-16, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md C9, C10, G7): the words and rules the screens use
// over the engine's keyword states (RankStateView, served by GET .../data/rank-states and the ladder detail's `rank_states`). Pure, so the
// chips, the decision card's choices, the error sentences and the Look-after rules are tested without rendering. Client copy: plain words,
// no internal names, no causal claims (G7).

/** GET /api/orgs/:orgId/sites/:siteId/data/rank-states (a non-admin reads a trial as `{ mode: 'off', states: [] }`) */
export interface RankStatesResponse {
  mode: RankProtectMode;
  killed: boolean;
  unread: boolean;
  states: RankStateView[];
  /** what "Refresh the page" is quoted at for this website, in credits; null when it could not be priced */
  refreshCredits: number | null;
  lookAfter: LookAfterEntry[];
}

export interface LookAfterEntry {
  ladderId: string;
  on: boolean;
  cap: number | null;
  since: string;
  paused: boolean;
  /** what Look after would do about the main keyword now (the server's lookAfterVerdict code), when it was asked */
  now?: string | null;
  /** a refresh Look after planned and has not started: it starts at `dueAt` unless someone skips it */
  planned?: { id: string; dueAt: string; keyword: string; url: string } | null;
  /** the last planned refresh of this fall that did not run, and why */
  last?: { status: 'skipped' | 'dropped' | 'not_started' | 'cancelled'; reason: string; at: string } | null;
}

/** POST .../rank/decision */
export interface RankDecisionAnswer {
  /** null when nothing is stored yet ("Plan it again" is stored once its new plan has started) */
  decision: { key: string; choice: RankChoice; until: string; at: string; requestId: string; credits: number | null } | null;
  /** snapshotStored: a copy of the live page was kept before the refresh (false: the page could not be read then) */
  run?: { id: string; status: string; quotedCredits: number | null; replayed: boolean; snapshotStored?: boolean; decisionSaved?: boolean };
  replan?: { ladderId: string; page: string; keyword: string } | null;
}

/** The website's searches are shown to the client only when rank protection is on (off and the trial look exactly as before). */
export const rankProtectVisible = (d: Pick<RankStatesResponse, 'mode' | 'states'> | null | undefined): boolean => !!d && d.mode === 'on' && d.states.length > 0;

// ---------- the chip of a search ----------

export interface RankChip {
  label: string;
  tone: BadgeTone;
  /** one sentence: what the chip means */
  hint: string;
}

/** C10.3 (V1 F18 wording): one chip per search, from its state (and, while it is watched after a change, from the refresh's outcome). */
export const RANK_CHIPS: Record<string, RankChip> = {
  new: { label: 'New page', tone: 'neutral', hint: 'The page went live in the last 8 weeks. Google is still placing it, so no move counts yet.' },
  climbing: { label: 'Climbing', tone: 'accent', hint: 'Moving up on Google.' },
  holding: { label: 'Holding', tone: 'good', hint: 'Steady where it ranks.' },
  won: { label: 'Top 3', tone: 'good', hint: 'In the top 3 on Google.' },
  watch: { label: 'Unsettled', tone: 'neutral', hint: 'One check found it lower. We wait for a second check or for Google\'s own figures before calling it a fall.' },
  volatile: { label: 'Unsettled', tone: 'neutral', hint: 'Its position moves up and down from check to check. We wait until it settles.' },
  slipping: { label: 'Slipping', tone: 'warning', hint: 'It ranked and is now clearly lower, confirmed by two checks or by Google\'s own figures.' },
  lost: { label: 'No longer found', tone: 'warning', hint: 'It ranked and is no longer found in the top 50, confirmed over at least 2 weeks.' },
  recovering: { label: 'Being watched after a change', tone: 'accent', hint: 'The page was refreshed. We give Google about 8 weeks before we judge the result.' },
  parked: { label: 'Resting', tone: 'neutral', hint: 'You chose to stop working on this search. We do not ask about it or write for it.' },
};

const BACK_UP: RankChip = { label: 'Back up', tone: 'good', hint: 'After the refresh it is back within the range it held, so it is no longer counted as a fall.' };
const NOT_BACK: RankChip = { label: 'Not back yet', tone: 'warning', hint: 'After the refresh the search has not come back yet.' };
const REFRESH_FAILED: RankChip = { label: 'The refresh did not finish', tone: 'warning', hint: 'The refresh run stopped before a new version was written, so your page did not change. You can choose again.' };
const REFRESH_PLANNED: RankChip = { label: 'Refresh planned', tone: 'accent', hint: 'Look after plans to refresh this page. It shows the date here first, and you can skip it until then.' };
const REFRESH_STARTED: RankChip = { label: 'Refresh started, not live yet', tone: 'accent', hint: 'A refresh of the page was started. We watch the search once the new version is live.' };
/** how long a judged refresh keeps its "Back up" / "Not back yet" chip */
const OUTCOME_SHOWN_DAYS = 56;

/**
 * RP fix-app3 (REVIEW_SEO L3): what "Back up" means for this search, from its own figures. The engine's `back_up` says the search is no longer
 * a fall (back within the range it held), not that it is back at its old place: we say "back where it ranked before" only when our latest
 * check is at or above that place, and otherwise give both figures.
 */
export function backUpHint(v: Partial<Pick<RankStateView, 'baseline' | 'sitePosition'>>): string {
  const b = v.baseline != null && v.baseline > 0 ? Math.round(v.baseline) : null;
  const now = v.sitePosition != null && v.sitePosition > 0 ? Math.round(v.sitePosition) : null;
  if (b && now && now <= b) return `After the refresh it is back where it ranked before: #${now} in our latest check, about #${b} before.`;
  if (b && now) return `After the refresh it is back within the range it held, so it is no longer counted as a fall: #${now} in our latest check, about #${b} before.`;
  return BACK_UP.hint;
}

/** The chip of a search; unknown states read as Holding (never an internal name). */
export function rankChipOf(v: Pick<RankStateView, 'state' | 'outcome' | 'outcomeAt' | 'decision'> & Partial<Pick<RankStateView, 'refreshFailed' | 'planned' | 'baseline' | 'sitePosition'>>, now = Date.now()): RankChip {
  const state = String(v.state || '').toLowerCase();
  const outcome = String(v.outcome || '').toLowerCase();
  const judged = Date.parse(String(v.outcomeAt || ''));
  const recent = Number.isFinite(judged) && judged <= now && now - judged < OUTCOME_SHOWN_DAYS * 864e5;
  if (state !== 'recovering' && recent) {
    if (outcome === 'back_up' && (state === 'holding' || state === 'climbing' || state === 'won')) return { ...BACK_UP, hint: backUpHint(v) };
    if (outcome === 'not_back' && (state === 'slipping' || state === 'lost')) return NOT_BACK;
  }
  const fell = state === 'slipping' || state === 'lost';
  // a refresh of this fall whose run failed (review M2): nothing was rewritten, the choices are open again
  if (fell && v.refreshFailed && !(v.decision?.choice === 'refresh' && v.decision.requestId)) return REFRESH_FAILED;
  if (fell && v.planned) return REFRESH_PLANNED;
  // a refresh chosen in this fall whose new version is not live yet
  if ((state === 'slipping' || state === 'lost') && v.decision?.choice === 'refresh' && v.decision.requestId) return REFRESH_STARTED;
  return RANK_CHIPS[state] ?? RANK_CHIPS.holding!;
}

/** "Waiting for your choice": a second chip beside the state while a decision card is open */
export const WAITING_CHIP: RankChip = { label: 'Waiting for your choice', tone: 'warning', hint: 'We ask you before this page is rewritten.' };

/**
 * What the card promises about the page (SEO review M9): without Look after, nothing is rewritten until the client chooses; on a ladder with
 * Look after on, say what Look after may do instead (a planned refresh shown 2 days ahead, which can be skipped).
 */
export function cardPromiseText(lookAfterOn: boolean, googleThin = false): string {
  // RP fix-app3 (REVIEW_SEO M8): Look after never acts on a search Google shows too rarely; the card does not pretend it might
  if (lookAfterOn && googleThin) return 'Look after is on for this ladder, but Google shows this search too rarely for it to refresh the page by itself. Nothing on your page is rewritten until you choose what to do.';
  return lookAfterOn
    ? 'Look after is on for this ladder: if the fall is large and lasting and other pages stay above yours, it may plan a refresh of this page. A planned refresh shows here 2 days before it starts, and you can skip it.'
    : 'Nothing on your page is rewritten until you choose what to do.';
}

// ---------- what we see (the cause, as observations: G7 forbids causal words) ----------

/** What our checks show about the fall, one sentence per diagnosis; '' when there is nothing to say. `holder`: the other page of yours. */
export function rankSeenText(v: Pick<RankStateView, 'diagnosis' | 'holderUrl'> & Partial<Pick<RankStateView, 'cause' | 'diagnosisSure' | 'update'>>, fmt: (iso: string) => string = (s) => s.slice(0, 10), now = Date.now()): string {
  const c = v.cause ?? { publishedAt: '', updateStart: '', updateEnd: '', firstBadAt: '' };
  const ok = (s: string) => !!s && Number.isFinite(Date.parse(s));
  switch (String(v.diagnosis || '').toUpperCase()) {
    case 'D1':
      return 'Your page has a problem Google can see: it does not load, moved, or asks Google not to show it. Fixing that comes first; rewriting the page would not help.';
    case 'D1B':
      return 'Search Console reported an issue for your website. Fixing that comes first; rewriting the page would not help.';
    case 'D2':
      return 'Google does not have this page in its index right now. Getting it back in comes first; rewriting the page would not help.';
    case 'D4':
      return `Google shows another page of yours for this search${v.holderUrl ? ` (${pathOf(v.holderUrl)})` : ''}. One search needs one page: choose which page carries it.`;
    case 'D3O':
      // the engine's D3o is OUR publish (SEO review M7): say so, with its date when we have it
      return ok(c.publishedAt)
        ? `We published a new version of this page on ${fmt(c.publishedAt)}, a few weeks before the fall started${ok(c.firstBadAt) ? ` on ${fmt(c.firstBadAt)}` : ''}.`
        : 'We published a new version of this page a few weeks before the fall started.';
    case 'D5': {
      // never "is rolling out" once it has ended (SEO review M7 / M10): the engine's own word on the update (reason_args rolling / ended), and
      // its end date, whichever says it is over; "rolling out" only while it has no end date
      const from = ok(c.updateStart) ? ` from ${fmt(c.updateStart)}` : '';
      const hasEnd = ok(c.updateEnd);
      // RP fix-app4: or the fresh read of Google's announcements says no update runs any more (null) or it has ended
      const ended = c.updateEnded === true || (hasEnd && Date.parse(c.updateEnd) <= now) || v.update === null || v.update?.status === 'ended';
      if (ended) return `A Google update ran${from}${hasEnd ? ` to ${fmt(c.updateEnd)}` : ' and has ended'}, around the time of the fall. Rankings move for many websites during an update.`;
      if (hasEnd || c.updateRolling === false) return `A Google update runs${from}${hasEnd ? ` to ${fmt(c.updateEnd)}` : ''}, around the time of the fall. Rankings move for many websites during an update.`;
      return `A Google update is rolling out${ok(c.updateStart) ? ` since ${fmt(c.updateStart)}` : ''}. Rankings move for many websites while it runs, so we wait for it to end.`;
    }
    case 'D7': {
      // RP fix-app4: the engine's D7 is `sure` only when our checks before the fall were read to the top 20 (reason_args.depth); with only
      // their top 10 it is `likely`, and the card says what it could not see. No depth stored (older rows): the plain observation.
      const depth = c.depth != null && c.depth > 0 ? Math.round(c.depth) : null;
      const sure = String(v.diagnosisSure || '').toLowerCase() === 'sure';
      if (!depth) return 'Other websites\' pages moved above yours in our checks.';
      if (sure) return `Pages from other websites that were not in the top ${depth} of our checks before the fall now rank above yours.`;
      return `Other websites' pages now rank above yours in our checks. They were not in the top ${depth} before the fall, but those checks did not read further down, so some of them may have been just below and moved up.`;
    }
    case 'D9':
      return 'Our checks show no single clear reason.';
    default:
      return '';
  }
}

/** a website-relative path for display ("/services/erp"), or the address as it is */
export function pathOf(url: string): string {
  const m = String(url || '').match(/^https?:\/\/[^/?#]+([^?#]*)/i);
  return m ? m[1] || '/' : String(url || '');
}

/** the cause asks for a fix on the website first (a page problem, Search Console, not in Google's index): no rewrite choice is offered */
export const rankNeedsFix = (v: Pick<RankStateView, 'diagnosis'>): boolean => ['D1', 'D1B', 'D2'].includes(String(v.diagnosis || '').toUpperCase());

// ---------- the decision card's choices ----------

export interface ChoiceText {
  label: string;
  /** what it does, one or two sentences */
  body: string;
}

/** The words of a choice for one search (a cause can change them: D4 names the other page, D5 waits for the update). */
export function rankChoiceText(choice: RankChoice, v: Pick<RankStateView, 'diagnosis' | 'holderUrl' | 'ladderId'>): ChoiceText {
  const d = String(v.diagnosis || '').toUpperCase();
  switch (choice) {
    case 'leave':
      return { label: 'Leave it for now', body: 'Nothing changes. We keep checking every week and ask again if it falls further.' };
    case 'refresh':
      return { label: 'Refresh the page', body: REFRESH_BODY };
    case 'replan':
      return d === 'D4'
        ? { label: 'Plan it again', body: `Decide which of your pages carries this search${v.holderUrl ? `, ${pathOf(v.holderUrl)} or the planned page` : ''}. Nothing changes until the new plan is saved.` }
        : v.ladderId
          ? { label: 'Plan it again', body: 'A new plan for this ladder\'s main keyword from your keyword research. This ladder stays as it is until the new plan is saved.' }
          : { label: 'Plan it again', body: 'Start a keyword ladder for this search. Nothing changes on your page until you choose the plan.' };
    case 'stop':
      return { label: 'Stop working on this search', body: 'The search rests: we do not ask about it again and write nothing for it. Its position is still shown.' };
    case 'snooze':
      return { label: `Remind me in ${Math.round(RANK_LIMITS.snoozeDays / 7)} weeks`, body: 'We ask again in 2 weeks if it is still down.' };
    case 'remind':
      return d === 'D5'
        ? { label: 'Remind me after the update', body: 'We ask again once Google\'s update has ended, or on a date you choose.' }
        : { label: 'Remind me on a date', body: 'We ask again on the date you choose, within the next 2 months.' };
  }
}

/** RP fix-app3 (REVIEW_SEO M5): a refresh is a full rewrite of the page; say so plainly, and that a copy is kept and can be downloaded */
const REFRESH_BODY =
  'We rewrite the whole page at its own address against the pages now above it, as its own run, now (it uses one of your writing slots). Every true fact on the page is kept; the wording, headings and sections can change. We keep a copy of the page as it is now first, and you can download it here.';

/** When a refresh is our suggestion: one plain line on the card that it rewrites the page and that the copy can be downloaded ('' otherwise). */
export function refreshSuggestedText(v: Pick<RankStateView, 'suggested' | 'choices'>): string {
  if (v.suggested !== 'refresh' || !(v.choices ?? []).includes('refresh')) return '';
  return 'Our suggestion is a refresh. A refresh rewrites the whole page, not one part of it. Before it starts we keep a copy of the page as it is now, and you can download that copy here.';
}

/** The choices in the order the card shows them: the suggested one first (only when we are sure), then the engine's order. */
export function orderedChoices(v: Pick<RankStateView, 'choices' | 'suggested'>): RankChoice[] {
  const list = [...new Set(v.choices ?? [])];
  return v.suggested && list.includes(v.suggested) ? [v.suggested, ...list.filter((c) => c !== v.suggested)] : list;
}

/** A refresh that is offered but must wait: why and until when, in words; '' when it may start. */
export function refreshWaitText(w: RankStateView['refreshWait'], fmt: (iso: string) => string = (s) => s.slice(0, 10), update?: RankUpdateInfo | null, now = Date.now()): string {
  if (!w) return '';
  const when = w.until && Number.isFinite(Date.parse(w.until)) ? fmt(w.until) : '';
  // RP fix-app4: an update hold says "rolling out" only while Google's update runs; after its end date, that rankings are settling
  if (w.blocked === 'update') return rankUpdateWaitWords({ until: when ? w.until : '' }, update, fmt, now);
  return `The page changed recently and Google is still reading it. You can choose a refresh ${when ? `after ${when}` : 'once it has settled'}.`;
}

/** The earliest and latest date "Remind me on a date" takes (yyyy-mm-dd, the browser's own date input) */
export function remindRange(now = Date.now()): { min: string; max: string } {
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);
  return { min: day(now + 864e5), max: day(now + RANK_LIMITS.remindMaxDays * 864e5) };
}

// ---------- error answers in plain sentences ----------

/** POST .../rank/decision refused: one plain sentence per answer (never the server's code). */
export function rankDecisionErrorText(e: unknown, v?: Pick<RankStateView, 'refreshWait'> & Partial<Pick<RankStateView, 'update'>>, fmt?: (iso: string) => string): string {
  if (isConfirmCancelled(e)) return CONFIRM_CANCELLED_TEXT;
  if (!(e instanceof ApiRequestError)) return 'Something went wrong. Nothing was changed. Please try again.';
  switch (e.code) {
    case 'episode_changed':
      return 'This search has changed since the page was opened. Reload the page to see where it stands now.';
    case 'choice_not_offered':
      return 'That choice is not offered for this search any more. Reload the page to see the choices now.';
    case 'already_refreshed':
      return 'A refresh of this page has already started for this fall. We check the result and tell you.';
    case 'refresh_planned':
      return 'Look after has already planned a refresh of this page. It starts by itself, or you can skip it here.';
    case 'decisions_unread':
      return 'We could not read the choices already made on your searches just now. Nothing was changed. Please try again in a minute.';
    case 'ladder_archived':
      return 'This keyword ladder is archived, so it is not planned again. Start a new keyword ladder for this search instead.';
    case 'refresh_waits':
      return refreshWaitText(v?.refreshWait ?? null, fmt, v?.update) || 'A refresh has to wait a little: the page is still settling after a change, or Google is updating its results.';
    case 'rank_protect_off':
      return 'Rank protection is not switched on for this website, so there is nothing to decide here.';
    case 'states_unread':
      return 'We could not read your searches just now. Nothing was changed. Please try again in a minute.';
    case 'bad_until':
      return `Choose a date within the next ${RANK_LIMITS.remindMaxDays} days.`;
    case 'credits':
      return e.message || 'Your company does not have enough credits for this refresh. Nothing was started.';
    case 'no_page':
      return 'We do not know which page of yours ranked for this search, so there is no page to refresh.';
    case 'engine_refused':
      return 'The refresh could not start just now. Nothing was charged. Please try again in a few minutes.';
  }
  if (e.status === 404) return 'We could not find this search any more. Reload the page.';
  if (e.status === 402) return e.message || 'Your company does not have enough credits for this refresh. Nothing was started.';
  return e.message || 'Something went wrong. Nothing was changed. Please try again.';
}

/** PATCH .../ladders/:ladderId/look-after refused */
export function lookAfterErrorText(e: unknown): string {
  if (!(e instanceof ApiRequestError)) return 'Something went wrong. Nothing was changed. Please try again.';
  if (e.code === 'not_earned') return NOT_EARNED_TEXT;
  if (e.code === 'rank_protect_off') return 'Rank protection is not switched on for this website yet, so Look after cannot be switched on.';
  if (e.code === 'ladders_unread') return 'We could not read your keyword ladders just now. Nothing was changed. Please try again in a minute.';
  if (e.status === 404) return 'This keyword ladder was not found. It may have been deleted.';
  return e.message || 'Something went wrong. Nothing was changed. Please try again.';
}

// ---------- "Look after this ladder" ----------

export const NOT_EARNED_TEXT = 'Look after is offered once the main keyword of this ladder has held a place in the top 10, confirmed by our checks or by Google\'s own figures. It has not yet.';

/** One sentence: what Look after does, with the ladder's cap. */
export function lookAfterWhatText(cap: number): string {
  if (cap <= 0) return 'When the main keyword\'s ranking falls, we tell you and ask first; with 0 refreshes a month we never refresh the page by ourselves.';
  return `When the main keyword's ranking falls and other pages moved above yours, we may refresh the page that ranked, at most ${cap === 1 ? 'once' : `${cap} times`} a month, and we keep a copy of the page first.`;
}

/** Why Look after did not (or would not) refresh this page now, in words: the engine's RST.lookAfterMay reason or the server's verdict code; '' for none. */
export function lookAfterWhyText(why: string): string {
  switch (String(why || '')) {
    case 'act':
      return 'The fall is large and lasting and other pages moved above yours, so Look after plans a refresh of the page.';
    case 'decided':
      return 'You already chose what to do about this fall, so Look after leaves it.';
    case 'not_sure':
      return 'We only refresh by ourselves when we are sure what our checks show. That is not clear for this fall, so we ask you.';
    case 'not_competitor':
      return 'We only refresh by ourselves when other pages moved above yours. That is not what our checks show for this fall, so we ask you.';
    case 'thin':
      return 'Google shows this search too rarely for us to refresh the page by ourselves, so we ask you instead.';
    case 'held':
      return 'We are still checking this fall before anything is done.';
    case 'no_page':
      return 'We do not know which page of yours ranked for this search, so there is no page to refresh.';
    case 'month_cap':
      return 'This month\'s refreshes for this ladder are used.';
    case 'page_cap':
      return 'This page was refreshed twice by Look after in the last 6 months, so we ask you first.';
    case 'client_edit':
      return 'Someone changed this page on your website since we last wrote it. We never write over your own changes, so we ask you instead.';
    case 'unread':
      return 'We could not read everything we check first, so Look after waits and tries again later.';
    case 'killed':
      return 'Automatic refreshes are switched off on our side for now. We ask you instead.';
    case 'paused':
      return 'We refreshed the page twice and it did not come back, or we could not tell. Look after stopped and asks you first.';
    case 'not_fallen':
      return 'The main keyword has not fallen, so there is nothing to do.';
    case 'cause_not_sure':
      return 'We only refresh by ourselves when our checks show other pages moved above yours. That is not clear for this fall, so we ask you.';
    case 'google_thin':
      return 'Google shows this search too rarely for us to refresh the page by ourselves, so we ask you instead.';
    case 'not_large':
      return 'The fall is not large or long enough for a refresh by ourselves: the page must be out of the top 20 for 4 weeks, or no longer found.';
    case 'update':
      return 'Google is updating its results, or finished an update in the last days. We wait until rankings have settled after it.';
    case 'settle':
      return 'The page changed recently. We give Google time to read it first.';
    case 'incident':
      return 'Several of your searches fell together, so we ask you instead of refreshing one page.';
    case 'cap_month':
      return 'This month\'s refreshes for this ladder are used.';
    case 'cap_page':
      return 'This page was refreshed twice by Look after in the last 6 months, so we ask you first.';
    default:
      return '';
  }
}

/** The last planned refresh that did not run, in words ('' for none). */
export function lookAfterLastText(last: LookAfterEntry['last'], fmt: (iso: string) => string = (s) => s.slice(0, 10)): string {
  if (!last) return '';
  const when = last.at && Number.isFinite(Date.parse(last.at)) ? ` on ${fmt(last.at)}` : '';
  if (last.status === 'cancelled')
    return `The planned refresh was cancelled${when} because ${last.reason === 'rank_protect_off' ? 'rank protection was switched off' : last.reason === 'look_after_paused' ? 'Look after paused' : last.reason === 'look_after_cap' ? 'Look after was set to 0 refreshes a month' : 'Look after was switched off'}. Nothing on your page changed.`;
  if (last.status === 'skipped') return last.reason === 'client_decided' ? `The planned refresh was set aside${when} because a choice was made on the fall.` : `The planned refresh was skipped${when}.`;
  if (last.status === 'not_started') {
    if (last.reason === 'credits') return `The planned refresh did not start${when}: your company did not have enough credits. Nothing was charged.`;
    if (last.reason === 'confirm_needed') return `The planned refresh did not start${when}: the run has warnings a person must check first. Choose what to do on the fall.`;
    return `The planned refresh did not start${when}. Nothing was charged.`;
  }
  const why = lookAfterWhyText(last.reason);
  return `The planned refresh was not started${when}.${why ? ` ${why}` : ''}`;
}

/**
 * RP fix-app3 (REVIEW_SEO M8): Look after acts only on a main keyword Google shows often enough in its market to judge a fall from its own
 * figures. For a ladder whose main keyword Google shows too rarely the panel says so instead of what Look after would do ('' otherwise).
 */
export function lookAfterThinText(head: Pick<RankStateView, 'keyword'> & Partial<Pick<RankStateView, 'googleThin'>> | null | undefined): string {
  if (!head || !head.googleThin) return '';
  return `Google shows "${head.keyword}" to too few people in your market for Look after to act on it by itself. Look after does not refresh this page on its own: if it falls, we ask you what to do.`;
}

/** "Look after plans to refresh /path on 18 Dec." */
export function plannedRefreshText(p: { dueAt: string; url?: string }, fmt: (iso: string) => string = (s) => s.slice(0, 10)): string {
  const when = p.dueAt && Number.isFinite(Date.parse(p.dueAt)) ? ` on ${fmt(p.dueAt)}` : ' soon';
  return `Look after plans to refresh ${p.url ? pathOf(p.url) : 'this page'}${when}. We keep a copy of the page first. You can skip it until then.`;
}

/** One refresh Look after planned and has not started, as the Pipeline's Coming up lists it (C7.3, review M8). */
export interface PlannedRefreshItem {
  id: string;
  dueAt: string;
  keyword: string;
  url: string;
  ladderId: string;
}

/** The refreshes Look after planned, soonest first; none unless rank protection is on for the website (off and the trial show nothing). */
export function plannedRefreshesOf(d: Pick<RankStatesResponse, 'mode' | 'lookAfter'> | null | undefined): PlannedRefreshItem[] {
  if (!d || d.mode !== 'on') return [];
  return (d.lookAfter ?? [])
    .filter((e) => e.planned && e.planned.id)
    .map((e) => ({ id: e.planned!.id, dueAt: e.planned!.dueAt, keyword: e.planned!.keyword, url: e.planned!.url, ladderId: e.ladderId }))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.keyword.localeCompare(b.keyword));
}

/** "Starts Mon 21 Dec, 10:00 unless you skip it." (`fmt` formats the moment in the website's time zone); "Starts shortly" once it is due. */
export function plannedStartText(p: Pick<PlannedRefreshItem, 'dueAt'>, fmt: (iso: string) => string, now = Date.now()): string {
  const t = Date.parse(p.dueAt);
  if (!Number.isFinite(t)) return 'Starts soon unless you skip it. We keep a copy of the page first.';
  return t <= now ? 'Starts shortly. We keep a copy of the page first.' : `Starts ${fmt(p.dueAt)} unless you skip it. We keep a copy of the page first.`;
}

export type LookAfterOffer =
  /** the switch is shown (on, or offered because the main keyword earned its place) */
  | { kind: 'switch'; on: boolean; cap: number; paused: boolean }
  /** the switch is not offered yet: the reason in words */
  | { kind: 'reason'; text: string }
  /** nothing to show (rank protection is not on, or the ladder has no main keyword state) */
  | { kind: 'none' };

/**
 * Whether the ladder page shows the Look-after switch (C7.1): rank protection on, a state for the main keyword, and either Look after already
 * on / paused, or the main keyword earned a top-10 place (the engine's `earned` and a baseline of 10 or better, the server's own rule).
 */
export function lookAfterOffer(o: { mode: RankProtectMode | null | undefined; head: Pick<RankStateView, 'earned' | 'baseline'> | null; entry: LookAfterEntry | null | undefined }): LookAfterOffer {
  if (o.mode !== 'on' || !o.head) return { kind: 'none' };
  const cap = o.entry?.cap ?? RANK_LIMITS.lookAfterCapDefault;
  if (o.entry?.on || o.entry?.paused) return { kind: 'switch', on: !!o.entry.on, cap, paused: !!o.entry.paused && !o.entry.on };
  const b = o.head.baseline;
  if (o.head.earned && b != null && b > 0 && b <= 10) return { kind: 'switch', on: false, cap, paused: false };
  return { kind: 'reason', text: NOT_EARNED_TEXT };
}

/** The ladder's main keyword among its searches: rung 4 (the main page), else the search of the head keyword (as the server's rankHeadRowOf). */
export function headStateOf(states: readonly RankStateView[] | null | undefined, ladderId: string, head: string): RankStateView | null {
  const mine = (states ?? []).filter((s) => s.ladderId === ladderId);
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return mine.find((s) => s.rung === 4) ?? mine.find((s) => norm(s.keyword) === norm(head)) ?? null;
}

// ---------- "What we did" ----------

export interface WhatWeDid {
  who: 'you' | 'look_after';
  /** one sentence: who chose what, and when it applies */
  text: string;
  at: string;
  requestId: string;
  credits: number | null;
}

const CHOICE_DONE: Record<RankChoice, string> = {
  leave: 'left it for now',
  refresh: 'started a refresh of the page',
  replan: 'chose to plan it again',
  stop: 'stopped working on this search',
  snooze: 'asked to be reminded',
  remind: 'asked to be reminded',
};

/** The decision of the current fall as one line: "You left it for now on 12 Dec." / "Look after started a refresh of the page on 3 Jan." */
export function whatWeDidOf(v: Pick<RankStateView, 'decision'>, fmt: (iso: string) => string = (s) => s.slice(0, 10)): WhatWeDid | null {
  const d = v.decision;
  if (!d || !d.choice) return null;
  const choice = d.choice as RankChoice;
  const who = d.by === 'look_after' ? 'look_after' : 'you';
  const verb = CHOICE_DONE[choice] ?? 'made a choice';
  const when = d.at && Number.isFinite(Date.parse(d.at)) ? ` on ${fmt(d.at)}` : '';
  const until = (choice === 'snooze' || choice === 'remind') && d.until && Number.isFinite(Date.parse(d.until)) ? ` We ask again on ${fmt(d.until)}.` : '';
  return { who, text: `${who === 'look_after' ? 'Look after' : 'You'} ${verb}${when}.${until}`, at: d.at, requestId: d.requestId, credits: d.credits };
}

// ---------- the card's title, the "How we know" lines and the search's log ----------

const pos = (n: number | null | undefined) => (n != null && n > 0 ? Math.round(n) : null);

/** `"erp uae" fell from about #4 to about #18`, or no longer found (never "gone": absence cannot be proved). */
export function fallTitleOf(v: Pick<RankStateView, 'keyword' | 'baseline' | 'sitePosition' | 'state'>): string {
  const b = pos(v.baseline);
  const now = pos(v.sitePosition);
  if (String(v.state).toLowerCase() === 'lost' || !now) return b ? `"${v.keyword}" is no longer found on Google (it was about #${b})` : `"${v.keyword}" is no longer found on Google`;
  return b ? `"${v.keyword}" fell from about #${b} to about #${now}` : `"${v.keyword}" fell to about #${now}`;
}

/**
 * The hold sentence "How we know" shows for a search (REVIEW_VERIFY M-2): a slipping or lost search is a confirmed fall with its choices, so a
 * reason that says the fall is not confirmed, or not a fall (the engine can keep `thin` on a fallen row), is never shown on it; the reasons
 * that still hold for a fall (an update, a refresh that waits, the reminder, another page of yours) are. Any other state: holdReasonText.
 */
export function holdLineOf(v: Pick<RankStateView, 'state' | 'holdReason'> & Partial<Pick<RankStateView, 'update' | 'cause' | 'refreshWait'>>, fmt: (iso: string) => string = (s) => s.slice(0, 10), now = Date.now()): string {
  const state = String(v.state || '').toLowerCase();
  const fell = state === 'slipping' || state === 'lost';
  // RP fix-app4: "rolling out" only while the update runs; after Google's end date, that rankings are settling (with the day we look again)
  if (String(v.holdReason || '') === 'update') return rankUpdateHoldWords(v, fell, fmt, now);
  if (!fell) return holdReasonText(v.holdReason);
  switch (String(v.holdReason || '')) {
    case 'refresh_waiting':
    case 'leave_reminder':
    case 'displaced':
      return holdReasonText(v.holdReason);
    default:
      return '';
  }
}

/** Why a search has no card this week, or what its line means (the engine's hold reason), in words; '' for none. */
export function holdReasonText(reason: string): string {
  switch (String(reason || '')) {
    case 'thin':
      return 'Google shows this search too rarely to confirm a fall yet, so we keep watching.';
    case 'update':
      return 'A Google update is rolling out. We wait for it to end before we call it a fall.';
    case 'top3_grace':
    case 'line_only':
      return 'A small move for its position. We keep watching it.';
    case 'our_check_disagrees':
      return 'Our check and Google\'s own figures do not agree, so we follow Google\'s figures and check our reading again.';
    case 'demand_down':
      return 'Fewer people searched for it lately. Its position held.';
    case 'displaced':
      return 'Google shows another page of yours for this search.';
    case 'lost_unsure':
      return 'Our checks did not find it, but Google still shows it now and then, so we are not sure yet.';
    case 'settled_lower':
      return 'It settled a little lower and holds there.';
    case 'refresh_waiting':
      return 'A refresh waits until the page has settled.';
    case 'leave_reminder':
      return 'You chose to leave it 8 weeks ago and it is still down.';
    // RP fix-app2 (REVIEW_SEO H5 / M1): the engine's three newer reasons
    case 'organic_held':
      return 'Google\'s own figures for this search went down, but our checks still find your page where it ranked. Its place in the results held, so this is not a fall. We keep watching.';
    case 'ai_answer':
      return 'Google\'s own figures for this search went down, but our checks still find your page where it ranked. Google also shows an AI Overview for this search now, which can change how often people see the results below it. Its place held, so this is not a fall. We keep watching.';
    case 'drifting':
      return 'It moved a few places lower than where it held, not far enough to call a fall. We keep watching.';
    default:
      return '';
  }
}

/** Where "Where it ranked before" comes from, in words: the engine's baseline source ('' when it did not say). */
export function baselineSourceText(src: string): string {
  switch (String(src || '').toLowerCase()) {
    case 'gsc':
      return 'Google\'s own figures';
    case 'tracker':
    case 'readings':
      return 'our checks';
    case 'seeded':
      return 'our earlier checks, which Google\'s own figures agree with';
    default:
      return '';
  }
}

export interface HowWeKnowLine {
  label: string;
  value: string;
}

/** The figures behind the chip: Google's own (position, impressions, days, the 2 weeks before), where it ranked before, our latest check. */
export function howWeKnowLines(v: Pick<RankStateView, 'google' | 'baseline' | 'sitePosition' | 'stateSince'> & Partial<Pick<RankStateView, 'baselineSrc'>>, fmt: (iso: string) => string = (s) => s.slice(0, 10)): HowWeKnowLine[] {
  const out: HowWeKnowLine[] = [];
  const g = v.google ?? { position: null, impressions: null, days: null, prevPosition: null, prevImpressions: null };
  const n = (x: number | null | undefined) => (x != null ? Math.round(x).toLocaleString('en-US') : null);
  if (pos(g.position) || g.impressions != null)
    out.push({
      label: 'Google, last 2 weeks',
      value: [pos(g.position) ? `about #${pos(g.position)}` : 'no position', g.impressions != null ? `${n(g.impressions)} ${g.impressions === 1 ? 'impression' : 'impressions'}` : '', g.days != null ? `on ${g.days} ${g.days === 1 ? 'day' : 'days'}` : ''].filter(Boolean).join(', '),
    });
  if (pos(g.prevPosition) || g.prevImpressions != null)
    out.push({ label: 'Google, the 2 weeks before', value: [pos(g.prevPosition) ? `about #${pos(g.prevPosition)}` : 'no position', g.prevImpressions != null ? `${n(g.prevImpressions)} ${g.prevImpressions === 1 ? 'impression' : 'impressions'}` : ''].filter(Boolean).join(', ') });
  // RP fix-app2: and where that figure comes from (the engine's baseline_src)
  const from = baselineSourceText(v.baselineSrc ?? '');
  if (pos(v.baseline)) out.push({ label: 'Where it ranked before', value: `about #${pos(v.baseline)}${from ? `, from ${from}` : ''}` });
  if (v.sitePosition != null) out.push({ label: 'Our latest check', value: pos(v.sitePosition) ? `#${pos(v.sitePosition)}` : 'not found in the top 50' });
  if (v.stateSince && Number.isFinite(Date.parse(v.stateSince))) out.push({ label: 'In this state since', value: fmt(v.stateSince) });
  return out;
}

const chipWord = (state: unknown) => (RANK_CHIPS[String(state || '').toLowerCase()] ?? RANK_CHIPS.holding!).label;
const CHOICE_SHORT: Record<string, string> = {
  leave: 'leave it for now',
  refresh: 'refresh the page',
  replan: 'plan it again',
  stop: 'stop working on this search',
  snooze: 'remind me in 2 weeks',
  remind: 'remind me on a date',
};

/** One event of the search's log (the engine's events, newest first) in words; '' for an event the client has no use for. */
export function rankEventText(e: unknown): string {
  if (!e || typeof e !== 'object') return '';
  const x = e as Record<string, unknown>;
  switch (String(x.kind ?? '')) {
    case 'state':
      return `Now ${chipWord(x.to)} (was ${chipWord(x.from)}).`;
    case 'episode_open':
      return x.why === 'further_fall' ? 'It fell further after you chose to leave it, so we ask again.' : x.why === 'not_back' ? 'It did not come back after the refresh, so we ask again.' : x.why === 'watch' ? 'One check found it lower. We started watching it.' : 'A fall was confirmed.';
    case 'episode_close':
      return `Back to ${chipWord(x.to)}. We stopped watching the fall.`;
    case 'decision':
      return `${x.by === 'look_after' ? 'Look after' : 'You'} chose: ${CHOICE_SHORT[String(x.choice)] ?? 'a choice'}.`;
    case 'outcome':
      return x.outcome === 'back_up' ? 'Back within the range it held after the refresh.' : x.outcome === 'not_back' ? 'Not back after the refresh.' : x.outcome === 'cant_tell' ? 'After the refresh we cannot tell yet whether it came back.' : '';
    case 'reopened':
      return 'It fell further, so we ask again.';
    case 'leave_reminder':
      return 'Still down 8 weeks after you chose to leave it.';
    default:
      return '';
  }
}

/** The search's log as dated lines, newest first, at most `max`. */
export function rankLogOf(v: Pick<RankStateView, 'events'>, max = 6): { at: string; text: string }[] {
  return (v.events ?? [])
    .map((e) => ({ at: String((e as Record<string, unknown> | null)?.at ?? ''), text: rankEventText(e) }))
    .filter((l) => l.text)
    .slice(0, max);
}
