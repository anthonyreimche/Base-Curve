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
// Transcribes process_fusion (basecurve.c L2215-2407), compute_features
// (L1578-1603), gauss_blur, gauss_expand and gauss_reduce (L1605-1700),
// exposure_increment (L904-908) and dt_fast_expf (math.h L418-430),
// libre-dt-lab 348375e9a.
//
// The whole image in upstream's order and in float32, one rounding per C
// operation, so the pyramid is the float build's. The curve is the engine's
// apply.ts, as process_fusion calls apply_legacy_curve / apply_curve with
// each exposure's multiplier; apply_postprocess is the engine's twin.
//
// Departures, both where upstream reads memory it never allocated: the level
// count is held at 2 or more (layout.ts fusionLevels), and the mirror is
// clamped into a level under 3 px wide (frames of 4 px or less).

import type { Vec3 } from "../colour/mat3";
import type { WorkProfile } from "../colour/work-profile";
import { applyCurve } from "../curve/apply";
import { lumCoeffs, type Commit } from "../derive";
import { applyPostprocess } from "../postprocess/twin";
import { fusionLevels, halfSize } from "./layout";

const f = Math.fround;

/** gauss_blur's taps, 1 4 6 4 1 over 16: exact in float. */
export const TAPS = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16] as const;

/** gauss_blur's boundary, MIN(MAX(-i, i), n - (i - n + 1)): about pixel 0 on
 *  the left, about the half pixel past the edge on the right. Clamped into
 *  the level, which changes nothing from 3 px up. */
export function mirror(i: number, n: number): number {
  return Math.min(Math.max(Math.min(Math.abs(i), 2 * n - 1 - i), 0), n - 1);
}

/** exposure_increment: 2^(stops·e + stops·fusion·(bias − 1)/2), in float. */
export function exposureIncrement(stops: number, e: number, fusion: number, bias: number): number {
  const s = f(stops);
  const offset = f(f(f(s * f(fusion)) * f(f(bias) - 1)) / 2);
  return f(2 ** f(f(s * e) + offset));
}

const bits = new DataView(new ArrayBuffer(4));

/** dt_fast_expf: Schraudolph's exponential, a float laid over an int, for x in [-100, 0]. */
export function fastExpf(x: number): number {
  const k0 = Math.trunc(f(1065353216 + f(f(x) * 11401300)));
  bits.setInt32(0, k0 > 0 ? k0 : 0);
  return bits.getFloat32(0);
}

const C = f(0.54);
const TENTH = f(0.1);
const FIFTH = f(0.2);
const SAT_FLOOR = f(1e-4);

/** compute_features' weight of one pixel: saturation times well-exposedness. */
export function features(r: number, g: number, b: number): number {
  const max = Math.max(r, Math.max(g, b));
  const min = Math.min(r, Math.min(g, b));
  const sat = f(TENTH + f(f(TENTH * f(max - min)) / (SAT_FLOOR > max ? SAT_FLOOR : max)));
  let v = Math.abs(f(r - C));
  v = Math.max(Math.abs(f(g - C)), v);
  v = Math.max(Math.abs(f(b - C)), v);
  const exp = f(FIFTH + fastExpf(f(f(-v * v) / 0.25)));
  return f(sat * exp);
}

/** The local-contrast factor process_fusion multiplies level 0's weight by: 0.1 + |detail|. */
export const contrastFactor = (dr: number, dg: number, db: number): number => f(TENTH + f(Math.sqrt(f(f(f(dr * dr) + f(dg * dg)) + f(db * db)))));

/** gauss_blur, four channels, horizontally into a temporary and then vertically. `output` may be `input`. */
function gaussBlur(input: Float32Array, output: Float32Array, wd: number, ht: number): void {
  const tmp = new Float32Array(4 * wd * ht);
  for (let j = 0; j < ht; j++) {
    for (let i = 0; i < wd; i++) {
      const o = 4 * (j * wd + i);
      for (let ii = -2; ii <= 2; ii++) {
        const s = 4 * (j * wd + mirror(i + ii, wd));
        const w = TAPS[ii + 2];
        for (let c = 0; c < 4; c++) tmp[o + c] = tmp[o + c] + f(input[s + c] * w);
      }
    }
  }
  output.fill(0);
  for (let i = 0; i < wd; i++) {
    for (let j = 0; j < ht; j++) {
      const o = 4 * (j * wd + i);
      for (let jj = -2; jj <= 2; jj++) {
        const s = 4 * (mirror(j + jj, ht) * wd + i);
        const w = TAPS[jj + 2];
        for (let c = 0; c < 4; c++) output[o + c] = output[o + c] + f(tmp[s + c] * w);
      }
    }
  }
}

/** gauss_expand: the coarse level at every even pixel, times 4, zeros between, blurred. */
function gaussExpand(coarse: Float32Array, fine: Float32Array, wd: number, ht: number): void {
  const cw = halfSize(wd);
  fine.fill(0);
  for (let j = 0; j < ht; j += 2) {
    for (let i = 0; i < wd; i += 2) {
      for (let c = 0; c < 4; c++) fine[4 * (j * wd + i) + c] = 4 * coarse[4 * ((j >> 1) * cw + (i >> 1)) + c];
    }
  }
  gaussBlur(fine, fine, wd, ht);
}

/** gauss_reduce: blur, keep the even pixels; with `detail`, input − expand(coarse) there. */
function gaussReduce(input: Float32Array, coarse: Float32Array, detail: Float32Array | null, wd: number, ht: number): void {
  const cw = halfSize(wd);
  const ch = halfSize(ht);
  const blurred = new Float32Array(4 * wd * ht);
  gaussBlur(input, blurred, wd, ht);
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      for (let c = 0; c < 4; c++) coarse[4 * (j * cw + i) + c] = blurred[4 * (2 * j * wd + 2 * i) + c];
    }
  }
  if (detail) {
    gaussExpand(coarse, detail, wd, ht);
    for (let k = 0; k < 4 * wd * ht; k++) detail[k] = input[k] - detail[k];
  }
}

export interface FusionResult {
  /** max(comb[0], 0): the fused colour apply_postprocess receives, RGB. */
  readonly fused: Float32Array;
  /** The module's output, RGB. */
  readonly out: Float32Array;
  readonly levels: number;
}

/**
 * process_fusion over a working-space RGBA image, rad given (the oracle's
 * MIN(wd, ceilf(256 · scale / iscale)), or layout.ts fusionRad for a pass).
 * `profile` is the work profile, null for upstream's no-profile fallbacks.
 */
export function processFusion(
  input: Float32Array,
  wd: number,
  ht: number,
  commit: Commit,
  rad: number,
  profile: WorkProfile | null,
): FusionResult {
  const { data: d, curve } = commit;
  const levels = fusionLevels(wd, ht, rad);
  const sizes: [number, number][] = [[wd, ht]];
  for (let k = 1; k < levels; k++) sizes.push([halfSize(sizes[k - 1][0]), halfSize(sizes[k - 1][1])]);
  const col = sizes.map(([w, h]) => new Float32Array(4 * w * h));
  const comb = sizes.map(([w, h]) => new Float32Array(4 * w * h));
  const out = new Float32Array(4 * wd * ht);
  const npix = wd * ht;

  for (let e = 0; e < d.exposure_fusion + 1; e++) {
    const mul = exposureIncrement(d.exposure_stops, e, d.exposure_fusion, d.exposure_bias);
    const c0 = col[0];
    for (let k = 0; k < npix; k++) {
      const px: Vec3 = [input[4 * k], input[4 * k + 1], input[4 * k + 2]];
      const v = applyCurve(px, mul, curve, d.preserve_colors, profile);
      c0[4 * k] = v[0];
      c0[4 * k + 1] = v[1];
      c0[4 * k + 2] = v[2];
      c0[4 * k + 3] = features(c0[4 * k], c0[4 * k + 1], c0[4 * k + 2]);
    }
    // col[1] here only serves the detail; the loop below makes it again from
    // the contrast-weighted level 0, so the factor reaches every level.
    gaussReduce(c0, col[1], out, wd, ht);
    for (let k = 0; k < 4 * npix; k += 4) c0[k + 3] = f(c0[k + 3] * contrastFactor(out[k], out[k + 1], out[k + 2]));
    for (let k = 1; k < levels; k++) gaussReduce(col[k - 1], col[k], null, sizes[k - 1][0], sizes[k - 1][1]);

    for (let k = levels - 1; k >= 0; k--) {
      const [w, h] = sizes[k];
      const top = k === levels - 1;
      if (!top) gaussExpand(col[k + 1], out, w, h);
      const ck = col[k];
      const bk = comb[k];
      for (let x = 0; x < 4 * w * h; x += 4) {
        const wt = ck[x + 3];
        for (let c = 0; c < 3; c++) bk[x + c] = bk[x + c] + f(wt * (top ? ck[x + c] : f(ck[x + c] - out[x + c])));
        bk[x + 3] = bk[x + 3] + wt;
      }
    }
  }

  for (let k = levels - 1; k >= 0; k--) {
    const [w, h] = sizes[k];
    const bk = comb[k];
    for (let i = 0; i < 4 * w * h; i += 4) {
      if (bk[i + 3] > 1e-8) for (let c = 0; c < 3; c++) bk[i + c] = bk[i + c] / bk[i + 3];
    }
    if (k < levels - 1) {
      gaussExpand(comb[k + 1], out, w, h);
      for (let x = 0; x < 4 * w * h; x += 4) for (let c = 0; c < 3; c++) bk[x + c] = bk[x + c] + out[x + c];
    }
  }

  const fused = new Float32Array(3 * npix);
  const result = new Float32Array(3 * npix);
  const lum = lumCoeffs(d.color_space);
  for (let k = 0; k < npix; k++) {
    // fmaxf(x, 0) answers 0 for a NaN
    const at = (c: number) => (comb[0][4 * k + c] > 0 ? comb[0][4 * k + c] : 0);
    const v: Vec3 = [at(0), at(1), at(2)];
    const o = applyPostprocess(v, d, profile, lum);
    for (let c = 0; c < 3; c++) {
      fused[3 * k + c] = v[c];
      result[3 * k + c] = o[c];
    }
  }
  return { fused, out: result, levels };
}
