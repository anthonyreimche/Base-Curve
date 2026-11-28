import { describe, expect, it } from "vitest";
import { HOVER_REACH, HOVER_STEP, correctionPercent, formatCorrection, hoverAdjust, nearestHoverNode } from "../src/panel/hover-model";
import { curveValue } from "../src/panel/graph-model";
import type { Node } from "../src/panel/nodes";

const five: Node[] = [[0, 0], [0.1, 0.2], [0.5, 0.6], [0.9, 0.95], [1, 1]];
const rising = (nodes: readonly Node[]) => nodes.every((n, k) => k === 0 || n[0] > nodes[k - 1][0]);

describe("the nearest hover node", () => {
  it("is the nearest by abscissa, anchors skipped", () => {
    expect(nearestHoverNode(five, 0.12, 0)).toEqual({ index: 1, distance: expect.closeTo(0.02, 9) });
    expect(nearestHoverNode(five, 0.0, 0).index).toBe(1);
    expect(nearestHoverNode(five, 1.0, 0).index).toBe(3);
  });

  it("has none where every node is an anchor", () => {
    expect(nearestHoverNode([[0, 0], [1, 1]], 0.5, 0)).toEqual({ index: -1, distance: 1 });
  });

  it("measures in log-x with the graph's scale", () => {
    const nodes: Node[] = [[0, 0], [0.02, 0.1], [0.5, 0.5], [1, 1]];
    expect(nearestHoverNode(nodes, 0.2, 0).index).toBe(1);
    expect(nearestHoverNode(nodes, 0.2, 40).index).toBe(2);
  });
});

describe("a wheel notch over the image", () => {
  it("is 0.004 in y", () => {
    expect(HOVER_STEP).toBeCloseTo(0.004, 12);
  });

  it("moves the nearest node's y, held to 0..1, and leaves x alone", () => {
    const e = hoverAdjust(five, 0, 0.12, HOVER_STEP, 0)!;
    expect(e.selected).toBe(1);
    expect(e.nodes[1]).toEqual([0.1, expect.closeTo(0.204, 12)]);
    expect(e.nodes).toHaveLength(5);
    expect(hoverAdjust(five, 0, 0.12, 5, 0)!.nodes[1][1]).toBe(1);
    expect(hoverAdjust(five, 0, 0.12, -5, 0)!.nodes[1][1]).toBe(0);
  });

  it("adds a node when none is within 1/16, at the curve's value so nothing jumps, then moves it", () => {
    expect(HOVER_REACH).toBe(0.0625);
    const before = curveValue(five, 0, 0.3);
    const e = hoverAdjust(five, 0, 0.3, HOVER_STEP, 0)!;
    expect(e.nodes).toHaveLength(6);
    expect(e.selected).toBe(2);
    expect(e.nodes[2][0]).toBeCloseTo(0.3, 12);
    expect(e.nodes[2][1]).toBeCloseTo(before + HOVER_STEP, 9);
    expect(rising(e.nodes)).toBe(true);
  });

  it("keeps a new node off the anchors", () => {
    const sparse: Node[] = [[0, 0], [1, 1]];
    const a = hoverAdjust(sparse, 0, 0, HOVER_STEP, 0)!;
    expect(a.nodes[1][0]).toBeCloseTo(1e-3, 12);
    const b = hoverAdjust(sparse, 0, 1, HOVER_STEP, 0)!;
    expect(b.nodes[1][0]).toBeCloseTo(1 - 1e-3, 12);
    expect(rising(a.nodes) && rising(b.nodes)).toBe(true);
  });

  it("adds nothing at 20 nodes with none in reach", () => {
    const full: Node[] = [[0, 0], ...Array.from({ length: 18 }, (_, k): Node => [0.02 + k * 0.001, 0.02 + k * 0.001]), [1, 1]];
    expect(full).toHaveLength(20);
    expect(hoverAdjust(full, 0, 0.7, HOVER_STEP, 0)).toBeNull();
  });
});

describe("the correction cursor's text", () => {
  it("is the curve's change at the abscissa in percent, signed with one decimal", () => {
    const lifted: Node[] = [[0, 0], [0.5, 0.6], [1, 1]];
    expect(correctionPercent(lifted, 0, 0.5)).toBeCloseTo(10, 1);
    expect(formatCorrection(10.04)).toBe("+10.0%");
    expect(formatCorrection(-3.26)).toBe("-3.3%");
    expect(formatCorrection(0)).toBe("+0.0%");
  });
});
