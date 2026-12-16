// AUDIT D-2 (2026-12-12): background ticks (the outreach sender, report delivery, webhooks, exports) send to the outside world first and
// record it after. On SIGTERM the server closed the database pool and exited while a tick was between the two: the e-mail had gone, its
// record had not, and after the restart the same e-mail went out again. The server tracks the ticks it starts and, on shutdown, waits for
// them (bounded) before closing the pool.

export interface InFlight {
  /** remembers a running tick until it settles; returns it unchanged */
  track<T>(p: Promise<T>): Promise<T>;
  /** waits until every tracked tick has settled, or `ms` has passed; resolves with how many were still running at the end */
  drain(ms: number): Promise<number>;
  readonly size: number;
}

export function createInFlight(): InFlight {
  const live = new Set<Promise<unknown>>();
  return {
    track(p) {
      live.add(p);
      p.then(
        () => live.delete(p),
        () => live.delete(p),
      );
      return p;
    },
    async drain(ms) {
      if (live.size) {
        let timer: NodeJS.Timeout | undefined;
        await Promise.race([Promise.allSettled([...live]), new Promise((r) => (timer = setTimeout(r, ms)))]);
        clearTimeout(timer);
      }
      return live.size;
    },
    get size() {
      return live.size;
    },
  };
}
