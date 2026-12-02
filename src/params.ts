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
// Transcribes dt_iop_basecurve_params_t (basecurve.c L88-118) and the combobox
// entries of gui_init (L4124-4146, L4211-4214, L4369-4372), libre-dt-lab 348375e9a.
//
// Every v12 field is a flat transform param under its upstream name; the curve
// is node_count, curve_type and n0x, n0y … n19x, n19y. Channels 1 and 2 of the
// curve are reserved upstream and never read, so they are left out. Ranges are
// the $MIN/$MAX, or the combobox's entries where a field has none. Defaults
// are what reload_defaults gives in the scene-referred workflow (L830-850),
// with preserve_colors NONE, the value gui_changed forces in every scene mode
// (L3490-3492): the pipe and the panel then agree from the first frame.

import { defaults, type ParamDef, type ParamTable, type ParamValues } from "./param-table";

export const MAX_NODES = 20;

export type Axis = "x" | "y";

type NodeIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19;
export type NodeKey = `n${NodeIndex}${Axis}`;

/** The param holding node k's coordinate; k is below MAX_NODES. */
export const nodeKey = (k: number, axis: Axis): NodeKey => `n${k}${axis}` as NodeKey;

// The default curve, (0,0) (0.5,0.5) (1,1) (L844-848); unused nodes are zero, as upstream's are.
const DEFAULT_NODES: readonly (readonly [number, number])[] = [[0, 0], [0.5, 0.5], [1, 1]];

function nodeParams(): Record<string, ParamDef> {
  const out: Record<string, ParamDef> = {};
  for (let k = 0; k < MAX_NODES; k++) {
    const node = DEFAULT_NODES[k] ?? [0, 0];
    out[nodeKey(k, "x")] = { type: "float", default: node[0], min: 0, max: 1, label: `Node ${k + 1} x` };
    out[nodeKey(k, "y")] = { type: "float", default: node[1], min: 0, max: 1, label: `Node ${k + 1} y` };
  }
  return out;
}

// nodeParams wrote a float def under every NodeKey.
const NODE_PARAMS = nodeParams() as Readonly<Record<NodeKey, Extract<ParamDef, { readonly type: "float" | "int" }>>>;

export const BASE_CURVE_PARAMS = {
  node_count: { type: "int", default: DEFAULT_NODES.length, min: 0, max: MAX_NODES, label: "Nodes" },
  curve_type: { type: "int", default: 0, min: 0, max: 2, label: "Curve type" },
  ...NODE_PARAMS,
  exposure_fusion: { type: "int", default: 0, min: 0, max: 2, label: "Fusion" },
  exposure_stops: { type: "float", default: 1, min: 0.01, max: 4, label: "Shift" },
  exposure_bias: { type: "float", default: 1, min: -1, max: 1, label: "Bias" },
  preserve_colors: { type: "int", default: 0, min: 0, max: 6, label: "Preserve colours" },
  workflow_mode: { type: "int", default: 3, min: 0, max: 3, label: "Workflow mode" },
  shadow_lift: { type: "float", default: 0, min: 0, max: 2, label: "Shadows" },
  highlight_gain: { type: "float", default: 1, min: 0, max: 2, label: "Highlights" },
  ucs_saturation_balance: { type: "float", default: 0.2, min: -0.75, max: 0.75, label: "Balance" },
  saturation_boost: { type: "float", default: 0, min: -1, max: 1, label: "Saturation" },
  gamut_strength: { type: "float", default: 0, min: 0, max: 1, label: "Smoothness" },
  highlight_corr: { type: "float", default: 0, min: -1, max: 1, label: "Hue/sat" },
  color_space: { type: "int", default: 2, min: 0, max: 2, label: "Colour space" },
  color_look: { type: "int", default: 0, min: 0, max: 10, label: "Colour look" },
  look_opacity: { type: "float", default: 1, min: 0, max: 1, label: "Look opacity" },
  use_rolloff: { type: "float", default: 0, min: 0, max: 1, label: "Roll-off" },
  contrast_brilliance_power: { type: "float", default: 1, min: 0.75, max: 1.25, label: "Contrast" },
  purity_boost: { type: "float", default: 0, min: -0.5, max: 1, label: "Purity" },
  gamut_threshold_c: { type: "float", default: 0.15, min: 0, max: 1, label: "Threshold C" },
  gamut_threshold_m: { type: "float", default: 0.15, min: 0, max: 1, label: "Threshold M" },
  gamut_threshold_y: { type: "float", default: 0.15, min: 0, max: 1, label: "Threshold Y" },
  gamut_limit_c: { type: "float", default: 0.2, min: 0, max: 1, label: "Limit C" },
  gamut_limit_m: { type: "float", default: 0.3, min: 0, max: 1, label: "Limit M" },
  gamut_limit_y: { type: "float", default: 0.2, min: 0, max: 1, label: "Limit Y" },
} as const satisfies ParamTable;

export type BaseCurveParams = ParamValues<typeof BASE_CURVE_PARAMS>;

export const BASE_CURVE_DEFAULTS: BaseCurveParams = defaults(BASE_CURVE_PARAMS);

/** The stored curve: the first node_count (x, y) pairs, as upstream reads basecurve[0]. */
export function curveNodes(p: BaseCurveParams): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < p.node_count; k++) out.push([p[nodeKey(k, "x")], p[nodeKey(k, "y")]]);
  return out;
}

/** workflow_mode values (L4128-4131). */
export const WORKFLOW_MODES = ["display", "kinematic", "dynamic", "cinematic DRT"] as const;
export const DISPLAY = 0;
export const CINEMATIC = 3;

/** preserve_colors values, dt_iop_rgb_norms_t (src/common/rgb_norms.h L23-31). */
export const PRESERVE_COLOURS = ["none", "luminance", "max RGB", "average RGB", "sum RGB", "norm RGB", "basic power"] as const;
export const NORM_NONE = 0;
export const NORM_LUMINANCE = 1;

/** color_look values, in the combobox's order (L4136-4146). */
export const COLOUR_LOOKS = [
  "neutral", "natural look", "portrait", "vibrant", "nature", "blue sky", "soft warm", "soft", "deep cool",
  "authentic cinema", "bright atmosphere",
] as const;

/** color_space values (L4369-4372): they pick the luminance coefficients only. */
export const COLOUR_SPACES = ["sRGB (Rec.709)", "Adobe RGB", "Rec.2020"] as const;

/** exposure_fusion values (L4211-4214). */
export const FUSION_OPTIONS = ["none", "two exposures", "three exposures"] as const;

/** curve_type values (src/common/curve_tools.h L27-29). */
export const CURVE_TYPES = ["cubic spline", "Catmull-Rom", "monotone Hermite"] as const;
