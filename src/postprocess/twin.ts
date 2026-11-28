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
// Transcribes color_looks (basecurve.c L120-132) and apply_postprocess
// (L1730-2160), libre-dt-lab 348375e9a: the CPU path, every step, not the
// OpenCL kernel's divergences (spec 5). The TypeScript twin of glsl.ts, in
// doubles where darktable and the shader run in floats, with the C's own NaN
// rules: fmaxf/fminf return the argument that isn't NaN, glib's CLAMP lets a
// NaN through.

import type { Mat3, Vec3 } from "../colour/mat3";
import { jzazbzToXyz, xyzToJzazbz } from "../colour/jzazbz";
import { acesHill, acesNarkowicz, oklabToRgb, rgbToOklab } from "../colour/oklab";
import type { WorkProfile } from "../colour/work-profile";
import type { BaseCurveData } from "../derive";

/** The looks, row-major, applied as M · rgb; index 0 is neutral (never applied). */
export const COLOR_LOOK_MATRICES: readonly Mat3[] = [
  [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0],
  [1.076, -0.047, -0.058, -0.014, 1.044, -0.052, -0.105, 0.049, 1.076],
  [1.029, -0.023, -0.002, -0.008, 1.008, 0.007, -0.074, 0.046, 1.01],
  [1.074, -0.054, -0.071, 0.006, 1.009, -0.059, -0.103, 0.06, 1.086],
  [1.084, -0.006, -0.093, -0.074, 1.008, 0.06, -0.011, 0.005, 1.024],
  [1.218, -0.119, -0.099, 0.007, 1.076, -0.069, -0.192, 0.048, 1.154],
  [1.05, 0.02, -0.01, -0.02, 1.02, 0.0, -0.01, -0.02, 1.03],
  [1.082, -0.051, -0.047, -0.02, 1.052, -0.045, 0.103, 0.042, 1.073],
  [0.98, -0.01, -0.01, 0.0, 1.05, -0.02, 0.02, 0.01, 1.1],
  [1.02, -0.01, -0.01, -0.03, 1.04, -0.01, 0.0, -0.03, 1.03],
  [1.067, -0.049, -0.031, -0.017, 1.033, -0.026, -0.088, 0.042, 1.055],
];

const fmaxf = (a: number, b: number): number => (Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.max(a, b));
const fminf = (a: number, b: number): number => (Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.min(a, b));
const CLAMP = (x: number, lo: number, hi: number): number => (x > hi ? hi : x < lo ? lo : x);

const row = (m: Mat3, r: number, v: Vec3): number => m[r * 3] * v[0] + m[r * 3 + 1] * v[1] + m[r * 3 + 2] * v[2];

// exp2f(EXPOSURE_BOOST_EV), EXPOSURE_BOOST_EV = 0.25 (L77); ACES_EXPOSURE_ADJUST = 2 (L76).
const EXPOSURE_BOOST = 2 ** 0.25;
const ACES_EXPOSURE_ADJUST = 2;

/**
 * apply_postprocess on one pixel: the look, the tone mapping of the workflow
 * mode, roll-off, the JzAzBz saturation and highlight stage, gamut compression,
 * purity, the R/B saturation and the final hue-preserving clip into [0, 1].
 * `d` is the committed data, `profile` the work profile (null for upstream's
 * no-profile fallbacks), `lum` the color_space luminance coefficients.
 */
export function applyPostprocess(rgb: Vec3, d: BaseCurveData, profile: WorkProfile | null, lum: Vec3): Vec3 {
  const [rc, gc, bc] = lum;
  const mode = d.workflow_mode;
  const luma = (r: number, g: number, b: number) => rc * r + gc * g + bc * b;

  let r = fmaxf(-1e6, fminf(rgb[0], 1e6));
  let g = fmaxf(-1e6, fminf(rgb[1], 1e6));
  let b = fmaxf(-1e6, fminf(rgb[2], 1e6));

  if (d.color_look > 0) {
    const m = COLOR_LOOK_MATRICES[d.color_look];
    const tr = r * m[0] + g * m[1] + b * m[2];
    const tg = r * m[3] + g * m[4] + b * m[5];
    const tb = r * m[6] + g * m[7] + b * m[8];
    const op = d.look_opacity;
    r = fmaxf(r * (1 - op) + tr * op, 0);
    g = fmaxf(g * (1 - op) + tg * op, 0);
    b = fmaxf(b * (1 - op) + tb * op, 0);
  }

  if (d.highlight_gain !== 1 && mode !== 3) {
    r *= d.highlight_gain;
    g *= d.highlight_gain;
    b *= d.highlight_gain;
  }
  if (d.shadow_lift !== 1 && mode !== 3) {
    r = r > 0 ? Math.pow(r, d.shadow_lift) : r;
    g = g > 0 ? Math.pow(g, d.shadow_lift) : g;
    b = b > 0 ? Math.pow(b, d.shadow_lift) : b;
  }

  let xyz: Vec3 = [0, 0, 0];
  let yIn: number;
  if (profile) {
    xyz = [row(profile.matrixIn, 0, [r, g, b]), row(profile.matrixIn, 1, [r, g, b]), row(profile.matrixIn, 2, [r, g, b])];
    yIn = xyz[1];
  } else {
    yIn = luma(r, g, b);
  }
  let yOut = yIn;

  if (mode === 1 || mode === 2) {
    if (!profile) xyz = [0.636958 * r + 0.144617 * g + 0.168881 * b, yIn, 0 * r + 0.028073 * g + 1.060985 * b];
    const pos: Vec3 = [fmaxf(xyz[0], 0), fmaxf(xyz[1], 0), fmaxf(xyz[2], 0)];
    const jab = xyzToJzazbz([pos[0] * 400, pos[1] * 400, pos[2] * 400]);
    const L = fminf(fmaxf(jab[0], 0), 1);
    const kScale = 1 + 0.6 * L * L;
    const xScaled = yIn / kScale;
    yOut =
      mode === 1
        ? acesNarkowicz(xScaled * EXPOSURE_BOOST) * kScale
        : acesHill(xScaled * ACES_EXPOSURE_ADJUST * EXPOSURE_BOOST) * kScale;
  } else if (mode === 3) {
    const lab = [...rgbToOklab([r, g, b])];

    const lOk = lab[0];
    const maskOk = 1 / (1 + Math.exp((lOk - 0.5) * 10));
    const weightOk = 2 * maskOk - 1;
    const midWeight = 1 - weightOk * weightOk * (0.7 + 0.3 * lOk);
    let chroma = Math.hypot(lab[1], lab[2]);
    const vibranceWeight = fmaxf(0, 1 - chroma * 2.5);
    const satMult = (1 + d.saturation_boost * midWeight * vibranceWeight) * (1 + d.ucs_saturation_balance * (weightOk * weightOk * weightOk));
    lab[1] *= satMult;
    lab[2] *= satMult;

    const chromaSat = Math.hypot(lab[1], lab[2]);
    const maxChromaAtL = fmaxf(0.01, 0.32 * (1 - fmaxf(0, lOk - 0.2)));
    const kneeSat = fminf(0.3, maxChromaAtL * 0.75);
    const kneeSlope = 2;
    if (chromaSat > kneeSat && chromaSat > 1e-6) {
      const excess = chromaSat - kneeSat;
      const compressed = kneeSat + excess / (1 + kneeSlope * excess);
      const scale = compressed / chromaSat;
      lab[1] *= scale;
      lab[2] *= scale;
    }

    const lAchromatic = lab[0];
    chroma = Math.hypot(lab[1], lab[2]);
    const vNorm = Math.sqrt(lAchromatic * lAchromatic + chroma * chroma);
    const purity = vNorm > 1e-6 ? chroma / vNorm : 0;
    const pThresh = 0.5;
    const purityComp = purity > pThresh ? pThresh + (purity - pThresh) / (1 + 0.2 * (purity - pThresh)) : purity;

    const contrast = d.contrast_brilliance_power;
    let vOrig = contrast !== 1 && contrast > 0 ? Math.pow(fmaxf(0, vNorm), contrast) : fmaxf(0, vNorm);
    vOrig *= (d.highlight_gain + 1.189) * (1 - 0.5 * purity);
    if (d.shadow_lift !== 0) vOrig = Math.pow(vOrig, d.shadow_lift);
    const vNew = acesHill(vOrig);

    const compression = vNorm > 1e-4 ? vNew / vNorm : 1;
    const gatePower = 0.5 * (1 - d.highlight_corr);
    const saturationGate = CLAMP(Math.pow(compression, gatePower), 0, 1);

    lab[0] = vNew * Math.sqrt(fmaxf(0, 1 - purityComp * purityComp));
    const chromaScale = (vNew * purityComp * saturationGate) / fmaxf(chroma, 1e-6);
    lab[1] *= chromaScale;
    lab[2] *= chromaScale;
    // Upstream converts here once and overwrites the result: only the blended L below is kept.
    lab[0] = lab[0] * 0.75 + lAchromatic * 0.25;
    let out = oklabToRgb([lab[0], lab[1], lab[2]]);

    if (vNew > 0.85) {
      const hlT = CLAMP((vNew - 0.85) / 0.15, 0, 1);
      const hlDesat = hlT * hlT * (3 - 2 * hlT);
      out = [out[0] * (1 - hlDesat) + 1 * hlDesat, out[1] * (1 - hlDesat) + 1 * hlDesat, out[2] * (1 - hlDesat) + 1 * hlDesat];
    }
    yOut = lab[0];
    [r, g, b] = out;
  }

  const gain = yOut / fmaxf(yIn, 1e-6);
  if (mode !== 3) {
    r *= gain;
    g *= gain;
    b *= gain;
  }

  if (d.use_rolloff > 0) {
    const threshold = 0.8;
    if (yOut > threshold) {
      const factor = CLAMP((yOut - threshold) / (1 - threshold), 0, 1) * d.use_rolloff;
      const target = mode === 3 ? 1 : yOut;
      r = r * (1 - factor) + target * factor;
      g = g * (1 - factor) + target * factor;
      b = b * (1 - factor) + target * factor;
    }
  }

  if (d.ucs_saturation_balance !== 0 || d.gamut_strength > 0 || d.highlight_corr !== 0) {
    let x: Vec3;
    if (profile) {
      x = [row(profile.matrixIn, 0, [r, g, b]), row(profile.matrixIn, 1, [r, g, b]), row(profile.matrixIn, 2, [r, g, b])];
    } else {
      x = [0.636958 * r + 0.144617 * g + 0.168881 * b, luma(r, g, b), 0 * r + 0.028073 * g + 1.060985 * b];
    }
    x = [fmaxf(x[0], 0), fmaxf(x[1], 0), fmaxf(x[2], 0)];
    const jab = [...xyzToJzazbz([x[0] * 400, x[1] * 400, x[2] * 400])];
    let modified = false;

    if ((d.ucs_saturation_balance !== 0 || d.saturation_boost !== 0) && mode !== 3) {
      const chroma = fmaxf(fmaxf(r, g), b) - fminf(fminf(r, g), b);
      const effectiveSaturation = d.ucs_saturation_balance * fminf(chroma * 2, 1);
      if (d.ucs_saturation_balance !== 0) {
        const lUcs = Math.pow(fmaxf(x[1], 0), 0.5);
        const fulcrum = 0.65;
        const n = (lUcs - fulcrum) / fulcrum;
        const maskShadow = 1 / (1 + Math.exp(n * 4));
        let satAdjust = effectiveSaturation * (2 * maskShadow - 1);
        satAdjust *= fminf(lUcs * 4, 1);
        jab[1] *= 1 + satAdjust;
        jab[2] *= 1 + satAdjust;
      }
      if (d.saturation_boost !== 0) {
        jab[1] *= 1 + d.saturation_boost;
        jab[2] *= 1 + d.saturation_boost;
      }
      modified = true;
    }

    if (d.gamut_strength > 0) {
      const lGam = Math.pow(fmaxf(x[1], 0), 0.5);
      const chromaFactor = 1 - d.gamut_strength * (0.2 + 0.2 * lGam);
      jab[1] *= chromaFactor;
      jab[2] *= chromaFactor;
      modified = true;
    }

    if (d.highlight_corr !== 0) {
      let hlMask = CLAMP((jab[0] - 0.22) / 0.68, 0, 1);
      if (Number.isNaN(hlMask)) hlMask = 0;
      if (hlMask > 0) {
        const desat = 1 - Math.abs(d.highlight_corr) * hlMask * 0.75;
        jab[1] *= desat;
        jab[2] *= desat;
        const angle = d.highlight_corr * hlMask * 1.5;
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);
        const az = jab[1];
        const bz = jab[2];
        jab[1] = az * ca - bz * sa;
        jab[2] = az * sa + bz * ca;
        modified = true;
      }
    }

    if (jab[0] > 0.95) {
      const desat = CLAMP((1 - jab[0]) * 20, 0, 1);
      jab[1] *= desat;
      jab[2] *= desat;
      modified = true;
    }

    if (modified) {
      const back = jzazbzToXyz([jab[0], jab[1], jab[2]]);
      const xyzOut: Vec3 = [back[0] / 400, back[1] / 400, back[2] / 400];
      if (profile) {
        [r, g, b] = [row(profile.matrixOut, 0, xyzOut), row(profile.matrixOut, 1, xyzOut), row(profile.matrixOut, 2, xyzOut)];
      } else {
        r = 1.716651 * xyzOut[0] - 0.355671 * xyzOut[1] - 0.253366 * xyzOut[2];
        g = -0.666684 * xyzOut[0] + 1.616481 * xyzOut[1] + 0.015768 * xyzOut[2];
        b = 0.01764 * xyzOut[0] - 0.04277 * xyzOut[1] + 0.942103 * xyzOut[2];
      }
      const minVal = fminf(r, fminf(g, b));
      if (minVal < 0) {
        const l = luma(r, g, b);
        if (l > 0) {
          const factor = l / (l - minVal);
          r = l + factor * (r - l);
          g = l + factor * (g - l);
          b = l + factor * (b - l);
        }
      }
    }
  }

  if (d.gamut_strength > 0) {
    const [origR, origG, origB] = [r, g, b];
    const thC = 1 - d.gamut_threshold_c;
    const thM = 1 - d.gamut_threshold_m;
    const thY = 1 - d.gamut_threshold_y;
    const limC = 1 + d.gamut_limit_c;
    const limM = 1 + d.gamut_limit_m;
    const limY = 1 + d.gamut_limit_y;
    const sC = (1 - thC) / Math.sqrt(fmaxf(1.001, limC) - 1);
    const sM = (1 - thM) / Math.sqrt(fmaxf(1.001, limM) - 1);
    const sY = (1 - thY) / Math.sqrt(fmaxf(1.001, limY) - 1);
    const ac = fmaxf(r, fmaxf(g, b));
    if (ac > 0) {
      const compress = (dist: number, th: number, s: number) =>
        dist < th ? dist : s * Math.sqrt(dist - th + s * s * 0.25) - s * Math.sqrt(s * s * 0.25) + th;
      const cdR = compress((ac - r) / ac, thC, sC);
      const cdG = compress((ac - g) / ac, thM, sM);
      const cdB = compress((ac - b) / ac, thY, sY);
      const blend = d.gamut_strength;
      r = origR * (1 - blend) + (ac - cdR * ac) * blend;
      g = origG * (1 - blend) + (ac - cdG * ac) * blend;
      b = origB * (1 - blend) + (ac - cdB * ac) * blend;
    }
  }

  if (d.purity_boost !== 0) {
    const boostAmount = d.purity_boost * d.gamut_strength;
    const lumaP = luma(r, g, b);
    r += boostAmount * (r - lumaP);
    g += boostAmount * (g - lumaP);
    b += boostAmount * (b - lumaP);
    if (r < 0 || r > 1 || g < 0 || g > 1 || b < 0 || b > 1) {
      const reach = (c: number) =>
        c < 0 ? lumaP / fmaxf(lumaP - c, 1e-6) : c > 1 ? (1 - lumaP) / fmaxf(c - lumaP, 1e-6) : 1;
      const tP = fmaxf(0, fminf(reach(r), fminf(reach(g), reach(b))));
      r = lumaP + tP * (r - lumaP);
      g = lumaP + tP * (g - lumaP);
      b = lumaP + tP * (b - lumaP);
    }
  }

  if (mode > 0 && d.saturation_boost !== 0) {
    const l = luma(r, g, b);
    const protR = fmaxf(0, 1 - Math.abs(r - l) * 1.5);
    const protB = fmaxf(0, 1 - Math.abs(b - l) * 1.5);
    r += d.saturation_boost * (r - l) * protR;
    b += d.saturation_boost * (b - l) * protB;
  }

  if (r < 0 || r > 1 || g < 0 || g > 1 || b < 0 || b > 1) {
    const target = CLAMP(luma(r, g, b), 0, 1);
    let t = 1;
    if (r < 0) t = fminf(t, target / (target - r));
    if (g < 0) t = fminf(t, target / (target - g));
    if (b < 0) t = fminf(t, target / (target - b));
    if (r > 1) t = fminf(t, (1 - target) / (r - target));
    if (g > 1) t = fminf(t, (1 - target) / (g - target));
    if (b > 1) t = fminf(t, (1 - target) / (b - target));
    t = fmaxf(0, t);
    r = target + t * (r - target);
    g = target + t * (g - target);
    b = target + t * (b - target);
  }

  return [r, g, b];
}
