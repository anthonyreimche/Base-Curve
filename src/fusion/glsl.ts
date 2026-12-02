/*
    This file is part of darktable,
    Copyright (C) 2010-2026 darktable developers
    Libre DT-lab Edition (C) 2026 Christian Bouhon.

    darktable is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    darktable is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with darktable.  If not, see <http://www.gnu.org/licenses/>.
*/
// Copyright (C) 2009-2024 darktable developers (src/common/math.h). GPL-3.0-or-later.
//
// Transcribes process_fusion (basecurve.c L2215-2407) with compute_features
// (L1578-1603), gauss_blur, gauss_expand and gauss_reduce (L1605-1700),
// exposure_increment (L904-908) and dt_fast_expf (math.h L418-430),
// libre-dt-lab 348375e9a, as one four-channel pass of FUSION_DRAWS draws.
//
// Every draw decodes uPassIndex into a step of layout.ts's schedule and
// works on a band of rows of the atlas layout.ts describes, in the two
// ping-pong targets: dform.ts is the arithmetic, test/reference/
// fusion-gpumodel.ts the same draws in TypeScript. The geometry is worked
// out in the shader from uTexel and uSourceSize, as Local Contrast does,
// since it depends on the pass's size, which derive never sees.
//
// Direct3D 11 (ANGLE) shapes the code: no arrays and no texture(), so no
// draw pays for every branch; components are picked with one-hot vectors.
// Ints are highp from the first line of the helpers: atlas indices pass
// 2^15 at a few hundred pixels. Every value stored is first clamped to half
// float's range and rounded to the half float the model picks (bfHalf):
// a target's own conversion needn't round to nearest.
//
// The final draw checks the sentinel the W0 draw left in row 0: above 1,
// the targets hold floats; clipped to 1 (RGBA8 targets) or missing (a frame
// too small for the atlas), it draws the unfused curve instead. On RGBA8
// targets the transform doesn't read the result at all (core's
// slTransformPassValid is false there): the sentinel keeps it the curve all
// the same, and costs the final draw one fetch.

import { REC709_TO_REC2020 } from "../colour/profiles";
import { CURVE_GLSL } from "../curve/glsl";
import { SANITISE_GLSL, glslMat3 } from "../glsl/common";
import { FUSION_DRAWS, MAX_LEVELS, STEP } from "./layout";

const SENTINEL = "1.5";

export const FUSION_HELPERS = `precision highp int;
${SANITISE_GLSL}
${CURVE_GLSL}
ivec2 bfFrame() { return ivec2(floor(1.0 / uTexel + 0.5)); }
ivec2 bfHalfSize(ivec2 s) { return (s - 1) / 2 + 1; }
int bfRows(int texels, int width) { return (texels + width - 1) / width; }
vec4 bfOneHot(int i) { return vec4(equal(ivec4(i), ivec4(0, 1, 2, 3))); }
// num_levels: rad = MIN(W, ceil(256 * pass / source)) by the long edges, then
// the allocation loop's stop rule, held at two levels or more.
int bfLevelCount(ivec2 frame) {
  float source = max(uSourceSize.x, uSourceSize.y);
  float longest = float(max(frame.x, frame.y));
  int rad = min(frame.x, 256);
  if (source > 0.0) rad = min(frame.x, int(min(ceil(256.0 * longest / source), 65536.0)));
  int levels = ${MAX_LEVELS};
  ivec2 s = frame;
  int stride = 1;
  for (int k = 0; k < ${MAX_LEVELS}; k++) {
    s = bfHalfSize(s);
    stride *= 2;
    if (stride > rad || s.x < 4 || s.y < 4) {
      levels = k + 1;
      break;
    }
  }
  return max(levels, 2);
}
// Level k's size and S_k, the first row of its block: odd levels in one
// target and even in the other, each after the one two below it.
void bfLevel(ivec2 frame, int k, out ivec2 size, out int start) {
  ivec2 s = frame;
  int nextOdd = 1;
  int nextEven = 1;
  size = frame;
  start = 1;
  for (int m = 1; m <= ${MAX_LEVELS}; m++) {
    if (m > k) break;
    s = bfHalfSize(s);
    int rows = bfRows(3 * s.x * s.y, frame.x);
    if ((m & 1) == 1) {
      start = nextOdd;
      nextOdd += rows;
    } else {
      start = nextEven;
      nextEven += rows;
    }
    size = s;
  }
}
// The sentinel row and level 0's weights, four to a texel.
int bfW0Rows(ivec2 frame) { return 1 + bfRows((3 * frame.x * frame.y + 3) / 4, frame.x); }
// Every block within the frame: A_k at S_k, D_k at S_k+1.
bool bfFits(ivec2 frame, int levels) {
  int used = bfW0Rows(frame);
  for (int k = 1; k < ${MAX_LEVELS}; k++) {
    if (k >= levels) break;
    ivec2 size;
    int start;
    ivec2 next;
    int nextStart;
    bfLevel(frame, k, size, start);
    bfLevel(frame, k + 1, next, nextStart);
    used = max(used, max(start, nextStart) + bfRows(3 * size.x * size.y, frame.x));
  }
  return used <= frame.y;
}
// The step this draw runs, and its level; idle draws come first.
void bfSchedule(int levels, out int kind, out int level) {
  int t = uPassIndex - (${FUSION_DRAWS} - (2 * levels + 3));
  kind = ${STEP.idle};
  level = 0;
  if (t < 2) return;
  if (t == 2) {
    kind = ${STEP.g1};
    level = 1;
  } else if (t == 3) {
    kind = ${STEP.w0};
  } else if (t == 4) {
    kind = ${STEP.w1};
    level = 1;
  } else if (t <= levels + 2) {
    kind = ${STEP.build};
    level = t - 3;
  } else if (t <= 2 * levels + 1) {
    kind = ${STEP.assemble};
    level = 2 * levels + 2 - t;
  } else {
    kind = ${STEP.final};
  }
}
// The rows a draw writes: its block's, whole rows.
ivec4 bfRegion() {
  ivec2 frame = bfFrame();
  int levels = bfLevelCount(frame);
  int kind;
  int level;
  bfSchedule(levels, kind, level);
  if (kind == ${STEP.final}) return ivec4(0, 0, frame);
  if (kind == ${STEP.idle} || !bfFits(frame, levels)) return ivec4(0);
  if (kind == ${STEP.w0}) return ivec4(0, 0, frame.x, bfW0Rows(frame));
  ivec2 size;
  int start;
  bfLevel(frame, level, size, start);
  if (kind == ${STEP.assemble}) {
    ivec2 next;
    bfLevel(frame, level + 1, next, start);
  }
  return ivec4(0, start, frame.x, start + bfRows(3 * size.x * size.y, frame.x));
}
// lcHalf: the half float nearest v, ties away from zero, so the target
// stores what the model stores whatever rounding its own conversion uses.
float bfHalf(float v) {
  if (abs(v) < 6.103515625e-5) return floor(v * 16777216.0 + 0.5) * 5.9604644775390625e-8;
  return uintBitsToFloat((floatBitsToUint(v) + 0x1000u) & 0xFFFFE000u);
}
vec4 bfStore(vec4 v) {
  vec4 c = clamp(v, vec4(-65504.0), vec4(65504.0));
  return vec4(bfHalf(c.x), bfHalf(c.y), bfHalf(c.z), bfHalf(c.w));
}
// bcFusion: (exposure_fusion, preserve_colors, exposure_stops, exposure_bias)
// as derive committed them, the ints whole; held to the params' ranges again
// here, at no cost, so no value can index past what the atlas holds.
int bfExposures() { return clamp(int(bcFusion.x), 0, 2) + 1; }
float bfNorm() { return clamp(bcFusion.y, 0.0, 6.0); }
// exposure_increment
float bfMul(int e) {
  float stops = clamp(bcFusion.z, 0.01, 4.0);
  float bias = clamp(bcFusion.w, -1.0, 1.0);
  return exp2(stops * float(e) + stops * float(bfExposures() - 1) * (bias - 1.0) / 2.0);
}
// The input in the working space, as the transform takes it in.
vec3 bfWork(highp ivec2 q) { return ${glslMat3(REC709_TO_REC2020)} * bcSanitise(fetchInput(q)); }
vec3 bfExposed(highp ivec2 q, float mul, float norm) { return bcApplyCurve(bfWork(q), mul, norm); }
float bfTap(int i) { return i == 2 ? 0.375 : (i == 1 || i == 3 ? 0.25 : 0.0625); }
// gauss_blur's boundary: about pixel 0 on the left, past the edge on the
// right; clamped into levels under 3 px, where upstream reads past them.
int bfMirror(int i, int n) { return clamp(min(abs(i), 2 * n - 1 - i), 0, n - 1); }
// Slot e of a level's position, in a block starting at row start.
vec4 bfSlot(int start, int levelWidth, ivec2 at, int e, int width) {
  int n = 3 * (at.y * levelWidth + at.x) + e;
  int row = n / width;
  return fetchPrev4(ivec2(n - row * width, start + row));
}
float bfFastExp(float x) {
  float k = 1065353216.0 + x * 11401300.0;
  return intBitsToFloat(int(max(k, 0.0)));
}
// compute_features: saturation times well-exposedness.
float bfFeatures(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = 0.1 + 0.1 * (mx - mn) / max(1.0e-4, mx);
  vec3 d = abs(c - vec3(0.54));
  float v = max(max(d.r, d.g), d.b);
  return sat * (0.2 + bfFastExp(-v * v / 0.25));
}
float bfContrast(vec3 detail) { return 0.1 + length(detail); }
// gauss_expand's weights from fine index i on coarse (i / 2) - 1 to (i / 2) + 1.
vec3 bfExpandWeights(int i, int n) {
  vec3 w = vec3(0.0);
  int b = i / 2;
  for (int t = 0; t < 5; t++) {
    int m = bfMirror(i + t - 2, n);
    if ((m & 1) == 0) w += 2.0 * bfTap(t) * vec3(equal(ivec3(m / 2 - b + 1), ivec3(0, 1, 2)));
  }
  return w;
}
// gauss_expand of slot e of the level above (a block at row start,
// coarseWidth wide) at a fine position of a level fineSize wide.
vec4 bfExpand(int start, int coarseWidth, ivec2 fine, ivec2 fineSize, int e, int width) {
  vec3 wx = bfExpandWeights(fine.x, fineSize.x);
  vec3 wy = bfExpandWeights(fine.y, fineSize.y);
  ivec2 b = fine / 2;
  vec4 sum = vec4(0.0);
  for (int oy = 0; oy < 3; oy++) {
    for (int ox = 0; ox < 3; ox++) {
      float w = dot(wy, bfOneHot(oy).xyz) * dot(wx, bfOneHot(ox).xyz);
      if (w > 0.0) sum += w * bfSlot(start, coarseWidth, b + ivec2(ox - 1, oy - 1), e, width);
    }
  }
  return sum;
}
// G_1,e: gauss_reduce of exposure e, curved, from the input.
vec3 bfReduceInput(ivec2 frame, ivec2 at, int e) {
  float mul = bfMul(e);
  float norm = bfNorm();
  vec3 sum = vec3(0.0);
  for (int j = 0; j < 5; j++) {
    int y = bfMirror(2 * at.y + j - 2, frame.y);
    vec3 row = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      row += bfTap(i) * bfExposed(ivec2(bfMirror(2 * at.x + i - 2, frame.x), y), mul, norm);
    }
    sum += bfTap(j) * row;
  }
  return sum;
}
// Level 0's weights, four (pixel, slot) values a texel, behind the sentinel.
vec4 bfW0(ivec2 frame, ivec2 q) {
  if (q.y == 0) return vec4(${SENTINEL});
  int exposures = bfExposures();
  float norm = bfNorm();
  ivec2 size1;
  int start1;
  bfLevel(frame, 1, size1, start1);
  int t = (q.y - 1) * frame.x + q.x;
  int total = 3 * frame.x * frame.y;
  vec4 r = vec4(0.0);
  for (int s = 0; s < 4; s++) {
    int n = 4 * t + s;
    int pix = n / 3;
    int e = n - 3 * pix;
    if (n < total && e < exposures) {
      ivec2 p = ivec2(pix - (pix / frame.x) * frame.x, pix / frame.x);
      vec3 c0 = bfExposed(p, bfMul(e), norm);
      r += bfFeatures(c0) * bfContrast(c0 - bfExpand(start1, size1.x, p, frame, e, frame.x).rgb) * bfOneHot(s);
    }
  }
  return bfStore(r);
}
// w_1,e: gauss_reduce of level 0's weights, slot e.
float bfReduceW0(ivec2 frame, ivec2 at, int e) {
  float w = 0.0;
  for (int j = 0; j < 5; j++) {
    int y = bfMirror(2 * at.y + j - 2, frame.y);
    float row = 0.0;
    for (int i = 0; i < 5; i++) {
      int n = 3 * (y * frame.x + bfMirror(2 * at.x + i - 2, frame.x)) + e;
      int t = n / 4;
      int texelRow = t / frame.x;
      row += bfTap(i) * dot(fetchPrev4(ivec2(t - texelRow * frame.x, 1 + texelRow)), bfOneHot(n - 4 * t));
    }
    w += bfTap(j) * row;
  }
  return w;
}
// G1 stores G_1,e; A1 stores it again (G1's own block is two draws back by
// then) with w_1,e. One function for both, so the program holds one copy of
// the 25 curved taps.
vec4 bfLevelOne(ivec2 frame, ivec2 at, int e, bool weighted) {
  if (e >= bfExposures()) return vec4(0.0);
  vec3 g = bfReduceInput(frame, at, e);
  float w = 0.0;
  if (weighted) w = bfReduceW0(frame, at, e);
  return bfStore(vec4(g, w));
}
// A_k: gauss_reduce of slot e of level k - 1, colour and weight.
vec4 bfBuild(ivec2 frame, int k, ivec2 at, int e) {
  if (e >= bfExposures()) return vec4(0.0);
  ivec2 size;
  int start;
  bfLevel(frame, k - 1, size, start);
  vec4 sum = vec4(0.0);
  for (int j = 0; j < 5; j++) {
    int y = bfMirror(2 * at.y + j - 2, size.y);
    vec4 row = vec4(0.0);
    for (int i = 0; i < 5; i++) {
      row += bfTap(i) * bfSlot(start, size.x, ivec2(bfMirror(2 * at.x + i - 2, size.x), y), e, frame.x);
    }
    sum += bfTap(j) * row;
  }
  return bfStore(sum);
}
// out_k = sum w (G - expand(D_k+1)) / sum w over the exposures; stores
// (G_e - out, 0), or at level 1 (G_e, out[e]).
vec4 bfAssemble(ivec2 frame, int levels, int k, ivec2 at, int e) {
  int exposures = bfExposures();
  ivec2 size;
  int start;
  bfLevel(frame, k, size, start);
  ivec2 coarse;
  int unused;
  bfLevel(frame, k + 1, coarse, unused);
  ivec2 skipped;
  int above;
  bfLevel(frame, k + 2, skipped, above);
  bool top = k == levels - 1;
  vec3 comb = vec3(0.0);
  float weight = 0.0;
  vec3 own = vec3(0.0);
  for (int s = 0; s < 3; s++) {
    if (s < exposures) {
      vec4 a = bfSlot(start, size.x, at, s, frame.x);
      vec3 lap = a.rgb;
      if (!top) lap -= bfExpand(above, coarse.x, at, size, s, frame.x).rgb;
      comb += a.w * lap;
      weight += a.w;
      if (s == e) own = a.rgb;
    }
  }
  vec3 blended = weight > 1.0e-8 ? comb / weight : comb;
  return bfStore(k == 1 ? vec4(own, dot(blended, bfOneHot(e).xyz)) : vec4(own - blended, 0.0));
}
// out_0, max 0: level 0's Laplacians c0 - expand(G1) blended with their
// weights, plus expand(out1); or the unfused curve without float targets.
vec4 bfFinal(ivec2 frame, int levels, ivec2 q) {
  vec3 work = bfWork(q);
  float norm = bfNorm();
  bool fused = fetchPrev4(ivec2(0)).x > 1.25 && bfFits(frame, levels);
  int exposures = fused ? bfExposures() : 1;
  ivec2 size1;
  int start1;
  bfLevel(frame, 1, size1, start1);
  ivec2 size2;
  int start2;
  bfLevel(frame, 2, size2, start2);
  vec3 comb = vec3(0.0);
  float weight = 0.0;
  vec3 out1 = vec3(0.0);
  for (int s = 0; s < 3; s++) {
    vec3 c0 = vec3(0.0);
    if (s < exposures) {
      c0 = bcApplyCurve(work, fused ? bfMul(s) : 1.0, norm);
      if (!fused) return vec4(bfStore(vec4(c0, 1.0)).rgb, 1.0);
    }
    vec4 x = bfExpand(start2, size1.x, q, frame, s, frame.x);
    out1 += x.w * bfOneHot(s).xyz;
    if (s < exposures) {
      vec3 lap = c0 - x.rgb;
      float w = bfFeatures(c0) * bfContrast(lap);
      comb += w * lap;
      weight += w;
    }
  }
  vec3 blended = weight > 1.0e-8 ? comb / weight : comb;
  return vec4(bfStore(vec4(max(blended + out1, vec3(0.0)), 1.0)).rgb, 1.0);
}
`;

/** One call site each; a draw runs one of them, G1 and W1 both levelOne. */
export const FUSION_STEP_CALLS = {
  levelOne: `c = bfLevelOne(frame, at, e, kind == ${STEP.w1});`,
  w0: "c = bfW0(frame, q);",
  build: "c = bfBuild(frame, level, at, e);",
  assemble: "c = bfAssemble(frame, levels, level, at, e);",
  final: "c = bfFinal(frame, levels, q);",
} as const;

export const FUSION_GLSL = `
ivec2 frame = bfFrame();
ivec2 q = ivec2(gl_FragCoord.xy);
int levels = bfLevelCount(frame);
int kind;
int level;
bfSchedule(levels, kind, level);
if (kind == ${STEP.final}) {
  ${FUSION_STEP_CALLS.final}
} else if (kind != ${STEP.idle} && bfFits(frame, levels)) {
  if (kind == ${STEP.w0}) {
    ${FUSION_STEP_CALLS.w0}
  } else {
    ivec2 size;
    int start;
    bfLevel(frame, level, size, start);
    if (kind == ${STEP.assemble}) {
      ivec2 next;
      bfLevel(frame, level + 1, next, start);
    }
    int rel = (q.y - start) * frame.x + q.x;
    if (rel >= 0 && rel < 3 * size.x * size.y) {
      int p = rel / 3;
      int e = rel - 3 * p;
      ivec2 at = ivec2(p - (p / size.x) * size.x, p / size.x);
      if (kind == ${STEP.g1} || kind == ${STEP.w1}) {
        ${FUSION_STEP_CALLS.levelOne}
      } else if (kind == ${STEP.build}) {
        ${FUSION_STEP_CALLS.build}
      } else {
        ${FUSION_STEP_CALLS.assemble}
      }
    }
  }
}
`;

export const FUSION_REGION = "return bfRegion();";
