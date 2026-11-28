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
// Copyright (C) 2011-2022 darktable developers (src/common/curve_tools.c),
// part based on nikon_curve.c from UFraw, Copyright 2004-2008 by Shawn
// Freeman, Udi Fuchs; Copyright (C) 2019-2023 darktable developers
// (src/common/rgb_norms.h). GPL-3.0-or-later.
//
// Transcribes CurveDataSample (curve_tools.c L664-737) with catmull_rom_val
// (L524-558) and spline_cubic_val (L616-653), the lookup of apply_legacy_curve
// and apply_curve (basecurve.c L1512-1576) and dt_rgb_norm (rgb_norms.h
// L33-71), libre-dt-lab 348375e9a, as GLSL. lut.ts and apply.ts are its twins.
//
// No texture: the shader works out the one table entry a value reads, from
// the nodes and coefficients derive packs (derive.ts). The index is float
// floor(v · 65536), clamped, and every whole number up to 65535 is a float, so
// no int is needed (stage ints are mediump, about ±2^15). The spline runs in
// float where the C has double intermediates, so a sample may land one step
// from the C's: one LUT step, 1/65536. A spline value whose int conversion
// overflows (v · 65535 at or above 2^31, an ill-conditioned natural cubic's
// swing) is undefined in C; x86 makes it INT_MIN, which the clamp takes to 0,
// and so does this, as the oracle and the twin (lut.ts cInt) do.
//
// CURVE_GLSL is self-contained over the curve uniforms (CURVE_UNIFORM_KEYS):
// a prepass pass that declares those keys can splice it and evaluate the very
// same curve (core 3.2.8 binds a pass uniform named after a derived key to
// the derived value).

import { WORK_PROFILE } from "../colour/work-profile";
import { MAX_NODES } from "../params";
import { glslFloat, glslVec3 } from "../glsl/common";
import { LUT_RES } from "./lut";

const slot = (prefix: string, k: number): string => `${prefix}${Math.floor(k / 4)}.${"xyzw"[k % 4]}`;
const X = (k: number) => slot("bcCurveX", k);
const Y = (k: number) => slot("bcCurveY", k);
const C = (k: number) => slot("bcCurveC", k);

// The interval whose right node is the first above t, else the last: since x
// rises, the last node at or below t with a used node after it. Unrolled from
// here, so no array is indexed and no loop runs (Direct3D 11's rules).
function intervalSelect(): string {
  const lines: string[] = [];
  for (let k = 1; k < MAX_NODES - 1; k++) {
    lines.push(
      `  if (t >= ${X(k)} && ${X(k + 1)} < 1.0e29) { xa = ${X(k)}; xb = ${X(k + 1)}; ya = ${Y(k)}; yb = ${Y(k + 1)}; ca = ${C(k)}; cb = ${C(k + 1)}; }`,
    );
  }
  return lines.join("\n");
}

const WORK_Y = glslVec3([WORK_PROFILE.matrixIn[3], WORK_PROFILE.matrixIn[4], WORK_PROFILE.matrixIn[5]]);

export const CURVE_GLSL = `float bcCurveSample(float xi) {
  if (xi < bcCurveEnds.x) return bcCurveEnds.z;
  if (xi > bcCurveEnds.y) return bcCurveEnds.w;
  float t = xi * ${glslFloat(LUT_RES)};
  float xa = ${X(0)};
  float xb = ${X(1)};
  float ya = ${Y(0)};
  float yb = ${Y(1)};
  float ca = ${C(0)};
  float cb = ${C(1)};
${intervalSelect()}
  float h = xb - xa;
  float v;
  if (bcCurveExp.w < 0.5) {
    float dt = t - xa;
    v = ya + dt * ((yb - ya) / h - (cb / 6.0 + ca / 3.0) * h + dt * (0.5 * ca + dt * ((cb - ca) / (6.0 * h))));
  } else {
    float dx = (t - xa) / h;
    float dx2 = dx * dx;
    float dx3 = dx * dx2;
    v = (2.0 * dx3 - 3.0 * dx2 + 1.0) * ya + (dx3 - 2.0 * dx2 + dx) * h * ca + (-2.0 * dx3 + 3.0 * dx2) * yb + (dx3 - dx2) * h * cb;
  }
  float s = v * 65535.0 + 0.5;
  if (!(s < 2147483648.0)) s = 0.0;
  return clamp(floor(s), 0.0, 65535.0) / 65536.0;
}
float bcCurve(float v) {
  if (v < 1.0) return bcCurveSample(clamp(floor(v * 65536.0), 0.0, 65535.0));
  return bcCurveExp.y * pow(v * bcCurveExp.x, bcCurveExp.z);
}
float bcNorm(vec3 c, float norm) {
  if (norm > 0.5 && norm < 1.5) return dot(${WORK_Y}, c);
  if (norm > 1.5 && norm < 2.5) return max(c.r, max(c.g, c.b));
  if (norm > 3.5 && norm < 4.5) return c.r + c.g + c.b;
  if (norm > 4.5 && norm < 5.5) return sqrt(dot(c, c));
  if (norm > 5.5 && norm < 6.5) {
    vec3 sq = c * c;
    float den = sq.r + sq.g + sq.b;
    return den > 0.0 ? dot(c, sq) / den : 0.0;
  }
  return (c.r + c.g + c.b) / 3.0;
}
vec3 bcApplyCurve(vec3 c, float mul, float norm) {
  if (norm < 0.5) return max(vec3(bcCurve(c.r * mul), bcCurve(c.g * mul), bcCurve(c.b * mul)), vec3(0.0));
  float lum = mul * bcNorm(c, norm);
  float ratio = 1.0;
  if (lum > 0.0) ratio = mul * bcCurve(lum) / lum;
  return max(ratio * c, vec3(0.0));
}`;
