// The atlas schedule, checked mechanically at block level for every level
// count a size allows: which bank each draw writes, which rows its region
// covers, and that every block a draw reads is still in the bank it reads,
// untouched since its writer. Two-bank reading (core contributions.md,
// "region"): draw t writes target t mod 2 and reads the other; a texel
// outside a draw's region keeps what its own target held. The texel-level
// simulation (fusion-atlas.test.ts) repeats this per texel at small sizes.

import { describe, expect, it } from "vitest";
import {
  FUSION_DRAWS,
  MAX_LEVELS,
  STEP,
  atlasFits,
  atlasRows,
  fusionLevels,
  fusionRad,
  fusionSchedule,
  levelSize,
  levelStart,
  rowsFor,
  w0Rows,
  type Draw,
} from "../src/fusion/layout";

const SIZES: [number, number][] = [
  [8, 8],
  [64, 48],
  [257, 257],
  [300, 200],
  [480, 400],
  [4096, 2731],
  [8192, 5464],
];

/** Every level count from 2 up to what the frame allows at rad = its width. */
const levelCounts = (w: number, h: number): number[] => {
  const most = fusionLevels(w, h, w);
  return Array.from({ length: most - 1 }, (_, i) => i + 2);
};

interface Block {
  name: string;
  rows: [number, number];
  writer: number;
}

/** What a draw writes and reads, by block name: the schedule in words. */
function blocksOf(d: Draw, levels: number, w: number, h: number): { writes: Block[]; reads: string[] } {
  const rows = (k: number, startLevel: number): [number, number] => {
    const [lw, lh] = levelSize(w, h, k);
    const s = levelStart(w, h, startLevel);
    return [s, s + rowsFor(3 * lw * lh, w)];
  };
  switch (d.step) {
    case STEP.g1:
      return { writes: [{ name: "G1", rows: rows(1, 1), writer: d.index }], reads: [] };
    case STEP.w0:
      return {
        writes: [
          { name: "sentinel", rows: [0, 1], writer: d.index },
          { name: "W0", rows: [1, w0Rows(w, h)], writer: d.index },
        ],
        reads: ["G1"],
      };
    case STEP.w1:
      return { writes: [{ name: "A1", rows: rows(1, 1), writer: d.index }], reads: ["W0"] };
    case STEP.build:
      return { writes: [{ name: `A${d.level}`, rows: rows(d.level, d.level), writer: d.index }], reads: [`A${d.level - 1}`] };
    case STEP.assemble: {
      const name = d.level === 1 ? "L1" : `D${d.level}`;
      const reads = d.level === levels - 1 ? [`A${d.level}`] : [`A${d.level}`, `D${d.level + 1}`];
      return { writes: [{ name, rows: rows(d.level, d.level + 1), writer: d.index }], reads };
    }
    case STEP.final:
      return { writes: [], reads: ["L1", "sentinel"] };
    default:
      return { writes: [], reads: [] };
  }
}

/** Replays the schedule over two banks of blocks; returns every broken read or region. */
function replay(w: number, h: number, levels: number): string[] {
  const problems: string[] = [];
  const banks: Block[][] = [[], []];
  const overlaps = (a: readonly [number, number], b: readonly [number, number]) => a[0] < b[1] && b[0] < a[1] && a[0] < a[1] && b[0] < b[1];
  for (const d of fusionSchedule(w, h, levels)) {
    const { writes, reads } = blocksOf(d, levels, w, h);
    const readBank = banks[1 - d.bank];
    for (const name of reads) {
      if (!readBank.some((b) => b.name === name)) problems.push(`draw ${d.index} reads ${name}, not in bank ${1 - d.bank}`);
    }
    if (d.step === STEP.final) continue;
    const region: readonly [number, number] = d.whole ? [0, h] : d.rows!;
    // The region is exactly the rows the draw's blocks take.
    if (!d.whole && writes.length > 0) {
      const lo = Math.min(...writes.map((b) => b.rows[0]));
      const hi = Math.max(...writes.map((b) => b.rows[1]));
      if (region[0] !== lo || region[1] !== hi) problems.push(`draw ${d.index} region [${region}] vs blocks [${lo}, ${hi}]`);
    }
    if (region[1] > h) problems.push(`draw ${d.index} writes rows to ${region[1]} of ${h}`);
    banks[d.bank] = banks[d.bank].filter((b) => !overlaps(b.rows, region));
    banks[d.bank].push(...writes);
  }
  return problems;
}

describe("rad and the level count", () => {
  it("follow upstream's allocation loop, held at 2 or more", () => {
    expect(fusionLevels(64, 48, 64)).toBe(4);
    expect(fusionLevels(300, 200, 256)).toBe(7);
    expect(fusionLevels(300, 200, 26)).toBe(5);
    expect(fusionLevels(480, 400, 256)).toBe(8);
    expect(fusionLevels(480, 400, 128)).toBe(8);
    expect(fusionLevels(480, 400, 127)).toBe(7);
    expect(fusionLevels(64, 48, 3)).toBe(2);
    expect(fusionLevels(64, 48, 1)).toBe(2);
    expect(fusionLevels(8, 8, 8)).toBe(2);
    expect(fusionLevels(6, 6, 6)).toBe(2);
  });

  // rad = min(W, ceil(256 · max(W, H) / max(source))): the pass's share of the
  // source, so the depth follows the pass's resolution (design §11 A7).
  it("takes rad from the pass's resolution against the source's", () => {
    expect(fusionRad(4096, 2731, 6000, 4000)).toBe(175);
    expect(fusionRad(300, 200, 300, 200)).toBe(256);
    expect(fusionRad(64, 48, 64, 48)).toBe(64);
    expect(fusionRad(640, 427, 6000, 4000)).toBe(28);
    expect(fusionLevels(640, 427, fusionRad(640, 427, 6000, 4000))).toBe(5);
    expect(fusionLevels(4096, 2731, fusionRad(4096, 2731, 6000, 4000))).toBe(8);
    expect(fusionRad(64, 48, 0, 0)).toBe(64);
  });
});

describe("the dual-bank atlas", () => {
  for (const [w, h] of SIZES) {
    describe(`${w} × ${h}`, () => {
      for (const levels of levelCounts(w, h)) {
        it(`keeps every block it reads alive, L = ${levels}`, () => {
          expect(replay(w, h, levels)).toEqual([]);
        });

        it(`fits, under 100 % of either bank, L = ${levels}`, () => {
          expect(atlasFits(w, h, levels)).toBe(true);
          const [a, b] = atlasRows(w, h, levels);
          expect(Math.max(a, b) / h).toBeLessThan(1);
        });

        it(`draws 2L + 3 of its ${FUSION_DRAWS}, idle ones first, L = ${levels}`, () => {
          const steps = fusionSchedule(w, h, levels).map((d) => d.step);
          const idle = FUSION_DRAWS - (2 * levels + 3);
          expect(steps.slice(0, idle + 2).every((s) => s === STEP.idle)).toBe(true);
          expect(steps.slice(idle + 2).every((s) => s !== STEP.idle)).toBe(true);
          expect(steps[FUSION_DRAWS - 1]).toBe(STEP.final);
          expect(steps.filter((s) => s === STEP.build)).toHaveLength(levels - 2);
          expect(steps.filter((s) => s === STEP.assemble)).toHaveLength(levels - 1);
        });
      }
    });
  }

  it("never uses more than 19 draws", () => {
    expect(FUSION_DRAWS).toBe(2 * MAX_LEVELS + 3);
    expect(FUSION_DRAWS).toBe(19);
  });

  // The review's figures (§1.4) for the largest bank at 257², 4096 and 8192 px.
  it("fills its fuller bank to about 94-96 % at eight levels", () => {
    for (const [w, h] of [[257, 257], [4096, 2731], [8192, 5464]] as const) {
      const fill = Math.max(...atlasRows(w, h, fusionLevels(w, h, w))) / h;
      expect(fill).toBeGreaterThan(0.9);
      expect(fill).toBeLessThan(0.97);
    }
  });

  it("refuses a frame too small for it, which then falls back", () => {
    expect(atlasFits(3, 3, 2)).toBe(false);
    expect(atlasFits(2, 2, 2)).toBe(false);
    expect(atlasFits(4, 4, 2)).toBe(true);
    expect(fusionSchedule(3, 3, 2).filter((d) => !d.whole).every((d) => d.rows![0] === d.rows![1])).toBe(true);
  });
});
