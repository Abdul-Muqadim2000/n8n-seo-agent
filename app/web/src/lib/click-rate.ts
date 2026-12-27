import {
  approveSnippetSchema,
  checkSnippet,
  CLICK_RATE,
  compactNumber,
  issueField,
  partsMissing,
  titleWidth,
  titleWord,
  type ClickCause,
  type ClicksAnswer,
  type ClickPage,
  type ClickRateMode,
  type ClicksData,
  type Snippet,
  type SnippetChangeView,
  type SnippetIssue,
  type SnippetStatus,
  type TestVerdict,
} from '@seo/shared';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md W): the words and the small rules of the "Clicks to win" tab. Pure, so every sentence a
// client reads is tested without a browser. Two rules hold everywhere: an estimate always says it is one, and a result says what happened
// after a change, never that the change caused it.

/** The tab exists only when the website is on, or in trial for a platform admin. Everyone else keeps the page as it was. */
export function visibleClicks(d: ClicksAnswer | null | undefined, platformAdmin: boolean): ClicksData | null {
  if (!d || d.mode === 'off' || !('pages' in d)) return null;
  return d.mode === 'on' || platformAdmin ? d : null;
}

export const CLICK_MODE_LABELS: Record<ClickRateMode, string> = { off: 'Off', shadow: 'Trial', on: 'On' };

/** One request at a time: a second call while the first is still running is dropped (a double click lands before the button is disabled). */
export function oneAtATime<A extends unknown[]>(run: (...a: A) => Promise<unknown>): (...a: A) => Promise<void> {
  let busy = false;
  return async (...a) => {
    if (busy) return;
    busy = true;
    try {
      await run(...a);
    } finally {
      busy = false;
    }
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${compactNumber(n)} ${n === 1 ? one : many}`;
/** 0.24 -> "+24%", -0.3 -> "-30%" */
export const signedPct = (x: number): string => {
  const v = Math.round(x * 100);
  return `${v > 0 ? '+' : ''}${v}%`;
};
const share = (x: number) => `${Math.round(x * 100)}%`;

// ---------- why clicks moved ----------

const HOW: Record<'shown' | 'place' | 'clicked' | 'unnamed', { up: string; down: string }> = {
  shown: { up: 'Google showed your pages more often', down: 'Google showed your pages less often' },
  place: { up: 'your pages were shown higher on the results page', down: 'your pages were shown lower on the results page' },
  clicked: { up: 'people clicked your pages more often at the same places', down: 'people clicked your pages less often at the same places' },
  unnamed: { up: 'searches that Google does not name brought more', down: 'searches that Google does not name brought fewer' },
};

/** The one plain answer at the top: did clicks move, and mainly why. */
export function clicksAnswer(d: Pick<ClicksData, 'change'>): { title: string; detail: string } {
  const c = d.change;
  if (!c) return { title: 'There is no earlier period to compare with yet', detail: 'The next reading shows whether your clicks moved, and why.' };
  const { prev, cur } = c.clicks;
  if (!prev && !cur) return { title: 'Google sent no clicks in either period', detail: `Your pages were shown ${plural(c.impressions.cur, 'time')} in the last period. Without clicks there is no change to explain.` };
  if (!prev) return { title: `Your first clicks from Google: ${compactNumber(cur)}`, detail: 'There were none in the period before, so there is nothing to compare them with.' };
  if (!cur) return { title: `No clicks from Google, after ${compactNumber(prev)} in the period before`, detail: 'With no clicks in the last period we cannot say which part of the change came from where.' };
  const rate = c.mixOnly ? ' The click rate fell only because showings grew faster than clicks: no clicks were lost.' : '';
  const main = c.main;
  if (main === 'unclear') return { title: `Clicks ${cur > prev ? 'rose' : 'fell'} from ${compactNumber(prev)} to ${compactNumber(cur)}`, detail: 'Google names too few of the searches behind them to say why.' };
  if (main === 'steady' || main === 'no_clicks')
    return { title: `Clicks held steady: ${compactNumber(prev)}, then ${compactNumber(cur)}`, detail: `A difference this small can be chance.${rate}` };
  const up = cur > prev;
  return {
    title: `Clicks ${up ? 'rose' : 'fell'} from ${compactNumber(prev)} to ${compactNumber(cur)}, mainly because ${HOW[main][up ? 'up' : 'down']}`,
    detail: rate.trim() || 'We compared how often your pages were shown, how high, and how often people clicked.',
  };
}

/** What a reader must know about the figures: page 3 and deeper, and the clicks Google does not name. */
export function clicksNotes(d: Pick<ClicksData, 'deepShare' | 'hiddenShare'>): string[] {
  const out: string[] = [];
  if (d.deepShare != null && d.deepShare > 0.5)
    out.push(`${share(d.deepShare)} of the times Google showed your pages were on page 3 or deeper. Few people look that far, so more showings there do not bring clicks. A higher place does.`);
  if (d.hiddenShare != null && Math.round(d.hiddenShare * 100) > 0)
    out.push(`Google does not say which search brought ${share(d.hiddenShare)} of your clicks. Those clicks are in the totals, but no search below can show them.`);
  return out;
}

/** The three parts of the change, in clicks: modelled, so the screen labels them as estimates. */
export function changeParts(d: Pick<ClicksData, 'change'>): { label: string; clicks: string }[] {
  const p = d.change?.parts;
  if (!p) return [];
  const s = (x: number) => (Math.round(x) === 0 ? 'about 0' : `about ${Math.round(x) > 0 ? '+' : ''}${Math.round(x)}`);
  return [
    { label: 'How often your pages were shown', clicks: s(p.shown) },
    { label: 'How high they were shown', clicks: s(p.place) },
    { label: 'How often people clicked at the same places', clicks: s(p.clicked) },
    ...(Math.round(p.unnamed) ? [{ label: 'Searches that Google does not name', clicks: s(p.unnamed) }] : []),
  ];
}

// ---------- the list ----------

/** "about 12": a modelled figure, never shown without the word estimate beside it */
export const estimated = (n: number): string => (n <= 0 ? 'none' : n < 1 ? 'fewer than 1' : `about ${compactNumber(Math.round(n))}`);

const partNames = (parts: readonly ('description' | 'h1')[]) => parts.map((m) => (m === 'h1' ? 'main heading' : 'description')).join(' and ');

/** What to do about this page, in one sentence. */
export function rowSentence(p: Pick<ClickPage, 'kind' | 'mainSearch' | 'position' | 'change'> & Partial<Pick<ClickPage, 'wentDown' | 'hold'>>): string {
  const back = !!p.change?.restoresId;
  const missing = partsMissing(p.change);
  if (p.kind === 'ranking') return `Move this page higher${p.mainSearch ? ` for "${p.mainSearch}"` : ''}: people rarely get as far as place ${Math.round(p.position)}`;
  switch (p.change?.status) {
    case 'writing':
      return 'We are writing title and description options for this page';
    case 'proposed':
      return back ? 'Approve the earlier title and description, then put them back on your website' : 'Choose a new title and description for this page';
    case 'approved':
      return back ? 'Put the earlier title and description back on your website' : 'Put the approved title and description on your website';
    case 'live':
    case 'testing':
      if (missing.length) return `The ${titleWord(p.change)} is on the page. Add the approved ${partNames(missing)} too`;
      return `Nothing to do now: the ${back ? 'earlier text is back' : 'new text is'} on the page and we are measuring what happens`;
    default:
      if (p.wentDown && !p.hold) return 'Put the earlier title and description back: people clicked this page less after its last new title';
      return 'Give this page a title and description that more people click';
  }
}

export const STATUS_CHIP: Record<SnippetStatus, { label: string; tone: 'neutral' | 'accent' | 'good' | 'warning' | 'critical' } | null> = {
  writing: { label: 'Writing options', tone: 'accent' },
  proposed: { label: 'Waiting for your choice', tone: 'warning' },
  approved: { label: 'Waiting to go live', tone: 'warning' },
  live: { label: 'Live, waiting for Google', tone: 'accent' },
  testing: { label: 'Being measured', tone: 'accent' },
  failed: { label: 'Options not written', tone: 'critical' },
  done: null,
  dismissed: null,
};

/** what opens the row, in the words of what is behind it */
export function openLabel(p: Pick<ClickPage, 'kind' | 'change'> & Partial<Pick<ClickPage, 'wentDown' | 'hold'>>): string {
  if (p.kind === 'ranking') return 'See why, and what moves it up';
  switch (p.change?.status) {
    case 'writing':
      return 'See the progress';
    case 'proposed':
      return p.change.restoresId ? 'See the earlier text' : 'See the options';
    case 'approved':
      return 'See the text and the steps';
    case 'live':
    case 'testing':
      return 'See the text and when the result comes';
    default:
      return p.wentDown && !p.hold ? 'See why, and put it back' : 'See why, and get options';
  }
}
/** a row that waits for the person, or is working, starts open */
export const startsOpen = (p: Pick<ClickPage, 'change'>): boolean => ['writing', 'proposed', 'approved', 'failed'].includes(p.change?.status ?? '') || partsMissing(p.change).length > 0;

export const CAUSE_TEXT: Record<ClickCause, string> = {
  two_pages: 'Two of your pages show for this search, so they share its clicks. Decide which one should be found before you change the title.',
  other_brand: 'Many of the people searching this want another company, so a new title can win only some of them.',
  crowded: 'The results page is crowded: other boxes on it can take part of the clicks.',
  google_other_title: 'Google shows another title than the one on your page. That often happens when the title and the page do not say the same thing.',
  intent: 'The page may not give what people want from this search. If so, the page needs work, not only its title.',
  weak_text: 'The title or the description is missing, vague, or the same as on another page.',
  none: 'We looked and found no clear cause. A clearer title and description is the first thing to try.',
  not_checked: 'We have not read what else is on the results page yet, so the cause is not known.',
};

// ---------- the text of an option ----------

/** the part Google has room for, and the part it may cut (at a word) */
export function cutAt(text: string, fits: (s: string) => boolean): [shown: string, rest: string] {
  const t = text.trim();
  if (fits(t)) return [t, ''];
  let end = t.length;
  while (end > 0 && !fits(t.slice(0, end))) end--;
  const space = t.lastIndexOf(' ', end);
  const at = t[end] === ' ' ? end : space > 0 ? space : end;
  return [t.slice(0, at), t.slice(at)];
}
export type PreviewDevice = 'desktop' | 'phone';
export const cutTitle = (title: string, device: PreviewDevice) => cutAt(title, (s) => titleWidth(s) <= (device === 'phone' ? CLICK_RATE.title.mobilePx : CLICK_RATE.title.desktopPx));
export const cutDescription = (d: string) => cutAt(d, (s) => s.length <= CLICK_RATE.title.descriptionChars);

/** Where Google may cut, on a computer and on a phone. A note, never an error: Google sets no length. */
export function cutNotes(s: Pick<Snippet, 'title' | 'description'>): string[] {
  const [desk, deskRest] = cutTitle(s.title, 'desktop');
  const [phone, phoneRest] = cutTitle(s.title, 'phone');
  const out: string[] = [];
  if (deskRest && phoneRest && desk === phone) out.push(`On a computer and on a phone, Google may cut the title after "${desk}".`);
  else {
    if (deskRest) out.push(`On a computer, Google may cut the title after "${desk}".`);
    if (phoneRest) out.push(`On a phone, Google may cut the title after "${phone}".`);
  }
  if (cutDescription(s.description)[1]) out.push('Google may cut the end of the description.');
  return out;
}

export interface DraftCheck {
  /** stop the approval */
  errors: string[];
  /** worth a look, never stop it */
  warnings: string[];
  /** numbers and claims this screen cannot look up: the server reads the page and the business facts when the text is approved */
  onApprove: string[];
  /** the errors by field, so the field itself says it */
  fields: Partial<Record<keyof Snippet, string>>;
}

/**
 * The kit's checks while a person edits, against what the server stored with the options and uses again at the approval (`change.check`): both
 * say the same. Without it, the browser has only the earlier text and the options (which passed every check), so a number or a claim it does
 * not know is not called wrong here. The client's own earlier text, word for word, is only checked for being complete, as on the server.
 */
export function checkDraft(draft: Snippet, change: Pick<SnippetChangeView, 'before' | 'options'> & Partial<Pick<SnippetChangeView, 'check' | 'restoresId'>>, page: Pick<ClickPage, 'mainSearch' | 'searches'>): DraftCheck {
  const b = change.before;
  const known = change.check;
  const all: SnippetIssue[] = checkSnippet(draft, known ? { ...known, current: b } : {
    pageText: `${b.title} ${b.description} ${b.h1}`,
    facts: change.options.map((o) => `${o.title} ${o.description} ${o.h1}`).join(' '),
    current: b,
    brandNames: [],
    clickedSearches: page.searches.filter((s) => s.clicks > 0).sort((x, y) => y.clicks - x.clicks).map((s) => s.query),
    mainSearch: page.mainSearch,
    otherTitles: [],
  });
  const earlier = !!change.restoresId && change.options.some((o) => o.title === draft.title && o.description === draft.description && o.h1 === draft.h1);
  const issues = earlier ? all.filter((i) => i.level === 'warning' || i.code === 'empty' || i.code === 'markup') : all;
  const out: DraftCheck = { errors: [], warnings: [], onApprove: [], fields: {} };
  const mark = (i: SnippetIssue) => (out.fields[issueField(draft, i)] ??= i.detail);
  // an empty field is the one thing to say about it
  const empty = issues.filter((i) => i.code === 'empty');
  if (empty.length) {
    empty.forEach(mark);
    return { ...out, errors: empty.map((i) => i.detail) };
  }
  for (const i of issues) {
    if (!known && (i.code === 'number' || i.code === 'claim')) out.onApprove.push(`${/^".*?"/.exec(i.detail)?.[0] ?? 'This'} is new. When you approve, we look it up on the page and in your business facts, and refuse it if it is in neither.`);
    else if (i.code === 'long_title' || i.code === 'long_description') continue;   // cutNotes says where
    else {
      (i.level === 'error' ? out.errors : out.warnings).push(i.detail);
      if (i.level === 'error') mark(i);
    }
  }
  if (!issues.some((i) => i.code === 'markup')) {
    const parsed = approveSnippetSchema.safeParse(draft);
    if (!parsed.success) {
      const long = 'The text is too long: at most 200 characters for the title and the heading, 400 for the description.';
      out.errors.push(long);
      for (const i of parsed.error.issues) out.fields[i.path[0] as keyof Snippet] ??= long;
    }
  }
  return out;
}

/** a heading is part of the change only when it is not what the page has */
export const newHeading = (before: Snippet, s: Snippet): string => (s.h1.trim() && s.h1.trim() !== before.h1.trim() ? s.h1.trim() : '');

export const bothTexts = (s: Snippet) => `${s.title}\n\n${s.description}`;

/** The e-mail to the person who changes the website: the address and both texts, nothing to look up. */
export function developerMail(url: string, before: Snippet, s: Snippet): string {
  const h1 = newHeading(before, s);
  const body = [
    'Hello,',
    'Please change the title and the description of this page:',
    url,
    `Page title (the title tag):\n${s.title}`,
    `Meta description:\n${s.description}`,
    ...(h1 ? [`Main heading on the page (H1):\n${h1}`] : []),
    'Please keep the address and the rest of the page as they are, and tell me when it is live.',
  ].join('\n\n');
  return `mailto:?subject=${encodeURIComponent(`New title and description for ${url}`)}&body=${encodeURIComponent(body)}`;
}

/**
 * What the last read of the live page found; `when` is already written out. `atApproval`: the look that is part of approving, when the page
 * naturally still has its old text. `measuring`: the test runs, so nothing on the page should change any more.
 */
export function lastCheckText(c: NonNullable<SnippetChangeView['lastCheck']>, when: string, o: { atApproval?: boolean; measuring?: boolean; title?: string } = {}): { tone: 'good' | 'warning' | 'info'; text: string } {
  if (o.atApproval && c.found === 'old_text') return { tone: 'info', text: 'Your website still has the earlier text, as it should: nothing changes there until you put the new one on it.' };
  switch (c.found) {
    case 'new_text':
      if (c.missing?.length && o.measuring)
        return { tone: 'info', text: `We read the page on ${when} and found the ${o.title ?? 'new title'}, but not the approved ${partNames(c.missing)}. Google has read the page like this, so leave it as it is until the result is here.` };
      if (c.missing?.length)
        return { tone: 'warning', text: `We read the page on ${when} and found the ${o.title ?? 'new title'}, but not the approved ${partNames(c.missing)}. Add ${c.missing.length > 1 ? 'them' : 'it'} too, then check again.` };
      return { tone: 'good', text: `We read the page on ${when} and found the approved text.` };
    case 'old_text':
      return { tone: 'warning', text: `We read the page on ${when} and it still had the text from before. If you changed it, publish the page and empty your website's cache, then check again.` };
    case 'other_text':
      return { tone: 'warning', text: `We read the page on ${when} and found another title: "${c.title}". Copy the approved title exactly, then check again.` };
    default:
      return { tone: 'info', text: `We could not read the page on ${when}, so we cannot say which text is on it. Open the address in a private browser window: it must show the page without a login and must not lead to another address. We look again by ourselves tomorrow.` };
  }
}

// ---------- results ----------

/** Results that ask for something first (people clicked less, and the test was clean), then the newest. */
export const inOrder = (list: readonly SnippetChangeView[]): SnippetChangeView[] => {
  const down = (c: SnippetChangeView) => Number(c.result?.verdict === 'down' && !c.restoresId);
  return [...list].sort((a, b) => down(b) - down(a));
};

export const VERDICT: Record<TestVerdict, { label: string; tone: 'good' | 'serious' | 'neutral' }> = {
  up: { label: 'Up', tone: 'good' },
  down: { label: 'Down', tone: 'serious' },
  no_clear_change: { label: 'No clear change', tone: 'neutral' },
  not_enough_data: { label: 'Not enough data', tone: 'neutral' },
  not_tested: { label: 'Not tested', tone: 'neutral' },
};
type Measured = { verdict: TestVerdict; change: number | null; range: [number, number] | null; lacking?: 'clicks' | 'pages' | 'shown' };
const between = (r: [number, number]) => `between ${signedPct(r[0])} and ${signedPct(r[1])}`;

export const NOT_PROOF = 'This is what happened after the change. It does not prove that the new text caused it.';

/** What happened after one change, with its range. */
export function resultText(r: Measured): string {
  const { verdict, change, range } = r;
  if (verdict === 'not_tested') return 'When we last read the results page, Google did not show the new title, so there is nothing to compare.';
  if (verdict === 'not_enough_data' && r.lacking === 'shown') return 'Before or after the change, Google did not show this page at a place where a title can win clicks, so there is nothing to compare.';
  if (verdict === 'not_enough_data' && r.lacking === 'pages') return 'Too few of your other pages stayed unchanged in these weeks, so there is nothing to compare this page with.';
  if (verdict === 'not_enough_data') return `There were too few clicks to say.${range ? ` The real change could be anywhere ${between(range)}.` : ''}`;
  if (verdict === 'no_clear_change') return `Any change is small${range ? `: somewhere ${between(range)}` : ''}.`;
  const size = change == null ? '' : `${Math.abs(Math.round(change * 100))}% `;
  return `After the change, people clicked this page ${size}${verdict === 'up' ? 'more' : 'less'} often at the same places, compared with your pages that did not change${range ? ` (range: ${between(range)})` : ''}.`;
}

/** Every clean finished change of the website as one question. */
export function togetherText(t: Measured & { pages: number }): string {
  const n = `the ${t.pages} pages with a clean test`;
  if (t.verdict === 'up' || t.verdict === 'down')
    return `Taken together, ${n} were clicked ${t.change == null ? '' : `${Math.abs(Math.round(t.change * 100))}% `}${t.verdict === 'up' ? 'more' : 'less'} often after their changes${t.range ? ` (range: ${between(t.range)})` : ''}. This does not prove that the new texts caused it.`;
  if (t.verdict === 'no_clear_change') return `Taken together, ${n} show no clear change${t.range ? ` (range: ${between(t.range)})` : ''}.`;
  // enough clicks and still no answer: the pages did not go the same way, or the range is too wide
  if (t.range) return `Taken together, ${n} do not tell us yet whether the changes helped: the real change could be anywhere ${between(t.range)}.`;
  return `Taken together, ${n} do not have enough clicks yet to say whether the changes helped.`;
}

/** Showings no title can win: counted and explained, never called lost clicks. */
export function notWinnableRows(n: ClicksData['notWinnable']): { label: string; count: string; why: string }[] {
  return [
    { label: 'Requests that read like a brief to an AI assistant', count: compactNumber(n.prompts), why: 'Long searches that ask for a recommendation the way people ask an AI assistant. Some may still be people, so we count them here and do not judge a page by them.' },
    { label: 'Searches for another company', count: compactNumber(n.otherBrand), why: 'People typed the name of another company or website. They want that one.' },
    {
      label: "Inside Google's AI answers",
      count: n.aiAnswers == null ? 'Not reported' : compactNumber(n.aiAnswers),
      why: n.aiAnswers == null ? 'Google did not give this figure in the last reading.' : "Your page was a source inside Google's AI answer, where people often read the answer and do not click.",
    },
  ];
}
