import { describe, expect, it } from 'vitest';
import { indexPageOf } from './indexing';
import { indexMovedAdviceOf, planAdvises, planRefusal, redirectPlan, servedRedirectsOf, withRedirectPlan } from './redirect-plan';
import { deriveSiteTasks, siteRedirectPlan, siteTaskPayload, type SiteTaskInputs } from './site-tasks';
import type { IndexPageRow } from './tables';
import { mergePairD, row112, row126 } from './__fixtures__/tr28-f-redirects';

// TR28-F H17: the one redirect plan of a website. Every piece of redirect advice (the Pipeline's merge step, the broken-page steps, Index
// coverage's "redirect this page to its improved version") passes it; advice that would loop is never given, chains are advised straight.
const D = 'client-d.example';
const u = (p: string) => `https://${D}${p}`;
const base: SiteTaskInputs = { domain: D, indexnow: null, access: null, reclaim: null };

describe('redirectPlan', () => {
  it('refuses the opposite pair of an earlier piece of advice (a loop), whatever the order it arrives in', () => {
    const p = redirectPlan([
      { from: u('/a'), to: u('/b-2'), source: 'index_moved' },
      { from: u('/b-2'), to: u('/a'), source: 'merge' },
    ]);
    expect(planAdvises(p, u('/b-2'), u('/a'))).toBe(true);
    expect(planRefusal(p, u('/a'), u('/b-2'))?.reason).toBe('loop');
  });
  it('refuses advice that loops through a redirect the website already serves (bare / www one page)', () => {
    const p = redirectPlan([{ from: u('/new'), to: u('/old'), source: 'merge' }], [{ from: `https://www.${D}/old/`, to: u('/new') }]);
    expect(planRefusal(p, u('/new'), u('/old'))).toMatchObject({ reason: 'loop', served: true });
  });
  it('refuses a longer cycle (a -> b, b -> c, c -> a)', () => {
    const p = redirectPlan([
      { from: u('/a'), to: u('/b'), source: 'merge' },
      { from: u('/b'), to: u('/c'), source: 'merge' },
      { from: u('/c'), to: u('/a'), source: 'reclaim' },
    ]);
    expect(p.advised.map((x) => x.from)).toEqual([u('/a'), u('/b')]);
    expect(planRefusal(p, u('/c'), u('/a'))?.reason).toBe('loop');
  });
  it('advises a chain straight to its end (never a redirect into an address that redirects)', () => {
    const p = redirectPlan([{ from: u('/broken'), to: u('/moved'), source: 'reclaim' }], [{ from: u('/moved'), to: u('/services/moved') }]);
    expect(p.advised[0]).toMatchObject({ from: u('/broken'), to: u('/services/moved'), via: u('/moved') });
    expect(planAdvises(p, u('/broken'), u('/moved'))).toBe(true);
  });
  it('one address, one target: the Pipeline step wins a conflict, the same advice twice is one', () => {
    const p = redirectPlan([
      { from: u('/x'), to: u('/z'), source: 'index_moved' },
      { from: u('/x'), to: u('/y'), source: 'merge' },
      { from: `https://www.${D}/x`, to: u('/y/'), source: 'reclaim' },
    ]);
    expect(p.advised).toHaveLength(1);
    expect(planRefusal(p, u('/x'), u('/z'))).toMatchObject({ reason: 'conflict', against: u('/y') });
    expect(redirectPlan([{ from: u('/x'), to: `https://www.${D}/x/`, source: 'merge' }]).refused[0].reason).toBe('self');
  });
  it('reads the redirects a website serves from Index coverage and the done merge pairs', () => {
    expect(servedRedirectsOf({ index: [{ url: u('/a'), final_url: u('/b') }, { url: u('/c'), final_url: '' }, { url: u('/d'), final_url: `https://www.${D}/d/` }], done: [{ from: u('/e'), to: u('/f') }] })).toEqual([
      { from: u('/a'), to: u('/b') },
      { from: u('/e'), to: u('/f') },
    ]);
  });
});

describe('Index coverage rows pass the plan (any stale "moved" advice, not only a -2 copy)', () => {
  // the same production shape with a NON-copy address: an engine row says "redirect /old-guide to /guide" while the merge step keeps /old-guide
  const stale: Partial<IndexPageRow> = { ...row112, url: u('/old-guide'), improved_to: u('/guide'), note: 'An improved version of this page went live at /guide on 2026-11-23, and this address still opens the old page, so the two compete for the same search. Redirect this address to /guide with a permanent (301) redirect, or put the improved text back on this address and remove /guide, so Google treats them as one page. We check the redirect for you every day.' };
  it('refused "moved" advice becomes the Pipeline step\'s side: no improvement elsewhere, the cause\'s own action, a note that agrees', () => {
    const plan = redirectPlan([{ from: u('/guide'), to: u('/old-guide'), source: 'merge' }, ...indexMovedAdviceOf([stale])]);
    expect(planRefusal(plan, u('/old-guide'), u('/guide'))?.reason).toBe('loop');
    const [r] = withRedirectPlan([stale], plan);
    const page = indexPageOf(r);
    expect(page.action).toBe('quality');
    expect(page.note).not.toMatch(/Redirect this address/);
    expect(page.note).toMatch(/Keep this address\. Your Pipeline step asks you to redirect \/guide here/);
  });
  it('advice the plan gives is left as it is', () => {
    const plan = redirectPlan(indexMovedAdviceOf([stale]));
    expect(withRedirectPlan([stale], plan)[0]).toBe(stale);
  });
});

describe('the Pipeline steps pass the plan', () => {
  it('a merge pair that would loop with a redirect the website serves is asked with that redirect to remove first (client D shape; review M1)', () => {
    const t = deriveSiteTasks({ ...base, merges: { pairs: [mergePairD] }, served: [{ from: mergePairD.to, to: mergePairD.from }] }, []);
    const m = t.find((x) => x.kind === 'index_merge');
    expect(m?.pairs?.[0]?.removeFirst).toBe(mergePairD.from);
    expect(m?.values?.[0]?.label).toMatch(/^First remove the redirect from /);
    const ok = deriveSiteTasks({ ...base, merges: { pairs: [mergePairD] } }, []).find((x) => x.kind === 'index_merge');
    expect(ok?.pairs?.length).toBe(1);
  });
  it('a broken page is sent where the merge step already sends it, and straight to the end of a served chain', () => {
    const inputs: SiteTaskInputs = {
      ...base,
      merges: { pairs: [{ ...mergePairD }] },
      reclaim: { receivedAt: '2026-11-20T00:00:00Z', items: [
        { brokenUrl: mergePairD.from, redirectTo: u('/elsewhere'), links: 3, domains: [] },
        { brokenUrl: u('/old-blog'), redirectTo: u('/blog'), links: 2, domains: [] },
      ] },
      served: [{ from: u('/blog'), to: u('/insights') }],
    };
    expect(planRefusal(siteRedirectPlan(inputs, []), mergePairD.from, u('/elsewhere'))?.reason).toBe('conflict');
    const steps = deriveSiteTasks(inputs, []).filter((x) => x.kind === 'redirect').map((x) => siteTaskPayload(inputs, [], x.key)?.payload ?? {});
    expect(steps.find((p) => p.brokenUrl === mergePairD.from)?.redirectTo).toBe(mergePairD.to);
    expect(steps.find((p) => p.brokenUrl === u('/old-blog'))?.redirectTo).toBe(u('/insights'));
  });
  it('client D today: the copy row and the merge step give one instruction', () => {
    const plan = redirectPlan([{ from: mergePairD.from, to: mergePairD.to, source: 'merge' }, ...indexMovedAdviceOf([row112, row126])], servedRedirectsOf({ index: [row112, row126] }));
    expect(plan.refused).toEqual([]);
    expect(plan.advised).toEqual([{ from: mergePairD.from, to: mergePairD.to, source: 'merge' }]);
  });
});
