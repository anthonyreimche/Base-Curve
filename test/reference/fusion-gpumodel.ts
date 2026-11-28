// The fusion prepass as the GPU runs it, in TypeScript, texel by texel: the
// two ping-pong banks, each draw's region (layout.ts fusionSchedule), every
// read through the previous draw's bank or fetchInput, and the targets'
// storage. The arithmetic is dform.ts's kernels, so with float32 storage the
// result must be the D-form twin exactly; glsl.ts is the same per draw.
//
// Each texel carries the name of the block that wrote it; a read names the
// block it expects, so an address or bank slip, or a region that clobbered a
// live block, shows as a violation. Fetches are counted per fragment, the
// host's own fetchPrev4 of the fragment's texel included.

import type { Vec3 } from "../../src/colour/mat3";
import { applyCurve } from "../../src/curve/apply";
import { SLOTS, assembleSlot, expandAt, exposed, finalPixel, reduceAt, weight0, type FusionSettings } from "../../src/fusion/dform";
import { STEP, atlasFits, fusionSchedule, levelSize, levelStart } from "../../src/fusion/layout";

const f = Math.fround;

export type Storage = "float" | "half" | "unorm8";

const u32 = new Uint32Array(1);
const asFloat = new Float32Array(u32.buffer);

/** The half float glsl.ts's bfHalf picks (LC's lcHalf): 11 significant
 *  bits, nearest, ties away from zero; below half's normal range, steps of 2^-24. */
export function half(v: number): number {
  const x = f(v);
  if (Math.abs(x) < 2 ** -14) return Math.floor(x * 2 ** 24 + 0.5) * 2 ** -24;
  asFloat[0] = x;
  u32[0] = ((u32[0] + 0x1000) & 0xffffe000) >>> 0;
  return asFloat[0];
}

const HALF_MAX = 65504;

function stored(v: number, storage: Storage): number {
  if (storage === "float") return f(v);
  if (storage === "unorm8") return Math.round(Math.min(1, Math.max(0, v)) * 255) / 255;
  return half(Math.min(HALF_MAX, Math.max(-HALF_MAX, v)));
}

export interface AtlasRun {
  /** The result target's rgb: the fused colour, or the unfused curve on a fallback. */
  readonly fused: Float32Array;
  /** Per draw, the most texels any of its fragments read. */
  readonly fetches: number[];
  readonly violations: string[];
  /** The final draw found no sentinel above 1, or a frame too small for the atlas. */
  readonly fellBack: boolean;
}

export function runAtlas(input: Float32Array, width: number, height: number, s: FusionSettings, levels: number, storage: Storage): AtlasRun {
  const W = width;
  const npix = width * height;
  const E = s.exposures;
  const banks = [new Float32Array(4 * npix), new Float32Array(4 * npix)];
  const tags: string[][] = [new Array<string>(npix).fill("none"), new Array<string>(npix).fill("none")];
  const violations: string[] = [];
  const fetches: number[] = [];
  const fused = new Float32Array(3 * npix);
  const fits = atlasFits(width, height, levels);
  let fellBack = false;

  const exposedCache = Array.from({ length: SLOTS }, () => new Map<number, Vec3>());
  let count = 0;
  let prev = 1;
  let drawIndex = 0;

  const fetchInput = (x: number, y: number): Vec3 => {
    count++;
    const o = 4 * (y * W + x);
    return [input[o], input[o + 1], input[o + 2]];
  };
  const exposedAt = (x: number, y: number, e: number): Vec3 => {
    const rgb = fetchInput(x, y);
    const key = y * W + x;
    let v = exposedCache[e].get(key);
    if (!v) {
      v = exposed(s, rgb, e);
      exposedCache[e].set(key, v);
    }
    return v;
  };
  const fetchPrev = (x: number, y: number, block: string): Float32Array => {
    count++;
    const n = y * W + x;
    if (x < 0 || x >= W || y < 0 || y >= height) violations.push(`draw ${drawIndex} reads (${x}, ${y}) off the frame for ${block}`);
    else if (tags[prev][n] !== block) violations.push(`draw ${drawIndex} reads ${block} at (${x}, ${y}) of bank ${prev}, which holds ${tags[prev][n]}`);
    return banks[prev].subarray(4 * n, 4 * n + 4);
  };
  /** Slot e of position (x, y) of a block starting at row `start` of a level `levelWidth` wide. */
  const slot = (start: number, levelWidth: number, x: number, y: number, e: number, block: string): Float32Array => {
    const n = 3 * (y * levelWidth + x) + e;
    return fetchPrev(n % W, start + Math.floor(n / W), block);
  };
  const zero = [0, 0, 0, 0];

  for (const d of fusionSchedule(width, height, levels)) {
    drawIndex = d.index;
    const bank = d.bank;
    prev = 1 - bank;
    const [y0, y1] = d.whole ? [0, height] : d.rows!;
    let most = 0;
    const [lw, lh] = levelSize(width, height, d.level);
    const startRow = d.step === STEP.assemble ? levelStart(width, height, d.level + 1) : levelStart(width, height, d.level);
    const blockTexels = 3 * lw * lh;

    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < W; x++) {
        count = 1;
        const n = y * W + x;
        // the host's fetchPrev4 of the fragment's own texel: c, and what a draw that writes nothing new keeps
        let value: ArrayLike<number> = banks[prev].subarray(4 * n, 4 * n + 4);
        let tag = tags[prev][n];

        if (d.step === STEP.final) {
          const sentinel = banks[prev][0];
          count++;
          if (fits && tags[prev][0] !== "sentinel") violations.push(`draw ${d.index} finds ${tags[prev][0]} where the sentinel belongs`);
          const rgb = fetchInput(x, y);
          if (!(fits && sentinel > 1.25)) {
            fellBack = true;
            value = [...applyCurve(rgb, 1, s.curve, s.preserve, s.profile), 1];
          } else {
            const [w1] = levelSize(width, height, 1);
            const l1Start = levelStart(width, height, 2);
            const c0 = Array.from({ length: E }, (_, e) => exposed(s, rgb, e));
            const l1 = Array.from({ length: SLOTS }, (_, e) => expandAt((cx, cy) => slot(l1Start, w1, cx, cy, e, "L1"), x, y, width, height, 4));
            value = [...finalPixel(c0, l1, E), 1];
          }
          for (let c = 0; c < 3; c++) fused[3 * n + c] = stored(value[c], storage);
          most = Math.max(most, count);
          continue;
        }

        if (d.step === STEP.w0) {
          tag = y === 0 ? "sentinel" : "W0";
          if (y === 0) value = [1.5, 1.5, 1.5, 1.5];
          else {
            const t = (y - 1) * W + x;
            const [w1] = levelSize(width, height, 1);
            const g1Start = levelStart(width, height, 1);
            const v = [0, 0, 0, 0];
            for (let k = 0; k < 4; k++) {
              const m = 4 * t + k;
              if (m >= 3 * npix) continue;
              const pix = Math.floor(m / 3);
              const e = m - 3 * pix;
              if (e >= E) continue;
              const px = pix % W;
              const py = Math.floor(pix / W);
              v[k] = weight0(exposedAt(px, py, e), expandAt((cx, cy) => slot(g1Start, w1, cx, cy, e, "G1"), px, py, width, height, 3));
            }
            value = v;
          }
        } else if (d.step !== STEP.idle) {
          const rel = (y - startRow) * W + x;
          if (rel >= 0 && rel < blockTexels) {
            const p = Math.floor(rel / 3);
            const e = rel - 3 * p;
            const ax = p % lw;
            const ay = Math.floor(p / lw);
            if (d.step === STEP.g1) {
              tag = "G1";
              value = e < E ? [...reduceAt((qx, qy) => exposedAt(qx, qy, e), ax, ay, width, height, 3), 0] : zero;
            } else if (d.step === STEP.w1) {
              tag = "A1";
              if (e < E) {
                const g = reduceAt((qx, qy) => exposedAt(qx, qy, e), ax, ay, width, height, 3);
                const w = reduceAt((qx, qy) => {
                  const m = 3 * (qy * W + qx) + e;
                  const t = m >> 2;
                  return [fetchPrev(t % W, 1 + Math.floor(t / W), "W0")[m & 3]];
                }, ax, ay, width, height, 1);
                value = [...g, w[0]];
              } else value = zero;
            } else if (d.step === STEP.build) {
              tag = `A${d.level}`;
              const [fw, fh] = levelSize(width, height, d.level - 1);
              const below = levelStart(width, height, d.level - 1);
              value = e < E ? reduceAt((qx, qy) => slot(below, fw, qx, qy, e, `A${d.level - 1}`), ax, ay, fw, fh, 4) : zero;
            } else {
              const k = d.level;
              tag = k === 1 ? "L1" : `D${k}`;
              const own = levelStart(width, height, k);
              const [cw] = levelSize(width, height, k + 1);
              const dStart = levelStart(width, height, k + 2);
              const top = k === levels - 1;
              const slots = Array.from({ length: SLOTS }, (_, q) => (q < E ? slot(own, lw, ax, ay, q, `A${k}`) : zero));
              const expanded = Array.from({ length: SLOTS }, (_, q) =>
                !top && q < E ? expandAt((cx, cy) => slot(dStart, cw, cx, cy, q, `D${k + 1}`), ax, ay, lw, lh, 4) : null,
              );
              value = assembleSlot(slots, expanded, E, e, k === 1);
            }
          }
        }
        const out = banks[bank];
        // storing is idempotent, so a texel passed through unchanged keeps its value
        for (let c = 0; c < 4; c++) out[4 * n + c] = stored(value[c], storage);
        tags[bank][n] = tag;
        most = Math.max(most, count);
      }
    }
    fetches.push(most);
  }
  return { fused, fetches, violations, fellBack };
}
