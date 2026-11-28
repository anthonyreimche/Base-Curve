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
// Transcribes apply_postprocess (basecurve.c L1730-2160), libre-dt-lab
// 348375e9a, as GLSL: the CPU path with a work profile, which is what the
// transform always has (darktable's linear Rec.2020, work-profile.ts). twin.ts
// is its TypeScript twin. The uniforms are derive.ts's (its packing comment);
// the look arrives with its opacity folded in.
//
// GLSL leaves pow(x, y) undefined for x < 0 and for x = 0 with y <= 0, so
// every pow on a value that may be 0 goes through bcPow, which answers as
// powf does there. Upstream's NaN rules don't arise: the transform's entry
// sanitiser and the curve hand the post-process finite values.

import { WORK_PROFILE } from "../colour/work-profile";
import { glslFloat, glslMat3 } from "../glsl/common";
import { JZAZBZ_GLSL } from "../colour/jzazbz";
import { OKLAB_GLSL } from "../colour/oklab";

const WORK_IN = glslMat3(WORK_PROFILE.matrixIn);
const WORK_OUT = glslMat3(WORK_PROFILE.matrixOut);
const EXPOSURE_BOOST = glslFloat(2 ** 0.25);

export const POSTPROCESS_GLSL = `${JZAZBZ_GLSL}
${OKLAB_GLSL}
float bcPow(float x, float y) {
  return x > 0.0 ? pow(x, y) : (y > 0.0 ? 0.0 : 1.0);
}
vec3 bcCinematic(vec3 c, out float yOut) {
  vec3 lab = bcRgbToOklab(c);
  float lOk = lab.x;
  float maskOk = 1.0 / (1.0 + exp((lOk - 0.5) * 10.0));
  float weightOk = 2.0 * maskOk - 1.0;
  float midWeight = 1.0 - weightOk * weightOk * (0.7 + 0.3 * lOk);
  float chroma = length(lab.yz);
  float vibrance = max(0.0, 1.0 - chroma * 2.5);
  lab.yz *= (1.0 + bcSat.y * midWeight * vibrance) * (1.0 + bcSat.x * (weightOk * weightOk * weightOk));
  float chromaSat = length(lab.yz);
  float maxChroma = max(0.01, 0.32 * (1.0 - max(0.0, lOk - 0.2)));
  float knee = min(0.3, maxChroma * 0.75);
  if (chromaSat > knee && chromaSat > 1.0e-6) {
    float excess = chromaSat - knee;
    lab.yz *= (knee + excess / (1.0 + 2.0 * excess)) / chromaSat;
  }
  float lAchromatic = lab.x;
  chroma = length(lab.yz);
  float vNorm = sqrt(lAchromatic * lAchromatic + chroma * chroma);
  float purity = vNorm > 1.0e-6 ? chroma / vNorm : 0.0;
  float purityComp = purity > 0.5 ? 0.5 + (purity - 0.5) / (1.0 + 0.2 * (purity - 0.5)) : purity;
  float vPos = max(0.0, vNorm);
  float vOrig = (bcTone.z != 1.0 && bcTone.z > 0.0) ? bcPow(vPos, bcTone.z) : vPos;
  vOrig *= (bcTone.y + 1.189) * (1.0 - 0.5 * purity);
  if (bcTone.x != 0.0) vOrig = bcPow(vOrig, bcTone.x);
  float vNew = bcAcesHill(vOrig);
  float compression = vNorm > 1.0e-4 ? vNew / vNorm : 1.0;
  float saturationGate = clamp(bcPow(compression, 0.5 * (1.0 - bcSat.w)), 0.0, 1.0);
  lab.x = vNew * sqrt(max(0.0, 1.0 - purityComp * purityComp));
  lab.yz *= (vNew * purityComp * saturationGate) / max(chroma, 1.0e-6);
  lab.x = lab.x * 0.75 + lAchromatic * 0.25;
  vec3 o = bcOklabToRgb(lab);
  if (vNew > 0.85) {
    float hlT = clamp((vNew - 0.85) / 0.15, 0.0, 1.0);
    float hlDesat = hlT * hlT * (3.0 - 2.0 * hlT);
    o = o * (1.0 - hlDesat) + hlDesat;
  }
  yOut = lab.x;
  return o;
}
vec3 bcJzStage(vec3 c, bool cinematic, vec3 luma) {
  vec3 xyz = max(${WORK_IN} * c, vec3(0.0));
  vec3 jab = bcXyzToJzazbz(xyz * 400.0);
  bool modified = false;
  if ((bcSat.x != 0.0 || bcSat.y != 0.0) && !cinematic) {
    float chroma = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
    float effective = bcSat.x * min(chroma * 2.0, 1.0);
    if (bcSat.x != 0.0) {
      float lUcs = sqrt(xyz.y);
      float n = (lUcs - 0.65) / 0.65;
      float maskShadow = 1.0 / (1.0 + exp(n * 4.0));
      float adjust = effective * (2.0 * maskShadow - 1.0) * min(lUcs * 4.0, 1.0);
      jab.yz *= 1.0 + adjust;
    }
    if (bcSat.y != 0.0) jab.yz *= 1.0 + bcSat.y;
    modified = true;
  }
  if (bcSat.z > 0.0) {
    jab.yz *= 1.0 - bcSat.z * (0.2 + 0.2 * sqrt(xyz.y));
    modified = true;
  }
  if (bcSat.w != 0.0) {
    float hlMask = clamp((jab.x - 0.22) / 0.68, 0.0, 1.0);
    if (hlMask > 0.0) {
      jab.yz *= 1.0 - abs(bcSat.w) * hlMask * 0.75;
      float angle = bcSat.w * hlMask * 1.5;
      float ca = cos(angle);
      float sa = sin(angle);
      jab.yz = vec2(jab.y * ca - jab.z * sa, jab.y * sa + jab.z * ca);
      modified = true;
    }
  }
  if (jab.x > 0.95) {
    jab.yz *= clamp((1.0 - jab.x) * 20.0, 0.0, 1.0);
    modified = true;
  }
  if (!modified) return c;
  vec3 o = ${WORK_OUT} * (bcJzazbzToXyz(jab) / 400.0);
  float lowest = min(o.r, min(o.g, o.b));
  if (lowest < 0.0) {
    float l = dot(luma, o);
    if (l > 0.0) o = l + (l / (l - lowest)) * (o - l);
  }
  return o;
}
vec3 bcGamutCompress(vec3 c) {
  float ac = max(c.r, max(c.g, c.b));
  if (!(ac > 0.0)) return c;
  vec3 dist = (ac - c) / ac;
  vec3 th = bcGamutTh.xyz;
  vec3 s = bcGamutS.xyz;
  vec3 compressed = s * sqrt(max(dist - th + s * s * 0.25, vec3(0.0))) - s * sqrt(s * s * 0.25) + th;
  vec3 cd = mix(compressed, dist, lessThan(dist, th));
  return c * (1.0 - bcSat.z) + (ac - cd * ac) * bcSat.z;
}
bool bcOutside(vec3 c) {
  return any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)));
}
vec3 bcPostprocess(vec3 rgb) {
  float mode = bcFlags.x;
  bool cinematic = mode > 2.5;
  vec3 luma = bcLuma.xyz;
  vec3 c = clamp(rgb, -1.0e6, 1.0e6);
  if (bcGamutS.w > 0.5) c = max(bcLook * c, vec3(0.0));
  if (bcTone.y != 1.0 && !cinematic) c *= bcTone.y;
  if (bcTone.x != 1.0 && !cinematic) {
    c = vec3(c.r > 0.0 ? pow(c.r, bcTone.x) : c.r, c.g > 0.0 ? pow(c.g, bcTone.x) : c.g, c.b > 0.0 ? pow(c.b, bcTone.x) : c.b);
  }
  vec3 xyz = ${WORK_IN} * c;
  float yIn = xyz.y;
  float yOut = yIn;
  if (mode > 0.5 && mode < 2.5) {
    vec3 jab = bcXyzToJzazbz(max(xyz, vec3(0.0)) * 400.0);
    float lj = clamp(jab.x, 0.0, 1.0);
    float kScale = 1.0 + 0.6 * lj * lj;
    float xScaled = yIn / kScale;
    yOut = (mode < 1.5 ? bcAcesNarkowicz(xScaled * ${EXPOSURE_BOOST}) : bcAcesHill(xScaled * 2.0 * ${EXPOSURE_BOOST})) * kScale;
  } else if (cinematic) {
    c = bcCinematic(c, yOut);
  }
  if (!cinematic) c *= yOut / max(yIn, 1.0e-6);
  if (bcTone.w > 0.0 && yOut > 0.8) {
    float factor = clamp((yOut - 0.8) / 0.2, 0.0, 1.0) * bcTone.w;
    c = c * (1.0 - factor) + (cinematic ? 1.0 : yOut) * factor;
  }
  if (bcSat.x != 0.0 || bcSat.z > 0.0 || bcSat.w != 0.0) c = bcJzStage(c, cinematic, luma);
  if (bcSat.z > 0.0) c = bcGamutCompress(c);
  if (bcGamutTh.w != 0.0) {
    float lumaP = dot(luma, c);
    c += bcGamutTh.w * bcSat.z * (c - lumaP);
    if (bcOutside(c)) {
      vec3 reach = mix(mix(vec3(1.0), (1.0 - lumaP) / max(c - lumaP, vec3(1.0e-6)), greaterThan(c, vec3(1.0))),
        lumaP / max(lumaP - c, vec3(1.0e-6)), lessThan(c, vec3(0.0)));
      c = lumaP + max(0.0, min(reach.r, min(reach.g, reach.b))) * (c - lumaP);
    }
  }
  if (mode > 0.5 && bcSat.y != 0.0) {
    float l = dot(luma, c);
    float protR = max(0.0, 1.0 - abs(c.r - l) * 1.5);
    float protB = max(0.0, 1.0 - abs(c.b - l) * 1.5);
    c.r += bcSat.y * (c.r - l) * protR;
    c.b += bcSat.y * (c.b - l) * protB;
  }
  if (bcOutside(c)) {
    float target = clamp(dot(luma, c), 0.0, 1.0);
    float t = 1.0;
    if (c.r < 0.0) t = min(t, target / (target - c.r));
    if (c.g < 0.0) t = min(t, target / (target - c.g));
    if (c.b < 0.0) t = min(t, target / (target - c.b));
    if (c.r > 1.0) t = min(t, (1.0 - target) / (c.r - target));
    if (c.g > 1.0) t = min(t, (1.0 - target) / (c.g - target));
    if (c.b > 1.0) t = min(t, (1.0 - target) / (c.b - target));
    c = target + max(0.0, t) * (c - target);
  }
  return c;
}`;
