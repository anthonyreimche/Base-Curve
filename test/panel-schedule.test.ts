import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMMIT_DELAY_MS, createCommitter, createScheduler, createWheelAccumulator, wheelPixels } from "../src/panel/schedule";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the committer", () => {
  it("commits once, 400 ms after the last touch", () => {
    let commits = 0;
    const c = createCommitter(() => void commits++);
    expect(COMMIT_DELAY_MS).toBe(400);
    c.touch();
    vi.advanceTimersByTime(300);
    c.touch();
    vi.advanceTimersByTime(300);
    expect(commits).toBe(0);
    vi.advanceTimersByTime(100);
    expect(commits).toBe(1);
    vi.advanceTimersByTime(2000);
    expect(commits).toBe(1);
  });

  it("flushes at once, and only what was touched", () => {
    let commits = 0;
    const c = createCommitter(() => void commits++);
    c.flush();
    expect(commits).toBe(0);
    c.touch();
    c.flush();
    expect(commits).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(commits).toBe(1);
  });
});

describe("the wheel accumulator", () => {
  const notch = (deltaY: number) => ({ deltaX: 0, deltaY, deltaMode: 0 });

  it("turns a notch into a step, up positive", () => {
    const w = createWheelAccumulator();
    expect(w.push(notch(-100))).toBe(1);
    expect(w.push(notch(100))).toBe(-1);
    expect(wheelPixels({ deltaX: 0, deltaY: -3, deltaMode: 1 })).toBe(48);
  });

  it("gathers small touchpad deltas into steps and drops the remainder on a change of direction", () => {
    const w = createWheelAccumulator();
    expect([w.push(notch(-20)), w.push(notch(-20)), w.push(notch(-20)), w.push(notch(-20)), w.push(notch(-20))]).toEqual([0, 0, 0, 0, 1]);
    w.push(notch(-30));
    expect(w.push(notch(10))).toBe(0);
    w.reset();
    expect(w.push(notch(-20))).toBe(0);
  });

  it("reads deltaX where Shift has turned the wheel", () => {
    expect(createWheelAccumulator().push({ deltaX: -100, deltaY: 0, deltaMode: 0 })).toBe(1);
  });
});

describe("the scheduler", () => {
  it("runs one at a time and queues one more", async () => {
    vi.useRealTimers();
    let release!: () => void;
    let runs = 0;
    const s = createScheduler(
      () =>
        new Promise<void>((resolve) => {
          runs++;
          release = resolve;
        }),
      0,
    );
    s.request();
    await new Promise((r) => setTimeout(r, 5));
    expect(runs).toBe(1);
    s.request();
    s.request();
    release();
    await new Promise((r) => setTimeout(r, 10));
    expect(runs).toBe(2);
    release();
    s.stop();
  });
});
