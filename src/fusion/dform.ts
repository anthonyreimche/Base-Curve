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
//
// Transcribes process_fusion (basecurve.c L2215-2407) with gauss_expand and
// gauss_reduce (L1642-1700) recast per output pixel, libre-dt-lab 348375e9a:
// the algebra the GPU runs (glsl.ts), in float32, as kernels the twin below
// and the atlas simulation (test/reference/fusion-gpumodel.ts) both call.
//
// Three facts of the C let it drop most of upstream's storage (review §1.3):
//  - gauss_reduce blurs each channel alone, so the col[1] process_fusion
//    makes before weighting level 0 has the rgb of the one it makes after:
//    level 0's detail is c0 − expand(G1), the level-0 Laplacian;
//  - every weight is at least 0.1 · 0.2 · 0.1, so every level normalises;
//  - with D_k = G_k − out_k kept, out_k = Σ_e w_e (G_k,e − expand(D_k+1,e)) / Σ w_e,
//    which is upstream's comb_k / W_k + expand(out_k+1): expand is linear.
// So a level needs only its own (G, w) per exposure and the D of the level
// above, and level 0 is rebuilt from the input wherever it is needed.
//
// The reduce is upstream's sums in upstream's order (the horizontal taps,
// then the vertical). The expand is a gather: a fine pixel's weight on the
// 3 × 3 coarse pixels around it, the zero-stuffed 1 4 6 4 1 blur folded in,
// mirrored as gauss_blur mirrors at the fine size. Differences from
// upstream's order are float rounding (fusion-dform.test.ts).

import type { Vec3 } from "../colour/mat3";
import type { WorkProfile } from "../colour/work-profile";
import { applyCurve } from "../curve/apply";
import type { CurveData } from "../curve/lut";
import type { Commit } from "../derive";
import { halfSize } from "./layout";
import { TAPS, contrastFactor, exposureIncrement, features, mirror } from "./twin";

const f = Math.fround;

/** Three exposure slots always; slots from `exposures` on are zero and skipped. */
export const SLOTS = 3;

export interface FusionSettings {
  /** exposure_fusion + 1. */
  readonly exposures: number;
  /** exposure_increment for each slot. */
  readonly muls: readonly number[];
  readonly preserve: number;
  readonly curve: CurveData;
  readonly profile: WorkProfile | null;
}

export function fusionSettings(commit: Commit, profile: WorkProfile | null): FusionSettings {
  const d = commit.data;
  return {
    exposures: d.exposure_fusion + 1,
    muls: Array.from({ length: SLOTS }, (_, e) => exposureIncrement(d.exposure_stops, e, d.exposure_fusion, d.exposure_bias)),
    preserve: d.preserve_colors,
    curve: commit.curve,
    profile,
  };
}

/** Exposure e of a working-space pixel through the curve: c_0,e. */
export function exposed(s: FusionSettings, rgb: Vec3, e: number): Vec3 {
  const v = applyCurve(rgb, s.muls[e], s.curve, s.preserve, s.profile);
  return [f(v[0]), f(v[1]), f(v[2])];
}

/** Reads `channels` values of a level at (x, y), inside the level. */
export type LevelRead = (x: number, y: number) => ArrayLike<number>;

/** gauss_reduce at coarse (cx, cy) of a level of size w × h: the blur at (2cx, 2cy). */
export function reduceAt(read: LevelRead, cx: number, cy: number, w: number, h: number, channels: number): number[] {
  const sum = new Array<number>(channels).fill(0);
  const row = new Array<number>(channels);
  for (let j = 0; j < 5; j++) {
    const y = mirror(2 * cy + j - 2, h);
    row.fill(0);
    for (let i = 0; i < 5; i++) {
      const v = read(mirror(2 * cx + i - 2, w), y);
      for (let c = 0; c < channels; c++) row[c] = f(row[c] + f(v[c] * TAPS[i]));
    }
    for (let c = 0; c < channels; c++) sum[c] = f(sum[c] + f(row[c] * TAPS[j]));
  }
  return sum;
}

/** The weights a fine index i of a level n wide gives the coarse indices
 *  (i >> 1) − 1, i >> 1 and (i >> 1) + 1 under gauss_expand: the taps whose
 *  mirrored position is even land on a coarse pixel, times 2 per axis for the
 *  zeros between. */
export function expandWeights(i: number, n: number): [number, number, number] {
  const w: [number, number, number] = [0, 0, 0];
  const b = i >> 1;
  for (let t = 0; t < 5; t++) {
    const m = mirror(i + t - 2, n);
    const o = (m >> 1) - b + 1;
    if ((m & 1) === 0 && o >= 0 && o < 3) w[o] += 2 * TAPS[t];
  }
  return w;
}

/** gauss_expand of the level above at fine (fx, fy) of a level fw × fh. */
export function expandAt(read: LevelRead, fx: number, fy: number, fw: number, fh: number, channels: number): number[] {
  const wx = expandWeights(fx, fw);
  const wy = expandWeights(fy, fh);
  const sum = new Array<number>(channels).fill(0);
  for (let oy = 0; oy < 3; oy++) {
    for (let ox = 0; ox < 3; ox++) {
      const w = wy[oy] * wx[ox];
      if (w > 0) {
        const v = read((fx >> 1) + ox - 1, (fy >> 1) + oy - 1);
        for (let c = 0; c < channels; c++) sum[c] = f(sum[c] + f(w * v[c]));
      }
    }
  }
  return sum;
}

/** Level 0's weight of an exposure: compute_features times 0.1 + |c0 − expand(G1)|. */
export function weight0(c0: Vec3, expandedG1: ArrayLike<number>): number {
  return f(features(c0[0], c0[1], c0[2]) * contrastFactor(f(c0[0] - expandedG1[0]), f(c0[1] - expandedG1[1]), f(c0[2] - expandedG1[2])));
}

/** (G, w) of each slot of a level at one position. */
export type Slot = ArrayLike<number>;

/**
 * out_k at a position from its slots' (G, w) and, below the top, the D of
 * the level above expanded here, slot by slot: Σ w (G − D↑) / Σ w, upstream's
 * blend, normalise and reconstruct in one. Then what level k stores for
 * slot e: (G_e − out, 0), or at level 1 (G_e, out[e]), so the final draw has
 * G1 and out1 both.
 */
export function assembleSlot(slots: readonly Slot[], expandedD: readonly (ArrayLike<number> | null)[], exposures: number, e: number, levelOne: boolean): number[] {
  const comb = [0, 0, 0];
  let weight = 0;
  for (let s = 0; s < exposures; s++) {
    const a = slots[s];
    const d = expandedD[s];
    for (let c = 0; c < 3; c++) comb[c] = f(comb[c] + f(a[3] * (d ? f(a[c] - d[c]) : a[c])));
    weight = f(weight + a[3]);
  }
  const out = comb.map((v) => (weight > 1e-8 ? f(v / weight) : v));
  const own = e < exposures ? slots[e] : [0, 0, 0, 0];
  return levelOne ? [own[0], own[1], own[2], out[e]] : [f(own[0] - out[0]), f(own[1] - out[1]), f(own[2] - out[2]), 0];
}

/** out_0 at a pixel, max 0: level 0's Laplacians blended with their weights,
 *  normalised, and out1 expanded onto them. `l1` holds the expand of level
 *  1's three slots here, (G1_e, out1[e]). */
export function finalPixel(c0: readonly Vec3[], l1: readonly ArrayLike<number>[], exposures: number): Vec3 {
  const comb = [0, 0, 0];
  let weight = 0;
  for (let e = 0; e < exposures; e++) {
    const c = c0[e];
    const g = l1[e];
    const lap = [f(c[0] - g[0]), f(c[1] - g[1]), f(c[2] - g[2])];
    const w = f(features(c[0], c[1], c[2]) * contrastFactor(lap[0], lap[1], lap[2]));
    for (let ch = 0; ch < 3; ch++) comb[ch] = f(comb[ch] + f(w * lap[ch]));
    weight = f(weight + w);
  }
  const out = comb.map((v, ch) => {
    const n = weight > 1e-8 ? f(v / weight) : v;
    const o = f(n + l1[ch][3]);
    return o > 0 ? o : 0;
  });
  return [out[0], out[1], out[2]];
}

const at = (data: Float32Array, w: number, channels: number) => (x: number, y: number) => data.subarray(channels * (y * w + x), channels * (y * w + x) + channels);

/**
 * The fused colour (max 0, before apply_postprocess) by the D-form, over a
 * working-space RGBA image, at `levels` levels (layout.ts fusionLevels).
 */
export function fuseDForm(input: Float32Array, width: number, height: number, s: FusionSettings, levels: number): Float32Array {
  const E = s.exposures;
  const npix = width * height;
  const sizes: [number, number][] = [[width, height]];
  for (let k = 1; k < levels; k++) sizes.push([halfSize(sizes[k - 1][0]), halfSize(sizes[k - 1][1])]);
  const [w1, h1] = sizes[1];

  const c0 = Array.from({ length: E }, (_, e) => {
    const out = new Float32Array(3 * npix);
    for (let p = 0; p < npix; p++) out.set(exposed(s, [input[4 * p], input[4 * p + 1], input[4 * p + 2]], e), 3 * p);
    return out;
  });
  const exposedAt = (e: number, x: number, y: number): Vec3 => {
    const o = 3 * (y * width + x);
    return [c0[e][o], c0[e][o + 1], c0[e][o + 2]];
  };

  // A[k][e]: (G, w) of level k, slot e; zero for slots past E.
  const A: Float32Array[][] = [[]];
  A.push(
    Array.from({ length: SLOTS }, (_, e) => {
      const level = new Float32Array(4 * w1 * h1);
      if (e >= E) return level;
      const g1 = new Float32Array(3 * w1 * h1);
      for (let y = 0; y < h1; y++) for (let x = 0; x < w1; x++) g1.set(reduceAt(at(c0[e], width, 3), x, y, width, height, 3), 3 * (y * w1 + x));
      const w0 = new Float32Array(npix);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) w0[y * width + x] = weight0(exposedAt(e, x, y), expandAt(at(g1, w1, 3), x, y, width, height, 3));
      }
      for (let y = 0; y < h1; y++) {
        for (let x = 0; x < w1; x++) {
          const o = y * w1 + x;
          level.set(g1.subarray(3 * o, 3 * o + 3), 4 * o);
          level[4 * o + 3] = reduceAt(at(w0, width, 1), x, y, width, height, 1)[0];
        }
      }
      return level;
    }),
  );
  for (let k = 2; k < levels; k++) {
    const [w, h] = sizes[k];
    const [fw, fh] = sizes[k - 1];
    A.push(
      A[k - 1].map((below, e) => {
        const level = new Float32Array(4 * w * h);
        if (e >= E) return level;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) level.set(reduceAt(at(below, fw, 4), x, y, fw, fh, 4), 4 * (y * w + x));
        return level;
      }),
    );
  }

  // D[e] of the level above, coarse to fine; at level 1, (G1, out1[e]).
  let above: Float32Array[] | null = null;
  for (let k = levels - 1; k >= 1; k--) {
    const [w, h] = sizes[k];
    const next = Array.from({ length: SLOTS }, () => new Float32Array(4 * w * h));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = 4 * (y * w + x);
        const slots = A[k].map((level) => level.subarray(o, o + 4));
        const expanded = A[k].map((_, e) => (above && e < E ? expandAt(at(above[e], sizes[k + 1][0], 4), x, y, w, h, 4) : null));
        for (let e = 0; e < SLOTS; e++) next[e].set(assembleSlot(slots, expanded, E, e, k === 1), o);
      }
    }
    above = next;
  }
  const l1 = above!;

  const fused = new Float32Array(3 * npix);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = Array.from({ length: E }, (_, e) => exposedAt(e, x, y));
      const expanded = l1.map((slot) => expandAt(at(slot, w1, 4), x, y, width, height, 4));
      fused.set(finalPixel(c, expanded, E), 3 * (y * width + x));
    }
  }
  return fused;
}
