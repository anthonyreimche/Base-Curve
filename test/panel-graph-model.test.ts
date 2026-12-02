import { describe, expect, it } from "vitest";
import {
  ADD_MIN_GAP,
  NODE_GAP,
  addOnCurve,
  curveSamples,
  curveValue,
  dragNode,
  dragStep,
  insertNode,
  middleNode,
  nearestNode,
  nodePlot,
  nudgeNode,
  plotPoint,
  plotPosition,
  plotRect,
  readout,
  removeNode,
  setNode,
  speedMultiplier,
  toLin,
  toLog,
} from "../src/panel/graph-model";
import { IDENTITY_NODES, type Node } from "../src/panel/nodes";

const three: Node[] = [[0, 0], [0.5, 0.5], [1, 1]];
const strictlyRising = (nodes: readonly Node[]) => nodes.every((n, k) => k === 0 || n[0] > nodes[k - 1][0]);

describe("the log scale", () => {
  it("is the identity at 0, and maps 0 to 0 and 1 to 1 at any base", () => {
    expect(toLog(0.3, 0)).toBe(0.3);
    expect(toLin(0.3, 0)).toBe(0.3);
    for (const base of [0.5, 1, 4, 10, 40]) {
      expect(toLog(0, base)).toBeCloseTo(0, 12);
      expect(toLog(1, base)).toBeCloseTo(1, 12);
    }
  });

  it("round-trips: toLin is the true inverse of toLog at every base, the 0 to 1 range included", () => {
    for (const base of [0, 0.5, 1, 2.5, 10, 40]) {
      for (let i = 0; i <= 20; i++) {
        const x = i / 20;
        expect(toLin(toLog(x, base), base), `base ${base} x ${x}`).toBeCloseTo(x, 10);
        expect(toLog(toLin(x, base), base), `base ${base} x ${x}`).toBeCloseTo(x, 10);
      }
    }
  });

  it("raises the shadows: a quarter sits above a quarter of the axis", () => {
    expect(toLog(0.25, 10)).toBeGreaterThan(0.25);
  });
});

describe("the plot", () => {
  const r = plotRect(200, 200);

  it("turns a pointer into a position with y up, and back", () => {
    const p = plotPosition(r.x + 0.25 * r.w, r.y + 0.25 * r.h, r);
    expect(p.mx).toBeCloseTo(0.25, 12);
    expect(p.my).toBeCloseTo(0.75, 12);
    const back = plotPoint(0.25, 0.75, r);
    expect(back.x).toBeCloseTo(r.x + 0.25 * r.w, 9);
    expect(back.y).toBeCloseTo(r.y + 0.25 * r.h, 9);
  });

  it("puts a node at its log position on both axes", () => {
    expect(nodePlot([0.5, 0.25], 0)).toEqual({ gx: 0.5, gy: 0.25 });
    expect(nodePlot([0.25, 0.25], 10).gx).toBeGreaterThan(0.25);
  });
});

describe("hovering a node", () => {
  it("picks the nearest node within 0.04 of the plot, and none farther", () => {
    expect(nearestNode(three, 0.52, 0.5, 0)).toBe(1);
    expect(nearestNode(three, 0.55, 0.5, 0)).toBe(-1);
    expect(nearestNode(three, 0.02, 0.03, 0)).toBe(0);
    expect(nearestNode(three, 0.98, 0.99, 0)).toBe(2);
  });

  it("measures on the log axes", () => {
    const g = nodePlot([0.1, 0.1], 20);
    expect(nearestNode([[0, 0], [0.1, 0.1], [1, 1]], g.gx, g.gy, 20)).toBe(1);
    expect(nearestNode([[0, 0], [0.1, 0.1], [1, 1]], 0.1, 0.1, 20)).toBe(-1);
  });
});

describe("adding a node", () => {
  it("puts it in order and selects it", () => {
    const e = insertNode(three, 0.3, 0.4)!;
    expect(e.nodes).toEqual([[0, 0], [0.3, 0.4], [0.5, 0.5], [1, 1]]);
    expect(e.selected).toBe(1);
  });

  it("holds it a gap from its neighbours in x so x stays strictly increasing", () => {
    const e = insertNode(three, 0.5, 0.2)!;
    expect(strictlyRising(e.nodes)).toBe(true);
    const near = insertNode(three, 0.5 + NODE_GAP / 10, 0.2)!;
    expect(strictlyRising(near.nodes)).toBe(true);
    const edge = insertNode(three, 0, 0.1)!;
    expect(edge.nodes[1][0]).toBeCloseTo(NODE_GAP, 12);
    expect(strictlyRising(edge.nodes)).toBe(true);
  });

  it("refuses with no room, and at 20 nodes", () => {
    const tight: Node[] = [[0, 0], [NODE_GAP * 1.5, 0.1], [1, 1]];
    expect(insertNode(tight, NODE_GAP * 0.75, 0.05)).toBeNull();
    const full: Node[] = Array.from({ length: 20 }, (_, k): Node => [k / 19, k / 19]);
    expect(insertNode(full, 0.0123, 0.5)).toBeNull();
  });

  it("Ctrl+click adds on the curve, and refuses within 0.025 of a neighbour in x", () => {
    expect(addOnCurve(three, 0.3, 0.3)!.nodes).toHaveLength(4);
    expect(addOnCurve(three, 0.5 + ADD_MIN_GAP * 0.9, 0.5)).toBeNull();
    expect(addOnCurve(three, 0.5 - ADD_MIN_GAP * 0.9, 0.5)).toBeNull();
    expect(addOnCurve(three, 0.5 + ADD_MIN_GAP * 1.1, 0.5)).not.toBeNull();
    expect(addOnCurve(three, 0.01, 0.01)).toBeNull();
  });
});

describe("dragging a node", () => {
  it("moves it, held to the plot", () => {
    expect(dragNode(three, 1, 0.1, -0.2).nodes[1]).toEqual([0.6, 0.3]);
    const out = dragNode(three, 1, 0.1, 2);
    expect(out.nodes[1][1]).toBe(1);
  });

  it("deletes a middle node dragged past a neighbour and locks the selection", () => {
    const e = dragNode(three, 1, 0.6, 0);
    expect(e.nodes).toEqual([[0, 0], [1, 1]]);
    expect(e.selected).toBe(-2);
    const left = dragNode(three, 1, -0.5, 0);
    expect(left.nodes).toHaveLength(2);
  });

  it("stops an end node short of its neighbour instead of deleting it", () => {
    const first = dragNode(three, 0, 0.9, 0.2);
    expect(first.nodes).toHaveLength(3);
    expect(first.nodes[0][0]).toBeCloseTo(0.5 - NODE_GAP, 12);
    expect(first.nodes[0][1]).toBeCloseTo(0.2, 12);
    const last = dragNode(three, 2, -0.9, 0);
    expect(last.nodes[2][0]).toBeCloseTo(0.5 + NODE_GAP, 12);
    expect(strictlyRising(last.nodes)).toBe(true);
  });

  it("follows the pointer through the log axes: a step in the plot moves the node as far on its axes", () => {
    for (const base of [0, 10, 40]) {
      const n: Node = [0.2, 0.3];
      const g = nodePlot(n, base);
      const { dx, dy } = dragStep(n, { mx: g.gx, my: g.gy }, { mx: g.gx + 0.1, my: g.gy - 0.05 }, base);
      const moved = nodePlot([n[0] + dx, n[1] + dy], base);
      expect(moved.gx, `base ${base}`).toBeCloseTo(g.gx + 0.1, 9);
      expect(moved.gy, `base ${base}`).toBeCloseTo(g.gy - 0.05, 9);
    }
  });
});

describe("keys, wheel and sliders", () => {
  it("nudge a node between its neighbours, never deleting it", () => {
    const e = nudgeNode(three, 1, 0.001, 0.001);
    expect(e.nodes[1]).toEqual([0.501, 0.501]);
    const far = nudgeNode(three, 1, 0.6, 0);
    expect(far.nodes).toHaveLength(3);
    expect(far.nodes[1][0]).toBeCloseTo(1 - NODE_GAP, 12);
    expect(nudgeNode(three, 1, -0.6, 0).nodes[1][0]).toBeCloseTo(NODE_GAP, 12);
    expect(nudgeNode(three, 1, 0, 2).nodes[1][1]).toBe(1);
  });

  it("let an end node reach the plot's edge", () => {
    expect(nudgeNode(three, 2, 0.5, 0).nodes[2][0]).toBe(1);
    expect(nudgeNode(three, 0, -0.5, 0).nodes[0][0]).toBe(0);
  });

  it("scale by Shift (x10) and Ctrl (x0.1)", () => {
    expect(speedMultiplier({ shiftKey: false, ctrlKey: false })).toBe(1);
    expect(speedMultiplier({ shiftKey: true, ctrlKey: false })).toBe(10);
    expect(speedMultiplier({ shiftKey: false, ctrlKey: true })).toBeCloseTo(0.1, 12);
  });

  it("set a slider's value between the neighbours' x ± 1e-3", () => {
    expect(setNode(three, 1, "x", 2).nodes[1][0]).toBeCloseTo(1 - NODE_GAP, 12);
    expect(setNode(three, 1, "x", -1).nodes[1][0]).toBeCloseTo(NODE_GAP, 12);
    expect(setNode(three, 1, "x", 0.4).nodes[1]).toEqual([0.4, 0.5]);
    expect(setNode(three, 1, "y", 1.5).nodes[1]).toEqual([0.5, 1]);
    expect(setNode(three, 0, "x", -3).nodes[0][0]).toBe(0);
  });
});

describe("deleting a node", () => {
  it("right-click on a middle node deletes it", () => {
    const e = removeNode(three, 1);
    expect(e.nodes).toEqual([[0, 0], [1, 1]]);
    expect(e.selected).toBe(-2);
  });

  it("resets an end node to its corner, x and y", () => {
    const moved: Node[] = [[0.2, 0.1], [0.5, 0.5], [0.8, 0.9]];
    expect(removeNode(moved, 0).nodes[0]).toEqual([0, 0]);
    expect(removeNode(moved, 2).nodes[2]).toEqual([1, 1]);
    expect(removeNode(moved, 0).nodes).toHaveLength(3);
  });
});

describe("resetting", () => {
  it("selects the middle node of the curve it leaves", () => {
    expect(middleNode(IDENTITY_NODES.length)).toBe(1);
    expect(middleNode(8)).toBe(4);
    expect(middleNode(7)).toBe(3);
  });
});

describe("the readout", () => {
  it("is x, y and the difference in percent", () => {
    expect(readout([0.5, 0.75])).toBe("50.0 / 75.0 (+25.0)");
    expect(readout([0.8, 0.5])).toBe("80.0 / 50.0 (-30.0)");
    expect(readout([0.4345, 0.7717])).toBe("43.5 / 77.2 (+33.7)");
  });
});

describe("drawing the pipe's curve", () => {
  it("is the table's own value, 256 samples from 0 to 1", () => {
    const s = curveSamples(three, 0);
    expect(s).toHaveLength(256);
    expect(s[0]).toEqual([0, 0]);
    expect(s[255][0]).toBe(1);
    expect(s[128][1]).toBeCloseTo(128 / 255, 3);
    for (const [, y] of s) expect(y).toBeGreaterThanOrEqual(0);
  });

  it("stays flat past the last node and then extrapolates from 1, as the pipe renders", () => {
    const shy: Node[] = [[0, 0], [0.5, 0.5], [0.8, 0.9]];
    expect(curveValue(shy, 0, 0.9)).toBeCloseTo(0.9, 3);
    expect(curveValue(shy, 0, 0.95)).toBeCloseTo(curveValue(shy, 0, 0.9), 6);
  });

  it("gives the curve's value for a hover node", () => {
    expect(curveValue(three, 0, 0.25)).toBeCloseTo(0.25, 3);
  });
});
