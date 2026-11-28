// The oracle's postprocess cases name their params as build.mjs's defaults()
// does; these are the extension's params for one, on the default curve.

import { BASE_CURVE_DEFAULTS, type BaseCurveParams } from "../../src/params";

export interface FixtureParams {
  fusion: number;
  stops: number;
  bias: number;
  preserve: number;
  mode: number;
  shadow_lift: number;
  highlight_gain: number;
  ucs: number;
  saturation_boost: number;
  gamut_strength: number;
  highlight_corr: number;
  color_space: number;
  color_look: number;
  look_opacity: number;
  use_rolloff: number;
  contrast: number;
  purity: number;
  thc: number;
  thm: number;
  thy: number;
  limc: number;
  limm: number;
  limy: number;
}

export const paramsFromFixture = (p: FixtureParams): BaseCurveParams => ({
  ...BASE_CURVE_DEFAULTS,
  exposure_fusion: p.fusion,
  exposure_stops: p.stops,
  exposure_bias: p.bias,
  preserve_colors: p.preserve,
  workflow_mode: p.mode,
  shadow_lift: p.shadow_lift,
  highlight_gain: p.highlight_gain,
  ucs_saturation_balance: p.ucs,
  saturation_boost: p.saturation_boost,
  gamut_strength: p.gamut_strength,
  highlight_corr: p.highlight_corr,
  color_space: p.color_space,
  color_look: p.color_look,
  look_opacity: p.look_opacity,
  use_rolloff: p.use_rolloff,
  contrast_brilliance_power: p.contrast,
  purity_boost: p.purity,
  gamut_threshold_c: p.thc,
  gamut_threshold_m: p.thm,
  gamut_threshold_y: p.thy,
  gamut_limit_c: p.limc,
  gamut_limit_m: p.limm,
  gamut_limit_y: p.limy,
});
