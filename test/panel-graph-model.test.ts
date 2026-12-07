import { describe, expect, it } from "vitest";
import { NODE_GAP, curveValue, insertNode, middleNode, readout, setNode, toLin, toLog } from "../src/panel/graph-model";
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
});

describe("the node sliders", () => {
  it("set a slider's value between the neighbours' x ± 1e-3", () => {
    expect(setNode(three, 1, "x", 2).nodes[1][0]).toBeCloseTo(1 - NODE_GAP, 12);
    expect(setNode(three, 1, "x", -1).nodes[1][0]).toBeCloseTo(NODE_GAP, 12);
    expect(setNode(three, 1, "x", 0.4).nodes[1]).toEqual([0.4, 0.5]);
    expect(setNode(three, 1, "y", 1.5).nodes[1]).toEqual([0.5, 1]);
    expect(setNode(three, 0, "x", -3).nodes[0][0]).toBe(0);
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

describe("the pipe's curve", () => {
  it("stays flat past the last node and then extrapolates from 1, as the pipe renders", () => {
    const shy: Node[] = [[0, 0], [0.5, 0.5], [0.8, 0.9]];
    expect(curveValue(shy, 0, 0.9)).toBeCloseTo(0.9, 3);
    expect(curveValue(shy, 0, 0.95)).toBeCloseTo(curveValue(shy, 0, 0.9), 6);
  });

  it("gives the curve's value for a hover node", () => {
    expect(curveValue(three, 0, 0.25)).toBeCloseTo(0.25, 3);
  });
});
