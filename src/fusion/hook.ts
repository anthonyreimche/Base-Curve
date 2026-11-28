// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// Exposure fusion as the transform's prepass (transform.ts FusionHook): one
// four-channel pass of FUSION_DRAWS regioned draws over the dual-bank atlas
// (layout.ts, glsl.ts), dormant while exposure_fusion is 0. Its result is
// the fused colour in the working space, before apply_postprocess, which
// pipelineToDisplay then runs on it ungated, as process_fusion does.
//
// The pass binds derived uniforms only (core 3.2.8's derived pass uniforms):
// the fusion settings as derive committed them (bcFusion: ints rounded, every
// value held to its range, where core would bind a bag's int truncated) and
// the curve. Core reruns the passes when a value they bind changes, so a
// post-process edit costs no fusion, while a curve drag reruns all of it.
//
// Depth tracks the pass's resolution, as darktable's does (design §11 A7):
// rad is upstream's 256 · scale / iscale with the pass against the decoded
// source, so Develop at 4096 px of a 6000 px RAW, an export at full size and
// a thumbnail fuse over different numbers of levels, as darktable's
// darkroom, export and preview pipes do. The passes see the uncropped frame,
// where darktable crops ahead of basecurve, so its borders differ there.

import type { UniformDeclaration } from "../safelight";
import { BASE_CURVE_DEFAULT_UNIFORMS, curvePassUniforms, type FusionHook } from "../transform";
import { FUSION_GLSL, FUSION_HELPERS, FUSION_REGION } from "./glsl";
import { FUSION_DRAWS } from "./layout";

/** The fusion settings the pass reads, as derive declares them. */
const fusionSettingsUniform = (): UniformDeclaration => ({
  key: "bcFusion",
  glslType: "vec4",
  default: BASE_CURVE_DEFAULT_UNIFORMS.bcFusion,
});

export function fusionPassUniforms(): UniformDeclaration[] {
  return [fusionSettingsUniform(), ...curvePassUniforms()];
}

export function fusionHook(): FusionHook {
  return {
    prepass: {
      passes: [
        {
          glsl: FUSION_GLSL,
          helpers: FUSION_HELPERS,
          region: FUSION_REGION,
          channels: 4,
          iterations: FUSION_DRAWS,
          uniforms: fusionPassUniforms(),
        },
      ],
      // bcFusion is all 0 exactly while exposure_fusion is.
      dormantWhen: { bcFusion: [0, 0, 0, 0] },
    },
    fused: "bcSanitise(slTransformPass)",
  };
}
