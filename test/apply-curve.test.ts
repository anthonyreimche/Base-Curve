// apply_legacy_curve and apply_curve against the oracle (group "applyCurve"):
// three curves, every dt_rgb_norm, without and with the work profile, at mul 1
// and at the 2^1.3 an exposure-fusion layer uses. In floats like the C, it
// meets the float build bit for bit. The extrapolation's powf is the one libm
// call: the twin takes it as Math.pow rounded to float, which agrees with
// MinGW's powf on every case here.

import { describe, expect, it } from "vitest";
import { applyCurve, applyLegacyCurve, applyNormCurve, rgbNorm } from "../src/curve/apply";
import { buildCurve, type CurveData } from "../src/curve/lut";
import { CUBIC_SPLINE, MONOTONE_HERMITE } from "../src/curve/spline";
import { WORK_PROFILE } from "../src/colour/work-profile";
import type { Vec3 } from "../src/colour/mat3";
import raw from "./reference/fixtures.json";

interface Case {
  curve: string;
  profile: string;
  norm: number;
  normName: string;
  mul: number;
  float: number[];
}
const fx = raw as unknown as {
  applyCurve: Case[];
  inputs: { applyCurve: number[][] };
  nonFinite: { inputs: (number | string)[][]; cases: { what: string; float: (number | string | null)[] }[] };
};
const fr = Math.fround;

// build.mjs's CURVE_CASES.
const CURVES: Record<string, CurveData> = {
  identity: buildCurve([[0, 0], [0.5, 0.5], [1, 1]], CUBIC_SPLINE),
  "S-curve (monotone hermite)": buildCurve([[0, 0], [0.25, 0.15], [0.5, 0.5], [0.75, 0.88], [1, 1]], MONOTONE_HERMITE),
  "last node x < 1": buildCurve([[0, 0], [0.5, 0.6], [0.8, 0.85]], CUBIC_SPLINE),
};


describe("apply_curve and apply_legacy_curve", () => {
  it("covers 96 cases", () => expect(fx.applyCurve).toHaveLength(96));

  for (const c of fx.applyCurve) {
    it(`matches the float build: ${c.curve}, ${c.normName}, ${c.profile}, mul ${c.mul}`, () => {
      const curve = CURVES[c.curve];
      const profile = c.profile === "rec2020" ? WORK_PROFILE : null;
      fx.inputs.applyCurve.forEach((t, k) => {
        const rgb = t as unknown as Vec3;
        const got = c.norm < 0 ? applyLegacyCurve(rgb, c.mul, curve) : applyNormCurve(rgb, c.norm, c.mul, curve, profile);
        for (let ch = 0; ch < 3; ch++) expect(got[ch], `input ${k} ch ${ch}`).toBe(fr(c.float[k * 3 + ch]));
      });
    });
  }

  it("dispatches as process_lut and process_fusion do: NONE is the per-channel legacy curve", () => {
    const rgb: Vec3 = [fr(0.4), fr(0.2), fr(0.05)];
    const curve = CURVES["S-curve (monotone hermite)"];
    expect(applyCurve(rgb, 1, curve, 0, WORK_PROFILE)).toEqual(applyLegacyCurve(rgb, 1, curve));
    for (let norm = 1; norm <= 6; norm++) expect(applyCurve(rgb, 1, curve, norm, WORK_PROFILE)).toEqual(applyNormCurve(rgb, norm, 1, curve, WORK_PROFILE));
  });
});

describe("dt_rgb_norm", () => {
  const rgb: Vec3 = [fr(0.5), fr(0.25), fr(0.125)];
  it("reads luminance off the work profile's Y row, or the camera luminance without one", () => {
    const y = WORK_PROFILE.matrixIn;
    expect(rgbNorm(rgb, 1, WORK_PROFILE)).toBeCloseTo(y[3] * 0.5 + y[4] * 0.25 + y[5] * 0.125, 7);
    expect(rgbNorm(rgb, 1, null)).toBeCloseTo(0.5 * 0.2225045 + 0.25 * 0.7168786 + 0.125 * 0.0606169, 7);
  });
  it("gives max, average, sum, norm and basic power, and the average for anything else", () => {
    expect(rgbNorm(rgb, 2, null)).toBe(0.5);
    expect(rgbNorm(rgb, 3, null)).toBeCloseTo(0.875 / 3, 7);
    expect(rgbNorm(rgb, 4, null)).toBe(0.875);
    expect(rgbNorm(rgb, 5, null)).toBeCloseTo(Math.hypot(0.5, 0.25, 0.125), 7);
    expect(rgbNorm(rgb, 6, null)).toBeCloseTo((0.125 + 0.015625 + 0.001953125) / (0.25 + 0.0625 + 0.015625), 7);
    expect(rgbNorm(rgb, 0, null)).toBe(rgbNorm(rgb, 3, null));
  });
});

// The C's own answers on NaN and infinities (group "nonFinite"). The
// transform never hands the curve one (its entry sanitiser makes NaN 0 and
// clamps to ±1e6), but the twin still answers as the C does, through x86's
// float-to-int conversion of NaN, which the twin emulates.
describe("non-finite input, as the C answers it", () => {
  const value = (v: number | string): number => (v === "NaN" ? Number.NaN : v === "Infinity" ? Infinity : v === "-Infinity" ? -Infinity : (v as number));
  const inputs = fx.nonFinite.inputs.map((t) => t.map(value) as unknown as Vec3);
  const curve = CURVES.identity;
  for (const [what, run] of [
    ["apply_legacy_curve", (rgb: Vec3) => applyLegacyCurve(rgb, 1, curve)],
    ["apply_curve, luminance", (rgb: Vec3) => applyNormCurve(rgb, 1, 1, curve, null)],
    ["apply_curve, max RGB", (rgb: Vec3) => applyNormCurve(rgb, 2, 1, curve, null)],
  ] as const) {
    it(what, () => {
      const want = fx.nonFinite.cases.find((c) => c.what === what)!.float.map((v) => value(v as number | string));
      const got = inputs.flatMap((rgb) => [...run(rgb)]);
      got.forEach((v, i) => expect(v, `${i}`).toBe(fr(want[i])));
    });
  }
});
