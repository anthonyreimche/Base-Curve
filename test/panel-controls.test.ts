// The panel's control specs: every slider's value fits the core Slider's value box, and the tooltips and menu
// labels say what the menus say, in plain words.

import { describe, expect, it } from "vitest";
import {
  BUTTON_TIPS,
  DEFAULT_METHOD_TIP,
  FUSION_SCENE_TIP,
  FUSION_SELECT,
  GAMUT_TIP,
  GRAPH_KEYS_TIP,
  GRAPH_SCALE,
  GRAPH_SCALE_TIP,
  GRAPH_TIP,
  LOOK_SELECT,
  NODE_TIPS,
  PRESERVE_SELECT,
  SLIDERS,
  SPACE_SELECT,
  WORKFLOW_SELECT,
} from "../src/panel/controls";
import { DEFAULT_METHODS } from "../src/panel/model";
import readme from "../README.md?raw";

/** The value as the core Slider prints it: snapped to the step, a + on a positive value. */
const printed = (v: number, step: number) => {
  const decimals = (String(step).split(".")[1] ?? "").length;
  const shown = Number((Math.round(v / step) * step).toFixed(decimals));
  return shown > 0 ? `+${shown}` : String(shown);
};

/** The longest value a slider prints over its soft range. */
const widest = (min: number, max: number, step: number) => {
  let out = "";
  for (let i = 0; min + i * step <= max + step / 2; i++) {
    const s = printed(min + i * step, step);
    if (s.length > out.length) out = s;
  }
  return out;
};

// The value box is 48 px; under Larger text it holds five characters, "+3.20", and clips a sixth.
describe("the slider values fit the core's value box", () => {
  it.each(Object.values(SLIDERS).map((s) => [s.short, s] as const))("%s prints five characters at most", (_, s) => {
    expect(widest(s.min, s.max, s.step).length).toBeLessThanOrEqual(5);
  });

  it("Graph scale prints five characters at most", () => {
    expect(widest(GRAPH_SCALE.min, GRAPH_SCALE.max, GRAPH_SCALE.step).length).toBeLessThanOrEqual(5);
  });
});

describe("the tooltips and menu labels", () => {
  it("name the methods as the Workflow mode menu does", () => {
    const methods = WORKFLOW_SELECT.options;
    expect(methods).toEqual(["Display", "Kinematic", "Dynamic", "Cinematic DRT"]);
    for (const tip of [GAMUT_TIP, SLIDERS.contrast_brilliance_power.tip]) {
      expect(tip).not.toMatch(/\b(kinematic|dynamic|cinematic)\b/);
      expect(tip).not.toMatch(/UCS/);
    }
    expect(GAMUT_TIP).toMatch(/Kinematic and Dynamic/);
    expect(GAMUT_TIP).toMatch(/Cinematic DRT/);
    expect(SLIDERS.contrast_brilliance_power.tip).toMatch(/Cinematic DRT/);
    expect(DEFAULT_METHODS.map((m) => m.label)).toEqual(methods);
  });

  it("say that Display starts from the camera's own curve, or its maker's", () => {
    expect(DEFAULT_METHOD_TIP).toMatch(/camera's own curve/);
    expect(DEFAULT_METHOD_TIP).toMatch(/maker's/);
    expect(DEFAULT_METHOD_TIP).not.toMatch(/camera maker's curve/);
  });

  it("don't shout, and write a dash and Adobe RGB as words", () => {
    expect(SPACE_SELECT.tip).not.toMatch(/\bNOT\b| - |ACES|\//);
    expect(SPACE_SELECT.options).toEqual(["sRGB (Rec.709)", "Adobe RGB", "Rec.2020"]);
    expect(SPACE_SELECT.tip).toMatch(/Adobe RGB/);
  });

  it("list the looks as the menu does, with no 'look' suffix on one of them", () => {
    expect(LOOK_SELECT.options).toEqual([
      "Neutral", "Natural", "Portrait", "Vibrant", "Nature", "Blue sky", "Soft warm", "Soft", "Deep cool", "Authentic cinema", "Bright atmosphere",
    ]);
    expect(LOOK_SELECT.tip).not.toMatch(/warm\/cool|portrait|nature|vibrant/);
  });

  it("describe fusion as the blend of pushed copies that it is", () => {
    for (const tip of [FUSION_SELECT.tip, FUSION_SCENE_TIP]) {
      expect(tip).not.toMatch(/does not perform HDR blending|nor exposure/);
      expect(tip).toMatch(/Shift/);
    }
  });

  it("describe the graph plainly, with Shift+wheel and the core curves' keys", () => {
    expect(GRAPH_TIP).not.toMatch(/Abscissa|ordinate/);
    expect(GRAPH_TIP).toMatch(/Shift\+wheel/);
    expect(GRAPH_KEYS_TIP).toMatch(/Page Up/);
    expect(GRAPH_KEYS_TIP).toMatch(/Enter/);
    expect(GRAPH_KEYS_TIP).toMatch(/Delete/);
    expect(GRAPH_KEYS_TIP).not.toMatch(/\[|\]/);
  });
});

describe("the slider tooltips", () => {
  const sliders = Object.values(SLIDERS);

  it.each(sliders.map((s) => [s.short, s] as const))("%s reads as plain sentences: no line break, no fragment, a full stop", (_, s) => {
    expect(s.tip).not.toMatch(/\n/);
    expect(s.tip).toMatch(/\.$/);
    // Each opens on a verb, in the same mood as the rest: "Adjusts", "Sets".
    expect(s.tip).toMatch(/^[A-Z][a-z]+s\b/);
  });

  it("carry no marketing words or jargon", () => {
    for (const s of sliders) {
      expect(s.tip, s.key).not.toMatch(/professional|[Ii]deal for|core gamut|e\.g\.|\(-1:/);
    }
  });

  it("say which way Bias pushes the copies in words", () => {
    expect(SLIDERS.exposure_bias.tip).toMatch(/-1/);
    expect(SLIDERS.exposure_bias.tip).toMatch(/\+1/);
    expect(SLIDERS.exposure_bias.tip).toMatch(/highlights/);
    expect(SLIDERS.exposure_bias.tip).toMatch(/shadows/);
  });
});

describe("the other tooltips", () => {
  // Every control's tooltip opens on a verb in the sliders' mood ("Sets", "Adjusts"), not the imperative.
  const tips: [string, string][] = [
    ["Node x", NODE_TIPS.x],
    ["Node y", NODE_TIPS.y],
    ["Workflow mode", WORKFLOW_SELECT.tip],
    ["Preserve colours", PRESERVE_SELECT.tip],
    ["Colour look", LOOK_SELECT.tip],
    ["Fusion", FUSION_SELECT.tip],
    ["Fusion, scene methods", FUSION_SCENE_TIP],
    ["Colour space", SPACE_SELECT.tip],
    ["Default method", DEFAULT_METHOD_TIP],
    ["Graph scale", GRAPH_SCALE_TIP],
    ["Gamut and options", GAMUT_TIP],
    ["Auto curve", BUTTON_TIPS.auto],
    ["Bright scene", BUTTON_TIPS.bright],
    ["Pick luminance", BUTTON_TIPS.pick],
    ["Adjust on image", BUTTON_TIPS.hover],
    ["Node sliders", BUTTON_TIPS.nodes],
  ];

  it.each(tips)("%s opens on a verb, as the slider tooltips do, and ends with a full stop", (_, tip) => {
    expect(tip).toMatch(/^[A-Z][a-z]+s\b/);
    expect(tip).toMatch(/\.$/);
  });

  it("give the node sliders' range in words, not the (0% = left) notation", () => {
    for (const tip of [NODE_TIPS.x, NODE_TIPS.y]) expect(tip).not.toMatch(/=/);
    expect(NODE_TIPS.x).toMatch(/left/);
    expect(NODE_TIPS.y).toMatch(/bottom/);
  });

  it("name the Display method as the menu does", () => {
    expect(BUTTON_TIPS.auto).toMatch(/\bDisplay\b/);
    expect(BUTTON_TIPS.auto).not.toMatch(/display method/);
  });
});

describe("the method sliders' steps", () => {
  it("are whole numbers, Hue/sat included, so no value shows a decimal beside its neighbours", () => {
    for (const key of ["highlight_gain", "shadow_lift", "contrast_brilliance_power", "saturation_boost", "ucs_saturation_balance", "highlight_corr", "use_rolloff"] as const) {
      expect(SLIDERS[key].step, key).toBe(1);
    }
  });
});

describe("the README", () => {
  it("names the sliders and looks as the panel shows them", () => {
    for (const key of ["highlight_gain", "shadow_lift", "saturation_boost", "ucs_saturation_balance", "highlight_corr", "use_rolloff"] as const) {
      expect(readme).toContain(SLIDERS[key].short);
    }
    expect(readme).not.toMatch(/Highlight gain|Shadow correction|Saturation boost|Saturation balance|Highlight roll-off/);
    expect(readme).toContain(LOOK_SELECT.options.slice(1).join(", ").replace(/, Bright atmosphere$/, " or Bright atmosphere"));
  });

  it("names the graph's keys and what Reset writes with Display as the Default method", () => {
    expect(readme).toMatch(/\*\*Page Up\*\*/);
    expect(readme).not.toMatch(/\*\*\[\*\*/);
    expect(readme).toMatch(/When the Default method is Display, they also write the curve of the camera's preset/);
  });

  it("names only the controls that add an undo step, and the view settings and tools that add none", () => {
    expect(readme).not.toMatch(/menu choice, preset and button is one undo step/);
    expect(readme).toMatch(/\*\*Graph scale\*\*, \*\*Default method\*\*, \*\*Node sliders\*\*, the Show and Hide of \*\*Gamut and options\*\*, \*\*Pick luminance\*\* and \*\*Adjust on image\*\* add no undo step of their own/);
  });

  it("names the panel as its header does", () => {
    expect(readme).toContain("**Base Curve** panel");
    expect(readme).not.toMatch(/Base curve\*\* panel|Base curve panel/);
  });

  it("says that switching to Cinematic DRT from any method sets Roll-off to 0", () => {
    expect(readme).toMatch(/Switching to Cinematic DRT from any other method sets Roll-off to 0/);
  });

  it("says what a double-click resets the curve to in each method", () => {
    expect(readme).toMatch(/Double-click resets the curve: to a straight line in a scene method, and in Display to the camera's preset curve, or its maker's/);
  });
});
