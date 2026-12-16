import { describe, expect, it } from 'vitest';
import { createInFlight } from '../src/lib/inFlight';

// AUDIT D-2: shutdown waits for running ticks, bounded.
describe('createInFlight', () => {
  it('drain waits for a running tick to finish, also one that fails', async () => {
    const f = createInFlight();
    let done = false;
    f.track(new Promise((r) => setTimeout(() => ((done = true), r(1)), 50)));
    f.track(Promise.reject(new Error('x'))).catch(() => undefined);
    expect(await f.drain(2000)).toBe(0);
    expect(done).toBe(true);
    expect(f.size).toBe(0);
  });

  it('drain gives up after the bound and says how many are still running', async () => {
    const f = createInFlight();
    f.track(new Promise(() => undefined));
    const t = Date.now();
    expect(await f.drain(100)).toBe(1);
    expect(Date.now() - t).toBeLessThan(1000);
  });

  it('nothing running: drain returns at once', async () => {
    expect(await createInFlight().drain(10_000)).toBe(0);
  });
});
