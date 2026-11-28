/*
   This file is part of darktable,
   Copyright (C) 2011-2022 darktable developers.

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

   Part of this file is based on nikon_curve.c from UFraw
   Copyright 2004-2008 by Shawn Freeman, Udi Fuchs
*/
//
// Transcribes d3_np_fs (curve_tools.c L95-132), spline_cubic_set_internal
// (L245-370), spline_cubic_set (L376-379), monotone_hermite_set (L393-452),
// catmull_rom_set (L467-499), interpolate_set (L501-504), interpolate_val
// (L506-509), catmull_rom_val (L524-558) and spline_cubic_val (L616-653),
// libre-dt-lab 348375e9a.
//
// In float arithmetic as the C runs: every value the C stores in a float is
// rounded to one (Math.fround), and where it mixes in a double literal
// (6.0E+00, 2.0, 0.5E+00) the operation runs in doubles until the store, as
// C's usual arithmetic conversions make it. So the samples are darktable's.

const f = Math.fround;

export const CUBIC_SPLINE = 0;
export const CATMULL_ROM = 1;
export const MONOTONE_HERMITE = 2;

// 2 * FLT_MIN (L29), an int times a float: a float, exactly.
const EPSILON = f(2 * 1.1754943508222875e-38);
const ANCHORS_MAX = 20;

function d3NpFs(n: number, a: number[], b: readonly number[]): number[] | null {
  if (n <= 0 || n > ANCHORS_MAX) return null;
  for (let i = 0; i < n; i++) if (a[1 + i * 3] === 0) return null;
  const x = b.slice(0, n);
  for (let i = 1; i < n; i++) {
    const xmult = f(a[2 + (i - 1) * 3] / a[1 + (i - 1) * 3]);
    a[1 + i * 3] = f(a[1 + i * 3] - f(xmult * a[0 + i * 3]));
    x[i] = f(x[i] - f(xmult * x[i - 1]));
  }
  x[n - 1] = f(x[n - 1] / a[1 + (n - 1) * 3]);
  for (let i = n - 2; i >= 0; i--) x[i] = f(f(x[i] - f(a[0 + (i + 1) * 3] * x[i + 1])) / a[1 + i * 3]);
  return x;
}

const increasing = (x: readonly number[]): boolean => {
  for (let i = 0; i < x.length - 1; i++) if (x[i + 1] <= x[i]) return false;
  return true;
};

// spline_cubic_set: second derivative 0 at both ends (ibcbeg = ibcend = 2, ybcbeg = ybcend = 0).
function splineCubicSet(t: readonly number[], y: readonly number[]): number[] | null {
  const n = t.length;
  if (n <= 1 || !increasing(t)) return null;
  const a = new Array<number>(3 * n).fill(0);
  const b = new Array<number>(n).fill(0);
  a[1 + 0 * 3] = 1;
  a[0 + 1 * 3] = 0;
  for (let i = 1; i < n - 1; i++) {
    b[i] = f(f(f(y[i + 1] - y[i]) / f(t[i + 1] - t[i])) - f(f(y[i] - y[i - 1]) / f(t[i] - t[i - 1])));
    a[2 + (i - 1) * 3] = f(f(t[i] - t[i - 1]) / 6);
    a[1 + i * 3] = f(f(t[i + 1] - t[i - 1]) / 3);
    a[0 + (i + 1) * 3] = f(f(t[i + 1] - t[i]) / 6);
  }
  a[2 + (n - 2) * 3] = 0;
  a[1 + (n - 1) * 3] = 1;
  return d3NpFs(n, a, b);
}

// The tangents come back n + 1 long: the limiter's last pass writes m[n].
function monotoneHermiteSet(x: readonly number[], y: readonly number[]): number[] | null {
  const n = x.length;
  if (n <= 1 || !increasing(x)) return null;
  const delta = new Array<number>(n).fill(0);
  const m = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < n - 1; i++) delta[i] = f(f(y[i + 1] - y[i]) / f(x[i + 1] - x[i]));
  delta[n - 1] = delta[n - 2];
  m[0] = delta[0];
  m[n - 1] = delta[n - 1];
  for (let i = 1; i < n - 1; i++) m[i] = f(f(delta[i - 1] + delta[i]) * 0.5);
  for (let i = 0; i < n; i++) {
    if (Math.abs(delta[i]) < EPSILON) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const alpha = f(m[i] / delta[i]);
      const beta = f(m[i + 1] / delta[i]);
      const tau = f(f(alpha * alpha) + f(beta * beta));
      if (tau > 9) {
        const root = f(Math.sqrt(tau));
        m[i] = f(f(f(3 * alpha) * delta[i]) / root);
        m[i + 1] = f(f(f(3 * beta) * delta[i]) / root);
      }
    }
  }
  return m;
}

function catmullRomSet(x: readonly number[], y: readonly number[]): number[] | null {
  const n = x.length;
  if (n <= 1 || !increasing(x)) return null;
  const m = new Array<number>(n).fill(0);
  m[0] = f(f(y[1] - y[0]) / f(x[1] - x[0]));
  for (let i = 1; i < n - 1; i++) m[i] = f(f(y[i + 1] - y[i - 1]) / f(x[i + 1] - x[i - 1]));
  m[n - 1] = f(f(y[n - 1] - y[n - 2]) / f(x[n - 1] - x[n - 2]));
  return m;
}

/** interpolate_set: the natural cubic's second derivatives, or the Catmull-Rom
 *  or monotone Hermite tangents; null where upstream's setter refuses the
 *  nodes (fewer than two, or x not strictly increasing). x and y are floats. */
export function interpolateSet(x: readonly number[], y: readonly number[], type: number): number[] | null {
  if (type === CUBIC_SPLINE) return splineCubicSet(x, y);
  if (type === CATMULL_ROM) return catmullRomSet(x, y);
  return monotoneHermiteSet(x, y);
}

// Both evaluators pick the interval whose right node is the first above xval,
// else the last; spline_cubic_val's loop runs one further than catmull_rom_val's,
// which only ever reaches the same last interval.
function interval(t: readonly number[], tval: number): number {
  const n = t.length;
  for (let i = 0; i < n - 1; i++) if (tval < t[i + 1]) return i;
  return n - 2;
}

function splineCubicVal(t: readonly number[], tval: number, y: readonly number[], ypp: readonly number[]): number {
  const i = interval(t, tval);
  const dt = f(tval - t[i]);
  const h = f(t[i + 1] - t[i]);
  const yval =
    y[i] +
    dt *
      (f(f(y[i + 1] - y[i]) / h) -
        (ypp[i + 1] / 6 + ypp[i] / 3) * h +
        dt * (0.5 * ypp[i] + dt * (f(ypp[i + 1] - ypp[i]) / (6 * h))));
  return f(yval);
}

function catmullRomVal(x: readonly number[], xval: number, y: readonly number[], tangents: readonly number[]): number {
  const i = interval(x, xval);
  const m0 = tangents[i];
  const m1 = tangents[i + 1];
  const h = f(x[i + 1] - x[i]);
  const dx = f(f(xval - x[i]) / h);
  const dx2 = f(dx * dx);
  const dx3 = f(dx * dx2);
  const h00 = f(2 * dx3 - 3 * dx2 + 1);
  const h10 = f(1 * dx3 - 2 * dx2 + dx);
  const h01 = f(-2 * dx3 + 3 * dx2);
  const h11 = f(1 * dx3 - 1 * dx2);
  return f(f(f(f(h00 * y[i]) + f(f(h10 * h) * m0)) + f(h01 * y[i + 1])) + f(f(h11 * h) * m1));
}

/** interpolate_val: the curve at xval, from interpolate_set's coefficients.
 *  The monotone Hermite evaluates as Catmull-Rom does, with its own tangents. */
export function interpolateVal(x: readonly number[], xval: number, y: readonly number[], coeffs: readonly number[], type: number): number {
  return type === CUBIC_SPLINE ? splineCubicVal(x, xval, y, coeffs) : catmullRomVal(x, xval, y, coeffs);
}
