// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// Timing for the panel's gestures: one run at a time for a stream of capture
// requests, and a commit that waits for a quiet moment after the last wheel
// notch or key press.

/** How long after the last wheel notch or key press the step is committed. */
export const COMMIT_DELAY_MS = 400;

export interface Scheduler {
  request(): void;
  stop(): void;
}

/** One run at a time for a stream of requests: a request while one runs queues exactly one more, and starts
 *  are spaced by `throttleMs`. A run that fails counts as finished. Stopping drops the queue and a pending
 *  start; a run already going finishes, and its caller ignores the result. */
export function createScheduler(run: () => Promise<void>, throttleMs: number): Scheduler {
  let stopped = false;
  let inFlight = false;
  let queued = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastStart = Number.NEGATIVE_INFINITY;

  const start = () => {
    timer = null;
    if (stopped) return;
    inFlight = true;
    lastStart = Date.now();
    run()
      .catch(() => undefined)
      .finally(() => {
        inFlight = false;
        if (queued && !stopped) {
          queued = false;
          request();
        }
      });
  };

  const request = () => {
    if (stopped) return;
    if (inFlight) {
      queued = true;
      return;
    }
    if (timer !== null) return;
    timer = setTimeout(start, Math.max(0, throttleMs - (Date.now() - lastStart)));
  };

  return {
    request,
    stop() {
      stopped = true;
      queued = false;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

export interface Committer {
  /** Something changed: commit once `delayMs` after the last time this was called. */
  touch(): void;
  /** Commit now if anything is waiting. */
  flush(): void;
  /** Drop what is waiting without committing it. */
  cancel(): void;
}

/** One undo step for a run of wheel notches or key presses: `commit` runs after `delayMs` of quiet, or at once
 *  on flush, and only if touched since it last ran. */
export function createCommitter(commit: () => void, delayMs = COMMIT_DELAY_MS): Committer {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    timer = null;
    commit();
  };
  return {
    touch() {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(run, delayMs);
    },
    flush() {
      if (timer === null) return;
      clearTimeout(timer);
      run();
    },
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
