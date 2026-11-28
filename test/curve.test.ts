// The curve twin against libre-dt-lab's own C (test/reference/fixtures.json,
// group "splines"): interpolate_set, CurveDataSample's 65536 samples and the
// extrapolation commit_params fits, for three spline types over fourteen node
// sets. The twin rounds to float wherever the C stores a float and keeps the
// double intermediates the C's double literals make, so it is compared with
// the float build exactly; the double build is the oracle's own check on how
// much float rounding moves a sample (tableDoubleDiffers).

import { describe, expect, it } from "vitest";
import { buildCurve, curveSample, curveTable, lookup } from "../src/curve/lut";
import { CATMULL_ROM, CUBIC_SPLINE, MONOTONE_HERMITE, interpolateSet, interpolateVal } from "../src/curve/spline";
import raw from "./reference/fixtures.json";

type Node = [number, number];
interface Spline {
  name: string;
  type: number;
  nodes: Node[];
  interpolateSetOk: boolean;
  indices: number[];
  table: number[];
  tableDoubleDiffers: [number, number, number][];
  coeffs: { float: number[]; double: number[] };
  values: { float: number[]; double: number[] };
}
const fx = raw as unknown as { splines: Spline[]; inputs: { curveValues: number[] } };
const fr = Math.fround;
const valid = fx.splines.filter((s) => s.interpolateSetOk);

// The fit's logf and the extrapolation's powf are the libm calls: the twin
// takes them as Math.log and Math.pow rounded to float, which agree with
// MinGW's on every fixture here, so the coefficients and values are compared
// bit for bit.

describe("CurveDataSample, sample by sample", () => {
  it("covers the valid fixtures of every type", () => {
    expect(valid.length).toBe(39);
    expect(new Set(valid.map((s) => s.type))).toEqual(new Set([CUBIC_SPLINE, CATMULL_ROM, MONOTONE_HERMITE]));
  });

  for (const s of fx.splines.filter((c) => c.interpolateSetOk)) {
    it(`matches every sampled index: ${s.name}`, () => {
      const c = buildCurve(s.nodes, s.type);
      const got = s.indices.map((i) => curveSample(c, i));
      const wrong = s.indices.filter((_, k) => got[k] !== s.table[k]);
      expect(wrong, s.name).toEqual([]);
    });
  }

  // Where the float and double builds disagree, the twin is the float build's:
  // it rounds where darktable rounds.
  it("follows the float build where the double build samples differently", () => {
    const differing = valid.filter((s) => s.tableDoubleDiffers.length > 0);
    expect(differing.length).toBeGreaterThan(0);
    for (const s of differing) {
      const c = buildCurve(s.nodes, s.type);
      for (const [i, float] of s.tableDoubleDiffers) expect(curveSample(c, i), `${s.name} ${i}`).toBe(float);
    }
  });

  // The natural cubic through nodes 1.2e-7 apart swings to ~1e5 between them; C's
  // int conversion of v · 65535 then overflows, which x86 makes INT_MIN and the
  // clamp 0. The oracle runs on x86, and the GLSL answers the same.
  it("reads 0 where the sample's int conversion overflows, as x86 does", () => {
    const c = buildCurve([[0, 0], [0.5, 0.4], [0.50000012, 0.7], [1, 1]], CUBIC_SPLINE);
    expect(interpolateVal(c.x, fr(40000 * fr(1 / 65535)), c.y, c.coeffs, CUBIC_SPLINE)).toBeGreaterThan(1e5);
    expect(curveSample(c, 40000)).toBe(0);
  });

  it("stores each sample over 65536, so a node at y = 1 reads 65535/65536", () => {
    const c = buildCurve([[0, 0], [1, 1]], CUBIC_SPLINE);
    expect(curveTable(c, 65535)).toBe(65535 / 65536);
    expect(curveTable(c, 0)).toBe(0);
  });
});

describe("the extrapolation coefficients (dt_iop_estimate_exp)", () => {
  for (const s of valid) {
    it(`matches the float build's: ${s.name}`, () => {
      const c = buildCurve(s.nodes, s.type);
      expect(c.unbounded).toEqual(s.coeffs.float.map(fr));
    });
  }
});

describe("the lookup apply_legacy_curve does", () => {
  for (const s of valid) {
    it(`matches the float build over the curve inputs: ${s.name}`, () => {
      const c = buildCurve(s.nodes, s.type);
      fx.inputs.curveValues.forEach((v, k) => expect(Math.max(lookup(c, fr(v)), 0), `${s.name} v=${v}`).toBe(fr(s.values.float[k])));
    });
  }

  it("switches to the extrapolation at 1.0, not at the last node (spec 7.6)", () => {
    const c = buildCurve([[0, 0], [0.3, 0.4], [0.6, 0.7], [0.8, 0.9]], CUBIC_SPLINE);
    // flat at the last node's sample between xm and 1, then y0 (v / xm)^g
    const last = Math.trunc(fr(fr(0.9) * 65535)) / 65536;
    expect(lookup(c, 0.9)).toBe(last);
    expect(lookup(c, fr(0.999999))).toBe(last);
    expect(lookup(c, 1)).toBeCloseTo(c.unbounded[1] * Math.pow(c.unbounded[0], c.unbounded[2]), 6);
    expect(lookup(c, 1) - last).toBeGreaterThan(0.05);
  });

  it("reads index 0 for anything below 1/65536 and for negatives", () => {
    const c = buildCurve([[0, 0], [1, 1]], CUBIC_SPLINE);
    expect(lookup(c, 1 / 70000)).toBe(0);
    expect(lookup(c, -0.25)).toBe(0);
    expect(lookup(c, 1 / 65536)).toBe(1 / 65536);
  });
});

describe("the node guard", () => {
  // Upstream's interpolate_set refuses equal x, CurveDataSample returns early
  // and the LUT keeps whatever it held (the oracle zero-fills it; darktable's
  // is uninitialised malloc). The port drops a node whose x isn't above the
  // previous kept one before building anything, so it draws the curve without it.
  const invalid = fx.splines.filter((s) => !s.interpolateSetOk);

  it("is what the invalid fixtures are, and upstream leaves those tables empty", () => {
    expect(invalid.map((s) => s.name.split(",")[0])).toEqual(["equal x (invalid)", "equal x (invalid)", "equal x (invalid)"]);
    for (const s of invalid) expect(s.table.every((v) => v === 0)).toBe(true);
  });

  for (const s of invalid) {
    it(`draws the curve without the repeated node: ${s.name}`, () => {
      const kept = s.nodes.filter((n, k) => k === 0 || n[0] > s.nodes[k - 1][0]);
      expect(kept).toHaveLength(s.nodes.length - 1);
      const c = buildCurve(s.nodes, s.type);
      const ref = buildCurve(kept, s.type);
      expect(c.x).toEqual(ref.x);
      for (const i of s.indices) expect(curveSample(c, i)).toBe(curveSample(ref, i));
    });
  }

  it("drops a node behind its predecessor, keeping the earlier one", () => {
    const c = buildCurve([[0, 0], [0.6, 0.5], [0.4, 0.3], [1, 1]], MONOTONE_HERMITE);
    expect(c.x).toEqual([0, fr(0.6), 1]);
    expect(c.y).toEqual([0, 0.5, 1]);
  });

  // CurveDataSample's own zero-anchor case: the straight line across the box.
  it("draws the identity line when fewer than two nodes remain", () => {
    for (const nodes of [[], [[0.3, 0.6]]] as Node[][]) {
      const c = buildCurve(nodes, CUBIC_SPLINE);
      expect(c.x).toEqual([0, 1]);
      expect(c.y).toEqual([0, 1]);
      expect(curveSample(c, 32768)).toBe(32768);
    }
  });
});

describe("interpolate_set and interpolate_val", () => {
  it("refuses fewer than two nodes and non-increasing x, as upstream does", () => {
    for (const type of [CUBIC_SPLINE, CATMULL_ROM, MONOTONE_HERMITE]) {
      expect(interpolateSet([0.5], [0.5], type)).toBeNull();
      expect(interpolateSet([0, 0.5, 0.5, 1], [0, 0.4, 0.7, 1], type)).toBeNull();
      expect(interpolateSet([0, 1], [0, 1], type)).not.toBeNull();
    }
  });

  it("gives the natural spline's zero end curvatures, and a straight line through collinear nodes", () => {
    const ypp = interpolateSet([0, 0.25, 0.5, 1], [0, 0.4, 0.6, 0.8], CUBIC_SPLINE)!;
    expect(ypp).toHaveLength(4);
    expect(ypp[0]).toBe(0);
    expect(ypp[3]).toBe(0);
    const line = interpolateSet([0, 0.5, 1], [0, 0.5, 1], CUBIC_SPLINE)!;
    expect(line).toEqual([0, 0, 0]);
    expect(interpolateVal([0, 0.5, 1], fr(0.3), [0, 0.5, 1], line, CUBIC_SPLINE)).toBe(fr(0.3));
  });

  // curve_tools.c L418-446: the limiter runs i = 0 … n-1 against m[n] = 0, an extra slot.
  it("runs the monotone Hermite limiter to n-1 against a zero m[n]", () => {
    const m = interpolateSet([0, 0.1, 0.2], [0, 0.01, 0.9], MONOTONE_HERMITE)!;
    expect(m).toHaveLength(4);
    expect(m[3]).toBe(0);
    const delta = fr(fr(0.9 - fr(0.01)) / fr(fr(0.2) - fr(0.1)));
    // alpha = m[2] / delta = 1 there, so tau stays at 1 and m[2] is delta itself
    expect(m[2]).toBe(delta);
    // a steep last interval rescales the tangents before it, not m[n]
    const steep = interpolateSet([0, 0.5, 0.51], [0, 0.5, 0.6], MONOTONE_HERMITE)!;
    expect(steep).toHaveLength(4);
    expect(steep[0]).toBeCloseTo(3 / Math.sqrt(31.25), 6);
    expect(steep[3]).toBe(0);
  });

  it("makes flat runs flat in the monotone Hermite (|delta| below 2·FLT_MIN)", () => {
    const m = interpolateSet([0, 0.3, 0.6, 1], [0, 0.5, 0.5, 1], MONOTONE_HERMITE)!;
    expect(m[1]).toBe(0);
    expect(m[2]).toBe(0);
  });

  it("gives Catmull-Rom's central differences", () => {
    const m = interpolateSet([0, 0.25, 1], [0, 0.5, 1], CATMULL_ROM)!;
    expect(m).toEqual([2, 1, fr(fr(0.5) / fr(0.75))]);
  });
});
