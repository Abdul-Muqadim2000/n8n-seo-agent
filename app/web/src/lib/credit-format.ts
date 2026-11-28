import { formatCredits } from '@seo/shared';
import { creditsLabel, quoteLabel, quoteCredits, toCredits } from './credits';

/**
 * One wording for a credit amount on a customer screen: "about 114 credits", "1 credit", "about 470 credits a month".
 * It only formats a number the screen already has (same rounding as `formatCredits`); it never computes a price.
 */
export type CreditCostOpts = {
  /** put "about" in front: estimates, forecasts and quotes */
  approx?: boolean;
  /** a period after the amount: 'month' -> "a month", 'morning' -> "a morning" */
  per?: 'month' | 'week' | 'day' | 'morning';
  /** drop the word "credits" (a number in a column that already says it) */
  unit?: boolean;
};

const wrap = (text: string, opts: CreditCostOpts): string => `${opts.approx ? 'about ' : ''}${text}${opts.per ? ` a ${opts.per}` : ''}`;

/** a number of credits the screen already has */
export function creditCost(credits: number | null | undefined, opts: CreditCostOpts = {}): string {
  return wrap(formatCredits(credits, { unit: opts.unit }), opts);
}

/** a cost figure (what the shared estimate returns) shown as the whole credits an analysis is quoted at */
export function quoteCost(cost: number | null | undefined, opts: CreditCostOpts = {}): string {
  return wrap(quoteLabel(cost), opts);
}

/** a cost figure that is a forecast / monthly figure / breakdown line (2-decimal credits, not a quote) */
export function forecastCost(cost: number | null | undefined, opts: CreditCostOpts = {}): string {
  return wrap(creditsLabel(cost), opts);
}

export { quoteCredits, toCredits };
