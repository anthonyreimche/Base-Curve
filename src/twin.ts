// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// One pixel through the transform, the TypeScript twin of transform.ts's GLSL:
// Safelight's linear Rec.709 in, sanitised, into darktable's working space
// (linear Rec.2020), through the curve as process_lut applies it and, under
// its gate, apply_postprocess, then back to Rec.709. What comes out is
// display-linear and signed where a colour leaves Rec.709, before the encode.
//
// The fused colour needs the whole image: fusion/twin.ts has it. This is the
// path the transform draws where it has none (exposure_fusion 0, or the passes'
// result isn't valid, as without float render targets): the curve, then
// apply_postprocess under process_lut's gate, which exposure_fusion > 0 opens
// as process_fusion would.

import { apply, type Vec3 } from "./colour/mat3";
import { REC2020_TO_REC709, REC709_TO_REC2020 } from "./colour/profiles";
import { WORK_PROFILE } from "./colour/work-profile";
import { applyCurve } from "./curve/apply";
import type { LutShift } from "./curve/lut";
import { lumCoeffs, postprocessGate, type Commit } from "./derive";
import { encodeSrgb, sanitise } from "./glsl/common";
import { applyPostprocess } from "./postprocess/twin";

/** The working-space colour after the curve and the post-process (the module's output). */
export function workingPixel(work: Vec3, commit: Commit, shift?: LutShift): Vec3 {
  const { data, curve } = commit;
  const curved = applyCurve(work, 1, curve, data.preserve_colors, WORK_PROFILE, shift);
  const post = postprocessGate(data) || data.exposure_fusion > 0;
  return post ? applyPostprocess(curved, data, WORK_PROFILE, lumCoeffs(data.color_space)) : curved;
}

/** The transform's linear output for a pixel of Safelight's working values. */
export function baseCurvePixel(lin: Vec3, commit: Commit, shift?: LutShift): Vec3 {
  return apply(REC2020_TO_REC709, workingPixel(apply(REC709_TO_REC2020, sanitise(lin)), commit, shift));
}

/** What pipelineToDisplay returns: the linear output, sRGB-encoded with its sign kept. */
export function baseCurveEncoded(lin: Vec3, commit: Commit, shift?: LutShift): Vec3 {
  const o = baseCurvePixel(lin, commit, shift);
  return [encodeSrgb(o[0]), encodeSrgb(o[1]), encodeSrgb(o[2])];
}
