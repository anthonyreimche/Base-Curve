import { describe, expect, it } from "vitest";
import fixtures from "./reference/fixtures.json";
import { BASE_CURVE_PARAMS } from "../src/params";
import { readParams } from "../src/param-table";
import { CAMERA_PRESETS, MAKER_PRESETS, checkCamera, displayDefaults, matchPattern, presetListed, presetParams, sqlLike } from "../src/panel/presets";

// The oracle prints floats to nine significant digits.
const f = (v: number) => Number(Math.fround(v).toPrecision(9));

describe("the preset tables", () => {
  it("are the oracle's 14 camera and 18 maker presets, node for node as floats", () => {
    expect(CAMERA_PRESETS).toHaveLength(14);
    expect(MAKER_PRESETS).toHaveLength(18);
    for (const [rows, oracle] of [
      [CAMERA_PRESETS, fixtures.presets.camera],
      [MAKER_PRESETS, fixtures.presets.maker],
    ] as const) {
      rows.forEach((row, i) => {
        const o = oracle[i];
        expect(row.name).toBe(o.name);
        expect(row.maker).toBe(o.maker);
        expect(row.model).toBe(o.model);
        expect(row.filter).toBe(o.filter === 1);
        expect(row.nodes.map(([x, y]) => [f(x), f(y)])).toEqual(o.nodes);
        for (let k = 1; k < row.nodes.length; k++) expect(row.nodes[k][0]).toBeGreaterThan(row.nodes[k - 1][0]);
      });
    }
  });
});

describe("_match", () => {
  it("answers as the oracle's regular-expression matcher does", () => {
    for (const c of fixtures.match) expect(matchPattern(c.value, c.pattern), `${c.value} ~ ${c.pattern}`).toBe(c.result);
  });
});

describe("_check_camera", () => {
  const exif = (c: (typeof fixtures.camera)[number]) => ({ maker: c.exifMaker, model: c.exifModel });
  const alias = (c: (typeof fixtures.camera)[number]) => ({ maker: c.cameraMaker, model: c.cameraAlias });

  it("finds what the oracle finds in the camera list and in the maker list, never index 0", () => {
    for (const c of fixtures.camera) {
      const cam = checkCamera(CAMERA_PRESETS, exif(c), alias(c));
      expect(cam ? CAMERA_PRESETS.indexOf(cam) : -1, `${c.exifMaker} ${c.exifModel}`).toBe(c.camera.index);
      expect(cam?.name ?? null).toBe(c.camera.name);
      const maker = checkCamera(MAKER_PRESETS, exif(c), alias(c));
      expect(maker ? MAKER_PRESETS.indexOf(maker) : -1, `${c.exifMaker} ${c.exifModel}`).toBe(c.maker.index);
      expect(maker?.name ?? null).toBe(c.maker.name);
    }
  });

  it("leaves the Nikon D750 unreachable, as upstream does", () => {
    expect(checkCamera(CAMERA_PRESETS, { maker: "NIKON CORPORATION", model: "NIKON D750" })).toBeNull();
  });

  it("matches on the EXIF names alone, with no alias pair", () => {
    expect(checkCamera(CAMERA_PRESETS, { maker: "NIKON CORPORATION", model: "NIKON D7200" })?.name).toBe("Nikon D7200");
  });
});

describe("the menu's SQL LIKE", () => {
  it("matches the whole string, any case, % for a run and _ for one character", () => {
    expect(sqlLike("NIKON D750", "nikon d750")).toBe(true);
    expect(sqlLike("NIKON D750", "NIKON D750 ")).toBe(false);
    expect(sqlLike("EOS 5D Mark%", "EOS 5D Mark III")).toBe(true);
    expect(sqlLike("EOS 5D Mark%", "Canon EOS 5D Mark III")).toBe(false);
    expect(sqlLike("%D____%", "NIKON D7200 X")).toBe(true);
    expect(sqlLike("a_c", "ac")).toBe(false);
    expect(sqlLike("a.c", "abc")).toBe(false);
    expect(sqlLike("DSC-RX100M2", "DSC-RX100M2")).toBe(true);
  });

  it("lists the maker presets for every photo and a camera preset only for its own camera", () => {
    const listed = (maker: string, model: string) => CAMERA_PRESETS.filter((p) => presetListed(p, maker, model)).map((p) => p.name);
    expect(MAKER_PRESETS.every((p) => presetListed(p, "Anything", "Anything"))).toBe(true);
    expect(listed("NIKON CORPORATION", "NIKON D750")).toEqual(["Nikon D750"]);
    expect(listed("nikon corporation", "nikon d7200")).toEqual(["Nikon D7200"]);
    expect(listed("NIKON", "NIKON D800")).toEqual(["Nikon D800"]);
    expect(listed("Sony", "ILCE-7M5")).toEqual([]);
    expect(listed("", "")).toEqual([]);
  });
});

describe("what a preset writes", () => {
  const params = (p: (typeof CAMERA_PRESETS)[number]) => readParams(BASE_CURVE_PARAMS, presetParams(p) as Record<string, number>);

  it("is the whole struct upstream's initialiser leaves: display, luminance, the zero tail, stops and bias 1", () => {
    const p = params(CAMERA_PRESETS[1]);
    expect(p).toMatchObject({
      node_count: 20,
      curve_type: 0,
      exposure_fusion: 0,
      exposure_stops: 1,
      exposure_bias: 1,
      preserve_colors: 1,
      workflow_mode: 0,
      shadow_lift: 0,
      highlight_gain: 0,
      color_space: 0,
      color_look: 0,
      look_opacity: 0,
      use_rolloff: 0,
      purity_boost: 0,
      gamut_threshold_c: 0,
      gamut_limit_y: 0,
    });
    expect(p.n19x).toBe(1);
    expect(p.n1x).toBe(CAMERA_PRESETS[1].nodes[1][0]);
  });

  it("zeroes the nodes it doesn't use", () => {
    const p = params(MAKER_PRESETS[0]);
    expect([p.node_count, p.n1x, p.n1y, p.n2x, p.n2y]).toEqual([2, 1, 1, 0, 0]);
  });
});

describe("the display method's defaults", () => {
  it("are the matched preset with the colour space, contrast and gamut fields reset and no look", () => {
    const d = readParams(BASE_CURVE_PARAMS, displayDefaults({ maker: "NIKON CORPORATION", model: "NIKON D7200" }) as Record<string, number>);
    expect(d).toMatchObject({
      node_count: 18,
      workflow_mode: 0,
      preserve_colors: 1,
      color_space: 2,
      contrast_brilliance_power: 1,
      gamut_threshold_c: 0.15,
      gamut_limit_m: 0.3,
      color_look: 0,
      look_opacity: 1,
      use_rolloff: 0,
      exposure_stops: 1,
      exposure_bias: 1,
    });
  });

  it("falls to the maker list, and there to neutral", () => {
    const nikon = displayDefaults({ maker: "NIKON CORPORATION", model: "NIKON Z 8" });
    expect(nikon.node_count).toBe(MAKER_PRESETS[4].nodes.length);
    expect(nikon.n1x).toBe(MAKER_PRESETS[4].nodes[1][0]);
    const other = displayDefaults({ maker: "Hasselblad", model: "X2D" });
    expect(other.n1x).toBe(MAKER_PRESETS[1].nodes[1][0]);
    expect(displayDefaults({ maker: "", model: "" }).n1x).toBe(MAKER_PRESETS[1].nodes[1][0]);
  });
});
