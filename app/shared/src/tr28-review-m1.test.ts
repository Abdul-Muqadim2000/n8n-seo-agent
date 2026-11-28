import { describe, expect, it } from 'vitest';
import { deriveSiteTasks, type SiteTaskInputs } from './site-tasks';
import { COPY, mergePairD, ORIG } from './__fixtures__/tr28-f-redirects';

// TR28 independent review M1: the redirect plan refused the Pipeline's merge step (redirect the -2 copy to the original) when a reading
// said the website already redirects the original to the copy, and the step simply disappeared: the client kept two competing pages and
// was told nothing. The merge step is the plan's first authority: the pair stays, with the website's reverse redirect to remove first.
// Two pieces of OUR advice that would loop with each other are still never both given (F's H17 tests).

const base: SiteTaskInputs = { domain: 'client-d.example', indexnow: null, access: null, reclaim: null };

describe('TR28 review M1: a merge step that loops only with a redirect the website serves is kept, with that redirect to remove first', () => {
  it('the step is asked, and its first line is to remove the reverse redirect', () => {
    const t = deriveSiteTasks({ ...base, merges: { pairs: [mergePairD] }, served: [{ from: ORIG, to: COPY }] }, []).find((x) => x.kind === 'index_merge');
    expect(t).toBeTruthy();
    expect(t!.pairs?.map((p) => [p.from, p.to])).toEqual([[COPY, ORIG]]);
    const labels = (t!.values ?? []).map((v) => v.label);
    expect(labels[0]).toMatch(/^First remove the redirect from \/.*ai-app-development-companies to$/);
    expect(t!.values?.[0]?.value).toBe(COPY);
    expect(labels[1]).toMatch(/^Redirect \/.*ai-app-development-companies-2 to$/);
  });
  it('with no reverse redirect the step reads as before (no extra line)', () => {
    const t = deriveSiteTasks({ ...base, merges: { pairs: [mergePairD] } }, []).find((x) => x.kind === 'index_merge');
    expect((t!.values ?? []).some((v) => /First remove/.test(v.label))).toBe(false);
  });
});
