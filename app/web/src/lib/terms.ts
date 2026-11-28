// UX-11: where the product's terms live, for an owner decision (UX_REVIEW_TRIAGE.md "Decisions"). NOTHING is renamed in the UI yet and
// this map is not wired in: once the owner picks, switch `active` for a term (one line) and replace literals with `term(...)` as pages
// are touched. `current` is today's wording, `proposed` the review's suggestion.
export interface TermDef {
  singular: string;
  plural: string;
  proposed: { singular: string; plural: string };
  /** which of the two the UI uses; 'current' until the owner decides */
  active: 'current' | 'proposed';
}

export const TERMS = {
  ladder: { singular: 'keyword ladder', plural: 'keyword ladders', proposed: { singular: 'topic plan', plural: 'topic plans' }, active: 'current' },
  rung: { singular: 'rung', plural: 'rungs', proposed: { singular: 'step', plural: 'steps' }, active: 'current' },
  recommendation: { singular: 'recommendation', plural: 'recommendations', proposed: { singular: 'task', plural: 'tasks' }, active: 'current' },
  cycle: { singular: 'cycle', plural: 'cycles', proposed: { singular: 'week', plural: 'weeks' }, active: 'current' },
  pileUp: { singular: 'pile-up guard', plural: 'pile-up guards', proposed: { singular: 'weekly pages paused', plural: 'weekly pages paused' }, active: 'current' },
  cadence: { singular: 'content cadence', plural: 'content cadences', proposed: { singular: 'weekly pages', plural: 'weekly pages' }, active: 'current' },
  strikingDistance: { singular: 'striking distance', plural: 'striking distance', proposed: { singular: 'close to page 1', plural: 'close to page 1' }, active: 'current' },
  shareOfVoice: { singular: 'share of voice', plural: 'share of voice', proposed: { singular: 'how often you are named', plural: 'how often you are named' }, active: 'current' },
  eeat: { singular: 'E-E-A-T', plural: 'E-E-A-T', proposed: { singular: 'trust signals', plural: 'trust signals' }, active: 'current' },
} as const satisfies Record<string, TermDef>;

export type TermKey = keyof typeof TERMS;

/** The label for a term: `term('ladder')` = "keyword ladder"; `{ plural: true, capital: true }` = "Keyword ladders". */
export function term(key: TermKey, opts: { plural?: boolean; capital?: boolean } = {}): string {
  const t: TermDef = TERMS[key];
  const set = t.active === 'proposed' ? t.proposed : t;
  const w = opts.plural ? set.plural : set.singular;
  return opts.capital ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}
