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
// Copyright (C) 2019-2023 darktable developers (src/common/rgb_norms.h). GPL-3.0-or-later.
//
// Transcribes apply_legacy_curve (basecurve.c L1512-1540), apply_curve
// (L1543-1576), the curve dispatch of process_lut and process_fusion
// (L2193-2196, L2279-2285) and dt_rgb_norm (rgb_norms.h L33-71) with
// dt_ioppr_get_rgb_matrix_luminance and dt_camera_rgb_luminance, libre-dt-lab
// 348375e9a. In floats as the C runs; the fusion twin reuses applyCurve with
// its exposure multipliers.

import type { Vec3 } from "../colour/mat3";
import type { WorkProfile } from "../colour/work-profile";
import { lookup, type CurveData, type LutShift } from "./lut";

const f = Math.fround;
// fmaxf returns the argument that isn't NaN.
const fmaxf = (a: number, b: number): number => (Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.max(a, b));

export const RGB_NORM_NONE = 0;
export const RGB_NORM_LUMINANCE = 1;
export const RGB_NORM_MAX = 2;
export const RGB_NORM_AVERAGE = 3;
export const RGB_NORM_SUM = 4;
export const RGB_NORM_NORM = 5;
export const RGB_NORM_POWER = 6;

const CAMERA_LUMINANCE = [f(0.2225045), f(0.7168786), f(0.0606169)];

/** dt_rgb_norm of a float pixel. LUMINANCE is the work profile's Y row (its
 *  matrices are linear: no TRC), else the camera luminance; any other norm,
 *  NONE included, is the average. */
export function rgbNorm(rgb: Vec3, norm: number, profile: WorkProfile | null): number {
  const [r, g, b] = rgb;
  switch (norm) {
    case RGB_NORM_LUMINANCE: {
      const k = profile ? [f(profile.matrixIn[3]), f(profile.matrixIn[4]), f(profile.matrixIn[5])] : CAMERA_LUMINANCE;
      return f(f(f(k[0] * r) + f(k[1] * g)) + f(k[2] * b));
    }
    case RGB_NORM_MAX:
      return fmaxf(fmaxf(r, g), b);
    case RGB_NORM_SUM:
      return f(f(r + g) + b);
    case RGB_NORM_NORM:
      return f(Math.sqrt(f(f(f(r * r) + f(g * g)) + f(b * b))));
    case RGB_NORM_POWER: {
      const R = f(r * r);
      const G = f(g * g);
      const B = f(b * b);
      return f(f(f(f(r * R) + f(g * G)) + f(b * B)) / f(f(R + G) + B));
    }
    default:
      return f(f(f(r + g) + b) / 3);
  }
}

const toFloat = (v: Vec3): Vec3 => [f(v[0]), f(v[1]), f(v[2])];

/** apply_legacy_curve: the curve on each channel of rgb · mul, so hues may shift. */
export function applyLegacyCurve(rgb: Vec3, mul: number, curve: CurveData, shift?: LutShift): Vec3 {
  const m = f(mul);
  const one = (c: number) => fmaxf(lookup(curve, f(f(c) * m), shift), 0);
  return [one(rgb[0]), one(rgb[1]), one(rgb[2])];
}

/** apply_curve: the curve on the norm of rgb · mul, every channel scaled by
 *  curve(norm) / norm. A norm at or below 0 (or NaN) leaves the pixel as it is,
 *  clamped at 0; one under 1/65536 reads table[0] and goes black. */
export function applyNormCurve(rgb: Vec3, norm: number, mul: number, curve: CurveData, profile: WorkProfile | null, shift?: LutShift): Vec3 {
  const p = toFloat(rgb);
  const m = f(mul);
  const lum = f(m * rgbNorm(p, norm, profile));
  let ratio = 1;
  if (lum > 0) ratio = f(f(m * lookup(curve, lum, shift)) / lum);
  return [fmaxf(f(ratio * p[0]), 0), fmaxf(f(ratio * p[1]), 0), fmaxf(f(ratio * p[2]), 0)];
}

/** The curve as process_lut and process_fusion apply it: preserve_colors NONE
 *  is the per-channel legacy curve, any other value the norm it names. */
export function applyCurve(rgb: Vec3, mul: number, curve: CurveData, preserveColors: number, profile: WorkProfile | null, shift?: LutShift): Vec3 {
  return preserveColors === RGB_NORM_NONE
    ? applyLegacyCurve(rgb, mul, curve, shift)
    : applyNormCurve(rgb, preserveColors, mul, curve, profile, shift);
}
