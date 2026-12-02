import { describe, expect, it } from "vitest";
import fixtures from "./reference/fixtures.json";
import { SLIDERS, displayOf, storedOf } from "../src/panel/controls";
import { CURVE_DEFAULTS, DEFAULT_METHODS, couple, methodDefaults, readBag, resetCurve, sliderReset, toBag, visibility, type Patch } from "../src/panel/model";
import { BASE_CURVE_DEFAULTS, BASE_CURVE_PARAMS, curveNodes, type BaseCurveParams } from "../src/params";
import { readParams } from "../src/param-table";
import { MAKER_PRESETS } from "../src/panel/presets";

const nikon = { maker: "NIKON CORPORATION", model: "NIKON D7200" };
const withMode = (workflow_mode: number, over: Patch = {}): BaseCurveParams => ({
  ...BASE_CURVE_DEFAULTS,
  workflow_mode,
  shadow_lift: workflow_mode === 3 ? 0 : 1,
  ...over,
});
const apply = (prev: BaseCurveParams, patch: Patch, lookPicked = false) => {
  const c = couple(prev, patch, lookPicked);
  return { next: { ...prev, ...c.patch }, ...c };
};
const identity = [[0, 0], [0.5, 0.5], [1, 1]];

describe("the bag", () => {
  it("reads the transform's keys, held to range, a missing one its default", () => {
    const p = readBag({ "base-curve.transform.highlight_gain": 9, "base-curve.transform.n1y": 0.7, "other.x": 3 });
    expect(p.highlight_gain).toBe(2);
    expect(p.n1y).toBe(0.7);
    expect(p.workflow_mode).toBe(3);
  });

  it("writes a patch qualified and held to range", () => {
    expect(toBag({ highlight_gain: 9, shadow_lift: 0.5 })).toEqual({ "base-curve.transform.highlight_gain": 2, "base-curve.transform.shadow_lift": 0.5 });
  });
});

describe("the default methods", () => {
  it("are the display method and upstream's three scene workflows, in the Workflow mode menu's order", () => {
    expect(DEFAULT_METHODS.map((m) => m.value)).toEqual(["display", "kinematic", "dynamic", "cinematic"]);
    expect(DEFAULT_METHODS.map((m) => m.mode)).toEqual([0, 1, 2, 3]);
  });

  it("start a scene method from the oracle's scene defaults", () => {
    const s = fixtures.sceneDefaults;
    for (const [value, mode] of [["kinematic", 1], ["dynamic", 2], ["cinematic", 3]] as const) {
      const d = readParams(BASE_CURVE_PARAMS, methodDefaults(value, nikon) as Record<string, number>);
      expect(d, value).toMatchObject({
        exposure_fusion: s.fusion,
        exposure_stops: s.stops,
        exposure_bias: s.bias,
        preserve_colors: s.preserve,
        workflow_mode: mode,
        shadow_lift: mode === 3 ? s.shadow_lift : 1,
        highlight_gain: s.highlight_gain,
        ucs_saturation_balance: s.ucs,
        saturation_boost: s.saturation_boost,
        gamut_strength: s.gamut_strength,
        highlight_corr: s.highlight_corr,
        color_space: s.color_space,
        color_look: s.color_look,
        look_opacity: s.look_opacity,
        use_rolloff: s.use_rolloff,
        contrast_brilliance_power: s.contrast,
        purity_boost: s.purity,
        gamut_threshold_c: s.thc,
        gamut_threshold_m: s.thm,
        gamut_threshold_y: s.thy,
        gamut_limit_c: s.limc,
        gamut_limit_m: s.limm,
        gamut_limit_y: s.limy,
        curve_type: s.type,
      });
      expect(curveNodes(d)).toEqual(s.nodes);
    }
  });

  it("start the display method from the camera's curve", () => {
    const d = readParams(BASE_CURVE_PARAMS, methodDefaults("display", nikon) as Record<string, number>);
    expect(d.workflow_mode).toBe(0);
    expect(d.node_count).toBe(18);
    const none = readParams(BASE_CURVE_PARAMS, methodDefaults("display", { maker: "", model: "" }) as Record<string, number>);
    expect(curveNodes(none)).toEqual(MAKER_PRESETS[1].nodes);
  });

  it("agree with the transform's own defaults, which are the cinematic DRT", () => {
    expect(CURVE_DEFAULTS).toEqual(BASE_CURVE_DEFAULTS);
    expect(BASE_CURVE_DEFAULTS.workflow_mode).toBe(3);
    expect(curveNodes(BASE_CURVE_DEFAULTS)).toEqual(identity);
  });
});

describe("what each mode shows", () => {
  const v = (mode: number, over: Patch = {}) => visibility(withMode(mode, over));

  it("follows the table: display shows preserve colours and hides every scene control", () => {
    expect(v(0)).toEqual({
      preserveColours: true,
      highlightGain: false,
      shadowLift: false,
      contrast: false,
      saturation: false,
      highlightCorr: false,
      rolloff: false,
      gamut: false,
      lookOpacity: false,
      fusionDetail: false,
    });
  });

  it("kinematic and dynamic show the shadow correction and not the contrast", () => {
    for (const mode of [1, 2]) {
      expect(v(mode)).toMatchObject({ preserveColours: false, highlightGain: true, shadowLift: true, contrast: false, saturation: true, highlightCorr: true, rolloff: true, gamut: true });
    }
  });

  it("the cinematic DRT shows the contrast and not the shadow correction", () => {
    expect(v(3)).toMatchObject({ preserveColours: false, highlightGain: true, shadowLift: false, contrast: true, saturation: true, gamut: true });
  });

  it("shows the look opacity from the first look, and the fusion's shift and bias from the first fusion", () => {
    for (const mode of [0, 1, 3]) {
      expect(v(mode).lookOpacity).toBe(false);
      expect(v(mode, { color_look: 2 }).lookOpacity).toBe(true);
      expect(v(mode).fusionDetail).toBe(false);
      expect(v(mode, { exposure_fusion: 1 }).fusionDetail).toBe(true);
      expect(v(mode, { exposure_fusion: 2 }).fusionDetail).toBe(true);
    }
  });
});

describe("switching the workflow mode", () => {
  it("from display to a scene method resets the scene sliders, the look and the curve, every time", () => {
    const camera = withMode(0, {
      shadow_lift: 0.4,
      highlight_gain: 0.2,
      contrast_brilliance_power: 1.2,
      ucs_saturation_balance: -0.5,
      saturation_boost: 0.5,
      color_look: 4,
      look_opacity: 0.3,
      preserve_colors: 1,
      node_count: 5,
      curve_type: 2,
    });
    for (const mode of [1, 2, 3]) {
      const { next } = apply(camera, { workflow_mode: mode });
      expect(next, `mode ${mode}`).toMatchObject({
        workflow_mode: mode,
        preserve_colors: 0,
        shadow_lift: mode === 3 ? 0 : 1,
        highlight_gain: 1,
        contrast_brilliance_power: 1,
        ucs_saturation_balance: 0.2,
        saturation_boost: 0,
        color_look: 0,
        look_opacity: 1,
        curve_type: 0,
        node_count: 3,
      });
      expect(curveNodes(next)).toEqual(identity);
    }
    const again = apply(apply(camera, { workflow_mode: 1 }).next, { workflow_mode: 0 });
    expect(again.next.workflow_mode).toBe(0);
    const back = apply({ ...again.next, node_count: 4, n3x: 1, n3y: 1, n2x: 0.7, n2y: 0.8 }, { workflow_mode: 1 });
    expect(back.next.node_count).toBe(3);
  });

  it("from display to the cinematic DRT also zeroes the roll-off, and to the others leaves it", () => {
    const camera = withMode(0, { use_rolloff: 0.6 });
    expect(apply(camera, { workflow_mode: 3 }).next.use_rolloff).toBe(0);
    expect(apply(camera, { workflow_mode: 1 }).next.use_rolloff).toBe(0.6);
  });

  it("to display changes no param but the mode, and keeps the scene sliders in the bag", () => {
    const scene = withMode(1, { highlight_gain: 0.7, color_look: 3, preserve_colors: 0 });
    const c = couple(scene, { workflow_mode: 0 }, true);
    expect(c.patch).toEqual({ workflow_mode: 0 });
  });

  it("between scene methods keeps the curve and the sliders", () => {
    const scene = withMode(1, { highlight_gain: 0.7, ucs_saturation_balance: 0.4, n1y: 0.6, use_rolloff: 0.3 });
    const { next } = apply(scene, { workflow_mode: 2 });
    expect(next).toMatchObject({ workflow_mode: 2, highlight_gain: 0.7, ucs_saturation_balance: 0.4, n1y: 0.6, use_rolloff: 0.3, shadow_lift: 1, preserve_colors: 0 });
  });

  it("into the cinematic DRT sets the shadow correction and the roll-off to 0, and out of it the shadow correction to 1", () => {
    const kinematic = withMode(1, { shadow_lift: 0.8, use_rolloff: 0.5 });
    expect(apply(kinematic, { workflow_mode: 3 }).next).toMatchObject({ shadow_lift: 0, use_rolloff: 0 });
    const cinematic = withMode(3, { use_rolloff: 0.5 });
    const out = apply(cinematic, { workflow_mode: 2 }).next;
    expect(out.shadow_lift).toBe(1);
    expect(out.use_rolloff).toBe(0.5);
  });

  it("stores preserve colours as none whenever a scene method is set", () => {
    const lum = withMode(1, { preserve_colors: 1 });
    expect(apply(lum, { workflow_mode: 2 }).next.preserve_colors).toBe(0);
    expect(apply(withMode(0, { preserve_colors: 3 }), { workflow_mode: 3 }).next.preserve_colors).toBe(0);
  });

  it("changes nothing for the mode it is already in", () => {
    const scene = withMode(2, { highlight_gain: 0.7 });
    expect(couple(scene, { workflow_mode: 2 }, false).patch).toEqual({ workflow_mode: 2 });
  });
});

describe("picking a colour look", () => {
  it("sets the look opacity to 1 the first time only", () => {
    const first = apply(withMode(3, { look_opacity: 0.4 }), { color_look: 2 });
    expect(first.next.look_opacity).toBe(1);
    expect(first.lookPicked).toBe(true);
    const second = apply({ ...first.next, look_opacity: 0.4 }, { color_look: 3 }, first.lookPicked);
    expect(second.next.look_opacity).toBe(0.4);
  });

  it("doesn't count the neutral look, and counts as picked a look the photo opens on", () => {
    const neutral = apply(withMode(3, { color_look: 2, look_opacity: 0.4 }), { color_look: 0 }, true);
    expect(neutral.next.look_opacity).toBe(0.4);
    const unpicked = apply(withMode(3, { color_look: 2 }), { color_look: 0 }, false);
    expect(unpicked.lookPicked).toBe(false);
  });

  it("works in the display method too", () => {
    expect(apply(withMode(0, { look_opacity: 0.2 }), { color_look: 5 }).next.look_opacity).toBe(1);
  });
});

describe("resetting the curve", () => {
  it("is the identity cubic in a scene method", () => {
    const patch = resetCurve(withMode(2, { node_count: 5, curve_type: 2 }), nikon);
    const p = readParams(BASE_CURVE_PARAMS, patch as Record<string, number>);
    expect([p.node_count, p.curve_type]).toEqual([3, 0]);
    expect(curveNodes(p)).toEqual(identity);
  });

  it("is the camera's curve in the display method, and the maker's where the camera has none", () => {
    const p = readParams(BASE_CURVE_PARAMS, resetCurve(withMode(0), nikon) as Record<string, number>);
    expect(p.node_count).toBe(18);
    const m = readParams(BASE_CURVE_PARAMS, resetCurve(withMode(0), { maker: "SONY", model: "ILCE-1" }) as Record<string, number>);
    expect(curveNodes(m)).toEqual(MAKER_PRESETS[6].nodes);
  });
});

describe("the sliders", () => {
  it("reset to the effective defaults: the shadow correction's depends on the mode", () => {
    expect(sliderReset("shadow_lift", withMode(1))).toBe(1);
    expect(sliderReset("shadow_lift", withMode(2))).toBe(1);
    expect(sliderReset("shadow_lift", withMode(3))).toBe(0);
    expect(sliderReset("exposure_bias", withMode(1))).toBe(1);
    expect(sliderReset("ucs_saturation_balance", withMode(1))).toBe(0.2);
    expect(sliderReset("gamut_limit_m", withMode(1))).toBe(0.3);
    expect(sliderReset("look_opacity", withMode(1))).toBe(1);
  });

  it("display as upstream's formats do: percent scaling with its offset", () => {
    expect(displayOf(SLIDERS.highlight_gain, 1)).toBe(0);
    expect(displayOf(SLIDERS.highlight_gain, 1.25)).toBeCloseTo(25, 9);
    expect(displayOf(SLIDERS.shadow_lift, 0)).toBe(-100);
    expect(displayOf(SLIDERS.contrast_brilliance_power, 1)).toBe(0);
    expect(displayOf(SLIDERS.contrast_brilliance_power, 1.25)).toBeCloseTo(100, 9);
    expect(displayOf(SLIDERS.contrast_brilliance_power, 0.75)).toBeCloseTo(-100, 9);
    expect(displayOf(SLIDERS.look_opacity, 0.5)).toBe(50);
    expect(displayOf(SLIDERS.ucs_saturation_balance, 0.2)).toBeCloseTo(20, 9);
    expect(displayOf(SLIDERS.exposure_stops, 1.5)).toBe(1.5);
  });

  it("store what they show, round trip", () => {
    for (const s of Object.values(SLIDERS)) {
      for (const stored of [0, 0.25, 1]) expect(storedOf(s, displayOf(s, stored))).toBeCloseTo(stored, 9);
    }
  });

  it("have soft ranges inside the hard ones, upstream's", () => {
    for (const s of Object.values(SLIDERS)) {
      const def = BASE_CURVE_PARAMS[s.key];
      expect(storedOf(s, s.min), s.key).toBeGreaterThanOrEqual(def.min - 1e-9);
      expect(storedOf(s, s.max), s.key).toBeLessThanOrEqual(def.max + 1e-9);
    }
    expect([SLIDERS.highlight_gain.min, SLIDERS.highlight_gain.max]).toEqual([-75, 75]);
    expect([SLIDERS.shadow_lift.min, SLIDERS.shadow_lift.max]).toEqual([-75, 75]);
  });
});
