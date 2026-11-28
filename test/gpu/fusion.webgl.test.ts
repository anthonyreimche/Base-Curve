// Exposure fusion on the real renderer (run via `npm run test:gpu`). What the
// CPU suite can't check:
//  - the prepass compiles, runs its 19 regioned draws over the two banks and
//    hands pipelineToDisplay the fused colour, at sizes where a single-bank
//    atlas wouldn't fit three exposures (257 × 257), at two levels and at seven;
//  - that colour is the atlas model's (test/reference/fusion-gpumodel.ts),
//    and so the D-form twin's to half-float tolerance, over the settings;
//  - the transform post-processes it as the twins say, at process versions 1,
//    2 and 3, and fuses the image as edited up to the transform;
//  - without float targets the transform draws the curve from lin at full
//    precision (core's slTransformPassValid is false), post-processed as
//    fusion asks, and so follows every edit ahead of it;
//  - it is dormant at exposure_fusion 0 (0.4 in the bag too), 1.6 fuses as
//    2 does, and a post-process edit doesn't rerun it while an edit ahead of
//    the transform does.
//
// Tolerances. The GPU stores what the model stores (half floats, rounded by
// the same bit arithmetic), but its float arithmetic isn't the model's: a
// sum in another order, an FMA, exp2 for powf, the curve a LUT step off
// (base-curve.webgl.test.ts). Each can move a value across a half-float
// rounding boundary, one half ulp (2^-11 relative) of the value stored, and
// that ulp travels through the levels below. So the GPU is held to the
// model within a few half ulps, relative to max(1, |value|), and to the
// D-form twin within the model's own half-float distance (fusion-atlas.test.ts)
// plus that. The measured figures are in each test.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolvePipelineFor } from "@/extensions/pipelines";
import { registerPipeline, unregisterExtension } from "@/extensions/registry";
import type { PipelineContribution } from "@/extensions/types";
import { bagForRender } from "@/extensions/transform-derive";
import type { WebGLRenderer } from "@/rendering/webgl/renderer";
import { basicStages, freshContext, glHarness, identityParams, toHalf, withRenderer } from "@/rendering/webgl/webgl.test-support";
import type { DevelopParams } from "@/catalog/develop-params";
import { apply, type Vec3 } from "@bc/colour/mat3";
import { REC2020_TO_REC709, REC709_TO_REC2020 } from "@bc/colour/profiles";
import { WORK_PROFILE } from "@bc/colour/work-profile";
import { applyCurve } from "@bc/curve/apply";
import { commitParams, lumCoeffs } from "@bc/derive";
import { fuseDForm, fusionSettings } from "@bc/fusion/dform";
import { fusionHook } from "@bc/fusion/hook";
import { fusionLevels, fusionRad } from "@bc/fusion/layout";
import { encodeSrgb } from "@bc/glsl/common";
import type { BaseCurveParams } from "@bc/params";
import { applyPostprocess } from "@bc/postprocess/twin";
import { BASE_CURVE_ID, baseCurveTransform } from "@bc/transform";
import { runAtlas } from "@bc-test/reference/fusion-gpumodel";
import { syntheticImage } from "@bc-test/reference/synthetic.mjs";
import { caseParams } from "@bc-test/support/fusion-cases";

const EXT = "base-curve";
const AS_DRAWN = { encoding: "perceptual", primaries: "rec709" } as const;
const VERSION = 3;

// The same transform, returning the passes' result as it is: the fused
// colour in the working space, before the post-process.
const PROBE_ID = "base-curve.fusion-probe";
const probe = (): PipelineContribution => ({
  ...baseCurveTransform(fusionHook()),
  id: PROBE_ID,
  name: "Base Curve fusion probe",
  glsl: "vec3 pipelineToDisplay(vec3 lin) { return slTransformPass; }",
});

// The image as the transform receives it: lin, with nothing between (Base
// Curve skips the core curve and shoulder too).
const LIN_ID = "base-curve.lin-probe";
const LIN_PROBE: PipelineContribution = {
  id: LIN_ID,
  name: "Base Curve lin probe",
  glsl: "vec3 pipelineToDisplay(vec3 lin) { return lin; }",
  skipBaseCurve: true,
  skipToneShoulder: true,
};

beforeAll(() => {
  registerPipeline(EXT, baseCurveTransform(fusionHook()));
  registerPipeline(EXT, probe());
  registerPipeline(EXT, LIN_PROBE);
});
afterAll(() => unregisterExtension(EXT));

const bagOf = (id: string, values: BaseCurveParams) => Object.fromEntries(Object.entries(values).map(([k, v]) => [`${id}.${k}`, v]));

interface Scene {
  width: number;
  height: number;
  /** Linear Rec.709, RGBA, as the source holds it (half floats). */
  lin: Float32Array;
  /** The working-space input the passes compute from it. */
  work: Float32Array;
  /** The decoded source's size, for rad. */
  sourceWidth: number;
  sourceHeight: number;
}

// The oracle's synthetic image as linear Rec.709: up to 12, saturated patches, a ramp.
function scene(width: number, height: number, source?: [number, number]): Scene {
  const raw = syntheticImage(width, height);
  const lin = new Float32Array(raw.length);
  const work = new Float32Array(raw.length);
  for (let p = 0; p < width * height; p++) {
    const v: Vec3 = [toHalf(raw[4 * p]), toHalf(raw[4 * p + 1]), toHalf(raw[4 * p + 2])];
    lin.set([...v, 1], 4 * p);
    work.set([...apply(REC709_TO_REC2020, v).map(Math.fround), 1], 4 * p);
  }
  return { width, height, lin, work, sourceWidth: source?.[0] ?? width, sourceHeight: source?.[1] ?? height };
}

const halfBits = new DataView(new ArrayBuffer(4));
/** A float as IEEE half bits, round to nearest even: what a float16 cache entry holds. */
function toHalfBits(v: number): number {
  halfBits.setFloat32(0, v);
  const x = halfBits.getUint32(0);
  const sign = (x >>> 16) & 0x8000;
  const exp = ((x >>> 23) & 0xff) - 127 + 15;
  let mant = x & 0x7fffff;
  if (exp <= 0) {
    if (exp < -10) return sign;
    mant |= 0x800000;
    const shift = 14 - exp;
    const half = mant >>> shift;
    const rem = mant & ((1 << shift) - 1);
    const mid = 1 << (shift - 1);
    return sign | (half + (rem > mid || (rem === mid && (half & 1)) ? 1 : 0));
  }
  const half = (exp << 10) | (mant >>> 13);
  const rem = mant & 0x1fff;
  return sign | (half + (rem > 0x1000 || (rem === 0x1000 && (half & 1)) ? 1 : 0));
}

/** The scene as setImage takes it: a float16 cache entry, display-referred,
 *  so core's clipped-channel reconstruction (0.98 on a RAW's linear source)
 *  leaves the highlights above 1 as they are; fullWidth gives rad its source. */
function sourceOf(s: Scene) {
  const data = new Uint16Array(s.lin.length);
  for (let i = 0; i < s.lin.length; i++) data[i] = toHalfBits(s.lin[i]);
  return {
    kind: "float16" as const,
    data,
    width: s.width,
    height: s.height,
    fullWidth: s.sourceWidth,
    fullHeight: s.sourceHeight,
    displayReferred: true as const,
  };
}

/** Each params' frame as `id` draws it, RGB top-down, one renderer for the lot. */
function render(id: string, s: Scene, params: BaseCurveParams[], over?: (r: WebGLRenderer) => void): Float32Array[] {
  const pipeline = resolvePipelineFor(id);
  return withRenderer({ stages: [], pipeline, processVersionCap: 3 }, (r) => {
    r.setImage(sourceOf(s));
    r.setParams(identityParams({ processVersion: VERSION, displayTransform: id }));
    over?.(r);
    return params.map((p) => {
      r.setContributedParams(bagForRender(pipeline, bagOf(id, p)));
      const f = r.readFloatFrame("pre-output", Infinity, AS_DRAWN);
      if (!f) throw new Error("readFloatFrame returned null");
      expect([f.width, f.height]).toEqual([s.width, s.height]);
      const rgb = new Float32Array(3 * s.width * s.height);
      for (let k = 0; k < s.width * s.height; k++) rgb.set(f.data.subarray(4 * k, 4 * k + 3), 3 * k);
      return rgb;
    });
  });
}

const levelsOf = (s: Scene) => fusionLevels(s.width, s.height, fusionRad(s.width, s.height, s.sourceWidth, s.sourceHeight));

interface Worst {
  worst: number;
  p99: number;
  at: string;
}

function distance(got: Float32Array, want: Float32Array, width: number): Worst {
  const errs: number[] = [];
  let worst = 0;
  let at = "";
  for (let i = 0; i < want.length; i++) {
    const e = Number.isNaN(got[i]) ? Infinity : Math.abs(got[i] - want[i]) / Math.max(1, Math.abs(want[i]));
    errs.push(e);
    if (e > worst) {
      worst = e;
      const p = Math.floor(i / 3);
      at = `(${p % width}, ${Math.floor(p / width)}) ch ${i % 3}: gpu ${got[i]} want ${want[i]}`;
    }
  }
  errs.sort((a, b) => a - b);
  return { worst, p99: errs[Math.floor(errs.length * 0.99)], at };
}

const base = { curve: "identity", fusion: 2, stops: 1, bias: 0, preserve: 0, mode: 0 };
type Spec = Partial<typeof base>;
const SWEEP: [string, Spec][] = [
  ["three exposures", {}],
  ["two exposures", { fusion: 1 }],
  ["bias -1", { bias: -1 }],
  ["bias 1", { bias: 1 }],
  ["stops 0.5", { stops: 0.5 }],
  ["stops 2", { stops: 2 }],
  ["S-curve", { curve: "S-curve" }],
  ["luminance", { preserve: 1 }],
  ["mode 3", { mode: 3 }],
  ["S-curve, luminance, mode 3, two exposures", { curve: "S-curve", preserve: 1, mode: 3, fusion: 1 }],
];
const paramsOf = (spec: Spec) => caseParams({ ...base, ...spec });

// Measured on SwiftShader, relative to max(1, |value|), the GPU against the
// model: worst 2.6e-3 (300 x 200, stops 2), under 1.0e-3 in every other case
// (two to four half ulps, the 64 x 48 sweep 7.7e-4 to 9.8e-4); 99th
// percentile 4.9e-4 at most, under 6.1e-5 in most cases. Against the D-form
// the GPU stays within the model's own distance (up to 5.8e-3 at 257 x 257)
// plus that.
const GPU_MODEL = 5e-3;
const GPU_MODEL_P99 = 1e-3;

function checkFused(s: Scene, cases: [string, Spec][]): string[] {
  const params = cases.map(([, spec]) => paramsOf(spec));
  const frames = render(PROBE_ID, s, params);
  const levels = levelsOf(s);
  const failures: string[] = [];
  frames.forEach((got, k) => {
    const settings = fusionSettings(commitParams(params[k]), WORK_PROFILE);
    const model = runAtlas(s.work, s.width, s.height, settings, levels, "half");
    const dform = fuseDForm(s.work, s.width, s.height, settings, levels);
    const m = distance(got, model.fused, s.width);
    const d = distance(got, dform, s.width);
    const md = distance(model.fused, dform, s.width);
    const note = `${s.width}x${s.height} L${levels} ${cases[k][0]}: model ${m.worst.toExponential(2)} (p99 ${m.p99.toExponential(2)}) dform ${d.worst.toExponential(2)} [model-dform ${md.worst.toExponential(2)}]`;
    console.log(note);
    if (!(m.worst < GPU_MODEL && m.p99 < GPU_MODEL_P99 && d.worst < md.worst + GPU_MODEL)) failures.push(`${note} at ${m.at}`);
  });
  return failures;
}

describe("the fused colour on the GPU", () => {
  it("is the atlas model's at 64 × 48 (four levels), over the settings", () => {
    expect(checkFused(scene(64, 48), SWEEP)).toEqual([]);
  });

  // Single-bank three-exposure storage would need 103 % of this frame (review §1.3).
  it("is the atlas model's at 257 × 257, seven levels", () => {
    expect(checkFused(scene(257, 257), [SWEEP[0], SWEEP[1], SWEEP[8]])).toEqual([]);
  });

  it("is the atlas model's at 300 × 200, seven levels", () => {
    expect(checkFused(scene(300, 200), [SWEEP[0], SWEEP[3], SWEEP[5], SWEEP[9]])).toEqual([]);
  });

  // A pass of 64 × 48 out of a 5462 px source: rad 3, two levels.
  it("is the atlas model's at two levels, rad from the source's size", () => {
    const s = scene(64, 48, [5462, 4096]);
    expect(levelsOf(s)).toBe(2);
    expect(checkFused(s, [SWEEP[0], SWEEP[1], SWEEP[5]])).toEqual([]);
  });
});

// The whole transform: the fused colour, apply_postprocess ungated, Rec.709,
// encoded. The twin post-processes the model's fused colour; beyond the
// fused colour's own distance (above, through the post-process's slope) the
// GPU differs by the post-process's float arithmetic, as in
// base-curve.webgl.test.ts. Measured worst (encoded, relative to max(1, |v|)):
// mode 0 1.4e-3 (S-curve), mode 3 7.2e-4 (bias -1); 99th percentile under 2e-4.
describe("the transform with fusion on the GPU", () => {
  for (const mode of [0, 3]) {
    it(`post-processes the fused colour as the twins do: mode ${mode}`, () => {
      const s = scene(64, 48);
      const cases = SWEEP.filter(([, spec]) => spec.mode === undefined).map(([name, spec]): [string, Spec] => [name, { ...spec, mode }]);
      const params = cases.map(([, spec]) => paramsOf(spec));
      const frames = render(BASE_CURVE_ID, s, params);
      const failures: string[] = [];
      frames.forEach((got, k) => {
        const commit = commitParams(params[k]);
        const model = runAtlas(s.work, s.width, s.height, fusionSettings(commit, WORK_PROFILE), levelsOf(s), "half");
        const want = new Float32Array(got.length);
        for (let p = 0; p < s.width * s.height; p++) {
          const v: Vec3 = [model.fused[3 * p], model.fused[3 * p + 1], model.fused[3 * p + 2]];
          const out = apply(REC2020_TO_REC709, applyPostprocess(v, commit.data, WORK_PROFILE, lumCoeffs(commit.data.color_space)));
          want.set(out.map(encodeSrgb), 3 * p);
        }
        const e = distance(got, want, s.width);
        const note = `mode ${mode} ${cases[k][0]}: ${e.worst.toExponential(2)} (p99 ${e.p99.toExponential(2)})`;
        console.log(note);
        if (!(e.worst < 3e-3)) failures.push(`${note} at ${e.at}`);
      });
      expect(failures).toEqual([]);
    });
  }
});

describe("fusion without float targets", () => {
  // The targets are RGBA8, so core says the passes' result isn't valid
  // (slTransformPassValid): the transform draws the curve from lin, at full
  // precision, and post-processes it ungated as fusion would.
  it("draws the unfused curve from lin at full precision, not a garbled atlas", () => {
    const context = freshContext({ noFloat: true });
    try {
      // Constant down each column, so which way up the canvas reads doesn't matter.
      const w = 64;
      const h = 16;
      const ramp = scene(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          ramp.lin.set(ramp.lin.subarray(4 * (8 * w + x), 4 * (8 * w + x) + 4), 4 * (y * w + x));
          ramp.work.set(ramp.work.subarray(4 * (8 * w + x), 4 * (8 * w + x) + 4), 4 * (y * w + x));
        }
      }
      // Pushes by up to four stops: the fused frame is far from the plain curve's.
      const p = paramsOf({ bias: 1, stops: 2 });
      const commit = commitParams(p);
      const pipeline = resolvePipelineFor(BASE_CURVE_ID);
      const { gl } = context;
      const px = withRenderer(
        { stages: [], pipeline, processVersionCap: 3 },
        (r) => {
          r.setImage(sourceOf(ramp));
          r.setParams(identityParams({ processVersion: VERSION, displayTransform: BASE_CURVE_ID }));
          r.setContributedParams(bagForRender(pipeline, bagOf(BASE_CURVE_ID, p)));
          r.render();
          const raw = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, raw);
          return { raw, width: gl.drawingBufferWidth, height: gl.drawingBufferHeight };
        },
        context.canvas,
      );
      expect([px.width, px.height]).toEqual([w, h]);
      const post = (v: Vec3) => apply(REC2020_TO_REC709, applyPostprocess(v, commit.data, WORK_PROFILE, lumCoeffs(commit.data.color_space))).map(encodeSrgb);
      const settings = fusionSettings(commit, WORK_PROFILE);
      const fused = fuseDForm(ramp.work, w, h, settings, levelsOf(ramp));
      let fallback = 0;
      let toFused = 0;
      let compared = 0;
      const row = 8;
      for (let x = 0; x < w; x++) {
        const o = 4 * (row * w + x);
        const work: Vec3 = [ramp.work[o], ramp.work[o + 1], ramp.work[o + 2]];
        const curve = applyCurve(work, 1, settings.curve, settings.preserve, WORK_PROFILE);
        const wantFallback = post(curve);
        const wantFused = post([fused[3 * (row * w + x)], fused[3 * (row * w + x) + 1], fused[3 * (row * w + x) + 2]]);
        // Out of the display's gamut, core's output stage maps the colour: not this test's to judge.
        if (wantFallback.some((v) => v < 0 || v > 1)) continue;
        compared++;
        for (let ch = 0; ch < 3; ch++) {
          const got = px.raw[4 * (row * w + x) + ch] / 255;
          fallback = Math.max(fallback, Math.abs(got - wantFallback[ch]));
          toFused = Math.max(toFused, Math.abs(got - Math.min(1, Math.max(0, wantFused[ch]))));
        }
      }
      console.log(`8-bit targets: to the unfused curve ${fallback.toFixed(4)}, to the fused frame ${toFused.toFixed(4)}`);
      // No 8-bit storage on the way: only the 8-bit canvas, a code or two.
      expect(compared).toBeGreaterThan(48);
      expect(fallback).toBeLessThan(3 / 255);
      expect(toFused).toBeGreaterThan(0.1);
    } finally {
      context.release();
    }
  });
});

/** One renderer over `s`, with `stages`, at process version `version`: the
 *  frame `id` draws for each params and develop edit, RGB top-down, and the
 *  pass draws it took. */
function renderEdited(
  id: string,
  s: Scene,
  frames: { params: BaseCurveParams; develop?: Partial<DevelopParams> }[],
  opts: { stages?: ReturnType<typeof basicStages>; version?: number; skipDormantStages?: boolean } = {},
): { rgb: Float32Array; passDraws: number; dormant: readonly string[] }[] {
  const pipeline = resolvePipelineFor(id);
  const processVersion = opts.version ?? VERSION;
  const skipDormantStages = opts.skipDormantStages ?? false;
  return withRenderer({ stages: opts.stages ?? [], pipeline, processVersionCap: 3, skipDormantStages }, (r) => {
    r.setImage(sourceOf(s));
    return frames.map(({ params, develop }) => {
      r.setParams(identityParams({ processVersion, displayTransform: id, ...develop }));
      r.setContributedParams(bagForRender(pipeline, bagOf(id, params)));
      const before = r.renderDrawCounts.pass;
      const f = r.readFloatFrame("pre-output", Infinity, AS_DRAWN);
      if (!f) throw new Error("readFloatFrame returned null");
      expect([f.width, f.height]).toEqual([s.width, s.height]);
      const rgb = new Float32Array(3 * s.width * s.height);
      for (let k = 0; k < s.width * s.height; k++) rgb.set(f.data.subarray(4 * k, 4 * k + 3), 3 * k);
      return { rgb, passDraws: r.renderDrawCounts.pass - before, dormant: [...r.dormantStages] };
    });
  });
}

/** The probe's fused colour against the atlas model over the lin the
 *  transform receives (the lin probe's frame, as the split stores it), for
 *  params `p` and `develop` edits. */
function fusedToModel(
  s: Scene,
  p: BaseCurveParams,
  develop: Partial<DevelopParams>,
  opts: { stages?: ReturnType<typeof basicStages>; version?: number },
): { m: Worst; lin: Float32Array } {
  const [lin] = renderEdited(LIN_ID, s, [{ params: p, develop }], opts);
  const [fused] = renderEdited(PROBE_ID, s, [{ params: p, develop }], opts);
  const work = new Float32Array(4 * s.width * s.height);
  for (let k = 0; k < s.width * s.height; k++) {
    const v = [lin.rgb[3 * k], lin.rgb[3 * k + 1], lin.rgb[3 * k + 2]].map((x) => toHalf(x)) as Vec3;
    work.set([...apply(REC709_TO_REC2020, v).map(Math.fround), 1], 4 * k);
  }
  const model = runAtlas(work, s.width, s.height, fusionSettings(commitParams(p), WORK_PROFILE), levelsOf(s), "half");
  return { m: distance(fused.rgb, model.fused, s.width), lin: lin.rgb };
}

const mean = (v: Float32Array): number => v.reduce((a, b) => a + b, 0) / v.length;

function largest(a: Float32Array, b: Float32Array): number {
  let worst = 0;
  for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
  return worst;
}

// What the review's probe (2026-11-27, S2-1) found: on a GPU without float
// render targets fusion drew the unedited source, so an exposure edit ahead
// of the transform didn't show while fusion was on.
describe("fusion and the edits ahead of the transform", () => {
  /** The canvas for each exposure, on a context without float render targets. */
  function floatless(p: BaseCurveParams, exposures: readonly number[]): Uint8Array[] {
    const context = freshContext({ noFloat: true });
    try {
      const pipeline = resolvePipelineFor(BASE_CURVE_ID);
      const { gl } = context;
      return withRenderer(
        { stages: basicStages(), pipeline, processVersionCap: 3 },
        (r) => {
          r.setImage(sourceOf(scene(96, 64)));
          return exposures.map((exposure) => {
            r.setParams(identityParams({ processVersion: VERSION, displayTransform: BASE_CURVE_ID, exposure }));
            r.setContributedParams(bagForRender(pipeline, bagOf(BASE_CURVE_ID, p)));
            r.render();
            const raw = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, raw);
            return raw;
          });
        },
        context.canvas,
      );
    } finally {
      context.release();
    }
  }
  const meanCode = (raw: Uint8Array): number => {
    let sum = 0;
    for (let i = 0; i < raw.length; i += 4) sum += raw[i] + raw[i + 1] + raw[i + 2];
    return sum / ((raw.length / 4) * 3);
  };

  it("follows an exposure edit without float targets, as the unfused curve does", () => {
    // Mode 3: process_lut's gate is open, so fusion's ungated post-process is the same one.
    const [fused0, fused1] = floatless(paramsOf({ fusion: 2, mode: 3 }), [0, 1]);
    const [plain0, plain1] = floatless(paramsOf({ fusion: 0, mode: 3 }), [0, 1]);
    console.log(`no float targets, mean code: fusion 2 ${meanCode(fused0).toFixed(2)} -> ${meanCode(fused1).toFixed(2)}, fusion 0 ${meanCode(plain0).toFixed(2)} -> ${meanCode(plain1).toFixed(2)}`);
    expect(meanCode(plain1) - meanCode(plain0)).toBeGreaterThan(10);
    let worst = 0;
    for (const [a, b] of [[fused0, plain0], [fused1, plain1]]) {
      for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    }
    expect(worst).toBeLessThanOrEqual(1);
  });

  // The passes read lin as the transform does: after Basic's tone block with
  // an exposure, highlights and shadows edit (its display block, after the
  // transform, stays at rest, so the lin probe's frame is lin), the fused
  // colour is the model's over that lin.
  it("fuses the image as edited up to the transform, on float targets", () => {
    const s = scene(64, 48);
    const p = paramsOf({ curve: "S-curve", mode: 3 });
    const { m, lin } = fusedToModel(s, p, { exposure: 0.7, highlights: -30, shadows: 40 }, { stages: basicStages() });
    const { lin: plain } = fusedToModel(s, p, {}, { stages: basicStages() });
    expect(largest(lin, plain)).toBeGreaterThan(0.05);
    console.log(`edited ahead: model ${m.worst.toExponential(2)} (p99 ${m.p99.toExponential(2)})`);
    expect(m.worst, m.at).toBeLessThan(GPU_MODEL);
    expect(m.p99).toBeLessThan(GPU_MODEL_P99);
  });

  // The review's probe: exposure 0, +1, 0, -1 through one renderer.
  it("draws the passes again for an edit ahead of the transform, and returns to the same frame", () => {
    const s = scene(64, 48);
    const p = paramsOf({ mode: 3 });
    const frames = renderEdited(
      BASE_CURVE_ID,
      s,
      [0, 1, 1, 0, -1].map((exposure) => ({ params: p, develop: { exposure } })),
      { stages: basicStages() },
    );
    const means = frames.map((f) => mean(f.rgb));
    console.log(`exposure 0 / +1 / +1 / 0 / -1: means ${means.map((v) => v.toFixed(4)).join(" / ")}`);
    expect(frames.map((f) => f.passDraws)).toEqual([19, 19, 0, 19, 19]);
    expect(means[1]).toBeGreaterThan(means[0] + 0.02);
    expect(means[4]).toBeLessThan(means[0] - 0.02);
    expect(largest(frames[3].rgb, frames[0].rgb)).toBeLessThan(1e-6);
  });
});

// Version 1's text is frozen and version 2 has no layered results; the
// prepass runs at each, over the lin that version hands the transform, and
// the transform takes the fused path at each. Version 1 clips what it draws
// to [0, 1], the lin probe's frame included: there the model runs over the
// source, which is lin with nothing ahead, and is clipped to compare.
describe("fusion at every process version", () => {
  for (const version of [1, 2, 3]) {
    it(`fuses over the transform's lin, and draws the fused path: version ${version}`, () => {
      const s = scene(64, 48);
      const p = paramsOf({ mode: 3 });
      let m: Worst;
      if (version === 1) {
        const [fused] = renderEdited(PROBE_ID, s, [{ params: p }], { version });
        const model = runAtlas(s.work, s.width, s.height, fusionSettings(commitParams(p), WORK_PROFILE), levelsOf(s), "half");
        m = distance(fused.rgb, model.fused.map((v) => Math.min(1, Math.max(0, v))), s.width);
      } else {
        m = fusedToModel(s, p, {}, { version }).m;
      }
      console.log(`version ${version}: model ${m.worst.toExponential(2)} (p99 ${m.p99.toExponential(2)})`);
      expect(m.worst, m.at).toBeLessThan(GPU_MODEL);
      expect(m.p99).toBeLessThan(GPU_MODEL_P99);
      const [fused, plain] = renderEdited(BASE_CURVE_ID, s, [{ params: p }, { params: paramsOf({ fusion: 0, mode: 3 }) }], { version });
      expect(fused.passDraws).toBe(19);
      expect(largest(fused.rgb, plain.rgb)).toBeGreaterThan(0.05);
    });
  }
});

// S3-2: core binds a bag's value as it is, an int truncated; the pass reads
// derive's, rounded as the transform reads exposure_fusion and preserve_colors.
describe("fusion settings that aren't whole numbers", () => {
  it("fuses 1.6 exposures as 2, and is dormant at 0.4", () => {
    const s = scene(64, 48);
    const p = paramsOf({ fusion: 2, preserve: 2, mode: 3 });
    const [two, odd, dormant] = renderEdited(BASE_CURVE_ID, s, [
      { params: p },
      { params: { ...p, exposure_fusion: 1.6, preserve_colors: 1.7 } },
      { params: { ...p, exposure_fusion: 0.4 } },
    ]);
    expect(two.passDraws).toBe(19);
    // The same derived values: the kept result, drawn again by no pass.
    expect(odd.passDraws).toBe(0);
    expect(largest(odd.rgb, two.rgb)).toBe(0);
    expect(dormant.passDraws).toBe(0);
    const [plain] = renderEdited(BASE_CURVE_ID, s, [{ params: { ...p, exposure_fusion: 0 } }]);
    expect(largest(dormant.rgb, plain.rgb)).toBeLessThan(1e-6);
    // The live view leaves the dormant pre-pass out of the program.
    const [live] = renderEdited(BASE_CURVE_ID, s, [{ params: { ...p, exposure_fusion: 0.4 } }], { skipDormantStages: true });
    expect(live.dormant).toContain(BASE_CURVE_ID);
    expect(live.passDraws).toBe(0);
  });
});

describe("when fusion runs", () => {
  it("is dormant at exposure_fusion 0, and wakes for fusion", () => {
    const s = scene(64, 48);
    const pipeline = resolvePipelineFor(BASE_CURVE_ID);
    withRenderer({ stages: [], pipeline, processVersionCap: 3, skipDormantStages: true }, (r) => {
      r.setImage(sourceOf(s));
      r.setParams(identityParams({ processVersion: VERSION, displayTransform: BASE_CURVE_ID }));
      const draw = (p: BaseCurveParams) => {
        r.setContributedParams(bagForRender(pipeline, bagOf(BASE_CURVE_ID, p)));
        const before = r.renderDrawCounts.pass;
        expect(r.readFloatFrame("pre-output", Infinity, AS_DRAWN)).not.toBeNull();
        return r.renderDrawCounts.pass - before;
      };
      expect(draw(paramsOf({ fusion: 0 }))).toBe(0);
      expect(r.dormantStages).toContain(BASE_CURVE_ID);
      expect(draw(paramsOf({}))).toBe(19);
      expect(r.awakeStages).toContain(BASE_CURVE_ID);
    });
  });

  // Core reruns the passes only when a value they bind changes: the fusion
  // params and the curve, never a post-process param.
  it("reruns the passes for fusion and curve edits, not for post-process ones", () => {
    const s = scene(64, 48);
    const pipeline = resolvePipelineFor(BASE_CURVE_ID);
    withRenderer({ stages: [], pipeline, processVersionCap: 3 }, (r) => {
      r.setImage(sourceOf(s));
      r.setParams(identityParams({ processVersion: VERSION, displayTransform: BASE_CURVE_ID }));
      const draws = (p: BaseCurveParams) => {
        r.setContributedParams(bagForRender(pipeline, bagOf(BASE_CURVE_ID, p)));
        const before = r.renderDrawCounts.pass;
        r.readFloatFrame("pre-output", Infinity, AS_DRAWN);
        return r.renderDrawCounts.pass - before;
      };
      const p = paramsOf({ mode: 3 });
      expect(draws(p)).toBe(19);
      expect(draws(p)).toBe(0);
      const post: Partial<BaseCurveParams>[] = [
        { highlight_gain: 1.5 },
        { shadow_lift: 0.6 },
        { color_look: 4, look_opacity: 0.5 },
        { gamut_strength: 0.7 },
        { color_space: 0 },
        { workflow_mode: 1 },
        { use_rolloff: 1 },
      ];
      for (const change of post) expect(draws({ ...p, ...change }), JSON.stringify(change)).toBe(0);
      for (const change of [{ exposure_stops: 1.5 }, { exposure_bias: 0.5 }, { exposure_fusion: 1 }, { preserve_colors: 1 }, { n1y: 0.6 }, { curve_type: 2 }] as Partial<BaseCurveParams>[]) {
        expect(draws({ ...p, ...change }), JSON.stringify(change)).toBe(19);
      }
    });
  });
});

// Relative timings on SwiftShader: a fused frame against one whose passes
// are cached (a post-process edit). Printed, not asserted: SwiftShader's
// speed says little about a GPU's, only how the cost grows with size.
describe("what fusion costs on SwiftShader", () => {
  it("times the passes at a few sizes", () => {
    const { gl } = glHarness();
    for (const [w, h] of [[256, 171], [512, 341], [1024, 683]] as const) {
      const s = scene(w, h);
      const pipeline = resolvePipelineFor(BASE_CURVE_ID);
      withRenderer({ stages: [], pipeline, processVersionCap: 3 }, (r) => {
        r.setImage(sourceOf(s));
        r.setParams(identityParams({ processVersion: VERSION, displayTransform: BASE_CURVE_ID }));
        const frame = (p: BaseCurveParams) => {
          r.setContributedParams(bagForRender(pipeline, bagOf(BASE_CURVE_ID, p)));
          const t0 = performance.now();
          r.render();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
          return performance.now() - t0;
        };
        frame(paramsOf({ stops: 1 }));
        const fused: number[] = [];
        const cached: number[] = [];
        for (let i = 0; i < 3; i++) {
          fused.push(frame(paramsOf({ stops: 1 + 0.1 * (i + 1) })));
          cached.push(frame({ ...paramsOf({ stops: 1 + 0.1 * (i + 1) }), highlight_gain: 1 + 0.1 * (i + 1) }));
        }
        const median = (v: number[]) => [...v].sort((a, b) => a - b)[1];
        console.log(`SwiftShader ${w}x${h} L${levelsOf(s)}: fused frame ${median(fused).toFixed(0)} ms, cached ${median(cached).toFixed(0)} ms, passes ${(median(fused) - median(cached)).toFixed(0)} ms`);
      });
    }
  });
});
