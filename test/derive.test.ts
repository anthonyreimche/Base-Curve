// commit_params as derive runs it, and the uniforms it hands the GLSL.

import { describe, expect, it } from "vitest";
import { curveSample } from "../src/curve/lut";
import { CATMULL_ROM, CUBIC_SPLINE, MONOTONE_HERMITE } from "../src/curve/spline";
import {
  CURVE_UNIFORM_KEYS,
  UNIFORM_TYPES,
  commitParams,
  curveFromUniforms,
  deriveBaseCurve,
  deriveUniforms,
  lumCoeffs,
  postprocessGate,
  uniformRows,
  type BaseCurveData,
} from "../src/derive";
import { COLOR_LOOK_MATRICES } from "../src/postprocess/twin";
import { BASE_CURVE_DEFAULTS, nodeKey, type BaseCurveParams } from "../src/params";
import { paramsFromFixture, type FixtureParams } from "./support/fixture-params";
import raw from "./reference/fixtures.json";

interface Committed {
  mode: number;
  preserve: number;
  fusion: number;
  stops: number;
  bias: number;
  shadow_lift: number;
  highlight_gain: number;
  ucs: number;
  saturation_boost: number;
  gamut_strength: number;
  highlight_corr: number;
  color_space: number;
  color_look: number;
  look_opacity: number;
  use_rolloff: number;
  contrast: number;
  purity: number;
  thc: number;
  thm: number;
  thy: number;
  limc: number;
  limm: number;
  limy: number;
  coeffs: number[];
}
const fx = raw as unknown as {
  postprocess: { name: string; mode: number; params: FixtureParams; committed: { float: Committed; double: Committed } }[];
};

const withCurve = (nodes: [number, number][], type: number, over: Partial<BaseCurveParams> = {}): BaseCurveParams => {
  const p: BaseCurveParams = { ...BASE_CURVE_DEFAULTS, node_count: nodes.length, curve_type: type, ...over };
  nodes.forEach(([x, y], k) => {
    p[nodeKey(k, "x")] = x;
    p[nodeKey(k, "y")] = y;
  });
  return p;
};

const asCommitted = (d: BaseCurveData): Omit<Committed, "coeffs"> => ({
  mode: d.workflow_mode, preserve: d.preserve_colors, fusion: d.exposure_fusion, stops: d.exposure_stops, bias: d.exposure_bias,
  shadow_lift: d.shadow_lift, highlight_gain: d.highlight_gain, ucs: d.ucs_saturation_balance, saturation_boost: d.saturation_boost,
  gamut_strength: d.gamut_strength, highlight_corr: d.highlight_corr, color_space: d.color_space, color_look: d.color_look,
  look_opacity: d.look_opacity, use_rolloff: d.use_rolloff, contrast: d.contrast_brilliance_power, purity: d.purity_boost,
  thc: d.gamut_threshold_c, thm: d.gamut_threshold_m, thy: d.gamut_threshold_y, limc: d.gamut_limit_c, limm: d.gamut_limit_m, limy: d.gamut_limit_y,
});

describe("commit_params", () => {
  it("commits every postprocess fixture's params as the double build does", () => {
    expect(fx.postprocess).toHaveLength(204);
    for (const c of fx.postprocess) {
      const { coeffs, type: _type, nodes: _nodes, ...want } = c.committed.double as Committed & { type: number; nodes: number };
      const got = asCommitted(commitParams(paramsFromFixture(c.params)).data);
      for (const [k, v] of Object.entries(want)) expect(got[k as keyof typeof got], `${c.mode} ${c.name} ${k}`).toBeCloseTo(v, 9);
      expect(commitParams(paramsFromFixture(c.params)).curve.unbounded[1]).toBeCloseTo(coeffs[1], 6);
    }
  });

  it("neutralises the scene fields in display mode and leaves roll-off, colour space and the look alone", () => {
    const d = commitParams({ ...BASE_CURVE_DEFAULTS, workflow_mode: 0, shadow_lift: 0.3, highlight_gain: 0.2, contrast_brilliance_power: 0.8, purity_boost: 0.5,
      gamut_threshold_c: 0.5, gamut_limit_m: 0.9, ucs_saturation_balance: 0.4, saturation_boost: 0.3, gamut_strength: 0.7, highlight_corr: 0.2,
      use_rolloff: 0.6, color_space: 0, color_look: 4, look_opacity: 0.5 }).data;
    expect(d).toMatchObject({ shadow_lift: 1, highlight_gain: 1, contrast_brilliance_power: 1, purity_boost: 0, gamut_threshold_c: 0.15,
      gamut_threshold_m: 0.15, gamut_threshold_y: 0.15, gamut_limit_c: 0.2, gamut_limit_m: 0.3, gamut_limit_y: 0.2,
      ucs_saturation_balance: 0, saturation_boost: 0, gamut_strength: 0, highlight_corr: 0, use_rolloff: 0.6, color_space: 0, color_look: 4, look_opacity: 0.5 });
  });

  // Spec 7.1: mode 3's hidden slider stays at 0, which commits as exponent 2.
  it("inverts shadow_lift in the scene modes, so mode 3's default is exponent 2", () => {
    expect(commitParams(BASE_CURVE_DEFAULTS).data.shadow_lift).toBe(2);
    expect(commitParams({ ...BASE_CURVE_DEFAULTS, workflow_mode: 1, shadow_lift: 0.3 }).data.shadow_lift).toBeCloseTo(1.7, 12);
    expect(commitParams({ ...BASE_CURVE_DEFAULTS, workflow_mode: 2, shadow_lift: 2 }).data.shadow_lift).toBe(0);
  });

  it("reads the luminance coefficients off color_space alone", () => {
    expect(lumCoeffs(0)).toEqual([0.2126, 0.7152, 0.0722]);
    expect(lumCoeffs(1)).toEqual([0.2974, 0.6273, 0.0753]);
    expect(lumCoeffs(2)).toEqual([0.2627, 0.678, 0.0593]);
  });

  // process_lut's gate (spec 2.2 item 4): plain display mode without a look runs no post-process at all.
  it("gates the post-process as process_lut does", () => {
    const gate = (over: Partial<BaseCurveParams>) => postprocessGate(commitParams({ ...BASE_CURVE_DEFAULTS, ...over }).data);
    expect(gate({ workflow_mode: 0 })).toBe(false);
    expect(gate({ workflow_mode: 0, highlight_gain: 0.2, gamut_strength: 1, use_rolloff: 1 })).toBe(false);
    expect(gate({ workflow_mode: 0, color_look: 1 })).toBe(true);
    for (const workflow_mode of [1, 2, 3]) expect(gate({ workflow_mode })).toBe(true);
  });
});

describe("the derived uniforms", () => {
  it("are 17 curve rows, 6 post-process vectors, the look matrix and the fusion pass's settings: 27 rows, inside PTM's 28", () => {
    expect(CURVE_UNIFORM_KEYS).toEqual([
      "bcCurveX0", "bcCurveX1", "bcCurveX2", "bcCurveX3", "bcCurveX4",
      "bcCurveY0", "bcCurveY1", "bcCurveY2", "bcCurveY3", "bcCurveY4",
      "bcCurveC0", "bcCurveC1", "bcCurveC2", "bcCurveC3", "bcCurveC4",
      "bcCurveEnds", "bcCurveExp",
    ]);
    expect(Object.keys(UNIFORM_TYPES)).toEqual([...CURVE_UNIFORM_KEYS, "bcFlags", "bcTone", "bcSat", "bcGamutTh", "bcGamutS", "bcLuma", "bcLook", "bcFusion"]);
    expect(UNIFORM_TYPES.bcLook).toBe("mat3");
    expect(UNIFORM_TYPES.bcFusion).toBe("vec4");
    expect(uniformRows()).toBe(27);
  });

  it("give every key its type's length, every number finite", () => {
    for (const p of [BASE_CURVE_DEFAULTS, withCurve([[0, 0], [0.5, 0.4], [1, 0]], CUBIC_SPLINE, { color_look: 5 })]) {
      const u = deriveBaseCurve(p);
      for (const [k, t] of Object.entries(UNIFORM_TYPES)) {
        const v = u[k as keyof typeof u];
        expect(v, k).toHaveLength(t === "mat3" ? 9 : 4);
        expect(v.every(Number.isFinite), k).toBe(true);
      }
    }
  });

  it("carry the curve whole: rebuilt from the uniforms it samples as the commit's does", () => {
    const cases: [[number, number][], number][] = [
      [[[0, 0], [0.5, 0.5], [1, 1]], CUBIC_SPLINE],
      [[[0, 0], [0.25, 0.15], [0.5, 0.5], [0.75, 0.88], [1, 1]], MONOTONE_HERMITE],
      [[[0.1, 0.05], [0.3, 0.6], [0.8, 0.9]], CATMULL_ROM],
      [Array.from({ length: 20 }, (_, k): [number, number] => [k / 19, Math.sqrt(k / 19)]), CUBIC_SPLINE],
    ];
    for (const [nodes, type] of cases) {
      const commit = commitParams(withCurve(nodes, type));
      const back = curveFromUniforms(deriveUniforms(commit));
      expect(back.x).toEqual(commit.curve.x);
      expect(back.type).toBe(type);
      expect(back.unbounded).toEqual(commit.curve.unbounded);
      for (let i = 0; i < 65536; i += 97) expect(curveSample(back, i), `${type} ${i}`).toBe(curveSample(commit.curve, i));
    }
  });

  it("pad the unused node slots with an abscissa no sample reaches, and pack the ends and the fit", () => {
    const commit = commitParams(withCurve([[0.1, 0.05], [0.5, 0.5], [0.9, 0.95]], MONOTONE_HERMITE));
    const u = deriveUniforms(commit);
    expect(u.bcCurveX0).toEqual([commit.curve.x[0], commit.curve.x[1], commit.curve.x[2], 1e30]);
    expect(u.bcCurveX4).toEqual([1e30, 1e30, 1e30, 1e30]);
    expect(u.bcCurveEnds).toEqual([commit.curve.firstPointX, commit.curve.lastPointX, commit.curve.firstPointY / 65536, commit.curve.lastPointY / 65536]);
    expect(u.bcCurveExp).toEqual([...commit.curve.unbounded, MONOTONE_HERMITE]);
  });

  // A last node at y = 0 makes dt_iop_estimate_exp's exponent -inf: upstream's curve is then 0 from 1 on,
  // which a huge finite exponent gives in GLSL too, where pow of an infinity is undefined.
  it("hold the extrapolation's exponent finite", () => {
    const commit = commitParams(withCurve([[0, 0], [0.5, 0.4], [1, 0]], CUBIC_SPLINE));
    expect(commit.curve.unbounded[2]).toBe(-Infinity);
    expect(deriveUniforms(commit).bcCurveExp[2]).toBe(-1e30);
  });

  it("pack the flags, the committed scalars and the gamut constants", () => {
    const p: BaseCurveParams = { ...BASE_CURVE_DEFAULTS, workflow_mode: 2, preserve_colors: 5, exposure_fusion: 1, shadow_lift: 0.4,
      highlight_gain: 1.3, contrast_brilliance_power: 0.9, use_rolloff: 0.5, ucs_saturation_balance: -0.2, saturation_boost: 0.3,
      gamut_strength: 0.6, highlight_corr: 0.1, gamut_threshold_c: 0.2, gamut_threshold_m: 0.3, gamut_threshold_y: 0.4,
      gamut_limit_c: 0.5, gamut_limit_m: 0.0005, gamut_limit_y: 0.7, purity_boost: 0.25, color_space: 1, color_look: 3 };
    const u = deriveBaseCurve(p);
    expect(u.bcFlags).toEqual([2, 5, 1, 1]);
    expect(u.bcFusion).toEqual([1, 5, p.exposure_stops, p.exposure_bias]);
    expect(deriveBaseCurve({ ...p, exposure_fusion: 0 }).bcFusion).toEqual([0, 0, 0, 0]);
    expect(u.bcTone).toEqual([2 - 0.4, 1.3, 0.9, 0.5]);
    expect(u.bcSat).toEqual([-0.2, 0.3, 0.6, 0.1]);
    expect(u.bcGamutTh[0]).toBeCloseTo(0.8, 12);
    expect(u.bcGamutTh[3]).toBe(0.25);
    // s = (1 - th) / sqrt(max(1.001, 1 + limit) - 1)
    expect(u.bcGamutS[0]).toBeCloseTo(0.2 / Math.sqrt(0.5), 12);
    expect(u.bcGamutS[1]).toBeCloseTo(0.3 / Math.sqrt(0.001), 9);
    expect(u.bcGamutS[3]).toBe(1);
    expect(u.bcLuma).toEqual([0.2974, 0.6273, 0.0753, 0]);
  });

  it("fold the look's opacity into its matrix, column-major, and send the identity without a look", () => {
    const at = (look: number, opacity: number) => deriveBaseCurve({ ...BASE_CURVE_DEFAULTS, color_look: look, look_opacity: opacity }).bcLook;
    expect(at(0, 1)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const m = COLOR_LOOK_MATRICES[5];
    const look = at(5, 0.4);
    // row 0, column 1 sits at index 3 column-major
    expect(look[3]).toBeCloseTo(0.4 * m[1], 12);
    expect(look[0]).toBeCloseTo(0.6 + 0.4 * m[0], 12);
    expect(deriveBaseCurve({ ...BASE_CURVE_DEFAULTS, color_look: 5 }).bcGamutS[3]).toBe(1);
    expect(deriveBaseCurve(BASE_CURVE_DEFAULTS).bcGamutS[3]).toBe(0);
  });
});
