// @vitest-environment jsdom
// What History, presets and `slu` show for Base Curve's params: each declared
// display maps a stored value to what its panel control prints, and each step
// that writes several keys says what it did in one detail.

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { activate } from "../src/index";
import {
  FUSION_SELECT,
  LOOK_SELECT,
  PRESERVE_SELECT,
  SLIDERS,
  SPACE_SELECT,
  WORKFLOW_SELECT,
  displayOf,
  type SelectSpec,
} from "../src/panel/controls";
import { readBag, toBag } from "../src/panel/model";
import { nodeFields } from "../src/panel/nodes";
import { MAKER_PRESETS, presetLabel } from "../src/panel/presets";
import { BASE_CURVE_PARAMS } from "../src/params";
import { baseCurveTransform, BASE_CURVE_ID } from "../src/transform";
import type { ParamDisplay } from "../src/safelight";
import { fakeApi, type Rig, type RigOptions } from "./support/fake-api";

afterEach(cleanup);

const declared = (key: string) => baseCurveTransform().params?.find((d) => d.key === key);
const displayOfKey = (key: string): ParamDisplay => {
  const d = declared(key)?.display;
  expect(d, key).toBeDefined();
  return d as ParamDisplay;
};

describe("slider params", () => {
  it.each(Object.values(SLIDERS))("$key declares the mapping its slider shows", (spec) => {
    const d = displayOfKey(spec.key);
    expect(d.scale ?? 1).toBe(spec.scale);
    expect(d.offset ?? 0).toBe(spec.offset);
    expect(d.unit).toBe(spec.unit);
    const stored = (BASE_CURVE_PARAMS[spec.key].default as number) + 0;
    expect(stored * (d.scale ?? 1) + (d.offset ?? 0)).toBeCloseTo(displayOf(spec, stored), 9);
    const places = (String(spec.step).split(".")[1] ?? "").length;
    expect(d.decimals ?? places).toBe(places);
  });
});

describe("node coordinates", () => {
  it("show as a percent of the graph, to a tenth, for every node", () => {
    for (let k = 0; k < 20; k++) {
      for (const a of ["x", "y"]) {
        expect(displayOfKey(`n${k}${a}`)).toEqual({ scale: 100, unit: "%", decimals: 1 });
      }
    }
  });
});

describe("menu params", () => {
  const selects: [SelectSpec, string][] = [
    [WORKFLOW_SELECT, "workflow_mode"],
    [PRESERVE_SELECT, "preserve_colors"],
    [LOOK_SELECT, "color_look"],
    [FUSION_SELECT, "exposure_fusion"],
    [SPACE_SELECT, "color_space"],
  ];
  it.each(selects)("$0.label names its stored values as the menu does", (spec, key) => {
    expect(displayOfKey(key).options).toEqual([...spec.options]);
  });
});

let rig: Rig;
function mount(o: RigOptions = {}) {
  rig = fakeApi({ displayTransform: BASE_CURVE_ID, ...o });
  activate(rig.api);
  return render(React.createElement(rig.panels[0].component));
}
const select = (name: string) => screen.getByRole("combobox", { name }) as HTMLSelectElement;
const choose = (name: string, label: string) => {
  const o = within(select(name)).getAllByRole("option").find((x) => x.textContent === label) as HTMLOptionElement;
  fireEvent.change(select(name), { target: { value: o.value } });
};
const lastDetail = () => rig.details[rig.details.length - 1];

describe("commit detail", () => {
  it("says which node a drag moved, in the graph's percent", () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.5, 0.5], [1, 1]])) });
    act(() => rig.graph().onChange([{ x: 0, y: 0 }, { x: 0.6, y: 0.55 }, { x: 1, y: 1 }]));
    act(() => rig.graph().onSelect?.(1));
    act(() => rig.graph().onCommit("move"));
    expect(lastDetail()).toBe("Node 2: x 60%, y 55%");
  });

  it("gives the node count for an added node", () => {
    mount();
    act(() => rig.graph().onChange([{ x: 0, y: 0 }, { x: 0.25, y: 0.25 }, { x: 0.5, y: 0.5 }, { x: 1, y: 1 }]));
    act(() => rig.graph().onCommit("add"));
    expect(lastDetail()).toBe("4 nodes");
  });

  it("gives the node count for a curve reset", () => {
    mount({ bag: toBag(nodeFields([[0, 0], [0.2, 0.4], [0.7, 0.8], [1, 1]])) });
    act(() => rig.graph().onReset?.());
    expect(lastDetail()).toBe("3 nodes");
  });

  it("names the choice a menu made, though it wrote several keys", () => {
    mount({ bag: toBag({ workflow_mode: 0 }) });
    choose("Workflow mode", "Kinematic");
    expect(lastDetail()).toBe("Kinematic");
  });

  it("gives a preset's curve", () => {
    mount();
    const row = MAKER_PRESETS[0];
    const o = within(select("Presets")).getAllByRole("option").find((x) => x.textContent === presetLabel(row)) as HTMLOptionElement;
    fireEvent.change(select("Presets"), { target: { value: o.value } });
    expect(lastDetail()).toBe(`${readBag(rig.develop.getState().paramBag).node_count} nodes`);
  });

  it("gives the node a Node slider moved", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Node sliders" }));
    act(() => rig.graph().onSelect?.(1));
    const box = screen.getByRole("textbox", { name: "Node x value" }) as HTMLInputElement;
    fireEvent.change(box, { target: { value: "40" } });
    fireEvent.blur(box);
    expect(lastDetail()).toBe("Node 2 x 40%");
  });
});

describe("what Use Base Curve and Reset say", () => {
  it("name the method they wrote", async () => {
    mount({ displayTransform: null, defaultTransform: "rendering.aces" });
    fireEvent.click(screen.getByRole("button", { name: "Use Base Curve" }));
    await Promise.resolve();
    expect(lastDetail()).toBe("Cinematic DRT");
  });
});
