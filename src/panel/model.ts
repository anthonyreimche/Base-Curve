// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// What the panel does to the params: reading and writing the transform's
// bag, the couplings of basecurve.c's gui_changed (L3466-3634), which widgets
// each workflow mode shows, and what a photo starts from for each default
// method (reload_defaults, L775-856), libre-dt-lab 348375e9a.

import { defaults, qualify, readParams, unqualify, withinRange } from "../param-table";
import { BASE_CURVE_DEFAULTS, BASE_CURVE_PARAMS, CINEMATIC, DISPLAY, NORM_NONE, type BaseCurveParams } from "../params";
import { BASE_CURVE_ID } from "../transform";
import { IDENTITY_NODES, nodeFields } from "./nodes";
import { displayDefaults, type CameraNames } from "./presets";

export type Patch = Partial<BaseCurveParams>;

/** The transform's params in a photo's bag, read held to their hard ranges, a missing one its default. */
export const readBag = (bag: Readonly<Record<string, unknown>>): BaseCurveParams =>
  readParams(BASE_CURVE_PARAMS, unqualify(BASE_CURVE_ID, bag as Record<string, number | boolean>));

/** `patch` as bag entries: held to the hard ranges, by qualified key. */
export const toBag = (patch: Patch): Record<string, unknown> => qualify(BASE_CURVE_ID, withinRange(BASE_CURVE_PARAMS, patch));

/** The bag entries of `patch` whose value differs from what the bag already reads as. A missing key reads as its
 *  default, and History lists any key a step writes, so writing every node of the curve, or a value a photo
 *  already holds, would list unchanged nodes and settings as changes. */
export function changedBag(bag: Readonly<Record<string, unknown>>, patch: Patch): Record<string, unknown> {
  const now = readBag(bag);
  const out: Record<string, number | boolean> = {};
  for (const [key, value] of Object.entries(withinRange(BASE_CURVE_PARAMS, patch))) {
    if (value !== undefined && value !== now[key as keyof BaseCurveParams]) out[key] = value;
  }
  return qualify(BASE_CURVE_ID, out);
}

export const CURVE_DEFAULTS: BaseCurveParams = defaults(BASE_CURVE_PARAMS);

/** The default methods "Use Base Curve" and Reset start from: upstream's three scene workflows and, standing in
 *  for darktable's display-referred workflow, the display method with the camera's curve. */
/** In the Workflow mode menu's order. */
export const DEFAULT_METHODS = [
  { value: "display", label: "Display", mode: DISPLAY },
  { value: "kinematic", label: "Kinematic", mode: 1 },
  { value: "dynamic", label: "Dynamic", mode: 2 },
  { value: "cinematic", label: "Cinematic DRT", mode: 3 },
] as const;

export type DefaultMethod = (typeof DEFAULT_METHODS)[number]["value"];

/** The setting's key and its default: upstream's default when the key is unset is the cinematic DRT (L832-834). */
export const DEFAULT_METHOD_KEY = "defaultMethod";
export const FALLBACK_METHOD: DefaultMethod = "cinematic";

export const isDefaultMethod = (v: unknown): v is DefaultMethod => DEFAULT_METHODS.some((m) => m.value === v);

/** What a photo starts from for `method`: the scene workflow's defaults (reload_defaults, L830-850) with the
 *  curve through the middle, or the display method's, the preset the camera and then the maker match. */
export function methodDefaults(method: DefaultMethod, camera: CameraNames): Patch {
  if (method === "display") return displayDefaults(camera);
  const mode = DEFAULT_METHODS.find((m) => m.value === method)?.mode ?? CINEMATIC;
  return { ...BASE_CURVE_DEFAULTS, workflow_mode: mode, shadow_lift: mode === CINEMATIC ? 0 : 1 };
}

/** The curve a double-click resets to: the identity in a scene method, the camera's or maker's in the display
 *  method (L3317-3334). */
export function resetCurve(p: BaseCurveParams, camera: CameraNames): Patch {
  if (p.workflow_mode > DISPLAY) return { ...nodeFields(IDENTITY_NODES), curve_type: 0 };
  const d = displayDefaults(camera);
  return { ...pickCurve(d), curve_type: 0 };
}

const pickCurve = (d: Patch): Patch => {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(d)) if (k === "node_count" || /^n\d+[xy]$/.test(k)) out[k] = v as number;
  return out as Patch;
};

export interface Visibility {
  preserveColours: boolean;
  highlightGain: boolean;
  shadowLift: boolean;
  contrast: boolean;
  /** saturation boost and its balance */
  saturation: boolean;
  highlightCorr: boolean;
  rolloff: boolean;
  /** the gamut sliders, the colour space and the purity boost */
  gamut: boolean;
  lookOpacity: boolean;
  fusionDetail: boolean;
}

/** Which widgets each mode shows (the table of U§6.2). */
export function visibility(p: BaseCurveParams): Visibility {
  const scene = p.workflow_mode >= 1;
  return {
    preserveColours: !scene,
    highlightGain: scene,
    shadowLift: scene && p.workflow_mode !== CINEMATIC,
    contrast: p.workflow_mode === CINEMATIC,
    saturation: scene,
    highlightCorr: scene,
    rolloff: scene,
    gamut: scene,
    lookOpacity: p.color_look > 0,
    fusionDetail: p.exposure_fusion !== 0,
  };
}

/** What a slider's double-click resets to: its effective default, which for the shadow correction depends on
 *  the mode (0 in the cinematic DRT, 1 in the others, L3543 and L3576). */
export function sliderReset(key: keyof BaseCurveParams, p: BaseCurveParams): number {
  if (key === "shadow_lift") return p.workflow_mode === CINEMATIC ? 0 : 1;
  return BASE_CURVE_DEFAULTS[key] as number;
}

export interface Coupled {
  patch: Patch;
  /** Whether a colour look has been picked since the panel opened: the first one sets the opacity to 1. */
  lookPicked: boolean;
}

/** The writes gui_changed adds to `patch`, a change to the panel's params from `prev`.
 *
 *  Switching to a scene method stores preserve_colors as none (L3490-3492; here it is stored, so the pipe and
 *  the panel agree). Coming from the display method resets the scene sliders, the look and the curve (L3541-3571)
 *  every time, not only the first (upstream's `last_workflow_mode` is only kept in the scene branch, L3586); the
 *  cinematic DRT's entering and leaving rules for the shadow correction and the roll-off follow (L3573-3584),
 *  from the method it was switched from. The first look picked sets the look opacity to 1 (L3525-3534). */
export function couple(prev: BaseCurveParams, patch: Patch, lookPicked: boolean): Coupled {
  const out: Patch = { ...patch };
  const mode = patch.workflow_mode;
  if (mode !== undefined && mode !== prev.workflow_mode && mode >= 1) {
    out.preserve_colors = NORM_NONE;
    if (prev.workflow_mode === DISPLAY) {
      Object.assign(out, {
        shadow_lift: mode === CINEMATIC ? 0 : 1,
        highlight_gain: 1,
        contrast_brilliance_power: 1,
        ucs_saturation_balance: 0.2,
        saturation_boost: 0,
        color_look: 0,
        look_opacity: 1,
        ...nodeFields(IDENTITY_NODES),
        curve_type: 0,
      });
      if (mode === CINEMATIC) out.use_rolloff = 0;
    }
    if (mode === CINEMATIC && prev.workflow_mode !== CINEMATIC) Object.assign(out, { shadow_lift: 0, use_rolloff: 0 });
    else if (prev.workflow_mode === CINEMATIC && mode !== CINEMATIC) out.shadow_lift = 1;
  }
  let picked = lookPicked;
  if (patch.color_look !== undefined && patch.color_look !== prev.color_look && patch.color_look > 0 && !picked) {
    out.look_opacity = 1;
    picked = true;
  }
  return { patch: out, lookPicked: picked };
}
