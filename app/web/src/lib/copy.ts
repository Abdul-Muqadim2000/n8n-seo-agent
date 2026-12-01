// UX review 2026-11-28 (UX-6): user-facing strings rewritten for the copy rules (one short sentence, action first, plain words, no
// internal names, no em dash / curly quote / ellipsis character). Grouped by screen. Plain `as const` object, no i18n library.
import { closeToPageOneLine } from '@seo/shared';

export const COPY = {
  ki: {
    /** title of the banner while the last reading is less than a day old */
    partialTitle: "Some data couldn't load",
    /** the one-line note once the reading is older than a day (the data gap is still said) */
    partialCompact: (what: string): string => {
      const w = String(what);
      return `${w.charAt(0).toUpperCase()}${w.slice(1)} could not be read in the last run. Run it again to read the rest.`;
    },
    /** InfoTip on the score: the likely range */
    scoreRangeLabel: 'Likely range',
    scoreRangeTip: (low: number, high: number): string => `Likely range: ${low} to ${high}. The score can move a little as we read more.`,
  },
  reports: {
    /** LT-A4: the shared sentence (search-advice.ts closeToPageOneLine), the same words as the Recommendations card */
    strikingCount: (n: number): string => closeToPageOneLine(n),
  },
} as const;
