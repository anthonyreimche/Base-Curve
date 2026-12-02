// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The panel's sliders and menus as gui_init lays them out (basecurve.c
// L4041-4419, libre-dt-lab 348375e9a): upstream's wording in sentence case, our
// own words in Canadian spelling, upstream's tooltips retold as plain sentences,
// and each slider's soft range and display format. A slider shows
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
  /** The full name that opens the tooltip. */
  readonly label: string;
  /** The slider's own label, short enough for the core Slider's label column, and its history label. */
  readonly short: string;
  /** "%" where upstream formats the slider as a percentage; the tooltip then says so. */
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

const pct = (key: SliderKey, label: string, short: string, min: number, max: number, step: number, tip: string): SliderSpec => ({
  key, label, short, unit: "%", scale: 100, offset: 0, min: min * 100, max: max * 100, step, tip,
});

export const SLIDERS: Readonly<Record<SliderKey, SliderSpec>> = {
  look_opacity: pct("look_opacity", "Look opacity", "Look opacity", 0, 1, 1, "Sets the strength of the chosen colour look."),
  highlight_gain: {
    key: "highlight_gain",
    label: "Highlight gain",
    short: "Highlights",
    unit: "%",
    scale: 100,
    offset: -100,
    min: -75,
    max: 75,
    step: 1,
    tip: "Adjusts the gain before tone mapping. Higher values push more of the photo into the highlight compression.",
  },
  shadow_lift: {
    key: "shadow_lift",
    label: "Shadow correction",
    short: "Shadows",
    unit: "%",
    scale: 100,
    offset: -100,
    min: -75,
    max: 75,
    step: 1,
    tip: "Adjusts the brightness of the shadows. Positive values lift them and negative values darken them.",
  },
  contrast_brilliance_power: {
    key: "contrast_brilliance_power",
    label: "Contrast",
    short: "Contrast",
    unit: "%",
    scale: 400,
    offset: -400,
    min: -100,
    max: 100,
    step: 1,
    tip: "Adjusts contrast in Cinematic DRT, on lightness and colour together (Oklab).",
  },
  exposure_stops: {
    key: "exposure_stops",
    label: "Exposure shift",
    short: "Shift",
    scale: 1,
    offset: 0,
    min: 0.01,
    max: 4,
    step: 0.01,
    tip: "Sets how many stops apart the blended copies are pushed.",
  },
  exposure_bias: {
    key: "exposure_bias",
    label: "Exposure bias",
    short: "Bias",
    scale: 1,
    offset: 0,
    min: -1,
    max: 1,
    step: 0.01,
    tip: "Sets which way the copies are pushed. At -1 they go darker, to hold the highlights; at +1 brighter, to open the shadows; at 0 both ways.",
  },
  saturation_boost: pct(
    "saturation_boost",
    "Saturation boost",
    "Saturation",
    -1,
    1,
    1,
    "Raises or lowers colour saturation across the photo.",
  ),
  ucs_saturation_balance: pct(
    "ucs_saturation_balance",
    "Saturation balance",
    "Balance",
    -0.75,
    0.75,
    1,
    "Balances saturation between shadows and highlights (JzAzBz in Kinematic and Dynamic, Oklab in Cinematic DRT). Moving right boosts the shadows' saturation and tames the highlights'; moving left does the reverse.",
  ),
  highlight_corr: pct(
    "highlight_corr",
    "Highlight hue/sat",
    "Hue/sat",
    -1,
    1,
    1,
    "Corrects hue and saturation in the highlights to reduce colour shifts, such as salmon sunsets or magenta blues.",
  ),
  use_rolloff: pct("use_rolloff", "Highlight roll-off", "Roll-off", 0, 1, 1, "Desaturates the highlights gradually from 80% brightness up, so colours don't clip."),
  gamut_strength: pct(
    "gamut_strength",
    "Compression smoothness",
    "Smoothness",
    0,
    1,
    0.1,
    "Sets how high in the highlights the compression starts. Lower values keep more saturation but may clip; higher values roll the brightest colours off smoothly and leave the midtones alone.",
  ),
  purity_boost: pct(
    "purity_boost",
    "Purity boost",
    "Purity",
    -0.5,
    1,
    0.5,
    "Boosts colour purity after gamut compression, staying within the gamut without shifting hue. Negative values compress further.",
  ),
  gamut_threshold_c: pct(
    "gamut_threshold_c",
    "Threshold cyan",
    "Threshold C",
    0,
    1,
    0.5,
    "Sets how much of the colour range, from neutral outward, compression leaves alone for cyan and red hues. Higher values protect more colours but may leave some colours outside the gamut.",
  ),
  gamut_threshold_m: pct("gamut_threshold_m", "Threshold magenta", "Threshold M", 0, 1, 0.5, "Sets how much of the colour range, from neutral outward, compression leaves alone for magenta and green hues."),
  gamut_threshold_y: pct("gamut_threshold_y", "Threshold yellow", "Threshold Y", 0, 1, 0.5, "Sets how much of the colour range, from neutral outward, compression leaves alone for yellow and blue hues."),
  gamut_limit_c: pct(
    "gamut_limit_c",
    "Limit cyan",
    "Limit C",
    0,
    1,
    0.5,
    "Sets how far outside the gamut cyan and red colours can be and still be brought in. Higher values compress more and give more saturated results.",
  ),
  gamut_limit_m: pct("gamut_limit_m", "Limit magenta", "Limit M", 0, 1, 0.5, "Sets how far outside the gamut magenta and green colours can be and still be brought in."),
  gamut_limit_y: pct("gamut_limit_y", "Limit yellow", "Limit Y", 0, 1, 0.5, "Sets how far outside the gamut yellow and blue colours can be and still be brought in."),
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
  tip: "Sets how the curve treats colour when it adds contrast: per channel, or through a norm that keeps hue.",
  options: PRESERVE_COLOURS.map(sentence),
};

export const WORKFLOW_SELECT: SelectSpec = {
  key: "workflow_mode",
  label: "Workflow mode",
  tip: "Sets the tone-mapping method applied after the curve.",
  options: WORKFLOW_MODES.map(sentence),
};

/** Upstream's "natural look" is the one look named with a suffix; the menu names it as the others are named. */
const lookLabel = (look: string): string => sentence(look === "natural look" ? "natural" : look);

export const LOOK_SELECT: SelectSpec = {
  key: "color_look",
  label: "Colour look",
  tip: "Applies a colour style, with its own opacity. Neutral applies none.",
  options: COLOUR_LOOKS.map(lookLabel),
};

export const FUSION_SELECT: SelectSpec = {
  key: "exposure_fusion",
  label: "Fusion",
  tip: "Blends the photo with copies of itself pushed apart by Shift stops, to compress a high dynamic range. It works best on a photo exposed for the highlights.",
  options: FUSION_OPTIONS.map(sentence),
};

/** The fusion tooltip in the scene methods, where upstream swaps in its own (L3536-3538). */
export const FUSION_SCENE_TIP =
  "Blends the photo with copies of itself pushed apart by Shift stops, to compress a high dynamic range.\nIn the scene methods the blend works on linear scene light, before the tone mapping.";

export const SPACE_SELECT: SelectSpec = {
  key: "color_space",
  label: "Colour space",
  tip: "Sets the colour space whose weights measure brightness for the tone mapping.\nIt doesn't control gamut compression; the gamut sliders do that.\n\nsRGB (Rec.709) has standard weights and a narrow gamut, Adobe RGB a medium gamut, and Rec.2020 the widest, suited to HDR.",
  options: COLOUR_SPACES,
};

export const DEFAULT_METHOD_TIP =
  "Sets the method \"Use Base Curve\" and Reset start from. Display starts from the camera's own curve, or its maker's when the camera has none.";

export const GAMUT_TIP =
  "Shows or hides gamut compression for colours outside the gamut, in the scene methods.\nIt suits Kinematic and Dynamic best, which work in JzAzBz.\nCinematic DRT works in Oklab and needs no gamut handling, but the sliders still apply to it.";

export const NODE_TIPS = {
  x: "Sets the horizontal position of the selected node, from 0 at the left of the graph to 100 at the right.",
  y: "Sets the vertical position of the selected node, from 0 at the bottom of the graph to 100 at the top.",
} as const;

export const GRAPH_SCALE_TIP = "Sets the graph's log scale: 0 is linear, and higher values spread out the shadows.";

/** The Graph scale slider's range and step: a view setting, kept to the value box's five characters. */
export const GRAPH_SCALE = { min: 0, max: 40, step: 0.1 } as const;

export const GRAPH_TIP =
  "Input across, output up, on the RGB channels.\nDrag a node to move it, drag on empty space to add one, Ctrl+click to add one on the curve, Shift+wheel to move a node, right-click to delete a node, double-click to reset the curve.";

/** What the graph's keys do, added to its tooltip while Keyboard canvas editing is on. The keys are the core's
 *  node curves' (CurveEditor, NodeCurveEditor). */
export const GRAPH_KEYS_TIP =
  "Focused: the arrow keys move the selected node (Shift ×10, Ctrl ×0.1), Page Up and Page Down select the next or previous node, Home and End the first or last, Enter adds a node and Delete removes one.";

export const BUTTON_TIPS = {
  auto: "Calculates a curve automatically from the camera's embedded preview: 5 nodes, or 7 in Display.",
  bright: "Calculates a curve for bright or high-key scenes from the camera's embedded preview.",
  pick: "Picks luminance from the image to show on the curve. Click for a point, or drag for an area.",
  hover:
    "Adjusts the curve directly on the image.\nMove the pointer over the image and use the scroll wheel.\nA node is added automatically at the nearest position.",
  nodes: "Shows or hides the node position sliders below the curve graph.",
  noPreview: "This photo has no embedded preview to calculate a curve from.",
  noApi: "This version of Safelight can't read a photo's embedded preview.",
} as const;
