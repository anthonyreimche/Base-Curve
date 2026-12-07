// @vitest-environment jsdom
// The on-image tools: the luminance picker and scroll on the image. They hold
// the canvas with a zoomable tool, read one scene frame captured in linear
// Rec.2020, and edit the curve; the frame is kept while nothing upstream of the
// transform changes.

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { activate } from "../src/index";
import { CAPTURE_SETTLE_MS, forgetScene } from "../src/panel/Overlay";
import { HOVER_STEP } from "../src/panel/hover-model";
import { readBag, toBag } from "../src/panel/model";
import { nodeFields, readNodes } from "../src/panel/nodes";
import { store } from "../src/panel/store";
import type { DevelopParams } from "../src/safelight";
import { BASE_CURVE_ID } from "../src/transform";
import { RECT, fakeApi, frameOf, type Rig, type RigOptions } from "./support/fake-api";

let rig: Rig;

// Four columns, each a grey; the left column of the 400 px canvas is the first.
const GREYS = [0.1, 0.52, 0.8, 1.5];
const frame = () => frameOf(4, 2, (x) => [GREYS[x], GREYS[x], GREYS[x]]);
/** A canvas x over the column `i`. */
const col = (i: number) => RECT.x + (i + 0.5) * (RECT.w / 4);

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  window.history.replaceState({}, "", "/");
  forgetScene();
});
afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});

function mount(o: RigOptions = {}) {
  rig = fakeApi({ displayTransform: BASE_CURVE_ID, frame: frame(), ...o });
  activate(rig.api);
  const host = render(React.createElement(rig.slots[0].component));
  const panel = render(React.createElement(rig.panels[0].component));
  return { host, panel };
}

const bag = () => rig.develop.getState().paramBag;
const p = () => readBag(bag());
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

/** Turns a tool on from the panel and mounts its overlay as core would. Nothing is captured until the pointer is on the image. */
async function turnOn(which: "Adjust on image" | "Pick luminance") {
  fireEvent.click(button(which));
  const tool = rig.tool();
  expect(tool).not.toBeNull();
  return render(React.createElement(tool!.overlay, { rect: RECT }));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** An edit upstream of the transform, as a slider's drag writes one. */
const dragExposure = async (steps: number, everyMs: number) => {
  for (let i = 1; i <= steps; i++) {
    act(() => rig.develop.setState((s) => ({ params: { ...s.params, exposure: i } as DevelopParams })));
    await sleep(everyMs);
  }
};

const overlay = () => (screen.queryByTestId("bc-hover") ?? screen.getByTestId("bc-pick")) as HTMLElement;
const moveTo = (x: number, y = 150) => fireEvent.pointerMove(overlay(), { clientX: x, clientY: y, pointerId: 1 });
const abscissa = () => store().getState().cursor?.abscissa ?? null;

describe("the scene frame", () => {
  it("is captured at the scene point in linear Rec.2020 with the photo's own bag, when the pointer is first on the image", async () => {
    mount();
    await turnOn("Adjust on image");
    await sleep(CAPTURE_SETTLE_MS + 50);
    expect(rig.captures).toEqual([]);
    moveTo(col(1));
    await waitFor(() => expect(rig.captures).toEqual([{ point: "scene", space: { encoding: "linear", primaries: "rec2020" } }]));
  });

  it("is captured with the hover preview's bag where there is one, as its key is made", async () => {
    mount();
    await turnOn("Adjust on image");
    act(() => rig.develop.setState({ previewParamBag: { "other.x": 3 } }));
    moveTo(col(1));
    await waitFor(() => expect(rig.captures.length).toBeGreaterThan(0));
    expect(rig.captures[0].paramBag).toEqual({ "other.x": 3 });
  });

  it("is not captured until a tool is on", async () => {
    mount();
    await new Promise((r) => setTimeout(r, 250));
    expect(rig.captures).toEqual([]);
  });

  it("is kept through this transform's own edits, and an edit upstream of it or a new view only makes it stale", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    act(() => rig.develop.getState().setDynParams(toBag({ highlight_gain: 1.3 })));
    act(() => rig.develop.getState().setDynParams(toBag(nodeFields([[0, 0], [0.4, 0.5], [1, 1]]))));
    await sleep(CAPTURE_SETTLE_MS + 100);
    expect(rig.captures).toHaveLength(1);
    // The frame is stale at once: the reading under the pointer goes, and a new frame comes when things are quiet.
    act(() => rig.develop.setState((s) => ({ params: { ...s.params, exposure: 1 } as DevelopParams })));
    expect(rig.captures).toHaveLength(1);
    expect(abscissa()).toBeNull();
    await waitFor(() => expect(rig.captures).toHaveLength(2));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    act(() => rig.overlay.setState({ nonce: 2 }));
    await waitFor(() => expect(rig.captures).toHaveLength(3));
    act(() => rig.develop.getState().setDynParams({ "other.stage.x": 2 }));
    await waitFor(() => expect(rig.captures).toHaveLength(4));
  });

  it("is never captured while a slider drags: edits upstream wait for a quiet moment", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    expect(rig.captures).toHaveLength(1);
    await dragExposure(10, CAPTURE_SETTLE_MS / 3);
    expect(rig.captures).toHaveLength(1);
    await waitFor(() => expect(rig.captures).toHaveLength(2));
    await sleep(CAPTURE_SETTLE_MS + 50);
    expect(rig.captures).toHaveLength(2);
  });

  it("is never captured while a zoom eases, however the pointer moves over the image", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    for (let n = 2; n < 14; n++) {
      act(() => rig.overlay.setState({ nonce: n }));
      moveTo(col(2));
      await sleep(CAPTURE_SETTLE_MS / 5);
    }
    expect(rig.captures).toHaveLength(1);
    await waitFor(() => expect(rig.captures).toHaveLength(2));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.8, 6));
  });

  it("is not captured for an edit while no pointer is on the image", async () => {
    mount();
    await turnOn("Adjust on image");
    await dragExposure(3, 10);
    await sleep(CAPTURE_SETTLE_MS + 100);
    expect(rig.captures).toEqual([]);
  });

  it("survives a capture that fails, and asks for none again on every pointer move", async () => {
    mount({ frame: "fails" });
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(rig.captures).toHaveLength(1));
    for (let i = 0; i < 30; i++) moveTo(col(1) + i);
    await sleep(CAPTURE_SETTLE_MS + 50);
    expect(rig.captures).toHaveLength(1);
    expect(abscissa()).toBeNull();
  });

  it("holds a capture that gave nothing, until the frame is next stale", async () => {
    mount({ frame: null });
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(rig.captures).toHaveLength(1));
    for (let i = 0; i < 30; i++) moveTo(col(1) + i);
    await sleep(CAPTURE_SETTLE_MS + 50);
    expect(rig.captures).toHaveLength(1);
    act(() => rig.develop.setState((s) => ({ params: { ...s.params, exposure: 2 } as DevelopParams })));
    await waitFor(() => expect(rig.captures).toHaveLength(2));
    for (let i = 0; i < 10; i++) moveTo(col(1) + i);
    await sleep(CAPTURE_SETTLE_MS + 50);
    expect(rig.captures).toHaveLength(2);
  });
});

describe("scroll on the image", () => {
  const wheel = (deltaY: number, init: object = {}) => fireEvent.wheel(overlay(), { deltaY, ...init });

  it("reads the Rec.709 luminance of the working colour under the pointer, held to 0 to 1", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(0));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.1, 6));
    moveTo(col(3));
    expect(abscissa()).toBe(1);
    moveTo(col(2));
    expect(abscissa()).toBeCloseTo(0.8, 6);
  });

  it("maps the pointer into the captured window when the view is zoomed", async () => {
    mount();
    act(() => rig.overlay.setState({ rect: { x: 100, y: 50, w: 200, h: 100 } }));
    await turnOn("Adjust on image");
    moveTo(125, 100);
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.1, 6));
    moveTo(275, 100);
    expect(abscissa()).toBe(1);
    moveTo(50, 100);
    expect(abscissa()).toBeNull();
  });

  it("shows the correction as +x.x% beside the pointer", async () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.5, 0.7], [1, 1]])) });
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(screen.getByTestId("bc-hover-readout").textContent).toMatch(/^[+-]\d+\.\d%$/));
    expect(screen.getByTestId("bc-hover-readout").textContent).toBe("+20.0%");
  });

  it("sets the readout in the kit's small text on the theme's surface, so it follows the theme and Larger text", async () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.5, 0.7], [1, 1]])) });
    await turnOn("Adjust on image");
    moveTo(col(1));
    const pill = await waitFor(() => screen.getByTestId("bc-hover-readout"));
    const style = pill.getAttribute("style") ?? "";
    expect(style).not.toMatch(/font-family|font-size|rgb|#[0-9a-f]{3}/i);
    expect(pill.style.background).toBe("var(--color-surface-1)");
    expect(pill.style.color).toBe("var(--color-text-primary)");
    const text = pill.querySelector("[data-size]");
    expect(text?.getAttribute("data-size")).toBe("xs");
    expect(text?.textContent).toBe("+20.0%");
  });

  it("moves the nearest node 0.004 a notch, live, and commits one step 400 ms after the last", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    wheel(-100);
    wheel(-100);
    wheel(100);
    expect(readNodes(p())[1]).toEqual([0.5, expect.closeTo(0.504, 9)]);
    expect(rig.commits).toEqual([]);
    await waitFor(() => expect(rig.commits).toEqual(["Base Curve curve"]));
    expect(HOVER_STEP).toBe(0.004);
  });

  it("writes only the coordinate it moves, so History lists no unchanged node", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    wheel(-100);
    expect(Object.keys(rig.develop.getState().paramBag)).toEqual([`${BASE_CURVE_ID}.n1y`]);
  });

  it("counts its notches with the host's wheel steps", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    const before = rig.wheelSteps.pushed;
    wheel(-100);
    expect(rig.wheelSteps.made).toBeGreaterThan(0);
    expect(rig.wheelSteps.pushed).toBe(before + 1);
  });

  it("adds a node at the curve's value when none is within 1/16, then moves it", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(2));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.8, 6));
    wheel(-100);
    expect(p().node_count).toBe(4);
    const n = readNodes(p());
    expect(n[2][0]).toBeCloseTo(0.8, 6);
    expect(n[2][1]).toBeCloseTo(0.8 + 0.004, 3);
    for (let k = 1; k < n.length; k++) expect(n[k][0]).toBeGreaterThan(n[k - 1][0]);
    await waitFor(() => expect(rig.commits).toEqual(["Base Curve curve"]));
  });

  it("leaves Ctrl+wheel to zoom, and a wheel with no reading under the pointer", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    wheel(-100, { ctrlKey: true });
    wheel(-100, { metaKey: true });
    expect(bag()).toEqual({});
    fireEvent.pointerLeave(overlay());
    wheel(-100);
    expect(bag()).toEqual({});
  });

  it("takes the wheel from the page when it edits, and has a crosshair cursor", async () => {
    mount();
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    const ev = new WheelEvent("wheel", { deltaY: -100, cancelable: true, bubbles: true });
    overlay().dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(overlay().style.cursor).toBe("crosshair");
  });

  it("is zoomable and ended by Escape", async () => {
    mount();
    await turnOn("Adjust on image");
    expect(rig.tool()?.zoomable).toBe(true);
    act(() => rig.tool()?.onEscape?.());
    expect(store().getState().mode).toBeNull();
    await waitFor(() => expect(rig.tool()).toBeNull());
    expect(button("Adjust on image").getAttribute("aria-pressed")).toBe("false");
  });
});

describe("the picker", () => {
  const press = (x: number, y = 150) => fireEvent.pointerDown(overlay(), { clientX: x, clientY: y, button: 0, pointerId: 1 });
  const release = (x: number, y = 150) => fireEvent.pointerUp(overlay(), { clientX: x, clientY: y, pointerId: 1 });

  it("marks the luminance of the pixel it is clicked on, and writes no param and no step", async () => {
    mount();
    await turnOn("Pick luminance");
    press(col(1));
    release(col(1));
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(0.52, 6));
    expect(bag()).toEqual({});
    expect(rig.commits).toEqual([]);
  });

  it("marks the mean of the colour under a dragged area, and stays on for the next pick", async () => {
    mount();
    await turnOn("Pick luminance");
    press(col(0), 20);
    fireEvent.pointerMove(overlay(), { clientX: col(1), clientY: 200, pointerId: 1 });
    release(col(1), 200);
    await waitFor(() => expect(store().getState().picked).toBeCloseTo((0.1 + 0.52) / 2, 6));
    press(col(2));
    release(col(2));
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(0.8, 6));
    expect(store().getState().mode).toBe("pick");
  });

  it("draws the dragged area in the theme's warning colour, the colour of the graph's pick line", async () => {
    mount();
    await turnOn("Pick luminance");
    press(col(0), 20);
    fireEvent.pointerMove(overlay(), { clientX: col(1), clientY: 200, pointerId: 1 });
    const box = screen.getByTestId("bc-pick-area");
    expect(box.style.border).toBe("1px dashed var(--color-warning)");
    expect(box.getAttribute("style")).not.toMatch(/rgb|#[0-9a-f]{3}/i);
    release(col(1), 200);
  });

  it("marks colour above 1 as it is, for the graph to hold", async () => {
    mount();
    await turnOn("Pick luminance");
    press(col(3));
    release(col(3));
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(1.5, 6));
  });

  it("ignores a press off the frame", async () => {
    mount();
    act(() => rig.overlay.setState({ rect: { x: 100, y: 50, w: 200, h: 100 } }));
    await turnOn("Pick luminance");
    press(20);
    release(20);
    await new Promise((r) => setTimeout(r, 30));
    expect(store().getState().picked).toBeNull();
  });

  it("is marked only while the picker is on, and goes with the tool: another tool, Escape, or the photo", async () => {
    mount();
    await turnOn("Pick luminance");
    press(col(1));
    release(col(1));
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(0.52, 6));
    fireEvent.click(button("Adjust on image"));
    expect(store().getState().picked).toBeNull();
    fireEvent.click(button("Pick luminance"));
    expect(store().getState().picked).toBeNull();
    cleanup();
    mount();
    await turnOn("Pick luminance");
    press(col(1));
    release(col(1));
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(0.52, 6));
    act(() => rig.tool()?.onEscape?.());
    expect(store().getState().picked).toBeNull();
    expect(store().getState().pickArea).toBeNull();
  });

  it("is measured again where it was picked when the frame is captured again", async () => {
    let grey = 0;
    const greys = [[0.1, 0.52, 0.8, 1.5], [0.2, 0.3, 0.4, 0.5]];
    mount({ frame: () => frameOf(4, 2, (x) => [greys[grey][x], greys[grey][x], greys[grey][x]]) });
    await turnOn("Pick luminance");
    press(col(1));
    release(col(1));
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(0.52, 6));
    grey = 1;
    await dragExposure(4, 20);
    expect(store().getState().picked).toBeCloseTo(0.52, 6);
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(0.3, 6));
  });

  it("follows the picked point through a zoom, because it is kept as a place in the image", async () => {
    // The image fills the 400 x 300 canvas at fit; zoomed 2x it is 800 wide, shifted 100 px left.
    const maps = (r: { x: number; y: number; w: number; h: number }) => ({
      toImage: (x: number, y: number) => ({ x: (x - r.x) / r.w, y: (y - r.y) / r.h }),
      toScreen: (u: number, v: number) => ({ x: r.x + u * r.w, y: r.y + v * r.h }),
    });
    let grey = [0.1, 0.52, 0.8, 1.5];
    mount({ frame: () => frameOf(4, 2, (x) => [grey[x], grey[x], grey[x]]) });
    act(() => rig.overlay.setState({ rect: RECT, ...maps(RECT) }));
    await turnOn("Pick luminance");
    press(col(1));
    release(col(1));
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(0.52, 6));
    // The picked point (image x 0.375) now sits at canvas x 200, over the window's third column.
    grey = [0.1, 0.2, 0.9, 1.5];
    act(() => rig.overlay.setState({ nonce: 2, ...maps({ x: -100, y: 0, w: 800, h: 300 }) }));
    await waitFor(() => expect(store().getState().picked).toBeCloseTo(0.9, 6));
  });

  it("drops a measurement that comes back for another photo", async () => {
    let settle!: (f: ReturnType<typeof frame>) => void;
    // With neither the overlay slot nor the panel mounted, nothing ends the tool for the new photo: only the photo check can drop it.
    rig = fakeApi({ displayTransform: BASE_CURVE_ID, frame: new Promise((r) => (settle = r)) });
    activate(rig.api);
    store().getState().setView({ rect: RECT, nonce: 1 });
    act(() => store().getState().setMode("pick"));
    render(React.createElement(rig.tool()!.overlay, { rect: RECT }));
    press(col(1));
    release(col(1));
    await waitFor(() => expect(rig.captures).toHaveLength(1));
    act(() => rig.develop.setState({ photoId: "p2" }));
    settle(frame());
    await sleep(40);
    expect(store().getState().picked).toBeNull();
  });

  it("has the app's colour picker cursor", async () => {
    mount();
    const asked: string[] = [];
    rig.api.cursors.resolve = (token: string) => (asked.push(token), "crosshair");
    await turnOn("Pick luminance");
    expect(asked).toContain("pick");
  });
});

describe("handing the canvas back", () => {
  it("ends the tool when another extension takes the canvas", async () => {
    mount();
    await turnOn("Adjust on image");
    act(() => rig.api.develop.setCanvasTool(null));
    await waitFor(() => expect(store().getState().mode).toBeNull());
  });

  it("ends the tool on leaving Develop, but not in a popped-out Develop window", async () => {
    mount();
    await turnOn("Adjust on image");
    act(() => rig.ui.setState({ activeModule: "library" }));
    await waitFor(() => expect(store().getState().mode).toBeNull());
    cleanup();
    window.history.replaceState({}, "", "/?detached=develop");
    mount();
    fireEvent.click(button("Pick luminance"));
    act(() => rig.ui.setState({ activeModule: "library" }));
    await new Promise((r) => setTimeout(r, 30));
    expect(store().getState().mode).toBe("pick");
  });

  it("ends the tool for another photo, and for another display transform", async () => {
    mount();
    await turnOn("Pick luminance");
    act(() => rig.develop.setState({ photoId: "p2" }));
    await waitFor(() => expect(store().getState().mode).toBeNull());
    cleanup();
    mount();
    fireEvent.click(button("Pick luminance"));
    act(() => rig.develop.getState().setParam("displayTransform", "rendering.aces"));
    await waitFor(() => expect(store().getState().mode).toBeNull());
  });

  it("ends the tool when the overlay leaves with Develop, and lets the canvas go", async () => {
    const { host } = mount();
    await turnOn("Adjust on image");
    host.unmount();
    expect(store().getState().mode).toBeNull();
    await waitFor(() => expect(rig.tool()).toBeNull());
  });

  it("forgets the picked luminance with the photo", async () => {
    mount();
    await turnOn("Pick luminance");
    act(() => store().getState().setPicked(0.3));
    act(() => rig.develop.setState({ photoId: "p2" }));
    await waitFor(() => expect(store().getState().picked).toBeNull());
  });

  it("registers its slot in the develop canvas overlay, and draws nothing itself", () => {
    mount();
    expect(rig.slots.map((s) => [s.id, s.slot])).toEqual([["base-curve.overlay", "develop-canvas-overlay"]]);
    expect(rig.slots[0].component).toBeTypeOf("function");
  });
});

describe("a notch waiting when the photo changes", () => {
  it("writes nothing to the next photo", async () => {
    mount();
    await turnOn("Adjust on image");
    fireEvent.pointerMove(overlay(), { clientX: col(1), clientY: 150, pointerId: 1 });
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    fireEvent.wheel(overlay(), { deltaY: -100 });
    expect(readNodes(p())[1][1]).toBeCloseTo(0.504, 9);
    const other = toBag(nodeFields([[0, 0], [0.3, 0.6], [1, 1]]));
    act(() => rig.develop.setState({ photoId: "p2", paramBag: other }));
    await new Promise((r) => setTimeout(r, 500));
    expect(rig.develop.getState().paramBag).toBe(other);
  });
});

describe("the curve it edits", () => {
  it("is the photo's bag, with strictly rising x after a run of notches", async () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.5, 0.5], [0.5 + 0.0105, 0.6], [1, 1]])) });
    await turnOn("Adjust on image");
    moveTo(col(1));
    await waitFor(() => expect(abscissa()).toBeCloseTo(0.52, 6));
    for (let i = 0; i < 30; i++) fireEvent.wheel(overlay(), { deltaY: i % 3 ? -100 : 100 });
    const n = readNodes(p());
    for (let k = 1; k < n.length; k++) expect(n[k][0]).toBeGreaterThan(n[k - 1][0]);
  });
});
