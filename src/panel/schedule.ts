// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// Timing for the panel's gestures: one run at a time for a stream of capture
// requests, a commit that waits for a quiet moment after the last wheel notch
// or key press, and the wheel's notch counting (after Tone Equalizer's).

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

/** A wheel event's scroll in pixels, positive scrolling up. Lines count 16 px and pages 120, as the host's
 *  own wheel zoom does. Shift turns a vertical wheel horizontal on some systems, so deltaX stands in for a
 *  missing deltaY. */
export function wheelPixels(e: { deltaX: number; deltaY: number; deltaMode: number }): number {
  const d = e.deltaY !== 0 ? e.deltaY : e.deltaX;
  const px = e.deltaMode === 1 ? d * 16 : e.deltaMode === 2 ? d * 120 : d;
  return px === 0 ? 0 : -px;
}

/** A mouse notch is nominally 100 px: one scroll unit, one step. */
const WHEEL_UNIT_PX = 100;
/** Notch sizes vary with the display scale and touchpads emit small deltas: an event of this many px or more
 *  is a notch, anything smaller accumulates. */
const NOTCH_MIN_PX = 33;

export interface WheelAccumulator {
  /** The whole steps this event completes: positive up, negative down, 0 while the deltas have not made a unit. */
  push(e: { deltaX: number; deltaY: number; deltaMode: number }): number;
  reset(): void;
}

/** darktable's scroll units: small deltas accumulate and a step comes per whole unit, a change of direction
 *  drops the remainder, and a notch steps by its size in units, at least one. */
export function createWheelAccumulator(): WheelAccumulator {
  let pending = 0;
  return {
    push(e) {
      const px = wheelPixels(e);
      if (Math.abs(px) >= NOTCH_MIN_PX) {
        pending = 0;
        return Math.sign(px) * Math.max(1, Math.round(Math.abs(px) / WHEEL_UNIT_PX));
      }
      if ((px > 0 && pending < 0) || (px < 0 && pending > 0)) pending = 0;
      pending += px;
      const steps = Math.trunc(pending / WHEEL_UNIT_PX) || 0;
      pending -= steps * WHEEL_UNIT_PX;
      return steps;
    },
    reset() {
      pending = 0;
    },
  };
}
