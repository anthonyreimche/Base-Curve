// process_fusion's twin (src/fusion/twin.ts) against the oracle: every
// fusion run of fixtures.json, the float build (upstream's own arithmetic)
// the reference. The pyramid runs in float32 in upstream's order, so it
// meets the float build to the bit wherever the C's libm and JavaScript's
// agree; apply_postprocess is the engine's twin, in doubles, so the outputs
// differ by that stage's float rounding, as process_lut's runs do
// (twin.test.ts).

import { describe, expect, it } from "vitest";
import { WORK_PROFILE } from "../src/colour/work-profile";
import { fusionLevels } from "../src/fusion/layout";
import { exposureIncrement, processFusion } from "../src/fusion/twin";
import { FUSION_CASES, caseCommit, caseImage, caseName, type FusionCase } from "./support/fusion-cases";

// Measured worst distances to the float build over the 160 runs (values in
// [0, 1], full outputs and samples): mode 0, whose post-process is the
// final hue-preserving clip alone, 1.36e-6; mode 3 (tone curve, Oklab, the
// JzAzBz stage) 2.5e-6. Upstream's own double build lies 3.1e-5 (mode 0)
// and 1.0e-5 (mode 3) from its float build over the same samples, so the
// twin sits well inside the spread between upstream's two builds.
const TOLERANCE: Record<number, number> = { 0: 5e-6, 3: 5e-6 };

interface Run {
  c: FusionCase;
  levels: number;
  out: Float32Array;
}

const runs = new Map<FusionCase, Run>();
function run(c: FusionCase): Run {
  let r = runs.get(c);
  if (!r) {
    const { width, height, data } = caseImage(c.size);
    const result = processFusion(data, width, height, caseCommit(c), Math.min(width, c.rad), c.profile === "none" ? null : WORK_PROFILE);
    r = { c, levels: result.levels, out: result.out };
    runs.set(c, r);
  }
  return r;
}

describe("exposure_increment", () => {
  it("is 2^(stops·e + stops·fusion·(bias − 1)/2)", () => {
    expect(exposureIncrement(1, 0, 2, 1)).toBe(1);
    expect(exposureIncrement(1, 2, 2, 1)).toBe(4);
    expect(exposureIncrement(1, 0, 2, -1)).toBe(0.25);
    expect(exposureIncrement(2, 1, 2, 0)).toBe(1);
    expect(exposureIncrement(0.5, 1, 1, 0)).toBeCloseTo(2 ** 0.25, 6);
  });
});

describe("process_fusion, against the oracle", () => {
  it("covers the 160 fusion runs, 13 of them in full", () => {
    expect(FUSION_CASES).toHaveLength(160);
    expect(FUSION_CASES.filter((c) => c.fullFloat)).toHaveLength(13);
  });

  it("allocates the levels upstream does, from rad", () => {
    for (const c of FUSION_CASES) {
      const { width, height } = caseImage(c.size);
      expect(Math.min(width, c.rad), caseName(c)).toBe(c.float.rad);
      expect(fusionLevels(width, height, c.float.rad), caseName(c)).toBe(c.float.levels);
      expect(run(c).levels).toBe(c.float.levels);
    }
  });

  for (const c of FUSION_CASES.filter((k) => k.fullFloat)) {
    it(`matches the float build at every pixel: ${caseName(c)}`, () => {
      const { out } = run(c);
      const want = c.fullFloat!;
      expect(out.length).toBe(want.length);
      let worst = 0;
      for (let i = 0; i < want.length; i++) worst = Math.max(worst, Math.abs(out[i] - want[i]));
      expect(worst).toBeLessThan(TOLERANCE[c.mode]);
    });
  }

  for (const c of FUSION_CASES) {
    it(`matches the float build's sums, extremes and samples: ${caseName(c)}`, () => {
      const { out } = run(c);
      const tol = TOLERANCE[c.mode];
      const pixels = out.length / 3;
      const sums = [0, 0, 0];
      let min = Infinity;
      let max = -Infinity;
      for (let k = 0; k < pixels; k++) {
        for (let ch = 0; ch < 3; ch++) {
          const v = out[3 * k + ch];
          sums[ch] += v;
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
      }
      // The sums print 9 significant digits.
      sums.forEach((s, ch) => expect(Math.abs(s - c.float.sums[ch]), `sum ${ch}`).toBeLessThan(tol * pixels + 1e-8 * Math.abs(s)));
      expect(Math.abs(min - c.float.min)).toBeLessThan(tol);
      expect(Math.abs(max - c.float.max)).toBeLessThan(tol);
      let worst = 0;
      for (let k = 0; k * c.float.stride < pixels; k++) {
        for (let ch = 0; ch < 3; ch++) worst = Math.max(worst, Math.abs(out[3 * k * c.float.stride + ch] - c.float.sample[3 * k + ch]));
      }
      expect(worst).toBeLessThan(tol);
    });
  }
});
