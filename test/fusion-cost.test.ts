// What a fusion draw costs, counted on the GLSL itself (memory "GPU cost
// tests": a CPU twin says nothing about what a draw fetches), and the pass
// rules Direct3D 11 and the host impose. Design §11 A11: at most 51 fetches
// in any draw and at most 19 draws.

import { describe, expect, it } from "vitest";
import { FUSION_GLSL, FUSION_HELPERS, FUSION_REGION, FUSION_STEP_CALLS } from "../src/fusion/glsl";
import { fusionHook } from "../src/fusion/hook";
import { FUSION_DRAWS, STEP, fusionLevels, fusionSchedule, type Step } from "../src/fusion/layout";
import { inlineFetches, inlinedCopies } from "./support/fetch-budget";

const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

// Every draw starts from its own texel (the host's fetchPrev4), then runs one step.
const draw = (call: string): number => 1 + inlineFetches(call, FUSION_HELPERS);

// G1 and W1 share bfLevelOne; G1 skips its weight branch.
const PER_STEP: Record<Exclude<Step, typeof STEP.idle>, number> = {
  [STEP.g1]: draw("c = vec4(bfReduceInput(frame, at, e), 0.0);"),
  [STEP.w0]: draw(FUSION_STEP_CALLS.w0),
  [STEP.w1]: draw(FUSION_STEP_CALLS.levelOne),
  [STEP.build]: draw(FUSION_STEP_CALLS.build),
  [STEP.assemble]: draw(FUSION_STEP_CALLS.assemble),
  [STEP.final]: draw(FUSION_STEP_CALLS.final),
};

describe("a fusion draw's cost", () => {
  it("reduces level 1 from 25 input texels", () => expect(PER_STEP[STEP.g1]).toBe(26));
  it("weights level 0 four values to a texel, each an input texel and a 3 × 3 expand of G1", () => expect(PER_STEP[STEP.w0]).toBe(41));
  it("rebuilds G1 from 25 input texels and reduces 25 of level 0's weights", () => expect(PER_STEP[STEP.w1]).toBe(51));
  it("reduces a level from 25 texels of the one below", () => expect(PER_STEP[STEP.build]).toBe(26));
  it("assembles a level from its three slots and a 3 × 3 expand of each slot above", () => expect(PER_STEP[STEP.assemble]).toBe(31));
  it("finishes from the input, the sentinel and a 3 × 3 expand of level 1's three slots", () => expect(PER_STEP[STEP.final]).toBe(30));

  it("reads level 0's weights only in W1's branch of the shared level-one step", () =>
    expect(PER_STEP[STEP.w1] - PER_STEP[STEP.g1]).toBe(inlineFetches("w = bfReduceW0(frame, at, e);", FUSION_HELPERS)));

  it("reads at most 51 texels in any draw", () => {
    for (const n of Object.values(PER_STEP)) expect(n).toBeLessThanOrEqual(51);
  });

  it("dispatches each step from one call site", () => {
    for (const call of Object.values(FUSION_STEP_CALLS)) expect(FUSION_GLSL.split(call).length - 1).toBe(1);
  });

  it("draws 19 times, one pass, nothing kept", () => {
    const { passes } = fusionHook().prepass;
    expect(passes).toHaveLength(1);
    expect(passes[0].iterations).toBe(FUSION_DRAWS);
    expect(FUSION_DRAWS).toBeLessThanOrEqual(19);
    expect(passes[0].keep).toBeUndefined();
    expect(passes[0].channels).toBe(4);
  });

  // The fragments each draw shades times what each reads: the number the
  // review's cost estimate (§1.4) scales from Local Contrast's measured 7 ms
  // for 0.45 G fetches on a 4070 Ti. 1.77 G fetches over 72.8 M fragments;
  // 33.6 M of those are the three whole draws, the two idle ones core draws
  // whole first (one fetch each) and the final.
  it("fetches about 1.8 G texels over about 73 M fragments a frame at 4096 × 2731", () => {
    const [w, h] = [4096, 2731];
    const levels = fusionLevels(w, h, 175);
    let fetches = 0;
    let fragments = 0;
    for (const d of fusionSchedule(w, h, levels)) {
      const shaded = d.whole ? w * h : (d.rows![1] - d.rows![0]) * w;
      fragments += shaded;
      fetches += shaded * (d.step === STEP.idle ? 1 : PER_STEP[d.step]);
    }
    expect(levels).toBe(8);
    expect(fetches / 1e9).toBeGreaterThan(1.7);
    expect(fetches / 1e9).toBeLessThan(1.8);
    expect(fragments / 1e6).toBeLessThan(75);
  });
});

// Direct3D 11 inlines every call, and the pass's build time grows faster
// than its inlined length: with a copy of the curve per channel at every call
// site (20 copies) it took 13 s to build on an RTX 4070 Ti, the photo held
// meanwhile, and about 3 s with one copy per curving step.
describe("the fusion pass's build", () => {
  it("holds one copy of the curve per step that curves the input: level one, level 0's weights and the final draw", () =>
    expect(inlinedCopies(FUSION_GLSL, FUSION_HELPERS, "bcCurveSample")).toBe(3));

  it("holds one copy of the 25 curved taps of level one", () =>
    expect(inlinedCopies(FUSION_GLSL, FUSION_HELPERS, "bfReduceInput")).toBe(1));
});

describe("the fusion pass's GLSL", () => {
  const all = [FUSION_HELPERS, FUSION_GLSL, FUSION_REGION];

  // On Direct3D 11 a const or indexed array lands in per-pixel scratch memory.
  it("declares no arrays and no consts", () => {
    for (const src of all) {
      expect(code(src)).not.toMatch(/\[/);
      expect(code(src)).not.toMatch(/\bconst\b/);
    }
  });

  // A gradient op reached from a loop makes ANGLE flatten every branch around it.
  it("reads only through fetchPrev4 and fetchInput, and takes no derivatives", () => {
    for (const src of all) {
      expect(code(src)).not.toMatch(/\b(texture|textureLod|textureGrad|textureProj|texelFetch|readPrev4?|readSource|dFdx|dFdy|fwidth)\s*\(/);
    }
  });

  // Pass ints are mediump by default (16 bits on some GPUs): atlas indices and
  // bit casts need 32. The host's uniforms come first, so they keep the
  // precision both programs agree on.
  it("makes its ints highp before anything uses one", () => {
    expect(code(FUSION_HELPERS).trimStart().startsWith("precision highp int;")).toBe(true);
  });

  // The region runs in a vertex program: its helpers can't name fragment-only builtins.
  it("keeps fragment-only builtins out of the helpers and the region", () => {
    for (const src of [FUSION_HELPERS, FUSION_REGION]) expect(code(src)).not.toMatch(/\b(gl_FragCoord|discard|dFdx|dFdy|fwidth)\b/);
  });

  it("keeps out of the host's template and namespacing traps", () => {
    const keys = fusionHook().prepass.passes[0].uniforms!.map((u) => u.key);
    for (const src of all) {
      expect(src).not.toContain("`");
      expect(src).not.toMatch(/^\s*#/m);
      expect(code(src)).not.toMatch(/\bfloat\s+\w+\s*=\s*-?\d+\s*;/);
      for (const key of keys) expect(src, key).not.toMatch(new RegExp(`\\b(float|int|vec[234]|ivec[234]|bool)\\s+${key}\\b`));
      expect(code(src)).not.toMatch(/\b(vec[34]|float)\s+out\b/);
    }
  });

  it("runs only loops of literal bounds, which the fetch count reads", () => {
    for (const src of all) {
      const loops = code(src).match(/\bfor\s*\([^)]*\)/g) ?? [];
      for (const l of loops) expect(l).toMatch(/^for\s*\(\s*int\s+\w+\s*=\s*-?\d+\s*;\s*\w+\s*<=?\s*-?\d+\s*;\s*\w+\+\+\s*\)$/);
      expect(code(src)).not.toMatch(/\b(while|do)\b/);
    }
  });
});
