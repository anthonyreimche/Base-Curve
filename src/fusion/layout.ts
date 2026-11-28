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
// Transcribes the pyramid allocation of process_fusion (basecurve.c
// L2245-2273), libre-dt-lab 348375e9a: rad, the level count and the level
// sizes. The rest is the GPU's own: where the pyramid lives in the prepass's
// two ping-pong targets, and which draw writes what (glsl.ts runs the same
// arithmetic per draw; test/reference/fusion-gpumodel.ts simulates it).
//
// The atlas. A linear texel index n sits at (n mod W, n div W) of the frame.
// Every block starts on a fresh row, since a region is a band of whole rows.
// Each pyramid position p = y·w_k + x of level k ≥ 1 takes three texels,
// one per exposure slot e: X(p, e) = start·W + 3p + e. Level 0 is never
// stored; the draws that need it recompute it from fetchInput.
//
//   bank 0 (even draws)            bank 1 (odd draws)
//   A1, A3, A5, A7 from row 1      row 0: the sentinel
//                                  A2, A4, A6 from row 1
//
// A_k holds (G_k,e, w_k,e). Bank 0 holds the odd levels, bank 1 the even
// ones, each level after the one two below it (start S_k). D_k, level k's
// residual G_k,e − out_k, is written where A_{k+1} would start, in the other
// bank from A_k: by then everything from there on in that bank is dead. At
// level 1 the same texels hold (G_1,e, out_1[e]), out_1 spread over the three
// slots' alpha. Level 0's weights (W0) are packed four to a texel in bank 1
// from row 1, behind the sentinel.
//
// The draws, 2L + 3 of them, after idle ones up to FUSION_DRAWS:
//   G1          bank 0: G_1,e, reduced from the curved exposures
//   W0          bank 1: the sentinel, and w_0,e = features(c_0,e) · (0.1 + |c_0,e − expand(G_1,e)|)
//   W1          bank 0: A1 = (G_1,e again, from the input; w_1,e reduced from W0)
//   B_k         A_k = 25-tap reduce of A_{k−1}, k = 2 … L−1
//   assemble k  D_k from A_k and D_{k+1}, k = L−1 (the top, no D above) … 1
//   final       whole, the result target: out_0 from the input and level 1
// Each draw reads only what the draw before it wrote, and the blocks of its
// own bank that no region has covered since they were written (two-bank
// reading: core contributions.md, "region").

export const MAX_LEVELS = 8;

/** The prepass's fixed draw count: 2·MAX_LEVELS + 3, idle draws first for fewer levels. */
export const FUSION_DRAWS = 2 * MAX_LEVELS + 3;

/** A level's size from the one below: (w − 1) / 2 + 1, as process_fusion halves. */
export const halfSize = (n: number): number => ((n - 1) >> 1) + 1;

const f = Math.fround;

/**
 * rad for the pass: upstream's MIN(wd, ceilf(256 · roi_in->scale / piece->iscale)),
 * the scale being the pass resolution relative to the decoded source, by
 * the long edges. A source the pass doesn't know (0) counts as the pass's own size.
 */
export function fusionRad(width: number, height: number, sourceWidth: number, sourceHeight: number): number {
  const source = Math.max(sourceWidth, sourceHeight);
  const longest = Math.max(width, height);
  const scaled = source > 0 ? Math.ceil(f(f(256 * longest) / source)) : 256;
  return Math.min(width, scaled);
}

/**
 * num_levels as the allocation loop leaves it: at most eight, stopping once
 * the step passes rad or the next level would be under 4 px. Held at 2 or
 * more: upstream reduces into a level 1 it never allocated when it stops at
 * one (frames under 8 px), and the GPU's schedule needs a level 1.
 */
export function fusionLevels(width: number, height: number, rad: number): number {
  let levels = MAX_LEVELS;
  let w = width;
  let h = height;
  let step = 1;
  for (let k = 0; k < MAX_LEVELS; k++) {
    w = halfSize(w);
    h = halfSize(h);
    step *= 2;
    if (step > rad || w < 4 || h < 4) {
      levels = k + 1;
      break;
    }
  }
  return Math.max(levels, 2);
}

export function levelSize(width: number, height: number, k: number): [number, number] {
  let w = width;
  let h = height;
  for (let m = 0; m < k; m++) {
    w = halfSize(w);
    h = halfSize(h);
  }
  return [w, h];
}

export const rowsFor = (texels: number, width: number): number => Math.ceil(texels / width);

/** S_k: the first row of level k's block in its bank (k ≥ 1), and the rows that block takes. */
export function levelStart(width: number, height: number, k: number): number {
  const next = [1, 1];
  let start = 1;
  for (let m = 1; m <= k; m++) {
    const [w, h] = levelSize(width, height, m);
    start = next[m & 1];
    next[m & 1] += rowsFor(3 * w * h, width);
  }
  return start;
}

/** W0's rows in bank 1: the sentinel row and level 0's weights, four to a texel. */
export const w0Rows = (width: number, height: number): number => 1 + rowsFor(Math.ceil((3 * width * height) / 4), width);

export const STEP = { idle: 0, g1: 1, w0: 2, w1: 3, build: 4, assemble: 5, final: 6 } as const;
export type Step = (typeof STEP)[keyof typeof STEP];

export interface Draw {
  /** uPassIndex. */
  readonly index: number;
  readonly step: Step;
  /** The level the draw writes (assemble: the level of the D it writes). */
  readonly level: number;
  /** The ping-pong target it writes: index mod 2. The final draw writes the result. */
  readonly bank: 0 | 1;
  /** The rows [y0, y1) its region gives; null for a whole draw. */
  readonly rows: readonly [number, number] | null;
  /** Drawn whole whatever the region says: the first two and the last (core's rule). */
  readonly whole: boolean;
}

/** Which step draw `index` runs, for a frame of `levels` levels. */
export function stepOf(index: number, levels: number): { step: Step; level: number } {
  const t = index - (FUSION_DRAWS - (2 * levels + 3));
  if (t < 2) return { step: STEP.idle, level: 0 };
  if (t === 2) return { step: STEP.g1, level: 1 };
  if (t === 3) return { step: STEP.w0, level: 0 };
  if (t === 4) return { step: STEP.w1, level: 1 };
  if (t <= levels + 2) return { step: STEP.build, level: t - 3 };
  if (t <= 2 * levels + 1) return { step: STEP.assemble, level: 2 * levels + 2 - t };
  return { step: STEP.final, level: 0 };
}

/** The rows a step's region gives (null: whole; [0, 0]: none). */
export function regionRows(width: number, height: number, levels: number, step: Step, level: number): readonly [number, number] | null {
  if (step === STEP.final) return null;
  if (step === STEP.idle || !atlasFits(width, height, levels)) return [0, 0];
  if (step === STEP.w0) return [0, w0Rows(width, height)];
  const [w, h] = levelSize(width, height, level);
  const rows = rowsFor(3 * w * h, width);
  const start = levelStart(width, height, step === STEP.assemble ? level + 1 : level);
  return [start, start + rows];
}

export function fusionSchedule(width: number, height: number, levels: number): Draw[] {
  return Array.from({ length: FUSION_DRAWS }, (_, index): Draw => {
    const { step, level } = stepOf(index, levels);
    const whole = index < 2 || index === FUSION_DRAWS - 1;
    return { index, step, level, bank: (index & 1) as 0 | 1, rows: whole ? null : regionRows(width, height, levels, step, level), whole };
  });
}

/** The rows each bank's blocks reach, for `levels` levels. */
export function atlasRows(width: number, height: number, levels: number): [number, number] {
  const used: [number, number] = [0, w0Rows(width, height)];
  for (let k = 1; k < levels; k++) {
    const [w, h] = levelSize(width, height, k);
    const rows = rowsFor(3 * w * h, width);
    // A_k in bank (k + 1) mod 2; D_k at S_{k+1}, in the other.
    const a = (k + 1) & 1;
    used[a] = Math.max(used[a], levelStart(width, height, k) + rows);
    used[1 - a] = Math.max(used[1 - a], levelStart(width, height, k + 1) + rows);
  }
  return used;
}

/** Whether the atlas fits the frame; when it doesn't, the final draw falls back to the unfused curve. */
export function atlasFits(width: number, height: number, levels: number): boolean {
  const [a, b] = atlasRows(width, height, levels);
  return Math.max(a, b) <= height;
}
