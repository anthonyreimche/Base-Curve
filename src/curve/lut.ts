/*
    This file is part of darktable,
    Copyright (C) 2009-2026 darktable developers.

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
// Copyright (C) 2011-2022 darktable developers (src/common/curve_tools.c);
// Copyright (C) 2016-2024 darktable developers (src/develop/imageop_math.h);
// Copyright (C) 2010-2026 darktable developers, Libre DT-lab Edition (C) 2026
// Christian Bouhon (src/iop/basecurve.c). GPL-3.0-or-later.
//
// Transcribes CurveDataSample (curve_tools.c L664-737), dt_draw_curve_new,
// dt_draw_curve_smaple_values and dt_draw_curve_calc_values (src/gui/draw.h
// L604-620, L637-656, L658-669), dt_iop_estimate_exp and dt_iop_eval_exp
// (imageop_math.h L98-128, L133-136), the curve half of commit_params
// (basecurve.c L2482-2510) and the table lookup of apply_legacy_curve and
// apply_curve (L1512-1576), libre-dt-lab 348375e9a.
//
// commit_params fills a 65536-entry table, d->table[i] = sample(i) / 65536,
// where sample(i) is CurveDataSample's integer at the abscissa i · res. The
// twin never builds the table: curveSample works out any one entry, in float
// arithmetic as the C does, so each is the integer darktable stores.

import { interpolateSet, interpolateVal } from "./spline";

const f = Math.fround;

/** dt_draw_curve_new's sampling resolution, and the table's length. */
export const LUT_SIZE = 0x10000;
const LAST = LUT_SIZE - 1;
/** CurveDataSample's res, 1.0 / (float)(m_samplingRes - 1), stored as a float. */
export const LUT_RES = f(1 / LAST);

/** A float to int conversion as x86 makes it: toward zero, and the "integer
 *  indefinite" INT_MIN for NaN or out of range, where C leaves it undefined. */
export function cInt(v: number): number {
  return Number.isFinite(v) && Math.abs(v) < 2147483648 ? Math.trunc(v) : -2147483648;
}

const clampIndex = (i: number): number => (i > LAST ? LAST : i < 0 ? 0 : i);

/** commit_params's curve: the nodes it samples, their spline coefficients,
 *  CurveDataSample's constant ends and the extrapolation dt_iop_estimate_exp fits. */
export interface CurveData {
  readonly type: number;
  /** Node abscissae, as floats, strictly increasing. */
  readonly x: readonly number[];
  readonly y: readonly number[];
  /** interpolate_set's result: second derivatives, or tangents (n + 1 for the monotone Hermite). */
  readonly coeffs: readonly number[];
  /** Samples below firstPointX read firstPointY, samples above lastPointX read lastPointY. */
  readonly firstPointX: number;
  readonly lastPointX: number;
  readonly firstPointY: number;
  readonly lastPointY: number;
  /** dt_iop_estimate_exp's { 1 / x0, y0, g }: y0 · (v / x0)^g at v >= 1. */
  readonly unbounded: readonly [number, number, number];
}

type Sampled = Omit<CurveData, "unbounded">;

/** CurveDataSample's m_Samples[i]: the curve at i · res in 1/65535 steps, rounded. */
export function curveSample(c: Sampled, i: number): number {
  if (i < c.firstPointX) return c.firstPointY;
  if (i > c.lastPointX) return c.lastPointY;
  const val = cInt(f(interpolateVal(c.x, f(i * LUT_RES), c.y, c.coeffs, c.type) * LAST) + 0.5);
  return val > LAST ? LAST : val < 0 ? 0 : val;
}

/** d->table[i], the sample over 65536 (dt_draw_curve_smaple_values, min 0, max 1). */
export const curveTable = (c: Sampled, i: number): number => curveSample(c, i) / LUT_SIZE;

/** dt_iop_estimate_exp over four (x, y): y = y0 (x / x0)^g through the last one. */
function estimateExp(x: readonly number[], y: readonly number[]): [number, number, number] {
  const x0 = x[3];
  const y0 = y[3];
  let g = 0;
  let cnt = 0;
  for (let k = 0; k < 3; k++) {
    const yy = f(y[k] / y0);
    const xx = f(x[k] / x0);
    if (yy > 0 && xx > 0) {
      const gg = f(f(Math.log(f(y[k] / y0))) / f(Math.log(f(x[k] / x0))));
      g = f(g + gg);
      cnt++;
    }
  }
  g = cnt ? f(g * f(1 / cnt)) : 1;
  return [f(1 / x0), y0, g];
}

/** dt_iop_eval_exp: coeff[1] · (x · coeff[0])^coeff[2], in floats. */
export function evalExp(coeffs: readonly number[], x: number): number {
  return f(coeffs[1] * f(Math.pow(f(x * coeffs[0]), coeffs[2])));
}

// The extrapolation's sample points 0.7 … 1.0 of the last node's x (L2504), float constants.
const FIT = [f(0.7), f(0.8), f(0.9), 1];

/**
 * commit_params's curve from the stored nodes (each coordinate a float, as
 * the params hold them) and the spline type. A node whose x isn't above the
 * previous kept node's is dropped first: upstream's setters refuse such a curve
 * and leave the table as it was, which in practice is undefined. With fewer
 * than two nodes left the curve is CurveDataSample's own zero-anchor case, the
 * straight line from (0, 0) to (1, 1).
 */
export function buildCurve(nodes: readonly (readonly [number, number])[], type: number): CurveData {
  const x: number[] = [];
  const y: number[] = [];
  for (const [nx, ny] of nodes) {
    const fx = f(nx);
    if (x.length === 0 || fx > x[x.length - 1]) {
      x.push(fx);
      y.push(f(ny));
    }
  }
  const coeffs = x.length >= 2 ? interpolateSet(x, y, type) : null;
  if (!coeffs) return buildCurve([[0, 0], [1, 1]], type);
  const n = x.length;
  const sampled: Sampled = {
    type,
    x,
    y,
    coeffs,
    firstPointX: cInt(f(x[0] * LAST)),
    lastPointX: cInt(f(x[n - 1] * LAST)),
    firstPointY: cInt(f(y[0] * LAST)),
    lastPointY: cInt(f(y[n - 1] * LAST)),
  };
  const xm = x[n - 1];
  const fitX = FIT.map((k) => f(k * xm));
  const fitY = fitX.map((v) => curveTable(sampled, clampIndex(cInt(f(v * LUT_SIZE)))));
  return { ...sampled, unbounded: estimateExp(fitX, fitY) };
}

/** For bounding a GPU, whose float evaluation may land one step off the
 *  table: `index` moves the entry read, `value` the sample read there. */
export interface LutShift {
  readonly index: number;
  readonly value: number;
}

/** The curve at a float v as apply_legacy_curve and apply_curve read it: the
 *  table entry floor(v · 65536) below 1, the extrapolation from 1 on (not from
 *  the last node). No clamp at 0: each caller applies its own. */
export function lookup(c: CurveData, v: number, shift?: LutShift): number {
  if (v < 1) {
    const i = clampIndex(clampIndex(cInt(f(v * LUT_SIZE))) + (shift?.index ?? 0));
    return (curveSample(c, i) + (shift?.value ?? 0)) / LUT_SIZE;
  }
  return evalExp(c.unbounded, v);
}
