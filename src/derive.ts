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
// Transcribes commit_params (basecurve.c L2425-2511), the luminance
// coefficients of process_lut (L2176-2189) and its post-process gate
// (L2198-2199), libre-dt-lab 348375e9a.
//
// The core runs derive on the main thread wherever a photo's bag reaches a
// renderer; nothing it returns is stored. The committed scalars stay doubles
// (the post-process twin runs in doubles); the curve is committed in floats,
// so its samples are darktable's (curve/lut.ts).

import { columnMajor, IDENTITY, type Mat3, type Vec3 } from "./colour/mat3";
import { buildCurve, type CurveData } from "./curve/lut";
import { COLOR_LOOK_MATRICES } from "./postprocess/twin";
import { curveNodes, MAX_NODES, type BaseCurveParams } from "./params";
import type { GlslType } from "./safelight";

/** dt_iop_basecurve_data_t's scalar fields: the committed copy apply_postprocess reads. */
export interface BaseCurveData {
  exposure_fusion: number;
  exposure_stops: number;
  exposure_bias: number;
  preserve_colors: number;
  workflow_mode: number;
  use_rolloff: number;
  shadow_lift: number;
  highlight_gain: number;
  contrast_brilliance_power: number;
  purity_boost: number;
  gamut_threshold_c: number;
  gamut_threshold_m: number;
  gamut_threshold_y: number;
  gamut_limit_c: number;
  gamut_limit_m: number;
  gamut_limit_y: number;
  ucs_saturation_balance: number;
  saturation_boost: number;
  gamut_strength: number;
  highlight_corr: number;
  color_space: number;
  color_look: number;
  look_opacity: number;
}

export interface Commit {
  readonly data: BaseCurveData;
  readonly curve: CurveData;
}

/**
 * commit_params. In display mode (0) the scene fields are neutralised, since
 * camera presets zero them; in the scene modes shadow_lift is inverted to the
 * exponent 2 - shadow_lift. use_rolloff, color_space and the look are copied
 * in every mode, as upstream copies them.
 */
export function commitParams(p: BaseCurveParams): Commit {
  const scene = p.workflow_mode > 0;
  const data: BaseCurveData = {
    exposure_fusion: p.exposure_fusion,
    exposure_stops: p.exposure_stops,
    exposure_bias: p.exposure_bias,
    preserve_colors: p.preserve_colors,
    workflow_mode: p.workflow_mode,
    use_rolloff: p.use_rolloff,
    shadow_lift: scene ? 2 - p.shadow_lift : 1,
    highlight_gain: scene ? p.highlight_gain : 1,
    contrast_brilliance_power: scene ? p.contrast_brilliance_power : 1,
    purity_boost: scene ? p.purity_boost : 0,
    gamut_threshold_c: scene ? p.gamut_threshold_c : 0.15,
    gamut_threshold_m: scene ? p.gamut_threshold_m : 0.15,
    gamut_threshold_y: scene ? p.gamut_threshold_y : 0.15,
    gamut_limit_c: scene ? p.gamut_limit_c : 0.2,
    gamut_limit_m: scene ? p.gamut_limit_m : 0.3,
    gamut_limit_y: scene ? p.gamut_limit_y : 0.2,
    ucs_saturation_balance: scene ? p.ucs_saturation_balance : 0,
    saturation_boost: scene ? p.saturation_boost : 0,
    gamut_strength: scene ? p.gamut_strength : 0,
    highlight_corr: scene ? p.highlight_corr : 0,
    color_space: p.color_space,
    color_look: p.color_look,
    look_opacity: p.look_opacity,
  };
  return { data, curve: buildCurve(curveNodes(p), p.curve_type) };
}

/** The luminance coefficients color_space picks: 0 sRGB (Rec.709), 1 AdobeRGB, anything else Rec.2020. */
export function lumCoeffs(colorSpace: number): Vec3 {
  if (colorSpace === 0) return [0.2126, 0.7152, 0.0722];
  if (colorSpace === 1) return [0.2974, 0.6273, 0.0753];
  return [0.2627, 0.678, 0.0593];
}

/** Whether process_lut runs apply_postprocess at all. After commit_params's
 *  neutralisation it is every scene mode, and display mode with a look. The
 *  fused path runs it whatever this says. */
export function postprocessGate(d: BaseCurveData): boolean {
  return (
    d.color_look > 0 ||
    d.workflow_mode > 0 ||
    d.shadow_lift !== 1 ||
    d.highlight_gain !== 1 ||
    d.ucs_saturation_balance !== 0 ||
    d.gamut_strength > 0 ||
    d.purity_boost !== 0 ||
    d.highlight_corr !== 0
  );
}

const ROWS = MAX_NODES / 4;
const rowKeys = <P extends string>(prefix: P): `${P}${0 | 1 | 2 | 3 | 4}`[] =>
  Array.from({ length: ROWS }, (_, k) => `${prefix}${k}` as `${P}${0 | 1 | 2 | 3 | 4}`);

/** The uniforms the curve GLSL reads (curve/glsl.ts), in the order derive declares them. A
 *  prepass pass that declares these keys reads the same values (core 3.2.8's derived pass uniforms). */
export const CURVE_UNIFORM_KEYS = [...rowKeys("bcCurveX"), ...rowKeys("bcCurveY"), ...rowKeys("bcCurveC"), "bcCurveEnds", "bcCurveExp"] as const;

export const UNIFORM_TYPES = {
  ...(Object.fromEntries(CURVE_UNIFORM_KEYS.map((k) => [k, "vec4"])) as Record<(typeof CURVE_UNIFORM_KEYS)[number], "vec4">),
  bcFlags: "vec4",
  bcTone: "vec4",
  bcSat: "vec4",
  bcGamutTh: "vec4",
  bcGamutS: "vec4",
  bcLuma: "vec4",
  bcLook: "mat3",
  bcFusion: "vec4",
} as const satisfies Readonly<Record<string, GlslType>>;

export type UniformKey = keyof typeof UNIFORM_TYPES;
export type BaseCurveUniforms = Record<UniformKey, number[]>;

/** Vector rows the uniforms take: a mat3 three, a vec4 one. */
export const uniformRows = (): number => Object.values(UNIFORM_TYPES).reduce((n, t) => n + (t === "mat3" ? 3 : 1), 0);

/** An abscissa above every node and every sample: marks a node slot as unused. */
export const UNUSED_X = 1e30;
// dt_iop_estimate_exp's exponent is -inf when the last node's y is 0; a finite
// stand-in keeps pow defined in GLSL and still sends y0 · (v / x0)^g to 0.
const EXPONENT_LIMIT = 1e30;

const padded = (values: readonly number[], fill: number): number[] => Array.from({ length: MAX_NODES }, (_, k) => values[k] ?? fill);
const chunk = (values: readonly number[], k: number): number[] => values.slice(k * 4, k * 4 + 4);

/**
 * Packing, for the GLSL in curve/glsl.ts and postprocess/glsl.ts:
 *  - bcCurveX0..4, Y0..4, C0..4: the nodes and interpolate_set's
 *    coefficients, four to a vec4; unused x slots hold UNUSED_X;
 *  - bcCurveEnds: (firstPointX, lastPointX, firstPointY / 65536, lastPointY / 65536);
 *  - bcCurveExp: (1 / x0, y0, g, curve type), the exponent held finite;
 *  - bcFlags: (workflow_mode, preserve_colors, process_lut's gate, exposure_fusion);
 *  - bcTone: (shadow_lift, highlight_gain, contrast_brilliance_power, use_rolloff), committed;
 *  - bcSat: (ucs_saturation_balance, saturation_boost, gamut_strength, highlight_corr), committed;
 *  - bcGamutTh: (1 - threshold c, m, y, purity_boost);
 *  - bcGamutS: (the compression slopes s_c, s_m, s_y, a look applies);
 *  - bcLuma: the color_space luminance coefficients;
 *  - bcLook: (1 - opacity) I + opacity · look, column-major;
 *  - bcFusion: the fusion pass's (exposure_fusion, preserve_colors,
 *    exposure_stops, exposure_bias) as committed, so it reads ints rounded as
 *    the transform does where core would truncate a bag's; all 0 while
 *    exposure_fusion is 0, its dormantWhen, so no setting wakes the pass then.
 */
export function deriveUniforms(c: Commit): BaseCurveUniforms {
  const { data: d, curve } = c;
  const x = padded(curve.x, UNUSED_X);
  const y = padded(curve.y, 0);
  const co = padded(curve.coeffs.slice(0, curve.x.length), 0);
  const exponent = Math.min(EXPONENT_LIMIT, Math.max(-EXPONENT_LIMIT, curve.unbounded[2]));
  const slope = (threshold: number, limit: number) => (1 - (1 - threshold)) / Math.sqrt(Math.max(1.001, 1 + limit) - 1);
  const look = d.color_look > 0 ? COLOR_LOOK_MATRICES[d.color_look] : IDENTITY;
  const op = d.look_opacity;
  const folded = look.map((v, i) => (i % 4 === 0 ? 1 - op : 0) + op * v) as unknown as Mat3;
  return {
    bcCurveX0: chunk(x, 0),
    bcCurveX1: chunk(x, 1),
    bcCurveX2: chunk(x, 2),
    bcCurveX3: chunk(x, 3),
    bcCurveX4: chunk(x, 4),
    bcCurveY0: chunk(y, 0),
    bcCurveY1: chunk(y, 1),
    bcCurveY2: chunk(y, 2),
    bcCurveY3: chunk(y, 3),
    bcCurveY4: chunk(y, 4),
    bcCurveC0: chunk(co, 0),
    bcCurveC1: chunk(co, 1),
    bcCurveC2: chunk(co, 2),
    bcCurveC3: chunk(co, 3),
    bcCurveC4: chunk(co, 4),
    bcCurveEnds: [curve.firstPointX, curve.lastPointX, curve.firstPointY / 65536, curve.lastPointY / 65536],
    bcCurveExp: [curve.unbounded[0], curve.unbounded[1], exponent, curve.type],
    bcFlags: [d.workflow_mode, d.preserve_colors, postprocessGate(d) ? 1 : 0, d.exposure_fusion],
    bcTone: [d.shadow_lift, d.highlight_gain, d.contrast_brilliance_power, d.use_rolloff],
    bcSat: [d.ucs_saturation_balance, d.saturation_boost, d.gamut_strength, d.highlight_corr],
    bcGamutTh: [1 - d.gamut_threshold_c, 1 - d.gamut_threshold_m, 1 - d.gamut_threshold_y, d.purity_boost],
    bcGamutS: [slope(d.gamut_threshold_c, d.gamut_limit_c), slope(d.gamut_threshold_m, d.gamut_limit_m), slope(d.gamut_threshold_y, d.gamut_limit_y), d.color_look > 0 ? 1 : 0],
    bcLuma: [...lumCoeffs(d.color_space), 0],
    bcLook: columnMajor(d.color_look > 0 ? folded : IDENTITY),
    bcFusion: d.exposure_fusion > 0 ? [d.exposure_fusion, d.preserve_colors, d.exposure_stops, d.exposure_bias] : [0, 0, 0, 0],
  };
}

export const deriveBaseCurve = (p: BaseCurveParams): BaseCurveUniforms => deriveUniforms(commitParams(p));

/** The curve the curve uniforms carry, as the commit built it: for a twin (the
 *  fusion's) that holds only the derived values. */
export function curveFromUniforms(u: Pick<BaseCurveUniforms, (typeof CURVE_UNIFORM_KEYS)[number]>): CurveData {
  const all = (p: "bcCurveX" | "bcCurveY" | "bcCurveC") => rowKeys(p).flatMap((k) => u[k]);
  const xs = all("bcCurveX");
  const n = xs.findIndex((v) => v >= UNUSED_X);
  const count = n < 0 ? MAX_NODES : n;
  const x = xs.slice(0, count);
  const y = all("bcCurveY").slice(0, count);
  // The monotone Hermite's m[n] only served its own limiter: sampling reads m[0 … n-1].
  const coeffs = all("bcCurveC").slice(0, count);
  const [firstPointX, lastPointX, firstY, lastY] = u.bcCurveEnds;
  return {
    type: u.bcCurveExp[3],
    x,
    y,
    coeffs,
    firstPointX,
    lastPointX,
    firstPointY: Math.round(firstY * 65536),
    lastPointY: Math.round(lastY * 65536),
    unbounded: [u.bcCurveExp[0], u.bcCurveExp[1], u.bcCurveExp[2]],
  };
}
