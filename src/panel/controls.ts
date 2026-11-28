// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The panel's sliders and menus as gui_init lays them out (basecurve.c
// L4041-4419, libre-dt-lab 348375e9a): upstream's wording in sentence case, our
// own words in Canadian spelling, upstream's tooltips with the colour words
// respelt, and each slider's soft range and display format. A slider shows
// `stored * scale + offset`, as bauhaus does with its factor and offset.

import { COLOUR_LOOKS, COLOUR_SPACES, FUSION_OPTIONS, PRESERVE_COLOURS, WORKFLOW_MODES, type BaseCurveParams } from "../params";

export type SliderKey =
  | "look_opacity"
  | "highlight_gain"
  | "shadow_lift"
  | "contrast_brilliance_power"
  | "exposure_stops"
  | "exposure_bias"
  | "saturation_boost"
  | "ucs_saturation_balance"
  | "highlight_corr"
  | "use_rolloff"
  | "gamut_strength"
  | "purity_boost"
  | "gamut_threshold_c"
  | "gamut_threshold_m"
  | "gamut_threshold_y"
  | "gamut_limit_c"
  | "gamut_limit_m"
  | "gamut_limit_y";

export interface SliderSpec {
  readonly key: SliderKey;
  readonly label: string;
  /** "%" where upstream formats the slider as a percentage; the label then reads "Label (%)". */
  readonly unit?: "%";
  readonly scale: number;
  readonly offset: number;
  /** The soft range in display units; a stored value past it widens the slider to hold it. */
  readonly min: number;
  readonly max: number;
  /** The step in display units. */
  readonly step: number;
  readonly tip: string;
}

const pct = (key: SliderKey, label: string, min: number, max: number, step: number, tip: string): SliderSpec => ({
  key, label, unit: "%", scale: 100, offset: 0, min: min * 100, max: max * 100, step, tip,
});

export const SLIDERS: Readonly<Record<SliderKey, SliderSpec>> = {
  look_opacity: pct("look_opacity", "Look opacity", 0, 1, 1, "Adjust the strength of the selected colour look."),
  highlight_gain: {
    key: "highlight_gain",
    label: "Highlight gain",
    unit: "%",
    scale: 100,
    offset: -100,
    min: -75,
    max: 75,
    step: 1,
    tip: "Adjusts the gain before tone mapping.\nHigher values push more data into highlights compression.",
  },
  shadow_lift: {
    key: "shadow_lift",
    label: "Shadow correction",
    unit: "%",
    scale: 100,
    offset: -100,
    min: -75,
    max: 75,
    step: 1,
    tip: "Adjusts the shadows brightness.\nPositive values lift shadows, while negative values darken them.",
  },
  contrast_brilliance_power: {
    key: "contrast_brilliance_power",
    label: "Contrast",
    unit: "%",
    scale: 400,
    offset: -400,
    min: -100,
    max: 100,
    step: 1,
    tip: "Adjust the brilliance contrast in Oklab space for the cinematic DRT.",
  },
  exposure_stops: {
    key: "exposure_stops",
    label: "Exposure shift",
    scale: 1,
    offset: 0,
    min: 0.01,
    max: 4,
    step: 0.001,
    tip: "How many stops to shift the individual exposures apart.",
  },
  exposure_bias: {
    key: "exposure_bias",
    label: "Exposure bias",
    scale: 1,
    offset: 0,
    min: -1,
    max: 1,
    step: 0.001,
    tip: "Whether to shift exposure up or down (-1: reduce highlight, +1: reduce shadows).",
  },
  saturation_boost: pct("saturation_boost", "Saturation boost UCS", -1, 1, 1, "Globally boost or reduce colour saturation within the UCS colour space."),
  ucs_saturation_balance: pct(
    "ucs_saturation_balance",
    "Balance saturation UCS",
    -0.75,
    0.75,
    1,
    "Balances saturation between shadows and highlights (JzAzBz in modes 1 & 2, Oklab in mode 3).\nMove right to boost shadow saturation while taming highlights.\nMove left to boost highlight saturation while taming shadows.\nIdeal for making dark colours pop without clipping speculars.",
  ),
  highlight_corr: pct(
    "highlight_corr",
    "Highlight hue/sat",
    -1,
    1,
    0.1,
    "Corrects hue and saturation in highlights to mitigate colour shifts\n(e.g. salmon sunsets or magenta blues).",
  ),
  use_rolloff: pct("use_rolloff", "Highlight roll-off", 0, 1, 1, "Desaturate highlights progressively starting at 80% to avoid colour clipping artifacts."),
  gamut_strength: pct(
    "gamut_strength",
    "Compression smoothness",
    0,
    1,
    0.1,
    "Defines how high in the highlights the compression starts.\nLower values keep more saturation but may clip;\nhigher values create a professional roll-off\nin the brightest colours without affecting midtones.",
  ),
  purity_boost: pct(
    "purity_boost",
    "Purity boost",
    -0.5,
    1,
    0.5,
    "Boosts colour purity after gamut compression.\nStays within gamut via hue-preserving clamp.\nNegative values add extra compression.",
  ),
  gamut_threshold_c: pct(
    "gamut_threshold_c",
    "Threshold cyan",
    0,
    1,
    0.5,
    "Percentage of core gamut to protect from compression.\nHigher values protect more colours but may leave out-of-gamut colours unhandled.",
  ),
  gamut_threshold_m: pct("gamut_threshold_m", "Threshold magenta", 0, 1, 0.5, "Protect core gamut for magenta/green hues."),
  gamut_threshold_y: pct("gamut_threshold_y", "Threshold yellow", 0, 1, 0.5, "Protect core gamut for yellow/blue hues."),
  gamut_limit_c: pct(
    "gamut_limit_c",
    "Limit cyan",
    0,
    1,
    0.5,
    "Distance limit for cyan/red channel compression.\nHigher values compress more, creating more saturated results.",
  ),
  gamut_limit_m: pct("gamut_limit_m", "Limit magenta", 0, 1, 0.5, "Distance limit for magenta/green channel."),
  gamut_limit_y: pct("gamut_limit_y", "Limit yellow", 0, 1, 0.5, "Distance limit for yellow/blue channel."),
};

/** The slider as a display value, and back. */
export const displayOf = (s: SliderSpec, stored: number): number => stored * s.scale + s.offset;
export const storedOf = (s: SliderSpec, shown: number): number => (shown - s.offset) / s.scale;

export interface SelectSpec {
  readonly key: keyof BaseCurveParams;
  readonly label: string;
  readonly tip: string;
  readonly options: readonly string[];
}

const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const PRESERVE_SELECT: SelectSpec = {
  key: "preserve_colors",
  label: "Preserve colours",
  tip: "Method to preserve colours when applying contrast.",
  options: PRESERVE_COLOURS.map(sentence),
};

export const WORKFLOW_SELECT: SelectSpec = {
  key: "workflow_mode",
  label: "Workflow mode",
  tip: "Tone mapping method applied after the curve.",
  options: WORKFLOW_MODES.map(sentence),
};

export const LOOK_SELECT: SelectSpec = {
  key: "color_look",
  label: "Colour look",
  tip: "Apply a colour style: neutral (none), portrait (skin tones), nature (landscapes), vibrant, blue sky (depth), soft (organic), bright atmosphere, or warm/cool artistic tints.",
  options: COLOUR_LOOKS.map(sentence),
};

export const FUSION_SELECT: SelectSpec = {
  key: "exposure_fusion",
  label: "Fusion",
  tip: "Fuse this image stopped up/down a couple of times with itself, to compress high dynamic range. Expose for the highlights before use.",
  options: FUSION_OPTIONS.map(sentence),
};

/** The fusion tooltip upstream swaps in the scene methods (L3536-3538). */
export const FUSION_SCENE_TIP =
  "Exposure fusion operates in linear scene-referred space as a luminance normalization step,\nproviding a stable radiometric reference prior to the final tone-mapping curve.\nIt does not perform HDR blending nor exposure compensation.";

export const SPACE_SELECT: SelectSpec = {
  key: "color_space",
  label: "Colour space",
  tip: "Select the colour space for luminance calculation.\nThis affects how brightness is computed for tone-mapping.\nIt does NOT control gamut compression - use the separate sliders for that.\n\nsRGB (Rec.709): standard coefficients, narrow gamut\nAdobeRGB: medium gamut coefficients\nRec.2020: widest gamut, recommended for HDR/ACES workflows",
  options: COLOUR_SPACES,
};

export const DEFAULT_METHOD_TIP = "The method \"Use Base Curve\" and Reset start from.";

export const GAMUT_TIP =
  "This section controls gamut compression to manage out-of-gamut colours in the scene methods.\nIt is particularly suited to the kinematic and dynamic methods, which work in the JzAzBz UCS colour space.\nThe cinematic DRT needs no gamut handling, as it is already processed in Oklab space,\nbut the sliders here remain available and functional.";

export const NODE_TIPS = {
  x: "Horizontal position of the selected node on the curve (0% = left, 100% = right).",
  y: "Vertical position of the selected node on the curve (0% = bottom, 100% = top).",
} as const;

export const GRAPH_SCALE_TIP = "Log scale of the graph: 0 is linear, and higher values spread out the shadows.";

export const GRAPH_TIP =
  "Abscissa: input, ordinate: output. Works on RGB channels.\nDrag a node to move it, drag on empty space to add one, Ctrl+click to add one on the curve, right-click to delete a node, double-click to reset the curve.";

export const BUTTON_TIPS = {
  auto: "Calculate a curve automatically from the camera's embedded preview: 5 nodes, or 7 in the display method.",
  bright: "Calculate a curve for bright or high-key scenes from the camera's embedded preview.",
  pick: "Pick luminance from the image to show on the curve. Click for a point, or drag for an area.",
  hover:
    "Adjust the curve directly on the image.\nMove the pointer over the image and use the scroll wheel.\nA node is added automatically at the nearest position.",
  nodes: "Show or hide the node position sliders below the curve graph.",
  noPreview: "This photo has no embedded preview to calculate a curve from.",
  noApi: "This version of Safelight can't read a photo's embedded preview.",
} as const;
