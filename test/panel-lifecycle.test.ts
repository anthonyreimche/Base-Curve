// @vitest-environment jsdom
// The extension's own lifecycle: deactivate with nothing activated or after
// a failed activate, and giving the canvas back when it stops.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../src/index";
import { store } from "../src/panel/store";
import { BASE_CURVE_ID } from "../src/transform";
import { RECT, fakeApi, type Rig } from "./support/fake-api";

let rig: Rig;
afterEach(cleanup);

describe("deactivate", () => {
  // First in the file, so no store has been made: a deactivate after an activate that failed early.
  it("does not throw when there was no store to end the tool in", () => {
    expect(() => deactivate()).not.toThrow();
  });

  it("ends a tool that is on, and gives the canvas back", () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    rig = fakeApi({ displayTransform: BASE_CURVE_ID, frame: null });
    activate(rig.api);
    render(React.createElement(rig.panels[0].component));
    fireEvent.click(screen.getByRole("button", { name: "Adjust on image" }));
    expect(rig.tool()).not.toBeNull();
    deactivate();
    expect(store().getState().mode).toBeNull();
    expect(rig.tool()).toBeNull();
    expect(rig.toolLog[rig.toolLog.length - 1]).toBeNull();
  });

  it("no longer holds the canvas for a mode set after it", () => {
    act(() => store().getState().setMode("pick"));
    expect(rig.tool()).toBeNull();
  });

  it("can be followed by an activate that holds the canvas again", () => {
    rig = fakeApi({ displayTransform: BASE_CURVE_ID, frame: null });
    activate(rig.api);
    act(() => store().getState().setMode("hover"));
    expect(rig.tool()).not.toBeNull();
    render(React.createElement(rig.tool()!.overlay, { rect: RECT }));
    act(() => store().getState().setMode(null));
    expect(rig.tool()).toBeNull();
  });
});
