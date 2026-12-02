// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The preset tables of basecurve.c (camera presets L527-561, maker presets
// L564-588, libre-dt-lab 348375e9a), the two matchers upstream has and what a
// preset writes. The Presets menu filters with SQL LIKE, as darktable's preset
// menu does (whole string, case-insensitive, % any run, _ one character); "Use
// Base Curve" in display mode picks a preset with _check_camera, which matches
// by regular expression and never looks at index 0 (L721-773).

import { BASE_CURVE_DEFAULTS, type BaseCurveParams } from "../params";
import { nodeFields, type Node } from "./nodes";


export interface PresetRow {
  /** Upstream's name, which the oracle and the menu's item ids use. */
  readonly name: string;
  /** The pattern the photo's EXIF maker is matched against; "" matches any. */
  readonly maker: string;
  readonly model: string;
  /** Upstream hides a filtered preset unless the photo's maker and model match. */
  readonly filter: boolean;
  readonly nodes: readonly Node[];
}

// Every preset's curve is a cubic spline (CUBIC_SPLINE, L525).
export const CAMERA_PRESETS: readonly PresetRow[] = [
  {
    name: "Nikon D750",
    maker: "NIKON CORPORATION",
    model: "NIKON D750",
    filter: true,
    nodes: [
      [0, 0], [0.018124, 0.026126], [0.143357, 0.370145], [0.330116, 0.730507],
      [0.457952, 0.853462], [0.73495, 0.965061], [0.904758, 0.985699], [1, 1],
    ],
  },
  {
    name: "Nikon D5100",
    maker: "NIKON CORPORATION",
    model: "NIKON D5100",
    filter: true,
    nodes: [
      [0, 0], [0.001113, 0.000506], [0.002842, 0.001338], [0.005461, 0.00247],
      [0.011381, 0.006099], [0.013303, 0.007758], [0.034638, 0.041119], [0.044441, 0.063882],
      [0.070338, 0.139639], [0.096068, 0.210915], [0.137693, 0.310295], [0.206041, 0.432674],
      [0.255508, 0.504447], [0.30277, 0.569576], [0.425625, 0.726755], [0.554526, 0.839541],
      [0.621216, 0.882839], [0.702662, 0.927072], [0.897426, 0.990984], [1, 1],
    ],
  },
  {
    name: "Nikon D7000",
    maker: "NIKON CORPORATION",
    model: "NIKON D7000",
    filter: true,
    nodes: [
      [0, 0], [0.001943, 0.00304], [0.019814, 0.02881], [0.080784, 0.210476],
      [0.1457, 0.383873], [0.295961, 0.654041], [0.651915, 0.952819], [1, 1],
    ],
  },
  {
    name: "Nikon D7200",
    maker: "NIKON CORPORATION",
    model: "NIKON D7200",
    filter: true,
    nodes: [
      [0, 0], [0.001604, 0.001334], [0.007401, 0.005237], [0.009474, 0.00689],
      [0.017348, 0.017176], [0.032782, 0.044336], [0.048033, 0.086548], [0.075803, 0.168331],
      [0.109539, 0.273539], [0.137373, 0.364645], [0.231651, 0.597511], [0.323797, 0.736475],
      [0.383796, 0.805797], [0.462284, 0.872247], [0.549844, 0.918328], [0.678855, 0.962361],
      [0.817445, 0.990406], [1, 1],
    ],
  },
  {
    name: "NIKON D7500",
    maker: "NIKON CORPORATION",
    model: "NIKON D7500",
    filter: true,
    nodes: [
      [0, 0], [0.000892, 0.001062], [0.00228, 0.001768], [0.013983, 0.011368],
      [0.032597, 0.0447], [0.050065, 0.097131], [0.084129, 0.219954], [0.120975, 0.336806],
      [0.17073, 0.473752], [0.258677, 0.647113], [0.409997, 0.827417], [0.499979, 0.889468],
      [0.615564, 0.94196], [0.665272, 0.957736], [0.832126, 0.991968], [1, 1],
    ],
  },
  {
    name: "Sony DSC-RX100M2",
    maker: "SONY",
    model: "DSC-RX100M2",
    filter: true,
    nodes: [
      [0, 0], [0.015106, 0.008116], [0.070077, 0.093725], [0.107484, 0.170723],
      [0.191528, 0.341093], [0.257996, 0.458453], [0.305381, 0.537267], [0.326367, 0.569257],
      [0.448067, 0.723742], [0.509627, 0.777966], [0.676751, 0.898797], [1, 1],
    ],
  },
  {
    name: "Canon EOS 6D",
    maker: "Canon",
    model: "Canon EOS 6D",
    filter: true,
    nodes: [
      [0, 0.002917], [0.000751, 0.001716], [0.006011, 0.004438], [0.020286, 0.021725],
      [0.048084, 0.085918], [0.093914, 0.233804], [0.162284, 0.431375], [0.257701, 0.629218],
      [0.384673, 0.800332], [0.547709, 0.917761], [0.751315, 0.988132], [1, 0.999943],
    ],
  },
  {
    name: "Fujifilm X100S",
    maker: "Fujifilm",
    model: "X100S",
    filter: true,
    nodes: [
      [0, 0], [0.009145, 0.007905], [0.02657, 0.032201], [0.131526, 0.289717],
      [0.175858, 0.395263], [0.350981, 0.696899], [0.614997, 0.959451], [1, 1],
    ],
  },
  {
    name: "Fujifilm X100T",
    maker: "Fujifilm",
    model: "X100T",
    filter: true,
    nodes: [
      [0, 0], [0.009145, 0.007905], [0.02657, 0.032201], [0.131526, 0.289717],
      [0.175858, 0.395263], [0.350981, 0.696899], [0.614997, 0.959451], [1, 1],
    ],
  },
  {
    name: "Canon EOS 5D Mark II",
    maker: "Canon",
    model: "Canon EOS 5D Mark II",
    filter: true,
    nodes: [
      [0, 0.000366], [0.00656, 0.003504], [0.02731, 0.029834], [0.045915, 0.07023],
      [0.206554, 0.539895], [0.442337, 0.872409], [0.673263, 0.971703], [1, 0.999832],
    ],
  },
  {
    name: "Pentax K-5",
    maker: "Pentax",
    model: "Pentax K-5",
    filter: true,
    nodes: [
      [0, 0], [0.004754, 0.002208], [0.009529, 0.004214], [0.023713, 0.013508],
      [0.031866, 0.020352], [0.046734, 0.034063], [0.059989, 0.052413], [0.088415, 0.09603],
      [0.13661, 0.190629], [0.17448, 0.256484], [0.205192, 0.30743], [0.228896, 0.348447],
      [0.286411, 0.42868], [0.355314, 0.513527], [0.440014, 0.607651], [0.567096, 0.732791],
      [0.620597, 0.775968], [0.760355, 0.881828], [0.875139, 0.960682], [1, 1],
    ],
  },
  {
    name: "Nikon D90",
    maker: "NIKON CORPORATION",
    model: "NIKON D90",
    filter: true,
    nodes: [
      [0, 0], [0.011702, 0.012659], [0.122918, 0.289973], [0.153642, 0.342731],
      [0.246855, 0.510114], [0.448958, 0.73382], [0.666759, 0.89429], [1, 1],
    ],
  },
  {
    name: "Nikon D800",
    maker: "NIKON",
    model: "NIKON D800",
    filter: true,
    nodes: [
      [0, 0], [0.001773, 0.001936], [0.009671, 0.009693], [0.016754, 0.020617],
      [0.024884, 0.037309], [0.048174, 0.107768], [0.056932, 0.139532], [0.085504, 0.233303],
      [0.130378, 0.349747], [0.155476, 0.405445], [0.175245, 0.445918], [0.217657, 0.516873],
      [0.308475, 0.668608], [0.375381, 0.754058], [0.459858, 0.839909], [0.509567, 0.881543],
      [0.654394, 0.960877], [0.78338, 0.999161], [0.85931, 1], [1, 1],
    ],
  },
  {
    name: "Olympus OM-D E-M10 II",
    maker: "OLYMPUS CORPORATION    ",
    model: "E-M10MarkII     ",
    filter: true,
    nodes: [
      [0, 0], [0.005707, 0.004764], [0.018944, 0.024456], [0.054501, 0.129992],
      [0.075665, 0.211873], [0.119641, 0.365771], [0.173148, 0.532024], [0.247979, 0.668989],
      [0.357597, 0.780138], [0.459003, 0.839829], [0.626844, 0.904426], [0.769425, 0.948541],
      [0.820429, 0.964715], [1, 1],
    ],
  },
];

export const MAKER_PRESETS: readonly PresetRow[] = [
  {
    name: "cubic spline",
    maker: "",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [1, 1],
    ],
  },
  {
    name: "neutral",
    maker: "",
    model: "",
    filter: true,
    nodes: [
      [0, 0], [0.005, 0.0025], [0.15, 0.3], [0.4, 0.7],
      [0.75, 0.95], [1, 1],
    ],
  },
  {
    name: "canon eos like",
    maker: "Canon",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.028226, 0.029677], [0.120968, 0.232258], [0.459677, 0.747581],
      [0.858871, 0.967742], [1, 1],
    ],
  },
  {
    name: "canon eos like alternate",
    maker: "Canon",
    model: "EOS 5D Mark%",
    filter: false,
    nodes: [
      [0, 0], [0.02621, 0.029677], [0.108871, 0.232258], [0.350806, 0.747581],
      [0.669355, 0.967742], [1, 1],
    ],
  },
  {
    name: "nikon like",
    maker: "NIKON",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.03629, 0.036532], [0.120968, 0.228226], [0.459677, 0.759678],
      [0.858871, 0.983468], [1, 1],
    ],
  },
  {
    name: "nikon like alternate",
    maker: "NIKON",
    model: "%D____%",
    filter: false,
    nodes: [
      [0, 0], [0.012097, 0.007322], [0.072581, 0.130742], [0.310484, 0.729291],
      [0.611321, 0.951613], [1, 1],
    ],
  },
  {
    name: "sony alpha like",
    maker: "SONY",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.031949, 0.036532], [0.105431, 0.228226], [0.434505, 0.759678],
      [0.855738, 0.983468], [1, 1],
    ],
  },
  {
    name: "pentax like",
    maker: "PENTAX",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.032258, 0.024596], [0.120968, 0.166419], [0.205645, 0.328527],
      [0.604839, 0.790171], [1, 1],
    ],
  },
  {
    name: "ricoh like",
    maker: "RICOH",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.032259, 0.024596], [0.120968, 0.166419], [0.205645, 0.328527],
      [0.604839, 0.790171], [1, 1],
    ],
  },
  {
    name: "olympus like",
    maker: "OLYMPUS",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.033962, 0.028226], [0.249057, 0.439516], [0.501887, 0.798387],
      [0.750943, 0.955645], [1, 1],
    ],
  },
  {
    name: "olympus like alternate",
    maker: "OLYMPUS",
    model: "E-M%",
    filter: false,
    nodes: [
      [0, 0], [0.012097, 0.010322], [0.072581, 0.167742], [0.310484, 0.711291],
      [0.645161, 0.956855], [1, 1],
    ],
  },
  {
    name: "panasonic like",
    maker: "Panasonic",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.03629, 0.024596], [0.120968, 0.166419], [0.205645, 0.328527],
      [0.604839, 0.790171], [1, 1],
    ],
  },
  {
    name: "leica like",
    maker: "Leica",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.036291, 0.024596], [0.120968, 0.166419], [0.205645, 0.328527],
      [0.604839, 0.790171], [1, 1],
    ],
  },
  {
    name: "kodak easyshare like",
    maker: "EASTMAN KODAK COMPANY",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.044355, 0.020967], [0.133065, 0.154322], [0.209677, 0.300301],
      [0.572581, 0.753477], [1, 1],
    ],
  },
  {
    name: "konica minolta like",
    maker: "MINOLTA",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.020161, 0.010322], [0.112903, 0.167742], [0.5, 0.711291],
      [0.899194, 0.956855], [1, 1],
    ],
  },
  {
    name: "samsung like",
    maker: "SAMSUNG",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.040323, 0.029677], [0.133065, 0.232258], [0.447581, 0.747581],
      [0.842742, 0.967742], [1, 1],
    ],
  },
  {
    name: "fujifilm like",
    maker: "FUJIFILM",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.028226, 0.029677], [0.104839, 0.232258], [0.387097, 0.747581],
      [0.754032, 0.967742], [1, 1],
    ],
  },
  {
    name: "nokia like",
    maker: "Nokia",
    model: "",
    filter: false,
    nodes: [
      [0, 0], [0.041825, 0.020161], [0.117871, 0.153226], [0.319392, 0.5],
      [0.638783, 0.842742], [1, 1],
    ],
  },
];

/** The names whose makers' own capitals a first capital alone doesn't give; upstream spells one camera in the
 *  EXIF's capitals. */
const LABELS: Readonly<Record<string, string>> = {
  "canon eos like": "Canon EOS like",
  "canon eos like alternate": "Canon EOS like alternate",
  "sony alpha like": "Sony Alpha like",
  "kodak easyshare like": "Kodak EasyShare like",
  "konica minolta like": "Konica Minolta like",
  "NIKON D7500": "Nikon D7500",
};

/** The name the Presets menu and the history show, in sentence case as every other option in the panel. */
export const presetLabel = (p: PresetRow): string => LABELS[p.name] ?? p.name.charAt(0).toUpperCase() + p.name.slice(1);

/** SQL LIKE of SQLite, as darktable's preset menu uses it: `pattern` against the whole of `value`, ASCII case
 *  folded; % is any run of characters and _ exactly one. */
export function sqlLike(pattern: string, value: string): boolean {
  const literal = (c: string) => c.replace(/[\\^$.*+?()[\]{}|/-]/g, (m) => `\\${m}`);
  const source = [...pattern].map((c) => (c === "%" ? ".*" : c === "_" ? "." : literal(c))).join("");
  return new RegExp(`^${source}$`, "is").test(value);
}

/** Whether the Presets menu lists `p` for a photo made by `maker` and `model` (its EXIF strings). A preset
 *  without the filter is listed for every photo, and so is one with no maker or model to match. */
export function presetListed(p: PresetRow, maker: string, model: string): boolean {
  if (!p.filter) return true;
  return (p.maker === "" || sqlLike(p.maker, maker)) && (p.model === "" || sqlLike(p.model, model));
}

/** _match (L721-742): the pattern's % become * and its _ become . and the result is a regular expression
 *  matched caselessly at the start of `value`, not at its end. A pattern that isn't a valid expression (one that
 *  starts with %) matches nothing. */
export function matchPattern(value: string, pattern: string): boolean {
  const source = pattern.replace(/%/g, "*").replace(/_/g, ".");
  try {
    return new RegExp(`^(?:${source})`, "i").test(value);
  } catch {
    return false;
  }
}

export interface CameraNames {
  readonly maker: string;
  readonly model: string;
}

/** _check_camera (L744-773): the last preset, down to index 1, whose maker and model patterns match the EXIF
 *  names, or the alias pair darktable also knows. Index 0 is never tried. */
export function checkCamera(presets: readonly PresetRow[], exif: CameraNames, alias?: CameraNames): PresetRow | null {
  for (let k = presets.length - 1; k > 0; k--) {
    const e = presets[k];
    if (
      (matchPattern(exif.maker, e.maker) && matchPattern(exif.model, e.model)) ||
      (alias && matchPattern(alias.maker, e.maker) && matchPattern(alias.model, e.model))
    ) {
      return e;
    }
  }
  return null;
}

const ZERO_TAIL = {
  shadow_lift: 0,
  highlight_gain: 0,
  ucs_saturation_balance: 0,
  saturation_boost: 0,
  gamut_strength: 0,
  highlight_corr: 0,
  color_space: 0,
  color_look: 0,
  look_opacity: 0,
  use_rolloff: 0,
  contrast_brilliance_power: 0,
  purity_boost: 0,
  gamut_threshold_c: 0,
  gamut_threshold_m: 0,
  gamut_threshold_y: 0,
  gamut_limit_c: 0,
  gamut_limit_m: 0,
  gamut_limit_y: 0,
} as const;

/** What applying `p` stores, as upstream's initialisers give it: the display method, preserve_colors luminance,
 *  the cubic spline through its nodes and every other field zero (L532-584), with set_presets' rule that a
 *  preset without fusion and without stops gets stops 1 and bias 1 (L693-699). The ranges clamp the zeros that
 *  fall outside them when this is written; commit_params neutralises those fields in the display method. */
export function presetParams(p: PresetRow): Partial<BaseCurveParams> {
  return {
    ...nodeFields(p.nodes),
    curve_type: 0,
    exposure_fusion: 0,
    exposure_stops: 1,
    exposure_bias: 1,
    preserve_colors: 1,
    workflow_mode: 0,
    ...ZERO_TAIL,
  };
}

/** What reload_defaults gives a photo in the display method (L779-828, L851-855): the preset the camera, or
 *  else the maker, matches through _check_camera, with the colour space, contrast and gamut fields at their
 *  defaults and no look. */
export function displayDefaults(exif: CameraNames): Partial<BaseCurveParams> {
  const found = checkCamera(CAMERA_PRESETS, exif) ?? checkCamera(MAKER_PRESETS, exif) ?? MAKER_PRESETS[0];
  const d = BASE_CURVE_DEFAULTS;
  return {
    ...presetParams(found),
    color_space: d.color_space,
    contrast_brilliance_power: d.contrast_brilliance_power,
    gamut_threshold_c: d.gamut_threshold_c,
    gamut_threshold_m: d.gamut_threshold_m,
    gamut_threshold_y: d.gamut_threshold_y,
    gamut_limit_c: d.gamut_limit_c,
    gamut_limit_m: d.gamut_limit_m,
    gamut_limit_y: d.gamut_limit_y,
    color_look: 0,
    look_opacity: 1,
  };
}
