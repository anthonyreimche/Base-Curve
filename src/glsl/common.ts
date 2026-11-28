// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The GLSL every part of the transform splices in, and its TypeScript twins:
// the entry sanitiser and the exit encode are Parametric Tone Mappers'
// ptmSanitise and ptmEncode (its src/glsl/common.ts), under this extension's
// prefix, so the transforms treat what they receive and hand on alike.

import { columnMajor, type Mat3, type Vec3 } from "../colour/mat3";

export function glslFloat(x: number): string {
  const s = x.toPrecision(10);
  return /[.e]/.test(s) ? s : `${s}.0`;
}

export const glslVec3 = (v: Vec3): string => `vec3(${v.map(glslFloat).join(", ")})`;

export const glslMat3 = (m: Mat3): string => `mat3(${columnMajor(m).map(glslFloat).join(", ")})`;

// Safelight decodes a transform's output as the sRGB curve; the sign is kept
// and there's no ceiling, so out-of-gamut colours reach the core's output
// stage signed. mix with a bvec3 selects, so pow's result for a branch not
// taken can't leak in.
export const ENCODE_GLSL = `vec3 bcEncode(vec3 x) {
  vec3 a = abs(x);
  vec3 e = mix(a * 12.92, 1.055 * pow(a, vec3(1.0 / 2.4)) - 0.055, greaterThanEqual(a, vec3(0.0031308)));
  return sign(x) * e;
}`;

// isnan may be folded away by some compilers; the clamp still bounds infinities.
export const SANITISE_GLSL = `vec3 bcSanitise(vec3 c) {
  return vec3(
    isnan(c.r) ? 0.0 : clamp(c.r, -1.0e6, 1.0e6),
    isnan(c.g) ? 0.0 : clamp(c.g, -1.0e6, 1.0e6),
    isnan(c.b) ? 0.0 : clamp(c.b, -1.0e6, 1.0e6));
}`;

export function encodeSrgb(x: number): number {
  const a = Math.abs(x);
  const e = a < 0.0031308 ? a * 12.92 : 1.055 * Math.pow(a, 1 / 2.4) - 0.055;
  return Math.sign(x) * e;
}

export function sanitise(v: Vec3): Vec3 {
  const s = (c: number) => (Number.isNaN(c) ? 0 : Math.min(1e6, Math.max(-1e6, c)));
  return [s(v[0]), s(v[1]), s(v[2])];
}
