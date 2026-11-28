// The reference fixtures (test/reference/fixtures.json, built by `npm run
// reference` from libre-dt-lab's own C code) are what the TypeScript twins and
// the GLSL get tested against. These tests check the fixtures themselves: that
// they came from the upstream commit this extension ports, that they have the
// shape the other tests lean on, and that they reproduce the golden values in
// docs/superpowers/specs/2026-11-27-base-curve-upstream.md (Appendix B).

import { describe, expect, it } from "vitest";
import raw from "./reference/fixtures.json";
import { imageHash, syntheticImage } from "./reference/synthetic.mjs";

type Node = [number, number];
type Both<T> = { float: T; double: T };
interface Spline {
  name: string;
  type: number;
  nodes: Node[];
  interpolateSetOk: boolean;
  recommitSame: boolean;
  indices: number[];
  table: number[];
  tableDoubleDiffers: [number, number, number][];
  coeffs: Both<number[]>;
  values: Both<number[]>;
}
interface Committed {
  mode: number;
  shadow_lift: number;
  highlight_gain: number;
  ucs: number;
  gamut_strength: number;
  purity: number;
  thc: number;
  limm: number;
  coeffs: number[];
}
interface PostprocessCase {
  name: string;
  mode: number;
  committed: Both<Committed>;
  none: Both<number[]>;
  rec2020: Both<number[]>;
}
interface ImageResult {
  alphaOk: boolean;
  nan: number;
  rad: number;
  levels: number;
  sums: number[];
  min: number;
  max: number;
  stride: number;
  sample: number[];
}
interface ImageCase {
  kind: "lut" | "fusion";
  size: string;
  rad: number;
  profile: string;
  fusion: number;
  mode: number;
  float: ImageResult;
  double: ImageResult;
  fullFloat?: number[];
}
interface Preset {
  name: string;
  maker: string;
  model: string;
  nodes: Node[];
  type: number;
}
interface CameraResult {
  found: boolean;
  index: number;
  name: string | null;
  fusion: number;
  stops: number;
  bias: number;
}
interface Fixtures {
  upstream: { moduleCommit: string; files: string[] };
  profile: { method: string; matrixIn: number[]; matrixOut: number[] };
  inputs: {
    postprocess: number[][];
    applyCurve: number[][];
    curveValues: number[];
    greys: number[];
    images: Record<string, { width: number; height: number; hash: string }>;
  };
  presets: { maker: Preset[]; camera: Preset[] };
  match: { value: string; pattern: string; result: boolean }[];
  camera: { exifMaker: string; exifModel: string; cameraMaker: string; cameraAlias: string; maker: CameraResult; camera: CameraResult }[];
  splines: Spline[];
  applyCurve: { curve: string; profile: string; norm: number; normName: string; mul: number; float: number[]; double: number[] }[];
  nonFinite: { inputs: unknown[]; cases: { what: string; float: (number | string | null)[]; double: (number | string | null)[] }[] };
  postprocess: PostprocessCase[];
  images: ImageCase[];
  histogramNodes: { name: string; mode: number; highKey: boolean; float: Node[]; double: Node[] }[];
  histogramFuzz: { histograms: number; count: number; minGap: number; maxX: number; notIncreasing: number; nonFinite: number };
  histogramBuilder: { name: string; width: number; height: number; total: number; bins: [number, number][] }[];
}
const fx = raw as unknown as Fixtures;
const fr = Math.fround;

describe("provenance", () => {
  it("was built from the libre-dt-lab commit that last changed basecurve.c", () => {
    expect(fx.upstream.moduleCommit).toBe("348375e9a8604173a01b570ec62f0ab7a483db1f");
    expect(fx.upstream.files).toContain("src/iop/basecurve.c");
    expect(fx.upstream.files).toContain("src/gui/draw.h");
  });

  it("names the work-profile method", () => {
    expect(fx.profile.method).toBe("rec2020-d65-bradford-d50-s15f16");
  });

  it("has a Rec.2020 matrix in the ICC D50 convention, with a matching inverse", () => {
    const m = fx.profile.matrixIn;
    const inv = fx.profile.matrixOut;
    // the luminance row of darktable's linear Rec.2020 (D50 PCS)
    expect(m[3]).toBeCloseTo(0.279, 3);
    expect(m[4]).toBeCloseTo(0.6753, 3);
    expect(m[5]).toBeCloseTo(0.0456, 3);
    // white (1,1,1) maps to the D50 white point
    const white = [0, 1, 2].map((r) => m[r * 3] + m[r * 3 + 1] + m[r * 3 + 2]);
    expect(white[0]).toBeCloseTo(0.9642, 4);
    expect(white[1]).toBeCloseTo(1, 4);
    expect(white[2]).toBeCloseTo(0.8249, 4);
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        const e = [0, 1, 2].reduce((acc, k) => acc + inv[r * 3 + k] * m[k * 3 + c], 0);
        expect(e).toBeCloseTo(r === c ? 1 : 0, 9);
      }
    // every element is a whole number of 1/65536
    for (const v of m) expect(v * 65536).toBeCloseTo(Math.round(v * 65536), 6);
  });
});

describe("preset tables", () => {
  it("has the 18 maker and 14 camera presets, in upstream's order", () => {
    expect(fx.presets.maker).toHaveLength(18);
    expect(fx.presets.camera).toHaveLength(14);
    expect(fx.presets.maker[0].name).toBe("cubic spline");
    expect(fx.presets.maker[1].name).toBe("neutral");
    expect(fx.presets.maker[17].name).toBe("nokia like");
    expect(fx.presets.camera[0].name).toBe("Nikon D750");
    expect(fx.presets.camera[13].name).toBe("Olympus OM-D E-M10 II");
    expect(fx.presets.camera[0].nodes).toHaveLength(8);
    expect(fx.presets.maker[1].nodes).toHaveLength(6);
  });
});

describe("splines", () => {
  it("covers three types over fourteen node sets", () => {
    expect(fx.splines).toHaveLength(42);
    expect(new Set(fx.splines.map((s) => s.type))).toEqual(new Set([0, 1, 2]));
  });

  it("samples the table at sorted, in-range indices including the ends and the node positions", () => {
    for (const s of fx.splines) {
      expect(s.table, s.name).toHaveLength(s.indices.length);
      expect(s.indices.length, s.name).toBeGreaterThan(500);
      expect(s.indices.slice(0, 3), s.name).toEqual([0, 1, 2]);
      expect(s.indices[s.indices.length - 1], s.name).toBe(65535);
      expect(s.indices, s.name).toEqual([...s.indices].sort((a, b) => a - b));
      for (const [x] of s.nodes) expect(s.indices, s.name).toContain(Math.floor(x * 65535));
      for (const v of s.table) {
        expect(Number.isInteger(v), s.name).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(65535);
      }
    }
  });

  it("commits the same table when the curve is recommitted through set_point", () => {
    for (const s of fx.splines) expect(s.recommitSame, s.name).toBe(true);
  });

  it("fails interpolate_set for equal x and leaves the table empty", () => {
    for (const s of fx.splines) {
      const invalid = s.name.startsWith("equal x");
      expect(s.interpolateSetOk, s.name).toBe(!invalid);
      if (invalid) expect(s.table.every((v) => v === 0), s.name).toBe(true);
    }
  });

  it("makes the identity curves the identity (the table is the index, stored over 65536)", () => {
    for (const s of fx.splines.filter((c) => c.name.startsWith("identity"))) {
      s.indices.forEach((i, k) => expect(s.table[k], `${s.name} ${i}`).toBe(i));
      expect(s.coeffs.float[0]).toBeCloseTo(1, 6);
      expect(s.coeffs.float[1]).toBeCloseTo(65535 / 65536, 5);
    }
  });

  it("looks the curve up with the floor(v * 65536) index and extrapolates from 1.0", () => {
    const s = fx.splines.find((c) => c.name === "identity, 3 nodes, cubic spline")!;
    const at = (v: number) => s.values.float[fx.inputs.curveValues.indexOf(fr(v))];
    expect(at(0)).toBe(0);
    expect(at(1 / 65536)).toBeCloseTo(1 / 65536, 9);
    expect(at(0.5)).toBeCloseTo(0.5, 5);
    // the extrapolation power law y0 * (v / x0)^g, with x0 = 1 and y0 = 65535/65536
    const [inv, y0, g] = s.coeffs.float;
    expect(at(8)).toBeCloseTo(y0 * Math.pow(8 * inv, g), 5);
  });

  it("estimates 1 / xm for the extrapolation when the last node is before 1", () => {
    const s = fx.splines.find((c) => c.name === "last node x < 1, cubic spline")!;
    expect(s.coeffs.float[0]).toBeCloseTo(1.25, 6);
  });

  it("agrees between the float and double builds to float rounding", () => {
    for (const s of fx.splines) {
      s.values.float.forEach((v, i) => expect(Math.abs(v - s.values.double[i]), s.name).toBeLessThanOrEqual(1e-3 * Math.max(1, Math.abs(v))));
      // a table entry only moves by a few steps of the spline's own rounding
      for (const [, f, d] of s.tableDoubleDiffers) expect(Math.abs(f - d), s.name).toBeLessThanOrEqual(2000);
    }
  });
});

describe("apply_curve", () => {
  const identity = (norm: number) => fx.applyCurve.find((c) => c.curve === "identity" && c.profile === "none" && c.mul === 1 && c.norm === norm)!;
  const px = (list: number[][], t: number[]) => list.findIndex((p) => p.every((v, k) => v === fr(t[k])));

  it("covers every norm and the legacy curve, with and without a profile", () => {
    expect(fx.applyCurve).toHaveLength(3 * 2 * 8 * 2);
    for (const c of fx.applyCurve) expect(c.float).toHaveLength(fx.inputs.applyCurve.length * 3);
  });

  it("leaves mid grey where it was on the identity curve", () => {
    const grey = px(fx.inputs.applyCurve, [0.18, 0.18, 0.18]);
    for (const c of fx.applyCurve.filter((x) => x.curve === "identity" && x.mul === 1)) {
      for (let k = 0; k < 3; k++) expect(c.float[grey * 3 + k], c.normName).toBeCloseTo(0.18, 3);
    }
  });

  it("treats norm 0 as the average (upstream falls through) and clamps negatives", () => {
    expect(identity(0).float).toEqual(identity(3).float);
    const neg = px(fx.inputs.applyCurve, [-0.3, -0.2, -0.1]);
    expect(identity(3).float.slice(neg * 3, neg * 3 + 3)).toEqual([0, 0, 0]);
  });

  it("crushes a pixel under 1/65536 to black, with the identity curve (spec 7.7)", () => {
    const tiny = px(fx.inputs.applyCurve, [1e-6, 2e-6, 3e-6]);
    expect(identity(1).float.slice(tiny * 3, tiny * 3 + 3)).toEqual([0, 0, 0]);
    expect(identity(-1).float.slice(tiny * 3, tiny * 3 + 3)).toEqual([0, 0, 0]);
  });

  it("has non-finite inputs in a dedicated group, and no NaN comes out of any case", () => {
    const body = JSON.stringify({ ...fx, nonFinite: undefined });
    expect(body).not.toMatch(/[[,]null[\],]/);
    expect(JSON.stringify(fx.nonFinite.cases)).toMatch(/Infinity/);
    expect(JSON.stringify(fx.nonFinite.cases)).not.toMatch(/null/);
  });
});

describe("apply_postprocess", () => {
  it("covers four workflow modes over the same settings, with and without a work profile", () => {
    expect(fx.postprocess).toHaveLength(4 * 51);
    for (const mode of [0, 1, 2, 3]) expect(fx.postprocess.filter((p) => p.mode === mode)).toHaveLength(51);
    for (const p of fx.postprocess) {
      expect(p.none.float).toHaveLength(fx.inputs.postprocess.length * 3);
      expect(p.rec2020.float).toHaveLength(fx.inputs.postprocess.length * 3);
    }
  });

  it("neutralises the scene fields in display mode and inverts shadow_lift elsewhere", () => {
    const get = (mode: number, name: string) => fx.postprocess.find((p) => p.mode === mode && p.name === name)!.committed.float;
    expect(get(0, "shadow_lift 0.3")).toMatchObject({ shadow_lift: 1, highlight_gain: 1, ucs: 0, gamut_strength: 0, purity: 0 });
    expect(get(0, "highlight_gain 1.7").highlight_gain).toBe(1);
    expect(get(1, "shadow_lift 0.3").shadow_lift).toBeCloseTo(1.7, 6);
    expect(get(3, "defaults").shadow_lift).toBe(2);
    expect(get(3, "shadow_lift 1").shadow_lift).toBe(1);
    expect(get(2, "highlight_gain 1.7").highlight_gain).toBeCloseTo(1.7, 6);
    expect(get(0, "gamut_strength 0.5, off-default thresholds and limits").limm).toBeCloseTo(0.3, 6);
    expect(get(1, "gamut_strength 0.5, off-default thresholds and limits").limm).toBeCloseTo(0.15, 6);
  });

  it("ends inside the display range for every finite input", () => {
    for (const p of fx.postprocess)
      for (const key of ["none", "rec2020"] as const)
        for (const v of p[key].float) {
          expect(v, `${p.mode} ${p.name} ${key}`).toBeGreaterThanOrEqual(-1e-5);
          expect(v, `${p.mode} ${p.name} ${key}`).toBeLessThanOrEqual(1 + 1e-5);
        }
  });

  it("agrees between the float and double builds to float rounding", () => {
    let worst = 0;
    for (const p of fx.postprocess)
      for (const key of ["none", "rec2020"] as const) p[key].float.forEach((v, i) => (worst = Math.max(worst, Math.abs(v - p[key].double[i]))));
    // the JzAzBz round trip (x^134) is what amplifies float rounding
    expect(worst).toBeLessThan(5e-3);
  });

  describe("Appendix B golden values (the no-profile case, default params)", () => {
    // spec Appendix B: y_out (modes 1 and 2) and the mode 3 grey, before the final hue-preserving clip,
    // so a value above 1 reads as 1 after it
    const GOLD: Record<number, number[]> = {
      1: [0, 0.004828, 0.057894, 0.321445, 0.681223, 0.870415, 1.00354, 1.115237, 1.411436],
      2: [0, 0.004255, 0.055798, 0.320671, 0.683941, 0.869153, 0.996443, 1.103142, 1.411436],
      3: [0, 0.004192, 0.087434, 0.339663, 0.649057, 0.925021, 1.018953, 1.019557, 1],
    };
    const MODE3_EXPONENT_1 = [0, 0.032537, 0.126267, 0.28041, 0.471333, 0.64944, 0.88809, 1.17077, 1.500782];
    const greyAt = (values: number[], g: number) => {
      const i = fx.inputs.postprocess.findIndex((t) => t[0] === fr(g) && t[1] === fr(g) && t[2] === fr(g));
      expect(i).toBeGreaterThanOrEqual(0);
      const grey = values.slice(i * 3, i * 3 + 3);
      // a grey in stays grey, up to the float rounding of the round trip
      expect(Math.abs(grey[0] - grey[1])).toBeLessThan(5e-4);
      expect(Math.abs(grey[2] - grey[1])).toBeLessThan(5e-4);
      return (grey[0] + grey[1] + grey[2]) / 3;
    };
    for (const mode of [1, 2, 3]) {
      it(`reproduces mode ${mode}`, () => {
        const entry = fx.postprocess.find((p) => p.mode === mode && p.name === "defaults")!;
        fx.inputs.greys.forEach((g, k) => {
          const want = Math.min(GOLD[mode][k], 1);
          // the double build runs the spec's formulas; the float build adds float rounding on top
          expect(greyAt(entry.none.double, g), `double g=${g}`).toBeCloseTo(want, 5);
          expect(Math.abs(greyAt(entry.none.float, g) - want), `float g=${g}`).toBeLessThan(3e-4);
        });
      });
    }
    it("reproduces mode 3 with the committed exponent 1 (raw shadow_lift 1)", () => {
      const entry = fx.postprocess.find((p) => p.mode === 3 && p.name === "shadow_lift 1")!;
      fx.inputs.greys.forEach((g, k) => expect(greyAt(entry.none.double, g), `g=${g}`).toBeCloseTo(Math.min(MODE3_EXPONENT_1[k], 1), 5));
    });
    it("commits the default mode 3 shadow_lift as exponent 2 (spec 7.1)", () => {
      expect(fx.postprocess.find((p) => p.mode === 3 && p.name === "defaults")!.committed.float.shadow_lift).toBe(2);
    });
  });
});

describe("process_lut and process_fusion", () => {
  const npix = (size: string) => fx.inputs.images[size].width * fx.inputs.images[size].height;

  it("ran on images the tests can regenerate", () => {
    for (const [size, info] of Object.entries(fx.inputs.images)) expect(imageHash(syntheticImage(info.width, info.height)), size).toBe(info.hash);
  });

  it("covers fusion and the LUT path on three sizes", () => {
    expect(fx.images).toHaveLength(172);
    expect(fx.images.filter((i) => i.size === "64x48" && i.kind === "fusion" && i.rad === 256 && i.profile === "rec2020")).toHaveLength(144);
    expect(new Set(fx.images.map((i) => i.size))).toEqual(new Set(Object.keys(fx.inputs.images)));
  });

  it("passes alpha through and produces no NaN", () => {
    for (const i of fx.images) {
      expect(i.float.alphaOk).toBe(true);
      expect(i.double.alphaOk).toBe(true);
      expect(i.float.nan).toBe(0);
    }
  });

  it("reads the pyramid depth off the rad and the size", () => {
    const levels = (size: string, rad: number) => fx.images.find((i) => i.size === size && i.kind === "fusion" && i.rad === rad)!.float.levels;
    expect(levels("64x48", 256)).toBe(4);
    expect(levels("64x48", 26)).toBe(4);
    expect(levels("300x200", 256)).toBe(7);
    expect(levels("300x200", 26)).toBe(5);
    expect(levels("480x400", 256)).toBe(8);
    expect(levels("480x400", 26)).toBe(5);
    for (const i of fx.images.filter((x) => x.kind === "lut")) expect(i.float.levels).toBe(0);
  });

  it("stores the full output for the swept 64x48 cases, consistent with its sample and sums", () => {
    const full = fx.images.filter((i) => i.fullFloat);
    expect(full.length).toBeGreaterThanOrEqual(12);
    for (const i of full) {
      expect(i.size).toBe("64x48");
      const out = i.fullFloat!;
      expect(out).toHaveLength(npix("64x48") * 3);
      i.float.sample.forEach((v, k) => {
        const p = Math.floor(k / 3) * i.float.stride;
        expect(v).toBe(out[p * 3 + (k % 3)]);
      });
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let p = 0; p < npix("64x48"); p++) sum += out[p * 3 + c];
        expect(sum / i.float.sums[c]).toBeCloseTo(1, 5);
      }
    }
  });

  it("samples the right number of pixels", () => {
    for (const i of fx.images) expect(i.float.sample).toHaveLength(Math.ceil(npix(i.size) / i.float.stride) * 3);
  });

  it("agrees between the float and double builds to float rounding", () => {
    for (const i of fx.images) {
      i.float.sums.forEach((s, c) => expect(Math.abs(s - i.double.sums[c]) / Math.max(1, i.double.sums[c])).toBeLessThan(2e-3));
      i.float.sample.forEach((v, k) => expect(Math.abs(v - i.double.sample[k])).toBeLessThan(5e-3));
    }
  });
});

describe("auto curve from the histogram", () => {
  it("gives five nodes in scene modes and seven in display, ends fixed, x strictly increasing", () => {
    expect(fx.histogramNodes).toHaveLength(40);
    for (const h of fx.histogramNodes) {
      expect(h.float, `${h.name} ${h.mode}`).toHaveLength(h.mode === 0 ? 7 : 5);
      expect(h.float[0]).toEqual([0, 0]);
      expect(h.float[h.float.length - 1]).toEqual([1, 1]);
      for (let k = 1; k < h.float.length; k++) expect(h.float[k][0], `${h.name} ${h.mode}`).toBeGreaterThan(h.float[k - 1][0]);
    }
  });

  it("turns an empty histogram into the unmoved percentile targets", () => {
    const empty = fx.histogramNodes.find((h) => h.name === "empty" && h.mode === 3 && !h.highKey)!;
    empty.float.map((n) => n[0]).forEach((x, k) => expect(x).toBeCloseTo([0, 0.035, 0.5, 0.95, 1][k], 7));
  });

  it("never reaches the 0.99 clamp or two equal x over 1600 random histograms (spec 7.11)", () => {
    expect(fx.histogramFuzz.count).toBe(1600);
    expect(fx.histogramFuzz.notIncreasing).toBe(0);
    expect(fx.histogramFuzz.nonFinite).toBe(0);
    expect(fx.histogramFuzz.maxX).toBeLessThan(0.99);
  });

  it("builds the 256-bin histogram from RGBA8 with the 2.2 gamma", () => {
    expect(fx.histogramBuilder).toHaveLength(6);
    for (const h of fx.histogramBuilder) {
      expect(h.total).toBe(h.width * h.height);
      expect(h.bins.reduce((a, [, n]) => a + n, 0), h.name).toBe(h.total);
    }
    const bin = (name: string) => fx.histogramBuilder.find((h) => h.name === name)!.bins;
    expect(bin("black, 4x2")).toEqual([[0, 8]]);
    expect(bin("white, 4x2")).toEqual([[255, 8]]);
    // (128/255)^2.2 of the 0.2126 + 0.7152 + 0.0722 weights, times 255, truncated
    expect(bin("grey 128, 4x4")).toEqual([[Math.floor(Math.pow(128 / 255, 2.2) * 255 * 0.9999999), 16]]);
  });
});

describe("camera presets", () => {
  const find = (maker: string, model: string) => fx.camera.find((c) => c.exifMaker === maker && c.exifModel === model)!;

  it("never tests index 0 (spec 7.4): the first camera preset is unreachable", () => {
    expect(find("NIKON CORPORATION", "NIKON D750").camera.found).toBe(false);
    expect(find("NIKON CORPORATION", "NIKON D7000").camera).toMatchObject({ found: true, index: 2, name: "Nikon D7000" });
  });

  it("always finds a maker preset, falling back to neutral", () => {
    for (const c of fx.camera) expect(c.maker.found, c.exifMaker).toBe(true);
    expect(find("Hasselblad", "X1D-50c").maker).toMatchObject({ index: 1, name: "neutral" });
    expect(find("", "").maker.name).toBe("neutral");
  });

  it("matches by prefix, caselessly, on either the exif or the darktable names", () => {
    expect(find("nikon corporation", "nikon d7000").camera.index).toBe(2);
    expect(find("Canon", "Canon EOS 5D Mark III").camera).toMatchObject({ index: 9, name: "Canon EOS 5D Mark II" });
    expect(find("Canon", "Canon EOS 5D Mark III").maker.name).toBe("canon eos like alternate");
    expect(fx.camera.find((c) => c.exifMaker === "" && c.cameraMaker === "Canon")!.maker.name).toBe("canon eos like");
  });

  it("rewrites fusion off with stops 1 and bias 1", () => {
    expect(find("Canon", "Canon EOS 6D").camera).toMatchObject({ fusion: 0, stops: 1, bias: 1 });
  });

  it("never matches the invalid '%D____%' preset", () => {
    for (const c of fx.camera) expect(c.maker.name).not.toBe("nikon like alternate");
    expect(fx.match.find((m) => m.pattern === "%D____%" && m.value === "NIKON D800")!.result).toBe(false);
  });

  it("makes % a repeat of the previous token, not a wildcard (spec 1.4)", () => {
    const m = (value: string, pattern: string) => fx.match.find((x) => x.value === value && x.pattern === pattern)!.result;
    expect(m("EOS 5D Mark III", "EOS 5D Mark%")).toBe(true);
    expect(m("Canon EOS 5D Mark III", "EOS 5D Mark%")).toBe(false);
    expect(m("xyz", "a%")).toBe(true);
    expect(m("", "%")).toBe(false);
    expect(m("abc", "a_c")).toBe(true);
    expect(m("anything", "")).toBe(true);
  });
});
