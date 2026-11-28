import { afterEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { TooltipProvider } from '@/components/ui/overlay';
import { Delta } from '@/components/ui/misc';
import { ChangeVerdict, METHOD_LABEL, PositionChange, RateWithMethod, changeWords, positionWords } from '@/components/insight/verdict';
import { aiHeadline, aiNamedHint } from '@/pages/site/_components/ai-compare';
import { aiCompareInterim } from '@seo/shared';
import { renderReport, report, text } from './renderReport';

// UX review 2026-11-28, UX-4 (plain verdicts, method behind an info tip) and UX-28 (colour means status).

const tip = (n: ReactNode) => <TooltipProvider>{n}</TooltipProvider>;
const html = (n: ReactNode) => renderToString(tip(n));
const visible = (h: string) => text(h.replace(/<!-- -->/g, ''));

/** the simplify flag off for one test: a per-browser override, as support would set it */
function simplifyOff() {
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: () => '{"simplify":false}' } };
}
afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe('ChangeVerdict', () => {
  it('up and good: green, in words, same digits', () => {
    const h = html(<ChangeVerdict value={22.4} />);
    expect(visible(h)).toContain('Up 22.4%');
    expect(h).toContain('text-good-text');
    expect(h).not.toContain('+22.4');
  });
  it('up and bad (up is not good): red', () => {
    const h = html(<ChangeVerdict value={22.4} upIsGood={false} />);
    expect(visible(h)).toContain('Up 22.4%');
    expect(h).toContain('text-critical-text');
  });
  it('down: "Down 3.1%" with the screen digits (2 digits, points)', () => {
    expect(visible(html(<ChangeVerdict value={-3.1} />))).toContain('Down 3.1%');
    expect(visible(html(<ChangeVerdict value={-0.25} suffix=" pts" digits={2} />))).toContain('Down 0.25 pts');
  });
  it('within noise: grey "No real change", no good / bad colour, the method tip is a named button', () => {
    const h = html(<ChangeVerdict value={0.4} suffix=" pts" test="noise" method="95% range 1% to 13%" />);
    expect(visible(h)).toContain('No real change');
    expect(h).not.toContain('text-good-text');
    expect(h).not.toContain('text-critical-text');
    expect(h).toContain(`aria-label="${METHOD_LABEL}"`);
    expect(h).toContain('<button');
  });
  it('not tested: grey, in words, says so', () => {
    const h = html(<ChangeVerdict value={1.2} suffix=" pts" test="untested" />);
    expect(visible(h)).toContain('Up 1.2 pts');
    expect(visible(h)).toContain('not tested');
    expect(h).not.toContain('text-good-text');
  });
  it('no method: no tip button', () => {
    expect(html(<ChangeVerdict value={5} />)).not.toContain(METHOD_LABEL);
  });
  it('simplify off: the previous Delta, exactly', () => {
    simplifyOff();
    expect(html(<ChangeVerdict value={0.4} suffix=" pts" test="noise" legacyLabel="within noise" />)).toBe(html(<Delta value={0.4} suffix=" pts" neutral label="within noise" />));
    expect(html(<ChangeVerdict value={22.4} />)).toBe(html(<Delta value={22.4} />));
  });
  it('the words helpers keep the digits', () => {
    expect(changeWords(22.4)).toBe('Up 22.4%');
    expect(changeWords(-3.1)).toBe('Down 3.1%');
    expect(changeWords(0.01)).toBe('No change');
    expect(changeWords(-12, 0, '')).toBe('Down 12');
  });
});

describe('Delta stays as it was unless `words` is asked for', () => {
  it('default: sign and number', () => {
    expect(visible(html(<Delta value={-3.1} />))).toContain('-3.1%');
    expect(visible(html(<Delta value={22.4} />))).toContain('+22.4%');
  });
  it('words: direction in words', () => {
    expect(visible(html(<Delta value={-3.1} words />))).toContain('Down 3.1%');
  });
});

describe('PositionChange: a smaller position number is a better rank', () => {
  it('from 5 to 6.4 is "Moved down 1.4 places" (red)', () => {
    const prev = 5;
    const cur = 6.4;
    const h = html(<PositionChange placesUp={prev - cur} />);
    expect(visible(h)).toContain('Moved down 1.4 places');
    expect(h).toContain('text-critical-text');
  });
  it('from 6.4 to 5 is "Moved up 1.4 places" (green)', () => {
    const h = html(<PositionChange placesUp={6.4 - 5} />);
    expect(visible(h)).toContain('Moved up 1.4 places');
    expect(h).toContain('text-good-text');
  });
  it('no move, and no reading', () => {
    expect(positionWords(0.02)).toBe('No change');
    expect(visible(html(<PositionChange placesUp={null} />))).toContain('-');
  });
  it('simplify off: the previous "+1.4" / "-1.4"', () => {
    simplifyOff();
    expect(visible(html(<PositionChange placesUp={-1.4} />))).toContain('-1.4');
  });
});

describe('AI visibility: the verdict leads, the 95% range is one step away', () => {
  const side = (rate: number, at: string) => ({ runId: at, checkedAt: at, prompts: 50, samples: 400, mentionRate: rate, citationRate: 2, shareOfVoice: 5, visibilityScore: 10, avgRank: 2, engines: ['chatgpt'], questionIds: ['a', 'b'] });
  it('the hero headline and the Named hint', () => {
    const noise = aiCompareInterim(side(4.4, '2026-10-19T07:00:00Z'), side(4, '2026-10-12T07:00:00Z'));
    expect(aiHeadline(4.4, noise)).toBe("You're named in 4.4% of AI answers. No real change.");
    const h = aiNamedHint({ ciNamed: [1.3, 13.4], mentionLo: null, mentionHi: null, samples: 400, answers: 400, prompts: 50 }, 'this run');
    expect(h.hint).toBe('of 400 answers to 50 questions');
    expect(h.hint).not.toContain('95%');
    expect(h.method).toBe('95% range 1% to 13% · 400 answers, this run');
  });
  it('simplify off: the headline as before', () => {
    simplifyOff();
    const noise = aiCompareInterim(side(4.4, '2026-10-19T07:00:00Z'), side(4, '2026-10-12T07:00:00Z'));
    expect(aiHeadline(4.4, noise)).toBe("You're named in 4.4% of AI answers, no real change");
  });
  // enable with ux-review-deferred/stats.patch
  it.skip('the AI visibility report: "No real change", no range in the visible card, a tip to reach it', () => {
    const r = report('ai_visibility', {
      metrics: { mention_rate: 4.4, mention_ci: [1.3, 13.4], samples: 90, answered: 90, mentioned: 4, citation_rate: 2, share_of_voice: 5, delta: { mention_rate: 0.4, significant: false } },
      questions: [], engines: {},
    });
    const h = renderReport(r);
    const t = visible(h);
    expect(t).toContain('No real change');
    expect(t).toContain('4 of 90 answers');
    expect(t).not.toContain('95% range');
    expect(h).toContain('aria-label="About named in ai answers"');
    expect(h).toContain(`aria-label="${METHOD_LABEL}"`);
  });
  it('RateWithMethod: plain rate plus a tip; simplify off: the range inline', () => {
    const on = html(<RateWithMethod rate="4.4%" inline=" (95% range 1% to 13%)" method="95% range 1% to 13%" />);
    expect(visible(on)).not.toContain('95%');
    expect(on).toContain(METHOD_LABEL);
    simplifyOff();
    expect(visible(html(<RateWithMethod rate="4.4%" inline=" (95% range 1% to 13%)" method="x" />))).toContain('4.4% (95% range 1% to 13%)');
  });
});
