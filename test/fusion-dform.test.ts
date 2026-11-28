// The D-form (src/fusion/dform.ts): the algebra the GPU runs, in float32,
// against the upstream-order twin over every oracle image. Review §1.3:
// the pre-adjust col[1] has the final col[1]'s rgb, so level 0's detail is
// c0 − expand(G1); every level normalises; and with D_k = G_k − out_k stored,
// out_k = Σ ŵ_e (G_k,e − expand(D_k+1,e)), which is upstream's
// comb_k / W_k + expand(out_k+1) because expand is linear and Σ ŵ = 1.

import { describe, expect, it } from "vitest";
import { WORK_PROFILE } from "../src/colour/work-profile";
import { commitParams } from "../src/derive";
import { fuseDForm, fusionSettings } from "../src/fusion/dform";
import { fusionLevels } from "../src/fusion/layout";
import { processFusion } from "../src/fusion/twin";
import { BASE_CURVE_DEFAULTS } from "../src/params";
import { syntheticImage } from "./reference/synthetic.mjs";
import { FUSION_CASES, caseCommit, caseImage, caseName } from "./support/fusion-cases";

// Float32 throughout, so the two orders differ by rounding alone: expand as
// a 3 × 3 gather where upstream blurs a zero-stuffed level in two passes,
// and the residuals' sums where upstream adds expand(out_k+1) after
// normalising. Measured worst over the 160 runs, relative to max(1, |v|):
// 3.8e-6, which is 4.6e-5 on a fused value of 125 (stops 2, three
// exposures, before the post-process), six float ulps there.
const D_FORM_TOLERANCE = 1e-5;

describe("the D-form against upstream's order", () => {
  for (const c of FUSION_CASES) {
    it(`agrees in float32: ${caseName(c)}`, () => {
      const { width, height, data } = caseImage(c.size);
      const rad = Math.min(width, c.rad);
      const profile = c.profile === "none" ? null : WORK_PROFILE;
      const commit = caseCommit(c);
      const upstream = processFusion(data, width, height, commit, rad, profile).fused;
      const dform = fuseDForm(data, width, height, fusionSettings(commit, profile), fusionLevels(width, height, rad));
      expect(dform.length).toBe(upstream.length);
      let worst = 0;
      for (let i = 0; i < upstream.length; i++) worst = Math.max(worst, Math.abs(dform[i] - upstream[i]) / Math.max(1, Math.abs(upstream[i])));
      expect(worst).toBeLessThan(D_FORM_TOLERANCE);
    });
  }

  // Under 8 px a level-1 reduce would read a level upstream never allocated;
  // both orders hold the depth at two levels and agree there too.
  for (const [w, h] of [[6, 6], [8, 8], [9, 5], [7, 12]] as const) {
    it(`agrees at ${w} × ${h}, two levels`, () => {
      const data = syntheticImage(w, h);
      const commit = commitParams({ ...BASE_CURVE_DEFAULTS, exposure_fusion: 2, exposure_bias: 0 });
      const upstream = processFusion(data, w, h, commit, w, WORK_PROFILE);
      expect(upstream.levels).toBe(2);
      const dform = fuseDForm(data, w, h, fusionSettings(commit, WORK_PROFILE), fusionLevels(w, h, w));
      for (let i = 0; i < dform.length; i++) {
        expect(Number.isFinite(dform[i])).toBe(true);
        expect(Math.abs(dform[i] - upstream.fused[i])).toBeLessThan(D_FORM_TOLERANCE * Math.max(1, Math.abs(upstream.fused[i])));
      }
    });
  }
});
