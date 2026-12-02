import { describe, expect, it } from "vitest";
import { readParams } from "../src/param-table";
import {
  BASE_CURVE_DEFAULTS,
  BASE_CURVE_PARAMS,
  COLOUR_LOOKS,
  CURVE_TYPES,
  FUSION_OPTIONS,
  MAX_NODES,
  PRESERVE_COLOURS,
  WORKFLOW_MODES,
  curveNodes,
  nodeKey,
} from "../src/params";
import { FUSION_SELECT, LOOK_SELECT, PRESERVE_SELECT, SLIDERS, SPACE_SELECT, WORKFLOW_SELECT } from "../src/panel/controls";
import raw from "./reference/fixtures.json";

const scene = (raw as unknown as { sceneDefaults: Record<string, number | number[][]> }).sceneDefaults;

describe("params", () => {
  it("declares the curve as a count, a type and twenty x/y pairs, then upstream's v12 fields in struct order", () => {
    const keys = Object.keys(BASE_CURVE_PARAMS);
    const nodes = Array.from({ length: MAX_NODES }, (_, k) => [nodeKey(k, "x"), nodeKey(k, "y")]).flat();
    expect(keys).toEqual([
      "node_count", "curve_type", ...nodes,
      "exposure_fusion", "exposure_stops", "exposure_bias", "preserve_colors", "workflow_mode", "shadow_lift",
      "highlight_gain", "ucs_saturation_balance", "saturation_boost", "gamut_strength", "highlight_corr", "color_space",
      "color_look", "look_opacity", "use_rolloff", "contrast_brilliance_power", "purity_boost",
      "gamut_threshold_c", "gamut_threshold_m", "gamut_threshold_y", "gamut_limit_c", "gamut_limit_m", "gamut_limit_y",
    ]);
    expect(nodeKey(0, "x")).toBe("n0x");
    expect(nodeKey(19, "y")).toBe("n19y");
  });

  it("keeps upstream's hard ranges ($MIN/$MAX, or the combobox's entries where there are none)", () => {
    const range = (k: keyof typeof BASE_CURVE_PARAMS) => [BASE_CURVE_PARAMS[k].min, BASE_CURVE_PARAMS[k].max];
    expect(range("node_count")).toEqual([0, 20]);
    expect(range("curve_type")).toEqual([0, 2]);
    expect(range("n7x")).toEqual([0, 1]);
    expect(range("exposure_fusion")).toEqual([0, 2]);
    expect(range("exposure_stops")).toEqual([0.01, 4]);
    expect(range("exposure_bias")).toEqual([-1, 1]);
    expect(range("preserve_colors")).toEqual([0, 6]);
    expect(range("workflow_mode")).toEqual([0, 3]);
    expect(range("shadow_lift")).toEqual([0, 2]);
    expect(range("highlight_gain")).toEqual([0, 2]);
    expect(range("ucs_saturation_balance")).toEqual([-0.75, 0.75]);
    expect(range("saturation_boost")).toEqual([-1, 1]);
    expect(range("gamut_strength")).toEqual([0, 1]);
    expect(range("highlight_corr")).toEqual([-1, 1]);
    expect(range("color_space")).toEqual([0, 2]);
    expect(range("color_look")).toEqual([0, 10]);
    expect(range("look_opacity")).toEqual([0, 1]);
    expect(range("use_rolloff")).toEqual([0, 1]);
    expect(range("contrast_brilliance_power")).toEqual([0.75, 1.25]);
    expect(range("purity_boost")).toEqual([-0.5, 1]);
    for (const k of ["gamut_threshold_c", "gamut_threshold_m", "gamut_threshold_y", "gamut_limit_c", "gamut_limit_m", "gamut_limit_y"] as const) {
      expect(range(k)).toEqual([0, 1]);
    }
  });

  // Spec 1.3 step 5 with preserve_colors NONE (design §3): what the oracle's sceneDefaults records.
  it("defaults to upstream's scene-referred effective defaults, cinematic DRT", () => {
    const d = BASE_CURVE_DEFAULTS;
    expect(d.workflow_mode).toBe(scene.mode);
    expect(d.preserve_colors).toBe(scene.preserve);
    expect(d.shadow_lift).toBe(scene.shadow_lift);
    expect(d.highlight_gain).toBe(scene.highlight_gain);
    expect(d.ucs_saturation_balance).toBe(scene.ucs);
    expect(d.saturation_boost).toBe(scene.saturation_boost);
    expect(d.gamut_strength).toBe(scene.gamut_strength);
    expect(d.highlight_corr).toBe(scene.highlight_corr);
    expect(d.color_space).toBe(scene.color_space);
    expect(d.color_look).toBe(scene.color_look);
    expect(d.look_opacity).toBe(scene.look_opacity);
    expect(d.use_rolloff).toBe(scene.use_rolloff);
    expect(d.contrast_brilliance_power).toBe(scene.contrast);
    expect(d.purity_boost).toBe(scene.purity);
    expect([d.gamut_threshold_c, d.gamut_threshold_m, d.gamut_threshold_y]).toEqual([scene.thc, scene.thm, scene.thy]);
    expect([d.gamut_limit_c, d.gamut_limit_m, d.gamut_limit_y]).toEqual([scene.limc, scene.limm, scene.limy]);
    expect([d.exposure_fusion, d.exposure_stops, d.exposure_bias]).toEqual([scene.fusion, scene.stops, scene.bias]);
    expect(d.curve_type).toBe(scene.type);
    expect(d.node_count).toBe(3);
    expect(curveNodes(d)).toEqual(scene.nodes);
  });

  it("labels every param, in Canadian spelling where the words are ours", () => {
    for (const [k, d] of Object.entries(BASE_CURVE_PARAMS)) expect(d.label.length, k).toBeGreaterThan(0);
    for (const d of Object.values(BASE_CURVE_PARAMS)) expect(d.label).not.toMatch(/\bcolor/);
  });

  // History names a changed value by its registered label, beside the step the panel names with the control's own
  // label: the two read the same, in sentence case, with no jargon.
  it("labels each param as the panel labels its control", () => {
    for (const s of Object.values(SLIDERS)) expect(BASE_CURVE_PARAMS[s.key].label, s.key).toBe(s.short);
    for (const s of [PRESERVE_SELECT, WORKFLOW_SELECT, LOOK_SELECT, FUSION_SELECT, SPACE_SELECT]) {
      expect(BASE_CURVE_PARAMS[s.key].label, s.key).toBe(s.label);
    }
    expect(BASE_CURVE_PARAMS.n4y.label).toBe("Node 5 y");
    expect(BASE_CURVE_PARAMS.n0x.label).toBe("Node 1 x");
    for (const [k, d] of Object.entries(BASE_CURVE_PARAMS)) {
      expect(d.label, k).toMatch(/^[A-Z]/);
      expect(d.label, k).not.toMatch(/\bucs\b/i);
    }
  });

  it("names the combobox entries upstream's way", () => {
    expect(WORKFLOW_MODES).toEqual(["display", "kinematic", "dynamic", "cinematic DRT"]);
    expect(PRESERVE_COLOURS).toEqual(["none", "luminance", "max RGB", "average RGB", "sum RGB", "norm RGB", "basic power"]);
    expect(COLOUR_LOOKS).toHaveLength(11);
    expect(COLOUR_LOOKS[0]).toBe("neutral");
    expect(COLOUR_LOOKS[10]).toBe("bright atmosphere");
    expect(FUSION_OPTIONS).toEqual(["none", "two exposures", "three exposures"]);
    expect(CURVE_TYPES).toHaveLength(3);
  });

  it("reads the curve's first node_count nodes", () => {
    const p = readParams(BASE_CURVE_PARAMS, { node_count: 2, n0x: 0.1, n0y: 0.2, n1x: 0.9, n1y: 0.8, n2x: 0.95 });
    expect(curveNodes(p)).toEqual([[0.1, 0.2], [0.9, 0.8]]);
  });

  it("holds stored values to their hard range and rounds the ints", () => {
    const p = readParams(BASE_CURVE_PARAMS, { workflow_mode: 7, node_count: 2.6, n3x: -1, shadow_lift: Number.NaN, look_opacity: 3 });
    expect(p.workflow_mode).toBe(3);
    expect(p.node_count).toBe(3);
    expect(p.n3x).toBe(0);
    expect(p.shadow_lift).toBe(BASE_CURVE_DEFAULTS.shadow_lift);
    expect(p.look_opacity).toBe(1);
  });
});
