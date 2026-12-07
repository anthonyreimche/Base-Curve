// @vitest-environment jsdom
// The curve graph, on core's NodeCurveEditor: what it hands the editor (the
// pipe's curve, the log axes of Graph scale, upstream's editing rules, the
// selection the panel shares, the readout and the marker lines), and what each
// edit the editor reports writes: only the node fields it changes, as the
// hand-drawn graph wrote them, under upstream's history labels.

import { act, cleanup, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { activate } from "../src/index";
import { changedBag, readBag, toBag } from "../src/panel/model";
import { nodeFields, readNodes, type Node } from "../src/panel/nodes";
import { curveValue } from "../src/panel/graph-model";
import { CAMERA_PRESETS, MAKER_PRESETS } from "../src/panel/presets";
import { store } from "../src/panel/store";
import { BASE_CURVE_ID } from "../src/transform";
import type { CurvePoint } from "../src/safelight";
import { RESOLVED_TOKENS, fakeApi, type Rig, type RigOptions } from "./support/fake-api";

let rig: Rig;

afterEach(cleanup);

function mount(o: RigOptions = {}) {
  rig = fakeApi({ displayTransform: BASE_CURVE_ID, ...o });
  activate(rig.api);
  return render(React.createElement(rig.panels[0].component));
}

const graph = () => rig.graph();
const bag = () => rig.develop.getState().paramBag;
const params = () => readBag(bag());
const nodes = () => readNodes(params());
const points = (list: readonly Node[]): CurvePoint[] => list.map(([x, y]) => ({ x, y }));
const edit = (list: readonly Node[]) => act(() => graph().onChange(points(list)));
const FOUR: Node[] = [
  [0, 0],
  [0.2, 0.3],
  [0.6, 0.7],
  [1, 1],
];

describe("what the graph hands the editor", () => {
  it("is the square Base curve graph, with upstream's editing rules", () => {
    mount();
    expect(screen.getByRole("application", { name: "Base curve" })).toBeTruthy();
    expect(graph()).toMatchObject({
      label: "Base curve",
      aspect: 1,
      minGap: 1e-3,
      minNodes: 2,
      maxNodes: 20,
      addGap: 0.025,
      keyStep: 0.001,
      wheelStep: 0.001,
      dragPastRemoves: true,
      endsToCorners: true,
      selectOnHover: true,
    });
    expect(graph().baseline).toBeUndefined();
  });

  it("hands over the curve's nodes as points", () => {
    mount({ bag: toBag(nodeFields(FOUR)) });
    expect(graph().nodes).toEqual(points(FOUR));
  });

  it("draws the curve as the pipe renders it: flat past the last node, not the node's own extension", () => {
    const list: Node[] = [
      [0, 0],
      [0.4, 0.5],
      [0.6, 0.7],
    ];
    mount({ bag: toBag({ ...nodeFields(list), curve_type: 0 }) });
    const evaluate = graph().evaluate;
    expect(evaluate).toBeDefined();
    for (const x of [0, 0.25, 0.5, 0.8]) expect(evaluate?.(x)).toBeCloseTo(curveValue(list, 0, x), 12);
    expect(evaluate?.(0.95)).toBeCloseTo(evaluate?.(0.8) ?? NaN, 3);
  });

  it("puts both axes through the log of Graph scale, and follows the slider", () => {
    mount();
    expect(graph().axis?.toPlot(0.25)).toBeCloseTo(0.25, 12);
    act(() => store().getState().setGraphScale(10));
    expect(graph().axis?.toPlot(0.5)).toBeCloseTo(Math.log(0.5 * 10 + 1) / Math.log(11), 12);
    expect(graph().axis?.fromPlot(graph().axis?.toPlot(0.3) ?? NaN)).toBeCloseTo(0.3, 12);
  });

  it("shares the panel's selection: it shows the store's node and writes the one it picks", () => {
    mount({ bag: toBag(nodeFields(FOUR)) });
    expect(graph().selected).toBe(-1);
    act(() => store().getState().setSelected(1));
    expect(graph().selected).toBe(1);
    act(() => graph().onSelect?.(2));
    expect(store().getState()).toMatchObject({ selected: 2, lastSelected: 2 });
    act(() => graph().onSelect?.(-1));
    expect(store().getState()).toMatchObject({ selected: -1, lastSelected: 2 });
    expect(graph().selected).toBe(-1);
  });

  it("reads the selected node out as x / y and y - x, in percent", () => {
    mount();
    expect(graph().readout?.({ x: 0.5, y: 0.75 })).toBe("50.0 / 75.0 (+25.0)");
    expect(graph().readout?.({ x: 0.5, y: 0.25 })).toBe("50.0 / 25.0 (-25.0)");
  });

  it("marks the picked luminance in the theme's warning colour, only above 0, and the pointer's reading on the curve", () => {
    mount();
    expect(graph().markers).toEqual([]);
    act(() => store().getState().setPicked(0.2));
    expect(graph().markers).toEqual([{ x: 0.2, color: RESOLVED_TOKENS.warning }]);
    act(() => store().getState().setPicked(1.4));
    expect(graph().markers).toEqual([{ x: 1, color: RESOLVED_TOKENS.warning }]);
    act(() => store().getState().setPicked(0));
    expect(graph().markers).toEqual([]);
    act(() => store().getState().setCursor({ local: { x: 0, y: 0 }, abscissa: 0.25 }));
    expect(graph().markers).toEqual([{ x: 0.25, onCurve: true }]);
    act(() => store().getState().setCursor({ local: { x: 0, y: 0 }, abscissa: null }));
    expect(graph().markers).toEqual([]);
  });

  it("follows a theme change for the picked line", () => {
    mount();
    act(() => store().getState().setPicked(0.2));
    act(() => rig.resolved.setState({ warning: "rgb(1, 2, 3)" }));
    expect(graph().markers).toEqual([{ x: 0.2, color: "rgb(1, 2, 3)" }]);
  });
});

describe("what an edit writes", () => {
  it("writes only the node a move changes, so History lists no unchanged node, and commits it as Curve", () => {
    mount();
    edit([
      [0, 0],
      [0.6, 0.55],
      [1, 1],
    ]);
    expect(Object.keys(bag()).sort()).toEqual([`${BASE_CURVE_ID}.n1x`, `${BASE_CURVE_ID}.n1y`]);
    expect(nodes()[1]).toEqual([0.6, 0.55]);
    expect(rig.commits).toEqual([]);
    act(() => graph().onCommit("move"));
    expect(rig.commits).toEqual(["Base Curve curve"]);
  });

  it("writes a removal as the node count with the later nodes moved down and the freed keys zeroed, as Delete node", () => {
    mount({ bag: toBag(nodeFields(FOUR)) });
    edit([FOUR[0], FOUR[2], FOUR[3]]);
    expect(params().node_count).toBe(3);
    expect(nodes()).toEqual([FOUR[0], FOUR[2], FOUR[3]]);
    expect(bag()[`${BASE_CURVE_ID}.n3x`]).toBe(0);
    expect(bag()[`${BASE_CURVE_ID}.n3y`]).toBe(0);
    act(() => graph().onCommit("remove"));
    expect(rig.commits).toEqual(["Base Curve delete node"]);
  });

  it("names an end put back in its corner Reset node, and an added node Add node", () => {
    mount({ bag: toBag(nodeFields([[0.1, 0.2], [0.5, 0.5], [1, 1]])) });
    edit([
      [0, 0],
      [0.5, 0.5],
      [1, 1],
    ]);
    act(() => graph().onCommit("flatten"));
    edit([
      [0, 0],
      [0.25, 0.25],
      [0.5, 0.5],
      [1, 1],
    ]);
    act(() => graph().onCommit("add"));
    expect(params().node_count).toBe(4);
    expect(rig.commits).toEqual(["Base Curve reset node", "Base Curve add node"]);
  });

  it("writes exactly what the hand-drawn graph wrote for the same nodes", () => {
    const runs: Node[][] = [
      [
        [0, 0],
        [0.5, 0.501],
        [1, 1],
      ],
      [
        [0, 0],
        [0.26, 0.8],
        [0.5, 0.5],
        [1, 1],
      ],
      [
        [0, 0],
        [1, 1],
      ],
      [
        [0.02, 0],
        [0.3, 0.6],
        [0.999, 0.9],
      ],
    ];
    mount();
    for (const list of runs) {
      const before = bag();
      edit(list);
      expect(bag()).toEqual({ ...before, ...changedBag(before, nodeFields(list)) });
      expect(nodes()).toEqual(list);
    }
  });
});

describe("double-click", () => {
  it("resets a scene method's curve to the identity cubic and selects the middle node", () => {
    mount({ bag: toBag({ ...nodeFields([[0, 0], [0.2, 0.4], [0.7, 0.8], [1, 1]]), curve_type: 2 }) });
    act(() => graph().onReset?.());
    expect(nodes()).toEqual([
      [0, 0],
      [0.5, 0.5],
      [1, 1],
    ]);
    expect(params().curve_type).toBe(0);
    expect(store().getState().selected).toBe(1);
    expect(rig.commits).toEqual(["Base Curve reset curve"]);
  });

  it("resets the display method's curve to the camera's", () => {
    mount({ bag: toBag({ ...nodeFields([[0, 0], [0.2, 0.4], [1, 1]]), workflow_mode: 0 }), exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7200" } });
    act(() => graph().onReset?.());
    expect(params().node_count).toBe(18);
    expect(nodes()[1][0]).toBeCloseTo(CAMERA_PRESETS[3].nodes[1][0], 9);
    expect(store().getState().selected).toBe(9);
  });

  it("falls to the maker's curve for a camera with none", () => {
    mount({ bag: toBag({ ...nodeFields([[0, 0], [0.2, 0.4], [1, 1]]), workflow_mode: 0 }), exif: { cameraMake: "SONY", cameraModel: "ILCE-1" } });
    act(() => graph().onReset?.());
    expect(nodes()[1][0]).toBeCloseTo(MAKER_PRESETS[6].nodes[1][0], 9);
  });
});
