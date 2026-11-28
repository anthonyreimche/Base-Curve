// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.

// The way in and out of darktable's working space, as Parametric Tone Mappers
// builds it (its colour/profiles.ts): lcms2's cmsCreateRGBProfile from D65
// primaries (darktable's colorspaces.c tables and D65 white 0.31271/0.32902),
// colorants Bradford-adapted to lcms2's D50. Both profiles are adapted by the
// same Bradford matrix, which cancels, so REC709_TO_REC2020 is the plain D65
// conversion. The work profile the module itself reads (y_in, the luminance
// norm, the JzAzBz stage) is in work-profile.ts, quantised as darktable's
// stored profile is.
//
// The primaries tables are transcribed from darktable's src/common/colorspaces.c
// and the D65 white from src/common/colorspaces.h (release-5.6.2).
// Copyright (C) 2010-2026 darktable developers; GPL-3.0-or-later.

import { apply, columns, diag, mul, mustInvert, type Mat3, type Vec3 } from "./mat3";

interface Xy {
  readonly x: number;
  readonly y: number;
}

const D65: Xy = { x: 0.31271, y: 0.32902 };
const D50: Vec3 = [0.9642, 1.0, 0.8249];
const BRADFORD: Mat3 = [0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296];

const xyToXyz = (p: Xy): Vec3 => [p.x / p.y, 1, (1 - p.x - p.y) / p.y];

function rgbToXyz(primaries: readonly [Xy, Xy, Xy], white: Vec3): Mat3 {
  const p = columns(xyToXyz(primaries[0]), xyToXyz(primaries[1]), xyToXyz(primaries[2]));
  return mul(p, diag(apply(mustInvert(p), white)));
}

function bradford(from: Vec3, to: Vec3): Mat3 {
  const a = apply(BRADFORD, from);
  const b = apply(BRADFORD, to);
  return mul(mul(mustInvert(BRADFORD), diag([b[0] / a[0], b[1] / a[1], b[2] / a[2]])), BRADFORD);
}

/** RGB → XYZ (D50) of a D65 RGB space, as lcms2 builds it. */
const toXyzD50 = (primaries: readonly [Xy, Xy, Xy]): Mat3 => {
  const white = xyToXyz(D65);
  return mul(bradford(white, D50), rgbToXyz(primaries, white));
};

const REC2020_TO_XYZ = toXyzD50([{ x: 0.708, y: 0.292 }, { x: 0.17, y: 0.797 }, { x: 0.131, y: 0.046 }]);
const SRGB_TO_XYZ = toXyzD50([{ x: 0.64, y: 0.33 }, { x: 0.3, y: 0.6 }, { x: 0.15, y: 0.06 }]);

/** Safelight's working values (linear Rec.709, D65) in linear Rec.2020. */
export const REC709_TO_REC2020: Mat3 = mul(mustInvert(REC2020_TO_XYZ), SRGB_TO_XYZ);
export const REC2020_TO_REC709: Mat3 = mustInvert(REC709_TO_REC2020);
