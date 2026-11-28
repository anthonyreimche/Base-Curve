// apply_postprocess against the oracle (group "postprocess"): 51 settings in
// each of the four workflow modes, over 36 pixels, without a work profile and
// with darktable's linear Rec.2020 one. The twin runs in doubles, as the
// double build does, and matches it to rounding; against the float build
// (darktable's own numbers) it is within the gap float rounding opens, which
// the JzAzBz round trip (an x^134 and its inverse) is what widens.

import { describe, expect, it } from "vitest";
import type { Vec3 } from "../src/colour/mat3";
import { WORK_PROFILE } from "../src/colour/work-profile";
import { commitParams, lumCoeffs } from "../src/derive";
import { applyPostprocess } from "../src/postprocess/twin";
import { paramsFromFixture, type FixtureParams } from "./support/fixture-params";
import raw from "./reference/fixtures.json";

interface Case {
  name: string;
  mode: number;
  params: FixtureParams;
  none: { float: number[]; double: number[] };
  rec2020: { float: number[]; double: number[] };
}
const fx = raw as unknown as {
  postprocess: Case[];
  inputs: { postprocess: number[][] };
  nonFinite: { inputs: (number | string)[][]; cases: { what: string; float: (number | string)[]; double: (number | string)[] }[] };
};
const inputs = fx.inputs.postprocess as unknown as Vec3[];

// The double fixtures are rounded to 12 significant digits; libm's pow, cbrt,
// exp and hypot may each land an ulp from V8's, and the x^134 in JzAzBz
// magnifies an ulp a few hundred times. Measured worst: 1.1e-12.
const DOUBLE_TOLERANCE = 1e-11;
// What the float build's own float rounding moves an output by over this grid
// (the JzAzBz round trip at the brightest inputs). Measured worst: 2.45e-3.
const FLOAT_TOLERANCE = 3e-3;

function run(c: Case, profile: "none" | "rec2020"): number[] {
  const { data } = commitParams(paramsFromFixture(c.params));
  const lum = lumCoeffs(data.color_space);
  return inputs.flatMap((rgb) => [...applyPostprocess(rgb, data, profile === "rec2020" ? WORK_PROFILE : null, lum)]);
}

describe("apply_postprocess", () => {
  const worst = { double: 0, float: 0 };
  for (const mode of [0, 1, 2, 3]) {
    describe(`mode ${mode}`, () => {
      for (const c of fx.postprocess.filter((p) => p.mode === mode)) {
        for (const profile of ["none", "rec2020"] as const) {
          it(`${c.name}, ${profile === "none" ? "no work profile" : "work profile"}`, () => {
            const got = run(c, profile);
            got.forEach((v, i) => {
              const d = Math.abs(v - c[profile].double[i]);
              const fl = Math.abs(v - c[profile].float[i]);
              worst.double = Math.max(worst.double, d);
              worst.float = Math.max(worst.float, fl);
              expect(d, `pixel ${Math.floor(i / 3)} ch ${i % 3} (double)`).toBeLessThan(DOUBLE_TOLERANCE);
              expect(fl, `pixel ${Math.floor(i / 3)} ch ${i % 3} (float)`).toBeLessThan(FLOAT_TOLERANCE);
            });
          });
        }
      }
    });
  }
  it("stays within both tolerances over the whole grid", () => {
    expect(worst.double).toBeLessThan(DOUBLE_TOLERANCE);
    expect(worst.float).toBeLessThan(FLOAT_TOLERANCE);
  });

  it("ends inside [0, 1] for every finite input", () => {
    for (const c of fx.postprocess) {
      for (const v of run(c, "rec2020")) {
        expect(v).toBeGreaterThanOrEqual(-1e-12);
        expect(v).toBeLessThanOrEqual(1 + 1e-12);
      }
    }
  });
});

// Step 0 is upstream's fmaxf(-1e6, fminf(x, 1e6)): an infinity clamps to ±1e6
// and a NaN becomes 1e6 (fminf drops the NaN). The twin of apply_postprocess
// answers the same (group "nonFinite"). The transform never shows it a NaN: its
// entry sanitiser (PTM's ptmSanitise) makes NaN 0 first, a departure from
// upstream that twin.test.ts covers.
describe("apply_postprocess on non-finite input", () => {
  const value = (v: number | string): number => (v === "NaN" ? Number.NaN : v === "Infinity" ? Infinity : v === "-Infinity" ? -Infinity : (v as number));
  const nf = fx.nonFinite.inputs.map((t) => t.map(value) as unknown as Vec3);
  for (const mode of [0, 1, 2, 3]) {
    it(`mode ${mode} answers as the double build`, () => {
      const want = fx.nonFinite.cases.find((c) => c.what === `apply_postprocess, mode ${mode}`)!.double.map(value);
      const { data } = commitParams(paramsFromFixture({ ...(fx.postprocess.find((p) => p.mode === mode && p.name === "defaults")!.params) }));
      const got = nf.flatMap((rgb) => [...applyPostprocess(rgb, data, null, lumCoeffs(data.color_space))]);
      got.forEach((v, i) => expect(Math.abs(v - want[i]), `${i}`).toBeLessThan(1e-9));
    });
  }
});
