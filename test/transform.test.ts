import { describe, expect, it } from "vitest";
import { CURVE_GLSL } from "../src/curve/glsl";
import { CURVE_UNIFORM_KEYS, UNIFORM_TYPES, deriveBaseCurve, uniformRows } from "../src/derive";
import { activate } from "../src/index";
import { BASE_CURVE_DEFAULTS, BASE_CURVE_PARAMS } from "../src/params";
import { POSTPROCESS_GLSL } from "../src/postprocess/glsl";
import type { GlslType, TransformPrepass } from "../src/safelight";
import {
  BASE_CURVE_DEFAULT_UNIFORMS,
  BASE_CURVE_HELPERS,
  BASE_CURVE_ID,
  baseCurveTransform,
  curvePassUniforms,
  transformGlsl,
} from "../src/transform";
import { fusionHook } from "../src/fusion/hook";
import { fakeApi } from "./support/fake-api";
import { inlinedCopies } from "./support/fetch-budget";

const SOURCE = `${BASE_CURVE_HELPERS}\n${transformGlsl()}`;
const KEYS = Object.keys(UNIFORM_TYPES);

describe("baseCurveTransform", () => {
  it("registers one display transform with its params and derived uniforms", () => {
    const t = baseCurveTransform();
    expect(t.id).toBe(BASE_CURVE_ID);
    expect(t.id).toBe("base-curve.transform");
    expect(t.name).toBe("Base Curve");
    expect(t.skipBaseCurve).toBe(true);
    expect(t.skipToneShoulder).toBe(true);
    expect(t.params?.map((d) => d.key)).toEqual(Object.keys(BASE_CURVE_PARAMS));
    for (const d of t.params ?? []) expect(["float", "int"]).toContain(d.glslType);
    expect(t.derive?.uniforms.map((u) => u.key)).toEqual(KEYS);
    expect(t.derive?.uniforms.map((u) => u.glslType)).toEqual(Object.values(UNIFORM_TYPES));
    expect(Object.keys(t.derive!.fn({}))).toEqual(KEYS);
    expect(t.prepass).toBeUndefined();
  });

  it("falls back to the defaults' uniforms, every one finite", () => {
    expect(baseCurveTransform().derive?.uniforms.map((u) => u.default)).toEqual(Object.values(BASE_CURVE_DEFAULT_UNIFORMS));
    for (const v of Object.values(BASE_CURVE_DEFAULT_UNIFORMS)) expect(v.every(Number.isFinite)).toBe(true);
    expect(baseCurveTransform().derive!.fn({})).toEqual(deriveBaseCurve(BASE_CURVE_DEFAULTS));
  });

  it("reads stored values held to their hard range", () => {
    const fn = baseCurveTransform().derive!.fn;
    expect(fn({ workflow_mode: 9 })).toEqual(fn({ workflow_mode: 3 }));
    expect(fn({ highlight_gain: Number.NaN })).toEqual(fn({}));
    expect(fn({ node_count: 40 })).toEqual(fn({ node_count: 20 }));
  });

  // PTM's transforms bind 14 to 28 rows (AgX the most); the core allows 32.
  it("binds 27 uniform rows, inside what Parametric Tone Mappers' transforms bind", () => {
    const rows: Readonly<Partial<Record<GlslType, number>>> = { vec4: 1, mat3: 3 };
    const counted = (baseCurveTransform().derive?.uniforms ?? []).reduce((n, u) => n + (rows[u.glslType] ?? 99), 0);
    expect(counted).toBe(uniformRows());
    expect(counted).toBe(27);
    expect(counted).toBeLessThanOrEqual(28);
  });

  // No program's name in a string the app shows (a person's name is fine).
  it("names no other program in what it shows", () => {
    const shown = [baseCurveTransform().name, baseCurveTransform().description ?? "", ...(baseCurveTransform().params ?? []).map((d) => d.label ?? "")];
    for (const s of shown) expect(s).not.toMatch(/darktable|dt-lab|ansel|vkdt|rawtherapee/i);
    expect(baseCurveTransform().description).toContain("Christian Bouhon's base curve");
  });

  it("is the one transform activate registers, beside the panel and its overlay", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.pipelines.map((c) => c.id)).toEqual([BASE_CURVE_ID]);
    expect(rig.panels.map((c) => c.id)).toEqual(["base-curve.panel"]);
  });

  it("registers the transform with exposure fusion as its pre-pass", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.pipelines[0]?.prepass).toEqual(fusionHook().prepass);
  });
});

describe("the exposure-fusion seam", () => {
  const prepass: TransformPrepass = { passes: [], dormantWhen: { bcFusion: [0, 0, 0, 0] } };

  // slTransformPassValid (core 3.2.8): the passes' result is there to read.
  it("takes a builder's prepass and reads its fused colour only while exposure_fusion > 0 and the result is valid", () => {
    const t = baseCurveTransform({ prepass, fused: "bcFused(slTransformPass)", helpers: "vec3 bcFused(vec3 c) { return c; }" });
    expect(t.prepass).toBe(prepass);
    expect(t.glsl).toMatch(
      /if \(bcFlags\.w > 0\.5 && slTransformPassValid\) \{\s*c = bcFused\(slTransformPass\);\s*\} else \{\s*c = bcApplyCurve\(work, 1\.0, bcFlags\.y\);\s*\}/,
    );
    expect(t.helpers).toContain("vec3 bcFused(vec3 c)");
    expect(transformGlsl()).not.toContain("slTransformPass");
  });

  // process_fusion post-processes every pixel; the curve path stands in for
  // the fused colour where there is none, under the same rule.
  it("post-processes ungated while exposure_fusion > 0, with the fused colour or without", () => {
    const post = "if (bcFlags.z > 0.5 || bcFlags.w > 0.5) c = bcPostprocess(c);";
    expect(baseCurveTransform(fusionHook()).glsl).toContain(post);
    expect(transformGlsl()).toContain(post);
    expect(baseCurveTransform(fusionHook()).glsl!.match(/bcPostprocess\(/g)).toHaveLength(1);
  });

  it("hands a pass the curve uniforms as derive declares them, and GLSL over those alone", () => {
    const pass = curvePassUniforms();
    expect(pass.map((u) => u.key)).toEqual([...CURVE_UNIFORM_KEYS]);
    for (const u of pass) {
      expect(u.glslType).toBe("vec4");
      expect(u.default).toEqual(BASE_CURVE_DEFAULT_UNIFORMS[u.key as keyof typeof BASE_CURVE_DEFAULT_UNIFORMS]);
    }
    const read = new Set(KEYS.filter((k) => new RegExp(`\\b${k}\\b`).test(CURVE_GLSL)));
    expect([...read]).toEqual([...CURVE_UNIFORM_KEYS]);
    for (const fn of ["vec3 bcCurveSample(vec3 xi)", "vec3 bcCurve(vec3 v)", "float bcNorm(vec3 c, float norm)", "vec3 bcApplyCurve(vec3 c, float mul, float norm)"]) {
      expect(CURVE_GLSL).toContain(fn);
    }
  });
});

describe("the transform with exposure fusion", () => {
  const t = baseCurveTransform(fusionHook());
  const pass = t.prepass!.passes[0];
  it("runs one regioned four-channel pass of 19 draws, nothing kept, dormant without fusion", () => {
    expect(t.prepass!.passes).toHaveLength(1);
    expect(pass.channels).toBe(4);
    expect(pass.iterations).toBe(19);
    expect(pass.region).toBeTruthy();
    expect(pass.keep).toBeUndefined();
    expect(t.prepass!.dormantWhen).toEqual({ bcFusion: [0, 0, 0, 0] });
    expect(pass.uniforms!.find((u) => u.key === "bcFusion")?.default).toEqual([0, 0, 0, 0]);
  });

  // Postprocess edits must not rerun the passes (core reruns them when a value
  // the passes bind changes): the pass binds the fusion settings and the curve,
  // all of them derived, so it reads what derive read (rounded, held to range).
  it("binds only the derived fusion settings and the curve's derived uniforms", () => {
    expect(pass.uniforms!.map((u) => u.key)).toEqual(["bcFusion", ...CURVE_UNIFORM_KEYS]);
    for (const key of ["exposure_fusion", "exposure_stops", "exposure_bias", "preserve_colors"]) {
      const code = `${pass.helpers ?? ""}\n${pass.glsl}`.replace(/\/\/[^\n]*/g, "");
      expect(code, key).not.toMatch(new RegExp(`\\b${key}\\b`));
    }
    const params = new Map(t.params!.map((u) => [u.key, u]));
    const derived = new Map(t.derive!.uniforms.map((u) => [u.key, u]));
    for (const u of pass.uniforms!) {
      // core's prepassError: a pass key may not be both, and a derived one takes its type
      expect(params.has(u.key) && derived.has(u.key), u.key).toBe(false);
      const of = params.get(u.key) ?? derived.get(u.key);
      expect(of, u.key).toBeDefined();
      expect(u.glslType, u.key).toBe(of!.glslType);
      expect(u.default, u.key).toEqual(of!.default);
    }
  });

  it("reads the fused colour only while exposure_fusion > 0 and the passes' result is valid", () => {
    expect(t.glsl).toMatch(/if \(bcFlags\.w > 0\.5 && slTransformPassValid\) \{\s*c = bcSanitise\(slTransformPass\);\s*\}/);
  });

  // S3-2: core binds a bag value as it is (an int truncated); derive reads it
  // rounded and held to range, and the pass reads derive's.
  it("hands the pass the fusion settings as derive reads them, zero while fusion is off", () => {
    const fn = t.derive!.fn;
    const d = BASE_CURVE_DEFAULTS;
    expect(fn({ exposure_fusion: 1.6, preserve_colors: 1.7 }).bcFusion).toEqual([2, 2, d.exposure_stops, d.exposure_bias]);
    expect(fn({ exposure_fusion: 1.6, preserve_colors: 1.7 }).bcFlags).toEqual([d.workflow_mode, 2, 1, 2]);
    expect(fn({ exposure_fusion: 0.4, preserve_colors: 1.7 }).bcFusion).toEqual(t.prepass!.dormantWhen!.bcFusion);
    expect((fn({ exposure_fusion: 0.4 }).bcFlags as number[])[3]).toBe(0);
    expect(fn({ exposure_fusion: 9, preserve_colors: -3, exposure_stops: 40, exposure_bias: -7 }).bcFusion).toEqual([2, 0, 4, -1]);
    expect(fn({ exposure_fusion: 0, exposure_stops: 2, exposure_bias: 0.5 }).bcFusion).toEqual([0, 0, 0, 0]);
  });
});

describe("the GLSL", () => {
  // bcFusion is the fusion pass's: the transform reads bcFlags.w.
  it("defines pipelineToDisplay and reads every derived uniform but the pass's own", () => {
    expect(transformGlsl()).toContain("vec3 pipelineToDisplay(vec3 lin)");
    for (const key of KEYS) {
      if (key === "bcFusion") expect(SOURCE).not.toMatch(/\bbcFusion\b/);
      else expect(SOURCE, key).toMatch(new RegExp(`\\b${key}\\b`));
    }
    const pass = fusionHook().prepass.passes[0];
    expect(`${pass.helpers}\n${pass.glsl}`).toMatch(/\bbcFusion\b/);
  });

  // Develop-program ints are mediump (about ±2^15): the LUT index, up to 65535, is float floor().
  it("does no int arithmetic", () => {
    expect(SOURCE).not.toMatch(/\b(u?int|[iu]vec[234])\b/);
    expect(CURVE_GLSL).toContain("clamp(floor(v * 65536.0), 0.0, 65535.0)");
  });

  // Direct3D 11 (core contributions.md): const arrays and arrays indexed in loops
  // live in per-pixel scratch memory, and a gradient op in a loop flattens every branch.
  it("has no arrays, no loops and no texture reads", () => {
    expect(SOURCE).not.toContain("[");
    expect(SOURCE).not.toMatch(/\b(for|while|do)\b\s*[({]/);
    expect(SOURCE).not.toMatch(/\bconst\b/);
    expect(SOURCE).not.toMatch(/\btexture(Lod|Fetch|Grad|Offset)?\s*\(|\btexelFetch\s*\(|\bdFd[xy]\s*\(|\bfwidth\s*\(/);
  });

  it("raises nothing that may be 0 to a power without a guard", () => {
    // bcPow answers powf's 0^y; the JzAzBz and Oklab pows take bases held above 0
    expect(POSTPROCESS_GLSL).toContain("float bcPow(float x, float y)");
    expect(POSTPROCESS_GLSL).toMatch(/bcPow\(vPos, bcTone\.z\)/);
    expect(POSTPROCESS_GLSL).toMatch(/bcPow\(vOrig, bcTone\.x\)/);
    expect(POSTPROCESS_GLSL).toMatch(/bcPow\(compression, /);
  });

  it("keeps out of the host's template and namespacing traps", () => {
    expect(SOURCE).not.toContain("`");
    expect(SOURCE).not.toMatch(/^\s*#/m);
    // A bare integer assigned to a float is a compile error in GLSL ES.
    expect(SOURCE).not.toMatch(/\bfloat\s+\w+\s*=\s*-?\d+\s*;/);
    // The host rewrites uniform keys wherever they appear: none may be a local's name.
    for (const key of KEYS) expect(SOURCE, key).not.toMatch(new RegExp(`\\b(float|vec[234]|mat3|bool)\\s+${key}\\b`));
    // "out" is a GLSL keyword: a parameter qualifier, never a name.
    expect(SOURCE).not.toMatch(/\bvec3\s+out\b/);
  });

  it("selects the spline interval unrolled, over every node slot", () => {
    expect(CURVE_GLSL.match(/bvec3 m = greaterThanEqual\(t, vec3\(bcCurve/g)).toHaveLength(18);
    expect(CURVE_GLSL).toContain("bcCurveX4.w < 1.0e29");
  });

  // Direct3D 11 inlines every call; a copy per channel made the develop
  // program, and the fusion pass four times over, slow to build.
  it("evaluates the curve once per bcApplyCurve, the three channels together", () =>
    expect(inlinedCopies("c = bcApplyCurve(work, 1.0, norm);", CURVE_GLSL, "bcCurveSample")).toBe(1));
});
