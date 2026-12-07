// @vitest-environment jsdom
// The Base curve panel: the switch when the photo uses another transform and
// what it writes for each default method, the widgets of each workflow mode and
// their couplings, sliders writing live and committing on release, the presets
// menu, the automatic curve and the older-processing notice.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { activate } from "../src/index";
import { INACTIVE_HINT, NO_PREVIEW_NOTICE, OLDER_PROCESSING, isRawName, resetActive } from "../src/panel/Panel";
import { DEFAULT_METHOD_KEY, readBag, toBag } from "../src/panel/model";
import { nodeFields, readNodes } from "../src/panel/nodes";
import { GRAPH_SCALE_TIP, NODE_TIPS, SLIDERS } from "../src/panel/controls";
import { CAMERA_PRESETS, MAKER_PRESETS, presetLabel } from "../src/panel/presets";
import { store } from "../src/panel/store";
import { BASE_CURVE_ID } from "../src/transform";
import { fakeApi, type Rig, type RigOptions } from "./support/fake-api";

let rig: Rig;

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});
afterEach(cleanup);

function mount(o: RigOptions = {}) {
  rig = fakeApi({ displayTransform: BASE_CURVE_ID, ...o });
  activate(rig.api);
  return render(React.createElement(rig.panels[0].component));
}

const bag = () => rig.develop.getState().paramBag;
const p = () => readBag(bag());
const seed = (patch: object) => toBag({ ...patch });
const slider = (name: RegExp | string) => screen.getByRole("slider", { name });
/** The tooltip the Slider itself carries on its row, not one on a wrapper around it. */
const sliderTip = (name: RegExp | string) => slider(name).closest("[data-slider]")?.getAttribute("title") ?? null;
const querySlider = (name: RegExp | string) => screen.queryByRole("slider", { name });
const field = (label: string) => screen.getByRole("textbox", { name: `${label} value` }) as HTMLInputElement;
const select = (name: string) => screen.getByRole("combobox", { name }) as HTMLSelectElement;
const querySelect = (name: string) => screen.queryByRole("combobox", { name });
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const choose = (name: string, label: string) => {
  const s = select(name);
  const option = within(s).getAllByRole("option").find((o) => o.textContent === label);
  expect(option, `${name}: ${label}`).toBeTruthy();
  fireEvent.change(s, { target: { value: (option as HTMLOptionElement).value } });
};
const mode = (m: number) => seed({ workflow_mode: m, shadow_lift: m === 3 ? 0 : 1 });

describe("a photo on another transform", () => {
  it("offers Use Base Curve and no settings", () => {
    mount({ displayTransform: "rendering.aces" });
    expect(button("Use Base Curve").title).toBe(INACTIVE_HINT);
    expect(screen.queryByText(INACTIVE_HINT)).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("switches to Base Curve with the cinematic DRT's defaults as one step", () => {
    mount({ displayTransform: "rendering.aces" });
    fireEvent.click(button("Use Base Curve"));
    expect(rig.develop.getState().params.displayTransform).toBe(BASE_CURVE_ID);
    expect(rig.commits).toEqual(["Display transform"]);
    expect(p()).toMatchObject({ workflow_mode: 3, shadow_lift: 0, highlight_gain: 1, preserve_colors: 0, color_space: 2, look_opacity: 1, node_count: 3 });
    expect(readNodes(p())).toEqual([[0, 0], [0.5, 0.5], [1, 1]]);
    expect(screen.queryByRole("button", { name: "Use Base Curve" })).toBeNull();
  });

  it.each([
    ["kinematic", 1, 1],
    ["dynamic", 2, 1],
    ["cinematic", 3, 0],
  ])("starts the %s default method in mode %i", (method, workflow, lift) => {
    mount({ displayTransform: "rendering.aces" });
    rig.settings.set(DEFAULT_METHOD_KEY, method);
    fireEvent.click(button("Use Base Curve"));
    expect(p()).toMatchObject({ workflow_mode: workflow, shadow_lift: lift, preserve_colors: 0 });
    expect(rig.commits).toEqual(["Display transform"]);
  });

  it("starts the display method with the camera's curve, as _check_camera finds it", () => {
    mount({ displayTransform: "rendering.aces", exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7200" } });
    rig.settings.set(DEFAULT_METHOD_KEY, "display");
    fireEvent.click(button("Use Base Curve"));
    expect(p()).toMatchObject({ workflow_mode: 0, preserve_colors: 1, node_count: 18, color_space: 2, contrast_brilliance_power: 1, look_opacity: 1, use_rolloff: 0 });
    expect(rig.commits).toEqual(["Display transform"]);
  });

  it("starts the display method from the maker's curve, and neutral where it matches nothing", () => {
    mount({ displayTransform: "rendering.aces", exif: { cameraMake: "Hasselblad", cameraModel: "X2D" } });
    rig.settings.set(DEFAULT_METHOD_KEY, "display");
    fireEvent.click(button("Use Base Curve"));
    expect(p().node_count).toBe(MAKER_PRESETS[1].nodes.length);
  });

  it("starts the display method for a Nikon the camera list skips from the maker list's nikon like", () => {
    mount({ displayTransform: "rendering.aces", exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D750" } });
    rig.settings.set(DEFAULT_METHOD_KEY, "display");
    fireEvent.click(button("Use Base Curve"));
    expect(p().node_count).toBe(MAKER_PRESETS[4].nodes.length);
  });

  it("follows the Preferences default for a photo without a pick", () => {
    mount({ displayTransform: null });
    expect(button("Use Base Curve").title).toBe(INACTIVE_HINT);
    act(() => {
      rig.pipelines.length; // the transform is registered by activate
      rig.defaultTransform.setState({ activeId: BASE_CURVE_ID });
    });
    expect(screen.queryByRole("button", { name: "Use Base Curve" })).toBeNull();
  });
});

describe("the settings, in upstream's order", () => {
  it("lays out the cinematic DRT as the table says", () => {
    mount();
    const names = screen.getAllByRole("slider").map((s) => s.getAttribute("aria-label"));
    expect(names).toEqual(["Graph scale", "Highlights", "Contrast", "Saturation", "Balance", "Hue/sat", "Roll-off"]);
    expect(select("Workflow mode").value).toBe("3");
    expect(querySelect("Preserve colours")).toBeNull();
    expect(querySlider("Shadows")).toBeNull();
  });

  it("shows the display method's preserve colours and none of the scene sliders", () => {
    mount({ bag: mode(0) });
    expect(select("Preserve colours")).toBeTruthy();
    expect(screen.getAllByRole("slider").map((s) => s.getAttribute("aria-label"))).toEqual(["Graph scale"]);
  });

  it("shows the shadow correction in kinematic and dynamic and not the contrast", () => {
    for (const m of [1, 2]) {
      cleanup();
      mount({ bag: mode(m) });
      expect(querySlider("Shadows")).toBeTruthy();
      expect(querySlider(/^Contrast/)).toBeNull();
      expect(querySelect("Preserve colours")).toBeNull();
    }
  });

  it("shows the look opacity from the first look and the fusion's shift and bias with fusion on", () => {
    mount();
    expect(querySlider("Look opacity")).toBeNull();
    expect(querySlider("Shift")).toBeNull();
    choose("Colour look", "Portrait");
    expect(querySlider("Look opacity")).toBeTruthy();
    choose("Fusion", "Two exposures");
    expect(querySlider("Shift")).toBeTruthy();
    expect(querySlider("Bias")).toBeTruthy();
    choose("Fusion", "None");
    expect(querySlider("Shift")).toBeNull();
  });

  it("labels in upstream's words and Canadian spelling, and no program's name", () => {
    mount({ bag: mode(0) });
    expect(select("Preserve colours")).toBeTruthy();
    expect(select("Colour look")).toBeTruthy();
    cleanup();
    mount();
    fireEvent.click(button(/show gamut and options/i));
    expect(select("Colour space")).toBeTruthy();
    const text = document.body.innerHTML.toLowerCase().replace(/var\(--color-[a-z0-9-]+\)/g, "");
    expect(text).not.toMatch(/darktable|ansel|color/);
  });

  it("carries upstream's tooltips on the controls", () => {
    mount();
    expect(select("Workflow mode").title).toBe("Sets the tone-mapping method applied after the curve.");
    expect(sliderTip("Highlights")).toMatch(/^Highlight gain, in percent\. Adjusts the gain before tone mapping/);
    expect(sliderTip("Graph scale")).toBe(GRAPH_SCALE_TIP);
    expect(select("Fusion").title).toMatch(/linear scene light/);
    cleanup();
    mount({ bag: mode(0) });
    expect(select("Fusion").title).toMatch(/compress a high dynamic range. It works best on a photo exposed for the highlights/);
  });
});

describe("what each menu's label heads", () => {
  /** Whether `a` comes before `b` in the panel. */
  const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  const allBetween = (from: Element, to: Element | null, items: Element[]) =>
    items.every((el) => before(from, el) && (to === null || before(el, to)));

  it("keeps the method's sliders under Workflow mode, above Colour look and Fusion", () => {
    mount({ bag: mode(1) });
    const method = ["Highlights", "Shadows", "Saturation", "Balance", "Hue/sat", "Roll-off"].map((n) => slider(n));
    expect(allBetween(select("Workflow mode"), select("Colour look"), method)).toBe(true);
    cleanup();
    mount();
    expect(allBetween(select("Workflow mode"), select("Colour look"), [slider("Highlights"), slider(/^Contrast/)])).toBe(true);
  });

  it("keeps the look opacity under Colour look and only Shift and Bias under Fusion", () => {
    mount({ bag: mode(2) });
    choose("Colour look", "Portrait");
    choose("Fusion", "Two exposures");
    expect(allBetween(select("Colour look"), select("Fusion"), [slider("Look opacity")])).toBe(true);
    const underFusion = screen.getAllByRole("slider").filter((el) => before(select("Fusion"), el));
    expect(underFusion.map((el) => el.getAttribute("aria-label"))).toEqual(["Shift", "Bias"]);
  });

  it("puts Graph scale right under the graph it scales", () => {
    mount();
    const graph = screen.getByRole("application", { name: "Base curve" });
    const scale = slider("Graph scale");
    expect(before(graph, scale)).toBe(true);
    expect(before(scale, button("Auto curve"))).toBe(true);
  });
});

describe("the panel's inset", () => {
  // Core panels lay their content out 12 px in from the panel's edges (Basic's px-3 py-3).
  it("pads the settings 12 px in from the panel's edges, as core panels do", () => {
    const { container } = mount();
    expect((container.firstElementChild as HTMLElement).style.padding).toBe("12px");
  });

  it("pads Use Base Curve the same way", () => {
    const { container } = mount({ displayTransform: "rendering.aces" });
    expect((container.firstElementChild as HTMLElement).style.padding).toBe("12px");
    expect(within(container.firstElementChild as HTMLElement).getByRole("button", { name: "Use Base Curve" })).toBeTruthy();
  });
});

describe("the older processing badge", () => {
  it("shows for a photo on processing version 1 and not on 2", () => {
    mount({ processVersion: 1 });
    expect(screen.getByText("Older processing").closest("span[title]")?.getAttribute("title")).toBe(OLDER_PROCESSING);
    expect(screen.queryByText(OLDER_PROCESSING)).toBeNull();
    cleanup();
    mount({ processVersion: 2 });
    expect(screen.queryByText("Older processing")).toBeNull();
  });
});

describe("sliders", () => {
  it("write live as upstream shows them, and commit once on release", () => {
    mount();
    fireEvent.change(slider("Highlights"), { target: { value: "25" } });
    expect(p().highlight_gain).toBeCloseTo(1.25, 9);
    fireEvent.change(slider("Highlights"), { target: { value: "30" } });
    expect(p().highlight_gain).toBeCloseTo(1.3, 9);
    expect(rig.commits).toEqual([]);
    fireEvent.mouseUp(slider("Highlights"));
    expect(rig.commits).toEqual(["Base Curve highlights"]);
  });

  it("name each step after the slider that wrote it", () => {
    mount({ bag: seed({ workflow_mode: 1, exposure_fusion: 1, color_look: 2 }) });
    fireEvent.click(button(/show gamut and options/i));
    const names = screen
      .getAllByRole("slider")
      .map((s) => s.getAttribute("aria-label") ?? "")
      .filter((n) => n !== "Graph scale");
    expect(names).toEqual(expect.arrayContaining(["Shift", "Bias", "Highlights", "Hue/sat", "Smoothness", "Limit M"]));
    for (const n of names) {
      fireEvent.doubleClick(slider(n));
      fireEvent.mouseUp(slider(n));
    }
    expect([...new Set(rig.commits)].sort()).toEqual(names.map((n) => `Base Curve ${n.charAt(0).toLowerCase()}${n.slice(1)}`).sort());
  });

  it("show the percent scalings: gain from 100 %, contrast from 400, look opacity as is", () => {
    mount({ bag: seed({ highlight_gain: 1.5, contrast_brilliance_power: 1.25, ucs_saturation_balance: 0.2 }) });
    expect(field("Highlights").value).toBe("+50");
    expect(field("Contrast").value).toBe("+100");
    expect(field("Balance").value).toBe("+20");
    fireEvent.change(slider("Contrast"), { target: { value: "-100" } });
    expect(p().contrast_brilliance_power).toBeCloseTo(0.75, 9);
  });

  it("reset on a double-click to the effective default", () => {
    mount({ bag: seed({ workflow_mode: 1, shadow_lift: 0.4, ucs_saturation_balance: -0.3, exposure_fusion: 1, exposure_bias: 0.2 }) });
    fireEvent.doubleClick(slider("Shadows"));
    expect(p().shadow_lift).toBe(1);
    fireEvent.doubleClick(slider("Balance"));
    expect(p().ucs_saturation_balance).toBeCloseTo(0.2, 9);
    fireEvent.doubleClick(slider("Bias"));
    expect(p().exposure_bias).toBe(1);
    expect(rig.commits).toEqual(["Base Curve shadows", "Base Curve balance", "Base Curve bias"]);
  });

  it("name the methods as the Workflow mode menu does, never by number, and carry no colour-science jargon", () => {
    for (const spec of Object.values(SLIDERS)) {
      expect(`${spec.label} ${spec.tip}`, spec.key).not.toMatch(/\bmodes? \d|\bUCS\b/);
    }
    expect(SLIDERS.ucs_saturation_balance.tip).toContain("Kinematic and Dynamic");
    expect(SLIDERS.ucs_saturation_balance.tip).toContain("Cinematic DRT");
  });

  it("accept a typed number past the soft range, up to the hard range", () => {
    mount();
    fireEvent.change(field("Highlights"), { target: { value: "95" } });
    fireEvent.blur(field("Highlights"));
    expect(p().highlight_gain).toBeCloseTo(1.95, 9);
    fireEvent.change(field("Highlights"), { target: { value: "400" } });
    fireEvent.blur(field("Highlights"));
    expect(p().highlight_gain).toBe(2);
    expect(rig.commits).toEqual(["Base Curve highlights", "Base Curve highlights"]);
  });

  it("show their value snapped to the step, not past it", () => {
    mount({ bag: seed({ color_look: 2, look_opacity: 0.2946, exposure_fusion: 1, exposure_bias: 0.123456 }) });
    expect(field("Look opacity").value).toBe("+29");
    expect(field("Bias").value).toBe("+0.12");
    expect(p().look_opacity).toBe(0.2946);
  });

  it("sit in groups of their own, closer together than the controls around them", () => {
    mount({ bag: seed({ workflow_mode: 1, color_look: 2, exposure_fusion: 1 }) });
    const group = (name: string) => slider(name).closest("[data-gap]");
    expect(group("Shadows")?.getAttribute("data-gap")).toBe("2");
    expect(group("Shadows")).toBe(group("Saturation"));
    expect(group("Shadows")).toBe(group("Roll-off"));
    expect(group("Look opacity")?.getAttribute("data-gap")).toBe("2");
    expect(group("Look opacity")).not.toBe(group("Shadows"));
    expect(group("Shift")?.getAttribute("data-gap")).toBe("2");
    expect(group("Shift")).toBe(group("Bias"));
    expect(group("Shift")).not.toBe(group("Saturation"));
    expect(group("Shift")?.parentElement?.closest("[data-gap]")?.getAttribute("data-gap")).toBe("6");
    fireEvent.click(button(/show gamut and options/i));
    expect(group("Limit Y")?.getAttribute("data-gap")).toBe("2");
    expect(group("Limit Y")).toBe(group("Smoothness"));
  });

  it("the scale for graph is the graph's own, written to no param and committing nothing", () => {
    mount();
    fireEvent.change(slider("Graph scale"), { target: { value: "12" } });
    fireEvent.mouseUp(slider("Graph scale"));
    expect(store().getState().graphScale).toBe(12);
    expect(rig.commits).toEqual([]);
    expect(Object.keys(bag())).toEqual([]);
  });
});

describe("switching the workflow mode", () => {
  it("from display to a scene method resets the curve and sliders as one step, preserve colours stored as none", () => {
    mount({ bag: seed({ ...nodeFields([[0, 0], [0.3, 0.6], [1, 1]]), workflow_mode: 0, preserve_colors: 1, color_look: 3, look_opacity: 0.4 }) });
    choose("Workflow mode", "Kinematic");
    expect(p()).toMatchObject({ workflow_mode: 1, preserve_colors: 0, shadow_lift: 1, highlight_gain: 1, color_look: 0, look_opacity: 1, node_count: 3 });
    expect(readNodes(p())).toEqual([[0, 0], [0.5, 0.5], [1, 1]]);
    expect(rig.commits).toEqual(["Base Curve workflow mode"]);
    expect(querySelect("Preserve colours")).toBeNull();
  });

  it("does it every time, not only the first", () => {
    mount({ bag: mode(1) });
    choose("Workflow mode", "Display");
    fireEvent.change(slider("Graph scale"), { target: { value: "0" } });
    act(() => rig.develop.getState().setDynParams(seed({ ...nodeFields([[0, 0], [0.2, 0.7], [1, 1]]) })));
    choose("Workflow mode", "Dynamic");
    expect(readNodes(p())).toEqual([[0, 0], [0.5, 0.5], [1, 1]]);
  });

  it("to the cinematic DRT zeroes the shadow correction and the roll-off, and out of it restores the shadow correction", () => {
    mount({ bag: seed({ workflow_mode: 1, shadow_lift: 0.8, use_rolloff: 0.5 }) });
    choose("Workflow mode", "Cinematic DRT");
    expect(p()).toMatchObject({ shadow_lift: 0, use_rolloff: 0 });
    choose("Workflow mode", "Dynamic");
    expect(p().shadow_lift).toBe(1);
  });

  it("writes only the values it changes, so History lists no unchanged node or setting", () => {
    mount();
    choose("Workflow mode", "Kinematic");
    expect(Object.keys(bag()).sort()).toEqual([`${BASE_CURVE_ID}.shadow_lift`, `${BASE_CURVE_ID}.workflow_mode`]);
    cleanup();
    mount({ bag: seed({ ...nodeFields([[0, 0], [0.3, 0.6], [1, 1]]), workflow_mode: 0 }) });
    const before = { ...bag() };
    choose("Workflow mode", "Dynamic");
    const written = Object.keys(bag()).filter((k) => bag()[k] !== before[k]);
    expect(written.sort()).toEqual([`${BASE_CURVE_ID}.n1x`, `${BASE_CURVE_ID}.n1y`, `${BASE_CURVE_ID}.shadow_lift`, `${BASE_CURVE_ID}.workflow_mode`].sort());
  });

  it("to display keeps the scene sliders in the bag and hides them", () => {
    mount({ bag: seed({ workflow_mode: 1, highlight_gain: 0.7 }) });
    choose("Workflow mode", "Display");
    expect(p()).toMatchObject({ workflow_mode: 0, highlight_gain: 0.7 });
    expect(querySlider("Highlights")).toBeNull();
    expect(select("Preserve colours")).toBeTruthy();
  });

  it("the first colour look sets the opacity to 1, and later ones leave it", () => {
    mount({ bag: seed({ look_opacity: 0.3 }) });
    choose("Colour look", "Vibrant");
    expect(p()).toMatchObject({ color_look: 3, look_opacity: 1 });
    fireEvent.change(slider("Look opacity"), { target: { value: "40" } });
    choose("Colour look", "Neutral");
    choose("Colour look", "Soft");
    expect(p().look_opacity).toBeCloseTo(0.4, 9);
    expect(rig.commits.filter((c) => c === "Base Curve colour look")).toHaveLength(3);
  });

  it("changes the colour space, preserve colours and fusion as one step each", () => {
    mount({ bag: mode(0) });
    choose("Preserve colours", "Max RGB");
    expect(p().preserve_colors).toBe(2);
    choose("Fusion", "Three exposures");
    expect(p().exposure_fusion).toBe(2);
    expect(rig.commits).toEqual(["Base Curve preserve colours", "Base Curve fusion"]);
  });
});

describe("Gamut and options", () => {
  it("starts closed, opens and closes, and remembers across a remount", () => {
    mount();
    expect(querySlider("Smoothness")).toBeNull();
    fireEvent.click(button(/show gamut and options/i));
    expect(rig.settings.get("gamutOpen")).toBe(true);
    for (const l of ["Smoothness", "Purity", "Threshold C", "Threshold M", "Threshold Y", "Limit C", "Limit M", "Limit Y"]) {
      expect(querySlider(l), l).toBeTruthy();
    }
    expect(select("Colour space").value).toBe("2");
    expect(select("Default method").value).toBe("cinematic");
    cleanup();
    render(React.createElement(rig.panels[0].component));
    expect(querySlider("Smoothness")).toBeTruthy();
    fireEvent.click(button(/hide gamut and options/i));
    expect(rig.settings.get("gamutOpen")).toBe(false);
  });

  it("holds the gamut sliders for the scene methods only, with the default method always there", () => {
    mount({ bag: mode(0) });
    fireEvent.click(button(/show gamut and options/i));
    expect(querySlider("Smoothness")).toBeNull();
    expect(querySelect("Colour space")).toBeNull();
    expect(select("Default method")).toBeTruthy();
  });

  it("writes the default method to the settings, which writes no param and no step", () => {
    mount();
    fireEvent.click(button(/show gamut and options/i));
    choose("Default method", "Display");
    expect(rig.settings.get(DEFAULT_METHOD_KEY)).toBe("display");
    expect(rig.commits).toEqual([]);
    expect(Object.keys(bag())).toEqual([]);
  });

  it("sets the gamut sliders to upstream's defaults on a double-click", () => {
    mount({ bag: seed({ gamut_limit_m: 0.9, gamut_threshold_c: 0.5 }) });
    fireEvent.click(button(/show gamut and options/i));
    fireEvent.doubleClick(slider("Limit M"));
    fireEvent.doubleClick(slider("Threshold C"));
    expect(p()).toMatchObject({ gamut_limit_m: 0.3, gamut_threshold_c: 0.15 });
  });
});

describe("the presets menu", () => {
  const options = () => within(select("Presets")).getAllByRole("option").map((o) => o.textContent);
  const pickPreset = (name: string) => {
    const o = within(select("Presets")).getAllByRole("option").find((x) => x.textContent === name) as HTMLOptionElement;
    fireEvent.change(select("Presets"), { target: { value: o.value } });
  };

  it("lists the 18 maker presets and only the camera presets that match the photo", () => {
    mount({ exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7200" } });
    const list = options();
    expect(list.slice(1)).toEqual(["Nikon D7200", ...MAKER_PRESETS.map(presetLabel)]);
  });

  it("names every preset in sentence case, with the makers' own capitals", () => {
    expect(MAKER_PRESETS.map(presetLabel)).toEqual([
      "Cubic spline",
      "Neutral",
      "Canon EOS like",
      "Canon EOS like alternate",
      "Nikon like",
      "Nikon like alternate",
      "Sony Alpha like",
      "Pentax like",
      "Ricoh like",
      "Olympus like",
      "Olympus like alternate",
      "Panasonic like",
      "Leica like",
      "Kodak EasyShare like",
      "Konica Minolta like",
      "Samsung like",
      "Fujifilm like",
      "Nokia like",
    ]);
    expect(CAMERA_PRESETS.map(presetLabel)).toContain("Nikon D7500");
    for (const r of CAMERA_PRESETS) expect(presetLabel(r).toLowerCase(), r.name).toBe(r.name.toLowerCase());
    mount({ exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7500" } });
    expect(options()).toContain("Nikon D7500");
    expect(options()).not.toContain("NIKON D7500");
  });

  it("lists no camera presets for an unlisted camera, and matches whole strings in any case", () => {
    mount({ exif: { cameraMake: "Sony", cameraModel: "ILCE-7M5" } });
    expect(options().slice(1)).toEqual(MAKER_PRESETS.map(presetLabel));
    cleanup();
    mount({ exif: { cameraMake: "nikon corporation", cameraModel: "nikon d750" } });
    expect(options()).toContain("Nikon D750");
    cleanup();
    mount({ exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7200 II" } });
    expect(options()).not.toContain("Nikon D7200");
  });

  it("applies a preset's whole struct as one step: display, luminance, the zero tail, stops and bias 1", () => {
    mount({ exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7200" }, bag: seed({ highlight_gain: 1.4, color_look: 2, look_opacity: 0.5, use_rolloff: 0.3, exposure_fusion: 1, exposure_stops: 2 }) });
    pickPreset("Nikon D7200");
    expect(p()).toMatchObject({
      node_count: 18,
      curve_type: 0,
      workflow_mode: 0,
      preserve_colors: 1,
      exposure_fusion: 0,
      exposure_stops: 1,
      exposure_bias: 1,
      highlight_gain: 0,
      shadow_lift: 0,
      color_space: 0,
      color_look: 0,
      look_opacity: 0,
      use_rolloff: 0,
    });
    expect(readNodes(p())[1][0]).toBeCloseTo(CAMERA_PRESETS[3].nodes[1][0], 9);
    expect(rig.commits).toEqual(["Base Curve preset: Nikon D7200"]);
    expect(select("Workflow mode").value).toBe("0");
  });

  it("applies a maker preset the same way", () => {
    mount();
    pickPreset("Neutral");
    expect(p()).toMatchObject({ node_count: 6, workflow_mode: 0, preserve_colors: 1 });
    expect(rig.commits).toEqual(["Base Curve preset: Neutral"]);
  });

  // The README says so: a preset is upstream's whole struct, and a scene method taken after it keeps its
  // colour space and gamut fields, where Reset and Use Base Curve write Rec.2020 and the gamut defaults.
  it("leaves sRGB and zero gamut fields in place when a scene method is chosen after it", () => {
    mount();
    pickPreset("Sony Alpha like");
    expect(p()).toMatchObject({ color_space: 0, gamut_threshold_c: 0, gamut_limit_c: 0 });
    choose("Workflow mode", "Kinematic");
    expect(p()).toMatchObject({ workflow_mode: 1, color_space: 0, gamut_threshold_c: 0, gamut_limit_c: 0 });
  });
});

describe("the automatic curve", () => {
  const stubDecode = () => {
    const pixels = new Uint8ClampedArray(16 * 4);
    for (let i = 0; i < 16; i++) pixels.set([i * 16, i * 16, i * 16, 255], i * 4);
    Object.assign(globalThis, {
      createImageBitmap: async () => ({ width: 4, height: 4, close: () => undefined }),
      OffscreenCanvas: class {
        getContext() {
          return { drawImage: () => undefined, getImageData: () => ({ data: pixels }) };
        }
      },
    });
  };
  const blob = () => new Blob(["jpeg"]);

  it("writes five monotone Hermite nodes for a scene method, as one step", async () => {
    stubDecode();
    mount({ preview: blob() });
    await act(async () => fireEvent.click(button("Auto curve")));
    await waitFor(() => expect(rig.commits).toEqual(["Base Curve auto curve"]));
    expect(p()).toMatchObject({ node_count: 5, curve_type: 2 });
    const n = readNodes(p());
    expect(n[0]).toEqual([0, 0]);
    expect(n[4]).toEqual([1, 1]);
    for (let k = 1; k < 5; k++) expect(n[k][0]).toBeGreaterThan(n[k - 1][0]);
  });

  it("writes seven nodes for the display method, and the bright variant is its own step", async () => {
    stubDecode();
    mount({ preview: blob(), bag: mode(0) });
    await waitFor(() => expect(button("Auto curve").disabled).toBe(false));
    await act(async () => fireEvent.click(button("Bright scene")));
    await waitFor(() => expect(rig.commits).toEqual(["Base Curve bright scene"]));
    expect(p()).toMatchObject({ node_count: 7, curve_type: 2 });
  });

  it("is disabled, with a tooltip, for a photo that is not a RAW, without reading any file", () => {
    mount({ preview: blob(), filename: "IMG_0001.JPG" });
    expect(button("Auto curve").disabled).toBe(true);
    expect(button("Auto curve").title).toMatch(/no embedded preview/);
    expect(button("Bright scene").disabled).toBe(true);
    expect(rig.previewReads).toEqual([]);
  });

  it("is disabled, with a tooltip, where this Safelight can't read the preview", () => {
    mount({ preview: "missing" });
    expect(button("Auto curve").disabled).toBe(true);
    expect(button("Auto curve").title).toMatch(/can't read/);
  });

  it("knows a RAW by its file type", () => {
    for (const name of ["a.NEF", "b.cr3", "C.Dng", "d.raf", "e.ARW"]) expect(isRawName(name), name).toBe(true);
    for (const name of ["a.jpg", "b.tif", "c.heic", "noext", "d.nef.jpg", ""]) expect(isRawName(name), name).toBe(false);
  });

  it("reads nothing from the file when the panel opens or the photo changes, and enables both buttons from the file type", async () => {
    mount({ preview: blob() });
    expect(button("Auto curve").disabled).toBe(false);
    expect(button("Bright scene").disabled).toBe(false);
    act(() => rig.develop.setState({ photoId: "p2" }));
    await act(async () => void (await Promise.resolve()));
    expect(rig.previewReads).toEqual([]);
  });

  it("reads the preview on the click, once", async () => {
    stubDecode();
    mount({ preview: blob() });
    await act(async () => fireEvent.click(button("Auto curve")));
    await waitFor(() => expect(rig.commits.length).toBe(1));
    expect(rig.previewReads).toEqual(["p1"]);
  });

  it("says so and changes nothing when the click finds no preview, and keeps the buttons for another try", async () => {
    mount({ preview: null });
    await act(async () => fireEvent.click(button("Auto curve")));
    await waitFor(() => expect(rig.notices).toEqual([NO_PREVIEW_NOTICE]));
    expect(rig.commits).toEqual([]);
    expect(bag()).toEqual({});
    expect(button("Auto curve").disabled).toBe(false);
  });

  it("says so, and changes nothing, when the preview can't be decoded or the read fails", async () => {
    Object.assign(globalThis, { createImageBitmap: async () => Promise.reject(new Error("bad jpeg")) });
    mount({ preview: blob() });
    await act(async () => fireEvent.click(button("Auto curve")));
    await waitFor(() => expect(rig.notices).toHaveLength(1));
    expect(rig.commits).toEqual([]);
    expect(button("Bright scene").disabled).toBe(false);
  });

  it("stays quiet on a build with no notices rather than failing", async () => {
    mount({ preview: null, notify: "missing" });
    await act(async () => fireEvent.click(button("Auto curve")));
    await act(async () => void (await Promise.resolve()));
    expect(rig.commits).toEqual([]);
    expect(rig.notices).toEqual([]);
  });

  it("drops the notice, as it drops a result, for a photo that has changed since the click", async () => {
    mount({ preview: new Promise<Blob | null>((r) => setTimeout(() => r(null), 20)) });
    fireEvent.click(button("Auto curve"));
    act(() => rig.develop.setState({ photoId: "p2" }));
    await new Promise((r) => setTimeout(r, 60));
    expect(rig.notices).toEqual([]);
    expect(rig.commits).toEqual([]);
  });

  it("drops a result for a photo that has changed since the click", async () => {
    stubDecode();
    mount({ preview: blob() });
    await waitFor(() => expect(button("Auto curve").disabled).toBe(false));
    fireEvent.click(button("Auto curve"));
    act(() => rig.develop.setState({ photoId: "p2" }));
    await act(async () => void (await Promise.resolve()));
    expect(rig.commits).toEqual([]);
  });
});

describe("the panel's words", () => {
  it("name no other program, in its text, tooltips or labels", () => {
    mount({ displayTransform: "rendering.aces" });
    cleanup();
    mount({ bag: mode(1) });
    fireEvent.click(button("Node sliders"));
    fireEvent.click(button(/show gamut and options/i));
    const words = [
      document.body.textContent ?? "",
      ...Array.from(document.body.querySelectorAll("[title],[aria-label]")).flatMap((el) => [el.getAttribute("title") ?? "", el.getAttribute("aria-label") ?? ""]),
      INACTIVE_HINT,
      OLDER_PROCESSING,
    ].join("\n");
    expect(words).not.toMatch(/darktable|ansel|libre|lightroom|capture one|dt-lab/i);
    expect(words.length).toBeGreaterThan(500);
  });
});

describe("the open photo's record", () => {
  it("is read through the core's accessor, never by selecting from the catalogue's photo list", () => {
    mount();
    expect(rig.catalogSelects.count).toBe(0);
    act(() => rig.catalog.setState((s) => ({ photos: [...s.photos, { id: "p9", filename: "x.NEF", exif: {} }] })));
    expect(rig.catalogSelects.count).toBe(0);
  });

  it("still gives the camera's presets and Auto curve for the open photo", () => {
    mount({ exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7200" } });
    expect(within(select("Presets")).getByRole("option", { name: "Nikon D7200" })).toBeTruthy();
  });
});

describe("the on-image buttons", () => {
  it("end the tool when the panel closes", () => {
    const view = mount();
    fireEvent.click(button("Adjust on image"));
    expect(rig.tool()).not.toBeNull();
    view.unmount();
    expect(store().getState().mode).toBeNull();
    expect(rig.tool()).toBeNull();
  });

  it("toggle the picker and scroll on image, one at a time, holding the canvas tool", () => {
    mount();
    expect(button("Pick luminance").getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(button("Pick luminance"));
    expect(store().getState().mode).toBe("pick");
    expect(rig.tool()).not.toBeNull();
    fireEvent.click(button("Adjust on image"));
    expect(store().getState().mode).toBe("hover");
    expect(button("Pick luminance").getAttribute("aria-pressed")).toBe("false");
    expect(button("Adjust on image").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button("Adjust on image"));
    expect(store().getState().mode).toBeNull();
    expect(rig.tool()).toBeNull();
  });

  it("are disabled with a tooltip where Safelight can't capture the scene", () => {
    mount({ frame: "missing" });
    expect(button("Pick luminance").disabled).toBe(true);
    expect(button("Adjust on image").disabled).toBe(true);
    expect(button("Pick luminance").title).toMatch(/can't measure the scene/);
  });
});

describe("the node sliders", () => {
  it("show behind the eye toggle for the selected node, and write x between its neighbours", () => {
    mount();
    expect(querySlider("Node x")).toBeNull();
    fireEvent.click(button("Node sliders"));
    expect(field("Node x").value).toBe("+50");
    fireEvent.change(slider("Node x"), { target: { value: "99.99" } });
    fireEvent.mouseUp(slider("Node x"));
    expect(readNodes(p())[1][0]).toBeCloseTo(1 - 1e-3, 9);
    fireEvent.change(slider("Node y"), { target: { value: "70" } });
    fireEvent.mouseUp(slider("Node y"));
    expect(readNodes(p())[1][1]).toBeCloseTo(0.7, 9);
    expect(rig.commits).toEqual(["Base Curve node x", "Base Curve node y"]);
  });

  it("follow the node last selected when none is", () => {
    mount({ bag: seed(nodeFields([[0, 0], [0.2, 0.3], [0.6, 0.7], [1, 1]])) });
    fireEvent.click(button("Node sliders"));
    act(() => store().getState().setSelected(2));
    act(() => store().getState().setSelected(-1));
    expect(field("Node x").value).toBe("+60");
    expect(field("Node y").value).toBe("+70");
  });

  it("carry their tooltips on the sliders themselves", () => {
    mount();
    fireEvent.click(button("Node sliders"));
    expect(sliderTip("Node x")).toBe(`Node x, in percent. ${NODE_TIPS.x}`);
    expect(sliderTip("Node y")).toBe(`Node y, in percent. ${NODE_TIPS.y}`);
  });

  it("write only the coordinate that moved, so History lists no unchanged node", () => {
    mount();
    fireEvent.click(button("Node sliders"));
    fireEvent.change(slider("Node y"), { target: { value: "70" } });
    expect(Object.keys(bag())).toEqual([`${BASE_CURVE_ID}.n1y`]);
  });

  it("show a node's position snapped to the slider's step", () => {
    mount({ bag: seed(nodeFields([[0, 0], [0.12345, 0.5], [1, 1]])) });
    fireEvent.click(button("Node sliders"));
    act(() => store().getState().setSelected(1));
    expect(field("Node x").value).toBe("+12.3");
    expect(readNodes(p())[1][0]).toBe(0.12345);
  });
});

describe("Reset", () => {
  it("writes the default method's values as one step", () => {
    mount({ bag: seed({ ...nodeFields([[0, 0], [0.3, 0.8], [1, 1]]), highlight_gain: 1.6, workflow_mode: 1 }) });
    act(() => resetActive());
    expect(p()).toMatchObject({ workflow_mode: 3, shadow_lift: 0, highlight_gain: 1 });
    expect(readNodes(p())).toEqual([[0, 0], [0.5, 0.5], [1, 1]]);
    expect(rig.commits).toEqual(["Reset Base Curve"]);
  });

  it("names its step after the panel's header, the extension's name", () => {
    mount({ bag: seed({ highlight_gain: 1.6 }) });
    act(() => resetActive());
    expect(rig.commits).toEqual([`Reset ${rig.panels[0].title}`]);
    expect(rig.panels[0].title).toBe("Base Curve");
  });

  it("writes only the values that differ from what the photo holds", () => {
    mount({ bag: seed({ highlight_gain: 1.6 }) });
    act(() => resetActive());
    expect(bag()).toEqual({ [`${BASE_CURVE_ID}.highlight_gain`]: 1 });
  });

  it("runs the camera's auto-apply in the display method", () => {
    mount({ exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7000" }, bag: mode(3) });
    rig.settings.set(DEFAULT_METHOD_KEY, "display");
    act(() => resetActive());
    expect(p()).toMatchObject({ workflow_mode: 0, node_count: 8 });
  });

  it("does nothing for a photo on another transform", () => {
    mount({ displayTransform: "rendering.aces" });
    act(() => resetActive());
    expect(rig.commits).toEqual([]);
    expect(bag()).toEqual({});
  });

  it("is the panel's onReset", () => {
    mount();
    expect(rig.panels[0].onReset).toBe(resetActive);
    expect(rig.panels[0].modules).toEqual(["develop"]);
  });
});
