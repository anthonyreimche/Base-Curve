// @vitest-environment jsdom
// The curve graph: what it draws from the pipe's curve, and how its pointer,
// wheel and keys edit the nodes: hover selects, a drag moves, empty space adds,
// Ctrl+click adds on the curve, right-click deletes, double-click resets, and
// every gesture is one undo step.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activate } from "../src/index";
import { readBag, toBag } from "../src/panel/model";
import { nodeFields, readNodes } from "../src/panel/nodes";
import { drawGraph } from "../src/panel/Graph";
import { GRAPH_KEYS_TIP, GRAPH_TIP } from "../src/panel/controls";
import { plotPoint, plotRect } from "../src/panel/graph-model";
import { CAMERA_PRESETS, MAKER_PRESETS } from "../src/panel/presets";
import { store } from "../src/panel/store";
import { BASE_CURVE_ID } from "../src/transform";
import { fakeApi, type Rig, type RigOptions } from "./support/fake-api";

let rig: Rig;

/** A canvas context that records the drawing calls, and each style set as a `set:<name>` call. */
function recorder() {
  const calls: [string, ...unknown[]][] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, name: string) => {
      if (name in target) return target[name];
      return (...args: unknown[]) => void calls.push([name, ...args]);
    },
    set: (target, name: string, value) => {
      target[name] = value;
      calls.push([`set:${name}`, value]);
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

let drawn: ReturnType<typeof recorder>;

beforeEach(() => {
  drawn = recorder();
  HTMLCanvasElement.prototype.getContext = (() => drawn.ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount(o: RigOptions = {}) {
  rig = fakeApi({ displayTransform: BASE_CURVE_ID, ...o });
  activate(rig.api);
  return render(React.createElement(rig.panels[0].component));
}

const canvas = () => screen.getByRole("application", { name: "Base curve" }) as HTMLCanvasElement;
const styles = (name: string) => drawn.calls.filter((c) => c[0] === `set:${name}`).map((c) => c[1]);
const bag = () => rig.develop.getState().paramBag;
const params = () => readBag(bag());
const nodes = () => readNodes(params());
// The graph is 240 px wide here (no layout), so its plot is 224 px from an 8 px inset.
const R = plotRect(240, 240);
const px = (gx: number, gy: number) => plotPoint(gx, gy, R);
const at = (gx: number, gy: number) => {
  const p = px(gx, gy);
  return { clientX: p.x, clientY: p.y, pointerId: 1 };
};
const move = (gx: number, gy: number, buttons = 0) => fireEvent.pointerMove(canvas(), { ...at(gx, gy), buttons });
const down = (gx: number, gy: number, init: object = {}) => fireEvent.pointerDown(canvas(), { ...at(gx, gy), button: 0, buttons: 1, ...init });
const up = () => fireEvent.pointerUp(canvas(), { pointerId: 1 });

describe("what the graph draws", () => {
  const frame = (v: Partial<Parameters<typeof drawGraph>[4]> = {}) => {
    const r = recorder();
    const ink = { fg: "fg", faint: "faint", pick: "pick", font: "10px sans-serif" };
    drawGraph(r.ctx, 240, 240, ink, { nodes: [[0, 0], [0.5, 0.5], [1, 1]], type: 0, scale: 0, selected: -1, picked: null, cursor: null, ...v });
    return r.calls;
  };
  const count = (calls: [string, ...unknown[]][], name: string) => calls.filter((c) => c[0] === name).length;

  it("is the curve in 256 samples, a circle per node, and a grid of four divisions", () => {
    const calls = frame();
    expect(count(calls, "arc")).toBe(3);
    // 5 + 5 grid lines and the diagonal are segments; the curve is one path of 256 points
    expect(count(calls, "lineTo")).toBe(11 + 255);
    expect(count(calls, "fillText")).toBe(0);
  });

  it("draws the selected node filled, larger, with its readout", () => {
    const calls = frame({ selected: 1, nodes: [[0, 0], [0.5, 0.75], [1, 1]] });
    expect(count(calls, "fill")).toBe(1);
    const arcs = calls.filter((c) => c[0] === "arc");
    expect(arcs.map((a) => a[3])).toEqual([3, 5, 3]);
    expect(calls.find((c) => c[0] === "fillText")?.[1]).toBe("50.0 / 75.0 (+25.0)");
  });

  it("draws the picked luminance as a line at its log position, and nothing for 0", () => {
    const line = (calls: [string, ...unknown[]][]) => calls.filter((c) => c[0] === "moveTo").map((c) => Number(c[1]));
    const x = px(0.2, 0).x;
    expect(line(frame({ picked: 0.2 }))).toContain(x);
    expect(line(frame({ picked: 0 }))).not.toContain(x);
    const log = px(Math.log(0.2 * 10 + 1) / Math.log(11), 0).x;
    expect(line(frame({ picked: 0.2, scale: 10 }))).toContain(log);
  });

  it("draws the hover cursor's line and a circle on the curve", () => {
    const calls = frame({ cursor: 0.25 });
    expect(count(calls, "arc")).toBe(4);
    expect(calls.filter((c) => c[0] === "moveTo").map((c) => Number(c[1]))).toContain(px(0.25, 0).x);
  });

  it("draws the curve as the pipe renders it: flat past the last node, not the node's own extension", () => {
    const calls = frame({ nodes: [[0, 0], [0.4, 0.5], [0.6, 0.7]], type: 0 });
    const tail = calls.filter((c) => c[0] === "lineTo").slice(-3).map((c) => Number(c[2]));
    expect(tail[0]).toBeCloseTo(tail[1], 3);
  });

  it("puts the grid where a quarter falls on the log axis", () => {
    const xs = (calls: [string, ...unknown[]][]) => calls.filter((c) => c[0] === "moveTo").map((c) => Number(c[1]));
    const log = px(Math.log(0.25 * 20 + 1) / Math.log(21), 0).x;
    expect(xs(frame({ scale: 20 }))).toContain(log);
    expect(xs(frame({ scale: 0 }))).toContain(px(0.25, 0).x);
  });
});

describe("hovering", () => {
  it("selects the node under the pointer and shows its readout, and none away from the nodes", () => {
    mount();
    move(0.5, 0.5);
    expect(store().getState().selected).toBe(1);
    expect(drawn.calls.filter((c) => c[0] === "fillText").pop()?.[1]).toBe("50.0 / 50.0 (+0.0)");
    move(0.3, 0.8);
    expect(store().getState().selected).toBe(-1);
  });

  it("reaches the node on the log axes at the graph's scale", () => {
    mount();
    act(() => store().getState().setGraphScale(10));
    const g = Math.log(0.5 * 10 + 1) / Math.log(11);
    move(g, g);
    expect(store().getState().selected).toBe(1);
    move(0.5, 0.5);
    expect(store().getState().selected).toBe(-1);
  });
});

describe("dragging a node", () => {
  it("moves it live and commits one step on release", () => {
    mount();
    move(0.5, 0.5);
    down(0.5, 0.5);
    move(0.5, 0.5, 1);
    fireEvent.pointerMove(canvas(), { ...at(0.6, 0.55), buttons: 1 });
    expect(nodes()[1][0]).toBeCloseTo(0.6, 9);
    expect(nodes()[1][1]).toBeCloseTo(0.55, 9);
    fireEvent.pointerMove(canvas(), { ...at(0.65, 0.6), buttons: 1 });
    expect(nodes()[1][0]).toBeCloseTo(0.65, 9);
    expect(rig.commits).toEqual([]);
    up();
    expect(rig.commits).toEqual(["Curve"]);
    expect(nodes()[1][1]).toBeCloseTo(0.6, 9);
  });

  it("writes only the node it moves, so History lists no unchanged node", () => {
    mount();
    move(0.5, 0.5);
    down(0.5, 0.5);
    fireEvent.pointerMove(canvas(), { ...at(0.6, 0.55), buttons: 1 });
    up();
    expect(Object.keys(bag()).sort()).toEqual([`${BASE_CURVE_ID}.n1x`, `${BASE_CURVE_ID}.n1y`]);
  });

  it("deletes a middle node dragged past a neighbour, still as one step, and the press adds nothing after", () => {
    mount();
    move(0.5, 0.5);
    down(0.5, 0.5);
    fireEvent.pointerMove(canvas(), { ...at(1, 0.9), buttons: 1 });
    expect(params().node_count).toBe(2);
    expect(store().getState().selected).toBe(-2);
    fireEvent.pointerMove(canvas(), { ...at(0.8, 0.9), buttons: 1 });
    expect(params().node_count).toBe(2);
    up();
    expect(rig.commits).toEqual(["Delete node"]);
  });

  it("stops an end node short of its neighbour", () => {
    mount();
    move(0, 0);
    down(0, 0);
    fireEvent.pointerMove(canvas(), { ...at(0.8, 0.1), buttons: 1 });
    up();
    expect(params().node_count).toBe(3);
    expect(nodes()[0][0]).toBeLessThan(nodes()[1][0]);
  });

  it("adds a node when a drag starts on empty space, takes it along, and commits one Add node step, as Ctrl+click and Enter name it", () => {
    mount();
    move(0.25, 0.8);
    down(0.25, 0.8);
    fireEvent.pointerMove(canvas(), { ...at(0.26, 0.8), buttons: 1 });
    expect(params().node_count).toBe(4);
    expect(nodes()[1][0]).toBeCloseTo(0.26, 2);
    fireEvent.pointerMove(canvas(), { ...at(0.3, 0.85), buttons: 1 });
    expect(params().node_count).toBe(4);
    expect(nodes()[1][0]).toBeCloseTo(0.3, 2);
    up();
    expect(rig.commits).toEqual(["Add node"]);
  });

  it("adds nothing past 20 nodes", () => {
    const full = Array.from({ length: 20 }, (_, k): [number, number] => [k / 19, k / 19]);
    mount({ bag: toBag(nodeFields(full)) });
    move(0.25, 0.9);
    down(0.25, 0.9);
    fireEvent.pointerMove(canvas(), { ...at(0.26, 0.9), buttons: 1 });
    expect(params().node_count).toBe(20);
    up();
    expect(rig.commits).toEqual([]);
  });

  it("a press and release without a move commits nothing", () => {
    mount();
    move(0.5, 0.5);
    down(0.5, 0.5);
    up();
    expect(rig.commits).toEqual([]);
  });

  it("follows the log axes: the node stays under the pointer at scale 20", () => {
    mount();
    act(() => store().getState().setGraphScale(20));
    const lg = (x: number) => Math.log(x * 20 + 1) / Math.log(21);
    move(lg(0.5), lg(0.5));
    down(lg(0.5), lg(0.5));
    fireEvent.pointerMove(canvas(), { ...at(lg(0.5) + 0.1, lg(0.5)), buttons: 1 });
    expect(lg(nodes()[1][0])).toBeCloseTo(lg(0.5) + 0.1, 6);
    up();
  });
});

describe("Ctrl+click", () => {
  it("adds a node on the curve where no node is near, as one step", () => {
    mount();
    move(0.25, 0.9);
    down(0.25, 0.9, { ctrlKey: true });
    up();
    expect(params().node_count).toBe(4);
    expect(nodes()[1][0]).toBeCloseTo(0.25, 3);
    expect(nodes()[1][1]).toBeCloseTo(0.25, 2);
    expect(rig.commits).toEqual(["Add node"]);
  });

  it("is refused within 0.025 of a neighbour in x", () => {
    mount();
    move(0.52, 0.9);
    down(0.52, 0.9, { ctrlKey: true });
    up();
    expect(params().node_count).toBe(3);
    expect(rig.commits).toEqual([]);
  });

  it("does nothing on a node", () => {
    mount();
    move(0.5, 0.5);
    down(0.5, 0.5, { ctrlKey: true });
    up();
    expect(params().node_count).toBe(3);
  });
});

describe("right-click", () => {
  it("deletes the selected middle node", () => {
    mount();
    move(0.5, 0.5);
    fireEvent.contextMenu(canvas());
    expect(params().node_count).toBe(2);
    expect(rig.commits).toEqual(["Delete node"]);
  });

  it("resets an end node to its corner", () => {
    mount({ bag: toBag({ ...nodeFields([[0.1, 0.2], [0.5, 0.5], [0.9, 0.7]]) }) });
    move(0.1, 0.2);
    fireEvent.contextMenu(canvas());
    expect(nodes()[0]).toEqual([0, 0]);
    expect(params().node_count).toBe(3);
    move(0.9, 0.7);
    fireEvent.contextMenu(canvas());
    expect(nodes()[2]).toEqual([1, 1]);
    expect(rig.commits).toEqual(["Reset node", "Reset node"]);
  });

  it("does nothing off a node", () => {
    mount();
    move(0.25, 0.9);
    fireEvent.contextMenu(canvas());
    expect(params().node_count).toBe(3);
    expect(rig.commits).toEqual([]);
  });
});

describe("double-click", () => {
  it("resets a scene method's curve to the identity cubic and selects the middle node", () => {
    mount({ bag: toBag({ ...nodeFields([[0, 0], [0.2, 0.4], [0.7, 0.8], [1, 1]]), curve_type: 2 }) });
    fireEvent.doubleClick(canvas());
    expect(nodes()).toEqual([[0, 0], [0.5, 0.5], [1, 1]]);
    expect(params().curve_type).toBe(0);
    expect(store().getState().selected).toBe(1);
    expect(rig.commits).toEqual(["Reset curve"]);
  });

  it("resets the display method's curve to the camera's", () => {
    mount({ bag: toBag({ ...nodeFields([[0, 0], [0.2, 0.4], [1, 1]]), workflow_mode: 0 }), exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7200" } });
    fireEvent.doubleClick(canvas());
    expect(params().node_count).toBe(18);
    expect(nodes()[1][0]).toBeCloseTo(CAMERA_PRESETS[3].nodes[1][0], 9);
    expect(store().getState().selected).toBe(9);
  });

  it("falls to the maker's curve for a camera with none", () => {
    mount({ bag: toBag({ ...nodeFields([[0, 0], [0.2, 0.4], [1, 1]]), workflow_mode: 0 }), exif: { cameraMake: "SONY", cameraModel: "ILCE-1" } });
    fireEvent.doubleClick(canvas());
    expect(nodes()[1][0]).toBeCloseTo(MAKER_PRESETS[6].nodes[1][0], 9);
  });
});

describe("the graph's ink", () => {
  it("is the theme's text, subtle border and warning colours, and its small text in the interface's font", () => {
    mount();
    act(() => store().getState().setSelected(1));
    act(() => store().getState().setPicked(0.2));
    expect(styles("strokeStyle")).toEqual(expect.arrayContaining(["rgb(244, 244, 244)", "rgb(74, 74, 74)", "rgb(243, 156, 18)"]));
    expect(styles("font")).toContain("10px Inter, sans-serif");
  });

  it("follows a theme change", () => {
    mount();
    drawn.calls.length = 0;
    act(() => rig.resolved.setState({ textPrimary: "rgb(20, 20, 20)", borderSubtle: "rgb(200, 200, 200)", textXs: "12px" }));
    act(() => store().getState().setSelected(1));
    expect(styles("strokeStyle")).toEqual(expect.arrayContaining(["rgb(20, 20, 20)", "rgb(200, 200, 200)"]));
    expect(styles("strokeStyle")).not.toContain("rgb(244, 244, 244)");
    expect(styles("font")).toContain("12px Inter, sans-serif");
  });
});

describe("the wheel over the graph", () => {
  // A wheel carries the pointer's place, which is what picks the node: by default, the middle one.
  const wheel = (init: object = {}) => fireEvent.wheel(canvas(), { deltaY: -100, ...at(0.5, 0.5), ...init });
  /** A wheel event as the browser makes it, to read whether the page's scroll was taken. */
  const raw = (init: WheelEventInit) => {
    const ev = new WheelEvent("wheel", { cancelable: true, bubbles: true, ...at(0.5, 0.5), ...init });
    canvas().dispatchEvent(ev);
    return ev;
  };

  it("moves the node under the pointer by 0.001 a Shift+notch and commits one step 400 ms after the last", async () => {
    vi.useFakeTimers();
    mount();
    move(0.5, 0.5);
    wheel({ shiftKey: true });
    wheel({ shiftKey: true });
    wheel({ shiftKey: true, deltaY: 100 });
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
    expect(nodes()[1][0]).toBe(0.5);
    expect(rig.commits).toEqual([]);
    await act(async () => void vi.advanceTimersByTime(399));
    expect(rig.commits).toEqual([]);
    await act(async () => void vi.advanceTimersByTime(2));
    expect(rig.commits).toEqual(["Curve"]);
  });

  it("leaves a plain wheel to scroll the panel: no edit, and the page's scroll is not taken", () => {
    mount();
    move(0.5, 0.5);
    const ev = raw({ deltaY: -100 });
    expect(ev.defaultPrevented).toBe(false);
    expect(nodes()[1][1]).toBe(0.5);
    expect(rig.commits).toEqual([]);
  });

  it("takes the scroll from the page when Shift+wheel moves a node", () => {
    mount();
    move(0.5, 0.5);
    const ev = raw({ deltaY: -100, shiftKey: true });
    expect(ev.defaultPrevented).toBe(true);
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
  });

  it("reads deltaX, because Shift turns the wheel horizontal on Windows", () => {
    mount();
    move(0.5, 0.5);
    const ev = raw({ deltaX: -100, deltaY: 0, shiftKey: true });
    expect(ev.defaultPrevented).toBe(true);
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
    raw({ deltaX: 100, deltaY: 0, shiftKey: true });
    expect(nodes()[1][1]).toBeCloseTo(0.5, 9);
  });

  it("is not Shift's x10: a Shift+notch is one step, as a plain notch was", () => {
    mount();
    move(0.5, 0.5);
    wheel({ shiftKey: true });
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
  });

  it("leaves Ctrl+Shift, Cmd+Shift and Alt+Shift+wheel to the app", () => {
    mount();
    move(0.5, 0.5);
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const ev = raw({ deltaY: -100, shiftKey: true, ...init });
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(nodes()[1][1]).toBe(0.5);
    expect(rig.commits).toEqual([]);
  });

  it("moves the node under the pointer, not a stale selection, and scrolls where there is none", () => {
    mount();
    act(() => store().getState().setSelected(0));
    fireEvent.pointerMove(canvas(), { ...at(0.5, 0.5), buttons: 0 });
    act(() => store().getState().setSelected(2));
    wheel({ shiftKey: true, ...at(0.5, 0.5) });
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
    expect(nodes()[2][1]).toBe(1);
    const ev = raw({ deltaY: -100, shiftKey: true, ...at(0.3, 0.9) });
    expect(ev.defaultPrevented).toBe(false);
  });

  it("moves the selected node of a focused graph with the pointer off the nodes", () => {
    mount();
    canvas().focus();
    expect(store().getState().selected).toBe(1);
    const ev = raw({ deltaY: -100, shiftKey: true, ...at(0.3, 0.9) });
    expect(ev.defaultPrevented).toBe(true);
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
  });

  it("counts its notches with the host's wheel steps", () => {
    mount();
    move(0.5, 0.5);
    wheel({ shiftKey: true });
    expect(rig.wheelSteps.made).toBeGreaterThan(0);
    expect(rig.wheelSteps.pushed).toBe(1);
  });

  it("leaves Ctrl+wheel to zoom", () => {
    mount();
    move(0.5, 0.5);
    wheel({ ctrlKey: true });
    expect(nodes()[1][1]).toBe(0.5);
  });

  it("writes nothing to the next photo when the photo changes with a notch waiting", async () => {
    vi.useFakeTimers();
    mount();
    move(0.5, 0.5);
    wheel({ shiftKey: true });
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
    const other = toBag(nodeFields([[0, 0], [0.3, 0.6], [1, 1]]));
    act(() => rig.develop.setState({ photoId: "p2", paramBag: other }));
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(rig.develop.getState().paramBag).toBe(other);
    expect(rig.commits.filter((c) => c === "Curve").length).toBeLessThanOrEqual(1);
  });
});

describe("the arrow keys", () => {
  const key = (k: string, init: object = {}) => fireEvent.keyDown(canvas(), { key: k, ...init });

  it("move the selected node by 0.001, Shift x10, Ctrl x0.1, and several are one step", async () => {
    vi.useFakeTimers();
    mount();
    move(0.5, 0.5);
    key("ArrowUp");
    key("ArrowUp");
    key("ArrowRight", { shiftKey: true });
    key("ArrowDown", { ctrlKey: true });
    expect(nodes()[1][1]).toBeCloseTo(0.5 + 0.002 - 0.0001, 9);
    expect(nodes()[1][0]).toBeCloseTo(0.51, 9);
    expect(rig.commits).toEqual([]);
    await act(async () => void vi.advanceTimersByTime(400));
    expect(rig.commits).toEqual(["Curve"]);
  });

  it("hold a node between its neighbours instead of deleting it", () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.5, 0.5], [0.5 + 0.005, 0.9], [1, 1]])) });
    move(0.5, 0.5);
    for (let i = 0; i < 20; i++) key("ArrowRight", { shiftKey: true });
    expect(params().node_count).toBe(4);
    expect(nodes()[1][0]).toBeLessThan(nodes()[2][0]);
    expect(nodes()[2][0] - nodes()[1][0]).toBeGreaterThanOrEqual(1e-3 - 1e-12);
  });

  it("do nothing with no node selected, and leave the key to the app", () => {
    mount();
    move(0.3, 0.9);
    const ev = new KeyboardEvent("keydown", { key: "ArrowUp", cancelable: true, bubbles: true });
    canvas().dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(nodes()[1][1]).toBe(0.5);
  });

  it("commit what is waiting when the pointer leaves the graph", () => {
    vi.useFakeTimers();
    mount();
    move(0.5, 0.5);
    key("ArrowUp");
    fireEvent.pointerLeave(canvas());
    expect(rig.commits).toEqual(["Curve"]);
    expect(store().getState().selected).toBe(-1);
  });
});

describe("the keyboard and focus", () => {
  const key = (k: string, init: object = {}) => fireEvent.keyDown(canvas(), { key: k, ...init });

  it("does not take focus when the pointer crosses a node, so a focused control keeps it", () => {
    mount();
    const other = screen.getByRole("button", { name: "Node sliders" });
    other.focus();
    expect(document.activeElement).toBe(other);
    move(0.5, 0.5);
    expect(store().getState().selected).toBe(1);
    expect(document.activeElement).toBe(other);
  });

  it("takes focus on a press, and shows no focus ring for it", () => {
    mount();
    down(0.5, 0.5);
    expect(document.activeElement).toBe(canvas());
    expect(canvas().style.outline).toBe("none");
  });

  it("takes focus by Tab with a visible ring in the core's focus colour, and selects the middle node", () => {
    mount();
    expect(store().getState().selected).toBe(-1);
    act(() => canvas().focus());
    expect(canvas().style.outline).toBe("1px solid var(--color-text-primary)");
    expect(store().getState().selected).toBe(1);
    act(() => canvas().blur());
    expect(canvas().style.outline).toBe("none");
  });

  it("selects the node last selected on focus when there is one", () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.2, 0.3], [0.6, 0.7], [1, 1]])) });
    act(() => store().getState().setSelected(2));
    act(() => store().getState().setSelected(-1));
    act(() => canvas().focus());
    expect(store().getState().selected).toBe(2);
  });

  // The core's node curves (CurveEditor, NodeCurveEditor): Page Up and Page Down select the next or previous point,
  // Home and End the first or last, Enter adds one and Delete removes one.
  it("walks the nodes with Page Up and Page Down as the core's curves do, and stops at the ends", () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.2, 0.3], [0.6, 0.7], [1, 1]])) });
    act(() => canvas().focus());
    expect(store().getState().selected).toBe(2);
    key("PageUp");
    expect(store().getState().selected).toBe(3);
    key("PageUp");
    expect(store().getState().selected).toBe(3);
    for (let i = 0; i < 4; i++) key("PageDown");
    expect(store().getState().selected).toBe(0);
    key("PageUp");
    expect(store().getState().selected).toBe(1);
    key("End");
    expect(store().getState().selected).toBe(3);
    key("Home");
    expect(store().getState().selected).toBe(0);
  });

  it("keeps Page Up, Page Down, Home and End from scrolling the dock while the graph has focus", () => {
    mount();
    act(() => canvas().focus());
    for (const k of ["PageUp", "PageDown", "Home", "End", "Enter", "Delete"]) {
      const ev = new KeyboardEvent("keydown", { key: k, cancelable: true, bubbles: true });
      canvas().dispatchEvent(ev);
      expect(ev.defaultPrevented, k).toBe(true);
    }
  });

  it("adds a node on the curve after the selected one with Enter, as one step", () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.4, 0.6], [1, 1]])) });
    act(() => canvas().focus());
    act(() => store().getState().setSelected(1));
    key("Enter");
    expect(nodes()).toHaveLength(4);
    expect(nodes()[2][0]).toBeCloseTo(0.7, 9);
    expect(store().getState().selected).toBe(2);
    expect(rig.commits).toEqual(["Add node"]);
  });

  it("deletes the selected middle node with Delete and selects the one before, as one step", () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.2, 0.3], [0.6, 0.7], [1, 1]])) });
    act(() => canvas().focus());
    expect(store().getState().selected).toBe(2);
    key("Delete");
    expect(nodes()).toEqual([[0, 0], [0.2, 0.3], [1, 1]]);
    expect(store().getState().selected).toBe(1);
    expect(rig.commits).toEqual(["Delete node"]);
    key("Backspace");
    expect(nodes()).toEqual([[0, 0], [1, 1]]);
    expect(rig.commits).toEqual(["Delete node", "Delete node"]);
  });

  it("puts an end node back in its corner with Delete, as right-click does", () => {
    mount({ bag: toBag(nodeFields([[0, 0.1], [0.5, 0.5], [1, 0.9]])) });
    act(() => canvas().focus());
    key("End");
    key("Delete");
    expect(nodes()[2]).toEqual([1, 1]);
    expect(store().getState().selected).toBe(2);
    expect(rig.commits).toEqual(["Reset node"]);
  });

  it("commits a waiting run of arrow presses before the key that adds a node", () => {
    mount();
    act(() => canvas().focus());
    key("ArrowUp");
    key("Enter");
    expect(rig.commits).toEqual(["Curve", "Add node"]);
  });

  it("moves the node it selected with the arrows", () => {
    mount();
    act(() => canvas().focus());
    key("ArrowUp");
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
    key("PageUp");
    key("ArrowDown", { shiftKey: true });
    expect(nodes()[2][1]).toBeCloseTo(0.99, 9);
  });

  it("keeps the keyboard's node when the pointer leaves, and lets go of it when focus goes", () => {
    mount();
    act(() => canvas().focus());
    fireEvent.pointerLeave(canvas());
    expect(store().getState().selected).toBe(1);
    act(() => canvas().blur());
    expect(store().getState().selected).toBe(-1);
  });

  it("answers no key unless the graph has focus: nothing listens on the page", () => {
    mount();
    act(() => store().getState().setSelected(1));
    for (const k of ["PageUp", "PageDown", "ArrowUp"]) {
      const ev = new KeyboardEvent("keydown", { key: k, cancelable: true, bubbles: true });
      document.body.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(store().getState().selected).toBe(1);
    expect(nodes()[1][1]).toBe(0.5);
  });

  it("leaves the selection and editing keys with a modifier to the app", () => {
    mount();
    act(() => canvas().focus());
    for (const init of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      const ev = new KeyboardEvent("keydown", { key: "PageUp", cancelable: true, bubbles: true, ...init });
      canvas().dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(store().getState().selected).toBe(1);
  });

  it("writes nothing to the next photo when the photo changes with a key press waiting", async () => {
    vi.useFakeTimers();
    mount();
    act(() => canvas().focus());
    key("ArrowUp");
    const other = toBag(nodeFields([[0, 0], [0.3, 0.6], [1, 1]]));
    act(() => rig.develop.setState({ photoId: "p2", paramBag: other }));
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(rig.develop.getState().paramBag).toBe(other);
  });

  it("is an application for assistive technology, with its own role description", () => {
    mount();
    expect(canvas().getAttribute("aria-roledescription")).toBe("curve graph");
  });

  // The core's window shortcuts (photo stepping, the Filmstrip's culling keys) see a key before the graph does
  // and defer only to a target that opts in with data-keyboard-capture (isEditableTarget).
  it("opts into the core's keyboard capture, so the app's arrow and bracket shortcuts leave its keys to it", () => {
    mount();
    expect(canvas().hasAttribute("data-keyboard-capture")).toBe(true);
  });
});

describe("Keyboard canvas editing off", () => {
  const image = () => screen.getByRole("img", { name: "Base curve" }) as HTMLCanvasElement;

  it("leaves the graph out of the keyboard, as the core tone curve does: no focus, no capture, no keys", () => {
    mount({ keyboardCanvasEditing: false });
    const el = image();
    expect(el.hasAttribute("tabindex")).toBe(false);
    expect(el.hasAttribute("data-keyboard-capture")).toBe(false);
    fireEvent.pointerMove(el, { ...at(0.5, 0.5), buttons: 0 });
    expect(store().getState().selected).toBe(1);
    const ev = new KeyboardEvent("keydown", { key: "ArrowUp", cancelable: true, bubbles: true });
    el.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(nodes()[1][1]).toBe(0.5);
    fireEvent.keyDown(el, { key: "PageUp" });
    expect(store().getState().selected).toBe(1);
  });

  it("still edits with the pointer, and Shift+wheel moves the node under it", () => {
    mount({ keyboardCanvasEditing: false });
    fireEvent.pointerMove(image(), { ...at(0.5, 0.5), buttons: 0 });
    fireEvent.wheel(image(), { deltaY: -100, shiftKey: true, ...at(0.5, 0.5) });
    expect(nodes()[1][1]).toBeCloseTo(0.501, 9);
  });

  it("names its keys in the tooltip only while they work", () => {
    mount({ keyboardCanvasEditing: false });
    expect(image().title).toBe(GRAPH_TIP);
    act(() => rig.keyboard.setState({ canvasEditing: true }));
    expect(canvas().title).toBe(`${GRAPH_TIP}\n${GRAPH_KEYS_TIP}`);
  });

  it("follows the setting as it changes", () => {
    mount({ keyboardCanvasEditing: false });
    act(() => rig.keyboard.setState({ canvasEditing: true }));
    expect(canvas().hasAttribute("data-keyboard-capture")).toBe(true);
    expect(canvas().tabIndex).toBe(0);
    act(() => rig.keyboard.setState({ canvasEditing: false }));
    expect(image().hasAttribute("data-keyboard-capture")).toBe(false);
  });
});

describe("where a press lands", () => {
  it("picks the node at the press, not the one a hover left selected (touch and pen have no move first)", () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.2, 0.3], [0.6, 0.7], [1, 1]])) });
    act(() => store().getState().setSelected(1));
    down(0.6, 0.7);
    expect(store().getState().selected).toBe(2);
    fireEvent.pointerMove(canvas(), { ...at(0.65, 0.75), buttons: 1 });
    expect(nodes()[2][0]).toBeGreaterThan(0.6);
    expect(nodes()[1]).toEqual([0.2, 0.3]);
  });

  it("starts an empty-space drag from a press that is on no node, whatever the last hover selected", () => {
    mount();
    act(() => store().getState().setSelected(1));
    down(0.25, 0.9);
    expect(store().getState().selected).toBe(-1);
    fireEvent.pointerMove(canvas(), { ...at(0.3, 0.9), buttons: 1 });
    expect(params().node_count).toBe(4);
    expect(nodes().some(([x, y]) => Math.abs(x - 0.3) < 0.01 && Math.abs(y - 0.9) < 0.01)).toBe(true);
  });

  it("adds on the curve with Ctrl+click only on empty space, even after a hover left a node selected", () => {
    mount();
    act(() => store().getState().setSelected(1));
    down(0.25, 0.9, { ctrlKey: true });
    expect(params().node_count).toBe(4);
  });
});

describe("pointer mapping under zoom and a page offset", () => {
  it("maps client px through the canvas's own box, so a 2x interface scale and an offset hit the same node", () => {
    mount();
    const box = { left: 100, top: 50, width: 480, height: 480, right: 580, bottom: 530, x: 100, y: 50, toJSON: () => ({}) };
    canvas().getBoundingClientRect = () => box as DOMRect;
    const p = px(0.5, 0.5);
    fireEvent.pointerMove(canvas(), { clientX: 100 + p.x * 2, clientY: 50 + p.y * 2, pointerId: 1, buttons: 0 });
    expect(store().getState().selected).toBe(1);
    fireEvent.pointerMove(canvas(), { clientX: p.x, clientY: p.y, pointerId: 1, buttons: 0 });
    expect(store().getState().selected).toBe(-1);
    // a drag follows the same map: 20 client px up is 10 drawing px
    fireEvent.pointerMove(canvas(), { clientX: 100 + p.x * 2, clientY: 50 + p.y * 2, pointerId: 1, buttons: 0 });
    fireEvent.pointerDown(canvas(), { clientX: 100 + p.x * 2, clientY: 50 + p.y * 2, pointerId: 1, button: 0, buttons: 1 });
    fireEvent.pointerMove(canvas(), { clientX: 100 + p.x * 2, clientY: 50 + p.y * 2 - 20, pointerId: 1, buttons: 1 });
    expect(nodes()[1][0]).toBeCloseTo(0.5, 9);
    expect(nodes()[1][1]).toBeCloseTo(0.5 + 10 / R.h, 6);
  });
});

describe("keeping x strictly increasing", () => {
  it("holds for whatever a run of random edits writes", () => {
    mount();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 300; i++) {
      const gx = rnd();
      const gy = rnd();
      move(gx, gy);
      const roll = rnd();
      if (roll < 0.5) {
        down(gx, gy);
        fireEvent.pointerMove(canvas(), { ...at(rnd(), rnd()), buttons: 1 });
        up();
      } else if (roll < 0.7) down(gx, gy, { ctrlKey: true });
      else if (roll < 0.85) fireEvent.contextMenu(canvas());
      else fireEvent.keyDown(canvas(), { key: "ArrowRight", shiftKey: true });
      const n = nodes();
      expect(n.length).toBeGreaterThanOrEqual(2);
      expect(n.length).toBeLessThanOrEqual(20);
      for (let k = 1; k < n.length; k++) expect(n[k][0], `step ${i} node ${k}`).toBeGreaterThan(n[k - 1][0]);
    }
  });
});
