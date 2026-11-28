// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The display transform: Christian Bouhon's libre-dt-lab base curve
// (src/iop/basecurve.c, 348375e9a) as the photo's tone mapper. Safelight
// hands pipelineToDisplay scene-linear Rec.709 at the camera's exposure (no
// baseline, no shoulder: skipBaseCurve and skipToneShoulder); the transform
// takes it into darktable's working space, linear Rec.2020 (Parametric Tone
// Mappers' REC709_TO_REC2020), applies the curve and the post-process there
// as process_lut does, and returns Rec.709, sRGB-encoded with the sign kept
// as PTM's transforms do. No exposure offset stands in for darktable's +0.7 EV
// scene default: Safelight's camera exposure is the starting point.
//
// Exposure fusion (src/fusion) hands baseCurveTransform a FusionHook, whose
// prepass draws the fused, curved colour (working space) as slTransformPass
// and whose `fused` expression pipelineToDisplay then reads while
// exposure_fusion > 0 and core says the passes' result is there
// (slTransformPassValid, core 3.2.8: false without float render targets, where
// the passes would read the unedited source at 8 bits, and wherever else they
// didn't draw it). Without it, or without a hook, the curve path stands in for
// the fused colour. Either way apply_postprocess runs ungated while
// exposure_fusion > 0, as process_fusion runs it.

import { REC2020_TO_REC709, REC709_TO_REC2020 } from "./colour/profiles";
import { CURVE_GLSL } from "./curve/glsl";
import { CURVE_UNIFORM_KEYS, UNIFORM_TYPES, deriveBaseCurve, type BaseCurveUniforms } from "./derive";
import { ENCODE_GLSL, SANITISE_GLSL, glslMat3 } from "./glsl/common";
import { declarations, readParams, uniformDeclarations } from "./param-table";
import { BASE_CURVE_DEFAULTS, BASE_CURVE_PARAMS } from "./params";
import { POSTPROCESS_GLSL } from "./postprocess/glsl";
import type { PipelineContribution, TransformPrepass, UniformDeclaration } from "./safelight";

export const BASE_CURVE_ID = "base-curve.transform";

/** The uniforms of the defaults: what a photo renders with if derive's results are ever missing. */
export const BASE_CURVE_DEFAULT_UNIFORMS: BaseCurveUniforms = deriveBaseCurve(BASE_CURVE_DEFAULTS);

/** What exposure fusion adds to the transform. */
export interface FusionHook {
  /** The fusion passes; their result reaches the GLSL as slTransformPass. */
  readonly prepass: TransformPrepass;
  /** A GLSL expression for the fused colour in the working space (linear
   *  Rec.2020), after the curve and the merge, before apply_postprocess;
   *  typically over slTransformPass. Read only while exposure_fusion > 0
   *  and slTransformPassValid. */
  readonly fused: string;
  /** GLSL functions `fused` calls, if any. */
  readonly helpers?: string;
}

export const BASE_CURVE_HELPERS = `${SANITISE_GLSL}
${ENCODE_GLSL}
${CURVE_GLSL}
${POSTPROCESS_GLSL}`;

/** pipelineToDisplay, with the fused path when a builder supplies one. bcFlags
 *  is (workflow_mode, preserve_colors, process_lut's gate, exposure_fusion).
 *  The fused colour is read only where core says the passes drew it
 *  (slTransformPassValid, declared only for a transform with a prepass);
 *  elsewhere the curve at full precision stands in. apply_postprocess runs
 *  under process_lut's gate, or ungated while fusion is asked for, as
 *  process_fusion runs it, fused colour or not. */
export function transformGlsl(fused?: string): string {
  const curve = "c = bcApplyCurve(work, 1.0, bcFlags.y);";
  const choose = fused
    ? `if (bcFlags.w > 0.5 && slTransformPassValid) {
    c = ${fused};
  } else {
    ${curve}
  }`
    : curve;
  return `vec3 pipelineToDisplay(vec3 lin) {
  vec3 work = ${glslMat3(REC709_TO_REC2020)} * bcSanitise(lin);
  vec3 c;
  ${choose}
  if (bcFlags.z > 0.5 || bcFlags.w > 0.5) c = bcPostprocess(c);
  return bcEncode(${glslMat3(REC2020_TO_REC709)} * c);
}`;
}

export function baseCurveTransform(fusion?: FusionHook): PipelineContribution {
  return {
    id: BASE_CURVE_ID,
    name: "Base Curve",
    description:
      "Base Curve: a curve you draw, then one of four tone-mapping methods (display, kinematic, dynamic, cinematic DRT), colour looks and gamut compression, after Christian Bouhon's base curve.",
    glsl: transformGlsl(fusion?.fused),
    helpers: fusion?.helpers ? `${BASE_CURVE_HELPERS}\n${fusion.helpers}` : BASE_CURVE_HELPERS,
    skipBaseCurve: true,
    skipToneShoulder: true,
    params: declarations(BASE_CURVE_PARAMS),
    derive: {
      uniforms: uniformDeclarations(UNIFORM_TYPES, BASE_CURVE_DEFAULT_UNIFORMS),
      fn: (values) => deriveBaseCurve(readParams(BASE_CURVE_PARAMS, values)),
    },
    ...(fusion ? { prepass: fusion.prepass } : {}),
  };
}

/** The curve's uniforms as a prepass pass declares them, so the pass binds the
 *  derived values (core 3.2.8) and can splice CURVE_GLSL. */
export const curvePassUniforms = (): UniformDeclaration[] =>
  CURVE_UNIFORM_KEYS.map((key) => ({ key, glslType: UNIFORM_TYPES[key], default: BASE_CURVE_DEFAULT_UNIFORMS[key] }));
