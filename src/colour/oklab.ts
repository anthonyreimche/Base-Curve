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
// Transcribes rgb_to_oklab_cpu (basecurve.c L1702-1715), oklab_to_rgb_cpu
// (L1717-1728), _aces_tone_map (L1482-1491) and ACES_RRT_ODT_tonemap
// (L1500-1509), libre-dt-lab 348375e9a, as the TypeScript twin (doubles) and
// as GLSL. Oklab is Björn Ottosson's (2020), on linear sRGB primaries; mode 3
// applies it to the working Rec.2020 values as they are, as upstream does
// (spec 7.9). The ACES fits are Krzysztof Narkowicz's (2016) and Stephen
// Hill's BakingLab RRT+ODT fit.

import type { Vec3 } from "./mat3";

const fmax0 = (v: number): number => (Number.isNaN(v) ? 0 : Math.max(v, 0));
// glib's CLAMP: NaN passes through.
const clamp01 = (x: number): number => (x > 1 ? 1 : x < 0 ? 0 : x);

export function rgbToOklab(rgb: Vec3): Vec3 {
  const [r, g, b] = rgb;
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const l_ = Math.cbrt(fmax0(l));
  const m_ = Math.cbrt(fmax0(m));
  const s_ = Math.cbrt(fmax0(s));
  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720403 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ];
}

export function oklabToRgb(lab: Vec3): Vec3 {
  const l_ = lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2];
  const m_ = lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2];
  const s_ = lab[0] - 0.0894841775 * lab[1] - 1.291485548 * lab[2];
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Narkowicz's ACES fit, mode 1. */
export function acesNarkowicz(x: number): number {
  return clamp01((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
}

/** Hill's RRT+ODT fit, modes 2 and 3. */
export function acesHill(x: number): number {
  return clamp01((x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
}

// cbrt of a value at or above 0: pow(0, 1/3) is defined (a positive exponent),
// but a driver's exp2(log2(0) / 3) is the one place that could disagree, so 0 stays 0.
export const OKLAB_GLSL = `float bcCbrt(float v) {
  return v > 0.0 ? pow(v, 1.0 / 3.0) : 0.0;
}
vec3 bcRgbToOklab(vec3 c) {
  vec3 lms = mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005) * c;
  vec3 r = vec3(bcCbrt(lms.x), bcCbrt(lms.y), bcCbrt(lms.z));
  return mat3(0.2104542553, 1.9779984951, 0.0259040371, 0.793617785, -2.428592205, 0.7827717662, -0.0040720403, 0.4505937099, -0.808675766) * r;
}
vec3 bcOklabToRgb(vec3 lab) {
  vec3 r = mat3(1.0, 1.0, 1.0, 0.3963377774, -0.1055613458, -0.0894841775, 0.2158037573, -0.0638541728, -1.291485548) * lab;
  return mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.707614701) * (r * r * r);
}
float bcAcesNarkowicz(float x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
float bcAcesHill(float x) {
  return clamp((x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081), 0.0, 1.0);
}`;
