// The prepass simulated texel by texel (test/reference/fusion-gpumodel.ts):
// two banks, each draw's region, its reads through the previous draw's
// bank and fetchInput alone, every texel tagged with the block and draw that
// wrote it. Held to the D-form twin: exactly, with float32 storage (so the
// atlas is that algebra and nothing else), and to half-float tolerance with
// the targets' RGBA16F storage, rounded as the shader rounds it.

import { describe, expect, it } from "vitest";
import { WORK_PROFILE } from "../src/colour/work-profile";
import { applyCurve } from "../src/curve/apply";
import { commitParams } from "../src/derive";
import { fuseDForm, fusionSettings } from "../src/fusion/dform";
import { fusionLevels } from "../src/fusion/layout";
import type { BaseCurveParams } from "../src/params";
import { half, runAtlas } from "./reference/fusion-gpumodel";
import { syntheticImage } from "./reference/synthetic.mjs";
import { caseParams } from "./support/fusion-cases";

interface Setup {
  name: string;
  width: number;
  height: number;
  rad: number;
  params: BaseCurveParams;
  /** Against the D-form with RGBA16F storage, relative to max(1, |value|): see the test. */
  tolerance: number;
}

const base = { curve: "identity", stops: 1, bias: 0, preserve: 0, mode: 0 };
const SETUPS: Setup[] = [
  { name: "8 × 8, three exposures", width: 8, height: 8, rad: 8, params: caseParams({ ...base, fusion: 2 }), tolerance: 1e-3 },
  { name: "64 × 48, L = 2", width: 64, height: 48, rad: 3, params: caseParams({ ...base, fusion: 2 }), tolerance: 4e-3 },
  { name: "64 × 48, L = 3, two exposures", width: 64, height: 48, rad: 4, params: caseParams({ ...base, fusion: 1, bias: 1 }), tolerance: 4e-3 },
  { name: "64 × 48, L = 4, S-curve, luminance", width: 64, height: 48, rad: 64, params: caseParams({ ...base, fusion: 2, curve: "S-curve", preserve: 1 }), tolerance: 4e-3 },
  { name: "64 × 48, stops 2, bias -1", width: 64, height: 48, rad: 64, params: caseParams({ ...base, fusion: 2, stops: 2, bias: -1 }), tolerance: 4e-3 },
  { name: "257 × 257, L = 7", width: 257, height: 257, rad: 257, params: caseParams({ ...base, fusion: 2 }), tolerance: 8e-3 },
  { name: "300 × 200, L = 5, stops 0.5", width: 300, height: 200, rad: 26, params: caseParams({ ...base, fusion: 2, stops: 0.5 }), tolerance: 4e-3 },
  { name: "300 × 200, L = 7, two exposures", width: 300, height: 200, rad: 256, params: caseParams({ ...base, fusion: 1 }), tolerance: 4e-3 },
  { name: "300 × 200, L = 7, stops 2, bias 1", width: 300, height: 200, rad: 256, params: caseParams({ ...base, fusion: 2, stops: 2, bias: 1 }), tolerance: 1.6e-2 },
];

const prepared = SETUPS.map((s) => {
  const commit = commitParams(s.params);
  const settings = fusionSettings(commit, WORK_PROFILE);
  const levels = fusionLevels(s.width, s.height, Math.min(s.width, s.rad));
  const work = syntheticImage(s.width, s.height);
  return { ...s, commit, settings, levels, work };
});

describe("half floats as the shader rounds them", () => {
  it("round to nearest, ties away from zero, to 11 significant bits", () => {
    expect(half(1)).toBe(1);
    expect(half(1 + 2 ** -11)).toBe(1 + 2 ** -10);
    expect(half(1 + 2 ** -12)).toBe(1);
    expect(half(-(1 + 2 ** -11))).toBe(-(1 + 2 ** -10));
    expect(half(65504)).toBe(65504);
    expect(half(1e-6)).toBeCloseTo(1e-6, 7);
    expect(half(0.1)).toBe(0.0999755859375);
  });
});

describe("the atlas, texel by texel", () => {
  for (const s of prepared) {
    describe(s.name, () => {
      const exact = runAtlas(s.work, s.width, s.height, s.settings, s.levels, "float");

      it("reads only blocks that are still where it wrote them", () => {
        expect(exact.violations).toEqual([]);
      });

      it("reads at most 51 texels in any draw", () => {
        expect(Math.max(...exact.fetches)).toBeLessThanOrEqual(51);
      });

      it("is the D-form twin exactly, with float32 storage", () => {
        const dform = fuseDForm(s.work, s.width, s.height, s.settings, s.levels);
        expect(exact.fellBack).toBe(false);
        expect(Array.from(exact.fused)).toEqual(Array.from(dform));
      });

      // Every stored value carries 11 significant bits (half an ulp is 2.4e-4
      // relative): G, w and the residuals per level, level 0's weights, G1 and
      // out1, and the result. The rounding gathers over the levels, and more
      // where the exposures lie far apart, since a weight's error moves the
      // blend by its share of G_e − out. Measured, relative to max(1, |value|):
      // 99th percentile 5e-4 to 8e-4 (one to two half ulps) everywhere; worst
      // 5e-4 at 8 × 8, 0.8e-3 to 2.0e-3 at 64 × 48, 1.1e-3 at 300 × 200,
      // 3.9e-3 at 257 × 257 (seven levels), and 8.2e-3 with stops 2 and
      // bias +1, where the highlight block runs to 192 and the fused value
      // is 134 (six half ulps there). Every mode's post-process clips such
      // values to 1.
      it("is the D-form twin to half-float tolerance, with RGBA16F storage", () => {
        const dform = fuseDForm(s.work, s.width, s.height, s.settings, s.levels);
        const halfRun = runAtlas(s.work, s.width, s.height, s.settings, s.levels, "half");
        expect(halfRun.violations).toEqual([]);
        let worst = 0;
        for (let i = 0; i < dform.length; i++) worst = Math.max(worst, Math.abs(halfRun.fused[i] - dform[i]) / Math.max(1, Math.abs(dform[i])));
        expect(worst).toBeLessThan(s.tolerance);
      });
    });
  }

  it("falls back to the unfused curve when the targets clip to 8 bits", () => {
    const s = prepared[3];
    const run = runAtlas(s.work, s.width, s.height, s.settings, s.levels, "unorm8");
    expect(run.fellBack).toBe(true);
    for (let p = 0; p < s.width * s.height; p += 37) {
      const want = applyCurve([s.work[4 * p], s.work[4 * p + 1], s.work[4 * p + 2]], 1, s.settings.curve, s.settings.preserve, WORK_PROFILE);
      for (let ch = 0; ch < 3; ch++) expect(Math.abs(run.fused[3 * p + ch] - Math.min(1, want[ch]))).toBeLessThanOrEqual(0.5 / 255 + 1e-7);
    }
  });

  it("falls back on a frame too small to hold the atlas", () => {
    const work = syntheticImage(3, 3);
    const settings = fusionSettings(commitParams(caseParams({ ...base, fusion: 2 })), WORK_PROFILE);
    const run = runAtlas(work, 3, 3, settings, 2, "half");
    expect(run.fellBack).toBe(true);
    expect(run.violations).toEqual([]);
  });
});
