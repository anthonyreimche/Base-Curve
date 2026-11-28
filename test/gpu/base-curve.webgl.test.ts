// The transform on the real renderer. Run via `npm run test:gpu` (run.cjs
// copies this file into a SafeLight checkout and runs it under its headless
// Chromium + SwiftShader rig). What the CPU suite can't check:
//  • the program compiles and links with the host's namespacing and derived
//    uniforms, beside the built-in stages, on process versions 1 to 3;
//  • the curve the shader works out from its uniforms is the table the twin
//    samples, to one LUT step, for every spline type over every node set;
//  • over a grid of settings in each workflow mode, every patch of a chart
//    matches the twin.
//
// Tolerance. The shader evaluates the spline in float where the C keeps double
// intermediates, and its float entry matrix can move a value across a table
// index, so a sample may land one LUT step (1/65536) from the twin's: each
// patch's band is the twin's output with the index and the sample each moved
// by -1, 0 and +1. Beyond the band the GPU may differ by its float arithmetic
// against the twin's doubles in the post-process (the oracle's float and
// double builds differ by up to 2.45e-3 linear over its grid, the JzAzBz round
// trip at bright colours). The slack per mode is set over the measured worst
// distance outside the band on SwiftShader: curve alone 2.3e-6, mode 0 5.1e-7,
// mode 1 8.5e-4, mode 2 1.15e-3, mode 3 2.4e-4 (encoded values).

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolvePipelineFor } from "@/extensions/pipelines";
import { registerPipeline, unregisterExtension } from "@/extensions/registry";
import { bagForRender } from "@/extensions/transform-derive";
import type { WebGLRenderer } from "@/rendering/webgl/renderer";
import { builtinStages, floatImage, identityParams, pixelAt, rendererBuildError, toHalf, withRenderer } from "@/rendering/webgl/webgl.test-support";
import type { Vec3 } from "@bc/colour/mat3";
import { CATMULL_ROM, CUBIC_SPLINE, MONOTONE_HERMITE } from "@bc/curve/spline";
import { commitParams } from "@bc/derive";
import { BASE_CURVE_DEFAULTS, nodeKey, type BaseCurveParams } from "@bc/params";
import { fusionHook } from "@bc/fusion/hook";
import { BASE_CURVE_ID, baseCurveTransform } from "@bc/transform";
import { baseCurveEncoded } from "@bc/twin";
import raw from "@bc-test/reference/fixtures.json";

const EXT = "base-curve";
const AS_DRAWN = { encoding: "perceptual", primaries: "rec709" } as const;

interface Spline {
  name: string;
  type: number;
  nodes: [number, number][];
  interpolateSetOk: boolean;
}
const SPLINES = (raw as unknown as { splines: Spline[] }).splines.filter((s) => s.interpolateSetOk);

// With its fusion prepass, as the extension registers it; exposure_fusion is
// 0 throughout here, so the prepass stays dormant (fusion.webgl.test.ts runs it).
beforeAll(() => registerPipeline(EXT, baseCurveTransform(fusionHook())));
afterAll(() => unregisterExtension(EXT));

const bagOf = (values: Record<string, number>) => Object.fromEntries(Object.entries(values).map(([k, v]) => [`${BASE_CURVE_ID}.${k}`, v]));

function withNodes(nodes: [number, number][], type: number, over: Partial<BaseCurveParams> = {}): BaseCurveParams {
  const p: BaseCurveParams = { ...BASE_CURVE_DEFAULTS, node_count: nodes.length, curve_type: type, ...over };
  nodes.forEach(([x, y], k) => {
    p[nodeKey(k, "x")] = x;
    p[nodeKey(k, "y")] = y;
  });
  return p;
}

/** Each params' patches as the GPU draws them (encoded), one renderer for the lot. */
function render(patches: Vec3[], params: BaseCurveParams[], version: number): Vec3[][] {
  const pipeline = resolvePipelineFor(BASE_CURVE_ID);
  const chart = floatImage(patches.length * 4, 4, (x) => patches[Math.floor(x / 4)]);
  return withRenderer({ stages: [], pipeline, processVersionCap: 3 }, (r: WebGLRenderer) => {
    r.setImage(chart);
    r.setParams(identityParams({ processVersion: version, displayTransform: BASE_CURVE_ID }));
    return params.map((p) => {
      r.setContributedParams(bagForRender(pipeline, bagOf(p)));
      const f = r.readFloatFrame("pre-output", Infinity, AS_DRAWN);
      if (!f) throw new Error("readFloatFrame returned null");
      return patches.map((_, i) => pixelAt(f, i * 4 + 1, 1));
    });
  });
}

// The source is RGBA16F, so the twin takes the values the GPU holds.
const half3 = (v: Vec3): Vec3 => [toHalf(v[0]), toHalf(v[1]), toHalf(v[2])];

/** The twin's band for one patch: every combination of a one-step move of the index and of the sample. */
function band(lin: Vec3, p: BaseCurveParams): { lo: Vec3; hi: Vec3; mid: Vec3 } {
  const commit = commitParams(p);
  const lo: [number, number, number] = [Infinity, Infinity, Infinity];
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const index of [-1, 0, 1]) {
    for (const value of [-1, 0, 1]) {
      const v = baseCurveEncoded(half3(lin), commit, { index, value });
      for (let ch = 0; ch < 3; ch++) {
        lo[ch] = Math.min(lo[ch], v[ch]);
        hi[ch] = Math.max(hi[ch], v[ch]);
      }
    }
  }
  return { lo, hi, mid: baseCurveEncoded(half3(lin), commit) };
}

/** How far got lies outside the band, at worst over every patch and channel. */
function excess(got: Vec3[], patches: Vec3[], p: BaseCurveParams): { worst: number; at: string } {
  let worst = 0;
  let at = "";
  got.forEach((g, i) => {
    const b = band(patches[i], p);
    for (let ch = 0; ch < 3; ch++) {
      const out = Math.max(b.lo[ch] - g[ch], g[ch] - b.hi[ch], 0);
      if (!(out <= worst)) {
        worst = Number.isNaN(g[ch]) ? Infinity : out;
        at = `patch ${i} ch ${ch}: gpu ${g[ch]} twin ${b.mid[ch]} band [${b.lo[ch]}, ${b.hi[ch]}]`;
      }
    }
  });
  return { worst, at };
}

describe("the transform", () => {
  it("compiles beside the built-in stages on every process version", () => {
    expect(rendererBuildError({ stages: builtinStages(), pipeline: resolvePipelineFor(BASE_CURVE_ID), processVersionCap: 3 })).toBeNull();
  });
});

// A grey ramp through every valid oracle node set and spline type in display
// mode without a look: process_lut's gate is shut, so the output is the curve
// alone (in Rec.2020, grey stays grey).
describe("the curve on the GPU", () => {
  const RAMP: Vec3[] = Array.from({ length: 72 }, (_, k): Vec3 => {
    const v = k < 64 ? (k / 63) ** 2 * 1.02 : 1 + (k - 63) * 0.4;
    return [v, v, v];
  });
  RAMP.push([0.5 / 65536, 0.5 / 65536, 0.5 / 65536], [3 / 65536, 3 / 65536, 3 / 65536]);

  it("is the twin's table to one LUT step, every type, every node set", () => {
    const params = SPLINES.map((s) => withNodes(s.nodes, s.type, { workflow_mode: 0 }));
    const failures: string[] = [];
    for (const version of [2, 3]) {
      const frames = render(RAMP, params, version);
      frames.forEach((got, k) => {
        const name = SPLINES[k].name;
        const { worst, at } = excess(got, RAMP, params[k]);
        if (!(worst < 1e-5)) failures.push(`${name} v${version} ${at}`);
      });
    }
    expect(failures).toEqual([]);
  });
});

const PATCHES: Vec3[] = [
  [0.0018, 0.0018, 0.0018], [0.018, 0.018, 0.018], [0.18, 0.18, 0.18], [0.5, 0.5, 0.5], [1, 1, 1], [4, 4, 4], [16, 16, 16],
  [1.5, 0.1, 0.05], [0.05, 1.2, 0.1], [0.1, 0.2, 3.0], [-0.2, 0.6, -0.1], [0.45, 0.3, 0.22], [0.02, 0.01, 0.03],
  [0.9, 0.75, 0.15], [0.12, 0.35, 0.6], [2.5, 1.8, 1.2], [0.3, 0.05, 0.25], [0.0004, 0.0003, 0.0002],
];

const S_CURVE: [number, number][] = [[0, 0], [0.25, 0.15], [0.5, 0.5], [0.75, 0.88], [1, 1]];
const NIKON_D7000: [number, number][] = [[0, 0], [0.001943, 0.00304], [0.019814, 0.02881], [0.080784, 0.210476], [0.1457, 0.383873], [0.295961, 0.654041], [0.651915, 0.952819], [1, 1]];
const SHORT: [number, number][] = [[0, 0], [0.5, 0.6], [0.8, 0.85]];
const GAMUT = { gamut_threshold_c: 0.25, gamut_threshold_m: 0.1, gamut_threshold_y: 0.3, gamut_limit_c: 0.35, gamut_limit_m: 0.15, gamut_limit_y: 0.5 };

const p = (over: Partial<BaseCurveParams>): BaseCurveParams => ({ ...BASE_CURVE_DEFAULTS, ...over });

const SCENE = (mode: number): [string, BaseCurveParams][] => {
  const lift = mode === 3 ? 0 : 1;
  const m = (over: Partial<BaseCurveParams>) => p({ workflow_mode: mode, shadow_lift: lift, ...over });
  return [
    ["defaults", m({})],
    ["highlight gain 0.4", m({ highlight_gain: 0.4 })],
    ["highlight gain 1.7", m({ highlight_gain: 1.7 })],
    ["shadow correction 0.4", m({ shadow_lift: 0.4 })],
    ["shadow correction 1.6", m({ shadow_lift: 1.6 })],
    ["ucs -0.5", m({ ucs_saturation_balance: -0.5 })],
    ["saturation boost 0.8", m({ saturation_boost: 0.8 })],
    ["saturation boost -0.6, ucs 0", m({ saturation_boost: -0.6, ucs_saturation_balance: 0 })],
    ["gamut 0.8, thresholds and limits", m({ gamut_strength: 0.8, ...GAMUT })],
    ["purity 0.7 on gamut 0.6", m({ purity_boost: 0.7, gamut_strength: 0.6 })],
    ["highlight hue/sat 0.6", m({ highlight_corr: 0.6 })],
    ["highlight hue/sat -1", m({ highlight_corr: -1 })],
    ["roll-off 1", m({ use_rolloff: 1 })],
    ["contrast 1.2", m({ contrast_brilliance_power: 1.2 })],
    ["contrast 0.8", m({ contrast_brilliance_power: 0.8 })],
    ["sRGB luminance", m({ color_space: 0 })],
    ["look 5 at 0.6", m({ color_look: 5, look_opacity: 0.6 })],
    ["look 10", m({ color_look: 10 })],
    ["S-curve, luminance", withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: mode, shadow_lift: lift, preserve_colors: 1 })],
    ["camera curve, norm RGB", withNodes(NIKON_D7000, CUBIC_SPLINE, { workflow_mode: mode, shadow_lift: lift, preserve_colors: 5 })],
    ["everything", m({ highlight_gain: 1.5, shadow_lift: 0.7, ucs_saturation_balance: 0.5, saturation_boost: 0.6, gamut_strength: 0.8,
      highlight_corr: -0.6, color_space: 1, color_look: 7, look_opacity: 0.5, use_rolloff: 0.8, contrast_brilliance_power: 1.15, purity_boost: 0.4, ...GAMUT })],
  ];
};

const DISPLAY: [string, BaseCurveParams][] = [
  ["defaults", p({ workflow_mode: 0 })],
  ["S-curve, legacy", withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: 0 })],
  ["camera curve, luminance", withNodes(NIKON_D7000, CUBIC_SPLINE, { workflow_mode: 0, preserve_colors: 1 })],
  ["Catmull-Rom, max RGB", withNodes(S_CURVE, CATMULL_ROM, { workflow_mode: 0, preserve_colors: 2 })],
  ["S-curve, average RGB", withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: 0, preserve_colors: 3 })],
  ["S-curve, sum RGB", withNodes(S_CURVE, CUBIC_SPLINE, { workflow_mode: 0, preserve_colors: 4 })],
  ["S-curve, basic power", withNodes(S_CURVE, MONOTONE_HERMITE, { workflow_mode: 0, preserve_colors: 6 })],
  ["last node x < 1", withNodes(SHORT, CUBIC_SPLINE, { workflow_mode: 0 })],
  ["look 3 (the gate opens)", p({ workflow_mode: 0, color_look: 3 })],
  ["look 8 at 0.4, roll-off 1", p({ workflow_mode: 0, color_look: 8, look_opacity: 0.4, use_rolloff: 1 })],
  ["scene fields neutralised", p({ workflow_mode: 0, highlight_gain: 0.2, shadow_lift: 1.8, gamut_strength: 1, saturation_boost: 1 })],
];

// The slack over the band, per mode (see the header).
const MODES: [number, [string, BaseCurveParams][], number][] = [
  [0, DISPLAY, 1e-5],
  [1, SCENE(1), 1.5e-3],
  [2, SCENE(2), 2e-3],
  [3, SCENE(3), 5e-4],
];

describe("every workflow mode on the GPU", () => {
  for (const [mode, cases, slack] of MODES) {
    it(`matches the twin over the chart: mode ${mode}`, () => {
      const params = cases.map(([, c]) => c);
      for (const version of [2, 3]) {
        const frames = render(PATCHES, params, version);
        frames.forEach((got, k) => {
          const e = excess(got, PATCHES, params[k]);
          expect(e.worst, `${cases[k][0]} v${version} ${e.at}`).toBeLessThan(slack);
        });
      }
    });
  }
});

// 0.18 linear Rec.709 grey, sRGB-encoded, at each mode's defaults: twin.test.ts
// pins the twin's; the GPU reads the half-float 0.17993, a step darker.
describe("mid grey on the GPU", () => {
  it("is the twin's in every mode", () => {
    const grey: Vec3[] = [[0.18, 0.18, 0.18]];
    const at = [p({ workflow_mode: 0 }), p({ workflow_mode: 1, shadow_lift: 1 }), p({ workflow_mode: 2, shadow_lift: 1 }), p({})];
    const want = [0.461347, 0.602465, 0.601805, 0.617745];
    render(grey, at, 3).forEach((got, k) => {
      for (let ch = 0; ch < 3; ch++) expect(Math.abs(got[0][ch] - want[k]), `mode ${k}`).toBeLessThan(1e-3);
    });
  });
});
