import { describe, expect, it } from "vitest";
import { createSceneCache, hoverAbscissa, meanColour, rec709Luminance, sceneKey, windowUv } from "../src/panel/capture";
import type { DevelopParams, DevelopState, FloatFrame } from "../src/safelight";

const state = (over: Partial<Record<"photoId" | "params" | "paramBag" | "previewParams" | "previewParamBag", unknown>> = {}) =>
  ({ photoId: "p1", params: { exposure: 0, displayTransform: "base-curve.transform" } as unknown as DevelopParams, paramBag: {}, ...over }) as unknown as DevelopState;

const frame = (w: number, h: number, rgb: (x: number, y: number) => [number, number, number]): FloatFrame => {
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...rgb(x, y), 1], (y * w + x) * 4);
  return { data, width: w, height: h, space: { encoding: "linear", primaries: "rec2020" }, point: "scene" };
};

describe("the scene frame's key", () => {
  it("is the same whatever this transform's own params are", () => {
    const a = sceneKey(state({ paramBag: { "other.x": 1 } }), 3);
    const b = sceneKey(state({ paramBag: { "other.x": 1, "base-curve.transform.n1y": 0.9, "base-curve.transform#bcCurveY0": [1, 2, 3, 4] } }), 3);
    expect(b).toBe(a);
  });

  it("is the same for another display transform pick, and changes with anything upstream of it", () => {
    const base = sceneKey(state(), 1);
    const other = sceneKey(state({ params: { exposure: 0, displayTransform: "rendering.aces" } as unknown as DevelopParams }), 1);
    expect(other).toBe(base);
    expect(sceneKey(state({ params: { exposure: 0.5, displayTransform: "base-curve.transform" } as unknown as DevelopParams }), 1)).not.toBe(base);
    expect(sceneKey(state({ paramBag: { "other.x": 2 } }), 1)).not.toBe(base);
    expect(sceneKey(state({ photoId: "p2" }), 1)).not.toBe(base);
    expect(sceneKey(state(), 2)).not.toBe(base);
  });

  it("does not depend on the order a bag was built in", () => {
    expect(sceneKey(state({ paramBag: { a: 1, b: 2 } }), 1)).toBe(sceneKey(state({ paramBag: { b: 2, a: 1 } }), 1));
  });

  it("reads the hover preview's params and bag where there is one", () => {
    const live = state({ previewParamBag: { "other.x": 5 } });
    expect(sceneKey(live, 1)).toBe(sceneKey(state({ paramBag: { "other.x": 5 } }), 1));
  });
});

describe("the scene cache", () => {
  const rect = { x: 0, y: 0, w: 100, h: 50 };

  it("captures once for one key, and shares a capture that is still running", async () => {
    const cache = createSceneCache();
    let captures = 0;
    const capture = async () => (captures++, frame(1, 1, () => [1, 1, 1]));
    const [a, b] = await Promise.all([cache.ensure("k", rect, 1, capture), cache.ensure("k", rect, 1, capture)]);
    expect(a).toBe(b);
    await cache.ensure("k", rect, 1, capture);
    expect(captures).toBe(1);
    expect(cache.peek("k")?.rect).toBe(rect);
    expect(cache.peek("other")).toBeNull();
  });

  it("captures again for another key, and answers null where the capture does", async () => {
    const cache = createSceneCache();
    let captures = 0;
    await cache.ensure("a", rect, 1, async () => (captures++, frame(1, 1, () => [0, 0, 0])));
    await cache.ensure("b", rect, 1, async () => (captures++, frame(1, 1, () => [0, 0, 0])));
    expect(captures).toBe(2);
    expect(cache.peek("a")).toBeNull();
    expect(await cache.ensure("c", rect, 1, async () => null)).toBeNull();
    expect(cache.peek("c")).toBeNull();
    cache.clear();
    expect(cache.peek("b")).toBeNull();
  });
});

describe("mapping a pointer into the frame's window", () => {
  it("is the position in the visible rect, null outside it", () => {
    const rect = { x: 20, y: 10, w: 200, h: 100 };
    expect(windowUv({ x: 120, y: 60 }, rect)).toEqual({ u: 0.5, v: 0.5 });
    expect(windowUv({ x: 20, y: 10 }, rect)).toEqual({ u: 0, v: 0 });
    expect(windowUv({ x: 19, y: 60 }, rect)).toBeNull();
    expect(windowUv({ x: 120, y: 111 }, rect)).toBeNull();
    expect(windowUv({ x: 1, y: 1 }, { x: 0, y: 0, w: 0, h: 10 })).toBeNull();
  });
});

describe("reading the frame", () => {
  const f = frame(4, 2, (x, y) => [x, y, 10]);

  it("takes one pixel for a point, held inside the frame", () => {
    expect(meanColour(f, 0.5, 0.5, 0.5, 0.5)).toEqual([2, 1, 10]);
    expect(meanColour(f, 1, 1, 1, 1)).toEqual([3, 1, 10]);
    expect(meanColour(f, 0, 0, 0, 0)).toEqual([0, 0, 10]);
  });

  it("averages the pixels of a box, in either corner order", () => {
    expect(meanColour(f, 0, 0, 0.5, 1)).toEqual([0.5, 0.5, 10]);
    expect(meanColour(f, 0.5, 1, 0, 0)).toEqual([0.5, 0.5, 10]);
  });

  it("weights the working colour 0.2126 / 0.7152 / 0.0722, and holds the hover's abscissa to 0..1", () => {
    expect(rec709Luminance([1, 0, 0])).toBeCloseTo(0.2126, 12);
    expect(rec709Luminance([0, 1, 0])).toBeCloseTo(0.7152, 12);
    expect(rec709Luminance([0, 0, 1])).toBeCloseTo(0.0722, 12);
    expect(hoverAbscissa([5, 5, 5])).toBe(1);
    expect(hoverAbscissa([-1, -1, -1])).toBe(0);
    expect(hoverAbscissa([0.5, 0.5, 0.5])).toBeCloseTo(0.5, 12);
  });
});
