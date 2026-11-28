/*
 *    This file is part of darktable,
 *    Copyright (C) 2017-2023 darktable developers.
 *
 *    darktable is free software: you can redistribute it and/or modify
 *    it under the terms of the GNU General Public License as published by
 *    the Free Software Foundation, either version 3 of the License, or
 *    (at your option) any later version.
 *
 *    darktable is distributed in the hope that it will be useful,
 *    but WITHOUT ANY WARRANTY; without even the implied warranty of
 *    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *    GNU General Public License for more details.
 *
 *    You should have received a copy of the GNU General Public License
 *    along with darktable.  If not, see <http://www.gnu.org/licenses/>.
 */
//
// Transcribes dt_XYZ_2_JzAzBz (colorspaces_inline_conversions.h L849-892) and
// dt_JzAzBz_2_XYZ (L912-974), libre-dt-lab 348375e9a, as the TypeScript twin
// (doubles, the decimals the source writes) and as GLSL. Defined for D65 XYZ;
// the module feeds it the work profile's D50 XYZ, as upstream does (spec 3).

import type { Vec3 } from "./mat3";

const B = 1.15;
const G = 0.66;
const C1 = 0.8359375;
const C2 = 18.8515625;
const C3 = 18.6875;
const N = 0.159301758;
const P = 134.034375;
const D = -0.56;
const D0 = 1.6295499532821566e-11;

// dt_vector_clipneg is MAX(v, 0): NaN becomes 0.
const clipneg = (v: number): number => (v > 0 ? v : 0);
const fmax0 = (v: number): number => (Number.isNaN(v) ? 0 : Math.max(v, 0));

export function xyzToJzazbz(xyz: Vec3): Vec3 {
  const x = B * xyz[0] - (B - 1) * xyz[2];
  const y = G * xyz[1] - (G - 1) * xyz[0];
  const z = xyz[2];
  const lms = [
    0.41478972 * x + 0.579999 * y + 0.014648 * z,
    -0.20151 * x + 1.120649 * y + 0.0531008 * z,
    -0.0166008 * x + 0.2648 * y + 0.6684799 * z,
  ].map((v) => {
    const e = Math.pow(fmax0(v / 10000), N);
    return Math.pow((C1 + C2 * e) / (1 + C3 * e), P);
  });
  const iz = 0.5 * lms[0] + 0.5 * lms[1] + 0 * lms[2];
  const az = 3.524 * lms[0] - 4.066708 * lms[1] + 0.542708 * lms[2];
  const bz = 0.199076 * lms[0] + 1.096799 * lms[1] - 1.295875 * lms[2];
  return [fmax0(((1 + D) * iz) / (1 + D * iz) - D0), az, bz];
}

export function jzazbzToXyz(jab: Vec3): Vec3 {
  const shifted = jab[0] + D0;
  const iz = fmax0(shifted / (1 + D - D * shifted));
  const [az, bz] = [jab[1], jab[2]];
  const lms = [
    1 * iz + 0.1386050432715393 * az + 0.0580473161561189 * bz,
    1 * iz - 0.1386050432715393 * az - 0.0580473161561189 * bz,
    1 * iz - 0.096019242026319 * az - 0.811891896056039 * bz,
  ].map((v) => {
    const e = Math.pow(clipneg(v), 1 / P);
    return 10000 * Math.pow(clipneg((C1 - e) / (C3 * e - C2)), 1 / N);
  });
  const x = 1.9242264357876067 * lms[0] - 1.0047923125953657 * lms[1] + 0.037651404030618 * lms[2];
  const y = 0.3503167620949991 * lms[0] + 0.7264811939316552 * lms[1] - 0.065384422948085 * lms[2];
  const z = -0.0909828109828475 * lms[0] - 0.3127282905230739 * lms[1] + 1.5227665613052603 * lms[2];
  const X = (x + (B - 1) * z) / B;
  return [X, (y + (G - 1) * X) / G, z];
}

// GLSL leaves pow(0, y) undefined for y <= 0 only; every exponent here is
// positive, and the bases are held at or above 0 first, as upstream holds them.
export const JZAZBZ_GLSL = `vec3 bcXyzToJzazbz(vec3 xyz) {
  vec3 p = vec3(1.15 * xyz.x - 0.15 * xyz.z, 0.66 * xyz.y + 0.34 * xyz.x, xyz.z);
  vec3 lms = mat3(0.41478972, -0.20151, -0.0166008, 0.579999, 1.120649, 0.2648, 0.014648, 0.0531008, 0.6684799) * p;
  vec3 e = pow(max(lms / 10000.0, vec3(0.0)), vec3(0.159301758));
  lms = pow((0.8359375 + 18.8515625 * e) / (1.0 + 18.6875 * e), vec3(134.034375));
  vec3 iab = mat3(0.5, 3.524, 0.199076, 0.5, -4.066708, 1.096799, 0.0, 0.542708, -1.295875) * lms;
  return vec3(max(0.44 * iab.x / (1.0 - 0.56 * iab.x) - 1.6295499532821566e-11, 0.0), iab.y, iab.z);
}
vec3 bcJzazbzToXyz(vec3 jab) {
  float shifted = jab.x + 1.6295499532821566e-11;
  float iz = max(shifted / (0.44 + 0.56 * shifted), 0.0);
  vec3 lms = mat3(1.0, 1.0, 1.0, 0.1386050432715393, -0.1386050432715393, -0.096019242026319, 0.0580473161561189, -0.0580473161561189, -0.811891896056039) * vec3(iz, jab.y, jab.z);
  vec3 e = pow(max(lms, vec3(0.0)), vec3(1.0 / 134.034375));
  lms = 10000.0 * pow(max((0.8359375 - e) / (18.6875 * e - 18.8515625), vec3(0.0)), vec3(1.0 / 0.159301758));
  vec3 p = mat3(1.9242264357876067, 0.3503167620949991, -0.0909828109828475, -1.0047923125953657, 0.7264811939316552, -0.3127282905230739, 0.037651404030618, -0.065384422948085, 1.5227665613052603) * lms;
  float x = (p.x + 0.15 * p.z) / 1.15;
  return vec3(x, (p.y - 0.34 * x) / 0.66, p.z);
}`;
