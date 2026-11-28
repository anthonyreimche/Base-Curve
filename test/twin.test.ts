// The whole pixel: entry into the working space, the curve, the gate, the
// post-process and the way out, against the oracle's process_lut runs and the
// rules the transform adds around them.

import { describe, expect, it } from "vitest";
import { apply, type Vec3 } from "../src/colour/mat3";
import { REC2020_TO_REC709, REC709_TO_REC2020 } from "../src/colour/profiles";
import { applyCurve } from "../src/curve/apply";
import { CUBIC_SPLINE, MONOTONE_HERMITE } from "../src/curve/spline";
import { WORK_PROFILE } from "../src/colour/work-profile";
import { commitParams, lumCoeffs, postprocessGate, type Commit } from "../src/derive";
import { processFusion } from "../src/fusion/twin";
import { encodeSrgb } from "../src/glsl/common";
import { BASE_CURVE_DEFAULTS, nodeKey, type BaseCurveParams } from "../src/params";
import { applyPostprocess } from "../src/postprocess/twin";
import { baseCurveEncoded, baseCurvePixel, workingPixel } from "../src/twin";
import { syntheticImage } from "./reference/synthetic.mjs";
import raw from "./reference/fixtures.json";

interface ImageCase {
  kind: string;
  size: string;
  profile: string;
  curve: string;
  preserve: number;
  mode: number;
  float: { stride: number; sample: number[] };
}
const fx = raw as unknown as { images: ImageCase[]; inputs: { images: Record<string, { width: number; height: number }> } };

const IDENTITY3: [number, number][] = [[0, 0], [0.5, 0.5], [1, 1]];
const S_CURVE: [number, number][] = [[0, 0], [0.25, 0.15], [0.5, 0.5], [0.75, 0.88], [1, 1]];

function withNodes(nodes: [number, number][], type: number, over: Partial<BaseCurveParams>): BaseCurveParams {
  const p: BaseCurveParams = { ...BASE_CURVE_DEFAULTS, node_count: nodes.length, curve_type: type, ...over };
  nodes.forEach(([x, y], k) => {
    p[nodeKey(k, "x")] = x;
    p[nodeKey(k, "y")] = y;
  });
  return p;
}

// build.mjs's defaults(mode): shadow_lift 0 in mode 3, else 1.
const oracleCommit = (c: ImageCase): Commit =>
  commitParams(
    c.curve === "S-curve"
      ? withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: c.mode, preserve_colors: c.preserve, shadow_lift: c.mode === 3 ? 0 : 1 })
      : withNodes(IDENTITY3, CUBIC_SPLINE, { workflow_mode: c.mode, preserve_colors: c.preserve, shadow_lift: c.mode === 3 ? 0 : 1 }),
  );

// process_lut on the oracle's synthetic images, with the work profile: the
// curve (float, exact) then apply_postprocess under its gate (doubles), so the
// twin meets the float build to the post-process's float rounding.
describe("process_lut, end to end", () => {
  const cases = fx.images.filter((i) => i.kind === "lut");
  it("covers the twelve curve-path image runs", () => expect(cases).toHaveLength(12));
  for (const c of cases) {
    it(`matches the float build: ${c.size}, ${c.curve}, preserve ${c.preserve}, mode ${c.mode}`, () => {
      const { width, height } = fx.inputs.images[c.size];
      const image = syntheticImage(width, height);
      const commit = oracleCommit(c);
      let worst = 0;
      for (let k = 0; k * c.float.stride < width * height; k++) {
        const p = k * c.float.stride;
        const got = workingPixel([image[p * 4], image[p * 4 + 1], image[p * 4 + 2]], commit);
        for (let ch = 0; ch < 3; ch++) worst = Math.max(worst, Math.abs(got[ch] - c.float.sample[k * 3 + ch]));
      }
      // Measured worst 1.8e-4 (modes 1 and 2, the JzAzBz stage in floats); the
      // image fixtures print 7 significant digits, which bounds the curve-only runs.
      expect(worst).toBeLessThan(5e-4);
    });
  }
});

describe("the transform's pixel", () => {
  const grey: Vec3 = [0.18, 0.18, 0.18];
  // Mid grey (0.18 linear Rec.709) at each mode's effective defaults: mode 3 the
  // declared defaults; modes 1 and 2 with shadow_lift 1, as gui_changed sets it
  // outside mode 3; mode 0 runs no post-process, so it is the curve alone.
  it("renders mid grey as upstream's Appendix B says, through the work profile", () => {
    const at = (over: Partial<BaseCurveParams>) => baseCurveEncoded(grey, commitParams({ ...BASE_CURVE_DEFAULTS, ...over }));
    const want: [Partial<BaseCurveParams>, number][] = [
      [{ workflow_mode: 0 }, 0.461347],
      [{ workflow_mode: 1, shadow_lift: 1 }, 0.602465],
      [{ workflow_mode: 2, shadow_lift: 1 }, 0.601805],
      [{}, 0.617745],
    ];
    for (const [over, encoded] of want) {
      const got = at(over);
      expect(got[0], JSON.stringify(over)).toBeCloseTo(encoded, 5);
      expect(Math.abs(got[1] - got[0]) + Math.abs(got[2] - got[0])).toBeLessThan(1e-6);
    }
    // Appendix B's linear values (no work profile there): 0.321445, 0.320671, 0.339663
    expect(baseCurvePixel(grey, commitParams(BASE_CURVE_DEFAULTS))[0]).toBeCloseTo(0.339663, 4);
    // the identity curve quantises 0.18 to its table step: floor(0.18 · 65536) / 65536
    expect(baseCurvePixel(grey, commitParams({ ...BASE_CURVE_DEFAULTS, workflow_mode: 0 }))[0]).toBeCloseTo(Math.floor(0.18 * 65536) / 65536, 6);
  });

  it("is the curve alone in display mode without a look: process_lut's gate is shut", () => {
    const commit = commitParams(withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: 0, use_rolloff: 1 }));
    const lin: Vec3 = [0.6, 0.3, 0.1];
    const work = apply(REC709_TO_REC2020, lin);
    const curveOnly = workingPixel(work, commit);
    // no final clip: an S-curve in display mode keeps what the curve gives, above 1 too
    const bright = workingPixel([3, 2, 1.5], commit);
    expect(Math.max(...bright)).toBeGreaterThan(1);
    expect(baseCurvePixel(lin, commit)).toEqual(apply(REC2020_TO_REC709, curveOnly));
  });

  it("runs the post-process in display mode once a look is on", () => {
    const commit = commitParams({ ...BASE_CURVE_DEFAULTS, workflow_mode: 0, color_look: 3 });
    const bright = workingPixel([3, 2, 1.5], commit);
    expect(Math.max(...bright)).toBeLessThanOrEqual(1);
  });

  // ptmSanitise at the entry (design amendment A8): NaN is 0 and infinities ±1e6.
  // Upstream's apply_postprocess makes NaN 1e6 instead (fminf drops the NaN), and
  // its curve reads a NaN as 0 per channel, through the extrapolation; the
  // transform never lets one reach either.
  it("reads NaN as 0 and an infinity as 1e6 on the way in", () => {
    const commit = commitParams(BASE_CURVE_DEFAULTS);
    expect(baseCurvePixel([Number.NaN, 0.3, 0.2], commit)).toEqual(baseCurvePixel([0, 0.3, 0.2], commit));
    expect(baseCurvePixel([Infinity, 0.3, 0.2], commit)).toEqual(baseCurvePixel([1e6, 0.3, 0.2], commit));
    for (const v of baseCurvePixel([Number.NaN, -Infinity, Infinity], commit)) expect(Number.isFinite(v)).toBe(true);
  });

  it("encodes with the sign kept and no ceiling", () => {
    const commit = commitParams({ ...BASE_CURVE_DEFAULTS, workflow_mode: 0 });
    // a saturated Rec.2020-only green leaves Rec.709 negative on red and blue
    const lin: Vec3 = apply(REC2020_TO_REC709, [0, 0.5, 0]);
    const out = baseCurvePixel(lin, commit);
    expect(out[0]).toBeLessThan(0);
    expect(baseCurveEncoded(lin, commit)).toEqual(out.map(encodeSrgb));
  });

  // Fusion needs the whole image: its twin is fusion/twin.ts (fusion-twin.test.ts
  // holds it to the oracle's process_fusion runs). This is the transform where
  // the passes' result isn't valid (no float targets, say): the curve, then
  // apply_postprocess ungated while fusion is asked for, as process_fusion runs it.
  it("is the curve path whatever exposure_fusion says, post-processed ungated while it asks for fusion", () => {
    const lin: Vec3 = [0.4, 0.25, 0.1];
    const plain = baseCurvePixel(lin, commitParams(BASE_CURVE_DEFAULTS));
    for (const exposure_fusion of [1, 2]) expect(baseCurvePixel(lin, commitParams({ ...BASE_CURVE_DEFAULTS, exposure_fusion }))).toEqual(plain);
    // Display mode without a look: process_lut's gate is shut.
    const display = commitParams(withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: 0 }));
    expect(postprocessGate(display.data)).toBe(false);
    // Bright enough that the S-curve leaves it above 1, which the post-process clips.
    const work: Vec3 = [3, 2, 1.5];
    const curved = applyCurve(work, 1, display.curve, display.data.preserve_colors, WORK_PROFILE);
    expect(workingPixel(work, display)).toEqual(curved);
    for (const exposure_fusion of [1, 2]) {
      const fused = commitParams(withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: 0, exposure_fusion }));
      const want = applyPostprocess(curved, fused.data, WORK_PROFILE, lumCoeffs(fused.data.color_space));
      expect(workingPixel(work, fused), `fusion ${exposure_fusion}`).toEqual(want);
      expect(want).not.toEqual(curved);
    }
  });

  // process_fusion calls apply_postprocess on every pixel, where process_lut's
  // gate would leave display mode without a look alone.
  it("post-processes the fused colour ungated, as process_fusion does", () => {
    const commit = commitParams(withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: 0, exposure_fusion: 2, exposure_bias: 0 }));
    expect(postprocessGate(commit.data)).toBe(false);
    const { width, height } = fx.inputs.images["64x48"];
    const fused = processFusion(syntheticImage(width, height), width, height, commit, width, WORK_PROFILE);
    for (let p = 0; p < width * height; p += 41) {
      const v: Vec3 = [fused.fused[3 * p], fused.fused[3 * p + 1], fused.fused[3 * p + 2]];
      const want = applyPostprocess(v, commit.data, WORK_PROFILE, lumCoeffs(commit.data.color_space));
      for (let ch = 0; ch < 3; ch++) expect(fused.out[3 * p + ch]).toBe(Math.fround(want[ch]));
    }
  });
});
